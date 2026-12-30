// SCAV App Improvement Area Classifier
// Deterministic, offline-first analyzer that reads the ENTIRE document text (no truncation cap)
// to identify which area(s) of the app a document can help improve — Brain & Loop, Nervous System,
// Memory & Recall, Evidence & Verification, Safety & Privacy, Local & Domain Context,
// Education & Study, or Media & Prompt Workflows — using exact matched signals and honest caveats.
// Untrusted text is NEVER executed or auto-promoted; all outputs are strictly advisory metadata.

export type ImprovementTargetKey =
  | 'brain'
  | 'nervous_system'
  | 'memory'
  | 'verification'
  | 'safety_privacy'
  | 'local_context'
  | 'education_study'
  | 'media_creative';

export type CoreEngineeringAreaKey = 'brain' | 'nervous_system' | 'memory' | 'verification';

export type DocumentGenreId =
  | 'agentic_self_improvement'
  | 'memory_architecture'
  | 'systems_governance_safety'
  | 'evidence_verification_protocol'
  | 'bio_cybernetics_control'
  | 'deep_learning_ml_research'
  | 'domain_intelligence_local'
  | 'education_and_study'
  | 'media_and_prompt_workflows'
  | 'operational_spec_handover'
  | 'general_reference_or_other';

export type ImprovementFitVerdict = 'strong_fit' | 'partial_fit' | 'low_fit' | 'reference_only';

export type RecommendedLoopScope =
  | 'playbook_guidance'
  | 'recall_weights'
  | 'extraction_heuristics'
  | 'approved_lesson'
  | 'none';

export interface ImprovementFocusConfig {
  activeTargets: Record<CoreEngineeringAreaKey, boolean>;
  focusTerms: string[];
  updatedAt: string;
}

export const IMPROVEMENT_FOCUS_STORAGE_KEY = 'scav_improvement_focus_v2';

export const IMPROVEMENT_TARGET_META: Record<
  ImprovementTargetKey,
  { label: string; shortLabel: string; appHome: string; description: string }
> = {
  brain: {
    label: 'Brain & Loop',
    shortLabel: 'Brain',
    appHome: '6-Step Loop & 7 Tests · Self-Improvement & Playbooks',
    description: 'Scoped learning loops, baseline/stand-in checks, evaluation tests, playbooks, and rollback.',
  },
  nervous_system: {
    label: 'Nervous System & Routing',
    shortLabel: 'Nervous System',
    appHome: 'Self-Improvement & Playbooks · AI Model Router',
    description: 'Modular interfaces, tool/model routing, 20-call Budget Governor, and step-by-step error/consistency ledgers.',
  },
  memory: {
    label: 'Memory & Recall',
    shortLabel: 'Memory',
    appHome: 'Memory Vault (Stores 1–3) · Recall Engine',
    description: 'Immutable append-only records, checksums, assumption registers, weighted recall, and dissent preservation.',
  },
  verification: {
    label: 'Evidence & Verification',
    shortLabel: 'Verification',
    appHome: 'Evidence Line · Chronology · Narrative · Tea Room',
    description: 'Corroboration, counter-evidence, chain of custody, verbatim quotes, and data-gap vs. negative-finding checks.',
  },
  safety_privacy: {
    label: 'Safety & Privacy',
    shortLabel: 'Safety',
    appHome: 'Quarantine · Under-18 Privacy Gate · Audit',
    description: 'Prompt-injection defense, separation of duties, least privilege, human approval gates, and consent controls.',
  },
  local_context: {
    label: 'Local & Domain Context',
    shortLabel: 'Local / Domain',
    appHome: 'SA Cities & Growth · Globe · Sources',
    description: 'Regional briefings, South African cities and townships, business opportunities, policy, and market intelligence.',
  },
  education_study: {
    label: 'Education & Study',
    shortLabel: 'Education',
    appHome: 'Education Hub · Andre Tutor · ADRE Studio & PDFs',
    description: 'Teaching methods, study workflows, research synthesis, literacy, curricula, and bilingual glossary support.',
  },
  media_creative: {
    label: 'Media & Prompt Workflows',
    shortLabel: 'Media / Prompts',
    appHome: 'Photo Studio · Audio · Picture Finder',
    description: 'Visual prompt constraints, multimodal generation, audio analysis, and reusable creative tips and warnings.',
  },
};

export const CORE_AREA_KEYS: CoreEngineeringAreaKey[] = [
  'brain',
  'nervous_system',
  'memory',
  'verification',
];

export function createDefaultImprovementFocus(): ImprovementFocusConfig {
  return {
    activeTargets: {
      brain: true,
      nervous_system: true,
      memory: true,
      verification: true,
    },
    focusTerms: [
      'stand-in',
      'assumption register',
      'null network',
      'ablation',
      'rollback',
      'human approval',
      'provenance',
      'ledger',
      'dissent',
      'quarantine',
      'data gap',
      'separation of duties',
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function loadImprovementFocus(): ImprovementFocusConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultImprovementFocus();
    }
    const raw = window.localStorage.getItem(IMPROVEMENT_FOCUS_STORAGE_KEY);
    if (!raw) return createDefaultImprovementFocus();
    const parsed = JSON.parse(raw) as Partial<ImprovementFocusConfig>;
    const defaults = createDefaultImprovementFocus();
    return {
      activeTargets: {
        brain: parsed.activeTargets?.brain ?? defaults.activeTargets.brain,
        nervous_system: parsed.activeTargets?.nervous_system ?? defaults.activeTargets.nervous_system,
        memory: parsed.activeTargets?.memory ?? defaults.activeTargets.memory,
        verification: parsed.activeTargets?.verification ?? defaults.activeTargets.verification,
      },
      focusTerms: Array.isArray(parsed.focusTerms)
        ? parsed.focusTerms.map((k) => String(k).trim()).filter(Boolean).slice(0, 40)
        : defaults.focusTerms,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : defaults.updatedAt,
    };
  } catch {
    return createDefaultImprovementFocus();
  }
}

export function saveImprovementFocus(config: ImprovementFocusConfig): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(IMPROVEMENT_FOCUS_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // ignore storage quota errors
  }
}

interface AreaRule {
  id: DocumentGenreId;
  areaKey: ImprovementTargetKey;
  label: string;
  shortLabel: string;
  appHome: string;
  description: string;
  targetWeights: Record<CoreEngineeringAreaKey, number>;
  defaultScope: RecommendedLoopScope;
  patterns: Array<{ label: string; regex: RegExp; weight: number }>;
  guidanceNote: string;
}

const AREA_RULES: AreaRule[] = [
  {
    id: 'agentic_self_improvement',
    areaKey: 'brain',
    label: 'Brain & Self-Improvement Loop',
    shortLabel: 'Brain & Loop',
    appHome: '6-Step Loop & 7 Tests · Self-Improvement & Playbooks',
    description: 'Frameworks for improving playbooks, prompts, harnesses, evaluation loops, update budgets, and rollback.',
    targetWeights: { brain: 1.0, nervous_system: 0.75, memory: 0.65, verification: 0.75 },
    defaultScope: 'playbook_guidance',
    patterns: [
      { label: 'self-improvement', regex: /\bself[-\s]?improv\w*\b/i, weight: 4 },
      { label: 'scaffolding / harness', regex: /\b(scaffold\w*|agent\s+harness|operational\s+scaffold)\b/i, weight: 4 },
      { label: 'prompt optimization', regex: /\b(prompt\s+optimiz\w*|textual\s+gradient|reflexion|self[-\s]?refine|gepa|opro)\b/i, weight: 3 },
      { label: 'rollback / versioning', regex: /\b(rollback|version\s+history|revert\w*|undo|backtrack\w*)\b/i, weight: 3 },
      { label: 'held-out evaluation', regex: /\b(held[-\s]?out|regression\s+(?:check|test|track)|benchmark\s+mutation|eval\w*\s+budget)\b/i, weight: 3 },
      { label: 'independent judge', regex: /\b(independent\s+(?:judge|evaluator)|judge[-\s]?based|verifier[-\s]?gated|layered\s+gating)\b/i, weight: 3 },
      { label: 'tool routing', regex: /\b(tool\s+(?:routing|governance|refinement|creation)|dynamic\s+routing)\b/i, weight: 2 },
      { label: 'update budget', regex: /\b(fixed\s+budget|resource\s+budget|budget\s+governor|update\s+scope)\b/i, weight: 2 },
      { label: 'skill library / playbook', regex: /\b(skill\s+library|reusable\s+skill|playbook\w*|dynamic\s+cheatsheet)\b/i, weight: 2 },
      { label: 'self-evolution', regex: /\b(self[-\s]?evolv\w*|continual\s+learning|test[-\s]?time\s+(?:adaptation|evolution)|autonomous\s+(?:software|program)\s+(?:evolution|improvement)|automated\s+program\s+repair)\b/i, weight: 3 },
      { label: 'metacognition / calibration', regex: /\b(metacognit\w*|self[-\s]?monitor\w*|confidence\s+calibration|cognitive\s+architecture|common\s+model\s+of\s+cognition)\b/i, weight: 4 },
      { label: 'multi-objective optimization', regex: /\b(multi[-\s]?objective|evolutionary\s+(?:software\s+)?(?:architecture|optimization|optimisation)|pareto\s+front|architecture\s+optimiz\w*)\b/i, weight: 3 },
    ],
    guidanceNote: 'Applies directly to the 6-Step Loop & 7 Tests and Self-Improvement & Playbooks.',
  },
  {
    id: 'memory_architecture',
    areaKey: 'memory',
    label: 'Memory Vault & Recall',
    shortLabel: 'Memory & Recall',
    appHome: 'Memory Vault (Stores 1–3) · Recall Engine',
    description: 'Designs for long-term memory stores, retrieval ranking, recency/importance/relevance, consolidation, and provenance.',
    targetWeights: { brain: 0.65, nervous_system: 0.45, memory: 1.0, verification: 0.65 },
    defaultScope: 'recall_weights',
    patterns: [
      { label: 'memory stream / store', regex: /\b(memory\s+(?:stream|bank|store|vault|object|structure|graph|os)|episodic\s+memory|external\s+memory)\b/i, weight: 4 },
      { label: 'recency / importance / relevance', regex: /\b(recency|importance\s+score|weighted\s+recall|memory\s+retrieval|hybrid\s+heuristic)\b/i, weight: 4 },
      { label: 'generative agents', regex: /\b(generative\s+agents?|reflection\s+tree|simulacra)\b/i, weight: 3 },
      { label: 'memory poisoning / pruning', regex: /\b(memory\s+(?:poisoning|corruption|pruning|eviction|consolidation)|forgetting\s+failure)\b/i, weight: 3 },
      { label: 'experience memory', regex: /\b(experience\s+memory|memogen|positive\s+record|negative\s+record|failure[-\s]?avoidance)\b/i, weight: 3 },
      { label: 'provenance / hash', regex: /\b(provenance|sha[-\s]?256|checksum|append[-\s]?only|immutable\s+(?:ledger|record))\b/i, weight: 3 },
      { label: 'vector / RAG retrieval', regex: /\b(retrieval[-\s]?augmented|\brag\b|vector\s+retrieval|embedding\s+index|knowledge\s+graph)\b/i, weight: 2 },
      { label: 'citation trace', regex: /\b(source\s+trace|record\s+link|original\s+record|unverified\s+note)\b/i, weight: 2 },
      { label: 'plasticity / forgetting control', regex: /\b(catastrophic\s+forgetting|neuroplastic\w*|synaptic\s+plasticity|adaptive\s+weights?|memory\s+decay)\b/i, weight: 3 },
    ],
    guidanceNote: 'Applies to Store 1–3 boundaries, Recall Engine weights, and reusable Tips/Warnings.',
  },
  {
    id: 'bio_cybernetics_control',
    areaKey: 'nervous_system',
    label: 'Nervous System (Ports, Ledgers & Controls)',
    shortLabel: 'Nervous System',
    appHome: 'Self-Improvement & Playbooks · 6-Step Loop & 7 Tests',
    description: 'Clean port interfaces, energy/consistency ledgers, null-baseline controls, labelled stand-ins, and assumption registers.',
    targetWeights: { brain: 0.75, nervous_system: 0.95, memory: 0.65, verification: 0.9 },
    defaultScope: 'playbook_guidance',
    patterns: [
      { label: 'connectome / wiring diagram', regex: /\b(connectom\w*|wiring\s+diagram|spiking\s+neuron|motor\s+neuron|descending\s+neuron|sensory\s+neuron)\b/i, weight: 4 },
      { label: 'port-Hamiltonian / energy ledger', regex: /\b(port[-\s]?hamiltonian|energy\s+ledger|energy\s+audit|dissipation|conservation\s+law|actuator\s+port)\b/i, weight: 5 },
      { label: 'labelled stand-in', regex: /\b(stand[-\s]?in|engineered\s+controller|hand[-\s]?written\s+rule|open[-\s]?loop\s+replay)\b/i, weight: 4 },
      { label: 'null network / ablation', regex: /\b(null\s+network|shuffled\s+network|lesion|ablation|control\s+condition|permut\w+\s+target)\b/i, weight: 4 },
      { label: 'assumption register', regex: /\b(assumption\s+register|labelled\s+edit|switchable|post[-\s]?hoc|pre[-\s]?registered|fidelity\s+criterion)\b/i, weight: 4 },
      { label: 'closed-loop control', regex: /\b(closed[-\s]?loop|feedback\s+loop|reflex|propriocept\w*|cybernetic\w*|homeosta\w*)\b/i, weight: 3 },
      { label: 'data gap vs. negative result', regex: /\b(data\s+gap|not\s+biology|incomplete\s+dataset|untyped|numerical\s+artefact|convergence)\b/i, weight: 4 },
      { label: 'self-healing / fault recovery', regex: /\b(self[-\s]?heal\w*|fault\s+(?:recovery|tolerance|detection)|architectural\s+adaptation|mape[-\s]?k|autonomic\s+computing)\b/i, weight: 4 },
      { label: 'runtime reconfiguration', regex: /\b(runtime\s+reconfig\w*|dynamic\s+reconfig\w*|self[-\s]?adapt\w*\s+(?:software|system|architecture)|model[-\s]?based\s+adaptation)\b/i, weight: 4 },
    ],
    guidanceNote: 'Supplies concrete engineering patterns (ports, ledgers, stand-in checks, assumption registers) — not biological self-rewiring.',
  },
  {
    id: 'systems_governance_safety',
    areaKey: 'safety_privacy',
    label: 'Safety, Modularity & Approval Gates',
    shortLabel: 'Safety & Privacy',
    appHome: 'Quarantine · Under-18 Privacy Gate · Nervous System',
    description: 'Bounded services, separation of duties, least privilege, audits, injection defense, and human oversight.',
    targetWeights: { brain: 0.55, nervous_system: 0.9, memory: 0.55, verification: 1.0 },
    defaultScope: 'playbook_guidance',
    patterns: [
      { label: 'separation of duties', regex: /\b(separation\s+of\s+(?:duties|concerns)|division\s+of\s+labour|modular\w*|decomposab\w*)\b/i, weight: 4 },
      { label: 'least privilege', regex: /\b(least[-\s]?privilege|\bpola\b|attenuated\s+permission|ambient\s+authority|bounded\s+service)\b/i, weight: 4 },
      { label: 'human oversight', regex: /\b(human\s+(?:oversight|approval|intervention|in[-\s]?the[-\s]?loop)|human\s+agency)\b/i, weight: 3 },
      { label: 'agoric / CAIS', regex: /\b(comprehensive\s+ai\s+services|\bcais\b|agoric|abstraction\s+boundar\w*)\b/i, weight: 3 },
      { label: 'circuit breaker / containment', regex: /\b(circuit[-\s]?breaker|containment|sandbox\w*|blast\s+radius|quarantin\w*)\b/i, weight: 3 },
      { label: 'prompt injection defense', regex: /\b(prompt\s+injection|indirect\s+injection|untrusted\s+(?:data|input)|instruction[-\s]?data\s+channel)\b/i, weight: 3 },
      { label: 'audit / monitoring', regex: /\b(independent\s+audit\w*|monitoring\s+agent|principal[-\s]?agent|safety\s+engineering)\b/i, weight: 3 },
      { label: 'under-18 / privacy consent', regex: /\b(minor\s+personal|guardian\s+consent|under[-\s]?18|data\s+privacy|personal\s+information)\b/i, weight: 3 },
      { label: 'anomaly / immune defense', regex: /\b(artificial\s+immune|anomaly\s+detection|intrusion\s+detection|self[-\s]?non[-\s]?self|negative\s+selection|innate\s+immunity)\b/i, weight: 4 },
    ],
    guidanceNote: 'Strengthens routing boundaries, Quarantine, Under-18 consent checks, and human approval.',
  },
  {
    id: 'evidence_verification_protocol',
    areaKey: 'verification',
    label: 'Evidence Line & Verification',
    shortLabel: 'Verification',
    appHome: 'Evidence Line · Chronology · Narrative · Tea Room',
    description: 'Standards for open-source investigation, chain of custody, counter-evidence, corroboration, and reproducible reporting.',
    targetWeights: { brain: 0.45, nervous_system: 0.4, memory: 0.85, verification: 1.0 },
    defaultScope: 'extraction_heuristics',
    patterns: [
      { label: 'open-source investigation', regex: /\b(open\s*source\s+investigation|berkeley\s+protocol|\bohchr\b|digital\s+evidence)\b/i, weight: 5 },
      { label: 'chain of custody', regex: /\b(chain\s+of\s+custody|preservation|authentication|hash\s+value|checksum)\b/i, weight: 4 },
      { label: 'corroboration / triangulation', regex: /\b(corroborat\w*|triangulat\w*|independent\s+source|primary\s+source|cross[-\s]?verif\w*)\b/i, weight: 3 },
      { label: 'counter-evidence / dissent', regex: /\b(counter[-\s]?evidence|contradict\w*|competing\s+(?:hypothesis|explanation|story)|dissent|falsif\w*)\b/i, weight: 4 },
      { label: 'fact verification', regex: /\b(claim\s+verification|fact[-\s]?check\w*|source\s+reliability|credibility\s+assessment)\b/i, weight: 3 },
      { label: 'ethics / harm minimization', regex: /\b(do\s+no\s+harm|informed\s+consent|vulnerable|redact\w*|minimi[sz]e\s+harm)\b/i, weight: 2 },
    ],
    guidanceNote: 'Applies to Evidence Line approval gates, extraction checks, and Store 1 provenance.',
  },
  {
    id: 'operational_spec_handover',
    areaKey: 'brain',
    label: 'App Specs, Schemas & Playbooks',
    shortLabel: 'App Specs',
    appHome: 'Self-Improvement & Playbooks · Audit · Settings & More',
    description: 'Direct operational instructions, schemas, checklists, acceptance criteria, or handovers written for this app.',
    targetWeights: { brain: 0.75, nervous_system: 0.8, memory: 0.85, verification: 0.85 },
    defaultScope: 'playbook_guidance',
    patterns: [
      { label: 'SCAV / architecture rule', regex: /\b(scav(?:enger)?\s*[0-9.]*|store\s*[123]|immutable\s+limit|7\s*fixed\s*tests|6[-\s]?step\s+loop)\b/i, weight: 5 },
      { label: 'acceptance / test criteria', regex: /\b(acceptance\s+criteria|checklist|must\s+not|shall\s+not|mandatory|pass\s*\/\s*fail)\b/i, weight: 3 },
      { label: 'schema / JSON contract', regex: /\b(schema_version|json\s+schema|data\s+template|interface\s+contract|api\s+adapter)\b/i, weight: 3 },
      { label: 'handover / roadmap', regex: /\b(handover|implementation\s+plan|migration|specification|playbook|runbook|sop)\b/i, weight: 3 },
      { label: 'approval / safety gate', regex: /\b(approval\s+gate|human\s+review|do\s+not\s+auto[-\s]?activate|undo\s+button)\b/i, weight: 3 },
    ],
    guidanceNote: 'Convert verified requirements into small, testable proposals in the 6-Step Loop.',
  },
  {
    id: 'deep_learning_ml_research',
    areaKey: 'brain',
    label: 'Deep Learning & Model Research',
    shortLabel: 'Model Research',
    appHome: 'AI Model Router · 6-Step Loop (Prompt & Eval Patterns)',
    description: 'Research on neural architectures, training-free adaptation, multimodal generation, reasoning, or drift safeguards.',
    targetWeights: { brain: 0.65, nervous_system: 0.35, memory: 0.45, verification: 0.4 },
    defaultScope: 'approved_lesson',
    patterns: [
      { label: 'neural network / foundation model', regex: /\b(foundation\s+model|large\s+language\s+model|\bllm\b|\bvlm\b|transformer|diffusion\s+model|fine[-\s]?tun\w*)\b/i, weight: 3 },
      { label: 'reinforcement learning', regex: /\b(reinforcement\s+learning|\brlhf\b|\brlv?r\b|\bppo\b|\bdpo\b|\bgrpo\b|reward\s+model)\b/i, weight: 3 },
      { label: 'model collapse / drift', regex: /\b(model\s+collapse|catastrophic\s+forgetting|distribution\s+shift|reward\s+hacking|calibration)\b/i, weight: 3 },
      { label: 'parameter / weights update', regex: /\b(parameter\s+update|gradient\s+descent|neural\s+weights|lora|distill\w*)\b/i, weight: 2 },
      { label: 'benchmark results', regex: /\b(ablation\s+study|quantitative\s+comparison|state[-\s]?of[-\s]?the[-\s]?art|pass\s+rate|overall\s+score)\b/i, weight: 2 },
    ],
    guidanceNote: 'Extract reusable prompt, memory, or evaluation patterns — local web/APK builds do not retrain model weights.',
  },
  {
    id: 'media_and_prompt_workflows',
    areaKey: 'media_creative',
    label: 'Media, Visual & Prompt Workflows',
    shortLabel: 'Media / Prompts',
    appHome: 'Photo Studio · Audio · Picture Finder',
    description: 'Methods for image/visual constraints, multimodal inspection, speech/audio handling, and reusable prompt lessons.',
    targetWeights: { brain: 0.5, nervous_system: 0.25, memory: 0.45, verification: 0.35 },
    defaultScope: 'approved_lesson',
    patterns: [
      { label: 'text-to-image / visual generation', regex: /\b(text[-\s]?to[-\s]?image|image\s+generation|visual\s+inspection|pixel\s+space|reference\s+image)\b/i, weight: 4 },
      { label: 'multimodal constraints', regex: /\b(multimodal|visual\s+constraint|spatial\s+relation|caption\w*|speech[-\s]?to[-\s]?text|audio\s+transcript\w*)\b/i, weight: 3 },
      { label: 'prompt repair / reuse', regex: /\b(working\s+prompt|prompt\s+repair|candidate\s+sample|experience\s+reuse)\b/i, weight: 3 },
    ],
    guidanceNote: 'Store effective constraints as Tips and recurring visual failures as Warnings.',
  },
  {
    id: 'education_and_study',
    areaKey: 'education_study',
    label: 'Education, Tutoring & Study',
    shortLabel: 'Education & Study',
    appHome: 'Education Hub · Andre Tutor · ADRE Studio & PDFs',
    description: 'Pedagogy, scaffolding for learners, study techniques, curriculum notes, and multilingual glossary material.',
    targetWeights: { brain: 0.3, nervous_system: 0.2, memory: 0.4, verification: 0.35 },
    defaultScope: 'approved_lesson',
    patterns: [
      { label: 'curriculum / learner', regex: /\b(curriculum|syllabus|pedagog\w*|tutor\w*|apprentice|textbook|study\s+guide|glossary|bilingual)\b/i, weight: 4 },
      { label: 'assessment / rubric', regex: /\b(assessment|rubric|grading|learning\s+outcome|scaffolded\s+learning|comprehension)\b/i, weight: 3 },
    ],
    guidanceNote: 'Useful for Education Hub, Andre Tutor, ADRE Studio & PDFs, and the offline bilingual glossary.',
  },
  {
    id: 'domain_intelligence_local',
    areaKey: 'local_context',
    label: 'Local Briefings & Domain Context',
    shortLabel: 'Local / Domain',
    appHome: 'SA Cities & Growth · Globe · Sources',
    description: 'Real-world market, policy, geographic, community, or business material for investigations and local briefings.',
    targetWeights: { brain: 0.2, nervous_system: 0.15, memory: 0.45, verification: 0.35 },
    defaultScope: 'none',
    patterns: [
      { label: 'South Africa / local hubs', regex: /\b(south\s+africa|township|soweto|khayelitsha|gauteng|kwazulu|cape\s+town|durban|johannesburg|pretoria|municipality)\b/i, weight: 4 },
      { label: 'business & growth', regex: /\b(small\s+business|entrepreneur|informal\s+economy|spaza|procurement|tender|supply\s+chain|revenue|market\s+growth)\b/i, weight: 3 },
      { label: 'policy & regulation', regex: /\b(legislation|parliament|bill\s+\d+|regulation|compliance|filing|disclosure|lobbying|donor)\b/i, weight: 3 },
    ],
    guidanceNote: 'Keep as source evidence in Store 1, Sources, and SA Cities & Growth rather than as an app-rule change.',
  },
];

export interface GenreScoreBreakdown {
  id: DocumentGenreId;
  areaKey: ImprovementTargetKey;
  label: string;
  shortLabel: string;
  appHome: string;
  score: number;
  matchedSignals: string[];
}

export interface DocumentGenreAssessment {
  primaryGenre: {
    id: DocumentGenreId;
    areaKey?: ImprovementTargetKey;
    label: string;
    shortLabel: string;
    appHome?: string;
    description: string;
  };
  secondaryGenres: GenreScoreBreakdown[];
  verdict: ImprovementFitVerdict;
  fitScore: number; // 0-100
  targetScores: Record<CoreEngineeringAreaKey, number>; // 0-100 per core engineering pillar
  matchedSignals: string[];
  focusTermMatches: string[];
  recommendedAction: string;
  recommendedLoopScope: RecommendedLoopScope;
  suggestedImprovementIdeas: string[];
  caveats: string[];
  analyzedCharCount: number;
  analyzedAt: string;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countOccurrences(text: string, regex: RegExp): number {
  const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  const global = new RegExp(regex.source, flags);
  let count = 0;
  while (global.exec(text) !== null) {
    count++;
    if (count >= 12) break;
  }
  return count;
}

function extractIdeaSentences(fullText: string, matchedSignals: string[]): string[] {
  const clean = fullText.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const chunks =
    clean.length <= 80000
      ? [clean]
      : [
          clean.slice(0, 30000),
          clean.slice(Math.floor(clean.length * 0.4), Math.floor(clean.length * 0.4) + 25000),
          clean.slice(Math.max(0, clean.length - 25000)),
        ];

  const signalTokens = matchedSignals
    .flatMap((s) => s.toLowerCase().split(/[\s/()-]+/))
    .filter((t) => t.length >= 4);

  const actionCue =
    /\b(must|should|require\w*|always|never|ensure|prevent|verify|test\w*|audit|separat\w*|quarantin\w*|rollback|ledger|register|stand[-\s]?in|ablat\w*|null|assumption|provenance|approval|consent|dissent|contradict\w*)\b/i;

  const scored: Array<{ sentence: string; score: number }> = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const sentences = chunk.split(/(?<=[.!?])\s+/);
    for (const rawS of sentences) {
      const s = rawS.trim();
      if (s.length < 55 || s.length > 260) continue;
      const key = s.toLowerCase().slice(0, 80);
      if (seen.has(key)) continue;
      seen.add(key);

      if (!actionCue.test(s)) continue;
      const lc = s.toLowerCase();
      let score = 1;
      for (const tok of signalTokens) {
        if (lc.includes(tok)) score += 1.5;
      }
      if (/\b(must|never|always|require|ledger|assumption register|stand[-\s]?in|rollback|approval|provenance|data gap)\b/i.test(s)) {
        score += 2;
      }
      scored.push({ sentence: s, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.sentence);
}

export function assessDocumentForSelfImprovement(
  fullText: string,
  meta: {
    title?: string;
    fileName?: string;
    extractionStatus?: 'ok' | 'partial' | 'no-text-layer' | 'error';
    injectionFlags?: string[];
  } = {},
  focus: ImprovementFocusConfig = loadImprovementFocus()
): DocumentGenreAssessment {
  const combined = `${meta.title || ''}\n${meta.fileName || ''}\n${fullText || ''}`;
  const charCount = (fullText || '').length;
  const caveats: string[] = [];

  if (meta.extractionStatus === 'no-text-layer' || charCount < 40) {
    return {
      primaryGenre: {
        id: 'general_reference_or_other',
        label: 'Unreadable / No Text Layer',
        shortLabel: 'No Text',
        appHome: 'Store 1: Records (hash only)',
        description: 'Too little extractable text to map this file to an app improvement area honestly.',
      },
      secondaryGenres: [],
      verdict: 'reference_only',
      fitScore: 0,
      targetScores: { brain: 0, nervous_system: 0, memory: 0, verification: 0 },
      matchedSignals: [],
      focusTermMatches: [],
      recommendedAction: 'Store hash in Records only. Run OCR or supply a text-based copy before routing it.',
      recommendedLoopScope: 'none',
      suggestedImprovementIdeas: [],
      caveats: ['No readable text layer detected — area mapping is withheld rather than guessed.'],
      analyzedCharCount: charCount,
      analyzedAt: new Date().toISOString(),
    };
  }

  const areaBreakdowns: GenreScoreBreakdown[] = AREA_RULES.map((rule) => {
    let rawScore = 0;
    const matchedSignals: string[] = [];
    for (const p of rule.patterns) {
      const hits = countOccurrences(combined, p.regex);
      if (hits > 0) {
        matchedSignals.push(p.label);
        rawScore += p.weight * (1 + Math.log2(hits) * 0.55);
      }
    }
    const normalized = Math.min(100, Math.round((rawScore / 26) * 100));
    return {
      id: rule.id,
      areaKey: rule.areaKey,
      label: rule.label,
      shortLabel: rule.shortLabel,
      appHome: rule.appHome,
      score: normalized,
      matchedSignals,
    };
  }).sort((a, b) => b.score - a.score);

  const top = areaBreakdowns[0];
  const hasMeaningfulArea = top && top.score >= 18;
  const primaryRule = hasMeaningfulArea ? AREA_RULES.find((r) => r.id === top.id)! : null;

  const secondaryGenres = areaBreakdowns
    .slice(1)
    .filter((g) => g.score >= 18)
    .slice(0, 2);

  // Match optional focus terms across the FULL text
  const uniqueFocusTerms = Array.from(
    new Set(focus.focusTerms.map((k) => k.trim()).filter((k) => k.length >= 3))
  );
  const focusTermMatches: string[] = [];
  for (const term of uniqueFocusTerms) {
    const rx = new RegExp(`\\b${escapeRegex(term)}\\b`, 'i');
    if (rx.test(combined)) {
      focusTermMatches.push(term);
    }
  }

  const targetScores: Record<CoreEngineeringAreaKey, number> = {
    brain: 0,
    nervous_system: 0,
    memory: 0,
    verification: 0,
  };

  for (const g of areaBreakdowns) {
    if (g.score < 10) continue;
    const rule = AREA_RULES.find((r) => r.id === g.id);
    if (!rule) continue;
    for (const key of CORE_AREA_KEYS) {
      const contrib = g.score * rule.targetWeights[key];
      targetScores[key] = Math.max(targetScores[key], Math.min(100, Math.round(contrib)));
    }
  }

  if (focusTermMatches.some((m) => /stand-in|ablat|null|rollback|test|loop|playbook/i.test(m))) {
    targetScores.brain = Math.min(100, targetScores.brain + 8);
  }
  if (focusTermMatches.some((m) => /port|ledger|budget|route|routing|harness|separation/i.test(m))) {
    targetScores.nervous_system = Math.min(100, targetScores.nervous_system + 8);
  }
  if (focusTermMatches.some((m) => /memory|recall|assumption|checksum|hash|provenance|record|data gap/i.test(m))) {
    targetScores.memory = Math.min(100, targetScores.memory + 8);
  }
  if (focusTermMatches.some((m) => /dissent|counter|approval|quarantine|consent|audit|evidence/i.test(m))) {
    targetScores.verification = Math.min(100, targetScores.verification + 8);
  }

  const activeKeys = CORE_AREA_KEYS.filter((k) => focus.activeTargets[k]);
  const evalKeys = activeKeys.length > 0 ? activeKeys : CORE_AREA_KEYS;

  const sortedActiveScores = evalKeys.map((k) => targetScores[k]).sort((a, b) => b - a);
  const bestTargetAvg =
    sortedActiveScores.length >= 2
      ? sortedActiveScores[0] * 0.65 + sortedActiveScores[1] * 0.35
      : sortedActiveScores[0] || 0;
  const termBonus = Math.min(18, focusTermMatches.length * 4);
  const fitScore = Math.min(100, Math.round(bestTargetAvg * 0.85 + termBonus));

  let verdict: ImprovementFitVerdict;
  if (primaryRule?.id === 'domain_intelligence_local' && fitScore < 55) {
    verdict = 'reference_only';
  } else if (fitScore >= 68) {
    verdict = 'strong_fit';
  } else if (fitScore >= 40) {
    verdict = 'partial_fit';
  } else if (fitScore >= 20) {
    verdict = 'low_fit';
  } else {
    verdict = 'reference_only';
  }

  const matchedSignals = Array.from(
    new Set([
      ...(primaryRule ? top.matchedSignals : []),
      ...secondaryGenres.flatMap((g) => g.matchedSignals.slice(0, 3)),
    ])
  ).slice(0, 12);

  let recommendedLoopScope: RecommendedLoopScope = 'none';
  if (verdict === 'strong_fit' || verdict === 'partial_fit') {
    recommendedLoopScope = primaryRule?.defaultScope || 'playbook_guidance';
    if (recommendedLoopScope === 'none') {
      recommendedLoopScope = 'playbook_guidance';
    }
  }

  const topAreas = evalKeys
    .filter((k) => targetScores[k] >= 35)
    .sort((a, b) => targetScores[b] - targetScores[a])
    .map((k) => IMPROVEMENT_TARGET_META[k].label);

  const recommendedAction =
    verdict === 'strong_fit'
      ? `Best fit for: ${primaryRule?.appHome || topAreas.join(', ')}. Review extracted takeaways in Quarantine and queue the strongest 1–2 as "${recommendedLoopScope}" proposals in the 6-Step Loop & 7 Tests.`
      : verdict === 'partial_fit'
        ? `Partial fit for ${topAreas.length ? topAreas.join(' + ') : primaryRule?.shortLabel || 'app workflows'}. Keep in Records and cherry-pick specific ideas when they address a logged failure.`
        : verdict === 'low_fit'
          ? 'Low fit for changing app workflows right now. Keep safely in Store 1 as searchable reference.'
          : primaryRule?.guidanceNote || 'Reference / domain material only — stored safely in Store 1 for investigations and Recall, not recommended for modifying app scaffolding.';

  if (primaryRule?.id === 'bio_cybernetics_control') {
    caveats.push(
      'Supplies engineering patterns (ports, ledgers, stand-in checks, assumption registers) — not biological self-rewiring.'
    );
  }
  if (primaryRule?.id === 'deep_learning_ml_research') {
    caveats.push(
      'Browser/APK builds cannot retrain model weights; apply only the surrounding memory, prompt, or evaluation patterns.'
    );
  }
  if (/\b(S1\s+Table|S1\s+Video|supplementary\s+(?:table|file|material|video)|appendix\s+available\s+online)\b/i.test(combined)) {
    caveats.push(
      'Mentions separate supplementary files (tables/videos/appendices) that may not be embedded inside this PDF.'
    );
  }
  if (meta.injectionFlags && meta.injectionFlags.length > 0) {
    caveats.push(
      `Contains instruction-like phrases (${meta.injectionFlags.join(', ')}) — strictly quarantined as untrusted external data.`
    );
  }
  if (meta.extractionStatus === 'partial') {
    caveats.push('Extraction status is partial; verify key sections before proposing changes.');
  }

  const suggestedImprovementIdeas =
    verdict === 'strong_fit' || verdict === 'partial_fit'
      ? extractIdeaSentences(fullText, matchedSignals)
      : [];

  return {
    primaryGenre: primaryRule
      ? {
          id: primaryRule.id,
          areaKey: primaryRule.areaKey,
          label: primaryRule.label,
          shortLabel: primaryRule.shortLabel,
          appHome: primaryRule.appHome,
          description: primaryRule.description,
        }
      : {
          id: 'general_reference_or_other',
          label: 'General Reference (Store 1 Only)',
          shortLabel: 'Reference Only',
          appHome: 'Store 1: Records · Recall Engine',
          description: 'Does not strongly map to any core app improvement area.',
        },
    secondaryGenres,
    verdict,
    fitScore,
    targetScores,
    matchedSignals,
    focusTermMatches,
    recommendedAction,
    recommendedLoopScope,
    suggestedImprovementIdeas,
    caveats,
    analyzedCharCount: charCount,
    analyzedAt: new Date().toISOString(),
  };
}

export function formatVerdictLabel(verdict: ImprovementFitVerdict): string {
  switch (verdict) {
    case 'strong_fit':
      return 'Strong Fit';
    case 'partial_fit':
      return 'Partial Fit';
    case 'low_fit':
      return 'Low Fit';
    case 'reference_only':
      return 'Reference Only';
  }
}

export function verdictBadgeClasses(verdict: ImprovementFitVerdict): string {
  switch (verdict) {
    case 'strong_fit':
      return 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300';
    case 'partial_fit':
      return 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300';
    case 'low_fit':
      return 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300';
    case 'reference_only':
      return 'border-stone-300 dark:border-zinc-700 bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300';
  }
}
