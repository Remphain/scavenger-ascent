import type React from 'react';
import {
  Archive,
  BookOpen,
  Bot,
  CalendarClock,
  Camera,
  Clock,
  Cpu,
  FileSearch,
  FileText,
  Flame,
  FolderOpen,
  Globe,
  GraduationCap,
  Layers,
  MapPin,
  Mic,
  QrCode,
  Scale,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Store,
  TrendingUp,
  Wifi,
  Wrench,
} from 'lucide-react';
import type { AscentSectionKey } from '../types/ascent.ts';
import type { TabKey } from '../types/investigation.ts';

export type AdreSubTabKey = 'studio' | 'forage' | 'tutor' | 'chat' | 'status';
export type UpgradeSubTabKey =
  | 'university'
  | 'school'
  | 'academy'
  | 'buu_updater'
  | 'packs'
  | 'nervous_system'
  | 'evolution'
  | 'diagnosis'
  | 'memory_loop';

export interface LeftNavDestination {
  id: string;
  label: string;
  description?: string;
  tab: TabKey;
  ascentSection?: AscentSectionKey;
  adreSubTab?: AdreSubTabKey;
  upgradeSubTab?: UpgradeSubTabKey;
  educationDoor?: 'none' | 'School (Gr 1–12)' | 'University & College' | 'Lifelong Learning';
  icon: React.ComponentType<{ className?: string }>;
  starter?: boolean;
  badgeType?: 'archive_count' | 'pending_docs' | 'open_count' | 'education_count';
}

export interface LeftNavSection {
  id: 'investigate' | 'report' | 'education' | 'tools' | 'settings_more';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultExpanded?: boolean;
  primaryItemId: string;
  items: LeftNavDestination[];
}

/**
 * Five destinations only (section 5.A). Nothing deleted — secondary rooms live under More.
 */
export const LEFT_NAV_SECTIONS: LeftNavSection[] = [
  {
    id: 'investigate',
    label: 'Investigate',
    icon: FileSearch,
    defaultExpanded: true,
    primaryItemId: 'investigate:evidence',
    items: [
      {
        id: 'investigate:clarity_map',
        label: 'Clarity Map',
        description: 'Quiet view of what we know, counter-evidence, confidence & unknowns',
        tab: 'clarity_map',
        icon: Scale,
        starter: true,
      },
      {
        id: 'investigate:sources',
        label: 'Sources',
        description: 'Add documents, search public records, or paste links',
        tab: 'sources',
        icon: FileSearch,
        starter: true,
        badgeType: 'pending_docs',
      },
      {
        id: 'investigate:evidence',
        label: 'Evidence Line',
        description: 'Step 0 actors, Claims → Origin → Independence → Timing → Drivers → Grade → Story',
        tab: 'evidence',
        icon: Scale,
        starter: true,
      },
      {
        id: 'investigate:scav_3d',
        label: '3D Visualisation Studio',
        description: 'Interactive 3D networks, globe, chronology, corpus and architecture with PBR materials',
        tab: 'scav_3d',
        icon: Globe,
        starter: true,
      },
      {
        id: 'investigate:chronology',
        label: 'Chronology',
        description: 'Timeline events and Squeeze-Through trace',
        tab: 'chronology',
        icon: CalendarClock,
        starter: true,
      },
      {
        id: 'investigate:narrative',
        label: 'Narrative',
        description: 'Compare framing and spot missing facts across sources',
        tab: 'narrative',
        icon: Layers,
        starter: true,
      },
      {
        id: 'investigate:audit',
        label: 'Audit',
        description: 'Readable decision log, schema & JSON backups',
        tab: 'audit',
        icon: Shield,
        starter: true,
      },
      {
        id: 'investigate:archive',
        label: 'Archive',
        description: 'Switch, reopen, or inspect saved investigations',
        tab: 'archive',
        icon: Archive,
        starter: true,
        badgeType: 'archive_count',
      },
      {
        id: 'investigate:globe',
        label: 'Globe',
        description: 'Shared provenance graph globe with typed arcs & flags',
        tab: 'globe',
        icon: Globe,
        starter: false,
      },
      {
        id: 'investigate:spacetime',
        label: 'Space-Time',
        description: 'Events by place and date with scrubber & spread path',
        tab: 'spacetime',
        icon: Clock,
        starter: false,
      },
    ],
  },
  {
    id: 'report',
    label: 'Report',
    icon: FileText,
    defaultExpanded: false,
    primaryItemId: 'report:overview',
    items: [
      {
        id: 'report:overview',
        label: 'Overview',
        description: 'Active dossier desk, Playbook plan & open counts',
        tab: 'overview',
        icon: BookOpen,
        starter: true,
      },
      {
        id: 'report:report',
        label: 'Report',
        description: 'Sourced findings, critique & Markdown export',
        tab: 'report',
        icon: FileText,
        starter: true,
      },
    ],
  },
  {
    id: 'education',
    label: 'Education',
    icon: GraduationCap,
    defaultExpanded: false,
    primaryItemId: 'education:hub',
    items: [
      {
        id: 'education:hub',
        label: 'Education Hub',
        description: 'Andre Companion, three open doors & study tools',
        tab: 'education',
        icon: GraduationCap,
        starter: false,
        badgeType: 'education_count',
      },
      {
        id: 'education:andre',
        label: 'Andre Tutor',
        description: 'Single Socratic companion (assessed-work boundary, learning ledger, level dial)',
        tab: 'education',
        educationDoor: 'none',
        icon: GraduationCap,
        starter: false,
      },
      {
        id: 'education:lifelong',
        label: 'Lifelong Learning',
        description: 'Investigation Academy & continuing research methods',
        tab: 'education',
        educationDoor: 'Lifelong Learning',
        icon: BookOpen,
        starter: false,
      },
      {
        id: 'education:studio',
        label: 'ADRE Studio & PDFs',
        description: 'Read, annotate & track what was actually inspected',
        tab: 'adre',
        adreSubTab: 'studio',
        icon: Layers,
        starter: false,
      },
      {
        id: 'education:forage',
        label: 'ADRE Forage & Chat',
        description: 'arXiv / PubMed gateways, manual link-out & study chat',
        tab: 'adre',
        adreSubTab: 'forage',
        icon: Search,
        starter: false,
      },
      {
        id: 'education:school',
        label: 'School (Gr 1–12)',
        description: 'Open door — no prerequisites, any order',
        tab: 'upgrades',
        upgradeSubTab: 'school',
        icon: BookOpen,
        starter: false,
      },
      {
        id: 'education:university',
        label: 'University & College',
        description: 'Open door — no prerequisites, any order',
        tab: 'upgrades',
        upgradeSubTab: 'university',
        icon: BookOpen,
        starter: false,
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
        description: 'Speech/text checks + merged WIT checker; saves flags to Evidence',
        tab: 'tea_room',
        icon: Flame,
        starter: false,
      },
      {
        id: 'tools:sa_local',
        label: 'SA Cities & Growth',
        description: 'Geolocate in SA, inspect townships & cities, thriving sectors & opportunities',
        tab: 'ascent_hub',
        ascentSection: 'local_sa',
        icon: MapPin,
        starter: false,
      },
      {
        id: 'tools:audio',
        label: 'Audio',
        description: 'Audio capture & transcript review',
        tab: 'audio',
        icon: Mic,
        starter: false,
      },
    ],
  },
  {
    id: 'settings_more',
    label: 'Settings & More',
    icon: Settings,
    defaultExpanded: false,
    primaryItemId: 'settings_more:settings',
    items: [
      {
        id: 'settings_more:settings',
        label: 'Settings, Version & Offline Report',
        description: 'Single version, offline capability report, budget & constitution',
        tab: 'settings_hub',
        icon: Settings,
        starter: true,
      },
      {
        id: 'settings_more:improvements',
        label: 'Self-Improvement & Playbooks',
        description: 'Playbook router, replay loop & proposal cards',
        tab: 'upgrades',
        upgradeSubTab: 'nervous_system',
        icon: Cpu,
        starter: false,
      },
      {
        id: 'settings_more:memory_loop',
        label: 'Memory Vault & 7-Test Loop',
        description: 'Records, Notes, Lessons, 6-step improvement approval & under-18 privacy gate',
        tab: 'upgrades',
        upgradeSubTab: 'memory_loop',
        icon: Shield,
        starter: false,
      },
      {
        id: 'settings_more:upgrades',
        label: 'Upgrade Centre',
        description: 'Owner-approved packs & connectors (nothing auto-installs)',
        tab: 'upgrades',
        upgradeSubTab: 'packs',
        icon: Wrench,
        starter: false,
      },
      {
        id: 'settings_more:apk',
        label: 'APK Builder',
        description: 'Export standalone HTML or configure Android bundle',
        tab: 'apk',
        icon: Smartphone,
        starter: false,
      },
      {
        id: 'settings_more:setup',
        label: 'Setup (Weather & Alerts)',
        description: 'Location, feeds & quiet hours',
        tab: 'ascent_hub',
        ascentSection: 'ascent_settings',
        icon: SlidersHorizontal,
        starter: false,
      },
      {
        id: 'settings_more:library',
        label: 'Library & Files',
        description: 'Local files, folders & backups',
        tab: 'library',
        icon: FolderOpen,
        starter: false,
      },
      {
        id: 'settings_more:ai_engine',
        label: 'AI Model Router',
        description: 'Free-tier routing health (needs server for live calls)',
        tab: 'ai_engine',
        icon: Bot,
        starter: false,
      },
      {
        id: 'settings_more:photo_studio',
        label: 'Photo Studio',
        description: 'Inspect images & crop layers (AI pictures stay outside Evidence)',
        tab: 'photo_studio',
        icon: Camera,
        starter: false,
      },
      {
        id: 'settings_more:pictures',
        label: 'Picture Finder',
        description: 'Search public imagery',
        tab: 'picture_finder',
        icon: Camera,
        starter: false,
      },
      {
        id: 'settings_more:business_retail',
        label: 'Business & Retail',
        description: 'Retail intelligence & supplier ledger',
        tab: 'business_retail',
        icon: Store,
        starter: false,
      },
      {
        id: 'settings_more:trading',
        label: 'Trading & Strategy Lab',
        description: 'OHLCV feeds & simulations',
        tab: 'ascent_hub',
        ascentSection: 'trading',
        icon: TrendingUp,
        starter: false,
      },
      {
        id: 'settings_more:qr',
        label: 'QR Share',
        description: 'Offline chunked QR case transfer',
        tab: 'qr_distribution',
        icon: QrCode,
        starter: false,
      },
      {
        id: 'settings_more:mesh',
        label: 'Local Mesh & P2P',
        description: 'Local network discovery & peer sync',
        tab: 'mesh_portal',
        icon: Wifi,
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
    educationDoor?: 'none' | 'School (Gr 1–12)' | 'University & College' | 'Lifelong Learning';
  }
): boolean {
  if (ctx.tab === 'wit' && item.tab === 'tea_room') return true;
  if (item.tab !== ctx.tab) return false;
  if (item.tab === 'education') {
    if (item.educationDoor !== undefined) {
      return item.educationDoor === (ctx.educationDoor || 'none');
    }
    return ctx.educationDoor === undefined;
  }
  if (item.tab === 'ascent_hub') {
    const activeAscent = ctx.ascentSection || 'overview';
    if (item.id === 'settings_more:trading') {
      return activeAscent === 'trading' || activeAscent === 'strategy_lab';
    }
    return item.ascentSection === activeAscent;
  }
  if (item.tab === 'adre') {
    return item.adreSubTab === (ctx.adreSubTab || 'studio');
  }
  if (item.tab === 'upgrades') {
    const activeSub = ctx.upgradeSubTab || 'packs';
    return item.upgradeSubTab === activeSub;
  }
  return true;
}

export function findActiveSectionAndItem(ctx: {
  tab: TabKey;
  ascentSection?: AscentSectionKey;
  adreSubTab?: AdreSubTabKey;
  upgradeSubTab?: UpgradeSubTabKey;
  educationDoor?: 'none' | 'School (Gr 1–12)' | 'University & College' | 'Lifelong Learning';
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
