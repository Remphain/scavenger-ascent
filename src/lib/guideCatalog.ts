import type { AscentSectionKey } from '../types/ascent.ts';
import type { TabKey } from '../types/investigation.ts';
import type { AdreSubTabKey, UpgradeSubTabKey } from './navigation.ts';

export interface GuideStep {
  title: string;
  body: string;
  kind: 'navigate' | 'use' | 'configure' | 'tip';
  tab?: TabKey;
  ascentSection?: AscentSectionKey;
  adreSubTab?: AdreSubTabKey;
  upgradeSubTab?: UpgradeSubTabKey;
  targetSelectors?: string[];
  doHereHint?: string;
  autoAction?: 'focus_prompt' | 'scroll_target' | 'run_ingest' | 'generate_report';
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
  supportsAutoMode?: boolean;
  steps: GuideStep[];
}

export interface AppPlaceMapItem {
  id: string;
  where: string;
  whatToDo: string;
  guideId: string;
  tab: TabKey;
}

export const WHERE_TO_DO_WHAT_MAP: AppPlaceMapItem[] = [
  {
    id: 'ask',
    where: 'Overview (Start Here)',
    whatToDo: 'Type one clear question to begin a saved case, or pick up where you left off.',
    guideId: 'prompt_along',
    tab: 'overview',
  },
  {
    id: 'sources',
    where: 'Sources',
    whatToDo: 'See every document found, open original links, or paste your own text and URLs.',
    guideId: 'sources_proxy',
    tab: 'sources',
  },
  {
    id: 'evidence',
    where: 'Claims & Evidence',
    whatToDo: 'Click any claim to verify its quote, check "Evidence against", and view its 1–7 grade.',
    guideId: 'evidence',
    tab: 'evidence',
  },
  {
    id: 'report',
    where: 'Unbiased Report',
    whatToDo: 'Read confirmed facts separated from speculation, then save or export your report.',
    guideId: 'report',
    tab: 'report',
  },
  {
    id: 'archive_tools',
    where: 'Archive & Everyday Tools',
    whatToDo: 'Reopen saved investigations anytime, check a claim, study in Library, or use 3D Globe.',
    guideId: 'archive',
    tab: 'archive',
  },
];

export const GUIDE_CATALOG: GuideDestination[] = [
  {
    id: 'prompt_along',
    label: 'Walk Me Through As I Prompt',
    summary: 'Interactive 5-step tour that follows your prompt from question to sources, claims, and report.',
    tab: 'overview',
    supportsAutoMode: true,
    keywords: [
      'what do i do',
      'where',
      'start',
      'begin',
      'tutor',
      'walk me through',
      'walkthrough',
      'how to use',
      'how does this work',
      'teach me',
      'tour',
      'onboard',
      'prompt',
      'automatic',
    ],
    steps: [
      {
        title: '1. Type one neutral question here',
        kind: 'use',
        tab: 'overview',
        targetSelectors: [
          '[data-tutor="ask-input"]',
          '#clean-slate-question',
          '[aria-label="Investigation prompt"]',
        ],
        doHereHint: 'Type a question in the highlighted box and press Investigate.',
        autoAction: 'focus_prompt',
        body: 'Start in Overview by asking one neutral question—for example: "Who has identifiable financial interests?" Your case saves automatically as soon as you begin.',
      },
      {
        title: '2. Read the honest system status',
        kind: 'tip',
        tab: 'overview',
        targetSelectors: [
          '[data-tutor="missing-key-banner"]',
          '[data-tutor="preliminary-card"]',
          '[data-tutor="ask-form"]',
        ],
        doHereHint: 'Check whether a key is active or if keyless public search is running.',
        body: 'If no AI or search key is set up, SCAVENGER warns you clearly right here instead of inventing a smooth story, and only uses real keyless public databases.',
      },
      {
        title: '3. Check the real sources collected',
        kind: 'navigate',
        tab: 'sources',
        targetSelectors: [
          '[data-tutor="sources-search"]',
          '[data-tutor="sources-list"]',
        ],
        doHereHint: 'Inspect fetched documents or search additional public records here.',
        autoAction: 'scroll_target',
        body: 'Every article, academic paper, or public filing retrieved for your prompt lands in Sources. You can open original links directly or paste your own text.',
      },
      {
        title: '4. Click any claim & check Evidence against',
        kind: 'use',
        tab: 'evidence',
        targetSelectors: [
          '[data-tutor="evidence-claims"]',
        ],
        doHereHint: 'Open a claim to inspect its source link, 1–7 grade, and Evidence against.',
        autoAction: 'scroll_target',
        body: 'Claims extracted from sources live here. Single-origin claims stay labelled Proposed/Unproven (never Supported), and every card displays "Evidence against" (or states none found).',
      },
      {
        title: '5. Generate the balanced report',
        kind: 'use',
        tab: 'report',
        targetSelectors: [
          '[data-tutor="report-actions"]',
        ],
        doHereHint: 'Tap Generate Unbiased Report to separate facts from Speculation.',
        autoAction: 'scroll_target',
        body: 'Your final summary separates verified findings from Speculation / Unverified leads and shows any contradictions. Everything stays saved when you close and reopen the app.',
      },
    ],
  },
  {
    id: 'overview',
    label: 'Workspace Overview',
    summary: 'Your home base: ask a question, see saved case progress, or pick an everyday workspace.',
    tab: 'overview',
    supportsAutoMode: true,
    keywords: ['overview', 'home', 'dashboard', 'main', 'welcome', 'clean slate', 'question'],
    steps: [
      {
        title: 'Ask a question or open a saved dossier',
        kind: 'use',
        tab: 'overview',
        targetSelectors: [
          '[data-tutor="ask-input"]',
          '#clean-slate-question',
        ],
        doHereHint: 'Enter your research question in the highlighted box.',
        autoAction: 'focus_prompt',
        body: 'Use the prompt box to start a fresh case automatically. Every investigation is kept separate so sources never mix across topics.',
      },
      {
        title: 'Watch the top status bar',
        kind: 'configure',
        tab: 'overview',
        targetSelectors: ['header'],
        doHereHint: 'Use Find, Tutor, or Run Ingestion from the top bar anytime.',
        body: 'Full Mode means the server proxy is connected; Standalone means offline browser mode. Your Tutor button stays in the top bar whenever you want help.',
      },
    ],
  },
  {
    id: 'sources_proxy',
    label: 'Sources & Ingestion',
    summary: 'Find public articles, academic papers, and government filings, or paste your own text.',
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
      'link',
    ],
    steps: [
      {
        title: 'Search public sources or paste a link',
        kind: 'use',
        tab: 'sources',
        targetSelectors: ['[data-tutor="sources-search"]'],
        doHereHint: 'Type a topic and tap Ingest All, or paste an article link.',
        body: 'Run autonomous search across public sources, paste a direct web URL, or enter verbatim text manually into the vault.',
      },
      {
        title: 'Read documents & open original links',
        kind: 'tip',
        tab: 'sources',
        targetSelectors: ['[data-tutor="sources-list"]'],
        doHereHint: 'Tap any source card below to verify its text and Speculation/tone check.',
        body: 'Each card shows where the source came from, a clickable link to the original record, and whether its language is factual or speculative.',
      },
    ],
  },
  {
    id: 'evidence',
    label: 'Claims, Sources & Grades',
    summary: 'Inspect each extracted claim, open its source, review Evidence against, and grade 1–7.',
    tab: 'evidence',
    keywords: ['evidence', 'entity', 'entities', 'relationship', 'relationships', 'claim', 'claims', 'edge', 'edges', 'quote', 'counter', 'grade', 'approve', 'verify', 'speculation'],
    steps: [
      {
        title: 'Verify claims in the ledger',
        kind: 'use',
        tab: 'evidence',
        targetSelectors: ['[data-tutor="evidence-claims"]'],
        doHereHint: 'Check the quote, "Open source" link, and "Evidence against" on each card.',
        body: 'Every claim must show a verbatim quote naming both sides. Single-origin claims are never marked Supported, and unverified/hedged claims carry a Speculation label.',
      },
      {
        title: 'Review "Evidence against" separately',
        kind: 'configure',
        tab: 'evidence',
        targetSelectors: ['[data-tutor="evidence-claims"]'],
        doHereHint: 'Look for the "Evidence against" section at the bottom of each claim.',
        body: 'Every claim explicitly displays counter-evidence (or confirms "none found") so nothing contradicting the claim gets hidden.',
      },
    ],
  },
  {
    id: 'report',
    label: 'Unbiased Report & Critique',
    summary: 'Compile confirmed facts separately from speculation, open every source, and export.',
    tab: 'report',
    supportsAutoMode: true,
    keywords: ['report', 'summary', 'export', 'markdown', 'critique', 'red team', 'conclusion', 'findings', 'pdf'],
    steps: [
      {
        title: 'Generate & audit your report',
        kind: 'use',
        tab: 'report',
        targetSelectors: ['[data-tutor="report-actions"]'],
        doHereHint: 'Tap Generate Unbiased Report, then Run Adversarial Critique.',
        body: 'Generates a structured report separating Confirmed Findings from Speculation / Unverified Leads, plus an explicit "Evidence against" section.',
      },
      {
        title: 'Click any finding source & export',
        kind: 'tip',
        tab: 'report',
        targetSelectors: ['[data-tutor="report-actions"]'],
        doHereHint: 'Tap any blue source link inside the report or export Markdown / PDF.',
        body: 'If no relationships are approved yet, findings stay clearly marked as unverified leads rather than proven conclusions.',
      },
    ],
  },
  {
    id: 'tea_room',
    label: 'Check a Claim',
    summary: 'Test a statement or rumor directly against your saved documents and sources.',
    tab: 'tea_room',
    keywords: ['check a claim', 'tea room', 'rumor', 'fact check', 'verify statement', 'claim check'],
    steps: [
      {
        title: 'Test a statement against saved records',
        kind: 'use',
        tab: 'tea_room',
        targetSelectors: ['main'],
        doHereHint: 'Enter the statement you heard and compare it against your dossier.',
        body: 'Check a Claim lets you weigh a specific claim against primary records and see what supports it, what contradicts it, and what is still missing.',
      },
    ],
  },
  {
    id: 'library',
    label: 'Study & Library',
    summary: 'Browse plain-English guides, free academic articles, and saved notes.',
    tab: 'library',
    keywords: ['library', 'study', 'articles', 'read', 'guides', 'notes', 'books'],
    steps: [
      {
        title: 'Organize saved reports & study notes',
        kind: 'use',
        tab: 'library',
        targetSelectors: ['main'],
        doHereHint: 'Browse saved folders or search open-access reading materials.',
        body: 'Reports you save to Library and educational articles live neatly here for offline reading.',
      },
    ],
  },
  {
    id: 'chronology',
    label: 'Timeline & Squeeze Through',
    summary: 'Order events by date and trace documented actor-to-policy chains.',
    tab: 'chronology',
    keywords: ['timeline', 'chronology', 'event', 'events', 'date', 'squeeze', 'squeeze through', 'lobby', 'policy', 'bill'],
    steps: [
      {
        title: 'Log dated events in order',
        kind: 'use',
        tab: 'chronology',
        targetSelectors: ['main'],
        doHereHint: 'Add dated milestones with their source URL so sequence errors stand out.',
        body: 'Cause cannot follow effect. Record each event date, actor, and Squeeze Through policy link with its own citation.',
      },
    ],
  },
  {
    id: 'archive',
    label: 'Saved Cases & Archive',
    summary: 'Switch between active, paused, completed, and archived investigations.',
    tab: 'archive',
    keywords: ['archive', 'cases', 'case', 'saved', 'switch', 'reopen', 'delete', 'backup', 'history', 'reopening', 'close'],
    steps: [
      {
        title: 'Reopen or switch investigations anytime',
        kind: 'use',
        tab: 'archive',
        targetSelectors: ['main'],
        doHereHint: 'Tap any saved investigation card to resume right where you left off.',
        body: 'Every investigation saves automatically in your browser and server vault. Closing and reopening brings your active case right back.',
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
        title: 'Spin the 3D globe & inspect pinned sources',
        kind: 'use',
        tab: 'globe',
        targetSelectors: ['main'],
        doHereHint: 'Drag to spin and tap any glowing pin to open its source record.',
        body: 'Regions referenced in your dossier appear as markers on the globe. Tap a marker to view its supporting documents and links.',
      },
    ],
  },
  {
    id: 'trading_desk',
    label: 'Trading Desk (ASCENT)',
    summary: 'Paper trading simulator, risk gate checks, and live or CSV market bars.',
    tab: 'ascent_hub',
    ascentSection: 'trading_desk',
    keywords: ['trading desk', 'trade', 'trading', 'market', 'feed status', 'xauusd', 'gold', 'paper trade', 'risk gate', 'csv', 'ohlcv'],
    steps: [
      {
        title: 'Load real price data first',
        kind: 'use',
        tab: 'ascent_hub',
        ascentSection: 'trading_desk',
        targetSelectors: ['main'],
        doHereHint: 'Tap Fetch Market or Import CSV before simulating a trade.',
        body: 'Fetch live OHLCV bars in Full Mode or import a CSV file offline. The independent Risk Gate checks every setup before logging it.',
      },
    ],
  },
  {
    id: 'business_retail',
    label: 'Business & Retail',
    summary: 'Track shop sales, margins, and stock health in plain numbers.',
    tab: 'business_retail',
    keywords: ['business', 'retail', 'shop', 'sales', 'margin', 'stock', 'inventory', 'store'],
    steps: [
      {
        title: 'Monitor shop numbers & margins',
        kind: 'use',
        tab: 'business_retail',
        targetSelectors: ['main'],
        doHereHint: 'Enter products or sales entries to calculate margins automatically.',
        body: 'Built for everyday retail tracking without spreadsheet clutter.',
      },
    ],
  },
  {
    id: 'qr_distribution',
    label: 'Backup & Phone QR',
    summary: 'Download full backups or open your workspace on another device via QR code.',
    tab: 'qr_distribution',
    keywords: ['qr', 'phone', 'mobile', 'backup', 'share', 'export', 'install', 'pwa'],
    steps: [
      {
        title: 'Share or install on your phone',
        kind: 'use',
        tab: 'qr_distribution',
        targetSelectors: ['main'],
        doHereHint: 'Scan the QR code or verify the standalone download.',
        body: 'Use this view to send your app link to a phone or inspect release verification details.',
      },
    ],
  },
  {
    id: 'buu_updater',
    label: 'Buu Updater & Packs',
    summary: 'Safe 4-step capability updater and JSON upgrade packs.',
    tab: 'upgrades',
    upgradeSubTab: 'buu_updater',
    keywords: ['buu', 'updater', 'update', 'absorb', 'digest', 'sweet', 'consume', 'rollback', 'pack', 'packs', 'json'],
    steps: [
      {
        title: 'Run the 4-step capability updater',
        kind: 'use',
        tab: 'upgrades',
        upgradeSubTab: 'buu_updater',
        targetSelectors: ['main'],
        doHereHint: 'Follow steps 1 through 4 (Absorb -> Digest -> Sweet -> Consume).',
        body: 'Updates only the mutable capability manifest while keeping your investigations and evidence rules untouched.',
      },
    ],
  },
  {
    id: 'adre',
    label: 'ADRE Studio & Chat',
    summary: 'Ingest scripts, cross-reference stories, chat naturally, and learn writing craft.',
    tab: 'adre',
    keywords: ['adre', 'script', 'scripts', 'story', 'andre', 'chat', 'glossary', 'forage', 'writing'],
    steps: [
      {
        title: 'Load scripts & open ADRE Chat',
        kind: 'use',
        tab: 'adre',
        targetSelectors: ['main'],
        doHereHint: 'Paste or upload any script—ADRE cross-references it automatically.',
        body: 'Every loaded script enriches ADRE Chat and the writing tutor without extra manual setup.',
      },
    ],
  },
  {
    id: 'ascent_weather',
    label: 'Worldwide Weather & Hazards',
    summary: 'Monitor global city forecasts, storms, earthquakes, and NASA EONET events.',
    tab: 'ascent_hub',
    ascentSection: 'weather',
    keywords: ['weather', 'forecast', 'rain', 'wind', 'storm', 'temperature', 'city', 'hazard', 'earthquake', 'wildfire'],
    steps: [
      {
        title: 'Refresh live global weather',
        kind: 'use',
        tab: 'ascent_hub',
        ascentSection: 'weather',
        targetSelectors: ['main'],
        doHereHint: 'Tap Refresh Weather or add any city to your watch list.',
        body: 'Pulls real-time Open-Meteo forecasts and links right beside live USGS & NASA hazard feeds.',
      },
    ],
  },
  {
    id: 'ai_engine',
    label: 'AI Engine & Key Status',
    summary: 'See which AI/search providers are configured, healthy, or missing a key.',
    tab: 'ai_engine',
    keywords: ['ai', 'engine', 'model', 'gemini', 'openrouter', 'groq', 'ollama', 'openai', 'router', 'failover', 'api key', 'key', 'provider'],
    steps: [
      {
        title: 'Inspect configured AI & search keys',
        kind: 'configure',
        tab: 'ai_engine',
        targetSelectors: ['main'],
        doHereHint: 'Check which providers show a green active key vs. missing.',
        body: 'Keys live safely in server environment settings—never pasted into browser forms. When no key is active, SCAVENGER warns you and relies solely on keyless public databases.',
      },
    ],
  },
  {
    id: 'research_gateways',
    label: 'arXiv & PubMed Gateways',
    summary: 'Pick an arXiv field, fill an exact search prompt, and open permitted preprints.',
    tab: 'education',
    keywords: ['arxiv', 'pubmed', 'preprint', 'paper', 'papers', 'download', 'cs.cl', 'econ', 'q-fin'],
    steps: [
      {
        title: 'Pick an arXiv Field & Exact Prompt',
        kind: 'use',
        tab: 'education',
        targetSelectors: ['[data-tutor="arxiv-gateway"]'],
        doHereHint: 'Tap a preset (like Claim Verification cs.CL) or pick a Field and tap Check.',
        body: 'Choose a matching arXiv field, fill or copy the exact search prompt, and open verified records or PDF links manually before uploading to Sources.',
      },
    ],
  },
];

export const QUICK_GUIDE_IDS = [
  'prompt_along',
  'sources_proxy',
  'evidence',
  'report',
  'archive',
  'trading_desk',
];

export function findGuideDestination(rawQuery: string): GuideDestination[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const words = q.replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length >= 2);
  const stop = new Set([
    'take', 'me', 'to', 'the', 'how', 'do', 'use', 'is', 'are', 'show', 'go',
    'find', 'guide', 'tutorial', 'help', 'with', 'about', 'can', 'you', 'give', 'directions',
    'configure', 'setup', 'set', 'up', 'open', 'part', 'section', 'app', 'please', 'for', 'my',
    'this', 'that', 'step', 'tutor', 'i',
  ]);
  const meaningful = words.filter((w) => !stop.has(w));
  const terms = meaningful.length ? meaningful : words;

  const scored = GUIDE_CATALOG.map((dest) => {
    let score = 0;
    const labelLow = dest.label.toLowerCase();
    const summaryLow = dest.summary.toLowerCase();

    if (q.includes(labelLow)) score += 12;
    for (const kw of dest.keywords) {
      if (q.includes(kw)) score += kw.includes(' ') ? 9 : 4;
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

/**
 * Classifies whether user input inside the Tutor pop-up is asking how/where to
 * use the app vs. asking a real-world investigation prompt to run & learn on.
 */
export function classifyTutorPrompt(rawInput: string): {
  intent: 'app_help' | 'investigate_topic';
  matches: GuideDestination[];
} {
  const q = rawInput.trim().toLowerCase();
  const appHelpSignal =
    /\b(what do i do|where do i|where is|how do i|how to|walk me|walkthrough|tutor|guide|tutorial|show me|take me|open |sources|evidence|report|archive|trading|globe|buu|adre|weather|settings|api key|missing key|backup|qr|library|explain the app|what is this)\b/i.test(
      q
    );
  const matches = findGuideDestination(rawInput);

  if (appHelpSignal && matches.length > 0) {
    return { intent: 'app_help', matches };
  }
  if (appHelpSignal) {
    return {
      intent: 'app_help',
      matches: [GUIDE_CATALOG[0]],
    };
  }
  if (matches.length > 0 && q.split(/\s+/).length <= 3) {
    return { intent: 'app_help', matches };
  }
  return {
    intent: 'investigate_topic',
    matches: matches.length ? matches : [GUIDE_CATALOG[0]],
  };
}
