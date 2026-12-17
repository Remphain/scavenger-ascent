import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Compass, ListTodo } from 'lucide-react';
import type { InvestigationCase } from '../types/investigation';

interface CaseProgressWidgetProps {
  activeCase: InvestigationCase;
}

function readHeroMinDefault(): boolean {
  try {
    const raw = localStorage.getItem('scavenger_declarative_packs_v1');
    if (!raw) return false;
    const packs = JSON.parse(raw) as Array<{ enabled?: boolean; type?: string; data?: any }>;
    return packs.some(
      (p) =>
        p.enabled !== false &&
        p.type === 'ui-customizer' &&
        (p.data?.heroMin === true || p.data?.defaultMinimized === true)
    );
  } catch {
    return false;
  }
}

export const CaseProgressWidget: React.FC<CaseProgressWidgetProps> = ({ activeCase }) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => readHeroMinDefault());

  useEffect(() => {
    const syncCollapse = () => {
      if (readHeroMinDefault()) setIsCollapsed(true);
    };
    window.addEventListener('scavenger-packs-updated', syncCollapse);
    return () => window.removeEventListener('scavenger-packs-updated', syncCollapse);
  }, []);
  const docCount = activeCase.docs?.length || 0;
  const extractedCount = activeCase.docs?.filter((d) => d.extracted)?.length || 0;
  const entityCount = activeCase.entities?.length || 0;
  const edgeCount = activeCase.edges?.length || 0;
  const approvedEdges = activeCase.edges?.filter((e) => e.st === 'approved')?.length || 0;
  const hasReport = Boolean(activeCase.structuredReport);

  // Compute progress percentage
  let score = 10;
  if (activeCase.question?.trim()) score += 15;
  if (docCount > 0) score += 15;
  if (extractedCount > 0) score += 15;
  if (entityCount > 0) score += 15;
  if (approvedEdges > 0) score += 15;
  if (hasReport) score += 15;
  score = Math.min(100, score);

  // Determine next recommendation
  let recommendation = 'Formulate your primary investigative question and scope in the AI Engine.';
  if (activeCase.question?.trim() && docCount === 0) {
    recommendation = 'Run automated web ingestion or add manual source documents to build your evidentiary corpus.';
  } else if (docCount > 0 && extractedCount === 0) {
    recommendation = 'Analyze pending source documents to extract verified claims, entities, and relationships.';
  } else if (extractedCount > 0 && entityCount === 0) {
    recommendation = 'Review extracted entities and relationships in the Graph workspace.';
  } else if (entityCount > 0 && approvedEdges === 0) {
    recommendation = 'Verify source quotations, evaluate evidence grades, and approve relationship claims.';
  } else if (approvedEdges > 0 && !hasReport) {
    recommendation = 'Synthesize your investigation in the Framework workspace to generate the 23-point report.';
  } else if (hasReport) {
    recommendation = 'Investigation core workflow complete. Review falsification kill conditions and export PDF report.';
  }

  if (isCollapsed) {
    return (
      <div className="p-3.5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2.5">
          <Compass className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
            Case Progress: {score}% Completed ({docCount} sources · {entityCount} entities)
          </span>
        </div>
        <button
          onClick={() => setIsCollapsed(false)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 rounded hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
        >
          <span>Expand</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-lg space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#2962FF]" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Case Progress
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono-tabular font-semibold text-[#2962FF] dark:text-[#60A5FA]">
            {score}% ready
          </span>
          <button
            onClick={() => setIsCollapsed(true)}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A2E39] transition-colors"
            title="Minimize"
            aria-label="Minimize case progress"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="w-full h-1.5 bg-slate-100 dark:bg-[#131722] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#2962FF] rounded-full transition-all duration-300"
          style={{ width: `${score}%` }}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-2.5 bg-slate-50 dark:bg-[#131722] rounded-md border border-slate-200 dark:border-[#2A2E39]">
          <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Sources</span>
          <span className="text-sm font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">{docCount}</span>
        </div>
        <div className="p-2.5 bg-slate-50 dark:bg-[#131722] rounded-md border border-slate-200 dark:border-[#2A2E39]">
          <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Entities</span>
          <span className="text-sm font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">{entityCount}</span>
        </div>
        <div className="p-2.5 bg-slate-50 dark:bg-[#131722] rounded-md border border-slate-200 dark:border-[#2A2E39]">
          <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Approved</span>
          <span className="text-sm font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">{approvedEdges}/{edgeCount}</span>
        </div>
        <div className="p-2.5 bg-slate-50 dark:bg-[#131722] rounded-md border border-slate-200 dark:border-[#2A2E39]">
          <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Report</span>
          <span className="text-sm font-semibold text-[#089981]">{hasReport ? 'Ready' : 'Pending'}</span>
        </div>
      </div>

      <div className="px-3 py-2 bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md text-xs flex items-start gap-2">
        <ListTodo className="w-3.5 h-3.5 text-[#2962FF] shrink-0 mt-0.5" />
        <span className="text-slate-700 dark:text-slate-300 leading-snug">
          {recommendation}
        </span>
      </div>
    </div>
  );
};
