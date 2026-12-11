import { memo, useRef, type ChangeEvent, type KeyboardEvent } from 'react';
import { ArrowUp, FileText, FolderOpen, Paperclip, X } from 'lucide-react';

interface MessageComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  attachedFile: File | null;
  onAttachFile: (file: File | null) => void;
  onOpenDrive: () => void;
  compact?: boolean;
}

const ACCEPTED_TYPES = '.pdf,.docx,.xlsx,.pptx';

export const MessageComposer = memo(function MessageComposer({
  value,
  onChange,
  onSubmit,
  disabled = false,
  attachedFile,
  onAttachFile,
  onOpenDrive,
  compact = false,
}: MessageComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canSend = !disabled && (value.trim().length > 0 || attachedFile !== null);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) onSubmit();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    if (picked) {
      onAttachFile(picked);
    }
    e.target.value = '';
  };

  return (
    <div
      className={`w-full rounded-2xl bg-[#0C1410]/95 border border-[#A3FF12]/15 shadow-[0_16px_48px_rgba(0,0,0,0.5),0_0_32px_rgba(163,255,18,0.06)] transition-colors focus-within:border-[#A3FF12]/55 ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      {attachedFile && (
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#A3FF12]/[0.06] border border-[#A3FF12]/20 px-3 py-2 text-xs text-[#F3FFF6]">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-[#A3FF12] shrink-0" aria-hidden="true" />
            <span className="truncate font-medium text-glow-soft">{attachedFile.name}</span>
            <span className="text-[#95AD9C] shrink-0 font-mono">
              ({Math.max(1, Math.round(attachedFile.size / 1024))} KB)
            </span>
          </div>
          <button
            type="button"
            onClick={() => onAttachFile(null)}
            aria-label={`Remove attached file ${attachedFile.name}`}
            className="p-1 rounded-lg text-[#95AD9C] hover:text-[#F3FFF6] hover:bg-white/10 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <label htmlFor="chat-composer-input" className="sr-only">
        Ask anything about Machine Learning Essentials
      </label>
      <textarea
        id="chat-composer-input"
        rows={compact ? 2 : 3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={
          attachedFile
            ? `Ask a question about ${attachedFile.name} (or press Send to summarize)...`
            : 'Ask anything about Machine Learning Essentials...'
        }
        className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#F3FFF6] placeholder:text-[#95AD9C]/75 focus:outline-none disabled:opacity-60"
      />

      <div className="mt-2 flex items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES}
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload document file"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled}
            aria-label="Upload PDF, Word, Excel, or PowerPoint file"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#95AD9C] hover:text-[#F3FFF6] hover:bg-[#A3FF12]/[0.08] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#A3FF12]"
          >
            <Paperclip className="w-3.5 h-3.5 text-[#A3FF12]" aria-hidden="true" />
            <span>Analyze File</span>
          </button>

          <button
            type="button"
            onClick={onOpenDrive}
            disabled={disabled}
            aria-label="Browse Google Drive files"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#95AD9C] hover:text-[#F3FFF6] hover:bg-[#5BFF9E]/[0.08] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#A3FF12]"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#5BFF9E]" aria-hidden="true" />
            <span>Google Drive</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs text-[#95AD9C]">
            Enter to send · Shift+Enter for new line
          </span>
          <button
            type="button"
            onClick={onSubmit}
            disabled={!canSend}
            aria-label="Send message"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#A3FF12] text-[#060A08] hover:bg-[#BEFF54] shadow-[0_0_18px_rgba(163,255,18,0.35)] disabled:shadow-none disabled:bg-white/10 disabled:text-[#95AD9C]/60 transition-all shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A3FF12]"
          >
            <ArrowUp className="w-4 h-4 stroke-[2.25]" />
          </button>
        </div>
      </div>
    </div>
  );
});
