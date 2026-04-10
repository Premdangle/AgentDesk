"""Qdrant REST vector store."""

from __future__ import annotations
import uuid
import httpx
from .base import VectorStore, DocumentChunk, SearchResult, UpsertResult, TestResult

BATCH_SIZE = 100


class QdrantStore(VectorStore):
    provider = "qdrant"

    def __init__(self, url: str, collection: str = "agentdesk", api_key: str = ""):
        self._url = url.rstrip("/")
        self._collection = collection
        self._headers: dict[str, str] = {"Content-Type": "application/json"}
        if api_key:
            self._headers["api-key"] = api_key

    def _to_uuid(self, s: str) -> str:
        return str(uuid.uuid5(uuid.NAMESPACE_URL, s))

    async def test_connection(self) -> TestResult:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{self._url}/collections/{self._collection}", headers=self._headers)
                if resp.status_code == 404:
                    return TestResult(ok=True)  # Collection doesn't exist yet, but server is up
                resp.raise_for_status()
                return TestResult(ok=True)
        except Exception as e:
            return TestResult(ok=False, error=str(e))

    async def _ensure_collection(self, dimensions: int) -> None:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{self._url}/collections/{self._collection}", headers=self._headers)
            if resp.status_code == 404:
                await client.put(
                    f"{self._url}/collections/{self._collection}",
                    headers=self._headers,
                    json={"vectors": {"size": dimensions, "distance": "Cosine"}},
                )

    async def upsert(self, chunks: list[DocumentChunk]) -> UpsertResult:
        if not chunks:
            return UpsertResult(upserted=0)
        await self._ensure_collection(len(chunks[0].embedding))
        upserted = 0
        async with httpx.AsyncClient(timeout=60.0) as client:
            for i in range(0, len(chunks), BATCH_SIZE):
                batch = chunks[i:i + BATCH_SIZE]
                points = [{
                    "id": self._to_uuid(c.id),
                    "vector": c.embedding,
                    "payload": {**c.metadata, "content": c.content, "original_id": c.id},
                } for c in batch]
                resp = await client.put(
                    f"{self._url}/collections/{self._collection}/points",
                    headers=self._headers,
                    json={"points": points},
                )
                resp.raise_for_status()
                upserted += len(batch)
        return UpsertResult(upserted=upserted)

    async def search(self, embedding: list[float], top_k: int) -> list[SearchResult]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{self._url}/collections/{self._collection}/points/search",
                headers=self._headers,
                json={"vector": embedding, "limit": top_k, "with_payload": True},
            )
            if resp.status_code == 404:
                return []
            resp.raise_for_status()
            data = resp.json()

        items: list[SearchResult] = []
        for point in data.get("result", []):
            payload = point.get("payload", {})
            content = payload.pop("content", "")
            items.append(SearchResult(
                id=payload.pop("original_id", str(point["id"])),
                content=content,
                score=point.get("score", 0),
                metadata=payload,
            ))
        return items

    async def delete_by_path(self, rel_path: str) -> None:
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                await client.post(
                    f"{self._url}/collections/{self._collection}/points/delete",
                    headers=self._headers,
                    json={"filter": {"must": [{"key": "relPath", "match": {"value": rel_path}}]}},
                )
        except Exception:
            pass

    async def count(self) -> int:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{self._url}/collections/{self._collection}", headers=self._headers)
                if resp.status_code == 404:
                    return 0
                resp.raise_for_status()
                return resp.json().get("result", {}).get("points_count", 0)
        except Exception:
            return 0
