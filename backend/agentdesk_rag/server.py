"""FastAPI application factory."""

import time
from contextlib import asynccontextmanager

from fastapi import FastAPI

from .config import AppConfig
from .connections.manager import ConnectionManager
from .embeddings.base import get_embedding_provider
from .search.bm25 import BM25Index


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown lifecycle."""
    config: AppConfig = app.state.config
    manager: ConnectionManager = app.state.manager

    # Auto-create default chroma_embedded connection if no connections exist
    if not manager.list_connections():
        manager.add_connection({
            "name": "Built-in (Local)",
            "provider": "chroma_embedded",
            "collection": "agentdesk_default",
            "enabled": True,
        })

    # Load BM25 corpus if available
    bm25: BM25Index = app.state.bm25
    bm25.load(config.bm25_corpus_file)

    yield

    # Shutdown: close all connections
    await manager.close_all()


def create_app(workspace_path: str) -> FastAPI:
    config = AppConfig(workspace_path=workspace_path)

    app = FastAPI(
        title="AgentDesk RAG Engine",
        version="0.1.0",
        lifespan=lifespan,
    )

    # Attach state
    app.state.config = config
    app.state.start_time = time.time()
    app.state.manager = ConnectionManager(config)
    app.state.bm25 = BM25Index()
    app.state.embedding_provider = get_embedding_provider("local")

    # Register routes
    from .routes import health, connections, search, indexing, embeddings, training, context, compress, file_context
    app.include_router(health.router, prefix="/api/v1")
    app.include_router(connections.router, prefix="/api/v1")
    app.include_router(search.router, prefix="/api/v1")
    app.include_router(indexing.router, prefix="/api/v1")
    app.include_router(embeddings.router, prefix="/api/v1")
    app.include_router(training.router, prefix="/api/v1")
    app.include_router(context.router, prefix="/api/v1")
    app.include_router(compress.router, prefix="/api/v1")
    app.include_router(file_context.router, prefix="/api/v1")

    return app
