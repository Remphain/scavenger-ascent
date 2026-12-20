export const BUSINESS_RETAIL_STORAGE_KEY = 'scav_business_retail_v1';

export type BusinessSector =
  | 'retail'
  | 'ecom'
  | 'hospitality'
  | 'services'
  | 'wholesale'
  | 'manufacturing'
  | 'public'
  | 'other';

export type BusinessSize = 'micro' | 'small' | 'medium' | 'large';

export type MeasurementPeriod = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';

export type BusinessFocusKey =
  | 'profit'
  | 'growth'
  | 'cash'
  | 'customer'
  | 'stock'
  | 'staff'
  | 'competition'
  | 'supply';

export interface BusinessProfile {
  name: string;
  sector: BusinessSector;
  size: BusinessSize;
  country: string;
  currency: string;
  period: MeasurementPeriod;
}

export interface RetailPeriodInput {
  periodLabel: string;
  sales: number | null;
  transactions: number | null;
  units: number | null;
  visits: number | null;
  grossProfit: number | null;
  cogs: number | null;
  stockValue: number | null;
  operatingCosts: number | null;
  shrinkage: number | null;
  notes: string;
}

export interface RetailPeriodRecord extends RetailPeriodInput {
  id: string;
  savedAt: string;
  periodType: MeasurementPeriod;
}

export interface RetailComputedMetrics {
  effectiveGrossProfit: number | null;
  grossMarginPct: number | null;
  atv: number | null;
  upt: number | null;
  conversionPct: number | null;
  inventoryTurnover: number | null;
  daysOfStock: number | null;
  operatingExpenseRatioPct: number | null;
  operatingProfit: number | null;
  operatingMarginPct: number | null;
  shrinkagePct: number | null;
  missingFields: string[];
}

export interface DiagnosisStepSpec {
  key: 'decision' | 'scope' | 'outcome' | 'evidence' | 'gaps' | 'causes' | 'test' | 'review';
  title: string;
  prompt: string;
  example: string;
}

export interface BusinessDiagnosisState {
  step: number;
  answers: Partial<Record<DiagnosisStepSpec['key'], string>>;
  completed: boolean;
  updatedAt?: string;
}

export interface BusinessBenchmark {
  id: string;
  metric: string;
  value: string;
  sourceAndDate: string;
  comparability: string;
  createdAt: string;
}

export interface BusinessAction {
  id: string;
  action: string;
  measure: string;
  baseline: number;
  target: number;
  result: number | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AltExplanationCheck {
  checked: boolean;
  note: string;
}

export interface BusinessPlanState {
  model: Exclude<BusinessSector, 'public'>;
  focus: BusinessFocusKey;
  adoptedMeasures: string[];
  altChecks: Record<string, AltExplanationCheck>;
  benchmarks: BusinessBenchmark[];
  actions: BusinessAction[];
}

export interface BusinessRetailState {
  version: 1;
  profile: BusinessProfile;
  draft: RetailPeriodInput;
  records: RetailPeriodRecord[];
  diagnosis: BusinessDiagnosisState;
  plan: BusinessPlanState;
  methodologyChecked: number[];
  updatedAt: string;
}

export const SECTOR_OPTIONS: Array<{ value: BusinessSector; label: string }> = [
  { value: 'retail', label: 'Physical Retail' },
  { value: 'ecom', label: 'Online / E-Commerce' },
  { value: 'hospitality', label: 'Hospitality' },
  { value: 'services', label: 'Services' },
  { value: 'wholesale', label: 'Wholesale / Distribution' },
  { value: 'manufacturing', label: 'Manufacturing' },
  { value: 'public', label: 'Public / Non-Profit' },
  { value: 'other', label: 'Other' },
];

export const MODEL_OPTIONS: Array<{ value: Exclude<BusinessSector, 'public'>; label: string }> = [
  { value: 'retail', label: 'Physical retail' },
  { value: 'ecom', label: 'Online / e-commerce' },
  { value: 'hospitality', label: 'Hospitality' },
  { value: 'services', label: 'Services' },
  { value: 'wholesale', label: 'Wholesale / distribution' },
  { value: 'manufacturing', label: 'Manufacturing' },
  { value: 'other', label: 'Other' },
];

export const FOCUS_OPTIONS: Array<{ value: BusinessFocusKey; label: string }> = [
  { value: 'profit', label: 'Why is profit or margin changing?' },
  { value: 'growth', label: 'Why are sales rising or falling?' },
  { value: 'cash', label: 'Is cash flow healthy?' },
  { value: 'customer', label: 'How are customers experiencing us?' },
  { value: 'stock', label: 'Is stock working for us?' },
  { value: 'staff', label: 'Are staffing and productivity right?' },
  { value: 'competition', label: 'How are competitors and the market affecting us?' },
  { value: 'supply', label: 'How resilient is our supply chain?' },
];

export const DIAGNOSIS_STEPS: DiagnosisStepSpec[] = [
  {
    key: 'decision',
    title: 'Define the decision',
    prompt: 'What does the business need to understand or decide?',
    example: 'Example: Why are sales rising while gross margin is falling?',
  },
  {
    key: 'scope',
    title: 'Set the scope',
    prompt: 'Which business, department, location and period are included?',
    example: 'Example: One store, footwear department, last three complete months.',
  },
  {
    key: 'outcome',
    title: 'State the desired outcome',
    prompt: 'What would a successful result look like?',
    example: 'Example: Improve gross margin without reducing customer service.',
  },
  {
    key: 'evidence',
    title: 'List available evidence',
    prompt: 'What records can be checked? Name sources, not assumptions.',
    example: 'Example: POS exports, stock reports, roster, customer feedback.',
  },
  {
    key: 'gaps',
    title: 'Identify missing measures',
    prompt: 'What important information is not currently recorded?',
    example: 'Example: Store visits, size availability, conversion by category.',
  },
  {
    key: 'causes',
    title: 'Consider explanations',
    prompt: 'List plausible causes and at least one alternative explanation.',
    example: 'Example: Discounting, product mix, supplier cost changes, seasonality.',
  },
  {
    key: 'test',
    title: 'Choose a test',
    prompt: 'What measurable change could test the leading explanation?',
    example: 'Example: Compare full-price sell-through by category across matched periods.',
  },
  {
    key: 'review',
    title: 'Set review conditions',
    prompt: 'When will results be reviewed, and what would disprove the explanation?',
    example: 'Example: Review after four weeks; reject if margin shifts without the proposed intervention.',
  },
];

export interface MeasureSpec {
  name: string;
  why: string;
  dataNeeded: string;
}

export const MEASURES_BY_FOCUS: Record<BusinessFocusKey, MeasureSpec[]> = {
  profit: [
    { name: 'Gross margin %', why: 'Shows whether pricing and cost of goods hold', dataNeeded: 'Sales and cost of sales by period' },
    { name: 'Margin by category', why: 'Margin hidden inside an average', dataNeeded: 'Sales and cost by category' },
    { name: 'Discount / markdown share of sales', why: 'Promotions can lift sales while eroding margin', dataNeeded: 'Promotion and markdown records' },
    { name: 'Shrinkage %', why: 'Theft, damage and error losses', dataNeeded: 'Stock counts vs system' },
    { name: 'Operating expense ratio', why: 'Cost control relative to sales', dataNeeded: 'Expense ledger' },
  ],
  growth: [
    { name: 'Revenue growth, same period prior year', why: 'Removes seasonality', dataNeeded: 'Two years of sales' },
    { name: 'Transactions and average basket', why: 'Splits growth into traffic vs spend', dataNeeded: 'Till or order data' },
    { name: 'Units per transaction', why: 'Cross-selling effectiveness', dataNeeded: 'Line-item sales' },
    { name: 'Conversion rate', why: 'Visitors who buy', dataNeeded: 'Footfall or web traffic counts' },
    { name: 'New vs repeat customers', why: 'Acquisition vs loyalty', dataNeeded: 'Customer identifiers or loyalty data' },
  ],
  cash: [
    { name: 'Operating cash flow', why: 'Profit is not cash', dataNeeded: 'Bank and cash records' },
    { name: 'Days of stock held', why: 'Cash tied up in inventory', dataNeeded: 'Stock value and cost of sales' },
    { name: 'Days to collect / pay', why: 'Timing gap between buying and receiving cash', dataNeeded: 'Receivables and payables' },
    { name: 'Cash runway', why: 'Months of costs covered', dataNeeded: 'Cash balance and monthly outflow' },
  ],
  customer: [
    { name: 'Repeat purchase rate', why: 'Loyalty', dataNeeded: 'Customer purchase history' },
    { name: 'Complaint and return rate', why: 'Quality and expectation gaps', dataNeeded: 'Complaint and returns log' },
    { name: 'Net promoter or satisfaction score', why: 'Customer sentiment (note the survey method)', dataNeeded: 'Survey responses' },
    { name: 'Conversion by channel', why: 'Where customers are lost', dataNeeded: 'Channel funnel data' },
  ],
  stock: [
    { name: 'Stock availability (in-stock rate)', why: 'Lost sales from empty shelves', dataNeeded: 'Stock-outs by item' },
    { name: 'Sell-through rate', why: 'How fast stock moves', dataNeeded: 'Opening stock, receipts, sales' },
    { name: 'Stock accuracy', why: 'Reliability of system counts', dataNeeded: 'Cycle counts' },
    { name: 'Aged stock share', why: 'Capital locked in slow lines', dataNeeded: 'Stock by receipt date' },
  ],
  staff: [
    { name: 'Sales per labour hour', why: 'Productivity', dataNeeded: 'Rosters and sales by hour' },
    { name: 'Staff turnover', why: 'Stability and training cost', dataNeeded: 'HR records' },
    { name: 'Absenteeism', why: 'Morale and cover problems', dataNeeded: 'Attendance records' },
    { name: 'Labour cost as % of sales', why: 'Affordability of the roster', dataNeeded: 'Payroll and sales' },
  ],
  competition: [
    { name: 'Price comparison on a fixed basket', why: 'Relative price position', dataNeeded: 'Dated competitor price checks' },
    { name: 'Share of local market (if measurable)', why: 'Direction of travel', dataNeeded: 'Market data with source' },
    { name: 'Competitor openings, closures and promotions', why: 'External shocks', dataNeeded: 'Dated observations' },
  ],
  supply: [
    { name: 'Supplier on-time-in-full rate', why: 'Reliability', dataNeeded: 'Purchase orders vs receipts' },
    { name: 'Lead time and its variability', why: 'Buffer stock needs', dataNeeded: 'Order and receipt dates' },
    { name: 'Supplier concentration', why: 'Single-source exposure', dataNeeded: 'Spend by supplier' },
    { name: 'Landed cost trend', why: 'Hidden cost movements', dataNeeded: 'Invoices, freight, duties' },
  ],
};

export const MEASURES_BY_MODEL: Record<Exclude<BusinessSector, 'public'>, MeasureSpec[]> = {
  retail: [
    { name: 'Average transaction value (ATV)', why: 'Basket spend per paying customer', dataNeeded: 'Revenue and transaction count' },
    { name: 'Footfall conversion rate', why: 'Share of visitors who purchase', dataNeeded: 'Door counts and till transactions' },
    { name: 'Sales per square metre', why: 'Space productivity by floor or category', dataNeeded: 'Net sales and trading area' },
  ],
  ecom: [
    { name: 'Cart abandonment rate', why: 'Where buyers drop out', dataNeeded: 'Web analytics' },
    { name: 'Return rate', why: 'Fit, quality or description issues', dataNeeded: 'Returns data' },
    { name: 'Cost to acquire a customer', why: 'Marketing efficiency', dataNeeded: 'Ad spend and new customers' },
  ],
  hospitality: [
    { name: 'Spend per cover', why: 'Pricing and upsell', dataNeeded: 'Till data' },
    { name: 'Table turn / covers per hour', why: 'Capacity use', dataNeeded: 'Bookings and tills' },
  ],
  services: [
    { name: 'Utilisation rate', why: 'Paid hours vs available hours', dataNeeded: 'Time records' },
    { name: 'Realisation rate', why: 'Billed vs worked value', dataNeeded: 'Billing and time' },
  ],
  wholesale: [
    { name: 'Fill rate', why: 'Orders filled completely', dataNeeded: 'Orders and shipments' },
    { name: 'Customer concentration', why: 'Dependence on few buyers', dataNeeded: 'Sales by customer' },
  ],
  manufacturing: [
    { name: 'Yield / scrap rate', why: 'Waste', dataNeeded: 'Production records' },
    { name: 'Overall equipment effectiveness', why: 'Machine productivity', dataNeeded: 'Machine logs' },
  ],
  other: [],
};

export const ALTERNATIVE_EXPLANATIONS: Record<BusinessFocusKey, string[]> = {
  profit: [
    'Sales mix shifted to lower-margin lines',
    'Supplier or freight costs rose',
    'More discounting or promotion',
    'Shrinkage or write-offs increased',
    'Accounting or measurement change',
  ],
  growth: [
    'Price changes rather than volume',
    'Seasonality or calendar effects',
    'A one-off event or promotion',
    'Opening or closing of a competitor',
    'Changed counting method',
  ],
  cash: [
    'Timing of large payments or receipts',
    'Stock build-up',
    'Seasonal pattern',
    'Changes in supplier terms',
  ],
  customer: [
    'Change in who is surveyed',
    'Product or stock problem',
    'Staffing level',
    'Competitor action',
  ],
  stock: [
    'Forecast error',
    'Supplier delay',
    'Promotion not communicated to buyers',
    'Count or system error',
  ],
  staff: [
    'Roster design',
    'Seasonal volume',
    'Wage or market change',
    'Management changes',
  ],
  competition: [
    'Local economy',
    'Own pricing change',
    'Product range change',
  ],
  supply: [
    'Single event disruption',
    'Order-quantity changes',
    'Transport constraints',
  ],
};

export const SCORECARD_DOMAINS: Array<{ domain: string; measures: string }> = [
  { domain: 'Customer', measures: 'Conversion, repeat purchase, complaints, retention' },
  { domain: 'Stock', measures: 'Availability, sell-through, stock accuracy, ageing' },
  { domain: 'People', measures: 'Training, turnover, absenteeism, workload' },
  { domain: 'Operations', measures: 'Queue time, replenishment time, fulfilment accuracy' },
  { domain: 'Merchandising', measures: 'Visibility, category mix, promotion performance' },
  { domain: 'External', measures: 'Competitors, demand, inflation, regulation, supply risk' },
];

export const METHODOLOGY_STEPS: string[] = [
  'Define the decision and intended outcome.',
  'Map stakeholders, processes and operating context.',
  'Choose a balanced mix of financial, customer, operational, people, learning and external indicators.',
  'Specify each metric: definition, formula, unit, source, owner, frequency and limitations.',
  'Check data completeness, consistency, bias and comparability.',
  'Set baselines and realistic targets; document the basis for benchmarks.',
  'Separate leading indicators from lagging outcomes.',
  'Review unintended effects and incentives created by the measures.',
  'Test interventions and evaluate results against a comparison or baseline where feasible.',
  'Revise the scorecard when the strategy or operating environment changes.',
];

export function periodDays(period: MeasurementPeriod): number {
  switch (period) {
    case 'daily':
      return 1;
    case 'weekly':
      return 7;
    case 'monthly':
      return 30;
    case 'quarterly':
      return 91;
    case 'annual':
      return 365;
  }
}

export function currentMonthLabel(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function createEmptyDraft(periodLabel?: string): RetailPeriodInput {
  return {
    periodLabel: periodLabel || currentMonthLabel(),
    sales: null,
    transactions: null,
    units: null,
    visits: null,
    grossProfit: null,
    cogs: null,
    stockValue: null,
    operatingCosts: null,
    shrinkage: null,
    notes: '',
  };
}

export function createDefaultBusinessState(): BusinessRetailState {
  return {
    version: 1,
    profile: {
      name: '',
      sector: 'retail',
      size: 'small',
      country: 'South Africa',
      currency: 'ZAR',
      period: 'monthly',
    },
    draft: createEmptyDraft(),
    records: [],
    diagnosis: {
      step: 0,
      answers: {},
      completed: false,
    },
    plan: {
      model: 'retail',
      focus: 'profit',
      adoptedMeasures: [],
      altChecks: {},
      benchmarks: [],
      actions: [],
    },
    methodologyChecked: [],
    updatedAt: new Date().toISOString(),
  };
}

export function makeId(prefix = 'biz'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function loadBusinessState(): BusinessRetailState {
  const base = createDefaultBusinessState();
  try {
    const raw = localStorage.getItem(BUSINESS_RETAIL_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      draft: { ...base.draft, ...(parsed.draft || {}) },
      records: Array.isArray(parsed.records) ? parsed.records : [],
      diagnosis: {
        ...base.diagnosis,
        ...(parsed.diagnosis || {}),
        answers: parsed.diagnosis?.answers && typeof parsed.diagnosis.answers === 'object'
          ? parsed.diagnosis.answers
          : {},
      },
      plan: {
        ...base.plan,
        ...(parsed.plan || {}),
        adoptedMeasures: Array.isArray(parsed.plan?.adoptedMeasures) ? parsed.plan.adoptedMeasures : [],
        altChecks: parsed.plan?.altChecks && typeof parsed.plan.altChecks === 'object' ? parsed.plan.altChecks : {},
        benchmarks: Array.isArray(parsed.plan?.benchmarks) ? parsed.plan.benchmarks : [],
        actions: Array.isArray(parsed.plan?.actions) ? parsed.plan.actions : [],
      },
      methodologyChecked: Array.isArray(parsed.methodologyChecked) ? parsed.methodologyChecked : [],
    };
  } catch {
    return base;
  }
}

export function saveBusinessState(state: BusinessRetailState): void {
  try {
    const payload: BusinessRetailState = {
      ...state,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(BUSINESS_RETAIL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function isPos(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function isNum(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

export function computeRetailMetrics(
  input: RetailPeriodInput,
  periodType: MeasurementPeriod = 'monthly'
): RetailComputedMetrics {
  const missingFields: string[] = [];
  const sales = isNum(input.sales) ? input.sales : null;
  const transactions = isNum(input.transactions) ? input.transactions : null;
  const units = isNum(input.units) ? input.units : null;
  const visits = isNum(input.visits) ? input.visits : null;
  const cogs = isNum(input.cogs) ? input.cogs : null;
  const stockValue = isNum(input.stockValue) ? input.stockValue : null;
  const operatingCosts = isNum(input.operatingCosts) ? input.operatingCosts : null;
  const shrinkage = isNum(input.shrinkage) ? input.shrinkage : null;

  // Derive gross profit from sales - COGS only if gross profit wasn't explicitly entered
  const effectiveGrossProfit = isNum(input.grossProfit)
    ? input.grossProfit
    : sales !== null && cogs !== null
      ? Math.round((sales - cogs) * 100) / 100
      : null;

  if (sales === null) missingFields.push('Revenue / Sales');
  if (transactions === null) missingFields.push('Transactions');
  if (effectiveGrossProfit === null) missingFields.push('Gross profit (or COGS)');
  if (visits === null) missingFields.push('Store visits / Footfall');
  if (stockValue === null || cogs === null) missingFields.push('COGS & Avg. inventory');

  const grossMarginPct =
    isPos(sales) && effectiveGrossProfit !== null
      ? (effectiveGrossProfit / sales) * 100
      : null;

  const atv = isPos(transactions) && sales !== null ? sales / transactions : null;
  const upt = isPos(transactions) && units !== null ? units / transactions : null;
  const conversionPct =
    isPos(visits) && transactions !== null ? (transactions / visits) * 100 : null;

  const inventoryTurnover =
    isPos(stockValue) && cogs !== null ? cogs / stockValue : null;
  const days = periodDays(periodType);
  const daysOfStock =
    inventoryTurnover !== null && inventoryTurnover > 0
      ? days / inventoryTurnover
      : null;

  const operatingExpenseRatioPct =
    isPos(sales) && operatingCosts !== null ? (operatingCosts / sales) * 100 : null;
  const operatingProfit =
    effectiveGrossProfit !== null && operatingCosts !== null
      ? effectiveGrossProfit - operatingCosts
      : null;
  const operatingMarginPct =
    isPos(sales) && operatingProfit !== null ? (operatingProfit / sales) * 100 : null;
  const shrinkagePct =
    isPos(sales) && shrinkage !== null ? (shrinkage / sales) * 100 : null;

  return {
    effectiveGrossProfit,
    grossMarginPct,
    atv,
    upt,
    conversionPct,
    inventoryTurnover,
    daysOfStock,
    operatingExpenseRatioPct,
    operatingProfit,
    operatingMarginPct,
    shrinkagePct,
    missingFields,
  };
}

export interface MetricDelta {
  current: number | null;
  previous: number | null;
  delta: number | null;
  pctChange: number | null;
}

function calcDelta(current: number | null, previous: number | null): MetricDelta {
  if (current === null || previous === null) {
    return { current, previous, delta: null, pctChange: null };
  }
  const delta = current - previous;
  const pctChange = previous !== 0 ? (delta / Math.abs(previous)) * 100 : null;
  return { current, previous, delta, pctChange };
}

export function compareRetailPeriods(
  current: RetailPeriodRecord,
  previous: RetailPeriodRecord
) {
  const cm = computeRetailMetrics(current, current.periodType);
  const pm = computeRetailMetrics(previous, previous.periodType);
  return {
    sales: calcDelta(current.sales, previous.sales),
    atv: calcDelta(cm.atv, pm.atv),
    grossMarginPct: calcDelta(cm.grossMarginPct, pm.grossMarginPct),
    conversionPct: calcDelta(cm.conversionPct, pm.conversionPct),
    inventoryTurnover: calcDelta(cm.inventoryTurnover, pm.inventoryTurnover),
    operatingMarginPct: calcDelta(cm.operatingMarginPct, pm.operatingMarginPct),
    shrinkagePct: calcDelta(cm.shrinkagePct, pm.shrinkagePct),
  };
}

export function evaluateActionProgress(action: BusinessAction): {
  change: number;
  pctFromBaseline: number | null;
  pctToTarget: number | null;
} | null {
  if (action.result === null || !Number.isFinite(action.result)) return null;
  const change = action.result - action.baseline;
  const pctFromBaseline =
    action.baseline !== 0 ? (change / Math.abs(action.baseline)) * 100 : null;
  const span = action.target - action.baseline;
  const pctToTarget = Math.abs(span) > 0 ? (change / span) * 100 : null;
  return { change, pctFromBaseline, pctToTarget };
}

export function recordsToCsv(records: RetailPeriodRecord[], currency: string): string {
  const header = [
    'Period',
    'PeriodType',
    `Revenue(${currency})`,
    'Transactions',
    'Units',
    'Visits',
    `GrossProfit(${currency})`,
    `COGS(${currency})`,
    `AvgStock(${currency})`,
    `OperatingCosts(${currency})`,
    `Shrinkage(${currency})`,
    'ATV',
    'UPT',
    'GrossMarginPct',
    'ConversionPct',
    'InventoryTurnover',
    'DaysOfStock',
    'OpExRatioPct',
    'OperatingMarginPct',
    'Notes',
  ];
  const escCsv = (val: unknown) => {
    const s = String(val ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const fmt = (n: number | null, d = 2) => (n === null ? '' : n.toFixed(d));
  const rows = records.map((r) => {
    const m = computeRetailMetrics(r, r.periodType);
    return [
      r.periodLabel,
      r.periodType,
      r.sales ?? '',
      r.transactions ?? '',
      r.units ?? '',
      r.visits ?? '',
      m.effectiveGrossProfit ?? '',
      r.cogs ?? '',
      r.stockValue ?? '',
      r.operatingCosts ?? '',
      r.shrinkage ?? '',
      fmt(m.atv),
      fmt(m.upt),
      fmt(m.grossMarginPct, 1),
      fmt(m.conversionPct, 1),
      fmt(m.inventoryTurnover),
      fmt(m.daysOfStock, 1),
      fmt(m.operatingExpenseRatioPct, 1),
      fmt(m.operatingMarginPct, 1),
      r.notes || '',
    ].map(escCsv).join(',');
  });
  return [header.map(escCsv).join(','), ...rows].join('\n');
}

export function formatDiagnosisMarkdown(state: BusinessRetailState): string {
  const p = state.profile;
  const lines = [
    `# Business & Retail Diagnosis — ${p.name || 'Unnamed business'}`,
    `- **Sector:** ${p.sector} (${p.size}) · **Country:** ${p.country || 'Not set'} · **Currency:** ${p.currency}`,
    `- **Measurement period:** ${p.period}`,
    `- **Completed:** ${state.diagnosis.completed ? 'Yes' : `Step ${state.diagnosis.step + 1} of ${DIAGNOSIS_STEPS.length}`}`,
    '',
  ];
  DIAGNOSIS_STEPS.forEach((step, idx) => {
    const ans = (state.diagnosis.answers[step.key] || '').trim();
    lines.push(`## ${idx + 1}. ${step.title}`);
    lines.push(ans || '_Not recorded yet._');
    lines.push('');
  });
  return lines.join('\n');
}
