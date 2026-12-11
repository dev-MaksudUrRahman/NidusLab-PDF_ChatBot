import type { SphereState } from '../types/chat';

interface KnowledgeSphereFallbackProps {
  state: SphereState;
  compact?: boolean;
}

const STATE_GLOW: Record<SphereState, string> = {
  idle: 'from-[#A3FF12]/30 via-[#5BFF9E]/25 to-[#0C1410]',
  listening: 'from-[#A3FF12]/45 via-[#5BFF9E]/30 to-[#0C1410]',
  searching: 'from-[#A3FF12]/55 via-[#4ADE80]/35 to-[#0C1410]',
  thinking: 'from-[#5BFF9E]/55 via-[#A3FF12]/40 to-[#0C1410]',
  answering: 'from-[#A3FF12]/50 via-[#86EFAC]/35 to-[#0C1410]',
  error: 'from-[#95AD9C]/35 via-[#475569]/25 to-[#0C1410]',
};

export function KnowledgeSphereFallback({ state, compact = false }: KnowledgeSphereFallbackProps) {
  const sizeClass = compact ? 'w-12 h-12' : 'w-44 h-44 sm:w-52 sm:h-52';
  const ringClass = compact ? 'inset-[-4px]' : 'inset-[-14px]';

  return (
    <div
      data-testid="knowledge-sphere-fallback"
      data-sphere-state={state}
      className={`relative flex items-center justify-center ${sizeClass} mx-auto select-none`}
      aria-hidden="true"
    >
      <div
        className={`absolute ${ringClass} rounded-full border border-[#A3FF12]/30 rotate-12 pointer-events-none`}
      />
      <div
        className={`absolute ${ringClass} rounded-full border border-[#5BFF9E]/25 -rotate-12 scale-105 pointer-events-none`}
      />
      <div
        className={`relative w-full h-full rounded-full bg-gradient-to-br ${STATE_GLOW[state]} border border-[#A3FF12]/20 shadow-[0_0_50px_rgba(163,255,18,0.22),inset_0_0_32px_rgba(91,255,158,0.28)] overflow-hidden`}
      >
        <div className="absolute top-[14%] left-[18%] w-[38%] h-[22%] rounded-full bg-white/25 blur-md -rotate-24" />
        <div className="absolute inset-[22%] rounded-full bg-gradient-to-tr from-[#A3FF12]/40 to-[#5BFF9E]/40 blur-sm" />
      </div>
    </div>
  );
}
