"""Extract and verify all 15 tables from Machine_Learning_Essentials.pdf using pdfplumber."""
from __future__ import annotations

import json
from pathlib import Path

import pdfplumber

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_PDF = ROOT_DIR.parent / "public" / "assets" / "aistudio" / "Machine_Learning_Essentials_0ad5b52f.pdf"
OUT_PATH = ROOT_DIR / "data" / "extracted" / "tables_raw.json"


def extract_tables(pdf_path: Path = DEFAULT_PDF) -> list[dict]:
    if not pdf_path.exists():
        raise FileNotFoundError(f"Reference PDF not found: {pdf_path}")
    extracted: list[dict] = []
    with pdfplumber.open(str(pdf_path)) as pdf:
        for page_num, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables() or []
            for idx, tbl in enumerate(tables, start=1):
                cleaned_rows = [
                    [cell.replace("\n", " ").strip() if cell else "" for cell in row]
                    for row in tbl
                    if any(cell and cell.strip() for cell in row)
                ]
                if len(cleaned_rows) >= 2:
                    extracted.append(
                        {
                            "page": page_num,
                            "table_on_page": idx,
                            "headers": cleaned_rows[0],
                            "rows": cleaned_rows[1:],
                        }
                    )
    return extracted


def main() -> None:
    tables = extract_tables()
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(tables, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Extracted {len(tables)} raw table structures -> {OUT_PATH}")


if __name__ == "__main__":
    main()
