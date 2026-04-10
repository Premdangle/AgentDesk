"""Text chunking — ported from embeddings.ts."""

CHUNK_SIZE_CHARS = 2048  # ~512 tokens at 4 chars/token
CHUNK_OVERLAP_CHARS = 256  # ~64 tokens
MIN_CHUNK_LENGTH = 20


def chunk_text(text: str) -> list[str]:
    """Split text into overlapping chunks, splitting on newlines when possible."""
    chunks: list[str] = []
    start = 0

    while start < len(text):
        end = min(start + CHUNK_SIZE_CHARS, len(text))

        # Try to split on a newline near the boundary
        split_at = end
        if end < len(text):
            nl_idx = text.rfind("\n", start + CHUNK_SIZE_CHARS // 2, end)
            if nl_idx > start:
                split_at = nl_idx + 1

        chunk = text[start:split_at].strip()
        if len(chunk) >= MIN_CHUNK_LENGTH:
            chunks.append(chunk)

        start = split_at - CHUNK_OVERLAP_CHARS
        if start >= len(text):
            break

    return chunks
