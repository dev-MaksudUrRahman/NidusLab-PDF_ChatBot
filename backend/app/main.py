from __future__ import annotations

from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.generation import AnswerGenerator, MissingApiKeyError, QuotaExhaustedError
from app.retrieval import FaissIndexError
from app.schemas import AskRequest, AskResponse

app = FastAPI(
    title="NidusLab PDF Intelligence API",
    description="Grounded RAG API for Machine_Learning_Essentials.pdf",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)

_generator: AnswerGenerator | None = None


def get_generator() -> AnswerGenerator:
    global _generator
    if _generator is None:
        _generator = AnswerGenerator()
    return _generator


@app.get("/health")
def health() -> dict[str, object]:
    try:
        gen = get_generator()
        ret_status = gen.retriever.status()
        return {
            "status": "ok" if ret_status.get("hybrid_active") else "degraded",
            "backend": "python-fastapi",
            "model": settings.GEMINI_MODEL,
            **ret_status,
        }
    except (FaissIndexError, FileNotFoundError) as exc:
        return {
            "status": "degraded",
            "backend": "python-fastapi",
            "model": settings.GEMINI_MODEL,
            "faiss_loaded": False,
            "bm25_loaded": False,
            "hybrid_active": False,
            "retrieval_mode": "unavailable",
            "vector_count": 0,
            "chunk_count": 0,
            "faiss_error": str(exc),
        }


@app.post("/ask", response_model=AskResponse)
def ask(payload: AskRequest) -> AskResponse:
    try:
        generator = get_generator()
        return generator.answer(payload.question)
    except (QuotaExhaustedError, MissingApiKeyError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except (FaissIndexError, FileNotFoundError) as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to generate a grounded response right now.",
        ) from exc
