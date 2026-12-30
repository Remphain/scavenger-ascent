export type ExperienceMode = 'simple' | 'guided' | 'advanced';
export type OperatingSystemView = 'unified' | 'scav' | 'ascent' | 'panoptic' | 'forager';
export type VisualTheme = 'modern' | 'classic';

export function normalizeExperienceMode(raw: unknown): ExperienceMode {
  if (raw === 'simple' || raw === 'guided' || raw === 'advanced') return raw;
  if (raw === 'complete') return 'advanced';
  return 'simple';
}

export type DashboardPanelId =
  | 'orchestrator'
  | 'ai_routing'
  | 'metrics'
  | 'progress'
  | 'brief'
  | 'forager'
  | 'interview';

export interface WorkspacePreferences {
  experienceMode: ExperienceMode;
  activeOS: OperatingSystemView;
  visualTheme: VisualTheme;
  powerSaver: boolean;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  inspectorOpen: boolean;
  inspectorWidth: number;
  panelOrder: DashboardPanelId[];
  collapsedPanels: Record<string, boolean>;
  hiddenPanels: Record<string, boolean>;
  customSubtitle?: string;
  customCoachTip?: string;
  customBrandName?: string;
  crestBehavior?: 'static' | 'coalesce-disintegrate';
  interfaceCrests?: Record<string, { letter: string; motif: string; accent: string }>;
}

export const WORKSPACE_PREFS_KEY = 'scavenger_workspace_prefs_v1';

export const DEFAULT_PANEL_ORDER: DashboardPanelId[] = [
  'orchestrator',
  'metrics',
  'brief',
  'forager',
  'ai_routing',
  'progress',
  'interview',
];

export const PANEL_LABELS: Record<DashboardPanelId, { title: string; subtitle: string }> = {
  orchestrator: {
    title: 'Ask & Investigate',
    subtitle: 'Natural-language routing across all engines',
  },
  ai_routing: {
    title: 'AI Model Router',
    subtitle: 'Free-tier failover & quota health',
  },
  metrics: {
    title: 'Case Watchlist',
    subtitle: 'Live counts & mean evidence grade',
  },
  progress: {
    title: 'Progress & Next Step',
    subtitle: 'Readiness & quality gate check',
  },
  brief: {
    title: 'Question & Scope',
    subtitle: 'Neutral framing & boundaries',
  },
  forager: {
    title: 'FORAGER · Source Search',
    subtitle: 'Wires, academic indices & public filings',
  },
  interview: {
    title: 'Timeline & Memory Wizard',
    subtitle: 'Step-by-step milestone check',
  },
};

export const DEFAULT_WORKSPACE_PREFS: WorkspacePreferences = {
  experienceMode: 'simple',
  activeOS: 'unified',
  visualTheme: 'modern',
  powerSaver: true,
  sidebarCollapsed: false,
  sidebarWidth: 236,
  inspectorOpen: false,
  inspectorWidth: 300,
  panelOrder: [...DEFAULT_PANEL_ORDER],
  collapsedPanels: {
    brief: true,
    forager: true,
    ai_routing: true,
    progress: true,
    interview: true,
  },
  hiddenPanels: {},
};

export function loadWorkspacePrefs(): WorkspacePreferences {
  try {
    const raw = localStorage.getItem(WORKSPACE_PREFS_KEY);
    if (!raw) return { ...DEFAULT_WORKSPACE_PREFS };
    const parsed = JSON.parse(raw) as Partial<WorkspacePreferences>;
    const validOrder = Array.isArray(parsed.panelOrder)
      ? parsed.panelOrder.filter((id): id is DashboardPanelId =>
          DEFAULT_PANEL_ORDER.includes(id as DashboardPanelId)
        )
      : [];
    for (const id of DEFAULT_PANEL_ORDER) {
      if (!validOrder.includes(id)) validOrder.push(id);
    }
    return {
      ...DEFAULT_WORKSPACE_PREFS,
      ...parsed,
      experienceMode: normalizeExperienceMode(parsed.experienceMode),
      visualTheme: parsed.visualTheme === 'classic' ? 'classic' : 'modern',
      powerSaver: typeof parsed.powerSaver === 'boolean' ? parsed.powerSaver : true,
      sidebarWidth: Math.max(216, Math.min(340, Number(parsed.sidebarWidth) || 252)),
      inspectorWidth: Math.max(260, Math.min(440, Number(parsed.inspectorWidth) || 320)),
      panelOrder: validOrder,
      collapsedPanels: parsed.collapsedPanels || {},
      hiddenPanels: parsed.hiddenPanels || {},
    };
  } catch {
    return { ...DEFAULT_WORKSPACE_PREFS };
  }
}

export function saveWorkspacePrefs(prefs: WorkspacePreferences): void {
  try {
    localStorage.setItem(WORKSPACE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
