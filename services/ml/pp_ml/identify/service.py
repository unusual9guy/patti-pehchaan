"""Fuse kNN candidates (computed by the API via pgvector, per medicine) with an optional rerank."""

import asyncio

from ..config import Thresholds
from ..rerank.base import Reranker
from ..schemas import CandidateOut, IdentifyRequest, IdentifyResponse, ThresholdsOut
from .decision import decide


async def identify(req: IdentifyRequest, th: Thresholds, reranker: Reranker | None) -> IdentifyResponse:
    ranked = sorted(req.candidates, key=lambda c: c.knn_score, reverse=True)
    rerank_scores: dict[str, float] = {}
    if reranker is not None:
        top = [c for c in ranked[: th.rerank_top_n] if c.reference_images]
        probs = await asyncio.gather(*(reranker.same_probability(req.query_image, c.reference_images) for c in top))
        rerank_scores = {c.medicine_id: p for c, p in zip(top, probs, strict=True)}

    outs = [
        CandidateOut(
            medicine_id=c.medicine_id,
            knn_score=c.knn_score,
            rerank_score=rerank_scores.get(c.medicine_id),
            # Reranked candidates are judged by the pairwise check; the rest keep kNN, capped below
            # the answer threshold so an un-reranked candidate can never produce an answer by itself.
            score=rerank_scores[c.medicine_id]
            if c.medicine_id in rerank_scores
            else (c.knn_score if reranker is None else min(c.knn_score, th.t_answer - 0.01)),
        )
        for c in ranked
    ]
    outs.sort(key=lambda c: c.score, reverse=True)
    outcome = decide([c.score for c in outs], th)
    return IdentifyResponse(
        decision=outcome.decision,
        medicine_id=outs[0].medicine_id if outcome.decision == "answer" else None,
        top_score=outcome.top_score,
        margin=outcome.margin,
        candidates=outs,
        thresholds=ThresholdsOut(t_answer=th.t_answer, margin=th.margin, t_none=th.t_none),
    )
