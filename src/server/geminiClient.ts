import { GoogleGenAI, Type, type GenerateContentResponse } from '@google/genai';
import {
  KnowledgeBaseRetriever,
  NO_ANSWER_TEXT,
  type RetrievedChunk,
  type SourceCitation,
  tryDeterministicCalculation,
} from './ragEngine';

const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export const ALLOWED_UPLOAD_MIMES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export class QuotaExhaustedError extends Error {
  constructor(message = 'The free-tier Gemini API quota is temporarily exhausted. Please try again shortly.') {
    super(message);
    this.name = 'QuotaExhaustedError';
  }
}

export class MissingKeyError extends Error {
  constructor(message = 'Gemini API key is not configured in Secrets.') {
    super(message);
    this.name = 'MissingKeyError';
  }
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new MissingKeyError();
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientUnavailable(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('503') || msg.includes('unavailable') || msg.includes('high demand');
}

function classifyGeminiError(err: unknown): never {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand')
  ) {
    throw new QuotaExhaustedError();
  }
  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    throw new MissingKeyError('Invalid or missing Gemini API key. Please check Settings > Secrets.');
  }
  throw new Error(msg);
}

async function generateContentFreeTier(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
): Promise<GenerateContentResponse> {
  try {
    return await ai.models.generateContent({ model: GEMINI_MODEL, ...params });
  } catch (err) {
    if (!isTransientUnavailable(err)) {
      throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
    try {
      return await ai.models.generateContent({ model: GEMINI_MODEL, ...params });
    } catch (retryErr) {
      if (isTransientUnavailable(retryErr) && GEMINI_MODEL !== 'gemini-3.5-flash-lite') {
        // Fallback strictly within free-tier flash-lite model, never paid models
        return await ai.models.generateContent({ model: 'gemini-3.5-flash-lite', ...params });
      }
      throw retryErr;
    }
  }
}

const BOOK_SYSTEM_INSTRUCTION = `You are NidusLab Intelligence, an accurate machine learning research assistant whose ONLY knowledge source is the 48-page reference textbook "Machine Learning Essentials".

RULES:
1. Answer ONLY using the retrieved evidence chunks provided in the prompt.
2. Never use general outside knowledge or guess.
3. If the evidence does not directly answer the question, set grounded=false and answer: "${NO_ANSWER_TEXT}"
4. If the question rests on a false premise (e.g. claiming ridge regression sets weights to exactly zero), explicitly correct it using the book's evidence.
5. Keep the answer clear, concise, and mathematically accurate. Cite only indices of evidence chunks actually used.`;

export async function answerBookQuestion(
  question: string,
  retriever: KnowledgeBaseRetriever,
): Promise<{ answer: string; sources: SourceCitation[] }> {
  // 1. Deterministic calculation or decision-tree path first (never let LLM guess arithmetic)
  const calc = tryDeterministicCalculation(question);
  if (calc) {
    return {
      answer: calc.answerText,
      sources: [
        {
          section: calc.section,
          page: calc.page,
          type: calc.sourceType,
          label: calc.label,
        },
      ],
    };
  }

  // 2. Hybrid local retrieval
  const retrieved: RetrievedChunk[] = retriever.search(question, 4);
  if (retrieved.length === 0 || retrieved[0].score < 0.35) {
    return {
      answer: NO_ANSWER_TEXT,
      sources: [],
    };
  }

  // 3. Call Gemini Free-Tier SDK (`gemini-4-hydrogen`) for grounded synthesis
  const ai = getGenAIClient();
  const evidenceText = retrieved
    .map(
      (c, i) =>
        `[Evidence ${i + 1}]\nsection: ${c.section}\npage: ${c.page}\ntype: ${c.type}\nlabel: ${c.label}\ncontent: ${c.content}`,
    )
    .join('\n\n');

  const prompt = `Question: ${question}\n\nRetrieved Evidence from Machine Learning Essentials:\n\n${evidenceText}`;

  let response: GenerateContentResponse;
  try {
    response = await generateContentFreeTier(ai, {
      contents: prompt,
      config: {
        systemInstruction: BOOK_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            grounded: {
              type: Type.BOOLEAN,
              description: 'True only if the retrieved evidence directly answers the question.',
            },
            answer: {
              type: Type.STRING,
              description: 'Clear, grounded answer based strictly on the retrieved evidence.',
            },
            usedEvidenceIndices: {
              type: Type.ARRAY,
              items: { type: Type.INTEGER },
              description: '1-based indices of the evidence chunks used.',
            },
          },
          required: ['grounded', 'answer', 'usedEvidenceIndices'],
        },
      },
    });
  } catch (err) {
    throw classifyGeminiError(err);
  }

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    return { answer: NO_ANSWER_TEXT, sources: [] };
  }

  let parsed: { grounded?: unknown; answer?: unknown; usedEvidenceIndices?: unknown };
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Gemini returned malformed JSON response.');
  }

  if (typeof parsed.grounded !== 'boolean') {
    throw new Error('Gemini JSON grounded field must be a boolean.');
  }
  if (!parsed.grounded) {
    return { answer: NO_ANSWER_TEXT, sources: [] };
  }

  const answerText = typeof parsed.answer === 'string' ? parsed.answer.trim() : '';
  if (!answerText || answerText.toLowerCase().startsWith("i don't know")) {
    return { answer: NO_ANSWER_TEXT, sources: [] };
  }

  if (!Array.isArray(parsed.usedEvidenceIndices)) {
    return { answer: NO_ANSWER_TEXT, sources: [] };
  }

  const candidateSources: SourceCitation[] = [];
  for (const idx of parsed.usedEvidenceIndices) {
    if (Number.isInteger(idx) && idx >= 1 && idx <= retrieved.length) {
      const c = retrieved[idx - 1];
      candidateSources.push({
        section: c.section,
        page: c.page,
        type: c.type,
        label: c.label,
      });
    }
  }
  const validatedSources = retriever.validateCitations(candidateSources, retrieved);
  if (validatedSources.length === 0) {
    return { answer: NO_ANSWER_TEXT, sources: [] };
  }

  return {
    answer: answerText,
    sources: validatedSources,
  };
}

export interface DocumentAnalysisResult {
  fileName: string;
  mimeType: string;
  summary: string;
  keyPoints: string[];
  structuredData: Array<{ label: string; value: string }>;
  answer: string;
}

export async function analyzeUploadedDocument(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  question?: string;
}): Promise<DocumentAnalysisResult> {
  const ai = getGenAIClient();
  const { fileName, mimeType, buffer, question } = params;

  const userTask = question?.trim()
    ? `Analyze the uploaded file "${fileName}" and answer this user request grounded strictly in its contents: "${question.trim()}". Also provide a concise summary, key points, and any extracted structured data or metrics.`
    : `Analyze the uploaded file "${fileName}". Provide a concise executive summary, key points, and extract structured facts, tables, or metrics grounded strictly in the document.`;

  // Use inlineData for <= 15 MB files, or Gemini Files API for larger files
  const INLINE_LIMIT_BYTES = 15 * 1024 * 1024;
  let filePart: Record<string, unknown>;
  let uploadedFileName: string | undefined;

  try {
    if (buffer.byteLength <= INLINE_LIMIT_BYTES) {
      filePart = {
        inlineData: {
          mimeType,
          data: buffer.toString('base64'),
        },
      };
    } else {
      const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
      const uploaded = await ai.files.upload({
        file: blob,
        config: { mimeType, displayName: fileName },
      });
      uploadedFileName = uploaded.name;
      filePart = {
        fileData: {
          fileUri: uploaded.uri,
          mimeType: uploaded.mimeType ?? mimeType,
        },
      };
    }

    const response = await generateContentFreeTier(ai, {
      contents: {
        parts: [filePart as never, { text: userTask }],
      },
      config: {
        systemInstruction:
          'You are NidusLab Document Intelligence. Extract facts, tables, and answers strictly from the attached document without inventing information not present in the file.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING, description: 'Concise 2-3 sentence summary of the document.' },
            keyPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3-6 grounded key takeaways from the file.',
            },
            structuredData: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  value: { type: Type.STRING },
                },
                required: ['label', 'value'],
              },
              description: 'Key structured fields, metrics, or table highlights extracted from the file.',
            },
            answer: {
              type: Type.STRING,
              description: 'Direct grounded answer to the user question, or comprehensive overview if no specific question was asked.',
            },
          },
          required: ['summary', 'keyPoints', 'structuredData', 'answer'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return {
      fileName,
      mimeType,
      summary: String(parsed.summary ?? 'Document analyzed.'),
      keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map(String) : [],
      structuredData: Array.isArray(parsed.structuredData)
        ? parsed.structuredData.map((item: { label?: unknown; value?: unknown }) => ({
            label: String(item.label ?? ''),
            value: String(item.value ?? ''),
          }))
        : [],
      answer: String(parsed.answer ?? parsed.summary ?? ''),
    };
  } catch (err) {
    throw classifyGeminiError(err);
  } finally {
    if (uploadedFileName) {
      await ai.files.delete({ name: uploadedFileName }).catch(() => undefined);
    }
  }
}
