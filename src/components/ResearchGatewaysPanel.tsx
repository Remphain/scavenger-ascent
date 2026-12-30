import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, ExternalLink, Search } from 'lucide-react';
import { OFFLINE_NETWORK_MESSAGE } from '../lib/version.ts';

interface GatewayHit {
  gateway: 'arXiv' | 'PubMed' | 'OpenAlex' | 'Crossref' | 'Wikipedia';
  id: string;
  title: string;
  authors: string;
  date: string;
  url: string;
  pdfUrl: string;
  licence: string;
  status: 'preprint' | 'peer-reviewed' | 'reference' | 'unknown';
  retraction: 'checked' | 'not-checked';
  abstract: string;
  verified: boolean;
  readScope: string;
}

export type GatewayFieldKey =
  | 'auto'
  | 'cs.CL'
  | 'econ.GN'
  | 'q-fin.EC'
  | 'cs.SI'
  | 'stat.ME'
  | 'q-fin.TR'
  | 'q-fin.RM'
  | 'pubmed'
  | 'openalex'
  | 'crossref'
  | 'wikipedia';

const FIELD_OPTIONS: Array<{ value: GatewayFieldKey; label: string }> = [
  { value: 'auto', label: 'Auto-detect (arXiv / PubMed / OpenAlex)' },
  { value: 'cs.CL', label: 'arXiv · cs.CL (Claim Verification, NLP & Framing)' },
  { value: 'econ.GN', label: 'arXiv · econ.GN (Economics & Public Policy)' },
  { value: 'q-fin.EC', label: 'arXiv · q-fin.EC (Financial Economics)' },
  { value: 'cs.SI', label: 'arXiv · cs.SI (Social & Information Networks)' },
  { value: 'stat.ME', label: 'arXiv · stat.ME (Causal & Statistical Methods)' },
  { value: 'q-fin.TR', label: 'arXiv · q-fin.TR (Trading & Market Microstructure)' },
  { value: 'q-fin.RM', label: 'arXiv · q-fin.RM (Risk Management & Drawdown)' },
  { value: 'pubmed', label: 'PubMed · Biomedical, Clinical & Neuro' },
  { value: 'openalex', label: 'OpenAlex · Peer-Reviewed Global Catalog' },
  { value: 'crossref', label: 'Crossref · DOI & Journal Metadata' },
  { value: 'wikipedia', label: 'Wikipedia · Public Background Reference' },
];

interface GatewayPresetItem {
  id: string;
  label: string;
  subtitle: string;
  fieldLabel: string;
  liveField?: GatewayFieldKey;
  prompt: string;
  exactFullPrompt: string;
  searchUrl: string;
}

const GATEWAY_PRESETS: GatewayPresetItem[] = [
  {
    id: 'arxiv_cs_cl',
    label: 'arXiv · Claim Verification & Media Bias',
    subtitle: 'Field: cs.CL (Computation & Language)',
    fieldLabel: 'arXiv cs.CL',
    liveField: 'cs.CL',
    prompt: '"claim verification" AND ("evidence retrieval" OR contradiction OR framing)',
    exactFullPrompt:
      'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction OR framing))',
    searchUrl:
      'https://arxiv.org/search/?query=' +
      encodeURIComponent(
        'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction OR framing))'
      ) +
      '&searchtype=all',
  },
  {
    id: 'arxiv_econ_gn',
    label: 'arXiv · Financial Interests & Public Policy',
    subtitle: 'Field: econ.GN · pairs with q-fin.EC',
    fieldLabel: 'arXiv econ.GN / q-fin.EC',
    liveField: 'econ.GN',
    prompt: '"public procurement" OR "conflict of interest" OR "corporate ownership"',
    exactFullPrompt:
      'cat:econ.GN AND ("public procurement" OR "conflict of interest" OR "corporate ownership")',
    searchUrl:
      'https://arxiv.org/search/?query=' +
      encodeURIComponent(
        'cat:econ.GN AND ("public procurement" OR "conflict of interest" OR "corporate ownership")'
      ) +
      '&searchtype=all',
  },
  {
    id: 'arxiv_cs_si',
    label: 'arXiv · Provenance & Influence Networks',
    subtitle: 'Field: cs.SI · pairs with stat.ME',
    fieldLabel: 'arXiv cs.SI / stat.ME',
    liveField: 'cs.SI',
    prompt: '"provenance" AND ("misinformation" OR "influence network" OR "causal inference")',
    exactFullPrompt:
      'cat:cs.SI AND ("provenance" AND ("misinformation" OR "influence network" OR "causal inference"))',
    searchUrl:
      'https://arxiv.org/search/?query=' +
      encodeURIComponent(
        'cat:cs.SI AND ("provenance" AND ("misinformation" OR "influence network" OR "causal inference"))'
      ) +
      '&searchtype=all',
  },
  {
    id: 'arxiv_qfin_rm',
    label: 'arXiv · Market Risk & Backtesting',
    subtitle: 'Field: q-fin.RM · pairs with q-fin.TR',
    fieldLabel: 'arXiv q-fin.RM / q-fin.TR',
    liveField: 'q-fin.RM',
    prompt: '"drawdown" AND ("risk management" OR "backtesting" OR slippage)',
    exactFullPrompt:
      'cat:q-fin.RM AND ("drawdown" AND ("risk management" OR "backtesting" OR slippage))',
    searchUrl:
      'https://arxiv.org/search/?query=' +
      encodeURIComponent(
        'cat:q-fin.RM AND ("drawdown" AND ("risk management" OR "backtesting" OR slippage))'
      ) +
      '&searchtype=all',
  },
  {
    id: 'openalex_works',
    label: 'OpenAlex · Peer-Reviewed Policy & Finance',
    subtitle: 'Field: Works (Political Science, Economics & Media)',
    fieldLabel: 'OpenAlex Works / Concepts',
    liveField: 'openalex',
    prompt: 'public procurement beneficial ownership lobbying conflict of interest',
    exactFullPrompt: 'public procurement beneficial ownership lobbying conflict of interest',
    searchUrl:
      'https://openalex.org/works?filter=default.search:' +
      encodeURIComponent('public procurement beneficial ownership lobbying conflict of interest'),
  },
  {
    id: 'crossref_doi',
    label: 'Crossref · Journal DOI & Citation Verification',
    subtitle: 'Field: Journal Articles & Publisher Metadata',
    fieldLabel: 'Crossref Works (DOI)',
    liveField: 'crossref',
    prompt: 'regulatory capture corporate lobbying transparency disclosure',
    exactFullPrompt: 'regulatory capture corporate lobbying transparency disclosure',
    searchUrl:
      'https://search.crossref.org/?from_ui=yes&q=' +
      encodeURIComponent('regulatory capture corporate lobbying transparency disclosure'),
  },
  {
    id: 'pubmed_clinical',
    label: 'PubMed · Biomedical, Clinical & Conflicts of Interest',
    subtitle: 'Field: MeSH / Title-Abstract',
    fieldLabel: 'PubMed Title/Abstract [tiab]',
    liveField: 'pubmed',
    prompt: '("conflict of interest"[tiab] OR "industry funding"[tiab]) AND bias[tiab]',
    exactFullPrompt:
      '("conflict of interest"[tiab] OR "industry funding"[tiab]) AND bias[tiab]',
    searchUrl:
      'https://pubmed.ncbi.nlm.nih.gov/?term=' +
      encodeURIComponent(
        '("conflict of interest"[tiab] OR "industry funding"[tiab]) AND bias[tiab]'
      ),
  },
  {
    id: 'semantic_scholar',
    label: 'Semantic Scholar · Citation Graphs & TL;DRs',
    subtitle: 'Field: Computer Science, Economics & Sociology',
    fieldLabel: 'Semantic Scholar Paper Search',
    prompt: 'evidence retrieval fact checking contradiction detection',
    exactFullPrompt: 'evidence retrieval fact checking contradiction detection',
    searchUrl:
      'https://www.semanticscholar.org/search?q=' +
      encodeURIComponent('evidence retrieval fact checking contradiction detection'),
  },
  {
    id: 'papers_with_code',
    label: 'Papers With Code · Benchmarks & Datasets',
    subtitle: 'Field: Fact Verification & NLP Tasks',
    fieldLabel: 'Papers With Code Search',
    prompt: 'fact verification evidence retrieval',
    exactFullPrompt: 'fact verification evidence retrieval',
    searchUrl:
      'https://paperswithcode.com/search?q=' +
      encodeURIComponent('fact verification evidence retrieval'),
  },
  {
    id: 'wikipedia_ref',
    label: 'Wikipedia · Public Background Context',
    subtitle: 'Field: Article Title & Verifiable Citations',
    fieldLabel: 'Wikipedia Search',
    liveField: 'wikipedia',
    prompt: 'Beneficial ownership',
    exactFullPrompt: 'Beneficial ownership',
    searchUrl:
      'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent('Beneficial ownership'),
  },
  {
    id: 'sec_edgar_filings',
    label: 'SEC EDGAR · Corporate & Financial Disclosures',
    subtitle: 'Field: EDGAR Full-Text Search (10-K, 8-K, DEF 14A)',
    fieldLabel: 'SEC EDGAR EFTS (Form 10-K / DEF 14A)',
    prompt: '"related party transactions" OR "beneficial owner"',
    exactFullPrompt: '"related party transactions" OR "beneficial owner"',
    searchUrl:
      'https://www.sec.gov/edgar/search/#/q=' +
      encodeURIComponent('"related party transactions" OR "beneficial owner"'),
  },
  {
    id: 'courtlistener_dockets',
    label: 'CourtListener · Court Opinions & Dockets',
    subtitle: 'Field: Federal & State Case Law',
    fieldLabel: 'CourtListener Case Law Search',
    prompt: '"financial disclosure" "conflict of interest"',
    exactFullPrompt: '"financial disclosure" "conflict of interest"',
    searchUrl:
      'https://www.courtlistener.com/?q=' +
      encodeURIComponent('"financial disclosure" "conflict of interest"'),
  },
  {
    id: 'opencorporates_registry',
    label: 'OpenCorporates · Global Company Ownership',
    subtitle: 'Field: Companies & Officers Registry',
    fieldLabel: 'OpenCorporates Entities / Officers',
    prompt: 'procurement holdings',
    exactFullPrompt: 'procurement holdings',
    searchUrl:
      'https://opencorporates.com/companies?q=' + encodeURIComponent('procurement holdings'),
  },
];

const ARXIV_TERMS =
  /ai|ml|machine learning|neural|computer|algorithm|math|physics|quantum|stat|q-bio|q-fin|econ|model|transformer|claim|verification|contradiction|framing|omission|procurement|conflict of interest|ownership|provenance|causal|drawdown|backtest|risk|policy|network/i;
const PUBMED_TERMS =
  /bio|med|clinical|patient|health|neuro|cognit|brain|drug|trial|gene|cell|cancer|disease|vaccine|therapy/i;

export const ResearchGatewaysPanel: React.FC = () => {
  const [panelMinimized, setPanelMinimized] = useState(false);
  const [expandedPresetIds, setExpandedPresetIds] = useState<Record<string, boolean>>({});
  const [expandedHitIds, setExpandedHitIds] = useState<Record<string, boolean>>({});
  const [selectedField, setSelectedField] = useState<GatewayFieldKey>('cs.CL');
  const [query, setQuery] = useState(GATEWAY_PRESETS[0].prompt);
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [hits, setHits] = useState<GatewayHit[]>([]);
  const [confirmPdfHit, setConfirmPdfHit] = useState<GatewayHit | null>(null);

  const togglePreset = (id: string) => {
    setExpandedPresetIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const setAllPresetsExpanded = (open: boolean) => {
    const next: Record<string, boolean> = {};
    for (const p of GATEWAY_PRESETS) next[p.id] = open;
    setExpandedPresetIds(next);
  };

  const allPresetsExpanded = GATEWAY_PRESETS.every((p) => Boolean(expandedPresetIds[p.id]));

  const toggleHit = (key: string) => {
    setExpandedHitIds((prev) => ({ ...prev, [key]: prev[key] === false }));
  };

  const routeGateway = (
    q: string,
    field: GatewayFieldKey
  ): 'arXiv' | 'PubMed' | 'OpenAlex' | 'Crossref' | 'Wikipedia' => {
    if (field === 'pubmed') return 'PubMed';
    if (field === 'openalex') return 'OpenAlex';
    if (field === 'crossref') return 'Crossref';
    if (field === 'wikipedia') return 'Wikipedia';
    if (field !== 'auto') return 'arXiv';
    if (PUBMED_TERMS.test(q)) return 'PubMed';
    if (ARXIV_TERMS.test(q)) return 'arXiv';
    return 'OpenAlex';
  };

  const isArxivField = (field: GatewayFieldKey) =>
    field !== 'auto' &&
    field !== 'pubmed' &&
    field !== 'openalex' &&
    field !== 'crossref' &&
    field !== 'wikipedia';

  const buildArxivApiSearchQuery = (q: string, field: GatewayFieldKey): string => {
    if (isArxivField(field)) {
      return `cat:${field} AND (${q})`;
    }
    return `all:${q}`;
  };

  const buildExternalSearchUrl = (q: string, field: GatewayFieldKey): string => {
    const cleanQ = q.trim();
    if (field === 'pubmed') {
      return `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(cleanQ)}`;
    }
    if (field === 'openalex') {
      return `https://openalex.org/works?filter=default.search:${encodeURIComponent(cleanQ)}`;
    }
    if (field === 'crossref') {
      return `https://search.crossref.org/?from_ui=yes&q=${encodeURIComponent(cleanQ)}`;
    }
    if (field === 'wikipedia') {
      return `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(cleanQ)}`;
    }
    const combined =
      isArxivField(field) && cleanQ ? `cat:${field} AND (${cleanQ})` : cleanQ || `cat:${field}`;
    return `https://arxiv.org/search/?query=${encodeURIComponent(combined)}&searchtype=all`;
  };

  const exactCopyString = isArxivField(selectedField)
    ? `cat:${selectedField} AND (${query.trim()})`
    : query.trim();

  const copyText = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const runSearch = async (overrideQuery?: string, overrideField?: GatewayFieldKey) => {
    const q = (overrideQuery ?? query).trim();
    const field = overrideField ?? selectedField;
    if (!q) return;
    const match = routeGateway(q, field);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setMessage(`${OFFLINE_NETWORK_MESSAGE} Adding manual link-out with verified: false.`);
      setHits([
        {
          gateway: match,
          id: 'not-checked',
          title: `Manual search link for "${q}"`,
          authors: 'not-checked',
          date: 'not-checked',
          url: buildExternalSearchUrl(q, field),
          pdfUrl: 'not-checked',
          licence: 'not-checked',
          status: match === 'arXiv' ? 'preprint' : 'unknown',
          retraction: 'not-checked',
          abstract: 'Offline — metadata could not be fetched.',
          verified: false,
          readScope: 'abstract not inspected · figures/equations not inspected',
        },
      ]);
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      if (match === 'PubMed') {
        const res = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=5&term=${encodeURIComponent(q)}`
        );
        if (!res.ok) throw new Error('Network error');
        const json = await res.json();
        const ids: string[] = json?.esearchresult?.idlist || [];
        if (!ids.length) {
          setHits([]);
          setMessage('No PubMed records found for that query.');
          return;
        }
        const sumRes = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${encodeURIComponent(ids.join(','))}`
        );
        const sumJson = await sumRes.json();
        const out: GatewayHit[] = ids.map((pmid) => {
          const item = sumJson?.result?.[pmid] || {};
          return {
            gateway: 'PubMed',
            id: `PMID:${pmid}`,
            title: item.title || 'Title not-checked',
            authors: Array.isArray(item.authors)
              ? item.authors.map((a: any) => a.name).join(', ')
              : 'not-checked',
            date: item.pubdate || 'not-checked',
            url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
            pdfUrl: 'not-checked',
            licence: 'not-checked',
            status: 'peer-reviewed',
            retraction: 'not-checked',
            abstract: 'Summary metadata fetched only. Abstract, figures, and equations not inspected.',
            verified: true,
            readScope: 'metadata only · figures/equations not inspected',
          };
        });
        setHits(out);
      } else if (match === 'OpenAlex') {
        const res = await fetch(
          `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=5`
        );
        if (!res.ok) throw new Error('Network error');
        const json = await res.json();
        const works: any[] = json?.results || [];
        if (!works.length) {
          setHits([]);
          setMessage('No OpenAlex works found for that prompt.');
          return;
        }
        const out: GatewayHit[] = works.map((w) => {
          const inv = w.abstract_inverted_index || {};
          const words: string[] = [];
          for (const [word, positions] of Object.entries(inv)) {
            for (const pos of positions as number[]) words[pos] = word;
          }
          const abstractText = words.filter(Boolean).join(' ');
          const authors = (w.authorships || [])
            .map((a: any) => a.author?.display_name)
            .filter(Boolean)
            .slice(0, 5)
            .join(', ');
          const pdfUrl = w.best_oa_location?.pdf_url || 'not-checked';
          return {
            gateway: 'OpenAlex',
            id: w.doi || w.id || 'not-checked',
            title: w.title || 'Title not-checked',
            authors: authors || 'not-checked',
            date: String(w.publication_year || 'not-checked'),
            url: w.doi || w.id || buildExternalSearchUrl(q, 'openalex'),
            pdfUrl,
            licence: w.best_oa_location?.license || 'not-checked',
            status: w.type === 'preprint' ? 'preprint' : 'peer-reviewed',
            retraction: w.is_retracted ? 'checked' : 'not-checked',
            abstract: abstractText || 'No abstract provided in OpenAlex metadata.',
            verified: true,
            readScope: abstractText ? 'abstract only' : 'metadata only',
          };
        });
        setHits(out);
      } else if (match === 'Crossref') {
        const res = await fetch(
          `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=5`
        );
        if (!res.ok) throw new Error('Network error');
        const json = await res.json();
        const items: any[] = json?.message?.items || [];
        if (!items.length) {
          setHits([]);
          setMessage('No Crossref DOI records found for that prompt.');
          return;
        }
        const out: GatewayHit[] = items.map((w) => {
          const title = (w.title && w.title[0]) || 'Title not-checked';
          const abstractText = String(w.abstract || '').replace(/<[^>]+>/g, '').trim();
          const authors = (w.author || [])
            .map((a: any) => [a.given, a.family].filter(Boolean).join(' '))
            .filter(Boolean)
            .slice(0, 5)
            .join(', ');
          const dateParts = w.published?.['date-parts']?.[0] || [];
          return {
            gateway: 'Crossref',
            id: w.DOI ? `DOI:${w.DOI}` : 'not-checked',
            title,
            authors: authors || 'not-checked',
            date: dateParts.length ? dateParts.join('-') : 'not-checked',
            url: w.URL || buildExternalSearchUrl(q, 'crossref'),
            pdfUrl: 'not-checked',
            licence: w.license?.[0]?.URL || 'not-checked',
            status: 'peer-reviewed',
            retraction: 'not-checked',
            abstract: abstractText || 'Metadata record retrieved from Crossref.',
            verified: true,
            readScope: abstractText ? 'abstract only' : 'metadata only',
          };
        });
        setHits(out);
      } else if (match === 'Wikipedia') {
        const res = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=5&prop=extracts&exintro=1&explaintext=1&format=json&origin=*`
        );
        if (!res.ok) throw new Error('Network error');
        const json = await res.json();
        const pages = Object.values(json?.query?.pages || {}) as any[];
        if (!pages.length) {
          setHits([]);
          setMessage('No Wikipedia articles found for that prompt.');
          return;
        }
        const out: GatewayHit[] = pages.map((p) => ({
          gateway: 'Wikipedia',
          id: `WP:${p.pageid}`,
          title: p.title || 'Untitled article',
          authors: 'Wikipedia contributors',
          date: 'live reference',
          url: `https://en.wikipedia.org/?curid=${p.pageid}`,
          pdfUrl: 'not-checked',
          licence: 'CC BY-SA 4.0',
          status: 'reference',
          retraction: 'not-checked',
          abstract: String(p.extract || '').slice(0, 600) || 'No intro extract available.',
          verified: true,
          readScope: 'intro summary only',
        }));
        setHits(out);
      } else {
        const apiQuery = buildArxivApiSearchQuery(q, field);
        const res = await fetch(
          `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(apiQuery)}&max_results=5`
        );
        if (!res.ok) throw new Error('Network error');
        const xml = await res.text();
        const doc = new DOMParser().parseFromString(xml, 'text/xml');
        const entries = Array.from(doc.querySelectorAll('entry'));
        if (!entries.length) {
          setHits([]);
          setMessage('No arXiv preprints found for that field and prompt.');
          return;
        }
        const out: GatewayHit[] = entries.map((el) => {
          const rawId = el.querySelector('id')?.textContent?.trim() || 'not-checked';
          const title =
            el.querySelector('title')?.textContent?.replace(/\s+/g, ' ').trim() ||
            'Title not-checked';
          const summary =
            el.querySelector('summary')?.textContent?.replace(/\s+/g, ' ').trim() ||
            'not-checked';
          const authors = Array.from(el.querySelectorAll('author > name'))
            .map((a) => a.textContent?.trim() || '')
            .filter(Boolean)
            .join(', ');
          const published = el.querySelector('published')?.textContent?.slice(0, 10) || 'not-checked';
          const pdfHref = rawId.startsWith('http') ? rawId.replace('/abs/', '/pdf/') : 'not-checked';
          return {
            gateway: 'arXiv',
            id: rawId,
            title,
            authors: authors || 'not-checked',
            date: published,
            url: rawId.startsWith('http') ? rawId : buildExternalSearchUrl(q, field),
            pdfUrl: pdfHref,
            licence: 'not-checked',
            status: 'preprint',
            retraction: 'not-checked',
            abstract: summary,
            verified: true,
            readScope: 'abstract only · figures/equations not inspected',
          };
        });
        setHits(out);
      }
    } catch {
      setMessage(
        `${OFFLINE_NETWORK_MESSAGE} Could not fetch live metadata (browser network/CORS restriction). Manual link-out provided with verified: false.`
      );
      setHits([
        {
          gateway: match,
          id: 'not-checked',
          title: `Manual ${match} lookup: "${q}"`,
          authors: 'not-checked',
          date: 'not-checked',
          url: buildExternalSearchUrl(q, field),
          pdfUrl: 'not-checked',
          licence: 'not-checked',
          status: match === 'arXiv' ? 'preprint' : 'unknown',
          retraction: 'not-checked',
          abstract: 'Metadata could not be fetched directly. Open link manually to inspect.',
          verified: false,
          readScope: 'not inspected',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-tutor="arxiv-gateway"
      className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-4"
    >
      {/* Header with Panel Expand / Minimize */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Research Gateways &amp; Databases (arXiv, PubMed, OpenAlex, Crossref &amp; Registries)
          </h3>
          {!panelMinimized && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              VERIFY means existence, metadata, status, and licence ONLY — never truth or relevance.
              Expand any database below to see its recommended field, copy its exact prompt, or run a live check.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPanelMinimized((v) => !v)}
          aria-expanded={!panelMinimized}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] shrink-0 min-h-[36px]"
        >
          {panelMinimized ? (
            <>
              <span>Expand</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              <span>Minimize</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>

      {!panelMinimized && (
        <>
          {/* Expandable / Minimizable Cards for ALL Databases & Repositories */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                All Gateways &amp; Exact Prompts (tap any row to expand or minimize):
              </span>
              <button
                type="button"
                onClick={() => setAllPresetsExpanded(!allPresetsExpanded)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2962FF] dark:text-cyan-400 hover:underline py-1"
              >
                {allPresetsExpanded ? 'Minimize all' : 'Expand all'}
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-xl overflow-hidden">
              {GATEWAY_PRESETS.map((preset) => {
                const isExpanded = Boolean(expandedPresetIds[preset.id]);
                const isLoaded =
                  preset.liveField !== undefined &&
                  selectedField === preset.liveField &&
                  query.trim() === preset.prompt;
                return (
                  <div key={preset.id} className="bg-slate-50/40 dark:bg-[#131722]/60">
                    <button
                      type="button"
                      onClick={() => togglePreset(preset.id)}
                      aria-expanded={isExpanded}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-[#1E222D] transition-colors min-h-[44px]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {preset.label}
                          {isLoaded && (
                            <span className="ml-2 text-[10px] font-normal text-emerald-700 dark:text-emerald-400">
                              · Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {preset.subtitle}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {isExpanded ? 'Minimize' : 'Expand'}
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-1.5 space-y-2.5 border-t border-slate-100 dark:border-[#2A2E39]/70 bg-white dark:bg-[#1E222D]">
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="font-semibold">Field:</span>{' '}
                          <span className="font-mono-tabular">{preset.fieldLabel}</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] text-[11px] font-mono-tabular text-slate-800 dark:text-slate-200 break-words">
                          {preset.exactFullPrompt}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {preset.liveField && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedField(preset.liveField!);
                                setQuery(preset.prompt);
                                void runSearch(preset.prompt, preset.liveField);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2962FF] text-white text-xs font-semibold hover:bg-[#1E53E5] min-h-[36px]"
                            >
                              <Search className="w-3.5 h-3.5" />
                              Load &amp; Check
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => copyText(preset.exactFullPrompt, preset.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2E39] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[36px]"
                          >
                            {copiedKey === preset.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy exact prompt
                              </>
                            )}
                          </button>
                          <a
                            href={preset.searchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2E39] text-xs font-medium text-[#2962FF] dark:text-[#60A5FA] hover:border-[#2962FF] min-h-[36px]"
                          >
                            Open official search <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Field Selector + Exact Prompt Input */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
            <div className="md:col-span-4 space-y-1">
              <label
                htmlFor="gateway-field-select"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
              >
                Database / Field
              </label>
              <select
                id="gateway-field-select"
                value={selectedField}
                onChange={(e) => setSelectedField(e.target.value as GatewayFieldKey)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white min-h-[44px]"
              >
                {FIELD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-6 space-y-1">
              <label
                htmlFor="gateway-exact-prompt"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
              >
                Exact Search Prompt
              </label>
              <input
                id="gateway-exact-prompt"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='e.g. "claim verification" AND ("evidence retrieval" OR contradiction)'
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white min-h-[44px]"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                disabled={busy || !query.trim()}
                onClick={() => void runSearch()}
                className="w-full px-4 py-2 rounded-lg bg-[#2962FF] text-white text-xs font-semibold hover:bg-[#1E53E5] disabled:opacity-50 min-h-[44px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                {busy ? 'Checking...' : 'Check'}
              </button>
            </div>
          </div>

          {/* Exact Copyable Query Preview */}
          {exactCopyString && (
            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0 font-mono-tabular text-slate-700 dark:text-slate-300 truncate">
                <span className="text-slate-500 dark:text-slate-400">Exact query: </span>
                {exactCopyString}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyText(exactCopyString, 'active_bar')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-[#2962FF]"
                >
                  {copiedKey === 'active_bar' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy prompt
                    </>
                  )}
                </button>
                <a
                  href={buildExternalSearchUrl(query, selectedField)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#2962FF] dark:text-[#60A5FA] hover:underline"
                >
                  Open on site <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          )}

          {message && (
            <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
              {message}
            </div>
          )}

          {hits.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-[#2A2E39]">
              {hits.map((h, i) => {
                const hitKey = `${h.id}-${i}`;
                const hitOpen = expandedHitIds[hitKey] !== false;
                return (
                  <div key={hitKey} className="py-3 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-slate-900 dark:text-white">{h.title}</div>
                      <button
                        type="button"
                        onClick={() => toggleHit(hitKey)}
                        aria-expanded={hitOpen}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 shrink-0"
                      >
                        {hitOpen ? 'Minimize' : 'Expand'}
                        {hitOpen ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                    {hitOpen && (
                      <>
                        <div className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {h.gateway} · id: {h.id} · status: {h.status} · retraction: {h.retraction} · licence: {h.licence} · verified: {String(h.verified)}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          Authors: {h.authors} · Date: {h.date} · Scope: {h.readScope}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {h.abstract}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <a
                            href={h.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#2962FF] dark:text-[#60A5FA] hover:underline"
                          >
                            Open source record <ExternalLink className="w-3 h-3" />
                          </a>
                          {h.pdfUrl && h.pdfUrl !== 'not-checked' && (
                            <button
                              type="button"
                              onClick={() => setConfirmPdfHit(h)}
                              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded px-2 py-0.5 hover:border-[#2962FF]"
                            >
                              Download permitted PDF?
                            </button>
                          )}
                        </div>
                        {confirmPdfHit && confirmPdfHit.id === h.id && (
                          <div className="mt-2 p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 space-y-2">
                            <div className="font-semibold text-amber-900 dark:text-amber-200">
                              Download permitted PDF?
                            </div>
                            <p className="text-amber-900/90 dark:text-amber-200/90">
                              Licence:{' '}
                              <strong>
                                {h.licence && h.licence !== 'not-checked'
                                  ? h.licence
                                  : 'unknown (not-checked — check licence on the source page before saving or sharing)'}
                              </strong>
                              . SCAVENGER never downloads PDFs automatically.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <a
                                href={h.pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setConfirmPdfHit(null)}
                                className="px-3 py-1 rounded bg-[#2962FF] text-white font-semibold hover:bg-[#1E53E5]"
                              >
                                Yes, open PDF link
                              </a>
                              <button
                                type="button"
                                onClick={() => setConfirmPdfHit(null)}
                                className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E222D]"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
};
