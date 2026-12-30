import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Info,
  Loader2,
  Mic,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  EvidenceClassification,
  InterviewClue,
  InvestigationCase,
  ProposedRecordItem,
  ProposedRecordKind,
  RelationshipType,
} from '../types/investigation.ts';
import { extractInterviewCluesApi, prepareInvestigationApi } from '../lib/api.ts';
import {
  applyApprovedRecordsToCase,
  computeProposedDedupeKey,
  detectDuplicateInCase,
  EVIDENCE_CLASSIFICATION_LABELS,
  INTERVIEW_CLUE_LABELS,
  parseBulkRecordsInput,
  parseStructuredInvestigationPrompt,
} from '../lib/investigationPrep.ts';
import { ALLOWED_RELATIONSHIPS, computePubKey, isSafeHttpUrl, norm, uid } from '../lib/scav.ts';

interface StagingAndCluesPanelProps {
  activeCase: InvestigationCase;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  initialSubView?: 'prepare' | 'staging' | 'clues';
}

const KIND_LABELS: Record<ProposedRecordKind, string> = {
  actor: 'Actor',
  organisation: 'Organisation',
  claim: 'Claim / Lead',
  source: 'Source',
  event: 'Timeline Event',
  relationship: 'Relationship',
  contradiction: 'Contradiction',
  alternative_explanation: 'Alternative Explanation',
};

const CLASS_BADGE_STYLES: Record<EvidenceClassification, string> = {
  documented_fact: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  allegation: 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  opinion: 'bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  inference: 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  coincidence: 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 border-stone-300 dark:border-zinc-700',
  speculation: 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  unknown: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700',
};

export const StagingAndCluesPanel: React.FC<StagingAndCluesPanelProps> = ({
  activeCase,
  onUpdateCase,
  initialSubView = 'prepare',
}) => {
  const [subView, setSubView] = useState<'prepare' | 'staging' | 'clues'>(initialSubView);
  const [prepQuestion, setPrepQuestion] = useState(activeCase.question || '');
  const [fetchPublicSources, setFetchPublicSources] = useState(true);

  useEffect(() => {
    setPrepQuestion(activeCase.question || '');
  }, [activeCase.id]);
  const [isPreparing, setIsPreparing] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Stages 0-7 expanded state
  const [stagesOpen, setStagesOpen] = useState(false);

  // Staging filters & selection
  const [kindFilter, setKindFilter] = useState<ProposedRecordKind | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<ProposedRecordItem>>({});

  // Bulk import
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Interview / Speech / Testimony clue extractor
  const [clueSourceTitle, setClueSourceTitle] = useState('');
  const [clueSpeaker, setClueSpeaker] = useState('');
  const [clueDate, setClueDate] = useState('');
  const [clueUrl, setClueUrl] = useState('');
  const [clueTranscript, setClueTranscript] = useState('');
  const [isExtractingClues, setIsExtractingClues] = useState(false);
  const [clueError, setClueError] = useState<string | null>(null);
  const [clueCategoryFilter, setClueCategoryFilter] = useState<string>('all');
  const [selectedClueIds, setSelectedClueIds] = useState<Record<string, boolean>>({});

  const proposedRecords = activeCase.proposedRecords || [];
  const interviewClues = activeCase.interviewClues || [];
  const preparation = activeCase.preparation || null;

  const pendingCount = proposedRecords.filter((r) => r.reviewStatus === 'pending').length;

  const filteredRecords = useMemo(() => {
    return proposedRecords.filter((r) => {
      if (kindFilter !== 'all' && r.kind !== kindFilter) return false;
      if (statusFilter !== 'all' && r.reviewStatus !== statusFilter) return false;
      return true;
    });
  }, [proposedRecords, kindFilter, statusFilter]);

  const filteredClues = useMemo(() => {
    if (clueCategoryFilter === 'all') return interviewClues;
    return interviewClues.filter((c) => c.category === clueCategoryFilter);
  }, [interviewClues, clueCategoryFilter]);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 5500);
  };

  const handlePreparePackage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = prepQuestion.trim() || activeCase.question.trim();
    if (!q) {
      setPrepError('Enter an ordinary-language research question first.');
      return;
    }
    setIsPreparing(true);
    setPrepError(null);
    try {
      const res = await prepareInvestigationApi({
        question: q,
        scope: activeCase.scope,
        investigation: activeCase,
        runIngestion: fetchPublicSources,
        adapters: activeCase.ingestionSchedule?.adapters || [
          'impartial_news',
          'academic',
          'primary_records',
        ],
      });

      onUpdateCase((c) => {
        const existingDocs = [...c.docs];
        const existingPubKeys = new Set(existingDocs.map((d) => d.pubKey || computePubKey(d)));
        const addedDocs = (res.docs || []).filter(
          (d) => !existingPubKeys.has(d.pubKey || computePubKey(d))
        );
        const existingProposed = [...(c.proposedRecords || [])];
        const seenKeys = new Set(existingProposed.map((p) => p.dedupeKey));
        const addedProposed = (res.proposedRecords || []).filter((p) => {
          if (seenKeys.has(p.dedupeKey)) return false;
          seenKeys.add(p.dedupeKey);
          return true;
        });

        const parsedPrompt = parseStructuredInvestigationPrompt(q);
        const shouldAutoTitle =
          parsedPrompt.extractedTitle &&
          /^(New Investigation|Untitled Investigation|Clean Slate|SCAV 8 Investigation)$/i.test(
            (c.title || '').trim()
          );

        return {
          ...c,
          title: shouldAutoTitle ? parsedPrompt.extractedTitle!.slice(0, 72) : c.title,
          question: q,
          docs: [...addedDocs, ...existingDocs],
          proposedRecords: [...addedProposed, ...existingProposed],
          preparation: res.preparation,
          updatedAt: new Date().toISOString(),
          audit: [
            {
              at: new Date().toISOString(),
              s: `AI-assisted preparation staged ${addedProposed.length} record(s) and retrieved ${addedDocs.length} new source(s) for "${parsedPrompt.primaryQuestion.slice(0, 80)}".`,
            },
            ...c.audit,
          ],
        };
      });

      setSubView('staging');
      notify(
        `Prepared ${res.proposedRecords.length} proposed record(s) across Stages 0–7 (${res.docs.length} source(s) retrieved). Review & approve below.`
      );
    } catch (err: any) {
      setPrepError(err?.message || 'Preparation failed.');
    } finally {
      setIsPreparing(false);
    }
  };

  const handleBulkParse = () => {
    const parsed = parseBulkRecordsInput(bulkText, activeCase);
    if (!parsed.length) {
      setPrepError('No structured records, URLs, or lines detected in bulk input.');
      return;
    }
    setPrepError(null);
    onUpdateCase((c) => {
      const existingKeys = new Set((c.proposedRecords || []).map((p) => p.dedupeKey));
      const fresh = parsed.filter((p) => !existingKeys.has(p.dedupeKey));
      return {
        ...c,
        proposedRecords: [...fresh, ...(c.proposedRecords || [])],
        updatedAt: new Date().toISOString(),
        audit: [
          {
            at: new Date().toISOString(),
            s: `Bulk staged ${fresh.length} record(s) into review queue (${parsed.length - fresh.length} duplicate(s) skipped).`,
          },
          ...c.audit,
        ],
      };
    });
    setBulkText('');
    setBulkOpen(false);
    setSubView('staging');
    setStatusFilter('pending');
    notify(`Staged ${parsed.length} batch record(s) for human review.`);
  };

  const approveRecordIds = (ids: string[]) => {
    if (!ids.length) return;
    onUpdateCase((c) => {
      const { nextCase, importedCount, skippedDuplicates } = applyApprovedRecordsToCase(c, ids);
      notify(
        `Imported ${importedCount} approved record(s) into dossier${
          skippedDuplicates > 0 ? ` (${skippedDuplicates} duplicate(s) skipped)` : ''
        }.`
      );
      return nextCase;
    });
    setSelectedIds({});
  };

  const rejectRecordIds = (ids: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    onUpdateCase((c) => ({
      ...c,
      proposedRecords: (c.proposedRecords || []).map((r) =>
        idSet.has(r.id) ? { ...r, reviewStatus: 'rejected' as const } : r
      ),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedIds({});
    notify(`Marked ${ids.length} proposed record(s) rejected.`);
  };

  const saveEditDraft = () => {
    if (!editingId) return;
    onUpdateCase((c) => ({
      ...c,
      proposedRecords: (c.proposedRecords || []).map((r) => {
        if (r.id !== editingId) return r;
        const merged = { ...r, ...editDraft };
        const dedupeKey = computeProposedDedupeKey({
          kind: merged.kind,
          title: merged.title,
          sourceUrl: merged.sourceUrl,
          date: merged.date,
          fromEntity: merged.fromEntity,
          relation: merged.relation,
          toEntity: merged.toEntity,
        });
        return {
          ...merged,
          dedupeKey,
          duplicateWarning: detectDuplicateInCase(c, { ...merged, dedupeKey }),
        };
      }),
    }));
    setEditingId(null);
    setEditDraft({});
    notify('Updated staged record.');
  };

  const handleExtractClues = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clueTranscript.trim().length < 20) {
      setClueError('Paste at least 20 characters of interview, speech, or testimony text.');
      return;
    }
    setIsExtractingClues(true);
    setClueError(null);
    try {
      const res = await extractInterviewCluesApi({
        text: clueTranscript,
        sourceTitle: clueSourceTitle.trim() || 'Interview / Speech / Testimony Transcript',
        sourceUrl: clueUrl.trim() || undefined,
        speaker: clueSpeaker.trim() || undefined,
        date: clueDate.trim() || undefined,
      });

      onUpdateCase((c) => {
        const existingQuotes = new Set(
          (c.interviewClues || []).map((cl) => norm(cl.exactWording).slice(0, 120))
        );
        const added = res.clues.filter(
          (cl) => !existingQuotes.has(norm(cl.exactWording).slice(0, 120))
        );
        return {
          ...c,
          interviewClues: [...added, ...(c.interviewClues || [])],
          updatedAt: new Date().toISOString(),
          audit: [
            {
              at: new Date().toISOString(),
              s: `Extracted ${added.length} verbatim research lead(s) from "${clueSourceTitle.trim() || 'transcript'}".`,
            },
            ...c.audit,
          ],
        };
      });

      notify(
        res.limitationNote ||
          `Extracted ${res.clues.length} categorized research lead(s) retaining exact wording, speaker, and location.`
      );
    } catch (err: any) {
      setClueError(err?.message || 'Clue extraction failed.');
    } finally {
      setIsExtractingClues(false);
    }
  };

  const handleClueStatus = (clueId: string, reviewStatus: 'approved' | 'rejected') => {
    onUpdateCase((c) => ({
      ...c,
      interviewClues: (c.interviewClues || []).map((cl) =>
        cl.id === clueId ? { ...cl, reviewStatus } : cl
      ),
    }));
  };

  const handlePromoteCluesToStaging = (cluesToPromote: InterviewClue[]) => {
    if (!cluesToPromote.length) return;
    onUpdateCase((c) => {
      const staged = [...(c.proposedRecords || [])];
      const existingKeys = new Set(staged.map((s) => s.dedupeKey));
      let added = 0;

      for (const clue of cluesToPromote) {
        const kind: ProposedRecordKind =
          clue.category === 'contradiction'
            ? 'contradiction'
            : clue.category === 'person_org' && clue.entitiesMentioned[0]
            ? 'actor'
            : 'claim';
        const title =
          kind === 'actor'
            ? clue.entitiesMentioned[0]
            : `[${INTERVIEW_CLUE_LABELS[clue.category]}] ${clue.exactWording.slice(0, 120)}`;
        const dedupeKey = computeProposedDedupeKey({
          kind,
          title,
          sourceUrl: clue.sourceUrl,
          date: clue.date,
        });
        if (existingKeys.has(dedupeKey)) continue;
        existingKeys.add(dedupeKey);
        const item: ProposedRecordItem = {
          id: 'prep_clue_' + uid(),
          kind,
          title,
          detail: `Interview/speech lead (${INTERVIEW_CLUE_LABELS[clue.category]}) — treat as unverified lead requiring primary documentary confirmation.`,
          classification: clue.category === 'contradiction' ? 'allegation' : 'unknown',
          speakerOrOrigin: clue.speaker,
          exactWording: clue.exactWording,
          date: clue.date,
          sourceTitle: clue.sourceTitle,
          sourceUrl: clue.sourceUrl,
          supportingPassage: `${clue.sourceLocation ? `${clue.sourceLocation}: ` : ''}${clue.exactWording}`,
          unresolvedQuestions: [
            `Does a primary record confirm ${clue.speaker}'s statement at ${clue.sourceLocation || clue.sourceTitle}?`,
          ],
          reviewStatus: 'pending',
          requiresHumanReview: true,
          reviewReason: 'Promoted from Interview Clue Extractor — verify against primary sources.',
          dedupeKey,
          duplicateWarning: detectDuplicateInCase(c, { kind, title, sourceUrl: clue.sourceUrl, date: clue.date, dedupeKey }),
          createdAt: new Date().toISOString(),
        };
        staged.unshift(item);
        added++;
      }

      notify(`Promoted ${added} research lead(s) into Staged Records.`);
      return {
        ...c,
        proposedRecords: staged,
        interviewClues: (c.interviewClues || []).map((cl) =>
          cluesToPromote.some((p) => p.id === cl.id) ? { ...cl, reviewStatus: 'approved' as const } : cl
        ),
      };
    });
    setSelectedClueIds({});
    setSubView('staging');
  };

  const selectedList = filteredRecords.filter((r) => selectedIds[r.id]).map((r) => r.id);
  const nonDuplicatePendingIds = proposedRecords
    .filter((r) => r.reviewStatus === 'pending' && !r.duplicateWarning)
    .map((r) => r.id);

  return (
    <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-4 min-w-0">
      {/* Sub-navigation bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-[#2A2E39] pb-3">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
            AI Investigation Prep, Bulk Staging &amp; Interview Clue Workbench
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Start from one question, extract verbatim clues from interviews/testimony, and approve staged records in batches or individually.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSubView('prepare')}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors min-h-[40px] ${
              subView === 'prepare'
                ? 'bg-[#2962FF] text-white border-[#2962FF]'
                : 'border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF]'
            }`}
          >
            1. One-Question Prep
          </button>
          <button
            type="button"
            onClick={() => setSubView('staging')}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors min-h-[40px] ${
              subView === 'staging'
                ? 'bg-[#2962FF] text-white border-[#2962FF]'
                : 'border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF]'
            }`}
          >
            2. Staging Queue ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setSubView('clues')}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors min-h-[40px] ${
              subView === 'clues'
                ? 'bg-[#2962FF] text-white border-[#2962FF]'
                : 'border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF]'
            }`}
          >
            3. Interview Clues ({interviewClues.length})
          </button>
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{statusNotice}</span>
        </div>
      )}

      {(prepError || clueError) && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{prepError || clueError}</span>
        </div>
      )}

      {/* SUBVIEW 1: ONE-QUESTION PREPARATION & STAGES 0-7 */}
      {subView === 'prepare' && (
        <div className="space-y-4">
          <form onSubmit={handlePreparePackage} className="space-y-3">
            <div>
              <label
                htmlFor="prep-question-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Ordinary-language research question
              </label>
              <textarea
                id="prep-question-input"
                rows={2}
                value={prepQuestion}
                onChange={(e) => setPrepQuestion(e.target.value)}
                placeholder='e.g. "Investigate the documented relationships between Donald Trump, Elon Musk, Howard Lutnick and major political donors."'
                className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fetchPublicSources}
                  onChange={(e) => setFetchPublicSources(e.target.checked)}
                  className="rounded border-slate-300 text-[#2962FF] focus:ring-[#2962FF]"
                />
                <span>Also retrieve live public sources &amp; regulatory filings (FEC · LDA · FARA · OpenAlex · GDELT)</span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPrepQuestion(
                      'Investigate the documented relationships between Donald Trump, Elon Musk, Howard Lutnick and major political donors.'
                    )
                  }
                  className="px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-lg hover:bg-slate-50 dark:hover:bg-[#2A2E39] min-h-[40px]"
                >
                  Fill Example Prompt
                </button>
                <button
                  type="submit"
                  disabled={isPreparing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 min-h-[40px]"
                >
                  {isPreparing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{isPreparing ? 'Preparing Investigation...' : 'Prepare Investigation Package'}</span>
                </button>
              </div>
            </div>
          </form>

          {preparation && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Prepared Package ({preparation.engineMode === 'hybrid_gemini_nlp' ? `AI + Deterministic (${preparation.aiProviderUsed || 'Routed'})` : 'Deterministic Offline Engine'})
                </span>
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  {new Date(preparation.preparedAt).toLocaleString()}
                </span>
              </div>

              {preparation.researchLimitations.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>Research Limitations &amp; Transparency Notice</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1">
                    {preparation.researchLimitations.map((lim, i) => (
                      <li key={i} className="break-words">{lim}</li>
                    ))}
                  </ul>
                </div>
              )}

              {preparation.sourceAccessSummary.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {preparation.sourceAccessSummary.map((sa, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {sa.adapterOrUrl}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            sa.status === 'fetched'
                              ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                              : sa.status === 'inaccessible'
                              ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {sa.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words">
                        {sa.note}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setStagesOpen((v) => !v)}
                className="w-full flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-xs font-semibold text-slate-800 dark:text-slate-100 min-h-[42px]"
              >
                <span>Stages 0–7 Automated Investigative Roadmap &amp; Human Review Gates</span>
                {stagesOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>

              {stagesOpen && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {preparation.stages.map((st) => (
                    <div
                      key={st.stage}
                      className="p-3 rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#131722] space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {st.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                            st.status === 'prepared'
                              ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {st.status === 'prepared' ? 'Prepared' : 'Needs Sources'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 break-words">{st.summary}</p>
                      {st.requiresHumanReview.length > 0 && (
                        <div className="text-[11px] text-amber-700 dark:text-amber-400">
                          Human review: {st.requiresHumanReview[0]}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 2: BULK & INDIVIDUAL STAGING QUEUE */}
      {subView === 'staging' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <Filter className="w-3.5 h-3.5" />
                <select
                  aria-label="Filter staged kind"
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md min-h-[38px]"
                >
                  <option value="all">All Types ({proposedRecords.length})</option>
                  {Object.entries(KIND_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <select
                aria-label="Filter staged status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md min-h-[38px]"
              >
                <option value="pending">Pending Review ({pendingCount})</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="all">All Statuses</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBulkOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-[#2A2E39] rounded-lg hover:border-[#2962FF] min-h-[38px]"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Bulk Import JSON / Text</span>
              </button>
              <button
                type="button"
                disabled={selectedList.length === 0}
                onClick={() => approveRecordIds(selectedList)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-40 min-h-[38px]"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve Selected ({selectedList.length})</span>
              </button>
              <button
                type="button"
                disabled={nonDuplicatePendingIds.length === 0}
                onClick={() => approveRecordIds(nonDuplicatePendingIds)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 min-h-[38px]"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Approve New ({nonDuplicatePendingIds.length})</span>
              </button>
              {selectedList.length > 0 && (
                <button
                  type="button"
                  onClick={() => rejectRecordIds(selectedList)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 rounded-lg min-h-[38px]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Reject ({selectedList.length})</span>
                </button>
              )}
            </div>
          </div>

          {bulkOpen && (
            <div className="p-3.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/15 space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Batch Prepare / Import Multiple Records
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Paste a JSON array/object (<code>actors</code>, <code>organisations</code>, <code>claims</code>, <code>sources</code>, <code>events</code>, <code>relationships</code>), or one item per line using <code>kind | title | date | url | detail</code> or plain URLs. Duplicates are automatically flagged.
              </p>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`actor | Howard Lutnick | | https://www.sec.gov/... | Cantor Fitzgerald CEO & transition co-chair\nevent | Senate Committee Hearing | 2025-01-29 | https://www.congress.gov/... | Confirmed testimony record`}
                className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#131722] border border-slate-300 dark:border-[#2A2E39] rounded-md"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="px-3 py-1.5 text-xs border border-slate-300 dark:border-zinc-700 rounded-md min-h-[38px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!bulkText.trim()}
                  onClick={handleBulkParse}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md disabled:opacity-40 min-h-[38px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Parse &amp; Stage Records</span>
                </button>
              </div>
            </div>
          )}

          {filteredRecords.length === 0 ? (
            <div className="p-5 rounded-lg border border-dashed border-slate-300 dark:border-[#2A2E39] text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <p>No staged records match the current filter.</p>
              <button
                type="button"
                onClick={() => setSubView('prepare')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md min-h-[38px]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Prepare from One Question
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[32rem] overflow-y-auto pr-1">
              {filteredRecords.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-lg border space-y-2 text-xs transition-colors ${
                      item.reviewStatus === 'approved'
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/30 dark:bg-emerald-950/10'
                        : item.reviewStatus === 'rejected'
                        ? 'border-slate-200 dark:border-zinc-800 opacity-55'
                        : 'border-slate-200 dark:border-[#2A2E39] bg-slate-50/70 dark:bg-[#131722]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.title}`}
                          checked={Boolean(selectedIds[item.id])}
                          onChange={(e) =>
                            setSelectedIds((prev) => ({ ...prev, [item.id]: e.target.checked }))
                          }
                          className="mt-0.5 rounded border-slate-300 text-[#2962FF]"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-[10px] uppercase">
                              {KIND_LABELS[item.kind]}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                CLASS_BADGE_STYLES[item.classification]
                              }`}
                            >
                              {EVIDENCE_CLASSIFICATION_LABELS[item.classification]}
                            </span>
                            {item.date && (
                              <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                                {item.date}
                              </span>
                            )}
                            {item.duplicateWarning && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[10px] font-medium">
                                Duplicate check: {item.duplicateWarning}
                              </span>
                            )}
                          </div>
                          <div className="font-semibold text-sm text-slate-900 dark:text-white break-words">
                            {item.title}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 break-words">
                            {item.detail}
                          </p>
                          {(item.exactWording || item.supportingPassage) && (
                            <blockquote className="p-2 rounded border-l-2 border-[#2962FF] bg-white dark:bg-[#1E222D] text-[11px] italic text-slate-700 dark:text-slate-300 break-words">
                              &ldquo;{item.exactWording || item.supportingPassage}&rdquo;
                            </blockquote>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {item.speakerOrOrigin && <span>Origin: {item.speakerOrOrigin}</span>}
                            {item.sourceTitle && <span className="break-words">Source: {item.sourceTitle}</span>}
                            {isSafeHttpUrl(item.sourceUrl) && (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 underline break-all"
                              >
                                <span>Open Source</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            )}
                          </div>
                          {item.counterEvidence && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-300 break-words">
                              Counter-evidence note: {item.counterEvidence}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingId(null);
                              setEditDraft({});
                            } else {
                              setEditingId(item.id);
                              setEditDraft({ ...item });
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 dark:border-[#2A2E39] rounded-md hover:border-[#2962FF] min-h-[36px]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {item.reviewStatus !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => approveRecordIds([item.id])}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 text-white rounded-md hover:bg-emerald-700 font-semibold min-h-[36px]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        {item.reviewStatus !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => rejectRecordIds([item.id])}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 rounded-md hover:bg-red-50 dark:hover:bg-red-950/30 min-h-[36px]"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-2.5 mt-2 border-t border-slate-200 dark:border-[#2A2E39] grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editDraft.title || ''}
                          onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                          placeholder="Record title"
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                        />
                        <select
                          value={editDraft.classification || 'unknown'}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              classification: e.target.value as EvidenceClassification,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                        >
                          {Object.entries(EVIDENCE_CLASSIFICATION_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editDraft.speakerOrOrigin || ''}
                          onChange={(e) =>
                            setEditDraft((d) => ({ ...d, speakerOrOrigin: e.target.value }))
                          }
                          placeholder="Speaker or originating organisation"
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                        />
                        <input
                          type="text"
                          value={editDraft.date || ''}
                          onChange={(e) => setEditDraft((d) => ({ ...d, date: e.target.value }))}
                          placeholder="Date (YYYY-MM-DD)"
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                        />
                        {item.kind === 'relationship' && (
                          <>
                            <input
                              type="text"
                              value={editDraft.fromEntity || ''}
                              onChange={(e) =>
                                setEditDraft((d) => ({ ...d, fromEntity: e.target.value }))
                              }
                              placeholder="From actor/entity"
                              className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                            />
                            <div className="flex gap-2">
                              <select
                                value={editDraft.relation || 'met_with'}
                                onChange={(e) =>
                                  setEditDraft((d) => ({
                                    ...d,
                                    relation: e.target.value as RelationshipType,
                                  }))
                                }
                                className="px-2 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                              >
                                {ALLOWED_RELATIONSHIPS.map((rel) => (
                                  <option key={rel} value={rel}>
                                    {rel}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={editDraft.toEntity || ''}
                                onChange={(e) =>
                                  setEditDraft((d) => ({ ...d, toEntity: e.target.value }))
                                }
                                placeholder="To actor/entity"
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                              />
                            </div>
                          </>
                        )}
                        <input
                          type="url"
                          value={editDraft.sourceUrl || ''}
                          onChange={(e) => setEditDraft((d) => ({ ...d, sourceUrl: e.target.value }))}
                          placeholder="Source URL (https://...)"
                          className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                        />
                        <textarea
                          rows={2}
                          value={editDraft.exactWording || ''}
                          onChange={(e) =>
                            setEditDraft((d) => ({ ...d, exactWording: e.target.value }))
                          }
                          placeholder="Exact verbatim wording / supporting quote..."
                          className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] rounded-md"
                        />
                        <div className="sm:col-span-2 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditDraft({});
                            }}
                            className="px-3 py-1.5 text-xs border border-slate-300 dark:border-zinc-700 rounded-md"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={saveEditDraft}
                            className="px-3.5 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 3: INTERVIEW / SPEECH / TESTIMONY CLUE EXTRACTOR */}
      {subView === 'clues' && (
        <div className="space-y-4">
          <form onSubmit={handleExtractClues} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={clueSourceTitle}
                onChange={(e) => setClueSourceTitle(e.target.value)}
                placeholder="Interview / Speech / Hearing title"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg min-h-[40px]"
              />
              <input
                type="text"
                value={clueSpeaker}
                onChange={(e) => setClueSpeaker(e.target.value)}
                placeholder="Default speaker (if not prefixed)"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg min-h-[40px]"
              />
              <input
                type="text"
                value={clueDate}
                onChange={(e) => setClueDate(e.target.value)}
                placeholder="Date (e.g. 2025-02-10)"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg min-h-[40px]"
              />
              <input
                type="url"
                value={clueUrl}
                onChange={(e) => setClueUrl(e.target.value)}
                placeholder="Original URL (optional)"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg min-h-[40px]"
              />
            </div>

            <textarea
              rows={4}
              value={clueTranscript}
              onChange={(e) => setClueTranscript(e.target.value)}
              placeholder="Paste interview, speech, or sworn testimony text (use `Speaker Name: statement` lines or timestamps like 12:45 if present). Every extracted item is retained strictly as an unverified research lead."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Extracts business interests, donations, requests, meetings, promises, government decisions, contracts, contradictions &amp; verification targets.
              </span>
              <button
                type="submit"
                disabled={isExtractingClues}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 min-h-[40px]"
              >
                {isExtractingClues ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                <span>{isExtractingClues ? 'Extracting Clues...' : 'Extract Research Leads'}</span>
              </button>
            </div>
          </form>

          {interviewClues.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  aria-label="Filter clue category"
                  value={clueCategoryFilter}
                  onChange={(e) => setClueCategoryFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md min-h-[38px]"
                >
                  <option value="all">All Clue Categories ({interviewClues.length})</option>
                  {Object.entries(INTERVIEW_CLUE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    const chosen = filteredClues.filter((c) => selectedClueIds[c.id]);
                    handlePromoteCluesToStaging(
                      chosen.length ? chosen : filteredClues.filter((c) => c.reviewStatus !== 'rejected')
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 min-h-[38px]"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    Promote {Object.values(selectedClueIds).filter(Boolean).length || 'Active'} Leads to Staging
                  </span>
                </button>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {filteredClues.map((clue) => (
                  <div
                    key={clue.id}
                    className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                      clue.reviewStatus === 'rejected'
                        ? 'opacity-50 border-slate-200 dark:border-zinc-800'
                        : 'border-slate-200 dark:border-[#2A2E39] bg-slate-50/60 dark:bg-[#131722]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedClueIds[clue.id])}
                          onChange={(e) =>
                            setSelectedClueIds((prev) => ({ ...prev, [clue.id]: e.target.checked }))
                          }
                          aria-label="Select clue"
                        />
                        <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold text-[10px]">
                          {INTERVIEW_CLUE_LABELS[clue.category]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                          Research Lead (Not Proven Fact)
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleClueStatus(clue.id, 'approved')}
                          className="px-2 py-1 rounded border border-emerald-300 text-emerald-700 dark:text-emerald-300 text-[11px] min-h-[32px]"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          onClick={() => handleClueStatus(clue.id, 'rejected')}
                          className="px-2 py-1 rounded border border-red-300 text-red-600 dark:text-red-400 text-[11px] min-h-[32px]"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                    <blockquote className="p-2 rounded border-l-2 border-amber-500 bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 break-words">
                      &ldquo;{clue.exactWording}&rdquo;
                    </blockquote>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Speaker: <strong>{clue.speaker}</strong></span>
                      {clue.date && <span>Date: {clue.date}</span>}
                      {clue.sourceLocation && <span>Location: {clue.sourceLocation}</span>}
                      {clue.entitiesMentioned.length > 0 && (
                        <span className="break-words">Mentioned: {clue.entitiesMentioned.join(', ')}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
