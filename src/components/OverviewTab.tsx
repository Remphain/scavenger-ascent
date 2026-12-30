import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  FolderOpen,
  LayoutGrid,
  Loader2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Scale,
  Search,
  Sparkles,
  Square,
} from 'lucide-react';
import type {
  AiRouterSnapshot,
  InvestigationCase,
  InvestigationStatus,
  TabKey,
} from '../types/investigation.ts';
import { analyzeResumptionState, statusLabel } from '../lib/caseLifecycle.ts';
import { computeGrade, uid } from '../lib/scav.ts';
import {
  detectSqueezeThroughTriggers,
  runSqueezeThroughInvestigation,
} from '../lib/squeezeThroughEngine.ts';
import {
  DEFAULT_PANEL_ORDER,
  PANEL_LABELS,
  type DashboardPanelId,
  type WorkspacePreferences,
} from '../lib/workspacePrefs.ts';
import { AiRouterPanel } from './AiRouterPanel.tsx';
import { CaseProgressWidget } from './CaseProgressWidget.tsx';
import { ModularPanel } from './ModularPanel.tsx';
import { NarrativeInterviewWizard } from './NarrativeInterviewWizard.tsx';
import { StagingAndCluesPanel } from './StagingAndCluesPanel.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';

interface OverviewTabProps {
  activeCase: InvestigationCase;
  cases: InvestigationCase[];
  prefs: WorkspacePreferences;
  isIngesting: boolean;
  isExtractingBatch: boolean;
  isOrchestrating: boolean;
  onUpdatePrefs: (updater: (p: WorkspacePreferences) => WorkspacePreferences) => void;
  onSelectCase: (id: string) => void;
  onCreateCase: (title: string) => void;
  onRenameCase: (title: string) => void;
  onRequestClearActive: () => void;
  onChangeCaseStatus: (
    caseId: string,
    targetStatus: InvestigationStatus,
    summary?: string
  ) => Promise<void>;
  onLoadHandoverPreset: () => void;
  onUpdateQuestionScope: (question: string, scope: string) => void;
  onRunAutomatedIngestion: (query: string, adapters: string[]) => Promise<void>;
  onExtractAllPending: () => Promise<void>;
  onStartOrchestration: (question: string) => Promise<void>;
  onPauseOrchestration: () => void;
  onResumeOrchestration: () => Promise<void>;
  onCancelOrchestration: () => void;
  onNavigate: (tab: TabKey) => void;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  aiRouterSnapshot?: AiRouterSnapshot | null;
  onAiRouterSnapshotChange?: (snap: AiRouterSnapshot) => void;
}

const ADAPTER_OPTIONS = [
  {
    id: 'impartial_news',
    label: 'Impartial News & Wires',
    detail: 'BBC, NPR, UN News, DW, GDELT Index, Search Grounding',
  },
  {
    id: 'academic',
    label: 'Academic & Encyclopedic',
    detail: 'OpenAlex, Crossref DOIs, Wikipedia',
  },
  {
    id: 'primary_records',
    label: 'Public & Regulatory Records',
    detail: 'U.S. Federal Register, FEC Schedule A, Senate LDA, DOJ FARA',
  },
];

export const OverviewTab: React.FC<OverviewTabProps> = ({
  activeCase,
  cases,
  prefs,
  isIngesting,
  isExtractingBatch,
  isOrchestrating,
  onUpdatePrefs,
  onSelectCase,
  onCreateCase,
  onRenameCase,
  onRequestClearActive,
  onChangeCaseStatus,
  onLoadHandoverPreset,
  onUpdateQuestionScope,
  onRunAutomatedIngestion,
  onExtractAllPending,
  onStartOrchestration,
  onPauseOrchestration,
  onResumeOrchestration,
  onCancelOrchestration,
  onNavigate,
  onUpdateCase,
  aiRouterSnapshot,
  onAiRouterSnapshotChange,
}) => {
  const [questionDraft, setQuestionDraft] = useState(activeCase.question);
  const [scopeDraft, setScopeDraft] = useState(activeCase.scope);
  const [queryDraft, setQueryDraft] = useState(activeCase.question);
  const [askPromptDraft, setAskPromptDraft] = useState(
    activeCase.orchestration?.originalQuestion || activeCase.question || ''
  );
  const [showJsonExchange, setShowJsonExchange] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [selectedAdapters, setSelectedAdapters] = useState<string[]>(
    activeCase.ingestionSchedule?.adapters || [
      'impartial_news',
      'academic',
      'primary_records',
    ]
  );
  const [newTitle, setNewTitle] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [showCaseList, setShowCaseList] = useState(false);
  const [caseSearch, setCaseSearch] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [renameDraft, setRenameDraft] = useState(activeCase.title);
  const [savedNotice, setSavedNotice] = useState(false);
  const [notesDraft, setNotesDraft] = useState(activeCase.userNotes || '');
  const [domainsDraft, setDomainsDraft] = useState(
    (activeCase.domainClassifications || []).join(', ')
  );
  const [hypothesisDraft, setHypothesisDraft] = useState('');
  const [leadDraft, setLeadDraft] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentRef, setAttachmentRef] = useState('');

  React.useEffect(() => {
    setQuestionDraft(activeCase.question);
    setScopeDraft(activeCase.scope);
    setQueryDraft(activeCase.question);
    setAskPromptDraft(activeCase.orchestration?.originalQuestion || activeCase.question || '');
    setRenameDraft(activeCase.title);
    setNotesDraft(activeCase.userNotes || '');
    setDomainsDraft((activeCase.domainClassifications || []).join(', '));
    setEditingTitle(false);
  }, [
    activeCase.id,
    activeCase.question,
    activeCase.scope,
    activeCase.title,
    activeCase.userNotes,
    activeCase.orchestration?.originalQuestion,
  ]);

  const resumption = analyzeResumptionState(activeCase);
  const squeezeTriggers = React.useMemo(
    () => detectSqueezeThroughTriggers(activeCase),
    [activeCase]
  );
  const squeezeState = React.useMemo(() => {
    if (activeCase.squeezeAnalysis) return activeCase.squeezeAnalysis;
    if (squeezeTriggers.detected) return runSqueezeThroughInvestigation(activeCase, 'auto');
    return null;
  }, [activeCase, squeezeTriggers.detected]);

  const unextractedCount = activeCase.docs.filter((d) => !d.extracted).length;
  const contestedCount = activeCase.edges.filter((e) => e.st === 'contested').length;
  const approvedCount = activeCase.edges.filter((e) => e.st === 'approved').length;
  const avgGrade = activeCase.edges.length
    ? (
        activeCase.edges.reduce((acc, e) => acc + computeGrade(e), 0) /
        activeCase.edges.length
      ).toFixed(1)
    : '—';

  const toggleAdapter = (id: string) => {
    setSelectedAdapters((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveBrief = () => {
    onUpdateQuestionScope(questionDraft, scopeDraft);
    if (!queryDraft.trim()) setQueryDraft(questionDraft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const visiblePanels = prefs.panelOrder.filter((id) => !prefs.hiddenPanels[id]);

  const movePanel = (id: DashboardPanelId, dir: -1 | 1) => {
    onUpdatePrefs((prev) => {
      const order = [...prev.panelOrder];
      const idx = order.indexOf(id);
      const swap = idx + dir;
      if (idx < 0 || swap < 0 || swap >= order.length) return prev;
      [order[idx], order[swap]] = [order[swap], order[idx]];
      return { ...prev, panelOrder: order };
    });
  };

  const togglePanelCollapse = (id: DashboardPanelId) => {
    onUpdatePrefs((prev) => ({
      ...prev,
      collapsedPanels: {
        ...prev.collapsedPanels,
        [id]: !prev.collapsedPanels[id],
      },
    }));
  };

  const togglePanelVisibility = (id: DashboardPanelId) => {
    onUpdatePrefs((prev) => ({
      ...prev,
      hiddenPanels: {
        ...prev.hiddenPanels,
        [id]: !prev.hiddenPanels[id],
      },
    }));
  };

  const filteredCases = cases.filter((c) => {
    const q = caseSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      (c.question || '').toLowerCase().includes(q)
    );
  });

  const renderPanelContent = (id: DashboardPanelId) => {
    if (id === 'orchestrator') {
      const orch = activeCase.orchestration;
      const canResume =
        !isOrchestrating &&
        Boolean(orch) &&
        (orch?.status === 'paused' || orch?.status === 'error' || orch?.status === 'preliminary');

      const noKeyConfigured =
        Boolean(aiRouterSnapshot) &&
        !aiRouterSnapshot!.providers.some((p) => p.health.keyConfigured);
      const searchErrorsText = activeCase.searches
        .slice(0, 4)
        .flatMap((s) => s.errors || [])
        .join(' | ');
      const missingKeyText =
        orch?.missingKeyNotice ||
        (/no eligible|no.*key|missing.*key|api key/i.test(searchErrorsText)
          ? 'No search / AI key configured — Grounded Search and AI synthesis are disabled. SCAVENGER will not invent a smooth story; only keyless public records (if online) are shown.'
          : noKeyConfigured
          ? 'No search / AI key is configured yet. SCAVENGER will not generate an AI story and will only run keyless public database searches (Wikipedia, OpenAlex, Crossref, GDELT, Federal Register, FEC, LDA, FARA).'
          : null);

      return (
        <div className="space-y-3.5">
          {missingKeyText && (
            <div
              role="status"
              data-tutor="missing-key-banner"
              className="p-3 rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <div className="font-semibold">No Search / AI Key Active</div>
                <div className="mt-0.5 leading-relaxed">{missingKeyText}</div>
              </div>
            </div>
          )}
          <form
            data-tutor="ask-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!askPromptDraft.trim() || isOrchestrating) return;
              onStartOrchestration(askPromptDraft.trim());
            }}
            className="space-y-2"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                data-tutor="ask-input"
                value={askPromptDraft}
                onChange={(e) => setAskPromptDraft(e.target.value)}
                placeholder="What do you want to investigate?"
                aria-label="Investigation prompt"
                className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
              />
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={isOrchestrating || !askPromptDraft.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#2962FF] text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {isOrchestrating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {isOrchestrating ? 'Investigating...' : 'Investigate'}
                </button>

                {isOrchestrating && (
                  <>
                    <button
                      type="button"
                      onClick={onPauseOrchestration}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      Pause
                    </button>
                    <button
                      type="button"
                      onClick={onCancelOrchestration}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </>
                )}

                {canResume && (
                  <button
                    type="button"
                    onClick={() => onResumeOrchestration()}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold bg-[#089981] text-white rounded-lg hover:opacity-90 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Try:</span>
              {[
                'Are the effects of climate change real?',
                'Who shapes international AI safety standards and what evidence exists?',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setAskPromptDraft(sample)}
                  className="hover:text-[#2962FF] underline underline-offset-2 text-left"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {orch && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
              <div data-tutor="preliminary-card" className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                    {orch.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#089981]" />
                    ) : orch.status === 'error' || orch.status === 'cancelled' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Activity className="w-4 h-4 text-[#2962FF]" />
                    )}
                    <span>{orch.missingKeyNotice ? 'System Notice (No AI / Search Key)' : 'Preliminary Answer'}</span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    {orch.status} · pass {orch.iteration}/{orch.maxIterations}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {orch.preliminary.directSummary}
                </p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {orch.activeStageLabel}
                </div>
                {orch.error && (
                  <div className="text-xs text-red-600 dark:text-red-400">{orch.error}</div>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {orch.systemCapabilities.map((cap) => {
                  const unavailable = cap.availability === 'unavailable_incomplete';
                  return (
                    <div
                      key={cap.system}
                      className={`p-2 rounded-md border text-xs ${
                        unavailable
                          ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/10'
                          : cap.tasksCompleted > 0
                          ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/10'
                          : 'border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {cap.label}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                          {unavailable ? 'skipped' : cap.tasksCompleted > 0 ? `${cap.tasksCompleted} pass` : 'ready'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {orch.subQuestions.length > 0 && (
                <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-md">
                  {orch.subQuestions.map((sq, idx) => (
                    <div
                      key={sq.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {idx + 1}. {sq.question}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {sq.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowJsonExchange((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39]"
                >
                  {showJsonExchange ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  JSON Log ({orch.exchangeLog.length})
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('sources')}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39]"
                  >
                    Sources ({activeCase.docs.length})
                  </button>
                  {orch.consolidatedReport && (
                    <button
                      type="button"
                      onClick={() => onNavigate('report')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#089981] text-white rounded-md hover:opacity-90"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Open Report
                    </button>
                  )}
                </div>
              </div>

              {showJsonExchange && (
                <div className="p-3 bg-slate-950 text-slate-100 rounded-md max-h-64 overflow-y-auto space-y-2 text-[11px] font-mono">
                  {orch.exchangeLog.map((msg) => (
                    <div key={msg.id} className="border-b border-slate-800 pb-2">
                      <div className="text-blue-400 font-semibold">
                        [{msg.kind}] {msg.fromSystem.toUpperCase()} -&gt; {String(msg.toSystem).toUpperCase()} (iter {msg.iteration})
                      </div>
                      <div className="text-slate-300 my-0.5">{msg.summary}</div>
                      <pre className="text-[10px] text-slate-400 whitespace-pre-wrap overflow-x-auto">
                        {JSON.stringify(msg.payload, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <StagingAndCluesPanel
            activeCase={activeCase}
            onUpdateCase={onUpdateCase}
          />
        </div>
      );
    }

    if (id === 'ai_routing') {
      return (
        <ErrorBoundary fallbackTitle="AI Model Router error">
          <AiRouterPanel
            externalSnapshot={aiRouterSnapshot}
            onSnapshotChange={onAiRouterSnapshotChange}
          />
        </ErrorBoundary>
      );
    }

    if (id === 'metrics') {
      return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('sources')}
            className="p-3 text-left bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md hover:border-[#2962FF] transition-colors"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Sources</div>
            <div className="mt-0.5 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeCase.docs.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              {unextractedCount} pending
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('narrative')}
            className="p-3 text-left bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md hover:border-[#2962FF] transition-colors"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Clusters</div>
            <div className="mt-0.5 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeCase.corpusAnalysis?.clusters.length ?? 0}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              {activeCase.corpusAnalysis?.omissionMatrix.length ?? 0} omissions
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('evidence')}
            className="p-3 text-left bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md hover:border-[#2962FF] transition-colors"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Claims</div>
            <div className="mt-0.5 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeCase.edges.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              {approvedCount} ok · {contestedCount} contested
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('chronology')}
            className="p-3 text-left bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md hover:border-[#2962FF] transition-colors"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Avg Grade</div>
            <div className="mt-0.5 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
              {avgGrade}
              <span className="text-xs font-normal text-slate-400 dark:text-slate-500"> / 7</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              {activeCase.killConditions.length} kill tests
            </div>
          </button>
        </div>
      );
    }

    if (id === 'progress') {
      return <CaseProgressWidget activeCase={activeCase} />;
    }

    if (id === 'brief') {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Neutral question, scope, domains, notes, hypotheses &amp; leads</span>
            {savedNotice && (
              <span className="font-medium text-[#089981]">Saved</span>
            )}
          </div>
          <textarea
            rows={2}
            value={questionDraft}
            onChange={(e) => setQuestionDraft(e.target.value)}
            placeholder="Primary investigative question..."
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
          />
          <textarea
            rows={2}
            value={scopeDraft}
            onChange={(e) => setScopeDraft(e.target.value)}
            placeholder="Scope & exclusions..."
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={domainsDraft}
              onChange={(e) => setDomainsDraft(e.target.value)}
              placeholder="Domains (e.g. Governance, Finance, Healthcare)"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            />
            <input
              type="text"
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Investigator working notes..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                handleSaveBrief();
                const parsedDomains = domainsDraft
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                onUpdateCase((c) => ({
                  ...c,
                  userNotes: notesDraft,
                  domainClassifications: parsedDomains,
                  updatedAt: new Date().toISOString(),
                }));
              }}
              className="px-4 py-2 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 whitespace-nowrap"
            >
              Save Brief &amp; Notes
            </button>
            <button
              onClick={() => onNavigate('report')}
              className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
            >
              Open Report
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-[#2A2E39] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Hypotheses ({(activeCase.hypotheses || []).length})
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={hypothesisDraft}
                  onChange={(e) => setHypothesisDraft(e.target.value)}
                  placeholder="Add working hypothesis..."
                  className="flex-1 px-2.5 py-1.5 bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!hypothesisDraft.trim()) return;
                    const now = new Date().toISOString();
                    onUpdateCase((c) => ({
                      ...c,
                      hypotheses: [
                        {
                          id: 'hyp_' + uid(),
                          title: hypothesisDraft.trim().slice(0, 80),
                          statement: hypothesisDraft.trim(),
                          status: 'active',
                          createdAt: now,
                          updatedAt: now,
                        },
                        ...(c.hypotheses || []),
                      ],
                    }));
                    setHypothesisDraft('');
                  }}
                  className="px-2.5 py-1.5 font-semibold border border-slate-200 dark:border-[#2A2E39] rounded hover:border-[#2962FF]"
                >
                  Add
                </button>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {(activeCase.hypotheses || []).map((h) => (
                  <div
                    key={h.id}
                    className="p-2 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] text-[11px]"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {h.statement}
                    </span>{' '}
                    <span className="text-slate-400">({h.status})</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Investigative Leads ({(activeCase.generatedLeads || []).length})
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={leadDraft}
                  onChange={(e) => setLeadDraft(e.target.value)}
                  placeholder="Add follow-up lead..."
                  className="flex-1 px-2.5 py-1.5 bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!leadDraft.trim()) return;
                    onUpdateCase((c) => ({
                      ...c,
                      generatedLeads: [
                        {
                          id: 'lead_' + uid(),
                          question: leadDraft.trim(),
                          triggerEvidence: 'Investigator workspace entry',
                          rationale: 'Preserved investigative lead',
                          status: 'open',
                          createdAt: new Date().toISOString(),
                        },
                        ...(c.generatedLeads || []),
                      ],
                    }));
                    setLeadDraft('');
                  }}
                  className="px-2.5 py-1.5 font-semibold border border-slate-200 dark:border-[#2A2E39] rounded hover:border-[#2962FF]"
                >
                  Add
                </button>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {(activeCase.generatedLeads || []).map((l) => (
                  <div
                    key={l.id}
                    className="p-2 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] text-[11px]"
                  >
                    {l.question} <span className="text-slate-400">({l.status})</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Attachments ({(activeCase.attachments || []).length})
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                  placeholder="Doc name..."
                  className="w-1/2 px-2 py-1.5 bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded"
                />
                <input
                  type="text"
                  value={attachmentRef}
                  onChange={(e) => setAttachmentRef(e.target.value)}
                  placeholder="URL / ref..."
                  className="w-1/2 px-2 py-1.5 bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!attachmentName.trim()) return;
                    onUpdateCase((c) => ({
                      ...c,
                      attachments: [
                        {
                          id: 'att_' + uid(),
                          name: attachmentName.trim(),
                          mimeType: 'application/octet-stream',
                          urlOrRef: attachmentRef.trim(),
                          addedAt: new Date().toISOString(),
                        },
                        ...(c.attachments || []),
                      ],
                    }));
                    setAttachmentName('');
                    setAttachmentRef('');
                  }}
                  className="px-2.5 py-1.5 font-semibold border border-slate-200 dark:border-[#2A2E39] rounded hover:border-[#2962FF]"
                >
                  Add
                </button>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {(activeCase.attachments || []).map((a) => (
                  <div
                    key={a.id}
                    className="p-2 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] text-[11px] truncate"
                  >
                    {a.name}
                    {a.urlOrRef ? ` · ${a.urlOrRef}` : ''}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (id === 'forager') {
      return (
        <div className="space-y-3">
          <input
            type="text"
            value={queryDraft}
            onChange={(e) => setQueryDraft(e.target.value)}
            placeholder="Search wires, DOIs, or filings..."
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {ADAPTER_OPTIONS.map((opt) => {
              const checked = selectedAdapters.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className="flex items-start gap-2.5 p-2.5 cursor-pointer border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#131722]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAdapter(opt.id)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#2962FF]"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {opt.detail}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              disabled={isIngesting || !queryDraft.trim() || selectedAdapters.length === 0}
              onClick={() => onRunAutomatedIngestion(queryDraft.trim(), selectedAdapters)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {isIngesting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              {isIngesting ? 'Ingesting...' : 'Run Ingestion'}
            </button>

            {unextractedCount > 0 && (
              <button
                disabled={isExtractingBatch}
                onClick={onExtractAllPending}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] disabled:opacity-50 whitespace-nowrap"
              >
                {isExtractingBatch && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isExtractingBatch ? 'Analyzing...' : `Analyze ${unextractedCount} Pending`}
              </button>
            )}

            <button
              onClick={() => onNavigate('sources')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#2962FF]/40 text-[#2962FF] dark:text-blue-400 bg-blue-50/60 dark:bg-blue-950/30 rounded-md hover:bg-blue-100/70 dark:hover:bg-blue-900/40 whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              + Add Source / Upload Files
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <span className="text-xs text-slate-600 dark:text-slate-300">
          Step-by-step milestone disambiguation &amp; memory verification.
        </span>
        <button
          onClick={() => setShowWizard(true)}
          className="px-4 py-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold rounded-md hover:opacity-90 whitespace-nowrap shrink-0"
        >
          Launch Interview Wizard
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact Dossier Bar & Lifecycle Controls */}
      <section className="border-b border-slate-200 dark:border-[#2A2E39] pb-3.5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              <span>{statusLabel(activeCase.status)}</span>
              <span aria-hidden="true"> · </span>
              <span>v{activeCase.version || 1}</span>
              <span aria-hidden="true"> · </span>
              <span>{activeCase.docs.length} sources</span>
              <span aria-hidden="true"> · </span>
              <span>{activeCase.edges.length} claims</span>
              {activeCase.integrityHash && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>SHA {activeCase.integrityHash.slice(0, 8)}</span>
                </>
              )}
            </div>
            {editingTitle ? (
              <div className="flex items-center gap-2 pt-1">
                <input
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  className="px-3 py-1 text-base font-display font-semibold bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                />
                <button
                  onClick={() => {
                    if (renameDraft.trim()) onRenameCase(renameDraft.trim());
                    setEditingTitle(false);
                  }}
                  className="px-3 py-1 text-xs font-medium bg-[#2962FF] text-white rounded-md whitespace-nowrap"
                >
                  Save
                </button>
                <button
                  onClick={() => setEditingTitle(false)}
                  className="px-3 py-1 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <h1 className="text-xl lg:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                {activeCase.title}
              </h1>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              onClick={onRequestClearActive}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              CLEAR ACTIVE INVESTIGATION
            </button>
            <button
              onClick={() => onNavigate('archive')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border bg-white dark:bg-[#1E222D] border-slate-200 dark:border-[#2A2E39] hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Archive ({cases.length})
            </button>
            <button
              onClick={() => setShowCaseList((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap ${
                showCaseList
                  ? 'bg-[#2962FF] text-white border-[#2962FF]'
                  : 'bg-white dark:bg-[#1E222D] border-slate-200 dark:border-[#2A2E39] hover:bg-slate-50 dark:hover:bg-[#2A2E39]'
              }`}
            >
              Switch
            </button>
            <button
              onClick={() => setShowNewForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-blue-700 whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New
            </button>
            <button
              onClick={() =>
                void onChangeCaseStatus(
                  activeCase.id,
                  activeCase.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED',
                  activeCase.status === 'PAUSED'
                    ? `Resumed "${activeCase.title}"`
                    : `Paused "${activeCase.title}"`
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
            >
              {activeCase.status === 'PAUSED' ? (
                <Play className="w-3.5 h-3.5" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
              {activeCase.status === 'PAUSED' ? 'Resume' : 'Pause'}
            </button>
            <button
              onClick={() =>
                void onChangeCaseStatus(
                  activeCase.id,
                  'COMPLETED',
                  `Marked "${activeCase.title}" COMPLETED`
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Complete
            </button>
            <button
              onClick={() => setEditingTitle(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Rename
            </button>
            <button
              onClick={onLoadHandoverPreset}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Sample
            </button>
            <button
              onClick={() => setShowCustomize((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap ${
                showCustomize
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent'
                  : 'bg-white dark:bg-[#1E222D] border-slate-200 dark:border-[#2A2E39] hover:bg-slate-50 dark:hover:bg-[#2A2E39]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Panels
            </button>
          </div>
        </div>

        {activeCase.status === 'REOPENED' && resumption.hasUnfinishedWork && (
          <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 text-xs space-y-1">
            <div className="font-semibold text-blue-950 dark:text-blue-200">
              Reopened Investigation — Continuing from Previous State (v{activeCase.version || 1})
            </div>
            <div className="text-blue-800 dark:text-blue-300">
              Remaining items identified: {resumption.checklist.slice(0, 3).join(' · ')}
            </div>
          </div>
        )}


        {/* WhatsApp-style Searchable Case Switcher */}
        {showCaseList && (
          <div className="p-3 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-lg space-y-2.5">
            <input
              type="text"
              value={caseSearch}
              onChange={(e) => setCaseSearch(e.target.value)}
              placeholder="Filter investigations..."
              className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            />
            <div className="divide-y divide-slate-100 dark:divide-[#2A2E39] max-h-56 overflow-y-auto">
              {filteredCases.map((c) => {
                const selected = c.id === activeCase.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onSelectCase(c.id);
                      setShowCaseList(false);
                    }}
                    className={`w-full px-2.5 py-2 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#131722] transition-colors ${
                      selected ? 'bg-[#2962FF]/5' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {c.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {c.question || 'No question set'}
                      </div>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                      {c.docs.length}d · {c.edges.length}r
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Panel Customizer */}
        {showCustomize && (
          <div className="p-3.5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-lg space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Show / Hide Dashboard Panels
              </span>
              <button
                onClick={() =>
                  onUpdatePrefs((prev) => ({
                    ...prev,
                    panelOrder: [...DEFAULT_PANEL_ORDER],
                    collapsedPanels: { brief: true, forager: true, ai_routing: true, progress: true, interview: true },
                    hiddenPanels: {},
                  }))
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 dark:border-[#2A2E39] rounded-md"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_PANEL_ORDER.map((id) => {
                const visible = !prefs.hiddenPanels[id];
                return (
                  <button
                    key={id}
                    onClick={() => togglePanelVisibility(id)}
                    className={`px-2.5 py-1 rounded-md border font-medium ${
                      visible
                        ? 'bg-[#2962FF]/10 border-[#2962FF]/40 text-[#2962FF] dark:text-blue-400'
                        : 'border-slate-200 dark:border-[#2A2E39] text-slate-500'
                    }`}
                  >
                    {visible ? '✓ ' : '+ '}
                    {PANEL_LABELS[id].title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {showNewForm && (
          <div className="p-3 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-lg flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="New investigation title..."
              className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  onCreateCase(newTitle.trim() || 'Untitled Investigation');
                  setNewTitle('');
                  setShowNewForm(false);
                }}
                className="px-4 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-md whitespace-nowrap"
              >
                Create
              </button>
              <button
                onClick={() => setShowNewForm(false)}
                className="px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Integrated Squeeze Through Capability Strip */}
      <section className="p-3.5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-2.5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Scale className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                Squeeze Through Capability
              </span>
              <span
                className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                  squeezeState?.activation === 'dismissed'
                    ? 'border-slate-300 dark:border-slate-700 text-slate-500'
                    : squeezeTriggers.detected
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                    : squeezeState?.activation === 'enabled'
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-[#2A2E39] text-slate-500 dark:text-slate-400'
                }`}
              >
                {squeezeState?.activation === 'dismissed'
                  ? 'Dismissed'
                  : squeezeTriggers.detected
                  ? `Detected (${squeezeTriggers.triggerScore}/5 triggers)`
                  : squeezeState?.activation === 'enabled'
                  ? 'Active'
                  : 'Optional / Auto-Trigger'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words">
              {squeezeState && squeezeState.activation !== 'dismissed'
                ? squeezeState.summary.headline
                : 'Monitors government policy openings, private positioning, donors, lobbying access, and counter-evidence without assuming causation.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const computed = runSqueezeThroughInvestigation(activeCase, 'enabled');
                onUpdateCase((c) => ({
                  ...c,
                  squeezeAnalysis: computed,
                  audit: [
                    {
                      at: new Date().toISOString(),
                      s: `Ran Squeeze Through analysis (${computed.summary.situationKind})`,
                    },
                    ...c.audit,
                  ].slice(0, 500),
                }));
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-blue-700 whitespace-nowrap"
            >
              {squeezeState && squeezeState.activation !== 'dismissed'
                ? 'Refresh Analysis'
                : 'Activate Squeeze Through'}
            </button>
            {squeezeState && squeezeState.activation !== 'dismissed' && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('chronology')}
                  className="px-2.5 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                >
                  Open Trail
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const dismissed = { ...squeezeState, activation: 'dismissed' as const };
                    onUpdateCase((c) => ({ ...c, squeezeAnalysis: dismissed }));
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-500 rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                >
                  Dismiss
                </button>
              </>
            )}
          </div>
        </div>

        {squeezeState && squeezeState.activation !== 'dismissed' && (
          <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#2A2E39] grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] min-w-0">
            <div className="p-2 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] break-words">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                Established Facts ({squeezeState.establishedFacts.length}):{' '}
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                {squeezeState.establishedFacts[0] || squeezeState.summary.whatHappened}
              </span>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] break-words">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Actors / Access:{' '}
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                Donors {squeezeState.roles.donors.length} · Lobbyists {squeezeState.roles.lobbyists.length} · Beneficiaries {squeezeState.roles.beneficiaries.length}
              </span>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] break-words">
              <span className="font-semibold text-amber-700 dark:text-amber-300">
                Unproven / Counter ({squeezeState.counterEvidence.length}):{' '}
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                {squeezeState.summary.whatRemainsUnproven}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Movable & Collapsible Modular Panels */}
      <div className="space-y-3">
        {visiblePanels.map((panelId, idx) => (
          <ModularPanel
            key={panelId}
            id={panelId}
            title={PANEL_LABELS[panelId].title}
            subtitle={PANEL_LABELS[panelId].subtitle}
            collapsed={Boolean(prefs.collapsedPanels[panelId])}
            canMoveUp={idx > 0}
            canMoveDown={idx < visiblePanels.length - 1}
            onToggleCollapse={() => togglePanelCollapse(panelId)}
            onMoveUp={() => movePanel(panelId, -1)}
            onMoveDown={() => movePanel(panelId, 1)}
            onHide={() => togglePanelVisibility(panelId)}
          >
            {renderPanelContent(panelId)}
          </ModularPanel>
        ))}
      </div>

      {showWizard && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowWizard(false)}
              className="absolute top-3 right-3 z-10 p-2 text-slate-400 hover:text-white bg-slate-900/80 rounded-full"
              aria-label="Close wizard"
            >
              ✕
            </button>
            <NarrativeInterviewWizard
              activeCase={activeCase}
              onUpdateCase={onUpdateCase}
              onCompleteWizard={() => setShowWizard(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
