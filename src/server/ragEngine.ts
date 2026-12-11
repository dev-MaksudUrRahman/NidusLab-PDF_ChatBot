import fs from 'fs';
import path from 'path';

export type SourceType = 'text' | 'table' | 'figure' | 'formula';

export interface SourceCitation {
  section: string;
  page: number;
  type: SourceType;
  label: string;
}

export interface KnowledgeChunk {
  id: string;
  section: string;
  page: number;
  type: SourceType;
  label: string;
  title: string;
  content: string;
}

export interface TableArtifact {
  id: string;
  label: string;
  caption: string;
  section: string;
  page: number;
  type: 'table';
  headers: string[];
  rows: string[][];
}

export interface FigureArtifact {
  id: string;
  label: string;
  caption: string;
  section: string;
  page: number;
  type: 'figure';
  description: string;
}

export interface RetrievedChunk extends KnowledgeChunk {
  score: number;
}

export interface CalculationResult {
  answerText: string;
  formula: string;
  substitution: string;
  computedValue: string;
  units: string;
  section: string;
  page: number;
  sourceType: SourceType;
  label: string;
}

export const NO_ANSWER_TEXT =
  "I don't know — the reference book Machine Learning Essentials does not contain supporting information to answer this question.";

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does',
  'for', 'from', 'how', 'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the',
  'this', 'to', 'what', 'when', 'where', 'which', 'who', 'why', 'with',
  'you', 'your', 'given', 'using', 'book', 'model', 'please', 'tell', 'me',
]);

export function tokenize(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
  return matches.filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

export function calculateHousePrice(areaM2: number, ageYears: number): CalculationResult {
  if (!Number.isFinite(areaM2) || !Number.isFinite(ageYears) || areaM2 <= 0 || ageYears < 0) {
    throw new Error('Area must be positive and age must be non-negative.');
  }
  const areaTerm = Number((2.1 * areaM2).toFixed(6));
  const ageTerm = Number((1.5 * ageYears).toFixed(6));
  const priceThousands = Number((40 + areaTerm - ageTerm).toFixed(6));
  const dollars = Math.round(priceThousands * 1000);
  const answerText = [
    'Formula: price = 40 + (2.1 × area_m2) − (1.5 × age_years)',
    `Substitution: 40 + (2.1 × ${areaM2}) − (1.5 × ${ageYears}) = 40 + ${areaTerm} − ${ageTerm} = ${priceThousands} thousand dollars`,
    `Computed answer: $${dollars.toLocaleString('en-US')} (${priceThousands} thousand dollars).`,
  ].join('\n');

  return {
    answerText,
    formula: 'price = 40 + (2.1 × area_m2) − (1.5 × age_years)',
    substitution: `40 + (2.1 × ${areaM2}) − (1.5 × ${ageYears})`,
    computedValue: `$${dollars.toLocaleString('en-US')}`,
    units: 'thousand dollars (USD)',
    section: '3.2 Fitting by Least Squares',
    page: 16,
    sourceType: 'formula',
    label: '',
  };
}

export function evaluateLoanDecisionTree(
  incomeAbove40k: boolean,
  debtRatio?: number,
  hasGuarantor?: boolean,
): CalculationResult {
  if (incomeAbove40k) {
    if (debtRatio === undefined || !Number.isFinite(debtRatio)) {
      throw new Error('Debt ratio is required when income is above 40k.');
    }
    const debtAbove = debtRatio > 0.45;
    const decision = debtAbove ? 'REJECT' : 'APPROVE';
    const answerText = [
      'Following Figure 7.1.1 (Loan approval decision tree):',
      '- Income above 40k? -> YES',
      `- Debt ratio above 0.45? (${debtRatio} > 0.45) -> ${debtAbove ? 'YES' : 'NO'}`,
      `Result: ${decision}.`,
    ].join('\n');
    return {
      answerText,
      formula: 'Figure 7.1.1 Decision Tree',
      substitution: `income_above_40k=true, debt_ratio=${debtRatio}`,
      computedValue: decision,
      units: 'decision',
      section: '7.1 Decision Trees',
      page: 33,
      sourceType: 'figure',
      label: 'Figure 7.1.1',
    };
  }
  if (hasGuarantor === undefined) {
    throw new Error('Guarantor status is required when income is not above 40k.');
  }
  const decision = hasGuarantor ? 'APPROVE' : 'REJECT';
  const answerText = [
    'Following Figure 7.1.1 (Loan approval decision tree):',
    '- Income above 40k? -> NO',
    `- Has guarantor? -> ${hasGuarantor ? 'YES' : 'NO'}`,
    `Result: ${decision}.`,
  ].join('\n');
  return {
    answerText,
    formula: 'Figure 7.1.1 Decision Tree',
    substitution: `income_above_40k=false, has_guarantor=${hasGuarantor}`,
    computedValue: decision,
    units: 'decision',
    section: '7.1 Decision Trees',
    page: 33,
    sourceType: 'figure',
    label: 'Figure 7.1.1',
  };
}

export function calculateBayesMedicalTest(
  prevalence: number,
  sensitivity = 0.95,
  falsePositiveRate = 0.05,
  population = 10000,
): CalculationResult {
  const pPos = sensitivity * prevalence + falsePositiveRate * (1 - prevalence);
  const posterior = (sensitivity * prevalence) / pPos;
  const ill = Math.round(population * prevalence);
  const tp = Math.round(ill * sensitivity);
  const healthy = population - ill;
  const fp = Math.round(healthy * falsePositiveRate);
  const pct = (posterior * 100).toFixed(1);
  const answerText = [
    'Formula: P(ill | positive) = [P(positive | ill) × P(ill)] / P(positive)',
    `Substitution: (${sensitivity} × ${prevalence}) / [(${sensitivity} × ${prevalence}) + (${falsePositiveRate} × ${(1 - prevalence).toFixed(2)})]`,
    `Out of ${population.toLocaleString('en-US')} people: ${ill} ill (${tp} positive) and ${healthy.toLocaleString('en-US')} healthy (${fp} positive), giving ${tp + fp} positives total.`,
    `Computed answer: ${pct}% (${posterior.toFixed(4)}).`,
  ].join('\n');
  return {
    answerText,
    formula: 'P(H | E) = P(E | H) × P(H) / P(E)',
    substitution: `(${sensitivity} × ${prevalence}) / ${pPos.toFixed(6)}`,
    computedValue: `${pct}%`,
    units: 'probability (%)',
    section: '2.2 Probability and Uncertainty',
    page: 11,
    sourceType: 'formula',
    label: '',
  };
}

export function calculateGradientDescentStep(
  oldWeight: number,
  learningRate: number,
  gradient: number,
): CalculationResult {
  const step = Number((learningRate * gradient).toFixed(6));
  const newWeight = Number((oldWeight - step).toFixed(6));
  const answerText = [
    'Formula: new weights = old weights − learning rate × gradient',
    `Substitution: ${oldWeight} − (${learningRate} × ${gradient}) = ${oldWeight} − ${step} = ${newWeight}`,
    `Computed answer: ${newWeight}.`,
  ].join('\n');
  return {
    answerText,
    formula: 'new weights = old weights − learning rate × gradient',
    substitution: `${oldWeight} − (${learningRate} × ${gradient})`,
    computedValue: String(newWeight),
    units: 'weight units',
    section: '2.3 Optimisation',
    page: 13,
    sourceType: 'formula',
    label: '',
  };
}

export function calculateSigmoid(z: number): CalculationResult {
  const val = 1 / (1 + Math.exp(-z));
  const answerText = [
    'Formula: sigmoid(z) = 1 / (1 + e^(−z))',
    `Substitution: 1 / (1 + e^(−(${z})))`,
    `Computed answer: ${val.toFixed(4)} (${(val * 100).toFixed(2)}%).`,
  ].join('\n');
  return {
    answerText,
    formula: 'sigmoid(z) = 1 / (1 + e^(−z))',
    substitution: `1 / (1 + e^(-${z}))`,
    computedValue: val.toFixed(4),
    units: 'probability',
    section: '4.1 Logistic Regression',
    page: 20,
    sourceType: 'formula',
    label: '',
  };
}

export function calculateFraudMetrics(tp: number, flagged: number, totalFraud = 100): CalculationResult {
  const precision = tp / flagged;
  const recall = tp / totalFraud;
  const f1 = (2 * precision * recall) / (precision + recall);
  const answerText = [
    `Precision = TP / (TP + FP) = ${tp} / ${flagged} = ${precision.toFixed(4)} (${(precision * 100).toFixed(1)}%)`,
    `Recall = TP / (TP + FN) = ${tp} / ${totalFraud} = ${recall.toFixed(4)} (${(recall * 100).toFixed(1)}%)`,
    `F1 score = 2 × Precision × Recall / (Precision + Recall) = ${f1.toFixed(4)} (${(f1 * 100).toFixed(1)}%).`,
  ].join('\n');
  return {
    answerText,
    formula: 'Precision = TP/(TP+FP); Recall = TP/(TP+FN); F1 = 2PR/(P+R)',
    substitution: `TP=${tp}, FP=${flagged - tp}, FN=${totalFraud - tp}`,
    computedValue: `Precision ${(precision * 100).toFixed(1)}%, Recall ${(recall * 100).toFixed(1)}%`,
    units: 'ratio / %',
    section: '5.3 Measuring Classification Performance',
    page: 26,
    sourceType: 'table',
    label: 'Table 5.3.2',
  };
}

export function tryDeterministicCalculation(question: string): CalculationResult | null {
  const q = question.toLowerCase().trim();

  // 1. House price linear model (Section 3.2, page 16)
  if (
    (q.includes('house') || q.includes('m2') || q.includes('m²') || q.includes('square metre') || q.includes('area')) &&
    (q.includes('age') || q.includes('year') || q.includes('price'))
  ) {
    const areaMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:m2|m²|sq\s*m|square\s*met(?:er|re)s?)/);
    const ageMatch =
      q.match(/(\d+(?:\.\d+)?)\s*(?:years?\s*old|years?|yrs?)\b/) ??
      q.match(/aged\s*(\d+(?:\.\d+)?)/);
    if (areaMatch && ageMatch) {
      return calculateHousePrice(Number(areaMatch[1]), Number(ageMatch[1]));
    }
  }

  // 2. Loan decision tree (Figure 7.1.1, page 33)
  if ((q.includes('loan') || q.includes('tree') || q.includes('debt')) && (q.includes('40k') || q.includes('income') || q.includes('debt ratio'))) {
    let incomeAbove: boolean | undefined;
    if (/income\s*(?:is\s*)?(?:above|over|>|greater than)\s*40\s*k?/.test(q)) {
      incomeAbove = true;
    } else if (/income\s*(?:is\s*)?(?:below|under|<=|<|not above)\s*40\s*k?/.test(q)) {
      incomeAbove = false;
    } else {
      const incMatch = q.match(/income\s*(?:of|=|:)?\s*\$?\s*(\d+(?:\.\d+)?)\s*(k)?/);
      if (incMatch) {
        const val = Number(incMatch[1]) * (incMatch[2] ? 1000 : 1);
        incomeAbove = val > 40000;
      }
    }

    const debtMatch = q.match(/debt\s*ratio\s*(?:is|=|of|:)?\s*(\d+(?:\.\d+)?)/);
    const hasGuarantor =
      q.includes('with guarantor') || q.includes('has guarantor') || q.includes('guarantor: yes')
        ? true
        : q.includes('no guarantor') || q.includes('without guarantor') || q.includes('guarantor: no')
          ? false
          : undefined;

    if (incomeAbove === true && debtMatch) {
      return evaluateLoanDecisionTree(true, Number(debtMatch[1]));
    }
    if (incomeAbove === false && hasGuarantor !== undefined) {
      return evaluateLoanDecisionTree(false, undefined, hasGuarantor);
    }
  }

  // 3. Bayes medical test prevalence variant (page 11)
  if ((q.includes('medical') || q.includes('disease') || q.includes('bayes')) && (q.includes('%') || q.includes('affects') || q.includes('prevalence'))) {
    const pctMatch = q.match(/(?:affects|prevalence(?:\s*of)?)\s*(\d+(?:\.\d+)?)\s*%/);
    if (pctMatch) {
      return calculateBayesMedicalTest(Number(pctMatch[1]) / 100);
    }
  }

  // 4. Sigmoid value
  if (q.includes('sigmoid')) {
    const zMatch = q.match(/sigmoid\s*(?:of|\()?\s*(-?\d+(?:\.\d+)?)\)?/);
    if (zMatch) {
      return calculateSigmoid(Number(zMatch[1]));
    }
  }

  // 5. Gradient descent step
  if (q.includes('gradient descent') || (q.includes('learning rate') && q.includes('gradient') && q.includes('weight'))) {
    const wM = q.match(/(?:old\s*)?weight\s*(?:=|of|is)?\s*(-?\d+(?:\.\d+)?)/);
    const lrM = q.match(/(?:learning\s*rate|eta)\s*(?:=|of|is)?\s*(\d+(?:\.\d+)?)/);
    const gM = q.match(/gradient\s*(?:=|of|is)?\s*(-?\d+(?:\.\d+)?)/);
    if (wM && lrM && gM) {
      return calculateGradientDescentStep(Number(wM[1]), Number(lrM[1]), Number(gM[1]));
    }
  }

  // 6. Fraud precision & recall
  if ((q.includes('flags') || q.includes('precision') || q.includes('recall')) && (q.includes('fraud') || q.includes('positive'))) {
    const flaggedM = q.match(/flags\s*(\d+)\s*transactions?/);
    const trueM = q.match(/(\d+)\s*(?:of\s*them\s*)?(?:truly\s*)?fraudulent/);
    if (flaggedM && trueM) {
      const flagged = Number(flaggedM[1]);
      const tp = Number(trueM[1]);
      if (tp <= flagged && tp <= 100) {
        return calculateFraudMetrics(tp, flagged);
      }
    }
  }

  return null;
}

export class KnowledgeBaseRetriever {
  private chunks: KnowledgeChunk[];
  private tables: TableArtifact[];
  private figures: FigureArtifact[];
  private docTokens: string[][];
  private idf: Map<string, number>;
  private avgDl: number;

  constructor(dataDir = path.resolve(process.cwd(), 'backend', 'data', 'extracted')) {
    this.chunks = JSON.parse(fs.readFileSync(path.join(dataDir, 'knowledge_chunks.json'), 'utf-8'));
    this.tables = JSON.parse(fs.readFileSync(path.join(dataDir, 'tables.json'), 'utf-8'));
    this.figures = JSON.parse(fs.readFileSync(path.join(dataDir, 'figures.json'), 'utf-8'));

    this.docTokens = this.chunks.map((c) =>
      tokenize(`${c.title} ${c.section} ${c.label} ${c.content}`),
    );
    const nDocs = Math.max(this.docTokens.length, 1);
    const df = new Map<string, number>();
    for (const toks of this.docTokens) {
      for (const tok of new Set(toks)) {
        df.set(tok, (df.get(tok) ?? 0) + 1);
      }
    }
    this.idf = new Map();
    for (const [term, freq] of df.entries()) {
      this.idf.set(term, Math.log(1 + (nDocs - freq + 0.5) / (freq + 0.5)));
    }
    const totalToks = this.docTokens.reduce((acc, t) => acc + t.length, 0);
    this.avgDl = totalToks / nDocs;
  }

  public getAllChunksCount(): { chunks: number; tables: number; figures: number } {
    return {
      chunks: this.chunks.length,
      tables: this.tables.length,
      figures: this.figures.length,
    };
  }

  public getCatalog(): {
    sections: Array<{ section: string; page: number }>;
    tables: Array<{ label: string; caption: string; section: string; page: number }>;
    figures: Array<{ label: string; caption: string; section: string; page: number }>;
  } {
    const sectionMap = new Map<string, number>();
    for (const c of this.chunks) {
      if (!sectionMap.has(c.section)) {
        sectionMap.set(c.section, c.page);
      }
    }
    const sections = Array.from(sectionMap.entries()).map(([section, page]) => ({ section, page }));
    const tables = this.tables.map((t) => ({
      label: t.label,
      caption: t.caption,
      section: t.section,
      page: t.page,
    }));
    const figures = this.figures.map((f) => ({
      label: f.label,
      caption: f.caption,
      section: f.section,
      page: f.page,
    }));
    return { sections, tables, figures };
  }

  public getSourceArtifact(page: number, label = ''): {
    chunk?: KnowledgeChunk;
    table?: TableArtifact;
    figure?: FigureArtifact;
  } {
    const cleanLabel = label.trim().toLowerCase();
    const table = this.tables.find(
      (t) => t.page === page && (!cleanLabel || t.label.toLowerCase() === cleanLabel),
    );
    const figure = this.figures.find(
      (f) => f.page === page && (!cleanLabel || f.label.toLowerCase() === cleanLabel),
    );
    const chunk = this.chunks.find(
      (c) => c.page === page && (!cleanLabel || c.label.toLowerCase() === cleanLabel),
    );
    return { chunk, table, figure };
  }

  public search(question: string, topK = 4): RetrievedChunk[] {
    const qTokens = tokenize(question);
    const qLower = question.toLowerCase();
    if (qTokens.length === 0) return [];

    const k1 = 1.5;
    const b = 0.75;
    const rawScores = this.docTokens.map((toks) => {
      const dl = toks.length;
      const tf = new Map<string, number>();
      for (const tok of toks) {
        tf.set(tok, (tf.get(tok) ?? 0) + 1);
      }
      let score = 0;
      for (const qt of qTokens) {
        const f = tf.get(qt) ?? 0;
        if (f > 0) {
          const idf = this.idf.get(qt) ?? 0;
          score += (idf * (f * (k1 + 1))) / (f + k1 * (1 - b + (b * dl) / Math.max(this.avgDl, 1)));
        }
      }
      return score;
    });

    const maxRaw = Math.max(...rawScores, 0);
    const results: RetrievedChunk[] = [];

    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];
      const raw = rawScores[i];
      const norm = maxRaw > 0 ? raw / maxRaw : 0;
      const labelLower = (chunk.label || '').toLowerCase();
      const docTokenSet = new Set(this.docTokens[i]);
      const matchedCount = qTokens.filter((qt) => docTokenSet.has(qt)).length;

      let boost = 0;
      if (labelLower && qLower.includes(labelLower)) {
        boost += 0.55;
      }
      if ((qLower.includes('table') || qLower.includes('big data') || qLower.includes('scale')) && chunk.type === 'table') {
        boost += 0.12;
      }
      if ((qLower.includes('figure') || qLower.includes('tree') || qLower.includes('roc') || qLower.includes('plot')) && chunk.type === 'figure') {
        boost += 0.12;
      }
      if ((qLower.includes('ridge') || qLower.includes('lasso')) && chunk.id === 'table-3-5-1') {
        boost += 0.25;
      }
      if ((qLower.includes('slow') && qLower.includes('big data')) && chunk.id === 'table-a-1-1') {
        boost += 0.35;
      }

      const minMatches = qTokens.length >= 3 ? 2 : 1;
      if ((raw < 2.2 || matchedCount < minMatches) && boost === 0) {
        continue;
      }

      results.push({
        ...chunk,
        score: Number((norm + boost).toFixed(4)),
      });
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }

  public validateCitations(rawSources: Array<Partial<SourceCitation>>, retrieved: RetrievedChunk[]): SourceCitation[] {
    const validMap = new Map<string, RetrievedChunk>();
    for (const c of retrieved) {
      validMap.set(`${c.section}|${c.page}|${c.type}|${c.label}`, c);
    }
    const validated: SourceCitation[] = [];
    const seen = new Set<string>();
    for (const s of rawSources) {
      const key = `${s.section ?? ''}|${Number(s.page ?? 0)}|${s.type ?? ''}|${s.label ?? ''}`;
      if (validMap.has(key) && !seen.has(key)) {
        seen.add(key);
        const match = validMap.get(key)!;
        validated.push({
          section: match.section,
          page: match.page,
          type: match.type,
          label: match.label,
        });
      }
    }
    return validated;
  }
}
