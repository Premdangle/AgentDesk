"""OpenAI embedding provider."""

from __future__ import annotations
import httpx
from .base import EmbeddingProvider

BATCH_SIZE = 32


class OpenAIEmbeddingProvider(EmbeddingProvider):
    name = "openai"
    model = "text-embedding-3-small"
    dimensions = 1536

    def __init__(self, api_key: str):
        if not api_key:
            raise ValueError("OpenAI API key required")
        self._api_key = api_key

    async def embed_text(self, text: str) -> list[float]:
        results = await self.embed_batch([text])
        return results[0]

    async def embed_batch(self, texts: list[str]) -> list[list[float]]:
        all_embeddings: list[list[float]] = []
        async with httpx.AsyncClient(timeout=60.0) as client:
            for i in range(0, len(texts), BATCH_SIZE):
                batch = [t[:8192] for t in texts[i:i + BATCH_SIZE]]
                resp = await client.post(
                    "https://api.openai.com/v1/embeddings",
                    headers={"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"},
                    json={"model": self.model, "input": batch},
                )
                resp.raise_for_status()
                data = resp.json()
                sorted_data = sorted(data["data"], key=lambda x: x["index"])
                all_embeddings.extend([d["embedding"] for d in sorted_data])
        return all_embeddings
