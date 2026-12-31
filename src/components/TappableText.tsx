import React from 'react';
import { HelpCircle, X, ChevronLeft, ChevronRight, BookOpen } from 'lucide-react';

export interface GlossaryItem {
  term: string;
  meaning: string;
  example?: string;
}

interface TappableTextProps {
  text: string;
  glossaryTerms: GlossaryItem[];
  onSelectTerm: (term: GlossaryItem) => void;
  className?: string;
}

/**
 * Escapes regex special characters
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Renders text where any occurrence of a glossary term is interactive and tappable.
 */
export const TappableText: React.FC<TappableTextProps> = ({
  text,
  glossaryTerms,
  onSelectTerm,
  className = '',
}) => {
  if (!glossaryTerms || glossaryTerms.length === 0 || !text) {
    return <span className={className}>{text}</span>;
  }

  // Sort by length descending to match compound terms before single words
  const sorted = [...glossaryTerms].sort((a, b) => b.term.length - a.term.length);

  // Build a regex matching any of the terms as whole or partial phrases
  const pattern = new RegExp(
    `(${sorted.map((item) => escapeRegex(item.term)).join('|')})`,
    'gi'
  );

  const parts = text.split(pattern);

  return (
    <span className={className}>
      {parts.map((part, index) => {
        const matched = sorted.find((g) => g.term.toLowerCase() === part.toLowerCase());
        if (matched) {
          return (
            <button
              key={index}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTerm(matched);
              }}
              className="inline text-emerald-800 dark:text-emerald-300 font-semibold underline decoration-dotted decoration-emerald-500 dark:decoration-emerald-400 underline-offset-4 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 px-0.5 rounded cursor-pointer transition-colors"
              title={`Tap to see meaning: ${matched.term}`}
            >
              {part}
            </button>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </span>
  );
};

interface GlossaryDetailModalProps {
  selectedTerm: GlossaryItem | null;
  allTerms: GlossaryItem[];
  onClose: () => void;
  onSelectTerm: (term: GlossaryItem) => void;
}

export const GlossaryDetailModal: React.FC<GlossaryDetailModalProps> = ({
  selectedTerm,
  allTerms,
  onClose,
  onSelectTerm,
}) => {
  if (!selectedTerm) return null;

  const currentIndex = allTerms.findIndex(
    (t) => t.term.toLowerCase() === selectedTerm.term.toLowerCase()
  );

  const handlePrev = () => {
    if (currentIndex > 0) {
      onSelectTerm(allTerms[currentIndex - 1]);
    }
  };

  const handleNext = () => {
    if (currentIndex >= 0 && currentIndex < allTerms.length - 1) {
      onSelectTerm(allTerms[currentIndex + 1]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-2xl p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Word Meaning
              </div>
              <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-50">
                {selectedTerm.term}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close word meaning"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2">
          <div className="text-xs font-semibold text-stone-500 dark:text-zinc-400">
            Plain-English Definition:
          </div>
          <p className="text-xs sm:text-sm text-stone-900 dark:text-zinc-100 leading-relaxed font-medium">
            {selectedTerm.meaning}
          </p>
        </div>

        {selectedTerm.example && (
          <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              Lesson Example:
            </div>
            <p className="text-xs text-stone-800 dark:text-zinc-200 leading-relaxed font-mono">
              {selectedTerm.example}
            </p>
          </div>
        )}

        {/* Navigation between words */}
        <div className="flex items-center justify-between pt-2 border-t border-stone-200 dark:border-zinc-800 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={handlePrev}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 disabled:opacity-40 hover:bg-stone-50 dark:hover:bg-zinc-800 text-stone-700 dark:text-zinc-300 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={currentIndex < 0 || currentIndex >= allTerms.length - 1}
              onClick={handleNext}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 disabled:opacity-40 hover:bg-stone-50 dark:hover:bg-zinc-800 text-stone-700 dark:text-zinc-300 inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

interface GlossaryPillStripProps {
  terms: GlossaryItem[];
  onSelectTerm: (term: GlossaryItem) => void;
}

export const GlossaryPillStrip: React.FC<GlossaryPillStripProps> = ({
  terms,
  onSelectTerm,
}) => {
  if (!terms || terms.length === 0) return null;

  return (
    <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-zinc-400">
        <HelpCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
        <span>Tap any word below (or in the text) to see its meaning:</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {terms.map((t, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectTerm(t)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-stone-800 dark:text-zinc-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
          >
            {t.term}
          </button>
        ))}
      </div>
    </div>
  );
};
