import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Compass,
  Database,
  FileText,
  GitBranch,
  Layers,
  Package,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { DeclarativePack } from '../lib/declarativePacks.ts';
import type { AscentSectionKey } from '../types/ascent.ts';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';
import type { AdreSubTabKey, UpgradeSubTabKey } from '../lib/navigation.ts';

export interface QuickFindNavGroup {
  title: string;
  items: Array<{
    id?: string;
    key: TabKey;
    label: string;
    osTag: string;
    ascentSection?: AscentSectionKey;
    adreSubTab?: AdreSubTabKey;
    upgradeSubTab?: UpgradeSubTabKey;
  }>;
}

interface QuickFindEntry {
  id: string;
  category:
    | 'Navigation'
    | 'ASCENT Modules'
    | 'ADRE Workspace'
    | 'Investigations'
    | 'Sources & Docs'
    | 'Entities'
    | 'Relationships'
    | 'Timeline'
    | 'Squeeze Through'
    | 'Upgrade Packs'
    | 'Actions';
  title: string;
  subtitle: string;
  keywords: string;
  run: () => void;
}

interface QuickFindModalProps {
  open: boolean;
  onClose: () => void;
  navGroups: QuickFindNavGroup[];
  cases: InvestigationCase[];
  activeCase: InvestigationCase | null;
  installedPacks: DeclarativePack[];
  darkMode: boolean;
  onNavigate: (
    tab: TabKey,
    opts?: {
      ascentSection?: AscentSectionKey;
      adreSubTab?: AdreSubTabKey;
      upgradeSubTab?: UpgradeSubTabKey;
    }
  ) => void;
  onSelectCase: (caseId: string) => void;
  onToggleTheme: () => void;
  onRequestClearActive: () => void;
  onTriggerBuuUpdater: () => void;
}

const ASCENT_SUBMODULES: Array<{
  id: string;
  title: string;
  subtitle: string;
  tab: TabKey;
  ascentSection: AscentSectionKey;
}> = [
  { id: 'ascent-assistant', title: 'ASCENT Assistant', subtitle: 'Briefings, task execution & natural commands', tab: 'ascent_hub', ascentSection: 'assistant' },
  { id: 'ascent-tasks', title: 'ASCENT Tasks & Routines', subtitle: 'Scheduled monitoring & background checks', tab: 'ascent_hub', ascentSection: 'task_manager' },
  { id: 'ascent-trading-intel', title: 'ASCENT Trading Intel', subtitle: 'Market structure & feeds', tab: 'ascent_hub', ascentSection: 'trading' },
  { id: 'ascent-strategy-lab', title: 'ASCENT Strategy Lab', subtitle: 'Backtesting & strategy parameters', tab: 'ascent_hub', ascentSection: 'strategy_lab' },
  { id: 'ascent-trading-desk', title: 'ASCENT Trading Desk', subtitle: 'Paper positions & execution simulator', tab: 'ascent_hub', ascentSection: 'trading_desk' },
  { id: 'ascent-weather', title: 'ASCENT Worldwide Weather', subtitle: 'Global city forecasts & severe weather watch', tab: 'ascent_hub', ascentSection: 'weather' },
  { id: 'ascent-hazards', title: 'ASCENT Environmental Hazards', subtitle: 'USGS quakes & NASA EONET hazard feed', tab: 'ascent_hub', ascentSection: 'environmental' },
  { id: 'ascent-global', title: 'ASCENT Global Intelligence', subtitle: 'Regional signal aggregation', tab: 'ascent_hub', ascentSection: 'global_monitor' },
  { id: 'ascent-cross-domain', title: 'ASCENT Cross-Domain Analysis', subtitle: 'Cross-feed correlation & Monte Carlo baseline', tab: 'ascent_hub', ascentSection: 'cross_domain' },
  { id: 'ascent-alerts', title: 'ASCENT Alerts Center', subtitle: 'Risk, hazard & task alerts', tab: 'ascent_hub', ascentSection: 'alerts' },
  { id: 'ascent-settings', title: 'ASCENT Permissions & Settings', subtitle: 'Polling permissions & panel order', tab: 'ascent_hub', ascentSection: 'ascent_settings' },
];

const ADRE_SUBMODULES: Array<{
  id: string;
  title: string;
  subtitle: string;
  adreSubTab: AdreSubTabKey;
}> = [
  { id: 'adre-studio', title: 'ADRE Narrative Studio', subtitle: 'Script ingestion & dramatic structure profiles', adreSubTab: 'studio' },
  { id: 'adre-forage', title: 'ADRE Source Forage', subtitle: 'Public reference & literary corpus lookup', adreSubTab: 'forage' },
  { id: 'adre-tutor', title: 'Andre Tutor', subtitle: 'Script writing craft & discipline guidance', adreSubTab: 'tutor' },
  { id: 'adre-chat', title: 'ADRE Chat', subtitle: 'Natural conversation grounded across loaded scripts', adreSubTab: 'chat' },
  { id: 'adre-glossary', title: 'ADRE Status & Glossary', subtitle: 'Language register notes & learned expressions', adreSubTab: 'status' },
];

function categoryIcon(cat: QuickFindEntry['category']) {
  switch (cat) {
    case 'Navigation':
    case 'ASCENT Modules':
      return <Compass className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
    case 'ADRE Workspace':
      return <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />;
    case 'Investigations':
      return <Archive className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'Sources & Docs':
      return <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'Entities':
      return <Users className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />;
    case 'Relationships':
      return <GitBranch className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />;
    case 'Timeline':
    case 'Squeeze Through':
      return <Database className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />;
    case 'Upgrade Packs':
      return <Package className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />;
    default:
      return <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  }
}

export const QuickFindModal: React.FC<QuickFindModalProps> = ({
  open,
  onClose,
  navGroups,
  cases,
  activeCase,
  installedPacks,
  darkMode,
  onNavigate,
  onSelectCase,
  onToggleTheme,
  onRequestClearActive,
  onTriggerBuuUpdater,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allEntries = useMemo<QuickFindEntry[]>(() => {
    const entries: QuickFindEntry[] = [];
    const seenIds = new Set<string>();

    const pushEntry = (entry: QuickFindEntry) => {
      let finalId = entry.id;
      if (seenIds.has(finalId)) {
        let counter = 2;
        while (seenIds.has(`${finalId}-${counter}`)) {
          counter++;
        }
        finalId = `${finalId}-${counter}`;
      }
      seenIds.add(finalId);
      entries.push({ ...entry, id: finalId });
    };

    // 1. All primary navigation tabs & sub-destinations
    for (const g of navGroups) {
      for (const item of g.items) {
        const subPart = item.ascentSection
          ? `:${item.ascentSection}`
          : item.adreSubTab
          ? `:${item.adreSubTab}`
          : item.upgradeSubTab
          ? `:${item.upgradeSubTab}`
          : '';
        const rawId = item.id ? `nav:${item.id}` : `nav:${item.key}${subPart}:${item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        pushEntry({
          id: rawId,
          category: 'Navigation',
          title: item.label,
          subtitle: `${g.title} · ${item.osTag}`,
          keywords: `${item.label} ${g.title} ${item.osTag} ${item.key} ${item.ascentSection || ''} ${item.adreSubTab || ''} ${item.upgradeSubTab || ''}`,
          run: () =>
            onNavigate(item.key, {
              ascentSection: item.ascentSection,
              adreSubTab: item.adreSubTab,
              upgradeSubTab: item.upgradeSubTab,
            }),
        });
      }
    }

    // 2. ASCENT 12 sub-modules
    for (const mod of ASCENT_SUBMODULES) {
      pushEntry({
        id: mod.id,
        category: 'ASCENT Modules',
        title: mod.title,
        subtitle: mod.subtitle,
        keywords: `ascent ${mod.title} ${mod.subtitle} ${mod.tab} ${mod.ascentSection}`,
        run: () => onNavigate(mod.tab, { ascentSection: mod.ascentSection }),
      });
    }

    // 3. ADRE sub-tabs
    for (const mod of ADRE_SUBMODULES) {
      pushEntry({
        id: mod.id,
        category: 'ADRE Workspace',
        title: mod.title,
        subtitle: mod.subtitle,
        keywords: `adre ${mod.title} ${mod.subtitle} ${mod.adreSubTab} script tutor chat forage glossary`,
        run: () => onNavigate('adre', { adreSubTab: mod.adreSubTab }),
      });
    }

    // 4. All Investigations (active + archived)
    for (const c of cases) {
      pushEntry({
        id: `case:${c.id}`,
        category: 'Investigations',
        title: c.title,
        subtitle: `${c.status} · ${c.docs?.length || 0} docs · ${c.edges?.length || 0} links`,
        keywords: `case investigation dossier ${c.title} ${c.question || ''} ${c.status}`,
        run: () => {
          onSelectCase(c.id);
          onNavigate('overview');
        },
      });
    }

    // 5. Active case documents/sources
    if (activeCase) {
      for (const d of activeCase.docs || []) {
        pushEntry({
          id: `doc:${d.id}`,
          category: 'Sources & Docs',
          title: d.title,
          subtitle: `${d.provider || d.root || 'Source'} · ${d.category}${d.date ? ` · ${d.date}` : ''}`,
          keywords: `source doc document ${d.title} ${d.provider || ''} ${d.url || ''} ${(d.text || '').slice(0, 300)}`,
          run: () => onNavigate('sources'),
        });
      }

      // 6. Active case entities
      for (const ent of activeCase.entities || []) {
        pushEntry({
          id: `ent:${ent.id}`,
          category: 'Entities',
          title: ent.name,
          subtitle: `${ent.type}${ent.aliases?.length ? ` · Aliases: ${ent.aliases.slice(0, 3).join(', ')}` : ''}`,
          keywords: `entity person org ${ent.name} ${ent.type} ${(ent.aliases || []).join(' ')}`,
          run: () => onNavigate('evidence'),
        });
      }

      // 7. Active case relationships / edges
      for (const edge of activeCase.edges || []) {
        const fromName = activeCase.entities.find((e) => e.id === edge.from)?.name || edge.from;
        const toName = activeCase.entities.find((e) => e.id === edge.to)?.name || edge.to;
        pushEntry({
          id: `edge:${edge.id}`,
          category: 'Relationships',
          title: `${fromName} → ${edge.rel} → ${toName}`,
          subtitle: `Status: ${edge.st} · Evidence Grade ${edge.evidenceLevel}/7`,
          keywords: `relationship edge link ${fromName} ${edge.rel} ${toName} ${edge.st}`,
          run: () => onNavigate('evidence'),
        });
      }

      // 8. Active case timeline events
      for (const ev of activeCase.events || []) {
        pushEntry({
          id: `ev:${ev.id}`,
          category: 'Timeline',
          title: ev.title,
          subtitle: `${ev.date || 'Undated'} · ${ev.notes?.slice(0, 60) || ev.source || 'Timeline event'}`,
          keywords: `timeline event date ${ev.title} ${ev.date || ''} ${ev.actors || ''} ${ev.notes || ''}`,
          run: () => onNavigate('chronology'),
        });
      }

      // 9. Active case Squeeze Through traces
      for (const sq of activeCase.squeeze || []) {
        pushEntry({
          id: `sq:${sq.id}`,
          category: 'Squeeze Through',
          title: sq.actor || 'Squeeze Trace',
          subtitle: `Interest: ${(sq.interest || '').slice(0, 55)}`,
          keywords: `squeeze through lobbying actor ${sq.actor || ''} ${sq.interest || ''} ${sq.lobby || ''} ${sq.bill || ''} ${sq.outcome || ''}`,
          run: () => onNavigate('chronology'),
        });
      }
    }

    // 10. Installed upgrade packs
    for (const pack of installedPacks) {
      pushEntry({
        id: `pack:${pack.id}`,
        category: 'Upgrade Packs',
        title: pack.name,
        subtitle: `Pack · ${pack.type} · v${pack.version || '1.0'}`,
        keywords: `pack upgrade plugin ${pack.name} ${pack.type} ${String(pack.data?.description || '')}`,
        run: () => onNavigate('upgrades'),
      });
    }

    // 11. Workspace & Buu Updater actions
    pushEntry({
      id: 'action:university-faculties',
      category: 'Actions',
      title: 'Learn · University & College Faculties',
      subtitle: 'Browse 12 world faculties, 80+ collegiate departments & custom creator',
      keywords: 'learn university college faculties departments academic curriculum higher education sport business management research',
      run: () => onNavigate('upgrades', { upgradeSubTab: 'university' }),
    });
    pushEntry({
      id: 'action:school-learn',
      category: 'Actions',
      title: 'Learn · School (Grades 1–12)',
      subtitle: 'Foundation, Intermediate, Senior & FET courses, tests, exams & pathways',
      keywords: 'learn school grades 1 3 4 6 7 9 10 12 fet primary high school courses tests exams matric',
      run: () => onNavigate('upgrades', { upgradeSubTab: 'school' }),
    });
    pushEntry({
      id: 'action:academy-clone',
      category: 'Actions',
      title: 'Learn · Investigation Academy',
      subtitle: 'SCAV, PANOPTIC & WIT evidence methods courses, tests, exams & requirements',
      keywords: 'learn investigation academy scav panoptic wit evidence grading courses tests exams progression requirements',
      run: () => onNavigate('upgrades', { upgradeSubTab: 'academy' }),
    });
    pushEntry({
      id: 'action:pr-evolution',
      category: 'Actions',
      title: 'Settings & Tools · PR Systems & Self-Build',
      subtitle: 'Closed epistemic core, open adaptive boundary & self-learning cycles',
      keywords: 'settings pr systems self build evolution homeostasis',
      run: () => onNavigate('upgrades', { upgradeSubTab: 'evolution' }),
    });
    pushEntry({
      id: 'action:json-packs',
      category: 'Actions',
      title: 'Settings & Tools · JSON Upgrade Studio',
      subtitle: 'Declarative connectors, rule packs & starter templates',
      keywords: 'settings json upgrade studio packs connectors rules',
      run: () => onNavigate('upgrades', { upgradeSubTab: 'packs' }),
    });
    pushEntry({
      id: 'action:diagnosis',
      category: 'Actions',
      title: 'Settings & Tools · System Diagnosis',
      subtitle: 'Workspace health checks, specs & AI builder handoff',
      keywords: 'settings system diagnosis health check builder handoff',
      run: () => onNavigate('upgrades', { upgradeSubTab: 'diagnosis' }),
    });
    pushEntry({
      id: 'action:buu-updater',
      category: 'Actions',
      title: 'Open Buu Updater (Absorb · Digest · Sweet · Consume)',
      subtitle: 'Signed migration artifact & child-process swap console',
      keywords: 'buu updater absorb digest sweet consume gain capabilities rollback self update',
      run: () => onTriggerBuuUpdater(),
    });
    pushEntry({
      id: 'action:globe',
      category: 'Actions',
      title: 'Open 3D Global Interests Globe',
      subtitle: 'Look-at coordinates, local solar time & day/night terminator',
      keywords: 'globe map world coordinates lat lng time utc solar earth',
      run: () => onNavigate('globe'),
    });
    pushEntry({
      id: 'action:theme',
      category: 'Actions',
      title: darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      subtitle: 'Toggle display theme',
      keywords: 'theme dark light appearance mode',
      run: () => onToggleTheme(),
    });

    if (activeCase) {
      pushEntry({
        id: 'action:clear',
        category: 'Actions',
        title: 'Clear & Archive Active Investigation',
        subtitle: 'Safely archive current case before resetting workspace',
        keywords: 'clear archive reset investigation close case',
        run: () => onRequestClearActive(),
      });
    }

    return entries;
  }, [
    navGroups,
    cases,
    activeCase,
    installedPacks,
    darkMode,
    onNavigate,
    onSelectCase,
    onToggleTheme,
    onRequestClearActive,
    onTriggerBuuUpdater,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allEntries.slice(0, 40);
    const terms = q.split(/\s+/).filter(Boolean);
    return allEntries
      .filter((e) => {
        const hay = `${e.category} ${e.title} ${e.subtitle} ${e.keywords}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 50);
  }, [allEntries, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-qf-idx="${selectedIndex}"]`);
    if (activeEl && 'scrollIntoView' in activeEl) {
      (activeEl as HTMLElement).scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((idx) => (filtered.length ? (idx + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((idx) => (filtered.length ? (idx - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].run();
      onClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-6 sm:pt-20 px-2.5 sm:px-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick Find across SCAVENGER"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-2xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[82dvh]"
      >
        <div className="p-3 border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[#2962FF] shrink-0" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find tabs, ASCENT, ADRE, cases, sources, entities, links, packs, Buu updater..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-mono px-2 py-1 rounded border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            ESC
          </button>
        </div>

        <div className="px-3 py-1.5 border-b border-[#E2E8F0] dark:border-[#2A2E39] bg-slate-50/70 dark:bg-[#131722]/70 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            {filtered.length} {filtered.length === 1 ? 'match' : 'matches'}
            {query.trim() ? ` for "${query.trim()}"` : ` (showing top ${filtered.length} of ${allEntries.length} indexed items)`}
          </span>
          <span className="hidden sm:inline font-mono">↑↓ Navigate · Enter Jump · Esc Close</span>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]/70 dark:divide-[#2A2E39]/70 text-xs">
          {filtered.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No matches found
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try searching a tab name, ASCENT module, ADRE feature, case title, entity name, source keyword, or &ldquo;buu updater&rdquo;.
              </p>
            </div>
          ) : (
            filtered.map((entry, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={entry.id}
                  data-qf-idx={idx}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    entry.run();
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-[#131722]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {categoryIcon(entry.category)}
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {entry.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {entry.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {entry.category}
                    </span>
                    <ArrowRight
                      className={`w-3.5 h-3.5 ${
                        isSelected ? 'text-[#2962FF]' : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
