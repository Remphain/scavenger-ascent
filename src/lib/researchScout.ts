// Autonomous Research Scout & Priority Gate for SCAV Memory Vault
// Searches CORS-friendly real public academic APIs (Europe PMC, Crossref, Wikipedia)
// across the 10 self-adaptive / bio-inspired / cognitive architecture topics,
// scores every candidate through assessDocumentForSelfImprovement BEFORE saving,
// deduplicates against existing vault records, and quarantines all kept items.
// External papers are NEVER executed or auto-activated as rules.

import {
  assessDocumentForSelfImprovement,
  loadImprovementFocus,
  type DocumentGenreAssessment,
  type ImprovementFitVerdict,
  type ImprovementFocusConfig,
} from './documentGenreAnalyzer.ts';
import {
  ingestDocumentIntoVault,
  type MemoryVaultState,
  type PrivacyGovernanceState,
} from './scavMemoryEngine.ts';

export type ScoutPriority = 'high' | 'medium' | 'watch_low';

export type ScoutSourceId = 'europepmc' | 'crossref' | 'wikipedia';

export interface ScoutTopic {
  id: string;
  title: string;
  query: string;
  priority: ScoutPriority;
  enabled: boolean;
  appNeed: string;
  pushback?: string;
}

export interface ScoutCandidate {
  id: string;
  topicId: string;
  source: ScoutSourceId;
  title: string;
  authors: string;
  year: string;
  url: string;
  doi?: string;
  text: string;
  retrievalDepth: 'abstract' | 'full_intro' | 'metadata_only';
  assessment: DocumentGenreAssessment;
  disposition: 'pending' | 'ingested' | 'duplicate' | 'filtered_low_fit' | 'blocked';
  reason?: string;
  fetchedAt: string;
}

export interface ScoutTopicStats {
  topicId: string;
  status: 'idle' | 'running' | 'done' | 'error';
  lastRunAt?: string;
  fetched: number;
  kept: number;
  filteredOut: number;
  duplicates: number;
  blocked: number;
  errors: string[];
}

export interface ScoutConfig {
  maxPerTopic: number;
  minFit: 'strong_fit' | 'partial_fit' | 'any';
  sources: Record<ScoutSourceId, boolean>;
  includeSeedOnStart: boolean;
  politeDelayMs: number;
}

export interface ScoutState {
  version: number;
  topics: ScoutTopic[];
  config: ScoutConfig;
  stats: Record<string, ScoutTopicStats>;
  recentCandidates: ScoutCandidate[];
  runLog: Array<{ at: string; message: string; level: 'info' | 'ok' | 'warn' | 'error' }>;
  lastRunAt?: string;
}

export interface SeedResearchPack {
  schema: string;
  fetchedAt: string;
  sources: string[];
  totalItems: number;
  items: Array<{
    id: string;
    topicId: string;
    source: string;
    title: string;
    authors: string;
    year: string;
    url: string;
    doi?: string;
    text: string;
    retrievalDepth: 'abstract' | 'full_intro';
  }>;
}

export const RESEARCH_SCOUT_STORAGE_KEY = 'scav_research_scout_v1';
const SEED_PACK_URL = '/assets/benchmarks/self_adaptive_research_pack.json';

export const DEFAULT_SCOUT_TOPICS: ScoutTopic[] = [
  {
    id: 'cognitive_metacognition',
    title: 'Cognitive architectures and metacognition',
    query: 'cognitive architecture metacognition self-monitoring confidence calibration',
    priority: 'high',
    enabled: true,
    appNeed: 'Direct fit for Brain & Loop + Recall: confidence tracking, abstention when uncertain, and error detection.',
  },
  {
    id: 'self_healing',
    title: 'Self-healing software architecture',
    query: 'self-healing software architecture fault recovery resilience',
    priority: 'high',
    enabled: true,
    appNeed: 'Direct fit for Nervous System & Memory: graceful failure recovery, circuit breakers, and rollback safety.',
  },
  {
    id: 'ais_se',
    title: 'Artificial immune systems in software engineering',
    query: 'artificial immune system software anomaly detection security',
    priority: 'high',
    enabled: true,
    appNeed: 'Direct fit for Safety & Verification: spotting prompt injections, anomalous records, and corrupted inputs.',
  },
  {
    id: 'runtime_reconfig',
    title: 'Runtime software reconfiguration',
    query: 'runtime software reconfiguration dynamic adaptation policy',
    priority: 'high',
    enabled: true,
    appNeed: 'Direct fit for Recall dials & model routing: safe parameter switching without rewriting core code.',
  },
  {
    id: 'autonomous_evolution',
    title: 'Autonomous software evolution',
    query: 'autonomous software evolution automated repair regression testing',
    priority: 'medium',
    enabled: true,
    appNeed: 'Useful for designing regression gates and bounded candidate testing in the 6-Step Loop.',
    pushback: 'Only adopt bounded test-gated proposals — never unreviewed autonomous code merges.',
  },
  {
    id: 'evolutionary_arch_opt',
    title: 'Evolutionary architecture optimisation',
    query: 'evolutionary software architecture optimization multi-objective',
    priority: 'medium',
    enabled: true,
    appNeed: 'Useful for multi-objective dial tuning (e.g., balancing accuracy, latency, and dissent preservation).',
    pushback: 'Watch for overfitting: always evaluate on held-out cases and real Audit Log failures.',
  },
  {
    id: 'neuroplasticity_arch',
    title: 'Neuroplasticity inspired software architecture',
    query: 'neuroplasticity inspired software architecture adaptive weights memory',
    priority: 'medium',
    enabled: true,
    appNeed: 'Useful only as a concrete pattern for memory strengthening, decay, and forgetting curves.',
    pushback: 'Many papers use neuroscience metaphorically; filter out conceptual essays lacking measurable mechanisms.',
  },
  {
    id: 'self_modifying',
    title: 'Self-modifying software architecture',
    query: 'self-modifying software architecture adaptive control loop safety',
    priority: 'watch_low',
    enabled: false,
    appNeed: 'Reference only for understanding failure modes and guardrails around dynamic changes.',
    pushback: 'Pushback: unrestricted self-modification breaks auditability and the quarantine invariant. Disabled by default.',
  },
  {
    id: 'autopoietic',
    title: 'Autopoietic computing systems',
    query: 'autopoietic computing systems self-organizing autonomous software',
    priority: 'watch_low',
    enabled: false,
    appNeed: 'Mostly theoretical framing; low immediate return compared to testable recovery and recall engineering.',
    pushback: 'Pushback: heavy philosophical jargon with few concrete software benchmarks. Enable only for background reading.',
  },
  {
    id: 'bio_self_org',
    title: 'Bio-inspired self-organising systems',
    query: 'bio-inspired self-organizing software distributed systems resilience',
    priority: 'watch_low',
    enabled: false,
    appNeed: 'Peripheral to a single-user local-first investigation workbench; more relevant to multi-node swarms.',
    pushback: 'Pushback: high noise-to-signal ratio for SCAV right now. Disabled by default to save vault space.',
  },
];

export function createDefaultScoutConfig(): ScoutConfig {
  return {
    maxPerTopic: 4,
    minFit: 'partial_fit',
    sources: {
      europepmc: false,
      crossref: true,
      wikipedia: false,
    },
    includeSeedOnStart: true,
    politeDelayMs: 350,
  };
}

export function createDefaultScoutState(): ScoutState {
  const stats: Record<string, ScoutTopicStats> = {};
  for (const t of DEFAULT_SCOUT_TOPICS) {
    stats[t.id] = {
      topicId: t.id,
      status: 'idle',
      fetched: 0,
      kept: 0,
      filteredOut: 0,
      duplicates: 0,
      blocked: 0,
      errors: [],
    };
  }
  return {
    version: 1,
    topics: DEFAULT_SCOUT_TOPICS.map((t) => ({ ...t })),
    config: createDefaultScoutConfig(),
    stats,
    recentCandidates: [],
    runLog: [],
  };
}

export function loadScoutState(): ScoutState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createDefaultScoutState();
    const raw = window.localStorage.getItem(RESEARCH_SCOUT_STORAGE_KEY);
    if (!raw) return createDefaultScoutState();
    const parsed = JSON.parse(raw) as Partial<ScoutState>;
    const defaults = createDefaultScoutState();
    const topics = Array.isArray(parsed.topics) && parsed.topics.length > 0
      ? parsed.topics
      : defaults.topics;
    const stats: Record<string, ScoutTopicStats> = { ...defaults.stats, ...(parsed.stats || {}) };
    for (const t of topics) {
      if (!stats[t.id]) {
        stats[t.id] = {
          topicId: t.id,
          status: 'idle',
          fetched: 0,
          kept: 0,
          filteredOut: 0,
          duplicates: 0,
          blocked: 0,
          errors: [],
        };
      }
    }
    return {
      version: 1,
      topics,
      config: {
        ...defaults.config,
        ...(parsed.config || {}),
        sources: { ...defaults.config.sources, ...(parsed.config?.sources || {}) },
      },
      stats,
      recentCandidates: Array.isArray(parsed.recentCandidates) ? parsed.recentCandidates.slice(0, 120) : [],
      runLog: Array.isArray(parsed.runLog) ? parsed.runLog.slice(0, 80) : [],
      lastRunAt: parsed.lastRunAt,
    };
  } catch {
    return createDefaultScoutState();
  }
}

export function saveScoutState(state: ScoutState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        RESEARCH_SCOUT_STORAGE_KEY,
        JSON.stringify({
          ...state,
          recentCandidates: state.recentCandidates.slice(0, 120),
          runLog: state.runLog.slice(0, 80),
        })
      );
    }
  } catch {
    // ignore storage quota errors
  }
}

function stripMarkup(raw: string): string {
  return String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function normKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function passesMinFit(
  verdict: ImprovementFitVerdict,
  fitScore: number,
  minFit: ScoutConfig['minFit'],
  retrievalDepth: ScoutCandidate['retrievalDepth']
): boolean {
  if (minFit === 'any') return true;
  if (minFit === 'strong_fit') return verdict === 'strong_fit' || (retrievalDepth !== 'full_intro' && fitScore >= 30);
  return verdict === 'strong_fit' || verdict === 'partial_fit' || (retrievalDepth === 'abstract' && fitScore >= 22);
}

function isDuplicateInVault(
  vault: MemoryVaultState,
  candidate: { title: string; url: string; doi?: string }
): boolean {
  const doi = (candidate.doi || '').toLowerCase().trim();
  const normTitle = normKey(candidate.title);
  const normUrl = candidate.url.toLowerCase().replace(/\/$/, '').trim();
  return vault.records.some((r) => {
    const rUrl = (r.sourceUrl || '').toLowerCase().replace(/\/$/, '').trim();
    if (doi && (rUrl.includes(doi) || r.content.toLowerCase().includes(doi))) return true;
    if (normUrl && rUrl && normUrl === rUrl) return true;
    if (normTitle.length >= 24 && normKey(r.title) === normTitle) return true;
    return false;
  });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 12000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function searchEuropePmc(
  query: string,
  limit: number
): Promise<Array<{ id: string; source: ScoutSourceId; title: string; authors: string; year: string; url: string; doi?: string; text: string; retrievalDepth: ScoutCandidate['retrievalDepth'] }>> {
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&pageSize=${Math.max(1, Math.min(10, limit))}&format=json&resultType=core`;
  const data = (await fetchJsonWithTimeout(url)) as {
    resultList?: {
      result?: Array<{
        id?: string;
        source?: string;
        title?: string;
        authorString?: string;
        pubYear?: string;
        doi?: string;
        abstractText?: string;
        journalTitle?: string;
      }>;
    };
  };
  const rows = data?.resultList?.result || [];
  return rows
    .filter((r) => r.title)
    .map((r) => {
      const title = stripMarkup(r.title || '');
      const abstract = stripMarkup(r.abstractText || '');
      const doi = r.doi?.trim();
      const articleUrl = doi
        ? `https://doi.org/${doi}`
        : `https://europepmc.org/article/${r.source || 'MED'}/${r.id || ''}`;
      return {
        id: `epmc_${r.id || normKey(title).slice(0, 20)}`,
        source: 'europepmc' as const,
        title,
        authors: r.authorString || r.journalTitle || 'Europe PMC author(s)',
        year: r.pubYear || '',
        url: articleUrl,
        doi,
        text: abstract
          ? `${title}\n\nPublished: ${r.pubYear || 'n/a'}${r.journalTitle ? ` · ${r.journalTitle}` : ''}\nAuthors: ${r.authorString || 'n/a'}\nDOI: ${doi || 'n/a'}\n\nAbstract:\n${abstract}`
          : `${title}\n\nPublished: ${r.pubYear || 'n/a'}${r.journalTitle ? ` · ${r.journalTitle}` : ''}\nAuthors: ${r.authorString || 'n/a'}\n(Metadata only — no open abstract returned by Europe PMC.)`,
        retrievalDepth: abstract ? ('abstract' as const) : ('metadata_only' as const),
      };
    });
}

export async function searchCrossref(
  query: string,
  limit: number
): Promise<Array<{ id: string; source: ScoutSourceId; title: string; authors: string; year: string; url: string; doi?: string; text: string; retrievalDepth: ScoutCandidate['retrievalDepth'] }>> {
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${Math.max(1, Math.min(10, limit))}&sort=relevance&order=desc`;
  const data = (await fetchJsonWithTimeout(url)) as {
    message?: {
      items?: Array<{
        DOI?: string;
        URL?: string;
        title?: string[];
        abstract?: string;
        publisher?: string;
        author?: Array<{ given?: string; family?: string }>;
        published?: { 'date-parts'?: number[][] };
      }>;
    };
  };
  const items = data?.message?.items || [];
  return items
    .filter((w) => Array.isArray(w.title) && w.title[0])
    .map((w) => {
      const title = stripMarkup(w.title?.[0] || '');
      const abstract = stripMarkup(w.abstract || '');
      const doi = w.DOI?.trim();
      const year = String(w.published?.['date-parts']?.[0]?.[0] || '');
      const authors = (w.author || [])
        .slice(0, 5)
        .map((a) => `${a.given || ''} ${a.family || ''}`.trim())
        .filter(Boolean)
        .join(', ');
      const articleUrl = doi ? `https://doi.org/${doi}` : w.URL || '';
      return {
        id: `cr_${(doi || normKey(title)).replace(/[^a-z0-9]/gi, '_').slice(0, 36)}`,
        source: 'crossref' as const,
        title,
        authors: authors || w.publisher || 'Crossref record',
        year,
        url: articleUrl,
        doi,
        text: abstract
          ? `${title}\n\nPublished: ${year || 'n/a'}${w.publisher ? ` · ${w.publisher}` : ''}\nAuthors: ${authors || 'n/a'}\nDOI: ${doi || 'n/a'}\n\nAbstract:\n${abstract}`
          : `${title}\n\nPublished: ${year || 'n/a'}${w.publisher ? ` · ${w.publisher}` : ''}\nAuthors: ${authors || 'n/a'}\nDOI: ${doi || 'n/a'}\n(Metadata record only — Crossref did not provide an open abstract for this DOI.)`,
        retrievalDepth: abstract ? ('abstract' as const) : ('metadata_only' as const),
      };
    });
}

export async function searchWikipedia(
  query: string,
  limit: number
): Promise<Array<{ id: string; source: ScoutSourceId; title: string; authors: string; year: string; url: string; doi?: string; text: string; retrievalDepth: ScoutCandidate['retrievalDepth'] }>> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${Math.max(1, Math.min(5, limit))}&prop=extracts&explaintext=1&exchars=4000&format=json&origin=*`;
  const data = (await fetchJsonWithTimeout(url)) as {
    query?: { pages?: Record<string, { pageid: number; title: string; extract?: string }> };
  };
  const pages = Object.values(data?.query?.pages || {});
  return pages
    .filter((p) => p.title && p.extract)
    .map((p) => ({
      id: `wp_${p.pageid}`,
      source: 'wikipedia' as const,
      title: p.title,
      authors: 'Wikipedia contributors',
      year: '',
      url: `https://en.wikipedia.org/?curid=${p.pageid}`,
      text: `${p.title}\n\nReference article summary:\n${p.extract || ''}`,
      retrievalDepth: 'full_intro' as const,
    }));
}

export async function fetchSeedResearchPack(): Promise<SeedResearchPack> {
  const res = await fetch(SEED_PACK_URL);
  if (!res.ok) throw new Error(`Could not load starter research pack (HTTP ${res.status}).`);
  const data = (await res.json()) as SeedResearchPack;
  if (!data || !Array.isArray(data.items)) throw new Error('Starter research pack is invalid.');
  return data;
}

export function ingestCandidateIntoVault(
  vault: MemoryVaultState,
  privacy: PrivacyGovernanceState,
  topic: ScoutTopic,
  raw: {
    id: string;
    source: ScoutSourceId | string;
    title: string;
    authors: string;
    year: string;
    url: string;
    doi?: string;
    text: string;
    retrievalDepth: ScoutCandidate['retrievalDepth'];
  },
  minFit: ScoutConfig['minFit'],
  focus: ImprovementFocusConfig
): ScoutCandidate {
  const assessment = assessDocumentForSelfImprovement(
    raw.text,
    {
      title: raw.title,
      fileName: `${raw.id}.txt`,
      extractionStatus: raw.retrievalDepth === 'metadata_only' ? 'partial' : 'ok',
    },
    focus
  );

  const base: ScoutCandidate = {
    id: raw.id,
    topicId: topic.id,
    source: (raw.source === 'europepmc' || raw.source === 'crossref' || raw.source === 'wikipedia'
      ? raw.source
      : 'crossref') as ScoutSourceId,
    title: raw.title,
    authors: raw.authors,
    year: raw.year,
    url: raw.url,
    doi: raw.doi,
    text: raw.text,
    retrievalDepth: raw.retrievalDepth,
    assessment,
    disposition: 'pending',
    fetchedAt: new Date().toISOString(),
  };

  if (isDuplicateInVault(vault, raw)) {
    return { ...base, disposition: 'duplicate', reason: 'Already present in Memory Vault (matching DOI, URL, or title).' };
  }

  // Always enforce metadata_only warning: without abstract text, don't let low-substance hits flood the vault
  if (raw.retrievalDepth === 'metadata_only' && minFit !== 'any') {
    return {
      ...base,
      disposition: 'filtered_low_fit',
      reason: 'Metadata only (no open abstract returned). Skipped to avoid filling the vault with empty citations.',
    };
  }

  if (!passesMinFit(assessment.verdict, assessment.fitScore, minFit, raw.retrievalDepth)) {
    return {
      ...base,
      disposition: 'filtered_low_fit',
      reason: `Scored ${assessment.verdict.replace('_', ' ')} (${assessment.fitScore}/100) — below selected threshold (${minFit.replace('_', ' ')}).`,
    };
  }

  const res = ingestDocumentIntoVault(
    vault,
    {
      title: raw.title,
      content: raw.text,
      sourceUrl: raw.url,
      author: raw.authors,
      eventDate: raw.year ? `${raw.year}-01-01` : '',
      collectedBy: `research-scout:${raw.source}`,
      fileName: `${raw.id}.txt`,
      mimeType: 'text/plain',
      extractionStatus: raw.retrievalDepth === 'metadata_only' ? 'partial' : 'ok',
      extractionNote: `Autonomous Scout (${topic.title} · ${raw.source} · ${raw.retrievalDepth}). Quarantined external research — zero rules auto-activated.`,
      stance: 'neutral',
    },
    privacy
  );

  if (!res.ok) {
    return { ...base, disposition: 'blocked', reason: res.error || 'Blocked by vault safety gate.' };
  }
  if (res.duplicate) {
    return { ...base, disposition: 'duplicate', reason: 'Duplicate SHA-256 content already in vault.' };
  }
  return { ...base, disposition: 'ingested', reason: `Saved to Store 1 + Note + Quarantine (${assessment.verdict.replace('_', ' ')}, ${assessment.fitScore}/100).` };
}

export async function scoutSingleTopic(
  topic: ScoutTopic,
  config: ScoutConfig,
  vault: MemoryVaultState,
  privacy: PrivacyGovernanceState,
  focus: ImprovementFocusConfig = loadImprovementFocus()
): Promise<{
  stats: ScoutTopicStats;
  candidates: ScoutCandidate[];
}> {
  const stats: ScoutTopicStats = {
    topicId: topic.id,
    status: 'running',
    lastRunAt: new Date().toISOString(),
    fetched: 0,
    kept: 0,
    filteredOut: 0,
    duplicates: 0,
    blocked: 0,
    errors: [],
  };

  const perSourceLimit = Math.max(2, Math.min(8, Math.ceil(config.maxPerTopic * 1.5)));
  const rawPool: Array<{
    id: string;
    source: ScoutSourceId;
    title: string;
    authors: string;
    year: string;
    url: string;
    doi?: string;
    text: string;
    retrievalDepth: ScoutCandidate['retrievalDepth'];
  }> = [];

  const sourceJobs: Array<{ id: ScoutSourceId; run: () => Promise<typeof rawPool> }> = [];
  if (config.sources.europepmc) {
    sourceJobs.push({ id: 'europepmc', run: () => searchEuropePmc(topic.query, perSourceLimit) });
  }
  if (config.sources.crossref) {
    sourceJobs.push({ id: 'crossref', run: () => searchCrossref(topic.query, perSourceLimit) });
  }
  if (config.sources.wikipedia) {
    sourceJobs.push({ id: 'wikipedia', run: () => searchWikipedia(topic.query, Math.min(2, perSourceLimit)) });
  }

  for (const job of sourceJobs) {
    try {
      const items = await job.run();
      rawPool.push(...items);
    } catch (err) {
      stats.errors.push(`${job.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  stats.fetched = rawPool.length;
  // Prioritize candidates with actual abstracts and highest app-area fit score first
  const preScored = rawPool
    .map((raw) => ({
      raw,
      score: assessDocumentForSelfImprovement(
        raw.text,
        {
          title: raw.title,
          extractionStatus: raw.retrievalDepth === 'metadata_only' ? 'partial' : 'ok',
        },
        focus
      ).fitScore,
    }))
    .sort((a, b) => {
      const depthRank = (d: ScoutCandidate['retrievalDepth']) => (d === 'abstract' || d === 'full_intro' ? 1 : 0);
      return depthRank(b.raw.retrievalDepth) - depthRank(a.raw.retrievalDepth) || b.score - a.score;
    });

  const candidates: ScoutCandidate[] = [];
  for (const item of preScored) {
    if (stats.kept >= config.maxPerTopic) break;
    const c = ingestCandidateIntoVault(vault, privacy, topic, item.raw, config.minFit, focus);
    candidates.push(c);
    if (c.disposition === 'ingested') stats.kept++;
    else if (c.disposition === 'duplicate') stats.duplicates++;
    else if (c.disposition === 'blocked') stats.blocked++;
    else stats.filteredOut++;
  }

  stats.status = stats.errors.length === sourceJobs.length && sourceJobs.length > 0 ? 'error' : 'done';
  return { stats, candidates };
}

export function importSeedResearchPackIntoVault(
  pack: SeedResearchPack,
  state: ScoutState,
  vault: MemoryVaultState,
  privacy: PrivacyGovernanceState,
  focus: ImprovementFocusConfig = loadImprovementFocus()
): { added: number; duplicates: number; filteredOut: number; blocked: number; candidates: ScoutCandidate[] } {
  let added = 0;
  let duplicates = 0;
  let filteredOut = 0;
  let blocked = 0;
  const candidates: ScoutCandidate[] = [];
  const byId = new Map(state.topics.map((t) => [t.id, t]));

  for (const item of pack.items) {
    const topic = byId.get(item.topicId) || state.topics[0];
    if (!topic) continue;
    const c = ingestCandidateIntoVault(
      vault,
      privacy,
      topic,
      {
        id: item.id,
        source: item.source,
        title: item.title,
        authors: item.authors,
        year: item.year,
        url: item.url,
        doi: item.doi,
        text: item.text,
        retrievalDepth: item.retrievalDepth,
      },
      'any', // Seed pack is already pre-screened for real abstracts and high relevance
      focus
    );
    candidates.push(c);
    if (c.disposition === 'ingested') added++;
    else if (c.disposition === 'duplicate') duplicates++;
    else if (c.disposition === 'blocked') blocked++;
    else filteredOut++;
  }

  return { added, duplicates, filteredOut, blocked, candidates };
}
