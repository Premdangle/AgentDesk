"""BM25 keyword search index."""

from __future__ import annotations
import json
import re
from pathlib import Path
from dataclasses import dataclass

from rank_bm25 import BM25Okapi


@dataclass
class BM25Result:
    chunk_id: str
    content: str
    score: float
    metadata: dict


def tokenize(text: str) -> list[str]:
    """Simple tokenizer: lowercase, split on non-alphanumeric, filter short tokens."""
    return [t for t in re.split(r"[^a-z0-9_]+", text.lower()) if 2 <= len(t) <= 50]


class BM25Index:
    def __init__(self):
        self._corpus: list[list[str]] = []  # tokenized docs
        self._docs: list[dict] = []  # metadata for each doc
        self._bm25: BM25Okapi | None = None

    def build(self, documents: list[dict]) -> None:
        """Build BM25 index from documents. Each doc: {id, content, metadata}."""
        self._docs = documents
        self._corpus = [tokenize(d["content"]) for d in documents]
        if self._corpus:
            self._bm25 = BM25Okapi(self._corpus)
        else:
            self._bm25 = None

    def search(self, query: str, top_k: int = 20) -> list[BM25Result]:
        if not self._bm25 or not self._corpus:
            return []

        tokens = tokenize(query)
        if not tokens:
            return []

        scores = self._bm25.get_scores(tokens)
        ranked = sorted(enumerate(scores), key=lambda x: x[1], reverse=True)

        results: list[BM25Result] = []
        for idx, score in ranked[:top_k]:
            if score <= 0:
                break
            doc = self._docs[idx]
            results.append(BM25Result(
                chunk_id=doc["id"],
                content=doc["content"],
                score=float(score),
                metadata=doc.get("metadata", {}),
            ))
        return results

    def add_document(self, doc: dict) -> None:
        """Add a single document incrementally. Rebuilds BM25 (cheap for <100k docs)."""
        # Remove existing chunks for the same relPath
        rel_path = doc.get("metadata", {}).get("relPath", "")
        if rel_path:
            self._docs = [d for d in self._docs if d.get("metadata", {}).get("relPath") != rel_path]

        self._docs.append(doc)
        self._corpus = [tokenize(d["content"]) for d in self._docs]
        if self._corpus:
            self._bm25 = BM25Okapi(self._corpus)

    def remove_by_path(self, rel_path: str) -> None:
        self._docs = [d for d in self._docs if d.get("metadata", {}).get("relPath") != rel_path]
        self._corpus = [tokenize(d["content"]) for d in self._docs]
        self._bm25 = BM25Okapi(self._corpus) if self._corpus else None

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(self._docs, separators=(",", ":")))

    def load(self, path: Path) -> None:
        if not path.exists():
            return
        try:
            self._docs = json.loads(path.read_text())
            self._corpus = [tokenize(d["content"]) for d in self._docs]
            if self._corpus:
                self._bm25 = BM25Okapi(self._corpus)
        except Exception:
            pass

    @property
    def doc_count(self) -> int:
        return len(self._docs)
