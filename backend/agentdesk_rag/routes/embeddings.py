"""Embedding provider management endpoints."""

from fastapi import APIRouter, Request

from ..models import EmbeddingProviderInfo, EmbeddingConfigRequest
from ..embeddings.base import get_embedding_provider

router = APIRouter(tags=["embeddings"])


@router.get("/embeddings/providers", response_model=list[EmbeddingProviderInfo])
async def list_providers():
    return [
        EmbeddingProviderInfo(name="local", model="all-MiniLM-L6-v2", dimensions=384, requires_api_key=False),
        EmbeddingProviderInfo(name="openai", model="text-embedding-3-small", dimensions=1536, requires_api_key=True),
        EmbeddingProviderInfo(name="gemini", model="text-embedding-004", dimensions=768, requires_api_key=True),
    ]


@router.post("/embeddings/configure")
async def configure_provider(request: Request, body: EmbeddingConfigRequest):
    """Switch the active embedding provider. May require re-indexing if dimensions change."""
    old_provider = request.app.state.embedding_provider
    new_provider = get_embedding_provider(body.provider, body.api_key)

    dims_changed = old_provider.dimensions != new_provider.dimensions
    request.app.state.embedding_provider = new_provider

    return {
        "status": "ok",
        "provider": new_provider.name,
        "model": new_provider.model,
        "dimensions": new_provider.dimensions,
        "reindex_required": dims_changed,
    }
