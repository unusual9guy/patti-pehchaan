import pytest

from pp_ml.extraction.base import RawExtraction
from pp_ml.extraction.postprocess import finalize, parse_month


@pytest.mark.parametrize(
    ("text", "want"),
    [
        ("EXP. 08/2027", "2027-08"),
        ("Exp 8/27", "2027-08"),
        ("EXP AUG.27", "2027-08"),
        ("Expiry: Sept 2026", "2026-09"),
        ("EXP. DEC. 26", "2026-12"),
        ("2027-03", "2027-03"),
        ("Use before 11-2028", "2028-11"),
        ("15/08/2027", None),  # full dates are not how strips print expiry; force a fix
        ("13/2027", None),
        ("", None),
        (None, None),
    ],
)
def test_parse_month(text: str | None, want: str | None) -> None:
    assert parse_month(text) == want


def _raw(**kw: object) -> RawExtraction:
    base: dict[str, object] = {
        "is_medicine": True,
        "brand_name": "Telma 40",
        "salts": [{"name": "Telmisartan", "strength": "40 mg"}],
        "expiry_text": "EXP 08/2027",
        "is_cut_piece": False,
        "confidences": {
            "brand_name": 0.9,
            "salts": 0.9,
            "strength": 0.9,
            "batch_number": 0.9,
            "expiry": 0.9,
            "manufacturer": 0.9,
        },
    }
    base.update(kw)
    return RawExtraction.model_validate(base)


def test_good_strip_needs_no_retake() -> None:
    r = finalize(_raw(), "m", 1)
    assert r.needs_retake_reason is None
    assert r.fields.expiry_month == "2027-08"


def test_retake_reasons() -> None:
    assert finalize(_raw(is_medicine=False), "m", 1).needs_retake_reason == "not_medicine"
    blurry = _raw(brand_name=None, salts=[], blurry=True)
    assert finalize(blurry, "m", 1).needs_retake_reason == "blurry"
    assert finalize(_raw(brand_name=None, salts=[]), "m", 1).needs_retake_reason == "unreadable"
    assert (
        finalize(_raw(is_cut_piece=True, expiry_text=None), "m", 1).needs_retake_reason == "cut_piece_missing_details"
    )


def test_low_confidence_name_is_not_trusted() -> None:
    low = _raw(
        confidences={"brand_name": 0.3, "salts": 0.2, "strength": 0, "batch_number": 0, "expiry": 0, "manufacturer": 0}
    )
    assert finalize(low, "m", 1).needs_retake_reason == "unreadable"


def test_unparseable_expiry_zeroes_confidence() -> None:
    r = finalize(_raw(expiry_text="EXP 15/08/2027"), "m", 1)
    assert r.fields.expiry_month is None
    assert r.confidences.expiry == 0.0
