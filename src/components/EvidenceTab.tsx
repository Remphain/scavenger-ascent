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
} from '../types/investigation.ts';
import {
  ALLOWED_RELATIONSHIPS,
  EVIDENCE_LEVEL_DEFINITIONS,
  computeGrade,
  distinctPublications,
  norm,
} from '../lib/scav.ts';
import { RelationshipGraphView } from './RelationshipGraphView.tsx';

interface EvidenceTabProps {
  activeCase: InvestigationCase;
  onAddEntity: (name: string, type: Entity['type']) => void;
  onAddEdge: (from: string, rel: RelationshipType, to: string, level: 1 | 2 | 3 | 4 | 5 | 6 | 7) => void;
  onTogglePrimaryReviewed: (edgeId: string) => void;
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
}

const STATUS_TEXT: Record<Edge['st'], string> = {
  proposed: 'Proposed lead',
  contested: 'Contested',
  approved: 'Verified & approved',
  rejected: 'Rejected',
};

const STATUS_COLOR: Record<Edge['st'], string> = {
  proposed: 'text-stone-600 dark:text-zinc-400',
  contested: 'text-amber-700 dark:text-amber-400 font-semibold',
  approved: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  rejected: 'text-red-700 dark:text-red-400 font-semibold',
};

export const EvidenceTab: React.FC<EvidenceTabProps> = ({
  activeCase,
  onAddEntity,
  onAddEdge,
  onTogglePrimaryReviewed,
  onSetEdgeStatus,
  onAddSourceOrCounter,
  onAdjudicateCounter,
}) => {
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
    <div className="space-y-8">
      {/* Epistemic Notice */}
      <details className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg group">
        <summary className="flex items-center justify-between text-sm font-semibold text-stone-900 dark:text-zinc-100 cursor-pointer select-none">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Association Verification & 1–7 Mechanical Evidence Grading
          </div>
          <span className="text-xs text-stone-500 font-normal group-open:hidden">[Expand]</span>
          <span className="text-xs text-stone-500 font-normal hidden group-open:inline">[Collapse]</span>
        </summary>
        <p className="mt-3 text-xs text-stone-600 dark:text-zinc-300 leading-relaxed pt-3 border-t border-stone-100 dark:border-zinc-800">
          The 1–7 grade measures source depth, distinct publication identities (syndicated duplicates collapsed), primary-source review, and whether counter-evidence exists. It is not a probability of truth. Claims cannot be approved without supporting verbatim evidence and adjudicated counter-evidence.
        </p>
      </details>

      {/* Interactive Relationship Network Visualization */}
      <RelationshipGraphView activeCase={activeCase} />

      {/* Register Entity & Propose Relationship */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
            Entity Register ({activeCase.entities.length})
          </h3>
          <div className="flex gap-2">
            <input
              value={entityName}
              onChange={(e) => setEntityName(e.target.value)}
              placeholder="Person, company, institution..."
              className="flex-1 px-3 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as Entity['type'])}
              className="px-2.5 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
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
            <div className="flex items-center gap-2 text-xs">
              <span className="text-stone-500 dark:text-zinc-400">SCAV Evidence Level:</span>
              <select
                value={relLevel}
                onChange={(e) =>
                  setRelLevel(Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6 | 7)
                }
                className="px-2.5 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {EVIDENCE_LEVEL_DEFINITIONS.map((lvl) => (
                  <option key={lvl.level} value={lvl.level}>
                    Level {lvl.level} — {lvl.label}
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
      <section className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg">
        <div className="p-4 border-b border-stone-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
            Relationship & Evidence Ledger ({filteredEdges.length})
          </h3>
          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-zinc-950 rounded-md">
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
              const grade = computeGrade(edge);
              const pubs = distinctPublications(edge.src);
              const lvlDef = EVIDENCE_LEVEL_DEFINITIONS.find(
                (l) => l.level === edge.evidenceLevel
              );
              const showFormHere = activeFormEdge?.edgeId === edge.id;

              return (
                <div key={edge.id} className="p-5 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs text-stone-500 dark:text-zinc-400 flex flex-wrap items-center gap-2">
                        <span className={STATUS_COLOR[edge.st]}>{STATUS_TEXT[edge.st]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular font-semibold text-stone-800 dark:text-zinc-200">
                          Grade {grade}/7
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Level {edge.evidenceLevel} ({lvlDef?.label || 'Association'})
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
                          const err = onSetEdgeStatus(edge.id, 'approved');
                          setActionError(err);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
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

                  {/* Supporting Quotes */}
                  {edge.src.length > 0 && (
                    <div className="space-y-2">
                      {edge.src.map((s, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1"
                        >
                          <p className="text-xs text-stone-800 dark:text-zinc-200 italic leading-relaxed">
                            "{s.quote}"
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                            <span>{s.publisher}</span>
                            <span aria-hidden="true">·</span>
                            <span>{s.ret}</span>
                            {s.date && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">{s.date}</span>
                              </>
                            )}
                            {s.url && (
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

                  {/* Counter-Evidence & Adjudication */}
                  {edge.contra.length > 0 && (
                    <div className="space-y-2 pt-1">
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
  );
};
