"""Gemini embedding provider."""

from __future__ import annotations
import httpx
from .base import EmbeddingProvider


class GeminiEmbeddingProvider(EmbeddingProvider):
    name = "gemini"
    model = "text-embedding-004"
    dimensions = 768

    def __init__(self, api_key: str):
        if not api_key:
            raise ValueError("Gemini API key required")
        self._api_key = api_key

    async def embed_text(self, text: str) -> list[float]:
        results = await self.embed_batch([text])
        return results[0]

    async def embed_batch(self, texts: list[str]) -> list[list[float]]:
        all_embeddings: list[list[float]] = []
        async with httpx.AsyncClient(timeout=60.0) as client:
            for text in texts:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:embedContent",
                    params={"key": self._api_key},
                    headers={"Content-Type": "application/json"},
                    json={"model": f"models/{self.model}", "content": {"parts": [{"text": text[:8192]}]}},
                )
                resp.raise_for_status()
                data = resp.json()
                all_embeddings.append(data["embedding"]["values"])
        return all_embeddings
