import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Clipboard,
  Code2,
  Download,
  ExternalLink,
  FileJson,
  GraduationCap,
  Languages,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Stethoscope,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import type { InvestigationCase, SourceDoc, TabKey } from '../types/investigation.ts';
import {
  AI_BUILDER_URLS,
  buildAiBuilderHandoffMarkdown,
  CUSTOM_SPEC_STORAGE_KEY,
  executeSystemDiagnosis,
  PACK_STORAGE_KEY,
  parseAndValidatePacks,
  runDeclarativeConnector,
  STARTER_PACK_EXAMPLES,
  validateDeclarativePack,
  type AiBuilderTarget,
  type CustomImprovementSpec,
  type DeclarativePack,
  type NlpRulesetData,
} from '../lib/declarativePacks.ts';
import { saveDistributionConfig, type AcademicLevel, type SelfUpgradeLoopResponse, type ServerEvolutionState, type UniversityMaterial } from '../lib/api.ts';
import {
  loadLocalEvolutionState,
  runAutonomousEvolutionUnified,
  runClosedLoopSelfUpgradeUnified,
  saveLocalEvolutionState,
  seekUniversityMaterialsUnified,
  syncOrLoadEvolutionState,
  translateMaterialUnified,
  updateEvolutionConfigUnified,
} from '../lib/selfLearningEngine.ts';
import { computePubKey, uid } from '../lib/scav.ts';
import { BuuUpdaterPanel } from './BuuUpdaterPanel.tsx';
import { CognitiveArchPanel } from './CognitiveArchPanel.tsx';
import { SelfImprovementPanel } from './SelfImprovementPanel.tsx';
import { observeHostEvent } from '../lib/selfImprovementGraph.ts';
import {
  getInitialOrRepairedPacks,
  listPackSnapshots,
  rollbackPackToSnapshot,
  savePackSnapshot,
} from '../lib/declarativePacks.ts';
import { UniversityFacultiesDirectory } from './UniversityFacultiesDirectory.tsx';
import { SchoolCurriculumDirectory } from './SchoolCurriculumDirectory.tsx';
import { InvestigationAcademyDirectory } from './InvestigationAcademyDirectory.tsx';
import { ActiveCurriculumEngineBar } from './ActiveCurriculumEngineBar.tsx';
import { mapAcademicLevelToStudyLevel } from '../data/educationAcademy.ts';
import { runAutonomousCurriculumSync } from '../lib/autonomousCurriculumEngine.ts';
import {
  getAllDepartmentsList,
  getMergedGlobalFaculties,
  type DepartmentDiscipline,
} from '../data/universityFaculties.ts';
import {
  loadUpgradeProposals,
  logDecision,
  saveUpgradeProposals,
  type UpgradeProposalCard,
} from '../lib/spine.ts';
import { PlaybooksAndLoopPanel } from './PlaybooksAndLoopPanel.tsx';
import { MemoryAndApprovalPanel } from './MemoryAndApprovalPanel.tsx';

import type { UpgradeSubTabKey } from '../lib/navigation.ts';

interface UpgradeDiagnosticsTabProps {
  activeCase: InvestigationCase;
  initialSubTab?: UpgradeSubTabKey;
  onSubTabChange?: (subTab: UpgradeSubTabKey) => void;
  onIngestPackDocs: (docs: SourceDoc[], sourceName: string) => void;
  onApplyTemplatePrompt: (title: string, prompt: string) => void;
  onApplyUiCustomizer?: (custom: {
    appTitle?: string;
    subtitle?: string;
    coachTip?: string;
    crestBehavior?: 'static' | 'coalesce-disintegrate';
    interfaceCrests?: Record<string, { letter: string; motif: string; accent: string }>;
  }) => void;
  onRecordAuditNote: (note: string) => void;
  onNavigate: (tab: TabKey, opts?: any) => void;
  onOpenCreatorBriefing?: () => void;
}

function loadSaved<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const UpgradeDiagnosticsTab: React.FC<UpgradeDiagnosticsTabProps> = ({
  activeCase,
  initialSubTab,
  onSubTabChange,
  onIngestPackDocs,
  onApplyTemplatePrompt,
  onApplyUiCustomizer,
  onRecordAuditNote,
  onNavigate,
  onOpenCreatorBriefing,
}) => {
  const [packs, setPacks] = useState<DeclarativePack[]>(() =>
    loadSaved<DeclarativePack[]>(PACK_STORAGE_KEY, [])
  );
  const [customSpecs, setCustomSpecs] = useState<CustomImprovementSpec[]>(() =>
    loadSaved<CustomImprovementSpec[]>(CUSTOM_SPEC_STORAGE_KEY, [])
  );

  const [packMsg, setPackMsg] = useState<string | null>(null);
  const [packErr, setPackErr] = useState<string | null>(null);
  const [connectorQuery, setConnectorQuery] = useState<string>(
    activeCase.question || activeCase.title
  );
  const [runningPackId, setRunningPackId] = useState<string | null>(null);
  const [nlpScanOutput, setNlpScanOutput] = useState<{
    packName: string;
    faculty?: string;
    departments?: string[];
    matches: Array<{
      docTitle: string;
      loadedHits: string[];
      omissionHits: string[];
      faculty?: string;
      deptHits?: string[];
    }>;
  } | null>(null);
  const [scanHistory, setScanHistory] = useState<
    Record<
      string,
      {
        name: string;
        faculty: string | null;
        departments: string[];
        matches: Array<{
          docTitle: string;
          loadedHits: string[];
          omissionHits: string[];
          deptHits: string[];
        }>;
        at: number;
      }
    >
  >({});
  const [isScanningAll, setIsScanningAll] = useState(false);
  const [scanAllResultsOpen, setScanAllResultsOpen] = useState(false);
  const [activeChecklistId, setActiveChecklistId] = useState<string | null>(null);
  const [checkedStages, setCheckedStages] = useState<Record<string, boolean>>({});

  // Quick Pack Creator & Paste Importer state
  const [showCreator, setShowCreator] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedJson, setPastedJson] = useState('');
  const [creatorType, setCreatorType] = useState<'research-connector' | 'framework' | 'nlp-ruleset'>(
    'research-connector'
  );
  const [creatorName, setCreatorName] = useState('');
  const [connUrl, setConnUrl] = useState('https://api.openalex.org/works?search={query}&per-page=5');
  const [connItemsPath, setConnItemsPath] = useState('results');
  const [connTitleField, setConnTitleField] = useState('title');
  const [connUrlField, setConnUrlField] = useState('id');
  const [connTextField, setConnTextField] = useState('title');
  const [fwStagesText, setFwStagesText] = useState(
    'Confirm primary filing date\nVerify independent second source\nRecord opposing explanation'
  );
  const [nlpLoadedText, setNlpLoadedText] = useState('cover-up, rigged, silenced, blacklisted');
  const [nlpOmissionText, setNlpOmissionText] = useState('appeal, compliance, court, suspension');

  // Diagnosis & AI Builder Handoff state
  const [targetBuilder, setTargetBuilder] = useState<AiBuilderTarget>('Google AI Studio');
  const [specArea, setSpecArea] = useState('Sources & Ingestion');
  const [specType, setSpecType] = useState<CustomImprovementSpec['issueType']>('feature_request');
  const [specPriority, setSpecPriority] = useState<CustomImprovementSpec['priority']>('high');
  const [specObserved, setSpecObserved] = useState('');
  const [specExpected, setSpecExpected] = useState('');
  const [specCriteria, setSpecCriteria] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [diagRefreshedAt, setDiagRefreshedAt] = useState<string>(new Date().toISOString());
  const [subTab, setSubTab] = useState<UpgradeSubTabKey>(
    initialSubTab || 'university'
  );

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  const changeSubTab = (next: UpgradeSubTabKey) => {
    setSubTab(next);
    onSubTabChange?.(next);
  };

  // PR Self-Learning, University Seeker, Translator & User Adaptation state
  const [evoState, setEvoState] = useState<ServerEvolutionState>(() => loadLocalEvolutionState());
  const [uniQuery, setUniQuery] = useState<string>(activeCase.question || activeCase.title || '');
  const [uniLevel, setUniLevel] = useState<AcademicLevel>(() => loadLocalEvolutionState().userProfile.preferredAcademicLevel);
  const [uniLang, setUniLang] = useState<string>(() => loadLocalEvolutionState().userProfile.preferredLanguage || 'English');
  const [isSeekingUni, setIsSeekingUni] = useState(false);
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [isRunningCycle, setIsRunningCycle] = useState(false);
  const [isRunningSelfLoop, setIsRunningSelfLoop] = useState(false);
  const [selfLoopResult, setSelfLoopResult] = useState<SelfUpgradeLoopResponse | null>(null);
  const [evoMsg, setEvoMsg] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, { selected: string; correct: boolean }>>({});
  const [showFacultyDirectory, setShowFacultyDirectory] = useState(true);
  const [selectedFacultyDeptId, setSelectedFacultyDeptId] = useState<string>('dept_sport_business_management');

  useEffect(() => {
    let mounted = true;
    void syncOrLoadEvolutionState().then((s) => {
      if (mounted) {
        setEvoState(s);
        setUniLevel(s.userProfile.preferredAcademicLevel);
        setUniLang(s.userProfile.preferredLanguage || 'English');
      }
    });
    const onUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<ServerEvolutionState>).detail;
      if (detail) setEvoState(detail);
    };
    window.addEventListener('scav-evolution-updated', onUpdate);
    return () => {
      mounted = false;
      window.removeEventListener('scav-evolution-updated', onUpdate);
    };
  }, []);

  useEffect(() => {
    const syncPacks = () => setPacks(getInitialOrRepairedPacks());
    window.addEventListener('scavenger-packs-updated', syncPacks);
    return () => window.removeEventListener('scavenger-packs-updated', syncPacks);
  }, []);

  // Autonomously synthesize courses, tests & exams whenever papers or case docs grow
  useEffect(() => {
    runAutonomousCurriculumSync({
      papers: evoState.universityLibrary,
      caseDocs: activeCase.docs,
      includeSentFiles: true,
    });
  }, [evoState.universityLibrary.length, activeCase.docs.length]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const persistPacks = (next: DeclarativePack[]) => {
    setPacks(next);
    try {
      localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('scavenger-packs-updated'));
    } catch {}
  };

  const persistSpecs = (next: CustomImprovementSpec[]) => {
    setCustomSpecs(next);
    try {
      localStorage.setItem(CUSTOM_SPEC_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const diagnosis = useMemo(
    () => executeSystemDiagnosis(activeCase, packs, customSpecs),
    [activeCase, packs, customSpecs, diagRefreshedAt]
  );

  const handoffMarkdown = useMemo(
    () => buildAiBuilderHandoffMarkdown(targetBuilder, diagnosis, activeCase),
    [targetBuilder, diagnosis, activeCase]
  );

  const installFromText = (rawText: string) => {
    setPackMsg(null);
    setPackErr(null);
    try {
      const list = parseAndValidatePacks(rawText);
      const snapId = savePackSnapshot(
        packs,
        `Before installing ${list.length} pack(s): ${list.map((p) => p.id).slice(0, 3).join(', ')}`
      );
      let next = [...packs];
      for (const valid of list) {
        const installed: DeclarativePack = {
          ...valid,
          enabled: true,
          installedAt: new Date().toISOString(),
        };
        next = [installed, ...next.filter((p) => p.id !== installed.id)];
        onRecordAuditNote(`Installed JSON upgrade pack "${installed.name}" (${installed.type}) [snapshot: ${snapId}]`);
      }
      persistPacks(next);
      for (const valid of list) {
        if (valid.type === 'ui-customizer') {
          onApplyUiCustomizer?.({
            appTitle: valid.data?.appTitle,
            subtitle: valid.data?.subtitle,
            coachTip: valid.data?.coachTip,
            crestBehavior: valid.data?.crestBehavior,
            interfaceCrests: valid.data?.interfaceCrests,
          });
        } else if (valid.type === 'theme') {
          const root = document.documentElement;
          for (const [k, v] of Object.entries(valid.data || {})) {
            if (k.startsWith('--') && typeof v === 'string') {
              root.style.setProperty(k, v);
            }
          }
        }
      }
      setPackMsg(
        list.length === 1
          ? `Installed${
              list[0].type === 'ui-customizer' ||
              list[0].type === 'theme' ||
              list[0].type === 'teaching-module'
                ? ' & activated'
                : ''
            } "${list[0].name}" (${list[0].type}) without rebuilding the app.`
          : `Installed ${list.length} compatible JSON upgrade packs (deduplicated) without rebuilding.`
      );
      return true;
    } catch (err: any) {
      setPackErr(err?.message || 'Could not validate JSON upgrade input.');
      return false;
    }
  };

  const handleImportPackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    installFromText(text);
    e.target.value = '';
  };

  const handleImportPastedJson = () => {
    if (installFromText(pastedJson)) {
      setPastedJson('');
      setShowPasteBox(false);
    }
  };

  const handleCreatePackInline = () => {
    setPackMsg(null);
    setPackErr(null);
    try {
      const cleanName = creatorName.trim() || `Custom ${creatorType}`;
      const id =
        cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 48) || 'custom-pack-' + uid().slice(0, 6);

      const raw: any = {
        format: 'scavenger-pack',
        packageVersion: 1,
        id,
        name: cleanName,
        version: '1.0.0',
        type: creatorType,
        data: {},
      };

      if (creatorType === 'research-connector') {
        raw.data = {
          title: cleanName,
          endpointUrl: connUrl.trim(),
          itemsPath: connItemsPath.trim(),
          titleField: connTitleField.trim(),
          urlField: connUrlField.trim(),
          textField: connTextField.trim(),
          category: 'institutional',
        };
      } else if (creatorType === 'framework') {
        raw.data = {
          title: cleanName,
          stages: fwStagesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        };
      } else {
        raw.data = {
          title: cleanName,
          loadedTerms: nlpLoadedText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          omissionKeywords: nlpOmissionText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        };
      }

      const valid = validateDeclarativePack(raw);
      const installed: DeclarativePack = {
        ...valid,
        enabled: true,
        installedAt: new Date().toISOString(),
      };
      persistPacks([installed, ...packs.filter((p) => p.id !== installed.id)]);
      onRecordAuditNote(`Created declarative JSON pack "${installed.name}" (${installed.type})`);
      setPackMsg(`Created & activated "${installed.name}". You can also download it as .json.`);
      setShowCreator(false);
      setCreatorName('');
    } catch (err: any) {
      setPackErr(err?.message || 'Invalid pack settings.');
    }
  };

  const handleDownloadJson = (obj: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const handleDownloadMarkdown = (md: string, filename: string) => {
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const handleExecutePack = async (pack: DeclarativePack) => {
    setPackMsg(null);
    setPackErr(null);

    if (pack.type === 'theme') {
      const root = document.documentElement;
      for (const [k, v] of Object.entries(pack.data || {})) {
        if (k.startsWith('--') && typeof v === 'string') {
          root.style.setProperty(k, v);
        }
      }
      setPackMsg(`Applied theme variables from "${pack.name}".`);
      return;
    }

    if (pack.type === 'template') {
      onApplyTemplatePrompt(pack.data.title, pack.data.prompt);
      setPackMsg(`Applied investigation template "${pack.data.title}" to active dossier.`);
      return;
    }

    if (pack.type === 'ui-customizer') {
      onApplyUiCustomizer?.({
        appTitle: pack.data?.appTitle,
        subtitle: pack.data?.subtitle,
        coachTip: pack.data?.coachTip,
        crestBehavior: pack.data?.crestBehavior,
        interfaceCrests: pack.data?.interfaceCrests,
      });
      const crestCount = pack.data?.interfaceCrests
        ? Object.keys(pack.data.interfaceCrests).length
        : 0;
      const tip = pack.data?.coachTip ? ` · Guidance: ${pack.data.coachTip}` : '';
      onRecordAuditNote(`Applied UI customizer pack "${pack.name}"${tip}`);
      setPackMsg(
        `Applied "${pack.data?.appTitle || pack.name}"${
          crestCount ? ` (${crestCount} disintegrating interface crests active)` : ''
        }: ${pack.data?.subtitle || 'Active'}`
      );
      return;
    }

    if (pack.type === 'framework') {
      setActiveChecklistId(activeChecklistId === pack.id ? null : pack.id);
      return;
    }

    if (pack.type === 'teaching-module') {
      persistPacks(packs.map((p) => (p.id === pack.id ? { ...p, enabled: true } : p)));
      onRecordAuditNote(`Activated Teaching Curriculum pack "${pack.name}"`);
      setPackMsg(
        `Teaching upgrade "${pack.name}" is active inside the Interactive Investigation Coach above.`
      );
      return;
    }

    if (pack.type === 'qr-distribution') {
      try {
        await saveDistributionConfig({
          permanentBaseUrl: pack.data?.permanentUrl || '',
          redirectMode: pack.data?.redirectMode === 'custom-url' ? 'custom-url' : 'web-app',
          redirectTargetUrl: pack.data?.redirectTargetUrl || '',
          defaultSourceTag: pack.data?.defaultSourceTag || 'qr-main',
          releaseVersion: pack.data?.releaseVersion || '10.1.0-scavenger',
          trackingEnabled: Boolean(pack.data?.trackingEnabled ?? true),
        });
      } catch {
        // Offline / client-only fallback
      }
      onRecordAuditNote(`Activated Regenerative QR Distribution pack "${pack.name}"`);
      setPackMsg(`Activated Regenerative QR pack "${pack.name}". Opening Regenerative QR view...`);
      onNavigate('qr_distribution');
      return;
    }

    if (pack.type === 'apk-builder') {
      persistPacks(packs.map((p) => (p.id === pack.id ? { ...p, enabled: true } : p)));
      onRecordAuditNote(`Activated HTML to APK Builder pack "${pack.name}"`);
      setPackMsg(`Activated "${pack.name}". Opening HTML to APK Builder Studio...`);
      onNavigate('apk');
      return;
    }

    if (pack.type === 'nlp-ruleset') {
      const rules = pack.data as NlpRulesetData;
      const loaded = (rules.loadedTerms || []).map((t) => t.toLowerCase());
      const omissions = (rules.omissionKeywords || []).map((t) => t.toLowerCase());
      const depts = Array.isArray(rules.departments) ? rules.departments : [];
      const matches = activeCase.docs.map((doc) => {
        const lower = `${doc.title} ${doc.text}`.toLowerCase();
        return {
          docTitle: doc.title,
          loadedHits: loaded.filter((t) => t && lower.includes(t)),
          omissionHits: omissions.filter((t) => t && lower.includes(t)),
          faculty: rules.faculty,
          deptHits: depts.filter((d) => d && lower.includes(String(d).toLowerCase())),
        };
      });
      const entry = {
        name: pack.name,
        faculty: rules.faculty || null,
        departments: depts,
        matches,
        at: Date.now(),
      };
      setScanHistory((prev) => ({ ...prev, [pack.name]: entry }));
      try {
        const win = window as any;
        if (typeof win.__scavScan === 'function') {
          win.__scavScan(pack.name, rules.faculty, depts, matches);
        }
        window.dispatchEvent(new CustomEvent('scav-scan-completed', { detail: entry }));
      } catch {
        // ignore hook failures
      }
      setNlpScanOutput({
        packName: pack.name,
        faculty: rules.faculty,
        departments: depts,
        matches,
      });
      onRecordAuditNote(`Ran custom NLP ruleset "${pack.name}" across ${activeCase.docs.length} source(s)`);
      return;
    }

    if (pack.type === 'research-connector') {
      const q = connectorQuery.trim() || activeCase.question || activeCase.title;
      if (!q) {
        setPackErr('Enter a search query first to test this JSON connector.');
        return;
      }
      setRunningPackId(pack.id);
      try {
        const docs = await runDeclarativeConnector(pack, q);
        if (docs.length === 0) {
          setPackMsg(`Connector "${pack.name}" succeeded but matched 0 documents for "${q}".`);
        } else {
          onIngestPackDocs(docs, pack.name);
          setPackMsg(
            `Connector "${pack.name}" ingested ${docs.length} source(s) into "${activeCase.title}".`
          );
        }
      } catch (err: any) {
        const msg = err?.message || 'Request failed';
        setPackErr(`Connector "${pack.name}" error: ${msg}`);
        observeHostEvent({
          type: 'failure',
          source: `upgrade_centre:connector:${pack.id}`,
          summary: `Connector "${pack.name}" failed: ${msg}`,
          expected: 'Declarative HTTPS connector returns valid JSON items.',
          evidence_ref: `connector:${pack.id}:${Date.now()}`,
        });
      } finally {
        setRunningPackId(null);
      }
    }
  };

  const handleAddCustomSpec = () => {
    if (!specObserved.trim() || !specExpected.trim()) return;
    const item: CustomImprovementSpec = {
      id: 'spec_' + uid(),
      moduleArea: specArea.trim() || 'General Workspace',
      issueType: specType,
      priority: specPriority,
      observed: specObserved.trim(),
      expected: specExpected.trim(),
      acceptanceCriteria: specCriteria.trim(),
      createdAt: new Date().toISOString(),
    };
    persistSpecs([item, ...customSpecs]);
    setSpecObserved('');
    setSpecExpected('');
    setSpecCriteria('');
    onRecordAuditNote(`Logged improvement spec for ${item.moduleArea} (${item.priority})`);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(handoffMarkdown);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setPackErr('Clipboard blocked by browser; use Download .md Handoff instead.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `SCAVENGER Diagnostic & AI Builder Handoff (${targetBuilder})`,
          text: handoffMarkdown,
        });
      } catch {
        // User cancelled share sheet
      }
    }
  };

  const handleSeekUniversity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uniQuery.trim()) return;
    setIsSeekingUni(true);
    setEvoMsg(null);
    try {
      const res = await seekUniversityMaterialsUnified({
        query: uniQuery.trim(),
        level: uniLevel,
        targetLanguage: uniLang,
      });
      setEvoState(res.state);
      setEvoMsg(
        `Ingested ${res.ingested.length} university-level source(s) for "${uniQuery.trim()}"${
          res.errors.length ? ` (${res.errors.length} upstream notice(s))` : ''
        }.`
      );
      onRecordAuditNote(`[University Seeker] Ingested ${res.ingested.length} ${uniLevel} source(s) for "${uniQuery.trim()}"`);
    } catch (err: any) {
      setEvoMsg(err?.message || 'University search failed.');
    } finally {
      setIsSeekingUni(false);
    }
  };

  const handleSelectDiscipline = (dept: DepartmentDiscipline, autoSeek?: boolean) => {
    setUniQuery(dept.searchQuery || dept.name);
    setUniLevel(dept.recommendedLevel);
    setSelectedFacultyDeptId(dept.id);
    if (autoSeek) {
      setIsSeekingUni(true);
      setEvoMsg(null);
      void seekUniversityMaterialsUnified({
        query: dept.searchQuery || dept.name,
        level: dept.recommendedLevel,
        targetLanguage: uniLang,
      })
        .then((res) => {
          setEvoState(res.state);
          setEvoMsg(
            `Ingested ${res.ingested.length} university-level source(s) for "${dept.name}"${
              res.errors.length ? ` (${res.errors.length} upstream notice(s))` : ''
            }.`
          );
          onRecordAuditNote(`[University Seeker] Ingested ${res.ingested.length} ${dept.recommendedLevel} source(s) for "${dept.name}"`);
        })
        .catch((err: any) => {
          setEvoMsg(err?.message || `Academic search failed for ${dept.name}`);
        })
        .finally(() => {
          setIsSeekingUni(false);
        });
    }
  };

  const handleIngestDirectPapers = (papers: UniversityMaterial[], deptName: string) => {
    const existingHashes = new Set(evoState.universityLibrary.map((u) => u.sha256));
    const added = papers.filter((p) => !existingHashes.has(p.sha256));
    if (added.length === 0) {
      setEvoMsg(`All curated benchmark papers for "${deptName}" are already in your curriculum library.`);
      return;
    }
    const nextState: ServerEvolutionState = {
      ...evoState,
      universityLibrary: [...added, ...evoState.universityLibrary].slice(0, 120),
      cyclesCompleted: evoState.cyclesCompleted + 1,
      nervousBus: [
        {
          id: 'bus_' + uid(),
          at: new Date().toISOString(),
          fromModule: 'university_seeker',
          toModule: 'learning_and_coach',
          kind: 'university.ingested' as const,
          summary: `Curated literature pack added for "${deptName}" (${added.length} benchmark papers).`,
        },
        ...evoState.nervousBus,
      ].slice(0, 150),
    };
    saveLocalEvolutionState(nextState);
    const syncRes = runAutonomousCurriculumSync({
      papers: nextState.universityLibrary,
      caseDocs: activeCase.docs,
      includeSentFiles: true,
    });
    setEvoState(nextState);
    setEvoMsg(
      `Loaded ${added.length} paper(s) for "${deptName}" · Autonomously added ${syncRes.addedCount} new course/test/exam package(s)!`
    );
    onRecordAuditNote(
      `[University Seeker] Loaded ${added.length} curated paper(s) for ${deptName} (+${syncRes.addedCount} auto curriculum packages)`
    );
  };

  const handleTranslateMaterial = async (mat: UniversityMaterial) => {
    setTranslatingId(mat.id);
    setEvoMsg(null);
    try {
      const res = await translateMaterialUnified({
        text: mat.abstractText,
        targetLanguage: uniLang,
        title: mat.title,
        materialId: mat.id,
      });
      setEvoState(res.state);
      setEvoMsg(`Translated "${mat.title.slice(0, 50)}" to ${uniLang} via ${res.method}.`);
    } catch (err: any) {
      setEvoMsg(err?.message || 'Translation failed.');
    } finally {
      setTranslatingId(null);
    }
  };

  const handleAttachUniToCase = (mat: UniversityMaterial) => {
    const doc: SourceDoc = {
      id: mat.id,
      title: `${mat.title} (${mat.year})`,
      url: mat.url || `https://scholar.archive.org/search?q=${encodeURIComponent(mat.title)}`,
      date: mat.year,
      text: `${mat.title}. Authors: ${mat.authors.join(', ')}. Venue: ${mat.venue}.\n\n${mat.abstractText}`,
      ret: 'abstract',
      root: mat.venue,
      provider: `University ${mat.provider}`,
      category: 'academic',
      pubKey: computePubKey({ url: mat.url, title: mat.title, doi: mat.doi }),
      sha256: mat.sha256,
      ingestedAt: mat.ingestedAt,
      extracted: false,
    };
    onIngestPackDocs([doc], `University ${mat.provider}`);
    setEvoMsg(`Attached "${mat.title.slice(0, 50)}" into "${activeCase.title}" Sources Ledger.`);
  };

  const handleRunEvolutionNow = async () => {
    setIsRunningCycle(true);
    setEvoMsg(null);
    try {
      const res = await runAutonomousEvolutionUnified('manual');
      setEvoState(res.state);
      setEvoMsg(`Evolution Cycle #${res.state.cyclesCompleted}: ${res.cycle.summary}`);
      onRecordAuditNote(`[Self-Evolution] ${res.cycle.summary}`);
    } catch (err: any) {
      setEvoMsg(err?.message || 'Self-evolution cycle failed.');
    } finally {
      setIsRunningCycle(false);
    }
  };

  const handleInstallSynthesizedPack = (pack: DeclarativePack) => {
    try {
      const validated = validateDeclarativePack(pack);
      const valid: DeclarativePack = {
        ...validated,
        enabled: true,
        installedAt: new Date().toISOString(),
      };
      const next = [valid, ...packs.filter((p) => p.id !== valid.id)];
      persistPacks(next);
      onRecordAuditNote(`Installed autonomous synthesized pack "${valid.name}"`);
      setEvoMsg(`Installed "${valid.name}" into JSON Upgrade Studio & Coach.`);
    } catch (err: any) {
      setEvoMsg(err?.message || 'Could not validate synthesized pack.');
    }
  };

  const handleRunFullSelfUpgradeLoop = async () => {
    setIsRunningSelfLoop(true);
    setEvoMsg(null);
    try {
      const freshDiag = executeSystemDiagnosis(activeCase, packs, customSpecs);
      const freshMd = buildAiBuilderHandoffMarkdown(targetBuilder, freshDiag, activeCase);
      const loopRes = await runClosedLoopSelfUpgradeUnified({
        diagnosisMarkdown: freshMd,
        checks: freshDiag.checks,
        customSpecs,
        installedPackIds: packs.map((p) => p.id),
        activeCaseTitle: activeCase.title,
        activeCaseQuestion: activeCase.question,
      });

      const existingProposals = loadUpgradeProposals();
      const drafted: UpgradeProposalCard[] = [];
      for (const rawPack of loopRes.synthesizedPacks || []) {
        try {
          const valid = validateDeclarativePack(rawPack);
          drafted.push({
            id: `prop_diag_${valid.id}_${Date.now().toString(36)}`,
            createdAt: new Date().toISOString(),
            playbookId: 'system-diagnosis-proposal',
            title: valid.name,
            diff: `Draft ${valid.type} pack "${valid.name}" (id: ${valid.id}) — not installed yet.`,
            citations: [],
            replaySummary: 'not-checked (awaiting owner review before install)',
            whatImproved: `Candidate ${valid.type} improvement "${valid.name}" drafted from system diagnosis.`,
            whatMightBreak: 'May alter pack rules or display settings; review before approving.',
            couldNotTest: 'Phone/APK runtime behavior not tested.',
            budgetCost: '0 tokens (proposal saved locally)',
            status: 'pending_approval',
            packPayload: [valid as unknown as Record<string, unknown>],
          });
        } catch {
          // Skip invalid candidate safely
        }
      }

      if (drafted.length > 0) {
        saveUpgradeProposals([...drafted, ...existingProposals]);
        logDecision(
          'user',
          'settings_more',
          `Drafted ${drafted.length} diagnosis proposal(s) awaiting owner approval. Nothing installed.`
        );
        onRecordAuditNote(
          `[Diagnosis Proposal] Saved ${drafted.length} candidate proposal(s) for owner approval (nothing installed).`
        );
      }

      setEvoState(loopRes.state);
      setSelfLoopResult(loopRes);
      setDiagRefreshedAt(new Date().toISOString());
      setEvoMsg(
        `Diagnosis complete (nothing installed automatically): ${drafted.length} proposal(s) queued for owner approval in Self-Improvement & Playbooks, ${loopRes.academicMaterialsAdded} reference item(s) noted, ${loopRes.codeRebuildItems.length} item(s) need a code rebuild.`
      );
    } catch (err: any) {
      setEvoMsg(err?.message || 'Diagnosis proposal run failed.');
    } finally {
      setIsRunningSelfLoop(false);
    }
  };

  const builderUrl = AI_BUILDER_URLS[targetBuilder];

  return (
    <div className="space-y-6">
      {/* Contextual view header (tabs now live cleanly in the left navigation ecosystems) */}
      <div className="px-4 py-2.5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-stone-900 dark:text-zinc-100">
          {subTab === 'university' && (
            <>
              <GraduationCap className="w-4 h-4 text-blue-600" />
              <span>Learn · University &amp; College ({evoState.universityLibrary.length} saved papers)</span>
            </>
          )}
          {subTab === 'school' && (
            <>
              <BookOpen className="w-4 h-4 text-emerald-600" />
              <span>Learn · School (Grades 1–12)</span>
            </>
          )}
          {subTab === 'academy' && (
            <>
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Learn · Investigation Academy</span>
            </>
          )}
          {subTab === 'evolution' && (
            <>
              <Activity className="w-4 h-4 text-blue-600" />
              <span>Settings &amp; Tools · PR Systems &amp; Self-Build ({evoState.cyclesCompleted})</span>
            </>
          )}
          {subTab === 'packs' && (
            <>
              <FileJson className="w-4 h-4 text-blue-600" />
              <span>Settings &amp; Tools · JSON Upgrade Studio ({packs.length})</span>
            </>
          )}
          {subTab === 'nervous_system' && (
            <>
              <Activity className="w-4 h-4 text-blue-600" />
              <span>Upgrade Centre · Self-Improvement Nervous System &amp; Experience Graph</span>
            </>
          )}
          {subTab === 'buu_updater' && (
            <>
              <Sparkles className="w-4 h-4 text-blue-600" />
              <span>Settings &amp; Tools · Buu Updater</span>
            </>
          )}
          {subTab === 'diagnosis' && (
            <>
              <Stethoscope className="w-4 h-4 text-blue-600" />
              <span>Settings &amp; Tools · System Diagnosis</span>
            </>
          )}
          {subTab === 'memory_loop' && (
            <>
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>Settings &amp; Tools · Memory Vault &amp; 7-Test Loop</span>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['packs', 'nervous_system', 'memory_loop', 'evolution', 'diagnosis', 'buu_updater'] as const).includes(subTab as any) && (
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              {(
                [
                  { id: 'packs', label: 'Packs Studio' },
                  { id: 'nervous_system', label: 'Experience Graph & Loop' },
                  { id: 'memory_loop', label: 'Memory & 7-Test Loop' },
                  { id: 'evolution', label: 'Self-Build' },
                  { id: 'diagnosis', label: 'Diagnosis' },
                  { id: 'buu_updater', label: 'Buu Updater' },
                ] as const
              ).map((tabItem) => (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => changeSubTab(tabItem.id)}
                  className={`px-2 py-1 rounded border font-medium transition-colors whitespace-nowrap shrink-0 ${
                    subTab === tabItem.id
                      ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-stone-900 dark:border-zinc-100'
                      : 'border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {tabItem.label}
                </button>
              ))}
            </div>
          )}
          <span className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-zinc-400">
            Snapshots: {listPackSnapshots().length} · OS: {evoState.userProfile.preferredOS}
          </span>
        </div>
      </div>

      {evoMsg && (
        <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-md text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
          <span>{evoMsg}</span>
          <button type="button" onClick={() => setEvoMsg(null)} className="text-[11px] underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {subTab === 'memory_loop' && (
        <MemoryAndApprovalPanel
          auditEntries={activeCase.audit}
          onRecordAuditNote={onRecordAuditNote}
        />
      )}

      {/* SUB-TAB: UNIVERSITY SELF-LEARNING, INGESTION & TRANSLATOR */}
      {subTab === 'university' && (
        <section className="space-y-5">
          <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-blue-600" />
                  University &amp; College Global Faculties, Material Seeker &amp; Multi-Language Translator
                </h2>
                <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                  Browse and search all world faculties &amp; collegiate departments (including Sport Business Management), actively retrieve peer-reviewed papers (OpenAlex, Crossref, arXiv, Wikipedia), create custom faculties, translate safely, and compile study concepts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowFacultyDirectory((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500/10 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-400/40 rounded-md hover:bg-amber-500/20 transition-colors whitespace-nowrap"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  {showFacultyDirectory ? 'Hide Faculty Directory' : 'Explore All 12 World Faculties & 80+ Depts'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunEvolutionNow()}
                  disabled={isRunningCycle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningCycle ? 'animate-spin' : ''}`} />
                  Auto-Seek &amp; Evolve Now
                </button>
              </div>
            </div>

            {/* Quick-Access Discipline Chips */}
            <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  World Faculties &amp; Discipline Quick-Picker:
                </span>
                <span className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                  12 Global Faculties · 80+ Departments
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const depts = getAllDepartmentsList();
                    const sm = depts.find((d) => d.id === 'dept_sports_marketing_sponsorship');
                    if (sm) handleSelectDiscipline(sm, false);
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded-md bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-300 transition-colors"
                >
                  ⚽ Sports Marketing &amp; Sponsorship
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const depts = getAllDepartmentsList();
                    const sl = depts.find((d) => d.id === 'dept_sports_law_arbitration');
                    if (sl) handleSelectDiscipline(sl, false);
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded-md bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-300 transition-colors"
                >
                  ⚖️ Sports Law &amp; CAS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const depts = getAllDepartmentsList();
                    const med = depts.find((d) => d.id === 'dept_sports_medicine_orthopedics');
                    if (med) handleSelectDiscipline(med, false);
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded-md bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-300 transition-colors"
                >
                  🏥 Sports Medicine &amp; Orthopedics
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const depts = getAllDepartmentsList();
                    const fin = depts.find((d) => d.id === 'dept_finance_banking');
                    if (fin) handleSelectDiscipline(fin, false);
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded-md bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-300 transition-colors"
                >
                  💼 Corporate Finance
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const depts = getAllDepartmentsList();
                    const ai = depts.find((d) => d.id === 'dept_computer_science_ai');
                    if (ai) handleSelectDiscipline(ai, false);
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded-md bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-300 transition-colors"
                >
                  🤖 Computer Science &amp; AI
                </button>
              </div>
            </div>

            {/* Direct Faculty / Department Dropdown Selector */}
            <div className="pt-2 border-t border-stone-200 dark:border-zinc-800">
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                Select Discipline From Global Collegiate Catalog:
              </label>
              <select
                value={selectedFacultyDeptId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedFacultyDeptId(val);
                  if (!val) return;
                  const depts = getAllDepartmentsList();
                  const found = depts.find((d) => d.id === val);
                  if (found) handleSelectDiscipline(found, false);
                }}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-800 dark:text-zinc-200 font-medium"
              >
                <option value="">-- Choose From 12 World Faculties &amp; 80+ Departments --</option>
                {getMergedGlobalFaculties().map((fac) => (
                  <optgroup key={fac.id} label={fac.name}>
                    {fac.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} {d.isCustom ? '(Custom Registered)' : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <form onSubmit={handleSeekUniversity} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-stone-200 dark:border-zinc-800">
              <div className="md:col-span-6 space-y-1">
                <input
                  value={uniQuery}
                  onChange={(e) => setUniQuery(e.target.value)}
                  placeholder="Topic, methodology, treaty, or discipline (e.g. macroeconomics, constitutional law, public health, machine learning)..."
                  className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
              </div>
              <select
                value={uniLevel}
                onChange={(e) => {
                  const lvl = e.target.value as AcademicLevel;
                  setUniLevel(lvl);
                  void updateEvolutionConfigUnified({ preferredAcademicLevel: lvl }).then(setEvoState);
                }}
                className="md:col-span-2 px-2.5 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                <option value="undergraduate">Undergraduate</option>
                <option value="honours">Honours</option>
                <option value="masters">Master's</option>
                <option value="doctoral">Doctoral / PhD</option>
              </select>
              <select
                value={uniLang}
                onChange={(e) => {
                  const lang = e.target.value;
                  setUniLang(lang);
                  void updateEvolutionConfigUnified({ preferredLanguage: lang }).then(setEvoState);
                }}
                className="md:col-span-2 px-2.5 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {['English', 'isiXhosa', 'isiZulu', 'Afrikaans', 'French', 'Spanish', 'German', 'Portuguese', 'Arabic', 'Chinese'].map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={isSeekingUni || !uniQuery.trim()}
                className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                {isSeekingUni ? 'Seeking...' : 'Seek Papers'}
              </button>
            </form>
          </div>

          {/* GLOBAL FACULTY DIRECTORY & CREATOR (courses, tests, exams & progression requirements live inline inside each department) */}
          <ActiveCurriculumEngineBar
            preferredScope="faculty"
            onRecordAuditNote={onRecordAuditNote}
          />
          {showFacultyDirectory && (
            <UniversityFacultiesDirectory
              onSelectDiscipline={handleSelectDiscipline}
              onIngestDirectPapers={handleIngestDirectPapers}
              defaultLevel={mapAcademicLevelToStudyLevel(uniLevel)}
              onRecordAuditNote={onRecordAuditNote}
              currentQuery={uniQuery}
            />
          )}

          {evoState.universityLibrary.length === 0 ? (
            <div className="p-8 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg text-center space-y-2 text-xs text-stone-500">
              <GraduationCap className="w-7 h-7 mx-auto text-stone-400" />
              <div className="font-semibold text-stone-800 dark:text-zinc-200">
                University Curriculum Library Initializing
              </div>
              <p>Enter any academic subject above and click Seek Papers, or click Auto-Seek &amp; Evolve Now.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {evoState.universityLibrary.map((mat) => (
                <div
                  key={mat.id}
                  className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                        <span className="font-semibold text-blue-700 dark:text-blue-400 uppercase">{mat.level}</span>
                        <span aria-hidden="true">·</span>
                        <span>{mat.provider}</span>
                        <span aria-hidden="true">·</span>
                        <span>{mat.year}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-xs">{mat.venue}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">{mat.title}</h3>
                      <div className="text-xs text-stone-500 dark:text-zinc-400">
                        {mat.authors.join(', ')}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleTranslateMaterial(mat)}
                        disabled={translatingId === mat.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                      >
                        <Languages className="w-3.5 h-3.5 text-indigo-600" />
                        {translatingId === mat.id ? 'Translating...' : `Translate -> ${uniLang}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAttachUniToCase(mat)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded hover:bg-emerald-800 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Attach to Case
                      </button>
                    </div>
                  </div>

                  <div className={`grid grid-cols-1 ${mat.translatedText ? 'md:grid-cols-2' : ''} gap-3 text-xs`}>
                    <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1">
                      <div className="font-semibold text-stone-700 dark:text-zinc-300">
                        Preserved Original ({mat.originalLanguage})
                      </div>
                      <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">{mat.abstractText}</p>
                    </div>
                    {mat.translatedText && (
                      <div className="p-3 bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900 rounded-md space-y-1">
                        <div className="font-semibold text-indigo-800 dark:text-indigo-300">
                          Translation ({mat.translatedLanguage || uniLang})
                        </div>
                        <p className="text-stone-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">{mat.translatedText}</p>
                        {mat.translationNote && (
                          <div className="text-[11px] text-indigo-700 dark:text-indigo-400 pt-1">{mat.translationNote}</div>
                        )}
                      </div>
                    )}
                  </div>

                  {mat.extractedConcepts.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                      {mat.extractedConcepts.map((c, idx) => (
                        <div key={idx} className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                          <span className="font-semibold text-stone-900 dark:text-zinc-100">{c.term}: </span>
                          <span className="text-stone-600 dark:text-zinc-400">{c.definition}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {mat.practiceQuestions.length > 0 && (
                    <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded space-y-2 text-xs">
                      <div className="font-semibold text-stone-800 dark:text-zinc-200">
                        University Concept Check ({mat.level})
                      </div>
                      {mat.practiceQuestions.slice(0, 1).map((pq) => {
                        const ans = quizAnswers[pq.id];
                        const options = [pq.correct, ...pq.distractors].sort((a, b) => a.localeCompare(b));
                        return (
                          <div key={pq.id} className="space-y-1.5">
                            <div className="text-stone-800 dark:text-zinc-200 font-medium">{pq.question}</div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                              {options.map((opt, idx) => {
                                const picked = ans?.selected === opt;
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() =>
                                      setQuizAnswers((prev) => ({
                                        ...prev,
                                        [pq.id]: { selected: opt, correct: opt === pq.correct },
                                      }))
                                    }
                                    className={`text-left px-2.5 py-1.5 rounded border transition-colors ${
                                      picked
                                        ? opt === pq.correct
                                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                                          : 'border-red-400 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
                                        : 'border-stone-200 dark:border-zinc-700 hover:bg-white dark:hover:bg-zinc-900'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {ans && (
                              <div className="text-[11px] text-stone-600 dark:text-zinc-400">
                                {ans.correct ? 'Correct — ' : 'Review original — '}
                                {pq.explanation}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB: PR CLOSED & OPEN SYSTEMS, CONTINUOUS SELF-BUILD & USER ADAPTATION */}
      {subTab === 'school' && (
        <section className="space-y-4">
          <ActiveCurriculumEngineBar
            preferredScope="school"
            onRecordAuditNote={onRecordAuditNote}
          />
          <SchoolCurriculumDirectory onRecordAuditNote={onRecordAuditNote} />
        </section>
      )}

      {subTab === 'academy' && (
        <section className="space-y-4">
          <div className="p-4 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-stone-700 dark:text-zinc-300">
              Investigation Academy now lives under <strong>Education → Lifelong Learning</strong>.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('education')}
              className="px-3 py-1.5 rounded-md bg-blue-700 text-white font-semibold hover:bg-blue-800"
            >
              Open Education Hub
            </button>
          </div>
        </section>
      )}

      {subTab === 'evolution' && (
        <section className="space-y-6">
          {/* Closed vs Open PR Systems */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Closed Epistemic Core (Homeostasis)
                </h3>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 uppercase">
                  Locked · Immutable
                </span>
              </div>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                PR Closed-System Boundary: Protects documentary provenance, grades, and raw sources from hallucination or external distortion.
              </p>
              <ul className="space-y-1.5 text-xs text-stone-700 dark:text-zinc-300 list-disc pl-4">
                {evoState.prSystem.closedEpistemicCore.invariants.map((inv, idx) => (
                  <li key={idx}>{inv}</li>
                ))}
              </ul>
            </div>

            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-600" />
                  Open Adaptive Boundary (Equilibrium)
                </h3>
                <span className="text-[11px] font-mono text-blue-700 dark:text-blue-400 uppercase">
                  Active · Symmetrical
                </span>
              </div>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                PR Open-System Boundary: Continuously spans external scholarship, routes cross-module checks, and adapts sympathetically to your workflow.
              </p>
              <ul className="space-y-1.5 text-xs text-stone-700 dark:text-zinc-300 list-disc pl-4">
                {evoState.prSystem.openAdaptiveBoundary.symmetricalFeedbackLoops.map((loop, idx) => (
                  <li key={idx}>{loop}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Continuous Autonomous Self-Build Controls & User Adaptation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-blue-600" />
                  Continuous Self-Learning &amp; Self-Building
                </h3>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evoState.autoEvolutionEnabled}
                    onChange={(e) =>
                      void updateEvolutionConfigUnified({ autoEvolutionEnabled: e.target.checked }).then(setEvoState)
                    }
                  />
                  Run Idle &amp; Catch-Up
                </label>
              </div>
              <div className="text-xs text-stone-600 dark:text-zinc-400 space-y-1">
                <div>
                  Cycles completed: <strong className="font-mono-tabular text-stone-900 dark:text-zinc-100">{evoState.cyclesCompleted}</strong> · Last run:{' '}
                  <strong className="font-mono-tabular">
                    {evoState.lastEvolutionAt ? new Date(evoState.lastEvolutionAt).toLocaleString() : 'Pending catch-up'}
                  </strong>
                </div>
                <div>
                  Web backend runs a background scheduler even while tabs are closed; client/APK runs idle ticks and automatic elapsed-gap catch-up upon reopen.
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => void handleRunEvolutionNow()}
                  disabled={isRunningCycle || isRunningSelfLoop}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isRunningCycle ? 'Running Self-Evolution...' : 'Run Self-Evolution & Gap-Repair'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunFullSelfUpgradeLoop()}
                  disabled={isRunningSelfLoop || isRunningCycle}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isRunningSelfLoop ? 'Drafting Proposals...' : 'Draft Proposals (Owner Approval Required)'}
                </button>
              </div>

              {selfLoopResult && (
                <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md space-y-2 text-xs bg-stone-50/70 dark:bg-zinc-950/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900 dark:text-zinc-100">
                      Latest Self-Upgrade Loop Execution
                    </span>
                    <span className="text-stone-500 dark:text-zinc-400 font-mono-tabular">
                      {selfLoopResult.academicMaterialsAdded} papers · {selfLoopResult.autoUpgradedItems.length} upgrades ingested · {selfLoopResult.codeRebuildItems.length} code-only
                    </span>
                  </div>
                  {selfLoopResult.autoUpgradedItems.length > 0 && (
                    <ul className="space-y-1 text-stone-700 dark:text-zinc-300">
                      {selfLoopResult.autoUpgradedItems.map((it) => (
                        <li key={it.packId}>
                          <strong>{it.packName}</strong> ({it.type}) — {it.detail}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadMarkdown(
                          selfLoopResult.reportMarkdown,
                          `SCAVENGER_Self_Upgrade_Report_${new Date().toISOString().slice(0, 10)}.md`
                        )
                      }
                      className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-white dark:hover:bg-zinc-900 font-medium"
                    >
                      Download Loop Report (.md)
                    </button>
                    {evoState.universityLibrary.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleAttachUniToCase(evoState.universityLibrary[0])}
                        className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-white dark:hover:bg-zinc-900 font-medium"
                      >
                        Attach Top Ingested Paper to Active Case
                      </button>
                    )}
                  </div>
                </div>
              )}

              {evoState.synthesizedPacks.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-zinc-800">
                  <div className="text-xs font-semibold text-stone-800 dark:text-zinc-200">
                    Self-Built Declarative Packs ({evoState.synthesizedPacks.length})
                  </div>
                  {evoState.synthesizedPacks.slice(0, 4).map((sp: DeclarativePack) => (
                    <div key={sp.id} className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold truncate text-stone-900 dark:text-zinc-100">{sp.name}</div>
                        <div className="text-[11px] text-stone-500">{sp.type} · v{sp.version}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInstallSynthesizedPack(sp)}
                        className="px-2.5 py-1 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded font-semibold whitespace-nowrap"
                      >
                        Install Pack
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-amber-600" />
                  Adaptive User Configuration (Transparent)
                </h3>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evoState.userProfile.autoConfigureEnabled}
                    onChange={(e) =>
                      void updateEvolutionConfigUnified({ autoConfigureEnabled: e.target.checked }).then(setEvoState)
                    }
                  />
                  Auto-Learn Workflow
                </label>
              </div>
              <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                {evoState.userProfile.transparencyNote}
              </p>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-stone-500 mb-1">Learned Preferred OS</label>
                  <select
                    value={evoState.userProfile.preferredOS}
                    onChange={(e) =>
                      void updateEvolutionConfigUnified({ preferredOS: e.target.value as any }).then(setEvoState)
                    }
                    className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded"
                  >
                    <option value="unified">Unified Workspace</option>
                    <option value="scav">SCAV 10</option>
                    <option value="ascent">ASCENT</option>
                    <option value="panoptic">PANOPTIC</option>
                    <option value="forager">FORAGER</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">Reading Register</label>
                  <select
                    value={evoState.userProfile.readingRegister}
                    onChange={(e) =>
                      void updateEvolutionConfigUnified({ readingRegister: e.target.value as any }).then(setEvoState)
                    }
                    className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded"
                  >
                    <option value="simple">Simple / Direct</option>
                    <option value="standard">Standard</option>
                    <option value="professional">Professional Brief</option>
                    <option value="academic">Academic Rigour</option>
                  </select>
                </div>
              </div>

              <div className="text-xs space-y-1">
                <div className="font-semibold text-stone-700 dark:text-zinc-300">Observed Research Domains</div>
                <div className="flex flex-wrap gap-1.5">
                  {evoState.userProfile.topTopics.length === 0 ? (
                    <span className="text-stone-400">Run queries or open cases to learn active subjects.</span>
                  ) : (
                    evoState.userProfile.topTopics.slice(0, 6).map((t) => (
                      <span key={t.topic} className="px-2 py-0.5 border border-stone-200 dark:border-zinc-700 rounded text-[11px]">
                        {t.topic} ({t.count})
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => void updateEvolutionConfigUnified({ resetLearnedProfile: true }).then(setEvoState)}
                  className="text-xs text-red-600 dark:text-red-400 hover:underline font-medium"
                >
                  Reset Learned Preferences
                </button>
              </div>
            </div>
          </div>

          {/* Nervous System Bus */}
          <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Inter-Module Nervous System Bus ({evoState.nervousBus.length} events)
            </h3>
            {evoState.nervousBus.length === 0 ? (
              <p className="text-xs text-stone-500">No cross-module signals logged yet. Run Audio, WIT, Picture Finder, or University Seeker.</p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
                {evoState.nervousBus.slice(0, 25).map((ev) => (
                  <div key={ev.id} className="p-2 border border-stone-200 dark:border-zinc-800 rounded flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400">
                        {ev.fromModule} -&gt; {ev.toModule}
                      </span>{' '}
                      <span className="text-stone-700 dark:text-zinc-300">{ev.summary}</span>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-stone-400">
                      {new Date(ev.at).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 1: DECLARATIVE JSON UPGRADE STUDIO */}
      {subTab === 'packs' && (
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-xl font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <FileJson className="w-5 h-5 text-blue-600" />
              Declarative JSON Upgrade Studio
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Upgrade connectors, checklists, NLP wordlists, prompt templates, and themes with safe, data-only JSON packs—without rebuilding the app or APK.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON Pack / Bundle
            </button>
            {packs.length > 0 && (
              <button
                onClick={() =>
                  handleDownloadJson(
                    {
                      format: 'scavenger-pack-bundle',
                      packageVersion: 1,
                      exportedAt: new Date().toISOString(),
                      packages: packs,
                    },
                    'scavenger-upgrade-bundle.json'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export All Packs
              </button>
            )}
            <button
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <Clipboard className="w-3.5 h-3.5" />
              {showPasteBox ? 'Close Paste' : 'Paste JSON / Stream'}
            </button>
            <button
              onClick={() => setShowCreator((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:opacity-90 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {showCreator ? 'Close Builder' : 'Build Pack in UI'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportPackFile}
              className="hidden"
            />
          </div>
        </div>

        {showPasteBox && (
          <div className="p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-800 dark:text-zinc-200">
                Paste Single JSON Pack, Nested Bundle, or Concatenated Multi-JSON Stream ({'}{'})
              </span>
              <span className="text-[11px] text-stone-500 dark:text-zinc-400">
                Supports `scavenger-pack`, `scavenger-pack-bundle`, `data.packages`, and `scavenger-core-repair` logs
              </span>
            </div>
            <textarea
              value={pastedJson}
              onChange={(e) => setPastedJson(e.target.value)}
              rows={5}
              placeholder='Paste JSON here (including multiple back-to-back objects {...}{...})...'
              className="w-full p-2.5 text-xs font-mono bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setPastedJson('')}
                className="px-3 py-1.5 text-xs border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                Clear
              </button>
              <button
                onClick={handleImportPastedJson}
                disabled={!pastedJson.trim()}
                className="px-4 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
              >
                Validate & Install Pasted JSON
              </button>
            </div>
          </div>
        )}

        {/* Starter Pack Downloads */}
        <div className="p-3.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-stone-600 dark:text-zinc-300 font-medium">
            Download starter JSON examples or apply official ecosystem bundles:
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await fetch('/ascent-ecosystem-upgrade-pack.json');
                  if (!res.ok) throw new Error('Could not load /ascent-ecosystem-upgrade-pack.json');
                  const txt = await res.text();
                  installFromText(txt);
                } catch (e: any) {
                  setPackErr(e?.message || 'Failed to install ASCENT upgrade bundle.');
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-emerald-600 bg-emerald-700 text-white rounded hover:bg-emerald-800 font-semibold whitespace-nowrap"
            >
              <CheckCircle2 className="w-3 h-3" />
              Install ASCENT Ecosystem Pack
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await fetch('/packs/scav-designation-scanners-bundle.json');
                  if (!res.ok) throw new Error('Could not load scanners bundle');
                  installFromText(await res.text());
                } catch (e: any) {
                  setPackErr(e?.message || 'Failed to install designation scanners bundle.');
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-teal-600 bg-teal-700 text-white rounded hover:bg-teal-800 font-semibold whitespace-nowrap"
            >
              <CheckCircle2 className="w-3 h-3" />
              Install Scanners Bundle (11)
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await fetch('/packs/scav-content-sources-bundle.json');
                  if (!res.ok) throw new Error('Could not load content sources bundle');
                  installFromText(await res.text());
                } catch (e: any) {
                  setPackErr(e?.message || 'Failed to install content sources bundle.');
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-indigo-600 bg-indigo-700 text-white rounded hover:bg-indigo-800 font-semibold whitespace-nowrap"
            >
              <CheckCircle2 className="w-3 h-3" />
              Install Content Sources (16)
            </button>
            <a
              href="/ascent-ecosystem-upgrade-pack.json"
              download="ascent-ecosystem-upgrade-pack.json"
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-zinc-900 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-semibold whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              ASCENT Bundle (.json)
            </a>
            <button
              onClick={() =>
                handleDownloadJson(
                  {
                    format: 'scavenger-pack-bundle',
                    packageVersion: 1,
                    bundleName: 'SCAVENGER Complete Platform Upgrade Package (Unified TradingView Workspace + Regenerative QR)',
                    exportedAt: new Date().toISOString(),
                    packages: Object.values(STARTER_PACK_EXAMPLES),
                  },
                  'scavenger-complete-upgrade-bundle.json'
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-zinc-900 rounded hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              Complete Upgrade Bundle (.json)
            </button>
            {Object.entries(STARTER_PACK_EXAMPLES).map(([key, tpl]) => (
              <button
                key={key}
                onClick={() => handleDownloadJson(tpl, `scavenger-${key}.json`)}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded hover:bg-stone-100 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                {key}.json
              </button>
            ))}
          </div>
        </div>

        {packMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-md text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{packMsg}</span>
          </div>
        )}
        {packErr && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-md text-xs text-red-800 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{packErr}</span>
          </div>
        )}

        {/* Inline JSON Pack Builder */}
        {showCreator && (
          <div className="p-4 border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 rounded-lg space-y-3 text-xs">
            <div className="font-semibold text-stone-900 dark:text-zinc-100">
              Create Safe Data-Only Upgrade Pack
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Pack Type</label>
                <select
                  value={creatorType}
                  onChange={(e) => setCreatorType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="research-connector">Custom HTTPS Research Connector</option>
                  <option value="framework">Custom Investigation Checklist</option>
                  <option value="nlp-ruleset">Custom NLP Framing & Omission Wordlist</option>
                </select>
              </div>
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Pack Name</label>
                <input
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="e.g., EU Procurement Registry Search"
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
              </div>
            </div>

            {creatorType === 'research-connector' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                    HTTPS Endpoint URL (must contain {'{query}'})
                  </label>
                  <input
                    value={connUrl}
                    onChange={(e) => setConnUrl(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                    Items Array Path (e.g. results or query.search)
                  </label>
                  <input
                    value={connItemsPath}
                    onChange={(e) => setConnItemsPath(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-zinc-400 mb-1">Title Field</label>
                  <input
                    value={connTitleField}
                    onChange={(e) => setConnTitleField(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-zinc-400 mb-1">URL Field</label>
                  <input
                    value={connUrlField}
                    onChange={(e) => setConnUrlField(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-zinc-400 mb-1">Text / Snippet Field</label>
                  <input
                    value={connTextField}
                    onChange={(e) => setConnTextField(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
              </div>
            )}

            {creatorType === 'framework' && (
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                  Checklist Stages (one per line)
                </label>
                <textarea
                  rows={4}
                  value={fwStagesText}
                  onChange={(e) => setFwStagesText(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
              </div>
            )}

            {creatorType === 'nlp-ruleset' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                    Loaded Framing Terms (comma-separated)
                  </label>
                  <textarea
                    rows={3}
                    value={nlpLoadedText}
                    onChange={(e) => setNlpLoadedText(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                    Omission / Baseline Watch Keywords (comma-separated)
                  </label>
                  <textarea
                    rows={3}
                    value={nlpOmissionText}
                    onChange={(e) => setNlpOmissionText(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />
                </div>
              </div>
            )}

            <button
              onClick={handleCreatePackInline}
              className="px-4 py-2 bg-blue-700 text-white rounded-md font-semibold hover:bg-blue-800"
            >
              Validate & Activate Pack
            </button>
          </div>
        )}

        {/* Upgrade Centre Snapshot Rollback Strip */}
        {(() => {
          const snaps = listPackSnapshots();
          if (snaps.length === 0) return null;
          const latest = snaps[0];
          return (
            <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-stone-900 dark:text-zinc-100">
                  Upgrade Centre Rollback Checkpoint ({snaps.length}):
                </span>{' '}
                <span className="font-mono text-[11px] text-stone-600 dark:text-zinc-400">
                  {latest.snapshotId} · {latest.packCount} packs · {latest.reason}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  try {
                    const res = rollbackPackToSnapshot(latest.snapshotId);
                    setPacks(getInitialOrRepairedPacks());
                    onRecordAuditNote(`Rolled back Upgrade Centre packs to ${latest.snapshotId}`);
                    setPackMsg(`Reverted Upgrade Centre to snapshot ${latest.snapshotId} (${res.packCount} packs).`);
                  } catch (err: any) {
                    setPackErr(err?.message || 'Snapshot rollback failed.');
                  }
                }}
                className="px-3 py-1.5 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-100 dark:hover:bg-zinc-800 font-medium whitespace-nowrap"
              >
                Revert to Previous Snapshot
              </button>
            </div>
          );
        })()}

        {/* Installed JSON Packs List */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Installed Upgrade Packs ({packs.length})
            </h3>
            {packs.some((p) => p.type === 'research-connector') && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-stone-500 dark:text-zinc-400">Connector Test Query:</span>
                <input
                  value={connectorQuery}
                  onChange={(e) => setConnectorQuery(e.target.value)}
                  placeholder="Query for HTTPS connectors..."
                  className="px-2.5 py-1 w-64 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
              </div>
            )}
          </div>

          {packs.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-zinc-400 py-3">
              No custom JSON packs installed yet. Download one of the starter JSON files above, edit it, or click "Build Pack in UI" to add capabilities without rebuilding.
            </p>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-zinc-800 border border-stone-200 dark:border-zinc-800 rounded-lg">
              {packs.map((pack) => (
                <div key={pack.id} className="p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-semibold text-stone-900 dark:text-zinc-100 text-sm">
                        {pack.name}
                      </span>
                      <span className="text-stone-500 dark:text-zinc-400 ml-2 font-mono-tabular">
                        {pack.type} · v{pack.version} · {pack.enabled ? 'Enabled' : 'Paused'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        disabled={!pack.enabled || runningPackId === pack.id}
                        data-andre-scanned={pack.type === 'nlp-ruleset' && scanHistory[pack.name] ? '1' : undefined}
                        onClick={() => handleExecutePack(pack)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-700 text-white rounded hover:bg-blue-800 disabled:opacity-45 font-medium"
                      >
                        <Play className="w-3 h-3" />
                        {runningPackId === pack.id
                          ? 'Running...'
                          : pack.type === 'research-connector'
                          ? 'Search & Ingest'
                          : pack.type === 'nlp-ruleset'
                          ? scanHistory[pack.name]
                            ? 'Scan Case Docs ✓ Scanned'
                            : 'Scan Case Docs'
                          : pack.type === 'framework'
                          ? 'Open Checklist'
                          : pack.type === 'teaching-module'
                          ? 'Open in Coach'
                          : 'Apply'}
                      </button>
                      <button
                        onClick={() =>
                          persistPacks(
                            packs.map((p) =>
                              p.id === pack.id ? { ...p, enabled: !p.enabled } : p
                            )
                          )
                        }
                        className="px-2.5 py-1.5 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                      >
                        {pack.enabled ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        onClick={() => handleDownloadJson(pack, `${pack.id}.json`)}
                        className="px-2.5 py-1.5 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                      >
                        Export JSON
                      </button>
                      <button
                        onClick={() =>
                          persistPacks(packs.filter((p) => p.id !== pack.id))
                        }
                        aria-label={`Remove ${pack.name}`}
                        className="p-1.5 text-stone-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {activeChecklistId === pack.id && pack.type === 'framework' && (
                    <div className="mt-2 p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded space-y-3 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-stone-800 dark:text-zinc-200 break-words">
                            {pack.data.title}
                            {pack.data.category ? ` · ${pack.data.category}` : ''}
                          </div>
                          {pack.data.operating_principle && (
                            <p className="text-[11px] text-stone-600 dark:text-zinc-400 mt-0.5 break-words">
                              {pack.data.operating_principle}
                            </p>
                          )}
                        </div>
                        {pack.id === 'scav-squeeze-through-001' && onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate('chronology')}
                            className="px-3 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded hover:bg-blue-700 whitespace-nowrap self-start sm:self-auto"
                          >
                            Open in Investigation
                          </button>
                        )}
                      </div>

                      {Array.isArray(pack.data.investigation_stages) && pack.data.investigation_stages.length > 0 ? (
                        <div className="space-y-2.5">
                          {pack.data.investigation_stages.map((st: any, idx: number) => {
                            const ck = `${pack.id}_${idx}`;
                            return (
                              <div
                                key={ck}
                                className="p-2.5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded space-y-1.5"
                              >
                                <label className="flex items-start gap-2 cursor-pointer font-semibold">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(checkedStages[ck])}
                                    onChange={(e) =>
                                      setCheckedStages((prev) => ({
                                        ...prev,
                                        [ck]: e.target.checked,
                                      }))
                                    }
                                    className="mt-0.5 shrink-0"
                                  />
                                  <span
                                    className={`break-words ${
                                      checkedStages[ck]
                                        ? 'line-through text-stone-400 dark:text-zinc-500'
                                        : 'text-stone-800 dark:text-zinc-200'
                                    }`}
                                  >
                                    Stage {st.stage ?? idx + 1}: {st.name}
                                  </span>
                                </label>
                                {Array.isArray(st.questions) && st.questions.length > 0 && (
                                  <ul className="pl-6 list-disc space-y-0.5 text-[11px] text-stone-600 dark:text-zinc-400">
                                    {st.questions.map((q: string, qi: number) => (
                                      <li key={qi} className="break-words">{q}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {(pack.data.stages || []).map((stage: string, idx: number) => {
                            const ck = `${pack.id}_${idx}`;
                            return (
                              <label key={ck} className="flex items-start gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(checkedStages[ck])}
                                  onChange={(e) =>
                                    setCheckedStages((prev) => ({
                                      ...prev,
                                      [ck]: e.target.checked,
                                    }))
                                  }
                                  className="mt-0.5 shrink-0"
                                />
                                <span
                                  className={`break-words ${
                                    checkedStages[ck]
                                      ? 'line-through text-stone-400 dark:text-zinc-500'
                                      : 'text-stone-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {stage}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {Array.isArray(pack.data.relationship_classifications) && (
                        <div className="pt-2 border-t border-stone-200 dark:border-zinc-800">
                          <div className="text-[11px] font-semibold text-stone-700 dark:text-zinc-300 mb-1">
                            Relationship Classifications ({pack.data.relationship_classifications.length})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {pack.data.relationship_classifications.map((cls: string) => (
                              <span
                                key={cls}
                                className="px-2 py-0.5 text-[10px] rounded bg-stone-200/70 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300"
                              >
                                {cls}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {nlpScanOutput && (
            <div className="p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2 text-xs">
              <div className="font-semibold text-stone-900 dark:text-zinc-100">
                NLP Ruleset Scan Results — {nlpScanOutput.packName}
                {nlpScanOutput.faculty ? ` · FACULTY: ${nlpScanOutput.faculty}` : ''}
                {nlpScanOutput.departments?.length
                  ? ` · DEPARTMENTS: ${nlpScanOutput.departments.join(', ')}`
                  : ''}
                {nlpScanOutput.matches.length === 0 ? ' · No ingested documents to scan yet' : ''}
              </div>
              {nlpScanOutput.matches.map((m, idx) => (
                <div key={idx} className="py-1.5 border-t border-stone-200 dark:border-zinc-800">
                  <div className="font-medium text-stone-800 dark:text-zinc-200">{m.docTitle}</div>
                  <div className="text-stone-600 dark:text-zinc-400">
                    Loaded terms: {m.loadedHits.join(', ') || 'None'} · Baseline/omission terms:{' '}
                    {m.omissionHits.join(', ') || 'None'}
                    {m.faculty ? ` · FACULTY: ${m.faculty}` : ''}
                    {m.deptHits
                      ? ` · DEPARTMENTS FOUND: ${m.deptHits.length ? m.deptHits.join(', ') : 'none matched'}`
                      : ''}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Floating green Scan All pill when NLP scanner packs exist */}
          {packs.some((p) => p.type === 'nlp-ruleset' && p.enabled) && (
            <button
              id="andre-scanall"
              type="button"
              disabled={isScanningAll}
              onClick={async () => {
                setIsScanningAll(true);
                const scanners = packs.filter((p) => p.type === 'nlp-ruleset' && p.enabled);
                for (const sc of scanners) {
                  await handleExecutePack(sc);
                  await new Promise((r) => setTimeout(r, 120));
                }
                setIsScanningAll(false);
                setScanAllResultsOpen(true);
              }}
              className="fixed right-3 bottom-36 z-40 px-5 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xl transition-transform active:scale-95 disabled:opacity-60"
            >
              {isScanningAll ? 'Scanning…' : 'Scan All'}
            </button>
          )}

          {/* Full-screen Scan All results sheet */}
          {scanAllResultsOpen && (() => {
            const scoreMatch = (m: { loadedHits: string[]; omissionHits: string[]; deptHits: string[] }) =>
              (m.loadedHits?.length || 0) + (m.omissionHits?.length || 0) + 3 * (m.deptHits?.length || 0);
            const names = Object.keys(scanHistory);
            const totalScanners = packs.filter((p) => p.type === 'nlp-ruleset' && p.enabled).length || names.length;
            const facNames = names.filter((n) => Boolean(scanHistory[n]?.faculty));
            const docsMap: Record<string, Array<{ f: string; s: number; d: string[] }>> = {};
            facNames.forEach((n) => {
              const sc = scanHistory[n];
              sc.matches.forEach((m) => {
                if (!docsMap[m.docTitle]) docsMap[m.docTitle] = [];
                docsMap[m.docTitle].push({
                  f: sc.faculty || n,
                  s: scoreMatch(m),
                  d: m.deptHits || [],
                });
              });
            });
            const docTitles = Object.keys(docsMap);
            return (
              <div
                id="andre-res"
                className="fixed inset-0 z-50 bg-white dark:bg-[#1E222D] text-slate-900 dark:text-slate-100 overflow-y-auto p-5 pb-24 space-y-4"
              >
                <div>
                  <h2 className="text-lg font-bold">Scan All results</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {names.length} of {totalScanners} scanners ✓ scanned
                  </p>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-bold">Best faculty for each document</h3>
                  {!facNames.length ? (
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                      No faculty scanners installed. Click &ldquo;Install Scanners Bundle (11)&rdquo; or import scav-designation-scanners-bundle first.
                    </div>
                  ) : !docTitles.length ? (
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                      No documents to scan yet. Open Sources (FORAGER), add documents or select a folder, then press Scan All again.
                    </div>
                  ) : (
                    docTitles.map((dk) => {
                      const sorted = [...docsMap[dk]].sort((a, b) => b.s - a.s);
                      const top = sorted[0];
                      const next = sorted[1];
                      return (
                        <div key={dk} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                          <div className="font-bold">{dk}</div>
                          {top && top.s > 0 ? (
                            <>
                              <div>
                                → <strong>{top.f}</strong> (score {top.s})
                              </div>
                              {top.d.length > 0 && (
                                <div className="text-slate-600 dark:text-slate-300">
                                  Departments found: {top.d.join(', ')}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="text-slate-500">No faculty matched</div>
                          )}
                          {next && next.s > 0 && (
                            <div className="text-slate-500">
                              Next best: {next.f} ({next.s})
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-bold">Scanners</h3>
                  {names.map((n) => {
                    const sc = scanHistory[n];
                    const tot = sc.matches.reduce((acc, m) => acc + scoreMatch(m), 0);
                    return (
                      <div key={n} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs space-y-0.5">
                        <div>
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓ Scanned</span>{' '}
                          <strong>{n}</strong>
                        </div>
                        {sc.faculty && <div className="text-slate-500">Faculty: {sc.faculty}</div>}
                        <div className="text-slate-500">
                          {sc.matches.length} document(s) · total hits {tot}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setScanAllResultsOpen(false);
                    try {
                      window.dispatchEvent(new CustomEvent('scav-andre-results-closed'));
                    } catch {
                      // ignore
                    }
                  }}
                  className="fixed left-4 right-4 bottom-4 py-3 rounded-xl bg-[#2962FF] hover:bg-blue-700 text-white font-bold text-sm shadow-lg"
                >
                  Got it
                </button>
              </div>
            );
          })()}
        </div>
      </section>
      )}

      {/* SECTION 2: SYSTEM DIAGNOSIS & AI BUILDER HANDOFF */}
      {subTab === 'diagnosis' && (
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-xl font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-emerald-600" />
              System Diagnosis & AI Builder Handoff
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Diagnose live gaps, log exact bugs or improvements you want built, and compile a structured instruction report ready to send to any AI coding builder.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenCreatorBriefing && (
              <button
                onClick={onOpenCreatorBriefing}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
              >
                Creator Briefing
              </button>
            )}
            <button
              onClick={() => setDiagRefreshedAt(new Date().toISOString())}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:opacity-90 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Refresh Live Diagnosis
            </button>
            <button
              type="button"
              onClick={() => void handleRunFullSelfUpgradeLoop()}
              disabled={isRunningSelfLoop}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isRunningSelfLoop ? 'Drafting Proposals...' : 'Draft Proposals From Report (No Auto-Install)'}
            </button>
          </div>
        </div>

        {evoMsg && (
          <div className="p-3 border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-lg text-xs text-stone-800 dark:text-zinc-200">
            {evoMsg}
          </div>
        )}

        {selfLoopResult && (
          <div className="p-4 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-sm text-stone-900 dark:text-zinc-100">
                Closed-Loop Execution Result
              </span>
              <span className="text-stone-500 dark:text-zinc-400 font-mono-tabular">
                {selfLoopResult.diagnosisSummary} · {selfLoopResult.academicMaterialsAdded} paper(s) · {selfLoopResult.autoUpgradedItems.length} upgrade(s) installed
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1.5">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Validated &amp; Ingested Live ({selfLoopResult.autoUpgradedItems.length})
                </div>
                {selfLoopResult.autoUpgradedItems.length === 0 ? (
                  <p className="text-stone-500 dark:text-zinc-400">All declarative JSON modules already installed.</p>
                ) : (
                  <ul className="space-y-1 text-stone-700 dark:text-zinc-300">
                    {selfLoopResult.autoUpgradedItems.map((it) => (
                      <li key={it.packId}>
                        <strong>{it.packName}</strong> ({it.type}) — {it.detail}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1.5">
                <div className="font-semibold text-amber-700 dark:text-amber-400">
                  Flagged for Code / APK Rebuild ({selfLoopResult.codeRebuildItems.length})
                </div>
                {selfLoopResult.codeRebuildItems.length === 0 ? (
                  <p className="text-stone-500 dark:text-zinc-400">No code-level rebuild items pending.</p>
                ) : (
                  <ul className="space-y-1 text-stone-700 dark:text-zinc-300">
                    {selfLoopResult.codeRebuildItems.map((it, i) => (
                      <li key={i}>
                        <strong>[{it.priority.toUpperCase()}] {it.area}</strong> — {it.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Automated Checks Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {diagnosis.checks.map((chk) => (
            <div
              key={chk.id}
              className="p-3.5 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-1 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-stone-900 dark:text-zinc-100">{chk.area}</span>
                <span
                  className={`font-semibold uppercase ${
                    chk.status === 'pass'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : chk.status === 'warning'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {chk.status}
                </span>
              </div>
              <p className="text-stone-700 dark:text-zinc-300">{chk.summary}</p>
              <p className="text-stone-500 dark:text-zinc-400">{chk.recommendation}</p>
            </div>
          ))}
        </div>

        {/* Specify Fix / Improvement Form */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 border-t border-stone-200 dark:border-zinc-800">
          <div className="lg:col-span-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-blue-600" />
              Specify Fix or New Feature to Send
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Target Module</label>
                <input
                  value={specArea}
                  onChange={(e) => setSpecArea(e.target.value)}
                  placeholder="e.g., SourcesTab, APK Export..."
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Type</label>
                <select
                  value={specType}
                  onChange={(e) => setSpecType(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="feature_request">Feature Request</option>
                  <option value="bug_fix">Bug Fix</option>
                  <option value="ux_improvement">UI/UX Improvement</option>
                  <option value="json_connector">New JSON Connector</option>
                  <option value="performance">Performance / Reliability</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-stone-500 dark:text-zinc-400 mb-1">Priority</label>
              <select
                value={specPriority}
                onChange={(e) => setSpecPriority(e.target.value as any)}
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                What needs fixing or is missing?
              </label>
              <textarea
                rows={2}
                value={specObserved}
                onChange={(e) => setSpecObserved(e.target.value)}
                placeholder="Describe the exact problem or limitation observed..."
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
            </div>

            <div>
              <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                Specific improvement / expected behavior
              </label>
              <textarea
                rows={2}
                value={specExpected}
                onChange={(e) => setSpecExpected(e.target.value)}
                placeholder="Describe precisely what the app should do after the fix..."
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
            </div>

            <div>
              <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                Acceptance criteria (optional)
              </label>
              <input
                value={specCriteria}
                onChange={(e) => setSpecCriteria(e.target.value)}
                placeholder="e.g., Works offline in APK and exports clean CSV"
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
            </div>

            <button
              disabled={!specObserved.trim() || !specExpected.trim()}
              onClick={handleAddCustomSpec}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-blue-700 text-white rounded-md font-semibold hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Spec to Handoff Report
            </button>

            {customSpecs.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="font-semibold text-stone-700 dark:text-zinc-300">
                  Queued Improvements ({customSpecs.length})
                </div>
                {customSpecs.map((sp) => (
                  <div
                    key={sp.id}
                    className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-stone-900 dark:text-zinc-100">
                        [{sp.priority.toUpperCase()}] {sp.moduleArea}
                      </div>
                      <div className="text-stone-600 dark:text-zinc-400">{sp.expected}</div>
                    </div>
                    <button
                      onClick={() =>
                        persistSpecs(customSpecs.filter((x) => x.id !== sp.id))
                      }
                      aria-label="Remove improvement spec"
                      className="text-stone-400 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Target AI Builder Selector & Compiled Handoff */}
          <div className="lg:col-span-7 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-blue-600" />
                AI Builder Instruction Report
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-stone-500 dark:text-zinc-400">Target AI Builder:</span>
                <select
                  value={targetBuilder}
                  onChange={(e) => setTargetBuilder(e.target.value as AiBuilderTarget)}
                  className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md font-medium"
                >
                  {(Object.keys(AI_BUILDER_URLS) as AiBuilderTarget[]).map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <pre className="p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg font-mono text-[11px] leading-relaxed whitespace-pre-wrap max-h-96 overflow-y-auto text-stone-800 dark:text-zinc-200">
              {handoffMarkdown}
            </pre>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 text-white rounded-md font-semibold hover:bg-blue-800 whitespace-nowrap"
              >
                {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
                {copiedPrompt ? 'Copied Builder Prompt' : `Copy Prompt for ${targetBuilder}`}
              </button>

              <button
                onClick={() =>
                  handleDownloadMarkdown(
                    handoffMarkdown,
                    `SCAVENGER_Builder_Handoff_${new Date().toISOString().slice(0, 10)}.md`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 font-medium whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Report (.md)
              </button>

              <button
                onClick={() =>
                  handleDownloadJson(
                    { targetBuilder, diagnosis, activeCaseTitle: activeCase.title },
                    `SCAVENGER_Diagnosis_${new Date().toISOString().slice(0, 10)}.json`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 font-medium whitespace-nowrap"
              >
                <FileJson className="w-3.5 h-3.5" />
                Download Spec (.json)
              </button>

              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  onClick={handleNativeShare}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 font-medium whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
              )}

              {builderUrl && (
                <a
                  href={builderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Open {targetBuilder}
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="pt-1 text-[11px] text-stone-500 dark:text-zinc-400">
              Tip: Clicking <strong>Open {targetBuilder}</strong> copies the diagnostic instruction prompt to your clipboard so you can paste or attach the downloaded <code>.md</code> / <code>.json</code> brief right away.{' '}
              <button
                type="button"
                onClick={() => onNavigate('apk')}
                className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
              >
                Also available in Download APK →
              </button>
            </div>
          </div>
        </div>
      </section>
      )}

      {subTab === 'nervous_system' && (
        <div className="space-y-6">
          <CognitiveArchPanel
            activeCase={activeCase}
            onRecordAuditNote={onRecordAuditNote}
            onNavigate={onNavigate}
          />
          <PlaybooksAndLoopPanel />
          <SelfImprovementPanel
            activeCase={activeCase}
            packs={packs}
            customSpecs={customSpecs}
            onRecordAuditNote={onRecordAuditNote}
            onPacksChanged={() => setPacks(getInitialOrRepairedPacks())}
          />
        </div>
      )}

      {subTab === 'buu_updater' && (
        <BuuUpdaterPanel onRecordAuditNote={onRecordAuditNote} />
      )}
    </div>
  );
};
