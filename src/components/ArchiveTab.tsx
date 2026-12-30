import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  Folder,
  FolderOpen,
  History,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  InvestigationCase,
  InvestigationStatus,
} from '../types/investigation.ts';
import {
  analyzeResumptionState,
  computeWorkspaceCounts,
  isArchivedStatus,
  statusLabel,
} from '../lib/caseLifecycle.ts';
import { listCaseBackupsApi, recoverCaseBackupApi } from '../lib/api.ts';
import { findCrossCaseEntities } from '../lib/entityResolution.ts';

interface ArchiveTabProps {
  cases: InvestigationCase[];
  activeCaseId: string | null;
  onCreateBlank: (title: string, question?: string) => void;
  onSelectOrReopenCase: (caseId: string) => Promise<void>;
  onChangeCaseStatus: (
    caseId: string,
    targetStatus: InvestigationStatus,
    summary?: string
  ) => Promise<void>;
  onClearActiveWorkspace: () => void;
  onRenameCaseById: (caseId: string, newTitle: string) => Promise<void>;
  onUpdateCaseMetadata: (
    caseId: string,
    patch: Partial<
      Pick<
        InvestigationCase,
        'userNotes' | 'folder' | 'description' | 'domainClassifications' | 'tags'
      >
    >
  ) => Promise<void>;
  onRestoreRecoveredCase: (recovered: InvestigationCase) => void;
  onPermanentDeleteCase: (caseId: string) => Promise<void>;
}

const STATUS_FILTERS: Array<{ id: 'ALL' | InvestigationStatus; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'ACTIVE', label: 'Active' },
  { id: 'PAUSED', label: 'Paused' },
  { id: 'REOPENED', label: 'Reopened' },
  { id: 'ARCHIVED', label: 'Archived' },
  { id: 'COMPLETED', label: 'Completed' },
];

export const ArchiveTab: React.FC<ArchiveTabProps> = ({
  cases,
  activeCaseId,
  onCreateBlank,
  onSelectOrReopenCase,
  onChangeCaseStatus,
  onClearActiveWorkspace,
  onRenameCaseById,
  onUpdateCaseMetadata,
  onRestoreRecoveredCase,
  onPermanentDeleteCase,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | InvestigationStatus>('ALL');
  const [folderFilter, setFolderFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'updated_desc' | 'updated_asc' | 'title_asc'>('updated_desc');
  const [dateFrom, setDateFrom] = useState('');

  const [newTitle, setNewTitle] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDomains, setEditDomains] = useState('');

  const [historyCaseId, setHistoryCaseId] = useState<string | null>(null);
  const [backups, setBackups] = useState<
    Array<{
      filename: string;
      version: number;
      savedAt: string;
      sizeBytes: number;
      integrityHash?: string;
    }>
  >([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<InvestigationCase | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [busyCaseId, setBusyCaseId] = useState<string | null>(null);

  const activeCase = cases.find((c) => c.id === activeCaseId) || null;

  const folders = useMemo(() => {
    const set = new Set<string>(['General']);
    for (const c of cases) {
      if (c.folder?.trim()) set.add(c.folder.trim());
    }
    return Array.from(set).sort();
  }, [cases]);

  const counts = useMemo(() => {
    const wc = computeWorkspaceCounts(cases);
    return {
      total: wc.total,
      active: wc.openTotal,
      archived: wc.archived,
      completed: wc.completed,
    };
  }, [cases]);

  const crossCaseEntities = useMemo(() => findCrossCaseEntities(cases), [cases]);
  const [showCrossCasePanel, setShowCrossCasePanel] = useState(true);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases
      .filter((c) => {
        const st = c.status || 'ACTIVE';
        if (statusFilter !== 'ALL' && st !== statusFilter) return false;
        if (folderFilter !== 'ALL' && (c.folder || 'General') !== folderFilter) return false;
        if (dateFrom) {
          const updated = (c.updatedAt || c.createdAt || '').slice(0, 10);
          if (updated && updated < dateFrom) return false;
        }
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          (c.question || '').toLowerCase().includes(q) ||
          (c.userNotes || '').toLowerCase().includes(q) ||
          (c.folder || '').toLowerCase().includes(q) ||
          (c.domainClassifications || []).some((d) => d.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'title_asc') return a.title.localeCompare(b.title);
        const da = a.updatedAt || a.createdAt || '';
        const db = b.updatedAt || b.createdAt || '';
        return sortBy === 'updated_asc' ? da.localeCompare(db) : db.localeCompare(da);
      });
  }, [cases, searchQuery, statusFilter, folderFilter, dateFrom, sortBy]);

  const openEditor = (c: InvestigationCase) => {
    setEditingId(c.id);
    setEditTitle(c.title);
    setEditFolder(c.folder || 'General');
    setEditNotes(c.userNotes || '');
    setEditDomains((c.domainClassifications || []).join(', '));
  };

  const handleSaveEditor = async (caseId: string) => {
    setBusyCaseId(caseId);
    try {
      const target = cases.find((x) => x.id === caseId);
      if (target && editTitle.trim() && editTitle.trim() !== target.title) {
        await onRenameCaseById(caseId, editTitle.trim());
      }
      await onUpdateCaseMetadata(caseId, {
        folder: editFolder.trim() || 'General',
        userNotes: editNotes,
        domainClassifications: editDomains
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setEditingId(null);
    } finally {
      setBusyCaseId(null);
    }
  };

  const handleInspectHistory = async (caseId: string) => {
    if (historyCaseId === caseId) {
      setHistoryCaseId(null);
      return;
    }
    setHistoryCaseId(caseId);
    setLoadingBackups(true);
    setBackupNotice(null);
    try {
      const list = await listCaseBackupsApi(caseId);
      setBackups(list);
    } catch (err: any) {
      setBackupNotice(
        err?.message
          ? `Could not load backup history from server (${err.message}). Keeping what is already shown.`
          : 'Could not reach the server to load backup history. Backups need server mode.'
      );
    } finally {
      setLoadingBackups(false);
    }
  };

  const handleRecoverBackup = async (caseId: string, filename: string) => {
    setBusyCaseId(caseId);
    setBackupNotice(null);
    try {
      const res = await recoverCaseBackupApi(caseId, filename);
      onRestoreRecoveredCase(res.caseData);
      setBackupNotice(`Restored snapshot ${filename} (v${res.caseData.version}).`);
    } catch (err: any) {
      setBackupNotice(err?.message || 'Recovery failed.');
    } finally {
      setBusyCaseId(null);
    }
  };

  const handleExportSingleCase = (c: InvestigationCase) => {
    const payload = {
      schema: 'scav8.single-investigation-archive',
      schema_version: '1.1.0',
      exportedAt: new Date().toISOString(),
      caseData: c,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${c.id}_v${c.version || 1}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const statusTextColor = (st?: InvestigationStatus) => {
    switch (st) {
      case 'ACTIVE':
      case 'REOPENED':
        return 'text-emerald-700 dark:text-emerald-400';
      case 'PAUSED':
        return 'text-amber-700 dark:text-amber-400';
      case 'COMPLETED':
        return 'text-blue-700 dark:text-blue-400';
      case 'ARCHIVED':
      default:
        return 'text-slate-600 dark:text-slate-400';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Active Workspace Isolation Summary */}
      <section className="p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              Persistent Storage · {counts.total} saved · {counts.active} active ·{' '}
              {counts.archived} archived · {counts.completed} completed
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Investigation Workspace &amp; Permanent Archive
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Investigations live in verified persistent application storage independently of AI
              working memory. Put work away safely, clear the active desk to start fresh, or
              reopen any historical dossier precisely where you left off.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowNewForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-blue-700 whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New Investigation
            </button>
            {activeCase && (
              <button
                type="button"
                onClick={onClearActiveWorkspace}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 dark:border-[#3A4050] text-slate-800 dark:text-slate-100 rounded-md hover:border-[#2962FF] hover:text-[#2962FF] whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5" />
                Clear Active Investigation
              </button>
            )}
          </div>
        </div>

        {/* Active Workspace Indicator */}
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          {activeCase ? (
            <>
              <div className="min-w-0 space-y-0.5">
                <div className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                  Active Desk · {statusLabel(activeCase.status)} · v{activeCase.version || 1}
                  {activeCase.integrityHash
                    ? ` · SHA ${activeCase.integrityHash.slice(0, 8)}`
                    : ''}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {activeCase.title}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeCase.status !== 'PAUSED' && (
                  <button
                    type="button"
                    disabled={busyCaseId === activeCase.id}
                    onClick={() =>
                      void onChangeCaseStatus(
                        activeCase.id,
                        'PAUSED',
                        `Paused active investigation "${activeCase.title}"`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md bg-white dark:bg-[#1E222D] hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyCaseId === activeCase.id}
                  onClick={() =>
                    void onChangeCaseStatus(
                      activeCase.id,
                      'COMPLETED',
                      `Marked investigation "${activeCase.title}" as COMPLETED`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md bg-white dark:bg-[#1E222D] hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Mark Completed
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Active workspace is currently on a <strong>Clean Slate</strong> — no investigation
                context is loaded into active memory.
              </span>
            </div>
          )}
        </div>

        {showNewForm && (
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="New isolated investigation title..."
              className="flex-1 px-3 py-2 text-xs bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            />
            <button
              type="button"
              onClick={() => {
                onCreateBlank(newTitle.trim() || 'New Investigation');
                setNewTitle('');
                setShowNewForm(false);
              }}
              className="px-4 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-md whitespace-nowrap"
            >
              Create Isolated Case
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        )}
      </section>

      {/* Search, Status Filters, Folder & Date Controls */}
      <section className="p-4 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, question, notes, or domain..."
              aria-label="Search investigations"
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              aria-label="Filter by folder"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            >
              <option value="ALL">All folders</option>
              {folders.map((f) => (
                <option key={f} value={f}>
                  Folder: {f}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Updated after date"
              className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort investigations"
              className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md"
            >
              <option value="updated_desc">Newest first</option>
              <option value="updated_asc">Oldest first</option>
              <option value="title_asc">Title A–Z</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#131722] rounded-lg w-fit">
          {STATUS_FILTERS.map((sf) => (
            <button
              key={sf.id}
              type="button"
              onClick={() => setStatusFilter(sf.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === sf.id
                  ? 'bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {sf.label}
            </button>
          ))}
        </div>
      </section>

      {/* Cross-Case Entity Resolution Connections */}
      {crossCaseEntities.length > 0 && (
        <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Cross-Case Entity Connections ({crossCaseEntities.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Recurring actors matched across two or more investigations by canonical name, corporate suffix normalization, or alias.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCrossCasePanel((v) => !v)}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:border-[#2962FF] whitespace-nowrap"
            >
              {showCrossCasePanel ? 'Collapse' : 'Expand'}
            </button>
          </div>

          {showCrossCasePanel && (
            <div className="divide-y divide-slate-200 dark:divide-[#2A2E39]">
              {crossCaseEntities.slice(0, 12).map((match) => (
                <div key={match.canonicalKey} className="py-3 first:pt-1 last:pb-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                        {match.displayName}
                      </span>
                      <span className="ml-2 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        {match.entityType} · {match.totalCases} cases · {match.totalEdges} total links
                      </span>
                    </div>
                    {match.variants.length > 1 && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 break-words">
                        Variants: {match.variants.slice(0, 4).join(', ')}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {match.caseAppearances.map((app) => (
                      <button
                        key={app.caseId}
                        type="button"
                        onClick={() => void onSelectOrReopenCase(app.caseId)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] rounded-md border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-800 dark:text-slate-200 hover:border-[#2962FF] hover:text-[#2962FF] transition-colors min-h-[36px] text-left"
                      >
                        <FolderOpen className="w-3 h-3 shrink-0 text-[#2962FF]" />
                        <span className="font-medium truncate max-w-[180px]">{app.caseTitle}</span>
                        <span className="font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                          · {app.edgeCount} link(s)
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Investigation Records List */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl divide-y divide-slate-200 dark:divide-[#2A2E39]">
        {filteredCases.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              No investigations match the current filter
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clear search filters or start a new isolated investigation.
            </p>
          </div>
        ) : (
          filteredCases.map((c) => {
            const isCurrentActive = c.id === activeCaseId;
            const archived = isArchivedStatus(c.status);
            const resumption = analyzeResumptionState(c);
            const isEditing = editingId === c.id;
            const isViewingHistory = historyCaseId === c.id;

            return (
              <div key={c.id} className="p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-tabular">
                      <span className={`font-semibold ${statusTextColor(c.status)}`}>
                        {statusLabel(c.status)}
                      </span>
                      {isCurrentActive && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-semibold text-[#2962FF] dark:text-[#60A5FA]">
                            Loaded in Active Desk
                          </span>
                        </>
                      )}
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        <Folder className="w-3 h-3 inline mr-1 -mt-0.5" />
                        {c.folder || 'General'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        v{c.version || 1}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Updated {c.updatedAt ? new Date(c.updatedAt).toLocaleString() : '—'}
                      </span>
                    </div>

                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      {c.title}
                    </h2>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {c.question || 'No investigative question set yet.'}
                    </p>

                    <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-2.5 gap-y-0.5 pt-0.5">
                      <span>{c.docs.length} sources</span>
                      <span>·</span>
                      <span>{c.entities.length} entities</span>
                      <span>·</span>
                      <span>{c.edges.length} claims</span>
                      <span>·</span>
                      <span>{c.events.length} timeline events</span>
                      <span>·</span>
                      <span>{c.squeeze.length} Squeeze traces</span>
                      <span>·</span>
                      <span>{(c.hypotheses || []).length} hypotheses</span>
                      {resumption.hasUnfinishedWork && (
                        <>
                          <span>·</span>
                          <span className="text-amber-700 dark:text-amber-400">
                            {resumption.checklist.length} pending item(s)
                          </span>
                        </>
                      )}
                    </div>

                    {c.userNotes && (
                      <div className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Investigator notes:
                        </span>{' '}
                        {c.userNotes}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyCaseId === c.id}
                      onClick={async () => {
                        setBusyCaseId(c.id);
                        try {
                          await onSelectOrReopenCase(c.id);
                        } finally {
                          setBusyCaseId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                    >
                      {archived ? (
                        <FolderOpen className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      {archived
                        ? 'Reopen to Active'
                        : isCurrentActive
                        ? 'Open Active Desk'
                        : 'Resume'}
                    </button>

                    {!archived && (
                      <button
                        type="button"
                        disabled={busyCaseId === c.id}
                        onClick={() =>
                          void onChangeCaseStatus(
                            c.id,
                            'ARCHIVED',
                            `Moved "${c.title}" to Permanent Archive`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Archive
                      </button>
                    )}

                    {c.status !== 'COMPLETED' && (
                      <button
                        type="button"
                        disabled={busyCaseId === c.id}
                        onClick={() =>
                          void onChangeCaseStatus(
                            c.id,
                            'COMPLETED',
                            `Marked "${c.title}" Completed`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Complete
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : openEditor(c))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit / Organise
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleInspectHistory(c.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39] whitespace-nowrap"
                    >
                      <History className="w-3.5 h-3.5" />
                      Versions
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportSingleCase(c)}
                      title="Export standalone investigation JSON"
                      aria-label={`Export ${c.title}`}
                      className="inline-flex items-center p-1.5 text-xs border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-slate-50 dark:hover:bg-[#2A2E39]"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTarget(c);
                        setDeleteConfirmText('');
                      }}
                      title="Permanently delete investigation"
                      aria-label={`Permanently delete ${c.title}`}
                      className="inline-flex items-center p-1.5 text-xs text-red-700 dark:text-red-400 border border-slate-200 dark:border-[#2A2E39] rounded-md hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline Metadata, Folder & Notes Editor */}
                {isEditing && (
                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-3 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Title
                        </label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full px-3 py-2 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Folder / Collection
                        </label>
                        <input
                          type="text"
                          value={editFolder}
                          onChange={(e) => setEditFolder(e.target.value)}
                          placeholder="e.g., Public Procurement, Energy, Governance"
                          className="w-full px-3 py-2 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Domain Classifications (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={editDomains}
                        onChange={(e) => setEditDomains(e.target.value)}
                        placeholder="Finance, Politics, Healthcare, Regulation"
                        className="w-full px-3 py-2 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Investigator Notes
                      </label>
                      <textarea
                        rows={2}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Record analytical notes, caveats, or handover context..."
                        className="w-full px-3 py-2 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-md"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 border border-slate-200 dark:border-[#2A2E39] rounded-md"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyCaseId === c.id}
                        onClick={() => void handleSaveEditor(c.id)}
                        className="px-4 py-1.5 font-semibold bg-[#2962FF] text-white rounded-md"
                      >
                        Save &amp; Verify
                      </button>
                    </div>
                  </div>
                )}

                {/* Version History & Backup Recovery Drawer */}
                {isViewingHistory && (
                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-3 text-xs">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#2962FF]" />
                          Version History ({(c.versionHistory || []).length})
                        </div>
                        <div className="max-h-44 overflow-y-auto divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-md bg-white dark:bg-[#1E222D]">
                          {(c.versionHistory || []).map((vh, i) => (
                            <div key={i} className="p-2.5 space-y-0.5">
                              <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                                v{vh.version} · {vh.action} · {vh.status} ·{' '}
                                {new Date(vh.at).toLocaleString()}
                              </div>
                              <div className="text-slate-800 dark:text-slate-200">{vh.summary}</div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          Verified Storage Backups ({backups.length})
                        </div>
                        {backupNotice && (
                          <div className="p-2 rounded border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                            {backupNotice}
                          </div>
                        )}
                        <div className="max-h-44 overflow-y-auto divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-md bg-white dark:bg-[#1E222D]">
                          {loadingBackups ? (
                            <div className="p-3 text-slate-500">Loading backup snapshots...</div>
                          ) : backups.length === 0 ? (
                            <div className="p-3 text-slate-500">
                              Backup snapshots are created automatically on archive, completion, or
                              verified save.
                            </div>
                          ) : (
                            backups.map((b) => (
                              <div
                                key={b.filename}
                                className="p-2.5 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="font-mono-tabular text-[11px] text-slate-800 dark:text-slate-200 truncate">
                                    v{b.version} · {b.filename}
                                  </div>
                                  <div className="font-mono-tabular text-[10px] text-slate-500">
                                    {(b.sizeBytes / 1024).toFixed(1)} KB
                                    {b.integrityHash ? ` · SHA ${b.integrityHash.slice(0, 8)}` : ''}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={busyCaseId === c.id}
                                  onClick={() => void handleRecoverBackup(c.id, b.filename)}
                                  className="px-2.5 py-1 font-semibold border border-slate-200 dark:border-[#2A2E39] rounded hover:border-[#2962FF] hover:text-[#2962FF] whitespace-nowrap shrink-0"
                                >
                                  Restore
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* Protected Permanent Deletion Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#1E222D] border border-red-300 dark:border-red-900 rounded-xl p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Permanently Delete Investigation?
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  Archiving and clearing never delete investigations. This separate operation
                  removes <strong className="text-slate-900 dark:text-white">{deleteTarget.title}</strong>{' '}
                  from active and archived workspace records. Type <code>DELETE</code> to confirm.
                </p>
              </div>
            </div>

            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              aria-label="Type DELETE to confirm permanent deletion"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-300 dark:border-[#2A2E39] rounded-md"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText.trim() !== 'DELETE'}
                onClick={async () => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  await onPermanentDeleteCase(id);
                }}
                className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-40"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
