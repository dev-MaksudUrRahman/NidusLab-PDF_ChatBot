export type SphereState =
  | 'idle'
  | 'listening'
  | 'searching'
  | 'thinking'
  | 'answering'
  | 'error';

export type SourceType = 'text' | 'table' | 'figure' | 'formula';

export interface SourceCitation {
  section: string;
  page: number;
  type: SourceType;
  label: string;
}

export interface SourceArtifactDetail {
  chunk?: {
    id: string;
    section: string;
    page: number;
    type: SourceType;
    label: string;
    title: string;
    content: string;
  };
  table?: {
    id: string;
    label: string;
    caption: string;
    section: string;
    page: number;
    headers: string[];
    rows: string[][];
  };
  figure?: {
    id: string;
    label: string;
    caption: string;
    section: string;
    page: number;
    description: string;
  };
}

export interface DocumentAnalysisPayload {
  fileName: string;
  mimeType: string;
  summary: string;
  keyPoints: string[];
  structuredData: Array<{ label: string; value: string }>;
  answer: string;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: SourceCitation[];
  documentAnalysis?: DocumentAnalysisPayload;
  attachedFileName?: string;
  status?: 'ok' | 'no-evidence' | 'quota-error' | 'network-error' | 'server-error';
  retryQuestion?: string;
  createdAt: number;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
}
