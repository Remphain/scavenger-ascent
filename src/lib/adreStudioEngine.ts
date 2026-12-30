import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import type {
  AdreCrossSourceProfile,
  AdreNarrativeProfile,
  AdreStudioDocument,
} from '../types/adre.ts';
import { evaluateAdreSafetyGate } from './adreRules.ts';
import {
  formatBytes,
  readFileInChunksAsArrayBuffer,
  readFileInChunksAsText,
} from './chunkedFileReader.ts';

// Configure local bundled PDF.js worker (no external CDN dependency — works offline & in standalone APK)
if (typeof window !== 'undefined' && pdfjsLib?.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

const STOPWORDS = new Set([
  'of', 'in', 'on', 'at', 'to', 'by', 'as', 'or', 'an', 'is', 'it', 'be', 'he', 'we', 'us',
  'my', 'me', 'up', 'no', 'so', 'if', 'do', 'go', 'oh', 'ah', 'she', 'him', 'her', 'his', 'our',
  'the', 'and', 'for', 'that', 'this', 'with', 'you', 'your', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'what', 'when', 'where', 'which', 'who', 'why', 'how',
  'all', 'any', 'can', 'could', 'did', 'does', 'doing', 'done', 'will', 'would', 'should',
  'there', 'their', 'they', 'them', 'then', 'than', 'into', 'onto', 'upon', 'about', 'after',
  'before', 'between', 'under', 'over', 'again', 'further', 'once', 'here', 'more', 'most',
  'other', 'some', 'such', 'only', 'same', 'very', 'just', 'like', 'also', 'well', 'even',
  'out', 'off', 'away', 'back', 'down', 'around', 'through', 'looks', 'look', 'looking',
  'turns', 'turn', 'turning', 'walks', 'walk', 'walking', 'stands', 'stand', 'sits', 'sit',
  'stares', 'stare', 'eyes', 'head', 'hand', 'hands', 'face', 'door', 'room', 'beat',
  'page', 'ext', 'int', 'day', 'night', 'cut', 'fade', 'scene', 'cont', 'contd',
  'greetings', 'hello', 'hey', 'morning', 'afternoon', 'evening', 'howzit', 'thanks', 'thank',
  'please', 'okay', 'yeah', 'yes', 'continued', 'revision', 'revisions', 'every', 'yellow',
  'blue', 'pink', 'draft', 'shooting', 'script', 'omitted',
  // Office / ZIP / XML artifact noise
  'xmlpk', 'relspk', 'rels', 'workbook', 'docprops', 'worksheets', 'worksheet', 'sheet1',
  'sheet2', 'sheet3', 'sharedstrings', 'contenttypes', 'types', 'xlstyles', 'pkxl', 'styles',
  'xmlns', 'override', 'relationship', 'relationships', 'partname', 'contenttype', 'shared',
  'strings', 'core', 'props', 'theme', 'theme1', 'customxml', 'calcchain',
  // Common Afrikaans / study-guide boilerplate words
  'van', 'die', 'het', 'nie', 'een', 'vir', 'met', 'oor', 'wat', 'ook', 'kan', 'word',
  'uit', 'maar', 'tot', 'aan', 'hulle', 'hierdie', 'daardie', 'activity', 'memorandum',
  'question', 'questions', 'answer', 'answers', 'chapter', 'section', 'figure', 'table',
  'step', 'hint', 'example', 'note', 'notes', 'page', 'pages', 'grade', 'grades',
]);

const NON_SPEAKER_CUE_RE =
  /^(?:FADE(?:\s+(?:IN|OUT|TO))?|CUT(?:\s+TO)?|SMASH\s+CUT|MATCH\s+CUT|JUMP\s+CUT|DISSOLVE(?:\s+TO)?|WIPE\s+TO|CROSS\s+DISSOLVE|BACK\s+TO|INTERCUT|MONTAGE|SERIES\s+OF\s+SHOTS|WE\s+(?:SEE|HEAR|FOLLOW|MOVE|PULL|PUSH)|CLOSE\s+(?:ON|UP)|ANGLE\s+ON|OVER\s+ON|POV|INSERT|SUPER|TITLE|CARD|END|THE\s+END|CONTINUED|CONT'?D|MORE|LATER|MOMENTS\s+LATER|TIME\s+CUT|FLASHBACK|FLASHFORWARD|BEGIN|INT|EXT|INT\.\/EXT|I\/E|IN\s+THE\s+RING|CHAPTER|SECTION|PAGE|PART|UNIT|MODULE|ACTIVITY|EXERCISE|QUESTION|ANSWER|MEMORANDUM|MARKING\s+GUIDELINE|TABLE\s+OF\s+CONTENTS|CONTENTS|INDEX|APPENDIX|GLOSSARY|BIBLIOGRAPHY|REFERENCES|INTRODUCTION|CONCLUSION|SUMMARY|HINT|STEP|EXAMPLE|NOTE|NOTES|FIGURE|TABLE|WARNING|CAUTION|IMPORTANT|ISIXHOSA|ISIZULU|ISINDEBELE|SESOTHO|SETSWANA|SEPEDI|SISWATI|TSHIVENDA|XITSONGA|AFRIKAANS|ENGLISH|HOME\s+LANGUAGE|FIRST\s+ADDITIONAL|SECOND\s+ADDITIONAL|IZIHLOMELELO|ISIGABA|UMTHOMBO|IMPENDULO|UMBUZO|ISAHLUKO|INGENISO|ISIPHELO|ISIXHOSA\s+HL|ISIZULU\s+HL|CAPS|DBE|NSC|FET|GET)\b/i;

function isValidSpeakerCue(rawName: string): boolean {
  const cleaned = rawName.replace(/\s*\([^)]+\)$/, '').replace(/[:\s]+$/, '').trim();
  if (!cleaned || cleaned.length < 3 || cleaned.length > 26) return false;
  if (!/[A-Z]{2,}/.test(cleaned)) return false;
  if (/^\d/.test(cleaned) || /^[\W_]+$/.test(cleaned)) return false;
  if (NON_SPEAKER_CUE_RE.test(cleaned)) return false;
  // Reject abbreviations like "BN", "DR", "PG", "NO", "ST", "MTG", "PDF"
  if (/^[A-Z]{1,2}$/.test(cleaned)) return false;
  if (/^(?:MTG|PDF|TXT|DOC|DOCX|XLS|XLSX|ISBN|ISSN|DOI|URL|HTTP|HTTPS|WWW|HTML|JSON|XML|CSV|SASL|DBE|IEB|NSC|NQF|SAQA|SADC|CAT|EGD|EMS|FAL|SAL|HL)$/.test(cleaned)) return false;
  // Reject headings with too many words (speakers are typically 1-3 words)
  if (cleaned.split(/\s+/).length > 3) return false;
  return true;
}

export function isCorruptBinaryGarbage(text: string): boolean {
  const sample = String(text || '').slice(0, 4000);
  if (!sample) return false;
  if (/^PK\x03\x04/.test(sample) || /^ID3/.test(sample) || /^\xFF\xFB|\xFF\xF3|\xFF\xF2/.test(sample)) {
    return true;
  }
  const replacementCount = (sample.match(/\uFFFD/g) || []).length;
  const controlCount = (sample.match(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g) || []).length;
  if (replacementCount >= 12 || replacementCount / Math.max(1, sample.length) > 0.03) return true;
  if (controlCount >= 12 || controlCount / Math.max(1, sample.length) > 0.02) return true;
  const zipXmlHits = (
    sample.match(/(?:\[Content_Types\]\.xml|xl\/worksheets\/|xl\/workbook\.xml|xl\/sharedStrings\.xml|_rels\/\.rels|docProps\/core\.xml|word\/document\.xml)/gi) || []
  ).length;
  if (zipXmlHits >= 2) return true;
  return false;
}

const REVISION_HEADER_RE =
  /\b(?:YELLOW|BLUE|PINK|WHITE|GREEN|GOLDENROD|BUFF|SALMON|CHERRY|TAN)\s+Revision\s*[-–]?\s*[\d/-]*(?:\s+\d+\.?)?/gi;
const CONTINUED_RE = /\b\d*\s*\(?CONTINUED\)?:?\s*\d*\b/gi;
const SCENE_SLUG_INLINE_RE =
  /\b(?:INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)\s+[A-Z0-9 .,'/&_-]{2,45}\s*-\s*(?:DAY|NIGHT|DAWN|DUSK|EVENING|LATER|CONTINUOUS|MORNING)\b/gi;

export function stripScriptHeaderNoise(raw: string): string {
  return String(raw || '')
    .replace(/--- Page \d+ ---/g, ' ')
    .replace(REVISION_HEADER_RE, ' ')
    .replace(CONTINUED_RE, ' ')
    .replace(SCENE_SLUG_INLINE_RE, ' ')
    .replace(/\b\d+\s*\.\s*(?=[A-Z]{2,})/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isScriptBoilerplateLine(line: string): boolean {
  const t = String(line || '').trim();
  if (!t || t.length < 4) return true;
  if (/^--- Page \d+ ---$/.test(t)) return true;
  if (/^(?:INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)\s+/i.test(t)) return true;
  if (/^(?:FADE IN|FADE OUT|CUT TO|DISSOLVE TO|SMASH CUT|CONTINUED|THE END|MORE):?$/i.test(t)) {
    return true;
  }
  if (/^(?:YELLOW|BLUE|PINK|WHITE|GREEN|GOLDENROD)\s+Revision\b/i.test(t)) return true;
  if (/^\d{1,4}\s*\.?$/.test(t)) return true;
  return false;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function detectFileFormat(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return 'PDF';
  if (ext === 'xlsx') return 'XLSX';
  if (ext === 'xls') return 'XLS';
  if (ext === 'docx') return 'DOCX';
  if (ext === 'pptx') return 'PPTX';
  if (ext === 'mp3') return 'MP3';
  if (ext === 'wav') return 'WAV';
  if (ext === 'm4a') return 'M4A';
  if (ext === 'ogg') return 'OGG';
  if (ext === 'zip') return 'ZIP';
  if (ext === '7z') return '7Z';
  if (ext === 'srt') return 'SRT';
  if (ext === 'vtt') return 'VTT';
  if (ext === 'fountain') return 'FOUNTAIN';
  if (ext === 'fdx') return 'FDX';
  if (ext === 'md' || ext === 'markdown') return 'MD';
  if (ext === 'csv') return 'CSV';
  if (ext === 'json') return 'JSON';
  if (ext === 'html' || ext === 'htm') return 'HTML';
  return 'TXT';
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

async function extractOfficeDocumentText(
  file: File,
  format: 'XLSX' | 'DOCX' | 'PPTX',
  onProgress?: (label: string) => void
): Promise<{ text: string; pageCount: number }> {
  const buffer = await readFileInChunksAsArrayBuffer(file, {
    onProgress: (p) =>
      onProgress?.(
        `Reading ${format}: ${p.percent}% (${formatBytes(p.loadedBytes)} / ${formatBytes(p.totalBytes)})`
      ),
  });
  const zip = await JSZip.loadAsync(buffer);

  if (format === 'DOCX') {
    const entry = zip.file('word/document.xml');
    if (!entry) throw new Error('Could not find document text inside this .docx file.');
    const xml = await entry.async('string');
    const text = decodeXmlEntities(
      xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<\/w:tr>/g, '\n')
        .replace(/<w:tab\/>/g, ' ')
        .replace(/<[^>]+>/g, '')
    )
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { text, pageCount: Math.max(1, Math.ceil(text.length / 3000)) };
  }

  if (format === 'PPTX') {
    const slideNames = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = parseInt(a.match(/(\d+)/)?.[1] || '0', 10);
        const nb = parseInt(b.match(/(\d+)/)?.[1] || '0', 10);
        return na - nb;
      });
    if (slideNames.length === 0) throw new Error('Could not find slide text inside this .pptx file.');
    const slides: string[] = [];
    for (let i = 0; i < slideNames.length; i++) {
      const xml = await zip.files[slideNames[i]].async('string');
      const plain = decodeXmlEntities(
        xml.replace(/<\/a:p>/g, '\n').replace(/<[^>]+>/g, ' ')
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (plain) slides.push(`--- Slide ${i + 1} ---\n${plain}`);
    }
    return { text: slides.join('\n\n'), pageCount: Math.max(1, slides.length) };
  }

  // XLSX: read sharedStrings.xml first, then map sheet cells into readable rows
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = await ssFile.async('string');
    const siMatches = ssXml.match(/<si\b[\s\S]*?<\/si>/gi) || [];
    for (const si of siMatches) {
      const tMatches = si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/gi) || [];
      const val = tMatches
        .map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, '')))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      sharedStrings.push(val);
    }
  }

  const sheetNames = Object.keys(zip.files)
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/(\d+)/)?.[1] || '0', 10);
      const nb = parseInt(b.match(/(\d+)/)?.[1] || '0', 10);
      return na - nb;
    });

  const sections: string[] = [];
  for (let sIdx = 0; sIdx < sheetNames.length; sIdx++) {
    const xml = await zip.files[sheetNames[sIdx]].async('string');
    const rows = xml.match(/<row\b[\s\S]*?<\/row>/gi) || [];
    const lines: string[] = [];
    for (const row of rows.slice(0, 1500)) {
      const cells = row.match(/<c\b[\s\S]*?<\/c>/gi) || [];
      const vals: string[] = [];
      for (const cell of cells) {
        const typeMatch = cell.match(/\bt="([^"]+)"/i);
        const cellType = typeMatch ? typeMatch[1] : '';
        if (cellType === 'inlineStr') {
          const tMatch = cell.match(/<t\b[^>]*>([\s\S]*?)<\/t>/i);
          if (tMatch) vals.push(decodeXmlEntities(tMatch[1]).trim());
        } else {
          const vMatch = cell.match(/<v>([\s\S]*?)<\/v>/i);
          if (!vMatch) continue;
          const rawV = vMatch[1].trim();
          if (cellType === 's') {
            const idx = parseInt(rawV, 10);
            if (!Number.isNaN(idx) && sharedStrings[idx]) vals.push(sharedStrings[idx]);
          } else if (rawV) {
            vals.push(decodeXmlEntities(rawV));
          }
        }
      }
      const line = vals.filter(Boolean).join(' | ').trim();
      if (line) lines.push(line);
    }
    if (lines.length > 0) {
      sections.push(`--- Sheet ${sIdx + 1} ---\n${lines.join('\n')}`);
    }
  }

  const finalText = sections.length > 0 ? sections.join('\n\n') : sharedStrings.filter(Boolean).join('\n');
  if (!finalText.trim()) {
    throw new Error('This spreadsheet contains no readable text cells.');
  }
  return { text: finalText, pageCount: Math.max(1, sheetNames.length || 1) };
}

export function cleanSubtitleTranscript(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (/^WEBVTT/i.test(t) || /^NOTE\b/i.test(t)) continue;
    if (/^\d+$/.test(t)) continue;
    if (/^\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}\s*-->\s*\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}/.test(t)) {
      continue;
    }
    const stripped = t.replace(/<[^>]+>/g, '').trim();
    if (stripped) out.push(stripped);
  }
  return out.join('\n');
}

export function cleanHtmlText(raw: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, 'text/html');
    doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
    return (doc.body?.textContent || '').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

export function cleanFdxText(raw: string): string {
  try {
    const parser = new DOMParser();
    const xml = parser.parseFromString(raw, 'text/xml');
    const paragraphs = Array.from(xml.querySelectorAll('Paragraph'));
    if (paragraphs.length > 0) {
      return paragraphs
        .map((p) => {
          const pType = p.getAttribute('Type') || '';
          const txt = Array.from(p.querySelectorAll('Text'))
            .map((t) => t.textContent || '')
            .join('')
            .trim();
          if (!txt) return '';
          if (pType === 'Character') return `\n${txt.toUpperCase()}`;
          return txt;
        })
        .filter(Boolean)
        .join('\n');
    }
  } catch {
    // Fallback
  }
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function cleanJsonTranscript(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    const lines: string[] = [];
    const walk = (node: unknown) => {
      if (typeof node === 'string') {
        if (node.trim()) lines.push(node.trim());
      } else if (Array.isArray(node)) {
        node.forEach(walk);
      } else if (node && typeof node === 'object') {
        const rec = node as Record<string, unknown>;
        if (typeof rec.speaker === 'string' && typeof rec.text === 'string') {
          lines.push(`${rec.speaker.toUpperCase()}: ${rec.text}`);
        } else if (typeof rec.role === 'string' && typeof rec.content === 'string') {
          lines.push(`${rec.role.toUpperCase()}: ${rec.content}`);
        } else {
          Object.values(rec).forEach(walk);
        }
      }
    };
    walk(parsed);
    return lines.join('\n');
  } catch {
    return raw;
  }
}

export async function extractDocumentContent(
  file: File,
  onProgress: (label: string) => void
): Promise<{
  format: string;
  pageCount: number;
  extractedText: string;
  ocrNeeded: boolean;
}> {
  const format = detectFileFormat(file.name);

  if (format === 'PDF') {
    onProgress('Reading PDF in small parts...');
    const buffer = await readFileInChunksAsArrayBuffer(file, {
      onProgress: (p) =>
        onProgress(
          `Reading PDF: ${p.percent}% (${formatBytes(p.loadedBytes)} / ${formatBytes(p.totalBytes)})`
        ),
    });
    onProgress('Opening PDF pages...');
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;
    const totalPages = pdf.numPages;
    const pageTexts: string[] = [];
    let totalChars = 0;

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      onProgress(`Extracting page ${pageNum} of ${totalPages}...`);
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageStr = textContent.items
        .map((item: any) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      totalChars += pageStr.length;
      pageTexts.push(`--- Page ${pageNum} ---\n${pageStr || '[No selectable text on this page]'}`);
    }

    const joined = pageTexts.join('\n\n');
    if (totalChars < 20) {
      return {
        format: 'PDF',
        pageCount: totalPages,
        extractedText: joined,
        ocrNeeded: true,
      };
    }
    return {
      format: 'PDF',
      pageCount: totalPages,
      extractedText: joined,
      ocrNeeded: false,
    };
  }

  if (format === 'MP3' || format === 'WAV' || format === 'M4A' || format === 'OGG') {
    throw new Error(
      `Audio file (.${format.toLowerCase()}) cannot be read as text here. Open Audio Intelligence to listen/transcribe audio files instead.`
    );
  }

  if (format === 'XLS') {
    throw new Error(
      'Legacy binary Excel (.xls) cannot be read cleanly in the browser. Please re-save it as .xlsx or .csv and upload again.'
    );
  }

  if (format === 'ZIP' || format === '7Z') {
    throw new Error(
      `Archive file (.${format.toLowerCase()}) should be imported via Sources → Folder / Archive Import, not as a single text document.`
    );
  }

  if (format === 'XLSX' || format === 'DOCX' || format === 'PPTX') {
    onProgress(`Unpacking ${format} document in small parts...`);
    const office = await extractOfficeDocumentText(file, format, onProgress);
    return {
      format,
      pageCount: office.pageCount,
      extractedText: office.text,
      ocrNeeded: false,
    };
  }

  onProgress(`Reading ${format} text in small parts...`);
  const rawText = await readFileInChunksAsText(file, {
    onProgress: (p) =>
      onProgress(
        `Reading ${format}: ${p.percent}% (${formatBytes(p.loadedBytes)} / ${formatBytes(p.totalBytes)})`
      ),
  });
  if (isCorruptBinaryGarbage(rawText)) {
    throw new Error(
      `This file ("${file.name}") appears to contain binary or compressed data instead of readable text.`
    );
  }
  let processed = rawText;

  if (format === 'SRT' || format === 'VTT') {
    processed = cleanSubtitleTranscript(rawText);
  } else if (format === 'HTML') {
    processed = cleanHtmlText(rawText);
  } else if (format === 'FDX') {
    processed = cleanFdxText(rawText);
  } else if (format === 'JSON') {
    processed = cleanJsonTranscript(rawText);
  }

  return {
    format,
    pageCount: Math.max(1, Math.ceil(processed.length / 3000)),
    extractedText: processed.trim(),
    ocrNeeded: false,
  };
}

export function buildNarrativeProfile(doc: AdreStudioDocument): AdreNarrativeProfile {
  const text = doc.extractedText || '';
  const lines = text.replace(/\r\n/g, '\n').split('\n');

  const sceneHeadings: string[] = [];
  const speakerCounts = new Map<string, number>();
  let dialogueTurnCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || /^--- Page \d+ ---$/.test(line)) continue;

    // Scene heading detection (INT. / EXT. / INT./EXT.)
    if (/^(INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)\s+/i.test(line)) {
      if (sceneHeadings.length < 40 && !sceneHeadings.includes(line)) {
        sceneHeadings.push(line);
      }
      continue;
    }

    // Speaker cue: either ALL CAPS short line followed by non-empty line, or "NAME: text"
    const colonMatch = line.match(/^([A-Z][A-Z0-9 ._-]{2,26}):\s+(.+)/);
    if (colonMatch) {
      const spk = colonMatch[1].trim();
      if (isValidSpeakerCue(spk)) {
        speakerCounts.set(spk, (speakerCounts.get(spk) || 0) + 1);
        dialogueTurnCount++;
      }
      continue;
    }

    if (
      /^[A-Z][A-Z0-9 .'-]{2,26}(?:\s*\([^)]+\))?$/.test(line) &&
      i + 1 < lines.length &&
      lines[i + 1].trim().length > 0
    ) {
      const spk = line.replace(/\s*\([^)]+\)$/, '').trim();
      if (isValidSpeakerCue(spk)) {
        speakerCounts.set(spk, (speakerCounts.get(spk) || 0) + 1);
        dialogueTurnCount++;
      }
    }
  }

  const speakers = Array.from(speakerCounts.entries())
    .map(([name, turns]) => ({ name, turns }))
    .sort((a, b) => b.turns - a.turns)
    .slice(0, 25);

  const words = text.toLowerCase().match(/[a-z0-9']{3,}/g) || [];
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 3);
  const questionCount = (text.match(/\?/g) || []).length;
  const exclamationCount = (text.match(/!/g) || []).length;

  // Detect informal or evolving expressions (Rule 3.8 / Section 0)
  const informalCandidates = [
    'what what',
    'blah blah',
    'wara wara',
    'gonna',
    'wanna',
    'kinda',
    'sorta',
    'yeah',
    'yhea',
    'nope',
    'okay',
    'ain\'t',
  ];
  const lowerFull = text.toLowerCase();
  const informalOrEvolvingTerms = informalCandidates.filter((term) => lowerFull.includes(term));

  const formalMarkers = (
    lowerFull.match(
      /\b(therefore|however|consequently|pursuant|furthermore|methodology|hypothesis|evidence|statute|regulation)\b/g
    ) || []
  ).length;

  const isGenuineScreenplay =
    doc.format === 'FOUNTAIN' ||
    doc.format === 'FDX' ||
    (sceneHeadings.length >= 3 && speakers.length >= 2);

  let registerClassification: AdreNarrativeProfile['registerClassification'] = 'mixed';
  if (isGenuineScreenplay) {
    registerClassification = 'dramatic_screenplay';
  } else if (formalMarkers >= 4 && informalOrEvolvingTerms.length === 0) {
    registerClassification = 'formal';
  } else if (informalOrEvolvingTerms.length >= 1 || dialogueTurnCount >= 4) {
    registerClassification = 'informal_conversational';
  }

  const toneSignals: string[] = [];
  if (questionCount >= 3) toneSignals.push('inquiry_driven (frequent questions)');
  if (exclamationCount >= 3) toneSignals.push('emphatic_pacing (exclamations present)');
  if (formalMarkers >= 3) toneSignals.push('analytical_formal_register');
  if (sceneHeadings.length >= 1) toneSignals.push('scene_structured_narrative');
  if (dialogueTurnCount >= 3) toneSignals.push('multi_turn_dialogue');
  if (informalOrEvolvingTerms.length >= 1) toneSignals.push('colloquial_or_evolving_expressions');
  if (toneSignals.length === 0) toneSignals.push('expository_plain_text');

  // Theme extraction via keyword frequency (strip screenplay revision/page headers first)
  const themeWords = stripScriptHeaderNoise(text).toLowerCase().match(/[a-z0-9']{3,}/g) || [];
  const freq = new Map<string, number>();
  for (const w of themeWords) {
    if (w.length < 4 || STOPWORDS.has(w) || /^\d+$/.test(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  const topThemes = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);

  // Extract recurring 2-3 word expressions & idioms (not restricted to any fixed language list)
  const phraseFreq = new Map<string, number>();
  for (const rawLine of lines) {
    if (isScriptBoilerplateLine(rawLine)) continue;
    const cleanLine = stripScriptHeaderNoise(rawLine)
      .replace(/^[A-Z][A-Z0-9 .'-]{1,26}(?:\s*\([^)]+\))?:\s*/, '')
      .trim();
    if (!cleanLine) continue;
    const tokens = cleanLine
      .toLowerCase()
      .match(/[\p{L}\p{N}']{2,}/gu);
    if (!tokens || tokens.length < 2) continue;
    for (let i = 0; i < tokens.length - 1; i++) {
      const a = tokens[i];
      const b = tokens[i + 1];
      if (!STOPWORDS.has(a) && !STOPWORDS.has(b) && a !== b) {
        const bi = `${a} ${b}`;
        phraseFreq.set(bi, (phraseFreq.get(bi) || 0) + 1);
      }
      if (i < tokens.length - 2) {
        const c = tokens[i + 2];
        if (!STOPWORDS.has(a) && !STOPWORDS.has(c) && a !== c) {
          const tri = `${a} ${b} ${c}`;
          phraseFreq.set(tri, (phraseFreq.get(tri) || 0) + 1);
        }
      }
    }
  }
  const recurringPhrases = Array.from(phraseFreq.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([phrase, count]) => ({ phrase, count }));

  // Extract named / cultural / topical references appearing inside lines (not speaker headers)
  const speakerNameSet = new Set(speakers.map((s) => s.name.toUpperCase()));
  const refMap = new Map<string, { count: number; sampleLine: string }>();
  const genericStarts = new Set([
    'The', 'This', 'That', 'These', 'Those', 'What', 'When', 'Where', 'Why', 'How', 'Who',
    'Yes', 'No', 'Well', 'Hey', 'Now', 'Then', 'Here', 'There', 'Just', 'Wait', 'Look',
    'Come', 'Stop', 'Listen', 'You', 'Your', 'They', 'Their', 'We', 'She', 'Her', 'His',
    'But', 'And', 'For', 'Not', 'All', 'Some', 'One', 'Two',
  ]);
  for (const rawLine of lines) {
    if (isScriptBoilerplateLine(rawLine)) continue;
    const t = stripScriptHeaderNoise(rawLine);
    if (!t || t.length < 6) continue;
    // Strip leading speaker cue if "SPEAKER: line"
    const bodyLine = t.replace(/^[A-Z][A-Z0-9 ._-]{1,28}:\s+/, '');
    if (speakerNameSet.has(t.replace(/\s*\([^)]+\)$/, '').toUpperCase())) continue;

    // Match capitalized proper references, quoted phrases, or @/# references
    const matches = bodyLine.match(
      /(?:@[a-zA-Z0-9_]+|#[a-zA-Z0-9_]+|"[^"\n]{3,36}"|\b[A-Z][\p{L}'-]{2,}(?:\s+(?:of|the|and|de|la|ka|wa)?\s*[A-Z][\p{L}'-]{2,}){0,2}\b)/gu
    );
    if (!matches) continue;
    for (const m of matches) {
      const cleaned = m.replace(/^["']|["']$/g, '').trim();
      if (cleaned.length < 3 || speakerNameSet.has(cleaned.toUpperCase())) continue;
      if (/^(?:YELLOW|BLUE|PINK|WHITE|GREEN|Revision|CONTINUED|DAY|NIGHT)$/i.test(cleaned)) continue;
      if (genericStarts.has(cleaned) && !cleaned.includes(' ')) continue;
      const cur = refMap.get(cleaned) || { count: 0, sampleLine: bodyLine.slice(0, 140) };
      cur.count += 1;
      refMap.set(cleaned, cur);
    }
  }
  const namedReferences = Array.from(refMap.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 14)
    .map(([term, info]) => ({ term, count: info.count, sampleLine: info.sampleLine }));

  // Extract distinctive / non-English / slang / domain vocabulary (works across any language)
  const uniTokens = text.match(/[\p{L}][\p{L}'-]{2,}/gu) || [];
  const vocabFreq = new Map<string, number>();
  for (const tok of uniTokens) {
    const low = tok.toLowerCase();
    if (STOPWORDS.has(low) || speakerNameSet.has(tok.toUpperCase())) continue;
    vocabFreq.set(low, (vocabFreq.get(low) || 0) + 1);
  }
  const distinctiveVocabulary = Array.from(vocabFreq.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([word, count]) => ({ word, count }));

  // Collect representative dialogue / conversational cadence examples (concise verbatim lines)
  const dialogueCadenceSamples: Array<{ speaker?: string; line: string }> = [];
  let activeSpeaker: string | undefined;
  let totalTurnWordSum = 0;
  let turnSamplesCounted = 0;
  for (let i = 0; i < lines.length && dialogueCadenceSamples.length < 12; i++) {
    const raw = lines[i].trim();
    if (isScriptBoilerplateLine(raw)) {
      activeSpeaker = undefined;
      continue;
    }
    const t = stripScriptHeaderNoise(raw);
    if (!t) {
      activeSpeaker = undefined;
      continue;
    }
    const colon = t.match(/^([A-Z][A-Z0-9 ._-]{2,26}):\s+(.+)/);
    if (colon) {
      const spk = colon[1].trim();
      const body = colon[2].trim();
      totalTurnWordSum += body.split(/\s+/).length;
      turnSamplesCounted++;
      if (body.length >= 18 && body.length <= 165) {
        dialogueCadenceSamples.push({
          speaker: isValidSpeakerCue(spk) ? spk : undefined,
          line: body,
        });
      }
      continue;
    }
    if (
      /^[A-Z][A-Z0-9 .'-]{2,26}(?:\s*\([^)]+\))?$/.test(t) &&
      isValidSpeakerCue(t)
    ) {
      activeSpeaker = t.replace(/\s*\([^)]+\)$/, '').trim();
      continue;
    }
    if (t.length >= 20 && t.length <= 165 && !/^\(.*\)$/.test(t)) {
      totalTurnWordSum += t.split(/\s+/).length;
      turnSamplesCounted++;
      if (activeSpeaker || /[?!'"]/.test(t)) {
        dialogueCadenceSamples.push({ speaker: activeSpeaker, line: t });
      }
      activeSpeaker = undefined;
    }
  }
  const avgTurnWords =
    turnSamplesCounted > 0 ? Math.round(totalTurnWordSum / turnSamplesCounted) : undefined;

  const observations: AdreNarrativeProfile['observations'] = [];
  observations.push({
    kind: 'observation',
    text: `Extracted ${words.length} words across ${doc.pageCount} page(s)/section(s) with ${sentences.length} sentence(s)${avgTurnWords ? ` (avg ${avgTurnWords} words per line/turn)` : ''}.`,
    sourceRef: `${doc.name} (${doc.format})`,
  });

  if (sceneHeadings.length > 0) {
    observations.push({
      kind: 'observation',
      text: `Detected ${sceneHeadings.length} scene heading(s) (first: "${sceneHeadings[0]}").`,
      sourceRef: `${doc.name}`,
    });
  }
  if (speakers.length > 0) {
    observations.push({
      kind: 'observation',
      text: `Identified ${speakers.length} named speaker cue(s) across ${dialogueTurnCount} dialogue turn(s) (top speaker: ${speakers[0].name}).`,
      sourceRef: `${doc.name}`,
    });
  }
  if (recurringPhrases.length > 0) {
    observations.push({
      kind: 'observation',
      text: `Learned ${recurringPhrases.length} recurring phrase/expression pattern(s) (top: "${recurringPhrases[0].phrase}") and ${namedReferences.length} contextual reference(s) for language adaptation.`,
      sourceRef: `${doc.name}`,
    });
  }
  if (informalOrEvolvingTerms.length > 0) {
    observations.push({
      kind: 'uncertainty',
      text: `Informal/evolving expressions observed (${informalOrEvolvingTerms.join(', ')}). Marked as situational/non-standard rather than fixed dictionary usage.`,
      sourceRef: `${doc.name}`,
    });
  }
  observations.push({
    kind: 'uncertainty',
    text: 'Language, reference, and tone observations train ADRE communication style only; they do not establish real-world facts or SCAV evidence grades.',
    sourceRef: 'Epistemic Guardrail (Section 12.8)',
  });

  return {
    docId: doc.id,
    sourceName: doc.name,
    sourceFormat: doc.format,
    pageCount: doc.pageCount,
    ingestedAt: doc.ingestedAt,
    builtAt: new Date().toISOString(),
    wordCount: words.length,
    sentenceCount: sentences.length,
    sceneHeadings,
    speakers,
    questionCount,
    exclamationCount,
    dialogueTurnCount,
    avgTurnWords,
    registerClassification,
    toneSignals,
    informalOrEvolvingTerms,
    topThemes,
    recurringPhrases,
    namedReferences,
    distinctiveVocabulary,
    dialogueCadenceSamples,
    observations,
  };
}

export function buildCrossSourceProfile(
  docs: AdreStudioDocument[],
  profilesByDocId: Record<string, AdreNarrativeProfile>
): AdreCrossSourceProfile | null {
  const readyDocs = docs.filter((d) => d.status === 'ready' && profilesByDocId[d.id]);
  if (readyDocs.length < 2) return null;

  const themeMap = new Map<string, Set<string>>();
  const toneMap = new Map<string, Set<string>>();
  const speakerMap = new Map<string, { sources: Set<string>; turns: number }>();
  const phraseMap = new Map<string, { sources: Set<string>; count: number }>();
  const refMap = new Map<string, { sources: Set<string>; sampleLine: string }>();
  const vocabMap = new Map<string, { sources: Set<string>; count: number }>();
  const combinedDialogueSamples: Array<{ sourceName: string; speaker?: string; line: string }> = [];
  const registerBreakdown: Record<string, number> = {};
  let totalScenesAcrossSources = 0;
  let totalDialogueTurnsAcrossSources = 0;

  for (const doc of readyDocs) {
    const p = profilesByDocId[doc.id];
    registerBreakdown[p.registerClassification] =
      (registerBreakdown[p.registerClassification] || 0) + 1;
    totalScenesAcrossSources += p.sceneHeadings.length;
    totalDialogueTurnsAcrossSources += p.dialogueTurnCount;

    for (const theme of p.topThemes) {
      if (!themeMap.has(theme)) themeMap.set(theme, new Set());
      themeMap.get(theme)!.add(doc.name);
    }
    for (const sig of p.toneSignals) {
      if (!toneMap.has(sig)) toneMap.set(sig, new Set());
      toneMap.get(sig)!.add(doc.name);
    }
    for (const sp of p.speakers) {
      const existing = speakerMap.get(sp.name) || { sources: new Set<string>(), turns: 0 };
      existing.sources.add(doc.name);
      existing.turns += sp.turns;
      speakerMap.set(sp.name, existing);
    }
    for (const ph of p.recurringPhrases || []) {
      const existing = phraseMap.get(ph.phrase) || { sources: new Set<string>(), count: 0 };
      existing.sources.add(doc.name);
      existing.count += ph.count;
      phraseMap.set(ph.phrase, existing);
    }
    for (const rf of p.namedReferences || []) {
      const existing = refMap.get(rf.term) || {
        sources: new Set<string>(),
        sampleLine: rf.sampleLine,
      };
      existing.sources.add(doc.name);
      refMap.set(rf.term, existing);
    }
    for (const vb of p.distinctiveVocabulary || []) {
      const existing = vocabMap.get(vb.word) || { sources: new Set<string>(), count: 0 };
      existing.sources.add(doc.name);
      existing.count += vb.count;
      vocabMap.set(vb.word, existing);
    }
    for (const samp of (p.dialogueCadenceSamples || []).slice(0, 3)) {
      if (combinedDialogueSamples.length < 16) {
        combinedDialogueSamples.push({
          sourceName: doc.name,
          speaker: samp.speaker,
          line: samp.line,
        });
      }
    }
  }

  const sharedThemes = Array.from(themeMap.entries())
    .map(([theme, srcs]) => ({ theme, docCount: srcs.size, sources: Array.from(srcs) }))
    .sort((a, b) => b.docCount - a.docCount)
    .slice(0, 20);

  const sharedToneSignals = Array.from(toneMap.entries())
    .map(([signal, srcs]) => ({ signal, docCount: srcs.size, sources: Array.from(srcs) }))
    .sort((a, b) => b.docCount - a.docCount);

  const sharedSpeakers = Array.from(speakerMap.entries())
    .map(([speaker, info]) => ({
      speaker,
      docCount: info.sources.size,
      totalTurns: info.turns,
      sources: Array.from(info.sources),
    }))
    .sort((a, b) => b.docCount - a.docCount || b.totalTurns - a.totalTurns)
    .slice(0, 20);

  const combinedPhrases = Array.from(phraseMap.entries())
    .map(([phrase, info]) => ({
      phrase,
      docCount: info.sources.size,
      totalCount: info.count,
      sources: Array.from(info.sources),
    }))
    .sort((a, b) => b.docCount - a.docCount || b.totalCount - a.totalCount)
    .slice(0, 20);

  const combinedReferences = Array.from(refMap.entries())
    .map(([term, info]) => ({
      term,
      docCount: info.sources.size,
      sources: Array.from(info.sources),
      sampleLine: info.sampleLine,
    }))
    .sort((a, b) => b.docCount - a.docCount)
    .slice(0, 20);

  const combinedVocabulary = Array.from(vocabMap.entries())
    .map(([word, info]) => ({
      word,
      docCount: info.sources.size,
      totalCount: info.count,
      sources: Array.from(info.sources),
    }))
    .sort((a, b) => b.docCount - a.docCount || b.totalCount - a.totalCount)
    .slice(0, 24);

  return {
    sourceCount: readyDocs.length,
    sourceNames: readyDocs.map((d) => d.name),
    builtAt: new Date().toISOString(),
    sharedThemes,
    sharedToneSignals,
    sharedSpeakers,
    combinedPhrases,
    combinedReferences,
    combinedVocabulary,
    combinedDialogueSamples,
    totalScenesAcrossSources,
    totalDialogueTurnsAcrossSources,
    registerBreakdown,
  };
}

export interface ScriptReferenceMatch {
  sourceName: string;
  snippet: string;
  score: number;
  matchedTerms: string[];
}

export interface SelectedScriptHit {
  docId: string;
  name: string;
  score: number;
  reasons: string[];
}

export interface CrossReferencedContextResult {
  contextText: string | undefined;
  selectedScripts: SelectedScriptHit[];
  crossReferences: string[];
  matchedReferences: ScriptReferenceMatch[];
}

/**
 * Matches references, phrases, or keywords from a user message against ALL ready scripts
 * (and optional SCAV source docs) with whole-word boundaries, boilerplate stripping,
 * match-centered snippets (so single-line PDF pages don't show revision headers),
 * and balanced multi-script coverage.
 */
export function findMatchingScriptReferences(
  query: string,
  studioDocs: AdreStudioDocument[],
  extraDocs: Array<{ title: string; text: string }> = [],
  maxHits = 6
): ScriptReferenceMatch[] {
  const cleanQ = String(query || '').trim().toLowerCase();
  const qWords = Array.from(
    new Set(
      (cleanQ.match(/[\p{L}\p{N}'-]{3,}/gu) || []).filter((w) => !STOPWORDS.has(w))
    )
  );
  if (qWords.length === 0) return [];

  const qRegexes = qWords.map((w) => ({
    word: w,
    re: new RegExp(`\\b${escapeRegExp(w)}\\b`, 'i'),
  }));

  const sources: Array<{ name: string; text: string }> = [
    ...studioDocs
      .filter((d) => d.status === 'ready' && d.extractedText.trim().length > 0)
      .map((d) => ({ name: d.name, text: d.extractedText })),
    ...extraDocs
      .filter((d) => d.text && d.text.trim().length > 0)
      .map((d) => ({ name: `Case Source: ${d.title}`, text: d.text })),
  ];

  const perSourceHits = new Map<string, ScriptReferenceMatch[]>();

  for (const src of sources) {
    const rawLines = src.text.replace(/\r\n/g, '\n').split('\n');
    const srcHits: ScriptReferenceMatch[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      if (isScriptBoilerplateLine(rawLines[i])) continue;
      const cleanedLine = stripScriptHeaderNoise(rawLines[i]);
      if (cleanedLine.length < 8) continue;

      // Split ultra-long PDF page lines into sentence/clause chunks around matches
      const chunks =
        cleanedLine.length > 260
          ? cleanedLine.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/).filter((c) => c.trim().length >= 8)
          : [cleanedLine];

      for (const chunk of chunks) {
        const matched = qRegexes.filter((q) => q.re.test(chunk)).map((q) => q.word);
        if (matched.length === 0) continue;

        let snippet = chunk.trim();
        if (snippet.length > 240) {
          const anchor = qRegexes.find((q) => q.word === matched[0]);
          const mIdx = anchor ? snippet.search(anchor.re) : 0;
          const start = Math.max(0, mIdx - 85);
          const end = Math.min(snippet.length, mIdx + 155);
          snippet = `${start > 0 ? '...' : ''}${snippet.slice(start, end).trim()}${
            end < snippet.length ? '...' : ''
          }`;
        } else if (chunks.length === 1 && i > 0 && rawLines[i - 1].trim().length < 40) {
          const prevClean = stripScriptHeaderNoise(rawLines[i - 1]);
          if (prevClean && !isScriptBoilerplateLine(rawLines[i - 1])) {
            snippet = `${prevClean}: ${snippet}`.slice(0, 260);
          }
        }

        const score =
          matched.length * 3 + (matched.some((m) => m.length >= 6) ? 1 : 0);
        srcHits.push({
          sourceName: src.name,
          snippet,
          score,
          matchedTerms: matched,
        });
      }
    }

    // Sort & deduplicate within this source
    const uniqueSrcHits: ScriptReferenceMatch[] = [];
    for (const h of srcHits.sort((a, b) => b.score - a.score)) {
      if (
        uniqueSrcHits.some(
          (u) =>
            u.snippet.includes(h.snippet.slice(0, 45)) ||
            h.snippet.includes(u.snippet.slice(0, 45))
        )
      ) {
        continue;
      }
      uniqueSrcHits.push(h);
      if (uniqueSrcHits.length >= 3) break;
    }
    if (uniqueSrcHits.length > 0) {
      perSourceHits.set(src.name, uniqueSrcHits);
    }
  }

  // Round-robin pick across all matching sources so cross-script hits stay balanced
  const out: ScriptReferenceMatch[] = [];
  const sourceQueues = Array.from(perSourceHits.values()).sort(
    (a, b) => (b[0]?.score || 0) - (a[0]?.score || 0)
  );
  let round = 0;
  while (out.length < maxHits && round < 4) {
    let addedInRound = false;
    for (const queue of sourceQueues) {
      if (round < queue.length && out.length < maxHits) {
        out.push(queue[round]);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round++;
  }

  return out;
}

/**
 * Automatically cross-references ALL ready uploaded scripts against the current message
 * and recent conversation, picking the most appropriate script(s) for this turn AND
 * surfacing cross-script connections across scripts.
 */
export function crossReferenceAndSelectScripts(params: {
  query?: string;
  recentMessages?: string[];
  docs: AdreStudioDocument[];
  profilesByDocId: Record<string, AdreNarrativeProfile>;
  crossSource: AdreCrossSourceProfile | null;
  extraDocs?: Array<{ title: string; text: string }>;
  maxSelected?: number;
}): {
  selectedScripts: SelectedScriptHit[];
  selectedDocIds: string[];
  crossReferences: string[];
  matchedReferences: ScriptReferenceMatch[];
} {
  const readyDocs = params.docs.filter((d) => d.status === 'ready' && params.profilesByDocId[d.id]);
  const query = String(params.query || '').trim();
  const recentJoined = (params.recentMessages || []).slice(-4).join(' ');
  const combinedQuery = `${query} ${recentJoined}`.trim();

  const matchedReferences = query
    ? findMatchingScriptReferences(query, readyDocs, params.extraDocs || [], 6)
    : [];

  const qTerms = Array.from(
    new Set(
      (query.toLowerCase().match(/[\p{L}\p{N}'-]{3,}/gu) || []).filter((w) => !STOPWORDS.has(w))
    )
  );
  const contextTerms = Array.from(
    new Set(
      (combinedQuery.toLowerCase().match(/[\p{L}\p{N}'-]{3,}/gu) || []).filter(
        (w) => !STOPWORDS.has(w)
      )
    )
  );

  const scored: SelectedScriptHit[] = [];

  for (const doc of readyDocs) {
    const p = params.profilesByDocId[doc.id];
    let score = 0;
    const reasons: string[] = [];

    // 1. Direct text/snippet hits for current message
    const docMatches = matchedReferences.filter((m) => m.sourceName === doc.name);
    if (docMatches.length > 0) {
      const terms = Array.from(new Set(docMatches.flatMap((m) => m.matchedTerms)));
      score += docMatches.reduce((acc, m) => acc + m.score, 0) + 4;
      reasons.push(`matches "${terms.slice(0, 3).join(', ')}"`);
    }

    // 2. AI deep notes matches (references, idioms, voice summary)
    if (p.aiDeepNotes) {
      const refHits = p.aiDeepNotes.references.filter((r) => {
        const hay = `${r.ref} ${r.meaningInContext}`.toLowerCase();
        return contextTerms.some((t) => new RegExp(`\\b${escapeRegExp(t)}\\b`, 'i').test(hay));
      });
      if (refHits.length > 0) {
        score += refHits.length * 5;
        reasons.push(`AI reference: ${refHits[0].ref}`);
      }
      const idiomHits = p.aiDeepNotes.idiomsAndSlang.filter((e) => {
        const hay = `${e.expr} ${e.nuance}`.toLowerCase();
        return contextTerms.some((t) => new RegExp(`\\b${escapeRegExp(t)}\\b`, 'i').test(hay));
      });
      if (idiomHits.length > 0) {
        score += idiomHits.length * 4;
        reasons.push(`idiom/nuance: "${idiomHits[0].expr}"`);
      }
      const voiceHay = p.aiDeepNotes.styleVoiceSummary.toLowerCase();
      const voiceOverlap = qTerms.filter((t) => voiceHay.includes(t));
      if (voiceOverlap.length > 0) {
        score += voiceOverlap.length * 3;
      }
    }

    // 3. Themes, recurring phrases, named references & vocabulary
    const themeOverlap = p.topThemes.filter((th) => contextTerms.includes(th.toLowerCase()));
    if (themeOverlap.length > 0) {
      score += themeOverlap.length * 3;
      reasons.push(`theme: ${themeOverlap.slice(0, 2).join(', ')}`);
    }

    const namedHit = (p.namedReferences || []).find((nr) =>
      contextTerms.some((t) => nr.term.toLowerCase().includes(t))
    );
    if (namedHit) {
      score += 4;
      reasons.push(`named ref: ${namedHit.term}`);
    }

    const phraseHit = (p.recurringPhrases || []).find((rp) =>
      qTerms.some((t) => rp.phrase.toLowerCase().includes(t))
    );
    if (phraseHit) {
      score += 3;
      reasons.push(`phrase: "${phraseHit.phrase}"`);
    }

    // 4. Whole-word frequency check against extracted text for query terms missed by line filters
    if (qTerms.length > 0 && score === 0) {
      const textLower = doc.extractedText.toLowerCase();
      const rawHits = qTerms.filter((t) =>
        new RegExp(`\\b${escapeRegExp(t)}\\b`, 'i').test(textLower)
      );
      if (rawHits.length > 0) {
        score += rawHits.length * 2;
        reasons.push(`text mentions ${rawHits.slice(0, 2).join(', ')}`);
      }
    }

    if (score > 0) {
      scored.push({
        docId: doc.id,
        name: doc.name,
        score,
        reasons: Array.from(new Set(reasons)).slice(0, 3),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const selectedScripts = scored.slice(0, params.maxSelected ?? 3);

  // Build explicit cross-script connections whenever 2+ scripts exist
  const crossReferences: string[] = [];
  if (readyDocs.length >= 2) {
    // A. Multi-script matches from the current query
    if (selectedScripts.length >= 2) {
      crossReferences.push(
        `Both ${selectedScripts.map((s) => s.name).join(' & ')} connect to this message`
      );
    }

    // B. Shared themes across 2+ scripts (prefer query-relevant themes first)
    const multiDocThemes = (params.crossSource?.sharedThemes || []).filter((t) => t.docCount >= 2);
    const querySharedThemes = multiDocThemes.filter((t) =>
      contextTerms.some((q) => t.theme.toLowerCase().includes(q) || q.includes(t.theme.toLowerCase()))
    );
    const topSharedThemes = (querySharedThemes.length > 0 ? querySharedThemes : multiDocThemes).slice(0, 3);
    for (const st of topSharedThemes) {
      crossReferences.push(`Shared motif "${st.theme}" across ${st.sources.join(' & ')}`);
    }

    // C. Shared recurring phrases across scripts
    const multiDocPhrases = (params.crossSource?.combinedPhrases || [])
      .filter((p) => p.docCount >= 2)
      .slice(0, 2);
    for (const sp of multiDocPhrases) {
      crossReferences.push(`Shared phrasing "${sp.phrase}" (${sp.sources.join(' & ')})`);
    }

    // D. Paired contrast/bridge between top scripts' AI voice/reference lenses
    if (crossReferences.length < 3) {
      const pairA =
        (selectedScripts[0] && readyDocs.find((d) => d.id === selectedScripts[0].docId)) || readyDocs[0];
      const pairB = readyDocs.find((d) => d.id !== pairA.id);
      if (pairA && pairB) {
        const profA = params.profilesByDocId[pairA.id];
        const profB = params.profilesByDocId[pairB.id];
        const lensA =
          profA.aiDeepNotes?.references[0]?.ref || profA.topThemes.slice(0, 2).join('/');
        const lensB =
          profB.aiDeepNotes?.references[0]?.ref || profB.topThemes.slice(0, 2).join('/');
        crossReferences.push(
          `Cross-script lens: ${pairA.name} (${lensA}) <-> ${pairB.name} (${lensB})`
        );
      }
    }
  }

  return {
    selectedScripts,
    selectedDocIds: selectedScripts.map((s) => s.docId),
    crossReferences: Array.from(new Set(crossReferences)).slice(0, 5),
    matchedReferences,
  };
}

function formatSingleScriptLearningBlock(
  p: AdreNarrativeProfile,
  labelPrefix: string
): string[] {
  const lines: string[] = [];
  lines.push(`${labelPrefix}: "${p.sourceName}" (${p.sourceFormat})`);
  if (p.aiDeepNotes) {
    lines.push(`  Voice & tone summary: ${p.aiDeepNotes.styleVoiceSummary}`);
    if (p.aiDeepNotes.references.length > 0) {
      lines.push(
        `  References: ${p.aiDeepNotes.references
          .slice(0, 6)
          .map((r) => `${r.ref} = ${r.meaningInContext}`)
          .join(' | ')}`
      );
    }
    if (p.aiDeepNotes.idiomsAndSlang.length > 0) {
      lines.push(
        `  Idioms/Slang: ${p.aiDeepNotes.idiomsAndSlang
          .slice(0, 6)
          .map((e) => `"${e.expr}" (${e.nuance})`)
          .join(' | ')}`
      );
    }
    if (p.aiDeepNotes.responseGuidelines.length > 0) {
      lines.push(`  Guidance: ${p.aiDeepNotes.responseGuidelines.slice(0, 4).join('; ')}`);
    }
  } else {
    lines.push(`  Tone signals: ${p.toneSignals.join(', ')}`);
  }
  if (p.recurringPhrases?.length) {
    lines.push(
      `  Recurring expressions: ${p.recurringPhrases
        .slice(0, 8)
        .map((x) => `"${x.phrase}"`)
        .join(', ')}`
    );
  }
  if (p.dialogueCadenceSamples?.length) {
    lines.push(
      `  Conversational cadence samples: ${p.dialogueCadenceSamples
        .slice(0, 3)
        .map((s) => `"${s.line}"`)
        .join(' / ')}`
    );
  }
  return lines;
}

function formatCompactInventoryDigest(p: AdreNarrativeProfile): string {
  const voice = p.aiDeepNotes?.styleVoiceSummary
    ? p.aiDeepNotes.styleVoiceSummary.slice(0, 140)
    : `${p.registerClassification}; ${p.toneSignals.slice(0, 2).join(', ')}`;
  const refs = p.aiDeepNotes?.references?.length
    ? p.aiDeepNotes.references.slice(0, 4).map((r) => r.ref).join(', ')
    : (p.namedReferences || []).slice(0, 4).map((r) => r.term).join(', ');
  const idioms = p.aiDeepNotes?.idiomsAndSlang?.length
    ? p.aiDeepNotes.idiomsAndSlang.slice(0, 4).map((e) => `"${e.expr}"`).join(', ')
    : (p.recurringPhrases || []).slice(0, 4).map((x) => `"${x.phrase}"`).join(', ');
  return `- [${p.sourceName}] Voice: ${voice}${refs ? ` | Refs: ${refs}` : ''}${idioms ? ` | Idioms: ${idioms}` : ''}`;
}

/**
 * Dynamically cross-references ALL ready scripts for the current conversation turn,
 * picks the right script(s) on its own, includes cross-script connections,
 * and returns both the structured prompt context and display metadata.
 */
export function buildCrossReferencedChatContext(params: {
  query?: string;
  recentMessages?: string[];
  docs: AdreStudioDocument[];
  profilesByDocId: Record<string, AdreNarrativeProfile>;
  crossSource: AdreCrossSourceProfile | null;
  extraDocs?: Array<{ title: string; text: string }>;
  glossary?: Array<{
    lang: string;
    orig: string;
    tr: string;
    registerTag?: string;
    toneLabel?: string;
    verified: boolean;
  }>;
  learnedExpressions?: Array<{ expr: string; note: string; source: string }>;
}): CrossReferencedContextResult {
  const readyDocs = params.docs.filter((d) => d.status === 'ready' && params.profilesByDocId[d.id]);
  const hasGlossary = (params.glossary || []).length > 0;
  const hasLearned = (params.learnedExpressions || []).length > 0;

  if (readyDocs.length === 0 && !hasGlossary && !hasLearned) {
    return {
      contextText: undefined,
      selectedScripts: [],
      crossReferences: [],
      matchedReferences: [],
    };
  }

  const selection = crossReferenceAndSelectScripts({
    query: params.query,
    recentMessages: params.recentMessages,
    docs: readyDocs,
    profilesByDocId: params.profilesByDocId,
    crossSource: params.crossSource,
    extraDocs: params.extraDocs,
  });

  const sections: string[] = [];

  if (readyDocs.length > 0) {
    if (selection.selectedScripts.length > 0) {
      sections.push(
        `MATCHED REFERENCE MATERIAL FOR THIS MESSAGE (drawn from ${readyDocs.length} uploaded documents — respond naturally in plain everyday conversation, never in screenplay format):`
      );
      for (const hit of selection.selectedScripts) {
        const prof = params.profilesByDocId[hit.docId];
        if (!prof) continue;
        sections.push(
          ...formatSingleScriptLearningBlock(
            prof,
            `- [RELEVANT · score ${hit.score}${hit.reasons.length ? ` · ${hit.reasons.join(', ')}` : ''}]`
          )
        );
      }
    }

    // Build a complete Trained Inventory Digest covering ALL remaining ready documents so none are ignored
    const pickedSet = new Set(selection.selectedDocIds);
    const otherDocs = readyDocs.filter((d) => !pickedSet.has(d.id));

    if (readyDocs.length >= 2) {
      sections.push(
        `REFERENCE LIBRARY SUMMARY (${readyDocs.length} documents learned for vocabulary, idioms & context — speak in normal prose only):`
      );
      if (selection.crossReferences.length > 0) {
        sections.push(
          `- Shared connections: ${selection.crossReferences.join(' | ')}`
        );
      }
      if (params.crossSource?.combinedPhrases?.length) {
        sections.push(
          `- Shared idioms / recurring expressions: ${params.crossSource.combinedPhrases
            .slice(0, 10)
            .map((p) => `"${p.phrase}"`)
            .join(', ')}`
        );
      }
      for (const d of otherDocs.slice(0, 25)) {
        const prof = params.profilesByDocId[d.id];
        if (prof && !isCorruptBinaryGarbage(d.extractedText)) {
          sections.push(formatCompactInventoryDigest(prof));
        }
      }
    } else if (selection.selectedScripts.length === 0) {
      // Single ready document and general message (e.g., greeting)
      sections.push(
        ...formatSingleScriptLearningBlock(params.profilesByDocId[readyDocs[0].id], '- [REFERENCE DOC]')
      );
    }
  }

  if (hasGlossary) {
    sections.push(
      `BILINGUAL GLOSSARY & LOCAL EXPRESSIONS:\n${(params.glossary || [])
        .slice(0, 12)
        .map(
          (g) =>
            `- [${g.lang}${g.registerTag ? ` · ${g.registerTag}` : ''}${g.verified ? ' · verified' : ' · unverified'}] "${g.orig}" => "${g.tr}"${g.toneLabel ? ` (tone: ${g.toneLabel})` : ''}`
        )
        .join('\n')}`
    );
  }

  if (hasLearned) {
    sections.push(
      `USER-TAUGHT / CONVERSATION PHRASES:\n${(params.learnedExpressions || [])
        .slice(0, 12)
        .map((x) => `- "${x.expr}": ${x.note} (from ${x.source})`)
        .join('\n')}`
    );
  }

  return {
    contextText: sections.join('\n'),
    selectedScripts: selection.selectedScripts,
    crossReferences: selection.crossReferences,
    matchedReferences: selection.matchedReferences,
  };
}

/**
 * Builds a rich Language, Reference & Voice Learning prompt pack across uploaded scripts,
 * automatically cross-referencing all scripts and picking the appropriate one(s) without manual activation.
 */
export function buildLanguageLearningContext(params: {
  query?: string;
  recentMessages?: string[];
  docs: AdreStudioDocument[];
  profilesByDocId: Record<string, AdreNarrativeProfile>;
  activeDocId?: string | 'all_cross_source' | null;
  crossSource: AdreCrossSourceProfile | null;
  glossary?: Array<{
    lang: string;
    orig: string;
    tr: string;
    registerTag?: string;
    toneLabel?: string;
    verified: boolean;
  }>;
  learnedExpressions?: Array<{ expr: string; note: string; source: string }>;
}): string | undefined {
  return buildCrossReferencedChatContext({
    query: params.query,
    recentMessages: params.recentMessages,
    docs: params.docs,
    profilesByDocId: params.profilesByDocId,
    crossSource: params.crossSource,
    glossary: params.glossary,
    learnedExpressions: params.learnedExpressions,
  }).contextText;
}

export async function runDocumentPipeline(params: {
  file: File;
  existingId?: string;
  onStageUpdate: (partial: Partial<AdreStudioDocument>) => void;
}): Promise<{
  doc: AdreStudioDocument;
  profile: AdreNarrativeProfile | null;
  safetyReason: string;
}> {
  const { file, existingId, onStageUpdate } = params;
  const id = existingId || `studydoc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const ingestedAt = new Date().toISOString();
  const format = detectFileFormat(file.name);

  onStageUpdate({
    id,
    name: file.name,
    format,
    sizeBytes: file.size,
    ingestedAt,
    status: 'extracting',
    progressLabel: 'Extracting text...',
    hasInMemorySource: true,
  });

  const extracted = await extractDocumentContent(file, (label) => {
    onStageUpdate({ status: 'extracting', progressLabel: label });
  });

  if (extracted.ocrNeeded) {
    const ocrDoc: AdreStudioDocument = {
      id,
      name: file.name,
      format: extracted.format,
      sizeBytes: file.size,
      ingestedAt,
      status: 'ocr_needed',
      progressLabel: 'OCR needed — scanned or image-only PDF (fewer than 20 text characters).',
      pageCount: extracted.pageCount,
      charCount: extracted.extractedText.length,
      extractedText: extracted.extractedText,
      safetyStatus: 'unscanned',
      errorMsg: 'Cannot extract text without OCR. No fake text was invented.',
      hasInMemorySource: true,
    };
    onStageUpdate(ocrDoc);
    return {
      doc: ocrDoc,
      profile: null,
      safetyReason: 'OCR needed before safety check or learning can run.',
    };
  }

  onStageUpdate({
    status: 'safety_check',
    progressLabel: 'Running Safety Gate v1 check...',
    pageCount: extracted.pageCount,
    charCount: extracted.extractedText.length,
    extractedText: extracted.extractedText,
  });

  const safety = evaluateAdreSafetyGate(extracted.extractedText, 'document');
  if (!safety.allowed) {
    const waitingDoc: AdreStudioDocument = {
      id,
      name: file.name,
      format: extracted.format,
      sizeBytes: file.size,
      ingestedAt,
      status: 'waiting',
      progressLabel: 'Held in Waiting pile by Safety Gate (v1)',
      pageCount: extracted.pageCount,
      charCount: extracted.extractedText.length,
      extractedText: extracted.extractedText,
      safetyStatus: 'waiting',
      safetyReason: safety.reason,
      hasInMemorySource: true,
    };
    onStageUpdate(waitingDoc);
    return { doc: waitingDoc, profile: null, safetyReason: safety.reason };
  }

  onStageUpdate({
    status: 'structuring',
    progressLabel: 'Structuring sections, topics, and key passages...',
    safetyStatus: 'safety_ok',
    safetyReason: safety.reason,
  });

  // Yield briefly to let UI paint real stage transitions cleanly
  await new Promise((r) => setTimeout(r, 30));

  onStageUpdate({
    status: 'analysing',
    progressLabel: 'Analysing tone, register, and recurring themes...',
  });

  const draftDoc: AdreStudioDocument = {
    id,
    name: file.name,
    format: extracted.format,
    sizeBytes: file.size,
    ingestedAt,
    status: 'profiling',
    progressLabel: 'Building source-attributed narrative profile...',
    pageCount: extracted.pageCount,
    charCount: extracted.extractedText.length,
    extractedText: extracted.extractedText,
    safetyStatus: 'safety_ok',
    safetyReason: safety.reason,
    hasInMemorySource: true,
  };
  onStageUpdate(draftDoc);

  const profile = buildNarrativeProfile(draftDoc);

  const readyDoc: AdreStudioDocument = {
    ...draftDoc,
    status: 'ready',
    progressLabel: `Ready (${profile.wordCount} words · ${profile.pageCount} page/section)`,
  };
  onStageUpdate(readyDoc);

  return { doc: readyDoc, profile, safetyReason: safety.reason };
}
