import asyncio

from pp_ml.config import IDENTIFIER_CONFIG, Thresholds, load_thresholds
from pp_ml.identify.decision import decide
from pp_ml.identify.service import identify
from pp_ml.schemas import CandidateIn, IdentifyRequest, ImageIn

TH = Thresholds(t_answer=0.85, margin=0.15, t_none=0.5)


def test_thresholds_come_from_shared_config() -> None:
    assert IDENTIFIER_CONFIG.exists()
    th = load_thresholds()
    assert (th.t_answer, th.margin, th.t_none) == (0.85, 0.15, 0.5)


def test_decision_rule() -> None:
    assert decide([], TH).decision == "not_in_cabinet"
    assert decide([0.95, 0.6], TH).decision == "answer"
    assert decide([0.95], TH).decision == "answer"
    assert decide([0.95, 0.85], TH).decision == "ask_chemist"  # margin too small: never guess
    assert decide([0.84, 0.1], TH).decision == "ask_chemist"  # below answer threshold
    assert decide([0.49, 0.1], TH).decision == "not_in_cabinet"
    assert decide([0.5, 0.1], TH).decision == "ask_chemist"
    assert decide([0.85, 0.70], TH).decision == "answer"  # boundary inclusive


class FixedReranker:
    name = "fixed"

    def __init__(self, scores: dict[bytes, float]) -> None:
        self.scores = scores

    async def same_probability(self, query: ImageIn, references: list[ImageIn]) -> float:
        return self.scores[references[0].b64.encode()]


def _req(*cands: tuple[str, float, str]) -> IdentifyRequest:
    return IdentifyRequest(
        query_image=ImageIn(b64="cQ=="),
        candidates=[CandidateIn(medicine_id=m, knn_score=k, reference_images=[ImageIn(b64=r)]) for m, k, r in cands],
    )


def test_rerank_decides_and_unreranked_cannot_answer() -> None:
    th = Thresholds(t_answer=0.85, margin=0.15, t_none=0.5, rerank_top_n=1)
    rr = FixedReranker({b"YQ==": 0.4})
    # kNN prefers A strongly, but the pairwise check says no; B (not reranked) is capped below answer.
    out = asyncio.run(identify(_req(("A", 0.99, "YQ=="), ("B", 0.97, "Yg==")), th, rr))
    assert out.decision == "ask_chemist"
    assert out.medicine_id is None


def test_answer_after_rerank() -> None:
    rr = FixedReranker({b"YQ==": 0.96, b"Yg==": 0.3})
    out = asyncio.run(identify(_req(("A", 0.8, "YQ=="), ("B", 0.78, "Yg==")), TH, rr))
    assert out.decision == "answer"
    assert out.medicine_id == "A"
    assert out.candidates[0].rerank_score == 0.96


def test_knn_only_mode() -> None:
    out = asyncio.run(identify(_req(("A", 0.93, "YQ=="), ("B", 0.2, "Yg==")), TH, None))
    assert out.decision == "answer"
