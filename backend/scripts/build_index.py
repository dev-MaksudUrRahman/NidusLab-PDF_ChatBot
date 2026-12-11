"""Build a persistent dense retrieval index from the verified knowledge chunks.

The default path is a portable scikit-learn TF-IDF vector index. When both
FAISS and sentence-transformers are installed, `--backend auto` prefers the
semantic FAISS index and falls back to TF-IDF if the optional model stack is
unavailable. The API can load either format.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
CHUNKS_PATH = ROOT_DIR / "data" / "extracted" / "knowledge_chunks.json"
INDEX_DIR = ROOT_DIR / "data" / "index"


def _load_chunks(chunks_path: Path) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    if not chunks_path.exists():
        raise FileNotFoundError(f"Verified chunks file not found: {chunks_path}")
    chunks = json.loads(chunks_path.read_text(encoding="utf-8"))
    if not isinstance(chunks, list) or not chunks:
        raise ValueError(f"Chunks file is empty or invalid: {chunks_path}")

    seen_ids: set[str] = set()
    texts: list[str] = []
    chunk_ids: list[str] = []
    for i, chunk in enumerate(chunks):
        chunk_id = str(chunk.get("id", "")).strip()
        page = int(chunk.get("page", 0))
        content = str(chunk.get("content", "")).strip()
        if not chunk_id or chunk_id in seen_ids:
            raise ValueError(f"Invalid or duplicate chunk id at index {i}: {chunk_id!r}")
        if not 1 <= page <= 48:
            raise ValueError(f"Chunk {chunk_id} has invalid physical PDF page {page} (must be 1..48)")
        if not content:
            raise ValueError(f"Chunk {chunk_id} has empty content")
        seen_ids.add(chunk_id)
        chunk_ids.append(chunk_id)
        texts.append(
            f"{chunk.get('section', '')} (Page {page}, {chunk.get('type', '')} {chunk.get('label', '')}): "
            f"{chunk.get('title', '')}\n{content}"
        )
    return chunks, chunk_ids, texts


def _write_tfidf(chunks: list[dict[str, Any]], chunk_ids: list[str], texts: list[str], index_dir: Path) -> dict[str, Any]:
    try:
        from joblib import dump
        from sklearn.feature_extraction.text import TfidfVectorizer
        from scipy.sparse import save_npz
    except ImportError as exc:  # pragma: no cover - depends on install environment
        raise RuntimeError(
            "TF-IDF index builder requires scikit-learn, scipy and joblib. "
            "Install backend/requirements.txt first."
        ) from exc

    vectorizer = TfidfVectorizer(
        lowercase=True,
        strip_accents="unicode",
        ngram_range=(1, 2),
        sublinear_tf=True,
        norm="l2",
        min_df=1,
    )
    matrix = vectorizer.fit_transform(texts).tocsr()
    if matrix.shape[0] != len(chunks) or matrix.shape[1] == 0:
        raise RuntimeError(f"Invalid TF-IDF matrix shape: {matrix.shape}")

    index_dir.mkdir(parents=True, exist_ok=True)
    save_npz(index_dir / "chunks_tfidf.npz", matrix)
    dump(vectorizer, index_dir / "tfidf_vectorizer.joblib", compress=3)
    meta = {
        "backend": "sklearn_tfidf",
        "embedding_model": "sklearn.TfidfVectorizer(word+bigram)",
        "dimension": int(matrix.shape[1]),
        "vector_count": int(matrix.shape[0]),
        "chunk_ids": chunk_ids,
    }
    (index_dir / "chunks_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Built persistent TF-IDF vector index: {matrix.shape[0]} vectors × {matrix.shape[1]} features")
    return meta


def _write_faiss(chunk_ids: list[str], texts: list[str], index_dir: Path, model_name: str) -> dict[str, Any]:
    import faiss  # type: ignore
    import numpy as np  # type: ignore
    from sentence_transformers import SentenceTransformer  # type: ignore

    embedder = SentenceTransformer(model_name)
    embeddings = embedder.encode(texts, normalize_embeddings=True, show_progress_bar=False)
    vectors = np.asarray(embeddings, dtype="float32")
    if vectors.ndim != 2 or vectors.shape[0] != len(chunk_ids):
        raise RuntimeError(f"Embedding matrix shape mismatch: {vectors.shape}")

    index = faiss.IndexFlatIP(vectors.shape[1])
    index.add(vectors)
    if index.ntotal != len(chunk_ids):
        raise RuntimeError(f"FAISS vector count mismatch: {index.ntotal} != {len(chunk_ids)}")

    index_dir.mkdir(parents=True, exist_ok=True)
    faiss.write_index(index, str(index_dir / "chunks.faiss"))
    meta = {
        "backend": "faiss_sentence_transformers",
        "embedding_model": model_name,
        "dimension": int(vectors.shape[1]),
        "vector_count": int(index.ntotal),
        "chunk_ids": chunk_ids,
    }
    (index_dir / "chunks_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Built FAISS semantic index: {index.ntotal} vectors × {vectors.shape[1]} dimensions ({model_name})")
    return meta


def build_index(
    chunks_path: Path = CHUNKS_PATH,
    index_dir: Path = INDEX_DIR,
    model_name: str | None = None,
    backend: str = "auto",
) -> dict[str, Any]:
    """Build `faiss`, `tfidf`, or auto-select the best available backend."""
    if backend not in {"auto", "faiss", "tfidf"}:
        raise ValueError("backend must be one of: auto, faiss, tfidf")
    _, chunk_ids, texts = _load_chunks(chunks_path)

    resolved_model = (model_name or os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")).strip()
    if backend in {"auto", "faiss"}:
        try:
            return _write_faiss(chunk_ids, texts, index_dir, resolved_model)
        except Exception as exc:
            if backend == "faiss":
                raise RuntimeError(f"FAISS semantic index build failed: {exc}") from exc
            print(f"Optional FAISS/embedding stack unavailable ({exc}); using TF-IDF vector index.")

    return _write_tfidf(
        json.loads(chunks_path.read_text(encoding="utf-8")),
        chunk_ids,
        texts,
        index_dir,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backend", choices=["auto", "faiss", "tfidf"], default="auto")
    parser.add_argument("--model", default=None, help="Sentence-Transformers model used by the FAISS backend")
    args = parser.parse_args()
    build_index(backend=args.backend, model_name=args.model)
