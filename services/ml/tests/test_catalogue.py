from pathlib import Path

from pp_ml.catalogue.importer import _rows_from_file, read_entries, to_sql
from pp_ml.catalogue.parse import parse_generic

FIX = Path(__file__).resolve().parents[1] / "fixtures" / "catalogue" / "jan_aushadhi_sample.csv"


def test_parse_single_and_combo() -> None:
    p = parse_generic("Paracetamol Tablets IP 500 mg")
    assert (p.salts, p.strength, p.form) == (["Paracetamol"], "500 mg", "tablet")
    c = parse_generic("Amlodipine 5mg + Atenolol 50mg Tablets")
    assert c.salts == ["Amlodipine", "Atenolol"]
    assert c.strength == "5 mg + 50 mg"
    m = parse_generic("Metformin Hydrochloride SR Tablets IP 500 mg")
    assert m.salts == ["Metformin Hydrochloride"]


def test_import_skips_title_rows_and_emits_idempotent_sql() -> None:
    entries = list(read_entries(_rows_from_file(FIX), "jan_aushadhi"))
    assert [e.source_ref for e in entries] == ["T001", "T002", "T003", "T004"]
    assert entries[0].mrp_inr == 12.5
    sql = to_sql(entries)
    assert sql.count("on conflict (source, source_ref)") == 4
    assert "'Amlodipine','Atenolol'" in sql
