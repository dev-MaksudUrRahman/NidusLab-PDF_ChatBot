"""Extract physical page text and structural metadata from Machine_Learning_Essentials.pdf."""
from __future__ import annotations

import json
import re
from pathlib import Path

import fitz  # PyMuPDF

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_PDF = ROOT_DIR.parent / "public" / "assets" / "aistudio" / "Machine_Learning_Essentials_0ad5b52f.pdf"
OUT_PATH = ROOT_DIR / "data" / "extracted" / "raw_pages.json"

SECTION_RE = re.compile(r"^([0-9]+\.[0-9]+|A\.[0-9]+)\s+(.+)$")


def extract_pages(pdf_path: Path = DEFAULT_PDF) -> list[dict]:
    if not pdf_path.exists():
        raise FileNotFoundError(f"Reference PDF not found: {pdf_path}")
    doc = fitz.open(str(pdf_path))
    pages: list[dict] = []
    current_section = "Front Matter"
    for page_index in range(len(doc)):
        page = doc[page_index]
        text = page.get_text("text")
        for line in text.splitlines():
            m = SECTION_RE.match(line.strip())
            if m and len(m.group(2)) < 80:
                current_section = f"{m.group(1)} {m.group(2).strip()}"
                break
        pages.append(
            {
                "page": page_index + 1,  # 1-based physical PDF page
                "section": current_section,
                "text": text.strip(),
            }
        )
    return pages


def main() -> None:
    pages = extract_pages()
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(pages, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Extracted {len(pages)} physical pages -> {OUT_PATH}")


if __name__ == "__main__":
    main()
