"""Closed-set decision rule (PRD 'Decision thresholds'). Never guess a medicine.

answer          top >= T_ANSWER and (top - second) >= MARGIN
not_in_cabinet  top <  T_NONE (or no candidates)
ask_chemist     everything else
"""

from dataclasses import dataclass

from ..config import Thresholds
from ..schemas import Decision


@dataclass(frozen=True)
class Outcome:
    decision: Decision
    top_score: float | None
    margin: float | None


def decide(scores_desc: list[float], th: Thresholds) -> Outcome:
    if not scores_desc:
        return Outcome("not_in_cabinet", None, None)
    top = scores_desc[0]
    second = scores_desc[1] if len(scores_desc) > 1 else 0.0
    margin = round(top - second, 6)
    if top >= th.t_answer and margin >= th.margin:
        return Outcome("answer", top, margin)
    if top < th.t_none:
        return Outcome("not_in_cabinet", top, margin)
    return Outcome("ask_chemist", top, margin)
