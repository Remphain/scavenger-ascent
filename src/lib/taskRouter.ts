import type {
  ConversationalMessage,
  InvestigationCase,
  SourceDoc,
  TabKey,
  WorkflowKind,
} from '../types/investigation.ts';
import { computeGrade, norm, uid } from './scav.ts';

export interface WorkflowMeta {
  id: WorkflowKind;
  label: string;
  shortLabel: string;
  description: string;
  subsystemsLabel: string;
  directTab?: TabKey;
}

export const WORKFLOW_CATALOG: Record<WorkflowKind, WorkflowMeta> = {
  research: {
    id: 'research',
    label: 'Evidence Research',
    shortLabel: 'Research',
    description:
      'Gather public records, compare sources, check contradictions, and separate verified facts from inference.',
    subsystemsLabel: 'FORAGER · SCAV · ASCENT · PANOPTIC · CORVUS',
  },
  documents: {
    id: 'documents',
    label: 'Document Analysis',
    shortLabel: 'Documents',
    description:
      'Extract text and page references from uploaded PDFs, reports, and files, then verify claims inside them.',
    subsystemsLabel: 'Folder & PDF Extractor · IndexedDB Vault · SCAV Quote Verification',
  },
  education: {
    id: 'education',
    label: 'Learning & Study',
    shortLabel: 'Learn',
    description:
      'Study concepts, school and university material, and step-by-step explanations without invented facts.',
    subsystemsLabel: 'Education Hub · Andre Companion · ADRE Studio',
    directTab: 'education',
  },
  business: {
    id: 'business',
    label: 'Business & Retail Analysis',
    shortLabel: 'Business',
    description:
      'Track revenue, margins, stock movement, supplier comparisons, and structured business diagnostics.',
    subsystemsLabel: 'Business & Retail Intelligence · Local Market Context',
    directTab: 'business_retail',
  },
  creation: {
    id: 'creation',
    label: 'Software & Tool Creation',
    shortLabel: 'Create',
    description:
      'Package standalone HTML launchers, configure Android APKs, and build declarative capability packs.',
    subsystemsLabel: 'APK & Standalone Builder · Declarative Packs',
    directTab: 'apk',
  },
};

export interface TaskClassification {
  workflow: WorkflowKind;
  runnerUp: WorkflowKind | null;
  confidence: 'high' | 'moderate' | 'ambiguous';
  rationale: string;
  needsClarification: boolean;
  clarifyingQuestion: string | null;
  clarificationOptions: Array<{
    label: string;
    workflow: WorkflowKind;
    hint: string;
  }>;
}

const EDUCATION_PATTERNS =
  /\b(explain|teach|study|homework|assignment|school|grade\s*(?:[1-9]|1[0-2]|r)|matric|caps|university|college|syllabus|exam|past paper|curriculum|quiz|lesson|tutor|what is\s+[a-z\s]{2,24}\??$|how does\s+[a-z\s]{2,32}\s+work|photosynthesis|mitosis|calculus|algebra|trigonometry|physics|chemistry|biology|essay|flashcard)\b/i;

const BUSINESS_PATTERNS =
  /\b(business|retail|shop|store|sales|revenue|profit|margin|gross profit|turnover|inventory|stock|supplier|pricing|customer|cash\s*flow|sme|spaza|restaurant|franchise|market share|competitor pricing|unit economics)\b/i;

const CREATION_PATTERNS =
  /\b(build\s+(?:an?|the)?\s*(?:app|tool|software|apk|launcher|pack|website|interface)|create\s+(?:an?|the)?\s*(?:app|tool|software|apk|pack)|make\s+(?:an?|the)?\s*(?:app|apk|tool)|android\s+apk|html\s+to\s+apk|export\s+apk|standalone\s+html|declarative\s+pack|software architecture|generate\s+pack)\b/i;

const DOCUMENT_PATTERNS =
  /\b(pdf|document|file|upload|uploaded|attached|attachment|spreadsheet|xlsx|docx|pptx|zip|archive|extract\s+from|summari[sz]e\s+this|read\s+this|in\s+this\s+(?:file|pdf|doc|report|contract|filing))\b/i;

const RESEARCH_PATTERNS =
  /\b(investigate|evidence|verify|fact[\s-]?check|source|sources|claim|claims|contradict|counter[\s-]?evidence|did\s+.+\s+really|is\s+it\s+true|who\s+(?:funded|donated|lobbied|owns|approved|appointed|benefited)|lobby|lobbying|donor|donation|squeeze\s+through|policy|regulation|legislation|bill|tender|procurement|contract|grant|subsidy|sanction|court|filing|sec|fec|fara|senate|audit|investigation|omission|chronology|timeline)\b/i;

export function classifyUserTask(
  input: string,
  attachedFilesCount = 0,
  existingDocsCount = 0,
  explicitOverride?: WorkflowKind
): TaskClassification {
  const clean = input.trim();
  if (explicitOverride) {
    return {
      workflow: explicitOverride,
      runnerUp: null,
      confidence: 'high',
      rationale: `Using ${WORKFLOW_CATALOG[explicitOverride].label} as requested.`,
      needsClarification: false,
      clarifyingQuestion: null,
      clarificationOptions: [],
    };
  }

  const scores: Record<WorkflowKind, number> = {
    research: 0.4,
    education: 0,
    documents: attachedFilesCount > 0 ? 3.2 : 0,
    business: 0,
    creation: 0,
  };

  if (DOCUMENT_PATTERNS.test(clean)) scores.documents += 2.2;
  if (EDUCATION_PATTERNS.test(clean)) scores.education += 2.6;
  if (BUSINESS_PATTERNS.test(clean)) scores.business += 2.5;
  if (CREATION_PATTERNS.test(clean)) scores.creation += 2.8;
  if (RESEARCH_PATTERNS.test(clean)) scores.research += 2.6;

  // Additional contextual clues
  if (/\?$/.test(clean) && !EDUCATION_PATTERNS.test(clean) && !BUSINESS_PATTERNS.test(clean) && !CREATION_PATTERNS.test(clean)) {
    scores.research += 0.9;
  }
  if (existingDocsCount > 0 && /\b(compare|page|quote|these docs|saved files|sources)\b/i.test(clean)) {
    scores.documents += 1.4;
  }

  const ordered = (Object.entries(scores) as Array<[WorkflowKind, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const [topKind, topScore] = ordered[0];
  const [secondKind, secondScore] = ordered[1];
  const margin = topScore - secondScore;

  const isVeryShortAmbiguous =
    attachedFilesCount === 0 &&
    clean.split(/\s+/).filter(Boolean).length <= 3 &&
    topScore < 2.2;

  const closeTieWithAttachments =
    attachedFilesCount > 0 && scores.research >= 2.2 && topKind === 'documents';

  const closeTieOverall = margin <= 0.7 && secondScore >= 1.8;

  const needsClarification = isVeryShortAmbiguous || closeTieWithAttachments || closeTieOverall;
  const confidence: TaskClassification['confidence'] = needsClarification
    ? 'ambiguous'
    : margin >= 1.8
    ? 'high'
    : 'moderate';

  const rationaleMap: Record<WorkflowKind, string> = {
    research:
      'Routed to Evidence Research because this asks a question that requires sourced verification, chronology, or cross-checking.',
    documents:
      attachedFilesCount > 0
        ? `Routed to Document Analysis because ${attachedFilesCount} file(s) were attached for extraction and verification.`
        : 'Routed to Document Analysis because this focuses on inspecting files, PDFs, or uploaded records.',
    education:
      'Routed to Learning & Study because this asks to explain a concept, study topic, or school/university material.',
    business:
      'Routed to Business & Retail Analysis because this deals with store metrics, pricing, inventory, or business performance.',
    creation:
      'Routed to Software & Tool Creation because this requests building or packaging an app, tool, or launcher.',
  };

  let clarifyingQuestion: string | null = null;
  const clarificationOptions: TaskClassification['clarificationOptions'] = [];

  if (needsClarification) {
    if (closeTieWithAttachments) {
      clarifyingQuestion =
        'You attached document(s) and asked a factual question. Would you like to analyse only your files first, or also gather public records and outside sources?';
      clarificationOptions.push(
        {
          label: 'Analyse my files first',
          workflow: 'documents',
          hint: 'Extract text, page numbers, and claims directly from the attached documents.',
        },
        {
          label: 'Files + public sources',
          workflow: 'research',
          hint: 'Inspect your files and search public databases for independent corroboration.',
        }
      );
    } else if (isVeryShortAmbiguous) {
      clarifyingQuestion =
        'Your request is brief — which approach fits what you want to do?';
      clarificationOptions.push(
        {
          label: 'Research with evidence',
          workflow: 'research',
          hint: 'Search public sources, verify claims, and flag counter-evidence.',
        },
        {
          label: 'Explain & study',
          workflow: 'education',
          hint: 'Walk through the topic step by step in plain language.',
        },
        {
          label: 'Business analysis',
          workflow: 'business',
          hint: 'Inspect retail, margin, or market performance metrics.',
        }
      );
    } else {
      clarifyingQuestion = `This touches both ${WORKFLOW_CATALOG[topKind].label} and ${WORKFLOW_CATALOG[secondKind].label}. Which should lead?`;
      clarificationOptions.push(
        {
          label: WORKFLOW_CATALOG[topKind].shortLabel,
          workflow: topKind,
          hint: WORKFLOW_CATALOG[topKind].description,
        },
        {
          label: WORKFLOW_CATALOG[secondKind].shortLabel,
          workflow: secondKind,
          hint: WORKFLOW_CATALOG[secondKind].description,
        }
      );
    }
  }

  return {
    workflow: topKind,
    runnerUp: secondScore > 0.5 ? secondKind : null,
    confidence,
    rationale: rationaleMap[topKind],
    needsClarification,
    clarifyingQuestion,
    clarificationOptions,
  };
}

export type StageState = 'pending' | 'active' | 'done' | 'paused' | 'skipped' | 'error';

export interface ReadableProgressStage {
  id: 1 | 2 | 3 | 4 | 5;
  label: string;
  detail: string;
  state: StageState;
}

export function deriveReadableProgress(params: {
  activeCase: InvestigationCase;
  isIngesting: boolean;
  isExtractingBatch: boolean;
  isOrchestrating: boolean;
}): ReadableProgressStage[] {
  const { activeCase, isIngesting, isExtractingBatch, isOrchestrating } = params;
  const orch = activeCase.orchestration;
  const status = orch?.status;

  const hasPreliminary = Boolean(orch?.preliminary?.directSummary || activeCase.workflowKind);
  const hasDocs = activeCase.docs.length > 0;
  const extractedCount = activeCase.docs.filter((d) => d.extracted).length;
  const hasAnalysis =
    extractedCount > 0 ||
    activeCase.edges.length > 0 ||
    Boolean(activeCase.corpusAnalysis) ||
    activeCase.events.length > 0;

  const hasAccuracyCheck = Boolean(
    activeCase.critique ||
      activeCase.squeezeAnalysis ||
      orch?.exchangeLog.some(
        (m) => m.kind === 'challenge_critique' || m.kind === 'chronology_squeeze'
      ) ||
      status === 'completed'
  );

  const hasResponseReady = Boolean(
    orch?.consolidatedReport ||
      activeCase.structuredReport ||
      (activeCase.conversation || []).some((m) => m.role === 'assistant' && m.evidenceSummary)
  );

  const activeStageLabel = (orch?.activeStageLabel || '').toLowerCase();

  // Stage 1: Understanding your request
  let s1: StageState = 'pending';
  if (isOrchestrating && status === 'preliminary') s1 = 'active';
  else if (hasPreliminary || activeCase.question.trim() || hasDocs) s1 = 'done';

  // Stage 2: Gathering information
  let s2: StageState = 'pending';
  if (isIngesting || (isOrchestrating && (activeStageLabel.includes('forager') || activeStageLabel.includes('sub-question')))) {
    s2 = 'active';
  } else if (status === 'paused' && !hasDocs) {
    s2 = 'paused';
  } else if (status === 'error' && !hasDocs) {
    s2 = 'error';
  } else if (hasDocs || activeCase.searches.length > 0) {
    s2 = 'done';
  } else if (status === 'completed') {
    s2 = 'skipped';
  }

  // Stage 3: Analysing the results
  let s3: StageState = 'pending';
  if (
    isExtractingBatch ||
    (isOrchestrating &&
      (activeStageLabel.includes('scav') ||
        activeStageLabel.includes('ascent') ||
        activeStageLabel.includes('extract') ||
        activeStageLabel.includes('panoptic')))
  ) {
    s3 = 'active';
  } else if (status === 'paused' && hasDocs && !hasAnalysis) {
    s3 = 'paused';
  } else if (status === 'error' && hasDocs && !hasAnalysis) {
    s3 = 'error';
  } else if (hasAnalysis) {
    s3 = 'done';
  } else if (status === 'completed' && !hasDocs) {
    s3 = 'skipped';
  }

  // Stage 4: Checking accuracy
  let s4: StageState = 'pending';
  if (
    isOrchestrating &&
    (activeStageLabel.includes('challenge') ||
      activeStageLabel.includes('rebuttal') ||
      activeStageLabel.includes('squeeze') ||
      activeStageLabel.includes('disagreement'))
  ) {
    s4 = 'active';
  } else if (hasAccuracyCheck) {
    s4 = 'done';
  } else if (status === 'paused' && hasAnalysis) {
    s4 = 'paused';
  } else if (status === 'error' && hasAnalysis && !hasResponseReady) {
    s4 = 'error';
  }

  // Stage 5: Preparing your response
  let s5: StageState = 'pending';
  if (isOrchestrating && activeStageLabel.includes('synthesizing')) {
    s5 = 'active';
  } else if (hasResponseReady && !isOrchestrating) {
    s5 = 'done';
  } else if (status === 'error' && !hasResponseReady) {
    s5 = 'error';
  }

  return [
    {
      id: 1,
      label: '1. Understanding your request',
      detail: hasPreliminary
        ? `Workflow: ${WORKFLOW_CATALOG[activeCase.workflowKind || 'research'].label}`
        : 'Classifying task and checking attached files',
      state: s1,
    },
    {
      id: 2,
      label: '2. Gathering information',
      detail:
        s2 === 'active'
          ? 'Searching public records, academic papers, and news wires...'
          : hasDocs
          ? `${activeCase.docs.length} source document(s) collected`
          : 'Waiting for documents or public source search',
      state: s2,
    },
    {
      id: 3,
      label: '3. Analysing the results',
      detail:
        s3 === 'active'
          ? 'Verifying exact quotes, entities, and timeline dates...'
          : hasAnalysis
          ? `${extractedCount} source(s) analysed · ${activeCase.edges.length} relationship claim(s)`
          : 'Extracts claims, chronology, and narrative framing from collected sources',
      state: s3,
    },
    {
      id: 4,
      label: '4. Checking accuracy',
      detail:
        s4 === 'active'
          ? 'Checking counter-evidence, omissions, and alternative explanations...'
          : hasAccuracyCheck
          ? `${activeCase.edges.reduce((acc, e) => acc + e.contra.length, 0)} counter-record(s) · ${activeCase.killConditions.length} falsification check(s)`
          : 'Cross-checks contradictions and alternative explanations',
      state: s4,
    },
    {
      id: 5,
      label: '5. Preparing your response',
      detail:
        s5 === 'active'
          ? 'Organising verified facts, inferences, and unknowns...'
          : hasResponseReady
          ? 'Summary ready with verified citations separated from unknowns'
          : 'Summarises findings honestly once checks finish',
      state: s5,
    },
  ];
}

export function buildEpistemicSummaryFromCase(
  c: InvestigationCase
): NonNullable<ConversationalMessage['evidenceSummary']> {
  const entityMap = new Map(c.entities.map((e) => [e.id, e.name]));
  const nameOf = (id: string) => entityMap.get(id) || id;

  const verified: NonNullable<ConversationalMessage['evidenceSummary']>['verified'] = [];
  const supportedConclusions: NonNullable<ConversationalMessage['evidenceSummary']>['supportedConclusions'] = [];
  const inferences: NonNullable<ConversationalMessage['evidenceSummary']>['inferences'] = [];
  const possibleExplanations = new Set<string>();
  const speculation: string[] = [];
  const contradictions: string[] = [];
  const unknowns = new Set<string>();
  const limitations: string[] = [];

  for (const edge of c.edges) {
    const g = computeGrade(edge);
    const stmt = `${nameOf(edge.from)} ${edge.rel.replace(/_/g, ' ')} ${nameOf(edge.to)}`;
    const primarySrc = edge.src[0];
    if (edge.st === 'approved' || (edge.primaryReviewed && g >= 4)) {
      verified.push({
        statement: stmt,
        quote: primarySrc?.quote,
        sourceTitle: primarySrc?.title || 'Documented source',
        sourceUrl: primarySrc?.url,
        pageNumber: primarySrc?.pageNumber,
        grade: g,
      });
    } else if (edge.st !== 'rejected' && g >= 3 && edge.src.length > 0) {
      supportedConclusions.push({
        statement: stmt,
        sources: edge.src.map((s) => s.title).slice(0, 3),
        grade: g,
      });
    } else if (edge.st === 'proposed') {
      inferences.push({
        statement: stmt,
        basis: primarySrc?.quote
          ? `Proposed from quote in "${primarySrc.title}" (needs independent corroboration or primary review)`
          : 'Requires direct primary documentation',
      });
    }

    if (edge.competingStory?.trim()) {
      possibleExplanations.add(edge.competingStory.trim());
    }

    for (const ce of edge.contra || []) {
      contradictions.push(
        `${stmt}: counter-evidence "${ce.title}" (${ce.status}) — ${ce.quote || ce.note || 'Contradicting record attached'}`
      );
    }
  }

  // Pull from consolidatedReport or structuredReport
  const cr = c.orchestration?.consolidatedReport;
  const sr = c.structuredReport;

  if (cr) {
    for (const mf of cr.mainFindings || []) {
      if (!supportedConclusions.some((sc) => sc.statement === mf.finding)) {
        supportedConclusions.push({
          statement: mf.finding,
          sources: mf.sourceReferences.map((s) => s.title).slice(0, 3),
          grade: mf.evidenceGrade || 2,
        });
      }
    }
    for (const alt of cr.alternativeExplanations || []) {
      if (alt.trim()) possibleExplanations.add(alt.trim());
    }
    for (const cf of cr.contradictoryFindings || []) {
      contradictions.push(`${cf.topic}: ${(cf.positions || []).join(' vs ')}`);
    }
    for (const uq of cr.unansweredQuestions || []) {
      if (uq.trim()) unknowns.add(uq.trim());
    }
  } else if (sr) {
    for (const cf of sr.confirmedFindings || []) {
      if (!supportedConclusions.some((sc) => sc.statement === cf.finding)) {
        supportedConclusions.push({
          statement: cf.finding,
          sources: cf.sources || [],
          grade: cf.evidenceLevel || 2,
        });
      }
    }
    for (const lead of sr.plausibleLeads || []) {
      if (lead.lead.trim()) {
        inferences.push({
          statement: lead.lead,
          basis: lead.gap || 'Plausible lead noted in structured report; needs additional primary sourcing.',
        });
      }
    }
    for (const miss of sr.missingDocumentaryEvidence || []) {
      if (miss.trim()) unknowns.add(miss.trim());
    }
  }

  // Pull from Squeeze Through analysis when present
  const sq = c.squeezeAnalysis;
  if (sq && sq.activation !== 'dismissed') {
    for (const factText of sq.establishedFacts || []) {
      if (factText && !verified.some((v) => v.statement === factText)) {
        supportedConclusions.push({
          statement: factText,
          sources: ['Squeeze Through documented trail'],
          grade: 3,
        });
      }
    }
    for (const link of sq.classifiedLinks || []) {
      if (link.epistemicStatus === 'established_fact') {
        if (!verified.some((v) => v.statement === link.note)) {
          supportedConclusions.push({
            statement: `${link.actor} → ${link.target}: ${link.classification} (${link.note})`,
            sources: [link.sourceTitle],
            grade: link.evidenceGrade || 3,
          });
        }
      } else if (link.epistemicStatus === 'inference') {
        inferences.push({
          statement: `${link.actor} → ${link.target}: ${link.classification}`,
          basis: link.note || 'Alignment or indirect indicator — not proven influence.',
        });
      } else if (link.epistemicStatus === 'disproved') {
        contradictions.push(`${link.actor} → ${link.target}: ${link.note}`);
      }
    }
    for (const infText of sq.inferencesAndUnproven || []) {
      if (infText.trim()) {
        inferences.push({
          statement: infText,
          basis: 'Timing or positional alignment — not direct proof of influence.',
        });
      }
    }
    for (const alt of sq.alternatives || []) {
      possibleExplanations.add(alt);
    }
    for (const ce of sq.counterEvidence || []) {
      contradictions.push(
        `${ce.statement} (${ce.disprovesClaim ? 'disproves claim' : 'requires review'})`
      );
    }
    for (const gap of sq.evidenceGaps || []) {
      unknowns.add(gap);
    }
  }

  // Unverified / contested hypotheses count as speculation until corroborated
  for (const h of c.hypotheses || []) {
    if (h.status === 'active' || h.status === 'unresolved') {
      speculation.push(`${h.title}: ${h.statement}`);
    }
  }

  // Narrative omissions -> contradictions/gaps
  for (const om of c.corpusAnalysis?.omissionMatrix || []) {
    if (om.coverage.some((cv) => cv.status === 'omitted' || cv.status === 'contested')) {
      contradictions.push(`Omission/dispute on baseline "${om.baselineFact}": ${om.framingImpact}`);
    }
  }

  for (const k of c.killConditions || []) {
    unknowns.add(`Disproof condition: ${k}`);
  }

  // Limitations
  if (c.docs.length === 0) {
    limitations.push('No documents or public sources have been loaded into this workspace yet.');
  } else {
    const primaryCount = c.docs.filter((d) => d.category === 'primary_record').length;
    if (primaryCount === 0) {
      limitations.push(
        'None of the current documents are marked as primary regulatory/court/statutory records yet.'
      );
    }
    const unextracted = c.docs.filter((d) => !d.extracted).length;
    if (unextracted > 0) {
      limitations.push(`${unextracted} attached/collected document(s) have not been analysed yet.`);
    }
  }
  if (c.orchestration?.missingKeyNotice) {
    limitations.push(c.orchestration.missingKeyNotice);
  }
  if (unknowns.size === 0 && c.docs.length > 0 && verified.length === 0) {
    unknowns.add('Claims remain proposed pending human verification of the underlying primary records.');
  }

  const directSummary =
    cr?.executiveSummary ||
    sr?.executiveSummary ||
    c.orchestration?.preliminary?.directSummary ||
    (c.docs.length > 0
      ? `Analysed ${c.docs.length} source document(s) and recorded ${c.edges.length} relationship claim(s) (${verified.length} verified, ${contradictions.length} contradiction/omission note(s)).`
      : 'Ready to investigate. Add documents or run public source gathering to populate verified evidence.');

  return {
    directSummary,
    verified: verified.slice(0, 12),
    supportedConclusions: supportedConclusions.slice(0, 12),
    inferences: inferences.slice(0, 10),
    possibleExplanations: Array.from(possibleExplanations).slice(0, 8),
    speculation: speculation.slice(0, 8),
    contradictions: contradictions.slice(0, 10),
    unknowns: Array.from(unknowns).slice(0, 10),
    limitations,
  };
}

export function answerFollowUpFromCase(
  c: InvestigationCase,
  followUpQuestion: string
): ConversationalMessage {
  const cleanQ = followUpQuestion.trim();
  const terms = norm(cleanQ)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['what', 'when', 'where', 'which', 'about', 'there', 'their', 'have', 'this', 'that', 'with', 'from', 'does', 'were'].includes(w));

  const entityMap = new Map(c.entities.map((e) => [e.id, e.name]));
  const matchedVerified: NonNullable<ConversationalMessage['evidenceSummary']>['verified'] = [];
  const matchedConclusions: NonNullable<ConversationalMessage['evidenceSummary']>['supportedConclusions'] = [];
  const matchedInferences: NonNullable<ConversationalMessage['evidenceSummary']>['inferences'] = [];
  const matchedContras: string[] = [];

  for (const edge of c.edges) {
    const label = `${entityMap.get(edge.from) || edge.from} ${edge.rel.replace(/_/g, ' ')} ${entityMap.get(edge.to) || edge.to}`;
    const haystack = norm(
      `${label} ${edge.src.map((s) => `${s.title} ${s.quote}`).join(' ')} ${edge.contra.map((x) => `${x.title} ${x.quote}`).join(' ')}`
    );
    const hits = terms.filter((t) => haystack.includes(t)).length;
    if (terms.length === 0 || hits > 0) {
      const g = computeGrade(edge);
      if (edge.st === 'approved' || (edge.primaryReviewed && g >= 4)) {
        matchedVerified.push({
          statement: label,
          quote: edge.src[0]?.quote,
          sourceTitle: edge.src[0]?.title || 'Source',
          sourceUrl: edge.src[0]?.url,
          pageNumber: edge.src[0]?.pageNumber,
          grade: g,
        });
      } else {
        matchedInferences.push({
          statement: label,
          basis: edge.src[0]?.quote
            ? `Found in "${edge.src[0].title}" (requires verification)`
            : 'Proposed connection in graph',
        });
      }
      for (const ce of edge.contra) {
        matchedContras.push(`${ce.title}: ${ce.quote || ce.note || ce.status}`);
      }
    }
  }

  // Search raw doc passages for matching excerpts
  const docPassages: Array<{ doc: SourceDoc; excerpt: string; score: number }> = [];
  for (const doc of c.docs) {
    const text = doc.text || '';
    if (!text) continue;
    const sentences = text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim().length > 25);
    let bestSentence = '';
    let bestScore = 0;
    for (const s of sentences.slice(0, 180)) {
      const ns = norm(s);
      const sc = terms.reduce((acc, t) => acc + (ns.includes(t) ? 1 : 0), 0);
      if (sc > bestScore) {
        bestScore = sc;
        bestSentence = s.trim();
      }
    }
    if (bestScore > 0 && bestSentence) {
      docPassages.push({ doc, excerpt: bestSentence.slice(0, 320), score: bestScore });
    }
  }
  docPassages.sort((a, b) => b.score - a.score);

  for (const p of docPassages.slice(0, 4)) {
    matchedConclusions.push({
      statement: p.excerpt,
      sources: [p.doc.title],
      grade: p.doc.category === 'primary_record' ? 4 : 2,
    });
  }

  const hasMatches =
    matchedVerified.length > 0 ||
    matchedConclusions.length > 0 ||
    matchedInferences.length > 0;

  const summary = hasMatches
    ? `Checked ${c.docs.length} saved source(s) and ${c.edges.length} recorded claim(s) for "${cleanQ}". Below is what the current evidence actually shows (unverified passages remain separated from approved facts).`
    : c.docs.length === 0
    ? `No documents are loaded in this workspace yet to answer "${cleanQ}". Attach a document or click "Search public sources" below to gather verifiable sources.`
    : `The ${c.docs.length} document(s) currently in this workspace do not contain a verified match for "${cleanQ}". You can run a deeper public source search or attach additional files.`;

  const unknowns = hasMatches
    ? [
        'Follow-up matching checks saved workspace sources only; new claims outside current files require an additional source search.',
      ]
    : [
        `No verified evidence found in current files for: "${cleanQ}"`,
      ];

  return {
    id: `msg_${uid()}`,
    role: 'assistant',
    createdAt: new Date().toISOString(),
    workflow: c.workflowKind || 'research',
    text: summary,
    evidenceSummary: {
      directSummary: summary,
      verified: matchedVerified.slice(0, 6),
      supportedConclusions: matchedConclusions.slice(0, 6),
      inferences: matchedInferences.slice(0, 6),
      possibleExplanations: c.squeezeAnalysis?.alternatives?.slice(0, 4) || [],
      speculation: [],
      contradictions: matchedContras.slice(0, 5),
      unknowns,
      limitations: [
        'AI and keyword matching can locate candidate passages, but only inspecting the cited document confirms truth.',
      ],
    },
    nextSteps: [
      { label: 'Search public sources for this follow-up', action: 'deepen_search' },
      { label: 'Inspect source documents', action: 'open_sources' },
      { label: 'Open Evidence Line', action: 'open_evidence' },
    ],
  };
}
