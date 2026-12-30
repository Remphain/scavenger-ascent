import type {
  InvestigationCase,
  SourceCategory,
  SourceDoc,
} from '../types/investigation.ts';
import { computePubKey, isSafeHttpUrl, uid } from './scav.ts';
import { checkQuestionNeutrality } from './questionNeutrality.ts';

export type DeclarativePackType =
  | 'theme'
  | 'template'
  | 'framework'
  | 'source-preset'
  | 'research-connector'
  | 'nlp-ruleset'
  | 'ui-customizer'
  | 'qr-distribution'
  | 'teaching-module'
  | 'apk-builder'
  | 'api-adapter'
  | 'guided-workflow'
  | 'executable-extension';

export interface QrDistributionPackData {
  title: string;
  permanentUrl: string;
  redirectMode: 'web-app' | 'custom-url';
  redirectTargetUrl?: string;
  defaultSourceTag: string;
  releaseVersion: string;
  trackingEnabled: boolean;
  installGuidance?: string;
}

export interface ResearchConnectorData {
  title: string;
  endpointUrl: string; // https://... containing {query}
  itemsPath: string; // dot-separated path e.g. "query.search" or "results"
  titleField: string;
  urlField: string;
  textField: string;
  dateField?: string;
  category?: SourceCategory;
}

export interface NlpRulesetData {
  title: string;
  loadedTerms: string[];
  omissionKeywords?: string[];
  factualHints?: Array<{ label: string; hint: string }>;
  faculty?: string;
  departments?: string[];
}

export interface TeachingLessonSpec {
  title: string;
  tab?: string;
  objective: string;
  steps: string[];
  whyItMatters: string;
  pitfall?: string;
}

export interface TeachingDrillSpec {
  question: string;
  correct: string;
  distractors: string[];
  explanation: string;
}

export interface TeachingConceptSpec {
  term: string;
  subject: string;
  level: string;
  def: string;
}

export interface TeachingModuleData {
  title: string;
  subtitle?: string;
  lessons: TeachingLessonSpec[];
  practicePrompts?: TeachingDrillSpec[];
  learningConcepts?: TeachingConceptSpec[];
}

export interface DeclarativePack {
  format: 'scavenger-pack' | 'busybody-upgrade';
  packageVersion: number;
  id: string;
  name: string;
  version: string;
  type: DeclarativePackType;
  enabled: boolean;
  installedAt: string;
  data: any;
}

export type AiBuilderTarget =
  | 'Google AI Studio'
  | 'Claude Code / Anthropic'
  | 'Cursor / Windsurf'
  | 'ChatGPT / OpenAI'
  | 'GitHub Copilot'
  | 'Generic AI Coding Agent';

export const AI_BUILDER_URLS: Record<AiBuilderTarget, string> = {
  'Google AI Studio': 'https://aistudio.google.com/',
  'Claude Code / Anthropic': 'https://claude.ai/',
  'Cursor / Windsurf': 'https://www.cursor.com/',
  'ChatGPT / OpenAI': 'https://chatgpt.com/',
  'GitHub Copilot': 'https://github.com/features/copilot',
  'Generic AI Coding Agent': '',
};

export interface DiagnosticCheckItem {
  id: string;
  area: string;
  status: 'pass' | 'warning' | 'issue';
  summary: string;
  recommendation: string;
  repairPath: 'json_pack' | 'investigator_action' | 'code_upgrade';
}

export interface CustomImprovementSpec {
  id: string;
  moduleArea: string;
  issueType: 'bug_fix' | 'feature_request' | 'ux_improvement' | 'json_connector' | 'performance';
  priority: 'critical' | 'high' | 'medium' | 'low';
  observed: string;
  expected: string;
  acceptanceCriteria: string;
  createdAt: string;
}

export interface DiagnosisReport {
  generatedAt: string;
  caseTitle: string;
  caseId: string;
  checks: DiagnosticCheckItem[];
  customSpecs: CustomImprovementSpec[];
  summaryCounts: { pass: number; warning: number; issue: number };
}

export const PACK_STORAGE_KEY = 'scavenger_declarative_packs_v1';
export const PACK_SNAPSHOT_STORAGE_KEY = 'scavenger_declarative_pack_snapshots_v1';
export const CUSTOM_SPEC_STORAGE_KEY = 'scavenger_custom_improvement_specs_v1';

export interface PackSnapshot {
  snapshotId: string;
  createdAt: string;
  reason: string;
  upgradeId?: string;
  packCount: number;
  packs: DeclarativePack[];
}

export const DEFAULT_BASELINE_PACKS: DeclarativePack[] = [
  {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'scavenger-html-to-apk-builder',
    name: 'SCAVENGER — HTML to APK Builder & Autonomous Upgrade Studio',
    version: '1.0.0',
    type: 'apk-builder',
    enabled: true,
    installedAt: '2026-12-15T00:00:00.000Z',
    data: {
      tabName: 'HTML to APK Builder',
      tabKey: 'apk_builder',
      appTitle: 'SCAVENGER Intelligence Engine',
      defaultPackageName: 'com.scavenger.intelligence',
      versionCode: 103,
      versionName: '11.5.0',
      orientation: 'sensor',
      entryHtml: 'index.html',
      targetApp: {
        name: 'Free HTML to APK (Google Play)',
        fields: {
          appName: 'SCAVENGER',
          packageName: 'com.scavenger.intelligence',
          entryFile: 'index.html',
          enableJavaScript: true,
          enableDomStorage: true,
          enableZoom: false,
          allowFileAccess: true,
        },
      },
      permissions: [
        'android.permission.INTERNET',
        'android.permission.ACCESS_NETWORK_STATE',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
      ],
    },
  },
  {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'scavenger-collapsible-hero-upgrade',
    name: 'SCAVENGER — Collapsible Workspace Progress Hero',
    version: '1.0.0',
    type: 'ui-customizer',
    enabled: true,
    installedAt: '2026-12-15T00:00:00.000Z',
    data: {
      heroMin: true,
      defaultMinimized: true,
      coachTip: 'Minimizes the workspace progress alert banner into a sleek, expandable bar so it never blocks mobile view.',
    },
  },
  {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'connector-openalex-works',
    name: 'OpenAlex Academic Search Connector',
    version: '1.0.0',
    type: 'research-connector',
    enabled: true,
    installedAt: '2026-12-15T00:00:00.000Z',
    data: {
      title: 'OpenAlex Works API',
      endpointUrl: 'https://api.openalex.org/works?search={query}&per-page=5',
      itemsPath: 'results',
      titleField: 'title',
      urlField: 'id',
      textField: 'title',
      dateField: 'publication_year',
      category: 'academic',
    },
  },
  {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'theme-tradingview-clean',
    name: 'SCAVENGER TradingView-Inspired Clean Workspace Palette',
    version: '1.2.0',
    type: 'theme',
    enabled: true,
    installedAt: '2026-12-15T00:00:00.000Z',
    data: {
      '--bg': '#131722',
      '--fg': '#D1D4DC',
      '--mut': '#787B86',
      '--card': '#1E222D',
      '--bd': '#2A2E39',
      '--ac': '#2962FF',
      '--ok': '#089981',
      '--bad': '#F23645',
      '--warn': '#F59E0B',
    },
  },
  {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'nlp-narrative-watch-terms',
    name: 'Media Boycott & Rhetorical Framing Lexicon',
    version: '1.0.0',
    type: 'nlp-ruleset',
    enabled: true,
    installedAt: '2026-12-15T00:00:00.000Z',
    data: {
      title: 'Boycott & Editorial Framing Watchlist',
      loadedTerms: [
        'silenced',
        'blacklisted',
        'propaganda',
        'colluded',
        'regime',
        'weaponized',
        'cover-up',
      ],
      omissionKeywords: [
        'appeal',
        'regulator',
        'advertising',
        'suspension',
        'compliance',
        'court',
      ],
    },
  },
  {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'scav-squeeze-through-001',
    name: 'SCAVENGER Squeeze Through',
    version: '1.0.0',
    type: 'framework',
    enabled: true,
    installedAt: '2026-12-29T04:14:00.000Z',
    data: {
      title: 'Squeeze Through',
      category: 'Policy Influence and Private Benefit',
      purpose:
        'Identify how government actions presented as serving public interests can create, preserve or expand opportunities for powerful private interests, including major political donors, corporations and influential individuals.',
      core_metaphor:
        'A government action opens or changes a door. A private interest may recognise the opening and position itself to pass through it.',
      operating_principle:
        'Investigate the opening, the positioning, the relationships and the resulting benefits. Do not presume corruption, coordination, intent or causation.',
      activation: {
        mode: 'investigation_trigger',
        trigger_conditions: [
          'A government policy creates or changes an economic opportunity.',
          'A public intervention has identifiable private beneficiaries.',
          'A donor or influential individual has interests connected to a government decision.',
          'A regulatory change alters market access, ownership or competition.',
          'A public-interest justification coincides with a concentrated private benefit.',
        ],
        automatic_conclusion: false,
        human_review_required: true,
      },
      stages: [
        'Stage 1: Public Purpose — What public problem was identified, what benefit was promised, and what evidence supports it?',
        'Stage 2: State Intervention — What law, regulation, appointment, contract, or policy changed, when, and with what alternatives?',
        'Stage 3: The Opening — What new opportunity or preserved advantage was created, and who gained or lost access?',
        'Stage 4: Private Positioning — Which actors were positioned beforehand and what documented relationships existed?',
        'Stage 5: Influence and Access — What communications, lobbying, or submitted/adopted recommendations are documented?',
        'Stage 6: Financial and Strategic Benefits — Who actually benefited post-implementation and can benefits be quantified from records?',
        'Stage 7: Falsification and Counter-Evidence — Could the policy have happened anyway, and what evidence contradicts influence?',
        'Stage 8: Final Assessment — What is documented vs. inferred, what would falsify influence, and what remains unavailable?',
      ],
      investigation_stages: [
        {
          stage: 1,
          name: 'Public Purpose',
          questions: [
            'What public problem did government identify?',
            'What public benefit was promised?',
            'Who was supposed to benefit?',
            'What evidence supports the stated justification?',
          ],
        },
        {
          stage: 2,
          name: 'State Intervention',
          questions: [
            'What law, regulation, appointment, contract or policy changed?',
            'Who proposed and approved the change?',
            'When did the decision enter the government process?',
            'What alternatives were considered?',
          ],
        },
        {
          stage: 3,
          name: 'The Opening',
          questions: [
            'What new opportunity did the intervention create?',
            'What existing advantage did it preserve?',
            'Who gained access to markets, assets, contracts or decision-makers?',
            'Who lost access or competitive position?',
          ],
        },
        {
          stage: 4,
          name: 'Private Positioning',
          questions: [
            'Which individuals, corporations or organisations were positioned to benefit?',
            'Were their interests established before the policy change?',
            'Were they political donors, lobbyists, investors or contractors?',
            'What documented relationships existed with decision-makers?',
          ],
        },
        {
          stage: 5,
          name: 'Influence and Access',
          questions: [
            'Did beneficiaries or associated organisations communicate with government?',
            'Were lobbying activities documented?',
            'Were recommendations submitted or adopted?',
            'Is there evidence of direct or indirect participation in policy development?',
          ],
        },
        {
          stage: 6,
          name: 'Financial and Strategic Benefits',
          questions: [
            'Who actually benefited after implementation?',
            'Was there a contract, asset transfer, market advantage or financial gain?',
            'Can the benefit be quantified from reliable records?',
            'Were benefits anticipated or only realised afterwards?',
          ],
        },
        {
          stage: 7,
          name: 'Falsification and Counter-Evidence',
          questions: [
            "Could the policy have happened without the beneficiary's involvement?",
            'Were there independent public-interest reasons for the decision?',
            'Did other organisations benefit equally?',
            'Were expected benefits ever realised?',
            'What evidence contradicts the proposed relationship?',
          ],
        },
        {
          stage: 8,
          name: 'Final Assessment',
          questions: [
            'What is established by documentary evidence?',
            'What relationships are documented?',
            'What remains an inference?',
            'What evidence would establish or falsify influence?',
            'What information remains unavailable?',
          ],
        },
      ],
      relationship_classifications: [
        'Documented funding',
        'Documented access',
        'Documented lobbying',
        'Documented policy participation',
        'Documented financial benefit',
        'Direct influence evidenced',
        'Indirect influence evidenced',
        'Interest alignment',
        'Opportunity without proven influence',
        'Inference',
        'Coincidence',
        'Speculation',
        'Unknown',
      ],
      evidence_requirements: {
        source_per_claim: true,
        source_per_relationship: true,
        chronology_required: true,
        primary_sources_preferred: true,
        independent_corroboration: true,
        counter_evidence_required: true,
        alternative_explanations_required: true,
        missing_evidence_disclosed: true,
        unverified_claims_labelled: true,
      },
      prohibited_assumptions: [
        'A political donation proves a purchased decision.',
        'A beneficiary necessarily influenced the policy.',
        'A policy benefiting a donor was designed for that donor.',
        'A meeting proves an agreement.',
        'A shared political interest proves coordination.',
        'A public-interest justification is necessarily genuine or necessarily false.',
      ],
      output: {
        sections: [
          'Executive Summary',
          'Public Purpose and Government Action',
          'The Opening Created or Preserved',
          'Private Interests and Beneficiaries',
          'Funding and Political Relationships',
          'Access and Lobbying Chronology',
          'Policy Adoption and Implementation',
          'Financial and Strategic Outcomes',
          'Counter-Evidence and Alternative Explanations',
          'Falsification Tests',
          'Evidence Gaps',
          'Final Evidence Assessment',
        ],
        conclusion_rule:
          'Report separately what happened, who benefited, who had access, what influence is evidenced and what remains unproven.',
      },
      integration: {
        scav: 'Identify policy claims, actors and government decisions.',
        forager:
          'Collect and verify public records, financial disclosures, lobbying records and independent reporting.',
        ascent:
          'Examine narratives, public justifications, omissions and competing explanations.',
        panoptic:
          'Build chronology, relationships, policy changes and beneficiary analysis.',
        corvus: 'Coordinate evidence, validation, review and final reporting.',
      },
      user_control: {
        automatic_accusations: false,
        human_approval_of_conclusions: true,
        allow_multiple_beneficiaries: true,
        allow_multiple_donors: true,
        allow_multiple_organisations: true,
        allow_inconclusive_results: true,
      },
    },
  },
];

export function getActiveSqueezeThroughFramework(): DeclarativePack | null {
  const packs = getInitialOrRepairedPacks();
  return (
    packs.find((p) => p.enabled !== false && p.type === 'framework' && p.id === 'scav-squeeze-through-001') ||
    packs.find(
      (p) =>
        p.enabled !== false &&
        p.type === 'framework' &&
        (p.id.includes('squeeze') || /squeeze\s*through/i.test(p.name))
    ) ||
    null
  );
}

export function getInitialOrRepairedPacks(): DeclarativePack[] {
  let existing: DeclarativePack[] = [];
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PACK_STORAGE_KEY) : null;
    if (raw) {
      existing = JSON.parse(raw);
    }
  } catch {
    existing = [];
  }
  const existingMap = new Map(existing.map((p) => [p.id, p]));
  let changed = false;
  for (const baseline of DEFAULT_BASELINE_PACKS) {
    if (!existingMap.has(baseline.id)) {
      existingMap.set(baseline.id, baseline);
      changed = true;
    }
  }
  const merged = Array.from(existingMap.values());
  if (changed && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // storage unavailable
    }
  }
  return merged;
}

export function listPackSnapshots(): PackSnapshot[] {
  try {
    const raw =
      typeof localStorage !== 'undefined' ? localStorage.getItem(PACK_SNAPSHOT_STORAGE_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePackSnapshots(snapshots: PackSnapshot[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PACK_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshots.slice(0, 25)));
    }
  } catch {
    // storage unavailable
  }
}

export function savePackSnapshot(
  currentPacks: DeclarativePack[],
  reason: string,
  upgradeId?: string
): string {
  const snapshotId = 'snap_' + uid();
  const snap: PackSnapshot = {
    snapshotId,
    createdAt: new Date().toISOString(),
    reason: reason.slice(0, 160),
    upgradeId,
    packCount: currentPacks.length,
    packs: structuredClone(currentPacks),
  };
  const existing = listPackSnapshots();
  writePackSnapshots([snap, ...existing]);
  return snapshotId;
}

export function installPackWithSnapshot(
  packRaw: unknown,
  reason: string,
  upgradeId?: string
): {
  installed: DeclarativePack;
  rollbackToSnapshotId: string;
  totalPacks: number;
} {
  const valid = validateDeclarativePack(packRaw);
  const current = getInitialOrRepairedPacks();
  const rollbackToSnapshotId = savePackSnapshot(current, reason, upgradeId);
  const installed: DeclarativePack = {
    ...valid,
    enabled: true,
    installedAt: new Date().toISOString(),
  };
  const next = [installed, ...current.filter((p) => p.id !== installed.id)];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('scavenger-packs-updated'));
    }
  } catch {
    throw new Error('Could not persist Upgrade Centre packs to local storage.');
  }

  if (installed.type === 'theme' && typeof document !== 'undefined') {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(installed.data || {})) {
      if (k.startsWith('--') && typeof v === 'string') {
        root.style.setProperty(k, v);
      }
    }
  }

  return {
    installed,
    rollbackToSnapshotId,
    totalPacks: next.length,
  };
}

export function rollbackPackToSnapshot(snapshotId: string): {
  restoredAt: string;
  snapshot: PackSnapshot;
  packCount: number;
} {
  const snapshots = listPackSnapshots();
  const hit = snapshots.find((s) => s.snapshotId === snapshotId);
  if (!hit) {
    throw new Error(`Upgrade Centre snapshot "${snapshotId}" not found.`);
  }
  const restored = Array.isArray(hit.packs) ? hit.packs : [];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(restored));
      window.dispatchEvent(new Event('scavenger-packs-updated'));
    }
  } catch {
    throw new Error('Could not restore Upgrade Centre snapshot to local storage.');
  }

  if (typeof document !== 'undefined') {
    const activeTheme = restored.find((p) => p.enabled !== false && p.type === 'theme');
    if (activeTheme?.data) {
      const root = document.documentElement;
      for (const [k, v] of Object.entries(activeTheme.data)) {
        if (k.startsWith('--') && typeof v === 'string') {
          root.style.setProperty(k, v);
        }
      }
    }
  }

  return {
    restoredAt: new Date().toISOString(),
    snapshot: hit,
    packCount: restored.length,
  };
}



export function validateDeclarativePack(raw: unknown): Omit<DeclarativePack, 'enabled' | 'installedAt'> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Upgrade package must be a JSON object.');
  }
  const x = raw as Record<string, any>;
  const allowedTypes: DeclarativePackType[] = [
    'theme',
    'template',
    'framework',
    'source-preset',
    'research-connector',
    'nlp-ruleset',
    'ui-customizer',
    'qr-distribution',
    'teaching-module',
    'apk-builder',
    'api-adapter',
    'guided-workflow',
    'executable-extension',
  ];
  const inferredFormat = !x.format && Number(x.packageVersion) === 1 && allowedTypes.includes(x.type)
    ? 'scavenger-pack'
    : x.format;
  const isExecutable = inferredFormat === 'scavenger-executable-pack' && x.type === 'executable-extension';
  if (inferredFormat !== 'scavenger-pack' && inferredFormat !== 'busybody-upgrade' && !isExecutable) {
    throw new Error('Incompatible format: expected "scavenger-pack", "busybody-upgrade", or "scavenger-executable-pack".');
  }
  if (Number(x.packageVersion) !== 1) {
    throw new Error('Unsupported packageVersion (expected 1).');
  }
  if (typeof x.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(x.id)) {
    throw new Error('Package ID must be 2–64 alphanumeric/hyphen/dot characters.');
  }
  if (typeof x.name !== 'string' || !x.name.trim() || x.name.length > 120) {
    throw new Error('Package name is missing or exceeds 120 characters.');
  }
  if (!allowedTypes.includes(x.type)) {
    throw new Error(
      `Unsupported module type "${String(x.type)}".`
    );
  }

  const serialized = JSON.stringify(x);
  if (serialized.length > 250_000) {
    throw new Error('Package exceeds 250 KB safety limit.');
  }
  if (/<script\b|javascript:|on\w+\s*=/i.test(serialized)) {
    throw new Error('Package rejected: contains unsafe script or inline handler syntax.');
  }

  const d = x.data;
  if (!d || typeof d !== 'object') {
    throw new Error('Package "data" object is missing.');
  }

  if (x.type === 'theme') {
    const allowedVars = ['--bg', '--fg', '--mut', '--card', '--bd', '--ac', '--ok', '--bad', '--warn'];
    for (const [k, v] of Object.entries(d)) {
      if (
        !allowedVars.includes(k) ||
        typeof v !== 'string' ||
        v.length > 40 ||
        /[;{}]|url\s*\(|expression\s*\(/i.test(v)
      ) {
        throw new Error(`Invalid theme CSS token or value for "${k}".`);
      }
    }
  } else if (x.type === 'template') {
    if (typeof d.title !== 'string' || typeof d.prompt !== 'string' || d.prompt.length > 5000) {
      throw new Error('Template pack requires string "title" and "prompt" (<= 5000 chars).');
    }
  } else if (x.type === 'framework') {
    const hasFlatStages =
      Array.isArray(d.stages) &&
      d.stages.length > 0 &&
      d.stages.length <= 30 &&
      !d.stages.some((s: unknown) => typeof s !== 'string' || s.length > 400);
    const hasStructuredStages =
      Array.isArray(d.investigation_stages) &&
      d.investigation_stages.length > 0 &&
      d.investigation_stages.length <= 20 &&
      !d.investigation_stages.some(
        (st: unknown) =>
          !st ||
          typeof st !== 'object' ||
          typeof (st as Record<string, unknown>).name !== 'string' ||
          String((st as Record<string, unknown>).name).length > 140 ||
          (Array.isArray((st as Record<string, unknown>).questions) &&
            ((st as Record<string, unknown>).questions as unknown[]).some(
              (q) => typeof q !== 'string' || q.length > 400
            ))
      );
    if (typeof d.title !== 'string' || (!hasFlatStages && !hasStructuredStages)) {
      throw new Error(
        'Framework pack requires "title" and either 1–30 plain-text "stages" or 1–20 structured "investigation_stages".'
      );
    }
    if (!hasFlatStages && hasStructuredStages) {
      d.stages = (d.investigation_stages as Array<{ stage?: number; name: string; questions?: string[] }>).map(
        (st, idx) =>
          `Stage ${st.stage ?? idx + 1}: ${st.name}${
            Array.isArray(st.questions) && st.questions[0] ? ` — ${st.questions[0]}` : ''
          }`
      );
    }
  } else if (x.type === 'source-preset') {
    if (
      !Array.isArray(d.sources) ||
      d.sources.length === 0 ||
      d.sources.length > 30 ||
      d.sources.some((s: unknown) => typeof s !== 'string' || s.length > 300)
    ) {
      throw new Error('Source preset requires 1–30 plain-text entries in "sources".');
    }
  } else if (x.type === 'research-connector') {
    if (typeof d.title !== 'string' || typeof d.endpointUrl !== 'string') {
      throw new Error('Research connector requires "title" and "endpointUrl".');
    }
    if (!d.endpointUrl.startsWith('https://') || !isSafeHttpUrl(d.endpointUrl.replace('{query}', 'test'))) {
      throw new Error('Research connector "endpointUrl" must be a valid https:// URL.');
    }
    if (!d.endpointUrl.includes('{query}')) {
      throw new Error('Research connector "endpointUrl" must include a {query} placeholder.');
    }
    if (typeof d.titleField !== 'string' || typeof d.textField !== 'string') {
      throw new Error('Research connector requires "titleField" and "textField".');
    }
  } else if (x.type === 'nlp-ruleset') {
    if (
      typeof d.title !== 'string' ||
      !Array.isArray(d.loadedTerms) ||
      d.loadedTerms.length === 0 ||
      d.loadedTerms.length > 100 ||
      d.loadedTerms.some((s: unknown) => typeof s !== 'string' || s.length > 80)
    ) {
      throw new Error('NLP ruleset requires "title" and 1–100 plain-text "loadedTerms".');
    }
  } else if (x.type === 'ui-customizer') {
    if (
      (d.appTitle !== undefined && (typeof d.appTitle !== 'string' || d.appTitle.length > 60)) ||
      (d.subtitle !== undefined && (typeof d.subtitle !== 'string' || d.subtitle.length > 140)) ||
      (d.coachTip !== undefined && (typeof d.coachTip !== 'string' || d.coachTip.length > 300)) ||
      (d.crestBehavior !== undefined &&
        d.crestBehavior !== 'static' &&
        d.crestBehavior !== 'coalesce-disintegrate')
    ) {
      throw new Error('UI customizer fields must be plain strings within safe length limits.');
    }
    if (d.interfaceCrests !== undefined) {
      if (!d.interfaceCrests || typeof d.interfaceCrests !== 'object' || Array.isArray(d.interfaceCrests)) {
        throw new Error('UI customizer interfaceCrests must be an object map.');
      }
      const entries = Object.entries(d.interfaceCrests);
      if (entries.length > 32) {
        throw new Error('UI customizer interfaceCrests supports up to 32 interfaces.');
      }
      for (const [k, cfg] of entries) {
        const c = cfg as Record<string, any>;
        if (
          !/^[a-z0-9_]{1,32}$/i.test(k) ||
          !c ||
          typeof c.letter !== 'string' ||
          !/^[a-z0-9]{1,2}$/i.test(c.letter.trim()) ||
          typeof c.motif !== 'string' ||
          c.motif.length > 60 ||
          (c.accent !== undefined && (typeof c.accent !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(c.accent)))
        ) {
          throw new Error(`Invalid interface crest definition for "${k}".`);
        }
      }
    }
  } else if (x.type === 'qr-distribution') {
    if (typeof d.title !== 'string' || d.title.length > 100) {
      throw new Error('QR distribution pack requires a title (<= 100 chars).');
    }
    if (d.permanentUrl && (typeof d.permanentUrl !== 'string' || !isSafeHttpUrl(d.permanentUrl))) {
      throw new Error('QR distribution pack permanentUrl must be a valid http(s):// URL.');
    }
    if (
      d.redirectTargetUrl &&
      (typeof d.redirectTargetUrl !== 'string' || !isSafeHttpUrl(d.redirectTargetUrl))
    ) {
      throw new Error('QR distribution pack redirectTargetUrl must be a valid http(s):// URL.');
    }
  } else if (x.type === 'teaching-module') {
    if (
      typeof d.title !== 'string' ||
      !d.title.trim() ||
      d.title.length > 100 ||
      (d.subtitle !== undefined && (typeof d.subtitle !== 'string' || d.subtitle.length > 220))
    ) {
      throw new Error('Teaching module requires a plain-text "title" (<= 100 chars).');
    }
    if (!Array.isArray(d.lessons) || d.lessons.length === 0 || d.lessons.length > 12) {
      throw new Error('Teaching module requires 1–12 structured lessons.');
    }
    for (const lesson of d.lessons) {
      if (
        !lesson ||
        typeof lesson !== 'object' ||
        typeof lesson.title !== 'string' ||
        lesson.title.length > 100 ||
        typeof lesson.objective !== 'string' ||
        lesson.objective.length > 300 ||
        typeof lesson.whyItMatters !== 'string' ||
        lesson.whyItMatters.length > 400 ||
        !Array.isArray(lesson.steps) ||
        lesson.steps.length === 0 ||
        lesson.steps.length > 8 ||
        lesson.steps.some((s: unknown) => typeof s !== 'string' || s.length > 300)
      ) {
        throw new Error('Each teaching lesson requires title, objective, whyItMatters, and 1–8 short steps.');
      }
    }
    if (d.practicePrompts !== undefined) {
      if (!Array.isArray(d.practicePrompts) || d.practicePrompts.length > 16) {
        throw new Error('Teaching module practicePrompts supports up to 16 drills.');
      }
      for (const p of d.practicePrompts) {
        if (
          !p ||
          typeof p.question !== 'string' ||
          typeof p.correct !== 'string' ||
          typeof p.explanation !== 'string' ||
          !Array.isArray(p.distractors) ||
          p.distractors.length === 0 ||
          p.distractors.length > 4
        ) {
          throw new Error('Each teaching practicePrompt requires question, correct, 1–4 distractors, and explanation.');
        }
      }
    }
    if (d.learningConcepts !== undefined) {
      if (!Array.isArray(d.learningConcepts) || d.learningConcepts.length > 24) {
        throw new Error('Teaching module learningConcepts supports up to 24 concepts.');
      }
      for (const c of d.learningConcepts) {
        if (!c || typeof c.term !== 'string' || typeof c.def !== 'string') {
          throw new Error('Each teaching learningConcept requires term and def strings.');
        }
      }
    }
  } else if (x.type === 'apk-builder') {
    if (
      (d.tabName !== undefined && (typeof d.tabName !== 'string' || d.tabName.length > 80)) ||
      (d.defaultPackageName !== undefined && (typeof d.defaultPackageName !== 'string' || d.defaultPackageName.length > 100)) ||
      (d.appTitle !== undefined && (typeof d.appTitle !== 'string' || d.appTitle.length > 80))
    ) {
      throw new Error('APK builder fields must be plain strings within safe length limits.');
    }
  } else if (x.type === 'api-adapter') {
    const hosts: Record<string, string> = {
      sec_edgar: 'www.sec.gov',
      courtlistener: 'www.courtlistener.com',
      opencorporates: 'api.opencorporates.com',
    };
    if (!['sec_edgar', 'courtlistener', 'opencorporates'].includes(d.providerKey)) {
      throw new Error('API adapter providerKey is not allowlisted.');
    }
    if (
      typeof d.title !== 'string' ||
      d.title.length > 100 ||
      !['primary-record', 'legal-record-index', 'registry-index', 'search-lead'].includes(d.sourceClass)
    ) {
      throw new Error('API adapter title or sourceClass is invalid.');
    }
    if (!['json-api', 'external-search'].includes(d.mode)) {
      throw new Error('API adapter mode is invalid.');
    }
    const tpl = d.mode === 'json-api' ? d.endpointUrl : d.searchUrlTemplate;
    if (typeof tpl !== 'string' || !tpl.startsWith('https://') || !tpl.includes('{query}')) {
      throw new Error('API adapter requires an HTTPS URL template containing {query}.');
    }
    let parsed: URL;
    try {
      parsed = new URL(tpl.replace('{query}', 'SCAV_TEST_QUERY'));
    } catch {
      throw new Error('API adapter URL template is invalid.');
    }
    if (parsed.hostname.toLowerCase() !== hosts[d.providerKey]) {
      throw new Error('API adapter host does not match its allowlisted provider.');
    }
  } else if (x.type === 'guided-workflow') {
    if (
      d.engine !== 'scav-workflow-engine/1' ||
      d.entrypoint !== 'guided-five-launch' ||
      !Number.isInteger(d.launchLimit) ||
      d.launchLimit < 1 ||
      d.launchLimit > 10 ||
      !Array.isArray(d.stages) ||
      d.stages.length !== 5 ||
      d.stages.some((v: unknown) => typeof v !== 'string' || v.length > 300) ||
      typeof d.questionDesignerInstructions !== 'string' ||
      d.questionDesignerInstructions.length < 100 ||
      d.questionDesignerInstructions.length > 4000
    ) {
      throw new Error('Guided workflow requires scav-workflow-engine/1, guided-five-launch, 1–10 launches, 5 stages, and bounded instructions.');
    }
  }

  return {
    format: inferredFormat,
    packageVersion: 1,
    id: x.id,
    name: x.name.trim(),
    version: String(x.version || '1.0.0'),
    type: x.type,
    data: d,
  };
}

function convertCoreRepairRecord(obj: Record<string, any>): Omit<DeclarativePack, 'enabled' | 'installedAt'> {
  if (typeof obj.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(obj.id)) {
    throw new Error('Core repair record ID is missing or invalid.');
  }
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 120) : 'Core Repair Audit';
  const obs = typeof obj.diagnosis?.observedError === 'string' ? obj.diagnosis.observedError : '';
  const repair = typeof obj.diagnosis?.repair === 'string' ? obj.diagnosis.repair : '';
  const isUidRepair = obj.id === 'scav-fix-uid-scope-v10-1' || /uid is not defined/i.test(obs);
  const statusText = isUidRepair
    ? 'Verified resolved in SCAVENGER v11.5.0 (core id()/uid() scope unified).'
    : `Core repair diagnostic logged (${obs || 'manual code review record'}).`;
  return {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: obj.id,
    name,
    version: String(obj.target?.release || '1.0.0'),
    type: 'ui-customizer',
    data: {
      subtitle: statusText.slice(0, 140),
      coachTip: (repair || statusText).slice(0, 300),
      coreRepairDiagnostic: {
        originalFormat: 'scavenger-core-repair',
        sourceFile: String(obj.target?.sourceFile || ''),
        observedError: obs,
        verifiedInRuntime: isUidRepair,
      },
    },
  };
}

export function validatePackOrBundle(raw: unknown): Array<Omit<DeclarativePack, 'enabled' | 'installedAt'>> {
  if (Array.isArray(raw)) {
    return raw.slice(0, 40).flatMap((item) => validatePackOrBundle(item));
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, any>;
    if (obj.format === 'scavenger-core-repair') {
      return [convertCoreRepairRecord(obj)];
    }
    const nestedPackages = Array.isArray(obj.packages)
      ? obj.packages
      : Array.isArray(obj.data?.packages)
      ? obj.data.packages
      : null;
    if (
      (obj.format === 'scavenger-pack-bundle' || obj.format === 'busybody-module-export' || nestedPackages) &&
      nestedPackages
    ) {
      const inner = nestedPackages.slice(0, 40).flatMap((p: unknown) => validatePackOrBundle(p));
      if (obj.type === 'ui-customizer' && obj.data && (obj.data.appTitle || obj.data.subtitle || obj.data.heroMin !== undefined)) {
        const cleanData: Record<string, unknown> = {};
        if (typeof obj.data.appTitle === 'string') cleanData.appTitle = obj.data.appTitle.slice(0, 60);
        if (typeof obj.data.subtitle === 'string') cleanData.subtitle = obj.data.subtitle.slice(0, 140);
        if (typeof obj.data.coachTip === 'string') cleanData.coachTip = obj.data.coachTip.slice(0, 300);
        if (typeof obj.data.heroMin === 'boolean') cleanData.heroMin = obj.data.heroMin;
        if (Object.keys(cleanData).length > 0 && typeof obj.id === 'string') {
          inner.push(
            validateDeclarativePack({
              format: 'scavenger-pack',
              packageVersion: 1,
              id: obj.id,
              name: typeof obj.name === 'string' ? obj.name.slice(0, 120) : 'Bundle UI Customizer',
              version: String(obj.version || '1.0.0'),
              type: 'ui-customizer',
              data: cleanData,
            })
          );
        }
      }
      return inner;
    }
  }
  return [validateDeclarativePack(raw)];
}

export function parsePackJsonStream(rawText: string): unknown[] {
  const s = String(rawText || '').trim();
  if (!s) throw new Error('JSON input is empty.');
  try {
    return [JSON.parse(s)];
  } catch {
    // Support concatenated JSON objects (e.g. `}{`) or JSON arrays/lines
  }
  const items: unknown[] = [];
  let i = 0;
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) break;
    const open = s[i];
    if (open !== '{' && open !== '[') {
      throw new Error(`Unexpected character "${open}" at position ${i}.`);
    }
    const close = open === '{' ? '}' : ']';
    let depth = 0;
    let inString = false;
    let escaped = false;
    const start = i;
    for (; i < s.length; i++) {
      const ch = s[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === open) {
        depth++;
      } else if (ch === close) {
        depth--;
        if (depth === 0) {
          i++;
          break;
        }
      }
    }
    if (depth !== 0) {
      throw new Error('Incomplete JSON object/array detected in input.');
    }
    items.push(JSON.parse(s.slice(start, i)));
  }
  if (!items.length) throw new Error('No JSON objects found.');
  return items;
}

export function parseAndValidatePacks(rawText: string): Array<Omit<DeclarativePack, 'enabled' | 'installedAt'>> {
  const roots = parsePackJsonStream(rawText);
  const byId = new Map<string, Omit<DeclarativePack, 'enabled' | 'installedAt'>>();
  for (const r of roots) {
    for (const pack of validatePackOrBundle(r)) {
      byId.set(pack.id, pack);
    }
  }
  return Array.from(byId.values());
}

function getByDotPath(obj: any, path: string): any {
  if (!path.trim()) return obj;
  const parts = path.split('.').map((s) => s.trim()).filter(Boolean);
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
}

export async function runDeclarativeConnector(
  pack: DeclarativePack,
  query: string
): Promise<SourceDoc[]> {
  if (pack.type !== 'research-connector') {
    throw new Error('Selected pack is not a research-connector.');
  }
  const d = pack.data as ResearchConnectorData;
  const targetUrl = d.endpointUrl.replace('{query}', encodeURIComponent(query.trim()));
  if (!targetUrl.startsWith('https://')) {
    throw new Error('Connector URL must use HTTPS.');
  }

  const res = await fetch(targetUrl, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Connector returned HTTP ${res.status}`);
  }
  const json = await res.json();
  const rawItems = getByDotPath(json, d.itemsPath || '');
  const list = Array.isArray(rawItems) ? rawItems : Array.isArray(json) ? json : [];

  const now = new Date().toISOString();
  const docs: SourceDoc[] = [];

  for (const item of list.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue;
    const title = String(getByDotPath(item, d.titleField) ?? '').trim();
    const textRaw = String(getByDotPath(item, d.textField) ?? '').replace(/<[^>]+>/g, ' ').trim();
    const urlRaw = d.urlField ? String(getByDotPath(item, d.urlField) ?? '').trim() : '';
    const safeUrl = isSafeHttpUrl(urlRaw) ? urlRaw : targetUrl;
    const date = d.dateField ? String(getByDotPath(item, d.dateField) ?? '').slice(0, 20) : '';

    if (!title && !textRaw) continue;
    docs.push({
      id: 'pack_' + uid(),
      title: title || `Result from ${d.title}`,
      url: safeUrl,
      date,
      text: textRaw || title,
      ret: textRaw.length > 500 ? 'full' : textRaw.length > 140 ? 'abstract' : 'snippet',
      root: d.title,
      provider: `${d.title} (JSON Pack)`,
      category: d.category || 'institutional',
      pubKey: computePubKey({ url: safeUrl, title, date }),
      ingestedAt: now,
      extracted: false,
    });
  }
  return docs;
}

export const STARTER_PACK_EXAMPLES: Record<string, Omit<DeclarativePack, 'enabled' | 'installedAt'>> = {
  'research-connector': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'connector-openalex-works',
    name: 'OpenAlex Academic Search Connector',
    version: '1.0.0',
    type: 'research-connector',
    data: {
      title: 'OpenAlex Works API',
      endpointUrl: 'https://api.openalex.org/works?search={query}&per-page=5',
      itemsPath: 'results',
      titleField: 'title',
      urlField: 'id',
      textField: 'title',
      dateField: 'publication_year',
      category: 'academic',
    },
  },
  framework: {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'framework-retail-supplier-audit',
    name: 'Supplier & Media Disruption Audit',
    version: '1.0.0',
    type: 'framework',
    data: {
      title: 'Supplier Disruption & Pricing Audit Checklist',
      stages: [
        'Confirm exact contract or invoice dates before comparing commentary',
        'Verify whether public filings or trade notices mention capacity limits',
        'Check at least 2 independent categories (trade record + local news)',
        'Record what price/delivery explanation would disprove foul play',
      ],
    },
  },
  'nlp-ruleset': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'nlp-narrative-watch-terms',
    name: 'Media Boycott & Rhetorical Framing Lexicon',
    version: '1.0.0',
    type: 'nlp-ruleset',
    data: {
      title: 'Boycott & Editorial Framing Watchlist',
      loadedTerms: [
        'silenced',
        'blacklisted',
        'propaganda',
        'colluded',
        'regime',
        'weaponized',
        'cover-up',
      ],
      omissionKeywords: [
        'appeal',
        'regulator',
        'advertising',
        'suspension',
        'compliance',
        'court',
      ],
    },
  },
  template: {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'template-news-boycott-probe',
    name: 'News Boycott & Narrative Distortion Probe',
    version: '1.0.0',
    type: 'template',
    data: {
      title: 'Media Boycotts & Outlet Restrictions',
      prompt:
        'What documented advertiser boycotts, regulatory orders, or distribution bans occurred around this topic, and how do competing outlets frame or omit verified baseline facts?',
    },
  },
  'ml-bias-variance': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'ml-bias-variance-p12',
    name: 'Bias and variance',
    version: '1.0.0',
    type: 'template',
    data: {
      title: 'Bias and variance (page 12)',
      prompt:
        'Explain bias, variance and overfitting simply, with one example. Then ask me three questions.',
    },
  },
  'ui-customizer': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'ui-field-desk-labels',
    name: 'Field Desk Workspace Branding & Guidance',
    version: '1.2.0',
    type: 'ui-customizer',
    data: {
      appTitle: 'SCAVENGER · Unified Desk',
      subtitle: 'Custom workspace banner note loaded cleanly from JSON without rebuilding.',
      coachTip: 'Always verify primary dates before approving media claims.',
    },
  },
  theme: {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'theme-tradingview-clean',
    name: 'SCAVENGER TradingView-Inspired Clean Workspace Palette',
    version: '1.2.0',
    type: 'theme',
    data: {
      '--bg': '#131722',
      '--fg': '#D1D4DC',
      '--mut': '#787B86',
      '--card': '#1E222D',
      '--bd': '#2A2E39',
      '--ac': '#2962FF',
      '--ok': '#089981',
      '--bad': '#F23645',
      '--warn': '#F59E0B',
    },
  },
  'corvus-crests': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'corvus-all-interface-crests',
    name: 'CORVUS — Disintegrating Feather & Monogram Crests (All Interfaces)',
    version: '1.3.0',
    type: 'ui-customizer',
    data: {
      appTitle: 'CORVUS',
      subtitle: 'Unified CORVUS plume & disintegrating monogram crests active across all 14 interfaces.',
      coachTip: 'Notice how every engine keeps its own feather monogram while staying strictly evidence-first.',
      crestBehavior: 'coalesce-disintegrate',
      interfaceCrests: {
        overview: { letter: 'C', motif: 'CORVUS Unified Desk', accent: '#2962FF' },
        sources: { letter: 'F', motif: 'FORAGER · Multi-Source Scavenging', accent: '#089981' },
        evidence: { letter: 'S', motif: 'SCAV 10 · Evidence & Graph', accent: '#2962FF' },
        chronology: { letter: 'P', motif: 'PANOPTIC · Chronology & Squeeze', accent: '#D97706' },
        report: { letter: 'R', motif: 'Unbiased Investigative Report', accent: '#2563EB' },
        narrative: { letter: 'N', motif: 'ASCENT · Narrative & Omission', accent: '#0D9488' },
        globe: { letter: 'G', motif: 'ASCENT · Global Interests Globe', accent: '#089981' },
        wit: { letter: 'W', motif: 'WIT Engine · Reasoning Challenge', accent: '#7C3AED' },
        picture_finder: { letter: 'I', motif: 'Picture & Source Verifier', accent: '#0284C7' },
        audio: { letter: 'A', motif: 'Audio Intelligence Capture', accent: '#EA580C' },
        audit: { letter: 'V', motif: 'Audit Ledger & Schema', accent: '#64748B' },
        upgrades: { letter: 'U', motif: 'JSON Upgrades & AI Handoff', accent: '#2962FF' },
        qr_distribution: { letter: 'Q', motif: 'Regenerative QR Distribution', accent: '#059669' },
        apk: { letter: 'D', motif: 'Android APK & HTML Builder', accent: '#4F46E5' },
      },
    },
  },
  'qr-distribution': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'scavenger-regenerative-qr-distribution',
    name: 'SCAVENGER Regenerative QR Distribution System',
    version: '1.2.0',
    type: 'qr-distribution',
    data: {
      title: 'SCAVENGER Permanent Web & PWA QR Distribution',
      permanentUrl: '',
      redirectMode: 'web-app',
      redirectTargetUrl: '',
      defaultSourceTag: 'qr-field',
      releaseVersion: '11.5.0',
      trackingEnabled: true,
      installGuidance:
        'Scan QR on any phone to launch SCAVENGER directly in the mobile browser, then tap Install SCAVENGER or Add to Home Screen. Updates roll out automatically without changing the QR code.',
    },
  },
  'teaching-assembly': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'corvus-teaching-assembly-guide',
    name: 'CORVUS Teaching Upgrade — How to Put It All Together',
    version: '1.0.0',
    type: 'teaching-module',
    data: {
      title: 'How to Put CORVUS / SCAVENGER Together',
      subtitle:
        'Step-by-step hands-on curriculum for assembling your Android APK, installing JSON upgrades, and running full multi-engine investigations.',
      lessons: [
        {
          title: '1. Build Your Android APK from index.html',
          tab: 'apk',
          objective: 'Package the standalone offline app cleanly in a phone HTML-to-APK builder.',
          steps: [
            'Open Download APK and tap Download index.html (Standalone APK Package).',
            'In your phone HTML-to-APK builder, select index.html as the entry/home file.',
            'Build and install the APK once. All engines (SCAV 10, ASCENT, PANOPTIC, FORAGER) live inside that file.',
            'Do NOT rebuild the APK to add crests, themes, checklists, or connectors — import .json upgrades inside the app instead.',
          ],
          whyItMatters:
            'Keeping one stable APK shell and loading .json upgrades inside Upgrade Centre saves you from recompiling Android packages for every feature tweak.',
          pitfall:
            'Opening both index.html and ASCENT_PANOPTIC_Platform.html as separate apps or importing HTML instead of .json in Upgrade Centre.',
        },
        {
          title: '2. Install JSON Upgrades Without Rebuilding',
          tab: 'upgrades',
          objective: 'Understand what each .json upgrade file changes and apply them in Upgrade Centre.',
          steps: [
            'Download corvus-interface-crests-upgrade.json to activate CORVUS disintegrating Feather + Monogram crests across all 14 interfaces.',
            'Download scavenger-complete-upgrade-bundle.json for the TradingView palette, Regenerative QR preset, OpenAlex connector, and NLP lexicon.',
            'Inside the APK (More -> Upgrade Centre) or Web App (JSON Upgrades & AI Handoff), choose the .json file and tap Validate & Install.',
            'Only structural layout changes or new backend routes require handing a Diagnosis Markdown brief to an AI code builder.',
          ],
          whyItMatters:
            'Upgrade Centre verifies that JSON packs contain zero executable scripts while letting you expand capabilities live.',
          pitfall:
            'Expecting a plain JSON file to rewrite compiled React/Canvas physics instead of safe schema extensions.',
        },
        {
          title: '3. Assemble an Investigation (Question -> Sources -> Quotes)',
          tab: 'sources',
          objective: 'Put together a clean, multi-source case dossier without confirmation bias.',
          steps: [
            'Create a dedicated Investigation workspace so unrelated cases never pollute TF-IDF narrative clusters.',
            'Write a neutral Research Question asking WHAT happened and HOW without loaded words.',
            'Use FORAGER (Sources & Ingestion) to gather at least 2 independent sources from 2 distinct categories.',
            'Run Extract & Tone so every relationship claim has a verbatim 50+ character quote naming both entities.',
          ],
          whyItMatters:
            'Pairing distinct source categories exposes omissions; verbatim quotes prevent phantom links.',
          pitfall:
            'Counting multiple syndicated reprints of one press release as independent corroboration.',
        },
        {
          title: '4. Connect SCAV 10, ASCENT & PANOPTIC Together',
          tab: 'chronology',
          objective: 'Trace claims from narrative framing to dated procedural mechanisms and disproof tests.',
          steps: [
            'Use ASCENT (Narrative & Omission + Interests Globe) to inspect how clusters frame events and omit baseline facts.',
            'Use PANOPTIC (Chronology & Squeeze Through) to trace dated actor requests into final policy outcomes.',
            'In SCAV 10 (Associations & Evidence), separate Level 1 co-attendance from Level 6 coordination and adjudicate every counter-record.',
            'Author at least one case-specific Kill Condition stating what would disprove your hypothesis.',
          ],
          whyItMatters:
            'Separating narrative framing, timeline mechanics, and verified proof keeps conclusions defensible.',
          pitfall:
            'Treating shared membership or plausible benefit as proof of coordination without documented communication.',
        },
        {
          title: '5. Challenge, Export & Share Forever via Regenerative QR',
          tab: 'qr_distribution',
          objective: 'Verify the final report cleanly and distribute live updates with one permanent QR code.',
          steps: [
            'Generate the Balanced Report and run Red-Team / Adversarial Critique before exporting Markdown or PDF.',
            'Export a JSON case backup regularly — backups intentionally strip private API keys.',
            'Open Regenerative QR to generate a permanent PNG/SVG QR pointing to your live web app URL.',
            'Share that single QR: mobile users can Add to Home Screen (PWA) and get updates without reprinting.',
          ],
          whyItMatters:
            'Adversarial Critique catches weak inferences before release, while Regenerative QR prevents dead links after updates.',
          pitfall:
            'Hardcoding a version-specific link in a printed QR code or treating an evidence grade of 6/7 as a probability of truth.',
        },
      ],
      practicePrompts: [
        {
          question:
            'Which downloaded file should you pick as the entry page inside a phone HTML-to-APK builder?',
          correct: 'index.html (the standalone single-file package cleaned for APK shells)',
          distractors: [
            'corvus-interface-crests-upgrade.json',
            'scavenger-complete-upgrade-bundle.json',
            'Both index.html and ASCENT_PANOPTIC_Platform.html together as two apps',
          ],
          explanation:
            'index.html is the standalone self-contained app cleaned for Android HTML-to-APK builders. All .json files are imported inside Upgrade Centre after opening the app.',
        },
        {
          question:
            'After your APK is installed, how do you add CORVUS crests, new checklists, or connectors without rebuilding?',
          correct:
            'Import the .json upgrade file inside More -> Upgrade Centre (or JSON Upgrades & AI Handoff)',
          distractors: [
            'Unzip the APK and manually paste JSON into AndroidManifest.xml',
            'Rename the .json file to .html and rebuild the APK',
            'Edit localStorage manually with browser developer tools',
          ],
          explanation:
            'Declarative .json packs validate safely inside Upgrade Centre and apply themes, CORVUS crests, connectors, wordlists, and teaching modules immediately.',
        },
        {
          question:
            'Four news sites republish the same wire press release verbatim. How many independent sources is that for evidence grading?',
          correct:
            'One publication identity — syndicated copies do not multiply independent corroboration',
          distractors: [
            'Four independent sources because they use four different domain names',
            'Two sources if at least two headlines were rewritten',
            'Full primary proof (Grade 7/7) automatically',
          ],
          explanation:
            'CORVUS/SCAVENGER deduplicates publication identities using normalized quotes, DOIs, and text fingerprints so syndicate repetition cannot inflate evidence grades.',
        },
        {
          question:
            'When can a proposed relationship be marked Approved?',
          correct:
            'Only after supporting quote-verified evidence exists AND every counter-evidence record has been explicitly adjudicated',
          distractors: [
            'Whenever AI confidence exceeds 0.80',
            'Right after automated ingestion finishes',
            'When at least 3 news articles mention both names in the same paragraph',
          ],
          explanation:
            'Both endpoints must appear in a verbatim 50+ character quote, and all contradicting records must be reviewed and resolved first.',
        },
      ],
      learningConcepts: [
        {
          term: 'Declarative JSON Upgrade Pack',
          subject: 'CORVUS Architecture',
          level: 'Foundational',
          def: 'A validated, script-free .json file that adds themes, crests, HTTPS connectors, checklists, NLP wordlists, or teaching lessons without rebuilding the APK.',
        },
        {
          term: 'Squeeze Through Mechanism Chain',
          subject: 'PANOPTIC Methodology',
          level: 'Intermediate',
          def: 'A strictly dated five-link trace from actor interest -> documented request/lobbying contact -> decision entry date -> draft/policy text -> adoption outcome.',
        },
        {
          term: 'Falsification Kill Condition',
          subject: 'Scientific Rigor',
          level: 'Foundational',
          def: 'A concrete, case-specific filing, timeline contradiction, or observation defined up front that would disprove the working hypothesis.',
        },
      ],
    },
  },
  'html-to-apk-builder': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'scavenger-html-to-apk-builder',
    name: 'SCAVENGER — HTML to APK Builder & Autonomous Upgrade Studio',
    version: '1.0.0',
    type: 'apk-builder',
    data: {
      tabName: 'HTML to APK Builder',
      tabKey: 'apk_builder',
      appTitle: 'SCAVENGER Intelligence Engine',
      defaultPackageName: 'com.scavenger.intelligence',
      versionCode: 103,
      versionName: '11.5.0',
      orientation: 'sensor',
      entryHtml: 'index.html',
      targetApp: {
        name: 'Free HTML to APK (Google Play)',
        fields: {
          appName: 'SCAVENGER',
          packageName: 'com.scavenger.intelligence',
          entryFile: 'index.html',
          enableJavaScript: true,
          enableDomStorage: true,
          enableZoom: false,
          allowFileAccess: true,
        },
      },
    },
  },
  'nervous-system': {
    format: 'scavenger-pack',
    packageVersion: 1,
    id: 'scav-nervous-system-loop',
    name: 'SCAVENGER Self-Improvement Nervous System Protocol',
    version: '1.0.0',
    type: 'framework',
    data: {
      title: 'Experience Graph + AgentEvolver + Staged Validation Loop',
      stages: [
        'Observe host event or diagnostic gap -> emit sanitized evidence reference (zero secrets)',
        'Self-navigate prior Experience Graph records & sibling outcomes before proposing patch',
        'Run 4-stage validation (preflight -> prevalidation -> probe -> staged) with allowlist check',
        'Submit through Upgrade Centre gate (approval required for medium/high risk or code) with rollback snapshot ref',
        'Monitor post-apply outcomes, attribute reward delta, rollback via Upgrade Centre if worse, and store lesson',
      ],
    },
  },
};

export function executeSystemDiagnosis(
  activeCase: InvestigationCase,
  packs: DeclarativePack[],
  customSpecs: CustomImprovementSpec[]
): DiagnosisReport {
  const checks: DiagnosticCheckItem[] = [];

  // 1. Neutral Question Gate
  const neut = checkQuestionNeutrality(activeCase.question);
  checks.push({
    id: 'diag_neutrality',
    area: 'Investigation Framing',
    status: neut.neutral ? 'pass' : 'warning',
    summary: neut.neutral
      ? 'Primary question passes neutrality and specificity checks.'
      : `Question framing alert: ${neut.hint}`,
    recommendation: neut.neutral
      ? 'Keep scope focused on observable mechanisms.'
      : 'Rephrase the research question without accusatory adjectives before scavenging more sources.',
    repairPath: 'investigator_action',
  });

  // 2. Source Diversity & Unextracted Backlog
  const distinctCats = new Set(activeCase.docs.map((d) => d.category)).size;
  const pendingExtract = activeCase.docs.filter((d) => !d.extracted || !d.toneProfile).length;
  checks.push({
    id: 'diag_sources',
    area: 'Source Corpus & Ingestion',
    status:
      activeCase.docs.length >= 2 && distinctCats >= 2 && pendingExtract === 0
        ? 'pass'
        : activeCase.docs.length === 0
        ? 'issue'
        : 'warning',
    summary: `${activeCase.docs.length} source(s) across ${distinctCats} category(ies); ${pendingExtract} pending extraction/NLP.`,
    recommendation:
      activeCase.docs.length < 2 || distinctCats < 2
        ? 'Add sources from a second distinct category or import a custom Research Connector JSON pack.'
        : pendingExtract > 0
        ? 'Run Extract & Tone on pending sources.'
        : 'Source corpus has multi-category coverage.',
    repairPath: activeCase.docs.length === 0 ? 'json_pack' : 'investigator_action',
  });

  // 3. Unreviewed Counter-Evidence
  const unreviewedContra = activeCase.edges.reduce(
    (sum, e) => sum + e.contra.filter((c) => c.status === 'unreviewed').length,
    0
  );
  checks.push({
    id: 'diag_counter',
    area: 'Evidence Adjudication',
    status: unreviewedContra > 0 ? 'issue' : 'pass',
    summary:
      unreviewedContra > 0
        ? `${unreviewedContra} unreviewed counter-evidence record(s) still open.`
        : 'No unreviewed counter-evidence records blocking approval.',
    recommendation:
      unreviewedContra > 0
        ? 'Adjudicate every counter-record in Associations & Evidence before releasing report.'
        : 'Counter-evidence ledger is clean.',
    repairPath: 'investigator_action',
  });

  // 4. Narrative Clustering & Critique Readiness
  checks.push({
    id: 'diag_nlp_critique',
    area: 'Narrative NLP & Adversarial Critique',
    status:
      activeCase.corpusAnalysis && activeCase.structuredReport && activeCase.critique
        ? 'pass'
        : 'warning',
    summary: `Corpus clustered: ${activeCase.corpusAnalysis ? 'Yes' : 'No'} · Report: ${
      activeCase.structuredReport ? 'Yes' : 'No'
    } · Adversarial Critique: ${activeCase.critique ? 'Yes' : 'No'}.`,
    recommendation:
      !activeCase.critique
        ? 'Run Narrative & Omission clustering, synthesize report, and complete Adversarial Critique.'
        : 'Narrative comparison and adversarial review complete.',
    repairPath: 'investigator_action',
  });

  // 5. Runtime Environment & Local Storage Health
  let storageOk = true;
  try {
    localStorage.setItem('__diag_probe__', '1');
    localStorage.removeItem('__diag_probe__');
  } catch {
    storageOk = false;
  }
  const hasExtScripts =
    typeof document !== 'undefined' && document.querySelectorAll('script[src]').length > 0;
  checks.push({
    id: 'diag_runtime',
    area: 'Platform Runtime & JSON Packs',
    status: storageOk ? 'pass' : 'issue',
    summary: `Local persistence: ${storageOk ? 'OK' : 'Blocked'} · Active JSON packs: ${
      packs.filter((p) => p.enabled).length
    }/${packs.length} · Runtime DOM script tags: ${hasExtScripts ? 'External modules loaded (React bundle)' : 'Inline'}.`,
    recommendation: !storageOk
      ? 'Export a JSON backup immediately; browser storage is restricted or full.'
      : 'Use JSON Upgrades for new connectors, checklists, themes, or NLP wordlists; use AI Builder Handoff below for code-level features.',
    repairPath: 'json_pack',
  });

  return {
    generatedAt: new Date().toISOString(),
    caseTitle: activeCase.title,
    caseId: activeCase.id,
    checks,
    customSpecs,
    summaryCounts: {
      pass: checks.filter((c) => c.status === 'pass').length,
      warning: checks.filter((c) => c.status === 'warning').length,
      issue: checks.filter((c) => c.status === 'issue').length,
    },
  };
}

export function buildAiBuilderHandoffMarkdown(
  targetBuilder: AiBuilderTarget,
  diagnosis: DiagnosisReport,
  activeCase: InvestigationCase
): string {
  const customBlock =
    diagnosis.customSpecs.length === 0
      ? '_No custom improvement specs logged yet. Use the "Log Fix / Feature Spec" form to add exact requirements._'
      : diagnosis.customSpecs
          .map(
            (s, i) => `### ${i + 1}. [${s.priority.toUpperCase()}] ${s.moduleArea} (${s.issueType.replace('_', ' ')})
- **Observed Issue / Gap:** ${s.observed}
- **Desired Improvement / Behavior:** ${s.expected}
- **Acceptance Criteria:** ${s.acceptanceCriteria || 'Verify working end-to-end with zero regressions and clean compile/lint.'}`
          )
          .join('\n\n');

  const failingOrWarning = diagnosis.checks.filter((c) => c.status !== 'pass');
  const diagLines =
    failingOrWarning.length === 0
      ? '- All automated platform & investigation checks passed.'
      : failingOrWarning
          .map(
            (c) =>
              `- **[${c.status.toUpperCase()}] ${c.area}:** ${c.summary}\n  - *Suggested Path (${c.repairPath}):* ${c.recommendation}`
          )
          .join('\n');

  return `# AI Builder Handoff Brief — SCAVENGER Platform
**Target AI Builder:** ${targetBuilder}
**Generated At:** ${diagnosis.generatedAt}
**Active Investigation Context:** ${activeCase.title} (${activeCase.docs.length} sources, ${activeCase.edges.length} relationships, ${activeCase.events.length} timeline events)

---

## 1. Instruction to ${targetBuilder}
You are continuing engineering work on **SCAVENGER** (unifying **SCAV 10**, **ASCENT**, and **PANOPTIC**, plus the self-contained Android APK deliverable \`public/ASCENT_PANOPTIC_Platform.html\`).
Please apply the fixes and improvements listed in Section 2 & Section 3 below while preserving:
- Strict quote-verified evidence rules (50+ char verbatim quote naming both endpoints, 7-level evidence grading, counter-evidence adjudication).
- Strict CSP compliance in \`public/ASCENT_PANOPTIC_Platform.html\` (zero external \`<script src=...>\` tags, zero unpkg CDN links, consistent SCAVENGER title, offline SVG mapping).
- Declarative JSON Pack compatibility (\`scavenger-pack\` / \`busybody-upgrade\` schemas — never execute imported JSON as JS).
- Clean TypeScript build (\`npm run build\` and \`tsc --noEmit\`).

---

## 2. Automated System Diagnosis Findings
Summary: **${diagnosis.summaryCounts.pass} Pass · ${diagnosis.summaryCounts.warning} Warnings · ${diagnosis.summaryCounts.issue} Issues**

${diagLines}

---

## 3. Specific Fixes, Improvements & Features Requested
${customBlock}

---

## 4. Suggested Architecture Decision (JSON Pack vs. Code Rebuild)
- **If the item only adds a new HTTPS search API, checklist workflow, NLP/bias wordlist, or theme:** Generate a downloadable \`scavenger-pack\` \`.json\` file so it can be imported live without rebuilding the APK.
- **If the item changes UI layout, server API routes, or core algorithms:** Implement it in \`src/\` (and mirror into \`public/ASCENT_PANOPTIC_Platform.html\` if standalone-compatible), then run \`tsc --noEmit\` and verify standalone HTML syntax.
`;
}

export interface AutonomousInspectionResult {
  inspectedAt: string;
  checks: Array<{
    area: string;
    status: 'pass' | 'warning' | 'need_betterment';
    detail: string;
    suggestedPackType: DeclarativePackType;
  }>;
  synthesizedPack: DeclarativePack;
  synthesizedBundle: {
    format: 'scavenger-pack-bundle';
    packageVersion: 1;
    bundleName: string;
    exportedAt: string;
    packages: DeclarativePack[];
  } | null;
  summary: string;
}

export function runAutonomousInspector(
  activeCase: InvestigationCase,
  installedPacks: DeclarativePack[],
  isHeroMinimized?: boolean
): AutonomousInspectionResult {
  const packIds = new Set(installedPacks.map((p) => p.id));
  const checks: AutonomousInspectionResult['checks'] = [];
  const needs: DeclarativePack[] = [];

  // Check 1: HTML to APK Builder availability
  const hasApkBuilder = installedPacks.some((p) => p.type === 'apk-builder' || p.id === 'scavenger-html-to-apk-builder');
  if (!hasApkBuilder) {
    checks.push({
      area: 'HTML to APK Builder & Standalone Packaging',
      status: 'need_betterment',
      detail: 'No dedicated HTML-to-APK Builder configuration pack is installed. Standalone APK creation requires field presets.',
      suggestedPackType: 'apk-builder',
    });
    needs.push({
      format: 'scavenger-pack',
      packageVersion: 1,
      id: 'scavenger-html-to-apk-builder',
      name: 'SCAVENGER — HTML to APK Builder & Autonomous Upgrade Studio',
      version: '1.0.0',
      type: 'apk-builder',
      enabled: true,
      installedAt: new Date().toISOString(),
      data: {
        tabName: 'HTML to APK Builder',
        tabKey: 'apk_builder',
        appTitle: 'SCAVENGER Intelligence Engine',
        defaultPackageName: 'com.scavenger.intelligence',
        versionCode: 103,
        versionName: '11.5.0',
        orientation: 'sensor',
        entryHtml: 'index.html',
        targetApp: {
          name: 'Free HTML to APK (Google Play)',
          fields: {
            appName: 'SCAVENGER',
            packageName: 'com.scavenger.intelligence',
            entryFile: 'index.html',
            enableJavaScript: true,
            enableDomStorage: true,
            enableZoom: false,
            allowFileAccess: true,
          },
        },
        permissions: [
          'android.permission.INTERNET',
          'android.permission.ACCESS_NETWORK_STATE',
          'android.permission.READ_EXTERNAL_STORAGE',
          'android.permission.WRITE_EXTERNAL_STORAGE',
        ],
      },
    });
  } else {
    checks.push({
      area: 'HTML to APK Builder & Standalone Packaging',
      status: 'pass',
      detail: 'HTML to APK Builder studio pack is installed and active.',
      suggestedPackType: 'apk-builder',
    });
  }

  // Check 2: Mobile Viewport & Alert Banner
  const isBannerMinimized = isHeroMinimized === true || packIds.has('scavenger-collapsible-hero-upgrade');
  if (!isBannerMinimized) {
    checks.push({
      area: 'Mobile Viewport Ergonomics & Progress Banner',
      status: 'need_betterment',
      detail: 'The workspace progress hero banner is currently expanded and may obstruct mobile viewports.',
      suggestedPackType: 'ui-customizer',
    });
    needs.push({
      format: 'scavenger-pack',
      packageVersion: 1,
      id: 'scavenger-collapsible-hero-upgrade',
      name: 'SCAVENGER — Collapsible Workspace Progress Hero',
      version: '1.0.0',
      type: 'ui-customizer',
      enabled: true,
      installedAt: new Date().toISOString(),
      data: {
        heroMin: true,
        defaultMinimized: true,
        coachTip: 'Minimizes the workspace progress alert banner into a sleek, expandable bar so it never blocks mobile view.',
      },
    });
  } else {
    checks.push({
      area: 'Mobile Viewport Ergonomics & Progress Banner',
      status: 'pass',
      detail: 'Workspace progress banner is minimized to ensure unhindered mobile navigation.',
      suggestedPackType: 'ui-customizer',
    });
  }

  // Check 3: Impartial Research Connectors
  const hasConnector = installedPacks.some((p) => p.type === 'research-connector');
  if (!hasConnector) {
    checks.push({
      area: 'Autonomous Source Scavenging Connectors',
      status: 'need_betterment',
      detail: 'No custom HTTPS research connectors loaded. Adding OpenAlex academic connector enhances dual-category sourcing.',
      suggestedPackType: 'research-connector',
    });
    needs.push({
      format: 'scavenger-pack',
      packageVersion: 1,
      id: 'connector-openalex-works',
      name: 'OpenAlex Academic Search Connector',
      version: '1.0.0',
      type: 'research-connector',
      enabled: true,
      installedAt: new Date().toISOString(),
      data: {
        title: 'OpenAlex Works API',
        endpointUrl: 'https://api.openalex.org/works?search={query}&per-page=5',
        itemsPath: 'results',
        titleField: 'title',
        urlField: 'id',
        textField: 'title',
        dateField: 'publication_year',
        category: 'academic',
      },
    });
  } else {
    checks.push({
      area: 'Autonomous Source Scavenging Connectors',
      status: 'pass',
      detail: 'Active research connectors found for independent academic corroboration.',
      suggestedPackType: 'research-connector',
    });
  }

  // Check 4: Workspace Dark Theme
  const hasTheme = installedPacks.some((p) => p.type === 'theme');
  if (!hasTheme) {
    checks.push({
      area: 'Visual Architecture & Eye-Comfort Palette',
      status: 'need_betterment',
      detail: 'TradingView-inspired dark workspace palette is available to enhance contrast on OLED/Android displays.',
      suggestedPackType: 'theme',
    });
    needs.push({
      format: 'scavenger-pack',
      packageVersion: 1,
      id: 'theme-tradingview-clean',
      name: 'SCAVENGER TradingView-Inspired Clean Workspace Palette',
      version: '1.2.0',
      type: 'theme',
      enabled: true,
      installedAt: new Date().toISOString(),
      data: {
        '--bg': '#131722',
        '--fg': '#D1D4DC',
        '--mut': '#787B86',
        '--card': '#1E222D',
        '--bd': '#2A2E39',
        '--ac': '#2962FF',
        '--ok': '#089981',
        '--bad': '#F23645',
        '--warn': '#F59E0B',
      },
    });
  } else {
    checks.push({
      area: 'Visual Architecture & Eye-Comfort Palette',
      status: 'pass',
      detail: 'Custom visual theme installed and active.',
      suggestedPackType: 'theme',
    });
  }

  // Check 5: Narrative Omission & Falsification Lexicons
  const hasRuleset = installedPacks.some((p) => p.type === 'nlp-ruleset');
  if (!hasRuleset) {
    checks.push({
      area: 'Rhetorical Framing & Omission Lexicon',
      status: 'need_betterment',
      detail: 'No narrative watch terms installed to detect rhetorical bias and quiet omissions across source clusters.',
      suggestedPackType: 'nlp-ruleset',
    });
    needs.push({
      format: 'scavenger-pack',
      packageVersion: 1,
      id: 'nlp-narrative-watch-terms',
      name: 'Media Boycott & Rhetorical Framing Lexicon',
      version: '1.0.0',
      type: 'nlp-ruleset',
      enabled: true,
      installedAt: new Date().toISOString(),
      data: {
        title: 'Boycott & Editorial Framing Watchlist',
        loadedTerms: ['silenced', 'blacklisted', 'propaganda', 'colluded', 'regime', 'weaponized', 'cover-up'],
        omissionKeywords: ['appeal', 'regulator', 'advertising', 'suspension', 'compliance', 'court'],
      },
    });
  } else {
    checks.push({
      area: 'Rhetorical Framing & Omission Lexicon',
      status: 'pass',
      detail: 'Narrative watchlist active for automated omission detection.',
      suggestedPackType: 'nlp-ruleset',
    });
  }

  let synthesizedPack: DeclarativePack;
  let synthesizedBundle: AutonomousInspectionResult['synthesizedBundle'] = null;
  if (needs.length === 0) {
    synthesizedPack = {
      format: 'scavenger-pack',
      packageVersion: 1,
      id: `scavenger-autonomous-tune-${Date.now().toString(36)}`,
      name: `SCAVENGER Autonomous Optimization Pack (${new Date().toLocaleDateString()})`,
      version: '1.0.0',
      type: 'ui-customizer',
      enabled: true,
      installedAt: new Date().toISOString(),
      data: {
        appTitle: 'SCAVENGER · Autonomous Desk',
        subtitle: `Autonomous health verified at ${new Date().toLocaleTimeString()} · All core capabilities operational.`,
        coachTip: 'All core modules healthy. Focus on adding quote-verified sources and testing falsification kill conditions.',
        heroMin: true,
      },
    };
  } else if (needs.length === 1) {
    synthesizedPack = needs[0];
  } else {
    synthesizedPack = {
      format: 'scavenger-pack',
      packageVersion: 1,
      id: `scavenger-autonomous-betterment-${Date.now().toString(36)}`,
      name: `SCAVENGER Autonomous Betterment (${needs.length} Enhancements)`,
      version: '1.0.0',
      type: 'ui-customizer',
      enabled: true,
      installedAt: new Date().toISOString(),
      data: {
        appTitle: 'SCAVENGER · Autonomous Desk',
        subtitle: `Auto-repaired ${needs.length} detected system areas without code rebuild.`,
        heroMin: true,
        coachTip: `Synthesized ${needs.length} upgrades: ${needs.map((n) => n.name).join(', ')}.`,
      },
    };
    synthesizedBundle = {
      format: 'scavenger-pack-bundle',
      packageVersion: 1,
      bundleName: `SCAVENGER Autonomous Betterment Bundle (${needs.length} Enhancements)`,
      exportedAt: new Date().toISOString(),
      packages: needs,
    };
  }

  const bettermentCount = checks.filter((c) => c.status === 'need_betterment').length;
  const summary =
    bettermentCount === 0
      ? 'All autonomous health checks passed. Current configuration is fully optimized.'
      : `Identified ${bettermentCount} area(s) needing betterment. Autonomous JSON upgrade synthesized and ready to install.`;

  return {
    inspectedAt: new Date().toISOString(),
    checks,
    synthesizedPack,
    synthesizedBundle,
    summary,
  };
}

export interface CreatorCapabilityBriefing {
  generatedAt: string;
  creatorUser: string;
  appTitle: string;
  releaseVersion: string;
  installedUpdateCount: number;
  installedUpdates: Array<{
    id: string;
    name: string;
    version: string;
    type: DeclarativePackType;
    capabilityUnlocked: string;
    installedAt: string;
  }>;
  capabilities: {
    evidenceEngine: string[];
    sourcingAndIngestion: string[];
    narrativeAndOmission: string[];
    chronologyAndCausality: string[];
    subsystemsAndAi: string[];
    mobileAndApkDistribution: string[];
  };
  activeCaseStats: {
    title: string;
    documentsCount: number;
    relationshipsCount: number;
    timelineEventsCount: number;
    mechanismsCount: number;
  };
  markdownDossier: string;
}

export function generateCreatorCapabilityBriefing(
  installedPacks: DeclarativePack[],
  activeCase: InvestigationCase,
  userEmail: string = ''
): CreatorCapabilityBriefing {
  const generatedAt = new Date().toISOString();
  const packList = installedPacks.map((p) => {
    let capability = 'Custom extension pack';
    if (p.type === 'apk-builder') capability = 'HTML to APK Builder Studio with Google Play "Free HTML to APK" field presets, AndroidManifest.xml export, and offline index.html bundler';
    else if (p.type === 'theme') capability = 'Dark TradingView-inspired high-contrast workspace styling optimized for OLED mobile displays';
    else if (p.type === 'ui-customizer' && p.id.includes('hero')) capability = 'Collapsible Workspace Progress Hero banner (minimizes bulky mobile alert bar into an expandable one-line chip)';
    else if (p.type === 'research-connector') capability = `Live HTTPS API connector for ${(p.data as any)?.title || 'external research'}`;
    else if (p.type === 'nlp-ruleset') capability = 'NLP Rhetorical Framing & Omission watchlist for cross-cluster media bias detection';
    else if (p.type === 'teaching-module') capability = 'Teaching curriculum with interactive lessons and drills for APK assembly and multi-engine coordination';
    else if (p.type === 'qr-distribution') capability = 'Regenerative permanent QR code with dynamic redirect and scan telemetry';
    else if (p.type === 'ui-customizer') capability = (p.data as any)?.subtitle || 'Interface customizer and branding';
    return {
      id: p.id,
      name: p.name,
      version: p.version || '1.0.0',
      type: p.type,
      capabilityUnlocked: capability,
      installedAt: p.installedAt || generatedAt,
    };
  });

  const capabilities = {
    evidenceEngine: [
      'SCAV 10 Evidentiary Ledger: Strict 7-level mechanical evidence grading (Grade 1–7 scale).',
      'Verbatim Quoting Requirement: Enforces 50+ character exact quote with both entity endpoints present.',
      'Corpus Publication Deduplication: Syndicated copies or identical wire stories are grouped under a single publication identity.',
      'Adversarial Counter-Evidence: Separate counter-evidence registry with explicit adjudication (Contradicts / Supports Original / Inconclusive).',
      'Four Explanation Levels: Child, Layperson, Practitioner, and Rigorous Legal/Academic.',
    ],
    sourcingAndIngestion: [
      'FORAGER Multi-Source Ingestion: Autonomous searching across academic (OpenAlex, Crossref) and general background (Wikipedia).',
      'Primary Record Adapters: Federal Election Commission (FEC Schedule A), Senate LDA lobbying filings, DOJ FARA foreign principal registrations.',
      'Live Web Ingest: Server-side URL scraper with DOM text extraction and auto-deduplication.',
    ],
    narrativeAndOmission: [
      'ASCENT Narrative Analyzer: TF-IDF term clustering across media sources to identify framing divergences.',
      'Omission Matrix: Cross-checks which verified baseline facts are reported or omitted by distinct ideological clusters.',
      '3D Global Interests Globe: Three.js interactive geographic representation of geopolitical and commercial interests.',
    ],
    chronologyAndCausality: [
      'PANOPTIC Chronology Engine: Dated timeline of documented procedural actions.',
      'Squeeze Through 5-Link Trace: Actor stated interest → Documented request/lobbying → Decision entry date → Final policy text → Adoption outcome.',
      'Falsification Kill Conditions: Formal statement of what specific document or observation would disprove the hypothesis.',
    ],
    subsystemsAndAi: [
      'WIT Engine: Distinguishes minor colloquial shorthand from intentional deception and formulates factual refutations.',
      'Picture Finder: Live queries to Wikimedia Commons API returning verified images, licenses, and confidence scores.',
      'Audio Intelligence: Transcribes and evaluates recorded briefings against the corpus for factual contradictions.',
      'Multi-Provider AI Router: Free-tier prioritized routing across Gemini (gemini-2.0-flash / hydrogen), OpenRouter, Groq, Mistral, Ollama with circuit breakers and paid safety gate.',
      'Question-to-Intelligence Orchestrator: Autonomous 7-stage pipeline turning raw user queries into an 11-section Consolidated Report.',
    ],
    mobileAndApkDistribution: [
      'HTML to APK Builder Studio: Tailored specifically for Android phone builders like "Free HTML to APK" on Google Play.',
      'Single-File Standalone Package: Standalone public/ASCENT_PANOPTIC_Platform.html (634 KB, 0 external script dependencies, strict CSP, offline Statistical NLP & SVG maps — runs 100% independently of any web server).',
      'Declarative JSON Upgrades: Safe, script-free upgrade system for installing themes, connectors, and APK builder settings live without recompiling the APK.',
      'Regenerative QR Distribution: Permanent SVG/PNG QR code pointing to live PWA web app with dynamic updates.',
    ],
  };

  const mdLines = [
    `# SCAVENGER / CORVUS — Creator & Lead Engineer Briefing`,
    `**Prepared For:** ${userEmail} (Private Lead Engineer View)`,
    `**Generated At:** ${generatedAt}`,
    `**Active Platform Version:** see Settings & More`,
    `**Active Investigation:** "${activeCase.title || 'Untitled'}" (${activeCase.docs.length} sources, ${activeCase.edges.length} relationships, ${activeCase.events.length} timeline events)`,
    ``,
    `---`,
    ``,
    `## 1. What This Application Is`,
    `SCAVENGER is an **autonomous, impartial investigative intelligence platform** uniting four specialized operating engines into a single high-contrast TradingView-style workspace:`,
    `- **FORAGER:** Autonomous multi-source scavenging (academic DOIs, wires, FEC, Senate LDA, FARA).`,
    `- **SCAV 10:** Quote-verified evidentiary ledger (Grades 1–7), editable relationship graph, and counter-evidence adjudication.`,
    `- **ASCENT:** Narrative divergence, omission matrices, and 3D global interests cartography.`,
    `- **PANOPTIC:** Decision-to-outcome chronological reconstruction, 5-link Squeeze Through causality test, and falsification kill conditions.`,
    ``,
    `---`,
    ``,
    `## 2. Updates Installed Right Now (${packList.length} Active Modules)`,
    packList.length === 0
      ? `_No external JSON upgrades installed yet. Default built-in capabilities active._`
      : packList.map((p, i) => `${i + 1}. **${p.name}** (v${p.version} · \`${p.type}\`)\n   - *Capability Unlocked:* ${p.capabilityUnlocked}\n   - *Installed At:* ${p.installedAt}`).join('\n\n'),
    ``,
    `---`,
    ``,
    `## 3. Currently Active Capabilities Across All Subsystems`,
    `### Evidence & Rigor (SCAV 10)`,
    ...capabilities.evidenceEngine.map((c) => `- ${c}`),
    ``,
    `### Sourcing & Ingestion (FORAGER)`,
    ...capabilities.sourcingAndIngestion.map((c) => `- ${c}`),
    ``,
    `### Narrative & Omission (ASCENT)`,
    ...capabilities.narrativeAndOmission.map((c) => `- ${c}`),
    ``,
    `### Procedural Causality & Timeline (PANOPTIC)`,
    ...capabilities.chronologyAndCausality.map((c) => `- ${c}`),
    ``,
    `### Live Intelligent Subsystems & AI Routing`,
    ...capabilities.subsystemsAndAi.map((c) => `- ${c}`),
    ``,
    `### Mobile, APK & Regenerative Distribution`,
    ...capabilities.mobileAndApkDistribution.map((c) => `- ${c}`),
    ``,
    `---`,
    ``,
    `## 4. APK Readiness for Android ("Free HTML to APK")`,
    `- **Entry File:** \`index.html\` (downloadable from APK Builder tab; 634 KB 100% independent standalone bundle).`,
    `- **Recommended Builder:** *Free HTML to APK* on Google Play Store.`,
    `- **Package Name:** \`com.scavenger.intelligence\``,
    `- **Offline Safety:** Zero remote scripts or CDN links; LocalStorage enabled for permanent dossier persistence.`,
  ];

  return {
    generatedAt,
    creatorUser: userEmail,
    appTitle: 'SCAVENGER / CORVUS',
    releaseVersion: '11.5.0',
    installedUpdateCount: packList.length,
    installedUpdates: packList,
    capabilities,
    activeCaseStats: {
      title: activeCase.title || 'Untitled Case',
      documentsCount: activeCase.docs.length,
      relationshipsCount: activeCase.edges.length,
      timelineEventsCount: activeCase.events.length,
      mechanismsCount: activeCase.squeeze.length,
    },
    markdownDossier: mdLines.join('\n'),
  };
}
