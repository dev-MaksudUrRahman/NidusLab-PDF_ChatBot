import { memo, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { FileText, FolderOpen, LogOut, Search, X } from 'lucide-react';
import { analyzeDriveDocument, listDriveFiles } from '../services/api';
import {
  getCachedDriveToken,
  initDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from '../services/driveAuth';
import type { DocumentAnalysisPayload, DriveFileItem } from '../types/chat';

interface DriveModalProps {
  open: boolean;
  onClose: () => void;
  onAnalysisReady: (fileName: string, question: string, payload: DocumentAnalysisPayload) => void;
}

export const DriveModal = memo(function DriveModal({ open, onClose, onAnalysisReady }: DriveModalProps) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => getCachedDriveToken());
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<DriveFileItem | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [question, setQuestion] = useState('');
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = initDriveAuth(
      (authedUser, accessToken) => {
        setUser(authedUser);
        setToken(accessToken);
      },
      () => {
        setUser(null);
        setToken(null);
      },
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!open || !token) return;
    setLoadingFiles(true);
    setError(null);
    listDriveFiles(token, searchTerm)
      .then((list) => setFiles(list))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to fetch Drive files.'))
      .finally(() => setLoadingFiles(false));
  }, [open, token]);

  if (!open) return null;

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      const res = await signInWithGoogleDrive();
      setUser(res.user);
      setToken(res.accessToken);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked by the popup blocker.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSearch = async () => {
    if (!token) return;
    setLoadingFiles(true);
    setError(null);
    try {
      const list = await listDriveFiles(token, searchTerm);
      setFiles(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search Google Drive.');
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleAnalyze = async () => {
    if (!token || !selectedFile) return;
    setAnalyzing(true);
    setError(null);
    try {
      const payload = await analyzeDriveDocument(token, selectedFile, question);
      onAnalysisReady(selectedFile.name, question.trim() || `Analyze ${selectedFile.name}`, payload);
      setSelectedFile(null);
      setQuestion('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleDrive();
    setUser(null);
    setToken(null);
    setFiles([]);
    setSelectedFile(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#080E0B] border border-[#A3FF12]/20 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-5 h-5 text-[#5BFF9E]" aria-hidden="true" />
            <div>
              <h2 id="drive-modal-title" className="font-display text-base font-semibold text-glow-hero">
                Google Drive Documents
              </h2>
              <p className="text-xs text-[#95AD9C]">
                Import PDF, Docs, Sheets, or Slides to analyze in your workspace
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Drive browser"
            className="p-2 rounded-lg text-[#95AD9C] hover:text-[#F3FFF6] hover:bg-[#A3FF12]/[0.08] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-4 py-2.5 text-xs text-amber-200">
              {error}
            </div>
          )}

          {!token ? (
            <div className="py-6 text-center space-y-4">
              <p className="text-sm text-[#95AD9C] max-w-md mx-auto">
                Sign in with Google to grant read-only access to your Drive documents, spreadsheets, and presentations.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="gsi-material-button mx-auto"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
                </div>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[#95AD9C]">
                <span>Signed in as {user?.email || user?.displayName || 'Google User'}</span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1 text-[#95AD9C] hover:text-[#F3FFF6]"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Disconnect</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#95AD9C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSearch();
                    }}
                    placeholder="Filter Drive files by name..."
                    aria-label="Filter Google Drive files"
                    className="w-full rounded-xl bg-[#0C1410] border border-[#A3FF12]/15 pl-9 pr-3 py-2 text-sm text-[#F3FFF6] placeholder:text-[#95AD9C]/70 focus:outline-none focus:border-[#A3FF12]/55"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSearch}
                  disabled={loadingFiles}
                  className="rounded-xl bg-[#A3FF12]/[0.08] hover:bg-[#A3FF12]/[0.14] border border-[#A3FF12]/20 px-3.5 py-2 text-xs font-medium text-[#F3FFF6] whitespace-nowrap shrink-0"
                >
                  Search
                </button>
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {loadingFiles && <p className="text-xs text-[#95AD9C] py-4 text-center">Loading Drive files...</p>}
                {!loadingFiles && files.length === 0 && (
                  <p className="text-xs text-[#95AD9C] py-4 text-center">
                    No matching PDF, Docs, Sheets, or Slides files found.
                  </p>
                )}
                {files.map((f) => {
                  const selected = selectedFile?.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFile(f)}
                      className={`w-full text-left rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-3 transition-colors ${
                        selected
                          ? 'bg-[#A3FF12]/15 border-[#A3FF12]/55 text-[#F3FFF6]'
                          : 'bg-[#0C1410] border-white/[0.08] text-[#D7EADF] hover:border-[#A3FF12]/30'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[#A3FF12] shrink-0" aria-hidden="true" />
                        <span className="truncate text-sm font-medium">{f.name}</span>
                      </div>
                      <span className="text-[11px] font-mono text-[#95AD9C] shrink-0">
                        {f.size ? `${Math.max(1, Math.round(Number(f.size) / 1024))} KB` : 'Google Doc'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedFile && (
                <div className="pt-3 border-t border-white/[0.08] space-y-3">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={`Optional question about ${selectedFile.name}...`}
                    aria-label="Question about selected Drive document"
                    className="w-full rounded-xl bg-[#0C1410] border border-[#A3FF12]/15 px-3.5 py-2 text-sm text-[#F3FFF6] placeholder:text-[#95AD9C]/70 focus:outline-none focus:border-[#A3FF12]/55"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAnalyze}
                      disabled={analyzing}
                      className="rounded-xl bg-[#A3FF12] hover:bg-[#BEFF54] shadow-[0_0_18px_rgba(163,255,18,0.3)] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-[#060A08] transition-colors"
                    >
                      {analyzing ? 'Analyzing document...' : 'Analyze Document'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
