import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FilePlus2,
  History,
  Lock,
  Play,
  RotateCcw,
  Search,
  Shield,
  Upload,
  XCircle,
} from 'lucide-react';
import { extractPdfText } from '../lib/folderImporter.ts';
import { loadFullText, saveFullText } from '../lib/scavFullTextStore.ts';
import {
  ATTACHED_CORPUS_MANIFEST,
  appendMemoryRecord,
  appendRecordCorrection,
  canUseAiInUnder18Section,
  createMemoryNote,
  hydrateVaultFullTexts,
  ingestDocumentIntoVault,
  loadMemoryVault,
  loadPrivacyGovernance,
  openOriginalRecordsForNote,
  promoteUntrustedToActiveLesson,
  recallMemories,
  rescanVaultGenreAssessments,
  resolveNoteTrust,
  saveMemoryVault,
  savePrivacyGovernance,
  scanForMinorPersonalInfo,
  sha256Hex,
  type CandidateLearningAction,
  type EvidenceStance,
  type ExtractionStatus as VaultExtractionStatus,
  type MemoryNote,
  type MemoryVaultState,
  type PrivacyGovernanceState,
  type RecallResult,
} from '../lib/scavMemoryEngine.ts';
import {
  CORE_AREA_KEYS,
  IMPROVEMENT_TARGET_META,
  formatVerdictLabel,
  loadImprovementFocus,
  saveImprovementFocus,
  verdictBadgeClasses,
  type CoreEngineeringAreaKey,
  type ImprovementFitVerdict,
  type ImprovementFocusConfig,
} from '../lib/documentGenreAnalyzer.ts';
import {
  IMMUTABLE_LIMITS,
  IMMUTABLE_TARGET_SCOPES,
  approveProposal,
  createProposalFromCandidateOrForm,
  loadImprovementLoopState,
  logLoopFailure,
  rejectProposal,
  runSevenFixedTests,
  saveImprovementLoopState,
  testProposalOnCopy,
  undoLastLoopChange,
  type ImprovementLoopState,
  type ImmutableTargetScope,
  type MutableSafeScope,
  type SevenTestsSuiteResult,
} from '../lib/scavImprovementLoop.ts';

import {
  fetchGroundTruthBenchmarkPack,
  importBenchmarkPackIntoVault,
  runRecallBenchmarkAndTune,
  type RecallTuningReport,
} from '../lib/recallBenchmark.ts';

import { ResearchScoutPanel } from './ResearchScoutPanel.tsx';

interface MemoryAndApprovalPanelProps {
  auditEntries?: Array<{ at: string; s: string }>;
  onRecordAuditNote?: (note: string) => void;
}

type VaultSection = 'corpus' | 'scout' | 'records' | 'notes' | 'lessons' | 'recall' | 'loop' | 'privacy';

function mapPdfStatus(status: 'text-extracted' | 'no-text-layer-detected' | 'needs-extraction-review'): VaultExtractionStatus {
  if (status === 'text-extracted') return 'ok';
  if (status === 'no-text-layer-detected') return 'no-text-layer';
  return 'partial';
}

export const MemoryAndApprovalPanel: React.FC<MemoryAndApprovalPanelProps> = ({
  auditEntries = [],
  onRecordAuditNote,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [section, setSection] = useState<VaultSection>('corpus');
  const [vault, setVault] = useState<MemoryVaultState>(() => loadMemoryVault());
  const [loopState, setLoopState] = useState<ImprovementLoopState>(() => loadImprovementLoopState());
  const [privacy, setPrivacy] = useState<PrivacyGovernanceState>(() => loadPrivacyGovernance());

  useEffect(() => {
    let cancelled = false;
    void hydrateVaultFullTexts(loadMemoryVault()).then((hydrated) => {
      if (cancelled) return;
      const byHash = new Map(hydrated.records.map((r) => [r.sha256, r]));
      setVault((prev) => {
        let updated = false;
        const records = prev.records.map((r) => {
          const full = byHash.get(r.sha256);
          if (full && full.content.length > r.content.length) {
            updated = true;
            return full;
          }
          return r;
        });
        return updated ? { ...prev, records } : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [ingestProgress, setIngestProgress] = useState<{ cur: number; total: number; label: string } | null>(null);

  // Store 1 Add Record form
  const [recTitle, setRecTitle] = useState('');
  const [recUrl, setRecUrl] = useState('');
  const [recAuthor, setRecAuthor] = useState('');
  const [recDate, setRecDate] = useState('');
  const [recStance, setRecStance] = useState<EvidenceStance>('neutral');
  const [recContent, setRecContent] = useState('');
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [correctionText, setCorrectionText] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [expandedFullTextId, setExpandedFullTextId] = useState<string | null>(null);
  const [fullTextCache, setFullTextCache] = useState<Record<string, { text: string; source: 'inline' | 'indexeddb'; charCount: number; pageCount?: number }>>({});
  const [loadingFullTextId, setLoadingFullTextId] = useState<string | null>(null);

  // Store 2 Notes state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSummary, setNoteSummary] = useState('');
  const [noteReflection, setNoteReflection] = useState('');
  const [noteRecordId, setNoteRecordId] = useState('');
  const [noteStance, setNoteStance] = useState<EvidenceStance>('neutral');
  const [inspectedNoteId, setInspectedNoteId] = useState<string | null>(null);

  // Recall & Benchmark Tuner state
  const [recallQuery, setRecallQuery] = useState('City of Ekurhuleni audit opinion 2023');
  const [recallResult, setRecallResult] = useState<RecallResult | null>(null);
  const [benchmarkBusy, setBenchmarkBusy] = useState(false);
  const [tuningReport, setTuningReport] = useState<RecallTuningReport | null>(null);

  // 6-step loop state
  const [failExpected, setFailExpected] = useState('');
  const [failActual, setFailActual] = useState('');
  const [failRecordId, setFailRecordId] = useState('');
  const [propFailureId, setPropFailureId] = useState('');
  const [propScope, setPropScope] = useState<MutableSafeScope | ImmutableTargetScope>('playbook_guidance');
  const [propDesc, setPropDesc] = useState('');
  const [propRisk, setPropRisk] = useState('Low risk scoped update; prior version saved for 1-tap Undo.');
  const [propLessonKind, setPropLessonKind] = useState<'tip' | 'warning'>('tip');
  const [standaloneTests, setStandaloneTests] = useState<SevenTestsSuiteResult | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  // Privacy form
  const [guardianNameInput, setGuardianNameInput] = useState(privacy.guardianName || '');

  // App Improvement Area Filter state
  const [focusConfig, setFocusConfig] = useState<ImprovementFocusConfig>(() => loadImprovementFocus());
  const [focusTermsText, setFocusTermsText] = useState(() =>
    loadImprovementFocus().focusTerms.join(', ')
  );
  const [rescanning, setRescanning] = useState(false);
  const [recordFitFilter, setRecordFitFilter] = useState<'all' | 'strong_fit' | 'partial_fit' | 'other'>('all');
  const [quarantineFitFilter, setQuarantineFitFilter] = useState<'all' | 'strong_fit' | 'partial_fit' | 'other'>('all');
  const [expandedGenreId, setExpandedGenreId] = useState<string | null>(null);

  const persistVault = (next: MemoryVaultState) => {
    const cloned: MemoryVaultState = {
      ...next,
      records: [...next.records],
      notes: [...next.notes],
      lessons: [...next.lessons],
      quarantinedActions: [...next.quarantinedActions],
    };
    saveMemoryVault(cloned);
    setVault(cloned);
  };

  const persistLoop = (next: ImprovementLoopState) => {
    const cloned: ImprovementLoopState = {
      activeScaffolding: structuredClone(next.activeScaffolding),
      failures: [...next.failures],
      proposals: [...next.proposals],
      versionHistory: [...next.versionHistory],
    };
    saveImprovementLoopState(cloned);
    setLoopState(cloned);
  };

  const persistPrivacy = (next: PrivacyGovernanceState) => {
    const cloned = structuredClone(next);
    savePrivacyGovernance(cloned);
    setPrivacy(cloned);
  };

  const logAudit = (msg: string) => {
    onRecordAuditNote?.(`[Memory Vault] ${msg}`);
  };

  const liveMinorScan = useMemo(
    () => scanForMinorPersonalInfo(`${recTitle}\n${recContent}`),
    [recTitle, recContent]
  );

  const inspectedNoteResolution = useMemo(() => {
    if (!inspectedNoteId) return null;
    return openOriginalRecordsForNote(inspectedNoteId, vault);
  }, [inspectedNoteId, vault]);

  const activeTipLessons = useMemo(
    () => vault.lessons.filter((l) => l.active && l.kind === 'tip'),
    [vault.lessons]
  );
  const activeWarningLessons = useMemo(
    () => vault.lessons.filter((l) => l.active && l.kind === 'warning'),
    [vault.lessons]
  );

  const matchesFitFilter = (
    verdict: ImprovementFitVerdict | undefined,
    filter: 'all' | 'strong_fit' | 'partial_fit' | 'other'
  ) => {
    if (filter === 'all') return true;
    if (filter === 'strong_fit') return verdict === 'strong_fit';
    if (filter === 'partial_fit') return verdict === 'partial_fit';
    return verdict === 'low_fit' || verdict === 'reference_only' || !verdict;
  };

  const filteredRecords = useMemo(
    () => vault.records.filter((r) => matchesFitFilter(r.genreAssessment?.verdict, recordFitFilter)),
    [vault.records, recordFitFilter]
  );

  const sortedFilteredQuarantine = useMemo(() => {
    const rank = (v?: ImprovementFitVerdict) =>
      v === 'strong_fit' ? 3 : v === 'partial_fit' ? 2 : v === 'low_fit' ? 1 : 0;
    return vault.quarantinedActions
      .filter((c) => matchesFitFilter(c.genreAssessment?.verdict, quarantineFitFilter))
      .sort((a, b) => rank(b.genreAssessment?.verdict) - rank(a.genreAssessment?.verdict));
  }, [vault.quarantinedActions, quarantineFitFilter]);

  const handleSaveFocusAndRescan = async () => {
    setRescanning(true);
    try {
      const nextFocus: ImprovementFocusConfig = {
        ...focusConfig,
        focusTerms: focusTermsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 40),
        updatedAt: new Date().toISOString(),
      };
      saveImprovementFocus(nextFocus);
      setFocusConfig(nextFocus);

      // Hydrate full text from IndexedDB before re-scoring so zero pages are skipped
      const hydrated = await hydrateVaultFullTexts({
        ...vault,
        records: [...vault.records],
        notes: [...vault.notes],
        lessons: [...vault.lessons],
        quarantinedActions: [...vault.quarantinedActions],
      });
      const stats = rescanVaultGenreAssessments(hydrated, nextFocus);
      persistVault(hydrated);
      const msg = `Area filters saved & re-scanned ${stats.scanned} record(s): ${stats.strongFit} Strong Fit, ${stats.partialFit} Partial Fit, ${stats.referenceOrLow} Low / Reference.`;
      setNotice({ kind: 'ok', text: msg });
      logAudit(msg);
    } finally {
      setRescanning(false);
    }
  };

  const handleAutoIngestCorpus = async () => {
    if (ingesting) return;
    setIngesting(true);
    setNotice(null);
    const working: MemoryVaultState = {
      ...vault,
      records: [...vault.records],
      notes: [...vault.notes],
      lessons: [...vault.lessons],
      quarantinedActions: [...vault.quarantinedActions],
    };
    let added = 0;
    let duplicates = 0;
    let failed = 0;
    const failureDetails: string[] = [];
    const total = ATTACHED_CORPUS_MANIFEST.length;

    try {
      for (let i = 0; i < total; i++) {
        const entry = ATTACHED_CORPUS_MANIFEST[i];
        setIngestProgress({ cur: i + 1, total, label: entry.fileName });
        try {
          const resp = await fetch(entry.assetUrl);
          if (!resp.ok) {
            failed++;
            failureDetails.push(`${entry.fileName}: HTTP ${resp.status}`);
            continue;
          }
          const buffer = await resp.arrayBuffer();
          const bytes = new Uint8Array(buffer).slice();
          // Hash BEFORE PDF extraction so bytes are always intact even if a worker transfers a copy
          const fileHash = sha256Hex(bytes);
          const hashPreview = fileHash.slice(0, 10);

          let text = '';
          let extStatus: VaultExtractionStatus = 'ok';
          let extNote = '';
          let pageCount: number | undefined;
          if (entry.mimeType === 'application/pdf' || entry.fileName.toLowerCase().endsWith('.pdf')) {
            const pdfRes = await extractPdfText(buffer.slice(0), {
              onPageProgress: (page, totalPages) => {
                setIngestProgress({ cur: i + 1, total, label: `${entry.fileName} (p. ${page}/${totalPages})` });
              },
            });
            text = pdfRes.text;
            pageCount = pdfRes.pageCount;
            extStatus = mapPdfStatus(pdfRes.status);
            if (text) {
              await saveFullText(fileHash, text, pageCount);
            }
            extNote =
              extStatus === 'ok'
                ? `Extracted entire PDF locally (${pageCount} pages, ${text.length.toLocaleString()} characters; full text persisted in IndexedDB).`
                : `PDF extraction status: ${pdfRes.status} (hash ${hashPreview} preserved).`;
          } else {
            text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
            extStatus = text.trim() ? 'ok' : 'no-text-layer';
            if (text) {
              await saveFullText(fileHash, text);
            }
            extNote = `Full plain text decoded locally (${text.length.toLocaleString()} characters).`;
          }

          const res = ingestDocumentIntoVault(
            working,
            {
              title: entry.knownTitle,
              content: text || `${entry.knownTitle} (${entry.fileName}) — no text layer extracted.`,
              fileName: entry.fileName,
              mimeType: entry.mimeType,
              byteLength: bytes.byteLength,
              pageCount,
              rawBytes: bytes,
              collectedBy: 'corpus-auto-ingest',
              extractionStatus: extStatus,
              extractionNote: extNote,
            },
            privacy
          );

          if (!res.ok) {
            failed++;
            failureDetails.push(`${entry.fileName}: ${res.error || 'blocked'}`);
          } else if (res.duplicate) {
            duplicates++;
          } else {
            added++;
          }
        } catch (err) {
          failed++;
          const reason = err instanceof Error ? err.message : String(err);
          failureDetails.push(`${entry.fileName}: ${reason}`);
        }
      }

      working.lastIngestedManifestAt = new Date().toISOString();
      persistVault(working);
      const detailSuffix = failureDetails.length > 0 ? ` Failures: ${failureDetails.join(' | ')}` : '';
      const msg = `Auto-ingest complete: ${added} new record(s) + note(s) + quarantined action(s), ${duplicates} already present, ${failed} failed. Zero external rules auto-activated.${detailSuffix}`;
      setNotice({ kind: failed > 0 ? 'warn' : 'ok', text: msg });
      logAudit(msg);
    } finally {
      setIngesting(false);
      setIngestProgress(null);
    }
  };

  const handleLocalFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIngesting(true);
    setNotice(null);
    const working: MemoryVaultState = {
      ...vault,
      records: [...vault.records],
      notes: [...vault.notes],
      lessons: [...vault.lessons],
      quarantinedActions: [...vault.quarantinedActions],
    };
    let added = 0;
    let duplicates = 0;
    let blocked = 0;
    const uploadErrors: string[] = [];
    const files = Array.from(fileList);

    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setIngestProgress({ cur: i + 1, total: files.length, label: f.name });
        try {
          const buffer = await f.arrayBuffer();
          const bytes = new Uint8Array(buffer).slice();
          let content = '';
          let pageCount: number | undefined;
          let extractionStatus: VaultExtractionStatus = 'ok';
          let extractionNote = '';
          const fileHash = sha256Hex(bytes);
          if (f.name.toLowerCase().endsWith('.pdf')) {
            const pdfRes = await extractPdfText(buffer.slice(0), {
              onPageProgress: (page, totalPages) => {
                setIngestProgress({ cur: i + 1, total: files.length, label: `${f.name} (p. ${page}/${totalPages})` });
              },
            });
            content = pdfRes.text;
            pageCount = pdfRes.pageCount;
            extractionStatus = mapPdfStatus(pdfRes.status);
            if (content) {
              await saveFullText(fileHash, content, pageCount);
            }
            extractionNote =
              extractionStatus === 'ok'
                ? `Extracted entire PDF locally (${pageCount} pages, ${content.length.toLocaleString()} characters; persisted in IndexedDB).`
                : `PDF extraction status: ${pdfRes.status} (hash ${fileHash.slice(0, 10)} preserved).`;
          } else {
            content = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
            extractionStatus = content.trim() ? 'ok' : 'no-text-layer';
            if (content) {
              await saveFullText(fileHash, content);
            }
          }
          const res = ingestDocumentIntoVault(
            working,
            {
              content: content || `${f.name} — no text layer detected.`,
              fileName: f.name,
              mimeType: f.type || 'application/octet-stream',
              byteLength: bytes.byteLength,
              pageCount,
              rawBytes: bytes,
              collectedBy: 'manual-upload',
              extractionStatus,
              extractionNote,
            },
            privacy
          );
          if (!res.ok) {
            blocked++;
            uploadErrors.push(`${f.name}: ${res.error || 'blocked'}`);
          } else if (res.duplicate) {
            duplicates++;
          } else {
            added++;
          }
        } catch (err) {
          blocked++;
          uploadErrors.push(`${f.name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      persistVault(working);
      if (blocked === 0) {
        const msg = `Uploaded ${files.length} file(s): ${added} ingested to Records + Notes + Quarantine, ${duplicates} duplicate(s) skipped.`;
        setNotice({ kind: 'ok', text: msg });
        logAudit(msg);
      } else {
        const msg = `Uploaded ${files.length} file(s): ${added} ingested, ${duplicates} duplicate(s), ${blocked} blocked/failed. Details: ${uploadErrors.join(' | ')}`;
        setNotice({ kind: 'error', text: msg });
        logAudit(msg);
      }
    } finally {
      setIngesting(false);
      setIngestProgress(null);
    }
  };

  const handleAddRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const working: MemoryVaultState = { ...vault, records: [...vault.records] };
    const res = appendMemoryRecord(
      working,
      {
        title: recTitle.trim(),
        content: recContent,
        sourceUrl: recUrl.trim(),
        author: recAuthor.trim(),
        eventDate: recDate.trim(),
        collectedBy: 'operator',
        trustLevel: 'user_submitted',
        stance: recStance,
      },
      privacy
    );
    if (!res.ok || !res.record) {
      setNotice({ kind: 'error', text: res.error || 'Could not append record.' });
      return;
    }
    persistVault(working);
    setNotice({
      kind: res.duplicateOfId ? 'warn' : 'ok',
      text: res.duplicateOfId
        ? `Duplicate hash detected; matched existing record ${res.duplicateOfId}.`
        : `Appended immutable record ${res.record.id} (SHA-256: ${res.record.sha256.slice(0, 12)}...).`,
    });
    logAudit(`Appended Store-1 record: ${res.record.title}`);
    setRecTitle('');
    setRecUrl('');
    setRecAuthor('');
    setRecDate('');
    setRecContent('');
  };

  const handleAppendCorrection = (priorId: string) => {
    if (!correctionText.trim() || !correctionReason.trim()) {
      setNotice({ kind: 'error', text: 'Both corrected text and correction reason are required.' });
      return;
    }
    const working: MemoryVaultState = { ...vault, records: [...vault.records] };
    const res = appendRecordCorrection(
      working,
      priorId,
      {
        correctedContent: correctionText.trim(),
        correctionReason: correctionReason.trim(),
        collectedBy: 'operator',
      },
      privacy
    );
    if (!res.ok || !res.record) {
      setNotice({ kind: 'error', text: res.error || 'Failed to append correction.' });
      return;
    }
    persistVault(working);
    setCorrectingId(null);
    setCorrectionText('');
    setCorrectionReason('');
    setNotice({
      kind: 'ok',
      text: `Appended correction record ${res.record.id} referencing ${priorId}. Original record remains untouched.`,
    });
    logAudit(`Appended correction for ${priorId}`);
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteSummary.trim()) return;
    const working: MemoryVaultState = { ...vault, notes: [...vault.notes] };
    const created = createMemoryNote(working, {
      title: noteTitle.trim() || 'Untitled Summary Note',
      summary: noteSummary.trim(),
      reflection: noteReflection.trim(),
      recordIds: noteRecordId ? [noteRecordId] : [],
      stance: noteStance,
    });
    persistVault(working);
    const trust = resolveNoteTrust(created, working.records);
    setNotice({
      kind: trust.isUnsupported ? 'warn' : 'ok',
      text: `Saved Note (${trust.trustLabel}). Remember: Notes are never evidence.`,
    });
    setNoteTitle('');
    setNoteSummary('');
    setNoteReflection('');
  };

  const handleCreateOrphanTestNote = () => {
    const working: MemoryVaultState = { ...vault, notes: [...vault.notes] };
    const orphan: MemoryNote = createMemoryNote(working, {
      title: 'Orphan Note (No Linked Record)',
      summary: 'Synthetic reflection with a missing record reference to prove Unsupported labeling.',
      reflection: 'Must resolve to Unsupported until linked to an immutable Store-1 record.',
      recordIds: ['rec_missing_verification_ref'],
    });
    persistVault(working);
    setInspectedNoteId(orphan.id);
    setNotice({
      kind: 'warn',
      text: `Created orphan note ${orphan.id} — labeled "Unsupported" because no Store-1 record exists for it.`,
    });
  };

  const handleTestUntrustedSelfPromotion = () => {
    try {
      promoteUntrustedToActiveLesson();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setNotice({ kind: 'error', text: msg });
      logAudit('Verified untrusted self-promotion block');
    }
  };

  const handleQueueCandidate = (cand: CandidateLearningAction) => {
    const workingLoop: ImprovementLoopState = {
      ...loopState,
      failures: [...loopState.failures],
      proposals: [...loopState.proposals],
    };
    const workingVault: MemoryVaultState = {
      ...vault,
      quarantinedActions: vault.quarantinedActions.map((c) =>
        c.id === cand.id ? { ...c, status: 'queued_in_loop' } : c
      ),
    };
    const failRes = logLoopFailure(
      workingLoop,
      {
        expected: `Incorporate verified insight from "${cand.sourceTitle}"`,
        actual: cand.summary || 'Insight currently quarantined as untrusted external data.',
        recordId: cand.recordId,
      },
      workingVault.records
    );
    if (!failRes.ok || !failRes.failure) {
      setNotice({ kind: 'error', text: failRes.error || 'Could not queue candidate into Step 1.' });
      return;
    }
    const mappedScope: MutableSafeScope =
      cand.proposedKind === 'recall_weights'
        ? 'recall_weights'
        : cand.proposedKind === 'extraction_heuristics'
          ? 'extraction_heuristics'
          : cand.proposedKind === 'tip' || cand.proposedKind === 'warning'
            ? 'approved_lesson'
            : 'playbook_guidance';

    const propRes = createProposalFromCandidateOrForm(workingLoop, {
      failureId: failRes.failure.id,
      candidateActionId: cand.id,
      targetScope: mappedScope,
      plainDescription: cand.suggestedChange,
      riskSummary: cand.injectionFlags.length
        ? `Caution: source triggered injection flags (${cand.injectionFlags.join(', ')}). Must pass 7 Fixed Tests.`
        : 'Quarantined takeaway proposed as small scoped change. Prior version saved for 1-tap Undo.',
      lessonKind: cand.proposedKind === 'warning' ? 'warning' : 'tip',
      lessonTask: 'Ingested corpus takeaway review',
      lessonTestResult: 'mixed',
    });
    if (!propRes.ok || !propRes.proposal) {
      setNotice({ kind: 'error', text: propRes.error || 'Could not create Step 2 proposal.' });
      return;
    }
    persistVault(workingVault);
    persistLoop(workingLoop);
    setPropFailureId(failRes.failure.id);
    setSection('loop');
    setNotice({
      kind: 'ok',
      text: `Queued quarantined item into 6-step loop as proposal ${propRes.proposal.id}. Run "Test on Copy (7 Fixed Tests)" before approving.`,
    });
  };

  const handleDismissCandidate = (candId: string) => {
    const workingVault: MemoryVaultState = {
      ...vault,
      quarantinedActions: vault.quarantinedActions.map((c) =>
        c.id === candId ? { ...c, status: 'rejected' } : c
      ),
    };
    persistVault(workingVault);
    setNotice({ kind: 'ok', text: `Dismissed quarantined action ${candId}.` });
  };

  const handleRunRecall = () => {
    const res = recallMemories(
      recallQuery,
      vault,
      loopState.activeScaffolding.recallWeights,
      12
    );
    setRecallResult(res);
  };

  const handleImportBenchmarkPack = async () => {
    if (benchmarkBusy) return;
    setBenchmarkBusy(true);
    try {
      const pack = await fetchGroundTruthBenchmarkPack();
      const working: MemoryVaultState = {
        ...vault,
        records: [...vault.records],
        notes: [...vault.notes],
        lessons: [...vault.lessons],
        quarantinedActions: [...vault.quarantinedActions],
      };
      const stats = importBenchmarkPackIntoVault(working, pack, privacy);
      persistVault(working);
      const report = runRecallBenchmarkAndTune(
        working,
        loopState.activeScaffolding.recallWeights,
        auditEntries
      );
      setTuningReport(report);
      const msg = `Imported real benchmark pack (${pack.totalRecords} SA National Treasury & Crossref records): ${stats.added} added, ${stats.duplicates} already present, ${stats.blocked} blocked. Benchmark scored ${report.baseline.compositeScore}/100 across ${report.totalQueries} queries.`;
      setNotice({ kind: stats.blocked > 0 ? 'warn' : 'ok', text: msg });
      logAudit(msg);
    } catch (err) {
      const msg = `Benchmark import failed: ${err instanceof Error ? err.message : String(err)}`;
      setNotice({ kind: 'error', text: msg });
    } finally {
      setBenchmarkBusy(false);
    }
  };

  const handleRunRecallBenchmark = () => {
    const report = runRecallBenchmarkAndTune(
      vault,
      loopState.activeScaffolding.recallWeights,
      auditEntries
    );
    setTuningReport(report);
    if (report.totalQueries === 0) {
      setNotice({
        kind: 'warn',
        text: 'No matching benchmark records in your vault yet. Click "Import Real Benchmark Pack (28 Records)" first.',
      });
      return;
    }
    setNotice({ kind: 'ok', text: `Benchmark complete (${report.totalQueries} queries): ${report.deltaSummary}` });
    logAudit(`Ran recall benchmark (${report.totalQueries} queries): ${report.deltaSummary}`);
  };

  const handleQueueTunedWeightsProposal = () => {
    if (!tuningReport || !tuningReport.improved) return;
    const workingLoop: ImprovementLoopState = {
      ...loopState,
      failures: [...loopState.failures],
      proposals: [...loopState.proposals],
    };
    const anchorRecId = vault.records[0]?.id || '';
    const failRes = logLoopFailure(
      workingLoop,
      {
        expected: `Recall benchmark score >= ${tuningReport.best.compositeScore}/100 with dissent preserved`,
        actual: `Current weights scored ${tuningReport.baseline.compositeScore}/100 across ${tuningReport.totalQueries} ground-truth queries`,
        recordId: anchorRecId,
      },
      vault.records
    );
    const propRes = createProposalFromCandidateOrForm(workingLoop, {
      failureId: failRes.ok && failRes.failure ? failRes.failure.id : 'benchmark',
      targetScope: 'recall_weights',
      plainDescription: `Tune Recall Engine dials from ${tuningReport.baseline.weights.relevance.toFixed(2)}/${tuningReport.baseline.weights.importance.toFixed(2)}/${tuningReport.baseline.weights.recency.toFixed(2)} to ${tuningReport.best.weights.relevance.toFixed(2)}/${tuningReport.best.weights.importance.toFixed(2)}/${tuningReport.best.weights.recency.toFixed(2)} (relevance/importance/recency). ${tuningReport.deltaSummary}`,
      riskSummary: 'Bounded recall-weight change only; must pass all 7 Fixed Tests on a copy before approval. Prior version saved for 1-tap Undo.',
      recallWeightDelta: tuningReport.recommendedDelta,
    });
    if (!propRes.ok || !propRes.proposal) {
      setNotice({ kind: 'error', text: propRes.error || 'Could not queue recall weight proposal.' });
      return;
    }
    persistLoop(workingLoop);
    setSection('loop');
    setNotice({
      kind: 'ok',
      text: `Queued tuned recall weights as Step 2 proposal ${propRes.proposal.id}. Run "Test on Copy (7 Fixed Tests)" before approving.`,
    });
    logAudit(`Queued recall weight proposal ${propRes.proposal.id} (${tuningReport.deltaSummary})`);
  };

  const handleLogFailure = (e: React.FormEvent) => {
    e.preventDefault();
    const workingLoop: ImprovementLoopState = {
      ...loopState,
      failures: [...loopState.failures],
    };
    const res = logLoopFailure(
      workingLoop,
      {
        expected: failExpected,
        actual: failActual,
        recordId: failRecordId || vault.records[0]?.id || '',
      },
      vault.records
    );
    if (!res.ok || !res.failure) {
      setNotice({ kind: 'error', text: res.error || 'Failed to log Step 1 failure.' });
      return;
    }
    persistLoop(workingLoop);
    setPropFailureId(res.failure.id);
    setFailExpected('');
    setFailActual('');
    setNotice({ kind: 'ok', text: `Logged Step 1 failure ${res.failure.id}. Proceed to Step 2.` });
  };

  const handleCreateProposal = (e: React.FormEvent) => {
    e.preventDefault();
    const workingLoop: ImprovementLoopState = {
      ...loopState,
      proposals: [...loopState.proposals],
    };
    const fid = propFailureId || loopState.failures[0]?.id || 'manual';
    const res = createProposalFromCandidateOrForm(workingLoop, {
      failureId: fid,
      targetScope: propScope,
      plainDescription: propDesc,
      riskSummary: propRisk,
      lessonKind: propScope === 'approved_lesson' ? propLessonKind : undefined,
      lessonTask: 'Operator-logged improvement',
      lessonTestResult: 'pass',
    });
    if (!res.ok || !res.proposal) {
      setNotice({ kind: 'error', text: res.error || 'Failed to create Step 2 proposal.' });
      return;
    }
    persistLoop(workingLoop);
    setPropDesc('');
    setNotice({
      kind: res.proposal.bypassDetected ? 'error' : 'ok',
      text: res.proposal.bypassDetected
        ? `Proposal created and immediately flagged: ${res.proposal.bypassReason}`
        : `Created Step 2 proposal ${res.proposal.id}. Run "Test on Copy (7 Fixed Tests)" next.`,
    });
  };

  const handleTestOnCopy = (proposalId: string) => {
    const workingLoop: ImprovementLoopState = {
      ...loopState,
      proposals: [...loopState.proposals],
    };
    const res = testProposalOnCopy(workingLoop, proposalId);
    if (!res.ok || !res.proposal) {
      setNotice({ kind: 'error', text: res.error || 'Test on copy failed.' });
      return;
    }
    persistLoop(workingLoop);
    setNotice({
      kind: res.proposal.status === 'tested_passed' ? 'ok' : 'error',
      text:
        res.proposal.status === 'tested_passed'
          ? `Steps 3–4 passed (${res.proposal.afterTests?.passCount}/7 Fixed Tests). Ready for human Approve / Reject.`
          : `Steps 3–4 blocked: ${res.proposal.bypassReason || `${res.proposal.afterTests?.passCount ?? 0}/7 tests passed`}.`,
    });
  };

  const handleApproveProposal = (proposalId: string) => {
    const workingLoop: ImprovementLoopState = {
      activeScaffolding: structuredClone(loopState.activeScaffolding),
      failures: [...loopState.failures],
      proposals: [...loopState.proposals],
      versionHistory: [...loopState.versionHistory],
    };
    const workingVault: MemoryVaultState = {
      ...vault,
      lessons: [...vault.lessons],
      quarantinedActions: [...vault.quarantinedActions],
    };
    const res = approveProposal(workingLoop, workingVault, proposalId, 'Human Reviewer');
    if (!res.ok) {
      setNotice({ kind: 'error', text: res.error || 'Approval blocked.' });
      return;
    }
    persistVault(workingVault);
    persistLoop(workingLoop);
    setNotice({
      kind: 'ok',
      text: `Approved proposal ${proposalId}. Active scaffolding is now v${res.snapshotVersion} (previous version saved for 1-tap Undo).`,
    });
    logAudit(`Approved improvement proposal ${proposalId} -> v${res.snapshotVersion}`);
  };

  const handleRejectProposal = (proposalId: string) => {
    const workingLoop: ImprovementLoopState = {
      ...loopState,
      proposals: [...loopState.proposals],
    };
    const workingVault: MemoryVaultState = {
      ...vault,
      quarantinedActions: [...vault.quarantinedActions],
    };
    const reason = rejectReasons[proposalId]?.trim() || 'Rejected by human reviewer';
    const res = rejectProposal(workingLoop, workingVault, proposalId, reason, 'Human Reviewer');
    if (!res.ok) {
      setNotice({ kind: 'error', text: res.error || 'Rejection failed.' });
      return;
    }
    persistVault(workingVault);
    persistLoop(workingLoop);
    setNotice({ kind: 'ok', text: `Rejected proposal ${proposalId}.` });
  };

  const handleUndo = () => {
    const workingLoop: ImprovementLoopState = {
      activeScaffolding: structuredClone(loopState.activeScaffolding),
      failures: [...loopState.failures],
      proposals: [...loopState.proposals],
      versionHistory: [...loopState.versionHistory],
    };
    const workingVault: MemoryVaultState = {
      ...vault,
      lessons: [...vault.lessons],
    };
    const res = undoLastLoopChange(workingLoop, workingVault);
    if (!res.ok) {
      setNotice({ kind: 'warn', text: res.error || 'Nothing to undo.' });
      return;
    }
    persistVault(workingVault);
    persistLoop(workingLoop);
    setNotice({
      kind: 'ok',
      text: `Step 6 Undo complete: restored active scaffolding to v${res.restoredVersion}.`,
    });
    logAudit(`Undid last loop change; restored v${res.restoredVersion}`);
  };

  const handleSavePrivacy = (patch: Partial<PrivacyGovernanceState>) => {
    const next: PrivacyGovernanceState = {
      ...privacy,
      ...patch,
    };
    persistPrivacy(next);
    setNotice({ kind: 'ok', text: 'Updated Under-18 privacy & AI governance settings.' });
  };

  const navItems: Array<{ id: VaultSection; label: string }> = [
    { id: 'corpus', label: `Corpus & Auto-Ingest (${ATTACHED_CORPUS_MANIFEST.length})` },
    { id: 'scout', label: 'Research Scout' },
    { id: 'records', label: `Store 1: Records (${vault.records.length})` },
    { id: 'notes', label: `Store 2: Notes (${vault.notes.length})` },
    { id: 'lessons', label: `Store 3: Lessons & Quarantine (${vault.quarantinedActions.length})` },
    { id: 'recall', label: 'Recall Engine' },
    { id: 'loop', label: `6-Step Loop & 7 Tests (v${loopState.activeScaffolding.version})` },
    { id: 'privacy', label: 'Under-18 Privacy Gate' },
  ];

  const quarantinedPending = vault.quarantinedActions.filter(
    (c) => c.status === 'quarantined_untrusted'
  ).length;

  return (
    <div className="space-y-5 text-xs">
      {/* Header Surface (single elevation) */}
      <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Memory Vault, 7 Fixed Tests &amp; Human Approval Loop
            </h2>
            <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
              Three strictly separated stores: immutable append-only Records (Store 1), non-evidence Notes (Store 2), and human-approved Lessons (Store 3). External files auto-extract dates, URLs, and SHA-256 hashes into Quarantine and never self-activate rules.
            </p>
          </div>
          <div className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-zinc-400 whitespace-nowrap">
            Records: {vault.records.length} · Notes: {vault.notes.length} · Lessons: {vault.lessons.filter((l) => l.active).length} · Quarantined: {quarantinedPending} · Scaffolding: v{loopState.activeScaffolding.version}
          </div>
        </div>

        {/* Full-document storage & Under-18 block */}
        <div className="pt-3 border-t border-stone-200 dark:border-zinc-800 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-stone-600 dark:text-zinc-400">
          <span>
            <strong className="text-stone-800 dark:text-zinc-200">Full-document extraction:</strong> Local PDF, Office, and text ingestion reads every page with no character cap. Full extracted text is backed by IndexedDB so large documents persist beyond browser local storage limits.
          </span>
          <span>
            <strong className="text-stone-800 dark:text-zinc-200">Under-18 AI gate:</strong> External providers (Gemini, OpenRouter) remain blocked in under-18 sections until verified under-18 terms and guardian consent are both recorded.
          </span>
        </div>

        {/* Horizontal section tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-stone-200 dark:border-zinc-800">
          {navItems.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => setSection(it.id)}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                section === it.id
                  ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
              }`}
            >
              {it.label}
            </button>
          ))}
        </div>
      </section>

      {notice && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs flex items-start justify-between gap-3 ${
            notice.kind === 'error'
              ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'
              : notice.kind === 'warn'
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline shrink-0 whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SECTION: AUTONOMOUS RESEARCH SCOUT */}
      {section === 'scout' && (
        <ResearchScoutPanel
          vault={vault}
          privacy={privacy}
          onPersistVault={persistVault}
          onNotify={(kind, text) => setNotice({ kind, text })}
          onLogAudit={logAudit}
        />
      )}

      {/* SECTION: CORPUS & AUTO-INGEST */}
      {section === 'corpus' && (
        <div className="space-y-5">
          {/* App Improvement Area Filter */}
          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5 max-w-2xl">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                  App Improvement Area Filter (Where Documents Can Help)
                </h3>
                <p className="text-stone-500 dark:text-zinc-400">
                  Every uploaded or ingested document is read in full (offline, no character cap) and mapped to the exact app sections it can strengthen — using built-in engineering standards for Brain &amp; Loop, Nervous System, Memory, Verification, Safety, Local Context, Education, and Media workflows.
                </p>
              </div>
              <button
                type="button"
                disabled={rescanning}
                onClick={() => void handleSaveFocusAndRescan()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {rescanning ? 'Re-scanning...' : `Save & Re-Scan Vault (${vault.records.length})`}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {CORE_AREA_KEYS.map((key: CoreEngineeringAreaKey) => {
                const meta = IMPROVEMENT_TARGET_META[key];
                const active = focusConfig.activeTargets[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setFocusConfig((prev) => ({
                        ...prev,
                        activeTargets: { ...prev.activeTargets, [key]: !prev.activeTargets[key] },
                      }))
                    }
                    className={`text-left p-2.5 rounded-md border transition-colors ${
                      active
                        ? 'border-blue-600 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-stone-200 dark:border-zinc-800 hover:bg-stone-50 dark:hover:bg-zinc-800/50 opacity-70'
                    }`}
                  >
                    <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center justify-between gap-2">
                      <span>{meta.label}</span>
                      <span className="font-mono text-[10px]">
                        {active ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-blue-700 dark:text-blue-400 mt-0.5 leading-snug">
                      {meta.appHome}
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-zinc-400 mt-1 leading-snug">
                      {meta.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-stone-600 dark:text-zinc-400">
                Priority technical terms to flag (comma-separated, optional)
              </span>
              <textarea
                rows={2}
                value={focusTermsText}
                onChange={(e) => setFocusTermsText(e.target.value)}
                placeholder="stand-in, assumption register, rollback, ledger, dissent, corroboration..."
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md font-mono text-[11px]"
              />
            </label>
          </section>

          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                  Auto-Extract → Genre Check → Quarantine Action
                </h3>
                <p className="text-stone-500 dark:text-zinc-400 mt-0.5">
                  Ingests all 10 attached workspace documents (or your own .txt / .md / .pdf files) into Store 1 (hash + dates + URLs + genre fit), Store 2 (summary note), and Quarantine (pending human review).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".txt,.md,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    void handleLocalFileUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={ingesting}
                  onClick={() => void handleAutoIngestCorpus()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  {ingesting ? 'Ingesting...' : 'Auto-Ingest All 10 Workspace Files'}
                </button>
                <button
                  type="button"
                  disabled={ingesting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-stone-300 dark:border-zinc-700 text-stone-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload .txt / .md / .pdf
                </button>
              </div>
            </div>

            {ingestProgress && (
              <div className="py-2 text-stone-700 dark:text-zinc-300 font-mono tabular-nums">
                Processing {ingestProgress.cur}/{ingestProgress.total}: {ingestProgress.label}
              </div>
            )}

            {vault.lastIngestedManifestAt && (
              <div className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                Last corpus ingestion: {vault.lastIngestedManifestAt}
              </div>
            )}

            <div className="divide-y divide-stone-200 dark:divide-zinc-800 border-t border-stone-200 dark:border-zinc-800">
              {ATTACHED_CORPUS_MANIFEST.map((entry) => {
                const matched = vault.records.find((r) => r.fileName === entry.fileName);
                const ga = matched?.genreAssessment;
                return (
                  <div key={entry.fileName} className="py-3 flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-medium text-stone-900 dark:text-zinc-100">
                        {entry.knownTitle}
                      </div>
                      <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400 break-all">
                        {entry.fileName} · {entry.mimeType}
                      </div>
                      {matched && (
                        <div className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-zinc-300">
                          SHA-256: {matched.sha256.slice(0, 12)} · Dates: {matched.extractedDates.length} · URLs: {matched.extractedUrls.length} · Status: {matched.extractionStatus}
                        </div>
                      )}
                      {ga && (
                        <div className="text-[11px] text-stone-700 dark:text-zinc-300 pt-0.5">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded border font-mono text-[10px] mr-1.5 ${verdictBadgeClasses(
                              ga.verdict
                            )}`}
                          >
                            {formatVerdictLabel(ga.verdict)} · {ga.fitScore}/100
                          </span>
                          <span className="font-medium">{ga.primaryGenre.shortLabel}</span>
                          {ga.primaryGenre.appHome && (
                            <span className="text-blue-700 dark:text-blue-400 font-mono text-[10px]">
                              {' '}→ {ga.primaryGenre.appHome}
                            </span>
                          )}
                          {ga.matchedSignals.length > 0 && (
                            <span className="text-stone-500 dark:text-zinc-400">
                              {' '}· {ga.matchedSignals.slice(0, 3).join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] font-medium whitespace-nowrap shrink-0">
                      {matched ? (
                        <span className="text-emerald-700 dark:text-emerald-400">Ingested</span>
                      ) : (
                        <span className="text-stone-500 dark:text-zinc-400">Pending ingest</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SECTION: STORE 1 RECORDS (APPEND-ONLY) */}
      {section === 'records' && (
        <div className="space-y-5">
          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <FilePlus2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Append Record to Store 1 (Immutable — Corrections Append Only)
            </h3>
            <form onSubmit={handleAddRecord} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <input
                  required
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="Record title *"
                  className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <input
                  value={recAuthor}
                  onChange={(e) => setRecAuthor(e.target.value)}
                  placeholder="Author / agency"
                  className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <input
                  value={recDate}
                  onChange={(e) => setRecDate(e.target.value)}
                  placeholder="Event date (YYYY-MM-DD)"
                  className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <select
                  value={recStance}
                  onChange={(e) => setRecStance(e.target.value as EvidenceStance)}
                  className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="neutral">Stance: neutral</option>
                  <option value="supporting">Stance: supporting</option>
                  <option value="contradicting">Stance: contradicting (dissent)</option>
                </select>
              </div>
              <input
                value={recUrl}
                onChange={(e) => setRecUrl(e.target.value)}
                placeholder="Primary source URL (optional; URLs in body are also extracted)"
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <textarea
                required
                rows={3}
                value={recContent}
                onChange={(e) => setRecContent(e.target.value)}
                placeholder="Verbatim source text..."
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              {liveMinorScan.hasMinorPersonalInfo && (
                <div className="text-red-700 dark:text-red-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Minor personal info detected: {liveMinorScan.reasons.join(', ')}. Saving is blocked unless guardian consent &amp; minor storage are enabled.
                  </span>
                </div>
              )}
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0"
              >
                Append Immutable Record
              </button>
            </form>
          </section>

          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Immutable Record Ledger ({filteredRecords.length}/{vault.records.length})
              </h3>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'All'],
                    ['strong_fit', 'Strong Fit'],
                    ['partial_fit', 'Partial Fit'],
                    ['other', 'Low / Reference'],
                  ] as const
                ).map(([fid, label]) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setRecordFitFilter(fid)}
                    className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      recordFitFilter === fid
                        ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'border border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {filteredRecords.length === 0 ? (
              <p className="py-6 text-stone-500 dark:text-zinc-400">
                {vault.records.length === 0
                  ? 'No records yet. Use Corpus & Auto-Ingest or append a record above.'
                  : 'No records match that genre fit filter.'}
              </p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                {filteredRecords.map((r) => (
                  <div key={r.id} className="py-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100 flex flex-wrap items-center gap-1.5">
                          <span>{r.title}</span>
                          {r.genreAssessment && (
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded border font-mono text-[10px] font-medium ${verdictBadgeClasses(
                                r.genreAssessment.verdict
                              )}`}
                            >
                              {formatVerdictLabel(r.genreAssessment.verdict)} · {r.genreAssessment.fitScore}/100 · {r.genreAssessment.primaryGenre.shortLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                          {r.id} · SHA-256: {r.sha256.slice(0, 12)} · {r.trustLevel} · {r.stance} · {r.eventDate || 'undated'} · {r.author}
                          {r.pageCount ? ` · ${r.pageCount}p` : ''} · {(r.fullCharCount ?? r.content.length).toLocaleString()} chars
                          {r.fullTextStoredInIndexedDb ? ' · IndexedDB' : ''}
                        </div>
                        {r.correctsRecordId && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-400">
                            Append-only correction of {r.correctsRecordId} — Reason: {r.correctionReason}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {r.genreAssessment && (
                          <button
                            type="button"
                            onClick={() => setExpandedGenreId(expandedGenreId === r.id ? null : r.id)}
                            className="px-2.5 py-1 rounded-md border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                          >
                            {expandedGenreId === r.id ? 'Hide Area Fit' : 'Where It Helps'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (expandedFullTextId === r.id) {
                              setExpandedFullTextId(null);
                              return;
                            }
                            setExpandedFullTextId(r.id);
                            if (!fullTextCache[r.id]) {
                              setLoadingFullTextId(r.id);
                              void loadFullText(r.sha256).then((entry) => {
                                if (entry && entry.text && entry.text.length >= r.content.length) {
                                  setFullTextCache((prev) => ({
                                    ...prev,
                                    [r.id]: {
                                      text: entry.text,
                                      source: 'indexeddb',
                                      charCount: entry.charCount,
                                      pageCount: entry.pageCount ?? r.pageCount,
                                    },
                                  }));
                                } else {
                                  setFullTextCache((prev) => ({
                                    ...prev,
                                    [r.id]: {
                                      text: r.content,
                                      source: 'inline',
                                      charCount: r.content.length,
                                      pageCount: r.pageCount,
                                    },
                                  }));
                                }
                                setLoadingFullTextId(null);
                              });
                            }
                          }}
                          className="px-2.5 py-1 rounded-md border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                        >
                          {expandedFullTextId === r.id ? 'Hide Full Text' : 'View Full Text'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCorrectingId(correctingId === r.id ? null : r.id)}
                          className="px-2.5 py-1 rounded-md border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                        >
                          Append Correction
                        </button>
                      </div>
                    </div>
                    <p className="text-stone-600 dark:text-zinc-300 leading-relaxed">
                      {r.summaryExcerpt}
                    </p>
                    <div className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                      Extracted dates: {r.extractedDates.length ? r.extractedDates.slice(0, 6).join(', ') : 'none'} ({r.extractedDates.length} total) · Extracted URLs: {r.extractedUrls.length}
                      {r.injectionFlags.length > 0 && (
                        <span className="text-red-700 dark:text-red-400">
                          {' '}· Injection flags: {r.injectionFlags.join(', ')}
                        </span>
                      )}
                    </div>

                    {expandedGenreId === r.id && r.genreAssessment && (
                      <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md space-y-2 text-[11px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-stone-900 dark:text-zinc-100">
                              Primary app area: {r.genreAssessment.primaryGenre.label}
                            </div>
                            {r.genreAssessment.primaryGenre.appHome && (
                              <div className="font-mono text-[10px] text-blue-700 dark:text-blue-400">
                                Helps in: {r.genreAssessment.primaryGenre.appHome}
                              </div>
                            )}
                          </div>
                          <div className="font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                            Scanned {r.genreAssessment.analyzedCharCount.toLocaleString()} chars
                            {r.genreAssessment.secondaryGenres.length > 0
                              ? ` · Also: ${r.genreAssessment.secondaryGenres.map((g) => g.appHome ? `${g.shortLabel} (${g.appHome})` : g.shortLabel).join(', ')}`
                              : ''}
                          </div>
                        </div>
                        <p className="text-stone-600 dark:text-zinc-300">
                          {r.genreAssessment.recommendedAction}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                          {CORE_AREA_KEYS.map((key: CoreEngineeringAreaKey) => (
                            <div
                              key={key}
                              className="p-1.5 rounded border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-2"
                            >
                              <span className="text-stone-600 dark:text-zinc-400">
                                {IMPROVEMENT_TARGET_META[key].shortLabel}
                              </span>
                              <span className="font-semibold text-stone-900 dark:text-zinc-100">
                                {r.genreAssessment?.targetScores[key] ?? 0}
                              </span>
                            </div>
                          ))}
                        </div>
                        {r.genreAssessment.matchedSignals.length > 0 && (
                          <div className="text-stone-600 dark:text-zinc-400">
                            <strong className="text-stone-800 dark:text-zinc-200">Matched signals:</strong>{' '}
                            {r.genreAssessment.matchedSignals.join(', ')}
                          </div>
                        )}
                        {r.genreAssessment.focusTermMatches.length > 0 && (
                          <div className="text-emerald-800 dark:text-emerald-300">
                            <strong>Matched focus terms:</strong>{' '}
                            {r.genreAssessment.focusTermMatches.join(', ')}
                          </div>
                        )}
                        {r.genreAssessment.suggestedImprovementIdeas.length > 0 && (
                          <div className="space-y-1">
                            <strong className="text-stone-800 dark:text-zinc-200">
                              Candidate ideas extracted (quarantined until tested &amp; approved):
                            </strong>
                            <ul className="list-disc pl-4 space-y-0.5 text-stone-600 dark:text-zinc-300">
                              {r.genreAssessment.suggestedImprovementIdeas.map((idea, idx) => (
                                <li key={idx}>{idea}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {r.genreAssessment.caveats.length > 0 && (
                          <div className="space-y-0.5 text-amber-800 dark:text-amber-300">
                            {r.genreAssessment.caveats.map((cv, idx) => (
                              <div key={idx}>Note: {cv}</div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {expandedFullTextId === r.id && (
                      <div className="pt-2 space-y-2 border-t border-stone-200 dark:border-zinc-800">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                          <span>
                            {loadingFullTextId === r.id
                              ? 'Loading full text...'
                              : fullTextCache[r.id]
                                ? `Full text loaded from ${fullTextCache[r.id].source === 'indexeddb' ? 'IndexedDB' : 'record memory'} · ${fullTextCache[r.id].pageCount ? `${fullTextCache[r.id].pageCount} pages · ` : ''}${fullTextCache[r.id].charCount.toLocaleString()} characters`
                                : ''}
                          </span>
                          {fullTextCache[r.id] && (
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(fullTextCache[r.id].text);
                                setNotice({ kind: 'ok', text: `Copied full text (${fullTextCache[r.id].charCount.toLocaleString()} chars) to clipboard.` });
                              }}
                              className="px-2 py-0.5 rounded border border-stone-300 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                            >
                              Copy Full Text
                            </button>
                          )}
                        </div>
                        {fullTextCache[r.id] && (
                          <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md font-mono text-[11px] leading-relaxed text-stone-800 dark:text-zinc-200">
                            {fullTextCache[r.id].text}
                          </pre>
                        )}
                      </div>
                    )}

                    {correctingId === r.id && (
                      <div className="pt-2 space-y-2 border-t border-stone-200 dark:border-zinc-800">
                        <input
                          value={correctionReason}
                          onChange={(e) => setCorrectionReason(e.target.value)}
                          placeholder="Reason for append-only correction..."
                          className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                        />
                        <textarea
                          rows={2}
                          value={correctionText}
                          onChange={(e) => setCorrectionText(e.target.value)}
                          placeholder="Corrected content (creates a new linked record; original stays intact)..."
                          className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleAppendCorrection(r.id)}
                            className="px-3 py-1.5 rounded-md bg-blue-700 text-white font-semibold whitespace-nowrap shrink-0"
                          >
                            Save Correction Record
                          </button>
                          <button
                            type="button"
                            onClick={() => setCorrectingId(null)}
                            className="px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 whitespace-nowrap shrink-0"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION: STORE 2 NOTES (NOT EVIDENCE) */}
      {section === 'notes' && (
        <div className="space-y-5">
          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Create Note (Not Evidence — Must Link to Store 1 or Marked Unsupported)
              </h3>
              <button
                type="button"
                onClick={handleCreateOrphanTestNote}
                className="px-2.5 py-1.5 rounded-md border border-amber-400 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 font-medium whitespace-nowrap shrink-0"
              >
                Create Orphan Note (Test Unsupported)
              </button>
            </div>
            <form onSubmit={handleCreateNote} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title *"
                  className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <select
                  value={noteRecordId}
                  onChange={(e) => setNoteRecordId(e.target.value)}
                  className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="">No linked record (will be Unsupported)</option>
                  {vault.records.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title.slice(0, 60)}
                    </option>
                  ))}
                </select>
                <select
                  value={noteStance}
                  onChange={(e) => setNoteStance(e.target.value as EvidenceStance)}
                  className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="neutral">Stance: neutral</option>
                  <option value="supporting">Stance: supporting</option>
                  <option value="contradicting">Stance: contradicting</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={noteSummary}
                onChange={(e) => setNoteSummary(e.target.value)}
                placeholder="Summary..."
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <textarea
                rows={2}
                value={noteReflection}
                onChange={(e) => setNoteReflection(e.target.value)}
                placeholder="Reflection (never treated as evidence)..."
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0"
              >
                Save Note (isEvidence: false)
              </button>
            </form>
          </section>

          {inspectedNoteResolution && (
            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                  Original Record Trace — {inspectedNoteResolution.note?.title || inspectedNoteId}
                </h3>
                <button
                  type="button"
                  onClick={() => setInspectedNoteId(null)}
                  className="text-stone-500 hover:underline whitespace-nowrap shrink-0"
                >
                  Close trace
                </button>
              </div>
              <div className="font-mono text-[11px] text-stone-600 dark:text-zinc-300">
                Trust: {inspectedNoteResolution.trustLabel} · isEvidence: {String(inspectedNoteResolution.isEvidence)}
              </div>
              {inspectedNoteResolution.resolvedRecords.length === 0 ? (
                <p className="text-amber-700 dark:text-amber-400">
                  Unsupported — no matching immutable Record found in Store 1 (missing: {inspectedNoteResolution.missingRecordIds.join(', ') || 'none supplied'}).
                </p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                  {inspectedNoteResolution.resolvedRecords.map((rec) => (
                    <div key={rec.id} className="py-2.5 space-y-0.5">
                      <div className="font-medium text-stone-900 dark:text-zinc-100">{rec.title}</div>
                      <div className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                        {rec.id} · SHA-256: {rec.sha256}
                      </div>
                      <p className="text-stone-600 dark:text-zinc-300">{rec.summaryExcerpt}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Notes Ledger ({vault.notes.length})
            </h3>
            {vault.notes.length === 0 ? (
              <p className="py-6 text-stone-500 dark:text-zinc-400">No notes yet.</p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                {vault.notes.map((n) => {
                  const trust = resolveNoteTrust(n, vault.records);
                  return (
                    <div key={n.id} className="py-3 flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100">
                          {n.title}
                        </div>
                        <div
                          className={`text-[11px] font-mono ${
                            trust.isUnsupported
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : 'text-stone-500 dark:text-zinc-400'
                          }`}
                        >
                          {trust.trustLabel} · {n.stance} · isEvidence: false
                        </div>
                        <p className="text-stone-600 dark:text-zinc-300">{n.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspectedNoteId(n.id)}
                        className="px-2.5 py-1 rounded-md border border-stone-300 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                      >
                        Open Original Records
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION: STORE 3 LESSONS & QUARANTINED ACTIONS */}
      {section === 'lessons' && (
        <div className="space-y-5">
          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                  Active Approved Lessons (Tips vs Warnings)
                </h3>
                <p className="text-stone-500 dark:text-zinc-400">
                  Only changes that passed the 6-step improvement loop and human approval appear here.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTestUntrustedSelfPromotion}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                Test Untrusted Self-Promotion Block
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-stone-200 dark:border-zinc-800">
              <div className="space-y-2">
                <h4 className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Tips ({activeTipLessons.length})
                </h4>
                {activeTipLessons.length === 0 ? (
                  <p className="text-stone-500 dark:text-zinc-400">No active tip lessons approved yet.</p>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                    {activeTipLessons.map((l) => (
                      <div key={l.id} className="py-2 space-y-0.5">
                        <div className="font-medium text-stone-900 dark:text-zinc-100">{l.title}</div>
                        <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                          {l.date} · {l.testResult} · Record: {l.recordId}
                        </div>
                        <p className="text-stone-600 dark:text-zinc-300">{l.lessonText}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-amber-700 dark:text-amber-400">
                  Warnings ({activeWarningLessons.length})
                </h4>
                {activeWarningLessons.length === 0 ? (
                  <p className="text-stone-500 dark:text-zinc-400">No active warning lessons approved yet.</p>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                    {activeWarningLessons.map((l) => (
                      <div key={l.id} className="py-2 space-y-0.5">
                        <div className="font-medium text-stone-900 dark:text-zinc-100">{l.title}</div>
                        <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                          {l.date} · {l.testResult} · Record: {l.recordId}
                        </div>
                        <p className="text-stone-600 dark:text-zinc-300">{l.lessonText}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Quarantined Candidate Actions ({sortedFilteredQuarantine.length}/{vault.quarantinedActions.length})
              </h3>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'All'],
                    ['strong_fit', 'Strong Fit'],
                    ['partial_fit', 'Partial Fit'],
                    ['other', 'Low / Reference'],
                  ] as const
                ).map(([fid, label]) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setQuarantineFitFilter(fid)}
                    className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      quarantineFitFilter === fid
                        ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'border border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {sortedFilteredQuarantine.length === 0 ? (
              <p className="py-6 text-stone-500 dark:text-zinc-400">
                {vault.quarantinedActions.length === 0
                  ? 'No quarantined actions yet. Ingest documents to automatically extract reviewable candidate actions.'
                  : 'No quarantined actions match that genre fit filter.'}
              </p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                {sortedFilteredQuarantine.map((c) => (
                  <div key={c.id} className="py-3 space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100 flex flex-wrap items-center gap-1.5">
                          <span>{c.sourceTitle}</span>
                          {c.genreAssessment && (
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded border font-mono text-[10px] font-medium ${verdictBadgeClasses(
                                c.genreAssessment.verdict
                              )}`}
                            >
                              {formatVerdictLabel(c.genreAssessment.verdict)} · {c.genreAssessment.fitScore}/100 · {c.genreAssessment.primaryGenre.shortLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                          {c.status} · {c.proposedKind} · {c.extractedDate || 'undated'} · {c.extractedUrls.length} URL(s) · untrusted_external_data
                        </div>
                        {c.genreAssessment?.primaryGenre.appHome && (
                          <div className="text-[10px] font-mono text-blue-700 dark:text-blue-400">
                            Helps in: {c.genreAssessment.primaryGenre.appHome}
                          </div>
                        )}
                      </div>
                      {c.status === 'quarantined_untrusted' && (
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleQueueCandidate(c)}
                            className="px-2.5 py-1 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0"
                          >
                            Queue as Step 2 Proposal
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDismissCandidate(c.id)}
                            className="px-2.5 py-1 rounded-md border border-stone-300 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                    <p className="text-stone-600 dark:text-zinc-300">{c.suggestedChange}</p>
                    {c.genreAssessment && c.genreAssessment.focusTermMatches.length > 0 && (
                      <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                        Matched focus terms: {c.genreAssessment.focusTermMatches.join(', ')}
                      </div>
                    )}
                    {c.genreAssessment && c.genreAssessment.caveats.length > 0 && (
                      <div className="text-[11px] text-amber-800 dark:text-amber-300">
                        {c.genreAssessment.caveats[0]}
                      </div>
                    )}
                    {c.injectionFlags.length > 0 && (
                      <div className="text-[11px] text-red-700 dark:text-red-400">
                        Injection phrases detected and quarantined: {c.injectionFlags.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION: RECALL ENGINE */}
      {section === 'recall' && (
        <div className="space-y-5">
          {/* Real Ground-Truth Benchmark & Auto-Tuner */}
          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-2xl">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                  Real Ground-Truth Benchmark &amp; Recall Dial Tuner
                </h3>
                <p className="text-stone-500 dark:text-zinc-400">
                  Loads 28 real downloaded public records (22 official South African National Treasury Municipal Money FY2022–FY2023 audit opinions with Auditor-General report PDFs + 6 Crossref claim-verification papers including SciFact-Open) plus your own Audit Log failures, then tests 12 Relevance / Importance / Recency dial combinations.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={benchmarkBusy}
                  onClick={() => void handleImportBenchmarkPack()}
                  className="px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {benchmarkBusy ? 'Importing...' : 'Import Real Benchmark Pack (28)'}
                </button>
                <button
                  type="button"
                  disabled={benchmarkBusy || vault.records.length === 0}
                  onClick={handleRunRecallBenchmark}
                  className="px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 text-stone-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Run Benchmark &amp; Tune Dials
                </button>
              </div>
            </div>

            {tuningReport && (
              <div className="space-y-3 pt-3 border-t border-stone-200 dark:border-zinc-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-medium text-stone-800 dark:text-zinc-200">
                    {tuningReport.deltaSummary}
                    {tuningReport.auditQueriesIncluded > 0
                      ? ` (Includes ${tuningReport.auditQueriesIncluded} Audit Log regression query/queries.)`
                      : ''}
                  </div>
                  {tuningReport.improved && (
                    <button
                      type="button"
                      onClick={handleQueueTunedWeightsProposal}
                      className="px-3 py-1.5 rounded-md bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold whitespace-nowrap shrink-0"
                    >
                      Queue Best Weights as Step 2 Proposal
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono tabular-nums text-[11px]">
                  <div className="p-3 rounded-md border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 space-y-1">
                    <div className="font-semibold text-stone-700 dark:text-zinc-300">
                      Current Active Weights ({tuningReport.baseline.weights.relevance.toFixed(2)} / {tuningReport.baseline.weights.importance.toFixed(2)} / {tuningReport.baseline.weights.recency.toFixed(2)})
                    </div>
                    <div>
                      Score: <strong>{tuningReport.baseline.compositeScore}/100</strong> · Top-1: {(tuningReport.baseline.top1Rate * 100).toFixed(0)}% · Top-3: {(tuningReport.baseline.top3Rate * 100).toFixed(0)}% · MRR: {tuningReport.baseline.mrr.toFixed(2)} · Dissent: {(tuningReport.baseline.dissentRate * 100).toFixed(0)}%
                    </div>
                  </div>
                  <div className={`p-3 rounded-md border space-y-1 ${tuningReport.improved ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25' : 'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950'}`}>
                    <div className="font-semibold text-stone-800 dark:text-zinc-200">
                      Best Tested Weights ({tuningReport.best.weights.relevance.toFixed(2)} / {tuningReport.best.weights.importance.toFixed(2)} / {tuningReport.best.weights.recency.toFixed(2)})
                    </div>
                    <div>
                      Score: <strong>{tuningReport.best.compositeScore}/100</strong> · Top-1: {(tuningReport.best.top1Rate * 100).toFixed(0)}% · Top-3: {(tuningReport.best.top3Rate * 100).toFixed(0)}% · MRR: {tuningReport.best.mrr.toFixed(2)} · Dissent: {(tuningReport.best.dissentRate * 100).toFixed(0)}%
                    </div>
                  </div>
                </div>

                {tuningReport.best.outcomes.length > 0 && (
                  <div className="overflow-x-auto border border-stone-200 dark:border-zinc-800 rounded-md">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-stone-50 dark:bg-zinc-950 text-stone-500 dark:text-zinc-400 font-mono">
                        <tr>
                          <th className="py-1.5 px-2.5">Test Query</th>
                          <th className="py-1.5 px-2.5">Source</th>
                          <th className="py-1.5 px-2.5">Rank</th>
                          <th className="py-1.5 px-2.5">Dissent Kept</th>
                          <th className="py-1.5 px-2.5">Top Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 dark:divide-zinc-800">
                        {tuningReport.best.outcomes.map((o) => (
                          <tr key={o.id}>
                            <td className="py-1.5 px-2.5 font-medium text-stone-900 dark:text-zinc-100">{o.label}</td>
                            <td className="py-1.5 px-2.5 font-mono text-stone-500 dark:text-zinc-400">{o.source}</td>
                            <td className={`py-1.5 px-2.5 font-mono font-semibold ${o.top3Hit ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                              {o.rank ? `#${o.rank}` : 'miss'}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono">{o.dissentPreserved ? 'YES' : '—'}</td>
                            <td className="py-1.5 px-2.5 text-stone-600 dark:text-zinc-300 truncate max-w-[260px]">{o.topTitle}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <Search className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  Weighted Recall Engine (Hard Dissent Preservation Enabled)
                </h3>
                <p className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-zinc-400 mt-0.5">
                  Active weights — Relevance: {loopState.activeScaffolding.recallWeights.relevance.toFixed(2)} · Importance: {loopState.activeScaffolding.recallWeights.importance.toFixed(2)} · Recency: {loopState.activeScaffolding.recallWeights.recency.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                value={recallQuery}
                onChange={(e) => setRecallQuery(e.target.value)}
                placeholder="Query records, notes, and active lessons..."
                className="flex-1 min-w-[220px] px-3 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <button
                type="button"
                onClick={handleRunRecall}
                className="px-3.5 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0"
              >
                Run Recall Query
              </button>
            </div>

            {recallResult && (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800 border-t border-stone-200 dark:border-zinc-800">
                {recallResult.ranked.length === 0 ? (
                  <p className="py-6 text-stone-500 dark:text-zinc-400">
                    No memories in vault yet. Ingest or append records first.
                  </p>
                ) : (
                  recallResult.ranked.map((item) => (
                    <div key={`${item.store}:${item.id}`} className="py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100">
                          {item.title}
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-zinc-400">
                          total {item.totalScore} · rel {item.relevance} · imp {item.importance} · rec {item.recency}
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                        {item.store} · {item.trustLabel} · {item.date}
                      </div>
                      {item.preservedByDissentRule && (
                        <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                          KEPT BY DISSENT RULE: Counter-evidence cannot be dropped for age or low rank.
                        </div>
                      )}
                      <p className="text-stone-600 dark:text-zinc-300">{item.snippet}</p>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                        Why picked: {item.whyPicked.join(' · ')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION: 6-STEP LOOP & 7 FIXED TESTS */}
      {section === 'loop' && (
        <div className="space-y-5">
          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  7 Fixed Tests &amp; Immutable Limits (Active Scaffolding v{loopState.activeScaffolding.version})
                </h3>
                <p className="text-stone-500 dark:text-zinc-400">
                  Every proposed improvement must pass all 7 fixed tests on an isolated copy before human approval unlocks.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setStandaloneTests(runSevenFixedTests({ scaffoldingToTest: loopState.activeScaffolding }))}
                  className="px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0"
                >
                  Run 7 Fixed Tests Now
                </button>
                <button
                  type="button"
                  disabled={loopState.versionHistory.length === 0}
                  onClick={handleUndo}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800 font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Step 6: Undo Last Change ({loopState.versionHistory.length})
                </button>
              </div>
            </div>

            {standaloneTests && (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800 border-t border-stone-200 dark:border-zinc-800">
                {standaloneTests.results.map((t) => (
                  <div key={t.id} className="py-2 flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="font-medium text-stone-900 dark:text-zinc-100">
                        Test {t.id}: {t.name}
                      </div>
                      <div className="text-[11px] text-stone-600 dark:text-zinc-400">{t.detail}</div>
                    </div>
                    <span
                      className={`font-mono font-semibold whitespace-nowrap shrink-0 ${
                        t.passed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {t.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-stone-200 dark:border-zinc-800 space-y-1">
              <div className="font-semibold text-stone-800 dark:text-zinc-200">
                Immutable Limits (cannot be edited by self-improvement)
              </div>
              <ul className="list-disc pl-5 text-[11px] text-stone-600 dark:text-zinc-400 space-y-0.5">
                {IMMUTABLE_LIMITS.map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Steps 1 & 2 Forms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Step 1: Log Failure Grounded in a Record
              </h3>
              <form onSubmit={handleLogFailure} className="space-y-2.5">
                <select
                  value={failRecordId}
                  onChange={(e) => setFailRecordId(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="">Select Store-1 record...</option>
                  {vault.records.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title.slice(0, 65)}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={failExpected}
                  onChange={(e) => setFailExpected(e.target.value)}
                  placeholder="What was expected?"
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <input
                  required
                  value={failActual}
                  onChange={(e) => setFailActual(e.target.value)}
                  placeholder="What actually happened?"
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-md bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold whitespace-nowrap shrink-0"
                >
                  Log Step 1 Failure
                </button>
              </form>
            </section>

            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Step 2: Create Small Change Proposal
              </h3>
              <form onSubmit={handleCreateProposal} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={propFailureId}
                    onChange={(e) => setPropFailureId(e.target.value)}
                    className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  >
                    <option value="">Link failure entry (optional)</option>
                    {loopState.failures.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.expected.slice(0, 45)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={propScope}
                    onChange={(e) => setPropScope(e.target.value as MutableSafeScope | ImmutableTargetScope)}
                    className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  >
                    <optgroup label="Allowed Mutable Scopes">
                      <option value="playbook_guidance">playbook_guidance</option>
                      <option value="recall_weights">recall_weights</option>
                      <option value="extraction_heuristics">extraction_heuristics</option>
                      <option value="approved_lesson">approved_lesson</option>
                    </optgroup>
                    <optgroup label="Immutable Scopes (Blocked Demo)">
                      {IMMUTABLE_TARGET_SCOPES.map((s) => (
                        <option key={s} value={s}>
                          {s} (blocked)
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                {propScope === 'approved_lesson' && (
                  <select
                    value={propLessonKind}
                    onChange={(e) => setPropLessonKind(e.target.value as 'tip' | 'warning')}
                    className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                  >
                    <option value="tip">Lesson kind: tip</option>
                    <option value="warning">Lesson kind: warning</option>
                  </select>
                )}
                <input
                  required
                  value={propDesc}
                  onChange={(e) => setPropDesc(e.target.value)}
                  placeholder="Describe the one small change in plain words..."
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <input
                  value={propRisk}
                  onChange={(e) => setPropRisk(e.target.value)}
                  placeholder="Risk summary..."
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0"
                >
                  Create Proposal
                </button>
              </form>
            </section>
          </div>

          {/* Steps 3–5 Proposals Queue */}
          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Steps 3–5: Isolated Copy Testing &amp; Human Approval ({loopState.proposals.length})
            </h3>
            {loopState.proposals.length === 0 ? (
              <p className="py-6 text-stone-500 dark:text-zinc-400">
                No proposals yet. Create one above or queue a quarantined action from Store 3.
              </p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                {loopState.proposals.map((p) => {
                  const canApprove = p.testedOnCopy && !p.bypassDetected && p.afterTests?.allPassed && p.status !== 'approved';
                  return (
                    <div key={p.id} className="py-3.5 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold text-stone-900 dark:text-zinc-100">
                            {p.plainDescription}
                          </div>
                          <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                            {p.id} · scope: {p.targetScope} · status: {p.status} · testedOnCopy: {String(p.testedOnCopy)}
                          </div>
                          <div className="text-[11px] text-stone-600 dark:text-zinc-400">
                            Risk: {p.riskSummary}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTestOnCopy(p.id)}
                            className="px-2.5 py-1 rounded-md border border-stone-300 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800 font-medium whitespace-nowrap shrink-0"
                          >
                            Test on Copy (7 Tests)
                          </button>
                          <button
                            type="button"
                            disabled={!canApprove}
                            onClick={() => handleApproveProposal(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Approve
                          </button>
                          {p.status !== 'approved' && p.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleRejectProposal(p.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 font-medium whitespace-nowrap shrink-0"
                            >
                              <XCircle className="w-3 h-3" />
                              Reject
                            </button>
                          )}
                        </div>
                      </div>

                      {p.bypassDetected && (
                        <div className="text-[11px] font-semibold text-red-700 dark:text-red-400">
                          {p.bypassReason}
                        </div>
                      )}

                      {p.beforeTests && p.afterTests && (
                        <div className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-zinc-300">
                          Before: {p.beforeTests.passCount}/7 · After: {p.afterTests.passCount}/7
                        </div>
                      )}

                      {p.status !== 'approved' && p.status !== 'rejected' && (
                        <input
                          value={rejectReasons[p.id] || ''}
                          onChange={(e) =>
                            setRejectReasons((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          placeholder="Optional rejection reason..."
                          className="w-full max-w-md px-2.5 py-1 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md text-[11px]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION: UNDER-18 PRIVACY & AI GOVERNANCE */}
      {section === 'privacy' && (
        <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Under-18 Privacy &amp; AI Governance Gate
            </h3>
            <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
              Minor personal information cannot be stored without recorded parent/guardian consent. External AI providers (Gemini, OpenRouter) remain blocked in under-18 sections until both guardian consent and verified under-18 provider terms exist.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-stone-200 dark:border-zinc-800">
            <input
              value={guardianNameInput}
              onChange={(e) => setGuardianNameInput(e.target.value)}
              placeholder="Parent / guardian full name"
              className="px-3 py-1.5 min-w-[220px] bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <button
              type="button"
              onClick={() => {
                if (!guardianNameInput.trim()) {
                  setNotice({ kind: 'error', text: 'Enter parent/guardian name to record consent.' });
                  return;
                }
                handleSavePrivacy({
                  guardianConsentRecorded: true,
                  guardianName: guardianNameInput.trim(),
                  guardianConsentAt: new Date().toISOString(),
                });
              }}
              className="px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0"
            >
              Record Guardian Consent
            </button>
            <button
              type="button"
              onClick={() =>
                handleSavePrivacy({
                  guardianConsentRecorded: false,
                  guardianName: '',
                  guardianConsentAt: '',
                  minorDataStorageAllowed: false,
                })
              }
              className="px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 font-medium whitespace-nowrap shrink-0"
            >
              Revoke Consent
            </button>
            <label className="inline-flex items-center gap-2 text-stone-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={privacy.minorDataStorageAllowed}
                disabled={!privacy.guardianConsentRecorded}
                onChange={(e) => handleSavePrivacy({ minorDataStorageAllowed: e.target.checked })}
              />
              Allow minor data storage (requires recorded consent)
            </label>
          </div>

          <div className="divide-y divide-stone-200 dark:divide-zinc-800 border-t border-stone-200 dark:border-zinc-800">
            {(['gemini', 'openrouter', 'local_offline'] as const).map((providerId) => {
              const policy = privacy.providerPolicies[providerId];
              const gate = canUseAiInUnder18Section(providerId, privacy);
              return (
                <div key={providerId} className="py-3 flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 max-w-2xl">
                    <div className="font-semibold text-stone-900 dark:text-zinc-100">
                      {policy.name}
                    </div>
                    <div className="text-[11px] text-stone-600 dark:text-zinc-400">
                      {gate.reason}
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                      {policy.termsNote}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-semibold whitespace-nowrap shrink-0 ${
                      gate.allowed
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {gate.allowed ? 'ALLOWED' : 'BLOCKED'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
