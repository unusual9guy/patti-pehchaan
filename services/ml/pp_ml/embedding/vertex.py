"""Vertex AI multimodal embeddings (multimodalembedding@001, 1408-d). Not wired yet.

Open decision (PRD 'Still open' #4): Vertex multimodal vs self-hosted SigLIP, on cost and latency.
Implement with google-cloud-aiplatform once the billed GCP project exists, keeping dim=1408
(supabase reference_images.embedding is vector(1408)); changing models needs a migration + re-embed.
"""

from ..schemas import ImageIn


class VertexEmbedder:
    name = "vertex-multimodalembedding@001"

    def __init__(self, project: str | None, location: str, dim: int = 1408) -> None:
        if not project:
            raise ValueError("GCP_PROJECT is required for EMBEDDER=vertex")
        self.project, self.location, self.dim = project, location, dim

    async def embed(self, image: ImageIn) -> list[float]:
        raise NotImplementedError("Vertex embedder lands with the GCP project (see docs/build-plan.md, M3)")
