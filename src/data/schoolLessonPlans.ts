import type { CloneLesson } from './educationAcademy.ts';
import type { SadcCountryCurriculum, SadcEducationStandard, SchoolPhaseKey } from './sadcSchoolCurricula.ts';

type TopicKey =
  | 'maths'
  | 'math_lit'
  | 'language'
  | 'physical_sci'
  | 'life_sci'
  | 'commerce'
  | 'humanities'
  | 'ict_tech'
  | 'arts'
  | 'life_skills';

interface WeeklyTopicSpec {
  title: string;
  focus: string;
  example: string;
  activity: string;
}

function detectTopicKey(name: string, category: string): TopicKey {
  const n = name.toLowerCase();
  if (n.includes('mathematical literacy') || n.includes('maths lit') || n.includes('numeracy')) {
    return 'math_lit';
  }
  if (n.includes('math') || n.includes('matem') || n.includes('calcul') || n.includes('alg')) {
    return 'maths';
  }
  if (
    n.includes('life science') ||
    n.includes('biolog') ||
    n.includes('svt') ||
    n.includes('agri') ||
    n.includes('marine') ||
    n.includes('fisher')
  ) {
    return 'life_sci';
  }
  if (
    n.includes('physical') ||
    n.includes('physic') ||
    n.includes('chem') ||
    n.includes('natural science') ||
    n.includes('science')
  ) {
    return 'physical_sci';
  }
  if (
    n.includes('language') ||
    n.includes('english') ||
    n.includes('afrikaans') ||
    n.includes('français') ||
    n.includes('french') ||
    n.includes('português') ||
    n.includes('kiswahili') ||
    n.includes('shikomori') ||
    n.includes('kreol') ||
    n.includes('malagasy') ||
    n.includes('arabe') ||
    n.includes('literature') ||
    n.includes('literacy') ||
    category === 'Language'
  ) {
    return 'language';
  }
  if (
    n.includes('account') ||
    n.includes('business') ||
    n.includes('econom') ||
    n.includes('ems') ||
    n.includes('commerce') ||
    n.includes('comptabil') ||
    n.includes('tourism') ||
    n.includes('hospitality') ||
    category === 'Commerce'
  ) {
    return 'commerce';
  }
  if (
    n.includes('computer') ||
    n.includes('ict') ||
    n.includes('tic') ||
    n.includes('tech') ||
    n.includes('engineer') ||
    n.includes('coding') ||
    n.includes('drawing') ||
    n.includes('graphic') ||
    category === 'Technical / Practical'
  ) {
    return 'ict_tech';
  }
  if (n.includes('art') || n.includes('music') || n.includes('drama') || n.includes('dance')) {
    return 'arts';
  }
  if (
    n.includes('life orientation') ||
    n.includes('life skills') ||
    n.includes('civic') ||
    n.includes('moral') ||
    n.includes('heritage') ||
    n.includes('wellbeing') ||
    n.includes('pedagog') ||
    category === 'Life & Heritage'
  ) {
    return 'life_skills';
  }
  return 'humanities';
}

const TOPICS_BY_KEY_AND_PHASE: Record<TopicKey, Record<SchoolPhaseKey, WeeklyTopicSpec[]>> = {
  maths: {
    grade_1_3: [
      { title: 'Counting & Number Names', focus: 'Counting forward and backward using objects and number charts.', example: 'Group 14 counters into 1 ten and 4 ones: 10 + 4 = 14.', activity: 'Count classroom or home objects in groups of 2, 5, and 10 and record the totals.' },
      { title: 'Place Value (Tens & Ones)', focus: 'Breaking numbers into tens, ones, and hundreds.', example: 'In 47, the 4 means 40 (4 tens) and the 7 means 7 ones.', activity: 'Build 6 two-digit numbers using strips of ten and single units.' },
      { title: 'Addition Strategies', focus: 'Number bonds, doubling, and adding on a number line.', example: '8 + 7 = (8 + 2) + 5 = 10 + 5 = 15.', activity: 'Solve 12 quick addition problems using the make-ten strategy.' },
      { title: 'Subtraction & Fact Families', focus: 'Taking away, counting back, and linking addition to subtraction.', example: 'If 6 + 9 = 15, then 15 − 9 = 6 and 15 − 6 = 9.', activity: 'Write complete fact families for 5 chosen number trios.' },
      { title: 'Repeating & Growing Patterns', focus: 'Spotting shape, colour, and skip-counting rules.', example: '3, 6, 9, 12, ___ grows by +3 each step, so the next term is 15.', activity: 'Create 2 patterns of your own and ask a partner to predict the next 3 terms.' },
      { title: '2D Shapes & Corners', focus: 'Naming triangles, squares, rectangles, and circles by sides and corners.', example: 'A rectangle has 4 straight sides, 4 square corners, and equal opposite sides.', activity: 'Find 5 everyday objects and trace their flat faces.' },
      { title: '3D Objects & Rolling/Sliding', focus: 'Comparing cubes, spheres, cylinders, and cones in real life.', example: 'A cylinder can roll on its curved side and stand flat on its circular end.', activity: 'Sort household containers into boxes, balls, and cans.' },
      { title: 'Length & Informal Measurement', focus: 'Comparing longer, shorter, taller, and measuring with standard centimetres.', example: 'A pencil stretching from 0 cm to 15 cm is 15 cm long.', activity: 'Estimate and measure 5 items, then compare estimate vs actual length.' },
      { title: 'Money, Coins & Making Change', focus: 'Recognising local notes/coins and calculating simple change.', example: 'If a snack costs 7 and you pay 10, your change is 10 − 7 = 3.', activity: 'Role-play a small shop with 4 items and check every receipt.' },
      { title: 'Simple Pictographs & Tally Charts', focus: 'Sorting items into categories and reading picture graphs.', example: 'If 4 apples = 4 learners and 6 bananas = 6 learners, bananas are most popular by 2.', activity: 'Make a tally chart of favourite colours or fruits and draw the bars.' },
    ],
    grade_4_6: [
      { title: 'Whole Numbers & Expanded Form', focus: 'Reading, ordering, and rounding multi-digit whole numbers.', example: '3 482 = 3 000 + 400 + 80 + 2; rounded to the nearest 100 it is 3 500.', activity: 'Order 8 large numbers from smallest to largest and round each to the nearest 100.' },
      { title: 'Column Addition & Subtraction', focus: 'Multi-digit calculation with carrying and borrowing checks.', example: 'Check 642 − 278 = 364 by adding back: 364 + 278 = 642.', activity: 'Complete 8 word problems and verify each answer with the inverse operation.' },
      { title: 'Multiplication & Factors', focus: 'Times tables fluency, factor pairs, and multiplying by 2-digit numbers.', example: '24 × 15 = (24 × 10) + (24 × 5) = 240 + 120 = 360.', activity: 'List all factor pairs for 24, 36, and 48, then solve 6 grid multiplications.' },
      { title: 'Long Division & Remainders', focus: 'Equal sharing, grouping, and interpreting remainders in context.', example: '53 ÷ 4 = 13 remainder 1 (so 14 boxes are needed to pack all 53 items).', activity: 'Solve 6 division problems and state whether the remainder is kept, rounded up, or dropped.' },
      { title: 'Common Fractions & Equivalence', focus: 'Comparing fractions, simplifying, and adding like denominators.', example: '2/4 = 1/2 because both numerator and denominator divide by 2.', activity: 'Shade equivalent fraction bars for thirds, sixths, and twelfths.' },
      { title: 'Decimals & Percentages Intro', focus: 'Converting tenths/hundredths between fractions, decimals, and percent.', example: '0.25 = 25/100 = 1/4 = 25%.', activity: 'Complete a conversion table for 10 everyday discount and test-score values.' },
      { title: 'Perimeter & Area of Rectangles', focus: 'Calculating distance around shapes vs space covered inside.', example: 'A 6 m × 4 m garden has perimeter 2(6+4) = 20 m and area 6 × 4 = 24 m².', activity: 'Sketch a floor plan of one room and compute its perimeter and area.' },
      { title: 'Angles, Symmetry & 2D Properties', focus: 'Identifying acute, right, obtuse, and straight angles plus lines of symmetry.', example: 'An equilateral triangle has 3 equal sides, three 60° angles, and 3 symmetry lines.', activity: 'Classify 8 angles around you and fold paper shapes to test symmetry.' },
      { title: 'Time, Calendars & Elapsed Duration', focus: 'Converting 12h/24h clocks and calculating start-to-finish duration.', example: 'From 08:45 to 11:20 is 2 hours 35 minutes.', activity: 'Build a daily school timetable and calculate total minutes per subject.' },
      { title: 'Bar Graphs, Mode & Data Stories', focus: 'Drawing labelled bar graphs and finding mode/median from small sets.', example: 'In {4, 6, 6, 8, 9}, the mode is 6 and the median is 6.', activity: 'Survey 10 people, plot a bar graph with title and axes, and write 2 conclusions.' },
    ],
    grade_7_9: [
      { title: 'Integers & Directed Numbers', focus: 'Operating accurately with positive and negative numbers on the number line.', example: '−6 + 11 = 5;  −4 × (−3) = +12.', activity: 'Solve 12 mixed integer problems and write 2 real-life temperature/balance examples.' },
      { title: 'Exponents, Roots & Order of Operations', focus: 'Squares, cubes, square roots, and BODMAS/PEMDAS evaluation.', example: '2 + 3 × (4² − 6) = 2 + 3 × 10 = 32.', activity: 'Evaluate 10 multi-step expressions showing one clean line per step.' },
      { title: 'Ratios, Rates & Proportional Sharing', focus: 'Simplifying ratios, unit rates, and dividing quantities proportionally.', example: 'Share 120 in ratio 2:3 → 5 parts, 1 part = 24 → 48 and 72.', activity: 'Compare unit prices of 4 grocery items and calculate best value.' },
      { title: 'Algebraic Expressions & Like Terms', focus: 'Collecting like terms, substitution, and expanding single brackets.', example: '3(x + 4) − 2x = 3x + 12 − 2x = x + 12.', activity: 'Simplify 10 algebraic expressions and substitute x = −2 to check.' },
      { title: 'Linear Equations & Word Problems', focus: 'Solving equations by keeping both sides balanced.', example: '4x − 5 = 19 → 4x = 24 → x = 6. Check: 4(6) − 5 = 19.', activity: 'Translate 6 word sentences into equations and solve each with a check line.' },
      { title: 'Cartesian Plane & Straight-Line Graphs', focus: 'Plotting ordered pairs and recognising gradient and intercept.', example: 'For y = 2x + 1, plot (−1, −1), (0, 1), (1, 3), (2, 5).', activity: 'Graph 2 lines on the same axes and find where they cross.' },
      { title: 'Parallel Lines, Triangles & Angle Proof', focus: 'Using corresponding, alternate, co-interior, and exterior triangle angles.', example: 'Angles on a straight line sum to 180°; interior angles of a triangle sum to 180°.', activity: 'Solve 6 geometry riders writing the exact geometric reason beside each step.' },
      { title: 'Pythagoras Theorem & Right Triangles', focus: 'Finding unknown sides in right-angled triangles.', example: 'a² + b² = c² → 6² + 8² = 36 + 64 = 100 → c = 10.', activity: 'Calculate 5 diagonal or ladder lengths and check reasonableness.' },
      { title: 'Surface Area & Volume of Prisms', focus: 'Calculating volume of cubes, rectangular prisms, and cylinders.', example: 'V = l × w × h = 5 × 3 × 4 = 60 cm³.', activity: 'Compare two containers with similar volume and explain which uses less material.' },
      { title: 'Probability, Mean, Median & Range', focus: 'Experimental vs theoretical probability and data spread.', example: 'Probability of rolling an even die face = 3/6 = 1/2 = 50%.', activity: 'Flip a coin 20 times, compare observed vs expected frequency, and explain any gap.' },
    ],
    grade_10_12: [
      { title: 'Algebraic Manipulation & Factorisation', focus: 'Common factor, difference of squares, trinomials, and algebraic fractions.', example: 'x² − 5x + 6 = (x − 2)(x − 3);  x² − 9 = (x − 3)(x + 3).', activity: 'Factorise 12 mixed expressions and simplify 4 rational expressions stating restrictions.' },
      { title: 'Linear & Quadratic Equations', focus: 'Solving quadratics by factoring, completing the square, and the quadratic formula.', example: 'x = (−b ± √(b² − 4ac)) / 2a; inspect the discriminant Δ = b² − 4ac for real roots.', activity: 'Solve 6 quadratic equations and classify the nature of roots for each.' },
      { title: 'Functions, Domain, Range & Graphs', focus: 'Straight line, parabola, hyperbola, and exponential function transformations.', example: 'For f(x) = a(x − p)² + q, the turning point is (p, q) and axis of symmetry is x = p.', activity: 'Sketch 4 parent functions and annotate intercepts, asymptotes, domain, and range.' },
      { title: 'Number Patterns & Sequences', focus: 'Linear, quadratic, arithmetic, and geometric sequences and series sums.', example: 'For arithmetic sequence Tₙ = a + (n − 1)d and Sₙ = n/2 [2a + (n − 1)d].', activity: 'Derive the general term for 5 sequences and find T₂₀ and S₂₀.' },
      { title: 'Financial Mathematics & Growth', focus: 'Simple vs compound interest, inflation, depreciation, and loan repayments.', example: 'A = P(1 + i)ⁿ: R10 000 at 8% p.a. compounded for 3 years = R12 597.12.', activity: 'Compare reducing-balance vs straight-line depreciation over 5 years on a vehicle.' },
      { title: 'Trigonometric Ratios & Special Angles', focus: 'sin, cos, tan, CAST diagram, identities, and trig equations.', example: 'sin²θ + cos²θ = 1 and tan θ = sin θ / cos θ.', activity: 'Solve 6 trig equations on [0°, 360°] and verify each solution by substitution.' },
      { title: 'Sine, Cosine & Area Rules (2D/3D)', focus: 'Solving non-right triangles and height/distance bearings problems.', example: 'Area = ½ ab sin C;  c² = a² + b² − 2ab cos C.', activity: 'Model 2 elevation/bearing scenarios with labelled diagrams and exact units.' },
      { title: 'Analytical Geometry & Coordinate Proof', focus: 'Distance, midpoint, gradient, collinearity, perpendicularity, and circle equations.', example: 'Perpendicular lines satisfy m₁ · m₂ = −1; circle: (x − a)² + (y − b)² = r².', activity: 'Prove a plotted quadrilateral is a rectangle or parallelogram using gradients and lengths.' },
      { title: 'Euclidean Geometry & Circle Theorems', focus: 'Triangle congruency/similarity, angle at centre, cyclic quads, and tangents.', example: 'Angle at centre = 2 × angle at circumference subtended by the same arc.', activity: 'Write 4 structured proof riders citing every theorem name clearly.' },
      { title: 'Statistics, Regression & Probability', focus: 'Quartiles, box-and-whisker plots, variance, Venn/tree diagrams, and counting.', example: 'P(A ∪ B) = P(A) + P(B) − P(A ∩ B); independent iff P(A ∩ B) = P(A)·P(B).', activity: 'Interpret a scatter plot or box plot and evaluate a two-stage probability tree.' },
    ],
  },
  math_lit: {
    grade_1_3: [{ title: 'Counting Everyday Quantities', focus: 'Using numbers in snacks, books, and games.', example: '3 bags of 5 apples = 15 apples.', activity: 'Count and record 4 everyday bundles at home or school.' }],
    grade_4_6: [{ title: 'Everyday Budgets & Measurement', focus: 'Reading prices, receipts, and simple schedules.', example: 'Total = R12 + R15 + R8 = R35.', activity: 'Plan a simple picnic budget under a fixed limit.' }],
    grade_7_9: [{ title: 'Consumer Ratios, Maps & Time', focus: 'Comparing unit prices, travel timetables, and scale maps.', example: 'At 1:50 000, 2 cm on the map = 100 000 cm = 1 km.', activity: 'Measure a route on a local map and estimate travel time.' }],
    grade_10_12: [
      { title: 'Income, Payslips & Deductions', focus: 'Gross vs net pay, UIF, pension, and reading real payslips.', example: 'Net pay = Gross − (Tax + UIF + Pension + Medical).', activity: 'Audit a sample payslip and verify every percentage deduction.' },
      { title: 'Personal Tax Brackets & Rebates', focus: 'Progressive tax tables, rebates, and annual-to-monthly tax.', example: 'Tax only the portion inside each bracket, then subtract annual rebate.', activity: 'Compute monthly PAYE for 2 different annual salary bands.' },
      { title: 'Household Budgets & Break-Even', focus: 'Fixed vs variable costs, profit/loss, and break-even graphs.', example: 'Break-even units = Fixed Costs ÷ (Selling Price − Variable Cost per unit).', activity: 'Build a monthly micro-business budget and locate the break-even point.' },
      { title: 'Banking, Tariffs & Loans', focus: 'Comparing bank account fees, cell/water tariffs, and interest.', example: 'Step tariffs charge different rates per usage band (kL or kWh).', activity: 'Calculate a tiered electricity/water bill across 3 usage levels.' },
      { title: 'Inflation, Exchange Rates & CPI', focus: 'Purchasing power and currency conversion with bank fees.', example: '150 USD × 18.50 ZAR/USD = R2 775 before commission.', activity: 'Convert a 5-item travel itinerary between 2 SADC currencies.' },
      { title: 'Measurement, Perimeter, Area & Volume', focus: 'Paint, tiling, fencing, and tank capacity in real projects.', example: '1 L = 1 000 cm³; add 10% wastage when ordering tiles or paint.', activity: 'Quote materials needed to paint and tile a rectangular room.' },
      { title: 'Maps, Scale & Compass Directions', focus: 'Bar scales, number scales, seating plans, and elevation maps.', example: 'Measure bar scale with a ruler to survive photocopy resizing.', activity: 'Write clear turn-by-turn directions between two landmarks on a grid map.' },
      { title: 'Data Handling & Misleading Graphs', focus: 'Percentiles, quartiles, IQR, and spotting truncated axes.', example: 'A bar chart starting at 80 instead of 0 exaggerates small differences.', activity: 'Find 2 ways a graph could mislead readers and redraw it fairly.' },
      { title: 'Probability in Everyday Risk', focus: 'Relative frequency, tree diagrams, and reading weather/insurance odds.', example: 'A 30% chance of rain means 3 out of 10 similar days see rain.', activity: 'Calculate combined probabilities for a two-event everyday scenario.' },
      { title: 'Integrated Exam Paper Synthesis', focus: 'Combining finance, maps, measurement, and justification in one case.', example: 'Always end comparison questions with a clear sentence stating which option wins and why.', activity: 'Complete a timed multi-part case question with full units and reasoning.' },
    ],
  },
  language: {
    grade_1_3: [
      { title: 'Phonics, Blending & Sight Words', focus: 'Linking sounds to letters and reading short words fluently.', example: 'Blend c-a-t → cat; sh-i-p → ship.', activity: 'Read 10 target words aloud and build 5 simple sentences.' },
      { title: 'Listening & Retelling Stories', focus: 'Identifying characters, setting, and beginning–middle–end.', example: 'First the bird built a nest, then it laid eggs, finally chicks hatched.', activity: 'Listen to a short story and retell 3 main events in order.' },
      { title: 'Capital Letters & Full Stops', focus: 'Writing complete sentences that start clearly and end properly.', example: 'my dog ran → My dog ran.', activity: 'Rewrite 6 sentences fixing capitals, spacing, and full stops.' },
      { title: 'Guided Reading & Fluency', focus: 'Reading with expression, pausing at punctuation.', example: 'Pause briefly at commas and drop your voice at full stops.', activity: 'Read one paragraph twice and track smoother pacing.' },
      { title: 'Naming & Action Words', focus: 'Recognising nouns and verbs inside everyday sentences.', example: 'The learner (noun) reads (verb) a book (noun).', activity: 'Highlight 5 nouns and 5 verbs from your favourite story.' },
      { title: 'Question Words (Who, What, Where)', focus: 'Asking and answering simple comprehension questions.', example: 'Where did the story happen? At the river market.', activity: 'Write 4 questions about a short picture story and answer them.' },
      { title: 'Describing Words (Adjectives)', focus: 'Making writing vivid using colour, size, and feeling words.', example: 'The cat → The small, brave orange cat.', activity: 'Upgrade 5 plain sentences with accurate describing words.' },
      { title: 'Handwriting & Neat Spacing', focus: 'Letter formation, uniform size, and finger spaces.', example: 'Tall letters reach the top line; tails dip below the baseline.', activity: 'Copy a 4-line rhyme neatly and circle your best line.' },
      { title: 'Short Paragraph Writing', focus: 'Writing 3–5 connected sentences about a familiar topic.', example: 'Topic sentence + 2 detail sentences + closing thought.', activity: 'Write 5 sentences describing a helpful person in your community.' },
      { title: 'Oral Presentation & Reading Aloud', focus: 'Speaking clearly, looking up, and answering a follow-up question.', example: 'Stand still, breathe calmly, and speak to the back row.', activity: 'Give a 1-minute talk on a favourite object or hobby.' },
    ],
    grade_4_6: [
      { title: 'Main Idea vs Supporting Details', focus: 'Separating the central message of a paragraph from examples.', example: 'Main idea: Bees help crops grow. Detail: They carry pollen between flowers.', activity: 'Summarise 3 short paragraphs in one sentence each.' },
      { title: 'Vocabulary, Prefixes & Suffixes', focus: 'Using root words, context clues, and affixes to decode meaning.', example: 'un- (not) + happy = unhappy; care + -ful = careful.', activity: 'Decode 8 unfamiliar words from context before checking a dictionary.' },
      { title: 'Tenses & Subject–Verb Agreement', focus: 'Keeping past, present, and future tenses consistent.', example: 'The learners walk (plural); The learner walks (singular).', activity: 'Edit a short passage fixing 8 tense and agreement slips.' },
      { title: 'Comprehension & Inference', focus: 'Answering literal vs read-between-the-lines questions.', example: 'She grabbed an umbrella → inference: it is raining or about to rain.', activity: 'Answer 6 comprehension questions citing exact words from the text.' },
      { title: 'Narrative Story Structure', focus: 'Orientation, rising problem, climax, and clear resolution.', example: 'Open with setting and character, introduce a clear challenge, resolve it logically.', activity: 'Draft a 2-paragraph story plan using a story mountain.' },
      { title: 'Fact vs Opinion & Persuasive Tone', focus: 'Spotting loaded adjectives and verifiable statements.', example: 'Fact: Water boils at 100°C at sea level. Opinion: Winter is the best season.', activity: 'Sort 10 statements into fact vs opinion and justify two.' },
      { title: 'Direct & Indirect Speech', focus: 'Using quotation marks accurately and shifting pronouns/tenses.', example: 'Sipho said, "I am ready." → Sipho said that he was ready.', activity: 'Convert 5 direct quotes into reported speech.' },
      { title: 'Poetry, Rhyme & Imagery', focus: 'Recognising similes, metaphors, alliteration, and rhythm.', example: 'Simile: Her laugh rang like a bell (uses like/as).', activity: 'Write 4 descriptive lines using one simile and one alliteration.' },
      { title: 'Functional Writing (Letters & Reports)', focus: 'Format, tone, salutation, and clear purpose.', example: 'Match formal register for a principal letter vs warm tone for a friend.', activity: 'Write a short formal note requesting library books.' },
      { title: 'Editing, Proofreading & Oral Summary', focus: 'Self-checking spelling, punctuation, paragraphs, and clarity.', example: 'Read backwards sentence by sentence to catch missing words.', activity: 'Edit a previous draft and deliver a 2-minute summary aloud.' },
    ],
    grade_7_9: [
      { title: 'Active Reading & Annotation', focus: 'Marking claims, evidence, tone shifts, and unfamiliar terms.', example: 'Circle key verbs and underline phrases that prove the writer’s view.', activity: 'Annotate an editorial article and write 3 analytic margin notes.' },
      { title: 'Summary Writing & Word Limits', focus: 'Distilling 7 core facts into concise own-words bullets.', example: 'Drop examples, repetition, and quotations; keep the core point.', activity: 'Compress a 250-word text into a 60-word point-form summary.' },
      { title: 'Figurative Language & Tone Analysis', focus: 'How metaphor, irony, and word choice shape reader response.', example: 'Calling traffic a "crawling river of steel" conveys slow, heavy congestion.', activity: 'Identify 4 devices in a poem and explain the exact effect of each.' },
      { title: 'Visual Literacy (Cartoons & Adverts)', focus: 'Analysing body language, captions, audience, and persuasion.', example: 'Irony occurs when speech bubbles contradict facial expression.', activity: 'Evaluate an advert using AIDA (Attention, Interest, Desire, Action).' },
      { title: 'Active vs Passive Voice & Clauses', focus: 'Controlling sentence emphasis, conjunctions, and clause punctuation.', example: 'Passive: The report was verified by the committee.', activity: 'Transform 6 sentences between active and passive and explain emphasis.' },
      { title: 'Descriptive & Reflective Essays', focus: 'Sensory precision, coherent paragraphs, and thematic endings.', example: 'Show, don’t tell: replace "I was nervous" with physical detail.', activity: 'Write a vivid opening paragraph using 3 distinct senses.' },
      { title: 'Argumentative Writing & Counter-Claims', focus: 'Claim, reason, evidence, acknowledging the opposite side, rebuttal.', example: 'Although some argue X, primary evidence indicates Y because…', activity: 'Build a PEEL paragraph defending a school policy proposal.' },
      { title: 'Transactional Formats & Register', focus: 'Formal letters, speeches, reviews, notices, and email etiquette.', example: 'Include sender, date, recipient, subject line, and crisp paragraphs.', activity: 'Draft a formal community letter stating problem, evidence, and action.' },
      { title: 'Literature Character & Conflict Study', focus: 'Protagonist motives, internal/external conflict, and textual quotes.', example: 'Back every character trait claim with a short quotation and explanation.', activity: 'Write a character profile supported by 2 direct text references.' },
      { title: 'Debate, Listening & Exam Comprehension', focus: 'Structuring timed answers matched to mark allocation.', example: 'A 3-mark "explain" question needs a claim + mechanism + text link.', activity: 'Prepare a 2-minute rebuttal and sit a timed comprehension drill.' },
    ],
    grade_10_12: [
      { title: 'Critical Reading & Unseen Comprehension', focus: 'Distinguishing literal, inferential, evaluative, and diction questions.', example: 'Explain the writer’s intention by naming tone + specific phrase + effect.', activity: 'Answer a multi-band unseen passage strictly matching mark weightings.' },
      { title: 'High-Precision Summary Synthesis', focus: 'Strict word-count own-words summaries without lifting sentences.', example: 'Check final word count and eliminate filler openers like "The author says".', activity: 'Produce a 7-point 90-word summary and verify zero copied clauses.' },
      { title: 'Poetry Analysis & Unseen Verse', focus: 'Structure, metre, imagery, speaker attitude, and volta shifts.', example: 'Compare opening stanza tone against the closing couplet.', activity: 'Write a mini-essay analysing imagery and tone shift across a poem.' },
      { title: 'Setwork Novel / Drama: Themes & Structure', focus: 'Motifs, symbolism, dramatic irony, and historical context.', example: 'Link a recurring object or weather motif to the central moral conflict.', activity: 'Map one major theme across 3 key turning-point scenes with quotes.' },
      { title: 'Literary Essay Architecture', focus: 'Debatable thesis, topic sentences, embedded quotes, and synthesis.', example: 'Avoid plot retelling—every sentence should argue how the text makes meaning.', activity: 'Outline a 5-paragraph literary essay with exact quote anchors.' },
      { title: 'Language Structures & Editing Mastery', focus: 'Concord, ambiguity, redundancy, punctuation nuance, and register.', example: 'Watch squinting modifiers and comma splices in long sentences.', activity: 'Diagnose and correct 12 exam-style editing errors with rules named.' },
      { title: 'Visual Literacy: Satire & Rhetoric', focus: 'Deconstructing political cartoons, bias, and persuasive appeals.', example: 'Explain how caricature + caption together expose a contradiction.', activity: 'Write a 6-mark critique of a satirical cartoon or campaign poster.' },
      { title: 'Discursive & Argumentative Essays', focus: 'Nuanced thesis, counter-argument steelmanning, and cohesive transitions.', example: 'Balance concession ("While…") with authoritative evidence.', activity: 'Draft an essay introduction, counter-paragraph, and conclusion.' },
      { title: 'Formal Transactional Writing', focus: 'Reports, press releases, memoranda, obituaries, and letters to the press.', example: 'Adopt exact layout, audience register, and word-count discipline.', activity: 'Write a crisp formal report with headings, findings, and recommendations.' },
      { title: 'Full Paper Time Management & Review', focus: 'Pacing comprehension, summary, literature, and language papers.', example: 'Reserve the final 10 minutes to verify mark counts, spelling, and quotes.', activity: 'Complete a timed mini-paper and log every avoidable mark lost.' },
    ],
  },
  physical_sci: {
    grade_1_3: [{ title: 'Exploring Materials & Senses', focus: 'Sorting wood, metal, plastic, cloth, and observing properties.', example: 'Metal feels cool and hard; cloth bends easily.', activity: 'Classify 6 objects by hard/soft, rough/smooth, float/sink.' }],
    grade_4_6: [{ title: 'States of Matter & Fair Tests', focus: 'Solids, liquids, gases, melting, freezing, and controlled experiments.', example: 'Change only ONE variable in a fair test while keeping others equal.', activity: 'Plan a fair test comparing which material keeps warm water hot longest.' }],
    grade_7_9: [
      { title: 'Scientific Method & Variables', focus: 'Hypothesis, independent, dependent, and controlled variables.', example: 'Independent = what you change; dependent = what you measure.', activity: 'Identify all 3 variable types for 3 classroom experiments.' },
      { title: 'Atoms, Elements & Periodic Table', focus: 'Protons, neutrons, electrons, metals, and non-metals.', example: 'Atomic number = number of protons inside the nucleus.', activity: 'Locate 10 common elements and classify metal/metalloid/non-metal.' },
      { title: 'Mixtures, Solutions & Separation', focus: 'Filtration, evaporation, distillation, and chromatography.', example: 'Use filtration for sand + water; evaporation for dissolved salt + water.', activity: 'Design a 2-step method to separate iron filings, sand, and salt.' },
      { title: 'Acids, Bases & Indicators', focus: 'pH scale 0–14, litmus/universal indicator, and neutralisation.', example: 'Acid + Base → Salt + Water (pH moves toward 7).', activity: 'Classify 6 household substances as acidic, neutral, or basic.' },
      { title: 'Chemical Reactions & Conservation', focus: 'Reactants vs products and counting atoms on both sides.', example: '2H₂ + O₂ → 2H₂O (4 H and 2 O on each side).', activity: 'Balance 6 simple word/symbol equations step by step.' },
      { title: 'Forces, Friction & Gravity', focus: 'Balanced vs unbalanced forces, weight vs mass.', example: 'Mass is in kg (stays constant); weight is a force in Newtons.', activity: 'Draw force arrows for a book at rest vs a sliding box.' },
      { title: 'Energy Forms & Transfers', focus: 'Kinetic, potential, thermal, sound, and efficiency.', example: 'Law of conservation: energy is transformed, never created or destroyed.', activity: 'Trace energy transformations through a solar lamp and bicycle.' },
      { title: 'Simple Electric Circuits', focus: 'Cells, switches, series vs parallel bulbs, and conductors.', example: 'In parallel, if one bulb breaks the other branch stays lit.', activity: 'Sketch circuit diagrams for 1 series and 1 parallel setup.' },
      { title: 'Light, Sound & Waves', focus: 'Reflection, refraction, pitch, volume, and wave speed basics.', example: 'Higher frequency = higher pitch; larger amplitude = louder sound.', activity: 'Compare light and sound travel in air, water, and vacuum.' },
      { title: 'Earth, Sun & Solar System', focus: 'Rotation (day/night), tilt & revolution (seasons), and gravity.', example: 'Seasons happen because Earth’s 23.5° axis is tilted, not distance from Sun.', activity: 'Draw a labelled diagram explaining summer vs winter in the Southern Hemisphere.' },
    ],
    grade_10_12: [
      { title: 'Vectors, Scalars & Kinematics', focus: 'Displacement, velocity, acceleration, and equations of motion.', example: 'v = u + at;  s = ut + ½at²;  v² = u² + 2as.', activity: 'Solve 5 constant-acceleration problems with sign convention declared first.' },
      { title: 'Newton’s Laws & Free-Body Diagrams', focus: 'Fₙₑₜ = ma, friction, normal force, tension, and incline planes.', example: 'Resolve weight mg into mg sin θ (along slope) and mg cos θ (normal).', activity: 'Draw labelled free-body diagrams and compute acceleration for 3 systems.' },
      { title: 'Momentum, Impulse & Work–Energy', focus: 'Conservation of momentum, elastic/inelastic collisions, and work-energy theorem.', example: 'Fₙₑₜ Δt = Δp;  Wₙₑₜ = ΔEₖ = ½mv_f² − ½mv_i².', activity: 'Check whether kinetic energy is conserved in a 2-trolley collision.' },
      { title: 'Waves, Sound, Doppler & Optics', focus: 'v = fλ, interference, Doppler shift, and refraction/Snell’s law.', example: 'Approaching source → observed frequency rises: f_L = f_S (v + v_L)/(v − v_S).', activity: 'Calculate wavelength and frequency shifts for 4 wave scenarios.' },
      { title: 'Electrostatics & Coulomb’s Law', focus: 'Charge conservation, electric fields, and inverse-square force.', example: 'F = k q₁q₂ / r²; electric field E = F / q points away from positive charges.', activity: 'Calculate net force on a test charge placed between two fixed charges.' },
      { title: 'Electric Circuits & Internal Resistance', focus: 'Ohm’s law, series/parallel networks, EMF, power, and kWh billing.', example: 'EMF ε = I(R + r);  P = VI = I²R = V²/R.', activity: 'Solve a mixed circuit for total resistance, branch currents, and terminal voltage.' },
      { title: 'Atomic Structure, Bonding & IMFs', focus: 'Ionic, covalent, metallic bonding, polarity, and intermolecular forces.', example: 'Hydrogen bonding raises boiling point sharply in H₂O compared to H₂S.', activity: 'Rank 4 molecules by boiling point and justify using IMF strength.' },
      { title: 'Stoichiometry, Moles & Concentrations', focus: 'n = m/M, limiting reagent, percentage yield, and c = n/V.', example: 'Convert grams → moles → ratio → target grams; never compare masses directly.', activity: 'Determine limiting reagent and theoretical yield for 3 reactions.' },
      { title: 'Reaction Rates & Chemical Equilibrium', focus: 'Collision theory, activation energy, Le Chatelier’s principle, and K_c.', example: 'Increasing pressure shifts equilibrium toward fewer moles of gas.', activity: 'Predict equilibrium shift and construct an ICE table for 2 reversible reactions.' },
      { title: 'Organic Chemistry & Acids/Bases', focus: 'Functional groups, IUPAC naming, esters, pH, titrations, and redox.', example: 'pH = −log₁₀[H₃O⁺]; strong acids ionise completely in water.', activity: 'Name 8 organic structures and solve a titration concentration calculation.' },
    ],
  },
  life_sci: {
    grade_1_3: [{ title: 'Living vs Non-Living Things', focus: 'What plants, animals, and people need to survive.', example: 'Plants need light, water, air, and soil to grow.', activity: 'Draw a living plant and label roots, stem, leaf, and flower.' }],
    grade_4_6: [{ title: 'Food Chains & Habitats', focus: 'Producers, consumers, decomposers, and local ecosystems.', example: 'Grass → Grasshopper → Frog → Hawk.', activity: 'Build a food chain from a local park, farm, or wetland.' }],
    grade_7_9: [
      { title: 'Plant & Animal Cells', focus: 'Comparing nucleus, membrane, cytoplasm, cell wall, and chloroplasts.', example: 'Only plant cells contain rigid cellulose cell walls and chloroplasts.', activity: 'Sketch both cells side by side and label 6 organelles.' },
      { title: 'Photosynthesis & Cellular Respiration', focus: 'Word equations and how plants convert solar energy to glucose.', example: 'CO₂ + H₂O + light → Glucose + O₂.', activity: 'Compare photosynthesis and respiration in a 2-column table.' },
      { title: 'Ecosystems, Biodiversity & Conservation', focus: 'Biotic vs abiotic factors, food webs, and threats to habitat.', example: 'Removing one predator can cause prey numbers to surge and overgraze.', activity: 'Trace how drought or pollution affects a local food web.' },
      { title: 'Human Nutrition & Digestive System', focus: 'Balanced nutrients, enzymes, and absorption in the small intestine.', example: 'Villi increase surface area to speed up nutrient absorption.', activity: 'Design a balanced 1-day meal plan explaining each nutrient group.' },
      { title: 'Respiratory & Circulatory Systems', focus: 'Gas exchange in alveoli and pumping pathway of the heart.', example: 'Arteries carry blood away from the heart; veins return it.', activity: 'Measure resting vs post-exercise pulse rate and graph the recovery.' },
      { title: 'Skeletal & Muscular Systems', focus: 'Joints, tendons, ligaments, and antagonistic muscle pairs.', example: 'When the biceps contracts to bend the arm, the triceps relaxes.', activity: 'Explain how 3 joints allow different ranges of motion.' },
      { title: 'Reproduction, Growth & Health', focus: 'Life cycles, pollination, puberty health, and disease prevention.', example: 'Hygiene, clean water, and vaccination block common pathogen routes.', activity: 'Draw a flowering plant pollination cycle with 5 labelled steps.' },
      { title: 'Microorganisms & Disease', focus: 'Bacteria, viruses, fungi, protists—helpful vs harmful.', example: 'Yeast helps bread rise; antibiotics work on bacteria, not viruses.', activity: 'List 3 helpful uses of microbes and 3 safe hygiene habits.' },
      { title: 'Adaptation & Natural Selection Intro', focus: 'Structural, behavioural, and physiological survival traits.', example: 'Thick fur and fat layers reduce heat loss in cold climates.', activity: 'Compare adaptations of a desert plant and a wetland plant.' },
      { title: 'Scientific Drawings & Lab Revision', focus: 'Accurate magnification, pencil labels, tables, and term review.', example: 'Label lines must be horizontal, drawn with a ruler, and never cross.', activity: 'Produce one tidy labelled biological diagram and review weak topics.' },
    ],
    grade_10_12: [
      { title: 'Cell Chemistry, Enzymes & Microscopy', focus: 'Carbohydrates, lipids, proteins, lock-and-key enzymes, and magnification.', example: 'Actual size = Image size ÷ Magnification (convert to same units first).', activity: 'Interpret an enzyme rate vs pH/temperature graph naming denaturation.' },
      { title: 'Mitosis, Meiosis & Cell Division', focus: 'Comparing diploid identical division vs haploid gamete formation.', example: 'Crossing over in Prophase I and random assortment create genetic variation.', activity: 'Build a 6-row comparison table separating Mitosis from Meiosis.' },
      { title: 'DNA Structure, Replication & Protein Synthesis', focus: 'Nucleotides, complementary pairing, transcription, and translation.', example: 'DNA TAC → mRNA AUG (start codon) → amino acid Methionine.', activity: 'Transcribe and translate a 12-base DNA sequence into amino acids.' },
      { title: 'Mendelian Genetics & Pedigrees', focus: 'Monohybrid/dihybrid crosses, Punnett squares, and sex-linked traits.', example: 'Heterozygous cross Aa × Aa yields 3:1 phenotype and 1:2:1 genotype.', activity: 'Analyse a 3-generation pedigree chart to determine dominant vs recessive.' },
      { title: 'Human Nervous & Endocrine Systems', focus: 'Neuron reflex arcs, CNS/PNS, hormones, and negative feedback.', example: 'High blood glucose → pancreas releases insulin → liver stores glycogen.', activity: 'Flowchart the thermoregulation or glucose negative-feedback loop.' },
      { title: 'Human Reproduction & Development', focus: 'Gametogenesis, menstrual cycle hormones, fertilisation, and placenta.', example: 'LH surge triggers ovulation around day 14 of a typical 28-day cycle.', activity: 'Annotate an ovarian hormone graph linking FSH, oestrogen, LH, and progesterone.' },
      { title: 'Homeostasis, Excretion & Gas Exchange', focus: 'Kidney nephron filtration, osmoregulation (ADH), and alveolar diffusion.', example: 'Thin one-cell walls and rich capillaries maximise O₂/CO₂ diffusion.', activity: 'Trace how dehydration triggers ADH to conserve water in the collecting duct.' },
      { title: 'Plant Responses, Transport & Photosynthesis', focus: 'Xylem/phloem, transpiration, auxins, phototropism, and light/dark reactions.', example: 'Auxins migrate to the shaded side, elongating cells so stems bend toward light.', activity: 'Design a fair experiment testing light intensity on photosynthesis rate.' },
      { title: 'Evolution, Speciation & Evidence', focus: 'Natural selection, homologous structures, fossils, and phylogenetic trees.', example: 'Variation → selection pressure → survival & reproduction → allele shift.', activity: 'Read a cladogram and explain antibiotic resistance using Darwin’s steps.' },
      { title: 'Human Impact & Paper 1/2 Exam Prep', focus: 'Climate, biodiversity loss, food security, data tables, and rubric precision.', example: 'Always state both the variable changed and exact numerical trend in graph answers.', activity: 'Complete a timed genetics + homeostasis structured response.' },
    ],
  },
  commerce: {
    grade_1_3: [{ title: 'Needs, Wants & Saving Coins', focus: 'Separating essentials from extras and counting pocket money.', example: 'Water and food are needs; a toy is a want.', activity: 'Sort 8 pictured items into Needs vs Wants.' }],
    grade_4_6: [{ title: 'Mini-Markets & Profit Basics', focus: 'Buying, selling, cost price, selling price, and simple profit.', example: 'Profit = Selling Price − Cost Price (R25 − R15 = R10).', activity: 'Price 4 lemonade-stand items and compute profit on 10 sales.' }],
    grade_7_9: [
      { title: 'Needs, Wants, Scarcity & Choice', focus: 'Opportunity cost and basic economic decision making.', example: 'Spending R50 on a ticket means giving up the next-best R50 item.', activity: 'Record 3 choices you made this week and state each opportunity cost.' },
      { title: 'The Accounting Equation (A = O + L)', focus: 'Assets, Owner’s Equity, Liabilities, and transaction effects.', example: 'Owner invests R5 000 cash → Assets +5 000, Equity +5 000.', activity: 'Complete an A = O + L table for 6 simple business transactions.' },
      { title: 'Source Documents & Journals', focus: 'Receipts, invoices, EFT confirmations, CRJ, and CPJ.', example: 'Cash sales enter the Cash Receipts Journal (CRJ) with bank + sales columns.', activity: 'Record 5 receipts and 5 payments into tidy journal columns.' },
      { title: 'General Ledger & Trial Balance', focus: 'Posting debit/credit entries and checking ledger balance.', example: 'Every debit entry must have an equal credit entry.', activity: 'Balance 4 T-accounts and prepare a mini Trial Balance.' },
      { title: 'Forms of Business Ownership', focus: 'Sole trader, partnership, private company, and co-operatives.', example: 'A sole trader keeps all profit but carries unlimited personal liability.', activity: 'Compare 3 ownership forms on capital, risk, and continuity.' },
      { title: 'Entrepreneurship & Business Plans', focus: 'Spotting local needs, SWOT analysis, and marketing mix (4 Ps).', example: '4 Ps: Product, Price, Place, Promotion.', activity: 'Write a 1-page mini business plan for a school-community service.' },
      { title: 'Supply, Demand & Market Price', focus: 'Why prices rise when demand rises or supply shrinks.', example: 'At equilibrium, quantity demanded equals quantity supplied.', activity: 'Sketch a supply-and-demand shift for a seasonal fruit crop.' },
      { title: 'Personal Budgeting & Banking', focus: 'Income, fixed/variable expenses, savings, and compound interest.', example: 'Save first from income before allocating discretionary spending.', activity: 'Build a balanced monthly teen/family budget with 10% savings.' },
      { title: 'Ethics, Labour & Consumer Rights', focus: 'Fair wages, honest advertising, and responsible consumption.', example: 'Misleading claims breach consumer protection standards.', activity: 'Review 2 adverts and identify factual claims vs hype.' },
      { title: 'Financial Statement Intro & Revision', focus: 'Simple Income Statement (Sales − Costs = Net Profit).', example: 'Revenue R12 000 − Expenses R8 500 = Net Profit R3 500.', activity: 'Complete a term-end A = O + L + Income Statement practice set.' },
    ],
    grade_10_12: [
      { title: 'Accounting Equation & Double-Entry Mastery', focus: 'Accruals, prepayments, credit sales, returns, and VAT basics.', example: 'At 15% VAT, exclusive R1 000 → VAT R150 → inclusive R1 150.', activity: 'Post 8 VAT-inclusive credit transactions and balance control accounts.' },
      { title: 'Year-End Adjustments & Income Statement', focus: 'Depreciation, bad debts, trading stock deficits, and gross/net profit.', example: 'Cost of sales + Gross profit = Net sales.', activity: 'Prepare a clean Statement of Comprehensive Income from trial balance + adjustments.' },
      { title: 'Balance Sheet & Notes to Statements', focus: 'Non-current/current assets, equity, liabilities, and liquidity notes.', example: 'Working Capital = Current Assets − Current Liabilities.', activity: 'Draft Notes 3, 4, and 5 (Fixed Assets, Inventories, Trade Receivables).' },
      { title: 'Cash Flow Statement & Ratio Analysis', focus: 'Operating/investing/financing flows, current ratio, ROE, and debt-equity.', example: 'Acid-test ratio = (Current Assets − Inventory) : Current Liabilities.', activity: 'Interpret profitability, liquidity, and solvency ratios for 2 firms.' },
      { title: 'Inventory Valuation & Manufacturing Costs', focus: 'FIFO vs Weighted Average, prime cost, and break-even analysis.', example: 'Break-even = Fixed Costs ÷ (Selling Price − Variable Cost per unit).', activity: 'Compare FIFO vs Weighted Average closing stock values.' },
      { title: 'Microeconomics: Elasticity & Market Structures', focus: 'PED, perfect competition, monopoly, oligopoly, and externalities.', example: 'If |PED| > 1, demand is elastic — raising price lowers total revenue.', activity: 'Calculate PED and compare monopoly vs competitive price/output.' },
      { title: 'Macroeconomics: GDP, Inflation & Unemployment', focus: 'Circular flow, multiplier, CPI, and business cycles.', example: 'Multiplier k = 1 / (1 − MPC); real GDP removes price inflation.', activity: 'Calculate real GDP growth and explain one demand-pull vs cost-push shock.' },
      { title: 'Fiscal, Monetary Policy & International Trade', focus: 'Repo rate, taxation, balance of payments, and exchange rates.', example: 'Higher interest rates cool inflation by raising borrowing costs.', activity: 'Evaluate how a central bank rate hike affects households and exporters.' },
      { title: 'Corporate Governance, Ethics & CSR', focus: 'King principles, audit independence, board duties, and stakeholder value.', example: 'Segregation of duties prevents fraud across ordering, receipt, and payment.', activity: 'Audit a short governance case scenario for control weaknesses.' },
      { title: 'Strategic Case Study & Exam Technique', focus: 'Timed data-response essays, financial calculations, and justification.', example: 'Quote exact figures before and after stating any trend or recommendation.', activity: 'Complete a timed mini-case combining ratios + policy recommendation.' },
    ],
  },
  humanities: {
    grade_1_3: [{ title: 'My Family, School & Community', focus: 'Understanding roles, maps of familiar places, and respect.', example: 'Draw a simple bird’s-eye map from home to school.', activity: 'Name 4 community helpers and how they support everyone.' }],
    grade_4_6: [{ title: 'Map Skills & Local History', focus: 'Compass directions, legends, timelines, and heritage stories.', example: 'Read N, S, E, W and locate landmarks using grid squares like B3.', activity: 'Build a 5-event timeline of your town or region.' }],
    grade_7_9: [
      { title: 'Mapwork, Scales & Grid References', focus: 'Compass bearings, latitude/longitude, distance, and contour lines.', example: 'Close contour lines show a steep slope; wide lines show a gentle slope.', activity: 'Measure distances and read 4-figure/6-figure grid references on a map.' },
      { title: 'Primary vs Secondary Historical Sources', focus: 'Provenance, author bias, date, and corroborating evidence.', example: 'A diary written on the day is primary; a later textbook is secondary.', activity: 'Compare 2 short accounts of the same event for agreement and bias.' },
      { title: 'Trade Routes, Exploration & Early Empires', focus: 'Regional trade networks, resources, and cultural exchange.', example: 'Trade connected coastal ports with inland mining and farming centres.', activity: 'Trace key commodities on an outline map of Southern Africa.' },
      { title: 'Weather, Climate & Vegetation Regions', focus: 'Difference between daily weather and 30-year climate averages.', example: 'Rainfall graphs show bars for mm and a line for temperature (°C).', activity: 'Interpret a climograph and describe the matching biome.' },
      { title: 'Industrialisation & Urban Growth', focus: 'Shift from rural farming to factories, railways, and cities.', example: 'Mining and rail expansion drove rapid urban settlement growth.', activity: 'List 3 positive changes and 3 challenges of rapid urbanisation.' },
      { title: 'Natural Resources & Sustainability', focus: 'Renewable vs non-renewable resources, water, and conservation.', example: 'Solar and wind replenish naturally; coal and oil are finite.', activity: 'Propose 3 water-saving actions suitable for a local school.' },
      { title: 'Conflict, Resistance & Democratic Transitions', focus: 'Cause-and-effect timelines and human rights movements.', example: 'Distinguish long-term structural causes from short-term triggers.', activity: 'Build a cause–event–consequence chart for one turning point.' },
      { title: 'Population Density & Migration', focus: 'Push vs pull factors shaping where people live and move.', example: 'Push: drought/job loss. Pull: education, safety, and work.', activity: 'Classify 8 migration reasons into push vs pull factors.' },
      { title: 'Structured History Essay Writing', focus: 'Line of argument, PEEL paragraphs, and source citation.', example: 'Open with a clear stance, prove with dated evidence, link back.', activity: 'Write 2 PEEL paragraphs answering a short source-based prompt.' },
      { title: 'GIS, Settlement & Year-End Synthesis', focus: 'Layered maps, land-use zones, and exam command words.', example: 'Describe asks what the map shows; explain asks why it happens there.', activity: 'Complete a timed map + source mini-assessment.' },
    ],
    grade_10_12: [
      { title: 'Source Reliability, Utility & Bias Analysis', focus: 'Testing origin, purpose, limitation, and corroboration across sources.', example: 'Never dismiss a source merely as "biased"—explain how its perspective reveals motive.', activity: 'Evaluate 2 primary excerpts using Origin, Purpose, Value, and Limitation.' },
      { title: 'Geomorphology & Fluvial Processes', focus: 'Drainage basins, river profiles, erosion, deposition, and slopes.', example: 'Upper course dominates vertical erosion; lower course dominates deposition.', activity: 'Sketch and label a graded vs ungraded longitudinal river profile.' },
      { title: 'Climatology, Pressure Cells & Synoptic Maps', focus: 'Mid-latitude/tropical cyclones, Berg winds, and microclimates.', example: 'In the Southern Hemisphere, air rotates clockwise around a low-pressure cell.', activity: 'Read isobars, wind barbs, and fronts on a synoptic weather chart.' },
      { title: 'Cold War Geopolitics & Global Shifts', focus: 'Ideology, proxy conflicts, decolonisation, and post-1990 order.', example: 'Link international tensions directly to regional diplomatic shifts.', activity: 'Compare two rival viewpoints on one Cold War crisis using source evidence.' },
      { title: 'African & SADC Liberation / Democracy', focus: 'Constitutionalism, reconciliation, civic institutions, and nation-building.', example: 'Trace continuity and change across political and economic institutions.', activity: 'Build a dated synthesis matrix covering 3 key democratic milestones.' },
      { title: 'Settlement Geography & Urban Models', focus: 'CBD, residential zones, informal settlements, and service equity.', example: 'Urban sprawl increases commute times and infrastructure cost per household.', activity: 'Evaluate 2 land-use planning solutions for an expanding city.' },
      { title: 'Economic Geography & Primary–Quaternary Sectors', focus: 'Agriculture, mining, industry, trade corridors, and informal economy.', example: 'Value-adding manufacturing captures more income than raw mineral export alone.', activity: 'Analyse GDP contribution by sector for one SADC economy.' },
      { title: 'GIS, Remote Sensing & Topographic Calculations', focus: 'Gradient, vertical exaggeration, cross-sections, buffering, and spatial layers.', example: 'Gradient = Vertical Interval (VI) ÷ Horizontal Equivalent (HE).', activity: 'Compute gradient and magnetic bearing between two trig beacons.' },
      { title: 'Historiography & Extended Essay Defence', focus: 'Weighing competing interpretations without cherry-picking evidence.', example: 'A high-band essay explicitly tests counter-evidence against its own thesis.', activity: 'Write a thesis + counter-argument + rebuttal section for an exam prompt.' },
      { title: 'Full Source + Mapwork Paper Practice', focus: 'Pacing source essays, short definitions, and map calculation units.', example: 'Show formula → substitution → answer with correct units every time.', activity: 'Sit a timed combined source-evaluation and map-calculation set.' },
    ],
  },
  ict_tech: {
    grade_1_3: [{ title: 'Safe Devices & Step-by-Step Instructions', focus: 'Parts of a device and giving clear ordered instructions.', example: 'Brush teeth: wet brush → add paste → scrub → rinse.', activity: 'Write 5 ordered steps for getting ready for school.' }],
    grade_4_6: [{ title: 'Digital Safety, Typing & Simple Design', focus: 'Strong passwords, safe browsing, and planning simple builds.', example: 'Never share passwords or home addresses with strangers online.', activity: 'Sketch a labelled plan for a recycled-materials bridge or holder.' }],
    grade_7_9: [
      { title: 'Design Process & Technical Sketching', focus: 'Investigate, Design, Make, Evaluate, Communicate (IDMEC).', example: 'Start every build with user need, constraints, and rough isometric sketches.', activity: 'Draw a labelled 2D/3D sketch of a desk organiser with dimensions.' },
      { title: 'Structures, Forces & Stability', focus: 'Triangulation, beams, tension, compression, and load paths.', example: 'Triangles resist deformation far better than unbraced rectangles.', activity: 'Identify 3 struts and 3 ties in a roof truss or bridge photo.' },
      { title: 'Mechanical Systems & Gears', focus: 'Levers (Class 1–3), pulleys, cams, and mechanical advantage.', example: 'MA = Load ÷ Effort; smaller driver gear turning larger gear increases torque.', activity: 'Calculate gear ratio and output speed for a 2-gear pair.' },
      { title: 'Electrical Circuits & Basic Components', focus: 'Switches, LEDs, resistors, polarity, and safe soldering/breadboarding.', example: 'LEDs require a series resistor to limit current and prevent burnout.', activity: 'Draw a schematic diagram controlling one lamp from two switches.' },
      { title: 'Hardware, Software & Operating Systems', focus: 'CPU, RAM, storage, input/output devices, and file hygiene.', example: 'RAM clears when powered off; SSD/HDD keeps files long term.', activity: 'Organise a folder hierarchy for 4 school subjects with clean naming.' },
      { title: 'Algorithms, Flowcharts & Logic', focus: 'Sequence, selection (IF/ELSE), loops, and clear pseudocode.', example: 'IF score >= 50 THEN print "Pass" ELSE print "Review".', activity: 'Draw a flowchart checking whether a number is even or odd.' },
      { title: 'Spreadsheets, Formulas & Charts', focus: 'SUM, AVERAGE, IF, cell references, and clean visual charts.', example: '=SUM(B2:B10) updates automatically whenever a cell changes.', activity: 'Build a simple marks or budget sheet with 3 live formulas.' },
      { title: 'Web Basics & Digital Citizenship', focus: 'How browsers request pages, source reliability, and privacy.', example: 'Check author, date, and HTTPS—not just search ranking.', activity: 'Verify one online claim using two independent primary sources.' },
      { title: 'Cybersecurity & Data Protection', focus: 'Phishing signs, passphrases, 2FA, and regular backups.', example: 'Urgent links asking for login codes are classic phishing traps.', activity: 'Inspect 3 sample messages and flag phishing clues.' },
      { title: 'Prototype Evaluation & Portfolio Check', focus: 'Testing builds against design specs and logging improvements.', example: 'Report both what worked well and what broke under test load.', activity: 'Write a 1-page evaluation scorecard for a term project.' },
    ],
    grade_10_12: [
      { title: 'Data Representation & Boolean Logic', focus: 'Binary, hexadecimal, ASCII/Unicode, logic gates, and truth tables.', example: '1011₂ = 8 + 0 + 2 + 1 = 11₁₀;  A AND (NOT B) truth table.', activity: 'Convert 6 decimal/binary/hex values and fill a 3-input truth table.' },
      { title: 'Computer Architecture & Systems Software', focus: 'Fetch-decode-execute cycle, cache, virtual memory, and OS scheduling.', example: 'Cache sits closest to CPU cores to reduce slow main-memory waits.', activity: 'Trace how an instruction moves through registers, ALU, and memory.' },
      { title: 'Structured Programming & Modularity', focus: 'Functions, parameters, return values, arrays, and defensive input checks.', example: 'Decompose tasks into single-purpose functions with clear contracts.', activity: 'Design pseudocode for a grade calculator validating 0–100 inputs.' },
      { title: 'Algorithms: Searching & Sorting', focus: 'Linear vs binary search, bubble/insertion/merge sort, and Big-O basics.', example: 'Binary search halves sorted data each step → O(log n).', activity: 'Hand-trace binary search on an 8-element sorted array.' },
      { title: 'Relational Databases & SQL', focus: 'Primary/foreign keys, normalisation (1NF–3NF), and SELECT/JOIN queries.', example: 'SELECT name FROM students WHERE grade = 12 ORDER BY name;', activity: 'Sketch a 2-table schema with FK link and write 3 SQL queries.' },
      { title: 'Networking, Protocols & Security', focus: 'LAN/WAN, IP/DNS/HTTP/TLS, firewalls, and encryption basics.', example: 'DNS translates domain names to IP addresses; TLS encrypts transit.', activity: 'Trace the path of a web request from browser to server and back.' },
      { title: 'Software Lifecycle & Testing', focus: 'Requirements, agile vs waterfall, unit tests, and edge-case debugging.', example: 'Always test boundary inputs: empty, minimum, maximum, and invalid.', activity: 'Write 6 test cases (normal, boundary, error) for a login form.' },
      { title: 'Data Ethics, AI Limits & Privacy Laws', focus: 'Bias in datasets, consent, transparency, and human accountability.', example: 'Biased historical training data reproduces skewed automated outputs.', activity: 'Assess privacy risks and mitigations for a school attendance app.' },
      { title: 'CAD / Systems Integration & Engineering Design', focus: 'Tolerances, ergonomics, lifecycle cost, and sustainability.', example: 'Factor repairability and recycled content into material choices.', activity: 'Produce a design trade-off matrix comparing 2 engineering options.' },
      { title: 'Practical Coding / System Case Exam Prep', focus: 'Tracing outputs, spotting logic bugs, and timed SQL/algorithm drills.', example: 'Maintain a neat trace table recording every variable on each loop pass.', activity: 'Trace a 10-line loop algorithm and fix 2 deliberate bugs.' },
    ],
  },
  arts: {
    grade_1_3: [{ title: 'Colours, Lines & Rhythm', focus: 'Primary colours, expressive lines, clapping beat, and movement.', example: 'Red + yellow makes orange; blue + yellow makes green.', activity: 'Create a simple pattern artwork and clap a 4-beat rhythm.' }],
    grade_4_6: [{ title: 'Elements of Visual & Performing Arts', focus: 'Tone, texture, space, melody, character voice, and stage directions.', example: 'Light vs dark shading gives a flat circle 3D spherical form.', activity: 'Sketch one everyday object showing light source and shadow.' }],
    grade_7_9: [
      { title: 'Line, Tone & Observational Drawing', focus: 'Proportion, cross-hatching, negative space, and light direction.', example: 'Squint to spot the 3 main values: highlight, mid-tone, shadow.', activity: 'Draw a 3-object still life focusing on value contrast.' },
      { title: 'Colour Theory & Composition', focus: 'Complementary schemes, rule of thirds, focal point, and balance.', example: 'Blue and orange sit opposite on the wheel for high contrast.', activity: 'Paint or collage a poster applying complementary contrast.' },
      { title: 'Music Notation, Pitch & Rhythm', focus: 'Treble clef, note values, time signatures, and syncopation.', example: 'In 4/4 time, four quarter-notes fill one complete bar.', activity: 'Notate and perform a 4-bar rhythmic ostinato.' },
      { title: 'Drama: Voice, Posture & Subtext', focus: 'Projection, breath control, pacing, and character objective.', example: 'Every scene asks: What does my character want right now?', activity: 'Rehearse 6 lines with 2 contrasting emotional intentions.' },
      { title: 'Dance, Space, Tempo & Choreography', focus: 'Levels, pathways, unison, canon, and safe warm-ups.', example: 'Varying fast/slow tempo and high/low levels adds visual drama.', activity: 'Plan a 16-count movement phrase combining 2 levels.' },
      { title: 'Southern African Art & Heritage', focus: 'Historical murals, beadwork, oral performance, and contemporary artists.', example: 'Patterns often encode community memory, identity, or storytelling.', activity: 'Write a short gallery note analysing one regional artwork.' },
      { title: 'Design & Mixed Media Studio', focus: 'Printmaking, typography, poster hierarchy, and sustainable materials.', example: 'Limit fonts and colours so the headline reads from 3 metres away.', activity: 'Design a community event poster balancing image and text.' },
      { title: 'Critique & Artist Statements', focus: 'Describing, analysing, interpreting, and evaluating art fairly.', example: 'Separate personal taste ("I like it") from formal analysis.', activity: 'Write a 100-word artist statement explaining one piece.' },
      { title: 'Collaborative Ensemble Performance', focus: 'Cueing, listening, timing, and audience engagement.', example: 'Strong ensembles react to each other, not only their own part.', activity: 'Run a peer rehearsal checklist tracking timing and clarity.' },
      { title: 'Portfolio Curation & Theory Review', focus: 'Selecting best process sketches and final works with reflection.', example: 'Show early drafts to make your creative growth visible.', activity: 'Arrange 4 studio pieces with titles, media, and 2-line notes.' },
    ],
    grade_10_12: [
      { title: 'Formal Analysis & Art Criticism', focus: 'Element/principle vocabulary, iconographic reading, and context.', example: 'Tie every visual claim (brushwork, scale, light) to thematic meaning.', activity: 'Write a timed comparative analysis of 2 artworks.' },
      { title: 'Modern & Contemporary African Art History', focus: 'Post-colonial aesthetics, social commentary, and exhibition context.', example: 'Explain how historical context shaped material and subject choices.', activity: 'Research 2 regional artists and contrast their chosen media.' },
      { title: 'Concept Development & Visual Journal', focus: 'Brainstorming, primary photo studies, experimentation, and iteration.', example: 'Document dead ends and pivots honestly inside the process journal.', activity: 'Produce 3 thumbnail composition tests for one theme.' },
      { title: 'Technical Mastery: Dry & Wet Media', focus: 'Layering, glazing, mark-making control, and surface preparation.', example: 'Build thin transparent layers rather than overworking one heavy coat.', activity: 'Create a mini media-study strip comparing 3 surface techniques.' },
      { title: 'Design Principles & Communication', focus: 'Grid systems, contrast, accessibility, and audience research.', example: 'Visual hierarchy guides the eye: headline → focal visual → body → action.', activity: 'Critique and redesign a cluttered informational flyer.' },
      { title: 'Performance Theory & Script Interpretation', focus: 'Blocking, dramaturgy, ensemble dynamics, and vocal nuance.', example: 'Annotate beats/turns in a script where power shifts between characters.', activity: 'Mark objectives and pauses on a 1-page monologue.' },
      { title: 'Music Harmony, Form & Listening', focus: 'Scales, intervals, triads, binary/ternary/rondo form, and timbre.', example: 'Cadences create musical punctuation (perfect V–I feels resolved).', activity: 'Identify chord qualities and form structure in a listening track.' },
      { title: 'Ethics, Copyright & Creative Industries', focus: 'Intellectual property, attribution, commissioning, and contracts.', example: 'Credit original creators and check licences before reusing samples.', activity: 'Draft a basic usage/commission checklist for a freelance piece.' },
      { title: 'Exhibition & Showcase Preparation', focus: 'Mounting, lighting, wall labels, flow, and audience Q&A.', example: 'Consistent spacing and eye-level hanging unify mixed works.', activity: 'Write wall labels and plan a 5-piece exhibition layout.' },
      { title: 'Practical Assessment & Written Exam Prep', focus: 'Balancing studio execution with timed historical essays.', example: 'Support every historical claim with named artist, work, and date.', activity: 'Outline a 25-mark thematic art history essay in 10 minutes.' },
    ],
  },
  life_skills: {
    grade_1_3: [{ title: 'Healthy Habits, Feelings & Safety', focus: 'Hygiene, naming emotions, sharing, and asking trusted adults for help.', example: 'Wash hands before eating; tell a trusted adult if something feels unsafe.', activity: 'Draw a feelings check-in chart with 4 calm-down strategies.' }],
    grade_4_6: [{ title: 'Personal Wellbeing, Respect & Study Routines', focus: 'Friendship boundaries, anti-bullying, teamwork, and daily homework habits.', example: 'Good listening means eyes on the speaker and waiting your turn.', activity: 'Write a 3-step afternoon routine covering homework, play, and sleep.' }],
    grade_7_9: [
      { title: 'Self-Concept, Values & Goal Setting', focus: 'SMART goals, strengths mapping, and building resilience.', example: 'SMART: Specific, Measurable, Achievable, Relevant, Time-bound.', activity: 'Turn one vague wish into a concrete 4-week SMART goal.' },
      { title: 'Effective Study & Memory Skills', focus: 'Active recall, spaced repetition, note synthesis, and focus blocks.', example: 'Closing the book and quizzing yourself beats highlighting twice over.', activity: 'Test a 25-minute focus sprint followed by a 5-minute recall check.' },
      { title: 'Constitutional Rights & Responsibilities', focus: 'Equality, dignity, freedom of expression, and civic duty.', example: 'Every right pairs with a responsibility to respect others’ rights.', activity: 'Link 4 everyday school rules to underlying human rights.' },
      { title: 'Physical Fitness, Nutrition & Sleep', focus: 'Aerobic movement, hydration, balanced meals, and rest for brain health.', example: 'Teens need roughly 8–10 hours of sleep for memory consolidation.', activity: 'Track sleep, water, and movement for 3 days and reflect.' },
      { title: 'Communication & Conflict Resolution', focus: '"I"-statements, active listening, and de-escalation.', example: '"I feel frustrated when interrupted" beats "You never listen!"', activity: 'Rewrite 3 blame statements into constructive I-statements.' },
      { title: 'Digital Wellbeing & Peer Pressure', focus: 'Handling cyberbullying, screen balance, and assertive refusal.', example: 'Practise short, firm refusals without apologising unnecessarily.', activity: 'Draft 3 assertive responses to realistic peer-pressure situations.' },
      { title: 'Substance Risk & Community Health', focus: 'Facts about health impacts, myths vs evidence, and support services.', example: 'Check verified public-health sources rather than social rumours.', activity: 'List 3 trusted local/school support channels.' },
      { title: 'Career Clusters & Subject Choices', focus: 'Matching personal interests and strengths to Grade 10–12 subjects.', example: 'Science/Engineering paths require Mathematics, not just Maths Lit.', activity: 'Research 2 careers and record the exact school subjects needed.' },
      { title: 'Environmental Stewardship & Service', focus: 'Waste reduction, local ecology, and active community projects.', example: 'Small local clean-ups or gardens build measurable civic impact.', activity: 'Plan one practical group service action for your neighbourhood.' },
      { title: 'Reflection Portfolio & Exam Readiness', focus: 'Stress management, breathing resets, and reviewing term goals.', example: 'Prepare materials the night before to lower test-morning stress.', activity: 'Evaluate progress against your Term 1 SMART goal.' },
    ],
    grade_10_12: [
      { title: 'Personal Mission, Values & Decision Ethics', focus: 'Clarifying priorities, integrity under pressure, and long-term planning.', example: 'Evaluate tough choices by checking long-term consequences and fairness.', activity: 'Write a concise personal values charter of 5 guiding principles.' },
      { title: 'Advanced Study Strategy & Exam Stamina', focus: 'Interleaved practice, past-paper error logs, and spaced calendars.', example: 'Log WHY each mark was lost: concept gap, reading slip, or pacing.', activity: 'Draft a 4-week balanced revision timetable across all subjects.' },
      { title: 'Democracy, Law & Human Rights', focus: 'Rule of law, separation of powers, accountability, and civic action.', example: 'Independent courts protect citizens equally against abuse of power.', activity: 'Analyse a civic case identifying which rights and institutions apply.' },
      { title: 'Media Literacy & Combating Disinformation', focus: 'Checking provenance, manipulation, deepfakes, and bias.', example: 'Verify date, original publisher, and corroboration before sharing.', activity: 'Fact-check 2 viral headlines using primary/independent records.' },
      { title: 'Career Pathways, CVs & Applications', focus: 'University/TVET/apprenticeship criteria, APS/points, and bursaries.', example: 'Keep CVs truthful, structured, error-free, and tailored to the role.', activity: 'Draft a 1-page CV and map 2 post-school admission requirements.' },
      { title: 'Workplace Readiness, Labour Rights & Ethics', focus: 'Contracts, fair labour practice, professionalism, and teamwork.', example: 'Always read termination, hours, and remuneration clauses before signing.', activity: 'Prepare strong STAR-format answers for 3 mock interview questions.' },
      { title: 'Financial Wellness & Adult Life Skills', focus: 'Tax basics, credit vs debt traps, interest rates, and emergency funds.', example: 'High-interest short-term debt compounds far faster than basic savings.', activity: 'Build a realistic post-school starter budget balancing income and savings.' },
      { title: 'Stress, Mental Health & Resilience', focus: 'Spotting burnout early, healthy coping routines, and seeking help.', example: 'Consistent sleep, movement, and trusted conversation buffer exam pressure.', activity: 'Design a practical exam-week wellbeing and pacing plan.' },
      { title: 'Social Responsibility & Community Impact', focus: 'Volunteering, leadership ethics, equity, and sustainable development.', example: 'Effective projects define clear need, partner input, and measurable outcomes.', activity: 'Outline a 3-step community initiative addressing one local issue.' },
      { title: 'Transition Readiness & Final Portfolio Review', focus: 'Compiling certificates, references, goals, and backup pathways.', example: 'Maintain Plan A and Plan B applications before deadlines close.', activity: 'Complete a post-school readiness checklist covering deadlines and documents.' },
    ],
  },
};

function getPhaseTopics(topicKey: TopicKey, phaseKey: SchoolPhaseKey): WeeklyTopicSpec[] {
  const byPhase = TOPICS_BY_KEY_AND_PHASE[topicKey];
  const exact = byPhase[phaseKey];
  if (exact && exact.length >= 10) return exact;
  // Fall back to closest complete 10-week syllabus for sparse lower-phase entries
  if (byPhase.grade_7_9.length >= 10) return byPhase.grade_7_9;
  if (byPhase.grade_4_6.length >= 10) return byPhase.grade_4_6;
  return byPhase.grade_10_12;
}

function formatPeriodBreakdown(weeklyMinutes: number): string {
  const hrs = Math.floor(weeklyMinutes / 60);
  const rem = weeklyMinutes % 60;
  const label = rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
  const periods = Math.max(2, Math.min(8, Math.round(weeklyMinutes / 50)));
  const perPeriod = Math.round(weeklyMinutes / periods);
  return `${label}/wk · ${periods} × ~${perPeriod}m class periods`;
}

function termAngleLabel(termIdx: number, gradeNum: number | null): string {
  const gTag = gradeNum !== null ? `Grade ${gradeNum}` : 'Phase';
  if (termIdx === 0) return `${gTag} Core Introduction`;
  if (termIdx === 1) return `${gTag} Guided Application & SBA`;
  if (termIdx === 2) return `${gTag} Deeper Analysis & Projects`;
  return `${gTag} Exam Synthesis & Mastery`;
}

export function buildTermWeeklyLessons(params: {
  trackId: string;
  termIdx: number; // 0..3
  termHours: number;
  annualHours: number;
  weeklyHours: number;
  weeksPerYear: number;
  disciplineName: string;
  category: string;
  phaseKey: SchoolPhaseKey;
  gradeNum: number | null;
  region: SadcCountryCurriculum;
  standard: SadcEducationStandard;
  progressionNote: string;
}): CloneLesson[] {
  const {
    trackId,
    termIdx,
    termHours,
    annualHours,
    weeklyHours,
    weeksPerYear,
    disciplineName,
    category,
    phaseKey,
    gradeNum,
    region,
    standard,
    progressionNote,
  } = params;

  const topicKey = detectTopicKey(disciplineName, category);
  const baseTopics = getPhaseTopics(topicKey, phaseKey);
  const termMinutes = Math.round(termHours * 60);
  const classesPerTerm = 10;
  const baseMin = Math.floor(termMinutes / classesPerTerm);
  const remainder = termMinutes - baseMin * classesPerTerm;
  const angle = termAngleLabel(termIdx, gradeNum);
  const shortFw = region.curriculumFramework.split('·')[0].trim();

  const termFocusDetail = [
    'Introduce core vocabulary, worked models, and foundational understanding.',
    'Apply concepts to multi-step exercises, local examples, and mid-year SBA tasks.',
    'Extend into comparative reasoning, investigations, and practical portfolio tasks.',
    `Consolidate for ${region.exitQualification} standards, mark-scheme accuracy, and timed exam pacing.`,
  ][termIdx];

  return Array.from({ length: classesPerTerm }, (_, wIdx) => {
    const weekNumber = termIdx * 10 + wIdx + 1;
    // Rotate cleanly through the 10 domain syllabus topics with term-specific progression depth
    const spec = baseTopics[(wIdx + termIdx * 2) % baseTopics.length];
    const durationMinutes = baseMin + (wIdx < remainder ? 1 : 0);
    const warmup = Math.max(5, Math.round(durationMinutes * 0.1));
    const teach = Math.round(durationMinutes * 0.35);
    const practice = Math.round(durationMinutes * 0.35);
    const wrap = Math.max(5, durationMinutes - warmup - teach - practice);

    const isRevisionWeek = wIdx === 9;
    const displayTitle = isRevisionWeek
      ? `Week ${weekNumber} · Term ${termIdx + 1} Consolidation & Check: ${spec.title}`
      : `Week ${weekNumber} · ${spec.title} (${angle})`;

    const countryReqSummary = `${region.name} · ${shortFw} (${region.examBody}) · ${standard.qualificationFramework} · ${standard.gradingScale} · ${standard.assessmentSplit.courseworkPct}% SBA / ${standard.assessmentSplit.examPct}% Exam`;
    const localLangHint = region.instructionLanguages.split('·')[0].trim();

    const quickCheckByTopic: Record<TopicKey, { question: string; options: string[]; correctIndex: number; explanation: string }> = {
      maths: {
        question: `In "${spec.title}", which step best proves your mathematical answer is reliable under ${region.name} (${shortFw}) marking rules?`,
        options: [
          'Show every step clearly, keep signs/units accurate, and verify by substituting or checking the inverse operation.',
          'Write only a guessed final number with no working shown.',
          'Skip reading whether the question asked for exact value or rounded decimal.',
          'Change units randomly without converting.',
        ],
        correctIndex: 0,
        explanation: `Under ${region.examBody} rubrics, method marks and accuracy checks (like inverse verification) protect your score.`,
      },
      math_lit: {
        question: `When solving a real-life "${spec.title}" problem for ${region.name}, what earns the full justification mark?`,
        options: [
          'Show the formula, calculate with correct local units/currency, and end with a clear decision sentence.',
          'List numbers with no labels or conclusion.',
          'Guess based on whichever option looks shortest.',
          'Ignore tariffs, taxes, or wastage percentages stated in the prompt.',
        ],
        correctIndex: 0,
        explanation: `Applied literacy rubrics reward accurate units plus an explicit concluding justification.`,
      },
      language: {
        question: `For "${spec.title}" (${localLangHint} / ${region.name} standard), how do you score in the Distinction band (${standard.assessmentSplit.distinctionMarkPct}%+)?`,
        options: [
          'Answer the exact prompt in clear own words, cite brief textual evidence, and edit grammar/punctuation carefully.',
          'Copy whole paragraphs verbatim from the passage.',
          'Ignore the word count and write off-topic.',
          'Use informal slang inside formal transactional writing.',
        ],
        correctIndex: 0,
        explanation: `Precision, own-words synthesis, evidence anchors, and correct register are key to ${standard.gradingScale}.`,
      },
      physical_sci: {
        question: `In a "${spec.title}" investigation or calculation aligned to ${shortFw}, what must always accompany a numerical answer?`,
        options: [
          'Correct SI units, declared direction/sign convention where relevant, and balanced/verified equations.',
          'A bare number with no unit or equation.',
          'Changing more than one independent variable in a fair test.',
          'Skipping the formula line completely.',
        ],
        correctIndex: 0,
        explanation: `${region.examBody} science marking strictly checks formula, substitution, SI units, and controlled variables.`,
      },
      life_sci: {
        question: `In "${spec.title}", which habit ensures reliable biological/scientific explanation marks under ${region.name}'s standard?`,
        options: [
          'State the exact biological structure/process, link cause to effect, and support trends with data from the diagram or table.',
          'Write vague phrases like "it helps the body" with no mechanism.',
          'Cross label lines haphazardly without using a ruler.',
          'Ignore units on graph axes.',
        ],
        correctIndex: 0,
        explanation: `High-band answers name the exact mechanism (e.g. enzyme, hormone, diffusion gradient) and cite data values.`,
      },
      commerce: {
        question: `For "${spec.title}" under ${region.name}'s commercial curriculum (${shortFw}), what keeps financial answers accurate?`,
        options: [
          'Balance debits and credits (or A = O + L), show working notes, and link ratios/decisions back to actual figures.',
          'Record transactions on one side of the ledger only.',
          'Mix up assets, liabilities, and expenses without checking totals.',
          'Give recommendations with zero reference to the financial data.',
        ],
        correctIndex: 0,
        explanation: `Accurate accounting classifications, double-entry balance, and figure-backed reasoning are essential.`,
      },
      humanities: {
        question: `When evaluating evidence during "${spec.title}" (${region.name} · ${shortFw}), what strengthens your answer most?`,
        options: [
          'Test origin, purpose, date, and corroborating sources before drawing a balanced, cited conclusion.',
          'Accept the first headline at face value without checking the source.',
          'Dismiss a source without explaining why its perspective matters.',
          'List unrelated dates with no link to the question.',
        ],
        correctIndex: 0,
        explanation: `Strong humanities responses weigh provenance, limits, and corroboration rather than repeating slogans.`,
      },
      ict_tech: {
        question: `When completing a "${spec.title}" task aligned to ${region.name} (${shortFw}), which step proves your solution works safely?`,
        options: [
          'Test normal, boundary, and error cases against the design specs and document what needs improvement.',
          'Assume the first draft works with zero testing or trace table.',
          'Ignore user safety, privacy, or constraints.',
          'Hardcode fake output instead of verifying the logic.',
        ],
        correctIndex: 0,
        explanation: `Iterative testing, verification traces, and clear constraint evaluation earn practical SBA and exam marks.`,
      },
      arts: {
        question: `In "${spec.title}", what separates a Distinction-level (${standard.assessmentSplit.distinctionMarkPct}%+) critique or studio piece under ${shortFw}?`,
        options: [
          'Documented creative process paired with formal analysis linking specific elements/techniques to meaning.',
          'Saying only "I like it because it looks nice."',
          'Submitting final work with zero planning sketches or reflection.',
          'Skipping cultural and historical context.',
        ],
        correctIndex: 0,
        explanation: `Studio craft plus formal evidence-based critique fulfils both practical and theory assessment criteria.`,
      },
      life_skills: {
        question: `In "${spec.title}" aligned to ${region.name}'s ${standard.qualificationFramework}, which action demonstrates real mastery?`,
        options: [
          'Apply the concept in a concrete, realistic personal or community plan backed by verified information.',
          'Memorise slogans without planning any real action.',
          'Ignore deadlines, rights, or responsibilities.',
          'Rely on unverified social rumours for health or career decisions.',
        ],
        correctIndex: 0,
        explanation: `Practical application, verified sources, and personal reflection anchor continuous assessment marks.`,
      },
    };

    const rawCheck = quickCheckByTopic[topicKey];
    const shift = (weekNumber + termIdx) % rawCheck.options.length;
    const rotatedOptions = rawCheck.options.map(
      (_, i) => rawCheck.options[(i + shift) % rawCheck.options.length]
    );
    const rotatedCorrect = (rawCheck.correctIndex - shift + rawCheck.options.length) % rawCheck.options.length;
    const rotatedCheck = {
      ...rawCheck,
      options: rotatedOptions,
      correctIndex: rotatedCorrect,
    };

    const interactiveSteps = [
      `Warm-up (${warmup}m): Recall 1 key term from Week ${Math.max(1, weekNumber - 1)} and read the learning objective.`,
      `Core Lesson (${teach}m): Study "${spec.title}" aligned to ${region.name} (${shortFw}).`,
      `Worked Example: Try solving it first, then reveal the model solution to check your method.`,
      `Class Activity (${practice}m): Complete the hands-on task in the response box below.`,
      `Exit Check & Homework (${wrap}m): Pass the instant Quick Check below and note your Week ${weekNumber} takeaway.`,
    ];

    return {
      id: `${trackId}_m${termIdx + 1}_w${weekNumber}`,
      weekNumber,
      classLabel: `Week ${weekNumber} · Class ${weekNumber}`,
      title: displayTitle,
      durationMinutes,
      periodsSummary: `${formatPeriodBreakdown(durationMinutes)} (Warm-up ${warmup}m · Teaching ${teach}m · Practice ${practice}m · Wrap/Check ${wrap}m)`,
      countryRequirement: countryReqSummary,
      countryCode: region.code,
      interactiveSteps,
      quickCheck: rotatedCheck,
      objective: isRevisionWeek
        ? `Consolidate Term ${termIdx + 1} mastery in ${disciplineName}, verify weak areas from Weeks ${termIdx * 10 + 1}–${termIdx * 10 + 9}, and complete the Term ${termIdx + 1} assessment check.`
        : `${spec.focus} (${termFocusDetail})`,
      keyPoints: [
        `Lesson focus: ${spec.focus}`,
        `Term ${termIdx + 1} progression (${angle}): ${termFocusDetail}`,
        `Country requirement (${region.name}): ${shortFw} · ${annualHours}h/yr total · ${weeklyHours}h/wk across ${weeksPerYear} weeks.`,
        `Language & exit context: ${localLangHint} → ${region.exitQualification}.`,
        progressionNote,
        `Assessment link: ${standard.assessmentSplit.courseworkPct}% SBA coursework · ${standard.assessmentSplit.examPct}% exam (Pass ${standard.assessmentSplit.passMarkPct}% · Distinction ${standard.assessmentSplit.distinctionMarkPct}%).`,
      ],
      workedExample: `Worked Example — ${spec.title}: ${spec.example}`,
      classActivity: isRevisionWeek
        ? `Term ${termIdx + 1} Class Review: Complete 10 mixed recall questions covering Weeks ${termIdx * 10 + 1}–${termIdx * 10 + 9}, then log 2 corrections. ${spec.activity}`
        : `Class Activity: ${spec.activity}`,
      homeworkTask: isRevisionWeek
        ? `Sit the Term ${termIdx + 1} Test in the Tests tab and write a 3-bullet reflection on what improved and what still needs practice.`
        : `Homework & Active Recall: Summarise "${spec.title}" from memory in 3–5 lines, redo the worked example without peeking, and prepare 1 question for Week ${Math.min(40, weekNumber + 1)}.`,
      summary: `Week ${weekNumber} builds ${disciplineName} mastery step by step inside Term ${termIdx + 1} of the ${annualHours}h ${region.name} yearly plan (${standard.gradingScale}).`,
      readingRef: `${region.name} ${gradeNum !== null ? `Grade ${gradeNum}` : ''} ${disciplineName} · ${shortFw} · Week ${weekNumber} of ${weeksPerYear}`,
    };
  });
}
