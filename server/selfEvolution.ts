import fs from 'node:fs/promises';
import path from 'node:path';
import { Type } from '@google/genai';
import { ensureVaultDir, listVaultCases, sha256Hex } from './ingestion.ts';
import { buildSystemCapabilityRoster } from './orchestration.ts';
import { getRouterSnapshot, routeAiCall } from './aiRouter.ts';
import { validateDeclarativePack, type DeclarativePack } from '../src/lib/declarativePacks.ts';

const VAULT_DIR = path.resolve(process.cwd(), '.scav_vault');
const EVOLUTION_STATE_FILE = path.join(VAULT_DIR, 'self_evolution.json');

export type AcademicLevel = 'undergraduate' | 'honours' | 'masters' | 'doctoral';

export interface UniversityMaterial {
  id: string;
  title: string;
  authors: string[];
  year: string;
  venue: string;
  url: string;
  doi?: string;
  provider: 'OpenAlex' | 'Crossref' | 'arXiv' | 'Wikipedia';
  level: AcademicLevel;
  originalLanguage: string;
  abstractText: string;
  translatedLanguage?: string;
  translatedText?: string;
  translationNote?: string;
  extractedConcepts: Array<{ term: string; definition: string }>;
  practiceQuestions: Array<{
    id: string;
    question: string;
    rubricPoints: string[];
    correct: string;
    distractors: string[];
    explanation: string;
  }>;
  sha256: string;
  ingestedAt: string;
}

export interface NervousBusEvent {
  id: string;
  at: string;
  fromModule: string;
  toModule: string;
  kind:
    | 'document.added'
    | 'audio.analyzed'
    | 'wit.checked'
    | 'picture.indexed'
    | 'university.ingested'
    | 'university.translated'
    | 'user.adapted'
    | 'evolution.cycle'
    | 'boundary.enforced';
  summary: string;
  caseId?: string;
}

export interface UserAdaptiveProfile {
  autoConfigureEnabled: boolean;
  preferredOS: 'unified' | 'scav' | 'ascent' | 'panoptic' | 'forager';
  readingRegister: 'simple' | 'standard' | 'professional' | 'academic';
  preferredLanguage: string;
  preferredAcademicLevel: AcademicLevel;
  topTopics: Array<{ topic: string; count: number; lastSeenAt: string }>;
  tabVisits: Record<string, number>;
  recentSignals: Array<{ at: string; kind: string; detail: string }>;
  transparencyNote: string;
}

export interface SelfEvolutionCycleRecord {
  id: string;
  at: string;
  trigger: 'background' | 'manual' | 'catchup';
  elapsedMinutesSinceLast: number;
  summary: string;
  gapsDetected: string[];
  universityItemsAdded: number;
  packsSynthesized: number;
  aiUsed: boolean;
}

export interface ClosedOpenPrArchitecture {
  philosophy: 'Public Relations Systems Theory (Grunig & Hunt / Cutlip-Center-Broom)';
  closedEpistemicCore: {
    status: 'locked_homeostasis';
    invariants: string[];
    blockedMutations: string[];
  };
  openAdaptiveBoundary: {
    status: 'active_equilibrium';
    externalSensors: string[];
    symmetricalFeedbackLoops: string[];
  };
}

export interface SelfEvolutionState {
  version: number;
  autoEvolutionEnabled: boolean;
  intervalMinutes: number;
  lastEvolutionAt: string | null;
  schedulerActive: boolean;
  cyclesCompleted: number;
  prSystem: ClosedOpenPrArchitecture;
  userProfile: UserAdaptiveProfile;
  universityLibrary: UniversityMaterial[];
  synthesizedPacks: DeclarativePack[];
  nervousBus: NervousBusEvent[];
  cycleHistory: SelfEvolutionCycleRecord[];
}

const DEFAULT_PR_SYSTEM: ClosedOpenPrArchitecture = {
  philosophy: 'Public Relations Systems Theory (Grunig & Hunt / Cutlip-Center-Broom)',
  closedEpistemicCore: {
    status: 'locked_homeostasis',
    invariants: [
      'Verbatim 50+ character quotes naming both entities required for every extracted edge.',
      'Evidence grades (1-7) remain strictly mechanical indicators, never truth probabilities.',
      'Unreviewed counter-evidence blocks any edge approval.',
      'Raw source documents and original languages stay immutable (SHA-256 hashed); translations sit in separate reviewable records.',
      'Declarative JSON self-upgrades strictly reject executable JavaScript/HTML.',
    ],
    blockedMutations: [
      'No AI hypothesis or university summary may overwrite raw documentary quotes.',
      'No demographic attribute (age, ethnicity, nationality, name) may infer user comprehension.',
    ],
  },
  openAdaptiveBoundary: {
    status: 'active_equilibrium',
    externalSensors: [
      'OpenAlex Scholarly Index (academic works & abstracts)',
      'Crossref DOI Metadata & Abstracts',
      'arXiv Preprint Repository',
      'Wikimedia Commons & Multi-lingual Wikipedia',
      'U.S. Federal Register, FEC Schedule A, Senate LDA, DOJ FARA',
    ],
    symmetricalFeedbackLoops: [
      'Audio transcripts & WIT factual discrepancies emit cross-module checks to Evidence & Chronology.',
      'University-level research ingestion generates concepts, rubrics & multi-language translations.',
      'Two-way symmetrical user adaptation tunes OS defaults & reading level from observed workflow choices.',
    ],
  },
};

function createInitialState(): SelfEvolutionState {
  return {
    version: 1,
    autoEvolutionEnabled: true,
    intervalMinutes: 10,
    lastEvolutionAt: null,
    schedulerActive: false,
    cyclesCompleted: 0,
    prSystem: DEFAULT_PR_SYSTEM,
    userProfile: {
      autoConfigureEnabled: true,
      preferredOS: 'unified',
      readingRegister: 'standard',
      preferredLanguage: 'English',
      preferredAcademicLevel: 'undergraduate',
      topTopics: [],
      tabVisits: {},
      recentSignals: [],
      transparencyNote:
        'Adapts OS, reading register, and academic depth solely from observed tool usage and study topics — never from personal demographics.',
    },
    universityLibrary: [],
    synthesizedPacks: [],
    nervousBus: [],
    cycleHistory: [],
  };
}

let inMemoryState: SelfEvolutionState | null = null;
let cycleLock = false;
let intervalHandle: ReturnType<typeof setInterval> | null = null;

export async function loadEvolutionState(): Promise<SelfEvolutionState> {
  if (inMemoryState) return inMemoryState;
  await ensureVaultDir();
  try {
    const raw = await fs.readFile(EVOLUTION_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SelfEvolutionState>;
    const base = createInitialState();
    inMemoryState = {
      ...base,
      ...parsed,
      prSystem: DEFAULT_PR_SYSTEM,
      userProfile: {
        ...base.userProfile,
        ...(parsed.userProfile || {}),
      },
      universityLibrary: Array.isArray(parsed.universityLibrary) ? parsed.universityLibrary : [],
      synthesizedPacks: Array.isArray(parsed.synthesizedPacks) ? parsed.synthesizedPacks : [],
      nervousBus: Array.isArray(parsed.nervousBus) ? parsed.nervousBus : [],
      cycleHistory: Array.isArray(parsed.cycleHistory) ? parsed.cycleHistory : [],
    };
    return inMemoryState;
  } catch {
    inMemoryState = createInitialState();
    await saveEvolutionState(inMemoryState);
    return inMemoryState;
  }
}

async function saveEvolutionState(state: SelfEvolutionState): Promise<void> {
  await ensureVaultDir();
  inMemoryState = state;
  await fs.writeFile(EVOLUTION_STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function reconstructAbstract(inverted?: Record<string, number[]>): string {
  if (!inverted || typeof inverted !== 'object') return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(inverted)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (pos >= 0 && pos < 1500) words[pos] = word;
    }
  }
  return words.filter(Boolean).join(' ').trim();
}

function classifyAcademicLevel(text: string, preferred: AcademicLevel): AcademicLevel {
  const lower = text.toLowerCase();
  if (
    /\b(doctoral|dissertation|phd|epistemolog|econometric|heteroskedastic|bayes|causal inference|panel data|meta-analysis)\b/.test(
      lower
    )
  ) {
    return 'doctoral';
  }
  if (/\b(postgraduate|masters|thesis|regression|systematic review|multivariate|longitudinal)\b/.test(lower)) {
    return 'masters';
  }
  if (/\b(honours|honors|methodology|empirical|qualitative|quantitative|theoretical framework)\b/.test(lower)) {
    return 'honours';
  }
  return preferred || 'undergraduate';
}

function extractConceptsDeterministic(text: string, topic: string) {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30);
  const stop = new Set([
    'that',
    'this',
    'with',
    'from',
    'have',
    'been',
    'were',
    'which',
    'their',
    'there',
    'would',
    'about',
    'other',
    'into',
    'more',
    'also',
    'such',
    'study',
    'paper',
    'analysis',
    'results',
    'research',
    'between',
  ]);
  const counts = new Map<string, number>();
  const matches = text.match(/\b[A-Za-z][A-Za-z-]{5,}\b/g) || [];
  for (const raw of matches) {
    const w = raw.toLowerCase();
    if (!stop.has(w)) counts.set(raw, (counts.get(raw) || 0) + 1);
  }
  const topTerms = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);

  if (topTerms.length === 0 && topic) topTerms.push(topic);

  return topTerms.map((term) => {
    const defSentence =
      sentences.find((s) => s.toLowerCase().includes(term.toLowerCase())) ||
      sentences[0] ||
      `Core analytical concept related to ${topic}.`;
    return {
      term: term.charAt(0).toUpperCase() + term.slice(1),
      definition: defSentence.slice(0, 280),
    };
  });
}

function buildUniversityPracticeQuestions(
  title: string,
  level: AcademicLevel,
  concepts: Array<{ term: string; definition: string }>
) {
  const questions: UniversityMaterial['practiceQuestions'] = [];
  for (const c of concepts.slice(0, 3)) {
    questions.push({
      id: 'uq_' + Math.random().toString(36).slice(2, 8),
      question: `[${level.toUpperCase()}] Within "${title.slice(0, 60)}", what does the concept "${c.term}" establish?`,
      rubricPoints: [c.definition.slice(0, 140), 'Distinguish documented evidence from inference'],
      correct: c.definition.slice(0, 160),
      distractors: [
        `${c.term} automatically proves coordinated intent without primary records.`,
        `${c.term} replaces counter-evidence review in graded claims.`,
        `${c.term} only applies when secondary news headlines repeat the claim.`,
      ],
      explanation: `Grounded in ingested scholarly source "${title}". Always check primary data and rival hypotheses.`,
    });
  }
  return questions;
}

export async function translateTextSafely(text: string, targetLanguage: string, title = '') {
  const cleanTarget = targetLanguage.trim() || 'English';
  if (cleanTarget.toLowerCase() === 'english') {
    return {
      translatedText: text,
      detectedLanguage: 'English',
      notes: ['Target matches source register; original preserved unmodified.'],
      method: 'passthrough',
    };
  }
  try {
    const routed = await routeAiCall<{
      translatedText: string;
      detectedLanguage: string;
      notes: string[];
    }>({
      taskType: 'extract',
      complexity: 'moderate',
      prompt: `Translate the academic/investigative material below into ${cleanTarget}. Preserve proper names, citations, dates, and numeric values faithfully. Do NOT embellish or extrapolate facts. Return JSON only: {"translatedText":"...","detectedLanguage":"...","notes":["..."]}.\nTITLE: ${title}\nTEXT:\n${text.slice(0, 6000)}`,
      systemInstruction:
        'You are an academic translator. Produce accurate translations while flagging ambiguous technical terms cleanly in notes. Return JSON only.',
      requiresJson: true,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          translatedText: { type: Type.STRING },
          detectedLanguage: { type: Type.STRING },
          notes: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['translatedText', 'detectedLanguage', 'notes'],
      },
    });
    return {
      translatedText: routed.data?.translatedText || text,
      detectedLanguage: routed.data?.detectedLanguage || 'Unknown',
      notes: Array.isArray(routed.data?.notes)
        ? routed.data.notes
        : [`Translated via ${routed.providerLabel} — review technical terms against original.`],
      method: `${routed.providerLabel} (MT · human review advised)`,
    };
  } catch (err: any) {
    return {
      translatedText: `[Translation to ${cleanTarget} queued — live AI translation unavailable: ${err?.message || 'configure provider in AI Router'}]\n\nOriginal preserved:\n${text.slice(0, 1200)}`,
      detectedLanguage: 'Preserved',
      notes: ['Original scholarly text preserved untouched inside Closed Epistemic Core.'],
      method: 'preserved-original-fallback',
    };
  }
}

export async function seekUniversityMaterials(params: {
  query: string;
  level?: AcademicLevel;
  targetLanguage?: string;
}): Promise<{ ingested: UniversityMaterial[]; errors: string[]; state: SelfEvolutionState }> {
  const state = await loadEvolutionState();
  const q = String(params.query || '').trim();
  const requestedLevel: AcademicLevel = params.level || state.userProfile.preferredAcademicLevel || 'undergraduate';
  const targetLang = String(params.targetLanguage || state.userProfile.preferredLanguage || 'English').trim();

  if (!q) {
    return { ingested: [], errors: ['Query cannot be empty.'], state };
  }

  const candidates: Array<{
    title: string;
    authors: string[];
    year: string;
    venue: string;
    url: string;
    doi?: string;
    provider: UniversityMaterial['provider'];
    abstractText: string;
  }> = [];
  const errors: string[] = [];

  await Promise.allSettled([
    // 1. OpenAlex academic works
    (async () => {
      const res = await fetch(
        `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=4`,
        { signal: AbortSignal.timeout(9000) }
      );
      if (!res.ok) throw new Error(`OpenAlex HTTP ${res.status}`);
      const json = await res.json();
      for (const w of json?.results || []) {
        const abs = reconstructAbstract(w.abstract_inverted_index) || w.title || '';
        if (!w.title || abs.length < 30) continue;
        candidates.push({
          title: String(w.title),
          authors: (w.authorships || []).slice(0, 4).map((a: any) => a?.author?.display_name).filter(Boolean),
          year: String(w.publication_year || ''),
          venue: String(w.primary_location?.source?.display_name || 'OpenAlex Scholarly Index'),
          url: String(w.doi || w.id || ''),
          doi: w.doi ? String(w.doi) : undefined,
          provider: 'OpenAlex',
          abstractText: abs,
        });
      }
    })().catch((e) => errors.push(`OpenAlex: ${e?.message || e}`)),

    // 2. Crossref academic metadata
    (async () => {
      const res = await fetch(
        `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=3`,
        { signal: AbortSignal.timeout(9000) }
      );
      if (!res.ok) throw new Error(`Crossref HTTP ${res.status}`);
      const json = await res.json();
      for (const item of json?.message?.items || []) {
        const title = Array.isArray(item.title) ? item.title[0] : '';
        const abs = String(item.abstract || '').replace(/<[^>]+>/g, '').trim() || title;
        if (!title || abs.length < 25) continue;
        candidates.push({
          title: String(title),
          authors: (item.author || [])
            .slice(0, 4)
            .map((a: any) => [a.given, a.family].filter(Boolean).join(' '))
            .filter(Boolean),
          year: String(item.published?.['date-parts']?.[0]?.[0] || ''),
          venue: String(item['container-title']?.[0] || item.publisher || 'Crossref'),
          url: String(item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : '')),
          doi: item.DOI ? String(item.DOI) : undefined,
          provider: 'Crossref',
          abstractText: abs,
        });
      }
    })().catch((e) => errors.push(`Crossref: ${e?.message || e}`)),

    // 3. arXiv preprint research API
    (async () => {
      const res = await fetch(
        `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&start=0&max_results=3`,
        { signal: AbortSignal.timeout(9000) }
      );
      if (!res.ok) throw new Error(`arXiv HTTP ${res.status}`);
      const xml = await res.text();
      const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
      for (const ent of entries) {
        const title = (ent.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').replace(/\s+/g, ' ').trim();
        const summary = (ent.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] || '')
          .replace(/\s+/g, ' ')
          .trim();
        const idUrl = (ent.match(/<id>([\s\S]*?)<\/id>/)?.[1] || '').trim();
        const pub = (ent.match(/<published>(\d{4})/)?.[1] || '').trim();
        const authors = [...ent.matchAll(/<name>([\s\S]*?)<\/name>/g)]
          .slice(0, 4)
          .map((m) => m[1].trim());
        if (!title || !summary) continue;
        candidates.push({
          title,
          authors,
          year: pub,
          venue: 'arXiv University Preprint Archive',
          url: idUrl,
          provider: 'arXiv',
          abstractText: summary,
        });
      }
    })().catch((e) => errors.push(`arXiv: ${e?.message || e}`)),

    // 4. Wikipedia encyclopedic reference
    (async () => {
      const res = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          q
        )}&gsrlimit=2&prop=extracts&explaintext=1&exchars=3200&format=json&origin=*`,
        { signal: AbortSignal.timeout(9000) }
      );
      if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
      const json = await res.json();
      for (const p of Object.values(json?.query?.pages || {}) as any[]) {
        if (!p.title || !p.extract) continue;
        candidates.push({
          title: String(p.title),
          authors: ['Wikipedia Reference Contributors'],
          year: new Date().getFullYear().toString(),
          venue: 'Wikipedia Encyclopedic Reference',
          url: `https://en.wikipedia.org/?curid=${p.pageid}`,
          provider: 'Wikipedia',
          abstractText: String(p.extract).slice(0, 2000),
        });
      }
    })().catch((e) => errors.push(`Wikipedia: ${e?.message || e}`)),
  ]);

  const existingHashes = new Set(state.universityLibrary.map((u) => u.sha256));
  const ingested: UniversityMaterial[] = [];

  for (const c of candidates.slice(0, 6)) {
    const hash = sha256Hex(`${c.title}|${c.abstractText}`);
    if (existingHashes.has(hash)) continue;
    existingHashes.add(hash);

    const detectedLevel = classifyAcademicLevel(`${c.title} ${c.abstractText}`, requestedLevel);
    const concepts = extractConceptsDeterministic(c.abstractText, q);
    const practiceQuestions = buildUniversityPracticeQuestions(c.title, detectedLevel, concepts);

    let translatedLanguage: string | undefined;
    let translatedText: string | undefined;
    let translationNote: string | undefined;

    if (targetLang.toLowerCase() !== 'english' && ingested.length < 2) {
      const tr = await translateTextSafely(c.abstractText, targetLang, c.title);
      translatedLanguage = targetLang;
      translatedText = tr.translatedText;
      translationNote = tr.notes.join(' ');
    }

    const mat: UniversityMaterial = {
      id: 'uni_' + hash.slice(0, 10),
      title: c.title,
      authors: c.authors.length ? c.authors : ['Academic Author(s)'],
      year: c.year || 'n.d.',
      venue: c.venue,
      url: c.url,
      doi: c.doi,
      provider: c.provider,
      level: detectedLevel,
      originalLanguage: 'English',
      abstractText: c.abstractText,
      translatedLanguage,
      translatedText,
      translationNote,
      extractedConcepts: concepts,
      practiceQuestions,
      sha256: hash,
      ingestedAt: new Date().toISOString(),
    };

    ingested.push(mat);
    state.universityLibrary.unshift(mat);
  }

  state.universityLibrary = state.universityLibrary.slice(0, 120);

  if (ingested.length > 0) {
    state.nervousBus.unshift({
      id: 'bus_' + Date.now().toString(36),
      at: new Date().toISOString(),
      fromModule: 'university_seeker',
      toModule: 'learning_and_coach',
      kind: 'university.ingested',
      summary: `Ingested ${ingested.length} ${requestedLevel}-level scholarly source(s) for "${q}" (${ingested.reduce((s, x) => s + x.extractedConcepts.length, 0)} concepts).`,
    });
    state.nervousBus = state.nervousBus.slice(0, 150);
  }

  await saveEvolutionState(state);
  return { ingested, errors, state };
}

export async function recordUserSignalOnServer(signal: {
  kind: 'tab' | 'os' | 'topic' | 'language' | 'register' | 'academic_level';
  value: string;
}): Promise<SelfEvolutionState> {
  const state = await loadEvolutionState();
  const up = state.userProfile;
  const val = String(signal.value || '').trim();
  if (!val) return state;

  if (signal.kind === 'tab') {
    up.tabVisits[val] = (up.tabVisits[val] || 0) + 1;
    if (up.autoConfigureEnabled) {
      if (val === 'globe' || val === 'narrative' || val === 'picture_finder') up.preferredOS = 'ascent';
      else if (val === 'chronology' || val === 'audio') up.preferredOS = 'panoptic';
      else if (val === 'sources') up.preferredOS = 'forager';
      else if (val === 'evidence' || val === 'wit') up.preferredOS = 'scav';
    }
  } else if (signal.kind === 'os' && ['unified', 'scav', 'ascent', 'panoptic', 'forager'].includes(val)) {
    up.preferredOS = val as any;
  } else if (signal.kind === 'language') {
    up.preferredLanguage = val;
  } else if (signal.kind === 'register' && ['simple', 'standard', 'professional', 'academic'].includes(val)) {
    up.readingRegister = val as any;
  } else if (signal.kind === 'academic_level' && ['undergraduate', 'honours', 'masters', 'doctoral'].includes(val)) {
    up.preferredAcademicLevel = val as any;
  } else if (signal.kind === 'topic') {
    const cleanTopic = val.slice(0, 100);
    const hit = up.topTopics.find((t) => t.topic.toLowerCase() === cleanTopic.toLowerCase());
    if (hit) {
      hit.count += 1;
      hit.lastSeenAt = new Date().toISOString();
    } else {
      up.topTopics.unshift({ topic: cleanTopic, count: 1, lastSeenAt: new Date().toISOString() });
    }
    up.topTopics = up.topTopics.sort((a, b) => b.count - a.count).slice(0, 15);
  }

  up.recentSignals.unshift({
    at: new Date().toISOString(),
    kind: signal.kind,
    detail: val.slice(0, 80),
  });
  up.recentSignals = up.recentSignals.slice(0, 30);

  await saveEvolutionState(state);
  return state;
}

export async function translateMaterialOnServer(params: {
  text: string;
  targetLanguage: string;
  title?: string;
  materialId?: string;
}) {
  const result = await translateTextSafely(params.text, params.targetLanguage, params.title || '');
  const state = await loadEvolutionState();

  if (params.materialId) {
    const item = state.universityLibrary.find((m) => m.id === params.materialId);
    if (item) {
      item.translatedLanguage = params.targetLanguage.trim() || 'English';
      item.translatedText = result.translatedText;
      item.translationNote = result.notes.join(' ');
    }
  }

  state.nervousBus.unshift({
    id: 'bus_' + Date.now().toString(36),
    at: new Date().toISOString(),
    fromModule: 'translator',
    toModule: 'learning_and_coach',
    kind: 'university.translated',
    summary: `Translated "${(params.title || 'material').slice(0, 60)}" into ${params.targetLanguage} (${result.method}; original preserved).`,
  });
  state.nervousBus = state.nervousBus.slice(0, 150);
  await saveEvolutionState(state);

  return { ...result, state };
}


export async function pushBusEventToServer(
  ev: Omit<NervousBusEvent, 'id' | 'at'>
): Promise<SelfEvolutionState> {
  const state = await loadEvolutionState();
  state.nervousBus.unshift({
    ...ev,
    id: 'bus_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    at: new Date().toISOString(),
  });
  state.nervousBus = state.nervousBus.slice(0, 150);
  await saveEvolutionState(state);
  return state;
}

export async function runAutonomousEvolutionCycle(
  trigger: 'background' | 'manual' | 'catchup' = 'manual'
): Promise<{ cycle: SelfEvolutionCycleRecord; state: SelfEvolutionState }> {
  const state = await loadEvolutionState();
  if (cycleLock) {
    return {
      cycle: state.cycleHistory[0] || {
        id: 'cyc_busy',
        at: new Date().toISOString(),
        trigger,
        elapsedMinutesSinceLast: 0,
        summary: 'Cycle skipped because another self-evolution pass is already running.',
        gapsDetected: [],
        universityItemsAdded: 0,
        packsSynthesized: 0,
        aiUsed: false,
      },
      state,
    };
  }

  cycleLock = true;
  try {
    const now = Date.now();
    const lastMs = state.lastEvolutionAt ? Date.parse(state.lastEvolutionAt) : 0;
    const elapsedMinutes = lastMs ? Math.max(0, Math.round((now - lastMs) / 60000)) : 0;

    const [router, vaultCases] = await Promise.all([getRouterSnapshot(), listVaultCases()]);
    const roster = buildSystemCapabilityRoster();
    const healthyFree = router.providers.filter((p) => p.tier === 'free' && p.health.status === 'healthy');

    const gaps: string[] = [];
    if (healthyFree.length === 0) gaps.push('No healthy free-tier AI provider detected; deterministic NLP & primary-source parsers active.');
    if (state.universityLibrary.length < 3) gaps.push('University study library underpopulated; seeking academic material on active research domain.');
    if (vaultCases.some((c) => (c.docs || []).length > 0 && !(c.corpusAnalysis?.clusters?.length))) {
      gaps.push('Vault case(s) contain unanalyzed documents awaiting Narrative & Omission clustering.');
    }

    let uniAdded = 0;
    const seedTopic =
      state.userProfile.topTopics[0]?.topic ||
      vaultCases.find((c) => c.question?.trim())?.question?.slice(0, 80) ||
      'investigative journalism public accountability methodology';

    if (
      state.universityLibrary.length < 4 ||
      (trigger !== 'background' && seedTopic) ||
      elapsedMinutes >= state.intervalMinutes
    ) {
      const seekRes = await seekUniversityMaterials({
        query: seedTopic,
        level: state.userProfile.preferredAcademicLevel,
        targetLanguage: state.userProfile.preferredLanguage,
      });
      uniAdded = seekRes.ingested.length;
    }

    // Synthesize safe declarative JSON pack tailored to learned user preferences + recent university knowledge
    let packsSynthesized = 0;
    let aiUsed = false;

    const latestUni = state.universityLibrary.slice(0, 4);
    const existingPackIds = new Set(state.synthesizedPacks.map((p) => p.id));

    if (latestUni.length > 0) {
      const autoTeachId = `auto-uni-teach-${state.userProfile.preferredAcademicLevel}`;
      const candidatePack: DeclarativePack = {
        format: 'scavenger-pack',
        packageVersion: 1,
        id: autoTeachId,
        name: `Autonomous University Drill (${state.userProfile.preferredAcademicLevel})`,
        version: `1.0.${state.cyclesCompleted + 1}`,
        type: 'teaching-module',
        enabled: true,
        installedAt: new Date().toISOString(),
        data: {
          title: `Self-Taught University Curriculum — ${state.userProfile.preferredAcademicLevel.toUpperCase()}`,
          subtitle: `Auto-built from ${latestUni.length} ingested scholarly works via PR Open Boundary.`,
          lessons: latestUni.slice(0, 3).map((m) => ({
            title: m.title.slice(0, 72),
            objective: `Understand ${m.extractedConcepts.map((c) => c.term).join(', ') || 'primary mechanisms'} at ${m.level} level.`,
            steps: [
              `Read verbatim abstract (${m.provider}, ${m.year})`,
              ...m.extractedConcepts.slice(0, 2).map((c) => `${c.term}: ${c.definition.slice(0, 140)}`),
            ],
            whyItMatters: `Grounded in ${m.venue}; prevents unsupported causal leaps.`,
            tab: 'upgrades',
          })),
          practicePrompts: latestUni.flatMap((m) => m.practiceQuestions).slice(0, 4),
        },
      };

      try {
        validateDeclarativePack(candidatePack);
        const filtered = state.synthesizedPacks.filter((p) => p.id !== candidatePack.id);
        state.synthesizedPacks = [candidatePack, ...filtered].slice(0, 20);
        if (!existingPackIds.has(candidatePack.id)) packsSynthesized++;
      } catch {
        // Ignore if schema check rejects
      }
    }

    // Optional AI-assisted adaptive checklist synthesis if a free provider is healthy
    if (healthyFree.length > 0 && state.synthesizedPacks.length < 4) {
      try {
        const routed = await routeAiCall<any>({
          taskType: 'preliminary',
          complexity: 'simple',
          prompt: `Design ONE safe declarative SCAVENGER checklist pack ("type":"framework") for a researcher studying "${seedTopic}" at ${state.userProfile.preferredAcademicLevel} level. Return JSON only: {"id":"auto-fw-check","name":"...","stages":["step 1","step 2","step 3","step 4"]}. No JavaScript/HTML.`,
          systemInstruction: 'Return JSON only matching the framework schema.',
          requiresJson: true,
        });
        aiUsed = true;
        const d = routed.data;
        if (d && Array.isArray(d.stages) && d.stages.length >= 2) {
          const fwPack: DeclarativePack = {
            format: 'scavenger-pack',
            packageVersion: 1,
            id: `auto-fw-${Date.now().toString(36).slice(-5)}`,
            name: String(d.name || `Adaptive ${seedTopic.slice(0, 30)} Framework`),
            version: '1.0.0',
            type: 'framework',
            enabled: true,
            installedAt: new Date().toISOString(),
            data: {
              title: String(d.name || 'Adaptive Study & Verification Framework'),
              stages: d.stages.slice(0, 8).map((s: any) => String(s).slice(0, 240)),
            },
          };
          validateDeclarativePack(fwPack);
          state.synthesizedPacks = [fwPack, ...state.synthesizedPacks].slice(0, 20);
          packsSynthesized++;
        }
      } catch {
        // Deterministic fallback already populated candidatePack
      }
    }

    const cycle: SelfEvolutionCycleRecord = {
      id: 'cyc_' + Date.now().toString(36),
      at: new Date().toISOString(),
      trigger,
      elapsedMinutesSinceLast: elapsedMinutes,
      summary: `${roster.length} core systems active · ${uniAdded} university paper(s) ingested · ${packsSynthesized} safe JSON pack(s) synthesized.`,
      gapsDetected: gaps,
      universityItemsAdded: uniAdded,
      packsSynthesized,
      aiUsed,
    };

    state.lastEvolutionAt = cycle.at;
    state.cyclesCompleted += 1;
    state.cycleHistory.unshift(cycle);
    state.cycleHistory = state.cycleHistory.slice(0, 40);
    state.nervousBus.unshift({
      id: 'bus_' + Date.now().toString(36),
      at: cycle.at,
      fromModule: 'self_evolution',
      toModule: 'all_modules',
      kind: 'evolution.cycle',
      summary: `[${trigger.toUpperCase()}] ${cycle.summary}`,
    });
    state.nervousBus = state.nervousBus.slice(0, 150);

    await saveEvolutionState(state);
    return { cycle, state };
  } finally {
    cycleLock = false;
  }
}

export async function startSelfEvolutionScheduler(): Promise<void> {
  const state = await loadEvolutionState();
  state.schedulerActive = true;
  await saveEvolutionState(state);

  // Catch up cleanly on startup if overdue (> 10 min since last run or never run)
  const lastMs = state.lastEvolutionAt ? Date.parse(state.lastEvolutionAt) : 0;
  if (state.autoEvolutionEnabled && (!lastMs || Date.now() - lastMs >= state.intervalMinutes * 60_000)) {
    void runAutonomousEvolutionCycle('catchup').catch(() => {});
  }

  if (intervalHandle) clearInterval(intervalHandle);
  intervalHandle = setInterval(() => {
    void loadEvolutionState().then((cur) => {
      if (cur.autoEvolutionEnabled) {
        return runAutonomousEvolutionCycle('background');
      }
      return undefined;
    }).catch(() => {});
  }, 10 * 60_000);
}

export async function updateEvolutionConfigOnServer(patch: {
  autoEvolutionEnabled?: boolean;
  autoConfigureEnabled?: boolean;
  resetLearnedProfile?: boolean;
  preferredOS?: UserAdaptiveProfile['preferredOS'];
  readingRegister?: UserAdaptiveProfile['readingRegister'];
  preferredLanguage?: string;
  preferredAcademicLevel?: AcademicLevel;
}): Promise<SelfEvolutionState> {
  const state = await loadEvolutionState();

  if (typeof patch.autoEvolutionEnabled === 'boolean') {
    state.autoEvolutionEnabled = patch.autoEvolutionEnabled;
  }
  if (typeof patch.autoConfigureEnabled === 'boolean') {
    state.userProfile.autoConfigureEnabled = patch.autoConfigureEnabled;
  }
  if (patch.resetLearnedProfile) {
    state.userProfile = {
      ...state.userProfile,
      preferredOS: 'unified',
      readingRegister: 'standard',
      preferredLanguage: 'English',
      preferredAcademicLevel: 'undergraduate',
      topTopics: [],
      tabVisits: {},
      recentSignals: [],
    };
  }
  if (patch.preferredOS && ['unified', 'scav', 'ascent', 'panoptic', 'forager'].includes(patch.preferredOS)) {
    state.userProfile.preferredOS = patch.preferredOS;
  }
  if (patch.readingRegister && ['simple', 'standard', 'professional', 'academic'].includes(patch.readingRegister)) {
    state.userProfile.readingRegister = patch.readingRegister;
  }
  if (typeof patch.preferredLanguage === 'string' && patch.preferredLanguage.trim()) {
    state.userProfile.preferredLanguage = patch.preferredLanguage.trim().slice(0, 48);
  }
  if (patch.preferredAcademicLevel && ['undergraduate', 'honours', 'masters', 'doctoral'].includes(patch.preferredAcademicLevel)) {
    state.userProfile.preferredAcademicLevel = patch.preferredAcademicLevel;
  }

  state.nervousBus.unshift({
    id: 'bus_' + Date.now().toString(36),
    at: new Date().toISOString(),
    fromModule: 'user_config',
    toModule: 'all_modules',
    kind: 'user.adapted',
    summary: patch.resetLearnedProfile
      ? 'User reset learned adaptive workflow profile to neutral defaults.'
      : `Updated adaptive profile (${state.userProfile.preferredOS} · ${state.userProfile.preferredAcademicLevel} · ${state.userProfile.preferredLanguage}).`,
  });
  state.nervousBus = state.nervousBus.slice(0, 150);

  await saveEvolutionState(state);
  return state;
}

export interface SelfUpgradeLoopInput {
  diagnosisMarkdown: string;
  checks: Array<{
    id: string;
    area: string;
    status: string;
    summary: string;
    recommendation: string;
    repairPath?: string;
  }>;
  customSpecs: Array<{
    id: string;
    moduleArea: string;
    issueType: string;
    priority: string;
    observed: string;
    expected: string;
    acceptanceCriteria?: string;
  }>;
  installedPackIds: string[];
  activeCaseTitle?: string;
  activeCaseQuestion?: string;
}

export interface SelfUpgradeLoopResult {
  executedAt: string;
  diagnosisSummary: string;
  reportMarkdown: string;
  synthesizedPacks: DeclarativePack[];
  autoUpgradedItems: Array<{
    area: string;
    packId: string;
    packName: string;
    type: string;
    detail: string;
  }>;
  codeRebuildItems: Array<{
    area: string;
    priority: string;
    reason: string;
  }>;
  academicMaterialsAdded: number;
  aiSynthesizedCount: number;
  state: SelfEvolutionState;
}

export interface UpgradeIntentClassification {
  area: string;
  category: string;
  moduleType:
    | 'code-rebuild'
    | 'research-connector'
    | 'source-preset'
    | 'theme'
    | 'nlp-ruleset'
    | 'teaching-module'
    | 'guided-workflow'
    | 'framework'
    | 'template'
    | 'ui-customizer'
    | 'unclassified';
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  installable: boolean;
  sourceSpecId: string | null;
}

export function classifyUpgradeIntent(spec: {
  id?: string | null;
  area?: string;
  type?: string;
  observed?: string;
  expected?: string;
}): UpgradeIntentClassification {
  const area = String(spec?.area || '').trim();
  const kind = String(spec?.type || '').trim().toLowerCase();
  const observed = String(spec?.observed || '').trim();
  const expected = String(spec?.expected || '').trim();
  const text = [area, kind, observed, expected].join(' ').toLowerCase();
  const has = (re: RegExp) => re.test(text);
  const res = (
    category: string,
    moduleType: UpgradeIntentClassification['moduleType'],
    confidence: UpgradeIntentClassification['confidence'],
    reason: string,
    installable = true
  ): UpgradeIntentClassification => ({
    area: area || 'General',
    category,
    moduleType,
    confidence,
    reason,
    installable,
    sourceSpecId: spec?.id || null,
  });

  if (
    has(
      /\b(classifier|classification engine|upgrade interpreter|package interpreter|installer logic|runtime logic|core logic|application logic|javascript|typescript|html|dom|database migration|persistent storage|autosave engine|permission model|security boundary|navigation engine|rendering engine|user interface behaviour|ui behaviour|new application capability|new runtime capability)\b/
    )
  ) {
    return res(
      'application-upgrade',
      'code-rebuild',
      'high',
      'This request changes core application behaviour. The declarative JSON package system cannot safely implement or execute runtime code changes.',
      false
    );
  }

  if (has(/\b(api connector|research connector|json connector|endpoint|api integration)\b/) || kind === 'json_connector') {
    const url = (expected + ' ' + observed).match(/https:\/\/[^\s"'<>]+/i);
    if (url && url[0].includes('{query}')) {
      return res(
        'research-connector',
        'research-connector',
        'high',
        'A concrete HTTPS query endpoint with {query} is supplied and matches the connector package contract.'
      );
    }
    return res(
      'application-upgrade',
      'code-rebuild',
      'medium',
      'A connector was requested, but no valid HTTPS endpoint containing {query} was supplied.',
      false
    );
  }

  if (has(/\b(source preset|source list|research source list|source directory)\b/)) {
    return res('source-preset', 'source-preset', 'high', 'Requested output is a reusable list of research sources.');
  }
  if (has(/\b(theme|colour palette|color palette|visual palette)\b/)) {
    return res('theme', 'theme', 'high', 'Request changes only supported theme variables.');
  }
  if (has(/\b(keyword list|watchlist|lexicon|terms to scan|phrase detection|language detection|narrative term scan)\b/)) {
    return res('nlp-ruleset', 'nlp-ruleset', 'high', 'Requested output is a list of terms for the existing source-scanning engine.');
  }
  if (has(/\b(training module|lesson|tutorial|teaching module|practice exercise)\b/)) {
    return res('teaching-module', 'teaching-module', 'medium', 'Requested output is structured learning content.');
  }
  if (has(/\b(guided workflow|multi.step workflow|five.stage workflow|interview sequence|guided interview)\b/)) {
    return res('guided-workflow', 'guided-workflow', 'high', 'Request defines a repeatable guided workflow.');
  }
  if (
    has(
      /\b(fact.?inference.?unknown|fact,? inference,? unknown|falsif(y|ication)|counter.evidence|diagnostic framework|evidence classification|systematically categorize|decision criteria|evaluate the (current )?(thesis|claim)|seek(ing)? (falsifiers|counter.evidence)|verification procedure|adjudication criteria)\b/
    )
  ) {
    return res(
      'framework',
      'framework',
      'high',
      'Instruction defines a repeatable analytical method or evidence test.'
    );
  }
  if (
    has(/\b(apply to question|question prompt|reusable prompt|question template|report template|draft template|template)\b/) &&
    !has(/\b(framework|protocol|methodology|standard|decision rule)\b/)
  ) {
    return res('template', 'template', 'medium', 'Requested output is reusable wording or a prompt template.');
  }
  if (has(/\b(framework|protocol|methodology|standard|decision rule|evidence test|verification procedure|adjudication criteria|falsification criteria)\b/)) {
    return res('framework', 'framework', 'high', 'Request defines reusable investigative principles, tests, or decision criteria.');
  }
  if (has(/\b(interface label|banner text|branding|subtitle|crest)\b/)) {
    return res('ui-customizer', 'ui-customizer', 'medium', 'Request changes only fields supported by the UI customizer.');
  }
  if (
    ['bug fix', 'application upgrade', 'core upgrade'].includes(kind) ||
    has(/\b(add a feature|fix the app|change how the app|make the app automatically|app should be able to|system should be able to)\b/)
  ) {
    return res(
      'application-upgrade',
      'code-rebuild',
      'high',
      'Expected outcome changes application behaviour and has no matching declarative package capability.',
      false
    );
  }
  return res(
    'needs-clarification',
    'unclassified',
    'low',
    'The instruction does not provide enough evidence to choose a package type safely.',
    false
  );
}

export async function runSelfUpgradeLoopOnServer(
  input: SelfUpgradeLoopInput
): Promise<SelfUpgradeLoopResult> {
  const executedAt = new Date().toISOString();
  const state = await loadEvolutionState();
  const [router, vaultCases] = await Promise.all([getRouterSnapshot(), listVaultCases()]);
  const healthyProviders = router.providers.filter(
    (p) => p.health.status === 'healthy' && p.health.keyConfigured
  );

  const installedSet = new Set(Array.isArray(input.installedPackIds) ? input.installedPackIds : []);
  const checks = Array.isArray(input.checks) ? input.checks : [];
  const customSpecs = Array.isArray(input.customSpecs) ? input.customSpecs : [];
  const synthesizedPacks: DeclarativePack[] = [];
  const autoUpgradedItems: SelfUpgradeLoopResult['autoUpgradedItems'] = [];
  const codeRebuildItems: SelfUpgradeLoopResult['codeRebuildItems'] = [];

  const passCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warning').length;
  const issueCount = checks.filter((c) => c.status === 'issue' || c.status === 'need_betterment').length;
  const diagnosisSummary = `${passCount} pass · ${warnCount} warning · ${issueCount} issue(s) · ${customSpecs.length} logged spec(s)`;

  // Stage 1: Record diagnosis report on the nervous bus
  state.nervousBus.unshift({
    id: 'bus_' + Date.now().toString(36),
    at: executedAt,
    fromModule: 'system_diagnosis',
    toModule: 'self_evolution',
    kind: 'evolution.cycle',
    summary: `Fed self-diagnosis report into synthesizer (${diagnosisSummary}).`,
  });

  // Stage 2A: Ingest relevant academic reference material targeted to diagnosed gaps
  const querySeed =
    String(input.activeCaseQuestion || '').trim().slice(0, 90) ||
    customSpecs[0]?.moduleArea ||
    state.userProfile.topTopics[0]?.topic ||
    'investigative source verification methodology';

  let academicMaterialsAdded = 0;
  try {
    const uniRes = await seekUniversityMaterials({
      query: querySeed,
      level: state.userProfile.preferredAcademicLevel,
      targetLanguage: state.userProfile.preferredLanguage,
    });
    academicMaterialsAdded = uniRes.ingested.length;
  } catch {
    // Non-fatal if offline or external academic API unavailable
  }

  const latestState = await loadEvolutionState();

  const tryPushPack = (raw: unknown, areaLabel: string, detail: string) => {
    try {
      const valid = validateDeclarativePack(raw);
      const pack: DeclarativePack = {
        ...valid,
        enabled: true,
        installedAt: executedAt,
      };
      if (!synthesizedPacks.some((p) => p.id === pack.id)) {
        synthesizedPacks.push(pack);
        autoUpgradedItems.push({
          area: areaLabel,
          packId: pack.id,
          packName: pack.name,
          type: pack.type,
          detail,
        });
      }
      return pack;
    } catch {
      return null;
    }
  };

  // Stage 2B: AI-assisted synthesis directly fed by the full diagnosis report
  let aiSynthesizedCount = 0;
  if (healthyProviders.length > 0) {
    try {
      const diagExcerpt = String(input.diagnosisMarkdown || '').slice(0, 4500);
      const routed = await routeAiCall<any>({
        taskType: 'preliminary',
        complexity: 'moderate',
        prompt: `You are SCAVENGER's Self-Upgrade Synthesizer. You have just been fed the app's own self-diagnosis report.
Generate up to 3 valid data-only "scavenger-pack" JSON packages that directly remediate diagnosed research/connector/watchlist/checklist gaps (NO JavaScript or HTML).
Already installed IDs: ${JSON.stringify(Array.from(installedSet).slice(0, 30))}
Diagnosis summary: ${diagnosisSummary}
Report excerpt:
${diagExcerpt}

Return JSON strictly matching:
{
  "packages": [
    {
      "format": "scavenger-pack",
      "packageVersion": 1,
      "id": "lowercase-kebab-id",
      "name": "Human readable name",
      "version": "1.0.0",
      "type": "framework|nlp-ruleset|template|teaching-module|research-connector|ui-customizer|theme",
      "data": { ... }
    }
  ],
  "codeOnlyFindings": [
    { "area": "...", "priority": "high|medium|critical", "reason": "Requires TypeScript/UI/APK source build because..." }
  ]
}
Schemas for data:
- framework: {"title":"...","stages":["..."]}
- nlp-ruleset: {"title":"...","loadedTerms":["..."],"omissionKeywords":["..."]}
- template: {"title":"...","prompt":"..."}
- teaching-module: {"title":"...","lessons":[{"title":"...","objective":"...","steps":["..."]}]}
- research-connector: {"title":"...","endpointUrl":"https://...{query}...","itemsPath":"results","titleField":"title","urlField":"id","textField":"title"}
- theme: {"--bg":"#131722","--fg":"#D1D4DC","--card":"#1E222D","--bd":"#2A2E39","--ac":"#2962FF"}`,
        systemInstruction: 'Return strict JSON only. Never output script or code payloads.',
        requiresJson: true,
      });

      const d = routed.data;
      if (d && Array.isArray(d.packages)) {
        for (const rawPkg of d.packages.slice(0, 3)) {
          const accepted = tryPushPack(
            rawPkg,
            String(rawPkg?.name || 'AI Diagnosis Remediation'),
            'Synthesized by AI from live self-diagnosis report and validated cleanly.'
          );
          if (accepted) aiSynthesizedCount++;
        }
      }
      if (d && Array.isArray(d.codeOnlyFindings)) {
        for (const item of d.codeOnlyFindings.slice(0, 8)) {
          if (item?.area && item?.reason) {
            codeRebuildItems.push({
              area: String(item.area),
              priority: String(item.priority || 'medium'),
              reason: String(item.reason),
            });
          }
        }
      }
    } catch {
      // Fall back cleanly to deterministic synthesis below
    }
  }

  // Stage 2C: Deterministic gap-targeted synthesis for any unhandled report findings
  const needsSourceRepair = checks.some(
    (c) => c.id === 'diag_sources' && c.status !== 'pass'
  );
  if (needsSourceRepair && !installedSet.has('connector-openalex-works')) {
    tryPushPack(
      {
        format: 'scavenger-pack',
        packageVersion: 1,
        id: 'connector-openalex-works',
        name: 'OpenAlex Academic Search Connector',
        version: '1.0.0',
        type: 'research-connector',
        data: {
          title: 'OpenAlex Works API',
          endpointUrl: 'https://api.openalex.org/works?search={query}&per-page=5',
          itemsPath: 'results',
          titleField: 'title',
          urlField: 'id',
          textField: 'title',
          dateField: 'publication_year',
          category: 'academic',
        },
      },
      'Source Corpus & Ingestion',
      'Installed OpenAlex academic HTTPS connector to resolve low source-category coverage.'
    );
  }

  const needsCritiqueOrCounter = checks.some(
    (c) => (c.id === 'diag_counter' || c.id === 'diag_nlp_critique') && c.status !== 'pass'
  );
  if (needsCritiqueOrCounter && !installedSet.has('self-loop-adversarial-verification')) {
    tryPushPack(
      {
        format: 'scavenger-pack',
        packageVersion: 1,
        id: 'self-loop-adversarial-verification',
        name: 'Counter-Evidence & Squeeze Through Audit Protocol',
        version: '1.0.0',
        type: 'framework',
        data: {
          title: 'Post-Diagnosis Counter-Evidence & Squeeze Verification Checklist',
          stages: [
            'Verify verbatim 50+ char quotation naming both entities for each relationship.',
            'Run adversarial denial/disconfirmation search for every primary claim.',
            'Verify all 5 Squeeze Through links individually with separate primary dates.',
            'Confirm alternative explanations and falsification criteria before report approval.',
          ],
        },
      },
      'Evidence Adjudication & Critique',
      'Synthesized structured verification checklist addressing unreviewed counter-evidence or critique gaps.'
    );
  }

  if (!installedSet.has('nlp-narrative-watch-terms')) {
    tryPushPack(
      {
        format: 'scavenger-pack',
        packageVersion: 1,
        id: 'nlp-narrative-watch-terms',
        name: 'Editorial Framing & Omission Watchlist',
        version: '1.0.0',
        type: 'nlp-ruleset',
        data: {
          title: 'Editorial Framing & Omission Watchlist',
          loadedTerms: ['silenced', 'blacklisted', 'propaganda', 'colluded', 'cover-up', 'rigged'],
          omissionKeywords: ['amendment', 'appeal', 'compliance', 'procurement', 'disclosure', 'exemption'],
        },
      },
      'Narrative NLP Framing Watchlist',
      'Added rhetorical framing & statutory omission terms to inspect document coverage.'
    );
  }

  if (latestState.universityLibrary.length > 0 && !installedSet.has(`auto-uni-teach-${latestState.userProfile.preferredAcademicLevel}`)) {
    const topUni = latestState.universityLibrary[0];
    tryPushPack(
      {
        format: 'scavenger-pack',
        packageVersion: 1,
        id: `auto-uni-teach-${latestState.userProfile.preferredAcademicLevel}`,
        name: `Ingested Methodology Drill (${latestState.userProfile.preferredAcademicLevel})`,
        version: `1.0.${latestState.cyclesCompleted + 1}`,
        type: 'teaching-module',
        data: {
          title: `Methodology Study Module — ${topUni.title.slice(0, 60)}`,
          lessons: [
            {
              title: topUni.title.slice(0, 72),
              objective: 'Apply scholarly verification criteria directly inside SCAVENGER.',
              steps: topUni.extractedConcepts.slice(0, 3).map((c) => `${c.term}: ${c.definition.slice(0, 140)}`),
            },
          ],
          practicePrompts: latestState.universityLibrary.flatMap((m) => m.practiceQuestions).slice(0, 3),
        },
      },
      'University Methodology Ingestion',
      `Built practice drill from ${latestState.universityLibrary.length} ingested scholarly works.`
    );
  }

  // Stage 2D: Intent-aware classification of custom specs
  for (const sp of customSpecs) {
    const classification = classifyUpgradeIntent({
      id: sp.id,
      area: sp.moduleArea,
      type: sp.issueType,
      observed: sp.observed,
      expected: sp.expected,
    });

    if (!classification.installable) {
      if (!codeRebuildItems.some((x) => x.area === sp.moduleArea)) {
        codeRebuildItems.push({
          area: sp.moduleArea,
          priority: sp.priority,
          reason: `${classification.reason} (${classification.moduleType} · confidence ${classification.confidence}): ${sp.expected}`,
        });
      }
      continue;
    }

    if (classification.moduleType === 'research-connector') {
      const httpsMatch = (sp.expected + ' ' + sp.observed).match(/https:\/\/[^\s"'<>]+/i);
      if (httpsMatch) {
        tryPushPack(
          {
            format: 'scavenger-pack',
            packageVersion: 1,
            id: `spec-conn-${sp.id.slice(-8).toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom'}`,
            name: `${sp.moduleArea} Connector`,
            version: '1.0.0',
            type: 'research-connector',
            data: {
              title: `${sp.moduleArea} Feed`,
              endpointUrl: httpsMatch[0].includes('{query}') ? httpsMatch[0] : `${httpsMatch[0]}${httpsMatch[0].includes('?') ? '&' : '?'}q={query}`,
              itemsPath: 'results',
              titleField: 'title',
              urlField: 'url',
              textField: 'title',
            },
          },
          sp.moduleArea,
          `Converted spec "${sp.moduleArea}" into validated HTTPS research connector pack.`
        );
        continue;
      }
    }

    if (classification.moduleType === 'nlp-ruleset') {
      const candidateTerms = sp.expected
        .split(/[,;\n]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 3 && t.length <= 40)
        .slice(0, 12);
      tryPushPack(
        {
          format: 'scavenger-pack',
          packageVersion: 1,
          id: `spec-nlp-${sp.id.slice(-8).toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom'}`,
          name: `${sp.moduleArea} NLP Ruleset`,
          version: '1.0.0',
          type: 'nlp-ruleset',
          data: {
            title: `${sp.moduleArea} Watchlist`,
            loadedTerms: candidateTerms.length ? candidateTerms : ['omission', 'discrepancy', 'unverified'],
            omissionKeywords: ['disclosure', 'amendment', 'exemption'],
          },
        },
        sp.moduleArea,
        `Synthesized NLP watchlist pack for "${sp.moduleArea}" (${classification.reason}).`
      );
      continue;
    }

    if (classification.moduleType === 'framework' || classification.moduleType === 'guided-workflow') {
      tryPushPack(
        {
          format: 'scavenger-pack',
          packageVersion: 1,
          id: `spec-fw-${sp.id.slice(-8).toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom'}`,
          name: `${sp.moduleArea} Protocol`,
          version: '1.0.0',
          type: 'framework',
          data: {
            title: `${sp.moduleArea}: Self-Synthesized Verification Protocol`,
            stages: [
              `Target Gap: ${sp.observed.slice(0, 200)}`,
              `Target Outcome: ${sp.expected.slice(0, 200)}`,
              `Acceptance Standard: ${(sp.acceptanceCriteria || 'Verify against primary records and record counter-evidence.').slice(0, 200)}`,
            ],
          },
        },
        sp.moduleArea,
        `Generated declarative verification protocol from logged spec "${sp.moduleArea}".`
      );
      continue;
    }

    if (!codeRebuildItems.some((x) => x.area === sp.moduleArea)) {
      codeRebuildItems.push({
        area: sp.moduleArea,
        priority: sp.priority,
        reason: `${classification.reason} (${classification.moduleType}): ${sp.expected}`,
      });
    }
  }

  // Stage 3: Persist synthesized packs & record closed-loop completion
  for (const p of synthesizedPacks) {
    latestState.synthesizedPacks = [p, ...latestState.synthesizedPacks.filter((x) => x.id !== p.id)].slice(0, 20);
  }
  latestState.cyclesCompleted += 1;
  latestState.lastEvolutionAt = executedAt;
  const loopSummary = `Self-Upgrade Loop #${latestState.cyclesCompleted}: diagnosed (${diagnosisSummary}), ingested ${academicMaterialsAdded} scholarly paper(s), synthesized & validated ${synthesizedPacks.length} JSON pack(s), flagged ${codeRebuildItems.length} code-rebuild item(s).`;
  latestState.cycleHistory.unshift({
    id: 'cyc_' + Date.now().toString(36),
    at: executedAt,
    trigger: 'manual',
    elapsedMinutesSinceLast: 0,
    summary: loopSummary,
    gapsDetected: checks.filter((c) => c.status !== 'pass').map((c) => `${c.area}: ${c.summary}`),
    universityItemsAdded: academicMaterialsAdded,
    packsSynthesized: synthesizedPacks.length,
    aiUsed: aiSynthesizedCount > 0,
  });
  latestState.cycleHistory = latestState.cycleHistory.slice(0, 40);
  latestState.nervousBus.unshift({
    id: 'bus_' + Date.now().toString(36),
    at: executedAt,
    fromModule: 'self_upgrade_loop',
    toModule: 'upgrade_studio',
    kind: 'evolution.cycle',
    summary: loopSummary,
  });
  latestState.nervousBus = latestState.nervousBus.slice(0, 150);
  await saveEvolutionState(latestState);

  const reportMarkdown = [
    '# SCAVENGER — Closed-Loop Self-Diagnosis & Upgrade Execution Report',
    `**Executed At:** ${executedAt}`,
    `**Active Case:** ${input.activeCaseTitle || 'Workspace'} (${vaultCases.length} vault case(s))`,
    `**Diagnosis Fed In:** ${diagnosisSummary}`,
    '',
    '## 1. Material & Upgrades Synthesized and Ingested Live',
    `- **Scholarly Reference Items Ingested:** ${academicMaterialsAdded}`,
    `- **Declarative JSON Packs Validated & Ready/Installed (${synthesizedPacks.length}):**`,
    ...(autoUpgradedItems.length
      ? autoUpgradedItems.map(
          (i, idx) => `${idx + 1}. **${i.packName}** (\`${i.packId}\`, \`${i.type}\`) — ${i.detail}`
        )
      : ['- No new declarative packs were required; installed modules already cover declarative checks.']),
    '',
    '## 2. Items Requiring Code Build / APK Rebuild (Safety Boundary)',
    ...(codeRebuildItems.length
      ? codeRebuildItems.map(
          (c, idx) => `${idx + 1}. **[${c.priority.toUpperCase()}] ${c.area}** — ${c.reason}`
        )
      : ['- No code-level rebuild items queued.']),
    '',
    '## 3. Original Diagnosis Brief Fed Into Loop',
    String(input.diagnosisMarkdown || '').trim(),
  ].join('\n');

  return {
    executedAt,
    diagnosisSummary,
    reportMarkdown,
    synthesizedPacks,
    autoUpgradedItems,
    codeRebuildItems,
    academicMaterialsAdded,
    aiSynthesizedCount,
    state: latestState,
  };
}






