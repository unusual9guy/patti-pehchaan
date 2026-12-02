from fastapi.testclient import TestClient

from .conftest import AUTH, b64


def test_auth_required(client: TestClient) -> None:
    r = client.post("/v1/extract", json={"images": [{"b64": b64(b"x")}]})
    assert r.status_code == 401


def test_extract_default_fixture(client: TestClient) -> None:
    r = client.post("/v1/extract", json={"images": [{"b64": b64(b"any photo")}]}, headers=AUTH)
    assert r.status_code == 200
    body = r.json()
    assert body["fields"]["brand_name"] == "Telma 40"
    assert body["fields"]["expiry_month"] == "2027-08"
    assert body["needs_retake_reason"] is None


def test_extract_marker_fixture(client: TestClient) -> None:
    r = client.post("/v1/extract", json={"images": [{"b64": b64(b"PP_FIXTURE:blurry")}]}, headers=AUTH)
    assert r.json()["needs_retake_reason"] == "blurry"


def test_embed_dim(client: TestClient) -> None:
    r = client.post("/v1/embed", json={"image": {"b64": b64(b"abc")}}, headers=AUTH)
    assert r.json()["dim"] == 1408


def test_identify_empty_cabinet(client: TestClient) -> None:
    r = client.post("/v1/identify", json={"query_image": {"b64": b64(b"q")}, "candidates": []}, headers=AUTH)
    assert r.json()["decision"] == "not_in_cabinet"
