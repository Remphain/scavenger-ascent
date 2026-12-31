import type { AdreWorkspaceClientState } from '../types/adre.ts';
import type {
  AscentAssistantMessage,
  AscentEcosystemState,
  AscentIntelligenceTask,
  AscentNotificationRecord,
  AscentPermissions,
  AscentTaskExecutionLog,
  AscentTaskSchedule,
  BacktestConfig,
  BacktestReport,
  ConsolidatedMultiAgentBrief,
  EnvironmentalEvent,
  GlobalIntelItem,
  MarketFeedResult,
  MarketStructureAnalysis,
  RiskConfig,
  RiskEvent,
  SimPosition,
  SimulationMode,
  TradingDecisionRecord,
  TradingStrategyType,
  TradingTimeframe,
} from '../types/ascent.ts';
import type {
  AiProviderConfig,
  AiRouterPolicy,
  AiRouterSnapshot,
  ConsolidatedReport,
  CorpusAnalysis,
  CritiqueResult,
  GlobalInterestMap,
  IntelligenceExchangeMessage,
  InterviewClue,
  InvestigationCase,
  InvestigationPreparationPackage,
  InvestigationStatus,
  OrchestrationSession,
  OrchestrationSubQuestion,
  ProposedRecordItem,
  SourceDoc,
  SqueezeTrace,
  StructuredReport,
  TimelineEvent,
  ToneProfile,
} from '../types/investigation.ts';
import type {
  ChatImageAttachment,
  GeneratedImageKind,
  ImageAdapterKind,
  ImageProviderAdapterStatus,
  ImageRouterPolicy,
  ImageServiceSnapshot,
  ImageSourceContext,
  MediaAsset,
} from '../types/media.ts';
import {
  buildCrossDomainBriefing,
  computeCrossDomainLinks,
  createDefaultCrossDomainState,
  fetchXdNasaEonet,
  fetchXdOpenMeteo,
  fetchXdUsgsQuakes,
  getRuntimeMode,
  isSingleFileBuild,
  probeRuntimeMode,
  subscribeRuntimeMode,
  mergeCrossDomainArchive,
  runCrossDomainSelfTests,
  runXdMonteCarloBaseline,
  setCrossDomainLinkClass,
  shouldUseStandaloneRuntime,
  standaloneAdreConvoAction,
  standaloneAdreGlossaryAction,
  standaloneAdreLearnedExpressionAction,
  standaloneAnalyzeAdreScriptLanguage,
  standaloneClearAdreAlerts,
  standaloneAnalyzeCorpus,
  standaloneClosePosition,
  standaloneCreateTask,
  standaloneCritiqueReport,
  standaloneCrossDomainAction,
  standaloneDeleteTask,
  standaloneExecuteSimulatedTrade,
  standaloneExtractDocument,
  standaloneExtractInterviewClues,
  standaloneFetchAdreState,
  standaloneFetchAiRouterStatus,
  standaloneFetchAscentState,
  standaloneFetchDistributionManifest,
  standaloneFetchEvolutionState,
  standaloneFetchMarket,
  standaloneFetchPictureProxy,
  standaloneFetchWorkspaceState,
  standaloneForageAdreSources,
  standaloneGenerateMultiAgentBrief,
  standaloneGenerateReport,
  standaloneImportMarketCsv,
  standaloneIngestUrl,
  standaloneListCaseBackups,
  standaloneListVaultCases,
  standaloneManageLocation,
  standaloneMapGlobalInterests,
  standaloneOrchestratePreliminary,
  standalonePrepareInvestigation,
  standaloneRecoverCaseBackup,
  standaloneRefreshEnvironmental,
  standaloneRefreshGlobal,
  standaloneRefreshWeather,
  standaloneRemoveCaseFromVault,
  standaloneRunAdreChat,
  standaloneRunAdreTutor,
  standaloneRunAutomatedIngestion,
  standaloneRunBacktest,
  standaloneRunRoutine,
  standaloneRunSelfUpgradeLoop,
  standaloneRunTask,
  standaloneSearchPictures,
  standaloneSearchWeatherLocations,
  standaloneSeekUniversity,
  standaloneSendAssistantMessage,
  standaloneSetWorkspaceActiveCase,
  standaloneSyncCaseToVault,
  standaloneUpdateAdrePrefs,
  standaloneUpdateAscentPermissions,
  standaloneUpdateEvolutionConfig,
  standaloneFetchImageServiceStatus,
  standaloneListMediaAssets,
  standaloneUpdateTask,
  standaloneVerifiedSaveCase,
  withBackendOrStandalone,
} from './standaloneRuntime.ts';
import { computePubKey, uid } from './scav.ts';
import { OFFLINE_SERVER_MESSAGE } from './version.ts';

export type { AdreWorkspaceClientState };
export { getRuntimeMode, isSingleFileBuild, probeRuntimeMode, shouldUseStandaloneRuntime, subscribeRuntimeMode };

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    throw new Error(OFFLINE_SERVER_MESSAGE);
  }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error(OFFLINE_SERVER_MESSAGE);
  }
  let data: any;
  try {
    data = await res.json();
  } catch {
    if (!res.ok) {
      throw new Error(OFFLINE_SERVER_MESSAGE);
    }
    throw new Error(`Malformed or incomplete JSON response from ${url}`);
  }
  if (!res.ok) {
    throw new Error(data?.error || (res.status >= 500 || res.status === 404 ? OFFLINE_SERVER_MESSAGE : `Request failed (${res.status})`));
  }
  return data as T;
}

async function getJson<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error(OFFLINE_SERVER_MESSAGE);
  }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error(OFFLINE_SERVER_MESSAGE);
  }
  let data: any;
  try {
    data = await res.json();
  } catch {
    if (!res.ok) {
      throw new Error(OFFLINE_SERVER_MESSAGE);
    }
    throw new Error(`Malformed or incomplete JSON response from ${url}`);
  }
  if (!res.ok) {
    throw new Error(data?.error || (res.status >= 500 || res.status === 404 ? OFFLINE_SERVER_MESSAGE : `Request failed (${res.status})`));
  }
  return data as T;
}

export async function checkServerHealth(): Promise<{ ok: boolean; geminiConfigured: boolean; standalone?: boolean }> {
  return withBackendOrStandalone(
    () => getJson('/api/health'),
    () => ({ ok: true, geminiConfigured: false, standalone: true })
  );
}

export async function fetchWorkspaceStateApi(): Promise<{
  activeCaseId: string | null;
  updatedAt: string;
  cases: InvestigationCase[];
}> {
  return withBackendOrStandalone(
    () => getJson('/api/workspace/state'),
    () => standaloneFetchWorkspaceState()
  );
}

export async function setWorkspaceActiveCaseApi(activeCaseId: string | null): Promise<{
  ok: boolean;
  activeCaseId: string | null;
  updatedAt: string;
}> {
  return withBackendOrStandalone(
    () => postJson('/api/workspace/active', { activeCaseId }),
    () => standaloneSetWorkspaceActiveCase(activeCaseId)
  );
}

export async function listVaultCases(): Promise<InvestigationCase[]> {
  return withBackendOrStandalone(
    async () => {
      const data = await getJson<{ cases?: InvestigationCase[] }>('/api/vault/cases');
      return Array.isArray(data?.cases) ? data.cases : [];
    },
    () => standaloneListVaultCases()
  );
}

export async function syncCaseToVault(caseData: InvestigationCase): Promise<void> {
  return withBackendOrStandalone(
    async () => {
      await postJson('/api/vault/cases', { caseData });
    },
    () => standaloneSyncCaseToVault(caseData)
  );
}

export interface VerifiedSaveApiResponse {
  ok: true;
  verified: true;
  caseData: InvestigationCase;
  integrityHash: string;
  version: number;
  backupFile: string | null;
  savedAt: string;
  activeCaseId: string | null;
}

export async function verifiedSaveCaseApi(params: {
  caseData: InvestigationCase;
  targetStatus?: InvestigationStatus;
  action?: 'saved' | 'paused' | 'archived' | 'completed' | 'reopened' | 'created';
  summary?: string;
  createBackup?: boolean;
  clearActiveWorkspace?: boolean;
  setActiveCaseId?: string;
}): Promise<VerifiedSaveApiResponse> {
  return withBackendOrStandalone(
    () => postJson<VerifiedSaveApiResponse>('/api/vault/cases/verified', params),
    () => standaloneVerifiedSaveCase(params)
  );
}

export async function listCaseBackupsApi(caseId: string): Promise<
  Array<{
    filename: string;
    version: number;
    savedAt: string;
    sizeBytes: number;
    integrityHash?: string;
  }>
> {
  return withBackendOrStandalone(
    async () => {
      const data = await getJson<{ backups?: any[] }>(`/api/vault/cases/${encodeURIComponent(caseId)}/backups`);
      return Array.isArray(data?.backups) ? data.backups : [];
    },
    () => standaloneListCaseBackups(caseId)
  );
}

export async function recoverCaseBackupApi(
  caseId: string,
  filename?: string
): Promise<{ ok: boolean; caseData: InvestigationCase }> {
  return withBackendOrStandalone(
    () => postJson(`/api/vault/cases/${encodeURIComponent(caseId)}/recover`, { filename }),
    () => standaloneRecoverCaseBackup(caseId, filename)
  );
}

export async function removeCaseFromVault(
  caseId: string,
  confirmPermanent = false
): Promise<void> {
  return withBackendOrStandalone(
    async () => {
      const qs = confirmPermanent ? '?confirm=DELETE_PERMANENT' : '';
      const res = await fetch(`/api/vault/cases/${encodeURIComponent(caseId)}${qs}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to remove case from vault.');
    },
    () => standaloneRemoveCaseFromVault(caseId, confirmPermanent)
  );
}

export interface AutomatedIngestResponse {
  docs: SourceDoc[];
  retrievedCount: number;
  dedupedCount: number;
  adaptersRun: string[];
  errors: string[];
}

export async function runAutomatedIngestionApi(params: {
  query: string;
  scope?: string;
  caseId?: string;
  adapters: string[];
  existingDocKeys: string[];
}): Promise<AutomatedIngestResponse> {
  return withBackendOrStandalone(
    () => postJson<AutomatedIngestResponse>('/api/ingest/run', params),
    () => standaloneRunAutomatedIngestion(params)
  );
}

export async function ingestUrlApi(params: {
  url: string;
  title?: string;
  provider?: string;
  date?: string;
}): Promise<{ doc: SourceDoc }> {
  return withBackendOrStandalone(
    () => postJson<{ doc: SourceDoc }>('/api/ingest/url', params),
    () => standaloneIngestUrl(params)
  );
}

export async function archiveSnapshotApi(url: string): Promise<{
  ok: boolean;
  url: string;
  archivedSnapshotUrl: string;
  archivedAt: string;
  verifiedAvailable: boolean;
}> {
  const cleanUrl = String(url || '').trim();
  return withBackendOrStandalone(
    () => postJson('/api/ingest/snapshot', { url: cleanUrl }),
    async () => {
      try {
        const res = await fetch(
          `https://archive.org/wayback/available?url=${encodeURIComponent(cleanUrl)}`,
          { signal: AbortSignal.timeout(4500) }
        );
        const j: any = res.ok ? await res.json() : null;
        const closest = j?.archived_snapshots?.closest;
        if (closest?.available && typeof closest?.url === 'string') {
          return {
            ok: true,
            url: cleanUrl,
            archivedSnapshotUrl: closest.url.replace(/^http:\/\//i, 'https://'),
            archivedAt: new Date().toISOString(),
            verifiedAvailable: true,
          };
        }
      } catch {
        // Offline / blocked fallback
      }
      return {
        ok: true,
        url: cleanUrl,
        archivedSnapshotUrl: `https://web.archive.org/save/${cleanUrl}`,
        archivedAt: new Date().toISOString(),
        verifiedAvailable: false,
      };
    }
  );
}

export interface ExtractResponse {
  entities: Array<{
    name: string;
    type: 'person' | 'organisation' | 'government' | 'company' | 'place' | 'other';
    aliases: string[];
  }>;
  edges: Array<{
    from: string;
    to: string;
    relation: string;
    quote: string;
    date: string | null;
    confidence: number;
    evidenceLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  }>;
  rejectedReasons: string[];
  toneProfile: ToneProfile;
}

export async function extractDocumentApi(doc: SourceDoc): Promise<ExtractResponse> {
  return withBackendOrStandalone(
    () => postJson<ExtractResponse>('/api/analyze/extract', { doc }),
    () => standaloneExtractDocument(doc)
  );
}

export async function analyzeCorpusApi(
  investigation: InvestigationCase
): Promise<{ analysis: CorpusAnalysis }> {
  return withBackendOrStandalone(
    () => postJson<{ analysis: CorpusAnalysis }>('/api/analyze/corpus', { investigation }),
    () => standaloneAnalyzeCorpus(investigation)
  );
}

export async function runStatisticalNlpApi(
  investigation: InvestigationCase
): Promise<{ analysis: CorpusAnalysis }> {
  return withBackendOrStandalone(
    () => postJson<{ analysis: CorpusAnalysis }>('/api/analyze/nlp', { investigation }),
    () => standaloneAnalyzeCorpus(investigation)
  );
}

export async function mapGlobalInterestsApi(
  investigation: InvestigationCase
): Promise<{ globalInterests: GlobalInterestMap }> {
  return withBackendOrStandalone(
    () => postJson<{ globalInterests: GlobalInterestMap }>('/api/analyze/globe', { investigation }),
    () => standaloneMapGlobalInterests(investigation)
  );
}

export async function generateReportApi(
  investigation: InvestigationCase
): Promise<{ report: StructuredReport }> {
  return withBackendOrStandalone(
    () => postJson<{ report: StructuredReport }>('/api/report/generate', { investigation }),
    () => standaloneGenerateReport(investigation)
  );
}

export async function critiqueReportApi(
  investigation: InvestigationCase
): Promise<{ critique: CritiqueResult }> {
  return withBackendOrStandalone(
    () => postJson<{ critique: CritiqueResult }>('/api/report/critique', { investigation }),
    () => standaloneCritiqueReport(investigation)
  );
}

export interface PrepareInvestigationResponse {
  proposedRecords: ProposedRecordItem[];
  preparation: InvestigationPreparationPackage;
  docs: SourceDoc[];
  ingestionErrors: string[];
}

export async function prepareInvestigationApi(params: {
  question: string;
  scope?: string;
  investigation: InvestigationCase;
  runIngestion?: boolean;
  adapters?: string[];
}): Promise<PrepareInvestigationResponse> {
  return withBackendOrStandalone(
    () => postJson<PrepareInvestigationResponse>('/api/investigate/prepare', params),
    () => standalonePrepareInvestigation(params)
  );
}

export interface ExtractInterviewCluesResponse {
  clues: InterviewClue[];
  aiProviderUsed?: string;
  limitationNote?: string;
}

export async function extractInterviewCluesApi(params: {
  text: string;
  sourceTitle: string;
  sourceUrl?: string;
  speaker?: string;
  date?: string;
}): Promise<ExtractInterviewCluesResponse> {
  return withBackendOrStandalone(
    () => postJson<ExtractInterviewCluesResponse>('/api/investigate/interview-clues', params),
    () => standaloneExtractInterviewClues(params)
  );
}

export interface DistributionManifestResponse {
  appName: string;
  pwaSupported: boolean;
  config: {
    releaseVersion: string;
    releaseChannel: 'production-pwa' | 'standalone-apk' | 'hybrid';
    releaseNotes: string;
    permanentBaseUrl: string;
    redirectMode: 'web-app' | 'custom-url';
    redirectTargetUrl: string;
    defaultSourceTag: string;
    trackingEnabled: boolean;
    updatedAt: string;
    analytics: {
      totalScans: number;
      bySource: Record<string, number>;
      dailyCounts: Record<string, number>;
      lastScanAt: string | null;
    };
  };
  apkIntegrity: {
    available: boolean;
    filename: string;
    sizeBytes: number;
    sha256: string;
  };
}

export async function fetchDistributionManifest(): Promise<DistributionManifestResponse> {
  return withBackendOrStandalone(
    () => getJson('/api/distribution/manifest'),
    () => standaloneFetchDistributionManifest()
  );
}

export async function saveDistributionConfig(
  patch: Partial<DistributionManifestResponse['config']>
): Promise<{ ok: boolean; config: DistributionManifestResponse['config']; apkIntegrity: DistributionManifestResponse['apkIntegrity'] }> {
  return withBackendOrStandalone(
    () => postJson('/api/distribution/config', patch),
    async () => {
      const m = await standaloneFetchDistributionManifest();
      return { ok: true, config: { ...m.config, ...patch }, apkIntegrity: m.apkIntegrity };
    }
  );
}

export async function recordDistributionScanApi(source: string): Promise<{
  ok: boolean;
  recorded: boolean;
  analytics: DistributionManifestResponse['config']['analytics'];
}> {
  return withBackendOrStandalone(
    () => postJson('/api/distribution/scan', { source }),
    async () => {
      const m = await standaloneFetchDistributionManifest();
      return { ok: true, recorded: false, analytics: m.config.analytics };
    }
  );
}

export async function resetDistributionAnalyticsApi(): Promise<{
  ok: boolean;
  config: DistributionManifestResponse['config'];
}> {
  return withBackendOrStandalone(
    () => postJson('/api/distribution/analytics/reset', {}),
    async () => {
      const m = await standaloneFetchDistributionManifest();
      return { ok: true, config: m.config };
    }
  );
}

// Question-to-Intelligence Orchestration client wrappers
export async function orchestratePreliminaryApi(
  question: string,
  scope = '',
  signal?: AbortSignal
): Promise<{ session: OrchestrationSession; caseTitleSuggestion: string }> {
  return withBackendOrStandalone(
    () => postJson('/api/orchestrate/preliminary', { question, scope }, signal),
    () => standaloneOrchestratePreliminary(question)
  );
}

export async function orchestratePanopticApi(
  investigation: InvestigationCase,
  subQuestions: OrchestrationSubQuestion[],
  signal?: AbortSignal
): Promise<{
  events: Array<Omit<TimelineEvent, 'id' | 'createdAt'>>;
  squeeze: Array<Omit<SqueezeTrace, 'id' | 'createdAt'>>;
  killConditions: string[];
  exchangeMessage: IntelligenceExchangeMessage;
  routingMeta?: {
    providerId: string;
    model: string;
    failoverUsed: boolean;
    tokens: number;
    estimatedCostUsd: number;
  };
}> {
  return withBackendOrStandalone(
    () => postJson('/api/orchestrate/panoptic', { investigation, subQuestions }, signal),
    async () => ({
      events: (investigation.docs || []).slice(0, 5).filter((d) => d.date).map((d) => ({
        date: d.date || new Date().toISOString().slice(0, 10),
        title: d.title,
        actors: d.provider,
        url: d.url,
        source: d.provider,
        notes: 'Indexed deterministically from source date in standalone mode.',
      })),
      squeeze: [],
      killConditions: [`Disprove if primary records contradict all ${subQuestions.length} sub-question(s).`],
      exchangeMessage: {
        id: `ex_${uid()}`,
        iteration: 1,
        at: new Date().toISOString(),
        fromSystem: 'panoptic',
        toSystem: 'scav',
        kind: 'chronology_squeeze',
        summary: `Standalone PANOPTIC indexed ${subQuestions.length} sub-question(s) strictly from sourced docs.`,
        payload: { findings: [] },
      },
    })
  );
}

export async function orchestrateChallengeApi(
  investigation: InvestigationCase,
  session: OrchestrationSession,
  signal?: AbortSignal
): Promise<{
  needsRefinement: boolean;
  refinementQueries: string[];
  disagreements: Array<{
    topic: string;
    positions: string[];
    raisedBy: string;
    status: string;
  }>;
  alternativeExplanations: string[];
  unansweredQuestions: string[];
  exchangeMessages: IntelligenceExchangeMessage[];
  routingMeta?: {
    providerId: string;
    model: string;
    failoverUsed: boolean;
    tokens: number;
    estimatedCostUsd: number;
  };
}> {
  return withBackendOrStandalone(
    () => postJson('/api/orchestrate/challenge', { investigation, session }, signal),
    async () => ({
      needsRefinement: (investigation.edges || []).every((e) => !e.primaryReviewed),
      refinementQueries: [`${investigation.question || session.originalQuestion} primary filing`],
      disagreements: [],
      alternativeExplanations: ['Shared institutional timelines or parallel public shocks may explain coincidental events without coordination.'],
      unansweredQuestions: ['Have all indirect 2-hop bridges been verified with direct primary documentation?'],
      exchangeMessages: [],
    })
  );
}

export async function orchestrateConsolidateApi(
  investigation: InvestigationCase,
  session: OrchestrationSession,
  signal?: AbortSignal
): Promise<{
  consolidatedReport: ConsolidatedReport;
  structuredReport: StructuredReport;
  routingMeta?: {
    providerId: string;
    model: string;
    failoverUsed: boolean;
    tokens: number;
    estimatedCostUsd: number;
  };
}> {
  return withBackendOrStandalone(
    () => postJson('/api/orchestrate/consolidate', { investigation, session }, signal),
    async () => {
      const { report } = await standaloneGenerateReport(investigation);
      const eventsCount = (investigation.events || []).length;
      return {
        consolidatedReport: {
          generatedAt: report.generatedAt,
          originalQuestion: investigation.question || session.originalQuestion,
          engineMode: 'statistical_nlp',
          executiveSummary: report.executiveSummary,
          directAnswer: report.verdictLabel,
          researchMethodology: 'Compiled strictly from documented sources via Standalone Engine.',
          mainFindings: report.confirmedFindings.map((f) => ({
            finding: f.finding,
            originatingSystem: 'scav',
            sourceReferences: f.sources.map((s) => ({ title: s, url: '', provider: 'Standalone' })),
            sourceReliability: 'Human verified',
            evidenceGrade: f.evidenceLevel,
          })),
          supportingEvidenceAndCitations: (investigation.docs || []).slice(0, 10).map((d) => ({
            sourceTitle: d.title,
            provider: d.provider,
            category: d.category,
            url: d.url,
            date: d.date,
            retrievalDepth: d.ret,
            reliabilityAssessment: 'Requires primary inspection',
          })),
          systemContributions: [
            { system: 'scav', label: 'SCAV Evidence Engine', status: 'participated', summary: `${(investigation.edges || []).length} extracted relationships`, disagreementsOrCaveats: [] },
            { system: 'panoptic', label: 'PANOPTIC Chronology', status: 'participated', summary: `${eventsCount} chronology events`, disagreementsOrCaveats: [] },
          ],
          contradictoryFindings: [],
          alternativeExplanations: [],
          confidenceAndEvidence: {
            overallConfidence: report.confirmedFindings.length ? 'moderate' : 'low',
            rationale: 'Standalone deterministic synthesis; human verification governs conclusions.',
            meanEvidenceGrade: 2,
            primarySourceShare: 0,
          },
          unansweredQuestions: report.missingDocumentaryEvidence,
          finalAssessment: report.verdictLabel,
          markdown: report.markdown,
        },
        structuredReport: report,
      };
    }
  );
}

// Shared Multi-Provider AI Router & Failover Dashboard API wrappers
export async function fetchAiRouterStatus(): Promise<AiRouterSnapshot> {
  return withBackendOrStandalone(
    async () => {
      const data = await getJson<{ snapshot: AiRouterSnapshot }>('/api/ai-router/status');
      return data.snapshot;
    },
    () => standaloneFetchAiRouterStatus()
  );
}

export async function updateAiRouterPolicyApi(
  patch: Partial<AiRouterPolicy>
): Promise<AiRouterSnapshot> {
  return withBackendOrStandalone(
    async () => {
      const data = await postJson<{ ok: boolean; snapshot: AiRouterSnapshot }>(
        '/api/ai-router/policy',
        patch
      );
      return data.snapshot;
    },
    async () => {
      const snap = await standaloneFetchAiRouterStatus();
      snap.policy = { ...snap.policy, ...patch };
      return snap;
    }
  );
}

export async function updateAiRouterProviderApi(
  patch: Partial<AiProviderConfig> & { id: string }
): Promise<AiRouterSnapshot> {
  return withBackendOrStandalone(
    async () => {
      const data = await postJson<{ ok: boolean; snapshot: AiRouterSnapshot }>(
        '/api/ai-router/provider',
        patch
      );
      return data.snapshot;
    },
    () => standaloneFetchAiRouterStatus()
  );
}

export async function resetAiRouterCooldownsApi(providerId?: string): Promise<AiRouterSnapshot> {
  return withBackendOrStandalone(
    async () => {
      const data = await postJson<{ ok: boolean; snapshot: AiRouterSnapshot }>(
        '/api/ai-router/reset',
        { providerId }
      );
      return data.snapshot;
    },
    () => standaloneFetchAiRouterStatus()
  );
}

export async function probeAiProviderApi(providerId: string): Promise<{
  providerId: string;
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  message: string;
  snapshot: AiRouterSnapshot;
}> {
  return withBackendOrStandalone(
    () => postJson('/api/ai-router/probe', { providerId }),
    async () => ({
      providerId,
      ok: false,
      statusCode: null,
      latencyMs: 0,
      message: 'Backend AI router unavailable in standalone HTML mode.',
      snapshot: await standaloneFetchAiRouterStatus(),
    })
  );
}

export async function analyzeWitClaimApi(
  investigation: InvestigationCase,
  claim: string,
  category: string,
  signal?: AbortSignal
): Promise<any> {
  return withBackendOrStandalone(
    () => postJson('/api/wit/analyze', { investigation, claim, category }, signal),
    async () => {
      const normClaim = claim.toLowerCase();
      const hits = (investigation.docs || []).filter((d) =>
        normClaim
          .split(/\s+/)
          .filter((w) => w.length > 4)
          .some((w) => d.text.toLowerCase().includes(w))
      );
      return {
        category,
        claim,
        verdict: hits.length >= 2 ? 'Corroborated lead (requires human sign-off)' : hits.length === 1 ? 'Single-source lead' : 'Unverified against loaded corpus',
        matchingDocs: hits.map((h) => ({ id: h.id, title: h.title, url: h.url })),
        counterQuestions: [
          'What primary record could falsify this claim?',
          'Are matching documents independent or syndicated copies of one origin?',
        ],
      };
    }
  );
}

export async function searchPicturesApi(
  query: string,
  category: string,
  signal?: AbortSignal
): Promise<{ pictures: any[] }> {
  return withBackendOrStandalone(
    () => postJson('/api/pictures/search', { query, category }, signal),
    () => standaloneSearchPictures(query, category)
  );
}

export async function analyzeAudioApi(
  investigation: InvestigationCase,
  transcript: string,
  sessionTitle: string,
  signal?: AbortSignal
): Promise<any> {
  return withBackendOrStandalone(
    () => postJson('/api/audio/transcribe', { investigation, transcript, sessionTitle }, signal),
    async () => {
      const fakeDoc: SourceDoc = {
        id: `audio_${uid()}`,
        title: sessionTitle || 'Transcript',
        url: '',
        text: transcript,
        ret: 'full',
        root: 'local-audio',
        provider: 'Transcript Input',
        category: 'manual',
        pubKey: computePubKey({ title: sessionTitle, url: '', date: '' }),
      };
      const ext = await standaloneExtractDocument(fakeDoc);
      return {
        sessionTitle,
        wordCount: transcript.split(/\s+/).filter(Boolean).length,
        entities: ext.entities,
        candidateEdges: ext.edges,
        summary: `Standalone transcript analysis extracted ${ext.entities.length} entities and ${ext.edges.length} grounded quotes.`,
      };
    }
  );
}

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

export interface ServerEvolutionState {
  version: number;
  autoEvolutionEnabled: boolean;
  intervalMinutes: number;
  lastEvolutionAt: string | null;
  schedulerActive: boolean;
  cyclesCompleted: number;
  prSystem: {
    philosophy: string;
    closedEpistemicCore: {
      status: string;
      invariants: string[];
      blockedMutations: string[];
    };
    openAdaptiveBoundary: {
      status: string;
      externalSensors: string[];
      symmetricalFeedbackLoops: string[];
    };
  };
  userProfile: UserAdaptiveProfile;
  universityLibrary: UniversityMaterial[];
  synthesizedPacks: any[];
  nervousBus: NervousBusEvent[];
  cycleHistory: SelfEvolutionCycleRecord[];
}

export async function fetchEvolutionStateApi(): Promise<ServerEvolutionState> {
  return withBackendOrStandalone(
    async () => {
      const data = await getJson<{ state: ServerEvolutionState }>('/api/evolution/state');
      return data.state;
    },
    () => standaloneFetchEvolutionState()
  );
}

export async function seekUniversityApi(params: {
  query: string;
  level?: AcademicLevel;
  targetLanguage?: string;
}): Promise<{ ingested: UniversityMaterial[]; errors: string[]; state: ServerEvolutionState }> {
  return withBackendOrStandalone(
    () => postJson('/api/evolution/seek-university', params),
    () => standaloneSeekUniversity(params)
  );
}

export async function translateMaterialApi(params: {
  text: string;
  targetLanguage: string;
  title?: string;
  materialId?: string;
}): Promise<{
  translatedText: string;
  detectedLanguage: string;
  notes: string[];
  method: string;
  state?: ServerEvolutionState;
}> {
  return withBackendOrStandalone(
    () => postJson('/api/evolution/translate', params),
    async () => ({
      translatedText: params.text,
      detectedLanguage: 'unknown',
      notes: ['LLM translation requires backend AI router; original source preserved unmutated.'],
      method: 'standalone_passthrough',
      state: await standaloneFetchEvolutionState(),
    })
  );
}

export async function runEvolutionCycleApi(
  trigger: 'manual' | 'catchup' = 'manual'
): Promise<{ cycle: SelfEvolutionCycleRecord; state: ServerEvolutionState }> {
  return withBackendOrStandalone(
    () => postJson('/api/evolution/run-cycle', { trigger }),
    async () => {
      const state = await standaloneFetchEvolutionState();
      const cycle: SelfEvolutionCycleRecord = {
        id: `cyc_${uid()}`,
        at: new Date().toISOString(),
        trigger,
        elapsedMinutesSinceLast: 0,
        summary: 'Standalone integrity & epistemic boundary check completed.',
        gapsDetected: [],
        universityItemsAdded: 0,
        packsSynthesized: 0,
        aiUsed: false,
      };
      return { cycle, state };
    }
  );
}

export async function recordUserSignalApi(signal: {
  kind: 'tab' | 'os' | 'topic' | 'language' | 'register' | 'academic_level';
  value: string;
}): Promise<{ state: ServerEvolutionState }> {
  return withBackendOrStandalone(
    () => postJson('/api/evolution/user-signal', signal),
    async () => ({ state: await standaloneFetchEvolutionState() })
  );
}

export async function pushBusEventApi(
  event: Omit<NervousBusEvent, 'id' | 'at'>
): Promise<{ state: ServerEvolutionState }> {
  return withBackendOrStandalone(
    () => postJson('/api/evolution/bus-event', event),
    async () => {
      const state = await standaloneFetchEvolutionState();
      state.nervousBus.unshift({ ...event, id: `bus_${uid()}`, at: new Date().toISOString() });
      state.nervousBus = state.nervousBus.slice(0, 60);
      return standaloneUpdateEvolutionConfig({ nervousBus: state.nervousBus });
    }
  );
}

export async function updateEvolutionConfigApi(patch: {
  autoEvolutionEnabled?: boolean;
  autoConfigureEnabled?: boolean;
  resetLearnedProfile?: boolean;
  preferredOS?: UserAdaptiveProfile['preferredOS'];
  readingRegister?: UserAdaptiveProfile['readingRegister'];
  preferredLanguage?: string;
  preferredAcademicLevel?: AcademicLevel;
}): Promise<{ state: ServerEvolutionState }> {
  return withBackendOrStandalone(
    () => postJson('/api/evolution/config', patch),
    () => standaloneUpdateEvolutionConfig(patch)
  );
}

export interface SelfUpgradeLoopResponse {
  executedAt: string;
  diagnosisSummary: string;
  reportMarkdown: string;
  synthesizedPacks: any[];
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
  state: ServerEvolutionState;
}

export async function runSelfUpgradeLoopApi(payload: {
  diagnosisMarkdown: string;
  checks: any[];
  customSpecs: any[];
  installedPackIds: string[];
  activeCaseTitle?: string;
  activeCaseQuestion?: string;
}): Promise<SelfUpgradeLoopResponse> {
  return withBackendOrStandalone(
    () => postJson('/api/evolution/self-upgrade-loop', payload),
    () => standaloneRunSelfUpgradeLoop(payload)
  );
}

// ===== ASCENT Unified Intelligence Ecosystem API Helpers =====
export async function fetchAscentStateApi(): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => getJson('/api/ascent/state'),
    () => standaloneFetchAscentState()
  );
}

export async function updateAscentPermissionsApi(
  patch: Partial<AscentPermissions> & { overviewPanelOrder?: string[] }
): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/permissions', patch),
    () => standaloneUpdateAscentPermissions(patch)
  );
}

export async function fetchAscentMarketApi(
  instrument: string,
  timeframe: TradingTimeframe
): Promise<{ feed: MarketFeedResult; structure: MarketStructureAnalysis; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/market/fetch', { instrument, timeframe }),
    () => standaloneFetchMarket(instrument, timeframe)
  );
}

export async function importAscentMarketCsvApi(params: {
  instrument: string;
  timeframe: TradingTimeframe;
  csv?: string;
  bars?: any[];
}): Promise<{ feed: MarketFeedResult; structure: MarketStructureAnalysis; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/market/import-csv', params),
    () => standaloneImportMarketCsv(params)
  );
}

export async function runAscentBacktestApi(
  config: BacktestConfig
): Promise<{ report: BacktestReport; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/strategy/backtest', config),
    () => standaloneRunBacktest(config)
  );
}

export async function setAscentSimulationModeApi(
  simulationMode: SimulationMode
): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/trading/mode', { simulationMode }),
    () =>
      standaloneCrossDomainAction((st) => {
        st.simulationMode = simulationMode;
        return { state: st };
      })
  );
}

export async function executeAscentSimulatedTradeApi(params: {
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
}): Promise<{
  decision: TradingDecisionRecord;
  riskEvent: RiskEvent;
  position: SimPosition | null;
  state: AscentEcosystemState;
}> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/trading/execute', params),
    () => standaloneExecuteSimulatedTrade(params)
  );
}

export async function closeAscentPositionApi(
  positionId: string,
  exitPrice: number
): Promise<{ position: SimPosition; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/trading/close', { positionId, exitPrice }),
    () => standaloneClosePosition(positionId, exitPrice)
  );
}

export async function updateAscentRiskConfigApi(
  patch: Partial<RiskConfig>
): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/risk/config', patch),
    () =>
      standaloneCrossDomainAction((st) => {
        st.riskConfig = { ...st.riskConfig, ...patch, forbidLossRecoverySizing: true };
        return { state: st };
      })
  );
}

export async function refreshAscentWeatherApi(
  locationId?: string
): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/weather/refresh', { locationId }),
    () => standaloneRefreshWeather(locationId)
  );
}

export async function manageAscentLocationApi(params: {
  action?: 'add' | 'remove';
  id?: string;
  label?: string;
  kind?: 'current_permission' | 'home' | 'workplace' | 'city';
  lat?: number;
  lon?: number;
  country?: string;
}): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/weather/locations', params),
    () => standaloneManageLocation(params)
  );
}

export async function searchAscentWeatherLocationsApi(query: string): Promise<{
  results: Array<{ label: string; lat: number; lon: number; country: string; admin1?: string }>;
}> {
  return withBackendOrStandalone(
    () => getJson(`/api/ascent/weather/search?q=${encodeURIComponent(query)}`),
    () => standaloneSearchWeatherLocations(query)
  );
}

export async function refreshAscentEnvironmentalApi(): Promise<{
  events: EnvironmentalEvent[];
  providerStatus: AscentEcosystemState['environmentalProvidersStatus'];
  state: AscentEcosystemState;
}> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/environmental/refresh', {}),
    () => standaloneRefreshEnvironmental()
  );
}

export async function refreshAscentGlobalApi(query = ''): Promise<{
  items: GlobalIntelItem[];
  adaptersStatus: AscentEcosystemState['globalAdaptersStatus'];
  state: AscentEcosystemState;
}> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/global/refresh', { query }),
    () => standaloneRefreshGlobal(query)
  );
}

export async function generateAscentMultiAgentBriefApi(
  topic: string,
  caseId?: string
): Promise<{ brief: ConsolidatedMultiAgentBrief; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/multi-agent/brief', { topic, caseId }),
    () => standaloneGenerateMultiAgentBrief(topic)
  );
}

export async function acknowledgeAscentAlertApi(
  alertId: string
): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/alerts/ack', { alertId }),
    () =>
      standaloneCrossDomainAction((st) => {
        const a = st.alerts.find((x) => x.id === alertId);
        if (a) a.acknowledged = true;
        return { state: st };
      })
  );
}

export async function decideAscentRecommendationApi(
  id: string,
  decision: 'approved' | 'rejected' | 'deferred' | 'needs_research',
  note?: string
): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/recommendations/decide', { id, decision, note }),
    () =>
      standaloneCrossDomainAction((st) => {
        const r = st.recommendations.find((x) => x.id === id);
        if (r) {
          r.status = decision;
          r.userNote = note;
          r.decidedAt = new Date().toISOString();
        }
        return { state: st };
      })
  );
}

export async function createAscentBackupSnapshotApi(): Promise<{
  ok: boolean;
  savedAt: string;
  state: AscentEcosystemState;
}> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/backup/snapshot', {}),
    async () => {
      const { state } = await standaloneFetchAscentState();
      return { ok: true, savedAt: new Date().toISOString(), state };
    }
  );
}

// Assistant API
export async function sendAscentAssistantMessageApi(
  prompt: string,
  activeCase?: InvestigationCase | null,
  options?: {
    referenceAssetId?: string;
    referenceAuthorized?: boolean;
    preferredAdapterId?: string;
  }
): Promise<{ message: AscentAssistantMessage; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () =>
      postJson('/api/ascent/assistant/message', {
        prompt,
        activeCase,
        referenceAssetId: options?.referenceAssetId,
        referenceAuthorized: options?.referenceAuthorized,
        preferredAdapterId: options?.preferredAdapterId,
      }),
    () => standaloneSendAssistantMessage(prompt, activeCase, options)
  );
}

export async function fetchAscentAssistantHistoryApi(): Promise<{ messages: AscentAssistantMessage[] }> {
  return withBackendOrStandalone(
    () => getJson('/api/ascent/assistant/history'),
    async () => ({ messages: (await standaloneFetchAscentState()).state.assistantMessages })
  );
}

export async function clearAscentAssistantHistoryApi(): Promise<{ ok: boolean; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/assistant/clear', {}),
    () =>
      standaloneCrossDomainAction((st) => {
        st.assistantMessages = [];
        return { ok: true, state: st };
      })
  );
}

// Tasks & Routines API
export async function fetchAscentTasksApi(): Promise<{
  tasks: AscentIntelligenceTask[];
  logs: AscentTaskExecutionLog[];
  schedulerActive: boolean;
  permissions: AscentPermissions;
}> {
  return withBackendOrStandalone(
    () => getJson('/api/ascent/tasks'),
    async () => {
      const { state } = await standaloneFetchAscentState();
      return {
        tasks: state.tasks,
        logs: state.taskLogs,
        schedulerActive: state.schedulerActive,
        permissions: state.permissions,
      };
    }
  );
}

export async function createAscentTaskApi(task: {
  name: string;
  description?: string;
  module?: string;
  routineType?: string;
  schedule: AscentTaskSchedule;
  params?: Record<string, any>;
}): Promise<{ task: AscentIntelligenceTask; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/tasks', task),
    () => standaloneCreateTask(task)
  );
}

export async function updateAscentTaskApi(
  id: string,
  patch: {
    status?: 'active' | 'paused' | 'completed';
    schedule?: AscentTaskSchedule;
    name?: string;
    description?: string;
    params?: Record<string, any>;
  }
): Promise<{ task: AscentIntelligenceTask; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    async () => {
      const res = await fetch(`/api/ascent/tasks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Failed to update task.');
      return res.json();
    },
    () => standaloneUpdateTask(id, patch)
  );
}

export async function deleteAscentTaskApi(id: string): Promise<{ ok: boolean; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    async () => {
      const res = await fetch(`/api/ascent/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete task.');
      return res.json();
    },
    () => standaloneDeleteTask(id)
  );
}

export async function runAscentTaskApi(
  id: string
): Promise<{ task: AscentIntelligenceTask; log: AscentTaskExecutionLog; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson(`/api/ascent/tasks/${encodeURIComponent(id)}/run`, {}),
    () => standaloneRunTask(id)
  );
}

export async function runAscentRoutineApi(
  type: string,
  body?: { activeCase?: InvestigationCase | null; region?: string; symbol?: string; saHubId?: string }
): Promise<{ result: any; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson(`/api/ascent/routines/${encodeURIComponent(type)}/run`, body || {}),
    () => standaloneRunRoutine(type, body)
  );
}

// Notifications API
export async function fetchAscentNotificationsApi(): Promise<{
  notifications: AscentNotificationRecord[];
  unreadCount: number;
}> {
  return withBackendOrStandalone(
    () => getJson('/api/ascent/notifications'),
    async () => {
      const { state } = await standaloneFetchAscentState();
      return {
        notifications: state.notifications,
        unreadCount: state.notifications.filter((n) => !n.read && !n.dismissed).length,
      };
    }
  );
}

export async function acknowledgeAscentNotificationApi(params: {
  id?: string;
  all?: boolean;
  dismiss?: boolean;
}): Promise<{ ok: boolean; notifications: AscentNotificationRecord[] }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/notifications/acknowledge', params),
    () =>
      standaloneCrossDomainAction((st) => {
        for (const n of st.notifications) {
          if (params.all || n.id === params.id) {
            if (params.dismiss) n.dismissed = true;
            else n.read = true;
          }
        }
        return { ok: true, notifications: st.notifications };
      })
  );
}

export async function testAscentNotificationApi(body?: {
  title?: string;
  body?: string;
  category?: 'critical' | 'high' | 'informational';
}): Promise<{ notif: AscentNotificationRecord; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/notifications/test', body || {}),
    () =>
      standaloneCrossDomainAction((st) => {
        const notif: AscentNotificationRecord = {
          id: `notif_${uid()}`,
          title: body?.title || 'ASCENT Standalone Test Alert',
          body: body?.body || 'In-app & browser notification verification.',
          category: body?.category || 'informational',
          module: 'system',
          deliveredAt: new Date().toISOString(),
          channel: 'in_app',
          read: false,
          dismissed: false,
        };
        st.notifications.unshift(notif);
        return { notif, state: st };
      })
  );
}

// Cross-Domain Intelligence Engine API
export async function updateCrossDomainConfigApi(params: {
  windowDays?: number;
  maxDistanceKm?: number;
}): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/cross-domain/config', params),
    () =>
      standaloneCrossDomainAction((st) => {
        const xd = st.crossDomain || createDefaultCrossDomainState();
        if (params.windowDays != null) xd.windowDays = Number(params.windowDays);
        if (params.maxDistanceKm != null) xd.maxDistanceKm = Number(params.maxDistanceKm);
        xd.links = computeCrossDomainLinks(xd);
        xd.lastUpdatedAt = new Date().toISOString();
        st.crossDomain = xd;
        return { state: st };
      })
  );
}

export async function fetchCrossDomainFeedApi(params: {
  provider: 'usgs' | 'open_meteo' | 'eonet';
  minMagnitude?: number;
}): Promise<{ added: number; totalFetched: number; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/cross-domain/fetch', params),
    () =>
      standaloneCrossDomainAction(async (st) => {
        const xd = st.crossDomain || createDefaultCrossDomainState();
        const fetched =
          params.provider === 'usgs'
            ? await fetchXdUsgsQuakes(params.minMagnitude || 4.5)
            : params.provider === 'open_meteo'
            ? await fetchXdOpenMeteo(st.locations || [])
            : await fetchXdNasaEonet();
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
        st.crossDomain = xd;
        return { added, totalFetched: fetched.length, state: st };
      })
  );
}

export async function addCrossDomainFindingApi(finding: {
  domain: string;
  title: string;
  summary?: string;
  date: string;
  lat?: number | string | null;
  lon?: number | string | null;
  locationLabel?: string;
  sourceName?: string;
  url?: string;
  quote?: string;
  metricValue?: string;
}): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/cross-domain/finding', finding),
    () =>
      standaloneCrossDomainAction((st) => {
        const xd = st.crossDomain || createDefaultCrossDomainState();
        xd.findings.unshift({
          id: `xdf_${uid()}`,
          domain: finding.domain as any,
          title: finding.title,
          summary: finding.summary || '',
          date: finding.date,
          lat: finding.lat !== '' && finding.lat != null && Number.isFinite(Number(finding.lat)) ? Number(finding.lat) : null,
          lon: finding.lon !== '' && finding.lon != null && Number.isFinite(Number(finding.lon)) ? Number(finding.lon) : null,
          locationLabel: finding.locationLabel,
          sourceName: finding.sourceName || 'Manual entry',
          url: finding.url || '',
          quote: finding.quote,
          metricValue: finding.metricValue,
          createdAt: new Date().toISOString(),
        });
        xd.links = computeCrossDomainLinks(xd);
        xd.lastUpdatedAt = new Date().toISOString();
        st.crossDomain = xd;
        return { state: st };
      })
  );
}

export async function recomputeCrossDomainLinksApi(): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/cross-domain/compute', {}),
    () =>
      standaloneCrossDomainAction((st) => {
        const xd = st.crossDomain || createDefaultCrossDomainState();
        xd.links = computeCrossDomainLinks(xd);
        xd.lastUpdatedAt = new Date().toISOString();
        st.crossDomain = xd;
        return { state: st };
      })
  );
}

export async function reviewCrossDomainLinkApi(params: {
  linkId: string;
  cls?: string;
  verdict?: string;
  reason?: string;
  supportingQuote?: string;
  supportingUrl?: string;
  counterEvidence?: string;
}): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/cross-domain/link-review', params),
    () =>
      standaloneCrossDomainAction((st) => {
        const xd = st.crossDomain || createDefaultCrossDomainState();
        const idx = xd.links.findIndex((l) => l.id === params.linkId);
        if (idx < 0) throw new Error('Cross-Domain link not found.');
        xd.links[idx] = setCrossDomainLinkClass(xd.links[idx], params as any);
        xd.lastUpdatedAt = new Date().toISOString();
        st.crossDomain = xd;
        return { state: st };
      })
  );
}

export async function runCrossDomainBaselineApi(
  runs = 200,
  seed = 1337
): Promise<{ state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/cross-domain/baseline', { runs, seed }),
    () =>
      standaloneCrossDomainAction((st) => {
        const xd = st.crossDomain || createDefaultCrossDomainState();
        xd.baseline = runXdMonteCarloBaseline(xd, runs, seed);
        xd.lastUpdatedAt = new Date().toISOString();
        st.crossDomain = xd;
        return { state: st };
      })
  );
}

export async function importCrossDomainArchiveApi(
  archive: unknown
): Promise<{ addedFindings: number; mergedLinks: number; state: AscentEcosystemState }> {
  return withBackendOrStandalone(
    () => postJson('/api/ascent/cross-domain/import', { archive }),
    () =>
      standaloneCrossDomainAction((st) => {
        const res = mergeCrossDomainArchive(st.crossDomain || createDefaultCrossDomainState(), archive);
        st.crossDomain = res.state;
        return { addedFindings: res.addedFindings, mergedLinks: res.mergedLinks, state: st };
      })
  );
}

export async function runCrossDomainSelfTestApi(): Promise<{
  passed: number;
  failed: number;
  details: string[];
}> {
  return withBackendOrStandalone(
    () => getJson('/api/ascent/cross-domain/self-test'),
    () => runCrossDomainSelfTests()
  );
}

export async function fetchPictureProxyApi(url: string): Promise<{
  dataUrl: string;
  mimeType: string;
  bytes: number;
}> {
  return withBackendOrStandalone(
    () => getJson(`/api/pictures/fetch-proxy?url=${encodeURIComponent(url)}`),
    () => standaloneFetchPictureProxy(url)
  );
}

export async function fetchAdreStateApi(): Promise<{ state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => getJson('/api/adre/state'),
    () => standaloneFetchAdreState()
  );
}

export async function updateAdrePrefsApi(
  patch: Partial<AdreWorkspaceClientState['prefs']>
): Promise<{ state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/prefs', patch),
    () => standaloneUpdateAdrePrefs(patch)
  );
}

export async function forageAdreSourcesApi(
  topic: string,
  adapters: string[]
): Promise<{ job: AdreWorkspaceClientState['jobs'][number]; state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/forage', { topic, adapters }),
    () => standaloneForageAdreSources(topic, adapters)
  );
}

export async function runAdreChatApi(params: {
  convoId?: string;
  message: string;
  personality?: AdreWorkspaceClientState['prefs']['personality'];
  studioMode?: AdreWorkspaceClientState['prefs']['studioMode'];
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
}): Promise<{ reply: any; state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/chat', params),
    () => standaloneRunAdreChat(params)
  );
}

export async function adreConvoActionApi(
  action: 'create' | 'select',
  payload?: { title?: string; convoId?: string }
): Promise<{ state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/convos', { action, ...payload }),
    () => standaloneAdreConvoAction(action, payload)
  );
}

export async function runAdreTutorApi(params: {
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
}): Promise<{ reply?: any; state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/tutor', params),
    () => standaloneRunAdreTutor(params)
  );
}

export async function analyzeAdreScriptLanguageApi(params: {
  docId: string;
  title: string;
  format: string;
  text: string;
}): Promise<{ docId: string; notes: NonNullable<import('../types/adre.ts').AdreNarrativeProfile['aiDeepNotes']> }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/learn-script', params),
    () => standaloneAnalyzeAdreScriptLanguage(params)
  );
}

export async function adreLearnedExpressionApi(params: {
  action: 'add' | 'remove';
  id?: string;
  expr?: string;
  note?: string;
  source?: string;
}): Promise<{ state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/learned-expressions', params),
    () => standaloneAdreLearnedExpressionAction(params)
  );
}

export async function adreGlossaryActionApi(params: {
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
}): Promise<{ draftTranslation?: string; providerLabel?: string; state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/glossary', params),
    () => standaloneAdreGlossaryAction(params)
  );
}

export async function clearAdreAlertsApi(): Promise<{ state: AdreWorkspaceClientState }> {
  return withBackendOrStandalone(
    () => postJson('/api/adre/alerts/clear', {}),
    () => standaloneClearAdreAlerts()
  );
}

export type ProxyAdapterId = 'sec_edgar' | 'courtlistener' | 'opencorporates';

export interface ProxyAdapterResultItem {
  id: string;
  title: string;
  url: string;
  date: string;
  provider: string;
  excerpt: string;
}

export async function fetchAllowlistedAdapterApi(
  adapter: ProxyAdapterId,
  query: string
): Promise<{
  ok: boolean;
  adapter: ProxyAdapterId;
  host: string;
  query: string;
  count: number;
  items: ProxyAdapterResultItem[];
}> {
  if (shouldUseStandaloneRuntime()) {
    throw new Error(
      `Adapter "${adapter}" is Server mode only because upstream hosts require the same-origin Express proxy. Run "npm start" to enable Full mode.`
    );
  }
  return getJson(`/api/proxy/${encodeURIComponent(adapter)}?q=${encodeURIComponent(query)}`);
}

export interface BuuCapabilityItem {
  id: string;
  name: string;
  description: string;
  riskLevel: 'low' | 'medium';
  addedAt: string;
  active?: boolean;
  sourceArtifactId?: string;
}

export interface BuuUpdaterStatusSnapshot {
  phase: 'idle' | 'absorbed' | 'digested' | 'sweetened' | 'consumed' | 'rolled_back' | 'rejected';
  coreVersion: string;
  coreHash: string;
  activeVersion: string;
  capabilities: BuuCapabilityItem[];
  lastAbsorb: Record<string, unknown> | null;
  lastDigest: Record<string, unknown> | null;
  pendingSweet: {
    artifactId: string;
    toVersion: string;
    digestHash: string;
    signaturePreview: string;
    signedAt: string;
    gainedCapabilities: BuuCapabilityItem[];
  } | null;
  checkpoints: Array<{
    id: string;
    createdAt: string;
    version: string;
    capabilityCount: number;
  }>;
  ledger: Array<{
    at: string;
    phase: string;
    status: 'ok' | 'blocked' | 'rolled_back';
    message: string;
  }>;
  separateProcessWorker: string;
  signingKeyPresent: boolean;
}

function assertServerForUpdater(): void {
  if (shouldUseStandaloneRuntime()) {
    throw new Error(
      'Buu Updater atomic child-process swaps require Full Mode (run "npm start"). Standalone HTML cannot spawn privileged worker processes.'
    );
  }
}

export async function fetchBuuUpdaterStatusApi(): Promise<BuuUpdaterStatusSnapshot> {
  assertServerForUpdater();
  const data = await getJson<{ ok: boolean; status: BuuUpdaterStatusSnapshot }>('/api/updater/status');
  return data.status;
}

export async function buuAbsorbApi(note?: string): Promise<BuuUpdaterStatusSnapshot> {
  assertServerForUpdater();
  const data = await postJson<{ ok: boolean; status: BuuUpdaterStatusSnapshot }>('/api/updater/absorb', { note });
  return data.status;
}

export async function buuDigestApi(params?: {
  capabilityId?: string;
  capabilityName?: string;
  capabilityDescription?: string;
}): Promise<BuuUpdaterStatusSnapshot> {
  assertServerForUpdater();
  const data = await postJson<{ ok: boolean; status: BuuUpdaterStatusSnapshot }>('/api/updater/digest', params || {});
  return data.status;
}

export async function buuSweetApi(): Promise<BuuUpdaterStatusSnapshot> {
  assertServerForUpdater();
  const data = await postJson<{ ok: boolean; status: BuuUpdaterStatusSnapshot }>('/api/updater/sweet', {});
  return data.status;
}

export async function buuConsumeApi(): Promise<{
  ok: boolean;
  workerResult: Record<string, any>;
  status: BuuUpdaterStatusSnapshot;
}> {
  assertServerForUpdater();
  return postJson('/api/updater/consume', {});
}

export async function buuRollbackApi(checkpointId?: string): Promise<BuuUpdaterStatusSnapshot> {
  assertServerForUpdater();
  const data = await postJson<{ ok: boolean; status: BuuUpdaterStatusSnapshot }>('/api/updater/rollback', { checkpointId });
  return data.status;
}

export async function buuTamperTestApi(): Promise<{
  rejected: boolean;
  exitCode: number;
  workerResult: Record<string, any>;
  status: BuuUpdaterStatusSnapshot;
}> {
  assertServerForUpdater();
  return postJson('/api/updater/tamper-test', {});
}

// =========================================================================
// SHARED CONVERSATIONAL IMAGE GENERATION & MEDIA ASSET LIBRARY API
// =========================================================================

export async function fetchImageServiceStatusApi(): Promise<ImageServiceSnapshot> {
  return withBackendOrStandalone(
    () => getJson('/api/media/status'),
    () => standaloneFetchImageServiceStatus()
  );
}

export async function updateImagePolicyApi(patch: Partial<ImageRouterPolicy>): Promise<ImageServiceSnapshot> {
  return postJson('/api/media/policy', patch);
}

export async function updateImageAdapterApi(patch: {
  id: string;
  enabled?: boolean;
  model?: string;
  priority?: number;
}): Promise<ImageServiceSnapshot> {
  return postJson('/api/media/adapter', patch);
}

export async function registerImageAdapterApi(input: {
  label: string;
  kind: ImageAdapterKind;
  model: string;
  tier: 'free' | 'paid';
  envVarName: string;
  endpointUrl?: string;
  supportsEdit?: boolean;
  supportsReferenceImage?: boolean;
}): Promise<ImageServiceSnapshot> {
  return postJson('/api/media/adapter', { action: 'register', ...input });
}

export async function probeImageAdapterApi(adapterId: string): Promise<{
  ok: boolean;
  message: string;
  snapshot: ImageServiceSnapshot;
}> {
  return postJson('/api/media/probe', { adapterId });
}

export async function fetchMediaAssetsApi(caseId?: string): Promise<{ assets: MediaAsset[] }> {
  const qs = caseId ? `?caseId=${encodeURIComponent(caseId)}` : '';
  return withBackendOrStandalone(
    () => getJson(`/api/media/assets${qs}`),
    () => standaloneListMediaAssets()
  );
}

export async function uploadMediaReferenceApi(payload: {
  name: string;
  dataUrl: string;
  caseId?: string;
  caseTitle?: string;
  sourceContext: ImageSourceContext;
  authorized: boolean;
}): Promise<{ asset: MediaAsset }> {
  return postJson('/api/media/reference', payload);
}

export async function generateMediaAssetApi(payload: {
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
  let res: Response;
  try {
    res = await fetch('/api/media/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(OFFLINE_SERVER_MESSAGE);
  }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error(OFFLINE_SERVER_MESSAGE);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 422 && data && typeof data.ok === 'boolean') {
    return data;
  }
  if (!res.ok) {
    throw new Error(data?.error || (res.status >= 500 || res.status === 404 ? OFFLINE_SERVER_MESSAGE : `Image generation failed (${res.status})`));
  }
  return data;
}

export async function updateMediaAssetApi(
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
): Promise<{ asset: MediaAsset }> {
  const res = await fetch(`/api/media/assets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to update media asset (${res.status})`);
  }
  return data;
}

export interface CapsAdaptiveCoachRequest {
  gradeLabel: string;
  subjectTitle: string;
  teachingLanguageId?: string;
  teachingLanguageName?: string;
  term: number;
  weekInTerm: number;
  atpTopic: string;
  capsStrand: string;
  masteryPct: number;
  dbeLevelLabel: string;
  recommendedTier: 'scaffolded' | 'standard' | 'extension';
  knowledgeGaps: Array<{ skillTag: string; occurrences: number; latestScorePct: number }>;
  recentQuizScores: Array<{ weekKey: string; scorePct: number; topic: string }>;
  learnerQuestion?: string;
}

export interface CapsAdaptiveCoachResult {
  diagnosisSummary: string;
  adjustedDifficultyTier: 'scaffolded' | 'standard' | 'extension';
  targetedExplanation: string;
  tailoredActivity: {
    title: string;
    prompt: string;
    hints: string[];
    checkCriteria: string;
  };
  nextRecommendedFocus: {
    term: number;
    week: number;
    reason: string;
  };
  classroomSyncTip: string;
}

export async function requestCapsAdaptiveCoachApi(
  payload: CapsAdaptiveCoachRequest
): Promise<{ ok: true; coaching: CapsAdaptiveCoachResult; model: string }> {
  if (shouldUseStandaloneRuntime()) {
    throw new Error(
      'Live Gemini AI adaptive coaching requires the Node server with GEMINI_API_KEY configured. On-device per-subject gap detection and tier adjustments remain active offline.'
    );
  }
  return postJson('/api/caps/adaptive-coach', payload);
}

export interface CapsAndreChatRequest {
  gradeLabel: string;
  subjectTitle: string;
  term: number;
  weekInTerm: number;
  atpTopic: string;
  capsStrand: string;
  verificationStatus: 'checked' | 'not_yet_checked';
  sourceRef?: string;
  teachingLanguageName: string;
  keyRules: string[];
  history: Array<{ role: 'learner' | 'andre'; text: string }>;
  message: string;
}

export async function requestCapsAndreChatApi(
  payload: CapsAndreChatRequest
): Promise<{ ok: true; reply: string; model: string }> {
  if (shouldUseStandaloneRuntime()) {
    throw new Error(
      'Andre live chat needs the hosted web app connection. Lesson notes and offline practice remain available here.'
    );
  }
  return postJson('/api/caps/andre-chat', payload);
}

export interface CapsMultilingualSupplementRequest {
  gradeLabel: string;
  subjectTitle: string;
  term: number;
  weekInTerm: number;
  atpTopic: string;
  capsStrand: string;
  teachingLanguageId: string;
  teachingLanguageName: string;
  nativeName: string;
  languageFamily: string;
  orthographySystem: string;
  focusMode: 'bilingual_explanation' | 'reading_comprehension' | 'writing_exercise' | 'vocabulary_drill';
  difficultyTier: 'scaffolded' | 'standard' | 'extension';
  existingGlossaryTerms: Array<{ englishTerm: string; targetTerm: string }>;
  learnerQuestion?: string;
}

export interface CapsMultilingualSupplementResult {
  titleTarget: string;
  titleEnglish: string;
  explanationTarget: string;
  explanationEnglish: string;
  keyTerminology: Array<{
    englishTerm: string;
    targetTerm: string;
    meaningNote: string;
    preservedOriginalTerm: string;
    confidence: 'high' | 'moderate' | 'uncertain';
  }>;
  workedExample: {
    promptTarget: string;
    promptEnglish: string;
    stepsTarget: string[];
    answer: string;
  };
  exercise: {
    title: string;
    instructionsTarget: string;
    instructionsEnglish: string;
    hints: string[];
    markingCriteria: string;
  };
  quickCheckQuiz: Array<{
    questionTarget: string;
    questionEnglish: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  translationQualityCheck: {
    overallConfidence: 'high' | 'moderate' | 'uncertain';
    terminologyPreserved: boolean;
    backTranslationCheck: string;
    orthographyAndGrammarNotes: string;
    uncertainPhrases: string[];
    verificationNotice: string;
  };
}

export async function requestCapsMultilingualSupplementApi(
  payload: CapsMultilingualSupplementRequest
): Promise<{ ok: true; supplement: CapsMultilingualSupplementResult; model: string }> {
  if (shouldUseStandaloneRuntime()) {
    throw new Error(
      'On-demand AI multilingual supplements require the Node server with GEMINI_API_KEY configured. All 11 official languages remain usable offline with curated glossaries, reading comprehension, writing exercises, and automatic resource classification.'
    );
  }
  return postJson('/api/caps/multilingual-supplement', payload);
}

export { buildCrossDomainBriefing };
