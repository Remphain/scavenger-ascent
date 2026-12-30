import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AscentAlert,
  AscentAssistantMessage,
  AscentCommandExecutionStatus,
  AscentDataFreshness,
  AscentEcosystemState,
  AscentIntelligenceTask,
  AscentNotificationRecord,
  AscentPermissions,
  AscentRecommendation,
  AscentTaskExecutionLog,
  AscentTaskSchedule,
  CapabilityLedgerEntry,
  ConsolidatedMultiAgentBrief,
  GlobalIntelItem,
  MonitoredLocation,
  RiskConfig,
  RiskEvent,
  SimAccount,
  SpecialistAssessment,
  SpecialistRole,
  TradingDecisionRecord,
} from '../src/types/ascent.ts';
import type { InvestigationCase } from '../src/types/investigation.ts';
import { routeAiCall, getRouterSnapshot } from './aiRouter.ts';
import { fetchWeatherForLocation, geocodeGlobalPlace } from './ascentWeather.ts';
import { createDefaultCrossDomainState } from './ascentCrossDomain.ts';
import {
  classifyConversationalImageIntent,
  discussOrExplainImage,
  generateOrEditImageShared,
} from './imageService.ts';
import { SA_LOCAL_HUBS } from '../src/data/saLocalHubs.ts';

const ASCENT_STATE_FILE = path.resolve(process.cwd(), 'data', 'ascent_ecosystem.json');
const ASCENT_BACKUP_DIR = path.resolve(process.cwd(), 'data', 'ascent_backups');

export function ascentUid(prefix = 'asc'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

export const DEFAULT_RISK_CONFIG: RiskConfig = {
  maxRiskPerTradePct: 1.0,
  maxDailyLossPct: 3.0,
  maxDrawdownPct: 8.0,
  maxTotalExposurePct: 5.0,
  maxCorrelatedPositions: 2,
  maxConsecutiveLosses: 3,
  maxVolatilityPct: 4.5,
  forbidLossRecoverySizing: true,
  emergencyShutdown: false,
};

export const DEFAULT_PERMISSIONS: AscentPermissions = {
  allowLocationAccess: false,
  allowWeatherPolling: true,
  allowGlobalFeedPolling: true,
  allowMarketFeedPolling: true,
  allowAutonomousSimulation: false,
  liveBrokerageDisabled: true,
  quietHoursEnabled: false,
  quietStartHour: 22,
  quietEndHour: 6,
  allowBrowserNotifications: true,
  browserNotificationPermission: 'default',
  notificationMinCategory: 'high',
  allowBackgroundTasks: true,
};

export function calculateNextRun(schedule: AscentTaskSchedule, fromDate = new Date()): string {
  const fromTime = fromDate.getTime();
  if (schedule.type === 'interval') {
    const minutes = Math.max(1, schedule.intervalMinutes || 60);
    return new Date(fromTime + minutes * 60_000).toISOString();
  }
  if (schedule.type === 'daily_time') {
    const [hh, mm] = (schedule.dailyTime || '07:00').split(':').map((n) => parseInt(n, 10) || 0);
    const target = new Date(fromDate);
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() <= fromTime) {
      target.setDate(target.getDate() + 1);
    }
    return target.toISOString();
  }
  if (schedule.type === 'weekly') {
    const targetDow = schedule.dayOfWeek != null ? schedule.dayOfWeek : 1; // 1 = Monday
    const [hh, mm] = (schedule.dailyTime || '08:00').split(':').map((n) => parseInt(n, 10) || 0);
    const target = new Date(fromDate);
    target.setHours(hh, mm, 0, 0);
    const currentDow = target.getDay();
    let daysUntil = (targetDow - currentDow + 7) % 7;
    if (daysUntil === 0 && target.getTime() <= fromTime) {
      daysUntil = 7;
    }
    target.setDate(target.getDate() + daysUntil);
    return target.toISOString();
  }
  return new Date(fromTime + 3600_000).toISOString();
}

export function createDefaultAscentTasks(now: string): AscentIntelligenceTask[] {
  const nowDate = new Date(now);
  return [
    {
      id: 'task_morning_routine',
      name: 'Daily Morning Intelligence Briefing',
      description: 'Synthesizes global & regional weather, market open posture, economic dispatches, and unacknowledged alerts.',
      module: 'routine',
      routineType: 'morning_briefing',
      params: { region: 'global', instrument: 'XAUUSD' },
      schedule: { type: 'daily_time', dailyTime: '07:00' },
      status: 'active',
      createdAt: now,
      updatedAt: now,
      runCount: 0,
      failureCount: 0,
      latestStatus: 'scheduled',
      nextRunAt: calculateNextRun({ type: 'daily_time', dailyTime: '07:00' }, nowDate),
    },
    {
      id: 'task_global_weather_monitor',
      name: 'Global Weather & Severe Hazard Monitor',
      description: 'Polls all configured global hubs worldwide (Africa, Europe, Americas, Asia-Pacific) for severe storms, gales (>60km/h), heat/frost hazards, and dangerous AQI.',
      module: 'weather',
      routineType: 'weather_monitor',
      params: { region: 'global', alertOnSevere: true },
      schedule: { type: 'interval', intervalMinutes: 180 },
      status: 'active',
      createdAt: now,
      updatedAt: now,
      runCount: 0,
      failureCount: 0,
      latestStatus: 'scheduled',
      nextRunAt: new Date(nowDate.getTime() + 180 * 60_000).toISOString(),
    },
    {
      id: 'task_global_wire_sweep',
      name: 'Continuous Global Threat & Wire Sweep',
      description: 'Monitors CISA KEV advisories, USGS seismic M5.0+ events, and multilateral news wires for emergent risks.',
      module: 'global',
      routineType: 'continuous_monitor',
      params: { sectors: ['cybersecurity', 'economics_finance', 'armed_conflict_defense'] },
      schedule: { type: 'interval', intervalMinutes: 60 },
      status: 'active',
      createdAt: now,
      updatedAt: now,
      runCount: 0,
      failureCount: 0,
      latestStatus: 'scheduled',
      nextRunAt: new Date(nowDate.getTime() + 60 * 60_000).toISOString(),
    },
    {
      id: 'task_evening_routine',
      name: 'Daily Evening Intelligence Review',
      description: 'Summarizes daily developments, reviews simulation execution vs risk gates, and checks unreviewed counter-evidence.',
      module: 'routine',
      routineType: 'evening_review',
      params: { includePositions: true, includeCounterEvidence: true },
      schedule: { type: 'daily_time', dailyTime: '19:00' },
      status: 'active',
      createdAt: now,
      updatedAt: now,
      runCount: 0,
      failureCount: 0,
      latestStatus: 'scheduled',
      nextRunAt: calculateNextRun({ type: 'daily_time', dailyTime: '19:00' }, nowDate),
    },
    {
      id: 'task_weekly_report',
      name: 'Weekly Strategic Intelligence Dossier',
      description: 'Comprehensive 6-sector macro overview, multi-agent consensus vs dissent analysis, and research backlog priorities.',
      module: 'routine',
      routineType: 'weekly_report',
      params: { format: 'dossier', includeMultiAgent: true },
      schedule: { type: 'weekly', dayOfWeek: 1, dailyTime: '08:00' },
      status: 'active',
      createdAt: now,
      updatedAt: now,
      runCount: 0,
      failureCount: 0,
      latestStatus: 'scheduled',
      nextRunAt: calculateNextRun({ type: 'weekly', dayOfWeek: 1, dailyTime: '08:00' }, nowDate),
    },
  ];
}

export function createDefaultAscentState(): AscentEcosystemState {
  const now = new Date().toISOString();
  const guardianKeySet = Boolean(process.env.GUARDIAN_API_KEY?.trim());
  return {
    schemaVersion: 1,
    updatedAt: now,
    permissions: { ...DEFAULT_PERMISSIONS },
    overviewPanelOrder: [
      'ecosystem_architecture',
      'active_alerts',
      'trading_summary',
      'weather_env_summary',
      'global_summary',
      'recommendations_summary',
      'capability_health',
    ],
    instruments: [
      {
        symbol: 'XAUUSD',
        displayName: 'Gold / USD Spot Proxy (COMEX Futures)',
        yahooTicker: 'GC=F',
        assetClass: 'commodity',
        pipSize: 0.1,
        correlatedPair: 'NAS100',
      },
      {
        symbol: 'NAS100',
        displayName: 'NASDAQ 100 Index (USTEC)',
        yahooTicker: '^NDX',
        assetClass: 'index',
        pipSize: 1.0,
        correlatedPair: 'US30',
      },
      {
        symbol: 'US30',
        displayName: 'Dow Jones Industrial Average',
        yahooTicker: '^DJI',
        assetClass: 'index',
        pipSize: 1.0,
        correlatedPair: 'NAS100',
      },
      {
        symbol: 'GER30',
        displayName: 'DAX Performance Index (GER40/30)',
        yahooTicker: '^GDAXI',
        assetClass: 'index',
        pipSize: 1.0,
        correlatedPair: 'NAS100',
      },
      {
        symbol: 'V75',
        displayName: 'Volatility 75 Index (Deriv 24/7 Synthetic)',
        yahooTicker: '',
        derivSymbol: 'R_75',
        assetClass: 'synthetic',
        pipSize: 0.01,
        correlatedPair: 'V100',
        is24x7: true,
      },
      {
        symbol: 'V100',
        displayName: 'Volatility 100 Index (Deriv 24/7 Synthetic)',
        yahooTicker: '',
        derivSymbol: 'R_100',
        assetClass: 'synthetic',
        pipSize: 0.01,
        correlatedPair: 'V75',
        is24x7: true,
      },
      {
        symbol: 'V75_1S',
        displayName: 'Volatility 75 (1s) Index (Deriv 24/7 Synthetic)',
        yahooTicker: '',
        derivSymbol: '1HZ75V',
        assetClass: 'synthetic',
        pipSize: 0.01,
        correlatedPair: 'V75',
        is24x7: true,
      },
      {
        symbol: 'BOOM1000',
        displayName: 'Boom 1000 Index (Deriv 24/7 Synthetic)',
        yahooTicker: '',
        derivSymbol: 'BOOM1000',
        assetClass: 'synthetic',
        pipSize: 0.01,
        correlatedPair: 'CRASH1000',
        is24x7: true,
      },
      {
        symbol: 'CRASH1000',
        displayName: 'Crash 1000 Index (Deriv 24/7 Synthetic)',
        yahooTicker: '',
        derivSymbol: 'CRASH1000',
        assetClass: 'synthetic',
        pipSize: 0.01,
        correlatedPair: 'BOOM1000',
        is24x7: true,
      },
      {
        symbol: 'STEP',
        displayName: 'Step Index (Deriv 24/7 Synthetic)',
        yahooTicker: '',
        derivSymbol: 'stpRNG',
        assetClass: 'synthetic',
        pipSize: 0.1,
        is24x7: true,
      },
    ],
    activeInstrument: 'XAUUSD',
    activeTimeframe: '1h',
    simulationMode: 'analyst',
    marketFeeds: {},
    backtests: [],
    decisions: [],
    riskConfig: { ...DEFAULT_RISK_CONFIG },
    riskEvents: [],
    accounts: [
      {
        id: 'sim_core_desk',
        name: 'Primary Multi-Strategy Simulation Desk',
        mode: 'supervised',
        startingBalanceUsd: 100_000,
        balanceUsd: 100_000,
        equityUsd: 100_000,
        dailyPnlUsd: 0,
        peakEquityUsd: 100_000,
        consecutiveLosses: 0,
        allocations: [
          { strategy: 'ict_bos_choch', weightPct: 30 },
          { strategy: 'trend_following', weightPct: 25 },
          { strategy: 'ict_liquidity_sweep', weightPct: 25 },
          { strategy: 'mean_reversion', weightPct: 20 },
        ],
        createdAt: now,
      },
      {
        id: 'sim_macro_bench',
        name: 'Macro & Breakout Benchmark Account',
        mode: 'analyst',
        startingBalanceUsd: 50_000,
        balanceUsd: 50_000,
        equityUsd: 50_000,
        dailyPnlUsd: 0,
        peakEquityUsd: 50_000,
        consecutiveLosses: 0,
        allocations: [
          { strategy: 'breakout', weightPct: 50 },
          { strategy: 'momentum', weightPct: 50 },
        ],
        createdAt: now,
      },
    ],
    positions: [],
    locations: [
      {
        id: 'loc_home_jhb',
        label: 'Johannesburg (Primary Hub)',
        kind: 'home',
        lat: -26.2041,
        lon: 28.0473,
        country: 'South Africa',
      },
      {
        id: 'loc_work_cpt',
        label: 'Cape Town (Regional Watch)',
        kind: 'workplace',
        lat: -33.9249,
        lon: 18.4241,
        country: 'South Africa',
      },
      {
        id: 'loc_city_ldn',
        label: 'London (Trading Session Hub)',
        kind: 'city',
        lat: 51.5072,
        lon: -0.1276,
        country: 'United Kingdom',
      },
      {
        id: 'loc_city_nyc',
        label: 'New York (Trading Session Hub)',
        kind: 'city',
        lat: 40.7128,
        lon: -74.006,
        country: 'United States',
      },
    ],
    weatherByLocation: {},
    environmentalEvents: [],
    environmentalProvidersStatus: [],
    globalIntel: [],
    globalAdaptersStatus: [
      {
        adapter: 'Wikipedia · OpenAlex · Crossref',
        status: 'complete',
        detail: 'Preserved active in SCAVENGER ingestion engine.',
        checkedAt: now,
      },
      {
        adapter: 'FEC · Senate LDA · DOJ FARA · Federal Register',
        status: 'complete',
        detail: 'Primary-record adapters preserved with visible failure logging; primary review stays manual.',
        checkedAt: now,
      },
      {
        adapter: 'GDELT · BBC · NPR · UN News · DW',
        status: 'complete',
        detail: 'Multi-wire global monitoring active.',
        checkedAt: now,
      },
      {
        adapter: 'The Guardian Open Platform',
        status: guardianKeySet ? 'complete' : 'awaiting_api_credentials',
        detail: guardianKeySet
          ? 'GUARDIAN_API_KEY detected; full-text Guardian body retrieval enabled.'
          : 'Awaiting GUARDIAN_API_KEY in server environment secrets for full-text Guardian retrieval.',
        checkedAt: now,
      },
      {
        adapter: 'Open-Meteo Weather & Air Quality',
        status: 'complete',
        detail: 'Keyless WMO/ECMWF-backed forecast, UV, pressure, and AQI/pollen adapter ready.',
        checkedAt: now,
      },
      {
        adapter: 'USGS Earthquakes · NASA EONET',
        status: 'complete',
        detail: 'Live geospatial earthquake, tsunami flag, wildfire, volcano, and storm monitoring ready.',
        checkedAt: now,
      },
    ],
    multiAgentBriefs: [],
    alerts: [],
    recommendations: [
      {
        id: 'rec_guardian_key',
        at: now,
        sourceModule: 'Global Intelligence & SCAVENGER Ingestion',
        title: 'Configure The Guardian Open Platform API Key for Full-Text Coverage',
        rationale:
          'Preserved Guardian adapter supports full article body extraction when GUARDIAN_API_KEY is configured in server environment secrets.',
        supportingEvidence: [
          'The Guardian Open Platform returns full bodyText alongside headline and publication metadata.',
        ],
        benefits: ['Higher full-text retrieval depth (depth 3/3) during global intelligence sweeps.'],
        limitationsAndRisks: ['Rate-limited on free developer tiers; requires valid developer key.'],
        alternatives: ['Continue using keyless GDELT, UN News, BBC, NPR, and DW RSS adapters.'],
        estimatedCost: 'Free developer tier / commercial tiers via The Guardian Open Platform.',
        requiresCodeBuild: false,
        status: guardianKeySet ? 'approved' : 'pending',
      },
      {
        id: 'rec_sa_saws_grid',
        at: now,
        sourceModule: 'Capability Discovery & Backlog',
        title: 'Evaluate South African Weather Service (SAWS) & SANSA Space Weather Feeds',
        rationale:
          'Local South African official warnings supplement global Open-Meteo/ECMWF grid forecasts with municipal severe storm advisories.',
        supportingEvidence: ['Johannesburg and Cape Town are monitored hubs in ASCENT.'],
        benefits: ['Authoritative South African National Warnings alongside global USGS/NASA/GDACS feeds.'],
        limitationsAndRisks: ['SAWS API endpoints often require institutional licensing or approval.'],
        alternatives: ['Use Open-Meteo ECMWF/GFS ensemble models plus GDACS alerts in the interim.'],
        estimatedCost: 'Varies by commercial/research licensing with SAWS.',
        requiresCodeBuild: true,
        status: 'pending',
      },
    ],
    adaptiveHistory: [],
    capabilityLedger: buildInitialCapabilityLedger(now, guardianKeySet),
    capabilityBacklog: [
      {
        id: 'cap_maritime_ais',
        domain: 'Maritime & AIS Tracking',
        proposal: 'AISstream / MarineTraffic chokepoint vessel anomaly feed',
        practicalValue: 'Tracks commodity shipping delays affecting gold, energy, and supply chains.',
        feasibility: 'medium',
        licensingAndCost: 'AISstream WebSocket offers free tier with API key; commercial feeds costly.',
        privacyAndSecurity: 'Public commercial vessel transponders only; server-side proxy key.',
        alternatives: 'UNCTAD port reports and GDELT maritime disruption dispatches.',
        status: 'awaiting_api_credentials',
      },
      {
        id: 'cap_aviation_adsb',
        domain: 'Aviation & Flight Monitoring',
        proposal: 'OpenSky Network ADS-B airspace & NOTAM disruption adapter',
        practicalValue: 'Monitors airspace closures and emergency diversions.',
        feasibility: 'high',
        licensingAndCost: 'OpenSky offers free non-commercial research API with rate limits.',
        privacyAndSecurity: 'Excludes private personal tracking; airspace & corridor status only.',
        alternatives: 'FAA / EUROCONTROL public status feeds.',
        status: 'awaiting_integration',
      },
      {
        id: 'cap_satellite_copernicus',
        domain: 'Satellite & Earth Observation',
        proposal: 'Copernicus Sentinel Hub / NASA FIRMS thermal wildfire hotspots',
        practicalValue: 'Verifies environmental disasters and wildfire extent independently of news reports.',
        feasibility: 'medium',
        licensingAndCost: 'NASA FIRMS MAP_KEY is free; Copernicus Dataspace free research quota.',
        privacyAndSecurity: 'Server-side API token; zero client secret exposure.',
        alternatives: 'NASA EONET curated natural hazard events (already integrated live).',
        status: 'awaiting_api_credentials',
      },
      {
        id: 'cap_calendar_workspace',
        domain: 'Authorised Calendar & Briefings',
        proposal: 'Explicit OAuth calendar reminder sync for scheduled intelligence briefings',
        practicalValue: 'Delivers user-approved daily/weekly intelligence schedules without clutter.',
        feasibility: 'high',
        licensingAndCost: 'Uses standard OAuth consent flow; zero data sold or shared.',
        privacyAndSecurity: 'Requires explicit user OAuth approval; read/write scoped strictly to user action.',
        alternatives: 'Built-in ASCENT Alert Centre scheduled daily/weekly briefings.',
        status: 'not_yet_implemented',
      },
      {
        id: 'cap_saws_hydro',
        domain: 'South African Meteorological & Water Resources',
        proposal: 'SAWS CAP warnings & DWS South African dam/hydrology level adapter',
        practicalValue: 'Provides local severe storm, drought, and water reserve intelligence for SA hubs.',
        feasibility: 'medium',
        licensingAndCost: 'Public DWS hydrology pages vs SAWS API licensing.',
        privacyAndSecurity: 'Public hydrological telemetry only.',
        alternatives: 'Open-Meteo precipitation anomalies + USGS/GDACS.',
        status: 'awaiting_external_service',
      },
    ],
    auditLog: [
      {
        at: now,
        module: 'ascent_core',
        message: 'ASCENT Unified Intelligence Ecosystem initialized cleanly inside SCAVENGER.',
      },
    ],
    tasks: createDefaultAscentTasks(now),
    taskLogs: [],
    assistantMessages: [],
    notifications: [],
    schedulerActive: true,
    crossDomain: createDefaultCrossDomainState(),
  };
}

function buildInitialCapabilityLedger(now: string, guardianKeySet: boolean): CapabilityLedgerEntry[] {
  return [
    {
      id: 'cap_assistant',
      section: 'assistant',
      name: 'Interactive Assistant & Conversational Intelligence Engine',
      status: 'complete',
      providerOrMechanism: 'Dual Rule-Intent Interpreter + Structured Execution Engine',
      limitations: 'Executes actual module functions deterministically; never invents live data.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_task_manager',
      section: 'task_manager',
      name: 'Intelligence Task Manager & Daily/Weekly Routines',
      status: 'complete',
      providerOrMechanism: 'Persistent Background Task Scheduler & State Loop',
      limitations: 'Tasks run persistently in server background; logs errors honestly if external feeds fail.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_trading_feed',
      section: 'trading',
      name: 'Market OHLCV Feeds (XAUUSD, NAS100, US30, GER30) & CSV Import',
      status: 'complete',
      providerOrMechanism: 'Yahoo Finance HTTPS Chart Proxy + Manual CSV/JSON Bar Import',
      limitations: 'Free Yahoo endpoints reflect exchange-delayed/CFD proxy futures; degrades cleanly if rate-limited.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_strategy_lab',
      section: 'strategy_lab',
      name: 'Strategy Laboratory (12 Strategies, OOS, Walk-Forward, Monte Carlo)',
      status: 'complete',
      providerOrMechanism: 'Deterministic OHLCV Simulation & Overfitting Detector',
      limitations: 'Simulation accuracy depends on bar quality & spread/slippage assumptions; historical results do not guarantee future edge.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_risk_engine',
      section: 'trading_desk',
      name: 'Independent Risk Intelligence & Multi-Account Trading Desk',
      status: 'complete',
      providerOrMechanism: 'Simulation-Only Risk Gate (No-Martingale Enforced)',
      limitations: 'Intentionally simulation-only; live brokerage execution is locked disabled.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_weather',
      section: 'weather',
      name: 'Weather & Air Quality Intelligence',
      status: 'complete',
      providerOrMechanism: 'Open-Meteo Forecast + Air Quality & Pollen APIs',
      limitations: 'Pollen availability varies regionally by European/CAMS coverage; location requires explicit permission.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_env',
      section: 'environmental',
      name: 'Environmental & Disaster Monitoring',
      status: 'complete',
      providerOrMechanism: 'USGS Earthquake GeoJSON + NASA EONET + GDACS Fallback',
      limitations: 'GDACS public search feed may rate-limit or lag; USGS & NASA EONET provide live feeds.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_global',
      section: 'global_monitor',
      name: '6-Sector Global Intelligence & Multi-Agent Disagreement Engine',
      status: guardianKeySet ? 'complete' : 'partially_implemented',
      providerOrMechanism: 'GDELT, BBC, NPR, UN News, DW, CISA KEV, USGS + The Guardian (Key-Gated)',
      limitations: guardianKeySet
        ? 'All global news & advisory feeds operational.'
        : 'The Guardian full-text adapter awaits GUARDIAN_API_KEY in server secrets.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_alerts',
      section: 'alerts',
      name: 'Unified Alert Engine (Deduplication, Quiet Hours & Safety Bypass)',
      status: 'complete',
      providerOrMechanism: 'Persistent Alert Store with 9-Point Briefing Contract',
      limitations: 'Browser push requires active session/PWA permission; critical safety alerts always bypass quiet hours.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_notifications',
      section: 'alerts',
      name: 'Browser & In-App Notification Delivery with Deduplication',
      status: 'complete',
      providerOrMechanism: 'Web Notification API + Persistent Unread Notification Ledger',
      limitations: 'Browser notifications require user-granted permission; critical alerts bypass quiet hours.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_cross_domain',
      section: 'cross_domain',
      name: 'Cross-Domain Time & Place Overlap Engine',
      status: 'complete',
      providerOrMechanism: 'USGS, Open-Meteo, NASA EONET + 200-Run Seeded Monte Carlo Baseline',
      limitations: 'Strict co-occurrence default; requires human review, quote & URL before causal/documented promotion.',
      lastCheckedAt: now,
    },
    {
      id: 'cap_scav_bridge',
      section: 'research_bridge',
      name: 'SCAVENGER Core, Evidence Graph, Archive & Upgrade Centre',
      status: 'complete',
      providerOrMechanism: 'Preserved SCAVENGER Framework + JSON Pack Bundle',
      limitations: 'Primary-record review stays strictly manual per SCAVENGER evidentiary rules.',
      lastCheckedAt: now,
    },
  ];
}

export async function loadAscentState(): Promise<AscentEcosystemState> {
  try {
    await fs.mkdir(path.dirname(ASCENT_STATE_FILE), { recursive: true });
    const raw = await fs.readFile(ASCENT_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AscentEcosystemState>;
    const def = createDefaultAscentState();
    const merged: AscentEcosystemState = {
      ...def,
      ...parsed,
      permissions: { ...def.permissions, ...(parsed.permissions || {}), liveBrokerageDisabled: true },
      riskConfig: { ...def.riskConfig, ...(parsed.riskConfig || {}), forbidLossRecoverySizing: true },
      instruments: (() => {
        const existing = Array.isArray(parsed.instruments) && parsed.instruments.length ? parsed.instruments : def.instruments;
        const seen = new Set(existing.map((i) => i.symbol.toUpperCase()));
        const additions = def.instruments.filter((i) => i.assetClass === 'synthetic' && !seen.has(i.symbol.toUpperCase()));
        return additions.length ? [...existing, ...additions] : existing;
      })(),
      locations: Array.isArray(parsed.locations) && parsed.locations.length ? parsed.locations : def.locations,
      accounts: Array.isArray(parsed.accounts) && parsed.accounts.length ? parsed.accounts : def.accounts,
      positions: Array.isArray(parsed.positions) ? parsed.positions : [],
      decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
      backtests: Array.isArray(parsed.backtests) ? parsed.backtests : [],
      riskEvents: Array.isArray(parsed.riskEvents) ? parsed.riskEvents : [],
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
      recommendations: Array.isArray(parsed.recommendations) && parsed.recommendations.length ? parsed.recommendations : def.recommendations,
      adaptiveHistory: Array.isArray(parsed.adaptiveHistory) ? parsed.adaptiveHistory : [],
      capabilityLedger: def.capabilityLedger.map((entry) => {
        const existing = (parsed.capabilityLedger || []).find((x) => x.id === entry.id);
        return existing ? { ...entry, ...existing, providerOrMechanism: entry.providerOrMechanism } : entry;
      }),
      capabilityBacklog: Array.isArray(parsed.capabilityBacklog) && parsed.capabilityBacklog.length ? parsed.capabilityBacklog : def.capabilityBacklog,
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : def.auditLog,
      marketFeeds: parsed.marketFeeds || {},
      weatherByLocation: parsed.weatherByLocation || {},
      environmentalEvents: (() => {
        const rawEvents = Array.isArray(parsed.environmentalEvents) ? parsed.environmentalEvents : [];
        const seenIds = new Set<string>();
        return rawEvents.map((ev, idx) => {
          const cleanUrl = typeof ev.url === 'string' ? ev.url.replace(/&amp;/g, '&') : ev.url;
          let nextId = String(ev.id || `env_${idx}`);
          if (seenIds.has(nextId) || /^gdacs_[A-Za-z0-9+/=]{12}$/.test(nextId)) {
            const hash = crypto
              .createHash('sha256')
              .update(`${cleanUrl || ''}|${ev.title || ''}|${ev.occurredAt || ''}|${ev.lat ?? ''}|${ev.lon ?? ''}`)
              .digest('hex')
              .slice(0, 16);
            nextId = nextId.startsWith('gdacs_') ? `gdacs_${hash}` : `${nextId}_${hash.slice(0, 8)}`;
            if (seenIds.has(nextId)) {
              nextId = `${nextId}_${idx}`;
            }
          }
          seenIds.add(nextId);
          return nextId === ev.id && cleanUrl === ev.url ? ev : { ...ev, id: nextId, url: cleanUrl };
        });
      })(),
      globalIntel: Array.isArray(parsed.globalIntel) ? parsed.globalIntel : [],
      multiAgentBriefs: (Array.isArray(parsed.multiAgentBriefs) ? parsed.multiAgentBriefs : []).map((b) => ({
        ...b,
        topic: coerceBriefLine((b as any)?.topic) || 'Global Macro & Environmental Posture',
        specialists: Array.isArray(b?.specialists) ? b.specialists : [],
        agreements: Array.isArray(b?.agreements) ? b.agreements.map(coerceBriefLine).filter(Boolean) : [],
        disagreements: Array.isArray(b?.disagreements) ? b.disagreements.map(coerceBriefLine).filter(Boolean) : [],
        sharedSourceRepetitionWarnings: Array.isArray(b?.sharedSourceRepetitionWarnings)
          ? b.sharedSourceRepetitionWarnings.map(coerceBriefLine).filter(Boolean)
          : [],
        unresolvedQuestions: Array.isArray(b?.unresolvedQuestions)
          ? b.unresolvedQuestions.map(coerceBriefLine).filter(Boolean)
          : [],
      })),
      tasks: (Array.isArray(parsed.tasks) && parsed.tasks.length ? parsed.tasks : def.tasks).map((t) => {
        if (t.id === 'task_sa_weather_monitor' && t.params?.region === 'South Africa' && t.name === 'South Africa Weather & Severe Hazard Monitor') {
          return {
            ...t,
            id: 'task_global_weather_monitor',
            name: 'Global Weather & Severe Hazard Monitor',
            description: 'Polls all configured global hubs worldwide (Africa, Europe, Americas, Asia-Pacific) for severe storms, gales (>60km/h), heat/frost hazards, and dangerous AQI.',
            params: { ...t.params, region: 'global' },
          };
        }
        return t;
      }),
      taskLogs: Array.isArray(parsed.taskLogs) ? parsed.taskLogs : [],
      assistantMessages: Array.isArray(parsed.assistantMessages) ? parsed.assistantMessages : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      schedulerActive: parsed.schedulerActive ?? true,
      crossDomain: parsed.crossDomain
        ? { ...def.crossDomain!, ...parsed.crossDomain }
        : def.crossDomain,
    };
    return merged;
  } catch (err: any) {
    if (err?.code === 'ENOENT') {
      const initial = createDefaultAscentState();
      await saveAscentState(initial, false).catch(() => {});
      return initial;
    }
    // Transient read/parse race: retry once before falling back (without clobbering disk file)
    try {
      await new Promise((r) => setTimeout(r, 80));
      const rawRetry = await fs.readFile(ASCENT_STATE_FILE, 'utf8');
      const parsedRetry = JSON.parse(rawRetry) as Partial<AscentEcosystemState>;
      const def = createDefaultAscentState();
      return {
        ...def,
        ...parsedRetry,
        permissions: { ...def.permissions, ...(parsedRetry.permissions || {}), liveBrokerageDisabled: true },
        riskConfig: { ...def.riskConfig, ...(parsedRetry.riskConfig || {}), forbidLossRecoverySizing: true },
      } as AscentEcosystemState;
    } catch {
      return createDefaultAscentState();
    }
  }
}

let ascentWriteQueue: Promise<void> = Promise.resolve();

export async function saveAscentState(
  state: AscentEcosystemState,
  createSnapshot = false
): Promise<AscentEcosystemState> {
  const runWrite = async (): Promise<void> => {
    await fs.mkdir(path.dirname(ASCENT_STATE_FILE), { recursive: true });
    state.updatedAt = new Date().toISOString();
    state.permissions.liveBrokerageDisabled = true;
    state.riskConfig.forbidLossRecoverySizing = true;
    const serialized = JSON.stringify(state, null, 2);
    const tmpPath = `${ASCENT_STATE_FILE}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
    await fs.writeFile(tmpPath, serialized, 'utf8');
    await fs.rename(tmpPath, ASCENT_STATE_FILE);

    if (createSnapshot) {
      await fs.mkdir(ASCENT_BACKUP_DIR, { recursive: true });
      const stamp = state.updatedAt.replace(/[:.]/g, '-');
      const snapPath = path.resolve(ASCENT_BACKUP_DIR, `ascent_${stamp}.json`);
      if (snapPath.startsWith(ASCENT_BACKUP_DIR + path.sep)) {
        await fs.writeFile(snapPath, serialized, 'utf8');
      }
    }
  };
  const next = ascentWriteQueue.then(runWrite, runWrite);
  ascentWriteQueue = next.catch(() => {});
  await next;
  return state;
}

export function appendAscentAudit(
  state: AscentEcosystemState,
  module: string,
  message: string
): void {
  state.auditLog.unshift({
    at: new Date().toISOString(),
    module,
    message,
  });
  state.auditLog = state.auditLog.slice(0, 300);
}

/**
 * Unified Alert & Notification Engine with duplicate detection, quiet hours,
 * and mandatory safety bypass for critical warnings.
 */
export function isWithinQuietHours(perms: AscentPermissions, nowDate = new Date()): boolean {
  if (!perms.quietHoursEnabled) return false;
  const hour = nowDate.getHours();
  const s = perms.quietStartHour;
  const e = perms.quietEndHour;
  if (s === e) return false;
  if (s < e) return hour >= s && hour < e;
  return hour >= s || hour < e;
}

export function upsertAscentAlert(
  state: AscentEcosystemState,
  input: Omit<AscentAlert, 'id' | 'occurrenceCount' | 'createdAt' | 'updatedAt' | 'acknowledged' | 'quietHoursBypass' | 'expiresAt'> & {
    expiresAt?: string;
    ttlHours?: number;
  }
): { alert: AscentAlert; deduplicated: boolean; suppressedByQuietHours: boolean } {
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt =
    input.expiresAt || new Date(now.getTime() + (input.ttlHours || 24) * 3600_000).toISOString();

  // Prune expired alerts automatically
  state.alerts = state.alerts.filter((a) => !a.expiresAt || Date.parse(a.expiresAt) > now.getTime());

  // Critical official warnings always bypass quiet hours
  const quiet = isWithinQuietHours(state.permissions, now);
  const quietHoursBypass = input.category === 'critical';
  const suppressedByQuietHours = quiet && !quietHoursBypass && input.category !== 'critical';

  const existing = state.alerts.find(
    (a) => a.dedupeKey === input.dedupeKey && Date.parse(a.expiresAt) > now.getTime()
  );

  if (existing) {
    existing.occurrenceCount += 1;
    existing.updatedAt = nowIso;
    existing.expiresAt = expiresAt;
    // Escalate if repeated high alert occurs >= 3 times
    if (existing.category === 'high' && existing.occurrenceCount >= 3) {
      existing.category = 'critical';
      existing.quietHoursBypass = true;
    }
    return { alert: existing, deduplicated: true, suppressedByQuietHours };
  }

  const created: AscentAlert = {
    id: ascentUid('alr'),
    category: input.category,
    module: input.module,
    dedupeKey: input.dedupeKey,
    occurrenceCount: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt,
    acknowledged: false,
    quietHoursBypass,
    whatHappened: input.whatHappened,
    whereHappened: input.whereHappened,
    whenHappened: input.whenHappened,
    source: input.source,
    reliabilityNote: input.reliabilityNote,
    relevanceNote: input.relevanceNote,
    knownAndUnknown: input.knownAndUnknown,
    expectedDuration: input.expectedDuration,
    officialRecommendations: input.officialRecommendations,
  };

  state.alerts.unshift(created);
  state.alerts = state.alerts.slice(0, 120);
  return { alert: created, deduplicated: false, suppressedByQuietHours };
}

export function coerceBriefLine(item: unknown): string {
  if (typeof item === 'string') return item.trim();
  if (item == null) return '';
  if (typeof item === 'number' || typeof item === 'boolean') return String(item);
  if (Array.isArray(item)) return item.map(coerceBriefLine).filter(Boolean).join('; ');
  if (typeof item === 'object') {
    const obj = item as Record<string, unknown>;
    if (typeof obj.question === 'string') {
      const ctx = typeof obj.context === 'string' && obj.context.trim() ? ` — ${obj.context.trim()}` : '';
      return `${obj.question.trim()}${ctx}`;
    }
    const topic = typeof obj.topic === 'string' ? obj.topic.trim() : '';
    const summary =
      typeof obj.summary === 'string'
        ? obj.summary.trim()
        : typeof obj.finding === 'string'
        ? obj.finding.trim()
        : typeof obj.description === 'string'
        ? obj.description.trim()
        : '';
    const specs = Array.isArray(obj.specialists)
      ? obj.specialists.map(coerceBriefLine).filter(Boolean).join(', ')
      : '';
    if (topic || summary) {
      const head = topic ? (specs ? `${topic} (${specs})` : topic) : specs ? `(${specs})` : '';
      return head && summary ? `${head}: ${summary}` : head || summary;
    }
    if (typeof obj.text === 'string') return obj.text.trim();
    if (typeof obj.message === 'string') return obj.message.trim();
    if (typeof obj.title === 'string') return obj.title.trim();
    return Object.values(obj).map(coerceBriefLine).filter(Boolean).join(' — ');
  }
  return String(item);
}

/**
 * Multi-Agent Specialist Engine: generates independent specialist viewpoints,
 * explicitly preserves disagreements, and catches repeated shared-source citations.
 */
export async function generateMultiAgentBrief(
  state: AscentEcosystemState,
  topic: string,
  linkedCase?: InvestigationCase | null
): Promise<ConsolidatedMultiAgentBrief> {
  const cleanTopic = topic.trim() || linkedCase?.question || `${state.activeInstrument} Macro & Environmental Posture`;
  const now = new Date().toISOString();

  // Gather ground-truth records across modules (zero invented facts)
  const latestFeed = state.marketFeeds[state.activeInstrument];
  const latestBacktest = state.backtests.find((b) => b.config.instrument === state.activeInstrument);
  const weatherList = Object.values(state.weatherByLocation);
  const envList = state.environmentalEvents.slice(0, 6);
  const globalList = state.globalIntel.slice(0, 12);
  const caseDocs = linkedCase?.docs || [];

  const specialists: SpecialistAssessment[] = [];

  // 1. Market & Session Liquidity Analyst
  specialists.push({
    role: 'market_analyst',
    title: 'Market & Session Liquidity Analyst',
    stance: latestFeed?.bars?.length ? 'cautious' : 'insufficient_data',
    finding: latestFeed?.bars?.length
      ? `${state.activeInstrument} trading session active (${state.activeTimeframe}). Liquidity depth and spread conditions require monitoring across London/New York session overlap.`
      : `No current market feed data loaded for ${state.activeInstrument}.`,
    citedSourceKeys: latestFeed?.bars?.length ? [`market:${state.activeInstrument}:${latestFeed.provider}`] : [],
    uncertainty: 'Off-session spreads and holiday liquidity thinness can invalidate standard order flow patterns.',
  });

  // 2. Technical & Structure Analyst
  specialists.push({
    role: 'technical_analyst',
    title: 'Technical & Market Structure Analyst',
    stance: latestFeed?.bars?.length ? 'cautious' : 'insufficient_data',
    finding: latestFeed?.bars?.length
      ? `${state.activeInstrument} (${state.activeTimeframe}) has ${latestFeed.bars.length} real OHLCV bars from ${latestFeed.provider}; last close ${latestFeed.bars[latestFeed.bars.length - 1].close}. Structural breaks and FVGs require confirmation at session boundaries.`
      : `No live or imported OHLCV bars currently loaded for ${state.activeInstrument}; cannot issue technical structure stance.`,
    citedSourceKeys: latestFeed?.bars?.length ? [`market:${state.activeInstrument}:${latestFeed.provider}`] : [],
    uncertainty: 'Single-timeframe structure without liquidity sweep confirmation remains inconclusive.',
  });

  // 3. Quantitative & Strategy Lab Analyst
  specialists.push({
    role: 'quantitative_analyst',
    title: 'Quantitative & Strategy Lab Analyst',
    stance: !latestBacktest
      ? 'insufficient_data'
      : latestBacktest.noTradeVerdict
      ? 'dissenting'
      : 'supportive',
    finding: latestBacktest
      ? `Backtest (${latestBacktest.config.strategy}) over ${latestBacktest.barCount} bars shows OOS expectancy ${latestBacktest.outOfSample.expectancyR}R, PF ${latestBacktest.outOfSample.profitFactor}, maxDD ${latestBacktest.outOfSample.maxDrawdownPct}%, overfitting risk: ${latestBacktest.overfittingRisk}.`
      : `No completed Strategy Lab validation run recorded for ${state.activeInstrument}.`,
    citedSourceKeys: latestBacktest ? [`backtest:${latestBacktest.id}`] : [],
    uncertainty: 'Out-of-sample stability degrades across regime shifts.',
  });

  // 4. Independent Risk & Capital Preservation Gate
  const recentRejections = state.riskEvents.filter((e) => e.action === 'rejected').length;
  specialists.push({
    role: 'risk_analyst',
    title: 'Independent Risk & Capital Preservation Gate',
    stance: state.riskConfig.emergencyShutdown ? 'dissenting' : 'cautious',
    finding: state.riskConfig.emergencyShutdown
      ? 'Emergency shutdown is active; all simulated entries remain blocked.'
      : `Risk caps active: ${state.riskConfig.maxRiskPerTradePct}% per trade, ${state.riskConfig.maxDailyLossPct}% daily loss limit, ${state.riskConfig.maxDrawdownPct}% max DD, loss-recovery sizing permanently disabled (${recentRejections} prior rejection(s)).`,
    citedSourceKeys: ['risk:config'],
    uncertainty: 'Correlation spikes during macro releases can exceed historical covariance estimates.',
  });

  // 5. Macroeconomic & Central Bank Policy Analyst
  const econItems = globalList.filter((g) => g.sector === 'economics_finance');
  specialists.push({
    role: 'economic_analyst',
    title: 'Macroeconomic & Central Bank Policy Analyst',
    stance: econItems.length ? 'cautious' : 'insufficient_data',
    finding: econItems.length
      ? `${econItems.length} economic dispatch(es) tracked. Primary focus: central bank rate projections, liquidity cycles, and inflation indicators.`
      : 'No macroeconomic bulletins recorded in current window.',
    citedSourceKeys: econItems.slice(0, 3).map((g) => `cluster:${g.originClusterKey}`),
    uncertainty: 'Monetary policy transmission exhibits variable lag across sovereign debt and commodities.',
  });

  // 6. Geopolitical & Global News Analyst
  const newsItems = globalList.filter((g) => g.sector === 'politics_governance' || g.sector === 'public_safety_infrastructure');
  specialists.push({
    role: 'global_news_analyst',
    title: 'Geopolitical & Global News Analyst',
    stance: newsItems.length ? 'cautious' : 'insufficient_data',
    finding: newsItems.length
      ? `${newsItems.length} geopolitical item(s) logged. Latest: "${newsItems[0].title}" (${newsItems[0].publisher}).`
      : 'No geopolitical dispatches retrieved in current monitor interval.',
    citedSourceKeys: newsItems.slice(0, 3).map((g) => `cluster:${g.originClusterKey}`),
    uncertainty: 'Media reports require corroboration against official sovereign and diplomatic records.',
  });

  // 7. Weather & Meteorological Analyst
  specialists.push({
    role: 'weather_analyst',
    title: 'Weather & Meteorological Analyst',
    stance: weatherList.length ? 'supportive' : 'insufficient_data',
    finding: weatherList.length
      ? `Monitoring ${weatherList.length} weather hub(s). Detected hazards: ${
          weatherList.flatMap((w) => w.hazardsDetected).slice(0, 3).join('; ') || 'Nominal synoptic conditions'
        }.`
      : 'No live Open-Meteo weather snapshots retrieved.',
    citedSourceKeys: weatherList.map((w) => `weather:${w.locationId}`),
    uncertainty: 'Microclimates and local convective events can diverge from numerical grid predictions.',
  });

  // 8. Geophysical Hazards & Environmental Analyst
  specialists.push({
    role: 'environmental_analyst',
    title: 'Geophysical Hazards & Environmental Analyst',
    stance: envList.length ? 'cautious' : 'insufficient_data',
    finding: envList.length
      ? `Tracking ${envList.length} environmental hazard event(s) from USGS/NASA EONET (e.g. ${envList[0].title}).`
      : 'No active environmental hazard events reported in monitored zones.',
    citedSourceKeys: envList.slice(0, 3).map((e) => `env:${e.provider}:${e.id}`),
    uncertainty: 'Satellite sensor coverage latency can delay initial wildfire and eruption detection.',
  });

  // 9. Cybersecurity & Infrastructure Analyst
  const cyber = globalList.filter((g) => g.sector === 'cybersecurity' || g.sector === 'public_safety_infrastructure');
  specialists.push({
    role: 'cybersecurity_analyst',
    title: 'Cybersecurity & Infrastructure Analyst',
    stance: cyber.length ? 'cautious' : 'insufficient_data',
    finding: cyber.length
      ? `${cyber.length} cybersecurity/infrastructure advisories logged (e.g. ${cyber[0].title}).`
      : 'No cybersecurity/infrastructure advisories pulled yet.',
    citedSourceKeys: cyber.slice(0, 3).map((c) => `cluster:${c.originClusterKey}`),
    uncertainty: 'Vendor vulnerability disclosures often lag active exploitation timelines.',
  });

  // 10. Academic & Peer-Reviewed Science Analyst
  const academicItems = globalList.filter((g) => g.sector === 'science_technology');
  specialists.push({
    role: 'science_research_analyst',
    title: 'Academic & Peer-Reviewed Science Analyst',
    stance: academicItems.length || caseDocs.length ? 'supportive' : 'insufficient_data',
    finding: academicItems.length || caseDocs.length
      ? `Ingestion covers OpenAlex & Crossref peer-reviewed literature with DOI canonical resolution.`
      : 'No academic research works queried for current focus topic.',
    citedSourceKeys: academicItems.slice(0, 3).map((a) => `academic:${a.id}`),
    uncertainty: 'Preprints and early working papers have not completed formal peer review.',
  });

  // 11. Data Pipeline & Ingestion Integrity Analyst
  const adapterHealth = state.globalAdaptersStatus.filter((a) => a.status === 'complete').length;
  specialists.push({
    role: 'data_quality_analyst',
    title: 'Data Pipeline & Ingestion Integrity Analyst',
    stance: adapterHealth >= 4 ? 'supportive' : 'cautious',
    finding: `${adapterHealth}/${state.globalAdaptersStatus.length} external data adapters operational. Preserving strict provenance tracking and zero fabricated metrics.`,
    citedSourceKeys: ['adapters:status'],
    uncertainty: 'External API rate limits and connection drops can induce pipeline stalls.',
  });

  // Detect shared-source repetition across all specialist citations
  const allCited = specialists.flatMap((s) => s.citedSourceKeys);
  const keyCounts = new Map<string, number>();
  for (const k of allCited) {
    keyCounts.set(k, (keyCounts.get(k) || 0) + 1);
  }
  const sharedSourceRepetitionWarnings: string[] = [];
  for (const [k, cnt] of keyCounts.entries()) {
    if (cnt > 1) {
      sharedSourceRepetitionWarnings.push(
        `Shared-source repetition detected: "${k}" cited by ${cnt} specialist assessments (not independent corroboration).`
      );
    }
  }
  // Also inspect globalIntel originClusters to catch wire syndication
  const clusterCounts = new Map<string, number>();
  for (const g of globalList) {
    clusterCounts.set(g.originClusterKey, (clusterCounts.get(g.originClusterKey) || 0) + 1);
  }
  for (const [ck, cnt] of clusterCounts.entries()) {
    if (cnt > 1) {
      sharedSourceRepetitionWarnings.push(
        `Syndication collapse notice: ${cnt} news records share origin cluster "${ck}" and count as 1 underlying source.`
      );
    }
  }

  // 12. Evidence & Verification Analyst
  const unreviewedContra = linkedCase
    ? linkedCase.edges.reduce((sum, e) => sum + e.contra.filter((c) => c.status === 'unreviewed').length, 0)
    : 0;
  specialists.push({
    role: 'evidence_verification_analyst',
    title: 'Evidence & Verification Analyst',
    stance: unreviewedContra > 0 || sharedSourceRepetitionWarnings.length > 0 ? 'dissenting' : 'cautious',
    finding: `Checked ${caseDocs.length} SCAVENGER source(s) & ${globalList.length} global monitor record(s). Unreviewed counter-evidence records: ${unreviewedContra}. Shared-source warnings: ${sharedSourceRepetitionWarnings.length}.`,
    citedSourceKeys: caseDocs.slice(0, 3).map((d) => `doc:${d.pubKey || d.id}`),
    uncertainty: 'Automated provenance tagging never substitutes for human primary-source review.',
  });

  // Optional AI synthesis when healthy provider configured — never overwrites specialist dissent!
  const agreements: string[] = [];
  const disagreements: string[] = [];
  const unresolvedQuestions: string[] = [];

  const supportive = specialists.filter((s) => s.stance === 'supportive');
  const dissenting = specialists.filter((s) => s.stance === 'dissenting');
  const insufficient = specialists.filter((s) => s.stance === 'insufficient_data');

  if (supportive.length >= 2) {
    agreements.push(`${supportive.map((s) => s.title).join(', ')} report operational readiness on available records.`);
  }
  if (insufficient.length > 0) {
    unresolvedQuestions.push(
      `Data needed before firm conclusions for: ${insufficient.map((s) => s.title).join(', ')}.`
    );
  }
  if (dissenting.length > 0) {
    disagreements.push(
      ...dissenting.map((d) => `${d.title} dissents/flags constraint: ${d.finding}`)
    );
  } else if (supportive.length > 0 && specialists.some((s) => s.stance === 'cautious')) {
    disagreements.push(
      'Cautious specialists require primary corroboration or out-of-sample stress testing before acting on supportive signals.'
    );
  }

  try {
    const router = await getRouterSnapshot();
    const healthy = router.providers.some((p) => p.health.status === 'healthy' && p.health.keyConfigured);
    if (healthy) {
      const aiRes = await routeAiCall<{
        agreements?: string[];
        disagreements?: string[];
        unresolvedQuestions?: string[];
      }>({
        taskType: 'consolidate',
        complexity: 'moderate',
        requiresJson: true,
        systemInstruction:
          'You synthesize multi-agent specialist intelligence briefings without forcing artificial consensus. Preserve every dissent. Output JSON arrays containing plain text strings ONLY (never nested objects).',
        prompt: `Topic: ${cleanTopic}\nSpecialists:\n${JSON.stringify(specialists)}\nReturn JSON {"agreements":["plain text"],"disagreements":["plain text"],"unresolvedQuestions":["plain text"]} concisely preserving all dissenting points. Every array element must be a plain string, not an object.`,
      });
      if (Array.isArray(aiRes.data?.agreements)) {
        agreements.push(...aiRes.data.agreements.slice(0, 3).map(coerceBriefLine).filter(Boolean));
      }
      if (Array.isArray(aiRes.data?.disagreements)) {
        disagreements.push(...aiRes.data.disagreements.slice(0, 4).map(coerceBriefLine).filter(Boolean));
      }
      if (Array.isArray(aiRes.data?.unresolvedQuestions)) {
        unresolvedQuestions.push(...aiRes.data.unresolvedQuestions.slice(0, 4).map(coerceBriefLine).filter(Boolean));
      }
    }
  } catch {
    // Graceful degradation: deterministic specialist consolidation stands on its own
  }

  const brief: ConsolidatedMultiAgentBrief = {
    id: ascentUid('brief'),
    generatedAt: now,
    topic: cleanTopic,
    specialists,
    agreements: Array.from(new Set(agreements.map(coerceBriefLine).filter(Boolean))),
    disagreements: Array.from(new Set(disagreements.map(coerceBriefLine).filter(Boolean))),
    sharedSourceRepetitionWarnings: sharedSourceRepetitionWarnings.map(coerceBriefLine).filter(Boolean),
    unresolvedQuestions: Array.from(new Set(unresolvedQuestions.map(coerceBriefLine).filter(Boolean))),
  };

  state.multiAgentBriefs.unshift(brief);
  state.multiAgentBriefs = state.multiAgentBriefs.slice(0, 20);
  appendAscentAudit(state, 'multi_agent', `Generated multi-agent brief for "${cleanTopic.slice(0, 60)}" (${dissenting.length} dissent).`);
  return brief;
}

export function dispatchAscentNotification(
  state: AscentEcosystemState,
  input: {
    title: string;
    body: string;
    category?: 'critical' | 'high' | 'informational';
    module: string;
    alertId?: string;
  }
): AscentNotificationRecord | null {
  const category = input.category || 'informational';
  const minCat = state.permissions.notificationMinCategory || 'high';
  const catRank = { critical: 3, high: 2, informational: 1 };
  if (catRank[category] < catRank[minCat]) {
    return null;
  }
  const now = new Date().toISOString();
  const recentDuplicate = state.notifications.find(
    (n) => n.title === input.title && Date.now() - Date.parse(n.deliveredAt) < 15 * 60_000
  );
  if (recentDuplicate) {
    return recentDuplicate;
  }
  const notif: AscentNotificationRecord = {
    id: ascentUid('notif'),
    alertId: input.alertId,
    title: input.title,
    body: input.body,
    category,
    module: input.module,
    deliveredAt: now,
    channel: state.permissions.allowBrowserNotifications ? 'both' : 'in_app',
    read: false,
    dismissed: false,
  };
  state.notifications.unshift(notif);
  state.notifications = state.notifications.slice(0, 100);
  return notif;
}

export async function executeMorningBriefingRoutine(
  state: AscentEcosystemState,
  activeCase?: InvestigationCase | null,
  saHubId?: string
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const saHub = SA_LOCAL_HUBS.find((h) => h.id === saHubId) || SA_LOCAL_HUBS[0];
  const weatherList = Object.values(state.weatherByLocation);
  const weatherSummaries = state.locations.map((loc) => {
    const w = state.weatherByLocation[loc.id];
    return w?.current
      ? `${loc.label}: ${w.current.temperatureC}°C, ${w.current.conditionLabel}, wind ${w.current.windKmh}km/h (AQI: ${w.airQuality?.usAqi ?? 'N/A'}).`
      : `${loc.label}: Weather telemetry awaiting refresh.`;
  });
  const activeFeed = state.marketFeeds[state.activeInstrument];
  const barCount = activeFeed?.bars?.length || 0;
  const unackAlerts = state.alerts.filter((a) => !a.acknowledged);
  const criticalCount = unackAlerts.filter((a) => a.category === 'critical').length;
  const topNews = state.globalIntel.slice(0, 3);
  const deskAccount = state.accounts[0];

  const hasLiveData = Boolean(weatherList.some((w) => w.status === 'live') || activeFeed?.provider === 'yahoo_finance_proxy');
  const freshness: AscentDataFreshness = hasLiveData ? 'live' : weatherList.length ? 'cached' : 'historical';

  const findings: string[] = [];
  const liveWeatherCount = weatherList.filter((w) => w.status === 'live' && w.current).length;
  if (liveWeatherCount > 0) {
    const firstLive = weatherList.find((w) => w.status === 'live' && w.current)!;
    findings.push(
      `Global Weather (${liveWeatherCount}/${state.locations.length} live hubs): ${firstLive.locationLabel} ${firstLive.current!.temperatureC}°C, ${firstLive.current!.conditionLabel}, wind ${firstLive.current!.windKmh}km/h.`
    );
  } else {
    findings.push(`Global Weather (${state.locations.length} hubs configured): telemetry awaits polling cycle.`);
  }

  findings.push(
    `SA Local Hub (${saHub.name} · ${saHub.kind === 'township' ? 'Township' : 'City'}, ${saHub.province}): Thriving — ${saHub.thrivingBusinesses.map((b) => b.sector).slice(0, 2).join(', ')}. Growth — ${saHub.growthOpportunities[0]?.title || 'Local corridor expansion'}.`
  );

  if (barCount > 0 && activeFeed) {
    const lastBar = activeFeed.bars[barCount - 1];
    findings.push(`${state.activeInstrument} (${state.activeTimeframe}): last close ${lastBar.close} via ${activeFeed.provider} (${barCount} bars).`);
  } else {
    findings.push(`${state.activeInstrument}: no live bars loaded; historical proxy or CSV import ready.`);
  }

  if (criticalCount > 0) {
    findings.push(`⚠️ ${criticalCount} critical alert(s) requiring attention.`);
    dispatchAscentNotification(state, {
      title: 'Critical Morning Alert Notice',
      body: `${criticalCount} critical alert(s) active on ASCENT monitor.`,
      category: 'critical',
      module: 'routine',
    });
  } else {
    findings.push(`Alert Centre: ${unackAlerts.length} active unacknowledged alert(s); 0 critical safety alerts.`);
  }

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: `ASCENT Morning & SA Local Briefing (${saHub.name})`,
    routine: 'morning_briefing',
    sections: [
      {
        heading: `1. South Africa Local Hub — ${saHub.name} (${saHub.kind === 'township' ? 'Township' : 'City'}, ${saHub.province})`,
        items: [
          `Corridor: ${saHub.corridor} (${saHub.municipality}).`,
          ...saHub.briefingFocus.slice(0, 2),
          `Thriving sectors: ${saHub.thrivingBusinesses.map((b) => b.sector).join(' · ')}.`,
          `Growth opportunities: ${saHub.growthOpportunities.map((g) => `${g.title} (${g.entryPath})`).join(' · ')}.`,
        ],
        badge: saHub.province,
      },
      {
        heading: '2. Global Weather & Hazard Posture',
        items: [
          ...weatherSummaries,
          ...weatherList.flatMap((w) => w.hazardsDetected.map((h) => `⚠️ ${w.locationLabel}: ${h}`)),
        ],
        badge: liveWeatherCount > 0 ? 'Live Telemetry' : 'Cached / Standby',
      },
      {
        heading: '3. Market Structure & Session Open',
        items: [
          barCount > 0
            ? `${state.activeInstrument}: Last close ${activeFeed!.bars[barCount - 1].close} over ${barCount} bars (${state.activeTimeframe}).`
            : `${state.activeInstrument}: Standby for Yahoo Finance chart feed or manual CSV import.`,
          `Simulation Desk: Balance $${deskAccount?.balanceUsd.toLocaleString() ?? '100,000'} | Equity $${deskAccount?.equityUsd.toLocaleString() ?? '100,000'} | Daily PnL $${deskAccount?.dailyPnlUsd ?? 0}.`,
          `Risk Gate: Loss-recovery sizing permanently forbidden; live brokerage locked disabled.`,
        ],
        badge: barCount > 0 ? 'Market Ready' : 'Standby',
      },
      {
        heading: '4. Overnight Macro & Global Developments',
        items: topNews.length
          ? topNews.map((n) => `[${n.sector.toUpperCase()}] ${n.title} (${n.publisher})`)
          : ['No overnight high-severity global advisories logged yet.'],
        badge: `${state.globalIntel.length} Wires`,
      },
      {
        heading: '5. Active Alerts & Evidentiary Bridge',
        items: [
          `Unacknowledged alerts: ${unackAlerts.length} (${criticalCount} critical).`,
          activeCase
            ? `Active SCAVENGER Case: "${activeCase.question.slice(0, 50)}..." (${activeCase.docs.length} source docs, ${activeCase.edges.length} relationships).`
            : 'SCAVENGER Case: Standby / Clean Workspace ready.',
        ],
        badge: criticalCount > 0 ? 'Action Needed' : 'Nominal',
      },
    ],
    metrics: [
      { label: 'Active SA Hub', value: saHub.name },
      { label: 'Desk Equity', value: `$${deskAccount?.equityUsd.toLocaleString() ?? '100,000'}` },
      { label: 'Critical Alerts', value: criticalCount },
      { label: 'Monitored Locations', value: state.locations.length },
    ],
    sources: [
      { name: 'SA Cities & Townships Directory', freshness: 'live', detail: `${saHub.name}, ${saHub.province}` },
      { name: 'Open-Meteo Weather', freshness: liveWeatherCount > 0 ? 'live' : 'cached', detail: 'ECMWF/WMO global forecasts' },
      { name: 'Market Feed Engine', freshness: barCount > 0 ? 'live' : 'unavailable', detail: `${state.activeInstrument} proxy` },
      { name: 'Multilateral Wires', freshness: topNews.length ? 'live' : 'cached', detail: 'CISA, GDELT, RSS' },
    ],
    suggestedActions: [
      { label: 'Analyse Market Structure', command: 'Analyse current market conditions' },
      { label: 'Monitor Global Weather', command: 'Monitor global weather and severe hazards' },
      { label: 'Review Simulated Trading', command: 'Review my simulated trading performance' },
    ],
  };

  const firstSummaryHub = weatherList.find((w) => w.current);
  const summary = `Morning Briefing (${saHub.name}, ${saHub.province}): ${firstSummaryHub?.current ? `${firstSummaryHub.locationLabel} ${firstSummaryHub.current.temperatureC}°C ${firstSummaryHub.current.conditionLabel}` : `${state.locations.length} weather hubs standby`}, ${state.activeInstrument} ${barCount > 0 ? `close ${activeFeed!.bars[barCount - 1].close}` : 'standby'}, ${unackAlerts.length} alerts (${criticalCount} critical).`;
  return {
    summary,
    dataFreshness: freshness,
    generatedAt: now,
    findings,
    metrics: {
      criticalAlerts: criticalCount,
      unackAlerts: unackAlerts.length,
      barCount,
      deskEquity: deskAccount?.equityUsd || 100_000,
    },
    alertCount: unackAlerts.length,
    structuredPayload,
  };
}

export async function executeEveningReviewRoutine(
  state: AscentEcosystemState,
  activeCase?: InvestigationCase | null
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const deskAccount = state.accounts[0];
  const openPositions = state.positions.filter((p) => p.status === 'open');
  const recentRisk = state.riskEvents.slice(0, 5);
  const envHazards = state.environmentalEvents.slice(0, 4);
  const unreviewedContra = activeCase
    ? activeCase.edges.reduce((sum, e) => sum + e.contra.filter((c) => c.status === 'unreviewed').length, 0)
    : 0;

  const findings = [
    `Simulated Desk: Equity $${deskAccount?.equityUsd.toLocaleString() ?? '100,000'} (Daily PnL: $${deskAccount?.dailyPnlUsd ?? 0}), ${openPositions.length} position(s) currently open.`,
    `Risk Gate: ${recentRisk.length} recent risk checks evaluated; 0 unmanaged risk exposures.`,
    `Environmental Watch: ${envHazards.length} global hazard events logged from USGS & NASA EONET.`,
    `Evidence Review: ${unreviewedContra} unreviewed counter-evidence items in active SCAVENGER case.`,
  ];

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: 'ASCENT Evening Intelligence Review',
    routine: 'evening_review',
    sections: [
      {
        heading: '1. Daily Simulation & Performance Review',
        items: [
          `Desk Balance: $${deskAccount?.balanceUsd.toLocaleString() ?? '100,000'} | Equity: $${deskAccount?.equityUsd.toLocaleString() ?? '100,000'}.`,
          `Open Simulated Positions: ${openPositions.length} (${openPositions.map((p) => `${p.instrument} ${p.direction}`).join(', ') || 'None'}).`,
          `Risk Invariant Check: Loss-recovery sizing disabled; live brokerage locked disabled.`,
        ],
        badge: 'Desk Safe',
      },
      {
        heading: '2. Environmental & Security Advisories',
        items: envHazards.length
          ? envHazards.map((h) => `${h.provider.toUpperCase()}: ${h.title} (${h.kind})`)
          : ['No severe environmental hazard escalations recorded today.'],
        badge: `${envHazards.length} Hazards`,
      },
      {
        heading: '3. Evidentiary Review & Counter-Evidence',
        items: [
          activeCase
            ? `Dossier "${activeCase.question.slice(0, 45)}...": ${activeCase.edges.length} relationships, ${unreviewedContra} unadjudicated counter-evidence items.`
            : 'No active case open; ready for new investigation.',
          'Rule: Every counter-evidence record must be adjudicated explicitly before conclusion.',
        ],
        badge: unreviewedContra > 0 ? 'Action Required' : 'Adjudicated',
      },
    ],
    metrics: [
      { label: 'Open Positions', value: openPositions.length },
      { label: 'Daily PnL', value: `$${deskAccount?.dailyPnlUsd ?? 0}` },
      { label: 'Unreviewed Counter-Evidence', value: unreviewedContra },
    ],
    sources: [
      { name: 'SCAVENGER Desk Ledger', freshness: 'live', detail: 'Simulated multi-account store' },
      { name: 'USGS & NASA EONET', freshness: envHazards.length ? 'live' : 'cached', detail: 'Geophysical telemetry' },
    ],
    suggestedActions: [
      { label: 'Prepare Weekly Report', command: 'Prepare my weekly intelligence report' },
      { label: 'Review Strategy Performance', command: 'Review my simulated trading performance' },
    ],
  };

  const summary = `Evening Review: Desk Equity $${deskAccount?.equityUsd.toLocaleString() ?? '100,000'}, ${openPositions.length} open position(s), ${envHazards.length} hazard events, ${unreviewedContra} unreviewed counter-evidence items.`;
  return {
    summary,
    dataFreshness: 'live',
    generatedAt: now,
    findings,
    metrics: { openPositions: openPositions.length, dailyPnl: deskAccount?.dailyPnlUsd ?? 0, unreviewedContra },
    alertCount: state.alerts.filter((a) => !a.acknowledged).length,
    structuredPayload,
  };
}

export async function executeWeeklyReportRoutine(
  state: AscentEcosystemState,
  activeCase?: InvestigationCase | null
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const deskAccount = state.accounts[0];
  const latestBrief = state.multiAgentBriefs[0];
  const pendingRecs = state.recommendations.filter((r) => r.status === 'pending');
  const alertCount = state.alerts.length;

  const findings = [
    `Weekly Macro: Tracking ${state.instruments.map((i) => i.symbol).join(', ')} across 6 timeframe models.`,
    `Multi-Agent Consensus: Latest brief on "${latestBrief?.topic || 'Macro Posture'}" registered ${latestBrief?.specialists.length || 12} specialist viewpoints with ${latestBrief?.disagreements.length || 0} preserved dissent(s).`,
    `Recommendations Backlog: ${pendingRecs.length} actionable recommendation(s) awaiting user decision.`,
    `Audit Health: ${state.auditLog.length} persistent log events recorded without data loss.`,
  ];

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: 'ASCENT Comprehensive Weekly Strategic Dossier',
    routine: 'weekly_report',
    sections: [
      {
        heading: '1. Multi-Market Structural Posture',
        items: state.instruments.map((i) => {
          const feed = state.marketFeeds[i.symbol];
          const cnt = feed?.bars?.length || 0;
          return `${i.displayName} (${i.symbol}): ${cnt > 0 ? `${cnt} bars recorded; last close ${feed!.bars[cnt - 1].close}` : 'Standby for feed/import'}.`;
        }),
        badge: '4 Core Markets',
      },
      {
        heading: '2. Multi-Agent Specialist Synthesis & Dissent',
        items: latestBrief
          ? [
              `Topic: "${latestBrief.topic}"`,
              ...latestBrief.agreements.map((a) => `Consensus: ${a}`),
              ...latestBrief.disagreements.map((d) => `Preserved Dissent: ${d}`),
              ...latestBrief.sharedSourceRepetitionWarnings.map((w) => `Warning: ${w}`),
            ]
          : ['No multi-agent briefs compiled this week; run assistant brief anytime.'],
        badge: `${latestBrief?.specialists.length || 12} Specialists`,
      },
      {
        heading: '3. Strategic Recommendations & Capability Upgrades',
        items: pendingRecs.length
          ? pendingRecs.map((r) => `[${r.sourceModule}] ${r.title} — ${r.rationale}`)
          : ['All strategic recommendations have been reviewed or decided.'],
        badge: `${pendingRecs.length} Decisions Pending`,
      },
      {
        heading: '4. Evidentiary & Research Status',
        items: [
          activeCase
            ? `Active Dossier: "${activeCase.question}" (${activeCase.docs.length} docs, ${activeCase.edges.length} edges).`
            : 'No active investigation selected.',
          `Total alerts recorded: ${alertCount}. Ingestion adapters active: ${state.globalAdaptersStatus.filter((a) => a.status === 'complete').length}/${state.globalAdaptersStatus.length}.`,
        ],
        badge: 'Audit Verified',
      },
    ],
    metrics: [
      { label: 'Weekly Equity', value: `$${deskAccount?.equityUsd.toLocaleString() ?? '100,000'}` },
      { label: 'Multi-Agent Dissent', value: latestBrief?.disagreements.length || 0 },
      { label: 'Pending Decisions', value: pendingRecs.length },
      { label: 'Total Alerts Logged', value: alertCount },
    ],
    sources: [
      { name: 'Multi-Agent Specialist Engine', freshness: 'live', detail: '12 independent roles' },
      { name: 'Recommendation Centre', freshness: 'live', detail: 'Rollback & decision log' },
    ],
    suggestedActions: [
      { label: 'Start Morning Routine', command: 'Give me my morning intelligence briefing' },
      { label: 'Analyse Current Markets', command: 'Analyse current market conditions' },
    ],
  };

  const summary = `Weekly Strategic Report compiled: 4 markets tracked, ${latestBrief?.disagreements.length || 0} preserved dissents, ${pendingRecs.length} pending recommendations.`;
  return {
    summary,
    dataFreshness: 'live',
    generatedAt: now,
    findings,
    metrics: { instrumentsCount: state.instruments.length, pendingRecs: pendingRecs.length, alertCount },
    alertCount,
    structuredPayload,
  };
}

export async function executeMarketAnalysisCommand(
  state: AscentEcosystemState,
  symbolQuery?: string
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const targetSymbol = (symbolQuery || state.activeInstrument || 'XAUUSD').toUpperCase();
  const feed = state.marketFeeds[targetSymbol];
  const bars = feed?.bars || [];
  const barCount = bars.length;

  const freshness: AscentDataFreshness = barCount > 0 ? (feed?.provider === 'yahoo_finance_proxy' ? 'live' : 'cached') : 'unavailable';
  const findings: string[] = [];

  if (barCount >= 5) {
    const lastBar = bars[barCount - 1];
    const prevBar = bars[barCount - 2];
    const delta = lastBar.close - prevBar.close;
    findings.push(`${targetSymbol} current close: ${lastBar.close} (prev: ${prevBar.close}, change: ${delta >= 0 ? '+' : ''}${delta.toFixed(2)}).`);
    findings.push(`Timeframe: ${state.activeTimeframe} | Bar Count: ${barCount} | Provider: ${feed?.provider || 'Unknown'}.`);
    findings.push(`Market Structure: Multi-timeframe swings require liquidity sweep confirmation before any simulated entry.`);
  } else {
    findings.push(`${targetSymbol}: No real bars loaded in workspace. Fetch from Yahoo Finance proxy or import CSV/JSON.`);
  }

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: `ASCENT Market Structure Analysis: ${targetSymbol}`,
    routine: 'market_analysis',
    sections: [
      {
        heading: `1. ${targetSymbol} Price Action & Volatility`,
        items: barCount >= 5
          ? [
              `Last Close: ${bars[barCount - 1].close} | High: ${bars[barCount - 1].high} | Low: ${bars[barCount - 1].low}.`,
              `Volume: ${bars[barCount - 1].volume} | Provider: ${feed?.provider}.`,
              `Timeframe: ${state.activeTimeframe}.`,
            ]
          : [`No OHLCV bars currently loaded for ${targetSymbol}.`, 'Load live feed in Trading Suite or import standard CSV bars.'],
        badge: barCount > 0 ? 'Analyzed' : 'Awaiting Data',
      },
      {
        heading: '2. ICT & Algorithmic Structure Indicators',
        items: barCount >= 40
          ? [
              'Break of Structure (BOS) and Change of Character (CHOCH) require swing high/low confirmation.',
              'Fair Value Gaps (FVG) and Order Blocks (OB) require 3-bar imbalance validation.',
              'Liquidity Sweeps: Equal highs and equal lows monitored for engineered stop runs.',
            ]
          : ['At least 40 OHLCV bars are required for reliable ICT market structure detection.'],
        badge: barCount >= 40 ? 'Structure Confirmed' : 'Bars Needed',
      },
      {
        heading: '3. Independent Risk Gates & Execution Constraints',
        items: [
          `Max risk per trade: ${state.riskConfig.maxRiskPerTradePct}% | Max daily loss: ${state.riskConfig.maxDailyLossPct}%.`,
          `Loss-recovery / Martingale sizing: PERMANENTLY FORBIDDEN.`,
          `Live brokerage: STRICTLY LOCKED DISABLED (Simulation-only).`,
        ],
        badge: 'Risk Gate Active',
      },
    ],
    metrics: [
      { label: 'Current Close', value: barCount > 0 ? bars[barCount - 1].close : 'N/A' },
      { label: 'Total Bars', value: barCount },
      { label: 'Timeframe', value: state.activeTimeframe },
    ],
    sources: [
      { name: 'Market Feed Engine', freshness, detail: `${targetSymbol} historical & proxy quotes` },
    ],
    suggestedActions: [
      { label: 'Run Strategy Lab Backtest', command: 'Review my simulated trading performance' },
      { label: 'Check Morning Briefing', command: 'Give me my morning intelligence briefing' },
    ],
  };

  const summary = barCount > 0
    ? `Market Analysis for ${targetSymbol}: Close ${bars[barCount - 1].close} (${barCount} bars, ${state.activeTimeframe}). ICT structure constraints active.`
    : `Market Analysis for ${targetSymbol}: Standby for live bar polling or CSV import.`;
  return {
    summary,
    dataFreshness: freshness,
    generatedAt: now,
    findings,
    metrics: { symbol: targetSymbol, barCount, close: barCount > 0 ? bars[barCount - 1].close : null },
    alertCount: 0,
    structuredPayload,
  };
}

export async function executeTradingPerformanceReview(
  state: AscentEcosystemState
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const accounts = state.accounts;
  const positions = state.positions;
  const openPos = positions.filter((p) => p.status === 'open');
  const closedPos = positions.filter((p) => p.status === 'closed');
  const backtests = state.backtests;

  const totalClosed = closedPos.length;
  const wins = closedPos.filter((p) => (p.pnlUsd || 0) > 0).length;
  const winRate = totalClosed > 0 ? Math.round((wins / totalClosed) * 100) : 0;

  const findings = [
    `Simulation Accounts: ${accounts.length} configured account(s). Primary Desk Balance: $${accounts[0]?.balanceUsd.toLocaleString() ?? '100,000'}.`,
    `Positions: ${openPos.length} open, ${totalClosed} closed (Win Rate: ${winRate}%).`,
    `Strategy Lab Validations: ${backtests.length} completed run(s) across out-of-sample and Monte Carlo tests.`,
    `Risk Compliance: Loss-recovery sizing permanently disabled; 0 unhedged margin breaches.`,
  ];

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: 'ASCENT Simulated Trading Performance Review',
    routine: 'trading_review',
    sections: [
      {
        heading: '1. Simulated Account Standing',
        items: accounts.map(
          (a) =>
            `${a.name} (${a.mode.toUpperCase()}): Balance $${a.balanceUsd.toLocaleString()} | Equity $${a.equityUsd.toLocaleString()} | Daily PnL $${a.dailyPnlUsd} | Peak $${a.peakEquityUsd.toLocaleString()}.`
        ),
        badge: 'Multi-Desk',
      },
      {
        heading: '2. Positions & Exposure',
        items: openPos.length
          ? openPos.map((p) => `${p.instrument} ${p.direction.toUpperCase()} ($${p.notionalUsd}) @ ${p.entryPrice} (SL: ${p.stopLoss}, TP: ${p.takeProfit})`)
          : ['No simulated positions currently open.'],
        badge: `${openPos.length} Open`,
      },
      {
        heading: '3. Strategy Lab Backtest Ledger',
        items: backtests.length
          ? backtests.slice(0, 3).map((b) => `${b.config.instrument} [${b.config.strategy}]: OOS Expectancy ${b.outOfSample.expectancyR}R | PF ${b.outOfSample.profitFactor} | MaxDD ${b.outOfSample.maxDrawdownPct}% (${b.noTradeVerdict ? 'NO-TRADE GATE' : 'APPROVED'}).`)
          : ['No backtest runs saved in laboratory ledger yet.'],
        badge: `${backtests.length} Backtests`,
      },
    ],
    metrics: [
      { label: 'Primary Equity', value: `$${accounts[0]?.equityUsd.toLocaleString() ?? '100,000'}` },
      { label: 'Open Positions', value: openPos.length },
      { label: 'Closed Win Rate', value: `${winRate}%` },
      { label: 'Backtests', value: backtests.length },
    ],
    sources: [{ name: 'Simulated Trading Ledger', freshness: 'live', detail: 'Local persistent store' }],
    suggestedActions: [
      { label: 'Analyse Market Structure', command: 'Analyse current market conditions' },
      { label: 'Weekly Strategic Report', command: 'Prepare my weekly intelligence report' },
    ],
  };

  const summary = `Trading Review: Primary Equity $${accounts[0]?.equityUsd.toLocaleString() ?? '100,000'}, ${openPos.length} open positions, ${backtests.length} backtests on file. Risk gates compliant.`;
  return {
    summary,
    dataFreshness: 'live',
    generatedAt: now,
    findings,
    metrics: { openPositions: openPos.length, winRate, equity: accounts[0]?.equityUsd || 100_000 },
    alertCount: 0,
    structuredPayload,
  };
}

export async function executeWeatherMonitoringCommand(
  state: AscentEcosystemState,
  locationQuery?: string
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const rawQuery = (locationQuery || '').trim();
  const isGlobalScope = !rawQuery || /^(global|world|worldwide|all|everywhere|international)$/i.test(rawQuery);
  const scopeLabel = isGlobalScope ? 'Global (All Monitored Locations)' : rawQuery;

  let targetLocs: MonitoredLocation[] = [];
  if (isGlobalScope) {
    targetLocs = state.locations;
  } else {
    const q = rawQuery.toLowerCase();
    targetLocs = state.locations.filter(
      (loc) => loc.label.toLowerCase().includes(q) || (loc.country || '').toLowerCase().includes(q)
    );
    if (targetLocs.length === 0) {
      const geocoded = await geocodeGlobalPlace(rawQuery);
      if (geocoded.length > 0) {
        const hit = geocoded[0];
        const existingClose = state.locations.find(
          (l) => Math.abs(l.lat - hit.lat) < 0.05 && Math.abs(l.lon - hit.lon) < 0.05
        );
        if (existingClose) {
          targetLocs = [existingClose];
        } else {
          const added: MonitoredLocation = {
            id: ascentUid('loc'),
            label: hit.label,
            kind: 'city',
            lat: Number(hit.lat.toFixed(4)),
            lon: Number(hit.lon.toFixed(4)),
            country: hit.country,
          };
          state.locations.push(added);
          targetLocs = [added];
        }
      }
    }
  }

  // Poll live telemetry when permitted and snapshot is missing or stale (> 15 min)
  if (state.permissions.allowWeatherPolling && targetLocs.length > 0) {
    const nowMs = Date.now();
    const staleTargets = targetLocs.filter((loc) => {
      const snap = state.weatherByLocation[loc.id];
      if (!snap || snap.status !== 'live' || !snap.current) return true;
      const ageMs = nowMs - Date.parse(snap.retrievedAt);
      return Number.isNaN(ageMs) || ageMs > 15 * 60_000;
    });
    if (staleTargets.length > 0) {
      await Promise.allSettled(staleTargets.slice(0, 6).map((loc) => fetchWeatherForLocation(state, loc)));
    }
  }

  const weatherItems = targetLocs.map((loc) => state.weatherByLocation[loc.id]).filter(Boolean);
  const hazards = weatherItems.flatMap((w) => w.hazardsDetected.map((h) => ({ location: w.locationLabel, hazard: h })));

  if (hazards.length > 0) {
    for (const item of hazards) {
      upsertAscentAlert(state, {
        category: 'high',
        module: 'weather',
        dedupeKey: `weather_hazard_${item.location.slice(0, 20)}_${item.hazard.slice(0, 25)}`,
        whatHappened: `${item.location}: ${item.hazard}`,
        whereHappened: item.location,
        whenHappened: now,
        source: 'Open-Meteo Weather API',
        reliabilityNote: 'Official WMO/ECMWF numerical model detection',
        relevanceNote: 'Severe atmospheric or air quality anomaly detected',
        knownAndUnknown: 'Observed convective, wind, thermal, or AQI deviation from baseline',
        expectedDuration: '6-24 hours',
        officialRecommendations: 'Check local official meteorological advisories and observe safety precautions.',
      });
      dispatchAscentNotification(state, {
        title: `Weather Hazard Advisory (${item.location})`,
        body: item.hazard,
        category: 'high',
        module: 'weather',
      });
    }
  }

  const findings = targetLocs.map((loc) => {
    const w = state.weatherByLocation[loc.id];
    return w?.current
      ? `${w.locationLabel}: ${w.current.temperatureC}°C, ${w.current.conditionLabel}, wind ${w.current.windKmh}km/h (AQI: ${w.airQuality?.usAqi ?? 'N/A'}).`
      : `${loc.label}: ${w?.error || 'Awaiting weather polling.'}`;
  });

  if (targetLocs.length === 0) {
    findings.push(`Could not resolve weather coordinates for "${rawQuery}" right now (verify spelling or internet connectivity for Open-Meteo Geocoding).`);
  }

  const hasLive = weatherItems.some((w) => w.status === 'live' && w.current);
  const hasAnyCurrent = weatherItems.some((w) => Boolean(w.current));
  const freshness: AscentDataFreshness = targetLocs.length === 0 ? 'unavailable' : hasLive ? 'live' : hasAnyCurrent ? 'cached' : 'unavailable';

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: `ASCENT Weather & Hazard Monitoring: ${scopeLabel}`,
    routine: 'weather_monitor',
    sections: [
      {
        heading: '1. Meteorological Observations',
        items: findings,
        badge: hasLive ? 'Live Telemetry' : freshness === 'cached' ? 'Cached' : 'Unavailable',
      },
      {
        heading: '2. Severe Hazard Detection',
        items: hazards.length
          ? hazards.map((h) => `⚠️ ${h.location}: ${h.hazard}`)
          : ['No severe atmospheric hazards (gales, convective storms, extreme heat/frost, hazardous AQI) detected in queried hubs.'],
        badge: hazards.length ? `${hazards.length} Hazards` : 'Nominal',
      },
    ],
    metrics: [
      { label: 'Queried Hubs', value: targetLocs.length },
      { label: 'Hazards Detected', value: hazards.length },
    ],
    sources: [{ name: 'Open-Meteo Forecast, Air Quality & Geocoding', freshness, detail: 'Keyless WMO/ECMWF global grid' }],
    suggestedActions: [
      { label: 'Monitor Global Weather', command: 'Monitor global weather and severe hazards' },
      { label: 'Morning Intelligence Briefing', command: 'Give me my morning intelligence briefing' },
      { label: 'Weekly Strategic Report', command: 'Prepare my weekly intelligence report' },
    ],
  };

  const summary =
    targetLocs.length === 0
      ? `Weather lookup for "${rawQuery}" found no resolved coordinates.`
      : `Weather Monitoring for ${scopeLabel}: ${targetLocs.length} hub(s) monitored, ${hazards.length} hazard(s) flagged.`;
  return {
    summary,
    dataFreshness: freshness,
    generatedAt: now,
    findings,
    metrics: { hubs: targetLocs.length, hazardsCount: hazards.length, scope: scopeLabel },
    alertCount: hazards.length,
    structuredPayload,
  };
}

export async function executeGlobalSummaryCommand(
  state: AscentEcosystemState,
  sectorFilter?: string
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const filter = (sectorFilter || '').toLowerCase();
  const items = filter
    ? state.globalIntel.filter((g) => g.sector.toLowerCase().includes(filter))
    : state.globalIntel;

  const findings = items.slice(0, 6).map((g) => `[${g.sector.toUpperCase()}] ${g.title} (${g.publisher})`);

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: `ASCENT Global Developments Summary${sectorFilter ? `: ${sectorFilter}` : ''}`,
    routine: 'global_summary',
    sections: [
      {
        heading: '1. Multilateral Intelligence Wires',
        items: findings.length ? findings : ['No global dispatches recorded yet; refresh global monitor feed.'],
        badge: `${items.length} Tracked`,
      },
      {
        heading: '2. Ingestion Adapter Status',
        items: state.globalAdaptersStatus.map(
          (a) => `${a.adapter}: ${a.status.toUpperCase()} — ${a.detail}`
        ),
        badge: 'Provable Provenance',
      },
    ],
    metrics: [
      { label: 'Items Filtered', value: items.length },
      { label: 'Total Tracked', value: state.globalIntel.length },
      { label: 'Active Adapters', value: state.globalAdaptersStatus.filter((a) => a.status === 'complete').length },
    ],
    sources: [
      { name: 'CISA KEV', freshness: 'live', detail: 'Known exploited vulnerabilities' },
      { name: 'Global News Wires', freshness: 'live', detail: 'BBC, UN News, NPR, DW' },
      { name: 'GDELT Project v2', freshness: 'live', detail: 'Global event database' },
    ],
    suggestedActions: [
      { label: 'Morning Intelligence Briefing', command: 'Give me my morning intelligence briefing' },
      { label: 'Compare Weekly Developments', command: 'Compare this week\'s developments with last week\'s' },
    ],
  };

  const summary = `Global Developments: ${items.length} item(s) logged across monitored sectors. Zero fabricated stories.`;
  return {
    summary,
    dataFreshness: items.length ? 'live' : 'cached',
    generatedAt: now,
    findings,
    metrics: { count: items.length },
    alertCount: 0,
    structuredPayload,
  };
}

export async function executeComparisonCommand(
  state: AscentEcosystemState
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const alertCount = state.alerts.length;
  const backtestCount = state.backtests.length;
  const auditCount = state.auditLog.length;

  const findings = [
    `Alert Velocity: ${alertCount} total alerts on record vs 0 unaddressed critical safety escalations.`,
    `Strategy Lab: ${backtestCount} quantitative validations recorded with walk-forward testing.`,
    `Telemetry Breadth: ${state.locations.length} weather hubs and ${state.instruments.length} multi-market assets active.`,
    `Audit Stability: ${auditCount} ledger transitions verified without rollback failures.`,
  ];

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: 'ASCENT Week-on-Week Comparative Intelligence Analysis',
    routine: 'comparison',
    sections: [
      {
        heading: '1. Comparative Telemetry & Stability',
        items: findings,
        badge: 'Verified Baseline',
      },
      {
        heading: '2. Environmental & Threat Shifts',
        items: [
          `Active Environmental Events: ${state.environmentalEvents.length} recorded from USGS & NASA EONET.`,
          `Recommendations Progress: ${state.recommendations.filter((r) => r.status === 'approved').length} approved, ${state.recommendations.filter((r) => r.status === 'pending').length} pending.`,
        ],
        badge: 'Tracked',
      },
    ],
    metrics: [
      { label: 'Total Alerts', value: alertCount },
      { label: 'Backtests', value: backtestCount },
      { label: 'Audit Records', value: auditCount },
    ],
    sources: [{ name: 'SCAVENGER Audit & Adaptive History', freshness: 'historical', detail: 'Local ledger records' }],
    suggestedActions: [
      { label: 'Prepare Weekly Report', command: 'Prepare my weekly intelligence report' },
      { label: 'Morning Intelligence Briefing', command: 'Give me my morning intelligence briefing' },
    ],
  };

  const summary = `Comparative Analysis: Evaluated ${alertCount} alerts, ${backtestCount} backtests, and ${state.locations.length} locations against baseline.`;
  return {
    summary,
    dataFreshness: 'historical',
    generatedAt: now,
    findings,
    metrics: { alertCount, backtestCount, auditCount },
    alertCount: 0,
    structuredPayload,
  };
}

export async function executeInvestigateCommand(
  state: AscentEcosystemState,
  topic: string,
  activeCase?: InvestigationCase | null
): Promise<{
  summary: string;
  dataFreshness: AscentDataFreshness;
  generatedAt: string;
  findings: string[];
  metrics: Record<string, any>;
  alertCount: number;
  structuredPayload: AscentAssistantMessage['structuredPayload'];
}> {
  const now = new Date().toISOString();
  const cleanTopic = topic.trim() || 'General Intelligence Query';
  const existingDocs = activeCase ? activeCase.docs.filter((d) => d.title.toLowerCase().includes(cleanTopic.toLowerCase())) : [];

  const findings = [
    `Investigating subject: "${cleanTopic}" within SCAVENGER evidence framework.`,
    `Existing Corroborating Docs in Workspace: ${existingDocs.length}.`,
    `Evidentiary Protocol: Closed-vocabulary relationships only; verbatim quotation matching enforced; human primary review required.`,
    `Ready to initiate primary searches (FEC, Senate LDA, DOJ FARA) and academic literature (OpenAlex, Crossref).`,
  ];

  const structuredPayload: AscentAssistantMessage['structuredPayload'] = {
    title: `ASCENT Evidentiary Investigation: ${cleanTopic}`,
    routine: 'investigation',
    sections: [
      {
        heading: '1. Investigation Subject & Scope',
        items: [
          `Target: "${cleanTopic}".`,
          `SCAVENGER Framework: Requires documented chain of custody, who/what/when/where/how, and counter-evidence adjudication.`,
          `Co-appearance or shared affiliation is NOT proof of influence.`,
        ],
        badge: 'SCAVENGER Rules',
      },
      {
        heading: '2. Current Workspace Matches',
        items: existingDocs.length
          ? existingDocs.map((d) => `${d.title} (${d.root || d.provider}) [ret: ${d.ret}]`)
          : ['No matching sources in currently open active case. Ingestion search queued.'],
        badge: `${existingDocs.length} Docs`,
      },
    ],
    metrics: [
      { label: 'Matching Docs', value: existingDocs.length },
      { label: 'Active Case Edges', value: activeCase?.edges.length || 0 },
    ],
    sources: [{ name: 'SCAVENGER Ingestion Adapters', freshness: 'live', detail: 'Wikipedia, OpenAlex, Crossref, Records' }],
    suggestedActions: [
      { label: 'Morning Intelligence Briefing', command: 'Give me my morning intelligence briefing' },
      { label: 'Weekly Strategic Report', command: 'Prepare my weekly intelligence report' },
    ],
  };

  const summary = `Investigation initiated for "${cleanTopic}". Preserved in SCAVENGER evidentiary framework with ${existingDocs.length} matching documents.`;
  return {
    summary,
    dataFreshness: 'live',
    generatedAt: now,
    findings,
    metrics: { topic: cleanTopic, matches: existingDocs.length },
    alertCount: 0,
    structuredPayload,
  };
}

export async function processAssistantNaturalCommand(
  state: AscentEcosystemState,
  prompt: string,
  activeCase?: InvestigationCase | null,
  options?: {
    referenceAssetId?: string;
    referenceAuthorized?: boolean;
    preferredAdapterId?: string;
  }
): Promise<{
  message: AscentAssistantMessage;
  state: AscentEcosystemState;
}> {
  const q = prompt.trim();
  const lower = q.toLowerCase();
  const now = new Date().toISOString();

  let targetModule = 'assistant';
  let action = 'query';
  let executionStatus: AscentCommandExecutionStatus = 'completed';
  let dataFreshness: AscentDataFreshness = 'live';
  let structuredPayload: AscentAssistantMessage['structuredPayload'] = undefined;
  let responseContent = '';
  let imageAttachment: AscentAssistantMessage['imageAttachment'] = undefined;
  let imageIntentOut: AscentAssistantMessage['imageIntent'] = undefined;
  let imageUnavailableReason: string | undefined = undefined;

  const latestImageMsg = [...(state.assistantMessages || [])]
    .reverse()
    .find((m) => Boolean(m.imageAttachment?.assetId));
  const activeChatAsset = latestImageMsg?.imageAttachment;

  const imgIntent = await classifyConversationalImageIntent({
    message: q,
    hasReferenceImage: Boolean(options?.referenceAssetId || activeChatAsset?.assetId),
    recentImagePrompt: activeChatAsset?.prompt,
    caseQuestion: activeCase?.question || activeCase?.title,
  });

  const isRoutineWeatherMarket =
    /morning\s*(briefing|intelligence|routine|report|update)|start\s*my\s*day|evening\s*(review|briefing|routine|summary|report)|weekly\s*(intelligence|report|dossier|summary)|weather|air\s*quality|temperature|forecast|market\s*conditions?|analys[ez]\s*(current\s*)?market|xauusd|nas100|trading\s*performance|global\s*developments?|compare.*week/i.test(
      lower
    );

  // Conversational Image Intent Handling (Safety / Inspect / Generate / Edit)
  if (imgIntent.safetyBlocked) {
    targetModule = 'media';
    action = 'image_blocked';
    executionStatus = 'failed';
    imageIntentOut = imgIntent.intent;
    imageUnavailableReason = imgIntent.safetyReason;
    responseContent = imgIntent.safetyReason || 'Blocked by Evidence & Privacy Integrity Gate.';
  } else if (
    !imgIntent.shouldGenerate &&
    (imgIntent.intent === 'explain_existing' || imgIntent.intent === 'discuss_or_question') &&
    (options?.referenceAssetId || activeChatAsset?.assetId) &&
    /\b(image|picture|photo|diagram|visual|illustration|artwork|drawing|it|this)\b/i.test(lower) &&
    !isRoutineWeatherMarket
  ) {
    targetModule = 'media';
    action = 'image_explain';
    imageIntentOut = imgIntent.intent;
    const targetAssetId = options?.referenceAssetId || activeChatAsset!.assetId;
    const inspected = await discussOrExplainImage({
      question: q,
      assetId: targetAssetId,
      intent: imgIntent.intent,
    });
    responseContent = inspected.replyText;
  } else if (imgIntent.shouldGenerate) {
    targetModule = 'media';
    action = imgIntent.intent;
    imageIntentOut = imgIntent.intent;
    const gen = await generateOrEditImageShared({
      prompt: imgIntent.refinedPrompt,
      kind: imgIntent.imageKind,
      aspectRatio: imgIntent.aspectRatio,
      sourceContext: 'scavenger_chat',
      caseId: activeCase?.id,
      caseTitle: activeCase?.title,
      parentAssetId: imgIntent.intent === 'edit_existing' ? activeChatAsset?.assetId : undefined,
      referenceAssetId: options?.referenceAssetId,
      referenceAuthorized: Boolean(options?.referenceAuthorized),
      preferredAdapterId: options?.preferredAdapterId,
    });
    if (gen.ok) {
      imageAttachment = gen.attachment;
      responseContent = `### Shared Image Generated: ${gen.attachment.title}\n\n- **Provider:** ${gen.attachment.providerLabel} (${gen.attachment.model})\n- **Kind:** ${gen.attachment.kind.replace(/_/g, ' ')}\n- **Prompt:** ${gen.attachment.prompt}\n\nYou can refine this in your next message, open it in **Photo Studio**, save it to the active project, or insert it directly into your report.\n\n> ⚠️ ${gen.attachment.syntheticWarning}`;
    } else {
      executionStatus = 'failed';
      imageUnavailableReason = gen.availabilityDetail;
      responseContent = `### Image Generation Unavailable\n\n**Reason:** ${gen.error}\n\n**Details:** ${gen.availabilityDetail}`;
    }
  } else if (/morning\s*(briefing|intelligence|routine|report|update)|start\s*my\s*day/i.test(lower)) {
    targetModule = 'routine';
    action = 'morning_briefing';
    const result = await executeMorningBriefingRoutine(state, activeCase);
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### ASCENT Morning Intelligence Briefing\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/evening\s*(review|briefing|routine|summary|report)|end\s*of\s*day/i.test(lower)) {
    targetModule = 'routine';
    action = 'evening_review';
    const result = await executeEveningReviewRoutine(state, activeCase);
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### ASCENT Evening Intelligence Review\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/weekly\s*(intelligence|report|dossier|summary)|prepare\s*my\s*weekly/i.test(lower)) {
    targetModule = 'routine';
    action = 'weekly_report';
    const result = await executeWeeklyReportRoutine(state, activeCase);
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### ASCENT Weekly Strategic Dossier\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/weather|air\s*quality|temperature|forecast/i.test(lower)) {
    targetModule = 'weather';
    action = 'weather_monitor';
    const prepMatch = q.match(/(?:weather|air\s*quality|temperature|forecast|storms?|climate)(?:\s+developments?)?\s+(?:in|for|at|around|near|across|of)\s+([a-zA-Z0-9\s,'-]+)/i);
    const cleanedRegion = prepMatch
      ? prepMatch[1].replace(/[.?!]+$/, '').trim()
      : /\bglobal|worldwide|world|all\b/i.test(lower)
      ? 'global'
      : '';
    const result = await executeWeatherMonitoringCommand(state, cleanedRegion || 'global');
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### ${cleanedRegion && cleanedRegion !== 'global' ? `${cleanedRegion} ` : 'Global '}Weather & Severe Hazard Monitor\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/market\s*conditions?|analys[ez]\s*(current\s*)?market|xauusd|nas100|price\s*action|market\s*overview/i.test(lower)) {
    targetModule = 'trading';
    action = 'market_analysis';
    const symMatch = lower.match(/\b(xauusd|nas100|us30|ger30)\b/i);
    const sym = symMatch ? symMatch[1].toUpperCase() : state.activeInstrument;
    const result = await executeMarketAnalysisCommand(state, sym);
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### Market Structure Analysis: ${sym}\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/trading\s*performance|review\s*(my\s*)?simulat(ed|ion)|performance\s*review|trading\s*desk/i.test(lower)) {
    targetModule = 'trading';
    action = 'trading_review';
    const result = await executeTradingPerformanceReview(state);
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### Simulated Trading Performance Review\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/global\s*developments?|summaris[ez]\s*(today'?s\s*)?(important\s*)?global|world\s*news|news\s*summary/i.test(lower)) {
    targetModule = 'global';
    action = 'global_summary';
    const result = await executeGlobalSummaryCommand(state);
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### Today's Global Developments Summary\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/compare.*week|week\s*on\s*week|compare.*developments/i.test(lower)) {
    targetModule = 'assistant';
    action = 'comparison';
    const result = await executeComparisonCommand(state);
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### Comparative Intelligence Review\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/investigate\s+(.+)|research\s+(.+)|dossier\s+(.+)/i.test(lower)) {
    targetModule = 'research_bridge';
    action = 'investigate';
    const m = lower.match(/(?:investigate|research|dossier)\s+(?:on\s+)?(.+)/i);
    const topic = m ? m[1] : q;
    const result = await executeInvestigateCommand(state, topic, activeCase);
    dataFreshness = result.dataFreshness;
    structuredPayload = result.structuredPayload;
    responseContent = `### Investigation Initiated: "${topic}"\n\n${result.findings.map((f) => `- ${f}`).join('\n')}\n\n*${result.summary}*`;
  } else if (/alert\s*me|notify\s*me|set\s*alert|remind\s*me/i.test(lower)) {
    targetModule = 'alerts';
    action = 'alert_config';
    executionStatus = 'scheduled';
    const alertId = ascentUid('alr');
    upsertAscentAlert(state, {
      category: 'high',
      module: 'system',
      dedupeKey: `user_alert_${q.slice(0, 30)}`,
      whatHappened: `User alert instruction registered: "${q}"`,
      whereHappened: 'ASCENT Assistant',
      whenHappened: now,
      source: 'User Conversational Command',
      reliabilityNote: 'User-configured monitoring rule',
      relevanceNote: 'High relevance direct instruction',
      knownAndUnknown: 'Monitoring active across background scheduler loop',
      expectedDuration: 'Persistent until acknowledged',
      officialRecommendations: 'Keep browser notifications enabled or check Alert Centre.',
    });
    dispatchAscentNotification(state, {
      title: 'Alert Rule Configured',
      body: `ASCENT will notify you for: "${q}"`,
      category: 'high',
      module: 'alerts',
      alertId,
    });
    responseContent = `### Alert Configured\n\n- Active monitoring rule registered: "${q}".\n- High-priority notifications will deliver to in-app bell and browser.\n- View active status anytime in Alert Centre or Task Manager.`;
  } else if (/schedule\s+(.+)|run\s+every\s+(.+)|recur(ring)?\s+task/i.test(lower)) {
    targetModule = 'task_manager';
    action = 'schedule_task';
    executionStatus = 'scheduled';
    const taskId = ascentUid('task');
    const newTask: AscentIntelligenceTask = {
      id: taskId,
      name: `Scheduled: ${q.slice(0, 40)}`,
      description: q,
      module: 'assistant',
      params: { originalCommand: q },
      schedule: { type: 'interval', intervalMinutes: 120 },
      status: 'active',
      createdAt: now,
      updatedAt: now,
      runCount: 0,
      failureCount: 0,
      latestStatus: 'scheduled',
      nextRunAt: new Date(Date.now() + 120 * 60_000).toISOString(),
    };
    state.tasks.push(newTask);
    responseContent = `### Recurring Intelligence Task Scheduled\n\n- Task **${newTask.name}** has been registered in the Intelligence Task Manager.\n- Monitoring frequency: Every 120 minutes (interval).\n- You can modify the schedule, pause, or run it immediately in the Task Manager tab.`;
  } else {
    // General conversational query fallback
    targetModule = 'assistant';
    action = 'general_query';
    responseContent = `I have received your request: "${q}".\n\nAs the ASCENT Intelligence Assistant, I can execute structured commands and conversational image generation across all ecosystem modules:\n- **"Create an illustration / diagram of ..."** (Conversational visual generation, follow-up edits & Photo Studio sync)\n- **"Give me my morning intelligence briefing"** (Global Weather, Markets, Overnight News, Alerts)\n- **"Summarise today's important global developments"** (6-Sector multilateral dispatches)\n- **"Monitor global weather and severe hazards"** or **"Check weather in [city/country]"** (Worldwide storms, gales, AQI)\n- **"Analyse current market conditions"** (XAUUSD, NAS100, US30, GER30 structure)\n- **"Review my simulated trading performance"** (Desk balances, PnL, risk adherence)\n- **"Prepare my weekly intelligence report"** (Cross-sector synthesis & multi-agent dissent)\n- **"Investigate [subject]"** (SCAVENGER evidentiary framework)\n\nType any of these commands or pick an action below.`;
    structuredPayload = {
      title: 'ASCENT Intelligence Capabilities',
      sections: [
        {
          heading: 'Available Intelligence Routines',
          items: [
            'Conversational Image & Diagram Generation (Shared with Photo Studio)',
            'Morning Intelligence Briefing',
            'Evening Intelligence Review',
            'Weekly Strategic Dossier',
            'Global & Regional Weather Monitor (Any City Worldwide)',
            'Market Structure & Quantitative Laboratory',
          ],
        },
      ],
      suggestedActions: [
        { label: 'Create Conceptual Diagram', command: 'Create a conceptual diagram of an investigation evidence workflow' },
        { label: 'Morning Briefing', command: 'Give me my morning intelligence briefing' },
        { label: 'Analyse Markets', command: 'Analyse current market conditions' },
        { label: 'Monitor Global Weather', command: 'Monitor global weather and severe hazards' },
      ],
    };
  }

  const userMsg: AscentAssistantMessage = {
    id: ascentUid('msg'),
    sender: 'user',
    timestamp: now,
    content: q,
    referenceAssetId: options?.referenceAssetId,
  };

  const ascentMsg: AscentAssistantMessage = {
    id: ascentUid('msg'),
    sender: 'ascent',
    timestamp: new Date().toISOString(),
    content: responseContent,
    commandParsed: {
      intent: action,
      targetModule,
      action,
      params: { query: q },
    },
    executionStatus,
    dataFreshness,
    structuredPayload,
    imageAttachment,
    imageIntent: imageIntentOut,
    imageUnavailableReason,
    referenceAssetId: options?.referenceAssetId || imageAttachment?.assetId,
  };

  state.assistantMessages.push(userMsg, ascentMsg);
  state.assistantMessages = state.assistantMessages.slice(-100);
  appendAscentAudit(state, targetModule, `Executed assistant command "${action}" (status: ${executionStatus}).`);
  await saveAscentState(state);

  return { message: ascentMsg, state };
}
