import { ExtraPayment, LoanTerms, RepaymentComparison, RepaymentType, buildSchedule, compareRepayment } from './loan-engine';

/** "I want the loan repaid by month N": how the extra payments are made. */
export interface TargetPlan {
  /** The loan must be repaid with this month's payment at the latest. */
  targetMonths: number;
  /** First extra payment right after this month's payment; 0 = before the first payment. */
  afterMonth: number;
  /** 0 = one payment, otherwise one every `every` months until the target. */
  every: number;
}

export type TargetResult =
  /** The first payment is not before the target, so it cannot change when the loan ends. */
  | { status: 'invalid' }
  /** The loan already ends by the target. */
  | { status: 'not-needed'; months: number }
  /** `amount` each time (rounded up to a whole unit) reaches the target. */
  | { status: 'ok'; amount: number; extras: ExtraPayment[]; count: number; total: number; comparison: RepaymentComparison };

/** The extra payments of a plan with `amount` each time; they stop before the target month. */
export function targetExtras(plan: TargetPlan, amount: number): ExtraPayment[] {
  const extras: ExtraPayment[] = [];
  const step = plan.every || Infinity;
  for (let month = plan.afterMonth; month < plan.targetMonths; month += step) {
    extras.push({ afterMonth: month, amount, effect: 'period' });
  }
  return extras;
}

/**
 * The smallest amount that, paid as the plan says with the shorter-term option, repays the loan by the target month.
 * The extra payments shorten the loan the way the bank does; the result is rounded up to a whole currency unit.
 */
export function solveTarget(terms: LoanTerms, type: RepaymentType, plan: TargetPlan): TargetResult {
  if (!(plan.targetMonths >= 1) || !(plan.afterMonth >= 0) || plan.afterMonth >= plan.targetMonths || plan.every < 0) {
    return { status: 'invalid' };
  }
  const plain = buildSchedule(terms, type);
  if (plain.totals.months <= plan.targetMonths) return { status: 'not-needed', months: plain.totals.months };

  const months = (amount: number) => buildSchedule(terms, type, targetExtras(plan, amount)).totals.months;
  // Paying the whole loan at the first chance always ends it in time.
  let low = 0;
  let high = terms.amount;
  for (let i = 0; i < 60 && high - low > 0.005; i++) {
    const mid = (low + high) / 2;
    if (months(mid) <= plan.targetMonths) high = mid; else low = mid;
  }
  let amount = Math.ceil(high - 1e-9);
  // Rounding can land just short of a month boundary: step up until the target is met.
  while (amount < terms.amount && months(amount) > plan.targetMonths) amount++;
  // …or just past one, when the exact answer is a whole amount.
  while (amount > 1 && months(amount - 1) <= plan.targetMonths) amount--;

  const extras = targetExtras(plan, amount);
  const comparison = compareRepayment(terms, type, extras);
  const paid = comparison.after.rows.filter(r => r.extra > 0);
  const atStart = comparison.after.totals.extra - paid.reduce((sum, r) => sum + r.extra, 0);
  return {
    status: 'ok',
    amount,
    extras,
    count: paid.length + (atStart > 0.005 ? 1 : 0),
    total: comparison.after.totals.extra,
    comparison
  };
}
