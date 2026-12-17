import type { InvestigationCase } from '../types/investigation.ts';
import {
  computeGrade,
  computePubKey,
  DEFAULT_INVESTIGATION_SCOPE,
  uid,
} from '../lib/scav.ts';

export function createBlankCase(title = 'New Investigation'): InvestigationCase {
  const now = new Date().toISOString();
  return {
    id: 'case_' + uid(),
    title,
    description: '',
    question: '',
    scope: DEFAULT_INVESTIGATION_SCOPE,
    status: 'ACTIVE',
    domainClassifications: [],
    folder: 'General',
    tags: [],
    userNotes: '',
    attachments: [],
    hypotheses: [],
    generatedLeads: [],
    caseSettings: {},
    builderArtifacts: [],
    docs: [],
    entities: [],
    edges: [],
    searches: [],
    audit: [
      {
        at: now,
        s: `Created investigation case "${title}"`,
      },
    ],
    report: '',
    structuredReport: null,
    critique: null,
    corpusAnalysis: null,
    globalInterests: null,
    events: [],
    squeeze: [],
    killConditions: [
      'A primary regulatory or statutory filing contradicts the alleged mechanism.',
      'Independent cross-spectrum sources corroborate an alternative non-coordinated explanation.',
    ],
    ingestionSchedule: {
      enabled: false,
      intervalMinutes: 60,
      adapters: ['impartial_news', 'academic', 'primary_records'],
    },
    witCorrections: [],
    pictures: [],
    audioSessions: [],
    orchestration: null,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    completedAt: null,
    reopenedAt: null,
    version: 1,
    versionHistory: [
      {
        version: 1,
        at: now,
        action: 'created',
        status: 'ACTIVE',
        summary: `Created investigation case "${title}"`,
      },
    ],
  };
}

export function createHandoverPresetCase(): InvestigationCase {
  const now = new Date().toISOString();

  const doc1Text =
    'Northbridge Civic Infrastructure Advisory Board minutes dated 14 March 2025 state that Director Elena Vance presented a briefing on municipal procurement thresholds. During the same session, Meridian Urban Analytics contracted with the Northbridge Municipal Authority to audit transit telemetry data under Tender #NMA-2025-04. The minutes record no formal vote on zoning exemptions and explicitly note that Elena Vance recused herself from the vendor selection committee.';
  const doc2Text =
    'A regional press report published on 22 April 2025 claimed that Northbridge Municipal Authority awarded a sole-source consulting renewal to Meridian Urban Analytics after a closed-door policy workshop. However, the public procurement register confirms Tender #NMA-2025-04 was listed for 28 days of open competitive bidding, with three submissions evaluated before Meridian Urban Analytics was selected on price and compliance scoring.';
  const doc3Text =
    'In an official disclosure filing submitted to the Municipal Ethics Register on 30 April 2025, Elena Vance declared that she served as an unpaid fellow at the Civic Policy Forum in 2023 alongside two independent researchers, and had no financial stake, equity, or compensation from Meridian Urban Analytics.';

  const doc1Url = 'https://records.example.org/nma/minutes-2025-03-14';
  const doc2Url = 'https://news.example.org/regional/nma-procurement-review-2025';
  const doc3Url = 'https://ethics.example.org/filings/vance-disclosure-2025';

  const docs: InvestigationCase['docs'] = [
    {
      id: 'doc_demo_1',
      title: 'Northbridge Municipal Authority — March 2025 Board Minutes (Template Sample)',
      url: doc1Url,
      date: '2025-03-14',
      text: doc1Text,
      ret: 'full',
      root: 'records.example.org',
      provider: 'Handover Sample Record',
      category: 'primary_record',
      pubKey: computePubKey({ url: doc1Url }),
      ingestedAt: now,
      extracted: true,
      toneProfile: {
        tone: 'neutral_factual',
        emotionalValence: 0.0,
        certaintyLevel: 'measured',
        loadedTerms: [],
        statedPremise: 'Routine procedural record of committee briefing, procurement tender, and recusal.',
        notableOmissions: ['Does not include vendor bid scoring sheets or dissenting technical memos.'],
        framingSummary: 'Procedural primary record using neutral institutional language.',
        analyzedAt: now,
      },
    },
    {
      id: 'doc_demo_2',
      title: 'Regional Gazette — Questions Raised Over Municipal Transit Audit Contract (Template Sample)',
      url: doc2Url,
      date: '2025-04-22',
      text: doc2Text,
      ret: 'full',
      root: 'news.example.org',
      provider: 'Handover Sample Press',
      category: 'media_reporting',
      pubKey: computePubKey({ url: doc2Url }),
      ingestedAt: now,
      extracted: true,
      toneProfile: {
        tone: 'adversarial',
        emotionalValence: -0.35,
        certaintyLevel: 'assertive',
        loadedTerms: ['sole-source', 'closed-door'],
        statedPremise: 'Implies irregular sole-source contracting before noting open competitive tender records.',
        notableOmissions: ['Omits the 28-day open tender posting window in the headline framing.'],
        framingSummary: 'Adversarial headline framing juxtaposed with corrective procurement register details.',
        analyzedAt: now,
      },
    },
    {
      id: 'doc_demo_3',
      title: 'Municipal Ethics Register — Annual Disclosure Filing #ER-441 (Template Sample)',
      url: doc3Url,
      date: '2025-04-30',
      text: doc3Text,
      ret: 'full',
      root: 'ethics.example.org',
      provider: 'Handover Sample Registry',
      category: 'primary_record',
      pubKey: computePubKey({ url: doc3Url }),
      ingestedAt: now,
      extracted: true,
      toneProfile: {
        tone: 'neutral_factual',
        emotionalValence: 0.05,
        certaintyLevel: 'measured',
        loadedTerms: [],
        statedPremise: 'Sworn disclosure separating prior civic fellowship from vendor financial interest.',
        notableOmissions: ['Does not list full roster of 2023 Civic Policy Forum fellows.'],
        framingSummary: 'Primary statutory ethics disclosure with explicit negative declarations.',
        analyzedAt: now,
      },
    },
  ];

  const entities: InvestigationCase['entities'] = [
    {
      id: 'ent_meridian',
      name: 'Meridian Urban Analytics',
      type: 'company',
      aliases: ['Meridian'],
      docs: ['doc_demo_1', 'doc_demo_2', 'doc_demo_3'],
    },
    {
      id: 'ent_nma',
      name: 'Northbridge Municipal Authority',
      type: 'government',
      aliases: ['NMA'],
      docs: ['doc_demo_1', 'doc_demo_2'],
    },
    {
      id: 'ent_vance',
      name: 'Elena Vance',
      type: 'person',
      aliases: ['Director Elena Vance'],
      docs: ['doc_demo_1', 'doc_demo_3'],
    },
    {
      id: 'ent_forum',
      name: 'Civic Policy Forum',
      type: 'organisation',
      aliases: [],
      docs: ['doc_demo_3'],
    },
  ];

  const edge1Base = {
    id: 'edge_demo_1',
    from: 'ent_meridian',
    to: 'ent_nma',
    rel: 'contracted' as const,
    st: 'approved' as const,
    conf: 0.92,
    evidenceLevel: 4 as const,
    primaryReviewed: true,
    src: [
      {
        id: 'src_demo_1a',
        doc: 'doc_demo_1',
        title: docs[0].title,
        url: doc1Url,
        publisher: 'Northbridge Municipal Authority Records',
        pubKey: docs[0].pubKey!,
        ret: 'full' as const,
        quote:
          'Meridian Urban Analytics contracted with the Northbridge Municipal Authority to audit transit telemetry data under Tender #NMA-2025-04.',
        text: doc1Text,
        date: '2025-03-14',
      },
      {
        id: 'src_demo_1b',
        doc: 'doc_demo_2',
        title: docs[1].title,
        url: doc2Url,
        publisher: 'Regional Gazette',
        pubKey: docs[1].pubKey!,
        ret: 'full' as const,
        quote:
          'the public procurement register confirms Tender #NMA-2025-04 was listed for 28 days of open competitive bidding, with three submissions evaluated before Meridian Urban Analytics was selected',
        text: doc2Text,
        date: '2025-04-22',
      },
    ],
    contra: [
      {
        id: 'contra_demo_1',
        title: docs[1].title,
        url: doc2Url,
        publisher: 'Regional Gazette',
        date: '2025-04-22',
        ret: 'full' as const,
        quote:
          'claimed that Northbridge Municipal Authority awarded a sole-source consulting renewal to Meridian Urban Analytics after a closed-door policy workshop',
        text: doc2Text,
        pubKey: docs[1].pubKey!,
        kind: 'scope_difference' as const,
        note: 'Media characterisation as sole-source conflicts with the open competitive tender record.',
        status: 'inconclusive' as const,
        reviewNote:
          'Contract relationship is confirmed, while sole-source characterisation is contradicted by the 28-day competitive tender log.',
      },
    ],
    ver: [],
  };

  const edge2Base = {
    id: 'edge_demo_2',
    from: 'ent_vance',
    to: 'ent_forum',
    rel: 'member_of' as const,
    st: 'proposed' as const,
    conf: 0.78,
    evidenceLevel: 2 as const,
    primaryReviewed: true,
    src: [
      {
        id: 'src_demo_2a',
        doc: 'doc_demo_3',
        title: docs[2].title,
        url: doc3Url,
        publisher: 'Municipal Ethics Register',
        pubKey: docs[2].pubKey!,
        ret: 'full' as const,
        quote:
          'Elena Vance declared that she served as an unpaid fellow at the Civic Policy Forum in 2023 alongside two independent researchers',
        text: doc3Text,
        date: '2025-04-30',
      },
    ],
    contra: [],
    ver: [],
  };

  const edges: InvestigationCase['edges'] = [
    {
      ...edge1Base,
      ver: [{ at: now, action: 'handover_template_seed', grade: computeGrade(edge1Base) }],
    },
    {
      ...edge2Base,
      ver: [{ at: now, action: 'handover_template_seed', grade: computeGrade(edge2Base) }],
    },
  ];

  return {
    id: 'case_handover_preset',
    title: 'SCAV 8 Handover Template (Illustrative Demo)',
    description: 'Illustrative sample demonstrating verbatim quote verification, Squeeze Through tracing, and counter-evidence adjudication.',
    question:
      'Did procurement records and ethics disclosures establish improper coordination in Tender #NMA-2025-04, or only documented contracting alongside recusal?',
    scope: DEFAULT_INVESTIGATION_SCOPE,
    status: 'ACTIVE',
    domainClassifications: ['Governance', 'Public Procurement', 'Ethics'],
    folder: 'Samples',
    tags: ['handover-template', 'procurement', 'recusal'],
    userNotes: '',
    attachments: [],
    hypotheses: [],
    generatedLeads: [],
    caseSettings: {},
    builderArtifacts: [],
    docs,
    entities,
    edges,
    searches: [],
    audit: [
      {
        at: now,
        s: 'Initialized SCAV 8 illustrative handover preset demonstrating verbatim verification, tone profiling, and counter-evidence adjudication.',
      },
    ],
    report: '',
    structuredReport: null,
    critique: null,
    corpusAnalysis: null,
    globalInterests: {
      generatedAt: now,
      summary:
        'Illustrative regional footprint mapping documented procurement contracting, ethics disclosure, and advisory fellowship activity across North America and Europe.',
      regions: [
        {
          id: 'reg_demo_1',
          regionName: 'Ottawa, Ontario',
          country: 'Canada',
          lat: 45.4215,
          lng: -75.6972,
          actorName: 'Northbridge Municipal Authority & Meridian Urban Analytics',
          interestTitle: 'Transit Telemetry Audit Tender #NMA-2025-04',
          sector: 'contracting',
          operationSummary:
            '28-day open competitive procurement tender resulting in transit telemetry audit contract alongside documented board recusal.',
          evidenceLevel: 4,
          sourceIds: ['doc_demo_1', 'doc_demo_2'],
          sourceQuotes: [
            'Meridian Urban Analytics contracted with the Northbridge Municipal Authority to audit transit telemetry data under Tender #NMA-2025-04.',
          ],
        },
        {
          id: 'reg_demo_2',
          regionName: 'London, United Kingdom',
          country: 'United Kingdom',
          lat: 51.5072,
          lng: -0.1276,
          actorName: 'Elena Vance & Civic Policy Forum',
          interestTitle: '2023 Civic Policy Fellowship',
          sector: 'advisory',
          operationSummary:
            'Declared unpaid 2023 fellowship with two independent researchers; statutory disclosure records zero vendor compensation or equity.',
          evidenceLevel: 2,
          sourceIds: ['doc_demo_3'],
          sourceQuotes: [
            'Elena Vance declared that she served as an unpaid fellow at the Civic Policy Forum in 2023 alongside two independent researchers',
          ],
        },
        {
          id: 'reg_demo_3',
          regionName: 'Boston, Massachusetts',
          country: 'United States',
          lat: 42.3601,
          lng: -71.0589,
          actorName: 'Meridian Urban Analytics',
          interestTitle: 'Telemetry Engineering & Bid Submission Hub',
          sector: 'financial',
          operationSummary:
            'Vendor compliance and pricing evaluation hub for municipal transit data contracts.',
          evidenceLevel: 3,
          sourceIds: ['doc_demo_2'],
          sourceQuotes: [
            'three submissions evaluated before Meridian Urban Analytics was selected on price and compliance scoring.',
          ],
        },
      ],
      connections: [
        {
          fromRegionId: 'reg_demo_3',
          toRegionId: 'reg_demo_1',
          mechanism: 'Cross-border competitive procurement contract (#NMA-2025-04)',
          evidenceLevel: 4,
        },
        {
          fromRegionId: 'reg_demo_2',
          toRegionId: 'reg_demo_1',
          mechanism: 'Prior unpaid policy fellowship disclosed with formal recusal',
          evidenceLevel: 2,
        },
      ],
    },
    events: [
      {
        id: 'ev_demo_1',
        date: '2025-03-14',
        title: 'NMA Board Briefing & Recusal Logged',
        actors: 'Elena Vance, Northbridge Municipal Authority',
        url: doc1Url,
        source: 'NMA Board Minutes',
        notes: 'Minutes document recusal from vendor selection committee.',
        createdAt: now,
      },
      {
        id: 'ev_demo_2',
        date: '2025-04-30',
        title: 'Municipal Ethics Disclosure Filed',
        actors: 'Elena Vance',
        url: doc3Url,
        source: 'Municipal Ethics Register',
        notes: 'Declared 2023 unpaid fellowship; confirmed zero financial stake in vendor.',
        createdAt: now,
      },
    ],
    squeeze: [
      {
        id: 'sq_demo_1',
        actor: 'Elena Vance / Northbridge Municipal Authority',
        interest: 'Verify whether prior forum ties influenced Tender #NMA-2025-04',
        lobbyDate: '2025-03-14',
        lobby: 'Board briefing on municipal procurement thresholds',
        publicJustification: 'Standardise transit telemetry audit specifications',
        bill: 'Tender #NMA-2025-04',
        version: 'Competitive Bid Register',
        location: 'Procurement Schedule B',
        wording: '28 days of open competitive bidding, with three submissions evaluated',
        entryDate: '2025-04-22',
        stages: 'Open tender -> 3 evaluations -> award to Meridian Urban Analytics',
        outcome: 'implemented',
        beneficiary: 'Meridian Urban Analytics',
        linkEvidence: 'NMA Board Minutes & Ethics Filing #ER-441 record formal recusal and open bidding.',
        counter: 'Regional Gazette asserted closed-door renewal without citing bid register.',
        createdAt: now,
      },
    ],
    killConditions: [
      'Discovery of undisclosed compensation or communications overriding the recorded recusal.',
      'Audit logs showing Tender #NMA-2025-04 specifications were altered after bid opening.',
    ],
    ingestionSchedule: {
      enabled: false,
      intervalMinutes: 60,
      adapters: ['impartial_news', 'academic', 'primary_records'],
    },
    witCorrections: [],
    pictures: [],
    audioSessions: [],
    orchestration: null,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    completedAt: null,
    reopenedAt: null,
    version: 1,
    versionHistory: [
      {
        version: 1,
        at: now,
        action: 'created',
        status: 'ACTIVE',
        summary: 'Initialized SCAV 8 illustrative handover preset.',
      },
    ],
  };
}
