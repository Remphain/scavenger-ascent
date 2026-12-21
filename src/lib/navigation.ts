import type React from 'react';
import {
  Activity,
  Archive,
  Bell,
  BookOpen,
  Bot,
  CalendarClock,
  Camera,
  CloudRain,
  Cpu,
  FileSearch,
  FileText,
  Flame,
  FolderOpen,
  Globe,
  GraduationCap,
  Image,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Mic,
  QrCode,
  Scale,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Store,
  TrendingUp,
  Wallet,
  Wand2,
  Wifi,
  Wrench,
} from 'lucide-react';
import type { AscentSectionKey } from '../types/ascent.ts';
import type { TabKey } from '../types/investigation.ts';

export type AdreSubTabKey = 'studio' | 'forage' | 'tutor' | 'chat' | 'status';
export type UpgradeSubTabKey = 'university' | 'school' | 'academy' | 'buu_updater' | 'packs' | 'evolution' | 'diagnosis';

export interface LeftNavDestination {
  id: string;
  label: string;
  description?: string;
  tab: TabKey;
  ascentSection?: AscentSectionKey;
  adreSubTab?: AdreSubTabKey;
  upgradeSubTab?: UpgradeSubTabKey;
  icon: React.ComponentType<{ className?: string }>;
  starter?: boolean;
  badgeType?: 'archive_count' | 'pending_docs';
}

export interface LeftNavSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultExpanded?: boolean;
  primaryItemId: string;
  items: LeftNavDestination[];
}

export const LEFT_NAV_SECTIONS: LeftNavSection[] = [
  {
    id: 'investigate',
    label: 'Investigate',
    icon: FileSearch,
    defaultExpanded: true,
    primaryItemId: 'investigate:sources',
    items: [
      {
        id: 'investigate:sources',
        label: 'Sources (FORAGER)',
        description: 'Autonomous source ingestion & manual records',
        tab: 'sources',
        icon: FileSearch,
        starter: true,
        badgeType: 'pending_docs',
      },
      {
        id: 'investigate:evidence',
        label: 'Evidence & Graph',
        description: 'Entities, verbatim quotes & 1-7 grading',
        tab: 'evidence',
        icon: Scale,
        starter: true,
      },
      {
        id: 'investigate:chronology',
        label: 'Chronology & Squeeze',
        description: 'Timeline & causal trace',
        tab: 'chronology',
        icon: CalendarClock,
        starter: true,
      },
      {
        id: 'investigate:narrative',
        label: 'Narrative & Omission',
        description: 'Framing clusters & baseline omissions',
        tab: 'narrative',
        icon: Layers,
        starter: false,
      },
      {
        id: 'investigate:audit',
        label: 'Audit & Schema',
        description: 'Chronological ledger & JSON backup export/import',
        tab: 'audit',
        icon: Shield,
        starter: false,
      },
      {
        id: 'investigate:archive',
        label: 'Investigation Archive',
        description: 'Switch, reopen, or review saved dossiers',
        tab: 'archive',
        icon: Archive,
        starter: true,
        badgeType: 'archive_count',
      },
    ],
  },
  {
    id: 'report',
    label: 'Report',
    icon: Globe,
    defaultExpanded: true,
    primaryItemId: 'report:overview',
    items: [
      {
        id: 'report:overview',
        label: 'Unified Overview',
        description: 'Active dossier desk, orchestrator & watchlist',
        tab: 'overview',
        icon: BookOpen,
        starter: true,
      },
      {
        id: 'report:report',
        label: 'Unbiased Report & Critique',
        description: 'Verified findings, red-team & Markdown export',
        tab: 'report',
        icon: FileText,
        starter: true,
      },
      {
        id: 'report:globe',
        label: 'Global Interests (3D Globe)',
        description: 'Interactive Earth pins & solar time readout',
        tab: 'globe',
        icon: Globe,
        starter: true,
      },
    ],
  },
  {
    id: 'learn',
    label: 'Learn',
    icon: GraduationCap,
    defaultExpanded: false,
    primaryItemId: 'learn:tutor',
    items: [
      {
        id: 'learn:tutor',
        label: 'Andre Tutor',
        description: 'Focused craft & writing guidance',
        tab: 'adre',
        adreSubTab: 'tutor',
        icon: GraduationCap,
        starter: true,
      },
      {
        id: 'learn:studio',
        label: 'ADRE Studio & PDFs',
        description: 'Offline PDF.js extraction & style profiles',
        tab: 'adre',
        adreSubTab: 'studio',
        icon: Layers,
        starter: true,
      },
      {
        id: 'learn:forage',
        label: 'ADRE Forage & Chat',
        description: 'Scholarly & public corpus lead search',
        tab: 'adre',
        adreSubTab: 'forage',
        icon: Search,
        starter: true,
      },
      {
        id: 'learn:university',
        label: 'University & College',
        description: 'Global faculties, inline courses, tests & exams',
        tab: 'upgrades',
        upgradeSubTab: 'university',
        icon: BookOpen,
        starter: true,
      },
      {
        id: 'learn:school',
        label: 'School (Gr 1–12)',
        description: 'Foundation, Intermediate, Senior & FET subjects',
        tab: 'upgrades',
        upgradeSubTab: 'school',
        icon: GraduationCap,
        starter: true,
      },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    icon: Wrench,
    defaultExpanded: false,
    primaryItemId: 'tools:tea_room',
    items: [
      {
        id: 'tools:tea_room',
        label: 'Tea Room (Claim Checker)',
        description: 'Playful speech & audio falsification ("pants on fire")',
        tab: 'tea_room',
        icon: Flame,
        starter: true,
      },
      {
        id: 'tools:audio',
        label: 'Audio Intelligence',
        description: 'Audio capture & transcript review',
        tab: 'audio',
        icon: Mic,
        starter: false,
      },
      {
        id: 'tools:upgrades',
        label: 'Upgrade Centre & Packs',
        description: 'Declarative connectors & rule packs',
        tab: 'upgrades',
        upgradeSubTab: 'packs',
        icon: Wrench,
        starter: false,
      },
      {
        id: 'tools:business_retail',
        label: 'Business & Retail',
        description: 'Retail intelligence, supplier ledger & diagnosis',
        tab: 'business_retail',
        icon: Store,
        starter: true,
      },
      {
        id: 'tools:trading',
        label: 'Trading & Strategy Lab',
        description: 'OHLCV market feeds & backtests',
        tab: 'ascent_hub',
        ascentSection: 'trading',
        icon: TrendingUp,
        starter: false,
      },
    ],
  },
  {
    id: 'settings_more',
    label: 'Settings and More',
    icon: Settings,
    defaultExpanded: false,
    primaryItemId: 'settings_more:upgrades',
    items: [
      {
        id: 'settings_more:upgrades',
        label: 'Upgrade Centre & Packs',
        description: 'Import JSON packs, scanners & connectors',
        tab: 'upgrades',
        upgradeSubTab: 'packs',
        icon: Wrench,
        starter: true,
      },
      {
        id: 'settings_more:apk',
        label: 'HTML to APK Builder',
        description: 'Export standalone Android bundle',
        tab: 'apk',
        icon: Smartphone,
        starter: true,
      },
      {
        id: 'settings_more:setup',
        label: 'ASCENT Permissions & Feeds',
        description: 'Location, market polling & quiet hours',
        tab: 'ascent_hub',
        ascentSection: 'ascent_settings',
        icon: SlidersHorizontal,
        starter: true,
      },
      {
        id: 'settings_more:qr',
        label: 'Regenerative QR Share',
        description: 'Offline chunked QR case transfer',
        tab: 'qr_distribution',
        icon: QrCode,
        starter: false,
      },
      {
        id: 'settings_more:mesh',
        label: 'Local Mesh & P2P Portal',
        description: 'Local network discovery & peer sync',
        tab: 'mesh_portal',
        icon: Wifi,
        starter: false,
      },
      {
        id: 'settings_more:pictures',
        label: 'Picture Finder & Studio',
        description: 'Search verifiable imagery & develop layers',
        tab: 'picture_finder',
        icon: Camera,
        starter: false,
      },
    ],
  },
];

export function matchesLeftNavItem(
  item: LeftNavDestination,
  ctx: {
    tab: TabKey;
    ascentSection?: AscentSectionKey;
    adreSubTab?: AdreSubTabKey;
    upgradeSubTab?: UpgradeSubTabKey;
  }
): boolean {
  if (item.tab !== ctx.tab) return false;
  if (item.tab === 'ascent_hub') {
    const activeAscent = ctx.ascentSection || 'overview';
    if (item.id === 'intelligence:tasks_alerts') {
      return ['task_manager', 'alerts', 'cross_domain', 'research_bridge', 'archive_bridge', 'recommendations'].includes(
        activeAscent
      );
    }
    if (item.id === 'tools:trading' || item.id === 'intelligence:trading') {
      return activeAscent === 'trading' || activeAscent === 'strategy_lab';
    }
    if (item.id === 'intelligence:weather') {
      return activeAscent === 'weather' || activeAscent === 'environmental';
    }
    return item.ascentSection === activeAscent;
  }
  if (item.tab === 'adre') {
    return item.adreSubTab === (ctx.adreSubTab || 'studio');
  }
  if (item.tab === 'upgrades') {
    const activeSub = ctx.upgradeSubTab || 'university';
    return item.upgradeSubTab === activeSub;
  }
  return true;
}

export function findActiveSectionAndItem(ctx: {
  tab: TabKey;
  ascentSection?: AscentSectionKey;
  adreSubTab?: AdreSubTabKey;
  upgradeSubTab?: UpgradeSubTabKey;
}): { section: LeftNavSection; item: LeftNavDestination } {
  for (const section of LEFT_NAV_SECTIONS) {
    for (const item of section.items) {
      if (matchesLeftNavItem(item, ctx)) {
        return { section, item };
      }
    }
  }
  return { section: LEFT_NAV_SECTIONS[0], item: LEFT_NAV_SECTIONS[0].items[0] };
}
