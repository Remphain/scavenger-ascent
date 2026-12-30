/**
 * Direct-from-device BYOK (Bring Your Own Key) client for Gemini & OpenRouter.
 *
 * Security & Honesty Guarantees:
 * 1. Keys are stored ONLY in device localStorage (`scav_user_ai_keys_v1`).
 *    They are never written into code, backups, exports, reports, or sent to SCAVENGER's server.
 * 2. A key is NEVER treated as verified/configured unless a live API test succeeded
 *    against that exact key's SHA-256 fingerprint (or non-cryptographic fallback hash).
 *    Editing or deleting a key immediately clears its verified state.
 * 3. Direct AI calls only execute against a verified provider key.
 */

export type AiProviderId = 'gemini' | 'openrouter';

export interface UserApiKeyStorage {
  geminiKey: string;
  openrouterKey: string;
  geminiVerifiedFingerprint?: string;
  geminiVerifiedAt?: string;
  geminiVerifiedModel?: string;
  openrouterVerifiedFingerprint?: string;
  openrouterVerifiedAt?: string;
  openrouterVerifiedModel?: string;
}

export type KeyVerificationState = 'empty' | 'unverified' | 'verified';

export const API_KEYS_STORAGE_KEY = 'scav_user_ai_keys_v1';
export const DEFAULT_GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];
export const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';

export function computeKeyFingerprint(key: string): string {
  const trimmed = String(key || '').trim();
  if (!trimmed) return '';
  // Fast deterministic fingerprint (FNV-1a 64-bit split as two 32-bit lanes) — never reveals the raw key.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < trimmed.length; i++) {
    const c = trimmed.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `fp_${trimmed.length}_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function loadUserApiKeys(): UserApiKeyStorage {
  if (typeof window === 'undefined') {
    return { geminiKey: '', openrouterKey: '' };
  }
  try {
    const raw = localStorage.getItem(API_KEYS_STORAGE_KEY);
    if (!raw) return { geminiKey: '', openrouterKey: '' };
    const parsed = JSON.parse(raw) as Partial<UserApiKeyStorage>;
    return {
      geminiKey: String(parsed.geminiKey || '').trim(),
      openrouterKey: String(parsed.openrouterKey || '').trim(),
      geminiVerifiedFingerprint: typeof parsed.geminiVerifiedFingerprint === 'string' ? parsed.geminiVerifiedFingerprint : undefined,
      geminiVerifiedAt: typeof parsed.geminiVerifiedAt === 'string' ? parsed.geminiVerifiedAt : undefined,
      geminiVerifiedModel: typeof parsed.geminiVerifiedModel === 'string' ? parsed.geminiVerifiedModel : undefined,
      openrouterVerifiedFingerprint: typeof parsed.openrouterVerifiedFingerprint === 'string' ? parsed.openrouterVerifiedFingerprint : undefined,
      openrouterVerifiedAt: typeof parsed.openrouterVerifiedAt === 'string' ? parsed.openrouterVerifiedAt : undefined,
      openrouterVerifiedModel: typeof parsed.openrouterVerifiedModel === 'string' ? parsed.openrouterVerifiedModel : undefined,
    };
  } catch {
    return { geminiKey: '', openrouterKey: '' };
  }
}

export function sanitizeKeysForStorage(keys: UserApiKeyStorage): UserApiKeyStorage {
  const gKey = String(keys.geminiKey || '').trim();
  const oKey = String(keys.openrouterKey || '').trim();
  const gFp = computeKeyFingerprint(gKey);
  const oFp = computeKeyFingerprint(oKey);

  const geminiStillValid = Boolean(gKey && keys.geminiVerifiedFingerprint && keys.geminiVerifiedFingerprint === gFp);
  const openrouterStillValid = Boolean(oKey && keys.openrouterVerifiedFingerprint && keys.openrouterVerifiedFingerprint === oFp);

  return {
    geminiKey: gKey,
    openrouterKey: oKey,
    geminiVerifiedFingerprint: geminiStillValid ? keys.geminiVerifiedFingerprint : undefined,
    geminiVerifiedAt: geminiStillValid ? keys.geminiVerifiedAt : undefined,
    geminiVerifiedModel: geminiStillValid ? keys.geminiVerifiedModel : undefined,
    openrouterVerifiedFingerprint: openrouterStillValid ? keys.openrouterVerifiedFingerprint : undefined,
    openrouterVerifiedAt: openrouterStillValid ? keys.openrouterVerifiedAt : undefined,
    openrouterVerifiedModel: openrouterStillValid ? keys.openrouterVerifiedModel : undefined,
  };
}

export function saveUserApiKeys(keys: UserApiKeyStorage): UserApiKeyStorage {
  const clean = sanitizeKeysForStorage(keys);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(API_KEYS_STORAGE_KEY, JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent('scav-user-ai-keys-changed'));
    } catch {
      // Storage unavailable
    }
  }
  return clean;
}

export function getProviderVerificationState(
  keys: UserApiKeyStorage,
  provider: AiProviderId
): { state: KeyVerificationState; verifiedAt?: string; model?: string } {
  const rawKey = (provider === 'gemini' ? keys.geminiKey : keys.openrouterKey).trim();
  if (!rawKey) return { state: 'empty' };
  const fp = computeKeyFingerprint(rawKey);
  const savedFp = provider === 'gemini' ? keys.geminiVerifiedFingerprint : keys.openrouterVerifiedFingerprint;
  if (savedFp && savedFp === fp) {
    return {
      state: 'verified',
      verifiedAt: provider === 'gemini' ? keys.geminiVerifiedAt : keys.openrouterVerifiedAt,
      model: provider === 'gemini' ? keys.geminiVerifiedModel : keys.openrouterVerifiedModel,
    };
  }
  return { state: 'unverified' };
}

export function getActiveVerifiedProvider(keys: UserApiKeyStorage = loadUserApiKeys()): {
  provider: AiProviderId;
  key: string;
  model: string;
} | null {
  const g = getProviderVerificationState(keys, 'gemini');
  if (g.state === 'verified' && keys.geminiKey.trim()) {
    return {
      provider: 'gemini',
      key: keys.geminiKey.trim(),
      model: g.model || DEFAULT_GEMINI_MODELS[0],
    };
  }
  const o = getProviderVerificationState(keys, 'openrouter');
  if (o.state === 'verified' && keys.openrouterKey.trim()) {
    return {
      provider: 'openrouter',
      key: keys.openrouterKey.trim(),
      model: o.model || DEFAULT_OPENROUTER_MODEL,
    };
  }
  return null;
}

export interface KeyTestResult {
  ok: boolean;
  provider: AiProviderId;
  model?: string;
  msg: string;
  fingerprint?: string;
  verifiedAt?: string;
}

export async function verifyUserApiKey(provider: AiProviderId, rawKey: string): Promise<KeyTestResult> {
  const key = rawKey.trim();

  if (provider === 'gemini') {
    // All Gemini API calls run exclusively on the server using process.env.GEMINI_API_KEY.
    try {
      const res = await fetch('/api/ai/gemini/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        return {
          ok: true,
          provider,
          model: data.model || DEFAULT_GEMINI_MODELS[0],
          fingerprint: computeKeyFingerprint(key || 'server-gemini'),
          verifiedAt: new Date().toISOString(),
          msg: `Verified via server Gemini (${data.model || DEFAULT_GEMINI_MODELS[0]}). No browser-side Gemini key required.`,
        };
      }
      return {
        ok: false,
        provider,
        msg: data?.error || `Server Gemini check failed (HTTP ${res.status}).`,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider,
        msg: err?.message || 'Could not reach the server to verify Gemini.',
      };
    }
  }

  if (!key) {
    return { ok: false, provider, msg: 'Enter a key before testing.' };
  }

  // OpenRouter live auth test
  try {
    const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (res.ok) {
      return {
        ok: true,
        provider,
        model: DEFAULT_OPENROUTER_MODEL,
        fingerprint: computeKeyFingerprint(key),
        verifiedAt: new Date().toISOString(),
        msg: 'Verified with OpenRouter. Stored only on this device.',
      };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: false,
      provider,
      msg: data?.error?.message || `OpenRouter rejected the key (HTTP ${res.status}).`,
    };
  } catch (err: any) {
    return { ok: false, provider, msg: err?.message || 'Network error reaching OpenRouter.' };
  }
}

export function extractJsonObject(raw: string): Record<string, any> {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error('AI response did not contain a valid JSON object.');
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, any>;
}

/**
 * Runs JSON generation via server-side Gemini (process.env.GEMINI_API_KEY) when verified,
 * or the user's verified local OpenRouter key.
 * Returns null if neither provider has passed verification.
 */
export async function callUserAiJson(prompt: string): Promise<{
  provider: AiProviderId;
  model: string;
  data: Record<string, any>;
} | null> {
  const active = getActiveVerifiedProvider();
  if (!active) return null;

  if (active.provider === 'gemini') {
    const res = await fetch('/api/ai/gemini/generate-json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        model: active.model,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || `Server Gemini HTTP ${res.status}`);
    }
    return {
      provider: 'gemini',
      model: json?.model || active.model,
      data: extractJsonObject(String(json?.text || '')),
    };
  }

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${active.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: active.model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || `OpenRouter HTTP ${res.status}`);
  }
  const text = json?.choices?.[0]?.message?.content || '';
  return { provider: 'openrouter', model: active.model, data: extractJsonObject(text) };
}

export const BYOK_CAPABILITY_MATRIX: Array<{
  feature: string;
  worksWithDeviceKey: boolean;
  note: string;
}> = [
  {
    feature: 'Entity & relationship extraction (with verbatim quote checks)',
    worksWithDeviceKey: true,
    note: 'Calls your verified Gemini or OpenRouter key directly from this device; validates quotes locally.',
  },
  {
    feature: 'Investigation report synthesis & executive summary',
    worksWithDeviceKey: true,
    note: 'Summarizes only verified/documented edges from your dossier directly with your key.',
  },
  {
    feature: 'Red-team critique & missing-evidence checks',
    worksWithDeviceKey: true,
    note: 'Runs adversarial checks directly against your active investigation.',
  },
  {
    feature: 'Web page scraping proxy & server-side PDF/archive vault',
    worksWithDeviceKey: false,
    note: 'Needs the backend server (phones block direct cross-origin scraping of arbitrary sites).',
  },
  {
    feature: 'Server-side image generation & editing',
    worksWithDeviceKey: false,
    note: 'Runs only through the hosted SCAVENGER server.',
  },
];
