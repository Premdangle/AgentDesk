"""Search endpoints — hybrid, semantic, keyword."""

from fastapi import APIRouter, Request

from ..models import SearchRequest, SearchResponse, SearchResultItem
from ..search.hybrid import hybrid_search

router = APIRouter(tags=["search"])


@router.post("/search", response_model=SearchResponse)
async def search_hybrid(request: Request, body: SearchRequest):
    manager = request.app.state.manager
    provider = request.app.state.embedding_provider
    bm25 = request.app.state.bm25

    results, embed_ms, search_ms = await hybrid_search(
        query=body.query,
        manager=manager,
        embedding_provider=provider,
        bm25_index=bm25,
        top_k=body.top_k,
        semantic_weight=body.semantic_weight,
        keyword_weight=body.keyword_weight,
        connection_ids=body.connection_ids,
    )

    items = [
        SearchResultItem(
            id=r.id,
            content=r.content,
            score=r.score,
            metadata=r.metadata,
            source_connection=r.metadata.get("source_connection", ""),
            source_provider=r.metadata.get("source_provider", ""),
        )
        for r in results
        if r.score >= body.min_score
    ]

    return SearchResponse(
        results=items,
        query_embedding_ms=round(embed_ms, 1),
        search_ms=round(search_ms, 1),
        total_results=len(items),
    )


@router.post("/search/semantic", response_model=SearchResponse)
async def search_semantic(request: Request, body: SearchRequest):
    """Semantic-only search (no BM25)."""
    manager = request.app.state.manager
    provider = request.app.state.embedding_provider

    import time
    t0 = time.time()
    embedding = await provider.embed_text(body.query)
    embed_ms = (time.time() - t0) * 1000

    t1 = time.time()
    results = await manager.search_all(embedding, body.top_k, body.connection_ids)
    search_ms = (time.time() - t1) * 1000

    items = [
        SearchResultItem(id=r.id, content=r.content, score=r.score, metadata=r.metadata)
        for r in results if r.score >= body.min_score
    ]

    return SearchResponse(results=items, query_embedding_ms=round(embed_ms, 1), search_ms=round(search_ms, 1), total_results=len(items))


@router.post("/search/keyword", response_model=SearchResponse)
async def search_keyword(request: Request, body: SearchRequest):
    """BM25 keyword-only search (no embeddings)."""
    bm25 = request.app.state.bm25
    results = bm25.search(body.query, body.top_k)

    items = [
        SearchResultItem(id=r.chunk_id, content=r.content, score=r.score, metadata=r.metadata)
        for r in results
    ]

    return SearchResponse(results=items, total_results=len(items))
