"""Parse free-text generic names like 'Amlodipine 5mg + Atenolol 50mg Tablets IP' into salts/strength/form."""

import re
from dataclasses import dataclass, field

FORMS = {
    "tablet": "tablet",
    "tablets": "tablet",
    "tab": "tablet",
    "tabs": "tablet",
    "capsule": "capsule",
    "capsules": "capsule",
    "cap": "capsule",
    "caps": "capsule",
    "syrup": "syrup",
    "suspension": "suspension",
    "injection": "injection",
    "inj": "injection",
    "drops": "drops",
    "cream": "cream",
    "ointment": "ointment",
    "gel": "gel",
    "sachet": "sachet",
    "inhaler": "inhaler",
    "solution": "solution",
    "lotion": "lotion",
}
_STRENGTH = re.compile(
    r"(\d+(?:\.\d+)?\s*(?:mg|mcg|µg|g|ml|iu|%|units?)(?:\s*/\s*\d*(?:\.\d+)?\s*(?:ml|g|mg|dose))?)", re.I
)
_PHARMACOPOEIA = re.compile(r"\b(ip|bp|usp|ep)\b\.?", re.I)
_RELEASE = re.compile(r"\b(sr|er|xr|cr|mr|od|dt|ds|forte)\b", re.I)


@dataclass
class ParsedGeneric:
    salts: list[str] = field(default_factory=list)
    strengths: list[str | None] = field(default_factory=list)
    form: str | None = None
    strength: str | None = None


def _norm_strength(s: str) -> str:
    s = re.sub(r"\s+", " ", s.strip())
    return re.sub(r"(\d)\s*(mg|mcg|g|ml|iu|units?)\b", lambda m: f"{m.group(1)} {m.group(2).lower()}", s, flags=re.I)


def parse_generic(text: str) -> ParsedGeneric:
    t = _PHARMACOPOEIA.sub(" ", text)
    out = ParsedGeneric()
    words = re.findall(r"[a-z]+", t.lower())
    for w in reversed(words):
        if w in FORMS:
            out.form = FORMS[w]
            break
    for part in re.split(r"\s*(?:\+|&|\band\b|,)\s*", t, flags=re.I):
        if not part.strip():
            continue
        m = _STRENGTH.search(part)
        name = part[: m.start()] if m else part
        name = re.sub(r"\b(" + "|".join(FORMS) + r")\b", " ", name, flags=re.I)
        name = _RELEASE.sub(" ", name)
        name = re.sub(r"[^A-Za-z\- ]", " ", name)
        name = re.sub(r"\s+", " ", name).strip(" -")
        if not name:
            continue
        out.salts.append(name.title())
        out.strengths.append(_norm_strength(m.group(1)) if m else None)
    found = [s for s in out.strengths if s]
    out.strength = " + ".join(found) if found else None
    return out
