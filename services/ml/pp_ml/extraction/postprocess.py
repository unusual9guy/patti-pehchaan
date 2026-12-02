"""Deterministic post-processing of a RawExtraction: date normalisation and retake decisions."""

import re

from ..schemas import Confidences, ExtractionFields, ExtractResponse, ImageQuality, RetakeReason
from .base import RawExtraction

MONTHS = {
    m: i
    for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1)
}
MONTHS["sept"] = 9

_NUMERIC = re.compile(r"(?<!\d)(0?[1-9]|1[0-2])\s*[/\-.]\s*(\d{4}|\d{2})(?!\d)")
_ISO = re.compile(r"(?<!\d)(20\d{2})\s*[/\-.]\s*(0?[1-9]|1[0-2])(?!\d)")
_NAMED = re.compile(
    r"\b(jan|feb|mar|apr|may|jun|jul|aug|sept|sep|oct|nov|dec)[a-z]*\.?\s*[/\-.,']?\s*(\d{4}|\d{2})(?!\d)",
    re.IGNORECASE,
)

MIN_FIELD_CONF = 0.6


def _year(y: str) -> int:
    n = int(y)
    return 2000 + n if n < 100 else n


def parse_month(text: str | None) -> str | None:
    """'EXP. 08/2027' | 'Exp AUG.27' | '2027-08' | '8-27' -> '2027-08'. None if no month/year found.
    Full dates like '15/08/2027' are rejected (strips print month precision); returns None."""
    if not text:
        return None
    t = text.strip()
    if re.search(r"\d{1,2}\s*[/\-.]\s*\d{1,2}\s*[/\-.]\s*\d{2,4}", t):
        return None
    for rx, order in ((_ISO, "ym"), (_NAMED, "Ny"), (_NUMERIC, "my")):
        m = rx.search(t)
        if not m:
            continue
        if order == "ym":
            year, month = int(m.group(1)), int(m.group(2))
        elif order == "Ny":
            month, year = MONTHS[m.group(1).lower()], _year(m.group(2))
        else:
            month, year = int(m.group(1)), _year(m.group(2))
        if 2000 <= year <= 2099 and 1 <= month <= 12:
            return f"{year:04d}-{month:02d}"
    return None


def retake_reason(raw: RawExtraction) -> RetakeReason | None:
    c = raw.confidences
    if not raw.is_medicine:
        return "not_medicine"
    name_known = bool(raw.brand_name and c.brand_name >= MIN_FIELD_CONF) or bool(
        raw.salts and c.salts >= MIN_FIELD_CONF
    )
    if raw.is_cut_piece and (not name_known or raw.expiry_text is None):
        return "cut_piece_missing_details"
    if not name_known:
        if raw.blurry:
            return "blurry"
        if raw.glare:
            return "glare"
        if raw.cropped:
            return "cropped"
        return "unreadable"
    return None


def finalize(raw: RawExtraction, model: str, latency_ms: int) -> ExtractResponse:
    expiry_month = parse_month(raw.expiry_text)
    conf = raw.confidences.model_dump()
    if raw.expiry_text and expiry_month is None:
        conf["expiry"] = 0.0  # printed but unparseable: force the caregiver to fix it
    return ExtractResponse(
        fields=ExtractionFields(
            brand_name=raw.brand_name,
            salts=raw.salts,
            strength=raw.strength,
            dosage_form=raw.dosage_form,
            batch_number=raw.batch_number,
            expiry_raw=raw.expiry_text,
            expiry_month=expiry_month,
            mfg_month=parse_month(raw.mfg_text),
            manufacturer=raw.manufacturer,
            mrp_inr=raw.mrp_inr,
            is_cut_piece=raw.is_cut_piece,
            h2_qr_present=raw.h2_qr_present,
        ),
        confidences=Confidences(**conf),
        image_quality=ImageQuality(blurry=raw.blurry, glare=raw.glare, cropped=raw.cropped),
        needs_retake_reason=retake_reason(raw),
        model=model,
        latency_ms=latency_ms,
    )
