"""Embedding provider abstraction."""

from __future__ import annotations
from abc import ABC, abstractmethod


class EmbeddingProvider(ABC):
    name: str
    model: str
    dimensions: int

    @abstractmethod
    async def embed_text(self, text: str) -> list[float]: ...

    @abstractmethod
    async def embed_batch(self, texts: list[str]) -> list[list[float]]: ...


_provider_cache: dict[str, EmbeddingProvider] = {}


def get_embedding_provider(provider: str, api_key: str = "") -> EmbeddingProvider:
    """Factory: get or create an embedding provider by name."""
    cache_key = f"{provider}:{api_key[:8] if api_key else 'none'}"
    if cache_key in _provider_cache:
        return _provider_cache[cache_key]

    if provider == "local":
        from .local import LocalEmbeddingProvider
        instance = LocalEmbeddingProvider()
    elif provider == "openai":
        from .openai import OpenAIEmbeddingProvider
        instance = OpenAIEmbeddingProvider(api_key)
    elif provider == "gemini":
        from .gemini import GeminiEmbeddingProvider
        instance = GeminiEmbeddingProvider(api_key)
    else:
        raise ValueError(f"Unknown embedding provider: {provider}")

    _provider_cache[cache_key] = instance
    return instance
