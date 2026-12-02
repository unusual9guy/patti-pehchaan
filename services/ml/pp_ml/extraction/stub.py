"""Keyless extractor for dev/tests. Picks a fixture by the image's sha256, else the default fixture.

fixtures/extract/<sha256>.json overrides; fixtures/extract/default.json is the fallback.
An image whose bytes contain b"PP_FIXTURE:<name>" uses fixtures/extract/<name>.json (handy for tests).
"""

import base64
import hashlib
import re
from pathlib import Path

from ..config import ML_ROOT
from ..schemas import ImageIn
from .base import RawExtraction

FIXTURES = ML_ROOT / "fixtures" / "extract"
_MARKER = re.compile(rb"PP_FIXTURE:([a-z0-9_\-]+)")


class StubExtractor:
    name = "stub-extractor"

    def __init__(self, fixtures: Path = FIXTURES) -> None:
        self._dir = fixtures

    async def extract(self, images: list[ImageIn]) -> RawExtraction:
        data = base64.b64decode(images[0].b64)
        m = _MARKER.search(data)
        candidates = []
        if m:
            candidates.append(self._dir / f"{m.group(1).decode()}.json")
        candidates.append(self._dir / f"{hashlib.sha256(data).hexdigest()}.json")
        candidates.append(self._dir / "default.json")
        for p in candidates:
            if p.exists():
                return RawExtraction.model_validate_json(p.read_text())
        raise FileNotFoundError("no extraction fixture found")
