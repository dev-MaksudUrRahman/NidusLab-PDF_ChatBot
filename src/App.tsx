import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, FolderOpen, Paperclip, Plus, Sparkles } from 'lucide-react';
import { BookTopicsDrawer } from './components/BookTopicsDrawer';
import { ChatWindow } from './components/ChatWindow';
import { DriveModal } from './components/DriveModal';
import { KnowledgeSphereFallback } from './components/KnowledgeSphereFallback';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  INITIAL_SUGGESTED_QUESTIONS,
  shuffleSuggestedQuestions,
} from './data/suggestedQuestions';
import { ApiRequestError, analyzeDocumentFile, askReferenceBook } from './services/api';
import type { ChatMessageItem, DocumentAnalysisPayload, SphereState } from './types/chat';

const LazyKnowledgeSphere = lazy(() => import('./components/KnowledgeSphere'));

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const INITIAL_AUTOSTART =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('autostart') === '1';

const AUTOSTART_SEED: ChatMessageItem[] = [
  {
    id: 'autostart-seed',
    role: 'assistant',
    content:
      'I am ready to answer questions strictly from Machine Learning Essentials (48 pages, 9 chapters, 15 tables, and 18 figures). Ask a question below, explore a table or figure, or attach a document.',
    status: 'ok',
    createdAt: Date.now(),
  },
];

export default function App() {
  const [messages, setMessages] = useState<ChatMessageItem[]>(
    INITIAL_AUTOSTART ? AUTOSTART_SEED : [],
  );
  const [inputValue, setInputValue] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [loadingPhase, setLoadingPhase] = useState<'searching' | 'thinking' | null>(null);
  const [sphereState, setSphereState] = useState<SphereState>('idle');
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>(() => [
    ...INITIAL_SUGGESTED_QUESTIONS,
  ]);

  const quickFileRef = useRef<HTMLInputElement | null>(null);
  const answeringTimerRef = useRef<number | null>(null);
  const askedHistoryRef = useRef<Set<string>>(new Set());

  // Keep latest state in refs so memoized callbacks remain identity-stable while typing
  const inputRef = useRef(inputValue);
  inputRef.current = inputValue;
  const attachedFileRef = useRef(attachedFile);
  attachedFileRef.current = attachedFile;
  const loadingPhaseRef = useRef(loadingPhase);
  loadingPhaseRef.current = loadingPhase;

  useEffect(() => {
    return () => {
      if (answeringTimerRef.current) {
        window.clearTimeout(answeringTimerRef.current);
      }
    };
  }, []);

  const setIdleSoon = useCallback(() => {
    if (answeringTimerRef.current) {
      window.clearTimeout(answeringTimerRef.current);
    }
    answeringTimerRef.current = window.setTimeout(() => {
      setSphereState('idle');
    }, 1800);
  }, []);

  const rotateSuggestedQuestions = useCallback((lastAsked?: string) => {
    if (lastAsked) {
      askedHistoryRef.current.add(lastAsked);
    }
    setSuggestedQuestions((prev) =>
      shuffleSuggestedQuestions(prev, askedHistoryRef.current, 4),
    );
  }, []);

  const handleShuffleSuggestions = useCallback(() => {
    rotateSuggestedQuestions();
  }, [rotateSuggestedQuestions]);

  const handleInputChange = useCallback((val: string) => {
    setInputValue(val);
    if (loadingPhaseRef.current === null) {
      const nextState: SphereState = val.trim().length > 0 ? 'listening' : 'idle';
      setSphereState((prev) => (prev === nextState ? prev : nextState));
    }
  }, []);

  const focusComposer = useCallback(() => {
    window.requestAnimationFrame(() => {
      const el = document.getElementById('chat-composer-input') as HTMLTextAreaElement | null;
      el?.focus();
    });
  }, []);

  const handlePopulateQuestion = useCallback(
    (question: string) => {
      setInputValue(question);
      setSphereState((prev) => (prev === 'listening' ? prev : 'listening'));
      focusComposer();
    },
    [focusComposer],
  );

  const submitQuestion = useCallback(
    async (overrideQuestion?: string) => {
      if (loadingPhaseRef.current !== null) return;

      const currentFile = overrideQuestion ? null : attachedFileRef.current;
      const rawQuestion = (overrideQuestion ?? inputRef.current).trim();
      if (!rawQuestion && !currentFile) return;

      const userContent = currentFile
        ? rawQuestion || `Analyze ${currentFile.name}`
        : rawQuestion;

      const userMsg: ChatMessageItem = {
        id: createId(),
        role: 'user',
        content: userContent,
        attachedFileName: currentFile?.name,
        createdAt: Date.now(),
      };

      setMessages((prev) => [...prev, userMsg]);
      if (!overrideQuestion) {
        setInputValue('');
        setAttachedFile(null);
      }

      setLoadingPhase('searching');
      setSphereState('searching');

      const thinkingTimer = window.setTimeout(() => {
        setLoadingPhase((curr) => (curr === 'searching' ? 'thinking' : curr));
        setSphereState((curr) => (curr === 'searching' ? 'thinking' : curr));
      }, 450);

      try {
        if (currentFile) {
          const analysis = await analyzeDocumentFile(currentFile, rawQuestion);
          window.clearTimeout(thinkingTimer);
          setLoadingPhase(null);
          setSphereState('answering');
          setMessages((prev) => [
            ...prev,
            {
              id: createId(),
              role: 'assistant',
              content: analysis.answer || analysis.summary,
              documentAnalysis: analysis,
              status: 'ok',
              createdAt: Date.now(),
            },
          ]);
          rotateSuggestedQuestions(rawQuestion || undefined);
          setIdleSoon();
          return;
        }

        const res = await askReferenceBook(rawQuestion);
        window.clearTimeout(thinkingTimer);
        setLoadingPhase(null);
        setSphereState('answering');

        setMessages((prev) => [
          ...prev,
          {
            id: createId(),
            role: 'assistant',
            content: res.answer,
            sources: res.sources,
            status: res.sources.length === 0 ? 'no-evidence' : 'ok',
            createdAt: Date.now(),
          },
        ]);
        rotateSuggestedQuestions(rawQuestion);
        setIdleSoon();
      } catch (err) {
        window.clearTimeout(thinkingTimer);
        setLoadingPhase(null);
        setSphereState('error');

        let msgText = 'Unable to complete your request. Please try again.';
        let status: ChatMessageItem['status'] = 'server-error';

        if (err instanceof ApiRequestError) {
          msgText = err.message;
          status =
            err.kind === 'quota'
              ? 'quota-error'
              : err.kind === 'network'
                ? 'network-error'
                : 'server-error';
        }

        setMessages((prev) => [
          ...prev,
          {
            id: createId(),
            role: 'assistant',
            content: msgText,
            status,
            retryQuestion: currentFile ? undefined : rawQuestion,
            createdAt: Date.now(),
          },
        ]);
      }
    },
    [rotateSuggestedQuestions, setIdleSoon],
  );

  const handleSubmit = useCallback(() => {
    void submitQuestion();
  }, [submitQuestion]);

  const handleRetry = useCallback(
    (q: string) => {
      void submitQuestion(q);
    },
    [submitQuestion],
  );

  const handleDriveAnalysisReady = useCallback(
    (fileName: string, question: string, payload: DocumentAnalysisPayload) => {
      setMessages((prev) => [
        ...prev,
        {
          id: createId(),
          role: 'user',
          content: question,
          attachedFileName: fileName,
          createdAt: Date.now(),
        },
        {
          id: createId(),
          role: 'assistant',
          content: payload.answer || payload.summary,
          documentAnalysis: payload,
          status: 'ok',
          createdAt: Date.now(),
        },
      ]);
      setSphereState('answering');
      rotateSuggestedQuestions();
      setIdleSoon();
    },
    [rotateSuggestedQuestions, setIdleSoon],
  );

  const handleNewChat = useCallback(() => {
    if (answeringTimerRef.current) {
      window.clearTimeout(answeringTimerRef.current);
    }
    setMessages([]);
    setInputValue('');
    setAttachedFile(null);
    setLoadingPhase(null);
    setSphereState('idle');
    rotateSuggestedQuestions();
  }, [rotateSuggestedQuestions]);

  const openTopics = useCallback(() => setTopicsOpen(true), []);
  const closeTopics = useCallback(() => setTopicsOpen(false), []);
  const openDrive = useCallback(() => setDriveOpen(true), []);
  const closeDrive = useCallback(() => setDriveOpen(false), []);

  const inConversation = messages.length > 0;

  return (
    <div className="h-screen w-full bg-[#060A08] text-[#F3FFF6] flex overflow-hidden relative">
      {/* Ambient radial lime-mint lighting behind main workspace */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[680px] h-[420px] rounded-full bg-[#A3FF12]/[0.07] blur-3xl" />
        <div className="absolute bottom-[-160px] right-[-100px] w-[520px] h-[420px] rounded-full bg-[#5BFF9E]/[0.06] blur-3xl" />
      </div>

      {/* Slim left navigation rail (Dribbble-inspired) */}
      <aside
        aria-label="Workspace tools"
        className="hidden md:flex w-16 shrink-0 flex-col items-center justify-between py-5 border-r border-[#A3FF12]/12 bg-[#080E0B]/95 relative z-10"
      >
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={handleNewChat}
            title="New Conversation"
            aria-label="New Conversation"
            className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#A3FF12]/25 to-[#5BFF9E]/20 border border-[#A3FF12]/30 flex items-center justify-center text-[#A3FF12] hover:border-[#A3FF12]/65 transition-colors shadow-[0_0_16px_rgba(163,255,18,0.14)]"
          >
            <Sparkles className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={openTopics}
            title="Reference Book Index"
            aria-label="Open Reference Book Index"
            className="w-10 h-10 rounded-xl bg-[#0C1410] hover:bg-[#132018] border border-white/[0.08] hover:border-[#A3FF12]/35 flex items-center justify-center text-[#95AD9C] hover:text-[#F3FFF6] transition-colors"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => quickFileRef.current?.click()}
            title="Analyze Document"
            aria-label="Analyze Uploaded Document"
            className="w-10 h-10 rounded-xl bg-[#0C1410] hover:bg-[#132018] border border-white/[0.08] hover:border-[#A3FF12]/35 flex items-center justify-center text-[#95AD9C] hover:text-[#F3FFF6] transition-colors"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={openDrive}
            title="Google Drive"
            aria-label="Browse Google Drive"
            className="w-10 h-10 rounded-xl bg-[#0C1410] hover:bg-[#132018] border border-white/[0.08] hover:border-[#5BFF9E]/40 flex items-center justify-center text-[#95AD9C] hover:text-[#F3FFF6] transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          title="Reset Chat"
          aria-label="Reset Chat"
          className="w-10 h-10 rounded-xl bg-[#0C1410] hover:bg-[#132018] border border-white/[0.08] hover:border-[#A3FF12]/35 flex items-center justify-center text-[#95AD9C] hover:text-[#F3FFF6] transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
      </aside>

      <input
        ref={quickFileRef}
        type="file"
        accept=".pdf,.docx,.xlsx,.pptx"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          if (picked) {
            setAttachedFile(picked);
            focusComposer();
          }
          e.target.value = '';
        }}
      />

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Single-line header bar */}
        <header className="h-16 px-3 sm:px-6 border-b border-[#A3FF12]/12 bg-[#060A08]/95 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {inConversation && (
              <div className="hidden sm:block shrink-0">
                <Suspense fallback={<KnowledgeSphereFallback state={sphereState} compact />}>
                  <LazyKnowledgeSphere state={sphereState} compact />
                </Suspense>
              </div>
            )}
            <div className="flex items-baseline gap-3 min-w-0">
              <span className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-glow-lime truncate">
                <span className="sm:hidden">NidusLab</span>
                <span className="hidden sm:inline">NidusLab Intelligence</span>
              </span>
              <span className="hidden lg:inline text-xs text-[#95AD9C] whitespace-nowrap">
                Knowledge, understood.
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={openTopics}
              aria-label="Reference Book"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#D7EADF] hover:text-[#F3FFF6] hover:bg-[#A3FF12]/[0.08] border border-[#A3FF12]/15 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#A3FF12]" aria-hidden="true" />
              <span className="hidden sm:inline">Reference Book</span>
            </button>

            <button
              type="button"
              onClick={openDrive}
              aria-label="Google Drive"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#D7EADF] hover:text-[#F3FFF6] hover:bg-[#5BFF9E]/[0.08] border border-[#A3FF12]/15 transition-colors whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#5BFF9E]" aria-hidden="true" />
              <span className="hidden sm:inline">Google Drive</span>
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-[#A3FF12] hover:bg-[#BEFF54] text-[#060A08] shadow-[0_0_18px_rgba(163,255,18,0.28)] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.25]" aria-hidden="true" />
              <span>New Chat</span>
            </button>
          </nav>
        </header>

        <main className="flex-1 flex flex-col min-h-0 overflow-y-auto">
          {!inConversation ? (
            <WelcomeScreen
              sphereState={sphereState}
              inputValue={inputValue}
              onInputChange={handleInputChange}
              onSubmit={handleSubmit}
              suggestedQuestions={suggestedQuestions}
              onSelectSuggestion={handlePopulateQuestion}
              attachedFile={attachedFile}
              onAttachFile={setAttachedFile}
              onOpenDrive={openDrive}
              disabled={loadingPhase !== null}
            />
          ) : (
            <ChatWindow
              messages={messages}
              loadingPhase={loadingPhase}
              inputValue={inputValue}
              onInputChange={handleInputChange}
              onSubmit={handleSubmit}
              onRetry={handleRetry}
              suggestedQuestions={suggestedQuestions}
              onSelectSuggestion={handlePopulateQuestion}
              onShuffleSuggestions={handleShuffleSuggestions}
              attachedFile={attachedFile}
              onAttachFile={setAttachedFile}
              onOpenDrive={openDrive}
            />
          )}
        </main>
      </div>

      <BookTopicsDrawer
        open={topicsOpen}
        onClose={closeTopics}
        onSelectTopicQuestion={handlePopulateQuestion}
      />

      <DriveModal
        open={driveOpen}
        onClose={closeDrive}
        onAnalysisReady={handleDriveAnalysisReady}
      />
    </div>
  );
}
