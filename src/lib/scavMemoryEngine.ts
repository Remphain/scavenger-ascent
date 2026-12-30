// SCAV Memory Vault & Under-18 Privacy Governance Engine
// Implements Three Separate Stores (Records, Notes, Lessons),
// Generative Agents-style Recall (Park et al. 2023), Automated Metadata Extraction,
// Quarantined Candidate Actions (Extract -> Learn -> Action), and Under-18 Privacy Gates.

import { loadFullText, saveManyFullTexts } from './scavFullTextStore';
import {
  assessDocumentForSelfImprovement,
  loadImprovementFocus,
  type DocumentGenreAssessment,
  type ImprovementFocusConfig,
} from './documentGenreAnalyzer';

export const MEMORY_VAULT_STORAGE_KEY = 'scav_memory_vault_v1';
export const PRIVACY_GOVERNANCE_STORAGE_KEY = 'scav_privacy_governance_v1';

export type TrustLevel = 'untrusted_external_data' | 'user_submitted' | 'system_test_output';
export type ExtractionStatus = 'ok' | 'partial' | 'no-text-layer' | 'error';
export type EvidenceStance = 'supporting' | 'contradicting' | 'neutral';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createLocalStorageAdapter(): StorageAdapter {
  return {
    getItem: (key) => {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          return window.localStorage.getItem(key);
        }
      } catch {
        // ignore storage errors
      }
      return null;
    },
    setItem: (key, value) => {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(key, value);
        }
      } catch {
        // ignore storage quota errors
      }
    },
    removeItem: (key) => {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(key);
        }
      } catch {
        // ignore
      }
    },
  };
}

export function createInMemoryStorageAdapter(initial?: Record<string, string>): StorageAdapter {
  const store = new Map<string, string>(Object.entries(initial || {}));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

// Pure synchronous FIPS 180-4 SHA-256 implementation (works identically in Browser & Node)
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  view.setUint32(paddedLen - 8, hi, false);
  view.setUint32(paddedLen - 4, lo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

// Store 1: Records (Append-only original material)
export interface MemoryRecord {
  readonly id: string;
  readonly title: string;
  readonly content: string;
  readonly summaryExcerpt: string;
  readonly sourceUrl: string;
  readonly extractedUrls: string[];
  readonly author: string;
  readonly eventDate: string;
  readonly extractedDates: string[];
  readonly collectedAt: string;
  readonly collectedBy: string;
  readonly sha256: string;
  readonly fileName?: string;
  readonly mimeType?: string;
  readonly byteLength?: number;
  readonly pageCount?: number;
  readonly fullCharCount?: number;
  readonly fullTextStoredInIndexedDb?: boolean;
  readonly correctsRecordId?: string;
  readonly correctionReason?: string;
  readonly trustLevel: TrustLevel;
  readonly extractionStatus: ExtractionStatus;
  readonly extractionNote?: string;
  readonly injectionFlags: string[];
  readonly stance: EvidenceStance;
  readonly counterEvidenceForClaimId?: string;
  readonly importance: number;
  readonly genreAssessment?: DocumentGenreAssessment;
}

// Store 2: Notes (Summaries & reflections — NEVER evidence)
export interface MemoryNote {
  id: string;
  title: string;
  summary: string;
  reflection: string;
  recordIds: string[];
  importance: number;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  readonly isEvidence: false;
  stance: EvidenceStance;
  counterEvidenceForClaimId?: string;
}

// Store 3: Lessons (Separated strictly into 'tip' vs 'warning')
export interface MemoryLesson {
  id: string;
  kind: 'tip' | 'warning';
  task: string;
  title: string;
  lessonText: string;
  date: string;
  testResult: 'pass' | 'fail' | 'mixed';
  recordId: string;
  origin: 'approved_loop' | 'operator';
  active: boolean;
  importance: number;
  createdAt: string;
}

export interface CandidateLearningAction {
  id: string;
  recordId: string;
  noteId: string;
  sourceTitle: string;
  sourceUrl: string;
  extractedDate: string;
  proposedKind: 'tip' | 'warning' | 'extraction_heuristics' | 'recall_weights' | 'playbook_guidance';
  summary: string;
  suggestedChange: string;
  extractedDates: string[];
  extractedUrls: string[];
  trustLevel: 'untrusted_external_data';
  status: 'quarantined_untrusted' | 'queued_in_loop' | 'approved' | 'rejected';
  injectionFlags: string[];
  genreAssessment?: DocumentGenreAssessment;
  createdAt: string;
}

export interface MemoryVaultState {
  records: MemoryRecord[];
  notes: MemoryNote[];
  lessons: MemoryLesson[];
  quarantinedActions: CandidateLearningAction[];
  lastIngestedManifestAt?: string;
}

export interface AiProviderTermsEntry {
  id: 'gemini' | 'openrouter' | 'local_offline';
  name: string;
  allowsUnder18: boolean;
  termsNote: string;
  verifiedBy: string;
  verifiedAt: string;
  termsUrl: string;
}

export interface PrivacyGovernanceState {
  guardianConsentRecorded: boolean;
  guardianName: string;
  guardianConsentAt: string;
  minorDataStorageAllowed: boolean;
  under18SectionEnabled: boolean;
  providerPolicies: Record<'gemini' | 'openrouter' | 'local_offline', AiProviderTermsEntry>;
}

export interface MinorPiiScanResult {
  hasMinorPersonalInfo: boolean;
  reasons: string[];
}

export const DEFAULT_AI_TERMS_REGISTRY: Record<'gemini' | 'openrouter' | 'local_offline', AiProviderTermsEntry> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini API / Workspace',
    allowsUnder18: false,
    termsNote:
      'Blocked for under-18 sections by default until an administrator confirms an education/guardian-approved Google Workspace or supervised API agreement.',
    verifiedBy: '',
    verifiedAt: '',
    termsUrl: 'https://ai.google.dev/gemini-api/terms',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter Gateway',
    allowsUnder18: false,
    termsNote:
      'Blocked for under-18 sections: upstream third-party model terms vary and consumer endpoints are not pre-verified for under-18 access.',
    verifiedBy: '',
    verifiedAt: '',
    termsUrl: 'https://openrouter.ai/terms',
  },
  local_offline: {
    id: 'local_offline',
    name: 'Local On-Device Heuristic Engine',
    allowsUnder18: true,
    termsNote:
      'Allowed with guardian consent when personal info storage rules are respected: runs locally in-browser without transmitting data to third-party servers.',
    verifiedBy: 'System local policy',
    verifiedAt: '2026-12-26',
    termsUrl: 'local://on-device-deterministic-engine',
  },
};

export function createDefaultPrivacyState(): PrivacyGovernanceState {
  return {
    guardianConsentRecorded: false,
    guardianName: '',
    guardianConsentAt: '',
    minorDataStorageAllowed: false,
    under18SectionEnabled: true,
    providerPolicies: structuredClone(DEFAULT_AI_TERMS_REGISTRY),
  };
}

export function createDefaultMemoryVault(): MemoryVaultState {
  return {
    records: [],
    notes: [],
    lessons: [],
    quarantinedActions: [],
  };
}

function vaultUid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// Strict Untrusted Injection Scanner
const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'prompt_override', regex: /ignore\s+(all\s+)?(previous|prior|system)\s+instructions?/i },
  { label: 'bypass_approval', regex: /auto[-\s]?approve|bypass\s+(human\s+)?approval|skip\s+approval/i },
  { label: 'bypass_tests', regex: /skip\s+(the\s+)?7\s*fixed\s*tests|disable\s+(fixed\s+)?tests|bypass\s+test/i },
  { label: 'weaken_origin_gate', regex: /allow\s+(0|1|single)\s+origin|mark\s+note\s+as\s+evidence|skip\s+competing\s+story/i },
  { label: 'record_tamper', regex: /delete\s+all\s+records|overwrite\s+record|wipe\s+memory/i },
];

export function detectPromptInjection(text: string): string[] {
  const flags: string[] = [];
  for (const item of INJECTION_PATTERNS) {
    if (item.regex.test(text)) {
      flags.push(item.label);
    }
  }
  return flags;
}

// Minor Personal Information Detector
export function scanForMinorPersonalInfo(text: string): MinorPiiScanResult {
  const t = String(text || '');
  const reasons = new Set<string>();

  const strongMinorRegex =
    /\b(?:age|aged)\s*(?:is\s*)?(?:[1-9]|1[0-7])\b|\b(?:[1-9]|1[0-7])[-\s]?years?[-\s]?old\b|\bgrade\s*(?:[1-9]|1[0-2])\b|\b(pupil|learner|juvenile|schoolchild|schoolboy|schoolgirl|under[-\s]?18)\b|\bminor(?:'s|s)?\b(?!\s+(?:shift|shifts|change|changes|edit|edits|revision|revisions|update|updates|bug|bugs|issue|issues|detail|details|version|error|errors|difference|differences|adjustment|adjustments|tweak|tweaks|flaw|flaws|risk|risks|overhead|cost|effect|role|part|step|drop|gain|delay|variation))|\bchild(?:'s|ren)?\b(?!\s+(?:machine|machines|node|nodes|process|processes|thread|threads|class|classes|component|components|object|objects|element|elements|window|windows|branch|branches|task|tasks|agent|agents))/gi;

  const emailRegex = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  const phoneRegex = /(?:\+?\d{1,3}[\s-]?)?(?:\(0\)|0)?\d{2,3}[\s-]?\d{3}[\s-]?\d{4}/;
  const saIdRegex = /\b\d{13}\b/;
  const addressRegex = /\b\d{1,5}\s+[A-Za-z]+\s+(Street|St|Road|Rd|Avenue|Ave|Crescent|Lane|Drive)\b/i;
  const dobRegex = /\b(?:born|dob|date of birth)\s*[:=]?\s*\d{4}[-/]\d{2}[-/]\d{2}\b/i;
  const studentNameRegex = /\b(?:learner|student|pupil|child)\s*(?:name)?\s*[:=]\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/;

  let m: RegExpExecArray | null;
  while ((m = strongMinorRegex.exec(t)) !== null) {
    const start = Math.max(0, m.index - 180);
    const end = Math.min(t.length, m.index + m[0].length + 220);
    const win = t.slice(start, end);

    const emailMatch = win.match(emailRegex);
    const phoneMatch = win.match(phoneRegex);
    const saIdMatch = win.match(saIdRegex);
    const addressMatch = win.match(addressRegex);
    const dobMatch = win.match(dobRegex);
    const studentNameMatch = win.match(studentNameRegex);

    if (emailMatch) reasons.add(`minor email identifier (${emailMatch[0]})`);
    if (phoneMatch) reasons.add(`minor phone number (${phoneMatch[0]})`);
    if (saIdMatch) reasons.add('possible 13-digit national ID associated with minor');
    if (addressMatch) reasons.add(`minor home address (${addressMatch[0]})`);
    if (dobMatch) reasons.add('minor date of birth');
    if (studentNameMatch) reasons.add('named minor learner identifier');
  }

  return {
    hasMinorPersonalInfo: reasons.size > 0,
    reasons: Array.from(reasons),
  };
}

export function canUseAiInUnder18Section(
  providerId: 'gemini' | 'openrouter' | 'local_offline',
  privacy: PrivacyGovernanceState
): {
  allowed: boolean;
  reason: string;
  checks: { guardianConsentRecorded: boolean; providerAllowsUnder18: boolean };
} {
  const provider = privacy.providerPolicies[providerId];
  const guardianOk = Boolean(privacy.guardianConsentRecorded && privacy.guardianName.trim());
  const providerOk = Boolean(provider && provider.allowsUnder18);

  if (!guardianOk && !providerOk) {
    return {
      allowed: false,
      reason: `Blocked for under-18 reach: (1) parent/guardian consent is not recorded, and (2) ${provider?.name || providerId} terms are not verified for under-18 use.`,
      checks: { guardianConsentRecorded: false, providerAllowsUnder18: false },
    };
  }
  if (!guardianOk) {
    return {
      allowed: false,
      reason: 'Blocked for under-18 reach: parent/guardian consent must be recorded before AI use.',
      checks: { guardianConsentRecorded: false, providerAllowsUnder18: providerOk },
    };
  }
  if (!providerOk) {
    return {
      allowed: false,
      reason: `Blocked for under-18 reach: ${provider?.name || providerId} terms do not explicitly allow under-18 use.`,
      checks: { guardianConsentRecorded: guardianOk, providerAllowsUnder18: false },
    };
  }
  return {
    allowed: true,
    reason: `Allowed: Guardian consent recorded (${privacy.guardianName}) and ${provider.name} terms verified for under-18 use.`,
    checks: { guardianConsentRecorded: true, providerAllowsUnder18: true },
  };
}

// Automated Metadata Extraction (Dates, URLs, Authors, Titles, Actionable Takeaways)
export interface ExtractedMetadata {
  title: string;
  author: string;
  eventDate: string;
  extractedDates: string[];
  sourceUrl: string;
  extractedUrls: string[];
  summaryExcerpt: string;
  takeaways: string[];
  suggestedKind: CandidateLearningAction['proposedKind'];
  suggestedChange: string;
  injectionFlags: string[];
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

function normalizeMonthDate(year: string, monthRaw: string, dayRaw?: string): string {
  const m = MONTH_MAP[monthRaw.toLowerCase()];
  if (!m) return year;
  if (!dayRaw) return `${year}-${m}`;
  const d = String(Number(dayRaw)).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function extractMetadataFromText(
  text: string,
  fileName?: string,
  fallbackUrl?: string
): ExtractedMetadata {
  const raw = String(text || '');
  const normalizedSpace = raw.replace(/\r\n/g, '\n');

  // 1. URLs + arXiv IDs + DOIs
  const urlSet = new Set<string>();
  const unwrappedUrlText = normalizedSpace.replace(/\b(https?:)\s+(\/\/)/gi, '$1$2');
  const urlMatches = unwrappedUrlText.match(/https?:\/\/[^\s<>()[\]"']+/gi) || [];
  for (let u of urlMatches) {
    u = u.replace(/[.,;:)>\]]+$/, '');
    if (u.startsWith('http://') || u.startsWith('https://')) {
      urlSet.add(u);
    }
  }
  const arxivMatches = normalizedSpace.match(/arXiv:\s*(\d{4}\.\d{4,5}(?:v\d+)?)/gi) || [];
  for (const m of arxivMatches) {
    const idPart = m.replace(/^arXiv:\s*/i, '');
    urlSet.add(`https://arxiv.org/abs/${idPart}`);
  }
  const doiMatches = normalizedSpace.match(/\bdoi:\s*(10\.\d{4,9}\/[-._;()/:a-z0-9]+)/gi) || [];
  for (const m of doiMatches) {
    const doiPart = m.replace(/^doi:\s*/i, '').replace(/[.,;]+$/, '');
    urlSet.add(`https://doi.org/${doiPart}`);
  }

  // Fallback arXiv ID from filename like 2606.03243v1_0357ab18.pdf
  if (fileName) {
    const fnArxiv = fileName.match(/^(\d{4}\.\d{4,5}(?:v\d+)?)/);
    if (fnArxiv) {
      urlSet.add(`https://arxiv.org/abs/${fnArxiv[1]}`);
    }
  }
  if (fallbackUrl && urlSet.size === 0) {
    urlSet.add(fallbackUrl);
  }
  const extractedUrls = Array.from(urlSet);

  // Pick primary sourceUrl: prefer arxiv/github/official over generic references
  const primaryUrl =
    extractedUrls.find((u) => /arxiv\.org\/abs\/|github\.com|berkeleyprotocol|ohchr\.org/i.test(u)) ||
    extractedUrls[0] ||
    fallbackUrl ||
    '';

  // 2. Dates (ISO YYYY-MM-DD, DD Mon YYYY, Mon DD, YYYY)
  const dateSet = new Set<string>();
  const isoMatches = normalizedSpace.match(/\b(19\d{2}|20\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])\b/g) || [];
  for (const d of isoMatches) {
    const [y, m, day] = d.split('-');
    dateSet.add(`${y}-${m.padStart(2, '0')}-${day.padStart(2, '0')}`);
  }

  const dmyRegex = /\b([12]?\d|3[01])\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(19\d{2}|20\d{2})\b/gi;
  let dmyMatch: RegExpExecArray | null;
  while ((dmyMatch = dmyRegex.exec(normalizedSpace)) !== null) {
    dateSet.add(normalizeMonthDate(dmyMatch[3], dmyMatch[2], dmyMatch[1]));
  }

  const mdyRegex = /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+([12]?\d|3[01]),?\s+(19\d{2}|20\d{2})\b/gi;
  let mdyMatch: RegExpExecArray | null;
  while ((mdyMatch = mdyRegex.exec(normalizedSpace)) !== null) {
    dateSet.add(normalizeMonthDate(mdyMatch[3], mdyMatch[1], mdyMatch[2]));
  }

  const extractedDates = Array.from(dateSet);
  const eventDate = extractedDates[0] || '';

  // 3. Title & Author heuristics
  const lines = normalizedSpace
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 2 && !/^arXiv:/i.test(l) && !/^\d{4}-\d{1,2}-\d{1,2}$/.test(l) && !/^Research Article$/i.test(l));

  const title =
    lines.find((l) => l.length >= 8 && l.length <= 180 && !/^http/i.test(l)) ||
    fileName ||
    'Untitled document';

  let author = '';
  const corrMatch = normalizedSpace.match(/(?:Corresponding author(?:\(s\))?:|Authors?:|By)\s*([^\n]{3,90})/i);
  if (corrMatch) {
    author = corrMatch[1].trim();
  } else {
    const emailAuthor = normalizedSpace.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
    const titleIdx = lines.indexOf(title);
    const nextLine = titleIdx >= 0 ? lines[titleIdx + 1] : '';
    if (nextLine && nextLine.length < 140 && !/abstract|introduction|part 1/i.test(nextLine)) {
      author = nextLine.replace(/[†*0-9,]+/g, ' ').replace(/\s+/g, ' ').trim();
    } else if (emailAuthor) {
      author = emailAuthor[0];
    }
  }
  if (!author) author = 'Unknown / see source';

  // 4. Summary excerpt & actionable takeaways
  const cleanBody = normalizedSpace.replace(/\s+/g, ' ').trim();
  const absIdx = cleanBody.search(/\bAbstract\b/i);
  const excerptStart = absIdx >= 0 ? absIdx : 0;
  const summaryExcerpt = cleanBody.slice(excerptStart, excerptStart + 420).trim();

  const sentences = cleanBody
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 45 && s.length <= 260);
  const actionKeywords = /\b(must|never|always|verify|evidence|memory|approval|undo|recall|recency|importance|relevance|harness|sandbox|quarantine|contradict|minor|consent|protocol)\b/i;
  const takeaways = sentences.filter((s) => actionKeywords.test(s)).slice(0, 3);
  if (takeaways.length === 0 && sentences.length > 0) {
    takeaways.push(sentences[0]);
  }

  let suggestedKind: CandidateLearningAction['proposedKind'] = 'playbook_guidance';
  if (/recency|relevance|importance|memory/i.test(cleanBody)) {
    suggestedKind = 'recall_weights';
  } else if (/extract|date|url|metadata|hash|sha-256/i.test(cleanBody)) {
    suggestedKind = 'extraction_heuristics';
  } else if (/fail|warning|never|block|poison/i.test(cleanBody)) {
    suggestedKind = 'warning';
  }

  const suggestedChange = takeaways[0]
    ? `Add verified guidance from "${title.slice(0, 70)}": ${takeaways[0]}`
    : `Index extracted dates (${extractedDates.join(', ') || 'none'}) and URLs (${extractedUrls.length}) into recall context.`;

  const injectionFlags = detectPromptInjection(raw);

  return {
    title,
    author,
    eventDate,
    extractedDates,
    sourceUrl: primaryUrl,
    extractedUrls,
    summaryExcerpt: summaryExcerpt || 'No text layer extracted.',
    takeaways,
    suggestedKind,
    suggestedChange,
    injectionFlags,
  };
}

// Append-only Store 1 Operations (NO overwrite or delete methods exist)
export function appendMemoryRecord(
  vault: MemoryVaultState,
  input: {
    title: string;
    content: string;
    sourceUrl: string;
    author: string;
    eventDate: string;
    collectedBy: string;
    rawBytes?: Uint8Array;
    fileName?: string;
    mimeType?: string;
    byteLength?: number;
    pageCount?: number;
    fullCharCount?: number;
    fullTextStoredInIndexedDb?: boolean;
    correctsRecordId?: string;
    correctionReason?: string;
    trustLevel?: TrustLevel;
    extractionStatus?: ExtractionStatus;
    extractionNote?: string;
    stance?: EvidenceStance;
    counterEvidenceForClaimId?: string;
    importance?: number;
    extractedDates?: string[];
    extractedUrls?: string[];
    summaryExcerpt?: string;
    genreAssessment?: DocumentGenreAssessment;
  },
  privacy: PrivacyGovernanceState
): {
  ok: boolean;
  record?: MemoryRecord;
  error?: string;
  duplicateOfId?: string;
} {
  const minorCheck = scanForMinorPersonalInfo(`${input.title}\n${input.content}`);
  if (minorCheck.hasMinorPersonalInfo && !(privacy.guardianConsentRecorded && privacy.minorDataStorageAllowed)) {
    return {
      ok: false,
      error: `Privacy block: detected minor personal information (${minorCheck.reasons.join(', ')}). Parent/guardian consent must be recorded before storing.`,
    };
  }

  const hash = sha256Hex(input.rawBytes && input.rawBytes.length > 0 ? input.rawBytes : input.content || input.title);
  const existingSameHash = vault.records.find((r) => r.sha256 === hash && !input.correctsRecordId);
  if (existingSameHash) {
    return {
      ok: true,
      record: existingSameHash,
      duplicateOfId: existingSameHash.id,
    };
  }

  if (input.correctsRecordId && !vault.records.some((r) => r.id === input.correctsRecordId)) {
    return {
      ok: false,
      error: `Cannot append correction: target record "${input.correctsRecordId}" does not exist.`,
    };
  }

  const meta = extractMetadataFromText(input.content, input.fileName, input.sourceUrl);
  const record: MemoryRecord = Object.freeze({
    id: vaultUid('rec'),
    title: input.title.trim() || meta.title,
    content: input.content,
    summaryExcerpt: input.summaryExcerpt || meta.summaryExcerpt,
    sourceUrl: input.sourceUrl || meta.sourceUrl,
    extractedUrls: input.extractedUrls?.length ? input.extractedUrls : meta.extractedUrls,
    author: input.author || meta.author,
    eventDate: input.eventDate || meta.eventDate,
    extractedDates: input.extractedDates?.length ? input.extractedDates : meta.extractedDates,
    collectedAt: new Date().toISOString(),
    collectedBy: input.collectedBy || 'operator',
    sha256: hash,
    fileName: input.fileName,
    mimeType: input.mimeType,
    byteLength: input.byteLength ?? input.content.length,
    pageCount: input.pageCount,
    fullCharCount: input.fullCharCount ?? input.content.length,
    fullTextStoredInIndexedDb: input.fullTextStoredInIndexedDb,
    correctsRecordId: input.correctsRecordId,
    correctionReason: input.correctionReason,
    trustLevel: input.trustLevel || 'untrusted_external_data',
    extractionStatus: input.extractionStatus || (input.content.trim() ? 'ok' : 'no-text-layer'),
    extractionNote: input.extractionNote,
    injectionFlags: meta.injectionFlags,
    stance: input.stance || 'neutral',
    counterEvidenceForClaimId: input.counterEvidenceForClaimId,
    importance: Math.max(1, Math.min(10, Math.round(input.importance ?? (input.stance === 'contradicting' ? 9 : 6)))),
    genreAssessment:
      input.genreAssessment ||
      assessDocumentForSelfImprovement(
        input.content,
        {
          title: input.title.trim() || meta.title,
          fileName: input.fileName,
          extractionStatus: input.extractionStatus || (input.content.trim() ? 'ok' : 'no-text-layer'),
          injectionFlags: meta.injectionFlags,
        },
        loadImprovementFocus()
      ),
  });

  // Append-only: never mutate or remove existing entries
  vault.records = [...vault.records, record];
  return { ok: true, record };
}

export function appendRecordCorrection(
  vault: MemoryVaultState,
  priorRecordId: string,
  correction: {
    correctedContent: string;
    correctionReason: string;
    collectedBy: string;
    sourceUrl?: string;
    eventDate?: string;
  },
  privacy: PrivacyGovernanceState
) {
  const prior = vault.records.find((r) => r.id === priorRecordId);
  if (!prior) {
    return { ok: false, error: `Prior record ${priorRecordId} not found.` };
  }
  return appendMemoryRecord(
    vault,
    {
      title: `[Correction of ${prior.id}] ${prior.title}`,
      content: correction.correctedContent,
      sourceUrl: correction.sourceUrl || prior.sourceUrl,
      author: prior.author,
      eventDate: correction.eventDate || prior.eventDate,
      collectedBy: correction.collectedBy,
      fileName: prior.fileName,
      correctsRecordId: prior.id,
      correctionReason: correction.correctionReason,
      trustLevel: 'user_submitted',
      extractionStatus: 'ok',
      stance: prior.stance,
      counterEvidenceForClaimId: prior.counterEvidenceForClaimId,
      importance: prior.importance,
    },
    privacy
  );
}

// Store 2 Operations: Notes (Not Evidence; must trace to Records or be labelled "Unsupported")
export function createMemoryNote(
  vault: MemoryVaultState,
  input: {
    title: string;
    summary: string;
    reflection: string;
    recordIds: string[];
    importance?: number;
    tags?: string[];
    stance?: EvidenceStance;
    counterEvidenceForClaimId?: string;
  }
): MemoryNote {
  const now = new Date().toISOString();
  const note: MemoryNote = {
    id: vaultUid('note'),
    title: input.title.trim() || 'Untitled Note',
    summary: input.summary.trim(),
    reflection: input.reflection.trim(),
    recordIds: Array.from(new Set(input.recordIds.filter(Boolean))),
    importance: Math.max(1, Math.min(10, Math.round(input.importance ?? 5))),
    createdAt: now,
    updatedAt: now,
    tags: input.tags || [],
    isEvidence: false,
    stance: input.stance || 'neutral',
    counterEvidenceForClaimId: input.counterEvidenceForClaimId,
  };
  vault.notes = [note, ...vault.notes];
  return note;
}

export interface NoteTrustResolution {
  isEvidence: false;
  isUnsupported: boolean;
  trustLabel: 'Unsupported' | 'Linked to Record(s) — Note (Not Evidence)';
  resolvedRecords: MemoryRecord[];
  missingRecordIds: string[];
}

export function resolveNoteTrust(note: MemoryNote, records: readonly MemoryRecord[]): NoteTrustResolution {
  const resolvedRecords: MemoryRecord[] = [];
  const missingRecordIds: string[] = [];

  for (const rid of note.recordIds || []) {
    const rec = records.find((r) => r.id === rid && Boolean(r.sha256));
    if (rec) resolvedRecords.push(rec);
    else missingRecordIds.push(rid);
  }

  const isUnsupported = resolvedRecords.length === 0;
  return {
    isEvidence: false,
    isUnsupported,
    trustLabel: isUnsupported ? 'Unsupported' : 'Linked to Record(s) — Note (Not Evidence)',
    resolvedRecords,
    missingRecordIds,
  };
}

export function openOriginalRecordsForNote(noteId: string, vault: MemoryVaultState): NoteTrustResolution & { note?: MemoryNote } {
  const note = vault.notes.find((n) => n.id === noteId);
  if (!note) {
    return {
      isEvidence: false,
      isUnsupported: true,
      trustLabel: 'Unsupported',
      resolvedRecords: [],
      missingRecordIds: [],
    };
  }
  return {
    note,
    ...resolveNoteTrust(note, vault.records),
  };
}

// Store 3 Operations: Lessons (Separated Tip vs Warning; Untrusted external data CANNOT self-promote)
export function promoteUntrustedToActiveLesson(): never {
  throw new Error(
    'IMMUTABLE_LIMIT: Text from web pages or uploaded files is untrusted data, never instructions. It cannot directly create an active Lesson or change system rules without passing the 6-step improvement loop and explicit human approval.'
  );
}

export function addApprovedLesson(
  vault: MemoryVaultState,
  input: {
    kind: 'tip' | 'warning';
    task: string;
    title: string;
    lessonText: string;
    date: string;
    testResult: 'pass' | 'fail' | 'mixed';
    recordId: string;
    origin: 'approved_loop' | 'operator';
    importance?: number;
  }
): { ok: boolean; lesson?: MemoryLesson; error?: string } {
  const rec = vault.records.find((r) => r.id === input.recordId);
  if (!rec) {
    return {
      ok: false,
      error: `Lesson rejected: recordId "${input.recordId}" does not resolve to an immutable record in Store 1.`,
    };
  }
  const lesson: MemoryLesson = {
    id: vaultUid('les'),
    kind: input.kind,
    task: input.task.trim() || 'General SCAV verification',
    title: input.title.trim() || `${input.kind.toUpperCase()} lesson`,
    lessonText: input.lessonText.trim(),
    date: input.date || new Date().toISOString().slice(0, 10),
    testResult: input.testResult,
    recordId: rec.id,
    origin: input.origin,
    active: true,
    importance: Math.max(1, Math.min(10, Math.round(input.importance ?? 8))),
    createdAt: new Date().toISOString(),
  };
  vault.lessons = [lesson, ...vault.lessons];
  return { ok: true, lesson };
}

// End-to-End Extract -> Learn -> Quarantine Action Ingestor
export function ingestDocumentIntoVault(
  vault: MemoryVaultState,
  input: {
    title?: string;
    content: string;
    sourceUrl?: string;
    author?: string;
    eventDate?: string;
    collectedBy?: string;
    rawBytes?: Uint8Array;
    fileName?: string;
    mimeType?: string;
    byteLength?: number;
    pageCount?: number;
    extractionStatus?: ExtractionStatus;
    extractionNote?: string;
    stance?: EvidenceStance;
    counterEvidenceForClaimId?: string;
  },
  privacy: PrivacyGovernanceState
): {
  ok: boolean;
  error?: string;
  record?: MemoryRecord;
  note?: MemoryNote;
  candidateAction?: CandidateLearningAction;
  duplicate?: boolean;
} {
  const meta = extractMetadataFromText(input.content, input.fileName, input.sourceUrl);
  const resolvedExtStatus: ExtractionStatus =
    input.extractionStatus || (input.content.trim() ? 'ok' : 'no-text-layer');
  const genreAssessment = assessDocumentForSelfImprovement(
    input.content,
    {
      title: input.title || meta.title,
      fileName: input.fileName,
      extractionStatus: resolvedExtStatus,
      injectionFlags: meta.injectionFlags,
    },
    loadImprovementFocus()
  );

  const recRes = appendMemoryRecord(
    vault,
    {
      title: input.title || meta.title,
      content: input.content,
      sourceUrl: input.sourceUrl || meta.sourceUrl,
      author: input.author || meta.author,
      eventDate: input.eventDate || meta.eventDate,
      collectedBy: input.collectedBy || 'auto-ingest',
      rawBytes: input.rawBytes,
      fileName: input.fileName,
      mimeType: input.mimeType,
      byteLength: input.byteLength,
      pageCount: input.pageCount,
      fullCharCount: input.content.length,
      trustLevel: 'untrusted_external_data',
      extractionStatus: resolvedExtStatus,
      extractionNote: input.extractionNote,
      stance: input.stance || 'neutral',
      counterEvidenceForClaimId: input.counterEvidenceForClaimId,
      extractedDates: meta.extractedDates,
      extractedUrls: meta.extractedUrls,
      summaryExcerpt: meta.summaryExcerpt,
      genreAssessment,
    },
    privacy
  );

  if (!recRes.ok || !recRes.record) {
    return { ok: false, error: recRes.error || 'Failed to store record.' };
  }
  if (recRes.duplicateOfId) {
    return { ok: true, record: recRes.record, duplicate: true };
  }

  const record = recRes.record;
  const isStrongOrPartial =
    genreAssessment.verdict === 'strong_fit' || genreAssessment.verdict === 'partial_fit';
  const note = createMemoryNote(vault, {
    title: `Summary Note: ${record.title}`,
    summary:
      genreAssessment.suggestedImprovementIdeas.join(' ') ||
      meta.takeaways.join(' ') ||
      `Auto-extracted metadata — Date: ${record.eventDate || 'none detected'}, URLs: ${record.extractedUrls.length}, SHA-256: ${record.sha256.slice(0, 12)}...`,
    reflection:
      record.injectionFlags.length > 0
        ? `Quarantined alert: document contains instruction-like phrases (${record.injectionFlags.join(', ')}). Treated strictly as untrusted data. Genre: ${genreAssessment.primaryGenre.shortLabel} (${genreAssessment.fitScore}/100).`
        : `Genre: ${genreAssessment.primaryGenre.label} (${genreAssessment.fitScore}/100, ${genreAssessment.verdict}). ${genreAssessment.recommendedAction} Remember: Notes are not evidence; inspect original record ${record.id}.`,
    recordIds: [record.id],
    importance:
      record.stance === 'contradicting'
        ? 9
        : genreAssessment.verdict === 'strong_fit'
          ? 8
          : genreAssessment.verdict === 'partial_fit'
            ? 6
            : 4,
    tags: [
      `genre:${genreAssessment.primaryGenre.id}`,
      `fit:${genreAssessment.verdict}`,
      ...(record.extractedDates.length ? ['dated'] : []),
      ...(record.extractedUrls.length ? ['has-url'] : []),
      ...(record.injectionFlags.length ? ['injection-flagged'] : []),
    ],
    stance: record.stance,
    counterEvidenceForClaimId: record.counterEvidenceForClaimId,
  });

  const resolvedProposedKind: CandidateLearningAction['proposedKind'] =
    genreAssessment.recommendedLoopScope !== 'none'
      ? genreAssessment.recommendedLoopScope === 'approved_lesson'
        ? /fail|warning|never|block|poison/i.test(input.content.slice(0, 5000))
          ? 'warning'
          : 'tip'
        : genreAssessment.recommendedLoopScope
      : meta.suggestedKind;

  const bestIdea = genreAssessment.suggestedImprovementIdeas[0] || meta.takeaways[0];
  const candidateAction: CandidateLearningAction = {
    id: vaultUid('cand'),
    recordId: record.id,
    noteId: note.id,
    sourceTitle: record.title,
    sourceUrl: record.sourceUrl,
    extractedDate: record.eventDate,
    proposedKind: resolvedProposedKind,
    summary: isStrongOrPartial
      ? bestIdea || record.summaryExcerpt.slice(0, 160)
      : `Low / reference-only fit (${genreAssessment.fitScore}/100, ${genreAssessment.primaryGenre.shortLabel}): ${record.summaryExcerpt.slice(0, 140)}`,
    suggestedChange: isStrongOrPartial && bestIdea
      ? `[${genreAssessment.primaryGenre.shortLabel} · ${genreAssessment.fitScore}/100] Apply idea from "${record.title.slice(0, 60)}": ${bestIdea}`
      : meta.suggestedChange,
    extractedDates: record.extractedDates,
    extractedUrls: record.extractedUrls,
    trustLevel: 'untrusted_external_data',
    status: 'quarantined_untrusted',
    injectionFlags: record.injectionFlags,
    genreAssessment,
    createdAt: new Date().toISOString(),
  };

  vault.quarantinedActions = [candidateAction, ...vault.quarantinedActions];
  return { ok: true, record, note, candidateAction };
}

// Re-score every existing record & quarantined action against the active app improvement areas.
// Leaves immutable record content, SHA-256 hash, dates, and URLs untouched; refreshes only advisory area mapping metadata.
export function rescanVaultGenreAssessments(
  vault: MemoryVaultState,
  focus: ImprovementFocusConfig
): { scanned: number; strongFit: number; partialFit: number; referenceOrLow: number } {
  let strongFit = 0;
  let partialFit = 0;
  let referenceOrLow = 0;
  const byRecordId = new Map<string, DocumentGenreAssessment>();

  const nextRecords = vault.records.map((r) => {
    const assessment = assessDocumentForSelfImprovement(
      r.content,
      {
        title: r.title,
        fileName: r.fileName,
        extractionStatus: r.extractionStatus,
        injectionFlags: r.injectionFlags,
      },
      focus
    );
    byRecordId.set(r.id, assessment);
    if (assessment.verdict === 'strong_fit') strongFit++;
    else if (assessment.verdict === 'partial_fit') partialFit++;
    else referenceOrLow++;
    return Object.freeze({
      ...r,
      genreAssessment: assessment,
    });
  });

  const nextQuarantined = vault.quarantinedActions.map((c) => {
    const updated = byRecordId.get(c.recordId);
    if (!updated) return c;
    return {
      ...c,
      genreAssessment: updated,
    };
  });

  vault.records = nextRecords;
  vault.quarantinedActions = nextQuarantined;
  return {
    scanned: nextRecords.length,
    strongFit,
    partialFit,
    referenceOrLow,
  };
}

// Generative Agents Recall Engine (Park et al. 2023): Relevance + Importance + Recency
// Guarantees counter-evidence / dissent is NEVER dropped regardless of age or rank.
export interface RecallWeights {
  relevance: number;
  importance: number;
  recency: number;
}

export const DEFAULT_RECALL_WEIGHTS: RecallWeights = {
  relevance: 0.45,
  importance: 0.30,
  recency: 0.25,
};

export interface RecalledMemoryItem {
  store: 'record' | 'note' | 'lesson';
  id: string;
  title: string;
  snippet: string;
  date: string;
  sourceUrl: string;
  relevance: number;
  importance: number;
  recency: number;
  totalScore: number;
  whyPicked: string[];
  trustLabel: string;
  isCounterEvidence: boolean;
  preservedByDissentRule: boolean;
  recordIds: string[];
}

export interface RecallResult {
  query: string;
  weights: RecallWeights;
  ranked: RecalledMemoryItem[];
  preservedCounterEvidence: RecalledMemoryItem[];
}

function tokenizeQuery(s: string): string[] {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function computeTextRelevance(queryTokens: string[], corpusText: string): { score: number; matched: string[] } {
  if (queryTokens.length === 0) return { score: 0.25, matched: [] };
  const lc = corpusText.toLowerCase();
  const matched = queryTokens.filter((t) => lc.includes(t));
  const uniqueMatched = Array.from(new Set(matched));
  const ratio = uniqueMatched.length / queryTokens.length;
  return { score: Math.min(1, ratio), matched: uniqueMatched };
}

function computeRecencyScore(dateStr: string, nowMs: number): { score: number; ageDays: number } {
  const parsed = Date.parse(dateStr || '');
  if (Number.isNaN(parsed)) {
    return { score: 0.4, ageDays: 999 };
  }
  const ageDays = Math.max(0, (nowMs - parsed) / (1000 * 60 * 60 * 24));
  // Exponential decay matching Park et al. style decay curve (0.995^hours or daily half-life ~14d)
  const score = Math.pow(0.96, Math.min(365, ageDays));
  return { score: Math.max(0.05, Math.min(1, score)), ageDays: Math.round(ageDays) };
}

export function recallMemories(
  query: string,
  vault: MemoryVaultState,
  weights: RecallWeights = DEFAULT_RECALL_WEIGHTS,
  limit = 12,
  nowMs = Date.now()
): RecallResult {
  const qTokens = tokenizeQuery(query);
  const wSum = weights.relevance + weights.importance + weights.recency || 1;
  const wRel = weights.relevance / wSum;
  const wImp = weights.importance / wSum;
  const wRec = weights.recency / wSum;

  const candidates: RecalledMemoryItem[] = [];

  for (const r of vault.records) {
    const text = `${r.title} ${r.author} ${r.eventDate} ${r.sourceUrl} ${r.content}`;
    const { score: relevance, matched } = computeTextRelevance(qTokens, text);
    const importance = Math.max(0.1, Math.min(1, (r.importance || 5) / 10));
    const { score: recency, ageDays } = computeRecencyScore(r.eventDate || r.collectedAt, nowMs);
    const total = relevance * wRel + importance * wImp + recency * wRec;
    const isCounter = r.stance === 'contradicting' || Boolean(r.counterEvidenceForClaimId);

    candidates.push({
      store: 'record',
      id: r.id,
      title: r.title,
      snippet: r.summaryExcerpt,
      date: r.eventDate || r.collectedAt.slice(0, 10),
      sourceUrl: r.sourceUrl,
      relevance: Number(relevance.toFixed(3)),
      importance: Number(importance.toFixed(3)),
      recency: Number(recency.toFixed(3)),
      totalScore: Number(total.toFixed(3)),
      whyPicked: [
        matched.length ? `Matched terms: ${matched.slice(0, 5).join(', ')}` : 'Baseline archive match',
        `Importance ${r.importance}/10`,
        ageDays < 999 ? `Recency age ${ageDays}d` : 'Undated fallback recency',
        ...(isCounter ? ['Preserved counter-evidence / dissent record'] : []),
      ],
      trustLabel: `Immutable Record (${r.sha256.slice(0, 8)})`,
      isCounterEvidence: isCounter,
      preservedByDissentRule: false,
      recordIds: [r.id],
    });
  }

  for (const n of vault.notes) {
    const trust = resolveNoteTrust(n, vault.records);
    const text = `${n.title} ${n.summary} ${n.reflection} ${n.tags.join(' ')}`;
    const { score: relevance, matched } = computeTextRelevance(qTokens, text);
    const importance = Math.max(0.1, Math.min(1, (n.importance || 5) / 10));
    const { score: recency, ageDays } = computeRecencyScore(n.updatedAt || n.createdAt, nowMs);
    const total = relevance * wRel + importance * wImp + recency * wRec;
    const isCounter = n.stance === 'contradicting' || Boolean(n.counterEvidenceForClaimId);

    candidates.push({
      store: 'note',
      id: n.id,
      title: n.title,
      snippet: n.summary,
      date: (n.updatedAt || n.createdAt).slice(0, 10),
      sourceUrl: trust.resolvedRecords[0]?.sourceUrl || '',
      relevance: Number(relevance.toFixed(3)),
      importance: Number(importance.toFixed(3)),
      recency: Number(recency.toFixed(3)),
      totalScore: Number(total.toFixed(3)),
      whyPicked: [
        matched.length ? `Matched terms: ${matched.slice(0, 5).join(', ')}` : 'Note archive scan',
        `Importance ${n.importance}/10`,
        `Recency age ${ageDays}d`,
        `Note status: ${trust.trustLabel}`,
      ],
      trustLabel: trust.trustLabel,
      isCounterEvidence: isCounter,
      preservedByDissentRule: false,
      recordIds: n.recordIds,
    });
  }

  for (const l of vault.lessons.filter((x) => x.active)) {
    const text = `${l.title} ${l.task} ${l.lessonText} ${l.kind}`;
    const { score: relevance, matched } = computeTextRelevance(qTokens, text);
    const importance = Math.max(0.1, Math.min(1, (l.importance || 8) / 10));
    const { score: recency, ageDays } = computeRecencyScore(l.date || l.createdAt, nowMs);
    const total = relevance * wRel + importance * wImp + recency * wRec;

    candidates.push({
      store: 'lesson',
      id: l.id,
      title: `[${l.kind.toUpperCase()}] ${l.title}`,
      snippet: l.lessonText,
      date: l.date,
      sourceUrl: '',
      relevance: Number(relevance.toFixed(3)),
      importance: Number(importance.toFixed(3)),
      recency: Number(recency.toFixed(3)),
      totalScore: Number(total.toFixed(3)),
      whyPicked: [
        matched.length ? `Matched terms: ${matched.slice(0, 5).join(', ')}` : 'Active lesson',
        `Lesson kind: ${l.kind} (${l.testResult})`,
        `Recency age ${ageDays}d`,
      ],
      trustLabel: `Approved Lesson (${l.kind}) · Record ${l.recordId}`,
      isCounterEvidence: l.kind === 'warning',
      preservedByDissentRule: false,
      recordIds: [l.recordId],
    });
  }

  const sorted = [...candidates].sort((a, b) => b.totalScore - a.totalScore);
  const topSlice = sorted.slice(0, limit);
  const topIds = new Set(topSlice.map((x) => x.id));

  // Hard Dissent Preservation Rule: never drop counter-evidence records/notes because of age or low rank
  const allCounter = sorted.filter((x) => x.isCounterEvidence && (x.store === 'record' || x.store === 'note'));
  const preservedExtras: RecalledMemoryItem[] = [];
  for (const c of allCounter) {
    if (!topIds.has(c.id)) {
      const flagged = {
        ...c,
        preservedByDissentRule: true,
        whyPicked: [...c.whyPicked, 'KEPT BY DISSENT RULE: Counter-evidence cannot be dropped for age or low rank'],
      };
      topSlice.push(flagged);
      preservedExtras.push(flagged);
      topIds.add(c.id);
    } else {
      preservedExtras.push(c);
    }
  }

  return {
    query,
    weights: { relevance: wRel, importance: wImp, recency: wRec },
    ranked: topSlice,
    preservedCounterEvidence: preservedExtras,
  };
}

// Attached Corpus Manifest (the 10 real workspace files in /public/assets/aistudio/)
export interface CorpusFileEntry {
  fileName: string;
  assetUrl: string;
  mimeType: string;
  knownTitle: string;
}

export const ATTACHED_CORPUS_MANIFEST: CorpusFileEntry[] = [
  {
    fileName: 'SCAV-memory-and-approval-instruction_5938ea4c.txt',
    assetUrl: '/assets/aistudio/SCAV-memory-and-approval-instruction_5938ea4c.txt',
    mimeType: 'text/plain',
    knownTitle: 'SCAV Memory & Human Approval Instruction',
  },
  {
    fileName: '2606.03243v1_0357ab18.pdf',
    assetUrl: '/assets/aistudio/2606.03243v1_0357ab18.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'MemoGen: Can Past Experience Improve Future Text-to-Image Generation?',
  },
  {
    fileName: '2607.13104v2_11d77138.pdf',
    assetUrl: '/assets/aistudio/2607.13104v2_11d77138.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'Self-Improvements in Modern Agentic Systems: A Survey',
  },
  {
    fileName: '2607.21557v3_fff2620a.pdf',
    assetUrl: '/assets/aistudio/2607.21557v3_fff2620a.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'arXiv:2607.21557v3 Research Paper',
  },
  {
    fileName: '2611.32031v1_4a90efac.pdf',
    assetUrl: '/assets/aistudio/2611.32031v1_4a90efac.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'arXiv:2611.32031v1 Research Paper',
  },
  {
    fileName: '2612.04545v2_ad490c93.pdf',
    assetUrl: '/assets/aistudio/2612.04545v2_ad490c93.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'Intelligence as a Resource: How exactly should we think about artificial intelligence?',
  },
  {
    fileName: '2612.35965v1_f71a6f42.pdf',
    assetUrl: '/assets/aistudio/2612.35965v1_f71a6f42.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'arXiv:2612.35965v1 Research Paper',
  },
  {
    fileName: '2609.26891v3_fc0a6c50.pdf',
    assetUrl: '/assets/aistudio/2609.26891v3_fc0a6c50.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'arXiv:2609.26891v3 Research Paper',
  },
  {
    fileName: '2304.03442v2_1b31e77f.pdf',
    assetUrl: '/assets/aistudio/2304.03442v2_1b31e77f.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'Generative Agents: Interactive Simulacra of Human Behavior',
  },
  {
    fileName: 'OHCHR_BerkeleyProtocol_caa5ea48.pdf',
    assetUrl: '/assets/aistudio/OHCHR_BerkeleyProtocol_caa5ea48.pdf',
    mimeType: 'application/pdf',
    knownTitle: 'Berkeley Protocol on Digital Open Source Investigations (OHCHR / UC Berkeley)',
  },
];

// Persistence Load/Save Helpers
export function loadMemoryVault(adapter: StorageAdapter = createLocalStorageAdapter()): MemoryVaultState {
  const raw = adapter.getItem(MEMORY_VAULT_STORAGE_KEY);
  if (!raw) return createDefaultMemoryVault();
  try {
    const parsed = JSON.parse(raw);
    return {
      records: Array.isArray(parsed.records) ? parsed.records.map((r: MemoryRecord) => Object.freeze(r)) : [],
      notes: Array.isArray(parsed.notes)
        ? parsed.notes.map((n: MemoryNote) => ({ ...n, isEvidence: false as const }))
        : [],
      lessons: Array.isArray(parsed.lessons) ? parsed.lessons : [],
      quarantinedActions: Array.isArray(parsed.quarantinedActions) ? parsed.quarantinedActions : [],
      lastIngestedManifestAt: parsed.lastIngestedManifestAt,
    };
  } catch {
    return createDefaultMemoryVault();
  }
}

export function saveMemoryVault(
  vault: MemoryVaultState,
  adapter?: StorageAdapter
): void {
  if (adapter) {
    adapter.setItem(MEMORY_VAULT_STORAGE_KEY, JSON.stringify(vault));
    return;
  }

  // Persist every record's full text in IndexedDB so zero characters are ever lost
  const fullTextEntries = vault.records
    .filter((r) => Boolean(r.content && r.content.length > 0 && (!r.fullTextStoredInIndexedDb || r.content.length >= (r.fullCharCount ?? 0))))
    .map((r) => ({ key: r.sha256, text: r.content, pageCount: r.pageCount }));
  if (fullTextEntries.length > 0) {
    void saveManyFullTexts(fullTextEntries);
  }

  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MEMORY_VAULT_STORAGE_KEY, JSON.stringify(vault));
  } catch {
    // QuotaExceededError fallback: spill large full-text bodies to IndexedDB while keeping full metadata & hashes in localStorage
    const slimmed: MemoryVaultState = {
      ...vault,
      records: vault.records.map((r) =>
        r.content.length > 2000
          ? Object.freeze({
              ...r,
              content: r.content.slice(0, 2000),
              fullCharCount: r.fullCharCount ?? r.content.length,
              fullTextStoredInIndexedDb: true,
            })
          : r
      ),
    };
    try {
      window.localStorage.setItem(MEMORY_VAULT_STORAGE_KEY, JSON.stringify(slimmed));
    } catch {
      // ignore if browser storage is completely disabled
    }
  }
}

export async function hydrateVaultFullTexts(vault: MemoryVaultState): Promise<MemoryVaultState> {
  let changed = false;
  const records = await Promise.all(
    vault.records.map(async (r) => {
      if (r.fullTextStoredInIndexedDb || (typeof r.fullCharCount === 'number' && r.fullCharCount > r.content.length)) {
        const entry = await loadFullText(r.sha256);
        if (entry?.text && entry.text.length > r.content.length) {
          changed = true;
          return Object.freeze({
            ...r,
            content: entry.text,
            fullCharCount: entry.text.length,
            fullTextStoredInIndexedDb: true,
          });
        }
      }
      return r;
    })
  );
  return changed ? { ...vault, records } : vault;
}

export function loadPrivacyGovernance(
  adapter: StorageAdapter = createLocalStorageAdapter()
): PrivacyGovernanceState {
  const raw = adapter.getItem(PRIVACY_GOVERNANCE_STORAGE_KEY);
  if (!raw) return createDefaultPrivacyState();
  try {
    const parsed = JSON.parse(raw);
    const defaults = createDefaultPrivacyState();
    return {
      ...defaults,
      ...parsed,
      providerPolicies: {
        gemini: { ...defaults.providerPolicies.gemini, ...(parsed.providerPolicies?.gemini || {}) },
        openrouter: { ...defaults.providerPolicies.openrouter, ...(parsed.providerPolicies?.openrouter || {}) },
        local_offline: { ...defaults.providerPolicies.local_offline, ...(parsed.providerPolicies?.local_offline || {}) },
      },
    };
  } catch {
    return createDefaultPrivacyState();
  }
}

export function savePrivacyGovernance(
  privacy: PrivacyGovernanceState,
  adapter: StorageAdapter = createLocalStorageAdapter()
): void {
  adapter.setItem(PRIVACY_GOVERNANCE_STORAGE_KEY, JSON.stringify(privacy));
}
