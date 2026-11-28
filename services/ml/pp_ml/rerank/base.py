from typing import Protocol

from ..schemas import ImageIn


class Reranker(Protocol):
    name: str

    async def same_probability(self, query: ImageIn, references: list[ImageIn]) -> float: ...
