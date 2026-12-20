import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ChatImageAttachment,
  GeneratedImageKind,
  ImageAdapterKind,
  ImageIntentClassification,
  ImageIntentKind,
  ImageProviderAdapterConfig,
  ImageProviderAdapterStatus,
  ImageRouterPolicy,
  ImageServiceSnapshot,
  ImageSourceContext,
  MediaAsset,
} from '../src/types/media.ts';
import { routeAiCall } from './aiRouter.ts';

const MEDIA_STATE_FILE = path.resolve(process.cwd(), 'data', 'media_assets.json');
const IMAGE_ADAPTERS_FILE = path.resolve(process.cwd(), 'data', 'image-adapters.json');
const MEDIA_FILES_DIR = path.resolve(process.cwd(), 'data', 'media_files');

export const SYNTHETIC_WARNING_TEXT =
  'SYNTHETIC / AI-GENERATED VISUALIZATION — NOT PRIMARY EVIDENCE. Must not be represented as proof of real-world events or real identities.';

interface StoredImageAdaptersState {
  policy: ImageRouterPolicy;
  adapters: ImageProviderAdapterConfig[];
  lastErrorById: Record<string, string | null>;
  lastCheckedAtById: Record<string, string | null>;
}

const DEFAULT_IMAGE_ADAPTERS: ImageProviderAdapterConfig[] = [
  {
    id: 'openrouter-image-free',
    label: 'OpenRouter Image Generation',
    kind: 'openrouter_image',
    model: process.env.OPENROUTER_IMAGE_MODEL || 'black-forest-labs/flux.2-klein-4b',
    tier: 'free',
    enabled: true,
    priority: 95,
    envVarName: 'OPENROUTER_API_KEY',
    endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
    supportsEdit: true,
    supportsReferenceImage: true,
  },
  {
    id: 'huggingface-flux-free',
    label: 'Hugging Face Serverless FLUX',
    kind: 'huggingface_inference',
    model: process.env.HF_IMAGE_MODEL || 'black-forest-labs/FLUX.1-schnell',
    tier: 'free',
    enabled: true,
    priority: 85,
    envVarName: 'HF_TOKEN',
    endpointUrl: 'https://router.huggingface.co/hf-inference/models',
    supportsEdit: false,
    supportsReferenceImage: false,
  },
  {
    id: 'local-sd-webui',
    label: 'Local Stable Diffusion WebUI / Forge',
    kind: 'local_sd_webui',
    model: 'sd-local',
    tier: 'free',
    enabled: true,
    priority: 90,
    envVarName: 'SD_WEBUI_URL',
    supportsEdit: true,
    supportsReferenceImage: true,
  },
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
  },
  {
    id: 'openai-images-paid',
    label: 'OpenAI-Compatible Images API (Paid · Requires Auth)',
    kind: 'openai_images_compatible',
    model: 'gpt-image-1',
    tier: 'paid',
    enabled: false,
    priority: 20,
    envVarName: 'OPENAI_API_KEY',
    endpointUrl: 'https://api.openai.com/v1/images/generations',
    supportsEdit: true,
    supportsReferenceImage: true,
  },
];

const DEFAULT_IMAGE_POLICY: ImageRouterPolicy = {
  mode: 'auto',
  manualAdapterId: null,
  allowPaidUsage: false,
  paidAuthorizedAdapterIds: [],
};

function mediaId(prefix = 'img'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function resolveEnvValue(envVarName: string): string {
  const direct = String(process.env[envVarName] || '').trim();
  if (direct) return direct;
  if (envVarName === 'HF_TOKEN') {
    return String(process.env.HUGGINGFACE_API_KEY || '').trim();
  }
  return '';
}

function isPlaceholderKey(val: string): boolean {
  return !val || /^MY_|^YOUR_|^PLACEHOLDER/i.test(val);
}

function dimensionsFromAspect(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1344, height: 768 };
    case '9:16':
      return { width: 768, height: 1344 };
    case '4:3':
      return { width: 1152, height: 896 };
    case '3:4':
      return { width: 896, height: 1152 };
    default:
      return { width: 1024, height: 1024 };
  }
}

function openAiSizeFromAspect(aspectRatio: string): string {
  switch (aspectRatio) {
    case '16:9':
    case '4:3':
      return '1536x1024';
    case '9:16':
    case '3:4':
      return '1024x1536';
    default:
      return '1024x1024';
  }
}

function extFromMime(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes('svg')) return 'svg';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('webp')) return 'webp';
  return 'png';
}

function sanitizeSvgMarkup(rawSvg: string, width: number, height: number): string {
  let s = String(rawSvg || '').trim();
  const fence = s.match(/<svg[\s\S]*<\/svg>/i);
  if (!fence) {
    throw new Error('Vector generator did not return valid <svg> markup.');
  }
  s = fence[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|xlink:href)\s*=\s*(?:"(?:https?:|javascript:|data:text)[^"]*"|'(?:https?:|javascript:|data:text)[^']*')/gi, '');

  if (!/\bxmlns=/.test(s.slice(0, 180))) {
    s = s.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/\bviewBox=/.test(s.slice(0, 220))) {
    s = s.replace(/^<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`);
  }
  return s;
}

async function loadAdaptersState(): Promise<StoredImageAdaptersState> {
  try {
    const raw = await fs.readFile(IMAGE_ADAPTERS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredImageAdaptersState>;
    const existing = Array.isArray(parsed.adapters) ? parsed.adapters : [];
    const byId = new Map<string, ImageProviderAdapterConfig>();
    for (const def of DEFAULT_IMAGE_ADAPTERS) {
      byId.set(def.id, { ...def });
    }
    for (const custom of existing) {
      if (custom?.id) {
        const prev = byId.get(custom.id);
        byId.set(custom.id, prev ? { ...prev, ...custom } : custom);
      }
    }
    return {
      policy: { ...DEFAULT_IMAGE_POLICY, ...(parsed.policy || {}) },
      adapters: Array.from(byId.values()).sort((a, b) => b.priority - a.priority),
      lastErrorById: parsed.lastErrorById || {},
      lastCheckedAtById: parsed.lastCheckedAtById || {},
    };
  } catch {
    return {
      policy: { ...DEFAULT_IMAGE_POLICY },
      adapters: DEFAULT_IMAGE_ADAPTERS.map((a) => ({ ...a })),
      lastErrorById: {},
      lastCheckedAtById: {},
    };
  }
}

async function saveAdaptersState(st: StoredImageAdaptersState): Promise<void> {
  await fs.mkdir(path.dirname(IMAGE_ADAPTERS_FILE), { recursive: true });
  await fs.writeFile(IMAGE_ADAPTERS_FILE, JSON.stringify(st, null, 2), 'utf8');
}

async function loadAssetsFile(): Promise<MediaAsset[]> {
  try {
    const raw = await fs.readFile(MEDIA_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MediaAsset[]) : [];
  } catch {
    return [];
  }
}

async function saveAssetsFile(assets: MediaAsset[]): Promise<void> {
  await fs.mkdir(path.dirname(MEDIA_STATE_FILE), { recursive: true });
  await fs.writeFile(MEDIA_STATE_FILE, JSON.stringify(assets.slice(0, 250), null, 2), 'utf8');
}

function buildAdapterStatuses(st: StoredImageAdaptersState): ImageProviderAdapterStatus[] {
  return st.adapters.map((a) => {
    const val = resolveEnvValue(a.envVarName);
    const hasAnyRouterKey =
      a.kind === 'vector_svg_ai' &&
      (!isPlaceholderKey(resolveEnvValue('GEMINI_API_KEY')) ||
        !isPlaceholderKey(resolveEnvValue('OPENROUTER_API_KEY')) ||
        !isPlaceholderKey(resolveEnvValue('GROQ_API_KEY')) ||
        !isPlaceholderKey(resolveEnvValue('OLLAMA_BASE_URL')));
    const keyConfigured = a.kind === 'vector_svg_ai' ? hasAnyRouterKey : !isPlaceholderKey(val);
    const paidAuthorized =
      a.tier === 'free' ||
      (st.policy.allowPaidUsage && st.policy.paidAuthorizedAdapterIds.includes(a.id));

    let availability: ImageProviderAdapterStatus['availability'] = 'ready';
    let availabilityDetail =
      a.kind === 'vector_svg_ai'
        ? 'Ready via Free-Tier AI Router (generates crisp conceptual SVG illustrations, diagrams & report visuals).'
        : `Ready via server env ${a.envVarName} (${a.model}).`;

    if (!a.enabled) {
      availability = 'disabled';
      availabilityDetail = 'Adapter disabled in Image Router settings.';
    } else if (!keyConfigured) {
      availability = 'missing_key';
      availabilityDetail = `Set ${a.envVarName} in server environment / Secrets to enable ${a.label}.`;
    } else if (a.tier === 'paid' && !paidAuthorized) {
      availability = 'paid_locked';
      availabilityDetail = 'Paid adapter locked until explicitly authorized in Image Router policy.';
    }

    return {
      ...a,
      keyConfigured,
      availability,
      availabilityDetail,
      lastError: st.lastErrorById[a.id] || null,
      lastCheckedAt: st.lastCheckedAtById[a.id] || null,
    };
  });
}

export async function getImageServiceSnapshot(): Promise<ImageServiceSnapshot> {
  const [st, assets] = await Promise.all([loadAdaptersState(), loadAssetsFile()]);
  const adapters = buildAdapterStatuses(st);
  return {
    updatedAt: new Date().toISOString(),
    policy: st.policy,
    adapters,
    readyAdapterCount: adapters.filter((a) => a.availability === 'ready').length,
    assetsCount: assets.length,
  };
}

export async function updateImagePolicy(patch: Partial<ImageRouterPolicy>): Promise<ImageServiceSnapshot> {
  const st = await loadAdaptersState();
  st.policy = {
    ...st.policy,
    ...patch,
    paidAuthorizedAdapterIds: Array.isArray(patch.paidAuthorizedAdapterIds)
      ? patch.paidAuthorizedAdapterIds
      : st.policy.paidAuthorizedAdapterIds,
  };
  await saveAdaptersState(st);
  return getImageServiceSnapshot();
}

export async function updateImageAdapter(patch: {
  id: string;
  enabled?: boolean;
  model?: string;
  priority?: number;
}): Promise<ImageServiceSnapshot> {
  const st = await loadAdaptersState();
  const hit = st.adapters.find((a) => a.id === patch.id);
  if (!hit) throw new Error(`Unknown image adapter: ${patch.id}`);
  if (typeof patch.enabled === 'boolean') hit.enabled = patch.enabled;
  if (typeof patch.model === 'string' && patch.model.trim()) hit.model = patch.model.trim();
  if (typeof patch.priority === 'number' && Number.isFinite(patch.priority)) hit.priority = patch.priority;
  st.adapters.sort((a, b) => b.priority - a.priority);
  await saveAdaptersState(st);
  return getImageServiceSnapshot();
}

export async function registerImageAdapter(input: {
  label: string;
  kind: ImageAdapterKind;
  model: string;
  tier: 'free' | 'paid';
  envVarName: string;
  endpointUrl?: string;
  supportsEdit?: boolean;
  supportsReferenceImage?: boolean;
}): Promise<ImageServiceSnapshot> {
  const label = String(input.label || '').trim();
  const model = String(input.model || '').trim();
  const envVarName = String(input.envVarName || '').trim().toUpperCase();
  if (!label || !model || !envVarName) {
    throw new Error('Label, model, and environment variable name are required.');
  }
  if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(envVarName)) {
    throw new Error('Environment variable name must contain uppercase letters, digits, or underscores only.');
  }
  const st = await loadAdaptersState();
  const id = `img_adp_${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}_${crypto.randomBytes(2).toString('hex')}`;
  st.adapters.push({
    id,
    label,
    kind: input.kind,
    model,
    tier: input.tier === 'paid' ? 'paid' : 'free',
    enabled: input.tier === 'free',
    priority: input.tier === 'free' ? 88 : 15,
    envVarName,
    endpointUrl: input.endpointUrl ? String(input.endpointUrl).trim() : undefined,
    supportsEdit: Boolean(input.supportsEdit),
    supportsReferenceImage: Boolean(input.supportsReferenceImage),
  });
  st.adapters.sort((a, b) => b.priority - a.priority);
  await saveAdaptersState(st);
  return getImageServiceSnapshot();
}

export async function probeImageAdapter(adapterId: string): Promise<{
  ok: boolean;
  message: string;
  snapshot: ImageServiceSnapshot;
}> {
  const st = await loadAdaptersState();
  const adapter = st.adapters.find((a) => a.id === adapterId);
  if (!adapter) throw new Error(`Adapter "${adapterId}" not found.`);
  const secret = resolveEnvValue(adapter.envVarName);
  const now = new Date().toISOString();
  st.lastCheckedAtById[adapter.id] = now;

  if (isPlaceholderKey(secret)) {
    const msg = `Environment variable ${adapter.envVarName} is not configured on the server.`;
    st.lastErrorById[adapter.id] = msg;
    await saveAdaptersState(st);
    return { ok: false, message: msg, snapshot: await getImageServiceSnapshot() };
  }

  try {
    if (adapter.kind === 'local_sd_webui') {
      const base = secret.replace(/\/$/, '');
      const res = await fetch(`${base}/sdapi/v1/sd-models`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`Local WebUI HTTP ${res.status}`);
      st.lastErrorById[adapter.id] = null;
      await saveAdaptersState(st);
      return { ok: true, message: `Connected to local Stable Diffusion WebUI (${base}).`, snapshot: await getImageServiceSnapshot() };
    }
    if (adapter.kind === 'openrouter_image') {
      const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`OpenRouter auth check HTTP ${res.status}`);
      st.lastErrorById[adapter.id] = null;
      await saveAdaptersState(st);
      return { ok: true, message: `OpenRouter key verified for image adapter (${adapter.model}).`, snapshot: await getImageServiceSnapshot() };
    }
    if (adapter.kind === 'huggingface_inference') {
      const res = await fetch('https://huggingface.co/api/whoami-v2', {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`Hugging Face auth HTTP ${res.status}`);
      st.lastErrorById[adapter.id] = null;
      await saveAdaptersState(st);
      return { ok: true, message: `Hugging Face token verified for ${adapter.model}.`, snapshot: await getImageServiceSnapshot() };
    }
    if (adapter.kind === 'vector_svg_ai') {
      const testRes = await routeAiCall<string>({
        taskType: 'preliminary',
        complexity: 'simple',
        requiresJson: false,
        systemInstruction: 'Return only the text SVG_OK.',
        prompt: 'Reply with SVG_OK.',
      });
      st.lastErrorById[adapter.id] = null;
      await saveAdaptersState(st);
      return {
        ok: true,
        message: `Vector SVG Synthesizer connected via ${testRes.providerLabel} (${testRes.model}).`,
        snapshot: await getImageServiceSnapshot(),
      };
    }
    st.lastErrorById[adapter.id] = null;
    await saveAdaptersState(st);
    return { ok: true, message: `Server env ${adapter.envVarName} is present for ${adapter.label}.`, snapshot: await getImageServiceSnapshot() };
  } catch (err: any) {
    const msg = err?.message || 'Probe failed.';
    st.lastErrorById[adapter.id] = msg;
    await saveAdaptersState(st);
    return { ok: false, message: msg, snapshot: await getImageServiceSnapshot() };
  }
}

export async function listMediaAssets(filter?: { caseId?: string }): Promise<MediaAsset[]> {
  const assets = await loadAssetsFile();
  const sorted = assets.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (filter?.caseId) {
    // Shared library across all contexts, putting active project assets first
    return [
      ...sorted.filter((a) => a.caseId === filter.caseId),
      ...sorted.filter((a) => a.caseId !== filter.caseId),
    ];
  }
  return sorted;
}

export async function getMediaAssetById(id: string): Promise<MediaAsset | null> {
  const assets = await loadAssetsFile();
  return assets.find((a) => a.id === id) || null;
}

export async function readMediaAssetFile(id: string): Promise<{
  asset: MediaAsset;
  buffer: Buffer;
  mimeType: string;
} | null> {
  const asset = await getMediaAssetById(id);
  if (!asset) return null;
  const ext = extFromMime(asset.mimeType);
  const filePath = path.join(MEDIA_FILES_DIR, `${asset.id}.${ext}`);
  try {
    const buffer = await fs.readFile(filePath);
    return { asset, buffer, mimeType: asset.mimeType };
  } catch {
    return null;
  }
}

async function persistAssetBytes(
  buffer: Buffer,
  mimeType: string,
  meta: Omit<
    MediaAsset,
    'id' | 'mimeType' | 'bytes' | 'sha256' | 'url' | 'isEvidence' | 'syntheticWarning' | 'createdAt'
  >
): Promise<MediaAsset> {
  const id = mediaId('asset');
  const ext = extFromMime(mimeType);
  await fs.mkdir(MEDIA_FILES_DIR, { recursive: true });
  const filePath = path.join(MEDIA_FILES_DIR, `${id}.${ext}`);
  await fs.writeFile(filePath, buffer);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  const asset: MediaAsset = {
    ...meta,
    id,
    mimeType,
    bytes: buffer.length,
    sha256,
    isEvidence: false,
    syntheticWarning:
      meta.origin === 'uploaded_reference'
        ? 'USER-SUPPLIED REFERENCE IMAGE — Verify provenance independently before treating as evidence.'
        : SYNTHETIC_WARNING_TEXT,
    url: `/api/media/assets/${id}/content`,
    createdAt: new Date().toISOString(),
  };

  const assets = await loadAssetsFile();
  assets.unshift(asset);
  await saveAssetsFile(assets);
  return asset;
}

export async function saveUploadedReferenceAsset(input: {
  name: string;
  dataUrl: string;
  caseId?: string;
  caseTitle?: string;
  sourceContext: ImageSourceContext;
  authorized: boolean;
}): Promise<MediaAsset> {
  const match = String(input.dataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('Reference image must be a valid PNG, JPEG, or WebP data URL.');
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
    throw new Error('Reference image must be non-empty and under 8 MB.');
  }
  return persistAssetBytes(buffer, mimeType, {
    title: String(input.name || 'Uploaded Reference').slice(0, 80),
    prompt: `Uploaded reference image: ${input.name}`,
    kind: 'edited_asset',
    origin: 'uploaded_reference',
    providerId: 'user-upload',
    providerLabel: 'User Reference Upload',
    model: 'reference',
    aspectRatio: '1:1',
    sourceContext: input.sourceContext,
    caseId: input.caseId,
    caseTitle: input.caseTitle,
    referenceAuthorized: Boolean(input.authorized),
    savedToStudio: true,
    savedToProject: Boolean(input.caseId),
    insertedIntoReport: false,
    privacyReviewed: Boolean(input.authorized),
    privacyNote: input.authorized
      ? 'User authorised reference image for transformation/discussion.'
      : 'Uploaded for discussion/inspection only (AI image transformation not authorised).',
  });
}

export async function updateMediaAsset(
  id: string,
  patch: {
    savedToStudio?: boolean;
    savedToProject?: boolean;
    insertedIntoReport?: boolean;
    caseId?: string;
    caseTitle?: string;
    title?: string;
    privacyReviewed?: boolean;
    referenceAuthorized?: boolean;
  }
): Promise<MediaAsset> {
  const assets = await loadAssetsFile();
  const idx = assets.findIndex((a) => a.id === id);
  if (idx < 0) throw new Error('Media asset not found.');
  const cur = assets[idx];
  const updated: MediaAsset = {
    ...cur,
    ...patch,
    isEvidence: false,
  };
  assets[idx] = updated;
  await saveAssetsFile(assets);
  return updated;
}

export function assetToChatAttachment(asset: MediaAsset): ChatImageAttachment {
  return {
    assetId: asset.id,
    url: asset.url,
    title: asset.title,
    origin: asset.origin,
    kind: asset.kind,
    prompt: asset.prompt,
    providerLabel: asset.providerLabel,
    model: asset.model,
    mimeType: asset.mimeType,
    sha256: asset.sha256,
    syntheticWarning: asset.syntheticWarning,
    savedToStudio: asset.savedToStudio,
    savedToProject: asset.savedToProject,
    insertedIntoReport: asset.insertedIntoReport,
  };
}

function checkImageIntegrityAndPrivacy(text: string): { blocked: boolean; reason?: string } {
  const lower = text.toLowerCase();
  if (
    /\b(fake|forge|fabricate|falsify|counterfeit|deepfake)\b.*\b(photo|photograph|evidence|id|passport|driver'?s license|signature|document|receipt|cctv|surveillance|screenshot)\b/i.test(lower) ||
    /\b(photorealistic|real\s+photo|convincing\s+photo)\b.*\b(proving|evidence\s+that|showing\s+(the\s+)?(politician|official|person|ceo|minister|suspect))\b/i.test(lower) ||
    /\bproof\s+of\s+real[- ]world\b/i.test(lower)
  ) {
    return {
      blocked: true,
      reason:
        'Blocked by Evidence & Privacy Integrity Gate: SCAVENGER and ADRE cannot fabricate photographic proof of real-world events, counterfeit documents, or realistic likenesses of identifiable individuals. Request a clearly labeled conceptual diagram or fictional illustration instead.',
    };
  }
  return { blocked: false };
}

function detectAspectRatio(text: string): ImageIntentClassification['aspectRatio'] {
  const lower = text.toLowerCase();
  if (/\b(16:9|widescreen|wide|banner|landscape|timeline|horizontal)\b/.test(lower)) return '16:9';
  if (/\b(9:16|vertical|mobile|story|portrait\s+screen)\b/.test(lower)) return '9:16';
  if (/\b(4:3|slide|presentation)\b/.test(lower)) return '4:3';
  if (/\b(3:4|portrait|poster)\b/.test(lower)) return '3:4';
  return '1:1';
}

function detectImageKind(text: string, intent: ImageIntentKind): GeneratedImageKind {
  if (intent === 'edit_existing') return 'edited_asset';
  const lower = text.toLowerCase();
  if (/\b(diagram|flowchart|flow\s+chart|schema|network\s+map|org\s+chart|architecture|infographic|timeline\s+visual|chart)\b/.test(lower)) {
    return 'diagram';
  }
  if (/\b(report\s+visual|figure|briefing\s+graphic|cover\s+visual)\b/.test(lower)) {
    return 'report_visual';
  }
  if (/\b(painting|watercolor|oil|surreal|abstract|poster|artwork|concept\s+art|sketch)\b/.test(lower)) {
    return 'artwork';
  }
  return 'illustration';
}

function heuristicClassifyIntent(params: {
  message: string;
  hasReferenceImage: boolean;
  recentImageInConvo: boolean;
  caseQuestion?: string;
}): ImageIntentClassification {
  const msg = params.message.trim();
  const lower = msg.toLowerCase();
  const integrity = checkImageIntegrityAndPrivacy(msg);
  if (integrity.blocked) {
    return {
      intent: 'generate_new',
      shouldGenerate: false,
      imageKind: 'illustration',
      refinedPrompt: msg,
      aspectRatio: '1:1',
      safetyBlocked: true,
      safetyReason: integrity.reason,
      rationale: 'Blocked deceptive / real-identity image fabrication request.',
    };
  }

  const mentionsImageWord = /\b(image|picture|photo|photograph|illustration|diagram|graphic|visual|drawing|artwork|sketch|infographic|flowchart|poster|scene)\b/i.test(lower);

  // Explicit discussion / questions ABOUT an image (DO NOT GENERATE)
  const isQuestionAboutImage =
    /\b(what('?s| is) in (this|the|that) (image|picture|photo|diagram|visual)|explain (this|the|that) (image|picture|photo|diagram|visual)|describe (this|the|that) (image|picture|photo|diagram)|tell me about (this|the|that) (image|picture|photo)|analyze|analyse|inspect|interpret|what does (this|the) (image|diagram|photo) show|why does (this|the) image|is (this|that) (image|photo) (real|fake|edited|ai))\b/i.test(lower) ||
    (mentionsImageWord && /^\s*(what|why|how|who|when|where|can you explain|does this|do you see|tell me)\b/i.test(lower) && !/\b(make|create|generate|draw|render|design|edit|change|produce|illustrate)\b/i.test(lower));

  if (isQuestionAboutImage) {
    const isExplain = /\b(explain|describe|break down|summarize|summarise|what('?s| is) in|what does .* show)\b/i.test(lower);
    return {
      intent: isExplain ? 'explain_existing' : 'discuss_or_question',
      shouldGenerate: false,
      imageKind: 'illustration',
      refinedPrompt: msg,
      aspectRatio: '1:1',
      safetyBlocked: false,
      rationale: 'User is asking about or requesting an explanation of an existing image; do not generate a new image.',
    };
  }

  // Edit / refine / regenerate follow-up
  const hasActiveVisual = params.hasReferenceImage || params.recentImageInConvo;
  const isEditOrFollowUp =
    /\b(edit|modify|refine|regenerate|re-generate|recreate|restyle|adjust|tweak|redo|try again|make (the |this |that )?(image|it|background|colors?|style|diagram)|add .* to (the |this |that )?(image|diagram|picture|visual)|remove .* from (the |this |that )?(image|diagram|picture)|change (the |this |that )?(image|it|background|color|colors|lighting|mood|text)|zoom (in|out)|darker|brighter|warmer|cooler|wider|vertical)\b/i.test(lower) &&
    (hasActiveVisual || mentionsImageWord || /\b(regenerate|re-generate|it|that)\b/i.test(lower));

  if (isEditOrFollowUp && hasActiveVisual) {
    return {
      intent: 'edit_existing',
      shouldGenerate: true,
      imageKind: 'edited_asset',
      refinedPrompt: msg,
      aspectRatio: detectAspectRatio(msg),
      safetyBlocked: false,
      rationale: 'Follow-up edit/refinement instruction referencing an existing or uploaded image.',
    };
  }

  // Fictional illustration for an investigation
  const isFictionalIllustration =
    /\b(fictional|conceptual|speculative|illustrative|hypothetical|artist'?s?\s+impression|storyboard|symbolic)\b.*\b(illustration|image|visual|scene|diagram|artwork|picture)\b/i.test(lower) ||
    (/\b(illustrate|illustration|visualise|visualize)\b/i.test(lower) && Boolean(params.caseQuestion));

  if (isFictionalIllustration) {
    return {
      intent: 'fictional_illustration',
      shouldGenerate: true,
      imageKind: 'illustration',
      refinedPrompt: params.caseQuestion
        ? `${msg}. Clear non-photographic editorial/conceptual illustration (not documentary proof). Context: ${params.caseQuestion.slice(0, 180)}`
        : msg,
      aspectRatio: detectAspectRatio(msg),
      safetyBlocked: false,
      rationale: 'User requested a clearly conceptual/fictional illustration for investigation context.',
    };
  }

  // New image creation request (handles both detailed descriptions and short commands like "Create an image")
  const isBareCreateVerb =
    /^\s*(?:please\s+)?(?:can you\s+|could you\s+|help me\s+)?(?:generate|create|draw|render|design|illustrate|paint|sketch|make|produce)\s+(?:a|an|me\s+a|me\s+an|the|some)?\s*(?:new\s+)?(?:image|picture|illustration|diagram|flowchart|infographic|artwork|visual|graphic|poster|scene)\b/i.test(
      lower
    );

  const isGenerateNew =
    isBareCreateVerb ||
    /\b(generate|create|draw|render|design|illustrate|paint|sketch|make|produce)\s+(a|an|me\s+a|me\s+an|the|some)?\s*(new\s+)?(clean\s+|detailed\s+|conceptual\s+|simple\s+|technical\s+|editorial\s+|modern\s+|fictional\s+|dark\s+|minimalist\s+)?(image|picture|illustration|diagram|flowchart|infographic|artwork|visual|chart\s+visual|graphic|poster|portrait|scene|banner|logo|icon|map\s+graphic)\b/i.test(
      lower
    ) ||
    /\b(turn|convert)\s+this\s+into\s+(an?\s+)?(image|diagram|visual|illustration|infographic)\b/i.test(lower);

  if (isGenerateNew) {
    const strippedGeneric = lower
      .replace(/^(?:please\s+)?(?:can you\s+|could you\s+|help me\s+)?(?:generate|create|draw|render|design|illustrate|paint|sketch|make|produce)\s+(?:a|an|me\s+a|me\s+an|the|some)?\s*(?:new\s+)?(?:image|picture|illustration|diagram|flowchart|infographic|artwork|visual|graphic|poster|scene)\b/i, '')
      .replace(/^\s*(?:please|now|for me)\s*/i, '')
      .trim();
    const enrichedPrompt =
      strippedGeneric.length >= 3
        ? msg
        : params.caseQuestion
          ? `Create a clear conceptual editorial illustration exploring the investigation topic: ${params.caseQuestion.slice(0, 180)}`
          : 'Create an editorial geometric and atmospheric landscape artwork representing curiosity, signal tracing, and analytical clarity';
    return {
      intent: 'generate_new',
      shouldGenerate: true,
      imageKind: detectImageKind(msg, 'generate_new'),
      refinedPrompt: enrichedPrompt,
      aspectRatio: detectAspectRatio(msg),
      safetyBlocked: false,
      rationale: 'Explicit conversational request to generate a new visual asset.',
    };
  }

  return {
    intent: 'discuss_or_question',
    shouldGenerate: false,
    imageKind: 'illustration',
    refinedPrompt: msg,
    aspectRatio: '1:1',
    safetyBlocked: false,
    rationale: 'Standard conversational query (no image generation requested).',
  };
}

export async function classifyConversationalImageIntent(params: {
  message: string;
  hasReferenceImage: boolean;
  recentImagePrompt?: string;
  caseQuestion?: string;
}): Promise<ImageIntentClassification> {
  const heuristic = heuristicClassifyIntent({
    message: params.message,
    hasReferenceImage: params.hasReferenceImage,
    recentImagePrompt: params.recentImagePrompt,
    recentImageInConvo: Boolean(params.recentImagePrompt),
    caseQuestion: params.caseQuestion,
  } as any);

  if (heuristic.safetyBlocked) return heuristic;

  // Ambiguous short follow-ups when an image was recently generated or discussed — consult AI Router if healthy
  const lower = params.message.toLowerCase();
  const mightBeImageTurn =
    params.hasReferenceImage ||
    Boolean(params.recentImagePrompt) ||
    /\b(image|picture|photo|diagram|illustration|visual|draw|sketch|artwork|infographic|render)\b/i.test(lower);

  if (!mightBeImageTurn) return heuristic;

  try {
    const aiRes = await routeAiCall<{
      intent: ImageIntentKind;
      shouldGenerate: boolean;
      imageKind: GeneratedImageKind;
      refinedPrompt: string;
      aspectRatio: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
      rationale: string;
    }>({
      taskType: 'preliminary',
      complexity: 'simple',
      requiresJson: true,
      systemInstruction: `Classify whether a chat turn asks to GENERATE/EDIT an image or merely DISCUSS/QUESTION/EXPLAIN an existing image.
Strict categories:
- "discuss_or_question": user asks a question about or discusses an image -> shouldGenerate MUST be false
- "explain_existing": user asks for an explanation or description of an existing image -> shouldGenerate MUST be false
- "generate_new": user asks to create a new image/diagram/artwork/visual -> shouldGenerate MUST be true
- "edit_existing": user asks to modify, refine, regenerate, or tweak a previous or uploaded image -> shouldGenerate MUST be true
- "fictional_illustration": user asks for a conceptual/fictional illustration for an investigation -> shouldGenerate MUST be true
Return JSON: {"intent":"...","shouldGenerate":boolean,"imageKind":"illustration|diagram|artwork|report_visual|edited_asset","refinedPrompt":"clean English image prompt if generating","aspectRatio":"1:1|16:9|4:3|3:4|9:16","rationale":"1 short sentence"}`,
      prompt: `User message: "${params.message}"\nHas attached/selected reference image: ${params.hasReferenceImage}\nPrevious image prompt in conversation: ${params.recentImagePrompt || 'None'}\nActive investigation question: ${params.caseQuestion || 'None'}`,
    });

    const d = aiRes.data;
    if (d && typeof d.shouldGenerate === 'boolean' && d.intent) {
      const validIntents: ImageIntentKind[] = [
        'discuss_or_question',
        'explain_existing',
        'generate_new',
        'edit_existing',
        'fictional_illustration',
      ];
      if (validIntents.includes(d.intent)) {
        const strictShouldGen =
          d.intent === 'generate_new' || d.intent === 'edit_existing' || d.intent === 'fictional_illustration';
        return {
          intent: d.intent,
          shouldGenerate: strictShouldGen,
          imageKind: d.imageKind || heuristic.imageKind,
          refinedPrompt: String(d.refinedPrompt || heuristic.refinedPrompt).trim(),
          aspectRatio: ['1:1', '16:9', '4:3', '3:4', '9:16'].includes(d.aspectRatio)
            ? d.aspectRatio
            : heuristic.aspectRatio,
          safetyBlocked: false,
          rationale: String(d.rationale || heuristic.rationale),
        };
      }
    }
  } catch {
    // Fall back to deterministic classifier cleanly
  }

  return heuristic;
}

export async function generateOrEditImageShared(input: {
  prompt: string;
  kind?: GeneratedImageKind;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  sourceContext: ImageSourceContext;
  caseId?: string;
  caseTitle?: string;
  convoId?: string;
  parentAssetId?: string;
  referenceAssetId?: string;
  referenceAuthorized?: boolean;
  preferredAdapterId?: string;
  title?: string;
}): Promise<
  | { ok: true; asset: MediaAsset; attachment: ChatImageAttachment }
  | { ok: false; error: string; availabilityDetail: string; adapters: ImageProviderAdapterStatus[] }
> {
  const cleanPrompt = String(input.prompt || '').trim();
  if (!cleanPrompt) {
    const snap = await getImageServiceSnapshot();
    return {
      ok: false,
      error: 'An image prompt is required.',
      availabilityDetail: 'Empty prompt.',
      adapters: snap.adapters,
    };
  }

  const integrity = checkImageIntegrityAndPrivacy(cleanPrompt);
  if (integrity.blocked) {
    const snap = await getImageServiceSnapshot();
    return {
      ok: false,
      error: integrity.reason || 'Blocked by integrity guardrail.',
      availabilityDetail: integrity.reason || 'Integrity policy block.',
      adapters: snap.adapters,
    };
  }

  // Reference image handling & authorization check
  let refDataUrl: string | null = null;
  let refSvgText: string | null = null;
  let refAsset: MediaAsset | null = null;
  const targetRefId = input.referenceAssetId || input.parentAssetId;
  if (targetRefId) {
    const file = await readMediaAssetFile(targetRefId);
    if (file) {
      refAsset = file.asset;
      const authorized = Boolean(input.referenceAuthorized || file.asset.referenceAuthorized || file.asset.origin !== 'uploaded_reference');
      if (!authorized) {
        const snap = await getImageServiceSnapshot();
        return {
          ok: false,
          error:
            'Reference image use is not authorised. Enable the "Authorise reference image for AI transformation" checkbox before generating variations or edits from an uploaded photo.',
          availabilityDetail: 'Reference image requires explicit user authorisation.',
          adapters: snap.adapters,
        };
      }
      if (file.mimeType.includes('svg')) {
        refSvgText = file.buffer.toString('utf8');
      } else {
        refDataUrl = `data:${file.mimeType};base64,${file.buffer.toString('base64')}`;
      }
    }
  }

  const st = await loadAdaptersState();
  const statuses = buildAdapterStatuses(st);
  let candidates = statuses.filter((a) => a.availability === 'ready');

  if (input.preferredAdapterId) {
    const preferred = candidates.find((c) => c.id === input.preferredAdapterId);
    if (preferred) {
      candidates = [preferred, ...candidates.filter((c) => c.id !== preferred.id)];
    }
  } else if (st.policy.mode === 'manual' && st.policy.manualAdapterId) {
    const manual = candidates.find((c) => c.id === st.policy.manualAdapterId);
    if (manual) {
      candidates = [manual, ...candidates.filter((c) => c.id !== manual.id)];
    }
  }

  if (candidates.length === 0) {
    const reasons = statuses.map((s) => `${s.label}: ${s.availabilityDetail}`).join(' | ');
    return {
      ok: false,
      error:
        'Image generation is currently unavailable because no image-capable provider adapter is active on the server.',
      availabilityDetail: `Unavailable (${reasons}). Set a supported provider secret such as OPENROUTER_API_KEY (free OpenRouter image model), HF_TOKEN (Hugging Face Inference), or SD_WEBUI_URL (local Stable Diffusion WebUI) in server secrets / .env.`,
      adapters: statuses,
    };
  }

  const aspectRatio = input.aspectRatio || '1:1';
  const dims = dimensionsFromAspect(aspectRatio);
  const effectivePrompt = refAsset
    ? `${cleanPrompt} (Derived from reference: "${refAsset.title}". Clearly synthetic non-evidentiary visual.)`
    : cleanPrompt;

  const adapterErrors: string[] = [];

  for (const adapter of candidates) {
    const secret = resolveEnvValue(adapter.envVarName);
    st.lastCheckedAtById[adapter.id] = new Date().toISOString();
    try {
      let outBuffer: Buffer | null = null;
      let outMime = 'image/png';

      let usedModelName = adapter.model;
      if (adapter.kind === 'openrouter_image') {
        const contentParts: any[] = [{ type: 'text', text: effectivePrompt }];
        if (refDataUrl && adapter.supportsReferenceImage) {
          contentParts.unshift({ type: 'image_url', image_url: { url: refDataUrl } });
        }
        const res = await fetch(adapter.endpointUrl || 'https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: adapter.model,
            messages: [{ role: 'user', content: contentParts.length === 1 ? effectivePrompt : contentParts }],
            modalities: ['image', 'text'],
            image_config: { aspect_ratio: aspectRatio },
          }),
          signal: AbortSignal.timeout(45000),
        });
        const json: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error?.message || `OpenRouter HTTP ${res.status}`);
        }
        const imgUrl: string =
          json?.choices?.[0]?.message?.images?.[0]?.image_url?.url ||
          json?.choices?.[0]?.message?.images?.[0]?.url ||
          '';
        if (!imgUrl) throw new Error('OpenRouter returned no image payload for this model.');
        if (imgUrl.startsWith('data:')) {
          const dm = imgUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
          if (!dm) throw new Error('Invalid base64 image payload from OpenRouter.');
          outMime = dm[1];
          outBuffer = Buffer.from(dm[2], 'base64');
        } else {
          const dl = await fetch(imgUrl, { signal: AbortSignal.timeout(15000) });
          if (!dl.ok) throw new Error(`Image fetch HTTP ${dl.status}`);
          outMime = (dl.headers.get('content-type') || 'image/png').split(';')[0];
          outBuffer = Buffer.from(await dl.arrayBuffer());
        }
      } else if (adapter.kind === 'huggingface_inference') {
        const base = (adapter.endpointUrl || 'https://router.huggingface.co/hf-inference/models').replace(/\/$/, '');
        const res = await fetch(`${base}/${encodeURIComponent(adapter.model)}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            inputs: effectivePrompt,
            parameters: { width: dims.width, height: dims.height },
          }),
          signal: AbortSignal.timeout(60000),
        });
        if (!res.ok) {
          const errTxt = await res.text().catch(() => '');
          throw new Error(`Hugging Face HTTP ${res.status}${errTxt ? `: ${errTxt.slice(0, 140)}` : ''}`);
        }
        const ct = (res.headers.get('content-type') || 'image/png').toLowerCase();
        if (!ct.startsWith('image/')) {
          throw new Error(`Expected image response from Hugging Face, received ${ct}`);
        }
        outMime = ct.split(';')[0];
        outBuffer = Buffer.from(await res.arrayBuffer());
      } else if (adapter.kind === 'local_sd_webui') {
        const base = secret.replace(/\/$/, '');
        const endpoint = refDataUrl ? `${base}/sdapi/v1/img2img` : `${base}/sdapi/v1/txt2img`;
        const bodyPayload: any = {
          prompt: effectivePrompt,
          width: dims.width,
          height: dims.height,
          steps: 24,
        };
        if (refDataUrl) {
          bodyPayload.init_images = [refDataUrl];
          bodyPayload.denoising_strength = 0.62;
        }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
          signal: AbortSignal.timeout(90000),
        });
        const json: any = await res.json().catch(() => ({}));
        if (!res.ok || !json?.images?.[0]) {
          throw new Error(`Local SD WebUI HTTP ${res.status}`);
        }
        outMime = 'image/png';
        outBuffer = Buffer.from(String(json.images[0]), 'base64');
      } else if (adapter.kind === 'vector_svg_ai') {
        const svgWidth = dims.width;
        const svgHeight = dims.height;
        const kindLabel = input.kind || (refAsset ? 'edited_asset' : 'illustration');
        const editContext = refSvgText
          ? `\n\nEXISTING SVG TO MODIFY/REFINE:\n${refSvgText.slice(0, 9500)}\nApply the user's requested edits cleanly to this SVG while preserving clear composition.`
          : refAsset
            ? `\n\nREFERENCE ASSET CONTEXT: Title="${refAsset.title}", Original Prompt="${refAsset.prompt}". Create a new stylized vector visual adapting this concept per the user's instruction.`
            : '';
        const routedSvg = await routeAiCall<string>({
          taskType: 'preliminary',
          complexity: 'moderate',
          requiresJson: false,
          systemInstruction: `You are an expert vector illustrator, information designer, and diagram artist.
Return ONLY valid standalone SVG markup starting with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}"> and ending with </svg>. No markdown fences, no commentary.
Design standards:
- Rich, cohesive visual craft: multi-stop linear/radial <defs> gradients, crisp typography, balanced composition, clean layered shapes, subtle lighting/depth, icons or clear node connectors when diagramming.
- Ensure every text label has strong contrast against its background and generous padding so labels never overlap or clip outside viewBox (0..${svgWidth}, 0..${svgHeight}).
- Include a subtle, tasteful bottom caption bar reading "CONCEPTUAL SYNTHETIC VISUAL · NOT EVIDENCE" in small clean type.
- Strictly NO <script>, NO event handlers (onload/onclick), NO <foreignObject>, NO external URLs.`,
          prompt: `Visual kind: ${kindLabel}\nAspect ratio: ${aspectRatio} (${svgWidth}x${svgHeight})\n${input.caseTitle ? `Investigation context: ${input.caseTitle}\n` : ''}Request: ${effectivePrompt}${editContext}`,
        });
        const rawSvg = typeof routedSvg.data === 'string' ? routedSvg.data : routedSvg.rawText;
        const cleanSvg = sanitizeSvgMarkup(rawSvg, svgWidth, svgHeight);
        outMime = 'image/svg+xml';
        outBuffer = Buffer.from(cleanSvg, 'utf8');
        usedModelName = `${routedSvg.providerLabel} · ${routedSvg.model}`;
      } else if (adapter.kind === 'openai_images_compatible') {
        const res = await fetch(adapter.endpointUrl || 'https://api.openai.com/v1/images/generations', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: adapter.model,
            prompt: effectivePrompt,
            size: openAiSizeFromAspect(aspectRatio),
            n: 1,
          }),
          signal: AbortSignal.timeout(60000),
        });
        const json: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error?.message || `Images API HTTP ${res.status}`);
        }
        const b64 = json?.data?.[0]?.b64_json;
        const remoteUrl = json?.data?.[0]?.url;
        if (b64) {
          outMime = 'image/png';
          outBuffer = Buffer.from(String(b64), 'base64');
        } else if (remoteUrl) {
          const dl = await fetch(remoteUrl, { signal: AbortSignal.timeout(15000) });
          if (!dl.ok) throw new Error(`Remote image HTTP ${dl.status}`);
          outMime = (dl.headers.get('content-type') || 'image/png').split(';')[0];
          outBuffer = Buffer.from(await dl.arrayBuffer());
        } else {
          throw new Error('Images API returned no image bytes or URL.');
        }
      }

      if (!outBuffer || outBuffer.length === 0) {
        throw new Error('Adapter returned empty image buffer.');
      }

      st.lastErrorById[adapter.id] = null;
      await saveAdaptersState(st);

      const savedAsset = await persistAssetBytes(outBuffer, outMime, {
        title: input.title || cleanPrompt.slice(0, 64),
        prompt: cleanPrompt,
        revisedPrompt: effectivePrompt !== cleanPrompt ? effectivePrompt : undefined,
        kind: input.kind || (refAsset ? 'edited_asset' : 'illustration'),
        origin: refAsset ? 'edited_derived' : 'generated_synthetic',
        providerId: adapter.id,
        providerLabel: adapter.label,
        model: usedModelName,
        aspectRatio,
        width: dims.width,
        height: dims.height,
        sourceContext: input.sourceContext,
        caseId: input.caseId,
        caseTitle: input.caseTitle,
        convoId: input.convoId,
        parentAssetId: refAsset?.id,
        referenceAssetId: input.referenceAssetId,
        referenceAuthorized: Boolean(input.referenceAuthorized),
        savedToStudio: true,
        savedToProject: Boolean(input.caseId),
        insertedIntoReport: false,
        privacyReviewed: true,
        privacyNote: 'Synthetic image labeled non-evidentiary.',
      });

      return {
        ok: true,
        asset: savedAsset,
        attachment: assetToChatAttachment(savedAsset),
      };
    } catch (err: any) {
      const msg = err?.message || String(err);
      st.lastErrorById[adapter.id] = msg;
      adapterErrors.push(`${adapter.label} (${adapter.model}): ${msg}`);
    }
  }

  await saveAdaptersState(st);
  return {
    ok: false,
    error: `All active image-generation adapters failed (${adapterErrors.length} attempted).`,
    availabilityDetail: adapterErrors.join(' | '),
    adapters: buildAdapterStatuses(st),
  };
}

export async function discussOrExplainImage(input: {
  question: string;
  assetId: string;
  intent: 'discuss_or_question' | 'explain_existing';
}): Promise<{ replyText: string; usedModel: string | null }> {
  const file = await readMediaAssetFile(input.assetId);
  if (!file) {
    return {
      replyText:
        'I cannot inspect that image because the image file could not be found in the shared asset library.',
      usedModel: null,
    };
  }
  const { asset, buffer, mimeType } = file;
  const metaSummary = `Asset: "${asset.title}" | Origin: ${asset.origin} | Kind: ${asset.kind} | Provider: ${asset.providerLabel} (${asset.model}) | Prompt/Notes: "${asset.prompt}" | SHA-256: ${asset.sha256.slice(0, 16)}… | Warning: ${asset.syntheticWarning}`;
  const svgSnippet = mimeType.includes('svg')
    ? `\n\nVector SVG structure & labels inside the image:\n${buffer.toString('utf8').slice(0, 6000)}`
    : '';

  // Try free text AI via shared aiRouter (never forces generation)
  try {
    const routed = await routeAiCall<string>({
      taskType: 'preliminary',
      complexity: 'moderate',
      requiresJson: false,
      systemInstruction: `You are answering a user's question or explaining an image inside SCAVENGER/ADRE. DO NOT generate a new image. Keep evidence integrity strict: distinguish synthetic assets from primary photographic evidence, and never invent visual details you cannot verify.`,
      prompt: `User question about image (${input.intent}): "${input.question}"\nRecorded asset metadata:\n${metaSummary}${svgSnippet}\n\n${svgSnippet ? 'Explain clearly using the actual SVG elements and labels above.' : 'Explain clearly based on the recorded metadata and context, noting that pixel-level inspection of uploaded/raster photos requires opening it in Photo Studio.'}`,
    });
    const txt = typeof routed.data === 'string' ? routed.data : routed.rawText;
    return {
      replyText: `${txt.trim()}\n\n[Image Asset Record · ${asset.origin === 'uploaded_reference' ? 'User Reference' : 'Synthetic Visual'} · SHA-256 ${asset.sha256.slice(0, 12)}…]`,
      usedModel: `${routed.providerLabel} (${routed.model})`,
    };
  } catch {
    return {
      replyText: `Image Explanation (from verified asset record — no live multimodal AI connected):\n- **Title:** ${asset.title}\n- **Type / Origin:** ${asset.kind} (${asset.origin})\n- **Created via:** ${asset.providerLabel} (${asset.model})\n- **Recorded Prompt / Context:** ${asset.prompt}\n- **SHA-256:** ${asset.sha256.slice(0, 18)}…\n- **Integrity Status:** ${asset.syntheticWarning}\n\nNo new image was generated because your message asked to inspect or explain the existing image.`,
      usedModel: null,
    };
  }
}
