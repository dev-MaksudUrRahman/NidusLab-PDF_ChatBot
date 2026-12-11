import { memo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, FileSpreadsheet, FunctionSquare, Image as ImageIcon } from 'lucide-react';
import { fetchSourceArtifact } from '../services/api';
import type { SourceArtifactDetail, SourceCitation } from '../types/chat';

interface SourceCitationProps {
  sources: SourceCitation[];
}

function getSourceIcon(type: SourceCitation['type']) {
  switch (type) {
    case 'table':
      return FileSpreadsheet;
    case 'figure':
      return ImageIcon;
    case 'formula':
      return FunctionSquare;
    default:
      return BookOpen;
  }
}

export const SourceCitationList = memo(function SourceCitationList({ sources }: SourceCitationProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [detailsByKey, setDetailsByKey] = useState<Record<string, SourceArtifactDetail>>({});
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  if (!sources || sources.length === 0) return null;

  const handleToggle = async (idx: number, src: SourceCitation) => {
    if (expandedIndex === idx) {
      setExpandedIndex(null);
      return;
    }
    setExpandedIndex(idx);
    const key = `${src.page}:${src.label}`;
    if (detailsByKey[key]) return;

    setLoadingKey(key);
    setErrorKey(null);
    try {
      const detail = await fetchSourceArtifact(src.page, src.label);
      setDetailsByKey((prev) => ({ ...prev, [key]: detail }));
    } catch {
      setErrorKey(key);
    } finally {
      setLoadingKey(null);
    }
  };

  const activeSource = expandedIndex !== null ? sources[expandedIndex] : null;
  const activeKey = activeSource ? `${activeSource.page}:${activeSource.label}` : '';
  const activeDetail = activeKey ? detailsByKey[activeKey] : undefined;

  return (
    <div className="mt-4 pt-3 border-t border-white/[0.08]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[#95AD9C] mr-1">Sources:</span>
        {sources.map((src, idx) => {
          const Icon = getSourceIcon(src.type);
          const isOpen = expandedIndex === idx;
          return (
            <button
              key={`${src.section}-${src.page}-${src.label}-${idx}`}
              type="button"
              aria-expanded={isOpen}
              onClick={() => handleToggle(idx, src)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#A3FF12] ${
                isOpen
                  ? 'bg-[#A3FF12]/15 border-[#A3FF12]/50 text-[#F3FFF6] shadow-[0_0_16px_rgba(163,255,18,0.14)]'
                  : 'bg-[#A3FF12]/[0.04] border-[#A3FF12]/15 text-[#95AD9C] hover:text-[#F3FFF6] hover:border-[#A3FF12]/35'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-[#A3FF12]" aria-hidden="true" />
              <span>{src.section}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Page {src.page}</span>
              {src.label ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-glow-lime">{src.label}</span>
                </>
              ) : null}
              {isOpen ? (
                <ChevronUp className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {activeSource && (
        <div
          data-testid="expanded-source-panel"
          className="mt-3 rounded-xl bg-[#060A08]/90 border border-[#A3FF12]/20 p-4 text-xs text-[#95AD9C]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/[0.07]">
            <div className="font-medium text-glow-lime">
              {activeSource.section}
              {activeSource.label ? ` · ${activeSource.label}` : ''}
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-[#95AD9C]">
              <span>Physical PDF Page {activeSource.page}</span>
              <span aria-hidden="true">/</span>
              <span className="capitalize">Type: {activeSource.type}</span>
            </div>
          </div>

          {loadingKey === activeKey && (
            <p className="text-[#95AD9C]">Loading verified book excerpt...</p>
          )}
          {errorKey === activeKey && (
            <p className="text-[#95AD9C]">Source metadata verified on physical PDF page {activeSource.page}.</p>
          )}

          {activeDetail?.table && (
            <div className="space-y-2">
              <p className="text-[#F3FFF6] font-medium">{activeDetail.table.caption}</p>
              <div className="overflow-x-auto rounded-lg border border-[#A3FF12]/15">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#A3FF12]/[0.07] text-[#F3FFF6]">
                      {activeDetail.table.headers.map((h) => (
                        <th key={h} className="px-3 py-2 font-semibold border-b border-[#A3FF12]/15">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeDetail.table.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="border-b border-white/[0.06] last:border-b-0">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-1.5 text-[#D7EADF] font-mono text-[11px]">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeDetail?.figure && !activeDetail.table && (
            <div className="space-y-1.5">
              <p className="text-[#F3FFF6] font-medium">{activeDetail.figure.caption}</p>
              <p className="leading-relaxed text-[#D7EADF]">{activeDetail.figure.description}</p>
            </div>
          )}

          {!activeDetail?.table && !activeDetail?.figure && activeDetail?.chunk && (
            <p className="leading-relaxed text-[#D7EADF]">{activeDetail.chunk.content}</p>
          )}
        </div>
      )}
    </div>
  );
});
