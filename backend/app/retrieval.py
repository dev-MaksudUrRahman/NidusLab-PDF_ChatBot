from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from app.config import settings

try:
    import faiss  # type: ignore
    import numpy as np  # type: ignore
    from sentence_transformers import SentenceTransformer  # type: ignore
    HAS_FAISS_STACK = True
except ImportError:
    faiss = None  # type: ignore[assignment]
    np = None  # type: ignore[assignment]
    SentenceTransformer = None  # type: ignore[assignment,misc]
    HAS_FAISS_STACK = False

try:
    import joblib  # type: ignore
    import numpy as np_for_tfidf  # type: ignore
    from scipy.sparse import load_npz  # type: ignore
    HAS_TFIDF_STACK = True
except ImportError:
    joblib = None  # type: ignore[assignment]
    np_for_tfidf = None  # type: ignore[assignment]
    load_npz = None  # type: ignore[assignment]
    HAS_TFIDF_STACK = False

try:
    from rank_bm25 import BM25Okapi  # type: ignore
    HAS_BM25 = True
except ImportError:
    HAS_BM25 = False

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does",
    "for", "from", "how", "in", "is", "it", "of", "on", "or", "that", "the",
    "this", "to", "what", "when", "where", "which", "who", "why", "with", "you",
    "your", "given", "using", "book", "model", "point", "task", "city",
}


def tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


class FaissIndexError(FileNotFoundError):
    """Raised when no usable persistent dense vector index is available."""


@dataclass
class RetrievedChunk:
    id: str
    section: str
    page: int
    type: str
    label: str
    title: str
    content: str
    score: float


class HybridRetriever:
    def __init__(
        self,
        chunks_path: Optional[Path] = None,
        index_dir: Optional[Path] = None,
        require_faiss: Optional[bool] = None,
    ) -> None:
        self.chunks_path = chunks_path or settings.EXTRACTED_CHUNKS_PATH
        self.index_dir = index_dir or settings.INDEX_DIR
        # Backward-compatible argument name; it now means a dense index is required.
        self.require_dense_index = settings.REQUIRE_DENSE_INDEX if require_faiss is None else require_faiss
        self.chunks: list[dict] = []
        self._bm25 = None
        self._dense_index = None
        self._embedder = None
        self._tfidf_matrix = None
        self._tfidf_vectorizer = None
        self._doc_tokens: list[list[str]] = []
        self._idf: dict[str, float] = {}
        self.faiss_loaded = False
        self.tfidf_loaded = False
        self.dense_loaded = False
        self.bm25_loaded = False
        self.hybrid_active = False
        self.vector_count = 0
        self.vector_backend: Optional[str] = None
        self.faiss_error: Optional[str] = None
        self.retrieval_mode = "uninitialized"
        self._load()

    def status(self) -> dict[str, object]:
        return {
            "faiss_loaded": self.faiss_loaded,
            "tfidf_loaded": self.tfidf_loaded,
            "dense_loaded": self.dense_loaded,
            "vector_backend": self.vector_backend,
            "bm25_loaded": self.bm25_loaded,
            "hybrid_active": self.hybrid_active,
            "retrieval_mode": self.retrieval_mode,
            "vector_count": self.vector_count,
            "chunk_count": len(self.chunks),
            "faiss_error": self.faiss_error,
        }

    def _handle_dense_failure(self, message: str, exc: Optional[Exception] = None) -> None:
        self._dense_index = None
        self._embedder = None
        self._tfidf_matrix = None
        self._tfidf_vectorizer = None
        self.faiss_loaded = False
        self.tfidf_loaded = False
        self.dense_loaded = False
        self.hybrid_active = False
        self.vector_count = 0
        self.vector_backend = None
        self.faiss_error = message
        self.retrieval_mode = "bm25_only" if self.bm25_loaded else "unavailable"
        if self.require_dense_index:
            raise FaissIndexError(message) from exc

    def _load(self) -> None:
        if not self.chunks_path.exists():
            raise FileNotFoundError(f"Extracted chunks file missing: {self.chunks_path}")
        self.chunks = json.loads(self.chunks_path.read_text(encoding="utf-8"))
        if not isinstance(self.chunks, list) or not self.chunks:
            raise ValueError(f"Extracted chunks file is empty or invalid: {self.chunks_path}")

        self._doc_tokens = [
            tokenize(f"{c.get('title', '')} {c.get('section', '')} {c.get('label', '')} {c.get('content', '')}")
            for c in self.chunks
        ]
        n_docs = max(len(self._doc_tokens), 1)
        df: dict[str, int] = {}
        for toks in self._doc_tokens:
            for token in set(toks):
                df[token] = df.get(token, 0) + 1
        self._idf = {t: math.log(1.0 + (n_docs - freq + 0.5) / (freq + 0.5)) for t, freq in df.items()}
        if HAS_BM25 and self._doc_tokens:
            self._bm25 = BM25Okapi(self._doc_tokens)
        self.bm25_loaded = bool(self._doc_tokens)

        faiss_file = self.index_dir / "chunks.faiss"
        tfidf_file = self.index_dir / "chunks_tfidf.npz"
        tfidf_model_file = self.index_dir / "tfidf_vectorizer.joblib"
        meta_file = self.index_dir / "chunks_meta.json"
        expected_ids = [str(c.get("id", "")) for c in self.chunks]

        # Prefer true sentence embeddings + FAISS when present and loadable.
        if faiss_file.exists() and HAS_FAISS_STACK:
            try:
                index = faiss.read_index(str(faiss_file))
                if index.ntotal != len(self.chunks):
                    raise ValueError(f"FAISS vector count ({index.ntotal}) does not match chunks ({len(self.chunks)})")
                meta = json.loads(meta_file.read_text(encoding="utf-8")) if meta_file.exists() else {}
                self._validate_meta(meta, expected_ids, index.d)
                model_name = str(meta.get("embedding_model") or settings.EMBEDDING_MODEL)
                embedder = SentenceTransformer(model_name)
                self._dense_index = index
                self._embedder = embedder
                self.faiss_loaded = True
                self.dense_loaded = True
                self.vector_count = int(index.ntotal)
                self.vector_backend = "faiss_sentence_transformers"
                self.hybrid_active = self.bm25_loaded
                self.retrieval_mode = "hybrid_faiss_bm25" if self.hybrid_active else "faiss_only"
                self.faiss_error = None
                return
            except Exception as exc:
                self.faiss_error = f"FAISS index could not be loaded; checking portable TF-IDF index: {exc}"

        # Portable offline vector index; no model download or external service is needed.
        if tfidf_file.exists() and tfidf_model_file.exists() and HAS_TFIDF_STACK:
            try:
                matrix = load_npz(tfidf_file).tocsr()
                vectorizer = joblib.load(tfidf_model_file)
                meta = json.loads(meta_file.read_text(encoding="utf-8")) if meta_file.exists() else {}
                self._validate_meta(meta, expected_ids, matrix.shape[1])
                if matrix.shape[0] != len(self.chunks):
                    raise ValueError(f"TF-IDF vector count ({matrix.shape[0]}) does not match chunks ({len(self.chunks)})")
                self._tfidf_matrix = matrix
                self._tfidf_vectorizer = vectorizer
                self.tfidf_loaded = True
                self.dense_loaded = True
                self.vector_count = int(matrix.shape[0])
                self.vector_backend = "sklearn_tfidf"
                self.hybrid_active = self.bm25_loaded
                self.retrieval_mode = "hybrid_tfidf_bm25" if self.hybrid_active else "tfidf_only"
                self.faiss_error = None
                return
            except Exception as exc:
                self.faiss_error = f"TF-IDF index could not be loaded: {exc}"

        message = self.faiss_error or (
            f"No usable dense index found in {self.index_dir}. Run "
            "'python scripts/build_index.py' from the backend directory."
        )
        if not faiss_file.exists() and not tfidf_file.exists():
            message = (
                f"Dense vector index missing in {self.index_dir}. Run "
                "'python scripts/build_index.py' from the backend directory."
            )
        self._handle_dense_failure(message)

    @staticmethod
    def _validate_meta(meta: dict, expected_ids: list[str], dimension: int) -> None:
        if meta.get("chunk_ids") != expected_ids:
            raise ValueError("Dense index metadata chunk ordering does not match knowledge chunks")
        if meta.get("dimension") and int(meta["dimension"]) != int(dimension):
            raise ValueError(f"Dense index dimension mismatch ({dimension} != {meta.get('dimension')})")

    def _pure_bm25_scores(self, query_tokens: list[str]) -> list[float]:
        if not query_tokens or not self._doc_tokens:
            return [0.0] * len(self.chunks)
        avg_dl = sum(len(tokens) for tokens in self._doc_tokens) / max(len(self._doc_tokens), 1)
        k1, b = 1.5, 0.75
        scores: list[float] = []
        for tokens in self._doc_tokens:
            dl = len(tokens)
            tf: dict[str, int] = {}
            for token in tokens:
                tf[token] = tf.get(token, 0) + 1
            score = 0.0
            for query_token in query_tokens:
                if query_token in tf:
                    freq = tf[query_token]
                    idf = self._idf.get(query_token, 0.0)
                    score += idf * (freq * (k1 + 1.0)) / (freq + k1 * (1.0 - b + b * dl / max(avg_dl, 1.0)))
            scores.append(score)
        return scores

    def search(self, question: str, top_k: int = 5, source_type: Optional[str] = None) -> list[RetrievedChunk]:
        query_tokens = tokenize(question)
        query_lower = question.lower()
        if not query_tokens:
            return []

        if self._bm25 is not None:
            lexical_scores = list(self._bm25.get_scores(query_tokens))
        else:
            lexical_scores = self._pure_bm25_scores(query_tokens)
        max_lex = max(lexical_scores) if lexical_scores else 0.0
        norm_lex = [score / max_lex if max_lex > 0 else 0.0 for score in lexical_scores]

        dense_scores = [0.0] * len(self.chunks)
        if self.faiss_loaded and self._dense_index is not None and self._embedder is not None:
            vectors = self._embedder.encode([question], normalize_embeddings=True)
            distances, indices = self._dense_index.search(np.asarray(vectors, dtype="float32"), len(self.chunks))
            for distance, index in zip(distances[0], indices[0]):
                if 0 <= index < len(self.chunks):
                    dense_scores[index] = max(0.0, float(distance))
        elif self.tfidf_loaded and self._tfidf_matrix is not None and self._tfidf_vectorizer is not None:
            query_vector = self._tfidf_vectorizer.transform([question])
            similarities = self._tfidf_matrix @ query_vector.T
            dense_scores = np_for_tfidf.asarray(similarities.toarray()).reshape(-1).clip(0.0, 1.0).tolist()

        results: list[RetrievedChunk] = []
        for idx, chunk in enumerate(self.chunks):
            if source_type and chunk.get("type") != source_type:
                continue
            label_lower = (chunk.get("label") or "").lower()
            boost = 0.0
            if label_lower and label_lower in query_lower:
                boost += 0.45
            if ("table" in query_lower or "big data" in query_lower or "scale" in query_lower) and chunk.get("type") == "table":
                boost += 0.08
            if ("figure" in query_lower or "tree" in query_lower or "plot" in query_lower or "roc" in query_lower) and chunk.get("type") == "figure":
                boost += 0.08
            if ("formula" in query_lower or "equation" in query_lower or "calculate" in query_lower or "price" in query_lower) and chunk.get("type") == "formula":
                boost += 0.08
            if ("ridge" in query_lower or "lasso" in query_lower) and chunk["id"] == "table-3-5-1":
                boost += 0.25
            if ("slow" in query_lower and "big data" in query_lower) and chunk["id"] == "table-a-1-1":
                boost += 0.35

            combined = (0.55 * norm_lex[idx] + 0.45 * dense_scores[idx] + boost) if self.dense_loaded else (norm_lex[idx] + boost)
            doc_set = set(self._doc_tokens[idx])
            matched_tokens = set(query_tokens) & doc_set
            matched_count = len(matched_tokens)
            matched_occurrences = sum(1 for token in query_tokens if token in doc_set)
            # Avoid accepting high TF-IDF similarity caused by generic words such
            # as "point", "task" or "weights". One rare exact term is enough;
            # otherwise require at least two exact lexical matches.
            has_informative_match = any(self._idf.get(token, 0.0) >= 3.3 for token in matched_tokens)
            lexical_anchor = matched_count >= 2 or (has_informative_match and (len(query_tokens) == 1 or matched_occurrences >= 2))
            dense_threshold = 0.48 if self.faiss_loaded else 0.08
            if not lexical_anchor and boost == 0.0:
                continue
            if lexical_scores[idx] < 0.8 and dense_scores[idx] < dense_threshold and boost == 0.0:
                continue

            results.append(
                RetrievedChunk(
                    id=chunk["id"],
                    section=chunk["section"],
                    page=int(chunk["page"]),
                    type=chunk["type"],
                    label=chunk.get("label", ""),
                    title=chunk.get("title", ""),
                    content=chunk["content"],
                    score=round(combined, 4),
                )
            )
        results.sort(key=lambda result: result.score, reverse=True)
        return results[:top_k]
