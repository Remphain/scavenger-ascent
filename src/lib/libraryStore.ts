import { readFileInChunksAsText } from './chunkedFileReader.ts';
import {
  SADC_COUNTRIES,
  getAnnualSubjectHours,
  type SadcCountryCurriculum,
  type SadcGradeKey,
  type SadcSubjectEntry,
  type SchoolPhaseKey,
} from '../data/sadcSchoolCurricula.ts';
import {
  DEFAULT_BASELINE_PACKS,
  PACK_STORAGE_KEY,
  STARTER_PACK_EXAMPLES,
  validateDeclarativePack,
  type DeclarativePack,
} from './declarativePacks.ts';
import { createCheckpoint } from './evoWatcher.ts';
import {
  loadAdreStudioSnapshot,
  saveAdreStudioSnapshot,
  type AdreStudioSnapshot,
} from './adreDb.ts';

export const LIBRARY_DB_NAME = 'scav_library';
export const LIBRARY_STORE_NAME = 'items';
export const LIBRARY_COUNTRY_KEY = 'scav_lib_cc';
export const LIBRARY_FOLDERS_KEY = 'scav_folders2';
export const LIBRARY_UPGRADE_URL_KEY = 'scav_up_url';
export const LIBRARY_UPGRADE_UNDO_KEY = 'scav_up_undo';
export const REMOVED_INVESTIGATIONS_BACKUP_KEY = 'scav_removed_backup';
export const STANDALONE_EVOLUTION_KEY = 'scav_standalone_evolution_v1';
export const LAST_FULL_BACKUP_KEY = 'scav_last_full_backup_at';
export const WORKSPACE_CASES_STORAGE_KEY = 'scav_ledger_workspace_v1';
export const WORKSPACE_PREFS_STORAGE_KEY = 'scavenger_workspace_prefs_v1';
export const EVO_CHECKPOINTS_STORAGE_KEY = 'evo_checkpoints';
export const BUSINESS_RETAIL_BACKUP_KEY = 'scav_business_retail_v1';
export const ACADEMY_PROGRESS_BACKUP_KEY = 'scav_academy_clone_progress_v1';
export const USER_PROFILE_BACKUP_KEY = 'scav_user_profile_v1';
export const TEA_ROOM_STORAGE_KEY = 'scav_tea_room_v1';
export const PHOTO_STUDIO_BACKUP_KEY = 'scavenger_photo_studio_v1';
export const INTERACTIVE_CLASS_BACKUP_KEY = 'scav_interactive_class_state_v1';
export const MAX_LIBRARY_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per file safety cap
export const MAX_BACKUP_BLOB_BYTES = 10 * 1024 * 1024; // 10 MB per binary blob in JSON backup

export interface StoredLibraryRecord {
  id?: number;
  cc: string;
  name: string;
  text: string | null;
  blob: Blob | null;
  addedAt?: string;
}

export interface LibraryEntry {
  key: string;
  id?: number;
  name: string;
  source: 'uploaded' | 'teaching-module' | 'university' | 'study-guide';
  text: string | null;
  blob: Blob | null;
  path: string;
  cc: string;
  addedAt?: string;
  makeText?: () => string;
}

export interface LibraryFolderNode {
  name: string;
  fullPath: string;
  children: Record<string, LibraryFolderNode>;
  items: LibraryEntry[];
}

const ZA_HOME_LANG = ['Home Language', 'First Additional Language', 'Mathematics'];
const ZA_FD = [...ZA_HOME_LANG, 'Life Skills'];
const ZA_IP = [
  ...ZA_HOME_LANG,
  'Second Additional Language',
  'Natural Sciences and Technology',
  'Social Sciences/History',
  'Social Sciences/Geography',
  'Life Skills',
];
const ZA_SP = [
  ...ZA_HOME_LANG,
  'Second Additional Language',
  'Natural Sciences',
  'Social Sciences/History',
  'Social Sciences/Geography',
  'Technology',
  'Economic and Management Sciences',
  'Life Orientation',
  'Creative Arts',
];
const ZA_FET = [
  ...ZA_HOME_LANG,
  'Second Additional Language',
  'Mathematical Literacy',
  'Physical Sciences/Physics',
  'Physical Sciences/Chemistry',
  'Life Sciences',
  'Marine Sciences',
  'Accounting',
  'Business Studies',
  'Economics',
  'History',
  'Geography',
  'Life Orientation',
  'Computer Applications Technology',
  'Information Technology',
  'Engineering Graphics and Design',
  'Agricultural Sciences',
  'Consumer Studies',
  'Tourism',
  'Technical Mathematics',
  'Technical Sciences',
  'Agricultural Management Practices',
  'Agricultural Technology',
  'Civil Technology',
  'Electrical Technology',
  'Mechanical Technology',
  'Hospitality Studies',
  'Religion Studies',
  'Dance Studies',
  'Design',
  'Dramatic Arts',
  'Music',
  'Visual Arts',
];

const ZA_GRADES = [
  'Grade R',
  'Grade 1',
  'Grade 2',
  'Grade 3',
  'Grade 4',
  'Grade 5',
  'Grade 6',
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
];

const SUBJECT_KEYWORDS: Array<[string, RegExp]> = [
  ['Technical Mathematics', /\btechnical mathematics/i],
  ['Technical Sciences', /\btechnical sciences/i],
  ['Agricultural Management Practices', /\bagricultural management practices/i],
  ['Agricultural Technology', /\bagricultural technology/i],
  ['Civil Technology', /\bcivil technology/i],
  ['Electrical Technology', /\belectrical technology/i],
  ['Mechanical Technology', /\bmechanical technology/i],
  ['Hospitality Studies', /\bhospitality studies/i],
  ['Religion Studies', /\breligion studies/i],
  ['Dance Studies', /\bdance studies/i],
  ['Design', /\bdesign (grade|gr|paper)/i],
  ['Dramatic Arts', /\bdramatic arts/i],
  ['Music', /\bmusic/i],
  ['Visual Arts', /\bvisual arts/i],
  ['Agricultural Sciences', /\bagricultural sciences/i],
  ['Consumer Studies', /\bconsumer studies/i],
  ['Engineering Graphics and Design', /\bengineering graphics and design/i],
  ['Economic and Management Sciences', /\beconomic and management sciences/i],
  ['Mathematical Literacy', /math(ematical|s)? lit/i],
  ['Mathematics', /\bmath|algebra|geometry|calculus|trigonometr|wiskunde/i],
  ['Chemistry', /chemi|paper ?2.*physical|physical.*paper ?2|\bp2\b.*physical/i],
  ['Physics', /physic(s|al)/i],
  ['Life Sciences', /life science|biolog/i],
  ['Natural Sciences', /natural science/i],
  ['Accounting', /accounting/i],
  ['Business Studies', /business/i],
  ['Economics', /economic/i],
  ['History', /histor|geskiedenis/i],
  ['Geography', /geograph|geografie/i],
  ['Marine Sciences', /\bmarine sciences/i],
  ['Second Additional Language', /second additional language|\bSAL\b/i],
  ['First Additional Language', /additional language|\bFAL\b/i],
  ['Home Language', /home language|english|afrikaans|isizulu|isixhosa|sesotho|setswana|sepedi|xitsonga|siswati|tshivenda|isindebele|sign language|sasl/i],
  ['Life Orientation', /life orientation/i],
  ['Life Skills', /life skills/i],
  ['Information Technology', /information technology/i],
  ['Computer Applications Technology', /computer|\bCAT\b/i],
  ['Technology', /technology/i],
  ['Creative Arts', /creative arts/i],
  ['Tourism', /tourism/i],
];

function zaSubjectsForGrade(index: number): string[] {
  if (index === 0) return ['Home Language', 'Mathematics', 'Life Skills'];
  if (index < 4) return ZA_FD;
  if (index < 7) return ZA_IP;
  if (index < 10) return ZA_SP;
  return ZA_FET;
}

function zaPhaseForGrade(index: number): string {
  if (index < 4) return 'Foundation Phase';
  if (index < 7) return 'Intermediate Phase';
  if (index < 10) return 'Senior Phase';
  return 'FET Phase';
}

function cleanLabel(name: string): string {
  return name.replace(/\s*\/\s*/g, ' or ');
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getLibraryCountries(): Array<{ code: string; name: string }> {
  return SADC_COUNTRIES.map((c) => ({ code: c.code, name: c.name }));
}

export function getSelectedLibraryCountryCode(): string {
  try {
    const saved = localStorage.getItem(LIBRARY_COUNTRY_KEY) || 'ZA';
    if (saved === 'ZA') return 'ZA';
    return SADC_COUNTRIES.some((c) => c.code === saved) ? saved : 'ZA';
  } catch {
    return 'ZA';
  }
}

export function setSelectedLibraryCountryCode(code: string): void {
  try {
    localStorage.setItem(LIBRARY_COUNTRY_KEY, code);
  } catch {
    // Ignore storage errors
  }
}

export function getMovedFolderMap(): Record<string, string> {
  return readJson<Record<string, string>>(LIBRARY_FOLDERS_KEY, {});
}

export function moveLibraryItemToFolder(key: string, folderPath: string): void {
  const map = getMovedFolderMap();
  map[key] = folderPath;
  try {
    localStorage.setItem(LIBRARY_FOLDERS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

function phaseKeyForGradeNum(gradeNum: number): SchoolPhaseKey {
  if (gradeNum <= 3) return 'grade_1_3';
  if (gradeNum <= 6) return 'grade_4_6';
  if (gradeNum <= 9) return 'grade_7_9';
  return 'grade_10_12';
}

function getCountryByCode(code: string): SadcCountryCurriculum | undefined {
  return SADC_COUNTRIES.find((c) => c.code === code);
}

function subjectsForCountryGrade(
  country: SadcCountryCurriculum,
  gradeNum: number
): SadcSubjectEntry[] {
  const gKey = `grade_${gradeNum}` as SadcGradeKey;
  if (country.subjectsByGrade?.[gKey]?.length) {
    return country.subjectsByGrade[gKey];
  }
  const pKey = phaseKeyForGradeNum(gradeNum);
  return country.subjectsByPhase[pKey] || [];
}

export function getLibraryFolderPaths(countryCode: string): string[] {
  if (countryCode === 'ZA') {
    const paths: string[] = [];
    ZA_GRADES.forEach((gradeLabel, idx) => {
      zaSubjectsForGrade(idx).forEach((subj) => {
        paths.push(`School/${zaPhaseForGrade(idx)}/${gradeLabel}/${subj}`);
      });
    });
    paths.push('Other');
    return paths;
  }

  const country = getCountryByCode(countryCode);
  if (!country) return ['Other'];

  const paths: string[] = [];
  for (let i = 1; i <= 12; i++) {
    const pKey = phaseKeyForGradeNum(i);
    const phaseName = cleanLabel(country.phaseLabels[pKey] || zaPhaseForGrade(i));
    const subjects = subjectsForCountryGrade(country, i);
    for (const subj of subjects) {
      paths.push(`School/${phaseName}/Grade ${i}/${cleanLabel(subj.name)}`);
    }
  }
  paths.push('Other');
  return paths;
}

export function classifyDocumentPath(name: string, text: string | null): string {
  const sample = `${name} ${String(text || '').slice(0, 600)}`;
  const gradeMatch = sample.match(/(?:grade|gr\.?|graad)[ _-]*(R|1[0-2]|[1-9])(?![0-9a-z])/i);
  const gradeIndex = gradeMatch
    ? /r/i.test(gradeMatch[1])
      ? 0
      : Number(gradeMatch[1])
    : -1;

  const subjectHit =
    SUBJECT_KEYWORDS.find(([, re]) => re.test(name)) ||
    SUBJECT_KEYWORDS.find(([, re]) => re.test(sample));

  if (!subjectHit) {
    return gradeIndex < 0
      ? 'Other'
      : `School/${zaPhaseForGrade(gradeIndex)}/${ZA_GRADES[gradeIndex]}/Unsorted`;
  }
  if (gradeIndex < 0) {
    return `School/Grade not set/${subjectHit[0]}`;
  }
  const matchedSub =
    zaSubjectsForGrade(gradeIndex).find((s) => s.split('/').pop() === subjectHit[0]) ||
    subjectHit[0];
  return `School/${zaPhaseForGrade(gradeIndex)}/${ZA_GRADES[gradeIndex]}/${matchedSub}`;
}

export function resolveCountryItemPath(
  name: string,
  text: string | null,
  countryCode: string,
  validPaths: string[]
): string {
  const zaPath = classifyDocumentPath(name, text);
  if (countryCode === 'ZA') return zaPath;
  const match = zaPath.match(/Grade (\d+)\/(.+)$/);
  if (!match) return 'Other';
  const gradeSegment = `/Grade ${match[1]}/`;
  const leaf = (match[2].split('/').pop() || '').toLowerCase();
  return (
    validPaths.find(
      (p) => p.includes(gradeSegment) && (p.split('/').pop() || '').toLowerCase().includes(leaf)
    ) || 'Other'
  );
}

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const req = indexedDB.open(LIBRARY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(LIBRARY_STORE_NAME)) {
        req.result.createObjectStore(LIBRARY_STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open library database.'));
  });
}

function runLibraryTx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openLibraryDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(LIBRARY_STORE_NAME, mode);
        const req = fn(tx.objectStore(LIBRARY_STORE_NAME));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error || new Error('Library storage transaction failed.'));
        };
      })
  );
}

export async function listStoredLibraryFiles(): Promise<StoredLibraryRecord[]> {
  try {
    const records = await runLibraryTx<StoredLibraryRecord[]>('readonly', (store) =>
      store.getAll()
    );
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
}

export async function addFilesToLibrary(
  files: FileList | File[],
  countryCode: string
): Promise<{ added: number; skippedDuplicates: number; errors: string[] }> {
  const arr = Array.from(files);
  let added = 0;
  let skippedDuplicates = 0;
  const errors: string[] = [];
  const existing = await listStoredLibraryFiles();
  const seenKeys = new Set(
    existing
      .filter((r) => (r.cc || 'ZA') === countryCode)
      .map((r) => `${r.name.toLowerCase()}::${r.text !== null ? r.text.length : r.blob?.size ?? 0}`)
  );

  for (const file of arr) {
    try {
      if (file.size > MAX_LIBRARY_FILE_BYTES) {
        const mb = (file.size / (1024 * 1024)).toFixed(1);
        errors.push(`${file.name} is too large (${mb} MB). Keep individual files under 25 MB.`);
        continue;
      }
      const isText =
        /^text\/|json/.test(file.type) || /\.(txt|md|csv|json|log)$/i.test(file.name);
      const text = isText ? await readFileInChunksAsText(file) : null;
      const dedupeKey = `${file.name.toLowerCase()}::${text !== null ? text.length : file.size}`;
      if (seenKeys.has(dedupeKey)) {
        skippedDuplicates++;
        continue;
      }
      await runLibraryTx('readwrite', (store) =>
        store.add({
          cc: countryCode,
          name: file.name,
          text,
          blob: text === null ? file : null,
          addedAt: new Date().toISOString(),
        } satisfies StoredLibraryRecord)
      );
      seenKeys.add(dedupeKey);
      added++;
    } catch (err: any) {
      errors.push(`${file.name}: ${err?.message || 'Storage error'}`);
    }
  }
  return { added, skippedDuplicates, errors };
}

export async function deleteLibraryFile(id: number): Promise<void> {
  await runLibraryTx('readwrite', (store) => store.delete(id));
}

export function getIntegratedLessons(): Array<{
  key: string;
  name: string;
  source: 'teaching-module' | 'university';
  text: string;
}> {
  const out: Array<{
    key: string;
    name: string;
    source: 'teaching-module' | 'university';
    text: string;
  }> = [];

  const packs = readJson<DeclarativePack[]>(PACK_STORAGE_KEY, []);
  if (Array.isArray(packs)) {
    for (const pack of packs) {
      if (pack && pack.type === 'teaching-module') {
        out.push({
          key: `p:${pack.id}`,
          name: pack.name || pack.id,
          source: 'teaching-module',
          text: JSON.stringify(pack.data, null, 2),
        });
      }
    }
  }

  const evo = readJson<{ universityLibrary?: Array<{ id?: string; title?: string }> }>(
    STANDALONE_EVOLUTION_KEY,
    {}
  );
  if (Array.isArray(evo.universityLibrary)) {
    for (const paper of evo.universityLibrary) {
      out.push({
        key: `u:${paper.id || paper.title}`,
        name: String(paper.title || 'Study paper'),
        source: 'university',
        text: JSON.stringify(paper, null, 2),
      });
    }
  }

  return out;
}

export function buildStudyTimeGuideText(
  country: SadcCountryCurriculum,
  gradeKey: SadcGradeKey,
  subject: SadcSubjectEntry
): string {
  const hours = getAnnualSubjectHours(gradeKey, subject, country.code);
  const gradeLabel = gradeKey === 'grade_r' ? 'Grade R' : gradeKey.replace('grade_', 'Grade ');
  return [
    `${subject.name} — ${gradeLabel} (${country.name})`,
    `Curriculum: ${country.curriculumFramework}`,
    `Exam Body: ${country.examBody}`,
    `Category: ${subject.category}`,
    '',
    'Recommended Study Time Allocation:',
    `- Annual total: ${hours.annualHours} hours`,
    `- Weeks per year: ${hours.weeksPerYear} weeks`,
    `- Weekly study target: ${hours.weeklyHours} hours / week`,
    `- Per term (4 terms): ${hours.termHours} hours / term`,
    '',
    'Subject Focus:',
    subject.description,
  ].join('\n');
}

function generateCurriculumOutlines(
  countryCode: string,
  validPaths: string[]
): LibraryEntry[] {
  const country = getCountryByCode(countryCode);
  if (!country) return [];

  const entries: LibraryEntry[] = [];
  for (const path of validPaths) {
    const m = path.match(/\/Grade (\d+)\/(.+)$/);
    if (!m) continue;
    const gradeKey = `grade_${m[1]}` as SadcGradeKey;
    const leafLower = m[2].split('/')[0].toLowerCase();
    const subjects = subjectsForCountryGrade(country, Number(m[1]));
    const subj = subjects.find((s) => {
      const cleaned = cleanLabel(s.name).toLowerCase();
      return cleaned === m[2].toLowerCase() || cleaned.startsWith(leafLower);
    });
    if (subj) {
      entries.push({
        key: `c:${country.code}:${path}`,
        name: 'Study time guide (from curriculum)',
        source: 'study-guide',
        cc: country.code,
        path,
        text: null,
        blob: null,
        makeText: () => buildStudyTimeGuideText(country, gradeKey, subj),
      });
    }
  }
  return entries;
}

export async function buildLibraryTree(
  countryCode: string,
  searchQuery: string
): Promise<{
  root: LibraryFolderNode;
  paths: string[];
  totalItems: number;
  uploadedCount: number;
}> {
  const q = searchQuery.trim().toLowerCase();
  const movedMap = getMovedFolderMap();
  const paths = getLibraryFolderPaths(countryCode);

  const root: LibraryFolderNode = {
    name: 'Library',
    fullPath: '',
    children: {},
    items: [],
  };

  const ensureNode = (folderPath: string): LibraryFolderNode =>
    folderPath.split('/').reduce((node, segment) => {
      if (!node.children[segment]) {
        node.children[segment] = {
          name: segment,
          fullPath: node.fullPath ? `${node.fullPath}/${segment}` : segment,
          children: {},
          items: [],
        };
      }
      return node.children[segment];
    }, root);

  if (!q) {
    for (const p of paths) ensureNode(p);
  }

  const storedFiles = await listStoredLibraryFiles();
  let entries: LibraryEntry[] = storedFiles
    .filter((f) => (f.cc || 'ZA') === countryCode)
    .map((f) => {
      const key = `f:${f.id}`;
      return {
        key,
        id: f.id,
        name: f.name,
        source: 'uploaded',
        text: f.text,
        blob: f.blob,
        cc: f.cc || 'ZA',
        addedAt: f.addedAt,
        path: movedMap[key] || resolveCountryItemPath(f.name, f.text, countryCode, paths),
      };
    });

  const uploadedCount = entries.length;

  if (countryCode === 'ZA') {
    for (const lesson of getIntegratedLessons()) {
      entries.push({
        key: lesson.key,
        name: lesson.name,
        source: lesson.source,
        text: lesson.text,
        blob: null,
        cc: 'ZA',
        path:
          movedMap[lesson.key] ||
          resolveCountryItemPath(lesson.name, lesson.text, countryCode, paths),
      });
    }
  }

  if (q) {
    entries = entries.filter((item) =>
      `${item.name} ${item.text || ''}`.toLowerCase().includes(q)
    );
  }

  for (const item of entries) {
    ensureNode(item.path).items.push(item);
  }

  let totalItems = entries.length;
  if (!q) {
    const outlines = generateCurriculumOutlines(countryCode, paths);
    for (const outline of outlines) {
      ensureNode(outline.path).items.push(outline);
      totalItems++;
    }
  }

  return { root, paths, totalItems, uploadedCount };
}

export function countFolderItems(node: LibraryFolderNode): number {
  let count = node.items.length;
  for (const child of Object.values(node.children)) {
    count += countFolderItems(child);
  }
  return count;
}

export function downloadLibraryBlob(name: string, content: Blob | string): void {
  const blob = typeof content === 'string' ? new Blob([content], { type: 'application/json' }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ── Automatic GitHub Raw-URL Upgrades ── */

export function getSavedUpgradeUrl(): string {
  try {
    return localStorage.getItem(LIBRARY_UPGRADE_URL_KEY) || '';
  } catch {
    return '';
  }
}

export function hasUndoUpgradeBackup(): boolean {
  try {
    return Boolean(localStorage.getItem(LIBRARY_UPGRADE_UNDO_KEY));
  } catch {
    return false;
  }
}

export async function runLibraryUpgradeCheck(rawUrl: string): Promise<{
  ok: boolean;
  installed: number;
  message: string;
}> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(LIBRARY_UPGRADE_URL_KEY);
    } catch {
      // Ignore
    }
    return { ok: true, installed: 0, message: 'Automatic upgrades turned off.' };
  }

  if (!trimmed.startsWith('https://raw.githubusercontent.com/')) {
    return {
      ok: false,
      installed: 0,
      message: 'Use a valid https://raw.githubusercontent.com/... address.',
    };
  }

  try {
    localStorage.setItem(LIBRARY_UPGRADE_URL_KEY, trimmed);
    const res = await fetch(trimmed, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Address returned HTTP ${res.status}`);
    }
    const payload = await res.json();
    const candidates = Array.isArray(payload) ? payload : [payload];
    const prevRaw = localStorage.getItem(PACK_STORAGE_KEY) || '[]';
    const current = JSON.parse(prevRaw) as DeclarativePack[];
    const next = [...current];
    let installed = 0;

    for (const item of candidates) {
      let pack: Omit<DeclarativePack, 'enabled' | 'installedAt'>;
      try {
        pack = validateDeclarativePack(item);
      } catch {
        continue;
      }
      if (pack.type === 'executable-extension') continue;
      const existing = next.find((p) => p.id === pack.id);
      if (existing && existing.version === pack.version) continue;
      const filtered = next.filter((p) => p.id !== pack.id);
      filtered.unshift({
        ...pack,
        enabled: existing ? existing.enabled : true,
        installedAt: new Date().toISOString(),
      });
      next.length = 0;
      next.push(...filtered);
      installed++;
    }

    if (installed > 0) {
      createCheckpoint('before remote upgrade');
      localStorage.setItem(LIBRARY_UPGRADE_UNDO_KEY, prevRaw);
      localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('scavenger-packs-updated'));
    }

    return {
      ok: true,
      installed,
      message:
        installed > 0
          ? `${installed} upgrade pack${installed === 1 ? '' : 's'} installed.`
          : 'Already up to date.',
    };
  } catch (err: any) {
    return {
      ok: false,
      installed: 0,
      message: `Upgrade check failed: ${err?.message || 'Network error'}`,
    };
  }
}

export function undoLastLibraryUpgrade(): { ok: boolean; message: string } {
  try {
    const backup = localStorage.getItem(LIBRARY_UPGRADE_UNDO_KEY);
    if (!backup) {
      return { ok: false, message: 'No previous upgrade snapshot found to undo.' };
    }
    localStorage.setItem(PACK_STORAGE_KEY, backup);
    localStorage.removeItem(LIBRARY_UPGRADE_UNDO_KEY);
    localStorage.removeItem(LIBRARY_UPGRADE_URL_KEY);
    window.dispatchEvent(new Event('scavenger-packs-updated'));
    return {
      ok: true,
      message: 'Previous packs restored and automatic upgrades turned off.',
    };
  } catch {
    return { ok: false, message: 'Could not restore previous upgrade state.' };
  }
}

/* ── Removed Investigations Backup ── */

export function hasRemovedInvestigationsBackup(): boolean {
  try {
    const raw = localStorage.getItem(REMOVED_INVESTIGATIONS_BACKUP_KEY);
    return Boolean(raw && raw !== '{}');
  } catch {
    return false;
  }
}

export function downloadRemovedInvestigationsBackup(): boolean {
  try {
    const raw = localStorage.getItem(REMOVED_INVESTIGATIONS_BACKUP_KEY);
    if (!raw) return false;
    downloadLibraryBlob('investigations-backup.json', raw);
    return true;
  } catch {
    return false;
  }
}

export function deleteRemovedInvestigationsBackup(): void {
  try {
    localStorage.removeItem(REMOVED_INVESTIGATIONS_BACKUP_KEY);
  } catch {
    // Ignore storage errors
  }
}

/* ── Built-in Safe Starter Setup (No External Downloads Needed) ── */

export interface StarterGuideSpec {
  id: string;
  fileName: string;
  title: string;
  summary: string;
  text: string;
}

export const STARTER_LIBRARY_GUIDES: StarterGuideSpec[] = [
  {
    id: 'guide-getting-started',
    fileName: 'Start Here — Plain-English Guide.txt',
    title: 'Start Here — Plain-English Guide',
    summary: 'How to use this app without installing browser extensions or downloading anything risky.',
    text: [
      'WELCOME — PLAIN-ENGLISH QUICK GUIDE',
      '===================================',
      '',
      'You do NOT need to download browser extensions or scripts from outside websites.',
      'Everything you need to read, save, check claims, and study is already built in.',
      '',
      '1. Save notes & articles offline',
      '   - Use "Find Free Articles" right inside the Library to search Wikipedia and OpenAlex.',
      '   - Tap "Save to Library" to keep a copy offline so you can read it anytime.',
      '   - Tap "Add files" if you already have your own PDF, note, or spreadsheet.',
      '',
      '2. Stay organized automatically',
      '   - Pick your country in the Library dropdown.',
      '   - Files with a grade or subject in their name (like "Grade 10 Maths") are sorted automatically.',
      '   - Use the "Move" button to put any file into another folder.',
      '',
      '3. Keep it safe',
      '   - Only install recommended built-in packs or plain documents you trust.',
      '   - If something ever looks off, open "Error Ledger & Rollback" and tap "Restore" on a saved checkpoint.',
    ].join('\n'),
  },
  {
    id: 'guide-fact-check-5-steps',
    fileName: '5-Step Fact-Checking Checklist.txt',
    title: '5-Step Fact-Checking Checklist',
    summary: 'A simple checklist for checking any claim, news story, or social media post.',
    text: [
      '5-STEP FACT-CHECKING CHECKLIST',
      '==============================',
      '',
      '1. Who said it? Look for the original source or official document—not just a repost.',
      '2. What is the exact quote? Check that the exact words appear in the source.',
      '3. Is there a second independent source? Two websites copying the same story only count as one source.',
      '4. Check for the other side. Search for denials, corrections, or alternative explanations.',
      '5. Label how strong the proof is. Separate confirmed facts from guesses or opinions.',
    ].join('\n'),
  },
  {
    id: 'guide-evidence-grades',
    fileName: 'Evidence Grades 1 to 7 Explained Simply.txt',
    title: 'Evidence Grades 1 to 7 Explained Simply',
    summary: 'What the 1–7 strength scale means in everyday language.',
    text: [
      'EVIDENCE GRADES (1 TO 7) — EXPLAINED SIMPLY',
      '===========================================',
      '',
      'The grade measures how well-documented a claim is—NOT whether it is guaranteed true.',
      '',
      '- Grade 1–2: Weak / early lead (headline only, snippet, or single unreviewed note).',
      '- Grade 3–4: Moderate (abstract or full text, or confirmed by 2 independent sources).',
      '- Grade 5–6: Strong (full document read + multiple independent sources).',
      '- Grade 7: Very strong (full text + 3 or more independent sources + primary record checked, no unresolved contradictions).',
      '',
      'Tip: Any unreviewed contradiction automatically lowers the grade by 1 point until you check it.',
    ].join('\n'),
  },
  {
    id: 'guide-study-tips',
    fileName: 'Study Guide — Organizing School Notes.txt',
    title: 'Study Guide — Organizing School Notes',
    summary: 'Simple naming tricks so your study files file themselves into the right grade and subject.',
    text: [
      'STUDY GUIDE — ORGANIZING SCHOOL NOTES',
      '=====================================',
      '',
      'When saving or uploading notes, include the grade and subject in the file name.',
      'Examples that sort automatically:',
      '- Grade 10 Mathematics Algebra Notes.txt',
      '- Grade 12 Physical Sciences Paper 2 Chemistry.pdf',
      '- Grade 7 Social Sciences History.md',
      '- Grade 5 Natural Sciences.txt',
      '',
      'Every subject folder also includes a free "Study time guide" showing recommended weekly and per-term hours.',
    ].join('\n'),
  },
];

export interface TrustedResourceLink {
  name: string;
  category: string;
  field: string;
  exactPrompt: string;
  url: string;
  searchUrl: string;
  description: string;
}

export const TRUSTED_FREE_RESOURCES: TrustedResourceLink[] = [
  {
    name: 'arXiv.org',
    category: 'AI & Machine Learning Preprints',
    field: 'cs.CL · econ.GN · cs.SI · q-fin.RM',
    exactPrompt:
      'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction OR framing))',
    url: 'https://arxiv.org/',
    searchUrl:
      'https://arxiv.org/search/?query=' +
      encodeURIComponent(
        'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction OR framing))'
      ) +
      '&searchtype=all',
    description:
      'Premier open-access repository for physics, mathematics, computer science, economics, and machine learning research.',
  },
  {
    name: 'Papers With Code',
    category: 'ML Research & Benchmarks',
    field: 'Machine Learning Benchmarks & Open Code',
    exactPrompt: 'fact verification evidence retrieval benchmark',
    url: 'https://paperswithcode.com/',
    searchUrl:
      'https://paperswithcode.com/search?q=' +
      encodeURIComponent('fact verification evidence retrieval benchmark'),
    description:
      'Free scientific papers linked directly to open-source code repositories, SOTA benchmarks, and evaluation datasets.',
  },
  {
    name: 'OpenAlex',
    category: 'Free Academic Papers',
    field: 'Global Peer-Reviewed Works · Policy & Economics',
    exactPrompt: 'public procurement conflict of interest beneficial ownership',
    url: 'https://openalex.org/',
    searchUrl:
      'https://openalex.org/works?filter=default.search:' +
      encodeURIComponent('public procurement conflict of interest beneficial ownership'),
    description:
      'Search hundreds of millions of free academic papers, citations, and abstracts across global university disciplines.',
  },
  {
    name: 'Semantic Scholar',
    category: 'AI-Powered Research Index',
    field: 'Computer Science · Social Sciences · Citation Graphs',
    exactPrompt: 'evidence retrieval fact checking contradiction detection',
    url: 'https://www.semanticscholar.org/',
    searchUrl:
      'https://www.semanticscholar.org/search?q=' +
      encodeURIComponent('evidence retrieval fact checking contradiction detection'),
    description:
      'Scholarly database from the Allen Institute for AI featuring one-sentence TL;DR summaries and citation graphs.',
  },
  {
    name: 'Hugging Face Daily Papers',
    category: 'Trending AI & Models',
    field: 'Transformers · Reasoning · Document Grounding',
    exactPrompt: 'verification reasoning grounding',
    url: 'https://huggingface.co/papers',
    searchUrl:
      'https://huggingface.co/papers?q=' +
      encodeURIComponent('verification reasoning grounding'),
    description:
      'Community-vetted and trending daily machine learning, transformer, and foundation model research papers.',
  },
  {
    name: 'Distill.pub',
    category: 'Visual Machine Learning',
    field: 'Interpretability · Attention & Attribution',
    exactPrompt: 'attention attribution interpretability feature visualization',
    url: 'https://distill.pub/',
    searchUrl:
      'https://scholar.google.com/scholar?q=' +
      encodeURIComponent('site:distill.pub attention interpretability'),
    description:
      'Peer-reviewed, interactive visual explanations of machine learning concepts, attention mechanisms, and optimization.',
  },
  {
    name: 'Wikipedia',
    category: 'General Reference',
    field: 'Public Background & Primary Reference Citations',
    exactPrompt: 'beneficial ownership public procurement transparency',
    url: 'https://en.wikipedia.org/',
    searchUrl:
      'https://en.wikipedia.org/w/index.php?search=' +
      encodeURIComponent('beneficial ownership public procurement transparency'),
    description: 'Free starting-point encyclopedia with source references at the bottom of articles.',
  },
  {
    name: 'Siyavula Open Textbooks',
    category: 'South Africa Maths & Science',
    field: 'CAPS Mathematics & Physical Sciences (Grades 10–12)',
    exactPrompt: 'Grade 12 mathematics calculus algebra physical sciences',
    url: 'https://www.siyavula.com/',
    searchUrl: 'https://www.siyavula.com/read',
    description: 'Free CAPS-aligned Mathematics and Physical Sciences textbooks for Grades 10–12.',
  },
  {
    name: 'OpenStax',
    category: 'Free Textbooks',
    field: 'Peer-Reviewed College & High-School Textbooks',
    exactPrompt: 'introductory statistics econometrics critical thinking',
    url: 'https://openstax.org/',
    searchUrl: 'https://openstax.org/subjects',
    description: 'Peer-reviewed, free college and high-school textbooks with no sign-up required.',
  },
  {
    name: 'Khan Academy',
    category: 'Guided Lessons',
    field: 'Mathematics · Probability · Finance & History',
    exactPrompt: 'statistics probability linear regression inference',
    url: 'https://www.khanacademy.org/',
    searchUrl:
      'https://www.khanacademy.org/search?page_search_query=' +
      encodeURIComponent('statistics probability linear regression inference'),
    description: 'Free step-by-step lessons and practice exercises across maths, science, and history.',
  },
  {
    name: 'SA Dept. of Basic Education',
    category: 'Official Past Papers',
    field: 'NSC Past Examination Papers & Marking Guidelines',
    exactPrompt: 'NSC Mathematics Paper 1 past examination memorandum',
    url: 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate(NSC)Examinations/NSCPastExaminationpapers.aspx',
    searchUrl:
      'https://www.education.gov.za/Curriculum/NationalSeniorCertificate(NSC)Examinations/NSCPastExaminationpapers.aspx',
    description: 'Official South African National Senior Certificate past exam papers and memos.',
  },
];

export async function saveTextToLibrary(
  name: string,
  text: string,
  countryCode: string
): Promise<boolean> {
  try {
    const existing = await listStoredLibraryFiles();
    if (existing.some((r) => (r.cc || 'ZA') === countryCode && r.name === name)) {
      return false;
    }
    await runLibraryTx('readwrite', (store) =>
      store.add({
        cc: countryCode,
        name,
        text,
        blob: null,
        addedAt: new Date().toISOString(),
      } satisfies StoredLibraryRecord)
    );
    return true;
  } catch {
    return false;
  }
}

export async function installStarterLibraryGuides(
  countryCode: string
): Promise<{ added: number; total: number }> {
  let added = 0;
  for (const guide of STARTER_LIBRARY_GUIDES) {
    const saved = await saveTextToLibrary(guide.fileName, guide.text, countryCode);
    if (saved) added++;
  }
  return { added, total: STARTER_LIBRARY_GUIDES.length };
}

export function getRecommendedStarterPackList(): DeclarativePack[] {
  const now = new Date().toISOString();
  const candidates: DeclarativePack[] = [...DEFAULT_BASELINE_PACKS];

  for (const example of Object.values(STARTER_PACK_EXAMPLES)) {
    if (example.type === 'executable-extension') continue;
    if (!candidates.some((p) => p.id === example.id)) {
      candidates.push({
        ...example,
        enabled: true,
        installedAt: now,
      });
    }
  }
  return candidates.filter((p) => p.type !== 'executable-extension');
}

export function installRecommendedStarterPacks(): {
  installed: number;
  alreadyHad: number;
  message: string;
} {
  try {
    const prevRaw = localStorage.getItem(PACK_STORAGE_KEY) || '[]';
    const current = JSON.parse(prevRaw) as DeclarativePack[];
    const next = Array.isArray(current) ? [...current] : [];
    const recommended = getRecommendedStarterPackList();
    let installed = 0;
    let alreadyHad = 0;

    for (const pack of recommended) {
      if (next.some((p) => p.id === pack.id)) {
        alreadyHad++;
        continue;
      }
      next.push({
        ...pack,
        enabled: true,
        installedAt: new Date().toISOString(),
      });
      installed++;
    }

    if (installed > 0) {
      createCheckpoint('before starter packs');
      localStorage.setItem(LIBRARY_UPGRADE_UNDO_KEY, prevRaw);
      localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('scavenger-packs-updated'));
    }

    return {
      installed,
      alreadyHad,
      message:
        installed > 0
          ? `Installed ${installed} safe built-in pack${installed === 1 ? '' : 's'} (checkpoint saved).`
          : `All ${alreadyHad} recommended starter packs are already installed.`,
    };
  } catch (err: any) {
    return {
      installed: 0,
      alreadyHad: 0,
      message: `Could not install starter packs: ${err?.message || 'Storage error'}`,
    };
  }
}

export interface FreeReferenceResult {
  id: string;
  title: string;
  source: 'Wikipedia' | 'OpenAlex';
  url: string;
  date: string;
  snippet: string;
  fullText: string;
}

export async function searchFreeReferenceArticles(
  query: string
): Promise<{ results: FreeReferenceResult[]; errors: string[] }> {
  const q = query.trim();
  if (!q) return { results: [], errors: [] };

  const results: FreeReferenceResult[] = [];
  const errors: string[] = [];

  const wikiTask = async () => {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        q
      )}&gsrlimit=4&prop=extracts&explaintext=1&exchars=4000&format=json&origin=*`
    );
    if (!res.ok) throw new Error(`Wikipedia returned ${res.status}`);
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {}) as Array<{
      pageid: number;
      title: string;
      extract?: string;
    }>;
    for (const page of pages) {
      const text = (page.extract || '').trim();
      if (!page.title || !text) continue;
      results.push({
        id: `wiki:${page.pageid}`,
        title: page.title,
        source: 'Wikipedia',
        url: `https://en.wikipedia.org/?curid=${page.pageid}`,
        date: '',
        snippet: text.slice(0, 220) + (text.length > 220 ? '…' : ''),
        fullText: `${page.title}\nSource: Wikipedia (https://en.wikipedia.org/?curid=${page.pageid})\n\n${text}`,
      });
    }
  };

  const openAlexTask = async () => {
    const res = await fetch(
      `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=4`
    );
    if (!res.ok) throw new Error(`OpenAlex returned ${res.status}`);
    const data = await res.json();
    const works = (data?.results || []) as Array<{
      id: string;
      title?: string;
      doi?: string;
      publication_year?: number;
      abstract_inverted_index?: Record<string, number[]>;
      primary_location?: { source?: { display_name?: string } };
    }>;
    for (const w of works) {
      if (!w.title) continue;
      const words: string[] = [];
      for (const [word, positions] of Object.entries(w.abstract_inverted_index || {})) {
        for (const pos of positions) words[pos] = word;
      }
      const abstract = words.filter(Boolean).join(' ').trim();
      const pub = w.primary_location?.source?.display_name || 'OpenAlex';
      const url = w.doi || w.id;
      results.push({
        id: `oa:${w.id}`,
        title: w.title,
        source: 'OpenAlex',
        url,
        date: w.publication_year ? String(w.publication_year) : '',
        snippet: abstract
          ? abstract.slice(0, 220) + (abstract.length > 220 ? '…' : '')
          : 'No abstract available; click to open source page.',
        fullText: `${w.title}\nSource: ${pub}${w.publication_year ? ` (${w.publication_year})` : ''}\nURL: ${url}\n\n${
          abstract || 'Abstract unavailable from OpenAlex.'
        }`,
      });
    }
  };

  const settled = await Promise.allSettled([wikiTask(), openAlexTask()]);
  if (settled[0].status === 'rejected') {
    errors.push('Wikipedia search unavailable right now.');
  }
  if (settled[1].status === 'rejected') {
    errors.push('OpenAlex search unavailable right now.');
  }

  return { results, errors };
}

/* ── Browser Storage Safety & Full Portable Backup / Restore ── */

export interface StorageSafetyInfo {
  supported: boolean;
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  percentUsed: number | null;
}

export async function getStorageSafetyInfo(): Promise<StorageSafetyInfo> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return {
      supported: false,
      persisted: false,
      usageBytes: null,
      quotaBytes: null,
      percentUsed: null,
    };
  }
  try {
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    const estimate = navigator.storage.estimate ? await navigator.storage.estimate() : null;
    const usageBytes = typeof estimate?.usage === 'number' ? estimate.usage : null;
    const quotaBytes = typeof estimate?.quota === 'number' ? estimate.quota : null;
    const percentUsed =
      usageBytes !== null && quotaBytes && quotaBytes > 0
        ? Math.min(100, (usageBytes / quotaBytes) * 100)
        : null;
    return { supported: true, persisted, usageBytes, quotaBytes, percentUsed };
  } catch {
    return {
      supported: false,
      persisted: false,
      usageBytes: null,
      quotaBytes: null,
      percentUsed: null,
    };
  }
}

export async function requestPersistentStorage(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return {
      ok: false,
      message: 'This browser does not offer extra storage lock. Download a backup file regularly instead.',
    };
  }
  try {
    const granted = await navigator.storage.persist();
    return granted
      ? {
          ok: true,
          message: 'Storage protection enabled. Your browser will avoid clearing your offline files automatically.',
        }
      : {
          ok: false,
          message:
            'Your browser kept standard storage mode. Saving a backup copy now and then keeps everything safe.',
        };
  } catch {
    return {
      ok: false,
      message: 'Could not turn on storage protection right now. You can still download a backup file.',
    };
  }
}

export function formatStorageBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return 'Unknown';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function getLastFullBackupAt(): string | null {
  try {
    return localStorage.getItem(LAST_FULL_BACKUP_KEY);
  } catch {
    return null;
  }
}

interface SerializedBackupItem {
  cc: string;
  name: string;
  text: string | null;
  blobBase64: string | null;
  blobType: string | null;
  addedAt?: string;
}

interface PortableLibraryBackup {
  schema: 'scav.library-backup.v1' | 'scav.full-backup.v2';
  exportedAt: string;
  countryCode: string;
  folders: Record<string, string>;
  packsRaw: string | null;
  items: SerializedBackupItem[];
  skippedLargeBlobs: number;
  workspaceCases?: unknown[];
  workspaceActiveId?: string | null;
  workspacePrefs?: Record<string, unknown> | null;
  evoCheckpoints?: unknown[];
  adreSnapshot?: AdreStudioSnapshot | null;
  businessRetail?: Record<string, unknown> | null;
  academyProgress?: Record<string, unknown> | null;
  userProfile?: Record<string, unknown> | null;
  teaRoomClaims?: unknown[];
  photoStudioSettings?: Record<string, unknown> | null;
  interactiveClassState?: Record<string, unknown> | null;
  standaloneEvolution?: Record<string, unknown> | null;
}

export function stripSecretsDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecretsDeep);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/^(api_?key|keys|secret|token|password|openrouterKey|geminiKey)$/i.test(k)) {
        continue;
      }
      out[k] = stripSecretsDeep(v);
    }
    return out;
  }
  return value;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read file for backup.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

export async function exportFullLibraryBackup(): Promise<{
  ok: boolean;
  itemCount: number;
  caseCount: number;
  adreDocCount: number;
  skippedLargeBlobs: number;
  message: string;
}> {
  try {
    const records = await listStoredLibraryFiles();
    const items: SerializedBackupItem[] = [];
    let skippedLargeBlobs = 0;

    for (const r of records) {
      let blobBase64: string | null = null;
      let blobType: string | null = null;
      if (r.text === null && r.blob) {
        if (r.blob.size > MAX_BACKUP_BLOB_BYTES) {
          skippedLargeBlobs++;
          continue;
        }
        blobBase64 = await blobToBase64(r.blob);
        blobType = r.blob.type || 'application/octet-stream';
      }
      items.push({
        cc: r.cc || 'ZA',
        name: r.name,
        text: r.text ?? null,
        blobBase64,
        blobType,
        addedAt: r.addedAt || new Date().toISOString(),
      });
    }

    // Gather investigation cases (stripping any secret/API key fields)
    let workspaceCases: unknown[] = [];
    let workspaceActiveId: string | null = null;
    try {
      const wsRaw = localStorage.getItem(WORKSPACE_CASES_STORAGE_KEY);
      if (wsRaw) {
        const ws = JSON.parse(wsRaw) as { cases?: unknown[]; activeId?: string | null };
        if (Array.isArray(ws?.cases)) {
          workspaceCases = stripSecretsDeep(ws.cases) as unknown[];
        }
        workspaceActiveId = typeof ws?.activeId === 'string' ? ws.activeId : null;
      }
    } catch {
      workspaceCases = [];
    }

    // Gather workspace preferences (theme, simple/all view, sidebar layout)
    let workspacePrefs: Record<string, unknown> | null = null;
    try {
      const prefsRaw = localStorage.getItem(WORKSPACE_PREFS_STORAGE_KEY);
      if (prefsRaw) {
        workspacePrefs = stripSecretsDeep(JSON.parse(prefsRaw)) as Record<string, unknown>;
      }
    } catch {
      workspacePrefs = null;
    }

    // Gather Evo Watcher checkpoints
    let evoCheckpoints: unknown[] = [];
    try {
      const ckRaw = localStorage.getItem(EVO_CHECKPOINTS_STORAGE_KEY);
      const parsedCk = ckRaw ? JSON.parse(ckRaw) : [];
      if (Array.isArray(parsedCk)) evoCheckpoints = parsedCk;
    } catch {
      evoCheckpoints = [];
    }

    // Gather ADRE Studio documents & narrative profiles
    let adreSnapshot: AdreStudioSnapshot | null = null;
    let adreDocCount = 0;
    try {
      const loaded = await loadAdreStudioSnapshot();
      if (loaded.snapshot?.documents?.length) {
        adreSnapshot = loaded.snapshot;
        adreDocCount = loaded.snapshot.documents.length;
      }
    } catch {
      adreSnapshot = null;
    }

    // Gather Business & Retail Intelligence state
    let businessRetail: Record<string, unknown> | null = null;
    try {
      const bizRaw = localStorage.getItem(BUSINESS_RETAIL_BACKUP_KEY);
      if (bizRaw) {
        businessRetail = stripSecretsDeep(JSON.parse(bizRaw)) as Record<string, unknown>;
      }
    } catch {
      businessRetail = null;
    }

    // Gather Academy study progress
    let academyProgress: Record<string, unknown> | null = null;
    try {
      const acadRaw = localStorage.getItem(ACADEMY_PROGRESS_BACKUP_KEY);
      if (acadRaw) {
        academyProgress = stripSecretsDeep(JSON.parse(acadRaw)) as Record<string, unknown>;
      }
    } catch {
      academyProgress = null;
    }

    // Gather User Profile
    let userProfile: Record<string, unknown> | null = null;
    try {
      const profRaw = localStorage.getItem(USER_PROFILE_BACKUP_KEY);
      if (profRaw) {
        userProfile = stripSecretsDeep(JSON.parse(profRaw)) as Record<string, unknown>;
      }
    } catch {
      userProfile = null;
    }

    // Gather Tea Room claim history
    let teaRoomClaims: unknown[] = [];
    try {
      const teaRaw = localStorage.getItem(TEA_ROOM_STORAGE_KEY);
      const parsedTea = teaRaw ? JSON.parse(teaRaw) : [];
      if (Array.isArray(parsedTea)) {
        teaRoomClaims = stripSecretsDeep(parsedTea) as unknown[];
      }
    } catch {
      teaRoomClaims = [];
    }

    // Gather Photo Studio develop presets
    let photoStudioSettings: Record<string, unknown> | null = null;
    try {
      const psRaw = localStorage.getItem(PHOTO_STUDIO_BACKUP_KEY);
      if (psRaw) {
        photoStudioSettings = stripSecretsDeep(JSON.parse(psRaw)) as Record<string, unknown>;
      }
    } catch {
      photoStudioSettings = null;
    }

    // Gather Interactive Class study sessions
    let interactiveClassState: Record<string, unknown> | null = null;
    try {
      const icRaw = localStorage.getItem(INTERACTIVE_CLASS_BACKUP_KEY);
      if (icRaw) {
        interactiveClassState = stripSecretsDeep(JSON.parse(icRaw)) as Record<string, unknown>;
      }
    } catch {
      interactiveClassState = null;
    }

    // Gather University / Standalone Evolution papers
    let standaloneEvolution: Record<string, unknown> | null = null;
    try {
      const evoRaw = localStorage.getItem(STANDALONE_EVOLUTION_KEY);
      if (evoRaw) {
        standaloneEvolution = stripSecretsDeep(JSON.parse(evoRaw)) as Record<string, unknown>;
      }
    } catch {
      standaloneEvolution = null;
    }

    const exportedAt = new Date().toISOString();
    const backup: PortableLibraryBackup = {
      schema: 'scav.full-backup.v2',
      exportedAt,
      countryCode: getSelectedLibraryCountryCode(),
      folders: getMovedFolderMap(),
      packsRaw: localStorage.getItem(PACK_STORAGE_KEY),
      items,
      skippedLargeBlobs,
      workspaceCases,
      workspaceActiveId,
      workspacePrefs,
      evoCheckpoints,
      adreSnapshot,
      businessRetail,
      academyProgress,
      userProfile,
      teaRoomClaims,
      photoStudioSettings,
      interactiveClassState,
      standaloneEvolution,
    };

    const stamp = exportedAt.slice(0, 10);
    downloadLibraryBlob(`scav-full-backup-${stamp}.json`, JSON.stringify(backup));
    try {
      localStorage.setItem(LAST_FULL_BACKUP_KEY, exportedAt);
    } catch {
      // Ignore quota errors
    }

    const summaryParts = [
      `${items.length} Library item${items.length === 1 ? '' : 's'}`,
      `${workspaceCases.length} case${workspaceCases.length === 1 ? '' : 's'}`,
    ];
    if (adreDocCount > 0) {
      summaryParts.push(`${adreDocCount} ADRE doc${adreDocCount === 1 ? '' : 's'}`);
    }

    return {
      ok: true,
      itemCount: items.length,
      caseCount: workspaceCases.length,
      adreDocCount,
      skippedLargeBlobs,
      message:
        skippedLargeBlobs > 0
          ? `Full backup downloaded (${summaryParts.join(', ')}). Skipped ${skippedLargeBlobs} file${
              skippedLargeBlobs === 1 ? '' : 's'
            } over 10 MB.`
          : `Full backup downloaded (${summaryParts.join(', ')}, folders & starter packs). No private keys included.`,
    };
  } catch (err: any) {
    return {
      ok: false,
      itemCount: 0,
      caseCount: 0,
      adreDocCount: 0,
      skippedLargeBlobs: 0,
      message: `Backup could not be created: ${err?.message || 'Storage error'}`,
    };
  }
}

export async function importFullLibraryBackup(file: File): Promise<{
  ok: boolean;
  restoredItems: number;
  restoredCases: number;
  restoredAdreDocs: number;
  skippedDuplicates: number;
  countryCode?: string;
  message: string;
}> {
  try {
    if (file.size > 60 * 1024 * 1024) {
      return {
        ok: false,
        restoredItems: 0,
        restoredCases: 0,
        restoredAdreDocs: 0,
        skippedDuplicates: 0,
        message: 'That backup file is over 60 MB and cannot be imported safely.',
      };
    }

    const raw = await file.text();
    const parsed = JSON.parse(raw) as Partial<PortableLibraryBackup>;
    const isValidSchema =
      parsed?.schema === 'scav.full-backup.v2' || parsed?.schema === 'scav.library-backup.v1';
    if (!parsed || !isValidSchema || !Array.isArray(parsed.items)) {
      return {
        ok: false,
        restoredItems: 0,
        restoredCases: 0,
        restoredAdreDocs: 0,
        skippedDuplicates: 0,
        message: 'This file is not a valid backup created by this app.',
      };
    }

    // Safety checkpoint before modifying installed packs or cases
    createCheckpoint('before backup restore');

    // Merge folder preferences safely
    if (parsed.folders && typeof parsed.folders === 'object') {
      const mergedFolders = { ...getMovedFolderMap(), ...parsed.folders };
      try {
        localStorage.setItem(LIBRARY_FOLDERS_KEY, JSON.stringify(mergedFolders));
      } catch {
        // Ignore quota errors
      }
    }

    // Restore valid non-executable declarative packs if present
    if (typeof parsed.packsRaw === 'string' && parsed.packsRaw.trim()) {
      try {
        const candidatePacks = JSON.parse(parsed.packsRaw);
        if (Array.isArray(candidatePacks)) {
          const safePacks: DeclarativePack[] = [];
          for (const p of candidatePacks) {
            try {
              const valid = validateDeclarativePack(p);
              if (valid.type === 'executable-extension') continue;
              safePacks.push({
                ...valid,
                enabled: p?.enabled !== false,
                installedAt:
                  typeof p?.installedAt === 'string' ? p.installedAt : new Date().toISOString(),
              });
            } catch {
              continue;
            }
          }
          if (safePacks.length > 0) {
            const prevRaw = localStorage.getItem(PACK_STORAGE_KEY) || '[]';
            localStorage.setItem(LIBRARY_UPGRADE_UNDO_KEY, prevRaw);
            localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(safePacks));
            window.dispatchEvent(new Event('scavenger-packs-updated'));
          }
        }
      } catch {
        // Skip invalid pack blob without failing restore
      }
    }

    // Restore / merge investigation cases safely by ID
    let restoredCases = 0;
    if (Array.isArray(parsed.workspaceCases) && parsed.workspaceCases.length > 0) {
      try {
        const curRaw = localStorage.getItem(WORKSPACE_CASES_STORAGE_KEY);
        const cur = curRaw
          ? (JSON.parse(curRaw) as { cases?: Array<{ id?: string }>; activeId?: string | null })
          : { cases: [], activeId: null };
        const byId = new Map<string, Record<string, unknown>>();
        for (const c of Array.isArray(cur.cases) ? cur.cases : []) {
          if (c && typeof c.id === 'string') byId.set(c.id, c as Record<string, unknown>);
        }
        for (const c of parsed.workspaceCases) {
          if (!c || typeof c !== 'object') continue;
          const rec = c as Record<string, unknown>;
          if (typeof rec.id !== 'string' || !rec.id.trim()) continue;
          const existingRec = byId.get(rec.id);
          if (existingRec) {
            const existingUpdated = String(existingRec.updatedAt || '');
            const incomingUpdated = String(rec.updatedAt || '');
            if (existingUpdated && incomingUpdated && existingUpdated >= incomingUpdated) {
              continue;
            }
          }
          byId.set(rec.id, rec);
          restoredCases++;
        }
        const mergedCases = Array.from(byId.values());
        const activeId =
          typeof parsed.workspaceActiveId === 'string'
            ? parsed.workspaceActiveId
            : cur.activeId ?? null;
        localStorage.setItem(
          WORKSPACE_CASES_STORAGE_KEY,
          JSON.stringify({ cases: mergedCases, activeId })
        );
      } catch {
        // Ignore case merge failure without breaking Library restore
      }
    }

    // Restore workspace preferences if included
    if (parsed.workspacePrefs && typeof parsed.workspacePrefs === 'object') {
      try {
        const existingPrefsRaw = localStorage.getItem(WORKSPACE_PREFS_STORAGE_KEY);
        const existingPrefs = existingPrefsRaw ? JSON.parse(existingPrefsRaw) : {};
        localStorage.setItem(
          WORKSPACE_PREFS_STORAGE_KEY,
          JSON.stringify({ ...existingPrefs, ...parsed.workspacePrefs })
        );
      } catch {
        // Ignore quota errors
      }
    }

    // Restore ADRE documents snapshot if included
    let restoredAdreDocs = 0;
    if (
      parsed.adreSnapshot &&
      typeof parsed.adreSnapshot === 'object' &&
      Array.isArray(parsed.adreSnapshot.documents) &&
      parsed.adreSnapshot.documents.length > 0
    ) {
      try {
        const existingAdre = await loadAdreStudioSnapshot();
        const docById = new Map(existingAdre.snapshot.documents.map((d) => [d.id, d]));
        for (const doc of parsed.adreSnapshot.documents) {
          if (doc && typeof doc.id === 'string' && !docById.has(doc.id)) {
            docById.set(doc.id, { ...doc, hasInMemorySource: false });
            restoredAdreDocs++;
          }
        }
        const mergedSnap: AdreStudioSnapshot = {
          version: 2,
          documents: Array.from(docById.values()),
          profilesByDocId: {
            ...existingAdre.snapshot.profilesByDocId,
            ...(parsed.adreSnapshot.profilesByDocId || {}),
          },
          activeDocId:
            existingAdre.snapshot.activeDocId ?? parsed.adreSnapshot.activeDocId ?? null,
          history: [
            ...(parsed.adreSnapshot.history || []),
            ...existingAdre.snapshot.history,
          ].slice(0, 120),
          updatedAt: new Date().toISOString(),
        };
        await saveAdreStudioSnapshot(mergedSnap);
      } catch {
        // Ignore ADRE merge failure
      }
    }

    // Safely merge Business & Retail Intelligence state without losing local records
    if (parsed.businessRetail && typeof parsed.businessRetail === 'object') {
      try {
        const incoming = parsed.businessRetail as Record<string, any>;
        const existingRaw = localStorage.getItem(BUSINESS_RETAIL_BACKUP_KEY);
        const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, any>) : null;
        if (!existing) {
          localStorage.setItem(BUSINESS_RETAIL_BACKUP_KEY, JSON.stringify(incoming));
        } else {
          const recById = new Map<string, any>();
          for (const r of Array.isArray(incoming.records) ? incoming.records : []) {
            if (r?.id) recById.set(String(r.id), r);
          }
          for (const r of Array.isArray(existing.records) ? existing.records : []) {
            if (r?.id) recById.set(String(r.id), r);
          }
          const actionById = new Map<string, any>();
          for (const a of Array.isArray(incoming.plan?.actions) ? incoming.plan.actions : []) {
            if (a?.id) actionById.set(String(a.id), a);
          }
          for (const a of Array.isArray(existing.plan?.actions) ? existing.plan.actions : []) {
            if (a?.id) actionById.set(String(a.id), a);
          }
          const benchById = new Map<string, any>();
          for (const b of Array.isArray(incoming.plan?.benchmarks) ? incoming.plan.benchmarks : []) {
            if (b?.id) benchById.set(String(b.id), b);
          }
          for (const b of Array.isArray(existing.plan?.benchmarks) ? existing.plan.benchmarks : []) {
            if (b?.id) benchById.set(String(b.id), b);
          }
          const mergedBiz = {
            ...incoming,
            ...existing,
            profile: existing.profile?.name ? existing.profile : { ...(incoming.profile || {}), ...(existing.profile || {}) },
            records: Array.from(recById.values()),
            diagnosis: {
              ...(incoming.diagnosis || {}),
              ...(existing.diagnosis || {}),
              answers: {
                ...(incoming.diagnosis?.answers || {}),
                ...(existing.diagnosis?.answers || {}),
              },
            },
            plan: {
              ...(incoming.plan || {}),
              ...(existing.plan || {}),
              adoptedMeasures: Array.from(
                new Set([
                  ...(Array.isArray(incoming.plan?.adoptedMeasures) ? incoming.plan.adoptedMeasures : []),
                  ...(Array.isArray(existing.plan?.adoptedMeasures) ? existing.plan.adoptedMeasures : []),
                ])
              ),
              altChecks: {
                ...(incoming.plan?.altChecks || {}),
                ...(existing.plan?.altChecks || {}),
              },
              benchmarks: Array.from(benchById.values()),
              actions: Array.from(actionById.values()),
            },
            methodologyChecked: Array.from(
              new Set([
                ...(Array.isArray(incoming.methodologyChecked) ? incoming.methodologyChecked : []),
                ...(Array.isArray(existing.methodologyChecked) ? existing.methodologyChecked : []),
              ])
            ),
          };
          localStorage.setItem(BUSINESS_RETAIL_BACKUP_KEY, JSON.stringify(mergedBiz));
        }
        window.dispatchEvent(new Event('scav-business-updated'));
      } catch {
        // Ignore business merge failure
      }
    }

    // Safely merge Academy progress without losing completed lessons or test/exam attempts
    if (parsed.academyProgress && typeof parsed.academyProgress === 'object') {
      try {
        const inc = parsed.academyProgress as Record<string, any>;
        const curRaw = localStorage.getItem(ACADEMY_PROGRESS_BACKUP_KEY);
        const cur = curRaw ? (JSON.parse(curRaw) as Record<string, any>) : null;
        if (!cur) {
          localStorage.setItem(ACADEMY_PROGRESS_BACKUP_KEY, JSON.stringify(inc));
        } else {
          const unionRecordArrays = (
            a: Record<string, string[]> | undefined,
            b: Record<string, string[]> | undefined
          ) => {
            const out: Record<string, string[]> = {};
            const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
            for (const k of keys) {
              out[k] = Array.from(new Set([...(a?.[k] || []), ...(b?.[k] || [])]));
            }
            return out;
          };
          const mergeAttempts = (arrA: any[] | undefined, arrB: any[] | undefined) => {
            const m = new Map<string, any>();
            for (const x of Array.isArray(arrA) ? arrA : []) if (x?.id) m.set(String(x.id), x);
            for (const x of Array.isArray(arrB) ? arrB : []) if (x?.id) m.set(String(x.id), x);
            return Array.from(m.values());
          };
          const mergedAcademy = {
            completedLessons: unionRecordArrays(inc.completedLessons, cur.completedLessons),
            checkedRequirements: unionRecordArrays(inc.checkedRequirements, cur.checkedRequirements),
            testAttempts: mergeAttempts(inc.testAttempts, cur.testAttempts),
            examAttempts: mergeAttempts(inc.examAttempts, cur.examAttempts),
          };
          localStorage.setItem(ACADEMY_PROGRESS_BACKUP_KEY, JSON.stringify(mergedAcademy));
        }
        window.dispatchEvent(new Event('scav-academy-updated'));
      } catch {
        // Ignore academy merge failure
      }
    }

    // Safely merge User Profile (preserve current preferredName if already set)
    if (parsed.userProfile && typeof parsed.userProfile === 'object') {
      try {
        const inc = parsed.userProfile as Record<string, unknown>;
        const curRaw = localStorage.getItem(USER_PROFILE_BACKUP_KEY);
        const cur = curRaw ? (JSON.parse(curRaw) as Record<string, unknown>) : {};
        const hasExistingName = typeof cur?.preferredName === 'string' && cur.preferredName.trim().length > 0;
        const mergedProfile = hasExistingName ? { ...inc, ...cur } : { ...cur, ...inc };
        localStorage.setItem(USER_PROFILE_BACKUP_KEY, JSON.stringify(mergedProfile));
        window.dispatchEvent(new CustomEvent('scav-user-profile-changed', { detail: mergedProfile }));
      } catch {
        // Ignore profile merge failure
      }
    }

    // Safely merge Tea Room claim checks by ID
    if (Array.isArray(parsed.teaRoomClaims) && parsed.teaRoomClaims.length > 0) {
      try {
        const curRaw = localStorage.getItem(TEA_ROOM_STORAGE_KEY);
        const curArr = curRaw ? JSON.parse(curRaw) : [];
        const byId = new Map<string, any>();
        for (const item of parsed.teaRoomClaims as any[]) {
          if (item && typeof item === 'object' && item.id) byId.set(String(item.id), item);
        }
        for (const item of Array.isArray(curArr) ? curArr : []) {
          if (item && typeof item === 'object' && item.id) byId.set(String(item.id), item);
        }
        localStorage.setItem(TEA_ROOM_STORAGE_KEY, JSON.stringify(Array.from(byId.values())));
        window.dispatchEvent(new Event('scav-tea-updated'));
      } catch {
        // Ignore tea room merge failure
      }
    }

    // Safely merge Photo Studio presets (preserve existing asset edits)
    if (parsed.photoStudioSettings && typeof parsed.photoStudioSettings === 'object') {
      try {
        const curRaw = localStorage.getItem(PHOTO_STUDIO_BACKUP_KEY);
        const cur = curRaw ? (JSON.parse(curRaw) as Record<string, unknown>) : {};
        localStorage.setItem(
          PHOTO_STUDIO_BACKUP_KEY,
          JSON.stringify({ ...parsed.photoStudioSettings, ...cur })
        );
      } catch {
        // Ignore photo studio merge failure
      }
    }

    // Safely merge Interactive Class sessions (preserve current sessions)
    if (parsed.interactiveClassState && typeof parsed.interactiveClassState === 'object') {
      try {
        const curRaw = localStorage.getItem(INTERACTIVE_CLASS_BACKUP_KEY);
        const cur = curRaw ? (JSON.parse(curRaw) as Record<string, unknown>) : {};
        localStorage.setItem(
          INTERACTIVE_CLASS_BACKUP_KEY,
          JSON.stringify({ ...parsed.interactiveClassState, ...cur })
        );
      } catch {
        // Ignore interactive class merge failure
      }
    }

    // Safely merge Standalone Evolution / University Library papers by ID/title
    if (parsed.standaloneEvolution && typeof parsed.standaloneEvolution === 'object') {
      try {
        const inc = parsed.standaloneEvolution as Record<string, any>;
        const curRaw = localStorage.getItem(STANDALONE_EVOLUTION_KEY);
        const cur = curRaw ? (JSON.parse(curRaw) as Record<string, any>) : {};
        const byKey = new Map<string, any>();
        for (const p of Array.isArray(inc.universityLibrary) ? inc.universityLibrary : []) {
          const k = String(p?.id || p?.title || '');
          if (k) byKey.set(k, p);
        }
        for (const p of Array.isArray(cur.universityLibrary) ? cur.universityLibrary : []) {
          const k = String(p?.id || p?.title || '');
          if (k) byKey.set(k, p);
        }
        localStorage.setItem(
          STANDALONE_EVOLUTION_KEY,
          JSON.stringify({
            ...inc,
            ...cur,
            universityLibrary: Array.from(byKey.values()),
          })
        );
      } catch {
        // Ignore evolution merge failure
      }
    }

    if (
      typeof parsed.countryCode === 'string' &&
      SADC_COUNTRIES.some((c) => c.code === parsed.countryCode)
    ) {
      setSelectedLibraryCountryCode(parsed.countryCode);
    }

    const existing = await listStoredLibraryFiles();
    const seen = new Set(
      existing.map(
        (r) =>
          `${(r.cc || 'ZA').toLowerCase()}::${r.name.toLowerCase()}::${
            r.text !== null ? r.text.length : r.blob?.size ?? 0
          }`
      )
    );

    let restoredItems = 0;
    let skippedDuplicates = 0;

    for (const item of parsed.items) {
      if (!item || typeof item.name !== 'string' || !item.name.trim()) continue;
      const cc = typeof item.cc === 'string' && item.cc ? item.cc : 'ZA';
      const hasText = typeof item.text === 'string';
      const blob =
        !hasText && typeof item.blobBase64 === 'string' && item.blobBase64
          ? base64ToBlob(item.blobBase64, item.blobType || 'application/octet-stream')
          : null;
      if (!hasText && !blob) continue;

      const sizeKey = hasText ? item.text!.length : blob!.size;
      const key = `${cc.toLowerCase()}::${item.name.toLowerCase()}::${sizeKey}`;
      if (seen.has(key)) {
        skippedDuplicates++;
        continue;
      }

      await runLibraryTx('readwrite', (store) =>
        store.add({
          cc,
          name: item.name,
          text: hasText ? item.text : null,
          blob,
          addedAt: typeof item.addedAt === 'string' ? item.addedAt : new Date().toISOString(),
        } satisfies StoredLibraryRecord)
      );
      seen.add(key);
      restoredItems++;
    }

    window.dispatchEvent(new Event('scav-full-backup-restored'));

    const parts = [
      `${restoredItems} Library item${restoredItems === 1 ? '' : 's'}`,
    ];
    if (restoredCases > 0) parts.push(`${restoredCases} case${restoredCases === 1 ? '' : 's'}`);
    if (restoredAdreDocs > 0) {
      parts.push(`${restoredAdreDocs} ADRE doc${restoredAdreDocs === 1 ? '' : 's'}`);
    }

    return {
      ok: true,
      restoredItems,
      restoredCases,
      restoredAdreDocs,
      skippedDuplicates,
      countryCode:
        typeof parsed.countryCode === 'string' ? parsed.countryCode : undefined,
      message: `Backup restored (${parts.join(', ')})${
        skippedDuplicates > 0
          ? ` · ${skippedDuplicates} duplicate${skippedDuplicates === 1 ? '' : 's'} safely skipped`
          : ''
      }. A safety checkpoint was saved first.`,
    };
  } catch (err: any) {
    return {
      ok: false,
      restoredItems: 0,
      restoredCases: 0,
      restoredAdreDocs: 0,
      skippedDuplicates: 0,
      message: `Could not restore backup: ${err?.message || 'Invalid file'}`,
    };
  }
}

export function downloadTextNote(name: string, text: string): void {
  const fileName = /\.(txt|md|csv|json|log)$/i.test(name) ? name : `${name}.txt`;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  downloadLibraryBlob(fileName, blob);
}


