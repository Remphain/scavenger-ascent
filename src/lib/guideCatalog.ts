import type { AscentSectionKey } from '../types/ascent.ts';
import type { TabKey } from '../types/investigation.ts';
import type { AdreSubTabKey, UpgradeSubTabKey } from './navigation.ts';

export interface GuideStep {
  title: string;
  body: string;
  kind: 'navigate' | 'use' | 'configure' | 'tip';
}

export interface GuideDestination {
  id: string;
  label: string;
  summary: string;
  tab: TabKey;
  ascentSection?: AscentSectionKey;
  adreSubTab?: AdreSubTabKey;
  upgradeSubTab?: UpgradeSubTabKey;
  keywords: string[];
  steps: GuideStep[];
}

export const GUIDE_CATALOG: GuideDestination[] = [
  {
    id: 'trading_desk',
    label: 'Trading Desk',
    summary: 'Paper trading simulator, risk gate checks, and live or CSV market bars.',
    tab: 'ascent_hub',
    ascentSection: 'trading_desk',
    keywords: [
      'trading desk',
      'trade',
      'trading',
      'market',
      'feed status',
      'field status',
      'unavailable',
      'xauusd',
      'gold',
      'paper trade',
      'risk gate',
      'buy',
      'sell',
      'position',
      'csv',
      'ohlcv',
    ],
    steps: [
      {
        title: 'Load real price data first',
        kind: 'use',
        body: 'Click Fetch Market to pull real OHLCV bars (for example XAUUSD, EURUSD, US500, or BTCUSD). You can also click Import CSV to load your own historical price bars offline.',
      },
      {
        title: 'Configure polling & risk limits',
        kind: 'configure',
        body: 'Open ASCENT Settings (section 15) to make sure Market Feed Polling is turned on. In the Risk panel you can set max risk per trade, daily loss cap, and drawdown limits before submitting any simulated order.',
      },
      {
        title: 'Fixing "Feed status: unavailable"',
        kind: 'tip',
        body: 'Check that the top-bar badge says Full Mode (Standalone mode blocks direct Yahoo Finance calls via browser CORS). If it is already in Full Mode, retry Fetch Market or import a CSV file so you never rely on invented prices.',
      },
      {
        title: 'Simulate & review trades',
        kind: 'use',
        body: 'Choose Long or Short, confirm entry, stop loss, and take profit, and submit. The independent Risk Gate approves or rejects the setup and logs every decision cleanly.',
      },
    ],
  },
  {
    id: 'sources_proxy',
    label: 'Sources & Proxy Adapters',
    summary: 'Add web/academic sources and query SEC EDGAR, CourtListener, and OpenCorporates.',
    tab: 'sources',
    keywords: [
      'source',
      'sources',
      'ingest',
      'ingestion',
      'sec',
      'edgar',
      'courtlistener',
      'opencorporates',
      'proxy',
      'upload',
      'url',
      'manual',
      'pdf',
      'article',
      'research',
    ],
    steps: [
      {
        title: 'Bring documents into your case',
        kind: 'use',
        body: 'Use the top search bar to run autonomous ingestion across public sources, paste a direct article URL, or click Manual to paste verbatim text directly into the evidence vault.',
      },
      {
        title: 'Configure primary-record adapters',
        kind: 'configure',
        body: 'In the Primary Record Adapters panel, SEC EDGAR, CourtListener, and OpenCorporates work automatically in Full Mode (npm start). Optional API keys live strictly server-side in .env (SEC_USER_AGENT, COURTLISTENER_API_KEY, OPENCORPORATES_API_KEY).',
      },
      {
        title: 'Honest Standalone fallback',
        kind: 'tip',
        body: 'If you open the static HTML offline without the server, those three adapters clearly show "Server mode only." Wikipedia, OpenAlex, Crossref, and Manual Entry continue working normally.',
      },
    ],
  },
  {
    id: 'globe',
    label: '3D Global Interests Globe',
    summary: 'Explore regions on Earth with live coordinates, local solar time, and day/night lighting.',
    tab: 'globe',
    keywords: ['globe', 'map', 'world', 'earth', 'coordinates', 'lat', 'lng', 'time', 'utc', 'sun', 'day', 'night', 'region'],
    steps: [
      {
        title: 'See where you are looking and when',
        kind: 'use',
        body: 'Drag the globe to spin it and aim the subtle center crosshair at any location. The top-left readout updates live with the region name, latitude/longitude, estimated local solar time, and UTC date/time.',
      },
      {
        title: 'Configure display controls',
        kind: 'configure',
        body: 'Use the collapsible control dock at the bottom to toggle Day/Night: Live (real sun position) vs Even lighting, turn Auto-Spin on/off, toggle Arcs, or press Reset View.',
      },
      {
        title: 'Pin regions from your investigation',
        kind: 'tip',
        body: 'Click Map Global Interests to extract geographic references from your case documents, or click any glowing marker pin on the globe to inspect its supporting sources.',
      },
    ],
  },
  {
    id: 'buu_updater',
    label: 'Buu Updater',
    summary: 'Safe 4-step capability updater using HMAC-SHA256 signing and a separate worker process.',
    tab: 'upgrades',
    upgradeSubTab: 'buu_updater',
    keywords: ['buu', 'updater', 'update', 'absorb', 'digest', 'sweet', 'consume', 'rollback', 'self update', 'capability', 'signed'],
    steps: [
      {
        title: 'Follow the 4 steps in order',
        kind: 'use',
        body: 'Click 1. Absorb to snapshot current state, 2. Digest to build and safety-check your capability plan, 3. Sweet to compile and sign the artifact, and 4. Consume & Swap to run it in a separate child worker process.',
      },
      {
        title: 'Configure the new capability',
        kind: 'configure',
        body: 'Before clicking 2. Digest, enter a clear capability name and short description. The updater only updates the mutable capabilities manifest—your investigations and locked core stay untouched.',
      },
      {
        title: 'Verify safety & rollback',
        kind: 'tip',
        body: 'Click Test Tampered Artifact Rejection to prove forged updates are blocked, or Rollback Latest anytime to restore a prior checkpoint. Expand Architecture below for the full technical diagram.',
      },
    ],
  },
  {
    id: 'adre',
    label: 'ADRE Studio & Chat',
    summary: 'Ingest scripts, cross-reference stories, chat naturally, and learn with Andre Tutor.',
    tab: 'adre',
    keywords: ['adre', 'script', 'scripts', 'story', 'tutor', 'andre', 'chat', 'glossary', 'forage', 'writing'],
    steps: [
      {
        title: 'Load your scripts once',
        kind: 'use',
        body: 'In Narrative Studio, upload or paste any script or story. ADRE automatically learns its structure, tone, and language across all loaded scripts so you do not have to activate each one manually.',
      },
      {
        title: 'Use Chat & Andre Tutor',
        kind: 'use',
        body: 'Open ADRE Chat for natural conversation grounded across your loaded scripts, or Andre Tutor for focused writing craft guidance. Every loaded script is cross-referenced automatically.',
      },
      {
        title: 'Configure glossary & preferences',
        kind: 'configure',
        body: 'Open Status & Glossary to review learned expressions, verify translations, or clear alerts. Use Forage to pull extra public reference material when needed.',
      },
    ],
  },
  {
    id: 'ascent_weather',
    label: 'Worldwide Weather & Hazards',
    summary: 'Monitor global city forecasts, storms, earthquakes, and NASA EONET events.',
    tab: 'ascent_hub',
    ascentSection: 'weather',
    keywords: ['weather', 'forecast', 'rain', 'wind', 'storm', 'temperature', 'city', 'location', 'hazard', 'earthquake', 'wildfire'],
    steps: [
      {
        title: 'Check or add monitored cities',
        kind: 'use',
        body: 'Click Refresh Weather to pull live forecasts from Open-Meteo for your city list. You can search and add any city worldwide or remove cities you no longer need.',
      },
      {
        title: 'Configure polling permissions',
        kind: 'configure',
        body: 'Open ASCENT Settings (section 15) to control whether automatic weather polling and browser notifications are allowed.',
      },
      {
        title: 'Switch to Environment for hazards',
        kind: 'tip',
        body: 'Jump to section 9 (Environment) right beside Weather to track live USGS earthquakes and NASA EONET hazard events.',
      },
    ],
  },
  {
    id: 'ascent_settings',
    label: 'ASCENT Settings & Permissions',
    summary: 'Control market polling, weather polling, quiet hours, notifications, and backups.',
    tab: 'ascent_hub',
    ascentSection: 'ascent_settings',
    keywords: ['settings', 'permission', 'permissions', 'polling', 'notifications', 'quiet hours', 'backup', 'configure', 'config'],
    steps: [
      {
        title: 'Enable or pause data feeds',
        kind: 'configure',
        body: 'Toggle Weather Polling, Global Feed Polling, and Market Feed Polling here. If the Trading Desk ever says polling is disabled, turning Market Feed Polling on fixes it immediately.',
      },
      {
        title: 'Set quiet hours & notifications',
        kind: 'configure',
        body: 'Turn on quiet hours or adjust minimum alert severity so you only get interrupted by critical or high-priority updates.',
      },
      {
        title: 'Keep safety locks in place',
        kind: 'tip',
        body: 'Live brokerage execution stays permanently disabled—all trading in ASCENT is strictly paper simulation.',
      },
    ],
  },
  {
    id: 'evidence',
    label: 'Entities & Relationships',
    summary: 'Review entities, verify verbatim quotes, record counter-evidence, and grade links 1–7.',
    tab: 'evidence',
    keywords: ['evidence', 'entity', 'entities', 'relationship', 'relationships', 'edge', 'edges', 'quote', 'counter', 'grade', 'approve', 'verify'],
    steps: [
      {
        title: 'Verify every claim against its quote',
        kind: 'use',
        body: 'Open any proposed relationship to check that both entities appear verbatim in the supporting quotation. Mark Primary Reviewed only after inspecting the primary record yourself.',
      },
      {
        title: 'Track contradictions separately',
        kind: 'configure',
        body: 'Add counter-evidence as its own record and explicitly adjudicate it (contradicts, supports original, or inconclusive) before approving a relationship.',
      },
      {
        title: 'Understand the 1–7 grade',
        kind: 'tip',
        body: 'The grade mechanically reflects source depth, independent publication count, primary review, and contradictions—not a probability of truth. Human review makes the final call.',
      },
    ],
  },
  {
    id: 'chronology',
    label: 'Timeline & Squeeze Through',
    summary: 'Order events chronologically and trace documented actor-to-policy chains.',
    tab: 'chronology',
    keywords: ['timeline', 'chronology', 'event', 'events', 'date', 'squeeze', 'squeeze through', 'lobby', 'policy', 'bill'],
    steps: [
      {
        title: 'Add dated timeline events',
        kind: 'use',
        body: 'Record who did what and when, linking each event to a source URL so chronology gaps or sequence reversals stand out clearly.',
      },
      {
        title: 'Fill a Squeeze Through chain',
        kind: 'configure',
        body: 'Every link needs its own source: the actor and stated interest, the documented request or lobbying contact, the date it entered the process, where the decision addresses it, and the outcome.',
      },
      {
        title: 'Avoid false causation',
        kind: 'tip',
        body: 'A similar phrase, shared membership, or later benefit is never proof of influence on its own—only record what documents explicitly state.',
      },
    ],
  },
  {
    id: 'report',
    label: 'Report & Critique',
    summary: 'Compile an evidence-gated report and run a red-team critique of weak links.',
    tab: 'report',
    keywords: ['report', 'summary', 'export', 'markdown', 'critique', 'red team', 'conclusion', 'findings'],
    steps: [
      {
        title: 'Generate your structured report',
        kind: 'use',
        body: 'Click Generate Report to compile confirmed findings separately from open leads, missing evidence, and contested claims.',
      },
      {
        title: 'Run the Critique pass',
        kind: 'use',
        body: 'Use Critique / Red-Team to flag single-source claims, missing disproof conditions, or approved edges still awaiting primary-source review.',
      },
      {
        title: 'Keep drafts honest',
        kind: 'tip',
        body: 'If no relationships are manually approved yet, the report clearly labels items as Preliminary Leads Only.',
      },
    ],
  },
  {
    id: 'ai_engine',
    label: 'AI Engine & Failover',
    summary: 'Inspect configured model providers, health checks, and fallback routing.',
    tab: 'ai_engine',
    keywords: ['ai', 'engine', 'model', 'gemini', 'openrouter', 'groq', 'ollama', 'openai', 'router', 'failover', 'api key', 'provider'],
    steps: [
      {
        title: 'Check provider health',
        kind: 'use',
        body: 'View which providers are healthy or rate-limited and run a live probe to verify connectivity.',
      },
      {
        title: 'Configure keys safely',
        kind: 'configure',
        body: 'Model API keys are stored exclusively in server environment variables (GEMINI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY, etc.)—never pasted into client-side UI.',
      },
      {
        title: 'Set failover policy',
        kind: 'tip',
        body: 'Prefer free-tier failover order so the app stays responsive even if one provider hits a quota limit.',
      },
    ],
  },
  {
    id: 'ascent_strategy_lab',
    label: 'Strategy Lab & Backtests',
    summary: 'Backtest trading strategies across loaded historical OHLCV bars.',
    tab: 'ascent_hub',
    ascentSection: 'strategy_lab',
    keywords: ['strategy', 'strategy lab', 'backtest', 'backtesting', 'sharpe', 'drawdown', 'win rate', 'lab'],
    steps: [
      {
        title: 'Ensure enough bars are loaded',
        kind: 'use',
        body: 'Load at least 40 OHLCV bars in Trading Intel or Trading Desk (via Fetch Market or Import CSV) before running a backtest.',
      },
      {
        title: 'Configure parameters',
        kind: 'configure',
        body: 'Pick your strategy, risk per trade %, reward-to-risk target, spread, slippage, and in-sample ratio, then run the backtest to inspect metrics honestly.',
      },
    ],
  },
  {
    id: 'ascent_cross_domain',
    label: 'Cross-Domain Analysis',
    summary: 'Compare USGS quakes, NASA EONET hazards, and weather with Monte Carlo baselines.',
    tab: 'ascent_hub',
    ascentSection: 'cross_domain',
    keywords: ['cross domain', 'cross-domain', 'correlation', 'monte carlo', 'usgs', 'nasa', 'eonet'],
    steps: [
      {
        title: 'Pull public environmental feeds',
        kind: 'use',
        body: 'Refresh USGS quakes, NASA EONET events, and Open-Meteo data to search for temporal/spatial overlap.',
      },
      {
        title: 'Separate coincidence from evidence',
        kind: 'tip',
        body: 'Co-occurrence alone is never treated as proof—run the Monte Carlo baseline to test whether overlap differs from chance.',
      },
    ],
  },
  {
    id: 'archive',
    label: 'Case Archive',
    summary: 'Switch between active, paused, completed, and archived investigations.',
    tab: 'archive',
    keywords: ['archive', 'cases', 'case', 'saved', 'switch', 'reopen', 'delete', 'backup', 'history'],
    steps: [
      {
        title: 'Reopen or switch cases',
        kind: 'use',
        body: 'Browse every saved investigation with its document and link counts. Click any case to inspect or reopen it into the active workspace.',
      },
      {
        title: 'Safe archiving',
        kind: 'tip',
        body: 'Clearing the active workspace always archives the case first so you never lose verified evidence by accident.',
      },
    ],
  },
  {
    id: 'overview',
    label: 'Workspace Overview',
    summary: 'Your home dashboard showing case status, key counts, and quick actions.',
    tab: 'overview',
    keywords: ['overview', 'home', 'dashboard', 'start', 'main', 'welcome', 'clean slate'],
    steps: [
      {
        title: 'Start or resume an investigation',
        kind: 'use',
        body: 'Review your active research question, source count, and verified relationship count at a glance. Use the top-bar Find button (⌘K) anytime to jump anywhere in the app.',
      },
      {
        title: 'Check Full Mode vs Standalone',
        kind: 'configure',
        body: 'Look at the top-bar status pill: green Full Mode means the Express proxy is connected; amber Standalone means you are running offline with local browser storage.',
      },
    ],
  },
];

export const QUICK_GUIDE_IDS = [
  'trading_desk',
  'sources_proxy',
  'globe',
  'buu_updater',
  'adre',
  'ascent_weather',
];

export function findGuideDestination(rawQuery: string): GuideDestination[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const words = q.replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length >= 2);
  const stop = new Set([
    'take', 'me', 'to', 'the', 'how', 'do', 'use', 'where', 'is', 'are', 'show', 'go',
    'find', 'guide', 'tutorial', 'help', 'with', 'about', 'can', 'you', 'give', 'directions',
    'configure', 'setup', 'set', 'up', 'open', 'part', 'section', 'app', 'please', 'for', 'my',
  ]);
  const meaningful = words.filter((w) => !stop.has(w));
  const terms = meaningful.length ? meaningful : words;

  const scored = GUIDE_CATALOG.map((dest) => {
    let score = 0;
    const labelLow = dest.label.toLowerCase();
    const summaryLow = dest.summary.toLowerCase();

    if (q.includes(labelLow)) score += 10;
    for (const kw of dest.keywords) {
      if (q.includes(kw)) score += kw.includes(' ') ? 8 : 4;
    }
    for (const t of terms) {
      if (labelLow.includes(t)) score += 5;
      if (dest.keywords.some((kw) => kw.includes(t))) score += 3;
      if (summaryLow.includes(t)) score += 1;
    }
    return { dest, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 4).map((x) => x.dest);
}
