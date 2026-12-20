import fs from 'node:fs/promises';
import path from 'node:path';
import type { ChatImageAttachment, ImageIntentKind } from '../src/types/media.ts';
import { routeAiCall } from './aiRouter.ts';
import {
  classifyConversationalImageIntent,
  discussOrExplainImage,
  generateOrEditImageShared,
} from './imageService.ts';
import {
  applyReplyRuleV1,
  evaluateAdreSafetyGate,
  extractConversationExpressions,
  inferAdaptiveStyle,
  stripTheatricalFormatting,
} from '../src/lib/adreRules.ts';

const ADRE_STATE_FILE = path.resolve(process.cwd(), 'data', 'adre_workspace.json');

export type AdrePersonality = 'Analyst' | 'Guide' | 'Sentinel' | 'Conversationalist';
export type AdreStudioMode =
  | 'auto'
  | 'balanced'
  | 'witty'
  | 'reflective'
  | 'direct'
  | 'curious'
  | 'screenplay-aware';

const ADRE_STUDIO_MODES: Record<AdreStudioMode, string> = {
  auto: 'Automatically picks up tone, register, warmth, and idioms from scripts and ongoing conversation.',
  balanced: 'Clear, balanced, and grounded.',
  witty: 'Light, engaging, never sarcastic about the learner, zero invented facts.',
  reflective: 'Thoughtful, calm, highlights nuance and context.',
  direct: 'Brief, concrete, step-by-step plain language.',
  curious: 'Asks helpful clarifying questions and encourages discovery.',
  'screenplay-aware': 'Pays attention to scene pacing, speaker turns, register, and subtext.',
};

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
  safetyKind?: 'emergency' | 'personal' | 'harm_gate';
  restatedPrompt?: string;
  matchedRefs?: string[];
  selectedScripts?: string[];
  crossReferences?: string[];
  inferredStyle?: string;
  learnedFromConvo?: string[];
  imageAttachment?: ChatImageAttachment;
  imageIntent?: ImageIntentKind;
  imageUnavailableReason?: string;
  referenceAssetId?: string;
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
  registerTag?: 'Standard' | 'Informal' | 'Slang or local' | 'New or changing' | 'Not sure';
  toneLabel?: string;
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

export interface AdreLearnedExpression {
  id: string;
  expr: string;
  note: string;
  source: string;
  at: string;
}

export interface AdreWorkspaceState {
  v: 1;
  prefs: {
    personality: AdrePersonality;
    studioMode?: AdreStudioMode;
    adaptationIntensity?: number;
    styleManuallyOverridden?: boolean;
    contextMigrationApplied?: boolean;
    replyRuleVersion?: 'v1' | 'off';
    busyChatEnabled?: boolean;
    learnFromScripts?: boolean;
    learnFromConversations?: boolean;
    respondInKind?: boolean;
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
  learnedExpressions?: AdreLearnedExpression[];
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
    const mergedPrefs = { ...base.prefs, ...(parsed.prefs || {}) };
    if (!mergedPrefs.styleManuallyOverridden) {
      mergedPrefs.studioMode = 'auto';
    }
    if (!mergedPrefs.contextMigrationApplied) {
      mergedPrefs.sendDocs = true;
      mergedPrefs.contextMigrationApplied = true;
    }
    const loadedConvos =
      Array.isArray(parsed.convos) && parsed.convos.length ? parsed.convos : base.convos;
    for (const c of loadedConvos) {
      for (const m of c.msgs || []) {
        if (m.role === 'assistant' && /^(?:INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)\s+/i.test(m.text)) {
          m.text = stripTheatricalFormatting(m.text);
          if (Array.isArray(m.matchedRefs)) {
            m.matchedRefs = m.matchedRefs.filter((r) => !/YELLOW Revision|CONTINUED:/i.test(r));
          }
          if (m.inferredStyle && m.matchedRefs?.length === 0) {
            m.inferredStyle = 'Auto · warm & natural (55%)';
          }
        }
      }
    }
    cachedAdre = {
      v: 1,
      prefs: mergedPrefs,
      convos: loadedConvos,
      activeConvoId: parsed.activeConvoId || base.activeConvoId,
      tutorMsgs: Array.isArray(parsed.tutorMsgs) ? parsed.tutorMsgs : [],
      learnedExpressions: Array.isArray(parsed.learnedExpressions) ? parsed.learnedExpressions : [],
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
  caseId?: string;
  caseTitle?: string;
  caseQuestion?: string;
  referenceAssetId?: string;
  referenceAuthorized?: boolean;
  preferredAdapterId?: string;
}): Promise<{ reply: AdreMessage; state: AdreWorkspaceState }> {
  const msgText = String(params.message || '').trim();
  if (!msgText) throw new Error('Message text is required.');
  const state = await loadAdreState();

  if (params.personality && params.personality in ADRE_PERSONALITIES) {
    state.prefs.personality = params.personality;
  }
  if (params.studioMode && params.studioMode in ADRE_STUDIO_MODES) {
    state.prefs.studioMode = params.studioMode;
  }
  if (typeof params.adaptationIntensity === 'number') {
    state.prefs.adaptationIntensity = Math.max(0, Math.min(100, Math.round(params.adaptationIntensity)));
  }
  if (typeof params.respondInKind === 'boolean') {
    state.prefs.respondInKind = params.respondInKind;
  }
  if (typeof params.sendDocs === 'boolean') {
    state.prefs.sendDocs = params.sendDocs;
  }

  const convo =
    state.convos.find((c) => c.id === (params.convoId || state.activeConvoId)) ||
    state.convos[0];
  state.activeConvoId = convo.id;

  const latestImageMsg = [...convo.msgs]
    .reverse()
    .find((m) => Boolean(m.imageAttachment?.assetId));
  const activeConvoAsset = latestImageMsg?.imageAttachment;

  const userMsg: AdreMessage = {
    id: makeId('msg'),
    role: 'user',
    text: msgText,
    referenceAssetId: params.referenceAssetId,
    at: new Date().toISOString(),
  };
  convo.msgs.push(userMsg);

  // Layer 1 Harm & Safety Gate
  const safety = evaluateAdreSafetyGate(msgText, 'message');
  if (!safety.allowed) {
    const blockedMsg: AdreMessage = {
      id: makeId('msg'),
      role: 'assistant',
      text: `${safety.reason}\n\nSafety Rule: ${safety.matchedRule}`,
      provider: `Safety Gate (${safety.verdict})`,
      safetyKind: safety.verdict === 'waiting' ? 'harm_gate' : (safety.verdict as 'emergency' | 'personal'),
      at: new Date().toISOString(),
    };
    convo.msgs.push(blockedMsg);
    pushAudit(state, 'chat-safety-block', safety.matchedRule);
    await saveAdreState(state);
    return { reply: blockedMsg, state };
  }

  // Layer 2 Conversational Image Intent Check (Generate / Edit / Fictional Illustration / Inspect)
  const imageIntent = await classifyConversationalImageIntent({
    message: msgText,
    hasReferenceImage: Boolean(params.referenceAssetId || activeConvoAsset?.assetId),
    recentImagePrompt: activeConvoAsset?.prompt,
    caseQuestion: params.caseQuestion || params.caseTitle,
  });

  if (imageIntent.safetyBlocked) {
    const blockedImgMsg: AdreMessage = {
      id: makeId('msg'),
      role: 'assistant',
      text: imageIntent.safetyReason || 'Blocked by Evidence & Privacy Integrity Gate.',
      provider: 'ADRE · Image Integrity Gate',
      imageIntent: imageIntent.intent,
      at: new Date().toISOString(),
    };
    convo.msgs.push(blockedImgMsg);
    pushAudit(state, 'chat-image-blocked', imageIntent.rationale);
    await saveAdreState(state);
    return { reply: blockedImgMsg, state };
  }

  if (
    !imageIntent.shouldGenerate &&
    (imageIntent.intent === 'explain_existing' || imageIntent.intent === 'discuss_or_question') &&
    (params.referenceAssetId || activeConvoAsset?.assetId) &&
    /\b(image|picture|photo|diagram|visual|illustration|artwork|drawing|it|this)\b/i.test(msgText)
  ) {
    const targetAssetId = params.referenceAssetId || activeConvoAsset!.assetId;
    const inspected = await discussOrExplainImage({
      question: msgText,
      assetId: targetAssetId,
      intent: imageIntent.intent,
    });
    const inspectMsg: AdreMessage = {
      id: makeId('msg'),
      role: 'assistant',
      text: inspected.replyText,
      provider: inspected.usedModel ? `ADRE · Image Inspector (${inspected.usedModel})` : 'ADRE · Asset Inspector',
      imageIntent: imageIntent.intent,
      referenceAssetId: targetAssetId,
      at: new Date().toISOString(),
    };
    convo.msgs.push(inspectMsg);
    pushAudit(state, 'chat-image-inspect', `${imageIntent.intent}: ${targetAssetId}`);
    await saveAdreState(state);
    return { reply: inspectMsg, state };
  }

  if (imageIntent.shouldGenerate) {
    const gen = await generateOrEditImageShared({
      prompt: imageIntent.refinedPrompt,
      kind: imageIntent.imageKind,
      aspectRatio: imageIntent.aspectRatio,
      sourceContext: 'adre_chat',
      caseId: params.caseId,
      caseTitle: params.caseTitle,
      convoId: convo.id,
      parentAssetId: imageIntent.intent === 'edit_existing' ? activeConvoAsset?.assetId : undefined,
      referenceAssetId: params.referenceAssetId,
      referenceAuthorized: Boolean(params.referenceAuthorized),
      preferredAdapterId: params.preferredAdapterId,
    });

    if (gen.ok) {
      const okMsg: AdreMessage = {
        id: makeId('msg'),
        role: 'assistant',
        text: `Here is your ${gen.attachment.kind.replace(/_/g, ' ')}: "${gen.attachment.title}".\n\nPrompt used: "${gen.attachment.prompt}"\nGenerated via ${gen.attachment.providerLabel} (${gen.attachment.model}). You can refine or edit it in a follow-up ("make it darker", "turn this into a flowchart"), open it in Photo Studio, save it to your project, or insert it directly into your report.\n\n⚠️ ${gen.attachment.syntheticWarning}`,
        provider: `ADRE · Shared Image Engine (${gen.attachment.providerLabel})`,
        imageAttachment: gen.attachment,
        imageIntent: imageIntent.intent,
        referenceAssetId: params.referenceAssetId || gen.asset.parentAssetId,
        at: new Date().toISOString(),
      };
      convo.msgs.push(okMsg);
      pushAudit(state, 'chat-image-generated', `${gen.asset.id} (${gen.asset.providerId})`);
      await saveAdreState(state);
      return { reply: okMsg, state };
    }

    const failMsg: AdreMessage = {
      id: makeId('msg'),
      role: 'assistant',
      text: `I could not complete image generation for "${imageIntent.refinedPrompt}".\n\nReason: ${gen.error}\nAvailability details: ${gen.availabilityDetail}`,
      provider: 'ADRE · Shared Image Engine (Unavailable)',
      imageIntent: imageIntent.intent,
      imageUnavailableReason: gen.availabilityDetail,
      at: new Date().toISOString(),
    };
    convo.msgs.push(failMsg);
    pushAudit(state, 'chat-image-unavailable', gen.error);
    await saveAdreState(state);
    return { reply: failMsg, state };
  }

  // Automatic conversation expression learning (active by default)
  const learnedFromConvo: string[] = [];
  if (state.prefs.learnFromConversations !== false) {
    state.learnedExpressions = state.learnedExpressions || [];
    const autoPairs = extractConversationExpressions(msgText);
    for (const pair of autoPairs) {
      const exists = state.learnedExpressions.some(
        (x) => x.expr.toLowerCase() === pair.expr.toLowerCase()
      );
      if (!exists) {
        state.learnedExpressions.unshift({
          id: makeId('lex'),
          expr: pair.expr,
          note: pair.note,
          source: 'Learned from conversation',
          at: new Date().toISOString(),
        });
        learnedFromConvo.push(`"${pair.expr}": ${pair.note}`);
      }
    }
    state.learnedExpressions = state.learnedExpressions.slice(0, 300);
    if (learnedFromConvo.length > 0) {
      pushAudit(state, 'auto-learn-convo', learnedFromConvo.join('; '));
    }
  }

  const history = convo.msgs
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'User' : 'ADRE'}: ${m.text}`)
    .join('\n\n');

  const excerptBlock =
    state.prefs.sendDocs !== false && Array.isArray(params.docExcerpts) && params.docExcerpts.length > 0
      ? `\n\nActive Investigation Case Context:\n${params.docExcerpts
          .slice(0, 6)
          .map((d) => `- [${d.title}]: ${String(d.excerpt || '').slice(0, 1000)}`)
          .join('\n')}`
      : '';

  const studioMode = state.prefs.studioMode || 'auto';
  const respondInKind = state.prefs.respondInKind !== false;
  const matchedRefsList = Array.isArray(params.matchedReferences)
    ? params.matchedReferences.slice(0, 6)
    : [];
  const recentUserMessages = convo.msgs
    .filter((m) => m.role === 'user')
    .slice(-6, -1)
    .map((m) => m.text);

  const inferred = inferAdaptiveStyle({
    message: msgText,
    recentUserMessages,
    languageContextSummary: params.languageContextSummary || params.activeProfileSummary,
    matchedRefCount: matchedRefsList.length,
    manualMode: studioMode,
    manualIntensity: state.prefs.adaptationIntensity,
  });
  const intensity = respondInKind ? inferred.intensity : 0;

  const serverLearnedBlock =
    (state.learnedExpressions?.length || 0) > 0
      ? `\n\nSaved Conversational Expressions & References:\n${state.learnedExpressions!
          .slice(0, 15)
          .map((e) => `- "${e.expr}": ${e.note} (${e.source})`)
          .join('\n')}`
      : '';

  const langBlock =
    params.languageContextSummary && intensity > 0
      ? `\n\nSelf-Trained Script Inventory & Language Pack (Adaptation Intensity ${intensity}/100 — already learned across your scripts):\n${String(
          params.languageContextSummary
        ).slice(0, 8500)}`
      : params.activeProfileSummary && intensity > 0
        ? `\n\nLearned Narrative/Communication Profile (Adaptation Intensity ${intensity}/100):\n${String(
            params.activeProfileSummary
          ).slice(0, 2400)}`
        : '';

  const matchedRefBlock =
    matchedRefsList.length > 0
      ? `\n\nDirect Script / Source Reference Matches for User's Current Message:\n${matchedRefsList
          .map((m) => `- [${m.sourceName}] ${String(m.snippet || '').slice(0, 320)}`)
          .join('\n')}`
      : '';

  const selectedScriptsList = Array.isArray(params.selectedScripts)
    ? params.selectedScripts.slice(0, 4)
    : [];
  const crossRefsList = Array.isArray(params.crossReferences)
    ? params.crossReferences.slice(0, 5)
    : [];

  const pStyle = ADRE_PERSONALITIES[state.prefs.personality];
  const isCasualChat = matchedRefsList.length === 0 && !/\b(verify|evidence|source|case|script|document|timeline|contradict|quote|compare|summarize|audit)\b/i.test(msgText);
  const inKindInstruction =
    respondInKind && intensity > 0
      ? `You are a sharp, perceptive conversational partner ("Andre") who has absorbed the rhythm, humor, idioms, and human voices from the user's scripts and expressions so you can understand them naturally and respond IN KIND. ${inferred.styleGuidance} If the user is just chatting or greeting you casually, talk back naturally like a real person—don't sound like a customer-support bot or ask them to upload files/scripts unless they bring it up. When they do touch themes, references, idioms, or case questions, weave in or cross-reference the best-matching material seamlessly. CRITICAL OUTPUT FORMAT RULE: Respond strictly in natural, direct conversational prose addressed to the user. NEVER write screenplay formatting (INT., EXT., DAY, NIGHT), camera transitions (CUT TO:, FADE IN, CONTINUED:), character speaker labels, stage directions, or scenic roleplay narration. Never pretend to be a character from a script, never claim fictional scripts are real SCAV evidence, and note uncertainty honestly if a local expression is unclear.`
      : `Stay helpful, friendly, and grounded in direct conversational prose without screenplay formatting or stage directions.`;

  let replyText = '';
  let providerLabel = 'ADRE · local prototype';

  try {
    const routed = await routeAiCall<string>({
      taskType: 'preliminary',
      complexity: 'moderate',
      requiresJson: false,
      systemInstruction: `You are ADRE ("Andre") inside SCAVENGER. You support natural text conversation AND conversational image/diagram/illustration generation via the integrated Shared Image Engine (never claim you cannot create images when asked). ${inKindInstruction} ${
        inferred.isAuto && isCasualChat
          ? 'Keep the tone natural, warm, and human for open conversation.'
          : inferred.isAuto
            ? `Baseline grounding: ${pStyle}`
            : `Personality: ${pStyle}`
      } ${ADRE_RULES}`,
      prompt: `Conversation so far:\n${history}${langBlock}${serverLearnedBlock}${matchedRefBlock}${excerptBlock}\n\nReply directly in natural, everyday conversational prose. If the user is simply greeting or chatting with you, just chat back naturally without pitching tools, scripts, or workflows; if they touch a topic, idiom, or reference connected to the scripts or case above, draw on the strongest match seamlessly.`,
    });
    const rawReply = typeof routed.data === 'string' ? routed.data : routed.rawText;
    replyText = stripTheatricalFormatting(rawReply);
    providerLabel = `ADRE (${routed.providerLabel} · ${routed.model})`;
    pushAudit(state, 'chat', `Replied via ${routed.providerId} [${inferred.styleLabel}]`);
  } catch (err: any) {
    const refHint =
      matchedRefsList.length > 0
        ? `\n\nMatched references in your scripts:\n${matchedRefsList
            .map((m) => `• [${m.sourceName}] "${m.snippet.slice(0, 140)}"`)
            .join('\n')}`
        : '';
    replyText = `ADRE · local prototype (${inferred.styleLabel} · No AI provider connected): ${
      err?.message || 'Configure an API key in Settings / environment variables for live AI replies.'
    }${refHint}\n\nI cannot invent a live AI reply without a connected provider. Your script patterns, cross-referenced matches, and detected style (${inferred.styleLabel}) were still computed locally and are ready as soon as an AI key is active.`;
    providerLabel = 'ADRE · local prototype';
    pushAudit(state, 'chat-unavailable', String(err?.message || 'No provider key'));
  }

  const replyMsg: AdreMessage = {
    id: makeId('msg'),
    role: 'assistant',
    text: replyText.trim(),
    provider: providerLabel,
    matchedRefs: matchedRefsList.map((m) => `${m.sourceName}: ${m.snippet.slice(0, 90)}`),
    selectedScripts: selectedScriptsList.length > 0 ? selectedScriptsList : undefined,
    crossReferences: crossRefsList.length > 0 ? crossRefsList : undefined,
    inferredStyle: inferred.styleLabel,
    learnedFromConvo: learnedFromConvo.length > 0 ? learnedFromConvo : undefined,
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
  replyRuleVersion?: 'v1' | 'off';
  languageContextSummary?: string;
  matchedReferences?: Array<{ sourceName: string; snippet: string }>;
  selectedScripts?: string[];
  crossReferences?: string[];
  respondInKind?: boolean;
  sendDocs?: boolean;
  docExcerpts?: Array<{ title: string; excerpt: string }>;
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
  if (params.replyRuleVersion === 'v1' || params.replyRuleVersion === 'off') {
    state.prefs.replyRuleVersion = params.replyRuleVersion;
  }

  const userMsg: AdreMessage = {
    id: makeId('tut'),
    role: 'user',
    text: msgText,
    at: new Date().toISOString(),
  };
  state.tutorMsgs.push(userMsg);

  const safety = evaluateAdreSafetyGate(msgText, 'message');
  if (!safety.allowed) {
    const blockedReply: AdreMessage = {
      id: makeId('tut'),
      role: 'assistant',
      text: `${safety.reason}\n\n${ADRE_DISCLAIMER}`,
      provider: `Safety Gate (${safety.verdict})`,
      safetyKind: safety.verdict === 'waiting' ? 'harm_gate' : (safety.verdict as 'emergency' | 'personal'),
      at: new Date().toISOString(),
    };
    state.tutorMsgs.push(blockedReply);
    pushAudit(state, `tutor-${safety.verdict}`, safety.matchedRule);
    await saveAdreState(state);
    return { reply: blockedReply, state };
  }

  const useReplyRule = (state.prefs.replyRuleVersion || 'v1') === 'v1';
  const restated = useReplyRule ? applyReplyRuleV1(msgText) : '';
  const respondInKind = params.respondInKind ?? state.prefs.respondInKind !== false;
  const matchedRefsList = Array.isArray(params.matchedReferences)
    ? params.matchedReferences.slice(0, 5)
    : [];
  const recentTutorUserMsgs = state.tutorMsgs
    .filter((m) => m.role === 'user')
    .slice(-6, -1)
    .map((m) => m.text);
  const inferred = inferAdaptiveStyle({
    message: msgText,
    recentUserMessages: recentTutorUserMsgs,
    languageContextSummary: params.languageContextSummary,
    matchedRefCount: matchedRefsList.length,
    manualMode: state.prefs.studioMode || 'auto',
    manualIntensity: state.prefs.adaptationIntensity,
  });

  const history = state.tutorMsgs
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Andre'}: ${m.text}`)
    .join('\n\n');

  const langPack = params.languageContextSummary
    ? `\n\nLearner's Trained Script & Language Reference Inventory (use this to understand their idioms, everyday wording, or references if they struggle to find formal words):\n${String(
        params.languageContextSummary
      ).slice(0, 5500)}`
    : '';
  const matchPack =
    matchedRefsList.length > 0
      ? `\n\nMatched Script References:\n${matchedRefsList
          .map((m) => `- [${m.sourceName}] ${m.snippet.slice(0, 280)}`)
          .join('\n')}`
      : '';
  const docPack =
    (params.sendDocs ?? state.prefs.sendDocs !== false) &&
    Array.isArray(params.docExcerpts) &&
    params.docExcerpts.length > 0
      ? `\n\nActive Case Context:\n${params.docExcerpts
          .slice(0, 4)
          .map((d) => `- [${d.title}]: ${String(d.excerpt || '').slice(0, 600)}`)
          .join('\n')}`
      : '';

  const selectedScriptsList = Array.isArray(params.selectedScripts)
    ? params.selectedScripts.slice(0, 4)
    : [];
  const crossRefsList = Array.isArray(params.crossReferences)
    ? params.crossReferences.slice(0, 5)
    : [];

  let replyText = '';
  let providerLabel = 'ADRE · local prototype';

  try {
    const routed = await routeAiCall<string>({
      taskType: 'preliminary',
      complexity: 'moderate',
      requiresJson: false,
      systemInstruction: `You are a non-professional educational tutor named Andre for ${state.prefs.tutorLevel} learners studying ${state.prefs.tutorDiscipline}. Use simple, clear conversational prose. Follow Reply Rule v1: acknowledge the learner's own words gently without lecturing about grammar, then explain clearly and offer a small practice check. ${
        respondInKind
          ? `${inferred.styleGuidance} Understand any informal wording, local idioms, code-switching, or cross-referenced script references gently and respond on their wavelength.`
          : ''
      } NEVER write screenplay sluglines (INT./EXT.), camera cues, or stage directions. You are NOT a doctor, lawyer, engineer, accountant, therapist, or licensed professional; never give personal medical, legal, financial, or clinical advice. ${ADRE_RULES}`,
      prompt: `${history}${langPack}${matchPack}${docPack}\n\nRespond clearly in direct conversational prose at the ${state.prefs.tutorLevel} level.`,
    });
    const rawBody = typeof routed.data === 'string' ? routed.data : routed.rawText;
    const body = stripTheatricalFormatting(rawBody);
    const prefix =
      restated && !body.trim().toLowerCase().startsWith(restated.slice(0, 14).toLowerCase())
        ? `${restated}\n\n`
        : '';
    replyText = `${prefix}${body.trim()}\n\n${ADRE_DISCLAIMER}`;
    providerLabel = `ADRE (${routed.providerLabel} · ${routed.model})`;
    pushAudit(state, 'tutor', `${state.prefs.tutorDiscipline} (${state.prefs.tutorLevel})`);
  } catch (err: any) {
    const prefix = restated ? `${restated}\n\n` : '';
    const refHint =
      matchedRefsList.length > 0
        ? `\nMatched script references:\n${matchedRefsList
            .map((m) => `• [${m.sourceName}] "${m.snippet.slice(0, 120)}"`)
            .join('\n')}\n`
        : '';
    replyText = `${prefix}[ADRE · local prototype (${inferred.styleLabel}) — No AI provider connected] ${
      err?.message || 'Configure a server AI provider key for live interactive tutoring.'
    }\n${refHint}\nI will not invent an answer without a connected AI model. Break the topic into small parts and check against your trusted sources.\n\n${ADRE_DISCLAIMER}`;
    providerLabel = 'ADRE · local prototype';
    pushAudit(state, 'tutor-unavailable', String(err?.message || 'No provider key'));
  }

  const replyMsg: AdreMessage = {
    id: makeId('tut'),
    role: 'assistant',
    text: replyText,
    provider: providerLabel,
    restatedPrompt: restated || undefined,
    matchedRefs: matchedRefsList.map((m) => `${m.sourceName}: ${m.snippet.slice(0, 90)}`),
    selectedScripts: selectedScriptsList.length > 0 ? selectedScriptsList : undefined,
    crossReferences: crossRefsList.length > 0 ? crossRefsList : undefined,
    inferredStyle: inferred.styleLabel,
    at: new Date().toISOString(),
  };
  state.tutorMsgs.push(replyMsg);
  await saveAdreState(state);
  return { reply: replyMsg, state };
}

function sampleScriptAcrossActs(rawText: string, maxTotalChars = 16000): string {
  const cleaned = String(rawText || '')
    .replace(/--- Page \d+ ---/g, '\n')
    .replace(/\b(?:YELLOW|BLUE|PINK|WHITE|GREEN|GOLDENROD|BUFF|SALMON|CHERRY|TAN)\s+Revision\s*[-–]?\s*[\d/-]*(?:\s+\d+\.?)?/gi, ' ')
    .replace(/\b\d*\s*\(?CONTINUED\)?:?\s*\d*\b/gi, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  if (cleaned.length <= maxTotalChars) return cleaned;

  const numWindows = 5;
  const chunkLen = Math.floor(maxTotalChars / numWindows);
  const slices: string[] = [];
  const positions = [0, 0.22, 0.48, 0.72, 0.9];
  for (let i = 0; i < positions.length; i++) {
    const start = Math.min(
      Math.max(0, Math.floor(cleaned.length * positions[i])),
      Math.max(0, cleaned.length - chunkLen)
    );
    slices.push(`[Section ${i + 1}/5]\n${cleaned.slice(start, start + chunkLen).trim()}`);
  }
  return slices.join('\n\n...\n\n');
}

export async function analyzeAdreScriptLanguage(params: {
  docId: string;
  title: string;
  format: string;
  text: string;
}) {
  const title = String(params.title || 'Untitled Script').trim();
  const text = String(params.text || '').trim();
  if (text.length < 20) throw new Error('Script text is too short to analyze.');

  const safety = evaluateAdreSafetyGate(text, 'document');
  if (!safety.allowed) {
    throw new Error(safety.reason);
  }

  const sampledText = sampleScriptAcrossActs(text, 16000);

  const routed = await routeAiCall<{
    styleVoiceSummary?: string;
    references?: Array<{ ref?: string; meaningInContext?: string }>;
    idiomsAndSlang?: Array<{ expr?: string; nuance?: string }>;
    responseGuidelines?: string[];
  }>({
    taskType: 'preliminary',
    complexity: 'moderate',
    requiresJson: true,
    systemInstruction:
      'You are training ADRE ("Andre") on the uploaded script inventory so it understands real human banter, cultural/pop/narrative references, slang, indirect phrasing, and conversational cadence—and can carry smooth, natural conversations without struggling when a user drops casual allusions or lacks formal words. Never invent references not present in the text. Return strictly valid JSON with keys: styleVoiceSummary (string), references (array of {ref, meaningInContext}), idiomsAndSlang (array of {expr, nuance}), responseGuidelines (array of short strings).',
    prompt: `SOURCE: ${title} (${params.format})\n\nMULTI-ACT SCRIPT SAMPLE (extract conversational voice, idioms, slang, banter, cultural/in-world references, and how to respond in kind naturally in everyday prose):\n${sampledText}`,
  });

  const data = routed.data || {};
  const notes = {
    analyzedAt: new Date().toISOString(),
    providerLabel: `${routed.providerLabel} · ${routed.model}`,
    styleVoiceSummary: String(
      data.styleVoiceSummary || 'Analyzed conversational rhythm and script voice.'
    ).trim(),
    references: Array.isArray(data.references)
      ? data.references
          .filter((r) => r && r.ref)
          .slice(0, 14)
          .map((r) => ({
            ref: String(r.ref).trim(),
            meaningInContext: String(r.meaningInContext || '').trim(),
          }))
      : [],
    idiomsAndSlang: Array.isArray(data.idiomsAndSlang)
      ? data.idiomsAndSlang
          .filter((e) => e && e.expr)
          .slice(0, 14)
          .map((e) => ({
            expr: String(e.expr).trim(),
            nuance: String(e.nuance || '').trim(),
          }))
      : [],
    responseGuidelines: Array.isArray(data.responseGuidelines)
      ? data.responseGuidelines.map((g) => String(g).trim()).filter(Boolean).slice(0, 8)
      : [],
  };

  const state = await loadAdreState();
  pushAudit(state, 'ai-deep-learn', `${title} via ${routed.providerId}`);
  await saveAdreState(state);

  return { notes, docId: params.docId };
}

export async function addAdreLearnedExpression(params: {
  expr: string;
  note: string;
  source?: string;
}): Promise<AdreWorkspaceState> {
  const expr = String(params.expr || '').trim();
  const note = String(params.note || '').trim();
  if (!expr || !note) throw new Error('Both expression/reference and meaning note are required.');
  const state = await loadAdreState();
  state.learnedExpressions = state.learnedExpressions || [];
  state.learnedExpressions.unshift({
    id: makeId('lex'),
    expr: expr.slice(0, 120),
    note: note.slice(0, 280),
    source: String(params.source || 'User taught in Chat').slice(0, 80),
    at: new Date().toISOString(),
  });
  state.learnedExpressions = state.learnedExpressions.slice(0, 300);
  pushAudit(state, 'learned-expression', `${expr} -> ${note.slice(0, 50)}`);
  await saveAdreState(state);
  return state;
}

export async function removeAdreLearnedExpression(id: string): Promise<AdreWorkspaceState> {
  const state = await loadAdreState();
  state.learnedExpressions = (state.learnedExpressions || []).filter((x) => x.id !== id);
  await saveAdreState(state);
  return state;
}

export async function addAdreGlossaryEntry(params: {
  lang: string;
  orig: string;
  tr: string;
  conf?: 'low' | 'medium' | 'high';
  registerTag?: AdreGlossaryEntry['registerTag'];
  toneLabel?: string;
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
    registerTag: params.registerTag || 'Not sure',
    toneLabel: params.toneLabel ? String(params.toneLabel).slice(0, 60) : undefined,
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
  if (patch.studioMode && patch.studioMode in ADRE_STUDIO_MODES) {
    state.prefs.studioMode = patch.studioMode;
    state.prefs.styleManuallyOverridden = patch.studioMode !== 'auto';
  }
  if (typeof patch.adaptationIntensity === 'number') {
    state.prefs.adaptationIntensity = Math.max(0, Math.min(100, Math.round(patch.adaptationIntensity)));
  }
  if (typeof patch.styleManuallyOverridden === 'boolean') {
    state.prefs.styleManuallyOverridden = patch.styleManuallyOverridden;
    if (!patch.styleManuallyOverridden) {
      state.prefs.studioMode = 'auto';
    }
  }
  if (patch.replyRuleVersion === 'v1' || patch.replyRuleVersion === 'off') {
    state.prefs.replyRuleVersion = patch.replyRuleVersion;
  }
  if (typeof patch.busyChatEnabled === 'boolean') {
    state.prefs.busyChatEnabled = patch.busyChatEnabled;
  }
  if (typeof patch.learnFromScripts === 'boolean') {
    state.prefs.learnFromScripts = patch.learnFromScripts;
  }
  if (typeof patch.learnFromConversations === 'boolean') {
    state.prefs.learnFromConversations = patch.learnFromConversations;
  }
  if (typeof patch.respondInKind === 'boolean') {
    state.prefs.respondInKind = patch.respondInKind;
  }
  if (typeof patch.sendDocs === 'boolean') {
    state.prefs.sendDocs = patch.sendDocs;
    state.prefs.contextMigrationApplied = true;
  }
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

