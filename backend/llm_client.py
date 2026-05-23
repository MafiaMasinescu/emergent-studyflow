"""Unified async LLM chat client supporting OpenAI, OpenRouter, Gemini, Anthropic, Ollama.

End users supply their own API keys via the Settings UI.
"""
from typing import List, Dict, Optional
import httpx


DEFAULT_MODELS = {
    "openai": "gpt-4o-mini",
    "openrouter": "openai/gpt-4o-mini",
    "gemini": "gemini-2.5-flash",
    "anthropic": "claude-sonnet-4-5",
    "ollama": "llama3.2",
}

PROVIDER_LABELS = {
    "openai": "OpenAI",
    "openrouter": "OpenRouter",
    "gemini": "Google Gemini",
    "anthropic": "Anthropic Claude",
    "ollama": "Ollama (local)",
}

# Curated model picks per provider (UI shows these; user can override with custom text)
PROVIDER_MODELS = {
    "openai": ["gpt-4o-mini", "gpt-4o", "gpt-5.2", "gpt-5.2-pro"],
    "openrouter": [
        "openai/gpt-4o-mini",
        "openai/gpt-4o",
        "google/gemini-2.5-flash",
        "google/gemini-2.5-pro",
        "anthropic/claude-sonnet-4.5",
        "meta-llama/llama-3.3-70b-instruct",
    ],
    "gemini": ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-3-flash", "gemini-3-pro"],
    "anthropic": ["claude-sonnet-4-5", "claude-opus-4-5", "claude-3-5-sonnet-latest"],
    "ollama": ["llama3.2", "gemma3", "qwen2.5", "phi3"],
}


def _normalize_messages(messages: List[Dict[str, str]]) -> List[Dict[str, str]]:
    return [
        {"role": m["role"], "content": m["content"]}
        for m in messages
        if m.get("content")
    ]


async def _openai_compat_chat(
    url: str,
    model: str,
    api_key: Optional[str],
    messages: List[Dict[str, str]],
    extra_headers: Optional[Dict[str, str]] = None,
) -> str:
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    if extra_headers:
        headers.update(extra_headers)
    payload = {"model": model, "messages": _normalize_messages(messages)}
    timeout = httpx.Timeout(120.0, connect=15.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(url, json=payload, headers=headers)
        r.raise_for_status()
        data = r.json()
    return data["choices"][0]["message"]["content"]


async def _openai_chat(model, api_key, messages, base_url=None):
    root = (base_url or "https://api.openai.com").rstrip("/")
    return await _openai_compat_chat(f"{root}/v1/chat/completions", model, api_key, messages)


async def _openrouter_chat(model, api_key, messages, base_url=None):
    root = (base_url or "https://openrouter.ai").rstrip("/")
    return await _openai_compat_chat(
        f"{root}/api/v1/chat/completions",
        model,
        api_key,
        messages,
        extra_headers={
            "HTTP-Referer": "https://studyflow.ai",
            "X-Title": "StudyFlow AI",
        },
    )


async def _ollama_chat(model, api_key, messages, base_url=None):
    root = (base_url or "http://localhost:11434").rstrip("/")
    # Use Ollama's OpenAI-compat endpoint
    return await _openai_compat_chat(
        f"{root}/v1/chat/completions", model, api_key or "ollama", messages
    )


async def _gemini_chat(model, api_key, messages, base_url=None):
    root = (base_url or "https://generativelanguage.googleapis.com").rstrip("/")
    url = f"{root}/v1beta/models/{model}:generateContent"
    headers = {"Content-Type": "application/json", "x-goog-api-key": api_key or ""}

    system_text = "\n\n".join(m["content"] for m in messages if m["role"] == "system")
    contents = []
    for m in messages:
        if m["role"] == "system":
            continue
        role = "user" if m["role"] == "user" else "model"
        contents.append({"role": role, "parts": [{"text": m["content"]}]})

    payload = {"contents": contents}
    if system_text:
        payload["systemInstruction"] = {"parts": [{"text": system_text}]}

    timeout = httpx.Timeout(120.0, connect=15.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(url, json=payload, headers=headers)
        r.raise_for_status()
        data = r.json()
    candidate = data["candidates"][0]
    parts = candidate.get("content", {}).get("parts", [])
    return "".join(p.get("text", "") for p in parts)


async def _anthropic_chat(model, api_key, messages, base_url=None):
    root = (base_url or "https://api.anthropic.com").rstrip("/")
    url = f"{root}/v1/messages"
    headers = {
        "Content-Type": "application/json",
        "x-api-key": api_key or "",
        "anthropic-version": "2023-06-01",
    }
    system_text = "\n\n".join(m["content"] for m in messages if m["role"] == "system")
    non_system = [
        {"role": m["role"], "content": [{"type": "text", "text": m["content"]}]}
        for m in messages
        if m["role"] in ("user", "assistant")
    ]
    payload = {"model": model, "max_tokens": 2048, "messages": non_system}
    if system_text:
        payload["system"] = system_text

    timeout = httpx.Timeout(120.0, connect=15.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(url, json=payload, headers=headers)
        r.raise_for_status()
        data = r.json()
    return "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")


DISPATCH = {
    "openai": _openai_chat,
    "openrouter": _openrouter_chat,
    "gemini": _gemini_chat,
    "google": _gemini_chat,
    "anthropic": _anthropic_chat,
    "claude": _anthropic_chat,
    "ollama": _ollama_chat,
}


async def llm_chat(
    provider: str,
    model: Optional[str],
    api_key: Optional[str],
    messages: List[Dict[str, str]],
    base_url: Optional[str] = None,
) -> str:
    """Dispatch a chat completion to the configured provider.

    Raises httpx.HTTPStatusError if the upstream API returns an error.
    """
    key = (provider or "").lower().strip()
    fn = DISPATCH.get(key)
    if not fn:
        raise ValueError(f"Unsupported provider: {provider}")
    if not model or not model.strip():
        model = DEFAULT_MODELS.get(key, "")
    return await fn(model, api_key, messages, base_url)
