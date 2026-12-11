import type {
  DocumentAnalysisPayload,
  DriveFileItem,
  SourceArtifactDetail,
  SourceCitation,
} from '../types/chat';

export interface AskApiResponse {
  answer: string;
  sources: SourceCitation[];
}

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly kind: 'quota' | 'network' | 'server' | 'validation';

  constructor(message: string, status: number, kind: 'quota' | 'network' | 'server' | 'validation') {
    super(message);
    this.status = status;
    this.kind = kind;
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

export async function askReferenceBook(question: string): Promise<AskApiResponse> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
  } catch {
    throw new ApiRequestError(
      'Unable to reach the NidusLab server. Please check your connection and try again.',
      0,
      'network',
    );
  }

  if (!res.ok) {
    let detail = 'The server could not process this request right now.';
    try {
      const body = await res.json();
      if (typeof body?.detail === 'string') {
        detail = body.detail;
      }
    } catch {
      // ignore json parse error
    }
    const lower = detail.toLowerCase();
    const isQuotaError =
      res.status === 429 ||
      lower.includes('quota') ||
      lower.includes('rate') ||
      lower.includes('resource_exhausted');
    if (isQuotaError) {
      throw new ApiRequestError(
        'The AI service is temporarily unavailable due to free-tier quota limits. Please wait a moment and retry.',
        res.status,
        'quota',
      );
    }
    if (res.status === 503 && (lower.includes('backend') || lower.includes('fastapi') || lower.includes('uvicorn'))) {
      throw new ApiRequestError(detail, res.status, 'network');
    }
    if (res.status === 503) {
      throw new ApiRequestError(detail, res.status, 'quota');
    }
    if (res.status === 422 || res.status === 400) {
      throw new ApiRequestError(detail, res.status, 'validation');
    }
    throw new ApiRequestError(
      detail || 'The knowledge service encountered an unexpected issue. Please try again.',
      res.status,
      'server',
    );
  }

  const data = (await res.json()) as AskApiResponse;
  return {
    answer: String(data.answer ?? ''),
    sources: Array.isArray(data.sources) ? data.sources : [],
  };
}

export async function fetchSourceArtifact(page: number, label = ''): Promise<SourceArtifactDetail> {
  const qs = label ? `?label=${encodeURIComponent(label)}` : '';
  const res = await fetch(`${API_BASE}/api/source/${page}${qs}`);
  if (!res.ok) {
    throw new Error('Could not load source details.');
  }
  return (await res.json()) as SourceArtifactDetail;
}

export async function analyzeDocumentFile(file: File, question = ''): Promise<DocumentAnalysisPayload> {
  const form = new FormData();
  form.append('file', file);
  if (question.trim()) {
    form.append('question', question.trim());
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/analyze-file`, {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new ApiRequestError('Network error while uploading file.', 0, 'network');
  }

  if (!res.ok) {
    let detail = 'Unable to analyze the uploaded document.';
    try {
      const body = await res.json();
      if (typeof body?.detail === 'string') detail = body.detail;
    } catch {
      // ignore
    }
    if (res.status === 503 || res.status === 429) {
      throw new ApiRequestError(detail, res.status, 'quota');
    }
    throw new ApiRequestError(detail, res.status, 'server');
  }

  return (await res.json()) as DocumentAnalysisPayload;
}

export async function listDriveFiles(accessToken: string, query = ''): Promise<DriveFileItem[]> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  const res = await fetch(`${API_BASE}/api/drive/files${qs}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new ApiRequestError('Unable to list Google Drive files.', res.status, 'server');
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function analyzeDriveDocument(
  accessToken: string,
  file: DriveFileItem,
  question = '',
): Promise<DocumentAnalysisPayload> {
  const res = await fetch(`${API_BASE}/api/drive/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      fileId: file.id,
      fileName: file.name,
      mimeType: file.mimeType,
      question,
    }),
  });
  if (!res.ok) {
    let detail = 'Unable to analyze the selected Google Drive file.';
    try {
      const body = await res.json();
      if (typeof body?.detail === 'string') detail = body.detail;
    } catch {
      // ignore
    }
    throw new ApiRequestError(detail, res.status, res.status === 503 ? 'quota' : 'server');
  }
  return (await res.json()) as DocumentAnalysisPayload;
}

export interface BookCatalog {
  sections: Array<{ section: string; page: number }>;
  tables: Array<{ label: string; caption: string; section: string; page: number }>;
  figures: Array<{ label: string; caption: string; section: string; page: number }>;
}

export async function fetchBookCatalog(): Promise<BookCatalog> {
  const res = await fetch(`${API_BASE}/api/topics`);
  if (!res.ok) {
    throw new Error('Could not load book catalog.');
  }
  return (await res.json()) as BookCatalog;
}

