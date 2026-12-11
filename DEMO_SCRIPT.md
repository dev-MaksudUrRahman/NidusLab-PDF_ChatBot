# NidusLab Demo Video Script (3–5 minutes)

Use this as a recording checklist. Record your own screen and voice; do not present the offline test double as a live Gemini response.

## Before recording

1. Activate the backend virtual environment.
2. Confirm `backend/.env` contains your own valid `GEMINI_API_KEY` for open-ended questions.
3. From `backend/`, run `python scripts/build_index.py` and then `uvicorn app.main:app --host 127.0.0.1 --port 8000`.
4. Open `http://127.0.0.1:8000/docs` in the browser.

## Suggested run of show

**0:00–0:30 — Introduce the problem**

“This is NidusLab Intelligence, a PDF question-answering API built around the 48-page Machine Learning Essentials reference book. The focus is on preserving tables, making vector-drawn figures searchable, giving page-level citations, and calculating supported numerical examples deterministically.”

**0:30–1:10 — Explain the pipeline**

Show `ARCHITECTURE.md`. Explain that the textbook becomes 82 atomic knowledge chunks; the chunks are indexed with BM25 and a persistent dense vector index. Explain that the default TF-IDF index is portable and offline, while optional FAISS uses Sentence-Transformers.

**1:10–1:55 — Table question**

In Swagger UI, expand `POST /ask`, choose “Try it out”, and submit:

```json
{"question":"Which algorithms are slow to scale to big data?"}
```

Show the answer: k-NN and Kernel SVM. Point out the source citation: Table A.1.1, PDF page 47.

**1:55–2:40 — Figure question**

Submit:

```json
{"question":"Loan tree: income above 40k, debt ratio 0.5. Approve?"}
```

Show the decision path and REJECT result, cited to Figure 7.1.1, PDF page 33.

**2:40–3:20 — Calculation question**

Submit:

```json
{"question":"House-price model: 70 m², 5 years old. Price?"}
```

Show the formula, substitution and `$179,500` result, cited to PDF page 16.

**3:20–4:00 — Refusal and engineering choices**

Submit:

```json
{"question":"What is the capital city of France?"}
```

Show the refusal and empty `sources` list. Briefly mention validation, the retrieval confidence gate, deterministic calculations, citation checking and honest AI usage documentation.

**4:00–4:30 — Close**

Show `GET /health` and explain the active retrieval backend and 82 indexed chunks. Mention one current limitation: open-ended synthesis requires the configured Gemini API key and model availability.
