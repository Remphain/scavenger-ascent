import React, { useMemo, useState } from 'react';
import { Maximize2, Network, ZoomIn, ZoomOut } from 'lucide-react';
import type { Edge, Entity, InvestigationCase } from '../types/investigation.ts';
import { computeGrade, findIndirectBridges } from '../lib/scav.ts';

interface RelationshipGraphViewProps {
  activeCase: InvestigationCase;
  onSelectEdge?: (edgeId: string) => void;
  onOpen3D?: () => void;
}

const STATUS_STROKE: Record<Edge['st'], string> = {
  approved: '#16A34A',
  contested: '#D97706',
  proposed: '#64748B',
  rejected: '#DC2626',
};

const TYPE_FILL: Record<Entity['type'], string> = {
  person: '#2962FF',
  organisation: '#0D9488',
  government: '#7C3AED',
  company: '#D97706',
  place: '#059669',
  other: '#64748B',
};

export const RelationshipGraphView: React.FC<RelationshipGraphViewProps> = ({
  activeCase,
  onSelectEdge,
  onOpen3D,
}) => {
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [statusFilter, setStatusFilter] = useState<'all' | Edge['st']>('all');
  const [showBridges, setShowBridges] = useState<boolean>(true);

  const visibleEdges = useMemo(
    () =>
      activeCase.edges.filter(
        (e) => statusFilter === 'all' || e.st === statusFilter
      ),
    [activeCase.edges, statusFilter]
  );

  // Position connected entities in deterministic radial/force-spaced coordinates
  const { nodes, edges } = useMemo(() => {
    const entityMap = new Map(activeCase.entities.map((e) => [e.id, e]));
    const activeIds = new Set<string>();
    for (const e of visibleEdges) {
      activeIds.add(e.from);
      activeIds.add(e.to);
    }
    for (const ent of activeCase.entities.slice(0, 18)) {
      activeIds.add(ent.id);
    }

    const list = Array.from(activeIds).map(
      (id) =>
        entityMap.get(id) || {
          id,
          name: id,
          type: 'other' as const,
          aliases: [],
          docs: [],
        }
    );

    const cx = 380;
    const cy = 210;
    const n = list.length;
    const positioned = list.map((ent, idx) => {
      if (n === 1) return { ...ent, x: cx, y: cy };
      const ring = idx % 2 === 0 ? 155 : 102;
      const angle = (idx / n) * Math.PI * 2 - Math.PI / 2;
      return {
        ...ent,
        x: cx + Math.cos(angle) * (n > 8 ? ring * 1.15 : 138),
        y: cy + Math.sin(angle) * (n > 8 ? ring * 0.92 : 122),
      };
    });

    const posById = new Map(positioned.map((p) => [p.id, p]));
    const mappedEdges = visibleEdges
      .map((e) => {
        const from = posById.get(e.from);
        const to = posById.get(e.to);
        if (!from || !to) return null;
        return { edge: e, from, to, grade: computeGrade(e) };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return { nodes: positioned, edges: mappedEdges, posById };
  }, [activeCase.entities, visibleEdges]);

  const bridges = useMemo(
    () => (showBridges ? findIndirectBridges(visibleEdges).slice(0, 12) : []),
    [showBridges, visibleEdges]
  );

  const selectedEntity = nodes.find((n) => n.id === selectedEntityId) || null;
  const connectedEdges = selectedEntityId
    ? edges.filter(
        (x) =>
          x.edge.from === selectedEntityId || x.edge.to === selectedEntityId
      )
    : [];
  const entityName = (id: string) => nodes.find((n) => n.id === id)?.name || id;

  return (
    <section className="p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-lg space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Network className="w-4 h-4 text-[#2962FF]" />
            Interactive Entity & Relationship Graph
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any node to inspect documented links and 1–7 evidence grades.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['all', 'approved', 'contested', 'proposed', 'rejected'] as const).map(
            (st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'border border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#2A2E39]'
                }`}
              >
                {st === 'all' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)}
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => setShowBridges((v) => !v)}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              showBridges
                ? 'bg-amber-600 text-white'
                : 'border border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-slate-300'
            }`}
          >
            2-Hop Bridges
          </button>
          <div className="flex items-center border border-slate-200 dark:border-[#2A2E39] rounded ml-1">
            <button
              onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out graph"
              className="p-1.5 hover:bg-slate-50 dark:hover:bg-[#2A2E39]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom(1)}
              aria-label="Reset zoom"
              className="p-1.5 border-x border-slate-200 dark:border-[#2A2E39] hover:bg-slate-50 dark:hover:bg-[#2A2E39]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in graph"
              className="p-1.5 hover:bg-slate-50 dark:hover:bg-[#2A2E39]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
          {onOpen3D && (
            <button
              type="button"
              onClick={onOpen3D}
              className="px-2.5 py-1 rounded text-xs font-semibold bg-[#2962FF] text-white hover:bg-blue-600 transition-colors whitespace-nowrap inline-flex items-center gap-1"
              title="Open full interactive 3D relationship network with PBR materials and OrbitControls"
            >
              <span>3D View</span>
              <span className="text-[10px]">→</span>
            </button>
          )}
        </div>
      </div>

      {nodes.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-[#2A2E39] rounded-md">
          No entities or relationships in this dossier yet. Add an entity below or run extraction on your sources.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 overflow-auto bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md">
            <svg
              viewBox="0 0 760 420"
              className="w-full h-[320px] sm:h-[360px] select-none"
              role="img"
              aria-label="Relationship network visualization"
            >
              <g transform={`translate(380 210) scale(${zoom}) translate(-380 -210)`}>
                {/* Edges */}
                {edges.map(({ edge, from, to, grade }) => {
                  const isHighlighted =
                    !selectedEntityId ||
                    edge.from === selectedEntityId ||
                    edge.to === selectedEntityId;
                  const mx = (from.x + to.x) / 2;
                  const my = (from.y + to.y) / 2;
                  return (
                    <g
                      key={edge.id}
                      opacity={isHighlighted ? 0.92 : 0.18}
                      className="cursor-pointer"
                      onClick={() => {
                        setSelectedEntityId(edge.from);
                        onSelectEdge?.(edge.id);
                      }}
                    >
                      <line
                        x1={from.x}
                        y1={from.y}
                        x2={to.x}
                        y2={to.y}
                        stroke={STATUS_STROKE[edge.st]}
                        strokeWidth={Math.max(1.2, grade * 0.4)}
                        strokeDasharray={edge.st === 'proposed' ? '4 3' : undefined}
                      />
                      <text
                        x={mx}
                        y={my - 4}
                        textAnchor="middle"
                        fontSize="9"
                        fill="currentColor"
                        className="text-slate-500 dark:text-slate-400 font-mono"
                      >
                        {edge.rel.replace(/_/g, ' ')} ({grade}/7)
                      </text>
                    </g>
                  );
                })}

                {/* Indirect 2-Hop Bridge Arcs */}
                {showBridges &&
                  bridges.map((br) => {
                    const pA = nodes.find((n) => n.id === br.fromId);
                    const pM = nodes.find((n) => n.id === br.bridgeId);
                    const pB = nodes.find((n) => n.id === br.toId);
                    if (!pA || !pM || !pB) return null;
                    return (
                      <line
                        key={br.id}
                        x1={pA.x}
                        y1={pA.y}
                        x2={pB.x}
                        y2={pB.y}
                        stroke="#D97706"
                        strokeWidth={1.1}
                        strokeDasharray="2 5"
                        opacity={0.45}
                      />
                    );
                  })}

                {/* Nodes */}
                {nodes.map((node) => {
                  const isSel = selectedEntityId === node.id;
                  const fill = TYPE_FILL[node.type] || '#64748B';
                  const shortName =
                    node.name.length > 22
                      ? node.name.slice(0, 20) + '…'
                      : node.name;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      className="cursor-pointer"
                      onClick={() =>
                        setSelectedEntityId((prev) =>
                          prev === node.id ? null : node.id
                        )
                      }
                    >
                      <circle
                        r={isSel ? 13 : 9}
                        fill={fill}
                        stroke={isSel ? '#FFFFFF' : 'transparent'}
                        strokeWidth={2}
                      />
                      <text
                        y={20}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight={isSel ? 700 : 500}
                        fill="currentColor"
                        className="text-slate-800 dark:text-slate-200"
                      >
                        {shortName}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          <div className="lg:col-span-4 p-4 bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-md space-y-3 text-xs">
            {selectedEntity ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {selectedEntity.name}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {selectedEntity.type} · {selectedEntity.docs.length} source doc(s)
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedEntityId(null)}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Clear
                  </button>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
                  {connectedEdges.length === 0 ? (
                    <p className="text-slate-500 dark:text-slate-400">
                      No documented edges under this filter.
                    </p>
                  ) : (
                    connectedEdges.map(({ edge, from, to, grade }) => (
                      <div
                        key={edge.id}
                        className="p-2.5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded space-y-1"
                      >
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {from.name} &rarr; {edge.rel.replace(/_/g, ' ')} &rarr; {to.name}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                          <span>Status: {edge.st}</span>
                          <span>Grade: {grade}/7</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2 text-slate-600 dark:text-slate-300">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Graph Legend & Inspector
                </div>
                <ul className="space-y-1 text-[11px]">
                  <li>Solid Green: Verified &amp; approved claim</li>
                  <li>Solid Amber: Contested / counter-evidence attached</li>
                  <li>Dashed Slate: Proposed unverified lead</li>
                  <li>Dotted Gold: 2-hop indirect bridge (shared bridge != coordination)</li>
                  <li>Solid Red: Rejected claim</li>
                </ul>
                {showBridges && bridges.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#2A2E39] space-y-1">
                    <div className="font-semibold text-amber-700 dark:text-amber-400 text-[11px]">
                      2-Hop Bridge Leads ({bridges.length}) — Caution: Shared Bridge != Coordination
                    </div>
                    {bridges.slice(0, 4).map((br) => (
                      <div key={br.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                        {entityName(br.fromId)} ↔ <strong>{entityName(br.bridgeId)}</strong> ↔ {entityName(br.toId)}
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  Tap or click any entity node to isolate its verified connections and mechanical grades.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
