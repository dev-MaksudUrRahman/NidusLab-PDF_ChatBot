import { memo, type ReactNode } from 'react';
import { AlertCircle, FileText, RotateCcw } from 'lucide-react';
import type { ChatMessageItem } from '../types/chat';
import { SourceCitationList } from './SourceCitation';

interface ChatMessageProps {
  message: ChatMessageItem;
  onRetry?: (question: string) => void;
}

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#F4F7FB]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#A3FF12]/[0.1] text-[#B8FF42] text-glow-soft font-mono text-[13px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function SafeFormattedText({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keyPrefix: number) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyPrefix}`} className="my-2 space-y-1.5 pl-5 list-disc text-[#E5F7EA]">
        {bulletBuffer.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {renderInlineFormatting(item)}
          </li>
        ))}
      </ul>,
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushBullets(idx);
      return;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      bulletBuffer.push(line.slice(2));
      return;
    }

    flushBullets(idx);

    if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={idx} className="mt-3 mb-1 text-sm font-semibold text-glow-lime font-display">
          {line.slice(4)}
        </h4>,
      );
      return;
    }

    if (/^(Formula|Substitution|Computed answer|Predicted price|Result):/i.test(line)) {
      const colonIdx = line.indexOf(':');
      const label = line.slice(0, colonIdx + 1);
      const rest = line.slice(colonIdx + 1).trim();
      blocks.push(
        <div
          key={idx}
          className="my-1.5 rounded-lg bg-[#060A08]/85 border border-[#A3FF12]/20 px-3 py-2 font-mono text-[13px] text-[#E5F7EA]"
        >
          <span className="text-glow-lime font-semibold mr-1.5">{label}</span>
          <span>{rest}</span>
        </div>,
      );
      return;
    }

    blocks.push(
      <p key={idx} className="leading-relaxed text-[15px] text-[#E5F7EA] mb-2 last:mb-0">
        {renderInlineFormatting(line)}
      </p>,
    );
  });

  flushBullets(lines.length);
  return <>{blocks}</>;
}

export const ChatMessage = memo(function ChatMessage({ message, onRetry }: ChatMessageProps) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#132018] border border-[#A3FF12]/20 px-4 py-3 text-[15px] leading-relaxed text-[#F3FFF6] shadow-[0_0_24px_rgba(163,255,18,0.06)]">
          {message.attachedFileName && (
            <div className="mb-1.5 flex items-center gap-1.5 text-xs text-[#B8FF42] text-glow-soft">
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{message.attachedFileName}</span>
            </div>
          )}
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  const isError =
    message.status === 'quota-error' ||
    message.status === 'network-error' ||
    message.status === 'server-error';

  return (
    <div className="flex justify-start">
      <div
        className={`w-full rounded-2xl rounded-bl-sm px-5 py-4 border ${
          isError
            ? 'bg-[#0C1410] border-amber-400/35'
            : 'bg-[#0C1410]/90 border-[#A3FF12]/14'
        }`}
      >
        {isError && (
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {message.status === 'quota-error'
                ? 'Service Quota Notice'
                : 'Connection Notice'}
            </span>
          </div>
        )}

        {message.documentAnalysis ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F3FFF6]">
                <FileText className="w-4 h-4 text-[#A3FF12]" aria-hidden="true" />
                <span>{message.documentAnalysis.fileName}</span>
              </div>
              <span className="text-xs text-[#95AD9C]">Document Analysis</span>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-glow-lime mb-1">Summary</h4>
              <p className="text-[15px] leading-relaxed text-[#E5F7EA]">
                {message.documentAnalysis.summary}
              </p>
            </div>

            {message.documentAnalysis.answer &&
              message.documentAnalysis.answer !== message.documentAnalysis.summary && (
                <div>
                  <h4 className="text-xs font-semibold text-glow-lime mb-1">Answer</h4>
                  <SafeFormattedText content={message.documentAnalysis.answer} />
                </div>
              )}

            {message.documentAnalysis.keyPoints.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-glow-lime mb-1.5">Key Points</h4>
                <ul className="space-y-1.5 pl-5 list-disc text-sm text-[#D7EADF]">
                  {message.documentAnalysis.keyPoints.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}

            {message.documentAnalysis.structuredData.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-glow-lime mb-2">Extracted Data</h4>
                <div className="overflow-x-auto rounded-xl border border-[#A3FF12]/15">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#A3FF12]/[0.06] text-[#F3FFF6]">
                        <th className="px-3 py-2 font-semibold border-b border-[#A3FF12]/15">Field</th>
                        <th className="px-3 py-2 font-semibold border-b border-[#A3FF12]/15">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {message.documentAnalysis.structuredData.map((row, idx) => (
                        <tr key={idx} className="border-b border-white/[0.06] last:border-b-0">
                          <td className="px-3 py-2 font-medium text-[#F3FFF6]">{row.label}</td>
                          <td className="px-3 py-2 text-[#D7EADF] font-mono">{row.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <SafeFormattedText content={message.content} />
        )}

        {isError && message.retryQuestion && onRetry && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onRetry(message.retryQuestion!)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 px-3 py-1.5 text-xs font-medium text-[#F4F7FB] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {message.sources && message.sources.length > 0 && (
          <SourceCitationList sources={message.sources} />
        )}
      </div>
    </div>
  );
});
