import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import type {
  AiProviderConfig,
  AiProviderHealth,
  AiRouterEvent,
  AiRouterPolicy,
  AiRouterSnapshot,
  AiRoutingAttempt,
  AiTaskComplexity,
  AiTaskType,
} from '../src/types/investigation.ts';

const ROUTER_STATE_FILE = path.resolve(process.cwd(), 'data', 'ai-router-state.json');
const searchGroundingCooldownUntil = new Map<string, number>();

interface StoredRouterState {
  dayKey: string;
  policy: AiRouterPolicy;
  providers: AiProviderConfig[];
  healthById: Record<string, Omit<AiProviderHealth, 'keyConfigured' | 'status'>>;
  recentEvents: AiRouterEvent[];
  totals: {
    freeRequestsTotal: number;
    paidRequestsTotal: number;
    estimatedCostUsd: number;
    failoversTriggered: number;
  };
}

export class NoEligibleAiProviderError extends Error {
  public readonly attempts: AiRoutingAttempt[];
  public readonly code = 'no_eligible_free_provider';
  constructor(message: string, attempts: AiRoutingAttempt[]) {
    super(message);
    this.name = 'NoEligibleAiProviderError';
    this.attempts = attempts;
  }
}

export interface RoutedAiRequest {
  taskType: AiTaskType;
  complexity: AiTaskComplexity;
  prompt: string;
  systemInstruction: string;
  responseSchema?: any;
  thinkingConfig?: any;
  requiresJson?: boolean;
  requiresSearchGrounding?: boolean;
}

export interface RoutedAiResult<T = any> {
  data: T;
  rawText: string;
  providerId: string;
  providerLabel: string;
  model: string;
  tier: 'free' | 'paid';
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  failoverUsed: boolean;
  attempts: AiRoutingAttempt[];
  groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
}

const DEFAULT_PROVIDERS: AiProviderConfig[] = [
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
  },
  {
    id: 'gemini-free-31-lite',
    label: 'Google Gemini 3.1 Flash-Lite (Fast Failover)',
    kind: 'gemini',
    model: 'gemini-3.1-flash-lite',
    tier: 'free',
    enabled: true,
    priority: 96,
    envVarName: 'GEMINI_API_KEY',
    maxComplexity: 'complex',
    supportsJson: true,
    supportsSearchGrounding: true,
    dailyQuotaLimit: 1000,
    estimatedInputCostPer1MUsd: 0,
    estimatedOutputCostPer1MUsd: 0,
  },
  {
    id: 'gemini-free-hydrogen',
    label: 'Google Gemini 4 Hydrogen (Free Tier)',
    kind: 'gemini',
    model: 'gemini-4-hydrogen',
    tier: 'free',
    enabled: true,
    priority: 92,
    envVarName: 'GEMINI_API_KEY',
    maxComplexity: 'complex',
    supportsJson: true,
    supportsSearchGrounding: true,
    dailyQuotaLimit: 250,
    estimatedInputCostPer1MUsd: 0,
    estimatedOutputCostPer1MUsd: 0,
  },
  {
    id: 'gemini-free-flash',
    label: 'Google Gemini 3.8 Flash (Free Failover)',
    kind: 'gemini',
    model: 'gemini-3.8-flash',
    tier: 'free',
    enabled: true,
    priority: 86,
    envVarName: 'GEMINI_API_KEY',
    maxComplexity: 'complex',
    supportsJson: true,
    supportsSearchGrounding: true,
    dailyQuotaLimit: 500,
    estimatedInputCostPer1MUsd: 0,
    estimatedOutputCostPer1MUsd: 0,
  },
  {
    id: 'openrouter-free',
    label: 'OpenRouter Free Pool',
    kind: 'openai_compatible',
    model: 'openrouter/free',
    tier: 'free',
    enabled: true,
    priority: 75,
    envVarName: 'OPENROUTER_API_KEY',
    endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
    maxComplexity: 'complex',
    supportsJson: true,
    supportsSearchGrounding: false,
    dailyQuotaLimit: 200,
    estimatedInputCostPer1MUsd: 0,
    estimatedOutputCostPer1MUsd: 0,
  },
  {
    id: 'groq-free-llama',
    label: 'Groq Free Llama 3.3 70B',
    kind: 'openai_compatible',
    model: 'llama-3.3-70b-versatile',
    tier: 'free',
    enabled: true,
    priority: 78,
    envVarName: 'GROQ_API_KEY',
    endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
    maxComplexity: 'complex',
    supportsJson: true,
    supportsSearchGrounding: false,
    dailyQuotaLimit: 1000,
    estimatedInputCostPer1MUsd: 0,
    estimatedOutputCostPer1MUsd: 0,
  },
  {
    id: 'ollama-local',
    label: 'Local Ollama (Zero-Cost Self-Hosted)',
    kind: 'ollama',
    model: 'llama3.1:8b',
    tier: 'free',
    enabled: true,
    priority: 70,
    envVarName: 'OLLAMA_BASE_URL',
    maxComplexity: 'moderate',
    supportsJson: true,
    supportsSearchGrounding: false,
    dailyQuotaLimit: 10000,
    estimatedInputCostPer1MUsd: 0,
    estimatedOutputCostPer1MUsd: 0,
  },
  {
    id: 'gemini-paid-pro',
    label: 'Google Gemini 2.5 Pro (Paid · Requires Auth)',
    kind: 'gemini',
    model: 'gemini-2.5-pro',
    tier: 'paid',
    enabled: false,
    priority: 20,
    envVarName: 'GEMINI_PAID_API_KEY',
    maxComplexity: 'complex',
    supportsJson: true,
    supportsSearchGrounding: true,
    dailyQuotaLimit: 500,
    estimatedInputCostPer1MUsd: 1.25,
    estimatedOutputCostPer1MUsd: 10.0,
  },
  {
    id: 'openai-paid-gpt4o-mini',
    label: 'OpenAI GPT-4o Mini (Paid · Requires Auth)',
    kind: 'openai_compatible',
    model: 'gpt-4o-mini',
    tier: 'paid',
    enabled: false,
    priority: 15,
    envVarName: 'OPENAI_API_KEY',
    endpointUrl: 'https://api.openai.com/v1/chat/completions',
    maxComplexity: 'complex',
    supportsJson: true,
    supportsSearchGrounding: false,
    dailyQuotaLimit: 500,
    estimatedInputCostPer1MUsd: 0.15,
    estimatedOutputCostPer1MUsd: 0.6,
  },
];

const DEFAULT_POLICY: AiRouterPolicy = {
  mode: 'auto',
  manualProviderId: null,
  allowPaidUsage: false,
  paidAuthorizedProviderIds: [],
  maxFailoversPerRequest: 4,
  cooldownSeconds503: 15,
  cooldownSeconds429: 120,
};

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyHealth(id: string): Omit<AiProviderHealth, 'keyConfigured' | 'status'> {
  return {
    id,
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
  };
}

function defaultState(): StoredRouterState {
  const healthById: StoredRouterState['healthById'] = {};
  for (const p of DEFAULT_PROVIDERS) {
    healthById[p.id] = emptyHealth(p.id);
  }
  return {
    dayKey: todayKey(),
    policy: { ...DEFAULT_POLICY },
    providers: DEFAULT_PROVIDERS.map((p) => ({ ...p })),
    healthById,
    recentEvents: [],
    totals: {
      freeRequestsTotal: 0,
      paidRequestsTotal: 0,
      estimatedCostUsd: 0,
      failoversTriggered: 0,
    },
  };
}

let cachedState: StoredRouterState | null = null;
const geminiClients = new Map<string, GoogleGenAI>();

function getEnvCredential(envVarName: string): string | null {
  const raw = process.env[envVarName];
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_GEMINI_API_KEY' || trimmed === 'MY_APP_URL') {
    return null;
  }
  return trimmed;
}

function isKeyConfigured(provider: AiProviderConfig): boolean {
  return Boolean(getEnvCredential(provider.envVarName));
}

function getGeminiClient(apiKey: string): GoogleGenAI {
  let c = geminiClients.get(apiKey);
  if (!c) {
    c = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    geminiClients.set(apiKey, c);
  }
  return c;
}

async function loadState(): Promise<StoredRouterState> {
  if (!cachedState) {
    try {
      const raw = await fs.readFile(ROUTER_STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredRouterState>;
      const base = defaultState();
      const mergedProviders = [...(parsed.providers || [])];
      for (const dp of DEFAULT_PROVIDERS) {
        if (!mergedProviders.some((p) => p.id === dp.id)) {
          mergedProviders.push({ ...dp });
        }
      }
      const healthById: StoredRouterState['healthById'] = { ...base.healthById };
      for (const [k, v] of Object.entries(parsed.healthById || {})) {
        healthById[k] = { ...emptyHealth(k), ...v };
      }
      cachedState = {
        dayKey: parsed.dayKey || todayKey(),
        policy: { ...DEFAULT_POLICY, ...(parsed.policy || {}) },
        providers: mergedProviders,
        healthById,
        recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents.slice(0, 60) : [],
        totals: { ...base.totals, ...(parsed.totals || {}) },
      };
    } catch {
      cachedState = defaultState();
    }
  }

  // Daily quota rollover check
  const today = todayKey();
  if (cachedState.dayKey !== today) {
    cachedState.dayKey = today;
    for (const h of Object.values(cachedState.healthById)) {
      h.requestsToday = 0;
    }
    await persistState();
  }
  return cachedState;
}

async function persistState(): Promise<void> {
  if (!cachedState) return;
  try {
    await fs.mkdir(path.dirname(ROUTER_STATE_FILE), { recursive: true });
    const tmp = `${ROUTER_STATE_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cachedState, null, 2), 'utf8');
    await fs.rename(tmp, ROUTER_STATE_FILE);
  } catch {
    // Non-fatal persistence fallback
  }
}

function computeProviderStatus(
  provider: AiProviderConfig,
  rawHealth: Omit<AiProviderHealth, 'keyConfigured' | 'status'>,
  policy: AiRouterPolicy
): AiProviderHealth['status'] {
  if (!provider.enabled) return 'disabled';
  if (
    provider.tier === 'paid' &&
    (!policy.allowPaidUsage || !policy.paidAuthorizedProviderIds.includes(provider.id))
  ) {
    return 'paid_locked';
  }
  if (!isKeyConfigured(provider)) return 'misconfigured';
  if (rawHealth.lastStatusCode === 401 || rawHealth.lastStatusCode === 403) {
    return 'misconfigured';
  }
  if (rawHealth.requestsToday >= provider.dailyQuotaLimit) {
    return 'quota_exhausted';
  }
  if (rawHealth.cooldownUntil && Date.parse(rawHealth.cooldownUntil) > Date.now()) {
    return 'cooldown';
  }
  return 'healthy';
}

const COMPLEXITY_RANK: Record<AiTaskComplexity, number> = {
  simple: 1,
  moderate: 2,
  complex: 3,
};

function scoreProviderCandidate(
  provider: AiProviderConfig,
  health: AiProviderHealth,
  req: RoutedAiRequest,
  policy: AiRouterPolicy
): number {
  let score = provider.priority;

  // Strongly prioritize free tier over paid tier
  if (provider.tier === 'free') {
    score += 2000;
  }

  // Manual pin prioritization
  if (policy.mode === 'manual' && policy.manualProviderId === provider.id) {
    score += 1500;
  }

  // Match complexity smoothly: use fast free models for simple extraction to save primary model quota
  const capDiff = COMPLEXITY_RANK[provider.maxComplexity] - COMPLEXITY_RANK[req.complexity];
  if (req.complexity === 'simple' && provider.maxComplexity !== 'complex') {
    score += 25;
  } else if (capDiff >= 0) {
    score += 15;
  } else {
    score -= 40;
  }

  // Favor lower latency if known
  if (health.avgLatencyMs !== null) {
    score -= Math.min(35, health.avgLatencyMs / 250);
  }

  // Penalize recent errors mildly even after cooldown expires
  score -= Math.min(60, health.consecutiveFailures * 12);

  // Respect remaining daily quota headroom
  const usedRatio = health.requestsToday / Math.max(1, provider.dailyQuotaLimit);
  score -= usedRatio * 20;

  return score;
}

function parseStatusCodeFromError(err: any): number | null {
  if (typeof err?.status === 'number') return err.status;
  if (typeof err?.code === 'number') return err.code;
  const msg = String(err?.message || err || '');
  const m = msg.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  return m ? Number(m[1]) : null;
}

function isRecoverableError(statusCode: number | null, err: any): boolean {
  if (statusCode === 401 || statusCode === 403) return false;
  if (statusCode && [404, 408, 429, 500, 502, 503, 504].includes(statusCode)) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return /high demand|unavailable|no longer available|not found|rate limit|quota|resource_exhausted|timeout|overloaded|econnreset|fetch failed|network/.test(
    msg
  );
}

function stripJsonFences(raw: string): string {
  const t = String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a >= 0 && b > a) {
    return t.slice(a, b + 1);
  }
  return t;
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(String(text || '').length / 4));
}

// Extensible adapter execution table — add new provider kinds here without rewriting callers
interface AdapterExecOutput {
  rawText: string;
  promptTokens: number;
  completionTokens: number;
  groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
}

const PROVIDER_EXECUTORS: Record<
  AiProviderConfig['kind'],
  (provider: AiProviderConfig, credential: string, req: RoutedAiRequest) => Promise<AdapterExecOutput>
> = {
  gemini: async (provider, apiKey, req) => {
    const client = getGeminiClient(apiKey);
    const config: Record<string, any> = {
      systemInstruction: req.systemInstruction,
    };
    if (req.requiresJson !== false && !req.requiresSearchGrounding) {
      config.responseMimeType = 'application/json';
      if (req.responseSchema) {
        config.responseSchema = req.responseSchema;
      }
    }
    if (req.requiresSearchGrounding) {
      config.tools = [{ googleSearch: {} }];
    }
    if (req.thinkingConfig && provider.model.includes('hydrogen')) {
      config.thinkingConfig = req.thinkingConfig;
    }

    const timeoutMs = req.complexity === 'complex' ? 30_000 : 14_000;
    const abortSig = AbortSignal.timeout(timeoutMs);
    config.abortSignal = abortSig;

    const res = await Promise.race([
      client.models.generateContent({
        model: provider.model,
        contents: req.prompt,
        config,
      }),
      new Promise<never>((_, reject) => {
        abortSig.addEventListener(
          'abort',
          () => reject(Object.assign(new Error(`408 Gemini request timeout after ${timeoutMs}ms`), { status: 408 })),
          { once: true }
        );
      }),
    ]);
    const rawText = res.text || '';
    const usage = (res as any).usageMetadata;
    const promptTokens = Number(usage?.promptTokenCount || estimateTokens(req.prompt));
    const completionTokens = Number(usage?.candidatesTokenCount || estimateTokens(rawText));
    const groundingChunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks as
      | Array<{ web?: { uri?: string; title?: string } }>
      | undefined;
    return { rawText, promptTokens, completionTokens, groundingChunks };
  },

  openai_compatible: async (provider, apiKey, req) => {
    if (!provider.endpointUrl) {
      throw new Error(`Missing endpointUrl for provider ${provider.id}`);
    }
    const schemaNote =
      req.requiresJson !== false
        ? `\n\nReturn strictly valid JSON only matching this structure: ${JSON.stringify(
            req.responseSchema || {}
          ).slice(0, 1200)}`
        : '';

    const body: Record<string, any> = {
      model: provider.model,
      temperature: 0.1,
      messages: [
        { role: 'system', content: `${req.systemInstruction}${schemaNote}` },
        { role: 'user', content: req.prompt },
      ],
    };
    if (req.requiresJson !== false && !provider.id.includes('openrouter')) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch(provider.endpointUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(json?.error?.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const rawText = String(json?.choices?.[0]?.message?.content || '');
    const promptTokens = Number(json?.usage?.prompt_tokens || estimateTokens(req.prompt));
    const completionTokens = Number(json?.usage?.completion_tokens || estimateTokens(rawText));
    return { rawText, promptTokens, completionTokens };
  },

  ollama: async (provider, baseUrl, req) => {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const schemaNote =
      req.requiresJson !== false
        ? '\nReturn strictly valid JSON only without markdown fences.'
        : '';
    const res = await fetch(`${cleanBase}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: provider.model,
        stream: false,
        format: req.requiresJson !== false ? 'json' : undefined,
        messages: [
          { role: 'system', content: `${req.systemInstruction}${schemaNote}` },
          { role: 'user', content: req.prompt },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(json?.error || `Ollama HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const rawText = String(json?.message?.content || '');
    return {
      rawText,
      promptTokens: Number(json?.prompt_eval_count || estimateTokens(req.prompt)),
      completionTokens: Number(json?.eval_count || estimateTokens(rawText)),
    };
  },
};

export async function routeAiCall<T = any>(req: RoutedAiRequest): Promise<RoutedAiResult<T>> {
  const state = await loadState();
  const attempts: AiRoutingAttempt[] = [];
  const candidates: Array<{
    provider: AiProviderConfig;
    health: AiProviderHealth;
    score: number;
  }> = [];

  for (const provider of state.providers) {
    const rawH = state.healthById[provider.id] || emptyHealth(provider.id);
    const status = computeProviderStatus(provider, rawH, state.policy);
    const fullHealth: AiProviderHealth = {
      ...rawH,
      keyConfigured: isKeyConfigured(provider),
      status,
    };

    if (status !== 'healthy') {
      attempts.push({
        providerId: provider.id,
        label: provider.label,
        model: provider.model,
        tier: provider.tier,
        outcome: 'skipped',
        reason: status,
      });
      continue;
    }
    if (req.requiresJson !== false && !provider.supportsJson) {
      attempts.push({
        providerId: provider.id,
        label: provider.label,
        model: provider.model,
        tier: provider.tier,
        outcome: 'skipped',
        reason: 'json_unsupported',
      });
      continue;
    }
    if (req.requiresSearchGrounding && !provider.supportsSearchGrounding) {
      attempts.push({
        providerId: provider.id,
        label: provider.label,
        model: provider.model,
        tier: provider.tier,
        outcome: 'skipped',
        reason: 'search_grounding_unsupported',
      });
      continue;
    }
    if (
      req.requiresSearchGrounding &&
      (searchGroundingCooldownUntil.get(provider.id) || 0) > Date.now()
    ) {
      attempts.push({
        providerId: provider.id,
        label: provider.label,
        model: provider.model,
        tier: provider.tier,
        outcome: 'skipped',
        reason: 'search_grounding_cooldown',
      });
      continue;
    }
    if (
      req.requiresSearchGrounding &&
      (searchGroundingCooldownUntil.get(provider.id) || 0) > Date.now()
    ) {
      attempts.push({
        providerId: provider.id,
        label: provider.label,
        model: provider.model,
        tier: provider.tier,
        outcome: 'skipped',
        reason: 'search_grounding_cooldown',
      });
      continue;
    }

    candidates.push({
      provider,
      health: fullHealth,
      score: scoreProviderCandidate(provider, fullHealth, req, state.policy),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const maxAttempts = Math.max(1, Math.min(6, state.policy.maxFailoversPerRequest || 4));
  const queue = candidates.slice(0, maxAttempts);

  if (queue.length === 0) {
    const evt: AiRouterEvent = {
      at: new Date().toISOString(),
      taskType: req.taskType,
      complexity: req.complexity,
      selectedProviderId: null,
      selectedModel: null,
      tier: 'none',
      failoverUsed: false,
      latencyMs: 0,
      estimatedCostUsd: 0,
      status: 'no_eligible_free_provider',
      attempts,
    };
    state.recentEvents = [evt, ...state.recentEvents].slice(0, 60);
    await persistState();
    throw new NoEligibleAiProviderError(
      'No eligible free AI provider is currently available (all configured providers are either unconfigured, in cooldown, quota-exhausted, or paid-locked).',
      attempts
    );
  }

  let attemptIdx = 0;
  for (const item of queue) {
    attemptIdx += 1;
    const { provider } = item;
    const credential = getEnvCredential(provider.envVarName);
    if (!credential) continue;

    const executor = PROVIDER_EXECUTORS[provider.kind];
    const started = Date.now();
    try {
      const execOut = await executor(provider, credential, req);
      const latencyMs = Date.now() - started;
      const parsedData =
        req.requiresJson !== false ? (JSON.parse(stripJsonFences(execOut.rawText)) as T) : (execOut.rawText as unknown as T);

      const costUsd =
        provider.tier === 'paid'
          ? (execOut.promptTokens / 1_000_000) * provider.estimatedInputCostPer1MUsd +
            (execOut.completionTokens / 1_000_000) * provider.estimatedOutputCostPer1MUsd
          : 0;

      const h = state.healthById[provider.id] || emptyHealth(provider.id);
      h.consecutiveFailures = 0;
      h.cooldownUntil = null;
      h.lastError = null;
      h.lastStatusCode = 200;
      h.lastLatencyMs = latencyMs;
      h.avgLatencyMs = h.avgLatencyMs === null ? latencyMs : Math.round(h.avgLatencyMs * 0.7 + latencyMs * 0.3);
      h.requestsToday += 1;
      h.totalRequests += 1;
      h.promptTokens += execOut.promptTokens;
      h.completionTokens += execOut.completionTokens;
      h.estimatedCostUsd = Math.round((h.estimatedCostUsd + costUsd) * 1_000_000) / 1_000_000;
      h.lastUsedAt = new Date().toISOString();
      state.healthById[provider.id] = h;

      if (provider.tier === 'free') state.totals.freeRequestsTotal += 1;
      else state.totals.paidRequestsTotal += 1;
      state.totals.estimatedCostUsd =
        Math.round((state.totals.estimatedCostUsd + costUsd) * 1_000_000) / 1_000_000;

      const failoverUsed = attemptIdx > 1;
      if (failoverUsed) state.totals.failoversTriggered += 1;

      attempts.push({
        providerId: provider.id,
        label: provider.label,
        model: provider.model,
        tier: provider.tier,
        outcome: 'success',
        statusCode: 200,
        latencyMs,
      });

      const evt: AiRouterEvent = {
        at: new Date().toISOString(),
        taskType: req.taskType,
        complexity: req.complexity,
        selectedProviderId: provider.id,
        selectedModel: provider.model,
        tier: provider.tier,
        failoverUsed,
        latencyMs,
        estimatedCostUsd: costUsd,
        status: 'success',
        attempts,
      };
      state.recentEvents = [evt, ...state.recentEvents].slice(0, 60);
      await persistState();

      return {
        data: parsedData,
        rawText: execOut.rawText,
        providerId: provider.id,
        providerLabel: provider.label,
        model: provider.model,
        tier: provider.tier,
        latencyMs,
        promptTokens: execOut.promptTokens,
        completionTokens: execOut.completionTokens,
        estimatedCostUsd: costUsd,
        failoverUsed,
        attempts,
        groundingChunks: execOut.groundingChunks,
      };
    } catch (err: any) {
      const latencyMs = Date.now() - started;
      const statusCode = parseStatusCodeFromError(err);
      const recoverable = isRecoverableError(statusCode, err);
      const h = state.healthById[provider.id] || emptyHealth(provider.id);

      h.consecutiveFailures += 1;
      h.totalFailures += 1;
      h.lastStatusCode = statusCode;
      h.lastError = String(err?.message || err).slice(0, 260);
      h.lastLatencyMs = latencyMs;
      h.lastUsedAt = new Date().toISOString();

      if (req.requiresSearchGrounding && (statusCode === 429 || recoverable)) {
        searchGroundingCooldownUntil.set(
          provider.id,
          Date.now() + (statusCode === 429 ? state.policy.cooldownSeconds429 : 30) * 1000
        );
      } else if (statusCode === 404) {
        h.cooldownUntil = new Date(Date.now() + 600 * 1000).toISOString();
      } else if (statusCode === 429) {
        h.cooldownUntil = new Date(
          Date.now() + state.policy.cooldownSeconds429 * 1000
        ).toISOString();
      } else if (recoverable) {
        h.cooldownUntil = new Date(
          Date.now() + state.policy.cooldownSeconds503 * 1000
        ).toISOString();
      }
      if (!(req.requiresSearchGrounding && statusCode === 429)) {
        state.healthById[provider.id] = h;
      }

      attempts.push({
        providerId: provider.id,
        label: provider.label,
        model: provider.model,
        tier: provider.tier,
        outcome: 'failed',
        statusCode: statusCode ?? undefined,
        latencyMs,
        reason: h.lastError,
      });

      // Continue to next candidate on recoverable error or JSON parse failure; do not retry same provider
      continue;
    }
  }

  const evt: AiRouterEvent = {
    at: new Date().toISOString(),
    taskType: req.taskType,
    complexity: req.complexity,
    selectedProviderId: null,
    selectedModel: null,
    tier: 'none',
    failoverUsed: attempts.filter((a) => a.outcome === 'failed').length > 1,
    latencyMs: 0,
    estimatedCostUsd: 0,
    status: 'no_eligible_free_provider',
    attempts,
  };
  state.recentEvents = [evt, ...state.recentEvents].slice(0, 60);
  await persistState();

  throw new NoEligibleAiProviderError(
    `All eligible providers failed (${attempts
      .filter((a) => a.outcome === 'failed')
      .map((a) => `${a.model}: ${a.statusCode || a.reason}`)
      .join(' | ')}).`,
    attempts
  );
}

export async function getRouterSnapshot(): Promise<AiRouterSnapshot> {
  const state = await loadState();
  const providers = state.providers.map((p) => {
    const rawH = state.healthById[p.id] || emptyHealth(p.id);
    const status = computeProviderStatus(p, rawH, state.policy);
    return {
      ...p,
      health: {
        ...rawH,
        keyConfigured: isKeyConfigured(p),
        status,
      },
    };
  });

  const requestsToday = providers.reduce((s, p) => s + p.health.requestsToday, 0);

  return {
    updatedAt: new Date().toISOString(),
    policy: state.policy,
    providers,
    recentEvents: state.recentEvents.slice(0, 25),
    totals: {
      requestsToday,
      freeRequestsTotal: state.totals.freeRequestsTotal,
      paidRequestsTotal: state.totals.paidRequestsTotal,
      estimatedCostUsd: state.totals.estimatedCostUsd,
      failoversTriggered: state.totals.failoversTriggered,
    },
  };
}

export async function updateRouterPolicy(
  patch: Partial<AiRouterPolicy>
): Promise<AiRouterSnapshot> {
  const state = await loadState();
  state.policy = {
    ...state.policy,
    mode: patch.mode === 'manual' ? 'manual' : patch.mode === 'auto' ? 'auto' : state.policy.mode,
    manualProviderId:
      patch.manualProviderId !== undefined ? patch.manualProviderId : state.policy.manualProviderId,
    allowPaidUsage:
      typeof patch.allowPaidUsage === 'boolean' ? patch.allowPaidUsage : state.policy.allowPaidUsage,
    paidAuthorizedProviderIds: Array.isArray(patch.paidAuthorizedProviderIds)
      ? patch.paidAuthorizedProviderIds.map(String)
      : state.policy.paidAuthorizedProviderIds,
    maxFailoversPerRequest:
      typeof patch.maxFailoversPerRequest === 'number'
        ? Math.max(1, Math.min(6, patch.maxFailoversPerRequest))
        : state.policy.maxFailoversPerRequest,
    cooldownSeconds503:
      typeof patch.cooldownSeconds503 === 'number'
        ? Math.max(10, Math.min(600, patch.cooldownSeconds503))
        : state.policy.cooldownSeconds503,
    cooldownSeconds429:
      typeof patch.cooldownSeconds429 === 'number'
        ? Math.max(15, Math.min(900, patch.cooldownSeconds429))
        : state.policy.cooldownSeconds429,
  };
  await persistState();
  return getRouterSnapshot();
}

export async function updateRouterProvider(
  providerPatch: Partial<AiProviderConfig> & { id: string }
): Promise<AiRouterSnapshot> {
  const state = await loadState();
  const idx = state.providers.findIndex((p) => p.id === providerPatch.id);
  if (idx >= 0) {
    const existing = state.providers[idx];
    state.providers[idx] = {
      ...existing,
      enabled: typeof providerPatch.enabled === 'boolean' ? providerPatch.enabled : existing.enabled,
      priority: typeof providerPatch.priority === 'number' ? providerPatch.priority : existing.priority,
      model: providerPatch.model ? String(providerPatch.model).trim() : existing.model,
      dailyQuotaLimit:
        typeof providerPatch.dailyQuotaLimit === 'number'
          ? Math.max(1, providerPatch.dailyQuotaLimit)
          : existing.dailyQuotaLimit,
    };
  } else if (providerPatch.label && providerPatch.kind && providerPatch.model && providerPatch.envVarName) {
    const cleanId = String(providerPatch.id).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanId) throw new Error('Invalid provider ID.');
    const created: AiProviderConfig = {
      id: cleanId,
      label: String(providerPatch.label),
      kind: providerPatch.kind,
      model: String(providerPatch.model),
      tier: providerPatch.tier === 'paid' ? 'paid' : 'free',
      enabled: providerPatch.enabled !== false,
      priority: Number(providerPatch.priority) || 60,
      envVarName: String(providerPatch.envVarName),
      endpointUrl: providerPatch.endpointUrl ? String(providerPatch.endpointUrl) : undefined,
      maxComplexity: providerPatch.maxComplexity || 'moderate',
      supportsJson: providerPatch.supportsJson !== false,
      supportsSearchGrounding: Boolean(providerPatch.supportsSearchGrounding),
      dailyQuotaLimit: Number(providerPatch.dailyQuotaLimit) || 200,
      estimatedInputCostPer1MUsd: Number(providerPatch.estimatedInputCostPer1MUsd) || 0,
      estimatedOutputCostPer1MUsd: Number(providerPatch.estimatedOutputCostPer1MUsd) || 0,
    };
    state.providers.push(created);
    state.healthById[cleanId] = emptyHealth(cleanId);
  }
  await persistState();
  return getRouterSnapshot();
}

export async function resetProviderHealth(providerId?: string): Promise<AiRouterSnapshot> {
  const state = await loadState();
  if (providerId && state.healthById[providerId]) {
    state.healthById[providerId].cooldownUntil = null;
    state.healthById[providerId].consecutiveFailures = 0;
    state.healthById[providerId].lastError = null;
    state.healthById[providerId].lastStatusCode = null;
  } else {
    for (const h of Object.values(state.healthById)) {
      h.cooldownUntil = null;
      h.consecutiveFailures = 0;
      h.lastError = null;
    }
  }
  await persistState();
  return getRouterSnapshot();
}

export async function probeProviderLive(providerId: string): Promise<{
  providerId: string;
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  message: string;
  snapshot: AiRouterSnapshot;
}> {
  const state = await loadState();
  const provider = state.providers.find((p) => p.id === providerId);
  if (!provider) {
    throw new Error(`Unknown provider: ${providerId}`);
  }
  const credential = getEnvCredential(provider.envVarName);
  if (!credential) {
    return {
      providerId,
      ok: false,
      statusCode: null,
      latencyMs: 0,
      message: `Environment variable ${provider.envVarName} is not configured on the server.`,
      snapshot: await getRouterSnapshot(),
    };
  }
  if (
    provider.tier === 'paid' &&
    (!state.policy.allowPaidUsage || !state.policy.paidAuthorizedProviderIds.includes(provider.id))
  ) {
    return {
      providerId,
      ok: false,
      statusCode: null,
      latencyMs: 0,
      message: 'Paid provider blocked: user authorization is disabled.',
      snapshot: await getRouterSnapshot(),
    };
  }

  const started = Date.now();
  try {
    const out = await PROVIDER_EXECUTORS[provider.kind](provider, credential, {
      taskType: 'preliminary',
      complexity: 'simple',
      prompt: 'Respond with JSON: {"status":"ok"}',
      systemInstruction: 'Return JSON {"status":"ok"} only.',
      requiresJson: true,
    });
    const latencyMs = Date.now() - started;
    const h = state.healthById[provider.id] || emptyHealth(provider.id);
    h.consecutiveFailures = 0;
    h.cooldownUntil = null;
    h.lastError = null;
    h.lastStatusCode = 200;
    h.lastLatencyMs = latencyMs;
    h.avgLatencyMs = h.avgLatencyMs === null ? latencyMs : Math.round((h.avgLatencyMs + latencyMs) / 2);
    h.requestsToday += 1;
    h.totalRequests += 1;
    h.promptTokens += out.promptTokens;
    h.completionTokens += out.completionTokens;
    h.lastUsedAt = new Date().toISOString();
    state.healthById[provider.id] = h;
    await persistState();
    return {
      providerId,
      ok: true,
      statusCode: 200,
      latencyMs,
      message: `${provider.model} responded cleanly in ${latencyMs}ms.`,
      snapshot: await getRouterSnapshot(),
    };
  } catch (err: any) {
    const latencyMs = Date.now() - started;
    const statusCode = parseStatusCodeFromError(err);
    const h = state.healthById[provider.id] || emptyHealth(provider.id);
    h.consecutiveFailures += 1;
    h.totalFailures += 1;
    h.lastStatusCode = statusCode;
    h.lastError = String(err?.message || err).slice(0, 240);
    h.lastLatencyMs = latencyMs;
    if (statusCode === 429) {
      h.cooldownUntil = new Date(Date.now() + state.policy.cooldownSeconds429 * 1000).toISOString();
    } else if (isRecoverableError(statusCode, err)) {
      h.cooldownUntil = new Date(Date.now() + state.policy.cooldownSeconds503 * 1000).toISOString();
    }
    state.healthById[provider.id] = h;
    await persistState();
    return {
      providerId,
      ok: false,
      statusCode,
      latencyMs,
      message: h.lastError,
      snapshot: await getRouterSnapshot(),
    };
  }
}
