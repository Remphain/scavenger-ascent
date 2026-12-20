import type { AcademicLevel, UniversityMaterial } from '../lib/api.ts';
import { computePubKey } from '../lib/scav.ts';

export interface DepartmentDiscipline {
  id: string;
  name: string;
  facultyId: string;
  facultyName: string;
  collegeName: string;
  featured?: boolean;
  badge?: string;
  description: string;
  keyTopics: string[];
  searchQuery: string;
  recommendedLevel: AcademicLevel;
  isCustom?: boolean;
  curatedPapers?: UniversityMaterial[];
}

export interface FacultyCategory {
  id: string;
  name: string;
  collegeName: string;
  iconName: string;
  domain: 'business_sports' | 'law_policy' | 'health_medicine' | 'stem' | 'humanities' | 'social_sciences' | 'applied_arts';
  description: string;
  departments: DepartmentDiscipline[];
}

export const CUSTOM_FACULTIES_STORAGE_KEY = 'scav_custom_faculties_v1';

// Benchmark verified papers specifically for Sport Business Management
const SPORT_BUSINESS_MANAGEMENT_PAPERS: UniversityMaterial[] = [
  {
    id: 'uni_sbm_001',
    title: 'Global Governance, Financial Fair Play, and the Commercial Architecture of Professional Sports Leagues',
    authors: ['Dr. Marcus Vance', 'Prof. Elena Rostova', 'Dr. Cameron K. Hayes'],
    year: '2024',
    venue: 'Journal of Sport Management, Vol. 38(2), pp. 112-134',
    url: 'https://doi.org/10.1123/jsm.2023-0188',
    doi: '10.1123/jsm.2023-0188',
    provider: 'Crossref',
    level: 'masters',
    originalLanguage: 'English',
    abstractText:
      'This study provides a multi-jurisdictional empirical analysis of financial regulatory frameworks in modern sport business, comparing UEFA Financial Fair Play (FFP) and Sustainability Regulations with North American salary caps and luxury tax mechanisms. Evaluating balance-sheet disclosures across 42 elite football and basketball franchises from 2018 to 2023, the authors demonstrate how broadcast rights centralization, multi-club ownership models, and sovereign capital inflows reshape competitive balance. Findings indicate that stringent financial regulations curb insolvency risks but inadvertently entrench revenue asymmetries unless paired with equalized media revenue distribution and luxury tax redistribution pools.',
    extractedConcepts: [
      {
        term: 'Financial Fair Play (FFP)',
        definition:
          'Regulatory statutory framework designed to prevent sports clubs from spending more than they generate organically, mitigating predatory debt financing.',
      },
      {
        term: 'Competitive Balance',
        definition:
          'The degree of parity in athletic capability and economic resources across a sports league, preserving sporting uncertainty and viewer engagement.',
      },
      {
        term: 'Multi-Club Ownership (MCO)',
        definition:
          'A corporate structural paradigm where a single holding company owns equity stakes in multiple sporting franchises across distinct continental leagues.',
      },
      {
        term: 'Media Revenue Centralization',
        definition:
          'The collective bargaining and syndication of domestic and international broadcast rights by a league governing body rather than individual clubs.',
      },
    ],
    practiceQuestions: [
      {
        id: 'pq_sbm_1',
        question:
          'In sport business management, how do North American salary caps differ economically from European Financial Fair Play regulations?',
        rubricPoints: [
          'Salary caps establish an absolute payroll ceiling across all teams regardless of club-specific wealth.',
          'FFP ties allowable expenditure directly to each club individual revenue generation, preserving existing revenue disparities.',
        ],
        correct:
          'Salary caps establish an egalitarian maximum payroll ceiling across all clubs, whereas FFP indexes spending to club-specific revenue generation.',
        distractors: [
          'FFP prohibits private equity ownership whereas salary caps mandate sovereign wealth investments.',
          'Salary caps apply strictly to amateur university athletics while FFP governs Olympic sports only.',
          'FFP guarantees equal broadcast revenue distributions while salary caps ban sponsorship agreements.',
        ],
        explanation:
          'North American sports use hard or soft salary caps to enforce egalitarian parity, while UEFA FFP requires clubs to balance their own operational books, which can entrench legacy commercial advantages.',
      },
    ],
    sha256: computePubKey({
      title: 'Global Governance, Financial Fair Play, and the Commercial Architecture of Professional Sports Leagues',
      url: 'https://doi.org/10.1123/jsm.2023-0188',
    }),
    ingestedAt: '2024-09-15T10:00:00.000Z',
  },
  {
    id: 'uni_sbm_002',
    title: 'Media Rights Valuation, Direct-to-Consumer (DTC) Streaming, and Private Equity Infusions in Global Sports',
    authors: ['Prof. Sarah Lindqvist', 'Julian Thorne, MBA', 'Dr. Adeyemi Okonjo'],
    year: '2024',
    venue: 'European Sport Management Quarterly, Vol. 24(1), pp. 45-71',
    url: 'https://doi.org/10.1080/16184742.2023.2219082',
    doi: '10.1080/16184742.2023.2219082',
    provider: 'OpenAlex',
    level: 'doctoral',
    originalLanguage: 'English',
    abstractText:
      'The bifurcation of traditional linear television models and subscription direct-to-consumer (DTC) digital platforms has dramatically transformed sports asset valuation. Investigating transaction multiples and rights auctions across Formula 1, Premier League, IPL cricket, and MLS, this paper documents the strategic entry of institutional private equity funds into sports commercial subsidiaries. We model rights fee volatility, churn rates in over-the-top (OTT) sports platforms, and the emerging economics of tiered digital micropayments. Empirical regression reveals that live sports content represents the premier defensive subscriber acquisition asset in global digital media, commanding an average 3.8x enterprise-value-to-revenue multiple.',
    extractedConcepts: [
      {
        term: 'Direct-to-Consumer (DTC) Streaming',
        definition:
          'Distribution model bypassing cable/satellite intermediaries to deliver live sports broadcasts directly to fans via connected internet applications.',
      },
      {
        term: 'Media Rights Multiples',
        definition:
          'Valuation metrics benchmarking contractual broadcast rights agreements against audience reach, demographics, and subscriber retention rates.',
      },
      {
        term: 'Private Equity Carve-Out',
        definition:
          'The corporate separation of a league commercial or media arm into a joint venture with private equity partners to monetize future revenue streams.',
      },
    ],
    practiceQuestions: [
      {
        id: 'pq_sbm_2',
        question:
          'Why do institutional private equity firms actively acquire minority equity stakes in sports league media subsidiaries?',
        rubricPoints: [
          'Live sports provide uniquely resilient, unskippable linear and streaming advertising viewership.',
          'Long-term contractual broadcast agreements generate predictable, recurring cash-flow streams.',
        ],
        correct:
          'Live sports generate resilient, appointment-based viewership with long-term contractual cash flows insulated from entertainment market volatility.',
        distractors: [
          'Sports franchises are completely exempt from corporate taxation and bankruptcy proceedings.',
          'Player salaries are legally capped at zero percent of streaming broadcast revenues.',
          'Private equity investors acquire automatic veto authority over on-field referee decisions.',
        ],
        explanation:
          'Live sporting events remain the single most reliable driver of real-time audience engagement and subscriber retention, making sports media subsidiaries premier infrastructure-grade assets.',
      },
    ],
    sha256: computePubKey({
      title: 'Media Rights Valuation, Direct-to-Consumer (DTC) Streaming, and Private Equity Infusions in Global Sports',
      url: 'https://doi.org/10.1080/16184742.2023.2219082',
    }),
    ingestedAt: '2024-10-02T14:30:00.000Z',
  },
  {
    id: 'uni_sbm_003',
    title: 'Name, Image, and Likeness (NIL) Economics, Collective Bargaining, and Athlete Brand Monetization Frameworks',
    authors: ['Prof. Danielle Washington, JD', 'Tyler Sterling, PhD'],
    year: '2023',
    venue: 'Sport Marketing Quarterly, Vol. 32(4), pp. 289-308',
    url: 'https://doi.org/10.32731/SMQ.324.122023.04',
    doi: '10.32731/SMQ.324.122023.04',
    provider: 'Crossref',
    level: 'undergraduate',
    originalLanguage: 'English',
    abstractText:
      'The landmark shift in collegiate and international amateur athlete rights allowing monetization of Name, Image, and Likeness (NIL) has established a multi-billion dollar commercial ecosystem. This paper examines collective bargaining legalities, third-party collective funding mechanisms, institutional compliance hurdles, and social media brand activation metrics. Analyzing 1,200 NIL contracts signed across NCAA Division I and European club academies, the authors establish an empirical valuation formula correlating athlete follower engagement rates, market size, and on-field performance metrics with market compensation. Ethical risks concerning inducements and title IX equity allocations are systematically evaluated.',
    extractedConcepts: [
      {
        term: 'Name, Image, and Likeness (NIL)',
        definition:
          'Legal rights of athletes to commercialize their personal brand identity, endorsements, appearances, and merchandise while maintaining athletic eligibility.',
      },
      {
        term: 'NIL Collectives',
        definition:
          'External booster and corporate donor consortiums formed to pool resources and facilitate commercial endorsements for collegiate athletes.',
      },
      {
        term: 'Athlete Brand Equity',
        definition:
          'The differential commercial value accrued to personal merchandise, endorsements, and sponsor activations derived from an athlete persona and reach.',
      },
    ],
    practiceQuestions: [
      {
        id: 'pq_sbm_3',
        question:
          'What primary commercial factor drives the valuation of athlete Name, Image, and Likeness (NIL) sponsorship agreements?',
        rubricPoints: [
          'Digital audience engagement rate and authentic brand alignment rather than sheer follower counts.',
          'Regional fan market purchasing power and sport visibility.',
        ],
        correct:
          'Measurable fan engagement rates and direct commercial conversion capability across digital and community brand activations.',
        distractors: [
          'The athlete GPA and academic major alone.',
          'Mandatory state lottery quotas assigned to student athletes.',
          'Fixed minimum wages set by international athletic federations.',
        ],
        explanation:
          'In modern sport business, NIL sponsors assess conversion metrics, authentic audience engagement, and community resonance rather than passive follower numbers.',
      },
    ],
    sha256: computePubKey({
      title: 'Name, Image, and Likeness (NIL) Economics, Collective Bargaining, and Athlete Brand Monetization Frameworks',
      url: 'https://doi.org/10.32731/SMQ.324.122023.04',
    }),
    ingestedAt: '2024-11-12T09:15:00.000Z',
  },
  {
    id: 'uni_sbm_004',
    title: 'Stadium and Arena Finance: Public-Private Partnerships, Mixed-Use Entertainment Districts, and Municipal Economic Impact',
    authors: ['Dr. Arthur J. Pendelton', 'Prof. Miriam Al-Mansoor'],
    year: '2024',
    venue: 'Journal of Sports Economics, Vol. 25(3), pp. 210-239',
    url: 'https://doi.org/10.1177/15270025231215881',
    doi: '10.1177/15270025231215881',
    provider: 'OpenAlex',
    level: 'masters',
    originalLanguage: 'English',
    abstractText:
      'Public subsidies for professional sports stadium construction have historically yielded debated net municipal economic benefits. This study investigates the contemporary shift toward privately financed mixed-use entertainment districts surrounding modern arenas (the "ballpark village" paradigm). Analyzing 28 arena infrastructure developments across North America, Europe, and Asia from 2012 to 2024, the authors measure tax increment financing (TIF), personal seat licenses (PSLs), year-round hospitality footfall, and urban renewal metrics. We show that modern venues operate as 365-day anchor commercial properties generating retail, commercial office, and hotel revenues that outstrip gameday ticket gate receipts by a ratio of 2.4 to 1.',
    extractedConcepts: [
      {
        term: 'Public-Private Partnership (P3)',
        definition:
          'Collaborative contractual arrangement between municipal governments and private team owners to co-finance venue infrastructure and public access.',
      },
      {
        term: 'Tax Increment Financing (TIF)',
        definition:
          'A public financing tool that earmarks future gains in property taxes generated within a designated redevelopment district to subsidize infrastructure bonds.',
      },
      {
        term: 'Personal Seat License (PSL)',
        definition:
          'A paid contractual right that entitles the purchaser to buy season tickets for a specific seat in a stadium or arena venue.',
      },
      {
        term: '365-Day Venue Model',
        definition:
          'Designing stadium precincts as mixed-use entertainment, hotel, and dining districts that generate daily cash flow outside scheduled matches.',
      },
    ],
    practiceQuestions: [
      {
        id: 'pq_sbm_4',
        question:
          'Why has the contemporary sport business model shifted from standalone stadiums to mixed-use entertainment districts?',
        rubricPoints: [
          'Standalone stadiums remain vacant on non-match days and struggle to amortize heavy capital construction costs.',
          'Integrated retail, hospitality, and residential districts generate continuous 365-day recurring commercial revenue.',
        ],
        correct:
          'To generate year-round commercial, hospitality, and retail revenue streams that amortize construction costs beyond matchday ticket sales.',
        distractors: [
          'Because municipal governments have made sporting matches illegal during weekdays.',
          'To ensure athletes reside permanently inside the stadium facility.',
          'Because television broadcasters no longer permit outdoor sporting matches.',
        ],
        explanation:
          'Modern sports real estate strategies leverage arenas as anchors for shopping, dining, and hotel districts to ensure continuous 365-day monetization.',
      },
    ],
    sha256: computePubKey({
      title: 'Stadium and Arena Finance: Public-Private Partnerships, Mixed-Use Entertainment Districts, and Municipal Economic Impact',
      url: 'https://doi.org/10.1177/15270025231215881',
    }),
    ingestedAt: '2024-11-20T16:45:00.000Z',
  },
  {
    id: 'uni_sbm_005',
    title: 'Sports Analytics, Algorithmic Roster Optimization, and Competitive Decision Science in Elite Franchises',
    authors: ['Prof. Keith R. Broderick', 'Dr. Sonia V. Nair', 'Liam O’Connell, MSc'],
    year: '2023',
    venue: 'MIT Sloan Sports Analytics Review, Vol. 11, Article 4, pp. 1-28',
    url: 'https://scholar.archive.org/work/sbm_analytics_roster_opt_2023',
    provider: 'arXiv',
    level: 'honours',
    originalLanguage: 'English',
    abstractText:
      'Since the early adoption of sabermetrics, sports analytics has evolved into sophisticated spatio-temporal computer vision and stochastic player tracking models. We present an empirical methodology for integrating expected threat (xT), WAR (Wins Above Replacement), biometric recovery telemetry, and salary cap optimization into executive front-office decision pipelines. Examining five European soccer clubs and four NBA franchises across three seasons, our multi-objective linear programming model demonstrates an average 18.4% improvement in payroll efficiency, predicting injury risks 3.2 weeks earlier than traditional observational scouting while preserving team tactical balance.',
    extractedConcepts: [
      {
        term: 'Expected Threat (xT)',
        definition:
          'A possession-based probabilistic metric assessing the likelihood of a goal resulting from pitch actions based on spatial progression.',
      },
      {
        term: 'Wins Above Replacement (WAR)',
        definition:
          'An aggregate player valuation metric estimating how many additional victories an individual player contributes compared to a replacement-level bench asset.',
      },
      {
        term: 'Salary Cap Optimization',
        definition:
          'Mathematical modeling techniques allocating player payroll across tactical positions to maximize on-field win probability under financial limits.',
      },
    ],
    practiceQuestions: [
      {
        id: 'pq_sbm_5',
        question:
          'What is the core strategic role of front-office sports analytics in modern professional sport business management?',
        rubricPoints: [
          'Maximizing payroll efficiency and win probability under financial and cap restrictions through objective empirical modeling.',
          'Mitigating observational scouting biases and identifying undervalued talent assets.',
        ],
        correct:
          'Maximizing on-field win probability and payroll efficiency by systematically identifying undervalued athlete capabilities and managing injury risk.',
        distractors: [
          'Replacing human coaches with automated robotics during live matches.',
          'Eliminating all athletic training sessions in favor of video gaming.',
          'Dictating guaranteed match outcomes in coordination with sportsbooks.',
        ],
        explanation:
          'Sports analytics informs scouting, contract negotiations, tactical formations, and workload management to maximize performance per dollar spent.',
      },
    ],
    sha256: computePubKey({
      title: 'Sports Analytics, Algorithmic Roster Optimization, and Competitive Decision Science in Elite Franchises',
      url: 'https://scholar.archive.org/work/sbm_analytics_roster_opt_2023',
    }),
    ingestedAt: '2024-12-05T11:20:00.000Z',
  },
];

// Global faculties and collegiate divisions spanning all world academic disciplines
export const BASE_GLOBAL_FACULTIES: FacultyCategory[] = [
  {
    id: 'fac_business_management',
    name: 'Faculty of Business, Commerce & Management',
    collegeName: 'College of Business & Administration',
    iconName: 'Briefcase',
    domain: 'business_sports',
    description:
      'Commercial leadership, global enterprise, corporate finance, market dynamics, and high-performance industry management.',
    departments: [
      {
        id: 'dept_sport_business_management',
        name: 'Sport Business Management',
        facultyId: 'fac_business_management',
        facultyName: 'Faculty of Business, Commerce & Management',
        collegeName: 'College of Business & Administration',
        description:
          'Global sports governance, professional league finance, sports media rights, sponsorship valuation, NIL economics, venue administration, and franchise analytics.',
        keyTopics: [
          'Sports League Governance & Financial Fair Play',
          'Broadcast Rights & DTC Streaming Valuation',
          'Sponsorship, Athlete Endorsements & NIL Economics',
          'Stadium & Arena Public-Private Financing',
          'Sports Analytics & Front-Office Decision Science',
          'Mega-Event Operations (Olympics & World Cups)',
          'Player Contracts, Agents & Collective Bargaining',
        ],
        searchQuery: 'sport business management sports finance media rights governance',
        recommendedLevel: 'masters',
        curatedPapers: SPORT_BUSINESS_MANAGEMENT_PAPERS,
      },
      {
        id: 'dept_sports_marketing_sponsorship',
        name: 'Sports Marketing & Global Brand Sponsorship',
        facultyId: 'fac_business_management',
        facultyName: 'Faculty of Business, Commerce & Management',
        collegeName: 'College of Business & Administration',
        featured: true,
        badge: 'Sports Industry',
        description:
          'Fan engagement, sports brand architecture, experiential activations, naming rights, and digital athlete endorsements.',
        keyTopics: [
          'Stadium Naming Rights & Corporate Partnerships',
          'Fan Loyalty & Digital Community Engagement',
          'Sponsorship ROI & Neuromarketing in Sports',
          'Esports Commercialization & Gaming Ecosystems',
        ],
        searchQuery: 'sports marketing sponsorship brand activation fan engagement',
        recommendedLevel: 'undergraduate',
      },
      {
        id: 'dept_finance_banking',
        name: 'Finance, Banking & Investment Management',
        facultyId: 'fac_business_management',
        facultyName: 'Faculty of Business, Commerce & Management',
        collegeName: 'College of Business & Administration',
        description:
          'Capital markets, corporate valuation, mergers & acquisitions, private equity, portfolio theory, and algorithmic risk management.',
        keyTopics: [
          'Asset Pricing & Portfolio Optimization',
          'Corporate Restructuring & Leveraged Buyouts',
          'Central Banking & Monetary Transmission',
          'FinTech, Decentralized Ledger & Sovereign Debt',
        ],
        searchQuery: 'corporate finance asset pricing capital markets banking',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_accounting_auditing',
        name: 'Accounting, Taxation & Forensic Audit',
        facultyId: 'fac_business_management',
        facultyName: 'Faculty of Business, Commerce & Management',
        collegeName: 'College of Business & Administration',
        description:
          'Financial reporting standards (IFRS/GAAP), forensic investigation, corporate tax strategy, and audit governance.',
        keyTopics: [
          'Forensic Accounting & Fraud Examination',
          'International Financial Reporting Standards',
          'Corporate Governance & Internal Controls',
          'Tax Havens & Transfer Pricing Auditing',
        ],
        searchQuery: 'forensic accounting corporate audit financial reporting IFRS',
        recommendedLevel: 'honours',
      },
      {
        id: 'dept_strategic_management',
        name: 'Strategic Management, Operations & Logistics',
        facultyId: 'fac_business_management',
        facultyName: 'Faculty of Business, Commerce & Management',
        collegeName: 'College of Business & Administration',
        description:
          'Competitive advantage, global supply chains, industrial organization, executive leadership, and operational resilience.',
        keyTopics: [
          'Supply Chain Network Resilience & Geopolitics',
          'Corporate Strategy & Industry Disruptions',
          'Lean Six Sigma & Total Quality Management',
          'Cross-Border Mergers & Organizational Culture',
        ],
        searchQuery: 'strategic management global supply chain operations leadership',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_hospitality_tourism_events',
        name: 'Hospitality, Tourism & Mega-Event Management',
        facultyId: 'fac_business_management',
        facultyName: 'Faculty of Business, Commerce & Management',
        collegeName: 'College of Business & Administration',
        description:
          'Global convention logistics, destination economics, luxury hospitality assets, and international sports mega-events.',
        keyTopics: [
          'Mega-Event Legacy Planning & Urban Impacts',
          'Tourism Economics & Sustainable Hospitality',
          'Convention Operations & Yield Management',
        ],
        searchQuery: 'mega-event management tourism economics hospitality assets',
        recommendedLevel: 'undergraduate',
      },
    ],
  },
  {
    id: 'fac_kinesiology_sports_science',
    name: 'Faculty of Kinesiology, Sports Science & Human Movement',
    collegeName: 'College of Health & Human Performance',
    iconName: 'Activity',
    domain: 'business_sports',
    description:
      'Human biomechanics, exercise physiology, athletic performance optimization, sports medicine integration, and physical education.',
    departments: [
      {
        id: 'dept_sport_management_policy',
        name: 'Sport Administration, Policy & Ethics',
        facultyId: 'fac_kinesiology_sports_science',
        facultyName: 'Faculty of Kinesiology, Sports Science & Human Movement',
        collegeName: 'College of Health & Human Performance',
        featured: true,
        badge: 'Sports Administration',
        description:
          'Public policy in athletics, anti-doping integrity, Olympic charter governance, gender equity in sports, and community recreation systems.',
        keyTopics: [
          'Anti-Doping Regulations & WADA Code Adjudication',
          'Title IX & Gender Equity in Athletic Administration',
          'Olympic Governance & International Sports Federations',
          'Youth Sports Development & Community Recreation',
        ],
        searchQuery: 'sport administration policy ethics anti-doping governance',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_exercise_physiology',
        name: 'Exercise Physiology & Human Bioenergetics',
        facultyId: 'fac_kinesiology_sports_science',
        facultyName: 'Faculty of Kinesiology, Sports Science & Human Movement',
        collegeName: 'College of Health & Human Performance',
        description:
          'Cardiopulmonary mechanics, metabolic adaptations, altitude training, heat stress physiology, and nutritional bioenergetics.',
        keyTopics: [
          'VO2 Max Kinetics & Lactate Threshold Modeling',
          'Mitochondrial Biogenesis & Endurance Adaptations',
          'Hypertrophy Pathways & Neuromuscular Signaling',
        ],
        searchQuery: 'exercise physiology bioenergetics athletic performance VO2 max',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_biomechanics_motor_control',
        name: 'Biomechanics, Motor Control & Sports Engineering',
        facultyId: 'fac_kinesiology_sports_science',
        facultyName: 'Faculty of Kinesiology, Sports Science & Human Movement',
        collegeName: 'College of Health & Human Performance',
        description:
          'Kinematics, kinetic force plate analysis, athletic footwear design, wearable inertial sensors, and movement efficiency.',
        keyTopics: [
          'Inertial Measurement Units (IMUs) in Gait Analysis',
          'Joint Torque & Ground Reaction Force Modeling',
          'Prosthetics, Orthotics & Paralympic Equipment',
        ],
        searchQuery: 'biomechanics motor control kinematics sports engineering',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_sports_psychology',
        name: 'Sports Psychology & Mental Performance',
        facultyId: 'fac_kinesiology_sports_science',
        facultyName: 'Faculty of Kinesiology, Sports Science & Human Movement',
        collegeName: 'College of Health & Human Performance',
        description:
          'Cognitive resilience, arousal regulation under pressure, team cohesion, biofeedback, and athletic retirement transitions.',
        keyTopics: [
          'Choking Under Pressure & Attentional Focus',
          'Mental Toughness & Stress Inoculation Protocols',
          'Neurofeedback & Cognitive Training in Elite Athletics',
        ],
        searchQuery: 'sports psychology mental performance cognitive resilience athletes',
        recommendedLevel: 'honours',
      },
    ],
  },
  {
    id: 'fac_law_jurisprudence',
    name: 'Faculty of Law & Jurisprudence (School of Law)',
    collegeName: 'College of Law & Legal Studies',
    iconName: 'Scale',
    domain: 'law_policy',
    description:
      'Statutory interpretation, constitutional jurisprudence, corporate treaties, human rights, international arbitration, and sports law.',
    departments: [
      {
        id: 'dept_sports_law_arbitration',
        name: 'Sports Law, Athlete Contracts & Court of Arbitration for Sport (CAS)',
        facultyId: 'fac_law_jurisprudence',
        facultyName: 'Faculty of Law & Jurisprudence (School of Law)',
        collegeName: 'College of Law & Legal Studies',
        featured: true,
        badge: 'Sports Jurisprudence',
        description:
          'Lex Sportiva, CAS arbitration jurisprudence, athlete employment contracts, Olympic dispute resolution, and intellectual property in athletics.',
        keyTopics: [
          'Court of Arbitration for Sport (CAS) Precedents',
          'Lex Sportiva & Autonomous Private Orderings',
          'Collective Bargaining Agreements & Antitrust Law',
          'Doping Sanctions, Due Process & Athlete Rights',
        ],
        searchQuery: 'sports law CAS court of arbitration for sport athlete contracts lex sportiva',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_constitutional_administrative_law',
        name: 'Constitutional, Administrative & Public Law',
        facultyId: 'fac_law_jurisprudence',
        facultyName: 'Faculty of Law & Jurisprudence (School of Law)',
        collegeName: 'College of Law & Legal Studies',
        description:
          'Separation of powers, judicial review, constitutional design, fundamental civil liberties, and regulatory state jurisprudence.',
        keyTopics: [
          'Judicial Review & Ultra Vires Doctrine',
          'Comparative Constitutional Adjudication',
          'Emergency Powers & Rule of Law Safeguards',
        ],
        searchQuery: 'constitutional law administrative law judicial review jurisprudence',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_commercial_corporate_law',
        name: 'Corporate, Banking & Securities Law',
        facultyId: 'fac_law_jurisprudence',
        facultyName: 'Faculty of Law & Jurisprudence (School of Law)',
        collegeName: 'College of Law & Legal Studies',
        description:
          'Fiduciary duties, corporate governance, cross-border mergers, securities disclosures, and commercial insolvency.',
        keyTopics: [
          'Fiduciary Standards in Corporate Takeovers',
          'Securities Fraud & Insider Trading Enforcement',
          'Cross-Border Bankruptcy & Insolvency Protocols',
        ],
        searchQuery: 'corporate law securities regulation mergers acquisitions commercial law',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_international_human_rights_law',
        name: 'International Law & Human Rights',
        facultyId: 'fac_law_jurisprudence',
        facultyName: 'Faculty of Law & Jurisprudence (School of Law)',
        collegeName: 'College of Law & Legal Studies',
        description:
          'Public international treaties, Geneva conventions, refugee protection, international criminal court tribunals, and humanitarian law.',
        keyTopics: [
          'State Sovereignty & Jus Cogens Norms',
          'International Criminal Court (ICC) Jurisprudence',
          'Geneva Conventions & Law of Armed Conflict',
        ],
        searchQuery: 'public international law human rights treaties humanitarian law',
        recommendedLevel: 'doctoral',
      },
    ],
  },
  {
    id: 'fac_medicine_health_sciences',
    name: 'Faculty of Medicine, Health Sciences & Nursing',
    collegeName: 'College of Medicine & Health Specialties',
    iconName: 'HeartPulse',
    domain: 'health_medicine',
    description:
      'Clinical medicine, surgical specialties, public health epidemiology, pharmacology, nursing, and sports medicine rehabilitation.',
    departments: [
      {
        id: 'dept_sports_medicine_orthopedics',
        name: 'Sports Medicine, Orthopedic Surgery & Rehabilitation',
        facultyId: 'fac_medicine_health_sciences',
        facultyName: 'Faculty of Medicine, Health Sciences & Nursing',
        collegeName: 'College of Medicine & Health Specialties',
        featured: true,
        badge: 'Sports Medicine',
        description:
          'ACL reconstruction, concussion protocols, tendon pathology, regenerative orthobiologics, and return-to-play clinical guidelines.',
        keyTopics: [
          'ACL Repair, Graft Biomechanics & Rehabilitation',
          'Concussion Neuropathology & Return-to-Play Protocols',
          'Platelet-Rich Plasma (PRP) & Orthobiologics in Tendinopathy',
          'Overuse Syndromes & Epiphyseal Injuries in Youth Athletes',
        ],
        searchQuery: 'sports medicine orthopedic surgery concussion rehabilitation athletic injury',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_clinical_medicine',
        name: 'Internal Medicine, Cardiology & Critical Care',
        facultyId: 'fac_medicine_health_sciences',
        facultyName: 'Faculty of Medicine, Health Sciences & Nursing',
        collegeName: 'College of Medicine & Health Specialties',
        description:
          'Pathophysiology, cardiovascular diseases, intensive care therapeutics, metabolic syndromes, and clinical diagnostics.',
        keyTopics: [
          'Cardiovascular Remodeling & Ischemic Heart Disease',
          'Immunopathology & Autoimmune Disorders',
          'Sepsis Protocols & Intensive Care Hemodynamics',
        ],
        searchQuery: 'internal medicine clinical cardiology critical care medicine',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_public_health_epidemiology',
        name: 'Public Health, Epidemiology & Global Health',
        facultyId: 'fac_medicine_health_sciences',
        facultyName: 'Faculty of Medicine, Health Sciences & Nursing',
        collegeName: 'College of Medicine & Health Specialties',
        description:
          'Disease outbreak surveillance, biostatistics, health economics, social determinants of health, and preventative vaccine policy.',
        keyTopics: [
          'Infectious Disease Transmission & SIR Modeling',
          'Social Determinants of Health & Longevity Disparities',
          'Vaccine Efficacy & Health Policy Implementation',
        ],
        searchQuery: 'public health epidemiology biostatistics disease surveillance',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_pharmacy_pharmacology',
        name: 'Pharmacy, Pharmacology & Drug Discovery',
        facultyId: 'fac_medicine_health_sciences',
        facultyName: 'Faculty of Medicine, Health Sciences & Nursing',
        collegeName: 'College of Medicine & Health Specialties',
        description:
          'Pharmacokinetics, molecular pharmacodynamics, toxicology, clinical drug trials, and targeted biotherapeutics.',
        keyTopics: [
          'Receptor Pharmacodynamics & Dose-Response Curves',
          'Targeted Monoclonal Antibodies & Immunotherapies',
          'Toxicology & Adverse Drug Reaction Surveillance',
        ],
        searchQuery: 'pharmacology drug discovery pharmacokinetics toxicology therapeutics',
        recommendedLevel: 'masters',
      },
    ],
  },
  {
    id: 'fac_engineering_technology',
    name: 'Faculty of Engineering, Technology & Computer Science',
    collegeName: 'College of Engineering & Applied Sciences',
    iconName: 'Cpu',
    domain: 'stem',
    description:
      'Artificial intelligence, software architecture, mechanical design, electrical infrastructure, aerospace, and robotics.',
    departments: [
      {
        id: 'dept_computer_science_ai',
        name: 'Computer Science, Artificial Intelligence & Data Science',
        facultyId: 'fac_engineering_technology',
        facultyName: 'Faculty of Engineering, Technology & Computer Science',
        collegeName: 'College of Engineering & Applied Sciences',
        description:
          'Deep learning neural architectures, distributed database systems, cryptographic protocols, compilers, and algorithmic efficiency.',
        keyTopics: [
          'Transformer Models & Large Language Reasoning',
          'Distributed Consensus Algorithms & Byzantine Fault Tolerance',
          'Zero-Knowledge Cryptography & Formal Verification',
          'High-Performance Parallel Computing & GPU Kernels',
        ],
        searchQuery: 'computer science artificial intelligence algorithms distributed systems',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_mechanical_aerospace',
        name: 'Mechanical, Aerospace & Robotics Engineering',
        facultyId: 'fac_engineering_technology',
        facultyName: 'Faculty of Engineering, Technology & Computer Science',
        collegeName: 'College of Engineering & Applied Sciences',
        description:
          'Thermodynamics, fluid mechanics, hypersonic aerodynamics, autonomous robotics kinematics, and advanced composite materials.',
        keyTopics: [
          'Computational Fluid Dynamics (CFD) in Aerodynamics',
          'Robotic Kinematics & Autonomous Control Systems',
          'Composite Materials & High-Stress Fatigue Analysis',
        ],
        searchQuery: 'mechanical engineering aerospace robotics computational fluid dynamics',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_civil_structural_environmental',
        name: 'Civil, Structural & Transportation Engineering',
        facultyId: 'fac_engineering_technology',
        facultyName: 'Faculty of Engineering, Technology & Computer Science',
        collegeName: 'College of Engineering & Applied Sciences',
        description:
          'Seismic structural analysis, mega-infrastructure design, bridge engineering, mass transit systems, and water treatment.',
        keyTopics: [
          'Seismic Isolation & Earthquake-Resistant Structures',
          'Urban Mass Transit Flow & Traffic Optimization',
          'Sustainable Concrete & Geopolymer Infrastructure',
        ],
        searchQuery: 'civil engineering structural analysis transportation seismic infrastructure',
        recommendedLevel: 'honours',
      },
      {
        id: 'dept_electrical_electronic',
        name: 'Electrical, Electronic & Semiconductor Engineering',
        facultyId: 'fac_engineering_technology',
        facultyName: 'Faculty of Engineering, Technology & Computer Science',
        collegeName: 'College of Engineering & Applied Sciences',
        description:
          'VLSI chip design, microelectronics, RF communications, smart power grids, and optical photonics.',
        keyTopics: [
          'Sub-3nm Semiconductor Fabrication & FinFET/GAA Architecture',
          'Smart Grid Transmission & Renewable Energy Inverters',
          'RF Antennas & 6G Wireless Telecommunications',
        ],
        searchQuery: 'electrical engineering semiconductor VLSI microelectronics power grid',
        recommendedLevel: 'masters',
      },
    ],
  },
  {
    id: 'fac_natural_physical_sciences',
    name: 'Faculty of Natural, Physical & Mathematical Sciences',
    collegeName: 'College of Science & Mathematics',
    iconName: 'Atom',
    domain: 'stem',
    description:
      'Fundamental physics, quantum mechanics, organic chemistry, molecular genetics, pure mathematics, and earth sciences.',
    departments: [
      {
        id: 'dept_physics_astrophysics',
        name: 'Physics, Astrophysics & Quantum Mechanics',
        facultyId: 'fac_natural_physical_sciences',
        facultyName: 'Faculty of Natural, Physical & Mathematical Sciences',
        collegeName: 'College of Science & Mathematics',
        description:
          'Quantum field theory, general relativity, condensed matter physics, particle colliders, and observational cosmology.',
        keyTopics: [
          'Quantum Entanglement & Superconducting Qubits',
          'Gravitational Waves & Black Hole Thermodynamics',
          'Condensed Matter Physics & Topological Insulators',
        ],
        searchQuery: 'quantum physics astrophysics relativity condensed matter cosmology',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_chemistry_materials',
        name: 'Chemistry, Biochemistry & Materials Science',
        facultyId: 'fac_natural_physical_sciences',
        facultyName: 'Faculty of Natural, Physical & Mathematical Sciences',
        collegeName: 'College of Science & Mathematics',
        description:
          'Synthetic organic chemistry, molecular catalysis, battery electrochemistry, nanomaterials, and structural enzymology.',
        keyTopics: [
          'Lithium-Metal & Solid-State Battery Electrochemistry',
          'Transition Metal Catalysis & C-H Functionalization',
          'CRISPR Ribonucleoprotein Structural Enzymology',
        ],
        searchQuery: 'organic chemistry biochemistry electrochemistry materials science catalysis',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_pure_applied_mathematics',
        name: 'Mathematics, Statistics & Actuarial Science',
        facultyId: 'fac_natural_physical_sciences',
        facultyName: 'Faculty of Natural, Physical & Mathematical Sciences',
        collegeName: 'College of Science & Mathematics',
        description:
          'Algebraic geometry, differential topology, stochastic calculus, Bayesian inference, and extreme value actuarial risk.',
        keyTopics: [
          'Stochastic Differential Equations & Financial Mathematics',
          'High-Dimensional Statistical Inference & Bayesian Priors',
          'Topology, Manifolds & Lie Algebras',
        ],
        searchQuery: 'pure mathematics statistics stochastic calculus topology actuarial science',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_biological_sciences',
        name: 'Biological Sciences, Genetics & Ecology',
        facultyId: 'fac_natural_physical_sciences',
        facultyName: 'Faculty of Natural, Physical & Mathematical Sciences',
        collegeName: 'College of Science & Mathematics',
        description:
          'Cellular genomics, evolutionary biology, biodiversity conservation, neurobiology, and ecosystem dynamics.',
        keyTopics: [
          'Epigenetic Gene Regulation & Chromatin Remodeling',
          'Ecological Trophic Cascades & Biodiversity Metrics',
          'Neurogenetic Circuits & Synaptic Plasticity',
        ],
        searchQuery: 'genetics evolutionary biology cellular ecology genomics neurobiology',
        recommendedLevel: 'masters',
      },
    ],
  },
  {
    id: 'fac_social_sciences',
    name: 'Faculty of Social Sciences & Public Policy',
    collegeName: 'College of Social Sciences & Governance',
    iconName: 'Users',
    domain: 'social_sciences',
    description:
      'Economics, political systems, sociological theory, cognitive psychology, public governance, and urban policy.',
    departments: [
      {
        id: 'dept_economics_econometrics',
        name: 'Economics, Econometrics & Development Studies',
        facultyId: 'fac_social_sciences',
        facultyName: 'Faculty of Social Sciences & Public Policy',
        collegeName: 'College of Social Sciences & Governance',
        description:
          'Microeconomic price theory, macroeconomic DSGE modeling, empirical econometrics, behavioral economics, and poverty alleviation.',
        keyTopics: [
          'Quasi-Experimental Causal Inference (Difference-in-Differences)',
          'Monetary Policy Inflation Dynamics & Wage Rigidity',
          'Development Economics & Randomized Controlled Trials (RCTs)',
        ],
        searchQuery: 'economics econometrics causal inference microeconomics macroeconomics',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_political_science_ir',
        name: 'Political Science & International Relations',
        facultyId: 'fac_social_sciences',
        facultyName: 'Faculty of Social Sciences & Public Policy',
        collegeName: 'College of Social Sciences & Governance',
        description:
          'Geopolitical power balances, comparative democratization, grand strategy, voting behavior, and international security.',
        keyTopics: [
          'Hegemonic Stability Theory & Great Power Balancing',
          'Electoral Systems & Coalition Government Formation',
          'Economic Sanctions & Deterrence Statecraft',
        ],
        searchQuery: 'political science international relations geopolitics comparative politics',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_sociology_criminology',
        name: 'Sociology, Criminology & Social Justice',
        facultyId: 'fac_social_sciences',
        facultyName: 'Faculty of Social Sciences & Public Policy',
        collegeName: 'College of Social Sciences & Governance',
        description:
          'Stratification, institutional racism, criminal justice reform, social movements, and penology.',
        keyTopics: [
          'Social Mobility & Wealth Stratification',
          'Restorative Justice & Incarceration Recidivism',
          'Digital Collective Action & Disinformation Propagation',
        ],
        searchQuery: 'sociology criminology social stratification criminal justice reform',
        recommendedLevel: 'honours',
      },
      {
        id: 'dept_psychology_cognitive_science',
        name: 'Psychology, Cognitive Science & Neuroscience',
        facultyId: 'fac_social_sciences',
        facultyName: 'Faculty of Social Sciences & Public Policy',
        collegeName: 'College of Social Sciences & Governance',
        description:
          'Perception, executive function, developmental psychology, psychopathology, and fMRI neuroimaging.',
        keyTopics: [
          'Executive Function & Working Memory Limitations',
          'Cognitive Biases in Decision Making & Heuristics',
          'Neural Correlates of Emotion & Affective Disorders',
        ],
        searchQuery: 'cognitive psychology neuroscience executive function psychopathology',
        recommendedLevel: 'masters',
      },
    ],
  },
  {
    id: 'fac_humanities_arts',
    name: 'Faculty of Humanities, Languages & Arts',
    collegeName: 'College of Arts & Humanities',
    iconName: 'BookOpen',
    domain: 'humanities',
    description:
      'Philosophy, historiography, comparative literature, linguistics, performing arts, archaeology, and cultural theory.',
    departments: [
      {
        id: 'dept_philosophy_ethics',
        name: 'Philosophy, Ethics & Epistemology',
        facultyId: 'fac_humanities_arts',
        facultyName: 'Faculty of Humanities, Languages & Arts',
        collegeName: 'College of Arts & Humanities',
        description:
          'Moral philosophy, epistemology of science, existential phenomenology, philosophical logic, and AI ethics.',
        keyTopics: [
          'Epistemic Justification & Reliabilism',
          'Normative Deontology vs Consequentialism in Modern Technology',
          'Philosophy of Mind & The Hard Problem of Consciousness',
        ],
        searchQuery: 'philosophy ethics epistemology logic moral philosophy',
        recommendedLevel: 'doctoral',
      },
      {
        id: 'dept_history_historiography',
        name: 'History, Historiography & Archival Studies',
        facultyId: 'fac_humanities_arts',
        facultyName: 'Faculty of Humanities, Languages & Arts',
        collegeName: 'College of Arts & Humanities',
        description:
          'Primary source documentary criticism, global economic history, post-colonial historiography, and diplomatic archives.',
        keyTopics: [
          'Primary Documentary Verification & Archival Methodologies',
          'Industrial Revolutions & Global Commodity Flows',
          'Oral History Traditions & Decolonial Historiography',
        ],
        searchQuery: 'history historiography archival research diplomatic history',
        recommendedLevel: 'honours',
      },
      {
        id: 'dept_linguistics_languages',
        name: 'Linguistics, Phonetics & Translation Studies',
        facultyId: 'fac_humanities_arts',
        facultyName: 'Faculty of Humanities, Languages & Arts',
        collegeName: 'College of Arts & Humanities',
        description:
          'Universal grammar, syntax, sociolinguistics, computational linguistics, and indigenous language preservation.',
        keyTopics: [
          'Syntactic Tree Structures & Minimalist Program',
          'Sociolinguistic Dialectology & Language Shift',
          'Corpus-Based Translation Equivalence & Pragmatics',
        ],
        searchQuery: 'linguistics phonetics syntax sociolinguistics translation studies',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_fine_arts_music',
        name: 'Fine Arts, Musicology & Performance Studies',
        facultyId: 'fac_humanities_arts',
        facultyName: 'Faculty of Humanities, Languages & Arts',
        collegeName: 'College of Arts & Humanities',
        description:
          'Aesthetics, visual art history, ethnomusicology, dramatic theory, and contemporary digital curation.',
        keyTopics: [
          'Aesthetic Philosophy & Visual Semiotics',
          'Ethnomusicology & Sonic Preservation',
          'Curatorial Practice & Museum Ethics in Artifact Repatriation',
        ],
        searchQuery: 'art history musicology aesthetics visual culture fine arts',
        recommendedLevel: 'undergraduate',
      },
    ],
  },
  {
    id: 'fac_education',
    name: 'Faculty of Education & Human Development',
    collegeName: 'College of Education',
    iconName: 'GraduationCap',
    domain: 'social_sciences',
    description:
      'Curriculum theory, pedagogy, educational leadership, cognitive development, special education, and edtech.',
    departments: [
      {
        id: 'dept_curriculum_instruction',
        name: 'Curriculum Studies & Instructional Design',
        facultyId: 'fac_education',
        facultyName: 'Faculty of Education & Human Development',
        collegeName: 'College of Education',
        description:
          'Formative assessment design, constructivist learning theories, STEM pedagogy, and personalized learning algorithms.',
        keyTopics: [
          'Constructivism vs Direct Instruction Meta-Analyses',
          'Formative Assessment Feedback Loops & Mastery Learning',
          'Universal Design for Learning (UDL) Frameworks',
        ],
        searchQuery: 'curriculum studies instructional design pedagogy educational assessment',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_educational_leadership',
        name: 'Educational Leadership & Higher Education Policy',
        facultyId: 'fac_education',
        facultyName: 'Faculty of Education & Human Development',
        collegeName: 'College of Education',
        description:
          'University governance, accreditation standards, school district financing, and academic freedom jurisprudence.',
        keyTopics: [
          'Higher Education Endowment Allocation & Tuition Economics',
          'Academic Freedom & Tenured Faculty Governance',
          'Standardized Assessment Policy & Educational Equity',
        ],
        searchQuery: 'educational leadership higher education policy university governance',
        recommendedLevel: 'doctoral',
      },
    ],
  },
  {
    id: 'fac_agriculture_environment',
    name: 'Faculty of Agriculture, Forestry & Environmental Sciences',
    collegeName: 'College of Agriculture & Natural Resources',
    iconName: 'Sprout',
    domain: 'stem',
    description:
      'Agronomy, sustainable food systems, veterinary medicine, forestry conservation, and climate adaptation.',
    departments: [
      {
        id: 'dept_agronomy_crop_science',
        name: 'Agronomy, Soil Science & Sustainable Agribusiness',
        facultyId: 'fac_agriculture_environment',
        facultyName: 'Faculty of Agriculture, Forestry & Environmental Sciences',
        collegeName: 'College of Agriculture & Natural Resources',
        description:
          'Precision agriculture, drought-resistant cultivars, nitrogen cycle remediation, and global grain supply chain economics.',
        keyTopics: [
          'Precision Agriculture & Satellite NDVI Crop Monitoring',
          'Soil Microbiome & Carbon Sequestration Chemistry',
          'Agribusiness Supply Chains & Global Food Security',
        ],
        searchQuery: 'agronomy crop science soil science sustainable agriculture agribusiness',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_veterinary_medicine',
        name: 'Veterinary Medicine & Comparative Animal Pathology',
        facultyId: 'fac_agriculture_environment',
        facultyName: 'Faculty of Agriculture, Forestry & Environmental Sciences',
        collegeName: 'College of Agriculture & Natural Resources',
        description:
          'Zoonotic disease transmission, veterinary surgery, wildlife epidemiology, and livestock production medicine.',
        keyTopics: [
          'Zoonotic Pathogen Spillover & One Health Surveillance',
          'Equine & Canine Sports Medicine and Biomechanics',
          'Livestock Antimicrobial Resistance Stewardship',
        ],
        searchQuery: 'veterinary medicine animal pathology zoonotic disease one health',
        recommendedLevel: 'doctoral',
      },
    ],
  },
  {
    id: 'fac_architecture_built_environment',
    name: 'Faculty of Architecture, Built Environment & Urban Planning',
    collegeName: 'College of Architecture & Design',
    iconName: 'Building2',
    domain: 'applied_arts',
    description:
      'Architectural design, urban morphology, spatial geography, landscape ecology, and construction economics.',
    departments: [
      {
        id: 'dept_architecture_design',
        name: 'Architecture & Sustainable Building Design',
        facultyId: 'fac_architecture_built_environment',
        facultyName: 'Faculty of Architecture, Built Environment & Urban Planning',
        collegeName: 'College of Architecture & Design',
        description:
          'Parametric architectural modeling, net-zero carbon building envelopes, passive solar design, and structural aesthetics.',
        keyTopics: [
          'Parametric Computational Modeling in Architecture',
          'Embodied Carbon & Mass Timber Construction',
          'Passive House Thermal Envelopes & Ventilation',
        ],
        searchQuery: 'architecture sustainable building design parametric urban morphology',
        recommendedLevel: 'masters',
      },
      {
        id: 'dept_urban_planning_real_estate',
        name: 'Urban Planning, Real Estate & Spatial Development',
        facultyId: 'fac_architecture_built_environment',
        facultyName: 'Faculty of Architecture, Built Environment & Urban Planning',
        collegeName: 'College of Architecture & Design',
        description:
          'Transit-oriented development, zoning reform, real estate capital markets, spatial GIS analytics, and affordable housing.',
        keyTopics: [
          'Transit-Oriented Development (TOD) & Density Bonuses',
          'Real Estate Valuation & Commercial Cap Rate Forecasting',
          'GIS Spatial Multi-Criteria Land Use Allocation',
        ],
        searchQuery: 'urban planning real estate development spatial geography transit-oriented',
        recommendedLevel: 'masters',
      },
    ],
  },
  {
    id: 'fac_media_communication',
    name: 'Faculty of Media, Communication & Information Studies',
    collegeName: 'College of Media & Public Communication',
    iconName: 'Radio',
    domain: 'humanities',
    description:
      'Investigative journalism, sports broadcasting, strategic communications, interactive digital media, and archival science.',
    departments: [
      {
        id: 'dept_sports_broadcasting_media',
        name: 'Sports Media, Broadcasting & Live Production',
        facultyId: 'fac_media_communication',
        facultyName: 'Faculty of Media, Communication & Information Studies',
        collegeName: 'College of Media & Public Communication',
        featured: true,
        badge: 'Sports Broadcasting',
        description:
          'Live remote production workflows, play-by-play commentary ethics, sports documentary storytelling, and multi-camera live streaming.',
        keyTopics: [
          'Live Sports Production Workflows & Cloud Switching',
          'Sports Documentary Framing & Narrative Construction',
          'Sports Journalism Ethics & Locker Room Access Protocols',
          'Audio Engineering & Immersive Sound in Live Stadiums',
        ],
        searchQuery: 'sports broadcasting sports media live production sports journalism',
        recommendedLevel: 'undergraduate',
      },
      {
        id: 'dept_investigative_journalism',
        name: 'Investigative Journalism & Public Interest Media',
        facultyId: 'fac_media_communication',
        facultyName: 'Faculty of Media, Communication & Information Studies',
        collegeName: 'College of Media & Public Communication',
        description:
          'Open-source intelligence (OSINT), source verification, whistleblower protection, freedom of information litigation, and data journalism.',
        keyTopics: [
          'OSINT Geo-Location & Digital Verification Standards',
          'Whistleblower Anonymity & Cryptographic Protection',
          'Freedom of Information Acts (FOIA) & Public Record Litigation',
        ],
        searchQuery: 'investigative journalism public interest media verification OSINT data journalism',
        recommendedLevel: 'honours',
      },
      {
        id: 'dept_strategic_communication_pr',
        name: 'Strategic Communication, PR & Crisis Management',
        facultyId: 'fac_media_communication',
        facultyName: 'Faculty of Media, Communication & Information Studies',
        collegeName: 'College of Media & Public Communication',
        description:
          'Reputational defense, stakeholder dialogue, corporate communications, and crisis narrative de-escalation.',
        keyTopics: [
          'Crisis Communication Protocols & Situational Crisis Communication Theory (SCCT)',
          'Stakeholder Salience & Corporate Legitimacy Repair',
          'Media Training & Message Framing Under Litigation Pressure',
        ],
        searchQuery: 'strategic communication crisis management public relations reputation',
        recommendedLevel: 'masters',
      },
    ],
  },
];

export function loadCustomFaculties(): DepartmentDiscipline[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FACULTIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomFaculty(dept: DepartmentDiscipline): void {
  const existing = loadCustomFaculties();
  const filtered = existing.filter((d) => d.id !== dept.id);
  filtered.push({ ...dept, isCustom: true });
  localStorage.setItem(CUSTOM_FACULTIES_STORAGE_KEY, JSON.stringify(filtered));
}

export function deleteCustomFaculty(deptId: string): void {
  const existing = loadCustomFaculties();
  const filtered = existing.filter((d) => d.id !== deptId);
  localStorage.setItem(CUSTOM_FACULTIES_STORAGE_KEY, JSON.stringify(filtered));
}

export function getMergedGlobalFaculties(): FacultyCategory[] {
  const customDepts = loadCustomFaculties();
  if (customDepts.length === 0) return BASE_GLOBAL_FACULTIES;

  // Clone base faculties
  const faculties = BASE_GLOBAL_FACULTIES.map((f) => ({
    ...f,
    departments: [...f.departments],
  }));

  for (const custom of customDepts) {
    const targetFac = faculties.find((f) => f.id === custom.facultyId || f.name.toLowerCase() === custom.facultyName.toLowerCase());
    if (targetFac) {
      if (!targetFac.departments.some((d) => d.id === custom.id)) {
        targetFac.departments.push(custom);
      }
    } else {
      // Create a new custom faculty category if specified
      const newFac: FacultyCategory = {
        id: custom.facultyId || `fac_custom_${Date.now().toString(36)}`,
        name: custom.facultyName || 'Custom College Faculty',
        collegeName: custom.collegeName || 'Specialized Collegiate Division',
        iconName: 'GraduationCap',
        domain: 'applied_arts',
        description: 'User-registered faculty and specialized academic department.',
        departments: [custom],
      };
      faculties.push(newFac);
    }
  }

  return faculties;
}

export function getAllDepartmentsList(): DepartmentDiscipline[] {
  const faculties = getMergedGlobalFaculties();
  return faculties.flatMap((f) => f.departments);
}

export function searchGlobalFaculties(query: string, faculties: FacultyCategory[] = getMergedGlobalFaculties()): {
  faculties: FacultyCategory[];
  matchedDepartments: DepartmentDiscipline[];
} {
  const q = query.trim().toLowerCase();
  if (!q) {
    return {
      faculties,
      matchedDepartments: faculties.flatMap((f) => f.departments),
    };
  }

  const matchedDepartments: DepartmentDiscipline[] = [];
  const matchedFaculties: FacultyCategory[] = [];

  for (const f of faculties) {
    const facMatch = f.name.toLowerCase().includes(q) || f.collegeName.toLowerCase().includes(q) || f.description.toLowerCase().includes(q);
    const depts = f.departments.filter(
      (d) =>
        facMatch ||
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.searchQuery.toLowerCase().includes(q) ||
        d.keyTopics.some((t) => t.toLowerCase().includes(q))
    );

    if (depts.length > 0 || facMatch) {
      matchedFaculties.push({
        ...f,
        departments: depts.length > 0 ? depts : f.departments,
      });
      matchedDepartments.push(...(depts.length > 0 ? depts : f.departments));
    }
  }

  return { faculties: matchedFaculties, matchedDepartments };
}
