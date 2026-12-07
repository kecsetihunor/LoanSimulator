/**
 * Loan calculations, free of Angular so they are easy to test and reuse.
 *
 * One loop covers every case: equal (annuity) or decreasing (linear) payments,
 * a fixed rate optionally followed by a variable rate, monthly insurance on the
 * remaining balance, and any number of early repayments.
 */

export type RepaymentType = 'annuity' | 'linear';

/** What an early repayment does to the rest of the loan. */
export type RepaymentEffect = 'period' | 'payment';

export interface LoanTerms {
  amount: number;
  /** Total number of monthly payments. */
  months: number;
  /** Annual interest rate in percent, e.g. 6 for 6%. */
  annualRate: number;
  /** Optional rate change: the first `fixedMonths` use `annualRate`, the rest use `annualRate` below. */
  variable?: { fixedMonths: number; annualRate: number } | null;
  /** Monthly insurance as a percent of the remaining balance, e.g. 0.03. */
  insuranceRate?: number | null;
}

export interface ExtraPayment {
  /** Paid right after this month's payment; 0 means before the first payment. */
  afterMonth: number;
  amount: number;
  /** 'period' keeps the payment and ends the loan sooner; 'payment' keeps the end date and lowers the payment. */
  effect: RepaymentEffect;
}

export interface ScheduleRow {
  month: number;
  /** Regular payment: principal + interest + insurance. Early repayments are in `extra`. */
  payment: number;
  principal: number;
  interest: number;
  /** null when the loan has no insurance. */
  insurance: number | null;
  /** Early repayment made after this month's payment, if any. */
  extra: number;
  /** Balance after this month's payment and any early repayment. */
  remainingBalance: number;
  annualRate: number;
}

export interface ScheduleTotals {
  months: number;
  firstPayment: number;
  lastPayment: number;
  highestPayment: number;
  /** Sum of the regular payments. */
  payments: number;
  principal: number;
  interest: number;
  insurance: number;
  extra: number;
  /** Everything paid: regular payments plus early repayments. */
  paid: number;
  /** Annual percentage rate from interest and insurance (no bank fees), e.g. 0.0645 for 6.45%. */
  apr: number;
}

export interface Schedule {
  rows: ScheduleRow[];
  totals: ScheduleTotals;
}

export interface RepaymentComparison {
  before: Schedule;
  after: Schedule;
  /** Interest plus insurance avoided. */
  saved: number;
  savedInterest: number;
  savedInsurance: number;
  monthsSaved: number;
  /** Regular payment right before and right after the (first) early repayment. */
  paymentBefore: number;
  paymentAfter: number;
}

const EPSILON = 1e-6;

/** Monthly payment (without insurance) that repays `balance` in `months` at `annualRate`%. */
export function annuityPayment(balance: number, months: number, annualRate: number): number {
  if (balance <= 0 || months <= 0 || annualRate < 0) {
    throw new Error('Invalid loan parameters');
  }
  const r = annualRate / 1200;
  if (r === 0) {
    return balance / months;
  }
  return balance * r / (1 - Math.pow(1 + r, -months));
}

/** Returns a list of problems; empty when the terms can be calculated. */
export function validateTerms(terms: LoanTerms): string[] {
  const problems: string[] = [];
  if (!(terms.amount > 0)) problems.push('amount');
  if (!Number.isInteger(terms.months) || terms.months < 1 || terms.months > 480) problems.push('months');
  if (!(terms.annualRate >= 0)) problems.push('annualRate');
  if (terms.variable) {
    const { fixedMonths, annualRate } = terms.variable;
    if (!Number.isInteger(fixedMonths) || fixedMonths < 1 || fixedMonths > terms.months) problems.push('fixedMonths');
    if (!(annualRate >= 0)) problems.push('variableRate');
  }
  if (terms.insuranceRate != null && !(terms.insuranceRate >= 0)) problems.push('insuranceRate');
  return problems;
}

export function rateForMonth(terms: LoanTerms, month: number): number {
  return terms.variable && month > terms.variable.fixedMonths ? terms.variable.annualRate : terms.annualRate;
}

/**
 * Builds the month-by-month schedule.
 *
 * The plan is the payment (equal payments) or the principal step (decreasing payments) that clears the real
 * balance by `endMonth`. It is worked out again, on the real balance and keeping `endMonth`, at the start, when
 * the rate changes and after a 'payment' repayment. A 'period' repayment moves `endMonth` closer instead, the way a
 * bank shortens the loan: equal payments keep the payment, decreasing payments drop the months the repayment covers
 * in full and spread the balance over the rest. A later rate change then spreads the balance over the shortened term.
 */
export function buildSchedule(terms: LoanTerms, type: RepaymentType, extras: ExtraPayment[] = []): Schedule {
  const problems = validateTerms(terms);
  if (problems.length) {
    throw new Error('Invalid loan parameters: ' + problems.join(', '));
  }

  const extrasByMonth = new Map<number, ExtraPayment[]>();
  for (const extra of extras) {
    if (extra.amount > 0) {
      extrasByMonth.set(extra.afterMonth, [...(extrasByMonth.get(extra.afterMonth) ?? []), extra]);
    }
  }

  const rows: ScheduleRow[] = [];
  let balance = terms.amount;
  let endMonth = terms.months;
  let payment = 0;
  let principalStep = 0;

  /** Spreads the balance over the months from `month` to `endMonth`. */
  const replan = (month: number) => {
    const left = endMonth - month + 1;
    payment = annuityPayment(balance, left, rateForMonth(terms, month));
    principalStep = balance / left;
  };

  /**
   * How many months the current plan needs to clear the balance after month `afterMonth`. Counted at the rate the
   * plan was made with: a rate change right after it is handled by replanning in that month.
   */
  const monthsNeeded = (afterMonth: number): number => {
    const r = rateForMonth(terms, Math.max(afterMonth, 1)) / 1200;
    const exact = type === 'linear' ? balance / principalStep
      : r === 0 ? balance / payment
      : -Math.log(1 - balance * r / payment) / Math.log(1 + r);
    // Rounding noise must not add a month of almost nothing.
    return Number.isFinite(exact) ? Math.max(1, Math.ceil(exact - 1e-9)) : endMonth - afterMonth;
  };

  const applyExtras = (afterMonth: number): number => {
    let paid = 0;
    for (const extra of extrasByMonth.get(afterMonth) ?? []) {
      const amount = Math.min(extra.amount, balance);
      balance -= amount;
      paid += amount;
      if (balance < EPSILON) {
        balance = 0;
        break;
      }
      if (extra.effect === 'payment') {
        replan(afterMonth + 1);
      } else {
        endMonth = Math.min(endMonth, afterMonth + monthsNeeded(afterMonth));
        // With decreasing payments the bank drops the months the repayment covers in full and spreads what is
        // left over the months that remain, so the principal step falls a little instead of a short last month.
        if (type === 'linear') replan(afterMonth + 1);
      }
    }
    return paid;
  };

  replan(1);
  applyExtras(0);

  for (let month = 1; month <= endMonth && balance > 0; month++) {
    const annualRate = rateForMonth(terms, month);
    if (month > 1 && annualRate !== rateForMonth(terms, month - 1)) {
      replan(month);
    }

    const interest = balance * annualRate / 1200;
    const insurance = terms.insuranceRate != null ? balance * terms.insuranceRate / 100 : null;
    const scheduled = type === 'annuity' ? payment - interest : principalStep;
    // The last month clears whatever rounding left over.
    const principal = month === endMonth ? balance : Math.min(balance, Math.max(scheduled, 0));

    balance -= principal;
    if (balance < EPSILON) balance = 0;
    const extra = balance > 0 ? applyExtras(month) : 0;

    rows.push({
      month,
      payment: principal + interest + (insurance ?? 0),
      principal,
      interest,
      insurance,
      extra,
      remainingBalance: balance,
      annualRate
    });
  }

  return { rows, totals: summarize(terms.amount, rows, extraBeforeStart(extrasByMonth, terms.amount)) };
}

/** Amount repaid before the first payment (capped at the loan amount). */
function extraBeforeStart(extrasByMonth: Map<number, ExtraPayment[]>, amount: number): number {
  return Math.min(amount, (extrasByMonth.get(0) ?? []).reduce((sum, e) => sum + e.amount, 0));
}

function summarize(amount: number, rows: ScheduleRow[], extraAtStart: number): ScheduleTotals {
  const sum = (pick: (row: ScheduleRow) => number) => rows.reduce((total, row) => total + pick(row), 0);
  const payments = sum(r => r.payment);
  const extra = sum(r => r.extra) + extraAtStart;
  return {
    months: rows.length,
    firstPayment: rows[0]?.payment ?? 0,
    lastPayment: rows.at(-1)?.payment ?? 0,
    highestPayment: rows.reduce((max, r) => Math.max(max, r.payment), 0),
    payments,
    principal: sum(r => r.principal),
    interest: sum(r => r.interest),
    insurance: sum(r => r.insurance ?? 0),
    extra,
    paid: payments + extra,
    apr: annualPercentageRate(amount, rows, extraAtStart)
  };
}

/**
 * Effective annual rate of the cash flows: the loan is received, then every regular
 * payment and early repayment goes back. Solved by bisection on the monthly rate.
 * `extraAtStart` is paid back (or charged as a fee) when the loan is received.
 */
export function annualPercentageRate(amount: number, rows: ScheduleRow[], extraAtStart = 0): number {
  if (!rows.length) return 0;
  const received = amount - extraAtStart;
  // Fees that take the whole loan: no rate makes up for that.
  if (received <= 0) return Infinity;

  const presentValue = (monthly: number) =>
    rows.reduce((pv, row) => pv + (row.payment + row.extra) / Math.pow(1 + monthly, row.month), 0);

  let low = 0;
  let high = 1;
  if (presentValue(low) <= received) return 0;
  while (presentValue(high) > received) {
    if (high > 1e6) return Infinity;
    low = high;
    high *= 2;
  }
  for (let i = 0; i < 200 && high - low > 1e-12; i++) {
    const mid = (low + high) / 2;
    if (presentValue(mid) > received) low = mid; else high = mid;
  }
  return Math.pow(1 + low, 12) - 1;
}

/** Compares the loan with and without the early repayments. */
export function compareRepayment(terms: LoanTerms, type: RepaymentType, extras: ExtraPayment[]): RepaymentComparison {
  const before = buildSchedule(terms, type);
  const after = buildSchedule(terms, type, extras);
  const firstExtraMonth = Math.min(...extras.filter(e => e.amount > 0).map(e => e.afterMonth), Infinity);
  const paymentAt = (schedule: Schedule, month: number) => schedule.rows[month - 1]?.payment ?? 0;
  const savedInterest = before.totals.interest - after.totals.interest;
  const savedInsurance = before.totals.insurance - after.totals.insurance;

  return {
    before,
    after,
    saved: savedInterest + savedInsurance,
    savedInterest,
    savedInsurance,
    monthsSaved: before.totals.months - after.totals.months,
    paymentBefore: Number.isFinite(firstExtraMonth) ? paymentAt(before, firstExtraMonth + 1) : before.totals.firstPayment,
    paymentAfter: Number.isFinite(firstExtraMonth) ? paymentAt(after, firstExtraMonth + 1) : after.totals.firstPayment
  };
}
