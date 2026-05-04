"""Hybrid search: BM25 keyword + semantic vector search with RRF merge."""

import time
from typing import List, Optional

from ..connections.base import SearchResult
from ..connections.manager import ConnectionManager
from ..embeddings.base import EmbeddingProvider
from .bm25 import BM25Index


RRF_K = 60  # Standard RRF constant


async def hybrid_search(
    query: str,
    manager: ConnectionManager,
    embedding_provider: EmbeddingProvider,
    bm25_index: BM25Index,
    top_k: int = 10,
    semantic_weight: float = 0.7,
    keyword_weight: float = 0.3,
    connection_ids: Optional[List[str]] = None,
) -> tuple[list[SearchResult], float, float]:
    """
    Perform hybrid search combining semantic vector search with BM25 keyword search.
    Returns (results, embedding_ms, search_ms).
    """

    # 1. Embed the query
    t0 = time.time()
    query_embedding = await embedding_provider.embed_text(query)
    embedding_ms = (time.time() - t0) * 1000

    # 2. Run both searches in parallel-ish
    t1 = time.time()

    # Semantic search across all DBs
    semantic_results = await manager.search_all(query_embedding, top_k * 2, connection_ids)

    # BM25 keyword search
    bm25_results = bm25_index.search(query, top_k * 2)

    search_ms = (time.time() - t1) * 1000

    # 3. Build rank maps
    semantic_ranks: dict[str, int] = {}
    for rank, r in enumerate(semantic_results):
        key = _result_key(r.metadata)
        if key not in semantic_ranks:
            semantic_ranks[key] = rank + 1

    keyword_ranks: dict[str, int] = {}
    for rank, r in enumerate(bm25_results):
        key = _bm25_key(r.metadata)
        if key not in keyword_ranks:
            keyword_ranks[key] = rank + 1

    # 4. Collect all unique documents
    all_keys = set(semantic_ranks.keys()) | set(keyword_ranks.keys())
    max_rank = top_k * 2 + 1  # Penalty rank for missing

    # 5. Compute RRF scores
    rrf_scores: dict[str, float] = {}
    for key in all_keys:
        s_rank = semantic_ranks.get(key, max_rank)
        k_rank = keyword_ranks.get(key, max_rank)
        rrf_scores[key] = (
            semantic_weight / (RRF_K + s_rank) +
            keyword_weight / (RRF_K + k_rank)
        )

    # 6. Sort by RRF score and build results
    sorted_keys = sorted(rrf_scores.keys(), key=lambda k: rrf_scores[k], reverse=True)

    # Build result lookup from both sources
    result_map: dict[str, SearchResult] = {}
    for r in semantic_results:
        key = _result_key(r.metadata)
        if key not in result_map:
            result_map[key] = r
    for r in bm25_results:
        key = _bm25_key(r.metadata)
        if key not in result_map:
            result_map[key] = SearchResult(
                id=r.chunk_id,
                content=r.content,
                score=0,
                metadata=r.metadata,
            )

    # 7. Return top-K with RRF scores
    final: list[SearchResult] = []
    for key in sorted_keys[:top_k]:
        if key in result_map:
            r = result_map[key]
            r.score = rrf_scores[key]
            final.append(r)

    return final, embedding_ms, search_ms


def _result_key(metadata: dict) -> str:
    return f"{metadata.get('relPath', '')}:{metadata.get('chunkIndex', 0)}"


def _bm25_key(metadata: dict) -> str:
    return f"{metadata.get('relPath', '')}:{metadata.get('chunkIndex', 0)}"
