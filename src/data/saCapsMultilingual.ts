import type { SaCapsGradeKey, SaCapsPhaseKey } from './saCapsCatalog.ts';

export type SaTeachingLanguageId =
  | 'en'
  | 'af'
  | 'zu'
  | 'xh'
  | 'nr'
  | 'nso'
  | 'st'
  | 'tn'
  | 'ss'
  | 've'
  | 'ts';

export type TranslationVerificationStatus =
  | 'curated_reference'
  | 'ai_draft_unverified'
  | 'developing_local_pack'
  | 'needs_fluent_review';

export type BilingualDisplayMode = 'bilingual' | 'target_focus' | 'english_reference';

export interface BilingualUiLabels {
  teachingLanguage: string;
  bilingualMode: string;
  lessonTab: string;
  examplesTab: string;
  exercisesTab: string;
  quizTab: string;
  languageLabTab: string;
  revisionTab: string;
  learningObjectives: string;
  essentialTerminology: string;
  markWeekComplete: string;
  weekCompleted: string;
  nextWeek: string;
  revealSteps: string;
  hideSteps: string;
  showHint: string;
  hideHint: string;
  checkRubric: string;
  hideRubric: string;
  gradeQuiz: string;
  retakeQuiz: string;
  readingSection: string;
  writingSection: string;
  vocabularySection: string;
  generateSupplement: string;
  supplementaryDisclaimer: string;
}

export interface BilingualSubjectTerm {
  id: string;
  domain: 'Mathematics' | 'Sciences' | 'Commerce' | 'Humanities' | 'Languages' | 'Life Skills' | 'Assessment';
  englishTerm: string;
  targetTerm: string;
  englishMeaning: string;
  targetMeaningNote: string;
  verificationStatus: TranslationVerificationStatus;
  culturalOrOrthographyNote?: string;
}

export interface LanguageReadingComprehension {
  id: string;
  titleTarget: string;
  titleEnglish: string;
  phaseFit: SaCapsPhaseKey[];
  passageTarget: string;
  englishSupportSummary: string;
  preservedTerms: Array<{ term: string; gloss: string }>;
  questions: Array<{
    id: string;
    promptTarget: string;
    promptEnglish: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    skillTag: string;
  }>;
  verificationStatus: TranslationVerificationStatus;
}

export interface LanguageWritingExercise {
  id: string;
  title: string;
  focusSkill: 'Sentence Structure' | 'Paragraph Writing' | 'Orthography & Diacritics' | 'Concords & Grammar' | 'Summary & Register';
  instructionsTarget: string;
  instructionsEnglish: string;
  promptExample: string;
  checklist: string[];
  scaffoldHint: string;
  verificationStatus: TranslationVerificationStatus;
}

export interface SaMultilingualPack {
  id: SaTeachingLanguageId;
  name: string;
  nativeName: string;
  family: string;
  isoCode: string;
  orthographySystem: string;
  keyDiacriticsAndSounds: string;
  languageCoverageStatus: {
    uiLabels: 'ready';
    terminologyGlossary: 'curated_core' | 'expanding';
    readingAndWritingLab: 'curated_core' | 'expanding';
    aiLiveSupplements: 'supported_with_qa';
    note: string;
  };
  greetingHeader: string;
  greetingEnglish: string;
  studyTipTarget: string;
  studyTipEnglish: string;
  uiLabels: BilingualUiLabels;
  subjectTerminology: BilingualSubjectTerm[];
  readingActivity: LanguageReadingComprehension;
  writingExercise: LanguageWritingExercise;
  detectionMarkers: {
    strongWords: string[];
    chars?: string[];
    bigrams?: string[];
  };
}

export const SA_11_OFFICIAL_LANGUAGE_IDS: SaTeachingLanguageId[] = [
  'en',
  'af',
  'zu',
  'xh',
  'nr',
  'nso',
  'st',
  'tn',
  'ss',
  've',
  'ts',
];

export const VERIFICATION_STATUS_LABELS: Record<TranslationVerificationStatus, string> = {
  curated_reference: 'Curated reference',
  ai_draft_unverified: 'AI draft — verify with teacher',
  developing_local_pack: 'Core pack active · expanding',
  needs_fluent_review: 'Uncertain — needs fluent review',
};

const EN_BASE_LABELS: BilingualUiLabels = {
  teachingLanguage: 'Teaching Language',
  bilingualMode: 'Display Mode',
  lessonTab: '1. Lesson',
  examplesTab: '2. Examples',
  exercisesTab: '3. Exercises',
  quizTab: '4. Quiz',
  languageLabTab: '5. Language Lab',
  revisionTab: '6. Revision',
  learningObjectives: 'Learning Objectives',
  essentialTerminology: 'Bilingual Subject Terminology',
  markWeekComplete: 'Mark Week Complete',
  weekCompleted: 'Week Completed',
  nextWeek: 'Next ATP Week',
  revealSteps: 'Reveal Solution Steps',
  hideSteps: 'Hide Solution',
  showHint: 'Show Scaffold Hint',
  hideHint: 'Hide Scaffold Hint',
  checkRubric: 'Check Model Solution / Rubric',
  hideRubric: 'Hide Marking Criteria',
  gradeQuiz: 'Grade Weekly Quiz',
  retakeQuiz: 'Retake Weekly Quiz',
  readingSection: 'Reading & Comprehension',
  writingSection: 'Writing & Grammar Practice',
  vocabularySection: 'Vocabulary & Terminology Cards',
  generateSupplement: 'Generate Bilingual Supplement',
  supplementaryDisclaimer: 'Machine-assisted translations must be checked against your teacher and official DBE CAPS texts.',
};

export const SA_MULTILINGUAL_PACKS: Record<SaTeachingLanguageId, SaMultilingualPack> = {
  en: {
    id: 'en',
    name: 'English',
    nativeName: 'English',
    family: 'West Germanic',
    isoCode: 'en-ZA',
    orthographySystem: 'South African English (DBE standard spelling)',
    keyDiacriticsAndSounds: 'Synthetic phonics, digraphs, vowel teams, academic register',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Full CAPS ATP syllabus alignment across Grades R–12 with curated reading, writing, and glossary tools.',
    },
    greetingHeader: 'Welcome to your CAPS learning companion',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Read the key rule first, attempt each example independently, then verify with your classroom notes.',
    studyTipEnglish: 'Read the key rule first, attempt each example independently, then verify with your classroom notes.',
    uiLabels: EN_BASE_LABELS,
    subjectTerminology: [
      { id: 'en_t1', domain: 'Mathematics', englishTerm: 'equation', targetTerm: 'equation', englishMeaning: 'A mathematical statement showing two expressions are equal (=).', targetMeaningNote: 'Maintain exact symbols and variables on both sides.', verificationStatus: 'curated_reference' },
      { id: 'en_t2', domain: 'Mathematics', englishTerm: 'fraction', targetTerm: 'fraction', englishMeaning: 'A part of a whole expressed as numerator over denominator.', targetMeaningNote: 'Always simplify where requested in DBE exams.', verificationStatus: 'curated_reference' },
      { id: 'en_t3', domain: 'Sciences', englishTerm: 'hypothesis', targetTerm: 'hypothesis', englishMeaning: 'A testable prediction explaining a relationship between variables.', targetMeaningNote: 'Must name both independent and dependent variables.', verificationStatus: 'curated_reference' },
      { id: 'en_t4', domain: 'Sciences', englishTerm: 'velocity', targetTerm: 'velocity', englishMeaning: 'Rate of change of displacement (vector quantity with direction).', targetMeaningNote: 'Distinguish from speed (scalar quantity).', verificationStatus: 'curated_reference' },
      { id: 'en_t5', domain: 'Languages', englishTerm: 'inference', targetTerm: 'inference', englishMeaning: 'A reasoned conclusion supported by evidence from the passage.', targetMeaningNote: 'Quote or paraphrase the textual clue directly.', verificationStatus: 'curated_reference' },
      { id: 'en_t6', domain: 'Assessment', englishTerm: 'evidence', targetTerm: 'evidence', englishMeaning: 'Documented facts, data, or quotes supporting a claim.', targetMeaningNote: 'Required in comprehension, History, and Life Sciences.', verificationStatus: 'curated_reference' },
    ],
    readingActivity: {
      id: 'en_read_1',
      titleTarget: 'Reading for Evidence: Checking Water Quality',
      titleEnglish: 'Reading for Evidence: Checking Water Quality',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Learners in a Grade project measured river clarity before and after heavy summer rain. On Monday, when the water was calm, the measuring disc was visible at 45 cm. After Tuesday’s storm washed soil from bare riverbanks into the stream, the disc disappeared at 18 cm. The class concluded that vegetation along riverbanks helps slow runoff and keeps water clearer.',
      englishSupportSummary: 'This short passage contrasts calm water clarity (45 cm) against post-storm runoff (18 cm) to practise evidence-based comprehension.',
      preservedTerms: [
        { term: 'runoff', gloss: 'water flowing over land into rivers after rain' },
        { term: 'clarity', gloss: 'how clear or see-through water is' },
      ],
      questions: [
        {
          id: 'en_rq1',
          promptTarget: 'At what depth did the disc disappear after Tuesday’s storm?',
          promptEnglish: 'At what depth did the disc disappear after Tuesday’s storm?',
          options: ['18 cm', '45 cm', '27 cm', '63 cm'],
          correctIndex: 0,
          explanation: 'The passage directly states that after the storm, the disc disappeared at 18 cm.',
          skillTag: 'Literal Retrieval',
        },
        {
          id: 'en_rq2',
          promptTarget: 'What evidence supports the class’s conclusion about vegetation?',
          promptEnglish: 'What evidence supports the class’s conclusion about vegetation?',
          options: [
            'Bare riverbanks lost soil during the storm, reducing clarity from 45 cm to 18 cm.',
            'The learners enjoyed measuring on Monday.',
            'All rivers are always clear in summer.',
            'No change happened after the rain.',
          ],
          correctIndex: 0,
          explanation: 'Comparing the Monday and Tuesday measurements links bare soil runoff directly to lower clarity.',
          skillTag: 'Inference & Evidence',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'en_wr_1',
      title: 'Structured PEEL Paragraph Practice',
      focusSkill: 'Paragraph Writing',
      instructionsTarget: 'Write 4–5 connected sentences explaining one way to protect clean water in your community using Point, Evidence, Explanation, and Link.',
      instructionsEnglish: 'Write 4–5 connected sentences explaining one way to protect clean water in your community using Point, Evidence, Explanation, and Link.',
      promptExample: 'Point: Protecting riverbank plants keeps drinking water cleaner. Evidence: In our passage, bare soil washed into the river and dropped clarity from 45 cm to 18 cm...',
      checklist: ['State a clear topic sentence (Point)', 'Include one fact or measurement (Evidence)', 'Use a linking word such as therefore or because', 'Check capital letters, spelling, and punctuation'],
      scaffoldHint: 'Start with: "One practical way to keep local water clean is..." then add "For example," and "This matters because..."',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['the', 'and', 'with', 'that', 'which', 'because', 'learners', 'assessment', 'curriculum', 'term', 'week', 'grade', 'mathematics', 'science'],
    },
  },

  af: {
    id: 'af',
    name: 'Afrikaans',
    nativeName: 'Afrikaans',
    family: 'West Germanic',
    isoCode: 'af-ZA',
    orthographySystem: 'AWS (Afrikaanse Woordelys en Spelreëls)',
    keyDiacriticsAndSounds: 'Klinkers & tweeklanke (oe, eu, ui, ou, ei/y), deelteken (ë, ï), kappie (ê, ô, û)',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, CAPS subject glossary, Afrikaans comprehension, and STOMPI writing practice are active. Deep per-week translated lessons use on-demand bilingual generation with quality checks.',
    },
    greetingHeader: 'Welkom by jou CAPS-leermaat',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Lees eers die kernreël, probeer elke voorbeeld self en vergelyk dan met jou klasnotas.',
    studyTipEnglish: 'Read the key rule first, attempt each example yourself, then compare with your class notes.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Onderrigtaal',
      bilingualMode: 'Aansigmodus',
      lessonTab: '1. Les',
      examplesTab: '2. Voorbeelde',
      exercisesTab: '3. Oefeninge',
      quizTab: '4. Vasvra',
      languageLabTab: '5. Taallaboratorium',
      revisionTab: '6. Hersiening',
      learningObjectives: 'Leerdoelwitte',
      essentialTerminology: 'Tweetalige Vakterminologie',
      markWeekComplete: 'Merk Week Voltooi',
      weekCompleted: 'Week Voltooi',
      nextWeek: 'Volgende ATP-week',
      revealSteps: 'Wys Oplossingstappe',
      hideSteps: 'Versteek Oplossing',
      showHint: 'Wys Wenk',
      hideHint: 'Versteek Wenk',
      checkRubric: 'Bekyk Modelantwoord / Rubriek',
      hideRubric: 'Versteek Nasienriglyne',
      gradeQuiz: 'Merk Weeklikse Vasvra',
      retakeQuiz: 'Neem Vasvra Oor',
      readingSection: 'Lees en Begrip',
      writingSection: 'Skryf- en Taaloefening',
      vocabularySection: 'Woordeskat en Terminologie',
      generateSupplement: 'Skep Tweetalige Aanvulling',
      supplementaryDisclaimer: 'Outomatiese vertalings moet deur jou onderwyser en amptelike DBE CAPS-bronne nagegaan word.',
    },
    subjectTerminology: [
      { id: 'af_t1', domain: 'Mathematics', englishTerm: 'equation', targetTerm: 'vergelyking', englishMeaning: 'A mathematical statement showing two expressions are equal (=).', targetMeaningNote: 'Hou die gelykaanteken (=) in balans aan albei kante.', verificationStatus: 'curated_reference' },
      { id: 'af_t2', domain: 'Mathematics', englishTerm: 'fraction', targetTerm: 'breuk', englishMeaning: 'Part of a whole with teller (numerator) over noemer (denominator).', targetMeaningNote: 'Teller bo, noemer onder.', verificationStatus: 'curated_reference' },
      { id: 'af_t3', domain: 'Sciences', englishTerm: 'hypothesis', targetTerm: 'hipotese', englishMeaning: 'A testable prediction linking variables.', targetMeaningNote: 'Noem die onafhanklike en afhanklike veranderlikes.', verificationStatus: 'curated_reference' },
      { id: 'af_t4', domain: 'Sciences', englishTerm: 'velocity', targetTerm: 'snelheid', englishMeaning: 'Rate of change of displacement (vector).', targetMeaningNote: 'Snelheid het rigting; spoed het net grootte.', verificationStatus: 'curated_reference' },
      { id: 'af_t5', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'begripstoets', englishMeaning: 'Reading passage analysis with evidence-based answers.', targetMeaningNote: 'Antwoord in volsinne met eie woorde waar gevra.', verificationStatus: 'curated_reference' },
      { id: 'af_t6', domain: 'Languages', englishTerm: 'summary', targetTerm: 'opsomming', englishMeaning: 'Concise list of main points in own words.', targetMeaningNote: 'Hou streng by die woordtelling.', verificationStatus: 'curated_reference' },
    ],
    readingActivity: {
      id: 'af_read_1',
      titleTarget: 'Leesbegrip: Sorg vir Skoon Water',
      titleEnglish: 'Reading Comprehension: Caring for Clean Water',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Die leerders het Maandag gesien dat die rivier helder was omdat daar baie plante langs die oewer gegroei het. Ná Dinsdag se swaar reën het grond van kaal oewers in die water gespoel en die rivier het modderig geword. Die klas het geleer dat plante help om grond vas te hou en water skoon te hou.',
      englishSupportSummary: 'Die kort leesstuk wys hoe oewerplante help keer dat reën grond in die rivier inspoel.',
      preservedTerms: [
        { term: 'oewer', gloss: 'riverbank' },
        { term: 'modderig', gloss: 'muddy / murky' },
        { term: 'helder', gloss: 'clear (water)' },
      ],
      questions: [
        {
          id: 'af_rq1',
          promptTarget: 'Hoekom was die rivier Maandag helder?',
          promptEnglish: 'Why was the river clear on Monday?',
          options: [
            'Omdat daar baie plante langs die oewer gegroei het.',
            'Omdat dit Maandag gesneeu het.',
            'Omdat die oewers kaal was.',
            'Omdat die leerders dit geverf het.',
          ],
          correctIndex: 0,
          explanation: 'Die eerste sin sê die rivier was helder omdat daar plante langs die oewer gegroei het.',
          skillTag: 'Begripstoets (Letterlik)',
        },
        {
          id: 'af_rq2',
          promptTarget: 'Watter verandering het Dinsdag se reën veroorsaak?',
          promptEnglish: 'What change did Tuesday’s rain cause?',
          options: [
            'Grond het ingespoel en die water het modderig geword.',
            'Die rivier het heeltemal opgedroog.',
            'Daar was geen verandering nie.',
            'Al die plante het verdwyn voor Maandag.',
          ],
          correctIndex: 0,
          explanation: 'Grond van kaal oewers het in die water gespoel en dit modderig gemaak.',
          skillTag: 'Oorsaak en Gevolg',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'af_wr_1',
      title: 'STOMPI-woordorde en Dubbele Ontkenning',
      focusSkill: 'Sentence Structure',
      instructionsTarget: 'Skryf 3 sinne oor wat jy by die skool geleer het. Gebruik STOMPI-woordorde en verander een sin na die verlede tyd (het ... ge-) en een na die ontkennende vorm (nie ... nie).',
      instructionsEnglish: 'Write 3 sentences about what you learned at school using STOMPI word order, past tense (het ... ge-), and double negation (nie ... nie).',
      promptExample: 'Die leerders leer vandag wiskunde in die klas. -> Die leerders het gister wiskunde in die klas geleer.',
      checklist: ['Werkwoord 1 staan in posisie 2 (STOMPI)', 'Gebruik "het ... ge-" korrek vir die verlede tyd', 'Plaas albei "nie" woorde reg in die ontkenning'],
      scaffoldHint: 'Onthou: Subjek – Tyd – Objek – Manier – Plek – Infinitief.',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['die', 'het', 'nie', 'van', 'vir', 'met', 'omdat', 'leerders', 'onderwys', 'wiskunde', 'vergelyking', 'begripstoets', 'opsomming', 'volsinne'],
      chars: ['ë', 'ï', 'ê', 'ô', 'û'],
    },
  },

  zu: {
    id: 'zu',
    name: 'isiZulu',
    nativeName: 'isiZulu',
    family: 'Nguni (Bantu)',
    isoCode: 'zu-ZA',
    orthographySystem: 'Conjunctive orthography (ukubhala ngokuhlanganiswa)',
    keyDiacriticsAndSounds: 'Click consonants (c, q, x), aspirated/breathy stops, noun classes 1–17',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, Nguni/CAPS subject glossary, isiZulu reading comprehension, and concord writing exercise are active. Expanded week-by-week lessons use on-demand generation with back-translation checks.',
    },
    greetingHeader: 'Siyakwamukela kumhlahlandlela wakho we-CAPS',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Funda umthetho wokuqala, zama isibonelo ngasinye wedwa, bese uqhathanisa namanothi ekilasi.',
    studyTipEnglish: 'Read the key rule first, attempt each example on your own, then compare with class notes.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Ulimi Lokufundisa',
      bilingualMode: 'Indlela Yokubuka',
      lessonTab: '1. Isifundo',
      examplesTab: '2. Izibonelo',
      exercisesTab: '3. Imisebenzi',
      quizTab: '4. Imibuzo',
      languageLabTab: '5. Isigaba Solimi',
      revisionTab: '6. Ukubuyekeza',
      learningObjectives: 'Izinjongo Zokufunda',
      essentialTerminology: 'Amagama Eziqondiso (Bilingual)',
      markWeekComplete: 'Maka Iviki Liqedile',
      weekCompleted: 'Iviki Liqedile',
      nextWeek: 'Iviki Elilandelayo',
      revealSteps: 'Veza Izinyathelo Zempendulo',
      hideSteps: 'Fihla Impendulo',
      showHint: 'Veza Ukusiza',
      hideHint: 'Fihla Ukusiza',
      checkRubric: 'Bheka Umhlahlandlela Wempendulo',
      hideRubric: 'Fihla Umhlahlandlela',
      gradeQuiz: 'Maka Imibuzo Yeviki',
      retakeQuiz: 'Phinda Imibuzo',
      readingSection: 'Ukufunda Ngokuqondisisa',
      writingSection: 'Ukubhala Nokulungisa Ulimi',
      vocabularySection: 'Silulumagama Namagama Esifundo',
      generateSupplement: 'Dala Izincazelo Ngezilimi Ezimbili',
      supplementaryDisclaimer: 'Izihumusho ze-AI kumele zihlolwe nguthisha wakho kanye nemibhalo esemthethweni ye-DBE CAPS.',
    },
    subjectTerminology: [
      { id: 'zu_t1', domain: 'Mathematics', englishTerm: 'equation', targetTerm: 'isibalo esilinganayo (equation)', englishMeaning: 'A mathematical statement showing both sides are equal (=).', targetMeaningNote: 'Amacala omabili kumele alingane; keep standard notation alongside isiZulu explanation.', verificationStatus: 'curated_reference' },
      { id: 'zu_t2', domain: 'Mathematics', englishTerm: 'fraction', targetTerm: 'ingxenye (iqhezu)', englishMeaning: 'A part of a whole number (numerator over denominator).', targetMeaningNote: 'Inani eliphezulu (numerator) / inani eliphansi (denominator).', verificationStatus: 'curated_reference' },
      { id: 'zu_t3', domain: 'Sciences', englishTerm: 'hypothesis', targetTerm: 'isilinganiso / umbono ohlolwayo', englishMeaning: 'A testable prediction explaining how variables relate.', targetMeaningNote: 'Original term "hypothesis" retained for NSC examination clarity.', verificationStatus: 'needs_fluent_review', culturalOrOrthographyNote: 'Regional school terminology may vary; confirm preferred term with your teacher.' },
      { id: 'zu_t4', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'ukufunda ngokuqondisisa', englishMeaning: 'Reading a passage with deep understanding and textual evidence.', targetMeaningNote: 'Phendula ngemisho ephelele ngesizulu esihle.', verificationStatus: 'curated_reference' },
      { id: 'zu_t5', domain: 'Languages', englishTerm: 'proverbs and idioms', targetTerm: 'izaga nezisho', englishMeaning: 'Traditional sayings expressing cultural wisdom and figurative meaning.', targetMeaningNote: 'Do not translate literally; preserve cultural context.', verificationStatus: 'curated_reference' },
      { id: 'zu_t6', domain: 'Languages', englishTerm: 'subject concord', targetTerm: 'isivumelwano senhloko', englishMeaning: 'Agreement prefix linking the noun class to the verb.', targetMeaningNote: 'e.g., umfundi uyafunda / abafundi bayafunda (u- / ba-).', verificationStatus: 'curated_reference' },
    ],
    readingActivity: {
      id: 'zu_read_1',
      titleTarget: 'Ukufunda Ngokuqondisisa: Ukunakekela Amanzi',
      titleEnglish: 'Reading Comprehension: Caring for Water',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Abafundi bafunda ukuthi izitshalo ezisemaphethelweni omfula ziyasiza ukugcina amanzi ehlanzekile. Uma lina kakhulu futhi kungekho tshani noma izihlahla, inhlabathi iyageleza ingene emanzini. Ngakho-ke umphakathi kumele uvikele imvelo ukuze amanzi ahlale ephephile.',
      englishSupportSummary: 'Abafundi bahlola indlela izitshalo ezisemaphethelweni omfula ezigcina ngayo amanzi ehlanzekile futhi zivimbe ukukhukhuleka kwenhlabathi.',
      preservedTerms: [
        { term: 'abafundi', gloss: 'learners (Class 2 noun)' },
        { term: 'isitshalo / izitshalo', gloss: 'plant / plants (Class 7/8)' },
        { term: 'inhlabathi', gloss: 'soil / earth' },
      ],
      questions: [
        {
          id: 'zu_rq1',
          promptTarget: 'Yini esiza ukugcina amanzi omfula ehlanzekile ngokwalesi sifundo?',
          promptEnglish: 'What helps keep river water clean according to the passage?',
          options: [
            'Izitshalo ezisemaphethelweni omfula.',
            'Ukungabi namithi noma utshani.',
            'Ukungena kwenhlabathi emanzini.',
            'Ukuvala izikole.',
          ],
          correctIndex: 0,
          explanation: 'Indima yokuqala ichaza ukuthi izitshalo ezisemaphethelweni omfula zisiza ukugcina amanzi ehlanzekile.',
          skillTag: 'Ukufunda Ngokuqondisisa',
        },
        {
          id: 'zu_rq2',
          promptTarget: 'Yisiphi isivumelwano senhloko esisetshenziswe kulo musho: "Abafundi bafunda"?',
          promptEnglish: 'Which subject concord is used in "Abafundi bafunda"?',
          options: ['ba-', 'u-', 'si-', 'zi-'],
          correctIndex: 0,
          explanation: '"Abafundi" is in Noun Class 2 (aba-), so the subject concord attached to "-funda" is "ba-".',
          skillTag: 'Izivumelwano Zenhloko',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'zu_wr_1',
      title: 'Izivumelwano Zenhloko Namabizo (Noun Class Concords)',
      focusSkill: 'Concords & Grammar',
      instructionsTarget: 'Bhala imisho emi-3 ngesiZulu ephelele usebenzisa la mabizo: umfundi, abafundi, izitshalo. Sebenzisa isivumelwano senhloko esifanele (u-, ba-, zi-).',
      instructionsEnglish: 'Write 3 complete isiZulu sentences using: umfundi, abafundi, and izitshalo with matching subject concords (u-, ba-, zi-).',
      promptExample: 'Umfundi uyafunda ekilasini. Abafundi bayabhala encwadini. Izitshalo ziyakhula emhlabathini.',
      checklist: ['Sebenzisa ukubhala ngokuhlanganiswa (conjunctive spacing)', 'Hlola isivumelwano senhloko (u- / ba- / zi-)', 'Faka iziphumulo nosonhlamvukazi abafanele'],
      scaffoldHint: 'Match the prefix of the noun: um- → u-, aba- → ba-, izi- → zi-.',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['abafundi', 'umfundi', 'ukuthi', 'kakhulu', 'ukuze', 'ngakho', 'amanzi', 'izaga', 'nezisho', 'isifundo', 'kumele', 'ngokuqondisisa'],
      bigrams: ['ngok', 'ukuq', 'shl', 'khul'],
    },
  },

  xh: {
    id: 'xh',
    name: 'isiXhosa',
    nativeName: 'isiXhosa',
    family: 'Nguni (Bantu)',
    isoCode: 'xh-ZA',
    orthographySystem: 'Conjunctive orthography (ubhalo oludityanisiweyo)',
    keyDiacriticsAndSounds: 'Click consonants (c, q, x), noun classes (iihlelo zamabizo), tonal distinctions',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, isiXhosa subject glossary, comprehension passage, and concord writing exercise are active. Expanded weekly lessons use AI-assisted bilingual generation with quality checks.',
    },
    greetingHeader: 'Wamkelekile kwisixhobo sakho sokufunda se-CAPS',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Funda umgaqo ongundoqo kuqala, uzame umzekelo ngokwakho phambi kokujonga impendulo.',
    studyTipEnglish: 'Read the key rule first, try the example yourself before checking the answer.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Ulwimi Lokufundisa',
      bilingualMode: 'Indlela Yokubonisa',
      lessonTab: '1. Isifundo',
      examplesTab: '2. Imizekelo',
      exercisesTab: '3. Imisebenzi',
      quizTab: '4. Imibuzo',
      languageLabTab: '5. Igumbi Lolwimi',
      revisionTab: '6. Uhlaziyo',
      learningObjectives: 'Iinjongo Zokufunda',
      essentialTerminology: 'Isigama Sezifundo (Ngeelwimi Ezimbini)',
      markWeekComplete: 'Phawula Iveki Igqityiwe',
      weekCompleted: 'Iveki Igqityiwe',
      nextWeek: 'Iveki Elandelayo',
      revealSteps: 'Bonisa Amanyathelo Empendulo',
      hideSteps: 'Fihla Impendulo',
      showHint: 'Bonisa Uncedo',
      hideHint: 'Fihla Uncedo',
      checkRubric: 'Jonga Imigaqo Yokumakisha',
      hideRubric: 'Fihla Imigaqo',
      gradeQuiz: 'Makisha Imibuzo Yeveki',
      retakeQuiz: 'Phinda Imibuzo',
      readingSection: 'Ukufunda Nokuzwisisa',
      writingSection: 'Ukubhala Negrama',
      vocabularySection: 'Isigama Nesigama Sesifundo',
      generateSupplement: 'Yenza Inkcazelo Ngeelwimi Ezimbini',
      supplementaryDisclaimer: 'Iinguqulelo ezincediswa yi-AI mazihlolwe ngutitshala wakho nangamaxwebhu aseburhulumenteni e-DBE CAPS.',
    },
    subjectTerminology: [
      { id: 'xh_t1', domain: 'Mathematics', englishTerm: 'fraction', targetTerm: 'iqhezu', englishMeaning: 'Part of a whole expressed as numerator over denominator.', targetMeaningNote: 'Inani eliphezulu neliphantsi; retain English exam symbol alongside.', verificationStatus: 'curated_reference' },
      { id: 'xh_t2', domain: 'Mathematics', englishTerm: 'equation', targetTerm: 'uluvo olulinganayo (equation)', englishMeaning: 'Two mathematical expressions set equal (=).', targetMeaningNote: 'Verify preferred school terminology with teacher.', verificationStatus: 'needs_fluent_review' },
      { id: 'xh_t3', domain: 'Languages', englishTerm: 'essay', targetTerm: 'isincoko', englishMeaning: 'Structured multi-paragraph composition with intro, body, conclusion.', targetMeaningNote: 'Isingeniso, isiqu, isiphelo.', verificationStatus: 'curated_reference' },
      { id: 'xh_t4', domain: 'Languages', englishTerm: 'proverbs and idioms', targetTerm: 'amaqhalo nezaci', englishMeaning: 'Cultural proverbs and idiomatic sayings.', targetMeaningNote: 'Explain figurative meaning rather than word-for-word translation.', verificationStatus: 'curated_reference' },
      { id: 'xh_t5', domain: 'Languages', englishTerm: 'subject concord', targetTerm: 'isivumelwano sentloko', englishMeaning: 'Prefix aligning the verb with the subject noun class.', targetMeaningNote: 'e.g., umfundi uyafunda / abafundi bayafunda.', verificationStatus: 'curated_reference' },
      { id: 'xh_t6', domain: 'Assessment', englishTerm: 'evidence', targetTerm: 'ubungqina', englishMeaning: 'Documented facts or quotations supporting a claim.', targetMeaningNote: 'Required in History, Life Sciences, and comprehensions.', verificationStatus: 'curated_reference' },
    ],
    readingActivity: {
      id: 'xh_read_1',
      titleTarget: 'Ukufunda: Ukukhusela Amanzi Oluntu',
      titleEnglish: 'Reading: Protecting Community Water',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Abafundi babona ukuba izityalo ezikunxweme lomlambo zibamba umhlaba xa kunetha imvula eninzi. Xa kungekho zityalo, umhlaba uyahamba uye emanzini uze uwenze amdaka. Ngoko ke ukulondoloza indalo kubalulekile kubomi bethu sonke.',
      englishSupportSummary: 'Learners observe how riverbank vegetation holds soil during heavy rain to keep water from turning muddy.',
      preservedTerms: [
        { term: 'izityalo', gloss: 'plants (Class 8)' },
        { term: 'ubungqina', gloss: 'evidence / proof' },
        { term: 'umlambo', gloss: 'river' },
      ],
      questions: [
        {
          id: 'xh_rq1',
          promptTarget: 'Zenza ntoni izityalo ezikunxweme lomlambo xa kunetha imvula?',
          promptEnglish: 'What do riverbank plants do when it rains?',
          options: [
            'Zibamba umhlaba ukuze amanzi angabi amdaka.',
            'Zenza imvula yome.',
            'Zifihla umlambo wonke.',
            'Azinamsebenzi kwindalo.',
          ],
          correctIndex: 0,
          explanation: 'Isicatshulwa sichaza ukuba izityalo zibamba umhlaba xa kunetha.',
          skillTag: 'Ukufunda Nokuqonda',
        },
        {
          id: 'xh_rq2',
          promptTarget: 'Leliphi igama elithetha "evidence" ngesiXhosa?',
          promptEnglish: 'Which word means "evidence" in isiXhosa?',
          options: ['ubungqina', 'isincoko', 'umlambo', 'iqhalo'],
          correctIndex: 0,
          explanation: '"Ubungqina" means evidence or proof.',
          skillTag: 'Isigama (Vocabulary)',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'xh_wr_1',
      title: 'Isivakalisi nesivumelwano sentloko (Sentence & Concord Practice)',
      focusSkill: 'Concords & Grammar',
      instructionsTarget: 'Bhala imivakalisi emi-3 ngesiXhosa esulungekileyo ngendalo okanye isikolo sakho, usebenzisa izibizo eziquka "umfundi", "abafundi", kunye "nezityalo".',
      instructionsEnglish: 'Write 3 clear isiXhosa sentences about nature or school using "umfundi", "abafundi", and "izityalo".',
      promptExample: 'Umfundi ufunda incwadi yakhe. Abafundi bayabonisana ngobungqina. Izityalo zikhusela umhlaba.',
      checklist: ['Dibanisa izimaphambili ngokuchanekileyo', 'Sebenzisa isivumelwano sentloko esichanekileyo', 'Faka isiphelo somvakalisi (.)'],
      scaffoldHint: 'Class 1 um- → u-, Class 2 aba- → ba-, Class 8 izi- → zi-.',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['ukuba', 'kunye', 'kuba', 'ngoko', 'ubungqina', 'isincoko', 'amaqhalo', 'nezaci', 'imivakalisi', 'utitshala', 'umfundi', 'abafundi'],
      bigrams: ['nxw', 'qha', 'tsh'],
    },
  },

  nr: {
    id: 'nr',
    name: 'isiNdebele',
    nativeName: 'isiNdebele',
    family: 'Nguni (Bantu)',
    isoCode: 'nr-ZA',
    orthographySystem: 'Conjunctive orthography (ukuhlanganisa amagama)',
    keyDiacriticsAndSounds: 'Nguni click and lateral patterns, noun classes (iingaba zamabizo)',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'expanding',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, foundational glossary, reading comprehension, and writing practice are active. Specialist FET terms are expanding — verify AI-assisted drafts with a fluent teacher.',
    },
    greetingHeader: 'Wamukelekile ku-CAPS umhlahlandlela wakho',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Funda umthetho wokuthoma, zama isibonelo ngokwakho ngaphambi kokuqala ipendulo.',
    studyTipEnglish: 'Read the key rule first and try each example yourself before viewing the answer.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Ilimi Lokufundisa',
      bilingualMode: 'Indlela Yokubona',
      lessonTab: '1. Isifundo',
      examplesTab: '2. Izibonelo',
      exercisesTab: '3. Imisebenzi',
      quizTab: '4. Imibuzo',
      languageLabTab: '5. Ilabhorathri Yelimi',
      revisionTab: '6. Ukubuyekeza',
      learningObjectives: 'Iminqopho Yokufunda',
      essentialTerminology: 'Amagama Wesifundo (Ngamalimi Amabili)',
      markWeekComplete: 'Tshwaya Iveke Iqediwe',
      weekCompleted: 'Iveke Iqediwe',
      nextWeek: 'Iveke Elandelako',
      readingSection: 'Ukufunda Nokuzwisisa',
      writingSection: 'Ukubhala Nelimi',
      vocabularySection: 'Amagama Amatjha',
      generateSupplement: 'Yakha Ihlathululo Ngamalimi Amabili',
      supplementaryDisclaimer: 'Ukutjhugulula kwe-AI kufanele kuhlolwe ngutitjhere wakho nemitlolweni ye-DBE CAPS.',
    },
    subjectTerminology: [
      { id: 'nr_t1', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'ukuzwisisa', englishMeaning: 'Understanding written texts and answering with evidence.', targetMeaningNote: 'Phendula ngemitjho epheleleko.', verificationStatus: 'curated_reference' },
      { id: 'nr_t2', domain: 'Languages', englishTerm: 'essay', targetTerm: 'indaba', englishMeaning: 'Structured essay composition.', targetMeaningNote: 'Isingeniso, umzimba, isiphetho.', verificationStatus: 'curated_reference' },
      { id: 'nr_t3', domain: 'Languages', englishTerm: 'proverbs and idioms', targetTerm: 'izaga neentjho', englishMeaning: 'Traditional proverbs and idiomatic phrases.', targetMeaningNote: 'Preserve cultural nuance alongside gloss.', verificationStatus: 'curated_reference' },
      { id: 'nr_t4', domain: 'Languages', englishTerm: 'subject concord', targetTerm: 'iivumelwano zehloko', englishMeaning: 'Agreement prefix linking subject noun class to verb.', targetMeaningNote: 'umfundi uyafunda / abafundi bayafunda.', verificationStatus: 'curated_reference' },
      { id: 'nr_t5', domain: 'Mathematics', englishTerm: 'equation', targetTerm: 'equation (isilinganiso)', englishMeaning: 'Mathematical statement of equality (=).', targetMeaningNote: 'Keep exact English exam term until regional DBE glossary is verified.', verificationStatus: 'needs_fluent_review' },
    ],
    readingActivity: {
      id: 'nr_read_1',
      titleTarget: 'Ukuzwisisa: Ukuphepha Kwamanzi',
      titleEnglish: 'Comprehension: Keeping Water Safe',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Abafundi bafunda ngokuqakatheka kweentjalo ezimila eqadi komlambo. Iintjalo lezi zibamba ihlabathi lokha izulu nalina khulu, zisize amanzi ahlale ahlwengile. Lokha ihlabathi nayingakhukhulwa, abantu neenlwana bahlala baphephile.',
      englishSupportSummary: 'A short isiNdebele reading text showing why plants along a riverbank protect soil and keep water clean.',
      preservedTerms: [
        { term: 'iingaba zamabizo', gloss: 'noun classes' },
        { term: 'iimvumelwano / iivumelwano', gloss: 'concords' },
        { term: 'ukuzwisisa', gloss: 'comprehension' },
      ],
      questions: [
        {
          id: 'nr_rq1',
          promptTarget: 'Zenzani iintjalo ezimila eqadi komlambo?',
          promptEnglish: 'What do plants growing beside the river do?',
          options: [
            'Zibamba ihlabathi lokha izulu nalina khulu.',
            'Zenza amanzi abe yihlabathi.',
            'Zikhandela abafundi ukufunda.',
            'Azisizi ilizwe.',
          ],
          correctIndex: 0,
          explanation: 'Indima itjho bonyana iintjalo zibamba ihlabathi zisize amanzi ahlale ahlwengile.',
          skillTag: 'Ukuzwisisa',
        },
        {
          id: 'nr_rq2',
          promptTarget: 'Ngiliphi igama elitjho "proverbs and idioms" ngesiNdebele?',
          promptEnglish: 'Which phrase means "proverbs and idioms" in isiNdebele?',
          options: ['izaga neentjho', 'indaba', 'ihlabathi', 'isifundo'],
          correctIndex: 0,
          explanation: '"Izaga neentjho" refers to proverbs and idioms.',
          skillTag: 'Amagama (Vocabulary)',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'nr_wr_1',
      title: 'Imitjho Ngobungcono Besivumelwano (Concord Sentences)',
      focusSkill: 'Concords & Grammar',
      instructionsTarget: 'Tlola imitjho emi-3 ngesiNdebele ngokulonda amanzi namkha ukufunda kwakho esikolweni. Sebenzisa amagama athi "umfundi" no-"abafundi".',
      instructionsEnglish: 'Write 3 isiNdebele sentences about water conservation or school using "umfundi" and "abafundi".',
      promptExample: 'Umfundi uyafunda esikolweni. Abafundi bayasizana ngomsebenzi.',
      checklist: ['Hlola ukutloleka kwama-digraph (tj, tl, kh)', 'Sebenzisa iivumelwano zehloko ezifaneleko', 'Qeda umutjho ngongqatjha (.)'],
      scaffoldHint: 'Note isiNdebele "tj" where isiZulu uses "sh" (e.g., iintjalo / ukutshwaya).',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['ngutitjhere', 'ukutjhugulula', 'ukuzwisisa', 'imitjho', 'iintjalo', 'namkha', 'lokha', 'bonyana', 'ihlabathi'],
      bigrams: ['tjh', 'ntj', 'tjw'],
    },
  },

  nso: {
    id: 'nso',
    name: 'Sepedi',
    nativeName: 'Sepedi (Sesotho sa Leboa)',
    family: 'Sotho-Tswana',
    isoCode: 'nso-ZA',
    orthographySystem: 'Disjunctive orthography (mongwalo wo o aroganego)',
    keyDiacriticsAndSounds: 'Diacritic š, digraphs kg, tšh, bj, ph, tlh; Noun classes (Magoro a maina)',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, Sepedi glossary, comprehension passage, and disjunctive orthography writing practice are active. Expanded weekly lessons use AI-assisted bilingual drafts with quality checks.',
    },
    greetingHeader: 'O amogetšwe go mothuši wa gago wa thuto ya CAPS',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Bala molao wa motheo pele, leka mohlala ka bowena gomme o bapetše le dinoutse tša phapoši.',
    studyTipEnglish: 'Read the key rule first, attempt the example yourself, then compare with classroom notes.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Polelo ya go Ruta',
      bilingualMode: 'Mokgwa wa Pontšho',
      lessonTab: '1. Thuto',
      examplesTab: '2. Mehlala',
      exercisesTab: '3. Mešomo',
      quizTab: '4. Potšišo',
      languageLabTab: '5. Phapoši ya Polelo',
      revisionTab: '6. Poeletšo',
      learningObjectives: 'Maikemišetšo a Thuto',
      essentialTerminology: 'Tlotlontšu ya Thuto (Ka Dipolelo tše Pedi)',
      markWeekComplete: 'Swaya Beke e Phethilwe',
      weekCompleted: 'Beke e Phethilwe',
      nextWeek: 'Beke ye e Latelago',
      readingSection: 'Go Bala le Tekolokwešišo',
      writingSection: 'Go Ngwala le Popopolelo',
      vocabularySection: 'Tlotlontšu le Mareo',
      generateSupplement: 'Hlama Tlhalošo ka Dipolelo tše Pedi',
      supplementaryDisclaimer: 'Diphetolelo tša AI di swanetše go lekolwa ke morutiši wa gago le dipuku tša semmušo tša DBE CAPS.',
    },
    subjectTerminology: [
      { id: 'nso_t1', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'tekolokwešišo', englishMeaning: 'Reading comprehension with textual evidence.', targetMeaningNote: 'Araba ka mafoko a feletšego.', verificationStatus: 'curated_reference' },
      { id: 'nso_t2', domain: 'Languages', englishTerm: 'proverbs and idioms', targetTerm: 'diema le dika', englishMeaning: 'Traditional proverbs and figurative idioms.', targetMeaningNote: 'Retain cultural meaning alongside gloss.', verificationStatus: 'curated_reference' },
      { id: 'nso_t3', domain: 'Languages', englishTerm: 'subject concord', targetTerm: 'makgokaganyi a sediri', englishMeaning: 'Disjunctive concord linking noun class to verb.', targetMeaningNote: 'e.g., moithuti o a bala / baithuti ba a bala.', verificationStatus: 'curated_reference' },
      { id: 'nso_t4', domain: 'Mathematics', englishTerm: 'number / digit', targetTerm: 'nomoro / palo', englishMeaning: 'Mathematical quantity or numeral.', targetMeaningNote: 'Keep mathematical symbols intact across languages.', verificationStatus: 'curated_reference' },
      { id: 'nso_t5', domain: 'Sciences', englishTerm: 'hypothesis', targetTerm: 'hypothesis (kgopolo ye e lekwago)', englishMeaning: 'Testable scientific prediction.', targetMeaningNote: 'Check formal Sepedi term with your schoolteacher.', verificationStatus: 'needs_fluent_review' },
    ],
    readingActivity: {
      id: 'nso_read_1',
      titleTarget: 'Tekolokwešišo: Go Šireletša Meetse',
      titleEnglish: 'Comprehension: Protecting Water',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Baithuti ba ithutile gore dimela tše di melago lebopong la noka di thuša go swara mobu ge pula e ena kudu. Ge go se na dimela, mobu o a gogolwa wa tsena ka meetseng. Ka gona, setšhaba se swanetše go šireletša tlhago gore meetse a dule a hlwekile.',
      englishSupportSummary: 'Learners examine how vegetation along a river bank keeps soil from washing into water during heavy rain.',
      preservedTerms: [
        { term: 'moithuti / baithuti', gloss: 'learner / learners' },
        { term: 'tekolokwešišo', gloss: 'comprehension' },
        { term: 'dimela', gloss: 'plants' },
      ],
      questions: [
        {
          id: 'nso_rq1',
          promptTarget: 'Dimela tša lebopong la noka di thuša ka eng?',
          promptEnglish: 'How do plants along the riverbank help?',
          options: [
            'Di thuša go swara mobu gore meetse a hlweke.',
            'Di dira gore pula e se ne.',
            'Di tswalela dikolo.',
            'Ga di thuše selo.',
          ],
          correctIndex: 0,
          explanation: 'Temana e hlaloša gore dimela di swara mobu ge pula e ena kudu.',
          skillTag: 'Tekolokwešišo',
        },
        {
          id: 'nso_rq2',
          promptTarget: 'Ke lekgokaganyi lefe la sediri le le šomišwago go "Baithuti ___ ithutile"?',
          promptEnglish: 'Which subject concord completes "Baithuti ___ ithutile"?',
          options: ['ba', 'o', 'di', 'e'],
          correctIndex: 0,
          explanation: 'Noun class 2 ("baithuti") uses the disjunctive subject concord "ba".',
          skillTag: 'Makgokaganyi a Sediri',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'nso_wr_1',
      title: 'Mongwalo wo o Aroganego (Disjunctive Orthography)',
      focusSkill: 'Orthography & Diacritics',
      instructionsTarget: 'Ngwala mafoko a mararo (3) ka Sepedi o šomiša mantšu a "moithuti", "baithuti", le "tekolokwešišo". Hlokomela go šomiša lediakritiki la š gabotse.',
      instructionsEnglish: 'Write 3 Sepedi sentences using "moithuti", "baithuti", and "tekolokwešišo" with accurate disjunctive spacing and š.',
      promptExample: 'Moithuti o bala puku ya gagwe ka phapošing. Baithuti ba araba tekolokwešišo gabotse.',
      checklist: ['Aroganya makgokaganyi le lediri (disjunctive spacing)', 'Šomiša "š" gabotse (mohlala: šomiša, tekolokwešišo)', 'Bea leswao la kgelo (.) mafelelong'],
      scaffoldHint: 'Unlike Nguni languages, Sepedi writes concords separately: "ba a bala", not "bayabala".',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['tša', 'ye', 'ge', 'gabotse', 'baithuti', 'moithuti', 'tekolokwešišo', 'diema', 'dika', 'swanetše', 'phapoši', 'dipolelo'],
      chars: ['š'],
    },
  },

  st: {
    id: 'st',
    name: 'Sesotho',
    nativeName: 'Sesotho (Southern Sotho)',
    family: 'Sotho-Tswana',
    isoCode: 'st-ZA',
    orthographySystem: 'Disjunctive orthography (SA Sesotho standard)',
    keyDiacriticsAndSounds: 'Clicks q/qh/nq, labial-palatal digraphs tj/tjh, noun classes (Dihlopha tsa mabitso)',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, Sesotho glossary, reading comprehension, and writing practice are active. Full per-week translated lessons use on-demand bilingual generation with quality checks.',
    },
    greetingHeader: 'O amohelehile ho motlatsi wa hao wa thuto ya CAPS',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Bala molao wa bohlokwa pele, leka mohlala ka bowena pele o sheba karabo.',
    studyTipEnglish: 'Read the key rule first and try each example yourself before checking the answer.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Puo ya ho Ruta',
      bilingualMode: 'Mokgwa wa ho Sheba',
      lessonTab: '1. Thuto',
      examplesTab: '2. Mehlala',
      exercisesTab: '3. Dithuto',
      quizTab: '4. Potso',
      languageLabTab: '5. Lab ya Puo',
      revisionTab: '6. Tlhahlobo',
      learningObjectives: 'Maikemisetso a Thuto',
      essentialTerminology: 'Mantswe a Thuto (Ka Dipuo tse Pedi)',
      markWeekComplete: 'Tshwaya Beke e Phethilwe',
      weekCompleted: 'Beke e Phethilwe',
      nextWeek: 'Beke e Latelang',
      readingSection: 'ho Bala le Kutlwisiso',
      writingSection: 'ho Ngola le Puo',
      vocabularySection: 'Tlotlontswe le Mantswe',
      generateSupplement: 'Hlahisa Tlhaloso ka Dipuo tse Pedi',
      supplementaryDisclaimer: 'Diphetolelo tsa AI di lokela ho hlahlojwa ke titjhere ya hao le dibuka tsa semmuso tsa DBE CAPS.',
    },
    subjectTerminology: [
      { id: 'st_t1', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'kutlwisiso', englishMeaning: 'Reading comprehension with textual evidence.', targetMeaningNote: 'Araba ka dipolelo tse felletseng.', verificationStatus: 'curated_reference' },
      { id: 'st_t2', domain: 'Languages', englishTerm: 'essay', targetTerm: 'moqoqo', englishMeaning: 'Structured essay or narrative discussion.', targetMeaningNote: 'Selelekela, mmele, qetello.', verificationStatus: 'curated_reference' },
      { id: 'st_t3', domain: 'Languages', englishTerm: 'subject concord', targetTerm: 'lehokelo la moetsi', englishMeaning: 'Disjunctive concord connecting noun class and verb.', targetMeaningNote: 'moithuti o a bala / baithuti ba a bala.', verificationStatus: 'curated_reference' },
      { id: 'st_t4', domain: 'Mathematics', englishTerm: 'number / fraction', targetTerm: 'palo / karolo', englishMeaning: 'Numeric value or part of a whole.', targetMeaningNote: 'Retain exact symbols & numbers.', verificationStatus: 'curated_reference' },
      { id: 'st_t5', domain: 'Assessment', englishTerm: 'evidence', targetTerm: 'bopaki', englishMeaning: 'Documented facts supporting an answer.', targetMeaningNote: 'Keep exact quotes where needed.', verificationStatus: 'curated_reference' },
    ],
    readingActivity: {
      id: 'st_read_1',
      titleTarget: 'Kutlwisiso: ho Boloka Metsi a Hlwekileng',
      titleEnglish: 'Comprehension: Keeping Water Clean',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Baithuti ba ithutile hore dimela tse lebopong la noka di thusa ho tshwara mobu ha pula e na haholo. Ha ho se na dimela, mobu o kgephoha o kenye ka metsing. Kahoo setjhaba se lokela ho sireletsa tlhaho hore metsi a dule a hlwekile.',
      englishSupportSummary: 'This short Sesotho passage highlights how riverbank plants reduce soil runoff during heavy rain.',
      preservedTerms: [
        { term: 'kutlwisiso', gloss: 'comprehension' },
        { term: 'moqoqo', gloss: 'essay / structured writing' },
        { term: 'bopaki', gloss: 'evidence' },
      ],
      questions: [
        {
          id: 'st_rq1',
          promptTarget: 'Dimela tsa lebopong la noka di thusa ka eng?',
          promptEnglish: 'What do riverbank plants help with?',
          options: [
            'Di thusa ho tshwara mobu hore metsi a hlweke.',
            'Di fedisa pula yohle.',
            'Di senya noka.',
            'Ha di na thuso.',
          ],
          correctIndex: 0,
          explanation: 'Seratswana se bontsha hore dimela di tshwara mobu ha pula e na haholo.',
          skillTag: 'Kutlwisiso',
        },
        {
          id: 'st_rq2',
          promptTarget: 'Ke lentswe lefe le bolelang "essay" ka Sesotho?',
          promptEnglish: 'Which word means "essay" in Sesotho?',
          options: ['moqoqo', 'bopaki', 'mobu', 'palo'],
          correctIndex: 0,
          explanation: '"Moqoqo" is a structured essay composition in Sesotho.',
          skillTag: 'Tlotlontswe',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'st_wr_1',
      title: 'ho Ngola ka Tshebediso e Nepahetseng ya Q/QH',
      focusSkill: 'Orthography & Diacritics',
      instructionsTarget: 'Ngola dipolelo tse 3 ka Sesotho o sebedisa mantswe "moqoqo", "bopaki", le "kutlwisiso". Hlokomela mongolo wa Sesotho sa Afrika Borwa.',
      instructionsEnglish: 'Write 3 Sesotho sentences using "moqoqo", "bopaki", and "kutlwisiso" in standard South African Sesotho orthography.',
      promptExample: 'Baithuti ba ngola moqoqo o nang le bopaki. Kutlwisiso e hloka ho bala ka hloko.',
      checklist: ['Sebedisa "k" le "q" ka nepo (mohlala: moqoqo)', 'Arohanya mahokelo le maetsi (disjunctive spacing)', 'Sebedisa matshwao a puo hantle'],
      scaffoldHint: 'Note SA Sesotho uses "tjh", "tj", "kg", "hl" (not Lesotho "ch", "kh").',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['hore', 'kahoo', 'haholo', 'bopaki', 'moqoqo', 'kutlwisiso', 'ditshomo', 'dithoko', 'setjhaba', 'baithuti', 'lokela'],
      bigrams: ['tjh', 'qoq', 'hlw'],
    },
  },

  tn: {
    id: 'tn',
    name: 'Setswana',
    nativeName: 'Setswana',
    family: 'Sotho-Tswana',
    isoCode: 'tn-ZA',
    orthographySystem: 'Disjunctive orthography (mokwalo o o kgaoganeng)',
    keyDiacriticsAndSounds: 'Circumflex vowels ê/ô, digraphs kg/tl/tsh; Noun classes (Ditlhopha tsa maina)',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, Setswana glossary, reading comprehension, and writing practice are active. Expanded weekly lessons use AI-assisted bilingual drafts with quality checks.',
    },
    greetingHeader: 'O amogetswe mo mothusing wa gago wa thuto ya CAPS',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Buisa molao wa botlhokwa pele, leka sekai ka bowena pele o leba karabo.',
    studyTipEnglish: 'Read the key rule first and try each example before viewing the answer.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Puo ya go Ruta',
      bilingualMode: 'Mokgwa wa Pontsho',
      lessonTab: '1. Thuto',
      examplesTab: '2. Dikai',
      exercisesTab: '3. Ditiro',
      quizTab: '4. Dipotso',
      languageLabTab: '5. Lab ya Puo',
      revisionTab: '6. Poeletso',
      learningObjectives: 'Maikaelelo a Thuto',
      essentialTerminology: 'Mafoko a Thuto (Ka Dipuo tse Pedi)',
      markWeekComplete: 'Tshwaya Beke e Fedile',
      weekCompleted: 'Beke e Fedile',
      nextWeek: 'Beke e e Latelang',
      readingSection: 'Puiso le Tlhaloganyo',
      writingSection: 'Go Kwala le Puo',
      vocabularySection: 'Tlotlofoko le Mareo',
      generateSupplement: 'Dira Tlhaloso ka Dipuo tse Pedi',
      supplementaryDisclaimer: 'Dithanolo tsa AI di tshwanetse go tlhatlhobiwa ke morutabana wa gago le dibuka tsa semmuso tsa DBE CAPS.',
    },
    subjectTerminology: [
      { id: 'tn_t1', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'tlhaloganyo ya puiso', englishMeaning: 'Reading comprehension with textual evidence.', targetMeaningNote: 'Araba ka dipolelo tse di feletseng.', verificationStatus: 'curated_reference' },
      { id: 'tn_t2', domain: 'Languages', englishTerm: 'essay', targetTerm: 'tlhamo', englishMeaning: 'Structured essay composition.', targetMeaningNote: 'Matseno, mmele, bokhutlo.', verificationStatus: 'curated_reference' },
      { id: 'tn_t3', domain: 'Languages', englishTerm: 'proverbs and idioms', targetTerm: 'maele le diane', englishMeaning: 'Traditional proverbs and idiomatic sayings.', targetMeaningNote: 'Keep cultural meaning clear.', verificationStatus: 'curated_reference' },
      { id: 'tn_t4', domain: 'Assessment', englishTerm: 'evidence', targetTerm: 'bosupi', englishMeaning: 'Documented facts or proof.', targetMeaningNote: 'Required across CAPS languages and sciences.', verificationStatus: 'curated_reference' },
      { id: 'tn_t5', domain: 'Mathematics', englishTerm: 'equation', targetTerm: 'equation (tekanyo)', englishMeaning: 'Mathematical statement of equality (=).', targetMeaningNote: 'Confirm preferred classroom Setswana term with teacher.', verificationStatus: 'needs_fluent_review' },
    ],
    readingActivity: {
      id: 'tn_read_1',
      titleTarget: 'Puiso: Go Sireletsa Metsi a Noka',
      titleEnglish: 'Reading: Protecting River Water',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Baithuti ba ithutile gore dimela tse di melang fa thoko ga noka di thusa go tshwara mmu fa pula e na thata. Fa go sena dimela, mmu o a gogolwa mme o kgotlele metsi. Ka jalo setšhaba se tshwanetse go sireletsa tikologo.',
      englishSupportSummary: 'Learners examine how plants next to a river stop soil from polluting the water during heavy rain.',
      preservedTerms: [
        { term: 'tlhaloganyo ya puiso', gloss: 'reading comprehension' },
        { term: 'tlhamo', gloss: 'essay composition' },
        { term: 'bosupi', gloss: 'evidence / proof' },
      ],
      questions: [
        {
          id: 'tn_rq1',
          promptTarget: 'Dimela tsa fa thoko ga noka di thusa jang?',
          promptEnglish: 'How do plants beside the river help?',
          options: [
            'Di tshwara mmu fa pula e na thata.',
            'Di dira gore metsi a kgotlelege.',
            'Di thibela baithuti go buisa.',
            'Ga di thuse tikologo.',
          ],
          correctIndex: 0,
          explanation: 'Temana e bontsha gore dimela di tshwara mmu gore o se kgotlele metsi.',
          skillTag: 'Tlhaloganyo ya Puiso',
        },
        {
          id: 'tn_rq2',
          promptTarget: 'Ke lefoko lefe le le rayang "essay" ka Setswana?',
          promptEnglish: 'Which word means "essay" in Setswana?',
          options: ['tlhamo', 'bosupi', 'tikologo', 'noka'],
          correctIndex: 0,
          explanation: '"Tlhamo" means essay composition in Setswana.',
          skillTag: 'Tlotlofoko',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'tn_wr_1',
      title: 'Ditlhopha tsa Maina le Bokwalo (Noun Classes & Spacing)',
      focusSkill: 'Sentence Structure',
      instructionsTarget: 'Kwala dipolelo di le 3 ka Setswana o dirisa mafoko "moithuti", "tlhamo", le "bosupi". Ela tlhoko go kgaoganya mafoko sentle.',
      instructionsEnglish: 'Write 3 Setswana sentences using "moithuti", "tlhamo", and "bosupi" with proper disjunctive spacing.',
      promptExample: 'Moithuti o kwala tlhamo e e nang le bosupi. Baithuti ba buisa puiso ka kelotlhoko.',
      checklist: ['Dirisa mokwalo o o kgaoganeng', 'Tlhokomela ditlhaka tse di jaaka "tlh" le "tsh"', 'Dira matshwao a puiso sentle'],
      scaffoldHint: 'Setswana uses circumflex vowels ê/ô to distinguish open vs closed vowel sounds in dictionaries.',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['gore', 'thata', 'bosupi', 'tlhamo', 'tlhaloganyo', 'puiso', 'maele', 'diane', 'baithuti', 'tshwanetse', 'sentlê', 'sentle'],
      chars: ['ê', 'ô'],
    },
  },

  ss: {
    id: 'ss',
    name: 'siSwati',
    nativeName: 'siSwati',
    family: 'Nguni (Tekela)',
    isoCode: 'ss-ZA',
    orthographySystem: 'Conjunctive orthography (Tekela phonology)',
    keyDiacriticsAndSounds: 'Tekela patterns -t-, -dv-, -tf- (contrasting with Zunda -z-, -d-, -th-)',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, siSwati glossary, reading comprehension, and Tekela writing practice are active. Expanded weekly lessons use AI-assisted bilingual drafts with quality checks.',
    },
    greetingHeader: 'Wemukelekile kumsiti wakho wekufundza we-CAPS',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Fundza umtsetfo losemcoka kucala, wetame sibonelo ngco uwedvwa ngaphambi kwekubuka imphendvulo.',
    studyTipEnglish: 'Read the key rule first and try each example yourself before checking the answer.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Lulwimi Lwekufundzisa',
      bilingualMode: 'Indlela Yekubuka',
      lessonTab: '1. Sifundvo',
      examplesTab: '2. Tibonelo',
      exercisesTab: '3. Imisebenti',
      quizTab: '4. Imibuto',
      languageLabTab: '5. Siggaba Selulwimi',
      revisionTab: '6. Kubuyeketa',
      learningObjectives: 'Tinhloso Tekufundza',
      essentialTerminology: 'Silulumagama Sesifundvo (Ngetilwimi Letimbili)',
      markWeekComplete: 'Phawula Liviki Licedziwe',
      weekCompleted: 'Liviki Licedziwe',
      nextWeek: 'Liviki Lelilandzelako',
      readingSection: 'Kufundza Nekuvisisa',
      writingSection: 'Kubhala Nelulwimi',
      vocabularySection: 'Silulumagama',
      generateSupplement: 'Yakha Inchazelo Ngetilwimi Letimbili',
      supplementaryDisclaimer: 'Kuhumusha kwe-AI kufanele kuhlolwe nguthishela wakho kanye nemibhalo yemtsetfo ye-DBE CAPS.',
    },
    subjectTerminology: [
      { id: 'ss_t1', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'kuvisisa', englishMeaning: 'Reading comprehension with textual evidence.', targetMeaningNote: 'Phendvula ngemisho lephelele.', verificationStatus: 'curated_reference' },
      { id: 'ss_t2', domain: 'Languages', englishTerm: 'essay', targetTerm: 'indzaba', englishMeaning: 'Narrative or structured essay.', targetMeaningNote: 'Singeno, umtimba, siphetfo.', verificationStatus: 'curated_reference' },
      { id: 'ss_t3', domain: 'Languages', englishTerm: 'proverbs and idioms', targetTerm: 'tisho netaga', englishMeaning: 'Traditional sayings and idioms.', targetMeaningNote: 'Keep figurative meaning intact.', verificationStatus: 'curated_reference' },
      { id: 'ss_t4', domain: 'Languages', englishTerm: 'subject concord', targetTerm: 'tivumelwane tenhloko', englishMeaning: 'Agreement prefix aligning noun class and verb.', targetMeaningNote: 'umfundzi uyafundza / bafundzi bayafundza.', verificationStatus: 'curated_reference' },
      { id: 'ss_t5', domain: 'Assessment', englishTerm: 'evidence', targetTerm: 'bufakazi', englishMeaning: 'Documented facts or proof.', targetMeaningNote: 'Confirm specialist exam gloss with teacher.', verificationStatus: 'needs_fluent_review' },
    ],
    readingActivity: {
      id: 'ss_read_1',
      titleTarget: 'Kuvisisa: Kuvikela Emanti',
      titleEnglish: 'Comprehension: Protecting Water',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Bafundzi bafundza kutsi titjalo letiseceleni kwemfula tisita kubamba umhlabatsi nasetfula imvula lenkhulu. Nangabe kute titjalo, umhlabatsi uyakhukhuleka uye emantini. Ngako-ke umphakatsi kufanele uvikele imvelo.',
      englishSupportSummary: 'A short siSwati passage highlighting how riverbank plants keep soil from washing into rivers.',
      preservedTerms: [
        { term: 'umfundzi / bafundzi', gloss: 'learner / learners' },
        { term: 'kuvisisa', gloss: 'comprehension' },
        { term: 'tisho netaga', gloss: 'idioms and proverbs' },
      ],
      questions: [
        {
          id: 'ss_rq1',
          promptTarget: 'Tisita ngani titjalo letiseceleni kwemfula?',
          promptEnglish: 'How do plants beside the river help?',
          options: [
            'Tisita kubamba umhlabatsi nasetfula imvula.',
            'Tenta umhlabatsi ukhe emanti.',
            'Tivala tikolwa.',
            'Kute lusito lwato.',
          ],
          correctIndex: 0,
          explanation: 'Indzima ichaza kutsi titjalo tibamba umhlabatsi kutsi ungakhukhuleki.',
          skillTag: 'Kuvisisa',
        },
        {
          id: 'ss_rq2',
          promptTarget: 'Nguliphi livi lelisho "learners" ngeSiswati?',
          promptEnglish: 'Which word means "learners" in siSwati?',
          options: ['bafundzi', 'indzaba', 'emanti', 'umhlabatsi'],
          correctIndex: 0,
          explanation: '"Bafundzi" uses the Tekela "dz" pattern for learners.',
          skillTag: 'Silulumagama',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'ss_wr_1',
      title: 'Tivumelwane neTekela (-t-, -dv-, -tf-)',
      focusSkill: 'Orthography & Diacritics',
      instructionsTarget: 'Bhala imisho lemitsatfu ngeSiswati usebentisa emavi "umfundzi", "bafundzi", kanye ne-"kuvisisa".',
      instructionsEnglish: 'Write 3 siSwati sentences using "umfundzi", "bafundzi", and "kuvisisa" observing Tekela spelling.',
      promptExample: 'Umfundzi uyafundza esikolweni. Bafundzi bayabhala indzaba yabo. Kuvisisa kudzinga kunaka.',
      checklist: ['Sebentisa -dz-, -tf-, -t- kahle (siSwati Tekela)', 'Hlanganisa tigaba ngendlela lesesihlokweni', 'Faka timphawu tekubhala'],
      scaffoldHint: 'Compare siSwati "bafundzi / kutsi / emanti" with isiZulu "abafundi / ukuthi / amanzi".',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['kutsi', 'kufanele', 'bafundzi', 'umfundzi', 'kuvisisa', 'indzaba', 'tisho', 'netaga', 'emanti', 'umhlabatsi', 'sifundvo', 'lulwimi'],
      bigrams: ['dz', 'tf', 'dv'],
    },
  },

  ve: {
    id: 've',
    name: 'Tshivenda',
    nativeName: 'Tshivenda',
    family: 'Venda',
    isoCode: 've-ZA',
    orthographySystem: 'Disjunctive orthography with dental/diacritic marks',
    keyDiacriticsAndSounds: 'Dental consonants ḓ, ṱ, ḽ, ṋ, velar nasal ṅ; Noun classes (Zwiga zwa madzina)',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, Tshivenda glossary with authentic diacritics (ḓ, ṱ, ḽ, ṋ, ṅ), reading comprehension, and writing practice are active. Expanded weekly lessons use AI-assisted bilingual drafts with quality checks.',
    },
    greetingHeader: 'No ṱanganedzwa kha muthusi waṋu wa pfunzo ya CAPS',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Vhalani mulayo muhulwane u thoma, ni linge tsumbo nga inwi mune ni sa athu sedza phindulo.',
    studyTipEnglish: 'Read the key rule first and attempt each example yourself before looking at the answer.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Luambo lwa u Guda',
      bilingualMode: 'Nḓila ya u Vhona',
      lessonTab: '1. Pfunzo',
      examplesTab: '2. Tsumbo',
      exercisesTab: '3. Mishumo',
      quizTab: '4. Mbudziso',
      languageLabTab: '5. Lab ya Luambo',
      revisionTab: '6. Ndovhololo',
      learningObjectives: 'Zwinḓila zwa u Guda',
      essentialTerminology: 'Ṱhalusamaipfi ya Pfunzo (Nga Nyambo Mbili)',
      markWeekComplete: 'Swaya Vhege yo Fhela',
      weekCompleted: 'Vhege yo Fhela',
      nextWeek: 'Vhege i Tevhelaho',
      readingSection: 'u Vhala na Pfeseso',
      writingSection: 'u Ṅwala na Luambo',
      vocabularySection: 'Ṱhalusamaipfi',
      generateSupplement: 'Bveledzisa Ṱhalutshedzo nga Nyambo Mbili',
      supplementaryDisclaimer: 'Dziṱhalutshedzo dza AI dzi tea u ṱolwa nga mudededzi waṋu na bugu dza tshiofisi dza DBE CAPS.',
    },
    subjectTerminology: [
      { id: 've_t1', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'pfeseso', englishMeaning: 'Reading comprehension with textual evidence.', targetMeaningNote: 'Fhindulani nga mafhungo o fhelelaho.', verificationStatus: 'curated_reference' },
      { id: 've_t2', domain: 'Languages', englishTerm: 'essay', targetTerm: 'maanea', englishMeaning: 'Structured essay composition.', targetMeaningNote: 'Marangaphanḓa, mutumbu, magumo.', verificationStatus: 'curated_reference' },
      { id: 've_t3', domain: 'Languages', englishTerm: 'proverbs and idioms', targetTerm: 'mirero na maambele', englishMeaning: 'Traditional proverbs and figurative sayings.', targetMeaningNote: 'Preserve cultural nuance.', verificationStatus: 'curated_reference' },
      { id: 've_t4', domain: 'Languages', englishTerm: 'learner / learners', targetTerm: 'mugudi / vhagudi', englishMeaning: 'Student / students.', targetMeaningNote: 'Class 1/2 prefixes mu-/vha-.', verificationStatus: 'curated_reference' },
      { id: 've_t5', domain: 'Assessment', englishTerm: 'evidence', targetTerm: 'vhuṱanzi', englishMeaning: 'Documented proof supporting a claim.', targetMeaningNote: 'Keep exact source citations alongside.', verificationStatus: 'needs_fluent_review' },
    ],
    readingActivity: {
      id: 've_read_1',
      titleTarget: 'Pfeseso: u Tsireledza Maḓi',
      titleEnglish: 'Comprehension: Protecting Water',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Vhagudi vho guda uri zwimela zwi re matungo a mulambo zwi thusa u fara mavu musi mvula i tshi na nga maanḓa. Arali hu si na zwimela, mavu a a kukulwa a dzhena maḓini. Ngauralo tshitshavha tshi tea u tsireledza mupo.',
      englishSupportSummary: 'This short Tshivenda passage explains how riverside plants hold soil and keep river water clean during heavy rain.',
      preservedTerms: [
        { term: 'pfeseso', gloss: 'comprehension' },
        { term: 'maanea', gloss: 'essay writing' },
        { term: 'maḓi', gloss: 'water (note dental ḓ)' },
      ],
      questions: [
        {
          id: 've_rq1',
          promptTarget: 'Zwimela zwi re matungo a mulambo zwi thusa nga mini?',
          promptEnglish: 'How do plants along the riverbank help?',
          options: [
            'Zwi thusa u fara mavu musi mvula i tshi na.',
            'Zwi thivhela maḓi oṱhe.',
            'Zwi ita uri mavu a dzhene maḓini.',
            'A zwi na mushumo.',
          ],
          correctIndex: 0,
          explanation: 'Phara ya u thoma i amba uri zwimela zwi fara mavu uri a si kukulwe.',
          skillTag: 'Pfeseso',
        },
        {
          id: 've_rq2',
          promptTarget: 'Ndi ipfi lifhio line la amba "essay" nga Tshivenda?',
          promptEnglish: 'Which word means "essay" in Tshivenda?',
          options: ['maanea', 'mavu', 'mulambo', 'mupo'],
          correctIndex: 0,
          explanation: '"Maanea" refers to essay writing in Tshivenda.',
          skillTag: 'Ṱhalusamaipfi',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 've_wr_1',
      title: 'u Ṅwala Zwiga zwa Tshivenda (ḓ, ṱ, ḽ, ṋ, ṅ)',
      focusSkill: 'Orthography & Diacritics',
      instructionsTarget: 'Ṅwalani mafhungo mararu (3) nga Tshivenda ni tshi shumisa "vhagudi", "pfeseso", na "maḓi". Ni sedze uri zwiga zwa dzithanzi (ḓ, ṱ, ḽ, ṋ, ṅ) zwo dzula zwavhuḓi.',
      instructionsEnglish: 'Write 3 Tshivenda sentences using "vhagudi", "pfeseso", and "maḓi", paying careful attention to diacritics.',
      promptExample: 'Vhagudi vha khou vhala pfeseso nga maḓi. Mugudi u ṅwala maanea awe.',
      checklist: ['Preserve dental/velar diacritics (ḓ, ṱ, ḽ, ṋ, ṅ)', 'Use disjunctive spacing correctly', 'End every sentence with a full stop'],
      scaffoldHint: 'Never drop the circumflex/under-dot diacritics — they change pronunciation and meaning in Tshivenda.',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['vhagudi', 'mugudi', 'pfeseso', 'maanea', 'mirero', 'maambele', 'dzina', 'mudededzi', 'maḓi', 'tshitshavha', 'zwinḓila'],
      chars: ['ḓ', 'ṱ', 'ḽ', 'ṋ', 'ṅ'],
    },
  },

  ts: {
    id: 'ts',
    name: 'Xitsonga',
    nativeName: 'Xitsonga',
    family: 'Tsonga (Tswa-Ronga)',
    isoCode: 'ts-ZA',
    orthographySystem: 'Disjunctive orthography (matsalelo ya Xitsonga)',
    keyDiacriticsAndSounds: 'Clusters nhl, tsh, dz, x /ʃ/; Noun classes (Mintlawa ya maviti)',
    languageCoverageStatus: {
      uiLabels: 'ready',
      terminologyGlossary: 'curated_core',
      readingAndWritingLab: 'curated_core',
      aiLiveSupplements: 'supported_with_qa',
      note: 'Core bilingual UI, Xitsonga glossary, reading comprehension, and writing practice are active. Expanded weekly lessons use AI-assisted bilingual drafts with quality checks.',
    },
    greetingHeader: 'Mi amukeriwile eka mupfuni wa n’wina wa dyondzo ya CAPS',
    greetingEnglish: 'Welcome to your CAPS learning companion',
    studyTipTarget: 'Hlaya nawu lowukulu ku sungula, ringeta xikombiso hi wexe u nga si languta nhlamulo.',
    studyTipEnglish: 'Read the key rule first and attempt each example yourself before checking the answer.',
    uiLabels: {
      ...EN_BASE_LABELS,
      teachingLanguage: 'Ririmi ro Dyondzisa',
      bilingualMode: 'Ndlela yo Kombisa',
      lessonTab: '1. Dyondzo',
      examplesTab: '2. Swikombiso',
      exercisesTab: '3. Mintirho',
      quizTab: '4. Swivutiso',
      languageLabTab: '5. Lab ya Ririmi',
      revisionTab: '6. Nhlelo',
      learningObjectives: 'Swikongomelo swa Dyondzo',
      essentialTerminology: 'Ntivomarito ya Dyondzo (Hi Tindzimi Timbirhi)',
      markWeekComplete: 'Fungha Vhiki ri Hetile',
      weekCompleted: 'Vhiki ri Hetile',
      nextWeek: 'Vhiki leri Landzelaka',
      readingSection: 'Ku Hlaya na Ntwisiso',
      writingSection: 'Ku Tsala na Ririmi',
      vocabularySection: 'Ntivomarito',
      generateSupplement: 'Tumbuluxa Nhlamuselo hi Tindzimi Timbirhi',
      supplementaryDisclaimer: 'Vuhundzuluxeri bya AI byi fanele ku kamberiwa hi mudyondzisi wa wena na tibuku ta ximfumo ta DBE CAPS.',
    },
    subjectTerminology: [
      { id: 'ts_t1', domain: 'Languages', englishTerm: 'comprehension', targetTerm: 'ntwisiso', englishMeaning: 'Reading comprehension with textual evidence.', targetMeaningNote: 'Hlamula hi swivulwa leswi hetisekeke.', verificationStatus: 'curated_reference' },
      { id: 'ts_t2', domain: 'Languages', englishTerm: 'essay', targetTerm: 'xitsalwana', englishMeaning: 'Structured essay composition.', targetMeaningNote: 'Manghenelo, miri, mahetelelo.', verificationStatus: 'curated_reference' },
      { id: 'ts_t3', domain: 'Languages', englishTerm: 'proverbs and idioms', targetTerm: 'swivuriso ni swigarhi', englishMeaning: 'Traditional proverbs and figurative sayings.', targetMeaningNote: 'Preserve cultural imagery and meaning.', verificationStatus: 'curated_reference' },
      { id: 'ts_t4', domain: 'Languages', englishTerm: 'learner / learners', targetTerm: 'mudyondzi / vadyondzi', englishMeaning: 'Student / students.', targetMeaningNote: 'Class 1/2 prefix mu-/va-.', verificationStatus: 'curated_reference' },
      { id: 'ts_t5', domain: 'Assessment', englishTerm: 'evidence', targetTerm: 'vumbhoni', englishMeaning: 'Documented facts or proof.', targetMeaningNote: 'Verify specialist exam phrasing with teacher.', verificationStatus: 'needs_fluent_review' },
    ],
    readingActivity: {
      id: 'ts_read_1',
      titleTarget: 'Ntwisiso: Ku Hlayisa Mati ya Nambu',
      titleEnglish: 'Comprehension: Protecting River Water',
      phaseFit: ['foundation', 'intermediate', 'senior', 'fet'],
      passageTarget: 'Vadyondzi va dyondzile leswaku swimilana leswi nga etlhelo ka nambu swi pfuna ku khoma misava loko mpfula yi na ngopfu. Loko ku nga ri na swimilana, misava yi khuluka yi nghena ematini. Hikokwalaho vaaka-tiko va fanele ku sirhelela ntumbuluko.',
      englishSupportSummary: 'A short Xitsonga reading text explaining how riverbank vegetation keeps soil from polluting the river.',
      preservedTerms: [
        { term: 'vadyondzi', gloss: 'learners (Class 2)' },
        { term: 'ntwisiso', gloss: 'comprehension' },
        { term: 'xitsalwana', gloss: 'essay composition' },
      ],
      questions: [
        {
          id: 'ts_rq1',
          promptTarget: 'Swimilana swa etlhelo ka nambu swi pfuna yini?',
          promptEnglish: 'What do plants beside the river help with?',
          options: [
            'Swi pfuna ku khoma misava loko mpfula yi na.',
            'Swi siva mati hinkwawo.',
            'Swi endla leswaku mpfula yi nga ni.',
            'A swi na mpfuno.',
          ],
          correctIndex: 0,
          explanation: 'Ndzimana yi vula leswaku swimilana swi khoma misava leswaku yi nga khuluki.',
          skillTag: 'Ntwisiso',
        },
        {
          id: 'ts_rq2',
          promptTarget: 'Hi rihi rito leri vulaka "essay" hi Xitsonga?',
          promptEnglish: 'Which word means "essay" in Xitsonga?',
          options: ['xitsalwana', 'misava', 'nambu', 'mpfula'],
          correctIndex: 0,
          explanation: '"Xitsalwana" means essay composition in Xitsonga.',
          skillTag: 'Ntivomarito',
        },
      ],
      verificationStatus: 'curated_reference',
    },
    writingExercise: {
      id: 'ts_wr_1',
      title: 'Ku Tsala Swivulwa swa Xitsonga (Disjunctive Practice)',
      focusSkill: 'Sentence Structure',
      instructionsTarget: 'Tsala swivulwa swinharhu (3) hi Xitsonga u tirhisa marito "mudyondzi", "ntwisiso", na "xitsalwana".',
      instructionsEnglish: 'Write 3 Xitsonga sentences using "mudyondzi", "ntwisiso", and "xitsalwana".',
      promptExample: 'Mudyondzi u hlaya ntwisiso hi vukheta. Vadyondzi va tsala xitsalwana xa vona.',
      checklist: ['Tirhisa matsalelo ya Xitsonga lama nga saseka (sw, nhl, tsh)', 'Hambanyisa swivulavuri ni riendli', 'Hoxa swikoweto swo tsala'],
      scaffoldHint: 'In Xitsonga, "x" represents the "sh" sound (e.g., xitsalwana, xikombiso).',
      verificationStatus: 'curated_reference',
    },
    detectionMarkers: {
      strongWords: ['leswaku', 'hikokwalaho', 'vadyondzi', 'mudyondzi', 'ntwisiso', 'xitsalwana', 'swivuriso', 'swigarhi', 'ntumbuluko', 'fanele', 'tindzimi', 'dyondzo'],
      bigrams: ['nhl', 'swi', 'xits'],
    },
  },
};

export const SA_11_MULTILINGUAL_PACK_LIST: SaMultilingualPack[] = SA_11_OFFICIAL_LANGUAGE_IDS.map(
  (id) => SA_MULTILINGUAL_PACKS[id]
);

export function isOfficial11LanguageId(val?: string | null): val is SaTeachingLanguageId {
  return Boolean(val && SA_11_OFFICIAL_LANGUAGE_IDS.includes(val as SaTeachingLanguageId));
}

export function getMultilingualPack(languageId?: string | null): SaMultilingualPack {
  if (isOfficial11LanguageId(languageId)) {
    return SA_MULTILINGUAL_PACKS[languageId];
  }
  return SA_MULTILINGUAL_PACKS.en;
}

export function getRelevantTerminology(
  languageId: SaTeachingLanguageId,
  subjectGroup: string,
  subjectName: string
): BilingualSubjectTerm[] {
  const pack = getMultilingualPack(languageId);
  const groupLow = `${subjectGroup} ${subjectName}`.toLowerCase();
  const preferredDomain: BilingualSubjectTerm['domain'] | null =
    groupLow.includes('math') ? 'Mathematics'
    : groupLow.includes('science') || groupLow.includes('agri') ? 'Sciences'
    : groupLow.includes('commerce') || groupLow.includes('account') ? 'Commerce'
    : groupLow.includes('language') ? 'Languages'
    : groupLow.includes('life') ? 'Life Skills'
    : groupLow.includes('human') || groupLow.includes('hist') || groupLow.includes('geog') ? 'Humanities'
    : null;

  return [...pack.subjectTerminology].sort((a, b) => {
    const scoreA = a.domain === preferredDomain ? 2 : a.domain === 'Assessment' ? 1 : 0;
    const scoreB = b.domain === preferredDomain ? 2 : b.domain === 'Assessment' ? 1 : 0;
    return scoreB - scoreA;
  });
}

export function formatPhaseShortLabel(grade: SaCapsGradeKey): SaCapsPhaseKey {
  if (grade === 'grade_r' || grade === 'grade_1' || grade === 'grade_2' || grade === 'grade_3') return 'foundation';
  if (grade === 'grade_4' || grade === 'grade_5' || grade === 'grade_6') return 'intermediate';
  if (grade === 'grade_7' || grade === 'grade_8' || grade === 'grade_9') return 'senior';
  return 'fet';
}
