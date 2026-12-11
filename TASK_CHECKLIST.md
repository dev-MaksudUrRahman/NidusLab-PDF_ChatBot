# NidusLab Task Checklist — Audited Snapshot

## Implemented in the repository

- [x] Source textbook included: `Machine_Learning_Essentials.pdf` (48 physical pages).
- [x] 15 structured tables stored in `backend/data/extracted/tables.json`.
- [x] 18 searchable figure descriptions stored in `backend/data/extracted/figures.json`.
- [x] 82 knowledge chunks with physical page, section, type and label metadata.
- [x] Formula and decision-tree calculation router in `backend/app/calculator.py`.
- [x] FastAPI `POST /ask` and `GET /health` endpoints with Pydantic validation.
- [x] BM25 + persistent dense vector retrieval; default TF-IDF index is included, optional FAISS/Sentence-Transformers index can be built.
- [x] Citation validation and out-of-book refusal path.
- [x] README, ARCHITECTURE, TEST_REPORT and AI_USAGE documentation.

## Verified in this audit environment

- [x] Portable TF-IDF index generated for 82 chunks.
- [x] Backend pytest suite passed: 40/40.
- [x] Python unittest suite: 7/7 passed.
- [x] Live HTTP test against Uvicorn: health, four task examples, out-of-book refusal and 422 input validation passed.
- [ ] Live Gemini test: requires submitter's API key and network access.
- [ ] Frontend install/build/browser test: not verified in this audit environment.

## Still required before sending to NidusLab

- [ ] Configure a valid Gemini API key and run open-ended questions against the live model.
- [ ] Run the project from a clean Python environment using only the README steps.
- [ ] Record the required 3–5-minute demo showing one table question, one figure question and one calculation.
- [ ] Push the final snapshot to a private GitHub repository and grant the hiring team access.
- [ ] Verify the repository URL and video URL are ready to send.
