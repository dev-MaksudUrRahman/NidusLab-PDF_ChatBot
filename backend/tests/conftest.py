"""Offline API-test fixture; the production app still uses Gemini when configured."""
from __future__ import annotations

import json
import re
from types import SimpleNamespace

import pytest


def _extract_evidence(prompt: str) -> tuple[str, list[str]]:
    question_match = re.search(r"Question:\s*(.*?)\n\nRetrieved Evidence", prompt, re.S)
    question = question_match.group(1).strip() if question_match else ""
    blocks = re.findall(
        r"\[Evidence (\d+)\]\nsection: .*?\npage: .*?\ntype: .*?\nlabel: .*?\ncontent: (.*?)(?=\n\n\[Evidence |\n\nReturn a JSON object:)",
        prompt,
        re.S,
    )
    return question, [content.strip() for _, content in blocks]


@pytest.fixture(autouse=True)
def stub_gemini_for_offline_tests(monkeypatch: pytest.MonkeyPatch) -> None:
    """Make backend/API tests deterministic without a real key or network call.

    This stub echoes only retrieved evidence, so tests exercise extraction,
    ranking, refusal and source handling. It does not claim to test live LLM quality.
    """
    from app.generation import AnswerGenerator

    class FakeModels:
        def generate_content(self, **kwargs):
            _question, evidence = _extract_evidence(str(kwargs.get("contents", "")))
            grounded = bool(evidence)
            answer = "\n\n".join(evidence) if grounded else "I don't know."
            payload = {
                "grounded": grounded,
                "answer": answer,
                "used_evidence_indices": list(range(1, len(evidence) + 1)),
            }
            return SimpleNamespace(text=json.dumps(payload))

    class FakeClient:
        models = FakeModels()

    monkeypatch.setattr(AnswerGenerator, "_build_client", lambda self: FakeClient())
