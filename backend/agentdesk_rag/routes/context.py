"""Context optimization endpoint — selects the most relevant context chunks
for a given query within a token budget using the RAG embedding infrastructure."""

import asyncio
import time
from typing import Optional

import numpy as np
from fastapi import APIRouter, Request

router = APIRouter(tags=["context"])

# ── Pydantic models ────────────────────────────────────────────────────────────

from pydantic import BaseModel


class ContextChunk(BaseModel):
    text: str
    source: str        # e.g. "context:global/rules.md" or "memory:fact-1"
    source_type: str   # "context_file" | "memory" | "pinned"


class OptimizeRequest(BaseModel):
    query: str
    workspace_path: str
    agent_name: str = ""
    token_budget: int = 4000
    chunks: list[ContextChunk] = []
    include_workspace: bool = True
    top_k_workspace: int = 8
    relevance_threshold: float = 0.10


class SelectedChunk(BaseModel):
    text: str
    source: str
    source_type: str
    score: float
    tokens: int


class OptimizeResponse(BaseModel):
    selected: list[SelectedChunk]
    total_tokens: int
    budget_used_pct: float
    skipped_count: int
    elapsed_ms: float


# ── Helpers ───────────────────────────────────────────────────────────────────

def cosine_sim(a: list[float], b: list[float]) -> float:
    va, vb = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    denom = np.linalg.norm(va) * np.linalg.norm(vb)
    if denom == 0:
        return 0.0
    return float(np.dot(va, vb) / denom)


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


EMBED_TRUNCATE = 2000  # chars — quality doesn't degrade much above this


# ── Endpoint ──────────────────────────────────────────────────────────────────

@router.post("/context/optimize", response_model=OptimizeResponse)
async def optimize_context(request: Request, body: OptimizeRequest):
    t0 = time.time()
    provider = getattr(request.app.state, "embedding_provider", None)

    # Graceful degradation: if no embedding provider, return everything as-is
    if provider is None:
        selected = [
            SelectedChunk(
                text=c.text,
                source=c.source,
                source_type=c.source_type,
                score=1.0,
                tokens=estimate_tokens(c.text),
            )
            for c in body.chunks
        ]
        total = sum(s.tokens for s in selected)
        return OptimizeResponse(
            selected=selected,
            total_tokens=total,
            budget_used_pct=min(1.0, total / max(1, body.token_budget)),
            skipped_count=0,
            elapsed_ms=0.0,
        )

    # Embed query + all incoming chunks in parallel
    texts_to_embed = [body.query] + [
        c.text[:EMBED_TRUNCATE] for c in body.chunks
    ]

    try:
        embeddings = await asyncio.gather(
            *[provider.embed(t) for t in texts_to_embed]
        )
    except Exception:
        # Embedding failed — fall back to returning all chunks unscored
        selected = [
            SelectedChunk(
                text=c.text, source=c.source, source_type=c.source_type,
                score=0.5, tokens=estimate_tokens(c.text),
            )
            for c in body.chunks
        ]
        total = sum(s.tokens for s in selected)
        return OptimizeResponse(
            selected=selected,
            total_tokens=total,
            budget_used_pct=min(1.0, total / max(1, body.token_budget)),
            skipped_count=0,
            elapsed_ms=round((time.time() - t0) * 1000, 1),
        )

    query_embedding = embeddings[0]
    chunk_embeddings = embeddings[1:]

    # Score all incoming chunks
    candidates: list[SelectedChunk] = []
    for i, chunk in enumerate(body.chunks):
        score = cosine_sim(query_embedding, chunk_embeddings[i])
        candidates.append(SelectedChunk(
            text=chunk.text,
            source=chunk.source,
            source_type=chunk.source_type,
            score=round(score, 4),
            tokens=estimate_tokens(chunk.text),
        ))

    # Also pull workspace search results if requested
    if body.include_workspace:
        try:
            from ..search.hybrid import hybrid_search
            manager = request.app.state.manager
            bm25 = request.app.state.bm25
            ws_results, _, _ = await hybrid_search(
                query=body.query,
                manager=manager,
                embedding_provider=provider,
                bm25_index=bm25,
                top_k=body.top_k_workspace,
                semantic_weight=0.7,
                keyword_weight=0.3,
                connection_ids=None,
            )
            seen_sources = {c.source for c in candidates}
            for r in ws_results:
                src = f"workspace:{r.metadata.get('relPath', r.id)}"
                if src not in seen_sources:
                    seen_sources.add(src)
                    candidates.append(SelectedChunk(
                        text=r.content,
                        source=src,
                        source_type="workspace",
                        score=round(r.score, 4),
                        tokens=estimate_tokens(r.content),
                    ))
        except Exception:
            pass  # workspace search failing should never block context

    # Filter by relevance threshold, sort by score descending
    candidates = [c for c in candidates if c.score >= body.relevance_threshold]
    candidates.sort(key=lambda c: c.score, reverse=True)

    # Greedy pack into token budget
    selected: list[SelectedChunk] = []
    used_tokens = 0
    skipped = 0
    for c in candidates:
        if used_tokens + c.tokens <= body.token_budget:
            selected.append(c)
            used_tokens += c.tokens
        else:
            skipped += 1

    # Any chunks not scored (below threshold) count as skipped too
    skipped += len(body.chunks) - len([c for c in candidates if c.source_type != "workspace"])

    return OptimizeResponse(
        selected=selected,
        total_tokens=used_tokens,
        budget_used_pct=round(min(1.0, used_tokens / max(1, body.token_budget)), 3),
        skipped_count=max(0, skipped),
        elapsed_ms=round((time.time() - t0) * 1000, 1),
    )
