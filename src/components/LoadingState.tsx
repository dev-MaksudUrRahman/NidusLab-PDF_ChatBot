interface LoadingStateProps {
  phase: 'searching' | 'thinking';
}

export function LoadingState({ phase }: LoadingStateProps) {
  const label =
    phase === 'searching'
      ? 'Searching Machine Learning Essentials...'
      : 'Synthesizing grounded answer...';

  return (
    <div className="flex justify-start" role="status" aria-live="polite">
      <div className="rounded-2xl rounded-bl-sm bg-[#0C1410]/90 border border-[#A3FF12]/15 px-5 py-3.5 flex items-center gap-3 text-sm text-[#B8FF42] text-glow-soft">
        <span
          className="w-4 h-4 rounded-full border-2 border-[#A3FF12]/30 border-t-[#A3FF12] animate-spin"
          aria-hidden="true"
        />
        <span>{label}</span>
      </div>
    </div>
  );
}
