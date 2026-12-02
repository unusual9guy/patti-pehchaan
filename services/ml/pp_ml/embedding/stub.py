"""Keyless embedder: L2-normalised byte histogram, zero-padded to dim.

Similar byte content -> similar vectors, so identification flows are testable offline.
It is NOT a visual model; production refuses it (config._guard).
"""

import base64
import math

from ..schemas import ImageIn


class StubEmbedder:
    name = "stub-byte-histogram"

    def __init__(self, dim: int = 1408) -> None:
        self.dim = dim

    async def embed(self, image: ImageIn) -> list[float]:
        data = base64.b64decode(image.b64)
        hist = [0.0] * 256
        for b in data:
            hist[b] += 1.0
        norm = math.sqrt(sum(v * v for v in hist)) or 1.0
        return [v / norm for v in hist] + [0.0] * (self.dim - 256)
