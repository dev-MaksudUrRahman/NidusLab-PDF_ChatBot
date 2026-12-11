from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")


class Settings:
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2").strip() or "all-MiniLM-L6-v2"
    REQUIRE_DENSE_INDEX: bool = os.getenv("REQUIRE_DENSE_INDEX", os.getenv("REQUIRE_FAISS", "true")).strip().lower() in ("1", "true", "yes")
    DATA_DIR: Path = Path(os.getenv("DATA_DIR", str(BASE_DIR / "data")))
    EXTRACTED_CHUNKS_PATH: Path = DATA_DIR / "extracted" / "knowledge_chunks.json"
    TABLES_PATH: Path = DATA_DIR / "extracted" / "tables.json"
    FIGURES_PATH: Path = DATA_DIR / "extracted" / "figures.json"
    INDEX_DIR: Path = DATA_DIR / "index"
    CORS_ORIGINS: list[str] = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
        if o.strip()
    ]


settings = Settings()
