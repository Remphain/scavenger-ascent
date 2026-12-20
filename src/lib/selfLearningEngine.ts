import {
  fetchEvolutionStateApi,
  pushBusEventApi,
  recordUserSignalApi,
  runEvolutionCycleApi,
  runSelfUpgradeLoopApi,
  seekUniversityApi,
  translateMaterialApi,
  updateEvolutionConfigApi,
  type AcademicLevel,
  type NervousBusEvent,
  type SelfEvolutionCycleRecord,
  type SelfUpgradeLoopResponse,
  type ServerEvolutionState,
  type UniversityMaterial,
  type UserAdaptiveProfile,
} from './api.ts';
import { computePubKey, uid } from './scav.ts';
import { runAutonomousCurriculumSync } from './autonomousCurriculumEngine.ts';
import { validateDeclarativePack, type DeclarativePack } from './declarativePacks.ts';

export const SELF_EVOLUTION_STORAGE_KEY = 'scav_self_evolution_v1';
export const WIT_HANDOFF_CLAIM_KEY = 'scav_wit_pending_claim_v1';

const DEFAULT_LOCAL_STATE: ServerEvolutionState = {
  version: 1,
  autoEvolutionEnabled: true,
  intervalMinutes: 10,
  lastEvolutionAt: null,
  schedulerActive: true,
  cyclesCompleted: 0,
  prSystem: {
    philosophy: 'Public Relations Systems Theory (Grunig & Hunt / Cutlip-Center-Broom)',
    closedEpistemicCore: {
      status: 'locked_homeostasis',
      invariants: [
        'Verbatim 50+ character quotes naming both entities required for every extracted edge.',
        'Evidence grades (1-7) remain strictly mechanical indicators, never truth probabilities.',
        'Unreviewed counter-evidence blocks any edge approval.',
        'Raw source documents and original languages stay immutable; translations live in separate records.',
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
    transparencyNote:
      'Adapts OS, reading register, and academic depth solely from observed tool usage and study topics — never from personal demographics.',
  },
  universityLibrary: [],
  synthesizedPacks: [],
  nervousBus: [],
  cycleHistory: [],
};

export function loadLocalEvolutionState(): ServerEvolutionState {
  try {
    const raw = localStorage.getItem(SELF_EVOLUTION_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_LOCAL_STATE);
    const parsed = JSON.parse(raw) as Partial<ServerEvolutionState>;
    return {
      ...DEFAULT_LOCAL_STATE,
      ...parsed,
      prSystem: DEFAULT_LOCAL_STATE.prSystem,
      userProfile: {
        ...DEFAULT_LOCAL_STATE.userProfile,
        ...(parsed.userProfile || {}),
      },
      universityLibrary: Array.isArray(parsed.universityLibrary) ? parsed.universityLibrary : [],
      synthesizedPacks: Array.isArray(parsed.synthesizedPacks) ? parsed.synthesizedPacks : [],
      nervousBus: Array.isArray(parsed.nervousBus) ? parsed.nervousBus : [],
      cycleHistory: Array.isArray(parsed.cycleHistory) ? parsed.cycleHistory : [],
    };
  } catch {
    return structuredClone(DEFAULT_LOCAL_STATE);
  }
}

export function saveLocalEvolutionState(state: ServerEvolutionState): void {
  try {
    localStorage.setItem(SELF_EVOLUTION_STORAGE_KEY, JSON.stringify(state));
    if (Array.isArray(state.universityLibrary) && state.universityLibrary.length > 0) {
      runAutonomousCurriculumSync({ papers: state.universityLibrary });
    }
    window.dispatchEvent(new CustomEvent('scav-evolution-updated', { detail: state }));
  } catch {
    // Ignore storage quota restrictions
  }
}

export async function syncOrLoadEvolutionState(): Promise<ServerEvolutionState> {
  const local = loadLocalEvolutionState();
  try {
    const remote = await fetchEvolutionStateApi();
    // Merge remote with local if local has newer items offline
    const libMap = new Map<string, UniversityMaterial>();
    for (const item of [...remote.universityLibrary, ...local.universityLibrary]) {
      if (!libMap.has(item.id)) libMap.set(item.id, item);
    }
    const merged: ServerEvolutionState = {
      ...remote,
      universityLibrary: Array.from(libMap.values()).slice(0, 120),
      nervousBus: remote.nervousBus.length >= local.nervousBus.length ? remote.nervousBus : local.nervousBus,
    };
    saveLocalEvolutionState(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function emitModuleBusEvent(
  event: Omit<NervousBusEvent, 'id' | 'at'>
): Promise<ServerEvolutionState> {
  const local = loadLocalEvolutionState();
  const nextEvent: NervousBusEvent = {
    ...event,
    id: 'bus_' + uid(),
    at: new Date().toISOString(),
  };
  local.nervousBus = [nextEvent, ...local.nervousBus].slice(0, 150);
  saveLocalEvolutionState(local);

  try {
    const res = await pushBusEventApi(event);
    saveLocalEvolutionState(res.state);
    return res.state;
  } catch {
    return local;
  }
}

export async function recordUserLearningSignal(
  kind: 'tab' | 'os' | 'topic' | 'language' | 'register' | 'academic_level',
  value: string
): Promise<ServerEvolutionState> {
  const clean = value.trim();
  const local = loadLocalEvolutionState();
  if (!clean) return local;

  const up = local.userProfile;
  if (kind === 'tab') {
    up.tabVisits[clean] = (up.tabVisits[clean] || 0) + 1;
    if (up.autoConfigureEnabled) {
      if (clean === 'globe' || clean === 'narrative' || clean === 'picture_finder') up.preferredOS = 'ascent';
      else if (clean === 'chronology' || clean === 'audio') up.preferredOS = 'panoptic';
      else if (clean === 'sources') up.preferredOS = 'forager';
      else if (clean === 'evidence' || clean === 'wit') up.preferredOS = 'scav';
    }
  } else if (kind === 'os' && ['unified', 'scav', 'ascent', 'panoptic', 'forager'].includes(clean)) {
    up.preferredOS = clean as UserAdaptiveProfile['preferredOS'];
  } else if (kind === 'language') {
    up.preferredLanguage = clean;
  } else if (kind === 'register' && ['simple', 'standard', 'professional', 'academic'].includes(clean)) {
    up.readingRegister = clean as UserAdaptiveProfile['readingRegister'];
  } else if (kind === 'academic_level' && ['undergraduate', 'honours', 'masters', 'doctoral'].includes(clean)) {
    up.preferredAcademicLevel = clean as AcademicLevel;
  } else if (kind === 'topic') {
    const hit = up.topTopics.find((t) => t.topic.toLowerCase() === clean.toLowerCase());
    if (hit) {
      hit.count += 1;
      hit.lastSeenAt = new Date().toISOString();
    } else {
      up.topTopics.unshift({ topic: clean.slice(0, 100), count: 1, lastSeenAt: new Date().toISOString() });
    }
    up.topTopics = up.topTopics.sort((a, b) => b.count - a.count).slice(0, 15);
  }
  up.recentSignals = [
    { at: new Date().toISOString(), kind, detail: clean.slice(0, 80) },
    ...up.recentSignals,
  ].slice(0, 30);
  saveLocalEvolutionState(local);

  try {
    const res = await recordUserSignalApi({ kind, value: clean });
    saveLocalEvolutionState(res.state);
    return res.state;
  } catch {
    return local;
  }
}

function reconstructAbstract(inverted?: Record<string, number[]>): string {
  if (!inverted || typeof inverted !== 'object') return '';
  const words: string[] = [];
  for (const [w, pos] of Object.entries(inverted)) {
    if (!Array.isArray(pos)) continue;
    for (const i of pos) {
      if (i >= 0 && i < 1200) words[i] = w;
    }
  }
  return words.filter(Boolean).join(' ').trim();
}

function extractClientConcepts(text: string, query: string) {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);
  const stop = new Set(['their', 'there', 'which', 'about', 'would', 'study', 'research', 'analysis', 'between', 'these']);
  const counts = new Map<string, number>();
  for (const raw of text.match(/\b[A-Za-z][A-Za-z-]{5,}\b/g) || []) {
    const low = raw.toLowerCase();
    if (!stop.has(low)) counts.set(raw, (counts.get(raw) || 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w);
  if (top.length === 0 && query) top.push(query);
  return top.map((term) => ({
    term: term.charAt(0).toUpperCase() + term.slice(1),
    definition:
      (sentences.find((s) => s.toLowerCase().includes(term.toLowerCase())) ||
        sentences[0] ||
        `Analytical concept linked to ${query}.`
      ).slice(0, 240),
  }));
}

export async function seekUniversityClientSide(
  query: string,
  level: AcademicLevel = 'undergraduate'
): Promise<{ ingested: UniversityMaterial[]; errors: string[] }> {
  const q = query.trim();
  const ingested: UniversityMaterial[] = [];
  const errors: string[] = [];

  await Promise.allSettled([
    (async () => {
      const res = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=3`);
      if (!res.ok) throw new Error(`OpenAlex ${res.status}`);
      const json = await res.json();
      for (const w of json?.results || []) {
        const abs = reconstructAbstract(w.abstract_inverted_index) || w.title || '';
        if (!w.title || abs.length < 25) continue;
        const concepts = extractClientConcepts(abs, q);
        ingested.push({
          id: 'uni_' + uid(),
          title: String(w.title),
          authors: (w.authorships || []).slice(0, 3).map((a: any) => a?.author?.display_name).filter(Boolean),
          year: String(w.publication_year || 'n.d.'),
          venue: String(w.primary_location?.source?.display_name || 'OpenAlex'),
          url: String(w.doi || w.id || ''),
          doi: w.doi ? String(w.doi) : undefined,
          provider: 'OpenAlex',
          level,
          originalLanguage: 'English',
          abstractText: abs,
          extractedConcepts: concepts,
          practiceQuestions: concepts.slice(0, 2).map((c) => ({
            id: 'uq_' + uid(),
            question: `[${level.toUpperCase()}] What does "${c.term}" establish in "${String(w.title).slice(0, 50)}"?`,
            rubricPoints: [c.definition],
            correct: c.definition,
            distractors: [
              'It automatically proves intent without primary evidence.',
              'It replaces counter-evidence adjudication.',
              'It turns secondary headlines into primary sources.',
            ],
            explanation: `Grounded in ${String(w.title)}.`,
          })),
          sha256: computePubKey({ title: w.title, url: w.doi || w.id || '' }),
          ingestedAt: new Date().toISOString(),
        });
      }
    })().catch((e) => errors.push(String(e))),
    (async () => {
      const res = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          q
        )}&gsrlimit=2&prop=extracts&explaintext=1&exchars=2400&format=json&origin=*`
      );
      if (!res.ok) throw new Error(`Wikipedia ${res.status}`);
      const json = await res.json();
      for (const p of Object.values(json?.query?.pages || {}) as any[]) {
        if (!p.title || !p.extract) continue;
        const abs = String(p.extract).slice(0, 1600);
        const concepts = extractClientConcepts(abs, q);
        ingested.push({
          id: 'uni_' + uid(),
          title: String(p.title),
          authors: ['Wikipedia Contributors'],
          year: new Date().getFullYear().toString(),
          venue: 'Wikipedia Reference',
          url: `https://en.wikipedia.org/?curid=${p.pageid}`,
          provider: 'Wikipedia',
          level,
          originalLanguage: 'English',
          abstractText: abs,
          extractedConcepts: concepts,
          practiceQuestions: [],
          sha256: computePubKey({ title: p.title, url: `https://en.wikipedia.org/?curid=${p.pageid}` }),
          ingestedAt: new Date().toISOString(),
        });
      }
    })().catch((e) => errors.push(String(e))),
  ]);

  return { ingested, errors };
}

export async function seekUniversityMaterialsUnified(params: {
  query: string;
  level: AcademicLevel;
  targetLanguage: string;
}): Promise<{ ingested: UniversityMaterial[]; errors: string[]; state: ServerEvolutionState }> {
  try {
    const res = await seekUniversityApi(params);
    saveLocalEvolutionState(res.state);
    return res;
  } catch {
    const fallback = await seekUniversityClientSide(params.query, params.level);
    const local = loadLocalEvolutionState();
    const existing = new Set(local.universityLibrary.map((u) => u.title.toLowerCase()));
    const added = fallback.ingested.filter((u) => !existing.has(u.title.toLowerCase()));
    local.universityLibrary = [...added, ...local.universityLibrary].slice(0, 120);
    if (added.length > 0) {
      local.nervousBus = [
        {
          id: 'bus_' + uid(),
          at: new Date().toISOString(),
          fromModule: 'university_seeker',
          toModule: 'learning_and_coach',
          kind: 'university.ingested' as const,
          summary: `[Client Direct] Ingested ${added.length} ${params.level} source(s) for "${params.query}".`,
        },
        ...local.nervousBus,
      ].slice(0, 150);
    }
    saveLocalEvolutionState(local);
    return { ingested: added, errors: fallback.errors, state: local };
  }
}

export async function translateMaterialUnified(params: {
  text: string;
  targetLanguage: string;
  title?: string;
  materialId?: string;
}): Promise<{
  translatedText: string;
  detectedLanguage: string;
  notes: string[];
  method: string;
  state: ServerEvolutionState;
}> {
  try {
    const res = await translateMaterialApi(params);
    const nextState = res.state || (await syncOrLoadEvolutionState());
    saveLocalEvolutionState(nextState);
    return {
      translatedText: res.translatedText,
      detectedLanguage: res.detectedLanguage,
      notes: res.notes,
      method: res.method,
      state: nextState,
    };
  } catch {
    const local = loadLocalEvolutionState();
    const fallbackText =
      params.targetLanguage.toLowerCase() === 'english'
        ? params.text
        : `[Translation to ${params.targetLanguage} queued for AI verification — original scholarly source preserved intact inside Closed Epistemic Core]\n\nOriginal:\n${params.text.slice(0, 1200)}`;
    if (params.materialId) {
      const hit = local.universityLibrary.find((m) => m.id === params.materialId);
      if (hit) {
        hit.translatedLanguage = params.targetLanguage;
        hit.translatedText = fallbackText;
        hit.translationNote = 'Original text preserved untouched.';
      }
    }
    saveLocalEvolutionState(local);
    return {
      translatedText: fallbackText,
      detectedLanguage: 'Preserved',
      notes: ['Original scholarly source preserved untouched.'],
      method: 'offline-safe-preservation',
      state: local,
    };
  }
}

export async function runAutonomousEvolutionUnified(
  trigger: 'manual' | 'catchup' = 'manual'
): Promise<{ cycle: SelfEvolutionCycleRecord; state: ServerEvolutionState }> {
  try {
    const res = await runEvolutionCycleApi(trigger);
    saveLocalEvolutionState(res.state);
    return res;
  } catch {
    const local = loadLocalEvolutionState();
    const now = Date.now();
    const lastMs = local.lastEvolutionAt ? Date.parse(local.lastEvolutionAt) : 0;
    const elapsed = lastMs ? Math.max(0, Math.round((now - lastMs) / 60000)) : 0;
    const seed = local.userProfile.topTopics[0]?.topic || 'investigative source verification methodology';
    const fb = await seekUniversityClientSide(seed, local.userProfile.preferredAcademicLevel);
    const existing = new Set(local.universityLibrary.map((u) => u.title.toLowerCase()));
    const added = fb.ingested.filter((u) => !existing.has(u.title.toLowerCase()));
    local.universityLibrary = [...added, ...local.universityLibrary].slice(0, 120);

    let packsSynthesized = 0;
    if (local.universityLibrary.length > 0) {
      const latest = local.universityLibrary[0];
      const pack: DeclarativePack = {
        format: 'scavenger-pack',
        packageVersion: 1,
        id: `auto-uni-teach-${local.userProfile.preferredAcademicLevel}`,
        name: `Autonomous University Drill (${local.userProfile.preferredAcademicLevel})`,
        version: `1.0.${local.cyclesCompleted + 1}`,
        type: 'teaching-module',
        enabled: true,
        installedAt: new Date().toISOString(),
        data: {
          title: `Self-Taught University Curriculum — ${local.userProfile.preferredAcademicLevel.toUpperCase()}`,
          subtitle: `Built offline/client-side from ${local.universityLibrary.length} ingested works.`,
          lessons: [
            {
              title: latest.title.slice(0, 70),
              objective: `Review ${latest.extractedConcepts.map((c) => c.term).join(', ') || 'primary criteria'}.`,
              steps: latest.extractedConcepts.map((c) => `${c.term}: ${c.definition.slice(0, 130)}`),
              whyItMatters: `Grounded in ${latest.venue}.`,
              tab: 'upgrades',
            },
          ],
          practicePrompts: local.universityLibrary.flatMap((m) => m.practiceQuestions).slice(0, 4),
        },
      };
      try {
        validateDeclarativePack(pack);
        local.synthesizedPacks = [pack, ...local.synthesizedPacks.filter((p) => p.id !== pack.id)].slice(0, 20);
        packsSynthesized = 1;
      } catch {}
    }

    const cycle: SelfEvolutionCycleRecord = {
      id: 'cyc_' + uid(),
      at: new Date().toISOString(),
      trigger,
      elapsedMinutesSinceLast: elapsed,
      summary: `[Local Catch-Up] ${added.length} scholarly item(s) ingested · ${packsSynthesized} safe JSON pack built.`,
      gapsDetected: added.length === 0 ? ['No new offline academic deltas available.'] : [],
      universityItemsAdded: added.length,
      packsSynthesized,
      aiUsed: false,
    };
    local.lastEvolutionAt = cycle.at;
    local.cyclesCompleted += 1;
    local.cycleHistory = [cycle, ...local.cycleHistory].slice(0, 40);
    local.nervousBus = [
      {
        id: 'bus_' + uid(),
        at: cycle.at,
        fromModule: 'self_evolution',
        toModule: 'all_modules',
        kind: 'evolution.cycle' as const,
        summary: cycle.summary,
      },
      ...local.nervousBus,
    ].slice(0, 150);
    saveLocalEvolutionState(local);
    return { cycle, state: local };
  }
}

export async function updateEvolutionConfigUnified(patch: {
  autoEvolutionEnabled?: boolean;
  autoConfigureEnabled?: boolean;
  resetLearnedProfile?: boolean;
  preferredOS?: UserAdaptiveProfile['preferredOS'];
  readingRegister?: UserAdaptiveProfile['readingRegister'];
  preferredLanguage?: string;
  preferredAcademicLevel?: AcademicLevel;
}): Promise<ServerEvolutionState> {
  try {
    const res = await updateEvolutionConfigApi(patch);
    saveLocalEvolutionState(res.state);
    return res.state;
  } catch {
    const local = loadLocalEvolutionState();
    if (typeof patch.autoEvolutionEnabled === 'boolean') local.autoEvolutionEnabled = patch.autoEvolutionEnabled;
    if (typeof patch.autoConfigureEnabled === 'boolean') local.userProfile.autoConfigureEnabled = patch.autoConfigureEnabled;
    if (patch.resetLearnedProfile) {
      local.userProfile = {
        ...local.userProfile,
        preferredOS: 'unified',
        readingRegister: 'standard',
        preferredLanguage: 'English',
        preferredAcademicLevel: 'undergraduate',
        topTopics: [],
        tabVisits: {},
        recentSignals: [],
      };
    }
    if (patch.preferredOS) local.userProfile.preferredOS = patch.preferredOS;
    if (patch.readingRegister) local.userProfile.readingRegister = patch.readingRegister;
    if (patch.preferredLanguage) local.userProfile.preferredLanguage = patch.preferredLanguage;
    if (patch.preferredAcademicLevel) local.userProfile.preferredAcademicLevel = patch.preferredAcademicLevel;
    saveLocalEvolutionState(local);
    return local;
  }
}

export async function runElapsedGapCatchUp(): Promise<ServerEvolutionState> {
  const state = await syncOrLoadEvolutionState();
  if (!state.autoEvolutionEnabled) return state;
  const lastMs = state.lastEvolutionAt ? Date.parse(state.lastEvolutionAt) : 0;
  const overdue = !lastMs || Date.now() - lastMs >= state.intervalMinutes * 60_000;
  if (overdue) {
    const res = await runAutonomousEvolutionUnified('catchup');
    return res.state;
  }
  return state;
}

export function startClientIdleEvolutionTicker(onUpdate?: (s: ServerEvolutionState) => void): () => void {
  const timer = window.setInterval(() => {
    const cur = loadLocalEvolutionState();
    if (!cur.autoEvolutionEnabled) return;
    const lastMs = cur.lastEvolutionAt ? Date.parse(cur.lastEvolutionAt) : 0;
    if (!lastMs || Date.now() - lastMs >= cur.intervalMinutes * 60_000) {
      void runAutonomousEvolutionUnified('catchup')
        .then((res) => onUpdate?.(res.state))
        .catch(() => {});
    }
  }, 120_000);

  return () => window.clearInterval(timer);
}

export async function runClosedLoopSelfUpgradeUnified(input: {
  diagnosisMarkdown: string;
  checks: any[];
  customSpecs: any[];
  installedPackIds: string[];
  activeCaseTitle?: string;
  activeCaseQuestion?: string;
}): Promise<SelfUpgradeLoopResponse> {
  try {
    const res = await runSelfUpgradeLoopApi(input);
    saveLocalEvolutionState(res.state);
    return res;
  } catch {
    // Full offline / standalone fallback so the closed loop always runs cleanly
    const executedAt = new Date().toISOString();
    const local = loadLocalEvolutionState();
    const installedSet = new Set(input.installedPackIds || []);
    const checks = Array.isArray(input.checks) ? input.checks : [];
    const customSpecs = Array.isArray(input.customSpecs) ? input.customSpecs : [];
    const synthesizedPacks: DeclarativePack[] = [];
    const autoUpgradedItems: SelfUpgradeLoopResponse['autoUpgradedItems'] = [];
    const codeRebuildItems: SelfUpgradeLoopResponse['codeRebuildItems'] = [];

    const querySeed =
      String(input.activeCaseQuestion || '').trim().slice(0, 90) ||
      customSpecs[0]?.moduleArea ||
      local.userProfile.topTopics[0]?.topic ||
      'investigative source verification methodology';

    let academicMaterialsAdded = 0;
    try {
      const uni = await seekUniversityClientSide(querySeed, local.userProfile.preferredAcademicLevel);
      const seen = new Set(local.universityLibrary.map((u) => u.title.toLowerCase()));
      const added = uni.ingested.filter((u) => !seen.has(u.title.toLowerCase()));
      local.universityLibrary = [...added, ...local.universityLibrary].slice(0, 120);
      academicMaterialsAdded = added.length;
    } catch {}

    const pushValid = (raw: unknown, area: string, detail: string) => {
      try {
        const valid = validateDeclarativePack(raw);
        const pack: DeclarativePack = { ...valid, enabled: true, installedAt: executedAt };
        if (!synthesizedPacks.some((p) => p.id === pack.id)) {
          synthesizedPacks.push(pack);
          autoUpgradedItems.push({ area, packId: pack.id, packName: pack.name, type: pack.type, detail });
        }
      } catch {}
    };

    if (!installedSet.has('connector-openalex-works')) {
      pushValid(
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
        'Generated OpenAlex academic connector for multi-category sourcing.'
      );
    }

    if (!installedSet.has('self-loop-adversarial-verification')) {
      pushValid(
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
        'Synthesized structured verification checklist addressing counter-evidence & Squeeze Through gaps.'
      );
    }

    if (!installedSet.has('nlp-narrative-watch-terms')) {
      pushValid(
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
        'Added editorial framing & omission vocabulary watchlist.'
      );
    }

    for (const sp of customSpecs) {
      const hay = `${sp.moduleArea} ${sp.observed} ${sp.expected}`.toLowerCase();
      if (/watchlist|wordlist|keyword|framing|term|checklist|framework|rubric|prompt/.test(hay)) {
        pushValid(
          {
            format: 'scavenger-pack',
            packageVersion: 1,
            id: `spec-fw-${String(sp.id || '').slice(-8).toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom'}`,
            name: `${sp.moduleArea} Protocol`,
            version: '1.0.0',
            type: 'framework',
            data: {
              title: `${sp.moduleArea}: Self-Synthesized Protocol`,
              stages: [
                `Gap: ${String(sp.observed || '').slice(0, 200)}`,
                `Target: ${String(sp.expected || '').slice(0, 200)}`,
              ],
            },
          },
          sp.moduleArea,
          `Synthesized declarative protocol from spec "${sp.moduleArea}".`
        );
      } else {
        codeRebuildItems.push({
          area: sp.moduleArea,
          priority: sp.priority,
          reason: `Requires source code / APK UI build: ${sp.expected}`,
        });
      }
    }

    for (const p of synthesizedPacks) {
      local.synthesizedPacks = [p, ...local.synthesizedPacks.filter((x) => x.id !== p.id)].slice(0, 20);
    }
    local.cyclesCompleted += 1;
    local.lastEvolutionAt = executedAt;
    const diagnosisSummary = `${checks.filter((c) => c.status === 'pass').length} pass · ${checks.filter((c) => c.status !== 'pass').length} warning/issue · ${customSpecs.length} logged spec(s)`;
    const summary = `[Local Loop #${local.cyclesCompleted}] Fed diagnosis (${diagnosisSummary}), ingested ${academicMaterialsAdded} paper(s), synthesized ${synthesizedPacks.length} JSON pack(s).`;
    local.cycleHistory.unshift({
      id: 'cyc_' + uid(),
      at: executedAt,
      trigger: 'manual',
      elapsedMinutesSinceLast: 0,
      summary,
      gapsDetected: checks.filter((c) => c.status !== 'pass').map((c) => `${c.area}: ${c.summary}`),
      universityItemsAdded: academicMaterialsAdded,
      packsSynthesized: synthesizedPacks.length,
      aiUsed: false,
    });
    local.cycleHistory = local.cycleHistory.slice(0, 40);
    local.nervousBus.unshift({
      id: 'bus_' + uid(),
      at: executedAt,
      fromModule: 'self_upgrade_loop',
      toModule: 'upgrade_studio',
      kind: 'evolution.cycle',
      summary,
    });
    local.nervousBus = local.nervousBus.slice(0, 150);
    saveLocalEvolutionState(local);

    const reportMarkdown = [
      '# SCAVENGER — Closed-Loop Self-Diagnosis & Upgrade Execution Report',
      `**Executed At:** ${executedAt}`,
      `**Diagnosis Fed In:** ${diagnosisSummary}`,
      '',
      '## 1. Synthesized & Ingested Upgrades',
      ...autoUpgradedItems.map((i, idx) => `${idx + 1}. **${i.packName}** (${i.type}) — ${i.detail}`),
      '',
      '## 2. Items Requiring Code Build / APK Rebuild',
      ...(codeRebuildItems.length
        ? codeRebuildItems.map((c, idx) => `${idx + 1}. [${c.priority.toUpperCase()}] ${c.area} — ${c.reason}`)
        : ['- None flagged.']),
      '',
      '## 3. Original Diagnosis Brief',
      input.diagnosisMarkdown,
    ].join('\n');

    return {
      executedAt,
      diagnosisSummary,
      reportMarkdown,
      synthesizedPacks,
      autoUpgradedItems,
      codeRebuildItems,
      academicMaterialsAdded,
      aiSynthesizedCount: 0,
      state: local,
    };
  }
}

