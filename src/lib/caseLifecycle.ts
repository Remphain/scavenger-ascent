import type {
  InvestigationCase,
  InvestigationStatus,
  InvestigationVersionEntry,
} from '../types/investigation.ts';
import { uid } from './scav.ts';

export const ACTIVE_STATUSES: ReadonlySet<InvestigationStatus> = new Set([
  'ACTIVE',
  'PAUSED',
  'REOPENED',
]);

export const ARCHIVED_STATUSES: ReadonlySet<InvestigationStatus> = new Set([
  'ARCHIVED',
  'COMPLETED',
]);

export function isArchivedStatus(status?: InvestigationStatus): boolean {
  return Boolean(status && ARCHIVED_STATUSES.has(status));
}

export function isActiveStatus(status?: InvestigationStatus): boolean {
  return !isArchivedStatus(status);
}

export interface WorkspaceCounts {
  total: number;
  active: number;
  paused: number;
  reopened: number;
  openTotal: number;
  archived: number;
  completed: number;
  archivedOrCompleted: number;
}

/**
 * Single source of truth for investigation counts across Archive, Clean Slate,
 * navigation badges, and status summaries.
 */
export function computeWorkspaceCounts(cases: InvestigationCase[]): WorkspaceCounts {
  let active = 0;
  let paused = 0;
  let reopened = 0;
  let archived = 0;
  let completed = 0;
  for (const c of cases) {
    const st = c.status || 'ACTIVE';
    if (st === 'PAUSED') paused++;
    else if (st === 'REOPENED') reopened++;
    else if (st === 'ARCHIVED') archived++;
    else if (st === 'COMPLETED') completed++;
    else active++;
  }
  return {
    total: cases.length,
    active,
    paused,
    reopened,
    openTotal: active + paused + reopened,
    archived,
    completed,
    archivedOrCompleted: archived + completed,
  };
}

export function statusLabel(status?: InvestigationStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'Active';
    case 'PAUSED':
      return 'Paused';
    case 'ARCHIVED':
      return 'Archived';
    case 'COMPLETED':
      return 'Completed';
    case 'REOPENED':
      return 'Reopened';
    default:
      return 'Active';
  }
}

export function normalizeInvestigationCase(
  raw: Partial<InvestigationCase> & { id: string }
): InvestigationCase {
  const now = new Date().toISOString();
  const status: InvestigationStatus =
    raw.status &&
    ['ACTIVE', 'PAUSED', 'ARCHIVED', 'COMPLETED', 'REOPENED'].includes(raw.status)
      ? raw.status
      : 'ACTIVE';

  const earliestAudit =
    Array.isArray(raw.audit) && raw.audit.length > 0
      ? raw.audit[raw.audit.length - 1]?.at || now
      : now;

  const createdAt = raw.createdAt || earliestAudit;
  const updatedAt =
    raw.updatedAt ||
    (Array.isArray(raw.audit) && raw.audit[0]?.at) ||
    createdAt;

  const version = typeof raw.version === 'number' && raw.version >= 1 ? raw.version : 1;

  const versionHistory: InvestigationVersionEntry[] =
    Array.isArray(raw.versionHistory) && raw.versionHistory.length > 0
      ? raw.versionHistory
      : [
          {
            version,
            at: createdAt,
            action: 'migrated',
            status,
            summary: `Normalized existing investigation "${raw.title || 'Untitled Investigation'}" into persistent archive schema.`,
            integrityHash: raw.integrityHash,
          },
        ];

  return {
    id: raw.id,
    title: raw.title || 'Untitled Investigation',
    description: raw.description || '',
    question: raw.question || '',
    scope: raw.scope || '',
    status,
    workflowKind: raw.workflowKind,
    workflowRationale: raw.workflowRationale,
    conversation: Array.isArray(raw.conversation) ? raw.conversation : [],
    domainClassifications: Array.isArray(raw.domainClassifications)
      ? raw.domainClassifications
      : [],
    folder: raw.folder || 'General',
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    userNotes: raw.userNotes || '',
    attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
    hypotheses: Array.isArray(raw.hypotheses) ? raw.hypotheses : [],
    generatedLeads: Array.isArray(raw.generatedLeads) ? raw.generatedLeads : [],
    proposedRecords: Array.isArray(raw.proposedRecords) ? raw.proposedRecords : [],
    interviewClues: Array.isArray(raw.interviewClues) ? raw.interviewClues : [],
    preparation: raw.preparation ?? null,
    caseSettings: raw.caseSettings || {},
    builderArtifacts: Array.isArray(raw.builderArtifacts) ? raw.builderArtifacts : [],
    docs: Array.isArray(raw.docs) ? raw.docs : [],
    entities: Array.isArray(raw.entities) ? raw.entities : [],
    edges: Array.isArray(raw.edges) ? raw.edges : [],
    searches: Array.isArray(raw.searches) ? raw.searches : [],
    audit: Array.isArray(raw.audit) ? raw.audit : [],
    report: typeof raw.report === 'string' ? raw.report : '',
    structuredReport: raw.structuredReport ?? null,
    critique: raw.critique ?? null,
    corpusAnalysis: raw.corpusAnalysis ?? null,
    globalInterests: raw.globalInterests ?? null,
    events: Array.isArray(raw.events) ? raw.events : [],
    squeeze: Array.isArray(raw.squeeze) ? raw.squeeze : [],
    squeezeAnalysis: raw.squeezeAnalysis ?? null,
    panoptic: raw.panoptic,
    killConditions: Array.isArray(raw.killConditions) ? raw.killConditions : [],
    ingestionSchedule: raw.ingestionSchedule,
    witCorrections: Array.isArray(raw.witCorrections) ? raw.witCorrections : [],
    pictures: Array.isArray(raw.pictures) ? raw.pictures : [],
    reportVisuals: Array.isArray(raw.reportVisuals) ? raw.reportVisuals : [],
    audioSessions: Array.isArray(raw.audioSessions) ? raw.audioSessions : [],
    orchestration: raw.orchestration ?? null,
    createdAt,
    updatedAt,
    archivedAt: raw.archivedAt ?? null,
    completedAt: raw.completedAt ?? null,
    reopenedAt: raw.reopenedAt ?? null,
    version,
    versionHistory,
    integrityHash: raw.integrityHash,
  };
}

export interface ResumptionSummary {
  hasUnfinishedWork: boolean;
  unextractedDocs: number;
  unreviewedCounterEvidence: number;
  proposedEdges: number;
  openLeads: number;
  unresolvedQuestions: string[];
  incompleteSqueezeCount: number;
  pendingOrchestration: boolean;
  checklist: string[];
}

export function analyzeResumptionState(c: InvestigationCase): ResumptionSummary {
  const unextractedDocs = (c.docs || []).filter((d) => !d.extracted).length;
  const unreviewedCounterEvidence = (c.edges || []).reduce(
    (sum, e) => sum + (e.contra || []).filter((ce) => ce.status === 'unreviewed').length,
    0
  );
  const proposedEdges = (c.edges || []).filter((e) => e.st === 'proposed').length;
  const openLeads = (c.generatedLeads || []).filter(
    (l) => l.status === 'open' || l.status === 'investigating'
  ).length;

  const unresolvedQuestions = Array.from(
    new Set([
      ...((c.orchestration?.consolidatedReport?.unansweredQuestions || []) as string[]),
      ...((c.structuredReport?.missingDocumentaryEvidence || []) as string[]),
      ...((c.generatedLeads || [])
        .filter((l) => l.status === 'open')
        .map((l) => l.question)),
    ])
  ).slice(0, 8);

  const incompleteSqueezeCount = (c.squeeze || []).filter(
    (s) => s.outcome === 'unknown' || !s.linkEvidence.trim()
  ).length;

  const pendingOrchestration = Boolean(
    c.orchestration &&
      (c.orchestration.status === 'paused' ||
        c.orchestration.status === 'preliminary' ||
        c.orchestration.status === 'running')
  );

  const checklist: string[] = [];
  if (!c.question.trim()) checklist.push('Define or refine primary investigation question.');
  if (unextractedDocs > 0)
    checklist.push(`Analyze ${unextractedDocs} pending ingested document(s) for verified claims.`);
  if (unreviewedCounterEvidence > 0)
    checklist.push(`Adjudicate ${unreviewedCounterEvidence} unreviewed counter-evidence record(s).`);
  if (proposedEdges > 0)
    checklist.push(`Review ${proposedEdges} proposed relationship(s) against supporting quotes.`);
  if (incompleteSqueezeCount > 0)
    checklist.push(`Verify ${incompleteSqueezeCount} incomplete Squeeze Through trace(s).`);
  if (openLeads > 0) checklist.push(`Follow up on ${openLeads} open investigative lead(s).`);
  if (pendingOrchestration) checklist.push('Resume multi-system orchestration pass.');
  if (!c.structuredReport && (c.docs?.length || 0) > 0)
    checklist.push('Generate or update the structured investigative report.');

  return {
    hasUnfinishedWork: checklist.length > 0,
    unextractedDocs,
    unreviewedCounterEvidence,
    proposedEdges,
    openLeads,
    unresolvedQuestions,
    incompleteSqueezeCount,
    pendingOrchestration,
    checklist,
  };
}

export function bumpCaseVersion(
  c: InvestigationCase,
  action: InvestigationVersionEntry['action'],
  nextStatus: InvestigationStatus,
  summary: string
): InvestigationCase {
  const now = new Date().toISOString();
  const nextVer = (c.version || 1) + 1;
  const entry: InvestigationVersionEntry = {
    version: nextVer,
    at: now,
    action,
    status: nextStatus,
    summary,
  };
  return {
    ...c,
    status: nextStatus,
    updatedAt: now,
    archivedAt:
      nextStatus === 'ARCHIVED'
        ? now
        : nextStatus === 'REOPENED' || nextStatus === 'ACTIVE'
        ? null
        : c.archivedAt ?? null,
    completedAt:
      nextStatus === 'COMPLETED'
        ? now
        : nextStatus === 'REOPENED'
        ? null
        : c.completedAt ?? null,
    reopenedAt: nextStatus === 'REOPENED' ? now : c.reopenedAt ?? null,
    version: nextVer,
    versionHistory: [entry, ...(c.versionHistory || [])].slice(0, 100),
    audit: [{ at: now, s: summary }, ...(c.audit || [])].slice(0, 500),
  };
}

export function createIsolatedCleanCase(
  title = 'New Investigation',
  question = ''
): InvestigationCase {
  const now = new Date().toISOString();
  const id = 'case_' + uid();
  return {
    id,
    title: title.trim() || 'New Investigation',
    description: '',
    question: question.trim(),
    scope:
      'Investigate the subject using impartial, cross-spectrum and primary sources. Establish WHO, WHAT, WHEN, WHERE and HOW from documented records. Distinguish direct coordination, institutional cooperation, shared ideology, financial relationships, political access, and coincidental association. Never promote co-appearance, shared attendance, or similar wording into proof of coordination. Apply the Squeeze Through test strictly as a chain of documented steps. Actively record counter-evidence, omissions across narratives, missing documentary evidence, and falsification conditions.',
    status: 'ACTIVE',
    domainClassifications: [],
    folder: 'General',
    tags: [],
    userNotes: '',
    attachments: [],
    hypotheses: [],
    generatedLeads: [],
    caseSettings: {},
    builderArtifacts: [],
    docs: [],
    entities: [],
    edges: [],
    searches: [],
    audit: [
      {
        at: now,
        s: `Created isolated investigation "${title.trim() || 'New Investigation'}"`,
      },
    ],
    report: '',
    structuredReport: null,
    critique: null,
    corpusAnalysis: null,
    globalInterests: null,
    events: [],
    squeeze: [],
    killConditions: [
      'A primary regulatory or statutory filing contradicts the alleged mechanism.',
      'Independent cross-spectrum sources corroborate an alternative non-coordinated explanation.',
    ],
    ingestionSchedule: {
      enabled: false,
      intervalMinutes: 60,
      adapters: ['impartial_news', 'academic', 'primary_records'],
    },
    witCorrections: [],
    pictures: [],
    audioSessions: [],
    orchestration: null,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    completedAt: null,
    reopenedAt: null,
    version: 1,
    versionHistory: [
      {
        version: 1,
        at: now,
        action: 'created',
        status: 'ACTIVE',
        summary: `Initialized clean isolated investigation "${title.trim() || 'New Investigation'}"`,
      },
    ],
  };
}
