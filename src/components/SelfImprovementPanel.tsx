import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Code2,
  Download,
  ExternalLink,
  FileJson,
  GitBranch,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
} from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import {
  listPackSnapshots,
  STARTER_PACK_EXAMPLES,
  type CustomImprovementSpec,
  type DeclarativePack,
} from '../lib/declarativePacks.ts';
import {
  approveAndApplyUpgrade,
  clearHostEvents,
  exportExperienceGraphBundle,
  generateImprovementProposal,
  getCausalLineage,
  getSiblingRecords,
  importExperienceGraphBundle,
  listHostEvents,
  listUpgradeRecords,
  monitorAppliedUpgrades,
  observeHostEvent,
  queryExperienceGraph,
  recordUserFeedbackOnUpgrade,
  rejectUpgrade,
  rollbackUpgradeViaCentre,
  runFullSingleCycleForQuestion,
  runStagedTestPlan,
  scanHostForImprovementQuestions,
  submitUpgradeToCentre,
  toCanonicalUpgradeJson,
  type ExplorationQuestion,
  type HostEventRecord,
  type UpgradeKind,
  type UpgradeRecord,
  type UpgradeRisk,
  type UpgradeStatus,
  type UpgradeTriggerType,
} from '../lib/selfImprovementGraph.ts';

interface SelfImprovementPanelProps {
  activeCase: InvestigationCase;
  packs: DeclarativePack[];
  customSpecs: CustomImprovementSpec[];
  onRecordAuditNote: (note: string) => void;
  onPacksChanged?: () => void;
}

export const SelfImprovementPanel: React.FC<SelfImprovementPanelProps> = ({
  activeCase,
  packs,
  customSpecs,
  onRecordAuditNote,
  onPacksChanged,
}) => {
  const [records, setRecords] = useState<UpgradeRecord[]>(() => listUpgradeRecords());
  const [hostEvents, setHostEvents] = useState<HostEventRecord[]>(() => listHostEvents());
  const [snapshotsCount, setSnapshotsCount] = useState<number>(() => listPackSnapshots().length);

  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<UpgradeStatus | 'all'>('all');
  const [kindFilter, setKindFilter] = useState<UpgradeKind | 'all'>('all');
  const [riskFilter, setRiskFilter] = useState<UpgradeRisk | 'all'>('all');

  const [expandedJsonId, setExpandedJsonId] = useState<string | null>(null);
  const [expandedLineageId, setExpandedLineageId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedsMinimized, setFeedsMinimized] = useState(false);
  const [expandedFeedRepos, setExpandedFeedRepos] = useState<Record<string, boolean>>({});
  const importGraphRef = React.useRef<HTMLInputElement | null>(null);

  // Manual observation / correction form
  const [showManualForm, setShowManualForm] = useState(false);
  const [obsType, setObsType] = useState<UpgradeTriggerType>('user_correction');
  const [obsSource, setObsSource] = useState('upgrade_centre:rules');
  const [obsSummary, setObsSummary] = useState('');
  const [obsExpected, setObsExpected] = useState('');
  const [obsKind, setObsKind] = useState<UpgradeKind>('rule');

  const refreshState = () => {
    setRecords(listUpgradeRecords());
    setHostEvents(listHostEvents());
    setSnapshotsCount(listPackSnapshots().length);
  };

  useEffect(() => {
    const onGraphUpdated = () => refreshState();
    const onPacksUpdated = () => setSnapshotsCount(listPackSnapshots().length);
    window.addEventListener('scav-experience-graph-updated', onGraphUpdated);
    window.addEventListener('scavenger-packs-updated', onPacksUpdated);
    return () => {
      window.removeEventListener('scav-experience-graph-updated', onGraphUpdated);
      window.removeEventListener('scavenger-packs-updated', onPacksUpdated);
    };
  }, []);

  const explorationQuestions = useMemo(
    () => scanHostForImprovementQuestions(activeCase, packs, customSpecs),
    [activeCase, packs, customSpecs, hostEvents, records]
  );

  const filteredRecords = useMemo(
    () =>
      queryExperienceGraph({
        search: searchQuery,
        status: statusFilter,
        kind: kindFilter,
        risk: riskFilter,
      }),
    [records, searchQuery, statusFilter, kindFilter, riskFilter]
  );

  const stats = useMemo(() => {
    const awaiting = records.filter((r) => r.result.status === 'awaiting_approval').length;
    const applied = records.filter((r) => r.result.status === 'applied').length;
    const rolledBack = records.filter((r) => r.result.status === 'rolled_back').length;
    const lessons = records.filter((r) => r.memory_update.should_remember).length;
    return {
      events: hostEvents.length,
      total: records.length,
      awaiting,
      applied,
      rolledBack,
      lessons,
    };
  }, [records, hostEvents]);

  const gateAndActiveRecords = useMemo(
    () =>
      records.filter((r) =>
        ['pending', 'tested', 'awaiting_approval', 'applied'].includes(r.result.status)
      ),
    [records]
  );

  const downloadJson = (obj: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async (rec: UpgradeRecord) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(toCanonicalUpgradeJson(rec), null, 2));
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setNotice({ tone: 'warn', text: 'Clipboard blocked by browser; use Export Graph JSON.' });
    }
  };

  const handleProposeQuestion = (q: ExplorationQuestion, runFull: boolean) => {
    try {
      if (runFull) {
        const res = runFullSingleCycleForQuestion(q);
        refreshState();
        onPacksChanged?.();
        onRecordAuditNote(`[Nervous Loop] ${res.id} -> ${res.result.status} (${res.upgrade_request.target})`);
        setNotice({
          tone: res.result.status === 'rejected' ? 'warn' : 'ok',
          text: `${res.id} completed stages (${res.result.status})${
            res.result.rollback_to ? ` · rollback_to ${res.result.rollback_to}` : ''
          }.`,
        });
      } else {
        const draft = generateImprovementProposal({
          triggerType: q.triggerType,
          source: q.source,
          summary: q.summary,
          evidence_ref: q.evidence_ref,
          preferredKind: q.suggestedKind,
          preferredTarget: q.suggestedTarget,
        });
        refreshState();
        setNotice({
          tone: 'ok',
          text: `Proposed ${draft.id} (${draft.upgrade_request.kind} · risk=${draft.hypothesis.risk}). Run 4-stage tests before submitting.`,
        });
      }
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Could not create improvement proposal.' });
    }
  };

  const handleLogManualObservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsSummary.trim()) return;
    const ev = observeHostEvent({
      type: obsType,
      source: obsSource.trim() || 'manual_operator',
      summary: obsSummary.trim(),
      expected: obsExpected.trim() || undefined,
      evidence_ref: `operator_note:${new Date().toISOString()}`,
    });
    const draft = generateImprovementProposal({
      triggerType: obsType,
      source: ev.source,
      summary: ev.summary,
      expected: ev.expected,
      evidence_ref: ev.evidence_ref,
      causedByEventId: ev.id,
      preferredKind: obsKind,
    });
    const tested = runStagedTestPlan(draft.id);
    const submitted = submitUpgradeToCentre(tested.id);
    setObsSummary('');
    setObsExpected('');
    setShowManualForm(false);
    refreshState();
    onPacksChanged?.();
    onRecordAuditNote(`[Host Observation -> ${submitted.id}] ${submitted.upgrade_request.target} (${submitted.result.status})`);
    setNotice({
      tone: submitted.result.status === 'rejected' ? 'warn' : 'ok',
      text: `Logged observation, ran 4-stage tests, and updated ${submitted.id} -> ${submitted.result.status}.`,
    });
  };

  const handleRunStages = (rec: UpgradeRecord) => {
    try {
      const next = runStagedTestPlan(rec.id);
      const submitted = next.graph.staged_validation?.overall_passed
        ? submitUpgradeToCentre(next.id)
        : next;
      refreshState();
      onPacksChanged?.();
      setNotice({
        tone: submitted.result.status === 'rejected' ? 'warn' : 'ok',
        text: `${submitted.id} staged tests ${submitted.graph.staged_validation?.overall_passed ? 'passed' : 'failed'} -> ${submitted.result.status}.`,
      });
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Staged validation failed.' });
    }
  };

  const handleApproveAndApply = (rec: UpgradeRecord) => {
    try {
      const applied = approveAndApplyUpgrade(rec.id);
      refreshState();
      onPacksChanged?.();
      onRecordAuditNote(`[Upgrade Centre Approved] ${applied.id} -> ${applied.result.upgrade_id} (rollback_to=${applied.result.rollback_to})`);
      setNotice({
        tone: 'ok',
        text: `Applied ${applied.id} via Upgrade Centre (${applied.result.upgrade_id}). Rollback checkpoint: ${applied.result.rollback_to}.`,
      });
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Failed to apply upgrade.' });
    }
  };

  const handleReject = (rec: UpgradeRecord) => {
    const rejected = rejectUpgrade(rec.id, 'Rejected at Upgrade Centre approval gate.');
    refreshState();
    onRecordAuditNote(`[Upgrade Centre Rejected] ${rejected.id}`);
    setNotice({ tone: 'warn', text: `Rejected ${rejected.id} and stored lesson.` });
  };

  const handleRollback = (rec: UpgradeRecord) => {
    try {
      const rolled = rollbackUpgradeViaCentre(
        rec.id,
        'Operator triggered Upgrade Centre rollback after post-apply review.'
      );
      refreshState();
      onPacksChanged?.();
      onRecordAuditNote(`[Upgrade Centre Rollback] ${rolled.id} reverted to ${rolled.result.rollback_to}`);
      setNotice({
        tone: 'warn',
        text: `Rolled back ${rolled.id} to snapshot ${rolled.result.rollback_to} and saved lesson.`,
      });
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Rollback failed.' });
    }
  };

  const handleFeedback = (rec: UpgradeRecord, fb: 'helpful' | 'worse') => {
    const updated = recordUserFeedbackOnUpgrade(rec.id, fb);
    refreshState();
    onPacksChanged?.();
    onRecordAuditNote(`[Upgrade Feedback: ${fb}] ${updated.id} -> ${updated.result.status}`);
    setNotice({
      tone: fb === 'helpful' ? 'ok' : 'warn',
      text:
        fb === 'helpful'
          ? `Lesson confirmed for ${updated.id} (reward_delta +${updated.graph.attribution.reward_delta.toFixed(2)}).`
          : `Marked worse: ${updated.id} moved to ${updated.result.status} with lesson recorded.`,
    });
  };

  const handleRunMonitor = () => {
    const res = monitorAppliedUpgrades(true);
    refreshState();
    onPacksChanged?.();
    if (res.rolledBackIds.length > 0) {
      onRecordAuditNote(`[Monitor Auto-Rollback] Reverted ${res.rolledBackIds.join(', ')}`);
      setNotice({
        tone: 'warn',
        text: `Monitor checked ${res.checked} active upgrade(s): auto-rolled back ${res.rolledBackIds.length} due to post-apply failure(s).`,
      });
    } else {
      setNotice({
        tone: 'ok',
        text: `Monitor checked ${res.checked} active upgrade(s): ${res.improvedIds.length} healthy with zero post-apply regressions.`,
      });
    }
  };

  const statusTextColor = (st: UpgradeStatus) => {
    if (st === 'applied') return 'text-emerald-700 dark:text-emerald-400';
    if (st === 'awaiting_approval') return 'text-amber-700 dark:text-amber-400';
    if (st === 'rolled_back' || st === 'rejected') return 'text-red-700 dark:text-red-400';
    return 'text-blue-700 dark:text-blue-400';
  };

  return (
    <section className="space-y-6 text-xs">
      {/* 1. Closed-Loop Header & Controls */}
      <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-blue-600" />
              Experience Graph &amp; Self-Improvement Loop
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400 leading-relaxed">
              Observe host events · propose allowlisted <code className="font-mono">upg_...</code> JSON records · run 4-stage validation (preflight, prevalidation, probe, staged) · submit through Upgrade Centre gate with snapshot rollback · store verified lessons in a queryable causal graph.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {showManualForm ? 'Close Observation Form' : 'Log Observation / Correction'}
            </button>
            <button
              type="button"
              onClick={handleRunMonitor}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5" />
              Monitor &amp; Auto-Check
            </button>
            <button
              type="button"
              onClick={() =>
                downloadJson(
                  exportExperienceGraphBundle(),
                  `scav-experience-graph-${new Date().toISOString().slice(0, 10)}.json`
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Graph JSON
            </button>
            <button
              type="button"
              onClick={() => importGraphRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Graph JSON
            </button>
            <input
              ref={importGraphRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const res = importExperienceGraphBundle(await file.text());
                  refreshState();
                  onRecordAuditNote(`[Experience Graph] Imported ${res.importedCount} record(s)`);
                  setNotice({
                    tone: 'ok',
                    text: `Imported ${res.importedCount} Experience Graph record(s) with secret scrubbing applied.`,
                  });
                } catch (err: any) {
                  setNotice({ tone: 'err', text: err?.message || 'Could not import Experience Graph JSON.' });
                }
              }}
            />
            <button
              type="button"
              onClick={() =>
                downloadJson(
                  STARTER_PACK_EXAMPLES['nervous-system'],
                  'scav-nervous-system-skill-pack.json'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5" />
              Export Skill Module
            </button>
          </div>
        </div>

        {/* Tabular Summary Strip (Zero pills, flat hairline metrics) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-stone-200 dark:border-zinc-800">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">Host Events</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-stone-900 dark:text-zinc-100">{stats.events}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">Graph Records</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-stone-900 dark:text-zinc-100">{stats.total}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">Approval Gate</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400">{stats.awaiting}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">Applied</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{stats.applied}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">Rolled Back</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-red-700 dark:text-red-400">{stats.rolledBack}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">Pack Snapshots</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-stone-900 dark:text-zinc-100">{snapshotsCount}</div>
          </div>
        </div>

        {/* Research Repositories & Academic Preprints Feed */}
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/20 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Autonomous Self-Improvement &amp; Machine Learning Feeds
              </div>
              {!feedsMinimized && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  Tap any repository card to expand its Field, copy the Exact Prompt, or open its pre-filled search.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
              {!feedsMinimized && (
                <button
                  type="button"
                  onClick={() => {
                    const allOpen = ['arxiv', 'pwc', 's2', 'hf', 'distill', 'openalex'].every(
                      (k) => expandedFeedRepos[k]
                    );
                    setExpandedFeedRepos(
                      allOpen
                        ? {}
                        : { arxiv: true, pwc: true, s2: true, hf: true, distill: true, openalex: true }
                    );
                  }}
                  className="text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:underline px-1.5 py-1"
                >
                  {['arxiv', 'pwc', 's2', 'hf', 'distill', 'openalex'].every(
                    (k) => expandedFeedRepos[k]
                  )
                    ? 'Minimize all'
                    : 'Expand all'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setFeedsMinimized((v) => !v)}
                aria-expanded={!feedsMinimized}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#1E222D] text-blue-800 dark:text-blue-200"
              >
                {feedsMinimized ? (
                  <>
                    Expand <ChevronDown className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Minimize <ChevronUp className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {!feedsMinimized && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
              {[
                {
                  id: 'arxiv',
                  name: 'arXiv.org',
                  tag: 'AI & Math Preprints',
                  field: 'cs.CL (Claim Verification & NLP)',
                  prompt:
                    'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction OR framing))',
                  url:
                    'https://arxiv.org/search/?query=' +
                    encodeURIComponent(
                      'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction OR framing))'
                    ) +
                    '&searchtype=all',
                  desc: 'Open repository for ML, computational linguistics, economics, and statistics preprints.',
                },
                {
                  id: 'pwc',
                  name: 'Papers With Code',
                  tag: 'ML Code & Benchmarks',
                  field: 'NLP / Fact Verification Tasks',
                  prompt: 'fact verification evidence retrieval',
                  url: 'https://paperswithcode.com/search?q=fact+verification+evidence+retrieval',
                  desc: 'Scientific papers linked with open repositories and evaluation benchmarks.',
                },
                {
                  id: 's2',
                  name: 'Semantic Scholar',
                  tag: 'AI Research Index',
                  field: 'Computer Science / Economics',
                  prompt: 'evidence retrieval fact checking contradiction detection',
                  url:
                    'https://www.semanticscholar.org/search?q=' +
                    encodeURIComponent('evidence retrieval fact checking contradiction detection'),
                  desc: 'Scholarly discovery engine by AI2 with TL;DR summaries and citation graphs.',
                },
                {
                  id: 'hf',
                  name: 'Hugging Face Daily Papers',
                  tag: 'Trending Models',
                  field: 'Daily Foundation Model Papers',
                  prompt: 'verification reasoning grounding',
                  url: 'https://huggingface.co/papers?q=verification+reasoning+grounding',
                  desc: 'Community-curated daily highlights of open models and reasoning papers.',
                },
                {
                  id: 'distill',
                  name: 'Distill.pub',
                  tag: 'Visual Machine Learning',
                  field: 'Interpretability & Optimization',
                  prompt: 'attention attribution interpretability',
                  url: 'https://distill.pub/',
                  desc: 'Peer-reviewed interactive visual explanations of optimization and attribution.',
                },
                {
                  id: 'openalex',
                  name: 'OpenAlex',
                  tag: 'Global Scholarly Catalog',
                  field: 'Works · Policy & Procurement',
                  prompt: 'public procurement beneficial ownership lobbying conflict of interest',
                  url:
                    'https://openalex.org/works?filter=default.search:' +
                    encodeURIComponent(
                      'public procurement beneficial ownership lobbying conflict of interest'
                    ),
                  desc: '250M+ cross-disciplinary academic works, citation graphs, and abstracts.',
                },
              ].map((repo) => {
                const isOpen = Boolean(expandedFeedRepos[repo.id]);
                const copyKey = `repo_${repo.id}`;
                return (
                  <div
                    key={repo.id}
                    className="rounded-lg border border-blue-200/80 dark:border-blue-900/50 bg-white dark:bg-[#1E222D] overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedFeedRepos((p) => ({ ...p, [repo.id]: !p[repo.id] }))
                      }
                      aria-expanded={isOpen}
                      className="w-full p-2.5 text-left flex items-start justify-between gap-2 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {repo.name}
                        </div>
                        <div className="text-[10px] font-mono text-blue-600 dark:text-blue-400">
                          {repo.tag}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 dark:text-slate-400 shrink-0 mt-0.5">
                        {isOpen ? 'Minimize' : 'Expand'}
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-2.5 pb-2.5 pt-1.5 border-t border-slate-100 dark:border-zinc-800 space-y-2 text-[11px]">
                        <p className="text-slate-500 dark:text-slate-400 leading-normal">
                          {repo.desc}
                        </p>
                        <div className="text-slate-700 dark:text-slate-300">
                          <span className="font-semibold">Field:</span> {repo.field}
                        </div>
                        <div className="p-2 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] font-mono-tabular text-[10px] text-slate-800 dark:text-slate-200 break-words">
                          {repo.prompt}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(repo.prompt).catch(() => {});
                              setCopiedId(copyKey);
                              window.setTimeout(() => setCopiedId(null), 1800);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-slate-200 hover:border-blue-500"
                          >
                            {copiedId === copyKey ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Clipboard className="w-3 h-3" /> Copy prompt
                              </>
                            )}
                          </button>
                          <a
                            href={repo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600 text-white font-medium hover:bg-blue-700"
                          >
                            Open search <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {notice && (
          <div
            className={`p-3 rounded-md border flex items-center justify-between gap-2 ${
              notice.tone === 'ok'
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                : notice.tone === 'warn'
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200'
                : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/20 text-red-900 dark:text-red-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {showManualForm && (
          <form onSubmit={handleLogManualObservation} className="pt-4 border-t border-stone-200 dark:border-zinc-800 space-y-3">
            <div className="font-semibold text-stone-900 dark:text-zinc-100">
              Record Host Event / Correction -&gt; Run Staged Proposal
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Trigger Type</label>
                <select
                  value={obsType}
                  onChange={(e) => setObsType(e.target.value as UpgradeTriggerType)}
                  className="w-full px-2.5 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="user_correction">user_correction</option>
                  <option value="failure">failure</option>
                  <option value="latency">latency</option>
                  <option value="gap">gap</option>
                  <option value="contradiction">contradiction</option>
                </select>
              </div>
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Host Source</label>
                <input
                  value={obsSource}
                  onChange={(e) => setObsSource(e.target.value)}
                  placeholder="e.g. forager:folder_import"
                  className="w-full px-2.5 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Upgrade Kind (Allowlist)</label>
                <select
                  value={obsKind}
                  onChange={(e) => setObsKind(e.target.value as UpgradeKind)}
                  className="w-full px-2.5 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="rule">rule (checklist/framework)</option>
                  <option value="prompt">prompt (template guard)</option>
                  <option value="config">config (resilience pack)</option>
                  <option value="skill">skill (connector/protocol)</option>
                  <option value="code">code (flagged for approval gate)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">What happened (secrets scrubbed automatically)</label>
                <textarea
                  rows={2}
                  value={obsSummary}
                  onChange={(e) => setObsSummary(e.target.value)}
                  placeholder="Describe failure, correction, or gap observed..."
                  className="w-full px-2.5 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Expected behavior</label>
                <textarea
                  rows={2}
                  value={obsExpected}
                  onChange={(e) => setObsExpected(e.target.value)}
                  placeholder="Describe desired verifiable behavior..."
                  className="w-full px-2.5 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!obsSummary.trim()}
                className="px-4 py-2 bg-blue-700 text-white font-semibold rounded-md hover:bg-blue-800 disabled:opacity-45"
              >
                Create Record &amp; Run 4-Stage Validation
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2. AgentEvolver Self-Questioning & Observed Host Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              Self-Questioning Queue ({explorationQuestions.length})
            </h3>
            <span className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
              AgentEvolver
            </span>
          </div>
          {explorationQuestions.length === 0 ? (
            <p className="text-stone-500 dark:text-zinc-400 py-2">
              No unresolved diagnosis gaps or unprocessed host events right now.
            </p>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-zinc-800 max-h-80 overflow-y-auto">
              {explorationQuestions.map((q) => (
                <div key={q.id} className="py-2.5 space-y-1.5">
                  <div className="font-medium text-stone-900 dark:text-zinc-100">{q.question}</div>
                  <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                    TRIGGER: {q.triggerType.toUpperCase()} · KIND: {q.suggestedKind.toUpperCase()} · TARGET: {q.suggestedTarget}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleProposeQuestion(q, true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded font-semibold hover:opacity-90"
                    >
                      <Play className="w-3 h-3" />
                      Propose + Stage-Test + Submit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleProposeQuestion(q, false)}
                      className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                    >
                      Draft Only
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              Observed Host Event Stream ({hostEvents.length})
            </h3>
            {hostEvents.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearHostEvents();
                  refreshState();
                }}
                className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-red-600"
              >
                <Trash2 className="w-3 h-3" />
                Clear Log
              </button>
            )}
          </div>
          {hostEvents.length === 0 ? (
            <p className="text-stone-500 dark:text-zinc-400 py-2">
              Observer hook is active for Folder/ZIP imports, connectors, runtime errors, and manual corrections.
            </p>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-zinc-800 max-h-80 overflow-y-auto">
              {hostEvents.slice(0, 20).map((ev) => (
                <div key={ev.id} className="py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-stone-500 dark:text-zinc-400">
                    <span>
                      {ev.type.toUpperCase()} · {ev.source}
                    </span>
                    <span className="tabular-nums">{new Date(ev.at).toLocaleTimeString()}</span>
                  </div>
                  <div className="text-stone-800 dark:text-zinc-200">{ev.summary}</div>
                  {ev.processedUpgradeId && (
                    <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                      Linked -&gt; {ev.processedUpgradeId}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Upgrade Centre Gate, Staged Validation & Active Rollback Queue */}
      <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Upgrade Centre Gate, Staged Tests &amp; Active Rollback Monitor ({gateAndActiveRecords.length})
          </h3>
          <span className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
            Generator &amp; Applier strictly separated · Approval required for medium/high risk or code
          </span>
        </div>

        {gateAndActiveRecords.length === 0 ? (
          <p className="text-stone-500 dark:text-zinc-400 py-2">
            No pending, awaiting-approval, or applied records yet. Pick a question above or log an observation to start a closed loop.
          </p>
        ) : (
          <div className="divide-y divide-stone-200 dark:divide-zinc-800">
            {gateAndActiveRecords.map((rec) => {
              const sv = rec.graph.staged_validation;
              return (
                <div key={rec.id} className="py-3.5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-mono text-[11px] uppercase tracking-wide flex flex-wrap gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-stone-900 dark:text-zinc-100">{rec.id}</span>
                        <span className={`font-semibold ${statusTextColor(rec.result.status)}`}>
                          STATUS: {rec.result.status}
                        </span>
                        <span className="text-stone-500 dark:text-zinc-400">
                          KIND: {rec.upgrade_request.kind} · RISK: {rec.hypothesis.risk} · CONF: {rec.observation.confidence.toFixed(2)}
                        </span>
                      </div>
                      <div className="font-medium text-stone-900 dark:text-zinc-100">
                        {rec.upgrade_request.target} — {rec.upgrade_request.change}
                      </div>
                      <div className="text-stone-600 dark:text-zinc-400">
                        Cause: {rec.hypothesis.cause}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {rec.result.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleRunStages(rec)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-700 text-white font-semibold rounded hover:bg-blue-800"
                        >
                          <Play className="w-3 h-3" />
                          Run 4-Stage Tests
                        </button>
                      )}
                      {(rec.result.status === 'tested' || rec.result.status === 'awaiting_approval') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApproveAndApply(rec)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white font-semibold rounded hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Approve &amp; Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(rec)}
                            className="px-2.5 py-1.5 border border-stone-300 dark:border-zinc-700 text-red-700 dark:text-red-400 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {rec.result.status === 'applied' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleFeedback(rec, 'helpful')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-emerald-400 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-medium"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            Helpful
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRollback(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-400 dark:border-red-700 text-red-700 dark:text-red-300 rounded hover:bg-red-50 dark:hover:bg-red-950/30 font-semibold"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Rollback via Upgrade Centre
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Self-navigating causal context & 4-stage validation */}
                  {(rec.graph.parent_id || rec.graph.reused_lessons.length > 0 || sv || rec.result.rollback_to) && (
                    <div className="text-[11px] font-mono text-stone-600 dark:text-zinc-400 space-y-1 pt-1">
                      {sv && (
                        <div>
                          STAGES: preflight={sv.preflight.passed ? 'PASS' : 'FAIL'} · prevalidation={sv.prevalidation.passed ? 'PASS' : 'FAIL'} · probe={sv.probe.passed ? 'PASS' : 'FAIL'} · staged={sv.staged.passed ? 'PASS' : 'FAIL'}
                        </div>
                      )}
                      {(rec.graph.parent_id || rec.graph.reused_lessons.length > 0) && (
                        <div>
                          LINEAGE: parent={rec.graph.parent_id || 'root'} · siblings={rec.graph.sibling_ids.length} · reused_lessons={rec.graph.reused_lessons.length}
                        </div>
                      )}
                      {rec.result.rollback_to && (
                        <div>
                          UPGRADE_ID: {rec.result.upgrade_id} · ROLLBACK_TO: {rec.result.rollback_to} · REWARD_DELTA: {rec.graph.attribution.reward_delta >= 0 ? '+' : ''}{rec.graph.attribution.reward_delta.toFixed(2)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Queryable Experience Graph Explorer (Trellis JSON Ledger) */}
      <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Code2 className="w-4 h-4 text-blue-600" />
              Queryable Experience Graph Ledger ({filteredRecords.length} of {records.length})
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Query causal lineage, sibling outcomes, evidence references, reward attributions, and canonical <code className="font-mono">upg_...</code> JSON records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Query target, lesson, cause..."
                className="pl-8 pr-3 py-1.5 w-48 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              <option value="all">All statuses</option>
              <option value="pending">pending</option>
              <option value="tested">tested</option>
              <option value="awaiting_approval">awaiting_approval</option>
              <option value="applied">applied</option>
              <option value="rolled_back">rolled_back</option>
              <option value="rejected">rejected</option>
            </select>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as any)}
              className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              <option value="all">All kinds</option>
              <option value="config">config</option>
              <option value="prompt">prompt</option>
              <option value="rule">rule</option>
              <option value="skill">skill</option>
              <option value="code">code</option>
            </select>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as any)}
              className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              <option value="all">All risks</option>
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
            </select>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <p className="text-stone-500 dark:text-zinc-400 py-2">
            No matching Experience Graph records found.
          </p>
        ) : (
          <div className="divide-y divide-stone-200 dark:divide-zinc-800">
            {filteredRecords.map((rec) => {
              const showJson = expandedJsonId === rec.id;
              const showLineage = expandedLineageId === rec.id;
              const lineage = showLineage ? getCausalLineage(rec.id) : [];
              const siblings = showLineage ? getSiblingRecords(rec.id) : [];
              return (
                <div key={rec.id} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-mono text-[11px] flex flex-wrap gap-x-2">
                        <span className="font-semibold text-stone-900 dark:text-zinc-100">{rec.id}</span>
                        <span className={`font-semibold uppercase ${statusTextColor(rec.result.status)}`}>
                          {rec.result.status}
                        </span>
                        <span className="text-stone-500 dark:text-zinc-400">
                          {rec.upgrade_request.kind} · {rec.hypothesis.risk} risk · {new Date(rec.created_at).toLocaleString()}
                        </span>
                      </div>
                      <div className="font-medium text-stone-900 dark:text-zinc-100">
                        {rec.upgrade_request.target} — {rec.trigger.summary}
                      </div>
                      <div className="text-stone-600 dark:text-zinc-400">
                        Lesson ({rec.memory_update.should_remember ? 'stored' : 'pending'}): {rec.memory_update.lesson}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {rec.result.status === 'applied' && (
                        <button
                          type="button"
                          onClick={() => handleFeedback(rec, 'worse')}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:text-red-600"
                        >
                          <ThumbsDown className="w-3 h-3" />
                          Report Regression
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedLineageId(showLineage ? null : rec.id)}
                        className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                      >
                        {showLineage ? 'Hide Lineage' : 'Lineage & Attribution'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedJsonId(showJson ? null : rec.id)}
                        className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                      >
                        {showJson ? 'Hide JSON' : 'Inspect JSON'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyJson(rec)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                      >
                        {copiedId === rec.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Clipboard className="w-3 h-3" />}
                        {copiedId === rec.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  {showLineage && (
                    <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded space-y-1.5 text-[11px] font-mono">
                      <div>
                        ATTRIBUTION: state=({rec.graph.attribution.host_state}) · action={rec.graph.attribution.action_taken} · baseline_failures={rec.graph.attribution.baseline_failures} · post_failures={rec.graph.attribution.post_failures} · reward_delta={rec.graph.attribution.reward_delta >= 0 ? '+' : ''}{rec.graph.attribution.reward_delta.toFixed(2)}
                      </div>
                      <div>
                        CAUSAL CHAIN ({lineage.length}): {lineage.map((n) => `${n.id}[${n.result.status}]`).join(' -> ')}
                      </div>
                      <div>
                        SIBLINGS ({siblings.length}): {siblings.length === 0 ? 'None' : siblings.map((s) => `${s.id}(${s.result.status})`).join(', ')}
                      </div>
                      <div>EVIDENCE REF: {rec.trigger.evidence_ref}</div>
                    </div>
                  )}

                  {showJson && (
                    <pre className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded font-mono text-[11px] leading-relaxed overflow-x-auto text-stone-800 dark:text-zinc-200">
                      {JSON.stringify(toCanonicalUpgradeJson(rec), null, 2)}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
