import { Type, type GoogleGenAI } from '@google/genai';
import type {
  ConsolidatedFindingItem,
  ConsolidatedReport,
  IntelligenceExchangeMessage,
  InvestigationCase,
  OrchestrationSession,
  OrchestrationSubQuestion,
  OrchestrationSystemId,
  SourceCategory,
  SourceDoc,
  SqueezeTrace,
  StructuredReport,
  SystemCapabilityReport,
  TimelineEvent,
} from '../src/types/investigation.ts';
import { computeGrade, norm } from '../src/lib/scav.ts';
import { analyzeCorpusNlp, splitSentences, tokenize } from './nlp.ts';
import {
  NoEligibleAiProviderError,
  routeAiCall,
  type RoutedAiResult,
} from './aiRouter.ts';

function uid(prefix = 'msg'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function sourceReliabilityLabel(category: SourceCategory, ret: SourceDoc['ret']): string {
  const depthTag = ret === 'full' ? 'full-text' : ret === 'abstract' ? 'abstract-level' : 'headline/snippet';
  switch (category) {
    case 'primary_record':
      return `High institutional authority (${depthTag} statutory/regulatory filing)`;
    case 'academic':
      return `High scholarly authority (${depthTag} peer-reviewed/reference index)`;
    case 'impartial_wire':
    case 'public_broadcaster':
      return `Editorial reporting (${depthTag} wire/public broadcaster; cross-check against primary data)`;
    case 'institutional':
      return `Institutional briefing (${depthTag}; verify against independent records)`;
    case 'media_reporting':
      return `Media/commentary (${depthTag}; assess framing & omissions)`;
    default:
      return `Submitted source (${depthTag}; verify provenance)`;
  }
}

export function buildSystemCapabilityRoster(): SystemCapabilityReport[] {
  return [
    {
      system: 'forager',
      label: 'FORAGER',
      role: 'Multi-adapter discovery across public wires, academic indices (OpenAlex, Crossref, Wikipedia), and statutory records (Federal Register, FEC, LDA, FARA).',
      availability: 'active',
      tasksCompleted: 0,
    },
    {
      system: 'scav',
      label: 'SCAV 10',
      role: 'Quote-verified entity/relationship extraction, 1–7 mechanical evidence grading, counter-evidence ledger, and adversarial Red-Team critique.',
      availability: 'active',
      tasksCompleted: 0,
    },
    {
      system: 'ascent',
      label: 'ASCENT',
      role: 'Computational TF-IDF + Gemini narrative clustering, cross-corpus Omission Matrix, association vs coordination checks, and geospatial interest mapping.',
      availability: 'active',
      tasksCompleted: 0,
    },
    {
      system: 'panoptic',
      label: 'PANOPTIC',
      role: 'Chronological timeline synthesis, documented Squeeze-Through policy-to-outcome tracing, and falsification kill-condition generation.',
      availability: 'active',
      tasksCompleted: 0,
    },
    {
      system: 'wit',
      label: 'WIT Engine',
      role: 'Factual detail correction, contradiction spotting, and rigorous intent distinction against corpus documents.',
      availability: 'active',
      tasksCompleted: 0,
    },
    {
      system: 'picture_finder',
      label: 'Picture Finder',
      role: 'Wikimedia Commons visual asset & provenance intelligence discovery.',
      availability: 'active',
      tasksCompleted: 0,
    },
    {
      system: 'audio',
      label: 'Audio Intelligence',
      role: 'Speech transcription and claim consistency cross-checks.',
      availability: 'active',
      tasksCompleted: 0,
    },
  ];
}

function buildHeuristicSubQuestions(question: string): OrchestrationSubQuestion[] {
  const clean = question.trim();
  const keyTerms = tokenize(clean, true).slice(0, 6).join(' ') || clean;
  return [
    {
      id: uid('sq'),
      question: `What primary empirical measurements, peer-reviewed studies, and official institutional records directly address: "${clean}"?`,
      rationale: 'Establish baseline factual and scientific/primary documentation before analyzing public narratives.',
      targetSystems: ['forager', 'scav'],
      queries: [clean, `${keyTerms} peer reviewed evidence data`],
      status: 'pending',
    },
    {
      id: uid('sq'),
      question: `How do independent reporting outlets, scientific institutions, and critical or dissenting perspectives frame "${keyTerms}", and what facts do different clusters omit or contest?`,
      rationale: 'Identify framing divergence, counter-evidence, uncertainties, and baseline omissions across the corpus.',
      targetSystems: ['forager', 'ascent', 'scav'],
      queries: [`${keyTerms} debate uncertainty counterargument`, `${keyTerms} global impacts report`],
      status: 'pending',
    },
    {
      id: uid('sq'),
      question: `What verifiable chronological milestones, regulatory or policy mechanisms, and explicit falsification criteria apply to "${keyTerms}"?`,
      rationale: 'Ground findings in dated sequence and define observable criteria that would disprove prevailing conclusions.',
      targetSystems: ['panoptic', 'scav'],
      queries: [`${keyTerms} timeline policy regulation`],
      status: 'pending',
    },
  ];
}

function buildHeuristicPreliminary(question: string): {
  directSummary: string;
  needsDeeperInvestigation: boolean;
  reasoning: string;
  complexity: 'simple' | 'moderate' | 'complex';
  recommendedFocus: string;
  subQuestions: OrchestrationSubQuestion[];
} {
  const clean = question.trim();
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  const isFactualBroad =
    /\b(why|how|real|true|cause|effect|impact|who|influence|evidence|policy|climate|global|economy|health)\b/i.test(
      clean
    ) || wordCount >= 5;

  return {
    directSummary: `Preliminary framing for "${clean}": This question involves empirical claims, multi-source evidence, and potential public/policy disagreement that benefit from primary documentation rather than a single unverified assertion. Deeper multi-system research is being initiated to inspect peer-reviewed records, public wires, narrative omissions, and counter-evidence before issuing a final assessment.`,
    needsDeeperInvestigation: isFactualBroad || true,
    reasoning:
      'Multi-source verification and cross-system review (FORAGER discovery, SCAV quote verification, ASCENT framing/omission matrix, PANOPTIC chronology & falsification) are warranted to provide cited evidence and check competing explanations.',
    complexity: wordCount >= 8 ? 'complex' : 'moderate',
    recommendedFocus:
      'Prioritize peer-reviewed & primary regulatory records first, then compare framing across media clusters and surface unresolved contradictions.',
    subQuestions: buildHeuristicSubQuestions(clean),
  };
}

export async function assessQuestionAndPlan(
  _aiClient: GoogleGenAI | null,
  question: string,
  scope = ''
): Promise<{
  session: OrchestrationSession;
  caseTitleSuggestion: string;
}> {
  const cleanQuestion = question.trim();
  if (!cleanQuestion) {
    throw new Error('A natural-language question is required.');
  }

  let preliminary = buildHeuristicPreliminary(cleanQuestion);
  let caseTitleSuggestion =
    cleanQuestion.length > 58 ? cleanQuestion.slice(0, 55).trim() + '...' : cleanQuestion;
  let routedTelemetry: RoutedAiResult<any> | null = null;
  let routerFailureNote: string | null = null;

  try {
    const prompt = `A user asked the following natural-language question in SCAVENGER:
"${cleanQuestion}"
${scope ? `USER SCOPE GUARDRAILS: ${scope}` : ''}

Produce:
1. "directSummary": A concise, impartial, accurate 2-4 sentence preliminary answer based on established general knowledge while clearly flagging what needs source verification. Never fabricate citations.
2. "needsDeeperInvestigation": boolean — true whenever empirical evidence, competing perspectives, policy implications, or multi-source verification would improve reliability.
3. "reasoning": 1-2 sentences explaining why deeper multi-system investigation is or isn't useful.
4. "complexity": "simple" | "moderate" | "complex"
5. "recommendedFocus": 1 sentence guiding evidence prioritization.
6. "caseTitleSuggestion": A crisp neutral dossier title (max 60 chars).
7. "subQuestions": 3 distinct, sharper research sub-questions that split the inquiry cleanly across:
   - empirical/primary facts (forager + scav)
   - framing, omissions, & competing/counter-arguments (forager + ascent + scav)
   - chronology, policy/institutional mechanisms, & falsification criteria (panoptic + scav)
   Each sub-question must include 1-2 clean search queries suitable for public news, Wikipedia, OpenAlex/Crossref, and regulatory APIs.`;

    routedTelemetry = await routeAiCall<any>({
      taskType: 'preliminary',
      complexity: 'moderate',
      prompt,
      systemInstruction:
        'You are the SCAVENGER Unified Intelligence Orchestrator. Provide an accurate, concise preliminary answer and decompose the question into neutral, testable research sub-questions without bias or fabricated citations.',
      requiresJson: true,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          directSummary: { type: Type.STRING },
          needsDeeperInvestigation: { type: Type.BOOLEAN },
          reasoning: { type: Type.STRING },
          complexity: { type: Type.STRING },
          recommendedFocus: { type: Type.STRING },
          caseTitleSuggestion: { type: Type.STRING },
          subQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                rationale: { type: Type.STRING },
                targetSystems: { type: Type.ARRAY, items: { type: Type.STRING } },
                queries: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['question', 'rationale', 'targetSystems', 'queries'],
            },
          },
        },
        required: [
          'directSummary',
          'needsDeeperInvestigation',
          'reasoning',
          'complexity',
          'recommendedFocus',
          'caseTitleSuggestion',
          'subQuestions',
        ],
      },
    });

    const parsed = routedTelemetry.data || {};
    const validSystems = new Set<OrchestrationSystemId>(['forager', 'scav', 'ascent', 'panoptic']);
    const subQuestions: OrchestrationSubQuestion[] = (
      Array.isArray(parsed.subQuestions) && parsed.subQuestions.length > 0
        ? parsed.subQuestions
        : preliminary.subQuestions
    )
      .slice(0, 4)
      .map((sq: any) => ({
        id: uid('sq'),
        question: String(sq.question || cleanQuestion).trim(),
        rationale: String(sq.rationale || 'Decomposed investigative objective').trim(),
        targetSystems: (Array.isArray(sq.targetSystems)
          ? sq.targetSystems
              .map((s: string) => s.toLowerCase().trim() as OrchestrationSystemId)
              .filter((s: OrchestrationSystemId) => validSystems.has(s))
          : ['forager', 'scav']) as OrchestrationSystemId[],
        queries: (Array.isArray(sq.queries) ? sq.queries : [cleanQuestion])
          .map((q: any) => String(q).trim())
          .filter(Boolean)
          .slice(0, 2),
        status: 'pending' as const,
      }));

    preliminary = {
      directSummary: String(parsed.directSummary || preliminary.directSummary).trim(),
      needsDeeperInvestigation: Boolean(parsed.needsDeeperInvestigation ?? true),
      reasoning: String(parsed.reasoning || preliminary.reasoning).trim(),
      complexity: ['simple', 'moderate', 'complex'].includes(parsed.complexity)
        ? parsed.complexity
        : 'moderate',
      recommendedFocus: String(parsed.recommendedFocus || preliminary.recommendedFocus).trim(),
      subQuestions,
    };
    if (parsed.caseTitleSuggestion) {
      caseTitleSuggestion = String(parsed.caseTitleSuggestion).trim().slice(0, 64);
    }
  } catch (err: any) {
    routerFailureNote =
      err instanceof NoEligibleAiProviderError
        ? err.message
        : `AI provider router fallback: ${err?.message || String(err)}`;
  }

  let missingKeyNotice: string | null = null;
  if (!routedTelemetry) {
    const isMissingKey =
      !routerFailureNote ||
      /no eligible|no.*key|api key|unset|missing|not configured/i.test(routerFailureNote);
    missingKeyNotice = isMissingKey
      ? 'No AI or search key is configured. SCAVENGER will not invent a smooth story — only keyless public APIs (Wikipedia, OpenAlex, Crossref, GDELT, Federal Register, FEC, LDA, FARA) are queried if online.'
      : `AI provider unavailable (${routerFailureNote}). Running keyless source-only retrieval without generating an AI story.`;
    preliminary = {
      ...preliminary,
      directSummary: missingKeyNotice,
      reasoning:
        'Stopped AI narrative synthesis because no active AI/search key was found. Running keyless public source lookup only.',
    };
  }

  const now = new Date().toISOString();
  const capabilities = buildSystemCapabilityRoster();

  const initialMessages: IntelligenceExchangeMessage[] = [
    {
      id: uid('ex'),
      iteration: 0,
      at: now,
      fromSystem: 'orchestrator',
      toSystem: 'all',
      kind: 'preliminary_assessment',
      summary: `Preliminary answer generated${
        routedTelemetry
          ? ` via ${routedTelemetry.providerLabel} (${routedTelemetry.model}${
              routedTelemetry.failoverUsed ? ', automatic failover' : ''
            })`
          : ' via deterministic planner (no eligible free AI provider)'
      }. Deeper investigation: ${preliminary.needsDeeperInvestigation ? 'YES' : 'OPTIONAL'} (${preliminary.complexity}).`,
      payload: {
        findings: [preliminary.directSummary],
        confidenceAssessment: routedTelemetry
          ? `${preliminary.reasoning} [Router: ${routedTelemetry.providerId} · ${routedTelemetry.latencyMs}ms · tier=${routedTelemetry.tier}]`
          : `${preliminary.reasoning} [Router unavailable: ${routerFailureNote || 'No free AI provider active'}]`,
        contradictions: routerFailureNote ? [routerFailureNote] : undefined,
        unresolvedQuestions: preliminary.subQuestions.map((sq) => sq.question),
      },
    },
    {
      id: uid('ex'),
      iteration: 0,
      at: now,
      fromSystem: 'orchestrator',
      toSystem: 'all',
      kind: 'system_status',
      summary:
        'Capability audit: FORAGER, SCAV 10, ASCENT, PANOPTIC, WIT Engine, Picture Finder, and Audio Intelligence are active and ready.',
      payload: {
        findings: capabilities.map((c) => `${c.label}: ${c.availability}`),
      },
    },
    ...preliminary.subQuestions.map((sq) => ({
      id: uid('ex'),
      iteration: 1,
      at: now,
      fromSystem: 'orchestrator' as const,
      toSystem: sq.targetSystems[0] || ('forager' as const),
      kind: 'task_assignment' as const,
      summary: `Assigned "${sq.question}" -> ${sq.targetSystems.join(', ').toUpperCase()}`,
      payload: {
        unresolvedQuestions: [sq.question],
        claims: sq.queries,
      },
    })),
  ];

  const session: OrchestrationSession = {
    id: uid('orch'),
    originalQuestion: cleanQuestion,
    status: 'preliminary',
    iteration: 1,
    maxIterations: 2,
    maxDocs: 20,
    startedAt: now,
    updatedAt: now,
    activeStageLabel: missingKeyNotice
      ? 'No search/AI key configured · Running keyless public source lookup only'
      : 'Preliminary assessment complete · Ready for multi-system dispatch',
    error: null,
    missingKeyNotice,
    preliminary: {
      directSummary: preliminary.directSummary,
      needsDeeperInvestigation: preliminary.needsDeeperInvestigation,
      reasoning: preliminary.reasoning,
      complexity: preliminary.complexity,
      recommendedFocus: preliminary.recommendedFocus,
    },
    subQuestions: preliminary.subQuestions,
    systemCapabilities: capabilities,
    exchangeLog: initialMessages,
    consolidatedReport: null,
    history: [
      {
        at: now,
        stage: 'preliminary',
        message: `Generated preliminary answer (${
          routedTelemetry ? routedTelemetry.model : 'heuristic planner'
        }) and ${preliminary.subQuestions.length} research sub-question(s).`,
      },
    ],
    routingTelemetry: {
      providersUsed: routedTelemetry ? [`${routedTelemetry.providerId}:${routedTelemetry.model}`] : [],
      failoversCount: routedTelemetry?.failoverUsed ? 1 : 0,
      totalTokens: routedTelemetry
        ? routedTelemetry.promptTokens + routedTelemetry.completionTokens
        : 0,
      estimatedCostUsd: routedTelemetry?.estimatedCostUsd || 0,
    },
  };

  return { session, caseTitleSuggestion };
}

export async function runPanopticPass(
  _aiClient: GoogleGenAI | null,
  investigation: InvestigationCase,
  subQuestions: OrchestrationSubQuestion[] = []
): Promise<{
  events: Array<Omit<TimelineEvent, 'id' | 'createdAt'>>;
  squeeze: Array<Omit<SqueezeTrace, 'id' | 'createdAt'>>;
  killConditions: string[];
  exchangeMessage: IntelligenceExchangeMessage;
  routingMeta?: { providerId: string; model: string; failoverUsed: boolean; tokens: number; estimatedCostUsd: number };
}> {
  const docs = investigation.docs || [];
  const edges = investigation.edges || [];
  const entityMap = new Map((investigation.entities || []).map((e) => [e.id, e.name]));

  let events: Array<Omit<TimelineEvent, 'id' | 'createdAt'>> = [];
  let squeeze: Array<Omit<SqueezeTrace, 'id' | 'createdAt'>> = [];
  let killConditions: string[] = [];
  let panopticChallenges: string[] = [];
  let panopticFindings: string[] = [];
  let routingMeta: { providerId: string; model: string; failoverUsed: boolean; tokens: number; estimatedCostUsd: number } | undefined;

  if (docs.length > 0) {
    try {
      const prompt = `You are PANOPTIC, SCAVENGER's Chronology, Squeeze-Through Policy Tracing, and Falsification Engine.
Inspect the ACTUAL retrieved documents and extracted relationships below for the research question:
"${investigation.question || investigation.title}"

STRICT RULES:
1. events: Extract up to 6 verifiable dated milestones ONLY when a specific year/date (YYYY or YYYY-MM-DD) is explicitly documented in the supplied sources. Cite the exact source title & url from the input. Never invent dates or sources.
2. squeeze: Extract a Squeeze-Through trace ONLY if a source explicitly documents an actor/organization, lobbying/policy request, target policy/bill/regulation, and documented outcome. If no specific policy-influence chain is documented in the supplied documents, return an empty array []! Never fabricate influence chains.
3. killConditions: Provide 3–4 concrete, topic-specific falsification conditions — what observable documentary evidence would disprove or overturn the emerging conclusions?
4. findings: Summarize 2–3 chronological or institutional findings grounded in the supplied sources.
5. challenges: Identify 1–3 chronological blind spots, missing baseline dates, or unsupported causal leaps across the current corpus.

SUB-QUESTIONS:
${JSON.stringify(subQuestions.map((s) => s.question))}

DOCUMENTS (${docs.slice(0, 14).length}):
${JSON.stringify(
  docs.slice(0, 14).map((d) => ({
    title: d.title,
    date: d.date || '',
    provider: d.provider,
    url: d.url,
    excerpt: d.text.slice(0, 1100),
  })),
  null,
  2
)}

EXTRACTED RELATIONSHIPS (${edges.slice(0, 12).length}):
${JSON.stringify(
  edges.slice(0, 12).map((e) => ({
    from: entityMap.get(e.from) || e.from,
    rel: e.rel,
    to: entityMap.get(e.to) || e.to,
    quote: e.src[0]?.quote || '',
  })),
  null,
  2
)}`;

      const routed = await routeAiCall<any>({
        taskType: 'panoptic',
        complexity: 'moderate',
        prompt,
        systemInstruction:
          'You are PANOPTIC. Never invent dates, legislative chains, or citations. If a squeeze-through policy trace is absent from the retrieved sources, return an empty array for squeeze.',
        requiresJson: true,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            events: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING },
                  title: { type: Type.STRING },
                  actors: { type: Type.STRING },
                  url: { type: Type.STRING },
                  source: { type: Type.STRING },
                  notes: { type: Type.STRING },
                },
                required: ['date', 'title', 'actors', 'url', 'source', 'notes'],
              },
            },
            squeeze: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actor: { type: Type.STRING },
                  interest: { type: Type.STRING },
                  lobbyDate: { type: Type.STRING },
                  lobby: { type: Type.STRING },
                  publicJustification: { type: Type.STRING },
                  bill: { type: Type.STRING },
                  version: { type: Type.STRING },
                  location: { type: Type.STRING },
                  wording: { type: Type.STRING },
                  entryDate: { type: Type.STRING },
                  stages: { type: Type.STRING },
                  outcome: { type: Type.STRING },
                  beneficiary: { type: Type.STRING },
                  linkEvidence: { type: Type.STRING },
                  counter: { type: Type.STRING },
                },
                required: ['actor', 'interest', 'bill', 'outcome', 'linkEvidence'],
              },
            },
            killConditions: { type: Type.ARRAY, items: { type: Type.STRING } },
            findings: { type: Type.ARRAY, items: { type: Type.STRING } },
            challenges: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['events', 'squeeze', 'killConditions', 'findings', 'challenges'],
        },
      });

      routingMeta = {
        providerId: routed.providerId,
        model: routed.model,
        failoverUsed: routed.failoverUsed,
        tokens: routed.promptTokens + routed.completionTokens,
        estimatedCostUsd: routed.estimatedCostUsd,
      };

      const parsed = routed.data || {};
      const allowedOutcomes = new Set([
        'unknown',
        'introduced',
        'amended',
        'passed',
        'enacted',
        'implemented',
        'removed',
      ]);

      events = (Array.isArray(parsed.events) ? parsed.events : [])
        .filter((ev: any) => ev.date && ev.title)
        .slice(0, 6)
        .map((ev: any) => ({
          date: String(ev.date).trim(),
          title: String(ev.title).trim(),
          actors: String(ev.actors || 'Unspecified').trim(),
          url: String(ev.url || '').trim(),
          source: String(ev.source || 'Retrieved Source').trim(),
          notes: String(ev.notes || '').trim(),
        }));

      squeeze = (Array.isArray(parsed.squeeze) ? parsed.squeeze : [])
        .filter((sq: any) => sq.actor && sq.bill && sq.linkEvidence)
        .slice(0, 3)
        .map((sq: any) => ({
          actor: String(sq.actor).trim(),
          interest: String(sq.interest || '').trim(),
          lobbyDate: String(sq.lobbyDate || '').trim(),
          lobby: String(sq.lobby || '').trim(),
          publicJustification: String(sq.publicJustification || '').trim(),
          bill: String(sq.bill).trim(),
          version: String(sq.version || 'Retrieved filing').trim(),
          location: String(sq.location || '').trim(),
          wording: String(sq.wording || '').trim(),
          entryDate: String(sq.entryDate || '').trim(),
          stages: String(sq.stages || '').trim(),
          outcome: (allowedOutcomes.has(sq.outcome) ? sq.outcome : 'unknown') as SqueezeTrace['outcome'],
          beneficiary: String(sq.beneficiary || '').trim(),
          linkEvidence: String(sq.linkEvidence).trim(),
          counter: String(sq.counter || '').trim(),
        }));

      killConditions = (Array.isArray(parsed.killConditions) ? parsed.killConditions : [])
        .map((k: any) => String(k).trim())
        .filter((k: string) => k.length >= 10)
        .slice(0, 4);
      panopticFindings = (Array.isArray(parsed.findings) ? parsed.findings : [])
        .map(String)
        .slice(0, 4);
      panopticChallenges = (Array.isArray(parsed.challenges) ? parsed.challenges : [])
        .map(String)
        .slice(0, 4);
    } catch (err: any) {
      panopticChallenges.push(
        `PANOPTIC AI routing fell back to deterministic date extraction (${err?.message || 'no eligible free AI provider'}).`
      );
    }
  }

  // Deterministic fallback when AI is unavailable or returned no events
  if (events.length === 0) {
    const seenDates = new Set<string>();
    for (const d of docs) {
      if (events.length >= 6) break;
      const sentences = splitSentences(d.text || '');
      const datedSent = sentences.find((s) => /\b(19|20)\d{2}\b/.test(s));
      const match = (d.date || datedSent || '').match(/\b((?:19|20)\d{2}(?:-\d{2}-\d{2})?)\b/);
      if (match) {
        const dt = match[1];
        const key = `${dt}|${norm(d.title).slice(0, 35)}`;
        if (seenDates.has(key)) continue;
        seenDates.add(key);
        events.push({
          date: dt,
          title: d.title.slice(0, 90),
          actors: d.provider,
          url: d.url,
          source: `${d.title} (${d.provider})`,
          notes: datedSent ? datedSent.slice(0, 220) : `Dated publication/filing (${dt}).`,
        });
      }
    }
  }

  if (killConditions.length === 0) {
    const q = investigation.question || investigation.title;
    killConditions = [
      `Peer-reviewed primary measurement datasets or replication studies directly contradict the prevailing findings on "${q}".`,
      'A primary regulatory, statutory, or scientific correction withdraws or invalidates the baseline records cited in the corpus.',
      'Independent non-correlated explanations fully account for the observed evidence without the proposed mechanism.',
    ];
  }

  if (panopticFindings.length === 0) {
    panopticFindings = [
      events.length
        ? `PANOPTIC anchored ${events.length} dated milestone(s) spanning ${events
            .map((e) => e.date)
            .sort()
            .slice(0, 1)[0]} to ${events
            .map((e) => e.date)
            .sort()
            .slice(-1)[0]}.`
        : 'Retrieved documents contained insufficient explicit publication/event dates for a detailed timeline.',
      squeeze.length
        ? `Documented ${squeeze.length} explicit policy/institutional trace(s) meeting Squeeze-Through attribution criteria.`
        : 'No legislative Squeeze-Through lobbying/amendment chain was documented in the retrieved corpus (left empty rather than inferred).',
    ];
  }

  if (panopticChallenges.length === 0 && squeeze.length === 0) {
    panopticChallenges.push(
      'Primary regulatory or statutory filings in the corpus do not establish an explicit policy-drafting Squeeze-Through sequence; avoid inferring policy causation without legislative text diffs.'
    );
  }

  const exchangeMessage: IntelligenceExchangeMessage = {
    id: uid('ex'),
    iteration: 1,
    at: new Date().toISOString(),
    fromSystem: 'panoptic',
    toSystem: 'orchestrator',
    kind: 'chronology_squeeze',
    summary: `PANOPTIC recorded ${events.length} dated timeline event(s), ${squeeze.length} Squeeze-Through trace(s), and ${killConditions.length} falsification condition(s)${
      routingMeta ? ` [${routingMeta.model}]` : ' [deterministic]'
    }.`,
    payload: {
      findings: panopticFindings,
      contradictions: panopticChallenges,
      unresolvedQuestions: killConditions,
      sourceReferences: events.slice(0, 5).map((ev, idx) => ({
        id: `pan_ev_${idx + 1}`,
        title: ev.source || ev.title,
        url: ev.url,
        provider: ev.actors,
        category: 'institutional',
        retrievalDepth: 'snippet',
        date: ev.date,
      })),
    },
  };

  return { events, squeeze, killConditions, exchangeMessage, routingMeta };
}

export async function challengeAndRefineOrchestration(
  _aiClient: GoogleGenAI | null,
  investigation: InvestigationCase,
  session: OrchestrationSession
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
  routingMeta?: { providerId: string; model: string; failoverUsed: boolean; tokens: number; estimatedCostUsd: number };
}> {
  const docs = investigation.docs || [];
  const edges = investigation.edges || [];
  const analysis =
    investigation.corpusAnalysis || (docs.length > 0 ? analyzeCorpusNlp(investigation) : null);
  const entityMap = new Map((investigation.entities || []).map((e) => [e.id, e.name]));

  const primaryCount = docs.filter(
    (d) => d.category === 'primary_record' || d.category === 'academic'
  ).length;
  const contestedEdges = edges.filter((e) => e.st === 'contested' || e.contra.length > 0);
  const canRefineFurther = session.iteration < session.maxIterations && docs.length < session.maxDocs;

  let disagreements: Array<{
    topic: string;
    positions: string[];
    raisedBy: string;
    status: string;
  }> = [];
  let alternativeExplanations: string[] = [];
  let unansweredQuestions: string[] = [];
  let refinementQueries: string[] = [];
  let needsRefinement = false;
  let routingMeta: { providerId: string; model: string; failoverUsed: boolean; tokens: number; estimatedCostUsd: number } | undefined;
  let routerNote: string | null = null;

  // Deterministic baseline disagreements from actual data
  if (analysis && analysis.omissionMatrix.length > 0) {
    for (const row of analysis.omissionMatrix.slice(0, 3)) {
      const omitted = row.coverage.filter((c) => c.status === 'omitted' || c.status === 'contested');
      const included = row.coverage.filter((c) => c.status === 'included');
      if (omitted.length > 0 && included.length > 0) {
        disagreements.push({
          topic: row.baselineFact.slice(0, 120),
          positions: [
            `Included by: ${included.map((c) => c.clusterLabel).join(', ')}`,
            `${omitted[0].status === 'contested' ? 'Contested' : 'Omitted'} by: ${omitted
              .map((c) => c.clusterLabel)
              .join(', ')}`,
          ],
          raisedBy: 'ASCENT Omission Matrix',
          status: omitted[0].status === 'contested' ? 'contested' : 'framing_divergence',
        });
      }
    }
  }

  for (const edge of contestedEdges.slice(0, 3)) {
    disagreements.push({
      topic: `${entityMap.get(edge.from) || edge.from} ${edge.rel.replace(/_/g, ' ')} ${
        entityMap.get(edge.to) || edge.to
      }`,
      positions: [
        edge.src[0]?.quote ? `Supporting quote: "${edge.src[0].quote.slice(0, 140)}"` : 'Proposed claim',
        edge.contra[0]?.quote || edge.contra[0]?.note || 'Counter-evidence recorded',
      ],
      raisedBy: 'SCAV Counter-Evidence Ledger',
      status: edge.st,
    });
  }

  if (edges.length > 0 && docs.some((d) => d.category === 'impartial_wire' || d.category === 'public_broadcaster') && primaryCount === 0) {
    disagreements.push({
      topic: 'Primary Documentary Verification Gap',
      positions: [
        `FORAGER gathered ${docs.length} source(s), but 0 primary/academic full records directly verify causal mechanisms.`,
        'SCAV restricts uncorroborated claims to low mechanical evidence grades (1–3/7) until primary records are added.',
      ],
      raisedBy: 'SCAV vs FORAGER Coverage Audit',
      status: 'unresolved_gap',
    });
  }

  if (docs.length > 0) {
    try {
      const prompt = `Coordinate a cross-system challenge & refinement review for SCAVENGER's active investigation:
ORIGINAL QUESTION: "${session.originalQuestion}"
ITERATION: ${session.iteration} of ${session.maxIterations}
CORPUS DOCS (${docs.length}): ${JSON.stringify(
        docs.slice(0, 12).map((d) => ({
          title: d.title,
          provider: d.provider,
          category: d.category,
          tone: d.toneProfile?.tone,
          statedPremise: d.toneProfile?.statedPremise,
          omissions: d.toneProfile?.notableOmissions,
        }))
      )}
SCAV EDGES (${edges.length}): ${JSON.stringify(
        edges.slice(0, 10).map((e) => ({
          from: entityMap.get(e.from) || e.from,
          rel: e.rel,
          to: entityMap.get(e.to) || e.to,
          grade: computeGrade(e),
          status: e.st,
        }))
      )}
ASCENT CLUSTERS (${analysis?.clusters.length || 0}): ${JSON.stringify(
        (analysis?.clusters || []).map((c) => ({
          label: c.label,
          tone: c.dominantTone,
          premise: c.corePremise,
          omissions: c.sharedOmissions,
        }))
      )}
PANOPTIC TIMELINE EVENTS: ${investigation.events.length}, KILL CONDITIONS: ${JSON.stringify(
        investigation.killConditions
      )}

Return JSON:
1. "disagreements": 1–4 genuine disagreements, contradictions, or analytical tensions between systems or source perspectives (e.g. scientific consensus vs uncertainty/regional magnitude, primary data vs news framing, or SCAV evidentiary rigor vs broad narrative claims). Do NOT invent fake disagreements.
2. "alternativeExplanations": 2–4 serious competing/alternative hypotheses or confounding factors to evaluate objectively.
3. "unansweredQuestions": 2–4 specific questions that remain unresolved from the retrieved documents.
4. "needsRefinement": boolean (true only if another targeted FORAGER pass would resolve an important gap and iteration < maxIterations).
5. "refinementQueries": 0–2 crisp follow-up search queries targeting missing evidence, dissenting data, or primary sources.`;

      const routed = await routeAiCall<any>({
        taskType: 'challenge',
        complexity: 'complex',
        prompt,
        systemInstruction:
          'You are SCAVENGER Cross-System Arbiter. Surface genuine disagreements between evidence streams, steel-man competing explanations, and request follow-up queries only when concrete gaps exist.',
        requiresJson: true,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            disagreements: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  positions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  raisedBy: { type: Type.STRING },
                  status: { type: Type.STRING },
                },
                required: ['topic', 'positions', 'raisedBy', 'status'],
              },
            },
            alternativeExplanations: { type: Type.ARRAY, items: { type: Type.STRING } },
            unansweredQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            needsRefinement: { type: Type.BOOLEAN },
            refinementQueries: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'disagreements',
            'alternativeExplanations',
            'unansweredQuestions',
            'needsRefinement',
            'refinementQueries',
          ],
        },
      });

      routingMeta = {
        providerId: routed.providerId,
        model: routed.model,
        failoverUsed: routed.failoverUsed,
        tokens: routed.promptTokens + routed.completionTokens,
        estimatedCostUsd: routed.estimatedCostUsd,
      };

      const parsed = routed.data || {};
      if (Array.isArray(parsed.disagreements) && parsed.disagreements.length > 0) {
        disagreements = parsed.disagreements.slice(0, 4).map((d: any) => ({
          topic: String(d.topic || 'Analytical Disagreement'),
          positions: Array.isArray(d.positions) ? d.positions.map(String) : [],
          raisedBy: String(d.raisedBy || 'SCAV / ASCENT Cross-Check'),
          status: String(d.status || 'unresolved'),
        }));
      }
      alternativeExplanations = Array.isArray(parsed.alternativeExplanations)
        ? parsed.alternativeExplanations.map(String).slice(0, 4)
        : [];
      unansweredQuestions = Array.isArray(parsed.unansweredQuestions)
        ? parsed.unansweredQuestions.map(String).slice(0, 4)
        : [];
      refinementQueries = Array.isArray(parsed.refinementQueries)
        ? parsed.refinementQueries.map(String).filter(Boolean).slice(0, 2)
        : [];
      needsRefinement = canRefineFurther && Boolean(parsed.needsRefinement) && refinementQueries.length > 0;
    } catch (err: any) {
      routerNote = `Challenge router fallback: ${err?.message || String(err)}`;
    }
  }

  if (disagreements.length === 0) {
    disagreements.push({
      topic: 'Scope of Primary Empirical vs Narrative Attribution',
      positions: [
        `ASCENT identifies ${analysis?.clusters.length || 0} narrative cluster(s) across ${docs.length} source(s) with ${(analysis?.balanceMetrics?.primaryRecordShare ?? 0) * 100}% primary/academic share.`,
        `SCAV enforces strict verbatim-quote rules: ${edges.length} relationship claim(s) passed quote verification while unquoted inferences were excluded.`,
      ],
      raisedBy: 'ASCENT + SCAV Methodological Cross-Check',
      status: 'active_tension',
    });
  }

  if (alternativeExplanations.length === 0) {
    alternativeExplanations = [
      'Natural variability or non-primary confounding drivers evaluated alongside anthropogenic or institutional factors (must be weighted using primary peer-reviewed attribution studies).',
      'Reporting selection bias or regional focus differences across retrieved wires vs scholarly abstracts.',
    ];
  }

  if (unansweredQuestions.length === 0) {
    unansweredQuestions = [
      'Which primary datasets or longitudinal series directly quantify regional variance vs global aggregates?',
      'Are there dissenting or replication studies absent from the initial query window?',
    ];
  }

  if (canRefineFurther && !needsRefinement && docs.length < 6) {
    const terms = tokenize(session.originalQuestion, true).slice(0, 4).join(' ');
    needsRefinement = true;
    refinementQueries = [`${terms} IPCC primary empirical attribution`, `${terms} critiques uncertainties`];
  }

  const exchangeMessages: IntelligenceExchangeMessage[] = [
    {
      id: uid('ex'),
      iteration: session.iteration,
      at: new Date().toISOString(),
      fromSystem: 'scav',
      toSystem: 'ascent',
      kind: 'challenge_critique',
      summary: `Cross-system challenge identified ${disagreements.length} disagreement/tension point(s) and ${alternativeExplanations.length} alternative explanation(s)${
        routingMeta ? ` [${routingMeta.model}]` : ' [deterministic]'
      }.`,
      payload: {
        contradictions: [
          ...disagreements.map((d) => `${d.topic} [${d.raisedBy}]: ${d.positions.join(' VS ')}`),
          ...(routerNote ? [routerNote] : []),
        ],
        alternativeExplanations,
        unresolvedQuestions: unansweredQuestions,
      },
    },
  ];

  if (needsRefinement && refinementQueries.length > 0) {
    exchangeMessages.push({
      id: uid('ex'),
      iteration: session.iteration,
      at: new Date().toISOString(),
      fromSystem: 'orchestrator',
      toSystem: 'forager',
      kind: 'refinement_request',
      summary: `Refinement pass ${session.iteration + 1}: querying FORAGER for ${refinementQueries.length} targeted follow-up stream(s).`,
      payload: {
        claims: refinementQueries,
        unresolvedQuestions: unansweredQuestions,
      },
    });
  }

  return {
    needsRefinement,
    refinementQueries,
    disagreements,
    alternativeExplanations,
    unansweredQuestions,
    exchangeMessages,
    routingMeta,
  };
}

export async function synthesizeConsolidatedReport(
  _aiClient: GoogleGenAI | null,
  investigation: InvestigationCase,
  session: OrchestrationSession
): Promise<{
  consolidatedReport: ConsolidatedReport;
  structuredReport: StructuredReport;
  routingMeta?: { providerId: string; model: string; failoverUsed: boolean; tokens: number; estimatedCostUsd: number };
}> {
  const docs = investigation.docs || [];
  const edges = investigation.edges || [];
  const analysis =
    investigation.corpusAnalysis || (docs.length > 0 ? analyzeCorpusNlp(investigation) : null);
  const entityMap = new Map((investigation.entities || []).map((e) => [e.id, e.name]));

  const primaryCount = docs.filter(
    (d) => d.category === 'primary_record' || d.category === 'academic'
  ).length;
  const primaryShare = docs.length ? Math.round((primaryCount / docs.length) * 100) / 100 : 0;
  const meanGrade = edges.length
    ? Math.round((edges.reduce((s, e) => s + computeGrade(e), 0) / edges.length) * 10) / 10
    : docs.some((d) => d.category === 'academic' || d.category === 'primary_record')
    ? 4.0
    : 2.0;

  const citations = docs.slice(0, 18).map((d) => ({
    sourceTitle: d.title,
    provider: d.provider,
    category: d.category,
    url: d.url,
    date: d.date,
    retrievalDepth: d.ret,
    reliabilityAssessment: sourceReliabilityLabel(d.category, d.ret),
  }));

  const exchangeDisagreements = session.exchangeLog
    .flatMap((m) => m.payload.contradictions || [])
    .filter(Boolean);
  const exchangeAlternatives = Array.from(
    new Set(session.exchangeLog.flatMap((m) => m.payload.alternativeExplanations || []))
  );
  const exchangeUnresolved = Array.from(
    new Set(session.exchangeLog.flatMap((m) => m.payload.unresolvedQuestions || []))
  );

  let consolidated: ConsolidatedReport | null = null;
  let routingMeta: { providerId: string; model: string; failoverUsed: boolean; tokens: number; estimatedCostUsd: number } | undefined;

  try {
    const prompt = `Produce one comprehensive, plain-language, analytically rigorous Consolidated Intelligence Report answering the user's original question strictly from the retrieved evidence and cross-system JSON exchange ledger below.

ORIGINAL QUESTION: "${session.originalQuestion}"
PRELIMINARY ANSWER: "${session.preliminary.directSummary}"
RESEARCH SUB-QUESTIONS: ${JSON.stringify(session.subQuestions.map((s) => s.question))}
SYSTEM CAPABILITY STATUS: ${JSON.stringify(session.systemCapabilities)}

RETRIEVED SOURCES (${docs.length}):
${JSON.stringify(
  docs.slice(0, 16).map((d) => ({
    title: d.title,
    provider: d.provider,
    category: d.category,
    date: d.date,
    url: d.url,
    ret: d.ret,
    tone: d.toneProfile?.tone,
    statedPremise: d.toneProfile?.statedPremise,
    excerpt: d.text.slice(0, 900),
  })),
  null,
  2
)}

SCAV EXTRACTED RELATIONSHIPS (${edges.length}):
${JSON.stringify(
  edges.slice(0, 12).map((e) => ({
    from: entityMap.get(e.from) || e.from,
    rel: e.rel,
    to: entityMap.get(e.to) || e.to,
    grade: computeGrade(e),
    status: e.st,
    quote: e.src[0]?.quote,
    sourceTitle: e.src[0]?.title,
    url: e.src[0]?.url,
  })),
  null,
  2
)}

ASCENT CLUSTERS & OMISSIONS:
${JSON.stringify(
  {
    impartialitySummary: analysis?.impartialitySummary || '',
    clusters: (analysis?.clusters || []).map((c) => ({
      label: c.label,
      tone: c.dominantTone,
      premise: c.corePremise,
      omissions: c.sharedOmissions,
    })),
    omissionMatrix: (analysis?.omissionMatrix || []).slice(0, 5).map((r) => ({
      fact: r.baselineFact,
      impact: r.framingImpact,
    })),
  },
  null,
  2
)}

PANOPTIC TIMELINE & KILL CONDITIONS:
${JSON.stringify({
  events: investigation.events.slice(0, 8),
  squeeze: investigation.squeeze,
  killConditions: investigation.killConditions,
})}

CROSS-SYSTEM EXCHANGE CHALLENGES & DISAGREEMENTS:
${JSON.stringify({
  disagreements: exchangeDisagreements,
  alternatives: exchangeAlternatives,
  unresolved: exchangeUnresolved,
})}

REQUIRED QUALITY RULES:
- Cite ONLY actual source titles, providers, and URLs present in RETRIEVED SOURCES above. Never invent sources or URLs.
- Use clear, readable, plain language suitable for an ordinary reader while keeping full analytical rigor.
- Preserve system attribution across all active systems (forager, scav, ascent, panoptic, plus wit, picture_finder, and audio when case records exist).
- Preserve unresolved disagreements rather than forcing artificial consensus.`;

    const routed = await routeAiCall<any>({
      taskType: 'consolidate',
      complexity: 'complex',
      prompt,
      systemInstruction:
        'You are SCAVENGER Senior Intelligence Editor. Synthesize a strictly sourced, plain-language, multi-system final report. Never fabricate citations, never hide disagreements, and never overstate evidence grades.',
      requiresJson: true,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveSummary: { type: Type.STRING },
          directAnswer: { type: Type.STRING },
          researchMethodology: { type: Type.STRING },
          mainFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                finding: { type: Type.STRING },
                originatingSystem: { type: Type.STRING },
                sourceTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
                sourceReliability: { type: Type.STRING },
                evidenceGrade: { type: Type.INTEGER },
              },
              required: [
                'finding',
                'originatingSystem',
                'sourceTitles',
                'sourceReliability',
                'evidenceGrade',
              ],
            },
          },
          systemContributions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                system: { type: Type.STRING },
                summary: { type: Type.STRING },
                disagreementsOrCaveats: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['system', 'summary', 'disagreementsOrCaveats'],
            },
          },
          contradictoryFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                positions: { type: Type.ARRAY, items: { type: Type.STRING } },
                raisedBy: { type: Type.STRING },
                status: { type: Type.STRING },
              },
              required: ['topic', 'positions', 'raisedBy', 'status'],
            },
          },
          alternativeExplanations: { type: Type.ARRAY, items: { type: Type.STRING } },
          overallConfidence: { type: Type.STRING },
          confidenceRationale: { type: Type.STRING },
          unansweredQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          finalAssessment: { type: Type.STRING },
        },
        required: [
          'executiveSummary',
          'directAnswer',
          'researchMethodology',
          'mainFindings',
          'systemContributions',
          'contradictoryFindings',
          'alternativeExplanations',
          'overallConfidence',
          'confidenceRationale',
          'unansweredQuestions',
          'finalAssessment',
        ],
      },
    });

    routingMeta = {
      providerId: routed.providerId,
      model: routed.model,
      failoverUsed: routed.failoverUsed,
      tokens: routed.promptTokens + routed.completionTokens,
      estimatedCostUsd: routed.estimatedCostUsd,
    };

    const parsed = routed.data || {};
    const docByTitle = new Map(docs.map((d) => [norm(d.title), d]));
    const validSys = new Set<OrchestrationSystemId>([
      'forager',
      'scav',
      'ascent',
      'panoptic',
      'wit',
      'picture_finder',
      'audio',
    ]);

    const mainFindings: ConsolidatedFindingItem[] = (
      Array.isArray(parsed.mainFindings) ? parsed.mainFindings : []
    )
      .slice(0, 10)
      .map((mf: any) => {
        const sysRaw = String(mf.originatingSystem || 'forager').toLowerCase() as OrchestrationSystemId;
        const refs = (Array.isArray(mf.sourceTitles) ? mf.sourceTitles : [])
          .map((t: any) => {
            const matched =
              docByTitle.get(norm(String(t))) ||
              docs.find((d) => norm(d.title).includes(norm(String(t)).slice(0, 24)));
            return matched
              ? { title: matched.title, url: matched.url, provider: matched.provider }
              : null;
          })
          .filter(Boolean) as Array<{ title: string; url: string; provider: string }>;

        return {
          finding: String(mf.finding || ''),
          originatingSystem: validSys.has(sysRaw) ? sysRaw : 'forager',
          sourceReferences: refs.length
            ? refs
            : docs[0]
            ? [{ title: docs[0].title, url: docs[0].url, provider: docs[0].provider }]
            : [],
          sourceReliability: String(mf.sourceReliability || 'Cross-checked corpus record'),
          evidenceGrade: Math.max(1, Math.min(7, Number(mf.evidenceGrade) || 3)),
        };
      })
      .filter((mf: ConsolidatedFindingItem) => mf.finding.length > 0);

    const sysContribMap = new Map<
      string,
      { summary: string; disagreementsOrCaveats: string[] }
    >();
    for (const sc of Array.isArray(parsed.systemContributions) ? parsed.systemContributions : []) {
      sysContribMap.set(String(sc.system || '').toLowerCase(), {
        summary: String(sc.summary || ''),
        disagreementsOrCaveats: Array.isArray(sc.disagreementsOrCaveats)
          ? sc.disagreementsOrCaveats.map(String)
          : [],
      });
    }

    const systemContributions = session.systemCapabilities.map((cap) => {
      const aiContrib = sysContribMap.get(cap.system);
      const hasCaseRecords =
        (cap.system === 'wit' && ((investigation as any).witCorrections?.length || 0) > 0) ||
        (cap.system === 'picture_finder' && ((investigation as any).pictures?.length || 0) > 0) ||
        (cap.system === 'audio' && ((investigation as any).audioSessions?.length || 0) > 0);
      const status: 'participated' | 'unavailable_incomplete' | 'skipped' =
        cap.tasksCompleted > 0 ||
        ['forager', 'scav', 'ascent', 'panoptic'].includes(cap.system) ||
        hasCaseRecords
          ? 'participated'
          : 'skipped';
      return {
        system: cap.system,
        label: cap.label,
        status,
        summary: aiContrib?.summary || cap.role,
        disagreementsOrCaveats: aiContrib?.disagreementsOrCaveats || [],
      };
    });

    const overallConf = ['low', 'moderate', 'high'].includes(parsed.overallConfidence)
      ? (parsed.overallConfidence as 'low' | 'moderate' | 'high')
      : primaryCount >= 2
      ? 'moderate'
      : 'low';

    consolidated = {
      generatedAt: new Date().toISOString(),
      originalQuestion: session.originalQuestion,
      engineMode: 'hybrid_gemini_nlp',
      executiveSummary: String(parsed.executiveSummary || ''),
      directAnswer: String(parsed.directAnswer || ''),
      researchMethodology: String(parsed.researchMethodology || ''),
      mainFindings,
      supportingEvidenceAndCitations: citations,
      systemContributions,
      contradictoryFindings: Array.isArray(parsed.contradictoryFindings)
        ? parsed.contradictoryFindings.map((cf: any) => ({
            topic: String(cf.topic || ''),
            positions: Array.isArray(cf.positions) ? cf.positions.map(String) : [],
            raisedBy: String(cf.raisedBy || 'Cross-system review'),
            status: String(cf.status || 'unresolved'),
          }))
        : [],
      alternativeExplanations: Array.isArray(parsed.alternativeExplanations)
        ? parsed.alternativeExplanations.map(String)
        : exchangeAlternatives,
      confidenceAndEvidence: {
        overallConfidence: overallConf,
        rationale: String(parsed.confidenceRationale || ''),
        meanEvidenceGrade: meanGrade,
        primarySourceShare: primaryShare,
      },
      unansweredQuestions: Array.isArray(parsed.unansweredQuestions)
        ? parsed.unansweredQuestions.map(String)
        : exchangeUnresolved,
      finalAssessment: String(parsed.finalAssessment || ''),
      markdown: '',
    };
  } catch {
    consolidated = null;
  }

  // Deterministic, strictly sourced synthesis fallback if AI unavailable
  if (!consolidated) {
    const academicDocs = docs.filter((d) => d.category === 'academic' || d.category === 'primary_record');
    const mainFindings: ConsolidatedFindingItem[] = [
      ...edges.slice(0, 5).map((e) => ({
        finding: `${entityMap.get(e.from) || e.from} ${e.rel.replace(/_/g, ' ')} ${
          entityMap.get(e.to) || e.to
        }${e.src[0]?.quote ? ` — "${e.src[0].quote.slice(0, 180)}"` : ''}`,
        originatingSystem: 'scav' as const,
        sourceReferences: e.src.slice(0, 2).map((s) => ({
          title: s.title,
          url: s.url,
          provider: s.publisher,
        })),
        sourceReliability: sourceReliabilityLabel(
          docs.find((d) => d.id === e.src[0]?.doc)?.category || 'institutional',
          e.src[0]?.ret || 'snippet'
        ),
        evidenceGrade: computeGrade(e),
      })),
      ...academicDocs.slice(0, 4).map((d) => ({
        finding: `${d.title}: ${splitSentences(d.text)[1] || d.text.slice(0, 220)}`,
        originatingSystem: 'forager' as const,
        sourceReferences: [{ title: d.title, url: d.url, provider: d.provider }],
        sourceReliability: sourceReliabilityLabel(d.category, d.ret),
        evidenceGrade: d.ret === 'full' ? 4 : d.ret === 'abstract' ? 3 : 2,
      })),
    ].slice(0, 8);

    consolidated = {
      generatedAt: new Date().toISOString(),
      originalQuestion: session.originalQuestion,
      engineMode: 'statistical_nlp',
      executiveSummary:
        docs.length === 0
          ? `No search/AI key is configured and no external sources were retrieved for "${session.originalQuestion}". SCAVENGER will not produce an unverified story.`
          : `[No AI/search key active — source-only summary, no AI narrative generated] Investigating "${session.originalQuestion}" across ${docs.length} retrieved source(s) (${primaryCount} academic/primary), ${edges.length} quote-verified relationship(s), ${analysis?.clusters.length || 0} narrative cluster(s), and ${investigation.events.length} chronological milestone(s).`,
      directAnswer:
        docs.length === 0
          ? 'No AI or search key is active and zero sources were retrieved. Add a search/AI key or upload sources manually rather than relying on an ungrounded story.'
          : `[No AI/search key active — strictly source-only readout] Across the retrieved corpus (${docs.length} sources), ${academicDocs.length} academic/primary records and ${edges.length} quote-verified claims were analyzed.`,
      researchMethodology:
        'Automated Question-to-Intelligence orchestration dispatched sub-questions across FORAGER (multi-adapter retrieval), SCAV 10 (verbatim-quote verification & 1–7 grading), ASCENT (TF-IDF + omission clustering), and PANOPTIC (chronology & falsification).',
      mainFindings,
      supportingEvidenceAndCitations: citations,
      systemContributions: session.systemCapabilities.map((cap) => {
        const witCount = ((investigation as any).witCorrections?.length || 0) as number;
        const picCount = ((investigation as any).pictures?.length || 0) as number;
        const audCount = ((investigation as any).audioSessions?.length || 0) as number;
        const participated =
          ['forager', 'scav', 'ascent', 'panoptic'].includes(cap.system) ||
          (cap.system === 'wit' && witCount > 0) ||
          (cap.system === 'picture_finder' && picCount > 0) ||
          (cap.system === 'audio' && audCount > 0);
        return {
          system: cap.system,
          label: cap.label,
          status: participated ? 'participated' : 'skipped',
          summary:
            cap.system === 'forager'
              ? `Retrieved ${docs.length} deduplicated source(s) across configured public/academic/regulatory adapters.`
              : cap.system === 'scav'
              ? `Verified ${edges.length} relationship claim(s) under verbatim-quote rules.`
              : cap.system === 'ascent'
              ? `Grouped sources into ${analysis?.clusters.length || 0} narrative cluster(s) and ${analysis?.omissionMatrix.length || 0} omission matrix baseline(s).`
              : cap.system === 'panoptic'
              ? `Extracted ${investigation.events.length} timeline milestone(s) and ${investigation.killConditions.length} falsification test(s).`
              : cap.system === 'wit'
              ? witCount > 0
                ? `Reviewed ${witCount} factual claim correction(s) in case ledger.`
                : 'Ready on demand in the WIT Engine tab for factual detail checks.'
              : cap.system === 'picture_finder'
              ? picCount > 0
                ? `Indexed ${picCount} visual provenance item(s) in case gallery.`
                : 'Ready on demand in Picture Finder for Wikimedia Commons provenance lookup.'
              : audCount > 0
              ? `Analyzed ${audCount} recorded/transcribed audio briefing session(s).`
              : 'Ready on demand in Audio Intelligence for live voice or transcript checks.',
          disagreementsOrCaveats: [],
        };
      }),
      contradictoryFindings: exchangeDisagreements.map((txt) => ({
        topic: 'Cross-System Tension',
        positions: [txt],
        raisedBy: 'SCAVENGER Exchange Audit',
        status: 'unresolved',
      })),
      alternativeExplanations: exchangeAlternatives,
      confidenceAndEvidence: {
        overallConfidence: primaryCount >= 3 ? 'moderate' : 'low',
        rationale: `Confidence reflects ${primaryCount} academic/primary source(s) out of ${docs.length} total documents and mean mechanical grade ${meanGrade}/7.`,
        meanEvidenceGrade: meanGrade,
        primarySourceShare: primaryShare,
      },
      unansweredQuestions: exchangeUnresolved,
      finalAssessment:
        docs.length > 0
          ? `Evidence retrieved so far supports cautious synthesis grounded in ${docs.length} cited source(s), while preserving ${exchangeDisagreements.length} noted tension(s) and ${exchangeUnresolved.length} open question(s) for human review.`
          : 'No live sources were retrieved; add or inspect external connectivity before relying on conclusions.',
      markdown: '',
    };
  }

  consolidated.markdown = renderConsolidatedMarkdown(consolidated);

  const structuredReport: StructuredReport = {
    generatedAt: consolidated.generatedAt,
    verdictLabel: `Orchestrated Assessment (${consolidated.confidenceAndEvidence.overallConfidence.toUpperCase()} Confidence)`,
    executiveSummary: `${consolidated.executiveSummary}\n\nDirect Answer: ${consolidated.directAnswer}`,
    confirmedFindings: consolidated.mainFindings.map((mf) => ({
      finding: `[${mf.originatingSystem.toUpperCase()}] ${mf.finding}`,
      sources: mf.sourceReferences.map((r) => `${r.title} (${r.provider})`),
      evidenceLevel: mf.evidenceGrade,
    })),
    narrativeAndOmissionSynthesis:
      analysis?.impartialitySummary || consolidated.researchMethodology,
    engineMode: consolidated.engineMode,
    plausibleLeads: consolidated.unansweredQuestions.map((q) => ({
      lead: q,
      gap: 'Requires targeted primary verification or longitudinal data.',
      evidenceLevel: 2,
    })),
    unsupportedOrContradicted: consolidated.contradictoryFindings.map((cf) => ({
      claim: cf.topic,
      disposition: `${cf.raisedBy} [${cf.status}]: ${cf.positions.join(' | ')}`,
    })),
    missingDocumentaryEvidence: consolidated.unansweredQuestions,
    topNextLeads: consolidated.alternativeExplanations.slice(0, 3),
    markdown: consolidated.markdown,
  };

  return { consolidatedReport: consolidated, structuredReport, routingMeta };
}

function renderConsolidatedMarkdown(r: ConsolidatedReport): string {
  return [
    `# Consolidated Intelligence Report: ${r.originalQuestion}`,
    `*Generated ${new Date(r.generatedAt).toISOString()} · Mode: ${r.engineMode}*`,
    '',
    '## 1. Executive Summary',
    r.executiveSummary,
    '',
    '## 2. Direct Answer to Original Question',
    r.directAnswer,
    '',
    '## 3. Research Methodology',
    r.researchMethodology,
    '',
    '## 4. Main Findings',
    ...(r.mainFindings.length
      ? r.mainFindings.map(
          (f, i) =>
            `${i + 1}. **[${f.originatingSystem.toUpperCase()} · Grade ${f.evidenceGrade}/7]** ${f.finding}\n   - *Reliability:* ${f.sourceReliability}\n   - *Citations:* ${
              f.sourceReferences.map((s) => `[${s.title}](${s.url}) (${s.provider})`).join('; ') || 'Workspace corpus'
            }`
        )
      : ['- No verified findings met minimum thresholds.']),
    '',
    '## 5. Supporting Evidence and Citations',
    ...(r.supportingEvidenceAndCitations.length
      ? r.supportingEvidenceAndCitations.map(
          (c) =>
            `- **${c.sourceTitle}** (${c.provider}, ${c.category}, ${c.retrievalDepth}${
              c.date ? `, ${c.date}` : ''
            }) — ${c.reliabilityAssessment}${c.url ? ` · ${c.url}` : ''}`
        )
      : ['- No external documents retrieved.']),
    '',
    '## 6. Contributions from Participating Systems',
    ...r.systemContributions.map(
      (s) =>
        `- **${s.label} (${s.status}):** ${s.summary}${
          s.disagreementsOrCaveats.length ? ` | *Caveats:* ${s.disagreementsOrCaveats.join('; ')}` : ''
        }`
    ),
    '',
    '## 7. Contradictory Findings',
    ...(r.contradictoryFindings.length
      ? r.contradictoryFindings.map(
          (c) => `- **${c.topic}** (*${c.raisedBy}, ${c.status}*): ${c.positions.join(' vs. ')}`
        )
      : ['- None flagged across retrieved sources.']),
    '',
    '## 8. Alternative Explanations',
    ...r.alternativeExplanations.map((a) => `- ${a}`),
    '',
    '## 9. Confidence and Evidence Assessments',
    `- **Overall Confidence:** ${r.confidenceAndEvidence.overallConfidence.toUpperCase()} (Mean grade ${r.confidenceAndEvidence.meanEvidenceGrade}/7, primary/academic share ${Math.round(
      r.confidenceAndEvidence.primarySourceShare * 100
    )}%)`,
    `- **Rationale:** ${r.confidenceAndEvidence.rationale}`,
    '',
    '## 10. Unanswered Questions',
    ...r.unansweredQuestions.map((u) => `- ${u}`),
    '',
    '## 11. Final Assessment',
    r.finalAssessment,
  ].join('\n');
}
