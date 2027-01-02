import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HandCoins,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  INFORMAL_ENTRY_TYPE_LABELS,
  INFORMAL_HUSTLE_PRESETS,
  computeInformalLedgerTotals,
  informalLedgerToCsv,
  makeId,
  type InformalCashEntry,
  type InformalDebtorRecord,
  type InformalEntryType,
  type InformalHustleLine,
} from '../lib/businessRetailEngine.ts';

export interface InformalHustleLedgerProps {
  currency: string;
  hustles: InformalHustleLine[];
  entries: InformalCashEntry[];
  debtors: InformalDebtorRecord[];
  onUpdateHustles: (next: InformalHustleLine[], toast?: string) => void;
  onUpdateEntries: (next: InformalCashEntry[], toast?: string) => void;
  onUpdateDebtors: (next: InformalDebtorRecord[], toast?: string) => void;
  onNotify?: (kind: 'ok' | 'warn' | 'err', text: string) => void;
  onRecordAuditNote?: (note: string) => void;
}

const CATEGORY_LABELS: Record<InformalHustleLine['category'], string> = {
  beauty_hair: 'Hair & Beauty',
  perfume_goods: 'Perfumes / Cosmetics',
  lending: 'Small Loans / Lending',
  transport: 'Transport / Deliveries',
  food_spaza: 'Snacks / Spaza',
  clothing: 'Clothes / Sneakers',
  services: 'Airtime / Services',
  other: 'Other Hustle',
};

const ENTRY_SIGN: Record<InformalEntryType, 1 | -1 | 0> = {
  sale_in: 1,
  loan_repaid: 1,
  restock_out: -1,
  expense_out: -1,
  loan_given: -1,
  personal_draw: -1,
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function fmtMoney(amount: number, cur: string): string {
  const abs = Math.abs(amount).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${cur} ${abs}` : `${cur} ${abs}`;
}

function downloadCsvFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const InformalHustleLedger: React.FC<InformalHustleLedgerProps> = ({
  currency,
  hustles,
  entries,
  debtors,
  onUpdateHustles,
  onUpdateEntries,
  onUpdateDebtors,
  onNotify,
  onRecordAuditNote,
}) => {
  const cur = currency || 'ZAR';
  const today = todayIso();

  // Custom hustle form
  const [newHustleName, setNewHustleName] = useState('');
  const [newHustleCategory, setNewHustleCategory] = useState<InformalHustleLine['category']>('other');

  // Quick cash entry form
  const [entryDate, setEntryDate] = useState(today);
  const [entryHustleId, setEntryHustleId] = useState('');
  const [entryType, setEntryType] = useState<InformalEntryType>('sale_in');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryCustomer, setEntryCustomer] = useState('');
  const [entryNote, setEntryNote] = useState('');

  // Debtor / credit book form
  const [debName, setDebName] = useState('');
  const [debHustleId, setDebHustleId] = useState('');
  const [debKind, setDebKind] = useState<'credit_sale' | 'loan'>('credit_sale');
  const [debPrincipal, setDebPrincipal] = useState('');
  const [debExpected, setDebExpected] = useState('');
  const [debDueDate, setDebDueDate] = useState('');
  const [debContact, setDebContact] = useState('');
  const [debNote, setDebNote] = useState('');
  const [autoLogLoanOut, setAutoLogLoanOut] = useState(true);

  // Per-debtor repayment input state
  const [repayDrafts, setRepayDrafts] = useState<Record<string, string>>({});
  const [showPaidDebtors, setShowPaidDebtors] = useState(false);

  // Cash book filter
  const [filterHustleId, setFilterHustleId] = useState('all');

  // Collapsible sections to keep mobile uncluttered
  const [showHustleSetup, setShowHustleSetup] = useState(hustles.length === 0);

  const totals = useMemo(
    () => computeInformalLedgerTotals(hustles, entries, debtors),
    [hustles, entries, debtors]
  );

  const hustleNameOf = (id: string) => hustles.find((h) => h.id === id)?.name || 'General';

  const maxAbsProfit = useMemo(() => {
    const vals = totals.byHustle.map((r) => Math.max(Math.abs(r.operatingProfit), r.cashIn, r.restockOut + r.expenseOut));
    return Math.max(1, ...vals);
  }, [totals.byHustle]);

  const sortedEntries = useMemo(() => {
    const base =
      filterHustleId === 'all'
        ? entries
        : entries.filter((e) => e.hustleId === filterHustleId);
    return [...base].sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [entries, filterHustleId]);

  const visibleDebtors = useMemo(() => {
    const list = debtors.filter((d) => {
      const rem = Math.max(0, d.totalExpected - d.amountPaid);
      return showPaidDebtors || rem > 0.009;
    });
    return list.sort((a, b) => {
      const aRem = Math.max(0, a.totalExpected - a.amountPaid);
      const bRem = Math.max(0, b.totalExpected - b.amountPaid);
      if ((aRem > 0) !== (bRem > 0)) return aRem > 0 ? -1 : 1;
      const aDue = a.dueDate || '9999-12-31';
      const bDue = b.dueDate || '9999-12-31';
      return aDue.localeCompare(bDue);
    });
  }, [debtors, showPaidDebtors]);

  const hasLendingLine = useMemo(
    () =>
      hustles.some((h) => h.category === 'lending') ||
      debtors.some((d) => d.kind === 'loan') ||
      entries.some((e) => e.type === 'loan_given' || e.type === 'loan_repaid'),
    [hustles, debtors, entries]
  );

  // Handlers
  const addPresetHustle = (preset: { name: string; category: InformalHustleLine['category'] }) => {
    const exists = hustles.some((h) => h.name.trim().toLowerCase() === preset.name.toLowerCase());
    if (exists) {
      onNotify?.('warn', `"${preset.name}" is already in your hustle list.`);
      return;
    }
    const created: InformalHustleLine = {
      id: makeId('hustle'),
      name: preset.name,
      category: preset.category,
      createdAt: new Date().toISOString(),
    };
    onUpdateHustles([...hustles, created], `Added hustle line: ${preset.name}`);
    if (!entryHustleId) setEntryHustleId(created.id);
    if (!debHustleId) setDebHustleId(created.id);
  };

  const handleAddCustomHustle = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newHustleName.trim();
    if (!name) {
      onNotify?.('warn', 'Enter a name for the hustle line (e.g. "Braiding", "Tupperware", "Parcel Runs").');
      return;
    }
    if (hustles.some((h) => h.name.trim().toLowerCase() === name.toLowerCase())) {
      onNotify?.('warn', `"${name}" already exists.`);
      return;
    }
    const created: InformalHustleLine = {
      id: makeId('hustle'),
      name,
      category: newHustleCategory,
      createdAt: new Date().toISOString(),
    };
    onUpdateHustles([...hustles, created], `Added hustle line: ${name}`);
    if (!entryHustleId) setEntryHustleId(created.id);
    if (!debHustleId) setDebHustleId(created.id);
    setNewHustleName('');
  };

  const handleRemoveHustle = (id: string) => {
    const target = hustles.find((h) => h.id === id);
    const next = hustles.filter((h) => h.id !== id);
    onUpdateHustles(
      next,
      target ? `Removed "${target.name}". Any past entries stay under General.` : 'Removed hustle line.'
    );
    if (entryHustleId === id) setEntryHustleId('');
    if (debHustleId === id) setDebHustleId('');
    if (filterHustleId === id) setFilterHustleId('all');
  };

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(entryAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotify?.('warn', 'Enter a valid amount greater than 0.');
      return;
    }
    const chosenHustleId = entryHustleId || hustles[0]?.id || 'general';
    const created: InformalCashEntry = {
      id: makeId('cash'),
      hustleId: chosenHustleId,
      type: entryType,
      amount: Math.round(amount * 100) / 100,
      date: entryDate || today,
      customer: entryCustomer.trim() || undefined,
      note: entryNote.trim(),
      createdAt: new Date().toISOString(),
    };
    onUpdateEntries([created, ...entries], `Saved ${INFORMAL_ENTRY_TYPE_LABELS[entryType]} — ${fmtMoney(created.amount, cur)}`);
    setEntryAmount('');
    setEntryCustomer('');
    setEntryNote('');
  };

  const handleDeleteEntry = (id: string) => {
    onUpdateEntries(entries.filter((e) => e.id !== id), 'Cash book entry removed.');
  };

  const handleAddDebtor = (e: React.FormEvent) => {
    e.preventDefault();
    const customerName = debName.trim();
    const principal = Number(debPrincipal);
    const expectedRaw = debExpected.trim();
    const expected = expectedRaw ? Number(expectedRaw) : principal;

    if (!customerName) {
      onNotify?.('warn', 'Enter the customer or borrower name.');
      return;
    }
    if (!Number.isFinite(principal) || principal <= 0) {
      onNotify?.('warn', 'Enter a valid amount owed or lent.');
      return;
    }
    if (!Number.isFinite(expected) || expected < principal) {
      onNotify?.('warn', 'Total expected must be at least the principal amount.');
      return;
    }

    const chosenHustleId = debHustleId || hustles[0]?.id || 'general';
    const now = new Date().toISOString();
    const record: InformalDebtorRecord = {
      id: makeId('debt'),
      customerName,
      hustleId: chosenHustleId,
      kind: debKind,
      principalAmount: Math.round(principal * 100) / 100,
      totalExpected: Math.round(expected * 100) / 100,
      amountPaid: 0,
      dueDate: debDueDate || undefined,
      phoneOrContact: debContact.trim() || undefined,
      note: debNote.trim(),
      createdAt: now,
    };

    onUpdateDebtors([record, ...debtors], `Added ${customerName} to Who Owes Me (${fmtMoney(record.totalExpected, cur)}).`);

    if (debKind === 'loan' && autoLogLoanOut) {
      const cashOut: InformalCashEntry = {
        id: makeId('cash'),
        hustleId: chosenHustleId,
        type: 'loan_given',
        amount: record.principalAmount,
        date: today,
        customer: customerName,
        note: `Loan given to ${customerName}${record.note ? ` — ${record.note}` : ''}`,
        createdAt: now,
      };
      onUpdateEntries([cashOut, ...entries]);
    }

    onRecordAuditNote?.(
      `Informal ledger: logged ${debKind === 'loan' ? 'loan' : 'credit sale'} for ${customerName} (${fmtMoney(record.totalExpected, cur)}).`
    );

    setDebName('');
    setDebPrincipal('');
    setDebExpected('');
    setDebDueDate('');
    setDebContact('');
    setDebNote('');
  };

  const handleLogRepayment = (debtor: InformalDebtorRecord) => {
    const raw = (repayDrafts[debtor.id] || '').trim();
    const remaining = Math.max(0, debtor.totalExpected - debtor.amountPaid);
    const amount = raw ? Number(raw) : remaining;
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotify?.('warn', 'Enter a repayment amount greater than 0.');
      return;
    }
    const capped = Math.min(remaining, Math.round(amount * 100) / 100);
    if (capped <= 0) return;

    const now = new Date().toISOString();
    const nextDebtors = debtors.map((d) =>
      d.id === debtor.id
        ? { ...d, amountPaid: Math.round((d.amountPaid + capped) * 100) / 100, updatedAt: now }
        : d
    );
    const cashEntry: InformalCashEntry = {
      id: makeId('cash'),
      hustleId: debtor.hustleId,
      type: 'loan_repaid',
      amount: capped,
      date: today,
      customer: debtor.customerName,
      note: `${debtor.kind === 'loan' ? 'Loan repayment' : 'Book payment'} from ${debtor.customerName}`,
      createdAt: now,
    };

    onUpdateDebtors(nextDebtors, `Logged payment of ${fmtMoney(capped, cur)} from ${debtor.customerName}.`);
    onUpdateEntries([cashEntry, ...entries]);
    setRepayDrafts((prev) => ({ ...prev, [debtor.id]: '' }));
  };

  const handleDeleteDebtor = (id: string) => {
    onUpdateDebtors(debtors.filter((d) => d.id !== id), 'Removed record from Who Owes Me.');
  };

  const handleExportCsv = () => {
    const csv = informalLedgerToCsv(hustles, entries, debtors, cur);
    downloadCsvFile(`informal-hustle-ledger-${today}.csv`, csv);
    onNotify?.('ok', 'Exported informal hustle ledger to CSV.');
  };

  return (
    <div className="space-y-4">
      {/* Intro & CSV action */}
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
              Informal &amp; Multi-Hustle Cash Book
            </h2>
          </div>
          <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
            Built for independent traders running several things at once — hair, perfumes, small loans, transport, snacks, clothes, or airtime. Keep personal spending separate from business profit and track who owes you.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={entries.length === 0 && debtors.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-stone-100 dark:bg-zinc-800 text-stone-800 dark:text-zinc-100 hover:bg-stone-200 dark:hover:bg-zinc-700 disabled:opacity-45"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* 4-Card Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl">
          <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
            <span>Trading Profit</span>
            {totals.tradingProfit >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            )}
          </div>
          <div
            className={`mt-1 text-base sm:text-lg font-bold tabular-nums ${
              totals.tradingProfit >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {fmtMoney(totals.tradingProfit, cur)}
          </div>
          <p className="mt-0.5 text-[10px] text-stone-500 dark:text-zinc-400">
            Sales minus stock &amp; costs
          </p>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl">
          <div className="text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
            Net Cash in Hand
          </div>
          <div
            className={`mt-1 text-base sm:text-lg font-bold tabular-nums ${
              totals.netCashFlow >= 0
                ? 'text-stone-900 dark:text-zinc-100'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {fmtMoney(totals.netCashFlow, cur)}
          </div>
          <p className="mt-0.5 text-[10px] text-stone-500 dark:text-zinc-400">
            After loans &amp; personal draws
          </p>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl">
          <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
            <span>Owed to You</span>
            <HandCoins className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-1 text-base sm:text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {fmtMoney(totals.totalOutstandingOwed, cur)}
          </div>
          <p className="mt-0.5 text-[10px] text-stone-500 dark:text-zinc-400">
            {totals.activeDebtorsCount} open
            {totals.overdueDebtorsCount > 0 ? ` · ${totals.overdueDebtorsCount} overdue` : ''}
          </p>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl">
          <div className="text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
            Taken for Myself
          </div>
          <div className="mt-1 text-base sm:text-lg font-bold tabular-nums text-stone-800 dark:text-zinc-200">
            {fmtMoney(totals.totalPersonalDraw, cur)}
          </div>
          <p className="mt-0.5 text-[10px] text-stone-500 dark:text-zinc-400">
            Kept separate from profit
          </p>
        </div>
      </div>

      {/* Hustle Lines Manager */}
      <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-stone-900 dark:text-zinc-100">
              Your Hustle Lines ({hustles.length})
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Add each thing you sell or do so you can see which one actually pays.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowHustleSetup((v) => !v)}
            className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
          >
            {showHustleSetup ? 'Hide setup' : '+ Add / manage hustles'}
          </button>
        </div>

        {hustles.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {hustles.map((h) => (
              <span
                key={h.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 border border-teal-200 dark:border-teal-800/70"
              >
                {h.name}
                {showHustleSetup && (
                  <button
                    type="button"
                    onClick={() => handleRemoveHustle(h.id)}
                    aria-label={`Remove ${h.name}`}
                    className="text-teal-700/70 hover:text-rose-600 dark:text-teal-300/70 dark:hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}

        {showHustleSetup && (
          <div className="space-y-3 pt-2 border-t border-stone-100 dark:border-zinc-800">
            <div>
              <div className="text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1.5">
                Quick-add common hustles
              </div>
              <div className="flex flex-wrap gap-1.5">
                {INFORMAL_HUSTLE_PRESETS.map((preset) => {
                  const added = hustles.some(
                    (h) => h.name.trim().toLowerCase() === preset.name.toLowerCase()
                  );
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => addPresetHustle(preset)}
                      disabled={added}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors ${
                        added
                          ? 'bg-stone-100 dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-stone-400 dark:text-zinc-500 cursor-default'
                          : 'bg-white dark:bg-zinc-950 border-stone-300 dark:border-zinc-700 text-stone-800 dark:text-zinc-200 hover:border-teal-600 hover:text-teal-700 dark:hover:text-teal-400'
                      }`}
                    >
                      {added ? <CheckCircle2 className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      {preset.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleAddCustomHustle} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newHustleName}
                onChange={(e) => setNewHustleName(e.target.value)}
                placeholder="Custom hustle (e.g. Braiding, Gas Refills, Bakery)"
                className="sm:col-span-6 px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <select
                value={newHustleCategory}
                onChange={(e) => setNewHustleCategory(e.target.value as InformalHustleLine['category'])}
                className="sm:col-span-4 px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              >
                {(Object.keys(CATEGORY_LABELS) as InformalHustleLine['category'][]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Main 2-column grid: Quick Entry + Who Owes Me */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Quick Cash Book Entry */}
        <section className="lg:col-span-5 p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
          <div>
            <h3 className="text-xs font-bold text-stone-900 dark:text-zinc-100">
              Quick Money Entry
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Log sales, restocking, fuel/airtime costs, loans, or money you took for yourself.
            </p>
          </div>

          <form onSubmit={handleAddEntry} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Hustle Line
                </label>
                <select
                  value={entryHustleId || hustles[0]?.id || 'general'}
                  onChange={(e) => setEntryHustleId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                >
                  {hustles.length === 0 ? (
                    <option value="general">General</option>
                  ) : (
                    <>
                      {hustles.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                      <option value="general">General / Unassigned</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                What happened?
              </label>
              <select
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as InformalEntryType)}
                className="w-full px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              >
                {(Object.keys(INFORMAL_ENTRY_TYPE_LABELS) as InformalEntryType[]).map((k) => (
                  <option key={k} value={k}>
                    {INFORMAL_ENTRY_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Amount ({cur})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Customer (optional)
                </label>
                <input
                  type="text"
                  value={entryCustomer}
                  onChange={(e) => setEntryCustomer(e.target.value)}
                  placeholder="e.g. Thandi"
                  className="w-full px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                Note (optional)
              </label>
              <input
                type="text"
                value={entryNote}
                onChange={(e) => setEntryNote(e.target.value)}
                placeholder="e.g. 3 perfumes sold, taxi petrol, bundles restock"
                className="w-full px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
            >
              <Plus className="w-4 h-4" />
              Save to Cash Book
            </button>
          </form>
        </section>

        {/* Who Owes Me (Credit Book & Small Loans) */}
        <section className="lg:col-span-7 p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                Who Owes Me (Credit Book &amp; Small Loans)
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                Track goods taken on credit (&ldquo;book&rdquo;) and cash loans. Logging a payment updates both balances.
              </p>
            </div>
            {debtors.some((d) => d.totalExpected - d.amountPaid <= 0.009) && (
              <button
                type="button"
                onClick={() => setShowPaidDebtors((v) => !v)}
                className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
              >
                {showPaidDebtors ? 'Hide paid' : 'Show paid'}
              </button>
            )}
          </div>

          <form onSubmit={handleAddDebtor} className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950/60 border border-stone-200 dark:border-zinc-800 space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={debName}
                onChange={(e) => setDebName(e.target.value)}
                placeholder="Customer / borrower name"
                className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <select
                value={debHustleId || hustles[0]?.id || 'general'}
                onChange={(e) => setDebHustleId(e.target.value)}
                className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              >
                {hustles.length === 0 ? (
                  <option value="general">General</option>
                ) : (
                  <>
                    {hustles.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                    <option value="general">General / Unassigned</option>
                  </>
                )}
              </select>
              <select
                value={debKind}
                onChange={(e) => setDebKind(e.target.value as 'credit_sale' | 'loan')}
                className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              >
                <option value="credit_sale">Credit Sale (took on book)</option>
                <option value="loan">Small Loan (cash lent)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={debPrincipal}
                onChange={(e) => setDebPrincipal(e.target.value)}
                placeholder={debKind === 'loan' ? `Lent (${cur})` : `Amount (${cur})`}
                className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 tabular-nums"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={debExpected}
                onChange={(e) => setDebExpected(e.target.value)}
                placeholder={debKind === 'loan' ? 'Total w/ fee (opt.)' : 'Same as amount'}
                className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 tabular-nums"
              />
              <input
                type="date"
                value={debDueDate}
                onChange={(e) => setDebDueDate(e.target.value)}
                title="Due date (optional)"
                className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <input
                type="text"
                value={debContact}
                onChange={(e) => setDebContact(e.target.value)}
                placeholder="Phone (opt.)"
                className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={debNote}
                onChange={(e) => setDebNote(e.target.value)}
                placeholder="Item or terms note (optional)"
                className="flex-1 min-w-[180px] px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" />
                Add to Book
              </button>
            </div>

            {debKind === 'loan' && (
              <label className="inline-flex items-center gap-2 text-[11px] text-stone-600 dark:text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoLogLoanOut}
                  onChange={(e) => setAutoLogLoanOut(e.target.checked)}
                  className="rounded border-stone-300 dark:border-zinc-600"
                />
                Also record &ldquo;Loan Given Out&rdquo; in cash book so cash in hand stays accurate
              </label>
            )}
          </form>

          {hasLendingLine && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                Note: In South Africa, charging interest or fees on cash loans may fall under the National Credit Act (NCR) registration and cap rules. Keep clear dated agreements and check local requirements.
              </span>
            </div>
          )}

          {visibleDebtors.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-zinc-400 py-4 text-center">
              No open balances recorded. Add a customer above when someone buys on credit or borrows cash.
            </p>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-0.5">
              {visibleDebtors.map((d) => {
                const remaining = Math.max(0, d.totalExpected - d.amountPaid);
                const paidPct = d.totalExpected > 0 ? Math.min(100, (d.amountPaid / d.totalExpected) * 100) : 100;
                const isPaid = remaining <= 0.009;
                const isOverdue = !isPaid && Boolean(d.dueDate && d.dueDate < today);
                return (
                  <div
                    key={d.id}
                    className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                            {d.customerName}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 text-stone-600 dark:text-zinc-300">
                            {d.kind === 'loan' ? 'Loan' : 'Book'} · {hustleNameOf(d.hustleId)}
                          </span>
                          {isPaid ? (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                              Paid
                            </span>
                          ) : isOverdue ? (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300">
                              Overdue
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                              Owing
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                          Paid {fmtMoney(d.amountPaid, cur)} of {fmtMoney(d.totalExpected, cur)}
                          {d.dueDate ? ` · Due ${d.dueDate}` : ''}
                          {d.phoneOrContact ? ` · ${d.phoneOrContact}` : ''}
                        </div>
                        {d.note && (
                          <div className="text-[11px] text-stone-600 dark:text-zinc-300">{d.note}</div>
                        )}
                      </div>

                      <div className="text-right">
                        <div
                          className={`text-xs font-bold tabular-nums ${
                            isPaid
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : isOverdue
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {isPaid ? 'Settled' : `${fmtMoney(remaining, cur)} left`}
                        </div>
                      </div>
                    </div>

                    <div className="w-full h-1.5 bg-stone-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          isPaid ? 'bg-emerald-600' : isOverdue ? 'bg-rose-500' : 'bg-teal-600'
                        }`}
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {!isPaid ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            inputMode="decimal"
                            value={repayDrafts[d.id] || ''}
                            onChange={(e) =>
                              setRepayDrafts((prev) => ({ ...prev, [d.id]: e.target.value }))
                            }
                            placeholder={remaining.toFixed(2)}
                            className="w-28 px-2 py-1 text-[11px] rounded-md bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => handleLogRepayment(d)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-teal-700 text-white hover:bg-teal-800"
                          >
                            Log payment
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                          Fully paid back
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteDebtor(d.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Profit by Hustle Breakdown */}
      <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
        <div>
          <h3 className="text-xs font-bold text-stone-900 dark:text-zinc-100">
            Profit by Hustle
          </h3>
          <p className="text-[11px] text-stone-500 dark:text-zinc-400">
            See clearly which hustle brings in cash and which one eats stock or costs.
          </p>
        </div>

        {totals.byHustle.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-zinc-400 py-3">
            Add a hustle line and log your first entry to compare performance side by side.
          </p>
        ) : (
          <div className="space-y-3">
            {totals.byHustle.map((row) => {
              const outTotal = row.restockOut + row.expenseOut;
              const barPct = Math.min(100, (Math.abs(row.operatingProfit) / maxAbsProfit) * 100);
              return (
                <div
                  key={row.hustleId}
                  className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/60 dark:bg-zinc-950/40 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-stone-900 dark:text-zinc-100">
                      {row.hustleName}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        row.operatingProfit >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {row.operatingProfit >= 0 ? 'Profit ' : 'Loss '}
                      {fmtMoney(Math.abs(row.operatingProfit), cur)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-stone-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        row.operatingProfit >= 0 ? 'bg-teal-600' : 'bg-rose-500'
                      }`}
                      style={{ width: `${row.operatingProfit === 0 ? 0 : Math.max(4, barPct)}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-600 dark:text-zinc-400 tabular-nums">
                    <span>Sales in: {fmtMoney(row.cashIn, cur)}</span>
                    <span>Stock &amp; costs: {fmtMoney(outTotal, cur)}</span>
                    {row.outstandingOwed > 0 && (
                      <span className="text-amber-700 dark:text-amber-400 font-semibold">
                        Owed on book: {fmtMoney(row.outstandingOwed, cur)}
                      </span>
                    )}
                    {row.personalDraw > 0 && (
                      <span>Taken for self: {fmtMoney(row.personalDraw, cur)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Cash Book Entries */}
      <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-stone-900 dark:text-zinc-100">
            Recent Cash Book Entries ({sortedEntries.length})
          </h3>
          <select
            value={filterHustleId}
            onChange={(e) => setFilterHustleId(e.target.value)}
            className="px-2.5 py-1.5 text-[11px] rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
          >
            <option value="all">All hustles</option>
            {hustles.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
            <option value="general">General</option>
          </select>
        </div>

        {sortedEntries.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-zinc-400 py-4 text-center">
            No entries yet. Use &ldquo;Quick Money Entry&rdquo; above to log your first sale, restock, or cost.
          </p>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-zinc-800 max-h-[380px] overflow-y-auto">
            {sortedEntries.map((entry) => {
              const isIn = ENTRY_SIGN[entry.type] === 1;
              return (
                <div
                  key={entry.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-stone-900 dark:text-zinc-100">
                        {INFORMAL_ENTRY_TYPE_LABELS[entry.type]}
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 text-stone-600 dark:text-zinc-300">
                        {hustleNameOf(entry.hustleId)}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                      {entry.date}
                      {entry.customer ? ` · ${entry.customer}` : ''}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-bold tabular-nums ${
                        isIn
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : entry.type === 'personal_draw'
                            ? 'text-stone-700 dark:text-zinc-300'
                            : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {fmtMoney(entry.amount, cur)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      aria-label="Delete entry"
                      className="text-stone-400 hover:text-rose-600 dark:text-zinc-500 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
