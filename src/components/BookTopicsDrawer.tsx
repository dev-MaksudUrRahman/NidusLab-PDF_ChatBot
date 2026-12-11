import { memo, useEffect, useState } from 'react';
import { BookOpen, FileSpreadsheet, Image as ImageIcon, X } from 'lucide-react';
import { fetchBookCatalog, type BookCatalog } from '../services/api';

interface BookTopicsDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectTopicQuestion: (question: string) => void;
}

type DrawerTab = 'sections' | 'tables' | 'figures';

export const BookTopicsDrawer = memo(function BookTopicsDrawer({ open, onClose, onSelectTopicQuestion }: BookTopicsDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('sections');
  const [catalog, setCatalog] = useState<BookCatalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || catalog) return;
    setLoading(true);
    setError(null);
    fetchBookCatalog()
      .then((data) => setCatalog(data))
      .catch(() => setError('Unable to load the reference book index.'))
      .finally(() => setLoading(false));
  }, [open, catalog]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topics-drawer-title"
    >
      <div className="w-full max-w-lg h-full bg-[#080E0B] border-l border-[#A3FF12]/15 flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <h2 id="topics-drawer-title" className="font-display text-lg font-semibold text-glow-hero">
              Machine Learning Essentials
            </h2>
            <p className="text-xs text-[#95AD9C] mt-0.5">
              48 physical PDF pages · 9 chapters + Appendix A · 15 tables · 18 figures
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reference book index"
            className="p-2 rounded-lg text-[#95AD9C] hover:text-[#F3FFF6] hover:bg-[#A3FF12]/[0.08] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 border-b border-white/[0.08] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('sections')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              tab === 'sections'
                ? 'bg-[#A3FF12]/15 text-glow-lime border border-[#A3FF12]/45'
                : 'text-[#95AD9C] hover:text-[#F3FFF6] border border-transparent'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sections ({catalog?.sections.length ?? '—'})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tables')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              tab === 'tables'
                ? 'bg-[#A3FF12]/15 text-glow-lime border border-[#A3FF12]/45'
                : 'text-[#95AD9C] hover:text-[#F3FFF6] border border-transparent'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tables ({catalog?.tables.length ?? 15})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('figures')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              tab === 'figures'
                ? 'bg-[#A3FF12]/15 text-glow-lime border border-[#A3FF12]/45'
                : 'text-[#95AD9C] hover:text-[#F3FFF6] border border-transparent'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Figures ({catalog?.figures.length ?? 18})</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
          {loading && <p className="text-sm text-[#95AD9C]">Loading book index...</p>}
          {error && <p className="text-sm text-amber-300">{error}</p>}

          {catalog && tab === 'sections' && (
            <div className="space-y-2">
              {catalog.sections.map((sec) => (
                <button
                  key={`${sec.section}-${sec.page}`}
                  type="button"
                  onClick={() => {
                    onSelectTopicQuestion(`Summarize the key ideas in ${sec.section}.`);
                    onClose();
                  }}
                  className="w-full text-left rounded-xl bg-[#0C1410] hover:bg-[#132018] border border-[#A3FF12]/12 hover:border-[#A3FF12]/45 px-4 py-3 flex items-center justify-between gap-3 transition-colors"
                >
                  <span className="text-sm font-medium text-[#F3FFF6]">{sec.section}</span>
                  <span className="text-xs font-mono text-[#95AD9C] shrink-0">p. {sec.page}</span>
                </button>
              ))}
            </div>
          )}

          {catalog && tab === 'tables' && (
            <div className="space-y-2">
              {catalog.tables.map((tbl) => (
                <button
                  key={tbl.label}
                  type="button"
                  onClick={() => {
                    onSelectTopicQuestion(`What does ${tbl.label} (${tbl.caption}) show?`);
                    onClose();
                  }}
                  className="w-full text-left rounded-xl bg-[#0C1410] hover:bg-[#132018] border border-[#A3FF12]/12 hover:border-[#A3FF12]/45 px-4 py-3 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-glow-lime">{tbl.label}</span>
                    <span className="text-xs font-mono text-[#95AD9C]">Page {tbl.page}</span>
                  </div>
                  <p className="text-sm text-[#F3FFF6] mt-1">{tbl.caption}</p>
                  <p className="text-xs text-[#95AD9C] mt-0.5">{tbl.section}</p>
                </button>
              ))}
            </div>
          )}

          {catalog && tab === 'figures' && (
            <div className="space-y-2">
              {catalog.figures.map((fig) => (
                <button
                  key={fig.label}
                  type="button"
                  onClick={() => {
                    onSelectTopicQuestion(`Explain ${fig.label}: ${fig.caption}`);
                    onClose();
                  }}
                  className="w-full text-left rounded-xl bg-[#0C1410] hover:bg-[#132018] border border-[#5BFF9E]/15 hover:border-[#5BFF9E]/50 px-4 py-3 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[#5BFF9E] text-glow-soft">{fig.label}</span>
                    <span className="text-xs font-mono text-[#95AD9C]">Page {fig.page}</span>
                  </div>
                  <p className="text-sm text-[#F3FFF6] mt-1">{fig.caption}</p>
                  <p className="text-xs text-[#95AD9C] mt-0.5">{fig.section}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
