import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KnowledgeBaseRetriever,
  calculateBayesMedicalTest,
  calculateHousePrice,
  evaluateLoanDecisionTree,
  tryDeterministicCalculation,
} from './ragEngine';

const retriever = new KnowledgeBaseRetriever();

test('knowledge base loads all 15 tables and 18 figures intact', () => {
  const counts = retriever.getAllChunksCount();
  assert.equal(counts.tables, 15);
  assert.equal(counts.figures, 18);
  assert.ok(counts.chunks >= 40);
});

test('Acceptance Test 1 (TABLE): Which algorithms are slow to scale to big data?', () => {
  const hits = retriever.search('Which algorithms are slow to scale to big data?');
  assert.ok(hits.length > 0);
  const top = hits[0];
  assert.equal(top.section, 'A.1 Algorithm Selection Guide');
  assert.equal(top.page, 47);
  assert.equal(top.type, 'table');
  assert.equal(top.label, 'Table A.1.1');
  assert.match(top.content, /k-nearest neighbours/i);
  assert.match(top.content, /Kernel SVM/i);
});

test('Acceptance Test 2 (FIGURE): Loan tree income above 40k, debt ratio 0.5 -> REJECT', () => {
  const calc = tryDeterministicCalculation('Loan tree: income above 40k, debt ratio 0.5. Approve?');
  assert.ok(calc);
  assert.equal(calc.computedValue, 'REJECT');
  assert.equal(calc.section, '7.1 Decision Trees');
  assert.equal(calc.page, 33);
  assert.equal(calc.sourceType, 'figure');
  assert.equal(calc.label, 'Figure 7.1.1');
});

test('Acceptance Test 3 (CALCULATION): House-price model 70 m2, 5 years old -> $179,500', () => {
  const calc = tryDeterministicCalculation('House-price model: 70 m², 5 years old. Price?');
  assert.ok(calc);
  assert.equal(calc.computedValue, '$179,500');
  assert.match(calc.answerText, /179\.5 thousand dollars/);
  assert.equal(calc.section, '3.2 Fitting by Least Squares');
  assert.equal(calc.page, 16);
  assert.equal(calc.sourceType, 'formula');
  assert.equal(calc.label, '');
});

test('Acceptance Test 4 (TABLE REASONING): Ridge regression zero weights -> No, only lasso', () => {
  const hits = retriever.search('Does ridge regression set weights to exactly zero?');
  assert.ok(hits.length > 0);
  const top = hits[0];
  assert.equal(top.section, '3.5 Regularisation');
  assert.equal(top.page, 18);
  assert.equal(top.type, 'table');
  assert.equal(top.label, 'Table 3.5.1');
});

test('Out-of-book questions return no high-confidence matches', () => {
  const hits1 = retriever.search('What is the capital city of France?');
  assert.equal(hits1.length, 0);
  const hits2 = retriever.search('Who won the 2022 FIFA World Cup?');
  assert.equal(hits2.length, 0);
});

test('Deterministic calculator helper bounds and accuracy', () => {
  assert.throws(() => calculateHousePrice(-10, 5));
  assert.equal(evaluateLoanDecisionTree(false, undefined, true).computedValue, 'APPROVE');
  assert.match(calculateBayesMedicalTest(0.1).computedValue, /67\.9%/);
});

test('Book catalog lists sections, 15 tables, and 18 figures within pages 1-48', () => {
  const catalog = retriever.getCatalog();
  assert.equal(catalog.tables.length, 15);
  assert.equal(catalog.figures.length, 18);
  assert.ok(catalog.sections.length >= 9);
  for (const t of catalog.tables) {
    assert.ok(t.page >= 1 && t.page <= 48);
  }
  for (const f of catalog.figures) {
    assert.ok(f.page >= 1 && f.page <= 48);
  }
});

