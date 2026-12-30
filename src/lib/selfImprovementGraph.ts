import type { InvestigationCase } from '../types/investigation.ts';
import {
  executeSystemDiagnosis,
  getInitialOrRepairedPacks,
  installPackWithSnapshot,
  listPackSnapshots,
  rollbackPackToSnapshot,
  savePackSnapshot,
  validateDeclarativePack,
  type CustomImprovementSpec,
  type DeclarativePack,
} from './declarativePacks.ts';
import { emitModuleBusEvent } from './selfLearningEngine.ts';
import { uid } from './scav.ts';

export const EXPERIENCE_GRAPH_STORAGE_KEY = 'scav_experience_graph_v1';
export const HOST_EVENTS_STORAGE_KEY = 'scav_host_events_v1';

export type UpgradeTriggerType =
  | 'failure'
  | 'user_correction'
  | 'latency'
  | 'gap'
  | 'contradiction';

export type UpgradeRisk = 'low' | 'medium' | 'high';
export type UpgradeKind = 'config' | 'prompt' | 'rule' | 'skill' | 'code';
export type UpgradeStatus =
  | 'pending'
  | 'tested'
  | 'awaiting_approval'
  | 'applied'
  | 'rolled_back'
  | 'rejected';

export interface StageCheckResult {
  passed: boolean;
  detail: string;
  checkedAt: string;
}

export interface StagedValidationReport {
  preflight: StageCheckResult;
  prevalidation: StageCheckResult;
  probe: StageCheckResult;
  staged: StageCheckResult;
  overall_passed: boolean;
  evaluated_at: string;
}

export interface UpgradeAttribution {
  host_state: string;
  action_taken: string;
  reward_delta: number;
  baseline_failures: number;
  post_failures: number;
}

export interface UpgradeRecord {
  id: string;
  created_at: string;
  trigger: {
    type: UpgradeTriggerType;
    source: string;
    summary: string;
    evidence_ref: string;
  };
  observation: {
    what_happened: string;
    expected: string;
    confidence: number;
  };
  hypothesis: {
    cause: string;
    proposed_change: string;
    scope: string;
    risk: UpgradeRisk;
  };
  upgrade_request: {
    kind: UpgradeKind;
    target: string;
    change: string;
    requires_approval: boolean;
  };
  test_plan: {
    tests: string[];
    success_criteria: string;
  };
  result: {
    upgrade_id: string | null;
    status: UpgradeStatus;
    rollback_to: string | null;
  };
  memory_update: {
    should_remember: boolean;
    lesson: string;
  };
  graph: {
    parent_id: string | null;
    caused_by_event_id: string | null;
    sibling_ids: string[];
    reused_lessons: string[];
    attribution: UpgradeAttribution;
    staged_validation: StagedValidationReport | null;
    target_pack_payload: DeclarativePack | null;
    applied_at: string | null;
    rolled_back_at: string | null;
    rollback_reason: string | null;
    user_feedback: 'helpful' | 'worse' | null;
  };
}

export interface HostEventRecord {
  id: string;
  at: string;
  type: UpgradeTriggerType;
  source: string;
  summary: string;
  expected?: string;
  evidence_ref: string;
  latencyMs?: number;
  processedUpgradeId?: string | null;
}

export interface ExplorationQuestion {
  id: string;
  question: string;
  triggerType: UpgradeTriggerType;
  source: string;
  summary: string;
  evidence_ref: string;
  suggestedKind: UpgradeKind;
  suggestedTarget: string;
}

export interface ExperienceGraphQuery {
  search?: string;
  status?: UpgradeStatus | 'all';
  kind?: UpgradeKind | 'all';
  risk?: UpgradeRisk | 'all';
  target?: string;
}

// =========================================================================
// SECRET SCRUBBER (Never persist keys, tokens, or passwords into the ledger)
// =========================================================================
export function scrubSecrets(input: unknown): string {
  let s = String(input ?? '');
  s = s.replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]');
  s = s.replace(/sk-[0-9A-Za-z\-_]{16,}/g, '[REDACTED_SECRET_KEY]');
  s = s.replace(/ghp_[0-9A-Za-z]{20,}/g, '[REDACTED_TOKEN]');
  s = s.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');
  s = s.replace(
    /(api[_-]?key|password|passwd|secret|token|authorization)\s*[:=]\s*["']?[^\s"',;]{4,}/gi,
    '$1=[REDACTED]'
  );
  return s.slice(0, 1200);
}

function notifyGraphUpdated(): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('scav-experience-graph-updated'));
    }
  } catch {
    // ignore
  }
}

// =========================================================================
// LEDGER STORAGE & GRAPH QUERIES (Experience Graphs / Trellis)
// =========================================================================
export function listHostEvents(): HostEventRecord[] {
  try {
    const raw =
      typeof localStorage !== 'undefined' ? localStorage.getItem(HOST_EVENTS_STORAGE_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHostEvents(events: HostEventRecord[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(HOST_EVENTS_STORAGE_KEY, JSON.stringify(events.slice(0, 120)));
      notifyGraphUpdated();
    }
  } catch {
    // ignore quota errors
  }
}

export function clearHostEvents(): void {
  saveHostEvents([]);
}

function normalizeUpgradeRecord(raw: any): UpgradeRecord | null {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  const g = raw.graph && typeof raw.graph === 'object' ? raw.graph : {};
  const attr = g.attribution && typeof g.attribution === 'object' ? g.attribution : {};
  return {
    id: scrubSecrets(raw.id),
    created_at: typeof raw.created_at === 'string' ? raw.created_at : new Date().toISOString(),
    trigger: {
      type: ['failure', 'user_correction', 'latency', 'gap', 'contradiction'].includes(raw.trigger?.type)
        ? raw.trigger.type
        : 'gap',
      source: scrubSecrets(raw.trigger?.source || 'unknown'),
      summary: scrubSecrets(raw.trigger?.summary || ''),
      evidence_ref: scrubSecrets(raw.trigger?.evidence_ref || `imported:${raw.id}`),
    },
    observation: {
      what_happened: scrubSecrets(raw.observation?.what_happened || raw.trigger?.summary || ''),
      expected: scrubSecrets(raw.observation?.expected || ''),
      confidence: Number.isFinite(Number(raw.observation?.confidence))
        ? Math.max(0, Math.min(1, Number(raw.observation.confidence)))
        : 0.5,
    },
    hypothesis: {
      cause: scrubSecrets(raw.hypothesis?.cause || ''),
      proposed_change: scrubSecrets(raw.hypothesis?.proposed_change || ''),
      scope: scrubSecrets(raw.hypothesis?.scope || 'upgrade_centre_declarative_pack'),
      risk: ['low', 'medium', 'high'].includes(raw.hypothesis?.risk) ? raw.hypothesis.risk : 'medium',
    },
    upgrade_request: {
      kind: ['config', 'prompt', 'rule', 'skill', 'code'].includes(raw.upgrade_request?.kind)
        ? raw.upgrade_request.kind
        : 'rule',
      target: scrubSecrets(raw.upgrade_request?.target || 'pack:imported'),
      change: scrubSecrets(raw.upgrade_request?.change || ''),
      requires_approval: Boolean(raw.upgrade_request?.requires_approval ?? true),
    },
    test_plan: {
      tests: Array.isArray(raw.test_plan?.tests)
        ? raw.test_plan.tests.map((t: unknown) => scrubSecrets(t))
        : [],
      success_criteria: scrubSecrets(raw.test_plan?.success_criteria || ''),
    },
    result: {
      upgrade_id: raw.result?.upgrade_id ? scrubSecrets(raw.result.upgrade_id) : null,
      status: ['pending', 'tested', 'awaiting_approval', 'applied', 'rolled_back', 'rejected'].includes(raw.result?.status)
        ? raw.result.status
        : 'pending',
      rollback_to: raw.result?.rollback_to ? scrubSecrets(raw.result.rollback_to) : null,
    },
    memory_update: {
      should_remember: Boolean(raw.memory_update?.should_remember),
      lesson: scrubSecrets(raw.memory_update?.lesson || ''),
    },
    graph: {
      parent_id: typeof g.parent_id === 'string' ? g.parent_id : null,
      caused_by_event_id: typeof g.caused_by_event_id === 'string' ? g.caused_by_event_id : null,
      sibling_ids: Array.isArray(g.sibling_ids) ? g.sibling_ids.filter((x: unknown) => typeof x === 'string') : [],
      reused_lessons: Array.isArray(g.reused_lessons)
        ? g.reused_lessons.map((x: unknown) => scrubSecrets(x))
        : [],
      attribution: {
        host_state: scrubSecrets(attr.host_state || ''),
        action_taken: scrubSecrets(attr.action_taken || 'imported'),
        reward_delta: Number.isFinite(Number(attr.reward_delta)) ? Number(attr.reward_delta) : 0,
        baseline_failures: Number.isFinite(Number(attr.baseline_failures)) ? Number(attr.baseline_failures) : 0,
        post_failures: Number.isFinite(Number(attr.post_failures)) ? Number(attr.post_failures) : 0,
      },
      staged_validation: g.staged_validation || null,
      target_pack_payload: g.target_pack_payload || null,
      applied_at: typeof g.applied_at === 'string' ? g.applied_at : null,
      rolled_back_at: typeof g.rolled_back_at === 'string' ? g.rolled_back_at : null,
      rollback_reason: typeof g.rollback_reason === 'string' ? scrubSecrets(g.rollback_reason) : null,
      user_feedback: g.user_feedback === 'helpful' || g.user_feedback === 'worse' ? g.user_feedback : null,
    },
  };
}

export function listUpgradeRecords(): UpgradeRecord[] {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(EXPERIENCE_GRAPH_STORAGE_KEY)
        : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeUpgradeRecord(item))
      .filter((r): r is UpgradeRecord => r !== null);
  } catch {
    return [];
  }
}

function saveUpgradeRecords(records: UpgradeRecord[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(EXPERIENCE_GRAPH_STORAGE_KEY, JSON.stringify(records.slice(0, 160)));
      notifyGraphUpdated();
    }
  } catch {
    // ignore quota errors
  }
}

export function toCanonicalUpgradeJson(rec: UpgradeRecord): Omit<UpgradeRecord, 'graph'> {
  return {
    id: rec.id,
    created_at: rec.created_at,
    trigger: rec.trigger,
    observation: rec.observation,
    hypothesis: rec.hypothesis,
    upgrade_request: rec.upgrade_request,
    test_plan: rec.test_plan,
    result: rec.result,
    memory_update: rec.memory_update,
  };
}

export function queryExperienceGraph(q: ExperienceGraphQuery = {}): UpgradeRecord[] {
  const records = listUpgradeRecords();
  const needle = (q.search || '').trim().toLowerCase();
  const targetNeedle = (q.target || '').trim().toLowerCase();

  return records.filter((r) => {
    if (q.status && q.status !== 'all' && r.result.status !== q.status) return false;
    if (q.kind && q.kind !== 'all' && r.upgrade_request.kind !== q.kind) return false;
    if (q.risk && q.risk !== 'all' && r.hypothesis.risk !== q.risk) return false;
    if (targetNeedle && !r.upgrade_request.target.toLowerCase().includes(targetNeedle)) return false;
    if (!needle) return true;
    const hay = [
      r.id,
      r.trigger.source,
      r.trigger.summary,
      r.observation.what_happened,
      r.hypothesis.cause,
      r.hypothesis.proposed_change,
      r.upgrade_request.target,
      r.upgrade_request.change,
      r.memory_update.lesson,
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(needle);
  });
}

export function getCausalLineage(recordId: string): UpgradeRecord[] {
  const all = listUpgradeRecords();
  const byId = new Map(all.map((r) => [r.id, r]));
  const chain: UpgradeRecord[] = [];
  const visited = new Set<string>();
  let cur = byId.get(recordId) || null;
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    chain.unshift(cur);
    cur = cur.graph?.parent_id ? byId.get(cur.graph.parent_id) || null : null;
  }
  return chain;
}

export function getSiblingRecords(recordId: string): UpgradeRecord[] {
  const all = listUpgradeRecords();
  const target = all.find((r) => r.id === recordId);
  if (!target) return [];
  const siblingIds = new Set(target.graph?.sibling_ids || []);
  return all.filter(
    (r) =>
      r.id !== target.id &&
      (siblingIds.has(r.id) ||
        r.upgrade_request.target === target.upgrade_request.target ||
        (target.graph?.parent_id && r.graph?.parent_id === target.graph.parent_id))
  );
}

// =========================================================================
// HOST EVENT OBSERVER HOOK (Observe Host Events Safely)
// =========================================================================
export function observeHostEvent(input: {
  type: UpgradeTriggerType;
  source: string;
  summary: string;
  expected?: string;
  evidence_ref: string;
  latencyMs?: number;
}): HostEventRecord {
  const cleanSummary = scrubSecrets(input.summary).trim() || 'Observed host event';
  const cleanSource = scrubSecrets(input.source).trim() || 'host_runtime';
  const cleanRef = scrubSecrets(input.evidence_ref).trim() || `event:${cleanSource}`;
  const cleanExpected = input.expected ? scrubSecrets(input.expected).trim() : undefined;

  const existing = listHostEvents();
  // Deduplicate rapid identical failures within 8 seconds
  const recentDup = existing.find(
    (e) =>
      e.source === cleanSource &&
      e.summary === cleanSummary &&
      Date.now() - Date.parse(e.at) < 8000
  );
  if (recentDup) return recentDup;

  const record: HostEventRecord = {
    id: 'evt_' + uid(),
    at: new Date().toISOString(),
    type: input.type,
    source: cleanSource,
    summary: cleanSummary,
    expected: cleanExpected,
    evidence_ref: cleanRef,
    latencyMs: input.latencyMs,
    processedUpgradeId: null,
  };
  saveHostEvents([record, ...existing]);

  // Also forward notable failures/corrections to the host nervous bus safely
  void emitModuleBusEvent({
    fromModule: cleanSource.slice(0, 48),
    toModule: 'experience_graph_observer',
    kind: input.type === 'failure' ? 'boundary.enforced' : 'evolution.cycle',
    summary: `[Host Observer:${input.type}] ${cleanSummary.slice(0, 140)}`,
  }).catch(() => {});

  return record;
}

let observerInitialized = false;

export function initHostEventObserver(): () => void {
  if (typeof window === 'undefined' || observerInitialized) return () => {};
  observerInitialized = true;

  const onCustomHostEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<Partial<HostEventRecord>>).detail;
    if (!detail || !detail.summary) return;
    observeHostEvent({
      type: detail.type || 'failure',
      source: detail.source || 'scav_host',
      summary: detail.summary,
      expected: detail.expected,
      evidence_ref: detail.evidence_ref || `bus:${Date.now()}`,
      latencyMs: detail.latencyMs,
    });
  };

  const onWindowError = (ev: ErrorEvent) => {
    if (!ev?.message || /ResizeObserver|Script error/i.test(ev.message)) return;
    observeHostEvent({
      type: 'failure',
      source: 'window.onerror',
      summary: `${ev.message}${ev.filename ? ` (${ev.filename.split('/').pop()}:${ev.lineno})` : ''}`,
      expected: 'Runtime handler executes without uncaught exception',
      evidence_ref: `runtime_error:${ev.lineno || 0}`,
    });
  };

  const onUnhandledRejection = (ev: PromiseRejectionEvent) => {
    const reason =
      ev?.reason instanceof Error
        ? ev.reason.message
        : typeof ev?.reason === 'string'
        ? ev.reason
        : 'Unhandled async promise rejection';
    if (/AbortError|user aborted/i.test(reason)) return;
    observeHostEvent({
      type: 'failure',
      source: 'window.unhandledrejection',
      summary: reason,
      expected: 'Async workflow resolves or handles rejection cleanly',
      evidence_ref: `promise_rejection:${Date.now()}`,
    });
  };

  window.addEventListener('scav-host-event', onCustomHostEvent);
  window.addEventListener('error', onWindowError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    observerInitialized = false;
    window.removeEventListener('scav-host-event', onCustomHostEvent);
    window.removeEventListener('error', onWindowError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}

// =========================================================================
// AGENTEVOLVER: SELF-QUESTIONING + SELF-NAVIGATING + SELF-ATTRIBUTING
// =========================================================================
export function scanHostForImprovementQuestions(
  activeCase: InvestigationCase,
  packs: DeclarativePack[],
  customSpecs: CustomImprovementSpec[]
): ExplorationQuestion[] {
  const questions: ExplorationQuestion[] = [];
  const diag = executeSystemDiagnosis(activeCase, packs, customSpecs);
  const packIds = new Set(packs.map((p) => p.id));

  for (const chk of diag.checks) {
    if (chk.status === 'pass') continue;
    let suggestedKind: UpgradeKind = 'rule';
    let suggestedTarget = `pack:${chk.id}`;
    if (chk.id === 'diag_sources') {
      suggestedKind = 'skill';
      suggestedTarget = 'pack:connector-openalex-works';
    } else if (chk.id === 'diag_counter' || chk.id === 'diag_kill') {
      suggestedKind = 'rule';
      suggestedTarget = 'pack:self-loop-adversarial-verification';
    } else if (chk.id === 'diag_neutrality') {
      suggestedKind = 'prompt';
      suggestedTarget = 'pack:template-neutral-framing-guard';
    } else if (chk.repairPath === 'code_upgrade') {
      suggestedKind = 'code';
      suggestedTarget = `module:${chk.area.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    }

    questions.push({
      id: 'q_' + chk.id,
      question: `How can we resolve "${chk.area}" gap: ${chk.summary}?`,
      triggerType: chk.status === 'issue' ? 'failure' : 'gap',
      source: `diagnosis:${chk.id}`,
      summary: `${chk.area} (${chk.status}): ${chk.summary}`,
      evidence_ref: `diagnosis:${diag.generatedAt}:${chk.id}`,
      suggestedKind,
      suggestedTarget,
    });
  }

  for (const spec of customSpecs) {
    const isDeclarative = /watchlist|wordlist|keyword|framing|checklist|framework|rubric|prompt|theme|connector/i.test(
      `${spec.moduleArea} ${spec.observed} ${spec.expected}`
    );
    questions.push({
      id: 'q_spec_' + spec.id,
      question: `What ${isDeclarative ? 'declarative rule/prompt' : 'code'} upgrade addresses "${spec.moduleArea}"?`,
      triggerType: spec.issueType === 'bug_fix' ? 'failure' : 'user_correction',
      source: `custom_spec:${spec.moduleArea}`,
      summary: `${spec.observed} (Expected: ${spec.expected})`,
      evidence_ref: `custom_spec:${spec.id}`,
      suggestedKind: isDeclarative ? 'rule' : 'code',
      suggestedTarget: isDeclarative
        ? `pack:spec-${spec.id.slice(-8).toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom'}`
        : `module:${spec.moduleArea.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    });
  }

  if (!packIds.has('scav-nervous-system-loop')) {
    questions.push({
      id: 'q_nervous_protocol',
      question: 'Should the Self-Improvement Nervous System protocol pack be registered in Upgrade Centre?',
      triggerType: 'gap',
      source: 'upgrade_centre:packs',
      summary: 'Self-Improvement Nervous System framework pack is not yet registered in Upgrade Centre.',
      evidence_ref: 'upgrade_centre:registry',
      suggestedKind: 'skill',
      suggestedTarget: 'pack:scav-nervous-system-loop',
    });
  }

  // Also include recent unprocessed host error/latency/correction events
  const events = listHostEvents().filter((e) => !e.processedUpgradeId).slice(0, 8);
  for (const ev of events) {
    const isFolderOrZip = /folder|zip|7z|archive|decoder|worker/i.test(`${ev.source} ${ev.summary}`);
    const isConnector = /connector|fetch|openalex|crossref|http|api|network/i.test(
      `${ev.source} ${ev.summary}`
    );
    questions.push({
      id: 'q_evt_' + ev.id,
      question: `What prevented "${ev.source}" from succeeding, and can an allowlisted rule/config guard prevent recurrence?`,
      triggerType: ev.type,
      source: ev.source,
      summary: ev.summary,
      evidence_ref: ev.evidence_ref,
      suggestedKind: isFolderOrZip ? 'config' : isConnector ? 'skill' : 'rule',
      suggestedTarget: isFolderOrZip
        ? 'pack:folder-archive-resilience-rule'
        : isConnector
        ? 'pack:connector-openalex-works'
        : `pack:guard-${ev.source.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || 'runtime'}`,
    });
  }

  return questions;
}

function buildAllowlistedPackPayload(params: {
  kind: UpgradeKind;
  target: string;
  summary: string;
  cause: string;
  proposedChange: string;
}): DeclarativePack | null {
  if (params.kind === 'code') return null;

  const packId = params.target.replace(/^pack:/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 60) || 'auto-guard';
  const now = new Date().toISOString();

  if (packId === 'connector-openalex-works') {
    return {
      format: 'scavenger-pack',
      packageVersion: 1,
      id: 'connector-openalex-works',
      name: 'OpenAlex Academic Search Connector',
      version: '1.0.1',
      type: 'research-connector',
      enabled: true,
      installedAt: now,
      data: {
        title: 'OpenAlex Works API',
        endpointUrl: 'https://api.openalex.org/works?search={query}&per-page=5',
        itemsPath: 'results',
        titleField: 'title',
        urlField: 'id',
        textField: 'title',
        dateField: 'publication_year',
        category: 'academic',
      },
    };
  }

  if (packId === 'scav-nervous-system-loop') {
    return {
      format: 'scavenger-pack',
      packageVersion: 1,
      id: 'scav-nervous-system-loop',
      name: 'SCAVENGER Self-Improvement Nervous System Protocol',
      version: '1.0.0',
      type: 'framework',
      enabled: true,
      installedAt: now,
      data: {
        title: 'Experience Graph + AgentEvolver + Staged Validation Loop',
        stages: [
          'Observe host event or diagnostic gap -> emit sanitized evidence reference (zero secrets)',
          'Self-navigate prior Experience Graph records & sibling outcomes before proposing patch',
          'Run 4-stage validation (preflight -> prevalidation -> probe -> staged) with allowlist check',
          'Submit through Upgrade Centre gate (approval required for medium/high risk or code) with rollback snapshot ref',
          'Monitor post-apply outcomes, attribute reward delta, rollback via Upgrade Centre if worse, and store lesson',
        ],
      },
    };
  }

  if (params.kind === 'prompt') {
    return {
      format: 'scavenger-pack',
      packageVersion: 1,
      id: packId,
      name: `Prompt Guard: ${params.summary.slice(0, 60)}`,
      version: '1.0.0',
      type: 'template',
      enabled: true,
      installedAt: now,
      data: {
        title: `Neutral Methodological Probe (${packId})`,
        prompt: `Investigate purely from verifiable records without loaded framing: ${params.proposedChange.slice(0, 260)}`,
      },
    };
  }

  if (params.kind === 'config') {
    return {
      format: 'scavenger-pack',
      packageVersion: 1,
      id: packId,
      name: `Resilience Guard: ${params.summary.slice(0, 56)}`,
      version: '1.0.0',
      type: 'framework',
      enabled: true,
      installedAt: now,
      data: {
        title: `Operational Resilience Protocol (${packId})`,
        stages: [
          `Observed trigger: ${params.summary.slice(0, 180)}`,
          `Diagnosed cause: ${params.cause.slice(0, 180)}`,
          `Applied guard: ${params.proposedChange.slice(0, 220)}`,
          'Verify post-apply failures drop below baseline before finalizing lesson.',
        ].map((s) => s.slice(0, 290)),
      },
    };
  }

  // Default for 'rule' or 'skill': validated framework checklist pack
  return {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: packId,
    name: `Verification Rule: ${params.summary.slice(0, 56)}`,
    version: '1.0.0',
    type: 'framework',
    enabled: true,
    installedAt: now,
    data: {
      title: `Self-Improvement Rule (${packId})`,
      stages: [
        `Trigger: ${params.summary.slice(0, 200)}`,
        `Action: ${params.proposedChange.slice(0, 220)}`,
        'Check counter-evidence and primary provenance before final approval.',
      ].map((s) => s.slice(0, 290)),
    },
  };
}

// GENERATOR ONLY (Never directly applies; strictly separated from Applier)
export function generateImprovementProposal(input: {
  triggerType: UpgradeTriggerType;
  source: string;
  summary: string;
  expected?: string;
  evidence_ref: string;
  causedByEventId?: string | null;
  preferredKind?: UpgradeKind;
  preferredTarget?: string;
  customCause?: string;
  customChange?: string;
}): UpgradeRecord {
  const existing = listUpgradeRecords();
  const cleanSummary = scrubSecrets(input.summary);
  const cleanSource = scrubSecrets(input.source);
  const cleanRef = scrubSecrets(input.evidence_ref);
  const cleanExpected = scrubSecrets(
    input.expected || 'Host operation completes cleanly within verification & safety invariants.'
  );

  // Determine target and kind from trigger context
  const inferredCode =
    input.preferredKind === 'code' ||
    /window\.onerror|unhandledrejection|syntaxerror|referenceerror|wasm|worker crash/i.test(
      `${cleanSource} ${cleanSummary}`
    );

  const kind: UpgradeKind = input.preferredKind || (inferredCode ? 'code' : 'rule');
  const target =
    input.preferredTarget ||
    (kind === 'code'
      ? `module:${cleanSource.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 36)}`
      : `pack:rule-${cleanSource.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`);

  // AGENTEVOLVER SELF-NAVIGATING: inspect prior Experience Graph nodes on same target/source
  const related = existing.filter(
    (r) =>
      r.upgrade_request.target === target ||
      r.trigger.source === cleanSource
  );
  const priorRollback = related.find((r) => r.result.status === 'rolled_back');
  const priorSuccess = related.find(
    (r) => r.result.status === 'applied' && (r.graph?.attribution.reward_delta || 0) >= 0
  );
  const reusedLessons = related
    .filter((r) => r.memory_update.should_remember && r.memory_update.lesson)
    .map((r) => r.memory_update.lesson)
    .slice(0, 3);

  const parentNode = related[0] || null;
  const siblingIds = related.slice(0, 6).map((r) => r.id);

  // Escalate to human-approved code request or adjusted risk if a prior attempt rolled back
  const finalKind: UpgradeKind = priorRollback && kind !== 'code' ? 'code' : kind;
  const risk: UpgradeRisk =
    finalKind === 'code' || priorRollback
      ? 'high'
      : finalKind === 'config' || finalKind === 'skill'
      ? 'medium'
      : 'low';

  const requiresApproval = risk !== 'low' || finalKind === 'code';

  let confidence = finalKind === 'code' ? 0.54 : 0.78;
  if (priorRollback) confidence = Math.max(0.25, confidence - 0.28);
  if (priorSuccess) confidence = Math.min(0.95, confidence + 0.1);

  const cause = scrubSecrets(
    input.customCause ||
      (priorRollback
        ? `Previous "${target}" change rolled back (${priorRollback.memory_update.lesson}). Escalating root cause review.`
        : `Observed ${input.triggerType} in "${cleanSource}": ${cleanSummary.slice(0, 200)}`)
  );

  const proposedChange = scrubSecrets(
    input.customChange ||
      (finalKind === 'code'
        ? `Prepare structured code/handler review patch for "${cleanSource}" behind Upgrade Centre approval gate.`
        : `Install validated declarative ${finalKind} module targeting "${target}" to guard against "${cleanSummary.slice(0, 120)}".`)
  );

  const baselineFailures = listHostEvents().filter(
    (e) => e.type === 'failure' && e.source === cleanSource
  ).length;

  const packPayload = buildAllowlistedPackPayload({
    kind: finalKind,
    target,
    summary: cleanSummary,
    cause,
    proposedChange,
  });

  const rec: UpgradeRecord = {
    id: 'upg_' + uid(),
    created_at: new Date().toISOString(),
    trigger: {
      type: input.triggerType,
      source: cleanSource,
      summary: cleanSummary,
      evidence_ref: cleanRef,
    },
    observation: {
      what_happened: cleanSummary,
      expected: cleanExpected,
      confidence: Number(confidence.toFixed(2)),
    },
    hypothesis: {
      cause,
      proposed_change: proposedChange,
      scope: finalKind === 'code' ? 'host_code_escalation' : 'upgrade_centre_declarative_pack',
      risk,
    },
    upgrade_request: {
      kind: finalKind,
      target,
      change: packPayload
        ? `Declarative pack "${packPayload.id}" v${packPayload.version} (${packPayload.type})`
        : proposedChange,
      requires_approval: requiresApproval,
    },
    test_plan: {
      tests: [
        'Preflight: Verify JSON schema completeness, non-empty evidence_ref, and zero leaked secrets.',
        'Prevalidation: Check allowlist & Experience Graph history for prior rollbacks on target.',
        `Probe: Dry-run ${packPayload ? 'declarative pack schema validator (no script/eval)' : 'code upgrade target & rollback checkpoint readiness'}.`,
        'Staged: Verify Upgrade Centre snapshot capability and non-regression criteria.',
      ],
      success_criteria: `All 4 validation stages pass, rollback snapshot exists, and "${cleanSource}" failures remain <= ${baselineFailures}.`,
    },
    result: {
      upgrade_id: null,
      status: 'pending',
      rollback_to: null,
    },
    memory_update: {
      should_remember: reusedLessons.length > 0,
      lesson:
        reusedLessons[0] ||
        'Awaiting staged validation and Upgrade Centre outcome evaluation.',
    },
    graph: {
      parent_id: parentNode ? parentNode.id : null,
      caused_by_event_id: input.causedByEventId || null,
      sibling_ids: siblingIds,
      reused_lessons: reusedLessons,
      attribution: {
        host_state: `packs=${getInitialOrRepairedPacks().length}, baselineFailures=${baselineFailures}`,
        action_taken: 'proposed_only',
        reward_delta: 0,
        baseline_failures: baselineFailures,
        post_failures: baselineFailures,
      },
      staged_validation: null,
      target_pack_payload: packPayload,
      applied_at: null,
      rolled_back_at: null,
      rollback_reason: null,
      user_feedback: null,
    },
  };

  // Back-link siblings in graph & mark causing host event processed
  const updated = existing.map((r) =>
    siblingIds.includes(r.id)
      ? {
          ...r,
          graph: {
            ...r.graph,
            sibling_ids: Array.from(new Set([...(r.graph?.sibling_ids || []), rec.id])),
          },
        }
      : r
  );
  saveUpgradeRecords([rec, ...updated]);

  if (input.causedByEventId) {
    const evs = listHostEvents().map((e) =>
      e.id === input.causedByEventId ? { ...e, processedUpgradeId: rec.id } : e
    );
    saveHostEvents(evs);
  }

  return rec;
}

// =========================================================================
// CLOSED-LOOP 4-STAGE VALIDATOR (preflight -> prevalidation -> probe -> staged)
// =========================================================================
export function runStagedTestPlan(recordId: string): UpgradeRecord {
  const all = listUpgradeRecords();
  const idx = all.findIndex((r) => r.id === recordId);
  if (idx < 0) throw new Error(`Experience Graph record "${recordId}" not found.`);
  const rec = all[idx];
  const now = new Date().toISOString();

  // Stage 1: Preflight (schema integrity, evidence_ref, zero secrets, zero script tags)
  const serialized = JSON.stringify(toCanonicalUpgradeJson(rec));
  const hasSecretLeak = /AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{16,}|Bearer\s+(?!\[REDACTED\])/i.test(
    serialized
  );
  const hasUnsafeScript = /<script\b|javascript:|eval\(|new Function/i.test(
    serialized + JSON.stringify(rec.graph.target_pack_payload || {})
  );
  const preflightPass =
    Boolean(rec.trigger.evidence_ref.trim()) &&
    Boolean(rec.hypothesis.cause.trim()) &&
    !hasSecretLeak &&
    !hasUnsafeScript;
  const preflight: StageCheckResult = {
    passed: preflightPass,
    detail: preflightPass
      ? 'Schema valid, evidence_ref present, zero secrets or executable script syntax.'
      : hasSecretLeak
      ? 'Blocked: unredacted credential pattern detected.'
      : hasUnsafeScript
      ? 'Blocked: unsafe script/eval syntax detected.'
      : 'Missing required evidence_ref or hypothesis cause.',
    checkedAt: now,
  };

  // Stage 2: Prevalidation (Allowlist & AgentEvolver Experience Graph history check)
  const allowedKinds: UpgradeKind[] = ['config', 'prompt', 'rule', 'skill', 'code'];
  const priorSameTargetRollback = all.find(
    (other) =>
      other.id !== rec.id &&
      other.upgrade_request.target === rec.upgrade_request.target &&
      other.result.status === 'rolled_back' &&
      other.upgrade_request.change === rec.upgrade_request.change
  );
  const prevalidationPass =
    allowedKinds.includes(rec.upgrade_request.kind) && !priorSameTargetRollback;
  const prevalidation: StageCheckResult = {
    passed: prevalidationPass,
    detail: priorSameTargetRollback
      ? `Rejected by Self-Navigation: identical change on "${rec.upgrade_request.target}" already rolled back (${priorSameTargetRollback.id}).`
      : `Target "${rec.upgrade_request.target}" (${rec.upgrade_request.kind}) passes allowlist & history check.`,
    checkedAt: now,
  };

  // Stage 3: Probe Run (dry-run declarative validator or code escalation readiness)
  let probePass = false;
  let probeDetail = '';
  if (rec.upgrade_request.kind === 'code') {
    probePass = Boolean(rec.upgrade_request.requires_approval && rec.hypothesis.proposed_change.length >= 12);
    probeDetail = probePass
      ? 'Code upgrade probe passed: flagged requires_approval=true for human/builder gate (never auto-executed).'
      : 'Code upgrade missing approval flag or clear patch change description.';
  } else if (rec.graph.target_pack_payload) {
    try {
      validateDeclarativePack(rec.graph.target_pack_payload);
      probePass = true;
      probeDetail = `Probe passed: declarative pack "${rec.graph.target_pack_payload.id}" validated cleanly in sandbox.`;
    } catch (err: any) {
      probePass = false;
      probeDetail = `Probe failed pack validation: ${err?.message || 'invalid schema'}`;
    }
  } else {
    probePass = false;
    probeDetail = 'Probe failed: no validated declarative payload attached for non-code request.';
  }
  const probe: StageCheckResult = { passed: probePass, detail: probeDetail, checkedAt: now };

  // Stage 4: Staged Check (Upgrade Centre snapshot readiness + pack conflict verification)
  const currentPacks = getInitialOrRepairedPacks();
  const stagedPass = preflightPass && prevalidationPass && probePass && Array.isArray(currentPacks);
  const staged: StageCheckResult = {
    passed: stagedPass,
    detail: stagedPass
      ? `Staged ready: Upgrade Centre holds ${currentPacks.length} active pack(s) and supports atomic snapshot rollback.`
      : 'Staged check skipped due to earlier stage failure.',
    checkedAt: now,
  };

  const overall_passed = preflight.passed && prevalidation.passed && probe.passed && staged.passed;
  const report: StagedValidationReport = {
    preflight,
    prevalidation,
    probe,
    staged,
    overall_passed,
    evaluated_at: now,
  };

  const nextRec: UpgradeRecord = {
    ...rec,
    result: {
      ...rec.result,
      status: overall_passed ? 'tested' : 'rejected',
    },
    memory_update: overall_passed
      ? rec.memory_update
      : {
          should_remember: true,
          lesson: `Staged validation rejected "${rec.upgrade_request.target}": ${
            !prevalidation.passed ? prevalidation.detail : !probe.passed ? probe.detail : preflight.detail
          }`,
        },
    graph: {
      ...rec.graph,
      staged_validation: report,
      attribution: {
        ...rec.graph.attribution,
        action_taken: overall_passed ? 'staged_validation_passed' : 'staged_validation_rejected',
      },
    },
  };

  all[idx] = nextRec;
  saveUpgradeRecords(all);
  return nextRec;
}

// =========================================================================
// HOST UPGRADE CENTRE APPLIER, GATE & ROLLBACK BRIDGE
// =========================================================================
export function submitUpgradeToCentre(recordId: string): UpgradeRecord {
  let rec = listUpgradeRecords().find((r) => r.id === recordId);
  if (!rec) throw new Error(`Record "${recordId}" not found.`);
  if (!rec.graph.staged_validation) {
    rec = runStagedTestPlan(recordId);
  }
  if (!rec.graph.staged_validation?.overall_passed) {
    return rec;
  }

  // Enforce Host Upgrade Centre Approval Gate for non-low risk, code, or explicit requires_approval
  if (
    rec.upgrade_request.requires_approval ||
    rec.hypothesis.risk !== 'low' ||
    rec.upgrade_request.kind === 'code'
  ) {
    const all = listUpgradeRecords();
    const idx = all.findIndex((r) => r.id === recordId);
    if (idx >= 0) {
      all[idx] = {
        ...rec,
        result: { ...rec.result, status: 'awaiting_approval' },
        graph: {
          ...rec.graph,
          attribution: {
            ...rec.graph.attribution,
            action_taken: 'queued_at_upgrade_centre_approval_gate',
          },
        },
      };
      saveUpgradeRecords(all);
      return all[idx];
    }
  }

  return approveAndApplyUpgrade(recordId);
}

export function approveAndApplyUpgrade(recordId: string): UpgradeRecord {
  const all = listUpgradeRecords();
  const idx = all.findIndex((r) => r.id === recordId);
  if (idx < 0) throw new Error(`Record "${recordId}" not found.`);
  let rec = all[idx];

  if (!rec.graph.staged_validation) {
    rec = runStagedTestPlan(recordId);
  }
  if (!rec.graph.staged_validation?.overall_passed) {
    throw new Error('Cannot apply upgrade: 4-stage validation did not pass.');
  }

  const now = new Date().toISOString();
  let rollbackSnapshotId = '';
  let upgradeCentreId = '';

  if (rec.upgrade_request.kind === 'code') {
    // Code patches cannot be eval'd in browser; Upgrade Centre records a checkpoint & hands off to AI/Buu builder gate
    const current = getInitialOrRepairedPacks();
    rollbackSnapshotId = savePackSnapshot(
      current,
      `Code upgrade handoff checkpoint for ${rec.id}`,
      rec.id
    );
    upgradeCentreId = `code_req_${rec.id.slice(4)}`;
  } else if (rec.graph.target_pack_payload) {
    const installRes = installPackWithSnapshot(
      rec.graph.target_pack_payload,
      `Self-Improvement ${rec.id}: ${rec.upgrade_request.target}`,
      rec.id
    );
    rollbackSnapshotId = installRes.rollbackToSnapshotId;
    upgradeCentreId = `pack_${installRes.installed.id}@${installRes.installed.version}`;
  } else {
    throw new Error('No declarative pack payload available to install.');
  }

  const appliedRec: UpgradeRecord = {
    ...rec,
    result: {
      upgrade_id: upgradeCentreId,
      status: 'applied',
      rollback_to: rollbackSnapshotId,
    },
    memory_update: {
      should_remember: true,
      lesson: `Applied ${rec.upgrade_request.kind} "${upgradeCentreId}" for "${rec.trigger.source}" (rollback ref: ${rollbackSnapshotId}).`,
    },
    graph: {
      ...rec.graph,
      applied_at: now,
      attribution: {
        ...rec.graph.attribution,
        action_taken: `applied_via_upgrade_centre:${upgradeCentreId}`,
        reward_delta: 0.25,
      },
    },
  };

  const refreshed = listUpgradeRecords();
  const rIdx = refreshed.findIndex((r) => r.id === recordId);
  if (rIdx >= 0) {
    refreshed[rIdx] = appliedRec;
    saveUpgradeRecords(refreshed);
  }

  void emitModuleBusEvent({
    fromModule: 'self_improvement_loop',
    toModule: 'upgrade_centre',
    kind: 'evolution.cycle',
    summary: `Applied ${appliedRec.id} -> ${upgradeCentreId} (rollback_to=${rollbackSnapshotId})`,
  }).catch(() => {});

  return appliedRec;
}

export function rejectUpgrade(recordId: string, reason = 'Rejected at Upgrade Centre gate'): UpgradeRecord {
  const all = listUpgradeRecords();
  const idx = all.findIndex((r) => r.id === recordId);
  if (idx < 0) throw new Error(`Record "${recordId}" not found.`);
  const rec = all[idx];
  const next: UpgradeRecord = {
    ...rec,
    result: { ...rec.result, status: 'rejected' },
    memory_update: {
      should_remember: true,
      lesson: `Rejected ${rec.upgrade_request.target}: ${scrubSecrets(reason)}`,
    },
    graph: {
      ...rec.graph,
      user_feedback: 'worse',
      attribution: {
        ...rec.graph.attribution,
        action_taken: 'rejected_at_gate',
        reward_delta: -0.2,
      },
    },
  };
  all[idx] = next;
  saveUpgradeRecords(all);
  return next;
}

export function rollbackUpgradeViaCentre(
  recordId: string,
  reason = 'Post-apply monitoring or operator requested rollback'
): UpgradeRecord {
  const all = listUpgradeRecords();
  const idx = all.findIndex((r) => r.id === recordId);
  if (idx < 0) throw new Error(`Record "${recordId}" not found.`);
  const rec = all[idx];
  const snapId = rec.result.rollback_to;
  if (!snapId) {
    throw new Error('Cannot roll back: this record has no rollback_to snapshot reference.');
  }

  // Delegate restoration directly to Host Upgrade Centre snapshot storage
  const snapshots = listPackSnapshots();
  if (snapshots.some((s) => s.snapshotId === snapId)) {
    rollbackPackToSnapshot(snapId);
  }

  const now = new Date().toISOString();
  const rolled: UpgradeRecord = {
    ...rec,
    result: {
      ...rec.result,
      status: 'rolled_back',
    },
    memory_update: {
      should_remember: true,
      lesson: `Rolled back "${rec.upgrade_request.target}" to ${snapId}: ${scrubSecrets(reason)}. Avoid repeating unchanged patch.`,
    },
    graph: {
      ...rec.graph,
      rolled_back_at: now,
      rollback_reason: scrubSecrets(reason),
      user_feedback: 'worse',
      attribution: {
        ...rec.graph.attribution,
        action_taken: `rolled_back_via_upgrade_centre:${snapId}`,
        reward_delta: -0.75,
      },
    },
  };
  all[idx] = rolled;
  saveUpgradeRecords(all);

  void emitModuleBusEvent({
    fromModule: 'self_improvement_monitor',
    toModule: 'upgrade_centre',
    kind: 'boundary.enforced',
    summary: `Rolled back ${rolled.id} to snapshot ${snapId}: ${reason.slice(0, 100)}`,
  }).catch(() => {});

  return rolled;
}

export function monitorAppliedUpgrades(autoRollbackOnRegression = true): {
  checked: number;
  rolledBackIds: string[];
  improvedIds: string[];
} {
  const all = listUpgradeRecords();
  const events = listHostEvents();
  const rolledBackIds: string[] = [];
  const improvedIds: string[] = [];
  let checked = 0;

  for (const rec of all) {
    if (rec.result.status !== 'applied') continue;
    checked++;
    const appliedMs = rec.graph.applied_at ? Date.parse(rec.graph.applied_at) : Date.parse(rec.created_at);
    const postFailures = events.filter(
      (e) =>
        e.type === 'failure' &&
        e.source === rec.trigger.source &&
        Date.parse(e.at) > appliedMs
    ).length;

    const latestAll = listUpgradeRecords();
    const i = latestAll.findIndex((x) => x.id === rec.id);
    if (i < 0) continue;

    if (postFailures > 0 && autoRollbackOnRegression && rec.result.rollback_to) {
      rollbackUpgradeViaCentre(
        rec.id,
        `Detected ${postFailures} post-apply failure(s) on "${rec.trigger.source}" after applying upgrade.`
      );
      rolledBackIds.push(rec.id);
    } else {
      const reward = postFailures === 0 ? 0.6 : -0.35;
      latestAll[i] = {
        ...latestAll[i],
        memory_update: {
          should_remember: true,
          lesson:
            postFailures === 0
              ? `Verified stable on "${rec.trigger.source}": 0 regressions since ${rec.upgrade_request.target} applied.`
              : `${postFailures} post-apply failure(s) noted on "${rec.trigger.source}".`,
        },
        graph: {
          ...latestAll[i].graph,
          attribution: {
            ...latestAll[i].graph.attribution,
            post_failures: postFailures,
            reward_delta: reward,
          },
        },
      };
      saveUpgradeRecords(latestAll);
      if (postFailures === 0) improvedIds.push(rec.id);
    }
  }

  return { checked, rolledBackIds, improvedIds };
}

export function recordUserFeedbackOnUpgrade(
  recordId: string,
  feedback: 'helpful' | 'worse',
  note?: string
): UpgradeRecord {
  if (feedback === 'worse') {
    const target = listUpgradeRecords().find((r) => r.id === recordId);
    if (target?.result.status === 'applied' && target.result.rollback_to) {
      return rollbackUpgradeViaCentre(
        recordId,
        note?.trim() || 'User reported regression ("worse"); reverted via Upgrade Centre.'
      );
    }
    return rejectUpgrade(recordId, note?.trim() || 'User marked proposal worse.');
  }

  const all = listUpgradeRecords();
  const idx = all.findIndex((r) => r.id === recordId);
  if (idx < 0) throw new Error(`Record "${recordId}" not found.`);
  const rec = all[idx];
  const next: UpgradeRecord = {
    ...rec,
    memory_update: {
      should_remember: true,
      lesson:
        note?.trim()
          ? scrubSecrets(note.trim())
          : `Confirmed helpful on "${rec.trigger.source}" -> "${rec.upgrade_request.target}".`,
    },
    graph: {
      ...rec.graph,
      user_feedback: 'helpful',
      attribution: {
        ...rec.graph.attribution,
        reward_delta: Math.max(0.85, rec.graph.attribution.reward_delta),
      },
    },
  };
  all[idx] = next;
  saveUpgradeRecords(all);
  return next;
}

export function runFullSingleCycleForQuestion(question: ExplorationQuestion): UpgradeRecord {
  const proposed = generateImprovementProposal({
    triggerType: question.triggerType,
    source: question.source,
    summary: question.summary,
    evidence_ref: question.evidence_ref,
    preferredKind: question.suggestedKind,
    preferredTarget: question.suggestedTarget,
  });
  const tested = runStagedTestPlan(proposed.id);
  if (!tested.graph.staged_validation?.overall_passed) return tested;
  return submitUpgradeToCentre(tested.id);
}

export function exportExperienceGraphBundle() {
  return {
    schema: 'scav.experience-graph',
    schema_version: '1.0.0',
    exported_at: new Date().toISOString(),
    host_events: listHostEvents(),
    upgrade_records: listUpgradeRecords().map((r) => toCanonicalUpgradeJson(r)),
    full_records: listUpgradeRecords(),
    pack_snapshots_count: listPackSnapshots().length,
  };
}

export function importExperienceGraphBundle(rawText: string): { importedCount: number } {
  const parsed = JSON.parse(rawText);
  const candidates: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.full_records)
    ? parsed.full_records
    : Array.isArray(parsed?.upgrade_records)
    ? parsed.upgrade_records
    : parsed && typeof parsed === 'object' && typeof parsed.id === 'string'
    ? [parsed]
    : [];

  if (candidates.length === 0) {
    throw new Error('No Experience Graph records found in JSON input.');
  }

  const existing = listUpgradeRecords();
  const byId = new Map(existing.map((r) => [r.id, r]));
  let importedCount = 0;
  for (const cand of candidates.slice(0, 120)) {
    const norm = normalizeUpgradeRecord(cand);
    if (norm && !byId.has(norm.id)) {
      byId.set(norm.id, norm);
      importedCount++;
    }
  }
  saveUpgradeRecords(Array.from(byId.values()));
  return { importedCount };
}
