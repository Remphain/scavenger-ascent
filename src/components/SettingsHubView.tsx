import React, { useRef, useState } from 'react';
import { BatteryCharging, ClipboardCheck, Download, FileCode2, Key, Languages, Trash2, Upload, Wrench } from 'lucide-react';
import { ConnectAiModal } from './ConnectAiModal.tsx';
import { CloudSyncCard } from './CloudSyncCard.tsx';
import { getProviderVerificationState, loadUserApiKeys } from '../lib/userAiClient.ts';
import {
  APP_VERSION,
  CONSTITUTION_RULES,
  OFFLINE_CAPABILITIES,
} from '../lib/version.ts';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';
import type { UpgradeSubTabKey } from '../lib/navigation.ts';
import { SCAV8_EVIDENCE_SCHEMA, uid } from '../lib/scav.ts';
import { downloadApkLauncherHtml } from '../lib/apkHtmlExport.ts';
import { formatBytes, readFileInChunksAsText } from '../lib/chunkedFileReader.ts';

interface SettingsHubViewProps {
  runtimeMode: 'server' | 'standalone';
  activeCase?: InvestigationCase | null;
  allCases?: InvestigationCase[];
  onImportBackup?: (jsonData: any) => void;
  onOpenCheckMyApp?: () => void;
  powerSaver?: boolean;
  onTogglePowerSaver?: (enabled: boolean) => void;
  onNavigate: (tab: TabKey, opts?: { upgradeSubTab?: UpgradeSubTabKey }) => void;
}

interface LocalGlossaryEntry {
  id: string;
  sourceTerm: string;
  sourceLang: string;
  targetLang: string;
  translation: string;
  note: string;
  verified: boolean;
}

const LOCAL_GLOSSARY_KEY = 'scav_settings_local_glossary_v1';

const ADRE_CAPABILITY_MATRIX: Array<[string, string]> = [
  [
    'Harm & Safety Gate (v1)',
    'Works offline (pattern check) — blocks weapon, bomb, poison, malware & self-harm how-to; allows history, victims, laws & defense. Deeper AI screening needs a connected provider.',
  ],
  [
    'ADRE Studio & PDFs',
    'Works offline & online — reads PDF, .xlsx, .docx & .pptx text and tracks what was actually inspected (text / abstract / figures / equations with "not inspected" where true).',
  ],
  [
    'Scanned Image PDFs (OCR)',
    'Honest limit — OCR is not built in yet. Scanned PDFs (<20 characters) are flagged OCR Needed without inventing text.',
  ],
  [
    'Andre Tutor Companion',
    'Single home in Education → Andre Tutor (Apprentice / Investigator / Analyst levels, assessed-work boundary, editable learning ledger).',
  ],
  [
    'ADRE Forage & Research Gateways',
    'Discovery via gateways + study chat; asks before opening any PDF and shows licence (or unknown). Live calls need internet.',
  ],
  [
    'Bilingual Glossary',
    'Stored locally below so it works offline without waiting for a server.',
  ],
];

function loadLocalGlossary(): LocalGlossaryEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_GLOSSARY_KEY);
    return raw ? (JSON.parse(raw) as LocalGlossaryEntry[]) : [];
  } catch {
    return [];
  }
}

export const SettingsHubView: React.FC<SettingsHubViewProps> = ({
  runtimeMode,
  activeCase,
  allCases = [],
  onImportBackup,
  onOpenCheckMyApp,
  powerSaver = true,
  onTogglePowerSaver,
  onNavigate,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [importProgress, setImportProgress] = useState<{ percent: number; label: string } | null>(null);
  const [connectAiOpen, setConnectAiOpen] = useState(false);
  const [userKeys, setUserKeys] = useState(() => loadUserApiKeys());

  const [glossary, setGlossary] = useState<LocalGlossaryEntry[]>(() => loadLocalGlossary());
  const [glossTerm, setGlossTerm] = useState('');
  const [glossSourceLang, setGlossSourceLang] = useState('isiZulu');
  const [glossTargetLang, setGlossTargetLang] = useState('English');
  const [glossTranslation, setGlossTranslation] = useState('');
  const [glossNote, setGlossNote] = useState('');

  const saveGlossary = (next: LocalGlossaryEntry[]) => {
    setGlossary(next);
    try {
      localStorage.setItem(LOCAL_GLOSSARY_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable
    }
  };

  const handleExportWorkspace = () => {
    const payload = {
      schema: 'scav8.unified-investigation',
      schema_version: '1.1.0',
      application: 'SCAVENGER Investigation Workbench',
      exportedAt: new Date().toISOString(),
      activeCaseId: activeCase?.id || '',
      cases: allCases,
      evidence_schema: SCAV8_EVIDENCE_SCHEMA,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'SCAV8_unified_investigation.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setBackupMsg({ kind: 'ok', text: `Exported ${allCases.length} investigation(s) to JSON.` });
  };

  const handleExportSchema = () => {
    const blob = new Blob([JSON.stringify(SCAV8_EVIDENCE_SCHEMA, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Scav8_evidence_investigation.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setBackupMsg({ kind: 'ok', text: 'Downloaded schema template JSON.' });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupMsg(null);
    setImportProgress({ percent: 0, label: `Reading "${file.name}" in small parts...` });
    try {
      const text = await readFileInChunksAsText(file, {
        onProgress: (p) => {
          setImportProgress({
            percent: p.percent,
            label: `Reading "${file.name}": ${p.percent}% (${formatBytes(p.loadedBytes)} / ${formatBytes(p.totalBytes)})`,
          });
        },
      });
      const parsed = JSON.parse(text);
      onImportBackup?.(parsed);
      setBackupMsg({ kind: 'ok', text: `Imported backup file "${file.name}".` });
    } catch (err: any) {
      setBackupMsg({
        kind: 'err',
        text: `That file is not valid JSON and was not imported (${err?.message || 'parse error'}).`,
      });
    } finally {
      setImportProgress(null);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Single place where the version number is shown */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            Settings &amp; More
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Plain-language offline report, version, backups, ADRE Status &amp; Glossary, and older rooms in one flat list.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {onOpenCheckMyApp && (
            <button
              type="button"
              onClick={onOpenCheckMyApp}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] transition-colors"
            >
              <ClipboardCheck className="w-4 h-4" />
              Check My App
            </button>
          )}
          <div className="text-right font-mono-tabular">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Version</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">{APP_VERSION}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {runtimeMode === 'server' ? 'Server connected' : 'Offline / standalone mode'}
            </div>
          </div>
        </div>
      </section>

      {/* Power Saver Mode (ON by default for Tecno Spark Go 2024 / 3 GB RAM Android) */}
      <section className="bg-white dark:bg-[#1E222D] border border-emerald-300/70 dark:border-emerald-800/70 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <BatteryCharging className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            Power Saver Mode (Android 3 GB RAM)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Turned on by default for smoother speed on phones like Tecno Spark Go 2024. Turns off background animations and heavy blur effects, keeps simple 2D views first, and frees 3D memory whenever closed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onTogglePowerSaver?.(!powerSaver)}
          className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg border transition-colors shrink-0 ${
            powerSaver
              ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
              : 'bg-slate-100 dark:bg-[#131722] text-slate-800 dark:text-slate-200 border-slate-300 dark:border-[#2A2E39]'
          }`}
        >
          {powerSaver ? 'Power Saver: ON' : 'Power Saver: OFF'}
        </button>
      </section>

      {/* AI Provider Keys Management */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Key className="w-4 h-4 text-[#2962FF] shrink-0" />
            AI Provider Keys (Gemini &amp; OpenRouter)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {(() => {
              const g = getProviderVerificationState(userKeys, 'gemini');
              const o = getProviderVerificationState(userKeys, 'openrouter');
              const parts: string[] = [];
              if (g.state === 'verified') parts.push(`Gemini verified (${g.model || 'active'})`);
              else if (g.state === 'unverified') parts.push('Gemini saved — not tested yet');
              if (o.state === 'verified') parts.push(`OpenRouter verified (${o.model || 'active'})`);
              else if (o.state === 'unverified') parts.push('OpenRouter saved — not tested yet');
              return parts.length > 0
                ? parts.join(' · ')
                : 'No AI keys added on this device yet. Keys are never marked connected until a real test passes.';
            })()}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConnectAiOpen(true)}
          className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] shrink-0"
        >
          Manage AI Keys →
        </button>
      </section>
      <ConnectAiModal
        open={connectAiOpen}
        onClose={() => setConnectAiOpen(false)}
        onSavedKeys={() => setUserKeys(loadUserApiKeys())}
      />

      {/* Account & Cloud Sync */}
      <CloudSyncCard
        runtimeMode={runtimeMode}
        activeCase={activeCase}
        allCases={allCases}
        onImportBackup={onImportBackup}
      />

      {/* Honest Offline Report */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Offline Report (what works without a server)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Android APKs have no built-in server. Every feature that needs a server shows a plain sentence instead of failing silently.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#2A2E39] text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Feature</th>
                <th className="py-2 pr-3 font-medium">Area</th>
                <th className="py-2 pr-3 font-medium">Offline status</th>
                <th className="py-2 font-medium">Plain note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#2A2E39]/60">
              {OFFLINE_CAPABILITIES.map((row) => (
                <tr key={row.id}>
                  <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{row.feature}</td>
                  <td className="py-2 pr-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">{row.area}</td>
                  <td className="py-2 pr-3 font-mono-tabular whitespace-nowrap">
                    {row.availability === 'offline'
                      ? 'Works offline'
                      : row.availability === 'network_optional'
                      ? 'Needs internet'
                      : 'Needs server'}
                  </td>
                  <td className="py-2 text-slate-600 dark:text-slate-300">{row.plainNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Backups, Export & Standalone APK Download (moved from Audit) */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Backups, Export &amp; APK Download
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Save all investigations to a JSON file, restore a backup, download the schema template, or export the standalone HTML launcher. Invalid JSON files show an error instead of failing silently.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportWorkspace}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-lg hover:bg-[#1E53E5]"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full Workspace JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-lg hover:border-[#2962FF]"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Backup JSON
          </button>
          <button
            type="button"
            onClick={handleExportSchema}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-lg hover:border-[#2962FF]"
          >
            Download Schema Template
          </button>
          <button
            type="button"
            onClick={downloadApkLauncherHtml}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#2A2E39] rounded-lg hover:border-[#2962FF]"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Download Standalone APK HTML
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
        {importProgress && (
          <div className="space-y-1">
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#2962FF] transition-all duration-150"
                style={{ width: `${Math.max(4, importProgress.percent)}%` }}
              />
            </div>
            <p className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300 break-anywhere">
              {importProgress.label}
            </p>
          </div>
        )}
        {backupMsg && (
          <p
            className={`text-xs ${
              backupMsg.kind === 'err'
                ? 'text-rose-700 dark:text-rose-300 font-medium'
                : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {backupMsg.text}
          </p>
        )}
      </section>

      {/* Single Self-Improvement & Playbooks Home */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[#2962FF]" />
            Self-Improvement, Playbooks &amp; Proposal Queue
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            One home for the 20-call session Budget Governor, Playbooks, and approval-gated proposals. Nothing installs automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('upgrades', { upgradeSubTab: 'nervous_system' })}
          className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5]"
        >
          Open Self-Improvement Home →
        </button>
      </section>

      {/* ADRE Status & Bilingual Glossary (moved from ADRE) */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Languages className="w-4 h-4 text-[#2962FF]" />
            ADRE Status &amp; Glossary
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Moved here so ADRE Studio &amp; PDFs and ADRE Forage &amp; Chat stay focused on study and discovery. Glossary notes stay saved offline on this device.
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-[#2A2E39]/70 text-xs">
          {ADRE_CAPABILITY_MATRIX.map(([cap, st]) => (
            <div key={cap} className="py-2">
              <div className="font-semibold text-slate-900 dark:text-white">{cap}</div>
              <div className="text-slate-600 dark:text-slate-300">{st}</div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-[#2A2E39] space-y-3 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white">
            Bilingual Glossary ({glossary.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <input
              value={glossTerm}
              onChange={(e) => setGlossTerm(e.target.value)}
              placeholder="Source term"
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131722]"
            />
            <input
              value={glossSourceLang}
              onChange={(e) => setGlossSourceLang(e.target.value)}
              placeholder="Source lang"
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131722]"
            />
            <input
              value={glossTargetLang}
              onChange={(e) => setGlossTargetLang(e.target.value)}
              placeholder="Target lang"
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131722]"
            />
            <input
              value={glossTranslation}
              onChange={(e) => setGlossTranslation(e.target.value)}
              placeholder="Translation"
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131722]"
            />
            <input
              value={glossNote}
              onChange={(e) => setGlossNote(e.target.value)}
              placeholder="Note (optional)"
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131722]"
            />
          </div>
          <button
            type="button"
            disabled={!glossTerm.trim() || !glossTranslation.trim()}
            onClick={() => {
              const entry: LocalGlossaryEntry = {
                id: `gl_${uid()}`,
                sourceTerm: glossTerm.trim(),
                sourceLang: glossSourceLang.trim() || 'not-checked',
                targetLang: glossTargetLang.trim() || 'not-checked',
                translation: glossTranslation.trim(),
                note: glossNote.trim(),
                verified: false,
              };
              saveGlossary([entry, ...glossary]);
              setGlossTerm('');
              setGlossTranslation('');
              setGlossNote('');
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#2962FF] text-white font-semibold hover:bg-[#1E53E5] disabled:opacity-50"
          >
            Add Glossary Entry
          </button>
          {glossary.length === 0 ? (
            <p className="text-slate-500 dark:text-slate-400">No glossary entries saved yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#2A2E39]/70">
              {glossary.map((g) => (
                <div key={g.id} className="py-2 flex items-start justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{g.sourceTerm}</span>{' '}
                    <span className="text-slate-500">({g.sourceLang} → {g.targetLang})</span> ={' '}
                    <span className="text-slate-800 dark:text-slate-200">{g.translation}</span>
                    {g.note && <div className="text-slate-500 italic">{g.note}</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        saveGlossary(
                          glossary.map((x) => (x.id === g.id ? { ...x, verified: !x.verified } : x))
                        )
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px]"
                    >
                      {g.verified ? 'Checked' : 'not-checked'}
                    </button>
                    <button
                      type="button"
                      aria-label="Delete glossary entry"
                      onClick={() => saveGlossary(glossary.filter((x) => x.id !== g.id))}
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Immutable Constitution */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Constitution (immutable — cannot be edited by self-improvement loop)
        </h2>
        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {CONSTITUTION_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>

      {/* One flat list of older rooms under Settings & More (no topic grouping) */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          More tools &amp; rooms (one flat list, nothing deleted)
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
          {(
            [
              ['Upgrade Centre', 'upgrades', { upgradeSubTab: 'packs' as UpgradeSubTabKey }],
              ['APK Builder', 'apk', undefined],
              ['Library & Files', 'library', undefined],
              ['AI Model Router', 'ai_engine', undefined],
              ['Photo Studio', 'photo_studio', undefined],
              ['Picture Finder', 'picture_finder', undefined],
              ['Business & Retail', 'business_retail', undefined],
              ['QR Share', 'qr_distribution', undefined],
              ['Local Mesh & P2P', 'mesh_portal', undefined],
            ] as const
          ).map(([label, target, opts]) => (
            <button
              key={label}
              type="button"
              onClick={() => onNavigate(target, opts)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A2E39] text-left font-medium text-slate-700 dark:text-slate-200 hover:border-[#2962FF]"
            >
              {label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
