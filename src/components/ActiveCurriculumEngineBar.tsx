import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSearch,
  Globe,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  getCurriculumCoverageStats,
  reallocateCurriculumItem,
  scanAndAllocateUploadedDocument,
  type SynthesizedCurriculumItem,
} from '../lib/autonomousCurriculumEngine.ts';
import {
  loadActiveSeekerState,
  runActiveCurriculumSeekCycle,
  setActiveSeekerEnabled,
  type ActiveSeekerState,
} from '../lib/activeCurriculumSeeker.ts';
import { extractDocumentContent } from '../lib/adreStudioEngine.ts';
import {
  getSadcCountry,
  getSadcEducationStandard,
  loadSelectedSadcCountryCode,
} from '../data/sadcSchoolCurricula.ts';
import { getMergedGlobalFaculties } from '../data/universityFaculties.ts';
import { ADRE_DISCIPLINE_OPTIONS } from '../data/educationAcademy.ts';

interface ActiveCurriculumEngineBarProps {
  preferredScope: 'faculty' | 'school' | 'balanced';
  onRecordAuditNote?: (note: string) => void;
}

export const ActiveCurriculumEngineBar: React.FC<ActiveCurriculumEngineBarProps> = ({
  preferredScope,
  onRecordAuditNote,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [seekerState, setSeekerState] = useState<ActiveSeekerState>(() =>
    loadActiveSeekerState()
  );
  const [coverageVersion, setCoverageVersion] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const [isScanningFile, setIsScanningFile] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [lastResult, setLastResult] = useState<{
    kind: 'ok' | 'warn';
    message: string;
    item?: SynthesizedCurriculumItem;
  } | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [regionCode, setRegionCode] = useState(() => loadSelectedSadcCountryCode());

  const region = useMemo(() => getSadcCountry(regionCode), [regionCode]);
  const standard = useMemo(() => getSadcEducationStandard(regionCode), [regionCode]);
  const coverage = useMemo(() => getCurriculumCoverageStats(), [coverageVersion]);
  const allDepartments = useMemo(
    () =>
      getMergedGlobalFaculties().flatMap((f) =>
        f.departments.map((d) => ({ id: d.id, name: d.name, faculty: f.name }))
      ),
    []
  );

  // Sync updates from curriculum, seeker, and regional storage
  useEffect(() => {
    const onCurr = () => setCoverageVersion((v) => v + 1);
    const onSeeker = (e: Event) => {
      const detail = (e as CustomEvent<ActiveSeekerState>).detail;
      setSeekerState(detail || loadActiveSeekerState());
    };
    const onStorage = () => {
      setRegionCode(loadSelectedSadcCountryCode());
      setCoverageVersion((v) => v + 1);
    };
    window.addEventListener('scav-curriculum-updated', onCurr);
    window.addEventListener('scav-seeker-updated', onSeeker);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('scav-curriculum-updated', onCurr);
      window.removeEventListener('scav-seeker-updated', onSeeker);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Refresh region badge gently whenever this bar renders or user switches country
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = loadSelectedSadcCountryCode();
      setRegionCode((prev) => (prev === next ? prev : next));
    }, 2000);
    return () => window.clearInterval(id);
  }, []);

  // Gentle active background seeking (respects 4-minute cooldown inside runActiveCurriculumSeekCycle)
  useEffect(() => {
    if (!seekerState.enabled) return;
    const runGentle = () => {
      void runActiveCurriculumSeekCycle({ preferredScope, force: false }).then((res) => {
        setSeekerState(res.state);
        if (res.entry && res.entry.allocatedCount > 0) {
          setCoverageVersion((v) => v + 1);
        }
      });
    };
    const initial = window.setTimeout(runGentle, 15000);
    const loop = window.setInterval(runGentle, 4 * 60 * 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(loop);
    };
  }, [seekerState.enabled, preferredScope]);

  const handleSeekNow = async () => {
    setIsSeeking(true);
    setLastResult(null);
    try {
      const res = await runActiveCurriculumSeekCycle({ preferredScope, force: true });
      setSeekerState(res.state);
      setCoverageVersion((v) => v + 1);
      if (res.entry) {
        if (res.entry.allocatedCount > 0) {
          setLastResult({
            kind: 'ok',
            message: `Actively sought "${res.entry.targetName}" (${res.entry.regionCode}) → fetched ${res.entry.fetchedCount} source(s) & allocated ${res.entry.allocatedCount} new course/test package(s).`,
          });
          onRecordAuditNote?.(
            `[Active Seeker] Fetched ${res.entry.fetchedCount} sources for ${res.entry.targetName} (${res.entry.allocatedCount} allocated).`
          );
        } else if (res.entry.error) {
          setLastResult({
            kind: 'warn',
            message: `Seek attempt for "${res.entry.targetName}" could not reach public APIs (${res.entry.error}). Will retry automatically.`,
          });
        } else {
          setLastResult({
            kind: 'ok',
            message: `Checked "${res.entry.targetName}" (${res.entry.fetchedCount} source(s) found; already synced into your library).`,
          });
        }
      }
    } finally {
      setIsSeeking(false);
    }
  };

  const handleScanFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsScanningFile(true);
    setLastResult(null);
    try {
      for (const file of Array.from(files)) {
        setScanProgress(`Reading ${file.name}...`);
        const extracted = await extractDocumentContent(file, (label) =>
          setScanProgress(`${file.name}: ${label}`)
        );
        const res = scanAndAllocateUploadedDocument({
          fileName: file.name,
          text: extracted.extractedText,
          format: extracted.format,
          pageCount: extracted.pageCount,
        });
        setCoverageVersion((v) => v + 1);
        if (res.excludedReason) {
          setLastResult({
            kind: 'warn',
            message: `${file.name}: ${res.excludedReason}`,
          });
        } else if (res.item) {
          setLastResult({
            kind: 'ok',
            message: `Scanned "${file.name}" (${res.item.readingAnalysis?.wordsRead.toLocaleString() || 0} words) → allocated to ${res.item.targetDisciplineName} (${res.item.readingAnalysis?.confidencePct || 0}% match).`,
            item: res.item,
          });
          onRecordAuditNote?.(
            `[Document Scanner] "${file.name}" read & allocated to ${res.item.targetDisciplineName}.`
          );
        }
      }
    } catch (err) {
      setLastResult({
        kind: 'warn',
        message: `Could not read file: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsScanningFile(false);
      setScanProgress('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleSeeker = () => {
    const next = setActiveSeekerEnabled(!seekerState.enabled);
    setSeekerState(next);
  };

  return (
    <div className="p-4 bg-white dark:bg-zinc-900 border border-emerald-300/70 dark:border-emerald-800/60 rounded-xl space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200">
              <FileSearch className="w-3 h-3" />
              AUTONOMOUS DOCUMENT READER &amp; SEEKER
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/50">
              <Globe className="w-3 h-3" />
              {region.code} · {standard.qualificationFramework.split('(')[0].trim()} ({standard.assessmentSplit.courseworkPct}/{standard.assessmentSplit.examPct})
            </span>
            <span className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
              {coverage.totalSynthesized} source packages synced
            </span>
          </div>
          <p className="text-[11px] text-stone-600 dark:text-zinc-300">
            Drop or upload any PDF/text document — the app reads its full content, discerns the
            field of study, and builds courses, tests &amp; exams inside that field. Handover files
            remain excluded.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.md,.json,.csv,.html,.htm"
            className="hidden"
            onChange={(e) => void handleScanFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={isScanningFile}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs transition-colors disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            {isScanningFile ? 'Reading...' : 'Scan & Allocate Document'}
          </button>

          <button
            type="button"
            onClick={toggleSeeker}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
              seekerState.enabled
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                : 'bg-stone-100 dark:bg-zinc-800 border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Auto-Seek: {seekerState.enabled ? 'ON' : 'PAUSED'}
          </button>

          <button
            type="button"
            disabled={isSeeking}
            onClick={() => void handleSeekNow()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSeeking ? 'animate-spin' : ''}`} />
            {isSeeking ? 'Seeking...' : 'Seek Next Source'}
          </button>

          <button
            type="button"
            onClick={() => setShowLog((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-stone-600 dark:text-zinc-300 border border-stone-200 dark:border-zinc-700 rounded-lg hover:bg-stone-50 dark:hover:bg-zinc-800"
          >
            Log ({seekerState.logs.length})
            {showLog ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {isScanningFile && scanProgress && (
        <div className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 animate-pulse" />
          {scanProgress}
        </div>
      )}

      {lastResult && (
        <div
          className={`p-3 rounded-lg border text-xs space-y-2 ${
            lastResult.kind === 'ok'
              ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              {lastResult.kind === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              )}
              <span>{lastResult.message}</span>
            </div>

            {lastResult.item && (
              <select
                aria-label="Change allocated field of study"
                defaultValue=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val || !lastResult.item) return;
                  if (val === '__investigation__') {
                    reallocateCurriculumItem(lastResult.item.id, {
                      tool: 'scav_investigation_academy',
                      disciplineName: 'Investigation Academy',
                    });
                    setLastResult({
                      kind: 'ok',
                      message: `Moved "${lastResult.item.sourceTitle}" to Investigation Academy.`,
                    });
                  } else if (val.startsWith('disc:')) {
                    const name = val.slice(5);
                    reallocateCurriculumItem(lastResult.item.id, {
                      tool: 'andre_tutor',
                      disciplineName: name,
                    });
                    setLastResult({
                      kind: 'ok',
                      message: `Moved "${lastResult.item.sourceTitle}" to ${name}.`,
                    });
                  } else {
                    const dept = allDepartments.find((d) => d.id === val);
                    if (dept) {
                      reallocateCurriculumItem(lastResult.item.id, {
                        tool: 'university_faculties',
                        departmentId: dept.id,
                        disciplineName: dept.name,
                      });
                      setLastResult({
                        kind: 'ok',
                        message: `Moved "${lastResult.item.sourceTitle}" to ${dept.name}.`,
                      });
                    }
                  }
                  setCoverageVersion((v) => v + 1);
                  e.target.value = '';
                }}
                className="px-2 py-1 text-[11px] bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-800 dark:text-zinc-200"
              >
                <option value="">Override field…</option>
                <optgroup label="School / Core Disciplines">
                  {ADRE_DISCIPLINE_OPTIONS.map((name) => (
                    <option key={name} value={`disc:${name}`}>
                      {name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="University &amp; College Departments">
                  {allDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </optgroup>
                <option value="__investigation__">Investigation Academy</option>
              </select>
            )}
          </div>

          {lastResult.item?.readingAnalysis && (
            <div className="text-[11px] text-stone-700 dark:text-zinc-300 pl-6 space-y-1">
              <div>{lastResult.item.readingAnalysis.allocationReason}</div>
              {lastResult.item.readingAnalysis.matchedTerms.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {lastResult.item.readingAnalysis.matchedTerms.map((t) => (
                    <span
                      key={t}
                      className="px-1.5 py-0.5 rounded text-[10px] bg-white/90 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showLog && (
        <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2 text-[11px]">
          <div className="font-semibold text-stone-700 dark:text-zinc-200">
            Active Seeker &amp; Integrity Log ({seekerState.totalSourcesFetched} sources fetched ·{' '}
            {seekerState.totalCoursesAdded} course/test packages added)
          </div>
          {seekerState.logs.length === 0 ? (
            <div className="text-stone-500 dark:text-zinc-400">
              No seek runs logged yet. Click &ldquo;Seek Next Source&rdquo; or let Auto-Seek run in
              the background.
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto divide-y divide-stone-100 dark:divide-zinc-800">
              {seekerState.logs.map((entry, idx) => (
                <div key={`${entry.at}-${idx}`} className="py-1.5 flex flex-wrap justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-stone-800 dark:text-zinc-100">
                      {entry.targetName}
                    </span>{' '}
                    <span className="text-stone-500 dark:text-zinc-400">
                      [{entry.targetScope} · {entry.regionCode}]
                    </span>
                    {entry.error && (
                      <div className="text-amber-700 dark:text-amber-400">{entry.error}</div>
                    )}
                  </div>
                  <div className="font-mono text-stone-500 dark:text-zinc-400 shrink-0">
                    +{entry.fetchedCount} fetched · +{entry.allocatedCount} allocated
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
