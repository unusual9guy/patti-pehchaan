# 0002 Closed-set identifier, never guess

Status: accepted, 28 Nov 2026

Decision
- "What is this tablet?" searches only the household's own cabinet: pgvector kNN over its reference images (`match_reference_images`), then a Gemini re-rank of the top 3.
- Answer only when top score ≥ 0.85 and margin over the second ≥ 0.15. Top below 0.5 means "not in your cabinet". Anything between means "please ask your chemist".
- Thresholds live in `packages/shared/config/identifier.json`, read by both API and ML.

Why
- A wrong answer about a medicine can hurt someone. Saying "ask your chemist" is always safe; a confident wrong name never is.
- Closing the set to one household's strips makes the problem far easier than open-world pill ID.

Consequences
- Identification only works after a strip has been photographed and embedded.
- Every request is stored in `identification_requests` with scores, so thresholds can be tuned from real feedback.
