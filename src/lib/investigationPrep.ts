import type {
  Entity,
  EvidenceClassification,
  InterviewClue,
  InterviewClueCategory,
  InvestigationCase,
  InvestigationPreparationPackage,
  InvestigationStagePrep,
  PanopticStudyState,
  ProposedRecordItem,
  ProposedRecordKind,
  RelationshipType,
  SourceDoc,
  TimelineEvent,
} from '../types/investigation.ts';
import {
  ALLOWED_RELATIONSHIPS,
  computeGrade,
  computePubKey,
  isSafeHttpUrl,
  norm,
  uid,
} from './scav.ts';

const CLUE_CATEGORY_LABELS: Record<InterviewClueCategory, string> = {
  person_org: 'Person / Organisation Mentioned',
  business_interest: 'Business & Financial Interest',
  donation: 'Political Donation / Contribution',
  request_recommendation: 'Request / Recommendation',
  meeting_intro: 'Meeting / Introduction',
  promise_commitment: 'Promise / Commitment',
  government_decision: 'Government Decision / Action',
  contract_beneficiary: 'Contract / Beneficiary',
  verification_needed: 'Statement Requiring Verification',
  contradiction: 'Possible Contradiction',
};

export const INTERVIEW_CLUE_LABELS = CLUE_CATEGORY_LABELS;

export const EVIDENCE_CLASSIFICATION_LABELS: Record<EvidenceClassification, string> = {
  documented_fact: 'Documented Fact',
  allegation: 'Allegation',
  opinion: 'Opinion',
  inference: 'Inference',
  coincidence: 'Coincidence',
  speculation: 'Speculation',
  unknown: 'Unknown / Unverified Lead',
};

export function computeProposedDedupeKey(item: {
  kind: ProposedRecordKind;
  title: string;
  sourceUrl?: string;
  date?: string;
  fromEntity?: string;
  relation?: string;
  toEntity?: string;
}): string {
  if (item.kind === 'relationship' && item.fromEntity && item.toEntity) {
    return `rel:${norm(item.fromEntity)}|${item.relation || 'met_with'}|${norm(item.toEntity)}`;
  }
  if (item.kind === 'source' && item.sourceUrl) {
    return `src:${computePubKey({ url: item.sourceUrl, title: item.title, date: item.date })}`;
  }
  if (item.kind === 'event') {
    return `ev:${norm(item.date || '')}|${norm(item.title).slice(0, 80)}`;
  }
  return `${item.kind}:${norm(item.title).slice(0, 100)}`;
}

export function detectDuplicateInCase(
  activeCase: InvestigationCase,
  item: Pick<ProposedRecordItem, 'kind' | 'title' | 'sourceUrl' | 'date' | 'fromEntity' | 'relation' | 'toEntity' | 'dedupeKey'>
): string | undefined {
  const titleN = norm(item.title);
  if (!titleN && !item.sourceUrl) return undefined;

  if (item.kind === 'actor' || item.kind === 'organisation') {
    const existing = activeCase.entities.find(
      (e) => norm(e.name) === titleN || e.aliases.some((a) => norm(a) === titleN)
    );
    if (existing) return `Matches existing entity "${existing.name}"`;
  }
  if (item.kind === 'source') {
    const pk = computePubKey({ url: item.sourceUrl, title: item.title, date: item.date });
    const existing = activeCase.docs.find(
      (d) => (d.pubKey || computePubKey(d)) === pk || (titleN && norm(d.title) === titleN)
    );
    if (existing) return `Matches existing source "${existing.title}"`;
  }
  if (item.kind === 'event') {
    const existing = activeCase.events.find(
      (ev) => norm(ev.title) === titleN && norm(ev.date) === norm(item.date || '')
    );
    if (existing) return `Matches existing timeline event "${existing.title}"`;
  }
  if (item.kind === 'relationship' && item.fromEntity && item.toEntity) {
    const key = `${norm(item.fromEntity)}|${item.relation || 'met_with'}|${norm(item.toEntity)}`;
    const existing = activeCase.edges.find((ed) => ed.id === key);
    if (existing) return `Matches existing ledger relationship (${existing.id})`;
  }
  if (item.kind === 'claim') {
    const existingLead = (activeCase.generatedLeads || []).find((l) => norm(l.question) === titleN);
    if (existingLead) return `Matches existing investigative lead "${existingLead.question}"`;
  }
  const staged = (activeCase.proposedRecords || []).find(
    (p) => p.dedupeKey === item.dedupeKey && p.reviewStatus !== 'rejected'
  );
  if (staged) return `Already staged (${staged.reviewStatus})`;
  return undefined;
}

const PERSON_ORG_STOPWORDS = new Set([
  'The', 'This', 'That', 'These', 'Those', 'When', 'Where', 'Which', 'While', 'What', 'Who',
  'Why', 'How', 'Investigate', 'Examine', 'Identify', 'Establish', 'Compare', 'Distinguish',
  'Apply', 'Find', 'Produce', 'Active', 'Actively', 'Consider', 'Include', 'Including',
  'Documented', 'Relationships', 'Relationship', 'Between', 'Major', 'Political', 'Primary',
  'Question', 'Step', 'Investigation', 'Timeline', 'Evidence', 'Financial', 'Legal',
  'Narrative', 'Omission', 'Analysis', 'Oversight', 'Falsification', 'Report', 'Settlement',
  'Relevant', 'Other', 'Parties', 'Facts', 'Verified', 'Unverified', 'Claims', 'Chronology',
  'Contradictions', 'Missing', 'Records', 'Alternative', 'Explanations', 'Confidence',
  'Federal', 'Government', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
  'Sunday', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December', 'United', 'States', 'American', 'However',
  'Because', 'Although', 'Before', 'After', 'During', 'Since', 'According', 'Statement',
  'SCAVENGER', 'No', 'Do', 'Tax', 'Cuts', 'Presidency', 'Assault', 'Scandal', 'Beyond',
  'Failed', 'Strategy', 'Democracy', 'Apprentice', 'Feud', 'Summit', 'Image', 'Public',
  'Performance', 'Accountability', 'Responsiveness', 'Civil', 'Service', 'Uncle', 'Father',
]);

export function decodeHtmlEntitiesClean(s: string): string {
  return String(s || '')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ParsedStructuredPrompt {
  extractedTitle?: string;
  primaryQuestion: string;
  searchQuery: string;
  explicitActors: Array<{ name: string; type: Entity['type'] }>;
  timelineTargets: string[];
  evidenceTargets: string[];
  alternativeAngles: string[];
  narrativeSides: string[];
}

const GENERIC_ACTOR_BULLET_RE =
  /^(relevant\s+(?:legal|government)|other\s+parties|apply\s+|do\s+not\s+|distinguish\s+|no\s+allegation)/i;

export function parseStructuredInvestigationPrompt(rawText: string): ParsedStructuredPrompt {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const lines = text.split('\n').map((l) => l.trim());

  let extractedTitle: string | undefined;
  let primaryLines: string[] = [];
  const step0Bullets: string[] = [];
  const step1Bullets: string[] = [];
  const step2Bullets: string[] = [];
  const step5Bullets: string[] = [];
  const step6Lines: string[] = [];
  let section = 'intro';

  for (const line of lines) {
    if (!line) continue;
    if (/^INVESTIGATION\s*:/i.test(line)) {
      extractedTitle = line.replace(/^INVESTIGATION\s*:\s*/i, '').trim() || undefined;
      continue;
    }
    if (/^PRIMARY\s+QUESTION\s*:?/i.test(line)) {
      const rest = line.replace(/^PRIMARY\s+QUESTION\s*:?\s*/i, '').trim();
      if (rest) primaryLines.push(rest);
      section = 'primary';
      continue;
    }
    const stepMatch = line.match(/^STEP\s+(\d+)\b/i);
    if (stepMatch) {
      section = `step${stepMatch[1]}`;
      continue;
    }
    if (section === 'primary' || (section === 'intro' && !extractedTitle)) {
      if (!/^(Identify|Establish|Find|Examine|Investigate|Compare|Actively|Produce)\s*:/i.test(line)) {
        primaryLines.push(line);
      }
      continue;
    }
    if (/^[-•*]\s+/.test(line)) {
      const bullet = line.replace(/^[-•*]\s+/, '').replace(/\.$/, '').trim();
      if (!bullet) continue;
      if (section === 'step0' && !GENERIC_ACTOR_BULLET_RE.test(bullet)) step0Bullets.push(bullet);
      else if (section === 'step1') step1Bullets.push(bullet);
      else if (section === 'step2') step2Bullets.push(bullet);
      else if (section === 'step5') step5Bullets.push(bullet);
    } else if (section === 'step6') {
      if (!/^(Actively search)/i.test(line)) {
        step6Lines.push(line);
      }
    }
  }

  const primaryQuestion =
    primaryLines.join(' ').trim() ||
    extractedTitle ||
    text.split(/\n+/)[0]?.trim() ||
    text.slice(0, 280);

  const explicitActors: Array<{ name: string; type: Entity['type'] }> = [];
  const pushExplicit = (rawName: string) => {
    const clean = rawName
      .trim()
      .replace(/\(formerly\s+[^)]+\)/gi, '')
      .replace(/^formerly\s+/i, '')
      .replace(/\bX\s+Corp\b/i, 'X Corp')
      .trim();
    if (!clean || clean.length < 2 || GENERIC_ACTOR_BULLET_RE.test(clean)) return;
    let type: Entity['type'] = 'person';
    if (/\b(corp|twitter|x\b|inc|llc|company)\b/i.test(clean)) type = 'company';
    else if (/\b(doge|department|court|institution|government|agency|sec|fec)\b/i.test(clean)) {
      type = clean.toUpperCase() === 'DOGE' ? 'organisation' : 'government';
    }
    if (!explicitActors.some((a) => norm(a.name) === norm(clean))) {
      explicitActors.push({ name: clean, type });
    }
  };

  for (const b of step0Bullets) {
    if (b.includes('/')) {
      for (const part of b.split('/')) {
        pushExplicit(part);
      }
    } else {
      pushExplicit(b);
    }
  }

  // Build concise, deduplicated search query from primary question & title
  const searchSeed = `${primaryQuestion} ${extractedTitle || ''}`
    .replace(/\b(INVESTIGATION|PRIMARY QUESTION|Examine the documented relationship between|Investigate|formerly|the documented)\b/gi, ' ')
    .replace(/[–—.,;:!?()[\]"'/$]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const seenSearchWords = new Set<string>();
  const searchWords: string[] = [];
  for (const w of searchSeed.split(/\s+/)) {
    const lw = w.toLowerCase();
    if (w.length < 2 || /^(and|the|for|of|its|against|with|million)$/i.test(lw)) continue;
    if (seenSearchWords.has(lw)) continue;
    seenSearchWords.add(lw);
    searchWords.push(w);
    if (searchWords.length >= 10) break;
  }
  const searchQuery = searchWords.join(' ').trim() || primaryQuestion.slice(0, 120);

  return {
    extractedTitle,
    primaryQuestion,
    searchQuery,
    explicitActors,
    timelineTargets: step1Bullets,
    evidenceTargets: step2Bullets,
    alternativeAngles: step6Lines,
    narrativeSides: step5Bullets,
  };
}

export function extractNamedEntitiesFromText(text: string): Array<{
  name: string;
  type: Entity['type'];
}> {
  const cleanedText = decodeHtmlEntitiesClean(text)
    // Remove ALL-CAPS rubric headers / STEP markers so prompt scaffolding never poses as actors
    .replace(/\b(INVESTIGATION|PRIMARY QUESTION|STEP\s+\d+\s*[—-]?[^\n]*)\b/g, ' ')
    .replace(/\b(ENUMERATE ACTORS AND SIDES|ESTABLISH THE TIMELINE|FINANCIAL AND LEGAL EVIDENCE|RELATIONSHIP ANALYSIS|DOGE AND GOVERNMENT OVERSIGHT|NARRATIVE AND OMISSION ANALYSIS|FALSIFICATION|REPORT)\b/g, ' ');

  const found = new Map<string, { name: string; type: Entity['type'] }>();
  const pattern = /\b([A-Z][a-zA-Z0-9'’-]+(?:\s+(?:of|and|for|the|&|[A-Z][a-zA-Z0-9'’-]+)){0,4})\b/g;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(cleanedText)) !== null) {
    const raw = m[1]
      .replace(/[.,;:!?]+$/, '')
      .replace(/(?:\s+(?:of|and|for|the|&))+$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (raw.length < 3 || raw.length > 64) continue;
    const parts = raw.split(/\s+/);
    if (parts.some((p) => /^(STEP|Identify|Establish|Examine|Investigate|Compare|Find|Apply|Distinguish|Actively|Produce)$/i.test(p))) {
      continue;
    }
    if (parts.length === 1 && PERSON_ORG_STOPWORDS.has(parts[0])) continue;
    if (parts.every((p) => PERSON_ORG_STOPWORDS.has(p))) continue;
    // Reject headline/concept noise words accidentally matching proper-noun runs
    if (parts.some((p) => /^(Presidency|Assault|Scandal|Beyond|Failed|Strategy|Apprentice|Cuts|Feud|Responsiveness|Accountability)$/i.test(p))) {
      continue;
    }
    if (/^The\s+/i.test(raw) && !/\b(Corp|Inc|Bank|Court|Group|Foundation|Institute|University|Times|Post|Guardian|Organization|Organisation)\b/i.test(raw)) {
      continue;
    }
    // Reject trailing instruction words accidentally joined into capitalized spans
    if (parts.length >= 2 && PERSON_ORG_STOPWORDS.has(parts[parts.length - 1]) && !/^(Corp|Inc|Group|Fund|Trust)$/i.test(parts[parts.length - 1])) {
      continue;
    }
    // Require multi-word proper noun OR clear acronym/entity shape (ignoring all-caps stopwords like NO/DO)
    const isAcronym = /^[A-Z]{2,8}$/.test(raw);
    if (parts.length === 1 && !isAcronym) continue;
    if (isAcronym && /^(TRUMP|MUSK|STEP|DO|NO|AND|THE|FOR|X)$/i.test(raw)) continue;
    const key = norm(raw);
    if (!key || found.has(key)) continue;

    let type: Entity['type'] = 'person';
    if (/\b(city|county|state|florida|california|texas|new york|washington|miami|london|brussels)\b/i.test(raw) && !/\b(times|post|bank|university|court)\b/i.test(raw)) {
      type = 'place';
    } else if (/\b(department|ministry|commission|committee|senate|congress|court|fec|doj|sec|agency|authority|board|parliament)\b/i.test(raw)) {
      type = 'government';
    } else if (/\b(inc|corp|llc|ltd|plc|group|holdings|ventures|partners|capital|bank|spacex|tesla|cantor|twitter)\b/i.test(raw)) {
      type = 'company';
    } else if (/\b(foundation|institute|university|college|school|academy|hospital|pac|super pac|party|coalition|union|association|council|fund|network|organisation|organization|doge)\b/i.test(raw) || isAcronym) {
      type = 'organisation';
    }
    found.set(key, { name: raw, type });
  }

  // Prune single-token acronyms/surnames if covered by a full multi-word name
  const entries = Array.from(found.values());
  const multiWordNorms = entries.filter((e) => e.name.includes(' ')).map((e) => norm(e.name));
  return entries
    .filter((e) => {
      if (e.name.includes(' ')) return true;
      const n = norm(e.name);
      return !multiWordNorms.some((mw) => mw.split(' ').includes(n));
    })
    .slice(0, 24);
}

const CLUE_CATEGORY_PATTERNS: Array<{ category: InterviewClueCategory; re: RegExp }> = [
  {
    category: 'donation',
    re: /\b(donat\w*|contribut\w*|super\s*pac|pac\b|campaign\s+fund\w*|donor\w*|gift\w*|bundl\w*|maxed\s+out|political\s+giving)\b/i,
  },
  {
    category: 'contract_beneficiary',
    re: /\b(contract\w*|award\w*|tender\w*|grant\w*|subsid\w*|beneficiar\w*|procurement|no-bid|sole-source|license|licence|permit)\b/i,
  },
  {
    category: 'government_decision',
    re: /\b(executive\s+order|bill\b|statute|regulat\w*|rulemaking|approved|enacted|waiver|exemption|appointment|nomination|tariff|sanction|policy\s+decision)\b/i,
  },
  {
    category: 'request_recommendation',
    re: /\b(request\w*|recommend\w*|ask(?:ed|ing)?\s+(?:for|to)|urg(?:ed|ing)|advocat\w*|lobb\w*|propos\w*|draft\s+language|memo\s+to)\b/i,
  },
  {
    category: 'meeting_intro',
    re: /\b(met\s+with|meeting|introduc\w*|dinner\s+with|called\s+him|phone\s+call|briefing|summit|mar-a-lago|white\s+house\s+visit|sat\s+down)\b/i,
  },
  {
    category: 'promise_commitment',
    re: /\b(promis\w*|pledg\w*|commit\w*|assur\w*|vow\w*|guaranteed|agreed\s+to|will\s+appoint|would\s+deliver)\b/i,
  },
  {
    category: 'business_interest',
    re: /\b(stake|equity|shareholder|stock|ownership|valuation|investor|investment|portfolio|board\s+seat|ceo|chairman|firm|subsidiary|revenue|debt|merger|deal)\b/i,
  },
  {
    category: 'contradiction',
    re: /\b(however|contrary|denied|contradict\w*|retracted|never\s+happened|inaccurate|disputed|despite\s+earlier|earlier\s+statement|reversed)\b/i,
  },
  {
    category: 'verification_needed',
    re: /\b(alleg\w*|claimed|reportedly|sources\s+say|rumou?r|unconfirmed|billion|million|\d{4}|percent|%)\b/i,
  },
];

export function extractDeterministicInterviewClues(params: {
  text: string;
  sourceTitle: string;
  sourceUrl?: string;
  speaker?: string;
  date?: string;
}): InterviewClue[] {
  const raw = String(params.text || '').trim();
  if (!raw) return [];

  const paragraphs = raw
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const cues: InterviewClue[] = [];
  const seenQuotes = new Set<string>();

  paragraphs.forEach((para, pIdx) => {
    const speakerMatch = /^([A-Z][a-zA-Z.' -]{1,35}):\s+(.+)$/.exec(para);
    const paraSpeaker = speakerMatch ? speakerMatch[1].trim() : params.speaker?.trim() || 'Unspecified speaker';
    const body = speakerMatch ? speakerMatch[2] : para;
    const timestampMatch = /\b(\d{1,2}:\d{2}(?::\d{2})?)\b/.exec(para);
    const dateMatch = /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}|\b(?:19|20)\d{2}\b)/i.exec(para);

    const sentences = body
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 25);

    for (const sentence of sentences) {
      const qKey = norm(sentence).slice(0, 140);
      if (seenQuotes.has(qKey)) continue;

      const matchedCategories = CLUE_CATEGORY_PATTERNS.filter((p) => p.re.test(sentence)).map(
        (p) => p.category
      );
      const entities = extractNamedEntitiesFromText(sentence).map((e) => e.name);
      if (matchedCategories.length === 0 && entities.length === 0) continue;

      const primaryCategory: InterviewClueCategory =
        matchedCategories[0] || (entities.length > 0 ? 'person_org' : 'verification_needed');

      seenQuotes.add(qKey);
      cues.push({
        id: 'clue_' + uid(),
        category: primaryCategory,
        speaker: paraSpeaker,
        exactWording: sentence,
        date: dateMatch?.[1] || params.date || undefined,
        sourceLocation: timestampMatch
          ? `Paragraph ${pIdx + 1} · ${timestampMatch[1]}`
          : `Paragraph ${pIdx + 1}`,
        sourceTitle: params.sourceTitle.trim() || 'Interview / Speech / Testimony Transcript',
        sourceUrl: isSafeHttpUrl(params.sourceUrl) ? params.sourceUrl?.trim() : undefined,
        entitiesMentioned: entities,
        isResearchLead: true,
        reviewStatus: 'pending',
        createdAt: new Date().toISOString(),
      });
    }
  });

  return cues.slice(0, 45);
}

export function buildStagesChecklistFromCase(
  question: string,
  activeCase: InvestigationCase,
  proposedRecords: ProposedRecordItem[]
): InvestigationStagePrep[] {
  const entitiesList = activeCase.entities || [];
  const edgesList = activeCase.edges || [];
  const docsList = activeCase.docs || [];
  const eventsList = activeCase.events || [];
  const actorCount =
    entitiesList.length +
    proposedRecords.filter((r) => r.kind === 'actor' || r.kind === 'organisation').length;
  const claimCount =
    edgesList.length +
    proposedRecords.filter((r) => r.kind === 'claim' || r.kind === 'relationship').length;
  const sourceCount =
    docsList.length + proposedRecords.filter((r) => r.kind === 'source').length;
  const distinctRoots = new Set(docsList.map((d) => norm(d.root || d.provider))).size;
  const eventCount =
    eventsList.length + proposedRecords.filter((r) => r.kind === 'event').length;
  const contraCount =
    edgesList.reduce((s, e) => s + (e.contra?.length || 0), 0) +
    proposedRecords.filter((r) => r.kind === 'contradiction').length;
  const altCount =
    (activeCase.panoptic?.alternatives?.length || 0) +
    proposedRecords.filter((r) => r.kind === 'alternative_explanation').length;

  return [
    {
      stage: 0,
      title: 'Stage 0 · Enumerate actors & sides',
      summary: `${actorCount} actor/organisation record(s) identified across question and sources. Apply equal evidentiary standards to all sides.`,
      proposedItems: proposedRecords
        .filter((r) => r.kind === 'actor' || r.kind === 'organisation')
        .slice(0, 6)
        .map((r) => `${r.title} (${r.entityType || r.kind})`),
      requiresHumanReview: [
        'Verify actor aliases and documented roles before approving into Evidence Ledger.',
        'Confirm opposing actors, critics, regulators, and funders receive equal scrutiny.',
      ],
      status: actorCount > 0 ? 'prepared' : 'needs_sources',
    },
    {
      stage: 1,
      title: 'Stage 1 · Identify specific claims to test',
      summary: `${claimCount} claim/relationship candidate(s) extracted or staged; compound assertions split for individual testing.`,
      proposedItems: proposedRecords
        .filter((r) => r.kind === 'claim' || r.kind === 'relationship')
        .slice(0, 6)
        .map((r) => `[${r.classification}] ${r.title}`),
      requiresHumanReview: [
        'Verify classification (documented fact vs allegation, inference, or speculation).',
        'Ensure exact wording, speaker/origin, date, and passage stay attached.',
      ],
      status: claimCount > 0 ? 'prepared' : 'needs_sources',
    },
    {
      stage: 2,
      title: 'Stage 2 · Trace original sources & records',
      summary: `${sourceCount} document/source record(s) linked to the investigation "${question.slice(0, 80)}".`,
      proposedItems: docsList.slice(0, 5).map((d) => `${d.title} (${d.provider} · ${d.ret})`),
      requiresHumanReview: [
        'Open source URLs and inspect primary filings (FEC, LDA, FARA, SEC, court dockets) where available.',
        'Distinguish primary documents from secondary commentary or inaccessible paywalls.',
      ],
      status: sourceCount > 0 ? 'prepared' : 'needs_sources',
    },
    {
      stage: 3,
      title: 'Stage 3 · Test source independence',
      summary: `${distinctRoots} distinct root publisher(s) across ${docsList.length} saved source(s).`,
      proposedItems: docsList.slice(0, 4).map((d) => `${d.root || d.provider}: ${d.originStatus || 'check provenance'}`),
      requiresHumanReview: [
        'Check whether multiple articles trace back to one syndicated press release or anonymous briefing.',
      ],
      status: distinctRoots >= 2 ? 'prepared' : 'needs_sources',
    },
    {
      stage: 4,
      title: 'Stage 4 · Establish chronology',
      summary: `${eventCount} dated event/milestone candidate(s) organized chronologically.`,
      proposedItems: proposedRecords
        .filter((r) => r.kind === 'event')
        .slice(0, 5)
        .map((r) => `${r.date || 'Date needed'}: ${r.title}`),
      requiresHumanReview: [
        'Verify pre-decision vs post-decision sequence — a later outcome never proves earlier influence.',
      ],
      status: eventCount > 0 ? 'prepared' : 'needs_sources',
    },
    {
      stage: 5,
      title: 'Stage 5 · Identify interests & potential drivers',
      summary: 'Trace documented financial holdings, campaign donations, contracts, and advisory roles without assuming improper motive.',
      proposedItems: proposedRecords
        .filter((r) => /donat|fund|contract|interest|owner|board|lobb/i.test(`${r.title} ${r.detail} ${r.relation || ''}`))
        .slice(0, 5)
        .map((r) => r.title),
      requiresHumanReview: [
        'Confirm whether any stated interest entered a formal decision-making step (Squeeze-Through test).',
      ],
      status: sourceCount > 0 ? 'prepared' : 'needs_sources',
    },
    {
      stage: 6,
      title: 'Stage 6 · Examine competing narratives & omissions',
      summary: `${activeCase.corpusAnalysis?.clusters.length || 0} narrative cluster(s) and ${activeCase.corpusAnalysis?.omissionMatrix.length || 0} omission comparison row(s).`,
      proposedItems: (activeCase.corpusAnalysis?.clusters || []).slice(0, 4).map((c) => `${c.label} (${c.dominantTone})`),
      requiresHumanReview: [
        'Compare what sympathetic, critical, and primary records each emphasize or omit.',
      ],
      status: activeCase.corpusAnalysis ? 'prepared' : 'needs_sources',
    },
    {
      stage: 7,
      title: 'Stage 7 · Grade evidence & test alternative explanations',
      summary: `${contraCount} counter-evidence point(s), ${altCount} alternative explanation(s), and ${activeCase.killConditions?.length || 0} falsification condition(s).`,
      proposedItems: proposedRecords
        .filter((r) => r.kind === 'contradiction' || r.kind === 'alternative_explanation')
        .slice(0, 5)
        .map((r) => r.title),
      requiresHumanReview: [
        'Adjudicate every contradiction explicitly before marking any relationship Approved.',
        'Record what observable primary finding would disprove the central hypothesis.',
      ],
      status: contraCount > 0 || altCount > 0 ? 'prepared' : 'needs_sources',
    },
  ];
}

export function buildDeterministicPreparationPackage(
  question: string,
  activeCase: InvestigationCase,
  diagnostics?: {
    aiProviderUsed?: string;
    researchLimitations?: string[];
    sourceAccessSummary?: InvestigationPreparationPackage['sourceAccessSummary'];
  }
): {
  proposedRecords: ProposedRecordItem[];
  preparation: InvestigationPreparationPackage;
} {
  const cleanQ = question.trim();
  const now = new Date().toISOString();
  const candidates: ProposedRecordItem[] = [];
  const pushItem = (
    raw: Omit<ProposedRecordItem, 'id' | 'dedupeKey' | 'duplicateWarning' | 'createdAt' | 'reviewStatus'>
  ) => {
    const dedupeKey = computeProposedDedupeKey({
      kind: raw.kind,
      title: raw.title,
      sourceUrl: raw.sourceUrl,
      date: raw.date,
      fromEntity: raw.fromEntity,
      relation: raw.relation,
      toEntity: raw.toEntity,
    });
    if (candidates.some((c) => c.dedupeKey === dedupeKey)) return;
    const duplicateWarning = detectDuplicateInCase(activeCase, { ...raw, dedupeKey });
    candidates.push({
      ...raw,
      id: 'prep_' + uid(),
      dedupeKey,
      duplicateWarning,
      reviewStatus: 'pending',
      createdAt: now,
    });
  };

  // 1. Parse structured multi-step question & combine explicit actors with retrieved-doc entities
  const parsedPrompt = parseStructuredInvestigationPrompt(cleanQ);
  const questionEntities = [...parsedPrompt.explicitActors];
  for (const ent of extractNamedEntitiesFromText(parsedPrompt.primaryQuestion)) {
    if (!questionEntities.some((q) => norm(q.name) === norm(ent.name))) {
      questionEntities.push(ent);
    }
  }
  const docEntities = (activeCase.docs || []).flatMap((d) =>
    extractNamedEntitiesFromText(`${d.title}. ${(d.text || '').slice(0, 1200)}`)
  );
  const allActors = [...questionEntities];
  for (const de of docEntities) {
    if (!allActors.some((a) => norm(a.name) === norm(de.name))) {
      allActors.push(de);
    }
  }

  for (const ent of allActors.filter((e) => e.type !== 'place').slice(0, 18)) {
    const kind: ProposedRecordKind =
      ent.type === 'person' ? 'actor' : 'organisation';
    const matchingDoc = (activeCase.docs || []).find((d) =>
      `${d.title} ${d.text}`.toLowerCase().includes(ent.name.toLowerCase())
    );
    pushItem({
      kind,
      title: ent.name,
      detail: matchingDoc
        ? `Named in source "${decodeHtmlEntitiesClean(matchingDoc.title)}" (${matchingDoc.provider}); role/interests require verification.`
        : `Named in investigation prompt; verify documented roles, holdings, filings, and public statements.`,
      classification: matchingDoc ? 'documented_fact' : 'unknown',
      speakerOrOrigin: matchingDoc?.provider || 'Investigation prompt',
      sourceTitle: matchingDoc ? decodeHtmlEntitiesClean(matchingDoc.title) : undefined,
      sourceUrl: matchingDoc?.url,
      entityType: ent.type,
      requiresHumanReview: true,
      reviewReason: 'Confirm canonical entity spelling, aliases, and documented institutional role.',
      unresolvedQuestions: [`What primary filings (FEC, LDA, SEC, court dockets, corporate registries) document ${ent.name}'s formal roles and interests?`],
    });
  }

  // 1b. Timeline targets specified in STEP 1 (staged as open chronological verification leads)
  for (const milestone of parsedPrompt.timelineTargets.slice(0, 8)) {
    pushItem({
      kind: 'event',
      title: `Verify date: ${milestone}`,
      detail: 'Structured timeline milestone from Step 1; establish independently verified date without inferring causation.',
      classification: 'unknown',
      requiresHumanReview: true,
      reviewReason: 'Attach primary court docket, corporate filing, or Executive Order date before committing.',
    });
  }

  // 1c. Legal & financial documentary targets from STEP 2
  for (const target of parsedPrompt.evidenceTargets.slice(0, 6)) {
    pushItem({
      kind: 'claim',
      title: `Retrieve primary record: ${target}`,
      detail: 'Financial/legal evidence target from Step 2; distinguish confirmed payments or filings from reported amounts.',
      classification: 'unknown',
      requiresHumanReview: true,
      reviewReason: 'Locate court filing, dismissal docket, corporate disclosure, or federal filing.',
      unresolvedQuestions: [`Does an authentic primary filing confirm ${target.toLowerCase()}?`],
    });
  }

  // 2. Documented statements, dated events, and relationship leads from retrieved docs
  for (const d of (activeCase.docs || []).slice(0, 12)) {
    const cleanTitle = decodeHtmlEntitiesClean(d.title);
    const cleanBody = decodeHtmlEntitiesClean(d.text || '');
    const dateHit = /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})\b/i.exec(
      cleanBody
    );
    const sentences = cleanBody
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 45);

    const keySentence = sentences[0] || cleanBody.slice(0, 200);
    if (keySentence) {
      pushItem({
        kind: 'claim',
        title: keySentence.slice(0, 150),
        detail: `Extracted from ${d.provider} (${d.category}). Treat as requiring primary-source cross-checking.`,
        classification: d.category === 'primary_record' ? 'documented_fact' : 'allegation',
        speakerOrOrigin: d.provider,
        exactWording: keySentence,
        date: dateHit?.[1] || d.date || undefined,
        sourceTitle: cleanTitle,
        sourceUrl: d.url,
        supportingPassage: keySentence,
        requiresHumanReview: true,
        reviewReason: 'Verify quote context, date, and independent corroboration before moving to confirmed findings.',
        unresolvedQuestions: ['Is this passage corroborated by an independent primary record?'],
      });
    }

    if (dateHit?.[1] || d.date) {
      pushItem({
        kind: 'event',
        title: `${cleanTitle.slice(0, 90)}`,
        detail: keySentence.slice(0, 220) || cleanTitle,
        classification: d.category === 'primary_record' ? 'documented_fact' : 'unknown',
        date: dateHit?.[1] || d.date,
        sourceTitle: cleanTitle,
        sourceUrl: d.url,
        speakerOrOrigin: d.provider,
        requiresHumanReview: true,
        reviewReason: 'Confirm event date accuracy and relevance to decision chronology.',
      });
    }
  }

  // 3. Pairwise potential connection research leads among question entities (strictly flagged as unverified research leads!)
  if (questionEntities.length >= 2) {
    for (let i = 0; i < Math.min(questionEntities.length, 4); i++) {
      for (let j = i + 1; j < Math.min(questionEntities.length, 4); j++) {
        const a = questionEntities[i].name;
        const b = questionEntities[j].name;
        const sharedDoc = (activeCase.docs || []).find(
          (d) =>
            `${d.title} ${d.text}`.toLowerCase().includes(a.toLowerCase()) &&
            `${d.title} ${d.text}`.toLowerCase().includes(b.toLowerCase())
        );
        pushItem({
          kind: 'relationship',
          title: `${a} <-> ${b} (Research Lead)`,
          detail: sharedDoc
            ? `Both appear in "${decodeHtmlEntitiesClean(sharedDoc.title)}". Co-appearance is not proof of relationship; verify specific role/transaction.`
            : `Named together in question. Gather FEC/LDA/SEC filings, court dockets, or contracts before asserting any relationship.`,
          classification: 'unknown',
          fromEntity: a,
          relation: 'met_with',
          toEntity: b,
          sourceTitle: sharedDoc ? decodeHtmlEntitiesClean(sharedDoc.title) : undefined,
          sourceUrl: sharedDoc?.url,
          supportingPassage: sharedDoc ? decodeHtmlEntitiesClean(sharedDoc.text || '').slice(0, 240) : undefined,
          requiresHumanReview: true,
          reviewReason: 'Set exact relationship verb and attach verbatim 50+ char quote from primary source.',
          unresolvedQuestions: [
            `Are there court filings, settlement authorizations, FEC donations, or institutional roles linking ${a} and ${b}?`,
          ],
        });
      }
    }
  }

  // 4. Mandatory analytical safeguards: Counter-evidence lead & Alternative explanations
  pushItem({
    kind: 'contradiction',
    title: 'Check denials, clarifications, and statutory limits on alleged influence',
    detail: `Search for official denials, court dismissals, ethics recusal filings, or statutory authority limits bearing on: "${parsedPrompt.primaryQuestion}".`,
    classification: 'unknown',
    requiresHumanReview: true,
    reviewReason: 'Record any direct denials or incompatible facts before finalizing conclusions.',
  });
  pushItem({
    kind: 'alternative_explanation',
    title:
      parsedPrompt.alternativeAngles[1] ||
      'Ordinary litigation risk, commercial settlement calculus, or standard partisan alignment',
    detail:
      parsedPrompt.alternativeAngles.join(' ') ||
      'Meetings, donations, settlements, or shared attendance may reflect routine litigation risk management, commercial settlement calculus, legal political support, or unrelated agency decisions.',
    classification: 'inference',
    requiresHumanReview: true,
    reviewReason: 'Weight against primary mechanism evidence in Stage 7.',
  });

  const limitations = [...(diagnostics?.researchLimitations || [])];
  if ((activeCase.docs || []).length === 0) {
    limitations.push(
      'No external documents have been retrieved yet in this dossier — items above are research starting points parsed from your question, NOT established facts or sources.'
    );
  }
  if (!diagnostics?.aiProviderUsed) {
    limitations.push(
      'AI synthesis provider not active for this pass — structured entities, relationship leads, and Stage 0–7 preparation used deterministic local analysis (zero invented sources).'
    );
  }

  const preparation: InvestigationPreparationPackage = {
    preparedAt: now,
    question: cleanQ,
    engineMode: diagnostics?.aiProviderUsed ? 'hybrid_gemini_nlp' : 'statistical_nlp',
    aiProviderUsed: diagnostics?.aiProviderUsed,
    researchLimitations: Array.from(new Set(limitations)),
    sourceAccessSummary: diagnostics?.sourceAccessSummary || [
      {
        adapterOrUrl: 'Local Investigation Corpus',
        status: (activeCase.docs || []).length > 0 ? 'fetched' : 'no_results',
        note: `${(activeCase.docs || []).length} source document(s) currently attached.`,
      },
    ],
    stages: buildStagesChecklistFromCase(parsedPrompt.primaryQuestion, activeCase, candidates),
  };

  return { proposedRecords: candidates, preparation };
}

export function applyApprovedRecordsToCase(
  activeCase: InvestigationCase,
  recordIds: string[]
): {
  nextCase: InvestigationCase;
  importedCount: number;
  skippedDuplicates: number;
} {
  const idSet = new Set(recordIds);
  const targets = (activeCase.proposedRecords || []).filter(
    (r) => idSet.has(r.id) && r.reviewStatus !== 'rejected' && r.reviewStatus !== 'approved'
  );
  if (targets.length === 0) {
    return { nextCase: activeCase, importedCount: 0, skippedDuplicates: 0 };
  }

  const entities = [...(activeCase.entities || [])];
  const docs = [...(activeCase.docs || [])];
  const edges = [...(activeCase.edges || [])];
  const events: TimelineEvent[] = [...(activeCase.events || [])];
  const generatedLeads = [...(activeCase.generatedLeads || [])];
  const witCorrections = [...(activeCase.witCorrections || [])];
  const panoptic: PanopticStudyState = activeCase.panoptic
    ? structuredClone(activeCase.panoptic)
    : {
        decision: {
          title: '',
          decisionType: 'policy',
          date: '',
          jurisdiction: '',
          evidenceClass: 'primary_source',
          primarySourceUrl: '',
          summary: '',
        },
        problem: {
          circumstances: '',
          baselineMetrics: '',
          triggeringEvents: '',
          primarySources: '',
          evidenceClass: 'primary_source',
          uncertainty: '',
        },
        makers: [],
        justification: {
          publicRationale: '',
          statedObjectives: '',
          officialStatements: '',
          sourceUrl: '',
          gapsInStatedLogic: '',
        },
        accessInfluence: [],
        mechanisms: [],
        interventions: [],
        beneficiaries: [],
        costs: [],
        outcomes: [],
        causality: {
          timelineIntegrityCheck: '',
          contributingFactors: '',
          confounders: '',
          correlationVsCausationNotes: '',
          mechanismStrength: 'undetermined',
        },
        alternatives: [],
        counterEvidence: [],
        disproof: [],
        report: '',
      };

  const ensureEntity = (name: string, type: Entity['type'] = 'other') => {
    const clean = name.trim();
    const id = norm(clean);
    if (!id) return '';
    if (!entities.some((e) => e.id === id)) {
      entities.push({ id, name: clean, type, aliases: [], docs: [] });
    }
    return id;
  };

  let importedCount = 0;
  let skippedDuplicates = 0;
  const appliedIds = new Set<string>();
  const now = new Date().toISOString();

  for (const item of targets) {
    if (item.kind === 'actor' || item.kind === 'organisation') {
      const id = norm(item.title);
      if (!id || entities.some((e) => e.id === id || e.aliases.some((a) => norm(a) === id))) {
        skippedDuplicates++;
      } else {
        entities.push({
          id,
          name: item.title.trim(),
          type: item.entityType || (item.kind === 'actor' ? 'person' : 'organisation'),
          aliases: [],
          docs: [],
        });
        importedCount++;
      }
      appliedIds.add(item.id);
    } else if (item.kind === 'source') {
      const pk = computePubKey({ url: item.sourceUrl, title: item.title, date: item.date });
      if (docs.some((d) => (d.pubKey || computePubKey(d)) === pk)) {
        skippedDuplicates++;
      } else {
        const docItem: SourceDoc = {
          id: 'doc_' + uid(),
          title: item.title.trim(),
          url: isSafeHttpUrl(item.sourceUrl) ? item.sourceUrl!.trim() : '',
          date: item.date || '',
          text: item.supportingPassage || item.detail || item.title,
          ret: (item.supportingPassage || '').length > 400 ? 'full' : 'snippet',
          root: item.speakerOrOrigin || 'Prepared Record',
          provider: item.speakerOrOrigin || 'Prepared Import',
          category: item.classification === 'documented_fact' ? 'primary_record' : 'manual',
          pubKey: pk,
          ingestedAt: now,
          extracted: false,
        };
        docs.push(docItem);
        importedCount++;
      }
      appliedIds.add(item.id);
    } else if (item.kind === 'event') {
      const titleN = norm(item.title);
      const dateN = norm(item.date || '');
      if (events.some((ev) => norm(ev.title) === titleN && norm(ev.date) === dateN)) {
        skippedDuplicates++;
      } else {
        events.push({
          id: 'ev_' + uid(),
          date: item.date || '',
          title: item.title.trim(),
          actors: item.speakerOrOrigin || '',
          url: isSafeHttpUrl(item.sourceUrl) ? item.sourceUrl!.trim() : '',
          source: item.sourceTitle || 'AI Prepared Staging',
          notes: `[${item.classification}] ${item.detail}`,
          createdAt: now,
        });
        importedCount++;
      }
      appliedIds.add(item.id);
    } else if (item.kind === 'relationship') {
      const fromName = item.fromEntity?.trim() || item.title.split('<->')[0]?.trim() || '';
      const toName = item.toEntity?.trim() || item.title.split('<->')[1]?.replace(/\(.*?\)/g, '').trim() || '';
      const rel: RelationshipType = ALLOWED_RELATIONSHIPS.includes(item.relation as RelationshipType)
        ? (item.relation as RelationshipType)
        : 'met_with';
      const fromId = ensureEntity(fromName, 'other');
      const toId = ensureEntity(toName, 'other');
      if (!fromId || !toId || fromId === toId) {
        skippedDuplicates++;
      } else {
        const edgeId = `${fromId}|${rel}|${toId}`;
        if (edges.some((ed) => ed.id === edgeId)) {
          skippedDuplicates++;
        } else {
          const quote = item.exactWording || item.supportingPassage || item.detail;
          const hasSupporting = Boolean(quote && quote.length >= 20 && (item.sourceTitle || item.sourceUrl));
          const newEdge = {
            id: edgeId,
            from: fromId,
            to: toId,
            rel,
            st: 'proposed' as const,
            conf: item.classification === 'documented_fact' ? 0.75 : 0.4,
            evidenceLevel: (item.classification === 'documented_fact' ? 2 : 1) as 1 | 2,
            src: hasSupporting
              ? [
                  {
                    title: item.sourceTitle || 'Prepared Source',
                    url: isSafeHttpUrl(item.sourceUrl) ? item.sourceUrl!.trim() : '',
                    publisher: item.speakerOrOrigin || 'Unknown',
                    pubKey: computePubKey({ url: item.sourceUrl, title: item.sourceTitle, date: item.date }),
                    ret: 'snippet' as const,
                    quote: quote || '',
                    text: item.supportingPassage || item.detail || '',
                    date: item.date || '',
                  },
                ]
              : [],
            contra: item.counterEvidence
              ? [
                  {
                    id: 'c_' + uid(),
                    title: 'Prepared Counter-Note',
                    url: '',
                    publisher: 'Review Queue',
                    quote: item.counterEvidence,
                    text: item.counterEvidence,
                    kind: 'other' as const,
                    status: 'unreviewed' as const,
                    reviewNote: '',
                  },
                ]
              : [],
            primaryReviewed: false,
            ver: [{ at: now, action: 'approved from AI staging (proposed status pending full verification)', grade: 1 }],
          };
          newEdge.ver[0].grade = computeGrade(newEdge);
          edges.push(newEdge);
          importedCount++;
        }
      }
      appliedIds.add(item.id);
    } else if (item.kind === 'alternative_explanation') {
      const titleN = norm(item.title);
      const fullExp = `${item.title}: ${item.detail}`.trim();
      const fullN = norm(fullExp);
      if (panoptic.alternatives.some((a) => norm(a.explanation) === fullN || norm(a.explanation).startsWith(titleN))) {
        skippedDuplicates++;
      } else {
        panoptic.alternatives.push({
          id: 'alt_' + uid(),
          explanation: fullExp,
          plausibility: 'Medium',
          evidenceClass: 'reasonable_inference',
          supportingEvidence: item.sourceTitle || 'Requires evidentiary testing',
        });
        importedCount++;
      }
      appliedIds.add(item.id);
    } else if (item.kind === 'contradiction') {
      const titleN = norm(item.title);
      if (panoptic.counterEvidence.some((c) => norm(c.claimChallenged) === titleN)) {
        skippedDuplicates++;
      } else {
        panoptic.counterEvidence.push({
          id: 'ctr_' + uid(),
          claimChallenged: item.title,
          counterSummary: item.detail,
          sourceUrl: isSafeHttpUrl(item.sourceUrl) ? item.sourceUrl!.trim() : '',
          status: 'unreviewed',
        });
        witCorrections.push({
          id: 'wit_' + uid(),
          claim: item.title,
          detail: item.detail,
          status: 'unreviewed',
          createdAt: now,
        });
        importedCount++;
      }
      appliedIds.add(item.id);
    } else {
      // claim -> investigative lead with exact provenance preserved
      const qN = norm(item.exactWording || item.title);
      if (generatedLeads.some((l) => norm(l.question) === qN)) {
        skippedDuplicates++;
      } else {
        generatedLeads.push({
          id: 'lead_' + uid(),
          question: item.exactWording || item.title,
          triggerEvidence: `[${EVIDENCE_CLASSIFICATION_LABELS[item.classification]}] ${item.speakerOrOrigin || 'Unknown'}${item.date ? ` (${item.date})` : ''}${item.sourceTitle ? ` — ${item.sourceTitle}` : ''}${item.sourceUrl ? ` (${item.sourceUrl})` : ''}`,
          rationale: [
            item.detail,
            item.counterEvidence ? `Counter-evidence note: ${item.counterEvidence}` : '',
            item.unresolvedQuestions?.length ? `Unresolved: ${item.unresolvedQuestions.join('; ')}` : '',
          ]
            .filter(Boolean)
            .join(' | '),
          status: 'open',
          createdAt: now,
        });
        importedCount++;
      }
      appliedIds.add(item.id);
    }
  }

  const nextProposed = (activeCase.proposedRecords || []).map((r) =>
    appliedIds.has(r.id) ? { ...r, reviewStatus: 'approved' as const } : r
  );

  return {
    importedCount,
    skippedDuplicates,
    nextCase: {
      ...activeCase,
      entities,
      docs,
      edges,
      events,
      generatedLeads,
      witCorrections,
      panoptic,
      proposedRecords: nextProposed,
      updatedAt: now,
      audit: [
        {
          at: now,
          s: `Approved and imported ${importedCount} proposed record(s) into dossier (${skippedDuplicates} duplicate(s) skipped).`,
        },
        ...activeCase.audit,
      ],
    },
  };
}

export function parseBulkRecordsInput(
  rawText: string,
  activeCase: InvestigationCase
): ProposedRecordItem[] {
  const clean = rawText.trim();
  if (!clean) return [];
  const now = new Date().toISOString();
  const out: ProposedRecordItem[] = [];

  const pushParsed = (partial: Partial<ProposedRecordItem> & { title: string; kind?: ProposedRecordKind }) => {
    const kind: ProposedRecordKind = partial.kind || 'claim';
    const dedupeKey = computeProposedDedupeKey({
      kind,
      title: partial.title,
      sourceUrl: partial.sourceUrl,
      date: partial.date,
      fromEntity: partial.fromEntity,
      relation: partial.relation,
      toEntity: partial.toEntity,
    });
    if (out.some((o) => o.dedupeKey === dedupeKey)) return;
    const item: ProposedRecordItem = {
      id: 'bulk_' + uid(),
      kind,
      title: partial.title.trim(),
      detail: partial.detail?.trim() || 'Bulk imported record (requires review).',
      classification: partial.classification || 'unknown',
      speakerOrOrigin: partial.speakerOrOrigin?.trim(),
      exactWording: partial.exactWording?.trim(),
      date: partial.date?.trim(),
      sourceTitle: partial.sourceTitle?.trim(),
      sourceUrl: isSafeHttpUrl(partial.sourceUrl) ? partial.sourceUrl?.trim() : undefined,
      supportingPassage: partial.supportingPassage?.trim(),
      fromEntity: partial.fromEntity?.trim(),
      relation: partial.relation,
      toEntity: partial.toEntity?.trim(),
      entityType: partial.entityType,
      counterEvidence: partial.counterEvidence?.trim(),
      unresolvedQuestions: partial.unresolvedQuestions,
      reviewStatus: 'pending',
      requiresHumanReview: true,
      reviewReason: 'Imported batch record — verify provenance before approving.',
      dedupeKey,
      duplicateWarning: detectDuplicateInCase(activeCase, {
        kind,
        title: partial.title,
        sourceUrl: partial.sourceUrl,
        date: partial.date,
        fromEntity: partial.fromEntity,
        relation: partial.relation,
        toEntity: partial.toEntity,
        dedupeKey,
      }),
      createdAt: now,
    };
    out.push(item);
  };

  // Try JSON array or object first
  if (clean.startsWith('[') || clean.startsWith('{')) {
    try {
      const parsed = JSON.parse(clean);
      const list = Array.isArray(parsed)
        ? parsed
        : [
            ...(Array.isArray(parsed.actors) ? parsed.actors.map((x: any) => ({ ...x, kind: 'actor' })) : []),
            ...(Array.isArray(parsed.organisations) ? parsed.organisations.map((x: any) => ({ ...x, kind: 'organisation' })) : []),
            ...(Array.isArray(parsed.claims) ? parsed.claims.map((x: any) => ({ ...x, kind: 'claim' })) : []),
            ...(Array.isArray(parsed.sources) ? parsed.sources.map((x: any) => ({ ...x, kind: 'source' })) : []),
            ...(Array.isArray(parsed.events) ? parsed.events.map((x: any) => ({ ...x, kind: 'event' })) : []),
            ...(Array.isArray(parsed.relationships) ? parsed.relationships.map((x: any) => ({ ...x, kind: 'relationship' })) : []),
            ...(Array.isArray(parsed.records) ? parsed.records : []),
          ];
      for (const row of list) {
        if (!row) continue;
        if (typeof row === 'string') {
          pushParsed({ title: row, kind: 'claim' });
          continue;
        }
        const title = String(row.title || row.name || row.claim || row.statement || '').trim();
        const fromEntity = row.from || row.fromEntity;
        const toEntity = row.to || row.toEntity;
        const resolvedTitle = title || (fromEntity && toEntity ? `${fromEntity} -> ${toEntity}` : '');
        if (!resolvedTitle) continue;
        pushParsed({
          kind: (row.kind as ProposedRecordKind) || (fromEntity && toEntity ? 'relationship' : 'claim'),
          title: resolvedTitle,
          detail: String(row.detail || row.description || row.notes || ''),
          classification: (row.classification as EvidenceClassification) || 'unknown',
          speakerOrOrigin: row.speaker || row.speakerOrOrigin || row.publisher,
          exactWording: row.exactWording || row.quote,
          date: row.date,
          sourceTitle: row.sourceTitle,
          sourceUrl: row.url || row.sourceUrl,
          supportingPassage: row.supportingPassage || row.text,
          fromEntity,
          relation: row.relation || row.rel,
          toEntity,
          entityType: row.type || row.entityType,
          counterEvidence: row.counterEvidence,
        });
      }
      if (out.length > 0) return out;
    } catch {
      // Fallback to line-by-line parsing below
    }
  }

  // Line-by-line structured text (`kind | title | date | url | detail` or plain URLs/lines)
  for (const line of clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim());
      const rawKind = parts[0].toLowerCase();
      const kindMap: Record<string, ProposedRecordKind> = {
        actor: 'actor',
        person: 'actor',
        org: 'organisation',
        organisation: 'organisation',
        organization: 'organisation',
        claim: 'claim',
        source: 'source',
        event: 'event',
        rel: 'relationship',
        relationship: 'relationship',
        contradiction: 'contradiction',
        alternative: 'alternative_explanation',
      };
      const kind = kindMap[rawKind] || 'claim';
      const title = kindMap[rawKind] ? parts[1] || parts[0] : parts[0];
      pushParsed({
        kind,
        title,
        date: parts[2] && /\d{4}/.test(parts[2]) ? parts[2] : undefined,
        sourceUrl: parts.find((p) => /^https?:\/\//i.test(p)),
        detail: parts.slice(kindMap[rawKind] ? 2 : 1).filter((p) => !/^https?:\/\//i.test(p)).join(' · '),
      });
    } else if (/^https?:\/\/\S+$/i.test(line)) {
      pushParsed({
        kind: 'source',
        title: line,
        sourceUrl: line,
        sourceTitle: line,
        detail: 'URL queued for retrieval & verification.',
      });
    } else {
      const isDateLine = /^(\d{4}(?:-\d{2}(?:-\d{2})?)?)\s+[-–:]\s+(.+)$/.exec(line);
      if (isDateLine) {
        pushParsed({
          kind: 'event',
          title: isDateLine[2],
          date: isDateLine[1],
          detail: 'Timeline milestone imported in batch.',
        });
      } else {
        pushParsed({
          kind: 'claim',
          title: line.slice(0, 160),
          exactWording: line,
          detail: 'Batch imported claim / research lead.',
        });
      }
    }
  }

  return out;
}
