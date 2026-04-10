"""Connection CRUD endpoints."""

from fastapi import APIRouter, Request

from ..models import ConnectionCreate, ConnectionInfo, TestResult

router = APIRouter(tags=["connections"])


@router.get("/connections", response_model=list[ConnectionInfo])
async def list_connections(request: Request):
    manager = request.app.state.manager
    conns = manager.list_connections()
    results: list[ConnectionInfo] = []
    for c in conns:
        store = manager.get_store(c["id"])
        chunk_count = 0
        status = "disconnected"
        if store:
            try:
                chunk_count = await store.count()
                status = "connected"
            except Exception:
                status = "error"
        results.append(ConnectionInfo(
            id=c["id"],
            name=c.get("name", ""),
            provider=c.get("provider", ""),
            url=c.get("url", ""),
            collection=c.get("collection", ""),
            namespace=c.get("namespace", ""),
            enabled=c.get("enabled", True),
            status=status,
            chunk_count=chunk_count,
        ))
    return results


@router.post("/connections", response_model=ConnectionInfo)
async def add_connection(request: Request, body: ConnectionCreate):
    manager = request.app.state.manager
    conn_id = manager.add_connection(body.model_dump())
    config = manager.list_connections()
    c = next((x for x in config if x["id"] == conn_id), {})
    return ConnectionInfo(
        id=conn_id,
        name=c.get("name", body.name),
        provider=c.get("provider", body.provider),
        url=c.get("url", body.url),
        collection=c.get("collection", body.collection),
        namespace=c.get("namespace", ""),
        enabled=c.get("enabled", True),
        status="connected",
    )


@router.delete("/connections/{conn_id}")
async def remove_connection(request: Request, conn_id: str):
    manager = request.app.state.manager
    manager.remove_connection(conn_id)
    return {"status": "removed"}


@router.post("/connections/{conn_id}/test", response_model=TestResult)
async def test_connection(request: Request, conn_id: str):
    manager = request.app.state.manager
    store = manager.get_store(conn_id)
    if not store:
        return TestResult(ok=False, error="Connection not found")
    result = await store.test_connection()
    return TestResult(ok=result.ok, error=result.error)
