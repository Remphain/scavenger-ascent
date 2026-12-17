import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BookOpen,
  CalendarClock,
  Camera,
  ChevronRight,
  Command,
  Compass,
  FileSearch,
  FileText,
  Globe,
  GraduationCap,
  Image,
  Layers,
  LayoutGrid,
  Menu,
  Mic,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  QrCode,
  Scale,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  UserCheck,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiRouterSnapshot,
  CounterEvidenceKind,
  CounterEvidenceStatus,
  Edge,
  Entity,
  InvestigationCase,
  InvestigationStatus,
  RegionalInterest,
  RelationshipType,
  RetrievalDepth,
  SourceCategory,
  SourceDoc,
  SqueezeTrace,
  TabKey,
  TimelineEvent,
} from './types/investigation.ts';
import {
  computeGrade,
  computePubKey,
  norm,
  uid,
} from './lib/scav.ts';
import {
  createIsolatedCleanCase,
  isArchivedStatus,
  normalizeInvestigationCase,
  statusLabel,
} from './lib/caseLifecycle.ts';
import {
  createBlankCase,
  createHandoverPresetCase,
} from './presets/handoverPreset.ts';
import {
  analyzeCorpusApi,
  critiqueReportApi,
  extractDocumentApi,
  fetchAiRouterStatus,
  fetchWorkspaceStateApi,
  generateReportApi,
  ingestUrlApi,
  mapGlobalInterestsApi,
  removeCaseFromVault,
  runAutomatedIngestionApi,
  runStatisticalNlpApi,
  setWorkspaceActiveCaseApi,
  syncCaseToVault,
  verifiedSaveCaseApi,
} from './lib/api.ts';
import {
  executeOrchestrationLoop,
  startPreliminaryOrchestration,
} from './lib/orchestratorClient.ts';
import {
  loadWorkspacePrefs,
  saveWorkspacePrefs,
  type OperatingSystemView,
  type WorkspacePreferences,
} from './lib/workspacePrefs.ts';
import { OverviewTab } from './components/OverviewTab.tsx';
import { ArchiveTab } from './components/ArchiveTab.tsx';
import { CleanSlateWorkspace } from './components/CleanSlateWorkspace.tsx';
import { ClearInvestigationModal } from './components/ClearInvestigationModal.tsx';
import { SourcesTab } from './components/SourcesTab.tsx';
import { NarrativeOmissionTab } from './components/NarrativeOmissionTab.tsx';
import { EvidenceTab } from './components/EvidenceTab.tsx';
import { ChronologySqueezeTab } from './components/ChronologySqueezeTab.tsx';
import { ReportTab } from './components/ReportTab.tsx';
import { AuditSchemaTab } from './components/AuditSchemaTab.tsx';
import { ApkExportTab } from './components/ApkExportTab.tsx';
import { HtmlToApkBuilderTab } from './components/HtmlToApkBuilderTab.tsx';
import { CreatorCapabilityBriefingModal } from './components/CreatorCapabilityBriefingModal.tsx';
import { WitEngineTab } from './components/WitEngineTab.tsx';
import { PictureFinderTab } from './components/PictureFinderTab.tsx';
import { PhotoStudioTab } from './components/PhotoStudioTab.tsx';
import { AudioIntelligenceTab } from './components/AudioIntelligenceTab.tsx';
import { AdreWorkspaceTab } from './components/AdreWorkspaceTab.tsx';
import { FloatingPromptBar } from './components/FloatingPromptBar.tsx';
import { LiveUpdateIndicator } from './components/LiveUpdateIndicator.tsx';
import { TutorialBanner } from './components/TutorialBanner.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { DispersedParticlesBackdrop, ScavengerEntrance } from './components/ScavengerEntrance.tsx';
import { DEFAULT_INTERFACE_CRESTS, InterfaceCrestCanvas } from './components/InterfaceCrestCanvas.tsx';
import { UpgradeDiagnosticsTab } from './components/UpgradeDiagnosticsTab.tsx';
import { QrDistributionTab } from './components/QrDistributionTab.tsx';
import { AscentEcosystemHub } from './components/AscentEcosystemHub.tsx';
import { PACK_STORAGE_KEY, getInitialOrRepairedPacks, type DeclarativePack } from './lib/declarativePacks.ts';
import {
  recordUserLearningSignal,
  runElapsedGapCatchUp,
  startClientIdleEvolutionTicker,
} from './lib/selfLearningEngine.ts';


const GlobalInterestsTab = lazy(() =>
  import('./components/GlobalInterestsTab.tsx').then((m) => ({
    default: m.GlobalInterestsTab,
  }))
);

const STORAGE_KEY = 'scav_ledger_workspace_v1';
const THEME_KEY = 'scav_ledger_theme';

interface NavEntry {
  key: TabKey;
  label: string;
  shortLabel?: string;
  osTag: string;
  starter: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavEntry[] }> = [
  {
    title: 'Operating Systems & Core',
    items: [
      { key: 'overview', label: 'Unified Overview', osTag: 'Unified', starter: true, icon: BookOpen },
      { key: 'ascent_hub', label: 'ASCENT Ecosystem (12 Modules)', shortLabel: 'ASCENT Hub', osTag: 'ASCENT', starter: true, icon: Sparkles },
      { key: 'archive', label: 'Investigation Archive', shortLabel: 'Archive', osTag: 'Archive', starter: true, icon: Archive },
      { key: 'sources', label: 'FORAGER · Sources', shortLabel: 'FORAGER', osTag: 'FORAGER', starter: true, icon: FileSearch },
      { key: 'evidence', label: 'SCAV 10 · Evidence & Graph', shortLabel: 'SCAV 10', osTag: 'SCAV 10', starter: true, icon: Scale },
      { key: 'chronology', label: 'PANOPTIC · Chronology & Squeeze', shortLabel: 'PANOPTIC', osTag: 'PANOPTIC', starter: true, icon: CalendarClock },
      { key: 'report', label: 'Unbiased Report', osTag: 'SCAV 10', starter: true, icon: FileText },
    ],
  },
  {
    title: 'Specialist Intelligence',
    items: [
      { key: 'narrative', label: 'Narrative & Omission', osTag: 'ASCENT', starter: false, icon: Layers },
      { key: 'globe', label: 'Global Interests (3D Globe)', osTag: 'ASCENT', starter: false, icon: Globe },
      { key: 'wit', label: 'WIT Engine', osTag: 'SCAV 10', starter: false, icon: Wand2 },
      { key: 'picture_finder', label: 'Picture Finder', osTag: 'ASCENT', starter: false, icon: Camera },
      { key: 'photo_studio', label: 'Photo Studio', osTag: 'Studio', starter: false, icon: Image },
      { key: 'audio', label: 'Audio Intelligence', osTag: 'PANOPTIC', starter: false, icon: Mic },
      { key: 'adre', label: 'ADRE Studio & Forage', osTag: 'ADRE 11', starter: false, icon: GraduationCap },
    ],
  },
  {
    title: 'Governance & Distribution',
    items: [
      { key: 'audit', label: 'Audit & Schema', osTag: 'Governance', starter: false, icon: Shield },
      { key: 'upgrades', label: 'JSON Upgrades & AI Handoff', osTag: 'Studio', starter: false, icon: Wrench },
      { key: 'qr_distribution', label: 'Regenerative QR', osTag: 'Distribution', starter: true, icon: QrCode },
      { key: 'apk', label: 'HTML to APK Builder', shortLabel: 'APK Builder', osTag: 'Distribution', starter: true, icon: Smartphone },
    ],
  },
];

const OS_SWITCHER: Array<{
  id: OperatingSystemView;
  label: string;
  subtitle: string;
  targetTab: TabKey;
  accentBg: string;
  accentText: string;
  summary: string;
  subTabs: Array<{ key: TabKey; label: string; starter?: boolean }>;
}> = [
  {
    id: 'unified',
    label: 'Unified',
    subtitle: 'All Engines',
    targetTab: 'overview',
    accentBg: 'bg-[#2962FF] text-white border-[#2962FF]',
    accentText: 'text-[#2962FF] dark:text-[#60A5FA]',
    summary: 'Complete customizable investigation desk across all operating systems',
    subTabs: [
      { key: 'overview', label: 'Workspace', starter: true },
      { key: 'ascent_hub', label: 'ASCENT Ecosystem', starter: true },
      { key: 'archive', label: 'Archive', starter: true },
      { key: 'sources', label: 'Sources', starter: true },
      { key: 'evidence', label: 'Evidence & Graph', starter: true },
      { key: 'chronology', label: 'Chronology & Squeeze', starter: true },
      { key: 'report', label: 'Report', starter: true },
      { key: 'narrative', label: 'Narrative & NLP' },
      { key: 'globe', label: '3D Globe' },
      { key: 'upgrades', label: 'Upgrade Centre' },
      { key: 'qr_distribution', label: 'QR Distribution', starter: true },
      { key: 'apk', label: 'APK Builder', starter: true },
    ],
  },
  {
    id: 'scav',
    label: 'SCAV 10',
    subtitle: 'Evidence · Graph · AI',
    targetTab: 'evidence',
    accentBg: 'bg-[#2962FF] text-white border-[#2962FF]',
    accentText: 'text-[#2962FF] dark:text-[#60A5FA]',
    summary: 'Evidence ledger, interactive relationship graph, 1–7 grading & WIT falsification checks',
    subTabs: [
      { key: 'overview', label: 'Workspace', starter: true },
      { key: 'archive', label: 'Archive', starter: true },
      { key: 'evidence', label: 'Evidence & Graph', starter: true },
      { key: 'wit', label: 'WIT Engine' },
      { key: 'report', label: 'Report', starter: true },
      { key: 'audit', label: 'Audit & Schema' },
      { key: 'upgrades', label: 'Upgrade Centre' },
      { key: 'qr_distribution', label: 'Regenerative QR', starter: true },
      { key: 'apk', label: 'HTML to APK Builder', starter: true },
    ],
  },
  {
    id: 'ascent',
    label: 'ASCENT',
    subtitle: 'Unified Intelligence',
    targetTab: 'ascent_hub',
    accentBg: 'bg-[#089981] text-white border-[#089981]',
    accentText: 'text-[#089981] dark:text-[#2DD4BF]',
    summary: 'Unified 12-module intelligence ecosystem: Trading & ICT Strategy Lab, Risk, Weather, Hazards, Global Intel & Alerts',
    subTabs: [
      { key: 'ascent_hub', label: 'ASCENT 12-Module Hub', starter: true },
      { key: 'globe', label: 'Global Interests', starter: true },
      { key: 'narrative', label: 'Narrative & Omission', starter: true },
      { key: 'picture_finder', label: 'Picture Finder', starter: true },
      { key: 'photo_studio', label: 'Photo Studio' },
      { key: 'adre', label: 'ADRE Forage & Tutor' },
      { key: 'sources', label: 'Sources & Crawl', starter: true },
      { key: 'report', label: 'ASCENT Report' },
    ],
  },
  {
    id: 'panoptic',
    label: 'PANOPTIC',
    subtitle: 'Decision-to-Outcome',
    targetTab: 'chronology',
    accentBg: 'bg-[#D97706] text-white border-[#D97706]',
    accentText: 'text-[#D97706] dark:text-[#F59E0B]',
    summary: 'Decision-to-outcome chronology, Squeeze Through trace & audio forensic review',
    subTabs: [
      { key: 'chronology', label: 'Chronology & Squeeze', starter: true },
      { key: 'audio', label: 'Audio Intelligence', starter: true },
      { key: 'photo_studio', label: 'Photo Studio', starter: true },
      { key: 'evidence', label: 'Causal Graph', starter: true },
      { key: 'report', label: 'PANOPTIC Report', starter: true },
    ],
  },
  {
    id: 'forager',
    label: 'FORAGER',
    subtitle: 'Sources · Autopilot',
    targetTab: 'sources',
    accentBg: 'bg-[#2962FF] text-white border-[#2962FF]',
    accentText: 'text-[#2962FF] dark:text-[#60A5FA]',
    summary: 'Autonomous multi-source scavenging across impartial wires, academic DOIs & primary filings',
    subTabs: [
      { key: 'sources', label: 'Sources · Autopilot', starter: true },
      { key: 'adre', label: 'ADRE Forage', starter: true },
      { key: 'overview', label: 'Orchestrator', starter: true },
      { key: 'narrative', label: 'Framing & Omissions' },
      { key: 'evidence', label: 'Extracted Graph', starter: true },
    ],
  },
];

function resolveCanonicalTab(raw: TabKey): TabKey {
  if (raw === 'ai_engine') return 'overview';
  if (raw === 'graph') return 'evidence';
  if (raw === 'map') return 'globe';
  if (raw === 'framework') return 'report';
  return raw;
}

function loadInitialCases(): { cases: InvestigationCase[]; activeId: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.cases) && parsed.cases.length > 0) {
        const normalized = parsed.cases.map((c: InvestigationCase) => normalizeInvestigationCase(c));
        const activeId =
          parsed.activeId === null
            ? null
            : normalized.find((c: InvestigationCase) => c.id === parsed.activeId)?.id ||
              normalized.find((c: InvestigationCase) => !isArchivedStatus(c.status))?.id ||
              null;
        return { cases: normalized, activeId };
      }
    }
  } catch {
    // Fallback to starter workspace
  }
  const starter = createHandoverPresetCase();
  return { cases: [starter], activeId: starter.id };
}

export default function App() {
  const initial = useRef(loadInitialCases());
  const [cases, setCases] = useState<InvestigationCase[]>(initial.current.cases);
  const [activeId, setActiveId] = useState<string | null>(initial.current.activeId);
  const [tab, setTab] = useState<TabKey>('overview');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => loadWorkspacePrefs());
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [isArchivingClear, setIsArchivingClear] = useState(false);
  const [clearArchiveError, setClearArchiveError] = useState<string | null>(null);
  const [lastArchivedTitle, setLastArchivedTitle] = useState<string | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark') return true;
    if (stored === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [isIngesting, setIsIngesting] = useState(false);
  const [liveDismissed, setLiveDismissed] = useState(false);
  const [extractingDocId, setExtractingDocId] = useState<string | null>(null);
  const [isExtractingBatch, setIsExtractingBatch] = useState(false);
  const [isAnalyzingCorpus, setIsAnalyzingCorpus] = useState(false);
  const [isMappingGlobe, setIsMappingGlobe] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [isCritiquing, setIsCritiquing] = useState(false);
  const [isOrchestrating, setIsOrchestrating] = useState(false);
  const [aiRouterSnapshot, setAiRouterSnapshot] = useState<AiRouterSnapshot | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const orchestrationPauseRef = useRef(false);
  const orchestrationCancelRef = useRef(false);
  const orchestrationAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isIngesting) setLiveDismissed(false);
  }, [isIngesting]);
  const [showEntrance, setShowEntrance] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('scavenger_entrance_seen') !== 'true';
    } catch {
      return true;
    }
  });

  const [creatorModalOpen, setCreatorModalOpen] = useState(false);
  const [isCreatorMode, setIsCreatorMode] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('creator') === '1') {
        localStorage.setItem('scavenger_creator_mode', '1');
        return true;
      }
      return localStorage.getItem('scavenger_creator_mode') === '1';
    } catch {
      return false;
    }
  });
  const [installedPacks, setInstalledPacks] = useState<DeclarativePack[]>(() => {
    return getInitialOrRepairedPacks();
  });

  useEffect(() => {
    const handleUpdate = () => {
      try {
        setInstalledPacks(getInitialOrRepairedPacks());
      } catch {
        // Fallback
      }
    };
    window.addEventListener('scavenger-packs-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('scavenger-packs-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
        setCommandQuery('');
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeCase = activeId ? cases.find((c) => c.id === activeId) || null : null;
  const placeholderCleanCase = useMemo(
    () => createIsolatedCleanCase('Clean Slate Workspace', ''),
    []
  );
  const archivedCasesCount = useMemo(
    () => cases.filter((c) => isArchivedStatus(c.status)).length,
    [cases]
  );
  const canonicalTab = resolveCanonicalTab(tab);

  const updatePrefs = (updater: (prev: WorkspacePreferences) => WorkspacePreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveWorkspacePrefs(next);
      return next;
    });
  };

  const handleNavigate = (next: TabKey) => {
    const resolved = resolveCanonicalTab(next);
    setTab(resolved);
    setMobileSheetOpen(false);
    void recordUserLearningSignal('tab', resolved);
  };

  // Resizable desktop left sidebar & right inspector handlers
  const startResizeSidebar = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = prefs.sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      const nextW = Math.max(216, Math.min(340, startW + (ev.clientX - startX)));
      updatePrefs((p) => ({ ...p, sidebarWidth: nextW }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeInspector = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = prefs.inspectorWidth;
    const onMove = (ev: MouseEvent) => {
      const nextW = Math.max(260, Math.min(440, startW - (ev.clientX - startX)));
      updatePrefs((p) => ({ ...p, inspectorWidth: nextW }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem(THEME_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(THEME_KEY, 'light');
    }
  }, [darkMode]);

  // Persist locally & sync active case to server vault
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ cases, activeId })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [cases, activeId]);

  useEffect(() => {
    if (!activeCase) return;
    const timer = setTimeout(() => {
      syncCaseToVault(activeCase).catch(() => {
        // Server vault sync is best-effort background persistence
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [activeCase]);

  // Hydrate persistent server workspace state & archive on initial load
  useEffect(() => {
    fetchWorkspaceStateApi()
      .then((state) => {
        const serverCases = (state.cases || []).map((c) => normalizeInvestigationCase(c));
        if (!serverCases.length) return;
        setCases((prev) => {
          const isPristineStarter =
            prev.length === 1 &&
            prev[0].id === 'case_handover_preset' &&
            (prev[0].version || 1) === 1 &&
            prev[0].audit.length <= 6 &&
            !serverCases.some((sc) => sc.id === 'case_handover_preset');
          if (isPristineStarter) {
            return serverCases;
          }
          const byId = new Map<string, InvestigationCase>();
          for (const lc of prev) byId.set(lc.id, normalizeInvestigationCase(lc));
          for (const sc of serverCases) {
            const existing = byId.get(sc.id);
            if (!existing) {
              byId.set(sc.id, sc);
            } else {
              const existingVer = existing.version || 1;
              const serverVer = sc.version || 1;
              const existingTime = new Date(existing.updatedAt || 0).getTime();
              const serverTime = new Date(sc.updatedAt || 0).getTime();
              if (
                serverVer > existingVer ||
                (serverVer === existingVer && serverTime >= existingTime)
              ) {
                byId.set(sc.id, sc);
              }
            }
          }
          return Array.from(byId.values());
        });

        if (state.activeCaseId === null) {
          setActiveId(null);
        } else if (serverCases.some((sc) => sc.id === state.activeCaseId)) {
          setActiveId(state.activeCaseId);
        }
      })
      .catch(() => {
        // Server offline fallback
      });
    fetchAiRouterStatus()
      .then((snap) => setAiRouterSnapshot(snap))
      .catch(() => {});
    void runElapsedGapCatchUp().then((evoState) => {
      if (evoState.userProfile.autoConfigureEnabled && evoState.userProfile.preferredOS !== 'unified') {
        setPrefs((prev) =>
          prev.activeOS === 'unified'
            ? { ...prev, activeOS: evoState.userProfile.preferredOS }
            : prev
        );
      }
    });
    const stopTicker = startClientIdleEvolutionTicker();
    return () => stopTicker();
  }, []);

  const refreshAiRouterSnapshot = () => {
    fetchAiRouterStatus()
      .then((snap) => setAiRouterSnapshot(snap))
      .catch(() => {});
  };

  const updateCaseById = (caseId: string, updater: (c: InvestigationCase) => InvestigationCase) => {
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const next = updater(c);
        return { ...next, updatedAt: new Date().toISOString() };
      })
    );
  };

  const updateActiveCase = (updater: (c: InvestigationCase) => InvestigationCase) => {
    if (!activeCase) return;
    const targetId = activeCase.id;
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== targetId) return c;
        const next = updater(c);
        return { ...next, updatedAt: new Date().toISOString() };
      })
    );
  };

  const handleStartOrchestration = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isOrchestrating) return;

    setErrorBanner(null);
    setLastArchivedTitle(null);
    orchestrationPauseRef.current = false;
    orchestrationCancelRef.current = false;
    orchestrationAbortRef.current?.abort();
    const controller = new AbortController();
    orchestrationAbortRef.current = controller;

    // Preserve any populated unrelated investigation or start fresh from Clean Slate
    let targetCase = activeCase;
    const hasUnrelatedContent =
      !targetCase ||
      targetCase.docs.length > 0 ||
      Boolean(targetCase.orchestration && norm(targetCase.orchestration.originalQuestion) !== norm(question));

    if (!targetCase || hasUnrelatedContent) {
      const fresh = createIsolatedCleanCase(
        question.length > 58 ? question.slice(0, 55).trim() + '...' : question,
        question
      );
      setCases((prev) => [fresh, ...prev]);
      setActiveId(fresh.id);
      setTab('overview');
      targetCase = fresh;
      void verifiedSaveCaseApi({
        caseData: fresh,
        action: 'created',
        summary: `Initialized isolated investigation for "${question.slice(0, 80)}"`,
        setActiveCaseId: fresh.id,
      }).catch(() => {});
    }

    setIsOrchestrating(true);
    void recordUserLearningSignal('topic', question.slice(0, 80));
    const controls = {
      isPaused: () => orchestrationPauseRef.current,
      isCancelled: () => orchestrationCancelRef.current,
      signal: controller.signal,
      onProgressCase: updateCaseById,
    };

    try {
      const plannedCase = await startPreliminaryOrchestration(question, targetCase, controls);
      refreshAiRouterSnapshot();
      await executeOrchestrationLoop(plannedCase, controls);
      refreshAiRouterSnapshot();
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorBanner(err?.message || 'Multi-system orchestration failed.');
      }
    } finally {
      setIsOrchestrating(false);
    }
  };

  const handlePauseOrchestration = () => {
    orchestrationPauseRef.current = true;
  };

  const handleResumeOrchestration = async () => {
    if (isOrchestrating || !activeCase?.orchestration) return;
    setErrorBanner(null);
    orchestrationPauseRef.current = false;
    orchestrationCancelRef.current = false;
    orchestrationAbortRef.current?.abort();
    const controller = new AbortController();
    orchestrationAbortRef.current = controller;
    setIsOrchestrating(true);

    const controls = {
      isPaused: () => orchestrationPauseRef.current,
      isCancelled: () => orchestrationCancelRef.current,
      signal: controller.signal,
      onProgressCase: updateCaseById,
    };

    try {
      await executeOrchestrationLoop(activeCase, controls);
      refreshAiRouterSnapshot();
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorBanner(err?.message || 'Could not resume orchestration.');
      }
    } finally {
      setIsOrchestrating(false);
    }
  };

  const handleCancelOrchestration = () => {
    orchestrationCancelRef.current = true;
    orchestrationAbortRef.current?.abort();
    setIsOrchestrating(false);
  };

  const appendAudit = (c: InvestigationCase, message: string): InvestigationCase => ({
    ...c,
    updatedAt: new Date().toISOString(),
    audit: [{ at: new Date().toISOString(), s: message }, ...c.audit].slice(0, 500),
  });

  const handleCreateCase = (title: string, question = '') => {
    const created = createIsolatedCleanCase(title, question);
    setCases((prev) => [created, ...prev]);
    setActiveId(created.id);
    setLastArchivedTitle(null);
    setErrorBanner(null);
    setTab('overview');
    void verifiedSaveCaseApi({
      caseData: created,
      action: 'created',
      summary: `Created isolated investigation "${created.title}"`,
      setActiveCaseId: created.id,
    }).catch(() => {});
  };

  const handleLoadHandoverPreset = () => {
    const preset = createHandoverPresetCase();
    setCases((prev) => [preset, ...prev]);
    setActiveId(preset.id);
    setLastArchivedTitle(null);
    setTab('overview');
    void verifiedSaveCaseApi({
      caseData: preset,
      action: 'created',
      summary: `Loaded sample handover dossier "${preset.title}"`,
      setActiveCaseId: preset.id,
    }).catch(() => {});
  };

  const handleRequestClearActive = () => {
    if (!activeCase) return;
    setClearArchiveError(null);
    setClearModalOpen(true);
  };

  const handleConfirmClearActive = async () => {
    if (!activeCase || isArchivingClear) return;
    orchestrationCancelRef.current = true;
    orchestrationAbortRef.current?.abort();
    setIsOrchestrating(false);

    setIsArchivingClear(true);
    setClearArchiveError(null);
    try {
      const res = await verifiedSaveCaseApi({
        caseData: activeCase,
        targetStatus: 'ARCHIVED',
        action: 'archived',
        summary: `Verified & archived "${activeCase.title}" before clearing active workspace.`,
        createBackup: true,
        clearActiveWorkspace: true,
      });
      if (!res?.verified || !res?.caseData) {
        throw new Error('Archive verification did not confirm persistence. Active workspace retained.');
      }
      const archivedCase = normalizeInvestigationCase(res.caseData);
      setCases((prev) => prev.map((c) => (c.id === archivedCase.id ? archivedCase : c)));
      setActiveId(null);
      setLastArchivedTitle(archivedCase.title);
      setErrorBanner(null);
      setClearModalOpen(false);
      setTab('overview');
    } catch (err: any) {
      setClearArchiveError(
        err?.message || 'Save verification failed. Active investigation was NOT cleared.'
      );
    } finally {
      setIsArchivingClear(false);
    }
  };

  const handleSelectOrReopenCase = async (caseId: string) => {
    const target = cases.find((c) => c.id === caseId);
    if (!target) return;
    setErrorBanner(null);
    setLastArchivedTitle(null);

    if (isArchivedStatus(target.status)) {
      try {
        const res = await verifiedSaveCaseApi({
          caseData: target,
          targetStatus: 'REOPENED',
          action: 'reopened',
          summary: `Reopened "${target.title}" from Permanent Archive into active workspace.`,
          createBackup: true,
          setActiveCaseId: target.id,
        });
        const reopened = normalizeInvestigationCase(res.caseData);
        setCases((prev) => prev.map((c) => (c.id === reopened.id ? reopened : c)));
        setActiveId(reopened.id);
        setTab('overview');
        return;
      } catch (err: any) {
        setErrorBanner(err?.message || 'Failed to persist reopened state to server archive.');
      }
    } else {
      void setWorkspaceActiveCaseApi(target.id).catch(() => {});
    }

    setActiveId(target.id);
    setTab('overview');
  };

  const handleChangeCaseStatus = async (
    caseId: string,
    targetStatus: InvestigationStatus,
    summary?: string
  ) => {
    const target = cases.find((c) => c.id === caseId);
    if (!target) return;

    const actionMap: Record<
      InvestigationStatus,
      'saved' | 'paused' | 'archived' | 'completed' | 'reopened'
    > = {
      ACTIVE: 'saved',
      PAUSED: 'paused',
      ARCHIVED: 'archived',
      COMPLETED: 'completed',
      REOPENED: 'reopened',
    };

    const clearingActive = caseId === activeId && isArchivedStatus(targetStatus);
    try {
      const res = await verifiedSaveCaseApi({
        caseData: target,
        targetStatus,
        action: actionMap[targetStatus],
        summary: summary || `Status changed to ${statusLabel(targetStatus)}.`,
        createBackup: isArchivedStatus(targetStatus),
        clearActiveWorkspace: clearingActive,
        setActiveCaseId: targetStatus === 'REOPENED' ? target.id : undefined,
      });
      const updated = normalizeInvestigationCase(res.caseData);
      setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      if (clearingActive) {
        setActiveId(null);
        setLastArchivedTitle(updated.title);
      } else if (targetStatus === 'REOPENED') {
        setActiveId(updated.id);
      }
    } catch (err: any) {
      setErrorBanner(err?.message || `Failed to mark case ${targetStatus}.`);
    }
  };

  const handleRenameCaseById = async (caseId: string, newTitle: string) => {
    const clean = newTitle.trim();
    if (!clean) return;
    const target = cases.find((c) => c.id === caseId);
    if (!target) return;
    const updated = appendAudit({ ...target, title: clean }, `Renamed investigation to "${clean}"`);
    setCases((prev) => prev.map((c) => (c.id === caseId ? updated : c)));
    try {
      const res = await verifiedSaveCaseApi({
        caseData: updated,
        action: 'saved',
        summary: `Renamed investigation to "${clean}"`,
      });
      setCases((prev) =>
        prev.map((c) => (c.id === caseId ? normalizeInvestigationCase(res.caseData) : c))
      );
    } catch {
      // Best-effort sync
    }
  };

  const handleUpdateCaseMetadata = async (
    caseId: string,
    patch: Partial<
      Pick<
        InvestigationCase,
        'userNotes' | 'folder' | 'description' | 'domainClassifications' | 'tags'
      >
    >
  ) => {
    const target = cases.find((c) => c.id === caseId);
    if (!target) return;
    const updated = appendAudit(
      { ...target, ...patch },
      'Updated investigation archive metadata/notes'
    );
    setCases((prev) => prev.map((c) => (c.id === caseId ? updated : c)));
    try {
      const res = await verifiedSaveCaseApi({
        caseData: updated,
        action: 'saved',
        summary: 'Saved archive notes, folder, and domain classifications',
      });
      setCases((prev) =>
        prev.map((c) => (c.id === caseId ? normalizeInvestigationCase(res.caseData) : c))
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Failed to save archive metadata.');
    }
  };

  const handleRestoreRecoveredCase = (recovered: InvestigationCase) => {
    const normalized = normalizeInvestigationCase(recovered);
    setCases((prev) => {
      const exists = prev.some((c) => c.id === normalized.id);
      return exists
        ? prev.map((c) => (c.id === normalized.id ? normalized : c))
        : [normalized, ...prev];
    });
  };

  const handlePermanentDeleteCase = async (caseId: string) => {
    try {
      await removeCaseFromVault(caseId, true);
      setCases((prev) => prev.filter((c) => c.id !== caseId));
      if (activeId === caseId) {
        setActiveId(null);
        await setWorkspaceActiveCaseApi(null).catch(() => {});
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Permanent deletion failed.');
      throw err;
    }
  };

  const handleRunAutomatedIngestion = async (query: string, adapters: string[]) => {
    if (!activeCase || !query.trim()) return;
    setIsIngesting(true);
    setErrorBanner(null);
    try {
      const existingKeys = activeCase.docs.map((d) => d.pubKey || computePubKey(d));
      const res = await runAutomatedIngestionApi({
        query,
        scope: activeCase.scope,
        caseId: activeCase.id,
        adapters,
        existingDocKeys: existingKeys,
      });

      updateActiveCase((c) => {
        const existingIds = new Set(c.docs.map((d) => d.id));
        const newDocs = res.docs.filter((d) => !existingIds.has(d.id));
        const next: InvestigationCase = {
          ...c,
          question: c.question || query,
          docs: [...newDocs, ...c.docs],
          searches: [
            {
              id: uid(),
              q: query,
              adapters: res.adaptersRun,
              status:
                res.errors.length === 0
                  ? 'completed'
                  : res.dedupedCount > 0
                  ? 'partial'
                  : 'failed',
              count: res.retrievedCount,
              dedupedCount: newDocs.length,
              errors: res.errors,
              at: new Date().toISOString(),
            },
            ...c.searches,
          ],
          ingestionSchedule: c.ingestionSchedule
            ? { ...c.ingestionSchedule, lastRunAt: new Date().toISOString(), adapters }
            : undefined,
        };
        return appendAudit(
          next,
          `FORAGER ingestion stored ${newDocs.length} new source(s) across ${res.adaptersRun.join(', ')}`
        );
      });

      if (res.errors.length > 0 && res.docs.length === 0) {
        setErrorBanner(res.errors.join(' · '));
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Automated ingestion failed.');
    } finally {
      setIsIngesting(false);
    }
  };

  useEffect(() => {
    const currentCase = activeCase;
    const sched = currentCase?.ingestionSchedule;
    if (!currentCase || !sched?.enabled || !currentCase.question.trim()) return;
    const ms = Math.max(5, sched.intervalMinutes || 60) * 60_000;
    const timer = setInterval(() => {
      if (!isIngesting) {
        handleRunAutomatedIngestion(
          currentCase.question,
          sched.adapters || ['impartial_news', 'academic', 'primary_records']
        );
      }
    }, ms);
    return () => clearInterval(timer);
  }, [
    activeCase?.id,
    activeCase?.ingestionSchedule?.enabled,
    activeCase?.ingestionSchedule?.intervalMinutes,
    activeCase?.question,
    isIngesting,
  ]);

  const handleIngestUrl = async (url: string, title?: string, provider?: string) => {
    setErrorBanner(null);
    const { doc } = await ingestUrlApi({ url, title, provider });
    updateActiveCase((c) => {
      if (c.docs.some((d) => d.id === doc.id || d.pubKey === doc.pubKey)) {
        return appendAudit(c, `Skipped duplicate URL source: ${doc.url}`);
      }
      return appendAudit(
        { ...c, docs: [doc, ...c.docs] },
        `Ingested external URL source: ${doc.title}`
      );
    });
  };

  const handleAddManualDoc = (input: {
    title: string;
    url: string;
    provider: string;
    date: string;
    category: SourceCategory;
    text: string;
  }) => {
    const doc: SourceDoc = {
      id: 'man_' + uid(),
      title: input.title,
      url: input.url,
      provider: input.provider,
      root: input.provider,
      date: input.date,
      category: input.category,
      ret: input.text.length > 400 ? 'full' : 'snippet',
      text: input.text,
      pubKey: computePubKey({
        url: input.url,
        title: input.title,
        date: input.date,
      }),
      ingestedAt: new Date().toISOString(),
      extracted: false,
    };
    updateActiveCase((c) =>
      appendAudit({ ...c, docs: [doc, ...c.docs] }, `Added manual document: ${doc.title}`)
    );
  };

  const applyExtractionToCase = (
    c: InvestigationCase,
    doc: SourceDoc,
    res: Awaited<ReturnType<typeof extractDocumentApi>>
  ): InvestigationCase => {
    const entities = [...c.entities];
    const ensureEntity = (name: string, type: Entity['type'] = 'other'): string => {
      const n = norm(name);
      const found = entities.find(
        (x) => norm(x.name) === n || x.aliases.some((a) => norm(a) === n)
      );
      if (found) {
        if (!found.docs.includes(doc.id)) found.docs.push(doc.id);
        return found.id;
      }
      const created: Entity = {
        id: n,
        name: name.trim(),
        type,
        aliases: [],
        docs: [doc.id],
      };
      entities.push(created);
      return created.id;
    };

    for (const ent of res.entities) {
      if (!ent.name) continue;
      const eid = ensureEntity(ent.name, ent.type);
      const target = entities.find((x) => x.id === eid);
      if (target && Array.isArray(ent.aliases)) {
        for (const a of ent.aliases) {
          if (norm(doc.text).includes(norm(a)) && !target.aliases.includes(a)) {
            target.aliases.push(a);
          }
        }
      }
    }

    const edges = [...c.edges];
    const now = new Date().toISOString();

    for (const cand of res.edges) {
      const fromId = ensureEntity(cand.from);
      const toId = ensureEntity(cand.to);
      const key = `${fromId}|${cand.relation}|${toId}`;
      let existing = edges.find((e) => e.id === key);
      if (!existing) {
        existing = {
          id: key,
          from: fromId,
          to: toId,
          rel: cand.relation as RelationshipType,
          st: 'proposed',
          conf: Math.max(0, Math.min(1, Number(cand.confidence) || 0)),
          evidenceLevel: (Math.max(1, Math.min(7, cand.evidenceLevel || 1)) as
            | 1
            | 2
            | 3
            | 4
            | 5
            | 6
            | 7),
          src: [],
          contra: [],
          primaryReviewed: doc.category === 'primary_record',
          ver: [],
        };
        edges.push(existing);
      }

      if (!existing.src.some((s) => s.doc === doc.id)) {
        existing.src.push({
          doc: doc.id,
          title: doc.title,
          url: doc.url,
          publisher: doc.provider || doc.root || 'Unknown',
          doi: doc.doi,
          pubKey: doc.pubKey || computePubKey(doc),
          ret: doc.ret,
          quote: cand.quote,
          text: doc.text,
          date: doc.date || '',
        });
      }
      existing.conf = Math.max(existing.conf, Math.min(1, Number(cand.confidence) || 0));
      existing.ver.push({
        at: now,
        action: 'automated extraction (quote-verified)',
        grade: computeGrade(existing),
      });
    }

    const docs = c.docs.map((d) =>
      d.id === doc.id ? { ...d, extracted: true, toneProfile: res.toneProfile } : d
    );

    const nextAudit = [...c.audit];
    for (const reason of res.rejectedReasons) {
      nextAudit.unshift({ at: now, s: reason });
    }
    nextAudit.unshift({
      at: now,
      s: `Analyzed "${doc.title}" (${res.edges.length} verified claims, tone: ${res.toneProfile.tone})`,
    });

    return {
      ...c,
      docs,
      entities,
      edges,
      audit: nextAudit.slice(0, 500),
    };
  };

  const handleExtractDoc = async (doc: SourceDoc) => {
    setExtractingDocId(doc.id);
    setErrorBanner(null);
    try {
      const res = await extractDocumentApi(doc);
      updateActiveCase((c) => applyExtractionToCase(c, doc, res));
    } catch (err: any) {
      setErrorBanner(err?.message || 'Document analysis failed.');
    } finally {
      setExtractingDocId(null);
    }
  };

  const handleExtractAllPending = async () => {
    if (!activeCase) return;
    const pending = activeCase.docs.filter((d) => !d.extracted);
    if (!pending.length) return;
    setIsExtractingBatch(true);
    setErrorBanner(null);
    try {
      for (const doc of pending) {
        setExtractingDocId(doc.id);
        const res = await extractDocumentApi(doc);
        updateActiveCase((c) => applyExtractionToCase(c, doc, res));
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Batch analysis stopped due to an error.');
    } finally {
      setExtractingDocId(null);
      setIsExtractingBatch(false);
    }
  };

  const handleRunCorpusAnalysis = async () => {
    if (!activeCase) return;
    setIsAnalyzingCorpus(true);
    setErrorBanner(null);
    try {
      const { analysis } = await analyzeCorpusApi(activeCase);
      updateActiveCase((c) => {
        const clusterMap = new Map<string, string>();
        for (const cl of analysis.clusters) {
          for (const did of cl.docIds) {
            clusterMap.set(did, cl.id);
          }
        }
        const docs = c.docs.map((d) => ({
          ...d,
          clusterId: clusterMap.get(d.id) || d.clusterId,
        }));
        return appendAudit(
          { ...c, docs, corpusAnalysis: analysis },
          `Computed ${analysis.clusters.length} narrative cluster(s) and ${analysis.omissionMatrix.length} omission baseline(s)`
        );
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Narrative & omission analysis failed.');
    } finally {
      setIsAnalyzingCorpus(false);
    }
  };

  const handleRunStatisticalNlp = async () => {
    if (!activeCase) return;
    setIsAnalyzingCorpus(true);
    setErrorBanner(null);
    try {
      const { analysis } = await runStatisticalNlpApi(activeCase);
      updateActiveCase((c) => {
        const clusterMap = new Map<string, string>();
        for (const cl of analysis.clusters) {
          for (const did of cl.docIds) {
            clusterMap.set(did, cl.id);
          }
        }
        const docs = c.docs.map((d) => ({
          ...d,
          clusterId: clusterMap.get(d.id) || d.clusterId,
        }));
        return appendAudit(
          { ...c, docs, corpusAnalysis: analysis },
          `Computational NLP grouped ${analysis.docCount} source(s) into ${analysis.clusters.length} narrative cluster(s)`
        );
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Statistical NLP analysis failed.');
    } finally {
      setIsAnalyzingCorpus(false);
    }
  };

  const handleGenerateReport = async () => {
    if (!activeCase) return;
    setIsGeneratingReport(true);
    setErrorBanner(null);
    try {
      const { report } = await generateReportApi(activeCase);
      updateActiveCase((c) =>
        appendAudit(
          { ...c, structuredReport: report },
          `Synthesized unbiased investigative report (${report.verdictLabel})`
        )
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Report synthesis failed.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleCritiqueReport = async () => {
    if (!activeCase) return;
    setIsCritiquing(true);
    setErrorBanner(null);
    try {
      const { critique } = await critiqueReportApi(activeCase);
      updateActiveCase((c) =>
        appendAudit(
          { ...c, critique },
          `Adversarial critique completed (${critique.issues.length} issue(s) flagged)`
        )
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Critique failed.');
    } finally {
      setIsCritiquing(false);
    }
  };

  const handleMapGlobalInterests = async () => {
    if (!activeCase) return;
    setIsMappingGlobe(true);
    setErrorBanner(null);
    try {
      const { globalInterests } = await mapGlobalInterestsApi(activeCase);
      updateActiveCase((c) =>
        appendAudit(
          { ...c, globalInterests },
          `Mapped ${globalInterests.regions.length} operating region(s) and ${globalInterests.connections.length} cross-regional link(s)`
        )
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Global interest mapping failed.');
    } finally {
      setIsMappingGlobe(false);
    }
  };

  const handleAddRegionalInterest = (region: Omit<RegionalInterest, 'id'>) => {
    const newRegion: RegionalInterest = {
      ...region,
      id: 'reg_' + uid(),
    };
    updateActiveCase((c) => {
      const prev = c.globalInterests || {
        generatedAt: new Date().toISOString(),
        summary: 'Investigator-mapped global operating regions and interests.',
        regions: [],
        connections: [],
      };
      return appendAudit(
        {
          ...c,
          globalInterests: {
            ...prev,
            regions: [newRegion, ...prev.regions],
          },
        },
        `Pinned regional interest in ${newRegion.regionName}: ${newRegion.interestTitle}`
      );
    });
  };

  const handleRemoveRegionalInterest = (regionId: string) => {
    updateActiveCase((c) => {
      if (!c.globalInterests) return c;
      return appendAudit(
        {
          ...c,
          globalInterests: {
            ...c.globalInterests,
            regions: c.globalInterests.regions.filter((r) => r.id !== regionId),
            connections: c.globalInterests.connections.filter(
              (conn) => conn.fromRegionId !== regionId && conn.toRegionId !== regionId
            ),
          },
        },
        `Removed regional interest pin ${regionId}`
      );
    });
  };

  const handleAddEntity = (name: string, type: Entity['type']) => {
    const id = norm(name);
    if (!id) return;
    updateActiveCase((c) => {
      if (c.entities.some((e) => e.id === id)) return c;
      const next: InvestigationCase = {
        ...c,
        entities: [...c.entities, { id, name, type, aliases: [], docs: [] }],
      };
      return appendAudit(next, `Added entity: ${name}`);
    });
  };

  const handleAddEdge = (
    from: string,
    rel: RelationshipType,
    to: string,
    level: 1 | 2 | 3 | 4 | 5 | 6 | 7
  ) => {
    updateActiveCase((c) => {
      const entities = [...c.entities];
      const ensure = (name: string): string => {
        const id = norm(name);
        if (!entities.some((e) => e.id === id)) {
          entities.push({ id, name, type: 'other', aliases: [], docs: [] });
        }
        return id;
      };
      const f = ensure(from);
      const t = ensure(to);
      const key = `${f}|${rel}|${to ? t : ''}`;
      if (c.edges.some((e) => e.id === key)) return c;
      const newEdge: Edge = {
        id: key,
        from: f,
        to: t,
        rel,
        st: 'proposed',
        conf: 0,
        evidenceLevel: level,
        src: [],
        contra: [],
        primaryReviewed: false,
        ver: [{ at: new Date().toISOString(), action: 'manual proposal', grade: 1 }],
      };
      return appendAudit(
        { ...c, entities, edges: [newEdge, ...c.edges] },
        `Proposed relationship: ${from} ${rel} ${to}`
      );
    });
  };

  const handleTogglePrimaryReviewed = (edgeId: string) => {
    updateActiveCase((c) => {
      const edges = c.edges.map((e) => {
        if (e.id !== edgeId) return e;
        const updated = { ...e, primaryReviewed: !e.primaryReviewed };
        updated.ver = [
          ...updated.ver,
          {
            at: new Date().toISOString(),
            action: 'primary review toggled',
            grade: computeGrade(updated),
          },
        ];
        return updated;
      });
      return { ...c, edges };
    });
  };

  const handleSetEdgeStatus = (
    edgeId: string,
    status: 'approved' | 'rejected'
  ): string | null => {
    if (!activeCase) return null;
    const target = activeCase.edges.find((e) => e.id === edgeId);
    if (!target) return null;
    if (status === 'approved') {
      if (target.src.length === 0) {
        return 'Cannot approve a relationship without at least one verified supporting source.';
      }
      if (target.contra.some((c) => c.status === 'unreviewed')) {
        return 'Cannot approve while unreviewed counter-evidence remains. Adjudicate all counter-records first.';
      }
    }
    updateActiveCase((c) => {
      const edges = c.edges.map((e) =>
        e.id === edgeId ? { ...e, st: status } : e
      );
      return appendAudit(
        { ...c, edges },
        `Relationship ${edgeId} marked ${status}`
      );
    });
    return null;
  };

  const handleAddSourceOrCounter = (
    edgeId: string,
    isCounter: boolean,
    payload: {
      title: string;
      url: string;
      publisher: string;
      doi: string;
      date: string;
      ret: RetrievalDepth;
      quote: string;
      text: string;
      kind?: CounterEvidenceKind;
    }
  ): string | null => {
    const pubKey = computePubKey({
      doi: payload.doi,
      url: payload.url,
      title: payload.title,
      date: payload.date,
    });
    updateActiveCase((c) => {
      const edges = c.edges.map((e) => {
        if (e.id !== edgeId) return e;
        if (isCounter) {
          const updated: Edge = {
            ...e,
            st: 'contested',
            contra: [
              ...e.contra,
              {
                id: 'ce_' + uid(),
                title: payload.title,
                url: payload.url,
                publisher: payload.publisher,
                doi: payload.doi,
                date: payload.date,
                ret: payload.ret,
                quote: payload.quote,
                text: payload.text,
                pubKey,
                kind: payload.kind || 'incompatible_fact',
                status: 'unreviewed',
                reviewNote: '',
              },
            ],
          };
          updated.ver = [
            ...updated.ver,
            {
              at: new Date().toISOString(),
              action: 'counter-evidence attached',
              grade: computeGrade(updated),
            },
          ];
          return updated;
        }
        const updated: Edge = {
          ...e,
          src: [
            ...e.src,
            {
              id: 'ss_' + uid(),
              title: payload.title,
              url: payload.url,
              publisher: payload.publisher,
              doi: payload.doi,
              date: payload.date,
              ret: payload.ret,
              quote: payload.quote,
              text: payload.text,
              pubKey,
            },
          ],
        };
        updated.ver = [
          ...updated.ver,
          {
            at: new Date().toISOString(),
            action: 'supporting source attached',
            grade: computeGrade(updated),
          },
        ];
        return updated;
      });
      return appendAudit(
        { ...c, edges },
        isCounter
          ? `Attached counter-evidence to ${edgeId}`
          : `Attached supporting source to ${edgeId}`
      );
    });
    return null;
  };

  const handleAdjudicateCounter = (
    edgeId: string,
    counterIdx: number,
    status: CounterEvidenceStatus,
    reviewNote: string
  ) => {
    updateActiveCase((c) => {
      const edges = c.edges.map((e) => {
        if (e.id !== edgeId) return e;
        const contra = e.contra.map((item, idx) =>
          idx === counterIdx ? { ...item, status, reviewNote } : item
        );
        const updated: Edge = { ...e, contra };
        updated.ver = [
          ...updated.ver,
          {
            at: new Date().toISOString(),
            action: `counter-evidence adjudicated: ${status}`,
            grade: computeGrade(updated),
          },
        ];
        return updated;
      });
      return appendAudit(
        { ...c, edges },
        `Adjudicated counter-evidence on ${edgeId} as ${status}`
      );
    });
  };

  const handleImportBackup = (data: any) => {
    if (!data || typeof data !== 'object') return;
    const importedCases: InvestigationCase[] =
      Array.isArray(data.cases) && data.cases.length
        ? data.cases.map((raw: any) =>
            normalizeInvestigationCase({
              ...createBlankCase(raw.title || 'Imported Investigation'),
              ...raw,
              id: raw.id || 'imp_' + uid(),
              edges: (raw.edges || []).map((e: any) => ({
                evidenceLevel: 2,
                ...e,
              })),
            })
          )
        : [
            normalizeInvestigationCase({
              ...createBlankCase(data.caseTitle || data.title || 'Imported Investigation'),
              question: data.question || '',
              scope: data.scope || '',
              docs: data.docs || [],
              entities: data.entities || [],
              edges: (data.edges || []).map((e: any) => ({
                evidenceLevel: 2,
                ...e,
              })),
              searches: data.searches || [],
              audit: data.audit || [],
              report: data.report || '',
              events: data.events || [],
              squeeze: data.squeeze || [],
              killConditions: data.killConditions || [],
              orchestration: data.orchestration ?? null,
            }),
          ];

    setCases((prev) => {
      const byId = new Map(prev.map((c) => [c.id, c]));
      for (const imp of importedCases) {
        byId.set(imp.id, imp);
        void syncCaseToVault(imp).catch(() => {});
      }
      return Array.from(byId.values());
    });
    const nextActiveId =
      data.activeCaseId === null ? null : importedCases[0]?.id || null;
    setActiveId(nextActiveId);
    void setWorkspaceActiveCaseApi(nextActiveId).catch(() => {});
    setTab('overview');
  };

  const inspectorMetrics = useMemo(() => {
    if (!activeCase) {
      return { unreviewedContra: 0, pendingDocs: 0, approvedEdges: 0 };
    }
    const unreviewedContra = activeCase.edges.reduce(
      (sum, e) => sum + e.contra.filter((c) => c.status === 'unreviewed').length,
      0
    );
    const pendingDocs = activeCase.docs.filter((d) => !d.extracted).length;
    const approvedEdges = activeCase.edges.filter((e) => e.st === 'approved').length;
    return { unreviewedContra, pendingDocs, approvedEdges };
  }, [activeCase]);

  const currentOsMeta = OS_SWITCHER.find((o) => o.id === prefs.activeOS) || OS_SWITCHER[0];

  const renderSidebarGroups = (isMobile = false) =>
    NAV_GROUPS.map((group) => {
      const items =
        prefs.experienceMode === 'complete' || isMobile
          ? group.items
          : group.items.filter((i) => i.starter);
      if (items.length === 0) return null;
      return (
        <div key={group.title}>
          <div className="px-3 pb-1.5 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
            {group.title}
          </div>
          <div className="space-y-0.5">
            {items.map((item) => {
              const Icon = item.icon;
              const active = canonicalTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => handleNavigate(item.key)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 lg:py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[44px] lg:min-h-0 ${
                    active
                      ? 'bg-[#2962FF]/10 text-[#2962FF] dark:bg-[#2962FF]/20 dark:text-[#60A5FA] font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39]/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#2962FF] dark:text-[#60A5FA]' : 'text-slate-400 dark:text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {active && <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />}
                </button>
              );
            })}
          </div>
        </div>
      );
    });

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#131722] text-[#0F172A] dark:text-[#D1D4DC] relative">
      <DispersedParticlesBackdrop />
      <ScavengerEntrance
        open={showEntrance}
        brandName={prefs.customBrandName || 'SCAVENGER'}
        crestLetter={prefs.customBrandName === 'CORVUS' ? 'C' : 'P'}
        onComplete={() => {
          setShowEntrance(false);
          try {
            sessionStorage.setItem('scavenger_entrance_seen', 'true');
          } catch {}
        }}
      />
      <LiveUpdateIndicator
        isIngesting={isIngesting && !liveDismissed}
        activityLabel="FORAGER active web intelligence scavenging & source verification..."
        progressPercent={isIngesting ? 68 : 0}
        etaSeconds={14}
        onDismiss={() => setLiveDismissed(true)}
      />

      {/* Strict 3-Zone Top Header Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 lg:px-6 bg-[#FFFFFF]/95 dark:bg-[#1E222D]/95 backdrop-blur border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setMobileSheetOpen((v) => !v)}
            aria-label="Open all SCAVENGER tools and operating systems"
            className="lg:hidden p-2 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            {mobileSheetOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('overview');
            }}
            className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {prefs.customBrandName || 'SCAVENGER'}
          </a>
        </div>

        {/* Zone 2: Concise Case Context Breadcrumb */}
        <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0 truncate">
          <span className="whitespace-nowrap">Dossiers</span>
          <span aria-hidden="true">/</span>
          <span className="truncate font-medium text-slate-800 dark:text-slate-200 max-w-md">
            {activeCase
              ? `${activeCase.title} · ${statusLabel(activeCase.status)}`
              : 'Clean Slate Workspace'}
          </span>
        </div>

        {/* Zone 3: Private Creator Briefing (creator mode only) + Archive + Theme Toggle + Single Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isCreatorMode && (
            <button
              onClick={() => setCreatorModalOpen(true)}
              title="Creator & Lead Engineer Capability Dossier"
              aria-label="Creator Briefing"
              className="p-2 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors"
            >
              <UserCheck className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCommandQuery('');
              setCommandOpen(true);
            }}
            title="Quick-Find Command Palette (Cmd+K / Ctrl+K)"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors whitespace-nowrap shrink-0"
          >
            <Command className="w-3.5 h-3.5 text-[#2962FF]" />
            <span>Quick Find</span>
            <kbd className="text-[10px] font-mono-tabular opacity-70">⌘K</kbd>
          </button>
          <button
            onClick={() => handleNavigate('archive')}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Archive</span>
            <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
              ({archivedCasesCount})
            </span>
          </button>
          <button
            onClick={() => setDarkMode((d) => !d)}
            aria-label="Toggle color theme"
            className="p-2 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            disabled={isIngesting || !activeCase || !activeCase.question.trim()}
            onClick={() =>
              activeCase &&
              handleRunAutomatedIngestion(
                activeCase.question,
                activeCase.ingestionSchedule?.adapters || [
                  'impartial_news',
                  'academic',
                  'primary_records',
                ]
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-[#1E53E5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            {isIngesting ? 'Ingesting...' : 'Run Ingestion'}
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-w-0 relative">
        {/* Desktop Collapsible & Resizable Left Sidebar */}
        {!prefs.sidebarCollapsed && (
          <aside
            style={{ width: prefs.sidebarWidth }}
            className="hidden lg:flex flex-col shrink-0 bg-[#FFFFFF] dark:bg-[#1E222D] border-r border-[#E2E8F0] dark:border-[#2A2E39] relative"
          >
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              <div className="flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Workspace Mode
                </span>
                <button
                  onClick={() =>
                    updatePrefs((p) => ({
                      ...p,
                      experienceMode: p.experienceMode === 'guided' ? 'complete' : 'guided',
                    }))
                  }
                  className="text-[11px] font-semibold text-[#2962FF] dark:text-[#60A5FA] hover:underline"
                >
                  {prefs.experienceMode === 'guided' ? 'Starter · Guided' : 'Complete · All'}
                </button>
              </div>

              <nav className="space-y-5" aria-label="Investigation sections">
                {renderSidebarGroups(false)}
              </nav>

              {prefs.experienceMode === 'guided' && (
                <button
                  onClick={() => updatePrefs((p) => ({ ...p, experienceMode: 'complete' }))}
                  className="w-full px-3 py-2 text-xs font-medium border border-dashed border-[#E2E8F0] dark:border-[#2A2E39] rounded-md text-slate-600 dark:text-slate-300 hover:border-[#2962FF] hover:text-[#2962FF] transition-colors flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Expand All 14 Engines
                </button>
              )}

              <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#2A2E39] space-y-2.5 text-xs text-slate-500 dark:text-slate-400 px-2">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('scav-open-tour'))}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#2A2E39] flex items-center justify-center gap-1.5"
                >
                  <Compass className="w-3.5 h-3.5 text-[#2962FF]" />
                  14-Tool Interactive Tour
                </button>
                <PWAInstallButton />
              </div>
            </div>

            {/* Desktop Horizontal Resize Handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize navigation rail"
              onMouseDown={startResizeSidebar}
              title="Drag to resize navigation rail"
              className="hidden lg:block absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-[#2962FF]/40 transition-colors"
            />
          </aside>
        )}

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 p-4 sm:p-5 lg:p-7 pb-24 lg:pb-10">
          <div className="max-w-[1280px] mx-auto space-y-5">
            {/* Mobile APK-Aligned 4-Card OS Switcher + Mode Meta + Color-Coded Sub-Nav */}
            <div className="space-y-2.5">
              {/* Row 1: 4-Card Operating System Grid matching APK .ap-switch */}
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-[#FFFFFF] dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl"
                role="tablist"
                aria-label="Operating system switcher"
              >
                {OS_SWITCHER.filter((o) => o.id !== 'unified').map((os) => {
                  const active =
                    prefs.activeOS === os.id ||
                    (prefs.activeOS === 'unified' && os.id === 'scav' && canonicalTab === 'overview');
                  return (
                    <button
                      key={os.id}
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        updatePrefs((p) => ({ ...p, activeOS: os.id }));
                        void recordUserLearningSignal('os', os.id);
                        handleNavigate(os.targetTab);
                      }}
                      title={os.summary}
                      className={`min-h-[48px] px-2.5 py-2 rounded-lg text-center border transition-colors whitespace-nowrap shrink-0 flex flex-col items-center justify-center leading-tight ${
                        active
                          ? os.accentBg
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#2A2E39] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="text-xs font-bold">{os.label}</span>
                      <span className="text-[10px] font-medium opacity-85">{os.subtitle}</span>
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Mode Meta Strip (Crest + Brand/Complexity + Sidebar/Inspector/Unified controls) */}
              {(() => {
                const crest =
                  prefs.interfaceCrests?.[canonicalTab] ||
                  DEFAULT_INTERFACE_CRESTS[canonicalTab] ||
                  DEFAULT_INTERFACE_CRESTS.overview;
                return (
                  <div className="px-3 py-2 bg-[#FFFFFF] dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        onClick={() =>
                          updatePrefs((p) => ({ ...p, sidebarCollapsed: !p.sidebarCollapsed }))
                        }
                        title={
                          prefs.sidebarCollapsed
                            ? 'Expand navigation rail'
                            : 'Collapse navigation rail'
                        }
                        aria-label={
                          prefs.sidebarCollapsed
                            ? 'Expand navigation rail'
                            : 'Collapse navigation rail'
                        }
                        className="hidden lg:inline-flex p-1.5 rounded border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39] shrink-0"
                      >
                        {prefs.sidebarCollapsed ? (
                          <PanelLeftOpen className="w-4 h-4" />
                        ) : (
                          <PanelLeftClose className="w-4 h-4" />
                        )}
                      </button>

                      <InterfaceCrestCanvas
                        interfaceId={canonicalTab}
                        letter={crest.letter}
                        accent={crest.accent}
                        motif={crest.motif}
                        behavior={prefs.crestBehavior || 'coalesce-disintegrate'}
                      />
                      <div className="min-w-0">
                        <div className="text-slate-900 dark:text-slate-100 font-semibold truncate">
                          {prefs.customBrandName || 'SCAVENGER'} ·{' '}
                          {prefs.experienceMode === 'guided' ? 'Starter' : 'Complete'}
                          <span className="font-normal text-slate-500 dark:text-slate-400 ml-1.5 font-mono-tabular text-[11px]">
                            {activeCase
                              ? `· ${activeCase.docs.length} sources · ${activeCase.entities.length} entities · ${activeCase.edges.length} edges`
                              : `· Clean Slate · ${cases.length} saved dossier(s)`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {crest.motif}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap ml-auto">
                      <button
                        onClick={() => {
                          updatePrefs((p) => ({ ...p, activeOS: 'unified' }));
                          handleNavigate('overview');
                        }}
                        className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                          prefs.activeOS === 'unified' && canonicalTab === 'overview'
                            ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF] dark:text-[#60A5FA]'
                            : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39]'
                        }`}
                      >
                        Unified Desk
                      </button>

                      <div className="hidden sm:flex items-center border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md p-0.5 text-[11px]">
                        <button
                          onClick={() => updatePrefs((p) => ({ ...p, experienceMode: 'guided' }))}
                          className={`px-2.5 py-1 rounded font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            prefs.experienceMode === 'guided'
                              ? 'bg-[#2962FF] text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Starter · Guided
                        </button>
                        <button
                          onClick={() => updatePrefs((p) => ({ ...p, experienceMode: 'complete' }))}
                          className={`px-2.5 py-1 rounded font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            prefs.experienceMode === 'complete'
                              ? 'bg-[#2962FF] text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Complete · All Engines
                        </button>
                      </div>

                      <button
                        onClick={() => updatePrefs((p) => ({ ...p, inspectorOpen: !p.inspectorOpen }))}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                          prefs.inspectorOpen
                            ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF] dark:text-[#60A5FA]'
                            : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39]'
                        }`}
                      >
                        {prefs.inspectorOpen ? (
                          <PanelRightClose className="w-3.5 h-3.5" />
                        ) : (
                          <PanelRightOpen className="w-3.5 h-3.5" />
                        )}
                        <span>Inspector</span>
                        {inspectorMetrics.unreviewedContra > 0 && (
                          <span className="font-mono-tabular text-amber-600 dark:text-amber-400">
                            · {inspectorMetrics.unreviewedContra}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Row 3: Contextual Horizontal Sub-Nav mirroring APK .ap-subnav */}
              <div
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
                role="navigation"
                aria-label={`${currentOsMeta.label} sections`}
              >
                {(prefs.experienceMode === 'complete'
                  ? currentOsMeta.subTabs
                  : currentOsMeta.subTabs.filter((st) => st.starter !== false)
                ).map((st) => {
                  const isActive = canonicalTab === st.key;
                  return (
                    <button
                      key={st.key}
                      onClick={() => handleNavigate(st.key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? currentOsMeta.accentBg
                          : 'bg-[#FFFFFF] dark:bg-[#1E222D] border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeCase && (
              <TutorialBanner
                currentTab={canonicalTab}
                activeCase={activeCase}
                casesCount={cases.length}
                isIngesting={isIngesting}
                isExtractingBatch={isExtractingBatch}
                isAnalyzingCorpus={isAnalyzingCorpus}
                isGeneratingReport={isGeneratingReport}
                isCritiquing={isCritiquing}
                onNavigate={handleNavigate}
                onCreateCase={(title) => handleCreateCase(title)}
                onUpdateQuestionScope={(question, scope) =>
                  updateActiveCase((c) =>
                    appendAudit({ ...c, question, scope }, 'Updated research question and scope')
                  )
                }
                onRunAutomatedIngestion={handleRunAutomatedIngestion}
                onExtractAllPending={handleExtractAllPending}
                onRunCorpusAnalysis={handleRunCorpusAnalysis}
                onGenerateReport={handleGenerateReport}
                onCritiqueReport={handleCritiqueReport}
                onAddEvent={(ev) =>
                  updateActiveCase((c) =>
                    appendAudit(
                      {
                        ...c,
                        events: [
                          ...c.events,
                          { ...ev, id: 'ev_' + uid(), createdAt: new Date().toISOString() },
                        ],
                      },
                      `Added timeline event: ${ev.title}`
                    )
                  )
                }
                onAddKillCondition={(cond) =>
                  updateActiveCase((c) =>
                    appendAudit(
                      { ...c, killConditions: [...c.killConditions, cond] },
                      'Added falsification kill condition'
                    )
                  )
                }
              />
            )}

            {errorBanner && (
              <div className="p-3.5 border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 rounded-lg flex items-start justify-between gap-3 text-xs text-red-800 dark:text-red-300">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorBanner}</span>
                </div>
                <button
                  onClick={() => setErrorBanner(null)}
                  className="font-semibold hover:underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {canonicalTab === 'archive' && (
              <ArchiveTab
                cases={cases}
                activeCaseId={activeId}
                onCreateBlank={handleCreateCase}
                onSelectOrReopenCase={handleSelectOrReopenCase}
                onChangeCaseStatus={handleChangeCaseStatus}
                onClearActiveWorkspace={handleRequestClearActive}
                onRenameCaseById={handleRenameCaseById}
                onUpdateCaseMetadata={handleUpdateCaseMetadata}
                onRestoreRecoveredCase={handleRestoreRecoveredCase}
                onPermanentDeleteCase={handlePermanentDeleteCase}
              />
            )}

            {canonicalTab !== 'archive' &&
              !activeCase &&
              !['upgrades', 'qr_distribution', 'apk', 'audit', 'ascent_hub'].includes(canonicalTab) && (
                <CleanSlateWorkspace
                  cases={cases}
                  lastArchivedTitle={lastArchivedTitle}
                  onStartBlankInvestigation={(title, question) =>
                    handleCreateCase(title, question)
                  }
                  onStartAndOrchestrate={handleStartOrchestration}
                  onOpenArchive={() => handleNavigate('archive')}
                  onResumeCase={handleSelectOrReopenCase}
                  onLoadHandoverPreset={handleLoadHandoverPreset}
                />
              )}

            {canonicalTab === 'ascent_hub' && (
              <AscentEcosystemHub
                activeCase={activeCase}
                allCases={cases}
                onNavigateScavenger={handleNavigate}
                onRequestClearActive={handleRequestClearActive}
              />
            )}

            {canonicalTab === 'overview' && activeCase && (
              <OverviewTab
                activeCase={activeCase}
                cases={cases}
                prefs={prefs}
                isIngesting={isIngesting}
                isExtractingBatch={isExtractingBatch}
                isOrchestrating={isOrchestrating}
                onUpdatePrefs={updatePrefs}
                onSelectCase={(id) => void handleSelectOrReopenCase(id)}
                onCreateCase={(title) => handleCreateCase(title)}
                onRenameCase={(title) =>
                  updateActiveCase((c) => appendAudit({ ...c, title }, `Renamed case to "${title}"`))
                }
                onRequestClearActive={handleRequestClearActive}
                onChangeCaseStatus={handleChangeCaseStatus}
                onLoadHandoverPreset={handleLoadHandoverPreset}
                onUpdateQuestionScope={(question, scope) =>
                  updateActiveCase((c) =>
                    appendAudit({ ...c, question, scope }, 'Updated research question and scope')
                  )
                }
                onRunAutomatedIngestion={handleRunAutomatedIngestion}
                onExtractAllPending={handleExtractAllPending}
                onStartOrchestration={handleStartOrchestration}
                onPauseOrchestration={handlePauseOrchestration}
                onResumeOrchestration={handleResumeOrchestration}
                onCancelOrchestration={handleCancelOrchestration}
                onNavigate={handleNavigate}
                onUpdateCase={updateActiveCase}
                aiRouterSnapshot={aiRouterSnapshot}
                onAiRouterSnapshotChange={setAiRouterSnapshot}
              />
            )}

            {canonicalTab === 'sources' && activeCase && (
              <SourcesTab
                activeCase={activeCase}
                isIngesting={isIngesting}
                extractingDocId={extractingDocId}
                isExtractingBatch={isExtractingBatch}
                onRunAutomatedIngestion={handleRunAutomatedIngestion}
                onIngestUrl={handleIngestUrl}
                onAddManualDoc={handleAddManualDoc}
                onExtractDoc={handleExtractDoc}
                onExtractAllPending={handleExtractAllPending}
                onDeleteDoc={(docId) =>
                  updateActiveCase((c) =>
                    appendAudit(
                      { ...c, docs: c.docs.filter((d) => d.id !== docId) },
                      `Removed source document ${docId}`
                    )
                  )
                }
                onToggleSchedule={(enabled, intervalMinutes) =>
                  updateActiveCase((c) => ({
                    ...c,
                    ingestionSchedule: {
                      enabled,
                      intervalMinutes,
                      adapters: c.ingestionSchedule?.adapters || [
                        'impartial_news',
                        'academic',
                        'primary_records',
                      ],
                    },
                  }))
                }
              />
            )}

            {canonicalTab === 'narrative' && activeCase && (
              <NarrativeOmissionTab
                activeCase={activeCase}
                isAnalyzingCorpus={isAnalyzingCorpus}
                onRunCorpusAnalysis={handleRunCorpusAnalysis}
                onRunStatisticalNlp={handleRunStatisticalNlp}
              />
            )}

            {canonicalTab === 'evidence' && activeCase && (
              <EvidenceTab
                activeCase={activeCase}
                onAddEntity={handleAddEntity}
                onAddEdge={handleAddEdge}
                onTogglePrimaryReviewed={handleTogglePrimaryReviewed}
                onSetEdgeStatus={handleSetEdgeStatus}
                onAddSourceOrCounter={handleAddSourceOrCounter}
                onAdjudicateCounter={handleAdjudicateCounter}
              />
            )}

            {canonicalTab === 'globe' && activeCase && (
              <Suspense
                fallback={
                  <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    Loading interactive 3D globe...
                  </div>
                }
              >
                <GlobalInterestsTab
                  activeCase={activeCase}
                  isMappingGlobe={isMappingGlobe}
                  onMapGlobalInterests={handleMapGlobalInterests}
                  onAddRegionalInterest={handleAddRegionalInterest}
                  onRemoveRegionalInterest={handleRemoveRegionalInterest}
                />
              </Suspense>
            )}

            {canonicalTab === 'chronology' && activeCase && (
              <ChronologySqueezeTab
                activeCase={activeCase}
                onAddEvent={(ev: Omit<TimelineEvent, 'id' | 'createdAt'>) =>
                  updateActiveCase((c) =>
                    appendAudit(
                      {
                        ...c,
                        events: [
                          ...c.events,
                          { ...ev, id: 'ev_' + uid(), createdAt: new Date().toISOString() },
                        ],
                      },
                      `Added timeline event: ${ev.title}`
                    )
                  )
                }
                onAddSqueeze={(sq: Omit<SqueezeTrace, 'id' | 'createdAt'>) =>
                  updateActiveCase((c) =>
                    appendAudit(
                      {
                        ...c,
                        squeeze: [
                          ...c.squeeze,
                          { ...sq, id: 'sq_' + uid(), createdAt: new Date().toISOString() },
                        ],
                      },
                      `Saved Squeeze Through trace for ${sq.bill}`
                    )
                  )
                }
                onUpdatePanoptic={(panoptic) =>
                  updateActiveCase((c) =>
                    appendAudit({ ...c, panoptic }, 'Updated PANOPTIC 14-stage dossier')
                  )
                }
              />
            )}

            {canonicalTab === 'report' && activeCase && (
              <ReportTab
                activeCase={activeCase}
                isGeneratingReport={isGeneratingReport}
                isCritiquing={isCritiquing}
                onGenerateReport={handleGenerateReport}
                onCritiqueReport={handleCritiqueReport}
                onSaveWorkingNotes={(report) =>
                  updateActiveCase((c) =>
                    appendAudit({ ...c, report }, 'Saved working investigative conclusion')
                  )
                }
                onAddKillCondition={(cond) =>
                  updateActiveCase((c) =>
                    appendAudit(
                      { ...c, killConditions: [...c.killConditions, cond] },
                      'Added falsification kill condition'
                    )
                  )
                }
                onRemoveKillCondition={(idx) =>
                  updateActiveCase((c) => ({
                    ...c,
                    killConditions: c.killConditions.filter((_, i) => i !== idx),
                  }))
                }
              />
            )}

            {canonicalTab === 'audit' && (
              <AuditSchemaTab
                activeCase={activeCase || placeholderCleanCase}
                allCases={cases}
                onImportBackup={handleImportBackup}
              />
            )}

            {canonicalTab === 'upgrades' && (
              <UpgradeDiagnosticsTab
                activeCase={activeCase || placeholderCleanCase}
                onIngestPackDocs={(docs, sourceName) =>
                  updateActiveCase((c) => {
                    const existingIds = new Set(c.docs.map((d) => d.pubKey || d.id));
                    const fresh = docs.filter((d) => !existingIds.has(d.pubKey || d.id));
                    return appendAudit(
                      { ...c, docs: [...fresh, ...c.docs] },
                      `JSON Connector "${sourceName}" ingested ${fresh.length} source(s)`
                    );
                  })
                }
                onApplyTemplatePrompt={(title, prompt) => {
                  if (!activeCase) {
                    handleCreateCase(title, prompt);
                    return;
                  }
                  updateActiveCase((c) =>
                    appendAudit(
                      { ...c, title: c.title || title, question: prompt },
                      `Applied JSON template "${title}"`
                    )
                  );
                }}
                onApplyUiCustomizer={(custom) =>
                  updatePrefs((p) => ({
                    ...p,
                    customBrandName: custom.appTitle ?? p.customBrandName,
                    customSubtitle: custom.subtitle ?? p.customSubtitle,
                    customCoachTip: custom.coachTip ?? p.customCoachTip,
                    crestBehavior: custom.crestBehavior ?? p.crestBehavior,
                    interfaceCrests: custom.interfaceCrests ?? p.interfaceCrests,
                  }))
                }
                onRecordAuditNote={(note) =>
                  updateActiveCase((c) => appendAudit(c, note))
                }
                onNavigate={handleNavigate}
                onOpenCreatorBriefing={() => {
                  try {
                    localStorage.setItem('scavenger_creator_mode', '1');
                  } catch {}
                  setIsCreatorMode(true);
                  setCreatorModalOpen(true);
                }}
              />
            )}

            {canonicalTab === 'qr_distribution' && (
              <QrDistributionTab
                onNavigate={handleNavigate}
                onRecordAuditNote={(note) =>
                  updateActiveCase((c) => appendAudit(c, note))
                }
              />
            )}

            {canonicalTab === 'apk' && (
              <HtmlToApkBuilderTab
                onNavigate={handleNavigate}
                activeCase={activeCase || placeholderCleanCase}
                installedPacks={installedPacks}
                isHeroMinimized={installedPacks.some(
                  (p) =>
                    p.enabled !== false &&
                    p.type === 'ui-customizer' &&
                    (p.data?.heroMin === true || p.data?.defaultMinimized === true)
                )}
                onApplyPack={(pack) => {
                  if (pack.type === 'ui-customizer') {
                    updatePrefs((p) => ({
                      ...p,
                      customBrandName: pack.data?.appTitle ?? p.customBrandName,
                      customSubtitle: pack.data?.subtitle ?? p.customSubtitle,
                      customCoachTip: pack.data?.coachTip ?? p.customCoachTip,
                      crestBehavior: pack.data?.crestBehavior ?? p.crestBehavior,
                      interfaceCrests: pack.data?.interfaceCrests ?? p.interfaceCrests,
                    }));
                  }
                }}
                onRecordAuditNote={(note) =>
                  updateActiveCase((c) => appendAudit(c, note))
                }
              />
            )}
            {canonicalTab === 'wit' && activeCase && (
              <WitEngineTab
                activeCase={activeCase}
                onUpdateCase={updateActiveCase}
                onNavigate={handleNavigate}
              />
            )}
            {canonicalTab === 'picture_finder' && activeCase && (
              <PictureFinderTab
                activeCase={activeCase}
                onUpdateCase={updateActiveCase}
                onNavigate={handleNavigate}
              />
            )}
            {canonicalTab === 'photo_studio' && (
              <PhotoStudioTab
                activeCase={activeCase || placeholderCleanCase}
                onUpdateCase={updateActiveCase}
              />
            )}
            {canonicalTab === 'audio' && activeCase && (
              <AudioIntelligenceTab
                activeCase={activeCase}
                onUpdateCase={updateActiveCase}
                onNavigate={handleNavigate}
              />
            )}
            {canonicalTab === 'adre' && (
              <AdreWorkspaceTab
                activeCase={activeCase || placeholderCleanCase}
                onUpdateCase={updateActiveCase}
              />
            )}
          </div>
        </main>

        {/* Context-Sensitive Collapsible & Resizable Right Case Inspector */}
        {prefs.inspectorOpen && (
          <aside
            style={{ width: prefs.inspectorWidth }}
            className="hidden xl:flex flex-col shrink-0 bg-[#FFFFFF] dark:bg-[#1E222D] border-l border-[#E2E8F0] dark:border-[#2A2E39] relative"
          >
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize inspector panel"
              onMouseDown={startResizeInspector}
              title="Drag to resize Case Inspector"
              className="absolute top-0 left-0 w-1 h-full cursor-col-resize hover:bg-[#2962FF]/40 transition-colors"
            />
            <div className="p-4 border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <Compass className="w-4 h-4 text-[#2962FF]" />
                <span>Context Inspector</span>
              </div>
              <button
                onClick={() => updatePrefs((p) => ({ ...p, inspectorOpen: false }))}
                aria-label="Close inspector"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto text-xs flex-1">
              <div className="space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                  Active Engine Context
                </div>
                <div className="p-3 rounded-md bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {currentOsMeta.label} OS
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    {currentOsMeta.summary}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                  {activeCase ? 'Verification Queue' : 'Workspace Status'}
                </div>
                {activeCase ? (
                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md">
                    <div className="p-2.5 flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">Pending extraction</span>
                      <span className="font-mono-tabular font-semibold">{inspectorMetrics.pendingDocs}</span>
                    </div>
                    <div className="p-2.5 flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">Approved claims</span>
                      <span className="font-mono-tabular font-semibold text-emerald-600 dark:text-emerald-400">
                        {inspectorMetrics.approvedEdges}/{activeCase.edges.length}
                      </span>
                    </div>
                    <div className="p-2.5 flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">Unreviewed counter-records</span>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          inspectorMetrics.unreviewedContra > 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {inspectorMetrics.unreviewedContra}
                      </span>
                    </div>
                    <div className="p-2.5 flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">Kill conditions</span>
                      <span className="font-mono-tabular font-semibold">
                        {activeCase.killConditions.length}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-2">
                    <div className="font-medium text-slate-900 dark:text-white">
                      Clean Slate Ready
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                      No active dossier loaded. Previous investigations remain safely stored in the Permanent Archive ({archivedCasesCount} archived).
                    </p>
                    <button
                      onClick={() => handleNavigate('archive')}
                      className="w-full py-1.5 px-2.5 text-xs font-semibold rounded border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF]"
                    >
                      Open Investigation Archive
                    </button>
                  </div>
                )}
              </div>

              {activeCase && (
                <button
                  type="button"
                  onClick={handleRequestClearActive}
                  className="w-full py-2 px-3 border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 font-semibold rounded-md hover:border-[#2962FF] hover:text-[#2962FF] flex items-center justify-center gap-1.5"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>CLEAR ACTIVE INVESTIGATION</span>
                </button>
              )}

              {activeCase && inspectorMetrics.pendingDocs > 0 && (
                <button
                  disabled={isExtractingBatch}
                  onClick={handleExtractAllPending}
                  className="w-full py-2 px-3 bg-[#2962FF] text-white font-semibold rounded-md hover:bg-[#1E53E5] disabled:opacity-50"
                >
                  {isExtractingBatch
                    ? 'Extracting...'
                    : `Extract ${inspectorMetrics.pendingDocs} Pending Source(s)`}
                </button>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                  Quick Visualisations
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => handleNavigate('evidence')}
                    className="p-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded text-left hover:border-[#2962FF]"
                  >
                    Relationship Graph
                  </button>
                  <button
                    onClick={() => handleNavigate('globe')}
                    className="p-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded text-left hover:border-[#2962FF]"
                  >
                    3D Global Map
                  </button>
                  <button
                    onClick={() => handleNavigate('chronology')}
                    className="p-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded text-left hover:border-[#2962FF]"
                  >
                    Timeline & Squeeze
                  </button>
                  <button
                    onClick={() => handleNavigate('qr_distribution')}
                    className="p-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded text-left hover:border-[#2962FF]"
                  >
                    Regenerative QR
                  </button>
                </div>
              </div>

              {prefs.customCoachTip && (
                <div className="p-3 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] text-[11px] text-slate-600 dark:text-slate-300">
                  <strong className="block text-slate-900 dark:text-white mb-0.5">
                    Custom Guidance Note
                  </strong>
                  {prefs.customCoachTip}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Slide-Up Full Ecosystem Drawer (Android-Friendly Thumb Sheet) */}
      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex flex-col justify-end bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FFFFFF] dark:bg-[#1E222D] border-t border-[#E2E8F0] dark:border-[#2A2E39] rounded-t-2xl max-h-[82vh] overflow-y-auto p-4 pb-8 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  SCAVENGER Ecosystem
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Three operating systems · FORAGER · Specialist Engines
                </div>
              </div>
              <button
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close drawer"
                className="p-2 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg p-1 text-xs">
              <button
                onClick={() => updatePrefs((p) => ({ ...p, experienceMode: 'guided' }))}
                className={`flex-1 py-2 rounded-md font-semibold ${
                  prefs.experienceMode === 'guided'
                    ? 'bg-[#2962FF] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Starter · Guided
              </button>
              <button
                onClick={() => updatePrefs((p) => ({ ...p, experienceMode: 'complete' }))}
                className={`flex-1 py-2 rounded-md font-semibold ${
                  prefs.experienceMode === 'complete'
                    ? 'bg-[#2962FF] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Complete · All Tools
              </button>
            </div>

            <div className="space-y-4">{renderSidebarGroups(true)}</div>

            <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#2A2E39]">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}

      {/* Mobile-First 5-Section Bottom Hub Navigation matching Mobile APK #tabs */}
      <nav
        aria-label="Mobile thumb navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#FFFFFF]/95 dark:bg-[#1E222D]/95 backdrop-blur border-t border-[#E2E8F0] dark:border-[#2A2E39] grid grid-cols-5"
      >
        <button
          onClick={() => handleNavigate('overview')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium min-h-[44px] ${
            canonicalTab === 'overview'
              ? `${currentOsMeta.accentText} font-semibold`
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Workspace</span>
        </button>
        <button
          onClick={() => handleNavigate('sources')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium min-h-[44px] ${
            canonicalTab === 'sources' || canonicalTab === 'evidence'
              ? `${currentOsMeta.accentText} font-semibold`
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <FileSearch className="w-4 h-4" />
          <span>Investigate</span>
        </button>
        <button
          onClick={() => handleNavigate('narrative')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium min-h-[44px] ${
            canonicalTab === 'narrative' || canonicalTab === 'wit' || canonicalTab === 'audio'
              ? `${currentOsMeta.accentText} font-semibold`
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Intelligence</span>
        </button>
        <button
          onClick={() => handleNavigate('globe')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium min-h-[44px] ${
            canonicalTab === 'globe' || canonicalTab === 'chronology' || canonicalTab === 'report'
              ? `${currentOsMeta.accentText} font-semibold`
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Visualise</span>
        </button>
        <button
          onClick={() => setMobileSheetOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium min-h-[44px] ${
            mobileSheetOpen || canonicalTab === 'apk' || canonicalTab === 'upgrades' || canonicalTab === 'qr_distribution'
              ? `${currentOsMeta.accentText} font-semibold`
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      <FloatingPromptBar
        currentTab={canonicalTab}
        onNavigate={handleNavigate}
        onAskOrchestrate={handleStartOrchestration}
        onOpenCreatorBriefing={() => {
          try {
            localStorage.setItem('scavenger_creator_mode', '1');
          } catch {}
          setIsCreatorMode(true);
          setCreatorModalOpen(true);
        }}
      />
      <CreatorCapabilityBriefingModal
        isOpen={creatorModalOpen}
        onClose={() => setCreatorModalOpen(false)}
        installedPacks={installedPacks}
        activeCase={activeCase || placeholderCleanCase}
      />
      {activeCase && (
        <ClearInvestigationModal
          open={clearModalOpen}
          activeCase={activeCase}
          isArchiving={isArchivingClear}
          archiveError={clearArchiveError}
          onCancel={() => {
            if (!isArchivingClear) {
              setClearModalOpen(false);
              setClearArchiveError(null);
            }
          }}
          onConfirmClearAndArchive={handleConfirmClearActive}
        />
      )}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setCommandOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl shadow-xl overflow-hidden"
          >
            <div className="p-3 border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center gap-2.5">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                autoFocus
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder="Jump to workspace tab, Photo Studio, ADRE, Cross-Domain, or action..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="text-xs px-2 py-1 rounded border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-500"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#2A2E39] text-xs">
              {NAV_GROUPS.flatMap((g) =>
                g.items.map((item) => ({
                  id: item.key,
                  title: item.label,
                  meta: `${g.title} · ${item.osTag}`,
                  run: () => handleNavigate(item.key),
                }))
              )
                .concat([
                  {
                    id: 'action-theme' as any,
                    title: darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode',
                    meta: 'Workspace Action',
                    run: () => setDarkMode((d) => !d),
                  },
                  ...(activeCase
                    ? [
                        {
                          id: 'action-clear' as any,
                          title: 'Clear & Archive Active Investigation',
                          meta: 'Lifecycle Action',
                          run: () => handleRequestClearActive(),
                        },
                      ]
                    : []),
                ])
                .filter((cmd) => {
                  const q = commandQuery.trim().toLowerCase();
                  if (!q) return true;
                  return cmd.title.toLowerCase().includes(q) || cmd.meta.toLowerCase().includes(q);
                })
                .map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => {
                      cmd.run();
                      setCommandOpen(false);
                    }}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-[#131722]"
                  >
                    <span className="font-medium text-slate-900 dark:text-slate-100">{cmd.title}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">{cmd.meta}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
