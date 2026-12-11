import 'dotenv/config';
import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_UPLOAD_MIMES,
  MissingKeyError,
  QuotaExhaustedError,
  analyzeUploadedDocument,
  answerBookQuestion,
} from './src/server/geminiClient';
import { KnowledgeBaseRetriever } from './src/server/ragEngine';

const PORT = 3000;
const PYTHON_VENV_UVICORN = path.resolve(process.cwd(), 'backend', '.venv', 'bin', 'uvicorn');
const CONFIGURED_PYTHON_URL = process.env.PYTHON_BACKEND_URL?.trim().replace(/\/$/, '') || '';
const USE_PYTHON_BACKEND = process.env.USE_PYTHON_BACKEND?.trim().toLowerCase() !== 'false';
const LOCAL_DEFAULT_PORT = Number(process.env.PYTHON_BACKEND_PORT?.trim() || 8001);
const LOCAL_PYTHON_URL = `http://127.0.0.1:${LOCAL_DEFAULT_PORT}`;

const IS_LOCAL_MANAGED_URL =
  !CONFIGURED_PYTHON_URL ||
  /^https?:\/\/(127\.0\.0\.1|localhost):(8000|8001)$/.test(CONFIGURED_PYTHON_URL);

const AUTO_START_PYTHON =
  USE_PYTHON_BACKEND &&
  process.env.AUTO_START_PYTHON_BACKEND?.trim().toLowerCase() !== 'false' &&
  IS_LOCAL_MANAGED_URL &&
  fs.existsSync(PYTHON_VENV_UVICORN);

let effectivePythonUrl =
  USE_PYTHON_BACKEND && (CONFIGURED_PYTHON_URL || fs.existsSync(PYTHON_VENV_UVICORN))
    ? CONFIGURED_PYTHON_URL || LOCAL_PYTHON_URL
    : '';

const retriever = new KnowledgeBaseRetriever();
let pythonChild: ChildProcess | null = null;

async function isPythonBackendReachable(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(1200) });
    if (!res.ok) return false;
    const data = (await res.json()) as Record<string, unknown>;
    return data?.backend === 'python-fastapi';
  } catch {
    return false;
  }
}

async function isPortAcceptingHttp(baseUrl: string): Promise<boolean> {
  try {
    await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(800) });
    return true;
  } catch {
    return false;
  }
}

async function ensureLocalPythonBackend(): Promise<void> {
  if (!effectivePythonUrl || !AUTO_START_PYTHON) {
    return;
  }
  if (await isPythonBackendReachable(effectivePythonUrl)) {
    console.log(`Connected to existing Python FastAPI backend at ${effectivePythonUrl}`);
    return;
  }

  // If configured local port (e.g. 8000) is occupied by an unrelated container service, bind local uvicorn on 8001
  let spawnPort = effectivePythonUrl.endsWith(':8000') ? 8000 : LOCAL_DEFAULT_PORT;
  if (await isPortAcceptingHttp(`http://127.0.0.1:${spawnPort}`)) {
    spawnPort = LOCAL_DEFAULT_PORT === spawnPort ? 8002 : LOCAL_DEFAULT_PORT;
  }
  const managedUrl = `http://127.0.0.1:${spawnPort}`;
  effectivePythonUrl = managedUrl;

  if (await isPythonBackendReachable(managedUrl)) {
    console.log(`Connected to Python FastAPI backend at ${managedUrl}`);
    return;
  }

  const backendDir = path.resolve(process.cwd(), 'backend');
  pythonChild = spawn(
    PYTHON_VENV_UVICORN,
    ['app.main:app', '--host', '127.0.0.1', '--port', String(spawnPort)],
    {
      cwd: backendDir,
      env: { ...process.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  pythonChild.stdout?.on('data', (chunk: Buffer) => {
    const line = chunk.toString().trim();
    if (line) console.log(`[FastAPI] ${line}`);
  });
  pythonChild.stderr?.on('data', (chunk: Buffer) => {
    const line = chunk.toString().trim();
    if (line) console.error(`[FastAPI] ${line}`);
  });
  pythonChild.on('exit', () => {
    pythonChild = null;
  });

  const cleanup = () => {
    if (pythonChild && !pythonChild.killed) {
      pythonChild.kill('SIGTERM');
    }
  };
  process.once('SIGINT', cleanup);
  process.once('SIGTERM', cleanup);
  process.once('exit', cleanup);

  // Wait up to 20s for uvicorn + sentence-transformers + FAISS index startup
  for (let i = 0; i < 40; i++) {
    if (await isPythonBackendReachable(managedUrl)) {
      console.log(`Connected to Python FastAPI backend at ${managedUrl}`);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  console.warn(`Python FastAPI backend at ${managedUrl} did not become ready within 20s.`);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max
  },
});

async function startServer() {
  await ensureLocalPythonBackend();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health endpoint
  const healthHandler = async (_req: Request, res: Response) => {
    const counts = retriever.getAllChunksCount();
    const defaultModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

    if (effectivePythonUrl) {
      try {
        const upstream = await fetch(`${effectivePythonUrl}/health`, {
          signal: AbortSignal.timeout(2500),
        });
        const upstreamJson = (await upstream.json()) as Record<string, unknown>;
        res.status(upstream.ok ? 200 : 503).json({
          ...upstreamJson,
          backend: 'python-fastapi',
          pythonBackendUrl: effectivePythonUrl,
          pythonBackendConnected: upstream.ok,
          knowledgeBase: counts,
        });
        return;
      } catch {
        res.status(503).json({
          status: 'degraded',
          backend: 'python-fastapi',
          model: defaultModel,
          pythonBackendUrl: effectivePythonUrl,
          pythonBackendConnected: false,
          faiss_loaded: false,
          hybrid_active: false,
          retrieval_mode: 'unavailable',
          knowledgeBase: counts,
          error: `Python FastAPI backend at ${effectivePythonUrl} is unavailable.`,
        });
        return;
      }
    }

    res.json({
      status: 'ok',
      backend: 'node-ts-fallback',
      model: defaultModel,
      pythonBackendConnected: false,
      knowledgeBase: counts,
    });
  };
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  // Official FastAPI-compatible endpoint: POST /ask -> { answer, sources }
  app.post('/ask', async (req: Request, res: Response) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question) {
      res.status(422).json({ detail: 'Question must not be empty.' });
      return;
    }
    if (question.length > 2000) {
      res.status(422).json({ detail: 'Question exceeds maximum length of 2000 characters.' });
      return;
    }

    // Strict Python FastAPI backend proxy (never silently fall back to TypeScript)
    if (effectivePythonUrl) {
      let upstream: globalThis.Response;
      try {
        upstream = await fetch(`${effectivePythonUrl}/ask`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question }),
          signal: AbortSignal.timeout(30000),
        });
      } catch {
        res.status(503).json({
          detail: `Python FastAPI backend at ${effectivePythonUrl} is unavailable. Please start uvicorn on port 8000 and retry.`,
        });
        return;
      }

      let data: Record<string, unknown> = {};
      try {
        data = (await upstream.json()) as Record<string, unknown>;
      } catch {
        // ignore JSON parse errors on error payloads
      }

      if (!upstream.ok) {
        const detail =
          typeof data.detail === 'string'
            ? data.detail
            : `Python FastAPI backend returned HTTP ${upstream.status}.`;
        res.status(upstream.status).json({ detail });
        return;
      }

      res.json({
        answer: data.answer,
        sources: data.sources,
      });
      return;
    }

    try {
      const result = await answerBookQuestion(question, retriever);
      // Strictly two top-level keys matching the official contract
      res.json({
        answer: result.answer,
        sources: result.sources,
      });
    } catch (err) {
      if (err instanceof QuotaExhaustedError) {
        res.status(503).json({ detail: err.message });
        return;
      }
      if (err instanceof MissingKeyError) {
        res.status(503).json({ detail: err.message });
        return;
      }
      res.status(502).json({ detail: 'Unable to generate a grounded response right now.' });
    }
  });

  // Grounded source preview endpoint for citation chip clicks
  app.get('/api/source/:page', (req: Request, res: Response) => {
    const page = Number(req.params.page);
    if (!Number.isInteger(page) || page < 1 || page > 48) {
      res.status(400).json({ detail: 'Physical PDF page must be between 1 and 48.' });
      return;
    }
    const label = typeof req.query.label === 'string' ? req.query.label : '';
    const artifact = retriever.getSourceArtifact(page, label);
    if (!artifact.chunk && !artifact.table && !artifact.figure) {
      res.status(404).json({ detail: 'Source artifact not found.' });
      return;
    }
    res.json(artifact);
  });

  app.get('/api/topics', (_req: Request, res: Response) => {
    res.json(retriever.getCatalog());
  });

  // Analyze uploaded document (.pdf, .docx, .xlsx, .pptx) via gemini-4-hydrogen
  app.post('/api/analyze-file', upload.single('file'), async (req: Request, res: Response) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ detail: 'Please attach a .pdf, .docx, .xlsx, or .pptx file.' });
      return;
    }

    const ext = path.extname(file.originalname).toLowerCase();
    const expectedMime = ALLOWED_UPLOAD_MIMES[ext];
    if (!expectedMime) {
      res.status(400).json({
        detail: 'Unsupported file format. Supported formats: PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx).',
      });
      return;
    }

    const question = typeof req.body?.question === 'string' ? req.body.question : '';
    try {
      const analysis = await analyzeUploadedDocument({
        fileName: file.originalname,
        mimeType: expectedMime,
        buffer: file.buffer,
        question,
      });
      res.json(analysis);
    } catch (err) {
      if (err instanceof QuotaExhaustedError || err instanceof MissingKeyError) {
        res.status(503).json({ detail: err.message });
        return;
      }
      res.status(502).json({ detail: 'Document analysis failed. Please try again.' });
    }
  });

  // Google Drive: list files using client-supplied OAuth Bearer token
  app.get('/api/drive/files', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ detail: 'Google Drive sign-in is required.' });
      return;
    }
    const qParam = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const safeTerm = qParam.replace(/'/g, "\\'");
    const mimeFilter =
      "(mimeType='application/pdf' or mimeType='application/vnd.google-apps.document' or mimeType='application/vnd.google-apps.spreadsheet' or mimeType='application/vnd.google-apps.presentation' or mimeType='application/vnd.openxmlformats-officedocument.wordprocessingml.document' or mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType='application/vnd.openxmlformats-officedocument.presentationml.presentation') and trashed=false";
    const fullQuery = safeTerm ? `${mimeFilter} and name contains '${safeTerm}'` : mimeFilter;

    try {
      const url = new URL('https://www.googleapis.com/drive/v3/files');
      url.searchParams.set('pageSize', '20');
      url.searchParams.set('orderBy', 'modifiedTime desc');
      url.searchParams.set('fields', 'files(id,name,mimeType,modifiedTime,size)');
      url.searchParams.set('q', fullQuery);

      const driveRes = await fetch(url.toString(), {
        headers: { Authorization: authHeader },
      });
      if (!driveRes.ok) {
        res.status(driveRes.status).json({ detail: 'Unable to fetch files from Google Drive.' });
        return;
      }
      const data = await driveRes.json();
      res.json({ files: data.files ?? [] });
    } catch {
      res.status(502).json({ detail: 'Error contacting Google Drive.' });
    }
  });

  // Google Drive: download/export selected file and analyze with gemini-4-hydrogen
  app.post('/api/drive/analyze', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ detail: 'Google Drive sign-in is required.' });
      return;
    }
    const fileId = typeof req.body?.fileId === 'string' ? req.body.fileId.trim() : '';
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'drive-document';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
    const question = typeof req.body?.question === 'string' ? req.body.question : '';

    if (!fileId || !/^[a-zA-Z0-9_-]+$/.test(fileId)) {
      res.status(400).json({ detail: 'Valid Google Drive fileId is required.' });
      return;
    }

    const googleExportMap: Record<string, { exportMime: string; targetExt: string }> = {
      'application/vnd.google-apps.document': { exportMime: 'application/pdf', targetExt: '.pdf' },
      'application/vnd.google-apps.spreadsheet': {
        exportMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        targetExt: '.xlsx',
      },
      'application/vnd.google-apps.presentation': { exportMime: 'application/pdf', targetExt: '.pdf' },
    };

    try {
      const exportCfg = googleExportMap[mimeType];
      const fetchUrl = exportCfg
        ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent(exportCfg.exportMime)}`
        : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;

      const fileRes = await fetch(fetchUrl, {
        headers: { Authorization: authHeader },
      });
      if (!fileRes.ok) {
        res.status(fileRes.status).json({ detail: 'Failed to download file from Google Drive.' });
        return;
      }
      const arrayBuf = await fileRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const effectiveMime = exportCfg ? exportCfg.exportMime : mimeType || 'application/pdf';

      const analysis = await analyzeUploadedDocument({
        fileName: exportCfg && !fileName.endsWith(exportCfg.targetExt) ? `${fileName}${exportCfg.targetExt}` : fileName,
        mimeType: effectiveMime,
        buffer,
        question,
      });
      res.json(analysis);
    } catch (err) {
      if (err instanceof QuotaExhaustedError || err instanceof MissingKeyError) {
        res.status(503).json({ detail: err.message });
        return;
      }
      res.status(502).json({ detail: 'Failed to analyze Google Drive document.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NidusLab Intelligence running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
