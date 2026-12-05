"""FastAPI app. Internal service: only apps/api calls it, with a shared bearer token.

POST /v1/extract   ExtractRequest  -> ExtractResponse
POST /v1/embed     EmbedRequest    -> EmbedResponse
POST /v1/identify  IdentifyRequest -> IdentifyResponse
GET  /healthz
Images are never logged; logs carry sizes, model names and latency only.
"""

import hmac
import logging
import time
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException

from .config import Settings, get_settings
from .extraction.postprocess import finalize
from .extraction.qr import decode_h2
from .identify.service import identify
from .providers import Providers, build
from .schemas import (
    EmbedRequest,
    EmbedResponse,
    ExtractRequest,
    ExtractResponse,
    IdentifyRequest,
    IdentifyResponse,
)

log = logging.getLogger("pp_ml")


def create_app(settings: Settings | None = None, providers: Providers | None = None) -> FastAPI:
    s = settings or get_settings()
    p = providers or build(s)
    app = FastAPI(title="pp-ml", version="0.1.0")

    def auth(authorization: Annotated[str | None, Header()] = None) -> None:
        expected = f"Bearer {s.ml_shared_secret}"
        if not authorization or not hmac.compare_digest(authorization, expected):
            raise HTTPException(status_code=401, detail="unauthorized")

    @app.get("/healthz")
    def healthz() -> dict[str, str]:
        return {
            "status": "ok",
            "extractor": p.extractor.name,
            "embedder": p.embedder.name,
            "reranker": p.reranker.name if p.reranker else "none",
        }

    @app.post("/v1/extract", dependencies=[Depends(auth)])
    async def extract(req: ExtractRequest) -> ExtractResponse:
        t0 = time.perf_counter()
        try:
            raw = await p.extractor.extract(req.images)
        except Exception as e:  # provider failure -> 502, API replies error_generic and retries
            log.error("extract failed: %s", type(e).__name__)
            raise HTTPException(status_code=502, detail="extractor_failed") from e
        h2 = decode_h2(req.images)
        if h2:  # QR beats OCR for batch and expiry only
            raw.batch_number, raw.expiry_text, raw.h2_qr_present = h2.batch, h2.expiry_text, True
            raw.confidences.batch_number = raw.confidences.expiry = 1.0
        ms = int((time.perf_counter() - t0) * 1000)
        log.info("extract ok model=%s images=%d ms=%d", p.extractor.name, len(req.images), ms)
        return finalize(raw, p.extractor.name, ms)

    @app.post("/v1/embed", dependencies=[Depends(auth)])
    async def embed(req: EmbedRequest) -> EmbedResponse:
        vec = await p.embedder.embed(req.image)
        return EmbedResponse(model=p.embedder.name, dim=len(vec), embedding=vec)

    @app.post("/v1/identify", dependencies=[Depends(auth)])
    async def identify_route(req: IdentifyRequest) -> IdentifyResponse:
        return await identify(req, p.thresholds, p.reranker)

    return app
