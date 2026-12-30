import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, Plus, Scale, ShieldAlert, XCircle } from 'lucide-react';
import type {
  CounterEvidenceKind,
  CounterEvidenceStatus,
  Edge,
  Entity,
  InvestigationCase,
  RelationshipType,
  RetrievalDepth,
  TabKey,
} from '../types/investigation.ts';
import {
  ALLOWED_RELATIONSHIPS,
  EVIDENCE_LEVEL_DEFINITIONS,
  canMarkClaimSupported,
  canShowClaimGrade,
  computeGrade,
  distinctPublications,
  isSafeHttpUrl,
  norm,
} from '../lib/scav.ts';
import { RelationshipGraphView } from './RelationshipGraphView.tsx';
import { EvidenceLinePanel } from './EvidenceLinePanel.tsx';
import type { EvidenceGradeLabel } from '../lib/spine.ts';

interface EvidenceTabProps {
  activeCase: InvestigationCase;
  onSyncFlagToCase?: (statement: string, grade: EvidenceGradeLabel, reason: string) => void;
  onAddEntity: (name: string, type: Entity['type']) => void;
  onAddEdge: (from: string, rel: RelationshipType, to: string, level: 1 | 2 | 3 | 4 | 5 | 6 | 7) => void;
  onTogglePrimaryReviewed: (edgeId: string) => void;
  onUpdateEdgeCompetingStory?: (edgeId: string, competingStory: string) => void;
  onSetEdgeStatus: (edgeId: string, status: 'approved' | 'rejected') => string | null;
  onAddSourceOrCounter: (
    edgeId: string,
    isCounter: boolean,
    payload: {
      title: string;
      url: string;
      publisher: string;
      doi: string;
      date: string;
      ret: RetrievalDepth;
      quote: string;
      text: string;
      kind?: CounterEvidenceKind;
    }
  ) => string | null;
  onAdjudicateCounter: (
    edgeId: string,
    counterIdx: number,
    status: CounterEvidenceStatus,
    reviewNote: string
  ) => void;
  onNavigate?: (tab: TabKey, opts?: any) => void;
}

const STATUS_TEXT: Record<Edge['st'], string> = {
  proposed: 'unproven (so far)',
  contested: 'disputed',
  approved: 'supported (multiple roots)',
  rejected: 'rejected',
};

const STATUS_COLOR: Record<Edge['st'], string> = {
  proposed: 'text-stone-600 dark:text-zinc-400',
  contested: 'text-amber-700 dark:text-amber-400 font-semibold',
  approved: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  rejected: 'text-red-700 dark:text-red-400 font-semibold',
};

function edgeThreeGrade(edge: Edge, distinctRootCount: number): string {
  if (edge.st === 'contested' || edge.contra.some((c) => c.status === 'contradicts')) {
    return 'disputed';
  }
  if (distinctRootCount >= 2 && edge.src.length >= 2) {
    return 'supported (multiple roots)';
  }
  return 'unproven (so far)';
}

export const EvidenceTab: React.FC<EvidenceTabProps> = ({
  activeCase,
  onSyncFlagToCase,
  onAddEntity,
  onAddEdge,
  onTogglePrimaryReviewed,
  onUpdateEdgeCompetingStory,
  onSetEdgeStatus,
  onAddSourceOrCounter,
  onAdjudicateCounter,
  onNavigate,
}) => {
  const [evidenceStage, setEvidenceStage] = useState<'claims' | 'ledger'>('claims');
  const [statusFilter, setStatusFilter] = useState<'all' | Edge['st']>('all');
  const [entityName, setEntityName] = useState('');
  const [entityType, setEntityType] = useState<Entity['type']>('person');

  const [relFrom, setRelFrom] = useState('');
  const [relType, setRelType] = useState<RelationshipType>('met_with');
  const [relTo, setRelTo] = useState('');
  const [relLevel, setRelLevel] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);

  const [activeFormEdge, setActiveFormEdge] = useState<{
    edgeId: string;
    isCounter: boolean;
  } | null>(null);
  const [fTitle, setFTitle] = useState('');
  const [fUrl, setFUrl] = useState('');
  const [fPublisher, setFPublisher] = useState('');
  const [fDoi, setFDoi] = useState('');
  const [fDate, setFDate] = useState('');
  const [fDepth, setFDepth] = useState<RetrievalDepth>('full');
  const [fQuote, setFQuote] = useState('');
  const [fText, setFText] = useState('');
  const [fKind, setFKind] = useState<CounterEvidenceKind>('incompatible_fact');
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [adjNotes, setAdjNotes] = useState<Record<string, string>>({});
  const [competingDrafts, setCompetingDrafts] = useState<Record<string, string>>({});

  const entityNameById = new Map(activeCase.entities.map((e) => [e.id, e.name]));
  const getEntityLabel = (id: string) => entityNameById.get(id) || id;

  const filteredEdges = activeCase.edges.filter(
    (e) => statusFilter === 'all' || e.st === statusFilter
  );

  const handleSaveEvidenceForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFormEdge) return;
    if (fQuote.trim().length < 50) {
      setFormError('Verbatim quotation must be at least 50 characters.');
      return;
    }
    if (!norm(fText).includes(norm(fQuote))) {
      setFormError('The verbatim quotation must appear inside the supplied source excerpt.');
      return;
    }
    const err = onAddSourceOrCounter(activeFormEdge.edgeId, activeFormEdge.isCounter, {
      title: fTitle.trim(),
      url: fUrl.trim(),
      publisher: fPublisher.trim() || 'Unspecified Publisher',
      doi: fDoi.trim(),
      date: fDate.trim(),
      ret: fDepth,
      quote: fQuote.trim(),
      text: fText.trim(),
      kind: activeFormEdge.isCounter ? fKind : undefined,
    });
    if (err) {
      setFormError(err);
      return;
    }
    setActiveFormEdge(null);
    setFTitle('');
    setFUrl('');
    setFPublisher('');
    setFDoi('');
    setFDate('');
    setFQuote('');
    setFText('');
    setFormError(null);
  };

  return (
    <div className="space-y-5">
      {/* Unified single-flow Evidence switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setEvidenceStage('claims')}
            className={`px-3 py-2 text-xs font-semibold rounded-lg min-h-[38px] transition-colors ${
              evidenceStage === 'claims'
                ? 'bg-[#2962FF] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131722]'
            }`}
          >
            1. Claims, Origins &amp; Drivers
          </button>
          <button
            type="button"
            onClick={() => setEvidenceStage('ledger')}
            className={`px-3 py-2 text-xs font-semibold rounded-lg min-h-[38px] transition-colors ${
              evidenceStage === 'ledger'
                ? 'bg-[#2962FF] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131722]'
            }`}
          >
            2. Entities, Links &amp; Counter-Evidence ({activeCase.edges.length})
          </button>
        </div>
        <div className="flex items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('scav_3d', { mode3d: 'network' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2962FF]/10 text-[#2962FF] dark:text-blue-400 border border-blue-200 dark:border-blue-800 hover:bg-[#2962FF] hover:text-white transition-colors"
              title="Open full interactive 3D relationship network with PBR materials and OrbitControls"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Open 3D Network →</span>
            </button>
          )}
          <span className="text-[11px] text-slate-500 dark:text-slate-400 px-2">
            Grades: supported (multiple roots) · disputed · unproven (so far)
          </span>
        </div>
      </div>

      {evidenceStage === 'claims' && (
        <EvidenceLinePanel
          activeCase={activeCase}
          onSyncFlagToCase={onSyncFlagToCase}
        />
      )}

      {evidenceStage === 'ledger' && (
      <div className="space-y-6">
      {/* Epistemic Notice */}
      <details className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg group">
        <summary className="flex items-center justify-between text-sm font-semibold text-stone-900 dark:text-zinc-100 cursor-pointer select-none">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Relationship Evidence &amp; Origin Checking
          </div>
          <span className="text-xs text-stone-500 font-normal group-open:hidden">[Expand]</span>
          <span className="text-xs text-stone-500 font-normal hidden group-open:inline">[Collapse]</span>
        </summary>
        <p className="mt-3 text-xs text-stone-600 dark:text-zinc-300 leading-relaxed pt-3 border-t border-stone-100 dark:border-zinc-800">
          Every link is flagged using three plain grades: <strong>supported (multiple roots)</strong>, <strong>disputed</strong>, or <strong>unproven (so far)</strong>. Duplicate syndications count as one origin root. Links are never labelled &ldquo;proven&rdquo; — they stay flags until you inspect the supporting source documents and any counter-evidence.
        </p>
      </details>

      {/* Interactive Relationship Network Visualization */}
      <RelationshipGraphView
        activeCase={activeCase}
        onOpen3D={onNavigate ? () => onNavigate('scav_3d', { mode3d: 'network' }) : undefined}
      />

      {/* Register Entity & Propose Relationship */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
            Entity Register ({activeCase.entities.length})
          </h3>
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <input
              value={entityName}
              onChange={(e) => setEntityName(e.target.value)}
              placeholder="Person, company, institution..."
              className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as Entity['type'])}
              className="flex-1 sm:flex-none px-2.5 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              <option value="person">Person</option>
              <option value="organisation">Organisation</option>
              <option value="government">Government</option>
              <option value="company">Company</option>
              <option value="place">Place</option>
              <option value="other">Other</option>
            </select>
            <button
              onClick={() => {
                if (!entityName.trim()) return;
                onAddEntity(entityName.trim(), entityType);
                setEntityName('');
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md whitespace-nowrap"
            >
              Add
            </button>
          </div>
          {activeCase.entities.length > 0 && (
            <div className="max-h-44 overflow-y-auto divide-y divide-stone-100 dark:divide-zinc-800 text-xs pt-1">
              {activeCase.entities.map((ent) => (
                <div key={ent.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="font-medium text-stone-800 dark:text-zinc-200 truncate">
                    {ent.name}
                  </span>
                  <span className="text-stone-500 dark:text-zinc-400 capitalize shrink-0">
                    {ent.type}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
            Document Proposed Relationship
          </h3>
          <datalist id="entity-suggestions">
            {activeCase.entities.map((e) => (
              <option key={e.id} value={e.name} />
            ))}
          </datalist>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              list="entity-suggestions"
              value={relFrom}
              onChange={(e) => setRelFrom(e.target.value)}
              placeholder="Actor / Entity From"
              className="px-3 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <select
              value={relType}
              onChange={(e) => setRelType(e.target.value as RelationshipType)}
              className="px-3 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              {ALLOWED_RELATIONSHIPS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              list="entity-suggestions"
              value={relTo}
              onChange={(e) => setRelTo(e.target.value)}
              placeholder="Target / Entity To"
              className="px-3 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
              <span className="text-stone-500 dark:text-zinc-400">Starting link type:</span>
              <select
                value={relLevel}
                onChange={(e) =>
                  setRelLevel(Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6 | 7)
                }
                className="flex-1 min-w-0 sm:flex-none px-2.5 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {EVIDENCE_LEVEL_DEFINITIONS.map((lvl) => (
                  <option key={lvl.level} value={lvl.level}>
                    {lvl.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={() => {
                if (!relFrom.trim() || !relTo.trim() || norm(relFrom) === norm(relTo)) return;
                onAddEdge(relFrom.trim(), relType, relTo.trim(), relLevel);
                setRelFrom('');
                setRelTo('');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Proposed Claim
            </button>
          </div>
        </section>
      </div>

      {/* Relationship Review Ledger */}
      <section data-tutor="evidence-claims" className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg">
        <div className="p-4 border-b border-stone-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
            Relationship & Evidence Ledger ({filteredEdges.length})
          </h3>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-zinc-950 rounded-md">
            {(['all', 'proposed', 'contested', 'approved', 'rejected'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded capitalize whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                    : 'text-stone-600 dark:text-zinc-400'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {actionError && (
          <div className="mx-5 mt-4 p-3 border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 rounded-md text-xs text-red-800 dark:text-red-300">
            {actionError}
          </div>
        )}

        {filteredEdges.length === 0 ? (
          <div className="p-10 text-center text-xs text-stone-500 dark:text-zinc-400">
            No relationships in this status view. Extract statements from ingested sources or propose a relationship above.
          </div>
        ) : (
          <div className="divide-y divide-stone-200 dark:divide-zinc-800">
            {filteredEdges.map((edge) => {
              const pubs = distinctPublications(edge.src);
              const threeGrade = edgeThreeGrade(edge, pubs.size);
              const lvlDef = EVIDENCE_LEVEL_DEFINITIONS.find(
                (l) => l.level === edge.evidenceLevel
              );
              const showFormHere = activeFormEdge?.edgeId === edge.id;

              const speculativeSource = edge.src.some((s) => {
                const doc = activeCase.docs.find((d) => d.id === s.doc);
                return (
                  doc?.toneProfile?.certaintyLevel === 'speculative' ||
                  /\b(speculat|alleged|may|might|could|possible|rumor|rumour|unverified)\b/i.test(
                    s.quote || ''
                  )
                );
              });
              const gradeAllowed = canShowClaimGrade(edge);
              const supportGate = canMarkClaimSupported(edge);
              const isSpeculationFlag =
                (edge.st === 'proposed' && pubs.size < 2 && (!gradeAllowed || computeGrade(edge) <= 2)) ||
                speculativeSource;
              const competingDraft =
                competingDrafts[edge.id] !== undefined
                  ? competingDrafts[edge.id]
                  : edge.competingStory || '';

              return (
                <div key={edge.id} className="p-5 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs text-stone-500 dark:text-zinc-400 flex flex-wrap items-center gap-2">
                        <span className={STATUS_COLOR[edge.st]}>{threeGrade}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular font-semibold text-stone-800 dark:text-zinc-200">
                          {gradeAllowed
                            ? `Grade ${computeGrade(edge)}/7`
                            : 'Numeric Grade Hidden (Competing Story Required)'}
                        </span>
                        {isSpeculationFlag && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-800 dark:text-amber-300 font-semibold uppercase text-[10px]">
                              Speculation / Unverified
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {lvlDef?.label || 'Association'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {edge.src.length} supporting · {pubs.size} distinct pub(s) ·{' '}
                          {edge.contra.length} counter
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Primary reviewed: {edge.primaryReviewed ? 'Yes' : 'No'}
                        </span>
                        {edge.reviewedBy && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-stone-600 dark:text-zinc-300">
                              Signed by {edge.reviewedBy}
                              {edge.reviewedAt ? ` (${edge.reviewedAt.slice(0, 10)})` : ''}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                        {getEntityLabel(edge.from)}{' '}
                        <span className="font-mono-tabular text-xs font-medium text-blue-700 dark:text-blue-400 mx-1">
                          — {edge.rel} →
                        </span>{' '}
                        {getEntityLabel(edge.to)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          setFormError(null);
                          setActiveFormEdge({ edgeId: edge.id, isCounter: false });
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                      >
                        + Supporting
                      </button>
                      <button
                        onClick={() => {
                          setFormError(null);
                          setActiveFormEdge({ edgeId: edge.id, isCounter: true });
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                      >
                        + Counter-Evidence
                      </button>
                      <button
                        onClick={() => onTogglePrimaryReviewed(edge.id)}
                        className="px-2.5 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                      >
                        {edge.primaryReviewed ? 'Unmark Primary' : 'Mark Primary'}
                      </button>
                      <button
                        onClick={() => {
                          if (!supportGate.allowed) {
                            setActionError(supportGate.reason || 'Approval gate requirements not met.');
                            return;
                          }
                          const err = onSetEdgeStatus(edge.id, 'approved');
                          setActionError(err);
                        }}
                        title={supportGate.allowed ? 'Approve relationship' : supportGate.reason}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap border ${
                          supportGate.allowed
                            ? 'text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                            : 'text-stone-400 dark:text-zinc-500 border-stone-200 dark:border-zinc-800'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        onClick={() => {
                          const err = onSetEdgeStatus(edge.id, 'rejected');
                          setActionError(err);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 border border-red-300 dark:border-red-800 rounded-md hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>

                  {/* Competing Story Gate Editor */}
                  <div className="space-y-1.5 text-xs pt-2 border-t border-stone-100 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-zinc-400">
                      <span className="font-semibold text-stone-800 dark:text-zinc-200">
                        Competing story / alternative explanation (required before grade or approval)
                      </span>
                      {!supportGate.allowed && (
                        <span className="text-amber-700 dark:text-amber-400">
                          {supportGate.reason}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={competingDraft}
                        onChange={(e) =>
                          setCompetingDrafts((prev) => ({
                            ...prev,
                            [edge.id]: e.target.value,
                          }))
                        }
                        placeholder="Write the strongest competing explanation or innocent alternative..."
                        className="flex-1 px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateEdgeCompetingStory?.(edge.id, competingDraft.trim());
                          setActionError(null);
                        }}
                        className="px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 font-medium hover:bg-stone-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                      >
                        Save Competing Story
                      </button>
                    </div>
                  </div>

                  {/* Supporting Quotes */}
                  {edge.src.length > 0 && (
                    <div className="space-y-2">
                      {edge.src.map((s, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1"
                        >
                          <p className="text-xs text-stone-800 dark:text-zinc-200 italic leading-relaxed break-words">
                            "{s.quote}"
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                            <span>{s.publisher}</span>
                            <span aria-hidden="true">·</span>
                            <span>{s.ret}</span>
                            {typeof s.pageNumber === 'number' && s.pageNumber > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular font-semibold text-stone-700 dark:text-zinc-200">
                                  p. {s.pageNumber}
                                </span>
                              </>
                            )}
                            {s.date && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">{s.date}</span>
                              </>
                            )}
                            {isSafeHttpUrl(s.url) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <a
                                  href={s.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                                >
                                  Open source <ExternalLink className="w-3 h-3" />
                                </a>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Evidence Against (Counter-Evidence & Adjudication, or "none found") */}
                  {edge.contra.length === 0 ? (
                    <div className="px-3 py-2 rounded-md border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/60 text-xs text-stone-600 dark:text-zinc-400">
                      <span className="font-semibold text-stone-700 dark:text-zinc-300">
                        Evidence against:
                      </span>{' '}
                      none found (no counter-evidence recorded yet).
                    </div>
                  ) : (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                        Evidence against ({edge.contra.length})
                      </div>
                      {edge.contra.map((c, idx) => {
                        const noteKey = `${edge.id}_${idx}`;
                        const noteVal =
                          adjNotes[noteKey] !== undefined
                            ? adjNotes[noteKey]
                            : c.reviewNote || '';
                        return (
                          <div
                            key={c.id || idx}
                            className="p-3.5 border border-amber-300 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 rounded-md space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300">
                                <ShieldAlert className="w-3.5 h-3.5" />
                                Counter-Evidence {idx + 1} · {c.kind.replace('_', ' ')}
                              </span>
                              <span className="font-medium uppercase tracking-wide text-stone-700 dark:text-zinc-300">
                                Status: {c.status.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="text-stone-800 dark:text-zinc-200">
                              {c.quote || c.note || c.text}
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2 pt-1">
                              <input
                                value={noteVal}
                                onChange={(e) =>
                                  setAdjNotes((prev) => ({
                                    ...prev,
                                    [noteKey]: e.target.value,
                                  }))
                                }
                                placeholder="Adjudication note (required to resolve)..."
                                className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                              />
                              <div className="flex flex-wrap gap-1.5 shrink-0">
                                <button
                                  onClick={() => {
                                    if (!noteVal.trim()) return;
                                    onAdjudicateCounter(
                                      edge.id,
                                      idx,
                                      'contradicts',
                                      noteVal.trim()
                                    );
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md hover:bg-red-800 whitespace-nowrap"
                                >
                                  Contradicts
                                </button>
                                <button
                                  onClick={() => {
                                    if (!noteVal.trim()) return;
                                    onAdjudicateCounter(
                                      edge.id,
                                      idx,
                                      'supports_original',
                                      noteVal.trim()
                                    );
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap"
                                >
                                  Does Not Contradict
                                </button>
                                <button
                                  onClick={() => {
                                    if (!noteVal.trim()) return;
                                    onAdjudicateCounter(
                                      edge.id,
                                      idx,
                                      'inconclusive',
                                      noteVal.trim()
                                    );
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-md whitespace-nowrap"
                                >
                                  Inconclusive
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Inline Supporting / Counter Form */}
                  {showFormHere && (
                    <form
                      onSubmit={handleSaveEvidenceForm}
                      className="p-4 border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 rounded-md space-y-3 text-xs"
                    >
                      <div className="font-semibold text-stone-900 dark:text-zinc-100">
                        {activeFormEdge.isCounter
                          ? 'Attach Counter-Evidence Record'
                          : 'Attach Supporting Source Record'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          required
                          value={fTitle}
                          onChange={(e) => setFTitle(e.target.value)}
                          placeholder="Source title *"
                          className="px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                        />
                        <input
                          required
                          value={fPublisher}
                          onChange={(e) => setFPublisher(e.target.value)}
                          placeholder="Publisher identity *"
                          className="px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                        />
                        <input
                          type="url"
                          value={fUrl}
                          onChange={(e) => setFUrl(e.target.value)}
                          placeholder="Source URL"
                          className="px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          value={fDoi}
                          onChange={(e) => setFDoi(e.target.value)}
                          placeholder="DOI (optional)"
                          className="px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                        />
                        <input
                          type="date"
                          value={fDate}
                          onChange={(e) => setFDate(e.target.value)}
                          className="px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                        />
                        <select
                          value={fDepth}
                          onChange={(e) => setFDepth(e.target.value as RetrievalDepth)}
                          className="px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                        >
                          <option value="full">Full text / Primary</option>
                          <option value="abstract">Abstract</option>
                          <option value="snippet">Snippet</option>
                          <option value="headline">Headline</option>
                        </select>
                        {activeFormEdge.isCounter && (
                          <select
                            value={fKind}
                            onChange={(e) =>
                              setFKind(e.target.value as CounterEvidenceKind)
                            }
                            className="px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                          >
                            <option value="direct_denial">Direct denial</option>
                            <option value="incompatible_fact">Incompatible fact</option>
                            <option value="scope_difference">Different scope / time</option>
                            <option value="other">Other</option>
                          </select>
                        )}
                      </div>
                      <textarea
                        required
                        rows={2}
                        value={fQuote}
                        onChange={(e) => setFQuote(e.target.value)}
                        placeholder="Verbatim quotation (minimum 50 characters) *"
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                      />
                      <textarea
                        required
                        rows={3}
                        value={fText}
                        onChange={(e) => setFText(e.target.value)}
                        placeholder="Source excerpt containing the exact quotation *"
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                      />
                      {formError && (
                        <p className="text-red-700 dark:text-red-400">{formError}</p>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="px-3.5 py-1.5 font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
                        >
                          Save Record
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveFormEdge(null)}
                          className="px-3 py-1.5 border border-stone-300 dark:border-zinc-700 rounded-md whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>
      )}
    </div>
  );
};
