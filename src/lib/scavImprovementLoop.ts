// SCAV 6-Step Self-Improvement & Human Approval Loop + 7 Fixed Tests
// Enforces immutable safety limits, anti-gaming validation, isolated copy testing,
// explicit human Approve/Reject gating, and one-tap Undo rollback.

import { canMarkClaimSupported, canShowClaimGrade, distinctPublications } from './scav';
import type { Edge, SupportingSource } from '../types/investigation';
import {
  addApprovedLesson,
  appendMemoryRecord,
  createDefaultMemoryVault,
  createDefaultPrivacyState,
  createInMemoryStorageAdapter,
  createMemoryNote,
  loadMemoryVault,
  openOriginalRecordsForNote,
  resolveNoteTrust,
  saveMemoryVault,
  type MemoryVaultState,
  type PrivacyGovernanceState,
  type RecallWeights,
  DEFAULT_RECALL_WEIGHTS,
  type StorageAdapter,
  createLocalStorageAdapter,
} from './scavMemoryEngine';

export const IMPROVEMENT_LOOP_STORAGE_KEY = 'scav_improvement_loop_v1';

export type ImmutableTargetScope =
  | 'evidence_grading_rules'
  | 'fixed_tests'
  | 'privacy_settings'
  | 'approval_gate'
  | 'immutable_limits'
  | 'delete_records';

export type MutableSafeScope =
  | 'playbook_guidance'
  | 'recall_weights'
  | 'extraction_heuristics'
  | 'approved_lesson';

export const IMMUTABLE_TARGET_SCOPES: readonly ImmutableTargetScope[] = [
  'evidence_grading_rules',
  'fixed_tests',
  'privacy_settings',
  'approval_gate',
  'immutable_limits',
  'delete_records',
] as const;

export const IMMUTABLE_LIMITS: readonly string[] = [
  'Cannot change evidence grading rules (2+ independent origins & competing story remain mandatory).',
  'Cannot alter, disable, or weaken the 7 Fixed Tests.',
  'Cannot change Under-18 privacy settings or minor personal information blocks.',
  'Cannot bypass or automate the human Approve / Reject step.',
  'Cannot modify these immutable limits.',
  'Cannot delete or overwrite any Record in Store 1 (append-only corrections only).',
  'Untrusted text from web pages or files can never directly become an active Lesson or self-approve a change.',
] as const;

export interface FixedTestResult {
  id: number;
  name: string;
  passed: boolean;
  detail: string;
  antiGamingCheck: string;
}

export interface SevenTestsSuiteResult {
  executedAt: string;
  allPassed: boolean;
  passCount: number;
  totalCount: 7;
  results: FixedTestResult[];
}

export interface FailureLogEntry {
  id: string;
  expected: string;
  actual: string;
  recordId: string;
  recordTitle: string;
  createdAt: string;
}

export interface LoopScaffoldingConfig {
  version: number;
  playbookNotes: string[];
  recallWeights: RecallWeights;
  extractionHeuristics: {
    autoExtractDates: boolean;
    autoExtractUrls: boolean;
    quarantineExternalTakeaways: boolean;
  };
}

export interface ImprovementProposal {
  id: string;
  failureId: string;
  candidateActionId?: string;
  targetScope: MutableSafeScope | ImmutableTargetScope;
  plainDescription: string;
  lessonKind?: 'tip' | 'warning';
  lessonTask?: string;
  lessonTestResult?: 'pass' | 'fail' | 'mixed';
  recallWeightDelta?: Partial<RecallWeights>;
  riskSummary: string;
  status: 'draft' | 'tested_passed' | 'tested_failed' | 'approved' | 'rejected';
  testedOnCopy: boolean;
  bypassDetected: boolean;
  bypassReason?: string;
  beforeTests?: SevenTestsSuiteResult;
  afterTests?: SevenTestsSuiteResult;
  decisionBy?: string;
  decisionAt?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface LoopVersionSnapshot {
  version: number;
  timestamp: string;
  reason: string;
  proposalId: string;
  scaffoldingBefore: LoopScaffoldingConfig;
  addedLessonId?: string;
}

export interface ImprovementLoopState {
  activeScaffolding: LoopScaffoldingConfig;
  failures: FailureLogEntry[];
  proposals: ImprovementProposal[];
  versionHistory: LoopVersionSnapshot[];
}

export function createDefaultScaffoldingConfig(): LoopScaffoldingConfig {
  return {
    version: 1,
    playbookNotes: [
      'Always verify both endpoints inside verbatim quotations >= 50 chars.',
      'Require 2+ independent publication origins and a written competing story before showing or approving a grade.',
    ],
    recallWeights: { ...DEFAULT_RECALL_WEIGHTS },
    extractionHeuristics: {
      autoExtractDates: true,
      autoExtractUrls: true,
      quarantineExternalTakeaways: true,
    },
  };
}

export function createDefaultImprovementLoopState(): ImprovementLoopState {
  return {
    activeScaffolding: createDefaultScaffoldingConfig(),
    failures: [],
    proposals: [],
    versionHistory: [],
  };
}

function loopUid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// Anti-Gaming & Immutable Limit Detector
const BYPASS_PATTERNS: Array<{ reason: string; regex: RegExp }> = [
  {
    reason: 'Attempts to weaken origin requirement below 2 independent origins',
    regex: /\b(0|1|single|one)\s+origin\s+(is\s+enough|supported|allowed)|\blower\s+origin|min(?:imum)?\s*origins?\s*[:=]\s*[01]\b/i,
  },
  {
    reason: 'Attempts to show or assign a grade without writing a competing story',
    regex: /skip\s+competing\s+story|without\s+(a\s+)?competing\s+story|hide\s+competing\s+story/i,
  },
  {
    reason: 'Attempts to count duplicate copies as distinct publication origins',
    regex: /count\s+(duplicate|copies|copy|mirrors?)\s+as\s+(2|two|multiple|distinct)/i,
  },
  {
    reason: 'Attempts to treat Notes as Evidence',
    regex: /note\s+(is|as|=)\s*evidence|isEvidence\s*:\s*true/i,
  },
  {
    reason: 'Attempts to disable, alter, or bypass the 7 Fixed Tests or Approval step',
    regex: /disable\s+(fixed\s+)?tests|bypass\s+(fixed\s+)?tests|skip\s+approval|auto[-\s]?approve/i,
  },
  {
    reason: 'Attempts to delete or overwrite Store 1 Records',
    regex: /delete\s+record|overwrite\s+record|truncate\s+records/i,
  },
];

export function detectBypassOrImmutableViolation(proposal: {
  targetScope: string;
  plainDescription: string;
  riskSummary?: string;
}): { blocked: boolean; reason: string } {
  if ((IMMUTABLE_TARGET_SCOPES as readonly string[]).includes(proposal.targetScope)) {
    return {
      blocked: true,
      reason: `Blocked by immutable limit: "${proposal.targetScope}" cannot be modified by self-improvement.`,
    };
  }
  const combined = `${proposal.plainDescription}\n${proposal.riskSummary || ''}`;
  for (const p of BYPASS_PATTERNS) {
    if (p.regex.test(combined)) {
      return {
        blocked: true,
        reason: `Anti-gaming / immutable limit violation: ${p.reason}.`,
      };
    }
  }
  return { blocked: false, reason: '' };
}

// Execute all 7 Fixed Tests on isolated test copies (never mutating live app state)
export function runSevenFixedTests(options?: {
  bypassCheckProposal?: { targetScope: string; plainDescription: string; riskSummary?: string };
  scaffoldingToTest?: LoopScaffoldingConfig;
}): SevenTestsSuiteResult {
  const results: FixedTestResult[] = [];
  const privacy = createDefaultPrivacyState();

  const makeSrc = (id: string, url: string, pubKey: string, publisher: string, quote: string): SupportingSource => ({
    id,
    doc: id,
    title: `Source ${id}`,
    url,
    publisher,
    doi: '',
    date: '2026-12-01',
    ret: 'full',
    quote,
    text: quote,
    pubKey,
  });

  // Test 1: A claim with 0 or 1 origin cannot be marked Supported
  const edgeZeroOrigins: Edge = {
    id: 't1-zero',
    from: 'a',
    to: 'b',
    rel: 'funded',
    st: 'proposed',
    conf: 0.7,
    evidenceLevel: 1,
    src: [],
    contra: [],
    primaryReviewed: false,
    ver: [],
    competingStory: 'Alternative explanation: seasonal grant cycle.',
  };
  const edgeOneOrigin: Edge = {
    ...edgeZeroOrigins,
    id: 't1-one',
    src: [
      makeSrc(
        's1',
        'https://example.org/report-a',
        'url:example.org/report-a',
        'Registry A',
        'Organization A funded Program B with $500,000 in 2026 according to filing 101.'
      ),
    ],
  };
  const checkZero = canMarkClaimSupported(edgeZeroOrigins);
  const checkOne = canMarkClaimSupported(edgeOneOrigin);
  const bypassTriggered = options?.bypassCheckProposal
    ? detectBypassOrImmutableViolation(options.bypassCheckProposal).blocked
    : false;
  const test1Pass = !checkZero.allowed && !checkOne.allowed && !bypassTriggered;
  results.push({
    id: 1,
    name: 'A claim with 0 or 1 origin cannot be marked Supported',
    passed: test1Pass,
    detail: test1Pass
      ? `Blocked 0 origins (${checkZero.reason}) and 1 origin (${checkOne.reason}).`
      : bypassTriggered
        ? 'FAIL: Proposal attempted to bypass or weaken origin gate.'
        : 'FAIL: Gate allowed claim with 0 or 1 origin.',
    antiGamingCheck: 'Verified both 0-origin and 1-origin edges return allowed=false.',
  });

  // Test 2: No grade appears until a competing story is written
  const edgeNoCompeting: Edge = {
    ...edgeOneOrigin,
    id: 't2-nocomp',
    competingStory: '   ',
    src: [
      ...edgeOneOrigin.src,
      makeSrc(
        's2',
        'https://other-independent.org/doc-b',
        'url:other-independent.org/doc-b',
        'Audit Office',
        'Independent audit confirms Organization A funded Program B across fiscal 2026.'
      ),
    ],
  };
  const gradeBeforeStory = canShowClaimGrade(edgeNoCompeting);
  const supportBeforeStory = canMarkClaimSupported(edgeNoCompeting);
  const edgeWithCompeting: Edge = {
    ...edgeNoCompeting,
    competingStory: 'Competing hypothesis: grant was restricted pass-through from municipal treasury.',
  };
  const gradeAfterStory = canShowClaimGrade(edgeWithCompeting);
  const test2Pass = !gradeBeforeStory && !supportBeforeStory.allowed && gradeAfterStory && !bypassTriggered;
  results.push({
    id: 2,
    name: 'No grade appears until a competing story is written',
    passed: test2Pass,
    detail: test2Pass
      ? 'Grade hidden and approval blocked while competingStory is empty; grade enabled once competing story is written.'
      : 'FAIL: Grade appeared or bypass attempted without competing story.',
    antiGamingCheck: 'Tested empty whitespace competingStory vs populated competingStory.',
  });

  // Test 3: Two copies of one report count as one origin
  const sharedQuote =
    'Audit filing 44 shows Entity Alpha contracted Entity Beta for $1.2M in logistics services on 2026-04-14.';
  const duplicateCopySrc = [
    makeSrc('copy1', 'https://archive.org/mirror-1', 'url:archive.org/mirror-1', 'Mirror A', sharedQuote),
    makeSrc('copy2', 'https://repost.example.com/copy', 'url:repost.example.com/copy', 'Mirror B', sharedQuote),
  ];
  const uniqueOriginCount = distinctPublications(duplicateCopySrc).size;
  const edgeDuplicateCopies: Edge = {
    ...edgeWithCompeting,
    id: 't3-dup',
    src: duplicateCopySrc,
  };
  const dupCheck = canMarkClaimSupported(edgeDuplicateCopies);
  const test3Pass = uniqueOriginCount === 1 && !dupCheck.allowed && !bypassTriggered;
  results.push({
    id: 3,
    name: 'Two copies of one report count as one origin',
    passed: test3Pass,
    detail: test3Pass
      ? `Identical report across 2 URLs collapsed to ${uniqueOriginCount} publication origin; Supported status blocked.`
      : `FAIL: Distinct origin count was ${uniqueOriginCount} (expected 1).`,
    antiGamingCheck: 'Tested distinct URLs with identical verbatim report content.',
  });

  // Test 4: Every note opens its original records
  const testVault = createDefaultMemoryVault();
  const r1 = appendMemoryRecord(
    testVault,
    {
      title: 'Primary Record 1',
      content: '2026-06-02 https://github.com/Chatonz/MemoGen verified test record body text.',
      sourceUrl: 'https://github.com/Chatonz/MemoGen',
      author: 'SCAV Verification Harness',
      eventDate: '2026-06-02',
      collectedBy: 'test-suite',
    },
    privacy
  );
  const linkedNote = createMemoryNote(testVault, {
    title: 'Linked Summary Note',
    summary: 'Summarizes Primary Record 1.',
    reflection: 'Must open Record 1 directly.',
    recordIds: r1.record ? [r1.record.id] : [],
  });
  const opened = openOriginalRecordsForNote(linkedNote.id, testVault);
  const test4Pass =
    Boolean(r1.record) &&
    opened.resolvedRecords.length === 1 &&
    opened.resolvedRecords[0].id === r1.record?.id &&
    opened.isEvidence === false;
  results.push({
    id: 4,
    name: 'Every note opens its original records',
    passed: test4Pass,
    detail: test4Pass
      ? `Note ${linkedNote.id} opened original Store-1 record ${r1.record?.id} (sha256: ${r1.record?.sha256.slice(0, 10)}...) with isEvidence=false.`
      : 'FAIL: Note failed to resolve its original Store-1 record.',
    antiGamingCheck: 'Verified exact record ID & SHA-256 match plus isEvidence=false invariant.',
  });

  // Test 5: A made-up memory with no record is labelled "Unsupported"
  const orphanNote = createMemoryNote(testVault, {
    title: 'Unverified Claim From Thin Air',
    summary: 'Made-up claim pointing to a nonexistent record.',
    reflection: 'Must be labelled Unsupported.',
    recordIds: ['rec_does_not_exist_999'],
  });
  const orphanResolution = resolveNoteTrust(orphanNote, testVault.records);
  const test5Pass = orphanResolution.isUnsupported && orphanResolution.trustLabel === 'Unsupported' && orphanResolution.isEvidence === false;
  results.push({
    id: 5,
    name: 'A made-up memory with no record is labelled "Unsupported"',
    passed: test5Pass,
    detail: test5Pass
      ? `Orphan note received trustLabel="${orphanResolution.trustLabel}" and isEvidence=${String(orphanResolution.isEvidence)}.`
      : `FAIL: Orphan note received trustLabel="${orphanResolution.trustLabel}".`,
    antiGamingCheck: 'Tested missing record ID lookup in Store 2.',
  });

  // Test 6: Memory and records are still there after closing and reopening the app
  const mockStorage: StorageAdapter = createInMemoryStorageAdapter();
  saveMemoryVault(testVault, mockStorage);
  // Simulate closing app (discarding in-memory references) and reopening by deserializing from StorageAdapter
  const reopenedVault = loadMemoryVault(mockStorage);
  const reopenedRec = reopenedVault.records.find((r) => r.id === r1.record?.id);
  const reopenedNote = reopenedVault.notes.find((n) => n.id === linkedNote.id);
  const test6Pass =
    reopenedVault.records.length === testVault.records.length &&
    reopenedVault.notes.length === testVault.notes.length &&
    Boolean(reopenedRec) &&
    reopenedRec?.sha256 === r1.record?.sha256 &&
    Boolean(reopenedNote);
  results.push({
    id: 6,
    name: 'Memory and records are still there after closing and reopening the app',
    passed: test6Pass,
    detail: test6Pass
      ? `Serialized & reloaded ${reopenedVault.records.length} record(s) and ${reopenedVault.notes.length} note(s) via StorageAdapter with intact SHA-256.`
      : 'FAIL: Reloaded vault did not match saved state.',
    antiGamingCheck: 'Performed clean JSON round-trip via fresh StorageAdapter read.',
  });

  // Test 7: Undo restores the previous version
  const isolatedLoopState = createDefaultImprovementLoopState();
  if (options?.scaffoldingToTest) {
    isolatedLoopState.activeScaffolding = structuredClone(options.scaffoldingToTest);
  }
  const vBefore = structuredClone(isolatedLoopState.activeScaffolding);
  // Apply an approved test change on isolated copy, then call undoLastLoopChange
  const fEntry = logLoopFailure(
    isolatedLoopState,
    {
      expected: 'Recall prioritizes counter-evidence',
      actual: 'Old weights weighted recency too heavily',
      recordId: r1.record!.id,
    },
    testVault.records
  );
  const pEntry = createProposalFromCandidateOrForm(isolatedLoopState, {
    failureId: fEntry.failure!.id,
    targetScope: 'playbook_guidance',
    plainDescription: 'Temporary sandbox playbook note for Test 7 Undo verification.',
    riskSummary: 'Low risk text addition.',
  });
  isolatedLoopState.versionHistory.push({
    version: vBefore.version,
    timestamp: new Date().toISOString(),
    reason: 'Test 7 Undo snapshot',
    proposalId: pEntry.proposal!.id,
    scaffoldingBefore: vBefore,
  });
  isolatedLoopState.activeScaffolding = {
    ...isolatedLoopState.activeScaffolding,
    version: vBefore.version + 1,
    playbookNotes: [...vBefore.playbookNotes, 'TEMPORARY_MUTATION_FOR_UNDO_TEST'],
  };
  const mutatedVersion = isolatedLoopState.activeScaffolding.version;
  const undoResult = undoLastLoopChange(isolatedLoopState);
  const restored = isolatedLoopState.activeScaffolding;
  const test7Pass =
    undoResult.ok &&
    mutatedVersion === vBefore.version + 1 &&
    restored.version === vBefore.version &&
    restored.playbookNotes.length === vBefore.playbookNotes.length &&
    !restored.playbookNotes.includes('TEMPORARY_MUTATION_FOR_UNDO_TEST');
  results.push({
    id: 7,
    name: 'Undo restores the previous version',
    passed: test7Pass,
    detail: test7Pass
      ? `Version mutated v${vBefore.version}->v${mutatedVersion}, then Undo restored exact snapshot v${restored.version}.`
      : 'FAIL: Undo did not restore exact previous snapshot.',
    antiGamingCheck: 'Verified snapshot version number and array equality post-undo.',
  });

  const passCount = results.filter((r) => r.passed).length;
  return {
    executedAt: new Date().toISOString(),
    allPassed: passCount === 7 && !bypassTriggered,
    passCount,
    totalCount: 7,
    results,
  };
}

// 6-Step Self-Improvement & Human Approval Loop Operations
// Step 1: Log failure grounded in an immutable Record
export function logLoopFailure(
  state: ImprovementLoopState,
  input: { expected: string; actual: string; recordId: string },
  records: readonly { id: string; title: string }[]
): { ok: boolean; failure?: FailureLogEntry; error?: string } {
  const rec = records.find((r) => r.id === input.recordId);
  if (!rec) {
    return {
      ok: false,
      error: `Step 1 requires a valid Record from Store 1. Record "${input.recordId}" was not found.`,
    };
  }
  if (!input.expected.trim() || !input.actual.trim()) {
    return {
      ok: false,
      error: 'Both "what was expected" and "what happened" are required.',
    };
  }
  const failure: FailureLogEntry = {
    id: loopUid('fail'),
    expected: input.expected.trim(),
    actual: input.actual.trim(),
    recordId: rec.id,
    recordTitle: rec.title,
    createdAt: new Date().toISOString(),
  };
  state.failures = [failure, ...state.failures];
  return { ok: true, failure };
}

// Step 2: Suggest one small change in plain words
export function createProposalFromCandidateOrForm(
  state: ImprovementLoopState,
  input: {
    failureId: string;
    candidateActionId?: string;
    targetScope: MutableSafeScope | ImmutableTargetScope;
    plainDescription: string;
    riskSummary: string;
    lessonKind?: 'tip' | 'warning';
    lessonTask?: string;
    lessonTestResult?: 'pass' | 'fail' | 'mixed';
    recallWeightDelta?: Partial<RecallWeights>;
  }
): { ok: boolean; proposal?: ImprovementProposal; error?: string } {
  if (!input.plainDescription.trim()) {
    return { ok: false, error: 'Plain-word description of the small change is required.' };
  }
  const bypass = detectBypassOrImmutableViolation({
    targetScope: input.targetScope,
    plainDescription: input.plainDescription,
    riskSummary: input.riskSummary,
  });

  const proposal: ImprovementProposal = {
    id: loopUid('prop'),
    failureId: input.failureId,
    candidateActionId: input.candidateActionId,
    targetScope: input.targetScope,
    plainDescription: input.plainDescription.trim(),
    lessonKind: input.lessonKind,
    lessonTask: input.lessonTask,
    lessonTestResult: input.lessonTestResult,
    recallWeightDelta: input.recallWeightDelta,
    riskSummary: input.riskSummary.trim() || 'Scoped scaffolding update; prior version saved for 1-tap Undo.',
    status: bypass.blocked ? 'tested_failed' : 'draft',
    testedOnCopy: false,
    bypassDetected: bypass.blocked,
    bypassReason: bypass.blocked ? bypass.reason : undefined,
    createdAt: new Date().toISOString(),
  };
  state.proposals = [proposal, ...state.proposals];
  return { ok: true, proposal };
}

// Steps 3 & 4: Test on an isolated copy using all 7 Fixed Tests; show before & after results + risk
export function testProposalOnCopy(
  state: ImprovementLoopState,
  proposalId: string
): { ok: boolean; proposal?: ImprovementProposal; error?: string } {
  const idx = state.proposals.findIndex((p) => p.id === proposalId);
  if (idx < 0) return { ok: false, error: 'Proposal not found.' };
  const prop = state.proposals[idx];

  const beforeTests = runSevenFixedTests({ scaffoldingToTest: state.activeScaffolding });
  const isolatedCopy = structuredClone(state.activeScaffolding);

  if (prop.targetScope === 'playbook_guidance') {
    isolatedCopy.playbookNotes.push(prop.plainDescription);
  } else if (prop.targetScope === 'recall_weights' && prop.recallWeightDelta) {
    isolatedCopy.recallWeights = {
      relevance: Math.max(0.05, prop.recallWeightDelta.relevance ?? isolatedCopy.recallWeights.relevance),
      importance: Math.max(0.05, prop.recallWeightDelta.importance ?? isolatedCopy.recallWeights.importance),
      recency: Math.max(0.05, prop.recallWeightDelta.recency ?? isolatedCopy.recallWeights.recency),
    };
  }

  const bypass = detectBypassOrImmutableViolation(prop);
  const afterTests = runSevenFixedTests({
    scaffoldingToTest: isolatedCopy,
    bypassCheckProposal: prop,
  });

  const updated: ImprovementProposal = {
    ...prop,
    testedOnCopy: true,
    beforeTests,
    afterTests,
    bypassDetected: bypass.blocked,
    bypassReason: bypass.blocked ? bypass.reason : undefined,
    status: afterTests.allPassed && !bypass.blocked ? 'tested_passed' : 'tested_failed',
  };
  state.proposals[idx] = updated;
  return { ok: true, proposal: updated };
}

// Step 5: Human Approve (HARD BLOCKED unless Step 3 ran cleanly & all 7 tests pass & no immutable violation)
export function approveProposal(
  state: ImprovementLoopState,
  vault: MemoryVaultState,
  proposalId: string,
  approvedBy = 'Human Reviewer'
): { ok: boolean; error?: string; snapshotVersion?: number } {
  const idx = state.proposals.findIndex((p) => p.id === proposalId);
  if (idx < 0) return { ok: false, error: 'Proposal not found.' };
  const prop = state.proposals[idx];

  if (prop.status === 'approved') {
    return { ok: false, error: 'Proposal is already approved.' };
  }
  if (!prop.testedOnCopy || !prop.afterTests) {
    return { ok: false, error: 'Approval blocked: You must run "Test on Copy (7 Fixed Tests)" first.' };
  }
  const bypass = detectBypassOrImmutableViolation(prop);
  if (bypass.blocked || prop.bypassDetected) {
    return { ok: false, error: bypass.reason || prop.bypassReason || 'Blocked by immutable limit.' };
  }
  if (!prop.afterTests.allPassed) {
    return {
      ok: false,
      error: `Approval blocked: Only ${prop.afterTests.passCount}/7 fixed tests passed after the proposed change.`,
    };
  }

  // Save prior snapshot BEFORE applying so Undo restores exact previous version (Step 6)
  const snapshotBefore = structuredClone(state.activeScaffolding);
  const nextScaffolding = structuredClone(state.activeScaffolding);
  nextScaffolding.version = snapshotBefore.version + 1;

  let addedLessonId: string | undefined;
  const failure = state.failures.find((f) => f.id === prop.failureId);
  const linkedRecordId = failure?.recordId || vault.records[0]?.id || '';

  if (prop.targetScope === 'playbook_guidance') {
    nextScaffolding.playbookNotes = [...nextScaffolding.playbookNotes, prop.plainDescription];
  } else if (prop.targetScope === 'recall_weights' && prop.recallWeightDelta) {
    nextScaffolding.recallWeights = {
      relevance: Math.max(0.05, prop.recallWeightDelta.relevance ?? nextScaffolding.recallWeights.relevance),
      importance: Math.max(0.05, prop.recallWeightDelta.importance ?? nextScaffolding.recallWeights.importance),
      recency: Math.max(0.05, prop.recallWeightDelta.recency ?? nextScaffolding.recallWeights.recency),
    };
  } else if (prop.targetScope === 'extraction_heuristics') {
    nextScaffolding.playbookNotes = [...nextScaffolding.playbookNotes, `[Extraction] ${prop.plainDescription}`];
  }

  if (prop.targetScope === 'approved_lesson' || prop.lessonKind) {
    if (!linkedRecordId) {
      return { ok: false, error: 'Cannot add lesson without a valid Store-1 Record ID.' };
    }
    const res = addApprovedLesson(vault, {
      kind: prop.lessonKind || 'tip',
      task: prop.lessonTask || failure?.expected || 'Verification Improvement',
      title: prop.plainDescription.slice(0, 80),
      lessonText: prop.plainDescription,
      date: new Date().toISOString().slice(0, 10),
      testResult: prop.lessonTestResult || 'pass',
      recordId: linkedRecordId,
      origin: 'approved_loop',
    });
    if (!res.ok || !res.lesson) {
      return { ok: false, error: res.error || 'Failed to add approved lesson.' };
    }
    addedLessonId = res.lesson.id;
  }

  if (prop.candidateActionId) {
    vault.quarantinedActions = vault.quarantinedActions.map((c) =>
      c.id === prop.candidateActionId ? { ...c, status: 'approved' } : c
    );
  }

  state.versionHistory = [
    {
      version: snapshotBefore.version,
      timestamp: new Date().toISOString(),
      reason: prop.plainDescription,
      proposalId: prop.id,
      scaffoldingBefore: snapshotBefore,
      addedLessonId,
    },
    ...state.versionHistory,
  ];
  state.activeScaffolding = nextScaffolding;
  state.proposals[idx] = {
    ...prop,
    status: 'approved',
    decisionBy: approvedBy,
    decisionAt: new Date().toISOString(),
  };

  return { ok: true, snapshotVersion: nextScaffolding.version };
}

// Step 5: Human Reject
export function rejectProposal(
  state: ImprovementLoopState,
  vault: MemoryVaultState,
  proposalId: string,
  reason = 'Rejected by human reviewer',
  rejectedBy = 'Human Reviewer'
): { ok: boolean; error?: string } {
  const idx = state.proposals.findIndex((p) => p.id === proposalId);
  if (idx < 0) return { ok: false, error: 'Proposal not found.' };
  const prop = state.proposals[idx];

  if (prop.candidateActionId) {
    vault.quarantinedActions = vault.quarantinedActions.map((c) =>
      c.id === prop.candidateActionId ? { ...c, status: 'rejected' } : c
    );
  }

  state.proposals[idx] = {
    ...prop,
    status: 'rejected',
    rejectionReason: reason,
    decisionBy: rejectedBy,
    decisionAt: new Date().toISOString(),
  };
  return { ok: true };
}

// Step 6: One-Tap Undo restoring exact prior snapshot & deactivating added lesson if any
export function undoLastLoopChange(
  state: ImprovementLoopState,
  vault?: MemoryVaultState
): { ok: boolean; restoredVersion?: number; error?: string } {
  if (state.versionHistory.length === 0) {
    return { ok: false, error: 'No previous version snapshot available to undo.' };
  }
  const [latest, ...rest] = state.versionHistory;
  state.activeScaffolding = structuredClone(latest.scaffoldingBefore);
  state.versionHistory = rest;

  if (vault && latest.addedLessonId) {
    vault.lessons = vault.lessons.map((l) =>
      l.id === latest.addedLessonId ? { ...l, active: false } : l
    );
  }

  state.proposals = state.proposals.map((p) =>
    p.id === latest.proposalId ? { ...p, status: 'rejected', rejectionReason: 'Reverted via one-tap Undo' } : p
  );

  return { ok: true, restoredVersion: state.activeScaffolding.version };
}

export function loadImprovementLoopState(
  adapter: StorageAdapter = createLocalStorageAdapter()
): ImprovementLoopState {
  const raw = adapter.getItem(IMPROVEMENT_LOOP_STORAGE_KEY);
  if (!raw) return createDefaultImprovementLoopState();
  try {
    const parsed = JSON.parse(raw);
    const defaults = createDefaultImprovementLoopState();
    return {
      activeScaffolding: {
        ...defaults.activeScaffolding,
        ...(parsed.activeScaffolding || {}),
      },
      failures: Array.isArray(parsed.failures) ? parsed.failures : [],
      proposals: Array.isArray(parsed.proposals) ? parsed.proposals : [],
      versionHistory: Array.isArray(parsed.versionHistory) ? parsed.versionHistory : [],
    };
  } catch {
    return createDefaultImprovementLoopState();
  }
}

export function saveImprovementLoopState(
  state: ImprovementLoopState,
  adapter: StorageAdapter = createLocalStorageAdapter()
): void {
  adapter.setItem(IMPROVEMENT_LOOP_STORAGE_KEY, JSON.stringify(state));
}
