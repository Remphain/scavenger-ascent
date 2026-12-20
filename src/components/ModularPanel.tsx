import React from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, EyeOff } from 'lucide-react';
import { ErrorBoundary } from './ErrorBoundary.tsx';

interface ModularPanelProps {
  id: string;
  title: string;
  subtitle?: string;
  collapsed: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggleCollapse: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onHide?: () => void;
  children: React.ReactNode;
}

export const ModularPanel: React.FC<ModularPanelProps> = ({
  id,
  title,
  subtitle,
  collapsed,
  canMoveUp,
  canMoveDown,
  onToggleCollapse,
  onMoveUp,
  onMoveDown,
  onHide,
  children,
}) => {
  return (
    <section
      data-panel-id={id}
      className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-lg transition-colors"
    >
      <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-[#2A2E39]">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          className="flex items-center gap-2 text-left min-w-0 group"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 shrink-0" />
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h2>
            {subtitle && !collapsed && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {subtitle}
              </p>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!canMoveUp}
            onClick={onMoveUp}
            title="Move panel up"
            aria-label={`Move ${title} up`}
            className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2A2E39] disabled:opacity-30"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canMoveDown}
            onClick={onMoveDown}
            title="Move panel down"
            aria-label={`Move ${title} down`}
            className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2A2E39] disabled:opacity-30"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          {onHide && (
            <button
              type="button"
              onClick={onHide}
              title="Hide panel (restore anytime in Customize Workspace)"
              aria-label={`Hide ${title}`}
              className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2A2E39]"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="p-5">
          <ErrorBoundary fallbackTitle={`Error in "${title}" panel`}>
            {children}
          </ErrorBoundary>
        </div>
      )}
    </section>
  );
};
