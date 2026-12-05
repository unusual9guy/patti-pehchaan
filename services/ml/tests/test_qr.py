import io

import numpy as np
import pytest
import zxingcpp
from fastapi.testclient import TestClient
from PIL import Image

from pp_ml.extraction.qr import parse_h2_payload

from .conftest import AUTH, b64


def qr_png(text: str) -> bytes:
    barcode = zxingcpp.create_barcode(text, zxingcpp.BarcodeFormat.QRCode)
    pixels = np.array(zxingcpp.write_barcode_to_image(barcode, scale=6, add_quiet_zones=True))
    buf = io.BytesIO()
    Image.fromarray(pixels).save(buf, format="PNG")
    return buf.getvalue()


def extract(client: TestClient, photo: bytes) -> dict:
    r = client.post("/v1/extract", json={"images": [{"b64": b64(photo), "mime_type": "image/png"}]}, headers=AUTH)
    assert r.status_code == 200
    return r.json()


def test_qr_overrides_conflicting_ocr(client: TestClient) -> None:
    # stub OCR says Telma 40 / exp 08/2027; QR says otherwise
    body = extract(client, qr_png("BN=QR123X|EXP=03/2029"))
    assert body["fields"]["batch_number"] == "QR123X"
    assert body["fields"]["expiry_month"] == "2029-03"
    assert body["fields"]["h2_qr_present"] is True
    assert body["confidences"]["batch_number"] == 1.0
    assert body["confidences"]["expiry"] == 1.0
    assert body["fields"]["brand_name"] == "Telma 40"  # QR never touches other fields


def test_no_qr_leaves_ocr_unchanged(client: TestClient) -> None:
    before = extract(client, b"any photo")
    assert before["fields"]["expiry_month"] == "2027-08"
    assert before["fields"]["h2_qr_present"] is False


def test_unparseable_payload_falls_back_to_ocr(client: TestClient) -> None:
    plain = extract(client, b"any photo")
    body = extract(client, qr_png("https://example.com/not-h2"))
    assert body["fields"] == plain["fields"]
    assert body["confidences"] == plain["confidences"]


def test_decompression_bomb_leaves_ocr_unchanged(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    plain = extract(client, b"any photo")
    monkeypatch.setattr(Image, "MAX_IMAGE_PIXELS", 10)  # any real photo now counts as a bomb
    body = extract(client, qr_png("BN=QR123X|EXP=03/2029"))
    assert body["fields"] == plain["fields"]
    assert body["confidences"] == plain["confidences"]


def test_parse_payload() -> None:
    assert parse_h2_payload("BN=A1|EXP=08/2027") is not None
    assert parse_h2_payload("BN=A1|EXP=garbage") is None
    assert parse_h2_payload("EXP=08/2027") is None
    assert parse_h2_payload("") is None
