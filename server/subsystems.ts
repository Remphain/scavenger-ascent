import { GoogleGenAI, Type } from '@google/genai';
import type { InvestigationCase } from '../src/types/investigation.ts';
import { routeAiCall } from './aiRouter.ts';

export interface WitCorrectionResult {
  id: string;
  category: string;
  originalClaim: string;
  inaccurateDetail: string;
  correctedDetail: string;
  explanation: string;
  witObservation: string;
  confidence: number;
  intentNote: string;
  sourceTitle: string;
  sourceUrl: string;
  createdAt: string;
}

function tokenizeSimple(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);
}

function findBestCorpusEvidence(investigation: InvestigationCase, claim: string) {
  const docs = investigation.docs || [];
  const claimTokens = new Set(tokenizeSimple(claim));
  const claimYears = (claim.match(/\b(19|20)\d{2}\b/g) || []) as string[];
  const claimNums = (claim.match(/\b\d+(?:\.\d+)?%?\b/g) || []) as string[];

  let bestDoc = docs[0] || null;
  let bestSentence = '';
  let bestScore = -1;

  for (const d of docs) {
    const sentences = String(d.text || '')
      .split(/(?<=[.!?])\s+/)
      .filter((s) => s.trim().length > 20);
    for (const s of sentences) {
      const words = tokenizeSimple(s);
      let overlap = 0;
      for (const w of words) if (claimTokens.has(w)) overlap++;
      if (overlap > bestScore) {
        bestScore = overlap;
        bestDoc = d;
        bestSentence = s.trim();
      }
    }
  }

  const docYears: string[] = bestSentence ? (bestSentence.match(/\b(19|20)\d{2}\b/g) || []) : [];
  const mismatchedYears = claimYears.filter((y) => docYears.length > 0 && !docYears.includes(y));

  return { bestDoc, bestSentence, bestScore, claimYears, docYears, mismatchedYears, claimNums };
}

export async function analyzeWitClaim(
  _ai: GoogleGenAI | null,
  investigation: InvestigationCase,
  claim: string,
  category: string
): Promise<WitCorrectionResult> {
  const corpusContext = (investigation.docs || [])
    .slice(0, 8)
    .map((d) => `[${d.provider}]: ${d.title} — ${d.text.slice(0, 600)}`)
    .join('\n\n');

  const prompt = `You are WIT Engine, an expert investigative fact-checker and analytical wit.
Analyze the following claim against the case corpus to identify factual errors (locations, dates, ages, identities, numerical values) and rigorously distinguish correction from malicious intent.

CLAIM TO INSPECT: "${claim}"
CATEGORY: ${category}

CASE CORPUS CONTEXT:
${corpusContext || 'No corpus documents loaded; rely on general verification standards.'}

Return JSON strictly matching this schema:
{
  "inaccurateDetail": "specific inaccurate part of claim",
  "correctedDetail": "verified fact from corpus or what primary records actually state",
  "explanation": "why the claim is inaccurate or uncorroborated",
  "witObservation": "a sharp, witty observational punchline (under 12 words) highlighting the discrepancy",
  "confidence": 0.85,
  "intentNote": "distinguishing whether this is minor rounding, timeline shorthand, or transposition rather than malicious deception",
  "sourceTitle": "title of best supporting corpus document or leave empty if none",
  "sourceUrl": "exact URL from the matching corpus document or empty string if none"
}`;

  try {
    const routed = await routeAiCall<any>({
      taskType: 'challenge',
      complexity: 'moderate',
      prompt,
      systemInstruction:
        'You are WIT Engine. Provide rigorous factual correction paired with sharp analytical wit and intent distinction. Never invent source URLs. Return JSON only.',
      requiresJson: true,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          inaccurateDetail: { type: Type.STRING },
          correctedDetail: { type: Type.STRING },
          explanation: { type: Type.STRING },
          witObservation: { type: Type.STRING },
          confidence: { type: Type.NUMBER },
          intentNote: { type: Type.STRING },
          sourceTitle: { type: Type.STRING },
          sourceUrl: { type: Type.STRING },
        },
        required: [
          'inaccurateDetail',
          'correctedDetail',
          'explanation',
          'witObservation',
          'confidence',
          'intentNote',
          'sourceTitle',
          'sourceUrl',
        ],
      },
    });

    const data = routed.data || {};
    const validDocUrl =
      typeof data.sourceUrl === 'string' &&
      /^https?:\/\//i.test(data.sourceUrl) &&
      !/\.example(\/|$)/i.test(data.sourceUrl)
        ? data.sourceUrl
        : investigation.docs[0]?.url || '';

    return {
      id: 'wit_' + Date.now(),
      category,
      originalClaim: claim,
      inaccurateDetail: data.inaccurateDetail || claim.slice(0, 60),
      correctedDetail:
        data.correctedDetail || 'Cross-check required against primary documentary filings.',
      explanation: data.explanation || 'Factual detail compared against available case records.',
      witObservation: data.witObservation || 'The primary record declines to rush.',
      confidence: Math.max(0.1, Math.min(1, Number(data.confidence) || 0.78)),
      intentNote:
        data.intentNote ||
        'Attributable to common shorthand, rounding, or reference lag unless deliberate misrepresentation is documented.',
      sourceTitle:
        data.sourceTitle || investigation.docs[0]?.title || 'Case Documentary Corpus',
      sourceUrl: validDocUrl,
      createdAt: new Date().toISOString(),
    };
  } catch {
    const match = findBestCorpusEvidence(investigation, claim);
    const hasDocs = (investigation.docs || []).length > 0;
    const mismatchMsg =
      match.mismatchedYears.length > 0
        ? `Claim cites year(s) ${match.mismatchedYears.join(', ')}, whereas matching corpus excerpt cites ${match.docYears.join(', ')}.`
        : match.bestSentence
          ? `Closest corpus passage overlaps on ${match.bestScore} keyword(s): "${match.bestSentence.slice(0, 220)}"`
          : hasDocs
            ? 'No closely overlapping sentence was found across current dossier documents.'
            : 'No documents are loaded in this dossier yet; run FORAGER ingestion before verifying details.';

    return {
      id: 'wit_' + Date.now(),
      category,
      originalClaim: claim,
      inaccurateDetail:
        match.mismatchedYears.length > 0
          ? `Year discrepancy (${match.mismatchedYears.join(', ')})`
          : claim.slice(0, 65),
      correctedDetail: match.bestSentence
        ? match.bestSentence.slice(0, 260)
        : 'Requires primary record lookup — no corroborating passage found in local corpus.',
      explanation: `Deterministic corpus comparison (${investigation.docs.length} docs checked): ${mismatchMsg}`,
      witObservation:
        match.mismatchedYears.length > 0
          ? 'The calendar would like a quick word.'
          : hasDocs
            ? 'Show the primary receipt before promoting the claim.'
            : 'Zero sources loaded; gravity holds the burden of proof.',
      confidence: match.mismatchedYears.length > 0 ? 0.82 : match.bestScore >= 3 ? 0.68 : 0.35,
      intentNote:
        'Deterministic check: separates chronological/numerical discrepancy or uncorroborated wording from proven intent to deceive.',
      sourceTitle: match.bestDoc?.title || 'Local Dossier Cross-Check',
      sourceUrl: match.bestDoc?.url || '',
      createdAt: new Date().toISOString(),
    };
  }
}

export interface PictureResultItem {
  id: string;
  title: string;
  category: string;
  url: string;
  sourceUrl: string;
  provenance: string;
  similarityConfidence: number;
  verifiedIdentity: boolean;
  notes: string;
}

export async function searchWikimediaPictures(
  query: string,
  category: string
): Promise<PictureResultItem[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];

  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      cleanQ
    )}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|extmetadata&format=json&origin=*`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
    const json = await res.json();
    const pages = json?.query?.pages || {};

    const out: PictureResultItem[] = [];
    for (const page of Object.values(pages) as any[]) {
      const info = page?.imageinfo?.[0];
      const imgUrl = info?.url;
      const title = page?.title?.replace(/^File:/, '') || cleanQ;
      if (!imgUrl) continue;

      const ext = info?.extmetadata || {};
      const artist =
        ext?.Artist?.value?.replace(/<[^>]+>/g, '').trim() || 'Wikimedia Commons Contributor';
      const date = ext?.DateTime?.value?.replace(/<[^>]+>/g, '').trim() || 'Archival record';

      out.push({
        id: 'pic_' + Math.random().toString(36).slice(2, 8),
        title,
        category,
        url: imgUrl,
        sourceUrl:
          info?.descriptionurl ||
          `https://commons.wikimedia.org/wiki/${encodeURIComponent(page?.title || '')}`,
        provenance: `Wikimedia Commons · Author: ${artist} (${date})`,
        similarityConfidence: 0.9,
        verifiedIdentity: false,
        notes:
          'Indexed via Wikimedia Commons API. Visual match requires primary archival provenance before confirming subject identity.',
      });
    }

    return out;
  } catch {
    return [];
  }
}

export interface AudioAnalysisResult {
  id: string;
  title: string;
  transcript: string;
  detectedClaims: string[];
  inconsistencies: string[];
  recordedAt: string;
}

export async function analyzeAudioTranscript(
  _ai: GoogleGenAI | null,
  investigation: InvestigationCase,
  rawTranscript: string,
  sessionTitle: string
): Promise<AudioAnalysisResult> {
  const corpusContext = (investigation.docs || [])
    .slice(0, 6)
    .map((d) => `[${d.title}]: ${d.text.slice(0, 400)}`)
    .join('\n');

  const prompt = `Analyze the following recorded speech transcript or briefing note against the case corpus to extract key factual claims and cross-check them for inconsistencies or contradictions.

TRANSCRIPT:
"${rawTranscript}"

CORPUS SNIPPET:
${corpusContext || 'No corpus loaded.'}

Return JSON strictly matching this schema:
{
  "detectedClaims": ["claim 1", "claim 2"],
  "inconsistencies": ["inconsistency or contradiction 1 against corpus"]
}`;

  try {
    const routed = await routeAiCall<any>({
      taskType: 'challenge',
      complexity: 'moderate',
      prompt,
      systemInstruction:
        'You are SCAVENGER Audio Intelligence. Extract claims and flag factual contradictions strictly against the evidence corpus. Return JSON only.',
      requiresJson: true,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedClaims: { type: Type.ARRAY, items: { type: Type.STRING } },
          inconsistencies: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['detectedClaims', 'inconsistencies'],
      },
    });

    const data = routed.data || {};
    return {
      id: 'aud_' + Date.now(),
      title: sessionTitle || `Audio Briefing Analysis — ${new Date().toLocaleTimeString()}`,
      transcript: rawTranscript,
      detectedClaims:
        Array.isArray(data.detectedClaims) && data.detectedClaims.length > 0
          ? data.detectedClaims
          : rawTranscript
              .split(/(?<=[.!?])\s+/)
              .map((s) => s.trim())
              .filter((s) => s.length >= 18)
              .slice(0, 6),
      inconsistencies: Array.isArray(data.inconsistencies) ? data.inconsistencies : [],
      recordedAt: new Date().toISOString(),
    };
  } catch {
    const sentences = rawTranscript
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 15);
    const detectedClaims = sentences.slice(0, 8);
    const inconsistencies: string[] = [];

    const docs = investigation.docs || [];
    for (const s of detectedClaims) {
      const years = s.match(/\b(19|20)\d{2}\b/g) || [];
      const match = findBestCorpusEvidence(investigation, s);
      if (match.mismatchedYears.length > 0 && match.bestDoc) {
        inconsistencies.push(
          `Date tension vs "${match.bestDoc.title}": spoken claim references ${years.join(', ')}, while matching corpus passage notes ${match.docYears.join(', ')}.`
        );
      } else if (docs.length > 0 && match.bestScore < 2) {
        inconsistencies.push(
          `Uncorroborated in current corpus (${docs.length} docs): "${s.slice(0, 120)}"`
        );
      }
    }
    if (docs.length === 0 && detectedClaims.length > 0) {
      inconsistencies.push(
        'No dossier documents loaded yet; ingest primary sources before adjudicating spoken claims.'
      );
    }

    return {
      id: 'aud_' + Date.now(),
      title: sessionTitle || `Audio Briefing Analysis — ${new Date().toLocaleTimeString()}`,
      transcript: rawTranscript,
      detectedClaims: detectedClaims.length ? detectedClaims : [rawTranscript.slice(0, 240)],
      inconsistencies,
      recordedAt: new Date().toISOString(),
    };
  }
}
