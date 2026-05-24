"""Web-fetch service: download a URL and extract clean readable text.

Uses httpx for fetching and trafilatura for extraction (best content quality).
Fails gracefully and never recurses/crawls.
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)

DEFAULT_TIMEOUT = httpx.Timeout(20.0, connect=10.0)
USER_AGENT = (
    "Mozilla/5.0 (compatible; StudyFlowAI/2.1; +https://studyflow.ai/bot)"
)
MIN_CONTENT_CHARS = 80


@dataclass
class FetchResult:
    url: str
    title: str
    text: str
    char_count: int
    status_code: int


def is_valid_url(s: str) -> bool:
    if not s:
        return False
    try:
        u = urlparse(s.strip())
        return u.scheme in ("http", "https") and bool(u.netloc)
    except Exception:
        return False


def normalize_url(s: str) -> str:
    s = (s or "").strip()
    if not s:
        return s
    if not re.match(r"^https?://", s, re.IGNORECASE):
        s = "https://" + s
    return s


async def fetch_url(url: str) -> FetchResult:
    """Fetch the given URL and extract main readable text.

    Raises:
        ValueError: invalid URL
        httpx.HTTPError: network failure
        RuntimeError: extraction produced little/no usable content
    """
    url = normalize_url(url)
    if not is_valid_url(url):
        raise ValueError("Invalid URL")

    headers = {"User-Agent": USER_AGENT, "Accept": "text/html,*/*;q=0.5"}
    async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT, follow_redirects=True, headers=headers) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        html = resp.text
        status = resp.status_code

    # trafilatura is the most reliable open-source content extractor
    import trafilatura

    text = trafilatura.extract(
        html,
        include_links=False,
        include_images=False,
        include_tables=True,
        favor_recall=True,
    ) or ""

    title = ""
    try:
        meta = trafilatura.extract_metadata(html)
        if meta:
            title = (meta.title or "").strip() or ""
    except Exception:
        pass

    if not title:
        # Fall back to <title> tag
        m = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
        if m:
            title = re.sub(r"\s+", " ", m.group(1)).strip()[:200]

    text = (text or "").strip()
    if len(text) < MIN_CONTENT_CHARS:
        raise RuntimeError(
            "The page had little or no extractable readable text "
            "(it may be JS-rendered or behind a paywall)."
        )

    return FetchResult(
        url=url,
        title=title or urlparse(url).netloc,
        text=text,
        char_count=len(text),
        status_code=status,
    )
