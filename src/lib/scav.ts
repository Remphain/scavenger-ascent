import type {
  Edge,
  RetrievalDepth,
  RelationshipType,
  SourceDoc,
  SupportingSource,
} from '../types/investigation.ts';

export const ALLOWED_RELATIONSHIPS: RelationshipType[] = [
  'employed_by',
  'director_of',
  'donated_to',
  'funded',
  'met_with',
  'board_member',
  'contracted',
  'lobbied',
  'advised',
  'owned',
  'member_of',
  'spoke_at',
];

export const RETRIEVAL_DEPTH_WEIGHT: Record<RetrievalDepth, number> = {
  full: 3,
  abstract: 2,
  snippet: 1,
  headline: 0,
};

export const EVIDENCE_LEVEL_DEFINITIONS: Array<{
  level: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  label: string;
  description: string;
}> = [
  {
    level: 1,
    label: 'Association',
    description: 'Two people or organisations share an event, institution, or professional environment.',
  },
  {
    level: 2,
    label: 'Documented relationship',
    description: 'A verified professional, financial, personal, or institutional relationship exists.',
  },
  {
    level: 3,
    label: 'Repeated interaction',
    description: 'Evidence of recurring meetings, cooperation, or communication.',
  },
  {
    level: 4,
    label: 'Institutional or financial mechanism',
    description: 'Funding, contracts, formal appointments, lobbying, or organisational support is documented.',
  },
  {
    level: 5,
    label: 'Policy or operational influence',
    description: 'Evidence connects the actor to a particular decision, intervention, or implementation mechanism.',
  },
  {
    level: 6,
    label: 'Direct coordination',
    description: 'Documents, communications, or testimony establish coordinated activity.',
  },
  {
    level: 7,
    label: 'Direct evidence of intended outcome',
    description: 'Primary evidence establishes that the relevant actors intended and pursued the specific outcome.',
  },
];

export const GENERIC_ENDPOINTS = new Set([
  'industry',
  'food industry',
  'studies',
  'study',
  'research',
  'scientists',
  'researchers',
  'government',
  'officials',
  'companies',
  'experts',
  'policymakers',
  'policymaking committees',
  'journals',
  'media',
  'lobby',
  'lobbyists',
  'donors',
  'politicians',
]);

export const RELATION_CUES: Record<RelationshipType, RegExp> = {
  donated_to: /donat|contribut|gave|gift/,
  funded: /fund|financ|grant|bankroll|paid for|sponsor|endow|backed/,
  met_with: /\bmet\b|meeting|meet with|talks with|sat down|call with|spoke with|encounter/,
  lobbied: /lobb|petition|advocated/,
  employed_by: /employ|works? for|worked for|works? at|worked at|hired|staff|joined|serves? as|served as|ceo|editor|journalist/,
  director_of: /director|chair|head of|ceo|president|founder|co-founder/,
  board_member: /board|trustee|director/,
  contracted: /contract|retain|hired|awarded|client|engaged|registered|principal|agent|model/,
  advised: /advis|counsel|consult|mentor/,
  owned: /\bown|acquir|stake|shareholder|bought|purchas/,
  member_of: /member|joined|belongs|affiliat|fellow|associat/,
  spoke_at: /spoke|speaker|keynote|address|panel|remarks|presented|lecture/,
};

export const DEFAULT_INVESTIGATION_SCOPE = `Investigate the subject using impartial, cross-spectrum and primary sources. Establish WHO, WHAT, WHEN, WHERE and HOW from documented records. Distinguish direct coordination, institutional cooperation, shared ideology, financial relationships, political access, and coincidental association. Never promote co-appearance, shared attendance, or similar wording into proof of coordination. Apply the Squeeze Through test strictly as a chain of documented steps. Actively record counter-evidence, omissions across narratives, missing documentary evidence, and falsification conditions.`;

export const SCAV8_EVIDENCE_SCHEMA = {
  schema: 'scav8.evidence-investigation',
  schema_version: '1.1.0',
  application: 'SCAV Ledger — Investigative Intelligence Workbench',
  purpose: 'Investigation workspace data template. Populate only with sourced, reviewable information.',
  created_at: '2026-12-12',
  evidence_grade: {
    scale: '1-7',
    formula:
      '1 + (best source depth >= abstract ? 1 : 0) + (best source depth == full ? 1 : 0) + (distinct publication identities >= 2 ? 2 : 0) + (distinct publication identities >= 3 ? 1 : 0) + (primary source reviewed ? 1 : 0) - (any contradiction records ? 1 : 0), clamped to 1-7',
    source_depth_values: { headline: 0, snippet: 1, abstract: 2, full: 3 },
    warning:
      'The grade is a mechanical evidence-strength indicator, not a probability that a claim is true. Human review determines relationship status.',
  },
  allowed_relationship_types: ALLOWED_RELATIONSHIPS,
  evidence_levels: EVIDENCE_LEVEL_DEFINITIONS,
  review_rules: [
    'Verify every verbatim quotation against the supplied source text.',
    'Confirm that both relationship endpoints appear in the supporting quotation.',
    'Identify the publication identity, not merely the website hosting the page.',
    'Do not count duplicate or syndicated copies of the same publication as independent sources.',
    'Record counter-evidence separately and adjudicate it explicitly.',
    'Distinguish documented facts from inference, narrative framing, and omissions.',
    'Do not approve a relationship until supporting evidence exists and all counter-evidence has been adjudicated.',
  ],
  status_values: ['proposed', 'contested', 'approved', 'rejected'],
  counter_evidence_status_values: [
    'unreviewed',
    'contradicts',
    'supports_original',
    'inconclusive',
  ],
};

export function norm(s: unknown): string {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function computePubKey(s: {
  doi?: string;
  url?: string;
  title?: string;
  date?: string;
}): string {
  const m = (s.doi || '').toLowerCase().match(/10\.\d{4,9}\/[-._;()/:a-z0-9]+/);
  if (m) return 'doi:' + m[0];
  if (s.url) {
    try {
      const parsed = new URL(s.url);
      const keepParams = new URLSearchParams();
      for (const key of ['curid', 'id', 'p', 'v', 'document_number']) {
        const val = parsed.searchParams.get(key);
        if (val) keepParams.set(key, val);
      }
      const hostPath = (parsed.hostname.replace(/^www\./, '') + parsed.pathname).replace(/\/$/, '').toLowerCase();
      const qs = keepParams.toString();
      return 'url:' + hostPath + (qs ? '?' + qs : '');
    } catch {
      const u = s.url
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .split(/[?#]/)[0]
        .replace(/\/$/, '');
      if (u) return 'url:' + u;
    }
  }
  return 'title:' + norm(s.title) + '|' + (s.date || '');
}

export function distinctPublications(src: SupportingSource[]): Set<string> {
  const seen = new Map<string, string>();
  const out = new Set<string>();
  for (const s of src) {
    const k = s.pubKey || computePubKey(s);
    const fq = norm(s.quote || '').slice(0, 120);
    const ft = norm(s.text || '').slice(0, 160);
    const ids = [k];
    if (fq.length >= 50) ids.push('q:' + fq);
    if (ft.length >= 100) ids.push('t:' + ft);
    const hit = ids.find((i) => seen.has(i));
    const canon = hit ? seen.get(hit)! : k;
    for (const i of ids) seen.set(i, canon);
    out.add(canon);
  }
  return out;
}

export function computeGrade(r: Pick<Edge, 'src' | 'primaryReviewed' | 'contra'>): number {
  const src = r.src || [];
  const pubs = distinctPublications(src);
  const depth = src.length
    ? Math.max(...src.map((s) => RETRIEVAL_DEPTH_WEIGHT[s.ret] ?? 0))
    : 0;
  const raw =
    1 +
    (depth >= 2 ? 1 : 0) +
    (depth >= 3 ? 1 : 0) +
    (pubs.size >= 2 ? 2 : 0) +
    (pubs.size >= 3 ? 1 : 0) +
    (r.primaryReviewed ? 1 : 0) -
    (r.contra?.length ? 1 : 0);
  return Math.max(1, Math.min(7, raw));
}

export function validateExtractionCandidate(
  candidate: {
    from: string;
    to: string;
    relation: string;
    quote: string;
  },
  sourceText: string
): { valid: boolean; reason?: string } {
  const nt = norm(sourceText);
  const q = norm(candidate.quote);
  const f = norm(candidate.from);
  const t = norm(candidate.to);

  if (!ALLOWED_RELATIONSHIPS.includes(candidate.relation as RelationshipType)) {
    return { valid: false, reason: 'relation outside closed vocabulary' };
  }
  if (!f || !t || f === t) {
    return { valid: false, reason: 'invalid or identical endpoints' };
  }
  if (q.length < 50) {
    return { valid: false, reason: 'quotation shorter than 50 characters' };
  }
  if (!nt.includes(q)) {
    return { valid: false, reason: 'verbatim quotation not found in source text' };
  }
  if (!q.includes(f) || !q.includes(t)) {
    return { valid: false, reason: 'both endpoints do not appear in quotation' };
  }
  if (GENERIC_ENDPOINTS.has(f) || GENERIC_ENDPOINTS.has(t)) {
    return { valid: false, reason: 'endpoint is a generic category rather than a named entity' };
  }
  const qWithoutMayDates = q.replace(
    /\b\d{1,2}\s+may\b|\bmay\s+\d{1,4}\b|\b(?:in|during|of|on|early|late|mid|since|until|before|after)\s+may\b/g,
    'month'
  );
  if (/\b(should|could|might|may|would|recommend|suggest|propose)\b/.test(qWithoutMayDates)) {
    return {
      valid: false,
      reason: 'quotation states a recommendation or hypothetical rather than a documented fact',
    };
  }
  const cue = RELATION_CUES[candidate.relation as RelationshipType];
  if (cue && !cue.test(q)) {
    return {
      valid: false,
      reason: `quotation does not explicitly state "${candidate.relation}" (co-appearance is insufficient)`,
    };
  }
  return { valid: true };
}

export function isSafeHttpUrl(raw?: string | null): raw is string {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/* ============================================================================
   SCAV 10+ DETERMINISTIC EXTRACTOR, BRIDGE DETECTOR & ORIGIN CLUSTERING
   ============================================================================ */

export interface DeterministicEdgeCandidate {
  from: string;
  to: string;
  relation: RelationshipType;
  quote: string;
  date: string | null;
  confidence: number;
  extractionMethod: 'deterministic_grammar';
}

const LEADING_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'after', 'before', 'while', 'when',
  'since', 'although', 'however', 'earlier', 'later', 'on', 'in', 'at', 'by',
  'for', 'of', 'with', 'from', 'that', 'this', 'which', 'who', 'where',
  'meanwhile', 'additionally', 'subsequently', 'previously', 'currently',
  'according', 'reportedly', 'records', 'filings', 'documents', 'minutes',
]);

function cleanEntityPhrase(raw: string): string {
  const words = raw
    .replace(/^[\s"'“”‘’(\[]+|[\s"'“”‘’)\],.;:]+$/g, '')
    .split(/\s+/)
    .filter(Boolean);
  while (words.length > 0 && LEADING_STOPWORDS.has(words[0].toLowerCase())) {
    words.shift();
  }
  while (
    words.length > 0 &&
    ['on', 'in', 'at', 'by', 'for', 'of', 'with', 'and', 'or', 'the', 'a', 'an'].includes(
      words[words.length - 1].toLowerCase()
    )
  ) {
    words.pop();
  }
  return words.join(' ').trim();
}

const DETERMINISTIC_PATTERNS: Array<{
  rel: RelationshipType;
  regex: RegExp;
  invert?: boolean;
}> = [
  // Active & passive financial/contractual/governance patterns
  {
    rel: 'funded',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:funded|financed|bankrolled|sponsored|granted|endowed|backed)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'funded',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:was|were)\s+(?:funded|financed|bankrolled|sponsored|backed)\s+by\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
    invert: true,
  },
  {
    rel: 'donated_to',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:donated|contributed|gave|gifted)(?:\s+\$?[\d,.]+(?:\s*(?:million|billion|thousand))?)?\s+to\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'lobbied',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:lobbied|petitioned|advocated\s+before)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'lobbied',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:was|were)\s+lobbied\s+by\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
    invert: true,
  },
  {
    rel: 'contracted',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:contracted|retained|hired|engaged|awarded(?:\s+a\s+contract\s+to)?)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'contracted',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:was|were)\s+(?:contracted|retained|hired|engaged)\s+by\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
    invert: true,
  },
  {
    rel: 'employed_by',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:works?\s+for|worked\s+for|works?\s+at|worked\s+at|is\s+employed\s+by|was\s+employed\s+by|joined)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'director_of',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:is|was|serves?\s+as|served\s+as)\s+(?:the\s+)?(?:director|chair|chairperson|head|CEO|chief\s+executive|president|founder)\s+of\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'board_member',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:sits?\s+on|sat\s+on|serves?\s+on|served\s+on|joined)\s+the\s+(?:board(?:\s+of\s+directors)?|trustees)\s+of\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'advised',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:advised|counseled|consulted\s+for|served\s+as\s+adviser\s+to)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'owned',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:owns?|owned|acquired|bought|purchased(?:\s+a\s+stake\s+in)?)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'met_with',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:met\s+with|held\s+talks\s+with|sat\s+down\s+with|spoke\s+with)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'member_of',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:is\s+a\s+member\s+of|was\s+a\s+member\s+of|belongs\s+to|is\s+affiliated\s+with)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
  {
    rel: 'spoke_at',
    regex: /([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})\s+(?:spoke\s+at|delivered\s+(?:a\s+)?keynote\s+at|addressed|presented\s+at)\s+([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9&.'’-]*){0,5})/g,
  },
];

export function extractDeterministicEdges(
  sourceText: string
): DeterministicEdgeCandidate[] {
  const text = String(sourceText || '').trim();
  if (!text) return [];
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 50);

  const out: DeterministicEdgeCandidate[] = [];
  const seen = new Set<string>();

  for (const s of sentences) {
    for (const pat of DETERMINISTIC_PATTERNS) {
      pat.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pat.regex.exec(s)) !== null) {
        const rawA = cleanEntityPhrase(match[1] || '');
        const rawB = cleanEntityPhrase(match[2] || '');
        const from = pat.invert ? rawB : rawA;
        const to = pat.invert ? rawA : rawB;
        if (!from || !to || from.length < 3 || to.length < 3) continue;

        const key = `${norm(from)}|${pat.rel}|${norm(to)}`;
        if (seen.has(key)) continue;

        const check = validateExtractionCandidate(
          { from, to, relation: pat.rel, quote: s },
          text
        );
        if (!check.valid) continue;

        seen.add(key);
        const dateMatch = s.match(/\b((?:19|20)\d{2}(?:-\d{2}-\d{2})?)\b/);
        out.push({
          from,
          to,
          relation: pat.rel,
          quote: s,
          date: dateMatch ? dateMatch[1] : null,
          confidence: 0.72,
          extractionMethod: 'deterministic_grammar',
        });
      }
    }
  }
  return out;
}

export interface IndirectBridgeLead {
  id: string;
  fromId: string;
  bridgeId: string;
  toId: string;
  viaRelations: [RelationshipType, RelationshipType];
  caution: string;
}

export function findIndirectBridges(edges: Edge[]): IndirectBridgeLead[] {
  const activeEdges = edges.filter((e) => e.st !== 'rejected');
  const directPairs = new Set<string>();
  const adj = new Map<string, Array<{ other: string; rel: RelationshipType }>>();

  for (const e of activeEdges) {
    const pairKey = [e.from, e.to].sort().join('|');
    directPairs.add(pairKey);
    if (!adj.has(e.from)) adj.set(e.from, []);
    if (!adj.has(e.to)) adj.set(e.to, []);
    adj.get(e.from)!.push({ other: e.to, rel: e.rel });
    adj.get(e.to)!.push({ other: e.from, rel: e.rel });
  }

  const bridges: IndirectBridgeLead[] = [];
  const seenTriples = new Set<string>();

  for (const [bridgeId, neighbors] of adj.entries()) {
    if (neighbors.length < 2) continue;
    for (let i = 0; i < neighbors.length; i++) {
      for (let j = i + 1; j < neighbors.length; j++) {
        const a = neighbors[i];
        const b = neighbors[j];
        if (a.other === b.other) continue;
        const pairKey = [a.other, b.other].sort().join('|');
        if (directPairs.has(pairKey)) continue;
        const [fromId, toId] = a.other < b.other ? [a.other, b.other] : [b.other, a.other];
        const tripleKey = `${fromId}|${bridgeId}|${toId}`;
        if (seenTriples.has(tripleKey)) continue;
        seenTriples.add(tripleKey);
        bridges.push({
          id: `bridge_${tripleKey}`,
          fromId,
          bridgeId,
          toId,
          viaRelations: a.other < b.other ? [a.rel, b.rel] : [b.rel, a.rel],
          caution: 'Shared bridge != coordination. Treat indirect paths as investigative leads only.',
        });
      }
    }
  }

  return bridges;
}

function wordShingles(text: string, size = 5): Set<string> {
  const words = norm(text)
    .split(' ')
    .filter((w) => w.length > 2);
  const out = new Set<string>();
  for (let i = 0; i <= words.length - size; i++) {
    out.add(words.slice(i, i + size).join(' '));
  }
  return out;
}

function jaccardSimilarity(setA: Set<string>, setB: Set<string>): number {
  if (!setA.size || !setB.size) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  return intersection / (setA.size + setB.size - intersection);
}

export function classifyOriginClusters(docs: SourceDoc[]): number {
  const sorted = [...docs].sort((a, b) =>
    (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99')
  );
  const clusters: Array<{
    id: string;
    lead: SourceDoc;
    keys: Set<string>;
    shingles: Set<string>;
  }> = [];

  for (const d of sorted) {
    const shingles = wordShingles(d.text || d.title || '', 5);
    const key = d.pubKey || computePubKey(d);
    let matched: (typeof clusters)[number] | null = null;

    for (const cl of clusters) {
      if (cl.keys.has(key)) {
        matched = cl;
        break;
      }
      if (shingles.size >= 4 && cl.shingles.size >= 4 && jaccardSimilarity(shingles, cl.shingles) >= 0.45) {
        matched = cl;
        break;
      }
      if (norm(d.title).length >= 25 && norm(d.title) === norm(cl.lead.title)) {
        matched = cl;
        break;
      }
    }

    if (!matched) {
      const cid = `cl_${clusters.length + 1}`;
      d.clusterId = cid;
      const hay = `${d.provider || ''} ${(d.text || '').slice(0, 220)}`;
      const isWire =
        /\b(reuters|associated press|afp|press release|pr newswire|business wire|syndicated)\b/i.test(hay) ||
        d.category === 'impartial_wire';
      const isPrimary = d.category === 'primary_record' || /primary record/i.test(d.provider || '');
      d.originStatus = isWire
        ? 'syndicated_wire'
        : isPrimary
          ? 'primary_record'
          : 'original_candidate';
      d.repeatedFrom = undefined;
      clusters.push({ id: cid, lead: d, keys: new Set([key]), shingles });
    } else {
      matched.keys.add(key);
      d.clusterId = matched.id;
      d.originStatus = 'repeated_claim';
      d.repeatedFrom = matched.lead.title || matched.lead.url || matched.lead.id;
    }
  }

  return clusters.length;
}

export function canShowClaimGrade(edge: Pick<Edge, 'competingStory'>): boolean {
  return Boolean(edge.competingStory && edge.competingStory.trim().length > 0);
}

export function canMarkClaimSupported(
  edge: Pick<Edge, 'src' | 'contra' | 'competingStory'>
): { allowed: boolean; reason?: string } {
  const uniqueOrigins = distinctPublications(edge.src || []).size;
  if (uniqueOrigins < 2) {
    return {
      allowed: false,
      reason: `Requires at least 2 independent publication origins (found ${uniqueOrigins}). Duplicate copies count as one origin.`,
    };
  }
  if (!canShowClaimGrade(edge)) {
    return {
      allowed: false,
      reason: 'A competing story / alternative explanation must be written before marking a claim Supported.',
    };
  }
  if ((edge.contra || []).some((c) => c.status === 'unreviewed')) {
    return {
      allowed: false,
      reason: 'Unreviewed counter-evidence remains. Adjudicate every counter-record before approving.',
    };
  }
  if ((edge.contra || []).some((c) => c.status === 'contradicts')) {
    return {
      allowed: false,
      reason: 'Active contradicting counter-evidence prevents marking this claim Supported.',
    };
  }
  return { allowed: true };
}

export function findQuotePageNumber(sourceText: string, quote: string): number | undefined {
  const raw = String(sourceText || '');
  const cleanQuote = String(quote || '').trim();
  if (!raw || cleanQuote.length < 12) return undefined;

  // Locate direct substring or prefix inside sourceText
  let idx = raw.indexOf(cleanQuote);
  if (idx < 0) {
    const nRaw = norm(raw);
    const nQuote = norm(cleanQuote).slice(0, 64);
    if (!nQuote) return undefined;
    const nIdx = nRaw.indexOf(nQuote);
    if (nIdx < 0) return undefined;
    // Approximate character ratio back into raw text
    idx = Math.floor((nIdx / Math.max(1, nRaw.length)) * raw.length);
  }

  const before = raw.slice(0, idx + Math.min(40, cleanQuote.length));
  const markers = [...before.matchAll(/\[(?:p\.?\s*|Page\s+)(\d+)\]/gi)];
  if (!markers.length) return undefined;
  const last = Number(markers[markers.length - 1][1]);
  return Number.isFinite(last) && last > 0 ? last : undefined;
}
