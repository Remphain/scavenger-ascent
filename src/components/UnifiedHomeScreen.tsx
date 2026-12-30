import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  FileText,
  FolderOpen,
  Hammer,
  Loader2,
  Paperclip,
  Play,
  Search,
  Send,
  Settings,
  User,
  X,
} from 'lucide-react';
import type {
  InvestigationCase,
  SourceDoc,
  TabKey,
  WorkflowKind,
} from '../types/investigation.ts';
import type { ExperienceMode } from '../lib/workspacePrefs.ts';
import { processFolderOrFiles } from '../lib/folderImporter.ts';
import { computeWorkspaceCounts, isArchivedStatus, statusLabel } from '../lib/caseLifecycle.ts';
import { WORKFLOW_CATALOG } from '../lib/taskRouter.ts';
import { CoordinationFlowchart } from './CoordinationFlowchart.tsx';

interface UnifiedHomeScreenProps {
  cases: InvestigationCase[];
  activeCaseId: string | null;
  experienceMode: ExperienceMode;
  userPreferredName?: string;
  lastArchivedTitle?: string | null;
  onChangeExperienceMode: (mode: ExperienceMode) => void;
  onSubmitTask: (params: {
    prompt: string;
    attachedDocs: SourceDoc[];
    explicitWorkflow?: WorkflowKind;
  }) => Promise<void>;
  onResumeCase: (caseId: string) => Promise<void>;
  onNavigate: (tab: TabKey, opts?: any) => void;
  onOpenProfile: () => void;
  onLoadHandoverPreset: () => void;
}

const MODE_OPTIONS: Array<{
  id: ExperienceMode;
  label: string;
  description: string;
}> = [
  {
    id: 'simple',
    label: 'Simple',
    description: 'Clean conversation view. Automatic workflow routing and plain-language answers.',
  },
  {
    id: 'guided',
    label: 'Guided',
    description: 'Explains why each step runs and asks one brief check when a task is ambiguous.',
  },
  {
    id: 'advanced',
    label: 'Advanced',
    description: 'Full researcher workbench with all labs, evidence graph tools, and diagnostics.',
  },
];

export const UnifiedHomeScreen: React.FC<UnifiedHomeScreenProps> = ({
  cases,
  activeCaseId,
  experienceMode,
  userPreferredName,
  lastArchivedTitle,
  onChangeExperienceMode,
  onSubmitTask,
  onResumeCase,
  onNavigate,
  onOpenProfile,
  onLoadHandoverPreset,
}) => {
  const [prompt, setPrompt] = useState('');
  const [attachedDocs, setAttachedDocs] = useState<SourceDoc[]>([]);
  const [selectedShortcut, setSelectedShortcut] = useState<WorkflowKind | undefined>(undefined);
  const [isExtractingFiles, setIsExtractingFiles] = useState(false);
  const [fileStatusMsg, setFileStatusMsg] = useState<string | null>(null);
  const [fileReadPercent, setFileReadPercent] = useState<number>(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);

  const counts = useMemo(() => computeWorkspaceCounts(cases), [cases]);

  const recentCases = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    const list = q
      ? cases.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            (c.question || '').toLowerCase().includes(q)
        )
      : cases;
    return list.slice(0, 6);
  }, [cases, historyFilter]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsExtractingFiles(true);
    setFileError(null);
    setFileReadPercent(0);
    setFileStatusMsg(`Reading ${files.length} file(s) in small parts...`);

    try {
      const summary = await processFolderOrFiles(Array.from(files), attachedDocs, {
        onProgress: (done, total, name) => {
          setFileStatusMsg(`Reading ${done}/${total}: ${name}`);
        },
        onFileProgress: (percent, label) => {
          setFileReadPercent(percent);
          setFileStatusMsg(label);
        },
      });
      if (summary.docs.length > 0) {
        setAttachedDocs((prev) => [...prev, ...summary.docs]);
        setFileStatusMsg(
          `Attached ${summary.docs.length} file(s)${
            summary.needsReview > 0
              ? ` (${summary.needsReview} marked for closer text review)`
              : ''
          }.`
        );
      } else {
        setFileStatusMsg(null);
        setFileError(
          summary.failed > 0 || summary.unsupported > 0
            ? 'Could not extract readable text from the selected file format.'
            : 'Selected files were already attached.'
        );
      }
    } catch (err: any) {
      setFileStatusMsg(null);
      setFileError(err?.message || 'Failed to read attached file(s).');
    } finally {
      setIsExtractingFiles(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt && attachedDocs.length === 0) return;
    setIsSubmitting(true);
    setFileError(null);
    try {
      await onSubmitTask({
        prompt:
          cleanPrompt ||
          `Analyse ${attachedDocs.length} attached file(s): ${attachedDocs
            .map((d) => d.title)
            .slice(0, 3)
            .join(', ')}`,
        attachedDocs,
        explicitWorkflow: selectedShortcut,
      });
      setPrompt('');
      setAttachedDocs([]);
      setSelectedShortcut(undefined);
      setFileStatusMsg(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const triggerShortcut = (kind: WorkflowKind) => {
    setSelectedShortcut(kind);
    if (kind === 'documents' && attachedDocs.length === 0) {
      fileInputRef.current?.click();
      return;
    }
    if (kind === 'education' && !prompt.trim()) {
      onNavigate('education');
      return;
    }
    if (kind === 'creation' && !prompt.trim()) {
      onNavigate('apk');
      return;
    }
    promptInputRef.current?.focus();
  };

  const activeModeMeta =
    MODE_OPTIONS.find((m) => m.id === experienceMode) || MODE_OPTIONS[0];

  return (
    <div className="max-w-4xl mx-auto py-3 sm:py-6 space-y-6">
      {lastArchivedTitle && (
        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-emerald-900 dark:text-emerald-200">
            <span className="font-semibold">Saved safely to Archive:</span> &ldquo;{lastArchivedTitle}&rdquo;
          </div>
          <button
            type="button"
            onClick={() => onNavigate('archive')}
            className="px-3 py-2 text-xs font-semibold border border-emerald-300 dark:border-emerald-800 rounded-lg bg-white dark:bg-[#1E222D] text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 min-h-[40px]"
          >
            View Archive
          </button>
        </div>
      )}

      {/* Primary Unified Home Prompt Surface */}
      <section className="p-5 sm:p-7 rounded-2xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {userPreferredName
                ? `Welcome back, ${userPreferredName}`
                : 'SCAVENGER · Evidence-first workspace'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
              What would you like to accomplish?
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Ask a question, upload documents, study a subject, inspect business numbers, or build a tool in plain language.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[44px]"
            >
              <User className="w-3.5 h-3.5 text-[#2962FF]" />
              <span>{userPreferredName || 'Account'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings_hub')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[44px]"
            >
              <Settings className="w-3.5 h-3.5 text-[#2962FF]" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {/* Conversational Input Form + Real File Attachment */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#131722] focus-within:ring-2 focus-within:ring-[#2962FF] focus-within:border-[#2962FF] transition-all">
            <label htmlFor="unified-home-prompt" className="sr-only">
              What would you like to accomplish?
            </label>
            <textarea
              ref={promptInputRef}
              id="unified-home-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                selectedShortcut
                  ? `${WORKFLOW_CATALOG[selectedShortcut].label}: describe what you need...`
                  : 'e.g., Check who funded this policy change, explain photosynthesis for Grade 11, or summarise the attached PDF...'
              }
              className="w-full px-4 pt-3.5 pb-2 bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-y min-h-[96px]"
            />

            {attachedDocs.length > 0 && (
              <div className="px-3.5 pb-2.5 flex flex-wrap gap-2">
                {attachedDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#1E222D] text-xs text-slate-800 dark:text-slate-200 max-w-full"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                    <span className="truncate max-w-[180px] sm:max-w-[260px]">
                      {doc.title}
                    </span>
                    {doc.pageCount ? (
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {doc.pageCount}p
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() =>
                        setAttachedDocs((prev) => prev.filter((d) => d.id !== doc.id))
                      }
                      aria-label={`Remove ${doc.title}`}
                      className="p-0.5 text-slate-400 hover:text-red-600 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="px-3 py-2.5 border-t border-[#E2E8F0] dark:border-[#2A2E39] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.txt,.md,.csv,.json,.docx,.pptx,.xlsx,.zip,.html,.htm,.rtf"
                  onChange={(e) => void handleFilesSelected(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isExtractingFiles}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] disabled:opacity-50 min-h-[44px]"
                >
                  {isExtractingFiles ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2962FF]" />
                  ) : (
                    <Paperclip className="w-3.5 h-3.5 text-[#2962FF]" />
                  )}
                  <span>{isExtractingFiles ? 'Reading files...' : 'Attach files or PDFs'}</span>
                </button>

                {selectedShortcut && (
                  <button
                    type="button"
                    onClick={() => setSelectedShortcut(undefined)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-[#2962FF]/40 bg-[#2962FF]/10 text-[#2962FF] dark:text-[#60A5FA] min-h-[44px]"
                  >
                    <span>Mode: {WORKFLOW_CATALOG[selectedShortcut].shortLabel}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  isExtractingFiles ||
                  (!prompt.trim() && attachedDocs.length === 0)
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] disabled:opacity-45 transition-colors min-h-[44px] ml-auto"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{isSubmitting ? 'Starting...' : 'Start'}</span>
              </button>
            </div>
          </div>

          {isExtractingFiles && (
            <div className="space-y-1">
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#2962FF] transition-all duration-150"
                  style={{ width: `${Math.max(4, fileReadPercent)}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                {fileReadPercent}% read in small parts so your phone stays responsive
              </div>
            </div>
          )}
          {fileStatusMsg && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 break-anywhere">{fileStatusMsg}</p>
          )}
          {fileError && (
            <p className="text-xs text-red-700 dark:text-red-400 break-anywhere">{fileError}</p>
          )}
        </form>

        {(prompt.trim().length > 0 || attachedDocs.length > 0 || experienceMode !== 'simple') && (
          <CoordinationFlowchart
            compact
            prompt={prompt}
            attachedFilesCount={attachedDocs.length}
            workflow={selectedShortcut}
            onNavigate={onNavigate}
          />
        )}

        {/* Four Compact Capability Shortcuts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            {
              kind: 'research' as WorkflowKind,
              label: 'Research',
              hint: 'Verify facts & trace sources',
              icon: Search,
            },
            {
              kind: 'education' as WorkflowKind,
              label: 'Learn',
              hint: 'Study & guided explanations',
              icon: BookOpen,
            },
            {
              kind: 'documents' as WorkflowKind,
              label: 'Documents',
              hint: 'Read PDFs & inspect files',
              icon: FileText,
            },
            {
              kind: 'creation' as WorkflowKind,
              label: 'Create',
              hint: 'Package tools & APK launchers',
              icon: Hammer,
            },
          ].map((item) => {
            const Icon = item.icon;
            const isSelected = selectedShortcut === item.kind;
            return (
              <button
                key={item.kind}
                type="button"
                onClick={() => triggerShortcut(item.kind)}
                className={`p-3 rounded-xl border text-left transition-colors min-h-[68px] flex flex-col justify-between gap-1 ${
                  isSelected
                    ? 'border-[#2962FF] bg-[#2962FF]/8 dark:bg-[#2962FF]/15'
                    : 'border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] hover:border-[#2962FF]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Icon className="w-4 h-4 text-[#2962FF] shrink-0" />
                  <span>{item.label}</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {item.hint}
                </span>
              </button>
            );
          })}
        </div>

        {/* Interaction Level Switcher: Simple · Guided · Advanced */}
        <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#2A2E39] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Interaction level: {activeModeMeta.label}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {activeModeMeta.description}
            </p>
          </div>
          <div
            role="group"
            aria-label="Interaction level"
            className="inline-flex rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] p-1 bg-[#F8FAFC] dark:bg-[#131722] self-start sm:self-auto"
          >
            {MODE_OPTIONS.map((m) => {
              const active = experienceMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeExperienceMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] ${
                    active
                      ? 'bg-[#2962FF] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recent Saved Investigations & Work */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent work &amp; saved investigations ({counts.total})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {counts.openTotal} open · {counts.archivedOrCompleted} archived
            </p>
          </div>
          <div className="flex items-center gap-2">
            {cases.length > 3 && (
              <input
                type="search"
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                placeholder="Filter saved work..."
                className="px-3 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] text-slate-900 dark:text-white min-h-[38px] w-40 sm:w-48"
              />
            )}
            <button
              type="button"
              onClick={() => onNavigate('archive')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[38px]"
            >
              <Archive className="w-3.5 h-3.5 text-[#2962FF]" />
              <span>Archive</span>
            </button>
          </div>
        </div>

        {recentCases.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#334155] text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-3">
            <span>No saved work matches right now. Start above or load the sample handover case.</span>
            <button
              type="button"
              onClick={onLoadHandoverPreset}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] min-h-[40px]"
            >
              Load Sample Case
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
            {recentCases.map((c) => {
              const wfLabel = WORKFLOW_CATALOG[c.workflowKind || 'research'].shortLabel;
              const isCurrent = c.id === activeCaseId;
              return (
                <div
                  key={c.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {c.title}
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] font-medium text-[#2962FF] dark:text-[#60A5FA] shrink-0">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-2">
                      <span>{wfLabel}</span>
                      <span>·</span>
                      <span>{statusLabel(c.status)}</span>
                      <span>·</span>
                      <span>{c.docs.length} source(s)</span>
                      <span>·</span>
                      <span>{c.edges.length} claim(s)</span>
                      <span>·</span>
                      <span>
                        {c.updatedAt ? new Date(c.updatedAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onResumeCase(c.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-800 dark:text-slate-100 hover:border-[#2962FF] hover:text-[#2962FF] whitespace-nowrap shrink-0 min-h-[44px]"
                  >
                    {isArchivedStatus(c.status) ? (
                      <FolderOpen className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isArchivedStatus(c.status) ? 'Reopen' : 'Open'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
