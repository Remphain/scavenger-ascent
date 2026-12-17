import type {
  AnalysisEngineMode,
  ComparativeClusterSummary,
  CorpusAnalysis,
  CorpusBalanceMetrics,
  Edge,
  InvestigationCase,
  NarrativeCluster,
  NlpMetrics,
  OmissionCell,
  OmissionHighlight,
  OmissionMatrixRow,
  RelationshipType,
  SourceCategory,
  SourceDoc,
  StructuredReport,
  ToneClassification,
  ToneProfile,
} from '../src/types/investigation.ts';
import {
  ALLOWED_RELATIONSHIPS,
  GENERIC_ENDPOINTS,
  RELATION_CUES,
  computeGrade,
  extractDeterministicEdges,
  norm,
  validateExtractionCandidate,
} from '../src/lib/scav.ts';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'as', 'is', 'was', 'were', 'are', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'must', 'shall', 'can', 'this', 'that', 'these',
  'those', 'it', 'its', 'they', 'their', 'them', 'he', 'his', 'him', 'she',
  'her', 'hers', 'we', 'our', 'us', 'you', 'your', 'not', 'no', 'nor', 'so',
  'than', 'too', 'very', 'just', 'into', 'over', 'after', 'before', 'between',
  'under', 'above', 'during', 'through', 'about', 'against', 'all', 'any',
  'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'only',
  'own', 'same', 'then', 'there', 'here', 'when', 'where', 'why', 'how',
  'which', 'who', 'whom', 'whose', 'what', 'while', 'also', 'however',
  'because', 'although', 'since', 'until', 'unless', 'per', 'via',
]);

const POSITIVE_LEXICON = new Set([
  'transparent', 'transparency', 'compliant', 'compliance', 'competitive',
  'open', 'verified', 'verifiable', 'independent', 'impartial', 'fair',
  'equitable', 'accountable', 'accountability', 'approved', 'lawful',
  'legitimate', 'accurate', 'confirmed', 'documented', 'effective',
  'beneficial', 'progress', 'reform', 'integrity', 'ethic', 'ethical',
  'recused', 'disclosed', 'disclosure', 'objective', 'balanced', 'rigorous',
  'honest', 'credible', 'reliable', 'publicly', 'protect', 'protected',
  'safeguard', 'resolved', 'strengthen', 'strengthened', 'support',
]);

const NEGATIVE_LEXICON = new Set([
  'corrupt', 'corruption', 'fraud', 'fraudulent', 'illegal', 'unlawful',
  'secret', 'secretive', 'coverup', 'collusion', 'rigged', 'biased', 'bias',
  'manipulated', 'manipulation', 'distort', 'distortion', 'ban', 'banned',
  'boycott', 'boycotted', 'censorship', 'censored', 'suppressed', 'suppression',
  'failure', 'failed', 'breach', 'violation', 'violated', 'conflict', 'scandal',
  'abuse', 'abused', 'crony', 'cronyism', 'unethical', 'misconduct', 'hostile',
  'threat', 'damage', 'harm', 'harmful', 'irregular', 'improper', 'omitted',
  'concealed', 'hidden', 'opaque', 'misleading', 'false', 'fabricated',
  'unverified', 'reckless', 'alarming', 'crisis', 'contested', 'disputed',
  'retaliation', 'intimidation', 'penalty', 'sanction', 'punitive',
]);

const SUBJECTIVE_LEXICON = new Set([
  'clearly', 'obviously', 'undeniably', 'shocking', 'outrageous', 'alarming',
  'troubling', 'disturbing', 'remarkable', 'unprecedented', 'massive',
  'sweeping', 'blatant', 'glaring', 'egregious', 'dangerous', 'reckless',
  'heroic', 'landmark', 'historic', 'urgent', 'catastrophic', 'disastrous',
  'corrupt', 'sinister', 'brazen', 'secretive', 'shadowy', 'questionable',
  'suspicious', 'dubious', 'unfair', 'unjust', 'wrong', 'terrible', 'great',
  'best', 'worst', 'must', 'deserve', 'demands', 'exposed', 'slammed',
  'blasted', 'condemned', 'hailed', 'praised',
]);

const HEDGING_TERMS = [
  'may', 'might', 'could', 'appears', 'appear', 'seem', 'seems', 'suggests',
  'suggest', 'alleged', 'allegedly', 'reportedly', 'purported', 'purportedly',
  'claimed', 'claims', 'unconfirmed', 'potentially', 'possibly', 'likely',
  'unlikely', 'estimated', 'roughly', 'approximately', 'around',
];

const CERTAINTY_TERMS = [
  'confirmed', 'confirms', 'verified', 'verifies', 'explicitly', 'proves',
  'proved', 'proven', 'undeniably', 'conclusively', 'definitely', 'certainly',
  'always', 'never', 'established', 'demonstrated', 'recorded', 'mandated',
];

const ATTRIBUTION_REGEX =
  /\b(according to|stated|said|told|reported|confirmed|declared|testified|noted|filed|minutes|register|disclosure|record|records|filing|data|study|report|court|committee)\b/i;

const LOADED_PHRASES = [
  'sole-source',
  'closed-door',
  'secret deal',
  'backroom',
  'cover-up',
  'cover up',
  'smokescreen',
  'witch hunt',
  'weaponized',
  'slammed',
  'blasted',
  'bombshell',
  'chronically flawed',
  'blatant conflict',
  'brazen',
  'shadowy',
  'puppet',
  'rigged',
  'cronyism',
  'collusion',
  'coordinated campaign',
  'silenced',
  'gag order',
  'blacklisted',
  'chilling effect',
  'smoking gun',
  'whitewash',
];

const NEGATION_WORDS = new Set([
  'not', 'no', 'never', 'neither', 'nor', 'without', 'denies', 'denied',
  'deny', 'lacks', 'lacked', 'lack', 'absent', 'none', 'nothing',
]);

const INTENSIFIER_WORDS = new Set([
  'very', 'highly', 'deeply', 'sharply', 'strongly', 'extremely', 'grossly',
  'severely', 'widely', 'heavily', 'fully', 'completely',
]);

export function splitSentences(text: string): string[] {
  const cleaned = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const raw = cleaned.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(\[])/);
  return raw.map((s) => s.trim()).filter((s) => s.length >= 12);
}

export function tokenize(text: string, removeStopWords = true): string[] {
  const tokens = String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9#-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (!removeStopWords) return tokens;
  return tokens.filter((t) => !STOP_WORDS.has(t) && !/^\d+$/.test(t));
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export interface DocumentNlpResult {
  tone: ToneClassification;
  emotionalValence: number;
  certaintyLevel: 'measured' | 'assertive' | 'speculative';
  loadedTerms: string[];
  statedPremise: string;
  notableOmissions: string[];
  framingSummary: string;
  nlpMetrics: NlpMetrics;
}

export function analyzeDocumentNlp(
  doc: Pick<SourceDoc, 'title' | 'text' | 'category' | 'provider'>,
  engineMode: AnalysisEngineMode = 'statistical_nlp'
): DocumentNlpResult {
  const fullText = `${doc.title || ''}. ${doc.text || ''}`.trim();
  const sentences = splitSentences(doc.text || doc.title || '');
  const allTokens = tokenize(fullText, false);
  const contentTokens = tokenize(fullText, true);

  // Negation-windowed valence + subjectivity
  let valenceSum = 0;
  let sentimentHits = 0;
  let subjectiveHits = 0;

  for (let i = 0; i < allTokens.length; i++) {
    const tok = allTokens[i];
    const prev1 = allTokens[i - 1] || '';
    const prev2 = allTokens[i - 2] || '';
    const negated = NEGATION_WORDS.has(prev1) || NEGATION_WORDS.has(prev2);
    const intensified = INTENSIFIER_WORDS.has(prev1);
    const mult = (negated ? -0.75 : 1) * (intensified ? 1.35 : 1);

    if (POSITIVE_LEXICON.has(tok)) {
      valenceSum += 1 * mult;
      sentimentHits += 1;
    } else if (NEGATIVE_LEXICON.has(tok)) {
      valenceSum -= 1 * mult;
      sentimentHits += 1;
    }

    if (SUBJECTIVE_LEXICON.has(tok)) {
      subjectiveHits += 1;
    }
  }

  // Loaded phrases scan
  const lowerFull = fullText.toLowerCase();
  const loadedSet = new Set<string>();
  for (const phrase of LOADED_PHRASES) {
    if (lowerFull.includes(phrase)) {
      loadedSet.add(phrase);
    }
  }
  for (const tok of allTokens) {
    if (
      SUBJECTIVE_LEXICON.has(tok) &&
      (NEGATIVE_LEXICON.has(tok) || ['shocking', 'outrageous', 'blatant', 'brazen', 'bombshell', 'slammed', 'blasted'].includes(tok))
    ) {
      loadedSet.add(tok);
    }
  }
  const loadedTerms = Array.from(loadedSet).slice(0, 10);

  // Attribution ratio
  const attributedCount = sentences.filter((s) => ATTRIBUTION_REGEX.test(s)).length;
  const attributionRatio = sentences.length ? attributedCount / sentences.length : 0;

  // Hedging & Certainty densities
  let hedgingCount = 0;
  let certaintyCount = 0;
  for (const tok of allTokens) {
    if (HEDGING_TERMS.includes(tok)) hedgingCount += 1;
    if (CERTAINTY_TERMS.includes(tok)) certaintyCount += 1;
  }
  const sentDenom = Math.max(1, sentences.length);
  const hedgingDensity = clamp(hedgingCount / sentDenom, 0, 1);
  const certaintyDensity = clamp(certaintyCount / sentDenom, 0, 1);

  const exclamations = (fullText.match(/!/g) || []).length;
  const rawValence =
    sentimentHits > 0
      ? valenceSum / Math.max(4, sentimentHits + loadedTerms.length * 0.6 + 1.5)
      : 0;
  const emotionalValence = round3(clamp(rawValence, -1, 1));

  // Subjectivity blends subjective words, loaded terms, exclamations, attenuated by procedural attribution
  const tokDenom = Math.max(12, allTokens.length);
  const rawSubj =
    (subjectiveHits * 2.2 + loadedTerms.length * 2.8 + exclamations * 1.5) / (tokDenom * 0.25) -
    attributionRatio * 0.12;
  const subjectivityScore = round3(clamp(rawSubj, 0, 1));

  // Certainty classification
  let certaintyLevel: 'measured' | 'assertive' | 'speculative' = 'measured';
  if (hedgingDensity >= 0.45 && certaintyDensity < 0.35) {
    certaintyLevel = 'speculative';
  } else if (certaintyDensity >= 0.4 || loadedTerms.length >= 2 || exclamations > 0) {
    certaintyLevel = 'assertive';
  }

  // Tone classification (prioritize primary/objective attribution and adversarial loaded rhetoric accurately)
  const hasAdversarialFraming =
    /\b(sole-source|closed-door|questions raised|alleged|accused|criticized|condemned|slammed|boycott|ban|censorship|silenced|cover-up|collusion)\b/i.test(
      fullText
    );
  let tone: ToneClassification = 'analytical';
  if (
    loadedTerms.length >= 3 ||
    (subjectivityScore >= 0.68 && Math.abs(emotionalValence) >= 0.45)
  ) {
    tone = 'sensationalist';
  } else if (
    (doc.category === 'primary_record' || doc.category === 'impartial_wire') &&
    subjectivityScore < 0.18 &&
    loadedTerms.length === 0 &&
    attributionRatio >= 0.45
  ) {
    tone = 'neutral_factual';
  } else if (
    emotionalValence <= -0.18 ||
    (loadedTerms.length >= 1 && (negativeDominates(allTokens) || hasAdversarialFraming))
  ) {
    tone = 'adversarial';
  } else if (subjectivityScore >= 0.38 || emotionalValence >= 0.35) {
    tone = 'advocacy';
  } else if (attributionRatio >= 0.45 && subjectivityScore < 0.2) {
    tone = 'neutral_factual';
  } else {
    tone = 'analytical';
  }

  // Top keywords via term frequency
  const tf = new Map<string, number>();
  for (const t of contentTokens) {
    tf.set(t, (tf.get(t) || 0) + 1);
  }
  const topKeywords = Array.from(tf.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([w]) => w);

  // Stated premise: most informative opening or highest-keyword sentence
  const statedPremise = pickCoreSentence(sentences, topKeywords) || doc.title;

  // Heuristic document-level notable omissions
  const notableOmissions: string[] = [];
  if (!/\b(19|20)\d{2}\b/.test(fullText)) {
    notableOmissions.push('Lacks explicit calendar year dates for chronological verification.');
  }
  if (!/[$€£¥%]|\b\d+(?:\.\d+)?\s*(million|billion|percent|days)\b/i.test(fullText)) {
    notableOmissions.push('Contains no quantitative figures, monetary values, or duration benchmarks.');
  }
  if (attributionRatio < 0.35) {
    notableOmissions.push('Limited explicit primary-record or named-source attribution across claims.');
  }
  if (
    !/\b(however|although|denied|disputed|conversely|in contrast|meanwhile|nevertheless|recused)\b/i.test(
      fullText
    )
  ) {
    notableOmissions.push('Does not acknowledge competing accounts or counter-arguments.');
  }

  const framingSummary = `NLP telemetry classifies this ${doc.category.replace(
    '_',
    ' '
  )} source as ${tone.replace('_', ' ')} (valence ${
    emotionalValence >= 0 ? '+' : ''
  }${emotionalValence.toFixed(2)}, subjectivity ${(subjectivityScore * 100).toFixed(
    0
  )}%, attribution ${(attributionRatio * 100).toFixed(0)}%).`;

  return {
    tone,
    emotionalValence,
    certaintyLevel,
    loadedTerms,
    statedPremise,
    notableOmissions,
    framingSummary,
    nlpMetrics: {
      wordCount: allTokens.length,
      sentenceCount: sentences.length,
      subjectivityScore,
      attributionRatio: round3(attributionRatio),
      hedgingDensity: round3(hedgingDensity),
      certaintyDensity: round3(certaintyDensity),
      loadedRhetoricCount: loadedTerms.length,
      topKeywords,
      engineMode,
    },
  };
}

function negativeDominates(tokens: string[]): boolean {
  let pos = 0;
  let neg = 0;
  for (const t of tokens) {
    if (POSITIVE_LEXICON.has(t)) pos += 1;
    if (NEGATIVE_LEXICON.has(t)) neg += 1;
  }
  return neg > pos;
}

function pickCoreSentence(sentences: string[], keywords: string[]): string {
  if (!sentences.length) return '';
  let best = sentences[0];
  let bestScore = -1;
  for (let i = 0; i < Math.min(sentences.length, 10); i++) {
    const s = sentences[i];
    const lower = s.toLowerCase();
    let score = i === 0 ? 1.5 : 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) score += 1;
    }
    if (s.length >= 60 && s.length <= 240) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

// Statistical quote-verified entity & relationship extraction (no invented quotes)
export function extractStatisticalDocumentIntelligence(doc: SourceDoc): {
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
} {
  const nlp = analyzeDocumentNlp(doc, 'statistical_nlp');
  const sentences = splitSentences(doc.text || '');

  // Extract capitalized multi-word named entities
  const entityCounts = new Map<string, number>();
  const entityPattern = /\b([A-Z][a-zA-Z0-9&'-]+(?:\s+(?:of|for|and|on|the|[A-Z][a-zA-Z0-9&'-]+)){0,4})\b/g;
  for (const s of sentences) {
    let m: RegExpExecArray | null;
    while ((m = entityPattern.exec(s)) !== null) {
      const candidate = m[1].trim();
      const words = candidate.split(/\s+/);
      if (words.length < 2 && candidate.length < 5) continue;
      if (/^(However|During|Meanwhile|Although|According|January|February|March|April|May|June|July|August|September|October|November|December|Tender|Monday|Tuesday|Wednesday|Thursday|Friday)\b/.test(candidate)) {
        continue;
      }
      if (GENERIC_ENDPOINTS.has(norm(candidate))) continue;
      entityCounts.set(candidate, (entityCounts.get(candidate) || 0) + 1);
    }
  }

  const entities = Array.from(entityCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([name]) => ({
      name,
      type: inferEntityType(name),
      aliases: [] as string[],
    }));

  const edges: Array<{
    from: string;
    to: string;
    relation: string;
    quote: string;
    date: string | null;
    confidence: number;
    evidenceLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  }> = [];

  const seenEdge = new Set<string>();
  const entityNames = entities.map((e) => e.name);

  for (const s of sentences) {
    if (s.length < 50) continue;
    const ns = norm(s);
    const present = entityNames.filter((name) => ns.includes(norm(name)));
    if (present.length < 2) continue;

    for (const rel of ALLOWED_RELATIONSHIPS) {
      const cue = RELATION_CUES[rel as RelationshipType];
      if (!cue || !cue.test(ns)) continue;
      const from = present[0];
      const to = present[1];
      const key = `${norm(from)}|${rel}|${norm(to)}`;
      if (seenEdge.has(key)) continue;

      const check = validateExtractionCandidate({ from, to, relation: rel, quote: s }, doc.text);
      if (!check.valid) continue;

      seenEdge.add(key);
      const dateMatch = s.match(/\b((?:19|20)\d{2}(?:-\d{2}-\d{2})?)\b/);
      edges.push({
        from,
        to,
        relation: rel,
        quote: s,
        date: dateMatch ? dateMatch[1] : doc.date || null,
        confidence: doc.category === 'primary_record' ? 0.78 : 0.62,
        evidenceLevel: rel === 'contracted' || rel === 'funded' || rel === 'lobbied' ? 4 : 2,
      });
      break;
    }
  }

  for (const det of extractDeterministicEdges(doc.text)) {
    const key = `${norm(det.from)}|${det.relation}|${norm(det.to)}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);
    if (!entities.some((e) => norm(e.name) === norm(det.from))) {
      entities.push({ name: det.from, type: inferEntityType(det.from), aliases: [] });
    }
    if (!entities.some((e) => norm(e.name) === norm(det.to))) {
      entities.push({ name: det.to, type: inferEntityType(det.to), aliases: [] });
    }
    edges.push({
      from: det.from,
      to: det.to,
      relation: det.relation,
      quote: det.quote,
      date: det.date || doc.date || null,
      confidence: doc.category === 'primary_record' ? 0.8 : det.confidence,
      evidenceLevel: det.relation === 'contracted' || det.relation === 'funded' || det.relation === 'lobbied' ? 4 : 2,
    });
  }

  return {
    entities,
    edges,
    toneProfile: {
      tone: nlp.tone,
      emotionalValence: nlp.emotionalValence,
      certaintyLevel: nlp.certaintyLevel,
      loadedTerms: nlp.loadedTerms,
      statedPremise: nlp.statedPremise,
      notableOmissions: nlp.notableOmissions,
      framingSummary: nlp.framingSummary,
      analyzedAt: new Date().toISOString(),
      nlpMetrics: nlp.nlpMetrics,
    },
  };
}

function inferEntityType(
  name: string
): 'person' | 'organisation' | 'government' | 'company' | 'place' | 'other' {
  const l = name.toLowerCase();
  if (/(authority|ministry|department|register|commission|senate|court|government|federal|municipal|office)/.test(l)) {
    return 'government';
  }
  if (/(inc|corp|ltd|llc|analytics|technologies|group|bank|partners|capital|company)/.test(l)) {
    return 'company';
  }
  if (/(forum|board|foundation|institute|association|union|council|committee|university|society)/.test(l)) {
    return 'organisation';
  }
  const words = name.split(/\s+/);
  if (words.length === 2 && !/\d/.test(name)) {
    return 'person';
  }
  return 'other';
}

// =========================================================================
// TF-IDF VECTORIZATION, COSINE CLUSTERING & CROSS-CORPUS OMISSION MATRIX
// =========================================================================

interface VectorizedDoc {
  doc: SourceDoc;
  nlp: DocumentNlpResult;
  tokens: string[];
  tfidf: Map<string, number>;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [, v] of a) normA += v * v;
  for (const [, v] of b) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const [k, v] of smaller) {
    const bv = larger.get(k);
    if (bv) dot += v * bv;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function buildTfIdfVectors(docs: SourceDoc[]): VectorizedDoc[] {
  const analyzed = docs.map((doc) => {
    const nlp = doc.toneProfile?.nlpMetrics
      ? {
          tone: doc.toneProfile.tone,
          emotionalValence: doc.toneProfile.emotionalValence,
          certaintyLevel: doc.toneProfile.certaintyLevel,
          loadedTerms: doc.toneProfile.loadedTerms,
          statedPremise: doc.toneProfile.statedPremise,
          notableOmissions: doc.toneProfile.notableOmissions,
          framingSummary: doc.toneProfile.framingSummary,
          nlpMetrics: doc.toneProfile.nlpMetrics,
        }
      : analyzeDocumentNlp(doc, 'statistical_nlp');
    const tokens = tokenize(`${doc.title} ${doc.text}`, true);
    return { doc, nlp, tokens };
  });

  const df = new Map<string, number>();
  for (const item of analyzed) {
    const unique = new Set(item.tokens);
    for (const t of unique) {
      df.set(t, (df.get(t) || 0) + 1);
    }
  }

  const N = Math.max(1, analyzed.length);
  return analyzed.map((item) => {
    const tf = new Map<string, number>();
    for (const t of item.tokens) tf.set(t, (tf.get(t) || 0) + 1);
    const tfidf = new Map<string, number>();
    const total = Math.max(1, item.tokens.length);
    for (const [term, count] of tf) {
      const idf = Math.log((N + 1) / ((df.get(term) || 0) + 1)) + 1;
      tfidf.set(term, (count / total) * idf);
    }
    return { ...item, tfidf };
  });
}

function framingSimilarity(a: VectorizedDoc, b: VectorizedDoc): number {
  const lex = cosineSimilarity(a.tfidf, b.tfidf);
  const valSim = 1 - Math.min(1, Math.abs(a.nlp.emotionalValence - b.nlp.emotionalValence));
  const subjSim =
    1 -
    Math.min(
      1,
      Math.abs(a.nlp.nlpMetrics.subjectivityScore - b.nlp.nlpMetrics.subjectivityScore)
    );
  const toneBonus = a.nlp.tone === b.nlp.tone ? 1 : 0;
  const catBonus = a.doc.category === b.doc.category ? 0.8 : 0;
  const framing = 0.35 * valSim + 0.25 * subjSim + 0.25 * toneBonus + 0.15 * catBonus;
  return 0.45 * lex + 0.55 * framing;
}

function dominantToneOf(items: VectorizedDoc[]): ToneClassification {
  const counts = new Map<ToneClassification, number>();
  for (const item of items) {
    counts.set(item.nlp.tone, (counts.get(item.nlp.tone) || 0) + 1);
  }
  let best: ToneClassification = items[0]?.nlp.tone || 'analytical';
  let max = -1;
  for (const [tone, c] of counts) {
    if (c > max) {
      max = c;
      best = tone;
    }
  }
  return best;
}

function topClusterTerms(items: VectorizedDoc[], limit = 6): string[] {
  const agg = new Map<string, number>();
  for (const item of items) {
    for (const [term, weight] of item.tfidf) {
      agg.set(term, (agg.get(term) || 0) + weight);
    }
  }
  return Array.from(agg.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([t]) => t);
}

function clusterCohesion(items: VectorizedDoc[]): number {
  if (items.length <= 1) return 1;
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      sum += framingSimilarity(items[i], items[j]);
      pairs += 1;
    }
  }
  return pairs ? round3(sum / pairs) : 1;
}

function buildClusterLabel(
  tone: ToneClassification,
  categories: SourceCategory[],
  terms: string[]
): string {
  const catReadable: Record<SourceCategory, string> = {
    primary_record: 'Primary Documentary Records',
    impartial_wire: 'Wire & Public Reporting',
    public_broadcaster: 'Public Broadcaster Coverage',
    academic: 'Academic & Peer-Reviewed',
    institutional: 'Institutional Briefings',
    media_reporting: 'Media & Investigative Framing',
    manual: 'Submitted Archive Records',
  };
  const primaryCat = categories[0] ? catReadable[categories[0]] : 'Source Group';
  const toneReadable: Record<ToneClassification, string> = {
    neutral_factual: 'Procedural / Factual',
    analytical: 'Analytical',
    advocacy: 'Advocacy-Oriented',
    adversarial: 'Critical / Adversarial',
    sensationalist: 'High-Rhetoric Framing',
  };
  const kw = terms.slice(0, 2).join(' · ');
  return kw
    ? `${toneReadable[tone]} — ${primaryCat} (${kw})`
    : `${toneReadable[tone]} — ${primaryCat}`;
}

export function computeCorpusBalanceMetrics(docs: VectorizedDoc[]): CorpusBalanceMetrics {
  if (!docs.length) {
    return {
      valenceSpread: 0,
      meanValence: 0,
      meanSubjectivity: 0,
      toneDiversityCount: 0,
      categoryDiversityCount: 0,
      primaryRecordShare: 0,
      balanceVerdict: 'Insufficient documents to evaluate corpus balance.',
    };
  }
  const valences = docs.map((d) => d.nlp.emotionalValence);
  const subjs = docs.map((d) => d.nlp.nlpMetrics.subjectivityScore);
  const tones = new Set(docs.map((d) => d.nlp.tone));
  const cats = new Set(docs.map((d) => d.doc.category));
  const primaryCount = docs.filter(
    (d) => d.doc.category === 'primary_record' || d.doc.category === 'academic'
  ).length;
  const valenceSpread = round3(Math.max(...valences) - Math.min(...valences));
  const meanValence = round3(valences.reduce((a, b) => a + b, 0) / valences.length);
  const meanSubjectivity = round3(subjs.reduce((a, b) => a + b, 0) / subjs.length);
  const primaryRecordShare = round3(primaryCount / docs.length);

  let balanceVerdict = 'Balanced multi-perspective corpus with primary corroboration.';
  if (docs.length < 2) {
    balanceVerdict = 'Single-source corpus; ingest additional independent sources for comparison.';
  } else if (primaryCount === 0) {
    balanceVerdict =
      'Secondary-heavy corpus: lacks primary statutory, regulatory, or academic baseline records.';
  } else if (tones.size === 1 && docs.length >= 3) {
    balanceVerdict =
      'Uniform framing risk: all sources share the same rhetorical tone; seek contrasting accounts.';
  } else if (meanSubjectivity > 0.48 && primaryRecordShare < 0.34) {
    balanceVerdict =
      'Elevated rhetorical subjectivity relative to primary documentation; weight empirical anchors.';
  }

  return {
    valenceSpread,
    meanValence,
    meanSubjectivity,
    toneDiversityCount: tones.size,
    categoryDiversityCount: cats.size,
    primaryRecordShare,
    balanceVerdict,
  };
}

function extractBaselineAnchors(
  vectors: VectorizedDoc[],
  edges: Edge[],
  entityNames: Map<string, string>
): Array<{ factId: string; baselineFact: string; sourceBasis: string; keyTokens: string[] }> {
  const anchors: Array<{
    factId: string;
    baselineFact: string;
    sourceBasis: string;
    keyTokens: string[];
  }> = [];
  const seen = new Set<string>();

  // 1. Prioritize verified or primary-backed relationships
  for (const edge of edges.slice(0, 4)) {
    const from = entityNames.get(edge.from) || edge.from;
    const to = entityNames.get(edge.to) || edge.to;
    const relLabel = String(edge.rel || (edge as any).relation || 'related_to').replace(/_/g, ' ');
    const label = `${from} ${relLabel} ${to}${
      edge.src?.[0]?.quote ? ` — "${edge.src[0].quote.slice(0, 140)}"` : ''
    }`;
    const k = norm(label).slice(0, 60);
    if (!seen.has(k)) {
      seen.add(k);
      anchors.push({
        factId: `anchor_edge_${anchors.length + 1}`,
        baselineFact: label,
        sourceBasis: edge.src[0]?.publisher || 'Workspace Relationship Ledger',
        keyTokens: tokenize(`${from} ${to} ${edge.src[0]?.quote || ''}`, true).slice(0, 8),
      });
    }
  }

  // 2. Extract high-specificity factual sentences (dates, tenders, numbers, explicit disclosures/recusals)
  const sortedVectors = [...vectors].sort((a, b) => {
    const aPri = a.doc.category === 'primary_record' || a.doc.category === 'academic' ? 2 : 0;
    const bPri = b.doc.category === 'primary_record' || b.doc.category === 'academic' ? 2 : 0;
    return bPri - aPri || b.nlp.nlpMetrics.attributionRatio - a.nlp.nlpMetrics.attributionRatio;
  });

  for (const v of sortedVectors) {
    const sentences = splitSentences(v.doc.text);
    for (const s of sentences) {
      if (anchors.length >= 7) break;
      const hasSpecifics =
        /\b(19|20)\d{2}\b|#[\w-]+|\$\d+|\b\d+\s*(days|percent|submissions|million|billion)\b|\b(recused|open competitive|no financial|filed|disclosed|enacted|passed|amended)\b/i.test(
          s
        );
      if (!hasSpecifics || s.length < 45) continue;
      const key = norm(s).slice(0, 55);
      if (seen.has(key)) continue;
      seen.add(key);
      anchors.push({
        factId: `anchor_doc_${anchors.length + 1}`,
        baselineFact: s.length > 210 ? s.slice(0, 207) + '…' : s,
        sourceBasis: `${v.doc.title} (${v.doc.provider})`,
        keyTokens: tokenize(s, true).slice(0, 8),
      });
    }
  }

  return anchors.slice(0, 7);
}

function classifyClusterCoverage(
  anchor: { baselineFact: string; keyTokens: string[] },
  clusterDocs: VectorizedDoc[]
): { status: OmissionCell['status']; note: string } {
  let maxOverlap = 0;
  let bestDoc: VectorizedDoc | null = null;
  let contestedFound = false;

  const anchorHasNegation = /\b(no|not|recused|without|competitive|never)\b/i.test(
    anchor.baselineFact
  );

  for (const d of clusterDocs) {
    const docTokenSet = new Set(d.tokens);
    let hits = 0;
    for (const kt of anchor.keyTokens) {
      if (docTokenSet.has(kt)) hits += 1;
    }
    const overlap = anchor.keyTokens.length ? hits / anchor.keyTokens.length : 0;
    if (overlap > maxOverlap) {
      maxOverlap = overlap;
      bestDoc = d;
    }
    if (
      overlap >= 0.35 &&
      !anchorHasNegation &&
      /\b(however|claimed|disputed|denied|sole-source|closed-door|contrary)\b/i.test(d.doc.text)
    ) {
      contestedFound = true;
    }
  }

  if (maxOverlap >= 0.55) {
    return {
      status: contestedFound ? 'contested' : 'included',
      note: bestDoc
        ? `${contestedFound ? 'Referenced alongside competing framing' : 'Directly documented'} in "${bestDoc.doc.title.slice(0, 60)}"`
        : 'Documented in cluster.',
    };
  }
  if (maxOverlap >= 0.25) {
    return {
      status: 'minimized',
      note: bestDoc
        ? `Partially referenced (${Math.round(maxOverlap * 100)}% lexical overlap) without full procedural context.`
        : 'Partially mentioned.',
    };
  }
  return {
    status: 'omitted',
    note: 'Absent from documents in this narrative cluster.',
  };
}

export function analyzeCorpusNlp(investigation: InvestigationCase): CorpusAnalysis {
  const docs = investigation.docs || [];
  if (!docs.length) {
    throw new Error('Collect at least one source before running narrative and omission analysis.');
  }

  const vectors = buildTfIdfVectors(docs);
  const entityNames = new Map((investigation.entities || []).map((e) => [e.id, e.name]));

  // Greedy centroid-based clustering combining lexical TF-IDF + framing similarity
  const groups: VectorizedDoc[][] = [];
  const SIMILARITY_THRESHOLD = 0.62;

  for (const vec of vectors) {
    let bestGroupIdx = -1;
    let bestSim = -1;
    for (let i = 0; i < groups.length; i++) {
      const rep = groups[i][0];
      // Prevent merging strongly opposing tones (e.g., neutral_factual vs adversarial/sensationalist)
      const toneIncompatible =
        (rep.nlp.tone === 'neutral_factual' &&
          (vec.nlp.tone === 'adversarial' || vec.nlp.tone === 'sensationalist')) ||
        (vec.nlp.tone === 'neutral_factual' &&
          (rep.nlp.tone === 'adversarial' || rep.nlp.tone === 'sensationalist'));
      if (toneIncompatible) continue;

      const avgSim =
        groups[i].reduce((sum, member) => sum + framingSimilarity(vec, member), 0) /
        groups[i].length;
      if (avgSim >= SIMILARITY_THRESHOLD && avgSim > bestSim) {
        bestSim = avgSim;
        bestGroupIdx = i;
      }
    }
    if (bestGroupIdx >= 0) {
      groups[bestGroupIdx].push(vec);
    } else {
      groups.push([vec]);
    }
  }

  const clusters: NarrativeCluster[] = groups.map((items, idx) => {
    const dominantTone = dominantToneOf(items);
    const categories = Array.from(new Set(items.map((x) => x.doc.category)));
    const repTerms = topClusterTerms(items, 6);
    const averageValence = round3(
      items.reduce((s, x) => s + x.nlp.emotionalValence, 0) / items.length
    );
    const subjectivityScore = round3(
      items.reduce((s, x) => s + x.nlp.nlpMetrics.subjectivityScore, 0) / items.length
    );
    const cohesionScore = clusterCohesion(items);

    const sharedOmissions = Array.from(
      new Set(items.flatMap((x) => x.nlp.notableOmissions))
    ).slice(0, 4);

    const keyClaims = items.map((x) => x.nlp.statedPremise).filter(Boolean).slice(0, 4);
    const loadedUnion = Array.from(new Set(items.flatMap((x) => x.nlp.loadedTerms))).slice(0, 5);
    const meanAttr = round3(
      items.reduce((s, x) => s + x.nlp.nlpMetrics.attributionRatio, 0) / items.length
    );

    return {
      id: `cluster_${idx + 1}`,
      label: buildClusterLabel(dominantTone, categories, repTerms),
      dominantTone,
      corePremise: keyClaims[0] || `Shared narrative centered on ${repTerms.slice(0, 3).join(', ')}.`,
      framingMechanism: `Mean attribution ${Math.round(meanAttr * 100)}%, subjectivity ${Math.round(
        subjectivityScore * 100
      )}%, emotional valence ${averageValence >= 0 ? '+' : ''}${averageValence.toFixed(2)}${
        loadedUnion.length ? `, rhetoric markers: ${loadedUnion.join(', ')}` : ', low emotive rhetoric'
      }.`,
      docIds: items.map((x) => x.doc.id),
      keyClaims,
      sharedOmissions,
      averageValence,
      subjectivityScore,
      cohesionScore,
      representativeTerms: repTerms,
      sourceCategories: categories,
    };
  });

  // Build cross-corpus omission matrix
  const anchors = extractBaselineAnchors(vectors, investigation.edges || [], entityNames);
  const omissionMatrix: OmissionMatrixRow[] = anchors.map((anchor, rowIdx) => {
    const coverage: OmissionCell[] = clusters.map((cl, clIdx) => {
      const cell = classifyClusterCoverage(anchor, groups[clIdx]);
      return {
        clusterId: cl.id,
        clusterLabel: cl.label,
        status: cell.status,
        note: cell.note,
      };
    });
    const omittedCount = coverage.filter((c) => c.status === 'omitted').length;
    const contestedCount = coverage.filter((c) => c.status === 'contested').length;
    const framingImpact =
      contestedCount > 0
        ? 'Directly contested across clusters; primary documentary check required before drawing conclusions.'
        : omittedCount > 0 && omittedCount < coverage.length
        ? `Selectively omitted by ${omittedCount} of ${coverage.length} narrative cluster(s), shifting perceived causal responsibility.`
        : omittedCount === coverage.length
        ? 'Unaddressed across clusters; represents a shared documentary blind spot.'
        : 'Consistently acknowledged across all narrative groups.';

    return {
      factId: anchor.factId || `fact_${rowIdx + 1}`,
      baselineFact: anchor.baselineFact,
      sourceBasis: anchor.sourceBasis,
      framingImpact,
      coverage,
    };
  });

  // Refine sharedOmissions using the omission matrix so each cluster explicitly lists matrix omissions
  for (const cl of clusters) {
    const omittedFacts = omissionMatrix
      .filter((row) => row.coverage.some((c) => c.clusterId === cl.id && c.status === 'omitted'))
      .map((row) => `Omits baseline fact: "${row.baselineFact.slice(0, 110)}"`);
    if (omittedFacts.length > 0) {
      cl.sharedOmissions = Array.from(new Set([...omittedFacts, ...cl.sharedOmissions])).slice(0, 5);
    }
  }

  // Association vs Coordination safeguard scanner
  const associationWarnings: CorpusAnalysis['associationWarnings'] = [];
  for (const edge of investigation.edges || []) {
    if (edge.evidenceLevel <= 2 && ['lobbied', 'funded', 'contracted'].includes(edge.rel) && edge.st === 'proposed') {
      associationWarnings.push({
        claim: `${entityNames.get(edge.from) || edge.from} -> ${edge.rel} -> ${
          entityNames.get(edge.to) || edge.to
        }`,
        reason:
          'Mechanism requires Level 4+ institutional documentation; avoid extrapolating coordination from early leads.',
        evidenceLevel: edge.evidenceLevel,
      });
    }
  }
  for (const v of vectors) {
    if (
      /\b(alongside|attended|same event|shared panel|workshop|fellow|fellowship)\b/i.test(
        v.doc.text
      ) &&
      /\b(sole-source|secret|collusion|coordinated)\b/i.test(v.doc.text)
    ) {
      associationWarnings.push({
        claim: v.doc.title,
        reason:
          'Text juxtaposes shared attendance or fellowship with stronger coordination claims; verify documented causal link separately.',
        evidenceLevel: 1,
      });
    }
  }

  const balanceMetrics = computeCorpusBalanceMetrics(vectors);
  const impartialitySummary = `Analyzed ${docs.length} source(s) into ${clusters.length} distinct narrative cluster(s). ${balanceMetrics.balanceVerdict} Tone diversity: ${balanceMetrics.toneDiversityCount} framing style(s); valence spread ${balanceMetrics.valenceSpread.toFixed(
    2
  )}; primary/academic share ${Math.round(balanceMetrics.primaryRecordShare * 100)}%.`;

  return {
    analyzedAt: new Date().toISOString(),
    docCount: docs.length,
    impartialitySummary,
    clusters,
    omissionMatrix,
    associationWarnings: associationWarnings.slice(0, 6),
    engineMode: 'statistical_nlp',
    balanceMetrics,
  };
}

export function buildComparativeClustersFromAnalysis(
  analysis: CorpusAnalysis | null | undefined
): ComparativeClusterSummary[] {
  if (!analysis) return [];
  return analysis.clusters.map((c) => ({
    clusterId: c.id,
    clusterLabel: c.label,
    dominantTone: c.dominantTone,
    sourceCount: c.docIds.length,
    averageValence: c.averageValence ?? 0,
    subjectivityScore: c.subjectivityScore ?? 0,
    framingSummary: c.framingMechanism,
    keyEmphasis: c.keyClaims.slice(0, 3),
    significantOmissions: c.sharedOmissions.slice(0, 3),
  }));
}

export function buildOmissionHighlightsFromAnalysis(
  analysis: CorpusAnalysis | null | undefined
): OmissionHighlight[] {
  if (!analysis) return [];
  return analysis.omissionMatrix
    .map((row) => ({
      baselineFact: row.baselineFact,
      omittedByClusters: row.coverage
        .filter((c) => c.status === 'omitted' || c.status === 'minimized')
        .map((c) => `${c.clusterLabel} (${c.status})`),
      includedByClusters: row.coverage
        .filter((c) => c.status === 'included')
        .map((c) => c.clusterLabel),
      editorialImpact: row.framingImpact,
    }))
    .slice(0, 6);
}

export function synthesizeComparativeReportFallback(
  investigation: InvestigationCase
): StructuredReport {
  const analysis = investigation.corpusAnalysis || (investigation.docs.length ? analyzeCorpusNlp(investigation) : null);
  const entityMap = new Map(investigation.entities.map((e) => [e.id, e.name]));

  const confirmedFindings = investigation.edges
    .filter((e) => e.st === 'approved' || (e.src.length > 0 && computeGrade(e) >= 4 && e.contra.every((c) => c.status !== 'contradicts')))
    .map((e) => ({
      finding: `${entityMap.get(e.from) || e.from} ${e.rel.replace(/_/g, ' ')} ${
        entityMap.get(e.to) || e.to
      }${e.src[0]?.quote ? ` ("${e.src[0].quote.slice(0, 140)}")` : ''}.`,
      sources: Array.from(new Set(e.src.map((s) => s.publisher || s.title))).slice(0, 4),
      evidenceLevel: e.evidenceLevel,
    }));

  const plausibleLeads = investigation.edges
    .filter((e) => e.st === 'proposed' && !confirmedFindings.some((cf) => cf.finding.includes(entityMap.get(e.from) || e.from)))
    .map((e) => ({
      lead: `${entityMap.get(e.from) || e.from} -> ${e.rel.replace(/_/g, ' ')} -> ${
        entityMap.get(e.to) || e.to
      }`,
      gap: e.primaryReviewed
        ? 'Requires corroboration from additional independent publication identities.'
        : 'Requires primary statutory/institutional document verification.',
      evidenceLevel: e.evidenceLevel,
    }));

  const unsupportedOrContradicted = investigation.edges
    .filter((e) => e.st === 'contested' || e.st === 'rejected' || e.contra.length > 0)
    .map((e) => ({
      claim: `${entityMap.get(e.from) || e.from} ${e.rel.replace(/_/g, ' ')} ${
        entityMap.get(e.to) || e.to
      }`,
      disposition:
        e.contra[0]?.reviewNote ||
        e.contra[0]?.note ||
        `Marked ${e.st}; counter-evidence requires adjudication.`,
    }));

  const comparativeClusters = buildComparativeClustersFromAnalysis(analysis);
  const omissionHighlights = buildOmissionHighlightsFromAnalysis(analysis);
  const balanceAssessment =
    analysis?.balanceMetrics?.balanceVerdict ||
    'Corpus balance assessment requires at least two analyzed sources.';

  const synthesisLines: string[] = [];
  if (comparativeClusters.length > 0) {
    synthesisLines.push(
      `Computational NLP grouped ${investigation.docs.length} ingested source(s) into ${comparativeClusters.length} distinct narrative cluster(s).`
    );
    for (const cc of comparativeClusters) {
      synthesisLines.push(
        `• ${cc.clusterLabel} (${cc.sourceCount} source(s), tone: ${cc.dominantTone.replace(
          '_',
          ' '
        )}, mean valence ${cc.averageValence >= 0 ? '+' : ''}${cc.averageValence.toFixed(
          2
        )}): Emphasizes "${cc.keyEmphasis[0] || cc.framingSummary}". Notable omissions: ${
          cc.significantOmissions.join('; ') || 'none detected'
        }.`
      );
    }
  } else {
    synthesisLines.push('No ingested sources have been clustered yet.');
  }

  const missingDocumentaryEvidence = [
    ...investigation.docs
      .flatMap((d) => d.toneProfile?.notableOmissions || [])
      .slice(0, 4),
  ];
  if (confirmedFindings.length === 0) {
    missingDocumentaryEvidence.unshift(
      'Primary signed records or independent corroboration needed to upgrade proposed links.'
    );
  }

  const topNextLeads = [
    ...(plausibleLeads.slice(0, 2).map((l) => `Verify lead: ${l.lead} (${l.gap})`)),
    'Cross-check all contested or minimized baseline facts in the Omission Matrix against primary filings.',
    'Review defined Kill Conditions before escalating any Level 1–2 association claim.',
  ].slice(0, 3);

  const verdictLabel =
    confirmedFindings.length > 0 && unsupportedOrContradicted.length === 0
      ? 'Documented Findings With Open Leads'
      : unsupportedOrContradicted.length > 0
      ? 'Mixed / Contested Evidence — Separate Verified Facts From Framing'
      : 'Provisional Assessment — Evidence Gathering In Progress';

  const executiveSummary = `Across ${investigation.docs.length} ingested document(s) and ${
    investigation.edges.length
  } extracted relationship(s) investigating "${
    investigation.question || investigation.title
  }", ${confirmedFindings.length} finding(s) meet verified threshold, ${
    plausibleLeads.length
  } remain unverified leads, and ${
    unsupportedOrContradicted.length
  } carry counter-evidence or contested framing. ${balanceAssessment}`;

  const markdown = [
    `# ${investigation.title}`,
    `**Verdict:** ${verdictLabel}  `,
    `**Engine Mode:** Statistical & Computational NLP`,
    '',
    '## Executive Summary',
    executiveSummary,
    '',
    '## 01. Confirmed Findings',
    confirmedFindings.length
      ? confirmedFindings.map((f) => `- **Level ${f.evidenceLevel}/7:** ${f.finding} *(Sources: ${f.sources.join(', ')})*`).join('\n')
      : '- No relationships currently meet verified confirmation threshold.',
    '',
    '## 02. Balanced Comparative Narrative & Omission Analysis',
    synthesisLines.join('\n'),
    '',
    ...(omissionHighlights.length
      ? [
          '### Key Omission Comparisons',
          ...omissionHighlights.map(
            (oh) =>
              `- **${oh.baselineFact}** — Included by: ${
                oh.includedByClusters.join(', ') || 'None'
              } | Omitted/Minimized by: ${
                oh.omittedByClusters.join(', ') || 'None'
              }. *Impact:* ${oh.editorialImpact}`
          ),
          '',
        ]
      : []),
    '## 03. Plausible Unverified Leads',
    plausibleLeads.length
      ? plausibleLeads.map((l) => `- **${l.lead}** (Level ${l.evidenceLevel}/7) — Gap: ${l.gap}`).join('\n')
      : '- None recorded.',
    '',
    '## 04. Unsupported or Contradicted Claims',
    unsupportedOrContradicted.length
      ? unsupportedOrContradicted.map((u) => `- **${u.claim}** — ${u.disposition}`).join('\n')
      : '- None flagged.',
    '',
    '## Missing Documentary Evidence',
    ...Array.from(new Set(missingDocumentaryEvidence)).map((m) => `- ${m}`),
    '',
    '## Priority Next Leads',
    ...topNextLeads.map((l, i) => `${i + 1}. ${l}`),
  ].join('\n');

  return {
    generatedAt: new Date().toISOString(),
    verdictLabel,
    executiveSummary,
    confirmedFindings,
    narrativeAndOmissionSynthesis: synthesisLines.join('\n'),
    comparativeClusters,
    omissionHighlights,
    balanceAssessment,
    engineMode: 'statistical_nlp',
    plausibleLeads,
    unsupportedOrContradicted,
    missingDocumentaryEvidence: Array.from(new Set(missingDocumentaryEvidence)).slice(0, 6),
    topNextLeads,
    markdown,
  };
}
