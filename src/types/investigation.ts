export type RelationshipType =
  | 'employed_by'
  | 'director_of'
  | 'donated_to'
  | 'funded'
  | 'met_with'
  | 'board_member'
  | 'contracted'
  | 'lobbied'
  | 'advised'
  | 'owned'
  | 'member_of'
  | 'spoke_at';

export type RetrievalDepth = 'headline' | 'snippet' | 'abstract' | 'full';

export type ClaimStatus = 'proposed' | 'contested' | 'approved' | 'rejected';

export type CounterEvidenceKind =
  | 'direct_denial'
  | 'incompatible_fact'
  | 'scope_difference'
  | 'other';

export type CounterEvidenceStatus =
  | 'unreviewed'
  | 'contradicts'
  | 'supports_original'
  | 'inconclusive';

export type SourceCategory =
  | 'impartial_wire'
  | 'public_broadcaster'
  | 'academic'
  | 'primary_record'
  | 'institutional'
  | 'media_reporting'
  | 'manual';

export type ToneClassification =
  | 'neutral_factual'
  | 'analytical'
  | 'advocacy'
  | 'adversarial'
  | 'sensationalist';

export type AnalysisEngineMode = 'hybrid_gemini_nlp' | 'statistical_nlp';

export interface NlpMetrics {
  wordCount: number;
  sentenceCount: number;
  subjectivityScore: number; // 0.0 (objective/procedural) to 1.0 (highly subjective)
  attributionRatio: number; // 0.0 to 1.0 sentences citing a source/speaker/record
  hedgingDensity: number; // 0.0 to 1.0 hedging/modal expressions per sentence
  certaintyDensity: number; // 0.0 to 1.0 absolute/assertive markers per sentence
  loadedRhetoricCount: number;
  topKeywords: string[];
  engineMode?: AnalysisEngineMode;
}

export interface ToneProfile {
  tone: ToneClassification;
  emotionalValence: number; // -1.0 to 1.0
  certaintyLevel: 'measured' | 'assertive' | 'speculative';
  loadedTerms: string[];
  statedPremise: string;
  notableOmissions: string[];
  framingSummary: string;
  analyzedAt: string;
  nlpMetrics?: NlpMetrics;
}

export interface SourceDoc {
  id: string;
  title: string;
  url: string;
  doi?: string;
  date?: string;
  text: string;
  ret: RetrievalDepth;
  root: string;
  provider: string;
  category: SourceCategory;
  pubKey?: string;
  sha256?: string;
  ingestedAt?: string;
  extracted?: boolean;
  toneProfile?: ToneProfile;
  clusterId?: string;
  originStatus?: 'primary_record' | 'syndicated_wire' | 'original_candidate' | 'repeated_claim';
  repeatedFrom?: string;
  pageCount?: number;
  archivedSnapshotUrl?: string;
  archivedAt?: string;
  fullTextStoredId?: string;
  fullTextCharCount?: number;
}

export interface Entity {
  id: string;
  name: string;
  type: 'person' | 'organisation' | 'government' | 'company' | 'place' | 'other';
  aliases: string[];
  docs: string[];
}

export interface SupportingSource {
  id?: string;
  doc?: string;
  title: string;
  url: string;
  publisher: string;
  doi?: string;
  pubKey: string;
  ret: RetrievalDepth;
  quote: string;
  text: string;
  date?: string;
  pageNumber?: number;
}

export interface CounterEvidence {
  id: string;
  title: string;
  url: string;
  publisher: string;
  doi?: string;
  date?: string;
  ret?: RetrievalDepth;
  quote: string;
  text: string;
  pubKey?: string;
  kind: CounterEvidenceKind;
  note?: string;
  status: CounterEvidenceStatus;
  reviewNote: string;
}

export interface VerificationLog {
  at: string;
  action: string;
  grade: number;
  reviewer?: string;
}

export interface Edge {
  id: string;
  from: string;
  to: string;
  rel: RelationshipType;
  st: ClaimStatus;
  conf: number;
  evidenceLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  src: SupportingSource[];
  contra: CounterEvidence[];
  primaryReviewed: boolean;
  ver: VerificationLog[];
  competingStory?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  actors: string;
  url: string;
  source: string;
  notes: string;
  createdAt: string;
}

export type LegislativeOutcome =
  | 'unknown'
  | 'introduced'
  | 'amended'
  | 'passed'
  | 'enacted'
  | 'implemented'
  | 'removed';

export interface SqueezeTrace {
  id: string;
  actor: string;
  interest: string;
  lobbyDate: string;
  lobby: string;
  publicJustification: string;
  bill: string;
  version: string;
  location: string;
  wording: string;
  entryDate: string;
  stages: string;
  outcome: LegislativeOutcome;
  beneficiary: string;
  linkEvidence: string;
  counter: string;
  createdAt: string;
}

export type SqueezeThroughClassification =
  | 'Documented funding'
  | 'Documented access'
  | 'Documented lobbying'
  | 'Documented policy participation'
  | 'Documented financial benefit'
  | 'Direct influence evidenced'
  | 'Indirect influence evidenced'
  | 'Interest alignment'
  | 'Opportunity without proven influence'
  | 'Inference'
  | 'Coincidence'
  | 'Speculation'
  | 'Unknown';

export type SqueezeActivationMode = 'auto' | 'enabled' | 'dismissed';

export interface SqueezeThroughLinkFinding {
  id: string;
  actor: string;
  target: string;
  classification: SqueezeThroughClassification;
  epistemicStatus: 'established_fact' | 'inference' | 'disproved' | 'unproven';
  date?: string;
  quote: string;
  sourceTitle: string;
  sourceUrl: string;
  provider: string;
  evidenceGrade: number;
  note: string;
  counterEvidence?: string;
}

export interface SqueezeThroughTimelineStep {
  id: string;
  date: string;
  stageTag:
    | 'public_purpose'
    | 'state_intervention'
    | 'positioning'
    | 'funding'
    | 'access_lobbying'
    | 'adoption'
    | 'benefit'
    | 'counter_evidence';
  title: string;
  actors: string;
  detail: string;
  sourceTitle: string;
  sourceUrl: string;
  epistemicStatus: 'established_fact' | 'inference' | 'disproved';
}

export interface SqueezeThroughCaseState {
  frameworkId: string;
  frameworkVersion: string;
  activation: SqueezeActivationMode;
  detected: boolean;
  triggerScore: number;
  matchedTriggers: string[];
  lastAnalyzedAt: string;
  roles: {
    decisionMakers: string[];
    donors: string[];
    lobbyists: string[];
    organisations: string[];
    beneficiaries: string[];
  };
  summary: {
    situationKind:
      | 'documented_influence'
      | 'opportunity_without_proven_influence'
      | 'lobbying_without_proven_adoption'
      | 'disproved_by_counter_evidence'
      | 'broad_market_multiple_beneficiaries'
      | 'public_interest_no_private_beneficiary'
      | 'insufficient_records';
    headline: string;
    whatHappened: string;
    whoBenefited: string;
    whoHadAccess: string;
    whatInfluenceIsEvidenced: string;
    whatRemainsUnproven: string;
  };
  establishedFacts: string[];
  inferencesAndUnproven: string[];
  classifiedLinks: SqueezeThroughLinkFinding[];
  timeline: SqueezeThroughTimelineStep[];
  counterEvidence: Array<{
    id: string;
    statement: string;
    sourceTitle: string;
    sourceUrl: string;
    disprovesClaim: boolean;
  }>;
  alternatives: string[];
  evidenceGaps: string[];
  disproofTests: string[];
  systemContributions: {
    scav: string;
    forager: string;
    ascent: string;
    panoptic: string;
    corvus: string;
  };
  stageProgress: Record<number, { checked: boolean; note?: string }>;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export type PanopticEvidenceClass =
  | 'primary_source'
  | 'corroborated_claim'
  | 'reasonable_inference'
  | 'unverified_claim'
  | 'speculation';

export interface PanopticStudyState {
  decision: {
    title: string;
    decisionType:
      | 'policy'
      | 'legislation'
      | 'contract_award'
      | 'regulatory_change'
      | 'appointment'
      | 'budget_allocation'
      | 'institutional_reform';
    date: string;
    jurisdiction: string;
    evidenceClass: PanopticEvidenceClass;
    primarySourceUrl: string;
    summary: string;
  };
  problem: {
    circumstances: string;
    baselineMetrics: string;
    triggeringEvents: string;
    primarySources: string;
    evidenceClass: PanopticEvidenceClass;
    uncertainty: string;
  };
  makers: Array<{
    id: string;
    name: string;
    role: string;
    institution: string;
    sourceUrl: string;
    evidenceClass: PanopticEvidenceClass;
  }>;
  justification: {
    publicRationale: string;
    statedObjectives: string;
    officialStatements: string;
    sourceUrl: string;
    gapsInStatedLogic: string;
  };
  accessInfluence: Array<{
    id: string;
    actor: string;
    recipient: string;
    channel: string;
    date: string;
    documentedRequest: string;
    sourceUrl: string;
    isInfluenceProven: boolean;
  }>;
  mechanisms: Array<{
    id: string;
    instrumentType: 'contract' | 'statute' | 'budget' | 'institutional';
    entryDate: string;
    title: string;
    exactWording: string;
    draftComparison: string;
    sourceUrl: string;
  }>;
  interventions: Array<{
    id: string;
    date: string;
    actor: string;
    title: string;
    changeDescription: string;
    sourceUrl: string;
  }>;
  beneficiaries: Array<{
    id: string;
    party: string;
    measurableBenefit: string;
    timePeriod: string;
    evidenceClass: PanopticEvidenceClass;
    sourceUrl: string;
    directlyStatedInSource: boolean;
  }>;
  costs: Array<{
    id: string;
    costCategory: 'financial' | 'economic' | 'operational' | 'social';
    borneBy: string;
    amountOrMetric: string;
    sourceUrl: string;
    evidenceClass: PanopticEvidenceClass;
    description: string;
  }>;
  outcomes: Array<{
    id: string;
    intendedTarget: string;
    actualMeasuredOutcome: string;
    varianceSummary: string;
    evidenceClass: PanopticEvidenceClass;
    sourceUrl: string;
  }>;
  causality: {
    timelineIntegrityCheck: string;
    contributingFactors: string;
    confounders: string;
    correlationVsCausationNotes: string;
    mechanismStrength:
      | 'undetermined'
      | 'insufficient_correlation_only'
      | 'plausible_indirect_link'
      | 'documented_mechanism_partial'
      | 'strong_causal_chain';
  };
  alternatives: Array<{
    id: string;
    explanation: string;
    plausibility: 'High' | 'Medium' | 'Low';
    evidenceClass: PanopticEvidenceClass;
    supportingEvidence: string;
  }>;
  counterEvidence: Array<{
    id: string;
    claimChallenged: string;
    counterSummary: string;
    sourceUrl: string;
    status: 'unreviewed' | 'contradicts' | 'supports_original' | 'inconclusive';
  }>;
  disproof: Array<{
    id: string;
    hypothesis: string;
    falsifyingCondition: string;
    testedStatus: 'untested' | 'not_triggered' | 'disproved';
  }>;
  report: string;
}

export interface SearchLog {
  id: string;
  q: string;
  adapters: string[];
  status: 'completed' | 'partial' | 'failed';
  count: number;
  dedupedCount: number;
  errors: string[];
  at: string;
}

export interface AuditEntry {
  at: string;
  s: string;
}

export interface NarrativeCluster {
  id: string;
  label: string;
  dominantTone: ToneClassification;
  corePremise: string;
  framingMechanism: string;
  docIds: string[];
  keyClaims: string[];
  sharedOmissions: string[];
  averageValence?: number;
  subjectivityScore?: number;
  cohesionScore?: number;
  representativeTerms?: string[];
  sourceCategories?: SourceCategory[];
}

export interface OmissionCell {
  clusterId: string;
  clusterLabel: string;
  status: 'included' | 'omitted' | 'minimized' | 'contested';
  note: string;
}

export interface OmissionMatrixRow {
  factId: string;
  baselineFact: string;
  sourceBasis: string;
  framingImpact: string;
  coverage: OmissionCell[];
}

export interface CorpusBalanceMetrics {
  valenceSpread: number;
  meanValence: number;
  meanSubjectivity: number;
  toneDiversityCount: number;
  categoryDiversityCount: number;
  primaryRecordShare: number;
  balanceVerdict: string;
}

export interface CorpusAnalysis {
  analyzedAt: string;
  docCount: number;
  impartialitySummary: string;
  clusters: NarrativeCluster[];
  omissionMatrix: OmissionMatrixRow[];
  associationWarnings: Array<{
    claim: string;
    reason: string;
    evidenceLevel: number;
  }>;
  engineMode?: AnalysisEngineMode;
  balanceMetrics?: CorpusBalanceMetrics;
}

export interface ComparativeClusterSummary {
  clusterId: string;
  clusterLabel: string;
  dominantTone: ToneClassification;
  sourceCount: number;
  averageValence: number;
  subjectivityScore: number;
  framingSummary: string;
  keyEmphasis: string[];
  significantOmissions: string[];
}

export interface OmissionHighlight {
  baselineFact: string;
  omittedByClusters: string[];
  includedByClusters: string[];
  editorialImpact: string;
}

export interface StructuredReport {
  generatedAt: string;
  verdictLabel: string;
  executiveSummary: string;
  confirmedFindings: Array<{
    finding: string;
    sources: string[];
    evidenceLevel: number;
  }>;
  narrativeAndOmissionSynthesis: string;
  comparativeClusters?: ComparativeClusterSummary[];
  omissionHighlights?: OmissionHighlight[];
  balanceAssessment?: string;
  engineMode?: AnalysisEngineMode;
  plausibleLeads: Array<{
    lead: string;
    gap: string;
    evidenceLevel: number;
  }>;
  unsupportedOrContradicted: Array<{
    claim: string;
    disposition: string;
  }>;
  missingDocumentaryEvidence: string[];
  topNextLeads: string[];
  actorRegister?: Array<{
    name: string;
    type: string;
    rolesAndInterests: string;
    sourceCount: number;
  }>;
  chronologySummary?: Array<{
    date: string;
    title: string;
    source: string;
    url?: string;
  }>;
  relationshipMapSummary?: Array<{
    from: string;
    relation: string;
    to: string;
    evidenceLevel: number;
    status: ClaimStatus;
    sourceCount: number;
  }>;
  counterEvidenceSummary?: Array<{
    claim: string;
    counterSummary: string;
    status: string;
    sourceUrl?: string;
  }>;
  falsificationTests?: string[];
  researchLimitations?: string[];
  markdown: string;
}

export interface CritiqueIssue {
  severity: 'high' | 'medium' | 'low';
  issue: string;
  test: string;
}

export interface CritiqueResult {
  generatedAt: string;
  summary: string;
  issues: CritiqueIssue[];
}

export type InterestSector =
  | 'financial'
  | 'lobbying'
  | 'regulatory'
  | 'contracting'
  | 'advisory'
  | 'media_narrative'
  | 'political';

export interface RegionalInterest {
  id: string;
  regionName: string;
  country: string;
  lat: number;
  lng: number;
  actorName: string;
  interestTitle: string;
  sector: InterestSector;
  operationSummary: string;
  evidenceLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  sourceIds: string[];
  sourceQuotes: string[];
}

export interface RegionalConnection {
  fromRegionId: string;
  toRegionId: string;
  mechanism: string;
  evidenceLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export interface GlobalInterestMap {
  generatedAt: string;
  summary: string;
  regions: RegionalInterest[];
  connections: RegionalConnection[];
}

export interface IngestionSchedule {
  enabled: boolean;
  intervalMinutes: number;
  lastRunAt?: string;
  adapters: string[];
}

export type OrchestrationSystemId =
  | 'forager'
  | 'scav'
  | 'ascent'
  | 'panoptic'
  | 'wit'
  | 'picture_finder'
  | 'audio';

export type OrchestrationStatus =
  | 'idle'
  | 'preliminary'
  | 'running'
  | 'paused'
  | 'cancelled'
  | 'completed'
  | 'error';

export interface OrchestrationSubQuestion {
  id: string;
  question: string;
  rationale: string;
  targetSystems: OrchestrationSystemId[];
  queries: string[];
  status: 'pending' | 'running' | 'completed' | 'skipped';
}

export interface SystemCapabilityReport {
  system: OrchestrationSystemId;
  label: string;
  role: string;
  availability: 'active' | 'unavailable_incomplete' | 'skipped';
  reason?: string;
  tasksCompleted: number;
}

export interface IntelligenceExchangePayload {
  claims?: string[];
  findings?: string[];
  supportingEvidence?: Array<{
    statement: string;
    quote?: string;
    sourceTitle: string;
    sourceUrl?: string;
    publisher?: string;
    reliability: string;
    evidenceGrade?: number;
  }>;
  sourceReferences?: Array<{
    id: string;
    title: string;
    url: string;
    provider: string;
    category: SourceCategory;
    retrievalDepth: RetrievalDepth;
    date?: string;
  }>;
  entities?: string[];
  relationships?: Array<{
    from: string;
    relation: string;
    to: string;
    evidenceGrade: number;
    status: ClaimStatus;
  }>;
  contradictions?: string[];
  alternativeExplanations?: string[];
  confidenceAssessment?: string;
  unresolvedQuestions?: string[];
}

export interface IntelligenceExchangeMessage {
  id: string;
  iteration: number;
  at: string;
  fromSystem: OrchestrationSystemId | 'orchestrator';
  toSystem: OrchestrationSystemId | 'orchestrator' | 'all';
  kind:
    | 'preliminary_assessment'
    | 'task_assignment'
    | 'sources_discovered'
    | 'claim_extraction'
    | 'narrative_omission'
    | 'chronology_squeeze'
    | 'geospatial_interest'
    | 'challenge_critique'
    | 'contradiction_flag'
    | 'refinement_request'
    | 'system_status';
  summary: string;
  payload: IntelligenceExchangePayload;
}

export interface ConsolidatedFindingItem {
  finding: string;
  originatingSystem: OrchestrationSystemId;
  sourceReferences: Array<{
    title: string;
    url: string;
    provider: string;
  }>;
  sourceReliability: string;
  evidenceGrade: number;
}

export interface ConsolidatedReport {
  generatedAt: string;
  originalQuestion: string;
  engineMode: AnalysisEngineMode;
  executiveSummary: string;
  directAnswer: string;
  researchMethodology: string;
  mainFindings: ConsolidatedFindingItem[];
  supportingEvidenceAndCitations: Array<{
    sourceTitle: string;
    provider: string;
    category: SourceCategory;
    url: string;
    date?: string;
    retrievalDepth: RetrievalDepth;
    reliabilityAssessment: string;
  }>;
  systemContributions: Array<{
    system: OrchestrationSystemId;
    label: string;
    status: 'participated' | 'unavailable_incomplete' | 'skipped';
    summary: string;
    disagreementsOrCaveats: string[];
  }>;
  contradictoryFindings: Array<{
    topic: string;
    positions: string[];
    raisedBy: string;
    status: string;
  }>;
  alternativeExplanations: string[];
  confidenceAndEvidence: {
    overallConfidence: 'low' | 'moderate' | 'high';
    rationale: string;
    meanEvidenceGrade: number;
    primarySourceShare: number;
  };
  unansweredQuestions: string[];
  finalAssessment: string;
  markdown: string;
}

export type AiProviderKind = 'gemini' | 'openai_compatible' | 'ollama';
export type AiTier = 'free' | 'paid';
export type AiTaskComplexity = 'simple' | 'moderate' | 'complex';
export type AiTaskType =
  | 'preliminary'
  | 'extract'
  | 'corpus'
  | 'globe'
  | 'panoptic'
  | 'challenge'
  | 'consolidate'
  | 'critique'
  | 'search_grounding';

export interface AiProviderConfig {
  id: string;
  label: string;
  kind: AiProviderKind;
  model: string;
  tier: AiTier;
  enabled: boolean;
  priority: number;
  envVarName: string;
  endpointUrl?: string;
  maxComplexity: AiTaskComplexity;
  supportsJson: boolean;
  supportsSearchGrounding: boolean;
  dailyQuotaLimit: number;
  estimatedInputCostPer1MUsd: number;
  estimatedOutputCostPer1MUsd: number;
}

export interface AiProviderHealth {
  id: string;
  keyConfigured: boolean;
  status: 'healthy' | 'cooldown' | 'quota_exhausted' | 'misconfigured' | 'disabled' | 'paid_locked';
  cooldownUntil: string | null;
  consecutiveFailures: number;
  lastError: string | null;
  lastStatusCode: number | null;
  lastLatencyMs: number | null;
  avgLatencyMs: number | null;
  requestsToday: number;
  totalRequests: number;
  totalFailures: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  lastUsedAt: string | null;
}

export interface AiRouterPolicy {
  mode: 'auto' | 'manual';
  manualProviderId: string | null;
  allowPaidUsage: boolean;
  paidAuthorizedProviderIds: string[];
  maxFailoversPerRequest: number;
  cooldownSeconds503: number;
  cooldownSeconds429: number;
}

export interface AiRoutingAttempt {
  providerId: string;
  label: string;
  model: string;
  tier: AiTier;
  outcome: 'success' | 'failed' | 'skipped';
  statusCode?: number;
  latencyMs?: number;
  reason?: string;
}

export interface AiRouterEvent {
  at: string;
  taskType: AiTaskType;
  complexity: AiTaskComplexity;
  selectedProviderId: string | null;
  selectedModel: string | null;
  tier: AiTier | 'none';
  failoverUsed: boolean;
  latencyMs: number;
  estimatedCostUsd: number;
  status: 'success' | 'failed' | 'no_eligible_free_provider';
  attempts: AiRoutingAttempt[];
}

export interface AiRouterSnapshot {
  updatedAt: string;
  policy: AiRouterPolicy;
  providers: Array<AiProviderConfig & { health: AiProviderHealth }>;
  recentEvents: AiRouterEvent[];
  totals: {
    requestsToday: number;
    freeRequestsTotal: number;
    paidRequestsTotal: number;
    estimatedCostUsd: number;
    failoversTriggered: number;
  };
}

export interface OrchestrationSession {
  id: string;
  originalQuestion: string;
  status: OrchestrationStatus;
  iteration: number;
  maxIterations: number;
  maxDocs: number;
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  activeStageLabel: string;
  error?: string | null;
  missingKeyNotice?: string | null;
  preliminary: {
    directSummary: string;
    needsDeeperInvestigation: boolean;
    reasoning: string;
    complexity: 'simple' | 'moderate' | 'complex';
    recommendedFocus: string;
  };
  subQuestions: OrchestrationSubQuestion[];
  systemCapabilities: SystemCapabilityReport[];
  exchangeLog: IntelligenceExchangeMessage[];
  consolidatedReport: ConsolidatedReport | null;
  history: Array<{
    at: string;
    stage: string;
    message: string;
  }>;
  routingTelemetry?: {
    providersUsed: string[];
    failoversCount: number;
    totalTokens: number;
    estimatedCostUsd: number;
  };
}

export type InvestigationStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'ARCHIVED'
  | 'COMPLETED'
  | 'REOPENED';

export interface InvestigationAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  urlOrRef?: string;
  note?: string;
  sha256?: string;
  addedAt: string;
}

export interface InvestigationHypothesis {
  id: string;
  title: string;
  statement: string;
  status: 'active' | 'supported' | 'contested' | 'disproved' | 'unresolved';
  confidence?: number;
  createdAt: string;
  updatedAt: string;
}

export interface InvestigationLead {
  id: string;
  question: string;
  triggerEvidence: string;
  rationale: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface InvestigationVersionEntry {
  version: number;
  at: string;
  action: 'created' | 'saved' | 'paused' | 'archived' | 'completed' | 'reopened' | 'migrated' | 'recovered';
  status: InvestigationStatus;
  summary: string;
  integrityHash?: string;
}

export interface InvestigationBuilderArtifact {
  id: string;
  title: string;
  type: string;
  summary?: string;
  contentRef?: string;
  createdAt: string;
}

export interface InvestigationCaseSettings {
  maxDocs?: number;
  autoIngestEnabled?: boolean;
  preferredAdapters?: string[];
}

export type EvidenceClassification =
  | 'documented_fact'
  | 'allegation'
  | 'opinion'
  | 'inference'
  | 'coincidence'
  | 'speculation'
  | 'unknown';

export type ProposedRecordKind =
  | 'actor'
  | 'organisation'
  | 'claim'
  | 'source'
  | 'event'
  | 'relationship'
  | 'contradiction'
  | 'alternative_explanation';

export interface ProposedRecordItem {
  id: string;
  kind: ProposedRecordKind;
  title: string;
  detail: string;
  classification: EvidenceClassification;
  speakerOrOrigin?: string;
  exactWording?: string;
  date?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  supportingPassage?: string;
  fromEntity?: string;
  relation?: RelationshipType;
  toEntity?: string;
  entityType?: Entity['type'];
  counterEvidence?: string;
  unresolvedQuestions?: string[];
  reviewStatus: 'pending' | 'approved' | 'rejected';
  requiresHumanReview: boolean;
  reviewReason?: string;
  dedupeKey: string;
  duplicateWarning?: string;
  createdAt: string;
}

export type InterviewClueCategory =
  | 'person_org'
  | 'business_interest'
  | 'donation'
  | 'request_recommendation'
  | 'meeting_intro'
  | 'promise_commitment'
  | 'government_decision'
  | 'contract_beneficiary'
  | 'verification_needed'
  | 'contradiction';

export interface InterviewClue {
  id: string;
  category: InterviewClueCategory;
  speaker: string;
  exactWording: string;
  date?: string;
  sourceLocation?: string;
  sourceTitle: string;
  sourceUrl?: string;
  entitiesMentioned: string[];
  isResearchLead: true;
  reviewStatus: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface InvestigationStagePrep {
  stage: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: string;
  summary: string;
  proposedItems: string[];
  requiresHumanReview: string[];
  status: 'prepared' | 'needs_sources' | 'human_reviewed';
}

export interface InvestigationPreparationPackage {
  preparedAt: string;
  question: string;
  engineMode: AnalysisEngineMode;
  aiProviderUsed?: string;
  researchLimitations: string[];
  sourceAccessSummary: Array<{
    adapterOrUrl: string;
    status: 'fetched' | 'inaccessible' | 'no_results' | 'unavailable';
    note: string;
  }>;
  stages: InvestigationStagePrep[];
}

export type WorkflowKind = 'research' | 'education' | 'documents' | 'business' | 'creation';

export interface ConversationalMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  workflow?: WorkflowKind;
  attachmentNames?: string[];
  attachedDocIds?: string[];
  clarificationOptions?: Array<{
    label: string;
    workflow: WorkflowKind;
    hint: string;
  }>;
  evidenceSummary?: {
    directSummary: string;
    verified: Array<{ statement: string; quote?: string; sourceTitle: string; sourceUrl?: string; pageNumber?: number; grade: number }>;
    supportedConclusions: Array<{ statement: string; sources: string[]; grade: number }>;
    inferences: Array<{ statement: string; basis: string }>;
    possibleExplanations: string[];
    speculation: string[];
    contradictions: string[];
    unknowns: string[];
    limitations: string[];
  };
  nextSteps?: Array<{
    label: string;
    action: 'open_sources' | 'open_evidence' | 'open_chronology' | 'open_report' | 'deepen_search' | 'open_education' | 'open_business' | 'open_creation' | 'extract_docs';
  }>;
}

export interface InvestigationCase {
  id: string;
  title: string;
  description?: string;
  question: string;
  scope: string;
  status?: InvestigationStatus;
  workflowKind?: WorkflowKind;
  workflowRationale?: string;
  conversation?: ConversationalMessage[];
  domainClassifications?: string[];
  folder?: string;
  tags?: string[];
  userNotes?: string;
  attachments?: InvestigationAttachment[];
  hypotheses?: InvestigationHypothesis[];
  generatedLeads?: InvestigationLead[];
  proposedRecords?: ProposedRecordItem[];
  interviewClues?: InterviewClue[];
  preparation?: InvestigationPreparationPackage | null;
  caseSettings?: InvestigationCaseSettings;
  builderArtifacts?: InvestigationBuilderArtifact[];
  docs: SourceDoc[];
  entities: Entity[];
  edges: Edge[];
  searches: SearchLog[];
  audit: AuditEntry[];
  report: string;
  structuredReport?: StructuredReport | null;
  critique?: CritiqueResult | null;
  corpusAnalysis?: CorpusAnalysis | null;
  globalInterests?: GlobalInterestMap | null;
  events: TimelineEvent[];
  squeeze: SqueezeTrace[];
  squeezeAnalysis?: SqueezeThroughCaseState | null;
  panoptic?: PanopticStudyState;
  killConditions: string[];
  ingestionSchedule?: IngestionSchedule;
  witCorrections?: any[];
  pictures?: any[];
  reportVisuals?: import('./media.ts').ReportVisualEntry[];
  audioSessions?: any[];
  orchestration?: OrchestrationSession | null;
  createdAt?: string;
  updatedAt?: string;
  archivedAt?: string | null;
  completedAt?: string | null;
  reopenedAt?: string | null;
  version?: number;
  versionHistory?: InvestigationVersionEntry[];
  integrityHash?: string;
}

export type TabKey =
  | 'home'
  | 'overview'
  | 'ascent_hub'
  | 'archive'
  | 'ai_engine'
  | 'graph'
  | 'map'
  | 'framework'
  | 'sources'
  | 'narrative'
  | 'evidence'
  | 'globe'
  | 'chronology'
  | 'report'
  | 'audit'
  | 'upgrades'
  | 'qr_distribution'
  | 'apk'
  | 'wit'
  | 'picture_finder'
  | 'photo_studio'
  | 'audio'
  | 'adre'
  | 'mesh_portal'
  | 'nearby_chat'
  | 'business_retail'
  | 'tea_room'
  | 'library'
  | 'spacetime'
  | 'education'
  | 'clarity_map'
  | 'settings_hub'
  | 'scav_3d';

export type UserGender = 'male' | 'female' | 'other' | 'prefer_not_to_say';
export type UserHeritage = 'xhosa' | 'coloured' | 'white' | 'zulu' | 'sotho' | 'other' | 'prefer_not_to_say';

export interface UserProfile {
  firstName: string;
  lastName: string;
  birthYear?: number;
  roleOrCallsign?: string;
  agencyOrDesk?: string;
  registeredAt?: string;
  preferredName?: string;
}

