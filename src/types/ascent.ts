export type AscentSectionKey =
  | 'overview'
  | 'assistant'
  | 'task_manager'
  | 'trading'
  | 'strategy_lab'
  | 'trading_desk'
  | 'weather'
  | 'local_sa'
  | 'global_monitor'
  | 'environmental'
  | 'alerts'
  | 'cross_domain'
  | 'research_bridge'
  | 'archive_bridge'
  | 'recommendations'
  | 'ascent_settings';

export type CapabilityStatus =
  | 'complete'
  | 'partially_implemented'
  | 'awaiting_integration'
  | 'awaiting_api_credentials'
  | 'awaiting_external_service'
  | 'not_yet_implemented'
  | 'failed_testing';

export type TradingTimeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

export type TradingStrategyType =
  | 'trend_following'
  | 'breakout'
  | 'mean_reversion'
  | 'momentum'
  | 'ict_liquidity_sweep'
  | 'ict_bos_choch'
  | 'ict_fvg'
  | 'ict_order_block'
  | 'ict_eqh_eql'
  | 'ict_premium_discount'
  | 'ict_smt_divergence'
  | 'ict_market_maker';

export type SimulationMode = 'analyst' | 'supervised' | 'autonomous';

export interface OhlcvBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface InstrumentDescriptor {
  symbol: string;
  displayName: string;
  yahooTicker: string;
  assetClass: 'commodity' | 'index' | 'fx' | 'synthetic' | 'custom';
  pipSize: number;
  correlatedPair?: string;
  derivSymbol?: string;
  is24x7?: boolean;
}

export interface MarketFeedResult {
  instrument: string;
  timeframe: TradingTimeframe;
  status: 'live' | 'imported' | 'unavailable' | 'awaiting_service';
  provider: string;
  retrievedAt: string;
  bars: OhlcvBar[];
  error?: string;
  note?: string;
}

export interface StructureEvent {
  type: 'BOS' | 'CHOCH' | 'FVG' | 'OB' | 'LIQUIDITY_SWEEP' | 'EQH' | 'EQL';
  direction: 'bullish' | 'bearish' | 'neutral';
  price: number;
  zoneLow?: number;
  zoneHigh?: number;
  time: string;
  detail: string;
}

export interface MarketStructureAnalysis {
  instrument: string;
  timeframe: TradingTimeframe;
  barCount: number;
  lastClose: number;
  bias: 'bullish' | 'bearish' | 'neutral';
  regime: 'trending' | 'ranging' | 'high_volatility' | 'insufficient_data';
  session: 'Tokyo' | 'London' | 'New York' | 'London-NY Overlap' | 'Off-Hours';
  atr: number;
  volatilityPct: number;
  momentumScore: number;
  equilibriumPrice: number;
  rangePositionPct: number;
  zone: 'premium' | 'discount' | 'equilibrium';
  events: StructureEvent[];
  smtDivergence?: {
    pairedInstrument: string;
    detected: boolean;
    detail: string;
  } | null;
  noTradeRecommended: boolean;
  noTradeReason?: string;
}

export interface BacktestConfig {
  instrument: string;
  timeframe: TradingTimeframe;
  strategy: TradingStrategyType;
  riskPerTradePct: number;
  rewardToRiskTarget: number;
  spreadBps: number;
  slippageBps: number;
  inSampleRatio: number; // e.g. 0.7
}

export interface BacktestMetrics {
  trades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  expectancyR: number;
  profitFactor: number;
  maxDrawdownPct: number;
  avgRewardToRisk: number;
  recoveryFactor: number;
  netReturnPct: number;
  totalCostsPct: number;
}

export interface BacktestReport {
  id: string;
  executedAt: string;
  config: BacktestConfig;
  dataSource: string;
  barCount: number;
  overall: BacktestMetrics;
  inSample: BacktestMetrics;
  outOfSample: BacktestMetrics;
  walkForwardWindows: Array<{
    window: string;
    trades: number;
    expectancyR: number;
    maxDrawdownPct: number;
  }>;
  monteCarlo: {
    iterations: number;
    medianReturnPct: number;
    p5DrawdownPct: number;
    p95DrawdownPct: number;
    riskOf20PctDrawdownPct: number;
  };
  sensitivity: Array<{
    label: string;
    rewardToRisk: number;
    netReturnPct: number;
    profitFactor: number;
  }>;
  regimeComparison: Array<{
    regime: string;
    trades: number;
    winRatePct: number;
    expectancyR: number;
  }>;
  overfittingRisk: 'low' | 'moderate' | 'high';
  overfittingNotes: string[];
  noTradeVerdict: boolean;
  verdictSummary: string;
}

export interface TradingDecisionRecord {
  id: string;
  instrument: string;
  dateTime: string;
  session: string;
  marketBias: 'bullish' | 'bearish' | 'neutral';
  timeframe: TradingTimeframe;
  marketStructure: string;
  strategyApplied: TradingStrategyType;
  supportingEvidence: string[];
  contradictoryEvidence: string[];
  observation: string;
  interpretation: string;
  prediction: string;
  proposedEntry: number | null;
  invalidationCondition: string;
  stopLoss: number | null;
  takeProfit: number | null;
  rewardToRisk: number;
  estimatedCostsBps: number;
  rationale: string;
  confidencePct: number;
  uncertaintyNotes: string;
  riskDecision: 'approved' | 'rejected' | 'no_trade';
  riskReason: string;
  simulationMode: SimulationMode;
  subsequentOutcome: 'pending' | 'win' | 'loss' | 'breakeven' | 'not_taken';
  realizedPnlUsd?: number;
}

export interface RiskConfig {
  maxRiskPerTradePct: number;
  maxDailyLossPct: number;
  maxDrawdownPct: number;
  maxTotalExposurePct: number;
  maxCorrelatedPositions: number;
  maxConsecutiveLosses: number;
  maxVolatilityPct: number;
  forbidLossRecoverySizing: true; // immutable invariant
  emergencyShutdown: boolean;
}

export interface RiskEvent {
  id: string;
  at: string;
  severity: 'info' | 'warning' | 'critical';
  action: 'approved' | 'rejected' | 'shutdown_triggered' | 'shutdown_cleared';
  instrument: string;
  reason: string;
  ruleTriggered?: string;
}

export interface SimPosition {
  id: string;
  accountId: string;
  decisionId: string;
  instrument: string;
  direction: 'long' | 'short';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskPct: number;
  notionalUsd: number;
  strategy: TradingStrategyType;
  openedAt: string;
  status: 'open' | 'closed';
  closedAt?: string;
  exitPrice?: number;
  pnlUsd?: number;
}

export interface SimAccount {
  id: string;
  name: string;
  mode: SimulationMode;
  startingBalanceUsd: number;
  balanceUsd: number;
  equityUsd: number;
  dailyPnlUsd: number;
  peakEquityUsd: number;
  consecutiveLosses: number;
  allocations: Array<{ strategy: TradingStrategyType; weightPct: number }>;
  createdAt: string;
}

export interface MonitoredLocation {
  id: string;
  label: string;
  kind: 'current_permission' | 'home' | 'workplace' | 'city';
  lat: number;
  lon: number;
  country?: string;
  permissionGrantedAt?: string;
}

export interface WeatherSnapshot {
  locationId: string;
  locationLabel: string;
  lat: number;
  lon: number;
  provider: string;
  retrievedAt: string;
  status: 'live' | 'unavailable';
  error?: string;
  current?: {
    temperatureC: number;
    apparentTemperatureC: number;
    humidityPct: number;
    windKmh: number;
    windGustsKmh: number;
    precipitationMm: number;
    pressureHpa: number;
    cloudCoverPct: number;
    visibilityKm: number | null;
    uvIndex: number | null;
    weatherCode: number;
    conditionLabel: string;
  };
  airQuality?: {
    usAqi: number | null;
    europeanAqi: number | null;
    pm25: number | null;
    pm10: number | null;
    pollenAlder?: number | null;
    pollenGrass?: number | null;
    pollenRagweed?: number | null;
  };
  hourly: Array<{
    time: string;
    tempC: number;
    precipMm: number;
    windKmh: number;
    uvIndex: number | null;
  }>;
  daily: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipSumMm: number;
    windMaxKmh: number;
    uvMax: number | null;
    sunrise: string;
    sunset: string;
    weatherCode: number;
  }>;
  hazardsDetected: string[];
}

export interface EnvironmentalEvent {
  id: string;
  kind: 'earthquake' | 'tsunami' | 'volcano' | 'wildfire' | 'storm' | 'flood' | 'landslide' | 'pollution' | 'other';
  title: string;
  location: string;
  lat: number | null;
  lon: number | null;
  occurredAt: string;
  severity: 'critical' | 'high' | 'moderate' | 'low';
  magnitudeOrMetric?: string;
  provider: string;
  url: string;
  officialReference: string;
}

export type GlobalIntelSector =
  | 'politics_governance'
  | 'economics_finance'
  | 'science_technology'
  | 'cybersecurity'
  | 'public_safety_infrastructure'
  | 'environment';

export interface GlobalIntelItem {
  id: string;
  sector: GlobalIntelSector;
  title: string;
  summary: string;
  url: string;
  publisher: string;
  issuingAuthority: string;
  publishedAt: string;
  retrievedAt: string;
  sourceProvenance: string;
  reliabilityNote: string;
  verificationStatus: 'unverified' | 'corroborated' | 'official_primary' | 'contested';
  originClusterKey: string;
  isFactualObservation: boolean;
}

export type SpecialistRole =
  | 'market_analyst'
  | 'quantitative_analyst'
  | 'technical_analyst'
  | 'economic_analyst'
  | 'weather_analyst'
  | 'environmental_analyst'
  | 'global_news_analyst'
  | 'science_research_analyst'
  | 'cybersecurity_analyst'
  | 'risk_analyst'
  | 'data_quality_analyst'
  | 'evidence_verification_analyst';

export interface SpecialistAssessment {
  role: SpecialistRole;
  title: string;
  stance: 'supportive' | 'cautious' | 'dissenting' | 'insufficient_data';
  finding: string;
  citedSourceKeys: string[];
  uncertainty: string;
}

export interface ConsolidatedMultiAgentBrief {
  id: string;
  generatedAt: string;
  topic: string;
  specialists: SpecialistAssessment[];
  agreements: string[];
  disagreements: string[];
  sharedSourceRepetitionWarnings: string[];
  unresolvedQuestions: string[];
}

export interface AscentAlert {
  id: string;
  category: 'critical' | 'high' | 'informational';
  module: 'trading' | 'risk' | 'weather' | 'environmental' | 'global' | 'system';
  dedupeKey: string;
  occurrenceCount: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  acknowledged: boolean;
  quietHoursBypass: boolean;
  whatHappened: string;
  whereHappened: string;
  whenHappened: string;
  source: string;
  reliabilityNote: string;
  relevanceNote: string;
  knownAndUnknown: string;
  expectedDuration: string;
  officialRecommendations: string;
}

export interface AscentRecommendation {
  id: string;
  at: string;
  sourceModule: string;
  title: string;
  rationale: string;
  supportingEvidence: string[];
  benefits: string[];
  limitationsAndRisks: string[];
  alternatives: string[];
  estimatedCost: string;
  requiresCodeBuild: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'deferred' | 'needs_research';
  userNote?: string;
  decidedAt?: string;
  previousSnapshot?: string;
}

export interface AdaptivePerformanceRecord {
  id: string;
  at: string;
  module: string;
  hypothesisOrVersion: string;
  predictionSummary: string;
  observedOutcome: string;
  weaknessIdentified: string;
  recommendedAdjustment: string;
  status: 'proposed' | 'tested_retained' | 'tested_rolled_back';
}

export interface CapabilityLedgerEntry {
  id: string;
  section: AscentSectionKey | 'adapters';
  name: string;
  status: CapabilityStatus;
  providerOrMechanism: string;
  limitations: string;
  lastCheckedAt: string;
}

export type AscentCommandExecutionStatus =
  | 'completed'
  | 'running'
  | 'scheduled'
  | 'awaiting_permission'
  | 'awaiting_configuration'
  | 'failed'
  | 'unsupported';

export type AscentDataFreshness = 'live' | 'cached' | 'historical' | 'unavailable';

export interface AscentTaskSchedule {
  type: 'cron' | 'interval' | 'daily_time' | 'weekly';
  intervalMinutes?: number;
  dailyTime?: string; // "HH:MM" 24h
  dayOfWeek?: number; // 0=Sunday, 1=Monday... 6=Saturday
  timezone?: string;
}

export interface AscentIntelligenceTask {
  id: string;
  name: string;
  description: string;
  module:
    | 'assistant'
    | 'trading'
    | 'risk'
    | 'weather'
    | 'environmental'
    | 'global'
    | 'multi_agent'
    | 'routine';
  routineType?:
    | 'morning_briefing'
    | 'evening_review'
    | 'weekly_report'
    | 'weather_monitor'
    | 'continuous_monitor'
    | 'topic_monitor'
    | 'custom';
  params: Record<string, any>;
  schedule: AscentTaskSchedule;
  status: 'active' | 'paused' | 'running' | 'failed' | 'completed';
  createdAt: string;
  updatedAt: string;
  lastRunAt?: string;
  nextRunAt?: string;
  runCount: number;
  failureCount: number;
  latestStatus?: AscentCommandExecutionStatus;
  latestResult?: {
    summary: string;
    dataFreshness: AscentDataFreshness;
    generatedAt: string;
    findings?: string[];
    metrics?: Record<string, any>;
    alertCount?: number;
    error?: string;
  };
  serviceLimitations?: string[];
}

export interface AscentTaskExecutionLog {
  id: string;
  taskId: string;
  taskName: string;
  executedAt: string;
  status: AscentCommandExecutionStatus;
  durationMs: number;
  dataFreshness: AscentDataFreshness;
  summary: string;
  error?: string;
}

export interface AscentAssistantMessage {
  id: string;
  sender: 'user' | 'ascent' | 'system';
  timestamp: string;
  content: string;
  commandParsed?: {
    intent: string;
    targetModule: string;
    action: string;
    params: Record<string, any>;
  };
  executionStatus?: AscentCommandExecutionStatus;
  dataFreshness?: AscentDataFreshness;
  imageAttachment?: import('./media.ts').ChatImageAttachment;
  imageIntent?: import('./media.ts').ImageIntentKind;
  imageUnavailableReason?: string;
  referenceAssetId?: string;
  structuredPayload?: {
    title: string;
    routine?: string;
    sections: Array<{
      heading: string;
      items: string[];
      badge?: string;
    }>;
    metrics?: Array<{ label: string; value: string | number; change?: string; trend?: 'up' | 'down' | 'neutral' }>;
    sources?: Array<{ name: string; url?: string; freshness: AscentDataFreshness; detail: string }>;
    suggestedActions?: Array<{ label: string; command: string; icon?: string }>;
  };
}

export interface AscentNotificationRecord {
  id: string;
  alertId?: string;
  title: string;
  body: string;
  category: 'critical' | 'high' | 'informational';
  module: string;
  deliveredAt: string;
  channel: 'in_app' | 'browser' | 'both';
  read: boolean;
  dismissed: boolean;
}

export interface AscentPermissions {
  allowLocationAccess: boolean;
  allowWeatherPolling: boolean;
  allowGlobalFeedPolling: boolean;
  allowMarketFeedPolling: boolean;
  allowAutonomousSimulation: boolean;
  liveBrokerageDisabled: true; // immutable in simulation-only v1
  quietHoursEnabled: boolean;
  quietStartHour: number;
  quietEndHour: number;
  allowBrowserNotifications: boolean;
  browserNotificationPermission: 'default' | 'granted' | 'denied';
  notificationMinCategory: 'critical' | 'high' | 'informational';
  allowBackgroundTasks: boolean;
}

export interface AscentEcosystemState {
  schemaVersion: number;
  updatedAt: string;
  permissions: AscentPermissions;
  overviewPanelOrder: string[];
  instruments: InstrumentDescriptor[];
  activeInstrument: string;
  activeTimeframe: TradingTimeframe;
  simulationMode: SimulationMode;
  marketFeeds: Record<string, MarketFeedResult>;
  backtests: BacktestReport[];
  decisions: TradingDecisionRecord[];
  riskConfig: RiskConfig;
  riskEvents: RiskEvent[];
  accounts: SimAccount[];
  positions: SimPosition[];
  locations: MonitoredLocation[];
  weatherByLocation: Record<string, WeatherSnapshot>;
  environmentalEvents: EnvironmentalEvent[];
  environmentalProvidersStatus: Array<{ provider: string; status: string; error?: string; checkedAt: string }>;
  globalIntel: GlobalIntelItem[];
  globalAdaptersStatus: Array<{ adapter: string; status: CapabilityStatus; detail: string; checkedAt: string }>;
  multiAgentBriefs: ConsolidatedMultiAgentBrief[];
  alerts: AscentAlert[];
  recommendations: AscentRecommendation[];
  adaptiveHistory: AdaptivePerformanceRecord[];
  capabilityLedger: CapabilityLedgerEntry[];
  capabilityBacklog: Array<{
    id: string;
    domain: string;
    proposal: string;
    practicalValue: string;
    feasibility: 'high' | 'medium' | 'low';
    licensingAndCost: string;
    privacyAndSecurity: string;
    alternatives: string;
    status: CapabilityStatus;
  }>;
  auditLog: Array<{ at: string; module: string; message: string }>;
  tasks: AscentIntelligenceTask[];
  taskLogs: AscentTaskExecutionLog[];
  assistantMessages: AscentAssistantMessage[];
  notifications: AscentNotificationRecord[];
  schedulerActive: boolean;
  crossDomain?: CrossDomainState;
}

export type CrossDomainDomain =
  | 'weather'
  | 'environmental'
  | 'global'
  | 'economic'
  | 'trading'
  | 'research';

export type CrossDomainLinkClass =
  | 'co_occurrence'
  | 'inference'
  | 'documented_relationship';

export type CrossDomainLinkVerdict =
  | 'unreviewed'
  | 'useful'
  | 'coincidence'
  | 'useless'
  | 'disproved';

export interface CrossDomainFinding {
  id: string;
  domain: CrossDomainDomain;
  title: string;
  summary: string;
  date: string;
  lat: number | null;
  lon: number | null;
  locationLabel?: string;
  sourceName: string;
  url: string;
  quote?: string;
  metricValue?: string;
  createdAt: string;
}

export interface CrossDomainLink {
  id: string;
  aId: string;
  bId: string;
  aTitle: string;
  bTitle: string;
  aDomain: CrossDomainDomain;
  bDomain: CrossDomainDomain;
  daysApart: number;
  distanceKm: number | null;
  cls: CrossDomainLinkClass;
  verdict: CrossDomainLinkVerdict;
  caution: string;
  reason: string;
  supportingQuote: string;
  supportingUrl: string;
  counterEvidence: string;
  updatedAt: string;
}

export interface CrossDomainBaselineResult {
  runs: number;
  seed: number;
  observedLinks: number;
  randomMean: number;
  randomMax: number;
  verdict: string;
  ranAt: string;
}

export interface CrossDomainState {
  windowDays: number;
  maxDistanceKm: number;
  findings: CrossDomainFinding[];
  links: CrossDomainLink[];
  baseline: CrossDomainBaselineResult | null;
  lastUpdatedAt: string;
}

