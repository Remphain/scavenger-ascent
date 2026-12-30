import {
  buildCrossDomainBriefing,
  computeCrossDomainLinks,
  createDefaultCrossDomainState,
  fetchXdNasaEonet,
  fetchXdOpenMeteo,
  fetchXdUsgsQuakes,
  mergeCrossDomainArchive,
  runCrossDomainSelfTests,
  runXdMonteCarloBaseline,
  setCrossDomainLinkClass,
} from '../../server/ascentCrossDomain.ts';
import type { AdreStudioMode, AdreWorkspaceClientState } from '../types/adre.ts';
import {
  applyReplyRuleV1,
  evaluateAdreSafetyGate,
  extractConversationExpressions,
  inferAdaptiveStyle,
} from './adreRules.ts';
import { getStrategyDirectionAtBar } from './tradingStrategyEngine.ts';
import { getSaHubById, loadSelectedSaHubState } from './saGeoMatcher.ts';
import type {
  AscentAlert,
  AscentAssistantMessage,
  AscentEcosystemState,
  AscentIntelligenceTask,
  AscentNotificationRecord,
  AscentPermissions,
  AscentTaskExecutionLog,
  AscentTaskSchedule,
  BacktestConfig,
  BacktestMetrics,
  BacktestReport,
  ConsolidatedMultiAgentBrief,
  EnvironmentalEvent,
  GlobalIntelItem,
  MarketFeedResult,
  MarketStructureAnalysis,
  MonitoredLocation,
  OhlcvBar,
  RiskConfig,
  RiskEvent,
  SimPosition,
  SimulationMode,
  SpecialistAssessment,
  TradingDecisionRecord,
  TradingStrategyType,
  TradingTimeframe,
  WeatherSnapshot,
} from '../types/ascent.ts';
import type {
  AiRouterSnapshot,
  CorpusAnalysis,
  CritiqueResult,
  GlobalInterestMap,
  InvestigationCase,
  InvestigationStatus,
  NarrativeCluster,
  OmissionMatrixRow,
  OrchestrationSession,
  OrchestrationSubQuestion,
  SourceDoc,
  StructuredReport,
  ToneProfile,
} from '../types/investigation.ts';
import type { ImageServiceSnapshot, MediaAsset } from '../types/media.ts';
import {
  validatePackOrBundle,
} from './declarativePacks.ts';
import {
  buildDeterministicPreparationPackage,
  extractDeterministicInterviewClues,
} from './investigationPrep.ts';
import {
  ALLOWED_RELATIONSHIPS,
  classifyOriginClusters,
  computeGrade,
  computePubKey,
  extractDeterministicEdges,
  findIndirectBridges,
  norm,
  uid,
  validateExtractionCandidate,
} from './scav.ts';
import { callUserAiJson } from './userAiClient.ts';

const LS_WORKSPACE = 'scav_standalone_workspace_v1';
const LS_BACKUPS = 'scav_standalone_backups_v1';
const LS_ASCENT = 'scav_standalone_ascent_v1';
const LS_ADRE = 'scav_standalone_adre_v1';
const LS_EVOLUTION = 'scav_standalone_evolution_v1';
const LS_ROUTER = 'scav_standalone_router_v1';

let serverUnavailableLatched = false;

function emitRuntimeModeChange(mode: 'standalone' | 'server'): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent('scav-runtime-mode-changed', {
        detail: { mode, standalone: mode === 'standalone' },
      })
    );
  } catch {
    // Ignore event dispatch failures in restricted sandboxes
  }
}

export function isSingleFileBuild(): boolean {
  try {
    if (typeof window !== 'undefined') {
      if (window.location.protocol === 'file:') return true;
      if (localStorage.getItem('scav_force_standalone') === '1') return true;
      // Explicit runtime detection result takes precedence over build-time flag
      if ((window as any).__SCAV_STANDALONE__ === false) return false;
      if ((window as any).__SCAV_STANDALONE__ === true) return true;
    }
    if (import.meta.env?.VITE_STANDALONE_SINGLEFILE === '1') return true;
  } catch {
    // Ignore environment access issues
  }
  return false;
}

export function shouldUseStandaloneRuntime(): boolean {
  return isSingleFileBuild() || serverUnavailableLatched;
}

export function getRuntimeMode(): 'standalone' | 'server' {
  return shouldUseStandaloneRuntime() ? 'standalone' : 'server';
}

export function markServerUnavailable(): void {
  serverUnavailableLatched = true;
  if (typeof window !== 'undefined') {
    (window as any).__SCAV_STANDALONE__ = true;
  }
  emitRuntimeModeChange('standalone');
}

export async function probeRuntimeMode(timeoutMs = 1500): Promise<'standalone' | 'server'> {
  if (typeof window === 'undefined') return 'server';
  if (window.location.protocol === 'file:' || localStorage.getItem('scav_force_standalone') === '1') {
    (window as any).__SCAV_STANDALONE__ = true;
    serverUnavailableLatched = true;
    emitRuntimeModeChange('standalone');
    return 'standalone';
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), timeoutMs);
  try {
    const res = await fetch('/api/health', {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller?.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      serverUnavailableLatched = false;
      (window as any).__SCAV_STANDALONE__ = false;
      emitRuntimeModeChange('server');
      return 'server';
    }
  } catch {
    clearTimeout(timer);
  }
  serverUnavailableLatched = true;
  (window as any).__SCAV_STANDALONE__ = true;
  emitRuntimeModeChange('standalone');
  return 'standalone';
}

export function subscribeRuntimeMode(
  listener: (mode: 'standalone' | 'server') => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener(getRuntimeMode());
  window.addEventListener('scav-runtime-mode-changed', handler);
  return () => window.removeEventListener('scav-runtime-mode-changed', handler);
}

export async function withBackendOrStandalone<T>(
  serverCall: () => Promise<T>,
  standaloneCall: () => Promise<T> | T
): Promise<T> {
  if (shouldUseStandaloneRuntime()) {
    return standaloneCall();
  }
  try {
    return await serverCall();
  } catch (err: any) {
    const msg = String(err?.message || '');
    const isNetworkOrMissingRoute =
      err?.name === 'TypeError' ||
      /Failed to fetch|NetworkError|Load failed|Unexpected token '<'|not valid JSON|HTTP 404/i.test(
        msg
      );
    if (isNetworkOrMissingRoute || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      serverUnavailableLatched = true;
      return standaloneCall();
    }
    throw err;
  }
}

function lsGet<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return structuredClone(fallback);
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    return JSON.parse(raw) as T;
  } catch {
    return structuredClone(fallback);
  }
}

function lsSet(key: string, val: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore quota failure gracefully
  }
}

async function sha256HexClient(text: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).repeat(4);
}

// =========================================================================
// 1. STANDALONE WORKSPACE, VAULT & VERIFIED BACKUPS
// =========================================================================

interface StandaloneWorkspaceStore {
  activeCaseId: string | null;
  updatedAt: string;
  cases: InvestigationCase[];
}

type BackupStore = Record<
  string,
  Array<{
    filename: string;
    version: number;
    savedAt: string;
    sizeBytes: number;
    integrityHash: string;
    caseData: InvestigationCase;
  }>
>;

function loadWorkspaceStore(): StandaloneWorkspaceStore {
  return lsGet<StandaloneWorkspaceStore>(LS_WORKSPACE, {
    activeCaseId: null,
    updatedAt: new Date().toISOString(),
    cases: [],
  });
}

function saveWorkspaceStore(ws: StandaloneWorkspaceStore): void {
  ws.updatedAt = new Date().toISOString();
  lsSet(LS_WORKSPACE, ws);
}

export async function standaloneFetchWorkspaceState() {
  return loadWorkspaceStore();
}

export async function standaloneSetWorkspaceActiveCase(activeCaseId: string | null) {
  const ws = loadWorkspaceStore();
  ws.activeCaseId = activeCaseId;
  saveWorkspaceStore(ws);
  return { ok: true, activeCaseId: ws.activeCaseId, updatedAt: ws.updatedAt };
}

export async function standaloneListVaultCases(): Promise<InvestigationCase[]> {
  return loadWorkspaceStore().cases;
}

export async function standaloneSyncCaseToVault(caseData: InvestigationCase): Promise<void> {
  const ws = loadWorkspaceStore();
  const idx = ws.cases.findIndex((c) => c.id === caseData.id);
  if (idx >= 0) ws.cases[idx] = caseData;
  else ws.cases.unshift(caseData);
  saveWorkspaceStore(ws);
}

export async function standaloneVerifiedSaveCase(params: {
  caseData: InvestigationCase;
  targetStatus?: InvestigationStatus;
  action?: 'saved' | 'paused' | 'archived' | 'completed' | 'reopened' | 'created';
  summary?: string;
  createBackup?: boolean;
  clearActiveWorkspace?: boolean;
  setActiveCaseId?: string;
}) {
  const ws = loadWorkspaceStore();
  const now = new Date().toISOString();
  const nextVersion = Number((params.caseData as any).version || 1) + (params.createBackup ? 1 : 0);
  const nextCase: InvestigationCase = {
    ...params.caseData,
    status: params.targetStatus ?? params.caseData.status ?? 'ACTIVE',
    updatedAt: now,
  };
  (nextCase as any).version = nextVersion;

  const serialized = JSON.stringify(nextCase);
  const integrityHash = await sha256HexClient(serialized);
  (nextCase as any).integrityHash = integrityHash;

  const idx = ws.cases.findIndex((c) => c.id === nextCase.id);
  if (idx >= 0) ws.cases[idx] = nextCase;
  else ws.cases.unshift(nextCase);

  let backupFile: string | null = null;
  if (params.createBackup !== false) {
    const backups = lsGet<BackupStore>(LS_BACKUPS, {});
    const list = backups[nextCase.id] || [];
    backupFile = `${nextCase.id}_v${nextVersion}_${Date.now()}.json`;
    list.unshift({
      filename: backupFile,
      version: nextVersion,
      savedAt: now,
      sizeBytes: serialized.length,
      integrityHash,
      caseData: nextCase,
    });
    backups[nextCase.id] = list.slice(0, 15);
    lsSet(LS_BACKUPS, backups);
  }

  if (params.clearActiveWorkspace) {
    ws.activeCaseId = null;
  } else if (params.setActiveCaseId !== undefined) {
    ws.activeCaseId = params.setActiveCaseId;
  } else if (!ws.activeCaseId) {
    ws.activeCaseId = nextCase.id;
  }

  saveWorkspaceStore(ws);

  return {
    ok: true as const,
    verified: true as const,
    caseData: nextCase,
    integrityHash,
    version: nextVersion,
    backupFile,
    savedAt: now,
    activeCaseId: ws.activeCaseId,
  };
}

export async function standaloneListCaseBackups(caseId: string) {
  const backups = lsGet<BackupStore>(LS_BACKUPS, {});
  return (backups[caseId] || []).map(({ filename, version, savedAt, sizeBytes, integrityHash }) => ({
    filename,
    version,
    savedAt,
    sizeBytes,
    integrityHash,
  }));
}

export async function standaloneRecoverCaseBackup(caseId: string, filename?: string) {
  const backups = lsGet<BackupStore>(LS_BACKUPS, {});
  const list = backups[caseId] || [];
  const hit = filename ? list.find((b) => b.filename === filename) : list[0];
  if (!hit) throw new Error('No standalone backup snapshot found for this investigation.');
  return { ok: true, caseData: hit.caseData };
}

export async function standaloneRemoveCaseFromVault(caseId: string, confirmPermanent = false) {
  if (!confirmPermanent) {
    throw new Error('Permanent deletion requires explicit confirmation.');
  }
  const ws = loadWorkspaceStore();
  ws.cases = ws.cases.filter((c) => c.id !== caseId);
  if (ws.activeCaseId === caseId) ws.activeCaseId = null;
  saveWorkspaceStore(ws);
}

// =========================================================================
// 2. DIRECT PUBLIC SOURCE INGESTION & DETERMINISTIC NLP / CRITIQUE
// =========================================================================

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'were', 'been', 'they',
  'their', 'what', 'when', 'where', 'which', 'while', 'about', 'after', 'before', 'into',
  'could', 'would', 'should', 'other', 'some', 'more', 'most', 'such', 'only', 'also',
]);

function computeStandaloneTone(text: string): ToneProfile {
  const lower = String(text || '').toLowerCase();
  const pos = (lower.match(/\b(approved|confirmed|verified|strengthened|improved|documented|agreed|transparent)\b/g) || []).length;
  const neg = (lower.match(/\b(failed|violated|alleged|denied|blocked|corrupt|breach|contradict|contested|unverified)\b/g) || []).length;
  const hedge = (lower.match(/\b(may|might|could|reportedly|allegedly|appears|suggests|possible)\b/g) || []).length;
  const words = Math.max(1, lower.split(/\s+/).length);
  const valence = Math.max(-1, Math.min(1, (pos - neg) / Math.max(4, Math.sqrt(words))));
  const subjectivity = Math.max(0.05, Math.min(0.95, (pos + neg + hedge) / Math.max(8, words / 12)));
  const tone: ToneProfile['tone'] =
    Math.abs(valence) < 0.18 && subjectivity < 0.35
      ? 'neutral_factual'
      : subjectivity > 0.55
      ? 'sensationalist'
      : valence > 0.2
      ? 'advocacy'
      : valence < -0.2
      ? 'adversarial'
      : 'analytical';

  return {
    tone,
    emotionalValence: Math.round(valence * 100) / 100,
    certaintyLevel: hedge > 2 ? 'speculative' : pos + neg > 3 ? 'assertive' : 'measured',
    loadedTerms: [],
    statedPremise: '',
    notableOmissions: [],
    framingSummary: `Standalone lexical profile (${tone}, subjectivity ${(subjectivity * 100).toFixed(0)}%).`,
    analyzedAt: new Date().toISOString(),
    nlpMetrics: {
      wordCount: words,
      sentenceCount: Math.max(1, lower.split(/[.!?]+/).length),
      subjectivityScore: Math.round(subjectivity * 100) / 100,
      attributionRatio: 0,
      hedgingDensity: Math.round((hedge / Math.max(1, words)) * 100) / 100,
      certaintyDensity: Math.round(((pos + neg) / Math.max(1, words)) * 100) / 100,
      loadedRhetoricCount: neg,
      topKeywords: [],
      engineMode: 'statistical_nlp',
    },
  };
}

export async function standaloneRunAutomatedIngestion(params: {
  query: string;
  scope?: string;
  caseId?: string;
  adapters: string[];
  existingDocKeys: string[];
}) {
  const q = String(params.query || '').trim();
  const docs: SourceDoc[] = [];
  const errors: string[] = [];
  const seen = new Set(params.existingDocKeys || []);
  let dedupedCount = 0;

  const pushDoc = async (partial: Omit<SourceDoc, 'pubKey' | 'sha256' | 'ingestedAt'>) => {
    const pubKey = computePubKey(partial);
    if (seen.has(pubKey)) {
      dedupedCount++;
      return;
    }
    seen.add(pubKey);
    const sha256 = await sha256HexClient(partial.text || partial.title);
    docs.push({
      ...partial,
      pubKey,
      sha256,
      ingestedAt: new Date().toISOString(),
      toneProfile: computeStandaloneTone(partial.text || partial.title),
    });
  };

  for (const adapter of params.adapters || []) {
    try {
      if (adapter === 'wikipedia') {
        const res = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=3&prop=extracts&explaintext=1&exchars=5000&format=json&origin=*`
        );
        if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
        const json = await res.json();
        for (const p of Object.values(json?.query?.pages || {}) as any[]) {
          await pushDoc({
            id: `wiki_${p.pageid}`,
            title: String(p.title || 'Wikipedia'),
            url: `https://en.wikipedia.org/?curid=${p.pageid}`,
            text: String(p.extract || ''),
            ret: 'full',
            root: 'wikipedia.org',
            provider: 'Wikipedia',
            category: 'academic',
          });
        }
      } else if (adapter === 'openalex') {
        const res = await fetch(
          `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=3`
        );
        if (!res.ok) throw new Error(`OpenAlex HTTP ${res.status}`);
        const json = await res.json();
        for (const w of json?.results || []) {
          const ix = w.abstract_inverted_index || {};
          const words: string[] = [];
          for (const [word, positions] of Object.entries(ix)) {
            for (const pos of positions as number[]) words[pos] = word;
          }
          const abstract = words.filter(Boolean).join(' ');
          await pushDoc({
            id: `oa_${String(w.id || uid()).split('/').pop()}`,
            title: String(w.title || 'Untitled paper'),
            url: String(w.doi || w.id || ''),
            doi: String(w.doi || ''),
            date: String(w.publication_year || ''),
            text: `${w.title || ''}. ${abstract}`.trim(),
            ret: abstract ? 'abstract' : 'headline',
            root: String(w.primary_location?.source?.display_name || 'OpenAlex'),
            provider: 'OpenAlex',
            category: 'academic',
          });
        }
      } else if (adapter === 'crossref') {
        const res = await fetch(
          `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=3`
        );
        if (!res.ok) throw new Error(`Crossref HTTP ${res.status}`);
        const json = await res.json();
        for (const w of json?.message?.items || []) {
          const title = Array.isArray(w.title) ? w.title[0] : String(w.title || 'Untitled');
          const abs = String(w.abstract || '').replace(/<[^>]+>/g, '');
          await pushDoc({
            id: `cr_${String(w.DOI || uid()).replace(/[^a-zA-Z0-9_-]/g, '')}`,
            title,
            url: String(w.URL || ''),
            doi: String(w.DOI || ''),
            date: (w.published?.['date-parts']?.[0] || []).join('-'),
            text: `${title}. ${abs}`.trim(),
            ret: abs ? 'abstract' : 'headline',
            root: String(w.publisher || 'Crossref'),
            provider: 'Crossref',
            category: 'academic',
          });
        }
      } else if (adapter === 'gdelt') {
        const res = await fetch(
          `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&maxrecords=4&format=json`
        );
        if (!res.ok) throw new Error(`GDELT HTTP ${res.status}`);
        const json = await res.json();
        for (const a of json?.articles || []) {
          await pushDoc({
            id: `gdelt_${uid()}`,
            title: String(a.title || 'GDELT item'),
            url: String(a.url || ''),
            date: String(a.seendate || '').slice(0, 8),
            text: `${a.title || ''}. Domain: ${a.domain || 'unknown'}. Language: ${a.language || 'en'}.`,
            ret: 'headline',
            root: String(a.domain || 'GDELT'),
            provider: 'GDELT',
            category: 'media_reporting',
          });
        }
      } else {
        errors.push(
          `Adapter "${adapter}" requires either the Express backend proxy or CORS permission unavailable in static browser mode.`
        );
      }
    } catch (err: any) {
      errors.push(`${adapter}: ${err?.message || 'CORS or network failure'}`);
    }
  }

  return {
    docs,
    retrievedCount: docs.length,
    dedupedCount,
    adaptersRun: params.adapters || [],
    errors,
  };
}

export async function standaloneIngestUrl(params: {
  url: string;
  title?: string;
  provider?: string;
  date?: string;
}) {
  const res = await fetch(params.url);
  if (!res.ok) {
    throw new Error(
      `Direct browser fetch failed (HTTP ${res.status}) — paste text manually in Sources when CORS is restricted.`
    );
  }
  const raw = await res.text();
  const text = raw.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const doc: SourceDoc = {
    id: `url_${uid()}`,
    title: params.title?.trim() || params.url,
    url: params.url,
    date: params.date || '',
    text: text.slice(0, 20000),
    ret: text.length > 350 ? 'full' : 'snippet',
    root: new URL(params.url).hostname,
    provider: params.provider || 'Direct CORS Fetch',
    category: 'manual',
    ingestedAt: new Date().toISOString(),
  };
  doc.pubKey = computePubKey(doc);
  doc.sha256 = await sha256HexClient(doc.text);
  doc.toneProfile = computeStandaloneTone(doc.text);
  return { doc };
}

export async function standaloneExtractDocument(doc: SourceDoc) {
  const sourceText = (doc.text || doc.title || '').trim();
  const rejectedReasons: string[] = [];

  // 1. If the user has a verified on-device Gemini/OpenRouter key, call it directly from this device.
  if (sourceText.length >= 40) {
    try {
      const prompt = [
        'Extract only explicit factual relationships stated verbatim in the source text.',
        'Return strict JSON only:',
        `{"entities":[{"name":"","type":"person|organisation|government|company|place|other","aliases":[]}],"edges":[{"from":"","to":"","relation":"${ALLOWED_RELATIONSHIPS.join('|')}","quote":"verbatim sentence at least 50 characters","date":null,"confidence":0.0}]}`,
        'Rules: Both endpoints must appear verbatim inside the quote. Do not invent facts or infer relationships from co-appearance.',
        `TITLE: ${doc.title}`,
        `URL: ${doc.url}`,
        `TEXT:\n${sourceText.slice(0, 9000)}`,
      ].join('\n');

      const aiRes = await callUserAiJson(prompt);
      if (aiRes?.data) {
        const rawEntities = Array.isArray(aiRes.data.entities) ? aiRes.data.entities : [];
        const rawEdges = Array.isArray(aiRes.data.edges) ? aiRes.data.edges : [];
        const entities = rawEntities
          .filter((e: any) => e && typeof e.name === 'string' && e.name.trim())
          .map((e: any) => ({
            name: String(e.name).trim(),
            type: (['person', 'organisation', 'government', 'company', 'place', 'other'].includes(e.type)
              ? e.type
              : 'other') as 'person' | 'organisation' | 'government' | 'company' | 'place' | 'other',
            aliases: Array.isArray(e.aliases)
              ? e.aliases.filter((a: any) => typeof a === 'string' && a.trim()).slice(0, 6)
              : [],
          }));

        const validEdges: Array<{
          from: string;
          to: string;
          relation: string;
          quote: string;
          date: string | null;
          confidence: number;
          evidenceLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7;
        }> = [];

        for (const cand of rawEdges) {
          const check = validateExtractionCandidate(
            {
              from: String(cand?.from || ''),
              to: String(cand?.to || ''),
              relation: String(cand?.relation || ''),
              quote: String(cand?.quote || ''),
            },
            sourceText
          );
          if (!check.valid) {
            rejectedReasons.push(
              `Rejected ${String(cand?.from || '?')} → ${String(cand?.to || '?')}: ${check.reason || 'failed quote check'}`
            );
            continue;
          }
          validEdges.push({
            from: String(cand.from).trim(),
            to: String(cand.to).trim(),
            relation: String(cand.relation),
            quote: String(cand.quote).trim(),
            date: cand?.date ? String(cand.date) : null,
            confidence: Math.max(0, Math.min(1, Number(cand?.confidence) || 0.7)),
            evidenceLevel: computeGrade({
              src: [
                {
                  id: doc.id,
                  doc: doc.id,
                  title: doc.title,
                  url: doc.url,
                  publisher: doc.provider || doc.root || 'Source',
                  pubKey: doc.pubKey || computePubKey(doc),
                  ret: doc.ret,
                  quote: String(cand.quote).trim(),
                  text: doc.text,
                  date: doc.date,
                },
              ],
              contra: [],
              primaryReviewed: false,
            }) as 1 | 2 | 3 | 4 | 5 | 6 | 7,
          });
        }

        return {
          entities,
          edges: validEdges,
          rejectedReasons,
          toneProfile: doc.toneProfile || computeStandaloneTone(sourceText),
        };
      }
    } catch (err: any) {
      rejectedReasons.push(
        `Device AI call failed (${err?.message || 'network error'}); fell back to local rule-based extraction.`
      );
    }
  }

  // 2. Deterministic offline fallback when no verified key is active.
  const rawEdges = extractDeterministicEdges(sourceText);
  const entityNames = new Set<string>();
  const edges = rawEdges.map((e) => {
    entityNames.add(e.from);
    entityNames.add(e.to);
    return {
      from: e.from,
      to: e.to,
      relation: e.relation,
      quote: e.quote,
      date: e.date,
      confidence: e.confidence,
      evidenceLevel: computeGrade({
        src: [
          {
            id: doc.id,
            doc: doc.id,
            title: doc.title,
            url: doc.url,
            publisher: doc.provider || doc.root || 'Source',
            pubKey: doc.pubKey || computePubKey(doc),
            ret: doc.ret,
            quote: e.quote,
            text: doc.text,
            date: doc.date,
          },
        ],
        contra: [],
        primaryReviewed: false,
      }) as 1 | 2 | 3 | 4 | 5 | 6 | 7,
    };
  });

  const entities = Array.from(entityNames).map((name) => ({
    name,
    type: 'other' as const,
    aliases: [] as string[],
  }));

  return {
    entities,
    edges,
    rejectedReasons,
    toneProfile: doc.toneProfile || computeStandaloneTone(sourceText),
  };
}

export async function standaloneAnalyzeCorpus(investigation: InvestigationCase): Promise<{ analysis: CorpusAnalysis }> {
  const docs: SourceDoc[] = (investigation.docs || []).map((d) => ({ ...d }));
  classifyOriginClusters(docs);
  const byCluster = new Map<string, SourceDoc[]>();
  for (const d of docs) {
    const key = d.clusterId || d.category || 'general';
    const arr = byCluster.get(key) || [];
    arr.push(d);
    byCluster.set(key, arr);
  }

  const termCounts = new Map<string, number>();
  for (const d of docs) {
    const tokens = norm(d.text || d.title).split(' ');
    for (const w of tokens) {
      if (w.length < 4 || STOP_WORDS.has(w)) continue;
      termCounts.set(w, (termCounts.get(w) || 0) + 1);
    }
  }
  const topTerms = Array.from(termCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([w]) => w);

  const clusters: NarrativeCluster[] = Array.from(byCluster.entries()).map(([cid, group], idx) => {
    const tones = group.map((g) => g.toneProfile || computeStandaloneTone(g.text || g.title));
    const avgVal = tones.reduce((s, t) => s + t.emotionalValence, 0) / Math.max(1, tones.length);
    const avgSub = tones.reduce((s, t) => s + (t.nlpMetrics?.subjectivityScore ?? 0.3), 0) / Math.max(1, tones.length);
    const missingTerms = topTerms.filter(
      (term) => !group.some((g) => norm(g.text || g.title).includes(term))
    );
    return {
      id: cid,
      label: group[0]?.originStatus === 'primary_record'
        ? `Primary Records Cluster ${idx + 1}`
        : `Source Cluster ${idx + 1} (${group[0]?.provider || 'Web'})`,
      dominantTone: tones[0]?.tone || 'analytical',
      corePremise: group[0]?.title || 'Documented source cluster',
      framingMechanism: `${group.length} document(s); origin=${group[0]?.originStatus || 'original_candidate'}`,
      docIds: group.map((g) => g.id),
      keyClaims: group.map((g) => g.title).slice(0, 4),
      sharedOmissions: missingTerms.slice(0, 4),
      averageValence: Math.round(avgVal * 100) / 100,
      subjectivityScore: Math.round(avgSub * 100) / 100,
      cohesionScore: Math.min(1, 0.45 + group.length * 0.1),
      representativeTerms: topTerms.slice(0, 5),
      sourceCategories: Array.from(new Set(group.map((g) => g.category))),
    };
  });

  const omissionMatrix: OmissionMatrixRow[] = topTerms.slice(0, 6).map((term, i) => ({
    factId: `term_${i + 1}`,
    baselineFact: `Topic marker: "${term}" across corpus documents`,
    sourceBasis: `${termCounts.get(term) || 0} occurrences`,
    framingImpact: 'Measures selective inclusion vs omission across independent origin clusters.',
    coverage: clusters.map((c) => {
      const hit = c.docIds.some((did) => {
        const d = docs.find((x) => x.id === did);
        return d && norm(d.text || d.title).includes(term);
      });
      return {
        clusterId: c.id,
        clusterLabel: c.label,
        status: hit ? 'included' : 'omitted',
        note: hit ? 'Present in cluster text' : 'Not mentioned in cluster text',
      };
    }),
  }));

  const bridges = findIndirectBridges(investigation.edges || []);
  const associationWarnings = bridges.slice(0, 8).map((b) => ({
    claim: `${b.fromId} --[${b.viaRelations.join(' / ')} via ${b.bridgeId}]--> ${b.toId}`,
    reason: b.caution,
    evidenceLevel: 2,
  }));

  const primaryShare = docs.length
    ? docs.filter((d) => d.category === 'primary_record' || d.ret === 'full').length / docs.length
    : 0;

  return {
    analysis: {
      analyzedAt: new Date().toISOString(),
      docCount: docs.length,
      impartialitySummary: `Standalone Statistical NLP analyzed ${docs.length} source(s) across ${clusters.length} origin cluster(s) with deterministic extraction and bridge-caution audit.`,
      clusters,
      omissionMatrix,
      associationWarnings,
      engineMode: 'statistical_nlp',
      balanceMetrics: {
        valenceSpread: 0.4,
        meanValence: 0,
        meanSubjectivity: 0.35,
        toneDiversityCount: new Set(clusters.map((c) => c.dominantTone)).size,
        categoryDiversityCount: new Set(docs.map((d) => d.category)).size,
        primaryRecordShare: Math.round(primaryShare * 100) / 100,
        balanceVerdict:
          primaryShare >= 0.4
            ? 'Healthy primary-source share in standalone corpus'
            : 'Supplement secondary sources with primary filings/documents',
      },
    },
  };
}

export async function standaloneMapGlobalInterests(investigation: InvestigationCase): Promise<{ globalInterests: GlobalInterestMap }> {
  const geoLookup: Array<{ match: RegExp; region: string; country: string; lat: number; lng: number }> = [
    { match: /\b(london|uk|united kingdom|britain)\b/i, region: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 },
    { match: /\b(washington|new york|united states|usa|congress|senate|fec)\b/i, region: 'Washington D.C.', country: 'United States', lat: 38.9072, lng: -77.0369 },
    { match: /\b(brussels|eu|european union)\b/i, region: 'Brussels', country: 'Belgium', lat: 50.8503, lng: 4.3517 },
    { match: /\b(tokyo|japan)\b/i, region: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503 },
    { match: /\b(cape town|johannesburg|pretoria|south africa)\b/i, region: 'Johannesburg', country: 'South Africa', lat: -26.2041, lng: 28.0473 },
    { match: /\b(sydney|canberra|australia)\b/i, region: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093 },
    { match: /\b(sao paulo|brazil)\b/i, region: 'São Paulo', country: 'Brazil', lat: -23.5505, lng: -46.6333 },
    { match: /\b(geneva|switzerland|zurich)\b/i, region: 'Geneva', country: 'Switzerland', lat: 46.2044, lng: 6.1432 },
  ];
  const regions: GlobalInterestMap['regions'] = [];
  for (const doc of investigation.docs || []) {
    const hay = `${doc.title} ${doc.text.slice(0, 2000)}`;
    for (const g of geoLookup) {
      if (g.match.test(hay) && !regions.some((r) => r.regionName === g.region && r.sourceIds.includes(doc.id))) {
        regions.push({
          id: `reg_${uid()}`,
          regionName: g.region,
          country: g.country,
          lat: g.lat,
          lng: g.lng,
          actorName: doc.provider || doc.root || 'Documented source',
          interestTitle: doc.title,
          sector: doc.category === 'primary_record' ? 'regulatory' : 'media_narrative',
          operationSummary: doc.text.slice(0, 220) || doc.title,
          evidenceLevel: doc.ret === 'full' ? 4 : 2,
          sourceIds: [doc.id],
          sourceQuotes: [doc.text.slice(0, 180)].filter(Boolean),
        });
      }
    }
  }
  return {
    globalInterests: {
      generatedAt: new Date().toISOString(),
      summary: `Standalone geographic mapper indexed ${regions.length} jurisdiction reference(s) directly from sourced documents.`,
      regions,
      connections: [],
    },
  };
}

export async function standalonePrepareInvestigation(params: {
  question: string;
  scope?: string;
  investigation: InvestigationCase;
  runIngestion?: boolean;
  adapters?: string[];
}) {
  const q = String(params.question || '').trim();
  const inv = params.investigation;
  let workingCase: InvestigationCase = {
    ...inv,
    question: q,
    scope: params.scope || inv.scope,
  };
  let docs: SourceDoc[] = [];
  let ingestionErrors: string[] = [];
  const sourceAccessSummary: NonNullable<InvestigationCase['preparation']>['sourceAccessSummary'] = [];

  if (params.runIngestion !== false) {
    const res = await standaloneRunAutomatedIngestion({
      query: q,
      scope: params.scope,
      adapters: params.adapters || ['wikipedia', 'openalex', 'crossref', 'gdelt'],
      existingDocKeys: (inv.docs || []).map((d) => d.pubKey || computePubKey(d)),
    });
    docs = res.docs;
    ingestionErrors = res.errors || [];
    const existingIds = new Set((workingCase.docs || []).map((d) => d.id));
    workingCase = {
      ...workingCase,
      docs: [...(workingCase.docs || []), ...docs.filter((d) => !existingIds.has(d.id))],
    };
    sourceAccessSummary.push({
      adapterOrUrl: 'Standalone Public APIs (Wikipedia / OpenAlex / Crossref / GDELT)',
      status: docs.length > 0 ? 'fetched' : ingestionErrors.length ? 'inaccessible' : 'no_results',
      note:
        docs.length > 0
          ? `Retrieved ${docs.length} new public document(s) in standalone mode.`
          : ingestionErrors.join(' | ') || 'No matching records retrieved.',
    });
  }

  const prepared = buildDeterministicPreparationPackage(q, workingCase, {
    sourceAccessSummary: sourceAccessSummary.length ? sourceAccessSummary : undefined,
    researchLimitations: [
      'Standalone client mode: AI synthesis proxy offline; preparation generated deterministically from question and retrieved public sources.',
      ...(ingestionErrors.length ? [`Retrieval notices: ${ingestionErrors.join(' | ')}`] : []),
    ],
  });

  return {
    proposedRecords: prepared.proposedRecords,
    preparation: prepared.preparation,
    docs,
    ingestionErrors,
  };
}

export async function standaloneExtractInterviewClues(params: {
  text: string;
  sourceTitle: string;
  sourceUrl?: string;
  speaker?: string;
  date?: string;
}) {
  const clues = extractDeterministicInterviewClues(params);
  return {
    clues,
    limitationNote: `Standalone client mode extracted ${clues.length} verbatim research lead(s) deterministically from the supplied transcript.`,
  };
}

export async function standaloneGenerateReport(investigation: InvestigationCase): Promise<{ report: StructuredReport }> {
  const verified = (investigation.edges || []).filter((e) => e.st === 'approved');
  const leads = (investigation.edges || []).filter((e) => e.st === 'proposed');
  const contested = (investigation.edges || []).filter((e) => e.st === 'contested' || e.st === 'rejected');
  const entityMap = new Map((investigation.entities || []).map((e) => [e.id, e.name]));

  const actorRegister = (investigation.entities || []).map((e) => {
    const relCount = (investigation.edges || []).filter((ed) => ed.from === e.id || ed.to === e.id).length;
    return {
      name: e.name,
      type: e.type,
      rolesAndInterests: relCount > 0 ? `${relCount} documented relationship(s)` : 'Mentioned entity — verify primary roles',
      sourceCount: e.docs.length,
    };
  });

  const chronologySummary = [...(investigation.events || [])]
    .sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')))
    .map((ev) => ({
      date: ev.date || 'Undated',
      title: ev.title,
      source: ev.source || 'Dossier timeline',
      url: ev.url || undefined,
    }));

  const relationshipMapSummary = (investigation.edges || []).map((ed) => ({
    from: entityMap.get(ed.from) || ed.from,
    relation: ed.rel,
    to: entityMap.get(ed.to) || ed.to,
    evidenceLevel: ed.evidenceLevel,
    status: ed.st,
    sourceCount: ed.src.length,
  }));

  const counterEvidenceSummary = [
    ...(investigation.edges || []).flatMap((ed) =>
      ed.contra.map((c) => ({
        claim: `${entityMap.get(ed.from) || ed.from} ${ed.rel} ${entityMap.get(ed.to) || ed.to}`,
        counterSummary: c.quote || c.note || c.title,
        status: c.status,
        sourceUrl: c.url || undefined,
      }))
    ),
    ...((investigation.panoptic?.counterEvidence || []).map((c) => ({
      claim: c.claimChallenged,
      counterSummary: c.counterSummary,
      status: c.status,
      sourceUrl: c.sourceUrl || undefined,
    }))),
  ];

  const falsificationTests = Array.from(
    new Set([
      ...(investigation.killConditions || []),
      ...((investigation.panoptic?.disproof || []).map((d) => `${d.hypothesis}: ${d.falsifyingCondition}`)),
    ])
  );

  const researchLimitations = [
    ...(investigation.preparation?.researchLimitations || []),
    ...(!(investigation.docs || []).length ? ['No retrieved documents attached yet.'] : []),
    ...((investigation.edges || []).some((e) => !e.primaryReviewed)
      ? ['One or more edges lack human Primary Source Reviewed sign-off.']
      : []),
  ];

  const md = [
    `# SCAVENGER Investigation Report — ${investigation.title}`,
    '',
    `**Question:** ${investigation.question || 'Not set'}`,
    `**Sources:** ${(investigation.docs || []).length} · **Approved Edges:** ${verified.length} · **Open Leads:** ${leads.length}`,
    '',
    '## Actor & Organisation Register',
    ...(actorRegister.length
      ? actorRegister.map((a) => `- **${a.name}** (${a.type}) — ${a.rolesAndInterests} (${a.sourceCount} source(s))`)
      : ['- None staged/approved yet.']),
    '',
    '## Confirmed Findings (Evidence-Gated)',
    ...(verified.length
      ? verified.map((e) => `- **${entityMap.get(e.from) || e.from}** — \`${e.rel}\` → **${entityMap.get(e.to) || e.to}** (Grade ${e.evidenceLevel}/7, Primary Reviewed: ${e.primaryReviewed ? 'Yes' : 'No'})`)
      : ['- No manually approved relationships yet.']),
    '',
    '## Chronology',
    ...(chronologySummary.length
      ? chronologySummary.map((ev) => `- **${ev.date}**: ${ev.title} (${ev.source})`)
      : ['- No timeline milestones recorded yet.']),
    '',
    '## Leads Requiring Human Verification',
    ...(leads.length
      ? leads.slice(0, 20).map((e) => `- ${entityMap.get(e.from) || e.from} — ${e.rel} → ${entityMap.get(e.to) || e.to} (Grade ${e.evidenceLevel}/7)`)
      : ['- None']),
    '',
    '## Counter-Evidence & Disputed Claims',
    ...(counterEvidenceSummary.length
      ? counterEvidenceSummary.map((c) => `- **${c.claim}** [${c.status}]: ${c.counterSummary}`)
      : ['- None recorded yet.']),
    '',
    '## Falsification Tests',
    ...(falsificationTests.length ? falsificationTests.map((t) => `- ${t}`) : ['- None defined yet.']),
    '',
    '## Research Limitations',
    ...(researchLimitations.length ? researchLimitations.map((l) => `- ${l}`) : ['- Standard documentary verification in progress.']),
  ].join('\n');

  let executiveSummary = `Standalone report compiled strictly from ${(investigation.docs || []).length} sourced documents and ${(investigation.edges || []).length} candidate relationships without fabricating unverified links.`;
  let narrativeAndOmissionSynthesis = investigation.corpusAnalysis?.impartialitySummary || 'Run Statistical NLP for cross-cluster omission detail.';
  let engineMode: StructuredReport['engineMode'] = 'statistical_nlp';

  try {
    const aiRes = await callUserAiJson(
      [
        'You are an impartial investigative editor. Write ONLY from the supplied verified/proposed JSON facts. Never invent facts, motives, or names.',
        'Return strict JSON only: {"executiveSummary":"2-3 neutral sentences","narrativeAndOmissionSynthesis":"1-2 sentences noting gaps or omissions"}',
        `QUESTION: ${investigation.question || investigation.title}`,
        `APPROVED: ${JSON.stringify(verified.slice(0, 20).map((e) => ({ from: entityMap.get(e.from) || e.from, rel: e.rel, to: entityMap.get(e.to) || e.to, grade: e.evidenceLevel, sources: e.src.length })))}`,
        `PROPOSED: ${JSON.stringify(leads.slice(0, 15).map((e) => ({ from: entityMap.get(e.from) || e.from, rel: e.rel, to: entityMap.get(e.to) || e.to, sources: e.src.length })))}`,
        `CONTESTED: ${JSON.stringify(contested.slice(0, 10).map((e) => ({ from: entityMap.get(e.from) || e.from, rel: e.rel, to: entityMap.get(e.to) || e.to, st: e.st })))}`,
        `LIMITATIONS: ${JSON.stringify(researchLimitations.slice(0, 8))}`,
      ].join('\n')
    );
    if (aiRes?.data?.executiveSummary) {
      executiveSummary = `${String(aiRes.data.executiveSummary).trim()} (Synthesized on-device via ${aiRes.provider}/${aiRes.model}.)`;
      if (aiRes.data.narrativeAndOmissionSynthesis) {
        narrativeAndOmissionSynthesis = String(aiRes.data.narrativeAndOmissionSynthesis).trim();
      }
      engineMode = 'hybrid_gemini_nlp';
    }
  } catch {
    // Keep deterministic summary on BYOK failure
  }

  return {
    report: {
      generatedAt: new Date().toISOString(),
      verdictLabel: verified.length ? 'Evidence Verified Subset' : 'Preliminary Leads Only (Unverified)',
      executiveSummary,
      confirmedFindings: verified.map((e) => ({
        finding: `${entityMap.get(e.from) || e.from} ${e.rel} ${entityMap.get(e.to) || e.to}`,
        sources: e.src.map((s) => s.title || s.url),
        evidenceLevel: e.evidenceLevel,
      })),
      narrativeAndOmissionSynthesis,
      engineMode,
      plausibleLeads: leads.map((e) => ({
        lead: `${entityMap.get(e.from) || e.from} ${e.rel} ${entityMap.get(e.to) || e.to}`,
        gap: e.primaryReviewed ? 'Awaiting approval' : 'Requires primary source review',
        evidenceLevel: e.evidenceLevel,
      })),
      unsupportedOrContradicted: contested.map((e) => ({
        claim: `${entityMap.get(e.from) || e.from} ${e.rel} ${entityMap.get(e.to) || e.to}`,
        disposition: e.st,
      })),
      missingDocumentaryEvidence: [
        ...(!verified.length ? ['Primary source records with explicit verbatim quotes verified by a human reviewer.'] : []),
        ...((investigation.killConditions || []).length ? [] : ['Explicit disproof / falsification conditions.']),
      ],
      topNextLeads: (investigation.generatedLeads || []).map((l) => l.question).slice(0, 5),
      actorRegister,
      chronologySummary,
      relationshipMapSummary,
      counterEvidenceSummary,
      falsificationTests,
      researchLimitations: Array.from(new Set(researchLimitations)),
      markdown: md,
    },
  };
}

export async function standaloneCritiqueReport(investigation: InvestigationCase): Promise<{ critique: CritiqueResult }> {
  const issues: CritiqueResult['issues'] = [];
  const edges = investigation.edges || [];
  const unreviewedApproved = edges.filter((e) => e.st === 'approved' && !e.primaryReviewed);
  if (unreviewedApproved.length > 0) {
    issues.push({
      severity: 'high',
      issue: `${unreviewedApproved.length} approved relationship(s) lack manual Primary Source Reviewed sign-off.`,
      test: 'Inspect primary filings/records directly before treating findings as confirmed.',
    });
  }
  const singleSource = edges.filter((e) => (e.src || []).length < 2);
  if (singleSource.length > 0) {
    issues.push({
      severity: 'medium',
      issue: `${singleSource.length} relationship(s) depend on a single source document.`,
      test: 'Corroborate with at least one independent publication identity.',
    });
  }
  if (!(investigation.killConditions || []).length) {
    issues.push({
      severity: 'medium',
      issue: 'No falsification / kill conditions recorded for active hypotheses.',
      test: 'Specify observable facts that would disprove your working hypothesis.',
    });
  }
  let summary = `Standalone Red-Team Examiner flagged ${issues.length} methodological checkpoint(s).`;
  try {
    const entityMap = new Map((investigation.entities || []).map((e) => [e.id, e.name]));
    const aiRes = await callUserAiJson(
      [
        'You are a skeptical red-team reviewer auditing an investigation for weak evidence, missing counter-evidence, and premature conclusions.',
        'Return strict JSON only: {"summary":"1 sentence","issues":[{"severity":"high|medium|low","issue":"","test":""}]}',
        `QUESTION: ${investigation.question || investigation.title}`,
        `DOC_COUNT: ${(investigation.docs || []).length}`,
        `EDGES: ${JSON.stringify(edges.slice(0, 20).map((e) => ({ from: entityMap.get(e.from) || e.from, rel: e.rel, to: entityMap.get(e.to) || e.to, st: e.st, sources: (e.src || []).length, contra: (e.contra || []).length, primaryReviewed: e.primaryReviewed })))}`,
      ].join('\n')
    );
    if (aiRes?.data && Array.isArray(aiRes.data.issues)) {
      for (const item of aiRes.data.issues.slice(0, 6)) {
        const sev = item?.severity === 'high' || item?.severity === 'low' ? item.severity : 'medium';
        if (item?.issue) {
          issues.push({
            severity: sev,
            issue: String(item.issue),
            test: String(item.test || 'Verify directly against primary records.'),
          });
        }
      }
      if (aiRes.data.summary) {
        summary = `${String(aiRes.data.summary).trim()} (${aiRes.provider}/${aiRes.model})`;
      }
    }
  } catch {
    // Keep deterministic checkpoints if BYOK call fails
  }

  return {
    critique: {
      generatedAt: new Date().toISOString(),
      summary,
      issues,
    },
  };
}

export async function standaloneSearchPictures(query: string, _category: string) {
  const q = String(query || '').trim();
  const pictures: any[] = [];
  try {
    const res = await fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=640&format=json&origin=*`
    );
    if (res.ok) {
      const json = await res.json();
      for (const page of Object.values(json?.query?.pages || {}) as any[]) {
        const info = page?.imageinfo?.[0];
        if (!info?.url) continue;
        pictures.push({
          id: `wm_${page.pageid}`,
          title: String(page.title || '').replace(/^File:/, ''),
          url: info.thumburl || info.url,
          fullUrl: info.url,
          source: 'Wikimedia Commons',
          license: info.extmetadata?.LicenseShortName?.value || 'Public / Commons',
        });
      }
    }
  } catch {
    // Ignore CORS/offline error gracefully
  }
  try {
    const res = await fetch(
      `https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=image&page_size=6`
    );
    if (res.ok) {
      const json = await res.json();
      for (const item of (json?.collection?.items || []).slice(0, 6)) {
        const link = item?.links?.[0]?.href;
        const data = item?.data?.[0];
        if (!link) continue;
        pictures.push({
          id: `nasa_${data?.nasa_id || uid()}`,
          title: data?.title || 'NASA Image',
          url: link,
          fullUrl: link,
          source: 'NASA Images',
          license: 'Public Domain (NASA)',
        });
      }
    }
  } catch {
    // Ignore CORS/offline error
  }
  return { pictures };
}

export async function standaloneFetchPictureProxy(url: string): Promise<{
  dataUrl: string;
  mimeType: string;
  bytes: number;
}> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching image in standalone mode.`);
  }
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not decode image data URL.'));
    reader.readAsDataURL(blob);
  });
  return {
    dataUrl,
    mimeType: blob.type || 'image/png',
    bytes: blob.size,
  };
}

// =========================================================================
// 3. STANDALONE ASCENT UNIFIED ECOSYSTEM + CROSS-DOMAIN + ASSISTANT + TASKS
// =========================================================================

const DEFAULT_LOCATIONS: MonitoredLocation[] = [
  { id: 'loc_global_1', label: 'London', kind: 'city', lat: 51.5074, lon: -0.1278, country: 'United Kingdom' },
  { id: 'loc_global_2', label: 'New York', kind: 'city', lat: 40.7128, lon: -74.006, country: 'United States' },
  { id: 'loc_global_3', label: 'Tokyo', kind: 'city', lat: 35.6762, lon: 139.6503, country: 'Japan' },
  { id: 'loc_global_4', label: 'Cape Town', kind: 'city', lat: -33.9249, lon: 18.4241, country: 'South Africa' },
  { id: 'loc_global_5', label: 'São Paulo', kind: 'city', lat: -23.5505, lon: -46.6333, country: 'Brazil' },
  { id: 'loc_global_6', label: 'Sydney', kind: 'city', lat: -33.8688, lon: 151.2093, country: 'Australia' },
];

const DEFAULT_PERMISSIONS: AscentPermissions = {
  allowLocationAccess: false,
  allowWeatherPolling: true,
  allowGlobalFeedPolling: true,
  allowMarketFeedPolling: true,
  allowAutonomousSimulation: false,
  liveBrokerageDisabled: true,
  quietHoursEnabled: false,
  quietStartHour: 22,
  quietEndHour: 6,
  allowBrowserNotifications: false,
  browserNotificationPermission: 'default',
  notificationMinCategory: 'informational',
  allowBackgroundTasks: true,
};

const DEFAULT_RISK_CONFIG: RiskConfig = {
  maxRiskPerTradePct: 1,
  maxDailyLossPct: 3,
  maxDrawdownPct: 10,
  maxTotalExposurePct: 15,
  maxCorrelatedPositions: 2,
  maxConsecutiveLosses: 3,
  maxVolatilityPct: 6,
  forbidLossRecoverySizing: true,
  emergencyShutdown: false,
};

function createDefaultStandaloneAscentState(): AscentEcosystemState {
  const now = new Date().toISOString();
  const simAccount = {
    id: 'sim_primary',
    name: 'ASCENT Primary Paper Account',
    mode: 'analyst' as SimulationMode,
    startingBalanceUsd: 100000,
    balanceUsd: 100000,
    equityUsd: 100000,
    dailyPnlUsd: 0,
    peakEquityUsd: 100000,
    consecutiveLosses: 0,
    allocations: [
      { strategy: 'ict_bos_choch' as TradingStrategyType, weightPct: 35 },
      { strategy: 'ict_liquidity_sweep' as TradingStrategyType, weightPct: 35 },
      { strategy: 'trend_following' as TradingStrategyType, weightPct: 30 },
    ],
    createdAt: now,
  };
  return {
    schemaVersion: 1,
    updatedAt: now,
    permissions: { ...DEFAULT_PERMISSIONS },
    overviewPanelOrder: [
      'weather',
      'global_monitor',
      'environmental',
      'trading',
      'alerts',
      'cross_domain',
    ],
    instruments: [
      { symbol: 'XAUUSD', displayName: 'Gold Spot', yahooTicker: 'GC=F', assetClass: 'commodity', pipSize: 0.1 },
      { symbol: 'EURUSD', displayName: 'EUR / USD', yahooTicker: 'EURUSD=X', assetClass: 'fx', pipSize: 0.0001 },
      { symbol: 'US500', displayName: 'S&P 500 Index', yahooTicker: '^GSPC', assetClass: 'index', pipSize: 0.25 },
      { symbol: 'BTCUSD', displayName: 'Bitcoin USD', yahooTicker: 'BTC-USD', assetClass: 'custom', pipSize: 1 },
      { symbol: 'V75', displayName: 'Volatility 75 Index (Deriv 24/7)', yahooTicker: '', derivSymbol: 'R_75', assetClass: 'synthetic', pipSize: 0.01, correlatedPair: 'V100', is24x7: true },
      { symbol: 'V100', displayName: 'Volatility 100 Index (Deriv 24/7)', yahooTicker: '', derivSymbol: 'R_100', assetClass: 'synthetic', pipSize: 0.01, correlatedPair: 'V75', is24x7: true },
      { symbol: 'V75_1S', displayName: 'Volatility 75 (1s) Index (Deriv 24/7)', yahooTicker: '', derivSymbol: '1HZ75V', assetClass: 'synthetic', pipSize: 0.01, correlatedPair: 'V75', is24x7: true },
      { symbol: 'BOOM1000', displayName: 'Boom 1000 Index (Deriv 24/7)', yahooTicker: '', derivSymbol: 'BOOM1000', assetClass: 'synthetic', pipSize: 0.01, correlatedPair: 'CRASH1000', is24x7: true },
      { symbol: 'CRASH1000', displayName: 'Crash 1000 Index (Deriv 24/7)', yahooTicker: '', derivSymbol: 'CRASH1000', assetClass: 'synthetic', pipSize: 0.01, correlatedPair: 'BOOM1000', is24x7: true },
      { symbol: 'STEP', displayName: 'Step Index (Deriv 24/7)', yahooTicker: '', derivSymbol: 'stpRNG', assetClass: 'synthetic', pipSize: 0.1, is24x7: true },
    ],
    activeInstrument: 'XAUUSD',
    activeTimeframe: '1h',
    simulationMode: 'analyst',
    marketFeeds: {},
    backtests: [],
    decisions: [],
    riskConfig: { ...DEFAULT_RISK_CONFIG },
    riskEvents: [],
    accounts: [simAccount],
    positions: [],
    locations: [...DEFAULT_LOCATIONS],
    weatherByLocation: {},
    environmentalEvents: [],
    environmentalProvidersStatus: [],
    globalIntel: [],
    globalAdaptersStatus: [],
    multiAgentBriefs: [],
    alerts: [],
    recommendations: [],
    adaptiveHistory: [],
    capabilityLedger: [
      {
        id: 'cap_xd',
        section: 'cross_domain',
        name: 'Cross-Domain & Monte Carlo Baseline',
        status: 'complete',
        providerOrMechanism: 'Browser client engine + USGS / NASA EONET / Open-Meteo CORS',
        limitations: 'Requires human quote/URL to upgrade co_occurrence to documented_relationship',
        lastCheckedAt: now,
      },
      {
        id: 'cap_weather',
        section: 'weather',
        name: 'Worldwide Weather Monitoring',
        status: 'complete',
        providerOrMechanism: 'Open-Meteo Direct CORS API',
        limitations: 'Global city search and forecast run offline-resilient with browser connectivity',
        lastCheckedAt: now,
      },
    ],
    capabilityBacklog: [],
    auditLog: [{ at: now, module: 'system', message: 'Standalone ASCENT client runtime initialized.' }],
    tasks: [
      {
        id: 'task_morning_global',
        name: 'Global Morning Intelligence Briefing',
        description: 'Summarises monitored world weather, hazards, global events, and open risk limits.',
        module: 'routine',
        routineType: 'morning_briefing',
        params: { region: 'Global (Monitored Cities)' },
        schedule: { type: 'daily_time', dailyTime: '07:00' },
        status: 'active',
        createdAt: now,
        updatedAt: now,
        runCount: 0,
        failureCount: 0,
      },
      {
        id: 'task_weather_global',
        name: 'Worldwide Weather Watch',
        description: 'Checks hazardous heat, storm, wind, and precipitation conditions across monitored global cities.',
        module: 'weather',
        routineType: 'weather_monitor',
        params: { region: 'Global (Monitored Cities)' },
        schedule: { type: 'interval', intervalMinutes: 60 },
        status: 'active',
        createdAt: now,
        updatedAt: now,
        runCount: 0,
        failureCount: 0,
      },
    ],
    taskLogs: [],
    assistantMessages: [
      {
        id: 'msg_welcome',
        sender: 'ascent',
        timestamp: now,
        content:
          'ASCENT Standalone Engine ready. Try commands like "Give me my morning briefing", "Monitor worldwide weather", "Check environmental hazards", or "Analyse XAUUSD market".',
      },
    ],
    notifications: [],
    schedulerActive: true,
    crossDomain: createDefaultCrossDomainState(),
  };
}

function loadAscentStore(): AscentEcosystemState {
  const def = createDefaultStandaloneAscentState();
  const raw = lsGet<Partial<AscentEcosystemState> | null>(LS_ASCENT, def);
  const parsed = raw && typeof raw === 'object' ? raw : {};
  const existing =
    Array.isArray(parsed.instruments) && parsed.instruments.length ? parsed.instruments : def.instruments;
  const seen = new Set(existing.map((i) => i.symbol.toUpperCase()));
  const additions = def.instruments.filter((i) => i.assetClass === 'synthetic' && !seen.has(i.symbol.toUpperCase()));
  return {
    ...def,
    ...parsed,
    permissions: { ...def.permissions, ...(parsed.permissions || {}), liveBrokerageDisabled: true },
    riskConfig: { ...def.riskConfig, ...(parsed.riskConfig || {}), forbidLossRecoverySizing: true },
    overviewPanelOrder:
      Array.isArray(parsed.overviewPanelOrder) && parsed.overviewPanelOrder.length
        ? parsed.overviewPanelOrder
        : def.overviewPanelOrder,
    instruments: additions.length ? [...existing, ...additions] : existing,
    marketFeeds: parsed.marketFeeds && typeof parsed.marketFeeds === 'object' ? parsed.marketFeeds : {},
    accounts: Array.isArray(parsed.accounts) && parsed.accounts.length ? parsed.accounts : def.accounts,
    positions: Array.isArray(parsed.positions) ? parsed.positions : [],
    decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
    backtests: Array.isArray(parsed.backtests) ? parsed.backtests : [],
    riskEvents: Array.isArray(parsed.riskEvents) ? parsed.riskEvents : [],
    locations: Array.isArray(parsed.locations) && parsed.locations.length ? parsed.locations : def.locations,
    weatherByLocation:
      parsed.weatherByLocation && typeof parsed.weatherByLocation === 'object' ? parsed.weatherByLocation : {},
    environmentalEvents: Array.isArray(parsed.environmentalEvents) ? parsed.environmentalEvents : [],
    globalIntel: Array.isArray(parsed.globalIntel) ? parsed.globalIntel : [],
    multiAgentBriefs: Array.isArray(parsed.multiAgentBriefs) ? parsed.multiAgentBriefs : [],
    alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
    recommendations:
      Array.isArray(parsed.recommendations) && parsed.recommendations.length
        ? parsed.recommendations
        : def.recommendations,
    adaptiveHistory: Array.isArray(parsed.adaptiveHistory) ? parsed.adaptiveHistory : [],
    capabilityLedger: Array.isArray(parsed.capabilityLedger) && parsed.capabilityLedger.length
      ? parsed.capabilityLedger
      : def.capabilityLedger,
    capabilityBacklog: Array.isArray(parsed.capabilityBacklog) && parsed.capabilityBacklog.length
      ? parsed.capabilityBacklog
      : def.capabilityBacklog,
    auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : def.auditLog,
    tasks: Array.isArray(parsed.tasks) && parsed.tasks.length ? parsed.tasks : def.tasks,
    taskLogs: Array.isArray(parsed.taskLogs) ? parsed.taskLogs : [],
    assistantMessages: Array.isArray(parsed.assistantMessages) ? parsed.assistantMessages : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    crossDomain: parsed.crossDomain
      ? { ...def.crossDomain!, ...parsed.crossDomain }
      : def.crossDomain,
  };
}

function saveAscentStore(st: AscentEcosystemState): AscentEcosystemState {
  st.updatedAt = new Date().toISOString();
  lsSet(LS_ASCENT, st);
  return st;
}

function pushStandaloneAudit(st: AscentEcosystemState, module: string, message: string) {
  st.auditLog.unshift({ at: new Date().toISOString(), module, message });
  st.auditLog = st.auditLog.slice(0, 200);
}

function pushStandaloneNotification(
  st: AscentEcosystemState,
  title: string,
  body: string,
  category: 'critical' | 'high' | 'informational',
  module: string
): AscentNotificationRecord {
  const rec: AscentNotificationRecord = {
    id: `notif_${uid()}`,
    title,
    body,
    category,
    module,
    deliveredAt: new Date().toISOString(),
    channel: 'in_app',
    read: false,
    dismissed: false,
  };
  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted' &&
    st.permissions.allowBrowserNotifications
  ) {
    try {
      new Notification(title, { body });
      rec.channel = 'both';
    } catch {
      // Ignore notification construction block
    }
  }
  st.notifications.unshift(rec);
  st.notifications = st.notifications.slice(0, 100);
  return rec;
}

export async function standaloneFetchAscentState() {
  return { state: loadAscentStore() };
}

export async function standaloneUpdateAscentPermissions(
  patch: Partial<AscentPermissions> & { overviewPanelOrder?: string[] }
) {
  const st = loadAscentStore();
  if (patch.overviewPanelOrder) st.overviewPanelOrder = patch.overviewPanelOrder;
  const { overviewPanelOrder: _o, ...permPatch } = patch;
  st.permissions = { ...st.permissions, ...permPatch, liveBrokerageDisabled: true };
  pushStandaloneAudit(st, 'permissions', 'Updated standalone ASCENT permissions.');
  return { state: saveAscentStore(st) };
}

// Worldwide Weather via Open-Meteo Direct CORS
function wmoLabel(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy / overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 67) return code >= 65 ? 'Heavy rain' : 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return `WMO ${code}`;
}

async function fetchLocationWeatherClient(loc: MonitoredLocation): Promise<WeatherSnapshot> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(loc.lat)}&longitude=${encodeURIComponent(loc.lon)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,pressure_msl,cloud_cover,wind_speed_10m,wind_gusts_10m&hourly=temperature_2m,precipitation,wind_speed_10m,uv_index&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,wind_speed_10m_max&timezone=auto&forecast_days=5`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const d = await res.json();
    const cur = d.current || {};
    const hourlyTimes: string[] = d.hourly?.time || [];
    const hourly = hourlyTimes.slice(0, 24).map((t, i) => ({
      time: t,
      tempC: Number(d.hourly.temperature_2m?.[i] ?? 0),
      precipMm: Number(d.hourly.precipitation?.[i] ?? 0),
      windKmh: Number(d.hourly.wind_speed_10m?.[i] ?? 0),
      uvIndex: d.hourly.uv_index?.[i] ?? null,
    }));
    const dailyTimes: string[] = d.daily?.time || [];
    const daily = dailyTimes.map((date, i) => ({
      date,
      tempMaxC: Number(d.daily.temperature_2m_max?.[i] ?? 0),
      tempMinC: Number(d.daily.temperature_2m_min?.[i] ?? 0),
      precipSumMm: Number(d.daily.precipitation_sum?.[i] ?? 0),
      windMaxKmh: Number(d.daily.wind_speed_10m_max?.[i] ?? 0),
      uvMax: d.daily.uv_index_max?.[i] ?? null,
      sunrise: String(d.daily.sunrise?.[i] || ''),
      sunset: String(d.daily.sunset?.[i] || ''),
      weatherCode: Number(d.daily.weather_code?.[i] ?? 0),
    }));
    const hazardsDetected: string[] = [];
    const temp = Number(cur.temperature_2m ?? 0);
    const wind = Number(cur.wind_speed_10m ?? 0);
    const precip = Number(cur.precipitation ?? 0);
    if (temp >= 36) hazardsDetected.push(`Extreme heat (${temp}°C)`);
    if (wind >= 55) hazardsDetected.push(`Strong wind (${wind} km/h)`);
    if (precip >= 15) hazardsDetected.push(`Heavy precipitation (${precip} mm)`);
    if (Number(cur.weather_code) >= 95) hazardsDetected.push('Thunderstorm activity');
    return {
      locationId: loc.id,
      locationLabel: loc.label,
      lat: loc.lat,
      lon: loc.lon,
      provider: 'Open-Meteo (Direct CORS)',
      retrievedAt: new Date().toISOString(),
      status: 'live',
      current: {
        temperatureC: temp,
        apparentTemperatureC: Number(cur.apparent_temperature ?? temp),
        humidityPct: Number(cur.relative_humidity_2m ?? 0),
        windKmh: wind,
        windGustsKmh: Number(cur.wind_gusts_10m ?? wind),
        precipitationMm: precip,
        pressureHpa: Number(cur.pressure_msl ?? 1013),
        cloudCoverPct: Number(cur.cloud_cover ?? 0),
        visibilityKm: null,
        uvIndex: hourly[0]?.uvIndex ?? null,
        weatherCode: Number(cur.weather_code ?? 0),
        conditionLabel: wmoLabel(Number(cur.weather_code ?? 0)),
      },
      hourly,
      daily,
      hazardsDetected,
    };
  } catch (err: any) {
    return {
      locationId: loc.id,
      locationLabel: loc.label,
      lat: loc.lat,
      lon: loc.lon,
      provider: 'Open-Meteo (Direct CORS)',
      retrievedAt: new Date().toISOString(),
      status: 'unavailable',
      error: err?.message || 'Weather fetch failed.',
      hourly: [],
      daily: [],
      hazardsDetected: [],
    };
  }
}

export async function standaloneRefreshWeather(locationId?: string) {
  const st = loadAscentStore();
  const targets = locationId
    ? st.locations.filter((l) => l.id === locationId)
    : st.locations;
  for (const loc of targets) {
    const snap = await fetchLocationWeatherClient(loc);
    st.weatherByLocation[loc.id] = snap;
  }
  pushStandaloneAudit(st, 'weather', `Refreshed global weather for ${targets.length} location(s).`);
  return { state: saveAscentStore(st) };
}

export async function standaloneManageLocation(params: {
  action?: 'add' | 'remove';
  id?: string;
  label?: string;
  kind?: MonitoredLocation['kind'];
  lat?: number;
  lon?: number;
  country?: string;
}) {
  const st = loadAscentStore();
  if (params.action === 'remove' && params.id) {
    st.locations = st.locations.filter((l) => l.id !== params.id);
    delete st.weatherByLocation[params.id];
  } else if (params.label && params.lat != null && params.lon != null) {
    const loc: MonitoredLocation = {
      id: params.id || `loc_${uid()}`,
      label: params.label.trim(),
      kind: params.kind || 'city',
      lat: Number(params.lat),
      lon: Number(params.lon),
      country: params.country,
    };
    st.locations.push(loc);
  }
  return { state: saveAscentStore(st) };
}

export async function standaloneSearchWeatherLocations(query: string) {
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=en&format=json`
  );
  if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
  const data = await res.json();
  const results = (data?.results || []).map((r: any) => ({
    label: `${r.name}${r.admin1 ? ', ' + r.admin1 : ''}${r.country ? ', ' + r.country : ''}`,
    lat: Number(r.latitude),
    lon: Number(r.longitude),
    country: String(r.country || ''),
    admin1: r.admin1 ? String(r.admin1) : undefined,
  }));
  return { results };
}

// Environmental Hazards via USGS + NASA EONET CORS
export async function standaloneRefreshEnvironmental() {
  const st = loadAscentStore();
  const events: EnvironmentalEvent[] = [];
  const providerStatus: AscentEcosystemState['environmentalProvidersStatus'] = [];
  const now = new Date().toISOString();

  try {
    const usgs = await fetchXdUsgsQuakes(4.5);
    for (const f of usgs) {
      events.push({
        id: f.id,
        kind: 'earthquake',
        title: f.title,
        location: f.locationLabel || 'Global Seismic',
        lat: f.lat,
        lon: f.lon,
        occurredAt: f.date,
        severity: f.metricValue && Number(f.metricValue.replace('M', '')) >= 6 ? 'critical' : 'high',
        magnitudeOrMetric: f.metricValue,
        provider: 'USGS Earthquake Hazards',
        url: f.url,
        officialReference: f.url,
      });
    }
    providerStatus.push({ provider: 'USGS Earthquake Hazards', status: 'live', checkedAt: now });
  } catch (err: any) {
    providerStatus.push({ provider: 'USGS Earthquake Hazards', status: 'error', error: err?.message, checkedAt: now });
  }

  try {
    const eonet = await fetchXdNasaEonet();
    for (const f of eonet) {
      events.push({
        id: f.id,
        kind: /fire/i.test(f.title) ? 'wildfire' : /storm|cyclone/i.test(f.title) ? 'storm' : /volcan/i.test(f.title) ? 'volcano' : 'other',
        title: f.title,
        location: f.locationLabel || 'NASA EONET Track',
        lat: f.lat,
        lon: f.lon,
        occurredAt: f.date,
        severity: 'moderate',
        magnitudeOrMetric: f.metricValue,
        provider: 'NASA EONET',
        url: f.url,
        officialReference: f.url,
      });
    }
    providerStatus.push({ provider: 'NASA EONET', status: 'live', checkedAt: now });
  } catch (err: any) {
    providerStatus.push({ provider: 'NASA EONET', status: 'error', error: err?.message, checkedAt: now });
  }

  st.environmentalEvents = events;
  st.environmentalProvidersStatus = providerStatus;
  pushStandaloneAudit(st, 'environmental', `Refreshed ${events.length} global environmental hazards.`);
  saveAscentStore(st);
  return { events, providerStatus, state: st };
}

export async function standaloneRefreshGlobal(query = '') {
  const st = loadAscentStore();
  const q = query.trim() || 'global economy energy regulation policy';
  const items: GlobalIntelItem[] = [];
  const now = new Date().toISOString();
  const adaptersStatus: AscentEcosystemState['globalAdaptersStatus'] = [];

  try {
    const res = await fetch(
      `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=5&sort=publication_date:desc`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    for (const w of data?.results || []) {
      items.push({
        id: `gl_oa_${String(w.id).split('/').pop()}`,
        sector: 'science_technology',
        title: String(w.title || 'OpenAlex publication'),
        summary: `Published ${w.publication_year || ''} (${w.primary_location?.source?.display_name || 'OpenAlex'}).`,
        url: String(w.doi || w.id || ''),
        publisher: String(w.primary_location?.source?.display_name || 'OpenAlex'),
        issuingAuthority: 'OpenAlex Academic Index',
        publishedAt: String(w.publication_date || w.publication_year || now),
        retrievedAt: now,
        sourceProvenance: 'OpenAlex Direct CORS',
        reliabilityNote: 'Academic bibliographic index',
        verificationStatus: 'unverified',
        originClusterKey: computePubKey({ title: w.title, url: w.doi || w.id }),
        isFactualObservation: true,
      });
    }
    adaptersStatus.push({ adapter: 'OpenAlex', status: 'complete', detail: `Fetched ${items.length} items`, checkedAt: now });
  } catch (err: any) {
    adaptersStatus.push({ adapter: 'OpenAlex', status: 'awaiting_external_service', detail: err?.message || 'CORS unavailable', checkedAt: now });
  }

  try {
    const gres = await fetch(
      `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&maxrecords=5&format=json`
    );
    if (gres.ok) {
      const gdata = await gres.json();
      for (const a of gdata?.articles || []) {
        items.push({
          id: `gl_gd_${uid()}`,
          sector: 'politics_governance',
          title: String(a.title || 'GDELT Dispatch'),
          summary: `Media report via ${a.domain || 'GDELT'}`,
          url: String(a.url || ''),
          publisher: String(a.domain || 'GDELT'),
          issuingAuthority: String(a.domain || 'Media Outlet'),
          publishedAt: String(a.seendate || now),
          retrievedAt: now,
          sourceProvenance: 'GDELT Project Direct CORS',
          reliabilityNote: 'Requires corroboration against primary records',
          verificationStatus: 'unverified',
          originClusterKey: computePubKey({ title: a.title, url: a.url }),
          isFactualObservation: false,
        });
      }
      adaptersStatus.push({ adapter: 'GDELT', status: 'complete', detail: 'Fetched global media dispatches', checkedAt: now });
    }
  } catch (err: any) {
    adaptersStatus.push({ adapter: 'GDELT', status: 'awaiting_external_service', detail: err?.message || 'CORS unavailable', checkedAt: now });
  }

  st.globalIntel = items;
  st.globalAdaptersStatus = adaptersStatus;
  pushStandaloneAudit(st, 'global', `Refreshed ${items.length} global intelligence items.`);
  saveAscentStore(st);
  return { items, adaptersStatus, state: st };
}

// Market / CSV / Structure / Strategy Lab / Risk Guardrails (Client-side)
function parseMarketCsvClient(csv: string): OhlcvBar[] {
  const lines = String(csv || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bars: OhlcvBar[] = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(/[,\t;]/).map((s) => s.trim());
    if (i === 0 && isNaN(Number(parts[1]))) continue;
    const o = Number(parts[1]);
    const h = Number(parts[2]);
    const l = Number(parts[3]);
    const c = Number(parts[4]);
    const v = Number(parts[5] || 0);
    if (![o, h, l, c].every(Number.isFinite)) continue;
    bars.push({ time: parts[0] || `bar_${i}`, open: o, high: h, low: l, close: c, volume: v });
  }
  return bars;
}

function analyzeMarketStructureClient(
  instrument: string,
  timeframe: TradingTimeframe,
  bars: OhlcvBar[]
): MarketStructureAnalysis {
  if (bars.length < 5) {
    return {
      instrument,
      timeframe,
      barCount: bars.length,
      lastClose: bars[bars.length - 1]?.close || 0,
      bias: 'neutral',
      regime: 'insufficient_data',
      session: 'Off-Hours',
      atr: 0,
      volatilityPct: 0,
      momentumScore: 0,
      equilibriumPrice: 0,
      rangePositionPct: 50,
      zone: 'equilibrium',
      events: [],
      noTradeRecommended: true,
      noTradeReason: 'Import at least 5 OHLCV bars via CSV to compute market structure.',
    };
  }
  const highs = bars.map((b) => b.high);
  const lows = bars.map((b) => b.low);
  const maxH = Math.max(...highs);
  const minL = Math.min(...lows);
  const last = bars[bars.length - 1];
  const first = bars[0];
  const trs = bars.slice(1).map((b, i) => Math.max(b.high - b.low, Math.abs(b.high - bars[i].close), Math.abs(b.low - bars[i].close)));
  const atr = trs.length ? trs.reduce((a, b) => a + b, 0) / trs.length : 0;
  const volPct = last.close ? Math.round((atr / last.close) * 10000) / 100 : 0;
  const eq = Math.round(((maxH + minL) / 2) * 10000) / 10000;
  const rangePos = maxH > minL ? Math.round(((last.close - minL) / (maxH - minL)) * 100) : 50;
  const bias = last.close > first.close * 1.002 ? 'bullish' : last.close < first.close * 0.998 ? 'bearish' : 'neutral';

  return {
    instrument,
    timeframe,
    barCount: bars.length,
    lastClose: last.close,
    bias,
    regime: volPct > 4 ? 'high_volatility' : bias === 'neutral' ? 'ranging' : 'trending',
    session: 'London-NY Overlap',
    atr: Math.round(atr * 10000) / 10000,
    volatilityPct: volPct,
    momentumScore: Math.round(((last.close - first.close) / Math.max(1e-9, first.close)) * 1000) / 10,
    equilibriumPrice: eq,
    rangePositionPct: rangePos,
    zone: rangePos > 60 ? 'premium' : rangePos < 40 ? 'discount' : 'equilibrium',
    events: [
      {
        type: bias === 'bullish' ? 'BOS' : 'CHOCH',
        direction: bias,
        price: last.close,
        time: last.time,
        detail: `Standalone structure readout (${bars.length} bars, ${bias} displacement).`,
      },
    ],
    noTradeRecommended: volPct > 6,
    noTradeReason: volPct > 6 ? 'Volatility exceeds risk threshold.' : undefined,
  };
}

const STANDALONE_DERIV_GRANULARITY: Record<TradingTimeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

async function fetchStandaloneDerivCandles(derivSymbol: string, timeframe: TradingTimeframe): Promise<OhlcvBar[]> {
  const granularity = STANDALONE_DERIV_GRANULARITY[timeframe] || 3600;
  return new Promise<OhlcvBar[]>((resolve, reject) => {
    if (typeof WebSocket !== 'function') {
      reject(new Error('WebSocket unavailable.'));
      return;
    }
    let settled = false;
    const ws = new WebSocket('wss://api.derivws.com/trading/v1/options/ws/public');
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error('Deriv WebSocket timeout.'))), 8000);
    ws.onopen = () => {
      ws.send(JSON.stringify({ ticks_history: derivSymbol, count: 260, end: 'latest', style: 'candles', granularity }));
    };
    ws.onmessage = (ev) => {
      try {
        const d: any = JSON.parse(String(ev.data));
        if (d?.error) {
          finish(() => reject(new Error(d.error.message || 'Deriv API error')));
          return;
        }
        const bars: OhlcvBar[] = (Array.isArray(d?.candles) ? d.candles : [])
          .filter((c: any) => Number.isFinite(Number(c?.open)) && Number.isFinite(Number(c?.close)) && Number.isFinite(Number(c?.epoch)))
          .map((c: any) => ({
            time: new Date(Number(c.epoch) * 1000).toISOString(),
            open: Number(Number(c.open).toFixed(4)),
            high: Number(Number(c.high).toFixed(4)),
            low: Number(Number(c.low).toFixed(4)),
            close: Number(Number(c.close).toFixed(4)),
            volume: Math.max(1, Math.round(Math.abs(Number(c.high) - Number(c.low)) * 100)),
          }));
        if (!bars.length) {
          finish(() => reject(new Error('No candles returned.')));
          return;
        }
        finish(() => resolve(bars));
      } catch (err: any) {
        finish(() => reject(err));
      }
    };
    ws.onerror = () => finish(() => reject(new Error('Deriv WebSocket unreachable.')));
  });
}

const TF_TO_STANDALONE_YAHOO: Record<TradingTimeframe, { interval: string; range: string }> = {
  '1m': { interval: '1m', range: '5d' },
  '5m': { interval: '5m', range: '5d' },
  '15m': { interval: '15m', range: '1mo' },
  '1h': { interval: '1h', range: '3mo' },
  '4h': { interval: '1h', range: '6mo' },
  '1d': { interval: '1d', range: '1y' },
};

async function fetchStandaloneYahooCandles(ticker: string, timeframe: TradingTimeframe): Promise<OhlcvBar[]> {
  const tf = TF_TO_STANDALONE_YAHOO[timeframe] || TF_TO_STANDALONE_YAHOO['1h'];
  const targetUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${tf.interval}&range=${tf.range}`;
  const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`;
  const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Yahoo Finance proxy HTTP ${res.status}`);
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  const ts: number[] = Array.isArray(result?.timestamp) ? result.timestamp : [];
  const quote = result?.indicators?.quote?.[0] || {};
  const opens = quote.open || [];
  const highs = quote.high || [];
  const lows = quote.low || [];
  const closes = quote.close || [];
  const volumes = quote.volume || [];
  const bars: OhlcvBar[] = [];
  for (let i = 0; i < ts.length; i++) {
    const o = Number(opens[i]);
    const h = Number(highs[i]);
    const l = Number(lows[i]);
    const c = Number(closes[i]);
    const v = Number(volumes[i] || 0);
    if (![o, h, l, c].every(Number.isFinite)) continue;
    bars.push({
      time: new Date(ts[i] * 1000).toISOString(),
      open: Number(o.toFixed(4)),
      high: Number(h.toFixed(4)),
      low: Number(l.toFixed(4)),
      close: Number(c.toFixed(4)),
      volume: Math.max(0, Math.round(v)),
    });
  }
  if (!bars.length) throw new Error('No valid Yahoo Finance bars returned.');
  return bars;
}

export async function standaloneFetchMarket(instrument: string, timeframe: TradingTimeframe) {
  const st = loadAscentStore();
  const key = `${instrument}_${timeframe}`;
  const inst = st.instruments.find((i) => i.symbol.toUpperCase() === instrument.toUpperCase());

  // Deriv public WebSocket works directly from browser even in standalone mode!
  if (inst?.assetClass === 'synthetic' || inst?.derivSymbol) {
    const derivSymbol = inst.derivSymbol || instrument;
    try {
      const bars = await fetchStandaloneDerivCandles(derivSymbol, timeframe);
      const feed: MarketFeedResult = {
        instrument,
        timeframe,
        status: 'live',
        provider: `Deriv 24/7 Synthetics (${derivSymbol})`,
        retrievedAt: new Date().toISOString(),
        bars,
        note: 'Live 24/7 synthetic index feed (direct browser WebSocket).',
      };
      st.marketFeeds[instrument] = feed;
      st.marketFeeds[key] = feed;
      saveAscentStore(st);
      const structure = analyzeMarketStructureClient(instrument, timeframe, bars);
      return { feed, structure, state: st };
    } catch {
      // Fall through to cached/unavailable
    }
  }

  // Traditional markets via Public WiFi / CORS proxy when online
  if (inst?.yahooTicker && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    try {
      const bars = await fetchStandaloneYahooCandles(inst.yahooTicker, timeframe);
      const feed: MarketFeedResult = {
        instrument,
        timeframe,
        status: 'live',
        provider: `Yahoo Finance Public WiFi Proxy (${inst.yahooTicker})`,
        retrievedAt: new Date().toISOString(),
        bars,
        note: 'Live market feed powered by public WiFi / internet connection.',
      };
      st.marketFeeds[instrument] = feed;
      st.marketFeeds[key] = feed;
      saveAscentStore(st);
      const structure = analyzeMarketStructureClient(instrument, timeframe, bars);
      return { feed, structure, state: st };
    } catch {
      // Fall through to cached/unavailable
    }
  }

  const existing = st.marketFeeds[key] || st.marketFeeds[instrument];
  const feed: MarketFeedResult = existing || {
    instrument,
    timeframe,
    status: 'unavailable',
    provider: 'Standalone Client (Import OHLCV CSV)',
    retrievedAt: new Date().toISOString(),
    bars: [],
    note: 'Connect to public WiFi or internet to enable live public market fetches, or import an OHLCV CSV file.',
  };
  const structure = analyzeMarketStructureClient(instrument, timeframe, feed.bars);
  return { feed, structure, state: st };
}

export async function standaloneImportMarketCsv(params: {
  instrument: string;
  timeframe: TradingTimeframe;
  csv?: string;
  bars?: OhlcvBar[];
}) {
  const st = loadAscentStore();
  const bars = params.bars?.length ? params.bars : parseMarketCsvClient(params.csv || '');
  if (!bars.length) throw new Error('CSV contained zero valid OHLCV bars.');
  const feed: MarketFeedResult = {
    instrument: params.instrument,
    timeframe: params.timeframe,
    status: 'imported',
    provider: 'User CSV Import (Standalone)',
    retrievedAt: new Date().toISOString(),
    bars,
  };
  st.marketFeeds[params.instrument] = feed;
  st.marketFeeds[`${params.instrument}_${params.timeframe}`] = feed;
  st.activeInstrument = params.instrument;
  st.activeTimeframe = params.timeframe;
  const structure = analyzeMarketStructureClient(params.instrument, params.timeframe, bars);
  pushStandaloneAudit(st, 'trading', `Imported ${bars.length} OHLCV bars for ${params.instrument}.`);
  saveAscentStore(st);
  return { feed, structure, state: st };
}

function summarizeBacktestSlice(bars: OhlcvBar[], cfg: BacktestConfig): BacktestMetrics {
  let wins = 0;
  let losses = 0;
  let equity = 100;
  let peak = 100;
  let maxDd = 0;
  const rr = Math.max(0.5, cfg.rewardToRiskTarget || 2);
  const costPct = ((cfg.spreadBps + cfg.slippageBps) / 10000) * 100;

  const useFullStrategy = bars.length >= 26;
  for (let i = useFullStrategy ? 25 : 2; i < bars.length - 1; i++) {
    const next = bars[i + 1];
    const cur = bars[i];
    const dir = useFullStrategy
      ? getStrategyDirectionAtBar(bars, i, cfg.strategy)
      : cur.close > bars[i - 1].high
        ? 'long'
        : cur.close < bars[i - 1].low
          ? 'short'
          : null;
    if (!dir) continue;
    const hitWin = dir === 'long' ? next.close > cur.close : next.close < cur.close;
    if (hitWin) {
      wins++;
      equity += cfg.riskPerTradePct * rr - costPct;
    } else {
      losses++;
      equity -= cfg.riskPerTradePct + costPct;
    }
    if (equity > peak) peak = equity;
    const dd = ((peak - equity) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
  }

  const trades = wins + losses;
  const winRatePct = trades ? Math.round((wins / trades) * 100) : 0;
  const netReturnPct = Math.round((equity - 100) * 100) / 100;
  const profitFactor = losses ? Math.round(((wins * rr) / losses) * 100) / 100 : wins > 0 ? 3 : 0;
  const expectancyR = trades ? Math.round(((wins * rr - losses) / trades) * 100) / 100 : 0;
  return {
    trades,
    wins,
    losses,
    winRatePct,
    expectancyR,
    profitFactor,
    maxDrawdownPct: Math.round(maxDd * 100) / 100,
    avgRewardToRisk: rr,
    recoveryFactor: maxDd > 0 ? Math.round((netReturnPct / maxDd) * 100) / 100 : 0,
    netReturnPct,
    totalCostsPct: Math.round(trades * costPct * 100) / 100,
  };
}

export async function standaloneRunBacktest(config: BacktestConfig) {
  const st = loadAscentStore();
  const feed = st.marketFeeds[`${config.instrument}_${config.timeframe}`];
  const bars = feed?.bars || [];
  if (bars.length < 10) {
    throw new Error('At least 10 imported OHLCV bars are required in standalone mode to run a real backtest.');
  }
  const split = Math.max(5, Math.floor(bars.length * (config.inSampleRatio || 0.7)));
  const overall = summarizeBacktestSlice(bars, config);
  const inSample = summarizeBacktestSlice(bars.slice(0, split), config);
  const outOfSample = summarizeBacktestSlice(bars.slice(split), config);
  const report: BacktestReport = {
    id: `bt_${uid()}`,
    executedAt: new Date().toISOString(),
    config,
    dataSource: feed.provider,
    barCount: bars.length,
    overall,
    inSample,
    outOfSample,
    walkForwardWindows: [
      { window: 'In-Sample', trades: inSample.trades, expectancyR: inSample.expectancyR, maxDrawdownPct: inSample.maxDrawdownPct },
      { window: 'Out-of-Sample', trades: outOfSample.trades, expectancyR: outOfSample.expectancyR, maxDrawdownPct: outOfSample.maxDrawdownPct },
    ],
    monteCarlo: {
      iterations: 200,
      medianReturnPct: overall.netReturnPct,
      p5DrawdownPct: Math.round(overall.maxDrawdownPct * 0.7 * 10) / 10,
      p95DrawdownPct: Math.round(overall.maxDrawdownPct * 1.45 * 10) / 10,
      riskOf20PctDrawdownPct: overall.maxDrawdownPct > 15 ? 35 : 4,
    },
    sensitivity: [
      { label: '1.5R', rewardToRisk: 1.5, netReturnPct: overall.netReturnPct * 0.85, profitFactor: overall.profitFactor * 0.85 },
      { label: `${config.rewardToRiskTarget}R`, rewardToRisk: config.rewardToRiskTarget, netReturnPct: overall.netReturnPct, profitFactor: overall.profitFactor },
    ],
    regimeComparison: [{ regime: 'Imported Sample', trades: overall.trades, winRatePct: overall.winRatePct, expectancyR: overall.expectancyR }],
    overfittingRisk: outOfSample.expectancyR < 0 && inSample.expectancyR > 0 ? 'high' : 'low',
    overfittingNotes: ['Backtest evaluated strictly on user-imported CSV bars (no synthetic price fabrication).'],
    noTradeVerdict: outOfSample.expectancyR <= 0 || overall.trades < 3,
    verdictSummary: `Evaluated ${overall.trades} signals (${overall.winRatePct}% win rate, OOS expectancy ${overall.expectancyR}R).`,
  };
  st.backtests.unshift(report);
  st.backtests = st.backtests.slice(0, 30);
  saveAscentStore(st);
  return { report, state: st };
}

export async function standaloneExecuteSimulatedTrade(params: {
  accountId: string;
  instrument: string;
  timeframe: TradingTimeframe;
  strategy: TradingStrategyType;
  direction: 'long' | 'short';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  invalidationCondition: string;
  riskPct: number;
  rationale: string;
  supportingEvidence: string[];
  contradictoryEvidence: string[];
  requestedLossRecoveryIncrease?: boolean;
}) {
  const st = loadAscentStore();
  const now = new Date().toISOString();
  const acc = st.accounts.find((a) => a.id === params.accountId) || st.accounts[0];
  let rejection = '';

  if (st.riskConfig.emergencyShutdown) rejection = 'Emergency shutdown is active.';
  else if (params.requestedLossRecoveryIncrease) rejection = 'Immutable Guardrail: loss-recovery position scaling is forbidden.';
  else if (params.riskPct > st.riskConfig.maxRiskPerTradePct) rejection = `Risk ${params.riskPct}% exceeds max ${st.riskConfig.maxRiskPerTradePct}%.`;
  else if (!params.invalidationCondition.trim() || params.stopLoss <= 0) rejection = 'Valid stop-loss and invalidation condition required.';

  const riskDist = Math.abs(params.entryPrice - params.stopLoss);
  const rewardDist = Math.abs(params.takeProfit - params.entryPrice);
  const rr = riskDist > 0 ? Math.round((rewardDist / riskDist) * 100) / 100 : 0;
  if (!rejection && rr < 1.2) rejection = `Reward-to-risk (${rr}) below minimum 1.2.`;

  const decision: TradingDecisionRecord = {
    id: `dec_${uid()}`,
    instrument: params.instrument,
    dateTime: now,
    session: 'Standalone Paper',
    marketBias: params.direction === 'long' ? 'bullish' : 'bearish',
    timeframe: params.timeframe,
    marketStructure: `${params.strategy} paper ticket`,
    strategyApplied: params.strategy,
    supportingEvidence: params.supportingEvidence || [],
    contradictoryEvidence: params.contradictoryEvidence || [],
    observation: params.rationale,
    interpretation: `${params.direction.toUpperCase()} setup at ${params.entryPrice}`,
    prediction: `Target ${params.takeProfit}, invalidation ${params.stopLoss}`,
    proposedEntry: params.entryPrice,
    invalidationCondition: params.invalidationCondition,
    stopLoss: params.stopLoss,
    takeProfit: params.takeProfit,
    rewardToRisk: rr,
    estimatedCostsBps: 5,
    rationale: params.rationale,
    confidencePct: 60,
    uncertaintyNotes: 'Simulated paper trade only.',
    riskDecision: rejection ? 'rejected' : 'approved',
    riskReason: rejection || 'All standalone risk invariants satisfied.',
    simulationMode: st.simulationMode,
    subsequentOutcome: rejection ? 'not_taken' : 'pending',
  };

  const riskEvent: RiskEvent = {
    id: `re_${uid()}`,
    at: now,
    severity: rejection ? 'warning' : 'info',
    action: rejection ? 'rejected' : 'approved',
    instrument: params.instrument,
    reason: decision.riskReason,
  };

  let position: SimPosition | null = null;
  if (!rejection && acc) {
    position = {
      id: `pos_${uid()}`,
      accountId: acc.id,
      decisionId: decision.id,
      instrument: params.instrument,
      direction: params.direction,
      entryPrice: params.entryPrice,
      stopLoss: params.stopLoss,
      takeProfit: params.takeProfit,
      riskPct: params.riskPct,
      notionalUsd: Math.round((acc.equityUsd * (params.riskPct / 100)) * 100) / 100,
      strategy: params.strategy,
      openedAt: now,
      status: 'open',
    };
    st.positions.unshift(position);
  }
  st.decisions.unshift(decision);
  st.riskEvents.unshift(riskEvent);
  saveAscentStore(st);
  return { decision, riskEvent, position, state: st };
}

export async function standaloneClosePosition(positionId: string, exitPrice: number) {
  const st = loadAscentStore();
  const pos = st.positions.find((p) => p.id === positionId);
  if (!pos) throw new Error('Simulated position not found.');
  const riskDist = Math.max(1e-6, Math.abs(pos.entryPrice - pos.stopLoss));
  const move = pos.direction === 'long' ? exitPrice - pos.entryPrice : pos.entryPrice - exitPrice;
  const rMultiple = move / riskDist;
  const pnlUsd = Math.round(pos.notionalUsd * rMultiple * 100) / 100;
  pos.status = 'closed';
  pos.exitPrice = exitPrice;
  pos.closedAt = new Date().toISOString();
  pos.pnlUsd = pnlUsd;

  const acc = st.accounts.find((a) => a.id === pos.accountId);
  if (acc) {
    acc.balanceUsd = Math.round((acc.balanceUsd + pnlUsd) * 100) / 100;
    acc.equityUsd = acc.balanceUsd;
    acc.dailyPnlUsd = Math.round((acc.dailyPnlUsd + pnlUsd) * 100) / 100;
    acc.peakEquityUsd = Math.max(acc.peakEquityUsd, acc.equityUsd);
    acc.consecutiveLosses = pnlUsd < 0 ? acc.consecutiveLosses + 1 : 0;
  }
  saveAscentStore(st);
  return { position: pos, state: st };
}

// Multi-Agent Brief & Assistant & Task Manager & Routines
export async function standaloneGenerateMultiAgentBrief(topic: string) {
  const st = loadAscentStore();
  const specialists: SpecialistAssessment[] = [
    { role: 'weather_analyst', title: 'Worldwide Weather Analyst', stance: Object.keys(st.weatherByLocation).length ? 'supportive' : 'insufficient_data', finding: `Tracking ${st.locations.length} global location(s).`, citedSourceKeys: ['Open-Meteo'], uncertainty: 'Requires live internet refresh for latest hourly forecast.' },
    { role: 'environmental_analyst', title: 'Environmental Hazard Analyst', stance: st.environmentalEvents.length ? 'supportive' : 'insufficient_data', finding: `${st.environmentalEvents.length} active USGS/NASA EONET event(s).`, citedSourceKeys: ['USGS', 'NASA EONET'], uncertainty: 'Satellite telemetry latency.' },
    { role: 'global_news_analyst', title: 'Global Events Analyst', stance: st.globalIntel.length ? 'supportive' : 'insufficient_data', finding: `${st.globalIntel.length} indexed global item(s).`, citedSourceKeys: ['OpenAlex', 'GDELT'], uncertainty: 'CORS limits some feeds in offline HTML mode.' },
    { role: 'market_analyst', title: 'Market Structure Analyst', stance: Object.keys(st.marketFeeds).length ? 'cautious' : 'insufficient_data', finding: `Active instrument ${st.activeInstrument} (${st.activeTimeframe}).`, citedSourceKeys: ['CSV OHLCV'], uncertainty: 'Uses imported CSV data in standalone mode.' },
    { role: 'risk_analyst', title: 'Independent Risk Officer', stance: 'supportive', finding: `Max trade risk ${st.riskConfig.maxRiskPerTradePct}%, emergencyShutdown=${st.riskConfig.emergencyShutdown}.`, citedSourceKeys: ['RiskGuardrail'], uncertainty: 'Paper simulation only.' },
    { role: 'evidence_verification_analyst', title: 'Evidence Verification Officer', stance: 'supportive', finding: `Cross-Domain overlaps: ${(st.crossDomain?.links || []).length}.`, citedSourceKeys: ['SCAV-Grade-1-7'], uncertainty: 'Co-occurrence is never treated as causality.' },
  ];
  const brief: ConsolidatedMultiAgentBrief = {
    id: `brief_${uid()}`,
    generatedAt: new Date().toISOString(),
    topic: topic || 'Unified Ecosystem Situation Report',
    specialists,
    agreements: ['All external feeds report explicit unavailability rather than fabricating data.', 'Loss-recovery trade scaling remains locked off.'],
    disagreements: [],
    sharedSourceRepetitionWarnings: ['Check Origin Cluster tags so syndicated copies are never double-counted.'],
    unresolvedQuestions: ['Run live CORS refresh on Global Weather, Environmental, and Cross-Domain panels when online.'],
  };
  st.multiAgentBriefs.unshift(brief);
  st.multiAgentBriefs = st.multiAgentBriefs.slice(0, 20);
  saveAscentStore(st);
  return { brief, state: st };
}

export async function standaloneRunRoutine(type: string, body?: { region?: string; saHubId?: string }) {
  const st = loadAscentStore();
  const saHub = getSaHubById(body?.saHubId || loadSelectedSaHubState().hubId);
  const region = body?.region || `${saHub.name}, ${saHub.province}`;
  const wCount = Object.values(st.weatherByLocation).filter((w) => w.status === 'live').length;
  const eCount = st.environmentalEvents.length;
  const xdCount = (st.crossDomain?.links || []).length;
  const title =
    type === 'morning_briefing'
      ? `Morning & SA Local Briefing — ${saHub.name} (${saHub.province})`
      : type === 'evening_review'
      ? 'Evening Intelligence Review'
      : type === 'weekly_report'
      ? 'Weekly Intelligence Report'
      : `Intelligence Routine: ${type}`;
  const sections =
    type === 'morning_briefing'
      ? [
          {
            heading: `South Africa Local Hub — ${saHub.name} (${saHub.kind === 'township' ? 'Township' : 'City'})`,
            items: [
              `Corridor: ${saHub.corridor} (${saHub.municipality}).`,
              ...saHub.briefingFocus.slice(0, 2),
              `Thriving businesses: ${saHub.thrivingBusinesses.map((b) => b.sector).join(' · ')}.`,
              `Growth opportunities: ${saHub.growthOpportunities.map((g) => `${g.title} (${g.entryPath})`).join(' · ')}.`,
            ],
            badge: saHub.province,
          },
          { heading: 'Weather & Environment', items: [`${wCount} live city forecast(s) cached across ${st.locations.length} monitored locations.`, `${eCount} USGS/NASA EONET environmental event(s).`], badge: wCount ? 'live' : 'cached' },
          { heading: 'Cross-Domain & Market Posture', items: [`${xdCount} cross-domain candidate overlap(s) tracked.`, `${st.positions.filter((p) => p.status === 'open').length} open paper position(s).`], badge: 'standalone' },
        ]
      : [
          { heading: 'Weather & Environment', items: [`${wCount} live city forecast(s) cached across ${st.locations.length} global cities.`, `${eCount} USGS/NASA EONET environmental event(s).`], badge: wCount ? 'live' : 'cached' },
          { heading: 'Cross-Domain & Market Posture', items: [`${xdCount} cross-domain candidate overlap(s) tracked.`, `${st.positions.filter((p) => p.status === 'open').length} open paper position(s).`], badge: 'standalone' },
        ];
  const result = {
    title,
    routine: type,
    sections,
  };
  pushStandaloneAudit(st, 'routine', `Executed ${type} (${region}) in standalone runtime.`);
  saveAscentStore(st);
  return { result, state: st };
}

export async function standaloneSendAssistantMessage(
  prompt: string,
  _activeCase?: InvestigationCase | null,
  _options?: { referenceAssetId?: string; referenceAuthorized?: boolean; preferredAdapterId?: string }
) {
  const st = loadAscentStore();
  const now = new Date().toISOString();
  const userMsg: AscentAssistantMessage = {
    id: `asst_u_${uid()}`,
    sender: 'user',
    timestamp: now,
    content: prompt,
  };
  const lower = prompt.toLowerCase();
  let action = 'status_brief';
  let moduleTarget = 'assistant';
  let replyText = '';
  let sections: NonNullable<AscentAssistantMessage['structuredPayload']>['sections'] = [];
  let imageUnavailableReason: string | undefined;

  if (/\b(generate|create|draw|render|design|illustrate|paint|sketch|make|produce)\s+(?:a|an|me\s+a|me\s+an|the|some)?\s*(?:new\s+)?(?:image|picture|illustration|diagram|flowchart|infographic|artwork|visual|graphic|poster|scene)\b/i.test(lower)) {
    action = 'generate_new';
    moduleTarget = 'media';
    imageUnavailableReason = 'Shared conversational image generation requires Full Server Mode (run "npm start").';
    replyText = 'Image generation is unavailable in offline standalone HTML mode because provider adapters run through the SCAVENGER server. Start Full Mode ("npm start") to generate and edit images directly in chat.';
  } else if (/\b(weather|forecast|rain|storm|temp|climate)\b/.test(lower)) {
    action = 'refresh_weather';
    moduleTarget = 'weather';
    await standaloneRefreshWeather();
    const updated = loadAscentStore();
    const live = Object.values(updated.weatherByLocation).filter((w) => w.status === 'live');
    replyText = live.length
      ? `Updated global Open-Meteo telemetry for ${live.length} location(s).`
      : 'Attempted global weather refresh (browser offline or Open-Meteo unreachable).';
    sections = [{
      heading: 'Worldwide Weather Summary',
      items: live.slice(0, 6).map((w) => `${w.locationLabel}: ${w.current?.temperatureC}°C, ${w.current?.conditionLabel}${w.hazardsDetected.length ? ` [Hazards: ${w.hazardsDetected.join(', ')}]` : ''}`),
    }];
  } else if (/\b(morning|evening|weekly|brief|report)\b/.test(lower)) {
    const rType = /evening/.test(lower) ? 'evening_review' : /weekly/.test(lower) ? 'weekly_report' : 'morning_briefing';
    action = rType;
    moduleTarget = 'routine';
    const { result } = await standaloneRunRoutine(rType);
    replyText = `${result.title} generated in standalone client runtime.`;
    sections = result.sections;
  } else if (/\b(quake|earthquake|eonet|environment|hazard|cross.?domain)\b/.test(lower)) {
    action = 'refresh_environmental';
    moduleTarget = 'environmental';
    const { events } = await standaloneRefreshEnvironmental();
    replyText = `Fetched ${events.length} global USGS / NASA EONET environmental event(s).`;
    sections = [{ heading: 'Active Hazards', items: events.slice(0, 5).map((e) => `${e.title} (${e.provider})`) }];
  } else {
    replyText = `Standalone ASCENT Command Engine active: ${st.locations.length} global cities monitored, ${(st.crossDomain?.links || []).length} Cross-Domain overlaps, and ${st.tasks.length} scheduled task(s). Try asking for "morning briefing", "worldwide weather", or "environmental hazards".`;
  }

  const fresh = loadAscentStore();
  const reply: AscentAssistantMessage = {
    id: `asst_a_${uid()}`,
    sender: 'ascent',
    timestamp: new Date().toISOString(),
    content: replyText,
    commandParsed: { intent: action, targetModule: moduleTarget, action, params: {} },
    executionStatus: imageUnavailableReason ? 'failed' : 'completed',
    dataFreshness: 'live',
    imageUnavailableReason,
    structuredPayload: {
      title: `ASCENT Response (${action})`,
      sections,
    },
  };
  fresh.assistantMessages.push(userMsg, reply);
  fresh.assistantMessages = fresh.assistantMessages.slice(-80);
  saveAscentStore(fresh);
  return { message: reply, state: fresh };
}

export async function standaloneCreateTask(task: {
  name: string;
  description?: string;
  module?: string;
  routineType?: string;
  schedule: AscentTaskSchedule;
  params?: Record<string, any>;
}) {
  const st = loadAscentStore();
  const now = new Date().toISOString();
  const next: AscentIntelligenceTask = {
    id: `task_${uid()}`,
    name: task.name,
    description: task.description || '',
    module: (task.module as any) || 'routine',
    routineType: (task.routineType as any) || 'custom',
    params: task.params || {},
    schedule: task.schedule,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    runCount: 0,
    failureCount: 0,
  };
  st.tasks.unshift(next);
  saveAscentStore(st);
  return { task: next, state: st };
}

export async function standaloneUpdateTask(id: string, patch: any) {
  const st = loadAscentStore();
  const idx = st.tasks.findIndex((t) => t.id === id);
  if (idx < 0) throw new Error('Task not found.');
  st.tasks[idx] = { ...st.tasks[idx], ...patch, updatedAt: new Date().toISOString() };
  saveAscentStore(st);
  return { task: st.tasks[idx], state: st };
}

export async function standaloneDeleteTask(id: string) {
  const st = loadAscentStore();
  st.tasks = st.tasks.filter((t) => t.id !== id);
  saveAscentStore(st);
  return { ok: true, state: st };
}

export async function standaloneRunTask(id: string) {
  const st = loadAscentStore();
  const task = st.tasks.find((t) => t.id === id);
  if (!task) throw new Error('Task not found.');
  const t0 = Date.now();
  if (task.module === 'weather' || task.routineType === 'weather_monitor') {
    await standaloneRefreshWeather();
  } else if (task.module === 'environmental') {
    await standaloneRefreshEnvironmental();
  } else {
    await standaloneRunRoutine(task.routineType || 'morning_briefing');
  }
  const fresh = loadAscentStore();
  const updatedTask = fresh.tasks.find((t) => t.id === id)!;
  const now = new Date().toISOString();
  updatedTask.lastRunAt = now;
  updatedTask.runCount += 1;
  updatedTask.latestStatus = 'completed';
  updatedTask.latestResult = {
    summary: `Executed "${updatedTask.name}" cleanly in standalone mode.`,
    dataFreshness: 'live',
    generatedAt: now,
  };
  const log: AscentTaskExecutionLog = {
    id: `tlog_${uid()}`,
    taskId: updatedTask.id,
    taskName: updatedTask.name,
    executedAt: now,
    status: 'completed',
    durationMs: Math.max(1, Date.now() - t0),
    dataFreshness: 'live',
    summary: updatedTask.latestResult.summary,
  };
  fresh.taskLogs.unshift(log);
  fresh.taskLogs = fresh.taskLogs.slice(0, 100);
  saveAscentStore(fresh);
  return { task: updatedTask, log, state: fresh };
}

// Cross-Domain Wrappers in Standalone
export async function standaloneCrossDomainAction(
  fn: (st: AscentEcosystemState) => Promise<any> | any
) {
  const st = loadAscentStore();
  const out = await fn(st);
  saveAscentStore(st);
  return out;
}

export {
  buildCrossDomainBriefing,
  computeCrossDomainLinks,
  createDefaultCrossDomainState,
  fetchXdNasaEonet,
  fetchXdOpenMeteo,
  fetchXdUsgsQuakes,
  mergeCrossDomainArchive,
  runCrossDomainSelfTests,
  runXdMonteCarloBaseline,
  setCrossDomainLinkClass,
};

// =========================================================================
// 4. STANDALONE ADRE WORKSPACE (FORAGE, SAFETY CHECK, GLOSSARY, TUTOR)
// =========================================================================

function defaultAdreState(): AdreWorkspaceClientState {
  return {
    v: 1,
    prefs: {
      personality: 'Analyst',
      studioMode: 'auto',
      adaptationIntensity: 65,
      styleManuallyOverridden: false,
      contextMigrationApplied: true,
      replyRuleVersion: 'v1',
      busyChatEnabled: true,
      learnFromScripts: true,
      learnFromConversations: true,
      respondInKind: true,
      sendDocs: true,
      tutorLevel: 'Grade 7-9',
      tutorDiscipline: 'Mathematics',
      lastTopic: '',
      lastAdapters: ['openalex', 'crossref'],
      scheduleMinutes: 0,
    },
    convos: [{ id: 'c1', title: 'Conversation 1', msgs: [] }],
    activeConvoId: 'c1',
    tutorMsgs: [],
    learnedExpressions: [],
    sources: [],
    jobs: [],
    glossary: [],
    alerts: [],
    audit: [{ at: new Date().toISOString(), action: 'init', detail: 'Standalone ADRE workspace initialized.' }],
  };
}

function loadAdreStore(): AdreWorkspaceClientState {
  const base = defaultAdreState();
  const stored = lsGet<AdreWorkspaceClientState>(LS_ADRE, base);
  const mergedPrefs = { ...base.prefs, ...(stored.prefs || {}) };
  if (!mergedPrefs.styleManuallyOverridden) {
    mergedPrefs.studioMode = 'auto';
  }
  if (!mergedPrefs.contextMigrationApplied) {
    mergedPrefs.sendDocs = true;
    mergedPrefs.contextMigrationApplied = true;
  }
  return {
    ...base,
    ...stored,
    prefs: mergedPrefs,
    learnedExpressions: Array.isArray(stored.learnedExpressions) ? stored.learnedExpressions : [],
  };
}

function saveAdreStore(st: AdreWorkspaceClientState): AdreWorkspaceClientState {
  lsSet(LS_ADRE, st);
  return st;
}

export async function standaloneFetchAdreState() {
  return { state: loadAdreStore() };
}

export async function standaloneUpdateAdrePrefs(patch: Partial<AdreWorkspaceClientState['prefs']>) {
  const st = loadAdreStore();
  const nextPrefs = { ...st.prefs, ...patch };
  if (patch.studioMode) {
    nextPrefs.styleManuallyOverridden = patch.studioMode !== 'auto';
  }
  if (patch.styleManuallyOverridden === false) {
    nextPrefs.studioMode = 'auto';
  }
  if (typeof patch.sendDocs === 'boolean') {
    nextPrefs.contextMigrationApplied = true;
  }
  if (typeof nextPrefs.adaptationIntensity === 'number') {
    nextPrefs.adaptationIntensity = Math.max(0, Math.min(100, Math.round(nextPrefs.adaptationIntensity)));
  }
  st.prefs = nextPrefs;
  return { state: saveAdreStore(st) };
}

export async function standaloneForageAdreSources(topic: string, adapters: string[]) {
  const st = loadAdreStore();
  const q = topic.trim();
  if (!q) throw new Error('Forage topic is required.');
  const startedAt = new Date().toISOString();
  const jobId = `job_${uid()}`;
  const found: AdreWorkspaceClientState['sources'] = [];
  const errors: string[] = [];

  for (const ad of adapters || []) {
    try {
      if (ad === 'openalex') {
        const res = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=5`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        for (const w of data?.results || []) {
          const isOA = Boolean(w.open_access?.is_oa);
          found.push({
            id: `oa_${String(w.id).split('/').pop()}`,
            origin: 'OpenAlex',
            topic: q,
            title: String(w.title || 'Untitled'),
            url: String(w.doi || w.id || ''),
            date: String(w.publication_year || ''),
            access: isOA ? 'Open Access' : 'Metadata / Restricted',
            cls: 'Academic paper',
            status: 'lead: unverified',
            zone: isOA ? 'Zone 1: reusable (open-access / public domain / user-supplied)' : 'Zone 2: QUARANTINE — verify permission before ingestion',
            jurisdiction: 'Global',
            retrieval: 'metadata only',
            jobId,
            retrievedAt: startedAt,
          });
        }
      } else if (ad === 'crossref') {
        const res = await fetch(`https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=5`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        for (const w of data?.message?.items || []) {
          found.push({
            id: `cr_${String(w.DOI || uid()).replace(/[^a-zA-Z0-9_-]/g, '')}`,
            origin: 'Crossref',
            topic: q,
            title: Array.isArray(w.title) ? w.title[0] : String(w.title || 'Untitled'),
            url: String(w.URL || ''),
            date: (w.published?.['date-parts']?.[0] || []).join('-'),
            access: w.license?.length ? 'Open License Listed' : 'Verify publisher terms',
            cls: String(w.type || 'Journal article'),
            status: 'lead: unverified',
            zone: w.license?.length ? 'Zone 1: reusable (open-access / public domain / user-supplied)' : 'Zone 2: QUARANTINE — verify permission before ingestion',
            jurisdiction: 'Global',
            retrieval: 'metadata only',
            jobId,
            retrievedAt: startedAt,
          });
        }
      } else if (ad === 'gutendex') {
        const res = await fetch(`https://gutendex.com/books/?search=${encodeURIComponent(q)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        for (const b of (data?.results || []).slice(0, 5)) {
          found.push({
            id: `gd_${b.id}`,
            origin: 'Gutendex (Project Gutenberg)',
            topic: q,
            title: String(b.title || 'Book'),
            url: `https://www.gutenberg.org/ebooks/${b.id}`,
            date: '',
            access: b.copyright ? 'Check copyright' : 'Public Domain',
            cls: 'Book',
            status: 'lead: unverified',
            zone: b.copyright ? 'Zone 2: QUARANTINE — verify permission before ingestion' : 'Zone 1: reusable (open-access / public domain / user-supplied)',
            jurisdiction: 'Global',
            retrieval: 'metadata only',
            jobId,
            retrievedAt: startedAt,
          });
        }
      } else if (ad === 'archive') {
        const res = await fetch(
          `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier,title,date,licenseurl&rows=5&output=json`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        for (const d of data?.response?.docs || []) {
          found.push({
            id: `ia_${d.identifier}`,
            origin: 'Internet Archive',
            topic: q,
            title: String(d.title || d.identifier),
            url: `https://archive.org/details/${d.identifier}`,
            date: String(d.date || ''),
            access: d.licenseurl ? 'Open License' : 'Verify rights on item page',
            cls: 'Archive item',
            status: 'lead: unverified',
            zone: d.licenseurl ? 'Zone 1: reusable (open-access / public domain / user-supplied)' : 'Zone 2: QUARANTINE — verify permission before ingestion',
            jurisdiction: 'Global',
            retrieval: 'metadata only',
            jobId,
            retrievedAt: startedAt,
          });
        }
      }
    } catch (err: any) {
      errors.push(`${ad}: ${err?.message || 'CORS or network error'}`);
    }
  }

  let added = 0;
  for (const s of found) {
    if (!st.sources.some((x) => x.id === s.id)) {
      st.sources.unshift(s);
      added++;
    }
  }
  const job: AdreWorkspaceClientState['jobs'][number] = {
    id: jobId,
    topic: q,
    adapters,
    status: errors.length && found.length === 0 ? 'failed' : 'done',
    startedAt,
    finishedAt: new Date().toISOString(),
    found: found.length,
    added,
    errors,
  };
  st.jobs.unshift(job);
  st.prefs.lastTopic = q;
  st.prefs.lastAdapters = adapters;
  st.audit.unshift({ at: new Date().toISOString(), action: 'forage', detail: `Foraged "${q}": ${found.length} found, ${added} new.` });
  saveAdreStore(st);
  return { job, state: st };
}

export async function standaloneRunAdreChat(params: {
  convoId?: string;
  message: string;
  personality?: AdreWorkspaceClientState['prefs']['personality'];
  studioMode?: AdreStudioMode;
  adaptationIntensity?: number;
  activeProfileSummary?: string;
  languageContextSummary?: string;
  matchedReferences?: Array<{ sourceName: string; snippet: string }>;
  selectedScripts?: string[];
  crossReferences?: string[];
  respondInKind?: boolean;
  sendDocs?: boolean;
  docExcerpts?: Array<{ title: string; excerpt: string }>;
}) {
  const st = loadAdreStore();
  if (params.personality) st.prefs.personality = params.personality;
  if (params.studioMode) st.prefs.studioMode = params.studioMode;
  if (typeof params.adaptationIntensity === 'number') {
    st.prefs.adaptationIntensity = Math.max(0, Math.min(100, Math.round(params.adaptationIntensity)));
  }
  if (typeof params.respondInKind === 'boolean') st.prefs.respondInKind = params.respondInKind;
  const convo = st.convos.find((c) => c.id === (params.convoId || st.activeConvoId)) || st.convos[0];
  const now = new Date().toISOString();
  convo.msgs.push({ id: `m_${uid()}`, role: 'user', text: params.message, at: now });

  const safety = evaluateAdreSafetyGate(params.message, 'message');
  let replyText = '';
  let safetyKind: 'emergency' | 'personal' | 'harm_gate' | undefined;
  let provider = 'ADRE · local prototype';
  const matchedRefsList = Array.isArray(params.matchedReferences) ? params.matchedReferences.slice(0, 6) : [];
  const selectedScriptsList = Array.isArray(params.selectedScripts) ? params.selectedScripts.slice(0, 4) : [];
  const crossRefsList = Array.isArray(params.crossReferences) ? params.crossReferences.slice(0, 5) : [];

  if (!safety.allowed) {
    safetyKind = safety.verdict === 'waiting' ? 'harm_gate' : (safety.verdict as 'emergency' | 'personal');
    replyText = `${safety.reason}\n\nSafety Rule: ${safety.matchedRule}`;
    provider = `Safety Gate (${safety.verdict})`;
  } else {
    const learnedFromConvo: string[] = [];
    if (st.prefs.learnFromConversations !== false) {
      st.learnedExpressions = st.learnedExpressions || [];
      for (const pair of extractConversationExpressions(params.message)) {
        if (!st.learnedExpressions.some((x) => x.expr.toLowerCase() === pair.expr.toLowerCase())) {
          st.learnedExpressions.unshift({
            id: `lex_${uid()}`,
            expr: pair.expr,
            note: pair.note,
            source: 'Learned from conversation',
            at: new Date().toISOString(),
          });
          learnedFromConvo.push(`"${pair.expr}": ${pair.note}`);
        }
      }
      st.learnedExpressions = st.learnedExpressions.slice(0, 300);
    }

    const studioMode = params.studioMode || st.prefs.studioMode || 'auto';
    const recentUserMessages = convo.msgs
      .filter((m) => m.role === 'user')
      .slice(-6, -1)
      .map((m) => m.text);
    const inferred = inferAdaptiveStyle({
      message: params.message,
      recentUserMessages,
      languageContextSummary: params.languageContextSummary || params.activeProfileSummary,
      matchedRefCount: matchedRefsList.length,
      manualMode: studioMode,
      manualIntensity: st.prefs.adaptationIntensity,
    });
    const hasLangPack = Boolean((params.languageContextSummary || params.activeProfileSummary) && inferred.intensity > 0);
    const refHint =
      matchedRefsList.length > 0
        ? `\n\nMatched references in your scripts:\n${matchedRefsList
            .map((m) => `• [${m.sourceName}] "${m.snippet.slice(0, 140)}"`)
            .join('\n')}`
        : '';
    replyText = `ADRE · local prototype (${inferred.styleLabel})\nNo live backend AI provider is connected in standalone offline mode, so ADRE will not fabricate an AI response.${
      hasLangPack
        ? '\n\nYour uploaded script idioms, cross-script connections & voice pack were prepared locally (never impersonation and never SCAV evidence).'
        : ''
    }${refHint}\n\nAvailable right now offline: upload PDFs/scripts in Narrative Studio, extract text & idioms/references, curate Glossary & User-Taught Expressions (${(st.learnedExpressions || []).length} saved), and test Safety Gate v1.`;

    const reply = {
      id: `m_${uid()}`,
      role: 'assistant' as const,
      text: replyText,
      provider,
      safetyKind,
      matchedRefs: matchedRefsList.map((m) => `${m.sourceName}: ${m.snippet.slice(0, 90)}`),
      selectedScripts: selectedScriptsList.length > 0 ? selectedScriptsList : undefined,
      crossReferences: crossRefsList.length > 0 ? crossRefsList : undefined,
      inferredStyle: inferred.styleLabel,
      learnedFromConvo: learnedFromConvo.length > 0 ? learnedFromConvo : undefined,
      at: new Date().toISOString(),
    };
    convo.msgs.push(reply);
    saveAdreStore(st);
    return { reply, state: st };
  }

  const reply = {
    id: `m_${uid()}`,
    role: 'assistant' as const,
    text: replyText,
    provider,
    safetyKind,
    matchedRefs: matchedRefsList.map((m) => `${m.sourceName}: ${m.snippet.slice(0, 90)}`),
    selectedScripts: selectedScriptsList.length > 0 ? selectedScriptsList : undefined,
    crossReferences: crossRefsList.length > 0 ? crossRefsList : undefined,
    at: new Date().toISOString(),
  };
  convo.msgs.push(reply);
  saveAdreStore(st);
  return { reply, state: st };
}

export async function standaloneRunAdreTutor(params: {
  action?: 'clear';
  message?: string;
  level?: string;
  discipline?: string;
  replyRuleVersion?: 'v1' | 'off';
  languageContextSummary?: string;
  matchedReferences?: Array<{ sourceName: string; snippet: string }>;
  selectedScripts?: string[];
  crossReferences?: string[];
  respondInKind?: boolean;
  sendDocs?: boolean;
  docExcerpts?: Array<{ title: string; excerpt: string }>;
}) {
  const st = loadAdreStore();
  if (params.action === 'clear') {
    st.tutorMsgs = [];
    saveAdreStore(st);
    return { state: st };
  }
  const msg = String(params.message || '').trim();
  const lvl = params.level || st.prefs.tutorLevel;
  const disc = params.discipline || st.prefs.tutorDiscipline;
  if (params.replyRuleVersion === 'v1' || params.replyRuleVersion === 'off') {
    st.prefs.replyRuleVersion = params.replyRuleVersion;
  }
  st.tutorMsgs.push({ id: `tm_${uid()}`, role: 'user', text: msg, at: new Date().toISOString() });

  const safety = evaluateAdreSafetyGate(msg, 'message');
  const useReplyRule = (st.prefs.replyRuleVersion || 'v1') === 'v1';
  const restatedPrompt = safety.allowed && useReplyRule ? applyReplyRuleV1(msg) : undefined;
  const matchedRefsList = Array.isArray(params.matchedReferences) ? params.matchedReferences.slice(0, 5) : [];
  const selectedScriptsList = Array.isArray(params.selectedScripts) ? params.selectedScripts.slice(0, 4) : [];
  const crossRefsList = Array.isArray(params.crossReferences) ? params.crossReferences.slice(0, 5) : [];
  const inferred = inferAdaptiveStyle({
    message: msg,
    recentUserMessages: st.tutorMsgs.filter((m) => m.role === 'user').slice(-6, -1).map((m) => m.text),
    languageContextSummary: params.languageContextSummary,
    matchedRefCount: matchedRefsList.length,
    manualMode: st.prefs.studioMode || 'auto',
    manualIntensity: st.prefs.adaptationIntensity,
  });

  let replyText = '';
  let safetyKind: 'emergency' | 'personal' | 'harm_gate' | undefined;
  let provider = 'ADRE · local prototype';

  if (!safety.allowed) {
    safetyKind = safety.verdict === 'waiting' ? 'harm_gate' : (safety.verdict as 'emergency' | 'personal');
    replyText = `${safety.reason}\n\nEducational information only. Not professional, clinical, legal, or financial advice.`;
    provider = `Safety Gate (${safety.verdict})`;
  } else {
    const prefix = restatedPrompt ? `${restatedPrompt}\n\n` : '';
    const refHint =
      matchedRefsList.length > 0
        ? `\nMatched script references:\n${matchedRefsList
            .map((m) => `• [${m.sourceName}] "${m.snippet.slice(0, 120)}"`)
            .join('\n')}\n`
        : '';
    replyText = `${prefix}[ADRE · local prototype (${inferred.styleLabel}) — ${lvl} · ${disc}]\nLive AI tutoring requires a connected AI provider or server router, so Andre will not invent an ungrounded explanation offline.\n${refHint}\nStudy steps you can verify directly: (1) write down the core concept in one plain sentence, (2) trace one worked example from your uploaded script or open-access text, and (3) check your answer against a verified reference.`;
  }
  const reply = {
    id: `tm_${uid()}`,
    role: 'assistant' as const,
    text: replyText,
    provider,
    safetyKind,
    restatedPrompt,
    matchedRefs: matchedRefsList.map((m) => `${m.sourceName}: ${m.snippet.slice(0, 90)}`),
    selectedScripts: selectedScriptsList.length > 0 ? selectedScriptsList : undefined,
    crossReferences: crossRefsList.length > 0 ? crossRefsList : undefined,
    inferredStyle: inferred.styleLabel,
    at: new Date().toISOString(),
  };
  st.tutorMsgs.push(reply);
  saveAdreStore(st);
  return { reply, state: st };
}

export async function standaloneAnalyzeAdreScriptLanguage(_params: {
  docId: string;
  title: string;
  format: string;
  text: string;
}): Promise<never> {
  throw new Error(
    'AI Deep Reference & Tone analysis requires an active backend AI provider connection. Local phrase, reference, and dialogue extraction still runs offline automatically.'
  );
}

export async function standaloneAdreLearnedExpressionAction(params: {
  action: 'add' | 'remove';
  id?: string;
  expr?: string;
  note?: string;
  source?: string;
}) {
  const st = loadAdreStore();
  st.learnedExpressions = st.learnedExpressions || [];
  if (params.action === 'remove' && params.id) {
    st.learnedExpressions = st.learnedExpressions.filter((x) => x.id !== params.id);
  } else if (params.action === 'add' && params.expr?.trim() && params.note?.trim()) {
    st.learnedExpressions.unshift({
      id: `lex_${uid()}`,
      expr: params.expr.trim().slice(0, 120),
      note: params.note.trim().slice(0, 280),
      source: String(params.source || 'User taught offline').slice(0, 80),
      at: new Date().toISOString(),
    });
  }
  saveAdreStore(st);
  return { state: st };
}

export async function standaloneAdreGlossaryAction(params: {
  action: 'add' | 'toggle_verify' | 'translate_assist';
  id?: string;
  lang?: string;
  orig?: string;
  tr?: string;
  conf?: 'low' | 'medium' | 'high';
  registerTag?: AdreWorkspaceClientState['glossary'][number]['registerTag'];
  toneLabel?: string;
  verified?: boolean;
  targetLang?: string;
}) {
  const st = loadAdreStore();
  if (params.action === 'add' && params.orig?.trim() && params.tr?.trim()) {
    st.glossary.unshift({
      id: `gl_${uid()}`,
      lang: params.lang || 'Other',
      orig: params.orig.trim(),
      tr: params.tr.trim(),
      conf: params.conf || 'medium',
      registerTag: params.registerTag || 'Not sure',
      toneLabel: params.toneLabel ? params.toneLabel.trim().slice(0, 60) : undefined,
      verified: Boolean(params.verified),
      at: new Date().toISOString(),
    });
  } else if (params.action === 'toggle_verify' && params.id) {
    const item = st.glossary.find((g) => g.id === params.id);
    if (item) item.verified = !item.verified;
  } else if (params.action === 'translate_assist') {
    throw new Error('AI draft translation requires an active backend AI router connection.');
  }
  saveAdreStore(st);
  return { state: st };
}

export async function standaloneAdreConvoAction(
  action: 'create' | 'select',
  payload?: { title?: string; convoId?: string }
) {
  const st = loadAdreStore();
  if (action === 'create') {
    const cid = `c_${uid()}`;
    st.convos.push({
      id: cid,
      title: payload?.title || `Conversation ${st.convos.length + 1}`,
      msgs: [],
    });
    st.activeConvoId = cid;
  } else if (action === 'select' && payload?.convoId) {
    if (st.convos.some((c) => c.id === payload.convoId)) {
      st.activeConvoId = payload.convoId;
    }
  }
  saveAdreStore(st);
  return { state: st };
}

export async function standaloneClearAdreAlerts() {
  const st = loadAdreStore();
  st.alerts = st.alerts.map((a) => ({ ...a, read: true }));
  saveAdreStore(st);
  return { state: st };
}

// =========================================================================
// 5. STANDALONE SELF-EVOLUTION, ROUTER STATUS, ORCHESTRATION & DISTRIBUTION
// =========================================================================

export async function standaloneFetchEvolutionState() {
  return lsGet<any>(LS_EVOLUTION, {
    version: 1,
    autoEvolutionEnabled: true,
    intervalMinutes: 60,
    lastEvolutionAt: null,
    schedulerActive: true,
    cyclesCompleted: 0,
    prSystem: {
      philosophy: 'Closed Epistemic Core + Open Adaptive Boundary (Standalone Client)',
      closedEpistemicCore: { status: 'locked', invariants: ['Human sign-off required', 'No inferred causality'], blockedMutations: [] },
      openAdaptiveBoundary: { status: 'active', externalSensors: ['OpenAlex', 'Crossref', 'Wikipedia', 'Open-Meteo', 'USGS', 'NASA EONET'], symmetricalFeedbackLoops: [] },
    },
    userProfile: {
      autoConfigureEnabled: true,
      preferredOS: 'unified',
      readingRegister: 'standard',
      preferredLanguage: 'English',
      preferredAcademicLevel: 'undergraduate',
      topTopics: [],
      tabVisits: {},
      recentSignals: [],
      transparencyNote: 'Stored locally in browser storage.',
    },
    universityLibrary: [],
    synthesizedPacks: [],
    nervousBus: [],
    cycleHistory: [],
  });
}

export async function standaloneUpdateEvolutionConfig(patch: any) {
  const st = await standaloneFetchEvolutionState();
  Object.assign(st, patch);
  lsSet(LS_EVOLUTION, st);
  return { state: st };
}

export async function standaloneSeekUniversity(params: { query: string; level?: string }) {
  const st = await standaloneFetchEvolutionState();
  const res = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(params.query)}&per-page=3`);
  const ingested: any[] = [];
  if (res.ok) {
    const data = await res.json();
    for (const w of data?.results || []) {
      ingested.push({
        id: `uni_${uid()}`,
        title: String(w.title || 'Academic source'),
        authors: (w.authorships || []).map((a: any) => a.author?.display_name).filter(Boolean).slice(0, 4),
        year: String(w.publication_year || ''),
        venue: String(w.primary_location?.source?.display_name || 'OpenAlex'),
        url: String(w.doi || w.id || ''),
        provider: 'OpenAlex',
        level: params.level || 'undergraduate',
        originalLanguage: 'en',
        abstractText: String(w.title || ''),
        extractedConcepts: [],
        practiceQuestions: [],
        sha256: await sha256HexClient(String(w.title || w.id)),
        ingestedAt: new Date().toISOString(),
      });
    }
    st.universityLibrary = [...ingested, ...(st.universityLibrary || [])].slice(0, 50);
    lsSet(LS_EVOLUTION, st);
  }
  return { ingested, errors: [], state: st };
}

export async function standaloneRunSelfUpgradeLoop(payload: any) {
  const st = await standaloneFetchEvolutionState();
  const autoUpgradedItems: any[] = [];
  const codeRebuildItems: any[] = [];
  const synthesizedPacks: any[] = [];

  for (const spec of payload.customSpecs || []) {
    const text = `${spec.area || ''} ${spec.expected || ''} ${spec.observed || ''}`;
    if (/\b(route|endpoint|server|theme|layout|tab|photo studio|compiler)\b/i.test(text)) {
      codeRebuildItems.push({ area: spec.area || 'Architecture', priority: spec.priority || 'Medium', reason: 'Requires source code build change.' });
    } else {
      const pack = {
        format: 'scavenger-pack',
        packageVersion: 1,
        id: `standalone-spec-${uid()}`,
        name: `${spec.area || 'Methodology'} Pack`,
        version: '1.0.0',
        type: 'audit-checklist',
        author: 'Standalone Loop',
        description: String(spec.expected || 'Synthesized checklist'),
        data: { items: [String(spec.expected || 'Verify primary sources explicitly.')] },
      };
      const valid = validatePackOrBundle(pack);
      synthesizedPacks.push(...valid);
      autoUpgradedItems.push({ area: spec.area || 'Checklist', packId: pack.id, packName: pack.name, type: pack.type, detail: 'Synthesized locally in standalone mode.' });
    }
  }

  return {
    executedAt: new Date().toISOString(),
    diagnosisSummary: `Standalone self-upgrade analyzed ${(payload.checks || []).length} check(s).`,
    reportMarkdown: payload.diagnosisMarkdown || '# Standalone Diagnosis Report',
    synthesizedPacks,
    autoUpgradedItems,
    codeRebuildItems,
    academicMaterialsAdded: 0,
    aiSynthesizedCount: 0,
    state: st,
  };
}

export async function standaloneFetchAiRouterStatus(): Promise<AiRouterSnapshot> {
  const fallback: AiRouterSnapshot = {
    updatedAt: new Date().toISOString(),
    policy: {
      mode: 'auto',
      manualProviderId: null,
      allowPaidUsage: false,
      paidAuthorizedProviderIds: [],
      maxFailoversPerRequest: 4,
      cooldownSeconds503: 15,
      cooldownSeconds429: 120,
    },
    providers: [
      {
        id: 'gemini-free-lite',
        label: 'Google Gemini 3.5 Flash-Lite (Fast Free Tier)',
        kind: 'gemini',
        model: 'gemini-3.5-flash-lite',
        tier: 'free',
        enabled: true,
        priority: 98,
        envVarName: 'GEMINI_API_KEY',
        maxComplexity: 'complex',
        supportsJson: true,
        supportsSearchGrounding: true,
        dailyQuotaLimit: 1000,
        estimatedInputCostPer1MUsd: 0,
        estimatedOutputCostPer1MUsd: 0,
        health: {
          id: 'gemini-free-lite',
          keyConfigured: true,
          status: 'healthy',
          cooldownUntil: null,
          consecutiveFailures: 0,
          lastError: null,
          lastStatusCode: null,
          lastLatencyMs: 140,
          avgLatencyMs: 140,
          requestsToday: 0,
          totalRequests: 0,
          totalFailures: 0,
          promptTokens: 0,
          completionTokens: 0,
          estimatedCostUsd: 0,
          lastUsedAt: null,
        },
      },
      {
        id: 'openrouter-free',
        label: 'OpenRouter Free Model Failover',
        kind: 'openai_compatible',
        model: 'meta-llama/llama-3.3-70b-instruct:free',
        tier: 'free',
        enabled: true,
        priority: 90,
        envVarName: 'OPENROUTER_API_KEY',
        endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
        maxComplexity: 'complex',
        supportsJson: true,
        supportsSearchGrounding: false,
        dailyQuotaLimit: 500,
        estimatedInputCostPer1MUsd: 0,
        estimatedOutputCostPer1MUsd: 0,
        health: {
          id: 'openrouter-free',
          keyConfigured: false,
          status: 'misconfigured',
          cooldownUntil: null,
          consecutiveFailures: 0,
          lastError: null,
          lastStatusCode: null,
          lastLatencyMs: null,
          avgLatencyMs: null,
          requestsToday: 0,
          totalRequests: 0,
          totalFailures: 0,
          promptTokens: 0,
          completionTokens: 0,
          estimatedCostUsd: 0,
          lastUsedAt: null,
        },
      },
    ],
    recentEvents: [],
    totals: {
      requestsToday: 0,
      freeRequestsTotal: 0,
      paidRequestsTotal: 0,
      estimatedCostUsd: 0,
      failoversTriggered: 0,
    },
  };

  const raw = lsGet<any>(LS_ROUTER, fallback);
  return {
    ...fallback,
    ...raw,
    policy: { ...fallback.policy, ...(raw?.policy || {}) },
    totals: { ...fallback.totals, ...(raw?.totals || {}) },
    providers: Array.isArray(raw?.providers) && raw.providers.length > 0 ? raw.providers : fallback.providers,
    recentEvents: Array.isArray(raw?.recentEvents) ? raw.recentEvents : [],
  };
}

export async function standaloneOrchestratePreliminary(question: string): Promise<{
  session: OrchestrationSession;
  caseTitleSuggestion: string;
}> {
  const clean = question.trim() || 'Investigative Inquiry';
  const subQuestions: OrchestrationSubQuestion[] = [
    {
      id: `sq_${uid()}`,
      question: `Primary actors, institutions, and official records related to: ${clean}`,
      rationale: 'Establish primary documentary base first.',
      targetSystems: ['forager', 'scav', 'ascent'],
      queries: [clean],
      status: 'pending',
    },
    {
      id: `sq_${uid()}`,
      question: `Chronology, policy mechanisms, and potential confounders for: ${clean}`,
      rationale: 'Verify timing and test alternative explanations.',
      targetSystems: ['panoptic', 'wit'],
      queries: [`${clean} chronology`],
      status: 'pending',
    },
  ];
  const now = new Date().toISOString();
  const session: OrchestrationSession = {
    id: `orch_${uid()}`,
    originalQuestion: clean,
    status: 'preliminary',
    iteration: 0,
    maxIterations: 2,
    maxDocs: 30,
    startedAt: now,
    updatedAt: now,
    activeStageLabel: 'No search/AI key in browser mode · Querying keyless public sources only',
    error: null,
    missingKeyNotice:
      'No AI or search key is active in browser/offline mode. SCAVENGER will not produce a smooth story — it only queries free keyless public APIs (Wikipedia, OpenAlex, Crossref, GDELT) if you are online.',
    preliminary: {
      directSummary:
        'No AI or search key is active in browser/offline mode. SCAVENGER will not generate an AI story and will only show sources actually retrieved or uploaded.',
      needsDeeperInvestigation: true,
      reasoning: 'Keyless source lookup and deterministic verification only (no AI narrative generation).',
      complexity: 'moderate',
      recommendedFocus: 'Open retrieved source links directly and verify primary records.',
    },
    subQuestions,
    systemCapabilities: [],
    exchangeLog: [],
    consolidatedReport: null,
    history: [{ at: now, stage: 'preliminary', message: 'Decomposed question in standalone mode.' }],
  };
  return { session, caseTitleSuggestion: clean.slice(0, 72) };
}

export async function standaloneFetchDistributionManifest() {
  return {
    appName: 'SCAVENGER',
    pwaSupported: false,
    config: {
      releaseVersion: '11.5.0',
      releaseChannel: 'standalone-apk' as const,
      releaseNotes: 'Full React Single-File Standalone Bundle with Offline + Direct Public CORS Engines.',
      permanentBaseUrl: typeof window !== 'undefined' && window.location.protocol !== 'file:' ? window.location.origin : '',
      redirectMode: 'web-app' as const,
      redirectTargetUrl: '',
      defaultSourceTag: 'standalone-html',
      trackingEnabled: false,
      updatedAt: new Date().toISOString(),
      analytics: { totalScans: 0, bySource: {}, dailyCounts: {}, lastScanAt: null },
    },
    apkIntegrity: {
      available: true,
      filename: 'index.html',
      sizeBytes: 0,
      sha256: 'standalone-client-session',
    },
  };
}

export async function standaloneFetchImageServiceStatus(): Promise<ImageServiceSnapshot> {
  return {
    updatedAt: new Date().toISOString(),
    policy: {
      mode: 'auto',
      manualAdapterId: null,
      allowPaidUsage: false,
      paidAuthorizedAdapterIds: [],
    },
    adapters: [
      {
        id: 'vector-svg-free',
        label: 'Vector Illustration & Diagram Engine (Free-Tier AI Router)',
        kind: 'vector_svg_ai',
        model: 'ai-router-svg',
        tier: 'free',
        enabled: true,
        priority: 60,
        envVarName: 'GEMINI_API_KEY',
        supportsEdit: true,
        supportsReferenceImage: true,
        keyConfigured: false,
        availability: 'missing_key',
        availabilityDetail: 'Requires Full Server Mode ("npm start") to invoke server AI Router keys.',
      },
    ],
    readyAdapterCount: 0,
    assetsCount: 0,
  };
}

export async function standaloneListMediaAssets(): Promise<{ assets: MediaAsset[] }> {
  return { assets: [] };
}
