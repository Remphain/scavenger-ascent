import type { StudyLevelKey } from './educationAcademy.ts';

export type SadcRegion =
  | 'Southern'
  | 'Eastern & Great Lakes'
  | 'Indian Ocean Islands'
  | 'Central';

export type SadcSubjectCategory =
  | 'Core'
  | 'Language'
  | 'STEM'
  | 'Humanities'
  | 'Commerce'
  | 'Technical / Practical'
  | 'Life & Heritage';

export interface SadcSubjectEntry {
  name: string;
  category: SadcSubjectCategory;
  description: string;
}

export type SadcGradeKey =
  | 'grade_r'
  | 'grade_1'
  | 'grade_2'
  | 'grade_3'
  | 'grade_4'
  | 'grade_5'
  | 'grade_6'
  | 'grade_7'
  | 'grade_8'
  | 'grade_9'
  | 'grade_10'
  | 'grade_11'
  | 'grade_12';

export type SchoolPhaseKey = 'grade_1_3' | 'grade_4_6' | 'grade_7_9' | 'grade_10_12';

export interface SadcCountryCurriculum {
  code: string;
  name: string;
  region: SadcRegion;
  curriculumFramework: string;
  examBody: string;
  instructionLanguages: string;
  exitQualification: string;
  phaseLabels: Record<SchoolPhaseKey, string>;
  gradeLabels?: Record<SadcGradeKey, string>;
  gradeHours?: Record<SadcGradeKey, number>;
  subjectsByGrade?: Record<SadcGradeKey, SadcSubjectEntry[]>;
  phaseSubtitles: Record<SchoolPhaseKey, string>;
  subjectsByPhase: Record<SchoolPhaseKey, SadcSubjectEntry[]>;
}

export const ALL_SADC_GRADES: SadcGradeKey[] = [
  'grade_r',
  'grade_1',
  'grade_2',
  'grade_3',
  'grade_4',
  'grade_5',
  'grade_6',
  'grade_7',
  'grade_8',
  'grade_9',
  'grade_10',
  'grade_11',
  'grade_12',
];

export const PHASE_TO_GRADES: Record<SchoolPhaseKey, SadcGradeKey[]> = {
  grade_1_3: ['grade_1', 'grade_2', 'grade_3'],
  grade_4_6: ['grade_4', 'grade_5', 'grade_6'],
  grade_7_9: ['grade_7', 'grade_8', 'grade_9'],
  grade_10_12: ['grade_10', 'grade_11', 'grade_12'],
};

export function getCountryPhaseGrades(countryCode: string, phase: SchoolPhaseKey): SadcGradeKey[] {
  if (countryCode === 'ZA' && phase === 'grade_1_3') {
    return ['grade_r', 'grade_1', 'grade_2', 'grade_3'];
  }
  return PHASE_TO_GRADES[phase];
}

export const GRADE_TO_PHASE: Record<SadcGradeKey, SchoolPhaseKey> = {
  grade_r: 'grade_1_3',
  grade_1: 'grade_1_3',
  grade_2: 'grade_1_3',
  grade_3: 'grade_1_3',
  grade_4: 'grade_4_6',
  grade_5: 'grade_4_6',
  grade_6: 'grade_4_6',
  grade_7: 'grade_7_9',
  grade_8: 'grade_7_9',
  grade_9: 'grade_7_9',
  grade_10: 'grade_10_12',
  grade_11: 'grade_10_12',
  grade_12: 'grade_10_12',
};

export function isSadcGradeKey(key: string): key is SadcGradeKey {
  return key in GRADE_TO_PHASE;
}

export function getGradeNumber(key: string): number | null {
  if (key === 'grade_r') return 0;
  const m = /^grade_(\d{1,2})$/.exec(key);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 12 ? n : null;
}

export function getGradeDisplayLabel(country: SadcCountryCurriculum, grade: SadcGradeKey): string {
  if (country.gradeLabels?.[grade]) return country.gradeLabels[grade];
  if (grade === 'grade_r') return 'Grade R';
  return `Grade ${getGradeNumber(grade) ?? ''}`.trim();
}

export interface AnnualSubjectHours {
  annualHours: number;
  weeklyHours: number;
  weeksPerYear: number;
  termHours: number;
}

export function getAnnualSubjectHours(
  gradeOrPhase: SadcGradeKey | SchoolPhaseKey,
  subject: Pick<SadcSubjectEntry, 'name' | 'category'>,
  countryCode?: string
): AnnualSubjectHours {
  const weeksPerYear = countryCode === 'ZA' ? 40 : 40;
  const gNum = getGradeNumber(gradeOrPhase) ?? (
    gradeOrPhase === 'grade_1_3' ? 2 :
    gradeOrPhase === 'grade_4_6' ? 5 :
    gradeOrPhase === 'grade_7_9' ? 8 : 11
  );
  const lower = subject.name.toLowerCase();
  const isAdditionalLang =
    !lower.includes('home language') &&
    !lower.includes('first language') &&
    (lower.includes('additional') ||
      lower.includes('second') ||
      lower.includes('foreign') ||
      lower.includes('fal'));
  const isHomeLang =
    !isAdditionalLang &&
    (subject.category === 'Language' ||
      lower.includes('home language') ||
      lower.includes('first language') ||
      lower.includes('mother tongue') ||
      lower.includes('english') ||
      lower.includes('português') ||
      lower.includes('français') ||
      lower.includes('kiswahili'));
  const isMaths = lower.includes('math') || lower.includes('matem') || lower.includes('calcul');
  const isLife =
    subject.category === 'Life & Heritage' ||
    lower.includes('life orientation') ||
    lower.includes('life skills') ||
    lower.includes('civic');

  let annualHours: number;
  if (gNum <= 3) {
    if (gNum === 0) {
      if (isHomeLang) annualHours = 400;
      else if (isMaths) annualHours = 280;
      else if (isLife) annualHours = 240;
      else annualHours = 120;
    } else if (isHomeLang) annualHours = gNum === 3 ? 320 : 280;
    else if (isAdditionalLang) annualHours = gNum === 1 ? 80 : gNum === 2 ? 100 : 120;
    else if (isMaths) annualHours = 280;
    else if (isLife) annualHours = gNum === 3 ? 280 : 240;
    else annualHours = 120;
  } else if (gNum <= 6) {
    if (isHomeLang) annualHours = 240;
    else if (isAdditionalLang) annualHours = 200;
    else if (isMaths) annualHours = 240;
    else if (subject.category === 'STEM') annualHours = 140;
    else if (subject.category === 'Humanities') annualHours = 120;
    else if (isLife) annualHours = 160;
    else annualHours = 120;
  } else if (gNum <= 9) {
    if (isHomeLang) annualHours = 200;
    else if (isAdditionalLang) annualHours = 160;
    else if (isMaths) annualHours = 180;
    else if (subject.category === 'STEM') annualHours = 120;
    else if (subject.category === 'Humanities') annualHours = 120;
    else if (subject.category === 'Commerce') annualHours = 80;
    else if (subject.category === 'Technical / Practical') annualHours = 80;
    else if (isLife) annualHours = 80;
    else annualHours = 100;
  } else {
    // Grades 10–12 (FET / Senior Secondary / Exit Exam cycle)
    if (isLife) annualHours = 80;
    else if (gNum === 12) annualHours = 160;
    else annualHours = 180;
  }

  return {
    annualHours,
    weeklyHours: Math.round((annualHours / weeksPerYear) * 10) / 10,
    weeksPerYear,
    termHours: annualHours / 4,
  };
}

export function getGradeTotalAnnualHours(
  grade: SadcGradeKey,
  subjects: SadcSubjectEntry[],
  countryCode?: string
): number {
  return subjects.reduce(
    (sum, subj) => sum + getAnnualSubjectHours(grade, subj, countryCode).annualHours,
    0
  );
}

export const SADC_COUNTRY_STORAGE_KEY = 'scav_selected_sadc_country_v1';

const s = (name: string, category: SadcSubjectCategory, description: string): SadcSubjectEntry => ({
  name,
  category,
  description,
});

export const SADC_COUNTRIES: SadcCountryCurriculum[] = [
  {
    code: 'ZA',
    name: 'South Africa',
    region: 'Southern',
    curriculumFramework: 'CAPS · DBE National Curriculum Statement',
    examBody: 'DBE / IEB / Umalusi',
    instructionLanguages: '12 Official Languages (incl. South African Sign Language) · English / Afrikaans',
    exitQualification: 'National Senior Certificate (NSC / Matric)',
    phaseLabels: {
      grade_1_3: 'Foundation Phase (Grades R–3)',
      grade_4_6: 'Intermediate Phase (Grades 4–6)',
      grade_7_9: 'Senior Phase (Grades 7–9)',
      grade_10_12: 'FET Phase (Grades 10–12 · Matric)',
    },
    phaseSubtitles: {
      grade_1_3: 'Home Language, First Additional Language (Gr 1–3), Mathematics & Life Skills',
      grade_4_6: 'Home/FAL/SAL Languages, Mathematics, NS & Tech, Social Sciences & Life Skills',
      grade_7_9: 'Languages (HL/FAL/SAL), Mathematics, NS, SS, EMS, Technology, Creative Arts & LO',
      grade_10_12: 'NSC Matric subjects across Languages (HL/FAL/SAL) & all CAPS elective streams',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Home Language (12 Official Languages incl. SASL)', 'Language', 'Emergent literacy, phonics, shared reading, handwriting/signing, listening and speaking in the learner’s home language.'),
        s('First Additional Language (12 Official Languages)', 'Language', 'Introduced formally from Grade 1: everyday oral vocabulary, phonics transfer, shared reading, and simple sentence writing.'),
        s('Mathematics', 'Core', 'Number sense, patterns, basic operations, space & shape, measurement, and data handling.'),
        s('Life Skills', 'Life & Heritage', 'Beginning knowledge, personal & social wellbeing, creative arts, and physical education.'),
      ],
      grade_4_6: [
        s('Home Language (12 Official Languages)', 'Language', 'Structured reading comprehension, narrative & transactional writing, grammar, and oral presentations.'),
        s('First Additional Language (12 Official Languages)', 'Language', 'Functional reading, guided writing, vocabulary growth, and language conventions.'),
        s('Second Additional Language (Optional Enrichment)', 'Language', 'Oral fluency, greetings, short dialogues, and introductory literacy in a second additional SA language.'),
        s('Mathematics', 'Core', 'Fractions, decimals, multiplication/division, 2D/3D shapes, perimeter, area, and graphs.'),
        s('Natural Sciences and Technology', 'STEM', 'Life & living, matter & materials, energy & change, planet Earth, and simple design tasks.'),
        s('Social Sciences (History & Geography)', 'Humanities', 'Map skills, South African history, leadership, trade routes, and physical landscapes.'),
        s('Life Skills', 'Life & Heritage', 'Personal wellbeing, citizenship, visual/performing arts, and physical fitness.'),
      ],
      grade_7_9: [
        s('Home Language (12 Official Languages)', 'Language', 'Literary analysis, extended writing, rhetoric, grammar structures, and prepared speeches.'),
        s('First Additional Language (12 Official Languages)', 'Language', 'Comprehension, summary, transactional writing, literature, and language in context.'),
        s('Second Additional Language (Optional)', 'Language', 'Conversational fluency, functional reading, and cultural comprehension in an additional official language.'),
        s('Mathematics', 'Core', 'Integers, algebraic expressions, linear equations, geometry, ratios, and probability.'),
        s('Natural Sciences', 'STEM', 'Atoms & reactions, ecosystems, electricity, forces, and the solar system.'),
        s('Social Sciences (History & Geography)', 'Humanities', 'Industrialisation, apartheid & democracy, resource use, climate, and development.'),
        s('Economic and Management Sciences (EMS)', 'Commerce', 'Accounting fundamentals, entrepreneurship, financial literacy, and basic economics.'),
        s('Technology', 'Technical / Practical', 'Structures, mechanical systems, electrical circuits, and design-process prototyping.'),
        s('Creative Arts', 'Humanities', 'Drama, music, dance, and visual arts theory and studio practice.'),
        s('Life Orientation', 'Life & Heritage', 'Study skills, career choices, constitutional rights, health, and physical education.'),
      ],
      grade_10_12: [
        s('Home Language (12 Official Languages)', 'Language', 'Compulsory NSC language: poetry, novel/drama, critical language awareness, essay & transactional writing.'),
        s('First Additional Language (12 Official Languages)', 'Language', 'Compulsory NSC second language: comprehension, summary, literature, and language editing.'),
        s('Second Additional Language (NSC Elective)', 'Language', 'Optional third language developing communicative fluency, reading comprehension, and literature appreciation.'),
        s('Mathematics', 'STEM', 'Functions, trigonometry, calculus, Euclidean & analytical geometry, and probability.'),
        s('Mathematical Literacy', 'Core', 'Applied personal finance, taxation, measurement, maps, and real-world data reasoning.'),
        s('Technical Mathematics', 'STEM', 'Applied algebra, trigonometry, calculus, and engineering geometry for technical schools.'),
        s('Physical Sciences', 'STEM', 'Mechanics, waves, electricity, magnetism, chemical equilibrium, and organic chemistry.'),
        s('Technical Sciences', 'STEM', 'Applied mechanics, electricity, heat, materials, and industrial chemistry for technical pathways.'),
        s('Life Sciences', 'STEM', 'DNA & genetics, human physiology, evolution, homeostasis, and environmental studies.'),
        s('Marine Sciences', 'STEM', 'Oceanography, marine biology, coastal ecology, and human impacts on South African oceans.'),
        s('Accounting', 'Commerce', 'Financial statements, VAT, cash-flow, inventory valuation, companies, and auditing ethics.'),
        s('Business Studies', 'Commerce', 'Business environments, corporate social responsibility, governance, and marketing.'),
        s('Economics', 'Commerce', 'Macroeconomics, microeconomics, inflation, fiscal/monetary policy, and international trade.'),
        s('History', 'Humanities', 'Cold War, Civil Rights, South African resistance, democracy, and source evaluation.'),
        s('Geography', 'Humanities', 'Climatology, geomorphology, settlement, GIS, and South African economic geography.'),
        s('Religion Studies', 'Humanities', 'Comparative world & African religions, sacred texts, ethics, and interfaith dialogue.'),
        s('Computer Applications Technology (CAT) / IT', 'STEM', 'Spreadsheets, databases, digital citizenship, algorithms, and software development.'),
        s('Engineering Graphics and Design (EGD)', 'Technical / Practical', 'Orthographic projection, civil/mechanical CAD drawings, and architectural design.'),
        s('Civil / Electrical / Mechanical Technology', 'Technical / Practical', 'Applied engineering systems, workshop safety, diagnostics, and technical construction.'),
        s('Tourism', 'Commerce', 'SADC destinations, hospitality, foreign exchange, sustainable tourism, and itineraries.'),
        s('Hospitality Studies & Consumer Studies', 'Technical / Practical', 'Nutrition, food production, consumer rights, hospitality operations, and entrepreneurship.'),
        s('Agricultural Sciences / Management / Tech', 'Technical / Practical', 'Soil science, animal nutrition, genetics, agribusiness, and sustainable farming.'),
        s('Creative Arts (Visual Arts / Music / Drama / Dance / Design)', 'Humanities', 'Practical studio performance, art history, theory, composition, and design process.'),
        s('Life Orientation', 'Life & Heritage', 'Compulsory NSC subject covering career pathways, democracy, ethics, and wellbeing.'),
        s('Sport Business Management (Enrichment Track)', 'Commerce', 'Optional bridge pathway connecting matric Commerce & Life Orientation into university Sport Business (not a standalone DBE NSC exam subject).'),
      ],
    },
  },
  {
    code: 'ZW',
    name: 'Zimbabwe',
    region: 'Southern',
    curriculumFramework: 'ZIMSEC Heritage-Based Curriculum',
    examBody: 'Zimbabwe School Examinations Council (ZIMSEC)',
    instructionLanguages: 'English · Shona · Ndebele · Indigenous Languages',
    exitQualification: 'ZIMSEC O-Level & A-Level Certificates',
    phaseLabels: {
      grade_1_3: 'Infant School (ECD–Grade 2/3)',
      grade_4_6: 'Junior Primary (Grades 4–6)',
      grade_7_9: 'Upper Primary & Lower Secondary (Gr 7–Form 2)',
      grade_10_12: 'O-Level & A-Level (Forms 3–6)',
    },
    phaseSubtitles: {
      grade_1_3: 'Indigenous Language, English, Maths, Science & Heritage',
      grade_4_6: 'Grade 7 preparation with Agriculture, Heritage & ICT',
      grade_7_9: 'Combined Science, Commerce, History, Geography & Languages',
      grade_10_12: 'Heritage-Based O-Level & Advanced Level subject pathways',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Indigenous Language (ChiShona / IsiNdebele / Tonga / Venda)', 'Language', 'Foundational reading, storytelling, and cultural communication.'),
        s('English Language', 'Language', 'Phonics, early vocabulary, speaking, and short sentence writing.'),
        s('Mathematics and Science', 'STEM', 'Counting, shapes, living things, weather, and simple experiments.'),
        s('Heritage & Social Studies', 'Life & Heritage', 'Family, community traditions, national identity, and safety.'),
        s('Visual & Performing Arts', 'Humanities', 'Music, craft, movement, and storytelling traditions.'),
      ],
      grade_4_6: [
        s('English Language', 'Language', 'Comprehension, composition, summary skills, and grammar.'),
        s('Indigenous Language (ChiShona / IsiNdebele)', 'Language', 'Cultural texts, oral fluency, and structured writing.'),
        s('Mathematics', 'Core', 'Fractions, decimals, ratios, geometry, and word problems.'),
        s('Science and Technology', 'STEM', 'Materials, energy, ecosystems, ICT basics, and design tasks.'),
        s('Agriculture', 'Technical / Practical', 'Crop production, soil care, poultry, and farm tools.'),
        s('Social Science (Heritage, History & Geography)', 'Humanities', 'Zimbabwean heritage, maps, climate, and civic responsibility.'),
      ],
      grade_7_9: [
        s('English Language & Literature', 'Language', 'Reading critically, essays, registers, and literary devices.'),
        s('Mathematics', 'Core', 'Algebra, geometry, indices, probability, and mensuration.'),
        s('Combined Science', 'STEM', 'Integrated biology, chemistry, and physics practical foundations.'),
        s('Heritage Studies', 'Life & Heritage', 'Ubuntu/Unhu values, national history, constitution, and culture.'),
        s('Family and Religious Studies (FRS)', 'Life & Heritage', 'Ethics, diverse beliefs, conflict resolution, and family wellbeing.'),
        s('Geography', 'Humanities', 'Landforms, map work, weather, agriculture, and mining.'),
        s('Agriculture', 'Technical / Practical', 'Crop/livestock management, conservation farming, and agribusiness.'),
        s('Commerce & Accounts Foundations', 'Commerce', 'Trade, banking basics, bookkeeping, and enterprise skills.'),
      ],
      grade_10_12: [
        s('Mathematics (Core & Additional)', 'STEM', 'Functions, trigonometry, vectors, matrices, calculus, and statistics.'),
        s('Combined Science / Physics / Chemistry / Biology', 'STEM', 'O-Level and A-Level laboratory sciences for STEM university entry.'),
        s('Principles of Accounts', 'Commerce', 'Double-entry bookkeeping, control accounts, partnerships, and company finance.'),
        s('Commerce / Business Studies', 'Commerce', 'Insurance, transport, trade, corporate governance, and enterprise planning.'),
        s('Economics', 'Commerce', 'Market structures, national income, trade balances, and development policy.'),
        s('Heritage Studies', 'Life & Heritage', 'Constitution, sovereignty, pan-Africanism, and cultural preservation.'),
        s('History', 'Humanities', 'Pre-colonial states, liberation history, world conflicts, and source criticism.'),
        s('Geography', 'Humanities', 'Hydrology, tectonics, settlement, environmental management, and GIS.'),
        s('Computer Science', 'STEM', 'Logic gates, programming, databases, networks, and cyber-safety.'),
        s('Agriculture', 'Technical / Practical', 'Crop science, animal husbandry, farm economics, and food security.'),
        s('Sport Business Management', 'Commerce', 'Elective pathway linking Commerce & Physical Education into Sport Management.'),
      ],
    },
  },
  {
    code: 'BW',
    name: 'Botswana',
    region: 'Southern',
    curriculumFramework: 'BEC Outcome-Based Curriculum',
    examBody: 'Botswana Examinations Council (BEC)',
    instructionLanguages: 'Setswana · English',
    exitQualification: 'Botswana General Certificate of Secondary Education (BGCSE)',
    phaseLabels: {
      grade_1_3: 'Lower Primary (Standards 1–3)',
      grade_4_6: 'Upper Primary (Standards 4–6/7)',
      grade_7_9: 'Junior Secondary (Forms 1–3 · JCE)',
      grade_10_12: 'Senior Secondary (Forms 4–5 · BGCSE)',
    },
    phaseSubtitles: {
      grade_1_3: 'Setswana, English, Mathematics & Cultural Studies',
      grade_4_6: 'PSLE preparation with Science, Social Studies & Agriculture',
      grade_7_9: 'Integrated Science, Design & Tech, Moral Ed & Setswana',
      grade_10_12: 'BGCSE sciences, Development Studies, Commerce & Languages',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Setswana', 'Language', 'Early literacy, oral fluency, and Setswana cultural stories.'),
        s('English', 'Language', 'Speaking, listening, basic reading, and simple writing.'),
        s('Mathematics', 'Core', 'Counting, place value, addition/subtraction, shapes, and time.'),
        s('Environmental Science & Cultural Studies', 'Life & Heritage', 'Health, hygiene, community helpers, and local environment.'),
      ],
      grade_4_6: [
        s('Setswana', 'Language', 'Comprehension, composition, and Setswana grammar.'),
        s('English', 'Language', 'Reading fluency, vocabulary, and structured writing.'),
        s('Mathematics', 'Core', 'Fractions, decimals, percentages, geometry, and charts.'),
        s('Science', 'STEM', 'Plants, animals, matter, electricity, and Earth systems.'),
        s('Social Studies', 'Humanities', 'Botswana geography, kgotla governance, and regional neighbours.'),
        s('Agriculture', 'Technical / Practical', 'Gardening, soil conservation, and livestock care basics.'),
      ],
      grade_7_9: [
        s('Setswana & English', 'Language', 'Literature, summary, debate, and formal writing.'),
        s('Mathematics', 'Core', 'Algebra, geometry, trigonometry basics, and statistics.'),
        s('Integrated Science', 'STEM', 'Physics, chemistry, and biology laboratory skills.'),
        s('Social Studies', 'Humanities', 'Civic participation, resource management, and Southern African history.'),
        s('Design and Technology', 'Technical / Practical', 'Technical sketching, materials, prototyping, and safety.'),
        s('Moral Education', 'Life & Heritage', 'Botho values, ethics, human rights, and personal responsibility.'),
        s('Agriculture', 'Technical / Practical', 'Dryland farming, animal husbandry, and agribusiness basics.'),
        s('Business Studies', 'Commerce', 'Entrepreneurship, record-keeping, and consumer awareness.'),
      ],
      grade_10_12: [
        s('Mathematics (Core & Additional)', 'STEM', 'Algebra, functions, trigonometry, vectors, and calculus.'),
        s('Double Award Science / Physics / Chemistry / Biology', 'STEM', 'BGCSE practical and theory sciences for tertiary entry.'),
        s('Development Studies', 'Humanities', 'Poverty reduction, trade, industrialisation, and sustainable growth.'),
        s('Commerce & Accounting', 'Commerce', 'Financial statements, banking, insurance, and retail operations.'),
        s('Geography', 'Humanities', 'Kalahari/Okavango ecosystems, climate, tourism, and mining.'),
        s('History', 'Humanities', 'Southern Africa, world affairs, and documentary analysis.'),
        s('Computer Studies', 'STEM', 'Systems design, programming, databases, and networking.'),
        s('Design & Technology', 'Technical / Practical', 'Engineering graphics, fabrication, and product evaluation.'),
        s('Agriculture', 'Technical / Practical', 'Livestock economics, horticulture, and soil science.'),
        s('Travel and Tourism / Sport Business', 'Commerce', 'Eco-tourism, hospitality, event economics, and sport management.'),
      ],
    },
  },
  {
    code: 'NA',
    name: 'Namibia',
    region: 'Southern',
    curriculumFramework: 'NIED National Curriculum for Basic Education',
    examBody: 'DNEA (Ministry of Education, Arts & Culture)',
    instructionLanguages: 'Mother Tongue (Oshiwambo/Afrikaans/Khoekhoegowab/etc.) · English',
    exitQualification: 'NSSCO & NSSCAS (Ordinary / Advanced Subsidiary)',
    phaseLabels: {
      grade_1_3: 'Junior Primary (Grades 1–3)',
      grade_4_6: 'Senior Primary (Grades 4–7)',
      grade_7_9: 'Junior Secondary (Grades 8–9)',
      grade_10_12: 'Senior Secondary (Grades 10–12 · NSSCO/AS)',
    },
    phaseSubtitles: {
      grade_1_3: 'First Language, Second Language English, Maths & Environmental Studies',
      grade_4_6: 'Natural Science & Health, Social Studies, Design & Languages',
      grade_7_9: 'Entrepreneurship, Physical Science, Life Science & Languages',
      grade_10_12: 'NSSCO & NSSCAS subjects for UNAM, NUST & international study',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('First Language (Oshiwambo / Otjiherero / Afrikaans / English / Khoekhoegowab)', 'Language', 'Mother-tongue literacy, listening, speaking, and storytelling.'),
        s('English (Second Language)', 'Language', 'Core vocabulary, early reading, and oral confidence.'),
        s('Mathematics', 'Core', 'Number concept, operations, shapes, measurement, and data.'),
        s('Environmental Studies', 'Life & Heritage', 'Health, safety, nature awareness, and community life.'),
      ],
      grade_4_6: [
        s('English & First Language', 'Language', 'Reading comprehension, grammar, and structured writing.'),
        s('Mathematics', 'Core', 'Fractions, decimals, geometry, and problem solving.'),
        s('Natural Science and Health Education', 'STEM', 'Human body, ecosystems, energy, water, and hygiene.'),
        s('Social Studies', 'Humanities', 'Namibian geography, heritage, governance, and map skills.'),
        s('Elementary Agriculture / Design & Technology', 'Technical / Practical', 'Gardening, tools, nutrition, and practical design.'),
      ],
      grade_7_9: [
        s('English & First Language', 'Language', 'Literature, summary, debate, and formal writing.'),
        s('Mathematics', 'Core', 'Algebra, geometry, equations, ratios, and probability.'),
        s('Physical Science', 'STEM', 'Matter, forces, electricity, energy, and chemical reactions.'),
        s('Life Science', 'STEM', 'Cells, human systems, biodiversity, and environmental conservation.'),
        s('Entrepreneurship', 'Commerce', 'Business ideas, budgeting, marketing, and record keeping.'),
        s('Geography & History', 'Humanities', 'Arid-zone climate, mining, Namibian independence, and world history.'),
        s('Life Skills', 'Life & Heritage', 'Career planning, ethics, citizenship, and wellbeing.'),
      ],
      grade_10_12: [
        s('Mathematics (NSSCO / NSSCAS)', 'STEM', 'Functions, trigonometry, calculus, vectors, and statistics.'),
        s('Physics / Chemistry / Biology', 'STEM', 'Experimental sciences preparing for engineering, health & research.'),
        s('Accounting & Business Studies', 'Commerce', 'Financial reporting, corporate structures, and management.'),
        s('Economics', 'Commerce', 'Markets, inflation, fiscal policy, and regional trade.'),
        s('Development Studies', 'Humanities', 'Sustainable development, agriculture, governance, and global inequality.'),
        s('Entrepreneurship', 'Commerce', 'Venture planning, compliance, ethics, and financial sustainability.'),
        s('Geography & History', 'Humanities', 'Namibian & SADC geography, conservation, and modern world history.'),
        s('Computer Science', 'STEM', 'Algorithms, coding, data structures, and cybersecurity basics.'),
        s('Agricultural Science', 'Technical / Practical', 'Sustainable rangeland management, crops, and livestock economics.'),
        s('Sport Business Management', 'Commerce', 'Commercial sport governance, club finance, and event operations.'),
      ],
    },
  },
  {
    code: 'ZM',
    name: 'Zambia',
    region: 'Southern',
    curriculumFramework: 'ECZ Competence-Based Curriculum',
    examBody: 'Examinations Council of Zambia (ECZ)',
    instructionLanguages: 'Regional Languages (Bemba/Nyanja/Tonga/Lozi/etc.) · English',
    exitQualification: 'Zambia School Certificate (Grade 12)',
    phaseLabels: {
      grade_1_3: 'Lower Primary (Grades 1–3)',
      grade_4_6: 'Upper Primary (Grades 4–7)',
      grade_7_9: 'Junior Secondary (Grades 8–9)',
      grade_10_12: 'Senior Secondary (Grades 10–12)',
    },
    phaseSubtitles: {
      grade_1_3: 'Local Languages, Literacy, Numeracy & Creative Activities',
      grade_4_6: 'Integrated Science, Social Studies, Technology & Languages',
      grade_7_9: 'Civic Education, Business Studies, Integrated Science & Maths',
      grade_10_12: 'School Certificate sciences, Civic Education, Accounts & Agriculture',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Zambian Language (Bemba / Nyanja / Tonga / Lozi / Kaonde)', 'Language', 'Initial literacy and oral expression in regional language.'),
        s('English (Oral & Early Reading)', 'Language', 'Foundational English vocabulary and simple conversation.'),
        s('Mathematics', 'Core', 'Number recognition, counting, basic operations, and shapes.'),
        s('Creative and Technology Studies', 'Technical / Practical', 'Art, music, physical play, and basic safety habits.'),
      ],
      grade_4_6: [
        s('English & Zambian Language', 'Language', 'Reading comprehension, grammar, and structured paragraphs.'),
        s('Mathematics', 'Core', 'Fractions, decimals, geometry, measurement, and statistics.'),
        s('Integrated Science', 'STEM', 'Human body, health, matter, energy, and environment.'),
        s('Social Studies', 'Humanities', 'Zambian provinces, civic values, history, and geography.'),
        s('Technology Studies / Home Economics', 'Technical / Practical', 'Crafts, nutrition, digital awareness, and simple design.'),
      ],
      grade_7_9: [
        s('English & Zambian Language', 'Language', 'Comprehension, composition, literature, and summary.'),
        s('Mathematics', 'Core', 'Algebra, geometry, ratios, indices, and probability.'),
        s('Integrated Science', 'STEM', 'Biology, chemistry, and physics inquiry foundations.'),
        s('Civic Education', 'Life & Heritage', 'Constitution, human rights, governance, and anti-corruption.'),
        s('Social Studies', 'Humanities', 'Mining, agriculture, regional trade, and Zambian history.'),
        s('Business Studies', 'Commerce', 'Ledger basics, enterprise, office procedures, and trade.'),
        s('Agricultural Science', 'Technical / Practical', 'Crop production, livestock, and soil fertility.'),
      ],
      grade_10_12: [
        s('Mathematics (Core & Additional)', 'STEM', 'Functions, trigonometry, vectors, matrices, and calculus.'),
        s('Physics / Chemistry / Biology', 'STEM', 'Laboratory sciences for university STEM & health entry.'),
        s('Civic Education', 'Life & Heritage', 'Rule of law, elections, gender equity, and sustainable development.'),
        s('Principles of Accounts & Commerce', 'Commerce', 'Financial accounts, partnerships, banking, and trade.'),
        s('Geography & History', 'Humanities', 'Copperbelt/zambezi geography, climate, and Southern African history.'),
        s('Computer Studies', 'STEM', 'Programming, databases, networks, and ICT ethics.'),
        s('Agricultural Science', 'Technical / Practical', 'Soil chemistry, animal science, and agribusiness.'),
        s('Literature in English / Zambian Languages', 'Language', 'Critical reading, poetry, drama, and heritage texts.'),
        s('Sport Business Management', 'Commerce', 'Sport governance, club budgeting, and event sponsorship.'),
      ],
    },
  },
  {
    code: 'TZ',
    name: 'Tanzania',
    region: 'Eastern & Great Lakes',
    curriculumFramework: 'TIE / NECTA National Curriculum',
    examBody: 'National Examinations Council of Tanzania (NECTA)',
    instructionLanguages: 'Kiswahili (Primary) · English (Secondary)',
    exitQualification: 'CSEE (Form 4) & ACSEE (Form 6)',
    phaseLabels: {
      grade_1_3: 'Lower Primary (Standards 1–3)',
      grade_4_6: 'Upper Primary (Standards 4–7)',
      grade_7_9: 'Lower Secondary (Forms 1–2)',
      grade_10_12: 'O-Level & A-Level (Forms 3–6 · CSEE/ACSEE)',
    },
    phaseSubtitles: {
      grade_1_3: 'Kiswahili literacy, Numeracy, Health & Environmental Care',
      grade_4_6: 'Sayansi, Maarifa ya Jamii, Hisabati, Kiswahili & English',
      grade_7_9: 'Civics, Basic Mathematics, Kiswahili, Sciences & Bookkeeping',
      grade_10_12: 'NECTA science, arts, commerce & agriculture combinations',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Kiswahili (Kusoma na Kuandika)', 'Language', 'Foundational reading, writing, and oral communication in Kiswahili.'),
        s('Hisabati (Arithmetic / Numeracy)', 'Core', 'Counting, basic operations, time, money, and shapes.'),
        s('Afya na Mazingira (Health & Environment)', 'Life & Heritage', 'Hygiene, safety, and local natural surroundings.'),
        s('English (Early Introduction)', 'Language', 'Everyday greetings, vocabulary, and simple listening.'),
      ],
      grade_4_6: [
        s('Kiswahili', 'Language', 'Reading comprehension, grammar, poetry, and essay writing.'),
        s('English', 'Language', 'Vocabulary, structured reading, and short compositions.'),
        s('Hisabati (Mathematics)', 'Core', 'Fractions, decimals, percentages, geometry, and word problems.'),
        s('Sayansi na Teknolojia (Science & Tech)', 'STEM', 'Living things, energy, matter, and basic ICT tools.'),
        s('Maarifa ya Jamii (Social Studies)', 'Humanities', 'Tanzanian geography, history, tourism, and environment.'),
        s('Uraia na Maadili (Civic & Moral Ed)', 'Life & Heritage', 'Ethics, community responsibility, and national values.'),
      ],
      grade_7_9: [
        s('Civics', 'Life & Heritage', 'Government structures, human rights, democracy, and gender equity.'),
        s('Kiswahili & English', 'Language', 'Literature, grammar, translation, and formal composition.'),
        s('Basic Mathematics', 'Core', 'Algebra, geometry, linear equations, and statistics.'),
        s('Biology, Chemistry & Physics', 'STEM', 'Foundational laboratory sciences and scientific method.'),
        s('Geography & History', 'Humanities', 'East African history, climate, map reading, and resources.'),
        s('Bookkeeping & Commerce', 'Commerce', 'Double-entry accounts, retail trade, and entrepreneurship.'),
      ],
      grade_10_12: [
        s('Basic / Advanced Mathematics', 'STEM', 'Calculus, linear algebra, probability, and applied mechanics.'),
        s('Physics / Chemistry / Biology', 'STEM', 'NECTA PCB/PCM/CBG science combinations for university entry.'),
        s('Economics, Commerce & Accountancy', 'Commerce', 'Macro/microeconomics, corporate finance, and trade policy.'),
        s('History & Geography', 'Humanities', 'East African & world history, hydrology, tourism, and GIS.'),
        s('Kiswahili & English Literature', 'Language', 'Advanced literary criticism, rhetoric, and linguistics.'),
        s('Civics / General Studies', 'Life & Heritage', 'Ethics, diplomacy, development policy, and constitutional law.'),
        s('Computer Science / ICS', 'STEM', 'Programming, databases, networking, and systems security.'),
        s('Agriculture', 'Technical / Practical', 'Agribusiness, soil fertility, animal science, and food security.'),
        s('Sport Business Management', 'Commerce', 'East African football/athletics governance & sponsorship basics.'),
      ],
    },
  },
  {
    code: 'MW',
    name: 'Malawi',
    region: 'Southern',
    curriculumFramework: 'MIE Outcome-Based Curriculum',
    examBody: 'Malawi National Examinations Board (MANEB)',
    instructionLanguages: 'Chichewa (Lower Primary) · English',
    exitQualification: 'Malawi School Certificate of Education (MSCE)',
    phaseLabels: {
      grade_1_3: 'Infant Primary (Standards 1–3)',
      grade_4_6: 'Junior/Senior Primary (Standards 4–8)',
      grade_7_9: 'Junior Secondary (Forms 1–2 · JCE)',
      grade_10_12: 'Senior Secondary (Forms 3–4 · MSCE)',
    },
    phaseSubtitles: {
      grade_1_3: 'Chichewa, English, Mathematics & Expressive Arts',
      grade_4_6: 'PSLCE prep with Science & Tech, Agriculture & Social Studies',
      grade_7_9: 'JCE foundations in Biology, Physical Science, Social Studies & Agriculture',
      grade_10_12: 'MSCE subjects including Agriculture, Life Skills & Business Studies',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Chichewa', 'Language', 'Phonics, reading, storytelling, and early writing.'),
        s('English', 'Language', 'Listening, basic speaking, vocabulary, and short sentences.'),
        s('Mathematics', 'Core', 'Counting, place value, basic operations, and shapes.'),
        s('Expressive Arts & Life Skills', 'Life & Heritage', 'Hygiene, safety, music, games, and social care.'),
      ],
      grade_4_6: [
        s('English & Chichewa', 'Language', 'Comprehension, composition, and language grammar.'),
        s('Mathematics', 'Core', 'Fractions, decimals, geometry, and problem solving.'),
        s('Science and Technology', 'STEM', 'Human body, matter, electricity, and simple tools.'),
        s('Social and Environmental Studies', 'Humanities', 'Malawi geography, history, civics, and conservation.'),
        s('Agriculture', 'Technical / Practical', 'Soil conservation, crop rotation, and livestock care.'),
      ],
      grade_7_9: [
        s('English & Chichewa', 'Language', 'Literature, summary, debate, and formal writing.'),
        s('Mathematics', 'Core', 'Algebra, geometry, equations, and statistics.'),
        s('Biology & Physical Science', 'STEM', 'Core laboratory concepts and scientific inquiry.'),
        s('Social Studies & Life Skills', 'Life & Heritage', 'Civic rights, health education, ethics, and career guidance.'),
        s('Agriculture', 'Technical / Practical', 'Horticulture, poultry, farm records, and agro-ecology.'),
        s('Geography & History', 'Humanities', 'Lake Malawi basin, climate, regional history, and map work.'),
      ],
      grade_10_12: [
        s('Mathematics & Additional Maths', 'STEM', 'Functions, trigonometry, vectors, and statistics.'),
        s('Biology, Chemistry & Physics', 'STEM', 'MSCE sciences for health, agriculture & engineering entry.'),
        s('Agriculture', 'Technical / Practical', 'Farm economics, crop/animal science, and food security.'),
        s('Business Studies & Accounting', 'Commerce', 'Trade, bookkeeping, banking, and entrepreneurship.'),
        s('Geography & History', 'Humanities', 'Population, climate, African & world history.'),
        s('Social & Development Studies / Life Skills', 'Life & Heritage', 'Governance, ethics, sustainability, and civic duty.'),
        s('Computer Studies', 'STEM', 'Databases, networking, programming basics, and digital literacy.'),
        s('Sport Business Management', 'Commerce', 'Community sport administration, finance, and event planning.'),
      ],
    },
  },
  {
    code: 'MZ',
    name: 'Mozambique',
    region: 'Southern',
    curriculumFramework: 'MINEDH Sistema Nacional de Educação',
    examBody: 'Ministério da Educação e Desenvolvimento Humano (MINEDH)',
    instructionLanguages: 'Portuguese · Local Bantu Languages (bilingual tracks)',
    exitQualification: 'Certificado da 12ª Classe (Ensino Secundário Geral)',
    phaseLabels: {
      grade_1_3: '1º Ciclo Primário (1ª–3ª Classe)',
      grade_4_6: '2º Ciclo Primário (4ª–6ª Classe)',
      grade_7_9: 'Ensino Secundário 1º Ciclo (7ª–9ª Classe)',
      grade_10_12: 'Ensino Secundário 2º Ciclo (10ª–12ª Classe)',
    },
    phaseSubtitles: {
      grade_1_3: 'Português, Matemática, Educação Visual & Música',
      grade_4_6: 'Ciências Naturais, Ciências Sociais, Educação Moral & Ofícios',
      grade_7_9: 'Física, Química, Biologia, Geografia, História & Empreendedorismo',
      grade_10_12: 'Ciências, Letras & Economia preparing for UEM and higher education',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Língua Portuguesa', 'Language', 'Alfabetização, leitura inicial, oralidade e escrita.'),
        s('Matemática', 'Core', 'Contagem, operações básicas, medidas e figuras geométricas.'),
        s('Educação Física e Ofícios', 'Life & Heritage', 'Saúde, jogos motores, desenho e trabalhos manuais.'),
      ],
      grade_4_6: [
        s('Língua Portuguesa & Língua Moçambicana', 'Language', 'Compreensão de textos, gramática e redacção.'),
        s('Matemática', 'Core', 'Fracções, decimais, geometria e resolução de problemas.'),
        s('Ciências Naturais', 'STEM', 'Corpo humano, plantas, água, energia e meio ambiente.'),
        s('Ciências Sociais', 'Humanities', 'História e geografia de Moçambique, cidadania e mapas.'),
        s('Educação Moral e Cívica', 'Life & Heritage', 'Valores éticos, direitos humanos e convivência social.'),
      ],
      grade_7_9: [
        s('Língua Portuguesa & Língua Inglesa / Francesa', 'Language', 'Literatura, interpretação, ensaio e comunicação bilingue.'),
        s('Matemática', 'Core', 'Álgebra, equações, geometria plana e estatística básica.'),
        s('Biologia, Física & Química', 'STEM', 'Conceitos fundamentais experimentais das ciências naturais.'),
        s('História & Geografia', 'Humanities', 'África Austral, cartografia, clima e recursos naturais.'),
        s('Noções de Empreendedorismo', 'Commerce', 'Pequenos negócios, orçamento, inovação e comércio local.'),
        s('Agropecuária & TICs', 'Technical / Practical', 'Agricultura sustentável e fundamentos digitais.'),
      ],
      grade_10_12: [
        s('Matemática', 'STEM', 'Funções, trigonometria, derivadas, integrais e probabilidades.'),
        s('Física, Química & Biologia', 'STEM', 'Ciências experimentais para engenharia, medicina e investigação.'),
        s('Filosofia', 'Humanities', 'Lógica, ética, epistemologia e pensamento crítico.'),
        s('História & Geografia', 'Humanities', 'Geopolítica, desenvolvimento económico e análise documental.'),
        s('Desenho e Geometria Descritiva (DGD)', 'Technical / Practical', 'Projecções, representação técnica e arquitectura.'),
        s('Noções de Empreendedorismo / Economia', 'Commerce', 'Gestão financeira, mercados, comércio internacional e ética.'),
        s('TICs / Informática', 'STEM', 'Algoritmos, bases de dados, redes e segurança digital.'),
        s('Sport Business Management', 'Commerce', 'Gestão desportiva, patrocínios e organização de eventos.'),
      ],
    },
  },
  {
    code: 'AO',
    name: 'Angola',
    region: 'Central',
    curriculumFramework: 'MED Reforma Educativa (INIDE)',
    examBody: 'Ministério da Educação de Angola (MED)',
    instructionLanguages: 'Portuguese',
    exitQualification: 'Diploma do Ensino Médio (12ª Classe)',
    phaseLabels: {
      grade_1_3: 'Iniciação & 1ª–3ª Classe (Ensino Primário)',
      grade_4_6: '4ª–6ª Classe (Ensino Primário)',
      grade_7_9: 'Iº Ciclo do Ensino Secundário (7ª–9ª Classe)',
      grade_10_12: 'IIº Ciclo do Ensino Secundário (10ª–12ª Classe)',
    },
    phaseSubtitles: {
      grade_1_3: 'Língua Portuguesa, Matemática & Estudo do Meio',
      grade_4_6: 'Ciências da Natureza, História, Geografia & Educação Moral',
      grade_7_9: 'Física, Química, Biologia, Inglês/Francês & Empreendedorismo',
      grade_10_12: 'Ciências Físicas/Biológicas, Económicas e Jurídicas, e Humanas',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Língua Portuguesa', 'Language', 'Leitura inicial, escrita, caligrafia e expressão oral.'),
        s('Matemática', 'Core', 'Números, operações fundamentais, espaço e medida.'),
        s('Estudo do Meio', 'Life & Heritage', 'Família, saúde, natureza e comunidade angolana.'),
        s('Educação Manual e Plástica', 'Humanities', 'Desenho, criatividade e coordenação motora.'),
      ],
      grade_4_6: [
        s('Língua Portuguesa', 'Language', 'Compreensão textual, gramática e composição.'),
        s('Matemática', 'Core', 'Fracções, decimais, geometria e estatística inicial.'),
        s('Ciências da Natureza', 'STEM', 'Ecossistemas, matéria, energia e corpo humano.'),
        s('História & Geografia de Angola', 'Humanities', 'Províncias, recursos naturais, cultura e cidadania.'),
        s('Educação Moral e Cívica', 'Life & Heritage', 'Respeito, ética, segurança e deveres cívicos.'),
      ],
      grade_7_9: [
        s('Língua Portuguesa & Inglês / Francês', 'Language', 'Interpretação, redacção formal e línguas estrangeiras.'),
        s('Matemática', 'Core', 'Álgebra, geometria, funções e resolução de problemas.'),
        s('Física, Química & Biologia', 'STEM', 'Introdução às ciências exactas e naturais.'),
        s('História & Geografia', 'Humanities', 'História africana e mundial, relevo, clima e população.'),
        s('Empreendedorismo & Informática', 'Commerce', 'Gestão básica de projectos e literacia digital.'),
      ],
      grade_10_12: [
        s('Matemática', 'STEM', 'Cálculo diferencial, matrizes, trigonometria e probabilidade.'),
        s('Física, Química & Biologia', 'STEM', 'Preparação para engenharia, saúde e ciências.'),
        s('Direito & Ciências Económicas', 'Commerce', 'Constituição, contratos, economia e contabilidade básica.'),
        s('Filosofia & Sociologia', 'Humanities', 'Lógica, ética, cidadania e análise social.'),
        s('Geografia & História', 'Humanities', 'Economia energética, geopolítica e fontes históricas.'),
        s('Desenho Técnico / Informática', 'Technical / Practical', 'Representação técnica, redes e programação.'),
        s('Sport Business Management', 'Commerce', 'Gestão comercial do desporto e finanças de clubes.'),
      ],
    },
  },
  {
    code: 'LS',
    name: 'Lesotho',
    region: 'Southern',
    curriculumFramework: 'NCDC Integrated Curriculum',
    examBody: 'Examinations Council of Lesotho (ECoL)',
    instructionLanguages: 'Sesotho · English',
    exitQualification: 'Lesotho General Certificate of Secondary Education (LGCSE)',
    phaseLabels: {
      grade_1_3: 'Lower Primary (Grades 1–3)',
      grade_4_6: 'Upper Primary (Grades 4–7)',
      grade_7_9: 'Junior Secondary (Grades 8–9)',
      grade_10_12: 'Senior Secondary (Grades 10–12 · LGCSE)',
    },
    phaseSubtitles: {
      grade_1_3: 'Sesotho, English, Numeracy & Personal Wellbeing',
      grade_4_6: 'Science & Tech, Social Sciences, Creativity & Languages',
      grade_7_9: 'Development Studies, Accounts, Agriculture & Integrated Science',
      grade_10_12: 'LGCSE sciences, Development Studies, Commerce & Languages',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Sesotho', 'Language', 'Early literacy, oral tradition, and foundational reading.'),
        s('English', 'Language', 'Speaking, listening, vocabulary, and simple writing.'),
        s('Mathematics', 'Core', 'Number sense, operations, shapes, and measurement.'),
        s('Personal, Spiritual & Social Wellbeing', 'Life & Heritage', 'Health, safety, respect, and community values.'),
      ],
      grade_4_6: [
        s('Sesotho & English', 'Language', 'Reading comprehension, grammar, and structured writing.'),
        s('Mathematics', 'Core', 'Fractions, decimals, geometry, and word problems.'),
        s('Science and Technology', 'STEM', 'Living things, energy, materials, and simple technology.'),
        s('Social & Environmental Sciences', 'Humanities', 'Lesotho highlands, history, governance, and conservation.'),
      ],
      grade_7_9: [
        s('Sesotho & English', 'Language', 'Literature, summary, debate, and formal writing.'),
        s('Mathematics', 'Core', 'Algebra, geometry, equations, and statistics.'),
        s('Integrated Science', 'STEM', 'Biology, chemistry, and physics lab foundations.'),
        s('Development Studies', 'Humanities', 'Livelihoods, trade, sustainability, and rural development.'),
        s('Agriculture & Entrepreneurship', 'Technical / Practical', 'Highland farming, wool/mohair economics, and bookkeeping.'),
      ],
      grade_10_12: [
        s('Mathematics', 'STEM', 'Functions, trigonometry, vectors, and statistics.'),
        s('Physical Science & Biology', 'STEM', 'LGCSE sciences for university & health professions.'),
        s('Development Studies', 'Humanities', 'Poverty, governance, regional trade, and environment.'),
        s('Accounting & Business Studies', 'Commerce', 'Financial accounts, enterprise planning, and markets.'),
        s('Geography & History', 'Humanities', 'Hydrology, climate, Southern African history, and source analysis.'),
        s('Computer Studies / ICT', 'STEM', 'Digital systems, databases, coding, and data ethics.'),
        s('Agriculture', 'Technical / Practical', 'Crop/livestock science and agribusiness management.'),
        s('Sport Business Management', 'Commerce', 'Sport governance, club budgeting, and event management.'),
      ],
    },
  },
  {
    code: 'SZ',
    name: 'Eswatini',
    region: 'Southern',
    curriculumFramework: 'NCC Competency-Based Curriculum',
    examBody: 'Examinations Council of Eswatini (ECoS)',
    instructionLanguages: 'siSwati · English',
    exitQualification: 'Eswatini General Certificate of Secondary Education (EGCSE)',
    phaseLabels: {
      grade_1_3: 'Lower Primary (Grades 1–3)',
      grade_4_6: 'Upper Primary (Grades 4–7)',
      grade_7_9: 'Junior Secondary (Forms 1–3 · JC)',
      grade_10_12: 'Senior Secondary (Forms 4–5 · EGCSE)',
    },
    phaseSubtitles: {
      grade_1_3: 'siSwati, English, Mathematics & Health Education',
      grade_4_6: 'Science, Social Studies, Agriculture & Practical Arts',
      grade_7_9: 'Integrated Science, Commerce, History, Geography & Languages',
      grade_10_12: 'EGCSE academic & vocational pathways',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('siSwati', 'Language', 'Foundational reading, oral fluency, and cultural heritage.'),
        s('English', 'Language', 'Phonics, everyday vocabulary, and early writing.'),
        s('Mathematics', 'Core', 'Number sense, operations, space, and measurement.'),
        s('Health & Environmental Education', 'Life & Heritage', 'Hygiene, safety, and local ecology.'),
      ],
      grade_4_6: [
        s('siSwati & English', 'Language', 'Comprehension, composition, and language grammar.'),
        s('Mathematics', 'Core', 'Fractions, decimals, percentages, and geometry.'),
        s('Science', 'STEM', 'Matter, energy, living organisms, and simple tools.'),
        s('Social Studies & Agriculture', 'Humanities', 'Eswatini geography, heritage, civics, and school gardening.'),
      ],
      grade_7_9: [
        s('siSwati & English', 'Language', 'Literature, summary, debate, and formal essays.'),
        s('Mathematics', 'Core', 'Algebra, geometry, equations, and statistics.'),
        s('Integrated Science', 'STEM', 'Biology, chemistry, and physics foundations.'),
        s('Commerce & Accounts', 'Commerce', 'Trade, retail, double-entry basics, and consumer rights.'),
        s('Agriculture & Design/Technology', 'Technical / Practical', 'Crops, livestock, technical drawing, and materials.'),
      ],
      grade_10_12: [
        s('Mathematics (Core & Extended)', 'STEM', 'Algebra, trigonometry, calculus basics, and statistics.'),
        s('Physical Science & Biology', 'STEM', 'EGCSE laboratory sciences for tertiary entry.'),
        s('Principles of Accounts & Business Studies', 'Commerce', 'Financial statements, banking, and enterprise management.'),
        s('Economics', 'Commerce', 'Markets, fiscal policy, inflation, and regional trade.'),
        s('Geography & History', 'Humanities', 'Landscape processes, Southern Africa, and source evaluation.'),
        s('ICT / Computer Science', 'STEM', 'Databases, spreadsheets, programming, and safety.'),
        s('Agriculture', 'Technical / Practical', 'Agribusiness, soil science, and sustainable farming.'),
        s('Sport Business Management', 'Commerce', 'Commercial sport governance and event sponsorship.'),
      ],
    },
  },
  {
    code: 'MU',
    name: 'Mauritius',
    region: 'Indian Ocean Islands',
    curriculumFramework: 'MIE National Curriculum Framework',
    examBody: 'Mauritius Examinations Syndicate (MES) / Cambridge SC & HSC',
    instructionLanguages: 'English · French · Kreol Morisien / Asian Languages',
    exitQualification: 'School Certificate (SC) & Higher School Certificate (HSC)',
    phaseLabels: {
      grade_1_3: 'Primary Lower (Grades 1–3)',
      grade_4_6: 'Primary Upper (Grades 4–6 · PSAC)',
      grade_7_9: 'Lower Secondary (Grades 7–9 · NCE)',
      grade_10_12: 'Upper Secondary (Grades 10–13 · SC/HSC)',
    },
    phaseSubtitles: {
      grade_1_3: 'English, French, Kreol/Asian Languages, Maths & Health',
      grade_4_6: 'PSAC Science, History & Geography, Languages & Maths',
      grade_7_9: 'NCE Core Sciences, ICT, Design & Tech, Entrepreneurship',
      grade_10_12: 'Cambridge O-Level/SC & A-Level/HSC academic tracks',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('English & French', 'Language', 'Bilingual early reading, listening, speaking, and phonics.'),
        s('Kreol Morisien / Oriental Languages', 'Language', 'Heritage literacy and oral communication.'),
        s('Mathematics', 'Core', 'Number sense, operations, shapes, and measurement.'),
        s('Health & Physical Education', 'Life & Heritage', 'Wellbeing, safety, and active movement.'),
      ],
      grade_4_6: [
        s('English & French', 'Language', 'Structured comprehension, composition, and grammar.'),
        s('Mathematics', 'Core', 'Fractions, decimals, ratios, geometry, and problem solving.'),
        s('Science', 'STEM', 'Ecosystems, matter, energy, electricity, and marine life.'),
        s('History and Geography', 'Humanities', 'Mauritian history, maps, climate, and island economy.'),
        s('ICT & Kreol Morisien / Asian Language', 'Language', 'Digital foundations and heritage literature.'),
      ],
      grade_7_9: [
        s('English, French & Heritage Language', 'Language', 'Literature, summary, debate, and bilingual fluency.'),
        s('Mathematics', 'Core', 'Algebra, geometry, trigonometry basics, and statistics.'),
        s('Biology, Chemistry & Physics', 'STEM', 'Foundational laboratory sciences for NCE.'),
        s('Business & Entrepreneurship Education', 'Commerce', 'Accounting basics, marketing, and business ethics.'),
        s('ICT & Design/Technology', 'Technical / Practical', 'Programming logic, spreadsheets, and technical design.'),
      ],
      grade_10_12: [
        s('Mathematics & Further Maths', 'STEM', 'Calculus, linear algebra, mechanics, and statistics.'),
        s('Physics, Chemistry & Biology', 'STEM', 'SC/HSC experimental sciences for global university entry.'),
        s('Accounting, Business & Economics', 'Commerce', 'Financial markets, international trade, and offshore finance.'),
        s('Travel and Tourism', 'Commerce', 'Island hospitality, sustainable eco-tourism, and marketing.'),
        s('Computer Science', 'STEM', 'Software engineering, algorithms, databases, and networks.'),
        s('Geography & History', 'Humanities', 'Climate resilience, Indian Ocean geopolitics, and source critique.'),
        s('General Paper / French / English Literature', 'Language', 'Argumentative essays, rhetoric, and critical reading.'),
        s('Sport Business Management', 'Commerce', 'Tourism-linked sport events, governance, and sponsorship.'),
      ],
    },
  },
  {
    code: 'MG',
    name: 'Madagascar',
    region: 'Indian Ocean Islands',
    curriculumFramework: 'MEN Plan Sectoriel de l’Éducation',
    examBody: 'Ministère de l’Éducation Nationale (MEN)',
    instructionLanguages: 'Malagasy · French',
    exitQualification: 'BEPC & Baccalauréat',
    phaseLabels: {
      grade_1_3: 'Primaire Cycle 1 (11e–9e / T1–T3)',
      grade_4_6: 'Primaire Cycle 2 (8e–7e / T4–T5)',
      grade_7_9: 'Collège (6e–3e · BEPC)',
      grade_10_12: 'Lycée (2nde–Terminale · Baccalauréat)',
    },
    phaseSubtitles: {
      grade_1_3: 'Malagasy, Français, Calcul & Découverte',
      grade_4_6: 'Sciences, Histoire-Géographie, Éducation Civique & Calcul',
      grade_7_9: 'Mathématiques, SVT, Physique-Chimie & Langues',
      grade_10_12: 'Séries A, C, D, OSE preparing for Baccalauréat & university',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Malagasy', 'Language', 'Lecture, écriture et expression orale en langue malgache.'),
        s('Français (Introduction)', 'Language', 'Vocabulaire de base, écoute et phrases simples.'),
        s('Mathématiques (Calcul)', 'Core', 'Nombres, opérations de base, formes et mesures.'),
        s('Fahalalana ny tontolo (Découverte du monde)', 'Life & Heritage', 'Nature, santé, famille et communauté.'),
      ],
      grade_4_6: [
        s('Malagasy & Français', 'Language', 'Compréhension, grammaire et rédaction structurée.'),
        s('Mathématiques', 'Core', 'Fractions, décimaux, géométrie et résolution de problèmes.'),
        s('Sciences d’Observation', 'STEM', 'Biodiversité malgache, matière, énergie et hygiène.'),
        s('Histoire, Géographie & Tantara/Jeografia', 'Humanities', 'Régions de Madagascar, cartes et éducation civique.'),
      ],
      grade_7_9: [
        s('Malagasy, Français & Anglais', 'Language', 'Littérature, synthèse et expression écrite/orale.'),
        s('Mathématiques', 'Core', 'Algèbre, équations, géométrie plane et statistiques.'),
        s('SVT (Sciences de la Vie et de la Terre)', 'STEM', 'Biologie, écosystèmes uniques, géologie et santé.'),
        s('Physique-Chimie', 'STEM', 'Mécanique, électricité, mélanges et réactions chimiques.'),
        s('Histoire-Géographie & Éducation Civique', 'Humanities', 'Citoyenneté, environnement, économie et histoire.'),
      ],
      grade_10_12: [
        s('Mathématiques', 'STEM', 'Analyse, algèbre, géométrie dans l’espace et probabilités.'),
        s('Physique-Chimie & SVT', 'STEM', 'Séries C/D pour médecine, agronomie, biologie et ingénierie.'),
        s('Philosophie', 'Humanities', 'Logique, éthique, dissertation et esprit critique.'),
        s('Sciences Économiques et Sociales (SES)', 'Commerce', 'Micro/macroéconomie, développement et commerce.'),
        s('Histoire-Géographie', 'Humanities', 'Géopolitique, biodiversité, tourisme et analyse de sources.'),
        s('Informatique & Langues (Malagasy/Français/Anglais)', 'Language', 'Bureautique, algorithmique et analyse littéraire.'),
        s('Sport Business Management', 'Commerce', 'Économie du sport, gouvernance et événements.'),
      ],
    },
  },
  {
    code: 'SC',
    name: 'Seychelles',
    region: 'Indian Ocean Islands',
    curriculumFramework: 'MEHR National Curriculum Framework',
    examBody: 'Seychelles Ministry of Education / Cambridge IGCSE & A-Level',
    instructionLanguages: 'Kreol Seselwa · English · French',
    exitQualification: 'IGCSE / S5 Certificate & A-Level',
    phaseLabels: {
      grade_1_3: 'Primary Cycle 1 (P1–P3)',
      grade_4_6: 'Primary Cycle 2 (P4–P6)',
      grade_7_9: 'Secondary Cycle 1 (S1–S3)',
      grade_10_12: 'Secondary Cycle 2 & Post-Sec (S4–S5 / A-Level)',
    },
    phaseSubtitles: {
      grade_1_3: 'Kreol Seselwa, English, French, Maths & Discovery',
      grade_4_6: 'Science, Social Studies, Technology & Trilingual Literacy',
      grade_7_9: 'Marine Awareness, Core Sciences, ICT & Languages',
      grade_10_12: 'IGCSE/A-Level sciences, Tourism, Fisheries & Commerce',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Kreol Seselwa', 'Language', 'Mother-tongue reading, oral fluency, and island culture.'),
        s('English & French', 'Language', 'Foundational trilingual vocabulary and listening.'),
        s('Mathematics', 'Core', 'Number sense, operations, shapes, and measurement.'),
        s('Personal, Social & Health Education', 'Life & Heritage', 'Wellbeing, ocean safety, and citizenship.'),
      ],
      grade_4_6: [
        s('English, French & Kreol Seselwa', 'Language', 'Comprehension, grammar, and narrative writing.'),
        s('Mathematics', 'Core', 'Fractions, decimals, geometry, and word problems.'),
        s('Science', 'STEM', 'Coral reefs, weather, energy, matter, and human body.'),
        s('Social Studies & Geography', 'Humanities', 'Island geography, maritime heritage, and sustainability.'),
      ],
      grade_7_9: [
        s('English & French', 'Language', 'Literature, summary, debate, and formal writing.'),
        s('Mathematics', 'Core', 'Algebra, geometry, equations, and statistics.'),
        s('Biology, Chemistry & Physics', 'STEM', 'Laboratory sciences with ocean & climate context.'),
        s('Marine, Tourism & Environmental Studies', 'Technical / Practical', 'Blue economy, fisheries sustainability, and hospitality.'),
        s('ICT & Design/Technology', 'Technical / Practical', 'Digital literacy, coding basics, and practical design.'),
      ],
      grade_10_12: [
        s('Mathematics', 'STEM', 'Functions, trigonometry, vectors, calculus, and statistics.'),
        s('Physics, Chemistry & Biology / Marine Science', 'STEM', 'IGCSE/A-Level sciences and coastal ecology.'),
        s('Travel and Tourism', 'Commerce', 'Eco-tourism, sustainable resorts, and island economics.'),
        s('Business Studies, Accounting & Economics', 'Commerce', 'Financial reporting, blue-economy trade, and management.'),
        s('Computer Science', 'STEM', 'Algorithms, databases, networking, and cyber-ethics.'),
        s('Geography & History', 'Humanities', 'Climate resilience, Indian Ocean trade, and source critique.'),
        s('Sport Business Management', 'Commerce', 'Event tourism, sport governance, and sponsorship.'),
      ],
    },
  },
  {
    code: 'KM',
    name: 'Comoros',
    region: 'Indian Ocean Islands',
    curriculumFramework: 'MENEC Programme National',
    examBody: 'Office National des Examens et Concours (ONEC)',
    instructionLanguages: 'French · Arabic · Shikomori',
    exitQualification: 'BEPC & Baccalauréat (Séries A/C/D/G)',
    phaseLabels: {
      grade_1_3: 'Primaire CP–CE2 (Grades 1–3)',
      grade_4_6: 'Primaire CM1–CM2 (Grades 4–6)',
      grade_7_9: 'Collège (6e–3e · BEPC)',
      grade_10_12: 'Lycée (2nde–Terminale · Baccalauréat)',
    },
    phaseSubtitles: {
      grade_1_3: 'Français, Arabe, Shikomori oral & Calcul',
      grade_4_6: 'Sciences, Histoire-Géographie & Éducation Civique',
      grade_7_9: 'Mathématiques, SVT, Physique-Chimie & Langues',
      grade_10_12: 'Baccalauréat A, C, D & G academic tracks',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Français & Arabe', 'Language', 'Lecture initiale, écriture et expression orale bilingue.'),
        s('Mathématiques (Calcul)', 'Core', 'Nombres, opérations simples, formes et mesures.'),
        s('Éveil Scientifique & Civique', 'Life & Heritage', 'Famille, santé, environnement et respect.'),
      ],
      grade_4_6: [
        s('Français & Arabe', 'Language', 'Compréhension, grammaire et rédaction structurée.'),
        s('Mathématiques', 'Core', 'Fractions, décimaux, géométrie et problèmes pratiques.'),
        s('Sciences d’Observation', 'STEM', 'Milieu insulaire, hygiène, matière et énergie.'),
        s('Histoire-Géographie & Civisme', 'Humanities', 'Archipel des Comores, océan Indien et citoyenneté.'),
      ],
      grade_7_9: [
        s('Français, Arabe & Anglais', 'Language', 'Littérature, synthèse et expression écrite/orale.'),
        s('Mathématiques', 'Core', 'Algèbre, équations, géométrie plane et statistiques.'),
        s('SVT & Physique-Chimie', 'STEM', 'Sciences naturelles et expérimentales de base.'),
        s('Histoire-Géographie & Éducation Civique', 'Humanities', 'Institutions, développement insulaire et cartographie.'),
      ],
      grade_10_12: [
        s('Mathématiques', 'STEM', 'Analyse, trigonométrie, géométrie et probabilités.'),
        s('Physique-Chimie & SVT', 'STEM', 'Séries C/D pour sciences, santé et ingénierie.'),
        s('Philosophie', 'Humanities', 'Dissertation, logique, éthique et pensée critique.'),
        s('Économie & Gestion (Série G)', 'Commerce', 'Comptabilité, commerce et marchés internationaux.'),
        s('Histoire-Géographie', 'Humanities', 'Géopolitique, climat et sources historiques.'),
        s('Français, Arabe & Anglais', 'Language', 'Analyse littéraire, traduction et rhétorique.'),
        s('Sport Business Management', 'Commerce', 'Gouvernance sportive, financement et événements.'),
      ],
    },
  },
  {
    code: 'CD',
    name: 'Democratic Republic of the Congo',
    region: 'Central',
    curriculumFramework: 'EPST Programme National (Éducation de Base)',
    examBody: 'Ministère de l’EPST — Examen d’État (EXETAT)',
    instructionLanguages: 'French · National Languages (Lingala/Swahili/Tshiluba/Kikongo)',
    exitQualification: 'Diplôme d’État (EXETAT)',
    phaseLabels: {
      grade_1_3: 'Primaire Degré Élémentaire & Moyen (1re–3e)',
      grade_4_6: 'Primaire Degré Terminal (4e–6e)',
      grade_7_9: 'Éducation de Base (7e–8e / 1re–2e Sec.)',
      grade_10_12: 'Humanités & EXETAT (3e–4e Humanités)',
    },
    phaseSubtitles: {
      grade_1_3: 'Français, Langues Nationales, Calcul & Éveil',
      grade_4_6: 'Sciences, Géographie, Histoire & Éducation Civique',
      grade_7_9: 'Mathématiques, Sciences Physiques, SVT & Technologie',
      grade_10_12: 'Humanités Scientifiques, Littéraires, Commerciales & Pédagogiques',
    },
    subjectsByPhase: {
      grade_1_3: [
        s('Français & Langue Nationale (Lingala / Swahili / Tshiluba / Kikongo)', 'Language', 'Lecture, écriture et oralité en langues nationales et français.'),
        s('Mathématiques (Calcul)', 'Core', 'Opérations de base, nombres, grandeurs et géométrie.'),
        s('Éveil Scientifique & Hygiène', 'Life & Heritage', 'Santé, environnement, famille et vie communautaire.'),
      ],
      grade_4_6: [
        s('Français & Langues Nationales', 'Language', 'Compréhension, grammaire, orthographe et rédaction.'),
        s('Mathématiques', 'Core', 'Fractions, décimaux, mesures, géométrie et problèmes.'),
        s('Sciences d’Observation', 'STEM', 'Bassin du Congo, flore/faune, matière et énergie.'),
        s('Histoire, Géographie & Éducation Civique', 'Humanities', 'Provinces de la RDC, ressources minières et civisme.'),
      ],
      grade_7_9: [
        s('Français & Anglais', 'Language', 'Littérature, résumé, expression écrite et orale.'),
        s('Mathématiques', 'Core', 'Algèbre, géométrie, équations et statistiques.'),
        s('Sciences Physiques, Chimie & SVT', 'STEM', 'Initiation expérimentale aux sciences exactes et naturelles.'),
        s('Technologie & TIC', 'Technical / Practical', 'Dessin technique, outils de base et culture numérique.'),
        s('Éducation Civique & Morale', 'Life & Heritage', 'Droits humains, paix, constitution et citoyenneté.'),
      ],
      grade_10_12: [
        s('Mathématiques & Physique', 'STEM', 'Humanités scientifiques préparant aux études d’ingénieur.'),
        s('Chimie & Biologie', 'STEM', 'Sciences expérimentales pour médecine et agronomie.'),
        s('Comptabilité & Sciences Commerciales', 'Commerce', 'Gestion, économie, droit des affaires et finance.'),
        s('Philosophie & Sociologie', 'Humanities', 'Logique, éthique, analyse sociale et pensée critique.'),
        s('Histoire & Géographie', 'Humanities', 'Afrique centrale, ressources stratégiques et sources.'),
        s('Pédagogie & Psychologie', 'Life & Heritage', 'Méthodologie d’enseignement et psychologie de l’enfant.'),
        s('Sport Business Management', 'Commerce', 'Économie du sport, gouvernance et gestion de clubs.'),
      ],
    },
  },
];

const gradeLabels: Record<SadcGradeKey, string> = {
  grade_r: 'Grade R',
  grade_1: 'Grade 1',
  grade_2: 'Grade 2',
  grade_3: 'Grade 3',
  grade_4: 'Grade 4',
  grade_5: 'Grade 5',
  grade_6: 'Grade 6',
  grade_7: 'Grade 7',
  grade_8: 'Grade 8',
  grade_9: 'Grade 9',
  grade_10: 'Grade 10',
  grade_11: 'Grade 11',
  grade_12: 'Grade 12',
};

const defaultGradeHours: Record<SadcGradeKey, number> = {
  grade_r: 920,
  grade_1: 920,
  grade_2: 960,
  grade_3: 1000,
  grade_4: 1100,
  grade_5: 1100,
  grade_6: 1100,
  grade_7: 1100,
  grade_8: 1100,
  grade_9: 1100,
  grade_10: 1100,
  grade_11: 1100,
  grade_12: 1040,
};

for (const c of SADC_COUNTRIES) {
  c.gradeLabels = gradeLabels;
  const gradeRSubjects =
    c.code === 'ZA'
      ? c.subjectsByPhase.grade_1_3.filter((subj) => !subj.name.toLowerCase().includes('first additional'))
      : c.subjectsByPhase.grade_1_3;
  c.subjectsByGrade = {
    grade_r: gradeRSubjects,
    grade_1: c.subjectsByPhase.grade_1_3,
    grade_2: c.subjectsByPhase.grade_1_3,
    grade_3: c.subjectsByPhase.grade_1_3,
    grade_4: c.subjectsByPhase.grade_4_6,
    grade_5: c.subjectsByPhase.grade_4_6,
    grade_6: c.subjectsByPhase.grade_4_6,
    grade_7: c.subjectsByPhase.grade_7_9,
    grade_8: c.subjectsByPhase.grade_7_9,
    grade_9: c.subjectsByPhase.grade_7_9,
    grade_10: c.subjectsByPhase.grade_10_12,
    grade_11: c.subjectsByPhase.grade_10_12,
    grade_12: c.subjectsByPhase.grade_10_12,
  };
  c.gradeHours = { ...defaultGradeHours };
  for (const g of ALL_SADC_GRADES) {
    c.gradeHours[g] = getGradeTotalAnnualHours(g, c.subjectsByGrade[g], c.code);
  }
}

export function getSadcCountry(code: string): SadcCountryCurriculum {
  return SADC_COUNTRIES.find((c) => c.code === code) || SADC_COUNTRIES[0];
}

export function loadSelectedSadcCountryCode(): string {
  try {
    const saved = localStorage.getItem(SADC_COUNTRY_STORAGE_KEY);
    if (saved && SADC_COUNTRIES.some((c) => c.code === saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'ZA';
}

export function saveSelectedSadcCountryCode(code: string): void {
  try {
    localStorage.setItem(SADC_COUNTRY_STORAGE_KEY, code);
  } catch {
    // ignore storage errors
  }
}

export interface SadcEducationStandard {
  qualificationFramework: string;
  gradingScale: string;
  assessmentSplit: {
    courseworkPct: number;
    examPct: number;
    passMarkPct: number;
    distinctionMarkPct: number;
  };
  standardNote: string;
}

export const SADC_EDUCATION_STANDARDS: Record<string, SadcEducationStandard> = {
  ZA: {
    qualificationFramework: 'NQF (SAQA Levels 1–4 School · 5–10 Tertiary)',
    gradingScale: 'NSC Levels 1–7 (80–100% L7 · 70–79% L6 · 40% pass HL · 30% pass FAL)',
    assessmentSplit: { courseworkPct: 25, examPct: 75, passMarkPct: 40, distinctionMarkPct: 80 },
    standardNote: 'CAPS / DBE / IEB aligned practice mapping: 25% School-Based Assessment (SBA) + 75% Final NSC Examination.',
  },
  ZW: {
    qualificationFramework: 'ZNFQ (Zimbabwe National Qualifications Framework)',
    gradingScale: 'ZIMSEC O-Level A–U (A: 75%+ · B: 65%+ · C: 50%+ Credit Pass)',
    assessmentSplit: { courseworkPct: 30, examPct: 70, passMarkPct: 50, distinctionMarkPct: 75 },
    standardNote: 'ZIMSEC Heritage-Based Curriculum mapping with continuous assessment (CALA/SBA) plus final national papers.',
  },
  BW: {
    qualificationFramework: 'NCQF (Botswana Qualifications Authority)',
    gradingScale: 'BGCSE A*–G (A*: 90%+ · A: 80%+ · C: 60%+ Credit)',
    assessmentSplit: { courseworkPct: 20, examPct: 80, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'BEC / BGCSE outcome-based structure leading to BQA tertiary admission pathways.',
  },
  NA: {
    qualificationFramework: 'NQF (Namibia Qualifications Authority)',
    gradingScale: 'NSSCO / NSSCAS A*–G (A*: 90%+ · A: 80%+ · C: 60%+)',
    assessmentSplit: { courseworkPct: 25, examPct: 75, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'DNEA NSSCO (Gr 11) and NSSCAS (Gr 12) national standards mapped for practice.',
  },
  ZM: {
    qualificationFramework: 'ZQF (Zambia Qualifications Authority)',
    gradingScale: 'ECZ 1–9 Scale (1–2 Distinction · 3–4 Merit · 5–6 Credit · 7–8 Pass)',
    assessmentSplit: { courseworkPct: 20, examPct: 80, passMarkPct: 50, distinctionMarkPct: 75 },
    standardNote: 'ECZ competence-based syllabus with SBA components and School Certificate exit exams.',
  },
  TZ: {
    qualificationFramework: 'NQF / TQF (TCU & NACTE)',
    gradingScale: 'NECTA Divisions I–IV (A: 75%+ · B: 65%+ · C: 45%+ · D: 30%+)',
    assessmentSplit: { courseworkPct: 30, examPct: 70, passMarkPct: 45, distinctionMarkPct: 75 },
    standardNote: 'TIE / NECTA CSEE & ACSEE structure with 30% continuous assessment and 70% national exams.',
  },
  MW: {
    qualificationFramework: 'MNFQ (Malawi Qualifications Framework)',
    gradingScale: 'MANEB 1–9 Points (1–2 Distinction · 3–6 Credit · 7–8 Pass)',
    assessmentSplit: { courseworkPct: 20, examPct: 80, passMarkPct: 45, distinctionMarkPct: 75 },
    standardNote: 'MIE / MANEB MSCE curriculum mapping oriented around continuous tests and national finals.',
  },
  MZ: {
    qualificationFramework: 'QNQ (Quadro Nacional de Qualificações)',
    gradingScale: '0–20 Values (17–20 Excelente · 14–16 Muito Bom · 10+ Aprovado)',
    assessmentSplit: { courseworkPct: 35, examPct: 65, passMarkPct: 50, distinctionMarkPct: 85 },
    standardNote: 'INDE / MINEDH Lusophone 10ª/12ª classe structure using the 0–20 grading scale.',
  },
  AO: {
    qualificationFramework: 'QNQ Angola (INAAREES)',
    gradingScale: '0–20 Valores (16–20 Distinção · 14–15 Bom · 10+ Aprovado)',
    assessmentSplit: { courseworkPct: 40, examPct: 60, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'INIDE / MED II Ciclo Ensino Secundário aligned practice on the 0–20 scale.',
  },
  LS: {
    qualificationFramework: 'LQF (Lesotho Qualifications Framework)',
    gradingScale: 'LGCSE A*–G (A*: 90%+ · A: 80%+ · C: 60%+ Credit)',
    assessmentSplit: { courseworkPct: 20, examPct: 80, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'ECoL LGCSE competency curriculum preparing learners for NUL and technical colleges.',
  },
  SZ: {
    qualificationFramework: 'EQF (Eswatini Qualifications Framework)',
    gradingScale: 'EGCSE A*–G (A*: 90%+ · A: 80%+ · C: 60%+ Credit)',
    assessmentSplit: { courseworkPct: 25, examPct: 75, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'ECOS EGCSE syllabus standard aligned to tertiary admission criteria.',
  },
  MU: {
    qualificationFramework: 'NQF Mauritius (MQA)',
    gradingScale: 'Cambridge SC / HSC A*–E (1–2 Distinction · 3–6 Credit · 7–8 Pass)',
    assessmentSplit: { courseworkPct: 20, examPct: 80, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'MES / NCE / SC / HSC bilingual pathway aligned with Cambridge International standards.',
  },
  MG: {
    qualificationFramework: 'CNC Madagascar (MEN / MESupReS)',
    gradingScale: '0–20 Points (16+ Très Bien · 14+ Bien · 12+ Assez Bien · 10+ Passable)',
    assessmentSplit: { courseworkPct: 30, examPct: 70, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'MEN Baccalauréat Malgache (Lycée) format using the Francophone /20 evaluation scale.',
  },
  SC: {
    qualificationFramework: 'SNQF (Seychelles Qualifications Authority)',
    gradingScale: 'IGCSE / S5–A-Level A*–G (A*: 90%+ · A: 80%+ · C: 60%+ Credit)',
    assessmentSplit: { courseworkPct: 30, examPct: 70, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'SQA / Cambridge trilingual secondary curriculum (Kreol Seselwa, English, French).',
  },
  KM: {
    qualificationFramework: 'Baccalauréat National (ONEC Comores)',
    gradingScale: '0–20 Points (16+ Très Bien · 14+ Bien · 10+ Admis)',
    assessmentSplit: { courseworkPct: 30, examPct: 70, passMarkPct: 50, distinctionMarkPct: 80 },
    standardNote: 'ONEC Francophone & Arabic bilingual lycée standard using the /20 grading scale.',
  },
  CD: {
    qualificationFramework: 'Examen d’État (EPST RDC)',
    gradingScale: 'Percentage & /20 (80%+ Grande Distinction · 70%+ Distinction · 50%+ Satisfaction)',
    assessmentSplit: { courseworkPct: 35, examPct: 65, passMarkPct: 50, distinctionMarkPct: 75 },
    standardNote: 'EPST Humanités Scientifiques/Commerciales/Littéraires leading to the Diplôme d’État.',
  },
};

export function getSadcEducationStandard(code: string): SadcEducationStandard {
  return SADC_EDUCATION_STANDARDS[code] || SADC_EDUCATION_STANDARDS.ZA;
}

export function formatRegionalGradeBand(pct: number, countryCode: string): string {
  switch (countryCode) {
    case 'ZA':
      if (pct >= 80) return 'Level 7 (Outstanding · 80–100%)';
      if (pct >= 70) return 'Level 6 (Meritorious · 70–79%)';
      if (pct >= 60) return 'Level 5 (Substantial · 60–69%)';
      if (pct >= 50) return 'Level 4 (Adequate · 50–59%)';
      if (pct >= 40) return 'Level 3 (Moderate · 40–49%)';
      if (pct >= 30) return 'Level 2 (Elementary · 30–39%)';
      return 'Level 1 (Not Achieved · 0–29%)';
    case 'MZ':
    case 'AO':
    case 'MG':
    case 'KM': {
      const outOf20 = Math.round((pct / 100) * 20 * 10) / 10;
      if (pct >= 80) return `${outOf20}/20 (Très Bien / Distinção)`;
      if (pct >= 70) return `${outOf20}/20 (Bien / Bom)`;
      if (pct >= 50) return `${outOf20}/20 (Passable / Aprovado)`;
      return `${outOf20}/20 (Needs Review)`;
    }
    case 'ZM':
    case 'MW':
      if (pct >= 75) return 'Grade 1–2 (Distinction)';
      if (pct >= 60) return 'Grade 3–4 (Merit)';
      if (pct >= 50) return 'Grade 5–6 (Credit)';
      if (pct >= 40) return 'Grade 7–8 (Pass)';
      return 'Grade 9 (Unsatisfactory)';
    case 'TZ':
      if (pct >= 75) return 'Grade A (Division I range)';
      if (pct >= 65) return 'Grade B (Division II range)';
      if (pct >= 45) return 'Grade C (Division III Credit)';
      if (pct >= 30) return 'Grade D (Pass)';
      return 'Grade F (Fail)';
    case 'CD':
      if (pct >= 80) return `${pct}% (Grande Distinction)`;
      if (pct >= 70) return `${pct}% (Distinction)`;
      if (pct >= 50) return `${pct}% (Satisfaction / Pass)`;
      return `${pct}% (Ajourné)`;
    default:
      if (pct >= 90) return 'A* (Distinction)';
      if (pct >= 80) return 'A (Distinction)';
      if (pct >= 70) return 'B (Merit)';
      if (pct >= 55) return 'C (Credit Pass)';
      if (pct >= 45) return 'D–E (Pass)';
      return 'F–U (Ungraded / Needs Review)';
  }
}

