import {
  getCapsGradeMeta,
  getCapsSubjectDisplayTitle,
  getCapsWeeklyHours,
  getLanguageSpec,
  SA_CAPS_SUBJECT_TEMPLATES,
  type SaCapsGradeKey,
  type SaCapsSubjectSpec,
  type SaOfficialLanguageSpec,
} from './saCapsCatalog.ts';

export type CapsDifficultyTier = 'scaffolded' | 'standard' | 'extension';
export type CapsLessonVerificationStatus = 'checked' | 'not_yet_checked';

export interface CapsLessonVerificationMeta {
  verificationStatus: CapsLessonVerificationStatus;
  sourceRef?: string;
  lastChecked?: string;
}

export interface NonLanguageLessonStructure {
  heading: string;
  shortExplanation: string;
  glossaryTerms: Array<{
    term: string;
    meaning: string;
    example?: string;
  }>;
  visual: {
    title: string;
    caption: string;
    kind: 'animated_arithmetic_sequence' | 'animated_concept' | 'diagram';
    initialA?: number;
    initialD?: number;
    sequenceTerms?: number[];
  };
  keyFormulaRule?: {
    hasFormula: boolean;
    formula?: string;
    secondaryFormula?: string;
    ruleStatement: string;
    symbolsExplained: Array<{
      symbol: string;
      name: string;
      explanation: string;
      example: string;
      unitOrType?: string;
    }>;
    conditions?: string[];
  };
  shortExercise: {
    title: string;
    prompt: string;
    subQuestions: Array<{
      id: string;
      label: string;
      question: string;
      hints?: string[];
      modelAnswer: string;
      markingMemoCriteria: string;
    }>;
  };
  oneScreenSummary: {
    title: string;
    takeaways: string[];
    formulaSummary?: string[];
    examPitfallToAvoid: string;
    quickSelfCheckQuestion: string;
    quickSelfCheckAnswer: string;
  };
}

/**
 * Only lessons whose topics and answers have been explicitly verified against
 * the official DBE CAPS Annual Teaching Plan (ATP) and/or official DBE NSC
 * marking memos belong here. Language lessons always remain 'not_yet_checked'.
 */
const CHECKED_LESSON_REGISTRY: Record<string, { sourceRef: string; lastChecked: string }> = {
  'grade_12::fet_maths::T1W1': {
    sourceRef: 'DBE CAPS Gr 12 ATP 2024 · NSC Nov 2023 Paper 1 Memo Q2',
    lastChecked: '2026-12-30',
  },
};

export function getLessonVerificationMeta(
  lessonKey: string,
  isLanguage: boolean
): CapsLessonVerificationMeta {
  if (isLanguage) {
    return { verificationStatus: 'not_yet_checked' };
  }
  const entry = CHECKED_LESSON_REGISTRY[lessonKey];
  if (!entry) {
    return { verificationStatus: 'not_yet_checked' };
  }
  return {
    verificationStatus: 'checked',
    sourceRef: entry.sourceRef,
    lastChecked: entry.lastChecked,
  };
}

export interface CapsWorkedExample {
  id: string;
  title: string;
  prompt: string;
  steps: string[];
  answer: string;
  takeaway: string;
}

export interface CapsTieredActivity {
  id: string;
  tier: CapsDifficultyTier;
  tierLabel: string;
  title: string;
  instructions: string;
  scaffoldHint: string;
  modelSolution: string;
  estimatedMinutes: number;
}

export interface CapsQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  skillTag: string;
  marks: number;
}

export interface CapsWeeklyLessonPackage {
  key: string;
  grade: SaCapsGradeKey;
  gradeLabel: string;
  phaseLabel: string;
  subjectId: string;
  subjectTitle: string;
  languageId?: string;
  languageSpec?: SaOfficialLanguageSpec;
  term: 1 | 2 | 3 | 4;
  weekInTerm: number;
  annualWeek: number;
  atpTopic: string;
  capsStrand: string;
  weekType: 'teaching' | 'sba' | 'revision' | 'exam_prep';
  recommendedHoursThisWeek: number;
  supplementaryNote: string;
  learningObjectives: string[];
  lessonSections: Array<{ heading: string; body: string; keyRule: string }>;
  keyTerms: Array<{ term: string; meaning: string }>;
  workedExamples: CapsWorkedExample[];
  activities: CapsTieredActivity[];
  quiz: CapsQuizQuestion[];
  revisionChecklist: string[];
  activeRecallPrompts: string[];
  verificationStatus: CapsLessonVerificationStatus;
  sourceRef?: string;
  lastChecked?: string;
  structuredLesson?: NonLanguageLessonStructure;
}

interface AtpTopicEntry {
  topic: string;
  strand: string;
  weekType?: CapsWeeklyLessonPackage['weekType'];
  verificationStatus: CapsLessonVerificationStatus;
  sourceRef?: string;
  lastChecked?: string;
}

/**
 * 10-week Term ATP sequences per (grade, subjectFamily/subjectId, term).
 * Every grade R–12 progresses strictly in DBE CAPS ATP teaching order across Terms 1–4.
 */
type FourTermPlan = [string[], string[], string[], string[]];

const FOUNDATION_MATHS_BY_GRADE: Record<'grade_r' | 'grade_1' | 'grade_2' | 'grade_3', FourTermPlan> = {
  grade_r: [
    ['One-to-one correspondence & counting 1–5', 'Matching & sorting by colour and size', 'Comparing big/small and long/short', 'Recognising circle, square & triangle', 'Repeating 2-element patterns', 'Counting 1–7 in daily routines', 'Positional words: in, on, under', 'Collecting & sorting classroom objects', 'Capacity: full & empty play', 'Term 1 Foundation Check: Numbers 1–7 & Shapes'],
    ['Counting forward & backward 1–10', 'Subitising dots 1–5 without counting', 'Ordering numbers 1–10 on a number line', 'More, less & equal with counters', '2D shapes in everyday objects', 'Copying & extending ABAB/AABB patterns', 'Comparing mass: heavy & light', 'Days of the week & daily time sequence', 'Simple picture graphs (weather/fruit)', 'Term 2 Observation Review: Counting & Sorting'],
    ['Addition stories up to 5 with objects', 'Subtraction stories up to 5 (taking away)', 'Counting up to 15 orally & with claps', 'Sharing equally between 2 friends', '3D objects: ball, box & cylinder play', 'Measuring length with handspans & feet', 'Money awareness: play coins R1, R2, R5', 'Patterns in movement, rhythm & beads', 'Comparing containers (holds more/less)', 'Term 3 Readiness Check: Number Stories & Space'],
    ['Counting 1–20 & number recognition 1–10', 'Combining & breaking down numbers 1–10', 'Solving practical word problems up to 10', 'Symmetry in nature & folded paper', 'Estimating & counting small groups', 'Time: morning, afternoon, evening & seasons', 'Pictograph sorting (favourite animals)', 'Building simple models from 3D boxes', 'Consolidation of Grade R number sense', 'Grade R Exit Readiness Celebration'],
  ],
  grade_1: [
    ['Baseline counting 1–20 & number names 1–5', 'Comparing & ordering numbers 1–10', 'Addition & subtraction facts up to 5', 'Geometric patterns (copy & extend)', '3D objects: ball shapes & box shapes', 'Position, orientation & views', 'Time: sequencing daily events & days', 'Collecting & sorting objects into categories', 'Data: representing sorted objects in pictographs', 'Term 1 SBA & Consolidation (Number Range 1–10)'],
    ['Counting forwards/backwards up to 50', 'Place value foundations: 10s and 1s (11–20)', 'Addition & subtraction up to 10 (number line)', 'Doubling & halving within 10', 'Repeated addition leading to 2s & 5s', '2D shapes: circles, triangles & squares', 'Length: non-standard units (pencils, spans)', 'Mass: balancing scale heavy vs light', 'Money: SA coins 10c, 20c, 50c, R1, R2, R5', 'Term 2 SBA Assessment & Mid-Year Consolidation'],
    ['Counting 1–80 & skip counting in 2s, 5s, 10s', 'Place value & decomposing numbers 11–15', 'Addition & subtraction up to 15', 'Number patterns: extending sequences to 80', 'Word problems: joining, separating & comparing', 'Symmetry in 2D shapes', 'Capacity & volume (cups & spoons)', 'Time: months of the year & birthdays', 'Pictographs with one-to-one correspondence', 'Term 3 SBA Practical & Oral Check'],
    ['Counting forwards & backwards up to 100', 'Place value decomposition 11–19 (10 + units)', 'Addition & subtraction fluently up to 20', 'Equal sharing & grouping up to 20', 'Money totals & change within R20', '3D objects & 2D faces consolidation', 'Data handling: reading simple bar/pictographs', 'Mental maths bonds to 10 & 20', 'Year-end number sense & shape revision', 'Term 4 Final SBA & Grade 2 Readiness'],
  ],
  grade_2: [
    ['Counting 1–100 & skip counting in 2s, 5s, 10s, 3s, 4s', 'Place value: tens & units up to 50', 'Addition & subtraction up to 50 (bridging 10)', 'Number bonds & inverse operations to 20', 'Geometric patterns & growing sequences', '2D shapes: rectangles, circles, triangles', 'Time: telling half-past & o’clock on analogue clock', 'Length in metres (1 m benchmark)', 'Data: pictographs & tally marks', 'Term 1 SBA & Baseline Consolidation'],
    ['Counting to 150 & ordering 2-digit numbers', 'Decomposing 2-digit numbers up to 99', 'Addition & subtraction with 2-digit numbers (to 75)', 'Multiplication as repeated addition (×2, ×5, ×10)', 'Division as grouping & sharing (within 50)', 'Fractions: halves & quarters of shapes/sets', '3D objects: spheres, prisms, cylinders & cones', 'Mass in kilograms (kg)', 'SA Money: R10, R20, R50 notes & coins', 'Term 2 Mid-Year SBA & Mental Fluency Check'],
    ['Counting to 180 & number patterns (+2, +3, +4, +5, +10)', 'Addition & subtraction up to 99 without/with carry', 'Multiplication tables ×2, ×3, ×4, ×5, ×10', 'Fractions: thirds & fifths in diagrams', 'Line symmetry & position on a grid', 'Time: quarter-past & quarter-to; calendars', 'Capacity in litres (l)', 'Bar graphs & interpreting data questions', 'Multi-step word problems up to 99', 'Term 3 SBA Investigation & Revision'],
    ['Counting forwards/backwards up to 200', 'Place value & expanded notation to 99', 'Fluency in all 4 operations within 99', 'Money: calculating totals & change to R99', 'Revision of 2D/3D shapes & symmetry', 'Measurement review: m, kg, l & time', 'Data handling: creating & reading bar graphs', 'Mental maths speed & accuracy', 'Consolidation of Grade 2 Core Concepts', 'Term 4 Final SBA & Grade 3 Readiness'],
  ],
  grade_3: [
    ['Counting to 200+ & skip counting (2s, 3s, 4s, 5s, 10s, 20s, 50s, 100s)', 'Place value: hundreds, tens & units up to 500', 'Addition & subtraction up to 400 (breaking down)', 'Multiplication & division links (×2, ×3, ×4, ×5, ×10)', 'Numeric & geometric patterns', '2D shapes: straight vs curved sides, pentagons, hexagons', 'Time: reading analogue & digital to 5 minutes', 'Length: metres & centimetres (m, cm)', 'Data handling: tally tables & bar graphs', 'Term 1 SBA & Diagnostic Consolidation'],
    ['Counting & ordering numbers up to 750', 'Rounding off to the nearest 10', 'Addition & subtraction up to 750 (vertical/breaking down)', 'Multiplication 2-digit × 1-digit (up to 75)', 'Division with remainders in word problems', 'Fractions: halves, quarters, thirds, fifths, eighths', '3D objects: pyramids, cones, prisms & cylinders', 'Mass in kg & g; Capacity in l & ml', 'Money: rand & cents to R500 with change', 'Term 2 Mid-Year SBA & Problem Solving Check'],
    ['Counting & comparing numbers up to 999', 'Expanded notation & place value (HTU to 999)', 'Addition & subtraction up to 999', 'Multiplication & division within 100 (×6, ×7, ×8, ×9)', 'Perimeter of 2D shapes using grids', 'Area using square units / tiling', 'Symmetry & direction (compass/views)', 'Time: elapsed time in hours & minutes', 'Data: interpreting tables & double pictographs', 'Term 3 SBA Project & Consolidation'],
    ['Counting to 1000 & odd/even/rounding review', 'All 4 operations up to 999 with inverse checking', 'Comparing & adding unitary fractions', 'Money & budgeting word problems', 'Measurement conversions (cm/m, g/kg, ml/l)', 'Geometry & symmetry revision', 'Multi-step CAPS word problem workshop', 'Mental mathematics fluency sprint', 'Grade 3 Core Concepts Revision', 'Term 4 Final SBA & Intermediate Transition'],
  ],
};

const INTERMEDIATE_MATHS_BY_GRADE: Record<'grade_4' | 'grade_5' | 'grade_6', FourTermPlan> = {
  grade_4: [
    ['Whole numbers to 10 000: place value & rounding (10, 100, 1000)', 'Addition & subtraction of 4-digit numbers', 'Number sentences & inverse operations', 'Time: 12-hour & 24-hour clocks, calendars', 'Properties of 2D shapes (polygons, angles)', 'Numeric patterns & input-output flow diagrams', 'Data handling: tally marks, pictographs & bar graphs', 'Multiplication of 2-digit × 1-digit numbers', 'Division of 2-digit ÷ 1-digit numbers', 'Term 1 SBA Test & Consolidation'],
    ['Whole numbers: comparing & ordering to 10 000', 'Multiplication: 2-digit × 2-digit (grid/breaking down)', 'Division: 3-digit ÷ 1-digit (clue board)', 'Common fractions: halves to eighths & equivalent forms', 'Comparing & ordering fractions on number line', 'Length: mm, cm, m, km & conversions', 'Geometric patterns & shape sequences', 'Properties of 3D objects (prisms & pyramids)', 'Symmetry & transformations (translations)', 'Term 2 Controlled Exam Prep & SBA'],
    ['Capacity & volume: millilitres & litres (ml, l)', 'Common fractions: addition with like denominators', 'Whole numbers to 10 000: multi-step operations', 'Viewing 3D objects (front, top, side views)', 'Transformations & tessellations', 'Mass: grams & kilograms (g, kg)', 'Temperature & reading thermometers', 'Numeric patterns & rules in tables', 'Data cycle: questionnaire to pie/bar interpretation', 'Term 3 SBA Project & Consolidation'],
    ['Whole numbers: fluency across all 4 operations', 'Perimeter, area & volume using square grids', 'Position & movement on alpha-numeric grids', 'Probability: simple coin & dice experiments', 'Number sentences & unknown box equations', 'Measurement conversions & word problems', 'Fractions & money problem solving', 'Term 4 Revision: Numbers & Algebra', 'Term 4 Revision: Geometry, Measurement & Data', 'Term 4 Final Controlled Examination'],
  ],
  grade_5: [
    ['Whole numbers up to 6 digits (100 000+): place value & rounding (5, 10, 100, 1000)', 'Addition & subtraction of 5-digit numbers', 'Number sentences & order of operations', 'Numeric patterns: constant difference & flow diagrams', 'Time: reading timetables & calculating elapsed time', 'Properties of 2D shapes: triangles, quadrilaterals, angles', 'Data handling: grouped data & bar graphs', 'Multiplication: 3-digit × 2-digit numbers', 'Division: 3-digit ÷ 2-digit numbers', 'Term 1 SBA Assignment & Test'],
    ['Whole numbers to 6 digits: estimation & checking', 'Multiplication & division word problems', 'Common fractions: equivalent fractions & tenths/hundredths', 'Adding & subtracting fractions (same/related denominators)', 'Length conversions (mm, cm, m, km) & perimeter', 'Properties of 3D objects: faces, edges & vertices', 'Geometric patterns & rules in tables', 'Symmetry & 2D transformations (rotation/reflection)', 'Temperature & interpreting negative temperatures', 'Term 2 Mid-Year Controlled Examination'],
    ['Capacity & volume conversions (ml, l, kl)', 'Mass calculations (g, kg) in recipes & freight', 'Decimal fractions intro: tenths & hundredths', 'Fractions of whole numbers (e.g. 3/4 of 60)', 'Area of rectangles & triangles on grids', 'Volume of rectangular prisms by stacking cubes', 'Viewing objects & grid coordinates', 'Data cycle: median, mode & interpreting graphs', 'Financial contexts: budgets, profit & loss', 'Term 3 SBA Investigation & Consolidation'],
    ['Whole numbers: 6-digit fluency & factors/multiples', 'Fractions & percentages introductory links', 'Number sentences & algebraic thinking', 'Perimeter, area & volume problem solving', 'Probability experiments & outcomes listing', 'Measurement & time-zone word problems', 'Geometry transformations & 3D nets', 'Exam Practice: Paper 1 Number & Patterns', 'Exam Practice: Paper 2 Space, Measurement & Data', 'Term 4 Final Controlled Examination'],
  ],
  grade_6: [
    ['Whole numbers up to 9 digits (100 000 000+): prime numbers, factors & multiples', 'Addition & subtraction of 6+ digit numbers', 'Multiplication: 4-digit × 3-digit numbers', 'Division: 4-digit ÷ 2-digit & 3-digit long division', 'Number sentences & distributive/associative properties', 'Common fractions: equivalent, simplifying & ordering', 'Time: international time zones & calendars', 'Properties of 2D shapes: angles, circles & parallelograms', 'Data handling: median, mode & double bar graphs', 'Term 1 SBA Test & Consolidation'],
    ['Decimals: place value to thousandths, adding & subtracting', 'Percentages: converting fractions ↔ decimals ↔ %', 'Ratio & rate in real-life word problems', 'Numeric & geometric patterns: writing rules', 'Symmetry & enlargement/reduction (scale factor)', 'Properties of 3D objects: tetrahedra, pyramids & prisms', 'Area & perimeter of irregular compound shapes', 'Volume & surface area intro (rectangular prisms)', 'Mass & capacity multi-step calculations', 'Term 2 Mid-Year Controlled Examination'],
    ['Common fractions: multiplying & word problems', 'Decimals & percentage discounts/VAT calculations', 'Integers intro on temperature & elevation scales', 'Flow diagrams, tables & algebraic rules', 'Measuring angles with a protractor (acute/obtuse/reflex)', 'Viewing 3D assemblies & plans', 'Probability: listing outcomes & relative frequency', 'Pie charts & interpreting misleading graphs', 'History of measurement & SI units', 'Term 3 SBA Assignment & Consolidation'],
    ['Number systems review: primes, LCM, HCF & BODMAS', 'Fractions, decimals & percentages integrated drill', 'Patterns, functions & introductory equations', '2D/3D geometry & angle reasoning', 'Perimeter, area, volume & unit conversions', 'Data handling: median, mode, mean & pie charts', 'Probability & multi-step financial word problems', 'Senior Phase Readiness Paper A', 'Senior Phase Readiness Paper B', 'Term 4 Final Exit Examination'],
  ],
};

const SENIOR_MATHS_BY_GRADE: Record<'grade_7' | 'grade_8' | 'grade_9', FourTermPlan> = {
  grade_7: [
    ['Whole numbers: properties, BODMAS, prime factors, HCF & LCM', 'Exponents: squares, cubes, square roots & cube roots', 'Geometry of straight lines: rays, segments, parallel & perpendicular', 'Constructions: measuring & drawing angles with protractor/compass', 'Geometry of 2D shapes: triangles (equilateral, isosceles, scalene) & quadrilaterals', 'Common fractions: all 4 operations & mixed numbers', 'Decimal fractions: × and ÷ by powers of 10 & decimals', 'Percentages: increase, decrease & financial applications', 'Numeric & geometric patterns (constant difference/ratio)', 'Term 1 SBA Task & Controlled Test'],
    ['Functions & relationships: flow diagrams, tables & formulae', 'Algebraic expressions: variables, constants, coefficients & substitution', 'Algebraic equations: solving simple linear equations by inspection & inverse', 'Perimeter & area of squares, rectangles & triangles', 'Surface area & volume of cubes and rectangular prisms', 'Integers intro: ordering, comparing & adding/subtracting integers', 'Transformations: translation, reflection & rotation on grids', 'Geometry of 3D objects: polyhedra, faces, edges & vertices', 'Mid-Year Exam Revision: Numbers & Algebra', 'Term 2 Mid-Year Controlled Examination'],
    ['Integers: multiplication, division & number-line fluency', 'Numeric & geometric patterns: finding the general rule (Tn)', 'Functions & graphs: plotting ordered pairs in Quadrant 1', 'Transformation geometry: congruence & similarity intro', 'Area & circumference of circles intro (π)', 'Data handling: collecting, organising, stem-and-leaf & histograms', 'Measures of central tendency: mean, median, mode & range', 'Interpreting pie charts, broken-line & bar graphs', 'Probability: theoretical probability P(E) & sample spaces', 'Term 3 SBA Investigation & Consolidation'],
    ['Whole numbers, ratio, rate & financial maths (budgets/discounts)', 'Exponents & scientific order of operations', 'Algebraic expressions & linear equations consolidation', 'Geometry of straight lines, triangles & 2D properties', 'Perimeter, area, surface area & volume conversions (cm²/m², cm³/m³)', 'Data handling & probability synthesis', 'Mixed multi-step word problems', 'Controlled Exam Drill: Paper 1', 'Controlled Exam Drill: Paper 2', 'Term 4 Final Controlled Examination'],
  ],
  grade_8: [
    ['Whole numbers: primes, HCF/LCM, ratio, rate & proportion', 'Financial maths: VAT, simple interest, hire purchase & exchange rates', 'Integers: all 4 operations, BODMAS & additive/multiplicative inverses', 'Exponents: laws of exponents (a^m × a^n, a^m ÷ a^n, (a^m)^n, a^0) & scientific notation', 'Numeric & geometric patterns: general rule Tn = bn + c', 'Functions & relationships: equations, tables & graphs', 'Algebraic expressions: polynomials, adding & subtracting like terms', 'Algebraic expressions: multiplying monomial × polynomial & dividing by monomial', 'Algebraic equations: solving linear equations with brackets & fractions', 'Term 1 SBA Assignment & Controlled Test'],
    ['Algebraic equations: word problems leading to linear equations', 'Construction & geometry of straight lines (adjacent, vertically opposite, corresponding, alternate, co-interior)', 'Geometry of 2D shapes: angle sum of triangles, exterior angles & quadrilaterals', 'Congruency (SSS, SAS, AAS, RHS) & similarity conditions', 'Theorem of Pythagoras: finding unknown sides & testing right-angled triangles', 'Perimeter & area of circles, parallelograms, rhombuses, kites & trapeziums', 'Surface area & volume of cubes, rectangular prisms & triangular prisms', 'Data handling: histograms, frequency polygons & mean/median/mode/range', 'Mid-Year Revision Workshop', 'Term 2 Mid-Year Controlled Examination'],
    ['Graphs: analysing global trends, linear graphs (gradient & intercepts)', 'Plotting y = mx + c on the full Cartesian plane', 'Transformation geometry: coordinates under reflection, translation, rotation & enlargement', 'Geometry of 3D objects: Euler’s formula (F + V − E = 2) & nets', 'Fractions, decimals & percentage change integrated algebraically', 'Probability: two-way tables, tree diagrams & relative frequency', 'Exponents & scientific notation calculations', 'Mixed algebra & geometry problem solving', 'Term 3 SBA Investigation & Project', 'Term 3 Consolidation Test'],
    ['Number systems, ratio, rate & financial maths revision', 'Exponents & algebraic manipulation (expansion & factorisation intro)', 'Linear equations & Cartesian graphs review', 'Euclidean geometry (parallel lines, triangles, congruency & Pythagoras)', 'Measurement: area, surface area & volume of prisms & cylinders', 'Data handling & probability synthesis', 'Transformation geometry & 3D objects review', 'Final Exam Paper 1 (Algebra & Number)', 'Final Exam Paper 2 (Geometry, Measurement & Data)', 'Term 4 Final Controlled Examination'],
  ],
  grade_9: [
    ['Real number system: rational, irrational & surds; prime factorisation', 'Ratio, rate, direct & indirect proportion; compound interest', 'Integers & exponents: negative exponents (a^-n = 1/a^n) & scientific notation', 'Numeric & geometric patterns: linear & quadratic sequences', 'Algebraic expressions: products of binomials (FOIL) & squaring binomials', 'Factorisation: common factor, difference of two squares & trinomials (x²+bx+c)', 'Algebraic fractions: simplifying using factorisation', 'Linear equations & literal equations (changing the subject)', 'Quadratic equations solved by factorisation (ab = 0)', 'Term 1 SBA Investigation & Controlled Test'],
    ['Geometry of straight lines: parallel lines & riders with formal reasons', 'Geometry of 2D shapes: triangles, quadrilaterals & properties', 'Congruency (SSS, SAS, AAS, RHS) formal proofs', 'Similarity (AAA & proportional sides) formal geometric proofs', 'Theorem of Pythagoras with surd answers', 'Functions & graphs: gradient m = Δy/Δx, y = mx + c & parallel/perpendicular lines', 'Surface area & volume of prisms, cylinders & spheres/cones', 'Effect of scale factor k on perimeter (×k), area (×k²) & volume (×k³)', 'Mid-Year Exam Revision (P1 & P2)', 'Term 2 Mid-Year Controlled Examination'],
    ['Graphs: drawing & finding equations of straight lines from two points', 'Linear inequalities & simultaneous equations introduction', 'Transformation geometry: translations, reflections (x=0, y=0, y=x) & rotations (90°, 180°)', 'Geometry of 3D objects & cross-sections', 'Financial mathematics: compound interest A = P(1+i)^n & inflation', 'Data handling: scatter plots, line of best fit, outliers & box-and-whisker intro', 'Probability: Venn diagrams, compound events (with/without replacement)', 'FET Subject Choice Bridge: Mathematics vs Mathematical Literacy', 'Term 3 SBA Project', 'Term 3 Controlled Test'],
    ['Real numbers, finance & exponent laws drill', 'Algebraic products, factorisation & algebraic fractions mastery', 'Equations, graphs & linear models consolidation', 'Euclidean proofs: parallel lines, congruency & similarity riders', 'Mensuration: area, surface area & volume scaling', 'Data interpretation & compound probability', 'GET Exit Diagnostic Practice', 'NSC Paper 1 Style Mock (Gr 9 Exit)', 'NSC Paper 2 Style Mock (Gr 9 Exit)', 'Term 4 Final GET Exit Examination'],
  ],
};

const FET_MATHS_BY_GRADE: Record<'grade_10' | 'grade_11' | 'grade_12', FourTermPlan> = {
  grade_10: [
    ['Real numbers, rational/irrational numbers & surds', 'Algebraic expressions: multiplying binomial × trinomial & factorising cubics/trinomials', 'Algebraic fractions: simplifying, adding & multiplying', 'Exponents: rational/integer laws & exponential equations', 'Linear equations, simultaneous linear equations & linear inequalities', 'Quadratic equations & literal equations (formula rearrangement)', 'Trigonometry: definitions sin θ, cos θ, tan θ in right-angled triangles & special angles (30°, 45°, 60°)', 'Trigonometric equations & reciprocal ratios (cosec, sec, cot)', 'Euclidean Geometry: quadrilaterals & Midpoint Theorem proofs', 'Term 1 SBA Investigation & Controlled Test'],
    ['Number patterns: linear sequences Tn = dn + c', 'Functions: linear f(x)=ax+q & parabola f(x)=ax²+q (domain, range, intercepts)', 'Functions: hyperbola f(x)=a/x+q & exponential f(x)=a·b^x+q', 'Trigonometric graphs: y=a sin x+q, y=a cos x+q, y=a tan x+q', 'Analytical Geometry: distance formula, midpoint formula & gradient (collinear/perpendicular)', 'Statistics: mean, median, mode, quartiles, IQR & five-number summary', 'Box-and-whisker diagrams & grouped frequency tables', 'Mid-Year Exam Revision: Paper 1 (Algebra & Functions)', 'Mid-Year Exam Revision: Paper 2 (Trig, Analytical & Stats)', 'Term 2 Mid-Year Controlled Examination'],
    ['Trigonometry: 2D height & distance problems', 'Euclidean Geometry: riders on parallelograms, rectangles, rhombuses & Midpoint Theorem', 'Measurement: surface area & volume of prisms, cylinders, pyramids, cones & spheres', 'Financial Mathematics: simple vs compound interest, hire purchase & exchange rates', 'Financial Mathematics: inflation & population growth models', 'Probability: theoretical vs relative frequency & Venn diagrams', 'Probability: mutually exclusive, complementary & inclusive events P(A∪B)', 'Functions: mixed graph interpretation & finding equations', 'Term 3 SBA Project & Test', 'Term 3 Consolidation Review'],
    ['Algebra, exponents, equations & inequalities review', 'Functions & number patterns synthesis', 'Financial maths & probability synthesis', 'Trigonometry & trig graphs revision', 'Euclidean & analytical geometry riders', 'Statistics & measurement consolidation', 'Full Paper 1 Practice Drill (100 marks)', 'Full Paper 2 Practice Drill (100 marks)', 'Final Exam Diagnostic & Weak-Area Repair', 'Term 4 Final Year-End Examination'],
  ],
  grade_11: [
    ['Exponents & surds: simplifying & solving surd equations', 'Quadratic equations: factorising, completing the square & quadratic formula', 'Quadratic inequalities & simultaneous equations (1 linear, 1 quadratic)', 'Nature of roots using discriminant Δ = b² − 4ac', 'Euclidean Geometry: Circle theorems (centre, chord, cyclic quadrilaterals)', 'Euclidean Geometry: Tangent-chord theorem & formal riders', 'Trigonometry: identities (tan θ = sin/cos, sin²θ + cos²θ = 1) & reduction formulae', 'Trigonometry: general solutions & trig equations', 'Number patterns: quadratic sequences Tn = an² + bn + c', 'Term 1 SBA Investigation & Controlled Test'],
    ['Functions: parabola y=a(x+p)²+q, hyperbola y=a/(x+p)+q & exponential y=a·b^(x+p)+q', 'Functions: reflections, shifts & average gradient', 'Trigonometric functions: phase shift y=a sin(x+p) & period changes y=sin(kx)', 'Analytical Geometry: inclination of a line (m = tan θ) & geometric proofs', 'Trigonometry: sine rule, cosine rule & area rule (2D problems)', 'Measurement: composite solids & frustums', 'Financial Mathematics: nominal vs effective interest rates & depreciation (straight-line/reducing balance)', 'Mid-Year Revision: Paper 1 Topics', 'Mid-Year Revision: Paper 2 Topics', 'Term 2 Mid-Year Controlled Examination'],
    ['Financial Mathematics: timelines with interest rate changes & deposits/withdrawals', 'Statistics: cumulative frequency (ogives), variance & standard deviation', 'Statistics: skewed data, outliers & bivariate comparison', 'Probability: dependent vs independent events P(A∩B)=P(A)·P(B)', 'Probability: tree diagrams & contingency tables', 'Euclidean Geometry: Grade 11 circle riders mastery', 'Trigonometry: 2D sine/cosine/area exam riders', 'Functions & Algebra: Grade 11 synthesis problems', 'Term 3 SBA Project & Test', 'Term 3 Consolidation'],
    ['Exponents, quadratics, inequalities & nature of roots revision', 'Quadratic number patterns & functions synthesis', 'Financial timelines & probability trees/tables', 'Trigonometric reduction, identities & general solutions', 'Sine/Cosine/Area rules & Analytical Geometry', 'Circle geometry formal proofs drill', 'Statistics (ogives & standard deviation)', 'Paper 1 Mock Examination (150 marks)', 'Paper 2 Mock Examination (150 marks)', 'Term 4 Final Year-End Examination'],
  ],
  grade_12: [
    ['Patterns & Sequences: Arithmetic (Tn, Sn) & Geometric (Tn, Sn, S∞)', 'Sigma notation & mixed sequence problems', 'Functions & Inverses: linear, quadratic (domain restriction) & exponential ↔ logarithmic (y = log_b x)', 'Differential Calculus intro: limits & first principles f′(x) = lim(h→0)[f(x+h)−f(x)]/h', 'Calculus: power-rule derivatives & equations of tangents to curves', 'Euclidean Geometry: Proportionality Theorem & Midpoint extension', 'Euclidean Geometry: Equiangular triangles & Similar triangles proofs (AA/SSS)', 'Trigonometry: compound angles sin(α±β), cos(α±β) & double angles (sin 2α, cos 2α)', 'Trigonometry: 3D height & distance problems using sine/cosine rules', 'Term 1 SBA Investigation & Controlled Test'],
    ['Calculus: cubic graphs (stationary points, inflection points & concavity)', 'Calculus: optimisation (max/min) & rates of change problems', 'Analytical Geometry: circles centred at origin (x²+y²=r²) & (x−a)²+(y−b)²=r²', 'Analytical Geometry: tangents to circles & intersecting circles', 'Financial Mathematics: future value annuities (F) & sinking funds', 'Financial Mathematics: present value annuities (P), loans & balance outstanding', 'Statistics: scatter plots, least-squares regression line (y = a + bx) & correlation coefficient r', 'Mid-Year NSC Paper 1 Revision', 'Mid-Year NSC Paper 2 Revision', 'Term 2 Mid-Year Controlled Examination'],
    ['Counting Principle: fundamental counting principle, factorials & permutations with/without repetition', 'Probability with counting principle & Grade 11 contingency/Venn review', 'Euclidean Geometry: integrated Grade 11 Circle + Grade 12 Similarity riders', 'Trigonometry: compound/double-angle identities, graphs & general solutions', 'Differential Calculus: high-order NSC past-paper problems', 'Functions, inverses & logs NSC past-paper problems', 'Financial Mathematics: delayed payments & final loan instalments', 'Analytical Geometry & Statistics past-paper integration', 'Trial Examination Prep (Paper 1 & Paper 2)', 'Term 3 Preparatory / Trial NSC Examination'],
    ['NSC Paper 1 Sprint: Algebra, Sequences & Finance', 'NSC Paper 1 Sprint: Functions, Inverses & Calculus', 'NSC Paper 1 Sprint: Counting & Probability', 'NSC Paper 2 Sprint: Statistics & Analytical Geometry', 'NSC Paper 2 Sprint: Trigonometry & 3D Problems', 'NSC Paper 2 Sprint: Euclidean Circle & Similarity Riders', 'Full Timed NSC Paper 1 Simulation (150 marks)', 'Full Timed NSC Paper 2 Simulation (150 marks)', 'Error Log & Formula Verification Clinic', 'NSC Final External Examination Readiness'],
  ],
};

const FET_PHYSICAL_SCIENCES_BY_GRADE: Record<'grade_10' | 'grade_11' | 'grade_12', FourTermPlan> = {
  grade_10: [
    ['Matter & classification: mixtures, elements, compounds & separation', 'Kinetic molecular theory: states of matter & heating/cooling curves', 'Atomic structure: protons, neutrons, electrons, isotopes & relative atomic mass', 'Periodic table trends: ionisation energy, electronegativity & electron configuration (s/p)', 'Chemical bonding: ionic, covalent & metallic structures', 'Transverse pulses & transverse waves: amplitude, wavelength, frequency (v = fλ)', 'Longitudinal waves, sound waves & ultrasound applications', 'Electromagnetic radiation: spectrum, wave-particle duality (E = hf)', 'Physical & chemical change; writing balanced chemical equations', 'Term 1 SBA Practical & Controlled Test'],
    ['Electrostatics: charge conservation, quantisation (Q = n·qe) & conductors/insulators', 'Electric circuits: potential difference (V = W/Q), current (I = Q/Δt) & resistance', 'Series & parallel circuits: V, I, R calculations & Ohm’s Law intro', 'Magnetism: magnetic fields, poles & Earth’s magnetic field', 'Chemical reactions: aqueous electrolytes, precipitation & gas-forming tests', 'Stoichiometry I: relative formula mass, mole (n = m/M) & Avogadro’s number', 'Stoichiometry II: molar volume of gases (Vm = 22.4 dm³) & concentration (c = n/V)', 'Empirical & molecular formulae calculations', 'Mid-Year Exam Revision (Physics P1 & Chemistry P2)', 'Term 2 Mid-Year Controlled Examination'],
    ['Vectors & scalars: resultant vectors graphically & algebraically', 'Motion in 1D: frame of reference, position, distance vs displacement, speed vs velocity', 'Acceleration & motion graphs (x-t, v-t, a-t gradients & areas)', 'Equations of uniform accelerated motion (vf = vi + aΔt, Δx = viΔt + ½aΔt²)', 'Mechanical energy: gravitational potential (Ep = mgh) & kinetic (Ek = ½mv²)', 'Conservation of mechanical energy in free fall & pendulums', 'Hydrosphere: water cycle & environmental water quality testing', 'Stoichiometry III: limiting reagents & percentage yield/purity', 'Term 3 SBA Experiment & Test', 'Term 3 Consolidation'],
    ['Vectors, kinematics & equations of motion revision', 'Mechanical energy conservation problems', 'Waves, sound & EM radiation synthesis', 'Electrostatics & electric circuits calculations', 'Atomic structure, periodic table & bonding review', 'Stoichiometry & mole calculations drill', 'Balancing equations & reaction types', 'Mock Physics Paper 1 (150 marks)', 'Mock Chemistry Paper 2 (150 marks)', 'Term 4 Final Year-End Examination'],
  ],
  grade_11: [
    ['Vectors in 2D: components, closed vector diagrams & equilibrium', 'Newton’s First, Second & Third Laws (Fnet = ma) & free-body diagrams', 'Inclined planes, two-body pulley systems & frictional forces (fs, fk)', 'Newton’s Law of Universal Gravitation (F = Gm1m2/r²)', 'Atomic combinations: Lewis diagrams, VSEPR molecular shapes & polarity', 'Intermolecular forces: dipole-dipole, hydrogen bonding, London forces & boiling points', 'Geometrical optics: Snell’s Law (n1 sin θ1 = n2 sin θ2) & total internal reflection', '2D & 3D Wavefronts: Huygens’ principle & diffraction', 'Ideal gas laws: Boyle’s, Charles’s, Gay-Lussac & pV = nRT', 'Term 1 SBA Practical & Controlled Test'],
    ['Electrostatics: Coulomb’s Law (F = kQ1Q2/r²) & net electrostatic force in 2D', 'Electric fields: field patterns & E = F/q = kQ/r²', 'Electromagnetism: Faraday’s Law (ε = −NΔΦ/Δt) & Lenz’s Law', 'Electric circuits: Ohm’s Law (V = IR), ohmic vs non-ohmic & power (P = VI = I²R)', 'Stoichiometry revision: gas stoichiometry, limiting reactants & % yield', 'Energy & chemical change: exothermic vs endothermic (ΔH), activation energy & catalysts', 'Acids & bases I: Arrhenius & Brønsted-Lowry conjugate pairs', 'Acids & bases II: neutralisation titrations & salt reactions', 'Mid-Year Exam Revision (P1 & P2)', 'Term 2 Mid-Year Controlled Examination'],
    ['Redox reactions: oxidation numbers, half-reactions & balancing redox equations', 'Types of reactions: acid-base, redox & precipitation synthesis', 'Mining & chemical industries in South Africa (lithosphere/gold/iron)', 'Electric power & energy costs (kWh) in household circuits', 'Gravitational field strength (g = GM/r²) & orbital contexts', 'Newton’s Laws multi-body exam riders', 'Intermolecular forces & physical properties explanations', 'Ideal gases & stoichiometry combined problems', 'Term 3 SBA Practical Investigation', 'Term 3 Consolidation'],
    ['Mechanics: vectors, Newton’s Laws & universal gravitation revision', 'Optics, waves, electrostatics & electromagnetism review', 'Electric circuits & power calculations', 'Molecular shapes, intermolecular forces & ideal gases', 'Thermochemistry (ΔH), acids/bases & redox balancing', 'Quantitative stoichiometry drill', 'Mock Physics Paper 1 (150 marks)', 'Mock Chemistry Paper 2 (150 marks)', 'Formula Sheet & Practical Graph Skills', 'Term 4 Final Year-End Examination'],
  ],
  grade_12: [
    ['Momentum & Impulse: p = mv, FnetΔt = Δp & conservation of linear momentum', 'Elastic vs inelastic collisions & explosions', 'Vertical projectile motion in 1D (free fall, bounce graphs & equations)', 'Organic Chemistry I: alkanes, alkenes, alkynes, haloalkanes & IUPAC naming', 'Organic Chemistry II: alcohols, carboxylic acids, esters & aldehydes/ketones', 'Organic reactions: substitution, addition, elimination, esterification & cracking', 'Organic physical properties: boiling point, vapour pressure & intermolecular forces', 'Work, Energy & Power: W = FΔx cos θ & Work-Energy Theorem (Wnet = ΔEk)', 'Conservative vs non-conservative forces (Wnc = ΔEk + ΔEp) & Power (P = Fv)', 'Term 1 SBA Practical & Controlled Test'],
    ['Doppler Effect: fL = [(v ± vL)/(v ± vs)]fs & redshift astronomy', 'Rate & Extent of Reaction: collision theory, Maxwell-Boltzmann curves & rate factors', 'Chemical Equilibrium: Le Chatelier’s Principle & equilibrium constant Kc', 'Acids & Bases: strong/weak acids, pH = −log[H3O+], Ka/Kb & titration calculations', 'Hydrolysis of salts & equivalence point indicators', 'Electric circuits: internal resistance (ε = I(R + r)) & series/parallel power', 'Electrodynamics: AC/DC generators, motors & RMS voltage/current (Vrms = Vmax/√2)', 'Photoelectric Effect: E = W0 + Ek(max), work function & threshold frequency', 'Mid-Year NSC Revision (Physics P1 & Chemistry P2)', 'Term 2 Mid-Year Controlled Examination'],
    ['Galvanic cells: standard electrode potentials (E°cell), anode/cathode & salt bridge', 'Electrolytic cells: electroplating, copper refining & chlor-alkali/aluminium', 'Chemical Industry: Fertilisers (Haber, Ostwald, Contact processes & NPK)', 'Integrated Mechanics (Momentum + Projectile + Work-Energy Theorem)', 'Integrated Electricity & Electrodynamics NSC riders', 'Integrated Equilibrium (Kc tables + Le Chatelier) & Acids/Bases', 'Integrated Organic Chemistry synthesis flowcharts', 'Integrated Electrochemistry & Photoelectric Effect', 'Trial Examination Prep (P1 & P2)', 'Term 3 Preparatory / Trial NSC Examination'],
    ['NSC P1 Sprint: Newton, Momentum, Projectile & Work-Energy', 'NSC P1 Sprint: Doppler, Electrostatics & Internal-Resistance Circuits', 'NSC P1 Sprint: Electrodynamics & Photoelectric Effect', 'NSC P2 Sprint: Organic Naming, Properties & Reactions', 'NSC P2 Sprint: Reaction Rates, Kc & Le Chatelier', 'NSC P2 Sprint: Acids/Bases, Titrations & Electrochemistry', 'Full Timed NSC Paper 1 Physics Simulation', 'Full Timed NSC Paper 2 Chemistry Simulation', 'Experimental Design & Graph Analysis Clinic', 'NSC Final External Examination Readiness'],
  ],
};

const FET_LIFE_SCIENCES_BY_GRADE: Record<'grade_10' | 'grade_11' | 'grade_12', FourTermPlan> = {
  grade_10: [
    ['Scientific method, variables, hypotheses & microscope calculations', 'Chemistry of life: water, mineral salts, carbohydrates & lipids', 'Chemistry of life: proteins, enzymes (lock-and-key), vitamins & food tests', 'Cell structure & organelles (plant vs animal EM micrographs)', 'Mitosis: cell cycle, phases & cancer awareness', 'Plant tissues: parenchyma, collenchyma, sclerenchyma, xylem & phloem', 'Animal tissues: epithelial, connective, muscle & nerve tissues', 'Organs & support in plants: leaf structure & root/stem anatomy', 'Transport in plants: transpiration & translocation', 'Term 1 SBA Practical & Controlled Test'],
    ['Support systems in animals: human skeleton (axial & appendicular)', 'Joints, skeletal muscles & bone/joint diseases', 'Transport in mammals: heart structure, cardiac cycle & blood vessels', 'Blood composition, lymphatic system & cardiovascular health', 'Biosphere to ecosystems: biomes of South Africa & abiotic/biotic factors', 'Energy flow: food chains, webs, ecological pyramids & nutrient cycles', 'Classification & binomial nomenclature (5 Kingdoms)', 'History of life on Earth: fossils, geological timescale & mass extinctions', 'Mid-Year Exam Revision (P1 & P2)', 'Term 2 Mid-Year Controlled Examination'],
    ['Population & ecotourism awareness in SA biodiversity', 'Human impact on water & wetlands intro', 'Cellular respiration overview & practical evidence', 'Investigating transpiration rate with a potometer', 'Ecosystem field study & quadrat sampling', 'Mitosis vs tissue specialisation synthesis', 'Human skeleton & circulatory case studies', 'Fossil tourism in SA (Cradle of Humankind & Karoo)', 'Term 3 SBA Project & Test', 'Term 3 Consolidation'],
    ['Biochemistry, cells & mitosis revision', 'Plant & animal tissues, leaf & transpiration review', 'Human skeleton & cardiovascular system review', 'Biosphere, biomes, cycles & biodiversity', 'Geological history & fossils synthesis', 'Scientific investigation skills (graphs, tables, reliability)', 'Mock Paper 1 (150 marks)', 'Mock Paper 2 (150 marks)', 'Exam Terminology & Biological Drawings', 'Term 4 Final Year-End Examination'],
  ],
  grade_11: [
    ['Biodiversity & classification of microorganisms (viruses, bacteria, protists, fungi)', 'Microbial diseases (TB, HIV, malaria, rust) & immunity', 'Biodiversity of plants: Bryophytes, Pteridophytes, Gymnosperms & Angiosperms', 'Reproduction in plants: pollination & adaptations', 'Biodiversity of animals: Porifera, Cnidaria, Platyhelminthes, Annelida, Arthropoda & Chordata', 'Coelom, symmetry & phylogenetic cladograms', 'Photosynthesis: light-dependent & light-independent phases + starch tests', 'Factors affecting photosynthesis rate & greenhouse applications', 'Animal nutrition: human digestive tract, enzymes & absorption', 'Term 1 SBA Practical & Controlled Test'],
    ['Animal nutrition: assimilation, homeostasis of blood glucose (insulin/glucagon)', 'Cellular respiration: glycolysis, Krebs cycle & oxidative phosphorylation', 'Anaerobic respiration (fermentation) & comparison with photosynthesis', 'Gaseous exchange: alveoli, ventilation mechanism & lung capacity', 'Transport of gases (O2/CO2) & altitude adaptation', 'Excretion in humans: kidney, nephron ultrafiltration, tubular reabsorption & ADH', 'Kidney dialysis, stones & homeostatic osmoregulation', 'Mid-Year Exam Revision (P1 & P2)', 'Biological investigation: designing controlled experiments', 'Term 2 Mid-Year Controlled Examination'],
    ['Population ecology: limiting factors, carrying capacity & logistic vs geometric growth', 'Sampling methods: mark-recapture (Lincoln index) & quadrats', 'Predator-prey, competition, symbiosis & human population pyramids', 'Human impact on atmosphere & climate change (greenhouse gases, ozone)', 'Human impact on water availability & water quality (eutrophication, AMD)', 'Food security: monoculture, GMOs & sustainable agriculture', 'Loss of biodiversity: poaching, alien invasives & conservation', 'Solid waste management & landfill rehabilitation', 'Term 3 SBA Project & Test', 'Term 3 Consolidation'],
    ['Microorganisms, plant & animal biodiversity review', 'Photosynthesis & cellular respiration synthesis', 'Human digestion, gas exchange & kidney excretion', 'Population ecology calculations & graphs', 'Human impact & environmental sustainability essays', 'Scientific method: variables, validity & reliability', 'Mock Paper 1 (150 marks)', 'Mock Paper 2 (150 marks)', 'Diagnostic Clinic & Data Questions', 'Term 4 Final Year-End Examination'],
  ],
  grade_12: [
    ['DNA: structure, replication & DNA profiling (forensics/paternity)', 'RNA & protein synthesis: transcription, translation & codons', 'Meiosis: crossing over, independent assortment & non-disjunction (Down syndrome)', 'Vertebrate reproductive strategies (external/internal, ovipary/vivipary)', 'Human reproduction: male/female anatomy, gametogenesis & menstrual cycle', 'Fertilisation, gestation, placenta & contraception', 'Genetics & inheritance I: monohybrid crosses, incomplete/co-dominance & blood groups', 'Genetics & inheritance II: sex-linked disorders, dihybrid crosses & pedigrees', 'Genetic engineering, stem cells & cloning ethics', 'Term 1 SBA Practical & Controlled Test'],
    ['Human Nervous System: brain regions, spinal cord, reflex arc & neurons', 'Sensory organs: human eye (accommodation, pupillary mechanism) & defects', 'Sensory organs: human ear (hearing mechanism, balance & middle-ear infections)', 'Human Endocrine System: pituitary, thyroid, pancreas, adrenals & negative feedback', 'Homeostasis in humans: thermoregulation, CO2 & osmoregulation', 'Responding to the environment (Plants): auxins, phototropism, geotropism & plant defences', 'Genetics & meiosis synthesis workshop', 'Mid-Year NSC Paper 1 Revision', 'Mid-Year NSC Paper 2 Revision', 'Term 2 Mid-Year Controlled Examination'],
    ['Evolution by natural selection: Lamarck vs Darwin, punctuated equilibrium & speciation', 'Mechanisms of reproductive isolation & evolution in present times (TB/HIV resistance)', 'Human Evolution: shared traits with African apes vs bipedalism trends', 'Fossil evidence (Ardipithecus, Australopithecus, Homo) & Out of Africa hypothesis', 'Integrated DNA, Meiosis & Genetics NSC essay & pedigree drills', 'Integrated Reproduction, Nervous & Endocrine Systems drills', 'Integrated Homeostasis & Plant Hormones drills', 'Scientific investigation & experimental variables NSC mastery', 'Trial Examination Prep (P1 & P2)', 'Term 3 Preparatory / Trial NSC Examination'],
    ['NSC Paper 1 Sprint: Reproduction, Nervous & Endocrine Systems', 'NSC Paper 1 Sprint: Eye, Ear, Homeostasis & Plant Responses', 'NSC Paper 2 Sprint: DNA, Protein Synthesis & Meiosis', 'NSC Paper 2 Sprint: Genetics, Pedigrees & Biotechnology', 'NSC Paper 2 Sprint: Natural Selection & Human Evolution', 'Biological Essays & Paragraph Synthesis', 'Full Timed NSC Paper 1 Simulation (150 marks)', 'Full Timed NSC Paper 2 Simulation (150 marks)', 'Scientific Investigation & Graph Critique', 'NSC Final External Examination Readiness'],
  ],
};

const LANGUAGE_TERM_TEMPLATES: Record<SaCapsPhaseKeyAlias, FourTermPlan> = {
  foundation: [
    ['Oral listening, greetings & classroom vocabulary', 'Phonemic awareness & initial letter/sign recognition', 'Shared reading: picture books & predicting story events', 'Guided reading in ability groups & high-frequency sight words', 'Handwriting / visual-motor pattern formation & letter sizing', 'Sentence building: naming nouns & action verbs in context', 'Story retelling in chronological sequence', 'Phonics blends/digraphs & word-family decoding', 'Independent drawing + caption writing / signing', 'Term 1 Language Assessment & Oral Fluency Check'],
    ['Listening comprehension: following 3-step instructions', 'Vowels, consonant blends & syllable clapping', 'Shared reading: identifying main character & setting', 'Language in context: singular/plural & simple tenses', 'Writing: 2–4 linked sentences with capital letters & full stops', 'Vocabulary expansion: opposites, colours, family & weather', 'Oral show-and-tell / signed personal recount', 'Reading aloud with expression & punctuation pauses', 'Spelling & dictation of high-frequency words', 'Term 2 Language Consolidation & Reading Check'],
    ['Listening to informational texts & answering who/what/where', 'Phonics: long vowels, silent patterns or click/diacritic accuracy', 'Reading comprehension: literal & simple inferential questions', 'Writing: friendly card, list or short diary entry', 'Grammar: pronouns, adjectives & joining words (and, because)', 'Reading fluency & self-correction strategies', 'Creative oral/signed storytelling with beginning, middle, end', 'Dictionaries & alphabetical word sorting', 'Editing own writing for spelling & punctuation', 'Term 3 Language Task & Fluency Check'],
    ['Multi-genre reading: folk tales, rhymes & factual posters', 'Listening & responding to recorded/signed narratives', 'Writing a structured 5-sentence paragraph', 'Grammar review: tenses, concords & punctuation', 'Phonics & spelling mastery across term wordlists', 'Oral recitation / dramatic reading performance', 'Comprehension check: fact vs opinion introduction', 'Portfolio review of best writing samples', 'Year-end integrated language practice', 'Term 4 Final SBA & Next-Grade Readiness'],
  ],
  intermediate: [
    ['Information texts: listening, skimming, scanning & key ideas', 'Short story reading: plot, setting & character traits', 'Process writing: planning, drafting & editing a narrative paragraph', 'Grammar: nouns, finite verbs, subject-verb concord & tenses', 'Poetry reading: rhyme, rhythm, alliteration & simile', 'Visual literacy: interpreting posters, timetables & charts', 'Prepared oral presentation / signed monologue', 'Writing a personal letter / diary entry with tone awareness', 'Vocabulary: prefixes, suffixes & dictionary skills', 'Term 1 SBA Comprehension, Language & Writing Task'],
    ['Instructional texts & procedural writing (recipes, directions)', 'Reading novels/folklore: conflict & resolution', 'Summary skills: identifying main ideas in 5–6 points', 'Grammar: direct & indirect speech, active vs passive voice', 'Newspaper articles: headline, lead & bias check', 'Writing a formal/informal dialogue with punctuation', 'Language structures: prepositions, conjunctions & pronouns', 'Listening comprehension & note-taking', 'Mid-Year Exam Revision: Reading, Language & Writing', 'Term 2 Mid-Year Controlled Examination'],
    ['Descriptive writing: sensory imagery & figurative language', 'Drama script reading: stage directions & character voice', 'Persuasive adverts: AIDA principles & emotive words', 'Grammar: complex sentences, clauses & punctuation', 'Fables & traditional proverbs/idioms in cultural context', 'Book review writing & opinion justification', 'Prepared reading aloud & oral discussion', 'Spelling, homophones, homonyms & editing drills', 'Term 3 SBA Creative Writing Project', 'Term 3 Reading & Language Consolidation'],
    ['Comparative comprehension across two short texts', 'Writing an explanatory / factual report', 'Grammar synthesis: concord, tense consistency & modifiers', 'Poetry & literature revision across set texts', 'Visual literacy: cartoons, graphs & captions', 'Summary & paraphrasing timed practice', 'Oral listening & discussion review', 'Controlled Practice Paper: Reading & Language', 'Controlled Practice Paper: Writing Portfolio', 'Term 4 Final Controlled Examination'],
  ],
  senior: [
    ['Critical reading: magazine features & fact vs opinion', 'Short stories & folklore: theme, narrator & Irony', 'Essays I: narrative & descriptive essay structure (planning to editing)', 'Language structures: finite/non-finite verbs, concord & complex clauses', 'Visual literacy: analysing advertisements & cartoons (stereotypes/humour)', 'Oral debate & persuasive speaking techniques', 'Transactional writing: formal letter of complaint / enquiry', 'Summary writing: condensing 250 words to 60–70 words', 'Vocabulary: register, tone, connotation vs denotation', 'Term 1 SBA Essay, Oral & Comprehension Test'],
    ['Prescribed Drama / Novel: character motivation & socio-historical context', 'Poetry analysis: metaphor, personification, enjambment & tone', 'Language in context: active/passive voice & reported speech transformations', 'Transactional writing: speech, interview & newspaper article', 'Discursive essay writing: balancing arguments with evidence', 'Critical listening & biased-reporting detection', 'Reading comprehension: inferential & evaluative questions', 'Mid-Year Exam Prep: Paper 1 Language & Comprehension', 'Mid-Year Exam Prep: Paper 2 Literature & Paper 3 Writing', 'Term 2 Mid-Year Controlled Examination'],
    ['Argumentative essay: thesis statement, counter-arguments & conclusion', 'Setwork deep dive: themes, symbols & essay questions', 'Language conventions: conditionals, modal verbs & sentence synthesis', 'Visual literacy: political cartoons & satirical devices', 'Research & information literacy: referencing & avoiding plagiarism', 'Formal meeting agenda & minutes writing', 'Prepared & unprepared speeches / signed presentations', 'Editing & proofreading high-frequency error drills', 'Term 3 SBA Literature Project', 'Term 3 Controlled Test'],
    ['Integrated Comprehension & Summary timed drill', 'Grammar & Language Editing mastery (concord, voice, speech, clauses)', 'Prescribed Literature revision: poetry, drama & prose', 'Transactional formats review (letters, reports, reviews, speeches)', 'Essay planning & cohesive paragraphing clinic', 'Oral portfolio & listening skills check', 'GET Exit Mock Paper 1 (Comprehension & Language)', 'GET Exit Mock Paper 2 (Literature)', 'GET Exit Mock Paper 3 (Writing)', 'Term 4 Final Senior Phase Examination'],
  ],
  fet: [
    ['NSC Paper 1 Comprehension: inference, tone, attitude & style analysis', 'Summary writing: strict 70/90-word point-form & paragraph synthesis', 'Prescribed Poetry & Literature I: imagery, diction & structure', 'Visual Literacy I: analysing advertising rhetoric (emotive language & layout)', 'Language Editing: concord, tense sequence, split infinitives & punctuation', 'NSC Paper 3 Essays: narrative, reflective & descriptive craft', 'Transactional Writing: formal letters, press releases & speeches', 'NSC Paper 4 Oral: listening comprehension & prepared speech', 'Literary Essay technique: PEEL paragraphs & textual evidence', 'Term 1 SBA Tasks (Oral, Writing & Controlled Test)'],
    ['Visual Literacy II: political cartoons (irony, satire, caricature & stereotypes)', 'Prescribed Novel / Drama II: conflict, dramatic irony & climax', 'Language Structures: active/passive voice, reported speech & syntactic transformations', 'NSC Paper 3 Discursive & Argumentative Essays', 'Transactional Writing: newspaper articles, obituaries, reviews & reports', 'Critical Language Awareness: manipulation, bias & register shifts', 'Unseen Poetry comparison methodology', 'Mid-Year NSC Mock: Paper 1 Language in Context', 'Mid-Year NSC Mock: Paper 2 Literature & Paper 3 Writing', 'Term 2 Mid-Year Controlled Examination'],
    ['Prescribed Literature III: contextual questions & 25-mark literary essays', 'Poetry synthesis: comparing themes & poetic devices across poems', 'Paper 1 high-order comprehension & comparative text skills', 'Paper 1 Language mastery: ambiguity, malapropisms, redundancy & register', 'Transactional texts: dialogue/interview, CV & cover letter', 'NSC Essay workshop: avoiding cliché & sustaining voice', 'SBA Oral moderation & unprepared speaking', 'Integrated Paper 1 & Paper 2 past-paper workshop', 'Trial Examination Prep', 'Term 3 Preparatory / Trial NSC Examination'],
    ['NSC Paper 1 Sprint: Comprehension & Summary accuracy', 'NSC Paper 1 Sprint: Advertising, Cartoons & Textual Editing', 'NSC Paper 2 Sprint: Prescribed Poetry contextual & essay answers', 'NSC Paper 2 Sprint: Prescribed Novel & Drama mastery', 'NSC Paper 3 Sprint: Essay genres & rubric alignment', 'NSC Paper 3 Sprint: Transactional formats & register', 'Full Timed NSC Paper 1 Practice', 'Full Timed NSC Paper 2 Practice', 'Marking-Guideline Self-Audit Clinic', 'NSC Final External Examination Readiness'],
  ],
};

type SaCapsPhaseKeyAlias = 'foundation' | 'intermediate' | 'senior' | 'fet';

function resolveGradeBucket(grade: SaCapsGradeKey): 'r' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | '11' | '12' {
  return grade === 'grade_r' ? 'r' : (grade.replace('grade_', '') as any);
}

/**
 * Generates authentic grade-specific 4-term ATP topic plans for every CAPS subject beyond Maths/PhysSci/LifeSci/Languages.
 */
function buildSubjectFourTermPlan(subject: SaCapsSubjectSpec, grade: SaCapsGradeKey, languageId?: string): FourTermPlan {
  const gNum = getCapsGradeMeta(grade).gradeNumber;

  // 1. Exact Grade-specific Maths
  if (subject.id === 'fp_maths') return FOUNDATION_MATHS_BY_GRADE[grade as 'grade_r' | 'grade_1' | 'grade_2' | 'grade_3'] || FOUNDATION_MATHS_BY_GRADE.grade_1;
  if (subject.id === 'ip_maths') return INTERMEDIATE_MATHS_BY_GRADE[grade as 'grade_4' | 'grade_5' | 'grade_6'] || INTERMEDIATE_MATHS_BY_GRADE.grade_4;
  if (subject.id === 'sp_maths') return SENIOR_MATHS_BY_GRADE[grade as 'grade_7' | 'grade_8' | 'grade_9'] || SENIOR_MATHS_BY_GRADE.grade_7;
  if (subject.id === 'fet_maths') return FET_MATHS_BY_GRADE[grade as 'grade_10' | 'grade_11' | 'grade_12'] || FET_MATHS_BY_GRADE.grade_10;

  // 2. Exact Grade-specific Physical & Life Sciences
  if (subject.id === 'fet_phys_sci') return FET_PHYSICAL_SCIENCES_BY_GRADE[grade as 'grade_10' | 'grade_11' | 'grade_12'] || FET_PHYSICAL_SCIENCES_BY_GRADE.grade_10;
  if (subject.id === 'fet_life_sci') return FET_LIFE_SCIENCES_BY_GRADE[grade as 'grade_10' | 'grade_11' | 'grade_12'] || FET_LIFE_SCIENCES_BY_GRADE.grade_10;

  // 3. Language tracks (tailored with language name, tier & phonics/grammar/literature hallmarks!)
  if (subject.isLanguage) {
    const lang = getLanguageSpec(languageId);
    const tierTag = subject.languageTier === 'HL' ? 'HL' : subject.languageTier === 'FAL' ? 'FAL' : 'SAL';
    const base = LANGUAGE_TERM_TEMPLATES[subject.phase];
    const injectLang = (arr: string[], termIdx: number) =>
      arr.map((t, wIdx) => {
        if (wIdx === 1 && termIdx === 0) return `${lang.name} (${tierTag}) Grade ${gNum === 0 ? 'R' : gNum}: ${lang.phonicsOrVisualFocus.split(';')[0]}`;
        if (wIdx === 3 && termIdx === 0) return `${lang.name} (${tierTag}) Grammar: ${lang.grammarHallmarks[0]}`;
        if (wIdx === 3 && termIdx === 1) return `${lang.name} (${tierTag}) Structure: ${lang.grammarHallmarks[1] || lang.grammarHallmarks[0]}`;
        if (wIdx === 1 && termIdx === 2) return `${lang.name} (${tierTag}) Literature: ${lang.literaryAndOralTradition.split(',')[0]}`;
        return `${lang.name} ${tierTag} (Gr ${gNum === 0 ? 'R' : gNum}): ${t}`;
      });
    return [injectLang(base[0], 0), injectLang(base[1], 1), injectLang(base[2], 2), injectLang(base[3], 3)];
  }

  // 4. Grade-specific ATP topic plans for all remaining CAPS subjects
  const b = resolveGradeBucket(grade);

  const plansBySubjectAndGrade: Record<string, Record<string, FourTermPlan>> = {
    fp_life_skills: {
      r: [
        ['Me, my body & senses', 'My home, family & classroom rules', 'Healthy habits, handwashing & safety', 'Summer weather & clothing', 'Primary colours & crayon grip', 'Rhythm, movement & action songs', 'Following visual safety signs', 'Gross-motor balance & catching', 'Sharing & feelings in play', 'Term 1 Life Skills Observation Review'],
        ['Autumn weather & animals around us', 'Homes of people & animals', 'Healthy eating & fruit/vegetables', 'Road safety & pedestrian crossings', 'Cutting, pasting & 3D box craft', 'Drama role-play: community helpers', 'Locomotor skills: hopping & skipping', 'Respecting personal space', 'Caring for pets & plants', 'Term 2 Observation Review'],
        ['Winter & keeping warm safely', 'Transport on land, water & air', 'Jobs people do in our community', 'Water awareness & saving water', 'Shape collage & clay modelling', 'Traditional songs & clapping beats', 'Balance beam & eye-hand coordination', 'Emergency numbers & trusted adults', 'Spring growth & planting seeds', 'Term 3 Observation Review'],
        ['Spring/summer wildlife & insects', 'Birds, reptiles & sea creatures', 'Festivals & cultural celebrations', 'Clean environment & litter bins', 'Free painting & celebratory craft', 'Music, dance & story dramatisation', 'Team relay & ball games', 'Preparing for Grade 1 transitions', 'Portfolio showcase of creative work', 'Term 4 Grade R Readiness Celebration'],
      ],
      '1': [
        ['Me & my school routine', 'Healthy habits & personal hygiene', 'Weather & seasons chart', 'The five senses & safety', 'Drawing self-portraits & primary colours', 'Locomotor movement & rhythm', 'Classroom cooperation & kindness', 'Traffic & home electrical safety', 'Beginning knowledge portfolio task', 'Term 1 Life Skills Consolidation'],
        ['My family & celebrations', 'Safety in the home & medicine rules', 'My body parts & healthy food', 'Keeping clean & dental care', '2D printmaking & pattern craft', 'Role-play & body percussion', 'Throwing, catching & spatial awareness', 'Plants & seeds around school', 'Caring for our classroom garden', 'Term 2 Mid-Year SBA Check'],
        ['My community & helpers', 'Pets & domestic animals', 'Manners & responsibilities', 'Plants & food from plants', '3D clay & recycled box modelling', 'Miming animal movement & dance', 'Skipping & balancing obstacle course', 'Homes & shelter materials', 'Picture timeline of my day', 'Term 3 SBA Practical'],
        ['Homes & shelter across SA', 'Picture maps of my route to school', 'Water & saving water at home', 'The sky at night: moon & stars', 'Collage & celebratory lanterns', 'Singing SA heritage songs', 'Team games & sportsmanship', 'Revision of personal safety & health', 'Year-end creative showcase', 'Term 4 Final SBA & Grade 2 Readiness'],
      ],
      '2': [
        ['What we need to live (air, water, food, shelter)', 'Myself & others: respecting differences', 'Everyone is special & anti-bullying', 'Healthy living: balanced meals & sleep', 'Primary & secondary colour mixing', 'Rhythm instruments & call-and-response', 'Team movement & posture', 'Seasons & how animals adapt', 'Community helpers in emergencies', 'Term 1 SBA Check'],
        ['Seasons & seasonal farming', 'Farm animals & wild animals', 'Animal homes & habitats', 'Road safety: crossing & cycling rules', 'Line, shape & texture drawing', 'Dramatising folk stories', 'Agility, jumping & ball control', 'Soil, rocks & plants', 'Helping at home & caring for elders', 'Term 2 Mid-Year SBA'],
        ['Transport past & present', 'Road, rail, air & water travel', 'People who help us (health & rescue)', 'Soil & composting experiments', 'Constructing simple 3D vehicles', 'Dance phrases & tempo changes', 'Relay & coordination games', 'Communication methods (letters to phones)', 'Listening & conflict resolution', 'Term 3 SBA Project'],
        ['Our country South Africa: symbols & provinces', 'Ways we communicate', 'Life at night: nocturnal animals', 'Caring for the environment & recycling', 'Printmaking & mural group art', 'Singing & rhythmic percussion', 'Athletics & cooperative sports', 'Safety & first aid basics', 'Consolidation of Grade 2 Life Skills', 'Term 4 Final SBA Check'],
      ],
      '3': [
        ['About me: timeline of milestones', 'Feelings & positive communication', 'Health protection: germs, clean water & first aid', 'Keeping my body safe & rights/responsibilities', 'Art elements: warm & cool colours', 'Notation intro & singing in rounds', 'Warm-up, stretching & rhythmic athletics', 'Public safety signs & emergency services', 'Rights & responsibilities at school', 'Term 1 SBA Task'],
        ['Healthy eating: food groups & food labels', 'Insects & life cycles (butterfly/frog)', 'Recycling & reducing waste', 'Life cycles of plants & seed dispersal', '2D/3D craft using recycled materials', 'Improvising short moral plays', 'Netball/soccer passing & spatial skills', 'Disasters & storm/flood safety', 'Reading simple weather & safety charts', 'Term 2 Mid-Year SBA'],
        ['Public safety & road laws', 'Pollution: air, land & water impacts', 'How people lived long ago (San & Khoekhoe)', 'Space: planets, sun & Earth’s rotation', 'Clay sculpture & proportion', 'Cultural dances & percussion patterns', 'Gymnastics balance & rotation', 'Products & processes: bread, wool, paper', 'Solar energy & conserving electricity', 'Term 3 SBA Investigation'],
        ['Products & processes: sugar, fruit & timber', 'Disasters & what to do in fires/floods', 'Animals & creatures that help us', 'Revision of rights, safety & nutrition', 'Portfolio exhibition: visual artworks', 'Group drama & song performance', 'Cooperative games & fitness circuits', 'Reflecting on Foundation Phase growth', 'Grade 4 transition study habits', 'Term 4 Final SBA Check'],
      ],
    },
    ip_life_skills: {
      '4': [
        ['Personal strengths & self-esteem', 'Respect for own & others’ bodies', 'Dealing with conflict positively', 'Safety in & around water and home', 'Visual arts: contrast, tone & line', 'Music: stave notation & rhythmic patterns', 'PE: locomotion, rotation & balance', 'Cultural diversity & festivals', 'Study routines & listening habits', 'Term 1 SBA Task'],
        ['Emotions & empathy for peers', 'Working in a group effectively', 'Bullying: how to respond & get help', 'Children’s rights & responsibilities', 'Visual arts: lettering & poster layout', 'Drama: mime, props & character voice', 'PE: modified invasion games (netball/soccer)', 'Traffic rules for cyclists & pedestrians', 'Mid-Year Consolidation', 'Term 2 Controlled Assessment'],
        ['Cultures & moral lessons in SA stories', 'Major religions in South Africa', 'Dangers in & around water; CPR intro', 'Traffic & passenger safety', 'Visual arts: animals in collage & clay', 'Dance: locomotor & non-locomotor sequences', 'PE: rhythmic movements & agility', 'Caring for pets & local wildlife', 'Healthy environment habits', 'Term 3 SBA Project'],
        ['Local environmental health issues', 'Personal & household hygiene; HIV/AIDS care facts', 'Healthy eating & clean water habits', 'Visual arts: exhibition & reflection', 'Performing arts: integrated mini-production', 'PE: athletics & track/field events', 'Consolidation of rights & wellbeing', 'Revision of creative & cultural themes', 'Exam / Portfolio Review', 'Term 4 Final Assessment'],
      ],
      '5': [
        ['Positive self-concept & feedback', 'Giving & receiving constructive feedback', 'Coping with emotions (anger, grief, anxiety)', 'Relationships with peers, family & elders', 'Visual arts: portraits & complementary colours', 'Music: treble clef, dynamics & tempo', 'PE: fitness circuits & endurance', 'Child abuse prevention & reporting lines', 'Study habits & homework planning', 'Term 1 SBA Task'],
        ['Discrimination, stereotypes & fairness', 'Child abuse & staying safe online', 'Dealing with violent situations peacefully', 'Issues of age & gender equality', 'Visual arts: relief sculpture & texture', 'Drama: choral verse & dramatised prose', 'PE: target & striking games', 'Festivals & customs across SA communities', 'Mid-Year Review', 'Term 2 Controlled Assessment'],
        ['Festivals & customs from diverse religions', 'Safety measures at home & school (fires/electricity)', 'Water as an important basic need', 'Healthy eating for children & food labels', 'Visual arts: indigenous craft motifs', 'Dance: African & contemporary steps', 'PE: rhythmic gymnastics & rope jumping', 'Local environmental problems & conservation', 'Term 3 SBA Project', 'Term 3 Review'],
        ['Local environmental health & waste management', 'HIV & AIDS education: myths vs facts', 'Substance abuse prevention (tobacco/alcohol)', 'Visual arts: final portfolio curation', 'Performing arts: ensemble performance', 'PE: athletics & swimming/safety drills', 'Revision of ethics, health & citizenship', 'Study preparation for controlled test', 'Consolidation', 'Term 4 Final Assessment'],
      ],
      '6': [
        ['Positive self-esteem & body image', 'Abilities, interests & potential', 'Peer pressure: assertiveness skills', 'Problem-solving skills in conflict', 'Visual arts: monochromatic landscapes', 'Music: scales, intervals & ensemble play', 'PE: fitness & stamina measurement', 'Self-management & time prioritisation', 'Bullying & cyberbullying awareness', 'Term 1 SBA Task'],
        ['Self-management skills & responsibilities', 'Bullying & bystander action plans', 'Cultural rites of passage (birth, coming of age, marriage)', 'Dignity of the person in religions', 'Visual arts: 3D wire/cardboard sculpture', 'Drama: scripted dialogue & blocking', 'PE: net/court striking games', 'Mid-Year Consolidation', 'SBA Review', 'Term 2 Controlled Assessment'],
        ['Caring for animals & conservation ethics', 'Caring for people & community volunteering', 'Nation-building & cultural heritage', 'Gender stereotyping, sexism & abuse', 'Visual arts: SA heritage murals', 'Dance: warm-up, posture & motif design', 'PE: rhythmic sequences & agility', 'Communicable diseases & prevention', 'Term 3 SBA Research Project', 'Term 3 Consolidation'],
        ['Basic first aid in different situations', 'Food hygiene & foodborne illness prevention', 'Communicable diseases (TB, flu, measles, HIV)', 'Substance abuse refusal strategies', 'Visual arts: portfolio showcase', 'Performing arts: final performance rubric', 'PE: athletics & teamwork review', 'Transition to Senior Phase (Grade 7)', 'Controlled Test Revision', 'Term 4 Final Assessment'],
      ],
    },
    ip_nst: {
      '4': [
        ['Living & non-living things (7 life processes)', 'Structure of plants & animals', 'What plants need to grow & seed germination', 'Habitats of animals & shelters', 'Structures for animal shelters (design brief)', 'Frame vs shell structures', 'Natural vs man-made shelters', 'Investigating plant growth experiments', 'Technological design process: IDMEC intro', 'Term 1 SBA Practical & Test'],
        ['Materials around us: solids, liquids & gases', 'Change of state: melting, freezing, evaporation & condensation', 'The water cycle in nature', 'Raw materials vs manufactured materials', 'Properties of materials: hard/soft, flexible, waterproof', 'Ways to strengthen materials (folding, tubing, triangulation)', 'Strong frame structures & struts', 'Indigenous structures (Zulu beehive hut / rondavel)', 'Mid-Year Revision', 'Term 2 Mid-Year Controlled Examination'],
        ['Energy & energy transfer (food chains from Sun)', 'Energy around us: light, heat, sound & movement', 'Input & output energy in appliances', 'Movement & energy in a system: musical instruments', 'Indigenous & modern musical instruments (sound/vibration)', 'Vibration & pitch/volume experiments', 'Sound & noise pollution', 'Designing a simple sound instrument', 'Term 3 SBA Technology PAT', 'Term 3 Consolidation'],
        ['Planet Earth: continents, oceans & islands', 'The Sun: star providing heat & light', 'The Earth & the Sun: orbits & day/night', 'Rocket systems: balloon rockets & Newton reaction intro', 'The Moon: phases of the Moon & craters', 'Comparing Earth, Sun & Moon sizes & distances', 'Matter, energy & space synthesis', 'Design process & fair testing review', 'Controlled Exam Practice', 'Term 4 Final Controlled Examination'],
      ],
      '5': [
        ['Plants & animals on Earth: biodiversity & interdependence', 'Animal skeletons: endoskeletons & exoskeletons', 'Skeletons as structures (struts, joints & muscles)', 'Food chains: producers, consumers & decomposers', 'Life cycles of flowering plants & mammals', 'Vertebrates vs invertebrates classification', 'Investigating soil & habitats', 'Designing a simple skeleton model', 'SBA Investigation Task', 'Term 1 Controlled Test'],
        ['Metals & non-metals: properties (lustre, malleability, conductivity)', 'Uses of metals in daily life & mining heritage', 'Processing materials: combining materials (concrete, plaster, clay)', 'Making bricks, ceramics & textiles', 'Processed materials: properties & durability', 'Testing material strength & corrosion (rust)', 'Traditional processing: clay pots & basketry', 'Designing a water-resistant material test', 'Mid-Year Exam Revision', 'Term 2 Mid-Year Controlled Examination'],
        ['Stored energy in fuels (wood, coal, paraffin, gas, food)', 'Burning fuels safely & fire triangle', 'Energy & electricity: cells, batteries & mains electricity', 'Simple circuits: battery, switch, bulb & wires', 'Energy & movement: elastic bands & compressed air', 'Systems for moving things: wheels & axles', 'Investigating axles & rolling vehicles', 'Safety with mains electricity', 'Term 3 SBA Circuit/Vehicle PAT', 'Term 3 Consolidation'],
        ['Planet Earth moves: rotation (day/night) & revolution (year)', 'Surface of the Earth: rocks, soil formation & topsoil', 'Soil types: sandy, clay & loamy soils', 'Sedimentary rocks: formation & layers', 'Fossils: body fossils vs trace fossils in rock', 'South African fossil heritage', 'Revision: Life, Matter & Processing', 'Revision: Energy, Systems & Earth/Space', 'Exam Technique & Fair Tests', 'Term 4 Final Controlled Examination'],
      ],
      '6': [
        ['Photosynthesis: plants making glucose & oxygen', 'Testing a leaf for starch (iodine test)', 'Nutrients in food: carbohydrates, proteins, fats, vitamins & minerals', 'Balanced diets & nutrition-related diseases', 'Food processing: drying, salting, pickling & refrigeration', 'Ecosystems & food webs: producers, consumers, decomposers', 'Investigating local ecosystem interactions', 'Conservation of ecosystems & biodiversity', 'Term 1 SBA Practical Investigation', 'Term 1 Controlled Test'],
        ['Solids, liquids & gases: particle arrangement', 'Mixtures: separating by hand-sorting, sieving, filtering & decanting', 'Solutions as special mixtures: solute, solvent & soluble/insoluble', 'Dissolving rates: temperature, stirring & grain size', 'Saturated solutions & crystallisation', 'Mixtures & water resources: water pollution & wetlands', 'Processes to purify water: settling, filtering & boiling', 'Designing a sand/charcoal water filter', 'Mid-Year Exam Revision', 'Term 2 Mid-Year Controlled Examination'],
        ['Electric circuits: components, symbols & closed loops', 'Electrical conductors vs insulators testing', 'Systems to solve problems: switches, buzzers & motors', 'Mains electricity: fossil fuels, power stations & national grid', 'Renewable energy: solar, wind & hydro in SA', 'Saving electricity & safe wiring practices', 'Circuit diagrams & troubleshooting broken circuits', 'Constructing an electric alarm/motor circuit', 'Term 3 SBA Circuit PAT', 'Term 3 Consolidation'],
        ['The Solar System: Sun, 8 planets, asteroids & moons', 'Movements of the Earth & planets (rotation vs revolution)', 'Movements of the Moon & eclipses intro', 'Systems for looking into space: optical & radio telescopes (SALT & MeerKAT)', 'Systems to explore the Moon & Mars (rovers)', 'South African astronomy & SKA leadership', 'Revision: Photosynthesis, Mixtures & Water Purification', 'Revision: Circuits, Energy & Solar System', 'Controlled Exam Drill', 'Term 4 Final Controlled Examination'],
      ],
    },
    ip_ss: {
      '4': [
        ['Geography: Places where people live (settlements & jobs)', 'Geography: Landmarks & explaining routes', 'Geography: People and their needs (water, food, shelter)', 'History: Local history — finding information from stories, photos & objects', 'History: Museum & community heritage', 'Geography: Map skills — side views & plan views', 'Geography: Symbols & keys on simple maps', 'Geography: Compass directions (N, E, S, W) & grid references', 'Geography: Map of South Africa (9 provinces & oceans)', 'Term 1 SBA Task & Test'],
        ['History: Qualities of good leaders', 'History: Life story of Nelson Mandela', 'History: Life story of Mahatma Gandhi', 'Geography: Map of the world (7 continents & oceans)', 'Geography: Using globes & atlases', 'Geography: Food & farming in South Africa (subsistence vs commercial)', 'Geography: Crops & livestock farming maps', 'Geography: Unprocessed & processed foods', 'Mid-Year Revision (History & Geography)', 'Term 2 Mid-Year Controlled Examination'],
        ['History: Transport on land (carts, steam trains & cars)', 'History: Transport on water (canoes, sailing ships & container ships)', 'History: Transport in the air (balloons, Wright brothers & jets)', 'Geography: Water in South Africa — uses & sources', 'Geography: The water cycle & storing water (dams)', 'Geography: How people get their water & pollution', 'History: Case study of transport change over time', 'Geography: Floods & water conservation', 'Term 3 SBA Project', 'Term 3 Consolidation'],
        ['History: Earliest communication (San rock art, drums & smoke signals)', 'History: Postal system, printing press & telegraph', 'History: Radio, television, telephone & modern internet', 'Geography: Farming & water supply revision', 'History: Leaders & transport milestones review', 'Map skills: grids, compass & SA provinces drill', 'Source analysis practice (old photos & quotes)', 'Controlled Revision: History', 'Controlled Revision: Geography', 'Term 4 Final Controlled Examination'],
      ],
      '5': [
        ['Geography: World map & Africa’s position on the globe', 'Geography: Countries of Africa & SADC neighbours', 'Geography: Physical features of South Africa (highveld, plateau, escarpment, coastal plain)', 'Geography: Rivers of South Africa (Orange, Limpopo, Tugela)', 'History: Hunter-gatherers & herders in Southern Africa (San & Khoekhoe)', 'History: San rock art, bows & social organisation', 'History: Khoekhoe pastoralists & interaction', 'Geography: Links between physical features & human activities', 'Source work: interpreting archaeological & rock art evidence', 'Term 1 SBA Task & Controlled Test'],
        ['History: First farmers in Southern Africa — migration & iron tools', 'History: Homestead organisation, cattle & kgotla leadership', 'History: Trade, pottery & iron smelting', 'Geography: Physical features from above (maps & photographs)', 'Geography: Minerals & mining in South Africa (gold, coal, platinum, diamonds)', 'Geography: Where minerals are found & mine shafts vs open-cast', 'Geography: Mining impact on environment & communities', 'Geography: Safety & health in mining', 'Mid-Year Revision (History & Geography)', 'Term 2 Mid-Year Controlled Examination'],
        ['Geography: Weather vs climate — temperature, rainfall & wind', 'Geography: Measuring & recording weather data', 'Geography: Climate regions of South Africa & natural vegetation', 'History: Ancient Egypt — the Nile River & agriculture', 'History: Ancient Egypt — pharaohs, pyramids, hieroglyphics & medicine', 'History: Tutankhamun & archaeological discoveries', 'Geography: Links between climate, crops & wildlife', 'History: Comparing ancient African & Southern African societies', 'Term 3 SBA Weather / Heritage Project', 'Term 3 Consolidation'],
        ['History: Heritage trail through South Africa’s 9 provinces', 'History: Cradle of Humankind, Mapungubwe & Robben Island', 'History: Intangible heritage (indigenous healing, aloe & rock art)', 'Geography: Physical features & minerals revision', 'Geography: Weather, climate & vegetation graphs', 'History: San, First Farmers & Ancient Egypt comparison', 'Map skills & scale bar practice', 'Controlled Revision: Geography Paper', 'Controlled Revision: History Paper', 'Term 4 Final Controlled Examination'],
      ],
      '6': [
        ['Geography: Latitude & longitude degrees on world maps', 'Geography: Scale (word, line & ratio scale) & measuring distances', 'Geography: Atlases, indexes & global statistics', 'History: An African kingdom long ago — Mapungubwe (Limpopo Valley)', 'History: Social hierarchy, sacred leadership & golden rhinoceros at Mapungubwe', 'History: East Coast trade — Swahili coast, Great Zimbabwe & Indian Ocean', 'History: Marco Polo & European explorers in Asia', 'Geography: Hemisphere coordinates & time zones intro', 'Source evaluation: archaeological artefacts', 'Term 1 SBA Mapwork & History Test'],
        ['Geography: Why people trade — imports, exports & raw vs manufactured goods', 'Geography: Fair trade vs unfair trade & exploitation', 'Geography: Case studies (chocolate / gold value chains)', 'History: European Renaissance — Leonardo da Vinci & Galileo', 'History: Caravels, compasses & Portuguese voyages around Africa', 'History: Dias, Da Gama & VOC arrival at the Cape', 'History: Trade, conflict & cultural exchange', 'Mid-Year Revision (History & Geography)', 'Map & trade balance calculations', 'Term 2 Mid-Year Controlled Examination'],
        ['History: Democracy & citizenship — how South Africa is governed', 'History: National symbols (flag, coat of arms, anthem)', 'History: Constitution of 1996, Bill of Rights & Children’s Charter', 'Geography: Climate & vegetation around the world (tropical, desert, temperate, tundra)', 'Geography: Tropical rainforests & deforestation', 'Geography: Hot deserts (Sahara/Namib) & adaptations', 'Geography: Coniferous forests & polar regions', 'History: Fatima Meer, Pius Langa & civic pioneers', 'Term 3 SBA Research Project', 'Term 3 Consolidation'],
        ['Geography: Why people live where they do (population distribution)', 'Geography: Rural vs urban settlements & population density', 'History: Medicine through time — indigenous healing (sangomas/plants)', 'History: Modern scientific medicine (vaccination, penicillin, heart transplants)', 'Geography: World coordinates, trade & biomes revision', 'History: Mapungubwe, Explorers, Democracy & Medicine revision', 'Source-based & paragraph writing drill', 'Controlled Revision: Geography', 'Controlled Revision: History', 'Term 4 Final Exit Examination'],
      ],
    },
    sp_ns: {
      '7': [
        ['The Biosphere: lithosphere, hydrosphere, atmosphere & biodiversity', 'Classification of living things: kingdoms, vertebrates & invertebrates', 'Diversity of plants: angiosperms vs gymnosperms (monocot/dicot)', 'Sexual reproduction in angiosperms: flower structure, pollination & seeds', 'Human reproduction: puberty, reproductive organs, fertilisation & pregnancy', 'Variation within a species & inherited traits', 'Scientific investigations: hypothesis, independent/dependent/controlled variables', 'Practical graph drawing & reading tables', 'Term 1 SBA Practical', 'Term 1 Controlled Test'],
        ['Properties of materials: boiling/melting points, electrical/thermal conductivity', 'Impact of plastics & materials on the environment', 'Separating mixtures: filtration, distillation, chromatography & magnets', 'Sorting & recycling materials in South Africa', 'Acids, bases & neutrals: taste, feel & litmus/red cabbage indicators', 'The Periodic Table of Elements: metals, semi-metals & non-metals', 'Properties & uses of common elements (H, O, C, Fe, Cu, Na, Cl)', 'Investigating indicators with household solutions', 'Mid-Year Exam Revision', 'Term 2 Mid-Year Controlled Examination'],
        ['Sources of energy: renewable vs non-renewable', 'Potential & kinetic energy in mechanical, chemical & electrical systems', 'Law of Conservation of Energy & energy transfer chains', 'Heat transfer: conduction, convection & radiation', 'Insulation & energy-saving house design', 'National electricity supply system & energy efficiency', 'Investigating thermal insulators (design task)', 'Energy calculations & Sankey diagrams intro', 'Term 3 SBA Practical Investigation', 'Term 3 Consolidation'],
        ['Relationship of the Sun to the Earth: solar energy, seasons & tilt (23.5°)', 'Relationship of the Moon to the Earth: gravity & ocean tides', 'Historical astronomy: early models vs modern science', 'Revision: Biosphere, Reproduction & Biodiversity', 'Revision: Mixtures, Acids/Bases & Periodic Table', 'Revision: Heat Transfer, Energy & Astronomy', 'Exam Skills: Variables, Fair Testing & Conclusions', 'Controlled Mock Exam Section A', 'Controlled Mock Exam Section B', 'Term 4 Final Controlled Examination'],
      ],
      '8': [
        ['Photosynthesis & Respiration: word equations & starch test', 'Interactions & interdependence within an ecosystem', 'Feeding relationships: food webs, energy pyramids & decomposers', 'Balance in an ecosystem & human disruption / conservation', 'Adaptations of plants & animals to extreme environments', 'Microorganisms: helpful (fermentation/decomposers) vs harmful diseases', 'Preventing infectious disease & pasteurisation', 'Ecosystem fieldwork & food-web modelling', 'Term 1 SBA Practical', 'Term 1 Controlled Test'],
        ['Atoms: subatomic particles (p+, n0, e−), elements & compounds', 'Particle model of matter: diffusion, expansion & pressure', 'Change of state & density (D = m/V) calculations', 'Chemical reactions: reactants, products & breaking/forming bonds', 'Fermentation & combustion observations', 'Static electricity: friction, electron transfer & lightning safety', 'Energy & change: simple series vs parallel circuits', 'Resistors, heating/magnetic/chemical effects of electric current', 'Mid-Year Exam Revision', 'Term 2 Mid-Year Controlled Examination'],
        ['Visible light: luminous vs illuminated objects, reflection & laws of reflection', 'Refraction of light through glass prisms & dispersion (ROYGBIV)', 'How the human eye & pinhole camera form images', 'Series vs parallel circuits: brightness, voltage & current patterns', 'Electroplating & electromagnets practicals', 'Density & buoyancy investigations', 'Particle model explanations of gas pressure', 'Optics ray-diagram drawing practice', 'Term 3 SBA Investigation', 'Term 3 Consolidation'],
        ['The Solar System: inner rocky planets vs outer gas giants & Kuiper belt', 'Beyond the Solar System: Milky Way galaxy, light-years & nearest stars', 'Looking into space: optical vs radio telescopes & SALT', 'Revision: Ecosystems, Microorganisms & Photosynthesis', 'Revision: Atoms, Particle Model, Density & Reactions', 'Revision: Static, Circuits & Visible Light', 'Scientific Inquiry & Variables Review', 'Controlled Mock Exam Paper A', 'Controlled Mock Exam Paper B', 'Term 4 Final Controlled Examination'],
      ],
      '9': [
        ['Cells as the basic units of life: plant vs animal cells & microscopy', 'Systems in the human body: digestive, circulatory & respiratory overview', 'Musculoskeletal & excretory systems overview', 'Human reproduction: fertilisation, foetal development & STIs', 'Circulatory & respiratory systems: heart, alveoli & blood vessels', 'Digestive system: mechanical vs chemical digestion & enzymes', 'Healthy lifestyle choices & system disorders', 'Cell biology & organ system modelling', 'Term 1 SBA Practical', 'Term 1 Controlled Test'],
        ['Compounds: Periodic Table groups, valence & chemical formulae', 'Chemical reactions: writing & balancing symbol equations', 'Reactions of metals with oxygen (metal oxides) & non-metals with oxygen', 'Acids & bases: pH scale (0–14) & universal indicator', 'Reactions of acids with metals, metal oxides, hydroxides & carbonates', 'Writing neutralisation equations (acid + base → salt + water)', 'Rusting & corrosion prevention (galvanising/painting)', 'Investigating acid-carbonate gas tests (limewater)', 'Mid-Year Exam Revision', 'Term 2 Mid-Year Controlled Examination'],
        ['Forces: contact vs field forces (gravitational, electrostatic, magnetic)', 'Balanced vs unbalanced forces & resultant force diagrams', 'Electric cells as energy systems (zinc-copper fruit cell)', 'Resistance: factors affecting R (length, thickness, temperature, material)', 'Series vs parallel circuits: Ohm’s Law calculations (V = IR)', 'Safety with electricity: fuses, circuit breakers & 3-pin earth wire', 'Cost of electricity power consumption (Cost = kW × h × tariff)', 'Nuclear power vs coal/solar power in South Africa', 'Term 3 SBA Circuit/Reaction Investigation', 'Term 3 Consolidation'],
        ['The Earth as a system: spheres interaction', 'Lithosphere: rock cycle (igneous, sedimentary, metamorphic)', 'Mining of mineral resources & smelting iron/gold; environmental impact', 'Atmosphere: troposphere, stratosphere (ozone), greenhouse effect & climate change', 'Birth, life & death of stars: red giants, supernovae & white dwarfs', 'Revision: Cells & Human Body Systems', 'Revision: Equations, Acids/Bases & Forces/Circuits', 'Revision: Lithosphere, Atmosphere & Stars', 'GET Exit Controlled Science Mock', 'Term 4 Final Senior Phase Examination'],
      ],
    },
    sp_ss: {
      '7': [
        ['Geography: Map skills — local street maps, grid references & compass directions', 'Geography: Sketch maps, distance & scale calculations (word/line)', 'Geography: World map distances & latitude/longitude lines', 'History: Kingdom of Mali & Timbuktu in the 14th century', 'History: Mansa Musa, trans-Saharan gold-salt trade & camel caravans', 'History: Sankore University manuscripts & Timbuktu as learning centre', 'History: Leo Africanus & Arab historical sources', 'Geography: Measuring straight-line distances on SA maps', 'Source comparison workshop', 'Term 1 SBA Mapwork & History Test'],
        ['Geography: Volcanoes, earthquakes & Earth’s crust/plate boundaries', 'Geography: Causes, effects & reducing impact of earthquakes', 'Geography: Floods — causes & risk reduction in Southern Africa', 'History: Transatlantic Slave Trade — West African societies before slavery', 'History: Plantation slavery in the American South & Triangle Trade', 'History: Slave resistance (Nat Turner, Harriet Tubman, Underground Railroad)', 'History: Abolition & impact on Africa, Europe & Americas', 'Mid-Year Revision (History & Geography)', 'Source-based paragraph writing', 'Term 2 Mid-Year Controlled Examination'],
        ['Geography: Population growth & change — birth/death rates & infant mortality', 'Geography: Factors affecting birth & death rates (diseases, sanitation, education)', 'Geography: World population growth graph & food/resource pressures', 'History: Colonisation of the Cape in the 17th–18th centuries', 'History: Indigenous inhabitants (San & Khoekhoe) & land dispossession', 'History: Dutch settlement, VOC refreshment station & enslaved people at the Cape', 'History: Free burghers, trekboers & Eastern Cape frontier intro', 'Geography: Population pyramids & life expectancy comparisons', 'Term 3 SBA Research Project', 'Term 3 Consolidation'],
        ['Geography: Natural resources & conservation in South Africa (water, soil, wildlife)', 'Geography: Eco-tourism & community-based conservation', 'History: Co-operation & conflict on the frontiers of the Cape Colony (19th century)', 'History: British arrival, Xhosa-Cape wars & Boer frontier movement', 'Geography: Scale, plate tectonics & population revision', 'History: Mali, Transatlantic Slavery & Cape Colony revision', 'Essay & source reliability practice', 'Controlled Revision: Geography', 'Controlled Revision: History', 'Term 4 Final Controlled Examination'],
      ],
      '8': [
        ['Geography: Maps & globes — latitude/longitude coordinates & Earth’s tilt', 'Geography: Hemispheres, seasons & time zones (SAST vs UTC)', 'Geography: Satellite images & identifying land-use patterns', 'History: The Industrial Revolution in Britain & Southern Africa', 'History: Enclosure, steam power, factories & child labour', 'History: Southern Africa by 1860 — diamond discovery in Kimberley (1867)', 'History: De Beers monopoly, migrant labour & closed compounds', 'Geography: Calculating time differences across longitude', 'Source interrogation: factory & compound testimonies', 'Term 1 SBA Map & History Test'],
        ['Geography: Climate regions — factors influencing temperature & rainfall', 'Geography: Distance from equator, ocean currents (Benguela/Agulhas) & altitude', 'Geography: Climate graphs (climographs) & South African climate zones', 'History: The Mineral Revolution in South Africa — gold on the Witwatersrand (1886)', 'History: Deep-level gold mining, Chamber of Mines & pass laws', 'History: Migrant labour system, land Act of 1913 & resistance', 'History: Bambatha Rebellion & birth of the ANC (1912)', 'Mid-Year Revision (History & Geography)', 'Climograph construction & interpretation', 'Term 2 Mid-Year Controlled Examination'],
        ['Geography: Settlement — urban land-use zones (CBD, industrial, residential)', 'Geography: Rural settlements & rural-urban migration push/pull factors', 'Geography: Urbanisation challenges & informal settlements', 'History: Scramble for Africa (late 19th century) & Berlin Conference (1884)', 'History: Causes of European colonisation & African responses', 'History: Case study — Ashanti Kingdom & British colonisation', 'History: Results of colonisation across borders & economies', 'Geography: Aerial photographs (vertical vs oblique) vs maps', 'Term 3 SBA Settlement / Colonialism Project', 'Term 3 Consolidation'],
        ['Geography: Transport & trade — modes, containerisation & urban traffic issues', 'Geography: Sustainable transport solutions in SA cities', 'History: World War I (1914–1918) — causes, trenches & propaganda', 'History: South Africa in WWI (Delville Wood, SS Mendi) & women’s roles', 'Geography: Time zones, climate & settlement revision', 'History: Industrial Revolution, Minerals, Scramble & WWI revision', 'Extended history essay structure (PEEL)', 'Controlled Revision: Geography', 'Controlled Revision: History', 'Term 4 Final Controlled Examination'],
      ],
      '9': [
        ['Geography: Map skills — topographic 1:50 000 maps & orthophoto 1:10 000 maps', 'Geography: Contour lines, gradient, landforms (spurs, valleys, cliffs) & cross-sections', 'Geography: Map scale calculations & conventional symbols', 'History: World War II (1919–1945) — Treaty of Versailles & rise of Nazi Germany', 'History: Great Depression, propaganda & persecution in Nazi Germany', 'History: The Holocaust & Nuremberg Trials', 'History: WWII in the Pacific & Africa (SA forces in North Africa)', 'Geography: Calculating straight-line & curved distances on 1:50 000 maps', 'Source critique: propaganda vs documentary evidence', 'Term 1 SBA Mapwork & Source Test'],
        ['Geography: Development issues — GDP per capita, HDI & Gini coefficient', 'Geography: Factors affecting development (trade, colonialism, education, health)', 'Geography: Sustainable development & fair trade alternatives', 'History: The Nuclear Age & the Cold War (1945–1989)', 'History: USA vs USSR superpowers, arms race & space race', 'History: Berlin Wall (1961–1989) & Cuban Missile Crisis', 'History: End of the Cold War & collapse of the USSR', 'Mid-Year Revision (History & Geography)', 'Topographic mapwork calculation clinic', 'Term 2 Mid-Year Controlled Examination'],
        ['Geography: Surface forces that shape the Earth — weathering (physical, chemical, biological)', 'Geography: Erosion & deposition by rivers, sea waves, wind & glaciers', 'Geography: Impact of people on soil erosion & farming practices', 'History: Turning points in modern South African history (1948, 1960, 1976)', 'History: National Party & Apartheid laws (Population Registration, Group Areas, Bantu Ed)', 'History: 1952 Defiance Campaign, Freedom Charter (1955) & Sharpeville (1960)', 'History: Armed struggle, Rivonia Trial & 1976 Soweto Uprising', 'Geography: Calculating area on topographic maps', 'Term 3 SBA Oral History / Map Project', 'Term 3 Consolidation'],
        ['Geography: Resource use & sustainability — renewable vs non-renewable & carbon footprint', 'Geography: Sustainable fishing, farming & food security', 'History: Turning points 1976–1994 — UDF, international sanctions & release of Mandela (1990)', 'History: CODESA negotiations & 1994 Democratic Election', 'Geography: Topographic maps, development & weathering revision', 'History: WWII, Cold War & SA 1948–1994 synthesis', 'GET Exit Essay & Source Practice', 'Controlled Revision: Geography Paper', 'Controlled Revision: History Paper', 'Term 4 Final GET Exit Examination'],
      ],
    },
    sp_ems: {
      '7': [
        ['History of money: bartering, promissory notes, coins, paper & EFT/mobile money', 'Needs vs wants: Maslow’s hierarchy & primary vs secondary needs', 'Goods & services: economic vs free goods & producers vs consumers', 'Inequality & poverty: causes, socio-economic impacts & education role', 'Urban vs rural challenges & sustainable job creation', 'Financial literacy basics: income vs expenditure', 'Personal savings & smart spending habits', 'Case study: evolution of digital payments in South Africa', 'Term 1 SBA Assignment', 'Term 1 Controlled Test'],
        ['Financial Literacy: Accounting concepts (assets, liabilities, capital, income, expenses)', 'Personal budgets & statement of net worth (Assets − Liabilities)', 'Banking, savings accounts & calculating simple interest', 'Entrepreneurship: characteristics & skills of entrepreneurs', 'Identifying business opportunities in a local community', 'SWOT analysis for a small school/community enterprise', 'Distinguishing fixed vs variable costs', 'Preparing a personal net worth statement', 'Mid-Year Exam Revision', 'Term 2 Mid-Year Controlled Examination'],
        ['The Entrepreneur & starting a business (market research & pricing)', 'Advertising principles (AIDA) & ethical marketing', 'Entrepreneur’s Day: cost calculations, mark-up & break-even point', 'Recording daily sales, expenses & calculating net profit/loss', 'Financial record keeping for a micro-enterprise', 'Social responsibility of local businesses', 'Evaluating success of an entrepreneurial project', 'Inequality, inequality reduction & SMMEs', 'Term 3 SBA Entrepreneur’s Day PAT', 'Term 3 Consolidation'],
        ['The Production Process: inputs, transformation, outputs & 4 factors of production', 'Sustainable use of resources & productivity', 'Financial Literacy: saving, investing & stokvels vs banks', 'Revision: History of Money, Needs/Wants & Inequality', 'Revision: Net Worth, Budgets & Profit/Loss', 'Revision: Entrepreneurship & Production Process', 'Mixed EMS Problem Solving', 'Controlled Revision Paper A', 'Controlled Revision Paper B', 'Term 4 Final Controlled Examination'],
      ],
      '8': [
        ['The Economy: Government — national, provincial & local spheres & national budget', 'Direct vs indirect taxes (PAYE, VAT, fuel levy) & public service delivery', 'Standard of living: modern vs traditional societies & economic growth', 'Financial Literacy: Accounting concepts (source documents, double-entry & journals)', 'Accounting equation: Assets = Owner’s Equity + Liabilities (A = OE + L)', 'Cash Receipts Journal (CRJ) for a service business', 'Posting CRJ entries & checking source documents (receipts, cash register roll)', 'Entrepreneurship: Factors of production (Natural resources, Labour, Capital, Entrepreneurship)', 'Term 1 SBA Task', 'Term 1 Controlled Test'],
        ['Financial Literacy: Cash Payments Journal (CPJ) for a service business', 'Source documents for CPJ (cheque counterfoils, EFT proofs, bank statements)', 'Entering mixed transactions into CRJ & CPJ', 'Effect of cash transactions on the Accounting Equation', 'The Economy: Markets — goods & services market vs factor market', 'Circular flow of income & spending (households, firms, government)', 'Mid-Year Financial Literacy Drill (CRJ & CPJ)', 'Mid-Year Economy Revision', 'Mid-Year Mock Paper', 'Term 2 Mid-Year Controlled Examination'],
        ['Financial Literacy: General Ledger (T-accounts) — Asset, Liability, Equity, Income & Expense accounts', 'Posting CRJ & CPJ totals & sundry items to the General Ledger', 'Balancing General Ledger accounts & preparing a Trial Balance', 'Entrepreneurship: Forms of ownership (Sole Trader, Partnership, Close Corporation, Co-operative, Pty Ltd)', 'Advantages, disadvantages & legal liability of each ownership form', 'Comparing business formats in South African retail & services', 'Trial Balance error detection', 'Ledger posting practice workshop', 'Term 3 SBA Case Study', 'Term 3 Consolidation'],
        ['Entrepreneurship: Levels & functions of management (Top, Middle, Lower; POLC)', 'Management styles & organisational communication', 'Financial Literacy: Complete accounting cycle (Documents → CRJ/CPJ → General Ledger → Trial Balance)', 'Revision: Government, Taxes, Markets & Standard of Living', 'Revision: Factors of Production & Forms of Ownership', 'Revision: Management Functions & Accounting Equation', 'Full Accounting Cycle Practice', 'Controlled Revision Paper A', 'Controlled Revision Paper B', 'Term 4 Final Controlled Examination'],
      ],
      '9': [
        ['The Economy: Economic systems (Planned, Market & Mixed Economy)', 'Circular flow in an open economy (adding Foreign Sector & Financial Institutions)', 'Financial Literacy: Revision of Cash Journals & Trial Balance for a Trading Business', 'Cost price, mark-up % & selling price calculations (CP vs SP)', 'Cash Receipts Journal (CRJ) & Cash Payments Journal (CPJ) with Cost of Sales', 'Posting Trading Business CRJ & CPJ to the General Ledger', 'The Accounting Equation for cash & credit sales', 'Price Theory: Demand & Supply curves and equilibrium price', 'Term 1 SBA Assignment', 'Term 1 Controlled Test'],
        ['Price Theory: Law of Demand, Law of Supply & shifts in equilibrium', 'Financial Literacy: Credit transactions — Debtors Journal (DJ) & Debtors Ledger', 'Credit transactions: Creditors Journal (CJ) & Creditors Ledger', 'Recording receipts from debtors & payments to creditors in CRJ/CPJ', 'The Accounting Equation including Debtors & Creditors', 'The Economy: Trade Unions — history, role & workplace collective bargaining', 'Industrial action, productivity & SA labour legislation intro', 'Mid-Year Revision: Price Theory & Accounting Journals', 'Mid-Year Mock Drill', 'Term 2 Mid-Year Controlled Examination'],
        ['Financial Literacy: Posting DJ, CJ, CRJ & CPJ to General Ledger & Trial Balance', 'Reconciling Debtors’ & Creditors’ Lists with Control Accounts', 'Entrepreneurship: Business Functions (General, Purchasing, Production, Marketing, Finance, HR, PR, Admin)', 'Compiling a formal Business Plan (executive summary, marketing, operations, financial plan)', 'Market research & break-even analysis for a business plan', 'Ethical business practices & B-BBEE / sustainability', 'Full Trading Business Accounting Cycle drill', 'Business functions case study analysis', 'Term 3 SBA Business Plan Project', 'Term 3 Consolidation'],
        ['Integrated Accounting Cycle: Source Docs → CRJ/CPJ/DJ/CJ → General Ledger → Trial Balance', 'FET Readiness: Accounting vs Business Studies vs Economics choices', 'Revision: Economic Systems, Circular Flow & Price Theory', 'Revision: Trade Unions, Business Functions & Business Plans', 'Financial Literacy Error-Correction Clinic', 'Economics Graph Practice (Demand/Supply)', 'GET Exit Mock Paper 1 (Economy & Entrepreneurship)', 'GET Exit Mock Paper 2 (Financial Literacy)', 'Comprehensive Exam Review', 'Term 4 Final GET Exit Examination'],
      ],
    },
    sp_tech: {
      '7': [
        ['What is Technology & the IDMEC Design Process (Investigate, Design, Make, Evaluate, Communicate)', 'Design graphics: 2D freehand sketching, line types & 1st-angle orthographic intro', '3D Oblique projection & vanishing-point perspective intro', 'Mechanical systems: Levers (Class 1, 2, 3) & mechanical advantage (MA = Load/Effort)', 'Linkages & pivots in everyday tools', 'Hydraulics & pneumatics intro (syringes & Pascal’s principle)', 'Case study: Jaws-of-Life rescue tools', 'Design brief, specifications & constraints', 'Mini-PAT 1: Designing & making a working lever/hydraulic rescue model', 'Term 1 Consolidation & Test'],
        ['Structures: natural vs man-made; shell, frame & solid structures', 'Forces acting on structures (tension, compression, torsion, bending, shear)', 'Reinforcing frame structures: triangulation, struts, ties & gussets', 'Centre of gravity & stability in towers', 'Cellphone towers: structural design & visual impact on environment', 'Material properties: strength, stiffness & flexibility', 'Working drawings & dimensioning conventions', 'Mini-PAT 2: Building & testing a reinforced cellphone tower', 'Mid-Year Exam Revision', 'Term 2 Mid-Year Controlled Examination'],
        ['Magnetism: permanent magnets, magnetic fields & electromagnets', 'Recycling scrap metals & sorting with electromagnets', 'Electrical circuits: cells, switches, lamps & simple parallel/series wiring', 'Constructing an electromagnet & testing coil turns', 'Cranks & pulleys in simple cranes', 'Complex mechanisms: combining electromagnets with cranks & pulleys', 'Safety with workshop tools & batteries', 'Mini-PAT 3: Designing & building a working crane with an electromagnet', 'Evaluation & design portfolio write-up', 'Term 3 Consolidation'],
        ['Processing & Emergency Situations: refugees, shelter & emergency food', 'Properties of textiles & materials for emergency shelters', 'Investigating nutritious emergency rations & solar cooking', 'Food safety & preservation in relief contexts', 'Mini-PAT 4: Designing & preparing an emergency meal or shelter prototype', 'Revision: IDMEC, Orthographic & Oblique Drawings', 'Revision: Levers, Structures, Magnetism & Circuits', 'Technical vocabulary & formula review (MA)', 'Controlled Practice Paper', 'Term 4 Final Controlled Examination'],
      ],
      '8': [
        ['Structures: Frame structures — rafters, trusses, beams & king/queen posts', 'Structural failure: fracture, bending & toppling due to poor design', 'Forces: dynamic vs static loads & uneven loading', 'Design graphics: 3D Isometric projection on 30° grid & hidden detail lines', 'Mechanical systems: Gears (spur, bevel, rack & pinion, worm gear)', 'Gear ratios (VR = Driven teeth / Driver teeth) & idler gears', 'Cams & cranks: converting rotary motion to reciprocating motion', 'Pulleys & belt drives: velocity ratio & torque', 'Mini-PAT 1: Designing a geared/cam mechanical toy or lifting machine', 'Term 1 Consolidation & Test'],
        ['Processing Materials: positive & negative impact of technology on society', 'Plastics & packaging waste: recycling, biodegradability & lifecycle analysis', 'Improving properties of natural materials (paper/cardboard waterproofing)', 'Case study: recycling paper & cardboard into useful products', 'Costing & scaling a recycled packaging prototype', 'Working drawings with exploded views', 'Mini-PAT 2: Designing & making an eco-friendly recycled packaging product', 'Mid-Year Exam Revision: Structures & Mechanical Systems', 'Mid-Year Practice Paper', 'Term 2 Mid-Year Controlled Examination'],
        ['Mechanical Advantage calculations (MA & VR) in mining headgear/lifts', 'Mining technology in SA: shafts, winding gear & safety systems', 'Environmental impact of acid mine drainage & rehabilitation', 'Investigating winding mechanisms & pulley ratios', 'Evaluating structural safety factors in bridges & headgears', 'Drawing 2D orthographic views of mechanical parts', 'Mini-PAT 3: Designing & building a mine-shaft headgear lifting model', 'Costing & materials list (bill of quantities)', 'Term 3 Practical Assessment', 'Term 3 Consolidation'],
        ['Electrical Systems & Control: national grid & electrochemical cells (series vs parallel)', 'Ohm’s Law qualitative relationships & logic gates intro (AND, OR, NOT)', 'Generating electricity: coal, hydro, wind, solar & nuclear impact', 'Circuit diagrams with LEDs, resistors, switches & buzzers', 'Mini-PAT 4: Designing a logic-controlled security/lighting circuit', 'Revision: Isometric Drawings, Gears & Pulleys', 'Revision: Structures, Materials Impact & Mining', 'Revision: Electrical Circuits & Logic Gates', 'Controlled Practice Test', 'Term 4 Final Controlled Examination'],
      ],
      '9': [
        ['Design Skills: 1st-angle Orthographic Projection (Front, Top & Left views)', 'Isometric & Perspective drawings with hidden detail & dimensioning', 'Structures: Forces in bridges (arch, beam, truss, suspension)', 'Testing material strength: tensile, compressive & torsion', 'Properties of construction materials (concrete, steel, timber & composites)', 'Corrosion & preservation of metals & wood', 'Selecting cost-effective structures for local crossings', 'Mini-PAT 1: Designing & testing a load-bearing bridge', 'Term 1 Theory Review', 'Term 1 Controlled Test'],
        ['Mechanical Systems & Control: Hydraulics & Pneumatics calculations', 'Pascal’s Principle: P = F1/A1 = F2/A2 (force multiplication)', 'Hydraulic jacks, disc brakes & drum brakes mechanics', 'Pulley systems & mechanical control devices (ratchet & pawl, cleats, one-way valves)', 'Gears & gear trains with compound velocity ratios', 'Designing an integrated hydraulic/mechanical lifting press', 'Mini-PAT 2: Building a dual-syringe hydraulic lift/crane', 'Mid-Year Exam Revision (Graphics, Structures, Hydraulics)', 'Mid-Year Mock Paper', 'Term 2 Mid-Year Controlled Examination'],
        ['Electrical & Electronic Systems: Resistor colour codes (4-band) & Ohm’s Law (V = IR)', 'Electronic components: diodes, LEDs, LDRs, thermistors & capacitors', 'Transistors (NPN) as electronic switches in sensor circuits', 'Logic gates & truth tables (AND, OR, NOT, NAND, NOR)', 'Circuit troubleshooting & multimeter measurement', 'Designing an automatic sensor circuit (street-light / temperature alarm)', 'Mini-PAT 3: Prototyping an electronic sensing & control circuit', 'Evaluating component tolerances & safety', 'Term 3 SBA Portfolio', 'Term 3 Consolidation'],
        ['Processing: Preserving metals (electroplating, galvanising, painting)', 'Processing: Preserving food (pickling, drying, salting) & plastics (thermoplastics vs thermosets)', 'Recycling polymers & identifying resin codes (1–7)', 'Mini-PAT 4: Preserving & packaging a food or metal prototype', 'Revision: 1st-Angle Orthographic & Dimensioning', 'Revision: Structures, Hydraulics (P=F/A) & Pulleys', 'Revision: Resistor Codes, Ohm’s Law & Electronics', 'FET Choice Bridge: EGD vs Civil/Electrical/Mechanical Technology', 'GET Exit Mock Paper', 'Term 4 Final GET Exit Examination'],
      ],
    },
    sp_lo: {
      '7': [
        ['Self-image: positive personal qualities & self-development', 'Puberty changes: physical & emotional respect', 'Peer pressure: assertive refusal skills', 'Reading & study skills: memory strategies & listening', 'PE: Warm-up, fitness components & aerobic endurance', 'Careers: personal interests, abilities & subject links', 'Time management for school & homework', 'Goal-setting for Term 1', 'Term 1 SBA Written Task', 'Term 1 PE Assessment'],
        ['Human rights as stipulated in the South African Constitution', 'Dealing with abuse: recognising signs & safe reporting channels', 'Career fields: matching skills & school subjects', 'Value & importance of work in fulfilling personal needs', 'PE: Playing community/indigenous games safely', 'Fair play, rules & inclusion in sport', 'Simulation of career decision-making', 'Mid-Year LO Revision', 'PE Fitness Evaluation', 'Term 2 Mid-Year Controlled Examination'],
        ['Substance abuse: types, symptoms & refusal strategies', 'Environmental health: caring for local community & clean water', 'Simulation of career-related activities (health, trades, arts, STEM)', 'Reading for enjoyment & critical thinking', 'PE: Performing rhythmic movements & dance sequences', 'Healthy eating habits & hydration', 'Stress relief during tests', 'Term 3 SBA Project: Environmental / Community Campaign', 'Term 3 Consolidation', 'Term 3 PE Evaluation'],
        ['Personal diet & nutrition: cultural & religious influences', 'Common diseases: diabetes, epilepsy, obesity, anorexia, HIV & TB care', 'Role of oral traditions & scriptures in diverse religions', 'Revision: Self-Image, Rights & Abuse Prevention', 'Revision: Career Fields, Substance Abuse & Environmental Health', 'PE: Outdoor recreational activities & orienteering', 'Exam technique for scenario-based LO questions', 'Controlled LO Practice Paper', 'Year-End Wellbeing Reflection', 'Term 4 Final Controlled Examination'],
      ],
      '8': [
        ['Self-concept formation & self-motivation factors', 'Sexuality: values, boundaries & media influence', 'Relationships & friendships: healthy vs unhealthy dynamics', 'Different learning styles (visual, auditory, kinaesthetic, reading/writing)', 'PE: Target & fitness circuit activities', 'Six career categories (Investigative, Enterprising, Realistic, Artistic, Social, Conventional)', 'Subject-career matching', 'Personal study plan design', 'Term 1 SBA Written Task', 'Term 1 PE Assessment'],
        ['Relationship between performance in school subjects & interests/abilities', 'Social factors negatively impacting communities: crime & violence', 'Substance abuse prevention & rehabilitation resources', 'Earth Day & environmental citizenship', 'PE: Invasion games & spatial tactics', 'Team communication & leadership on the field', 'Mid-Year LO Revision (Careers, Learning Styles & Crime Prevention)', 'Case study analysis on peer resilience', 'PE Skill Check', 'Term 2 Mid-Year Controlled Examination'],
        ['World of work: decision-making steps & career planning', 'Environmental health issues: earth, water & air protection', 'Informed responsible decisions on health & safety: HIV & AIDS management', 'Nation-building: heritage, role models & reconciliation', 'PE: Recreational movement & gymnastics sequences', 'Respecting diversity & disability inclusion', 'Media literacy: checking health misinformation', 'Term 3 SBA Project: Career & Community Profile', 'Term 3 Consolidation', 'Term 3 PE Assessment'],
        ['Concept of cultural diversity in South Africa', 'Contributions of various religions to peace & social justice', 'Gender-based violence & equity advocacy', 'Revision: Learning Styles, Six Career Categories & Substance Abuse', 'Revision: Nation-Building, HIV Care & Cultural Diversity', 'PE: Athletics, relay teamwork & personal best tracking', 'Scenario-based structured answer practice', 'Controlled LO Mock Test', 'Preparing for Grade 9 Subject Selection', 'Term 4 Final Controlled Examination'],
      ],
      '9': [
        ['Goal-setting skills: personal lifestyle choices & media influence', 'Sexual behaviour & sexual health: abstinence, consent & contraception', 'Time-management skills & reading/writing for different purposes', 'Accountability & honesty in academic work', 'PE: Improvement of own physical wellness & fitness logs', 'Healthy risk management vs reckless behaviour', 'Digital citizenship & online privacy', 'Stress & anxiety management', 'Term 1 SBA Written Task', 'Term 1 PE Evaluation'],
        ['Issues relating to citizens’ rights & responsibilities (Bill of Rights)', 'Constitutional values: Ubuntu, non-racialism, non-sexism & rule of law', 'Celebrations of national & international days (Human Rights Day, Freedom Day)', 'Options available after completing Grade 9 (NSC vs NCV at TVET vs Apprenticeship)', 'Implications of FET subject choices for tertiary programmes', 'Knowledge of the world of work: rights, duties & unions', 'PE: Execution of a game plan in team/individual sports', 'Mid-Year LO Revision (Rights & Post-Gr 9 Pathways)', 'PE Skill Assessment', 'Term 2 Mid-Year Controlled Examination'],
        ['Career & subject choices: Maths vs Maths Lit & STEM/Commerce/Humanities streams', 'Decision-making process for Grade 10 subject selection', 'Volunteerism: individual & community responsibility', 'Health & safety issues related to violence & conflict resolution', 'PE: Refinement of own & peer performance in movement activities', 'Study funding options (bursaries, NSFAS intro, learnerships)', 'Community project planning & reflection', 'Term 3 SBA Project: FET Subject Choice & Career Portfolio', 'Term 3 Consolidation', 'Term 3 PE Evaluation'],
        ['Study & career funding providers & lifelong learning', 'Challenging & rewarding situations: depression, grief, trauma & loss', 'Contributions of various religions to ethical decision-making & peace', 'Revision: Sexual Health, Constitutional Values & Grade 9 Pathways', 'Revision: FET Subject Selection, Volunteerism & Grief Resilience', 'PE: Outdoor & recreational sport leadership', 'GET Exit LO Mock Examination', 'Final Subject Selection Confirmation', 'Wellbeing & Matric Pathway Preview', 'Term 4 Final GET Exit Examination'],
      ],
    },
    fet_lo: {
      '10': [
        ['Development of self in society: self-awareness, self-esteem & power relations', 'Gender roles & impact on health & wellbeing', 'Careers & career choices: self-knowledge for career fields & subject alignment', 'Socio-economic factors in career choice (finances, community needs, stereotyping)', 'Democracy & human rights: discrimination, human rights violations & SA Constitution', 'Study skills: listening, reading, memory & time management', 'PE: Fitness programmes (cardiorespiratory, strength, flexibility)', 'Critical thinking on bias & stereotyping', 'Term 1 SBA Written Task', 'Term 1 PET Assessment'],
        ['Study skills: assessment types (SBA vs exams) & exam-writing strategies', 'Annual study plan & goal setting', 'Social & environmental responsibility: harmful social/environmental effects & poverty', 'Youth civic participation & volunteer organisations', 'Careers & career choices: economic sectors (primary, secondary, tertiary) & job trends', 'Skills & competencies for work: gathering information & interviewing', 'PE: Participation in community/playground games', 'Mid-Year Exam Revision (Study Skills, Rights & Sectors)', 'PET Practical Log', 'Term 2 Mid-Year Controlled Examination'],
        ['Development of self in society: life roles (student, sibling, citizen) & transitions', 'Adolescence to adulthood: physical, emotional & social changes', 'Decision-making regarding sexuality & coping with peer pressure', 'Recreation, emotional health & lifestyle choices', 'Careers & career choices: diversity of jobs, skills & further study paths', 'Work settings & workplace expectations', 'PE: Participation in recreational & outdoor activities', 'Term 3 SBA Project: Community & Career Investigation', 'Term 3 Consolidation', 'Term 3 PET Assessment'],
        ['Careers & career choices: awareness of trends & lifelong learning', 'Democracy & human rights: living in a multi-religious society & ethical traditions', 'Coverage of sport: redress of bias in gender, race & stereotyping in sport', 'Revision: Self-Awareness, Study Skills & Economic Sectors', 'Revision: Human Rights, Transitions & Sport Ethics', 'PE: Traditional & indigenous sports leadership', 'FET Essay & Source Scenario Practice', 'Controlled Mock Examination', 'Reflecting on Grade 10 Growth', 'Term 4 Final Controlled Examination'],
      ],
      '11': [
        ['Plan & achieve life goals: prioritising, perseverance & healthy relationships', 'Relationships & wellbeing: detrimental vs supportive dynamics & rights/responsibilities', 'Careers & career choices: university admission (APS score, Bachelor/Diploma/HC)', 'SAQA, NQF levels, NSFAS, bursaries & TVET college pathways', 'Democracy & human rights: principles, rules of law, transparency & petitions', 'Democratic structures (national, provincial, local) & public participation', 'PE: Improvement of own physical performance in fitness programmes', 'Goal-setting & APS calculation workshop', 'Term 1 SBA Written Task', 'Term 1 PET Assessment'],
        ['Environmental issues causing ill-health: climate change, pollution, floods & inhumane farming', 'Depletion of resources & sustainable mitigation strategies', 'Study skills: applying reading, comprehension & research strategies for Grade 11', 'Exam preparation & stress reduction methods', 'PE: Leadership roles in community/umpires/umpiring sports', 'Impact of nutrition & sleep on cognitive stamina', 'Mid-Year Revision (Goals, APS/NSFAS, Democracy & Environment)', 'Source-based scenario practice', 'PET Practical Evaluation', 'Term 2 Mid-Year Controlled Examination'],
        ['Healthy & balanced lifestyle choices: accidents, risky behaviour & socio-economic factors', 'Positive role models & peer influence in reducing substance abuse', 'Competencies, abilities & ethics for the world of work: CVs, cover letters & interviews', 'Job advertisements, ethics, transparency & accountability', 'PE: Participation in team/individual games & recreation', 'Impact of unsafe road use & preventive habits', 'Term 3 SBA Project: Environmental / Workplace Readiness Portfolio', 'Term 3 Consolidation', 'Term 3 PET Assessment', 'Term 3 Review'],
        ['Gender roles & diverse cultural/religious perspectives on marriage, family & dignity', 'Freedom of belief & moral choices in a constitutional democracy', 'Revision: Relationships, Higher-Ed Admission & Democracy', 'Revision: Environmental Ill-Health, Risky Behaviour & Job Readiness', 'PE: Leadership & fitness consolidation', 'NSC Grade 12 LO Transition Briefing', 'Practice Paper: Section A, B & C Mastery', 'Controlled Mock Examination', 'Year-End Goal Calibration', 'Term 4 Final Controlled Examination'],
      ],
      '12': [
        ['Life skills to adapt to change & stress management (eustress vs distress)', 'Conflict resolution (interpersonal vs intrapersonal) & effective communication', 'Transition between school & post-school (university, TVET, gap year, employment)', 'Study skills: revising own study style, exam strategies & NSC SBA plan', 'Careers & career choices: commitment to a decision (applications, NBTs & deadlines)', 'Unemployment: causes, impacts & innovative entrepreneurship/SARS/SARS tax obligations', 'Fraud & corruption: forms (embezzlement, nepotism, bribery) & societal cost', 'PE: Achievement of own personal fitness & health goals', 'Term 1 SBA Written Task', 'Term 1 PET Assessment'],
        ['Democracy & human rights: responsible citizenship & media role in a democracy', 'Print vs electronic/social media: freedom of expression vs limitations & bias', 'Coverage of sport, recreation & community campaigns', 'Social & environmental responsibility: municipal roles, impact studies & personal mission statement', 'Human factors causing ill-health, lifestyle diseases & action plans', 'PE: Participation in long-term community & traditional sport programmes', 'Mid-Year Revision: Stress, Unemployment, Media & Mission Statements', 'NSC Past Paper Practice (Sections A, B & C)', 'PET Practical Assessment', 'Term 2 Mid-Year Examination'],
        ['Human factors causing ill-health: diabetes, hypertension, cancer & prevention through exercise/diet', 'The world of work: core elements of a job contract & Basic Conditions of Employment Act (BCEA)', 'Labour Relations Act (LRA), Employment Equity Act (EEA) & trade unions', 'Work ethics & societal expectations in the 21st century', 'Study strategies for NSC Final Examinations & managing exam anxiety', 'DBE Common Assessment Task (CAT) Section A/B/C Exam Preparation', 'Revision: Post-School Pathways, Fraud/Corruption & Media', 'Revision: Labour Legislation (BCEA/LRA/EEA) & Lifestyle Diseases', 'Trial Examination Prep', 'Term 3 External DBE LO CAT Examination'],
        ['Final NSC Career, Bursary & Registration Readiness', 'Financial & Tax Literacy for School Leavers', 'Civic Responsibility & Constitutional Participation Synthesis', 'Physical Wellbeing & Lifelong Fitness Plan', 'Review of DBE Common Assessment Task Feedback', 'Study & Mental Resilience Clinic for Final Matric Exams', 'Portfolio Verification & SBA Sign-off Check', 'Post-School Transition Checklist (NSFAS / Universities / TVET)', 'Peer Coaching & Exam Readiness', 'Grade 12 Life Orientation Completion'],
      ],
    },
    fet_maths_lit: {
      '10': [
        ['Numbers & calculations with numbers: rounding, ratios, rates & percentages', 'Patterns, relationships & representations: tables, graphs & constant/linear models', 'Financial documents: till slips, municipal bills, bank statements & budgets', 'Tariff systems: electricity, water & cell-phone call tariffs', 'Measurement conversions: metric length, mass, volume & time (12h/24h)', 'Measuring temperature (°C ↔ °F) & time intervals', 'Data handling: developing questions, collecting & classifying data', 'Simple & compound bar graphs, pie charts & histograms', 'Term 1 SBA Assignment', 'Term 1 Controlled Test'],
        ['Finance: Income, expenditure, profit/loss & break-even analysis', 'Interest: simple interest calculations & comparing loan/savings options', 'Banking: account types, bank fees & interpreting fee tables', 'Measurement: perimeter & area of squares, rectangles, triangles & circles', 'Volume of rectangular prisms & cylinders (litres vs cm³)', 'Maps, plans & scales: number scales (1:500) & bar scales', 'Reading seating plans, floor plans & street maps', 'Mid-Year Exam Revision (P1 & P2)', 'Past-Paper Context Practice', 'Term 2 Mid-Year Controlled Examination'],
        ['Taxation: VAT (15% inclusive vs exclusive calculations) & UIF intro', 'Exchange rates: converting ZAR ↔ USD/EUR/GBP in travel contexts', 'Measurement: Body Mass Index (BMI) & health charts', 'Maps & plans: elevation plans, compass directions & assembly instructions', 'Packaging models: fitting boxes inside cartons', 'Data handling: mean, median, mode, range & quartiles', 'Misleading graphs & statistical summaries', 'Probability: expressing P as fraction/decimal/% & tree diagrams', 'Term 3 SBA Investigation', 'Term 3 Controlled Test'],
        ['Revision: Financial Documents, Tariffs, VAT & Simple Interest', 'Revision: Income/Expenditure, Break-Even & Forex', 'Revision: Measurement, Conversions, Perimeter, Area & Volume', 'Revision: Maps, Scales, Floor Plans & Packaging', 'Revision: Data Handling, Averages & Probability', 'Integrated Real-World Case Studies', 'Mock Paper 1 (Finance & Data)', 'Mock Paper 2 (Measurement, Maps & Probability)', 'Formula & Unit-Conversion Audit', 'Term 4 Final Controlled Examination'],
      ],
      '11': [
        ['Patterns & relationships: inverse proportion, constant & step-function graphs', 'Break-even graphs: comparing two cell-phone/rental options visually', 'Finance: Financial documents (payslips, IRP5 intro, invoices) & municipal tiered tariffs', 'Taxation: PAYE personal income tax tables, tax brackets, rebates & UIF', 'Interest & Banking: simple vs compound interest growth tables & inflation', 'Currency conversions & cost of overseas trips', 'Measurement: perimeter, area & total surface area of prisms & cylinders', 'Volume of cones/spheres/cylinders in household/industrial containers', 'Term 1 SBA Investigation', 'Term 1 Controlled Test'],
        ['Maps, plans & models: scaled floor plans, house plans & elevation views', 'Using scale models & 3D packaging optimisation (minimising waste)', 'Route maps, national road distance tables & fuel cost budgeting', 'Data handling: percentiles, quartiles, IQR & box-and-whisker plots', 'Comparing two data sets (boys vs girls / two stores)', 'Probability: two-way contingency tables & tree diagrams for compound events', 'Calculating profit margin %, cost price & selling price', 'Mid-Year Exam Revision (P1 & P2)', 'Context Interpretation Clinic', 'Term 2 Mid-Year Controlled Examination'],
        ['Finance: Hire purchase, microloans & real cost of credit', 'Inflation & CPI impact on purchasing power over decades', 'Exchange rates: buying vs selling bank rates & traveller budgets', 'Measurement: complex irregular shapes & paint/tile/fencing budgeting', 'Time schedules, tides/flight timetables & elapsed time', 'Maps: compass bearings & describing detailed routes', 'Data: scatter plots & positive/negative/no correlation', 'Designing & interpreting statistical surveys', 'Term 3 SBA Project', 'Term 3 Controlled Test'],
        ['Revision: Tiered Tariffs, Payslips, Income Tax & UIF', 'Revision: Compound Interest, Inflation, Loans & Forex', 'Revision: Surface Area, Volume, Tiling & Packaging', 'Revision: House Plans, Route Maps & Scales', 'Revision: Box-and-Whisker, Percentiles & Contingency Tables', 'Integrated Multi-Context NSC Style Drills', 'Mock Paper 1 (100 marks)', 'Mock Paper 2 (100 marks)', 'Marking-Guideline Language Clinic', 'Term 4 Final Controlled Examination'],
      ],
      '12': [
        ['Finance: Financial documents (payslips, municipal bills, bank statements) & tiered tariffs (electricity/water/transport)', 'Taxation: South African SARS tax brackets, primary/secondary/tertiary rebates & medical tax credits', 'Income, expenditure, break-even analysis & business profitability', 'Interest, Loans & Investments: home loans, car finance, factor tables & stokvels', 'Inflation & Exchange Rates: purchasing power & global travel comparisons', 'Data Handling: quartiles, percentiles, growth charts & box-and-whisker interpretation', 'Comparing national/school datasets & identifying bias', 'Term 1 SBA Investigation', 'Term 1 Controlled Test', 'Data & Finance Timed Drill'],
        ['Measurement: metric ↔ imperial conversions (°C/°F, km/miles, kg/lbs)', 'Measurement: perimeter, area, surface area & volume in construction/packaging', 'Maps, plans & representations: 1:50 000 maps, national routes & street grids', 'House plans, building elevations, scale conversions & furniture fitting', 'Assembly instructions & 3D model nets', 'Probability: complex tree diagrams, two-way tables & weather/sport risk', 'Mid-Year NSC Mock: Paper 1 (Finance, Data & Probability)', 'Mid-Year NSC Mock: Paper 2 (Measurement, Maps & Probability)', 'Examiner Report Common-Errors Review', 'Term 2 Mid-Year Controlled Examination'],
        ['Integrated Finance & SARS Tax Exam Riders', 'Integrated Loans, Inflation & Forex Exam Riders', 'Integrated House Plans, Construction & Packaging Exam Riders', 'Integrated Maps, Travel Budgets & Time Schedules', 'Integrated Box-and-Whisker, Percentiles & Dual-Graph Comparison', 'Integrated Two-Way Tables & Compound Probability', 'NSC Paper 1 Full Past-Paper Simulation (150 marks)', 'NSC Paper 2 Full Past-Paper Simulation (150 marks)', 'Trial Examination Prep', 'Term 3 Preparatory / Trial NSC Examination'],
        ['NSC P1 Sprint: Tariffs, Payslips, Tax & Medical Credits', 'NSC P1 Sprint: Loans, Investments, Inflation & Forex', 'NSC P1 Sprint: Data, Percentiles & Box-and-Whisker', 'NSC P2 Sprint: Conversions, Area, Surface Area & Volume', 'NSC P2 Sprint: House Plans, Maps, Scales & Assembly', 'NSC P2 Sprint: Probability Trees & Two-Way Tables', 'Final Timed Paper 1 Practice (150 marks)', 'Final Timed Paper 2 Practice (150 marks)', 'Unit & Rounding Precision Clinic', 'NSC Final External Examination Readiness'],
      ],
    },
    fet_accounting: {
      '10': [
        ['Indigenous & modern bookkeeping concepts + GAAP principles', 'Ethics & internal control in small cash businesses', 'Accounting Equation (A = OE + L) & double-entry rule', 'Cash Receipts Journal (CRJ) & Cash Payments Journal (CPJ) with VAT intro', 'Petty Cash Journal (PCJ) & Imprest System', 'Debtors Journal (DJ) & Debtors Allowances Journal (DAJ)', 'Creditors Journal (CJ) & Creditors Allowances Journal (CAJ)', 'General Journal (GJ): bad debts, interest, drawings & error corrections', 'Posting all journals to General Ledger & Trial Balance', 'Term 1 SBA Assignment & Controlled Test'],
        ['Debtors’ & Creditors’ Ledgers + reconciling Control Accounts', 'Salaries & Wages Journal: gross pay, PAYE, UIF, medical aid, pension & employer contributions', 'Year-end adjustments: trading stock deficit, consumables on hand, depreciation (cost/diminishing)', 'Year-end adjustments: accrued income/expense, prepaid expense & income received in advance', 'Closing transfers & Final Accounts (Trading Account & Profit & Loss Account)', 'Financial Statements of a Sole Trader: Statement of Comprehensive Income (Income Statement)', 'Financial Statements of a Sole Trader: Statement of Financial Position (Balance Sheet) + Notes', 'Mid-Year Exam Revision', 'Mock Sole Trader Statements', 'Term 2 Mid-Year Controlled Examination'],
        ['Financial analysis & interpretation: profitability, liquidity (current/acid test) & solvency ratios', 'Cost accounting concepts: direct materials, direct labour, factory overheads & fixed/variable costs', 'Manufacturing concepts & unit cost calculations', 'Budgeting concepts: personal & business cash budget interpretation', 'VAT calculations (input vs output VAT)', 'Internal control & ethics case studies (stock theft, cash handling)', 'Sole Trader adjustments mastery workshop', 'Ratio analysis decision-making', 'Term 3 SBA Project', 'Term 3 Controlled Test'],
        ['Revision: All Journals (CRJ/CPJ/PCJ/DJ/DAJ/CJ/CAJ/GJ) & Ledgers', 'Revision: Salaries & Wages Journal & GAAP Principles', 'Revision: Year-End Adjustments & Closing Transfers', 'Revision: Sole Trader Income Statement & Balance Sheet', 'Revision: Financial Ratios, Cost Concepts & Budgets', 'Accounting Equation & Error-Correction Clinic', 'Mock Paper 1 (Financial Statements)', 'Mock Paper 2 (Journals, Salaries & Controls)', 'Final Exam Format Check', 'Term 4 Final Controlled Examination'],
      ],
      '11': [
        ['Bank Reconciliation: comparing Bank Statement vs CRJ/CPJ & preparing Bank Reconciliation Statement', 'Creditors’ Reconciliation: reconciling Creditor’s Ledger Account vs Monthly Statement', 'Fixed Assets: Asset Register, depreciation (straight-line vs diminishing-balance) & Asset Disposal Account', 'Note 3 (Tangible/Fixed Assets) complete schedule', 'Partnerships: Formation, Capital & Current Accounts & GAAP', 'Partnerships: Year-end adjustments (interest on capital, salaries, bonus, remaining profit split)', 'Partnerships: Statement of Comprehensive Income & Balance Sheet + Notes', 'Ethics & internal control in partnerships', 'Term 1 SBA Written Task', 'Term 1 Controlled Test'],
        ['Partnerships: Financial ratio analysis (ROE, liquidity, solvency, gearing & return on partners’ equity)', 'Non-Profit Organisations (Clubs): Membership fees, Refreshment/Bar Trading & Income & Expenditure Statement', 'Inventory systems: Periodic vs Perpetual inventory & Cost of Sales calculation', 'Cost Accounting: Production Cost Statement (Direct Materials, Direct Labour, Overheads & Work-in-Progress)', 'Short-form Manufacturing Income Statement & unit cost/break-even', 'Mid-Year Exam Revision: Reconciliations, Asset Disposal & Partnerships', 'Mid-Year Exam Revision: Clubs, Manufacturing & Ratios', 'Mock Partnership Financial Statements', 'Mock Reconciliations Paper', 'Term 2 Mid-Year Controlled Examination'],
        ['Budgeting: Cash Budget (projected receipts, payments & debtors’ collection schedule)', 'Projected Income Statement (comparing budgeted vs actual performance)', 'VAT calculations: VAT Control Account, standard vs zero-rated vs exempt supplies', 'Ethics, internal control & governance across clubs & manufacturing', 'Complex Bank & Creditors’ Reconciliation riders', 'Asset Disposal & Tangible Assets Note 3 drills', 'Production Cost Statement & Break-Even point formula BEP = FC / (SP − VC)', 'Cash Budget Debtors Collection & Creditors Payment schedules', 'Term 3 SBA Project', 'Term 3 Controlled Test'],
        ['Revision: Bank & Creditors’ Reconciliations + Fixed Asset Disposal', 'Revision: Partnership Financial Statements, Notes & Ratios', 'Revision: Clubs & Periodic vs Perpetual Inventory', 'Revision: Cost Accounting, Production Cost Statement & BEP', 'Revision: Cash Budgets, Projected Income Statement & VAT', 'Internal Control & Audit Ethics Scenarios', 'Mock Paper 1 (Financial Reporting)', 'Mock Paper 2 (Reconciliations, Costing & Budgets)', 'Formula & Format Audit', 'Term 4 Final Controlled Examination'],
      ],
      '12': [
        ['Companies: Unique ledger accounts (Ordinary Share Capital, Retained Income, SARS Income Tax, Shareholders for Dividends)', 'Companies: Share buy-backs above/below average price, provisional tax & interim/final dividends', 'Companies: Statement of Comprehensive Income (Income Statement) with year-end adjustments', 'Companies: Statement of Financial Position (Balance Sheet) + Notes (7, 8, 9)', 'Cash Flow Statement: Operating, Investing & Financing Activities + Cash generated from operations Note', 'Analysis & interpretation of Company Financial Statements (ROSHE, EPS, DPS, NAV, Gearing, Liquidity)', 'Corporate governance, King IV Code & Independent Audit Reports (unqualified/qualified/disclaimer)', 'Term 1 SBA Written Task', 'Term 1 Controlled Test', 'Company Ratios & Audit Drill'],
        ['Inventory Valuation: FIFO, Weighted Average & Specific Identification methods', 'Comparing FIFO vs Weighted Average impact on Gross Profit & stockholding period', 'VAT: VAT Control Account, Input/Output VAT & VAT201 submission compliance', 'Reconciliations: Grade 12 integrated Bank, Debtors’ & Creditors’ Age Analysis', 'Fixed Assets: Asset Disposal, Note 3 & internal control over vehicles/equipment', 'Manufacturing / Cost Accounting: Production Cost Statement, unit costs, BEP & variance analysis', 'Mid-Year NSC Mock: Paper 1 (Companies, Cash Flow & Governance)', 'Mid-Year NSC Mock: Paper 2 (Reconciliations, Costing, Budgets, Inventory & VAT)', 'Examiner Report Diagnostics', 'Term 2 Mid-Year Controlled Examination'],
        ['Budgeting: Complex Cash Budget (debtors’ collection & creditors’ payment schedules) & Projected Income Statement', 'Ethics, whistleblowing & forensic accounting case studies', 'Integrated Company Income Statement + Balance Sheet + Cash Flow riders', 'Integrated Inventory Valuation (FIFO/WA) & Cost Accounting riders', 'Integrated Age Analysis, Reconciliations & VAT riders', 'NSC Paper 1 Past-Paper Timed Practice (150 marks)', 'NSC Paper 2 Past-Paper Timed Practice (150 marks)', 'Problem-Solving & Interpretation Written Responses', 'Trial Examination Prep', 'Term 3 Preparatory / Trial NSC Examination'],
        ['NSC P1 Sprint: Company Adjustments, Income Statement & Balance Sheet', 'NSC P1 Sprint: Cash Flow Statement & Notes', 'NSC P1 Sprint: Ratios (ROSHE/Gearing/EPS/NAV) & Audit Reports', 'NSC P2 Sprint: Bank, Creditors’ & Debtors’ Age Reconciliations', 'NSC P2 Sprint: Inventory Valuation (FIFO/Weighted Avg) & VAT', 'NSC P2 Sprint: Production Cost Statement, Break-Even & Cash Budgets', 'Final Timed Paper 1 Simulation (150 marks)', 'Final Timed Paper 2 Simulation (150 marks)', 'Ledger Sign & Narrative Explanation Clinic', 'NSC Final External Examination Readiness'],
      ],
    },
    fet_business: {
      '10': [
        ['Micro environment: 8 business functions, vision, mission & organisational culture', 'Market environment: consumers, suppliers, competitors, intermediaries & NGOs', 'Macro environment: PESTLE factors (Political, Economic, Social, Technological, Legal, Environmental)', 'Interrelationship between micro, market & macro environments', 'Business sectors: primary, secondary & tertiary supply chains', 'Formal vs informal sector & public vs private sectors', 'Contemporary socio-economic issues (inequality, poverty, HIV/AIDS, piracy, strikes)', 'Business responses & CSR against socio-economic challenges', 'Term 1 SBA Presentation', 'Term 1 Controlled Test'],
        ['Social responsibility & corporate citizenship', 'Forms of ownership: Sole Trader, Partnership, Close Corporation, Co-operative', 'Forms of ownership: Private (Pty) Ltd, Public (Ltd) & Non-Profit Company (NPC)', 'State-Owned Companies (SOC) & comparing capital, continuity, tax & liability', 'Creative thinking & problem-solving techniques (Delphi, Force-Field, Brainstorming, Mind-mapping)', 'Business opportunity identification & market research', 'Business location factors & contracts (employment, lease, insurance)', 'Mid-Year Revision (Environments & Ownership)', 'Essay Question Technique (P1 & P2)', 'Term 2 Mid-Year Controlled Examination'],
        ['Presentation of business information: verbal vs non-verbal (tables, graphs, slides)', 'Business Plan components: executive summary, marketing, operations, financial plan', 'Entrepreneurial qualities & success factors', 'Self-management, time management & teamwork (Tuckman’s stages)', 'Understanding consumer & labour rights intro', 'Drafting a mock Business Plan', 'Visual aids & handling audience Q&A', 'Conflict resolution in teams', 'Term 3 SBA Project', 'Term 3 Consolidation'],
        ['Relationships & team performance in business environments', 'Revision: Micro, Market & Macro Environments + Sectors', 'Revision: Contemporary Socio-Economic Issues & CSR', 'Revision: Forms of Ownership & Creative Thinking', 'Revision: Business Plans, Presentations & Self-Management', 'Case Study & Data-Response Practice', 'Mock Paper 1 (Environments & Operations)', 'Mock Paper 2 (Ventures & Roles)', '40-Mark Essay Structuring Clinic', 'Term 4 Final Controlled Examination'],
      ],
      '11': [
        ['Influences & control over business environments (challenges of micro, market, macro)', 'Adapting to challenges: lobbying, networking, power relations & mergers/acquisitions', 'Contemporary socio-economic issues: inflation, piracy, counterfeiting, trade unions & dumping', 'Business sectors: forward & backward linkages', 'Benefits of a company over other ownership forms & avenues of acquiring a business (franchising, outsourcing, leasing)', 'Stress, crisis & change management in the workplace', 'Professionalism vs ethics & code of ethics', 'Avenues of acquiring a business comparison', 'Term 1 SBA Presentation', 'Term 1 Controlled Test'],
        ['Creative thinking & problem-solving: Routine vs creative, Delphi & Force-Field analysis', 'Transforming a business plan into an action plan (Gantt charts, WBS & timelines)', 'Setting up/starting a business venture & funding sources (equity vs debt capital)', 'Presentation of business information: reports, visual aids & responding to feedback', 'Marketing function: 4Ps (Product, Price, Place, Promotion), branding & packaging', 'Production function: production systems (mass, batch, job), safety & quality control', 'Mid-Year Revision (Environments, Ventures & Operations)', 'Essay Writing Workshop (40 marks)', 'Case Study Drills', 'Term 2 Mid-Year Controlled Examination'],
        ['Entrepreneurial qualities & citizenship roles of business', 'Team dynamics: stages of team development (forming, storming, norming, performing, adjourning)', 'Conflict management & workplace grievance procedures', 'Introduction to Human Resources & Labour legislation', 'Marketing & Production strategies applied to SA enterprises', 'Funding comparison: JSE, bank loans, angel investors & venture capital', 'Drafting a Gantt chart & action plan', 'Presentation critique exercise', 'Term 3 SBA Project', 'Term 3 Consolidation'],
        ['Revision: Challenges & Adapting to Business Environments', 'Revision: Franchising, Outsourcing, Leasing & Ownership', 'Revision: Action Plans, Marketing (4Ps) & Production Quality', 'Revision: Ethics, Professionalism, Stress/Crisis & Team Dynamics', 'Integrated Essay & Scenario Practice', 'Mock Paper 1 (Environments & Operations)', 'Mock Paper 2 (Ventures & Roles)', 'Command Word Clinic (Outline, Explain, Evaluate, Recommend)', 'Exam Timing Strategy', 'Term 4 Final Controlled Examination'],
      ],
      '12': [
        ['Impact of Recent Legislation: Skills Development Act (SDA) & SETAs', 'Labour Relations Act (LRA) & Employment Equity Act (EEA)', 'Basic Conditions of Employment Act (BCEA) & COIDA', 'Broad-Based Black Economic Empowerment (BBBEE) & National Credit Act / Consumer Protection Act (NCA/CPA)', 'Human Resources Function: recruitment, selection, induction, placement, salaries & termination', 'Ethics & Professionalism: King Code (transparency, accountability, responsibility) & unethical practices', 'Creative Thinking & Problem Solving: Delphi, Force-Field, Brainstorming & Nominal Group', 'Business Strategies: strategic management, SWOT, PESTLE, Porter’s Five Forces & diversification/defensive strategies', 'Term 1 SBA Project & Oral', 'Term 1 Controlled Test'],
        ['Corporate Social Responsibility (CSR) vs Corporate Social Investment (CSI) & triple bottom line', 'Human Rights, Inclusivity & Environmental Issues in the workplace', 'Team Performance Assessment & Conflict Management (grievance vs dispute)', 'Investment — Securities: JSE functions, shares, unit trusts, RSA Retail Savings Bonds & risk vs return', 'Investment — Insurance: compulsory (UIF, RAF, COIDA) vs non-compulsory, indemnification & average clause', 'Forms of Ownership: impact on success/failure of Sole Trader, Partnership, Pty Ltd, Ltd, SOC & NPC', 'Presentation & Data Response: verbal/non-verbal & feedback handling', 'Mid-Year NSC Mock: Paper 1 (Environments & Operations)', 'Mid-Year NSC Mock: Paper 2 (Ventures & Roles)', 'Term 2 Mid-Year Controlled Examination'],
        ['Management & Leadership: Leadership styles (Democratic, Autocratic, Laissez-Faire, Charismatic, Transactional) & theories (Situational/Transformational)', 'Quality of Performance: QC vs QA, TQM elements (continuous improvement, PDCA cycle) & impact on business functions', 'Integrated Legislation + HR + Quality NSC Essay & Case Drills (Paper 1)', 'Integrated Strategies + Investment + Insurance + CSR + Leadership Drills (Paper 2)', 'Average Clause & Simple/Compound Investment calculations', 'Porter’s Five Forces & Defensive/Intensive Strategy analysis', 'NSC Paper 1 Timed Mock (150 marks)', 'NSC Paper 2 Timed Mock (150 marks)', 'Trial Examination Prep', 'Term 3 Preparatory / Trial NSC Examination'],
        ['NSC P1 Sprint: Legislation (SDA, LRA, EEA, BCEA, COIDA, BBBEE, NCA, CPA)', 'NSC P1 Sprint: Business Strategies (SWOT, PESTLE, Porter’s 5, Diversification)', 'NSC P1 Sprint: Human Resources & Total Quality Management (TQM)', 'NSC P2 Sprint: Leadership Styles, Investments (JSE/Bonds) & Insurance', 'NSC P2 Sprint: Forms of Ownership, Ethics, King Code & CSR/CSI', 'NSC P2 Sprint: Creative Problem Solving, Team Conflict & Presentations', '40-Mark NSC Essay Mastery (Introduction, Body, Conclusion, LASO)', 'Full Timed Paper 1 & Paper 2 Simulation', 'Marking-Guideline Keyword Review', 'NSC Final External Examination Readiness'],
      ],
    },
    fet_economics: {
      '10': [
        ['Economics basic concepts: scarcity, choice, opportunity cost & branches (micro/macro)', 'Circular flow model (2-sector & 4-sector) & GDP concepts', 'Quantitative elements: injections vs leakages & national aggregates', 'Business cycles: phases (upswing, peak, downswing, trough) & exogenous/endogenous causes', 'Dynamics of markets: demand, supply, utility & equilibrium price', 'Market types: perfect vs imperfect market characteristics', 'Production possibility curves (PPC) & opportunity cost', 'Public sector role & market failure intro', 'Term 1 SBA Assignment', 'Term 1 Controlled Test'],
        ['Public sector intervention: indirect taxes, subsidies, maximum/minimum prices', 'Economic growth, wealth creation & South African economic history (early trade/mining)', 'Industrial development, banking evolution & urbanisation in SA', 'Population & labour force: economically active population (EAP), dependency & migration', 'Unemployment types (structural, frictional, seasonal, cyclical) in South Africa', 'Economic redress & growth challenges', 'Mid-Year Exam Revision (Macro & Micro)', 'Essay & Diagram Drawing Practice', 'Mid-Year Diagnostic Check', 'Term 2 Mid-Year Controlled Examination'],
        ['Labour relations: trade unions, collective bargaining, CCMA & productivity', 'Economic redress: land reform, BBBEE & Reconstruction/Development initiatives', 'Growth, development & globalisation impacts on South Africa', 'Unemployment alleviation strategies (EPWP, skills training, SMMEs)', 'Environmental sustainability & market pricing of pollution', 'Interpreting Stats SA labour force quarterly graphs', 'Macro & Micro quantitative calculations', 'Economic essay structure (P1 & P2)', 'Term 3 SBA Project', 'Term 3 Controlled Test'],
        ['Revision: Scarcity, Circular Flow & Business Cycles', 'Revision: Markets, PPC, Public Sector Price Controls & Subsidies', 'Revision: SA Economic History, Population & Labour Force', 'Revision: Unemployment, Trade Unions & Economic Redress', 'Diagram Mastery (Circular Flow, Business Cycle, PPC, Demand/Supply)', 'Mock Paper 1 (Macroeconomics & Pursuits)', 'Mock Paper 2 (Microeconomics & Contemporary Issues)', 'Data-Response & Cartoon Analysis', 'Final Vocabulary & Definitions Review', 'Term 4 Final Controlled Examination'],
      ],
      '11': [
        ['Factors of production & their remuneration (rent, wages, interest, profit)', 'Circular flow & economic goods vs services; national income accounting', 'Final consumption expenditure (C), capital formation (I) & government spending (G)', 'Economic systems: Market, Centrally Planned & Mixed (SA’s mixed economy)', 'Economic structure of SA: Primary, Secondary & Tertiary sectors & infrastructure', 'Microeconomics: Relationships between markets (substitutes, complements, factor/product)', 'Effects of cost & revenue on price and quantity: total, average & marginal curves', 'Price elasticity of demand (PED), supply (PES) & cross/income elasticity', 'Term 1 SBA Research Task', 'Term 1 Controlled Test'],
        ['Elasticity calculations & total revenue implications', 'Economic growth vs economic development & Lorenz curve / Gini coefficient', 'Wealth creation & poverty reduction strategies in South Africa', 'Money & banking: functions of money, SARB roles, repo rate & monetary policy', 'Bank failures, microfinance & indigenous saving systems (stokvels)', 'Economic redress & South Africa’s NDP (National Development Plan)', 'Mid-Year Revision (Circular Flow, Systems, Costs/Revenue & Elasticity)', 'Essay & Diagram Practice (Cost Curves & Lorenz Curve)', 'Mid-Year Mock Drill', 'Term 2 Mid-Year Controlled Examination'],
        ['Economic development & globalisation: North-South divide, trade liberalisation & MNCs', 'Environmental deterioration: climate change, biodiversity loss & conservation', 'Sustainable development agreements (Kyoto/Paris) & green taxes', 'International trade benefits & comparative advantage intro', 'Cost & revenue curve profitability points (profit max & loss min)', 'Evaluating South Africa’s infrastructure bottlenecks (energy, rail, ports)', 'Interpreting SARB & World Bank data', 'Macroeconomic vs microeconomic policy essays', 'Term 3 SBA Project', 'Term 3 Controlled Test'],
        ['Revision: Factors of Production, Systems & SA Economic Sectors', 'Revision: Relationships Between Markets, Cost/Revenue & Elasticity', 'Revision: Growth, Poverty, Gini, SARB & Monetary Policy', 'Revision: Globalisation, North-South Divide & Environmental Sustainability', 'Diagram Mastery (Cost/Revenue Curves, PED, Lorenz Curve)', 'Mock Paper 1 (Macro & Pursuits)', 'Mock Paper 2 (Micro & Contemporary Issues)', 'Data-Response & Policy Analysis', 'Formula & Definitions Clinic', 'Term 4 Final Controlled Examination'],
      ],
      '12': [
        ['Circular Flow Model: open economy, leakages/injections & National Account aggregates (GDP, GNI, GDE)', 'The Multiplier: formula k = 1/(1−mpc) & graphical derivation', 'Business Cycles: endogenous (Keynesian) vs exogenous (Monetarist) causes & fiscal/monetary policies', 'Forecasting tools: leading/coincident/lagging indicators, moving averages & amplitude', 'Public Sector: composition, necessity, fiscal policy (Laffer curve) & public sector failure', 'Foreign Exchange Markets: balance of payments (Current/Financial accounts), exchange rates & SARB intervention', 'Perfect Competition: individual firm vs industry, short-run & long-run equilibrium & shut-down point', 'Imperfect Markets: Monopoly (AR/MR/MC), Oligopoly (kinked demand/cartels) & Monopolistic Competition', 'Term 1 SBA Assignment', 'Term 1 Controlled Test'],
        ['Market Failures: externalities, missing/public goods, merit/demerit goods, immobility & CBA (Cost-Benefit Analysis)', 'Economic Growth & Development: demand-side vs supply-side policies & South African initiatives (GEAR, ASGISA, NGP, NDP)', 'Industrial Development Policies: SEZs, IDZs, DTI incentives & spatial development initiatives', 'South Africa’s economic & social indicators (CPI, PPI, repo rate, HDI, literacy, life expectancy)', 'International Trade Policies: free trade vs protectionism (tariffs, quotas, subsidies, AGOA/AfCFTA)', 'Mid-Year NSC Mock: Paper 1 (Macroeconomics & Pursuits)', 'Mid-Year NSC Mock: Paper 2 (Microeconomics & Contemporary Issues)', 'Graph & Essay Structuring Clinic (26-mark essays)', 'Examiner Report Diagnostics', 'Term 2 Mid-Year Controlled Examination'],
        ['Contemporary Issues: Inflation (demand-pull vs cost-push, CPI, inflation targeting 3–6%)', 'Contemporary Issues: Tourism (types, benefits, multiplier & SA indigenous/eco-tourism)', 'Contemporary Issues: Environmental Sustainability (pollution, market-based vs command-and-control)', 'Integrated Macroeconomics + Multiplier + Forex + Protectionism NSC Drills', 'Integrated Perfect vs Imperfect Markets + Market Failure + Inflation Drills', 'NSC Paper 1 Full Past-Paper Simulation (150 marks)', 'NSC Paper 2 Full Past-Paper Simulation (150 marks)', 'Cost-Benefit Analysis & Laffer Curve Evaluation', 'Trial Examination Prep', 'Term 3 Preparatory / Trial NSC Examination'],
        ['NSC P1 Sprint: Circular Flow, Multiplier & Business Cycles', 'NSC P1 Sprint: Public Sector, BoP, Forex & Protectionism', 'NSC P1 Sprint: Growth/Dev Policies, IDZs & Economic Indicators', 'NSC P2 Sprint: Perfect Market & Shutdown/Long-Run Equilibria', 'NSC P2 Sprint: Monopoly, Oligopoly, Monopolistic & Market Failures', 'NSC P2 Sprint: Inflation, Tourism & Environmental Sustainability', '26-Mark NSC Economics Essay Clinic (Diagrams + Evaluation)', 'Final Timed Paper 1 & Paper 2 Simulations', 'Formula & Indicator Precision Review', 'NSC Final External Examination Readiness'],
      ],
    },
    fet_geography: {
      '10': [
        ['Atmosphere: composition, layers & ozone role', 'Heating of the atmosphere: insolation, albedo, terrestrial radiation & greenhouse effect', 'Temperature variations: latitude, altitude, ocean currents & aspect', 'Moisture in the atmosphere: condensation, clouds & convectional/orographic/frontal rain', 'Synoptic weather maps & station models', 'Structure of the Earth & Plate Tectonics (divergent, convergent, transform)', 'Folding, faulting, earthquakes & volcanoes', 'Classification of rocks (igneous, sedimentary, metamorphic)', 'Term 1 SBA Practical', 'Term 1 Controlled Test'],
        ['Mapwork: 1:50 000 topographic & orthophoto maps, direction, bearing & scale', 'Population Geography: distribution, density & factors affecting settlement', 'Population structure: age-sex pyramids (developing vs developed)', 'Population growth, demographic transition model & overpopulation', 'Population movements: rural-urban migration, push/pull & refugees', 'HIV & AIDS demographic impacts in Southern Africa', 'Mid-Year Exam Revision (Atmosphere, Geomorphology & Population)', 'Topographic Map Calculations (distance, area, bearing)', 'Synoptic Map Reading Drill', 'Term 2 Mid-Year Controlled Examination'],
        ['Water Resources: world oceans, currents & water in SA', 'The water management cycle, dams, inter-basin transfer schemes (LHWP) & wetlands', 'Floods: physical/human causes & flood hydrographs', 'GIS Foundations: components, spatial vs attribute data & vector vs raster', 'Topographic cross-sections & vertical exaggeration', 'Water conservation & desalination/recycling strategies', 'Mapping population density vs rainfall in SA', 'Climate change effects on Southern African water', 'Term 3 SBA GIS / Map Project', 'Term 3 Consolidation'],
        ['Revision: Atmosphere Heating, Rainfall & Synoptic Charts', 'Revision: Plate Tectonics, Folding, Faulting & Volcanoes', 'Revision: Population Pyramids, Migration & Demographic Model', 'Revision: Water Management, Floods & Inter-Basin Transfers', 'Revision: Topographic Mapwork & GIS Concepts', 'Mock Paper 1 (Climate, Geomorphology & Maps)', 'Mock Paper 2 (Population, Water & GIS)', 'Map Skills & Cross-Section Clinic', 'Examiner Feedback Workshop', 'Term 4 Final Controlled Examination'],
      ],
      '11': [
        ['Atmosphere: Earth’s energy balance, seasons & pressure belts', 'Global air circulation (Tri-cellular: Hadley, Ferrel, Polar) & Coriolis force', 'Primary, secondary & local winds (monsoons, Föhn, berg winds)', 'El Niño vs La Niña & drought/desertification in Africa', 'Geomorphology: Horizontally layered rocks (canyons, mesas, buttes, conical hills)', 'Inclined strata (homoclinal ridges, cuestas, hogbacks) & massive igneous domes/tors', 'Slopes: slope elements (crest, cliff, talus, pediment) & mass movements', 'Slope instability & human management', 'Term 1 SBA Practical', 'Term 1 Controlled Test'],
        ['Mapwork: magnetic declination, true bearing & gradient calculations', 'Development Geography: LEDCs vs MEDCs, GDP, GNP, HDI & Gini indicators', 'Models of development (Rostow’s stages, Core-Periphery) & trade imbalances', 'Globalisation, fair trade, aid (bilateral, humanitarian, conditional) & gender equity', 'Resources & Sustainability: soil erosion, conventional vs non-conventional energy', 'South Africa’s energy mix (coal, nuclear, solar, wind) & carbon footprint', 'Mid-Year Exam Revision (Global Circulation, Slopes & Development)', 'Map Calculations & Gradient Clinic', 'GIS Buffering & Overlay Intro', 'Term 2 Mid-Year Controlled Examination'],
        ['Energy management: solar/wind potential in Northern & Western Cape', 'Mining & environmental sustainability in South Africa', 'GIS: resolution, spectral signature, remote sensing & buffering', 'Topographic & orthophoto map interpretation of structural landforms', 'Drought & food security in the Sahel & Southern Africa', 'Case studies: mass movements (landslides/mudflows)', 'Trade vs Aid policy evaluation essays', 'Integrating GIS with environmental impact', 'Term 3 SBA Research Project', 'Term 3 Consolidation'],
        ['Revision: Global Circulation, El Niño/La Niña & Drought', 'Revision: Structural Landforms, Slopes & Mass Movements', 'Revision: Development Models, Trade & Aid', 'Revision: Soil, Energy & Sustainability in SA', 'Revision: Topographic Gradient, Magnetic Declination & GIS', 'Mock Paper 1 (Climate, Geomorphology & Maps)', 'Mock Paper 2 (Development, Resources & GIS)', 'Paragraph & Source Analysis Clinic', 'Formula & Calculation Audit', 'Term 4 Final Controlled Examination'],
      ],
      '12': [
        ['Climatology: Mid-latitude cyclones (warm/cold fronts, weather changes & synoptic interpretation)', 'Tropical cyclones (formation, eye, quadrants, Dvorak/impacts in Mozambique/SA)', 'Subtropical anticyclones (South Atlantic, South Indian, Kalahari High) & berg winds', 'Valley climates (katabatic/anabatic winds, frost pockets, thermal belt) & Urban Heat Islands', 'Fluvial Geomorphology: drainage basins, drainage density & stream orders', 'Laminar vs turbulent flow, river grading (longitudinal/transverse profiles) & rejuvenation', 'Fluvial landforms (meanders, oxbow lakes, levees, deltas, waterfalls) & river capture', 'Catchment & river management in South Africa', 'Term 1 SBA Mapwork & Theory Test', 'Synoptic & Fluvial Case Drills'],
        ['Rural & Urban Settlement Geography: site, situation, patterns & land reform in SA', 'Urban hierarchy, central place theory & urban land-use zones (CBD, transition, suburbs)', 'Urbanisation challenges: informal settlements, traffic congestion & urban renewal', 'Economic Geography of South Africa: contribution of Primary, Secondary, Tertiary & Quaternary sectors', 'Agriculture: food security, small-scale vs large-scale & GMOs', 'Mining in SA (gold, platinum, coal) & industrial regions (PWV/Gauteng, Western Cape, eThekwini, PE-Uitenhage)', 'Spatial Development Initiatives (SDIs), IDZs & Informal Sector importance', 'Mid-Year NSC Mock: Paper 1 (Climate, Geomorphology & Mapwork)', 'Mid-Year NSC Mock: Paper 2 (Settlement, Economic Geog & GIS)', 'Term 2 Mid-Year Controlled Examination'],
        ['GIS Mastery: data layering, spatial resolution, querying, buffering & data integration', 'Topographic & Orthophoto Mapwork: magnetic declination update, gradient, cross-sections & intervisibility', 'Integrated Climatology + Fluvial Geomorphology NSC Drills', 'Integrated Settlement + Economic Geography (PWV/IDZs/Food Security) Drills', 'Synoptic Weather Map & Drainage Basin riders', 'NSC Paper 1 Full Past-Paper Simulation (150 marks)', 'NSC Paper 2 Full Past-Paper Simulation (150 marks)', 'Map Calculations & GIS Paragraph Clinic', 'Trial Examination Prep', 'Term 3 Preparatory / Trial NSC Examination'],
        ['NSC P1 Sprint: Mid-Latitude, Tropical Cyclones & Anticyclones', 'NSC P1 Sprint: Valley Climates, Urban Heat Islands & Fluvial Profiles', 'NSC P1 Sprint: River Capture, Rejuvenation & Catchment Management', 'NSC P2 Sprint: Rural/Urban Settlements, Models & Urban Issues', 'NSC P2 Sprint: SA Agriculture, Mining, PWV, IDZs & Informal Sector', 'NSC P2 Sprint: GIS Remote Sensing, Buffering & Topographic Mapwork', 'Final Timed Paper 1 & Paper 2 Simulations', 'Cross-Section & Magnetic Declination Audit', 'Examiner Command-Word Review', 'NSC Final External Examination Readiness'],
      ],
    },
    fet_history: {
      '10': [
        ['World around 1600: Ming Dynasty China, Songhai Empire (West Africa), Mughal India & European societies', 'European expansion & conquest (15th–18th centuries): Spanish in Americas & Portuguese/Dutch trade', 'Dutch & Portuguese maritime power & Indian Ocean networks', 'French Revolution: causes (Estates, Enlightenment, taxation)', 'Course of French Revolution: Bastille, Declaration of Rights, Reign of Terror & Napoleon', 'Legacies of the French Revolution globally & in Haiti (Toussaint Louverture)', 'Source-based skills: reliability, bias, corroboration & provenance', 'Essay structure: line of argument & factual evidence', 'Term 1 SBA Source & Essay Task', 'Term 1 Controlled Test'],
        ['Transformations in Southern Africa after 1750: early chiefdoms & trade', 'Political revolution in KwaZulu-Natal: Rise of the Zulu Kingdom under Shaka', 'The Mfecane: migrations, Sotho (Moshoeshoe), Ndebele (Mzilikazi) & Swazi state-building', 'Colonial expansion after 1750: British Cape Colony (1806), Xhosa frontier & abolition of slavery', 'The Great Trek (Voortrekkers) & impact on interior kingdoms', 'Boer Republics, British annexation & shifting alliances', 'Mid-Year Revision (1600s Empires, French Rev & Southern Africa 1750–1850)', 'Historical Essay Workshop', 'Source Utility Evaluation Drill', 'Term 2 Mid-Year Controlled Examination'],
        ['The South African War (1899–1902): causes (gold, Uitlanders, imperial rivalry)', 'Phases of the War: sieges, scorched earth & guerrilla warfare', 'Role & experiences of Black South Africans, women & children in concentration camps', 'Treaty of Vereeniging (1902) & Union of South Africa (1910)', 'The 1913 Natives’ Land Act: origins, provisions & dispossession impact', 'Sol Plaatje’s "Native Life in South Africa" source study', 'Heritage & oral history investigation', 'Historiography: comparing conflicting accounts of the SA War', 'Term 3 SBA Research Project', 'Term 3 Consolidation'],
        ['Revision: Ming, Songhai, Mughal & Colonial Conquests', 'Revision: French Revolution & Napoleonic Legacies', 'Revision: Southern Africa 1750–1850 (Zulu, Sotho, British & Boers)', 'Revision: South African War (1899–1902) & 1913 Land Act', 'Source-Based Skills Drill (Level 1, 2, 3 questions)', 'Essay Writing Workshop (PEEL & sustained line of argument)', 'Mock History Paper', 'Marking Rubric & Evidence-Check Clinic', 'Historical Chronology Review', 'Term 4 Final Controlled Examination'],
      ],
      '11': [
        ['Communism in Russia (1900–1940): 1917 February & October Revolutions (Lenin)', 'Civil War, War Communism, NEP & Stalin’s Five-Year Plans / Collectivisation / Purges', 'Capitalism in the USA (1900–1940): Roaring Twenties & 1929 Wall Street Crash', 'The Great Depression & Roosevelt’s New Deal (Relief, Recovery, Reform)', 'Comparing Soviet Communism vs American Capitalism', 'Ideas of Race in the late 19th & 20th centuries: pseudo-scientific racism & Social Darwinism', 'Case studies: Australia (Stolen Generations) & Nazi Germany racial laws & Holocaust', 'Eugenics critique through primary historical records', 'Term 1 SBA Source & Essay Task', 'Term 1 Controlled Test'],
        ['Nationalism in South Africa: African Nationalism — APO, SANNC/ANC (1912), ICU & 1940s Youth League', 'Programme of Action (1949) & rise of mass resistance', 'Afrikaner Nationalism: 1930s Broederbond, Economic Movement, 1938 Centenary & 1948 election', 'Middle East Nationalism: Arab & Jewish nationalism leading to 1948–1967 conflicts', 'Nationalism in Africa: Ghana (Kwame Nkrumah, 1957 independence)', 'Comparing liberation strategies across Africa', 'Mid-Year Exam Revision (Russia, USA, Ideas of Race & Nationalisms)', 'Essay & Comparative Source Drills', 'Mid-Year Diagnostic', 'Term 2 Mid-Year Controlled Examination'],
        ['Apartheid South Africa (1940s–1960s): Global decolonisation vs NP segregation', 'Legal pillars of Apartheid: Mixed Marriages, Group Areas, Population Registration, Bantu Education & Pass Laws', '1950s Non-Violent Resistance: Defiance Campaign (1952), Freedom Charter (1955) & Women’s March (1956)', '1960 Sharpeville Massacre, banning of ANC/PAC & turn to armed struggle (MK/Poqo)', '1963–1964 Rivonia Trial & life sentences on Robben Island', 'Evaluating primary archival speeches & trial records', 'Preparing a Grade 11 Heritage Investigation', 'Linking global Cold War dynamics to 1960s Southern Africa', 'Term 3 SBA Research Task', 'Term 3 Consolidation'],
        ['Revision: Russian Revolution & Stalin’s USSR', 'Revision: US Boom, 1929 Crash & New Deal', 'Revision: Pseudo-Scientific Racism & Nazi Germany', 'Revision: African, Afrikaner & Middle East Nationalisms', 'Revision: Apartheid Laws & 1950s–1960s Resistance', 'Source-Based Reliability & Usefulness Mastery', '3-Paragraph & Full Historical Essay Clinic', 'Mock Paper 1 & Paper 2 Drills', 'Chronology & Historiography Audit', 'Term 4 Final Controlled Examination'],
      ],
      '12': [
        ['Cold War Origins: Yalta & Potsdam Conferences, Iron Curtain, Truman Doctrine & Marshall Plan', 'Cold War in Europe: Berlin Blockade/Airlift & Berlin Wall; Containment', 'Case Study: China or Vietnam War (1954–1975) — guerrilla tactics, Tet Offensive & US withdrawal', 'Independent Africa: Congo (Lumumba, Mobutu) vs Tanzania (Nyerere & Ujamaa)', 'Independent Africa: Angola — civil war, South African/Cuban involvement & Cuito Cuanavale (1987–88)', 'Civil Society Protests (1950s–1970s): US Civil Rights Movement (Montgomery, MLK, Selma, Civil Rights Act)', 'Black Power Movement (Malcolm X, Stokely Carmichael, Black Panthers)', 'Women’s Liberation & Anti-War protests', 'Term 1 SBA Source & Essay Task', 'Term 1 Controlled Test'],
        ['Civil Resistance in South Africa (1970s–1980s): Black Consciousness (Steve Biko & SASO)', '1976 Soweto Uprising: causes, course & impact', 'PW Botha’s Total Strategy vs UDF, COSATU, civic boycotts & international sanctions', 'Coming of Democracy (1990–1994): unbanning, release of Mandela, CODESA I & II', 'Violence & turning points (Boipatong, Bisho, Chris Hani assassination) to 27 April 1994', 'The Truth and Reconciliation Commission (TRC): restorative justice, amnesty & criticisms', 'Mid-Year NSC Mock: Paper 1 (Cold War, Angola, US Civil Rights/Black Power)', 'Mid-Year NSC Mock: Paper 2 (BC/1980s Resistance, 1990–94 Democracy, TRC & Globalisation)', 'Essay & Paragraph Synthesis', 'Term 2 Mid-Year Controlled Examination'],
        ['The End of the Cold War & New World Order: Gorbachev (Glasnost/Perestroika), fall of Berlin Wall (1989) & impact on SA (1990)', 'Globalisation: BRICS, neo-liberal economics & African debt/development debates', 'Integrated Paper 1 Source-Based & Essay Mastery (Vietnam, Angola, Civil Rights/Black Power)', 'Integrated Paper 2 Source-Based & Essay Mastery (Biko/1980s, Negotiated Settlement, TRC, End of Cold War)', 'Multi-Source Paragraph Questions (Level 3 8-mark synthesis)', 'Evaluating Reliability, Bias & Limitations of Primary Evidence', 'NSC Paper 1 Full Past-Paper Simulation (150 marks)', 'NSC Paper 2 Full Past-Paper Simulation (150 marks)', 'Trial Examination Prep', 'Term 3 Preparatory / Trial NSC Examination'],
        ['NSC P1 Sprint: Origins of Cold War & Vietnam', 'NSC P1 Sprint: Independent Africa (Congo/Tanzania/Angola)', 'NSC P1 Sprint: US Civil Rights & Black Power Movements', 'NSC P2 Sprint: Black Consciousness & 1980s Internal/External Resistance', 'NSC P2 Sprint: 1990–1994 Negotiations & TRC', 'NSC P2 Sprint: End of Cold War (1989) & Globalisation', 'Full Timed Paper 1 & Paper 2 Simulations', '50-Mark Historical Essay Argument Audit', 'Level 3 Source-Comparison Clinic', 'NSC Final External Examination Readiness'],
      ],
    },
  };

  // Check if explicit grade-specific plan exists
  const directMatch = plansBySubjectAndGrade[subject.id]?.[b];
  if (directMatch) return directMatch;

  // 5. Remaining FET & Senior Phase subjects — generate authentic grade-specific 4-term DBE ATP progressions!
  const gradeTag = gNum === 0 ? 'Grade R' : `Grade ${gNum}`;
  const isG10 = gNum === 10;
  const isG11 = gNum === 11;
  const isG12 = gNum === 12;

  const specializedById: Record<string, Record<'g10' | 'g11' | 'g12' | 'other', FourTermPlan>> = {
    fet_cat: {
      g10: [
        ['Systems Tech: General concepts, hardware (input/output/storage) & software basics', 'File management, extensions & folder paths', 'Word Processing I: formatting, styles, page layout & mail-merge intro', 'Digital citizenship, ergonomics & green computing', 'Networks intro: PAN, HAN, LAN & wireless routers', 'Spreadsheets I: cells, SUM, AVERAGE, MIN, MAX, COUNT & charts', 'Information Management: defining tasks & search strategies', 'Practical File & Folder Drill', 'Term 1 SBA Practical Test', 'Term 1 Controlled Theory Test'],
        ['Spreadsheets II: COUNTA, COUNTIF, IF functions & sorting', 'Word Processing II: tables, columns, automatic TOC & citations', 'Internet & WWW: browsers, URLs, search engines & evaluating online sources', 'E-communications: email etiquette, netiquette & malware risks', 'Data vs Information & questionnaire design', 'Practical Integration (Word + Excel)', 'Theory Exam Prep: Hardware & Networks', 'Mid-Year Practical Mock (P1)', 'Mid-Year Theory Mock (P2)', 'Term 2 Mid-Year Controlled Examination'],
        ['Databases (Access) intro: tables, fields, data types & primary keys', 'Databases: queries, sorting & simple forms/reports', 'HTML Web Authoring I: basic tags (html, head, body, h1-h6, p, br, hr)', 'HTML II: lists, hyperlinks & inserting images', 'Information Management PAT Phase 1 & 2 (research & Excel analysis)', 'Social Implications: digital divide, licensing & copyright', 'Advanced Word & Excel formatting checks', 'PAT Phase 3 (Word Report / Website)', 'Term 3 SBA Practical', 'Term 3 Consolidation'],
        ['Revision: Word Processing & Mail Merge', 'Revision: Spreadsheets (IF, COUNTIF, Charts)', 'Revision: Access Databases & HTML Tags', 'Revision: Hardware, Software, Networks & Social Implications', 'Integrated Practical Mock Paper 1', 'Integrated Theory Mock Paper 2', 'PAT Final Portfolio Check', 'Troubleshooting File Links & Formulas', 'Exam Technique Clinic', 'Term 4 Final Controlled Examination'],
      ],
      g11: [
        ['Systems Tech: CPU, RAM vs ROM, BIOS, SSD vs HDD & mobile/assistive devices', 'Application vs system software, cloud apps & licensing models', 'Word Processing: section breaks, headers/footers, mail merge & forms', 'Spreadsheets: COUNTIFS, SUMIF, complex IF, absolute references ($)', 'Networks: LAN/WAN, client-server vs P2P, bandwidth, fibre & VPNs', 'Social Implications: online privacy, POPIA basics & cybercrime', 'Information Management: formulating research questions & validating data', 'Practical Drill: Word + Excel', 'Term 1 SBA Practical Test', 'Term 1 Theory Test'],
        ['Databases: validation rules, input masks, calculated fields & query criteria', 'Databases: grouped reports & multi-field sorting', 'HTML Web Design: tables, CSS inline attributes, anchors & alt text', 'Internet technologies: VoIP, RSS, streaming, cloud storage & IoT', 'Software bugs, patches, utilities & backup strategies', 'PAT Phase 1: Research, survey & data capture', 'Mid-Year Practical Mock (P1)', 'Mid-Year Theory Mock (P2)', 'Examiner Report Diagnostics', 'Term 2 Mid-Year Controlled Examination'],
        ['Spreadsheets: VLOOKUP/HLOOKUP, date/text functions (LEFT, MID, LEN) & conditional formatting', 'Word Processing: automatic bibliography, cross-references & indexes', 'PAT Phase 2: Spreadsheet & Database analysis with charts & queries', 'PAT Phase 3: Final Word Report & HTML summary website', 'Network security: firewalls, 2FA, biometrics & social engineering', 'Accessibility tech & ethical AI/data use', 'Practical Integration Drill', 'Theory Revision: Systems & Internet Tech', 'Term 3 SBA PAT Check', 'Term 3 Consolidation'],
        ['Revision: Advanced Word (Mail Merge, TOC, References)', 'Revision: Excel (VLOOKUP, SUMIF, Nested IF, Text/Date)', 'Revision: Access (Calculated Queries & Reports) & HTML Tables', 'Revision: Hardware, Networks, Security & Information Management', 'Mock Paper 1 Practical (150 marks)', 'Mock Paper 2 Theory (150 marks)', 'PAT Final Audit', 'Exam Timing & Formula Clinic', 'Troubleshooting Database Queries', 'Term 4 Final Controlled Examination'],
      ],
      g12: [
        ['Systems Tech: Hardware specs for power users, SOHO & disabled users; convergence & virtualization', 'Cloud computing, SaaS, software compatibility & system utilities', 'Word Processing: full NSC P1 skills (styles, mail merge, TOC, footnotes, integration)', 'Spreadsheets: nested IF, VLOOKUP/XLOOKUP, SUMIFS, COUNTIFS & date arithmetic', 'Databases: relational links, complex queries, calculated fields & report totals', 'Networks: topologies, switch/router, LTE/5G/fibre, ISP throttling & shaping', 'Social Implications: phishing, ransomware, bots, fake news & POPIA/cybersecurity', 'NSC Information Management: PAT Phase 1 launch', 'Term 1 SBA Practical Test', 'Term 1 Theory Controlled Test'],
        ['HTML Web Authoring: structured tables, semantic formatting, navigation & troubleshooting', 'Internet technologies: Web 3.0, grid/cloud computing, metadata & browser security', 'Spreadsheets: text manipulation + lookup integration across worksheets', 'Databases: multi-criteria queries, summary reports & exporting to Excel/Word', 'PAT Phase 2: Survey validation, pivot/chart analysis & database querying', 'Mid-Year NSC Mock: Paper 1 Practical (150 marks)', 'Mid-Year NSC Mock: Paper 2 Theory (150 marks)', 'Scenario-Based Theory Evaluation Clinic', 'PAT Checkpoint Verification', 'Term 2 Mid-Year Controlled Examination'],
        ['PAT Phase 3: Complete Report & HTML Website Finalisation & Moderation', 'Integrated NSC P1: Word + Excel + Access + HTML full-paper timing', 'Integrated NSC P2: Hardware Case Specs + Network Scenarios + Troubleshooting', 'POPIA, Digital Ethics, Ergonomics & Emerging Tech Evaluation', 'Past-Paper Practical Speed Drills', 'Past-Paper Theory Section C Scenario Mastery', 'Trial Practical Paper 1 (150 marks)', 'Trial Theory Paper 2 (150 marks)', 'Trial Exam Review', 'Term 3 Preparatory / Trial NSC Examination'],
        ['NSC P1 Sprint: Word Styles, Sections & Mail Merge', 'NSC P1 Sprint: Excel Nested IF, VLOOKUP & Text/Date Functions', 'NSC P1 Sprint: Access Queries/Reports & HTML Code Debugging', 'NSC P2 Sprint: Computer Hardware Scenarios & Spec Recommendations', 'NSC P2 Sprint: Networks, Internet Security & Cyber Threats', 'NSC P2 Sprint: Information Management & Social Implications', 'Final Timed P1 & P2 Simulations', 'Formula & Tag Precision Clinic', 'Examiner Checklist Audit', 'NSC Final External Examination Readiness'],
      ],
      other: [[`${subject.name} Term 1 Foundations`], [`${subject.name} Term 2 Core`], [`${subject.name} Term 3 Applications`], [`${subject.name} Term 4 Review`]],
    },
    fet_it: {
      g10: [
        ['Data representation: binary, hexadecimal, ASCII/Unicode & boolean logic', 'Hardware & motherboard components: CPU fetch-execute cycle, RAM, ROM & buses', 'Programming I: variables, data types, operators & basic I/O', 'Selection control structures: IF / ELSE / CASE statements', 'Iteration: FOR, WHILE & REPEAT loops', 'Trace tables & algorithm debugging', 'Software concepts: OS, translators (compilers vs interpreters)', 'Social implications: software licensing & digital ethics', 'Term 1 SBA Practical', 'Term 1 Theory Controlled Test'],
        ['Programming II: string manipulation, built-in functions & character handling', 'Methods / procedures & parameter passing (value vs reference)', 'Input validation & defensive coding', 'Networks I: topologies, transmission media (UTP, fibre) & NIC/switch', 'Internet & WWW protocols: HTTP/HTTPS, TCP/IP & DNS', 'Databases intro: flat-file vs relational tables', 'Mid-Year Practical Mock (P1)', 'Mid-Year Theory Mock (P2)', 'Trace Table & Flowchart Clinic', 'Term 2 Mid-Year Controlled Examination'],
        ['1D Arrays: declaration, population, searching & sorting (bubble/selection)', 'Parallel arrays & frequency counters', 'PAT Phase 1 & 2: GUI/Console software specification & coding', 'Cybersecurity basics: malware, encryption & social engineering', 'Hardware troubleshooting & storage technologies', 'String parsing & CSV text processing', 'PAT Phase 3: Testing, validation & documentation', 'Term 3 SBA PAT', 'Term 3 Practical Drill', 'Term 3 Consolidation'],
        ['Revision: Binary/Hex, Boolean Logic & Hardware Architecture', 'Revision: Control Structures, Loops & String Algorithms', 'Revision: 1D Arrays & Trace Tables', 'Revision: Networks, Protocols & Ethical Computing', 'Mock Paper 1 Practical Coding (150 marks)', 'Mock Paper 2 Theory (150 marks)', 'Code Refactoring & Edge-Case Clinic', 'Final Theory Terminology Drill', 'PAT Sign-off', 'Term 4 Final Controlled Examination'],
      ],
      g11: [
        ['Hardware advances: cache, pipelining, multiprocessing & mobile architectures', 'Networks II: client-server, P2P, firewalls, proxies, cloud & virtualization', 'Programming: 1D/2D Arrays, linear vs binary search & sorting', 'Text files: reading, writing, appending & CSV parsing', 'Database Management Systems: relational keys (PK, FK), ERD & anomalies', 'SQL Queries I: SELECT, FROM, WHERE, ORDER BY & aggregates', 'Trace tables & algorithm efficiency', 'Social implications: POPIA, biometrics & privacy', 'Term 1 SBA Practical', 'Term 1 Theory Controlled Test'],
        ['SQL Queries II: JOINs, GROUP BY, INSERT, UPDATE & DELETE', 'Connecting application code to relational databases', 'Object-Oriented Programming (OOP) intro: classes, objects, constructors & encapsulation', 'Accessors (getters), mutators (setters) & toString methods', 'PAT Phase 1: ERD design, database creation & UI architecture', 'Mid-Year Practical Mock (P1)', 'Mid-Year Theory Mock (P2)', 'SQL & Normalization Clinic', 'Algorithm Design Workshop', 'Term 2 Mid-Year Controlled Examination'],
        ['OOP II: arrays of objects, helper methods & validation', 'Database normalisation: 1NF, 2NF & 3NF', 'PAT Phase 2 & 3: Complete OOP + Database software solution', 'Web & cloud technologies: SaaS, PaaS, IaaS & responsive web', 'Network security: asymmetric vs symmetric encryption & SSL/TLS', 'Problem-solving section C (scenario architecture)', 'Error handling & exception logic', 'Term 3 SBA PAT', 'Term 3 Practical Speed Drill', 'Term 3 Consolidation'],
        ['Revision: Text Files, 2D Arrays & Searching/Sorting', 'Revision: OOP Classes, Constructors & Encapsulation', 'Revision: Relational ERDs, 1NF–3NF & Complex SQL', 'Revision: Architecture, Cloud, Networks & Security', 'Mock Paper 1 Practical (150 marks)', 'Mock Paper 2 Theory (150 marks)', 'Trace Table & Algorithm Optimization Clinic', 'Final Exam Terminology Review', 'PAT Review', 'Term 4 Final Controlled Examination'],
      ],
      g12: [
        ['OOP Mastery: encapsulation, inheritance, polymorphism & arrays of objects', 'Text files + Object parsing + Dynamic data processing', 'Relational Databases: ERD, 1NF–3NF normalisation & SQL (JOIN, subqueries, aggregates)', 'Systems Architecture: CPU performance, GPU, RAID, cloud & distributed computing', 'Internet & Networks: IPv4/IPv6, DNS, VPNs, SDN & web services (REST/JSON)', 'Cybersecurity: public-key cryptography, hashing, digital certificates & firewalls', 'PAT Phase 1: Problem definition, ERD & Class Diagram', 'Algorithm Design: trace tables & time-complexity awareness', 'Term 1 SBA Practical', 'Term 1 Theory Controlled Test'],
        ['Integrated NSC P1 Coding: OOP + Text Files + SQL + GUI/Logic', 'Database modification via code & SQL data-integrity checks', 'Emerging tech: AI ethics, IoT, big data & POPIA compliance', 'PAT Phase 2: Complete Database + OOP implementation & defensive testing', 'Mid-Year NSC Mock: Paper 1 Practical (150 marks)', 'Mid-Year NSC Mock: Paper 2 Theory (150 marks)', 'Section C Integrated Scenario Design', 'SQL & Normalization Troubleshooting Clinic', 'PAT Checkpoint Moderation', 'Term 2 Mid-Year Controlled Examination'],
        ['PAT Phase 3: Final Documentation, User Manual & Live Moderation', 'NSC P1 Timed Past-Paper Drills (4 Questions: General, DB/SQL, OOP, Problem Solving)', 'NSC P2 Timed Past-Paper Drills (Systems, Comms, Data/DB, Solution Dev, Integrated Scenario)', 'Trace tables, string/array algorithms & edge-case debugging', 'SQL JOIN & GROUP BY exam drills', 'Trial Practical Paper 1 (150 marks)', 'Trial Theory Paper 2 (150 marks)', 'Trial Post-Mortem Clinic', 'Trial Exam Review', 'Term 3 Preparatory / Trial NSC Examination'],
        ['NSC P1 Sprint: General Programming, Strings & Arrays', 'NSC P1 Sprint: Database Connection & SQL Query Writing', 'NSC P1 Sprint: OOP Classes, Encapsulation & File Handling', 'NSC P2 Sprint: Hardware Architecture & Cloud Systems', 'NSC P2 Sprint: Networks, Protocols, Encryption & Security', 'NSC P2 Sprint: Normalisation (1NF–3NF), Trace Tables & Section C', 'Final Timed P1 & P2 Simulations', 'Examiner Marking-Grid Checklist', 'Defensive Coding & Edge-Case Check', 'NSC Final External Examination Readiness'],
      ],
      other: [[`${subject.name} Term 1`], [`${subject.name} Term 2`], [`${subject.name} Term 3`], [`${subject.name} Term 4`]],
    },
  };

  const special = specializedById[subject.id]?.[isG10 ? 'g10' : isG11 ? 'g11' : isG12 ? 'g12' : 'other'];
  if (special) return special;

  // Dynamic grade-specific 4-term curriculum generator anchored strictly in subject.coreStrands & grade level
  const s0 = subject.coreStrands[0] || subject.name;
  const s1 = subject.coreStrands[1] || s0;
  const s2 = subject.coreStrands[2] || s1;
  const s3 = subject.coreStrands[3] || s2;

  const focusModifier = isG10
    ? 'foundational theory & key definitions'
    : isG11
      ? 'analytical depth & intermediate problem sets'
      : isG12
        ? 'NSC examination synthesis & past-paper command words'
        : `Grade ${gNum} CAPS baseline progression`;

  return [
    [
      `${gradeTag} Baseline & ${s0}: core principles and terminology`,
      `${s0}: conceptual framework and ${focusModifier}`,
      `${s0}: worked case applications and standard rules`,
      `${s0}: quantitative / structural skill development`,
      `${s1}: introductory principles and context`,
      `${s1}: linking theory to real South African contexts`,
      `${s0} & ${s1}: integrated problem solving`,
      `Practical / source analysis workshop (${subject.shortName})`,
      `Term 1 SBA Task preparation & rubric review`,
      `Term 1 Controlled Test & Diagnostic Feedback`,
    ],
    [
      `${s1}: intermediate concepts and models (${gradeTag})`,
      `${s1}: multi-step analytical exercises`,
      `${s2}: core mechanisms and primary concepts`,
      `${s2}: technical vocabulary, diagrams & precision`,
      `${s1} & ${s2}: comparative analysis and application`,
      `Case study: South African industry / social / scientific practice`,
      `PAT / SBA Practical component checkpoint (${subject.shortName})`,
      `Mid-Year Revision: ${s0} & ${s1}`,
      `Mid-Year Revision: ${s2} & Exam Technique`,
      `Term 2 Mid-Year Controlled Examination`,
    ],
    [
      `${s2}: advanced applications and problem synthesis`,
      `${s3}: core principles and methodology (${gradeTag})`,
      `${s3}: analytical evaluation and extended responses`,
      `${s3}: integrated SA & global contexts`,
      `Cross-strand synthesis: connecting ${s0}, ${s2} & ${s3}`,
      `Extended task / investigation / PAT finalisation`,
      `High-order question clinic & common misconceptions`,
      `Diagnostic timed mini-assessment (${subject.shortName})`,
      isG12 ? `Trial NSC Examination Preparation` : `Term 3 SBA Project & Consolidation`,
      isG12 ? `Term 3 Preparatory / Trial NSC Examination` : `Term 3 Controlled Test`,
    ],
    [
      `Year-End Sprint 1: ${s0} mastery & core rules`,
      `Year-End Sprint 2: ${s1} analysis & calculations`,
      `Year-End Sprint 3: ${s2} models & case application`,
      `Year-End Sprint 4: ${s3} synthesis & written responses`,
      `Paper 1 format drill & marking-guideline audit`,
      `Paper 2 / Practical format drill & precision review`,
      `Full timed mock assessment (${gradeTag})`,
      `Weakness repair & active recall workshop`,
      `Final formula, terminology & rubric check`,
      isG12 ? `NSC Final External Examination Readiness` : `Term 4 Final Controlled Examination`,
    ],
  ];
}

function inferWeekType(topic: string, weekInTerm: number): CapsWeeklyLessonPackage['weekType'] {
  const lower = topic.toLowerCase();
  if (weekInTerm === 10 || lower.includes('examination') || lower.includes('controlled test') || lower.includes('mock')) {
    return 'exam_prep';
  }
  if (lower.includes('sba') || lower.includes('pat') || lower.includes('project') || lower.includes('investigation')) {
    return 'sba';
  }
  if (lower.includes('revision') || lower.includes('consolidation') || lower.includes('sprint') || lower.includes('review')) {
    return 'revision';
  }
  return 'teaching';
}

function buildDomainContent(
  subject: SaCapsSubjectSpec,
  grade: SaCapsGradeKey,
  topic: string,
  strand: string,
  term: 1 | 2 | 3 | 4,
  weekInTerm: number,
  languageId?: string
): Pick<
  CapsWeeklyLessonPackage,
  | 'learningObjectives'
  | 'lessonSections'
  | 'keyTerms'
  | 'workedExamples'
  | 'activities'
  | 'quiz'
  | 'revisionChecklist'
  | 'activeRecallPrompts'
  | 'structuredLesson'
> {
  const gradeMeta = getCapsGradeMeta(grade);
  const gNum = gradeMeta.gradeNumber;
  const gLabel = gradeMeta.label;
  const lang = subject.isLanguage ? getLanguageSpec(languageId) : undefined;
  const subjTitle = getCapsSubjectDisplayTitle(subject, languageId);

  // Dedicated verified content for Grade 12 Mathematics (Term 1, Week 1)
  const isG12MathsTopic1 =
    grade === 'grade_12' && subject.id === 'fet_maths' && term === 1 && weekInTerm === 1;

  // Domain-tailored worked examples, exercises, and quiz bank based on subject group + grade band + topic
  const isMathGroup = subject.group === 'Mathematics';
  const isSciGroup = subject.group === 'Sciences & Agriculture';
  const isCommGroup = subject.group === 'Commerce & Management';
  const isTechGroup = subject.group === 'Technology & Engineering';
  const isLangGroup = subject.isLanguage;

  const learningObjectives = [
    `Understand and explain the ${gLabel} CAPS core concept: "${topic}" under ${strand}.`,
    `Apply ${gLabel}-level methods accurately without skipping intermediate reasoning steps.`,
    `Recognise and correct common classroom errors tested in Term ${term} (Week ${weekInTerm}) SBA tasks and exams.`,
  ];

  let lessonSections: CapsWeeklyLessonPackage['lessonSections'];
  let keyTerms: CapsWeeklyLessonPackage['keyTerms'];
  let workedExamples: CapsWorkedExample[];
  let activities: CapsTieredActivity[];
  let quiz: CapsQuizQuestion[];

  if (isMathGroup) {
    const sampleProblemA = isG12MathsTopic1
      ? 'Given the arithmetic sequence: 7; 11; 15; 19; ... Determine the general term Tn and find the 20th term (T₂₀).'
      : gNum === 0
        ? 'Count 6 counters and split them into 2 equal groups.'
        : gNum <= 3
          ? `Solve ${14 + weekInTerm} + ${8 + term} by breaking tens and ones apart.`
          : gNum <= 6
            ? `Calculate 3/4 + 1/8 and express the result in simplest form.`
            : gNum <= 9
              ? `Solve for x: 3(x − 2) + 4 = ${13 + weekInTerm}.`
              : subject.id === 'fet_maths_lit'
                ? `A municipal electricity tariff charges R2.45/kWh + 15% VAT. Calculate the VAT-inclusive cost for ${120 + weekInTerm * 10} kWh.`
                : `Solve x² − 5x + 6 = 0 and verify both roots by substitution.`;

    const stepsA = isG12MathsTopic1
      ? [
          'Identify first term a = 7 and common difference d = T₂ − T₁ = 11 − 7 = 4.',
          'Substitute into general formula: Tn = a + (n − 1)d = 7 + (n − 1)(4) = 7 + 4n − 4 = 4n + 3.',
          'Calculate T₂₀ by substituting n = 20: T₂₀ = 4(20) + 3 = 80 + 3 = 83.',
        ]
      : gNum === 0
        ? ['Line up 6 counters in a row and touch each one while counting 1 to 6.', 'Place one counter on the left, one on the right, repeating until none remain.', 'Count each group: 3 counters and 3 counters make 6.']
        : gNum <= 3
          ? [`Break ${14 + weekInTerm} into ${10 + Math.floor((4 + weekInTerm) / 10) * 10} + ${(14 + weekInTerm) % 10}.`, `Add the tens first, then add the units carefully.`, `Combine tens and units to get ${22 + weekInTerm + term} and check with subtraction.`]
          : gNum <= 6
            ? ['Find the Lowest Common Denominator (LCD) of 4 and 8, which is 8.', 'Convert 3/4 to an equivalent fraction with denominator 8: (3×2)/(4×2) = 6/8.', 'Add the numerators: 6/8 + 1/8 = 7/8 (already in simplest form).']
            : gNum <= 9
              ? ['Expand the bracket: 3x − 6 + 4 = ' + (13 + weekInTerm) + '.', 'Collect like constants: 3x − 2 = ' + (13 + weekInTerm) + ', so 3x = ' + (15 + weekInTerm) + '.', `Divide both sides by 3: x = ${((15 + weekInTerm) / 3).toFixed(2).replace(/\.00$/, '')}.`]
              : subject.id === 'fet_maths_lit'
                ? [`Multiply usage by tariff excluding VAT: ${120 + weekInTerm * 10} × R2.45 = R${((120 + weekInTerm * 10) * 2.45).toFixed(2)}.`, `Add 15% VAT by multiplying by 1.15.`, `Final VAT-inclusive amount: R${((120 + weekInTerm * 10) * 2.45 * 1.15).toFixed(2)}.`]
                : ['Write equation in standard form ax² + bx + c = 0.', 'Factorise into two binomials: (x − 2)(x − 3) = 0.', 'Equate each factor to zero: x = 2 or x = 3. Substitute back to verify.'];

    const answerA = isG12MathsTopic1
      ? 'Tn = 4n + 3; T₂₀ = 83'
      : gNum === 0
        ? 'Each group has 3 counters.'
        : gNum <= 3
          ? `${22 + weekInTerm + term}`
          : gNum <= 6
            ? '7/8'
            : gNum <= 9
              ? `x = ${((15 + weekInTerm) / 3).toFixed(2).replace(/\.00$/, '')}`
              : subject.id === 'fet_maths_lit'
                ? `R${((120 + weekInTerm * 10) * 2.45 * 1.15).toFixed(2)}`
                : 'x = 2 or x = 3';

    if (isG12MathsTopic1) {
      lessonSections = [
        {
          heading: '1. Definition & Identifying Arithmetic Sequences',
          body: 'An arithmetic sequence has a constant difference between consecutive terms: d = T₂ − T₁ = T₃ − T₂ = Tₖ − Tₖ₋₁. The general term is Tn = a + (n − 1)d, where a is the first term and n is the position of the term in the sequence.',
          keyRule: 'Common Difference: d = T₂ − T₁ = T₃ − T₂ (constant).',
        },
        {
          heading: '2. Solving for Term Position (n ∈ ℕ)',
          body: 'When an exam asks "Which term equals a given number?", equate Tn to that number and solve for n. In CAPS Mathematics, n must always be a natural number: n ∈ {1, 2, 3, ...}. If n is a fraction or negative, that number does not belong to the sequence.',
          keyRule: 'Position Constraint: n must always be a positive whole number (n ∈ ℕ).',
        },
        {
          heading: '3. Deriving & Applying the Series Sum (Sn)',
          body: 'An arithmetic series is the sum of an arithmetic sequence: Sn = T₁ + T₂ + ... + Tn. Using Gauss\'s pairing method, the sum is Sn = n/2 [2a + (n − 1)d] or Sn = n/2 (a + l), where l is the last term.',
          keyRule: 'Sum of n Terms: Sn = n/2 [2a + (n − 1)d] = n/2 (a + l).',
        },
      ];

      keyTerms = [
        { term: 'Arithmetic Sequence', meaning: 'A sequence with a constant difference d between any two consecutive terms.' },
        { term: 'Common Difference (d)', meaning: 'The constant value added to each term to get the next term (d = Tₖ − Tₖ₋₁).' },
        { term: 'General Term (Tn)', meaning: 'The explicit algebraic rule Tn = a + (n − 1)d giving the value at position n.' },
        { term: 'Arithmetic Series (Sn)', meaning: 'The sum of the terms of an arithmetic sequence: Sn = T₁ + T₂ + ... + Tn.' },
        { term: 'Natural Number (n ∈ ℕ)', meaning: 'Counting numbers {1, 2, 3, ...}; position n must always be a positive whole number.' },
        { term: 'Last Term (l)', meaning: 'The final term in a finite arithmetic series (l = Tn).' },
      ];
    } else {
      lessonSections = [
        {
          heading: `1. Core Concept: ${topic}`,
          body: `In ${gLabel} ${subjTitle} (Term ${term}, Week ${weekInTerm}), learners master "${topic}" within the CAPS strand "${strand}". Always write every step visibly, align units or equal signs vertically, and check reasonableness by estimation before finalising.`,
          keyRule: 'Show all method steps: DBE CAPS awards method marks (M) alongside accuracy marks (A).',
        },
        {
          heading: '2. Procedural Sequence & Common Pitfalls',
          body: `Avoid skipping intermediate lines or dropping signs/units. In ${gLabel}, teachers check whether you identify given quantities first, choose the appropriate operation or formula, and state units (or domain restrictions) clearly in your final line.`,
          keyRule: 'Verify your answer using inverse operations or substitution back into the original expression.',
        },
        {
          heading: '3. CAPS Classroom & Exam Alignment',
          body: `This module mirrors the DBE Annual Teaching Plan pacing (${getCapsWeeklyHours(subject, grade)} hours/week). Use the scaffolded, standard, or extension exercises below according to your current confidence.`,
          keyRule: 'Estimate first → Calculate step-by-step → Interpret answer in context.',
        },
      ];

      keyTerms = [
        { term: strand, meaning: `Official DBE CAPS mathematical content area governing ${topic}.` },
        { term: 'Inverse Check', meaning: 'Using the opposite operation (e.g. + vs −, × vs ÷, derivative vs graph) to verify correctness.' },
        { term: 'Method Mark (M)', meaning: 'Partial or full mark awarded in CAPS assessments for a valid mathematical step even before the final answer.' },
      ];
    }

    workedExamples = [
      {
        id: 'ex1',
        title: `Worked Example 1 — Core ${gLabel} Method`,
        prompt: sampleProblemA,
        steps: stepsA,
        answer: answerA,
        takeaway: 'Check every sign, unit, or denominator before moving to the next step.',
      },
      {
        id: 'ex2',
        title: `Worked Example 2 — Contextual Application (${topic})`,
        prompt:
          gNum <= 3
            ? `Thabo had ${12 + weekInTerm} marbles and received 5 more. How many does he have now?`
            : gNum <= 6
              ? `A rectangular garden measures ${4 + term} m by 3 m. Find its perimeter and area.`
              : gNum <= 9
                ? `If a taxi uses 8 litres per 100 km, how many litres are needed for ${250 + weekInTerm * 10} km?`
                : `Compare two options in "${topic}": verify boundary values and state your conclusion with mathematical justification.`,
        steps:
          gNum <= 3
            ? [`Start at ${12 + weekInTerm} on the number line.`, 'Count on 5 steps forward.', `Total = ${17 + weekInTerm} marbles.`]
            : gNum <= 6
              ? [`Perimeter = 2(l + b) = 2(${4 + term} + 3) = ${2 * (7 + term)} m.`, `Area = l × b = ${4 + term} × 3 = ${3 * (4 + term)} m².`]
              : gNum <= 9
                ? [`Find rate per km: 8 ÷ 100 = 0.08 L/km.`, `Multiply by distance: 0.08 × ${250 + weekInTerm * 10} = ${((250 + weekInTerm * 10) * 0.08).toFixed(1)} L.`]
                : ['Identify the independent and dependent variables clearly.', 'Compute values at both endpoints and inspect the rate of change.', 'Write a one-sentence conclusion referring directly to your calculated figures.'],
        answer:
          gNum <= 3
            ? `${17 + weekInTerm} marbles`
            : gNum <= 6
              ? `P = ${2 * (7 + term)} m; A = ${3 * (4 + term)} m²`
              : gNum <= 9
                ? `${((250 + weekInTerm * 10) * 0.08).toFixed(1)} litres`
                : 'Justified comparison with explicit values & units',
        takeaway: 'Always answer word problems in a complete statement with the right unit.',
      },
    ];

    activities = [
      {
        id: 'act_scaff',
        tier: 'scaffolded',
        tierLabel: 'Scaffolded Support',
        title: `Guided Step-by-Step Practice: ${topic}`,
        instructions: `Break down Example 1 into numbered lines. Write out what is given, the rule you will use, and solve one simpler parallel version for ${gLabel} "${topic}".`,
        scaffoldHint: 'Start by highlighting every number and unit in the prompt, then copy the formula or place-value columns before calculating.',
        modelSolution: `Check each intermediate line matches the rule in "${topic}" and verify using an inverse check (${answerA}).`,
        estimatedMinutes: 12,
      },
      {
        id: 'act_std',
        tier: 'standard',
        tierLabel: 'CAPS Standard',
        title: `Core CAPS Exercise Set: ${topic}`,
        instructions: `Complete three progressive ${gLabel} problems on "${topic}": (a) direct calculation, (b) missing-value equation/table, and (c) short contextual word problem showing full working.`,
        scaffoldHint: 'Keep equal signs aligned down the page and do not round intermediate answers until the final step.',
        modelSolution: 'Full marks require clear method statements, correct units, and a reasonable estimated check.',
        estimatedMinutes: 18,
      },
      {
        id: 'act_ext',
        tier: 'extension',
        tierLabel: 'Extension Challenge',
        title: `Non-Routine & Exam-Level Challenge: ${topic}`,
        instructions: `Construct a counter-example or multi-step ${gLabel} problem combining "${topic}" with an earlier term’s strand, solve it, and explain where a typical learner might make a sign or unit mistake.`,
        scaffoldHint: 'Ask: what happens if the input doubles, becomes negative, or includes VAT/percentage change?',
        modelSolution: 'An extension response demonstrates both algebraic/numerical fluency and error-diagnostics.',
        estimatedMinutes: 22,
      },
    ];

    quiz = [
      {
        id: 'q1',
        question: `In ${gLabel} ${subjTitle} (Term ${term}, Week ${weekInTerm}), "${topic}" belongs primarily to which DBE CAPS strand?`,
        options: [strand, 'Oral Literature & Rhetoric', 'Unrelated Extracurricular Module', 'Random Guesswork'],
        correctIndex: 0,
        explanation: `Per the DBE CAPS Annual Teaching Plan, "${topic}" sits under "${strand}".`,
        skillTag: `${strand} · Concept Classification`,
        marks: 2,
      },
      {
        id: 'q2',
        question: `Which verification habit is required by CAPS marking guidelines when solving problems on "${topic}"?`,
        options: [
          'Show all intermediate working steps with correct units and verify by estimation or inverse check.',
          'Write only the final rounded number without showing steps.',
          'Round off every intermediate decimal to the nearest integer.',
          'Skip labelling units in contextual word problems.',
        ],
        correctIndex: 0,
        explanation: 'Method marks require visible steps, accurate rounding only at the end, and correct units.',
        skillTag: 'Procedural Accuracy & Method Marks',
        marks: 2,
      },
      {
        id: 'q3',
        question: `Check the calculation from Worked Example 1 (${sampleProblemA.slice(0, 68)}...). What is the verified outcome?`,
        options: [answerA, '0 (cannot be determined)', 'Negative infinity', 'Requires external calculator override only'],
        correctIndex: 0,
        explanation: `Step-by-step substitution and inverse verification confirm: ${answerA}.`,
        skillTag: `${topic.slice(0, 32)} · Computation`,
        marks: 3,
      },
      {
        id: 'q4',
        question: 'If you get stuck mid-problem during a timed CAPS test, what is the best recovery strategy?',
        options: [
          'Write down the known quantities, relevant formula/method step, and check dimensional/sign reasonableness.',
          'Erase all previous lines and leave the question blank.',
          'Copy the prompt text unchanged as the answer.',
          'Guess without testing bounds.',
        ],
        correctIndex: 0,
        explanation: 'Writing knowns and valid formula substitutions earns valuable method marks and clarifies the next step.',
        skillTag: 'Exam Problem Solving',
        marks: 2,
      },
    ];
  } else if (isLangGroup && lang) {
    const tierFull =
      subject.languageTier === 'HL'
        ? 'Home Language'
        : subject.languageTier === 'FAL'
          ? 'First Additional Language'
          : 'Second Additional Language';
    const sampleVocab = lang.vocabularySamples[weekInTerm % lang.vocabularySamples.length];
    const sampleGrammar = lang.grammarHallmarks[term % lang.grammarHallmarks.length];

    lessonSections = [
      {
        heading: `1. ${lang.name} (${tierFull}) Focus — ${topic}`,
        body: `In ${gLabel}, CAPS organises ${lang.name} into integrated 2-week cycles linking Listening & Speaking (or Signing in SASL), Reading & Viewing, Writing & Presenting, and Language Structures in Context. Key phonetic/visual focus for ${lang.name}: ${lang.phonicsOrVisualFocus}.`,
        keyRule: `Always anchor ${lang.name} grammar inside an authentic text rather than isolated rote rules.`,
      },
      {
        heading: `2. Language Structure & Grammar Spotlight: ${sampleGrammar}`,
        body: `Pay close attention to ${sampleGrammar}. In ${lang.name} (${lang.family}), meaning shifts cleanly when concordial agreement, word order, or non-manual markers are maintained consistently across sentences.`,
        keyRule: `Featured structure: ${sampleGrammar} · Key term: "${sampleVocab.term}" (${sampleVocab.gloss}).`,
      },
      {
        heading: '3. Reading, Literature & Process Writing',
        body: `Follow the CAPS writing process: Brainstorm → Plan → Draft → Edit/Proofread → Present. Literary context in ${lang.name} draws from: ${lang.literaryAndOralTradition}.`,
        keyRule: 'Check audience, register, and purpose before drafting any paragraph or transactional text.',
      },
    ];

    keyTerms = [
      { term: sampleVocab.term, meaning: `${lang.name} key concept: ${sampleVocab.gloss}` },
      { term: sampleGrammar, meaning: `Core grammatical convention in ${lang.name} (${lang.family}).` },
      { term: 'Register & Tone', meaning: 'Matching formal, neutral, or conversational language to the audience and text type.' },
    ];

    workedExamples = [
      {
        id: 'lex1',
        title: `Worked Example 1 — ${lang.name} Structure & Meaning`,
        prompt: `Identify how "${sampleVocab.term}" and "${sampleGrammar}" work together in a ${gLabel} ${tierFull} comprehension or language task.`,
        steps: [
          `Step 1 (Meaning): Note that "${sampleVocab.term}" refers to ${sampleVocab.gloss}.`,
          `Step 2 (Grammar check): Apply "${sampleGrammar}" consistently across subject, verb, and clause boundaries.`,
          `Step 3 (Context): Confirm the register fits a ${gLabel} ${tierFull} audience.`,
        ],
        answer: `Accurate sentence/discourse combining "${sampleVocab.term}" with correct "${sampleGrammar}".`,
        takeaway: `In ${lang.name} CAPS marking, concord, spelling/orthography, and register carry explicit marks.`,
      },
      {
        id: 'lex2',
        title: `Worked Example 2 — Answering a ${gLabel} Comprehension / Writing Prompt`,
        prompt: `How do you earn full marks on a "${topic}" task in ${lang.name} ${tierFull}?`,
        steps: [
          'Read the source passage or prompt twice, underlining command words (e.g., identify, quote, explain, compare).',
          'Answer in your own words unless asked to quote verbatim; when quoting, copy exact orthography/gloss.',
          'Edit your final draft specifically for punctuation, tense consistency, and concords.',
        ],
        answer: 'A concise, evidence-grounded response using appropriate register.',
        takeaway: 'Never confuse literal recall ("what") with inferential explanation ("why / how").',
      },
    ];

    activities = [
      {
        id: 'lact_scaff',
        tier: 'scaffolded',
        tierLabel: 'Scaffolded Support',
        title: `Guided ${lang.name} Practice: ${topic}`,
        instructions: `Write 3 short model sentences or a brief dialogue in ${lang.name} (${tierFull}) applying "${sampleGrammar}" and including "${sampleVocab.term}".`,
        scaffoldHint: `Use the sentence starter pattern from Worked Example 1 and double-check every ${lang.name} concord/spelling rule.`,
        modelSolution: `Three grammatically sound ${gLabel} sentences showing accurate "${sampleGrammar}" and clear meaning.`,
        estimatedMinutes: 12,
      },
      {
        id: 'lact_std',
        tier: 'standard',
        tierLabel: 'CAPS Standard',
        title: `Integrated Reading & Writing Task (${lang.name} ${tierFull})`,
        instructions: `Draft a structured ${gNum <= 3 ? '4–5 sentence paragraph' : gNum <= 6 ? 'two-paragraph response' : '120–180 word response'} on "${topic}" following the CAPS writing process (plan → draft → edit).`,
        scaffoldHint: 'Include a clear topic sentence, one textual or cultural example, and an edited final version.',
        modelSolution: 'Demonstrates coherent paragraphing, accurate language conventions, and appropriate tone.',
        estimatedMinutes: 18,
      },
      {
        id: 'lact_ext',
        tier: 'extension',
        tierLabel: 'Extension Challenge',
        title: `Critical Literacy & Comparative Critique (${lang.name})`,
        instructions: `Compare how register or figurative language changes meaning in two contexts of "${topic}" in ${lang.name}, and write an alternative formal phrasing.`,
        scaffoldHint: `Analyse diction, tone, and how ${lang.grammarHallmarks.slice(0, 2).join(' & ')} shape emphasis.`,
        modelSolution: 'Insightful explanation distinguishing literal meaning, tone, and implied attitude.',
        estimatedMinutes: 22,
      },
    ];

    quiz = [
      {
        id: 'lq1',
        question: `Which phonological / visual focus belongs specifically to ${lang.name} (${lang.family}) in CAPS?`,
        options: [
          lang.phonicsOrVisualFocus,
          'Only mathematical equations with no orthography rules',
          'Unstructured guessing without concord or syntax',
          'Ignoring audience and register completely',
        ],
        correctIndex: 0,
        explanation: `${lang.name} CAPS emphasises: ${lang.phonicsOrVisualFocus}.`,
        skillTag: `${lang.name} Phonology & Orthography`,
        marks: 2,
      },
      {
        id: 'lq2',
        question: `In ${lang.name} ${tierFull}, what does "${sampleVocab.term}" mean?`,
        options: [
          sampleVocab.gloss,
          'An unrelated geometric measurement',
          'A random computer port number',
          'A silent pause with no grammatical function',
        ],
        correctIndex: 0,
        explanation: `"${sampleVocab.term}" means ${sampleVocab.gloss}.`,
        skillTag: `${lang.name} Vocabulary`,
        marks: 2,
      },
      {
        id: 'lq3',
        question: `Which grammar hallmark must you check carefully during editing in ${lang.name}?`,
        options: [
          sampleGrammar,
          'Removing all punctuation and capital letters',
          'Repeating the title ten times',
          'Replacing verbs with random numbers',
        ],
        correctIndex: 0,
        explanation: `${sampleGrammar} is a core structural rule in ${lang.name}.`,
        skillTag: `${lang.name} Grammar & Conventions`,
        marks: 2,
      },
      {
        id: 'lq4',
        question: `What is the correct order of the DBE CAPS Writing Process for "${topic}"?`,
        options: [
          'Plan → Draft → Revise & Edit → Proofread → Present',
          'Present immediately without planning or checking',
          'Copy a dictionary page word for word',
          'Skip drafting and write only single letters',
        ],
        correctIndex: 0,
        explanation: 'CAPS mandates planning, drafting, revising/editing, proofreading, and final presentation.',
        skillTag: 'Process Writing',
        marks: 2,
      },
    ];
  } else {
    // Sciences, Commerce, Humanities, Technology, Creative Arts & Life Orientation
    const domainFocus = isSciGroup
      ? 'scientific inquiry, empirical observation, variables, and quantitative/diagrammatic evidence'
      : isCommGroup
        ? 'financial accuracy, South African legislative/economic frameworks, and analytical decision-making'
        : isTechGroup
          ? 'the IDMEC design process, OHS safety, engineering precision, and functional prototyping'
          : 'critical source evaluation, contextual citizenship, and structured argumentation';

    lessonSections = [
      {
        heading: `1. ${gLabel} CAPS Explanation — ${topic}`,
        body: `In Term ${term}, Week ${weekInTerm} of ${subjTitle}, the DBE ATP focuses on "${topic}" (Strand: ${strand}). This unit builds ${domainFocus} tailored to ${gLabel} expectations.`,
        keyRule: `Anchor every explanation in ${subjTitle} on defined terms, accurate mechanisms, and CAPS command words.`,
      },
      {
        heading: '2. Analytical Method & South African Context',
        body: `To progress cleanly from basic recall to application (Bloom’s Levels 2–4), link core principles directly to real South African examples, diagrams, tables, or case scenarios covered in class.`,
        keyRule: 'Distinguish clearly between Cause, Mechanism/Process, and Documented Outcome.',
      },
      {
        heading: '3. Assessment & Misconception Prevention',
        body: `Assessment weighting for ${subjTitle} (${gLabel}) is ${subject.sbaWeightPct}% SBA + ${subject.examWeightPct}% Examination. ${subject.passRequirementNote}`,
        keyRule: 'Read mark allocations first: a 4-mark "Explain" question expects 2 linked facts with cause-and-effect.',
      },
    ];

    keyTerms = [
      { term: topic.split(':')[0].trim(), meaning: `Core Term ${term} Week ${weekInTerm} topic under ${strand}.` },
      { term: strand, meaning: `Primary DBE CAPS knowledge strand structuring ${subjTitle}.` },
      { term: 'Command Word', meaning: 'Action verb in CAPS tasks (State, Calculate, Compare, Evaluate) determining depth and marks.' },
    ];

    workedExamples = [
      {
        id: 'dex1',
        title: `Worked Example 1 — Structured Explanation on "${topic.split(':')[0].trim()}"`,
        prompt: `Explain the key principle behind "${topic}" at a ${gLabel} CAPS standard (4 marks).`,
        steps: [
          `1. Define the core term accurately within ${strand}.`,
          `2. State the primary mechanism, formula, or rule governing how it operates.`,
          `3. Link it to a concrete ${gLabel} example or observation.`,
          `4. State the resulting outcome or implication clearly.`,
        ],
        answer: `Four-point structured response covering Definition → Mechanism → Example → Outcome.`,
        takeaway: 'Using cause-and-effect connectors ("because", "therefore", "which results in") turns vague points into full marks.',
      },
      {
        id: 'dex2',
        title: `Worked Example 2 — Case / Practical Application (${subjTitle})`,
        prompt: `How should a ${gLabel} learner approach a data-response, practical, or diagram question on "${topic}"?`,
        steps: [
          'Inspect headings, axes, labels, or source dates before reading questions.',
          'Extract the exact evidence from the stimulus (figure, ledger, circuit, or text).',
          `Apply ${gLabel} ${subjTitle} principles to justify your conclusion.`,
        ],
        answer: 'Evidence-backed answer citing stimulus data plus CAPS theory.',
        takeaway: 'Never ignore the provided source/diagram; DBE rubrics explicitly test stimulus integration.',
      },
    ];

    activities = [
      {
        id: 'dact_scaff',
        tier: 'scaffolded',
        tierLabel: 'Scaffolded Support',
        title: `Guided Concept Builder: ${topic.split(':')[0].trim()}`,
        instructions: `Write 3 clear bullet definitions and draw or outline one labelled mini-diagram/flowchart summarising "${topic}" for your ${gLabel} notebook.`,
        scaffoldHint: 'Use the 3 key terms above as headings and add one example next to each.',
        modelSolution: `Accurate definitions, clean labels, and one verified ${gLabel} example per concept.`,
        estimatedMinutes: 12,
      },
      {
        id: 'dact_std',
        tier: 'standard',
        tierLabel: 'CAPS Standard',
        title: `CAPS Structured Practice: ${topic.split(':')[0].trim()}`,
        instructions: `Answer a 6-mark structured prompt: (a) Identify two core features of "${topic}" (2), (b) Explain how they interact in a South African context (4).`,
        scaffoldHint: 'Make sure Part (b) gives two distinct cause-and-effect explanations (2 × 2 marks).',
        modelSolution: '2 accurate features + 2 explained links connecting theory to context.',
        estimatedMinutes: 18,
      },
      {
        id: 'dact_ext',
        tier: 'extension',
        tierLabel: 'Extension Challenge',
        title: `Higher-Order Evaluation & Transfer: ${subjTitle}`,
        instructions: `Evaluate a limitation, counter-argument, or design/policy trade-off inside "${topic}" and propose one evidence-based improvement suitable for ${gLabel}.`,
        scaffoldHint: 'Compare two sides ("Advantage vs Limitation") before stating a balanced judgement.',
        modelSolution: 'Balanced evaluation weighing strengths, risks/limitations, and practical feasibility.',
        estimatedMinutes: 22,
      },
    ];

    quiz = [
      {
        id: 'dq1',
        question: `In ${gLabel} ${subjTitle} (Term ${term}, Week ${weekInTerm}), "${topic}" sits under which official CAPS strand?`,
        options: [strand, 'Unrelated General Trivia', 'Non-curriculum Fiction', 'Zero-Evidence Speculation'],
        correctIndex: 0,
        explanation: `The DBE CAPS ATP maps "${topic}" directly into "${strand}".`,
        skillTag: `${strand} · Core Knowledge`,
        marks: 2,
      },
      {
        id: 'dq2',
        question: `What is the official ${gLabel} SBA vs Examination weighting for ${subjTitle}?`,
        options: [
          `${subject.sbaWeightPct}% SBA + ${subject.examWeightPct}% Examination`,
          '0% SBA + 100% Attendance Only',
          '50% Unverified Social Media + 50% Guessing',
          'No structured assessment in CAPS',
        ],
        correctIndex: 0,
        explanation: `DBE CAPS specifies ${subject.sbaWeightPct}% SBA and ${subject.examWeightPct}% Examination for ${subjTitle} in ${gLabel}.`,
        skillTag: 'CAPS Assessment Standards',
        marks: 2,
      },
      {
        id: 'dq3',
        question: `When answering a 4-mark "Explain" question on "${topic.split(':')[0].trim()}", what earns full marks?`,
        options: [
          'Two distinct, accurate points each expanded with a cause-and-effect link or example.',
          'Writing one single two-word phrase without explanation.',
          'Repeating the question wording verbatim.',
          'Listing unrelated facts from another subject.',
        ],
        correctIndex: 0,
        explanation: 'DBE marking guidelines award 2 marks per well-explained point (statement + elaboration).',
        skillTag: 'Analytical Writing & Command Words',
        marks: 2,
      },
      {
        id: 'dq4',
        question: `Which study habit best mirrors school classroom teaching for "${topic.split(':')[0].trim()}"?`,
        options: [
          'Review class notes, attempt worked examples before revealing solutions, and test understanding with active recall.',
          'Skip classwork and rely only on reading headings once.',
          'Replace formal teacher feedback with unverified shortcuts.',
          'Ignore missed quiz explanations.',
        ],
        correctIndex: 0,
        explanation: 'This companion reinforces classroom instruction through active attempt, worked verification, and gap review.',
        skillTag: 'Self-Regulated Learning',
        marks: 2,
      },
    ];
  }

  const revisionChecklist = [
    `Can I explain "${topic}" in my own words using accurate ${gLabel} ${subjTitle} terminology?`,
    `Did I work through both Worked Examples independently before checking the solution steps?`,
    `Have I completed at least one Practice Exercise at my recommended difficulty tier?`,
    `Do my notes clearly link today’s lesson to what my teacher covers in Term ${term}, Week ${weekInTerm}?`,
  ];

  const activeRecallPrompts = [
    `Close your notes: state 3 key ideas from "${topic}" in 30 seconds.`,
    `What is the #1 mistake learners make in "${topic}", and how do you prevent it?`,
    `Write one exam-style question (with mark allocation) based on today’s ${strand} lesson.`,
  ];

  let structuredLesson: NonLanguageLessonStructure | undefined;

  if (isG12MathsTopic1) {
    structuredLesson = {
      heading: 'Arithmetic Sequences & Series: General Term (Tn) & Sum Formula (Sn)',
      shortExplanation:
        'An arithmetic sequence is an ordered list of numbers where each term after the first is formed by adding a constant value called the common difference (d). For example, in 7; 11; 15; 19; ..., the first term is 7 and the common difference is 4.\n\nWhen we add the terms of an arithmetic sequence together (7 + 11 + 15 + 19 + ...), we form an arithmetic series. In Grade 12 DBE Mathematics Paper 1, questions test whether you can establish the general term formula Tn = a + (n - 1)d, determine which term equals a given value (remembering that n must strictly be a positive whole number), and calculate partial sums Sn using Gauss\'s pairing principle.',
      glossaryTerms: [
        {
          term: 'Arithmetic Sequence',
          meaning: 'A sequence of numbers where the difference between any two consecutive terms remains constant: d = T₂ − T₁ = T₃ − T₂.',
          example: '7; 11; 15; 19; ... has constant difference d = 4.',
        },
        {
          term: 'Common Difference (d)',
          meaning: 'The fixed value added to each term to obtain the next term in the sequence: d = Tₖ − Tₖ₋₁. It can be positive, negative, or a fraction.',
          example: 'In 7; 11; 15; ..., d = 11 − 7 = 4.',
        },
        {
          term: 'General Term (Tn)',
          meaning: 'The explicit algebraic rule Tn = a + (n − 1)d providing the numerical value of the term at any positive integer position n.',
          example: 'For Tn = 4n + 3, the 10th term is T₁₀ = 4(10) + 3 = 43.',
        },
        {
          term: 'Arithmetic Series (Sn)',
          meaning: 'The sum of the terms of an arithmetic sequence: Sn = T₁ + T₂ + ... + Tn.',
          example: 'S₃ = 7 + 11 + 15 = 33.',
        },
        {
          term: 'Natural Number (n ∈ ℕ)',
          meaning: 'The set of positive whole counting numbers {1, 2, 3, 4, ...}. A term position n cannot be negative, zero, or a fraction.',
          example: 'If solving Tn = 127 gives n = 31, 31 is in ℕ, so the 31st term exists.',
        },
        {
          term: 'First Term (a)',
          meaning: 'The initial term of the sequence: a = T₁.',
          example: 'In 7; 11; 15; ..., a = 7.',
        },
        {
          term: 'Last Term (l)',
          meaning: 'The value of the final term in a finite arithmetic series: l = Tn = a + (n − 1)d.',
          example: 'For a 6-term series, l = T₆ = 27.',
        },
        {
          term: 'Consecutive Terms',
          meaning: 'Terms that follow one another in immediate succession without skipping any position (e.g. T₁ and T₂).',
          example: 'T₂ and T₃ are consecutive terms.',
        },
      ],
      visual: {
        title: 'Interactive Arithmetic Progression & Gauss Pairing Simulator',
        caption: 'Watch the terms grow by adding d, and toggle Gauss pairing to see why the sum Sn pairs the first and last terms.',
        kind: 'animated_arithmetic_sequence',
        initialA: 7,
        initialD: 4,
        sequenceTerms: [7, 11, 15, 19, 23, 27],
      },
      keyFormulaRule: {
        hasFormula: true,
        formula: 'T_n = a + (n - 1)d',
        secondaryFormula: 'S_n = \\frac{n}{2}[2a + (n - 1)d] = \\frac{n}{2}(a + l)',
        ruleStatement:
          'Every term is generated by adding (n - 1) common differences to the first term a. The sum Sn is obtained by multiplying the number of terms n by the average of the first and last terms: Sn = n/2 × (a + l).',
        symbolsExplained: [
          {
            symbol: 'T_n',
            name: 'General Term (n-th Term)',
            explanation: 'The numerical value of the sequence member at position n.',
            example: 'In 7; 11; 15; ..., T_3 = 15',
            unitOrType: 'Numerical value',
          },
          {
            symbol: 'a',
            name: 'First Term (T₁)',
            explanation: 'The starting number of the sequence.',
            example: 'a = 7',
            unitOrType: 'Constant',
          },
          {
            symbol: 'n',
            name: 'Term Position / Index',
            explanation: 'The position index of the term. Must strictly be a positive integer.',
            example: 'For the 25th term, n = 25',
            unitOrType: 'n ∈ {1, 2, 3, ...}',
          },
          {
            symbol: 'd',
            name: 'Common Difference',
            explanation: 'The constant step added between any two consecutive terms (d = T₂ − T₁).',
            example: '11 − 7 = 4, so d = 4',
            unitOrType: 'Difference constant',
          },
          {
            symbol: 'S_n',
            name: 'Sum of First n Terms',
            explanation: 'The cumulative total when all terms from T₁ to Tn are added together.',
            example: 'S_3 = 7 + 11 + 15 = 33',
            unitOrType: 'Cumulative sum',
          },
          {
            symbol: 'l',
            name: 'Last Term of Finite Series',
            explanation: 'The final term value in a series of n terms: l = Tn = a + (n − 1)d.',
            example: 'If n = 6, l = T_6 = 27',
            unitOrType: 'Numerical value',
          },
        ],
        conditions: [
          'n must always be a positive whole number: n ∈ {1, 2, 3, ...}. A negative or decimal n is impossible.',
          'Verify arithmetic nature before applying formulas by checking T₂ − T₁ = T₃ − T₂ = d.',
        ],
      },
      shortExercise: {
        title: 'Official NSC-Style Practice: Arithmetic Sequence (Nov 2023 Q2 Reference)',
        prompt: 'Given the arithmetic sequence: 7; 11; 15; 19; ...',
        subQuestions: [
          {
            id: 'q1',
            label: '(a)',
            question: 'Write down the common difference d and the next two terms of the sequence.',
            hints: ['d = T₂ − T₁', 'Add d to the 4th term to get T₅, then add d again for T₆'],
            modelAnswer: 'd = 11 − 7 = 4.\nT₅ = 19 + 4 = 23\nT₆ = 23 + 4 = 27',
            markingMemoCriteria: '1 mark for d = 4\n1 mark for both 23 and 27 (DBE NSC Paper 1 Nov 2023 Q2.1)',
          },
          {
            id: 'q2',
            label: '(b)',
            question: 'Determine the general term Tn of the sequence in the form Tn = bn + c.',
            hints: ['Use Tn = a + (n − 1)d with a = 7 and d = 4', 'Expand 4(n − 1) and collect like terms'],
            modelAnswer: 'Tn = a + (n − 1)d\nTn = 7 + (n − 1)(4)\nTn = 7 + 4n − 4\nTn = 4n + 3',
            markingMemoCriteria:
              '1 mark for substitution of a = 7 and d = 4 into formula\n1 mark for simplified answer Tn = 4n + 3 (DBE NSC Paper 1 Nov 2023 Q2.2)',
          },
          {
            id: 'q3',
            label: '(c)',
            question: 'Which term of the sequence has a value equal to 127?',
            hints: ['Equate Tn = 127, so 4n + 3 = 127', 'Solve for n and confirm that n is a positive whole number'],
            modelAnswer: '4n + 3 = 127\n4n = 124\nn = 124 ÷ 4\nn = 31\nTherefore, T₃₁ = 127 (the 31st term).',
            markingMemoCriteria:
              '1 mark for equating 4n + 3 = 127 (Method mark)\n1 mark for correct value n = 31 (Accuracy mark)',
          },
          {
            id: 'q4',
            label: '(d)',
            question: 'Calculate the sum of the first 25 terms (S₂₅).',
            hints: ['Use Sn = n/2 [2a + (n − 1)d] with n = 25, a = 7, d = 4', 'Work inside brackets first: 2(7) + (24)(4) = 14 + 96 = 110'],
            modelAnswer:
              'Sn = n/2 [2a + (n − 1)d]\nS₂₅ = 25/2 [2(7) + (25 − 1)(4)]\nS₂₅ = 25/2 [14 + 96]\nS₂₅ = 25/2 [110]\nS₂₅ = 25 × 55\nS₂₅ = 1375',
            markingMemoCriteria:
              '1 mark for correct formula\n1 mark for correct substitution (a=7, d=4, n=25)\n1 mark for final calculated sum 1375',
          },
        ],
      },
      oneScreenSummary: {
        title: 'Grade 12 Maths: Arithmetic Sequences Quick Reference',
        takeaways: [
          '1. Constant Difference: An arithmetic sequence always changes by a constant difference: d = T₂ − T₁ = T₃ − T₂.',
          '2. General Term Tn = a + (n − 1)d: Gives any term value directly from its position n.',
          '3. Sum Formula Sn = n/2[2a + (n − 1)d]: Pairs terms to calculate cumulative series sums efficiently.',
          '4. Position n ∈ ℕ: The term number n must be a positive integer {1, 2, 3, ...}. A fraction or negative n indicates an impossible position or calculation error.',
        ],
        formulaSummary: [
          'General Term: Tn = a + (n − 1)d',
          'Common Difference: d = T₂ − T₁',
          'Sum to n Terms: Sn = n/2 [2a + (n − 1)d]',
          'Sum with Last Term: Sn = n/2 (a + l)',
        ],
        examPitfallToAvoid:
          'DBE NSC Exam Trap: Confusing position n with value Tn. When asked "Which term is 127?", 127 is Tn (the value), NOT n. Solve 4n + 3 = 127 to find n = 31. Always state n as a whole number without rounding.',
        quickSelfCheckQuestion:
          'If an arithmetic sequence has first term a = 3 and common difference d = −5, what is the value of T₄?',
        quickSelfCheckAnswer: 'T₄ = a + (4 − 1)d = 3 + 3(−5) = 3 − 15 = −12.',
      },
    };
  } else if (!subject.isLanguage) {
    const hasFormula =
      isMathGroup ||
      isSciGroup ||
      subject.id.includes('acc') ||
      subject.id.includes('econ') ||
      subject.id.includes('tech');

    structuredLesson = {
      heading: topic,
      shortExplanation: `${lessonSections[0]?.body || ''}\n\n${lessonSections[1]?.body || ''}`.trim(),
      glossaryTerms: keyTerms.map((k) => ({
        term: k.term,
        meaning: k.meaning,
        example: `Key concept in ${subjTitle} ${topic}.`,
      })),
      visual: {
        title: `${topic} Concept Visualizer`,
        caption: `Visual demonstration of ${topic} for ${gLabel} ${subjTitle}.`,
        kind: 'animated_concept',
      },
      keyFormulaRule: {
        hasFormula,
        formula: hasFormula && lessonSections[0]?.keyRule.includes('=') ? lessonSections[0].keyRule : undefined,
        ruleStatement: lessonSections[0]?.keyRule || `Apply core ${subjTitle} method step-by-step.`,
        symbolsExplained: keyTerms.map((kt) => ({
          symbol: kt.term,
          name: kt.term,
          explanation: kt.meaning,
          example: `Used in ${topic}`,
        })),
        conditions: [
          'Verify given values before calculating.',
          'Show intermediate method steps to earn full DBE assessment credit.',
        ],
      },
      shortExercise: {
        title: `${topic} Short Practice`,
        prompt: workedExamples[0]?.prompt || `Apply ${topic} to solve the problem below:`,
        subQuestions: [
          {
            id: 'q1',
            label: '(a)',
            question: workedExamples[0]?.steps[0]
              ? `Identify the core rule or first step needed to solve: "${workedExamples[0].prompt}"`
              : `State the essential rule of ${topic}.`,
            hints: ['Review the lesson explanation above'],
            modelAnswer: workedExamples[0]?.steps[0] || lessonSections[0]?.keyRule || 'State rule and given values.',
            markingMemoCriteria: '1 mark for identifying the correct rule or formula',
          },
          {
            id: 'q2',
            label: '(b)',
            question: `Complete the calculation or method for: "${workedExamples[0]?.prompt || topic}".`,
            hints: workedExamples[0]?.steps || ['Substitute given quantities into the rule'],
            modelAnswer: workedExamples[0]?.answer || 'Full step-by-step solution.',
            markingMemoCriteria: 'Method mark (M) for valid calculation; Accuracy mark (A) for correct conclusion.',
          },
        ],
      },
      oneScreenSummary: {
        title: `${topic} One-Screen Summary`,
        takeaways: learningObjectives,
        formulaSummary: hasFormula ? [lessonSections[0]?.keyRule || ''] : undefined,
        examPitfallToAvoid: lessonSections[1]?.keyRule || 'Avoid skipping steps or dropping units.',
        quickSelfCheckQuestion: activeRecallPrompts[0] || `Can you summarize the main principle of ${topic}?`,
        quickSelfCheckAnswer: workedExamples[0]?.takeaway || 'Follow structured reasoning and double-check results.',
      },
    };
  }

  return {
    learningObjectives,
    lessonSections,
    keyTerms,
    workedExamples,
    activities,
    quiz,
    revisionChecklist,
    activeRecallPrompts,
    structuredLesson,
  };
}

export function getCapsTermSyllabusPreview(
  grade: SaCapsGradeKey,
  subjectId: string,
  term: 1 | 2 | 3 | 4,
  languageId?: string
): AtpTopicEntry[] {
  const subject =
    SA_CAPS_SUBJECT_TEMPLATES.find((s) => s.id === subjectId) ||
    SA_CAPS_SUBJECT_TEMPLATES[0];
  const fourTerms = buildSubjectFourTermPlan(subject, grade, languageId);
  const termTopics = fourTerms[term - 1] || fourTerms[0];
  return termTopics.map((topic, idx) => {
    const wNum = idx + 1;
    const lessonKey = `${grade}::${subject.id}${languageId ? `::${languageId}` : ''}::T${term}W${wNum}`;
    const meta = getLessonVerificationMeta(lessonKey, Boolean(subject.isLanguage));
    return {
      topic,
      strand: subject.coreStrands[idx % subject.coreStrands.length] || subject.group,
      weekType: inferWeekType(topic, wNum),
      ...meta,
    };
  });
}

export function buildCapsWeeklyLessonPackage(params: {
  grade: SaCapsGradeKey;
  subjectId: string;
  term: 1 | 2 | 3 | 4;
  weekInTerm: number;
  languageId?: string;
}): CapsWeeklyLessonPackage {
  const { grade, subjectId, term, languageId } = params;
  const weekInTerm = Math.max(1, Math.min(10, Math.round(params.weekInTerm)));
  const subject =
    SA_CAPS_SUBJECT_TEMPLATES.find((s) => s.id === subjectId) ||
    SA_CAPS_SUBJECT_TEMPLATES[0];
  const gradeMeta = getCapsGradeMeta(grade);
  const fourTerms = buildSubjectFourTermPlan(subject, grade, languageId);
  const termTopics = fourTerms[term - 1] || fourTerms[0];
  const atpTopic = termTopics[weekInTerm - 1] || termTopics[0];
  const capsStrand =
    subject.coreStrands[(weekInTerm - 1) % subject.coreStrands.length] || subject.group;
  const weekType = inferWeekType(atpTopic, weekInTerm);
  const annualWeek = (term - 1) * 10 + weekInTerm;
  const subjTitle = getCapsSubjectDisplayTitle(subject, languageId);
  const langSpec = subject.isLanguage ? getLanguageSpec(languageId) : undefined;

  const content = buildDomainContent(
    subject,
    grade,
    atpTopic,
    capsStrand,
    term,
    weekInTerm,
    languageId
  );

  const lessonKey = `${grade}::${subject.id}${languageId ? `::${languageId}` : ''}::T${term}W${weekInTerm}`;
  const verificationMeta = getLessonVerificationMeta(lessonKey, Boolean(subject.isLanguage));

  return {
    key: lessonKey,
    grade,
    gradeLabel: gradeMeta.label,
    phaseLabel: gradeMeta.phaseLabel,
    subjectId: subject.id,
    subjectTitle: subjTitle,
    languageId,
    languageSpec: langSpec,
    term,
    weekInTerm,
    annualWeek,
    atpTopic,
    capsStrand,
    weekType,
    recommendedHoursThisWeek: getCapsWeeklyHours(subject, grade),
    supplementaryNote: `Supplementary DBE CAPS Companion (${subject.capsDocumentRef}). Mirrors Term ${term}, Week ${weekInTerm} classroom teaching; use alongside your schoolteacher’s guidance and official prescribed texts.`,
    ...verificationMeta,
    ...content,
  };
}
