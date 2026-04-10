"""Training data ingestion — embed chat pairs and write to all connected DBs."""

import time
from fastapi import APIRouter, Request
from pydantic import BaseModel

from ..connections.base import DocumentChunk

router = APIRouter(tags=["training"])


class IngestRequest(BaseModel):
    workspace_path: str
    agent_name: str
    system_prompt: str
    user_message: str
    assistant_message: str


class IngestResult(BaseModel):
    chunks_written: int
    connections_written: int
    embedding_ms: float


@router.post("/training/ingest", response_model=IngestResult)
async def ingest_training_pair(request: Request, body: IngestRequest):
    """Embed a chat Q&A pair and upsert to all connected vector DBs."""
    manager = request.app.state.manager
    provider = request.app.state.embedding_provider
    bm25 = request.app.state.bm25

    # Build the training text: combine system + user + assistant
    training_text = f"System: {body.system_prompt[:500]}\n\nUser: {body.user_message}\n\nAssistant: {body.assistant_message}"

    # Embed
    t0 = time.time()
    embedding = await provider.embed_text(training_text[:8192])
    embedding_ms = (time.time() - t0) * 1000

    # Create a document chunk with training metadata
    timestamp = int(time.time() * 1000)
    chunk = DocumentChunk(
        id=f"training:{body.agent_name}:{timestamp}",
        content=training_text,
        embedding=embedding,
        metadata={
            "type": "training",
            "agentName": body.agent_name,
            "timestamp": timestamp,
            "relPath": f"training/{body.agent_name}",
            "chunkIndex": 0,
            "userMessage": body.user_message[:500],
            "workspacePath": body.workspace_path,
        },
    )

    # Upsert to all enabled connections
    results = await manager.upsert_all([chunk])
    connections_written = sum(1 for r in results.values() if r.upserted > 0)

    # Also add to BM25 index
    bm25.add_document({
        "id": chunk.id,
        "content": training_text,
        "metadata": chunk.metadata,
    })

    return IngestResult(
        chunks_written=1,
        connections_written=connections_written,
        embedding_ms=round(embedding_ms, 1),
    )
