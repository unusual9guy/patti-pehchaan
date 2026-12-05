"""Schedule H2 QR decode. The QR may supply batch and expiry only, never dosing. Payload format: fixtures/README.md."""

import base64
import binascii
import io
import re
from dataclasses import dataclass

import numpy as np
import zxingcpp
from PIL import Image

from ..schemas import ImageIn
from .postprocess import parse_month

_KEYS = {"BN": "batch", "BATCH": "batch", "EXP": "expiry", "EXPIRY": "expiry"}


@dataclass(frozen=True)
class H2Data:
    batch: str
    expiry_text: str


def parse_h2_payload(text: str) -> H2Data | None:
    """'BN=A1|EXP=08/2027' -> H2Data. None unless both batch and a month-precision expiry parse."""
    found: dict[str, str] = {}
    for part in re.split(r"[|;\n]", text):
        key, sep, value = part.partition("=")
        field = _KEYS.get(key.strip().upper())
        if sep and field and value.strip():
            found[field] = value.strip()
    if "batch" in found and "expiry" in found and parse_month(found["expiry"]):
        return H2Data(found["batch"], found["expiry"])
    return None


def decode_h2(images: list[ImageIn]) -> H2Data | None:
    for img in images:
        try:
            pixels = np.array(Image.open(io.BytesIO(base64.b64decode(img.b64))).convert("L"))
        except (binascii.Error, OSError, ValueError, Image.DecompressionBombError):
            continue  # not a decodable (or absurdly large) image: OCR result stands
        for code in zxingcpp.read_barcodes(pixels):
            data = parse_h2_payload(code.text)
            if data:
                return data
    return None
