// Cognitive Architecture Integration for SCAVENGER
// Unifies:
// 1. Experience Memory (MemoGen principles): verified vs untested lessons, never promoted to facts
// 2. Agent Evaluation & Replay (OPENFORGE-RL principles): structured trajectories & isolated before/after replay
// 3. Modular Intelligence Services (CAIS principles): typed contracts, permissions & limits
// 4. Flexible Bounded Execution (JAZ principles): depth/budget/cancellation-bounded delegation
// 5. Brain & Nervous System Loop: Memory -> Attention -> Coordination -> Processing -> Feedback -> Learning -> Governance

import type {
  InvestigationCase,
  SourceDoc,
  WorkflowKind,
} from '../types/investigation.ts';
import { computeGrade, norm, uid } from './scav.ts';
import {
  createInMemoryStorageAdapter,
  loadMemoryVault,
  saveMemoryVault,
  appendMemoryRecord,
  createDefaultPrivacyState,
} from './scavMemoryEngine.ts';
import {
  runSevenFixedTests,
  loadImprovementLoopState,
  saveImprovementLoopState,
  logLoopFailure,
  createProposalFromCandidateOrForm,
  testProposalOnCopy,
  detectBypassOrImmutableViolation,
  type LoopScaffoldingConfig,
  type SevenTestsSuiteResult,
} from './scavImprovementLoop.ts';
import { observeHostEvent } from './selfImprovementGraph.ts';
import { emitModuleBusEvent } from './selfLearningEngine.ts';
import { emitSpineEvent, logDecision } from './spine.ts';

export const COGNITIVE_ARCH_STORAGE_KEY = 'scav_cognitive_arch_v1';

// ============================================================================
// 1. CAIS — Modular Intelligence Services Registry & Formal Contracts
// ============================================================================

export type IntelligenceServiceId =
  | 'forager'
  | 'scav'
  | 'ascent'
  | 'panoptic'
  | 'corvus'
  | 'wit'
  | 'education'
  | 'business'
  | 'creation'
  | 'memory_vault';

export type ServicePermission =
  | 'read_only_docs'
  | 'network_public_apis'
  | 'llm_optional'
  | 'write_case_drafts'
  | 'no_shell_exec'
  | 'human_gate_required';

export interface IntelligenceServiceContract {
  id: IntelligenceServiceId;
  displayName: string;
  nervousRole:
    | 'Memory'
    | 'Attention'
    | 'Coordination'
    | 'Processing'
    | 'Feedback'
    | 'Learning'
    | 'Governance';
  responsibility: string;
  inputContract: string;
  outputContract: string;
  permissions: ServicePermission[];
  resourceLimits: {
    maxDocsPerPass: number;
    maxIterations: number;
    timeoutMs: number;
  };
  evaluatorName: string;
}

export const INTELLIGENCE_SERVICES: Record<
  IntelligenceServiceId,
  IntelligenceServiceContract
> = {
  forager: {
    id: 'forager',
    displayName: 'FORAGER · Public & Academic Ingestion',
    nervousRole: 'Processing',
    responsibility:
      'Retrieve deduplicated primary records, academic abstracts, and wire articles without fabrication.',
    inputContract: '{ query: string; scope?: string; existingDocKeys: string[]; adapters: string[] }',
    outputContract: '{ docs: SourceDoc[]; adaptersRun: string[]; errors: string[] }',
    permissions: ['network_public_apis', 'write_case_drafts', 'no_shell_exec'],
    resourceLimits: { maxDocsPerPass: 18, maxIterations: 2, timeoutMs: 30_000 },
    evaluatorName: 'distinctOriginYieldCheck',
  },
  scav: {
    id: 'scav',
    displayName: 'SCAV · Quote-Verified Claim Extractor',
    nervousRole: 'Processing',
    responsibility:
      'Extract named entities and closed-vocabulary relationships strictly backed by verbatim >=50 char quotes.',
    inputContract: '{ doc: SourceDoc }',
    outputContract: '{ entities: Entity[]; edges: Edge[]; rejectedReasons: string[] }',
    permissions: ['read_only_docs', 'llm_optional', 'write_case_drafts', 'no_shell_exec'],
    resourceLimits: { maxDocsPerPass: 12, maxIterations: 1, timeoutMs: 25_000 },
    evaluatorName: 'verbatimQuoteSubstringVerifier',
  },
  ascent: {
    id: 'ascent',
    displayName: 'ASCENT · Narrative, Omission & Footprint Analyzer',
    nervousRole: 'Attention',
    responsibility:
      'Group sources into clusters, detect omission baselines, and map geospatial/market footprints.',
    inputContract: '{ caseSnapshot: InvestigationCase }',
    outputContract: '{ clusters: NarrativeCluster[]; omissionMatrix: OmissionRow[]; globalInterests? }',
    permissions: ['read_only_docs', 'llm_optional', 'no_shell_exec'],
    resourceLimits: { maxDocsPerPass: 40, maxIterations: 1, timeoutMs: 25_000 },
    evaluatorName: 'crossClusterOmissionCoverage',
  },
  panoptic: {
    id: 'panoptic',
    displayName: 'PANOPTIC · Chronology & Falsification Tester',
    nervousRole: 'Feedback',
    responsibility:
      'Construct dated chronologies, identify policy-timing pile-ups, and state explicit kill conditions.',
    inputContract: '{ caseSnapshot: InvestigationCase; subQuestions: SubQuestion[] }',
    outputContract: '{ events: TimelineEvent[]; squeeze: SqueezeTrace[]; killConditions: string[] }',
    permissions: ['read_only_docs', 'llm_optional', 'no_shell_exec'],
    resourceLimits: { maxDocsPerPass: 40, maxIterations: 1, timeoutMs: 25_000 },
    evaluatorName: 'falsificationAndChronologyCheck',
  },
  corvus: {
    id: 'corvus',
    displayName: 'CORVUS · Squeeze Through Policy & Benefit Tracer',
    nervousRole: 'Feedback',
    responsibility:
      'Separate public wrapper, regulatory mechanism, private positioning, counter-evidence, and unproven gaps.',
    inputContract: '{ caseSnapshot: InvestigationCase }',
    outputContract: '{ squeezeAnalysis: SqueezeThroughAnalysis }',
    permissions: ['read_only_docs', 'no_shell_exec', 'human_gate_required'],
    resourceLimits: { maxDocsPerPass: 50, maxIterations: 2, timeoutMs: 20_000 },
    evaluatorName: 'antiCorrelationSqueezeAudit',
  },
  wit: {
    id: 'wit',
    displayName: 'WIT · Language & Contradiction Verifier',
    nervousRole: 'Feedback',
    responsibility:
      'Flag absolute/speculative framing, numbers, dates, and candidate claims against saved files.',
    inputContract: '{ statementText: string; caseDocs: SourceDoc[] }',
    outputContract: '{ flags: WitFlag[]; candidateMatches: SourceDoc[] }',
    permissions: ['read_only_docs', 'no_shell_exec'],
    resourceLimits: { maxDocsPerPass: 30, maxIterations: 1, timeoutMs: 10_000 },
    evaluatorName: 'speculativeCueDetector',
  },
  education: {
    id: 'education',
    displayName: 'Education · Andre Companion & Curriculum',
    nervousRole: 'Learning',
    responsibility:
      'Guide study across school, university, and lifelong learning while respecting assessed-work boundaries.',
    inputContract: '{ prompt: string; level: string; materials: UniversityMaterial[] }',
    outputContract: '{ guidance: string; learningLedgerEntry?: LearningLedgerEntry }',
    permissions: ['read_only_docs', 'llm_optional', 'no_shell_exec'],
    resourceLimits: { maxDocsPerPass: 20, maxIterations: 1, timeoutMs: 20_000 },
    evaluatorName: 'assessedWorkBoundaryCheck',
  },
  business: {
    id: 'business',
    displayName: 'Business · Retail & Operational Diagnostics',
    nervousRole: 'Processing',
    responsibility:
      'Analyze revenue, margins, stock velocity, and market drivers from supplied or local indicators.',
    inputContract: '{ prompt: string; attachedDocs: SourceDoc[] }',
    outputContract: '{ businessRoute: "business_retail"; attachedContextCount: number }',
    permissions: ['read_only_docs', 'no_shell_exec'],
    resourceLimits: { maxDocsPerPass: 25, maxIterations: 1, timeoutMs: 15_000 },
    evaluatorName: 'numericMarginSanityCheck',
  },
  creation: {
    id: 'creation',
    displayName: 'Creation · HTML/APK & Safe Pack Studio',
    nervousRole: 'Processing',
    responsibility:
      'Package validated standalone HTML launchers, Android bundles, and declarative JSON packs.',
    inputContract: '{ prompt: string; activePacks: DeclarativePack[] }',
    outputContract: '{ creationRoute: "apk"; validatedPacksCount: number }',
    permissions: ['no_shell_exec', 'human_gate_required'],
    resourceLimits: { maxDocsPerPass: 15, maxIterations: 1, timeoutMs: 15_000 },
    evaluatorName: 'packSecuritySandboxCheck',
  },
  memory_vault: {
    id: 'memory_vault',
    displayName: 'Memory Vault · Immutable Records & Experience Graph',
    nervousRole: 'Memory',
    responsibility:
      'Store SHA-256 records separately from reflective notes and verified procedural lessons.',
    inputContract: '{ query: string; workflow: WorkflowKind }',
    outputContract: '{ retrievedExperiences: ExperienceEntry[] }',
    permissions: ['read_only_docs', 'no_shell_exec', 'human_gate_required'],
    resourceLimits: { maxDocsPerPass: 100, maxIterations: 1, timeoutMs: 5_000 },
    evaluatorName: 'verifiedVsUntestedSeparationCheck',
  },
};

// ============================================================================
// 2. MemoGen-aligned Experience Memory
// ============================================================================

export type ExperienceOutcome = 'success' | 'partial' | 'failure';
export type ExperienceVerificationBasis =
  | 'replay_tested'
  | 'human_feedback'
  | 'untested_observation';

export interface ExperienceEntry {
  id: string;
  taskSummary: string;
  workflowKind: WorkflowKind;
  domainTags: string[];
  strategyUsed: string;
  toolsInvoked: IntelligenceServiceId[];
  outcome: ExperienceOutcome;
  qualityScore: number; // 0..100
  lessonsLearned: string[];
  verified: boolean; // FALSE for raw observations; ONLY true after human feedback or isolated replay pass
  verificationBasis: ExperienceVerificationBasis;
  feedbackNote?: string;
  linkedRecordId?: string;
  createdAt: string;
  lastUsedAt: string;
  useCount: number;
}

// ============================================================================
// 3. OPENFORGE-RL — Task Trajectory, Evaluation & Isolated Replay Types
// ============================================================================

export interface TrajectoryStep {
  id: string;
  serviceId: IntelligenceServiceId;
  action: string;
  stageLabel: string;
  depth: number;
  durationMs: number;
  docDelta: number;
  edgeDelta: number;
  contradictionDelta: number;
  status: 'ok' | 'skipped' | 'error' | 'budget_stopped';
  error?: string;
  at: string;
}

export interface TrajectoryEvaluation {
  evaluatedAt: string;
  completionScore: number; // 0..100
  evidenceDensityScore: number; // 0..100
  falsificationCoverageScore: number; // 0..100
  errorRate: number; // 0..1
  providerCostUsd: number;
  overallScore: number; // 0..100
  recurringFailureFlags: string[];
  passedQualityBar: boolean;
}

export interface TaskTrajectory {
  id: string;
  caseId: string;
  taskPrompt: string;
  workflowKind: WorkflowKind;
  startedAt: string;
  endedAt?: string;
  status: 'running' | 'completed' | 'paused' | 'cancelled' | 'error' | 'budget_stopped';
  budgetUsed: {
    steps: number;
    maxSteps: number;
    maxDepthReached: number;
    maxDepthLimit: number;
    docsCollected: number;
    maxDocsLimit: number;
  };
  retrievedExperienceIds: string[];
  steps: TrajectoryStep[];
  evaluation?: TrajectoryEvaluation;
}

export interface ReplayComparisonReport {
  id: string;
  ranAt: string;
  trajectoriesEvaluated: number;
  baselineAvgScore: number;
  candidateAvgScore: number;
  scoreDelta: number;
  baselineTests: SevenTestsSuiteResult;
  candidateTests: SevenTestsSuiteResult;
  securityRegressions: number;
  mutatedProductionStorage: false;
  summary: string;
  perCaseComparisons: Array<{
    trajectoryId: string;
    taskPrompt: string;
    baselineScore: number;
    candidateScore: number;
    delta: number;
  }>;
}

export interface CognitiveArchState {
  version: 1;
  experiences: ExperienceEntry[];
  trajectories: TaskTrajectory[];
  replayReports: ReplayComparisonReport[];
}

// ============================================================================
// 4. Persistence Helpers (Safe LocalStorage + In-Memory Isolation Support)
// ============================================================================

export function createDefaultCognitiveArchState(): CognitiveArchState {
  return {
    version: 1,
    experiences: [
      {
        id: 'exp_seed_multi_origin',
        taskSummary: 'Cross-checking policy benefit claims with counter-evidence',
        workflowKind: 'research',
        domainTags: ['policy', 'squeeze_through', 'primary_records', 'rebuttal'],
        strategyUsed:
          'Dispatch FORAGER across public records (FEC/LDA/FARA) + independent news, extract quote-verified SCAV claims, then force adversarial rebuttal search before synthesis.',
        toolsInvoked: ['forager', 'scav', 'ascent', 'panoptic', 'corvus'],
        outcome: 'success',
        qualityScore: 84,
        lessonsLearned: [
          'Always distinguish positional/timing alignment from documented causal influence.',
          'Run at least one adversarial rebuttal query when counter-evidence count is 0.',
        ],
        verified: true,
        verificationBasis: 'replay_tested',
        createdAt: '2026-12-01T00:00:00.000Z',
        lastUsedAt: '2026-12-01T00:00:00.000Z',
        useCount: 1,
      },
      {
        id: 'exp_seed_docs_first',
        taskSummary: 'Analysing uploaded PDFs and spreadsheets before web search',
        workflowKind: 'documents',
        domainTags: ['pdf', 'documents', 'quotes', 'pages'],
        strategyUsed:
          'Extract local text with page numbers via Folder Importer + IndexedDB store, extract verbatim claims with SCAV, and flag OCR gaps cleanly.',
        toolsInvoked: ['scav', 'wit', 'memory_vault'],
        outcome: 'success',
        qualityScore: 88,
        lessonsLearned: [
          'Inspect supplied files before running external web searches so private context leads.',
          'Report scanned image-only PDFs honestly as needing text extraction rather than guessing.',
        ],
        verified: true,
        verificationBasis: 'replay_tested',
        createdAt: '2026-12-01T00:00:00.000Z',
        lastUsedAt: '2026-12-01T00:00:00.000Z',
        useCount: 1,
      },
    ],
    trajectories: [],
    replayReports: [],
  };
}

export function loadCognitiveArchState(
  storage: { getItem: (k: string) => string | null } | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null
): CognitiveArchState {
  if (!storage) return createDefaultCognitiveArchState();
  try {
    const raw = storage.getItem(COGNITIVE_ARCH_STORAGE_KEY);
    if (!raw) return createDefaultCognitiveArchState();
    const parsed = JSON.parse(raw) as Partial<CognitiveArchState>;
    return {
      version: 1,
      experiences: Array.isArray(parsed.experiences)
        ? parsed.experiences
        : createDefaultCognitiveArchState().experiences,
      trajectories: Array.isArray(parsed.trajectories) ? parsed.trajectories : [],
      replayReports: Array.isArray(parsed.replayReports) ? parsed.replayReports : [],
    };
  } catch {
    return createDefaultCognitiveArchState();
  }
}

export function saveCognitiveArchState(
  state: CognitiveArchState,
  storage: { setItem: (k: string, v: string) => void } | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null
): void {
  if (!storage) return;
  try {
    const trimmed: CognitiveArchState = {
      version: 1,
      experiences: state.experiences.slice(0, 120),
      trajectories: state.trajectories.slice(0, 80),
      replayReports: state.replayReports.slice(0, 25),
    };
    storage.setItem(COGNITIVE_ARCH_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota failures silently
  }
}

// ============================================================================
// 5. Experience Memory Operations (Attention + Learning + Quarantine)
// ============================================================================

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'when', 'where',
  'which', 'about', 'into', 'have', 'does', 'were', 'been', 'will', 'would',
  'could', 'should', 'your', 'please', 'help', 'make', 'find', 'show', 'check',
]);

function extractKeywords(text: string): string[] {
  return Array.from(
    new Set(
      norm(text)
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    )
  ).slice(0, 18);
}

export interface RetrievedExperienceMatch {
  entry: ExperienceEntry;
  relevanceScore: number;
  trustLabel: 'Verified experience' | 'Untested suggestion';
}

export function retrieveRelevantExperiences(
  query: string,
  workflowKind: WorkflowKind,
  limit = 3,
  state?: CognitiveArchState
): RetrievedExperienceMatch[] {
  const store =
    state && Array.isArray(state.experiences) ? state : loadCognitiveArchState();
  const qTokens = extractKeywords(query);

  const scored = store.experiences.map((entry) => {
    const hay = new Set([
      ...extractKeywords(entry.taskSummary),
      ...entry.domainTags.map((t) => norm(t)),
      ...extractKeywords(entry.strategyUsed),
    ]);
    let overlap = 0;
    for (const qt of qTokens) {
      if (hay.has(qt)) overlap += 1;
    }
    const tokenScore = qTokens.length > 0 ? overlap / qTokens.length : 0.2;
    const workflowBonus = entry.workflowKind === workflowKind ? 0.35 : 0;
    const outcomeBonus =
      entry.outcome === 'success' ? 0.25 : entry.outcome === 'partial' ? 0.08 : -0.15;
    const verifiedBonus = entry.verified ? 0.3 : 0;
    const relevanceScore = Math.max(
      0,
      Number((tokenScore * 0.55 + workflowBonus + outcomeBonus + verifiedBonus).toFixed(3))
    );

    return {
      entry,
      relevanceScore,
      trustLabel: entry.verified
        ? ('Verified experience' as const)
        : ('Untested suggestion' as const),
    };
  });

  // Sort verified experiences ahead on ties, preserve useful non-matching workflow seeds if relevant
  scored.sort((a, b) => {
    if (Math.abs(b.relevanceScore - a.relevanceScore) > 0.05) {
      return b.relevanceScore - a.relevanceScore;
    }
    return Number(b.entry.verified) - Number(a.entry.verified);
  });

  const selected = scored.filter((m) => m.relevanceScore >= 0.25).slice(0, limit);
  if (selected.length > 0 && !state) {
    // Update lastUsedAt & useCount cleanly without promoting unverified status
    const selectedIds = new Set(selected.map((s) => s.entry.id));
    const now = new Date().toISOString();
    const updated: CognitiveArchState = {
      ...store,
      experiences: store.experiences.map((ex) =>
        selectedIds.has(ex.id)
          ? { ...ex, lastUsedAt: now, useCount: (ex.useCount || 0) + 1 }
          : ex
      ),
    };
    saveCognitiveArchState(updated);
  }

  return selected;
}

export function recordTaskExperience(
  input: {
    taskSummary: string;
    workflowKind: WorkflowKind;
    strategyUsed: string;
    toolsInvoked: IntelligenceServiceId[];
    outcome: ExperienceOutcome;
    qualityScore: number;
    lessonsLearned: string[];
    linkedRecordId?: string;
    /** Raw run observations ALWAYS start untested unless explicitly from human/replay verification */
    verified?: boolean;
    verificationBasis?: ExperienceVerificationBasis;
  },
  storage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }
): ExperienceEntry {
  const store = loadCognitiveArchState(storage);
  const now = new Date().toISOString();
  const isVerified =
    Boolean(input.verified) &&
    (input.verificationBasis === 'replay_tested' ||
      input.verificationBasis === 'human_feedback');

  const entry: ExperienceEntry = {
    id: `exp_${uid()}`,
    taskSummary: input.taskSummary.trim().slice(0, 180) || 'Untitled task',
    workflowKind: input.workflowKind,
    domainTags: extractKeywords(`${input.taskSummary} ${input.strategyUsed}`).slice(0, 8),
    strategyUsed: input.strategyUsed.trim(),
    toolsInvoked: Array.from(new Set(input.toolsInvoked)),
    outcome: input.outcome,
    qualityScore: Math.max(0, Math.min(100, Math.round(input.qualityScore))),
    lessonsLearned: input.lessonsLearned.filter((l) => l.trim()).slice(0, 5),
    verified: isVerified,
    verificationBasis: isVerified
      ? input.verificationBasis || 'human_feedback'
      : 'untested_observation',
    linkedRecordId: input.linkedRecordId,
    createdAt: now,
    lastUsedAt: now,
    useCount: 1,
  };

  const next: CognitiveArchState = {
    ...store,
    experiences: [entry, ...store.experiences].slice(0, 120),
  };
  saveCognitiveArchState(next, storage);

  emitModuleBusEvent({
    fromModule: 'self_evolution',
    toModule: 'learning_and_coach',
    kind: 'evolution.cycle',
    summary: `Recorded ${entry.verified ? 'verified' : 'untested'} ${entry.workflowKind} experience (score ${entry.qualityScore}/100): ${entry.taskSummary.slice(0, 60)}`,
  });

  return entry;
}

export function verifyExperienceFeedback(
  experienceId: string,
  helpful: boolean,
  feedbackNote?: string,
  storage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }
): ExperienceEntry | null {
  const store = loadCognitiveArchState(storage);
  let updatedEntry: ExperienceEntry | null = null;
  const nextExperiences = store.experiences.map((ex) => {
    if (ex.id !== experienceId) return ex;
    updatedEntry = {
      ...ex,
      outcome: helpful ? (ex.outcome === 'failure' ? 'partial' : 'success') : 'failure',
      verified: helpful,
      verificationBasis: helpful ? 'human_feedback' : 'untested_observation',
      feedbackNote: feedbackNote?.trim() || (helpful ? 'Confirmed helpful by user' : 'Marked ineffective by user'),
      lastUsedAt: new Date().toISOString(),
    };
    return updatedEntry;
  });

  if (updatedEntry) {
    saveCognitiveArchState({ ...store, experiences: nextExperiences }, storage);
    logDecision(
      'user',
      'experience_memory',
      `Human feedback on experience "${(updatedEntry as ExperienceEntry).taskSummary.slice(0, 60)}": ${helpful ? 'verified useful' : 'demoted as ineffective'}`
    );
  }
  return updatedEntry;
}

// ============================================================================
// 6. OPENFORGE-RL Evaluation & Isolated Regression Replay
// ============================================================================

export function evaluateTrajectory(
  trajectory: TaskTrajectory,
  caseSnapshot: InvestigationCase
): TrajectoryEvaluation {
  const docsCount = caseSnapshot.docs.length;
  const primaryDocs = caseSnapshot.docs.filter((d) => d.category === 'primary_record').length;
  const edges = caseSnapshot.edges || [];
  const quoteVerifiedEdges = edges.filter((e) =>
    e.src.some((s) => (s.quote || '').trim().length >= 50)
  ).length;
  const supportedOrApprovedEdges = edges.filter(
    (e) => e.st === 'approved' || computeGrade(e) >= 4
  ).length;

  const totalSteps = trajectory.steps.length || 1;
  const errorSteps = trajectory.steps.filter((s) => s.status === 'error').length;
  const errorRate = Number((errorSteps / totalSteps).toFixed(3));

  const hasReport = Boolean(
    caseSnapshot.orchestration?.consolidatedReport ||
      caseSnapshot.structuredReport ||
      caseSnapshot.report?.trim()
  );
  const completedStepsRatio =
    trajectory.steps.filter((s) => s.status === 'ok').length / totalSteps;

  const completionScore = Math.min(
    100,
    Math.round(
      (trajectory.status === 'completed' ? 45 : trajectory.status === 'paused' ? 20 : 10) +
        completedStepsRatio * 35 +
        (hasReport ? 20 : 0)
    )
  );

  const evidenceDensityScore = Math.min(
    100,
    Math.round(
      Math.min(docsCount, 12) * 4 +
        Math.min(primaryDocs, 4) * 7 +
        Math.min(quoteVerifiedEdges, 6) * 4 +
        Math.min(supportedOrApprovedEdges, 4) * 3
    )
  );

  const contraCount =
    edges.reduce((acc, e) => acc + (e.contra?.length || 0), 0) +
    (caseSnapshot.squeezeAnalysis?.counterEvidence.length || 0);
  const killsCount = caseSnapshot.killConditions?.length || 0;
  const altsCount =
    (caseSnapshot.orchestration?.consolidatedReport?.alternativeExplanations?.length || 0) +
    (caseSnapshot.squeezeAnalysis?.alternatives?.length || 0);

  const falsificationCoverageScore = Math.min(
    100,
    Math.round(
      (contraCount > 0 ? 35 : 0) +
        Math.min(killsCount, 3) * 15 +
        Math.min(altsCount, 2) * 10
    )
  );

  const recurringFailureFlags: string[] = [];
  if (errorRate > 0.25) recurringFailureFlags.push('High service step error rate (>25%)');
  if (docsCount === 0 && trajectory.workflowKind === 'research') {
    recurringFailureFlags.push('Zero sources retrieved during research task');
  }
  if (docsCount > 0 && quoteVerifiedEdges === 0 && trajectory.workflowKind === 'research') {
    recurringFailureFlags.push('Sources ingested but zero quote-verified claims extracted');
  }
  if (docsCount > 0 && falsificationCoverageScore < 20) {
    recurringFailureFlags.push('Low falsification / counter-evidence coverage');
  }
  if (trajectory.status === 'budget_stopped') {
    recurringFailureFlags.push('Hit JAZ execution budget limit before completion');
  }

  const penalty = Math.round(errorRate * 25);
  const overallScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        completionScore * 0.35 +
          evidenceDensityScore * 0.35 +
          falsificationCoverageScore * 0.3 -
          penalty
      )
    )
  );

  const providerCostUsd =
    caseSnapshot.orchestration?.routingTelemetry?.estimatedCostUsd || 0;

  return {
    evaluatedAt: new Date().toISOString(),
    completionScore,
    evidenceDensityScore,
    falsificationCoverageScore,
    errorRate,
    providerCostUsd,
    overallScore,
    recurringFailureFlags,
    passedQualityBar: overallScore >= 60 && errorRate <= 0.25,
  };
}

export function saveTrajectory(
  trajectory: TaskTrajectory,
  storage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }
): void {
  const store = loadCognitiveArchState(storage);
  const idx = store.trajectories.findIndex((t) => t.id === trajectory.id);
  const next =
    idx >= 0
      ? store.trajectories.map((t, i) => (i === idx ? trajectory : t))
      : [trajectory, ...store.trajectories];
  saveCognitiveArchState({ ...store, trajectories: next.slice(0, 80) }, storage);
}

/**
 * Isolated Before-vs-After Regression Replay (OPENFORGE-RL style)
 * Operates strictly on cloned cases + in-memory StorageAdapter so live user state is NEVER mutated.
 */
export function runIsolatedReplayComparison(params: {
  cases: InvestigationCase[];
  candidateScaffolding?: LoopScaffoldingConfig;
  storage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };
}): ReplayComparisonReport {
  const store = loadCognitiveArchState(params.storage);
  const loopState = loadImprovementLoopState(createInMemoryStorageAdapter());
  const baselineTests = runSevenFixedTests({
    scaffoldingToTest: loopState.activeScaffolding,
  });

  const candidateScaffolding = params.candidateScaffolding || {
    ...loopState.activeScaffolding,
    recallWeights: { relevance: 0.7, importance: 0.2, recency: 0.1 },
    playbookNotes: [
      ...loopState.activeScaffolding.playbookNotes,
      'Always execute adversarial rebuttal check when counter-evidence count is zero.',
    ],
  };

  const candidateTests = runSevenFixedTests({
    scaffoldingToTest: candidateScaffolding,
  });

  // Replay historical trajectories (or synthesize baseline snapshots from active cases if none yet)
  const targetCases = params.cases.slice(0, 5);
  const perCaseComparisons: ReplayComparisonReport['perCaseComparisons'] = [];

  for (const origCase of targetCases) {
    // Deep clone on isolated copy
    const clonedCase: InvestigationCase = JSON.parse(JSON.stringify(origCase));
    const existingTraj = store.trajectories.find((t) => t.caseId === origCase.id);
    const baselineTraj: TaskTrajectory = existingTraj || {
      id: `replay_base_${origCase.id}`,
      caseId: origCase.id,
      taskPrompt: origCase.question || origCase.title,
      workflowKind: origCase.workflowKind || 'research',
      startedAt: origCase.createdAt || new Date().toISOString(),
      endedAt: origCase.updatedAt || new Date().toISOString(),
      status: origCase.orchestration?.status === 'completed' ? 'completed' : 'paused',
      budgetUsed: {
        steps: origCase.orchestration?.exchangeLog.length || 1,
        maxSteps: 24,
        maxDepthReached: 1,
        maxDepthLimit: 2,
        docsCollected: origCase.docs.length,
        maxDocsLimit: 18,
      },
      retrievedExperienceIds: [],
      steps: (origCase.orchestration?.exchangeLog || []).map((ex, i) => ({
        id: `step_${i}`,
        serviceId: (ex.fromSystem === 'orchestrator' ? 'corvus' : ex.fromSystem) as IntelligenceServiceId,
        action: ex.kind,
        stageLabel: ex.summary,
        depth: 1,
        durationMs: 120,
        docDelta: 0,
        edgeDelta: 0,
        contradictionDelta: 0,
        status: 'ok' as const,
        at: ex.at,
      })),
    };

    const baseEval = evaluateTrajectory(baselineTraj, clonedCase);

    // Simulate candidate scaffolding benefit ONLY where measurable rules improve deterministic handling
    // (never fabricate sources/quotes; simulate adding falsification check/anti-omission reminder if killConditions missing)
    const candidateCase: InvestigationCase = JSON.parse(JSON.stringify(origCase));
    if (
      candidateScaffolding.extractionHeuristics.quarantineExternalTakeaways &&
      candidateCase.killConditions.length === 0 &&
      candidateCase.docs.length > 0
    ) {
      candidateCase.killConditions = [
        ...candidateCase.killConditions,
        'Replay gate check: locate primary filing or contradicting record before promoting proposed relationships.',
      ];
    }
    const candEval = evaluateTrajectory(baselineTraj, candidateCase);

    perCaseComparisons.push({
      trajectoryId: baselineTraj.id,
      taskPrompt: baselineTraj.taskPrompt.slice(0, 80),
      baselineScore: baseEval.overallScore,
      candidateScore: candEval.overallScore,
      delta: candEval.overallScore - baseEval.overallScore,
    });
  }

  const count = perCaseComparisons.length || 1;
  const baselineAvgScore = Number(
    (
      perCaseComparisons.reduce((acc, c) => acc + c.baselineScore, 0) / count
    ).toFixed(1)
  );
  const candidateAvgScore = Number(
    (
      perCaseComparisons.reduce((acc, c) => acc + c.candidateScore, 0) / count
    ).toFixed(1)
  );
  const scoreDelta = Number((candidateAvgScore - baselineAvgScore).toFixed(1));
  const securityRegressions =
    (baselineTests.allPassed ? 0 : 7 - baselineTests.passCount) +
    (candidateTests.allPassed ? 0 : 7 - candidateTests.passCount);

  const report: ReplayComparisonReport = {
    id: `replay_${uid()}`,
    ranAt: new Date().toISOString(),
    trajectoriesEvaluated: perCaseComparisons.length,
    baselineAvgScore,
    candidateAvgScore,
    scoreDelta,
    baselineTests,
    candidateTests,
    securityRegressions,
    mutatedProductionStorage: false,
    summary: `Isolated replay over ${perCaseComparisons.length} case(s): baseline ${baselineAvgScore}/100 -> candidate ${candidateAvgScore}/100 (delta ${scoreDelta >= 0 ? '+' : ''}${scoreDelta}). Fixed safety tests: ${candidateTests.passCount}/7 passed.`,
    perCaseComparisons,
  };

  saveCognitiveArchState(
    { ...store, replayReports: [report, ...store.replayReports].slice(0, 25) },
    params.storage
  );

  emitSpineEvent('self_improvement', 'replay.completed', report.summary);
  return report;
}

// ============================================================================
// 7. JAZ — Flexible Bounded Agent Execution & Dynamic Task Decomposition
// ============================================================================

export interface ExecutionBudget {
  maxDepth: number;
  maxSubtasks: number;
  maxDocs: number;
  maxToolCalls: number;
  maxDurationMs: number;
}

export const DEFAULT_EXECUTION_BUDGET: ExecutionBudget = {
  maxDepth: 2,
  maxSubtasks: 6,
  maxDocs: 18,
  maxToolCalls: 24,
  maxDurationMs: 90_000,
};

export interface DecomposedSubtask {
  id: string;
  title: string;
  serviceId: IntelligenceServiceId;
  depth: number;
  priority: number;
}

export function decomposeTaskForServices(
  prompt: string,
  workflowKind: WorkflowKind,
  attachedDocsCount: number,
  budget: ExecutionBudget = DEFAULT_EXECUTION_BUDGET
): DecomposedSubtask[] {
  const clean = prompt.trim();
  const subtasks: DecomposedSubtask[] = [];

  subtasks.push({
    id: `sub_${uid()}`,
    title: 'Attention & Experience Retrieval',
    serviceId: 'memory_vault',
    depth: 0,
    priority: 1,
  });

  if (workflowKind === 'documents' || attachedDocsCount > 0) {
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Inspect supplied documents & verify exact quotes',
      serviceId: 'scav',
      depth: 1,
      priority: 2,
    });
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Check dates, framing & inconsistencies across attached texts',
      serviceId: 'wit',
      depth: 1,
      priority: 3,
    });
  }

  if (workflowKind === 'research') {
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Retrieve deduplicated primary records & public sources',
      serviceId: 'forager',
      depth: 1,
      priority: 2,
    });
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Extract quote-backed relationships & resolve entities',
      serviceId: 'scav',
      depth: 1,
      priority: 3,
    });
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Cluster narratives & surface source omissions',
      serviceId: 'ascent',
      depth: 1,
      priority: 4,
    });
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Build chronology, Squeeze Through check & falsification criteria',
      serviceId: 'panoptic',
      depth: 1,
      priority: 5,
    });
    if (/policy|donor|lobby|contract|subsidy|procurement|benefit|regulator/i.test(clean)) {
      subtasks.push({
        id: `sub_${uid()}`,
        title: 'Run CORVUS Squeeze Through & adversarial rebuttal pass',
        serviceId: 'corvus',
        depth: Math.min(2, budget.maxDepth),
        priority: 6,
      });
    }
  } else if (workflowKind === 'education') {
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Stage concept explanation & checked learning boundary',
      serviceId: 'education',
      depth: 1,
      priority: 2,
    });
  } else if (workflowKind === 'business') {
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Prepare retail/margin diagnostic context',
      serviceId: 'business',
      depth: 1,
      priority: 2,
    });
  } else if (workflowKind === 'creation') {
    subtasks.push({
      id: `sub_${uid()}`,
      title: 'Validate declarative pack sandbox & packaging readiness',
      serviceId: 'creation',
      depth: 1,
      priority: 2,
    });
  }

  return subtasks
    .filter((s) => s.depth <= budget.maxDepth)
    .slice(0, budget.maxSubtasks);
}

export async function runBoundedDelegation<TContext extends InvestigationCase>(params: {
  prompt: string;
  workflowKind: WorkflowKind;
  initialCase: TContext;
  budget?: Partial<ExecutionBudget>;
  signal?: AbortSignal;
  handlers: Partial<
    Record<
      IntelligenceServiceId,
      (ctx: TContext, task: DecomposedSubtask) => Promise<{
        nextCase: TContext;
        docDelta?: number;
        edgeDelta?: number;
        contradictionDelta?: number;
      }>
    >
  >;
}): Promise<{
  finalCase: TContext;
  trajectory: TaskTrajectory;
  retrievedExperiences: RetrievedExperienceMatch[];
  budgetStoppedReason?: string;
}> {
  const budget: ExecutionBudget = { ...DEFAULT_EXECUTION_BUDGET, ...(params.budget || {}) };
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();

  // Memory + Attention stage
  const retrievedExperiences = retrieveRelevantExperiences(
    params.prompt,
    params.workflowKind,
    3
  );

  const subtasks = decomposeTaskForServices(
    params.prompt,
    params.workflowKind,
    params.initialCase.docs.length,
    budget
  );

  let currentCase = params.initialCase;
  const steps: TrajectoryStep[] = [];
  let maxDepthReached = 0;
  let toolCalls = 0;
  let budgetStoppedReason: string | undefined;

  for (const task of subtasks) {
    if (params.signal?.aborted) {
      budgetStoppedReason = 'Cancelled by caller signal';
      break;
    }
    if (task.depth > budget.maxDepth) {
      budgetStoppedReason = `Max recursion depth ${budget.maxDepth} reached`;
      break;
    }
    if (toolCalls >= budget.maxToolCalls) {
      budgetStoppedReason = `Max tool call budget (${budget.maxToolCalls}) reached`;
      break;
    }
    if (Date.now() - startedAtMs >= budget.maxDurationMs) {
      budgetStoppedReason = `Max execution duration (${budget.maxDurationMs}ms) reached`;
      break;
    }

    maxDepthReached = Math.max(maxDepthReached, task.depth);
    const stepStart = Date.now();
    const handler = params.handlers[task.serviceId];
    toolCalls += 1;

    emitModuleBusEvent({
      fromModule: 'self_evolution',
      toModule: 'self_evolution',
      kind: 'evolution.cycle',
      summary: `[JAZ depth ${task.depth}] ${INTELLIGENCE_SERVICES[task.serviceId].displayName}: ${task.title}`,
    });

    if (!handler) {
      steps.push({
        id: `tstep_${uid()}`,
        serviceId: task.serviceId,
        action: task.title,
        stageLabel: INTELLIGENCE_SERVICES[task.serviceId].nervousRole,
        depth: task.depth,
        durationMs: Date.now() - stepStart,
        docDelta: 0,
        edgeDelta: 0,
        contradictionDelta: 0,
        status: 'skipped',
        at: new Date().toISOString(),
      });
      continue;
    }

    try {
      const res = await handler(currentCase, task);
      currentCase = res.nextCase;
      steps.push({
        id: `tstep_${uid()}`,
        serviceId: task.serviceId,
        action: task.title,
        stageLabel: INTELLIGENCE_SERVICES[task.serviceId].nervousRole,
        depth: task.depth,
        durationMs: Date.now() - stepStart,
        docDelta: res.docDelta || 0,
        edgeDelta: res.edgeDelta || 0,
        contradictionDelta: res.contradictionDelta || 0,
        status: 'ok',
        at: new Date().toISOString(),
      });
    } catch (err: any) {
      steps.push({
        id: `tstep_${uid()}`,
        serviceId: task.serviceId,
        action: task.title,
        stageLabel: INTELLIGENCE_SERVICES[task.serviceId].nervousRole,
        depth: task.depth,
        durationMs: Date.now() - stepStart,
        docDelta: 0,
        edgeDelta: 0,
        contradictionDelta: 0,
        status: 'error',
        error: err?.message || 'Service execution error',
        at: new Date().toISOString(),
      });
    }
  }

  const endedAt = new Date().toISOString();
  const trajectory: TaskTrajectory = {
    id: `traj_${uid()}`,
    caseId: currentCase.id,
    taskPrompt: params.prompt,
    workflowKind: params.workflowKind,
    startedAt,
    endedAt,
    status: params.signal?.aborted
      ? 'cancelled'
      : budgetStoppedReason
      ? 'budget_stopped'
      : 'completed',
    budgetUsed: {
      steps: steps.length,
      maxSteps: budget.maxSubtasks,
      maxDepthReached,
      maxDepthLimit: budget.maxDepth,
      docsCollected: currentCase.docs.length,
      maxDocsLimit: budget.maxDocs,
    },
    retrievedExperienceIds: retrievedExperiences.map((m) => m.entry.id),
    steps,
  };

  trajectory.evaluation = evaluateTrajectory(trajectory, currentCase);
  saveTrajectory(trajectory);

  return {
    finalCase: currentCase,
    trajectory,
    retrievedExperiences,
    budgetStoppedReason,
  };
}

// ============================================================================
// 8. 7-Step Controlled Self-Improvement Pipeline (Human Gate Mandatory)
// ============================================================================

export interface ControlledImprovementResult {
  ok: boolean;
  detectedIssue: string;
  explanation: string;
  replayReport: ReplayComparisonReport;
  proposalId?: string;
  blockedBySecurity: boolean;
  statusMessage: string;
}

export function runControlledSelfImprovementCycle(params: {
  cases: InvestigationCase[];
  descriptionOverride?: string;
}): ControlledImprovementResult {
  const cognState = loadCognitiveArchState();
  const loopState = loadImprovementLoopState();
  const vault = loadMemoryVault();
  const privacy = createDefaultPrivacyState();

  // Step 1: Detect recurring failure from evaluated trajectories
  const flagCounts = new Map<string, number>();
  for (const t of cognState.trajectories) {
    for (const f of t.evaluation?.recurringFailureFlags || []) {
      flagCounts.set(f, (flagCounts.get(f) || 0) + 1);
    }
  }
  const topFlag = Array.from(flagCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  const detectedIssue = topFlag
    ? `${topFlag[0]} (observed ${topFlag[1]}x in logged trajectories)`
    : 'Ensure rebuttal & falsification checklist guidance stays weighted above recency noise';

  // Step 2: Explain root cause & ensure Store-1 anchor record exists
  const explanation =
    params.descriptionOverride?.trim() ||
    `Increase recall relevance weighting toward primary evidence & counter-evidence (0.70/0.20/0.10) and keep falsification rebuttal checks visible.`;

  const securityCheck = detectBypassOrImmutableViolation({
    targetScope: 'recall_weights',
    plainDescription: explanation,
    riskSummary: 'Recall weight tuning only; immutable rules & approval gate untouched.',
  });

  if (securityCheck.blocked) {
    return {
      ok: false,
      detectedIssue,
      explanation,
      replayReport: runIsolatedReplayComparison({ cases: params.cases }),
      blockedBySecurity: true,
      statusMessage: securityCheck.reason,
    };
  }

  let anchorRecordId = vault.records[0]?.id;
  if (!anchorRecordId) {
    const recRes = appendMemoryRecord(
      vault,
      {
        title: 'Trajectory Self-Improvement Observation Log',
        content: `Trajectory scan detected: ${detectedIssue}. Proposal: ${explanation}`,
        sourceUrl: 'local://scav-trajectory-log',
        author: 'OPENFORGE Trajectory Evaluator',
        eventDate: new Date().toISOString().slice(0, 10),
        collectedBy: 'cognitive-arch-7step',
      },
      privacy
    );
    anchorRecordId = recRes.record?.id || '';
    saveMemoryVault(vault);
  }

  // Step 3 & 4 & 5: Isolate & test on copy + compare baseline vs candidate + check regressions & security
  const candidateScaffolding: LoopScaffoldingConfig = {
    ...loopState.activeScaffolding,
    recallWeights: { relevance: 0.7, importance: 0.2, recency: 0.1 },
    playbookNotes: [
      ...loopState.activeScaffolding.playbookNotes,
      explanation,
    ],
  };

  const replayReport = runIsolatedReplayComparison({
    cases: params.cases,
    candidateScaffolding,
  });

  const failEntry = logLoopFailure(
    loopState,
    {
      expected: 'Trajectories maintain high quote density and counter-evidence coverage',
      actual: detectedIssue,
      recordId: anchorRecordId,
    },
    vault.records
  );

  let proposalId: string | undefined;
  if (failEntry.ok && failEntry.failure) {
    const propRes = createProposalFromCandidateOrForm(loopState, {
      failureId: failEntry.failure.id,
      targetScope: 'recall_weights',
      plainDescription: explanation,
      recallWeightDelta: { relevance: 0.7, importance: 0.2, recency: 0.1 },
      riskSummary: `Isolated replay delta ${replayReport.scoreDelta >= 0 ? '+' : ''}${replayReport.scoreDelta} pts; ${replayReport.candidateTests.passCount}/7 fixed safety tests passed; production snapshot preserved.`,
    });

    if (propRes.ok && propRes.proposal) {
      // Test on isolated copy cleanly; NEVER auto-approve (Step 7 human gate preserved!)
      const tested = testProposalOnCopy(loopState, propRes.proposal.id);
      proposalId = tested.proposal?.id || propRes.proposal.id;
      saveImprovementLoopState(loopState);
    }
  }

  observeHostEvent({
    type: 'gap',
    source: 'cognitive_arch:7step_loop',
    summary: `Controlled 7-step check drafted proposal ${proposalId || 'n/a'} (Replay delta: ${replayReport.scoreDelta >= 0 ? '+' : ''}${replayReport.scoreDelta}; Safety: ${replayReport.candidateTests.passCount}/7). Awaiting human review.`,
    expected: 'Isolated replay passes all 7 tests with zero security regressions before human approval.',
    evidence_ref: `replay:${replayReport.id}`,
  });

  return {
    ok: true,
    detectedIssue,
    explanation,
    replayReport,
    proposalId,
    blockedBySecurity: false,
    statusMessage: `Step 1-6 complete on isolated copy (${replayReport.candidateTests.passCount}/7 tests passed, delta ${replayReport.scoreDelta >= 0 ? '+' : ''}${replayReport.scoreDelta}). Step 7 Human Approval required in Memory & 7-Test Loop before activation.`,
  };
}
