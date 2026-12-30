import JSZip from 'jszip';
import type { SourceCategory, SourceDoc } from '../types/investigation.ts';
import { computePubKey, norm, uid } from './scav.ts';
import { is7zDecoderAvailable, extract7zArchive } from './sevenZipDecoder.ts';
import { formatBytes, readFileInChunksAsArrayBuffer } from './chunkedFileReader.ts';

export type ExtractionStatus =
  | 'text-extracted'
  | 'no-text-layer-detected'
  | 'needs-extraction-review';

export type SourceRoute = 'USER' | 'ADJACENT' | 'SELF' | 'BOTH' | 'QUARANTINE';

export interface DesignationMeta {
  stage: 'grade10' | 'grade11' | 'grade12' | 'tertiary' | 'school' | 'unknown';
  phase: 'Foundation' | 'Intermediate' | 'Senior' | 'FET' | 'Tertiary' | 'Unknown';
  faculty: string;
  subject: string;
  language: string;
  languageLevel: 'HL' | 'FAL' | 'SAL' | 'n/a';
  docType: string;
  route: SourceRoute;
  decidedBy: 'A:manual' | 'B:code_or_isbn' | 'C:filename' | 'D:title_content' | 'E:language_keywords';
  confidence: number;
  needsReview: boolean;
  reason: string;
}

export interface FolderImportItemResult {
  relativePath: string;
  fileName: string;
  size: number;
  status: 'imported' | 'duplicate' | 'unsupported' | 'failed' | 'needs_decoder';
  extractionStatus?: ExtractionStatus;
  designation?: DesignationMeta;
  message: string;
}

export interface FolderImportSummary {
  total: number;
  imported: number;
  duplicates: number;
  unsupported: number;
  failed: number;
  needsReview: number;
  items: FolderImportItemResult[];
  docs: SourceDoc[];
}

const FACULTY_RULES: Array<{
  faculty: string;
  keywords: string[];
  codePrefixes: string[];
  route?: SourceRoute;
}> = [
  {
    faculty: 'School, Grade R to 12',
    keywords: ['national catalogue', 'revised catalogue', 'foundation phase', 'mind the gap', 'caps', 'senior certificate', 'folklore', 'south african sign language', 'sasl'],
    codePrefixes: [],
  },
  {
    faculty: 'Commerce / Economic and Management Sciences',
    keywords: ['accounting', 'rekeningkunde', 'auditing', 'taxation', 'finance', 'economics', 'ekonomie', 'business studies', 'besigheidstudies', 'marketing', 'supply chain', 'balance sheet', 'income statement', 'tourism', 'toerisme'],
    codePrefixes: ['acc', 'ecs', 'eco', 'fin', 'mnm', 'mar', 'hrm', 'tax'],
  },
  {
    faculty: 'Natural and Agricultural Sciences',
    keywords: ['mathematics', 'wiskunde', 'wiskundige geletterdheid', 'mathematical literacy', 'physical sciences', 'fisiese wetenskappe', 'life sciences', 'lewenswetenskappe', 'calculus', 'algebra', 'statistics', 'physics', 'chemistry', 'biology', 'geology', 'agriculture'],
    codePrefixes: ['mat', 'sta', 'phy', 'chm', 'bio', 'bch', 'gen', 'geo', 'agr'],
  },
  {
    faculty: 'Engineering and Built Environment',
    keywords: ['engineering', 'mechanics', 'thermodynamics', 'circuit', 'architecture', 'construction', 'quantity surveying', 'control systems', 'statics', 'fluid mechanics'],
    codePrefixes: ['eng', 'mec', 'ele', 'civ', 'che', 'ind'],
  },
  {
    faculty: 'Information Technology and Computing',
    keywords: ['computer science', 'information systems', 'software engineering', 'data science', 'programming', 'algorithm', 'database', 'cyber security', 'networking', 'information technology'],
    codePrefixes: ['cos', 'inf', 'csc', 'dat'],
  },
  {
    faculty: 'App Self-Development (route SELF)',
    keywords: ['reinforcement learning', 'markov decision process', 'bellman', 'q-learning', 'policy gradient', 'actor-critic', 'supervised machine learning', 'swarm intelligence', 'stigmergy', 'szepesvari', 'lindholm', 'bonabeau'],
    codePrefixes: [],
    route: 'SELF',
  },
  {
    faculty: 'Health Sciences',
    keywords: ['medicine', 'nursing', 'pharmacy', 'dentistry', 'anatomy', 'physiology', 'pathology', 'pharmacology', 'clinical', 'public health', 'epidemiology'],
    codePrefixes: ['anat', 'phys', 'path', 'pharm', 'nurs'],
  },
  {
    faculty: 'Humanities and Arts',
    keywords: ['afrikaans', 'english', 'isixhosa', 'isizulu', 'isindebele', 'sesotho', 'setswana', 'sepedi', 'siswati', 'tshivenda', 'xitsonga', 'south african sign language', 'history', 'geskiedenis', 'geography', 'aardrykskunde', 'literature', 'linguistics', 'philosophy', 'sociology', 'psychology', 'drama', 'poetry', 'novel', 'visual arts'],
    codePrefixes: ['afr', 'his', 'phi', 'psy', 'soc', 'pol', 'lin'],
  },
  {
    faculty: 'Law, Education and Theology',
    keywords: ['private law', 'public law', 'criminal law', 'constitutional law', 'jurisprudence', 'statute', 'pedagogy', 'curriculum studies', 'lesson plan', 'theology', 'biblical studies'],
    codePrefixes: ['edu', 'edp', 'bed', 'the', 'law'],
  },
];

function detectLanguage(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(rekeningkunde|wiskunde|wiskundige geletterdheid|ekonomie|huistaal|tweede addisionele|eerste addisionele|afrikaans|graad\s*\d+|nasienriglyn)\b/.test(lower)) return 'Afrikaans';
  if (/\b(isixhosa|molo|umfundi|ibanga)\b/.test(lower)) return 'isiXhosa';
  if (/\b(isizulu|sawubona|umfundi)\b/.test(lower)) return 'isiZulu';
  if (/\b(isindebele|lotjhani|salibonani)\b/.test(lower)) return 'isiNdebele';
  if (/\b(sesotho|lumela|moithuti)\b/.test(lower)) return 'Sesotho';
  if (/\b(setswana|dumela)\b/.test(lower)) return 'Setswana';
  if (/\b(sepedi|thobela|morutwana)\b/.test(lower)) return 'Sepedi';
  if (/\b(siswati|sanibonani)\b/.test(lower)) return 'siSwati';
  if (/\b(tshivenda|aa|ndaa)\b/.test(lower)) return 'Tshivenda';
  if (/\b(xitsonga|avuxeni)\b/.test(lower)) return 'Xitsonga';
  if (/\b(south african sign language|sasl)\b/.test(lower)) return 'South African Sign Language';
  return 'English';
}

export function inferMeta(
  fileName: string,
  relativePath: string,
  extractedText: string,
  manualOverride?: Partial<DesignationMeta>
): DesignationMeta {
  const nameLower = `${fileName} ${relativePath}`.toLowerCase();
  const sample = `${fileName} ${extractedText.slice(0, 6000)}`.toLowerCase();

  if (manualOverride?.faculty && manualOverride?.stage) {
    return {
      stage: manualOverride.stage,
      phase: manualOverride.phase || 'Unknown',
      faculty: manualOverride.faculty,
      subject: manualOverride.subject || fileName,
      language: manualOverride.language || detectLanguage(sample),
      languageLevel: manualOverride.languageLevel || 'n/a',
      docType: manualOverride.docType || 'manual',
      route: manualOverride.route || 'USER',
      decidedBy: 'A:manual',
      confidence: 1,
      needsReview: false,
      reason: 'User-confirmed label (priority A)',
    };
  }

  let stage: DesignationMeta['stage'] = 'unknown';
  let phase: DesignationMeta['phase'] = 'Unknown';
  let faculty = 'Unassigned';
  let subject = fileName.replace(/\.[^.]+$/, '');
  let languageLevel: DesignationMeta['languageLevel'] = 'n/a';
  let docType = 'document';
  let decidedBy: DesignationMeta['decidedBy'] = 'E:language_keywords';
  let confidence = 0.45;
  const reasons: string[] = [];

  const language = detectLanguage(sample);

  // Step B: ISBN or university course code (e.g., MAT1511, ECS2601, ACC1)
  const courseCodeMatch = `${fileName} ${extractedText.slice(0, 1200)}`.match(/\b([A-Z]{3,5})(\d{3,4})\b/);
  if (courseCodeMatch) {
    const prefix = courseCodeMatch[1].toLowerCase();
    const yearDigit = courseCodeMatch[2][0];
    const matchedFac = FACULTY_RULES.find((r) => r.codePrefixes.includes(prefix));
    if (matchedFac) {
      faculty = matchedFac.faculty;
      stage = 'tertiary';
      phase = 'Tertiary';
      decidedBy = 'B:code_or_isbn';
      confidence = 0.92;
      reasons.push(`course code ${courseCodeMatch[0]} (year ${yearDigit})`);
    }
  }

  // Step C: Filename clues (MTG, P1/P2/P3, HL/FAL/SAL, Grade 10-12)
  if (/\bmtg\b|mind the gap/i.test(nameLower)) {
    stage = 'grade12';
    phase = 'FET';
    docType = 'study guide (Mind the Gap)';
    if (decidedBy === 'E:language_keywords') decidedBy = 'C:filename';
    confidence = Math.max(confidence, 0.93);
    reasons.push('MTG filename clue');
  }
  if (/\b(gr|grade|graad)\s*12\b/i.test(nameLower) || /\b20\d{2}\b.*\b(may|june|nov)\b/i.test(nameLower)) {
    stage = 'grade12';
    phase = 'FET';
    if (decidedBy === 'E:language_keywords') decidedBy = 'C:filename';
    confidence = Math.max(confidence, 0.9);
    reasons.push('Grade 12 / exam session clue');
  } else if (/\b(gr|grade|graad)\s*11\b/i.test(nameLower)) {
    stage = 'grade11';
    phase = 'FET';
    if (decidedBy === 'E:language_keywords') decidedBy = 'C:filename';
    confidence = Math.max(confidence, 0.88);
  } else if (/\b(gr|grade|graad)\s*10\b/i.test(nameLower)) {
    stage = 'grade10';
    phase = 'FET';
    if (decidedBy === 'E:language_keywords') decidedBy = 'C:filename';
    confidence = Math.max(confidence, 0.88);
  } else if (/\b(gr|grade|graad)\s*([7-9])\b/i.test(nameLower)) {
    stage = 'school';
    phase = 'Senior';
    if (decidedBy === 'E:language_keywords') decidedBy = 'C:filename';
    confidence = Math.max(confidence, 0.85);
  } else if (/\b(gr|grade|graad)\s*([4-6])\b/i.test(nameLower)) {
    stage = 'school';
    phase = 'Intermediate';
    if (decidedBy === 'E:language_keywords') decidedBy = 'C:filename';
    confidence = Math.max(confidence, 0.85);
  } else if (/\b(gr|grade|graad)\s*([1-3])\b/i.test(nameLower) || /\b(gr|grade|graad)\s*r\b|foundation phase/i.test(nameLower)) {
    stage = 'school';
    phase = 'Foundation';
    if (decidedBy === 'E:language_keywords') decidedBy = 'C:filename';
    confidence = Math.max(confidence, 0.85);
  }

  if (/\bhl\b|home language|huistaal/i.test(sample)) languageLevel = 'HL';
  else if (/\bfal\b|first additional|eerste addisionele/i.test(sample)) languageLevel = 'FAL';
  else if (/\bsal\b|second additional|tweede addisionele/i.test(sample)) languageLevel = 'SAL';

  if (/\b(mg|memo|memorandum|marking guideline|nasienriglyn)\b/i.test(nameLower)) docType = 'marking guideline';
  else if (/\bp[123]\b|paper\s*[123]/i.test(nameLower)) docType = 'exam paper';

  // Step D & E: Faculty keyword scoring
  let bestScore = 0;
  let bestFac: (typeof FACULTY_RULES)[number] | null = null;
  for (const rule of FACULTY_RULES) {
    const hits = rule.keywords.filter((kw) => sample.includes(kw)).length;
    if (hits > bestScore) {
      bestScore = hits;
      bestFac = rule;
    }
  }
  if (bestFac && faculty === 'Unassigned' && bestScore > 0) {
    faculty = bestFac.faculty;
    if (decidedBy === 'E:language_keywords' && bestScore >= 2) {
      decidedBy = 'D:title_content';
    }
    confidence = Math.max(confidence, Math.min(0.88, 0.52 + bestScore * 0.1));
    reasons.push(`${bestScore} faculty keyword hit(s)`);
    if (bestFac.route === 'SELF') {
      stage = 'tertiary';
      phase = 'Tertiary';
    }
  }

  if (stage === 'unknown' && /\b(undergraduate|honours|masters|doctoral|thesis|dissertation|lecturer|semester|nqf)\b/i.test(sample)) {
    stage = 'tertiary';
    phase = 'Tertiary';
    confidence = Math.max(confidence, 0.78);
    reasons.push('tertiary keyword match');
  }

  // Routing: USER vs SELF vs QUARANTINE
  let route: SourceRoute = 'USER';
  if (faculty.includes('route SELF') || bestFac?.route === 'SELF') {
    route = 'SELF';
  } else if (confidence < 0.65 || faculty === 'Unassigned') {
    route = 'QUARANTINE';
  } else if (stage === 'tertiary' && /pedagogy|teaching|source verification/.test(sample)) {
    route = 'BOTH';
  }

  const needsReview = confidence < 0.9 || faculty === 'Unassigned' || stage === 'unknown';

  return {
    stage,
    phase,
    faculty,
    subject,
    language,
    languageLevel,
    docType,
    route,
    decidedBy,
    confidence: Number(confidence.toFixed(2)),
    needsReview,
    reason: reasons.length ? reasons.join('; ') : 'Best keyword/language estimate — human review advised.',
  };
}

function stripActiveMarkup(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripRtf(raw: string): string {
  return raw
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\[a-z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PdfExtractionResult {
  text: string;
  status: ExtractionStatus;
  pageCount: number;
  charCount: number;
}

export async function extractPdfText(
  buffer: ArrayBuffer,
  options?: { onPageProgress?: (page: number, totalPages: number) => void }
): Promise<PdfExtractionResult> {
  try {
    const PromiseWithTry = Promise as unknown as {
      try?: <T, A extends unknown[]>(fn: (...args: A) => T | PromiseLike<T>, ...args: A) => Promise<T>;
    };
    if (typeof PromiseWithTry.try !== 'function') {
      PromiseWithTry.try = function <T, A extends unknown[]>(
        fn: (...args: A) => T | PromiseLike<T>,
        ...args: A
      ): Promise<T> {
        return new Promise<T>((resolve, reject) => {
          try {
            resolve(fn(...args));
          } catch (err) {
            reject(err);
          }
        });
      };
    }
    const isBrowser = typeof window !== 'undefined';
    const legacyPdfModulePath = ['pdfjs-dist', 'legacy', 'build', 'pdf.mjs'].join('/');
    const pdfjs = isBrowser
      ? await import('pdfjs-dist')
      : ((await import(/* @vite-ignore */ legacyPdfModulePath)) as typeof import('pdfjs-dist'));
    if (pdfjs?.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
      if (isBrowser) {
        try {
          const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
          if (workerMod?.default) pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
        } catch {
          pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        }
      } else {
        const legacyWorkerModulePath = ['pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs'].join('/');
        try {
          if (typeof import.meta.resolve === 'function') {
            pdfjs.GlobalWorkerOptions.workerSrc = import.meta.resolve(legacyWorkerModulePath);
          } else {
            pdfjs.GlobalWorkerOptions.workerSrc = legacyWorkerModulePath;
          }
        } catch {
          pdfjs.GlobalWorkerOptions.workerSrc = legacyWorkerModulePath;
        }
      }
    }
    // Clone bytes before passing to PDF.js so its Web Worker cannot transfer/detach the caller's ArrayBuffer.
    const pdfBytes = new Uint8Array(buffer.slice(0));
    const doc = await pdfjs.getDocument({
      data: pdfBytes,
      useSystemFonts: true,
      verbosity: 0,
    }).promise;
    const totalPages = doc.numPages;
    const chunks: string[] = [];
    for (let i = 1; i <= totalPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      const pageStr = tc.items
        .map((it: unknown) => (typeof (it as { str?: unknown })?.str === 'string' ? String((it as { str?: string }).str) : ''))
        .join(' ')
        .trim();
      if (pageStr) chunks.push(`[p.${i}] ${pageStr}`);
      options?.onPageProgress?.(i, totalPages);
      if (i % 5 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    const text = chunks.join('\n\n').trim();
    if (text.length < 30) {
      return { text: '', status: 'no-text-layer-detected', pageCount: totalPages, charCount: 0 };
    }
    return { text, status: 'text-extracted', pageCount: totalPages, charCount: text.length };
  } catch (err) {
    console.warn('[extractPdfText] PDF extraction error:', err);
    return { text: '', status: 'needs-extraction-review', pageCount: 0, charCount: 0 };
  }
}

async function extractOfficeXmlText(buffer: ArrayBuffer, ext: string): Promise<{ text: string; status: ExtractionStatus }> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    if (ext === 'xlsx') {
      const decode = (s: string) =>
        s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
      const sharedStrings: string[] = [];
      const ssFile = zip.file('xl/sharedStrings.xml');
      if (ssFile) {
        const ssXml = await ssFile.async('string');
        for (const si of ssXml.match(/<si\b[\s\S]*?<\/si>/gi) || []) {
          const val = (si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/gi) || [])
            .map((t) => decode(t.replace(/<[^>]+>/g, '')))
            .join('')
            .replace(/\s+/g, ' ')
            .trim();
          sharedStrings.push(val);
        }
      }
      const sheets = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k)).sort();
      const lines: string[] = [];
      for (const s of sheets) {
        const xml = await zip.files[s].async('string');
        for (const row of xml.match(/<row\b[\s\S]*?<\/row>/gi) || []) {
          const vals: string[] = [];
          for (const cell of row.match(/<c\b[\s\S]*?<\/c>/gi) || []) {
            const ct = cell.match(/\bt="([^"]+)"/i)?.[1] || '';
            if (ct === 'inlineStr') {
              const t = cell.match(/<t\b[^>]*>([\s\S]*?)<\/t>/i)?.[1];
              if (t) vals.push(decode(t).trim());
            } else {
              const v = cell.match(/<v>([\s\S]*?)<\/v>/i)?.[1]?.trim();
              if (!v) continue;
              if (ct === 's') {
                const idx = parseInt(v, 10);
                if (!Number.isNaN(idx) && sharedStrings[idx]) vals.push(sharedStrings[idx]);
              } else {
                vals.push(decode(v));
              }
            }
          }
          const line = vals.filter(Boolean).join(' | ').trim();
          if (line) lines.push(line);
        }
      }
      const combined = lines.length > 0 ? lines.join('\n') : sharedStrings.filter(Boolean).join('\n');
      return combined.trim()
        ? { text: combined, status: 'text-extracted' }
        : { text: '', status: 'no-text-layer-detected' };
    }
    const targetRegex =
      ext === 'docx'
        ? /^word\/document\.xml$/i
        : /^ppt\/slides\/slide\d+\.xml$/i;
    const files = Object.keys(zip.files).filter((k) => targetRegex.test(k)).sort();
    if (!files.length) return { text: '', status: 'needs-extraction-review' };
    const parts: string[] = [];
    for (const f of files) {
      const xml = await zip.files[f].async('string');
      const plain = xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (plain) parts.push(plain);
    }
    const combined = parts.join('\n').trim();
    return combined
      ? { text: combined, status: 'text-extracted' }
      : { text: '', status: 'no-text-layer-detected' };
  } catch {
    return { text: '', status: 'needs-extraction-review' };
  }
}

export async function extractSingleFileBytes(
  fileName: string,
  buffer: ArrayBuffer
): Promise<{
  supported: boolean;
  text: string;
  extractionStatus: ExtractionStatus;
  pageCount?: number;
  note?: string;
}> {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (['txt', 'md', 'csv', 'json', 'log'].includes(ext)) {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(buffer).trim();
    return {
      supported: true,
      text: raw,
      extractionStatus: raw.length > 0 ? 'text-extracted' : 'no-text-layer-detected',
    };
  }
  if (['html', 'htm', 'xml'].includes(ext)) {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    const clean = stripActiveMarkup(raw);
    return {
      supported: true,
      text: clean,
      extractionStatus: clean.length > 0 ? 'text-extracted' : 'no-text-layer-detected',
    };
  }
  if (ext === 'rtf') {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    const clean = stripRtf(raw);
    return {
      supported: true,
      text: clean,
      extractionStatus: clean.length > 0 ? 'text-extracted' : 'no-text-layer-detected',
    };
  }
  if (ext === 'pdf') {
    const res = await extractPdfText(buffer);
    return {
      supported: true,
      text: res.text,
      extractionStatus: res.status,
      pageCount: res.pageCount || undefined,
      note:
        res.status === 'no-text-layer-detected'
          ? 'Scanned PDF / no text layer detected — OCR review needed.'
          : res.status === 'needs-extraction-review'
          ? 'PDF could not be parsed cleanly — needs review.'
          : res.pageCount
          ? `Extracted ${res.pageCount} PDF page(s) with [p.N] citation anchors.`
          : undefined,
    };
  }
  if (['docx', 'pptx', 'xlsx'].includes(ext)) {
    const res = await extractOfficeXmlText(buffer, ext);
    return {
      supported: true,
      text: res.text,
      extractionStatus: res.status,
    };
  }
  if (ext === 'xls') {
    return {
      supported: false,
      text: '',
      extractionStatus: 'needs-extraction-review',
      note: 'Legacy binary Excel (.xls) — re-save as .xlsx or .csv to extract cleanly.',
    };
  }
  if (['mp3', 'wav', 'm4a', 'ogg'].includes(ext)) {
    return {
      supported: false,
      text: '',
      extractionStatus: 'needs-extraction-review',
      note: `Audio file (.${ext}) — import in Audio Intelligence instead of text extraction.`,
    };
  }
  return {
    supported: false,
    text: '',
    extractionStatus: 'needs-extraction-review',
    note: `Unsupported file type ".${ext || 'unknown'}"`,
  };
}

export async function processFolderOrFiles(
  fileList: File[],
  existingDocs: SourceDoc[],
  opts: {
    archivePassword?: string; // ephemeral in-memory only; never stored, never logged
    onProgress?: (current: number, total: number, label: string) => void;
    onFileProgress?: (percent: number, label: string) => void;
    shouldPause?: () => boolean;
    shouldCancel?: () => boolean;
  } = {}
): Promise<FolderImportSummary> {
  const seenKeys = new Set<string>();
  for (const d of existingDocs) {
    seenKeys.add(norm(d.title));
    if (d.url) seenKeys.add(d.url.toLowerCase());
  }

  const items: FolderImportItemResult[] = [];
  const docs: SourceDoc[] = [];
  let imported = 0;
  let duplicates = 0;
  let unsupported = 0;
  let failed = 0;
  let needsReview = 0;

  const waitWhilePaused = async () => {
    while (opts.shouldPause?.() && !opts.shouldCancel?.()) {
      await new Promise((r) => setTimeout(r, 150));
    }
  };

  const handleEntry = async (fileName: string, relPath: string, size: number, getBytes: () => Promise<ArrayBuffer>) => {
    const ext = (fileName.split('.').pop() || '').toLowerCase();

    if (ext === '7z') {
      const decoderAvailable = await is7zDecoderAvailable();
      if (!decoderAvailable) {
        items.push({
          relativePath: relPath,
          fileName,
          size,
          status: 'needs_decoder',
          extractionStatus: 'needs-extraction-review',
          message:
            '7-Zip WASM decoder (/decoders/7z-wasm/7zz.wasm) was not detected. Please ensure decoder assets are present or extract the .7z archive to a folder before importing.',
        });
        unsupported++;
        return;
      }

      try {
        opts.onProgress?.(
          imported + unsupported + duplicates + failed,
          Math.max(1, fileList.length),
          `Decrypting & extracting "${fileName}"...`
        );
        const buf = await getBytes();
        const decodeRes = await extract7zArchive(buf, fileName, opts.archivePassword);

        if (!decodeRes.success) {
          if (decodeRes.needsPassword) {
            items.push({
              relativePath: relPath,
              fileName,
              size,
              status: 'needs_decoder',
              extractionStatus: 'needs-extraction-review',
              message:
                decodeRes.error ||
                `Archive "${fileName}" is password-protected or requires a different password.`,
            });
            needsReview++;
          } else {
            items.push({
              relativePath: relPath,
              fileName,
              size,
              status: 'failed',
              message: decodeRes.error || `Could not extract 7z archive "${fileName}".`,
            });
            failed++;
          }
          return;
        }

        // Successfully extracted! Process every extracted file recursively
        for (const arcFile of decodeRes.files) {
          await waitWhilePaused();
          if (opts.shouldCancel?.()) return;
          const innerRel = `${relPath}/${arcFile.relativePath}`;
          await handleEntry(arcFile.name, innerRel, arcFile.size, async () => arcFile.buffer);
        }
        return;
      } catch (err: any) {
        items.push({
          relativePath: relPath,
          fileName,
          size,
          status: 'failed',
          message: `Failed to unpack .7z archive "${fileName}": ${err?.message || 'unknown decoder error'}`,
        });
        failed++;
        return;
      }
    }

    if (ext === 'zip') {
      try {
        const buf = await getBytes();
        const zip = await JSZip.loadAsync(buf);
        const entries = Object.values(zip.files).filter((f) => !f.dir);
        for (const zEntry of entries) {
          await waitWhilePaused();
          if (opts.shouldCancel?.()) return;
          const innerName = zEntry.name.split('/').pop() || zEntry.name;
          const innerRel = `${relPath}/${zEntry.name}`;
          await handleEntry(innerName, innerRel, 0, () => zEntry.async('arraybuffer'));
        }
        return;
      } catch (err: any) {
        items.push({
          relativePath: relPath,
          fileName,
          size,
          status: 'failed',
          message: `Could not open ZIP archive: ${err?.message || 'corrupt or encrypted ZIP'}`,
        });
        failed++;
        return;
      }
    }

    const normTitleKey = norm(fileName);
    const pathKey = `local://${relPath.toLowerCase()}`;
    if (seenKeys.has(normTitleKey) || seenKeys.has(pathKey)) {
      duplicates++;
      items.push({
        relativePath: relPath,
        fileName,
        size,
        status: 'duplicate',
        message: 'Skipped duplicate (already in case or batch).',
      });
      return;
    }

    try {
      const buf = await getBytes();
      const extracted = await extractSingleFileBytes(fileName, buf);
      if (!extracted.supported) {
        unsupported++;
        items.push({
          relativePath: relPath,
          fileName,
          size,
          status: 'unsupported',
          extractionStatus: extracted.extractionStatus,
          message: extracted.note || 'Unsupported file format.',
        });
        return;
      }

      const meta = inferMeta(fileName, relPath, extracted.text);
      if (meta.needsReview) needsReview++;

      const headerBlock = [
        `[Provenance: ${relPath}]`,
        `[Extraction: ${extracted.extractionStatus}]`,
        `[Designation: ${meta.stage} / ${meta.faculty} / ${meta.language}${meta.languageLevel !== 'n/a' ? ' ' + meta.languageLevel : ''} / route ${meta.route} / conf ${meta.confidence}${meta.needsReview ? ' / needs_review' : ''}]`,
        extracted.note ? `[Note: ${extracted.note}]` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const docText = extracted.text
        ? `${headerBlock}\n\n${extracted.text}`
        : `${headerBlock}\n\npending_ingest — no extractable text layer found yet.`;

      const category: SourceCategory = meta.stage === 'tertiary' ? 'academic' : 'institutional';
      const newDoc: SourceDoc = {
        id: 'fld_' + uid(),
        title: fileName,
        url: pathKey,
        provider: `Folder Import · ${meta.faculty} (${meta.route})`,
        root: relPath.includes('/') ? relPath.split('/')[0] : 'Local Folder',
        date: new Date().toISOString().slice(0, 10),
        category,
        ret: extracted.text.length > 600 ? 'full' : extracted.text.length > 0 ? 'abstract' : 'headline',
        text: docText,
        pubKey: computePubKey({ url: pathKey, title: fileName, date: '' }),
        ingestedAt: new Date().toISOString(),
        extracted: false,
        pageCount: extracted.pageCount,
      };

      seenKeys.add(normTitleKey);
      seenKeys.add(pathKey);
      docs.push(newDoc);
      imported++;
      items.push({
        relativePath: relPath,
        fileName,
        size,
        status: 'imported',
        extractionStatus: extracted.extractionStatus,
        designation: meta,
        message: extracted.note || `Routed → ${meta.route} (${meta.faculty})`,
      });
    } catch (err: any) {
      failed++;
      items.push({
        relativePath: relPath,
        fileName,
        size,
        status: 'failed',
        extractionStatus: 'needs-extraction-review',
        message: err?.message || 'Unexpected error reading file.',
      });
    }
  };

  for (let i = 0; i < fileList.length; i++) {
    await waitWhilePaused();
    if (opts.shouldCancel?.()) break;
    const f = fileList[i];
    const rel = (f as any).webkitRelativePath || f.name;
    opts.onProgress?.(i + 1, fileList.length, rel);
    await handleEntry(f.name, rel, f.size, () =>
      readFileInChunksAsArrayBuffer(f, {
        shouldCancel: opts.shouldCancel,
        onProgress: (p) => {
          opts.onFileProgress?.(
            p.percent,
            `Reading ${f.name} (${p.percent}% · ${formatBytes(p.loadedBytes)} / ${formatBytes(p.totalBytes)})`
          );
        },
      })
    );
  }

  return {
    total: items.length,
    imported,
    duplicates,
    unsupported,
    failed,
    needsReview,
    items,
    docs,
  };
}
