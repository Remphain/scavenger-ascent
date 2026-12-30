import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Clipboard,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Lock,
  Play,
  Plus,
  Search,
  Server,
  Trash2,
} from 'lucide-react';
import type { InvestigationCase, SourceCategory, SourceDoc, TabKey } from '../types/investigation.ts';
import {
  fetchAllowlistedAdapterApi,
  getRuntimeMode,
  subscribeRuntimeMode,
  type ProxyAdapterId,
  type ProxyAdapterResultItem,
} from '../lib/api.ts';
import { FolderImportPanel } from './FolderImportPanel.tsx';
import { StagingAndCluesPanel } from './StagingAndCluesPanel.tsx';

interface SourcesTabProps {
  activeCase: InvestigationCase;
  isIngesting: boolean;
  extractingDocId: string | null;
  isExtractingBatch: boolean;
  onRunAutomatedIngestion: (query: string, adapters: string[]) => Promise<void>;
  onIngestUrl: (url: string, title?: string, provider?: string) => Promise<void>;
  onArchiveDocSnapshot?: (docId: string) => Promise<void>;
  onAddManualDoc: (doc: {
    title: string;
    url: string;
    provider: string;
    date: string;
    category: SourceCategory;
    text: string;
  }) => void;
  onExtractDoc: (doc: SourceDoc) => Promise<void>;
  onExtractAllPending: () => Promise<void>;
  onDeleteDoc: (docId: string) => void;
  onToggleSchedule: (enabled: boolean, intervalMinutes: number) => void;
  onImportFolderDocs?: (docs: SourceDoc[], summaryNote: string) => void;
  onUpdateCase?: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onNavigate?: (tab: TabKey, opts?: any) => void;
}

const CATEGORY_LABELS: Record<SourceCategory | 'all', string> = {
  all: 'All Sources',
  impartial_wire: 'Impartial Wire',
  public_broadcaster: 'Public Broadcaster',
  academic: 'Academic & Reference',
  primary_record: 'Primary Record',
  institutional: 'Institutional',
  media_reporting: 'Media Reporting',
  manual: 'Manual Entry',
};

export const SourcesTab: React.FC<SourcesTabProps> = ({
  activeCase,
  isIngesting,
  extractingDocId,
  isExtractingBatch,
  onRunAutomatedIngestion,
  onIngestUrl,
  onArchiveDocSnapshot,
  onAddManualDoc,
  onExtractDoc,
  onExtractAllPending,
  onDeleteDoc,
  onToggleSchedule,
  onImportFolderDocs,
  onUpdateCase,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState(activeCase.question);
  const [urlInput, setUrlInput] = useState('');
  const [urlTitle, setUrlTitle] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const [showManualForm, setShowManualForm] = useState(false);
  const [mTitle, setMTitle] = useState('');
  const [mUrl, setMUrl] = useState('');
  const [mProvider, setMProvider] = useState('');
  const [mDate, setMDate] = useState('');
  const [mCategory, setMCategory] = useState<SourceCategory>('primary_record');
  const [mText, setMText] = useState('');

  const [categoryFilter, setCategoryFilter] = useState<SourceCategory | 'all'>('all');
  const [textFilter, setTextFilter] = useState('');
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);

  const [runtimeMode, setRuntimeMode] = useState<'server' | 'standalone'>(() => getRuntimeMode());
  const [proxyQuery, setProxyQuery] = useState(activeCase.question || '');
  const [proxyBusyAdapter, setProxyBusyAdapter] = useState<ProxyAdapterId | null>(null);
  const [proxyError, setProxyError] = useState<string | null>(null);
  const [proxyResults, setProxyResults] = useState<ProxyAdapterResultItem[]>([]);
  const [proxySectionMinimized, setProxySectionMinimized] = useState(false);
  const [expandedProxyAdapters, setExpandedProxyAdapters] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [expandedPresets, setExpandedPresets] = useState<Record<string, boolean>>({});
  const [archivingDocId, setArchivingDocId] = useState<string | null>(null);

  useEffect(() => {
    setRuntimeMode(getRuntimeMode());
    return subscribeRuntimeMode(setRuntimeMode);
  }, []);

  const SOURCE_QUERY_PRESETS = [
    {
      id: 'arxiv_cs_cl',
      name: 'arXiv (Claim Verification & NLP)',
      field: 'arXiv · cs.CL / econ.GN',
      exactPrompt:
        'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction))',
      adapters: ['academic'],
      buildUrl: (q: string) =>
        `https://arxiv.org/search/?query=${encodeURIComponent(q)}&searchtype=all`,
    },
    {
      id: 'openalex_policy',
      name: 'OpenAlex (Peer-Reviewed Catalog)',
      field: 'OpenAlex Works · Policy, Economics & Governance',
      exactPrompt: 'public procurement conflict of interest beneficial ownership',
      adapters: ['academic'],
      buildUrl: (q: string) =>
        `https://openalex.org/works?filter=default.search:${encodeURIComponent(q)}`,
    },
    {
      id: 'crossref_doi',
      name: 'Crossref (DOI & Journal Records)',
      field: 'Crossref Metadata · Published Journals & Retractions',
      exactPrompt: 'financial disclosure lobbying corporate influence',
      adapters: ['academic'],
      buildUrl: (q: string) =>
        `https://search.crossref.org/?from_ui=yes&q=${encodeURIComponent(q)}`,
    },
    {
      id: 'wikipedia_bg',
      name: 'Wikipedia (Baseline Entities)',
      field: 'Wikipedia Reference · Named Entities & Chronology',
      exactPrompt: 'beneficial ownership registry procurement audit',
      adapters: ['academic'],
      buildUrl: (q: string) =>
        `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`,
    },
    {
      id: 'wires_gdelt',
      name: 'Impartial Wires & GDELT News',
      field: 'BBC · NPR · UN News · DW · GDELT Global Index',
      exactPrompt: 'parliamentary committee inquiry contract award disclosure',
      adapters: ['impartial_news'],
      buildUrl: (q: string) =>
        `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&maxrecords=10&format=html`,
    },
    {
      id: 'primary_fec_lda_fara',
      name: 'Keyless Public Records (FEC · LDA · FARA)',
      field: 'Federal Register · FEC Schedule A · Senate LDA · DOJ FARA',
      exactPrompt: 'Acme Corp',
      adapters: ['primary_records'],
      buildUrl: (q: string) =>
        `https://lda.senate.gov/filings/public/filing/search/?registrant_name=${encodeURIComponent(q)}`,
    },
  ];

  const PROXY_ADAPTERS: Array<{
    id: ProxyAdapterId;
    label: string;
    host: string;
    fieldLabel: string;
    exactPrompt: string;
    siteUrl: string;
    buildSearchUrl: (q: string) => string;
    description: string;
  }> = [
    {
      id: 'sec_edgar',
      label: 'SEC EDGAR',
      host: 'efts.sec.gov / www.sec.gov',
      fieldLabel: 'Corporate & Financial Disclosures (10-K, 10-Q, 8-K, DEF 14A)',
      exactPrompt: '"related party transaction" "beneficial owner" "10-K"',
      siteUrl: 'https://www.sec.gov/edgar/searchedgar/companysearch',
      buildSearchUrl: (q: string) =>
        `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(q)}`,
      description: 'US corporate filings, proxy statements, and beneficial ownership disclosures.',
    },
    {
      id: 'courtlistener',
      label: 'CourtListener',
      host: 'www.courtlistener.com',
      fieldLabel: 'Case Law · Federal & State Court Dockets',
      exactPrompt: '"breach of fiduciary duty" OR "conflict of interest" procurement',
      siteUrl: 'https://www.courtlistener.com/',
      buildSearchUrl: (q: string) =>
        `https://www.courtlistener.com/?q=${encodeURIComponent(q)}`,
      description: 'US federal and state court opinions, filings, and dockets.',
    },
    {
      id: 'opencorporates',
      label: 'OpenCorporates',
      host: 'api.opencorporates.com',
      fieldLabel: 'Global Corporate Registry · Officers & Directorships',
      exactPrompt: 'Holdings Limited director beneficial ownership',
      siteUrl: 'https://opencorporates.com/',
      buildSearchUrl: (q: string) =>
        `https://opencorporates.com/companies?q=${encodeURIComponent(q)}`,
      description: 'Global corporate registry search for companies and officers across jurisdictions.',
    },
  ];

  const handleRunProxyAdapter = async (adapter: ProxyAdapterId, overrideQuery?: string) => {
    const q = (overrideQuery ?? (proxyQuery.trim() || searchQuery.trim())).trim();
    if (!q) {
      setProxyError('Enter a search query first or click "Load & Query" inside an expanded card.');
      return;
    }
    if (overrideQuery !== undefined) {
      setProxyQuery(q);
    }
    setProxyBusyAdapter(adapter);
    setProxyError(null);
    setProxyResults([]);
    try {
      const res = await fetchAllowlistedAdapterApi(adapter, q);
      setProxyResults(res.items || []);
      if (!res.items?.length) {
        setProxyError(`No records returned from ${adapter} for "${q}".`);
      }
    } catch (err: any) {
      setProxyError(err?.message || `Failed to query ${adapter}.`);
    } finally {
      setProxyBusyAdapter(null);
    }
  };

  const filteredDocs = activeCase.docs.filter((doc) => {
    if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
    if (textFilter.trim()) {
      const q = textFilter.toLowerCase();
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.provider.toLowerCase().includes(q) ||
        doc.text.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleIngestUrl = async () => {
    if (!urlInput.trim()) return;
    setIsFetchingUrl(true);
    setUrlError(null);
    try {
      await onIngestUrl(urlInput.trim(), urlTitle.trim() || undefined);
      setUrlInput('');
      setUrlTitle('');
    } catch (err: any) {
      setUrlError(err?.message || 'Failed to fetch URL.');
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mTitle.trim() || !mText.trim()) return;
    onAddManualDoc({
      title: mTitle.trim(),
      url: mUrl.trim(),
      provider: mProvider.trim() || 'Manual Archive',
      date: mDate.trim(),
      category: mCategory,
      text: mText.trim(),
    });
    setMTitle('');
    setMUrl('');
    setMProvider('');
    setMDate('');
    setMText('');
    setShowManualForm(false);
  };

  const scheduleEnabled = Boolean(activeCase.ingestionSchedule?.enabled);
  const intervalMinutes = activeCase.ingestionSchedule?.intervalMinutes || 60;
  const unextractedCount = activeCase.docs.filter((d) => !d.extracted).length;

  return (
    <div className="space-y-6">
      {/* Whole-Folder & Archive Auto-Importer */}
      {onImportFolderDocs && (
        <FolderImportPanel
          existingDocs={activeCase.docs}
          onImportDocs={onImportFolderDocs}
        />
      )}

      {/* Ingestion Controls */}
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-200 dark:border-zinc-800 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
              Sources &amp; Ingestion
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Search news wires, academic indices &amp; public records, or paste a URL/excerpt.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {showManualForm ? 'Hide Form' : 'Add Source'}
            </button>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('scav_3d', { mode3d: 'corpus' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-600 hover:text-white transition-colors whitespace-nowrap"
                title="Open full interactive 3D document pillars with OrbitControls"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>3D Knowledge Pillars →</span>
              </button>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleEnabled}
                onChange={(e) => onToggleSchedule(e.target.checked, intervalMinutes)}
                className="h-4 w-4 rounded border-stone-300 text-blue-700"
              />
              <Clock className="w-3.5 h-3.5 text-stone-500" />
              <span className="whitespace-nowrap">Auto-refresh every</span>
            </label>
            <select
              value={intervalMinutes}
              onChange={(e) => onToggleSchedule(scheduleEnabled, Number(e.target.value))}
              className="px-2 py-1 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              <option value={15}>15 min</option>
              <option value={60}>60 min</option>
              <option value={240}>4 hr</option>
            </select>
          </div>
        </div>

        {/* Multi-Database Query Bar */}
        <div data-tutor="sources-search" className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-6 min-w-0">
            <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1.5">
              Autonomous Database & News Query
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter topic, person, institution, or legislation..."
                className="flex-1 min-w-0 w-full px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <button
                disabled={isIngesting || !searchQuery.trim()}
                onClick={() =>
                  onRunAutomatedIngestion(searchQuery.trim(), [
                    'impartial_news',
                    'academic',
                    'primary_records',
                  ])
                }
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap min-h-[40px]"
              >
                {isIngesting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                Ingest All
              </button>
            </div>
          </div>

          {/* Direct URL Fetch */}
          <div className="lg:col-span-6 min-w-0">
            <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1.5">
              Ingest Specific Article or Filing URL
            </label>
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://..."
                className="w-full sm:flex-1 min-w-0 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <button
                disabled={isFetchingUrl || !urlInput.trim()}
                onClick={handleIngestUrl}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:bg-stone-800 dark:hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap min-h-[40px]"
              >
                {isFetchingUrl ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                Fetch URL
              </button>
              <button
                onClick={() => setShowManualForm((v) => !v)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Manually
              </button>
            </div>
            {urlError && (
              <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{urlError}</p>
            )}
          </div>
        </div>

        {/* Field & Exact Prompt Presets (Expand / Minimize) */}
        <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPresetsOpen((v) => !v)}
              aria-expanded={presetsOpen}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-zinc-200 hover:text-blue-700 dark:hover:text-blue-400 min-h-[36px]"
            >
              {presetsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              Field &amp; Exact Prompt Presets (arXiv, OpenAlex, Crossref, Wikipedia, Wires &amp; Records)
            </button>
            {presetsOpen && (
              <button
                type="button"
                onClick={() => {
                  const allOpen = SOURCE_QUERY_PRESETS.every((p) => expandedPresets[p.id]);
                  if (allOpen) {
                    setExpandedPresets({});
                  } else {
                    const next: Record<string, boolean> = {};
                    SOURCE_QUERY_PRESETS.forEach((p) => {
                      next[p.id] = true;
                    });
                    setExpandedPresets(next);
                  }
                }}
                className="px-2.5 py-1 text-[11px] font-medium rounded border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-200 hover:border-blue-600"
              >
                {SOURCE_QUERY_PRESETS.every((p) => expandedPresets[p.id])
                  ? 'Minimize all'
                  : 'Expand all'}
              </button>
            )}
          </div>

          {presetsOpen && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {SOURCE_QUERY_PRESETS.map((preset) => {
                const isOpen = Boolean(expandedPresets[preset.id]);
                const copyId = `preset_${preset.id}`;
                const activeUrl = preset.buildUrl(preset.exactPrompt);
                return (
                  <div
                    key={preset.id}
                    className="rounded-md border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/60 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPresets((prev) => ({ ...prev, [preset.id]: !prev[preset.id] }))
                      }
                      aria-expanded={isOpen}
                      className="w-full p-2.5 text-left flex items-center justify-between gap-2 hover:bg-stone-100 dark:hover:bg-zinc-900 transition-colors min-h-[42px]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 truncate">
                          {preset.name}
                        </div>
                        <div className="text-[11px] text-blue-700 dark:text-blue-400 truncate">
                          {preset.field}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-stone-500 dark:text-zinc-400 shrink-0">
                        {isOpen ? 'Minimize' : 'Expand'}
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-2.5 pb-2.5 pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2 text-xs">
                        <div className="text-stone-700 dark:text-zinc-300">
                          <span className="font-semibold">Field:</span> {preset.field}
                        </div>
                        <div className="p-2 rounded border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 font-mono-tabular text-[11px] text-stone-800 dark:text-zinc-200 break-words select-all">
                          {preset.exactPrompt}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(preset.exactPrompt).catch(() => {});
                              setCopiedKey(copyId);
                              window.setTimeout(() => setCopiedKey(null), 1800);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-blue-600"
                          >
                            {copiedKey === copyId ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Clipboard className="w-3 h-3" /> Copy prompt
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isIngesting}
                            onClick={() => {
                              setSearchQuery(preset.exactPrompt);
                              void onRunAutomatedIngestion(preset.exactPrompt, preset.adapters);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                          >
                            {isIngesting ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Search className="w-3 h-3" />
                            )}
                            Load &amp; Ingest
                          </button>
                          <a
                            href={activeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-blue-600"
                          >
                            Open official search <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Manual Document Entry */}
        {showManualForm && (
          <form
            onSubmit={handleManualSubmit}
            className="pt-4 border-t border-stone-200 dark:border-zinc-800 space-y-3"
          >
            <div className="text-xs font-semibold text-stone-800 dark:text-zinc-200">
              Add Primary Document or Excerpt Manually
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                required
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                placeholder="Document title *"
                className="md:col-span-2 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <input
                value={mProvider}
                onChange={(e) => setMProvider(e.target.value)}
                placeholder="Publisher / Institution"
                className="px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <select
                value={mCategory}
                onChange={(e) => setMCategory(e.target.value as SourceCategory)}
                className="px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                <option value="primary_record">Primary Record</option>
                <option value="impartial_wire">Impartial Wire</option>
                <option value="academic">Academic</option>
                <option value="institutional">Institutional</option>
                <option value="media_reporting">Media Reporting</option>
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="url"
                value={mUrl}
                onChange={(e) => setMUrl(e.target.value)}
                placeholder="Source URL (optional)"
                className="px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <input
                type="date"
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
            </div>
            <textarea
              required
              rows={4}
              value={mText}
              onChange={(e) => setMText(e.target.value)}
              placeholder="Paste verbatim source text for tone analysis and quote-verified extraction..."
              className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
              >
                Store in Vault
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Recent Ingestion Log */}
        {activeCase.searches.length > 0 && (
          <div className="pt-4 border-t border-stone-200 dark:border-zinc-800">
            <div className="text-xs font-medium text-stone-600 dark:text-zinc-400 mb-2">
              Recent Ingestion Runs
            </div>
            <div className="space-y-2">
              {activeCase.searches.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="text-xs text-stone-600 dark:text-zinc-300 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Query "{s.q}" · {s.adapters.join(', ')}
                    </span>
                    <span className="font-mono-tabular text-stone-500 dark:text-zinc-400">
                      {s.dedupedCount} stored ({s.count} fetched) ·{' '}
                      {new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {s.errors && s.errors.length > 0 && (
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded px-2.5 py-1">
                      Notice: {s.errors.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Primary Record Adapters (Allowlisted Same-Origin Express Proxy) */}
      <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Server className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Primary Record Adapters (SEC EDGAR · CourtListener · OpenCorporates)
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Expand any registry card to copy its field prompt, open a pre-filled official search, or run an automated query.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded border ${
                runtimeMode === 'server'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
              }`}
            >
              {runtimeMode === 'server' ? 'Full Mode · Proxy Active' : 'Standalone · Direct Site Search'}
            </span>
            {!proxySectionMinimized && (
              <button
                type="button"
                onClick={() => {
                  const allOpen = PROXY_ADAPTERS.every((a) => expandedProxyAdapters[a.id]);
                  if (allOpen) {
                    setExpandedProxyAdapters({});
                  } else {
                    const next: Record<string, boolean> = {};
                    PROXY_ADAPTERS.forEach((a) => {
                      next[a.id] = true;
                    });
                    setExpandedProxyAdapters(next);
                  }
                }}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-stone-300 dark:border-zinc-700 hover:border-blue-600"
              >
                {PROXY_ADAPTERS.every((a) => expandedProxyAdapters[a.id])
                  ? 'Minimize all'
                  : 'Expand all'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setProxySectionMinimized((v) => !v)}
              aria-expanded={!proxySectionMinimized}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-stone-300 dark:border-zinc-700 hover:border-blue-600"
            >
              {proxySectionMinimized ? (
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

        {!proxySectionMinimized && (
          <>
            {runtimeMode === 'standalone' && (
              <div className="p-3 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Automated background look-ups for these 3 need Server mode; direct official searches below work immediately
                </div>
                <p>
                  Type any query below or expand a registry card to load its exact prompt—every card below opens a real pre-filled search on SEC EDGAR, CourtListener, or OpenCorporates, or runs keyless free database search right now.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isIngesting}
                    onClick={() => {
                      const fallbackQuery =
                        proxyQuery.trim() ||
                        searchQuery.trim() ||
                        activeCase.question?.trim() ||
                        activeCase.title?.trim() ||
                        'public procurement';
                      setSearchQuery(fallbackQuery);
                      void onRunAutomatedIngestion(fallbackQuery, [
                        'impartial_news',
                        'academic',
                        'primary_records',
                      ]);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-800 hover:bg-amber-900 text-white disabled:opacity-50"
                  >
                    {isIngesting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Search className="w-3.5 h-3.5" />
                    )}
                    Search Keyless Databases &amp; Registries
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={proxyQuery}
                onChange={(e) => setProxyQuery(e.target.value)}
                placeholder="Company name, person, ticker, or court case query (used for Open official search & server query)..."
                className="flex-1 px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {PROXY_ADAPTERS.map((ad) => {
                const isStandalone = runtimeMode === 'standalone';
                const isBusy = proxyBusyAdapter === ad.id;
                const isOpen = Boolean(expandedProxyAdapters[ad.id]);
                const copyId = `proxy_${ad.id}`;
                const activeQuery = proxyQuery.trim() || ad.exactPrompt;
                const prefilledUrl = ad.buildSearchUrl(activeQuery);

                return (
                  <div
                    key={ad.id}
                    className="rounded-md border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProxyAdapters((prev) => ({ ...prev, [ad.id]: !prev[ad.id] }))
                      }
                      aria-expanded={isOpen}
                      className="w-full p-3 text-left flex items-start justify-between gap-2 hover:bg-stone-50 dark:hover:bg-zinc-900/70 transition-colors min-h-[44px]"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                            {ad.label}
                          </span>
                          <span
                            className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                              isStandalone
                                ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                                : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300'
                            }`}
                          >
                            {isStandalone ? 'Direct search ready' : 'Proxy active'}
                          </span>
                        </div>
                        <div className="text-[11px] text-blue-700 dark:text-blue-400 truncate">
                          {ad.fieldLabel}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-stone-500 dark:text-zinc-400 shrink-0 mt-0.5">
                        {isOpen ? 'Minimize' : 'Expand'}
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-3 pb-3 pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2.5 text-xs">
                        <p className="text-[11px] text-stone-600 dark:text-zinc-300">
                          {ad.description}
                        </p>
                        <div className="text-[10px] font-mono text-stone-500 dark:text-zinc-400">
                          Host: {ad.host}
                        </div>
                        <div className="text-[11px] text-stone-700 dark:text-zinc-300">
                          <span className="font-semibold">Field:</span> {ad.fieldLabel}
                        </div>
                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400">
                            Exact Prompt
                          </div>
                          <div className="p-2 rounded border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 font-mono-tabular text-[11px] text-stone-800 dark:text-zinc-200 break-words select-all">
                            {ad.exactPrompt}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(ad.exactPrompt).catch(() => {});
                              setCopiedKey(copyId);
                              window.setTimeout(() => setCopiedKey(null), 1800);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded border border-stone-300 dark:border-zinc-700 hover:border-blue-600"
                          >
                            {copiedKey === copyId ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Clipboard className="w-3 h-3" /> Copy prompt
                              </>
                            )}
                          </button>

                          {isStandalone ? (
                            <button
                              type="button"
                              onClick={() => setProxyQuery(ad.exactPrompt)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded border border-stone-300 dark:border-zinc-700 hover:border-blue-600"
                            >
                              Load into search box
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRunProxyAdapter(ad.id, activeQuery)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Search className="w-3 h-3" />
                              )}
                              Load &amp; Query
                            </button>
                          )}

                          <a
                            href={prefilledUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Open official search
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {proxyError && (
          <p className="text-xs text-red-700 dark:text-red-400">{proxyError}</p>
        )}

        {proxyResults.length > 0 && (
          <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2">
            <div className="text-xs font-semibold text-stone-700 dark:text-zinc-300">
              Retrieved Primary Records ({proxyResults.length})
            </div>
            <div className="divide-y divide-stone-200 dark:divide-zinc-800 max-h-64 overflow-y-auto">
              {proxyResults.map((item) => (
                <div key={item.id} className="py-2 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-stone-900 dark:text-zinc-100 truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                      {item.provider}
                      {item.date ? ` · ${item.date}` : ''}
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-zinc-300 line-clamp-2">
                      {item.excerpt}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800"
                      >
                        Open
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onAddManualDoc({
                          title: item.title,
                          url: item.url,
                          provider: item.provider,
                          date: item.date,
                          category: 'primary_record',
                          text: `${item.title}\n${item.excerpt}`,
                        })
                      }
                      className="px-2 py-1 rounded bg-blue-700 text-white font-semibold hover:bg-blue-800"
                    >
                      Save to Vault
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Filter Toolbar & Corpus List */}
      <section data-tutor="sources-list" className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg">
        <div className="p-4 border-b border-stone-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-zinc-950 rounded-md">
            {(
              [
                'all',
                'impartial_wire',
                'public_broadcaster',
                'academic',
                'primary_record',
                'media_reporting',
              ] as const
            ).map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                    : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <input
              type="search"
              value={textFilter}
              onChange={(e) => setTextFilter(e.target.value)}
              placeholder="Filter corpus text..."
              className="px-3 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md flex-1 min-w-0 sm:flex-none sm:w-48"
            />
            {unextractedCount > 0 && (
              <button
                disabled={isExtractingBatch}
                onClick={onExtractAllPending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                {isExtractingBatch ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                Analyze All ({unextractedCount})
              </button>
            )}
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm font-medium text-stone-800 dark:text-zinc-200">
              No matching documents in vault
            </div>
            <p className="text-xs text-stone-500 dark:text-zinc-400 max-w-md mx-auto">
              Run an autonomous ingestion query above or add a primary source URL to begin building an impartial evidence corpus.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-200 dark:divide-zinc-800">
            {filteredDocs.map((doc) => {
              const isExpanded = expandedDocId === doc.id;
              const isRunning = extractingDocId === doc.id;
              return (
                <article key={doc.id} className="p-5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                        <span className="font-medium text-stone-700 dark:text-zinc-300">
                          {doc.provider}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[doc.category] || doc.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{doc.ret} text</span>
                        {typeof doc.pageCount === 'number' && doc.pageCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{doc.pageCount} pages</span>
                          </>
                        )}
                        {doc.fullTextStoredId && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              Vault {(doc.fullTextCharCount || doc.text.length).toLocaleString()} chars
                            </span>
                          </>
                        )}
                        {doc.date && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{doc.date}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            doc.extracted
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-amber-700 dark:text-amber-400 font-medium'
                          }
                        >
                          {doc.extracted ? 'Analyzed' : 'Pending analysis'}
                        </span>
                        {doc.originStatus && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                doc.originStatus === 'repeated_claim'
                                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                                  : doc.originStatus === 'primary_record'
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : 'text-stone-600 dark:text-zinc-300 font-medium'
                              }
                            >
                              {doc.originStatus === 'repeated_claim'
                                ? 'Repeated Copy (Clustered)'
                                : doc.originStatus === 'syndicated_wire'
                                ? 'Syndicated Wire'
                                : doc.originStatus === 'primary_record'
                                ? 'Primary Origin'
                                : 'Unique Lead'}
                            </span>
                          </>
                        )}
                        {doc.toneProfile && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-blue-700 dark:text-blue-400 font-medium">
                              Tone: {doc.toneProfile.tone.replace('_', ' ')}
                            </span>
                            {doc.toneProfile.certaintyLevel === 'speculative' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="px-1.5 py-0.5 rounded border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-semibold text-[10px] uppercase">
                                  Speculation
                                </span>
                              </>
                            )}
                            {doc.toneProfile.nlpMetrics && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular text-stone-600 dark:text-zinc-300">
                                  Subj {Math.round(doc.toneProfile.nlpMetrics.subjectivityScore * 100)}% · Attr{' '}
                                  {Math.round(doc.toneProfile.nlpMetrics.attributionRatio * 100)}%
                                </span>
                              </>
                            )}
                          </>
                        )}
                      </div>

                      <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100 leading-snug break-words">
                        {doc.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {doc.url && (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Source
                        </a>
                      )}
                      {doc.archivedSnapshotUrl ? (
                        <a
                          href={doc.archivedSnapshotUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={doc.archivedAt ? `Wayback snapshot captured ${doc.archivedAt}` : 'Wayback Machine archived snapshot'}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Snapshot
                        </a>
                      ) : (
                        onArchiveDocSnapshot &&
                        /^https?:\/\//i.test(doc.url || '') && (
                          <button
                            type="button"
                            disabled={archivingDocId === doc.id}
                            onClick={async () => {
                              setArchivingDocId(doc.id);
                              try {
                                await onArchiveDocSnapshot(doc.id);
                              } finally {
                                setArchivingDocId(null);
                              }
                            }}
                            title="Capture immutable Wayback Machine snapshot URL"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
                          >
                            {archivingDocId === doc.id && <Loader2 className="w-3 h-3 animate-spin" />}
                            Freeze Snapshot
                          </button>
                        )
                      )}
                      <button
                        disabled={isRunning}
                        onClick={() => onExtractDoc(doc)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:bg-stone-800 dark:hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
                      >
                        {isRunning && <Loader2 className="w-3 h-3 animate-spin" />}
                        {doc.extracted ? 'Re-analyze' : 'Extract & Tone'}
                      </button>
                      <button
                        onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                        aria-label="Toggle full text"
                        className="p-1.5 border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 min-w-[36px] min-h-[36px] flex items-center justify-center"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        onClick={() => onDeleteDoc(doc.id)}
                        aria-label="Remove document"
                        className="p-1.5 text-stone-400 hover:text-red-700 dark:hover:text-red-400 min-w-[36px] min-h-[36px] flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-stone-600 dark:text-zinc-300 leading-relaxed break-words">
                    {isExpanded ? doc.text : `${doc.text.slice(0, 320)}${doc.text.length > 320 ? '…' : ''}`}
                  </p>

                  {isExpanded && (
                    <div className="pt-2 space-y-2 text-xs text-stone-500 dark:text-zinc-400 border-t border-stone-100 dark:border-zinc-800">
                      <div className="font-mono-tabular break-all">
                        Identity Key: {doc.pubKey || '—'} · SHA-256: {doc.sha256 ? doc.sha256.slice(0, 24) + '…' : '—'}
                        {doc.clusterId ? ` · Cluster: ${doc.clusterId}` : ''}
                      </div>
                      {doc.originStatus === 'repeated_claim' && doc.repeatedFrom && (
                        <div className="text-amber-700 dark:text-amber-300 font-medium">
                          Syndication Alert: Text matches earlier/canonical cluster lead "{doc.repeatedFrom}" (not counted as independent corroboration).
                        </div>
                      )}
                      {doc.toneProfile && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-stone-700 dark:text-zinc-300">
                          <div>
                            <span className="font-semibold">Stated Premise: </span>
                            {doc.toneProfile.statedPremise || '—'}
                          </div>
                          <div>
                            <span className="font-semibold">Notable Omissions: </span>
                            {doc.toneProfile.notableOmissions.length
                              ? doc.toneProfile.notableOmissions.join('; ')
                              : 'None flagged'}
                          </div>
                          {doc.toneProfile.nlpMetrics && (
                            <div className="md:col-span-2 flex flex-wrap gap-3 text-[11px] font-mono-tabular text-stone-500 dark:text-zinc-400 pt-1">
                              <span>
                                Engine:{' '}
                                {doc.toneProfile.nlpMetrics.engineMode === 'hybrid_gemini_nlp'
                                  ? 'Hybrid Gemini + NLP'
                                  : 'Computational NLP'}
                              </span>
                              <span>Words: {doc.toneProfile.nlpMetrics.wordCount}</span>
                              <span>
                                Hedging: {Math.round(doc.toneProfile.nlpMetrics.hedgingDensity * 100)}%
                              </span>
                              <span>
                                Certainty: {Math.round(doc.toneProfile.nlpMetrics.certaintyDensity * 100)}%
                              </span>
                              {doc.toneProfile.nlpMetrics.topKeywords.length > 0 && (
                                <span>
                                  Keywords: {doc.toneProfile.nlpMetrics.topKeywords.join(', ')}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {onUpdateCase && (
        <StagingAndCluesPanel
          activeCase={activeCase}
          onUpdateCase={onUpdateCase}
          initialSubView="clues"
        />
      )}
    </div>
  );
};
