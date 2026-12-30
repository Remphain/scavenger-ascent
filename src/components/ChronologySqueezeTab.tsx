import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GitCommitHorizontal,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import type {
  InvestigationCase,
  LegislativeOutcome,
  PanopticEvidenceClass,
  PanopticStudyState,
  SqueezeThroughCaseState,
  SqueezeTrace,
  TimelineEvent,
  TabKey,
} from '../types/investigation.ts';
import {
  detectSqueezeThroughTriggers,
  formatSqueezeThroughMarkdown,
  getSqueezeFrameworkSpec,
  runSqueezeThroughInvestigation,
} from '../lib/squeezeThroughEngine.ts';

interface ChronologySqueezeTabProps {
  activeCase: InvestigationCase;
  currentReviewer?: string;
  initialMode?: 'trace' | 'panoptic';
  initialPanStage?: PanopticStageKey;
  onAddEvent: (ev: Omit<TimelineEvent, 'id' | 'createdAt'>) => void;
  onAddSqueeze: (sq: Omit<SqueezeTrace, 'id' | 'createdAt'>) => void;
  onUpdatePanoptic?: (panoptic: PanopticStudyState) => void;
  onUpdateSqueezeAnalysis?: (squeezeAnalysis: SqueezeThroughCaseState | null) => void;
  onNavigate?: (tab: TabKey, opts?: any) => void;
}

const DEFAULT_PANOPTIC = (): PanopticStudyState => ({
  decision: {
    title: '',
    decisionType: 'policy',
    date: '',
    jurisdiction: '',
    evidenceClass: 'primary_source',
    primarySourceUrl: '',
    summary: '',
  },
  problem: {
    circumstances: '',
    baselineMetrics: '',
    triggeringEvents: '',
    primarySources: '',
    evidenceClass: 'primary_source',
    uncertainty: '',
  },
  makers: [],
  justification: {
    publicRationale: '',
    statedObjectives: '',
    officialStatements: '',
    sourceUrl: '',
    gapsInStatedLogic: '',
  },
  accessInfluence: [],
  mechanisms: [],
  interventions: [],
  beneficiaries: [],
  costs: [],
  outcomes: [],
  causality: {
    timelineIntegrityCheck: '',
    contributingFactors: '',
    confounders: '',
    correlationVsCausationNotes: '',
    mechanismStrength: 'undetermined',
  },
  alternatives: [],
  counterEvidence: [],
  disproof: [],
  report: '',
});

const EVIDENCE_CLASSES: PanopticEvidenceClass[] = [
  'primary_source',
  'corroborated_claim',
  'reasonable_inference',
  'unverified_claim',
  'speculation',
];

type PanopticStageKey =
  | 'decision'
  | 'problem'
  | 'makers'
  | 'justification'
  | 'access'
  | 'mechanisms'
  | 'interventions'
  | 'beneficiaries'
  | 'costs'
  | 'outcomes'
  | 'causality'
  | 'alternatives'
  | 'counter'
  | 'disproof'
  | 'report';

const PANOPTIC_STAGES: Array<{ key: PanopticStageKey; num: string; label: string }> = [
  { key: 'decision', num: '01', label: 'Decision ID' },
  { key: 'problem', num: '02', label: 'Baseline Problem' },
  { key: 'makers', num: '03', label: 'Decision-Makers' },
  { key: 'justification', num: '04', label: 'Justification' },
  { key: 'access', num: '05', label: 'Access & Influence' },
  { key: 'mechanisms', num: '06', label: 'Mechanisms' },
  { key: 'interventions', num: '07', label: 'Interventions' },
  { key: 'beneficiaries', num: '08', label: 'Beneficiaries' },
  { key: 'costs', num: '09', label: 'Costs Balance' },
  { key: 'outcomes', num: '10', label: 'Outcomes Matrix' },
  { key: 'causality', num: '11', label: 'Causality Check' },
  { key: 'alternatives', num: '12', label: 'Alternatives' },
  { key: 'counter', num: '13', label: 'Contradictions' },
  { key: 'disproof', num: '14', label: 'Disproof Tests' },
  { key: 'report', num: 'DOC', label: 'PANOPTIC Report' },
];

export const ChronologySqueezeTab: React.FC<ChronologySqueezeTabProps> = ({
  activeCase,
  currentReviewer = 'Lead Investigator',
  initialMode,
  initialPanStage,
  onAddEvent,
  onAddSqueeze,
  onUpdatePanoptic,
  onUpdateSqueezeAnalysis,
  onNavigate,
}) => {
  const [mode, setMode] = useState<'trace' | 'panoptic'>(initialMode || 'trace');
  const [panStage, setPanStage] = useState<PanopticStageKey>(initialPanStage || 'decision');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [sqOpenLinks, setSqOpenLinks] = useState(false);
  const [sqOpenTimeline, setSqOpenTimeline] = useState(false);
  const [sqOpenCounter, setSqOpenCounter] = useState(false);
  const [sqOpenStages, setSqOpenStages] = useState(false);

  const sqSpec = useMemo(() => getSqueezeFrameworkSpec(), []);
  const sqTrigger = useMemo(() => detectSqueezeThroughTriggers(activeCase), [activeCase]);
  const sqState = useMemo<SqueezeThroughCaseState | null>(() => {
    if (activeCase.squeezeAnalysis) return activeCase.squeezeAnalysis;
    if (sqTrigger.detected) return runSqueezeThroughInvestigation(activeCase, 'auto');
    return null;
  }, [activeCase, sqTrigger.detected]);
  const [sqReviewNote, setSqReviewNote] = useState<string>(sqState?.reviewNotes || '');

  useEffect(() => {
    setSqReviewNote(sqState?.reviewNotes || '');
  }, [sqState?.reviewNotes]);

  useEffect(() => {
    if (initialMode) setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialPanStage) setPanStage(initialPanStage);
  }, [initialPanStage]);

  // Classic Chronology & Squeeze state
  const [evDate, setEvDate] = useState('');
  const [evTitle, setEvTitle] = useState('');
  const [evActors, setEvActors] = useState('');
  const [evUrl, setEvUrl] = useState('');
  const [evSource, setEvSource] = useState('');
  const [evNotes, setEvNotes] = useState('');

  const [sqActor, setSqActor] = useState('');
  const [sqInterest, setSqInterest] = useState('');
  const [sqLobbyDate, setSqLobbyDate] = useState('');
  const [sqLobby, setSqLobby] = useState('');
  const [sqPublic, setSqPublic] = useState('');
  const [sqBill, setSqBill] = useState('');
  const [sqVersion, setSqVersion] = useState('');
  const [sqLocation, setSqLocation] = useState('');
  const [sqWording, setSqWording] = useState('');
  const [sqEntryDate, setSqEntryDate] = useState('');
  const [sqStages, setSqStages] = useState('');
  const [sqOutcome, setSqOutcome] = useState<LegislativeOutcome>('unknown');
  const [sqBeneficiary, setSqBeneficiary] = useState('');
  const [sqLinkEvidence, setSqLinkEvidence] = useState('');
  const [sqCounter, setSqCounter] = useState('');

  const panoptic: PanopticStudyState = useMemo(
    () => ({ ...DEFAULT_PANOPTIC(), ...(activeCase.panoptic || {}) }),
    [activeCase.panoptic]
  );

  // Local drafts for direct-save forms (Stages 1, 2, 4, 11, Report)
  const [decDraft, setDecDraft] = useState(panoptic.decision);
  const [probDraft, setProbDraft] = useState(panoptic.problem);
  const [justDraft, setJustDraft] = useState(panoptic.justification);
  const [cauDraft, setCauDraft] = useState(panoptic.causality);
  const [repDraft, setRepDraft] = useState(panoptic.report);

  // Stage 3 maker form
  const [mkName, setMkName] = useState('');
  const [mkRole, setMkRole] = useState('');
  const [mkInst, setMkInst] = useState('');
  const [mkUrl, setMkUrl] = useState('');
  const [mkEc, setMkEc] = useState<PanopticEvidenceClass>('primary_source');

  // Stage 5 access form
  const [accActor, setAccActor] = useState('');
  const [accRecip, setAccRecip] = useState('');
  const [accChan, setAccChan] = useState('');
  const [accDate, setAccDate] = useState('');
  const [accReq, setAccReq] = useState('');
  const [accUrl, setAccUrl] = useState('');
  const [accMechanismLinked, setAccMechanismLinked] = useState(false);

  // Stage 6 mechanism form
  const [mechType, setMechType] = useState<'contract' | 'statute' | 'budget' | 'institutional'>('contract');
  const [mechDate, setMechDate] = useState('');
  const [mechTitle, setMechTitle] = useState('');
  const [mechWord, setMechWord] = useState('');
  const [mechDiff, setMechDiff] = useState('');
  const [mechUrl, setMechUrl] = useState('');

  // Stage 7 interventions
  const [intDate, setIntDate] = useState('');
  const [intAct, setIntAct] = useState('');
  const [intTitle, setIntTitle] = useState('');
  const [intDesc, setIntDesc] = useState('');
  const [intUrl, setIntUrl] = useState('');

  // Stage 8 beneficiaries
  const [benParty, setBenParty] = useState('');
  const [benAmt, setBenAmt] = useState('');
  const [benPer, setBenPer] = useState('');
  const [benEc, setBenEc] = useState<PanopticEvidenceClass>('primary_source');
  const [benUrl, setBenUrl] = useState('');
  const [benDirect, setBenDirect] = useState(true);

  // Stage 9 costs
  const [costCat, setCostCat] = useState<'financial' | 'economic' | 'operational' | 'social'>('financial');
  const [costBorne, setCostBorne] = useState('');
  const [costAmt, setCostAmt] = useState('');
  const [costUrl, setCostUrl] = useState('');
  const [costEc, setCostEc] = useState<PanopticEvidenceClass>('primary_source');
  const [costDesc, setCostDesc] = useState('');

  // Stage 10 outcomes
  const [outObj, setOutObj] = useState('');
  const [outAct, setOutAct] = useState('');
  const [outVar, setOutVar] = useState('Partially Met');
  const [outEc, setOutEc] = useState<PanopticEvidenceClass>('corroborated_claim');
  const [outUrl, setOutUrl] = useState('');

  // Stage 12 alternatives
  const [altExp, setAltExp] = useState('');
  const [altPlaus, setAltPlaus] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [altEc, setAltEc] = useState<PanopticEvidenceClass>('reasonable_inference');
  const [altEv, setAltEv] = useState('');

  // Stage 13 contradictions
  const [ctrClaim, setCtrClaim] = useState('');
  const [ctrSum, setCtrSum] = useState('');
  const [ctrUrl, setCtrUrl] = useState('');

  // Stage 14 disproof
  const [disHyp, setDisHyp] = useState('');
  const [disCond, setDisCond] = useState('');

  const commitPanoptic = (patch: Partial<PanopticStudyState>, msg?: string) => {
    if (!onUpdatePanoptic) return;
    onUpdatePanoptic({ ...panoptic, ...patch });
    if (msg) {
      setSaveNotice(msg);
      setTimeout(() => setSaveNotice(null), 2500);
    }
  };

  const sortedEvents = [...activeCase.events].sort((a, b) =>
    (a.date || '9999').localeCompare(b.date || '9999')
  );

  const postDecisionAccessWarnings = useMemo(() => {
    const dt = panoptic.decision.date;
    if (!dt) return [];
    return panoptic.accessInfluence.filter((a) => a.date && a.date > dt);
  }, [panoptic.decision.date, panoptic.accessInfluence]);

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    onAddEvent({
      date: evDate,
      title: evTitle.trim(),
      actors: evActors.trim(),
      url: evUrl.trim(),
      source: evSource.trim(),
      notes: evNotes.trim(),
    });
    setEvDate('');
    setEvTitle('');
    setEvActors('');
    setEvUrl('');
    setEvSource('');
    setEvNotes('');
  };

  const handleAddSqueeze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sqActor.trim() || !sqBill.trim()) return;
    onAddSqueeze({
      actor: sqActor.trim(),
      interest: sqInterest.trim(),
      lobbyDate: sqLobbyDate,
      lobby: sqLobby.trim(),
      publicJustification: sqPublic.trim(),
      bill: sqBill.trim(),
      version: sqVersion.trim(),
      location: sqLocation.trim(),
      wording: sqWording.trim(),
      entryDate: sqEntryDate,
      stages: sqStages.trim(),
      outcome: sqOutcome,
      beneficiary: sqBeneficiary.trim(),
      linkEvidence: sqLinkEvidence.trim(),
      counter: sqCounter.trim(),
    });
    setSqActor('');
    setSqInterest('');
    setSqLobbyDate('');
    setSqLobby('');
    setSqPublic('');
    setSqBill('');
    setSqVersion('');
    setSqLocation('');
    setSqWording('');
    setSqEntryDate('');
    setSqStages('');
    setSqOutcome('unknown');
    setSqBeneficiary('');
    setSqLinkEvidence('');
    setSqCounter('');
  };

  const assemblePanopticMarkdown = () => {
    const md = [
      `# PANOPTIC Decision-to-Outcome Report: ${panoptic.decision.title || activeCase.title}`,
      '',
      `Generated: ${new Date().toISOString()}`,
      `Decision Type: ${panoptic.decision.decisionType} | Date: ${panoptic.decision.date || 'unknown'} | Jurisdiction: ${panoptic.decision.jurisdiction || 'unspecified'}`,
      `Primary URL: ${panoptic.decision.primarySourceUrl || 'none recorded'}`,
      '',
      '## 1. Decision Summary',
      panoptic.decision.summary || '_Not yet documented._',
      '',
      '## 2. Pre-Decision Baseline & Original Problem',
      panoptic.problem.circumstances || '_No baseline recorded._',
      panoptic.problem.baselineMetrics ? `Baseline Metrics: ${panoptic.problem.baselineMetrics}` : '',
      panoptic.problem.uncertainty ? `Baseline Uncertainty: ${panoptic.problem.uncertainty}` : '',
      '',
      `## 3. Decision-Makers (${panoptic.makers.length})`,
      ...panoptic.makers.map((m) => `- **${m.name}** — ${m.role} (${m.institution}) [${m.evidenceClass}]`),
      '',
      '## 4. Public Justification & Intended Objectives',
      panoptic.justification.publicRationale || '_None recorded._',
      panoptic.justification.statedObjectives ? `Objectives:\n${panoptic.justification.statedObjectives}` : '',
      '',
      `## 5. Documented Access & Influence (${panoptic.accessInfluence.length})`,
      '> Guardrail: Opportunity/access alone does NOT prove improper influence without a documented legal mechanism link.',
      ...panoptic.accessInfluence.map(
        (a) => `- ${a.actor} → ${a.recipient} (${a.date || 'undated'}, ${a.channel}) [${a.isInfluenceProven ? 'unproven (so far) — mechanism doc referenced' : 'unproven (so far) — access only'}]: ${a.documentedRequest}`
      ),
      '',
      `## 6. Operational Mechanisms (${panoptic.mechanisms.length})`,
      ...panoptic.mechanisms.map((m) => `- **${m.title}** (${m.instrumentType}, ${m.entryDate || 'undated'}): "${m.exactWording}"`),
      '',
      `## 7. Subsequent Interventions (${panoptic.interventions.length})`,
      ...panoptic.interventions.map((i) => `- ${i.date || 'undated'} — **${i.title}** (${i.actor}): ${i.changeDescription}`),
      '',
      `## 8. Documented Beneficiaries (${panoptic.beneficiaries.length})`,
      ...panoptic.beneficiaries.map((b) => `- **${b.party}**: ${b.measurableBenefit} (${b.timePeriod || 'period unstated'}) [${b.directlyStatedInSource ? 'Direct source' : 'Inference'}]`),
      '',
      `## 9. Costs Balance (${panoptic.costs.length})`,
      ...panoptic.costs.map((c) => `- [${c.costCategory}] Borne by ${c.borneBy}: ${c.amountOrMetric} — ${c.description}`),
      '',
      `## 10. Actual Outcomes vs Intended Objectives (${panoptic.outcomes.length})`,
      ...panoptic.outcomes.map((o) => `- Objective: ${o.intendedTarget} → Actual: ${o.actualMeasuredOutcome} (**${o.varianceSummary}**)`) ,
      '',
      '## 11. Causality & Confounder Assessment',
      `Mechanism Strength: ${panoptic.causality.mechanismStrength}`,
      postDecisionAccessWarnings.length ? `TEMPORAL WARNING: ${postDecisionAccessWarnings.length} access event(s) post-date the decision.` : '',
      panoptic.causality.confounders ? `Confounders: ${panoptic.causality.confounders}` : '',
      '',
      `## 12. Alternative Explanations (${panoptic.alternatives.length})`,
      ...panoptic.alternatives.map((a) => `- [${a.plausibility}] ${a.explanation}`),
      '',
      `## 13. Contradictory Evidence (${panoptic.counterEvidence.length})`,
      ...panoptic.counterEvidence.map((c) => `- Claim "${c.claimChallenged}" [${c.status}]: ${c.counterSummary}`),
      '',
      `## 14. Falsification / Disproof Conditions (${panoptic.disproof.length})`,
      ...panoptic.disproof.map((d) => `- Hypothesis: ${d.hypothesis} | Disproved if: ${d.falsifyingCondition} [${d.testedStatus}]`),
    ]
      .filter((x) => x !== undefined)
      .join('\n');

    setRepDraft(md);
    commitPanoptic({ report: md }, 'Assembled full 14-Stage PANOPTIC Markdown dossier.');
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#D97706]">
            Timeline &amp; Influence Tracer (PANOPTIC)
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Chronology &amp; Who Pushed What Through
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Put events in date order and trace step-by-step how a request or proposal turned into an official decision.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('trace')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold border ${
              mode === 'trace'
                ? 'bg-[#2962FF] text-white border-[#2962FF]'
                : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-300'
            }`}
          >
            <GitCommitHorizontal className="w-3.5 h-3.5" />
            Chronology &amp; Squeeze Trace
          </button>
          <button
            type="button"
            onClick={() => setMode('panoptic')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold border ${
              mode === 'panoptic'
                ? 'bg-[#D97706] text-white border-[#D97706]'
                : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            PANOPTIC 14-Stage Dossier
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('scav_3d', { mode3d: 'chronology' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold border border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 hover:bg-purple-600 hover:text-white transition-colors"
              title="Open full interactive 3D timeline space-time helix with OrbitControls"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>3D Timeline Helix →</span>
            </button>
          )}
        </div>
      </div>

      {saveNotice && (
        <div className="p-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200">
          {saveNotice}
        </div>
      )}

      {/* Unified SCAVENGER Squeeze Through Capability (scav-squeeze-through-001) */}
      <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#2962FF] dark:text-[#60A5FA]">
                <Scale className="w-3.5 h-3.5 shrink-0" />
                {sqSpec.title} · v{sqSpec.version}
              </span>
              <span
                className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                  sqState?.activation === 'dismissed'
                    ? 'border-slate-300 dark:border-slate-700 text-slate-500'
                    : sqTrigger.detected
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                    : sqState?.activation === 'enabled'
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {sqState?.activation === 'dismissed'
                  ? 'Dismissed'
                  : sqTrigger.detected
                  ? `Auto-Triggered (${sqTrigger.triggerScore}/5)`
                  : sqState?.activation === 'enabled'
                  ? 'Manually Activated'
                  : 'Standby'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
              {sqSpec.operatingPrinciple}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = runSqueezeThroughInvestigation(activeCase, 'enabled');
                onUpdateSqueezeAnalysis?.(next);
                setSaveNotice('Squeeze Through assessment updated and persisted.');
                setTimeout(() => setSaveNotice(null), 2500);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-blue-700 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {sqState && sqState.activation !== 'dismissed' ? 'Re-Analyze' : 'Activate Squeeze Through'}
            </button>

            {sqState && sqState.activation !== 'dismissed' && (
              <button
                type="button"
                onClick={() => {
                  onUpdateSqueezeAnalysis?.({ ...sqState, activation: 'dismissed' });
                  setSaveNotice('Squeeze Through dismissed for this investigation.');
                  setTimeout(() => setSaveNotice(null), 2500);
                }}
                className="px-2.5 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
              >
                Dismiss
              </button>
            )}

            {sqState && sqState.activation !== 'dismissed' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const md = formatSqueezeThroughMarkdown(activeCase, sqState);
                    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = `squeeze-through-${activeCase.id}-${new Date().toISOString().slice(0, 10)}.md`;
                    a.click();
                    URL.revokeObjectURL(a.href);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .md
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const payload = JSON.stringify(
                      {
                        schema: 'scav8.squeeze-through-findings',
                        frameworkId: sqState.frameworkId,
                        caseId: activeCase.id,
                        caseTitle: activeCase.title,
                        exportedAt: new Date().toISOString(),
                        findings: sqState,
                      },
                      null,
                      2
                    );
                    const blob = new Blob([payload], { type: 'application/json' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = `squeeze-through-${activeCase.id}-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(a.href);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .json
                </button>
              </>
            )}
          </div>
        </div>

        {sqState && sqState.activation !== 'dismissed' ? (
          <div className="space-y-4 text-xs">
            {/* Concise Executive Summary */}
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                  {sqState.summary.headline}
                </div>
                <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {sqState.summary.situationKind.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <div className="min-w-0 break-words">
                  <span className="font-semibold text-slate-900 dark:text-white">What Happened: </span>
                  {sqState.summary.whatHappened}
                </div>
                <div className="min-w-0 break-words">
                  <span className="font-semibold text-slate-900 dark:text-white">Who Benefited: </span>
                  {sqState.summary.whoBenefited}
                </div>
                <div className="min-w-0 break-words">
                  <span className="font-semibold text-slate-900 dark:text-white">Who Had Access: </span>
                  {sqState.summary.whoHadAccess}
                </div>
                <div className="min-w-0 break-words">
                  <span className="font-semibold text-slate-900 dark:text-white">Influence Evidenced: </span>
                  {sqState.summary.whatInfluenceIsEvidenced}
                </div>
              </div>
              <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#2A2E39] text-amber-800 dark:text-amber-300 break-words">
                <span className="font-semibold">What Remains Unproven: </span>
                {sqState.summary.whatRemainsUnproven}
              </div>
            </div>

            {/* Established Facts vs. Inferences & Unproven */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/10 space-y-1.5 min-w-0">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Established Documentary Facts ({sqState.establishedFacts.length})
                </div>
                {sqState.establishedFacts.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">
                    No quote-verified relationship facts established yet.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                    {sqState.establishedFacts.map((fact, idx) => (
                      <li key={idx} className="break-words leading-relaxed">
                        • {fact}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/10 space-y-1.5 min-w-0">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  Inferences, Unproven Claims &amp; Guardrails ({sqState.inferencesAndUnproven.length})
                </div>
                {sqState.inferencesAndUnproven.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">
                    All traced links have documentary backing; remain alert for omitted context.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                    {sqState.inferencesAndUnproven.map((inf, idx) => (
                      <li key={idx} className="break-words leading-relaxed">
                        • {inf}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Multi-Actor Role Resolution */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <div className="p-2.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] min-w-0">
                <div className="text-[10px] uppercase text-slate-500 font-semibold">
                  Decision-Makers ({sqState.roles.decisionMakers.length})
                </div>
                <div className="mt-1 text-slate-800 dark:text-slate-200 break-words">
                  {sqState.roles.decisionMakers.join(', ') || 'None identified'}
                </div>
              </div>
              <div className="p-2.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] min-w-0">
                <div className="text-[10px] uppercase text-slate-500 font-semibold">
                  Donors / Funders ({sqState.roles.donors.length})
                </div>
                <div className="mt-1 text-slate-800 dark:text-slate-200 break-words">
                  {sqState.roles.donors.join(', ') || 'None recorded'}
                </div>
              </div>
              <div className="p-2.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] min-w-0">
                <div className="text-[10px] uppercase text-slate-500 font-semibold">
                  Lobbyists / Access ({sqState.roles.lobbyists.length})
                </div>
                <div className="mt-1 text-slate-800 dark:text-slate-200 break-words">
                  {sqState.roles.lobbyists.join(', ') || 'None recorded'}
                </div>
              </div>
              <div className="p-2.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] min-w-0">
                <div className="text-[10px] uppercase text-slate-500 font-semibold">
                  Beneficiaries ({sqState.roles.beneficiaries.length})
                </div>
                <div className="mt-1 text-slate-800 dark:text-slate-200 break-words">
                  {sqState.roles.beneficiaries.join(', ') || 'None identified'}
                </div>
              </div>
            </div>

            {/* Expandable Trails */}
            <div className="space-y-2">
              {/* 1. Relationship & Provenance Trails */}
              <div className="border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSqOpenLinks((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#131722] font-semibold text-left"
                >
                  <span className="truncate">
                    Classified Relationship &amp; Provenance Trails ({sqState.classifiedLinks.length})
                  </span>
                  {sqOpenLinks ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                </button>
                {sqOpenLinks && (
                  <div className="p-3 divide-y divide-[#E2E8F0] dark:divide-[#2A2E39] space-y-2">
                    {sqState.classifiedLinks.length === 0 ? (
                      <p className="text-slate-500">No relationships classified from current documents.</p>
                    ) : (
                      sqState.classifiedLinks.map((lnk) => (
                        <div key={lnk.id} className="pt-2 first:pt-0 space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-blue-100/80 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200">
                              {lnk.classification}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-mono-tabular rounded ${
                                lnk.epistemicStatus === 'disproved'
                                  ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                                  : lnk.epistemicStatus === 'established_fact'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {lnk.epistemicStatus} · Grade {lnk.evidenceGrade}/7
                            </span>
                            {lnk.date && <span className="text-slate-500 font-mono-tabular">{lnk.date}</span>}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white break-words">
                            {lnk.actor} → {lnk.target}
                          </div>
                          <blockquote className="p-2 bg-[#F8FAFC] dark:bg-[#131722] border-l-2 border-[#2962FF] text-slate-700 dark:text-slate-300 break-words">
                            &ldquo;{lnk.quote}&rdquo;
                          </blockquote>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 break-words">
                            <span>{lnk.sourceTitle} ({lnk.provider})</span>
                            {lnk.sourceUrl && (
                              <a
                                href={lnk.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#2962FF] hover:underline"
                              >
                                Source <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          {lnk.counterEvidence && (
                            <div className="text-[11px] text-red-700 dark:text-red-400 break-words">
                              Counter-evidence: {lnk.counterEvidence}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* 2. Chronological Sequence */}
              <div className="border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSqOpenTimeline((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#131722] font-semibold text-left"
                >
                  <span className="truncate">
                    Ordered Chronology Chain ({sqState.timeline.length})
                  </span>
                  {sqOpenTimeline ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                </button>
                {sqOpenTimeline && (
                  <div className="p-3 divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                    {sqState.timeline.length === 0 ? (
                      <p className="text-slate-500">No chronological steps extracted yet.</p>
                    ) : (
                      sqState.timeline.map((step) => (
                        <div key={step.id} className="py-2 first:pt-0 space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-mono-tabular font-semibold text-[#2962FF]">
                              {step.date}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {step.stageTag}
                            </span>
                            <span className="text-slate-500 break-words">{step.actors}</span>
                          </div>
                          <div className="text-slate-800 dark:text-slate-200 font-medium break-words">
                            {step.detail}
                          </div>
                          <div className="text-[11px] text-slate-500 break-words">
                            Source: {step.sourceTitle}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* 3. Counter-Evidence, Alternatives, Falsification & Gaps */}
              <div className="border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSqOpenCounter((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#131722] font-semibold text-left"
                >
                  <span className="truncate">
                    Counter-Evidence ({sqState.counterEvidence.length}), Alternatives ({sqState.alternatives.length}) &amp; Gaps ({sqState.evidenceGaps.length})
                  </span>
                  {sqOpenCounter ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                </button>
                {sqOpenCounter && (
                  <div className="p-3 space-y-3 min-w-0">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white mb-1">
                        Counter-Evidence &amp; Disproof Records
                      </div>
                      {sqState.counterEvidence.length === 0 ? (
                        <p className="text-slate-500">None recorded yet — actively search rebuttals and audit findings.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {sqState.counterEvidence.map((ce) => (
                            <li
                              key={ce.id}
                              className={`p-2 rounded border break-words ${
                                ce.disprovesClaim
                                  ? 'border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 text-red-900 dark:text-red-200'
                                  : 'border-[#E2E8F0] dark:border-[#2A2E39]'
                              }`}
                            >
                              {ce.disprovesClaim && <strong>[DISPROVES] </strong>}
                              {ce.statement} <span className="text-slate-500">({ce.sourceTitle})</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {sqState.alternatives.length > 0 && (
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white mb-1">
                          Alternative Non-Corrupt / Public-Interest Explanations
                        </div>
                        <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                          {sqState.alternatives.map((alt, i) => (
                            <li key={i} className="break-words">• {alt}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white mb-1">
                          Falsification Tests
                        </div>
                        <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                          {sqState.disproofTests.map((dt, i) => (
                            <li key={i} className="break-words">• {dt}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white mb-1">
                          Evidence Gaps (FORAGER)
                        </div>
                        <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                          {sqState.evidenceGaps.length === 0 ? (
                            <li>No major structural record gaps flagged.</li>
                          ) : (
                            sqState.evidenceGaps.map((g, i) => (
                              <li key={i} className="break-words">• {g}</li>
                            ))
                          )}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 4. 8-Stage Checklist & Cross-System Contribution */}
              <div className="border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSqOpenStages((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#131722] font-semibold text-left"
                >
                  <span className="truncate">
                    8-Stage Framework Checklist &amp; Cross-System Links (SCAV · FORAGER · ASCENT · PANOPTIC · CORVUS)
                  </span>
                  {sqOpenStages ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                </button>
                {sqOpenStages && (
                  <div className="p-3 space-y-3 min-w-0">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {sqSpec.stages.map((st) => {
                        const prog = sqState.stageProgress[st.stage] || { checked: false, note: '' };
                        return (
                          <div
                            key={st.stage}
                            className="p-2.5 rounded border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1 min-w-0"
                          >
                            <label className="flex items-start gap-2 cursor-pointer font-semibold">
                              <input
                                type="checkbox"
                                checked={prog.checked}
                                onChange={(e) => {
                                  if (!onUpdateSqueezeAnalysis) return;
                                  onUpdateSqueezeAnalysis({
                                    ...sqState,
                                    stageProgress: {
                                      ...sqState.stageProgress,
                                      [st.stage]: {
                                        ...prog,
                                        checked: e.target.checked,
                                      },
                                    },
                                  });
                                }}
                                className="mt-0.5 shrink-0"
                              />
                              <span className="break-words">
                                Stage {st.stage}: {st.name}
                              </span>
                            </label>
                            {prog.note && (
                              <div className="pl-6 text-[11px] text-[#089981] break-words">
                                {prog.note}
                              </div>
                            )}
                            {st.questions.length > 0 && (
                              <ul className="pl-6 list-disc text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                                {st.questions.slice(0, 2).map((q, qi) => (
                                  <li key={qi} className="break-words">{q}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <div className="break-words"><strong>SCAV:</strong> {sqState.systemContributions.scav}</div>
                      <div className="break-words"><strong>FORAGER:</strong> {sqState.systemContributions.forager}</div>
                      <div className="break-words"><strong>ASCENT:</strong> {sqState.systemContributions.ascent}</div>
                      <div className="break-words"><strong>PANOPTIC:</strong> {sqState.systemContributions.panoptic}</div>
                      <div className="break-words"><strong>CORVUS:</strong> {sqState.systemContributions.corvus}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Analyst Human-Review Sign-Off */}
            {onUpdateSqueezeAnalysis && (
              <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Analyst Review Sign-Off
                  </span>
                  {sqState.reviewedBy && (
                    <span className="font-mono-tabular text-[11px] text-emerald-700 dark:text-emerald-400">
                      Signed by {sqState.reviewedBy}
                      {sqState.reviewedAt ? ` · ${sqState.reviewedAt.slice(0, 16).replace('T', ' ')} UTC` : ''}
                    </span>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={sqReviewNote}
                    onChange={(e) => setSqReviewNote(e.target.value)}
                    placeholder="Record final adjudication notes, unresolved gaps, or approval rationale..."
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date().toISOString();
                      onUpdateSqueezeAnalysis({
                        ...sqState,
                        reviewedBy: currentReviewer,
                        reviewedAt: now,
                        reviewNotes: sqReviewNote.trim() || undefined,
                      });
                      setSaveNotice(`Squeeze Through sign-off recorded by ${currentReviewer}.`);
                      setTimeout(() => setSaveNotice(null), 2500);
                    }}
                    className="px-3 py-2 text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-md whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    Record Sign-Off ({currentReviewer})
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs text-slate-500 dark:text-slate-400 break-words">
            {sqState?.activation === 'dismissed'
              ? 'Squeeze Through is currently dismissed for this investigation. Click "Activate Squeeze Through" to re-evaluate policy opportunities, donors, lobbying access, and counter-evidence.'
              : 'No automatic policy-benefit triggers detected yet. Click "Activate Squeeze Through" anytime to manually run the 8-stage assessment on this dossier.'}
          </div>
        )}
      </section>

      {mode === 'trace' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Chronology */}
          <div className="lg:col-span-6 space-y-6">
            <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
                  Chronology &amp; Sequence Verification
                </h2>
              </div>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                Record dated events linked to primary or verifiable reporting. Unknown dates must remain explicitly blank rather than estimated.
              </p>

              <form onSubmit={handleAddEvent} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="date"
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                  <input
                    required
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="Event title *"
                    className="sm:col-span-2 px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={evActors}
                    onChange={(e) => setEvActors(e.target.value)}
                    placeholder="People / organisations involved"
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                  <input
                    value={evSource}
                    onChange={(e) => setEvSource(e.target.value)}
                    placeholder="Source title / document reference"
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <input
                  type="url"
                  value={evUrl}
                  onChange={(e) => setEvUrl(e.target.value)}
                  placeholder="Source URL (https://...)"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <textarea
                  rows={2}
                  value={evNotes}
                  onChange={(e) => setEvNotes(e.target.value)}
                  placeholder="Documented context or chronological correction notes..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:bg-stone-800 dark:hover:bg-zinc-200 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Timeline Event
                </button>
              </form>
            </section>

            <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Recorded Events ({sortedEvents.length})
              </h3>
              {sortedEvents.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-zinc-400">
                  No chronological events recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                  {sortedEvents.map((ev) => (
                    <div key={ev.id} className="py-3.5 space-y-1">
                      <div className="text-xs font-mono-tabular text-blue-700 dark:text-blue-400 font-medium">
                        {ev.date || 'Date unknown'}
                      </div>
                      <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                        {ev.title}
                      </div>
                      {ev.actors && (
                        <div className="text-xs text-stone-500 dark:text-zinc-400">
                          Actors: {ev.actors}
                        </div>
                      )}
                      {ev.notes && (
                        <p className="text-xs text-stone-700 dark:text-zinc-300 leading-relaxed">
                          {ev.notes}
                        </p>
                      )}
                      <div className="text-xs text-stone-500 dark:text-zinc-400 flex items-center gap-2 pt-0.5">
                        {ev.source && <span>{ev.source}</span>}
                        {ev.url && (
                          <a
                            href={ev.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            Open source <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: 04 Squeeze Through Pathway Tracer */}
          <div className="lg:col-span-6 space-y-6">
            <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
              <div className="flex items-center gap-2">
                <GitCommitHorizontal className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
                  04. Squeeze Through Mechanism Tracer
                </h2>
              </div>
              <p className="text-xs text-stone-500 dark:text-zinc-400 leading-relaxed">
                Trace documented influence pathways strictly step-by-step: public justification vs. private interest, request date, exact policy/bill clause, entry date, outcome, beneficiary, and counter-evidence.
              </p>

              <form onSubmit={handleAddSqueeze} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    required
                    value={sqActor}
                    onChange={(e) => setSqActor(e.target.value)}
                    placeholder="Actor / interest-holder *"
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                  <input
                    required
                    value={sqBill}
                    onChange={(e) => setSqBill(e.target.value)}
                    placeholder="Bill, policy, or decision title *"
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <textarea
                    rows={2}
                    value={sqPublic}
                    onChange={(e) => setSqPublic(e.target.value)}
                    placeholder="Public justification presented..."
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                  <textarea
                    rows={2}
                    value={sqInterest}
                    onChange={(e) => setSqInterest(e.target.value)}
                    placeholder="Narrower interest sought..."
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Request Date</label>
                    <input
                      type="date"
                      value={sqLobbyDate}
                      onChange={(e) => setSqLobbyDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">First Seen in Text</label>
                    <input
                      type="date"
                      value={sqEntryDate}
                      onChange={(e) => setSqEntryDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Outcome</label>
                    <select
                      value={sqOutcome}
                      onChange={(e) => setSqOutcome(e.target.value as LegislativeOutcome)}
                      className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                    >
                      <option value="unknown">Unknown / Unestablished</option>
                      <option value="introduced">Introduced</option>
                      <option value="amended">Amended</option>
                      <option value="passed">Passed</option>
                      <option value="enacted">Enacted</option>
                      <option value="implemented">Implemented</option>
                      <option value="removed">Removed / Rejected</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={sqLocation}
                    onChange={(e) => setSqLocation(e.target.value)}
                    placeholder="Exact location (clause, section, schedule)"
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                  <input
                    value={sqBeneficiary}
                    onChange={(e) => setSqBeneficiary(e.target.value)}
                    placeholder="Documented beneficiary (only if stated)"
                    className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <textarea
                  rows={2}
                  value={sqLinkEvidence}
                  onChange={(e) => setSqLinkEvidence(e.target.value)}
                  placeholder="Documents establishing mechanism connecting request to provision..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <textarea
                  rows={2}
                  value={sqCounter}
                  onChange={(e) => setSqCounter(e.target.value)}
                  placeholder="Contradictory evidence or alternative explanation..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Pathway Trace
                </button>
              </form>
            </section>

            <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Documented Traces ({activeCase.squeeze.length})
              </h3>
              {activeCase.squeeze.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-zinc-400">
                  No pathway traces recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                  {activeCase.squeeze.map((sq) => (
                    <div key={sq.id} className="py-3.5 space-y-1.5 text-xs">
                      <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                        {sq.bill} · {sq.location || 'Provision unspecified'}
                      </div>
                      <div className="text-stone-500 dark:text-zinc-400">
                        Actor: {sq.actor} · Outcome: {sq.outcome} · First seen:{' '}
                        <span className="font-mono-tabular">{sq.entryDate || 'unknown'}</span>
                      </div>
                      {sq.interest && (
                        <p className="text-stone-700 dark:text-zinc-300">
                          <span className="font-semibold">Interest: </span>
                          {sq.interest}
                        </p>
                      )}
                      {sq.linkEvidence && (
                        <p className="text-stone-700 dark:text-zinc-300">
                          <span className="font-semibold">Mechanism Evidence: </span>
                          {sq.linkEvidence}
                        </p>
                      )}
                      {sq.counter && (
                        <p className="text-amber-800 dark:text-amber-300">
                          <span className="font-semibold">Counter / Alternative: </span>
                          {sq.counter}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* PANOPTIC 14-Stage Workbench */
        <div className="space-y-4 text-xs">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="p-3 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg">
              <div className="text-[10px] uppercase text-slate-500">Decision-Makers</div>
              <div className="text-lg font-bold font-mono-tabular">{panoptic.makers.length}</div>
            </div>
            <div className="p-3 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg">
              <div className="text-[10px] uppercase text-slate-500">Access / Mechanisms</div>
              <div className="text-lg font-bold font-mono-tabular">
                {panoptic.accessInfluence.length} / {panoptic.mechanisms.length}
              </div>
            </div>
            <div className="p-3 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg">
              <div className="text-[10px] uppercase text-slate-500">Beneficiaries / Costs</div>
              <div className="text-lg font-bold font-mono-tabular">
                {panoptic.beneficiaries.length} / {panoptic.costs.length}
              </div>
            </div>
            <div className="p-3 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg">
              <div className="text-[10px] uppercase text-slate-500">Outcomes Matrix</div>
              <div className="text-lg font-bold font-mono-tabular">{panoptic.outcomes.length}</div>
            </div>
            <div className="p-3 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg">
              <div className="text-[10px] uppercase text-slate-500">Alts / Counter / Disproof</div>
              <div className="text-lg font-bold font-mono-tabular">
                {panoptic.alternatives.length} / {panoptic.counterEvidence.length} / {panoptic.disproof.length}
              </div>
            </div>
          </div>

          {/* 14-Stage Horizontal Grid Stepper */}
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 gap-1.5">
            {PANOPTIC_STAGES.map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setPanStage(st.key)}
                className={`px-2 py-1.5 rounded-md border text-left transition-colors ${
                  panStage === st.key
                    ? 'bg-[#D97706] text-white border-[#D97706] font-semibold'
                    : 'bg-white dark:bg-[#1E222D] border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-300 hover:border-[#D97706]'
                }`}
              >
                <span className="font-mono-tabular opacity-75 mr-1">{st.num}</span>
                <span className="truncate">{st.label}</span>
              </button>
            ))}
          </div>

          {/* Stage Panels */}
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
            {panStage === 'decision' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 01 · Decision, Policy, or Institutional Intervention
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <input
                    value={decDraft.title}
                    onChange={(e) => setDecDraft({ ...decDraft, title: e.target.value })}
                    placeholder="Decision / Directive / Contract Title"
                    className="md:col-span-2 px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                  />
                  <input
                    type="date"
                    value={decDraft.date}
                    onChange={(e) => setDecDraft({ ...decDraft, date: e.target.value })}
                    className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-mono-tabular"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={decDraft.decisionType}
                    onChange={(e) => setDecDraft({ ...decDraft, decisionType: e.target.value as any })}
                    className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                  >
                    <option value="policy">Policy</option>
                    <option value="legislation">Legislation</option>
                    <option value="contract_award">Contract Award</option>
                    <option value="regulatory_change">Regulatory Change</option>
                    <option value="appointment">Appointment</option>
                    <option value="budget_allocation">Budget Allocation</option>
                    <option value="institutional_reform">Institutional Reform</option>
                  </select>
                  <input
                    value={decDraft.jurisdiction}
                    onChange={(e) => setDecDraft({ ...decDraft, jurisdiction: e.target.value })}
                    placeholder="Jurisdiction / Body"
                    className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                  />
                  <select
                    value={decDraft.evidenceClass}
                    onChange={(e) => setDecDraft({ ...decDraft, evidenceClass: e.target.value as any })}
                    className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                  >
                    {EVIDENCE_CLASSES.map((ec) => (
                      <option key={ec} value={ec}>{ec}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="url"
                  value={decDraft.primarySourceUrl}
                  onChange={(e) => setDecDraft({ ...decDraft, primarySourceUrl: e.target.value })}
                  placeholder="Primary official record URL (https://...)"
                  className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                />
                <textarea
                  rows={3}
                  value={decDraft.summary}
                  onChange={(e) => setDecDraft({ ...decDraft, summary: e.target.value })}
                  placeholder="Factual summary of what was formally decided..."
                  className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                />
                <button
                  type="button"
                  onClick={() => commitPanoptic({ decision: decDraft }, 'Saved Stage 01 Decision Identification.')}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Save Stage 01
                </button>
              </div>
            )}

            {panStage === 'problem' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 02 · Original Problem &amp; Pre-Decision Baseline
                </h3>
                <textarea
                  rows={3}
                  value={probDraft.circumstances}
                  onChange={(e) => setProbDraft({ ...probDraft, circumstances: e.target.value })}
                  placeholder="What conditions existed BEFORE the intervention?"
                  className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                />
                <textarea
                  rows={2}
                  value={probDraft.baselineMetrics}
                  onChange={(e) => setProbDraft({ ...probDraft, baselineMetrics: e.target.value })}
                  placeholder="Empirical pre-decision baseline metrics..."
                  className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={probDraft.triggeringEvents}
                    onChange={(e) => setProbDraft({ ...probDraft, triggeringEvents: e.target.value })}
                    placeholder="Triggering events"
                    className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                  />
                  <input
                    value={probDraft.primarySources}
                    onChange={(e) => setProbDraft({ ...probDraft, primarySources: e.target.value })}
                    placeholder="Baseline primary sources"
                    className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                  />
                </div>
                <textarea
                  rows={2}
                  value={probDraft.uncertainty}
                  onChange={(e) => setProbDraft({ ...probDraft, uncertainty: e.target.value })}
                  placeholder="Disputed or missing pre-decision baseline figures..."
                  className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                />
                <button
                  type="button"
                  onClick={() => commitPanoptic({ problem: probDraft }, 'Saved Stage 02 Original Problem Baseline.')}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Save Stage 02
                </button>
              </div>
            )}

            {panStage === 'makers' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 03 · Decision-Makers &amp; Formal Authority ({panoptic.makers.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={mkName} onChange={(e) => setMkName(e.target.value)} placeholder="Person or institution *" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input value={mkRole} onChange={(e) => setMkRole(e.target.value)} placeholder="Formal authority / role" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input value={mkInst} onChange={(e) => setMkInst(e.target.value)} placeholder="Institution / body" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input type="url" value={mkUrl} onChange={(e) => setMkUrl(e.target.value)} placeholder="Official source URL" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                </div>
                <div className="flex items-center gap-2">
                  <select value={mkEc} onChange={(e) => setMkEc(e.target.value as any)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    {EVIDENCE_CLASSES.map((ec) => <option key={ec} value={ec}>{ec}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!mkName.trim()) return;
                      commitPanoptic({
                        makers: [
                          ...panoptic.makers,
                          { id: 'mk_' + Date.now().toString(36), name: mkName.trim(), role: mkRole.trim(), institution: mkInst.trim(), sourceUrl: mkUrl.trim(), evidenceClass: mkEc },
                        ],
                      }, 'Added decision-maker.');
                      setMkName(''); setMkRole(''); setMkInst(''); setMkUrl('');
                    }}
                    className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                  >
                    Add Decision-Maker
                  </button>
                </div>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.makers.map((m) => (
                    <div key={m.id} className="py-2 flex justify-between gap-2">
                      <div>
                        <strong>{m.name}</strong> — {m.role} ({m.institution}) <span className="font-mono-tabular text-[11px] text-slate-500">[{m.evidenceClass}]</span>
                      </div>
                      {m.sourceUrl && (
                        <a href={m.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#2962FF] underline">Source</a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'justification' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 04 · Public Justification &amp; Intended Objectives
                </h3>
                <textarea rows={2} value={justDraft.publicRationale} onChange={(e) => setJustDraft({ ...justDraft, publicRationale: e.target.value })} placeholder="Stated public rationale..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={justDraft.statedObjectives} onChange={(e) => setJustDraft({ ...justDraft, statedObjectives: e.target.value })} placeholder="Measurable targets (fed into Stage 10 matrix)..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={justDraft.officialStatements} onChange={(e) => setJustDraft({ ...justDraft, officialStatements: e.target.value })} placeholder="Official statements & dates..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <input type="url" value={justDraft.sourceUrl} onChange={(e) => setJustDraft({ ...justDraft, sourceUrl: e.target.value })} placeholder="Source URL" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={justDraft.gapsInStatedLogic} onChange={(e) => setJustDraft({ ...justDraft, gapsInStatedLogic: e.target.value })} placeholder="Unstated assumptions or gaps in official logic..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <button type="button" onClick={() => commitPanoptic({ justification: justDraft }, 'Saved Stage 04 Justification.')} className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md">
                  Save Stage 04
                </button>
              </div>
            )}

            {panStage === 'access' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 05 · Documented Access &amp; Influence ({panoptic.accessInfluence.length})
                </h3>
                <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>Mandatory Guardrail (opportunity != influence):</strong> Meetings, filings, or donations establish access only—never proof of improper influence without a documented mechanism clause in Stage 06.
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={accActor} onChange={(e) => setAccActor(e.target.value)} placeholder="External actor / lobbyist *" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input value={accRecip} onChange={(e) => setAccRecip(e.target.value)} placeholder="Recipient / decision-maker *" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input value={accChan} onChange={(e) => setAccChan(e.target.value)} placeholder="Channel (meeting, LDA filing, gift)" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input type="date" value={accDate} onChange={(e) => setAccDate(e.target.value)} className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-mono-tabular" />
                </div>
                <textarea rows={2} value={accReq} onChange={(e) => setAccReq(e.target.value)} placeholder="Documented request or submission..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <input type="url" value={accUrl} onChange={(e) => setAccUrl(e.target.value)} placeholder="Source URL" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={accMechanismLinked} onChange={(e) => setAccMechanismLinked(e.target.checked)} />
                  <span>Flag: mechanism document references this submission (still needs review, not a verdict)</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (!accActor.trim() || !accRecip.trim()) return;
                    commitPanoptic({
                      accessInfluence: [
                        ...panoptic.accessInfluence,
                        { id: 'acc_' + Date.now().toString(36), actor: accActor.trim(), recipient: accRecip.trim(), channel: accChan.trim(), date: accDate, documentedRequest: accReq.trim(), sourceUrl: accUrl.trim(), isInfluenceProven: accMechanismLinked },
                      ],
                    }, 'Recorded Stage 05 Access event.');
                    setAccActor(''); setAccRecip(''); setAccChan(''); setAccDate(''); setAccReq(''); setAccUrl(''); setAccMechanismLinked(false);
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Record Access Event
                </button>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.accessInfluence.map((a) => (
                    <div key={a.id} className="py-2">
                      <strong>{a.actor} → {a.recipient}</strong> ({a.date || 'undated'}) —{' '}
                      <span className="font-semibold text-[#D97706]">
                        {a.isInfluenceProven
                          ? 'unproven (so far) · mechanism doc referenced'
                          : 'unproven (so far) · access only'}
                      </span>
                      <div className="text-slate-600 dark:text-slate-300">{a.documentedRequest}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'mechanisms' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 06 · Legal, Financial &amp; Contractual Mechanisms ({panoptic.mechanisms.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select value={mechType} onChange={(e) => setMechType(e.target.value as any)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    <option value="contract">Contract / Tender</option>
                    <option value="statute">Statute / Regulation</option>
                    <option value="budget">Budget / Grant</option>
                    <option value="institutional">Institutional Rule</option>
                  </select>
                  <input type="date" value={mechDate} onChange={(e) => setMechDate(e.target.value)} className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-mono-tabular" />
                  <input value={mechTitle} onChange={(e) => setMechTitle(e.target.value)} placeholder="Clause / Section title *" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                </div>
                <textarea rows={2} value={mechWord} onChange={(e) => setMechWord(e.target.value)} placeholder="Exact operative wording..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={mechDiff} onChange={(e) => setMechDiff(e.target.value)} placeholder="Draft vs final comparison..." className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input type="url" value={mechUrl} onChange={(e) => setMechUrl(e.target.value)} placeholder="Source URL" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!mechTitle.trim()) return;
                    commitPanoptic({
                      mechanisms: [
                        ...panoptic.mechanisms,
                        { id: 'mech_' + Date.now().toString(36), instrumentType: mechType, entryDate: mechDate, title: mechTitle.trim(), exactWording: mechWord.trim(), draftComparison: mechDiff.trim(), sourceUrl: mechUrl.trim() },
                      ],
                    }, 'Saved Stage 06 Mechanism.');
                    setMechDate(''); setMechTitle(''); setMechWord(''); setMechDiff(''); setMechUrl('');
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Save Mechanism
                </button>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.mechanisms.map((m) => (
                    <div key={m.id} className="py-2 space-y-1">
                      <div><strong>{m.title}</strong> ({m.instrumentType} · {m.entryDate || 'undated'})</div>
                      <blockquote className="p-2 bg-[#F8FAFC] dark:bg-[#131722] rounded border-l-2 border-[#D97706]">{m.exactWording}</blockquote>
                      {m.draftComparison && <div className="text-slate-500">Draft diff: {m.draftComparison}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'interventions' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 07 · Subsequent Interventions &amp; Amendments ({panoptic.interventions.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input type="date" value={intDate} onChange={(e) => setIntDate(e.target.value)} className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-mono-tabular" />
                  <input value={intAct} onChange={(e) => setIntAct(e.target.value)} placeholder="Responsible actor" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input value={intTitle} onChange={(e) => setIntTitle(e.target.value)} placeholder="Amendment / variation *" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                </div>
                <textarea rows={2} value={intDesc} onChange={(e) => setIntDesc(e.target.value)} placeholder="What changed and source reference..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <input type="url" value={intUrl} onChange={(e) => setIntUrl(e.target.value)} placeholder="Source URL" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <button
                  type="button"
                  onClick={() => {
                    if (!intTitle.trim()) return;
                    commitPanoptic({
                      interventions: [
                        ...panoptic.interventions,
                        { id: 'int_' + Date.now().toString(36), date: intDate, actor: intAct.trim(), title: intTitle.trim(), changeDescription: intDesc.trim(), sourceUrl: intUrl.trim() },
                      ],
                    }, 'Recorded Stage 07 Intervention.');
                    setIntDate(''); setIntAct(''); setIntTitle(''); setIntDesc(''); setIntUrl('');
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Record Intervention
                </button>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.interventions.map((i) => (
                    <div key={i.id} className="py-2">
                      <strong>{i.date || 'undated'} — {i.title}</strong> ({i.actor})
                      <div className="text-slate-600 dark:text-slate-300">{i.changeDescription}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'beneficiaries' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 08 · Documented Beneficiaries ({panoptic.beneficiaries.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={benParty} onChange={(e) => setBenParty(e.target.value)} placeholder="Beneficiary party / group *" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input value={benAmt} onChange={(e) => setBenAmt(e.target.value)} placeholder="Measurable benefit (award, relief, exemption)" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input value={benPer} onChange={(e) => setBenPer(e.target.value)} placeholder="Time period (e.g. FY2024)" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <select value={benEc} onChange={(e) => setBenEc(e.target.value as any)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    {EVIDENCE_CLASSES.map((ec) => <option key={ec} value={ec}>{ec}</option>)}
                  </select>
                </div>
                <input type="url" value={benUrl} onChange={(e) => setBenUrl(e.target.value)} placeholder="Source URL (required if directly stated)" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={benDirect} onChange={(e) => setBenDirect(e.target.checked)} />
                  <span>Benefit is directly stated in cited source (not inferred from market share)</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (!benParty.trim()) return;
                    if (benDirect && !benUrl.trim()) {
                      setSaveNotice('Provide a cited source URL when marking a beneficiary as directly stated in source.');
                      return;
                    }
                    commitPanoptic({
                      beneficiaries: [
                        ...panoptic.beneficiaries,
                        { id: 'ben_' + Date.now().toString(36), party: benParty.trim(), measurableBenefit: benAmt.trim(), timePeriod: benPer.trim(), evidenceClass: benEc, sourceUrl: benUrl.trim(), directlyStatedInSource: benDirect },
                      ],
                    }, 'Recorded Stage 08 Beneficiary.');
                    setBenParty(''); setBenAmt(''); setBenPer(''); setBenUrl('');
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Record Beneficiary
                </button>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.beneficiaries.map((b) => (
                    <div key={b.id} className="py-2">
                      <strong>{b.party}</strong> — {b.measurableBenefit} ({b.timePeriod || 'period unstated'}) ·{' '}
                      <span className="font-semibold text-[#089981]">{b.directlyStatedInSource ? 'Direct Source' : 'Unverified Inference'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'costs' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 09 · Financial, Economic, Operational &amp; Social Costs ({panoptic.costs.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={costCat} onChange={(e) => setCostCat(e.target.value as any)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    <option value="financial">Financial / Fiscal</option>
                    <option value="economic">Economic / Distortion</option>
                    <option value="operational">Operational / Delay</option>
                    <option value="social">Social / Community</option>
                  </select>
                  <input value={costBorne} onChange={(e) => setCostBorne(e.target.value)} placeholder="Who carried the cost? *" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <input value={costAmt} onChange={(e) => setCostAmt(e.target.value)} placeholder="Measured amount / delay" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                  <select value={costEc} onChange={(e) => setCostEc(e.target.value as any)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    {EVIDENCE_CLASSES.map((ec) => <option key={ec} value={ec}>{ec}</option>)}
                  </select>
                </div>
                <input type="url" value={costUrl} onChange={(e) => setCostUrl(e.target.value)} placeholder="Source URL" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={costDesc} onChange={(e) => setCostDesc(e.target.value)} placeholder="Cost evidence summary..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <button
                  type="button"
                  onClick={() => {
                    if (!costBorne.trim()) return;
                    commitPanoptic({
                      costs: [
                        ...panoptic.costs,
                        { id: 'cost_' + Date.now().toString(36), costCategory: costCat, borneBy: costBorne.trim(), amountOrMetric: costAmt.trim(), sourceUrl: costUrl.trim(), evidenceClass: costEc, description: costDesc.trim() },
                      ],
                    }, 'Recorded Stage 09 Cost.');
                    setCostBorne(''); setCostAmt(''); setCostUrl(''); setCostDesc('');
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Record Cost
                </button>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.costs.map((c) => (
                    <div key={c.id} className="py-2">
                      <strong>[{c.costCategory}] {c.borneBy}</strong> — {c.amountOrMetric} <span className="text-slate-500">[{c.evidenceClass}]</span>
                      <div>{c.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'outcomes' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 10 · Actual Outcomes vs Original Objectives ({panoptic.outcomes.length})
                </h3>
                <input value={outObj} onChange={(e) => setOutObj(e.target.value)} placeholder="Stated objective (from Stage 04) *" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={outAct} onChange={(e) => setOutAct(e.target.value)} placeholder="Actual measured outcome..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select value={outVar} onChange={(e) => setOutVar(e.target.value)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    <option>Met Objective</option>
                    <option>Partially Met</option>
                    <option>Missed Objective</option>
                    <option>Opposite / Unintended Effect</option>
                    <option>Unmeasured / Unknown</option>
                  </select>
                  <select value={outEc} onChange={(e) => setOutEc(e.target.value as any)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    {EVIDENCE_CLASSES.map((ec) => <option key={ec} value={ec}>{ec}</option>)}
                  </select>
                  <input type="url" value={outUrl} onChange={(e) => setOutUrl(e.target.value)} placeholder="Source URL" className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!outObj.trim()) return;
                    commitPanoptic({
                      outcomes: [
                        ...panoptic.outcomes,
                        { id: 'out_' + Date.now().toString(36), intendedTarget: outObj.trim(), actualMeasuredOutcome: outAct.trim(), varianceSummary: outVar, evidenceClass: outEc, sourceUrl: outUrl.trim() },
                      ],
                    }, 'Added Stage 10 Outcome comparison.');
                    setOutObj(''); setOutAct(''); setOutUrl('');
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Add Outcome Row
                </button>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] dark:border-[#2A2E39] text-[11px] uppercase text-slate-500">
                        <th className="py-1.5 pr-3">Objective</th>
                        <th className="py-1.5 px-3">Actual Measured Outcome</th>
                        <th className="py-1.5 pl-3">Variance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                      {panoptic.outcomes.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2 pr-3 font-medium">{o.intendedTarget}</td>
                          <td className="py-2 px-3">{o.actualMeasuredOutcome}</td>
                          <td className="py-2 pl-3 font-semibold">{o.varianceSummary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {panStage === 'causality' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 11 · Causality, Confounders &amp; Temporal Guardrail
                </h3>
                {postDecisionAccessWarnings.length > 0 && (
                  <div className="p-3 rounded-lg bg-red-50/70 dark:bg-red-950/30 border border-red-300 dark:border-red-800 text-red-900 dark:text-red-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      <strong>Temporal Warning:</strong> {postDecisionAccessWarnings.length} access event(s) occurred AFTER decision date ({panoptic.decision.date}) and therefore cannot have caused the initial decision.
                    </span>
                  </div>
                )}
                <textarea rows={2} value={cauDraft.timelineIntegrityCheck} onChange={(e) => setCauDraft({ ...cauDraft, timelineIntegrityCheck: e.target.value })} placeholder="Chronological integrity check (did cause precede effect?)..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={cauDraft.contributingFactors} onChange={(e) => setCauDraft({ ...cauDraft, contributingFactors: e.target.value })} placeholder="Internal contributing factors..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={cauDraft.confounders} onChange={(e) => setCauDraft({ ...cauDraft, confounders: e.target.value })} placeholder="External confounders (macro shocks, global trends)..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={cauDraft.correlationVsCausationNotes} onChange={(e) => setCauDraft({ ...cauDraft, correlationVsCausationNotes: e.target.value })} placeholder="Correlation vs causation analysis..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <div className="flex items-center gap-2">
                  <select value={cauDraft.mechanismStrength} onChange={(e) => setCauDraft({ ...cauDraft, mechanismStrength: e.target.value as any })} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    <option value="undetermined">undetermined</option>
                    <option value="insufficient_correlation_only">insufficient_correlation_only</option>
                    <option value="plausible_indirect_link">plausible_indirect_link</option>
                    <option value="documented_mechanism_partial">documented_mechanism_partial</option>
                    <option value="strong_causal_chain">strong_causal_chain</option>
                  </select>
                  <button type="button" onClick={() => commitPanoptic({ causality: cauDraft }, 'Saved Stage 11 Causality Analysis.')} className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md">
                    Save Stage 11
                  </button>
                </div>
              </div>
            )}

            {panStage === 'alternatives' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 12 · Alternative Explanations ({panoptic.alternatives.length})
                </h3>
                <textarea rows={2} value={altExp} onChange={(e) => setAltExp(e.target.value)} placeholder="Non-corrupt, systemic, or external competing explanation..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select value={altPlaus} onChange={(e) => setAltPlaus(e.target.value as any)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    <option>High</option>
                    <option>Medium</option>
                    <option>Low</option>
                  </select>
                  <select value={altEc} onChange={(e) => setAltEc(e.target.value as any)} className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                    {EVIDENCE_CLASSES.map((ec) => <option key={ec} value={ec}>{ec}</option>)}
                  </select>
                  <input value={altEv} onChange={(e) => setAltEv(e.target.value)} placeholder="Evidence supporting or refuting..." className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!altExp.trim()) return;
                    commitPanoptic({
                      alternatives: [
                        ...panoptic.alternatives,
                        { id: 'alt_' + Date.now().toString(36), explanation: altExp.trim(), plausibility: altPlaus, evidenceClass: altEc, supportingEvidence: altEv.trim() },
                      ],
                    }, 'Added Stage 12 Alternative Explanation.');
                    setAltExp(''); setAltEv('');
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Add Alternative
                </button>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.alternatives.map((a) => (
                    <div key={a.id} className="py-2">
                      <strong>[{a.plausibility}]</strong> {a.explanation} <span className="text-slate-500">[{a.evidenceClass}]</span>
                      {a.supportingEvidence && <div className="text-slate-500">{a.supportingEvidence}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'counter' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 13 · Contradictory Evidence ({panoptic.counterEvidence.length})
                </h3>
                <input value={ctrClaim} onChange={(e) => setCtrClaim(e.target.value)} placeholder="Claim being challenged *" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={ctrSum} onChange={(e) => setCtrSum(e.target.value)} placeholder="Contradictory finding..." className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <input type="url" value={ctrUrl} onChange={(e) => setCtrUrl(e.target.value)} placeholder="Source URL" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <button
                  type="button"
                  onClick={() => {
                    if (!ctrClaim.trim()) return;
                    commitPanoptic({
                      counterEvidence: [
                        ...panoptic.counterEvidence,
                        { id: 'ctr_' + Date.now().toString(36), claimChallenged: ctrClaim.trim(), counterSummary: ctrSum.trim(), sourceUrl: ctrUrl.trim(), status: 'unreviewed' },
                      ],
                    }, 'Logged Stage 13 Contradictory Evidence.');
                    setCtrClaim(''); setCtrSum(''); setCtrUrl('');
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Log Counter-Evidence
                </button>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.counterEvidence.map((c) => (
                    <div key={c.id} className="py-2">
                      <strong>{c.claimChallenged}</strong> [{c.status}] — {c.counterSummary}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'disproof' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stage 14 · Falsification / Disproof Conditions ({panoptic.disproof.length})
                </h3>
                <input value={disHyp} onChange={(e) => setDisHyp(e.target.value)} placeholder="Hypothesis under test *" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <textarea rows={2} value={disCond} onChange={(e) => setDisCond(e.target.value)} placeholder="What specific evidence would disprove this hypothesis?" className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded" />
                <button
                  type="button"
                  onClick={() => {
                    if (!disHyp.trim() || !disCond.trim()) return;
                    commitPanoptic({
                      disproof: [
                        ...panoptic.disproof,
                        { id: 'dis_' + Date.now().toString(36), hypothesis: disHyp.trim(), falsifyingCondition: disCond.trim(), testedStatus: 'untested' },
                      ],
                    }, 'Added Stage 14 Disproof Test.');
                    setDisHyp(''); setDisCond('');
                  }}
                  className="px-4 py-2 bg-[#D97706] text-white font-semibold rounded-md"
                >
                  Add Disproof Test
                </button>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                  {panoptic.disproof.map((d) => (
                    <div key={d.id} className="py-2">
                      <strong>If verified, disproved by:</strong> {d.falsifyingCondition}
                      <div className="text-slate-500">Hypothesis: {d.hypothesis} · Status: {d.testedStatus}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {panStage === 'report' && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#D97706]" />
                  PANOPTIC Decision-to-Outcome Report
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={assemblePanopticMarkdown}
                    className="px-3 py-1.5 bg-[#D97706] text-white font-semibold rounded-md"
                  >
                    Assemble 14-Stage Report
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(repDraft || panoptic.report);
                      setSaveNotice('Copied PANOPTIC Markdown report.');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([repDraft || panoptic.report], { type: 'text/markdown' });
                      const a = document.createElement('a');
                      a.href = URL.createObjectURL(blob);
                      a.download = `panoptic-dossier-${new Date().toISOString().slice(0, 10)}.md`;
                      a.click();
                      URL.revokeObjectURL(a.href);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .md
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print / PDF
                  </button>
                </div>
                <textarea
                  rows={14}
                  value={repDraft}
                  onChange={(e) => setRepDraft(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-mono-tabular"
                />
                <button
                  type="button"
                  onClick={() => commitPanoptic({ report: repDraft }, 'Saved PANOPTIC report text.')}
                  className="px-4 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold rounded-md"
                >
                  Save Report Text
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
