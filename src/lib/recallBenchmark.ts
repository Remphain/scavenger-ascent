// Ground-Truth Benchmark Pack Loader & Recall Weight Tuner
// Uses real downloaded public records (South African National Treasury Municipal Money
// audit_opinions + Crossref claim-verification works) stored at /assets/benchmarks/sa_treasury_audit_pack.json
// plus real failures from the active Audit Log. Zero fabricated data; zero auto-activation.

import {
  ingestDocumentIntoVault,
  recallMemories,
  type EvidenceStance,
  type MemoryVaultState,
  type PrivacyGovernanceState,
  type RecallWeights,
} from './scavMemoryEngine.ts';

export interface BenchmarkAuditRecord {
  id: string;
  title: string;
  author: string;
  eventDate: string;
  sourceUrl: string;
  dataset: string;
  municipalityCode: string;
  province: string;
  opinionCode: string;
  stance: EvidenceStance;
  content: string;
}

export interface BenchmarkPaperRecord {
  id: string;
  title: string;
  author: string;
  eventDate: string;
  sourceUrl: string;
  dataset: string;
  stance: EvidenceStance;
  content: string;
}

export interface GroundTruthBenchmarkPack {
  schema: string;
  version: string;
  fetchedAt: string;
  license: string;
  sources: string[];
  totalRecords: number;
  auditRecords: BenchmarkAuditRecord[];
  paperRecords: BenchmarkPaperRecord[];
}

export interface BenchmarkQuery {
  id: string;
  label: string;
  query: string;
  expectedSubstrings: string[]; // matched against recalled record title/url/content
  expectDissentVisible: boolean;
  source: 'sa_treasury' | 'crossref' | 'audit_log';
}

export interface BenchmarkQueryOutcome {
  id: string;
  label: string;
  query: string;
  source: BenchmarkQuery['source'];
  rank: number | null; // 1-based rank of first matching record, null if not in topK
  top1Hit: boolean;
  top3Hit: boolean;
  dissentPreserved: boolean;
  topTitle: string;
}

export interface WeightEvalResult {
  weights: RecallWeights;
  totalQueries: number;
  top1Rate: number; // 0..1
  top3Rate: number; // 0..1
  mrr: number; // 0..1
  dissentRate: number; // 0..1
  compositeScore: number; // 0..100
  outcomes: BenchmarkQueryOutcome[];
}

export interface RecallTuningReport {
  ranAt: string;
  totalQueries: number;
  auditQueriesIncluded: number;
  baseline: WeightEvalResult;
  best: WeightEvalResult;
  improved: boolean;
  deltaSummary: string;
  recommendedDelta: RecallWeights;
  grid: WeightEvalResult[];
}

const BENCHMARK_PACK_URL = '/assets/benchmarks/sa_treasury_audit_pack.json';

export const CANDIDATE_WEIGHT_GRID: RecallWeights[] = [
  { relevance: 0.45, importance: 0.30, recency: 0.25 },
  { relevance: 0.60, importance: 0.25, recency: 0.15 },
  { relevance: 0.70, importance: 0.20, recency: 0.10 },
  { relevance: 0.80, importance: 0.10, recency: 0.10 },
  { relevance: 0.75, importance: 0.15, recency: 0.10 },
  { relevance: 0.65, importance: 0.20, recency: 0.15 },
  { relevance: 0.55, importance: 0.30, recency: 0.15 },
  { relevance: 0.50, importance: 0.30, recency: 0.20 },
  { relevance: 0.50, importance: 0.20, recency: 0.30 },
  { relevance: 0.40, importance: 0.40, recency: 0.20 },
  { relevance: 0.40, importance: 0.30, recency: 0.30 },
  { relevance: 0.34, importance: 0.33, recency: 0.33 },
];

export async function fetchGroundTruthBenchmarkPack(): Promise<GroundTruthBenchmarkPack> {
  const res = await fetch(BENCHMARK_PACK_URL);
  if (!res.ok) {
    throw new Error(`Could not load benchmark pack (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as GroundTruthBenchmarkPack;
  if (!data || !Array.isArray(data.auditRecords) || !Array.isArray(data.paperRecords)) {
    throw new Error('Benchmark pack JSON is invalid.');
  }
  return data;
}

export function importBenchmarkPackIntoVault(
  vault: MemoryVaultState,
  pack: GroundTruthBenchmarkPack,
  privacy: PrivacyGovernanceState
): { added: number; duplicates: number; blocked: number; errors: string[] } {
  let added = 0;
  let duplicates = 0;
  let blocked = 0;
  const errors: string[] = [];

  for (const rec of pack.auditRecords) {
    const res = ingestDocumentIntoVault(
      vault,
      {
        title: rec.title,
        content: rec.content,
        sourceUrl: rec.sourceUrl,
        author: rec.author,
        eventDate: rec.eventDate,
        collectedBy: 'benchmark-sa-treasury',
        fileName: `${rec.id}.json`,
        mimeType: 'application/json',
        extractionStatus: 'ok',
        extractionNote: `Imported from ${rec.dataset} (official primary audit report URL preserved).`,
        stance: rec.stance,
      },
      privacy
    );
    if (!res.ok) {
      blocked++;
      errors.push(`${rec.id}: ${res.error || 'blocked'}`);
    } else if (res.duplicate) {
      duplicates++;
    } else {
      added++;
    }
  }

  for (const paper of pack.paperRecords) {
    const res = ingestDocumentIntoVault(
      vault,
      {
        title: paper.title,
        content: paper.content,
        sourceUrl: paper.sourceUrl,
        author: paper.author,
        eventDate: paper.eventDate,
        collectedBy: 'benchmark-crossref',
        fileName: `${paper.id}.json`,
        mimeType: 'application/json',
        extractionStatus: 'ok',
        extractionNote: `Imported from ${paper.dataset} (DOI & URL preserved).`,
        stance: paper.stance,
      },
      privacy
    );
    if (!res.ok) {
      blocked++;
      errors.push(`${paper.id}: ${res.error || 'blocked'}`);
    } else if (res.duplicate) {
      duplicates++;
    } else {
      added++;
    }
  }

  return { added, duplicates, blocked, errors };
}

export function buildGroundTruthQueries(
  vault: MemoryVaultState,
  auditEntries: Array<{ at: string; s: string }> = []
): BenchmarkQuery[] {
  const queries: BenchmarkQuery[] = [];
  const hasCorpus = (needle: string) => {
    const n = needle.toLowerCase();
    return vault.records.some(
      (r) =>
        r.title.toLowerCase().includes(n) ||
        r.content.toLowerCase().includes(n) ||
        r.sourceUrl.toLowerCase().includes(n)
    );
  };

  const candidatePackQueries: BenchmarkQuery[] = [
    {
      id: 'q_eku_shift',
      label: 'Ekurhuleni FY2022→FY2023 audit shift',
      query: 'City of Ekurhuleni EKU audit opinion Emphasis of Matter 2023',
      expectedSubstrings: ['ekurhuleni', 'eku'],
      expectDissentVisible: true,
      source: 'sa_treasury',
    },
    {
      id: 'q_buf_qualified',
      label: 'Buffalo City qualified FY2023 opinion',
      query: 'Buffalo City BUF Qualified audit opinion 2023 Eastern Cape',
      expectedSubstrings: ['buffalo city', 'buf'],
      expectDissentVisible: true,
      source: 'sa_treasury',
    },
    {
      id: 'q_cpt_clean',
      label: 'Cape Town clean unqualified opinion',
      query: 'Cape Town CPT Unqualified No findings audit opinion 2023',
      expectedSubstrings: ['cape town', 'cpt'],
      expectDissentVisible: true,
      source: 'sa_treasury',
    },
    {
      id: 'q_tsh_adverse',
      label: 'Tshwane FY2022 adverse vs FY2023 qualified',
      query: 'Tshwane TSH Adverse Qualified audit opinion',
      expectedSubstrings: ['tshwane', 'tsh'],
      expectDissentVisible: true,
      source: 'sa_treasury',
    },
    {
      id: 'q_disclaimer',
      label: 'Municipal disclaimer audit opinions',
      query: 'Disclaimer audit opinion municipality 2023',
      expectedSubstrings: ['disclaimer'],
      expectDissentVisible: true,
      source: 'sa_treasury',
    },
    {
      id: 'q_nma_2023',
      label: 'Nelson Mandela Bay audit opinion',
      query: 'Nelson Mandela Bay NMA audit opinion 2023',
      expectedSubstrings: ['nelson mandela bay', 'nma'],
      expectDissentVisible: true,
      source: 'sa_treasury',
    },
    {
      id: 'q_jhb_2023',
      label: 'Johannesburg Emphasis of Matter opinion',
      query: 'Johannesburg JHB Emphasis of Matter 2023',
      expectedSubstrings: ['johannesburg', 'jhb'],
      expectDissentVisible: true,
      source: 'sa_treasury',
    },
    {
      id: 'q_scifact_open',
      label: 'SciFact-Open scientific claim verification',
      query: 'SciFact-Open open-domain scientific claim verification',
      expectedSubstrings: ['scifact'],
      expectDissentVisible: false,
      source: 'crossref',
    },
    {
      id: 'q_claim_rag',
      label: 'Claim-Aware Scientific RAG paper',
      query: 'Claim-Aware Scientific RAG Evidence-First Retrieval',
      expectedSubstrings: ['claim-aware scientific rag', 'evidence-first'],
      expectDissentVisible: false,
      source: 'crossref',
    },
  ];

  for (const q of candidatePackQueries) {
    if (q.expectedSubstrings.some((s) => hasCorpus(s))) {
      queries.push(q);
    }
  }

  // Turn up to 5 recent real Audit Log failure/rejection entries into regression queries
  const AUDIT_STOPWORDS = new Set([
    'failed', 'fail', 'rejected', 'reject', 'blocked', 'block', 'error', 'errors',
    'quarantine', 'quarantined', 'extraction', 'candidate', 'quotation', 'found',
    'source', 'search', 'status', 'complete', 'missing', 'invalid', 'unknown',
    'record', 'records', 'note', 'notes', 'file', 'files', 'auto', 'ingest',
    'with', 'from', 'that', 'this', 'were', 'have', 'been', 'into', 'than',
    'only', 'both', 'does', 'more', 'zero', 'external', 'rules', 'activated',
  ]);
  const failureLines = auditEntries
    .filter((e) => /fail|reject|block|error|quarantin/i.test(e.s))
    .slice(0, 10);
  let addedAudit = 0;
  for (let i = 0; i < failureLines.length && addedAudit < 5; i++) {
    const raw = failureLines[i].s;
    const focused = raw.includes('—') ? raw.split('—').slice(1).join(' ') : raw;
    const rawWords = focused
      .replace(/[^a-zA-Z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !AUDIT_STOPWORDS.has(w.toLowerCase()));
    const matchedWord = rawWords.find((w) => hasCorpus(w));
    const queryWords = (rawWords.length >= 2 ? rawWords : focused.replace(/[^a-zA-Z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length >= 3)).slice(0, 6);
    if (matchedWord && queryWords.length >= 1) {
      queries.push({
        id: `q_audit_${addedAudit}`,
        label: `Audit regression: ${queryWords.slice(0, 3).join(' ')}`,
        query: queryWords.join(' '),
        expectedSubstrings: [matchedWord.toLowerCase()],
        expectDissentVisible: false,
        source: 'audit_log',
      });
      addedAudit++;
    }
  }

  return queries;
}

export function evaluateRecallWeights(
  vault: MemoryVaultState,
  queries: BenchmarkQuery[],
  weights: RecallWeights,
  topK = 10
): WeightEvalResult {
  const outcomes: BenchmarkQueryOutcome[] = [];
  let top1Hits = 0;
  let top3Hits = 0;
  let rrSum = 0;
  let dissentExpectedCount = 0;
  let dissentKeptCount = 0;

  for (const q of queries) {
    const res = recallMemories(q.query, vault, weights, topK);
    let rank: number | null = null;
    for (let i = 0; i < res.ranked.length; i++) {
      const item = res.ranked[i];
      const hay = `${item.title} ${item.snippet} ${item.sourceUrl}`.toLowerCase();
      if (q.expectedSubstrings.some((s) => hay.includes(s.toLowerCase()))) {
        rank = i + 1;
        break;
      }
    }
    const top1 = rank === 1;
    const top3 = rank !== null && rank <= 3;
    if (top1) top1Hits++;
    if (top3) top3Hits++;
    if (rank !== null) rrSum += 1 / rank;

    const dissentPreserved = res.ranked.some((item) => item.preservedByDissentRule);
    if (q.expectDissentVisible) {
      dissentExpectedCount++;
      if (dissentPreserved) dissentKeptCount++;
    }

    outcomes.push({
      id: q.id,
      label: q.label,
      query: q.query,
      source: q.source,
      rank,
      top1Hit: top1,
      top3Hit: top3,
      dissentPreserved,
      topTitle: res.ranked[0]?.title || '(no results)',
    });
  }

  const n = queries.length || 1;
  const top1Rate = top1Hits / n;
  const top3Rate = top3Hits / n;
  const mrr = rrSum / n;
  const dissentRate = dissentExpectedCount > 0 ? dissentKeptCount / dissentExpectedCount : 1;
  // Composite score weights MRR + Top-3 + Dissent Preservation + Top-1
  const compositeScore = Number(
    ((mrr * 0.4 + top3Rate * 0.25 + top1Rate * 0.15 + dissentRate * 0.2) * 100).toFixed(1)
  );

  return {
    weights,
    totalQueries: queries.length,
    top1Rate,
    top3Rate,
    mrr,
    dissentRate,
    compositeScore,
    outcomes,
  };
}

export function runRecallBenchmarkAndTune(
  vault: MemoryVaultState,
  currentWeights: RecallWeights,
  auditEntries: Array<{ at: string; s: string }> = []
): RecallTuningReport {
  const queries = buildGroundTruthQueries(vault, auditEntries);
  const auditQueriesIncluded = queries.filter((q) => q.source === 'audit_log').length;
  const baseline = evaluateRecallWeights(vault, queries, currentWeights);

  const grid = CANDIDATE_WEIGHT_GRID.map((w) => evaluateRecallWeights(vault, queries, w)).sort(
    (a, b) => b.compositeScore - a.compositeScore || b.mrr - a.mrr
  );

  const best = grid[0] && grid[0].compositeScore > baseline.compositeScore ? grid[0] : baseline;
  const improved = best.compositeScore > baseline.compositeScore;

  const recommendedDelta: RecallWeights = {
    relevance: Number((best.weights.relevance - currentWeights.relevance).toFixed(2)),
    importance: Number((best.weights.importance - currentWeights.importance).toFixed(2)),
    recency: Number((best.weights.recency - currentWeights.recency).toFixed(2)),
  };

  const deltaSummary = improved
    ? `Score improved ${baseline.compositeScore} → ${best.compositeScore} (+${(
        best.compositeScore - baseline.compositeScore
      ).toFixed(1)} pts) with rel ${best.weights.relevance.toFixed(2)} / imp ${best.weights.importance.toFixed(
        2
      )} / rec ${best.weights.recency.toFixed(2)}.`
    : `Current weights (${currentWeights.relevance.toFixed(2)} / ${currentWeights.importance.toFixed(
        2
      )} / ${currentWeights.recency.toFixed(2)}) already match or beat all ${grid.length} tested combinations (${baseline.compositeScore}/100).`;

  return {
    ranAt: new Date().toISOString(),
    totalQueries: queries.length,
    auditQueriesIncluded,
    baseline,
    best,
    improved,
    deltaSummary,
    recommendedDelta,
    grid,
  };
}
