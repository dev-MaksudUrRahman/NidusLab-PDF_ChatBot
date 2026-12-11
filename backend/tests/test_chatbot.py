from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import app.main as main_module  # noqa: E402
from app.generation import AnswerGenerator, NO_ANSWER_TEXT, QuotaExhaustedError  # noqa: E402
from app.retrieval import FaissIndexError, HybridRetriever  # noqa: E402

client = TestClient(main_module.app)


# =====================================================================
# HEALTH & HYBRID FAISS + BM25 VERIFICATION
# =====================================================================

def test_health_reports_active_faiss_and_bm25_hybrid() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["backend"] == "python-fastapi"
    assert body["dense_loaded"] is True
    assert body["bm25_loaded"] is True
    assert body["hybrid_active"] is True
    assert body["retrieval_mode"] in {"hybrid_faiss_bm25", "hybrid_tfidf_bm25"}
    assert body["vector_count"] == body["chunk_count"] >= 80
    assert body["faiss_error"] is None


# =====================================================================
# 6 TEXT QUESTIONS (Definitions, Explanations & Page Split Audit)
# =====================================================================

@pytest.mark.parametrize(
    "question,expected_terms,expected_section,expected_page",
    [
        (
            "What is generalisation and what is the generalisation gap?",
            ["unseen", "new data"],
            "1.4 Learning and Generalisation",
            7,
        ),
        (
            "What is data leakage and give an example from the book?",
            ["scaling", "training"],
            "5.1 Splitting the Data",
            24,
        ),
        (
            "What is Naïve Bayes and what is its 'naïve' assumption?",
            ["independent", "class"],
            "6.2 Naïve Bayes",
            30,
        ),
        (
            "What does Laplace smoothing prevent in Naïve Bayes?",
            ["zero", "veto"],
            "6.2 Naïve Bayes",
            31,
        ),
        (
            "Why can a single perceptron not solve the XOR problem?",
            ["straight line", "hidden"],
            "8.1 From Neurons to Networks",
            38,
        ),
        (
            "What is gradient descent and what happens if the learning rate is too large?",
            ["overshoot", "diverge", "step"],
            "2.3 Optimisation",
            13,
        ),
    ],
)
def test_text_questions(question: str, expected_terms: list[str], expected_section: str, expected_page: int) -> None:
    res = client.post("/ask", json={"question": question})
    assert res.status_code == 200
    body = res.json()
    assert set(body.keys()) == {"answer", "sources"}
    lower_ans = body["answer"].lower()
    assert any(t in lower_ans for t in expected_terms), f"Missing terms {expected_terms} in: {body['answer']}"
    assert any(
        s["page"] == expected_page and expected_section[:10].lower() in s["section"].lower()
        for s in body["sources"]
    ), f"Expected page {expected_page} ({expected_section}), got {body['sources']}"


# =====================================================================
# 5 TABLE QUESTIONS (Including False-Premise Correction)
# =====================================================================

def test_table_slow_scaling_algorithms() -> None:
    res = client.post("/ask", json={"question": "Which algorithms are slow to scale to big data?"})
    assert res.status_code == 200
    body = res.json()
    assert "k-nn" in body["answer"].lower() or "k-nearest" in body["answer"].lower()
    assert "kernel svm" in body["answer"].lower()
    assert any(s["page"] == 47 and s["type"] == "table" and s["label"] == "Table A.1.1" for s in body["sources"])


def test_table_ridge_zero_weights_false_premise() -> None:
    res = client.post("/ask", json={"question": "Does ridge regression set weights to exactly zero?"})
    assert res.status_code == 200
    body = res.json()
    lower_ans = body["answer"].lower()
    assert "no" in lower_ans and "lasso" in lower_ans
    assert any(s["page"] == 18 and s["type"] == "table" and s["label"] == "Table 3.5.1" for s in body["sources"])


def test_table_regression_vs_classification() -> None:
    res = client.post("/ask", json={"question": "According to Table 1.3.1, what is the training signal and typical goal of unsupervised learning?"})
    assert res.status_code == 200
    body = res.json()
    lower_ans = body["answer"].lower()
    assert "inputs only" in lower_ans and ("structure" in lower_ans or "discover" in lower_ans)
    assert any(s["page"] == 7 and s["type"] == "table" and s["label"] == "Table 1.3.1" for s in body["sources"])


def test_table_bagging_vs_boosting_trees() -> None:
    res = client.post("/ask", json={"question": "In bagging vs boosting, which uses shallow trees and mainly reduces bias?"})
    assert res.status_code == 200
    body = res.json()
    assert "gradient boosting" in body["answer"].lower() or "boosting" in body["answer"].lower()
    assert any(s["page"] == 35 and s["type"] == "table" and s["label"] == "Table 7.2.1" for s in body["sources"])


def test_table_high_train_high_val_diagnosis() -> None:
    res = client.post("/ask", json={"question": "What is the diagnosis when both training error and validation error are high?"})
    assert res.status_code == 200
    body = res.json()
    assert "underfitting" in body["answer"].lower()
    assert any(s["page"] == 28 and s["type"] == "table" and s["label"] == "Table 5.5.1" for s in body["sources"])


# =====================================================================
# 6 FIGURE QUESTIONS
# =====================================================================

def test_figure_loan_decision_tree_reject() -> None:
    res = client.post("/ask", json={"question": "Loan tree: income above 40k, debt ratio 0.5. Approve?"})
    assert res.status_code == 200
    body = res.json()
    assert "reject" in body["answer"].lower()
    assert any(s["page"] == 33 and s["type"] == "figure" and s["label"] == "Figure 7.1.1" for s in body["sources"])


def test_figure_loan_decision_tree_approve() -> None:
    res = client.post("/ask", json={"question": "Loan tree: income below 40k, with guarantor. Approve?"})
    assert res.status_code == 200
    body = res.json()
    assert "approve" in body["answer"].lower()
    assert any(s["page"] == 33 and s["type"] == "figure" and s["label"] == "Figure 7.1.1" for s in body["sources"])


def test_figure_roc_auc_comparison() -> None:
    res = client.post("/ask", json={"question": "In Figure 5.3.1, what AUC values do logistic regression and k-NN (k=15) achieve?"})
    assert res.status_code == 200
    body = res.json()
    assert "0.86" in body["answer"] and "0.95" in body["answer"]
    assert any(s["page"] == 27 and s["type"] == "figure" and s["label"] == "Figure 5.3.1" for s in body["sources"])


def test_figure_bias_variance_tradeoff() -> None:
    res = client.post("/ask", json={"question": "What does Figure 3.4.1 show about bias, variance, and expected test error as model complexity increases?"})
    assert res.status_code == 200
    body = res.json()
    lower_ans = body["answer"].lower()
    assert "bias" in lower_ans and "variance" in lower_ans and ("u-shape" in lower_ans or "sweet spot" in lower_ans or "minimum" in lower_ans)
    assert any(s["page"] == 18 and s["type"] == "figure" and s["label"] == "Figure 3.4.1" for s in body["sources"])


def test_figure_mlp_parameter_count() -> None:
    time.sleep(2.5)
    res = client.post("/ask", json={"question": "How many parameters including biases does the network in Figure 8.1.1 have?"})
    assert res.status_code == 200
    body = res.json()
    assert "46" in body["answer"]
    assert any(s["page"] == 39 and s["type"] == "figure" and s["label"] == "Figure 8.1.1" for s in body["sources"])


def test_figure_pca_digits_variance() -> None:
    time.sleep(2.5)
    res = client.post("/ask", json={"question": "In Figure 9.3.1, about how many principal components retain 90% of variation for digit images?"})
    assert res.status_code == 200
    body = res.json()
    assert "20" in body["answer"]
    assert any(s["page"] == 45 and s["type"] == "figure" and s["label"] == "Figure 9.3.1" for s in body["sources"])


# =====================================================================
# 6 CALCULATION QUESTIONS
# =====================================================================

def test_calc_house_price() -> None:
    res = client.post("/ask", json={"question": "House-price model: 70 m², 5 years old. Price?"})
    assert res.status_code == 200
    body = res.json()
    assert "179,500" in body["answer"] or "179.5" in body["answer"]
    assert any(s["page"] == 16 and s["type"] == "formula" and s["label"] == "" for s in body["sources"])


def test_calc_house_price_variant() -> None:
    res = client.post("/ask", json={"question": "House-price model: 100 m², 10 years old. Price?"})
    assert res.status_code == 200
    body = res.json()
    assert "235,000" in body["answer"] or "235" in body["answer"]
    assert any(s["page"] == 16 and s["type"] == "formula" for s in body["sources"])


def test_calc_bayes_10_percent() -> None:
    res = client.post("/ask", json={"question": "In the medical test example, if the disease affects 10% of people, what fraction of positives are true cases?"})
    assert res.status_code == 200
    body = res.json()
    assert "67.9%" in body["answer"] or "68%" in body["answer"]
    assert any(s["page"] == 11 and s["type"] == "formula" for s in body["sources"])


def test_calc_sigmoid_zero() -> None:
    res = client.post("/ask", json={"question": "Calculate the sigmoid of 0."})
    assert res.status_code == 200
    body = res.json()
    assert "0.5000" in body["answer"] or "50.00%" in body["answer"]
    assert any(s["page"] == 20 and s["type"] == "formula" for s in body["sources"])


def test_calc_fraud_precision_recall() -> None:
    res = client.post("/ask", json={"question": "The fraud model flags 300 transactions, 95 of them truly fraudulent. Calculate precision and recall."})
    assert res.status_code == 200
    body = res.json()
    assert "31.7%" in body["answer"] and "95.0%" in body["answer"]
    assert any(s["page"] == 26 and s["type"] == "table" and s["label"] == "Table 5.3.2" for s in body["sources"])


def test_calc_gradient_descent_step() -> None:
    res = client.post("/ask", json={"question": "Gradient descent step with old weight 2.0, learning rate 0.1, gradient 5.0?"})
    assert res.status_code == 200
    body = res.json()
    assert "1.5" in body["answer"]
    assert any(s["page"] == 13 and s["type"] == "formula" for s in body["sources"])


# =====================================================================
# 5 OUT-OF-BOOK QUESTIONS (Including Assignment Exclusion Check)
# =====================================================================

@pytest.mark.parametrize(
    "question",
    [
        "What is the capital city of France?",
        "How does LoRA low-rank adaptation fine-tune Llama 3 weights?",
        "What is the boiling point of liquid nitrogen in Kelvin?",
        "Who won the 2022 FIFA World Cup?",
        "What is the deadline of the NidusLab intern home task?",
    ],
)
def test_out_of_book_refusal(question: str) -> None:
    res = client.post("/ask", json={"question": question})
    assert res.status_code == 200
    body = res.json()
    assert "don't know" in body["answer"].lower() or "does not" in body["answer"].lower()
    assert body["sources"] == []


# =====================================================================
# INPUT VALIDATION, MISSING FAISS INDEX & STRICT LLM VALIDATION
# =====================================================================

def test_input_validation_errors() -> None:
    assert client.post("/ask", json={"question": "   "}).status_code == 422
    assert client.post("/ask", json={}).status_code == 422
    assert client.post("/ask", json={"question": "x" * 2001}).status_code == 422


def test_missing_dense_index_raises_clear_error_and_never_claims_hybrid(tmp_path: Path) -> None:
    with pytest.raises(FaissIndexError, match="Dense vector index missing"):
        HybridRetriever(index_dir=tmp_path, require_faiss=True)

    degraded = HybridRetriever(index_dir=tmp_path, require_faiss=False)
    assert degraded.dense_loaded is False
    assert degraded.hybrid_active is False
    assert degraded.retrieval_mode == "bm25_only"
    assert degraded.faiss_error is not None


def test_api_returns_500_when_dense_index_missing(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        main_module,
        "get_generator",
        lambda: (_ for _ in ()).throw(FaissIndexError("FAISS index missing in test")),
    )
    res = client.post("/ask", json={"question": "What is overfitting?"})
    assert res.status_code == 500
    assert "faiss index missing" in res.json()["detail"].lower()


def test_generation_strict_json_and_citation_validation(monkeypatch: pytest.MonkeyPatch) -> None:
    gen = AnswerGenerator()

    def make_fake_client(payload_text: str | Exception):
        class FakeModels:
            def generate_content(self, **_kwargs):
                if isinstance(payload_text, Exception):
                    raise payload_text
                return SimpleNamespace(text=payload_text)

        return SimpleNamespace(models=FakeModels())

    # 1. Empty used_evidence_indices -> refuses without fabricating [1]
    monkeypatch.setattr(
        gen,
        "_build_client",
        lambda: make_fake_client(json.dumps({"grounded": True, "answer": "Some answer", "used_evidence_indices": []})),
    )
    resp = gen.answer("What is generalisation and what is the generalisation gap?")
    assert resp.answer == NO_ANSWER_TEXT
    assert resp.sources == []

    # 2. Out-of-bounds evidence index -> refuses without fabricating [1]
    monkeypatch.setattr(
        gen,
        "_build_client",
        lambda: make_fake_client(json.dumps({"grounded": True, "answer": "Some answer", "used_evidence_indices": [99]})),
    )
    resp_oob = gen.answer("What is generalisation and what is the generalisation gap?")
    assert resp_oob.answer == NO_ANSWER_TEXT
    assert resp_oob.sources == []

    # 3. Non-boolean grounded field -> raises RuntimeError (never coerced)
    monkeypatch.setattr(
        gen,
        "_build_client",
        lambda: make_fake_client(json.dumps({"grounded": "yes", "answer": "Some answer", "used_evidence_indices": [1]})),
    )
    with pytest.raises(RuntimeError, match="boolean"):
        gen.answer("What is generalisation and what is the generalisation gap?")

    # 4. Malformed JSON -> raises RuntimeError
    monkeypatch.setattr(gen, "_build_client", lambda: make_fake_client("{not valid json"))
    with pytest.raises(RuntimeError, match="malformed JSON"):
        gen.answer("What is generalisation and what is the generalisation gap?")

    # 5. Gemini 429 quota exhaustion -> QuotaExhaustedError
    monkeypatch.setattr(gen, "_build_client", lambda: make_fake_client(RuntimeError("429 RESOURCE_EXHAUSTED quota")))
    with pytest.raises(QuotaExhaustedError):
        gen.answer("What is generalisation and what is the generalisation gap?")

