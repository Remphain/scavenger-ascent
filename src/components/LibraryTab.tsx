import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clipboard,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  Folder,
  FolderInput,
  Globe,
  HardDrive,
  History,
  PenLine,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  TRUSTED_FREE_RESOURCES,
  addFilesToLibrary,
  buildLibraryTree,
  countFolderItems,
  deleteLibraryFile,
  deleteRemovedInvestigationsBackup,
  downloadLibraryBlob,
  downloadRemovedInvestigationsBackup,
  downloadTextNote,
  exportFullLibraryBackup,
  formatStorageBytes,
  getLastFullBackupAt,
  getLibraryCountries,
  getSavedUpgradeUrl,
  getSelectedLibraryCountryCode,
  getStorageSafetyInfo,
  hasRemovedInvestigationsBackup,
  hasUndoUpgradeBackup,
  importFullLibraryBackup,
  installRecommendedStarterPacks,
  installStarterLibraryGuides,
  moveLibraryItemToFolder,
  requestPersistentStorage,
  runLibraryUpgradeCheck,
  saveTextToLibrary,
  searchFreeReferenceArticles,
  setSelectedLibraryCountryCode,
  undoLastLibraryUpgrade,
  type FreeReferenceResult,
  type LibraryEntry,
  type LibraryFolderNode,
  type StorageSafetyInfo,
} from '../lib/libraryStore.ts';
import {
  clearEvoLedger,
  createCheckpoint,
  evaluateLatestMark,
  exportEvoLedgerJson,
  getEvoCheckpoints,
  getEvoLedger,
  getEvoLessons,
  rollbackToCheckpoint,
} from '../lib/evoWatcher.ts';
import type { VisualTheme } from '../lib/workspacePrefs.ts';

type LibrarySectionTab = 'files' | 'discover' | 'upgrades' | 'diagnostics';

interface LibraryTabProps {
  hasActiveCase: boolean;
  visualTheme: VisualTheme;
  onChangeVisualTheme: (theme: VisualTheme) => void;
  onSendTextToCase: (title: string, text: string) => void;
}

const SOURCE_LABELS: Record<LibraryEntry['source'], string> = {
  uploaded: 'Saved file',
  'teaching-module': 'Teaching module',
  university: 'University paper',
  'study-guide': 'Curriculum guide',
};

export const LibraryTab: React.FC<LibraryTabProps> = ({
  hasActiveCase,
  visualTheme,
  onChangeVisualTheme,
  onSendTextToCase,
}) => {
  const [section, setSection] = useState<LibrarySectionTab>('files');
  const [countryCode, setCountryCode] = useState<string>(() => getSelectedLibraryCountryCode());
  const [searchQuery, setSearchQuery] = useState('');
  const [tree, setTree] = useState<LibraryFolderNode | null>(null);
  const [validPaths, setValidPaths] = useState<string[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [setupBusy, setSetupBusy] = useState(false);

  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({
    School: true,
    Other: true,
  });
  const [openPreviews, setOpenPreviews] = useState<Record<string, string>>({});
  const [movingKey, setMovingKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmDeleteBackup, setConfirmDeleteBackup] = useState(false);

  // Free article finder state
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [discoverResults, setDiscoverResults] = useState<FreeReferenceResult[]>([]);
  const [discoverErrors, setDiscoverErrors] = useState<string[]>([]);
  const [savedResultIds, setSavedResultIds] = useState<Record<string, boolean>>({});
  const [hasSearchedDiscover, setHasSearchedDiscover] = useState(false);
  const [trustedSectionMinimized, setTrustedSectionMinimized] = useState(false);
  const [expandedTrustedUrls, setExpandedTrustedUrls] = useState<Record<string, boolean>>({});
  const [copiedTrustedKey, setCopiedTrustedKey] = useState<string | null>(null);

  // Upgrades & backups state
  const [upgradeUrl, setUpgradeUrl] = useState<string>(() => getSavedUpgradeUrl());
  const [upgradeBusy, setUpgradeBusy] = useState(false);
  const [upgradeMsg, setUpgradeMsg] = useState<string | null>(null);
  const [canUndoUpgrade, setCanUndoUpgrade] = useState<boolean>(() => hasUndoUpgradeBackup());
  const [hasRemovedBackup, setHasRemovedBackup] = useState<boolean>(() =>
    hasRemovedInvestigationsBackup()
  );

  // Quick note composer state
  const [showNoteComposer, setShowNoteComposer] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  // Full backup & storage safety state
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => getLastFullBackupAt());
  const [storageInfo, setStorageInfo] = useState<StorageSafetyInfo | null>(null);
  const [persistBusy, setPersistBusy] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const [ledgerTick, setLedgerTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const countries = useMemo(() => getLibraryCountries(), []);

  const refreshTree = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const result = await buildLibraryTree(countryCode, searchQuery);
      setTree(result.root);
      setValidPaths(result.paths);
      setTotalItems(result.totalItems);
      setUploadedCount(result.uploadedCount);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Library could not open local storage.');
    } finally {
      setLoading(false);
    }
  }, [countryCode, searchQuery]);

  useEffect(() => {
    void refreshTree();
  }, [refreshTree]);

  useEffect(() => {
    const onPacksUpdated = () => {
      void refreshTree();
      setCanUndoUpgrade(hasUndoUpgradeBackup());
    };
    window.addEventListener('scavenger-packs-updated', onPacksUpdated);
    return () => window.removeEventListener('scavenger-packs-updated', onPacksUpdated);
  }, [refreshTree]);

  const refreshStorageSafety = useCallback(async () => {
    const info = await getStorageSafetyInfo();
    setStorageInfo(info);
  }, []);

  useEffect(() => {
    void refreshStorageSafety();
  }, [refreshStorageSafety, uploadedCount]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const evoLedger = useMemo(() => getEvoLedger(), [ledgerTick]);
  const evoLessons = useMemo(() => getEvoLessons(), [ledgerTick]);
  const evoCheckpoints = useMemo(() => getEvoCheckpoints(), [ledgerTick]);
  const evoEval = useMemo(() => evaluateLatestMark(), [ledgerTick]);

  const handleCountryChange = (next: string) => {
    setCountryCode(next);
    setSelectedLibraryCountryCode(next);
    setOpenPreviews({});
    setMovingKey(null);
  };

  const handleOneClickSetup = async () => {
    setSetupBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const packRes = installRecommendedStarterPacks();
      const guideRes = await installStarterLibraryGuides(countryCode);
      setCanUndoUpgrade(hasUndoUpgradeBackup());
      setLedgerTick((t) => t + 1);
      await refreshTree();
      setStatusMessage(
        `${packRes.message} Added ${guideRes.added} new plain-English guide${
          guideRes.added === 1 ? '' : 's'
        } to your Library (look in "Other").`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Starter setup could not finish.');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setStatusMessage(null);
    setErrorMessage(null);
    const { added, skippedDuplicates, errors } = await addFilesToLibrary(files, countryCode);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (added > 0 || skippedDuplicates > 0) {
      const parts: string[] = [];
      if (added > 0) {
        parts.push(`Saved ${added} file${added === 1 ? '' : 's'} to your offline Library`);
      }
      if (skippedDuplicates > 0) {
        parts.push(
          `skipped ${skippedDuplicates} duplicate${skippedDuplicates === 1 ? '' : 's'} already saved`
        );
      }
      setStatusMessage(`${parts.join(' · ')}.`);
      await refreshTree();
    }
    if (errors.length > 0) {
      setErrorMessage(errors.join(' · '));
    }
  };

  const handleSaveQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = noteTitle.trim();
    const body = noteBody.trim();
    if (!title || !body) return;
    setNoteBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const safeName = title.replace(/[\\/:*?"<>|]+/g, ' ').trim();
      const fileName = /\.(txt|md)$/i.test(safeName) ? safeName : `${safeName}.txt`;
      const saved = await saveTextToLibrary(fileName, body, countryCode);
      if (saved) {
        setNoteTitle('');
        setNoteBody('');
        setShowNoteComposer(false);
        setStatusMessage(
          `Saved note "${fileName}". Tip: add a grade or subject to the title to auto-sort it.`
        );
        await refreshTree();
      } else {
        setErrorMessage(`A note named "${fileName}" already exists. Try a different title.`);
      }
    } finally {
      setNoteBusy(false);
    }
  };

  const handleExportFullBackup = async () => {
    setBackupBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await exportFullLibraryBackup();
      if (res.ok) {
        setLastBackupAt(getLastFullBackupAt());
        setStatusMessage(res.message);
        setUpgradeMsg(res.message);
      } else {
        setErrorMessage(res.message);
        setUpgradeMsg(res.message);
      }
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportFullBackup = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setRestoreBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await importFullLibraryBackup(file);
      if (backupInputRef.current) backupInputRef.current.value = '';
      if (res.ok) {
        if (res.countryCode) setCountryCode(res.countryCode);
        setCanUndoUpgrade(hasUndoUpgradeBackup());
        setLedgerTick((t) => t + 1);
        setStatusMessage(res.message);
        setUpgradeMsg(res.message);
        await refreshTree();
      } else {
        setErrorMessage(res.message);
        setUpgradeMsg(res.message);
      }
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleProtectStorage = async () => {
    setPersistBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await requestPersistentStorage();
      await refreshStorageSafety();
      if (res.ok) setStatusMessage(res.message);
      else setUpgradeMsg(res.message);
    } finally {
      setPersistBusy(false);
    }
  };

  const handleDiscoverSearch = async (e?: React.FormEvent, overrideQuery?: string) => {
    if (e) e.preventDefault();
    const q = (overrideQuery ?? discoverQuery).trim();
    if (!q) return;
    if (overrideQuery !== undefined) {
      setDiscoverQuery(q);
    }
    setDiscoverBusy(true);
    setDiscoverErrors([]);
    setHasSearchedDiscover(true);
    try {
      const res = await searchFreeReferenceArticles(q);
      setDiscoverResults(res.results);
      setDiscoverErrors(res.errors);
    } finally {
      setDiscoverBusy(false);
    }
  };

  const handleSaveArticle = async (item: FreeReferenceResult) => {
    const safeFileName = `${item.title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 90)} (${item.source}).txt`;
    const added = await saveTextToLibrary(safeFileName, item.fullText, countryCode);
    setSavedResultIds((prev) => ({ ...prev, [item.id]: true }));
    if (added) {
      setStatusMessage(`Saved "${item.title}" to your offline Library.`);
      await refreshTree();
    } else {
      setStatusMessage(`"${item.title}" is already saved in your Library.`);
    }
  };

  const toggleFolder = (path: string) => {
    setOpenFolders((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const handleOpenItem = (item: LibraryEntry) => {
    if (item.text !== null || item.makeText) {
      setOpenPreviews((prev) => {
        if (item.key in prev) {
          const next = { ...prev };
          delete next[item.key];
          return next;
        }
        return {
          ...prev,
          [item.key]: item.text ?? item.makeText?.() ?? '',
        };
      });
      return;
    }
    if (item.blob) {
      downloadLibraryBlob(item.name, item.blob);
    }
  };

  const handleMoveItem = (item: LibraryEntry, targetPath: string) => {
    if (!targetPath) return;
    moveLibraryItemToFolder(item.key, targetPath);
    setMovingKey(null);
    setStatusMessage(`Moved "${item.name}".`);
    void refreshTree();
  };

  const handleDeleteItem = async (id: number, name: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    await deleteLibraryFile(id);
    setStatusMessage(`Deleted "${name}".`);
    await refreshTree();
  };

  const handleCheckUpgrades = async () => {
    setUpgradeBusy(true);
    setUpgradeMsg('Checking for upgrades...');
    const res = await runLibraryUpgradeCheck(upgradeUrl);
    setUpgradeMsg(res.message);
    setCanUndoUpgrade(hasUndoUpgradeBackup());
    setLedgerTick((t) => t + 1);
    setUpgradeBusy(false);
  };

  const handleUndoUpgrade = () => {
    const res = undoLastLibraryUpgrade();
    setUpgradeMsg(res.message);
    if (res.ok) {
      setUpgradeUrl('');
      setCanUndoUpgrade(false);
    }
  };

  const handleSaveBackup = () => {
    const ok = downloadRemovedInvestigationsBackup();
    setUpgradeMsg(
      ok ? 'Downloaded investigations-backup.json.' : 'No removed investigations backup found.'
    );
  };

  const handleDeleteBackup = () => {
    if (!confirmDeleteBackup) {
      setConfirmDeleteBackup(true);
      return;
    }
    deleteRemovedInvestigationsBackup();
    setConfirmDeleteBackup(false);
    setHasRemovedBackup(false);
    setUpgradeMsg('Removed investigations backup deleted.');
  };

  const renderFolder = (node: LibraryFolderNode, depth: number): React.ReactNode => {
    const childFolders = Object.values(node.children);
    const total = countFolderItems(node);
    const isSearching = searchQuery.trim().length > 0;
    const isOpen = isSearching || Boolean(openFolders[node.fullPath]);

    return (
      <div
        key={node.fullPath}
        className={
          depth > 0
            ? 'ml-3 sm:ml-5 border-l border-slate-200 dark:border-[#2A2E39] pl-2.5 sm:pl-3'
            : ''
        }
      >
        <button
          type="button"
          onClick={() => toggleFolder(node.fullPath)}
          aria-expanded={isOpen}
          className="w-full flex items-center justify-between gap-2 py-2.5 px-2 rounded-md text-left hover:bg-slate-100/80 dark:hover:bg-[#2A2E39]/50 transition-colors min-h-[44px]"
        >
          <span className="flex items-center gap-2 min-w-0">
            {isOpen ? (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <Folder className="w-4 h-4 text-[var(--scav-accent,#2962FF)] shrink-0" />
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {node.name}
            </span>
          </span>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
            {total}
          </span>
        </button>

        {isOpen && (
          <div className="space-y-1 pb-1">
            {childFolders.map((child) => renderFolder(child, depth + 1))}

            {node.items.map((item) => {
              const previewText = openPreviews[item.key];
              const isExpanded = previewText !== undefined;
              const isMoving = movingKey === item.key;
              const isConfirmingDel = item.id !== undefined && confirmDeleteId === item.id;
              const canSendToCase = hasActiveCase && (item.text !== null || Boolean(item.makeText));

              return (
                <div
                  key={item.key}
                  className="py-2.5 px-2.5 ml-2 rounded-md bg-slate-50/70 dark:bg-[#131722]/60 border border-slate-200/80 dark:border-[#2A2E39] space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <div className="w-full sm:w-auto min-w-0 sm:flex-1">
                      <div className="flex items-start gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 break-words leading-snug">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 pl-6 mt-0.5 break-words">
                        {SOURCE_LABELS[item.source]}
                        {item.addedAt ? ` · ${item.addedAt.slice(0, 10)}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto sm:shrink-0 pl-6 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => handleOpenItem(item)}
                        className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] transition-colors whitespace-nowrap min-h-[38px]"
                      >
                        {item.blob && item.text === null
                          ? 'Download'
                          : isExpanded
                          ? 'Hide'
                          : 'Open'}
                      </button>

                      {canSendToCase && (
                        <button
                          type="button"
                          onClick={() => {
                            const content = item.text ?? item.makeText?.() ?? '';
                            if (content.trim()) {
                              onSendTextToCase(item.name, content);
                              setStatusMessage(`Added "${item.name}" to active case sources.`);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] transition-colors whitespace-nowrap min-h-[38px]"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>Use in case</span>
                        </button>
                      )}

                      {(item.text !== null || Boolean(item.makeText)) && (
                        <button
                          type="button"
                          onClick={() => {
                            const content = item.text ?? item.makeText?.() ?? '';
                            if (content) {
                              downloadTextNote(item.name, content);
                              setStatusMessage(`Saved a copy of "${item.name}" to your device.`);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-300 hover:border-[var(--scav-accent,#2962FF)] transition-colors whitespace-nowrap min-h-[38px]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Save copy</span>
                        </button>
                      )}

                      {item.source !== 'study-guide' && (
                        <button
                          type="button"
                          onClick={() => setMovingKey(isMoving ? null : item.key)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-300 hover:border-[var(--scav-accent,#2962FF)] transition-colors whitespace-nowrap min-h-[38px]"
                        >
                          <FolderInput className="w-3.5 h-3.5" />
                          <span>Move</span>
                        </button>
                      )}

                      {item.id !== undefined && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteItem(item.id!, item.name)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap min-h-[38px] ${
                            isConfirmingDel
                              ? 'border-red-500 bg-red-600 text-white'
                              : 'border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-red-600 dark:text-red-400 hover:border-red-400'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isConfirmingDel ? 'Tap again' : 'Delete'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isMoving && (
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Choose folder for ${item.name}`}
                        defaultValue=""
                        onChange={(e) => handleMoveItem(item, e.target.value)}
                        className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-900 dark:text-slate-100"
                      >
                        <option value="">Choose a destination folder...</option>
                        {validPaths.map((p) => (
                          <option key={p} value={p}>
                            {p.replace(/^School\/[^/]+Phase\//, '')}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setMovingKey(null)}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {isExpanded && (
                    <pre className="p-3 rounded-md bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap overflow-x-auto max-h-80">
                      {previewText}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header & controls */}
      <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
              Library
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              No browser extensions or risky downloads needed. Save free reference articles, install
              safe built-in starter packs in one tap, and keep your files organized offline.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular pt-0.5">
              <span>{uploadedCount} saved</span>
              <span aria-hidden="true">·</span>
              <span>{totalItems} total items</span>
              <span aria-hidden="true">·</span>
              <span>{evoLedger.length} recorded errors</span>
            </div>
          </div>

          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] shrink-0"
            role="group"
            aria-label="Interface visual theme"
          >
            <button
              type="button"
              onClick={() => onChangeVisualTheme('modern')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                visualTheme === 'modern'
                  ? 'bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Modern
            </button>
            <button
              type="button"
              onClick={() => onChangeVisualTheme('classic')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                visualTheme === 'classic'
                  ? 'bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Classic Theme
            </button>
          </div>
        </div>

        {/* One-tap novice setup banner */}
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              One-tap safe setup
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Adds plain-English beginner guides and turns on recommended built-in packs
              automatically. Saves a backup checkpoint first so you can undo anytime.
            </p>
          </div>
          <button
            type="button"
            disabled={setupBusy}
            onClick={() => void handleOneClickSetup()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{setupBusy ? 'Setting up...' : 'Set up everything for me'}</span>
          </button>
        </div>

        {/* Section switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#131722] rounded-lg overflow-x-auto w-fit max-w-full">
          <button
            type="button"
            onClick={() => setSection('files')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              section === 'files'
                ? 'bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>My Files &amp; Folders</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('discover')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              section === 'discover'
                ? 'bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Find Free Articles</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('upgrades')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              section === 'upgrades'
                ? 'bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Starter Packs &amp; Backups</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLedgerTick((t) => t + 1);
              setSection('diagnostics');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              section === 'diagnostics'
                ? 'bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Undo &amp; Error Log</span>
          </button>
        </div>
      </section>

      {isOffline && (
        <div className="px-4 py-2.5 rounded-lg border border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
          You are offline right now. Your saved Library files, notes, and backups still work
          normally; web article search will come back when you reconnect.
        </div>
      )}

      {!lastBackupAt && uploadedCount > 0 && (
        <div className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
          <span>
            You have <span className="font-semibold font-mono-tabular">{uploadedCount}</span>{' '}
            saved item{uploadedCount === 1 ? '' : 's'} stored only in this browser. Download a
            safety copy so you never lose them.
          </span>
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => void handleExportFullBackup()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95 disabled:opacity-50 whitespace-nowrap min-h-[36px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{backupBusy ? 'Saving...' : 'Download backup'}</span>
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/80 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="px-4 py-2.5 rounded-lg border border-red-200 dark:border-red-800/80 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* FILES & FOLDERS */}
      {section === 'files' && (
        <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4 space-y-1">
              <label
                htmlFor="library-country"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Country curriculum
              </label>
              <select
                id="library-country"
                value={countryCode}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-slate-100 min-h-[44px]"
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5 space-y-1">
              <label
                htmlFor="library-search"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Search library
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="library-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search file names or text..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-slate-100 min-h-[44px]"
                />
              </div>
            </div>

            <div className="md:col-span-3 flex flex-col sm:flex-row md:flex-col lg:flex-row gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={(e) => void handleFileUpload(e.target.files)}
                className="hidden"
                id="library-file-upload"
              />
              <button
                type="button"
                onClick={() => setShowNoteComposer((prev) => !prev)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white hover:border-[var(--scav-accent,#2962FF)] transition-colors min-h-[44px] whitespace-nowrap"
              >
                <PenLine className="w-4 h-4" />
                <span>Quick note</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white hover:border-[var(--scav-accent,#2962FF)] transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                <span>Add files</span>
              </button>
            </div>
          </div>

          {showNoteComposer && (
            <form
              onSubmit={(e) => void handleSaveQuickNote(e)}
              className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Save a quick note offline
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNoteComposer(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Close
                </button>
              </div>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Title (e.g. Grade 10 Maths Notes or News Quote)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-900 dark:text-slate-100 min-h-[42px]"
              />
              <textarea
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                rows={4}
                placeholder="Paste a paragraph, message, study summary, or reminder here..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-900 dark:text-slate-100"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Tip: include a grade and subject in the title to sort automatically.
                </span>
                <button
                  type="submit"
                  disabled={noteBusy || !noteTitle.trim() || !noteBody.trim()}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95 disabled:opacity-50 min-h-[40px] whitespace-nowrap"
                >
                  {noteBusy ? 'Saving...' : 'Save to Library'}
                </button>
              </div>
            </form>
          )}

          <div className="border-t border-slate-200 dark:border-[#2A2E39] pt-3">
            {loading ? (
              <div className="space-y-2 py-4">
                <div className="h-10 rounded-md bg-slate-100 dark:bg-[#131722] animate-pulse" />
                <div className="h-10 rounded-md bg-slate-100 dark:bg-[#131722] animate-pulse" />
                <div className="h-10 rounded-md bg-slate-100 dark:bg-[#131722] animate-pulse" />
              </div>
            ) : tree && Object.keys(tree.children).length > 0 ? (
              <div className="space-y-1">
                {Object.values(tree.children).map((folder) => renderFolder(folder, 0))}
              </div>
            ) : (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Nothing found in your library
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {searchQuery.trim()
                    ? 'Try a different search term or clear your filter.'
                    : 'Tap "Set up everything for me" above to add starter guides right away.'}
                </p>
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)]"
                  >
                    Clear search
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* FIND FREE ARTICLES (No Downloads / No Extensions Needed) */}
      {section === 'discover' && (
        <div className="space-y-4">
          <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Find free articles safely
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Search Wikipedia and OpenAlex research papers right here—no accounts, no keys, and
                no browser extensions required. Save any result straight into your offline Library.
              </p>
            </div>

            <form
              onSubmit={(e) => void handleDiscoverSearch(e)}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={discoverQuery}
                  onChange={(e) => setDiscoverQuery(e.target.value)}
                  placeholder="Try: Grade 12 algebra, climate policy, water infrastructure..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-slate-100 min-h-[44px]"
                />
              </div>
              <button
                type="submit"
                disabled={discoverBusy || !discoverQuery.trim()}
                className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95 disabled:opacity-50 min-h-[44px] whitespace-nowrap"
              >
                {discoverBusy ? 'Searching...' : 'Search'}
              </button>
            </form>

            {discoverErrors.length > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                {discoverErrors.join(' ')}
              </p>
            )}

            {discoverBusy ? (
              <div className="space-y-2 pt-2">
                <div className="h-16 rounded-lg bg-slate-100 dark:bg-[#131722] animate-pulse" />
                <div className="h-16 rounded-lg bg-slate-100 dark:bg-[#131722] animate-pulse" />
              </div>
            ) : discoverResults.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-lg">
                {discoverResults.map((item) => {
                  const isSaved = Boolean(savedResultIds[item.id]);
                  return (
                    <div key={item.id} className="p-3.5 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                        <div className="w-full sm:w-auto min-w-0 sm:flex-1 space-y-0.5">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                            {item.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 break-words">
                            {item.source}
                            {item.date ? ` · ${item.date}` : ''}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto sm:shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleSaveArticle(item)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap min-h-[38px] ${
                              isSaved
                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                : 'border-[var(--scav-accent,#2962FF)] bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95'
                            }`}
                          >
                            {isSaved ? 'Saved' : 'Save to Library'}
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] min-h-[38px]"
                          >
                            <span>View</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.snippet}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : hasSearchedDiscover ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                No matching articles found. Try a shorter or simpler search phrase.
              </p>
            ) : null}
          </section>

          <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Trusted free websites &amp; recommended search prompts
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Click any repository or education site to expand its best field and exact search prompt, copy it, or search right here.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!trustedSectionMinimized && (
                  <button
                    type="button"
                    onClick={() => {
                      const allOpen = TRUSTED_FREE_RESOURCES.every((r) => expandedTrustedUrls[r.url]);
                      if (allOpen) {
                        setExpandedTrustedUrls({});
                      } else {
                        const next: Record<string, boolean> = {};
                        TRUSTED_FREE_RESOURCES.forEach((r) => {
                          next[r.url] = true;
                        });
                        setExpandedTrustedUrls(next);
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] min-h-[36px]"
                  >
                    {TRUSTED_FREE_RESOURCES.every((r) => expandedTrustedUrls[r.url])
                      ? 'Minimize all'
                      : 'Expand all'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTrustedSectionMinimized((v) => !v)}
                  aria-expanded={!trustedSectionMinimized}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] min-h-[36px]"
                >
                  {trustedSectionMinimized ? (
                    <>
                      Expand <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      Minimize <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {!trustedSectionMinimized && (
              <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-lg overflow-hidden">
                {TRUSTED_FREE_RESOURCES.map((res) => {
                  const isOpen = Boolean(expandedTrustedUrls[res.url]);
                  const isCopied = copiedTrustedKey === res.url;
                  return (
                    <div key={res.url} className="bg-white dark:bg-[#1E222D]">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTrustedUrls((prev) => ({
                            ...prev,
                            [res.url]: !prev[res.url],
                          }))
                        }
                        aria-expanded={isOpen}
                        className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#131722]/60 transition-colors min-h-[44px]"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {res.name}{' '}
                            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                              · {res.category}
                            </span>
                          </div>
                          <div className="text-[11px] font-medium text-blue-700 dark:text-blue-400 truncate">
                            Field: {res.field}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                          {isOpen ? (
                            <>
                              Minimize <ChevronUp className="w-4 h-4" />
                            </>
                          ) : (
                            <>
                              Expand <ChevronDown className="w-4 h-4" />
                            </>
                          )}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-100 dark:border-[#2A2E39] bg-slate-50/70 dark:bg-[#131722]/50 space-y-2.5">
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {res.description}
                          </p>
                          <div className="text-xs text-slate-800 dark:text-slate-200">
                            <span className="font-semibold">Field:</span> {res.field}
                          </div>
                          <div className="space-y-1">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Exact Prompt
                            </div>
                            <div className="p-2.5 rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] font-mono-tabular text-xs text-slate-800 dark:text-slate-200 break-words select-all">
                              {res.exactPrompt}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(res.exactPrompt).catch(() => {});
                                setCopiedTrustedKey(res.url);
                                window.setTimeout(() => setCopiedTrustedKey(null), 1800);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] min-h-[38px]"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                                </>
                              ) : (
                                <>
                                  <Clipboard className="w-3.5 h-3.5" /> Copy prompt
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={discoverBusy}
                              onClick={() => void handleDiscoverSearch(undefined, res.exactPrompt)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95 disabled:opacity-50 min-h-[38px]"
                            >
                              <Search className="w-3.5 h-3.5" />
                              Search Free Articles here
                            </button>
                            <a
                              href={res.searchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] min-h-[38px]"
                            >
                              <span>Open official search</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* STARTER PACKS & BACKUPS */}
      {section === 'upgrades' && (
        <div className="space-y-4">
          {/* Full Portable Backup & Storage Safety (essential novice protection) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Back up everything &amp; restore
                </h2>
                <ShieldCheck className="w-5 h-5 text-[var(--scav-accent,#2962FF)] shrink-0" />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Download one single safe file containing your saved Library notes &amp; PDFs (up to
                10 MB each), investigation cases, ADRE documents, folder arrangement, country
                choice, theme, and built-in packs. Private API keys are never included.
              </p>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                Last backup:{' '}
                {lastBackupAt ? lastBackupAt.slice(0, 16).replace('T', ' ') : 'Not yet saved'}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void handleExportFullBackup()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95 disabled:opacity-50 min-h-[40px] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{backupBusy ? 'Preparing...' : 'Back up everything'}</span>
                </button>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleImportFullBackup(e.target.files)}
                  className="hidden"
                  id="library-backup-import"
                />
                <button
                  type="button"
                  disabled={restoreBusy}
                  onClick={() => backupInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-800 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] disabled:opacity-50 min-h-[40px] whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{restoreBusy ? 'Restoring...' : 'Restore from backup'}</span>
                </button>
              </div>
            </section>

            <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Storage safety
                </h2>
                <HardDrive className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {storageInfo?.persisted
                  ? 'Protected storage is active—your browser has been asked not to wipe your saved files automatically.'
                  : 'Ask your browser to lock your saved files so it does not clear them automatically when space gets tight.'}
              </p>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono-tabular text-slate-600 dark:text-slate-300">
                  <span>Used: {formatStorageBytes(storageInfo?.usageBytes ?? null)}</span>
                  <span>Space: {formatStorageBytes(storageInfo?.quotaBytes ?? null)}</span>
                </div>
                {storageInfo?.percentUsed !== null && storageInfo?.percentUsed !== undefined && (
                  <progress
                    max={100}
                    value={Math.max(2, Math.round(storageInfo.percentUsed))}
                    aria-label="Browser storage used"
                    className="w-full h-2 rounded-full overflow-hidden accent-[var(--scav-accent,#2962FF)] bg-slate-100 dark:bg-[#131722]"
                  />
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={persistBusy || Boolean(storageInfo?.persisted)}
                  onClick={() => void handleProtectStorage()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-800 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] disabled:opacity-50 min-h-[40px] whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {storageInfo?.persisted
                      ? 'Storage protected'
                      : persistBusy
                      ? 'Asking browser...'
                      : 'Protect my storage'}
                  </span>
                </button>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Safe built-in starter packs
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Install all recommended built-in templates, academic search connectors, and teaching
                guides with one button. Nothing is downloaded from unknown sites.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={setupBusy}
                  onClick={() => void handleOneClickSetup()}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95 disabled:opacity-50 min-h-[40px] whitespace-nowrap"
                >
                  {setupBusy ? 'Installing...' : 'Install recommended packs'}
                </button>
                <button
                  type="button"
                  disabled={!canUndoUpgrade}
                  onClick={handleUndoUpgrade}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] disabled:opacity-40 min-h-[40px] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Undo last change</span>
                </button>
              </div>
              {upgradeMsg && (
                <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">{upgradeMsg}</p>
              )}
            </section>

            <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Removed investigations backup
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {hasRemovedBackup
                  ? 'A safety backup from a previous workspace reset is stored locally in this browser.'
                  : 'No removed investigations backup is currently stored in this browser.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveBackup}
                  disabled={!hasRemovedBackup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-800 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] disabled:opacity-40 min-h-[40px] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save backup file</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeleteBackup}
                  disabled={!hasRemovedBackup}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border disabled:opacity-40 min-h-[40px] whitespace-nowrap ${
                    confirmDeleteBackup
                      ? 'border-red-500 bg-red-600 text-white'
                      : 'border-slate-200 dark:border-[#2A2E39] text-red-600 dark:text-red-400 hover:border-red-400'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{confirmDeleteBackup ? 'Tap again to delete' : 'Delete backup'}</span>
                </button>
              </div>
            </section>
          </div>

          <details className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl">
            <summary className="cursor-pointer text-sm font-medium text-slate-700 dark:text-slate-300">
              Advanced (optional): Connect a custom GitHub update link
            </summary>
            <div className="pt-3 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Most users can skip this. Only enter a raw GitHub link if you manage your own pack
                list. Executable scripts are automatically blocked.
              </p>
              <input
                id="library-upgrade-url"
                type="url"
                value={upgradeUrl}
                onChange={(e) => setUpgradeUrl(e.target.value)}
                placeholder="https://raw.githubusercontent.com/..."
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-slate-100 min-h-[44px]"
              />
              <button
                type="button"
                disabled={upgradeBusy}
                onClick={() => void handleCheckUpgrades()}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-800 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] disabled:opacity-50 min-h-[40px] whitespace-nowrap"
              >
                {upgradeBusy ? 'Checking...' : 'Save link and check'}
              </button>
            </div>
          </details>
        </div>
      )}

      {/* UNDO & ERROR LOG */}
      {section === 'diagnostics' && (
        <div className="space-y-4">
          <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Undo checkpoints &amp; error log
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Save a snapshot before making big changes, or restore an earlier one in a single
                  tap.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    createCheckpoint('Manual snapshot');
                    setLedgerTick((t) => t + 1);
                    setStatusMessage('Created checkpoint snapshot.');
                  }}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--scav-accent,#2962FF)] text-white hover:opacity-95 min-h-[40px] whitespace-nowrap"
                >
                  Save checkpoint
                </button>
                <button
                  type="button"
                  onClick={exportEvoLedgerJson}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] min-h-[40px] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export log</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearEvoLedger();
                    setLedgerTick((t) => t + 1);
                    setStatusMessage('Cleared recorded error log.');
                  }}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-red-400 hover:text-red-600 min-h-[40px] whitespace-nowrap"
                >
                  Clear log
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
                <div className="text-slate-500 dark:text-slate-400">Recorded errors</div>
                <div className="text-lg font-semibold font-mono-tabular text-slate-900 dark:text-white mt-0.5">
                  {evoLedger.length}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
                <div className="text-slate-500 dark:text-slate-400">Repeating issues</div>
                <div className="text-lg font-semibold font-mono-tabular text-slate-900 dark:text-white mt-0.5">
                  {evoLessons.length}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
                <div className="text-slate-500 dark:text-slate-400">Health check</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  {evoEval.status === 'no_mark'
                    ? 'Ready'
                    : evoEval.status === 'too_early'
                    ? 'Checking...'
                    : evoEval.status === 'rollback_recommended'
                    ? 'Restore recommended'
                    : 'Running smoothly'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Saved checkpoints ({evoCheckpoints.length})
              </h3>
              {evoCheckpoints.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No checkpoints saved yet. Checkpoints are created automatically before starter
                  packs or upgrades install.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-lg">
                  {[...evoCheckpoints].reverse().map((ckpt) => (
                    <div
                      key={ckpt.id}
                      className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {ckpt.label || ckpt.id}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {ckpt.at.slice(0, 19).replace('T', ' ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const res = rollbackToCheckpoint(ckpt.id);
                          setLedgerTick((t) => t + 1);
                          if (res.ok) setStatusMessage(res.message);
                          else setErrorMessage(res.message);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[var(--scav-accent,#2962FF)] whitespace-nowrap min-h-[36px]"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {evoLessons.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Repeating issue notes
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {evoLessons.slice(-8).reverse().map((l) => (
                    <li
                      key={`${l.signature}-${l.at}`}
                      className="p-2.5 rounded-md bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
                    >
                      <span className="font-medium text-slate-900 dark:text-white">{l.lesson}</span>
                      <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {' '}
                        · {l.at.slice(0, 19).replace('T', ' ')}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent errors ({Math.min(evoLedger.length, 15)} of {evoLedger.length})
              </h3>
              {evoLedger.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No errors recorded.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-lg max-h-72 overflow-y-auto">
                  {[...evoLedger].slice(-15).reverse().map((rec) => (
                    <div key={rec.id} className="p-3 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {rec.trigger.summary}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono-tabular shrink-0">
                          {rec.created_at.slice(11, 19)}
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {rec.hypothesis.cause}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
