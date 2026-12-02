"""Settings from env. Stub providers run with no keys; production refuses stubs."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
IDENTIFIER_CONFIG = REPO_ROOT / "packages" / "shared" / "config" / "identifier.json"
ML_ROOT = Path(__file__).resolve().parents[1]


class Thresholds(BaseSettings):
    t_answer: float = 0.85
    margin: float = 0.15
    t_none: float = 0.5
    knn_k: int = 20
    rerank_top_n: int = 3


def load_thresholds(path: Path = IDENTIFIER_CONFIG) -> Thresholds:
    """packages/shared/config/identifier.json is the single source of truth (falls back to defaults)."""
    if path.exists():
        raw = {k: v for k, v in json.loads(path.read_text()).items() if not k.startswith("_")}
        return Thresholds(**raw)
    return Thresholds()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    ml_shared_secret: str = Field(default="dev-secret", description="Bearer token the API sends")

    extractor: Literal["stub", "gemini"] = "stub"
    reranker: Literal["stub", "gemini", "none"] = "stub"
    embedder: Literal["stub", "vertex"] = "stub"

    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_s: float = 30.0

    gcp_project: str | None = None
    gcp_location: str = "asia-south1"
    embedding_dim: int = 1408

    @model_validator(mode="after")
    def _guard(self) -> "Settings":
        if "gemini" in (self.extractor, self.reranker) and not self.gemini_api_key:
            raise ValueError("GEMINI_API_KEY is required when EXTRACTOR or RERANKER is 'gemini'")
        if self.app_env == "production":
            stubs = [
                n
                for n, v in (("EXTRACTOR", self.extractor), ("EMBEDDER", self.embedder), ("RERANKER", self.reranker))
                if v == "stub"
            ]
            if stubs:
                raise ValueError(f"stub providers are not allowed in production: {', '.join(stubs)}")
            if self.ml_shared_secret == "dev-secret":
                raise ValueError("ML_SHARED_SECRET must be set in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
