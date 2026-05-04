"""Indexing endpoints — sync, file changes, status."""

from typing import Optional
from fastapi import APIRouter, Request

from ..models import SyncRequest, SyncResult, FileChangedRequest, IndexStatus
from ..indexing.indexer import Indexer

router = APIRouter(tags=["indexing"])

# Lazy indexer creation (needs app state)
_indexer: Optional[Indexer] = None


def _get_indexer(request: Request) -> Indexer:
    global _indexer
    if _indexer is None:
        _indexer = Indexer(
            config=request.app.state.config,
            manager=request.app.state.manager,
            embedding_provider=request.app.state.embedding_provider,
            bm25=request.app.state.bm25,
        )
    return _indexer


@router.post("/index/sync", response_model=SyncResult)
async def sync_workspace(request: Request, body: SyncRequest):
    indexer = _get_indexer(request)
    stats = await indexer.sync_workspace()
    return SyncResult(**stats)


@router.post("/index/file-changed")
async def file_changed(request: Request, body: FileChangedRequest):
    indexer = _get_indexer(request)
    await indexer.sync_file(body.rel_path, body.event)
    return {"status": "ok"}


@router.get("/index/status", response_model=IndexStatus)
async def index_status(request: Request):
    config = request.app.state.config
    provider = request.app.state.embedding_provider
    bm25 = request.app.state.bm25
    manager = request.app.state.manager

    # Count total chunks across all connections
    total_chunks = 0
    for _, store in manager.get_enabled_stores():
        try:
            total_chunks += await store.count()
        except Exception:
            pass

    indexer = _get_indexer(request)
    total_files = len(indexer._file_meta)

    return IndexStatus(
        total_files=total_files,
        total_chunks=total_chunks,
        embedding_provider=provider.name,
        embedding_model=provider.model,
    )
