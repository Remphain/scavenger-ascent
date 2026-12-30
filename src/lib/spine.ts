import type { InvestigationCase } from '../types/investigation.ts';
import { computePubKey, distinctPublications, norm, uid } from './scav.ts';

export type GlowState = 'here' | 'done' | 'check' | 'blocked' | 'unreached' | 'flash';

export type EvidenceGradeLabel = 'supported (multiple roots)' | 'disputed' | 'unproven (so far)';

export type ClaimKind = 'fact' | 'opinion' | 'prediction';

export type CollapseType =
  | 'report laundering'
  | 'research consensus'
  | 'funded pipeline'
  | 'thin reality';

export const SEVEN_DRIVERS = [
  'Money',
  'Power',
  'Fear/protection',
  'Reputation',
  'Timing',
  'Access',
  'Silence',
] as const;

export type DriverKind = (typeof SEVEN_DRIVERS)[number];

export interface DriverEntry {
  driver: DriverKind;
  side: string;
  confirmEvidence: string;
  ruleOutEvidence: string;
  innocentExplanation: string;
  driverGrade: EvidenceGradeLabel;
  markedPossible: boolean;
}

export interface RootTraceRow {
  id: string;
  sourceTitle: string;
  originRoot: string;
  institution: string;
  funder: string;
  interest: string;
  verified: boolean;
  date: string;
  url?: string;
}

export interface SqueezeThroughRecord {
  id: string;
  publicWrapper: string;
  construction: string;
  beneficiary: string;
  draftingRecord: string;
  moneyTrace: string;
  asymmetry: string;
  absenceOfOpenDebate: string;
  competingStory: string;
  status: 'pattern consistent' | 'supported (multiple roots)' | 'unproven (so far)';
}

export interface EvidenceLineClaim {
  id: string;
  text: string;
  kind: ClaimKind;
  originRoot: string;
  rootCount: number;
  verifiedOrigin: boolean;
  rootTraceRows: RootTraceRow[];
  collapseType: CollapseType;
  appearedDate: string;
  eventDate: string;
  pileUpFlag: boolean;
  side: string;
  drivers: DriverEntry[];
  competingStory: string;
  grade: EvidenceGradeLabel;
  gradeReason: string;
  datedFalseCheck: string;
  critiqueNote: string;
  place?: string;
  lat?: number;
  lng?: number;
}

export interface EvidenceLineState {
  actors: Array<{ id: string; name: string; role: string; datedFalseStatementsCheck: string }>;
  claims: EvidenceLineClaim[];
  squeezeRecords: SqueezeThroughRecord[];
  updatedAt: string;
}

export interface ProvenanceNode {
  id: string;
  kind: 'claim' | 'source' | 'event';
  title: string;
  place: string;
  date: string;
  lat: number;
  lng: number;
  step: string;
  grade: EvidenceGradeLabel;
  gradeReason: string;
  rootCount: number;
  singleSource: boolean;
  verified: boolean;
  origins: Array<{ label: string; verified: boolean; pubKey?: string; url?: string }>;
  timingNote: string;
  possibleDriver?: {
    label: string;
    side: string;
    confirmEvidence: string;
    ruleOutEvidence: string;
    innocentExplanation: string;
  };
  competingStory: string;
  chainStatus: Record<string, GlowState>;
  rawRef?: string;
}

export type ProvenanceArcType =
  | 'same_origin'
  | 'time_sequence'
  | 'unverified_link'
  | 'shared_actor';

export interface ProvenanceArc {
  id: string;
  fromId: string;
  toId: string;
  type: ProvenanceArcType;
  label: string;
}

export interface ProvenanceFlagPill {
  id: string;
  kind: 'cluster' | 'gap' | 'sequence' | 'pile_up' | 'supported';
  shortLabel: string;
  exactWording: string;
  nodeIds: string[];
  detail: DetailSheetItem;
}

export interface ProvenanceGraph {
  nodes: ProvenanceNode[];
  arcs: ProvenanceArc[];
  flags: ProvenanceFlagPill[];
  counts: {
    events: number;
    claims: number;
    sources: number;
    roots: number;
    singleSourceFlags: number;
    supportedFlags: number;
  };
  isDemoData: boolean;
}

export interface DetailSheetItem {
  title: string;
  badges: string[];
  place: string;
  date: string;
  step: string;
  grade: EvidenceGradeLabel;
  gradeReason: string;
  origins: Array<{ label: string; verified: boolean; url?: string }>;
  rawRef?: string;
  rootCount: number;
  singleSource: boolean;
  timingNote: string;
  possibleDriver?: {
    label: string;
    side: string;
    confirmEvidence: string;
    ruleOutEvidence: string;
    innocentExplanation: string;
  };
  competingStory: string;
  chainStatus?: Array<{ label: string; state: GlowState; reason: string }>;
  savePayload?: {
    statement: string;
    grade: EvidenceGradeLabel;
    reason: string;
  };
  isDemoData?: boolean;
}

export interface PlaybookDefinition {
  id: string;
  name: string;
  purpose: string;
  triggerKeywords: string[];
  steps: string[];
  needs: string[];
  editable?: boolean;
  source: 'built-in' | 'approved-proposal';
}

export interface SpineDecisionLogEntry {
  id: string;
  at: string;
  actor: 'user' | 'app' | 'loop' | 'andre';
  area: string;
  summary: string;
}

export interface SpineBusEvent {
  id: string;
  at: string;
  type: string;
  destination: string;
  message: string;
}

export const SESSION_AI_BUDGET_CAP = 20;
export const SESSION_AI_BUDGET_WARNING_AT = 5;

export interface BudgetState {
  freeTierDailyCap: number;
  freeTierUsedToday: number;
  selfImprovementCap: number;
  selfImprovementUsed: number;
  lastResetDate: string;
}

export interface BudgetSummary {
  cap: number;
  userWorkUsed: number;
  selfImprovementUsed: number;
  totalUsed: number;
  remaining: number;
  warning: boolean;
  exhausted: boolean;
  message: string | null;
}

export type AndreLevelKey = 'simpler' | 'standard' | 'deeper';

export interface LearningLedgerEntry {
  id: string;
  at: string;
  door: 'School (Gr 1–12)' | 'University & College' | 'Lifelong Learning' | 'Direct';
  topic: string;
  note: string;
  level: AndreLevelKey;
  assessedWork: boolean;
  overrideLogged: boolean;
}

export interface UpgradeProposalCard {
  id: string;
  createdAt: string;
  playbookId: string;
  title: string;
  diff: string;
  citations: Array<{ id: string; title: string; url: string; status: string }>;
  replaySummary: string;
  whatImproved: string;
  whatMightBreak: string;
  couldNotTest: string;
  budgetCost: string;
  status: 'pending_approval' | 'approved' | 'rejected';
  packPayload?: Array<Record<string, unknown>>;
}

const EVID_LINE_KEY = 'scav_v115_evidence_line_v1';
const PLAYBOOKS_KEY = 'scav_v115_playbooks_v1';
const DECISION_LOG_KEY = 'scav_v115_decision_log_v1';
const BUDGET_KEY = 'scav_v115_budget_v1';
const LEARNING_LEDGER_KEY = 'scav_v115_learning_ledger_v1';
const PROPOSALS_KEY = 'scav_v115_upgrade_proposals_v1';

export const DEFAULT_PLAYBOOKS: PlaybookDefinition[] = [
  {
    id: 'pb_evidence_line',
    name: 'Evidence Line Playbook',
    purpose: 'Walk a contested claim through Step 0 and Steps 1–7 before showing any grade.',
    triggerKeywords: ['claim', 'true', 'false', 'disputed', 'contested', 'prove', 'accused', 'report'],
    steps: [
      'Step 0: Enumerate all actors / sides equally.',
      'Step 1: Split material into fact, opinion, or prediction.',
      'Step 2: Trace every item to its first origin source.',
      'Step 3: Count distinct origin roots and draw the collapse trace.',
      'Step 4: Place timing beside the competing story and flag pile-ups.',
      'Step 5: Check Interests & Hidden Drivers (all sides, innocent explanation required).',
      'Step 7: Draft the strongest Competing Story BEFORE grading.',
      'Step 6: Apply grade (supported (multiple roots) / disputed / unproven (so far)).',
      'Critique: Challenge grade, competing story, and dated false statements.',
    ],
    needs: ['At least 1 source or statement', 'Human approval (GO / EDIT / STOP)'],
    source: 'built-in',
  },
  {
    id: 'pb_squeeze_through',
    name: 'Squeeze-Through Trace Playbook',
    purpose: 'Separate public wrapper, quiet routing construction, and concentrated beneficiary.',
    triggerKeywords: ['policy', 'bill', 'clause', 'zoning', 'exemption', 'contract', 'squeeze', 'beneficiary'],
    steps: [
      'Record Layer 1: Public wrapper (speeches, press releases, popular frame).',
      'Record Layer 2: Construction (clause, schedule, zoning, exemption, briefing).',
      'Record Layer 3: Beneficiary (contract, land, licence, regulatory relief).',
      'Check drafting record, money trace, asymmetry, and absence of open debate.',
      'Write strongest Competing Story (public benefit real, standard drafting).',
      'Keep status at "pattern consistent" until primary paperwork arrives.',
    ],
    needs: ['Named policy/contract/decision', 'Human review of each document link'],
    source: 'built-in',
  },
  {
    id: 'pb_claim_triage',
    name: 'Tea Room Claim Triage',
    purpose: 'Quick offline triage of spoken or pasted statements before saving flags to Evidence.',
    triggerKeywords: ['heard', 'said', 'rumor', 'rumour', 'quote', 'speech', 'audio', 'tea'],
    steps: [
      'Capture statement (typed, speech typing, or pasted transcript).',
      'Scan wording for sweeping absolutes and speculative cues.',
      'Match keywords against saved Case Sources and Library documents.',
      'Run line-by-line WIT check for dates, ages, places, and numbers.',
      'Save real findings as flags (never verdicts) to Evidence.',
    ],
    needs: ['Statement text or speech input'],
    source: 'built-in',
  },
  {
    id: 'pb_gateway_check',
    name: 'Research Gateway Check',
    purpose: 'Verify provenance metadata (existence, status, licence) from arXiv or PubMed.',
    triggerKeywords: ['paper', 'arxiv', 'pubmed', 'study', 'clinical', 'preprint', 'doi', 'pmid'],
    steps: [
      'Pick gateway by responsibility match (arXiv vs PubMed; say if none fits).',
      'Verify existence, authors, date, licence, and retraction status only.',
      'Label figures/equations "not inspected" if only abstract was read.',
      'Mark anything uncheckable offline as "not-checked" with manual link-out.',
    ],
    needs: ['Search term or identifier', 'Network (optional; manual link-out offline)'],
    source: 'built-in',
  },
];

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable or full
  }
}

// --- Event Bus ---
type BusListener = (ev: SpineBusEvent) => void;
const busListeners = new Set<BusListener>();
let recentBusEvents: SpineBusEvent[] = [];

export function emitSpineEvent(destination: string, type: string, message: string): SpineBusEvent {
  const ev: SpineBusEvent = {
    id: `ev_${uid()}`,
    at: new Date().toISOString(),
    type,
    destination,
    message,
  };
  recentBusEvents = [ev, ...recentBusEvents].slice(0, 80);
  busListeners.forEach((fn) => {
    try {
      fn(ev);
    } catch {
      // Never break emitters
    }
  });
  return ev;
}

export function subscribeSpineEvents(listener: BusListener): () => void {
  busListeners.add(listener);
  return () => busListeners.delete(listener);
}

export function getRecentSpineEvents(): SpineBusEvent[] {
  return recentBusEvents;
}

// --- Decision Log ---
export function loadDecisionLog(): SpineDecisionLogEntry[] {
  return safeRead<SpineDecisionLogEntry[]>(DECISION_LOG_KEY, []);
}

export function logDecision(
  actor: SpineDecisionLogEntry['actor'],
  area: string,
  summary: string
): SpineDecisionLogEntry[] {
  const entry: SpineDecisionLogEntry = {
    id: `dec_${uid()}`,
    at: new Date().toISOString(),
    actor,
    area,
    summary,
  };
  const next = [entry, ...loadDecisionLog()].slice(0, 200);
  safeWrite(DECISION_LOG_KEY, next);
  emitSpineEvent(area, 'decision.logged', summary);
  return next;
}

// --- Budget Governor (20 AI calls per session maximum; warning at 5; hard stop at 0) ---
export function loadBudgetState(): BudgetState {
  const today = new Date().toISOString().slice(0, 10);
  const current = safeRead<BudgetState>(BUDGET_KEY, {
    freeTierDailyCap: SESSION_AI_BUDGET_CAP,
    freeTierUsedToday: 0,
    selfImprovementCap: SESSION_AI_BUDGET_CAP,
    selfImprovementUsed: 0,
    lastResetDate: today,
  });
  if (current.lastResetDate !== today) {
    const reset: BudgetState = {
      freeTierDailyCap: SESSION_AI_BUDGET_CAP,
      freeTierUsedToday: 0,
      selfImprovementCap: SESSION_AI_BUDGET_CAP,
      selfImprovementUsed: 0,
      lastResetDate: today,
    };
    safeWrite(BUDGET_KEY, reset);
    return reset;
  }
  return {
    ...current,
    freeTierDailyCap: SESSION_AI_BUDGET_CAP,
    selfImprovementCap: SESSION_AI_BUDGET_CAP,
  };
}

export function getBudgetSummary(st: BudgetState = loadBudgetState()): BudgetSummary {
  const cap = SESSION_AI_BUDGET_CAP;
  const userWorkUsed = Math.max(0, st.freeTierUsedToday || 0);
  const selfImprovementUsed = Math.max(0, st.selfImprovementUsed || 0);
  const totalUsed = userWorkUsed + selfImprovementUsed;
  const remaining = Math.max(0, cap - totalUsed);
  const exhausted = remaining === 0;
  const warning = !exhausted && remaining <= SESSION_AI_BUDGET_WARNING_AT;
  const message = exhausted
    ? 'Session AI budget reached (0 of 20 remaining). Stopped cleanly — no further AI calls were run, and items requiring AI review remain not-checked.'
    : warning
    ? `Budget warning: only ${remaining} of ${cap} AI calls remaining this session.`
    : null;
  return {
    cap,
    userWorkUsed,
    selfImprovementUsed,
    totalUsed,
    remaining,
    warning,
    exhausted,
    message,
  };
}

export function consumeBudget(kind: 'general' | 'self_improvement', units = 1): BudgetState {
  const st = loadBudgetState();
  const summary = getBudgetSummary(st);
  if (summary.remaining < units) {
    return st;
  }
  const next: BudgetState =
    kind === 'self_improvement'
      ? { ...st, selfImprovementUsed: st.selfImprovementUsed + units }
      : { ...st, freeTierUsedToday: st.freeTierUsedToday + units };
  safeWrite(BUDGET_KEY, next);
  return next;
}

// --- Playbooks ---
export function loadPlaybooks(): PlaybookDefinition[] {
  const stored = safeRead<PlaybookDefinition[]>(PLAYBOOKS_KEY, []);
  if (!stored.length) {
    safeWrite(PLAYBOOKS_KEY, DEFAULT_PLAYBOOKS);
    return DEFAULT_PLAYBOOKS;
  }
  // Ensure built-ins remain present
  const byId = new Map(stored.map((p) => [p.id, p]));
  for (const bp of DEFAULT_PLAYBOOKS) {
    if (!byId.has(bp.id)) byId.set(bp.id, bp);
  }
  return Array.from(byId.values());
}

export function savePlaybooks(list: PlaybookDefinition[]): void {
  safeWrite(PLAYBOOKS_KEY, list);
}

export function suggestPlaybookForInput(input: string, playbooks: PlaybookDefinition[]): {
  match: PlaybookDefinition | null;
  question: string | null;
} {
  const q = norm(input);
  if (!q) {
    return {
      match: null,
      question: 'What would you like to check: a contested claim, a policy/contract squeeze-through, a spoken statement, or a research paper?',
    };
  }
  let best: PlaybookDefinition | null = null;
  let bestScore = 0;
  for (const pb of playbooks) {
    let score = 0;
    for (const kw of pb.triggerKeywords) {
      if (q.includes(norm(kw))) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = pb;
    }
  }
  if (!best || bestScore === 0) {
    return {
      match: null,
      question: 'Is this a contested claim to grade, a policy/contract trail, a quick statement triage, or a paper check?',
    };
  }
  return { match: best, question: null };
}

// --- Evidence Line Storage (per case) ---
export function loadEvidenceLineState(caseId: string): EvidenceLineState {
  const all = safeRead<Record<string, EvidenceLineState>>(EVID_LINE_KEY, {});
  return (
    all[caseId] || {
      actors: [],
      claims: [],
      squeezeRecords: [],
      updatedAt: new Date().toISOString(),
    }
  );
}

export function saveEvidenceLineState(caseId: string, state: EvidenceLineState): void {
  const all = safeRead<Record<string, EvidenceLineState>>(EVID_LINE_KEY, {});
  all[caseId] = { ...state, updatedAt: new Date().toISOString() };
  safeWrite(EVID_LINE_KEY, all);
  emitSpineEvent('investigate', 'evidence_line.updated', `Updated Evidence Line (${state.claims.length} claim(s))`);
}

export function canMarkDriverPossible(d: Pick<DriverEntry, 'confirmEvidence' | 'ruleOutEvidence' | 'innocentExplanation'>): boolean {
  return Boolean(
    d.confirmEvidence.trim() &&
      d.ruleOutEvidence.trim() &&
      d.innocentExplanation.trim()
  );
}

export function canAssignSupportedGrade(rootCount: number, competingStory: string): {
  allowed: boolean;
  reason: string;
} {
  if (!competingStory.trim()) {
    return {
      allowed: false,
      reason: 'Add the strongest competing story before assigning a grade.',
    };
  }
  if (rootCount < 2) {
    return {
      allowed: false,
      reason:
        rootCount === 0
          ? 'Blocked: cannot mark "supported (multiple roots)" with 0 origin roots.'
          : 'Blocked: only 1 origin root found. Use "unproven (so far)" or "disputed".',
    };
  }
  return {
    allowed: true,
    reason: `Backed by ${rootCount} distinct origin roots with a competing story recorded.`,
  };
}

// --- Learning Ledger (Andre Companion) ---
export function loadLearningLedger(): LearningLedgerEntry[] {
  return safeRead<LearningLedgerEntry[]>(LEARNING_LEDGER_KEY, []);
}

export function saveLearningLedger(entries: LearningLedgerEntry[]): void {
  safeWrite(LEARNING_LEDGER_KEY, entries);
}

// --- Upgrade Proposal Cards ---
export function loadUpgradeProposals(): UpgradeProposalCard[] {
  return safeRead<UpgradeProposalCard[]>(PROPOSALS_KEY, []);
}

export function saveUpgradeProposals(list: UpgradeProposalCard[]): void {
  safeWrite(PROPOSALS_KEY, list);
}

// --- Deterministic coordinate placement (never claims real GPS when unknown) ---
function deterministicCoords(seed: string): { lat: number; lng: number } {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const lat = ((Math.abs(h) % 110) - 55); // -55..55
  const lng = ((Math.abs(h >> 7) % 300) - 150); // -150..150
  return { lat, lng };
}

/**
 * Single shared Provenance Graph powering BOTH Globe and Space-Time views
 * as well as Ecosystem Rail reasons and the Detail Sheet.
 */
export function buildProvenanceGraph(activeCase: InvestigationCase | null): ProvenanceGraph {
  const nodes: ProvenanceNode[] = [];
  const arcs: ProvenanceArc[] = [];
  const flags: ProvenanceFlagPill[] = [];

  if (!activeCase) {
    return {
      nodes: [],
      arcs: [],
      flags: [],
      counts: {
        events: 0,
        claims: 0,
        sources: 0,
        roots: 0,
        singleSourceFlags: 0,
        supportedFlags: 0,
      },
      isDemoData: false,
    };
  }

  const isDemoData = activeCase.id === 'case_handover_preset';
  const evLine = loadEvidenceLineState(activeCase.id);
  const distinctRoots = new Set<string>();

  // 1. Source nodes
  const sourcesByRoot = new Map<string, string[]>();
  for (const doc of activeCase.docs || []) {
    const rootKey = doc.clusterId || doc.root || computePubKey(doc);
    distinctRoots.add(rootKey);
    if (!sourcesByRoot.has(rootKey)) sourcesByRoot.set(rootKey, []);
    sourcesByRoot.get(rootKey)!.push(`src_${doc.id}`);

    const coords = deterministicCoords(doc.id + doc.provider);
    nodes.push({
      id: `src_${doc.id}`,
      kind: 'source',
      title: doc.title || 'Untitled source',
      place: doc.provider || 'Place not recorded',
      date: doc.date || 'Date not-checked',
      lat: coords.lat,
      lng: coords.lng,
      step: 'Step 2 · Origin',
      grade: 'unproven (so far)',
      gradeReason: 'A source is input material, not a final graded claim.',
      rootCount: 1,
      singleSource: true,
      verified: doc.category === 'primary_record',
      origins: [{ label: `${doc.provider || 'Unknown'} (${rootKey})`, verified: doc.category === 'primary_record', pubKey: rootKey, url: doc.url }],
      timingNote: doc.date ? `Dated ${doc.date}` : 'Date not-checked',
      competingStory: 'Record the competing explanation inside the Evidence Line before grading any claim derived from this source.',
      chainStatus: {
        actors: evLine.actors.length > 0 ? 'done' : 'check',
        claims: 'done',
        origin: doc.category === 'primary_record' ? 'done' : 'check',
        independence: 'check',
        timing: doc.date ? 'done' : 'check',
        drivers: 'unreached',
        grade: 'blocked',
        story: 'blocked',
        critique: 'unreached',
      },
      rawRef: doc.url,
    });
  }

  // 2. Claim nodes from Edges + Evidence Line
  const claimIdsByDate: Array<{ id: string; date: string }> = [];
  for (const edge of activeCase.edges || []) {
    const pubs = distinctPublications(edge.src || []);
    const rootCount = pubs.size;
    pubs.forEach((p) => distinctRoots.add(p));
    const singleSource = rootCount <= 1;
    const isSupported = rootCount >= 2 && edge.st === 'approved' && !edge.contra.some((c) => c.status === 'contradicts');
    const grade: EvidenceGradeLabel = isSupported
      ? 'supported (multiple roots)'
      : edge.st === 'contested' || edge.contra.some((c) => c.status === 'contradicts')
      ? 'disputed'
      : 'unproven (so far)';
    const gradeReason = isSupported
      ? `Multiple distinct publication roots (${rootCount}) reviewed with counter-evidence addressed.`
      : grade === 'disputed'
      ? 'Counter-evidence or contested status is present.'
      : rootCount <= 1
      ? `Only ${rootCount} origin root${rootCount === 1 ? '' : 's'} attached — single-source flag.`
      : 'Awaiting human review and competing story before grading.';

    const fromName = activeCase.entities.find((e) => e.id === edge.from)?.name || edge.from;
    const toName = activeCase.entities.find((e) => e.id === edge.to)?.name || edge.to;
    const d0 = edge.src?.[0]?.date || 'not-checked';
    const coords = deterministicCoords(edge.id);
    const nodeId = `clm_${edge.id}`;

    nodes.push({
      id: nodeId,
      kind: 'claim',
      title: `${fromName} ${edge.rel.replace(/_/g, ' ')} ${toName}`,
      place: 'Relationship graph',
      date: d0,
      lat: coords.lat,
      lng: coords.lng,
      step: 'Step 6 · Grade',
      grade,
      gradeReason,
      rootCount,
      singleSource,
      verified: Boolean(edge.primaryReviewed),
      origins: (edge.src || []).map((s) => ({
        label: `${s.publisher || s.title} (${s.ret})`,
        verified: Boolean(edge.primaryReviewed),
        pubKey: s.pubKey,
        url: s.url || activeCase.docs.find((d) => d.id === s.doc)?.url,
      })),
      rawRef: edge.src?.[0]?.url || activeCase.docs.find((d) => d.id === edge.src?.[0]?.doc)?.url,
      timingNote: d0 !== 'not-checked' ? `Earliest attached source dated ${d0}` : 'Date not-checked',
      competingStory: 'Document the strongest alternative explanation in Evidence Line → Step 7.',
      chainStatus: {
        actors: 'done',
        claims: 'done',
        origin: edge.src.length > 0 ? 'done' : 'blocked',
        independence: singleSource ? 'check' : 'done',
        timing: d0 !== 'not-checked' ? 'done' : 'check',
        drivers: 'check',
        grade: isSupported ? 'done' : grade === 'disputed' ? 'check' : 'blocked',
        story: 'check',
        critique: 'unreached',
      },
    });
    claimIdsByDate.push({ id: nodeId, date: d0 });

    // Connect supporting sources -> claim
    for (const s of edge.src || []) {
      const srcNodeId = s.doc ? `src_${s.doc}` : '';
      if (srcNodeId && nodes.some((n) => n.id === srcNodeId)) {
        arcs.push({
          id: `arc_${srcNodeId}_${nodeId}`,
          fromId: srcNodeId,
          toId: nodeId,
          type: edge.primaryReviewed ? 'same_origin' : 'unverified_link',
          label: edge.primaryReviewed ? 'same origin' : 'unverified link',
        });
      }
    }
  }

  // Also include Evidence Line user claims
  for (const cl of evLine.claims) {
    const nodeId = `el_${cl.id}`;
    const coords = deterministicCoords(cl.id + cl.side);
    const singleSource = cl.rootCount <= 1;
    if (cl.originRoot) distinctRoots.add(cl.originRoot);
    const firstDriver = cl.drivers.find((d) => d.markedPossible);
    nodes.push({
      id: nodeId,
      kind: 'claim',
      title: cl.text,
      place: cl.place || cl.side || 'Evidence Line',
      date: cl.appearedDate || 'not-checked',
      lat: cl.lat ?? coords.lat,
      lng: cl.lng ?? coords.lng,
      step: 'Evidence Line',
      grade: cl.grade,
      gradeReason: cl.gradeReason,
      rootCount: cl.rootCount,
      singleSource,
      verified: cl.verifiedOrigin,
      origins: cl.rootTraceRows.map((r) => {
        const matchedDoc = activeCase.docs.find(
          (d) =>
            norm(d.title) === norm(r.sourceTitle) ||
            (r.originRoot && norm(d.provider).includes(norm(r.originRoot)))
        );
        return {
          label: `${r.sourceTitle} → ${r.originRoot}`,
          verified: r.verified,
          url: r.url || matchedDoc?.url,
        };
      }),
      rawRef:
        cl.rootTraceRows.find((r) => r.url)?.url ||
        activeCase.docs.find((d) =>
          cl.rootTraceRows.some((r) => norm(d.title) === norm(r.sourceTitle))
        )?.url,
      timingNote: cl.pileUpFlag
        ? `Timing pile-up flagged (${cl.appearedDate || 'not-checked'} vs event ${cl.eventDate || 'not-checked'}).`
        : `Appeared ${cl.appearedDate || 'not-checked'} (event ${cl.eventDate || 'not-checked'}).`,
      possibleDriver: firstDriver
        ? {
            label: `possible driver: ${firstDriver.driver}`,
            side: firstDriver.side,
            confirmEvidence: firstDriver.confirmEvidence,
            ruleOutEvidence: firstDriver.ruleOutEvidence,
            innocentExplanation: firstDriver.innocentExplanation,
          }
        : undefined,
      competingStory: cl.competingStory || 'Required before showing grade.',
      chainStatus: {
        actors: evLine.actors.length > 0 ? 'done' : 'blocked',
        claims: 'done',
        origin: cl.originRoot ? 'done' : 'check',
        independence: singleSource ? 'check' : 'done',
        timing: cl.appearedDate ? 'done' : 'check',
        drivers: firstDriver ? 'done' : 'check',
        grade: cl.grade === 'supported (multiple roots)' ? 'done' : cl.competingStory ? 'check' : 'blocked',
        story: cl.competingStory ? 'done' : 'blocked',
        critique: cl.critiqueNote ? 'done' : 'unreached',
      },
    });
    claimIdsByDate.push({ id: nodeId, date: cl.appearedDate || 'not-checked' });
  }

  // 3. Timeline event nodes
  const eventNodes: ProvenanceNode[] = [];
  for (const ev of activeCase.events || []) {
    const coords = deterministicCoords(ev.id + ev.title);
    const node: ProvenanceNode = {
      id: `evt_${ev.id}`,
      kind: 'event',
      title: ev.title,
      place: ev.source || 'Place not recorded',
      date: ev.date || 'not-checked',
      lat: coords.lat,
      lng: coords.lng,
      step: 'Step 4 · Timing',
      grade: 'unproven (so far)',
      gradeReason: 'Chronology event — order of appearance only, not proof of coordination.',
      rootCount: ev.url ? 1 : 0,
      singleSource: true,
      verified: false,
      origins: ev.url ? [{ label: ev.source || ev.url, verified: false, url: ev.url }] : [],
      timingNote: `Recorded event date: ${ev.date || 'not-checked'}`,
      competingStory: 'Order of appearance alone could reflect independent reactions to the same public event.',
      chainStatus: {
        actors: ev.actors ? 'done' : 'check',
        claims: 'done',
        origin: ev.url ? 'done' : 'check',
        independence: 'check',
        timing: ev.date ? 'done' : 'check',
        drivers: 'unreached',
        grade: 'blocked',
        story: 'check',
        critique: 'unreached',
      },
      rawRef: ev.url,
    };
    nodes.push(node);
    eventNodes.push(node);
  }

  // 4. Typed arcs: same_origin clusters
  for (const [rootKey, ids] of sourcesByRoot.entries()) {
    if (ids.length >= 2) {
      for (let i = 1; i < ids.length; i++) {
        arcs.push({
          id: `same_${rootKey}_${i}`,
          fromId: ids[0],
          toId: ids[i],
          type: 'same_origin',
          label: 'same origin',
        });
      }
      const rootCount = 1;
      const exactWording = `Cluster: ${ids.length} sources → ${rootCount} origin root(s) — may be single origin. Check independence count.`;
      flags.push({
        id: `flag_cluster_${rootKey}`,
        kind: 'cluster',
        shortLabel: `Cluster (${ids.length}→1)`,
        exactWording,
        nodeIds: ids,
        detail: {
          title: `Origin Cluster: ${rootKey}`,
          badges: ['cluster', 'flag'],
          place: 'Source provenance',
          date: 'Multiple dates',
          step: 'Step 3 · Independence',
          grade: 'unproven (so far)',
          gradeReason: exactWording,
          origins: ids.map((id) => {
            const nd = nodes.find((n) => n.id === id);
            return {
              label: nd?.title || id,
              verified: false,
              url: nd?.rawRef,
            };
          }),
          rootCount,
          singleSource: true,
          timingNote: 'Shared origin root — do not count duplicates as independent evidence.',
          competingStory: 'Syndication or quoting the same press release often creates clusters without coordination.',
          isDemoData,
        },
      });
    }
  }

  // 5. Typed arcs: time_sequence between dated events
  const datedEvents = [...eventNodes]
    .filter((e) => /^\d{4}/.test(e.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < datedEvents.length; i++) {
    arcs.push({
      id: `seq_${datedEvents[i - 1].id}_${datedEvents[i].id}`,
      fromId: datedEvents[i - 1].id,
      toId: datedEvents[i].id,
      type: 'time_sequence',
      label: 'time sequence',
    });
  }
  if (datedEvents.length >= 2) {
    const exactWording = 'Order of appearance only — not proof of coordination.';
    flags.push({
      id: 'flag_sequence',
      kind: 'sequence',
      shortLabel: `Sequence (${datedEvents.length} events)`,
      exactWording,
      nodeIds: datedEvents.map((e) => e.id),
      detail: {
        title: 'Timeline Spread Path',
        badges: ['timing', 'sequence flag'],
        place: 'Chronology',
        date: `${datedEvents[0].date} → ${datedEvents[datedEvents.length - 1].date}`,
        step: 'Step 4 · Timing',
        grade: 'unproven (so far)',
        gradeReason: exactWording,
        origins: datedEvents.map((e) => ({ label: `${e.date}: ${e.title}`, verified: e.verified, url: e.rawRef })),
        rootCount: distinctRoots.size,
        singleSource: distinctRoots.size <= 1,
        timingNote: exactWording,
        competingStory: 'Sequence alone can happen by coincidence or normal institutional response time.',
        isDemoData,
      },
    });
  }

  // 6. Gap flag if coverage is sparse
  if (nodes.length > 0 && (activeCase.docs.length < 2 || eventNodes.length === 0)) {
    const gapWording = 'No coverage found here — could be genuine silence, or could be source bias.';
    flags.push({
      id: 'flag_gap',
      kind: 'gap',
      shortLabel: 'Coverage gap',
      exactWording: gapWording,
      nodeIds: [],
      detail: {
        title: 'Coverage Gap Flag',
        badges: ['gap', 'flag'],
        place: 'Unexamined scope',
        date: 'not-checked',
        step: 'Step 2 · Origin',
        grade: 'unproven (so far)',
        gradeReason: gapWording,
        origins: [],
        rootCount: 0,
        singleSource: true,
        timingNote: gapWording,
        competingStory: 'Missing records may simply be unindexed, behind paywalls, or not yet searched.',
        isDemoData,
      },
    });
  }

  // 7. Supported flag pill (only if truly supported with >= 2 roots)
  const supportedNodes = nodes.filter((n) => n.grade === 'supported (multiple roots)');
  if (supportedNodes.length > 0) {
    flags.push({
      id: 'flag_supported',
      kind: 'supported',
      shortLabel: `Supported (${supportedNodes.length})`,
      exactWording: `${supportedNodes.length} claim(s) backed by multiple distinct origin roots.`,
      nodeIds: supportedNodes.map((n) => n.id),
      detail: {
        title: 'Multiple-Root Supported Flags',
        badges: ['supported (multiple roots)', 'flag'],
        place: 'Evidence Line',
        date: 'Multiple dates',
        step: 'Step 6 · Grade',
        grade: 'supported (multiple roots)',
        gradeReason: 'Backed by 2+ distinct origin roots. Still a flag, never a final verdict.',
        origins: supportedNodes.map((n) => ({ label: n.title, verified: n.verified, url: n.rawRef || n.origins[0]?.url })),
        rootCount: Math.max(...supportedNodes.map((n) => n.rootCount)),
        singleSource: false,
        timingNote: 'Cross-root timing recorded.',
        competingStory: supportedNodes[0].competingStory,
        isDemoData,
      },
    });
  }

  // 8. Shared actor arcs between claims sharing a side/place
  for (let i = 0; i < claimIdsByDate.length; i++) {
    for (let j = i + 1; j < claimIdsByDate.length; j++) {
      const a = nodes.find((n) => n.id === claimIdsByDate[i].id);
      const b = nodes.find((n) => n.id === claimIdsByDate[j].id);
      if (a && b && a.place === b.place && a.place !== 'Relationship graph' && a.place !== 'Evidence Line') {
        arcs.push({
          id: `shared_${a.id}_${b.id}`,
          fromId: a.id,
          toId: b.id,
          type: 'shared_actor',
          label: 'shared actor/org',
        });
      }
    }
  }

  const claimsCount = nodes.filter((n) => n.kind === 'claim').length;
  const singleSourceFlags = nodes.filter((n) => n.kind === 'claim' && n.singleSource).length;

  return {
    nodes,
    arcs,
    flags,
    counts: {
      events: eventNodes.length,
      claims: claimsCount,
      sources: activeCase.docs.length,
      roots: distinctRoots.size,
      singleSourceFlags,
      supportedFlags: supportedNodes.length,
    },
    isDemoData,
  };
}
