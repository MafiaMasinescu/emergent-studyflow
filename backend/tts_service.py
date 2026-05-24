"""Piper-based local TTS service.

Loads ONNX voice models from /app/models/tts/<lang>/voice.onnx.
Paths are configurable via env vars STUDYFLOW_TTS_DIR.

For Tauri migration:
  TODO: Bundle Piper binaries with the desktop installer and resolve voice paths
  from `appResourceDir` via Tauri's `path` API instead of an env var.
"""
from __future__ import annotations

import io
import os
import uuid
import wave
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Literal, Optional, Tuple

logger = logging.getLogger(__name__)

TTSLanguage = Literal["en", "ro"]

DEFAULT_TTS_DIR = Path(os.environ.get("STUDYFLOW_TTS_DIR", "/app/models/tts"))
DEFAULT_AUDIO_OUT_DIR = Path(os.environ.get("STUDYFLOW_AUDIO_DIR", "/app/backend/static/audio"))

# Language → (model.onnx, model.onnx.json) – relative to TTS dir
VOICE_FILES: Dict[str, Tuple[str, str]] = {
    "en": ("en/voice.onnx", "en/voice.onnx.json"),
    "ro": ("ro/voice.onnx", "ro/voice.onnx.json"),
}


@dataclass
class TTSResult:
    audio_url: str
    file_path: str
    duration_seconds: float
    language: str
    voice_id: str
    sample_rate: int


class TTSUnavailableError(RuntimeError):
    """Raised when voice files or piper runtime are missing."""


class TTSService:
    """Lazy-load Piper voices and synthesize to .wav files served via /static."""

    def __init__(self, tts_dir: Path = DEFAULT_TTS_DIR, out_dir: Path = DEFAULT_AUDIO_OUT_DIR):
        self.tts_dir = Path(tts_dir)
        self.out_dir = Path(out_dir)
        self.out_dir.mkdir(parents=True, exist_ok=True)
        self._voices: Dict[str, object] = {}

    # ------------------------------------------------------------------
    # Status helpers
    # ------------------------------------------------------------------
    def language_status(self) -> Dict[str, Dict[str, object]]:
        out = {}
        for lang, (onnx_rel, cfg_rel) in VOICE_FILES.items():
            onnx_path = self.tts_dir / onnx_rel
            cfg_path = self.tts_dir / cfg_rel
            out[lang] = {
                "available": onnx_path.is_file() and cfg_path.is_file(),
                "onnx_path": str(onnx_path),
                "config_path": str(cfg_path),
            }
        return out

    def is_available(self, language: TTSLanguage = "en") -> bool:
        st = self.language_status().get(language, {})
        return bool(st.get("available"))

    # ------------------------------------------------------------------
    # Voice loading
    # ------------------------------------------------------------------
    def _load_voice(self, language: TTSLanguage):
        if language in self._voices:
            return self._voices[language]
        if language not in VOICE_FILES:
            raise TTSUnavailableError(f"Unsupported language: {language}")

        onnx_rel, cfg_rel = VOICE_FILES[language]
        onnx_path = self.tts_dir / onnx_rel
        cfg_path = self.tts_dir / cfg_rel
        if not onnx_path.is_file() or not cfg_path.is_file():
            raise TTSUnavailableError(
                f"Piper voice for '{language}' is missing. Expected: {onnx_path} + {cfg_path}"
            )

        try:
            from piper import PiperVoice  # imported lazily
        except Exception as e:  # noqa: BLE001
            raise TTSUnavailableError(
                "piper-tts runtime not installed. Run `pip install piper-tts`."
            ) from e

        try:
            voice = PiperVoice.load(str(onnx_path), config_path=str(cfg_path))
        except Exception as e:  # noqa: BLE001
            logger.exception("Failed to load Piper voice")
            raise TTSUnavailableError(f"Failed to load Piper voice for '{language}': {e}") from e

        self._voices[language] = voice
        return voice

    # ------------------------------------------------------------------
    # Synthesis
    # ------------------------------------------------------------------
    def synthesize(self, text: str, language: TTSLanguage = "en", voice_id: Optional[str] = None) -> TTSResult:
        text = (text or "").strip()
        if not text:
            raise ValueError("Empty text for synthesis")

        voice = self._load_voice(language)

        # Buffer to wav
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            voice.synthesize_wav(text, wf)
        data = buf.getvalue()

        # Persist as file in static dir
        file_id = uuid.uuid4().hex
        file_name = f"{language}-{file_id}.wav"
        file_path = self.out_dir / file_name
        file_path.write_bytes(data)

        sample_rate = getattr(voice.config, "sample_rate", 22050)
        # Compute duration from wav header
        try:
            with wave.open(io.BytesIO(data), "rb") as rf:
                frames = rf.getnframes()
                duration = frames / float(rf.getframerate())
        except Exception:
            duration = 0.0

        # URL served by FastAPI static mount at /api/audio/<file_name>
        audio_url = f"/api/audio/{file_name}"

        return TTSResult(
            audio_url=audio_url,
            file_path=str(file_path),
            duration_seconds=duration,
            language=language,
            voice_id=voice_id or VOICE_FILES[language][0].split("/")[-1],
            sample_rate=sample_rate,
        )


tts_service = TTSService()
