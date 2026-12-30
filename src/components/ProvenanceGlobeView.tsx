import React, { useMemo, useState } from 'react';
import { Globe, MapPin, Plus, Trash2 } from 'lucide-react';
import type { InterestSector, InvestigationCase, RegionalInterest, TabKey } from '../types/investigation.ts';
import {
  buildProvenanceGraph,
  type DetailSheetItem,
  type ProvenanceArcType,
  type ProvenanceNode,
} from '../lib/spine.ts';

interface ProvenanceGlobeViewProps {
  activeCase: InvestigationCase | null;
  onOpenDetail: (item: DetailSheetItem) => void;
  onAddRegionalInterest?: (region: Omit<RegionalInterest, 'id'>) => void;
  onRemoveRegionalInterest?: (regionId: string) => void;
  onNavigate?: (tab: TabKey, opts?: any) => void;
}

const CX = 190;
const CY = 190;
const R = 142;

function projectToSphere(lat: number, lng: number): { x: number; y: number } {
  // Orthographic-style projection onto the glowing ocean sphere (R=142)
  const radLat = (lat * Math.PI) / 180;
  const radLng = (lng * Math.PI) / 180;
  const x = CX + R * 0.78 * Math.cos(radLat) * Math.sin(radLng);
  const y = CY - R * 0.78 * Math.sin(radLat);
  return { x, y };
}

function arcStyle(type: ProvenanceArcType): { stroke: string; dash?: string; label: string } {
  switch (type) {
    case 'same_origin':
      return { stroke: '#f59e0b', label: 'Same origin' };
    case 'time_sequence':
      return { stroke: '#22d3ee', label: 'Time sequence' };
    case 'unverified_link':
      return { stroke: '#22d3ee', dash: '5 4', label: 'Unverified link' };
    case 'shared_actor':
      return { stroke: '#a78bfa', label: 'Shared actor/org' };
  }
}

function nodeToDetail(n: ProvenanceNode, isDemoData: boolean): DetailSheetItem {
  return {
    title: n.title,
    badges: [n.kind, n.singleSource ? 'single-source flag' : 'multiple roots'],
    place: n.place,
    date: n.date,
    step: n.step,
    grade: n.grade,
    gradeReason: n.gradeReason,
    origins: n.origins.map((o) => ({ label: o.label, verified: o.verified, url: o.url })),
    rawRef: n.rawRef,
    rootCount: n.rootCount,
    singleSource: n.singleSource,
    timingNote: n.timingNote,
    possibleDriver: n.possibleDriver,
    competingStory: n.competingStory,
    savePayload: {
      statement: n.title,
      grade: n.grade,
      reason: n.gradeReason,
    },
    isDemoData,
  };
}

export const ProvenanceGlobeView: React.FC<ProvenanceGlobeViewProps> = ({
  activeCase,
  onOpenDetail,
  onAddRegionalInterest,
  onRemoveRegionalInterest,
  onNavigate,
}) => {
  const [showPinForm, setShowPinForm] = useState(false);
  const [pinRegion, setPinRegion] = useState('');
  const [pinCountry, setPinCountry] = useState('');
  const [pinActor, setPinActor] = useState('');
  const [pinTitle, setPinTitle] = useState('');
  const [pinLat, setPinLat] = useState('');
  const [pinLng, setPinLng] = useState('');
  const [pinSector, setPinSector] = useState<InterestSector>('political');
  const [pinSummary, setPinSummary] = useState('');

  const baseGraph = useMemo(() => buildProvenanceGraph(activeCase), [activeCase]);

  // Merge regional interest pins directly into the single provenance graph
  const graph = useMemo(() => {
    const regions = activeCase?.globalInterests?.regions || [];
    if (regions.length === 0) return baseGraph;
    const extraNodes: ProvenanceNode[] = regions.map((r) => ({
      id: `regpin:${r.id}`,
      kind: 'event',
      title: `${r.actorName}: ${r.interestTitle}`,
      place: `${r.regionName}${r.country ? `, ${r.country}` : ''}`,
      date: 'not-checked',
      step: 'Step 0',
      lat: Number.isFinite(r.lat) ? r.lat : 0,
      lng: Number.isFinite(r.lng) ? r.lng : 0,
      origins: [],
      rootCount: r.sourceIds.length,
      singleSource: r.sourceIds.length <= 1,
      verified: r.sourceIds.length >= 2,
      grade: r.sourceIds.length >= 2 ? 'supported (multiple roots)' : 'unproven (so far)',
      gradeReason:
        r.sourceIds.length >= 2
          ? 'Linked to multiple recorded source IDs (still a flag, not a verdict).'
          : 'Manual regional pin — coordinates and claim marked not-checked until linked to origin documents.',
      timingNote: r.operationSummary || 'No summary recorded yet.',
      competingStory: 'not-checked',
      chainStatus: {},
    }));
    const extraArcs = extraNodes.flatMap((rn, idx) => {
      const target = baseGraph.nodes[0];
      if (!target) return [];
      return [
        {
          id: `regarc:${rn.id}:${idx}`,
          fromId: rn.id,
          toId: target.id,
          type: (rn.singleSource ? 'unverified_link' : 'shared_actor') as ProvenanceArcType,
        },
      ];
    });
    return {
      ...baseGraph,
      nodes: [...baseGraph.nodes, ...extraNodes],
      arcs: [...baseGraph.arcs, ...extraArcs],
    };
  }, [baseGraph, activeCase?.globalInterests?.regions]);

  const nodeMap = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  const handleSubmitPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddRegionalInterest || !pinActor.trim() || !pinTitle.trim()) return;
    const latNum = parseFloat(pinLat);
    const lngNum = parseFloat(pinLng);
    onAddRegionalInterest({
      regionName: pinRegion.trim() || 'Unspecified region',
      country: pinCountry.trim() || 'not-checked',
      lat: Number.isFinite(latNum) ? Math.max(-85, Math.min(85, latNum)) : 0,
      lng: Number.isFinite(lngNum) ? Math.max(-180, Math.min(180, lngNum)) : 0,
      actorName: pinActor.trim(),
      interestTitle: pinTitle.trim(),
      sector: pinSector,
      operationSummary: pinSummary.trim(),
      evidenceLevel: 1,
      sourceIds: [],
      sourceQuotes: [],
    });
    setPinRegion('');
    setPinCountry('');
    setPinActor('');
    setPinTitle('');
    setPinLat('');
    setPinLng('');
    setPinSummary('');
    setShowPinForm(false);
  };

  const starPoints = [
    [120, 120, 1.4], [132, 108, 1.2], [145, 122, 1.5], [110, 140, 1.3],
    [155, 145, 1.4], [170, 118, 1.2], [235, 135, 1.4], [250, 150, 1.5],
    [220, 165, 1.3], [265, 170, 1.2], [150, 225, 1.4], [165, 245, 1.3],
    [135, 255, 1.2], [245, 230, 1.5], [260, 245, 1.2], [215, 210, 1.2],
  ];

  return (
    <section className="rounded-2xl p-4 sm:p-5 space-y-3 border border-slate-200 dark:border-cyan-400/20 bg-white dark:bg-[#0a1628]/90">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#e2eefb]">
            Provenance Globe
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#7f95b2]">
            Shared graph view. Tap any glowing dot to see why it glows. Unchecked coordinates use deterministic layout pins marked &ldquo;not-checked&rdquo;.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('scav_3d', { mode3d: 'globe' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-400/30 hover:bg-cyan-500 hover:text-white transition-colors"
              title="Open full interactive 3D PBR globe with procedural continents, OrbitControls and rotation"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Open 3D PBR Globe →</span>
            </button>
          )}
          <div className="text-[11px] font-mono-tabular text-cyan-700 dark:text-[#22d3ee]">
            {graph.counts.sources} sources · {graph.counts.roots} root{graph.counts.roots === 1 ? '' : 's'} · {graph.counts.claims} claims
          </div>
        </div>
      </div>

      {graph.isDemoData && (
        <div className="p-2.5 rounded-lg border border-amber-400/45 bg-amber-50 dark:bg-amber-500/10 text-xs text-amber-900 dark:text-[#f6c26b]">
          Demo data — illustrative, not a real investigation.
        </div>
      )}

      {/* Deep ocean glowing sphere */}
      <div className="w-full max-w-[420px] mx-auto rounded-2xl overflow-hidden bg-[#040914] border border-cyan-400/20 p-2">
        <svg
          viewBox="0 0 380 380"
          role="img"
          aria-label="Glowing provenance globe showing claims, sources, events and typed arcs"
          className="w-full h-auto block"
        >
          <defs>
            <radialGradient id="scavOcean" cx="45%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#0f3b66" />
              <stop offset="55%" stopColor="#071c36" />
              <stop offset="100%" stopColor="#030914" />
            </radialGradient>
            <radialGradient id="scavHalo" cx="50%" cy="50%" r="50%">
              <stop offset="65%" stopColor="rgba(34,211,238,0)" />
              <stop offset="88%" stopColor="rgba(34,211,238,0.22)" />
              <stop offset="100%" stopColor="rgba(34,211,238,0)" />
            </radialGradient>
          </defs>

          <circle cx={CX} cy={CY} r="176" fill="url(#scavHalo)" />
          <circle
            cx={CX}
            cy={CY}
            r={R}
            fill="url(#scavOcean)"
            stroke="#22d3ee"
            strokeWidth="1.2"
            opacity="0.92"
          />

          {/* Latitude / longitude ellipses */}
          <g stroke="rgba(34,211,238,0.18)" fill="none" strokeWidth="0.8">
            <ellipse cx={CX} cy={CY} rx={R} ry="42" />
            <ellipse cx={CX} cy={CY} rx={R} ry="88" />
            <ellipse cx={CX} cy={CY} rx="42" ry={R} />
            <ellipse cx={CX} cy={CY} rx="88" ry={R} />
            <line x1={CX - R} y1={CY} x2={CX + R} y2={CY} />
          </g>

          {/* Background star-points */}
          <g fill="#67e8f9" opacity="0.65">
            {starPoints.map(([sx, sy, sr], idx) => (
              <circle key={idx} cx={sx} cy={sy} r={sr} />
            ))}
          </g>

          {/* Typed arcs */}
          {graph.arcs.map((arc) => {
            const from = nodeMap.get(arc.fromId);
            const to = nodeMap.get(arc.toId);
            if (!from || !to) return null;
            const p1 = projectToSphere(from.lat, from.lng);
            const p2 = projectToSphere(to.lat, to.lng);
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2 - 28;
            const st = arcStyle(arc.type);
            return (
              <path
                key={arc.id}
                d={`M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`}
                fill="none"
                stroke={st.stroke}
                strokeWidth="1.5"
                strokeDasharray={st.dash}
                opacity="0.9"
              >
                <title>{`${st.label}: ${from.title} → ${to.title}`}</title>
              </path>
            );
          })}

          {/* Glowing nodes */}
          {graph.nodes.map((n) => {
            const { x, y } = projectToSphere(n.lat, n.lng);
            const fill =
              n.grade === 'supported (multiple roots)'
                ? '#22c55e'
                : n.singleSource
                ? '#f59e0b'
                : n.kind === 'source'
                ? '#a78bfa'
                : '#22d3ee';
            const ring =
              n.grade === 'supported (multiple roots)'
                ? '#22c55e'
                : n.singleSource
                ? '#f59e0b'
                : undefined;

            return (
              <g
                key={n.id}
                role="button"
                tabIndex={0}
                aria-label={`${n.kind}: ${n.title}`}
                onClick={() => onOpenDetail(nodeToDetail(n, graph.isDemoData))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenDetail(nodeToDetail(n, graph.isDemoData));
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {ring && (
                  <circle cx={x} cy={y} r="13" fill="none" stroke={ring} strokeWidth="1.4" opacity="0.65" />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r="8"
                  fill={fill}
                  className={n.singleSource ? 'scav-svg-glow-am' : 'scav-svg-glow'}
                />
                <title>{`${n.kind}: ${n.title} (${n.grade})`}</title>
              </g>
            );
          })}

          {graph.nodes.length === 0 && (
            <text x={CX} y={CY} textAnchor="middle" fill="#7f95b2" fontSize="11">
              No records in this investigation yet.
            </text>
          )}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] text-slate-600 dark:text-[#7f95b2] pt-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#f59e0b] rounded" /> same origin
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#22d3ee] rounded" /> time sequence
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 border-t-2 border-dashed border-[#22d3ee]" /> unverified link
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#a78bfa] rounded" /> shared actor/org
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border-2 border-[#f59e0b]" /> single-source flag
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border-2 border-[#22c55e]" /> supported
        </span>
      </div>

      {/* Cluster / gap / sequence flags + merged regional pins */}
      <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-cyan-400/15">
        {graph.flags.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#7f95b2]">
            No coverage found here — could be genuine silence, or could be source bias.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {graph.flags.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onOpenDetail(f.detail)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium text-left transition-colors ${
                  f.kind === 'supported'
                    ? 'border-emerald-400/45 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-[#86e3ab]'
                    : 'border-amber-400/45 bg-amber-50 dark:bg-amber-500/12 text-amber-900 dark:text-[#f6c26b]'
                }`}
              >
                {f.shortLabel}
              </button>
            ))}
          </div>
        )}

        {activeCase && (onAddRegionalInterest || (activeCase.globalInterests?.regions?.length || 0) > 0) && (
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-cyan-400/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-[#e2eefb] inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                Regional Interest Pins ({activeCase.globalInterests?.regions?.length || 0})
              </span>
              {onAddRegionalInterest && (
                <button
                  type="button"
                  onClick={() => setShowPinForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-cyan-400/30 text-slate-700 dark:text-[#e2eefb] hover:border-cyan-400"
                >
                  <Plus className="w-3 h-3" />
                  {showPinForm ? 'Close' : 'Add Pin'}
                </button>
              )}
            </div>

            {showPinForm && onAddRegionalInterest && (
              <form onSubmit={handleSubmitPin} className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-lg border border-slate-200 dark:border-cyan-400/20 bg-slate-50 dark:bg-[#060e1c] text-xs">
                <input value={pinActor} onChange={(e) => setPinActor(e.target.value)} required placeholder="Actor / organisation *" className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0a1628]" />
                <input value={pinTitle} onChange={(e) => setPinTitle(e.target.value)} required placeholder="Interest / claim label *" className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0a1628]" />
                <input value={pinRegion} onChange={(e) => setPinRegion(e.target.value)} placeholder="Region / city" className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0a1628]" />
                <input value={pinCountry} onChange={(e) => setPinCountry(e.target.value)} placeholder="Country" className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0a1628]" />
                <input value={pinLat} onChange={(e) => setPinLat(e.target.value)} placeholder="Latitude (optional; 0 if not-checked)" className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0a1628]" />
                <input value={pinLng} onChange={(e) => setPinLng(e.target.value)} placeholder="Longitude (optional; 0 if not-checked)" className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0a1628]" />
                <select value={pinSector} onChange={(e) => setPinSector(e.target.value as InterestSector)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0a1628]">
                  <option value="political">Political</option>
                  <option value="financial">Financial</option>
                  <option value="lobbying">Lobbying</option>
                  <option value="regulatory">Regulatory</option>
                  <option value="contracting">Contracting</option>
                  <option value="advisory">Advisory</option>
                  <option value="media_narrative">Media Narrative</option>
                </select>
                <input value={pinSummary} onChange={(e) => setPinSummary(e.target.value)} placeholder="Short plain summary (optional)" className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0a1628]" />
                <button type="submit" className="sm:col-span-2 px-3 py-1.5 rounded bg-cyan-600 text-white font-semibold hover:bg-cyan-700">
                  Save Pin (starts unproven (so far))
                </button>
              </form>
            )}

            {(activeCase.globalInterests?.regions || []).length > 0 && (
              <div className="divide-y divide-slate-200 dark:divide-cyan-400/10 text-xs">
                {(activeCase.globalInterests?.regions || []).map((r) => (
                  <div key={r.id} className="py-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-[#e2eefb] truncate">
                        {r.actorName} — {r.interestTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7f95b2]">
                        {r.regionName}{r.country ? `, ${r.country}` : ''} · {r.sourceIds.length >= 2 ? 'supported (multiple roots)' : 'unproven (so far)'}
                      </div>
                    </div>
                    {onRemoveRegionalInterest && (
                      <button
                        type="button"
                        aria-label="Remove pin"
                        onClick={() => onRemoveRegionalInterest(r.id)}
                        className="p-1 text-slate-400 hover:text-rose-500 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
