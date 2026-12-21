import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  Play,
  Plus,
  Search,
  Server,
  Trash2,
} from 'lucide-react';
import type { InvestigationCase, SourceCategory, SourceDoc } from '../types/investigation.ts';
import {
  fetchAllowlistedAdapterApi,
  getRuntimeMode,
  subscribeRuntimeMode,
  type ProxyAdapterId,
  type ProxyAdapterResultItem,
} from '../lib/api.ts';
import { FolderImportPanel } from './FolderImportPanel.tsx';

interface SourcesTabProps {
  activeCase: InvestigationCase;
  isIngesting: boolean;
  extractingDocId: string | null;
  isExtractingBatch: boolean;
  onRunAutomatedIngestion: (query: string, adapters: string[]) => Promise<void>;
  onIngestUrl: (url: string, title?: string, provider?: string) => Promise<void>;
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
  onAddManualDoc,
  onExtractDoc,
  onExtractAllPending,
  onDeleteDoc,
  onToggleSchedule,
  onImportFolderDocs,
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

  useEffect(() => {
    setRuntimeMode(getRuntimeMode());
    return subscribeRuntimeMode(setRuntimeMode);
  }, []);

  const PROXY_ADAPTERS: Array<{
    id: ProxyAdapterId;
    label: string;
    host: string;
    description: string;
  }> = [
    {
      id: 'sec_edgar',
      label: 'SEC EDGAR',
      host: 'efts.sec.gov / www.sec.gov',
      description: 'US corporate filings (10-K, 10-Q, 8-K, DEF 14A).',
    },
    {
      id: 'courtlistener',
      label: 'CourtListener',
      host: 'www.courtlistener.com',
      description: 'US federal and state court opinions and dockets.',
    },
    {
      id: 'opencorporates',
      label: 'OpenCorporates',
      host: 'api.opencorporates.com',
      description: 'Global corporate registry search across jurisdictions.',
    },
  ];

  const handleRunProxyAdapter = async (adapter: ProxyAdapterId) => {
    const q = proxyQuery.trim() || searchQuery.trim();
    if (!q) {
      setProxyError('Enter a search query first.');
      return;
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
          <div className="flex items-center gap-3 shrink-0">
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-6">
            <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1.5">
              Autonomous Database & News Query
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter topic, person, institution, or legislation..."
                className="flex-1 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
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
          <div className="lg:col-span-6">
            <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1.5">
              Ingest Specific Article or Filing URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://..."
                className="flex-1 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <button
                disabled={isFetchingUrl || !urlInput.trim()}
                onClick={handleIngestUrl}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:bg-stone-800 dark:hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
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
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Manual
              </button>
            </div>
            {urlError && (
              <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{urlError}</p>
            )}
          </div>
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
            <div className="space-y-1.5">
              {activeCase.searches.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-zinc-300"
                >
                  <span>
                    Query "{s.q}" · {s.adapters.join(', ')}
                  </span>
                  <span className="font-mono-tabular text-stone-500 dark:text-zinc-400">
                    {s.dedupedCount} stored ({s.count} fetched) ·{' '}
                    {new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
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
              Primary Record Adapters (Allowlisted Proxy)
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Same-origin Express proxy restricted strictly to SEC EDGAR, CourtListener, and OpenCorporates. API keys remain server-side; arbitrary <code>?url=</code> relays are refused.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded border ${
              runtimeMode === 'server'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
            }`}
          >
            {runtimeMode === 'server' ? 'Full Mode · Proxy Active' : 'Standalone Mode · Server Required'}
          </span>
        </div>

        {runtimeMode === 'standalone' && (
          <div className="p-3 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              These 3 adapters are Server mode only
            </div>
            <p>
              Browser CORS restrictions prevent direct requests to SEC EDGAR, CourtListener, and OpenCorporates when opened offline as a static HTML file. No third-party CORS proxies or client-side API keys are used. To enable Full mode with these adapters active, run <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 font-mono">npm start</code> and open the served URL. The rest of the app (manual archive, Wikipedia/OpenAlex/Crossref, NLP, ADRE, Globe) remains fully usable in Standalone mode.
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={proxyQuery}
            onChange={(e) => setProxyQuery(e.target.value)}
            disabled={runtimeMode === 'standalone'}
            placeholder={
              runtimeMode === 'standalone'
                ? 'Start the Express proxy (npm start) to query SEC EDGAR, CourtListener & OpenCorporates'
                : 'Entity, company name, or case citation...'
            }
            className="flex-1 px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md disabled:opacity-60"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PROXY_ADAPTERS.map((ad) => {
            const isStandalone = runtimeMode === 'standalone';
            const isBusy = proxyBusyAdapter === ad.id;
            return (
              <div
                key={ad.id}
                className={`p-3 rounded-md border flex flex-col justify-between gap-2 ${
                  isStandalone
                    ? 'bg-stone-50/70 dark:bg-zinc-950/50 border-stone-200 dark:border-zinc-800 opacity-85'
                    : 'bg-white dark:bg-zinc-950 border-stone-200 dark:border-zinc-700'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                      {ad.label}
                    </span>
                    {isStandalone ? (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 whitespace-nowrap">
                        Server mode only
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                        Proxied
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                    {ad.description}
                  </div>
                  <div className="text-[10px] font-mono text-stone-400 dark:text-zinc-500">
                    Host: {ad.host}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isStandalone || isBusy}
                  onClick={() => void handleRunProxyAdapter(ad.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded border border-stone-300 dark:border-zinc-700 bg-stone-100 dark:bg-zinc-800 hover:bg-blue-700 hover:text-white hover:border-blue-700 disabled:opacity-50 disabled:hover:bg-stone-100 disabled:hover:text-inherit transition-colors"
                >
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isStandalone ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <Search className="w-3 h-3" />
                  )}
                  {isStandalone ? 'Unavailable in Standalone' : `Query ${ad.label}`}
                </button>
              </div>
            );
          })}
        </div>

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
      <section className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg">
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

          <div className="flex items-center gap-2">
            <input
              type="search"
              value={textFilter}
              onChange={(e) => setTextFilter(e.target.value)}
              placeholder="Filter corpus text..."
              className="px-3 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md w-48"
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

                      <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100 leading-snug">
                        {doc.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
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
                        className="p-1.5 border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800"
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
                        className="p-1.5 text-stone-400 hover:text-red-700 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-stone-600 dark:text-zinc-300 leading-relaxed">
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
    </div>
  );
};
