/**
 * The owner's own loan history ("My loan"). The data is not part of the app: it is served from /private/my-loan.json,
 * which the web server only hands out after a single sign-on login. These are its shape and the sums the page shows.
 */
export interface MyLoanData {
  version: 1;
  currency: string;
  /** Date of the last booked event, 'YYYY-MM-DD'. */
  asOf: string;
  /** Date by which the owner wants the loan paid off. */
  goal?: string;
  loans: MyLoanLoan[];
  /** Everything that moved the balance, oldest first. `bal` is the balance of that loan after the event. */
  events: MyLoanEvent[];
  /** Life insurance premiums tied to the loans. */
  insurance: { d: string; loan: number; amount: number }[];
  /** Balance after each remaining regular payment, if nothing more is repaid early. Derived from `schedule` when that is present. */
  projection?: { d: string; bal: number }[];
  /** The bank's repayment schedule of the open loan, after `asOf`: each row is a regular payment on its due date. */
  schedule?: { loan: number; rows: MyLoanScheduleRow[] };
  /** Annual interest rate by period; `projected` periods are estimates. */
  rates: MyLoanRate[];
}

export interface MyLoanScheduleRow {
  /** Due date in the bank's schedule. */
  d: string;
  principal: number;
  interest: number;
  insurance: number;
  /** Balance after the payment. */
  bal: number;
}

export interface MyLoanLoan {
  id: number;
  bank: string;
  type: 'variable' | 'fixed';
  start: string;
  end: string | null;
  amount: number;
}

export type MyLoanEventKind = 'draw' | 'payment' | 'prepayment' | 'interest' | 'close';

export interface MyLoanEvent {
  d: string;
  loan: number;
  kind: MyLoanEventKind;
  amount: number;
  principal?: number;
  interest?: number;
  bal: number;
  /** Taken from the bank's schedule rather than from a statement: assumed to be paid on its due date. */
  scheduled?: boolean;
}

export interface MyLoanRate {
  loan: number;
  from: string;
  to: string;
  rate: number;
  margin?: number;
  index?: number;
  projected?: boolean;
}

export interface YearTotals {
  year: string;
  principal: number;
  prepayment: number;
  interest: number;
  insurance: number;
  total: number;
}

export interface MyLoanSummary {
  paid: number;
  principal: number;
  prepayment: number;
  interest: number;
  insurance: number;
  prepayments: number;
  balance: number;
  firstAmount: number;
  payoff: string | null;
}

/** A loan's last event, or undefined. */
function lastOf(data: MyLoanData, loan: number): MyLoanEvent | undefined {
  for (let i = data.events.length - 1; i >= 0; i--) if (data.events[i].loan === loan) return data.events[i];
  return undefined;
}

/**
 * Money paid out of pocket, year by year. Closing a loan from a new one only moves the debt, so its principal is left
 * out; the interest charged at closing is a real cost and counts.
 */
export function yearlyTotals(data: MyLoanData): YearTotals[] {
  const years = new Map<string, YearTotals>();
  const get = (d: string) => {
    const year = d.slice(0, 4);
    let row = years.get(year);
    if (!row) years.set(year, row = { year, principal: 0, prepayment: 0, interest: 0, insurance: 0, total: 0 });
    return row;
  };
  for (const e of data.events) {
    if (e.kind === 'draw') continue;
    const row = get(e.d);
    if (e.kind === 'payment') row.principal += e.principal ?? 0;
    if (e.kind === 'prepayment') row.prepayment += e.principal ?? e.amount;
    row.interest += e.interest ?? 0;
  }
  for (const i of data.insurance) get(i.d).insurance += i.amount;
  return [...years.values()]
    .sort((a, b) => a.year.localeCompare(b.year))
    .map(r => ({ ...r, total: r.principal + r.prepayment + r.interest + r.insurance }));
}

export function summarize(data: MyLoanData): MyLoanSummary {
  const years = yearlyTotals(data);
  const sum = (key: keyof Omit<YearTotals, 'year'>) => years.reduce((s, y) => s + y[key], 0);
  const open = data.loans.filter(l => !l.end);
  return {
    paid: sum('total'),
    principal: sum('principal'),
    prepayment: sum('prepayment'),
    interest: sum('interest'),
    insurance: sum('insurance'),
    prepayments: data.events.filter(e => e.kind === 'prepayment').length,
    balance: open.reduce((s, l) => s + (lastOf(data, l.id)?.bal ?? 0), 0),
    firstAmount: data.loans[0]?.amount ?? 0,
    payoff: data.projection?.at(-1)?.d ?? null
  };
}

/** Prepayments of one loan: count and sum. */
export function loanPrepayments(data: MyLoanData, loan: number): { count: number; sum: number } {
  const list = data.events.filter(e => e.loan === loan && e.kind === 'prepayment');
  return { count: list.length, sum: list.reduce((s, e) => s + e.amount, 0) };
}

/** Balance of a loan now: 0 once closed. */
export function loanBalance(data: MyLoanData, loan: number): number {
  return lastOf(data, loan)?.bal ?? 0;
}

/** Rough check that a downloaded file has the expected shape, so a broken file shows an error instead of a blank page. */
export function isMyLoanData(value: unknown): value is MyLoanData {
  const v = value as MyLoanData | null;
  return !!v && v.version === 1 && Array.isArray(v.loans) && Array.isArray(v.events) && Array.isArray(v.insurance)
    && (Array.isArray(v.projection) || Array.isArray(v.schedule?.rows)) && Array.isArray(v.rates) && typeof v.asOf === 'string';
}

/**
 * The history as of `today` ('YYYY-MM-DD'): schedule rows whose due date has passed count as paid, the rest become
 * the outlook. On the due date itself the row is still ahead, since the bank takes it during that day. Without a
 * schedule the data is returned as it is.
 */
export function followSchedule(data: MyLoanData, today: string): MyLoanData {
  if (!data.schedule) return data;
  const { loan, rows } = data.schedule;
  const due = rows.filter(r => r.d > data.asOf && r.d < today);
  const later = rows.filter(r => r.d >= today);
  return {
    ...data,
    asOf: due.at(-1)?.d ?? data.asOf,
    events: [...data.events, ...due.map(r => ({
      d: r.d, loan, kind: 'payment' as const, amount: r.principal + r.interest, principal: r.principal, interest: r.interest,
      bal: r.bal, scheduled: true
    }))],
    insurance: [...data.insurance, ...due.filter(r => r.insurance > 0).map(r => ({ d: r.d, loan, amount: r.insurance }))],
    projection: later.map(r => ({ d: r.d, bal: r.bal })),
    schedule: { loan, rows: later }
  };
}

/** The first payment still to come, or null once the schedule is done. */
export function nextScheduled(data: MyLoanData): MyLoanScheduleRow | null {
  return data.schedule?.rows.find(r => r.d > data.asOf) ?? null;
}

/** Whether the history holds rows that only come from the bank's schedule. */
export function hasScheduledPayments(data: MyLoanData): boolean {
  return data.events.some(e => e.scheduled);
}
