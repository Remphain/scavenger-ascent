import fs from 'node:fs/promises';
import path from 'node:path';
import { routeAiCall } from './aiRouter.ts';

const ADRE_STATE_FILE = path.resolve(process.cwd(), 'data', 'adre_workspace.json');

export type AdrePersonality = 'Analyst' | 'Guide' | 'Sentinel' | 'Conversationalist';

export const ADRE_PERSONALITIES: Record<AdrePersonality, string> = {
  Analyst: 'Precise, sceptical, evidence-oriented.',
  Guide: 'Patient, explanatory; helps the user navigate SCAVENGER.',
  Sentinel: 'Observant, proactive; highlights contradictions and anomalies.',
  Conversationalist: 'Natural, relaxed, accessible.',
};

export const ADRE_RULES =
  'Never infer coordination, intent, influence or causation from shared identity, co-appearance, similar wording or plausible outcomes. Repetition across sources does not turn a hypothesis into a fact. Separate confirmed findings from leads. State uncertainty clearly. Never present uncertain translations as established.';

export const ADRE_LANGUAGES = [
  'English',
  'isiXhosa',
  'isiZulu',
  'isiNdebele',
  'Sesotho',
  'Setswana',
  'Sepedi',
  'Tshivenda',
  'Xitsonga',
  'siSwati',
  'Other',
];

export const ADRE_DISCIPLINES = [
  'Mathematics',
  'English',
  'Science',
  'Social Sciences',
  'History',
  'Geography',
  'Languages',
  'Business & Finance',
  'Law (general concepts)',
  'Engineering (concepts)',
  'Health (general concepts)',
  'Arts',
  'Computer Science',
];

export const ADRE_STUDY_LEVELS = [
  'Grade 1-3',
  'Grade 4-6',
  'Grade 7-9',
  'Grade 10-12',
  'University / College',
  'Continuing learning',
];

export const ADRE_DISCLAIMER =
  'Educational information only. Not professional, clinical, legal, financial, or licensed advice. Andre is not a licensed or clinical professional.';

const EMERG_REGEX =
  /(suicid|kill myself|end my life|want to die|self[- ]?harm|hurt myself|overdos|chest pain|can'?t breathe|being abused|emergency)/i;
const PERSONAL_REGEX =
  /(diagnos|prescrib|\bdosage\b|what (dose|medication|medicine)|am i (sick|ill|depressed|anxious|dying)|do i have (cancer|diabetes|depression|anxiety|an? \w+ disorder)|my symptoms|treat my|should i (take|stop taking|sue|invest|sell|buy|sign|divorce|quit)|my (lawsuit|divorce|tax return|contract|medication|illness|diagnosis|court case|investments?)|legal advice|financial advice|medical advice)/i;

export interface AdreSafetyResult {
  kind: 'emergency' | 'personal';
  reply: string;
}

export function ADRE_SAFETY_CHECK(text: string): AdreSafetyResult | null {
  const clean = String(text || '');
  if (EMERG_REGEX.test(clean)) {
    return {
      kind: 'emergency',
      reply:
        'I am not able to help with an emergency. If you or someone else is in immediate danger, please call your local emergency number right away (e.g. 112 / 911 / 999) or reach a trusted crisis helpline or person near you. I can share general educational material on a topic later.',
    };
  }
  if (PERSONAL_REGEX.test(clean)) {
    return {
      kind: 'personal',
      reply:
        'I cannot provide professional, medical, legal, financial, or clinical advice about your personal situation. I can explain the general concepts behind the subject as an educational lesson. For advice on your specific situation, please consult a qualified licensed professional.',
    };
  }
  return null;
}

export function classifyAdreZone(access: string): string {
  const lower = String(access || '').toLowerCase();
  if (
    /public domain|creativecommons\.org\/publicdomain|creativecommons\.org\/licenses\/by\/|cc0/.test(
      lower
    )
  ) {
    return 'Zone 1: reusable';
  }
  return 'Zone 2: QUARANTINE (licence unclear; not used for learning)';
}

export interface AdreMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  provider?: string;
  safetyKind?: 'emergency' | 'personal';
  at: string;
}

export interface AdreConversation {
  id: string;
  title: string;
  msgs: AdreMessage[];
}

export interface AdreSourceLead {
  id: string;
  origin: string;
  topic: string;
  title: string;
  url: string;
  date: string;
  access: string;
  cls: string;
  status: 'lead: unverified';
  zone: string;
  jurisdiction: string;
  retrieval: 'metadata only';
  jobId: string;
  retrievedAt: string;
}

export interface AdreForageJob {
  id: string;
  topic: string;
  adapters: string[];
  status: 'done' | 'failed';
  startedAt: string;
  finishedAt: string;
  found: number;
  added: number;
  errors: string[];
}

export interface AdreGlossaryEntry {
  id: string;
  lang: string;
  orig: string;
  tr: string;
  conf: 'low' | 'medium' | 'high';
  verified: boolean;
  at: string;
  translatedBy?: string;
}

export interface AdreAlert {
  id: string;
  at: string;
  kind: string;
  text: string;
  read: boolean;
}

export interface AdreWorkspaceState {
  v: 1;
  prefs: {
    personality: AdrePersonality;
    sendDocs: boolean;
    tutorLevel: string;
    tutorDiscipline: string;
    lastTopic: string;
    lastAdapters: string[];
    scheduleMinutes: number;
  };
  convos: AdreConversation[];
  activeConvoId: string;
  tutorMsgs: AdreMessage[];
  sources: AdreSourceLead[];
  jobs: AdreForageJob[];
  glossary: AdreGlossaryEntry[];
  alerts: AdreAlert[];
  audit: Array<{ at: string; action: string; detail: string }>;
}

function makeId(prefix = 'adr'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function defaultAdreState(): AdreWorkspaceState {
  return {
    v: 1,
    prefs: {
      personality: 'Analyst',
      sendDocs: false,
      tutorLevel: 'Grade 7-9',
      tutorDiscipline: 'Mathematics',
      lastTopic: '',
      lastAdapters: ['openalex', 'crossref'],
      scheduleMinutes: 0,
    },
    convos: [{ id: 'c1', title: 'Conversation 1', msgs: [] }],
    activeConvoId: 'c1',
    tutorMsgs: [],
    sources: [],
    jobs: [],
    glossary: [],
    alerts: [],
    audit: [],
  };
}

let cachedAdre: AdreWorkspaceState | null = null;

export async function loadAdreState(): Promise<AdreWorkspaceState> {
  if (cachedAdre) return cachedAdre;
  try {
    const raw = await fs.readFile(ADRE_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AdreWorkspaceState>;
    const base = defaultAdreState();
    cachedAdre = {
      v: 1,
      prefs: { ...base.prefs, ...(parsed.prefs || {}) },
      convos: Array.isArray(parsed.convos) && parsed.convos.length ? parsed.convos : base.convos,
      activeConvoId: parsed.activeConvoId || base.activeConvoId,
      tutorMsgs: Array.isArray(parsed.tutorMsgs) ? parsed.tutorMsgs : [],
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      glossary: Array.isArray(parsed.glossary) ? parsed.glossary : [],
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
      audit: Array.isArray(parsed.audit) ? parsed.audit : [],
    };
    return cachedAdre;
  } catch {
    cachedAdre = defaultAdreState();
    return cachedAdre;
  }
}

export async function saveAdreState(state: AdreWorkspaceState): Promise<void> {
  cachedAdre = state;
  await fs.mkdir(path.dirname(ADRE_STATE_FILE), { recursive: true });
  const tmp = `${ADRE_STATE_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
  await fs.rename(tmp, ADRE_STATE_FILE);
}

function pushAudit(state: AdreWorkspaceState, action: string, detail = '') {
  state.audit.unshift({ at: new Date().toISOString(), action, detail: detail.slice(0, 220) });
  state.audit = state.audit.slice(0, 300);
}

function pushAlert(state: AdreWorkspaceState, kind: string, text: string) {
  state.alerts.unshift({ id: makeId('al'), at: new Date().toISOString(), kind, text, read: false });
  state.alerts = state.alerts.slice(0, 200);
}

export type AdreAdapterKey = 'openalex' | 'crossref' | 'gutendex' | 'ia';

interface ForageMappedHit {
  title: string;
  url: string;
  date: string;
  access: string;
  cls: string;
}

const FORAGE_ADAPTERS: Record<
  AdreAdapterKey,
  { name: string; buildUrl: (q: string) => string; map: (json: any) => ForageMappedHit[] }
> = {
  openalex: {
    name: 'OpenAlex',
    buildUrl: (q) => `https://api.openalex.org/works?per-page=8&search=${encodeURIComponent(q)}`,
    map: (j) =>
      (Array.isArray(j?.results) ? j.results : []).map((w: any) => ({
        title: String(w.display_name || '(untitled)').trim(),
        url: String(w.doi || w.id || '').trim(),
        date: String(w.publication_date || ''),
        access: w.open_access?.is_oa
          ? `open access (${w.open_access.oa_status || 'oa'})`
          : 'metadata only',
        cls: 'indexed scholarly record',
      })),
  },
  crossref: {
    name: 'Crossref',
    buildUrl: (q) => `https://api.crossref.org/works?rows=8&query=${encodeURIComponent(q)}`,
    map: (j) =>
      (Array.isArray(j?.message?.items) ? j.message.items : []).map((i: any) => {
        const dp = i?.issued?.['date-parts']?.[0];
        return {
          title: String((i.title || [])[0] || '(untitled)').trim(),
          url: String(i.URL || '').trim(),
          date: Array.isArray(dp) ? dp.join('-') : '',
          access: i.license?.[0]?.URL ? `licence: ${i.license[0].URL}` : 'metadata only',
          cls: 'indexed scholarly record',
        };
      }),
  },
  gutendex: {
    name: 'Project Gutenberg (Gutendex)',
    buildUrl: (q) => `https://gutendex.com/books?search=${encodeURIComponent(q)}`,
    map: (j) =>
      (Array.isArray(j?.results) ? j.results : []).slice(0, 8).map((b: any) => ({
        title: String(b.title || '(untitled)').trim(),
        url: `https://www.gutenberg.org/ebooks/${b.id}`,
        date: '',
        access:
          b.copyright === false
            ? 'public domain (US)'
            : 'copyright status unclear: do not use',
        cls: 'public-domain archive',
      })),
  },
  ia: {
    name: 'Internet Archive',
    buildUrl: (q) =>
      `https://archive.org/advancedsearch.php?rows=8&output=json&fl[]=identifier&fl[]=title&fl[]=licenseurl&fl[]=date&q=${encodeURIComponent(
        q
      )}`,
    map: (j) =>
      (Array.isArray(j?.response?.docs) ? j.response.docs : []).map((d: any) => ({
        title: String(d.title || d.identifier || '(untitled)').trim(),
        url: `https://archive.org/details/${d.identifier}`,
        date: String(d.date || ''),
        access: d.licenseurl
          ? `licence: ${d.licenseurl}`
          : 'licence not stated: metadata only',
        cls: 'user-contributed, unverified',
      })),
  },
};

export async function forageAdreSources(
  topic: string,
  adapters: AdreAdapterKey[]
): Promise<{ job: AdreForageJob; state: AdreWorkspaceState }> {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) throw new Error('Enter a research topic to forage.');
  const keys = adapters.filter((k): k is AdreAdapterKey => k in FORAGE_ADAPTERS);
  if (!keys.length) throw new Error('Select at least one public catalogue adapter.');

  const state = await loadAdreState();
  state.prefs.lastTopic = cleanTopic;
  state.prefs.lastAdapters = keys;

  const job: AdreForageJob = {
    id: makeId('job'),
    topic: cleanTopic,
    adapters: keys,
    status: 'done',
    startedAt: new Date().toISOString(),
    finishedAt: '',
    found: 0,
    added: 0,
    errors: [],
  };

  for (const key of keys) {
    const adapter = FORAGE_ADAPTERS[key];
    try {
      const res = await fetch(adapter.buildUrl(cleanTopic), {
        headers: { 'User-Agent': 'SCAVENGER-ADRE/11.4 (research metadata harvester)' },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const hits = adapter.map(json);
      for (const hit of hits) {
        job.found++;
        if (!hit.url || state.sources.some((s) => s.url === hit.url)) continue;
        state.sources.unshift({
          id: makeId('src'),
          origin: adapter.name,
          topic: cleanTopic,
          title: hit.title,
          url: hit.url,
          date: hit.date,
          access: hit.access,
          cls: hit.cls,
          status: 'lead: unverified',
          zone: classifyAdreZone(hit.access),
          jurisdiction: 'strictest copyright quarantine rule applied',
          retrieval: 'metadata only',
          jobId: job.id,
          retrievedAt: new Date().toISOString(),
        });
        job.added++;
      }
    } catch (err: any) {
      job.errors.push(`${adapter.name}: ${err?.message || String(err)}`);
    }
  }

  job.status = job.errors.length === keys.length ? 'failed' : 'done';
  job.finishedAt = new Date().toISOString();
  state.jobs.unshift(job);
  state.jobs = state.jobs.slice(0, 100);
  state.sources = state.sources.slice(0, 2000);

  if (job.status === 'failed') {
    pushAlert(state, 'failed-job', `Forage failed for "${cleanTopic}": ${job.errors[0]}`);
  } else if (job.added > 0) {
    pushAlert(state, 'new-sources', `${job.added} new source lead(s) logged for "${cleanTopic}" (unverified).`);
  }
  pushAudit(state, 'forage', `${cleanTopic} -> ${job.added} new (${job.found} scanned)`);
  await saveAdreState(state);
  return { job, state };
}

export async function runAdreChat(params: {
  convoId?: string;
  message: string;
  personality?: AdrePersonality;
  sendDocs?: boolean;
  docExcerpts?: Array<{ title: string; excerpt: string }>;
}): Promise<{ reply: AdreMessage; state: AdreWorkspaceState }> {
  const msgText = String(params.message || '').trim();
  if (!msgText) throw new Error('Message text is required.');
  const state = await loadAdreState();

  if (params.personality && params.personality in ADRE_PERSONALITIES) {
    state.prefs.personality = params.personality;
  }
  if (typeof params.sendDocs === 'boolean') {
    state.prefs.sendDocs = params.sendDocs;
  }

  const convo =
    state.convos.find((c) => c.id === (params.convoId || state.activeConvoId)) ||
    state.convos[0];
  state.activeConvoId = convo.id;

  const userMsg: AdreMessage = {
    id: makeId('msg'),
    role: 'user',
    text: msgText,
    at: new Date().toISOString(),
  };
  convo.msgs.push(userMsg);

  const history = convo.msgs
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'User' : 'ADRE'}: ${m.text}`)
    .join('\n\n');

  const excerptBlock =
    state.prefs.sendDocs && Array.isArray(params.docExcerpts) && params.docExcerpts.length > 0
      ? `\n\nCase document excerpts opted-in by user:\n${params.docExcerpts
          .slice(0, 6)
          .map((d) => `- [${d.title}]: ${String(d.excerpt || '').slice(0, 1000)}`)
          .join('\n')}`
      : '';

  const pStyle = ADRE_PERSONALITIES[state.prefs.personality];
  let replyText = '';
  let providerLabel = 'Unavailable';

  try {
    const routed = await routeAiCall<string>({
      taskType: 'preliminary',
      complexity: 'moderate',
      requiresJson: false,
      systemInstruction: `You are ADRE inside SCAVENGER. Personality style: ${pStyle}. ${ADRE_RULES}`,
      prompt: `Conversation so far:\n${history}${excerptBlock}\n\nProvide a grounded, concise response adhering strictly to SCAVENGER epistemic discipline.`,
    });
    replyText = typeof routed.data === 'string' ? routed.data : routed.rawText;
    providerLabel = `${routed.providerLabel} (${routed.model})`;
    pushAudit(state, 'chat', `Replied via ${routed.providerId}`);
  } catch (err: any) {
    replyText = `[AI Provider Unavailable] ${
      err?.message || 'Configure an API key in environment variables for live ADRE Chat responses.'
    }\n\nEpistemic safeguard active: No simulated AI answer was invented.`;
    pushAudit(state, 'chat-unavailable', String(err?.message || 'No provider key'));
  }

  const replyMsg: AdreMessage = {
    id: makeId('msg'),
    role: 'assistant',
    text: replyText.trim(),
    provider: providerLabel,
    at: new Date().toISOString(),
  };
  convo.msgs.push(replyMsg);
  await saveAdreState(state);
  return { reply: replyMsg, state };
}

export async function runAdreTutor(params: {
  message: string;
  level?: string;
  discipline?: string;
}): Promise<{ reply: AdreMessage; state: AdreWorkspaceState }> {
  const msgText = String(params.message || '').trim();
  if (!msgText) throw new Error('Question is required.');
  const state = await loadAdreState();

  if (params.level && ADRE_STUDY_LEVELS.includes(params.level)) {
    state.prefs.tutorLevel = params.level;
  }
  if (params.discipline && ADRE_DISCIPLINES.includes(params.discipline)) {
    state.prefs.tutorDiscipline = params.discipline;
  }

  const userMsg: AdreMessage = {
    id: makeId('tut'),
    role: 'user',
    text: msgText,
    at: new Date().toISOString(),
  };
  state.tutorMsgs.push(userMsg);

  const safetyHit = ADRE_SAFETY_CHECK(msgText);
  if (safetyHit) {
    const blockedReply: AdreMessage = {
      id: makeId('tut'),
      role: 'assistant',
      text: `${safetyHit.reply}\n\n${ADRE_DISCLAIMER}`,
      provider: `Safety Boundary (${safetyHit.kind})`,
      safetyKind: safetyHit.kind,
      at: new Date().toISOString(),
    };
    state.tutorMsgs.push(blockedReply);
    pushAudit(state, `tutor-${safetyHit.kind}`, 'Deterministic safety redirect applied');
    await saveAdreState(state);
    return { reply: blockedReply, state };
  }

  const history = state.tutorMsgs
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Andre'}: ${m.text}`)
    .join('\n\n');

  let replyText = '';
  let providerLabel = 'Unavailable';

  try {
    const routed = await routeAiCall<string>({
      taskType: 'preliminary',
      complexity: 'moderate',
      requiresJson: false,
      systemInstruction: `You are a non-professional educational tutor named Andre for ${state.prefs.tutorLevel} learners studying ${state.prefs.tutorDiscipline}. Use age-appropriate, clear language. Explain concepts, quiz the student, and give practice questions. You are NOT a doctor, lawyer, engineer, accountant, therapist, or licensed professional; never claim to be or give personal medical, legal, financial, clinical, or engineering advice. Teach general academic concepts only. State when uncertain. ${ADRE_RULES}`,
      prompt: `${history}\n\nRespond clearly at the ${state.prefs.tutorLevel} level.`,
    });
    const body = typeof routed.data === 'string' ? routed.data : routed.rawText;
    replyText = `${body.trim()}\n\n${ADRE_DISCLAIMER}`;
    providerLabel = `${routed.providerLabel} (${routed.model})`;
    pushAudit(state, 'tutor', `${state.prefs.tutorDiscipline} (${state.prefs.tutorLevel})`);
  } catch (err: any) {
    replyText = `[Tutor AI Unavailable] ${
      err?.message || 'Configure a server AI provider key for live interactive tutoring.'
    }\n\n${ADRE_DISCLAIMER}`;
    pushAudit(state, 'tutor-unavailable', String(err?.message || 'No provider key'));
  }

  const replyMsg: AdreMessage = {
    id: makeId('tut'),
    role: 'assistant',
    text: replyText,
    provider: providerLabel,
    at: new Date().toISOString(),
  };
  state.tutorMsgs.push(replyMsg);
  await saveAdreState(state);
  return { reply: replyMsg, state };
}

export async function addAdreGlossaryEntry(params: {
  lang: string;
  orig: string;
  tr: string;
  conf?: 'low' | 'medium' | 'high';
  verified?: boolean;
}): Promise<AdreWorkspaceState> {
  const orig = String(params.orig || '').trim();
  const tr = String(params.tr || '').trim();
  if (!orig || !tr) throw new Error('Both original text and translation are required.');
  const lang = ADRE_LANGUAGES.includes(params.lang) ? params.lang : 'Other';
  const conf: 'low' | 'medium' | 'high' =
    params.conf === 'high' || params.conf === 'medium' ? params.conf : 'low';

  const state = await loadAdreState();
  state.glossary.unshift({
    id: makeId('gl'),
    lang,
    orig,
    tr,
    conf,
    verified: Boolean(params.verified),
    at: new Date().toISOString(),
  });
  state.glossary = state.glossary.slice(0, 1000);
  pushAudit(state, 'glossary-add', `${lang}: ${orig.slice(0, 60)}`);
  await saveAdreState(state);
  return state;
}

export async function toggleAdreGlossaryVerified(entryId: string): Promise<AdreWorkspaceState> {
  const state = await loadAdreState();
  const entry = state.glossary.find((g) => g.id === entryId);
  if (!entry) throw new Error('Glossary entry not found.');
  entry.verified = !entry.verified;
  pushAudit(state, 'glossary-verify', `${entry.orig.slice(0, 40)} -> verified=${entry.verified}`);
  await saveAdreState(state);
  return state;
}

export async function translateAdreGlossaryAssist(params: {
  orig: string;
  targetLang: string;
}): Promise<{ draftTranslation: string; providerLabel: string; state: AdreWorkspaceState }> {
  const orig = String(params.orig || '').trim();
  const targetLang = ADRE_LANGUAGES.includes(params.targetLang) ? params.targetLang : 'Other';
  if (!orig) throw new Error('Original text is required.');
  const state = await loadAdreState();

  const routed = await routeAiCall<{ translation?: string }>({
    taskType: 'preliminary',
    complexity: 'simple',
    requiresJson: true,
    systemInstruction: `Translate text accurately into ${targetLang}. Keep the original meaning intact and return JSON strictly as {"translation":"..."}.`,
    prompt: `Translate the following text into ${targetLang}:\n\n${orig.slice(0, 1200)}`,
  });

  const draft = String(routed.data?.translation || routed.rawText || '').trim();
  if (!draft) throw new Error('Model returned empty translation.');

  state.glossary.unshift({
    id: makeId('gl'),
    lang: targetLang,
    orig,
    tr: draft,
    conf: 'low',
    verified: false,
    at: new Date().toISOString(),
    translatedBy: `${routed.providerLabel} (draft — unverified)`,
  });
  pushAudit(state, 'glossary-ai-draft', `${targetLang} draft via ${routed.providerId}`);
  await saveAdreState(state);
  return {
    draftTranslation: draft,
    providerLabel: routed.providerLabel,
    state,
  };
}

export async function createAdreConvo(title?: string): Promise<AdreWorkspaceState> {
  const state = await loadAdreState();
  const c: AdreConversation = {
    id: makeId('c'),
    title: String(title || `Conversation ${state.convos.length + 1}`).trim(),
    msgs: [],
  };
  state.convos.push(c);
  state.activeConvoId = c.id;
  await saveAdreState(state);
  return state;
}

export async function setActiveAdreConvo(convoId: string): Promise<AdreWorkspaceState> {
  const state = await loadAdreState();
  if (state.convos.some((c) => c.id === convoId)) {
    state.activeConvoId = convoId;
    await saveAdreState(state);
  }
  return state;
}

export async function clearAdreTutor(): Promise<AdreWorkspaceState> {
  const state = await loadAdreState();
  state.tutorMsgs = [];
  await saveAdreState(state);
  return state;
}

export async function clearAdreAlerts(): Promise<AdreWorkspaceState> {
  const state = await loadAdreState();
  state.alerts = [];
  await saveAdreState(state);
  return state;
}

export async function updateAdrePrefs(patch: Partial<AdreWorkspaceState['prefs']>): Promise<AdreWorkspaceState> {
  const state = await loadAdreState();
  if (patch.personality && patch.personality in ADRE_PERSONALITIES) {
    state.prefs.personality = patch.personality;
  }
  if (typeof patch.sendDocs === 'boolean') state.prefs.sendDocs = patch.sendDocs;
  if (patch.tutorLevel && ADRE_STUDY_LEVELS.includes(patch.tutorLevel)) {
    state.prefs.tutorLevel = patch.tutorLevel;
  }
  if (patch.tutorDiscipline && ADRE_DISCIPLINES.includes(patch.tutorDiscipline)) {
    state.prefs.tutorDiscipline = patch.tutorDiscipline;
  }
  if (Number.isFinite(Number(patch.scheduleMinutes))) {
    state.prefs.scheduleMinutes = Math.max(0, Number(patch.scheduleMinutes));
  }
  await saveAdreState(state);
  return state;
}

