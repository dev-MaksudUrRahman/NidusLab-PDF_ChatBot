# NidusLab Intelligence — Knowledge, understood.

A PDF question-answering application built for the **NidusLab AI Software Engineer Intern Home Task**. Its source of truth is the 48-page `Machine_Learning_Essentials.pdf` textbook included in `public/assets/aistudio/`.

## What it does

- Extracts and indexes textbook text, formulas, 15 structured tables and 18 searchable figure descriptions.
- Keeps physical PDF page references (`1–48`) and source types (`text`, `table`, `figure`, `formula`).
- Uses a persistent dense vector index with BM25 lexical retrieval. The default index is an offline scikit-learn TF-IDF vector store; an optional FAISS + Sentence-Transformers backend is supported.
- Uses Python for supported mathematical calculations and the loan decision-tree traversal.
- Answers the two table acceptance questions directly from the retrieved table rows.
- Uses Gemini for open-ended grounded synthesis when `GEMINI_API_KEY` is configured.
- Returns an explicit “I don't know” with an empty `sources` list when the retrieval evidence is insufficient.

## Repository layout

```text
backend/
  app/                 FastAPI, retrieval, generation, calculations and schemas
  data/extracted/      Curated textbook chunks, table rows and figure descriptions
  data/index/          Generated persistent vector index + metadata
  scripts/             PDF extraction and index-building scripts
  tests/               API, retrieval, calculation and integrity tests
src/                   React + TypeScript user interface
server.ts              Express + Vite application server
public/assets/aistudio/Source PDFs used by the project
README.md
ARCHITECTURE.md
TEST_REPORT.md
AI_USAGE.md
DEMO_SCRIPT.md
```

## Setup: Python API

Python 3.11 or newer is recommended. Use the commands for your operating system.

### 1. Create an environment and install backend dependencies

```bash
cd backend
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1

# macOS / Linux
source .venv/bin/activate

python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 2. Configure environment variables

```bash
# From the repository root, copy the examples:
# Windows PowerShell: Copy-Item .env.example .env; Copy-Item backend/.env.example backend/.env
# macOS / Linux: cp .env.example .env && cp backend/.env.example backend/.env
```

Set `GEMINI_API_KEY` in `backend/.env` to a Google AI Studio key for open-ended questions. Do not commit `.env` files. Deterministic task acceptance examples (table lookups, loan tree and supported calculations) do not require a Gemini key.

### 3. Build the vector index

Run from the `backend/` directory:

```bash
python scripts/build_index.py
```

`--backend auto` (the default) prefers FAISS + Sentence-Transformers if the optional packages and model are available. If they are not available, it builds the portable TF-IDF vector index using the base requirements. Both variants write `chunks_meta.json` and verify that every vector maps to one of the 82 ordered knowledge chunks.

To force the offline index:

```bash
python scripts/build_index.py --backend tfidf
```

To opt into the semantic FAISS index, install the optional stack and build it:

```bash
pip install -r requirements-faiss.txt
python scripts/build_index.py --backend faiss --model all-MiniLM-L6-v2
```

The first FAISS build may download the Sentence-Transformers model. If that is unavailable, use the default TF-IDF backend. The generated index files are required by the API and are included in this repository snapshot.

### 4. Start FastAPI

Still from `backend/`:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Check health:

```bash
curl http://127.0.0.1:8000/health
```

A healthy response has `status: "ok"`, `dense_loaded: true`, `bm25_loaded: true`, and `hybrid_active: true`. The `vector_backend` value identifies whether the active index is `sklearn_tfidf` or `faiss_sentence_transformers`.

### 5. Ask a question

```bash
curl -X POST http://127.0.0.1:8000/ask \
  -H "Content-Type: application/json" \
  -d '{"question":"Which algorithms are slow to scale to big data?"}'
```

The API response always uses this structure:

```json
{
  "answer": "...",
  "sources": [
    {
      "section": "A.1 Algorithm Selection Guide",
      "page": 47,
      "type": "table",
      "label": "Table A.1.1"
    }
  ]
}
```

`page` is the physical PDF page, from 1 to 48. For an unsupported question, the answer says that the book does not contain the information and `sources` is `[]`.

## Setup: Web application (optional)

The frontend is a separate convenience layer. Start the Python API first, then from the repository root:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Set `PYTHON_BACKEND_URL=http://127.0.0.1:8000` in the root `.env` if the local API uses a different address. The frontend proxies its book-question requests to the FastAPI service; the Python API remains the task's required backend.

## Engineering choices

1. **Atomic content units:** Table rows and formulas are kept intact. Figure descriptions are stored with their figure number, caption, section and physical page.
2. **Physical page citations:** The physical PDF page number is returned, not the printed page number in the book.
3. **Hybrid retrieval:** BM25 provides lexical ranking. The persistent TF-IDF vector store is an offline baseline; optional FAISS uses normalized Sentence-Transformers embeddings for semantic retrieval.
4. **Confidence gate:** Retrieval requires lexical evidence anchors and rejects queries whose matching terms are only generic. This reduces false matches on unrelated questions.
5. **Deterministic computation:** Supported numeric questions and the decision tree are evaluated in Python, not by asking an LLM to do arithmetic.
6. **Citation validation:** LLM-selected evidence indices are checked against retrieved chunks. Missing or invalid evidence results in refusal, not invented sources.

## Known limitations / honest status

- The default TF-IDF index is a lexical vector baseline, not a pretrained semantic embedding model. For semantic dense retrieval, install `requirements-faiss.txt` and build the FAISS index.
- Open-ended synthesis requires a working Gemini API key, network access and an available model quota. The four task examples have deterministic handling and can be tested without a key.
- The offline pytest fixture stubs the Gemini response by echoing retrieved evidence. It verifies API wiring, retrieval, refusal behaviour and citations; it does **not** measure live LLM answer quality.
- The web frontend requires `npm install` and has not been included in the verified Python backend test results.
