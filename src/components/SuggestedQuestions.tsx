import { memo } from 'react';
import { ArrowUpRight, Shuffle } from 'lucide-react';

interface SuggestedQuestionsProps {
  questions: readonly string[];
  onSelect: (question: string) => void;
  onShuffle?: () => void;
  variant?: 'grid' | 'dock';
  disabled?: boolean;
}

export const SuggestedQuestions = memo(function SuggestedQuestions({
  questions,
  onSelect,
  onShuffle,
  variant = 'grid',
  disabled = false,
}: SuggestedQuestionsProps) {
  if (variant === 'dock') {
    return (
      <div
        data-testid="suggested-questions-dock"
        className="mb-2.5 flex items-start sm:items-center gap-2 min-w-0 w-full"
      >
        <div className="flex-1 min-w-0 flex sm:grid sm:grid-cols-2 items-center gap-1.5 overflow-x-auto sm:overflow-visible pb-0.5 sm:pb-0">
          {questions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={disabled}
              title={q}
              onClick={() => onSelect(q)}
              className="group inline-flex items-center justify-between gap-1.5 rounded-lg bg-[#0C1410] hover:bg-[#132018] border border-[#A3FF12]/18 hover:border-[#A3FF12]/50 px-2.5 py-1.5 text-xs text-[#D7EADF] hover:text-[#F3FFF6] max-w-[250px] sm:max-w-none sm:w-full shrink-0 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#A3FF12]"
            >
              <span className="truncate text-left">{q}</span>
              <ArrowUpRight
                className="w-3 h-3 text-[#95AD9C] group-hover:text-[#A3FF12] shrink-0 transition-colors"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>

        {onShuffle && (
          <button
            type="button"
            disabled={disabled}
            onClick={onShuffle}
            title="Shuffle suggested questions"
            aria-label="Shuffle suggested questions"
            className="inline-flex items-center justify-center w-8 h-8 sm:h-[62px] rounded-lg bg-[#0C1410] hover:bg-[#132018] border border-[#A3FF12]/18 hover:border-[#A3FF12]/50 text-[#95AD9C] hover:text-[#A3FF12] shrink-0 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#A3FF12]"
          >
            <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="suggested-questions-grid"
      className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
    >
      {questions.map((q) => (
        <button
          key={q}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(q)}
          className="group text-left rounded-xl bg-[#0C1410]/90 hover:bg-[#132018] border border-[#A3FF12]/15 hover:border-[#A3FF12]/50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-[13px] text-[#D7EADF] hover:text-[#F3FFF6] transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#A3FF12]"
        >
          <span className="leading-snug">{q}</span>
          <ArrowUpRight
            className="w-3.5 h-3.5 text-[#95AD9C] group-hover:text-[#A3FF12] shrink-0 transition-colors"
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
});
