"""Pydantic request/response models for all API endpoints."""

from __future__ import annotations
from typing import Any
from pydantic import BaseModel, Field


# ── Connections ──────────────────────────────────────────────────────────────

class ConnectionCreate(BaseModel):
    name: str
    provider: str  # chroma_embedded, chroma, pinecone, qdrant, weaviate
    url: str = ""
    collection: str = "agentdesk"
    api_key: str = ""
    namespace: str = ""
    enabled: bool = True


class ConnectionInfo(BaseModel):
    id: str
    name: str
    provider: str
    url: str
    collection: str
    namespace: str
    enabled: bool
    status: str = "unknown"  # connected, disconnected, error
    chunk_count: int = 0
    error: str | None = None


class TestResult(BaseModel):
    ok: bool
    error: str | None = None


# ── Search ───────────────────────────────────────────────────────────────────

class SearchRequest(BaseModel):
    query: str
    workspace_path: str
    top_k: int = 10
    connection_ids: list[str] | None = None
    semantic_weight: float = 0.7
    keyword_weight: float = 0.3
    min_score: float = 0.0


class SearchResultItem(BaseModel):
    id: str
    content: str
    score: float
    metadata: dict[str, Any] = Field(default_factory=dict)
    source_connection: str = ""
    source_provider: str = ""


class SearchResponse(BaseModel):
    results: list[SearchResultItem]
    query_embedding_ms: float = 0
    search_ms: float = 0
    total_results: int = 0


# ── Indexing ─────────────────────────────────────────────────────────────────

class SyncRequest(BaseModel):
    workspace_path: str


class FileChangedRequest(BaseModel):
    workspace_path: str
    rel_path: str
    event: str  # add, change, unlink


class SyncResult(BaseModel):
    processed: int
    skipped: int
    deleted: int
    total_chunks: int


class IndexStatus(BaseModel):
    last_sync: float | None = None
    total_files: int = 0
    total_chunks: int = 0
    embedding_provider: str = ""
    embedding_model: str = ""


# ── Embeddings ───────────────────────────────────────────────────────────────

class EmbeddingProviderInfo(BaseModel):
    name: str
    model: str
    dimensions: int
    requires_api_key: bool


class EmbeddingConfigRequest(BaseModel):
    provider: str  # local, openai, gemini
    api_key: str = ""


# ── Health ───────────────────────────────────────────────────────────────────

class HealthResponse(BaseModel):
    status: str = "ok"
    connections: int = 0
    uptime_s: float = 0
    embedding_provider: str = ""
    workspace_path: str = ""
