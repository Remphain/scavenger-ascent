import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  CheckCircle2,
  CircleDashed,
  Cpu,
  GitBranch,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { TabKey, WorkflowKind } from '../types/investigation.ts';
import { classifyUserTask, WORKFLOW_CATALOG } from '../lib/taskRouter.ts';
import { INTELLIGENCE_SERVICES, type IntelligenceServiceId } from '../lib/cognitiveArchitecture.ts';

interface CoordinationFlowchartProps {
  prompt?: string;
  attachedFilesCount?: number;
  workflow?: WorkflowKind;
  isRunning?: boolean;
  hasDocs?: boolean;
  hasClaims?: boolean;
  hasContradictions?: boolean;
  compact?: boolean;
  onNavigate?: (tab: TabKey, opts?: any) => void;
}

const WORKFLOW_SERVICES: Record<WorkflowKind, IntelligenceServiceId[]> = {
  research: ['forager', 'scav', 'memory_vault', 'ascent', 'panoptic', 'corvus', 'wit'],
  documents: ['scav', 'memory_vault', 'wit', 'corvus'],
  education: ['education', 'memory_vault', 'ascent'],
  business: ['business', 'memory_vault', 'panoptic'],
  creation: ['creation', 'memory_vault', 'corvus'],
};

const SERVICE_TO_TAB: Partial<Record<IntelligenceServiceId, TabKey>> = {
  forager: 'sources',
  scav: 'evidence',
  ascent: 'ascent_hub',
  panoptic: 'chronology',
  corvus: 'report',
  wit: 'wit',
  education: 'education',
  business: 'business_retail',
  creation: 'apk',
  memory_vault: 'upgrades',
};

export const CoordinationFlowchart: React.FC<CoordinationFlowchartProps> = ({
  prompt = '',
  attachedFilesCount = 0,
  workflow,
  isRunning = false,
  hasDocs = false,
  hasClaims = false,
  hasContradictions = false,
  compact = false,
  onNavigate,
}) => {
  const [selectedServiceId, setSelectedServiceId] = useState<IntelligenceServiceId | null>(null);

  const classification = useMemo(() => {
    return classifyUserTask(prompt, attachedFilesCount, hasDocs ? 1 : 0, workflow);
  }, [prompt, attachedFilesCount, hasDocs, workflow]);

  const activeWorkflow = workflow || classification.workflow;
  const wfMeta = WORKFLOW_CATALOG[activeWorkflow];
  const activeServices = WORKFLOW_SERVICES[activeWorkflow] || WORKFLOW_SERVICES.research;
  const selectedSvc = selectedServiceId ? INTELLIGENCE_SERVICES[selectedServiceId] : null;

  const getStepState = (svcId: IntelligenceServiceId): 'done' | 'active' | 'ready' => {
    if (isRunning && (svcId === 'forager' || svcId === 'scav')) return 'active';
    if (svcId === 'forager' && hasDocs) return 'done';
    if (svcId === 'scav' && hasClaims) return 'done';
    if (svcId === 'wit' && hasContradictions) return 'done';
    if (svcId === 'memory_vault' && (hasDocs || hasClaims)) return 'done';
    return 'ready';
  };

  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-[#2A2E39] bg-slate-50/80 dark:bg-[#131722] ${
        compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch className="w-4 h-4 text-[#2962FF] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
              Intelligent Coordination Flow
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Routed to <strong className="text-slate-800 dark:text-slate-200">{wfMeta.label}</strong> ·{' '}
              <span className="capitalize">{classification.confidence}</span> confidence
              {activeServices.length > 0 ? ` · ${activeServices.length} specialist modules` : ''}
            </p>
          </div>
        </div>

        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('scav_3d', { mode3d: 'architecture' })}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] whitespace-nowrap"
          >
            <Box className="w-3.5 h-3.5 text-[#2962FF]" />
            <span>View 3D Diorama</span>
          </button>
        )}
      </div>

      {/* Connected Node Pipeline */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 overflow-x-auto pb-1">
        {/* Stage 1: Input & Task Router */}
        <div className="shrink-0 lg:w-44 p-3 rounded-xl border border-[#2962FF]/40 bg-white dark:bg-[#1E222D] space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#2962FF] dark:text-[#60A5FA]">
            1 · Task Router
          </div>
          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {wfMeta.shortLabel} Workflow
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
            {classification.rationale}
          </div>
        </div>

        <ArrowRight className="hidden lg:block w-4 h-4 text-slate-400 shrink-0" />

        {/* Stage 2: Coordinated Specialist Modules */}
        <div className="flex-1 min-w-0 p-2.5 rounded-xl border border-slate-200 dark:border-[#2A2E39] bg-white/70 dark:bg-[#1a1f2b] space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 px-0.5">
            <Cpu className="w-3 h-3 text-[#2962FF]" />
            <span>2 · Activated Specialist Modules (tap to inspect)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeServices.map((svcId) => {
              const svc = INTELLIGENCE_SERVICES[svcId];
              const st = getStepState(svcId);
              const isSelected = selectedServiceId === svcId;
              return (
                <button
                  key={svcId}
                  type="button"
                  onClick={() => setSelectedServiceId(isSelected ? null : svcId)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors min-h-[34px] ${
                    isSelected
                      ? 'border-[#2962FF] bg-[#2962FF] text-white'
                      : st === 'done'
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                      : st === 'active'
                      ? 'border-[#2962FF] bg-blue-50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200'
                      : 'border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-[#2962FF]'
                  }`}
                >
                  {st === 'done' ? (
                    <CheckCircle2 className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
                  ) : st === 'active' ? (
                    <Loader2 className={`w-3.5 h-3.5 animate-spin ${isSelected ? 'text-white' : 'text-[#2962FF]'}`} />
                  ) : (
                    <CircleDashed className={`w-3.5 h-3.5 ${isSelected ? 'text-white/80' : 'text-slate-400'}`} />
                  )}
                  <span className="uppercase tracking-wide font-semibold">
                    {svc.id.replace('_', ' ')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <ArrowRight className="hidden lg:block w-4 h-4 text-slate-400 shrink-0" />

        {/* Stage 3: Evidence Gate & Output */}
        <div className="shrink-0 lg:w-44 p-3 rounded-xl border border-emerald-300/70 dark:border-emerald-800/70 bg-white dark:bg-[#1E222D] space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            <span>3 · Quality Gate</span>
          </div>
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            Verified Output
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Quotes checked · Counter-evidence &amp; uncertainty kept visible
          </div>
        </div>
      </div>

      {/* Selected Specialist Module Inspector */}
      {selectedSvc && (
        <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#1E222D] flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs">
          <div className="space-y-1 min-w-0">
            <div className="font-semibold text-slate-900 dark:text-white">
              {selectedSvc.displayName}{' '}
              <span className="font-mono text-[10px] font-normal text-[#2962FF] dark:text-[#60A5FA]">
                · {selectedSvc.nervousRole}
              </span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">{selectedSvc.responsibility}</p>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Limit: {selectedSvc.resourceLimits.maxDocsPerPass} docs · {selectedSvc.resourceLimits.timeoutMs}ms · Evaluator: {selectedSvc.evaluatorName}
            </div>
          </div>
          {onNavigate && SERVICE_TO_TAB[selectedSvc.id] && (
            <button
              type="button"
              onClick={() => onNavigate(SERVICE_TO_TAB[selectedSvc.id]!)}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2962FF] text-white text-[11px] font-semibold hover:bg-[#1E53E5] min-h-[34px]"
            >
              <span>Open Module</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
