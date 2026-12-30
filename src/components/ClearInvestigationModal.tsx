import React from 'react';
import { AlertTriangle, Archive, CheckCircle2, Loader2, ShieldCheck, X } from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';

interface ClearInvestigationModalProps {
  open: boolean;
  activeCase: InvestigationCase;
  isArchiving: boolean;
  archiveError: string | null;
  onCancel: () => void;
  onConfirmClearAndArchive: () => Promise<void>;
}

export const ClearInvestigationModal: React.FC<ClearInvestigationModalProps> = ({
  open,
  activeCase,
  isArchiving,
  archiveError,
  onCancel,
  onConfirmClearAndArchive,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clear-active-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-[#2962FF] dark:text-[#60A5FA] shrink-0">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="clear-active-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Clear Active Investigation
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Clear the workspace, not the work.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isArchiving}
            onClick={onCancel}
            aria-label="Cancel"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-2 text-xs text-slate-700 dark:text-slate-300">
          <p className="font-semibold text-slate-900 dark:text-white">
            Your investigation will be archived, not deleted.
          </p>
          <p className="leading-relaxed">
            Before clearing the active workspace, SCAVENGER will save the complete dossier{' '}
            <strong className="text-slate-900 dark:text-white">
              &ldquo;{activeCase.title}&rdquo;
            </strong>{' '}
            to persistent archive storage, create a versioned backup snapshot, and verify the
            read-back SHA-256 checksum. Only after save verification succeeds will the active
            workspace and AI working context reset to a clean starting point.
          </p>
          <div className="pt-1.5 border-t border-slate-200 dark:border-[#2A2E39] font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
            <span>{activeCase.docs.length} source(s)</span>
            <span>·</span>
            <span>{activeCase.edges.length} claim(s)</span>
            <span>·</span>
            <span>{activeCase.events.length} timeline event(s)</span>
            <span>·</span>
            <span>{activeCase.squeeze.length} Squeeze trace(s)</span>
            <span>·</span>
            <span>{(activeCase.hypotheses || []).length} hypothesis/hypotheses</span>
          </div>
        </div>

        <div className="flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            If persistent storage verification fails for any reason, the active investigation will
            not be cleared and zero data will be lost.
          </span>
        </div>

        {archiveError && (
          <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 flex items-start gap-2 text-xs text-red-800 dark:text-red-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Archive Verification Failed — Workspace Retained</div>
              <div className="mt-0.5">{archiveError}</div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
          <button
            type="button"
            disabled={isArchiving}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#2A2E39] disabled:opacity-50 whitespace-nowrap"
          >
            Keep Active
          </button>
          <button
            type="button"
            disabled={isArchiving}
            onClick={onConfirmClearAndArchive}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            {isArchiving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {isArchiving ? 'Saving & Verifying...' : 'Archive & Clear Workspace'}
          </button>
        </div>
      </div>
    </div>
  );
};
