import { Component, lazy, memo, Suspense, type ReactNode } from 'react';
import { motion } from 'motion/react';
import type { SphereState } from '../types/chat';
import { KnowledgeSphereFallback } from './KnowledgeSphereFallback';
import { MessageComposer } from './MessageComposer';
import { SuggestedQuestions } from './SuggestedQuestions';

const LazyKnowledgeSphere = lazy(() => import('./KnowledgeSphere'));

class SphereErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface WelcomeScreenProps {
  sphereState: SphereState;
  inputValue: string;
  onInputChange: (v: string) => void;
  onSubmit: () => void;
  suggestedQuestions: readonly string[];
  onSelectSuggestion: (question: string) => void;
  attachedFile: File | null;
  onAttachFile: (file: File | null) => void;
  onOpenDrive: () => void;
  disabled?: boolean;
}

export const WelcomeScreen = memo(function WelcomeScreen({
  sphereState,
  inputValue,
  onInputChange,
  onSubmit,
  suggestedQuestions,
  onSelectSuggestion,
  attachedFile,
  onAttachFile,
  onOpenDrive,
  disabled = false,
}: WelcomeScreenProps) {
  const statusLabel =
    sphereState === 'searching'
      ? 'Searching Machine Learning Essentials...'
      : sphereState === 'thinking'
        ? 'Synthesizing grounded answer...'
        : sphereState === 'listening'
          ? 'Ready for your question'
          : '48-page reference textbook indexed locally';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-8 max-w-3xl mx-auto w-full"
    >
      <div className="mb-3 flex flex-col items-center">
        <SphereErrorBoundary fallback={<KnowledgeSphereFallback state={sphereState} />}>
          <Suspense fallback={<KnowledgeSphereFallback state={sphereState} />}>
            <LazyKnowledgeSphere state={sphereState} />
          </Suspense>
        </SphereErrorBoundary>
        <p className="mt-2 text-xs text-[#B8FF42] text-glow-soft font-mono tracking-wide">
          {statusLabel}
        </p>
      </div>

      <div className="text-center max-w-2xl mb-7">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-glow-hero leading-tight">
          Every table, figure, and formula,{' '}
          <span className="text-glow-lime">UNDERSTOOD.</span>
        </h1>
        <p className="mt-3 text-[15px] sm:text-base text-[#95AD9C] leading-relaxed">
          Ask questions, explore figures, compare algorithms and solve calculations using the reference book.
        </p>
      </div>

      <div className="w-full max-w-2xl">
        <MessageComposer
          value={inputValue}
          onChange={onInputChange}
          onSubmit={onSubmit}
          disabled={disabled}
          attachedFile={attachedFile}
          onAttachFile={onAttachFile}
          onOpenDrive={onOpenDrive}
        />

        <SuggestedQuestions
          questions={suggestedQuestions}
          onSelect={onSelectSuggestion}
          variant="grid"
          disabled={disabled}
        />
      </div>
    </motion.div>
  );
});
