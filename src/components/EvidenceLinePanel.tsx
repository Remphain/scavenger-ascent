import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, Lock, Plus, Trash2 } from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import {
  canAssignSupportedGrade,
  canMarkDriverPossible,
  loadEvidenceLineState,
  logDecision,
  saveEvidenceLineState,
  SEVEN_DRIVERS,
  type ClaimKind,
  type CollapseType,
  type DriverEntry,
  type DriverKind,
  type EvidenceGradeLabel,
  type EvidenceLineClaim,
  type EvidenceLineState,
  type SqueezeThroughRecord,
} from '../lib/spine.ts';
import { isSafeHttpUrl, norm, uid } from '../lib/scav.ts';

interface EvidenceLinePanelProps {
  activeCase: InvestigationCase;
  onSyncFlagToCase?: (statement: string, grade: EvidenceGradeLabel, reason: string) => void;
}

const COLLAPSE_OPTIONS: CollapseType[] = [
  'report laundering',
  'research consensus',
  'funded pipeline',
  'thin reality',
];

const GRADE_OPTIONS: EvidenceGradeLabel[] = [
  'unproven (so far)',
  'disputed',
  'supported (multiple roots)',
];

export const EvidenceLinePanel: React.FC<EvidenceLinePanelProps> = ({
  activeCase,
  onSyncFlagToCase,
}) => {
  const [state, setState] = useState<EvidenceLineState>(() =>
    loadEvidenceLineState(activeCase.id)
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Step 0 actor form
  const [actorName, setActorName] = useState('');
  const [actorRole, setActorRole] = useState('');

  // Step 1 claim form
  const [claimText, setClaimText] = useState('');
  const [claimKind, setClaimKind] = useState<ClaimKind>('fact');
  const [claimSide, setClaimSide] = useState('');
  const [claimOrigin, setClaimOrigin] = useState('');
  const [claimDate, setClaimDate] = useState('');
  const [eventDate, setEventDate] = useState('');

  // Squeeze-through form
  const [sqWrapper, setSqWrapper] = useState('');
  const [sqConstruction, setSqConstruction] = useState('');
  const [sqBeneficiary, setSqBeneficiary] = useState('');
  const [sqCompeting, setSqCompeting] = useState('');

  useEffect(() => {
    setState(loadEvidenceLineState(activeCase.id));
  }, [activeCase.id]);

  const persist = (next: EvidenceLineState, logSummary?: string) => {
    setState(next);
    saveEvidenceLineState(activeCase.id, next);
    if (logSummary) logDecision('user', 'evidence_line', logSummary);
  };

  const addActor = () => {
    if (!actorName.trim()) return;
    const next: EvidenceLineState = {
      ...state,
      actors: [
        ...state.actors,
        {
          id: `act_${uid()}`,
          name: actorName.trim(),
          role: actorRole.trim() || 'Side not specified',
          datedFalseStatementsCheck: 'not-checked',
        },
      ],
    };
    persist(next, `Step 0: added actor/side "${actorName.trim()}"`);
    setActorName('');
    setActorRole('');
  };

  const addClaim = () => {
    if (!claimText.trim()) return;
    const rootList = claimOrigin
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const rootCount = new Set(rootList.map((r) => r.toLowerCase())).size;
    const pileUp = Boolean(claimDate && eventDate && claimDate === eventDate);

    const newClaim: EvidenceLineClaim = {
      id: `clm_${uid()}`,
      text: claimText.trim(),
      kind: claimKind,
      originRoot: rootList[0] || '',
      rootCount,
      verifiedOrigin: false,
      rootTraceRows: rootList.map((r) => ({
        id: `rt_${uid()}`,
        sourceTitle: r,
        originRoot: r,
        institution: 'not-checked',
        funder: 'not-checked',
        interest: 'not-checked',
        verified: false,
        date: claimDate || 'not-checked',
      })),
      collapseType: rootCount <= 1 ? 'thin reality' : 'report laundering',
      appearedDate: claimDate,
      eventDate,
      pileUpFlag: pileUp,
      side: claimSide.trim() || state.actors[0]?.name || 'Unassigned side',
      drivers: [],
      competingStory: '',
      grade: 'unproven (so far)',
      gradeReason:
        rootCount < 2
          ? `Only ${rootCount} origin root recorded — unproven (so far).`
          : 'Competing story required before grading.',
      datedFalseCheck: 'not-checked',
      critiqueNote: '',
      place: claimSide.trim() || 'Evidence Line',
    };

    persist(
      { ...state, claims: [newClaim, ...state.claims] },
      `Step 1: added ${claimKind} claim with ${rootCount} origin root(s)`
    );
    setClaimText('');
    setClaimOrigin('');
    setClaimDate('');
    setEventDate('');
  };

  const updateClaim = (id: string, patch: Partial<EvidenceLineClaim>, logText?: string) => {
    const nextClaims = state.claims.map((c) => (c.id === id ? { ...c, ...patch } : c));
    persist({ ...state, claims: nextClaims }, logText);
  };

  const addRootRow = (claim: EvidenceLineClaim, sourceTitle: string, originRoot: string) => {
    if (!sourceTitle.trim() && !originRoot.trim()) return;
    const rootVal = (originRoot || sourceTitle).trim();
    const rows = [
      ...claim.rootTraceRows,
      {
        id: `rt_${uid()}`,
        sourceTitle: (sourceTitle || rootVal).trim(),
        originRoot: rootVal,
        institution: 'not-checked',
        funder: 'not-checked',
        interest: 'not-checked',
        verified: false,
        date: claim.appearedDate || 'not-checked',
      },
    ];
    const distinctRoots = new Set(rows.map((r) => r.originRoot.toLowerCase().trim())).size;
    updateClaim(
      claim.id,
      {
        rootTraceRows: rows,
        rootCount: distinctRoots,
        originRoot: rows[0]?.originRoot || '',
      },
      `Step 3: added root trace row (${distinctRoots} distinct origin root(s))`
    );
  };

  const upsertDriver = (claim: EvidenceLineClaim, driver: DriverKind, patch: Partial<DriverEntry>) => {
    const existing = claim.drivers.find((d) => d.driver === driver);
    const merged: DriverEntry = existing
      ? { ...existing, ...patch }
      : {
          driver,
          side: claim.side,
          confirmEvidence: '',
          ruleOutEvidence: '',
          innocentExplanation: '',
          driverGrade: 'unproven (so far)',
          markedPossible: false,
          ...patch,
        };

    // Enforce UI rule: cannot mark possible driver until all 3 fields have content
    if (merged.markedPossible && !canMarkDriverPossible(merged)) {
      setNotice(
        `Cannot mark "${driver}" as possible driver until Confirm evidence, Rule-out evidence, and Plain innocent explanation all have content.`
      );
      merged.markedPossible = false;
    } else {
      setNotice(null);
    }

    const others = claim.drivers.filter((d) => d.driver !== driver);
    updateClaim(claim.id, { drivers: [...others, merged] });
  };

  const trySetGrade = (claim: EvidenceLineClaim, requested: EvidenceGradeLabel) => {
    if (!claim.competingStory.trim()) {
      setNotice('Blocked: write the strongest Competing Story (Step 7) before assigning a grade.');
      logDecision('app', 'evidence_line', 'Blocked grade change: missing competing story.');
      return;
    }
    if (requested === 'supported (multiple roots)') {
      const check = canAssignSupportedGrade(claim.rootCount, claim.competingStory);
      if (!check.allowed) {
        setNotice(check.reason);
        logDecision('app', 'evidence_line', check.reason);
        return;
      }
    }
    setNotice(null);
    const reason =
      requested === 'supported (multiple roots)'
        ? `Backed by ${claim.rootCount} distinct origin roots with competing story recorded.`
        : requested === 'disputed'
        ? 'Conflicting records or contested framing recorded.'
        : `Only ${claim.rootCount} origin root(s) verified so far — kept unproven (so far).`;
    updateClaim(claim.id, { grade: requested, gradeReason: reason }, `Step 6: graded claim "${requested}"`);
    onSyncFlagToCase?.(claim.text, requested, reason);
  };

  const addSqueeze = () => {
    if (!sqWrapper.trim() || !sqConstruction.trim() || !sqBeneficiary.trim()) {
      setNotice('Fill all three Squeeze-Through layers (public wrapper, construction, beneficiary).');
      return;
    }
    const rec: SqueezeThroughRecord = {
      id: `sq_${uid()}`,
      publicWrapper: sqWrapper.trim(),
      construction: sqConstruction.trim(),
      beneficiary: sqBeneficiary.trim(),
      draftingRecord: 'not-checked',
      moneyTrace: 'not-checked',
      asymmetry: 'not-checked',
      absenceOfOpenDebate: 'not-checked',
      competingStory: sqCompeting.trim(),
      status: 'pattern consistent',
    };
    persist(
      { ...state, squeezeRecords: [rec, ...state.squeezeRecords] },
      `Squeeze-Through recorded: "${rec.publicWrapper.slice(0, 48)}"`
    );
    setSqWrapper('');
    setSqConstruction('');
    setSqBeneficiary('');
    setSqCompeting('');
    setNotice(null);
  };

  return (
    <section className="space-y-6 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Evidence Line (runs before Critique)
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Fixed order: Step 0 Actors → 1 Claims → 2 Origin → 3 Independence &amp; Collapse Trace →
          4 Timing → 5 Interests / Hidden Drivers → 7 Competing Story → 6 Grade → Critique.
          Every output is a flag, never a verdict.
        </p>
      </div>

      {notice && (
        <div
          role="alert"
          className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="font-semibold underline shrink-0">
            OK
          </button>
        </div>
      )}

      {/* STEP 0: Enumerate Actors / Sides */}
      <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Step 0. Enumerate actors &amp; sides
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Apply every driver check and dated false-statement check equally to every side — including opponents, media, funders, and this app.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
          <input
            type="text"
            value={actorName}
            onChange={(e) => setActorName(e.target.value)}
            placeholder="Actor / organisation / side name"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <input
            type="text"
            value={actorRole}
            onChange={(e) => setActorRole(e.target.value)}
            placeholder="Role (proponent, opponent, media, funder...)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <button
            type="button"
            onClick={addActor}
            className="px-4 py-2 rounded-lg bg-[#2962FF] text-white text-xs font-semibold hover:bg-[#1E53E5] min-h-[44px] inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add side
          </button>
        </div>

        {state.actors.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2A2E39] text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Actor / Side</th>
                  <th className="py-2 pr-3 font-medium">Role</th>
                  <th className="py-2 pr-3 font-medium">Dated statements later proved false</th>
                  <th className="py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2A2E39]/60">
                {state.actors.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{a.name}</td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{a.role}</td>
                    <td className="py-2 pr-3">
                      <input
                        type="text"
                        value={a.datedFalseStatementsCheck}
                        onChange={(e) => {
                          const actors = state.actors.map((x) =>
                            x.id === a.id ? { ...x, datedFalseStatementsCheck: e.target.value } : x
                          );
                          persist({ ...state, actors });
                        }}
                        className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-transparent"
                      />
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          persist({ ...state, actors: state.actors.filter((x) => x.id !== a.id) })
                        }
                        aria-label={`Remove ${a.name}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add new claim (Step 1 + 2 + 4) */}
      <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#2A2E39]">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Steps 1–4. Add a claim to trace
        </h3>
        <textarea
          value={claimText}
          onChange={(e) => setClaimText(e.target.value)}
          placeholder="Paste one specific claim to test (split compound claims into separate lines)."
          className="w-full min-h-[72px] p-3 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722]"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <select
            value={claimKind}
            onChange={(e) => setClaimKind(e.target.value as ClaimKind)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          >
            <option value="fact">Fact claim</option>
            <option value="opinion">Opinion</option>
            <option value="prediction">Prediction</option>
          </select>
          <input
            type="text"
            value={claimSide}
            onChange={(e) => setClaimSide(e.target.value)}
            placeholder="Side / speaker"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <input
            type="text"
            value={claimOrigin}
            onChange={(e) => setClaimOrigin(e.target.value)}
            placeholder="First origin root(s), comma-separated"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <input
            type="date"
            value={claimDate}
            onChange={(e) => setClaimDate(e.target.value)}
            aria-label="Claim appearance date"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            aria-label="Event date"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
        </div>
        <button
          type="button"
          onClick={addClaim}
          className="px-4 py-2 rounded-lg bg-[#2962FF] text-white text-xs font-semibold hover:bg-[#1E53E5] min-h-[44px]"
        >
          Add claim to Evidence Line
        </button>
      </div>

      {/* Claim cards */}
      {state.claims.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 border-t border-slate-200 dark:border-[#2A2E39]">
          No Evidence Line claims recorded yet. Add your first claim above to unlock the root-trace table, collapse trace, hidden drivers, competing story, and enforced grading.
        </p>
      ) : (
        <div className="space-y-6 pt-4 border-t border-slate-200 dark:border-[#2A2E39]">
          {state.claims.map((claim) => {
            const singleSource = claim.rootCount <= 1;
            const supportedGate = canAssignSupportedGrade(claim.rootCount, claim.competingStory);
            const isSpeculativeClaim =
              claim.kind === 'prediction' ||
              (claim.grade === 'unproven (so far)' && claim.rootCount === 0);
            return (
              <article
                key={claim.id}
                className="pb-6 border-b border-slate-200 dark:border-[#2A2E39] last:border-0 last:pb-0 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular flex flex-wrap items-center gap-2">
                      <span>
                        {claim.kind} · {claim.side} · {claim.rootCount} origin root{claim.rootCount === 1 ? '' : 's'}
                        {singleSource ? ' · single-source flag' : ''}
                        {claim.pileUpFlag ? ' · timing pile-up flag' : ''}
                      </span>
                      {isSpeculativeClaim && (
                        <span className="px-2 py-0.5 rounded border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-semibold text-[10px] uppercase">
                          Speculation
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {claim.text}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      persist({ ...state, claims: state.claims.filter((x) => x.id !== claim.id) })
                    }
                    className="p-2 text-slate-400 hover:text-rose-600"
                    aria-label="Remove claim"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Step 3: Root-Trace Table + Collapse Trace */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Step 3. Root-trace table &amp; collapse trace
                    </span>
                    <select
                      value={claim.collapseType}
                      onChange={(e) =>
                        updateClaim(claim.id, { collapseType: e.target.value as CollapseType })
                      }
                      aria-label="Collapse classification"
                      className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722]"
                    >
                      {COLLAPSE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    Collapse: {claim.rootTraceRows.length} source(s) → {claim.rootCount} root(s) →{' '}
                    {new Set(claim.rootTraceRows.map((r) => r.institution).filter((x) => x && x !== 'not-checked')).size || 'not-checked'} institution(s) →{' '}
                    {new Set(claim.rootTraceRows.map((r) => r.funder).filter((x) => x && x !== 'not-checked')).size || 'not-checked'} funder(s) →{' '}
                    {claim.collapseType}
                  </div>
                  <RootTraceAdder onAdd={(src, root) => addRootRow(claim, src, root)} />
                  {claim.rootTraceRows.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-[#2A2E39] text-slate-500 dark:text-slate-400">
                            <th className="py-1.5 pr-2 font-medium">Source</th>
                            <th className="py-1.5 pr-2 font-medium">Origin root</th>
                            <th className="py-1.5 pr-2 font-medium">Institution</th>
                            <th className="py-1.5 pr-2 font-medium">Funder</th>
                            <th className="py-1.5 pr-2 font-medium">Verified</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#2A2E39]/60">
                          {claim.rootTraceRows.map((r) => {
                            const matchedDoc = activeCase.docs.find(
                              (d) =>
                                norm(d.title) === norm(r.sourceTitle) ||
                                (r.originRoot && norm(d.provider).includes(norm(r.originRoot)))
                            );
                            const rowUrl = isSafeHttpUrl(r.url)
                              ? r.url
                              : isSafeHttpUrl(matchedDoc?.url)
                              ? matchedDoc!.url
                              : '';
                            return (
                            <tr key={r.id}>
                              <td className="py-1.5 pr-2">
                                {rowUrl ? (
                                  <a
                                    href={rowUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-blue-700 dark:text-cyan-300 hover:underline"
                                  >
                                    {r.sourceTitle}
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ) : (
                                  r.sourceTitle
                                )}
                              </td>
                              <td className="py-1.5 pr-2 font-mono-tabular">{r.originRoot}</td>
                              <td className="py-1.5 pr-2">
                                <input
                                  type="text"
                                  value={r.institution}
                                  onChange={(e) => {
                                    const rows = claim.rootTraceRows.map((x) =>
                                      x.id === r.id ? { ...x, institution: e.target.value } : x
                                    );
                                    updateClaim(claim.id, { rootTraceRows: rows });
                                  }}
                                  className="w-28 px-1.5 py-0.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-transparent"
                                />
                              </td>
                              <td className="py-1.5 pr-2">
                                <input
                                  type="text"
                                  value={r.funder}
                                  onChange={(e) => {
                                    const rows = claim.rootTraceRows.map((x) =>
                                      x.id === r.id ? { ...x, funder: e.target.value } : x
                                    );
                                    updateClaim(claim.id, { rootTraceRows: rows });
                                  }}
                                  className="w-28 px-1.5 py-0.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-transparent"
                                />
                              </td>
                              <td className="py-1.5">
                                <label className="inline-flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={r.verified}
                                    onChange={(e) => {
                                      const rows = claim.rootTraceRows.map((x) =>
                                        x.id === r.id ? { ...x, verified: e.target.checked } : x
                                      );
                                      updateClaim(claim.id, {
                                        rootTraceRows: rows,
                                        verifiedOrigin: rows.some((x) => x.verified),
                                      });
                                    }}
                                  />
                                  <span>{r.verified ? 'yes' : 'not-checked'}</span>
                                </label>
                              </td>
                            </tr>
                          );})}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Step 4 & Step 7 side by side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Step 4. Timing vs event (order of appearance only)
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      Claim appeared: {claim.appearedDate || 'not-checked'} · Event date: {claim.eventDate || 'not-checked'}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Step 7. Evidence against / Strongest competing story (required before grade)
                    </label>
                    <textarea
                      value={claim.competingStory}
                      onChange={(e) => updateClaim(claim.id, { competingStory: e.target.value })}
                      placeholder="Write the strongest counter-evidence or plain alternative explanation..."
                      className="w-full min-h-[64px] p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722]"
                    />
                    {!claim.competingStory.trim() && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Evidence against: none found or recorded yet.
                      </p>
                    )}
                  </div>
                </div>

                {/* Step 5: Hidden Drivers (7 drivers, same weight, enforced fields) */}
                <details className="border border-slate-200 dark:border-[#2A2E39] rounded-lg p-3 space-y-3">
                  <summary className="text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer min-h-[28px] flex items-center justify-between">
                    <span>
                      Step 5. Interests &amp; Hidden Drivers ({claim.drivers.filter((d) => d.markedPossible).length} marked possible)
                    </span>
                    <span className="text-[11px] font-normal text-slate-500">context only, never proof</span>
                  </summary>
                  <div className="space-y-3 pt-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Same-weight checklist for &ldquo;{claim.side}&rdquo;. You cannot label a driver &ldquo;possible driver&rdquo; until Confirm, Rule-out, and Plain innocent explanation all have content.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {SEVEN_DRIVERS.map((dk) => {
                        const entry = claim.drivers.find((d) => d.driver === dk) || {
                          driver: dk,
                          side: claim.side,
                          confirmEvidence: '',
                          ruleOutEvidence: '',
                          innocentExplanation: '',
                          driverGrade: 'unproven (so far)' as EvidenceGradeLabel,
                          markedPossible: false,
                        };
                        const ready = canMarkDriverPossible(entry);
                        return (
                          <div
                            key={dk}
                            className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-1.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">{dk}</span>
                              <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={entry.markedPossible}
                                  onChange={(e) =>
                                    upsertDriver(claim, dk, { markedPossible: e.target.checked })
                                  }
                                />
                                <span>{entry.markedPossible ? 'possible driver' : ready ? 'ready' : 'locked'}</span>
                              </label>
                            </div>
                            <input
                              type="text"
                              value={entry.confirmEvidence}
                              onChange={(e) => upsertDriver(claim, dk, { confirmEvidence: e.target.value })}
                              placeholder="Confirm evidence..."
                              className="w-full px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1E222D]"
                            />
                            <input
                              type="text"
                              value={entry.ruleOutEvidence}
                              onChange={(e) => upsertDriver(claim, dk, { ruleOutEvidence: e.target.value })}
                              placeholder="Rule-out evidence..."
                              className="w-full px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1E222D]"
                            />
                            <input
                              type="text"
                              value={entry.innocentExplanation}
                              onChange={(e) => upsertDriver(claim, dk, { innocentExplanation: e.target.value })}
                              placeholder="Plain innocent explanation (same detail)..."
                              className="w-full px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1E222D]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>

                {/* Step 6: Grade (enforced) + Critique */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Step 6. Flag grade (never &ldquo;proven&rdquo;)
                    </span>
                    {!claim.competingStory.trim() && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-rose-700 dark:text-rose-300">
                        <Lock className="w-3.5 h-3.5" />
                        Write Competing Story first
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {GRADE_OPTIONS.map((g) => {
                      const active = claim.grade === g;
                      const blocked = g === 'supported (multiple roots)' && !supportedGate.allowed;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => trySetGrade(claim, g)}
                          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF] dark:text-[#60A5FA] font-semibold'
                              : blocked
                              ? 'border-dashed border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                              : 'border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF]'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {claim.competingStory.trim() ? claim.gradeReason : 'Grade hidden until Step 7 Competing Story is filled.'}
                  </p>
                </div>

                {/* Critique (runs AFTER Evidence Line) */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                    Critique (challenges grade, competing story &amp; dated false statements)
                  </label>
                  <input
                    type="text"
                    value={claim.critiqueNote}
                    onChange={(e) => updateClaim(claim.id, { critiqueNote: e.target.value })}
                    placeholder="What could break this grade or competing story? What document is still missing?"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[40px]"
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Squeeze-Through 3-Layer Section (Section 8) */}
      <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#2A2E39]">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Squeeze-Through tracker (3 layers)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track public wrapper → construction (clause/zoning/exemption) → beneficiary. Outcome alone never proves intent.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <input
            type="text"
            value={sqWrapper}
            onChange={(e) => setSqWrapper(e.target.value)}
            placeholder="Layer 1: Public wrapper (speech, press release, headline)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <input
            type="text"
            value={sqConstruction}
            onChange={(e) => setSqConstruction(e.target.value)}
            placeholder="Layer 2: Construction (clause, schedule, exemption, briefing)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <input
            type="text"
            value={sqBeneficiary}
            onChange={(e) => setSqBeneficiary(e.target.value)}
            placeholder="Layer 3: Beneficiary (contract, land, licence, relief)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <input
            type="text"
            value={sqCompeting}
            onChange={(e) => setSqCompeting(e.target.value)}
            placeholder="Competing story (public benefit real, standard drafting)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
        </div>
        <button
          type="button"
          onClick={addSqueeze}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-[#2962FF] min-h-[44px]"
        >
          Save Squeeze-Through record
        </button>

        {state.squeezeRecords.length > 0 && (
          <div className="space-y-2">
            {state.squeezeRecords.map((sq) => (
              <div
                key={sq.id}
                className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] text-xs space-y-1"
              >
                <div className="font-semibold text-slate-900 dark:text-white">
                  {sq.publicWrapper} → {sq.construction} → {sq.beneficiary}
                </div>
                <div className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                  Status: {sq.status} · Drafting record: {sq.draftingRecord} · Money trace: {sq.moneyTrace} · Asymmetry: {sq.asymmetry} · Debate gap: {sq.absenceOfOpenDebate}
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Competing story: {sq.competingStory || 'not-checked'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

const RootTraceAdder: React.FC<{ onAdd: (source: string, root: string) => void }> = ({ onAdd }) => {
  const [src, setSrc] = useState('');
  const [root, setRoot] = useState('');
  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <input
        type="text"
        value={src}
        onChange={(e) => setSrc(e.target.value)}
        placeholder="Article / document title"
        className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-transparent min-h-[38px]"
      />
      <input
        type="text"
        value={root}
        onChange={(e) => setRoot(e.target.value)}
        placeholder="Origin root (first source)"
        className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-transparent min-h-[38px]"
      />
      <button
        type="button"
        onClick={() => {
          onAdd(src, root);
          setSrc('');
          setRoot('');
        }}
        className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-[#2962FF] min-h-[38px]"
      >
        Add root row
      </button>
    </div>
  );
};
