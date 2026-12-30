// Unified SCAVENGER Squeeze Through Investigation Engine (scav-squeeze-through-001)
// Reuses existing InvestigationCase sources, entities, quote-verified edges,
// chronology events, ASCENT corpus omissions, PANOPTIC traces, and declarative framework metadata.
// Never manufactures connections or treats correlation, donation, or benefit alone as proof of causation.

import type {
  Edge,
  InvestigationCase,
  SourceDoc,
  SqueezeActivationMode,
  SqueezeThroughCaseState,
  SqueezeThroughClassification,
  SqueezeThroughLinkFinding,
  SqueezeThroughTimelineStep,
} from '../types/investigation.ts';
import { getActiveSqueezeThroughFramework, type DeclarativePack } from './declarativePacks.ts';
import {
  computeGrade,
  extractDeterministicEdges,
  findIndirectBridges,
  norm,
  uid,
} from './scav.ts';

export interface SqueezeFrameworkSpec {
  id: string;
  version: string;
  title: string;
  category: string;
  purpose: string;
  coreMetaphor: string;
  operatingPrinciple: string;
  triggerConditions: string[];
  stages: Array<{ stage: number; name: string; questions: string[] }>;
  classifications: SqueezeThroughClassification[];
  prohibitedAssumptions: string[];
  outputSections: string[];
  conclusionRule: string;
  integration: Record<'scav' | 'forager' | 'ascent' | 'panoptic' | 'corvus', string>;
}

export function getSqueezeFrameworkSpec(): SqueezeFrameworkSpec {
  const pack: DeclarativePack | null = getActiveSqueezeThroughFramework();
  const d = pack?.data || {};
  const stages = Array.isArray(d.investigation_stages)
    ? d.investigation_stages.map((st: any, i: number) => ({
        stage: Number(st.stage ?? i + 1),
        name: String(st.name || `Stage ${i + 1}`),
        questions: Array.isArray(st.questions) ? st.questions.map(String) : [],
      }))
    : (Array.isArray(d.stages) ? d.stages : []).map((label: string, i: number) => ({
        stage: i + 1,
        name: String(label).split('—')[0].trim(),
        questions: [String(label)],
      }));

  return {
    id: pack?.id || 'scav-squeeze-through-001',
    version: pack?.version || '1.0.0',
    title: String(d.title || 'Squeeze Through'),
    category: String(d.category || 'Policy Influence and Private Benefit'),
    purpose: String(
      d.purpose ||
        'Identify how government actions presented as serving public interests can create, preserve or expand opportunities for private interests.'
    ),
    coreMetaphor: String(
      d.core_metaphor ||
        'A government action opens or changes a door. A private interest may recognise the opening and position itself to pass through it.'
    ),
    operatingPrinciple: String(
      d.operating_principle ||
        'Investigate the opening, the positioning, the relationships and the resulting benefits. Do not presume corruption, coordination, intent or causation.'
    ),
    triggerConditions: Array.isArray(d.trigger_conditions)
      ? d.trigger_conditions.map(String)
      : Array.isArray(d.activation?.trigger_conditions)
      ? d.activation.trigger_conditions.map(String)
      : [
          'A government policy creates or changes an economic opportunity.',
          'A public intervention has identifiable private beneficiaries.',
          'A donor or influential individual has interests connected to a government decision.',
          'A regulatory change alters market access, ownership or competition.',
          'A public-interest justification coincides with a concentrated private benefit.',
        ],
    stages,
    classifications: Array.isArray(d.relationship_classifications)
      ? (d.relationship_classifications as SqueezeThroughClassification[])
      : [
          'Documented funding',
          'Documented access',
          'Documented lobbying',
          'Documented policy participation',
          'Documented financial benefit',
          'Direct influence evidenced',
          'Indirect influence evidenced',
          'Interest alignment',
          'Opportunity without proven influence',
          'Inference',
          'Coincidence',
          'Speculation',
          'Unknown',
        ],
    prohibitedAssumptions: Array.isArray(d.prohibited_assumptions)
      ? d.prohibited_assumptions.map(String)
      : [
          'A political donation proves a purchased decision.',
          'A beneficiary necessarily influenced the policy.',
          'A policy benefiting a donor was designed for that donor.',
          'A meeting proves an agreement.',
          'A shared political interest proves coordination.',
          'A public-interest justification is necessarily genuine or necessarily false.',
        ],
    outputSections: Array.isArray(d.output?.sections)
      ? d.output.sections.map(String)
      : [
          'Executive Summary',
          'Public Purpose and Government Action',
          'The Opening Created or Preserved',
          'Private Interests and Beneficiaries',
          'Funding and Political Relationships',
          'Access and Lobbying Chronology',
          'Policy Adoption and Implementation',
          'Financial and Strategic Outcomes',
          'Counter-Evidence and Alternative Explanations',
          'Falsification Tests',
          'Evidence Gaps',
          'Final Evidence Assessment',
        ],
    conclusionRule: String(
      d.output?.conclusion_rule ||
        'Report separately what happened, who benefited, who had access, what influence is evidenced and what remains unproven.'
    ),
    integration: {
      scav: String(d.integration?.scav || 'Identify policy claims, actors and government decisions.'),
      forager: String(
        d.integration?.forager ||
          'Collect and verify public records, financial disclosures, lobbying records and independent reporting.'
      ),
      ascent: String(
        d.integration?.ascent ||
          'Examine narratives, public justifications, omissions and competing explanations.'
      ),
      panoptic: String(
        d.integration?.panoptic ||
          'Build chronology, relationships, policy changes and beneficiary analysis.'
      ),
      corvus: String(
        d.integration?.corvus || 'Coordinate evidence, validation, review and final reporting.'
      ),
    },
  };
}

export interface SqueezeTriggerDetection {
  detected: boolean;
  triggerScore: number;
  matchedTriggers: string[];
}

const POLICY_RE =
  /\b(policy|bill|statute|regulation|regulatory|procurement|tender|license|licence|permit|exemption|subsidy|grant|tariff|zoning|amendment|contract award|minister|treasury|department|parliament|government|authority|commission)\b/i;
const OPPORTUNITY_RE =
  /\b(opportunity|market access|contract|awarded|tender|exclusive|license|licence|exemption|commercial|concession|procurement|allocation|incentive|subsidy|privatization|privatisation)\b/i;
const BENEFICIARY_RE =
  /\b(beneficiar\w*|won the contract|awarded to|awarded a contract|received \$|received R|revenue|profit|market share|private\s+(?:firm|company|operator|contractor|investor|business(?:es)?)|companies|businesses)\b/i;
const INFLUENCE_RE =
  /\b(donat\w*|donor|contribut\w*|lobb\w*|met with|meeting|consult\w*|submi\w*|draft\w*|advis\w*|campaign finance|fec|lda|disclosure|aligned)\b/i;
const PUBLIC_PURPOSE_RE =
  /\b(public interest|public purpose|clean energy|grid stability|safety|housing|health|efficiency|competition|moderni[sz]ation|transparency|reform|affordab\w*|protect consumers)\b/i;
const COUNTER_RE =
  /\b(did not influence|no influence|rejected|declined|denied|refuted|contradict\w*|independent(?:ly)?|regardless of|prior to any|already eligible|open competitive bid|competitive tender|no record of|no evidence of|unrelated|never met|excluded|not adopted|failed to pass|withdrawn|after the decision)\b/i;

export function detectSqueezeThroughTriggers(c: InvestigationCase): SqueezeTriggerDetection {
  const corpusText = [
    c.question || '',
    c.title || '',
    c.scope || '',
    ...(c.docs || []).map((d) => `${d.title}\n${d.text}`),
    ...(c.events || []).map((e) => `${e.title} ${e.notes}`),
    ...(c.squeeze || []).map((s) => `${s.bill} ${s.publicJustification} ${s.interest} ${s.lobby}`),
  ].join('\n');

  const matchedTriggers: string[] = [];
  const hasPolicy = POLICY_RE.test(corpusText);
  const hasOpp = OPPORTUNITY_RE.test(corpusText);
  const hasBen =
    BENEFICIARY_RE.test(corpusText) ||
    (c.edges || []).some((e) => e.rel === 'contracted' || e.rel === 'funded' || e.rel === 'owned') ||
    (c.squeeze || []).some((s) => Boolean(s.beneficiary?.trim()));
  const hasDonorOrLobby =
    INFLUENCE_RE.test(corpusText) ||
    (c.edges || []).some((e) =>
      ['donated_to', 'lobbied', 'met_with', 'advised', 'funded'].includes(e.rel)
    );
  const hasPublicRationale =
    PUBLIC_PURPOSE_RE.test(corpusText) ||
    (c.squeeze || []).some((s) => Boolean(s.publicJustification?.trim()));

  if (hasPolicy && hasOpp) {
    matchedTriggers.push('A government policy creates or changes an economic opportunity.');
  }
  if (hasPolicy && hasBen) {
    matchedTriggers.push('A public intervention has identifiable private beneficiaries.');
  }
  if (hasDonorOrLobby && (hasPolicy || (c.squeeze || []).length > 0)) {
    matchedTriggers.push('A donor or influential individual has interests connected to a government decision.');
  }
  if (/\b(regulat\w*|zoning|licensing|market access|ownership|competition|exemption|tariff)\b/i.test(corpusText)) {
    matchedTriggers.push('A regulatory change alters market access, ownership or competition.');
  }
  if (hasPublicRationale && (hasOpp || hasBen)) {
    matchedTriggers.push('A public-interest justification coincides with a concentrated private benefit.');
  }

  const triggerScore = matchedTriggers.length;
  const detected =
    triggerScore >= 2 ||
    (c.squeeze || []).length > 0 ||
    (hasPolicy && hasDonorOrLobby);

  return { detected, triggerScore, matchedTriggers };
}

function splitSentences(text: string): string[] {
  return String(text || '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);
}

function extractDateFromText(raw: string, fallback = ''): string {
  const iso = raw.match(/\b((?:19|20)\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const ym = raw.match(/\b((?:19|20)\d{2}-\d{2})\b/);
  if (ym) return ym[1];
  const yr = raw.match(/\b((?:19|20)\d{2})\b/);
  if (yr) return yr[1];
  return fallback;
}

function uniqNames(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 2) continue;
    const key = norm(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function extractNamedOrgsFromSentence(sentence: string): string[] {
  const matches =
    sentence.match(/\b[A-Z][A-Za-z0-9&'.-]+(?:\s+(?:Inc|Corp|Ltd|LLC|Holdings|Group|Energy|Bio|Tech|Logistics|Capital|Associates|Partners|Foundation|Council|Association|Ministry|Department|Agency|Authority|Commission|Committee|[A-Z][A-Za-z0-9&'.-]+)){0,4}\b/g) ||
    [];
  const stop = new Set([
    'The', 'This', 'That', 'These', 'Those', 'On', 'In', 'At', 'After', 'Before', 'During',
    'Under', 'However', 'According', 'Independent', 'Public', 'Private', 'Multiple', 'No',
    'Government', 'Additionally', 'Although', 'Because', 'Meanwhile', 'Later', 'Several',
  ]);
  return matches.filter((m) => !stop.has(m.split(' ')[0]) && m.length >= 4);
}

function classifyEdgeLink(
  edge: Edge,
  disprovedByContra: boolean,
  hasAdoptedPolicyMechanism: boolean
): SqueezeThroughClassification {
  if (disprovedByContra) return 'Unknown';
  if (edge.rel === 'donated_to' || edge.rel === 'funded') return 'Documented funding';
  if (edge.rel === 'lobbied') {
    return hasAdoptedPolicyMechanism ? 'Direct influence evidenced' : 'Documented lobbying';
  }
  if (edge.rel === 'met_with') return 'Documented access';
  if (edge.rel === 'advised') return 'Documented policy participation';
  if (edge.rel === 'contracted') return 'Documented financial benefit';
  if (edge.rel === 'owned' || edge.rel === 'director_of' || edge.rel === 'board_member') {
    return 'Interest alignment';
  }
  return 'Inference';
}

export function runSqueezeThroughInvestigation(
  c: InvestigationCase,
  activationOverride?: SqueezeActivationMode
): SqueezeThroughCaseState {
  const spec = getSqueezeFrameworkSpec();
  const detection = detectSqueezeThroughTriggers(c);
  const existing = c.squeezeAnalysis;
  const activation: SqueezeActivationMode =
    activationOverride ?? existing?.activation ?? (detection.detected ? 'auto' : 'auto');

  const entityName = new Map((c.entities || []).map((e) => [e.id, e.name]));
  const docs = c.docs || [];

  // 1. Collect quote-verified edges from existing SCAV edges + deterministic grammar pass over docs
  const classifiedLinks: SqueezeThroughLinkFinding[] = [];
  const seenLinkKey = new Set<string>();

  const counterEvidence: SqueezeThroughCaseState['counterEvidence'] = [];
  const seenCounter = new Set<string>();

  const addCounter = (statement: string, sourceTitle: string, sourceUrl: string, disprovesClaim: boolean) => {
    const clean = statement.trim();
    if (!clean) return;
    const key = norm(clean).slice(0, 120);
    if (seenCounter.has(key)) return;
    seenCounter.add(key);
    counterEvidence.push({
      id: 'sqce_' + uid(),
      statement: clean,
      sourceTitle: sourceTitle || 'Case record',
      sourceUrl: sourceUrl || '',
      disprovesClaim,
    });
  };

  for (const edge of c.edges || []) {
    if (edge.st === 'rejected') continue;
    const from = entityName.get(edge.from) || edge.from;
    const to = entityName.get(edge.to) || edge.to;
    const contradictingContra = (edge.contra || []).filter((x) => x.status === 'contradicts');
    const anyContra = edge.contra || [];
    for (const ce of anyContra) {
      addCounter(
        `${ce.quote || ce.note || `${from} -> ${to} contested`}${ce.reviewNote ? ` (${ce.reviewNote})` : ''}`,
        ce.title,
        ce.url,
        ce.status === 'contradicts'
      );
    }

    const disproved = contradictingContra.length > 0;
    const hasAdopted = (c.squeeze || []).some(
      (s) =>
        ['amended', 'passed', 'enacted', 'implemented'].includes(s.outcome) &&
        (norm(s.actor).includes(norm(from)) || norm(s.beneficiary).includes(norm(from)))
    );
    const cls = classifyEdgeLink(edge, disproved, hasAdopted);
    const src = edge.src[0];
    const key = `${norm(from)}|${cls}|${norm(to)}`;
    seenLinkKey.add(key);
    classifiedLinks.push({
      id: `sql_${edge.id}`,
      actor: from,
      target: to,
      classification: cls,
      epistemicStatus: disproved
        ? 'disproved'
        : edge.src.length > 0 && edge.st !== 'contested'
        ? 'established_fact'
        : 'inference',
      date: src?.date || extractDateFromText(src?.quote || ''),
      quote: src?.quote || `${from} ${edge.rel} ${to}`,
      sourceTitle: src?.title || 'SCAV verified edge',
      sourceUrl: src?.url || '',
      provider: src?.publisher || 'Case record',
      evidenceGrade: computeGrade(edge),
      note: disproved
        ? `Disproved or contradicted by counter-evidence: ${contradictingContra[0]?.quote || contradictingContra[0]?.note}`
        : `SCAV edge (${edge.rel}) backed by ${edge.src.length} source(s), grade ${computeGrade(edge)}/7.`,
      counterEvidence: anyContra[0]?.quote || anyContra[0]?.note,
    });
  }

  // Deterministic scan across docs for links not yet promoted to active edges
  for (const d of docs) {
    const det = extractDeterministicEdges(d.text);
    for (const cand of det) {
      const hasAdopted = (c.squeeze || []).some(
        (s) =>
          ['amended', 'passed', 'enacted', 'implemented'].includes(s.outcome) &&
          norm(s.actor).includes(norm(cand.from))
      );
      const fakeEdge: Edge = {
        id: 'tmp',
        from: cand.from,
        to: cand.to,
        rel: cand.relation,
        st: 'proposed',
        conf: cand.confidence,
        evidenceLevel: 2,
        src: [
          {
            doc: d.id,
            title: d.title,
            url: d.url,
            publisher: d.provider || d.root || 'Document',
            pubKey: d.pubKey || d.id,
            ret: d.ret,
            quote: cand.quote,
            text: d.text,
            date: d.date,
          },
        ],
        contra: [],
        primaryReviewed: d.category === 'primary_record',
        ver: [],
      };
      const cls = classifyEdgeLink(fakeEdge, false, hasAdopted);
      const key = `${norm(cand.from)}|${cls}|${norm(cand.to)}`;
      if (seenLinkKey.has(key)) continue;
      seenLinkKey.add(key);
      classifiedLinks.push({
        id: 'sqd_' + uid(),
        actor: cand.from,
        target: cand.to,
        classification: cls,
        epistemicStatus: d.category === 'primary_record' ? 'established_fact' : 'inference',
        date: cand.date || d.date || '',
        quote: cand.quote,
        sourceTitle: d.title,
        sourceUrl: d.url,
        provider: d.provider || 'Document',
        evidenceGrade: computeGrade(fakeEdge),
        note: `Candidate extracted verbatim from "${d.title}" (${cand.relation}). Pending SCAV formal promotion if needed.`,
      });
    }
  }

  // Also include indirect bridges as strict non-causal leads
  for (const br of findIndirectBridges(c.edges || []).slice(0, 4)) {
    const a = entityName.get(br.fromId) || br.fromId;
    const mid = entityName.get(br.bridgeId) || br.bridgeId;
    const b = entityName.get(br.toId) || br.toId;
    classifiedLinks.push({
      id: `sqbr_${br.id}`,
      actor: a,
      target: b,
      classification: 'Inference',
      epistemicStatus: 'inference',
      quote: `Indirect 2-hop connection via ${mid} (${br.viaRelations.join(' / ')}).`,
      sourceTitle: 'SCAV Graph Lead',
      sourceUrl: '',
      provider: 'Relationship Graph',
      evidenceGrade: 1,
      note: br.caution,
    });
  }

  // 2. Scan sentences in docs for policy openings, justifications, lobbying outcomes, multiple beneficiaries, and counter-evidence
  const timeline: SqueezeThroughTimelineStep[] = [];
  const seenStep = new Set<string>();
  const alternatives: string[] = [];
  const docDecisionMakers: string[] = [];
  const docDonors: string[] = [];
  const docLobbyists: string[] = [];
  const docBeneficiaries: string[] = [];
  const docOrgs: string[] = [];
  const policyMentions: string[] = [];
  const publicPurposeNotes: string[] = [];

  let explicitNoBeneficiary = false;
  let explicitMultipleUnrelated = false;
  let explicitLobbyRejectedOrUnadopted = false;
  let explicitLobbySucceeded = false;
  let explicitCounterDisproof = false;
  let explicitCommercialOpening = false;

  const pushTimelineStep = (step: Omit<SqueezeThroughTimelineStep, 'id'>) => {
    const key = `${step.date}|${step.stageTag}|${norm(step.title).slice(0, 50)}`;
    if (seenStep.has(key)) return;
    seenStep.add(key);
    timeline.push({ ...step, id: 'sqt_' + uid() });
  };

  for (const d of docs) {
    const sents = splitSentences(d.text);
    for (const s of sents) {
      const dt = extractDateFromText(s, d.date || 'undated');
      const orgs = extractNamedOrgsFromSentence(s);
      docOrgs.push(...orgs);

      if (/\b(no\s+(?:private\s+)?beneficiar\w*|no\s+commercial\s+(?:firm|entity|recipient)|public[-\s]only|returned to taxpayers|strictly public agencies)\b/i.test(s)) {
        explicitNoBeneficiary = true;
      }
      if (/\b(unrelated|multiple\s+(?:independent\s+)?(?:businesses|firms|companies|vendors|contractors|applicants)|across\s+diverse\s+sectors|broad\s+industry)\b/i.test(s)) {
        explicitMultipleUnrelated = true;
      }
      if (
        /\b(lobb\w*|submitted\s+(?:a\s+)?(?:proposal|request|amendment)|met\s+with)\b/i.test(s) &&
        /\b(rejected|declined|failed|not\s+adopted|no\s+effect|dropped|left\s+unchanged|denied|no\s+evidence\s+(?:of\s+)?influence|had\s+no\s+bearing)\b/i.test(s)
      ) {
        explicitLobbyRejectedOrUnadopted = true;
      }
      if (
        /\b(lobb\w*|proposal|recommendation|amendment|draft)\b/i.test(s) &&
        /\b(adopted|incorporated|enacted|inserted|approved)\b/i.test(s) &&
        !COUNTER_RE.test(s)
      ) {
        explicitLobbySucceeded = true;
      }
      if (
        POLICY_RE.test(s) &&
        OPPORTUNITY_RE.test(s) &&
        !/\bno\s+commercial\s+(?:firm|entity|recipient)\b/i.test(s)
      ) {
        explicitCommercialOpening = true;
      }

      if (COUNTER_RE.test(s)) {
        const isDisproof =
          /\b(disprov\w*|refut\w*|contradict\w*|did not influence|no influence|never met|prior to|after the decision|withdrawn|fabricated|erroneous)\b/i.test(
            s
          );
        if (isDisproof) explicitCounterDisproof = true;
        addCounter(s, d.title, d.url, isDisproof);
        if (/\b(independent|public-interest|technical|audit|budget|market-wide|open competitive)\b/i.test(s)) {
          alternatives.push(`${s} [${d.title}]`);
        }
        pushTimelineStep({
          date: dt,
          stageTag: 'counter_evidence',
          title: s.slice(0, 90),
          actors: orgs.slice(0, 3).join(', ') || d.provider,
          detail: s,
          sourceTitle: d.title,
          sourceUrl: d.url,
          epistemicStatus: isDisproof ? 'disproved' : 'established_fact',
        });
      }

      if (/\b(minister|ministry|department|treasury|commission|regulator|authority|council|parliament|board)\b/i.test(s)) {
        const dm = s.match(/\b(?:Minister|Ministry|Department|Treasury|Commission|Authority|Council|Agency|Parliament)\s+(?:of\s+[A-Z][A-Za-z]+|[A-Z][A-Za-z]+)?/g);
        if (dm) docDecisionMakers.push(...dm);
      }

      if (/\b(donat\w*|contribut\w*|campaign|fec|party funding)\b/i.test(s)) {
        docDonors.push(...orgs.slice(0, 2));
        pushTimelineStep({
          date: dt,
          stageTag: 'funding',
          title: s.slice(0, 90),
          actors: orgs.slice(0, 3).join(', ') || d.provider,
          detail: s,
          sourceTitle: d.title,
          sourceUrl: d.url,
          epistemicStatus: 'established_fact',
        });
      }

      if (/\b(lobb\w*|lda|met with|meeting|submission|submitted|advocat\w*|comment letter)\b/i.test(s)) {
        docLobbyists.push(...orgs.slice(0, 2));
        pushTimelineStep({
          date: dt,
          stageTag: 'access_lobbying',
          title: s.slice(0, 90),
          actors: orgs.slice(0, 3).join(', ') || d.provider,
          detail: s,
          sourceTitle: d.title,
          sourceUrl: d.url,
          epistemicStatus: 'established_fact',
        });
      }

      if (PUBLIC_PURPOSE_RE.test(s) && POLICY_RE.test(s)) {
        publicPurposeNotes.push(s);
        pushTimelineStep({
          date: dt,
          stageTag: 'public_purpose',
          title: s.slice(0, 90),
          actors: orgs.slice(0, 2).join(', ') || 'Government / Regulator',
          detail: s,
          sourceTitle: d.title,
          sourceUrl: d.url,
          epistemicStatus: 'established_fact',
        });
      }

      if (POLICY_RE.test(s) && (OPPORTUNITY_RE.test(s) || /\b(enacted|passed|issued|approved|changed|amended|announced|introduced)\b/i.test(s))) {
        policyMentions.push(s);
        pushTimelineStep({
          date: dt,
          stageTag: /\b(enacted|passed|implemented|adopted)\b/i.test(s) ? 'adoption' : 'state_intervention',
          title: s.slice(0, 90),
          actors: orgs.slice(0, 3).join(', ') || 'Decision-maker',
          detail: s,
          sourceTitle: d.title,
          sourceUrl: d.url,
          epistemicStatus: 'established_fact',
        });
      }

      const govOrPolicyRe =
        /\b(minister|ministry|department|treasury|commission|authority|council|agency|parliament|regulator|government|policy|regulation|statute|bill|act|order|rule|tender|gazette|rebate|fund|modernization|program)\b/i;

      if (
        !explicitNoBeneficiary &&
        BENEFICIARY_RE.test(s) &&
        !/\bno\s+(?:private\s+)?beneficiar/i.test(s)
      ) {
        const privateBenefs = orgs.filter((o) => !govOrPolicyRe.test(o));
        docBeneficiaries.push(...privateBenefs.slice(0, 4));
        pushTimelineStep({
          date: dt,
          stageTag: 'benefit',
          title: s.slice(0, 90),
          actors: privateBenefs.slice(0, 3).join(', ') || orgs.slice(0, 3).join(', ') || 'Beneficiary',
          detail: s,
          sourceTitle: d.title,
          sourceUrl: d.url,
          epistemicStatus: 'established_fact',
        });
      }
    }
  }

  // Incorporate existing PANOPTIC timeline events and SqueezeTrace records (zero duplicate store)
  for (const ev of c.events || []) {
    pushTimelineStep({
      date: ev.date || 'undated',
      stageTag: POLICY_RE.test(ev.title) ? 'state_intervention' : 'positioning',
      title: ev.title,
      actors: ev.actors,
      detail: ev.notes || ev.title,
      sourceTitle: ev.source || 'PANOPTIC timeline event',
      sourceUrl: ev.url || '',
      epistemicStatus: 'established_fact',
    });
  }

  for (const sq of c.squeeze || []) {
    if (sq.actor) docOrgs.push(sq.actor);
    if (sq.beneficiary) docBeneficiaries.push(sq.beneficiary);
    if (sq.lobbyDate || sq.lobby) {
      pushTimelineStep({
        date: sq.lobbyDate || 'undated',
        stageTag: 'access_lobbying',
        title: `${sq.actor}: ${sq.lobby || sq.interest}`,
        actors: sq.actor,
        detail: sq.linkEvidence || sq.lobby || sq.interest,
        sourceTitle: sq.bill,
        sourceUrl: '',
        epistemicStatus: sq.linkEvidence ? 'established_fact' : 'inference',
      });
    }
    if (sq.entryDate || sq.bill) {
      pushTimelineStep({
        date: sq.entryDate || 'undated',
        stageTag: ['passed', 'enacted', 'implemented', 'amended'].includes(sq.outcome)
          ? 'adoption'
          : 'state_intervention',
        title: `${sq.bill} (${sq.outcome})`,
        actors: sq.beneficiary || sq.actor,
        detail: sq.wording || sq.publicJustification || sq.linkEvidence,
        sourceTitle: sq.location || sq.bill,
        sourceUrl: '',
        epistemicStatus: sq.outcome === 'removed' ? 'disproved' : 'established_fact',
      });
    }
    if (sq.counter) {
      const disproved = /\b(disprov|reject|contradict|independent|unrelated)\b/i.test(sq.counter);
      if (disproved) explicitCounterDisproof = true;
      addCounter(sq.counter, sq.bill, '', disproved);
    }
  }

  // Merge entity roles from SCAV entities + edges
  const govEntityIds = new Set(
    (c.entities || []).filter((e) => e.type === 'government').map((e) => norm(e.name))
  );
  for (const e of c.entities || []) {
    if (e.type === 'government') docDecisionMakers.push(e.name);
    if (e.type === 'company' || e.type === 'organisation') docOrgs.push(e.name);
  }
  for (const edge of c.edges || []) {
    if (edge.st === 'rejected') continue;
    const from = entityName.get(edge.from) || edge.from;
    const to = entityName.get(edge.to) || edge.to;
    if (edge.rel === 'donated_to' || edge.rel === 'funded') docDonors.push(from);
    if (edge.rel === 'lobbied' || edge.rel === 'met_with' || edge.rel === 'advised') docLobbyists.push(from);
    if (edge.rel === 'contracted' && !govEntityIds.has(norm(to))) docBeneficiaries.push(to);
  }

  const roles = {
    decisionMakers: uniqNames(docDecisionMakers).slice(0, 12),
    donors: uniqNames(docDonors).slice(0, 12),
    lobbyists: uniqNames(docLobbyists).slice(0, 12),
    organisations: uniqNames(docOrgs).slice(0, 16),
    beneficiaries: explicitNoBeneficiary
      ? []
      : uniqNames(docBeneficiaries.filter((b) => !govEntityIds.has(norm(b)))).slice(0, 12),
  };

  // Sort timeline chronologically (undated last)
  timeline.sort((a, b) => {
    const au = a.date === 'undated' || !a.date;
    const bu = b.date === 'undated' || !b.date;
    if (au && bu) return 0;
    if (au) return 1;
    if (bu) return -1;
    return a.date.localeCompare(b.date);
  });

  // Determine honest situation classification (CORVUS synthesis obeying Prohibited Assumptions)
  const hasContraDisproof =
    explicitCounterDisproof || counterEvidence.some((x) => x.disprovesClaim);
  const hasVerifiedLobbyTrace =
    explicitLobbySucceeded ||
    (c.squeeze || []).some(
      (s) =>
        ['amended', 'passed', 'enacted', 'implemented'].includes(s.outcome) &&
        Boolean(s.linkEvidence?.trim())
    );
  const hasDonor = roles.donors.length > 0 || classifiedLinks.some((l) => l.classification === 'Documented funding');
  const hasLobbying = roles.lobbyists.length > 0 || classifiedLinks.some((l) => l.classification === 'Documented lobbying' || l.classification === 'Documented access');
  const hasBenefit = roles.beneficiaries.length > 0 || classifiedLinks.some((l) => l.classification === 'Documented financial benefit');

  let situationKind: SqueezeThroughCaseState['summary']['situationKind'] = 'insufficient_records';
  if (docs.length === 0 && (c.squeeze || []).length === 0) {
    situationKind = 'insufficient_records';
  } else if (hasContraDisproof) {
    situationKind = 'disproved_by_counter_evidence';
  } else if (
    explicitNoBeneficiary ||
    (!hasBenefit && !explicitCommercialOpening && policyMentions.length > 0 && !hasLobbying && !hasDonor)
  ) {
    situationKind = 'public_interest_no_private_beneficiary';
  } else if (hasLobbying && (explicitLobbyRejectedOrUnadopted || !hasVerifiedLobbyTrace)) {
    situationKind = 'lobbying_without_proven_adoption';
  } else if (hasVerifiedLobbyTrace && !hasContraDisproof) {
    situationKind = 'documented_influence';
  } else if (explicitMultipleUnrelated || roles.beneficiaries.length >= 3) {
    situationKind = 'broad_market_multiple_beneficiaries';
  } else if (hasBenefit || explicitCommercialOpening || policyMentions.length > 0) {
    situationKind = 'opportunity_without_proven_influence';
  }

  // Ensure every non-causal donor/benefit correlation gets an explicit non-causal label
  if (hasDonor && hasBenefit && !hasVerifiedLobbyTrace && !hasContraDisproof) {
    for (const donor of roles.donors) {
      for (const ben of roles.beneficiaries) {
        if (norm(donor) === norm(ben) || norm(ben).includes(norm(donor)) || norm(donor).includes(norm(ben))) {
          const exists = classifiedLinks.some(
            (l) => l.classification === 'Opportunity without proven influence' && norm(l.actor) === norm(donor)
          );
          if (!exists) {
            classifiedLinks.push({
              id: 'sq_opp_' + uid(),
              actor: donor,
              target: policyMentions[0]?.slice(0, 60) || c.title,
              classification: 'Opportunity without proven influence',
              epistemicStatus: 'inference',
              quote: 'Donor benefited from or qualified under policy; no documented lobbying/drafting mechanism established.',
              sourceTitle: 'CORVUS Prohibited-Assumptions Check',
              sourceUrl: '',
              provider: 'CORVUS Governance',
              evidenceGrade: 2,
              note: 'Prohibited assumption guard: a political donation plus later benefit does not prove a purchased or influenced decision.',
            });
          }
        }
      }
    }
  }

  // Separate Established Facts vs. Inferences & Unproven Claims
  const establishedFacts: string[] = [];
  for (const l of classifiedLinks.filter((x) => x.epistemicStatus === 'established_fact').slice(0, 8)) {
    establishedFacts.push(
      `[${l.classification}${l.date ? ` · ${l.date}` : ''}] ${l.actor} -> ${l.target}: "${l.quote.slice(0, 180)}" (${l.sourceTitle})`
    );
  }
  for (const p of policyMentions.slice(0, 3)) {
    establishedFacts.push(`[State intervention] ${p.slice(0, 220)}`);
  }

  const inferencesAndUnproven: string[] = [];
  for (const l of classifiedLinks.filter((x) => x.epistemicStatus !== 'established_fact').slice(0, 6)) {
    inferencesAndUnproven.push(`[${l.classification} · ${l.epistemicStatus.toUpperCase()}] ${l.actor} -> ${l.target}: ${l.note}`);
  }

  if (situationKind === 'disproved_by_counter_evidence') {
    inferencesAndUnproven.unshift(
      'Proposed causal connection between private actor and policy decision is disproved or contradicted by recorded counter-evidence.'
    );
  } else if (situationKind === 'lobbying_without_proven_adoption') {
    inferencesAndUnproven.unshift(
      'Lobbying or access occurred, but documentary evidence does not show that the policy decision adopted the request or resulted from that lobbying.'
    );
  } else if (situationKind === 'public_interest_no_private_beneficiary') {
    inferencesAndUnproven.unshift(
      'No identifiable private beneficiary was established from the supplied records; causal private-benefit inference is withheld.'
    );
  } else if (situationKind === 'broad_market_multiple_beneficiaries') {
    inferencesAndUnproven.unshift(
      'Multiple unrelated firms/organisations benefited under the same rule; broad benefit across competitors weakens single-actor capture claims without further clause-level tracing.'
    );
  } else if (situationKind === 'opportunity_without_proven_influence') {
    inferencesAndUnproven.unshift(
      'Policy created or preserved a commercial opportunity coinciding with positioned actors/donors, but direct or indirect policy influence remains unproven.'
    );
  }

  // ASCENT omission & alternative explanations integration
  if (c.corpusAnalysis?.omissionMatrix?.length) {
    for (const row of c.corpusAnalysis.omissionMatrix.slice(0, 3)) {
      if (row.framingImpact) {
        alternatives.push(`ASCENT omission check (${row.baselineFact}): ${row.framingImpact}`);
      }
    }
  }
  if (alternatives.length === 0 && publicPurposeNotes.length > 0) {
    alternatives.push(
      `Stated public-interest rationale (${publicPurposeNotes[0].slice(0, 140)}...) may independently explain the intervention without private coordination.`
    );
  }

  // Evidence Gaps (FORAGER provenance audit)
  const evidenceGaps: string[] = [];
  const hasPrimary = docs.some((d) => d.category === 'primary_record');
  if (!hasPrimary) {
    evidenceGaps.push('No primary official registry records ingested yet (e.g., FEC, Senate LDA, FARA, official gazette, procurement award notices).');
  }
  if (!hasVerifiedLobbyTrace && !hasContraDisproof) {
    evidenceGaps.push('No dated clause-by-clause draft comparison or submission-to-adoption document links any actor request to final policy text.');
  }
  if (timeline.every((t) => !t.date || t.date === 'undated')) {
    evidenceGaps.push('Missing explicit calendar dates to verify whether positioning/donations preceded or followed government action.');
  }
  if (counterEvidence.length === 0) {
    evidenceGaps.push('No independent counter-evidence or rebuttal records retrieved yet.');
  }

  const disproofTests = Array.from(
    new Set([
      ...(c.killConditions || []),
      'Evidence showing the policy terms were finalized before private positioning, donations, or lobbying began.',
      'Primary records showing equal eligibility and awards across unrelated competitors with no tailored clause.',
      'Official drafting records rejecting the beneficiary’s submissions for independent public-interest reasons.',
    ])
  ).slice(0, 5);

  const summaryByKind: Record<
    SqueezeThroughCaseState['summary']['situationKind'],
    { headline: string; influence: string }
  > = {
    documented_influence: {
      headline: 'Documented lobbying/participation link traces to adopted policy outcome (no active disproof recorded)',
      influence: 'Direct or documented policy participation trail evidenced in case records; review counter-evidence before concluding.',
    },
    opportunity_without_proven_influence: {
      headline: 'Opportunity / benefit documented, but policy influence remains unproven',
      influence: 'None established — correlation, donor status, or benefit alone is insufficient under Squeeze Through rules.',
    },
    lobbying_without_proven_adoption: {
      headline: 'Documented lobbying/access present, but causal influence on final policy is not established',
      influence: 'Lobbying occurred without documented adoption or was rejected/unrelated to final outcome.',
    },
    disproved_by_counter_evidence: {
      headline: 'Proposed policy-influence connection disproved or contradicted by counter-evidence',
      influence: 'Refuted/contradicted by recorded primary or counter-evidence facts.',
    },
    broad_market_multiple_beneficiaries: {
      headline: 'Policy benefited multiple unrelated businesses — Opportunity without proven single-actor influence',
      influence: 'Unproven — broad market/multi-firm participation points toward general eligibility unless clause tailoring is shown.',
    },
    public_interest_no_private_beneficiary: {
      headline: 'Public-interest action with no identifiable private beneficiary',
      influence: 'None — no identifiable private beneficiary established in case sources.',
    },
    insufficient_records: {
      headline: 'Insufficient case documents to evaluate Squeeze Through stages',
      influence: 'Unknown — ingest primary policy texts, financial disclosures, and beneficiary records.',
    },
  };

  const chosen = summaryByKind[situationKind];
  const whatHappened =
    policyMentions[0]?.slice(0, 220) ||
    c.squeeze?.[0]?.bill ||
    c.question ||
    'Review of government action and private positioning across case documents.';

  const stageProgress: SqueezeThroughCaseState['stageProgress'] = { ...(existing?.stageProgress || {}) };
  if (publicPurposeNotes.length > 0) stageProgress[1] = { checked: true, note: `${publicPurposeNotes.length} source statement(s)` };
  if (policyMentions.length > 0 || (c.events || []).length > 0) stageProgress[2] = { checked: true, note: 'Intervention recorded' };
  if (detection.matchedTriggers.length > 0) stageProgress[3] = { checked: true, note: `${detection.matchedTriggers.length} trigger condition(s)` };
  if (roles.donors.length > 0 || roles.organisations.length > 0) stageProgress[4] = { checked: true, note: `${roles.organisations.length} org(s) / ${roles.donors.length} donor(s)` };
  if (hasLobbying) stageProgress[5] = { checked: true, note: `${roles.lobbyists.length} lobbying/access signal(s)` };
  if (roles.beneficiaries.length > 0 || explicitNoBeneficiary) stageProgress[6] = { checked: true, note: explicitNoBeneficiary ? 'Verified none' : `${roles.beneficiaries.length} beneficiary signal(s)` };
  if (counterEvidence.length > 0 || alternatives.length > 0) stageProgress[7] = { checked: true, note: `${counterEvidence.length} counter item(s)` };
  if (docs.length > 0) stageProgress[8] = { checked: true, note: chosen.headline };

  return {
    frameworkId: spec.id,
    frameworkVersion: spec.version,
    activation,
    detected: detection.detected,
    triggerScore: detection.triggerScore,
    matchedTriggers: detection.matchedTriggers,
    lastAnalyzedAt: new Date().toISOString(),
    roles,
    summary: {
      situationKind,
      headline: chosen.headline,
      whatHappened,
      whoBenefited: explicitNoBeneficiary
        ? 'No identifiable private beneficiary documented.'
        : roles.beneficiaries.length > 0
        ? roles.beneficiaries.join(', ')
        : 'No private beneficiary established from current documents.',
      whoHadAccess: roles.lobbyists.length > 0
        ? roles.lobbyists.join(', ')
        : roles.donors.length > 0
        ? `Donors recorded (${roles.donors.join(', ')}), direct policy access unproven.`
        : 'No documented lobbying or policy access recorded.',
      whatInfluenceIsEvidenced: chosen.influence,
      whatRemainsUnproven:
        inferencesAndUnproven[0] ||
        'Whether decision-makers drafted the intervention specifically because of any private interest.',
    },
    establishedFacts: establishedFacts.slice(0, 12),
    inferencesAndUnproven: inferencesAndUnproven.slice(0, 10),
    classifiedLinks: classifiedLinks.slice(0, 24),
    timeline: timeline.slice(0, 24),
    counterEvidence: counterEvidence.slice(0, 12),
    alternatives: alternatives.slice(0, 8),
    evidenceGaps,
    disproofTests,
    systemContributions: {
      scav: `SCAV resolved ${roles.organisations.length} organisation(s), ${classifiedLinks.length} quote-checked link(s), and ${establishedFacts.length} established fact(s).`,
      forager: `FORAGER audited ${docs.length} source(s) (${docs.filter((d) => d.category === 'primary_record').length} primary record(s)); logged ${evidenceGaps.length} record gap(s).`,
      ascent: `ASCENT checked ${c.corpusAnalysis?.omissionMatrix?.length ?? 0} omission baseline(s) and ${alternatives.length} alternative public-interest explanation(s).`,
      panoptic: `PANOPTIC ordered ${timeline.length} chronological step(s), ${c.squeeze.length} trace(s), and ${disproofTests.length} disproof test(s).`,
      corvus: `CORVUS synthesized 12-section Squeeze Through assessment (${situationKind.replace(/_/g, ' ')}) enforcing human review.`,
    },
    stageProgress,
    reviewedBy: existing?.reviewedBy,
    reviewedAt: existing?.reviewedAt,
    reviewNotes: existing?.reviewNotes,
  };
}

/**
 * Generates targeted adversarial rebuttal & primary-record queries when Squeeze Through
 * detects an active policy/opportunity hypothesis lacking independent counter-evidence or
 * primary disclosures. Used by FORAGER autonomous refinement loops.
 */
export function generateAdversarialRebuttalQueries(
  c: InvestigationCase,
  state?: SqueezeThroughCaseState
): string[] {
  const effective = state || runSqueezeThroughInvestigation(c);
  const queries: string[] = [];
  const primaryActor =
    effective.roles.beneficiaries[0] ||
    effective.roles.donors[0] ||
    effective.roles.lobbyists[0] ||
    effective.roles.organisations[0] ||
    c.squeeze?.[0]?.actor ||
    '';

  const topicSeed = (c.squeeze?.[0]?.bill || c.question || c.title || '')
    .replace(/[?!."']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 7)
    .join(' ');

  if (effective.counterEvidence.length === 0) {
    if (primaryActor) {
      queries.push(
        `"${primaryActor}" ("audit" OR "inspector general" OR "competitive bid" OR "rejected" OR "no influence")`
      );
    }
    if (topicSeed) {
      queries.push(
        `${topicSeed} ("independent review" OR "counter-evidence" OR "alternative explanation" OR "equal eligibility")`
      );
    }
  }

  const hasPrimary = (c.docs || []).some((d) => d.category === 'primary_record');
  if (!hasPrimary) {
    const target = primaryActor || topicSeed;
    if (target) {
      queries.push(
        `${target} ("lobbying disclosure" OR "FEC" OR "contract award" OR "official register")`
      );
    }
  }

  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const q of queries) {
    const k = norm(q);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    deduped.push(q);
  }
  return deduped.slice(0, 2);
}

export function formatSqueezeThroughMarkdown(
  c: InvestigationCase,
  state: SqueezeThroughCaseState
): string {
  const spec = getSqueezeFrameworkSpec();
  const lines: string[] = [
    `# SCAVENGER Squeeze Through Findings — ${c.title || 'Investigation'}`,
    ``,
    `- Framework: ${spec.title} v${state.frameworkVersion} (${state.frameworkId})`,
    `- Trigger Detection: ${state.detected ? `Triggered (${state.triggerScore}/5)` : 'Manual / Low trigger'} · Mode: ${state.activation}`,
    `- Assessment: **${state.summary.headline}**`,
    `- Operating Principle: ${spec.operatingPrinciple}`,
    ``,
    `## 1. Executive Summary`,
    `- **What Happened:** ${state.summary.whatHappened}`,
    `- **Who Benefited:** ${state.summary.whoBenefited}`,
    `- **Who Had Access:** ${state.summary.whoHadAccess}`,
    `- **Influence Evidenced:** ${state.summary.whatInfluenceIsEvidenced}`,
    `- **What Remains Unproven:** ${state.summary.whatRemainsUnproven}`,
    ``,
    `## 2. Public Purpose & State Intervention`,
    ...(state.establishedFacts.length ? state.establishedFacts.map((f) => `- ${f}`) : ['- No intervention facts recorded yet.']),
    ``,
    `## 3. Private Positioning, Donors, Lobbying & Beneficiaries`,
    `- Decision-Makers: ${state.roles.decisionMakers.join(', ') || 'None identified'}`,
    `- Donors / Funders: ${state.roles.donors.join(', ') || 'None identified'}`,
    `- Lobbyists / Access: ${state.roles.lobbyists.join(', ') || 'None identified'}`,
    `- Beneficiaries: ${state.roles.beneficiaries.join(', ') || 'None identified'}`,
    ``,
    `## 4. Chronological Chain`,
    ...(state.timeline.length
      ? state.timeline.map((t) => `- **${t.date}** [${t.stageTag}] ${t.title} — ${t.actors} (${t.sourceTitle}) [${t.epistemicStatus}]`)
      : ['- No dated steps recorded yet.']),
    ``,
    `## 5. Classified Relationships (Facts vs. Inferences)`,
    ...(state.classifiedLinks.length
      ? state.classifiedLinks.map(
          (l) =>
            `- **${l.classification}** (${l.epistemicStatus}): ${l.actor} -> ${l.target} · "${l.quote}" [${l.sourceTitle}${l.sourceUrl ? ` (${l.sourceUrl})` : ''}]`
        )
      : ['- No classified links yet.']),
    ``,
    `## 6. Counter-Evidence & Alternative Explanations`,
    ...(state.counterEvidence.length
      ? state.counterEvidence.map((ce) => `- ${ce.disprovesClaim ? '[DISPROVES] ' : ''}${ce.statement} (${ce.sourceTitle})`)
      : ['- No counter-evidence items recorded yet.']),
    ...(state.alternatives.length ? state.alternatives.map((a) => `- Alternative: ${a}`) : []),
    ``,
    `## 7. Falsification Tests & Evidence Gaps`,
    ...state.disproofTests.map((d) => `- Disproof test: ${d}`),
    ...state.evidenceGaps.map((g) => `- Missing evidence: ${g}`),
    ``,
    `## 8. Cross-System Attribution`,
    `- **SCAV:** ${state.systemContributions.scav}`,
    `- **FORAGER:** ${state.systemContributions.forager}`,
    `- **ASCENT:** ${state.systemContributions.ascent}`,
    `- **PANOPTIC:** ${state.systemContributions.panoptic}`,
    `- **CORVUS:** ${state.systemContributions.corvus}`,
    ...(state.reviewedBy
      ? [
          ``,
          `## 9. Analyst Sign-Off`,
          `- Reviewed by: **${state.reviewedBy}** (${state.reviewedAt || 'timestamp unrecorded'})`,
          ...(state.reviewNotes ? [`- Review Notes: ${state.reviewNotes}`] : []),
        ]
      : []),
  ];
  return lines.join('\n');
}
