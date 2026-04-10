"""Health check and status endpoints."""

import time
import sys

from fastapi import APIRouter, Request

from ..models import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health(request: Request) -> HealthResponse:
    config = request.app.state.config
    manager = request.app.state.manager
    provider = request.app.state.embedding_provider
    start_time = request.app.state.start_time

    return HealthResponse(
        status="ok",
        connections=len(manager.get_enabled_stores()),
        uptime_s=round(time.time() - start_time, 1),
        embedding_provider=f"{provider.name} ({provider.model})",
        workspace_path=config.workspace_path,
    )


@router.post("/shutdown")
async def shutdown():
    """Graceful shutdown — Electron calls this before killing the process."""
    import asyncio
    loop = asyncio.get_event_loop()
    loop.call_later(0.5, sys.exit, 0)
    return {"status": "shutting_down"}
