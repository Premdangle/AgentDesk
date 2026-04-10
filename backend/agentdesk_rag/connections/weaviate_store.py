"""Weaviate REST + GraphQL vector store."""

from __future__ import annotations
import uuid
import httpx
from .base import VectorStore, DocumentChunk, SearchResult, UpsertResult, TestResult

BATCH_SIZE = 100


class WeaviateStore(VectorStore):
    provider = "weaviate"

    def __init__(self, url: str, collection: str = "AgentDesk", api_key: str = ""):
        self._url = url.rstrip("/")
        self._class_name = collection[0].upper() + collection[1:]  # Weaviate requires PascalCase
        self._headers: dict[str, str] = {"Content-Type": "application/json"}
        if api_key:
            self._headers["Authorization"] = f"Bearer {api_key}"

    async def test_connection(self) -> TestResult:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{self._url}/v1/.well-known/ready", headers=self._headers)
                return TestResult(ok=resp.status_code == 200)
        except Exception as e:
            return TestResult(ok=False, error=str(e))

    async def _ensure_class(self, dimensions: int) -> None:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{self._url}/v1/schema/{self._class_name}", headers=self._headers)
            if resp.status_code == 404:
                schema = {
                    "class": self._class_name,
                    "vectorizer": "none",
                    "properties": [
                        {"name": "content", "dataType": ["text"]},
                        {"name": "relPath", "dataType": ["text"]},
                        {"name": "chunkIndex", "dataType": ["int"]},
                        {"name": "originalId", "dataType": ["text"]},
                    ],
                }
                await client.post(f"{self._url}/v1/schema", headers=self._headers, json=schema)

    async def upsert(self, chunks: list[DocumentChunk]) -> UpsertResult:
        if not chunks:
            return UpsertResult(upserted=0)
        await self._ensure_class(len(chunks[0].embedding))
        upserted = 0
        async with httpx.AsyncClient(timeout=60.0) as client:
            for i in range(0, len(chunks), BATCH_SIZE):
                batch = chunks[i:i + BATCH_SIZE]
                objects = [{
                    "class": self._class_name,
                    "id": str(uuid.uuid5(uuid.NAMESPACE_URL, c.id)),
                    "vector": c.embedding,
                    "properties": {
                        "content": c.content,
                        "relPath": c.metadata.get("relPath", ""),
                        "chunkIndex": c.metadata.get("chunkIndex", 0),
                        "originalId": c.id,
                    },
                } for c in batch]
                resp = await client.post(
                    f"{self._url}/v1/batch/objects",
                    headers=self._headers,
                    json={"objects": objects},
                )
                resp.raise_for_status()
                upserted += len(batch)
        return UpsertResult(upserted=upserted)

    async def search(self, embedding: list[float], top_k: int) -> list[SearchResult]:
        vec_str = ", ".join(str(v) for v in embedding)
        query = f"""{{
            Get {{
                {self._class_name}(
                    nearVector: {{ vector: [{vec_str}] }}
                    limit: {top_k}
                ) {{
                    content
                    relPath
                    chunkIndex
                    originalId
                    _additional {{ distance id }}
                }}
            }}
        }}"""
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{self._url}/v1/graphql",
                headers=self._headers,
                json={"query": query},
            )
            resp.raise_for_status()
            data = resp.json()

        items: list[SearchResult] = []
        results = data.get("data", {}).get("Get", {}).get(self._class_name, [])
        for r in results:
            distance = r.get("_additional", {}).get("distance", 1)
            items.append(SearchResult(
                id=r.get("originalId", r.get("_additional", {}).get("id", "")),
                content=r.get("content", ""),
                score=max(0, 1 - distance),
                metadata={"relPath": r.get("relPath", ""), "chunkIndex": r.get("chunkIndex", 0)},
            ))
        return items

    async def delete_by_path(self, rel_path: str) -> None:
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                await client.delete(
                    f"{self._url}/v1/batch/objects",
                    headers=self._headers,
                    json={
                        "match": {"class": self._class_name, "where": {
                            "path": ["relPath"], "operator": "Equal", "valueText": rel_path
                        }},
                    },
                )
        except Exception:
            pass

    async def count(self) -> int:
        query = f'{{ Aggregate {{ {self._class_name} {{ meta {{ count }} }} }} }}'
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(f"{self._url}/v1/graphql", headers=self._headers, json={"query": query})
                resp.raise_for_status()
                data = resp.json()
                return data["data"]["Aggregate"][self._class_name][0]["meta"]["count"]
        except Exception:
            return 0
