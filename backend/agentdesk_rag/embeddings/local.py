"""Local embedding provider using sentence-transformers."""

from __future__ import annotations
from .base import EmbeddingProvider

_model = None


def _get_model():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer
        _model = SentenceTransformer("all-MiniLM-L6-v2")
    return _model


class LocalEmbeddingProvider(EmbeddingProvider):
    name = "local"
    model = "all-MiniLM-L6-v2"
    dimensions = 384

    async def embed_text(self, text: str) -> list[float]:
        model = _get_model()
        embedding = model.encode(text, normalize_embeddings=True)
        return embedding.tolist()

    async def embed_batch(self, texts: list[str]) -> list[list[float]]:
        model = _get_model()
        embeddings = model.encode(texts, normalize_embeddings=True, batch_size=32)
        return [e.tolist() for e in embeddings]
