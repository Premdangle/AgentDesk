"""ConnectionManager — registry of multiple simultaneous vector DB connections."""

import asyncio
import json
import uuid
from pathlib import Path
from typing import Dict, List, Optional

from ..config import AppConfig
from .base import VectorStore, DocumentChunk, SearchResult, UpsertResult, TestResult


class ConnectionManager:
    def __init__(self, config: AppConfig):
        self._config = config
        self._stores: dict[str, VectorStore] = {}
        self._configs: dict[str, dict] = {}
        self._load_saved_connections()

    # ── Persistence ──────────────────────────────────────────────────────

    def _load_saved_connections(self) -> None:
        fp = self._config.connections_file
        if not fp.exists():
            return
        try:
            data = json.loads(fp.read_text())
            for conn in data:
                try:
                    self._create_store(conn["id"], conn)
                except Exception:
                    pass  # Skip broken connections on load
        except Exception:
            pass

    def _save_connections(self) -> None:
        fp = self._config.connections_file
        fp.parent.mkdir(parents=True, exist_ok=True)
        data = list(self._configs.values())
        fp.write_text(json.dumps(data, indent=2))

    # ── CRUD ─────────────────────────────────────────────────────────────

    def add_connection(self, config: dict) -> str:
        conn_id = config.get("id", f"conn_{uuid.uuid4().hex[:8]}")
        config["id"] = conn_id
        self._create_store(conn_id, config)
        self._save_connections()
        return conn_id

    def remove_connection(self, conn_id: str) -> None:
        self._stores.pop(conn_id, None)
        self._configs.pop(conn_id, None)
        self._save_connections()

    def list_connections(self) -> list[dict]:
        return list(self._configs.values())

    def get_store(self, conn_id: str) -> Optional[VectorStore]:
        return self._stores.get(conn_id)

    def get_enabled_stores(self) -> list[tuple[str, VectorStore]]:
        return [
            (cid, store) for cid, store in self._stores.items()
            if self._configs.get(cid, {}).get("enabled", True)
        ]

    # ── Store factory ────────────────────────────────────────────────────

    def _create_store(self, conn_id: str, config: dict) -> None:
        provider = config.get("provider", "")
        url = config.get("url", "")
        collection = config.get("collection", "agentdesk")
        api_key = config.get("api_key", "")
        namespace = config.get("namespace", "")

        if provider == "chroma_embedded":
            from .chroma_embedded import ChromaEmbeddedStore
            store = ChromaEmbeddedStore(self._config.chromadb_dir, collection)
        elif provider == "chroma":
            from .chroma_remote import ChromaRemoteStore
            store = ChromaRemoteStore(url, collection, api_key)
        elif provider == "pinecone":
            from .pinecone_store import PineconeStore
            store = PineconeStore(url, api_key, namespace)
        elif provider == "qdrant":
            from .qdrant_store import QdrantStore
            store = QdrantStore(url, collection, api_key)
        elif provider == "weaviate":
            from .weaviate_store import WeaviateStore
            store = WeaviateStore(url, collection, api_key)
        else:
            raise ValueError(f"Unknown provider: {provider}")

        self._stores[conn_id] = store
        self._configs[conn_id] = config

    # ── Multi-DB operations ──────────────────────────────────────────────

    async def search_all(
        self, embedding: List[float], top_k: int, connection_ids: Optional[List[str]] = None
    ) -> list[SearchResult]:
        """Fan out search to all enabled stores, merge and deduplicate."""
        stores = self.get_enabled_stores()
        if connection_ids:
            stores = [(cid, s) for cid, s in stores if cid in connection_ids]

        if not stores:
            return []

        tasks = [store.search(embedding, top_k) for _, store in stores]
        all_results = await asyncio.gather(*tasks, return_exceptions=True)

        # Flatten and tag with source
        merged: list[SearchResult] = []
        for (conn_id, _), result in zip(stores, all_results):
            if isinstance(result, Exception):
                continue
            provider = self._configs.get(conn_id, {}).get("provider", "")
            for r in result:
                r.metadata["source_connection"] = conn_id
                r.metadata["source_provider"] = provider
                merged.append(r)

        # Deduplicate by relPath + chunkIndex (keep highest score)
        seen: dict[str, SearchResult] = {}
        for r in merged:
            key = f"{r.metadata.get('relPath', '')}:{r.metadata.get('chunkIndex', 0)}"
            if key not in seen or r.score > seen[key].score:
                seen[key] = r

        # Sort by score descending
        results = sorted(seen.values(), key=lambda x: x.score, reverse=True)
        return results[:top_k]

    async def upsert_all(self, chunks: list[DocumentChunk]) -> dict[str, UpsertResult]:
        """Upsert to all enabled stores in parallel."""
        stores = self.get_enabled_stores()
        if not stores:
            return {}

        tasks = [store.upsert(chunks) for _, store in stores]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        return {
            conn_id: r if not isinstance(r, Exception) else UpsertResult(upserted=0)
            for (conn_id, _), r in zip(stores, results)
        }

    async def delete_by_path_all(self, rel_path: str) -> None:
        """Delete from all enabled stores."""
        stores = self.get_enabled_stores()
        tasks = [store.delete_by_path(rel_path) for _, store in stores]
        await asyncio.gather(*tasks, return_exceptions=True)

    async def close_all(self) -> None:
        for store in self._stores.values():
            await store.close()
        self._stores.clear()
