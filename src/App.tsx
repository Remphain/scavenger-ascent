import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BookOpen,
  ClipboardCheck,
  Command,
  Compass,
  Menu,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Share2,
  Sun,
  User,
  UserCheck,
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
  UserProfile,
  WorkflowKind,
} from './types/investigation.ts';
import {
  canMarkClaimSupported,
  computeGrade,
  computePubKey,
  findQuotePageNumber,
  isSafeHttpUrl,
  norm,
  uid,
} from './lib/scav.ts';
import {
  compactCasesForLocalStorage,
  rehydrateCasesFromIndexedDB,
} from './lib/scavFullTextStore.ts';
import {
  computeWorkspaceCounts,
  createIsolatedCleanCase,
  isArchivedStatus,
  normalizeInvestigationCase,
  statusLabel,
} from './lib/caseLifecycle.ts';
import {
  detectSqueezeThroughTriggers,
  runSqueezeThroughInvestigation,
} from './lib/squeezeThroughEngine.ts';
import { parseStructuredInvestigationPrompt } from './lib/investigationPrep.ts';
import {
  createBlankCase,
  createHandoverPresetCase,
} from './presets/handoverPreset.ts';
import {
  analyzeCorpusApi,
  archiveSnapshotApi,
  critiqueReportApi,
  extractDocumentApi,
  fetchAiRouterStatus,
  fetchWorkspaceStateApi,
  generateReportApi,
  getRuntimeMode,
  ingestUrlApi,
  mapGlobalInterestsApi,
  prepareInvestigationApi,
  probeRuntimeMode,
  removeCaseFromVault,
  runAutomatedIngestionApi,
  runStatisticalNlpApi,
  setWorkspaceActiveCaseApi,
  subscribeRuntimeMode,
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
  type ExperienceMode,
  type OperatingSystemView,
  type WorkspacePreferences,
} from './lib/workspacePrefs.ts';
import { classifyUserTask, WORKFLOW_CATALOG } from './lib/taskRouter.ts';
import { OverviewTab } from './components/OverviewTab.tsx';
import { UnifiedHomeScreen } from './components/UnifiedHomeScreen.tsx';
import { ConversationalWorkspace } from './components/ConversationalWorkspace.tsx';
import { SimpleInvestigationView } from './components/SimpleInvestigationView.tsx';
import { ArchiveTab } from './components/ArchiveTab.tsx';
import { CleanSlateWorkspace } from './components/CleanSlateWorkspace.tsx';
import { ClearInvestigationModal } from './components/ClearInvestigationModal.tsx';
import type { AscentSectionKey } from './types/ascent.ts';
import { QuickFindModal } from './components/QuickFindModal.tsx';
import { InteractiveGuideWidget } from './components/InteractiveGuideWidget.tsx';
import { LeftNavigation } from './components/LeftNavigation.tsx';
import { AiRouterPanel } from './components/AiRouterPanel.tsx';
import {
  findActiveSectionAndItem,
  LEFT_NAV_SECTIONS,
  type AdreSubTabKey,
  type LeftNavDestination,
  type UpgradeSubTabKey,
} from './lib/navigation.ts';
import { initLightbox } from './lib/lightbox.ts';
import { SourcesTab } from './components/SourcesTab.tsx';
import { NarrativeOmissionTab } from './components/NarrativeOmissionTab.tsx';
import { EvidenceTab } from './components/EvidenceTab.tsx';
import { ChronologySqueezeTab } from './components/ChronologySqueezeTab.tsx';
import { ReportTab } from './components/ReportTab.tsx';
import { AuditSchemaTab } from './components/AuditSchemaTab.tsx';
import { HtmlToApkBuilderTab } from './components/HtmlToApkBuilderTab.tsx';
import { CreatorCapabilityBriefingModal } from './components/CreatorCapabilityBriefingModal.tsx';
import { PictureFinderTab } from './components/PictureFinderTab.tsx';
import { PhotoStudioTab } from './components/PhotoStudioTab.tsx';
import { AudioIntelligenceTab } from './components/AudioIntelligenceTab.tsx';
import { AdreWorkspaceTab } from './components/AdreWorkspaceTab.tsx';
import { FloatingPromptBar } from './components/FloatingPromptBar.tsx';
import { LiveUpdateIndicator } from './components/LiveUpdateIndicator.tsx';
import { TutorialBanner } from './components/TutorialBanner.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { DispersedParticlesBackdrop, ScavengerEntrance } from './components/ScavengerEntrance.tsx';
import { DEFAULT_INTERFACE_CRESTS, InterfaceCrestCanvas } from './components/InterfaceCrestCanvas.tsx';
import { UpgradeDiagnosticsTab } from './components/UpgradeDiagnosticsTab.tsx';
import { QrDistributionTab } from './components/QrDistributionTab.tsx';
import { ShareModal } from './components/ShareModal.tsx';
import { UserProfileModal } from './components/UserProfileModal.tsx';
import { CheckMyAppModal } from './components/CheckMyAppModal.tsx';
import { FirstUseWelcomeModal, ConnectAiModal, hasAcknowledgedFirstLaunch, setAcknowledgedFirstLaunch } from './components/ConnectAiModal.tsx';
import { AndreGuide } from './components/AndreGuide.tsx';
import { loadUserProfile } from './lib/userProfile.ts';
import { AscentEcosystemHub } from './components/AscentEcosystemHub.tsx';
import { AscentMeshPortalTab } from './components/AscentMeshPortalTab.tsx';
import { NearbyChatTab } from './components/NearbyChatTab.tsx';
import { BusinessRetailIntelligenceTab } from './components/BusinessRetailIntelligenceTab.tsx';
import { TeaRoomTab } from './components/TeaRoomTab.tsx';
import { LibraryTab } from './components/LibraryTab.tsx';
import { installEvoWatcher } from './lib/evoWatcher.ts';
import { installEvoFold } from './lib/evoFold.ts';
import { getInitialOrRepairedPacks, type DeclarativePack } from './lib/declarativePacks.ts';
import {
  recordUserLearningSignal,
  runElapsedGapCatchUp,
  startClientIdleEvolutionTicker,
} from './lib/selfLearningEngine.ts';
import { initHostEventObserver } from './lib/selfImprovementGraph.ts';
import { EcosystemRail } from './components/EcosystemRail.tsx';
import type { Mode3D } from './components/Scavenger3DHub.tsx';
const Scavenger3DHub = lazy(() =>
  import('./components/Scavenger3DHub.tsx').then((m) => ({ default: m.Scavenger3DHub }))
);
import { DetailSheet } from './components/DetailSheet.tsx';
import { ProvenanceGlobeView } from './components/ProvenanceGlobeView.tsx';
import { SpaceTimeView } from './components/SpaceTimeView.tsx';
import {
  EducationHubView,
  type EducationDoorKey,
} from './components/EducationHubView.tsx';
import { SettingsHubView } from './components/SettingsHubView.tsx';
import { KnowledgeMapView } from './components/KnowledgeMapView.tsx';
import {
  loadLearningLedger,
  logDecision,
  type DetailSheetItem,
  type EvidenceGradeLabel,
} from './lib/spine.ts';

const STORAGE_KEY = 'scav_ledger_workspace_v1';
const THEME_KEY = 'scav_ledger_theme';

const QUICK_FIND_NAV_GROUPS = LEFT_NAV_SECTIONS.map((sec) => ({
  title: sec.label,
  items: sec.items.map((it) => ({
    id: it.id,
    key: it.tab,
    label: it.label,
    osTag: sec.label,
    ascentSection: it.ascentSection,
    adreSubTab: it.adreSubTab,
    upgradeSubTab: it.upgradeSubTab,
  })),
}));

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
      { key: 'business_retail', label: 'Business & Retail', starter: true },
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
      { key: 'mesh_portal', label: 'Local Mesh & P2P Portal', starter: true },
      { key: 'nearby_chat', label: 'Nearby Offline Chat', starter: true },
      { key: 'business_retail', label: 'Business & Retail', starter: true },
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
      if (Array.isArray(parsed?.cases)) {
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
    // Fallback to empty clean workspace
  }
  return { cases: [], activeId: null };
}

export default function App() {
  const initial = useRef(loadInitialCases());
  const [cases, setCases] = useState<InvestigationCase[]>(initial.current.cases);
  const [activeId, setActiveId] = useState<string | null>(initial.current.activeId);
  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => loadWorkspacePrefs());
  const [tab, setTab] = useState<TabKey>(() =>
    loadWorkspacePrefs().experienceMode === 'advanced' ? 'overview' : 'home'
  );
  const [visitedTabs, setVisitedTabs] = useState<Set<TabKey>>(
    () => new Set(['home', 'overview'])
  );
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideProgress, setGuideProgress] = useState<string | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile>(() => loadUserProfile());
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [checkAppOpen, setCheckAppOpen] = useState(false);
  const [firstUseOpen, setFirstUseOpen] = useState(() => !hasAcknowledgedFirstLaunch());
  const [connectAiOpen, setConnectAiOpen] = useState(false);
  const [fullViewCaseIds, setFullViewCaseIds] = useState<Record<string, boolean>>({});
  const [runtimeMode, setRuntimeMode] = useState<'server' | 'standalone'>(() => getRuntimeMode());
  const [isProbingMode, setIsProbingMode] = useState(false);
  const [upgradeFocusSubTab, setUpgradeFocusSubTab] = useState<UpgradeSubTabKey | undefined>(
    undefined
  );
  const [ascentFocusSection, setAscentFocusSection] = useState<AscentSectionKey | undefined>(
    undefined
  );
  const [adreSubTab, setAdreSubTab] = useState<AdreSubTabKey>('studio');
  const [educationDoor, setEducationDoor] = useState<EducationDoorKey>('none');
  const [chronologyFocus, setChronologyFocus] = useState<{
    mode?: 'trace' | 'panoptic';
    panStage?: 'decision' | 'report';
  }>({});
  const [isArchivingClear, setIsArchivingClear] = useState(false);
  const [clearArchiveError, setClearArchiveError] = useState<string | null>(null);
  const [lastArchivedTitle, setLastArchivedTitle] = useState<string | null>(null);

  useEffect(() => {
    const handleProfileChange = (e: any) => {
      if (e?.detail) {
        setUserProfile(e.detail);
      } else {
        setUserProfile(loadUserProfile());
      }
    };
    const handleReplayEntrance = () => {
      setShowEntrance(true);
    };
    window.addEventListener('scav-user-profile-changed', handleProfileChange);
    window.addEventListener('scav-replay-entrance', handleReplayEntrance);
    return () => {
      window.removeEventListener('scav-user-profile-changed', handleProfileChange);
      window.removeEventListener('scav-replay-entrance', handleReplayEntrance);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const unsub = subscribeRuntimeMode((m) => {
      if (mounted) setRuntimeMode(m);
    });
    void probeRuntimeMode().then((m) => {
      if (mounted) setRuntimeMode(m);
    });
    const stopObserver = initHostEventObserver();
    const stopEvoWatcher = installEvoWatcher();
    const stopEvoFold = installEvoFold();
    return () => {
      mounted = false;
      unsub();
      stopObserver();
      stopEvoWatcher();
      stopEvoFold();
    };
  }, []);

  const handleReprobeRuntimeMode = async () => {
    setIsProbingMode(true);
    try {
      const m = await probeRuntimeMode(1800);
      setRuntimeMode(m);
    } finally {
      setIsProbingMode(false);
    }
  };

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark') return true;
    if (stored === 'light') return false;
    return true;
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
  const [detailItem, setDetailItem] = useState<DetailSheetItem | null>(null);
  const [focusMode3d, setFocusMode3d] = useState<Mode3D>('network');
  const [educationCount, setEducationCount] = useState<number>(() => {
    try {
      return loadLearningLedger().length;
    } catch {
      return 0;
    }
  });
  const orchestrationPauseRef = useRef(false);
  const orchestrationCancelRef = useRef(false);
  const orchestrationAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isIngesting) setLiveDismissed(false);
  }, [isIngesting]);
  const [showEntrance, setShowEntrance] = useState<boolean>(false);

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
    const cleanupLightbox = initLightbox();
    return cleanupLightbox;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeCase = activeId ? cases.find((c) => c.id === activeId) || null : null;
  const userSelectedOrNavigatedRef = useRef(false);
  const placeholderCleanCase = useMemo(
    () => createIsolatedCleanCase('Clean Slate Workspace', ''),
    []
  );
  const workspaceCounts = useMemo(() => computeWorkspaceCounts(cases), [cases]);
  const archivedCasesCount = workspaceCounts.archivedOrCompleted;
  const canonicalTab = resolveCanonicalTab(tab);
  const currentReviewer = useMemo(
    () =>
      userProfile.firstName?.trim() ||
      userProfile.preferredName?.trim() ||
      userProfile.roleOrCallsign?.trim() ||
      'Lead Investigator',
    [userProfile.firstName, userProfile.preferredName, userProfile.roleOrCallsign]
  );

  const updatePrefs = (updater: (prev: WorkspacePreferences) => WorkspacePreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveWorkspacePrefs(next);
      return next;
    });
  };

  const handleNavigate = (
    next: TabKey,
    opts?: {
      ascentSection?: AscentSectionKey;
      adreSubTab?: AdreSubTabKey;
      upgradeSubTab?: UpgradeSubTabKey;
      educationDoor?: EducationDoorKey;
      mode3d?: Mode3D;
    }
  ) => {
    userSelectedOrNavigatedRef.current = true;
    const resolved = resolveCanonicalTab(next);
    const CASE_REQUIRED_TABS: TabKey[] = [
      'sources',
      'evidence',
      'chronology',
      'narrative',
      'report',
      'picture_finder',
      'audio',
    ];
    if (!activeCase && CASE_REQUIRED_TABS.includes(resolved)) {
      const reusableEmpty = cases.find(
        (c) =>
          c.status === 'ACTIVE' &&
          c.docs.length === 0 &&
          c.entities.length === 0 &&
          c.edges.length === 0 &&
          !c.question.trim() &&
          c.events.length === 0
      );
      if (reusableEmpty) {
        setActiveId(reusableEmpty.id);
        setLastArchivedTitle(null);
        void setWorkspaceActiveCaseApi(reusableEmpty.id).catch(() => {});
      } else {
        const created = createIsolatedCleanCase('New Investigation', '');
        setCases((prev) => [created, ...prev]);
        setActiveId(created.id);
        setLastArchivedTitle(null);
        setErrorBanner(null);
        void verifiedSaveCaseApi({
          caseData: created,
          action: 'created',
          summary: `Opened isolated investigation "${created.title}"`,
          setActiveCaseId: created.id,
        }).catch(() => {});
      }
    }
    if (opts?.ascentSection !== undefined) setAscentFocusSection(opts.ascentSection);
    if (opts?.adreSubTab !== undefined) setAdreSubTab(opts.adreSubTab);
    if (opts?.upgradeSubTab !== undefined) setUpgradeFocusSubTab(opts.upgradeSubTab);
    if (opts?.educationDoor !== undefined) setEducationDoor(opts.educationDoor);
    if (opts?.mode3d !== undefined) setFocusMode3d(opts.mode3d);
    setVisitedTabs((prev) => {
      if (prev.has(resolved)) return prev;
      const nextSet = new Set(prev);
      nextSet.add(resolved);
      return nextSet;
    });
    setTab(resolved);
    setMobileSheetOpen(false);
    void recordUserLearningSignal('tab', resolved);
  };

  const handleSelectLeftDestination = (dest: LeftNavDestination) => {
    handleNavigate(dest.tab, {
      ascentSection: dest.ascentSection,
      adreSubTab: dest.adreSubTab,
      upgradeSubTab: dest.upgradeSubTab,
      educationDoor: dest.educationDoor,
    });
  };

  const handleSaveFlagToEvidence = (payload: {
    statement: string;
    grade: EvidenceGradeLabel;
    reason: string;
  }) => {
    if (!activeCase) {
      logDecision(
        'user',
        'evidence_line',
        `Flag noted without open case (${payload.grade}): ${payload.statement.slice(0, 80)}`
      );
      setErrorBanner(
        'Flag logged in the Decision Log. Open or start an investigation to save flags into Evidence.'
      );
      return;
    }
    const now = new Date().toISOString();
    const status =
      payload.grade === 'disputed'
        ? 'contested'
        : payload.grade === 'supported (multiple roots)'
        ? 'supported'
        : 'active';
    updateActiveCase((c) =>
      appendAudit(
        {
          ...c,
          hypotheses: [
            {
              id: `hyp_${uid()}`,
              title: `Flag: ${payload.statement.slice(0, 56)}${payload.statement.length > 56 ? '…' : ''}`,
              statement: `${payload.statement} — [${payload.grade}] ${payload.reason}`,
              status,
              createdAt: now,
              updatedAt: now,
            },
            ...(c.hypotheses || []),
          ],
        },
        `Saved flag to Evidence (${payload.grade}): ${payload.statement.slice(0, 64)}`
      )
    );
    logDecision(
      'user',
      'evidence_line',
      `Saved flag to Evidence for "${activeCase.title}" (${payload.grade}).`
    );
  };

  const handleOpenInPhotoStudio = (handoff: {
    url: string;
    assetId?: string;
    title?: string;
    prompt?: string;
    sha256?: string;
    origin?: string;
  }) => {
    try {
      sessionStorage.setItem('scavenger_studio_handoff', JSON.stringify(handoff));
      window.dispatchEvent(new CustomEvent('scavenger-studio-handoff', { detail: handoff }));
    } catch {
      // Ignore storage errors
    }
    handleNavigate('photo_studio');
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

  // Sync dark mode and Classic (SCAV 8) visual theme classes on <html>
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

  useEffect(() => {
    const root = document.documentElement;
    if (prefs.visualTheme === 'classic') {
      root.classList.add('theme-classic');
    } else {
      root.classList.remove('theme-classic');
    }
  }, [prefs.visualTheme]);

  useEffect(() => {
    const root = document.documentElement;
    if (prefs.powerSaver) {
      root.classList.add('power-saver');
    } else {
      root.classList.remove('power-saver');
    }
  }, [prefs.powerSaver]);

  // Persist locally (offloading oversized document text into IndexedDB)
  useEffect(() => {
    try {
      const { compactedCases } = compactCasesForLocalStorage(cases);
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ cases: compactedCases, activeId })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [cases, activeId]);

  useEffect(() => {
    let active = true;
    void rehydrateCasesFromIndexedDB(initial.current.cases).then(({ cases: hydrated, hydratedCount }) => {
      if (active && hydratedCount > 0) {
        setCases((prev) => {
          const map = new Map(hydrated.map((c) => [c.id, c]));
          return prev.map((c) => map.get(c.id) || c);
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onBackupRestored = () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { cases?: InvestigationCase[]; activeId?: string | null };
          if (Array.isArray(parsed.cases) && parsed.cases.length > 0) {
            const normalized = parsed.cases.map((c) => normalizeInvestigationCase(c));
            setCases(normalized);
            setActiveId(typeof parsed.activeId === 'string' ? parsed.activeId : parsed.cases[0].id);
            void rehydrateCasesFromIndexedDB(normalized).then(({ cases: hydrated, hydratedCount }) => {
              if (hydratedCount > 0) setCases(hydrated);
            });
          }
        }
      } catch {
        // Ignore parse issues
      }
      setPrefs(loadWorkspacePrefs());
      setUserProfile(loadUserProfile());
    };
    window.addEventListener('scav-full-backup-restored', onBackupRestored);
    return () => window.removeEventListener('scav-full-backup-restored', onBackupRestored);
  }, []);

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

        if (!userSelectedOrNavigatedRef.current) {
          if (state.activeCaseId === null) {
            setActiveId(null);
          } else if (serverCases.some((sc) => sc.id === state.activeCaseId)) {
            setActiveId(state.activeCaseId);
          }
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
      const parsedPrompt = parseStructuredInvestigationPrompt(question);
      const rawTitle = parsedPrompt.extractedTitle || parsedPrompt.primaryQuestion || question;
      const cleanTitle = rawTitle.length > 64 ? rawTitle.slice(0, 61).trim() + '...' : rawTitle;
      const fresh = createIsolatedCleanCase(cleanTitle, question);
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
    window.dispatchEvent(new CustomEvent('scav-prompt-submitted', { detail: { question } }));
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
      const orchestratedCase = await executeOrchestrationLoop(plannedCase, controls);
      refreshAiRouterSnapshot();
      try {
        const prepRes = await prepareInvestigationApi({
          question,
          scope: orchestratedCase.scope,
          investigation: orchestratedCase,
          runIngestion: false,
        });
        updateCaseById(targetCase.id, (prev) => {
          const existingKeys = new Set((prev.proposedRecords || []).map((p) => p.dedupeKey));
          const added = (prepRes.proposedRecords || []).filter((p) => !existingKeys.has(p.dedupeKey));
          return {
            ...prev,
            proposedRecords: [...added, ...(prev.proposedRecords || [])],
            preparation: prepRes.preparation,
          };
        });
      } catch {
        // Non-blocking: orchestration succeeded even if staging enrichment failed
      }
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

  const handleSubmitUnifiedTask = async ({
    prompt,
    attachedDocs,
    explicitWorkflow,
  }: {
    prompt: string;
    attachedDocs: SourceDoc[];
    explicitWorkflow?: WorkflowKind;
  }) => {
    const cleanPrompt = prompt.trim();
    const classification = classifyUserTask(
      cleanPrompt,
      attachedDocs.length,
      0,
      explicitWorkflow
    );
    const workflow = classification.workflow;
    const meta = WORKFLOW_CATALOG[workflow];
    const titleSource =
      cleanPrompt ||
      (attachedDocs[0]?.title ? `Docs: ${attachedDocs[0].title}` : meta.label);
    const cleanTitle =
      titleSource.length > 64 ? titleSource.slice(0, 61).trim() + '...' : titleSource;

    const now = new Date().toISOString();
    const initialUserMsg = {
      id: `msg_${uid()}`,
      role: 'user' as const,
      text:
        cleanPrompt ||
        `Analyze ${attachedDocs.length} attached file(s): ${attachedDocs
          .map((d) => d.title)
          .slice(0, 3)
          .join(', ')}`,
      createdAt: now,
      attachmentNames: attachedDocs.map((d) => d.title),
      attachedDocIds: attachedDocs.map((d) => d.id),
    };
    const initialAssistantMsg = {
      id: `msg_${uid()}`,
      role: 'assistant' as const,
      text:
        prefs.experienceMode === 'guided'
          ? `Selected ${meta.label}. ${classification.rationale}${
              classification.needsClarification && classification.clarifyingQuestion
                ? ` — ${classification.clarifyingQuestion}`
                : ''
            }`
          : `Started ${meta.label}. Verified findings and progress appear below.`,
      createdAt: now,
    };

    const freshBase = createIsolatedCleanCase(cleanTitle, cleanPrompt);
    const fresh: InvestigationCase = {
      ...freshBase,
      workflowKind: workflow,
      workflowRationale: classification.rationale,
      docs: attachedDocs,
      conversation: [initialUserMsg, initialAssistantMsg],
      audit: [
        {
          at: now,
          s: `Started ${meta.label}: ${cleanTitle}${
            attachedDocs.length ? ` (${attachedDocs.length} attached file(s))` : ''
          }`,
        },
        ...freshBase.audit,
      ],
    };

    setCases((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setLastArchivedTitle(null);
    setErrorBanner(null);

    void verifiedSaveCaseApi({
      caseData: fresh,
      action: 'created',
      summary: `Created ${meta.label} workspace "${fresh.title}"`,
      setActiveCaseId: fresh.id,
    }).catch(() => {});

    if (workflow === 'education' && attachedDocs.length === 0) {
      handleNavigate('education');
      return;
    }
    if (workflow === 'business' && attachedDocs.length === 0) {
      handleNavigate('business_retail');
      return;
    }
    if (workflow === 'creation' && attachedDocs.length === 0) {
      handleNavigate('apk');
      return;
    }

    handleNavigate('overview');

    if (attachedDocs.length > 0) {
      setIsExtractingBatch(true);
      try {
        for (const docItem of attachedDocs) {
          setExtractingDocId(docItem.id);
          const res = await extractDocumentApi(docItem);
          updateCaseById(fresh.id, (c) => applyExtractionToCase(c, docItem, res));
        }
      } catch (err: any) {
        setErrorBanner(err?.message || 'Document analysis encountered an error.');
      } finally {
        setExtractingDocId(null);
        setIsExtractingBatch(false);
      }
    }

    if (cleanPrompt && (workflow === 'research' || attachedDocs.length === 0)) {
      setIsOrchestrating(true);
      orchestrationPauseRef.current = false;
      orchestrationCancelRef.current = false;
      orchestrationAbortRef.current?.abort();
      const controller = new AbortController();
      orchestrationAbortRef.current = controller;

      const controls = {
        isPaused: () => orchestrationPauseRef.current,
        isCancelled: () => orchestrationCancelRef.current,
        signal: controller.signal,
        onProgressCase: updateCaseById,
      };
      try {
        const plannedCase = await startPreliminaryOrchestration(cleanPrompt, fresh, controls);
        refreshAiRouterSnapshot();
        await executeOrchestrationLoop(plannedCase, controls);
        refreshAiRouterSnapshot();
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setErrorBanner(err?.message || 'Workflow orchestration encountered an error.');
        }
      } finally {
        setIsOrchestrating(false);
      }
    }
  };

  const syncSqueezeThrough = (c: InvestigationCase): InvestigationCase => {
    const mode = c.squeezeAnalysis?.activation;
    if (mode === 'dismissed') return c;
    const triggered = detectSqueezeThroughTriggers(c).detected;
    if (mode === 'enabled' || triggered) {
      return {
        ...c,
        squeezeAnalysis: runSqueezeThroughInvestigation(c),
      };
    }
    return c;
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
        return syncSqueezeThrough(
          appendAudit(
            next,
            `FORAGER ingestion stored ${newDocs.length} new source(s) across ${res.adaptersRun.join(', ')}`
          )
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

  const handleArchiveDocSnapshot = async (docId: string) => {
    if (!activeCase) return;
    const target = activeCase.docs.find((d) => d.id === docId);
    if (!target || !isSafeHttpUrl(target.url)) return;
    setErrorBanner(null);
    try {
      const snap = await archiveSnapshotApi(target.url);
      if (!snap.archivedSnapshotUrl) {
        setErrorBanner('No live Wayback Machine snapshot could be captured right now.');
        return;
      }
      const capturedAt = snap.archivedAt || new Date().toISOString();
      updateActiveCase((c) =>
        appendAudit(
          {
            ...c,
            docs: c.docs.map((d) =>
              d.id === docId
                ? { ...d, archivedSnapshotUrl: snap.archivedSnapshotUrl, archivedAt: capturedAt }
                : d
            ),
          },
          `Archived Wayback snapshot for "${target.title}": ${snap.archivedSnapshotUrl}`
        )
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Could not archive URL snapshot.');
    }
  };

  // Ingest incoming URL from PWA Share Target, Bookmarklet, or external query params
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      let incomingUrl = params.get('url') || params.get('share_url');
      const incomingText = params.get('text');
      if (!incomingUrl && incomingText) {
        const urlMatch = incomingText.match(/https?:\/\/[^\s]+/);
        if (urlMatch) {
          incomingUrl = urlMatch[0];
        }
      }
      const incomingTitle = params.get('title') || undefined;
      if (incomingUrl && isSafeHttpUrl(incomingUrl)) {
        setTab('sources');
        void handleIngestUrl(incomingUrl, incomingTitle);
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, []);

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
          pageNumber: findQuotePageNumber(doc.text, cand.quote),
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

    return syncSqueezeThrough({
      ...c,
      docs,
      entities,
      edges,
      audit: nextAudit.slice(0, 500),
    });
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
        competingStory: '',
        ver: [{ at: new Date().toISOString(), action: 'manual proposal', grade: 1 }],
      };
      return appendAudit(
        { ...c, entities, edges: [newEdge, ...c.edges] },
        `Proposed relationship: ${from} ${rel} ${to}`
      );
    });
  };

  const handleTogglePrimaryReviewed = (edgeId: string) => {
    const now = new Date().toISOString();
    updateActiveCase((c) => {
      const edges = c.edges.map((e) => {
        if (e.id !== edgeId) return e;
        const updated: Edge = {
          ...e,
          primaryReviewed: !e.primaryReviewed,
          reviewedBy: currentReviewer,
          reviewedAt: now,
        };
        updated.ver = [
          ...updated.ver,
          {
            at: now,
            action: 'primary review toggled',
            grade: computeGrade(updated),
            reviewer: currentReviewer,
          },
        ];
        return updated;
      });
      return { ...c, edges };
    });
  };

  const handleUpdateEdgeCompetingStory = (edgeId: string, competingStory: string) => {
    updateActiveCase((c) => {
      const edges = c.edges.map((e) =>
        e.id === edgeId ? { ...e, competingStory } : e
      );
      return appendAudit(
        { ...c, edges },
        `Updated competing story for ${edgeId}`
      );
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
      const gate = canMarkClaimSupported(target);
      if (!gate.allowed) {
        return gate.reason || 'Cannot approve relationship until all evidence gates pass.';
      }
    }
    const now = new Date().toISOString();
    updateActiveCase((c) => {
      const edges = c.edges.map((e) => {
        if (e.id !== edgeId) return e;
        const updated: Edge = {
          ...e,
          st: status,
          reviewedBy: currentReviewer,
          reviewedAt: now,
        };
        updated.ver = [
          ...updated.ver,
          {
            at: now,
            action: `marked ${status}`,
            grade: computeGrade(updated),
            reviewer: currentReviewer,
          },
        ];
        return updated;
      });
      return appendAudit(
        { ...c, edges },
        `Relationship ${edgeId} marked ${status} by ${currentReviewer}`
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
    const now = new Date().toISOString();
    updateActiveCase((c) => {
      const edges = c.edges.map((e) => {
        if (e.id !== edgeId) return e;
        const contra = e.contra.map((item, idx) =>
          idx === counterIdx ? { ...item, status, reviewNote } : item
        );
        const updated: Edge = {
          ...e,
          contra,
          reviewedBy: currentReviewer,
          reviewedAt: now,
        };
        updated.ver = [
          ...updated.ver,
          {
            at: now,
            action: `counter-evidence adjudicated: ${status}`,
            grade: computeGrade(updated),
            reviewer: currentReviewer,
          },
        ];
        return updated;
      });
      return syncSqueezeThrough(
        appendAudit(
          { ...c, edges },
          `Adjudicated counter-evidence on ${edgeId} as ${status} (${currentReviewer})`
        )
      );
    });
  };

  const handleNormalizeCaseArrays = (): number => {
    let fixedCount = 0;
    const nextCases = cases.map((c) => {
      const missing =
        !Array.isArray(c.docs) ||
        !Array.isArray(c.entities) ||
        !Array.isArray(c.edges) ||
        !Array.isArray(c.events) ||
        !Array.isArray(c.audit);
      if (!missing) return c;
      fixedCount += 1;
      const repaired: InvestigationCase = {
        ...c,
        docs: Array.isArray(c.docs) ? c.docs : [],
        entities: Array.isArray(c.entities) ? c.entities : [],
        edges: Array.isArray(c.edges) ? c.edges : [],
        events: Array.isArray(c.events) ? c.events : [],
        audit: Array.isArray(c.audit) ? c.audit : [],
        squeeze: Array.isArray(c.squeeze) ? c.squeeze : [],
        searches: Array.isArray(c.searches) ? c.searches : [],
        killConditions: Array.isArray(c.killConditions) ? c.killConditions : [],
        hypotheses: Array.isArray(c.hypotheses) ? c.hypotheses : [],
      };
      void syncCaseToVault(repaired).catch(() => {});
      return repaired;
    });
    if (fixedCount > 0) {
      setCases(nextCases);
    }
    return fixedCount;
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
              squeezeAnalysis: data.squeezeAnalysis ?? null,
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
  const activeRoute = findActiveSectionAndItem({
    tab: canonicalTab,
    ascentSection: ascentFocusSection,
    adreSubTab,
    upgradeSubTab: upgradeFocusSubTab,
    educationDoor,
  });

  const renderInspectorContent = () => (
    <div className="p-4 space-y-4 overflow-y-auto text-xs flex-1">
      <div className="space-y-1.5">
        <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
          Active Section
        </div>
        <div className="p-3 rounded-md bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1">
          <div className="font-semibold text-slate-900 dark:text-white">
            {activeRoute.section.label} · {activeRoute.item.label}
          </div>
          <div className="text-slate-500 dark:text-slate-400 leading-relaxed">
            {activeRoute.item.description || currentOsMeta.summary}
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
              onClick={() => {
                setMobileInspectorOpen(false);
                handleNavigate('archive');
              }}
              className="w-full py-2 px-2.5 text-xs font-semibold rounded border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] min-h-[40px]"
            >
              Open Investigation Archive
            </button>
          </div>
        )}
      </div>

      {activeCase && (
        <button
          type="button"
          onClick={() => {
            setMobileInspectorOpen(false);
            handleRequestClearActive();
          }}
          className="w-full py-2 px-3 border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 font-semibold rounded-md hover:border-[#2962FF] hover:text-[#2962FF] flex items-center justify-center gap-1.5 min-h-[40px]"
        >
          <Archive className="w-3.5 h-3.5" />
          <span>CLEAR ACTIVE INVESTIGATION</span>
        </button>
      )}

      {activeCase && inspectorMetrics.pendingDocs > 0 && (
        <button
          disabled={isExtractingBatch}
          onClick={handleExtractAllPending}
          className="w-full py-2 px-3 bg-[#2962FF] text-white font-semibold rounded-md hover:bg-[#1E53E5] disabled:opacity-50 min-h-[40px]"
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
            onClick={() => {
              setMobileInspectorOpen(false);
              handleNavigate('evidence');
            }}
            className="p-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded text-left hover:border-[#2962FF] min-h-[40px]"
          >
            Relationship Graph
          </button>
          <button
            onClick={() => {
              setMobileInspectorOpen(false);
              handleNavigate('globe');
            }}
            className="p-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded text-left hover:border-[#2962FF] min-h-[40px]"
          >
            3D Global Map
          </button>
          <button
            onClick={() => {
              setMobileInspectorOpen(false);
              handleNavigate('chronology');
            }}
            className="p-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded text-left hover:border-[#2962FF] min-h-[40px]"
          >
            Timeline & Squeeze
          </button>
          <button
            onClick={() => {
              setMobileInspectorOpen(false);
              handleNavigate('qr_distribution');
            }}
            className="p-2 border border-[#E2E8F0] dark:border-[#2A2E39] rounded text-left hover:border-[#2962FF] min-h-[40px]"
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
  );

  const isSimpleInvestigationViewActive = Boolean(
    canonicalTab === 'overview' && activeCase && !fullViewCaseIds[activeCase.id]
  );

  return (
    <div className={`min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#040914] text-[#0F172A] dark:text-[#e2eefb] relative ${darkMode ? 'scav-navy-bg' : ''}`}>
      <DispersedParticlesBackdrop disabled={prefs.powerSaver} />
      <ScavengerEntrance
        open={showEntrance}
        brandName={prefs.customBrandName || 'SCAVENGER'}
        crestLetter="P"
        onSelectEcosystemTab={(targetTab) => handleNavigate(targetTab)}
        onComplete={() => {
          setShowEntrance(false);
        }}
      />
      <LiveUpdateIndicator
        isIngesting={isIngesting && !liveDismissed}
        activityLabel="Retrieving public records & verifying documentary sources..."
        onDismiss={() => setLiveDismissed(true)}
      />

      {/* Strict 3-Zone Top Header Bar */}
      <header className="print:hidden sticky top-0 z-30 h-14 px-2 sm:px-4 lg:px-6 bg-[#FFFFFF]/95 dark:bg-[#1E222D]/95 backdrop-blur border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between gap-1.5 sm:gap-4 max-w-full overflow-x-clip">
        {/* Zone 1: Mobile Left-Drawer Toggle + Brand Wordmark */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
          <button
            type="button"
            onClick={() => setMobileSheetOpen((v) => !v)}
            aria-label="Open left navigation menu"
            aria-expanded={mobileSheetOpen}
            className="lg:hidden p-2 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          >
            {mobileSheetOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate(prefs.experienceMode === 'advanced' ? 'overview' : 'home');
            }}
            className="font-display text-sm sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate min-w-0"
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

        {/* Zone 3: Non-Obstructive Header Utilities (keeps 360px phone header completely unclipped) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <div className="hidden sm:inline-flex">
            <OfflineIndicator />
          </div>
          {isCreatorMode && (
            <button
              onClick={() => setCreatorModalOpen(true)}
              title="Creator & Lead Engineer Capability Dossier"
              aria-label="Creator Briefing"
              className="hidden sm:flex p-2 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors min-w-[40px] min-h-[40px] items-center justify-center"
            >
              <UserCheck className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleReprobeRuntimeMode()}
            disabled={isProbingMode}
            title={
              runtimeMode === 'server'
                ? 'Full Mode: Express proxy connected (click to re-check)'
                : 'Standalone Mode: Running offline without proxy (click to re-check)'
            }
            className={`hidden md:inline-flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              runtimeMode === 'server'
                ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                runtimeMode === 'server' ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {isProbingMode ? 'Checking...' : runtimeMode === 'server' ? 'Full Mode' : 'Standalone'}
          </button>
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title="Find anything in the app (Cmd+K / Ctrl+K)"
            aria-label="Find anything"
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-2 text-xs font-medium rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors whitespace-nowrap shrink-0 min-w-[38px] min-h-[38px] sm:min-w-[40px] sm:min-h-[40px] justify-center"
          >
            <Search className="w-3.5 h-3.5 text-[#2962FF]" />
            <span className="hidden sm:inline">Find</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setGuideOpen(false);
              setJumpOpen((v) => !v);
            }}
            title="Quick Jump & Command Prompt"
            aria-label="Quick Jump"
            aria-expanded={jumpOpen}
            className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              jumpOpen
                ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF]'
                : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39]'
            }`}
          >
            <Command className="w-3.5 h-3.5 text-[#2962FF]" />
            <span className="hidden md:inline">Jump</span>
          </button>
          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            title="Share app link or export/import investigation dossiers"
            aria-label="Share & Collaborate"
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors whitespace-nowrap shrink-0 min-w-[40px] min-h-[40px] justify-center"
          >
            <Share2 className="w-3.5 h-3.5 text-[#2962FF]" />
            <span className="hidden sm:inline">Share</span>
          </button>
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            title={
              userProfile.firstName || userProfile.preferredName
                ? `User Profile: ${userProfile.firstName || userProfile.preferredName} (${userProfile.roleOrCallsign || 'Lead Analyst'})`
                : 'User Profile & Registration'
            }
            aria-label="User Profile"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <User className="w-3.5 h-3.5 text-[#2962FF]" />
            <span className="hidden md:inline">
              {userProfile.firstName || userProfile.preferredName ? (userProfile.firstName || userProfile.preferredName) : 'Profile'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setJumpOpen(false);
              setGuideOpen((v) => !v);
            }}
            title="App Tutor — What do I do where?"
            aria-label="App Tutor"
            aria-expanded={guideOpen}
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              guideOpen
                ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF]'
                : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39]'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-[#2962FF]" />
            <span>
              {guideProgress ? `Tutor ${guideProgress}` : 'Tutor'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCheckAppOpen(true)}
            title="Check My App — Run real tests with plain-language results"
            aria-label="Check My App"
            className="hidden lg:inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-2 text-xs font-medium rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors whitespace-nowrap shrink-0 min-w-[38px] min-h-[38px] sm:min-w-[40px] sm:min-h-[40px] justify-center"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-[#2962FF]" />
            <span className="hidden md:inline">Check My App</span>
          </button>
          <button
            onClick={() => setDarkMode((d) => !d)}
            aria-label="Toggle color theme"
            className="p-2 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors min-w-[38px] min-h-[38px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center shrink-0"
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
            aria-label="Run Ingestion"
            className="inline-flex items-center gap-1.5 px-2 sm:px-3.5 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:bg-[#1E53E5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-w-[38px] min-h-[38px] sm:min-h-[40px] justify-center"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isIngesting ? 'Ingesting...' : 'Run Ingestion'}
            </span>
          </button>
        </div>
      </header>

      {/* Shared Ecosystem Rail: shown in Guided and Advanced modes outside Home & Simple Investigation View */}
      {prefs.experienceMode !== 'simple' && canonicalTab !== 'home' && !isSimpleInvestigationViewActive && (
        <EcosystemRail
          activeSectionId={activeRoute.section.id}
          activeTab={canonicalTab}
          activeCase={activeCase}
          onSelectDestination={(sectionId) => {
            const sec = LEFT_NAV_SECTIONS.find((s) => s.id === sectionId);
            if (!sec) return;
            const primary = sec.items.find((it) => it.id === sec.primaryItemId) || sec.items[0];
            if (primary) handleSelectLeftDestination(primary);
          }}
          onSelectTab={(nextTab) => handleNavigate(nextTab)}
          onOpenDetail={(item) => setDetailItem(item)}
        />
      )}

      <div className="flex-1 flex min-w-0 relative">
        {/* Persistent Left-Side Vertical Navigation (Sticky Desktop Rail + Mobile Slide-In Drawer) */}
        <LeftNavigation
          brandName={prefs.customBrandName || 'SCAVENGER'}
          activeTab={canonicalTab}
          ascentSection={ascentFocusSection}
          adreSubTab={adreSubTab}
          upgradeSubTab={upgradeFocusSubTab}
          educationDoor={educationDoor}
          archivedCasesCount={archivedCasesCount}
          openCasesCount={workspaceCounts.openTotal}
          educationCount={educationCount}
          pendingDocsCount={inspectorMetrics.pendingDocs}
          runtimeMode={runtimeMode}
          isProbingMode={isProbingMode}
          mobileOpen={mobileSheetOpen}
          onCloseMobile={() => setMobileSheetOpen(false)}
          sidebarCollapsed={prefs.sidebarCollapsed}
          sidebarWidth={prefs.sidebarWidth}
          onToggleCollapse={() =>
            updatePrefs((p) => ({ ...p, sidebarCollapsed: !p.sidebarCollapsed }))
          }
          onStartResizeSidebar={startResizeSidebar}
          onSelectDestination={handleSelectLeftDestination}
          onOpenQuickFind={() => setCommandOpen(true)}
          onOpenJumpBar={() => {
            setGuideOpen(false);
            setJumpOpen(true);
          }}
          onOpenGuide={() => {
            setJumpOpen(false);
            setGuideOpen(true);
          }}
          onOpenInspector={() => setMobileInspectorOpen(true)}
          onReprobeRuntimeMode={() => void handleReprobeRuntimeMode()}
          guideProgressText={guideProgress}
          experienceMode={prefs.experienceMode}
          hideDesktopRail={prefs.experienceMode === 'simple' || canonicalTab === 'home'}
          onToggleExperienceMode={() =>
            updatePrefs((p) => {
              const order: ExperienceMode[] = ['simple', 'guided', 'advanced'];
              const next = order[(order.indexOf(p.experienceMode) + 1) % order.length];
              return { ...p, experienceMode: next };
            })
          }
        />

        {/* Main Workspace Canvas (no bottom padding obstruction) */}
        <main className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-6 pb-8">
          <div className="max-w-[1280px] mx-auto space-y-4">
            {/* Single-Row Contextual Workspace Header (hidden on Unified Home screen and Simple Investigation View) */}
            {canonicalTab !== 'home' && !isSimpleInvestigationViewActive && (() => {
              const crest =
                prefs.interfaceCrests?.[canonicalTab] ||
                DEFAULT_INTERFACE_CRESTS[canonicalTab] ||
                DEFAULT_INTERFACE_CRESTS.overview;
              return (
                <div className="px-3.5 py-2.5 bg-[#FFFFFF] dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <InterfaceCrestCanvas
                      interfaceId={canonicalTab}
                      letter={crest.letter}
                      accent={crest.accent}
                      motif={crest.motif}
                      behavior={prefs.crestBehavior || 'coalesce-disintegrate'}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100 font-semibold truncate">
                        <span className="text-slate-500 dark:text-slate-400 font-normal">
                          {activeRoute.section.label}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">
                          /
                        </span>
                        <span className="truncate">{activeRoute.item.label}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                        {activeCase
                          ? `${activeCase.title} · ${activeCase.docs.length} sources · ${activeCase.entities.length} entities · ${activeCase.edges.length} edges`
                          : `Clean Slate · ${cases.length} saved dossier(s)`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap ml-auto">
                    <button
                      type="button"
                      onClick={() => handleNavigate('home')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] hover:text-[#2962FF] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
                    >
                      <span>Home</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleNavigate('library')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                        canonicalTab === 'library'
                          ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF] dark:text-[#60A5FA]'
                          : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] hover:text-[#2962FF]'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Library</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updatePrefs((p) => ({
                          ...p,
                          visualTheme: p.visualTheme === 'classic' ? 'modern' : 'classic',
                        }))
                      }
                      title="Switch between Modern and Classic (SCAV 8) visual theme"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 hover:border-[#2962FF] hover:text-[#2962FF] text-[11px] font-medium whitespace-nowrap shrink-0 min-h-[36px]"
                    >
                      <span>{prefs.visualTheme === 'classic' ? 'Classic' : 'Modern'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updatePrefs((p) => {
                          const order: ExperienceMode[] = ['simple', 'guided', 'advanced'];
                          const next = order[(order.indexOf(p.experienceMode) + 1) % order.length];
                          return { ...p, experienceMode: next };
                        })
                      }
                      title="Cycle interaction level: Simple · Guided · Advanced"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 hover:border-[#2962FF] hover:text-[#2962FF] text-[11px] font-semibold whitespace-nowrap shrink-0 min-h-[36px] capitalize"
                    >
                      <span>Mode: {prefs.experienceMode}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('scav-open-tour'))}
                      className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 hover:border-[#2962FF] hover:text-[#2962FF] text-[11px] font-medium whitespace-nowrap shrink-0 min-h-[36px]"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Tour</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (window.innerWidth >= 1280) {
                          updatePrefs((p) => ({ ...p, inspectorOpen: !p.inspectorOpen }));
                        } else {
                          setMobileInspectorOpen((v) => !v);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                        prefs.inspectorOpen || mobileInspectorOpen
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

            {activeCase && prefs.experienceMode !== 'simple' && canonicalTab !== 'home' && !isSimpleInvestigationViewActive && (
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

            {visitedTabs.has('archive') && (
              <div className={canonicalTab === 'archive' ? 'block' : 'hidden'}>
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
              </div>
            )}

            {canonicalTab === 'home' && (
              <UnifiedHomeScreen
                cases={cases}
                activeCaseId={activeId}
                experienceMode={prefs.experienceMode}
                userPreferredName={userProfile.firstName || userProfile.preferredName}
                lastArchivedTitle={lastArchivedTitle}
                onChangeExperienceMode={(mode) =>
                  updatePrefs((p) => ({ ...p, experienceMode: mode }))
                }
                onSubmitTask={handleSubmitUnifiedTask}
                onResumeCase={handleSelectOrReopenCase}
                onNavigate={(nextTab, opts) => handleNavigate(nextTab, opts)}
                onOpenProfile={() => setProfileModalOpen(true)}
                onLoadHandoverPreset={handleLoadHandoverPreset}
              />
            )}

            {!activeCase &&
              ![
                'home',
                'archive',
                'ai_engine',
                'upgrades',
                'qr_distribution',
                'apk',
                'audit',
                'ascent_hub',
                'photo_studio',
                'adre',
                'mesh_portal',
                'nearby_chat',
                'business_retail',
                'library',
                'tea_room',
                'wit',
                'education',
                'settings_hub',
                'spacetime',
                'globe',
              ].includes(canonicalTab) && (
                <CleanSlateWorkspace
                  cases={cases}
                  lastArchivedTitle={lastArchivedTitle}
                  userPreferredName={userProfile.firstName || userProfile.preferredName}
                  onOpenProfile={() => setProfileModalOpen(true)}
                  onNavigate={handleNavigate}
                  onStartBlankInvestigation={(title, question) =>
                    handleCreateCase(title, question)
                  }
                  onStartAndOrchestrate={handleStartOrchestration}
                  onOpenArchive={() => handleNavigate('archive')}
                  onResumeCase={handleSelectOrReopenCase}
                  onLoadHandoverPreset={handleLoadHandoverPreset}
                />
              )}

            {visitedTabs.has('ai_engine') && (
              <div className={canonicalTab === 'ai_engine' ? 'block' : 'hidden'}>
                <section className="p-4 sm:p-5 bg-[#FFFFFF] dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl">
                  <AiRouterPanel
                    externalSnapshot={aiRouterSnapshot}
                    onSnapshotChange={setAiRouterSnapshot}
                  />
                </section>
              </div>
            )}

            {visitedTabs.has('ascent_hub') && (
              <div className={canonicalTab === 'ascent_hub' ? 'block' : 'hidden'}>
                <AscentEcosystemHub
                  activeCase={activeCase}
                  allCases={cases}
                  initialSection={ascentFocusSection}
                  onSectionChange={(sec) => setAscentFocusSection(sec)}
                  onNavigateScavenger={handleNavigate}
                  onRequestClearActive={handleRequestClearActive}
                  onUpdateCase={updateActiveCase}
                  onOpenInPhotoStudio={handleOpenInPhotoStudio}
                />
              </div>
            )}

            {visitedTabs.has('overview') && activeCase && (
              <div
                key={`overview:${activeCase.id}`}
                className={canonicalTab === 'overview' ? 'block' : 'hidden'}
              >
                {!fullViewCaseIds[activeCase.id] ? (
                  <SimpleInvestigationView
                    activeCase={activeCase}
                    isIngesting={isIngesting}
                    isExtractingBatch={isExtractingBatch}
                    onBackHome={() => handleNavigate('home')}
                    onNavigate={(nextTab) => handleNavigate(nextTab)}
                    onRunIngestion={handleRunAutomatedIngestion}
                    onExtractAllPending={handleExtractAllPending}
                    onShowFullView={() =>
                      setFullViewCaseIds((prev) => ({ ...prev, [activeCase.id]: true }))
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFullViewCaseIds((prev) => ({ ...prev, [activeCase.id]: false }))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[36px]"
                      >
                        ← Back to Simple View
                      </button>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Full investigation view
                      </span>
                    </div>
                    {prefs.experienceMode === 'advanced' ? (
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
                    ) : (
                      <ConversationalWorkspace
                        activeCase={activeCase}
                        experienceMode={prefs.experienceMode}
                        isIngesting={isIngesting}
                        isExtractingBatch={isExtractingBatch}
                        isOrchestrating={isOrchestrating}
                        onBackHome={() => handleNavigate('home')}
                        onSwitchToAdvancedWorkbench={() =>
                          updatePrefs((p) => ({ ...p, experienceMode: 'advanced' }))
                        }
                        onNavigate={(nextTab, opts) => handleNavigate(nextTab, opts)}
                        onUpdateCase={updateActiveCase}
                        onRunAutomatedIngestion={handleRunAutomatedIngestion}
                        onExtractAllPending={handleExtractAllPending}
                        onStartOrchestration={handleStartOrchestration}
                        onPauseOrchestration={handlePauseOrchestration}
                        onResumeOrchestration={handleResumeOrchestration}
                        onCancelOrchestration={handleCancelOrchestration}
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {visitedTabs.has('sources') && activeCase && (
              <div
                key={`sources:${activeCase.id}`}
                className={canonicalTab === 'sources' ? 'block' : 'hidden'}
              >
                <SourcesTab
                  activeCase={activeCase}
                  isIngesting={isIngesting}
                  extractingDocId={extractingDocId}
                  isExtractingBatch={isExtractingBatch}
                  onRunAutomatedIngestion={handleRunAutomatedIngestion}
                  onIngestUrl={handleIngestUrl}
                  onArchiveDocSnapshot={handleArchiveDocSnapshot}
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
                  onImportFolderDocs={(docs, summaryNote) =>
                    updateActiveCase((c) =>
                      appendAudit(
                        { ...c, docs: [...docs, ...c.docs] },
                        summaryNote
                      )
                    )
                  }
                  onUpdateCase={updateActiveCase}
                  onNavigate={handleNavigate}
                />
              </div>
            )}

            {visitedTabs.has('narrative') && activeCase && (
              <div
                key={`narrative:${activeCase.id}`}
                className={canonicalTab === 'narrative' ? 'block' : 'hidden'}
              >
                <NarrativeOmissionTab
                  activeCase={activeCase}
                  isAnalyzingCorpus={isAnalyzingCorpus}
                  onRunCorpusAnalysis={handleRunCorpusAnalysis}
                  onRunStatisticalNlp={handleRunStatisticalNlp}
                />
              </div>
            )}

            {visitedTabs.has('evidence') && activeCase && (
              <div
                key={`evidence:${activeCase.id}`}
                className={canonicalTab === 'evidence' ? 'block space-y-5' : 'hidden'}
              >
                <EvidenceTab
                  activeCase={activeCase}
                  onSyncFlagToCase={(statement, grade, reason) =>
                    handleSaveFlagToEvidence({ statement, grade, reason })
                  }
                  onAddEntity={handleAddEntity}
                  onAddEdge={handleAddEdge}
                  onTogglePrimaryReviewed={handleTogglePrimaryReviewed}
                  onUpdateEdgeCompetingStory={handleUpdateEdgeCompetingStory}
                  onSetEdgeStatus={handleSetEdgeStatus}
                  onAddSourceOrCounter={handleAddSourceOrCounter}
                  onAdjudicateCounter={handleAdjudicateCounter}
                  onNavigate={handleNavigate}
                />
              </div>
            )}

            {canonicalTab === 'clarity_map' && (
              <KnowledgeMapView
                activeCase={activeCase}
                onNavigate={(target) => handleNavigate(target)}
                onTogglePrimaryReviewed={handleTogglePrimaryReviewed}
                onAdjudicateCounter={(edgeId, contraId, status, note) => {
                  const edge = activeCase?.edges.find((e) => e.id === edgeId);
                  const idx = edge?.contra.findIndex((c) => c.id === contraId) ?? -1;
                  if (idx >= 0) handleAdjudicateCounter(edgeId, idx, status, note);
                }}
                onAddSourceOrCounter={(edgeId, mode, payload) => {
                  handleAddSourceOrCounter(edgeId, mode === 'contra', {
                    title: payload.title,
                    url: payload.url,
                    publisher: payload.publisher,
                    doi: '',
                    date: payload.date,
                    ret: payload.ret || 'full',
                    quote: payload.quote,
                    text: payload.quote,
                    kind: payload.kind,
                  });
                }}
                onAddKillCondition={(text) => {
                  updateActiveCase((c) =>
                    appendAudit(
                      { ...c, killConditions: [...(c.killConditions || []), text] },
                      `Added falsification condition in Clarity Map: ${text}`
                    )
                  );
                }}
              />
            )}

            {canonicalTab === 'globe' && (
              <div className="space-y-4">
                <ProvenanceGlobeView
                  activeCase={activeCase}
                  onOpenDetail={(item) => setDetailItem(item)}
                  onAddRegionalInterest={handleAddRegionalInterest}
                  onRemoveRegionalInterest={handleRemoveRegionalInterest}
                  onNavigate={handleNavigate}
                />
              </div>
            )}

            {canonicalTab === 'spacetime' && (
              <SpaceTimeView
                activeCase={activeCase}
                onOpenDetail={(item) => setDetailItem(item)}
              />
            )}

            {canonicalTab === 'education' && (
              <EducationHubView
                initialDoor={educationDoor}
                onRecordAuditNote={
                  activeCase
                    ? (note) => updateActiveCase((c) => appendAudit(c, note))
                    : undefined
                }
                onNavigate={(target, opts) => {
                  setEducationCount(loadLearningLedger().length);
                  handleNavigate(target, opts);
                }}
              />
            )}

            {canonicalTab === 'settings_hub' && (
              <SettingsHubView
                runtimeMode={runtimeMode}
                activeCase={activeCase}
                allCases={cases}
                powerSaver={prefs.powerSaver}
                onTogglePowerSaver={(enabled) =>
                  updatePrefs((p) => ({ ...p, powerSaver: enabled }))
                }
                onImportBackup={handleImportBackup}
                onOpenCheckMyApp={() => setCheckAppOpen(true)}
                onNavigate={(target, opts) => handleNavigate(target, opts)}
              />
            )}

            {visitedTabs.has('chronology') && activeCase && (
              <div
                key={`chronology:${activeCase.id}`}
                className={canonicalTab === 'chronology' ? 'block' : 'hidden'}
              >
                <ChronologySqueezeTab
                  activeCase={activeCase}
                  currentReviewer={currentReviewer}
                  initialMode={chronologyFocus.mode}
                  initialPanStage={chronologyFocus.panStage}
                  onAddEvent={(ev: Omit<TimelineEvent, 'id' | 'createdAt'>) =>
                    updateActiveCase((c) =>
                      syncSqueezeThrough(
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
                    )
                  }
                  onAddSqueeze={(sq: Omit<SqueezeTrace, 'id' | 'createdAt'>) =>
                    updateActiveCase((c) =>
                      syncSqueezeThrough(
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
                    )
                  }
                  onUpdatePanoptic={(panoptic) =>
                    updateActiveCase((c) =>
                      appendAudit({ ...c, panoptic }, 'Updated PANOPTIC 14-stage dossier')
                    )
                  }
                  onUpdateSqueezeAnalysis={(squeezeAnalysis) =>
                    updateActiveCase((c) =>
                      appendAudit(
                        { ...c, squeezeAnalysis },
                        squeezeAnalysis?.activation === 'dismissed'
                          ? 'Dismissed Squeeze Through capability for investigation'
                          : 'Updated SCAVENGER Squeeze Through assessment'
                      )
                    )
                  }
                  onNavigate={handleNavigate}
                />
              </div>
            )}

            {visitedTabs.has('report') && activeCase && (
              <div
                key={`report:${activeCase.id}`}
                className={canonicalTab === 'report' ? 'block' : 'hidden'}
              >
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
                  onRemoveReportVisual={(visualId) =>
                    updateActiveCase((c) =>
                      appendAudit(
                        {
                          ...c,
                          reportVisuals: (c.reportVisuals || []).filter((v) => v.id !== visualId),
                        },
                        `Removed report visual ${visualId}`
                      )
                    )
                  }
                  onOpenInPhotoStudio={handleOpenInPhotoStudio}
                  onOpenPanopticReport={() => {
                    setChronologyFocus({ mode: 'panoptic', panStage: 'report' });
                    handleNavigate('chronology');
                  }}
                />
              </div>
            )}

            {canonicalTab === 'scav_3d' && (
              <Suspense
                fallback={
                  <div className="p-6 rounded-2xl border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-sm text-slate-600 dark:text-slate-300">
                    Loading optional 3D Studio (simple 2D view opens first to save memory)...
                  </div>
                }
              >
                <Scavenger3DHub
                  activeCase={activeCase}
                  initialMode={focusMode3d}
                  defaultPowerSaver={prefs.powerSaver}
                  onNavigate={handleNavigate}
                />
              </Suspense>
            )}

            {visitedTabs.has('audit') && (
              <div className={canonicalTab === 'audit' ? 'block' : 'hidden'}>
                <AuditSchemaTab
                  activeCase={activeCase || placeholderCleanCase}
                  onOpenSettings={() => handleNavigate('settings_hub')}
                />
              </div>
            )}

            {visitedTabs.has('upgrades') && (
              <div className={canonicalTab === 'upgrades' ? 'block' : 'hidden'}>
                <UpgradeDiagnosticsTab
                  activeCase={activeCase || placeholderCleanCase}
                  initialSubTab={upgradeFocusSubTab}
                  onSubTabChange={(sub) => setUpgradeFocusSubTab(sub)}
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
              </div>
            )}

            {visitedTabs.has('qr_distribution') && (
              <div className={canonicalTab === 'qr_distribution' ? 'block' : 'hidden'}>
                <QrDistributionTab
                  onNavigate={handleNavigate}
                  onRecordAuditNote={(note) =>
                    updateActiveCase((c) => appendAudit(c, note))
                  }
                />
              </div>
            )}

            {visitedTabs.has('apk') && (
              <div className={canonicalTab === 'apk' ? 'block' : 'hidden'}>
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
              </div>
            )}

            {(visitedTabs.has('tea_room') || visitedTabs.has('wit')) && (
              <div className={canonicalTab === 'tea_room' || canonicalTab === 'wit' ? 'block' : 'hidden'}>
                <TeaRoomTab
                  activeCase={activeCase}
                  onUpdateCase={updateActiveCase}
                />
              </div>
            )}

            {visitedTabs.has('picture_finder') && activeCase && (
              <div
                key={`picture_finder:${activeCase.id}`}
                className={canonicalTab === 'picture_finder' ? 'block' : 'hidden'}
              >
                <PictureFinderTab
                  activeCase={activeCase}
                  onUpdateCase={updateActiveCase}
                  onNavigate={handleNavigate}
                />
              </div>
            )}

            {visitedTabs.has('photo_studio') && (
              <div className={canonicalTab === 'photo_studio' ? 'block' : 'hidden'}>
                <PhotoStudioTab
                  activeCase={activeCase || placeholderCleanCase}
                  onUpdateCase={updateActiveCase}
                />
              </div>
            )}

            {visitedTabs.has('audio') && activeCase && (
              <div
                key={`audio:${activeCase.id}`}
                className={canonicalTab === 'audio' ? 'block' : 'hidden'}
              >
                <AudioIntelligenceTab
                  activeCase={activeCase}
                  onUpdateCase={updateActiveCase}
                  onNavigate={handleNavigate}
                />
              </div>
            )}

            {visitedTabs.has('adre') && (
              <div className={canonicalTab === 'adre' ? 'block' : 'hidden'}>
                <AdreWorkspaceTab
                  activeCase={activeCase || placeholderCleanCase}
                  initialSubTab={adreSubTab}
                  onSubTabChange={(sub) => setAdreSubTab(sub)}
                  onUpdateCase={updateActiveCase}
                  onOpenInPhotoStudio={handleOpenInPhotoStudio}
                  onOpenAndre={() => handleNavigate('education', { educationDoor: 'none' })}
                  onOpenSettings={() => handleNavigate('settings_hub')}
                />
              </div>
            )}

            {visitedTabs.has('mesh_portal') && (
              <div className={canonicalTab === 'mesh_portal' ? 'block' : 'hidden'}>
                <AscentMeshPortalTab />
              </div>
            )}

            {visitedTabs.has('nearby_chat') && (
              <div className={canonicalTab === 'nearby_chat' ? 'block' : 'hidden'}>
                <NearbyChatTab />
              </div>
            )}

            {visitedTabs.has('business_retail') && (
              <div className={canonicalTab === 'business_retail' ? 'block' : 'hidden'}>
                <BusinessRetailIntelligenceTab
                  onRecordAuditNote={
                    activeCase
                      ? (note) => updateActiveCase((c) => appendAudit(c, note))
                      : undefined
                  }
                />
              </div>
            )}

            {visitedTabs.has('library') && (
              <div className={canonicalTab === 'library' ? 'block' : 'hidden'}>
                <LibraryTab
                  hasActiveCase={Boolean(activeCase)}
                  visualTheme={prefs.visualTheme}
                  onChangeVisualTheme={(visualTheme) =>
                    updatePrefs((p) => ({ ...p, visualTheme }))
                  }
                  onSendTextToCase={(title, text) =>
                    handleAddManualDoc({
                      title,
                      url: '',
                      provider: 'Local Library',
                      date: new Date().toISOString().slice(0, 10),
                      category: 'manual',
                      text,
                    })
                  }
                />
              </div>
            )}
          </div>
        </main>

        {/* Context-Sensitive Collapsible & Resizable Right Case Inspector (Desktop >= xl) */}
        {prefs.inspectorOpen && (
          <aside
            style={{ width: prefs.inspectorWidth }}
            className="print:hidden hidden xl:flex flex-col shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] bg-[#FFFFFF] dark:bg-[#1E222D] border-l border-[#E2E8F0] dark:border-[#2A2E39] relative"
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
            {renderInspectorContent()}
          </aside>
        )}
      </div>

      {/* Mobile & Tablet (< xl) Right Slide-Over Context Inspector Drawer */}
      {mobileInspectorOpen && (
        <div
          className="xl:hidden fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Context Inspector"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileInspectorOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[min(340px,88vw)] h-full bg-[#FFFFFF] dark:bg-[#1E222D] border-l border-[#E2E8F0] dark:border-[#2A2E39] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <Compass className="w-4 h-4 text-[#2962FF]" />
                <span>Context Inspector</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileInspectorOpen(false)}
                aria-label="Close inspector"
                className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderInspectorContent()}
          </aside>
        </div>
      )}

      <FloatingPromptBar
        currentTab={canonicalTab}
        open={jumpOpen}
        onOpenChange={setJumpOpen}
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
      <QuickFindModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        navGroups={QUICK_FIND_NAV_GROUPS}
        cases={cases}
        activeCase={activeCase}
        installedPacks={installedPacks}
        darkMode={darkMode}
        onNavigate={(targetTab, opts) => {
          if (targetTab !== 'upgrades' && !opts?.upgradeSubTab) {
            setUpgradeFocusSubTab(undefined);
          }
          handleNavigate(targetTab, opts);
        }}
        onSelectCase={(caseId) => setActiveId(caseId)}
        onToggleTheme={() => setDarkMode((d) => !d)}
        onRequestClearActive={() => handleRequestClearActive()}
        onTriggerBuuUpdater={() => {
          handleNavigate('upgrades', { upgradeSubTab: 'buu_updater' });
        }}
      />
      <ShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        activeCase={activeCase}
        onImportCaseJson={(jsonStr) => {
          try {
            const parsed = JSON.parse(jsonStr) as InvestigationCase;
            if (!parsed.id || !parsed.title) {
              throw new Error('Invalid investigation JSON structure.');
            }
            const normalized = normalizeInvestigationCase(parsed);
            setCases((prev) => {
              const existingIndex = prev.findIndex((c) => c.id === normalized.id);
              if (existingIndex >= 0) {
                const next = [...prev];
                next[existingIndex] = normalized;
                return next;
              }
              return [normalized, ...prev];
            });
            setActiveId(normalized.id);
            setTab('overview');
          } catch (err: any) {
            throw new Error(err?.message || 'Failed to parse case JSON.');
          }
        }}
        onNavigate={handleNavigate}
      />
      <UserProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onResetToCleanSlate={handleRequestClearActive}
      />
      <CheckMyAppModal
        open={checkAppOpen}
        onClose={() => setCheckAppOpen(false)}
        cases={cases}
        activeCase={activeCase}
        onNormalizeCaseArrays={handleNormalizeCaseArrays}
      />
      <FirstUseWelcomeModal
        open={firstUseOpen}
        onStart={() => {
          setAcknowledgedFirstLaunch(true);
          setFirstUseOpen(false);
          setConnectAiOpen(true);
        }}
      />
      <ConnectAiModal
        open={connectAiOpen}
        onClose={() => setConnectAiOpen(false)}
        onSavedKeys={() => {}}
      />
      <AndreGuide
        onOpenProfile={() => setProfileModalOpen(true)}
        onNavigateToPacks={() => handleNavigate('upgrades', { upgradeSubTab: 'packs' })}
        onNavigateToSources={() => handleNavigate('sources')}
        suppressFloating={guideOpen || prefs.experienceMode === 'simple' || canonicalTab === 'home'}
      />
      <InteractiveGuideWidget
        open={guideOpen}
        onOpenChange={setGuideOpen}
        onProgressChange={setGuideProgress}
        activeTab={canonicalTab}
        activeCase={activeCase}
        isOrchestrating={isOrchestrating}
        isIngesting={isIngesting}
        isGeneratingReport={isGeneratingReport}
        onStartOrchestration={handleStartOrchestration}
        onRunAutomatedIngestion={handleRunAutomatedIngestion}
        onGenerateReport={handleGenerateReport}
        onGoToDestination={(dest) => {
          handleNavigate(dest.tab, {
            ascentSection: dest.ascentSection,
            adreSubTab: dest.adreSubTab,
            upgradeSubTab: dest.upgradeSubTab,
          });
        }}
      />
      <DetailSheet
        item={detailItem}
        onClose={() => setDetailItem(null)}
        onSaveFlagToEvidence={handleSaveFlagToEvidence}
      />
    </div>
  );
}
