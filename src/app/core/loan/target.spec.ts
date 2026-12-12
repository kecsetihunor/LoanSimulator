import { LoanTerms, buildSchedule } from './loan-engine';
import { solveTarget, targetExtras } from './target';

describe('solveTarget', () => {
  const terms: LoanTerms = { amount: 100000, months: 120, annualRate: 6 };
  const months = (amount: number, plan: Parameters<typeof targetExtras>[0], type: 'annuity' | 'linear' = 'annuity') =>
    buildSchedule(terms, type, targetExtras(plan, amount)).totals.months;

  it('finds the smallest whole monthly amount that ends the loan by the target', () => {
    const plan = { targetMonths: 60, afterMonth: 1, every: 1 };
    const result = solveTarget(terms, 'annuity', plan);
    if (result.status !== 'ok') throw new Error(result.status);
    expect(Number.isInteger(result.amount)).toBe(true);
    expect(months(result.amount, plan)).toBeLessThanOrEqual(60);
    expect(months(result.amount - 1, plan)).toBeGreaterThan(60);
    expect(result.comparison.after.totals.months).toBeLessThanOrEqual(60);
    expect(result.comparison.saved).toBeGreaterThan(0);
    // One payment after each of the months 1…59 at most.
    expect(result.count).toBeLessThanOrEqual(59);
    expect(result.total).toBeCloseTo(result.comparison.after.totals.extra, 6);
  });

  it('works for one payment and for payments every few months, with decreasing payments too', () => {
    for (const plan of [{ targetMonths: 84, afterMonth: 12, every: 0 }, { targetMonths: 72, afterMonth: 3, every: 3 }]) {
      for (const type of ['annuity', 'linear'] as const) {
        const result = solveTarget(terms, type, plan);
        if (result.status !== 'ok') throw new Error(result.status);
        expect(months(result.amount, plan, type)).toBeLessThanOrEqual(plan.targetMonths);
        expect(months(result.amount - 1, plan, type)).toBeGreaterThan(plan.targetMonths);
      }
    }
  });

  it('stops the payments before the target month', () => {
    expect(targetExtras({ targetMonths: 10, afterMonth: 2, every: 3 }, 50).map(e => e.afterMonth)).toEqual([2, 5, 8]);
    expect(targetExtras({ targetMonths: 10, afterMonth: 4, every: 0 }, 50)).toEqual([{ afterMonth: 4, amount: 50, effect: 'period' }]);
  });

  it('says when nothing is needed or the plan cannot change the end', () => {
    expect(solveTarget(terms, 'annuity', { targetMonths: 120, afterMonth: 1, every: 1 })).toEqual({ status: 'not-needed', months: 120 });
    expect(solveTarget(terms, 'annuity', { targetMonths: 24, afterMonth: 24, every: 1 })).toEqual({ status: 'invalid' });
  });

  it('can ask for the whole balance before the first payment', () => {
    const result = solveTarget(terms, 'annuity', { targetMonths: 1, afterMonth: 0, every: 0 });
    if (result.status !== 'ok') throw new Error(result.status);
    expect(result.comparison.after.totals.months).toBeLessThanOrEqual(1);
    expect(result.amount).toBeLessThan(terms.amount);
  });
});
