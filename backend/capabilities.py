"""Central model capability registry.

Used by both UI and backend to decide:
- whether to send images to a model
- whether to use streaming
- whether to enable tool/function-calling

Unknown models default to the SAFE_DEFAULT below.
"""
from __future__ import annotations

from typing import Dict, TypedDict


class ModelCapabilities(TypedDict, total=False):
    text: bool
    images: bool
    audio_input: bool
    audio_output: bool
    streaming: bool
    tools: bool
    max_context_tokens: int


SAFE_DEFAULT: ModelCapabilities = {
    "text": True,
    "images": False,
    "audio_input": False,
    "audio_output": False,
    "streaming": False,
    "tools": False,
}


# Note: image support is conservative — only vision-known models flagged True.
MODEL_CAPABILITIES: Dict[str, ModelCapabilities] = {
    # ---- Mock / demo ----
    "mock": {"text": True, "images": False, "streaming": True, "tools": False},

    # ---- OpenAI ----
    "gpt-4o-mini": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 128000},
    "gpt-4o": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 128000},
    "gpt-5.2": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 200000},
    "gpt-5.2-pro": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 200000},

    # ---- OpenRouter (vendor-prefixed) ----
    "openai/gpt-4o-mini": {"text": True, "images": True, "streaming": True, "tools": True},
    "openai/gpt-4o": {"text": True, "images": True, "streaming": True, "tools": True},
    "google/gemini-2.5-flash": {"text": True, "images": True, "streaming": True, "tools": True},
    "google/gemini-2.5-pro": {"text": True, "images": True, "streaming": True, "tools": True},
    "anthropic/claude-sonnet-4.5": {"text": True, "images": True, "streaming": True, "tools": True},
    "meta-llama/llama-3.3-70b-instruct": {"text": True, "images": False, "streaming": True, "tools": True},

    # ---- Google Gemini direct ----
    "gemini-2.5-flash": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 1000000},
    "gemini-2.5-pro": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 2000000},
    "gemini-3-flash": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 1000000},
    "gemini-3-pro": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 2000000},

    # ---- Anthropic ----
    "claude-sonnet-4-5": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 200000},
    "claude-opus-4-5": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 200000},
    "claude-3-5-sonnet-latest": {"text": True, "images": True, "streaming": True, "tools": True, "max_context_tokens": 200000},

    # ---- Ollama (popular local models) ----
    "llama3.2": {"text": True, "images": False, "streaming": True, "tools": False},
    "llama3.2-vision": {"text": True, "images": True, "streaming": True, "tools": False},
    "gemma3": {"text": True, "images": False, "streaming": True, "tools": False},
    "qwen2.5": {"text": True, "images": False, "streaming": True, "tools": False},
    "qwen2.5-vl": {"text": True, "images": True, "streaming": True, "tools": False},
    "phi3": {"text": True, "images": False, "streaming": True, "tools": False},
}


def get_capabilities(model: str) -> ModelCapabilities:
    if not model:
        return dict(SAFE_DEFAULT)  # type: ignore[return-value]
    if model in MODEL_CAPABILITIES:
        merged = dict(SAFE_DEFAULT)
        merged.update(MODEL_CAPABILITIES[model])
        return merged  # type: ignore[return-value]
    # Heuristic fallbacks for vendor-prefixed unknown models
    lower = model.lower()
    if "vision" in lower or "-vl" in lower or "4o" in lower or "gemini" in lower or "claude" in lower:
        merged = dict(SAFE_DEFAULT)
        merged.update({"images": True, "streaming": True})
        return merged  # type: ignore[return-value]
    return dict(SAFE_DEFAULT)  # type: ignore[return-value]
