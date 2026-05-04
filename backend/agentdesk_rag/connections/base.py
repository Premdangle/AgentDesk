"""Abstract VectorStore protocol."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class DocumentChunk:
    id: str
    content: str
    embedding: list[float]
    metadata: dict = field(default_factory=dict)


@dataclass
class SearchResult:
    id: str
    content: str
    score: float
    metadata: dict = field(default_factory=dict)


@dataclass
class UpsertResult:
    upserted: int


@dataclass
class TestResult:
    ok: bool
    error: Optional[str] = None


class VectorStore(ABC):
    provider: str

    @abstractmethod
    async def test_connection(self) -> TestResult: ...

    @abstractmethod
    async def upsert(self, chunks: list[DocumentChunk]) -> UpsertResult: ...

    @abstractmethod
    async def search(self, embedding: list[float], top_k: int) -> list[SearchResult]: ...

    @abstractmethod
    async def delete_by_path(self, rel_path: str) -> None: ...

    @abstractmethod
    async def count(self) -> int: ...

    async def close(self) -> None:
        pass
