"""Build providers from Settings. The only place that knows concrete classes."""

from dataclasses import dataclass

from .config import Settings, Thresholds, load_thresholds
from .embedding.base import Embedder
from .extraction.base import Extractor
from .rerank.base import Reranker


@dataclass
class Providers:
    extractor: Extractor
    embedder: Embedder
    reranker: Reranker | None
    thresholds: Thresholds


def build(settings: Settings) -> Providers:
    extractor: Extractor
    if settings.extractor == "gemini":
        from .extraction.gemini import GeminiExtractor

        assert settings.gemini_api_key
        extractor = GeminiExtractor(settings.gemini_api_key, settings.gemini_model, settings.gemini_timeout_s)
    else:
        from .extraction.stub import StubExtractor

        extractor = StubExtractor()

    embedder: Embedder
    if settings.embedder == "vertex":
        from .embedding.vertex import VertexEmbedder

        embedder = VertexEmbedder(settings.gcp_project, settings.gcp_location, settings.embedding_dim)
    else:
        from .embedding.stub import StubEmbedder

        embedder = StubEmbedder(settings.embedding_dim)

    reranker: Reranker | None = None
    if settings.reranker == "gemini":
        from .rerank.gemini import GeminiReranker

        assert settings.gemini_api_key
        reranker = GeminiReranker(settings.gemini_api_key, settings.gemini_model, settings.gemini_timeout_s)
    # "stub" and "none" both mean: no rerank, decide on kNN scores alone.

    return Providers(extractor, embedder, reranker, load_thresholds())
