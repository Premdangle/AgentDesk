"""ChromaDB embedded — zero-config default, runs in-process."""

from __future__ import annotations
from .base import VectorStore, DocumentChunk, SearchResult, UpsertResult, TestResult


class ChromaEmbeddedStore(VectorStore):
    provider = "chroma_embedded"

    def __init__(self, persist_dir: str, collection_name: str = "agentdesk_default"):
        import chromadb
        self._client = chromadb.PersistentClient(path=persist_dir)
        self._collection = self._client.get_or_create_collection(
            name=collection_name,
            metadata={"hnsw:space": "cosine"},
        )

    async def test_connection(self) -> TestResult:
        try:
            self._collection.count()
            return TestResult(ok=True)
        except Exception as e:
            return TestResult(ok=False, error=str(e))

    async def upsert(self, chunks: list[DocumentChunk]) -> UpsertResult:
        if not chunks:
            return UpsertResult(upserted=0)
        self._collection.upsert(
            ids=[c.id for c in chunks],
            embeddings=[c.embedding for c in chunks],
            documents=[c.content for c in chunks],
            metadatas=[c.metadata for c in chunks],
        )
        return UpsertResult(upserted=len(chunks))

    async def search(self, embedding: list[float], top_k: int) -> list[SearchResult]:
        results = self._collection.query(
            query_embeddings=[embedding],
            n_results=min(top_k, max(1, self._collection.count())),
            include=["documents", "metadatas", "distances"],
        )
        items: list[SearchResult] = []
        if results["ids"] and results["ids"][0]:
            for i, doc_id in enumerate(results["ids"][0]):
                # ChromaDB returns distances; convert to similarity (1 - distance for cosine)
                distance = results["distances"][0][i] if results["distances"] else 0
                score = max(0, 1 - distance)
                items.append(SearchResult(
                    id=doc_id,
                    content=results["documents"][0][i] if results["documents"] else "",
                    score=score,
                    metadata=results["metadatas"][0][i] if results["metadatas"] else {},
                ))
        return items

    async def delete_by_path(self, rel_path: str) -> None:
        # ChromaDB where filter to find chunks by relPath
        try:
            results = self._collection.get(where={"relPath": rel_path}, include=[])
            if results["ids"]:
                self._collection.delete(ids=results["ids"])
        except Exception:
            pass  # Collection may be empty or relPath not indexed

    async def count(self) -> int:
        return self._collection.count()

    async def close(self) -> None:
        pass  # PersistentClient handles cleanup
