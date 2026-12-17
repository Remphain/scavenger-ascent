import type {
  CorpusAnalysis,
  Edge,
  Entity,
  IntelligenceExchangeMessage,
  InvestigationCase,
  OrchestrationSession,
  RelationshipType,
  SourceDoc,
} from '../types/investigation.ts';
import {
  analyzeCorpusApi,
  extractDocumentApi,
  mapGlobalInterestsApi,
  orchestrateChallengeApi,
  orchestrateConsolidateApi,
  orchestratePanopticApi,
  orchestratePreliminaryApi,
  runAutomatedIngestionApi,
  runStatisticalNlpApi,
} from './api.ts';
import { computeGrade, computePubKey, norm, uid } from './scav.ts';

export interface OrchestratorControls {
  isPaused: () => boolean;
  isCancelled: () => boolean;
  signal: AbortSignal;
  onProgressCase: (caseId: string, updater: (c: InvestigationCase) => InvestigationCase) => void;
}

function appendExchange(
  session: OrchestrationSession,
  msg: IntelligenceExchangeMessage,
  stageLabel?: string
): OrchestrationSession {
  const now = new Date().toISOString();
  const nextCaps = session.systemCapabilities.map((cap) =>
    cap.system === msg.fromSystem
      ? { ...cap, tasksCompleted: cap.tasksCompleted + 1 }
      : cap
  );
  return {
    ...session,
    updatedAt: now,
    activeStageLabel: stageLabel ?? session.activeStageLabel,
    systemCapabilities: nextCaps,
    exchangeLog: [...session.exchangeLog, msg],
    history: [
      ...session.history,
      { at: now, stage: msg.kind, message: msg.summary },
    ],
  };
}

function mergeRoutingTelemetry(
  session: OrchestrationSession,
  meta?: {
    providerId: string;
    model: string;
    failoverUsed: boolean;
    tokens: number;
    estimatedCostUsd: number;
  }
): OrchestrationSession {
  if (!meta) return session;
  const prev = session.routingTelemetry || {
    providersUsed: [],
    failoversCount: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
  };
  const tag = `${meta.providerId}:${meta.model}`;
  return {
    ...session,
    routingTelemetry: {
      providersUsed: prev.providersUsed.includes(tag)
        ? prev.providersUsed
        : [...prev.providersUsed, tag],
      failoversCount: prev.failoversCount + (meta.failoverUsed ? 1 : 0),
      totalTokens: prev.totalTokens + (meta.tokens || 0),
      estimatedCostUsd:
        Math.round((prev.estimatedCostUsd + (meta.estimatedCostUsd || 0)) * 1_000_000) /
        1_000_000,
    },
  };
}

function applyDocExtraction(
  c: InvestigationCase,
  doc: SourceDoc,
  res: Awaited<ReturnType<typeof extractDocumentApi>>
): InvestigationCase {
  const entities = [...c.entities];
  const ensureEntity = (name: string, type: Entity['type'] = 'other'): string => {
    const n = norm(name);
    const found = entities.find(
      (x) => norm(x.name) === n || x.aliases.some((a) => norm(a) === n)
    );
    if (found) {
      if (!found.docs.includes(doc.id)) found.docs.push(doc.id);
      return found.id;
    }
    const created: Entity = {
      id: n,
      name: name.trim(),
      type,
      aliases: [],
      docs: [doc.id],
    };
    entities.push(created);
    return created.id;
  };

  for (const ent of res.entities) {
    if (!ent.name) continue;
    const eid = ensureEntity(ent.name, ent.type);
    const target = entities.find((x) => x.id === eid);
    if (target && Array.isArray(ent.aliases)) {
      for (const a of ent.aliases) {
        if (norm(doc.text).includes(norm(a)) && !target.aliases.includes(a)) {
          target.aliases.push(a);
        }
      }
    }
  }

  const edges = [...c.edges];
  const now = new Date().toISOString();

  for (const cand of res.edges) {
    const fromId = ensureEntity(cand.from);
    const toId = ensureEntity(cand.to);
    const key = `${fromId}|${cand.relation}|${toId}`;
    let existing = edges.find((e) => e.id === key);
    if (!existing) {
      existing = {
        id: key,
        from: fromId,
        to: toId,
        rel: cand.relation as RelationshipType,
        st: 'proposed',
        conf: Math.max(0, Math.min(1, Number(cand.confidence) || 0)),
        evidenceLevel: Math.max(1, Math.min(7, cand.evidenceLevel || 1)) as Edge['evidenceLevel'],
        src: [],
        contra: [],
        primaryReviewed: doc.category === 'primary_record',
        ver: [],
      };
      edges.push(existing);
    }
    if (!existing.src.some((s) => s.doc === doc.id)) {
      existing.src.push({
        doc: doc.id,
        title: doc.title,
        url: doc.url,
        publisher: doc.provider || doc.root || 'Unknown',
        doi: doc.doi,
        pubKey: doc.pubKey || computePubKey(doc),
        ret: doc.ret,
        quote: cand.quote,
        text: doc.text,
        date: doc.date || '',
      });
    }
    existing.conf = Math.max(existing.conf, Math.min(1, Number(cand.confidence) || 0));
    existing.ver.push({
      at: now,
      action: 'orchestrated SCAV extraction (quote-verified)',
      grade: computeGrade(existing),
    });
  }

  const docs = c.docs.map((d) =>
    d.id === doc.id ? { ...d, extracted: true, toneProfile: res.toneProfile } : d
  );

  return {
    ...c,
    docs,
    entities,
    edges,
    audit: [
      {
        at: now,
        s: `SCAV analyzed "${doc.title}" (${res.edges.length} verified claim(s), tone: ${res.toneProfile.tone})`,
      },
      ...res.rejectedReasons.map((reason) => ({ at: now, s: reason })),
      ...c.audit,
    ].slice(0, 500),
  };
}

function checkPauseOrCancel(
  working: InvestigationCase,
  controls: OrchestratorControls
): 'ok' | 'paused' | 'cancelled' {
  if (controls.isCancelled() || controls.signal.aborted) {
    if (working.orchestration) {
      const next: OrchestrationSession = {
        ...working.orchestration,
        status: 'cancelled',
        updatedAt: new Date().toISOString(),
        activeStageLabel: 'Investigation cancelled by user',
      };
      controls.onProgressCase(working.id, (c) => ({ ...c, orchestration: next }));
    }
    return 'cancelled';
  }
  if (controls.isPaused()) {
    if (working.orchestration) {
      const next: OrchestrationSession = {
        ...working.orchestration,
        status: 'paused',
        updatedAt: new Date().toISOString(),
        activeStageLabel: `Paused at: ${working.orchestration.activeStageLabel}`,
      };
      controls.onProgressCase(working.id, (c) => ({ ...c, orchestration: next }));
    }
    return 'paused';
  }
  return 'ok';
}

export async function startPreliminaryOrchestration(
  question: string,
  targetCase: InvestigationCase,
  controls: OrchestratorControls,
  options?: { maxIterations?: number; maxDocs?: number }
): Promise<InvestigationCase> {
  const { session, caseTitleSuggestion } = await orchestratePreliminaryApi(
    question,
    targetCase.scope,
    controls.signal
  );

  session.maxIterations = options?.maxIterations ?? 2;
  session.maxDocs = options?.maxDocs ?? 18;
  session.status = 'running';
  session.activeStageLabel = 'Dispatching FORAGER across research sub-questions...';

  const updated: InvestigationCase = {
    ...targetCase,
    title:
      !targetCase.title ||
      /^(Untitled|New Investigation|Climate|Current)/i.test(targetCase.title) ||
      targetCase.docs.length === 0
        ? caseTitleSuggestion
        : targetCase.title,
    question: question.trim(),
    orchestration: session,
    audit: [
      {
        at: new Date().toISOString(),
        s: `Orchestrator started preliminary plan for "${question.trim()}" (${session.subQuestions.length} sub-questions)`,
      },
      ...targetCase.audit,
    ].slice(0, 500),
  };

  controls.onProgressCase(updated.id, () => updated);
  return updated;
}

export async function executeOrchestrationLoop(
  initialCase: InvestigationCase,
  controls: OrchestratorControls
): Promise<InvestigationCase> {
  let working: InvestigationCase = JSON.parse(JSON.stringify(initialCase));
  if (!working.orchestration) {
    throw new Error('No orchestration session attached to case.');
  }

  const commit = (next: InvestigationCase) => {
    working = next;
    controls.onProgressCase(working.id, () => working);
  };

  commit({
    ...working,
    orchestration: {
      ...working.orchestration,
      status: 'running',
      error: null,
      updatedAt: new Date().toISOString(),
    },
  });

  try {
    let continueRefining = true;

    while (continueRefining) {
      const sess = working.orchestration!;
      const gate1 = checkPauseOrCancel(working, controls);
      if (gate1 !== 'ok') return working;

      // 1. FORAGER: Execute pending sub-question queries
      const pendingSqs = sess.subQuestions.filter((sq) => sq.status === 'pending');
      if (pendingSqs.length > 0 && working.docs.length < sess.maxDocs) {
        commit({
          ...working,
          orchestration: {
            ...sess,
            activeStageLabel: `FORAGER retrieving sources across ${pendingSqs.length} sub-question(s)...`,
          },
        });

        const discoveredSummary: Array<{
          id: string;
          title: string;
          url: string;
          provider: string;
          category: SourceDoc['category'];
          retrievalDepth: SourceDoc['ret'];
          date?: string;
        }> = [];
        const adapterErrors: string[] = [];

        for (const sq of pendingSqs) {
          if (checkPauseOrCancel(working, controls) !== 'ok') return working;
          if (working.docs.length >= sess.maxDocs) break;

          commit({
            ...working,
            orchestration: {
              ...working.orchestration!,
              subQuestions: working.orchestration!.subQuestions.map((item) =>
                item.id === sq.id ? { ...item, status: 'running' } : item
              ),
            },
          });

          const qList = sq.queries.length ? sq.queries : [sq.question];
          for (const q of qList.slice(0, 2)) {
            if (working.docs.length >= sess.maxDocs) break;
            if (checkPauseOrCancel(working, controls) !== 'ok') return working;
            try {
              const existingKeys = working.docs.map((d) => d.pubKey || computePubKey(d));
              const res = await runAutomatedIngestionApi({
                query: q,
                scope: working.scope,
                caseId: working.id,
                adapters: ['impartial_news', 'academic', 'primary_records'],
                existingDocKeys: existingKeys,
              });
              const existingIds = new Set(working.docs.map((d) => d.id));
              const room = Math.max(0, sess.maxDocs - working.docs.length);
              const freshDocs = res.docs.filter((d) => !existingIds.has(d.id)).slice(0, room);

              for (const fd of freshDocs) {
                discoveredSummary.push({
                  id: fd.id,
                  title: fd.title,
                  url: fd.url,
                  provider: fd.provider,
                  category: fd.category,
                  retrievalDepth: fd.ret,
                  date: fd.date,
                });
              }

              commit({
                ...working,
                docs: [...freshDocs, ...working.docs],
                searches: [
                  {
                    id: uid(),
                    q,
                    adapters: res.adaptersRun,
                    status:
                      res.errors.length === 0
                        ? 'completed'
                        : res.dedupedCount > 0
                        ? 'partial'
                        : 'failed',
                    count: res.retrievedCount,
                    dedupedCount: freshDocs.length,
                    errors: res.errors,
                    at: new Date().toISOString(),
                  },
                  ...working.searches,
                ],
              });
              if (res.errors.length) adapterErrors.push(...res.errors.slice(0, 2));
            } catch (err: any) {
              adapterErrors.push(err?.message || `Query "${q}" failed`);
            }
          }

          commit({
            ...working,
            orchestration: {
              ...working.orchestration!,
              subQuestions: working.orchestration!.subQuestions.map((item) =>
                item.id === sq.id ? { ...item, status: 'completed' } : item
              ),
            },
          });
        }

        const foragerMsg: IntelligenceExchangeMessage = {
          id: 'ex_' + uid(),
          iteration: working.orchestration!.iteration,
          at: new Date().toISOString(),
          fromSystem: 'forager',
          toSystem: 'scav',
          kind: 'sources_discovered',
          summary: `FORAGER retrieved ${discoveredSummary.length} new deduplicated source(s) (total corpus: ${working.docs.length}).`,
          payload: {
            sourceReferences: discoveredSummary.slice(0, 12),
            contradictions: adapterErrors.length ? adapterErrors.slice(0, 4) : undefined,
          },
        };
        commit({
          ...working,
          orchestration: appendExchange(
            working.orchestration!,
            foragerMsg,
            'SCAV 10 verifying claims & quotes across collected sources...'
          ),
        });
      }

      if (checkPauseOrCancel(working, controls) !== 'ok') return working;

      // 2. SCAV 10: Extract & quote-verify pending documents (capped per run for responsiveness)
      const unextracted = working.docs.filter((d) => !d.extracted).slice(0, 12);
      if (unextracted.length > 0) {
        let extractedCount = 0;
        let newEdgesCount = 0;
        const startEdges = working.edges.length;

        for (const doc of unextracted) {
          if (checkPauseOrCancel(working, controls) !== 'ok') return working;
          try {
            const res = await extractDocumentApi(doc);
            commit(applyDocExtraction(working, doc, res));
            extractedCount += 1;
          } catch {
            // Mark skipped/error cleanly without crashing loop
          }
        }
        newEdgesCount = working.edges.length - startEdges;

        const entityLookup = new Map(working.entities.map((e) => [e.id, e.name]));
        const scavMsg: IntelligenceExchangeMessage = {
          id: 'ex_' + uid(),
          iteration: working.orchestration!.iteration,
          at: new Date().toISOString(),
          fromSystem: 'scav',
          toSystem: 'ascent',
          kind: 'claim_extraction',
          summary: `SCAV 10 analyzed ${extractedCount} document(s), verified ${newEdgesCount} new quote-backed claim(s) (total: ${working.edges.length}).`,
          payload: {
            entities: working.entities.slice(0, 12).map((e) => e.name),
            relationships: working.edges.slice(0, 8).map((e) => ({
              from: entityLookup.get(e.from) || e.from,
              relation: e.rel,
              to: entityLookup.get(e.to) || e.to,
              evidenceGrade: computeGrade(e),
              status: e.st,
            })),
            supportingEvidence: working.edges.slice(0, 5).map((e) => ({
              statement: `${entityLookup.get(e.from) || e.from} ${e.rel} ${entityLookup.get(e.to) || e.to}`,
              quote: e.src[0]?.quote,
              sourceTitle: e.src[0]?.title || 'Source',
              sourceUrl: e.src[0]?.url,
              publisher: e.src[0]?.publisher,
              reliability: 'Quote-verified relationship',
              evidenceGrade: computeGrade(e),
            })),
          },
        };
        commit({
          ...working,
          orchestration: appendExchange(
            working.orchestration!,
            scavMsg,
            'ASCENT clustering narratives & checking omissions...'
          ),
        });
      }

      if (checkPauseOrCancel(working, controls) !== 'ok') return working;

      // 3. ASCENT: Narrative clustering, omission matrix & geospatial interest pass
      if (working.docs.length > 0) {
        let corpusAnalysis: CorpusAnalysis | null = null;
        try {
          const res = await analyzeCorpusApi(working);
          corpusAnalysis = res.analysis;
        } catch {
          try {
            const nlpRes = await runStatisticalNlpApi(working);
            corpusAnalysis = nlpRes.analysis;
          } catch {
            corpusAnalysis = null;
          }
        }

        if (corpusAnalysis) {
          const clusterMap = new Map<string, string>();
          for (const cl of corpusAnalysis.clusters) {
            for (const did of cl.docIds) clusterMap.set(did, cl.id);
          }
          commit({
            ...working,
            docs: working.docs.map((d) => ({ ...d, clusterId: clusterMap.get(d.id) || d.clusterId })),
            corpusAnalysis,
          });

          const ascentMsg: IntelligenceExchangeMessage = {
            id: 'ex_' + uid(),
            iteration: working.orchestration!.iteration,
            at: new Date().toISOString(),
            fromSystem: 'ascent',
            toSystem: 'panoptic',
            kind: 'narrative_omission',
            summary: `ASCENT grouped ${corpusAnalysis.docCount} source(s) into ${corpusAnalysis.clusters.length} narrative cluster(s) and ${corpusAnalysis.omissionMatrix.length} omission baseline(s).`,
            payload: {
              findings: [
                corpusAnalysis.impartialitySummary,
                ...corpusAnalysis.clusters.map(
                  (c) => `${c.label} (${c.docIds.length} docs, tone: ${c.dominantTone}): ${c.corePremise}`
                ),
              ],
              contradictions: corpusAnalysis.omissionMatrix
                .filter((row) => row.coverage.some((c) => c.status === 'omitted' || c.status === 'contested'))
                .slice(0, 4)
                .map((row) => `${row.baselineFact}: ${row.framingImpact}`),
            },
          };
          commit({
            ...working,
            orchestration: appendExchange(
              working.orchestration!,
              ascentMsg,
              'PANOPTIC analyzing chronology, Squeeze-Through & falsification tests...'
            ),
          });
        }

        // Optional geospatial interests pass via ASCENT 3D Globe
        if (working.docs.length >= 2 && working.orchestration!.iteration === 1) {
          try {
            const { globalInterests } = await mapGlobalInterestsApi(working);
            const geoMsg: IntelligenceExchangeMessage = {
              id: 'ex_' + uid(),
              iteration: working.orchestration!.iteration,
              at: new Date().toISOString(),
              fromSystem: 'ascent',
              toSystem: 'orchestrator',
              kind: 'geospatial_interest',
              summary: `ASCENT Globe mapped ${globalInterests.regions.length} regional footprint(s) and ${globalInterests.connections.length} cross-regional link(s).`,
              payload: {
                findings: [
                  globalInterests.summary,
                  ...globalInterests.regions
                    .slice(0, 4)
                    .map((r) => `${r.regionName} (${r.country}): ${r.interestTitle} [${r.sector}]`),
                ],
              },
            };
            commit({
              ...working,
              globalInterests,
              orchestration: appendExchange(working.orchestration!, geoMsg),
            });
          } catch {
            // Geospatial pass is additive; continue if offline or unavailable
          }
        }
      }

      if (checkPauseOrCancel(working, controls) !== 'ok') return working;

      // 4. PANOPTIC: Chronology, Squeeze-Through, and Falsification kill conditions
      if (working.docs.length > 0) {
        const pan = await orchestratePanopticApi(
          working,
          working.orchestration!.subQuestions,
          controls.signal
        );
        const now = new Date().toISOString();
        const existingTitles = new Set(working.events.map((e) => `${e.date}|${norm(e.title)}`));
        const freshEvents = pan.events
          .filter((ev) => !existingTitles.has(`${ev.date}|${norm(ev.title)}`))
          .map((ev) => ({ ...ev, id: 'ev_' + uid(), createdAt: now }));

        const existingBills = new Set(working.squeeze.map((s) => norm(`${s.actor}|${s.bill}`)));
        const freshSqueeze = pan.squeeze
          .filter((sq) => !existingBills.has(norm(`${sq.actor}|${sq.bill}`)))
          .map((sq) => ({ ...sq, id: 'sq_' + uid(), createdAt: now }));

        const existingKills = new Set(working.killConditions.map((k) => norm(k)));
        const freshKills = pan.killConditions.filter((k) => !existingKills.has(norm(k)));

        commit({
          ...working,
          events: [...working.events, ...freshEvents],
          squeeze: [...working.squeeze, ...freshSqueeze],
          killConditions: [...working.killConditions, ...freshKills],
          orchestration: mergeRoutingTelemetry(
            appendExchange(
              working.orchestration!,
              { ...pan.exchangeMessage, iteration: working.orchestration!.iteration },
              'Cross-system challenge & disagreement review...'
            ),
            pan.routingMeta
          ),
        });
      }

      if (checkPauseOrCancel(working, controls) !== 'ok') return working;

      // 5. Cross-System Challenge, Disagreement Audit & Iterative Refinement
      const challenge = await orchestrateChallengeApi(
        working,
        working.orchestration!,
        controls.signal
      );

      let nextSess = mergeRoutingTelemetry(working.orchestration!, challenge.routingMeta);
      for (const em of challenge.exchangeMessages) {
        nextSess = appendExchange(nextSess, em);
      }

      if (
        challenge.needsRefinement &&
        challenge.refinementQueries.length > 0 &&
        nextSess.iteration < nextSess.maxIterations &&
        working.docs.length < nextSess.maxDocs
      ) {
        const followUpSqId = 'sq_' + uid();
        nextSess = {
          ...nextSess,
          iteration: nextSess.iteration + 1,
          activeStageLabel: `Refinement pass ${nextSess.iteration + 1}: investigating remaining gaps...`,
          subQuestions: [
            ...nextSess.subQuestions,
            {
              id: followUpSqId,
              question: `Refinement pass: address missing evidence & disagreements (${challenge.unansweredQuestions[0] || 'follow-up attribution'})`,
              rationale: 'Triggered automatically by cross-system challenge audit.',
              targetSystems: ['forager', 'scav', 'ascent'],
              queries: challenge.refinementQueries,
              status: 'pending',
            },
          ],
        };
        commit({ ...working, orchestration: nextSess });
        continue;
      }

      commit({ ...working, orchestration: nextSess });
      continueRefining = false;
    }

    if (checkPauseOrCancel(working, controls) !== 'ok') return working;

    // 6. Final Consolidated Report Synthesis (11 sections)
    commit({
      ...working,
      orchestration: {
        ...working.orchestration!,
        activeStageLabel: 'Synthesizing final 11-section consolidated report...',
      },
    });

    const { consolidatedReport, structuredReport, routingMeta } = await orchestrateConsolidateApi(
      working,
      working.orchestration!,
      controls.signal
    );

    const finishedAt = new Date().toISOString();
    const finalSession = mergeRoutingTelemetry(
      {
        ...working.orchestration!,
        status: 'completed',
        completedAt: finishedAt,
        updatedAt: finishedAt,
        activeStageLabel: 'Completed multi-system investigation',
        consolidatedReport,
      },
      routingMeta
    );

    commit({
      ...working,
      structuredReport,
      report: working.report || consolidatedReport.executiveSummary,
      orchestration: {
        ...finalSession,
        history: [
          ...working.orchestration!.history,
          {
            at: finishedAt,
            stage: 'completed',
            message: `Generated consolidated 11-section report citing ${consolidatedReport.supportingEvidenceAndCitations.length} source(s).`,
          },
        ],
      },
      audit: [
        {
          at: finishedAt,
          s: `Completed Question-to-Intelligence orchestration (${working.docs.length} sources, ${working.edges.length} claims, ${working.events.length} timeline events)`,
        },
        ...working.audit,
      ].slice(0, 500),
    });

    return working;
  } catch (err: any) {
    if (err?.name === 'AbortError' || controls.isCancelled()) {
      const cancelledSess: OrchestrationSession = {
        ...working.orchestration!,
        status: 'cancelled',
        updatedAt: new Date().toISOString(),
        activeStageLabel: 'Investigation cancelled',
      };
      commit({ ...working, orchestration: cancelledSess });
      return working;
    }
    const erroredSess: OrchestrationSession = {
      ...working.orchestration!,
      status: 'error',
      updatedAt: new Date().toISOString(),
      error: err?.message || 'Orchestration encountered an unexpected error.',
      activeStageLabel: 'Stopped on error (can resume)',
    };
    commit({ ...working, orchestration: erroredSess });
    return working;
  }
}
