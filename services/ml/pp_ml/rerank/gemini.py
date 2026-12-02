"""Gemini pairwise check: is the query piece the same medicine as this cabinet strip?"""

import base64

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from ..extraction.prompt import RERANK_PROMPT
from ..schemas import ImageIn


class _Out(BaseModel):
    same_probability: float = Field(ge=0, le=1)


class GeminiReranker:
    def __init__(self, api_key: str, model: str, timeout_s: float) -> None:
        self.name = f"{model}-rerank"
        self._model = model
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=int(timeout_s * 1000)))

    async def same_probability(self, query: ImageIn, references: list[ImageIn]) -> float:
        parts: list[types.Part | str] = [
            types.Part.from_bytes(data=base64.b64decode(i.b64), mime_type=i.mime_type) for i in [query, *references]
        ]
        parts.append(RERANK_PROMPT)
        resp = await self._client.aio.models.generate_content(
            model=self._model,
            contents=parts,
            config=types.GenerateContentConfig(
                response_mime_type="application/json", response_schema=_Out, temperature=0
            ),
        )
        out = resp.parsed if isinstance(resp.parsed, _Out) else _Out.model_validate_json(resp.text or "{}")
        return out.same_probability
