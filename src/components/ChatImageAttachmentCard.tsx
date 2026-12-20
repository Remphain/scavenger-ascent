import React, { useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  CheckCircle2,
  FilePlus2,
  ShieldAlert,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { ChatImageAttachment, ImageSourceContext, ReportVisualEntry } from '../types/media.ts';
import type { InvestigationCase } from '../types/investigation.ts';
import { updateMediaAssetApi } from '../lib/api.ts';
import { uid } from '../lib/scav.ts';

export interface StudioHandoffPayload {
  url: string;
  assetId?: string;
  title?: string;
  prompt?: string;
  sha256?: string;
  origin?: string;
}

interface ChatImageAttachmentCardProps {
  attachment: ChatImageAttachment;
  sourceContext: ImageSourceContext;
  activeCase?: InvestigationCase | null;
  onUpdateCase?: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onRefine?: (attachment: ChatImageAttachment) => void;
  onOpenInPhotoStudio?: (handoff: StudioHandoffPayload) => void;
  onAssetUpdated?: (assetId: string, patch: Partial<ChatImageAttachment>) => void;
  variant?: 'light' | 'dark';
}

export const ChatImageAttachmentCard: React.FC<ChatImageAttachmentCardProps> = ({
  attachment,
  sourceContext,
  activeCase,
  onUpdateCase,
  onRefine,
  onOpenInPhotoStudio,
  onAssetUpdated,
  variant = 'light',
}) => {
  const [savingFlag, setSavingFlag] = useState<'studio' | 'project' | 'report' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [localSavedStudio, setLocalSavedStudio] = useState(Boolean(attachment.savedToStudio));
  const [localSavedProject, setLocalSavedProject] = useState(Boolean(attachment.savedToProject));
  const [localInsertedReport, setLocalInsertedReport] = useState(
    Boolean(attachment.insertedIntoReport) ||
      Boolean(activeCase?.reportVisuals?.some((v) => v.assetId === attachment.assetId))
  );

  const isDark = variant === 'dark';

  const handlePersistFlag = async (flag: 'studio' | 'project' | 'report') => {
    setSavingFlag(flag);
    setActionError(null);
    try {
      const patch =
        flag === 'studio'
          ? {
              savedToStudio: true,
              caseId: activeCase?.id,
              caseTitle: activeCase?.title,
            }
          : flag === 'project'
            ? {
                savedToProject: true,
                caseId: activeCase?.id,
                caseTitle: activeCase?.title,
              }
            : {
                insertedIntoReport: true,
                savedToProject: true,
                caseId: activeCase?.id,
                caseTitle: activeCase?.title,
              };

      await updateMediaAssetApi(attachment.assetId, patch);

      if (flag === 'studio') {
        setLocalSavedStudio(true);
        onAssetUpdated?.(attachment.assetId, { savedToStudio: true });
      } else if (flag === 'project') {
        setLocalSavedProject(true);
        onAssetUpdated?.(attachment.assetId, { savedToProject: true });
      } else {
        setLocalInsertedReport(true);
        setLocalSavedProject(true);
        onAssetUpdated?.(attachment.assetId, {
          insertedIntoReport: true,
          savedToProject: true,
        });
        if (onUpdateCase) {
          onUpdateCase((c) => {
            const existing = Array.isArray(c.reportVisuals) ? c.reportVisuals : [];
            if (existing.some((v) => v.assetId === attachment.assetId)) {
              return c;
            }
            const nextEntry: ReportVisualEntry = {
              id: `vis_${uid()}`,
              assetId: attachment.assetId,
              title: attachment.title || 'Generated Visual',
              caption: attachment.prompt,
              url: attachment.url,
              kind: attachment.kind,
              origin: attachment.origin,
              providerLabel: `${attachment.providerLabel} (${attachment.model})`,
              sha256: attachment.sha256,
              syntheticWarning: attachment.syntheticWarning,
              insertedAt: new Date().toISOString(),
              sourceContext,
            };
            return {
              ...c,
              reportVisuals: [...existing, nextEntry],
              audit: [
                {
                  at: new Date().toISOString(),
                  s: `[Media Engine] Inserted synthetic visual "${nextEntry.title}" (${attachment.assetId}) into Report.`,
                },
                ...c.audit,
              ],
            };
          });
        }
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('scavenger-media-updated'));
      }
    } catch (err: any) {
      setActionError(err?.message || 'Could not update asset status.');
    } finally {
      setSavingFlag(null);
    }
  };

  return (
    <div
      className={`mt-2.5 rounded-lg border p-3 space-y-2.5 ${
        isDark
          ? 'border-slate-700 bg-slate-950/90 text-slate-200'
          : 'border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-stone-800 dark:text-zinc-200'
      }`}
    >
      {/* Synthetic Non-Evidence Warning Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          SYNTHETIC / NOT EVIDENCE
        </span>
        <span
          className={`font-mono-tabular text-[10px] ${
            isDark ? 'text-slate-400' : 'text-stone-500 dark:text-zinc-400'
          }`}
        >
          {attachment.origin === 'edited_derived' ? 'Refined Derivative' : 'Generated Visual'} ·{' '}
          {attachment.providerLabel} · {attachment.model} · SHA {attachment.sha256.slice(0, 10)}
        </span>
      </div>

      {/* Rendered Image Preview */}
      <div className="overflow-hidden rounded-md border border-stone-300 dark:border-zinc-800 bg-[#0B0E14] flex items-center justify-center">
        <img
          src={attachment.url}
          alt={attachment.title || attachment.prompt}
          className="max-h-96 w-full object-contain zoomable"
        />
      </div>

      {/* Caption + Synthetic Integrity Notice */}
      <div className="space-y-1 text-[11px]">
        <div className="font-semibold">{attachment.title}</div>
        <div className={isDark ? 'text-slate-400' : 'text-stone-500 dark:text-zinc-400'}>
          {attachment.syntheticWarning}
        </div>
      </div>

      {actionError && (
        <div className="rounded border border-red-400/50 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-600 dark:text-red-300">
          {actionError}
        </div>
      )}

      {/* Conversational & Studio Action Strip */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-stone-200 dark:border-zinc-800 text-[11px]">
        {onRefine && (
          <button
            type="button"
            onClick={() => onRefine(attachment)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-600/60 bg-blue-600/10 text-blue-700 dark:text-blue-300 font-medium hover:bg-blue-600/20"
          >
            <Wand2 className="w-3 h-3" />
            Refine / Edit
          </button>
        )}

        {onOpenInPhotoStudio && (
          <button
            type="button"
            onClick={() =>
              onOpenInPhotoStudio({
                url: attachment.url,
                assetId: attachment.assetId,
                title: attachment.title,
                prompt: attachment.prompt,
                sha256: attachment.sha256,
                origin: attachment.origin,
              })
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-medium ${
              isDark
                ? 'border-cyan-700/70 bg-cyan-950/60 text-cyan-200 hover:bg-cyan-900/70'
                : 'border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Camera className="w-3 h-3" />
            Open in Photo Studio
          </button>
        )}

        <button
          type="button"
          disabled={savingFlag !== null || localSavedStudio}
          onClick={() => void handlePersistFlag('studio')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-medium disabled:opacity-70 ${
            localSavedStudio
              ? 'border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
              : isDark
                ? 'border-slate-700 hover:bg-slate-800'
                : 'border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800'
          }`}
        >
          {localSavedStudio ? (
            <>
              <CheckCircle2 className="w-3 h-3" /> Saved in Studio
            </>
          ) : (
            <>
              <Sparkles className="w-3 h-3" /> {savingFlag === 'studio' ? 'Saving...' : 'Save to Studio'}
            </>
          )}
        </button>

        {activeCase && (
          <>
            <button
              type="button"
              disabled={savingFlag !== null || localSavedProject}
              onClick={() => void handlePersistFlag('project')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-medium disabled:opacity-70 ${
                localSavedProject
                  ? 'border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
                  : isDark
                    ? 'border-slate-700 hover:bg-slate-800'
                    : 'border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800'
              }`}
            >
              {localSavedProject ? (
                <>
                  <CheckCircle2 className="w-3 h-3" /> Saved to Project
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3 h-3" />{' '}
                  {savingFlag === 'project' ? 'Saving...' : 'Save to Project'}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={savingFlag !== null || localInsertedReport}
              onClick={() => void handlePersistFlag('report')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-medium disabled:opacity-70 ${
                localInsertedReport
                  ? 'border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
                  : isDark
                    ? 'border-slate-700 hover:bg-slate-800'
                    : 'border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800'
              }`}
            >
              {localInsertedReport ? (
                <>
                  <CheckCircle2 className="w-3 h-3" /> In Report
                </>
              ) : (
                <>
                  <FilePlus2 className="w-3 h-3" />{' '}
                  {savingFlag === 'report' ? 'Inserting...' : 'Insert into Report'}
                </>
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
