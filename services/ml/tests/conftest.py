import base64

import pytest
from fastapi.testclient import TestClient

from pp_ml.app import create_app
from pp_ml.config import Settings


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


@pytest.fixture
def client() -> TestClient:
    s = Settings(app_env="test", ml_shared_secret="test-secret", extractor="stub", embedder="stub", reranker="none")
    return TestClient(create_app(s))


AUTH = {"Authorization": "Bearer test-secret"}
