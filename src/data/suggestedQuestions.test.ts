import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SUGGESTED_QUESTIONS,
  QUESTION_BANK,
  shuffleSuggestedQuestions,
} from './suggestedQuestions';

test('shuffleSuggestedQuestions returns 4 unique prompts excluding previous set', () => {
  const next = shuffleSuggestedQuestions(INITIAL_SUGGESTED_QUESTIONS, new Set(), 4);
  assert.equal(next.length, 4);
  assert.equal(new Set(next).size, 4);
  for (const q of next) {
    assert.ok(QUESTION_BANK.includes(q));
    assert.ok(!INITIAL_SUGGESTED_QUESTIONS.includes(q));
  }
});

test('shuffleSuggestedQuestions avoids already-asked questions when fresh ones exist', () => {
  const asked = new Set<string>([
    'Loan tree: income above 40k, debt ratio 0.5. Approve?',
    'House-price model: 70 m², 5 years old. Price?',
  ]);
  const next = shuffleSuggestedQuestions(INITIAL_SUGGESTED_QUESTIONS, asked, 4);
  assert.equal(next.length, 4);
  for (const q of next) {
    assert.ok(!asked.has(q));
    assert.ok(!INITIAL_SUGGESTED_QUESTIONS.includes(q));
  }
});

test('shuffleSuggestedQuestions gracefully cycles when nearly all prompts are exhausted', () => {
  const almostAll = new Set<string>(QUESTION_BANK.slice(0, QUESTION_BANK.length - 2));
  const next = shuffleSuggestedQuestions(INITIAL_SUGGESTED_QUESTIONS, almostAll, 4);
  assert.equal(next.length, 4);
  assert.equal(new Set(next).size, 4);
});
