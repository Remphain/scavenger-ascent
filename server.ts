import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { gzip as gzipCb } from 'node:zlib';
import { promisify } from 'node:util';
import {
  assertSafeExternalUrl,
  ensureVaultDir,
  fetchSafeExternalText,
  fetchWaybackSnapshot,
  runAutomatedIngestion,
  sha256Hex,
} from './server/ingestion.ts';
import {
  analyzeCorpusNarrativesAndOmissions,
  createGeminiClient,
  critiqueInvestigation,
  extractDocumentIntelligence,
  extractInterviewClues,
  generateUnbiasedReport,
  mapGlobalInterests,
  prepareInvestigationPackage,
} from './server/intelligence.ts';
import { parseStructuredInvestigationPrompt } from './src/lib/investigationPrep.ts';
import {
  assessQuestionAndPlan,
  challengeAndRefineOrchestration,
  runPanopticPass,
  synthesizeConsolidatedReport,
} from './server/orchestration.ts';
import { analyzeCorpusNlp } from './server/nlp.ts';
import {
  analyzeWitClaim,
  searchWikimediaPictures,
  analyzeAudioTranscript,
} from './server/subsystems.ts';
import {
  getRouterSnapshot,
  probeProviderLive,
  resetProviderHealth,
  updateRouterPolicy,
  updateRouterProvider,
} from './server/aiRouter.ts';
import {
  getStandaloneApkIntegrity,
  loadDistributionConfig,
  recordDistributionScan,
  resetDistributionAnalytics,
  sanitizeSourceTag,
  updateDistributionConfig,
} from './server/distribution.ts';
import {
  loadEvolutionState,
  pushBusEventToServer,
  recordUserSignalOnServer,
  runAutonomousEvolutionCycle,
  runSelfUpgradeLoopOnServer,
  seekUniversityMaterials,
  startSelfEvolutionScheduler,
  translateMaterialOnServer,
  updateEvolutionConfigOnServer,
} from './server/selfEvolution.ts';
import { computePubKey, validateExtractionCandidate } from './src/lib/scav.ts';
import { compileAndSignApk, verifyExecutableUpgrade } from './server/apkCompiler.ts';
import { defaultArchiveStore } from './server/archiveStore.ts';
import {
  appendAscentAudit,
  ascentUid,
  calculateNextRun,
  dispatchAscentNotification,
  executeEveningReviewRoutine,
  executeGlobalSummaryCommand,
  executeMarketAnalysisCommand,
  executeMorningBriefingRoutine,
  executeTradingPerformanceReview,
  executeWeatherMonitoringCommand,
  executeWeeklyReportRoutine,
  generateMultiAgentBrief,
  loadAscentState,
  processAssistantNaturalCommand,
  saveAscentState,
} from './server/ascentCore.ts';
import {
  runTaskImmediately,
  startAscentScheduler,
} from './server/ascentScheduler.ts';
import {
  analyzeMarketStructure,
  closeSimulatedPosition,
  evaluateAndExecuteSimulatedTrade,
  fetchMarketFeed,
  parseCsvOhlcv,
  runStrategyBacktest,
} from './server/ascentTrading.ts';
import {
  fetchWeatherForLocation,
  geocodeGlobalPlace,
  refreshEnvironmentalHazards,
} from './server/ascentWeather.ts';
import { refreshGlobalIntelligence } from './server/ascentGlobal.ts';
import {
  computeCrossDomainLinks,
  createDefaultCrossDomainState,
  fetchXdNasaEonet,
  fetchXdOpenMeteo,
  fetchXdUsgsQuakes,
  mergeCrossDomainArchive,
  runCrossDomainSelfTests,
  runXdMonteCarloBaseline,
  setCrossDomainLinkClass,
} from './server/ascentCrossDomain.ts';
import {
  addAdreGlossaryEntry,
  addAdreLearnedExpression,
  analyzeAdreScriptLanguage,
  clearAdreAlerts,
  clearAdreTutor,
  createAdreConvo,
  forageAdreSources,
  loadAdreState,
  removeAdreLearnedExpression,
  runAdreChat,
  runAdreTutor,
  setActiveAdreConvo,
  toggleAdreGlossaryVerified,
  translateAdreGlossaryAssist,
  updateAdrePrefs,
} from './server/adreEngine.ts';
import {
  absorbState as buuAbsorbState,
  consumeArtifactViaWorker as buuConsumeArtifact,
  digestArtifact as buuDigestArtifact,
  getBuuUpdaterStatus,
  rollbackToCheckpoint as buuRollbackCheckpoint,
  runTamperRejectionTest as buuRunTamperTest,
  sweetenArtifact as buuSweetenArtifact,
} from './server/buuUpdater.ts';
import {
  generateOrEditImageShared,
  getImageServiceSnapshot,
  listMediaAssets,
  probeImageAdapter,
  readMediaAssetFile,
  registerImageAdapter,
  saveUploadedReferenceAsset,
  updateImageAdapter,
  updateImagePolicy,
  updateMediaAsset,
} from './server/imageService.ts';
import type { InvestigationCase, InvestigationStatus, SourceDoc } from './src/types/investigation.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  deleteInvestigationForUser,
  getOrCreateUser,
  listInvestigationsForFirebaseUid,
  upsertInvestigationForUser,
} from './src/db/users.ts';

const gzipAsync = promisify(gzipCb);

async function sendJsonMaybeGzip(req: express.Request, res: express.Response, payload: unknown): Promise<void> {
  const json = JSON.stringify(payload);
  const accept = String(req.headers['accept-encoding'] || '');
  if (json.length > 16_384 && /\bgzip\b/i.test(accept)) {
    try {
      const compressed = await gzipAsync(Buffer.from(json, 'utf8'));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.send(compressed);
      return;
    } catch {
      // Fall back to uncompressed JSON below
    }
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.send(json);
}

const PORT = Number(process.env.PORT || 3000);
const ai = createGeminiClient();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use(express.static(path.resolve(process.cwd(), 'public')));

  app.head('/api/health', (_req, res) => {
    res.setHeader('X-SCAV-Mode', 'server');
    res.status(200).end();
  });

  app.get('/api/health', async (_req, res) => {
    try {
      const router = await getRouterSnapshot();
      const healthyFreeCount = router.providers.filter(
        (p) => p.tier === 'free' && p.health.status === 'healthy'
      ).length;
      res.json({
        ok: true,
        mode: 'server',
        geminiConfigured: Boolean(ai),
        healthyFreeProviders: healthyFreeCount,
        aiRouterMode: router.policy.mode,
        proxyAdapters: ['sec_edgar', 'courtlistener', 'opencorporates'],
      });
    } catch {
      res.json({ ok: true, mode: 'server', geminiConfigured: Boolean(ai) });
    }
  });

  // Allowlisted same-origin proxy strictly for primary-record adapters.
  // Never exposes server API keys to the client; refuses arbitrary ?url= relay (no SSRF / open proxy).
  const PROXY_ADAPTER_HOSTS: Record<string, string[]> = {
    sec_edgar: ['www.sec.gov', 'data.sec.gov', 'efts.sec.gov'],
    courtlistener: ['www.courtlistener.com'],
    opencorporates: ['api.opencorporates.com'],
  };

  app.get('/api/proxy/status', (_req, res) => {
    res.json({
      mode: 'server',
      adapters: {
        sec_edgar: {
          available: true,
          hosts: PROXY_ADAPTER_HOSTS.sec_edgar,
          keyConfigured: Boolean(process.env.SEC_USER_AGENT),
          keyEnvName: 'SEC_USER_AGENT (optional)',
        },
        courtlistener: {
          available: true,
          hosts: PROXY_ADAPTER_HOSTS.courtlistener,
          keyConfigured: Boolean(process.env.COURTLISTENER_API_KEY),
          keyEnvName: 'COURTLISTENER_API_KEY (optional)',
        },
        opencorporates: {
          available: true,
          hosts: PROXY_ADAPTER_HOSTS.opencorporates,
          keyConfigured: Boolean(process.env.OPENCORPORATES_API_KEY),
          keyEnvName: 'OPENCORPORATES_API_KEY (optional)',
        },
      },
    });
  });

  app.get('/api/proxy/:adapter', async (req, res) => {
    // Hard refusal of arbitrary URL relaying / open proxy attempts
    if (req.query.url || req.query.target || req.query.href || req.query.endpoint) {
      res.status(400).json({
        error: 'Open proxy refused: arbitrary ?url= relay requests are strictly disallowed.',
      });
      return;
    }

    const adapter = String(req.params.adapter || '').trim().toLowerCase();
    const allowedHosts = PROXY_ADAPTER_HOSTS[adapter];
    if (!allowedHosts) {
      res.status(404).json({
        error: `Unknown adapter "${adapter}". Allowed adapters: sec_edgar, courtlistener, opencorporates.`,
      });
      return;
    }

    const query = String(req.query.q || '').trim();
    if (!query || query.length > 200) {
      res.status(400).json({ error: 'Query parameter "q" is required (1–200 characters).' });
      return;
    }

    let upstreamUrl = '';
    const headers: Record<string, string> = { Accept: 'application/json' };

    if (adapter === 'sec_edgar') {
      headers['User-Agent'] =
        process.env.SEC_USER_AGENT || 'SCAVENGER-Research-Tool/1.0 (contact: local-research@example.com)';
      upstreamUrl = `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(query)}&from=0&size=8`;
    } else if (adapter === 'courtlistener') {
      if (process.env.COURTLISTENER_API_KEY) {
        headers['Authorization'] = `Token ${process.env.COURTLISTENER_API_KEY}`;
      }
      upstreamUrl = `https://www.courtlistener.com/api/rest/v4/search/?q=${encodeURIComponent(query)}&type=o&page_size=8`;
    } else if (adapter === 'opencorporates') {
      const apiToken = process.env.OPENCORPORATES_API_KEY;
      const tokenParam = apiToken ? `&api_token=${encodeURIComponent(apiToken)}` : '';
      upstreamUrl = `https://api.opencorporates.com/v0.4/companies/search?q=${encodeURIComponent(query)}&per_page=8${tokenParam}`;
    }

    try {
      const parsed = new URL(upstreamUrl);
      if (parsed.protocol !== 'https:' || !allowedHosts.includes(parsed.hostname.toLowerCase())) {
        res.status(403).json({ error: 'Upstream host blocked by strict adapter allowlist.' });
        return;
      }
      const upstreamRes = await fetch(parsed.toString(), {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      const text = await upstreamRes.text();
      if (!upstreamRes.ok) {
        res.status(upstreamRes.status).json({
          error: `${adapter} upstream returned HTTP ${upstreamRes.status}.`,
          adapter,
          status: upstreamRes.status,
          detail: text.slice(0, 260),
        });
        return;
      }
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = { rawSnippet: text.slice(0, 1200) };
      }

      // Normalize into SCAV-friendly records without leaking any upstream auth headers/tokens
      let items: Array<{
        id: string;
        title: string;
        url: string;
        date: string;
        provider: string;
        excerpt: string;
      }> = [];

      if (adapter === 'sec_edgar') {
        const hits = Array.isArray(data?.hits?.hits) ? data.hits.hits : [];
        items = hits.slice(0, 8).map((h: any, idx: number) => {
          const s = h?._source || {};
          const displayName = Array.isArray(s.display_names) ? s.display_names[0] : s.entity_name || 'SEC Filing';
          const form = s.form || s.file_type || 'Filing';
          const fileDate = s.file_date || '';
          const adsh = String(h?._id || '').split(':')[0] || `sec_${idx}`;
          const cik = Array.isArray(s.ciks) ? s.ciks[0] : '';
          const cleanAdsh = adsh.replace(/-/g, '');
          const filingUrl =
            cik && cleanAdsh
              ? `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${cleanAdsh}`
              : `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(query)}`;
          return {
            id: `sec_${adsh}_${idx}`,
            title: `${displayName} — Form ${form}`,
            url: filingUrl,
            date: String(fileDate),
            provider: 'SEC EDGAR',
            excerpt: `${displayName} filed ${form}${fileDate ? ` on ${fileDate}` : ''}. ${s.file_description || s.biz_locations?.join(', ') || ''}`.trim(),
          };
        });
      } else if (adapter === 'courtlistener') {
        const results = Array.isArray(data?.results) ? data.results : [];
        items = results.slice(0, 8).map((r: any, idx: number) => {
          const rel = String(r.absolute_url || '');
          const fullUrl = rel.startsWith('http') ? rel : `https://www.courtlistener.com${rel}`;
          const snippet = String(r.snippet || r.caseName || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          return {
            id: `cl_${r.id || r.cluster_id || idx}`,
            title: String(r.caseName || r.case_name || 'CourtListener Record'),
            url: fullUrl,
            date: String(r.dateFiled || r.date_filed || ''),
            provider: 'CourtListener',
            excerpt: `${r.court ? `${r.court}. ` : ''}${snippet}`.trim(),
          };
        });
      } else if (adapter === 'opencorporates') {
        const companies = Array.isArray(data?.results?.companies) ? data.results.companies : [];
        items = companies.slice(0, 8).map((entry: any, idx: number) => {
          const c = entry?.company || {};
          return {
            id: `oc_${c.jurisdiction_code || 'xx'}_${c.company_number || idx}`,
            title: `${c.name || 'Company'} (${c.jurisdiction_code || 'unknown'})`,
            url: String(c.opencorporates_url || ''),
            date: String(c.incorporation_date || ''),
            provider: 'OpenCorporates',
            excerpt: `Company #${c.company_number || 'n/a'} in ${c.jurisdiction_code || 'unknown'}; status: ${c.current_status || 'unspecified'}. ${c.registered_address_in_full || ''}`.trim(),
          };
        });
      }

      res.json({
        ok: true,
        adapter,
        host: parsed.hostname,
        query,
        count: items.length,
        items,
      });
    } catch (err: any) {
      res.status(502).json({
        error: `Proxy request to ${adapter} failed: ${err?.message || 'network or timeout error'}.`,
        adapter,
      });
    }
  });

  app.use('/api/proxy', (_req, res) => {
    res.status(400).json({ error: 'Invalid proxy endpoint. Use /api/proxy/:adapter with ?q=query.' });
  });

  // Shared Multi-Provider AI Router & Failover Management endpoints (no raw API keys accepted or exposed)
  app.get('/api/ai-router/status', async (_req, res) => {
    try {
      const snapshot = await getRouterSnapshot();
      res.json({ snapshot });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load AI router snapshot.' });
    }
  });

  app.post('/api/ai-router/policy', async (req, res) => {
    try {
      const snapshot = await updateRouterPolicy(req.body || {});
      res.json({ ok: true, snapshot });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid AI router policy.' });
    }
  });

  app.post('/api/ai-router/provider', async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.id) {
        res.status(400).json({ error: 'Provider id is required.' });
        return;
      }
      // Explicitly strip any accidental secret-like fields; credentials live exclusively in server process.env
      const { apiKey: _ignore1, secret: _ignore2, token: _ignore3, ...safePatch } = body;
      void _ignore1;
      void _ignore2;
      void _ignore3;
      const snapshot = await updateRouterProvider(safePatch);
      res.json({ ok: true, snapshot });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update AI provider configuration.' });
    }
  });

  app.post('/api/ai-router/reset', async (req, res) => {
    try {
      const providerId = req.body?.providerId ? String(req.body.providerId) : undefined;
      const snapshot = await resetProviderHealth(providerId);
      res.json({ ok: true, snapshot });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to reset provider health.' });
    }
  });

  app.post('/api/ai-router/probe', async (req, res) => {
    try {
      const providerId = String(req.body?.providerId || '').trim();
      if (!providerId) {
        res.status(400).json({ error: 'providerId is required.' });
        return;
      }
      const result = await probeProviderLive(providerId);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Provider probe failed.' });
    }
  });

  // Server-side Gemini proxy routes (exclusively using process.env.GEMINI_API_KEY)
  app.post('/api/ai/gemini/verify', async (_req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    let lastError = 'Server Gemini verification failed.';
    for (const model of models) {
      try {
        const result = await ai.models.generateContent({
          model,
          contents: 'Reply with OK',
          config: { maxOutputTokens: 8, temperature: 0 },
        });
        if (result?.text !== undefined) {
          res.json({ ok: true, model });
          return;
        }
      } catch (err: any) {
        lastError = err?.message || lastError;
      }
    }
    res.status(502).json({ ok: false, error: lastError });
  });

  app.post('/api/ai/gemini/generate-json', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt || prompt.length > 40000) {
      res.status(400).json({ error: 'prompt is required and must be under 40,000 characters.' });
      return;
    }
    const requestedModel = String(req.body?.model || '').trim();
    const allowedModels = new Set(['gemini-2.5-flash', 'gemini-2.0-flash']);
    const model = allowedModels.has(requestedModel) ? requestedModel : 'gemini-2.5-flash';
    try {
      const result = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      });
      res.json({
        ok: true,
        provider: 'gemini',
        model,
        text: result?.text || '',
      });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Server Gemini request failed.' });
    }
  });

  // Authenticated Cloud SQL (PostgreSQL) endpoints for per-user cloud investigations
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = req.user!.name ?? null;
      const user = await getOrCreateUser(uid, email, displayName);
      res.json({
        user: {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
        },
      });
    } catch (error: unknown) {
      console.error('Failed to sync authenticated user:', error);
      const message = error instanceof Error ? error.message : 'Failed to load user profile';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/cloud/investigations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = req.user!.name ?? null;
      await getOrCreateUser(uid, email, displayName);
      const rows = await listInvestigationsForFirebaseUid(uid);
      res.json({ investigations: rows });
    } catch (error: unknown) {
      console.error('Failed to fetch cloud investigations:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch investigations';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/cloud/investigations/:caseKey', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caseKey = String(req.params.caseKey || '').trim();
      if (!caseKey || caseKey.length > 128) {
        res.status(400).json({ error: 'Invalid caseKey.' });
        return;
      }
      const title = String(req.body?.title || 'Untitled Investigation').trim().slice(0, 240);
      const question = String(req.body?.question || '').slice(0, 2000);
      const status = String(req.body?.status || 'active').slice(0, 40);
      const payload = req.body?.payload ?? req.body;
      const payloadJson = JSON.stringify(payload);
      if (payloadJson.length > 2_000_000) {
        res.status(413).json({ error: 'Investigation payload exceeds 2 MB limit.' });
        return;
      }

      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = req.user!.name ?? null;
      const user = await getOrCreateUser(uid, email, displayName);
      const saved = await upsertInvestigationForUser({
        userId: user.id,
        caseKey,
        title,
        question,
        status,
        payloadJson,
      });
      res.json({ investigation: saved });
    } catch (error: unknown) {
      console.error('Failed to save cloud investigation:', error);
      const message = error instanceof Error ? error.message : 'Failed to save investigation';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/cloud/investigations/:caseKey', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caseKey = String(req.params.caseKey || '').trim();
      if (!caseKey || caseKey.length > 128) {
        res.status(400).json({ error: 'Invalid caseKey.' });
        return;
      }
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = req.user!.name ?? null;
      const user = await getOrCreateUser(uid, email, displayName);
      const deleted = await deleteInvestigationForUser(user.id, caseKey);
      res.json({ ok: deleted });
    } catch (error: unknown) {
      console.error('Failed to delete cloud investigation:', error);
      const message = error instanceof Error ? error.message : 'Failed to delete investigation';
      res.status(500).json({ error: message });
    }
  });

  // SCAVENGER Regenerative QR Distribution & Release Integrity endpoints
  app.get('/api/distribution/manifest', async (_req, res) => {
    try {
      const [config, apkIntegrity] = await Promise.all([
        loadDistributionConfig(),
        getStandaloneApkIntegrity(),
      ]);
      res.json({
        appName: 'SCAVENGER',
        pwaSupported: true,
        config,
        apkIntegrity,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to read distribution manifest.' });
    }
  });

  app.post('/api/distribution/config', async (req, res) => {
    try {
      const updated = await updateDistributionConfig(req.body || {});
      const apkIntegrity = await getStandaloneApkIntegrity();
      res.json({ ok: true, config: updated, apkIntegrity });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid distribution configuration.' });
    }
  });

  app.post('/api/distribution/scan', async (req, res) => {
    try {
      const result = await recordDistributionScan(req.body?.source);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to record scan telemetry.' });
    }
  });

  app.post('/api/distribution/analytics/reset', async (_req, res) => {
    try {
      const config = await resetDistributionAnalytics();
      res.json({ ok: true, config });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to reset scan analytics.' });
    }
  });

  // Direct native APK compilation and secure cryptographic signing
  app.post('/api/apk/compile', async (req, res) => {
    try {
      const body = req.body || {};
      const result = await compileAndSignApk({
        appName: String(body.appName || 'SCAVENGER'),
        packageName: String(body.packageName || 'com.scavenger.intelligence'),
        versionCode: Number(body.versionCode) || 103,
        versionName: String(body.versionName || '11.5.0'),
        orientation: String(body.orientation || 'sensor'),
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Native APK compilation and signing failed.' });
    }
  });

  // Executable code upgrade verification and sandboxed registration
  app.post('/api/upgrades/executable', async (req, res) => {
    try {
      const verified = verifyExecutableUpgrade(req.body);
      res.json({ ok: true, pack: verified });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Executable upgrade verification failed.' });
    }
  });

  // Buu-style Transactional Absorption Updater (separate child process for atomic swap)
  app.get('/api/updater/status', (_req, res) => {
    try {
      res.json({ ok: true, status: getBuuUpdaterStatus() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to read Buu updater status.' });
    }
  });

  app.post('/api/updater/absorb', (req, res) => {
    try {
      const status = buuAbsorbState(req.body?.note ? String(req.body.note) : undefined);
      res.json({ ok: true, status });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Absorb phase failed.' });
    }
  });

  app.post('/api/updater/digest', (req, res) => {
    try {
      const status = buuDigestArtifact({
        capabilityId: req.body?.capabilityId ? String(req.body.capabilityId) : undefined,
        capabilityName: req.body?.capabilityName ? String(req.body.capabilityName) : undefined,
        capabilityDescription: req.body?.capabilityDescription ? String(req.body.capabilityDescription) : undefined,
      });
      res.json({ ok: true, status });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Digest phase failed.' });
    }
  });

  app.post('/api/updater/sweet', (_req, res) => {
    try {
      const status = buuSweetenArtifact();
      res.json({ ok: true, status });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Sweet compilation/signing failed.' });
    }
  });

  app.post('/api/updater/consume', async (_req, res) => {
    try {
      const out = await buuConsumeArtifact();
      res.json({ ok: Boolean(out.workerResult?.ok), ...out });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Child-process consume failed.' });
    }
  });

  app.post('/api/updater/rollback', (req, res) => {
    try {
      const status = buuRollbackCheckpoint(req.body?.checkpointId ? String(req.body.checkpointId) : undefined);
      res.json({ ok: true, status });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Rollback failed.' });
    }
  });

  app.post('/api/updater/tamper-test', async (_req, res) => {
    try {
      const out = await buuRunTamperTest();
      res.json({ ok: true, ...out });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Tamper test failed to run.' });
    }
  });

  // Dynamic permanent QR redirect route (/r/scavenger?src=...)
  const handleDynamicRedirect = async (req: express.Request, res: express.Response) => {
    try {
      const source = sanitizeSourceTag(req.params.source || req.query.src || 'qr-direct');
      const cfg = await loadDistributionConfig();
      if (cfg.trackingEnabled) {
        await recordDistributionScan(source);
      }
      if (cfg.redirectMode === 'custom-url' && cfg.redirectTargetUrl) {
        const dest = new URL(cfg.redirectTargetUrl);
        dest.searchParams.set('dist', 'qr');
        dest.searchParams.set('src', source);
        res.redirect(302, dest.toString());
        return;
      }
      res.redirect(302, `/?dist=qr&src=${encodeURIComponent(source)}`);
    } catch {
      res.redirect(302, '/?dist=qr');
    }
  };

  app.get('/r/scavenger', handleDynamicRedirect);
  app.get(['/dist', '/dist/:source'], handleDynamicRedirect);

  // Independent Persistent Workspace & Verified Archive Vault endpoints
  app.get('/api/workspace/state', async (_req, res) => {
    try {
      const [pointer, cases] = await Promise.all([
        defaultArchiveStore.readWorkspacePointer(),
        defaultArchiveStore.listAndMigrateCases(),
      ]);
      res.json({
        activeCaseId: pointer.activeCaseId,
        updatedAt: pointer.updatedAt,
        cases,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to read workspace state.' });
    }
  });

  app.post('/api/workspace/active', async (req, res) => {
    try {
      const activeCaseId =
        req.body?.activeCaseId === null || req.body?.activeCaseId === ''
          ? null
          : String(req.body?.activeCaseId || '').trim();
      const pointer = await defaultArchiveStore.writeWorkspacePointer(activeCaseId);
      res.json({ ok: true, ...pointer });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update active workspace pointer.' });
    }
  });

  app.get('/api/vault/cases', async (_req, res) => {
    try {
      const cases = await defaultArchiveStore.listAndMigrateCases();
      res.json({ cases });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to read vault cases.' });
    }
  });

  app.post('/api/vault/cases', async (req, res) => {
    try {
      const payload = req.body?.caseData as InvestigationCase | undefined;
      if (!payload || typeof payload !== 'object' || !payload.id) {
        res.status(400).json({ error: 'Valid caseData with id is required.' });
        return;
      }
      const saved = await defaultArchiveStore.verifiedSaveCase(payload, {
        createBackup: false,
      });
      res.json({
        ok: true,
        verified: saved.verified,
        id: saved.caseData.id,
        integrityHash: saved.integrityHash,
        version: saved.version,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save case to vault.' });
    }
  });

  app.post('/api/vault/cases/verified', async (req, res) => {
    try {
      const payload = req.body?.caseData as InvestigationCase | undefined;
      if (!payload || typeof payload !== 'object' || !payload.id) {
        res.status(400).json({ error: 'Valid caseData with id is required.' });
        return;
      }
      const targetStatus = req.body?.targetStatus as InvestigationStatus | undefined;
      const action = req.body?.action as
        | 'saved'
        | 'paused'
        | 'archived'
        | 'completed'
        | 'reopened'
        | 'created'
        | undefined;
      const summary = req.body?.summary ? String(req.body.summary) : undefined;
      const createBackup = Boolean(req.body?.createBackup);

      const saved = await defaultArchiveStore.verifiedSaveCase(payload, {
        createBackup,
        targetStatus,
        action,
        summary,
      });

      let pointer = await defaultArchiveStore.readWorkspacePointer();
      if (req.body?.clearActiveWorkspace === true) {
        pointer = await defaultArchiveStore.writeWorkspacePointer(null);
      } else if (typeof req.body?.setActiveCaseId === 'string') {
        pointer = await defaultArchiveStore.writeWorkspacePointer(req.body.setActiveCaseId);
      }

      res.json({
        ...saved,
        activeCaseId: pointer.activeCaseId,
      });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        verified: false,
        error: err?.message || 'Verified persistent archive save failed.',
      });
    }
  });

  app.get('/api/vault/cases/:id/backups', async (req, res) => {
    try {
      const backups = await defaultArchiveStore.listBackups(req.params.id);
      res.json({ backups });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to list case backups.' });
    }
  });

  app.post('/api/vault/cases/:id/recover', async (req, res) => {
    try {
      const recovered = await defaultArchiveStore.recoverLatestBackup(
        req.params.id,
        req.body?.filename ? String(req.body.filename) : undefined
      );
      if (!recovered) {
        res.status(404).json({ error: 'No valid backup snapshot found for recovery.' });
        return;
      }
      res.json({ ok: true, caseData: recovered });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to recover backup.' });
    }
  });

  app.delete('/api/vault/cases/:id', async (req, res) => {
    try {
      const confirmToken = String(req.query?.confirm || req.body?.confirm || '');
      await defaultArchiveStore.permanentlyDeleteCase(req.params.id, confirmToken);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to delete case.' });
    }
  });

  // Automated impartial data ingestion pipeline
  app.post('/api/ingest/run', async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim();
      const scope = String(req.body?.scope || '').trim();
      const caseId = req.body?.caseId ? String(req.body.caseId) : undefined;
      const adapters = Array.isArray(req.body?.adapters)
        ? req.body.adapters.map(String)
        : ['impartial_news', 'academic', 'primary_records'];
      const existingDocKeys = Array.isArray(req.body?.existingDocKeys)
        ? req.body.existingDocKeys.map(String)
        : [];

      if (!query) {
        res.status(400).json({ error: 'Query is required for automated ingestion.' });
        return;
      }

      const result = await runAutomatedIngestion(ai, {
        query,
        scope,
        adapters,
        existingDocKeys,
      });

      // Optionally sync newly ingested docs straight into the server vault if caseId exists
      if (caseId && result.docs.length > 0) {
        const existingCase = await defaultArchiveStore.loadCase(caseId);
        if (existingCase) {
          const existingIds = new Set(existingCase.docs.map((d) => d.id));
          const merged = [
            ...existingCase.docs,
            ...result.docs.filter((d) => !existingIds.has(d.id)),
          ];
          existingCase.docs = merged;
          existingCase.audit.unshift({
            at: new Date().toISOString(),
            s: `Automated ingestion retrieved ${result.dedupedCount} unique source(s) for "${query}"`,
          });
          await defaultArchiveStore.verifiedSaveCase(existingCase, { createBackup: false });
        }
      }

      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Automated ingestion failed.' });
    }
  });

  // Direct external URL ingestion (SSRF-hardened)
  app.post('/api/ingest/url', async (req, res) => {
    try {
      const rawUrl = String(req.body?.url || '').trim();
      if (!rawUrl) {
        res.status(400).json({ error: 'URL is required.' });
        return;
      }
      assertSafeExternalUrl(rawUrl);
      const [fetched, snap] = await Promise.all([
        fetchSafeExternalText(rawUrl, 9500),
        fetchWaybackSnapshot(rawUrl),
      ]);
      let host = 'web';
      try {
        host = new URL(fetched.url).hostname.replace(/^www\./, '');
      } catch {
        host = 'web';
      }
      const doc: SourceDoc = {
        id: 'url_' + sha256Hex(fetched.url).slice(0, 10),
        title: String(req.body?.title || '').trim() || fetched.title,
        url: fetched.url,
        date: String(req.body?.date || '').trim(),
        text: fetched.text,
        ret: fetched.text.length > 400 ? 'full' : 'snippet',
        root: host,
        provider: String(req.body?.provider || '').trim() || host,
        category: 'manual',
        pubKey: computePubKey({ url: fetched.url, title: fetched.title }),
        sha256: sha256Hex(fetched.text),
        ingestedAt: new Date().toISOString(),
        extracted: false,
        archivedSnapshotUrl: snap.archivedSnapshotUrl,
        archivedAt: snap.archivedAt,
      };
      res.json({ doc });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to ingest URL.' });
    }
  });

  // Wayback Machine snapshot verification & content-hash pinning (SSRF-hardened)
  app.post('/api/ingest/snapshot', async (req, res) => {
    try {
      const rawUrl = String(req.body?.url || '').trim();
      if (!rawUrl) {
        res.status(400).json({ error: 'URL is required.' });
        return;
      }
      const parsed = assertSafeExternalUrl(rawUrl);
      const snap = await fetchWaybackSnapshot(parsed.toString());
      res.json({
        ok: true,
        url: parsed.toString(),
        archivedSnapshotUrl:
          snap.archivedSnapshotUrl || `https://web.archive.org/save/${parsed.toString()}`,
        archivedAt: snap.archivedAt || new Date().toISOString(),
        verifiedAvailable: Boolean(snap.archivedSnapshotUrl),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to check archive snapshot.' });
    }
  });

  // Document entity, relationship & tone extraction with deterministic SCAV verification
  app.post('/api/analyze/extract', async (req, res) => {
    try {
      const doc = req.body?.doc as SourceDoc | undefined;
      if (!doc || !doc.text) {
        res.status(400).json({ error: 'Document with text is required.' });
        return;
      }
      const raw = await extractDocumentIntelligence(ai, doc);
      const acceptedEdges: typeof raw.edges = [];
      const rejectedReasons: string[] = [];

      for (const edge of raw.edges) {
        const check = validateExtractionCandidate(edge, doc.text);
        if (check.valid) {
          acceptedEdges.push(edge);
        } else {
          rejectedReasons.push(
            `Rejected "${edge.from} -> ${edge.relation} -> ${edge.to}": ${check.reason}`
          );
        }
      }

      res.json({
        entities: raw.entities,
        edges: acceptedEdges,
        rejectedReasons,
        toneProfile: raw.toneProfile,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Extraction failed.' });
    }
  });

  // Narrative clustering & Omission Matrix analysis (Hybrid Gemini + Computational NLP)
  app.post('/api/analyze/corpus', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      if (!investigation) {
        res.status(400).json({ error: 'Investigation payload is required.' });
        return;
      }
      const analysis = await analyzeCorpusNarrativesAndOmissions(ai, investigation);
      res.json({ analysis });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Corpus narrative analysis failed.' });
    }
  });

  // Deterministic Computational NLP clustering & omission analysis
  app.post('/api/analyze/nlp', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      if (!investigation) {
        res.status(400).json({ error: 'Investigation payload is required.' });
        return;
      }
      const analysis = analyzeCorpusNlp(investigation);
      res.json({ analysis });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Statistical NLP analysis failed.' });
    }
  });

  // Geospatial regional interest mapping for the interactive 3D globe
  app.post('/api/analyze/globe', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      if (!investigation) {
        res.status(400).json({ error: 'Investigation payload is required.' });
        return;
      }
      const globalInterests = await mapGlobalInterests(ai, investigation);
      res.json({ globalInterests });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Global interest mapping failed.' });
    }
  });

  // Unbiased structured report synthesis
  app.post('/api/report/generate', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      if (!investigation) {
        res.status(400).json({ error: 'Investigation payload is required.' });
        return;
      }
      const report = await generateUnbiasedReport(ai, investigation);
      res.json({ report });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Report synthesis failed.' });
    }
  });

  // Adversarial critique
  app.post('/api/report/critique', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      if (!investigation) {
        res.status(400).json({ error: 'Investigation payload is required.' });
        return;
      }
      const critique = await critiqueInvestigation(ai, investigation);
      res.json({ critique });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Critique failed.' });
    }
  });

  // One-question AI-assisted investigation staging preparation (Stages 0-7 + Proposed Records)
  app.post('/api/investigate/prepare', async (req, res) => {
    try {
      const question = String(req.body?.question || '').trim();
      const scope = String(req.body?.scope || '').trim();
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      const runIngestion = req.body?.runIngestion !== false;
      const adapters = Array.isArray(req.body?.adapters)
        ? req.body.adapters.map(String)
        : ['impartial_news', 'academic', 'primary_records'];

      if (!question || !investigation) {
        res.status(400).json({ error: 'Both question and investigation payload are required.' });
        return;
      }

      let workingCase: InvestigationCase = {
        ...investigation,
        question,
        scope: scope || investigation.scope,
      };
      let newlyRetrievedDocs: SourceDoc[] = [];
      let ingestionErrors: string[] = [];
      const sourceAccessSummary: Array<{
        adapterOrUrl: string;
        status: 'fetched' | 'inaccessible' | 'no_results' | 'unavailable';
        note: string;
      }> = [];

      if (runIngestion) {
        try {
          const parsedPrompt = parseStructuredInvestigationPrompt(question);
          const ingestRes = await runAutomatedIngestion(ai, {
            query: parsedPrompt.searchQuery || question,
            scope: scope || investigation.scope,
            adapters,
            existingDocKeys: (investigation.docs || []).map((d) => d.pubKey || computePubKey(d)),
          });
          newlyRetrievedDocs = ingestRes.docs;
          ingestionErrors = ingestRes.errors || [];
          const existingIds = new Set((workingCase.docs || []).map((d) => d.id));
          workingCase = {
            ...workingCase,
            docs: [
              ...(workingCase.docs || []),
              ...newlyRetrievedDocs.filter((d) => !existingIds.has(d.id)),
            ],
          };
          for (const ad of ingestRes.adaptersRun || adapters) {
            const matchedErr = ingestionErrors.find((e) =>
              e.toLowerCase().includes(ad.toLowerCase().replace('_', ' '))
            );
            sourceAccessSummary.push({
              adapterOrUrl: ad,
              status: matchedErr
                ? 'inaccessible'
                : newlyRetrievedDocs.length > 0
                ? 'fetched'
                : 'no_results',
              note:
                matchedErr ||
                `${newlyRetrievedDocs.length} new source(s) returned for query.`,
            });
          }
        } catch (err: any) {
          ingestionErrors.push(err?.message || 'Source retrieval step failed.');
          sourceAccessSummary.push({
            adapterOrUrl: adapters.join(', '),
            status: 'inaccessible',
            note: err?.message || 'Remote public sources unavailable.',
          });
        }
      }

      const prepared = await prepareInvestigationPackage(ai, {
        question,
        scope,
        investigation: workingCase,
        sourceAccessSummary: sourceAccessSummary.length ? sourceAccessSummary : undefined,
        ingestionErrors,
      });

      res.json({
        proposedRecords: prepared.proposedRecords,
        preparation: prepared.preparation,
        docs: newlyRetrievedDocs,
        ingestionErrors,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Investigation preparation failed.' });
    }
  });

  // Interview, speech, and testimony verbatim clue extraction (strictly research leads)
  app.post('/api/investigate/interview-clues', async (req, res) => {
    try {
      const text = String(req.body?.text || '').trim();
      const sourceTitle = String(req.body?.sourceTitle || 'Interview / Speech / Testimony').trim();
      const sourceUrl = req.body?.sourceUrl ? String(req.body.sourceUrl).trim() : undefined;
      const speaker = req.body?.speaker ? String(req.body.speaker).trim() : undefined;
      const date = req.body?.date ? String(req.body.date).trim() : undefined;

      if (!text || text.length < 20) {
        res.status(400).json({ error: 'Provide interview, speech, or testimony text (at least 20 characters).' });
        return;
      }

      const result = await extractInterviewClues(ai, {
        text,
        sourceTitle,
        sourceUrl,
        speaker,
        date,
      });

      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Interview clue extraction failed.' });
    }
  });

  // Question-to-Intelligence Multi-System Orchestration routes
  app.post('/api/orchestrate/preliminary', async (req, res) => {
    try {
      const question = String(req.body?.question || '').trim();
      const scope = String(req.body?.scope || '').trim();
      if (!question) {
        res.status(400).json({ error: 'Question is required.' });
        return;
      }
      const result = await assessQuestionAndPlan(ai, question, scope);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Preliminary assessment failed.' });
    }
  });

  app.post('/api/orchestrate/panoptic', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      const subQuestions = Array.isArray(req.body?.subQuestions) ? req.body.subQuestions : [];
      if (!investigation) {
        res.status(400).json({ error: 'Investigation payload is required.' });
        return;
      }
      const result = await runPanopticPass(ai, investigation, subQuestions);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'PANOPTIC chronology & squeeze pass failed.' });
    }
  });

  app.post('/api/orchestrate/challenge', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      const session = req.body?.session;
      if (!investigation || !session) {
        res.status(400).json({ error: 'Investigation and orchestration session are required.' });
        return;
      }
      const result = await challengeAndRefineOrchestration(ai, investigation, session);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Cross-system challenge pass failed.' });
    }
  });

  app.post('/api/orchestrate/consolidate', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      const session = req.body?.session;
      if (!investigation || !session) {
        res.status(400).json({ error: 'Investigation and orchestration session are required.' });
        return;
      }
      const result = await synthesizeConsolidatedReport(ai, investigation, session);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Consolidated report synthesis failed.' });
    }
  });

  // WIT Engine, Picture Finder, and Audio Intelligence backend endpoints
  app.post('/api/wit/analyze', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      const claim = String(req.body?.claim || '').trim();
      const category = String(req.body?.category || 'general').trim();
      if (!claim || !investigation) {
        res.status(400).json({ error: 'Claim and investigation are required.' });
        return;
      }
      const result = await analyzeWitClaim(ai, investigation, claim, category);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'WIT analysis failed.' });
    }
  });

  app.post('/api/pictures/search', async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim();
      const category = String(req.body?.category || 'building').trim();
      if (!query) {
        res.status(400).json({ error: 'Query is required.' });
        return;
      }
      const pictures = await searchWikimediaPictures(query, category);
      res.json({ pictures });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Picture search failed.' });
    }
  });

  app.post('/api/audio/transcribe', async (req, res) => {
    try {
      const investigation = req.body?.investigation as InvestigationCase | undefined;
      const transcript = String(req.body?.transcript || '').trim();
      const sessionTitle = String(req.body?.sessionTitle || '').trim();
      if (!transcript || !investigation) {
        res.status(400).json({ error: 'Transcript and investigation are required.' });
        return;
      }
      const result = await analyzeAudioTranscript(ai, investigation, transcript, sessionTitle);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Audio analysis failed.' });
    }
  });

  // Closed & Open PR Systems, University Material Seeker, Translation & Continuous Self-Evolution routes
  app.get('/api/evolution/state', async (_req, res) => {
    try {
      const state = await loadEvolutionState();
      res.json({ state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load evolution state.' });
    }
  });

  app.post('/api/evolution/seek-university', async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim().slice(0, 240);
      if (!query) {
        res.status(400).json({ error: 'Academic query is required.' });
        return;
      }
      const rawLevel = String(req.body?.level || 'undergraduate');
      const level = (['undergraduate', 'honours', 'masters', 'doctoral'].includes(rawLevel)
        ? rawLevel
        : 'undergraduate') as 'undergraduate' | 'honours' | 'masters' | 'doctoral';
      const targetLanguage = String(req.body?.targetLanguage || 'English').trim().slice(0, 48);
      const result = await seekUniversityMaterials({ query, level, targetLanguage });
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'University material search failed.' });
    }
  });

  app.post('/api/evolution/translate', async (req, res) => {
    try {
      const text = String(req.body?.text || '').trim().slice(0, 12000);
      const targetLanguage = String(req.body?.targetLanguage || '').trim().slice(0, 48);
      const title = String(req.body?.title || '').trim().slice(0, 200);
      const materialId = req.body?.materialId ? String(req.body.materialId).slice(0, 80) : undefined;
      if (!text || !targetLanguage) {
        res.status(400).json({ error: 'text and targetLanguage are required.' });
        return;
      }
      const result = await translateMaterialOnServer({ text, targetLanguage, title, materialId });
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Translation failed.' });
    }
  });

  app.post('/api/evolution/run-cycle', async (req, res) => {
    try {
      const trigger = req.body?.trigger === 'catchup' ? 'catchup' : 'manual';
      const result = await runAutonomousEvolutionCycle(trigger);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Self-evolution cycle failed.' });
    }
  });

  app.post('/api/evolution/self-upgrade-loop', async (req, res) => {
    try {
      const body = req.body || {};
      const result = await runSelfUpgradeLoopOnServer({
        diagnosisMarkdown: String(body.diagnosisMarkdown || '').slice(0, 24000),
        checks: Array.isArray(body.checks) ? body.checks.slice(0, 30) : [],
        customSpecs: Array.isArray(body.customSpecs) ? body.customSpecs.slice(0, 30) : [],
        installedPackIds: Array.isArray(body.installedPackIds)
          ? body.installedPackIds.map((x: unknown) => String(x)).slice(0, 80)
          : [],
        activeCaseTitle: body.activeCaseTitle ? String(body.activeCaseTitle).slice(0, 200) : undefined,
        activeCaseQuestion: body.activeCaseQuestion ? String(body.activeCaseQuestion).slice(0, 400) : undefined,
      });
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Closed-loop self-upgrade failed.' });
    }
  });

  app.post('/api/evolution/user-signal', async (req, res) => {
    try {
      const kind = String(req.body?.kind || '');
      const value = String(req.body?.value || '').trim().slice(0, 120);
      if (
        !['tab', 'os', 'topic', 'language', 'register', 'academic_level'].includes(kind) ||
        !value
      ) {
        res.status(400).json({ error: 'Valid kind and value are required.' });
        return;
      }
      const state = await recordUserSignalOnServer({
        kind: kind as 'tab' | 'os' | 'topic' | 'language' | 'register' | 'academic_level',
        value,
      });
      res.json({ state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to record user adaptation signal.' });
    }
  });

  app.post('/api/evolution/bus-event', async (req, res) => {
    try {
      const fromModule = String(req.body?.fromModule || '').trim().slice(0, 60);
      const toModule = String(req.body?.toModule || 'all_modules').trim().slice(0, 60);
      const kind = String(req.body?.kind || 'document.added');
      const summary = String(req.body?.summary || '').trim().slice(0, 400);
      const caseId = req.body?.caseId ? String(req.body.caseId).slice(0, 80) : undefined;
      if (!fromModule || !summary) {
        res.status(400).json({ error: 'fromModule and summary are required.' });
        return;
      }
      const allowedKinds = [
        'document.added',
        'audio.analyzed',
        'wit.checked',
        'picture.indexed',
        'university.ingested',
        'university.translated',
        'user.adapted',
        'evolution.cycle',
        'boundary.enforced',
      ];
      const safeKind = (allowedKinds.includes(kind) ? kind : 'document.added') as any;
      const state = await pushBusEventToServer({
        fromModule,
        toModule,
        kind: safeKind,
        summary,
        caseId,
      });
      res.json({ state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to record nervous bus event.' });
    }
  });

  app.post('/api/evolution/config', async (req, res) => {
    try {
      const state = await updateEvolutionConfigOnServer(req.body || {});
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update evolution config.' });
    }
  });

  // ===== ASCENT — Unified Intelligence Ecosystem Endpoints =====
  app.get('/api/ascent/state', async (req, res) => {
    try {
      const state = await loadAscentState();
      await sendJsonMaybeGzip(req, res, { state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load ASCENT ecosystem state.' });
    }
  });

  app.post('/api/ascent/permissions', async (req, res) => {
    try {
      const state = await loadAscentState();
      const patch = req.body || {};
      state.permissions = {
        ...state.permissions,
        ...(typeof patch.allowLocationAccess === 'boolean' ? { allowLocationAccess: patch.allowLocationAccess } : {}),
        ...(typeof patch.allowWeatherPolling === 'boolean' ? { allowWeatherPolling: patch.allowWeatherPolling } : {}),
        ...(typeof patch.allowGlobalFeedPolling === 'boolean' ? { allowGlobalFeedPolling: patch.allowGlobalFeedPolling } : {}),
        ...(typeof patch.allowMarketFeedPolling === 'boolean' ? { allowMarketFeedPolling: patch.allowMarketFeedPolling } : {}),
        ...(typeof patch.allowAutonomousSimulation === 'boolean' ? { allowAutonomousSimulation: patch.allowAutonomousSimulation } : {}),
        ...(typeof patch.quietHoursEnabled === 'boolean' ? { quietHoursEnabled: patch.quietHoursEnabled } : {}),
        ...(Number.isFinite(Number(patch.quietStartHour)) ? { quietStartHour: Math.max(0, Math.min(23, Number(patch.quietStartHour))) } : {}),
        ...(Number.isFinite(Number(patch.quietEndHour)) ? { quietEndHour: Math.max(0, Math.min(23, Number(patch.quietEndHour))) } : {}),
        liveBrokerageDisabled: true,
      };
      if (Array.isArray(patch.overviewPanelOrder)) {
        state.overviewPanelOrder = patch.overviewPanelOrder.map(String).slice(0, 12);
      }
      appendAscentAudit(state, 'permissions', 'Updated explicit ecosystem permissions & layout preferences.');
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update ASCENT permissions.' });
    }
  });

  app.post('/api/ascent/market/fetch', async (req, res) => {
    try {
      const state = await loadAscentState();
      const instrument = String(req.body?.instrument || state.activeInstrument || 'XAUUSD').toUpperCase();
      const timeframe = (req.body?.timeframe || state.activeTimeframe || '1h') as any;
      state.activeInstrument = instrument;
      state.activeTimeframe = timeframe;
      const feed = await fetchMarketFeed(state, instrument, timeframe);
      const instMeta = state.instruments.find((i) => i.symbol === instrument);
      const pairedFeed = instMeta?.correlatedPair ? state.marketFeeds[instMeta.correlatedPair] : undefined;
      const structure = analyzeMarketStructure(instrument, timeframe, feed.bars, pairedFeed?.bars, instMeta?.correlatedPair);
      await saveAscentState(state);
      await sendJsonMaybeGzip(req, res, { feed, structure, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Market analysis request failed.' });
    }
  });

  app.post('/api/ascent/market/import-csv', async (req, res) => {
    try {
      const state = await loadAscentState();
      const instrument = String(req.body?.instrument || state.activeInstrument || 'XAUUSD').toUpperCase();
      const timeframe = (req.body?.timeframe || state.activeTimeframe || '1h') as any;
      const bars = Array.isArray(req.body?.bars) ? req.body.bars : parseCsvOhlcv(String(req.body?.csv || ''));
      if (bars.length < 5) {
        res.status(400).json({ error: 'Provide at least 5 valid CSV/JSON OHLCV rows (time,open,high,low,close[,volume]).' });
        return;
      }
      state.activeInstrument = instrument;
      state.activeTimeframe = timeframe;
      state.marketFeeds[instrument] = {
        instrument,
        timeframe,
        status: 'imported',
        provider: 'User Historical CSV/JSON Import',
        retrievedAt: new Date().toISOString(),
        bars: bars.slice(-400),
      };
      const structure = analyzeMarketStructure(instrument, timeframe, state.marketFeeds[instrument].bars);
      appendAscentAudit(state, 'trading', `Imported ${bars.length} historical bars for ${instrument} (${timeframe}).`);
      await saveAscentState(state);
      res.json({ feed: state.marketFeeds[instrument], structure, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to import OHLCV bars.' });
    }
  });

  app.post('/api/ascent/strategy/backtest', async (req, res) => {
    try {
      const state = await loadAscentState();
      const config = {
        instrument: String(req.body?.instrument || state.activeInstrument || 'XAUUSD').toUpperCase(),
        timeframe: (req.body?.timeframe || state.activeTimeframe || '1h') as any,
        strategy: (req.body?.strategy || 'ict_bos_choch') as any,
        riskPerTradePct: Number(req.body?.riskPerTradePct) || 1.0,
        rewardToRiskTarget: Number(req.body?.rewardToRiskTarget) || 2.0,
        spreadBps: Number(req.body?.spreadBps ?? 2),
        slippageBps: Number(req.body?.slippageBps ?? 1),
        inSampleRatio: Number(req.body?.inSampleRatio ?? 0.7),
      };
      const report = runStrategyBacktest(state, config);
      await saveAscentState(state);
      res.json({ report, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Strategy backtest failed.' });
    }
  });

  app.post('/api/ascent/trading/mode', async (req, res) => {
    try {
      const state = await loadAscentState();
      const mode = String(req.body?.simulationMode || 'analyst');
      if (!['analyst', 'supervised', 'autonomous'].includes(mode)) {
        res.status(400).json({ error: 'Invalid simulation mode.' });
        return;
      }
      if (mode === 'autonomous' && !state.permissions.allowAutonomousSimulation) {
        res.status(403).json({ error: 'Autonomous simulation requires explicit authorization in Settings & Permissions first.' });
        return;
      }
      state.simulationMode = mode as any;
      appendAscentAudit(state, 'trading', `Switched simulation mode to ${mode}.`);
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update simulation mode.' });
    }
  });

  app.post('/api/ascent/trading/execute', async (req, res) => {
    try {
      const state = await loadAscentState();
      const out = evaluateAndExecuteSimulatedTrade(state, req.body || {});
      await saveAscentState(state);
      res.json({ ...out, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Simulated order evaluation failed.' });
    }
  });

  app.post('/api/ascent/trading/close', async (req, res) => {
    try {
      const state = await loadAscentState();
      const pos = closeSimulatedPosition(state, String(req.body?.positionId || ''), Number(req.body?.exitPrice));
      await saveAscentState(state);
      res.json({ position: pos, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to close simulated position.' });
    }
  });

  app.post('/api/ascent/risk/config', async (req, res) => {
    try {
      const state = await loadAscentState();
      const b = req.body || {};
      state.riskConfig = {
        ...state.riskConfig,
        ...(Number.isFinite(Number(b.maxRiskPerTradePct)) ? { maxRiskPerTradePct: Math.max(0.1, Math.min(5, Number(b.maxRiskPerTradePct))) } : {}),
        ...(Number.isFinite(Number(b.maxDailyLossPct)) ? { maxDailyLossPct: Math.max(0.5, Math.min(15, Number(b.maxDailyLossPct))) } : {}),
        ...(Number.isFinite(Number(b.maxDrawdownPct)) ? { maxDrawdownPct: Math.max(1, Math.min(35, Number(b.maxDrawdownPct))) } : {}),
        ...(Number.isFinite(Number(b.maxTotalExposurePct)) ? { maxTotalExposurePct: Math.max(0.5, Math.min(20, Number(b.maxTotalExposurePct))) } : {}),
        ...(Number.isFinite(Number(b.maxCorrelatedPositions)) ? { maxCorrelatedPositions: Math.max(1, Math.min(6, Number(b.maxCorrelatedPositions))) } : {}),
        ...(Number.isFinite(Number(b.maxConsecutiveLosses)) ? { maxConsecutiveLosses: Math.max(1, Math.min(10, Number(b.maxConsecutiveLosses))) } : {}),
        ...(typeof b.emergencyShutdown === 'boolean' ? { emergencyShutdown: b.emergencyShutdown } : {}),
        forbidLossRecoverySizing: true,
      };
      if (typeof b.emergencyShutdown === 'boolean') {
        state.riskEvents.unshift({
          id: ascentUid('rsk'),
          at: new Date().toISOString(),
          severity: b.emergencyShutdown ? 'critical' : 'info',
          action: b.emergencyShutdown ? 'shutdown_triggered' : 'shutdown_cleared',
          instrument: 'ALL',
          reason: b.emergencyShutdown ? 'Manual emergency risk shutdown engaged.' : 'Manual emergency risk shutdown cleared.',
        });
      }
      appendAscentAudit(state, 'risk_engine', 'Updated Independent Risk Intelligence limits.');
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update risk configuration.' });
    }
  });

  app.get('/api/ascent/weather/search', async (req, res) => {
    try {
      const q = String(req.query?.q || '').trim();
      if (!q) {
        res.status(400).json({ error: 'Search query q is required.' });
        return;
      }
      const results = await geocodeGlobalPlace(q);
      res.json({ results });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Geocoding search failed.' });
    }
  });

  app.post('/api/ascent/weather/refresh', async (req, res) => {
    try {
      const state = await loadAscentState();
      const targetLocId = req.body?.locationId ? String(req.body.locationId) : null;
      const targets = targetLocId ? state.locations.filter((l) => l.id === targetLocId) : state.locations;
      await Promise.all(targets.map((loc) => fetchWeatherForLocation(state, loc)));
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Weather refresh failed.' });
    }
  });

  app.post('/api/ascent/weather/locations', async (req, res) => {
    try {
      const state = await loadAscentState();
      const body = req.body || {};
      if (body.action === 'remove' && body.id) {
        state.locations = state.locations.filter((l) => l.id !== String(body.id));
        delete state.weatherByLocation[String(body.id)];
      } else {
        const lat = Number(body.lat);
        const lon = Number(body.lon);
        const label = String(body.label || '').trim();
        const kind = (body.kind || 'city') as any;
        if (!label || !Number.isFinite(lat) || !Number.isFinite(lon)) {
          res.status(400).json({ error: 'Location label, latitude, and longitude are required.' });
          return;
        }
        if (kind === 'current_permission' && !state.permissions.allowLocationAccess) {
          res.status(403).json({ error: 'Enable Location Access permission before saving current coordinates.' });
          return;
        }
        const loc = {
          id: ascentUid('loc'),
          label,
          kind,
          lat,
          lon,
          country: String(body.country || ''),
          permissionGrantedAt: kind === 'current_permission' ? new Date().toISOString() : undefined,
        };
        state.locations.unshift(loc);
        await fetchWeatherForLocation(state, loc);
      }
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Location update failed.' });
    }
  });

  app.post('/api/ascent/environmental/refresh', async (_req, res) => {
    try {
      const state = await loadAscentState();
      const out = await refreshEnvironmentalHazards(state);
      await saveAscentState(state);
      res.json({ ...out, state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Environmental hazard refresh failed.' });
    }
  });

  app.post('/api/ascent/global/refresh', async (req, res) => {
    try {
      const state = await loadAscentState();
      const query = String(req.body?.query || '');
      const out = await refreshGlobalIntelligence(state, query);
      await saveAscentState(state);
      res.json({ ...out, state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Global intelligence refresh failed.' });
    }
  });

  app.post('/api/ascent/multi-agent/brief', async (req, res) => {
    try {
      const state = await loadAscentState();
      const topic = String(req.body?.topic || '');
      const caseId = req.body?.caseId ? String(req.body.caseId) : null;
      const linkedCase = caseId ? await defaultArchiveStore.loadCase(caseId) : null;
      const brief = await generateMultiAgentBrief(state, topic, linkedCase);
      await saveAscentState(state);
      res.json({ brief, state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Multi-agent brief generation failed.' });
    }
  });

  app.post('/api/ascent/alerts/ack', async (req, res) => {
    try {
      const state = await loadAscentState();
      const id = String(req.body?.alertId || '');
      if (id === 'ALL') {
        for (const a of state.alerts) a.acknowledged = true;
      } else {
        const hit = state.alerts.find((a) => a.id === id);
        if (hit) hit.acknowledged = true;
      }
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to acknowledge alert.' });
    }
  });

  app.post('/api/ascent/recommendations/decide', async (req, res) => {
    try {
      const state = await loadAscentState();
      const id = String(req.body?.id || '');
      const decision = String(req.body?.decision || '');
      const userNote = req.body?.note ? String(req.body.note) : undefined;
      const rec = state.recommendations.find((r) => r.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Recommendation not found.' });
        return;
      }
      if (!['approved', 'rejected', 'deferred', 'needs_research'].includes(decision)) {
        res.status(400).json({ error: 'Invalid recommendation decision.' });
        return;
      }
      rec.previousSnapshot = JSON.stringify({ status: rec.status, decidedAt: rec.decidedAt });
      rec.status = decision as any;
      rec.decidedAt = new Date().toISOString();
      if (userNote) rec.userNote = userNote;
      appendAscentAudit(state, 'recommendation_centre', `User decided "${decision}" on "${rec.title}".`);
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save recommendation decision.' });
    }
  });

  app.post('/api/ascent/backup/snapshot', async (_req, res) => {
    try {
      const state = await loadAscentState();
      await saveAscentState(state, true);
      res.json({ ok: true, savedAt: state.updatedAt, state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to write ASCENT backup snapshot.' });
    }
  });

  // --- Cross-Domain Intelligence Engine (xd) ---
  app.post('/api/ascent/cross-domain/config', async (req, res) => {
    try {
      const state = await loadAscentState();
      const xd = state.crossDomain || createDefaultCrossDomainState();
      if (Number.isFinite(Number(req.body?.windowDays))) {
        xd.windowDays = Math.max(0, Math.min(90, Number(req.body.windowDays)));
      }
      if (Number.isFinite(Number(req.body?.maxDistanceKm))) {
        xd.maxDistanceKm = Math.max(10, Math.min(20000, Number(req.body.maxDistanceKm)));
      }
      xd.links = computeCrossDomainLinks(xd);
      xd.lastUpdatedAt = new Date().toISOString();
      state.crossDomain = xd;
      appendAscentAudit(state, 'cross_domain', `Updated Cross-Domain window (±${xd.windowDays}d, ${xd.maxDistanceKm}km).`);
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update Cross-Domain settings.' });
    }
  });

  app.post('/api/ascent/cross-domain/fetch', async (req, res) => {
    try {
      const state = await loadAscentState();
      const xd = state.crossDomain || createDefaultCrossDomainState();
      const provider = String(req.body?.provider || 'usgs');
      let fetched: any[] = [];
      if (provider === 'usgs') {
        fetched = await fetchXdUsgsQuakes(Number(req.body?.minMagnitude) || 4.5);
      } else if (provider === 'open_meteo') {
        fetched = await fetchXdOpenMeteo(state.locations || []);
      } else if (provider === 'eonet') {
        fetched = await fetchXdNasaEonet();
      } else {
        res.status(400).json({ error: `Unsupported cross-domain provider: ${provider}` });
        return;
      }

      const seen = new Set(xd.findings.map((f) => f.id));
      let added = 0;
      for (const item of fetched) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          xd.findings.unshift(item);
          added++;
        }
      }
      xd.findings = xd.findings.slice(0, 300);
      xd.links = computeCrossDomainLinks(xd);
      xd.lastUpdatedAt = new Date().toISOString();
      state.crossDomain = xd;
      appendAscentAudit(state, 'cross_domain', `Fetched ${fetched.length} (${added} new) findings from ${provider}.`);
      await saveAscentState(state);
      res.json({ added, totalFetched: fetched.length, state });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Cross-Domain external feed request failed.' });
    }
  });

  app.post('/api/ascent/cross-domain/finding', async (req, res) => {
    try {
      const state = await loadAscentState();
      const xd = state.crossDomain || createDefaultCrossDomainState();
      const b = req.body || {};
      const title = String(b.title || '').trim();
      const domain = String(b.domain || '').trim() as any;
      const date = String(b.date || '').trim();
      if (!title || !domain || !date) {
        res.status(400).json({ error: 'Title, domain, and date (YYYY-MM-DD) are required.' });
        return;
      }
      const finding = {
        id: ascentUid('xdf'),
        domain,
        title,
        summary: String(b.summary || '').trim(),
        date,
        lat: b.lat !== '' && b.lat != null && Number.isFinite(Number(b.lat)) ? Number(b.lat) : null,
        lon: b.lon !== '' && b.lon != null && Number.isFinite(Number(b.lon)) ? Number(b.lon) : null,
        locationLabel: String(b.locationLabel || '').trim() || undefined,
        sourceName: String(b.sourceName || 'Manual entry').trim(),
        url: String(b.url || '').trim(),
        quote: String(b.quote || '').trim() || undefined,
        metricValue: String(b.metricValue || '').trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      xd.findings.unshift(finding);
      xd.links = computeCrossDomainLinks(xd);
      xd.lastUpdatedAt = new Date().toISOString();
      state.crossDomain = xd;
      appendAscentAudit(state, 'cross_domain', `Added finding "${title}" (${domain}).`);
      await saveAscentState(state);
      res.json({ finding, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to add Cross-Domain finding.' });
    }
  });

  app.post('/api/ascent/cross-domain/compute', async (_req, res) => {
    try {
      const state = await loadAscentState();
      const xd = state.crossDomain || createDefaultCrossDomainState();
      xd.links = computeCrossDomainLinks(xd);
      xd.lastUpdatedAt = new Date().toISOString();
      state.crossDomain = xd;
      await saveAscentState(state);
      res.json({ state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to compute overlaps.' });
    }
  });

  app.post('/api/ascent/cross-domain/link-review', async (req, res) => {
    try {
      const state = await loadAscentState();
      const xd = state.crossDomain || createDefaultCrossDomainState();
      const linkId = String(req.body?.linkId || '');
      const idx = xd.links.findIndex((l) => l.id === linkId);
      if (idx < 0) {
        res.status(404).json({ error: 'Cross-Domain link not found.' });
        return;
      }
      const updated = setCrossDomainLinkClass(xd.links[idx], req.body || {});
      xd.links[idx] = updated;
      xd.lastUpdatedAt = new Date().toISOString();
      state.crossDomain = xd;
      appendAscentAudit(
        state,
        'cross_domain',
        `Reviewed link "${updated.aTitle}" ↔ "${updated.bTitle}": class=${updated.cls}, verdict=${updated.verdict}.`
      );
      await saveAscentState(state);
      res.json({ link: updated, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid link classification update.' });
    }
  });

  app.post('/api/ascent/cross-domain/baseline', async (req, res) => {
    try {
      const state = await loadAscentState();
      const xd = state.crossDomain || createDefaultCrossDomainState();
      const runs = Math.max(20, Math.min(500, Number(req.body?.runs) || 200));
      const seed = Number(req.body?.seed) || 1337;
      xd.baseline = runXdMonteCarloBaseline(xd, runs, seed);
      xd.lastUpdatedAt = new Date().toISOString();
      state.crossDomain = xd;
      appendAscentAudit(state, 'cross_domain', `Ran ${runs}-iteration Monte Carlo baseline: ${xd.baseline.verdict}`);
      await saveAscentState(state);
      res.json({ baseline: xd.baseline, state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Baseline computation failed.' });
    }
  });

  app.post('/api/ascent/cross-domain/import', async (req, res) => {
    try {
      const state = await loadAscentState();
      const xd = state.crossDomain || createDefaultCrossDomainState();
      const out = mergeCrossDomainArchive(xd, req.body?.archive);
      state.crossDomain = out.state;
      appendAscentAudit(
        state,
        'cross_domain',
        `Imported Cross-Domain archive (+${out.addedFindings} findings, +${out.mergedLinks} link records).`
      );
      await saveAscentState(state);
      res.json({ addedFindings: out.addedFindings, mergedLinks: out.mergedLinks, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to merge Cross-Domain archive.' });
    }
  });

  app.get('/api/ascent/cross-domain/self-test', (_req, res) => {
    res.json(runCrossDomainSelfTests());
  });

  // --- Assistant & Conversational Commands ---
  app.post('/api/ascent/assistant/message', async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || '');
      if (!prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }
      const activeCase = req.body?.activeCase || null;
      const state = await loadAscentState();
      const result = await processAssistantNaturalCommand(state, prompt, activeCase, {
        referenceAssetId: req.body?.referenceAssetId ? String(req.body.referenceAssetId) : undefined,
        referenceAuthorized: Boolean(req.body?.referenceAuthorized),
        preferredAdapterId: req.body?.preferredAdapterId ? String(req.body.preferredAdapterId) : undefined,
      });
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to process assistant command.' });
    }
  });

  app.get('/api/ascent/assistant/history', async (_req, res) => {
    try {
      const state = await loadAscentState();
      res.json({ messages: state.assistantMessages });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to fetch assistant history.' });
    }
  });

  app.post('/api/ascent/assistant/clear', async (_req, res) => {
    try {
      const state = await loadAscentState();
      state.assistantMessages = [];
      await saveAscentState(state);
      res.json({ ok: true, state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to clear assistant history.' });
    }
  });

  // --- Task Management & Recurring Schedules ---
  app.get('/api/ascent/tasks', async (_req, res) => {
    try {
      const state = await loadAscentState();
      res.json({
        tasks: state.tasks,
        logs: state.taskLogs,
        schedulerActive: state.schedulerActive,
        permissions: state.permissions,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load tasks.' });
    }
  });

  app.post('/api/ascent/tasks', async (req, res) => {
    try {
      const { name, description, module: taskModule, routineType, schedule, params } = req.body || {};
      if (!name || !schedule?.type) {
        res.status(400).json({ error: 'Task name and valid schedule type are required.' });
        return;
      }
      const state = await loadAscentState();
      const now = new Date().toISOString();
      const task: any = {
        id: ascentUid('task'),
        name: String(name).trim(),
        description: String(description || '').trim(),
        module: taskModule || 'assistant',
        routineType: routineType || undefined,
        params: params || {},
        schedule,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        runCount: 0,
        failureCount: 0,
        latestStatus: 'scheduled',
        nextRunAt: calculateNextRun(schedule, new Date()),
      };
      state.tasks.push(task);
      appendAscentAudit(state, 'task_manager', `Created scheduled task "${task.name}".`);
      await saveAscentState(state);
      res.json({ task, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to create task.' });
    }
  });

  app.patch('/api/ascent/tasks/:id', async (req, res) => {
    try {
      const id = req.params.id;
      const state = await loadAscentState();
      const task = state.tasks.find((t) => t.id === id);
      if (!task) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      const { status, schedule, name, description, params } = req.body || {};
      if (status && ['active', 'paused', 'completed'].includes(status)) {
        task.status = status;
      }
      if (name) task.name = String(name).trim();
      if (description != null) task.description = String(description).trim();
      if (schedule?.type) {
        task.schedule = schedule;
        task.nextRunAt = calculateNextRun(schedule, new Date());
      }
      if (params) task.params = { ...task.params, ...params };
      task.updatedAt = new Date().toISOString();

      appendAscentAudit(state, 'task_manager', `Updated task "${task.name}" (status: ${task.status}).`);
      await saveAscentState(state);
      res.json({ task, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update task.' });
    }
  });

  app.delete('/api/ascent/tasks/:id', async (req, res) => {
    try {
      const id = req.params.id;
      const state = await loadAscentState();
      const initialCount = state.tasks.length;
      state.tasks = state.tasks.filter((t) => t.id !== id);
      if (state.tasks.length === initialCount) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      appendAscentAudit(state, 'task_manager', `Deleted task ${id}.`);
      await saveAscentState(state);
      res.json({ ok: true, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to delete task.' });
    }
  });

  app.post('/api/ascent/tasks/:id/run', async (req, res) => {
    try {
      const id = req.params.id;
      const result = await runTaskImmediately(id);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to run task.' });
    }
  });

  // --- Routines Execution ---
  app.post('/api/ascent/routines/:type/run', async (req, res) => {
    try {
      const type = req.params.type;
      const state = await loadAscentState();
      const activeCase = req.body?.activeCase || null;
      let result;
      if (type === 'morning_briefing') {
        result = await executeMorningBriefingRoutine(state, activeCase, req.body?.saHubId);
      } else if (type === 'evening_review') {
        result = await executeEveningReviewRoutine(state, activeCase);
      } else if (type === 'weekly_report') {
        result = await executeWeeklyReportRoutine(state, activeCase);
      } else if (type === 'weather_monitor') {
        result = await executeWeatherMonitoringCommand(state, req.body?.region);
      } else if (type === 'market_analysis') {
        result = await executeMarketAnalysisCommand(state, req.body?.symbol);
      } else if (type === 'trading_review') {
        result = await executeTradingPerformanceReview(state);
      } else {
        res.status(400).json({ error: `Unsupported routine type: ${type}` });
        return;
      }
      await saveAscentState(state);
      res.json({ result, state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to run routine.' });
    }
  });

  // --- Notifications ---
  app.get('/api/ascent/notifications', async (_req, res) => {
    try {
      const state = await loadAscentState();
      res.json({ notifications: state.notifications, unreadCount: state.notifications.filter((n) => !n.read).length });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to fetch notifications.' });
    }
  });

  app.post('/api/ascent/notifications/acknowledge', async (req, res) => {
    try {
      const { id, all, dismiss } = req.body || {};
      const state = await loadAscentState();
      if (all) {
        for (const n of state.notifications) {
          n.read = true;
          if (dismiss) n.dismissed = true;
        }
      } else if (id) {
        const notif = state.notifications.find((n) => n.id === id);
        if (notif) {
          notif.read = true;
          if (dismiss) notif.dismissed = true;
        }
      }
      await saveAscentState(state);
      res.json({ ok: true, notifications: state.notifications });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to acknowledge notifications.' });
    }
  });

  app.post('/api/ascent/notifications/test', async (req, res) => {
    try {
      const state = await loadAscentState();
      const notif = dispatchAscentNotification(state, {
        title: req.body?.title || 'Test Intelligence Notification',
        body: req.body?.body || 'ASCENT notification channel operational across in-app bell and browser push.',
        category: req.body?.category || 'high',
        module: 'system',
      });
      await saveAscentState(state);
      res.json({ notif, state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to send test notification.' });
    }
  });

  // ===== SCAVENGER Photo Studio CORS-Safe Image Proxy =====
  app.get('/api/pictures/fetch-proxy', async (req, res) => {
    try {
      const targetUrl = String(req.query?.url || '').trim();
      if (!targetUrl) {
        res.status(400).json({ error: 'Query parameter url is required.' });
        return;
      }
      assertSafeExternalUrl(targetUrl);
      const imgRes = await fetch(targetUrl, {
        headers: { 'User-Agent': 'SCAVENGER-PhotoStudio/11.4 (research image loader)' },
        signal: AbortSignal.timeout(15000),
      });
      if (!imgRes.ok) {
        res.status(502).json({ error: `Remote image host returned HTTP ${imgRes.status}.` });
        return;
      }
      const ct = (imgRes.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) {
        res.status(415).json({ error: `Expected an image/* content type, got "${ct || 'unknown'}".` });
        return;
      }
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: 'Remote image exceeds the 10 MB proxy limit.' });
        return;
      }
      const mimeType = ct.split(';')[0].trim();
      res.json({
        dataUrl: `data:${mimeType};base64,${buf.toString('base64')}`,
        mimeType,
        bytes: buf.length,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to proxy remote image.' });
    }
  });

  // ===== ADRE v11 Studio & Forage Routes =====
  app.get('/api/adre/state', async (_req, res) => {
    try {
      const state = await loadAdreState();
      res.json({ state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load ADRE workspace state.' });
    }
  });

  app.post('/api/adre/prefs', async (req, res) => {
    try {
      const state = await updateAdrePrefs(req.body || {});
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update ADRE preferences.' });
    }
  });

  app.post('/api/adre/forage', async (req, res) => {
    try {
      const topic = String(req.body?.topic || '');
      const adapters = Array.isArray(req.body?.adapters) ? req.body.adapters : [];
      const out = await forageAdreSources(topic, adapters);
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'ADRE forage failed.' });
    }
  });

  app.post('/api/adre/chat', async (req, res) => {
    try {
      const out = await runAdreChat(req.body || {});
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'ADRE chat failed.' });
    }
  });

  app.post('/api/adre/convos', async (req, res) => {
    try {
      const action = String(req.body?.action || 'create');
      const state =
        action === 'select'
          ? await setActiveAdreConvo(String(req.body?.convoId || ''))
          : await createAdreConvo(req.body?.title);
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Conversation action failed.' });
    }
  });

  app.post('/api/adre/tutor', async (req, res) => {
    try {
      if (req.body?.action === 'clear') {
        const state = await clearAdreTutor();
        res.json({ state });
        return;
      }
      const out = await runAdreTutor(req.body || {});
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'ADRE tutor failed.' });
    }
  });

  app.post('/api/adre/glossary', async (req, res) => {
    try {
      const action = String(req.body?.action || 'add');
      if (action === 'toggle_verify') {
        const state = await toggleAdreGlossaryVerified(String(req.body?.id || ''));
        res.json({ state });
        return;
      }
      if (action === 'translate_assist') {
        const out = await translateAdreGlossaryAssist({
          orig: String(req.body?.orig || ''),
          targetLang: String(req.body?.targetLang || 'English'),
        });
        res.json(out);
        return;
      }
      const state = await addAdreGlossaryEntry(req.body || {});
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'ADRE glossary operation failed.' });
    }
  });

  app.post('/api/adre/learn-script', async (req, res) => {
    try {
      const out = await analyzeAdreScriptLanguage(req.body || {});
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Script language learning failed.' });
    }
  });

  app.post('/api/adre/learned-expressions', async (req, res) => {
    try {
      const action = String(req.body?.action || 'add');
      const state =
        action === 'remove'
          ? await removeAdreLearnedExpression(String(req.body?.id || ''))
          : await addAdreLearnedExpression(req.body || {});
      res.json({ state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Learned expression update failed.' });
    }
  });

  app.post('/api/adre/alerts/clear', async (_req, res) => {
    try {
      const state = await clearAdreAlerts();
      res.json({ state });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to clear ADRE alerts.' });
    }
  });

  // ===== Shared Conversational Image Generation & Media Asset Library =====
  app.get('/api/media/status', async (_req, res) => {
    try {
      const snapshot = await getImageServiceSnapshot();
      res.json(snapshot);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load image router status.' });
    }
  });

  app.post('/api/media/policy', async (req, res) => {
    try {
      const snapshot = await updateImagePolicy(req.body || {});
      res.json(snapshot);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update image policy.' });
    }
  });

  app.post('/api/media/adapter', async (req, res) => {
    try {
      const b = req.body || {};
      const snapshot =
        b.action === 'register'
          ? await registerImageAdapter(b)
          : await updateImageAdapter(b);
      res.json(snapshot);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update image adapter.' });
    }
  });

  app.post('/api/media/probe', async (req, res) => {
    try {
      const adapterId = String(req.body?.adapterId || '');
      if (!adapterId) {
        res.status(400).json({ error: 'adapterId is required.' });
        return;
      }
      const out = await probeImageAdapter(adapterId);
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Image adapter probe failed.' });
    }
  });

  app.get('/api/media/assets', async (req, res) => {
    try {
      const caseId = req.query?.caseId ? String(req.query.caseId) : undefined;
      const assets = await listMediaAssets({ caseId });
      res.json({ assets });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to list shared media assets.' });
    }
  });

  app.get('/api/media/assets/:id/content', async (req, res) => {
    try {
      const file = await readMediaAssetFile(String(req.params.id || ''));
      if (!file) {
        res.status(404).json({ error: 'Media asset file not found.' });
        return;
      }
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      if (file.mimeType.includes('svg')) {
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      }
      res.send(file.buffer);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to read media asset bytes.' });
    }
  });

  app.post('/api/media/reference', express.json({ limit: '14mb' }), async (req, res) => {
    try {
      const b = req.body || {};
      const asset = await saveUploadedReferenceAsset({
        name: String(b.name || 'Reference Image'),
        dataUrl: String(b.dataUrl || ''),
        caseId: b.caseId ? String(b.caseId) : undefined,
        caseTitle: b.caseTitle ? String(b.caseTitle) : undefined,
        sourceContext: b.sourceContext || 'photo_studio',
        authorized: Boolean(b.authorized),
      });
      res.json({ asset });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to store reference image.' });
    }
  });

  app.post('/api/media/generate', async (req, res) => {
    try {
      const b = req.body || {};
      const out = await generateOrEditImageShared({
        prompt: String(b.prompt || ''),
        kind: b.kind,
        aspectRatio: b.aspectRatio,
        sourceContext: b.sourceContext || 'ai_generator',
        caseId: b.caseId ? String(b.caseId) : undefined,
        caseTitle: b.caseTitle ? String(b.caseTitle) : undefined,
        convoId: b.convoId ? String(b.convoId) : undefined,
        parentAssetId: b.parentAssetId ? String(b.parentAssetId) : undefined,
        referenceAssetId: b.referenceAssetId ? String(b.referenceAssetId) : undefined,
        referenceAuthorized: Boolean(b.referenceAuthorized),
        preferredAdapterId: b.preferredAdapterId ? String(b.preferredAdapterId) : undefined,
        title: b.title ? String(b.title) : undefined,
      });
      if (!out.ok) {
        res.status(422).json(out);
        return;
      }
      res.json(out);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Shared image generation failed.' });
    }
  });

  app.patch('/api/media/assets/:id', async (req, res) => {
    try {
      const asset = await updateMediaAsset(String(req.params.id || ''), req.body || {});
      res.json({ asset });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update media asset.' });
    }
  });

  app.post('/api/caps/adaptive-coach', async (req, res) => {
    try {
      if (!ai) {
        res.status(503).json({
          ok: false,
          error:
            'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable live Gemini adaptive coaching; on-device per-subject gap tracking and difficulty adjustment remain active.',
        });
        return;
      }

      const b = req.body || {};
      const gradeLabel = String(b.gradeLabel || 'Grade 10').slice(0, 40);
      const subjectTitle = String(b.subjectTitle || 'Mathematics').slice(0, 120);
      const teachingLanguageId = String(b.teachingLanguageId || 'en').slice(0, 12);
      const teachingLanguageName = String(b.teachingLanguageName || 'English').slice(0, 60);
      const term = Number(b.term) || 1;
      const weekInTerm = Number(b.weekInTerm) || 1;
      const atpTopic = String(b.atpTopic || '').slice(0, 240);
      const capsStrand = String(b.capsStrand || '').slice(0, 120);
      const masteryPct = Number(b.masteryPct) || 0;
      const dbeLevelLabel = String(b.dbeLevelLabel || '').slice(0, 80);
      const recommendedTier = String(b.recommendedTier || 'standard');
      const gaps = Array.isArray(b.knowledgeGaps) ? b.knowledgeGaps.slice(0, 6) : [];
      const recentScores = Array.isArray(b.recentQuizScores) ? b.recentQuizScores.slice(0, 6) : [];
      const learnerQuestion = String(b.learnerQuestion || '').trim().slice(0, 1000);

      const responseSchema = {
        type: 'object',
        properties: {
          diagnosisSummary: { type: 'string' },
          adjustedDifficultyTier: { type: 'string', enum: ['scaffolded', 'standard', 'extension'] },
          targetedExplanation: { type: 'string' },
          tailoredActivity: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              prompt: { type: 'string' },
              hints: { type: 'array', items: { type: 'string' } },
              checkCriteria: { type: 'string' },
            },
            required: ['title', 'prompt', 'hints', 'checkCriteria'],
          },
          nextRecommendedFocus: {
            type: 'object',
            properties: {
              term: { type: 'integer' },
              week: { type: 'integer' },
              reason: { type: 'string' },
            },
            required: ['term', 'week', 'reason'],
          },
          classroomSyncTip: { type: 'string' },
        },
        required: [
          'diagnosisSummary',
          'adjustedDifficultyTier',
          'targetedExplanation',
          'tailoredActivity',
          'nextRecommendedFocus',
          'classroomSyncTip',
        ],
      };

      const languageGuidance =
        teachingLanguageId !== 'en'
          ? `5. Provide targetedExplanation and tailoredActivity.prompt in ${teachingLanguageName} paired with concise English glosses for official CAPS technical terms. Preserve original meaning and indigenous terminology, and note clearly inside classroomSyncTip if any translated phrasing should be checked by a fluent ${teachingLanguageName} teacher.`
          : '5. Keep explanations clear and aligned with South African English DBE CAPS terminology.';

      const prompt = `Provide adaptive South African DBE CAPS study coaching for this single subject ONLY.
Grade: ${gradeLabel}
Subject: ${subjectTitle}
Preferred Teaching Language: ${teachingLanguageName} (${teachingLanguageId})
Current ATP Position: Term ${term}, Week ${weekInTerm} — Topic: "${atpTopic}" (Strand: ${capsStrand})
Independent Subject Mastery: ${masteryPct}% (${dbeLevelLabel})
Current Adaptive Tier: ${recommendedTier}
Detected Knowledge Gaps: ${gaps.length ? JSON.stringify(gaps) : 'None yet (baseline)'}
Recent Weekly Quiz History: ${recentScores.length ? JSON.stringify(recentScores) : 'No quizzes attempted yet'}
Learner Question / Request: ${learnerQuestion || 'Recommend the best next step and a tailored practice activity matching my current level and gaps.'}

Requirements:
1. Keep difficulty, terminology, and methods strictly accurate for ${gradeLabel} ${subjectTitle} under DBE CAPS.
2. Address any listed knowledge gaps explicitly without lecturing or doing assessed schoolwork submissions for the learner.
3. Frame advice as a supplementary companion reinforcing what the learner's schoolteacher teaches in class.
4. Keep term between 1 and 4 and week between 1 and 10.
${languageGuidance}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a patient South African DBE CAPS supplementary learning coach fluent across South Africa’s 11 official languages. Adapt explanations and practice activities strictly to the selected grade, subject, preferred teaching language, and learner knowledge gaps. Never fabricate facts, never present uncertain translations as verified, and never replace formal classroom teaching.',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        } as any,
      });

      const rawText = String((interaction as any)?.output_text || '').trim();
      if (!rawText) {
        throw new Error('Empty coaching response returned by Gemini.');
      }
      const coaching = JSON.parse(rawText);
      res.json({ ok: true, coaching, model: 'gemini-helium' });
    } catch (err: any) {
      const msg = err?.message || 'Adaptive CAPS coaching request failed.';
      const status = /429|RESOURCE_EXHAUSTED|quota/i.test(msg) ? 429 : 500;
      res.status(status).json({
        ok: false,
        error: msg,
      });
    }
  });

  app.post('/api/caps/andre-chat', async (req, res) => {
    try {
      if (!ai) {
        res.status(503).json({
          ok: false,
          error: 'Andre is offline right now because GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const b = req.body || {};
      const message = String(b.message || '').trim().slice(0, 1500);
      if (!message) {
        res.status(400).json({ ok: false, error: 'Type a question or answer first.' });
        return;
      }

      const gradeLabel = String(b.gradeLabel || 'Grade 12').slice(0, 40);
      const subjectTitle = String(b.subjectTitle || 'Mathematics').slice(0, 120);
      const term = Math.max(1, Math.min(4, Number(b.term) || 1));
      const weekInTerm = Math.max(1, Math.min(10, Number(b.weekInTerm) || 1));
      const atpTopic = String(b.atpTopic || '').slice(0, 240);
      const capsStrand = String(b.capsStrand || '').slice(0, 120);
      const verificationStatus = b.verificationStatus === 'checked' ? 'Checked' : 'Not yet checked';
      const sourceRef = String(b.sourceRef || '').slice(0, 200);
      const teachingLanguageName = String(b.teachingLanguageName || 'English').slice(0, 60);
      const keyRules = Array.isArray(b.keyRules)
        ? b.keyRules.map((r: unknown) => String(r || '').slice(0, 240)).filter(Boolean).slice(0, 6)
        : [];
      const history = Array.isArray(b.history)
        ? b.history
            .slice(-12)
            .map((h: any) => ({
              role: h?.role === 'andre' ? 'Andre' : 'Learner',
              text: String(h?.text || '').trim().slice(0, 1000),
            }))
            .filter((h: { text: string }) => h.text.length > 0)
        : [];

      const historyText = history.length
        ? history.map((h: { role: string; text: string }) => `${h.role}: ${h.text}`).join('\n')
        : '(First message in this lesson)';

      const prompt = `Lesson context:
- Grade & Subject: ${gradeLabel} ${subjectTitle}
- Teaching language preference: ${teachingLanguageName}
- Term ${term}, Week ${weekInTerm}
- Topic: ${atpTopic}
- CAPS Strand: ${capsStrand}
- Lesson check status: ${verificationStatus}${sourceRef ? ` (${sourceRef})` : ''}
- Key concepts shown in lesson:
${keyRules.length ? keyRules.map((r: string, i: number) => `  ${i + 1}. ${r}`).join('\n') : '  (none listed)'}

Conversation so far:
${historyText}

Latest message from learner (may be a question OR an attempt/answer to an exercise):
${message}

Respond as Andre directly to the learner in plain, encouraging, step-by-step language.`;

      const systemInstruction =
        'You are Andre, a warm, sharp South African school study companion helping a learner inside a DBE CAPS lesson. The learner may either ask you a question OR send you their answer to an exercise. When they send an answer: check each step carefully, celebrate what they got right, point out the exact mistake if wrong, and guide them clearly toward the correct answer without condescending tone. When they ask a question: explain simply with clear formulas/steps and end with one quick follow-up prompt so they can reply and practice right in the thread. If the lesson status is "Not yet checked", do NOT claim your reply or the lesson is officially verified against a DBE marking memo—add a brief plain reminder when relevant. Keep answers concise and easy to read on a phone.';

      const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
      let reply = '';
      let usedModel = models[0];
      let lastErr: unknown = null;

      for (const model of models) {
        try {
          const result = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction,
              temperature: 0.3,
              maxOutputTokens: 700,
            },
          });
          const text = String(result?.text || '').trim();
          if (text) {
            reply = text;
            usedModel = model;
            break;
          }
        } catch (err) {
          lastErr = err;
        }
      }

      if (!reply) {
        throw lastErr instanceof Error ? lastErr : new Error('Empty reply from Andre.');
      }

      res.json({ ok: true, reply, model: usedModel });
    } catch (err: any) {
      const msg = err?.message || 'Could not reach Andre right now.';
      const status = /429|RESOURCE_EXHAUSTED|quota/i.test(msg) ? 429 : 500;
      res.status(status).json({ ok: false, error: msg });
    }
  });

  app.post('/api/caps/multilingual-supplement', async (req, res) => {
    try {
      if (!ai) {
        res.status(503).json({
          ok: false,
          error:
            'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to generate on-demand multilingual supplements with translation quality checks; curated 11-language glossaries, reading passages, and writing exercises remain available offline.',
        });
        return;
      }

      const b = req.body || {};
      const gradeLabel = String(b.gradeLabel || 'Grade 10').slice(0, 40);
      const subjectTitle = String(b.subjectTitle || 'Mathematics').slice(0, 120);
      const term = Math.max(1, Math.min(4, Number(b.term) || 1));
      const weekInTerm = Math.max(1, Math.min(10, Number(b.weekInTerm) || 1));
      const atpTopic = String(b.atpTopic || '').slice(0, 240);
      const capsStrand = String(b.capsStrand || '').slice(0, 120);
      const teachingLanguageId = String(b.teachingLanguageId || 'en').slice(0, 12);
      const teachingLanguageName = String(b.teachingLanguageName || 'English').slice(0, 60);
      const nativeName = String(b.nativeName || teachingLanguageName).slice(0, 80);
      const languageFamily = String(b.languageFamily || '').slice(0, 60);
      const orthographySystem = String(b.orthographySystem || '').slice(0, 120);
      const focusMode = String(b.focusMode || 'bilingual_explanation').slice(0, 40);
      const difficultyTier = String(b.difficultyTier || 'standard').slice(0, 20);
      const learnerQuestion = String(b.learnerQuestion || '').trim().slice(0, 800);
      const existingGlossary = Array.isArray(b.existingGlossaryTerms)
        ? b.existingGlossaryTerms.slice(0, 10)
        : [];

      if (!atpTopic) {
        res.status(400).json({ ok: false, error: 'atpTopic is required.' });
        return;
      }

      const responseSchema = {
        type: 'object',
        properties: {
          titleTarget: { type: 'string' },
          titleEnglish: { type: 'string' },
          explanationTarget: { type: 'string' },
          explanationEnglish: { type: 'string' },
          keyTerminology: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                englishTerm: { type: 'string' },
                targetTerm: { type: 'string' },
                meaningNote: { type: 'string' },
                preservedOriginalTerm: { type: 'string' },
                confidence: { type: 'string', enum: ['high', 'moderate', 'uncertain'] },
              },
              required: ['englishTerm', 'targetTerm', 'meaningNote', 'preservedOriginalTerm', 'confidence'],
            },
          },
          workedExample: {
            type: 'object',
            properties: {
              promptTarget: { type: 'string' },
              promptEnglish: { type: 'string' },
              stepsTarget: { type: 'array', items: { type: 'string' } },
              answer: { type: 'string' },
            },
            required: ['promptTarget', 'promptEnglish', 'stepsTarget', 'answer'],
          },
          exercise: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              instructionsTarget: { type: 'string' },
              instructionsEnglish: { type: 'string' },
              hints: { type: 'array', items: { type: 'string' } },
              markingCriteria: { type: 'string' },
            },
            required: ['title', 'instructionsTarget', 'instructionsEnglish', 'hints', 'markingCriteria'],
          },
          quickCheckQuiz: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                questionTarget: { type: 'string' },
                questionEnglish: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
              },
              required: ['questionTarget', 'questionEnglish', 'options', 'correctIndex', 'explanation'],
            },
          },
          translationQualityCheck: {
            type: 'object',
            properties: {
              overallConfidence: { type: 'string', enum: ['high', 'moderate', 'uncertain'] },
              terminologyPreserved: { type: 'boolean' },
              backTranslationCheck: { type: 'string' },
              orthographyAndGrammarNotes: { type: 'string' },
              uncertainPhrases: { type: 'array', items: { type: 'string' } },
              verificationNotice: { type: 'string' },
            },
            required: [
              'overallConfidence',
              'terminologyPreserved',
              'backTranslationCheck',
              'orthographyAndGrammarNotes',
              'uncertainPhrases',
              'verificationNotice',
            ],
          },
        },
        required: [
          'titleTarget',
          'titleEnglish',
          'explanationTarget',
          'explanationEnglish',
          'keyTerminology',
          'workedExample',
          'exercise',
          'quickCheckQuiz',
          'translationQualityCheck',
        ],
      };

      const prompt = `Create a supplementary bilingual South African DBE CAPS learning pack in ${teachingLanguageName} (${nativeName}, code: ${teachingLanguageId}) paired with English.
Grade: ${gradeLabel}
Subject: ${subjectTitle}
ATP Position: Term ${term}, Week ${weekInTerm} — Topic: "${atpTopic}" (Strand: ${capsStrand})
Focus Mode: ${focusMode}
Adaptive Difficulty Tier: ${difficultyTier}
Language Family: ${languageFamily}
Orthography Standard: ${orthographySystem}
Existing Curated Terms to Respect: ${existingGlossary.length ? JSON.stringify(existingGlossary) : 'None supplied'}
Optional Learner Question: ${learnerQuestion || 'Provide a clear supplementary explanation, worked example, exercise, and 2 quick check questions.'}

Strict Quality & Honesty Rules:
1. Keep the CAPS grade level, subject learning outcome, equations, units, and scientific/mathematical symbols 100% IDENTICAL across both languages.
2. Preserve official indigenous terminology and authentic orthography/diacritics (e.g., š in Sepedi; ḓ, ṱ, ḽ, ṋ, ṅ in Tshivenda; ê, ô in Setswana; conjunctive spacing in Nguni; disjunctive spacing in Sotho-Tswana/Tshivenda/Xitsonga; STOMPI in Afrikaans).
3. If an exact specialist ${teachingLanguageName} equivalent for a STEM/commerce term is uncertain or varies regionally, keep the English term in parentheses inside targetTerm, set confidence to "uncertain" or "moderate", and list it explicitly in translationQualityCheck.uncertainPhrases.
4. Provide a concise English backTranslationCheck summarizing what the ${teachingLanguageName} explanation literally communicates so a learner/teacher can audit meaning fidelity.
5. Never claim the translation is officially certified or DBE-verified. Set verificationNotice to remind the learner to verify uncertain phrasing with a fluent ${teachingLanguageName} teacher.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a careful South African DBE CAPS multilingual curriculum assistant supporting all 11 official languages (English, Afrikaans, isiZulu, isiXhosa, isiNdebele, Sepedi, Sesotho, Setswana, siSwati, Tshivenda, Xitsonga). Always preserve meaning and indigenous terminology, perform a rigorous back-translation quality check, and explicitly flag any uncertain phrases instead of guessing.',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        } as any,
      });

      const rawText = String((interaction as any)?.output_text || '').trim();
      if (!rawText) {
        throw new Error('Empty multilingual supplement returned by Gemini.');
      }
      const supplement = JSON.parse(rawText);
      res.json({ ok: true, supplement, model: 'gemini-helium' });
    } catch (err: any) {
      const msg = err?.message || 'Multilingual CAPS supplement generation failed.';
      const status = /429|RESOURCE_EXHAUSTED|quota/i.test(msg) ? 429 : 500;
      res.status(status).json({
        ok: false,
        error: msg,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use(async (req, res, next) => {
      if (req.method !== 'GET') return next();
      const indexHtml = await fs.readFile(path.resolve(distDir, 'index.html'), 'utf8');
      res.setHeader('Content-Type', 'text/html');
      res.send(indexHtml);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SCAV Ledger server running at http://localhost:${PORT}`);
    void ensureVaultDir()
      .then(() =>
        startSelfEvolutionScheduler().catch((err) => {
          console.warn('Self-evolution scheduler init warning:', err?.message || err);
        })
      )
      .then(() => {
        startAscentScheduler();
      })
      .catch((err) => {
        console.warn('Background init warning:', err?.message || err);
      });
  });
}

startServer();
