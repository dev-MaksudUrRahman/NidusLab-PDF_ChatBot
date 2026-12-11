import { memo, useEffect, useRef } from 'react';
import type { ChatMessageItem } from '../types/chat';
import { ChatMessage } from './ChatMessage';
import { LoadingState } from './LoadingState';
import { MessageComposer } from './MessageComposer';
import { SuggestedQuestions } from './SuggestedQuestions';

interface ChatWindowProps {
  messages: ChatMessageItem[];
  loadingPhase: 'searching' | 'thinking' | null;
  inputValue: string;
  onInputChange: (v: string) => void;
  onSubmit: () => void;
  onRetry: (question: string) => void;
  suggestedQuestions: readonly string[];
  onSelectSuggestion: (question: string) => void;
  onShuffleSuggestions: () => void;
  attachedFile: File | null;
  onAttachFile: (file: File | null) => void;
  onOpenDrive: () => void;
}

export const ChatWindow = memo(function ChatWindow({
  messages,
  loadingPhase,
  inputValue,
  onInputChange,
  onSubmit,
  onRetry,
  suggestedQuestions,
  onSelectSuggestion,
  onShuffleSuggestions,
  attachedFile,
  onAttachFile,
  onOpenDrive,
}: ChatWindowProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loadingPhase]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-6 pb-8">
        <div className="max-w-3xl mx-auto space-y-5">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} onRetry={onRetry} />
          ))}
          {loadingPhase && <LoadingState phase={loadingPhase} />}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="border-t border-[#A3FF12]/10 bg-[#060A08] px-4 sm:px-6 py-3.5">
        <div className="max-w-3xl mx-auto w-full min-w-0">
          <SuggestedQuestions
            questions={suggestedQuestions}
            onSelect={onSelectSuggestion}
            onShuffle={onShuffleSuggestions}
            variant="dock"
            disabled={loadingPhase !== null}
          />
          <MessageComposer
            value={inputValue}
            onChange={onInputChange}
            onSubmit={onSubmit}
            disabled={loadingPhase !== null}
            attachedFile={attachedFile}
            onAttachFile={onAttachFile}
            onOpenDrive={onOpenDrive}
            compact
          />
        </div>
      </div>
    </div>
  );
});
