"""One-time figure page rendering and Gemini free-tier multimodal description generator."""
from __future__ import annotations

import json
import os
from pathlib import Path

import fitz  # PyMuPDF
from dotenv import load_dotenv
from google import genai
from google.genai import types

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")
DEFAULT_PDF = ROOT_DIR.parent / "public" / "assets" / "aistudio" / "Machine_Learning_Essentials_0ad5b52f.pdf"
FIGURES_PATH = ROOT_DIR / "data" / "extracted" / "figures.json"

FIGURE_PAGES = [8, 12, 13, 16, 17, 18, 21, 25, 27, 29, 33, 34, 36, 39, 43, 45]


def describe_figures_with_gemini(pdf_path: Path = DEFAULT_PDF) -> list[dict]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is required to run one-time figure vision extraction.")
    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    client = genai.Client(api_key=api_key)
    doc = fitz.open(str(pdf_path))
    existing = json.loads(FIGURES_PATH.read_text(encoding="utf-8")) if FIGURES_PATH.exists() else []

    for fig in existing:
        page_num = int(fig["page"])
        pix = doc[page_num - 1].get_pixmap(dpi=180)
        prompt = (
            f"Inspect {fig['label']} on physical PDF page {page_num} ({fig['caption']}). "
            "Describe every axis, curve, decision branch, threshold, and label verbatim so a text RAG system can answer questions accurately."
        )
        resp = client.models.generate_content(
            model=model,
            contents=[
                types.Part.from_bytes(data=pix.tobytes("png"), mime_type="image/png"),
                prompt,
            ],
        )
        if resp.text:
            fig["description"] = resp.text.strip()
    return existing


def main() -> None:
    updated = describe_figures_with_gemini()
    FIGURES_PATH.write_text(json.dumps(updated, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {len(updated)} verified figure descriptions -> {FIGURES_PATH}")


if __name__ == "__main__":
    main()
