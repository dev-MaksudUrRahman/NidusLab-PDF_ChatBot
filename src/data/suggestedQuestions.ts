export const INITIAL_SUGGESTED_QUESTIONS: readonly string[] = [
  'Which algorithms scale slowly to big data?',
  'Explain the loan decision tree.',
  'Calculate the house price using the given model.',
  'What is the difference between ridge and lasso?',
];

export const QUESTION_BANK: readonly string[] = [
  ...INITIAL_SUGGESTED_QUESTIONS,
  'Loan tree: income above 40k, debt ratio 0.5. Approve?',
  'House-price model: 70 m², 5 years old. Price?',
  'What is the difference between supervised and unsupervised learning?',
  'What does the ROC curve in Figure 5.3.1 plot?',
  'Does ridge regression set weights to exactly zero?',
  'What happens when a decision tree grows too deep?',
  'Why split data into training, validation, and test sets?',
  'What happens if the gradient descent learning rate is too large?',
  'Which algorithm in Table A.1.1 has high interpretability and fast scaling?',
  'Calculate the sigmoid of 2.',
  'Gradient descent update: weight 2.0, learning rate 0.1, gradient 3.0.',
  'What does the bias-variance curve in Figure 3.4.1 show?',
  'According to Table 1.3.1, how do supervised and unsupervised learning differ?',
  'When should precision, recall, and F1 score be preferred over accuracy?',
  'Fraud model flags 20 transactions and 15 are truly fraudulent. Precision and recall?',
  'Loan tree: income below 40k, with guarantor. Approve?',
];

export function shuffleSuggestedQuestions(
  previous: readonly string[],
  excludeAsked: ReadonlySet<string> = new Set(),
  count = 4,
  randomFn: () => number = Math.random,
): string[] {
  const prevSet = new Set(previous);

  // Tier 1: Never shown in previous batch AND not already asked in this thread
  const freshPool = QUESTION_BANK.filter((q) => !prevSet.has(q) && !excludeAsked.has(q));

  // Tier 2: Not in previous batch (even if asked earlier)
  const fallbackPool = QUESTION_BANK.filter((q) => !prevSet.has(q) && !freshPool.includes(q));

  // Tier 3: Remaining items if bank < count * 2
  const remainderPool = QUESTION_BANK.filter((q) => prevSet.has(q));

  const shuffleInPlace = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(randomFn() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const combined = [
    ...shuffleInPlace(freshPool),
    ...shuffleInPlace(fallbackPool),
    ...shuffleInPlace(remainderPool),
  ];

  return combined.slice(0, Math.min(count, QUESTION_BANK.length));
}
