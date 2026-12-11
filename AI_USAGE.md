# AI Usage Disclosure — NidusLab Intelligence

This disclosure covers the original build and the subsequent audit/fixes made to the project. It should be checked by the submitter for completeness before sharing with the hiring team.

## 1. AI tools used

- **Google Gemini / AI Studio Agent:** Used to scaffold the FastAPI backend and React + TypeScript interface, draft retrieval and UI components, generate test ideas, and assist with textbook content processing.
- **ChatGPT (OpenAI):** Used in a later code audit to inspect the submitted ZIP against the NidusLab brief, identify the missing dense-index artifact and documentation inconsistencies, implement a portable TF-IDF vector-index path, tighten retrieval relevance checks, add deterministic handling for the two table acceptance examples, and run backend tests.

## 2. AI-drafted work and human review

- **Primarily AI-drafted:** React components, the Three.js Knowledge Sphere, FastAPI scaffolding, Pydantic schemas, retrieval/generation modules, tests and documentation.
- **Modified during audit:** The project now supports a persistent offline TF-IDF vector index when the optional FAISS/Sentence-Transformers stack is unavailable. It can still use FAISS when the optional stack is installed. Retrieval now requires stronger lexical evidence to reduce false matches on unrelated queries. The two table acceptance examples are answered from the retrieved table records.
- **Submitter review still required:** The submitter should read the code, rerun the installation steps in a clean environment, configure their own Gemini key, and confirm they can explain each component before the interview. This file does not claim that the submitter personally authored every AI-drafted line.

## 3. One AI idea rejected and why

A generic fixed-character sliding window over the entire PDF was not used as the only extraction strategy. It can split table rows and formulas across chunks and loses the relationship between headers and values. The project instead stores table rows and formula examples as intact knowledge units and gives figures searchable descriptions.

## 4. Mistakes found during audit

1. **Missing dense index:** The supplied ZIP had `chunks_meta.json` but no `chunks.faiss`, while the previous startup path required FAISS. This made the documented backend unable to initialize from the ZIP. The current project includes a generated TF-IDF vector store and a build script that can also create FAISS when the optional stack is installed.
2. **Retrieval false positives:** Initial dense similarity allowed unrelated questions to match chunks through generic words such as “point” and “task”. Tests exposed this. The lexical evidence gate was tightened and the out-of-book test cases now pass.
3. **Overstated verification notes:** Earlier documentation described a prebuilt FAISS index and live Gemini/TypeScript results that were not reproducible from the supplied ZIP in this audit environment. The test report now distinguishes offline backend tests from live Gemini and frontend verification.

## 5. Current verification limits

The current offline pytest tests use a deterministic fake LLM response that echoes retrieved evidence. This verifies retrieval, API wiring, refusal and citation validation, but it does not prove live Gemini answer quality. The submitter must configure a valid API key and test the live model before recording the demo.
