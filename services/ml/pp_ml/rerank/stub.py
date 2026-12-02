"""Keyless reranker: returns None-equivalent behaviour by echoing the kNN score (set by the caller)."""

from ..schemas import ImageIn


class StubReranker:
    name = "stub-reranker"

    async def same_probability(self, query: ImageIn, references: list[ImageIn]) -> float:
        raise NotImplementedError  # identify service treats stub as "no rerank"; never called
