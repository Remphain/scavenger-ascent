import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDashed,
  FileText,
  Layers,
  Loader2,
  Paperclip,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type {
  ConversationalMessage,
  InvestigationCase,
  TabKey,
  WorkflowKind,
} from '../types/investigation.ts';
import type { ExperienceMode } from '../lib/workspacePrefs.ts';
import {
  answerFollowUpFromCase,
  buildEpistemicSummaryFromCase,
  classifyUserTask,
  deriveReadableProgress,
  WORKFLOW_CATALOG,
} from '../lib/taskRouter.ts';
import { processFolderOrFiles } from '../lib/folderImporter.ts';
import {
  loadCognitiveArchState,
  retrieveRelevantExperiences,
  verifyExperienceFeedback,
} from '../lib/cognitiveArchitecture.ts';
import { uid } from '../lib/scav.ts';
import { CoordinationFlowchart } from './CoordinationFlowchart.tsx';

interface ConversationalWorkspaceProps {
  activeCase: InvestigationCase;
  experienceMode: ExperienceMode;
  isIngesting: boolean;
  isExtractingBatch: boolean;
  isOrchestrating: boolean;
  onBackHome: () => void;
  onSwitchToAdvancedWorkbench: () => void;
  onNavigate: (tab: TabKey, opts?: any) => void;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onRunAutomatedIngestion: (query: string, adapters: string[]) => Promise<void>;
  onExtractAllPending: () => Promise<void>;
  onStartOrchestration: (question: string) => Promise<void>;
  onPauseOrchestration: () => void;
  onResumeOrchestration: () => Promise<void>;
  onCancelOrchestration: () => void;
}

export const ConversationalWorkspace: React.FC<ConversationalWorkspaceProps> = ({
  activeCase,
  experienceMode,
  isIngesting,
  isExtractingBatch,
  isOrchestrating,
  onBackHome,
  onSwitchToAdvancedWorkbench,
  onNavigate,
  onUpdateCase,
  onRunAutomatedIngestion,
  onExtractAllPending,
  onStartOrchestration,
  onPauseOrchestration,
  onResumeOrchestration,
  onCancelOrchestration,
}) => {
  const [followUp, setFollowUp] = useState('');
  const [showSystemDetails, setShowSystemDetails] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [isAttaching, setIsAttaching] = useState(false);
  const [feedbackRev, setFeedbackRev] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentWorkflow: WorkflowKind = activeCase.workflowKind || 'research';
  const workflowMeta = WORKFLOW_CATALOG[currentWorkflow];

  const stages = useMemo(
    () =>
      deriveReadableProgress({
        activeCase,
        isIngesting,
        isExtractingBatch,
        isOrchestrating,
      }),
    [activeCase, isIngesting, isExtractingBatch, isOrchestrating]
  );

  const liveSummary = useMemo(
    () => buildEpistemicSummaryFromCase(activeCase),
    [activeCase]
  );

  const matchedExperiences = useMemo(() => {
    void feedbackRev;
    return retrieveRelevantExperiences(
      activeCase.question || activeCase.title,
      currentWorkflow,
      3
    );
  }, [activeCase.question, activeCase.title, currentWorkflow, feedbackRev]);

  const latestTrajectory = useMemo(() => {
    void feedbackRev;
    const arch = loadCognitiveArchState();
    return arch.trajectories.find((t) => t.caseId === activeCase.id) || null;
  }, [activeCase.id, activeCase.updatedAt, feedbackRev]);

  const clarification = useMemo(() => {
    if (experienceMode !== 'guided') return null;
    if (!activeCase.question.trim()) return null;
    const res = classifyUserTask(
      activeCase.question,
      activeCase.docs.length,
      activeCase.docs.length
    );
    return res.needsClarification ? res : null;
  }, [activeCase.question, activeCase.docs.length, experienceMode]);

  const handleChangeWorkflow = (nextWf: WorkflowKind) => {
    const meta = WORKFLOW_CATALOG[nextWf];
    onUpdateCase((c) => ({
      ...c,
      workflowKind: nextWf,
      workflowRationale: `Switched workflow to ${meta.label}.`,
      audit: [
        {
          at: new Date().toISOString(),
          s: `Workflow changed to "${meta.label}"`,
        },
        ...c.audit,
      ].slice(0, 500),
    }));
    if (meta.directTab) {
      onNavigate(meta.directTab);
    }
  };

  const handleFollowUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = followUp.trim();
    if (!clean) return;

    const userMsg: ConversationalMessage = {
      id: `msg_${uid()}`,
      role: 'user',
      createdAt: new Date().toISOString(),
      workflow: currentWorkflow,
      text: clean,
    };

    const reply = answerFollowUpFromCase(activeCase, clean);
    onUpdateCase((c) => ({
      ...c,
      conversation: [...(c.conversation || []), userMsg, reply],
      audit: [
        { at: new Date().toISOString(), s: `Follow-up question checked: "${clean.slice(0, 80)}"` },
        ...c.audit,
      ].slice(0, 500),
    }));
    setFollowUp('');
  };

  const handleAttachMoreFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsAttaching(true);
    try {
      const res = await processFolderOrFiles(Array.from(files), activeCase.docs);
      if (res.docs.length > 0) {
        onUpdateCase((c) => ({
          ...c,
          docs: [...res.docs, ...c.docs],
          conversation: [
            ...(c.conversation || []),
            {
              id: `msg_${uid()}`,
              role: 'assistant',
              createdAt: new Date().toISOString(),
              workflow: currentWorkflow,
              attachmentNames: res.docs.map((d) => d.title),
              text: `Attached ${res.docs.length} document(s): ${res.docs.map((d) => d.title).join(', ')}. You can extract claims or ask a follow-up question about them.`,
              nextSteps: [
                { label: 'Analyse attached files', action: 'extract_docs' },
                { label: 'Inspect sources', action: 'open_sources' },
              ],
            },
          ],
          audit: [
            { at: new Date().toISOString(), s: `Attached ${res.docs.length} document(s) in conversation` },
            ...c.audit,
          ].slice(0, 500),
        }));
      }
    } finally {
      setIsAttaching(false);
      e.target.value = '';
    }
  };

  const handleNextStepAction = (
    action: NonNullable<ConversationalMessage['nextSteps']>[number]['action']
  ) => {
    if (action === 'open_sources') onNavigate('sources');
    else if (action === 'open_evidence') onNavigate('evidence');
    else if (action === 'open_chronology') onNavigate('chronology');
    else if (action === 'open_report') onNavigate('report');
    else if (action === 'open_education') onNavigate('education');
    else if (action === 'open_business') onNavigate('business_retail');
    else if (action === 'open_creation') onNavigate('apk');
    else if (action === 'extract_docs') void onExtractAllPending();
    else if (action === 'deepen_search') {
      void onRunAutomatedIngestion(
        activeCase.question || activeCase.title,
        ['impartial_news', 'academic', 'primary_records']
      );
    }
  };

  const handleExperienceVote = (experienceId: string, helpful: boolean) => {
    const updated = verifyExperienceFeedback(
      experienceId,
      helpful,
      helpful
        ? `Confirmed helpful on case "${activeCase.title}"`
        : `Flagged unhelpful on case "${activeCase.title}"`
    );
    if (updated) {
      setFeedbackRev((r) => r + 1);
      setFeedbackBanner(
        helpful
          ? 'Saved feedback: strategy marked verified in Experience Memory.'
          : 'Saved feedback: strategy demoted and will not be prioritized.'
      );
    }
  };

  const orchStatus = activeCase.orchestration?.status;

  return (
    <div className="max-w-4xl mx-auto space-y-5 py-1">
      {/* Top Task Header Strip */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#2962FF] min-h-[36px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="workflow-switcher" className="sr-only">
              Change workflow
            </label>
            <select
              id="workflow-switcher"
              value={currentWorkflow}
              onChange={(e) => handleChangeWorkflow(e.target.value as WorkflowKind)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] text-slate-800 dark:text-slate-200 min-h-[38px]"
            >
              {Object.values(WORKFLOW_CATALOG).map((wf) => (
                <option key={wf.id} value={wf.id}>
                  Workflow: {wf.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onSwitchToAdvancedWorkbench}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[38px]"
            >
              <Layers className="w-3.5 h-3.5 text-[#2962FF]" />
              <span>Advanced Workbench</span>
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white break-words">
            {activeCase.title}
          </h1>
          {activeCase.question && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words">
              {activeCase.question}
            </p>
          )}
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-2 pt-1">
            <span>{workflowMeta.label}</span>
            <span>·</span>
            <span>{activeCase.docs.length} source(s)</span>
            <span>·</span>
            <span>{activeCase.edges.length} claim(s)</span>
            {latestTrajectory?.evaluation ? (
              <>
                <span>·</span>
                <span>Quality {latestTrajectory.evaluation.overallScore}/100</span>
              </>
            ) : null}
          </div>
        </div>

        {experienceMode === 'guided' && activeCase.workflowRationale && (
          <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              Why this workflow:
            </span>{' '}
            {activeCase.workflowRationale}
          </div>
        )}

        {/* Guided mode: optional single clarifying check if task was ambiguous */}
        {clarification?.clarifyingQuestion && (
          <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 space-y-2 text-xs">
            <div className="font-semibold text-amber-900 dark:text-amber-200">
              Quick check: {clarification.clarifyingQuestion}
            </div>
            <div className="flex flex-wrap gap-2">
              {clarification.clarificationOptions.map((opt) => (
                <button
                  key={opt.workflow + opt.label}
                  type="button"
                  onClick={() => handleChangeWorkflow(opt.workflow)}
                  title={opt.hint}
                  className="px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-100 font-medium hover:border-[#2962FF] min-h-[40px]"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <CoordinationFlowchart
        compact
        prompt={activeCase.question || activeCase.title}
        attachedFilesCount={activeCase.docs.length}
        workflow={currentWorkflow}
        isRunning={isIngesting || isExtractingBatch || isOrchestrating}
        hasDocs={activeCase.docs.length > 0}
        hasClaims={activeCase.edges.length > 0}
        hasContradictions={activeCase.edges.some((e) => e.contra.length > 0 || e.st === 'contested')}
        onNavigate={onNavigate}
      />

      {/* Honest 5-Stage Progress */}
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            Progress
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isOrchestrating ? (
              <>
                <button
                  type="button"
                  onClick={onPauseOrchestration}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 min-h-[38px]"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={onCancelOrchestration}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 min-h-[38px]"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              </>
            ) : orchStatus === 'paused' || orchStatus === 'error' ? (
              <button
                type="button"
                onClick={() => void onResumeOrchestration()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2962FF] text-white min-h-[38px]"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Resume</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void onStartOrchestration(activeCase.question || activeCase.title)
                }
                disabled={!activeCase.question.trim() && activeCase.docs.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2962FF] text-[#2962FF] dark:text-[#60A5FA] hover:bg-[#2962FF]/10 disabled:opacity-45 min-h-[38px]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Run Full Verification</span>
              </button>
            )}
          </div>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          {stages.map((st) => {
            const Icon =
              st.state === 'done'
                ? CheckCircle2
                : st.state === 'active'
                ? Loader2
                : st.state === 'error'
                ? AlertTriangle
                : CircleDashed;
            return (
              <li
                key={st.id}
                className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                  st.state === 'active'
                    ? 'border-[#2962FF] bg-[#2962FF]/8 dark:bg-[#2962FF]/15'
                    : st.state === 'done'
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/15'
                    : st.state === 'error'
                    ? 'border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20'
                    : 'border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      st.state === 'done'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : st.state === 'active'
                        ? 'text-[#2962FF] animate-spin'
                        : st.state === 'error'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{st.label}</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {st.detail}
                </p>
              </li>
            );
          })}
        </ol>

        {/* Expandable Underlying Architecture, Trajectory & Experience Memory Inspector */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowSystemDetails((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#2962FF]"
          >
            {showSystemDetails ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            <span>
              {showSystemDetails
                ? 'Hide underlying systems & memory context'
                : 'Inspect underlying systems, memory hints & trajectory'}
            </span>
          </button>

          {showSystemDetails && (
            <div className="mt-3 p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-3 text-xs">
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Coordinated engines:
                </span>{' '}
                <span className="text-slate-600 dark:text-slate-300">
                  {workflowMeta.subsystemsLabel}
                </span>
              </div>

              {matchedExperiences.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Experience Memory matches (never treated as factual evidence):
                  </div>
                  {matchedExperiences.map(({ entry, trustLabel }) => (
                    <div
                      key={entry.id}
                      className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {entry.taskSummary}{' '}
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            · {trustLabel} · score {entry.qualityScore}/100
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {entry.strategyUsed}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleExperienceVote(entry.id, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-emerald-500"
                        >
                          <ThumbsUp className="w-3 h-3 text-emerald-600" />
                          <span>Helpful</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExperienceVote(entry.id, false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-red-500"
                        >
                          <ThumbsDown className="w-3 h-3 text-red-600" />
                          <span>Not helpful</span>
                        </button>
                      </div>
                    </div>
                  ))}
                  {feedbackBanner && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      {feedbackBanner}
                    </div>
                  )}
                </div>
              )}

              {latestTrajectory && (
                <div className="space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Latest Task Trajectory ({latestTrajectory.status}):
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    Steps: {latestTrajectory.budgetUsed.steps}/{latestTrajectory.budgetUsed.maxSteps} · Max depth: {latestTrajectory.budgetUsed.maxDepthReached}/{latestTrajectory.budgetUsed.maxDepthLimit} · Docs: {latestTrajectory.budgetUsed.docsCollected}
                    {latestTrajectory.evaluation
                      ? ` · Overall ${latestTrajectory.evaluation.overallScore}/100 (Evidence ${latestTrajectory.evaluation.evidenceDensityScore}, Falsification ${latestTrajectory.evaluation.falsificationCoverageScore})`
                      : ''}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Current Evidence-Grounded Response (Strict Epistemic Tier Separation) */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            What the evidence currently shows
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {liveSummary.directSummary}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {/* Tier 1: Verified */}
          <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/15 space-y-2">
            <div className="font-semibold text-emerald-900 dark:text-emerald-200">
              Verified information ({liveSummary.verified.length})
            </div>
            {liveSummary.verified.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">
                No claims are human-approved &amp; primary-verified yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {liveSummary.verified.map((v, i) => (
                  <li key={i} className="space-y-0.5 text-slate-800 dark:text-slate-200">
                    <div className="font-medium">{v.statement}</div>
                    {v.quote && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 italic">
                        &ldquo;{v.quote.slice(0, 180)}&rdquo;
                      </div>
                    )}
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {v.sourceTitle}
                      {v.pageNumber ? ` · p.${v.pageNumber}` : ''} · Grade {v.grade}/7
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Tier 2: Evidence-supported conclusions */}
          <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-2">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Evidence-supported findings ({liveSummary.supportedConclusions.length})
            </div>
            {liveSummary.supportedConclusions.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">
                Attach files or run verification to extract sourced findings.
              </p>
            ) : (
              <ul className="space-y-2">
                {liveSummary.supportedConclusions.slice(0, 6).map((sc, i) => (
                  <li key={i} className="space-y-0.5 text-slate-800 dark:text-slate-200">
                    <div>{sc.statement}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sources: {sc.sources.join(', ') || 'Workspace'} · Grade {sc.grade}/7
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Tier 3: Inferences & Possible explanations */}
          <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/15 space-y-2">
            <div className="font-semibold text-amber-900 dark:text-amber-200">
              Inferences &amp; alternative explanations ({liveSummary.inferences.length + liveSummary.possibleExplanations.length})
            </div>
            {liveSummary.inferences.length === 0 && liveSummary.possibleExplanations.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">
                No tentative inferences or alternatives recorded yet.
              </p>
            ) : (
              <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                {liveSummary.inferences.slice(0, 4).map((inf, i) => (
                  <li key={`inf_${i}`}>
                    <span className="font-medium">{inf.statement}</span> — {inf.basis}
                  </li>
                ))}
                {liveSummary.possibleExplanations.slice(0, 4).map((alt, i) => (
                  <li key={`alt_${i}`}>Alternative explanation: {alt}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Tier 4: Contradictions, Speculation & Unknowns */}
          <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-2">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Contradictions, speculation &amp; unknowns
            </div>
            <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
              {liveSummary.contradictions.slice(0, 4).map((c, i) => (
                <li key={`ct_${i}`} className="text-red-700 dark:text-red-300">
                  Contradiction: {c}
                </li>
              ))}
              {liveSummary.speculation.slice(0, 3).map((sp, i) => (
                <li key={`sp_${i}`}>Unverified / speculative: {sp}</li>
              ))}
              {liveSummary.unknowns.slice(0, 4).map((u, i) => (
                <li key={`uk_${i}`}>Unknown: {u}</li>
              ))}
              {liveSummary.limitations.slice(0, 2).map((l, i) => (
                <li key={`lm_${i}`} className="text-slate-500 dark:text-slate-400">
                  Limit: {l}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          AI summaries and keyword matches help locate material, but are never proof. Open a cited source or Evidence Line to confirm.
        </p>

        {/* Concrete Next-Step Shortcuts */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('sources')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] min-h-[40px]"
          >
            <span>Inspect Sources ({activeCase.docs.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('evidence')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] min-h-[40px]"
          >
            <span>Review Claims ({activeCase.edges.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('chronology')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] min-h-[40px]"
          >
            <span>Timeline &amp; Squeeze Through</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] min-h-[40px]"
          >
            <span>Export Report</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Multi-turn Conversation History & Follow-up Input */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Ask a follow-up or attach more files
        </h2>

        {(activeCase.conversation || []).length > 0 && (
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {(activeCase.conversation || []).map((msg) => (
              <div
                key={msg.id}
                className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                  msg.role === 'user'
                    ? 'border-[#2962FF]/30 bg-[#2962FF]/8 dark:bg-[#2962FF]/15 ml-4 sm:ml-10'
                    : 'border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] mr-4 sm:mr-10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {msg.role === 'user' ? 'You' : 'SCAVENGER'}
                  </span>
                  <span className="font-mono">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {msg.text}
                </p>
                {msg.attachmentNames && msg.attachmentNames.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {msg.attachmentNames.map((attName, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#E2E8F0] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]"
                      >
                        <FileText className="w-3 h-3 text-[#2962FF]" />
                        {attName}
                      </span>
                    ))}
                  </div>
                )}
                {msg.evidenceSummary && msg.evidenceSummary.supportedConclusions.length > 0 && (
                  <ul className="space-y-1 pt-1 border-t border-[#E2E8F0] dark:border-[#2A2E39] text-[11px] text-slate-700 dark:text-slate-300">
                    {msg.evidenceSummary.supportedConclusions.slice(0, 3).map((s, idx) => (
                      <li key={idx}>
                        &ldquo;{s.statement}&rdquo; — {s.sources.join(', ')}
                      </li>
                    ))}
                  </ul>
                )}
                {msg.nextSteps && msg.nextSteps.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.nextSteps.map((ns, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleNextStepAction(ns.action)}
                        className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] hover:border-[#2962FF]"
                      >
                        {ns.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleFollowUpSubmit} className="flex flex-col sm:flex-row gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.md,.csv,.json,.docx,.pptx,.xlsx,.zip,.html,.htm,.rtf"
            onChange={(e) => void handleAttachMoreFiles(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isAttaching}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[44px] shrink-0"
          >
            <Paperclip className="w-3.5 h-3.5 text-[#2962FF]" />
            <span>{isAttaching ? 'Reading...' : 'Attach'}</span>
          </button>

          <input
            type="text"
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            placeholder="Ask a follow-up question against your sources..."
            className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2962FF] min-h-[44px]"
          />

          <button
            type="submit"
            disabled={!followUp.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] disabled:opacity-45 min-h-[44px] shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>

          <button
            type="button"
            disabled={isIngesting || !activeCase.question.trim()}
            onClick={() =>
              void onRunAutomatedIngestion(
                followUp.trim() || activeCase.question,
                ['impartial_news', 'academic', 'primary_records']
              )
            }
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] disabled:opacity-45 min-h-[44px] shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-[#2962FF]" />
            <span>{isIngesting ? 'Searching...' : 'Search Public Sources'}</span>
          </button>
        </form>
      </section>
    </div>
  );
};
