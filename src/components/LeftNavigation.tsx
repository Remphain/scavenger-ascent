import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Command,
  Compass,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Search,
  X,
} from 'lucide-react';
import type { AscentSectionKey } from '../types/ascent.ts';
import type { TabKey } from '../types/investigation.ts';
import type { ExperienceMode } from '../lib/workspacePrefs.ts';
import {
  findActiveSectionAndItem,
  LEFT_NAV_SECTIONS,
  matchesLeftNavItem,
  type AdreSubTabKey,
  type LeftNavDestination,
  type UpgradeSubTabKey,
} from '../lib/navigation.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface LeftNavigationProps {
  brandName: string;
  activeTab: TabKey;
  ascentSection?: AscentSectionKey;
  adreSubTab?: AdreSubTabKey;
  upgradeSubTab?: UpgradeSubTabKey;
  educationDoor?: 'none' | 'School (Gr 1–12)' | 'University & College' | 'Lifelong Learning';
  archivedCasesCount: number;
  openCasesCount?: number;
  educationCount?: number;
  pendingDocsCount: number;
  runtimeMode: 'server' | 'standalone';
  isProbingMode: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  onToggleCollapse: () => void;
  onStartResizeSidebar: (e: React.MouseEvent) => void;
  onSelectDestination: (dest: LeftNavDestination) => void;
  onOpenQuickFind: () => void;
  onOpenJumpBar: () => void;
  onOpenGuide: () => void;
  onOpenInspector: () => void;
  onReprobeRuntimeMode: () => void;
  guideProgressText?: string | null;
  experienceMode: ExperienceMode;
  onToggleExperienceMode: () => void;
  hideDesktopRail?: boolean;
}

export const LeftNavigation: React.FC<LeftNavigationProps> = ({
  brandName,
  activeTab,
  ascentSection,
  adreSubTab,
  upgradeSubTab,
  educationDoor,
  archivedCasesCount,
  openCasesCount = 0,
  educationCount = 0,
  pendingDocsCount,
  runtimeMode,
  isProbingMode,
  mobileOpen,
  onCloseMobile,
  sidebarCollapsed,
  sidebarWidth,
  onToggleCollapse,
  onStartResizeSidebar,
  onSelectDestination,
  onOpenQuickFind,
  onOpenJumpBar,
  onOpenGuide,
  onOpenInspector,
  onReprobeRuntimeMode,
  guideProgressText,
  experienceMode,
  onToggleExperienceMode,
  hideDesktopRail = false,
}) => {
  const activeRoute = findActiveSectionAndItem({
    tab: activeTab,
    ascentSection,
    adreSubTab,
    upgradeSubTab,
    educationDoor,
  });

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const sec of LEFT_NAV_SECTIONS) {
      initial[sec.id] = Boolean(sec.defaultExpanded || sec.id === activeRoute.section.id);
    }
    return initial;
  });

  // Automatically expand the category containing the active route on initial load only
  useEffect(() => {
    setExpandedSections((prev) => {
      if (prev[activeRoute.section.id] !== undefined) return prev;
      return { ...prev, [activeRoute.section.id]: true };
    });
  }, [activeRoute.section.id]);

  // When switching to Show all tools ('advanced'), expand sections containing additional tools so they appear immediately
  useEffect(() => {
    if (experienceMode === 'advanced') {
      setExpandedSections((prev) => ({
        ...prev,
        investigate: true,
        education: true,
        tools: true,
        settings_more: true,
      }));
    }
  }, [experienceMode]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onCloseMobile]);

  const toggleSection = (sectionId: string) => {
    setExpandedSections((prev) => {
      const willExpand = !prev[sectionId];
      if (willExpand) {
        setTimeout(() => {
          const el = document.getElementById(`nav-sec-${sectionId}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 50);
      }
      return { ...prev, [sectionId]: willExpand };
    });
  };

  const renderBadgeText = (dest: LeftNavDestination): string | null => {
    if (dest.badgeType === 'archive_count' && archivedCasesCount > 0) {
      return String(archivedCasesCount);
    }
    if (dest.badgeType === 'open_count' && openCasesCount > 0) {
      return String(openCasesCount);
    }
    if (dest.badgeType === 'education_count' && educationCount > 0) {
      return String(educationCount);
    }
    if (dest.badgeType === 'pending_docs' && pendingDocsCount > 0) {
      return String(pendingDocsCount);
    }
    return null;
  };

  const visibleSections = LEFT_NAV_SECTIONS.map((sec) => {
    const isSimple = experienceMode !== 'advanced';
    const items = isSimple ? sec.items.filter((it) => it.starter !== false) : sec.items;
    return { ...sec, items };
  }).filter((sec) => sec.items.length > 0);

  const hiddenCount =
    experienceMode !== 'advanced'
      ? LEFT_NAV_SECTIONS.reduce(
          (sum, sec) => sum + sec.items.filter((it) => it.starter === false).length,
          0
        )
      : 0;

  const renderAccordionBody = (isMobile: boolean) => (
    <div className="space-y-1.5">
      {visibleSections.map((section) => {
        const SectionIcon = section.icon;
        const isSectionActive = activeRoute.section.id === section.id;
        const isExpanded = Boolean(expandedSections[section.id]);
        const primaryItem =
          section.items.find((it) => it.id === section.primaryItemId) || section.items[0];

        return (
          <div key={section.id} id={`nav-sec-${section.id}`} className="space-y-0.5">
            <div
              className={`flex items-center rounded-lg transition-colors ${
                isSectionActive
                  ? 'bg-slate-100/90 dark:bg-[#2A2E39]/70 text-slate-900 dark:text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-[#2A2E39]/40'
              }`}
            >
              {/* Tapping category label navigates directly to primary item if single-item or expands/navigates cleanly */}
              <button
                type="button"
                onClick={() => {
                  if (section.items.length === 1) {
                    onSelectDestination(primaryItem);
                    if (isMobile) onCloseMobile();
                  } else {
                    toggleSection(section.id);
                  }
                }}
                aria-expanded={section.items.length > 1 ? isExpanded : undefined}
                className="flex-1 flex items-center gap-2.5 px-2.5 py-2.5 lg:py-2 text-left text-xs font-semibold min-h-[44px] lg:min-h-0 min-w-0"
              >
                <SectionIcon
                  className={`w-4 h-4 shrink-0 ${
                    isSectionActive
                      ? 'text-[#2962FF] dark:text-[#60A5FA]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="truncate flex-1">{section.label}</span>
                {section.items.length > 1 && (
                  <span className="text-[11px] font-mono-tabular text-slate-400 dark:text-slate-500 shrink-0">
                    {section.items.length}
                  </span>
                )}
              </button>

              {section.items.length > 1 && (
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-label={isExpanded ? `Collapse ${section.label}` : `Expand ${section.label}`}
                  className="p-2.5 lg:p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 min-w-[40px] min-h-[44px] lg:min-w-0 lg:min-h-0 flex items-center justify-center shrink-0"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            {isExpanded && section.items.length > 1 && (
              <div className="pl-3 ml-3 border-l border-slate-200 dark:border-[#2A2E39] space-y-0.5 py-0.5">
                {section.items.map((item) => {
                  const ItemIcon = item.icon;
                  const active = matchesLeftNavItem(item, {
                    tab: activeTab,
                    ascentSection,
                    adreSubTab,
                    upgradeSubTab,
                    educationDoor,
                  });
                  const badge = renderBadgeText(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectDestination(item);
                        if (isMobile) onCloseMobile();
                      }}
                      title={item.description || item.label}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2.5 lg:py-1.5 rounded-md text-xs transition-colors min-h-[44px] lg:min-h-0 text-left ${
                        active
                          ? 'bg-[#2962FF]/12 text-[#2962FF] dark:bg-[#2962FF]/20 dark:text-[#60A5FA] font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39]/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ItemIcon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active
                              ? 'text-[#2962FF] dark:text-[#60A5FA]'
                              : 'text-slate-400 dark:text-slate-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badge && (
                        <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      <div className="pt-2 border-t border-slate-200 dark:border-[#2A2E39] space-y-1">
        <button
          type="button"
          onClick={() => {
            if (experienceMode !== 'advanced') {
              setExpandedSections((prev) => ({
                ...prev,
                investigate: true,
                report: true,
                education: true,
                tools: true,
                settings_more: true,
              }));
            }
            onToggleExperienceMode();
          }}
          className="w-full px-2.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39]/60 hover:text-slate-900 dark:hover:text-white text-left transition-colors min-h-[38px] whitespace-nowrap truncate"
        >
          {experienceMode !== 'advanced'
            ? `Open Advanced Mode (+${hiddenCount} tools)`
            : 'Return to Simple / Guided'}
        </button>
        {experienceMode === 'advanced' && (
          <button
            type="button"
            onClick={() => {
              const allOpen = visibleSections.every((s) => Boolean(expandedSections[s.id]));
              const nextState = !allOpen;
              const next: Record<string, boolean> = {};
              for (const s of visibleSections) {
                next[s.id] = nextState;
              }
              setExpandedSections(next);
            }}
            className="w-full px-2.5 py-1.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#2A2E39]/60 hover:text-slate-900 dark:hover:text-white text-left transition-colors whitespace-nowrap truncate"
          >
            {visibleSections.every((s) => Boolean(expandedSections[s.id]))
              ? 'Collapse all sections'
              : 'Expand all sections'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* DESKTOP: Persistent Sticky Left-Side Vertical Navigation */}
      {!hideDesktopRail && (sidebarCollapsed ? (
        <aside
          aria-label="Collapsed primary navigation"
          className="print:hidden hidden lg:flex flex-col sticky top-14 h-[calc(100vh-3.5rem)] w-[62px] shrink-0 bg-[#FFFFFF] dark:bg-[#1E222D] border-r border-[#E2E8F0] dark:border-[#2A2E39] py-3 items-center justify-between z-20"
        >
          <div className="flex flex-col items-center gap-1.5 w-full px-1.5 overflow-y-auto">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand left navigation"
              aria-label="Expand left navigation"
              className="w-10 h-10 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39] flex items-center justify-center mb-1"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>

            {LEFT_NAV_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeRoute.section.id === sec.id;
              const primaryItem =
                sec.items.find((it) => it.id === sec.primaryItemId) || sec.items[0];
              return (
                <button
                  key={sec.id}
                  type="button"
                  title={`${sec.label} (click to open ${primaryItem.label})`}
                  aria-label={sec.label}
                  onClick={() => {
                    onSelectDestination(primaryItem);
                    setExpandedSections((prev) => ({ ...prev, [sec.id]: true }));
                  }}
                  className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-[#2962FF] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-1.5 pt-2 border-t border-[#E2E8F0] dark:border-[#2A2E39] w-full px-1.5">
            <button
              type="button"
              onClick={onOpenJumpBar}
              title="Quick Jump & Command"
              aria-label="Quick Jump"
              className="w-10 h-10 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39] flex items-center justify-center"
            >
              <Command className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              title="Directions & Guide"
              aria-label="Directions & Guide"
              className="w-10 h-10 rounded-lg text-[#2962FF] hover:bg-blue-50 dark:hover:bg-blue-950/30 flex items-center justify-center"
            >
              <Compass className="w-4 h-4" />
            </button>
          </div>
        </aside>
      ) : (
        <aside
          style={{ width: sidebarWidth }}
          aria-label="Primary vertical navigation"
          className="print:hidden hidden lg:flex flex-col sticky top-14 h-[calc(100vh-3.5rem)] shrink-0 bg-[#FFFFFF] dark:bg-[#1E222D] border-r border-[#E2E8F0] dark:border-[#2A2E39] relative z-20"
        >
          {/* Sidebar Header Utility */}
          <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenQuickFind}
              className="flex-1 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-xs text-slate-500 dark:text-slate-400 hover:border-[#2962FF] transition-colors min-w-0"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Search className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                <span className="truncate">Find section...</span>
              </span>
              <kbd className="text-[10px] font-mono-tabular opacity-75 shrink-0">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse navigation rail"
              aria-label="Collapse navigation rail"
              className="p-1.5 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2A2E39] shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Expandable Section Hierarchy */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-2" aria-label="Investigation sections">
            {renderAccordionBody(false)}
          </nav>

          {/* Sidebar Footer Actions */}
          <div className="p-3 border-t border-[#E2E8F0] dark:border-[#2A2E39] space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onOpenJumpBar}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] font-medium whitespace-nowrap"
              >
                <Command className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                <span>Jump</span>
              </button>
              <button
                type="button"
                onClick={onOpenGuide}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] font-medium whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                <span>{guideProgressText ? `Guide ${guideProgressText}` : 'Guide'}</span>
              </button>
            </div>
            <PWAInstallButton />
          </div>

          {/* Desktop Horizontal Resize Handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize navigation rail"
            onMouseDown={onStartResizeSidebar}
            title="Drag to resize navigation rail"
            className="hidden lg:block absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-[#2962FF]/40 transition-colors"
          />
        </aside>
      ))}

      {/* MOBILE & TABLET (< lg): Persistent Left-Side Slide-In Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Left navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[min(312px,86vw)] max-w-full h-full bg-[#FFFFFF] dark:bg-[#1E222D] border-r border-[#E2E8F0] dark:border-[#2A2E39] flex flex-col shadow-2xl">
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                  {brandName}
                </div>
                <button
                  type="button"
                  onClick={onReprobeRuntimeMode}
                  disabled={isProbingMode}
                  className="text-[11px] text-slate-500 dark:text-slate-400 hover:underline text-left"
                >
                  {isProbingMode
                    ? 'Checking connection...'
                    : runtimeMode === 'server'
                    ? 'Full Mode · Proxy connected'
                    : 'Standalone Mode · Offline local'}
                </button>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-3.5 pt-3 pb-2 space-y-2 border-b border-[#E2E8F0] dark:border-[#2A2E39]">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenQuickFind();
                }}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-xs text-slate-600 dark:text-slate-300 min-h-[44px]"
              >
                <Search className="w-4 h-4 text-[#2962FF] shrink-0" />
                <span className="truncate">Find tools, cases, entities...</span>
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-2 pb-24" aria-label="Mobile sections">
              {renderAccordionBody(true)}
            </nav>

            <div className="p-3 border-t border-[#E2E8F0] dark:border-[#2A2E39] space-y-2 bg-slate-50/70 dark:bg-[#131722]/70">
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenJumpBar();
                  }}
                  className="flex items-center justify-center gap-1 px-2 py-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 font-medium min-h-[44px]"
                >
                  <Command className="w-3.5 h-3.5 text-[#2962FF]" />
                  <span>Jump</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenGuide();
                  }}
                  className="flex items-center justify-center gap-1 px-2 py-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 font-medium min-h-[44px]"
                >
                  <Compass className="w-3.5 h-3.5 text-[#2962FF]" />
                  <span>Guide</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenInspector();
                  }}
                  className="flex items-center justify-center gap-1 px-2 py-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 font-medium min-h-[44px]"
                >
                  <PanelRightOpen className="w-3.5 h-3.5 text-[#2962FF]" />
                  <span>Inspect</span>
                </button>
              </div>
              <PWAInstallButton />
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
