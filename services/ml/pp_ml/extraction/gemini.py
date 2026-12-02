"""Gemini structured-output extractor. Images go to Gemini only; never logged here."""

import base64

from google import genai
from google.genai import types

from ..schemas import ImageIn
from .base import RawExtraction
from .prompt import EXTRACTION_PROMPT


class GeminiExtractor:
    def __init__(self, api_key: str, model: str, timeout_s: float) -> None:
        self.name = model
        self._model = model
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=int(timeout_s * 1000)))

    async def extract(self, images: list[ImageIn]) -> RawExtraction:
        parts: list[types.Part | str] = [
            types.Part.from_bytes(data=base64.b64decode(img.b64), mime_type=img.mime_type) for img in images
        ]
        parts.append(EXTRACTION_PROMPT)
        resp = await self._client.aio.models.generate_content(
            model=self._model,
            contents=parts,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=RawExtraction,
                temperature=0,
            ),
        )
        if isinstance(resp.parsed, RawExtraction):
            return resp.parsed
        return RawExtraction.model_validate_json(resp.text or "{}")
