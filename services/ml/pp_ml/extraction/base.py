from typing import Protocol

from pydantic import BaseModel, Field

from ..schemas import ImageIn, Salt


class RawConfidences(BaseModel):
    brand_name: float = Field(ge=0, le=1)
    salts: float = Field(ge=0, le=1)
    strength: float = Field(ge=0, le=1)
    batch_number: float = Field(ge=0, le=1)
    expiry: float = Field(ge=0, le=1)
    manufacturer: float = Field(ge=0, le=1)


class RawExtraction(BaseModel):
    """What the vision model returns (also the Gemini response_schema). Text exactly as printed."""

    is_medicine: bool = Field(description="True only if the image shows a medicine strip, box or label")
    brand_name: str | None = Field(description="Brand as printed, e.g. 'Telma 40'. null if not visible")
    salts: list[Salt] = Field(description="Active ingredients with strength as printed")
    strength: str | None = None
    dosage_form: str | None = Field(default=None, description="tablet, capsule, syrup...")
    batch_number: str | None = None
    expiry_text: str | None = Field(default=None, description="Expiry exactly as printed, e.g. 'EXP. 08/2027'")
    mfg_text: str | None = None
    manufacturer: str | None = None
    mrp_inr: float | None = None
    is_cut_piece: bool = Field(description="True if this is a piece cut from a larger strip")
    h2_qr_present: bool = False
    blurry: bool = False
    glare: bool = False
    cropped: bool = False
    confidences: RawConfidences


class Extractor(Protocol):
    name: str

    async def extract(self, images: list[ImageIn]) -> RawExtraction: ...
