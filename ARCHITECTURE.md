# System Architecture — NidusLab Intelligence

## End-to-end pipeline

```text
Machine_Learning_Essentials.pdf (48 physical pages)
        |
        +--> PyMuPDF / pdfplumber --------------------> page text and formulas
        +--> table curation --------------------------> 15 intact table records
        +--> visual figure descriptions --------------> 18 searchable figure records
                                                        |
                                                        v
                                      knowledge_chunks.json (82 atomic chunks)
                                                        |
                     +----------------------------------+---------------------+
                     |                                                        |
                     v                                                        v
          Persistent dense vectors                                  BM25 lexical terms
          - default: sklearn TF-IDF                                - built at startup
          - optional: FAISS + Sentence-Transformers
                     |                                                        |
                     +---------------- Hybrid retrieval ---------------------+
                                             |
Question --> FastAPI validation --> deterministic math/tree router
                                             |
                                   retrieve relevant chunks
                                             |
                          low evidence? ----+---- enough evidence?
                               |                       |
                               v                       v
                     "I don't know", []       verified table fact or Gemini
                                                       |
                                              validate evidence indices
                                                       |
                                                       v
                                      { answer, sources: [...] }
```

## Components

### 1. Source extraction and knowledge files

- `public/assets/aistudio/Machine_Learning_Essentials_*.pdf` is the source textbook.
- `backend/data/extracted/knowledge_chunks.json` contains 82 searchable chunks with `id`, `section`, physical `page`, `type`, `label`, `title` and `content`.
- `tables.json` contains 15 tables with preserved columns and rows.
- `figures.json` contains 18 searchable figure descriptions, including decision-tree branches, graph values and diagram structure.
- The NidusLab task-specification PDF is not part of the knowledge chunks.

### 2. Persistent vector index and lexical retrieval

`backend/scripts/build_index.py` validates chunk IDs, content and physical page numbers before building the index.

- **Default offline backend:** `TfidfVectorizer` with unigrams and bigrams. It writes `chunks_tfidf.npz`, `tfidf_vectorizer.joblib` and `chunks_meta.json`.
- **Optional semantic backend:** Sentence-Transformers `all-MiniLM-L6-v2` embeddings stored in a FAISS `IndexFlatIP` index. Install `requirements-faiss.txt` and run `python scripts/build_index.py --backend faiss` to use it.
- **Lexical retrieval:** BM25 is implemented in the project and does not depend on `rank-bm25`; that package is optional.
- Both dense index types are checked against the ordered chunk IDs, vector count and feature dimension before being activated.

`HybridRetriever` prefers a valid FAISS index when available; otherwise it loads the TF-IDF index. It combines dense similarity, BM25 scores and exact label boosts. A lexical evidence gate prevents high similarity from generic query terms alone from being treated as source evidence.

### 3. Deterministic calculations and table facts

`backend/app/calculator.py` routes supported questions to deterministic Python calculations:

- House-price linear model: Section 3.2, PDF p. 16.
- Loan decision tree: Figure 7.1.1, PDF p. 33.
- Bayes' theorem medical-test example: Section 2.2, PDF p. 11.
- Sigmoid: Section 4.1, PDF p. 20.
- Gradient descent update: Section 2.3, PDF p. 13.
- Classification metrics: Table 5.3.2, PDF p. 26.

`backend/app/generation.py` also answers the two table acceptance examples directly from the retrieved table record, and only returns a fact if the expected row content is present.

### 4. LLM generation and citations

For general textbook questions, the API sends retrieved evidence to Gemini. The expected structured response contains `grounded`, `answer` and `used_evidence_indices`. Evidence indices are bounds-checked and citations must match retrieved chunks. Missing keys, quota errors and malformed responses are surfaced as API errors; out-of-book questions return an empty source list.

### 5. API and frontend

`backend/app/main.py` exposes:

- `GET /health`: backend, dense-index, BM25 and chunk-count status.
- `POST /ask`: accepts `{"question":"..."}` and returns `{"answer":"...","sources":[...]}`.

`server.ts` and `src/` provide the optional Express + Vite + React interface. The frontend proxies book questions to the Python FastAPI backend. The API can also be run independently without the web UI.
