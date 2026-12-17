import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CorpusAnalysis,
  CritiqueResult,
  GlobalInterestMap,
  InvestigationCase,
  SourceDoc,
  StructuredReport,
  ToneProfile,
} from '../src/types/investigation.ts';
import { ALLOWED_RELATIONSHIPS } from '../src/lib/scav.ts';
import {
  analyzeCorpusNlp,
  analyzeDocumentNlp,
  buildComparativeClustersFromAnalysis,
  buildOmissionHighlightsFromAnalysis,
  extractStatisticalDocumentIntelligence,
  synthesizeComparativeReportFallback,
} from './nlp.ts';
import { routeAiCall } from './aiRouter.ts';

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function requireAi(ai: GoogleGenAI | null): GoogleGenAI {
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets.'
    );
  }
  return ai;
}

export interface ExtractedDocResult {
  entities: Array<{
    name: string;
    type: 'person' | 'organisation' | 'government' | 'company' | 'place' | 'other';
    aliases: string[];
  }>;
  edges: Array<{
    from: string;
    to: string;
    relation: string;
    quote: string;
    date: string | null;
    confidence: number;
    evidenceLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  }>;
  toneProfile: ToneProfile;
}

export async function extractDocumentIntelligence(
  aiClient: GoogleGenAI | null,
  doc: SourceDoc
): Promise<ExtractedDocResult> {
  if (!doc.text?.trim()) {
    throw new Error('Source document has no extractable text.');
  }

  // Always compute baseline quantitative NLP telemetry first
  const nlp = analyzeDocumentNlp(doc, 'hybrid_gemini_nlp');

  const prompt = `Analyze this investigative source objectively.
1. Extract ONLY explicit entities and relationships stated directly in the text.
   - Relationship MUST be one of: ${ALLOWED_RELATIONSHIPS.join(', ')}.
   - Every relationship MUST include a verbatim quote copied word-for-word from the text (at least 50 characters) containing BOTH endpoints.
   - Assign an evidenceLevel from 1 to 7:
     1=Association, 2=Documented relationship, 3=Repeated interaction, 4=Institutional/financial mechanism, 5=Policy/operational influence, 6=Direct coordination, 7=Direct evidence of intended outcome.
   - Do NOT infer coordination or causation from shared attendance, ideology, or proximity.
2. Analyze the source's TONE and FRAMING (grounded in computational NLP telemetry below):
   - Computational NLP Signals: tone=${nlp.tone}, valence=${nlp.emotionalValence}, subjectivity=${nlp.nlpMetrics.subjectivityScore}, attributionRatio=${nlp.nlpMetrics.attributionRatio}, hedging=${nlp.nlpMetrics.hedgingDensity}, certainty=${nlp.nlpMetrics.certaintyDensity}, loadedTerms=${JSON.stringify(nlp.loadedTerms)}, keywords=${JSON.stringify(nlp.nlpMetrics.topKeywords)}
   - tone: neutral_factual | analytical | advocacy | adversarial | sensationalist
   - emotionalValence: number from -1.0 (strongly negative/hostile) to +1.0 (strongly laudatory), 0.0 is neutral
   - certaintyLevel: measured | assertive | speculative
   - loadedTerms: specific emotive or framing phrases present in the text
   - statedPremise: core thesis or perspective advanced by this source
   - notableOmissions: important context, counter-arguments, dates, or primary mechanisms absent from this source

SOURCE TITLE: ${doc.title}
PROVIDER: ${doc.provider}
SOURCE URL: ${doc.url}
TEXT:
${doc.text.slice(0, 9500)}`;

  let parsed: any = null;
  let usedAiEngine = false;
  try {
    const routed = await routeAiCall<any>({
      taskType: 'extract',
      complexity: 'moderate',
      prompt,
      systemInstruction:
        'You are an impartial investigative intelligence analyst. Extract strictly verified statements, verbatim quotes, and objective tone/framing telemetry. Never invent quotes or endpoints.',
      requiresJson: true,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          entities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                type: { type: Type.STRING },
                aliases: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['name', 'type', 'aliases'],
            },
          },
          edges: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                from: { type: Type.STRING },
                to: { type: Type.STRING },
                relation: { type: Type.STRING },
                quote: { type: Type.STRING },
                date: { type: Type.STRING, nullable: true },
                confidence: { type: Type.NUMBER },
                evidenceLevel: { type: Type.INTEGER },
              },
              required: ['from', 'to', 'relation', 'quote', 'confidence', 'evidenceLevel'],
            },
          },
          toneProfile: {
            type: Type.OBJECT,
            properties: {
              tone: { type: Type.STRING },
              emotionalValence: { type: Type.NUMBER },
              certaintyLevel: { type: Type.STRING },
              loadedTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
              statedPremise: { type: Type.STRING },
              notableOmissions: { type: Type.ARRAY, items: { type: Type.STRING } },
              framingSummary: { type: Type.STRING },
            },
            required: [
              'tone',
              'emotionalValence',
              'certaintyLevel',
              'loadedTerms',
              'statedPremise',
              'notableOmissions',
              'framingSummary',
            ],
          },
        },
        required: ['entities', 'edges', 'toneProfile'],
      },
    });
    parsed = routed.data;
    usedAiEngine = Boolean(routed.providerId);
  } catch {
    return extractStatisticalDocumentIntelligence(doc);
  }
  void usedAiEngine;
  const validTones = new Set([
    'neutral_factual',
    'analytical',
    'advocacy',
    'adversarial',
    'sensationalist',
  ]);
  const rawTone = parsed.toneProfile?.tone;
  const mergedLoaded = Array.from(
    new Set([
      ...(Array.isArray(parsed.toneProfile?.loadedTerms) ? parsed.toneProfile.loadedTerms : []),
      ...nlp.loadedTerms,
    ])
  ).slice(0, 12);

  return {
    entities: Array.isArray(parsed.entities) ? parsed.entities : [],
    edges: Array.isArray(parsed.edges) ? parsed.edges : [],
    toneProfile: {
      tone: validTones.has(rawTone) ? rawTone : nlp.tone,
      emotionalValence: Math.max(
        -1,
        Math.min(1, Number(parsed.toneProfile?.emotionalValence ?? nlp.emotionalValence) || 0)
      ),
      certaintyLevel: ['measured', 'assertive', 'speculative'].includes(
        parsed.toneProfile?.certaintyLevel
      )
        ? parsed.toneProfile.certaintyLevel
        : nlp.certaintyLevel,
      loadedTerms: mergedLoaded,
      statedPremise: String(parsed.toneProfile?.statedPremise || nlp.statedPremise),
      notableOmissions:
        Array.isArray(parsed.toneProfile?.notableOmissions) &&
        parsed.toneProfile.notableOmissions.length > 0
          ? parsed.toneProfile.notableOmissions
          : nlp.notableOmissions,
      framingSummary: String(parsed.toneProfile?.framingSummary || nlp.framingSummary),
      analyzedAt: new Date().toISOString(),
      nlpMetrics: { ...nlp.nlpMetrics, engineMode: 'hybrid_gemini_nlp' },
    },
  };
}

export async function analyzeCorpusNarrativesAndOmissions(
  aiClient: GoogleGenAI | null,
  investigation: InvestigationCase
): Promise<CorpusAnalysis> {
  if (!investigation.docs.length) {
    throw new Error('Collect at least one source before running narrative and omission analysis.');
  }

  // Always compute TF-IDF + cosine narrative clustering & omission matrix priors first
  const nlpBaseline = analyzeCorpusNlp(investigation);

  const corpusDigest = investigation.docs.slice(0, 24).map((d) => ({
    id: d.id,
    title: d.title,
    provider: d.provider,
    category: d.category,
    date: d.date || 'unknown',
    tone: d.toneProfile?.tone || 'unanalyzed',
    valence: d.toneProfile?.emotionalValence ?? null,
    subjectivity: d.toneProfile?.nlpMetrics?.subjectivityScore ?? null,
    attributionRatio: d.toneProfile?.nlpMetrics?.attributionRatio ?? null,
    statedPremise: d.toneProfile?.statedPremise || '',
    excerpt: d.text.slice(0, 1400),
  }));

  const prompt = `Conduct an impartial, comparative Narrative & Omission Analysis across this investigative corpus.

RESEARCH QUESTION: ${investigation.question}

COMPUTATIONAL NLP CLUSTERING & BALANCE PRIORS:
- Balance Verdict: ${nlpBaseline.balanceMetrics?.balanceVerdict}
- Tone Diversity: ${nlpBaseline.balanceMetrics?.toneDiversityCount} | Valence Spread: ${nlpBaseline.balanceMetrics?.valenceSpread}
- Statistical TF-IDF Cluster Priors:
${JSON.stringify(
  nlpBaseline.clusters.map((c) => ({
    id: c.id,
    label: c.label,
    dominantTone: c.dominantTone,
    docIds: c.docIds,
    cohesionScore: c.cohesionScore,
    representativeTerms: c.representativeTerms,
  })),
  null,
  2
)}

COLLECTED SOURCES (${corpusDigest.length}):
${JSON.stringify(corpusDigest, null, 2)}

TASKS:
1. Refine or regroup the sources into distinct NARRATIVE CLUSTERS based on their framing, underlying premise, tone, lexical similarity, and shared omissions (e.g., primary procedural record, critical structural narrative, institutional defense/counter-narrative, academic analysis). Every source docId should belong to a cluster.
2. Construct a comparative OMISSION MATRIX: identify 4–8 verified or key baseline facts/questions across the corpus, and for EACH Narrative Cluster mark whether that cluster "included", "omitted", "minimized", or "contested" the fact, plus a concise factual note and why that omission matters (framingImpact).
3. Identify ASSOCIATION WARNINGS where sources conflate co-appearance, shared attendance, or ideological similarity with direct coordination (specify evidenceLevel 1-7).
4. Provide an objective impartialitySummary evaluating source diversity, balance across clusters, and blind spots.`;

  let parsed: any = null;
  try {
    const routed = await routeAiCall<any>({
      taskType: 'corpus',
      complexity: 'complex',
      prompt,
      systemInstruction:
        'You are an impartial media and intelligence analyst. Group sources purely by observable framing, narrative premise, and factual omission without taking a partisan side.',
      requiresJson: true,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          impartialitySummary: { type: Type.STRING },
          clusters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                label: { type: Type.STRING },
                dominantTone: { type: Type.STRING },
                corePremise: { type: Type.STRING },
                framingMechanism: { type: Type.STRING },
                docIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                keyClaims: { type: Type.ARRAY, items: { type: Type.STRING } },
                sharedOmissions: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'id',
                'label',
                'dominantTone',
                'corePremise',
                'framingMechanism',
                'docIds',
                'keyClaims',
                'sharedOmissions',
              ],
            },
          },
          omissionMatrix: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                factId: { type: Type.STRING },
                baselineFact: { type: Type.STRING },
                sourceBasis: { type: Type.STRING },
                framingImpact: { type: Type.STRING },
                coverage: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      clusterId: { type: Type.STRING },
                      clusterLabel: { type: Type.STRING },
                      status: { type: Type.STRING },
                      note: { type: Type.STRING },
                    },
                    required: ['clusterId', 'clusterLabel', 'status', 'note'],
                  },
                },
              },
              required: ['factId', 'baselineFact', 'sourceBasis', 'framingImpact', 'coverage'],
            },
          },
          associationWarnings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                claim: { type: Type.STRING },
                reason: { type: Type.STRING },
                evidenceLevel: { type: Type.INTEGER },
              },
              required: ['claim', 'reason', 'evidenceLevel'],
            },
          },
        },
        required: [
          'impartialitySummary',
          'clusters',
          'omissionMatrix',
          'associationWarnings',
        ],
      },
    });
    parsed = routed.data;
  } catch {
    return nlpBaseline;
  }
  const docLookup = new Map(investigation.docs.map((d) => [d.id, d]));
  const rawClusters = Array.isArray(parsed.clusters) && parsed.clusters.length
    ? parsed.clusters
    : nlpBaseline.clusters;

  // Enrich Gemini clusters with exact quantitative NLP telemetry from member docs
  const enrichedClusters = rawClusters.map((c: any) => {
    const ids: string[] = Array.isArray(c.docIds) ? c.docIds.map(String) : [];
    const members = ids.map((id) => docLookup.get(id)).filter(Boolean) as SourceDoc[];
    const memberNlp = members.map((m) =>
      m.toneProfile?.nlpMetrics ? { valence: m.toneProfile.emotionalValence, metrics: m.toneProfile.nlpMetrics, cat: m.category } : (() => {
        const res = analyzeDocumentNlp(m, 'hybrid_gemini_nlp');
        return { valence: res.emotionalValence, metrics: res.nlpMetrics, cat: m.category };
      })()
    );
    const avgVal = memberNlp.length
      ? Math.round((memberNlp.reduce((s, x) => s + x.valence, 0) / memberNlp.length) * 1000) / 1000
      : 0;
    const avgSubj = memberNlp.length
      ? Math.round(
          (memberNlp.reduce((s, x) => s + x.metrics.subjectivityScore, 0) / memberNlp.length) * 1000
        ) / 1000
      : 0;
    const repTerms = Array.from(new Set(memberNlp.flatMap((x) => x.metrics.topKeywords))).slice(0, 6);
    const sourceCategories = Array.from(new Set(memberNlp.map((x) => x.cat)));
    const prior = nlpBaseline.clusters.find((pc) => pc.id === c.id);

    return {
      ...c,
      averageValence: avgVal,
      subjectivityScore: avgSubj,
      cohesionScore: prior?.cohesionScore ?? (members.length <= 1 ? 1 : 0.72),
      representativeTerms: repTerms,
      sourceCategories,
    };
  });

  return {
    analyzedAt: new Date().toISOString(),
    docCount: investigation.docs.length,
    impartialitySummary: String(parsed.impartialitySummary || nlpBaseline.impartialitySummary),
    clusters: enrichedClusters,
    omissionMatrix:
      Array.isArray(parsed.omissionMatrix) && parsed.omissionMatrix.length
        ? parsed.omissionMatrix
        : nlpBaseline.omissionMatrix,
    associationWarnings:
      Array.isArray(parsed.associationWarnings) && parsed.associationWarnings.length
        ? parsed.associationWarnings
        : nlpBaseline.associationWarnings,
    engineMode: 'hybrid_gemini_nlp',
    balanceMetrics: nlpBaseline.balanceMetrics,
  };
}

export async function generateUnbiasedReport(
  aiClient: GoogleGenAI | null,
  investigation: InvestigationCase
): Promise<StructuredReport> {
  const effectiveCorpusAnalysis =
    investigation.corpusAnalysis ||
    (investigation.docs.length > 0 ? analyzeCorpusNlp(investigation) : null);

  const comparativeClusters = buildComparativeClustersFromAnalysis(effectiveCorpusAnalysis);
  const omissionHighlights = buildOmissionHighlightsFromAnalysis(effectiveCorpusAnalysis);
  const entityMap = new Map(investigation.entities.map((e) => [e.id, e.name]));

  const payload = {
    title: investigation.title,
    question: investigation.question,
    scope: investigation.scope,
    sourcesCount: investigation.docs.length,
    sources: investigation.docs.slice(0, 20).map((d) => ({
      title: d.title,
      provider: d.provider,
      category: d.category,
      date: d.date,
      tone: d.toneProfile?.tone,
      valence: d.toneProfile?.emotionalValence,
      subjectivity: d.toneProfile?.nlpMetrics?.subjectivityScore,
      omissions: d.toneProfile?.notableOmissions,
    })),
    relationships: investigation.edges.map((e) => ({
      from: entityMap.get(e.from) || e.from,
      relation: e.rel,
      to: entityMap.get(e.to) || e.to,
      status: e.st,
      evidenceLevel: e.evidenceLevel,
      supportingCount: e.src.length,
      counterCount: e.contra.length,
      quotes: e.src.map((s) => s.quote).slice(0, 2),
      counterNotes: e.contra.map((c) => `${c.status}: ${c.quote || c.note}`).slice(0, 2),
    })),
    narrativeClusters: effectiveCorpusAnalysis?.clusters || [],
    omissionMatrix: effectiveCorpusAnalysis?.omissionMatrix || [],
    corpusBalance: effectiveCorpusAnalysis?.balanceMetrics || null,
    timeline: investigation.events,
    squeezeThrough: investigation.squeeze,
    killConditions: investigation.killConditions,
    workingNotes: investigation.report,
  };

  const prompt = `Synthesize an impartial, clear, and unbiased investigative report from the workspace evidence below.
Standards:
- Evidence first, hypothesis second, verdict last.
- Clearly separate Confirmed Findings (supported by primary or multi-source verbatim evidence) from Plausible Unverified Leads and Unsupported/Contradicted Claims.
- Present a BALANCED, UNBIASED COMPARATIVE ANALYSIS of the narrative clusters: steel-man each cluster's core premise, compare emotional tone/subjectivity across clusters, and state explicitly which verified baseline facts each cluster includes, minimizes, or omits.
- Never promote mere association (Level 1) into coordination (Level 6) without documented mechanisms.
- Explicitly list Missing Documentary Evidence and Top 3 Next Investigative Leads.

WORKSPACE DATA:
${JSON.stringify(payload, null, 2)}`;

  let parsed: any = null;
  try {
    const routed = await routeAiCall<any>({
      taskType: 'consolidate',
      complexity: 'complex',
      prompt,
      systemInstruction:
        'You are a senior investigative editor committed to strict neutrality, steel-manning competing explanations, and zero speculation.',
      requiresJson: true,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          verdictLabel: { type: Type.STRING },
          executiveSummary: { type: Type.STRING },
          confirmedFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                finding: { type: Type.STRING },
                sources: { type: Type.ARRAY, items: { type: Type.STRING } },
                evidenceLevel: { type: Type.INTEGER },
              },
              required: ['finding', 'sources', 'evidenceLevel'],
            },
          },
          narrativeAndOmissionSynthesis: { type: Type.STRING },
          plausibleLeads: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                lead: { type: Type.STRING },
                gap: { type: Type.STRING },
                evidenceLevel: { type: Type.INTEGER },
              },
              required: ['lead', 'gap', 'evidenceLevel'],
            },
          },
          unsupportedOrContradicted: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                claim: { type: Type.STRING },
                disposition: { type: Type.STRING },
              },
              required: ['claim', 'disposition'],
            },
          },
          missingDocumentaryEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
          topNextLeads: { type: Type.ARRAY, items: { type: Type.STRING } },
          markdown: { type: Type.STRING },
        },
        required: [
          'verdictLabel',
          'executiveSummary',
          'confirmedFindings',
          'narrativeAndOmissionSynthesis',
          'plausibleLeads',
          'unsupportedOrContradicted',
          'missingDocumentaryEvidence',
          'topNextLeads',
          'markdown',
        ],
      },
    });
    parsed = routed.data;
  } catch {
    return synthesizeComparativeReportFallback({
      ...investigation,
      corpusAnalysis: effectiveCorpusAnalysis,
    });
  }
  const balanceAssessment =
    effectiveCorpusAnalysis?.balanceMetrics?.balanceVerdict ||
    'No cross-corpus NLP balance metrics computed yet.';

  return {
    generatedAt: new Date().toISOString(),
    verdictLabel: String(parsed.verdictLabel || 'Provisional Assessment'),
    executiveSummary: String(parsed.executiveSummary || ''),
    confirmedFindings: Array.isArray(parsed.confirmedFindings) ? parsed.confirmedFindings : [],
    narrativeAndOmissionSynthesis: String(parsed.narrativeAndOmissionSynthesis || ''),
    comparativeClusters,
    omissionHighlights,
    balanceAssessment,
    engineMode: 'hybrid_gemini_nlp',
    plausibleLeads: Array.isArray(parsed.plausibleLeads) ? parsed.plausibleLeads : [],
    unsupportedOrContradicted: Array.isArray(parsed.unsupportedOrContradicted)
      ? parsed.unsupportedOrContradicted
      : [],
    missingDocumentaryEvidence: Array.isArray(parsed.missingDocumentaryEvidence)
      ? parsed.missingDocumentaryEvidence
      : [],
    topNextLeads: Array.isArray(parsed.topNextLeads) ? parsed.topNextLeads : [],
    markdown: String(parsed.markdown || ''),
  };
}

export async function critiqueInvestigation(
  _aiClient: GoogleGenAI | null,
  investigation: InvestigationCase
): Promise<CritiqueResult> {
  const entityMap = new Map(investigation.entities.map((e) => [e.id, e.name]));

  const prompt = `Critically audit this investigative dataset for confirmation bias, duplicate-source inflation, unverified causal leaps, omissions, missing primary records, and unexamined alternative explanations.
QUESTION: ${investigation.question}
RELATIONSHIPS: ${JSON.stringify(
    investigation.edges.map((r) => ({
      from: entityMap.get(r.from) || r.from,
      rel: r.rel,
      to: entityMap.get(r.to) || r.to,
      status: r.st,
      evidenceLevel: r.evidenceLevel,
      sources: r.src.map((s) => ({ title: s.title, publisher: s.publisher, quote: s.quote })),
      counter: r.contra,
    }))
  )}
SQUEEZE THROUGH: ${JSON.stringify(investigation.squeeze)}
TIMELINE: ${JSON.stringify(investigation.events)}
KILL CONDITIONS: ${JSON.stringify(investigation.killConditions)}
WORKING REPORT: ${investigation.report}`;

  const routed = await routeAiCall<any>({
    taskType: 'critique',
    complexity: 'complex',
    prompt,
    systemInstruction:
      'You are an adversarial fact-checking editor. Expose weak links, unverified inferences, and falsification tests rigorously.',
    requiresJson: true,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        issues: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              severity: { type: Type.STRING },
              issue: { type: Type.STRING },
              test: { type: Type.STRING },
            },
            required: ['severity', 'issue', 'test'],
          },
        },
      },
      required: ['summary', 'issues'],
    },
  });

  const parsed = routed.data || {};
  return {
    generatedAt: new Date().toISOString(),
    summary: String(parsed.summary || ''),
    issues: Array.isArray(parsed.issues) ? parsed.issues : [],
  };
}

export async function mapGlobalInterests(
  _aiClient: GoogleGenAI | null,
  investigation: InvestigationCase
): Promise<GlobalInterestMap> {
  if (
    !investigation.docs.length &&
    !investigation.edges.length &&
    !investigation.squeeze.length &&
    !investigation.events.length
  ) {
    throw new Error('Add sources, relationships, or events before mapping regional interests.');
  }

  const entityMap = new Map(investigation.entities.map((e) => [e.id, e.name]));
  const payload = {
    title: investigation.title,
    question: investigation.question,
    sources: investigation.docs.slice(0, 24).map((d) => ({
      id: d.id,
      title: d.title,
      provider: d.provider,
      date: d.date,
      excerpt: d.text.slice(0, 1400),
    })),
    relationships: investigation.edges.map((e) => ({
      from: entityMap.get(e.from) || e.from,
      relation: e.rel,
      to: entityMap.get(e.to) || e.to,
      status: e.st,
      evidenceLevel: e.evidenceLevel,
      quotes: e.src.map((s) => s.quote).slice(0, 2),
    })),
    timeline: investigation.events.slice(0, 20),
    squeezeThrough: investigation.squeeze.slice(0, 12),
  };

  const prompt = `Map the geographic regions of the world where the investigated actors and interests operated, and specify exactly what those interests were, strictly grounded in the dossier below.

RULES:
- Only include regions and interests documented or explicitly referenced in the provided sources, relationships, timeline, or Squeeze Through traces.
- Provide accurate geographic coordinates (lat: -90..90, lng: -180..180) for each city/country/region where operations, lobbying, contracts, funding, regulatory filings, or media campaigns occurred.
- sector MUST be one of: financial, lobbying, regulatory, contracting, advisory, media_narrative, political.
- evidenceLevel MUST be 1-7 following SCAV levels (1=Association, 2=Documented relationship, 3=Repeated interaction, 4=Institutional/financial mechanism, 5=Policy/operational influence, 6=Direct coordination, 7=Direct intended outcome).
- Include sourceIds (matching the provided doc id values where applicable) and short supporting verbatim quotes.
- Identify cross-region connections (fromRegionId -> toRegionId) only where a documented flow, contract, delegation, or institutional link exists.

DOSSIER DATA:
${JSON.stringify(payload, null, 2)}`;

  const routed = await routeAiCall<any>({
    taskType: 'globe',
    complexity: 'moderate',
    prompt,
    thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
    systemInstruction:
      'You are an impartial geospatial intelligence analyst. Map strictly verifiable geographic footprints and documented interests without speculation.',
    requiresJson: true,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        regions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              regionName: { type: Type.STRING },
              country: { type: Type.STRING },
              lat: { type: Type.NUMBER },
              lng: { type: Type.NUMBER },
              actorName: { type: Type.STRING },
              interestTitle: { type: Type.STRING },
              sector: { type: Type.STRING },
              operationSummary: { type: Type.STRING },
              evidenceLevel: { type: Type.INTEGER },
              sourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              sourceQuotes: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'id',
              'regionName',
              'country',
              'lat',
              'lng',
              'actorName',
              'interestTitle',
              'sector',
              'operationSummary',
              'evidenceLevel',
              'sourceIds',
              'sourceQuotes',
            ],
          },
        },
        connections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              fromRegionId: { type: Type.STRING },
              toRegionId: { type: Type.STRING },
              mechanism: { type: Type.STRING },
              evidenceLevel: { type: Type.INTEGER },
            },
            required: ['fromRegionId', 'toRegionId', 'mechanism', 'evidenceLevel'],
          },
        },
      },
      required: ['summary', 'regions', 'connections'],
    },
  });

  const parsed = routed.data || {};
  const validSectors = new Set([
    'financial',
    'lobbying',
    'regulatory',
    'contracting',
    'advisory',
    'media_narrative',
    'political',
  ]);
  const regions = (Array.isArray(parsed.regions) ? parsed.regions : []).map(
    (r: any, idx: number) => ({
      id: String(r.id || `reg_${idx + 1}`),
      regionName: String(r.regionName || 'Unknown Region'),
      country: String(r.country || 'Unknown'),
      lat: Math.max(-85, Math.min(85, Number(r.lat) || 0)),
      lng: Math.max(-180, Math.min(180, Number(r.lng) || 0)),
      actorName: String(r.actorName || 'Unspecified Actor'),
      interestTitle: String(r.interestTitle || 'Documented Interest'),
      sector: validSectors.has(r.sector) ? r.sector : 'advisory',
      operationSummary: String(r.operationSummary || ''),
      evidenceLevel: Math.max(1, Math.min(7, Number(r.evidenceLevel) || 2)) as
        | 1
        | 2
        | 3
        | 4
        | 5
        | 6
        | 7,
      sourceIds: Array.isArray(r.sourceIds) ? r.sourceIds.map(String) : [],
      sourceQuotes: Array.isArray(r.sourceQuotes) ? r.sourceQuotes.map(String) : [],
    })
  );
  const regionIdSet = new Set(regions.map((r: any) => r.id));
  const connections = (Array.isArray(parsed.connections) ? parsed.connections : [])
    .filter(
      (c: any) =>
        regionIdSet.has(String(c.fromRegionId)) &&
        regionIdSet.has(String(c.toRegionId)) &&
        String(c.fromRegionId) !== String(c.toRegionId)
    )
    .map((c: any) => ({
      fromRegionId: String(c.fromRegionId),
      toRegionId: String(c.toRegionId),
      mechanism: String(c.mechanism || 'Documented cross-regional link'),
      evidenceLevel: Math.max(1, Math.min(7, Number(c.evidenceLevel) || 2)) as
        | 1
        | 2
        | 3
        | 4
        | 5
        | 6
        | 7,
    }));

  return {
    generatedAt: new Date().toISOString(),
    summary: String(parsed.summary || ''),
    regions,
    connections,
  };
}
