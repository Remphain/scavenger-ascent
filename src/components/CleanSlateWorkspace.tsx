import React, { useState } from 'react';
import {
  Archive,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FilePlus2,
  FolderOpen,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import { isArchivedStatus, statusLabel } from '../lib/caseLifecycle.ts';

interface CleanSlateWorkspaceProps {
  cases: InvestigationCase[];
  lastArchivedTitle?: string | null;
  userPreferredName?: string;
  onOpenProfile?: () => void;
  onStartBlankInvestigation: (title: string, question: string) => void;
  onStartAndOrchestrate: (question: string) => Promise<void>;
  onOpenArchive: () => void;
  onResumeCase: (id: string) => Promise<void>;
  onLoadHandoverPreset: () => void;
}

export const CleanSlateWorkspace: React.FC<CleanSlateWorkspaceProps> = ({
  cases,
  lastArchivedTitle,
  userPreferredName,
  onOpenProfile,
  onStartBlankInvestigation,
  onStartAndOrchestrate,
  onOpenArchive,
  onResumeCase,
  onLoadHandoverPreset,
}) => {
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [recentExpanded, setRecentExpanded] = useState(true);

  const archivedCases = cases.filter((c) => isArchivedStatus(c.status));
  const pausedOrActiveCases = cases.filter((c) => !isArchivedStatus(c.status));

  return (
    <div className="space-y-6 py-2">
      {lastArchivedTitle && (
        <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-emerald-900 dark:text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Archived and verified: &ldquo;{lastArchivedTitle}&rdquo;
              </div>
              <div className="text-emerald-700 dark:text-emerald-300 mt-0.5">
                Your active workspace and AI working context are clean. All saved evidence,
                Squeeze Through records, notes, and audit logs remain safely preserved in the
                Permanent Investigation Archive.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenArchive}
            className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#1E222D] border border-emerald-300 dark:border-emerald-800 rounded-md text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
          >
            View in Archive
          </button>
        </div>
      )}

      <section className="p-6 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            <span>
              Clean Investigation Starting Point · Isolated Context · {archivedCases.length} archived
              {pausedOrActiveCases.length > 0
                ? ` · ${pausedOrActiveCases.length} paused/open`
                : ''}
            </span>
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="text-[#2962FF] dark:text-[#60A5FA] hover:underline font-sans font-semibold cursor-pointer"
              >
                {userPreferredName ? `Signed in as ${userPreferredName}` : 'Register preferred name'}
              </button>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {userPreferredName ? `Welcome, ${userPreferredName}` : 'Start a Fresh Investigation'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            No previous investigation context, assumptions, or sources are loaded in this workspace.
            Begin a completely isolated dossier or reopen any preserved investigation from the
            Archive.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!question.trim() && !title.trim()) {
              onStartBlankInvestigation('New Investigation', '');
              return;
            }
            if (question.trim()) {
              void onStartAndOrchestrate(question.trim());
            } else {
              onStartBlankInvestigation(title.trim() || 'New Investigation', '');
            }
          }}
          className="space-y-3"
        >
          <div>
            <label
              htmlFor="clean-slate-title"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Investigation title (optional)
            </label>
            <input
              id="clean-slate-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Municipal Procurement Review 2026"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
            />
          </div>

          <div>
            <label
              htmlFor="clean-slate-question"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Research question
            </label>
            <textarea
              id="clean-slate-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="What do you want SCAVENGER to investigate from scratch?"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={!question.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#2962FF] text-white rounded-lg hover:bg-blue-700 disabled:opacity-45 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Investigate Question
            </button>
            <button
              type="button"
              onClick={() =>
                onStartBlankInvestigation(
                  title.trim() ||
                    (question.trim()
                      ? question.trim().slice(0, 56)
                      : 'New Investigation'),
                  question.trim()
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-slate-800 dark:text-slate-100 rounded-lg hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Create Blank Dossier
            </button>
            <button
              type="button"
              onClick={onOpenArchive}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" />
              Open Archive ({archivedCases.length})
            </button>
            <button
              type="button"
              onClick={onLoadHandoverPreset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Load Sample Preset
            </button>
          </div>
        </form>
      </section>

      {(pausedOrActiveCases.length > 0 || archivedCases.length > 0) && (
        <section className="p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setRecentExpanded((v) => !v)}
              className="flex-1 flex items-center justify-between text-left text-sm font-semibold text-slate-900 dark:text-white group cursor-pointer"
            >
              <span className="group-hover:text-[#2962FF] transition-colors">
                Recent Saved &amp; Archived Investigations ({cases.length})
              </span>
              {recentExpanded ? (
                <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-600" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenArchive}
              className="text-xs font-medium text-[#2962FF] dark:text-[#60A5FA] hover:underline shrink-0 ml-2"
            >
              Manage all
            </button>
          </div>

          {recentExpanded && (
            <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] pt-2">
              {cases.slice(0, 5).map((c) => (
                <div
                  key={c.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {c.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular flex flex-wrap gap-x-2">
                      <span>{statusLabel(c.status)}</span>
                      <span>·</span>
                      <span>v{c.version || 1}</span>
                      <span>·</span>
                      <span>{c.docs.length} sources</span>
                      <span>·</span>
                      <span>{c.edges.length} claims</span>
                      <span>·</span>
                      <span>
                        Updated {c.updatedAt ? new Date(c.updatedAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onResumeCase(c.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-[#2A2E39] rounded-md text-slate-800 dark:text-slate-100 hover:border-[#2962FF] hover:text-[#2962FF] whitespace-nowrap shrink-0"
                  >
                    {isArchivedStatus(c.status) ? (
                      <FolderOpen className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {isArchivedStatus(c.status) ? 'Reopen & Resume' : 'Open Workspace'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
