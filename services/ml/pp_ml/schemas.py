"""HTTP contract. Mirrored in packages/shared/src/extraction.ts (zod). Change both together."""

from typing import Literal

from pydantic import BaseModel, Field

RetakeReason = Literal["blurry", "glare", "cropped", "not_medicine", "cut_piece_missing_details", "unreadable"]
Decision = Literal["answer", "ask_chemist", "not_in_cabinet"]
ViewHint = Literal["front", "back", "box", "prescription", "piece", "loose_tablet", "unknown"]


class ImageIn(BaseModel):
    b64: str = Field(description="base64-encoded image bytes")
    mime_type: str = "image/jpeg"
    view_hint: ViewHint = "unknown"


class Salt(BaseModel):
    name: str
    strength: str | None = None


class ExtractionFields(BaseModel):
    brand_name: str | None
    salts: list[Salt]
    strength: str | None
    dosage_form: str | None
    batch_number: str | None
    expiry_raw: str | None
    expiry_month: str | None = Field(pattern=r"^\d{4}-\d{2}$", default=None)
    mfg_month: str | None = Field(pattern=r"^\d{4}-\d{2}$", default=None)
    manufacturer: str | None
    mrp_inr: float | None
    is_cut_piece: bool
    h2_qr_present: bool


class Confidences(BaseModel):
    brand_name: float = Field(ge=0, le=1)
    salts: float = Field(ge=0, le=1)
    strength: float = Field(ge=0, le=1)
    batch_number: float = Field(ge=0, le=1)
    expiry: float = Field(ge=0, le=1)
    manufacturer: float = Field(ge=0, le=1)


class ImageQuality(BaseModel):
    blurry: bool
    glare: bool
    cropped: bool


class ExtractRequest(BaseModel):
    images: list[ImageIn] = Field(min_length=1, max_length=4)


class ExtractResponse(BaseModel):
    fields: ExtractionFields
    confidences: Confidences
    image_quality: ImageQuality
    needs_retake_reason: RetakeReason | None
    model: str
    latency_ms: int


class EmbedRequest(BaseModel):
    image: ImageIn


class EmbedResponse(BaseModel):
    model: str
    dim: int
    embedding: list[float]


class CandidateIn(BaseModel):
    medicine_id: str
    knn_score: float = Field(ge=-1, le=1)
    reference_images: list[ImageIn] = Field(default_factory=list, max_length=4)


class IdentifyRequest(BaseModel):
    query_image: ImageIn
    candidates: list[CandidateIn] = Field(max_length=50)


class CandidateOut(BaseModel):
    medicine_id: str
    knn_score: float
    rerank_score: float | None
    score: float


class ThresholdsOut(BaseModel):
    t_answer: float
    margin: float
    t_none: float


class IdentifyResponse(BaseModel):
    decision: Decision
    medicine_id: str | None
    top_score: float | None
    margin: float | None
    candidates: list[CandidateOut]
    thresholds: ThresholdsOut
