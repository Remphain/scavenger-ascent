import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, FilePlus2, X } from 'lucide-react';
import { isSafeHttpUrl } from '../lib/scav.ts';
import type { DetailSheetItem, GlowState } from '../lib/spine.ts';

interface DetailSheetProps {
  item: DetailSheetItem | null;
  onClose: () => void;
  onSaveFlagToEvidence?: (payload: {
    statement: string;
    grade: DetailSheetItem['grade'];
    reason: string;
  }) => void;
}

const GLOW_LABELS: Record<GlowState, string> = {
  here: 'Here',
  done: 'Done / confirmed',
  check: 'Needs check',
  blocked: 'Blocked',
  unreached: 'Not reached',
  flash: 'Updated',
};

const GLOW_CLASSES: Record<GlowState, string> = {
  here: 'text-cyan-700 dark:text-cyan-300 border-cyan-400/60 bg-cyan-50/70 dark:bg-cyan-950/30',
  done: 'text-emerald-700 dark:text-emerald-300 border-emerald-400/60 bg-emerald-50/70 dark:bg-emerald-950/30',
  check: 'text-amber-800 dark:text-amber-300 border-amber-400/60 bg-amber-50/70 dark:bg-amber-950/30',
  blocked: 'text-rose-700 dark:text-rose-300 border-rose-400/60 bg-rose-50/70 dark:bg-rose-950/30',
  unreached: 'text-slate-500 dark:text-slate-400 border-dashed border-slate-300 dark:border-slate-700 bg-transparent',
  flash: 'text-slate-900 dark:text-white border-slate-400 bg-slate-100 dark:bg-slate-800',
};

export const DetailSheet: React.FC<DetailSheetProps> = ({
  item,
  onClose,
  onSaveFlagToEvidence,
}) => {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div
        className="fixed inset-0 bg-[#02060e]/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full sm:max-w-md max-h-[85dvh] sm:h-full sm:max-h-full overflow-y-auto bg-white dark:bg-[#0b1628] text-slate-900 dark:text-[#e2eefb] border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-cyan-400/25 rounded-t-[18px] sm:rounded-none p-4 sm:p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-cyan-400/20">
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] text-slate-500 dark:text-[#7f95b2] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {item.badges.map((b, idx) => (
                <React.Fragment key={`${b}-${idx}`}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>{b}</span>
                </React.Fragment>
              ))}
            </div>
            <h2 className="text-base font-semibold leading-snug text-slate-900 dark:text-[#e2eefb] break-words">
              {item.title}
            </h2>
            <div className="text-[11px] text-slate-500 dark:text-[#7f95b2] font-mono-tabular">
              {item.place || 'not-checked'} · {item.date || 'not-checked'} · {item.step}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail sheet"
            className="min-w-[40px] min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-cyan-400/25 flex items-center justify-center text-slate-600 dark:text-[#7f95b2] hover:bg-slate-100 dark:hover:bg-cyan-400/10 shrink-0 text-xs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {item.isDemoData && (
          <div className="p-3 rounded-lg border border-amber-400/45 bg-amber-50 dark:bg-amber-500/10 text-xs text-amber-900 dark:text-[#f6c26b] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Demo data — illustrative, not a real investigation.</span>
          </div>
        )}

        <div className="py-2.5 border-b border-slate-200 dark:border-cyan-400/15 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:text-[#22d3ee]">
            Flag grade (never a verdict)
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-[#e2eefb]">
            {item.grade}
          </div>
          <p className="text-xs text-slate-600 dark:text-[#7f95b2] leading-relaxed">
            {item.gradeReason}
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Origins &amp; independence
            </span>
            <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
              {item.rootCount} origin root{item.rootCount === 1 ? '' : 's'}
              {item.singleSource ? ' · single-source flag' : ''}
            </span>
          </div>
          {item.origins.length === 0 && !isSafeHttpUrl(item.rawRef) ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Origin not-checked. No verified source links attached yet.
            </p>
          ) : (
            <div className="space-y-2">
              {isSafeHttpUrl(item.rawRef) && (
                <a
                  href={item.rawRef}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-50/70 dark:bg-cyan-950/30 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open source document
                </a>
              )}
              {item.origins.length > 0 && (
                <ul className="space-y-1.5 text-xs">
                  {item.origins.map((o, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-[#2A2E39]/60 last:border-0"
                    >
                      {isSafeHttpUrl(o.url) ? (
                        <a
                          href={o.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 dark:text-cyan-300 hover:underline inline-flex items-center gap-1 truncate min-w-0"
                        >
                          <span className="truncate">{o.label}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-slate-700 dark:text-slate-200 truncate">
                          {o.label} <span className="text-[10px] text-slate-400">(no link)</span>
                        </span>
                      )}
                      <span className="shrink-0 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        {o.verified ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            verified
                          </>
                        ) : (
                          'not-checked'
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Timing</div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {item.timingNote}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Interests &amp; possible driver (context, never proof)
          </div>
          {item.possibleDriver ? (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-1.5 text-xs">
              <div className="font-semibold text-slate-900 dark:text-white">
                {item.possibleDriver.label} ({item.possibleDriver.side})
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Confirm evidence: </span>
                <span className="text-slate-700 dark:text-slate-200">{item.possibleDriver.confirmEvidence}</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Rule-out evidence: </span>
                <span className="text-slate-700 dark:text-slate-200">{item.possibleDriver.ruleOutEvidence}</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Plain innocent explanation: </span>
                <span className="text-slate-700 dark:text-slate-200">{item.possibleDriver.innocentExplanation}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No driver marked possible yet (confirm, rule-out, and innocent explanation are required first).
            </p>
          )}
        </div>

        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Strongest competing story
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {item.competingStory}
          </p>
        </div>

        {item.chainStatus && item.chainStatus.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Mini Evidence Line chain
            </div>
            <div className="flex flex-wrap gap-1.5">
              {item.chainStatus.map((step) => (
                <span
                  key={step.label}
                  title={step.reason}
                  className={`px-2 py-1 text-[11px] rounded border ${GLOW_CLASSES[step.state]}`}
                >
                  {step.label} · {GLOW_LABELS[step.state]}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
          {onSaveFlagToEvidence && (
            <button
              type="button"
              onClick={() => {
                onSaveFlagToEvidence(
                  item.savePayload || {
                    statement: item.title,
                    grade: item.grade,
                    reason: item.gradeReason,
                  }
                );
                onClose();
              }}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-[#2962FF] text-white text-xs font-semibold hover:bg-[#1E53E5] inline-flex items-center justify-center gap-1.5"
            >
              <FilePlus2 className="w-4 h-4" />
              Save flag to Evidence
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A2E39] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
