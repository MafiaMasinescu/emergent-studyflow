"""Unified async LLM chat client supporting OpenAI, OpenRouter, Gemini, Anthropic, Ollama.

End users supply their own API keys via the Settings UI.

Streaming:
- Use `llm_chat_stream(...)` to receive text chunks as they arrive.
- For providers / models without native streaming, callers can fall back to
  the non-streaming `llm_chat(...)` and either return the full reply or
  artificially chunk it client-side.
"""
from typing import List, Dict, Optional, AsyncIterator
import json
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



# ============================================================================
# Streaming
# ============================================================================
#
# `llm_chat_stream(...)` is an async generator that yields incremental text
# chunks. Providers that don't expose a streaming API are wrapped to yield
# the final reply as a single chunk so callers can use a single code path.
#
# TODO for Tauri migration:
#   Streaming over Tauri's local HTTP backend will work without changes;
#   if we ever switch to direct in-process invocation (Tauri commands), the
#   `llm_chat_stream` function will need to be exposed as a Rust-side command.


async def _openai_compat_stream(
    url: str,
    model: str,
    api_key: Optional[str],
    messages: List[Dict[str, str]],
    extra_headers: Optional[Dict[str, str]] = None,
) -> AsyncIterator[str]:
    headers = {"Content-Type": "application/json", "Accept": "text/event-stream"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    if extra_headers:
        headers.update(extra_headers)
    payload = {
        "model": model,
        "messages": _normalize_messages(messages),
        "stream": True,
    }
    timeout = httpx.Timeout(180.0, connect=15.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream("POST", url, json=payload, headers=headers) as r:
            r.raise_for_status()
            async for raw in r.aiter_lines():
                if not raw:
                    continue
                line = raw.strip()
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    return
                try:
                    obj = json.loads(data)
                except Exception:
                    continue
                choices = obj.get("choices") or []
                if not choices:
                    continue
                delta = choices[0].get("delta") or {}
                token = delta.get("content")
                if token:
                    yield token


async def _openai_stream(model, api_key, messages, base_url=None):
    root = (base_url or "https://api.openai.com").rstrip("/")
    async for chunk in _openai_compat_stream(
        f"{root}/v1/chat/completions", model, api_key, messages
    ):
        yield chunk


async def _openrouter_stream(model, api_key, messages, base_url=None):
    root = (base_url or "https://openrouter.ai").rstrip("/")
    async for chunk in _openai_compat_stream(
        f"{root}/api/v1/chat/completions",
        model,
        api_key,
        messages,
        extra_headers={
            "HTTP-Referer": "https://studyflow.ai",
            "X-Title": "StudyFlow AI",
        },
    ):
        yield chunk


async def _ollama_stream(model, api_key, messages, base_url=None):
    root = (base_url or "http://localhost:11434").rstrip("/")
    async for chunk in _openai_compat_stream(
        f"{root}/v1/chat/completions", model, api_key or "ollama", messages
    ):
        yield chunk


async def _gemini_stream(model, api_key, messages, base_url=None):
    # Gemini exposes :streamGenerateContent — but the JSON-array streaming
    # format is tricky over plain HTTP. To keep things stable, we fall back
    # to the non-streaming `_gemini_chat` and yield the full reply once.
    text = await _gemini_chat(model, api_key, messages, base_url)
    if text:
        yield text


async def _anthropic_stream(model, api_key, messages, base_url=None):
    root = (base_url or "https://api.anthropic.com").rstrip("/")
    url = f"{root}/v1/messages"
    headers = {
        "Content-Type": "application/json",
        "x-api-key": api_key or "",
        "anthropic-version": "2023-06-01",
        "Accept": "text/event-stream",
    }
    system_text = "\n\n".join(m["content"] for m in messages if m["role"] == "system")
    non_system = [
        {"role": m["role"], "content": [{"type": "text", "text": m["content"]}]}
        for m in messages
        if m["role"] in ("user", "assistant")
    ]
    payload = {"model": model, "max_tokens": 2048, "messages": non_system, "stream": True}
    if system_text:
        payload["system"] = system_text
    timeout = httpx.Timeout(180.0, connect=15.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream("POST", url, json=payload, headers=headers) as r:
            r.raise_for_status()
            async for raw in r.aiter_lines():
                if not raw or not raw.startswith("data:"):
                    continue
                data = raw[5:].strip()
                if not data:
                    continue
                try:
                    obj = json.loads(data)
                except Exception:
                    continue
                # content_block_delta events carry text tokens
                if obj.get("type") == "content_block_delta":
                    delta = obj.get("delta") or {}
                    token = delta.get("text")
                    if token:
                        yield token


STREAM_DISPATCH = {
    "openai": _openai_stream,
    "openrouter": _openrouter_stream,
    "gemini": _gemini_stream,
    "google": _gemini_stream,
    "anthropic": _anthropic_stream,
    "claude": _anthropic_stream,
    "ollama": _ollama_stream,
}


async def llm_chat_stream(
    provider: str,
    model: Optional[str],
    api_key: Optional[str],
    messages: List[Dict[str, str]],
    base_url: Optional[str] = None,
) -> AsyncIterator[str]:
    """Yield incremental text tokens from a provider's streaming endpoint.

    Falls back to a single-shot reply (one yielded chunk) for providers/models
    where streaming isn't implemented here.
    """
    key = (provider or "").lower().strip()
    fn = STREAM_DISPATCH.get(key)
    if not model or not model.strip():
        model = DEFAULT_MODELS.get(key, "")
    if not fn:
        # Fall back: non-streaming single reply
        text = await llm_chat(provider, model, api_key, messages, base_url)
        if text:
            yield text
        return
    async for chunk in fn(model, api_key, messages, base_url):
        yield chunk
