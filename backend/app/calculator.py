from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class CalculationResult:
    answer_text: str
    formula: str
    substitution: str
    computed_value: str
    units: str
    section: str
    page: int
    source_type: str
    label: str = ""


def calculate_house_price(area_m2: float, age_years: float) -> CalculationResult:
    """Section 3.2 Fitting by Least Squares (physical PDF page 16)."""
    if area_m2 <= 0 or age_years < 0:
        raise ValueError("Area must be positive and age must be non-negative.")
    area_term = round(2.1 * area_m2, 6)
    age_term = round(1.5 * age_years, 6)
    price_thousands = round(40.0 + area_term - age_term, 6)
    dollars = int(round(price_thousands * 1000))
    answer_text = (
        f"Formula: price = 40 + (2.1 × area_m2) − (1.5 × age_years)\n"
        f"Substitution: 40 + (2.1 × {area_m2:g}) − (1.5 × {age_years:g}) = "
        f"40 + {area_term:g} − {age_term:g} = {price_thousands:g} thousand dollars\n"
        f"Predicted price: ${dollars:,} ({price_thousands:g} thousand dollars)."
    )
    return CalculationResult(
        answer_text=answer_text,
        formula="price = 40 + (2.1 × area_m2) − (1.5 × age_years)",
        substitution=f"40 + (2.1 × {area_m2:g}) − (1.5 × {age_years:g})",
        computed_value=f"${dollars:,}",
        units="thousand dollars (USD)",
        section="3.2 Fitting by Least Squares",
        page=16,
        source_type="formula",
        label="",
    )


def calculate_bayes_medical_test(
    prevalence: float,
    sensitivity: float,
    false_positive_rate: float,
    population: int = 10000,
) -> CalculationResult:
    """Section 2.2 Probability and Uncertainty — Definition 2.2.1 / Eq. (2.2.1), PDF page 11."""
    if not (0.0 <= prevalence <= 1.0 and 0.0 <= sensitivity <= 1.0 and 0.0 <= false_positive_rate <= 1.0):
        raise ValueError("Probabilities must be between 0 and 1.")
    p_pos = (sensitivity * prevalence) + (false_positive_rate * (1.0 - prevalence))
    if p_pos == 0:
        raise ValueError("Total positive probability cannot be zero.")
    posterior = (sensitivity * prevalence) / p_pos
    ill_count = round(population * prevalence)
    tp = round(ill_count * sensitivity)
    healthy_count = population - ill_count
    fp = round(healthy_count * false_positive_rate)
    total_pos = tp + fp
    pct = posterior * 100.0
    answer_text = (
        f"Formula: P(ill | positive) = [P(positive | ill) × P(ill)] / P(positive)\n"
        f"Substitution: ({sensitivity:g} × {prevalence:g}) / "
        f"[({sensitivity:g} × {prevalence:g}) + ({false_positive_rate:g} × {1 - prevalence:g})]\n"
        f"Out of {population:,} people: {ill_count} ill ({tp} positive) and {healthy_count:,} healthy ({fp} positive), "
        f"giving {total_pos} positives total.\n"
        f"Computed posterior probability: {posterior:.4f} ({pct:.1f}%, about {round(pct)}%)."
    )
    return CalculationResult(
        answer_text=answer_text,
        formula="P(H | E) = P(E | H) × P(H) / P(E)",
        substitution=f"({sensitivity:g} × {prevalence:g}) / ({p_pos:.6g})",
        computed_value=f"{pct:.1f}%",
        units="probability (%)",
        section="2.2 Probability and Uncertainty",
        page=11,
        source_type="formula",
        label="",
    )


def calculate_gradient_descent_step(old_weight: float, learning_rate: float, gradient: float) -> CalculationResult:
    """Section 2.3 Optimisation — Definition 2.3.2 / Eq. (2.3.1), PDF page 13."""
    step = learning_rate * gradient
    new_weight = old_weight - step
    answer_text = (
        f"Formula: new weights = old weights − learning rate × gradient\n"
        f"Substitution: {old_weight:g} − ({learning_rate:g} × {gradient:g}) = {old_weight:g} − {step:g}\n"
        f"Computed new weight: {new_weight:g}."
    )
    return CalculationResult(
        answer_text=answer_text,
        formula="new weights = old weights − learning rate × gradient",
        substitution=f"{old_weight:g} − ({learning_rate:g} × {gradient:g})",
        computed_value=f"{new_weight:g}",
        units="weight units",
        section="2.3 Optimisation",
        page=13,
        source_type="formula",
        label="",
    )


def calculate_sigmoid(z: float) -> CalculationResult:
    """Section 4.1 Logistic Regression — Eq. (4.1.1), PDF page 20."""
    val = 1.0 / (1.0 + math.exp(-z))
    answer_text = (
        f"Formula: sigmoid(z) = 1 / (1 + e^(−z))\n"
        f"Substitution: 1 / (1 + e^(−({z:g})))\n"
        f"Computed probability: {val:.4f} ({val * 100:.2f}%)."
    )
    return CalculationResult(
        answer_text=answer_text,
        formula="sigmoid(z) = 1 / (1 + e^(−z))",
        substitution=f"1 / (1 + e^(-{z:g}))",
        computed_value=f"{val:.4f}",
        units="probability",
        section="4.1 Logistic Regression",
        page=20,
        source_type="formula",
        label="",
    )


def calculate_classification_metrics(tp: int, fp: int, fn: int, tn: Optional[int] = None) -> CalculationResult:
    """Section 5.3 Measuring Classification Performance — Table 5.3.2, PDF page 26."""
    if tp < 0 or fp < 0 or fn < 0 or (tn is not None and tn < 0):
        raise ValueError("Confusion matrix counts must be non-negative.")
    if tp + fp == 0 or tp + fn == 0:
        raise ValueError("TP + FP and TP + FN must be positive.")
    precision = tp / (tp + fp)
    recall = tp / (tp + fn)
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    lines = [
        f"Precision = TP / (TP + FP) = {tp} / ({tp} + {fp}) = {precision:.4f} ({precision * 100:.1f}%)",
        f"Recall = TP / (TP + FN) = {tp} / ({tp} + {fn}) = {recall:.4f} ({recall * 100:.1f}%)",
        f"F1 score = 2 × Precision × Recall / (Precision + Recall) = {f1:.4f} ({f1 * 100:.1f}%)",
    ]
    if tn is not None:
        total = tp + fp + fn + tn
        accuracy = (tp + tn) / total
        specificity = tn / (tn + fp) if (tn + fp) > 0 else 0.0
        lines.insert(0, f"Accuracy = (TP + TN) / all = ({tp} + {tn}) / {total} = {accuracy:.4f} ({accuracy * 100:.1f}%)")
        lines.append(f"Specificity = TN / (TN + FP) = {tn} / ({tn + fp}) = {specificity:.4f} ({specificity * 100:.1f}%)")
    return CalculationResult(
        answer_text="\n".join(lines),
        formula="Precision = TP/(TP+FP); Recall = TP/(TP+FN); F1 = 2PR/(P+R)",
        substitution=f"TP={tp}, FP={fp}, FN={fn}" + (f", TN={tn}" if tn is not None else ""),
        computed_value=f"Precision {precision * 100:.1f}%, Recall {recall * 100:.1f}%, F1 {f1 * 100:.1f}%",
        units="ratio / %",
        section="5.3 Measuring Classification Performance",
        page=26,
        source_type="table",
        label="Table 5.3.2",
    )


def calculate_softmax(scores: list[float]) -> CalculationResult:
    """Section 4.3 More Than Two Classes — PDF page 22."""
    if not scores:
        raise ValueError("Scores list must not be empty.")
    max_s = max(scores)
    exps = [math.exp(s - max_s) for s in scores]
    total = sum(exps)
    probs = [e / total for e in exps]
    formatted = ", ".join(f"{p * 100:.1f}%" for p in probs)
    return CalculationResult(
        answer_text=(
            f"Formula: softmax(s_i) = e^(s_i) / Σ e^(s_j)\n"
            f"Substitution: scores = {scores}\n"
            f"Computed probabilities: {formatted}."
        ),
        formula="softmax(s_i) = exp(s_i) / sum(exp(s_j))",
        substitution=f"scores={scores}",
        computed_value=formatted,
        units="probabilities (%)",
        section="4.3 More Than Two Classes",
        page=22,
        source_type="text",
        label="",
    )


def evaluate_loan_decision_tree(
    income_above_40k: bool,
    debt_ratio: Optional[float] = None,
    has_guarantor: Optional[bool] = None,
) -> CalculationResult:
    """Section 7.1 Decision Trees — Figure 7.1.1, physical PDF page 33."""
    if income_above_40k:
        if debt_ratio is None:
            raise ValueError("Debt ratio is required when income is above 40k.")
        debt_above = debt_ratio > 0.45
        decision = "REJECT" if debt_above else "APPROVE"
        reasoning = (
            f"1. Income above 40k? -> YES\n"
            f"2. Debt ratio above 0.45? ({debt_ratio:g} > 0.45) -> {'YES' if debt_above else 'NO'}\n"
            f"Result: {decision}."
        )
    else:
        if has_guarantor is None:
            raise ValueError("Guarantor status is required when income is not above 40k.")
        decision = "APPROVE" if has_guarantor else "REJECT"
        reasoning = (
            f"1. Income above 40k? -> NO\n"
            f"2. Has guarantor? -> {'YES' if has_guarantor else 'NO'}\n"
            f"Result: {decision}."
        )
    return CalculationResult(
        answer_text=reasoning,
        formula="Figure 7.1.1 Loan Decision Tree",
        substitution=f"income_above_40k={income_above_40k}, debt_ratio={debt_ratio}, has_guarantor={has_guarantor}",
        computed_value=decision,
        units="decision",
        section="7.1 Decision Trees",
        page=33,
        source_type="figure",
        label="Figure 7.1.1",
    )


def try_deterministic_calculation(question: str) -> Optional[CalculationResult]:
    """Detect supported book calculation queries and execute them in Python without eval()."""
    q = question.lower().strip()

    # 1. House price linear model (Section 3.2, page 16)
    if ("house" in q or "m2" in q or "m²" in q or "square metre" in q or "area" in q) and (
        "age" in q or "years" in q or "year" in q or "price" in q
    ):
        area_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:m2|m²|sq\s*m|square\s*met(?:er|re)s?)", q)
        age_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:years?\s*old|years?|yrs?)\b", q)
        if not age_match:
            age_match = re.search(r"aged\s*(\d+(?:\.\d+)?)", q)
        if area_match and age_match:
            return calculate_house_price(float(area_match.group(1)), float(age_match.group(1)))

    # 2. Loan decision tree (Figure 7.1.1, page 33)
    if ("loan" in q or "tree" in q or "debt" in q) and ("40k" in q or "income" in q or "debt ratio" in q):
        income_above: Optional[bool] = None
        if re.search(r"income\s*(?:is\s*)?(?:above|over|>|greater than)\s*40\s*k?", q):
            income_above = True
        elif re.search(r"income\s*(?:is\s*)?(?:below|under|<=|<|not above)\s*40\s*k?", q):
            income_above = False
        else:
            inc_num = re.search(r"income\s*(?:of|=|:)?\s*\$?\s*(\d+(?:\.\d+)?)\s*(k)?", q)
            if inc_num:
                val = float(inc_num.group(1)) * (1000.0 if inc_num.group(2) else 1.0)
                income_above = val > 40000.0

        debt_match = re.search(r"debt\s*ratio\s*(?:is|=|of|:)?\s*(\d+(?:\.\d+)?)", q)
        guarantor_yes = "with guarantor" in q or "has guarantor" in q or "guarantor: yes" in q
        guarantor_no = "no guarantor" in q or "without guarantor" in q or "guarantor: no" in q

        if income_above is True and debt_match:
            return evaluate_loan_decision_tree(True, debt_ratio=float(debt_match.group(1)))
        if income_above is False and (guarantor_yes or guarantor_no):
            return evaluate_loan_decision_tree(False, has_guarantor=guarantor_yes)

    # 3. Bayes medical test prevalence variant (Exercise 2.1 / Section 2.2, page 11)
    if ("medical" in q or "disease" in q or "bayes" in q) and ("%" in q or "prevalence" in q or "affects" in q):
        pct_match = re.search(r"(?:affects|prevalence(?:\s*of)?)\s*(\d+(?:\.\d+)?)\s*%", q)
        if pct_match:
            prev = float(pct_match.group(1)) / 100.0
            return calculate_bayes_medical_test(prevalence=prev, sensitivity=0.95, false_positive_rate=0.05)

    # 4. Sigmoid calculation
    if "sigmoid" in q:
        z_match = re.search(r"sigmoid\s*(?:of|\()?\s*(-?\d+(?:\.\d+)?)\)?", q)
        if z_match:
            return calculate_sigmoid(float(z_match.group(1)))

    # 5. Gradient descent step calculation
    if "gradient descent" in q or ("learning rate" in q and "gradient" in q and "weight" in q):
        w_m = re.search(r"(?:old\s*)?weight\s*(?:=|of|is)?\s*(-?\d+(?:\.\d+)?)", q)
        lr_m = re.search(r"(?:learning\s*rate|eta)\s*(?:=|of|is)?\s*(\d+(?:\.\d+)?)", q)
        g_m = re.search(r"gradient\s*(?:=|of|is)?\s*(-?\d+(?:\.\d+)?)", q)
        if w_m and lr_m and g_m:
            return calculate_gradient_descent_step(float(w_m.group(1)), float(lr_m.group(1)), float(g_m.group(1)))

    # 6. Fraud / Confusion matrix precision & recall calculation (Exercise 5.1 / Section 5.3)
    if ("flags" in q or "precision" in q or "recall" in q) and ("fraud" in q or "positive" in q):
        flagged_m = re.search(r"flags\s*(\d+)\s*transactions?", q)
        true_m = re.search(r"(\d+)\s*(?:of\s*them\s*)?(?:truly\s*)?fraudulent", q)
        if flagged_m and true_m:
            flagged = int(flagged_m.group(1))
            tp = int(true_m.group(1))
            total_fraud = 100
            if tp <= flagged and tp <= total_fraud:
                return calculate_classification_metrics(tp=tp, fp=flagged - tp, fn=total_fraud - tp, tn=10000 - total_fraud - (flagged - tp))

    return None
