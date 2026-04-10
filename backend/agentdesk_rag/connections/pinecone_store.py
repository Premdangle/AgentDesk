"""Pinecone REST vector store."""

from __future__ import annotations
import httpx
from .base import VectorStore, DocumentChunk, SearchResult, UpsertResult, TestResult

BATCH_SIZE = 100


class PineconeStore(VectorStore):
    provider = "pinecone"

    def __init__(self, url: str, api_key: str, namespace: str = ""):
        self._url = url.rstrip("/")
        self._api_key = api_key
        self._namespace = namespace
        self._headers = {"Api-Key": api_key, "Content-Type": "application/json"}

    async def test_connection(self) -> TestResult:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{self._url}/describe_index_stats", headers=self._headers)
                resp.raise_for_status()
                return TestResult(ok=True)
        except Exception as e:
            return TestResult(ok=False, error=str(e))

    async def upsert(self, chunks: list[DocumentChunk]) -> UpsertResult:
        upserted = 0
        async with httpx.AsyncClient(timeout=60.0) as client:
            for i in range(0, len(chunks), BATCH_SIZE):
                batch = chunks[i:i + BATCH_SIZE]
                vectors = [{
                    "id": c.id,
                    "values": c.embedding,
                    "metadata": {**c.metadata, "content": c.content},
                } for c in batch]
                body: dict = {"vectors": vectors}
                if self._namespace:
                    body["namespace"] = self._namespace
                resp = await client.post(f"{self._url}/vectors/upsert", headers=self._headers, json=body)
                resp.raise_for_status()
                upserted += len(batch)
        return UpsertResult(upserted=upserted)

    async def search(self, embedding: list[float], top_k: int) -> list[SearchResult]:
        body: dict = {
            "vector": embedding,
            "topK": top_k,
            "includeMetadata": True,
        }
        if self._namespace:
            body["namespace"] = self._namespace
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(f"{self._url}/query", headers=self._headers, json=body)
            resp.raise_for_status()
            data = resp.json()

        items: list[SearchResult] = []
        for match in data.get("matches", []):
            meta = match.get("metadata", {})
            content = meta.pop("content", "")
            items.append(SearchResult(
                id=match["id"],
                content=content,
                score=match.get("score", 0),
                metadata=meta,
            ))
        return items

    async def delete_by_path(self, rel_path: str) -> None:
        body: dict = {"filter": {"relPath": {"$eq": rel_path}}}
        if self._namespace:
            body["namespace"] = self._namespace
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                await client.post(f"{self._url}/vectors/delete", headers=self._headers, json=body)
        except Exception:
            pass

    async def count(self) -> int:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{self._url}/describe_index_stats", headers=self._headers)
                resp.raise_for_status()
                return resp.json().get("totalVectorCount", 0)
        except Exception:
            return 0
