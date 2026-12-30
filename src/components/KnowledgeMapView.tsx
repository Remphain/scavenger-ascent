import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ExternalLink,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  CounterEvidenceKind,
  CounterEvidenceStatus,
  Edge,
  InvestigationCase,
  RelationshipType,
  RetrievalDepth,
  TabKey,
} from '../types/investigation.ts';
import {
  computeGrade,
  computePubKey,
  distinctPublications,
  isSafeHttpUrl,
  RETRIEVAL_DEPTH_WEIGHT,
  uid,
} from '../lib/scav.ts';
import {
  IRAN_CUBA_CLARITY_CLAIMS,
  type ClarityClaimRecord,
} from '../data/iranCubaClarityDossier.ts';

const SANDBOX_STORAGE_KEY = 'scav_clarity_map_sandbox_v1';
const IRAN_CUBA_STORAGE_KEY = 'scav_clarity_map_iran_cuba_v1';

interface SandboxSource {
  id: string;
  title: string;
  url: string;
  publisher: string;
  date: string;
  ret: RetrievalDepth;
  quote: string;
}

interface SandboxCounter {
  id: string;
  title: string;
  url: string;
  publisher: string;
  date: string;
  kind: CounterEvidenceKind;
  quote: string;
  status: CounterEvidenceStatus;
  reviewNote: string;
}

interface SandboxClaim {
  id: string;
  question: string;
  statement: string;
  isTemplateExample?: boolean;
  primaryReviewed: boolean;
  sources: SandboxSource[];
  counters: SandboxCounter[];
  openUnknowns: string[];
  updatedAt: string;
}

const DEFAULT_SANDBOX_CLAIMS: SandboxClaim[] = [
  {
    id: 'template_claim_1',
    question: 'Does a clear paper trail support the main claim—and what would disprove it?',
    statement: 'Template claim: Replace this sentence with one specific, testable statement you want to check.',
    isTemplateExample: true,
    primaryReviewed: false,
    sources: [
      {
        id: 'tpl_src_1',
        title: 'Example primary record slot (replace with your source title)',
        url: '',
        publisher: 'Original document / publisher',
        date: '',
        ret: 'full',
        quote: 'Paste the exact verbatim sentence from the original document here so any reader can verify it word-for-word.',
      },
    ],
    counters: [
      {
        id: 'tpl_ctr_1',
        title: 'Strongest counter-argument or conflicting record',
        url: '',
        publisher: 'Opposing or independent record',
        date: '',
        kind: 'incompatible_fact',
        quote: 'Write the strongest evidence or explanation that challenges the claim—steel-manned, not dismissed.',
        status: 'unreviewed',
        reviewNote: 'Still needs comparison against the primary record.',
      },
    ],
    openUnknowns: [
      'Original signed record or raw dataset has not yet been inspected directly.',
      'A second independent publication has not confirmed the same underlying fact.',
    ],
    updatedAt: new Date().toISOString(),
  },
];

function loadSandboxClaims(): SandboxClaim[] {
  try {
    const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to clean template
  }
  return DEFAULT_SANDBOX_CLAIMS;
}

function saveSandboxClaims(claims: SandboxClaim[]) {
  try {
    localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(claims));
  } catch {
    // Ignore storage quota issues quietly
  }
}

function loadIranCubaClaims(): ClarityClaimRecord[] {
  try {
    const raw = localStorage.getItem(IRAN_CUBA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to curated dossier
  }
  return IRAN_CUBA_CLARITY_CLAIMS;
}

function saveIranCubaClaims(claims: ClarityClaimRecord[]) {
  try {
    localStorage.setItem(IRAN_CUBA_STORAGE_KEY, JSON.stringify(claims));
  } catch {
    // Ignore storage quota issues quietly
  }
}

const REL_LABELS: Record<RelationshipType, string> = {
  employed_by: 'was employed by',
  director_of: 'served as director of',
  donated_to: 'donated to',
  funded: 'funded',
  met_with: 'met with',
  board_member: 'sat on the board of',
  contracted: 'contracted with',
  lobbied: 'lobbied',
  advised: 'advised',
  owned: 'owned a stake in',
  member_of: 'was a member of',
  spoke_at: 'spoke at',
};

const DEPTH_LABELS: Record<RetrievalDepth, string> = {
  full: 'Full document',
  abstract: 'Abstract / summary',
  snippet: 'Short excerpt',
  headline: 'Headline only',
};

const COUNTER_KIND_LABELS: Record<CounterEvidenceKind, string> = {
  direct_denial: 'Direct denial',
  incompatible_fact: 'Incompatible fact',
  scope_difference: 'Scope difference',
  other: 'Alternative reading',
};

const COUNTER_STATUS_LABELS: Record<CounterEvidenceStatus, string> = {
  unreviewed: 'Unreviewed',
  contradicts: 'Contradicts claim',
  supports_original: 'Does not refute',
  inconclusive: 'Inconclusive',
};

function describeConfidenceBand(
  grade: number,
  sourceCount: number,
  hasActiveCounter: boolean
): { heading: string; explanation: string } {
  if (sourceCount === 0) {
    return {
      heading: 'No evidence attached yet',
      explanation: 'Treat this purely as an open question until a verifiable source is added.',
    };
  }
  if (hasActiveCounter) {
    return {
      heading: 'Contested',
      explanation:
        'Unresolved or contradicting counter-evidence is present. Do not treat this claim as settled until both sides are inspected.',
    };
  }
  if (grade <= 2) {
    return {
      heading: 'Tentative lead',
      explanation:
        'Backed only by a single shallow or unreviewed source. Useful as a starting point, not a conclusion.',
    };
  }
  if (grade <= 4) {
    return {
      heading: 'Supported, but narrow',
      explanation:
        'Some real documentary basis exists, though independent corroboration or primary-source review is still incomplete.',
    };
  }
  if (grade === 5) {
    return {
      heading: 'Moderately corroborated',
      explanation:
        'Multiple distinct details support the claim, with space remaining for independent primary confirmation.',
    };
  }
  return {
    heading: 'Strongly corroborated record',
    explanation:
      'Backed by deep, independent publications with primary-source review and no unresolved contradictions on file.',
  };
}

export interface KnowledgeMapViewProps {
  activeCase: InvestigationCase | null;
  onNavigate: (tab: TabKey) => void;
  onTogglePrimaryReviewed?: (edgeId: string) => void;
  onAdjudicateCounter?: (
    edgeId: string,
    contraId: string,
    status: CounterEvidenceStatus,
    note: string
  ) => void;
  onAddSourceOrCounter?: (
    edgeId: string,
    mode: 'src' | 'contra',
    payload: {
      title: string;
      url: string;
      publisher: string;
      date: string;
      ret?: RetrievalDepth;
      quote: string;
      kind?: CounterEvidenceKind;
    }
  ) => void;
  onAddKillCondition?: (text: string) => void;
}

export function KnowledgeMapView({
  activeCase,
  onNavigate,
  onTogglePrimaryReviewed,
  onAdjudicateCounter,
  onAddSourceOrCounter,
  onAddKillCondition,
}: KnowledgeMapViewProps) {
  const [mode, setMode] = useState<'iran_cuba' | 'case' | 'sandbox'>('iran_cuba');
  const [selectedEdgeId, setSelectedEdgeId] = useState<string>('');
  const [iranCubaClaims, setIranCubaClaims] = useState<ClarityClaimRecord[]>(() =>
    loadIranCubaClaims()
  );
  const [selectedIranCubaId, setSelectedIranCubaId] = useState<string>(
    () => loadIranCubaClaims()[0]?.id || IRAN_CUBA_CLARITY_CLAIMS[0].id
  );
  const [sandboxClaims, setSandboxClaims] = useState<SandboxClaim[]>(() => loadSandboxClaims());
  const [selectedSandboxId, setSelectedSandboxId] = useState<string>(
    () => loadSandboxClaims()[0]?.id || DEFAULT_SANDBOX_CLAIMS[0].id
  );

  // Composer drawers (quiet inline forms)
  const [addingKind, setAddingKind] = useState<'none' | 'source' | 'counter' | 'unknown' | 'claim'>('none');
  const [srcTitle, setSrcTitle] = useState('');
  const [srcPublisher, setSrcPublisher] = useState('');
  const [srcUrl, setSrcUrl] = useState('');
  const [srcDate, setSrcDate] = useState('');
  const [srcDepth, setSrcDepth] = useState<RetrievalDepth>('full');
  const [srcQuote, setSrcQuote] = useState('');
  const [ctrKind, setCtrKind] = useState<CounterEvidenceKind>('incompatible_fact');
  const [unknownDraft, setUnknownDraft] = useState('');
  const [newClaimQuestion, setNewClaimQuestion] = useState('');
  const [newClaimStatement, setNewClaimStatement] = useState('');

  useEffect(() => {
    saveSandboxClaims(sandboxClaims);
  }, [sandboxClaims]);

  useEffect(() => {
    saveIranCubaClaims(iranCubaClaims);
  }, [iranCubaClaims]);

  useEffect(() => {
    if (activeCase && activeCase.edges.length > 0) {
      setSelectedEdgeId((prev) =>
        activeCase.edges.some((e) => e.id === prev) ? prev : activeCase.edges[0].id
      );
    }
  }, [activeCase]);

  const entityName = (id: string) =>
    activeCase?.entities.find((e) => e.id === id)?.name || id;

  const activeEdge: Edge | null = useMemo(() => {
    if (!activeCase || activeCase.edges.length === 0) return null;
    return activeCase.edges.find((e) => e.id === selectedEdgeId) || activeCase.edges[0];
  }, [activeCase, selectedEdgeId]);

  const activeLocalList = mode === 'iran_cuba' ? iranCubaClaims : sandboxClaims;
  const activeLocalId = mode === 'iran_cuba' ? selectedIranCubaId : selectedSandboxId;
  const updateActiveLocalList = (updater: (prev: SandboxClaim[]) => SandboxClaim[]) => {
    if (mode === 'iran_cuba') setIranCubaClaims(updater);
    else setSandboxClaims(updater);
  };

  const activeSandbox: SandboxClaim = useMemo(() => {
    return (
      activeLocalList.find((c) => c.id === activeLocalId) ||
      activeLocalList[0] ||
      DEFAULT_SANDBOX_CLAIMS[0]
    );
  }, [activeLocalList, activeLocalId]);

  const isCaseView = mode === 'case' && activeEdge !== null;

  // Normalize active view data into one calm structure
  const viewData = useMemo(() => {
    if (isCaseView && activeEdge) {
      const pubSet = distinctPublications(activeEdge.src || []);
      const grade = computeGrade(activeEdge);
      const bestDepthWeight = activeEdge.src.length
        ? Math.max(...activeEdge.src.map((s) => RETRIEVAL_DEPTH_WEIGHT[s.ret] ?? 0))
        : 0;
      const hasUnresolvedCounter = (activeEdge.contra || []).some(
        (c) => c.status === 'unreviewed' || c.status === 'contradicts'
      );
      return {
        id: activeEdge.id,
        question: activeCase?.question || 'Active investigation',
        statement: `${entityName(activeEdge.from)} ${REL_LABELS[activeEdge.rel] || activeEdge.rel} ${entityName(activeEdge.to)}.`,
        isTemplateExample: false,
        statusLabel:
          activeEdge.st === 'approved'
            ? 'Reviewed & accepted'
            : activeEdge.st === 'contested'
              ? 'Contested'
              : activeEdge.st === 'rejected'
                ? 'Rejected'
                : 'Proposed',
        primaryReviewed: activeEdge.primaryReviewed,
        grade,
        pubCount: pubSet.size,
        totalExcerptCount: activeEdge.src.length,
        bestDepthWeight,
        hasUnresolvedCounter,
        sources: activeEdge.src.map((s, idx) => ({
          id: s.id || `${activeEdge.id}-src-${idx}`,
          title: s.title,
          url: s.url,
          publisher: s.publisher || 'Unknown publisher',
          date: s.date || '',
          ret: s.ret,
          quote: s.quote || s.text || '',
        })),
        counters: (activeEdge.contra || []).map((c) => ({
          id: c.id,
          title: c.title,
          url: c.url,
          publisher: c.publisher || 'Unknown publisher',
          date: c.date || '',
          kind: c.kind,
          quote: c.quote || c.text || c.note || '',
          status: c.status,
          reviewNote: c.reviewNote || '',
        })),
        openUnknowns: activeCase?.killConditions || [],
      };
    }

    const mappedSrc = activeSandbox.sources.map((s) => ({
      title: s.title,
      url: s.url,
      publisher: s.publisher,
      pubKey: computePubKey({ title: s.title, url: s.url, date: s.date }),
      ret: s.ret,
      quote: s.quote,
      text: s.quote,
      date: s.date,
    }));
    const mappedContra = activeSandbox.counters.map((c) => ({
      id: c.id,
      title: c.title,
      url: c.url,
      publisher: c.publisher,
      quote: c.quote,
      text: c.quote,
      kind: c.kind,
      status: c.status,
      reviewNote: c.reviewNote,
    }));
    const pubSet = distinctPublications(mappedSrc);
    const grade = computeGrade({
      src: mappedSrc,
      primaryReviewed: activeSandbox.primaryReviewed,
      contra: mappedContra,
    });
    const bestDepthWeight = activeSandbox.sources.length
      ? Math.max(...activeSandbox.sources.map((s) => RETRIEVAL_DEPTH_WEIGHT[s.ret] ?? 0))
      : 0;
    const hasUnresolvedCounter = activeSandbox.counters.some(
      (c) => c.status === 'unreviewed' || c.status === 'contradicts'
    );

    return {
      id: activeSandbox.id,
      question: activeSandbox.question,
      statement: activeSandbox.statement,
      isTemplateExample: Boolean(activeSandbox.isTemplateExample),
      statusLabel: hasUnresolvedCounter
        ? 'Contested'
        : mode === 'iran_cuba'
          ? 'Reviewed summary · primary docs pending'
          : 'Sandbox draft',
      primaryReviewed: activeSandbox.primaryReviewed,
      grade,
      pubCount: pubSet.size,
      totalExcerptCount: activeSandbox.sources.length,
      bestDepthWeight,
      hasUnresolvedCounter,
      sources: activeSandbox.sources,
      counters: activeSandbox.counters,
      openUnknowns: activeSandbox.openUnknowns,
    };
  }, [activeCase, activeEdge, activeSandbox, isCaseView, mode]);

  const confidence = describeConfidenceBand(
    viewData.grade,
    viewData.totalExcerptCount,
    viewData.hasUnresolvedCounter
  );

  const resetForms = () => {
    setSrcTitle('');
    setSrcPublisher('');
    setSrcUrl('');
    setSrcDate('');
    setSrcQuote('');
    setSrcDepth('full');
    setUnknownDraft('');
    setNewClaimQuestion('');
    setNewClaimStatement('');
    setAddingKind('none');
  };

  const handleSaveSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcTitle.trim() || !srcQuote.trim()) return;
    if (isCaseView && activeEdge && onAddSourceOrCounter) {
      onAddSourceOrCounter(activeEdge.id, 'src', {
        title: srcTitle.trim(),
        publisher: srcPublisher.trim() || 'Independent source',
        url: srcUrl.trim(),
        date: srcDate.trim(),
        ret: srcDepth,
        quote: srcQuote.trim(),
      });
    } else {
      const next: SandboxSource = {
        id: 'src_' + uid(),
        title: srcTitle.trim(),
        publisher: srcPublisher.trim() || 'Independent source',
        url: srcUrl.trim(),
        date: srcDate.trim(),
        ret: srcDepth,
        quote: srcQuote.trim(),
      };
      updateActiveLocalList((prev) =>
        prev.map((c) =>
          c.id === activeSandbox.id
            ? { ...c, isTemplateExample: false, sources: [...c.sources, next], updatedAt: new Date().toISOString() }
            : c
        )
      );
    }
    resetForms();
  };

  const handleSaveCounter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcTitle.trim() || !srcQuote.trim()) return;
    if (isCaseView && activeEdge && onAddSourceOrCounter) {
      onAddSourceOrCounter(activeEdge.id, 'contra', {
        title: srcTitle.trim(),
        publisher: srcPublisher.trim() || 'Counter-source',
        url: srcUrl.trim(),
        date: srcDate.trim(),
        quote: srcQuote.trim(),
        kind: ctrKind,
      });
    } else {
      const next: SandboxCounter = {
        id: 'ctr_' + uid(),
        title: srcTitle.trim(),
        publisher: srcPublisher.trim() || 'Counter-source',
        url: srcUrl.trim(),
        date: srcDate.trim(),
        kind: ctrKind,
        quote: srcQuote.trim(),
        status: 'unreviewed',
        reviewNote: '',
      };
      updateActiveLocalList((prev) =>
        prev.map((c) =>
          c.id === activeSandbox.id
            ? { ...c, isTemplateExample: false, counters: [...c.counters, next], updatedAt: new Date().toISOString() }
            : c
        )
      );
    }
    resetForms();
  };

  const handleSaveUnknown = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = unknownDraft.trim();
    if (!cleaned) return;
    if (isCaseView && onAddKillCondition) {
      onAddKillCondition(cleaned);
    } else {
      updateActiveLocalList((prev) =>
        prev.map((c) =>
          c.id === activeSandbox.id
            ? { ...c, openUnknowns: [...c.openUnknowns, cleaned], updatedAt: new Date().toISOString() }
            : c
        )
      );
    }
    resetForms();
  };

  const handleCreateSandboxClaim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClaimStatement.trim()) return;
    const created: SandboxClaim = {
      id: 'claim_' + uid(),
      question: newClaimQuestion.trim() || 'Open claim check',
      statement: newClaimStatement.trim(),
      isTemplateExample: false,
      primaryReviewed: false,
      sources: [],
      counters: [],
      openUnknowns: [],
      updatedAt: new Date().toISOString(),
    };
    setSandboxClaims((prev) => [created, ...prev]);
    setSelectedSandboxId(created.id);
    setMode('sandbox');
    resetForms();
  };

  const handleTogglePrimary = () => {
    if (isCaseView && activeEdge && onTogglePrimaryReviewed) {
      onTogglePrimaryReviewed(activeEdge.id);
    } else {
      updateActiveLocalList((prev) =>
        prev.map((c) =>
          c.id === activeSandbox.id
            ? { ...c, primaryReviewed: !c.primaryReviewed, updatedAt: new Date().toISOString() }
            : c
        )
      );
    }
  };

  const handleUpdateCounterStatus = (contraId: string, status: CounterEvidenceStatus) => {
    if (isCaseView && activeEdge && onAdjudicateCounter) {
      onAdjudicateCounter(activeEdge.id, contraId, status, `Updated in Clarity Map to ${COUNTER_STATUS_LABELS[status]}.`);
    } else {
      updateActiveLocalList((prev) =>
        prev.map((c) =>
          c.id === activeSandbox.id
            ? {
                ...c,
                counters: c.counters.map((item) =>
                  item.id === contraId ? { ...item, status } : item
                ),
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );
    }
  };

  const handleDeleteSandboxItem = (type: 'source' | 'counter' | 'unknown', target: string | number) => {
    if (isCaseView) return;
    updateActiveLocalList((prev) =>
      prev.map((c) => {
        if (c.id !== activeSandbox.id) return c;
        if (type === 'source') return { ...c, sources: c.sources.filter((s) => s.id !== target) };
        if (type === 'counter') return { ...c, counters: c.counters.filter((s) => s.id !== target) };
        return { ...c, openUnknowns: c.openUnknowns.filter((_, idx) => idx !== target) };
      })
    );
  };

  const handleResetSandbox = () => {
    if (mode === 'iran_cuba') {
      setIranCubaClaims(IRAN_CUBA_CLARITY_CLAIMS);
      setSelectedIranCubaId(IRAN_CUBA_CLARITY_CLAIMS[0].id);
    } else {
      setSandboxClaims(DEFAULT_SANDBOX_CLAIMS);
      setSelectedSandboxId(DEFAULT_SANDBOX_CLAIMS[0].id);
    }
    resetForms();
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-1 pb-16 pt-2 text-stone-900 dark:text-slate-100">
      {/* Quiet top orientation */}
      <header className="space-y-4 border-b border-stone-200 pb-6 dark:border-slate-800">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
              Clarity Map · Quiet evidence view
            </p>
            <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-stone-900 sm:text-3xl dark:text-white">
              What we know, what opposes it, and how sure we are.
            </h1>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('evidence')}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start rounded-lg px-3 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 sm:self-auto dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <span>Open full workbench</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode switch: Iran & Cuba comparison vs Active case vs Blank sandbox */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap gap-1 rounded-lg bg-stone-100 p-1 dark:bg-slate-900"
            role="tablist"
            aria-label="Choose claim source"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'iran_cuba'}
              onClick={() => {
                setMode('iran_cuba');
                resetForms();
              }}
              className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                mode === 'iran_cuba'
                  ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-stone-600 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Iran & Cuba ({iranCubaClaims.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'case'}
              onClick={() => {
                setMode('case');
                resetForms();
              }}
              className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                mode === 'case'
                  ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-stone-600 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Active case{activeCase ? ` (${activeCase.edges.length})` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sandbox'}
              onClick={() => {
                setMode('sandbox');
                resetForms();
              }}
              className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                mode === 'sandbox'
                  ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-stone-600 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Blank sandbox ({sandboxClaims.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('sandbox');
                setAddingKind((prev) => (prev === 'claim' ? 'none' : 'claim'));
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New claim</span>
            </button>
            {(mode === 'sandbox' || mode === 'iran_cuba') && (
              <button
                type="button"
                onClick={handleResetSandbox}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{mode === 'iran_cuba' ? 'Reset dossier' : 'Reset template'}</span>
              </button>
            )}
          </div>
        </div>

        {/* New claim drawer */}
        {addingKind === 'claim' && (
          <form
            onSubmit={handleCreateSandboxClaim}
            className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/90"
          >
            <p className="text-sm font-semibold text-stone-900 dark:text-white">
              Start a clean claim to test
            </p>
            <div>
              <label className="mb-1 block text-xs text-stone-500 dark:text-slate-400">
                Question (optional)
              </label>
              <input
                type="text"
                value={newClaimQuestion}
                onChange={(e) => setNewClaimQuestion(e.target.value)}
                placeholder="What are we trying to find out?"
                className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-stone-500 dark:text-slate-400">
                One specific, testable claim
              </label>
              <textarea
                required
                rows={2}
                value={newClaimStatement}
                onChange={(e) => setNewClaimStatement(e.target.value)}
                placeholder="State one plain sentence that evidence could confirm or disprove."
                className="w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
              >
                Create claim
              </button>
              <button
                type="button"
                onClick={resetForms}
                className="min-h-[44px] rounded-lg px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Claim selector list */}
        {mode === 'case' && (!activeCase || activeCase.edges.length === 0) ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-sm text-stone-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
            <p>
              {activeCase
                ? 'This investigation has no extracted relationships yet. Add sources in the workbench or switch to the Blank sandbox to try a claim directly.'
                : 'No investigation is currently open. Switch to the Blank sandbox to try a claim directly.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMode('sandbox')}
                className="min-h-[44px] rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Open blank sandbox
              </button>
              <button
                type="button"
                onClick={() => onNavigate('sources')}
                className="min-h-[44px] rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Add sources
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <label htmlFor="clarity-claim-select" className="block text-xs text-stone-500 dark:text-slate-400">
              {mode === 'case'
                ? `Showing claim from "${activeCase?.title}"`
                : mode === 'iran_cuba'
                  ? 'Iran & Cuba war-justification comparison (2025–2026) · Pick a claim'
                  : 'Choose a sandbox claim'}
            </label>
            <select
              id="clarity-claim-select"
              value={isCaseView ? activeEdge?.id || '' : activeSandbox.id}
              onChange={(e) => {
                if (isCaseView) setSelectedEdgeId(e.target.value);
                else if (mode === 'iran_cuba') setSelectedIranCubaId(e.target.value);
                else setSelectedSandboxId(e.target.value);
                resetForms();
              }}
              className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {isCaseView && activeCase
                ? activeCase.edges.map((edge) => (
                    <option key={edge.id} value={edge.id}>
                      {entityName(edge.from)} {REL_LABELS[edge.rel] || edge.rel} {entityName(edge.to)} · Grade {computeGrade(edge)}/7
                    </option>
                  ))
                : activeLocalList.map((claim) => (
                    <option key={claim.id} value={claim.id}>
                      {claim.statement.length > 90
                        ? `${claim.statement.slice(0, 90)}…`
                        : claim.statement}
                    </option>
                  ))}
            </select>
          </div>
        )}
      </header>

      {/* Main quiet claim sheet */}
      {(isCaseView || mode === 'sandbox' || mode === 'iran_cuba') && (
        <article className="space-y-10">
          {/* Focal anchor: The Claim itself + honest confidence verdict */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-slate-400">
              <span>{viewData.statusLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {viewData.pubCount} independent {viewData.pubCount === 1 ? 'source' : 'sources'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Evidence strength {viewData.grade}/7
              </span>
              {viewData.isTemplateExample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Editable template</span>
                </>
              )}
            </div>

            <h2 className="font-display max-w-3xl text-2xl font-semibold leading-snug text-stone-900 break-words sm:text-3xl dark:text-white">
              {viewData.statement}
            </h2>

            {viewData.question && (
              <p className="max-w-2xl text-sm leading-relaxed text-stone-600 break-words dark:text-slate-300">
                Question: {viewData.question}
              </p>
            )}
          </section>

          {/* Side-by-side truth spread: Supporting evidence vs Strongest counter-evidence */}
          <section className="grid grid-cols-1 gap-8 border-t border-stone-200 pt-8 lg:grid-cols-2 dark:border-slate-800">
            {/* Layer 1: What the sources actually say */}
            <div className="min-w-0 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-white">
                    01. What the evidence says
                  </h3>
                  <p className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">
                    Verbatim quotes, deduplicated by publication identity.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingKind(addingKind === 'source' ? 'none' : 'source')}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add source</span>
                </button>
              </div>

              {addingKind === 'source' && (
                <form
                  onSubmit={handleSaveSource}
                  className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
                >
                  <input
                    required
                    type="text"
                    value={srcTitle}
                    onChange={(e) => setSrcTitle(e.target.value)}
                    placeholder="Document or article title"
                    className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={srcPublisher}
                      onChange={(e) => setSrcPublisher(e.target.value)}
                      placeholder="Publisher / institution"
                      className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <select
                      value={srcDepth}
                      onChange={(e) => setSrcDepth(e.target.value as RetrievalDepth)}
                      className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="full">Full document read</option>
                      <option value="abstract">Abstract / summary</option>
                      <option value="snippet">Short excerpt</option>
                      <option value="headline">Headline only</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="url"
                      value={srcUrl}
                      onChange={(e) => setSrcUrl(e.target.value)}
                      placeholder="Source URL (optional)"
                      className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <input
                      type="text"
                      value={srcDate}
                      onChange={(e) => setSrcDate(e.target.value)}
                      placeholder="Date (e.g. 2025-03-14)"
                      className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={srcQuote}
                    onChange={(e) => setSrcQuote(e.target.value)}
                    placeholder="Paste the exact verbatim sentence supporting this claim..."
                    className="w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      className="min-h-[44px] rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 dark:bg-cyan-500 dark:text-slate-950"
                    >
                      Save source
                    </button>
                    <button
                      type="button"
                      onClick={resetForms}
                      className="min-h-[44px] rounded-lg px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {viewData.sources.length === 0 ? (
                <p className="rounded-xl border border-dashed border-stone-300 p-4 text-sm text-stone-500 dark:border-slate-700 dark:text-slate-400">
                  No supporting source recorded yet. Without a source, this claim remains unverified.
                </p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-slate-800">
                  {viewData.sources.map((src) => (
                    <div key={src.id} className="space-y-2 py-4 first:pt-1">
                      <p className="text-[15px] leading-relaxed text-stone-800 break-words dark:text-slate-100">
                        “{src.quote}”
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-slate-400">
                        <div className="min-w-0 break-words">
                          <span className="font-medium text-stone-700 dark:text-slate-300">
                            {src.title}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{src.publisher}</span>
                          {src.date && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono tabular-nums">{src.date}</span>
                            </>
                          )}
                          <span aria-hidden="true"> · </span>
                          <span>{DEPTH_LABELS[src.ret]}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {isSafeHttpUrl(src.url) && (
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[36px] items-center gap-1 text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-stone-900 dark:text-cyan-300 dark:decoration-cyan-700"
                            >
                              <span>Open</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                          {!isCaseView && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSandboxItem('source', src.id)}
                              aria-label="Remove source"
                              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {viewData.totalExcerptCount > viewData.pubCount && (
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  Note: {viewData.totalExcerptCount} excerpts map to{' '}
                  <span className="font-mono tabular-nums">{viewData.pubCount}</span> independent{' '}
                  {viewData.pubCount === 1 ? 'publication' : 'publications'}. Duplicate reprints are not counted twice.
                </p>
              )}
            </div>

            {/* Layer 2: Strongest case against it */}
            <div className="min-w-0 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-white">
                    02. The strongest case against it
                  </h3>
                  <p className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">
                    Recorded side-by-side so conflicting facts cannot disappear.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingKind(addingKind === 'counter' ? 'none' : 'counter')}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add counter</span>
                </button>
              </div>

              {addingKind === 'counter' && (
                <form
                  onSubmit={handleSaveCounter}
                  className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
                >
                  <input
                    required
                    type="text"
                    value={srcTitle}
                    onChange={(e) => setSrcTitle(e.target.value)}
                    placeholder="Counter-evidence title"
                    className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={srcPublisher}
                      onChange={(e) => setSrcPublisher(e.target.value)}
                      placeholder="Source / speaker"
                      className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <select
                      value={ctrKind}
                      onChange={(e) => setCtrKind(e.target.value as CounterEvidenceKind)}
                      className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="incompatible_fact">Incompatible fact</option>
                      <option value="direct_denial">Direct denial</option>
                      <option value="scope_difference">Scope difference</option>
                      <option value="other">Alternative reading</option>
                    </select>
                  </div>
                  <input
                    type="url"
                    value={srcUrl}
                    onChange={(e) => setSrcUrl(e.target.value)}
                    placeholder="Source URL (optional)"
                    className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <textarea
                    required
                    rows={3}
                    value={srcQuote}
                    onChange={(e) => setSrcQuote(e.target.value)}
                    placeholder="State the exact quote or strongest counter-argument..."
                    className="w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      className="min-h-[44px] rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 dark:bg-cyan-500 dark:text-slate-950"
                    >
                      Save counter-evidence
                    </button>
                    <button
                      type="button"
                      onClick={resetForms}
                      className="min-h-[44px] rounded-lg px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {viewData.counters.length === 0 ? (
                <p className="rounded-xl border border-dashed border-stone-300 p-4 text-sm text-stone-500 dark:border-slate-700 dark:text-slate-400">
                  No counter-evidence logged yet. That does not mean none exists—it only means none has been checked and added here.
                </p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-slate-800">
                  {viewData.counters.map((ctr) => (
                    <div key={ctr.id} className="space-y-2.5 py-4 first:pt-1">
                      <p className="text-[15px] leading-relaxed text-stone-800 break-words dark:text-slate-100">
                        “{ctr.quote}”
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-slate-400">
                        <div className="min-w-0 break-words">
                          <span className="font-medium text-stone-700 dark:text-slate-300">
                            {ctr.title}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{COUNTER_KIND_LABELS[ctr.kind]}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{ctr.publisher}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <select
                            aria-label={`Review status for ${ctr.title}`}
                            value={ctr.status}
                            onChange={(e) =>
                              handleUpdateCounterStatus(ctr.id, e.target.value as CounterEvidenceStatus)
                            }
                            className="min-h-[36px] rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-stone-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value="unreviewed">Unreviewed</option>
                            <option value="contradicts">Contradicts claim</option>
                            <option value="supports_original">Does not refute</option>
                            <option value="inconclusive">Inconclusive</option>
                          </select>
                          {!isCaseView && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSandboxItem('counter', ctr.id)}
                              aria-label="Remove counter-evidence"
                              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Layer 3: How sure we genuinely are */}
          <section className="space-y-5 border-t border-stone-200 pt-8 dark:border-slate-800">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="max-w-2xl space-y-1.5">
                <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-white">
                  03. How sure we genuinely are
                </h3>
                <p className="text-lg font-medium text-stone-900 dark:text-white">
                  {confidence.heading}
                </p>
                <p className="text-sm leading-relaxed text-stone-600 dark:text-slate-300">
                  {confidence.explanation}
                </p>
              </div>
              <div className="shrink-0 sm:text-right">
                <div className="font-mono text-3xl font-semibold tabular-nums text-stone-900 dark:text-white">
                  {viewData.grade} / 7
                </div>
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  Mechanical evidence scale
                </p>
              </div>
            </div>

            {/* Clean 7-segment visual bar */}
            <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
              {[1, 2, 3, 4, 5, 6, 7].map((step) => (
                <div
                  key={step}
                  className={`h-2 rounded-sm ${
                    step <= viewData.grade
                      ? viewData.hasUnresolvedCounter
                        ? 'bg-amber-600 dark:bg-amber-400'
                        : 'bg-stone-900 dark:bg-cyan-400'
                      : 'bg-stone-200 dark:bg-slate-800'
                  }`}
                />
              ))}
            </div>

            {/* Transparent breakdown rows */}
            <div className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
              <div className="flex items-center justify-between border-b border-stone-200/80 py-2 dark:border-slate-800">
                <span className="text-stone-600 dark:text-slate-300">Deepest source inspected</span>
                <span className="font-mono tabular-nums text-stone-900 dark:text-white">
                  {viewData.bestDepthWeight >= 3
                    ? 'Full (+2)'
                    : viewData.bestDepthWeight === 2
                      ? 'Abstract (+1)'
                      : 'Shallow (+0)'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-stone-200/80 py-2 dark:border-slate-800">
                <span className="text-stone-600 dark:text-slate-300">Independent publications</span>
                <span className="font-mono tabular-nums text-stone-900 dark:text-white">
                  {viewData.pubCount} {viewData.pubCount >= 3 ? '(+3)' : viewData.pubCount >= 2 ? '(+2)' : '(+0)'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-stone-200/80 py-2 dark:border-slate-800">
                <span className="text-stone-600 dark:text-slate-300">Primary record reviewed</span>
                <button
                  type="button"
                  onClick={handleTogglePrimary}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-stone-800 underline decoration-stone-300 underline-offset-4 hover:bg-stone-100 dark:text-slate-100 dark:decoration-slate-600 dark:hover:bg-slate-800"
                >
                  {viewData.primaryReviewed && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span className="font-mono tabular-nums">
                    {viewData.primaryReviewed ? 'Yes (+1)' : 'Mark reviewed'}
                  </span>
                </button>
              </div>
              <div className="flex items-center justify-between border-b border-stone-200/80 py-2 dark:border-slate-800">
                <span className="text-stone-600 dark:text-slate-300">Counter-evidence adjustment</span>
                <span className="font-mono tabular-nums text-stone-900 dark:text-white">
                  {viewData.counters.length > 0 ? '−1 present' : '0 logged'}
                </span>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-stone-500 dark:text-slate-400">
              This scale measures only the strength and independence of attached records—it is never a probability that the claim is true. Human judgment decides final status.
            </p>
          </section>

          {/* Layer 4: What's missing & what would change our mind */}
          <section className="space-y-4 border-t border-stone-200 pt-8 dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-white">
                  04. What is missing & what would change our mind
                </h3>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">
                  Open gaps and falsification conditions stated clearly up front.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddingKind(addingKind === 'unknown' ? 'none' : 'unknown')}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add gap</span>
              </button>
            </div>

            {addingKind === 'unknown' && (
              <form
                onSubmit={handleSaveUnknown}
                className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
              >
                <input
                  required
                  type="text"
                  value={unknownDraft}
                  onChange={(e) => setUnknownDraft(e.target.value)}
                  placeholder="Describe the missing document or what evidence would disprove this claim..."
                  className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 dark:bg-cyan-500 dark:text-slate-950"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={resetForms}
                    className="min-h-[44px] rounded-lg px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {viewData.openUnknowns.length === 0 ? (
              <p className="text-sm text-stone-500 dark:text-slate-400">
                No falsification conditions written down yet. Adding even one keeps an investigation honest.
              </p>
            ) : (
              <ul className="divide-y divide-stone-200 dark:divide-slate-800">
                {viewData.openUnknowns.map((item, idx) => (
                  <li
                    key={`${idx}-${item.slice(0, 24)}`}
                    className="flex items-start justify-between gap-3 py-3 text-[15px] leading-relaxed text-stone-800 dark:text-slate-200"
                  >
                    <span className="min-w-0 break-words">{item}</span>
                    {!isCaseView && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSandboxItem('unknown', idx)}
                        aria-label="Remove open gap"
                        className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </article>
      )}
    </div>
  );
}
