"""Document chunking + BM25 retrieval for grounded chat.

Keep dependencies tiny: PyMuPDF for PDFs, rank_bm25 for retrieval.
"""
from typing import List, Tuple
import re
import io
from rank_bm25 import BM25Okapi


TOKEN_RE = re.compile(r"[A-Za-z0-9_']+")


def tokenize(text: str) -> List[str]:
    return [t.lower() for t in TOKEN_RE.findall(text or "")]


def chunk_text(text: str, target_words: int = 220, overlap_words: int = 40) -> List[str]:
    """Split text into overlapping word-chunks of approx `target_words`."""
    if not text:
        return []
    # Normalize whitespace
    text = re.sub(r"\r\n?", "\n", text)
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    if not paragraphs:
        return [text.strip()]

    chunks: List[str] = []
    buf: List[str] = []
    word_count = 0
    for p in paragraphs:
        words = p.split()
        if word_count + len(words) > target_words and buf:
            chunks.append(" ".join(buf))
            # carry overlap
            tail = buf[-overlap_words:] if overlap_words else []
            buf = list(tail)
            word_count = len(buf)
        buf.extend(words)
        word_count += len(words)
    if buf:
        chunks.append(" ".join(buf))
    return chunks


def extract_pdf_text(data: bytes) -> str:
    """Extract plain text from a PDF byte buffer using PyMuPDF."""
    import fitz  # PyMuPDF

    text_parts: List[str] = []
    with fitz.open(stream=data, filetype="pdf") as doc:
        for page in doc:
            text_parts.append(page.get_text("text"))
    return "\n\n".join(text_parts).strip()


def bm25_top_k(
    query: str,
    chunks: List[dict],
    k: int = 5,
) -> List[Tuple[dict, float]]:
    """Return top-k chunks by BM25 score.

    `chunks` is a list of dicts with at least a "text" field.
    Returns list of (chunk, score) sorted desc.
    """
    if not chunks:
        return []
    corpus = [tokenize(c.get("text", "")) for c in chunks]
    if not any(corpus):
        return []
    bm25 = BM25Okapi(corpus)
    query_tokens = tokenize(query)
    if not query_tokens:
        # No keywords → return first k chunks as fallback
        return [(c, 0.0) for c in chunks[:k]]
    scores = bm25.get_scores(query_tokens)
    ranked = sorted(zip(chunks, scores), key=lambda x: x[1], reverse=True)
    # Drop zero-score results unless they're our only option
    nonzero = [(c, s) for c, s in ranked if s > 0]
    if nonzero:
        return nonzero[:k]
    return ranked[:k]


def build_grounded_messages(
    user_query: str,
    retrieved: List[dict],
    history: List[dict] = None,
) -> List[dict]:
    """Construct messages array for the LLM with system prompt + retrieved context."""
    history = history or []
    system = (
        "You are StudyFlow AI, a grounded research assistant. "
        "Answer the user's question using ONLY the numbered source excerpts below. "
        "Cite passages inline with [1], [2], etc., where the number corresponds to the source. "
        "If the answer is not in the sources, say so honestly. Be concise and well-structured."
    )
    if retrieved:
        excerpts = []
        for i, c in enumerate(retrieved, 1):
            name = c.get("source_name") or "Untitled"
            text = (c.get("text") or "").strip()
            # Cap each excerpt to ~800 chars
            if len(text) > 800:
                text = text[:800] + "…"
            excerpts.append(f"[{i}] {name}\n{text}")
        sources_block = "\n\n".join(excerpts)
        sys_with_sources = (
            f"{system}\n\nSources:\n\n{sources_block}"
        )
    else:
        sys_with_sources = system + "\n\n(No sources selected — answer from general knowledge but disclose this.)"

    msgs = [{"role": "system", "content": sys_with_sources}]
    # Keep last 6 history pairs
    for m in history[-12:]:
        if m["role"] in ("user", "assistant"):
            msgs.append({"role": m["role"], "content": m["content"]})
    msgs.append({"role": "user", "content": user_query})
    return msgs
