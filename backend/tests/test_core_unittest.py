"""Pure-Python unittest suite runnable with stdlib python3 -m unittest."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.calculator import (
    calculate_bayes_medical_test,
    calculate_classification_metrics,
    calculate_gradient_descent_step,
    calculate_house_price,
    calculate_sigmoid,
    calculate_softmax,
    evaluate_loan_decision_tree,
    try_deterministic_calculation,
)


class TestCalculatorAndKnowledgeBase(unittest.TestCase):
    def test_house_price_acceptance(self) -> None:
        res = calculate_house_price(70, 5)
        self.assertEqual(res.computed_value, "$179,500")
        self.assertEqual(res.page, 16)
        self.assertEqual(res.section, "3.2 Fitting by Least Squares")
        self.assertEqual(res.source_type, "formula")
        self.assertEqual(res.label, "")

    def test_loan_tree_acceptance(self) -> None:
        res = evaluate_loan_decision_tree(income_above_40k=True, debt_ratio=0.5)
        self.assertEqual(res.computed_value, "REJECT")
        self.assertEqual(res.page, 33)
        self.assertEqual(res.label, "Figure 7.1.1")

    def test_bayes_medical_test_1pct_and_10pct(self) -> None:
        r1 = calculate_bayes_medical_test(0.01, 0.95, 0.05)
        self.assertIn("16.1%", r1.computed_value)
        r10 = calculate_bayes_medical_test(0.10, 0.95, 0.05)
        self.assertIn("67.9%", r10.computed_value)

    def test_gradient_descent_and_sigmoid_and_softmax(self) -> None:
        gd = calculate_gradient_descent_step(2.0, 0.1, 5.0)
        self.assertEqual(gd.computed_value, "1.5")
        sig = calculate_sigmoid(0.0)
        self.assertEqual(sig.computed_value, "0.5000")
        sm = calculate_softmax([2.0, 1.0, 0.1])
        self.assertIn("65.9%", sm.computed_value)

    def test_fraud_metrics_exercise(self) -> None:
        m = calculate_classification_metrics(tp=95, fp=205, fn=5, tn=9695)
        self.assertIn("31.7%", m.computed_value)
        self.assertIn("95.0%", m.computed_value)

    def test_deterministic_router(self) -> None:
        r1 = try_deterministic_calculation("House-price model: 70 m², 5 years old. Price?")
        self.assertIsNotNone(r1)
        self.assertIn("179,500", r1.answer_text)  # type: ignore[union-attr]

        r2 = try_deterministic_calculation("Loan tree: income above 40k, debt ratio 0.5. Approve?")
        self.assertIsNotNone(r2)
        self.assertIn("REJECT", r2.answer_text)  # type: ignore[union-attr]

    def test_knowledge_base_integrity(self) -> None:
        base = Path(__file__).resolve().parent.parent / "data" / "extracted"
        tables = json.loads((base / "tables.json").read_text(encoding="utf-8"))
        figures = json.loads((base / "figures.json").read_text(encoding="utf-8"))
        chunks = json.loads((base / "knowledge_chunks.json").read_text(encoding="utf-8"))
        self.assertEqual(len(tables), 15)
        self.assertEqual(len(figures), 18)
        self.assertGreaterEqual(len(chunks), 40)
        for c in chunks:
            self.assertTrue(1 <= c["page"] <= 48)
            self.assertIn(c["type"], {"text", "table", "figure", "formula"})
        by_id = {c["id"]: c for c in chunks}
        self.assertEqual(by_id["text-6-2-def"]["page"], 30)
        self.assertEqual(by_id["text-6-2-laplace"]["page"], 31)
        meta_path = Path(__file__).resolve().parent.parent / "data" / "index" / "chunks_meta.json"
        if meta_path.exists():
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            self.assertEqual(meta["vector_count"], len(chunks))
            self.assertEqual(meta["chunk_ids"], [c["id"] for c in chunks])


if __name__ == "__main__":
    unittest.main()
