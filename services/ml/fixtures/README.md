Test fixtures. All synthetic: batch numbers, prices and the catalogue sample are made up for tests,
not real product data. Brand names in `extract/` are only used to exercise parsing.

## Schedule H2 QR (assumed format)
Real H2 QR payloads are not yet sampled (real-strip fixtures arrive with #11), so the decoder in
`pp_ml/extraction/qr.py` assumes a text payload of `KEY=VALUE` pairs split by `|`, `;` or newline, e.g.
`BN=QR123X|EXP=03/2029`. Keys: `BN`/`BATCH` and `EXP`/`EXPIRY` (case-insensitive); expiry must parse to a month.
Both are required. Anything else (other text, URLs, missing or unparseable expiry) is ignored and OCR stands.
The QR supplies batch and expiry only, at confidence 1.0; never dosing. Tests build the QR image on the fly.
