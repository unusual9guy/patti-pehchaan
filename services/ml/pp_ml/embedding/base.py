from typing import Protocol

from ..schemas import ImageIn


class Embedder(Protocol):
    name: str
    dim: int

    async def embed(self, image: ImageIn) -> list[float]: ...
