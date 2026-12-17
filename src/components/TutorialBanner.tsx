import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  FilePlus2,
  HelpCircle,
  Lightbulb,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { InvestigationCase, TabKey, TimelineEvent } from '../types/investigation.ts';
import { DEFAULT_INVESTIGATION_SCOPE } from '../lib/scav.ts';
import {
  PACK_STORAGE_KEY,
  type DeclarativePack,
  type TeachingModuleData,
} from '../lib/declarativePacks.ts';

interface TutorialBannerProps {
  currentTab: TabKey;
  activeCase: InvestigationCase;
  casesCount: number;
  isIngesting?: boolean;
  isExtractingBatch?: boolean;
  isAnalyzingCorpus?: boolean;
  isGeneratingReport?: boolean;
  isCritiquing?: boolean;
  onNavigate: (tab: TabKey) => void;
  onCreateCase: (title: string) => void;
  onUpdateQuestionScope: (question: string, scope: string) => void;
  onRunAutomatedIngestion: (query: string, adapters: string[]) => Promise<void>;
  onExtractAllPending: () => Promise<void>;
  onRunCorpusAnalysis: () => Promise<void>;
  onGenerateReport: () => Promise<void>;
  onCritiqueReport: () => Promise<void>;
  onAddEvent: (ev: Omit<TimelineEvent, 'id' | 'createdAt'>) => void;
  onAddKillCondition: (condition: string) => void;
}

const LAUNCH_COUNT_KEY = 'scav_launch_count_v1';
const LAUNCH_SESSION_KEY = 'scav_launch_session_recorded';
const COACH_MINIMIZED_KEY = 'scav_coach_minimized_v1';
const COACH_ACTIVE_STAGE_KEY = 'scav_coach_stage_v1';
const COACH_GUIDED_MODE_KEY = 'scav_coach_guided_mode_v1';

const DEFAULT_KILL_CONDITIONS = new Set([
  'A primary regulatory or statutory filing contradicts the alleged mechanism.',
  'Independent cross-spectrum sources corroborate an alternative non-coordinated explanation.',
  'Discovery of undisclosed compensation or communications overriding the recorded recusal.',
  'Audit logs showing Tender #NMA-2025-04 specifications were altered after bid opening.',
]);

export function checkQuestionNeutrality(q: string): { neutral: boolean; hint: string } {
  const trimmed = q.trim();
  if (!trimmed) {
    return {
      neutral: false,
      hint: 'Start by framing what happened, who participated, and what documents would prove or disprove it.',
    };
  }
  if (trimmed.length < 12) {
    return {
      neutral: false,
      hint: 'Add a bit more specificity (actors, mechanism, or policy/event) so automated ingestion stays focused.',
    };
  }
  if (
    /\b(corruptly|conspired|rigged|secretly plotted|cover-up|evil|guilty|obviously|crooked|scam)\b/i.test(
      trimmed
    )
  ) {
    return {
      neutral: false,
      hint: 'Coaching gate: Your question contains conclusion-loaded words. Rephrase toward observable mechanisms ("What documented financial or procedural links...") before advancing.',
    };
  }
  return {
    neutral: true,
    hint: 'Strong neutral framing: focuses on verifiable mechanisms rather than pre-judging intent.',
  };
}

interface CoachStep {
  id: string;
  stepNumber: number;
  title: string;
  tab: TabKey;
  tabLabel: string;
  objective: string;
  whyItMatters: string;
  pitfall: string;
  actionInstruction: string;
  isDone: (c: InvestigationCase, casesCount: number) => boolean;
  progressText: (c: InvestigationCase) => string;
  gateWarning: (c: InvestigationCase) => string | null;
}

const COACH_STEPS: CoachStep[] = [
  {
    id: 'create_case',
    stepNumber: 1,
    title: 'Initialize Investigation Workspace',
    tab: 'overview',
    tabLabel: 'Overview',
    objective: 'Start a fresh investigation workspace (or inspect the active case dossier).',
    whyItMatters:
      'Isolating each investigation keeps its sources, evidence grades, narrative clusters, and falsification tests clean and auditable.',
    pitfall:
      'Mixing unrelated topics into one workspace pollutes TF-IDF narrative clustering and produces false cross-source associations.',
    actionInstruction:
      'Use "Create New Investigation" below to name a case, or confirm working inside the active dossier.',
    isDone: (c, casesCount) =>
      c.id !== 'case_handover_preset' || casesCount > 1 || c.audit.length > 6,
    progressText: (c) => `Active workspace: "${c.title}"`,
    gateWarning: () => null,
  },
  {
    id: 'frame_question',
    stepNumber: 2,
    title: 'Frame Neutral Question & Scope',
    tab: 'overview',
    tabLabel: 'Overview',
    objective: 'Write a neutral, falsifiable investigative question and epistemic scope.',
    whyItMatters:
      'A neutral question ("What mechanisms connect X and Y?") prevents confirmation bias; a pre-loaded conclusion causes selective search.',
    pitfall:
      'Leading questions ("Why did X corruptly conspire with Y?") bias keyword ingestion toward accusatory commentary instead of primary records.',
    actionInstruction:
      'Enter or refine your Primary Investigation Question below (or in Overview) and save the brief.',
    isDone: (c) =>
      c.question.trim().length >= 12 &&
      checkQuestionNeutrality(c.question).neutral &&
      c.scope.trim().length >= 30,
    progressText: (c) => {
      const n = checkQuestionNeutrality(c.question);
      if (c.question.trim().length < 12) return 'Question blank or under 12 characters';
      return n.neutral ? `Neutral framing verified (${c.question.trim().length} chars)` : 'Loaded wording detected';
    },
    gateWarning: (c) => {
      const n = checkQuestionNeutrality(c.question);
      return n.neutral ? null : n.hint;
    },
  },
  {
    id: 'ingest_sources',
    stepNumber: 3,
    title: 'Ingest Multi-Spectrum Sources',
    tab: 'sources',
    tabLabel: 'Sources & Ingestion',
    objective:
      'Collect at least 2 independent sources across at least 2 distinct categories (e.g. primary record, academic, public broadcaster, or media).',
    whyItMatters:
      'Comparing how distinct publication categories describe the same event is the foundation of omission detection.',
    pitfall:
      'Relying on syndicated copies from a single category inflates apparent consensus without adding independent verification.',
    actionInstruction:
      'Run Autonomous Ingestion on your question, fetch specific URLs, or add a primary document manually in Sources.',
    isDone: (c) => c.docs.length >= 2 && new Set(c.docs.map((d) => d.category)).size >= 2,
    progressText: (c) => {
      const cats = new Set(c.docs.map((d) => d.category)).size;
      return `${c.docs.length} source(s) across ${cats} category(ies) (target: 2+ docs, 2+ categories)`;
    },
    gateWarning: (c) => {
      const cats = new Set(c.docs.map((d) => d.category)).size;
      if (c.docs.length < 2) return 'Ingest or add at least 2 source documents before advancing.';
      if (cats < 2) {
        return 'Add at least one source from a second distinct category (e.g. Primary Record alongside Media Reporting) for balanced comparison.';
      }
      return null;
    },
  },
  {
    id: 'extract_nlp',
    stepNumber: 4,
    title: 'Extract Claims & NLP Tone Telemetry',
    tab: 'sources',
    tabLabel: 'Sources & Ingestion',
    objective:
      'Run quote-verified relationship extraction and NLP tone/subjectivity scoring on your sources.',
    whyItMatters:
      'Every claim requires a verbatim 50+ character quote naming both entities, while NLP measures emotional valence, subjectivity, and attribution ratio.',
    pitfall:
      'Treating headlines or summaries as evidence without checking whether verbatim text actually states the relationship.',
    actionInstruction:
      'Click "Extract & Tone All Pending" to run quote verification and NLP profiling, then spot-check factual claims in WIT Engine.',
    isDone: (c) =>
      c.docs.length > 0 && c.docs.every((d) => Boolean(d.extracted && d.toneProfile)),
    progressText: (c) => {
      const done = c.docs.filter((d) => d.extracted && d.toneProfile).length;
      return `${done} of ${c.docs.length} document(s) extracted & tone-profiled`;
    },
    gateWarning: (c) =>
      c.docs.some((d) => !d.extracted || !d.toneProfile)
        ? 'Run Extract & Tone on all pending sources first.'
        : null,
  },
  {
    id: 'cluster_omissions',
    stepNumber: 5,
    title: 'Group Narratives & Map Omissions',
    tab: 'narrative',
    tabLabel: 'Narrative & Omission',
    objective: 'Run computational NLP clustering and inspect the cross-corpus Omission Matrix.',
    whyItMatters:
      'Clusters reveal which sources share rhetorical framing, and the Omission Matrix exposes verified facts quietly left out by specific camps.',
    pitfall:
      'Assuming a loudly repeated claim is more factual than an understated procedural detail recorded in primary filings.',
    actionInstruction:
      'Run Narrative & Omission Analysis to compute TF-IDF clusters, corpus balance, and baseline omissions.',
    isDone: (c) => Boolean(c.corpusAnalysis && c.corpusAnalysis.clusters.length > 0),
    progressText: (c) =>
      c.corpusAnalysis
        ? `${c.corpusAnalysis.clusters.length} cluster(s), ${c.corpusAnalysis.omissionMatrix.length} baseline fact(s)`
        : 'Not analyzed yet',
    gateWarning: (c) =>
      !c.corpusAnalysis?.clusters.length
        ? 'Run Narrative & Omission Analysis so clusters and baseline omissions are mapped.'
        : null,
  },
  {
    id: 'adjudicate_evidence',
    stepNumber: 6,
    title: 'Grade Evidence & Adjudicate Counter-Claims',
    tab: 'evidence',
    tabLabel: 'Associations & Evidence',
    objective:
      'Review extracted relationships, separate Level 1 Association from coordination, and adjudicate every unreviewed counter-record.',
    whyItMatters:
      'SCAVENGER blocks approving any relationship that lacks supporting quotes or carries unreviewed contradicting records.',
    pitfall:
      'Conflating co-attendance or shared fellowship (Level 1 Association) with Direct Coordination (Level 6).',
    actionInstruction:
      'Open Associations & Evidence to review claims and adjudicate all unreviewed counter-evidence.',
    isDone: (c) => {
      const unreviewedContra = c.edges.reduce(
        (acc, e) => acc + e.contra.filter((ce) => ce.status === 'unreviewed').length,
        0
      );
      const anyReviewed = c.edges.some(
        (e) =>
          e.st === 'approved' ||
          e.st === 'rejected' ||
          e.contra.some((ce) => ce.status !== 'unreviewed')
      );
      return c.edges.length > 0 && anyReviewed && unreviewedContra === 0;
    },
    progressText: (c) => {
      const approved = c.edges.filter((e) => e.st === 'approved').length;
      const unrev = c.edges.reduce(
        (acc, e) => acc + e.contra.filter((ce) => ce.status === 'unreviewed').length,
        0
      );
      return `${c.edges.length} edge(s): ${approved} approved, ${unrev} unreviewed counter-record(s)`;
    },
    gateWarning: (c) => {
      const unrev = c.edges.reduce(
        (acc, e) => acc + e.contra.filter((ce) => ce.status === 'unreviewed').length,
        0
      );
      if (unrev > 0) {
        return `${unrev} unreviewed counter-evidence item(s) remain. Adjudicate them in Associations & Evidence before releasing findings.`;
      }
      return c.edges.length === 0
        ? 'Extract or propose at least one relationship first.'
        : null;
    },
  },
  {
    id: 'chronology_falsify',
    stepNumber: 7,
    title: 'Verify Chronology & Custom Kill Conditions',
    tab: 'chronology',
    tabLabel: 'Chronology & Squeeze',
    objective:
      'Record dated sequence milestones and author at least one case-specific Falsification Kill Condition.',
    whyItMatters:
      'Cause cannot follow effect. Authoring concrete, case-specific disproof criteria keeps conclusions falsifiable rather than boilerplate.',
    pitfall:
      'Relying on generic default kill conditions instead of stating what exact record would falsify your specific hypothesis.',
    actionInstruction:
      'Use the quick inputs below (or Chronology & Squeeze) to add a dated milestone and a custom case-specific Kill Condition.',
    isDone: (c) => {
      const hasCustomKill = c.killConditions.some(
        (k) => k.trim().length >= 8 && !DEFAULT_KILL_CONDITIONS.has(k.trim())
      );
      return (c.events.length >= 1 || c.squeeze.length >= 1) && hasCustomKill;
    },
    progressText: (c) => {
      const customCount = c.killConditions.filter(
        (k) => k.trim().length >= 8 && !DEFAULT_KILL_CONDITIONS.has(k.trim())
      ).length;
      return `${c.events.length} timeline event(s), ${c.squeeze.length} squeeze trace(s), ${customCount} custom kill condition(s)`;
    },
    gateWarning: (c) => {
      const customCount = c.killConditions.filter(
        (k) => k.trim().length >= 8 && !DEFAULT_KILL_CONDITIONS.has(k.trim())
      ).length;
      if (c.events.length === 0 && c.squeeze.length === 0) {
        return 'Add at least one dated timeline event or Squeeze Through trace.';
      }
      if (customCount === 0) {
        return 'Author at least 1 custom, case-specific Kill Condition below (default boilerplate lines alone do not satisfy falsification rigor).';
      }
      return null;
    },
  },
  {
    id: 'final_report',
    stepNumber: 8,
    title: 'Synthesize, Critique & Export Report',
    tab: 'report',
    tabLabel: 'Unbiased Report',
    objective:
      'Generate the balanced comparative report, run Adversarial Critique, and verify the sign-off checklist before export.',
    whyItMatters:
      'Separating Confirmed Findings, Comparative Cluster Framing, Plausible Leads, and Missing Evidence—followed by Adversarial Critique—eliminates blind spots.',
    pitfall:
      'Exporting or publishing before running Adversarial Critique lets weak causal leaps or one-sided omissions slip through.',
    actionInstruction:
      'Click "Generate Balanced Report", then click "Run Adversarial Critique" before downloading Markdown or PDF.',
    isDone: (c) => Boolean(c.structuredReport && c.critique),
    progressText: (c) =>
      c.structuredReport && c.critique
        ? `Report ready (${c.structuredReport.verdictLabel}) + Adversarial Critique passed`
        : c.structuredReport
        ? 'Report generated — Adversarial Critique still required'
        : 'Report & Adversarial Critique pending',
    gateWarning: (c) => {
      if (!c.structuredReport) return 'Generate the comparative report first.';
      if (!c.critique) return 'Run Adversarial Critique to validate the report before release.';
      return null;
    },
  },
];

const QUESTION_TEMPLATES = [
  {
    label: 'Media Boycott & Narrative Distortion',
    title: 'News Framing, Boycotts & Outlet Restrictions',
    question:
      'What documented institutional actions, advertiser boycotts, or regulatory bans affected news coverage of this issue, and how do competing outlets frame or omit baseline facts?',
  },
  {
    label: 'Procurement & Institutional Ties',
    title: 'Public Contracting & Advisory Relationships',
    question:
      'What documented contractual, financial, or advisory mechanisms connect the named decision-makers and private vendors around the procurement outcome?',
  },
  {
    label: 'Policy Squeeze-Through Trace',
    title: 'Policy Advocacy-to-Enactment Trace',
    question:
      'Which documented lobbying contacts, draft submissions, and timeline milestones trace how external recommendations entered final legislation?',
  },
];

const ALL_14_TOOL_LESSONS: Array<{
  tab: TabKey;
  title: string;
  os: string;
  purpose: string;
  steps: string[];
  checkQuestion: string;
  checkCorrect: string;
  checkDistractors: string[];
}> = [
  {
    tab: 'overview',
    title: 'Unified Overview & Orchestrator',
    os: 'Unified',
    purpose: 'Launch neutral multi-system investigations, switch OS views, and resume paused cases.',
    steps: [
      'Create a dedicated case per question so sources never cross-contaminate.',
      'Frame a mechanism question (WHO/WHAT/WHEN/HOW) without accusatory wording.',
      'Use Ask & Investigate to route work automatically across engines.',
    ],
    checkQuestion: 'Why keep unrelated topics in separate case dossiers?',
    checkCorrect: 'To prevent unrelated documents from distorting clustering and edge graphs.',
    checkDistractors: ['To bypass quote verification rules.', 'To skip saving backups.'],
  },
  {
    tab: 'sources',
    title: 'FORAGER · Sources & Ingestion',
    os: 'FORAGER',
    purpose: 'Collect impartial news wires, university papers, and statutory filings (FEC/LDA/FARA).',
    steps: [
      'Run Automated Ingestion or add primary filing URLs directly.',
      'Click Extract & Tone All Pending to inspect quotes and emotional framing.',
      'Check SHA-256 hashes and category balance before trusting claims.',
    ],
    checkQuestion: 'When does a second copy of the same wire article raise evidence strength?',
    checkCorrect: 'It does not—publication identity deduplication prevents double-counting.',
    checkDistractors: ['Every mirror URL doubles the 1–7 grade.', 'Headlines count as full primary text.'],
  },
  {
    tab: 'evidence',
    title: 'SCAV 10 · Evidence & Relationship Graph',
    os: 'SCAV 10',
    purpose: 'Review 50+ character verbatim quotes, assign 1–7 grades, and adjudicate counter-evidence.',
    steps: [
      'Confirm both actor names appear inside the verbatim quote.',
      'Adjudicate every unreviewed counter-evidence item before approving an edge.',
      'Distinguish Level 1 association from Level 6 documented coordination.',
    ],
    checkQuestion: 'What blocks an edge from receiving Approved status?',
    checkCorrect: 'Missing verbatim quotes or any unreviewed counter-evidence item.',
    checkDistractors: ['Having fewer than 5 entities.', 'Working offline in the browser.'],
  },
  {
    tab: 'chronology',
    title: 'PANOPTIC · Chronology & Squeeze Through',
    os: 'PANOPTIC',
    purpose: 'Verify whether an actor lobbying contact preceded a policy change step by step.',
    steps: [
      'Log dated filings and decisions in strict chronological order.',
      'Trace each Squeeze Through link (actor -> request -> contact date -> decision -> outcome).',
      'Write concrete falsification kill conditions that would disprove your link.',
    ],
    checkQuestion: 'What does a complete Squeeze Through link require?',
    checkCorrect: 'A documented chain showing contact before decision plus supporting sources.',
    checkDistractors: ['Similar wording alone proves causal influence.', 'Membership in the same association.'],
  },
  {
    tab: 'report',
    title: 'Unbiased Report & Adversarial Critique',
    os: 'SCAV 10',
    purpose: 'Synthesize verified findings, rival hypotheses, and unresolved gaps cleanly.',
    steps: [
      'Generate the structured report from reviewed sources and edges.',
      'Run Adversarial Critique to stress-test alternative explanations.',
      'Export the full dossier only after checking unresolved kill conditions.',
    ],
    checkQuestion: 'What is the purpose of Adversarial Critique?',
    checkCorrect: 'To test whether alternative non-coordinated explanations explain the record.',
    checkDistractors: ['To delete contradicting sources.', 'To rewrite verbatim quotes.'],
  },
  {
    tab: 'narrative',
    title: 'Narrative & Omission Matrix (NLP)',
    os: 'ASCENT',
    purpose: 'Run deterministic TF-IDF clustering and see which outlets omit baseline facts.',
    steps: [
      'Run Statistical NLP offline or Hybrid Gemini + NLP analysis.',
      'Inspect cluster terms to spot framing divergence across categories.',
      'Check the Omission Matrix for verified facts absent from specific camps.',
    ],
    checkQuestion: 'How does the Omission Matrix avoid bias?',
    checkCorrect: 'It scores factual coverage across distinct source categories mathematically.',
    checkDistractors: ['It ranks loud headlines higher than court filings.', 'It deletes minority viewpoints.'],
  },
  {
    tab: 'globe',
    title: 'Global Interests 3D Cartography',
    os: 'ASCENT',
    purpose: 'Map documented regional stakes, parent ties, and jurisdiction links on the 3D globe.',
    steps: [
      'Run Global Interest Mapping on your extracted actors and filings.',
      'Verify each regional stake points to a documented filing or record.',
      'Never infer national motive solely from geography or citizenship.',
    ],
    checkQuestion: 'What justifies adding a jurisdiction marker on the 3D globe?',
    checkCorrect: 'A documented registration, parent entity, or financial record linking the jurisdiction.',
    checkDistractors: ['An actor nationality or surname.', 'Uncited social media speculation.'],
  },
  {
    tab: 'wit',
    title: 'WIT Engine · Detail & Intent Check',
    os: 'SCAV 10',
    purpose: 'Catch date, age, location, and numerical inaccuracies while separating mistake from malice.',
    steps: [
      'Paste a specific claim or receive flagged statements from Audio Intelligence.',
      'Pick the factual category and cross-check against your case sources.',
      'Send verified date corrections straight to Chronology with one click.',
    ],
    checkQuestion: 'What core rule guides WIT Engine conclusions?',
    checkCorrect: 'A factual slip does not prove deliberate deception without independent intent evidence.',
    checkDistractors: ['Any wrong date proves a coordinated conspiracy.', 'WIT skips comparing primary documents.'],
  },
  {
    tab: 'picture_finder',
    title: 'Picture Finder & Visual Provenance',
    os: 'ASCENT',
    purpose: 'Search Wikimedia Commons or index primary photos without confusing lookalikes with identity.',
    steps: [
      'Search entity names, buildings, or events in Wikimedia Commons.',
      'Inspect licensing and provenance before toggling Verified Identity.',
      'Use Add to Sources to send verified photo provenance into the Sources Ledger.',
    ],
    checkQuestion: 'Should visual similarity alone mark a photo as Verified Identity?',
    checkCorrect: 'No — provenance, capture context, or primary attribution is required first.',
    checkDistractors: ['Yes, high pixel resolution proves identity.', 'Thumbnails override archival captions.'],
  },
  {
    tab: 'audio',
    title: 'Audio Intelligence & Transcript Check',
    os: 'PANOPTIC',
    purpose: 'Record consented audio or import transcripts (.txt/.srt/.vtt) to check spoken claims.',
    steps: [
      'Use live consented microphone capture or import a transcript file.',
      'Cross-check extracted spoken claims against your dossier documents.',
      'Route discrepancies directly into WIT Engine or Evidence Audit.',
    ],
    checkQuestion: 'How does Audio Intelligence protect user consent?',
    checkCorrect: 'Recording only starts on explicit button click and stops immediately on Stop.',
    checkDistractors: ['It records continuously in the background.', 'It edits raw source transcripts.'],
  },
  {
    tab: 'audit',
    title: 'Audit Trail, Schema & Backups',
    os: 'Governance',
    purpose: 'Inspect timestamped actions, validate schema compliance, and export/import portable JSON backups.',
    steps: [
      'Review every extraction rejection and manual edit in the Audit log.',
      'Download a complete JSON backup for Android APK sync or archival.',
      'Import backups cleanly to restore cases across web and mobile.',
    ],
    checkQuestion: 'Why keep rejected extraction logs in Audit?',
    checkCorrect: 'To keep full transparency on why weak candidates were filtered out.',
    checkDistractors: ['To lower the storage size.', 'To hide source URLs.'],
  },
  {
    tab: 'upgrades',
    title: 'University Self-Learning, PR Systems & Upgrades',
    os: 'Studio',
    purpose: 'Seek & translate university literature, monitor PR Closed/Open systems, and manage safe JSON upgrades.',
    steps: [
      'Seek undergraduate-to-doctoral papers via OpenAlex, Crossref, arXiv, and Wikipedia.',
      'Translate abstracts while keeping originals intact inside the Closed Epistemic Core.',
      'Inspect continuous self-build cycles, workflow adaptation, Nervous Bus logs, and JSON packs.',
    ],
    checkQuestion: 'How does SCAVENGER balance Closed & Open PR Systems?',
    checkCorrect: 'Closed Core locks primary evidence & rules; Open Boundary learns from scholarship & user workflow.',
    checkDistractors: ['Open Boundary overwrites verbatim quotes.', 'User demographics override reading depth.'],
  },
  {
    tab: 'qr_distribution',
    title: 'Regenerative QR Distribution',
    os: 'Distribution',
    purpose: 'Share permanent QR codes, redirect targets, and SHA-256 verified APK release manifests.',
    steps: [
      'Set permanent URL and destination routing mode cleanly.',
      'Verify APK integrity SHA-256 before sharing externally.',
      'Export or print QR codes with optional aggregate scan tracking.',
    ],
    checkQuestion: 'Why include a SHA-256 digest on the distribution panel?',
    checkCorrect: 'So recipients can confirm the standalone APK HTML matches the authentic build.',
    checkDistractors: ['To bypass browser CORS rules.', 'To shorten the URL automatically.'],
  },
  {
    tab: 'apk',
    title: 'Standalone Offline APK Builder',
    os: 'Distribution',
    purpose: 'Build and package the self-contained Android offline app (ASCENT_PANOPTIC_Platform.html) with case preloads.',
    steps: [
      'Export the standalone single-file HTML bundle with optional active case & JSON packs embedded.',
      'Run fully offline on Android WebView / Capacitor with zero backend dependency.',
      'All 12 APK modules (Capture, WIT, Learning, Nervous System, Guide) work standalone.',
    ],
    checkQuestion: 'Can the exported APK HTML run without connecting to this web server?',
    checkCorrect: 'Yes — it runs self-contained on Android with offline NLP, encrypted local vault, and direct public APIs.',
    checkDistractors: ['No — it requires localhost:3000.', 'Only read-only preview works offline.'],
  },
];

export const TutorialBanner: React.FC<TutorialBannerProps> = ({
  currentTab,
  activeCase,
  casesCount,
  isIngesting = false,
  isExtractingBatch = false,
  isAnalyzingCorpus = false,
  isGeneratingReport = false,
  isCritiquing = false,
  onNavigate,
  onCreateCase,
  onUpdateQuestionScope,
  onRunAutomatedIngestion,
  onExtractAllPending,
  onRunCorpusAnalysis,
  onGenerateReport,
  onCritiqueReport,
  onAddEvent,
  onAddKillCondition,
}) => {
  const [launchCount, setLaunchCount] = useState<number>(1);
  const [minimized, setMinimized] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(COACH_MINIMIZED_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [coachView, setCoachView] = useState<'stages' | 'tour'>('stages');
  const [tourIdx, setTourIdx] = useState<number>(0);
  const [tourFollowTab, setTourFollowTab] = useState<boolean>(true);
  const [tourQuizPick, setTourQuizPick] = useState<Record<string, string>>({});
  const [tourDoneTabs, setTourDoneTabs] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('scav_tour_done_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [guidedMode, setGuidedMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(COACH_GUIDED_MODE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [activeIdx, setActiveIdx] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(COACH_ACTIVE_STAGE_KEY));
      return Number.isFinite(saved) && saved >= 0 && saved < COACH_STEPS.length ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [showTheory, setShowTheory] = useState<boolean>(false);
  const [gateFeedback, setGateFeedback] = useState<string | null>(null);

  // Interactive Stage 1, 2 & 7 inline inputs
  const [newCaseTitle, setNewCaseTitle] = useState<string>('');
  const [quickQuestion, setQuickQuestion] = useState<string>(activeCase.question);
  const [quizAnswer, setQuizAnswer] = useState<'level1' | 'level6' | null>(null);
  const [quickEventDate, setQuickEventDate] = useState<string>('');
  const [quickEventTitle, setQuickEventTitle] = useState<string>('');
  const [quickKillDraft, setQuickKillDraft] = useState<string>('');

  // Upgraded Teaching Curriculum packs loaded from JSON
  const [teachingPacks, setTeachingPacks] = useState<DeclarativePack[]>(() => {
    try {
      const raw = localStorage.getItem(PACK_STORAGE_KEY);
      const list = raw ? (JSON.parse(raw) as DeclarativePack[]) : [];
      return list.filter((p) => p.enabled && p.type === 'teaching-module');
    } catch {
      return [];
    }
  });
  const [activeLessonIdx, setActiveLessonIdx] = useState<number>(0);
  const [drillIdx, setDrillIdx] = useState<number>(0);
  const [drillPick, setDrillPick] = useState<string | null>(null);
  const [curriculumOpen, setCurriculumOpen] = useState<boolean>(true);

  useEffect(() => {
    const syncTeachingPacks = () => {
      try {
        const raw = localStorage.getItem(PACK_STORAGE_KEY);
        const list = raw ? (JSON.parse(raw) as DeclarativePack[]) : [];
        setTeachingPacks(list.filter((p) => p.enabled && p.type === 'teaching-module'));
      } catch {
        setTeachingPacks([]);
      }
    };
    window.addEventListener('scavenger-packs-updated', syncTeachingPacks);
    window.addEventListener('storage', syncTeachingPacks);
    return () => {
      window.removeEventListener('scavenger-packs-updated', syncTeachingPacks);
      window.removeEventListener('storage', syncTeachingPacks);
    };
  }, []);

  useEffect(() => {
    setQuickQuestion(activeCase.question);
    setGateFeedback(null);
  }, [activeCase.id, activeCase.question]);

  useEffect(() => {
    setGateFeedback(null);
  }, [activeIdx]);

  useEffect(() => {
    try {
      const storedCount = Number(localStorage.getItem(LAUNCH_COUNT_KEY)) || 1;
      const sessionRecorded = sessionStorage.getItem(LAUNCH_SESSION_KEY);
      if (!sessionRecorded) {
        const newCount = storedCount + 1;
        localStorage.setItem(LAUNCH_COUNT_KEY, String(newCount));
        sessionStorage.setItem(LAUNCH_SESSION_KEY, 'true');
        setLaunchCount(newCount);
      } else {
        setLaunchCount(storedCount);
      }
    } catch {
      // Fallback
    }
  }, []);

  useEffect(() => {
    const openTour = () => {
      setMinimized(false);
      setCoachView('tour');
      const idx = ALL_14_TOOL_LESSONS.findIndex((l) => l.tab === currentTab);
      if (idx >= 0) setTourIdx(idx);
    };
    window.addEventListener('scav-open-tour', openTour);
    return () => window.removeEventListener('scav-open-tour', openTour);
  }, [currentTab]);

  useEffect(() => {
    if (coachView === 'tour' && tourFollowTab) {
      const idx = ALL_14_TOOL_LESSONS.findIndex((l) => l.tab === currentTab);
      if (idx >= 0) setTourIdx(idx);
    }
  }, [currentTab, coachView, tourFollowTab]);

  const markTourDone = (tabKey: string) => {
    setTourDoneTabs((prev) => {
      const next = prev.includes(tabKey) ? prev : [...prev, tabKey];
      try {
        localStorage.setItem('scav_tour_done_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };



  const toggleMinimized = (next: boolean) => {
    setMinimized(next);
    try {
      localStorage.setItem(COACH_MINIMIZED_KEY, String(next));
    } catch {}
  };

  const toggleGuidedMode = (next: boolean) => {
    setGuidedMode(next);
    setGateFeedback(null);
    try {
      localStorage.setItem(COACH_GUIDED_MODE_KEY, String(next));
    } catch {}
  };

  const selectStage = (idx: number) => {
    const clamped = Math.max(0, Math.min(COACH_STEPS.length - 1, idx));
    setActiveIdx(clamped);
    setGateFeedback(null);
    try {
      localStorage.setItem(COACH_ACTIVE_STAGE_KEY, String(clamped));
    } catch {}
  };

  const completionMap = useMemo(
    () => COACH_STEPS.map((step) => step.isDone(activeCase, casesCount)),
    [activeCase, casesCount]
  );
  const completedCount = completionMap.filter(Boolean).length;
  const firstPendingIdx = completionMap.findIndex((done) => !done);

  const currentStep = COACH_STEPS[activeIdx] || COACH_STEPS[0];
  const isCurrentStepDone = completionMap[activeIdx];
  const neutrality = checkQuestionNeutrality(quickQuestion);
  const pendingDocsCount = activeCase.docs.filter((d) => !d.extracted || !d.toneProfile).length;
  const activeGateMsg = currentStep.gateWarning(activeCase);

  const handleAdvanceStep = () => {
    if (guidedMode && !isCurrentStepDone) {
      setGateFeedback(
        activeGateMsg ||
          'Complete the quality gate for this step first, or switch to Expert Mode to inspect freely.'
      );
      return;
    }
    const next = Math.min(COACH_STEPS.length - 1, activeIdx + 1);
    selectStage(next);
    onNavigate(COACH_STEPS[next].tab);
  };

  if (minimized) {
    return (
      <div className="mb-4 px-4 py-2 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 text-xs">
          <Compass className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
          <span className="font-semibold text-stone-900 dark:text-zinc-100">
            Interactive Coach
          </span>
          <span className="font-mono-tabular text-stone-500 dark:text-zinc-400">
            {completedCount}/{COACH_STEPS.length} stages · {tourDoneTabs.length}/14 tools
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setCoachView('tour');
              toggleMinimized(false);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-blue-600" />
            <span>14-Tool Tour</span>
          </button>
          <button
            onClick={() => {
              setCoachView('stages');
              toggleMinimized(false);
            }}
            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
          >
            <span>Open Guide</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Interactive Investigation Coach"
      className="mb-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-semibold tracking-tight">
            Interactive Coach &amp; 14-Tool Tour
          </span>
          <span className="text-xs font-mono-tabular text-slate-300">
            Launch #{launchCount} · {completedCount}/{COACH_STEPS.length} stages · {tourDoneTabs.length}/14 tools
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px]">
            <button
              type="button"
              onClick={() => setCoachView('stages')}
              className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                coachView === 'stages' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              8-Stage Workflow
            </button>
            <button
              type="button"
              onClick={() => setCoachView('tour')}
              className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                coachView === 'tour' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              All 14 Tools
            </button>
          </div>

          {coachView === 'stages' && (
          <div className="inline-flex items-center p-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px]">
            <button
              type="button"
              onClick={() => toggleGuidedMode(true)}
              className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                guidedMode ? 'bg-blue-600 text-white font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              Guided
            </button>
            <button
              type="button"
              onClick={() => toggleGuidedMode(false)}
              className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                !guidedMode ? 'bg-slate-600 text-white font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              Expert
            </button>
          </div>
          )}

          {coachView === 'stages' && firstPendingIdx !== -1 && firstPendingIdx !== activeIdx && (
            <button
              onClick={() => {
                selectStage(firstPendingIdx);
                onNavigate(COACH_STEPS[firstPendingIdx].tab);
              }}
              className="px-2.5 py-1 text-[11px] font-medium bg-white/10 hover:bg-white/20 rounded text-white transition-colors whitespace-nowrap"
            >
              Next Open Step ({firstPendingIdx + 1})
            </button>
          )}
          <button
            onClick={() => (coachView === 'tour' ? setTourIdx(0) : selectStage(0))}
            title="Restart walkthrough"
            className="p-1.5 text-stone-300 hover:text-white rounded"
            aria-label="Restart walkthrough"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => toggleMinimized(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-stone-200 hover:text-white bg-white/10 rounded whitespace-nowrap"
          >
            <span>Minimize</span>
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {coachView === 'tour' && (() => {
        const lesson = ALL_14_TOOL_LESSONS[Math.min(tourIdx, ALL_14_TOOL_LESSONS.length - 1)];
        const opts = [lesson.checkCorrect, ...lesson.checkDistractors].sort((a, b) => a.localeCompare(b));
        const picked = tourQuizPick[lesson.tab];
        return (
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
                {ALL_14_TOOL_LESSONS.map((l, idx) => {
                  const done = tourDoneTabs.includes(l.tab);
                  const active = idx === tourIdx;
                  return (
                    <button
                      key={l.tab}
                      type="button"
                      onClick={() => setTourIdx(idx)}
                      className={`px-2.5 py-1 rounded text-[11px] whitespace-nowrap shrink-0 border ${
                        active
                          ? 'bg-blue-700 text-white border-blue-700 font-semibold'
                          : done
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                          : 'bg-stone-50 dark:bg-zinc-950 border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-zinc-300'
                      }`}
                    >
                      {idx + 1}. {l.title.split('·')[0].trim()}
                    </button>
                  );
                })}
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-zinc-400 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={tourFollowTab}
                  onChange={(e) => setTourFollowTab(e.target.checked)}
                />
                Follow active tab
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg text-xs">
              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400 uppercase font-semibold">
                      Tool {tourIdx + 1} of {ALL_14_TOOL_LESSONS.length} · {lesson.os}
                    </span>
                    <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                      {lesson.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      markTourDone(lesson.tab);
                      onNavigate(lesson.tab);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-blue-700 text-white font-semibold hover:bg-blue-800 whitespace-nowrap"
                  >
                    Open {lesson.title.split('·')[0].trim()} <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-stone-600 dark:text-zinc-300">{lesson.purpose}</p>
                <ol className="list-decimal pl-4 space-y-1 text-stone-700 dark:text-zinc-300">
                  {lesson.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
              </div>

              <div className="lg:col-span-5 p-3.5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-md space-y-2">
                <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
                  Quick Check
                </div>
                <p className="font-medium text-stone-800 dark:text-zinc-200">{lesson.checkQuestion}</p>
                <div className="space-y-1.5">
                  {opts.map((opt) => {
                    const isCorrect = opt === lesson.checkCorrect;
                    const chosen = picked === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setTourQuizPick((p) => ({ ...p, [lesson.tab]: opt }));
                          if (isCorrect) markTourDone(lesson.tab);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded border text-[11px] transition-colors ${
                          !picked
                            ? 'border-stone-200 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800'
                            : isCorrect
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-medium'
                            : chosen
                            ? 'border-red-500 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                            : 'border-stone-200 dark:border-zinc-800 opacity-60'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    disabled={tourIdx === 0}
                    onClick={() => setTourIdx((i) => Math.max(0, i - 1))}
                    className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markTourDone(lesson.tab);
                      setTourIdx((i) => (i + 1) % ALL_14_TOOL_LESSONS.length);
                    }}
                    className="px-2.5 py-1 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded font-semibold"
                  >
                    Next Tool →
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {coachView === 'stages' && (
      <>

      {/* Stepper Strip */}
      <div className="px-4 py-2.5 bg-stone-50 dark:bg-zinc-950 border-b border-stone-200 dark:border-zinc-800 flex items-center gap-1.5 overflow-x-auto">
        {COACH_STEPS.map((s, idx) => {
          const done = completionMap[idx];
          const active = idx === activeIdx;
          return (
            <button
              key={s.id}
              onClick={() => selectStage(idx)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs whitespace-nowrap transition-colors shrink-0 ${
                active
                  ? 'bg-blue-700 text-white font-semibold'
                  : done
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                  : 'bg-white dark:bg-zinc-900 text-stone-600 dark:text-zinc-400 border border-stone-200 dark:border-zinc-800 hover:text-stone-900 dark:hover:text-zinc-100'
              }`}
            >
              {done ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <span className="font-mono-tabular text-[11px]">{s.stepNumber}.</span>
              )}
              <span>{s.title}</span>
            </button>
          );
        })}
      </div>

      {/* Active Step Body */}
      <div className="p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
              <span className="font-mono-tabular uppercase tracking-wider text-blue-700 dark:text-blue-400 font-semibold">
                Step {currentStep.stepNumber} of {COACH_STEPS.length}
              </span>
              <span aria-hidden="true">·</span>
              <span>Module: {currentStep.tabLabel}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  isCurrentStepDone
                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                    : 'text-amber-700 dark:text-amber-400 font-medium'
                }
              >
                {isCurrentStepDone ? 'Completed' : 'In Progress'} ({currentStep.progressText(activeCase)})
              </span>
            </div>

            <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
              {currentStep.title}
            </h3>
            <p className="text-sm text-stone-700 dark:text-zinc-300 leading-relaxed">
              {currentStep.objective}{' '}
              <span className="text-stone-500 dark:text-zinc-400">
                {currentStep.actionInstruction}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => setShowTheory((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
              {showTheory ? 'Hide Lesson' : 'Why This Matters'}
            </button>

            {currentTab !== currentStep.tab && (
              <button
                onClick={() => onNavigate(currentStep.tab)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:bg-stone-800 dark:hover:bg-zinc-200 whitespace-nowrap"
              >
                <span>Open {currentStep.tabLabel}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Expandable Lesson / Common Pitfall */}
        {showTheory && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                Methodological Rationale
              </div>
              <p className="text-stone-600 dark:text-zinc-300 leading-relaxed">
                {currentStep.whyItMatters}
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                Pitfall to Avoid
              </div>
              <p className="text-stone-600 dark:text-zinc-300 leading-relaxed">
                {currentStep.pitfall}
              </p>
            </div>
          </div>
        )}

        {/* Interactive Contextual Micro-Sandbox per Stage */}
        {currentStep.id === 'create_case' && (
          <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
            <div className="text-xs font-semibold text-stone-800 dark:text-zinc-200">
              Start a Clean Investigation or Load a Starter Topic:
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newCaseTitle}
                onChange={(e) => setNewCaseTitle(e.target.value)}
                placeholder="Name your investigation (e.g., Regional News Boycott & Coverage Shifts)"
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <button
                onClick={() => {
                  const title = newCaseTitle.trim() || 'New Field Investigation';
                  onCreateCase(title);
                  setNewCaseTitle('');
                  selectStage(1);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Create & Advance to Step 2
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="text-stone-500 dark:text-zinc-400 self-center">
                Quick Templates:
              </span>
              {QUESTION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  onClick={() => {
                    onCreateCase(tpl.title);
                    setTimeout(() => {
                      onUpdateQuestionScope(tpl.question, DEFAULT_INVESTIGATION_SCOPE);
                    }, 30);
                    selectStage(1);
                  }}
                  className="px-2.5 py-1 rounded border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-700 dark:text-zinc-300"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {currentStep.id === 'frame_question' && (
          <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-stone-800 dark:text-zinc-200">
                Neutral Question Coach & Gate:
              </span>
              <span
                className={
                  neutrality.neutral
                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                    : 'text-amber-700 dark:text-amber-400 font-medium'
                }
              >
                {neutrality.neutral ? 'Neutral framing verified' : 'Needs neutral check'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={quickQuestion}
                onChange={(e) => setQuickQuestion(e.target.value)}
                placeholder="e.g., What documented decisions or boycotts affected news coverage?"
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <button
                disabled={quickQuestion.trim().length < 12 || !neutrality.neutral}
                onClick={() => {
                  onUpdateQuestionScope(
                    quickQuestion.trim(),
                    activeCase.scope || DEFAULT_INVESTIGATION_SCOPE
                  );
                  selectStage(2);
                  onNavigate('sources');
                }}
                className="px-3.5 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                Save Brief & Go to Sources
              </button>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-zinc-400">{neutrality.hint}</p>
          </div>
        )}

        {currentStep.id === 'ingest_sources' && (
          <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-stone-600 dark:text-zinc-300">
              Scavenge public wires, academic indices, and official registries across at least 2 distinct categories for:{' '}
              <strong className="text-stone-900 dark:text-zinc-100">
                "{activeCase.question || activeCase.title}"
              </strong>
            </span>
            <button
              disabled={isIngesting || !(activeCase.question || activeCase.title).trim()}
              onClick={async () => {
                onNavigate('sources');
                await onRunAutomatedIngestion(
                  (activeCase.question || activeCase.title).trim(),
                  ['impartial_news', 'academic', 'primary_records']
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              {isIngesting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {isIngesting ? 'Ingesting Sources...' : 'Run Multi-Source Ingestion'}
            </button>
          </div>
        )}

        {currentStep.id === 'extract_nlp' && (
          <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-stone-600 dark:text-zinc-300">
              {pendingDocsCount > 0
                ? `${pendingDocsCount} document(s) still awaiting quote-verified extraction and NLP tone analysis.`
                : 'All ingested documents have been extracted and NLP-profiled.'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {pendingDocsCount > 0 && (
                <button
                  disabled={isExtractingBatch}
                  onClick={async () => {
                    onNavigate('sources');
                    await onExtractAllPending();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {isExtractingBatch ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  {isExtractingBatch
                    ? 'Analyzing Pending Documents...'
                    : `Extract & Tone ${pendingDocsCount} Pending Doc(s)`}
                </button>
              )}
              <button
                onClick={() => onNavigate('wit')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-100 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5 text-amber-600" />
                Check Factual Details in WIT Engine
              </button>
            </div>
          </div>
        )}

        {currentStep.id === 'cluster_omissions' && (
          <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-stone-600 dark:text-zinc-300">
              Group sources by TF-IDF framing similarity and cross-check baseline facts in the Omission Matrix.
            </span>
            <button
              disabled={isAnalyzingCorpus || activeCase.docs.length === 0}
              onClick={async () => {
                onNavigate('narrative');
                await onRunCorpusAnalysis();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              {isAnalyzingCorpus ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {isAnalyzingCorpus ? 'Clustering Corpus...' : 'Run Narrative & Omission Clustering'}
            </button>
          </div>
        )}

        {currentStep.id === 'adjudicate_evidence' && (
          <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-stone-800 dark:text-zinc-200">
              <HelpCircle className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              Quick Epistemic Check: If Source A shows two figures spoke at the same 2023 forum, which level is that?
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setQuizAnswer('level1')}
                className={`px-3 py-1 rounded border ${
                  quizAnswer === 'level1'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white dark:bg-zinc-900 border-stone-300 dark:border-zinc-700'
                }`}
              >
                Level 1 — Association (Needs mechanism for more)
              </button>
              <button
                onClick={() => setQuizAnswer('level6')}
                className={`px-3 py-1 rounded border ${
                  quizAnswer === 'level6'
                    ? 'bg-red-700 text-white border-red-700'
                    : 'bg-white dark:bg-zinc-900 border-stone-300 dark:border-zinc-700'
                }`}
              >
                Level 6 — Direct Coordination
              </button>
            </div>
            {quizAnswer === 'level1' && (
              <p className="text-emerald-700 dark:text-emerald-400">
                Correct. Shared attendance or fellowship is strictly Level 1 Association unless separate records prove coordinated operational activity.
              </p>
            )}
            {quizAnswer === 'level6' && (
              <p className="text-red-700 dark:text-red-400">
                Not yet — co-appearance alone is never proof of coordination. Look for documented contracts, instructions, or filings first.
              </p>
            )}
          </div>
        )}

        {currentStep.id === 'chronology_falsify' && (
          <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="font-semibold text-stone-800 dark:text-zinc-200">
                  Quick-Add Timeline Milestone:
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={quickEventDate}
                    onChange={(e) => setQuickEventDate(e.target.value)}
                    className="w-32 px-2 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                  <input
                    type="text"
                    value={quickEventTitle}
                    onChange={(e) => setQuickEventTitle(e.target.value)}
                    placeholder="Dated event or filing..."
                    className="flex-1 px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                  <button
                    disabled={!quickEventDate || !quickEventTitle.trim()}
                    onClick={() => {
                      onAddEvent({
                        date: quickEventDate,
                        title: quickEventTitle.trim(),
                        actors: '',
                        url: '',
                        source: 'Investigator Milestone',
                        notes: 'Added via Guided Chronology Coach',
                      });
                      setQuickEventTitle('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md font-semibold disabled:opacity-40 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-stone-800 dark:text-zinc-200">
                  Author Custom Falsification Kill Condition:
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={quickKillDraft}
                    onChange={(e) => setQuickKillDraft(e.target.value)}
                    placeholder="Observation that would disprove this hypothesis..."
                    className="flex-1 px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                  <button
                    disabled={quickKillDraft.trim().length < 8}
                    onClick={() => {
                      onAddKillCondition(quickKillDraft.trim());
                      setQuickKillDraft('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-700 text-white rounded-md font-semibold disabled:opacity-40 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Save Kill Test
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {currentStep.id === 'final_report' && (
          <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-stone-600 dark:text-zinc-300">
              Generate the comparative report and run Adversarial Critique so both findings and weak inferences are explicitly audited.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                disabled={isGeneratingReport}
                onClick={async () => {
                  onNavigate('report');
                  await onGenerateReport();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                {isGeneratingReport ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                {isGeneratingReport ? 'Synthesizing Report...' : 'Generate Balanced Report'}
              </button>

              <button
                disabled={isCritiquing || !activeCase.structuredReport}
                onClick={async () => {
                  onNavigate('report');
                  await onCritiqueReport();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:bg-stone-800 dark:hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
              >
                {isCritiquing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                {isCritiquing ? 'Running Critique...' : 'Run Adversarial Critique'}
              </button>
            </div>
          </div>
        )}

        {/* Quality Gate Feedback Banner */}
        {(gateFeedback || (guidedMode && !isCurrentStepDone && activeGateMsg)) && (
          <div className="px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-md text-xs text-amber-900 dark:text-amber-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{gateFeedback || activeGateMsg}</span>
          </div>
        )}

        {/* Footer Step Controls */}
        <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <button
            disabled={activeIdx === 0}
            onClick={() => {
              const prev = Math.max(0, activeIdx - 1);
              selectStage(prev);
              onNavigate(COACH_STEPS[prev].tab);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-40 whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Previous Step
          </button>

          <button
            disabled={activeIdx >= COACH_STEPS.length - 1}
            onClick={handleAdvanceStep}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md disabled:opacity-40 whitespace-nowrap ${
              isCurrentStepDone
                ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                : 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-stone-800 dark:hover:bg-zinc-200'
            }`}
          >
            <span>
              {isCurrentStepDone
                ? 'Step Verified — Next Step'
                : guidedMode
                ? 'Verify Step to Advance'
                : 'Continue to Next Step'}
            </span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Upgraded JSON Teaching Curriculum & Practice Drills */}
        {teachingPacks.length > 0 && (() => {
          const activeMod = teachingPacks[0].data as TeachingModuleData;
          const lessons = activeMod?.lessons || [];
          const lesson = lessons[Math.min(activeLessonIdx, Math.max(0, lessons.length - 1))];
          const drills = activeMod?.practicePrompts || [];
          const drill = drills.length ? drills[drillIdx % drills.length] : null;
          const drillOptions = drill
            ? [drill.correct, ...drill.distractors].sort((a, b) => a.localeCompare(b))
            : [];
          const validTabs = new Set<TabKey>([
            'overview',
            'sources',
            'evidence',
            'chronology',
            'report',
            'narrative',
            'globe',
            'audit',
            'upgrades',
            'qr_distribution',
            'apk',
            'wit',
            'picture_finder',
            'audio',
          ]);

          return (
            <div className="mt-4 pt-4 border-t border-stone-200 dark:border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-semibold text-stone-900 dark:text-zinc-100">
                    Upgraded Curriculum: {activeMod.title}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium text-[11px]">
                    {lessons.length} Lessons · {drills.length} Drills
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCurriculumOpen((v) => !v)}
                  className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  {curriculumOpen ? 'Collapse Curriculum' : 'Expand Curriculum'}
                </button>
              </div>

              {curriculumOpen && lesson && (
                <div className="space-y-3">
                  {activeMod.subtitle && (
                    <p className="text-xs text-stone-500 dark:text-zinc-400">{activeMod.subtitle}</p>
                  )}

                  {/* Lesson Tabs */}
                  <div className="flex flex-wrap gap-1.5">
                    {lessons.map((l, idx) => (
                      <button
                        key={l.title}
                        type="button"
                        onClick={() => setActiveLessonIdx(idx)}
                        className={`px-2.5 py-1 rounded text-xs transition-colors ${
                          idx === activeLessonIdx
                            ? 'bg-blue-700 text-white font-semibold'
                            : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-200 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {l.title}
                      </button>
                    ))}
                  </div>

                  {/* Active Lesson Card */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg text-xs">
                    <div className="lg:col-span-7 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-sm text-stone-900 dark:text-zinc-100">
                          {lesson.title}
                        </div>
                        {lesson.tab && validTabs.has(lesson.tab as TabKey) && (
                          <button
                            type="button"
                            onClick={() => onNavigate(lesson.tab as TabKey)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold text-[11px]"
                          >
                            <span>Open Screen</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <p className="text-stone-600 dark:text-zinc-300">{lesson.objective}</p>
                      <ol className="list-decimal pl-4 space-y-1.5 text-stone-700 dark:text-zinc-300">
                        {lesson.steps.map((st, sIdx) => (
                          <li key={sIdx}>{st}</li>
                        ))}
                      </ol>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div className="p-2.5 rounded bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                          <div className="font-semibold text-blue-700 dark:text-blue-400 mb-0.5">
                            Why It Matters
                          </div>
                          <p className="text-stone-600 dark:text-zinc-400">{lesson.whyItMatters}</p>
                        </div>
                        {lesson.pitfall && (
                          <div className="p-2.5 rounded bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50">
                            <div className="font-semibold text-amber-800 dark:text-amber-300 mb-0.5">
                              Pitfall to Avoid
                            </div>
                            <p className="text-amber-900 dark:text-amber-200/80">{lesson.pitfall}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Interactive Assembly Practice Drill */}
                    {drill && (
                      <div className="lg:col-span-5 p-3.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                            <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
                            Practice Check ({(drillIdx % drills.length) + 1}/{drills.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDrillIdx((i) => (i + 1) % drills.length);
                              setDrillPick(null);
                            }}
                            className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            Next Question
                          </button>
                        </div>
                        <p className="font-medium text-stone-800 dark:text-zinc-200">{drill.question}</p>
                        <div className="space-y-1.5">
                          {drillOptions.map((opt) => {
                            const chosen = drillPick === opt;
                            const isCorrect = opt === drill.correct;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setDrillPick(opt)}
                                className={`w-full text-left px-2.5 py-1.5 rounded border text-[11px] transition-colors ${
                                  drillPick == null
                                    ? 'border-stone-200 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800'
                                    : isCorrect
                                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-medium'
                                    : chosen
                                    ? 'border-red-500 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                                    : 'border-stone-200 dark:border-zinc-800 opacity-60'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {drillPick != null && (
                          <div className="p-2 rounded bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-[11px] text-stone-700 dark:text-zinc-300">
                            <strong>{drillPick === drill.correct ? 'Correct: ' : 'Note: '}</strong>
                            {drill.explanation}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>
      </>
      )}
    </section>
  );
};
