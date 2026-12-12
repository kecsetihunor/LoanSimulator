import { Offer } from './offers';
import { RefinanceInput, compareRefinance, refinanceCostAt } from './refinance';

describe('compareRefinance', () => {
  const offer = (changes: Partial<Offer>): Offer => ({
    rate: 7, fixedMonths: null, variableRate: null, insuranceRate: null, upfrontFee: null, monthlyFee: null, earlyFee: null, ...changes
  });
  const input = (current: Partial<Offer>, next: Partial<Offer>, nextMonths = 120): RefinanceInput => ({
    balance: 100000, monthsLeft: 120, type: 'annuity', current: offer(current), next: offer(next), nextMonths
  });

  it('costs nothing to move to the same loan without fees', () => {
    const result = compareRefinance(input({}, {}))!;
    expect(result.saving).toBeCloseTo(0, 6);
    expect(result.breakEven).toBe(1);
  });

  it('weighs a lower rate against the costs of moving and finds when they are earned back', () => {
    const result = compareRefinance(input({ earlyFee: 1 }, { rate: 5, upfrontFee: 2000 }))!;
    expect(result.exitFee).toBe(1000);
    expect(result.oneOff).toBe(3000);
    expect(result.switchCost).toBeCloseTo(result.switch.interest + 2000 + 1000, 6);
    expect(result.saving).toBeGreaterThan(0);
    expect(result.saving).toBeCloseTo(result.keepCost - result.switchCost, 6);
    // Interest saved each month pays the 3,000 back after a couple of years, not at once.
    expect(result.breakEven).toBeGreaterThan(12);
    expect(result.breakEven).toBeLessThan(60);
    const before = refinanceCostAt(result, input({ earlyFee: 1 }, { rate: 5, upfrontFee: 2000 }), result.breakEven! - 1);
    const after = refinanceCostAt(result, input({ earlyFee: 1 }, { rate: 5, upfrontFee: 2000 }), result.breakEven!);
    expect(before.switch).toBeGreaterThan(before.keep);
    expect(after.switch).toBeLessThanOrEqual(after.keep);
  });

  it('never pays off when the new loan is dearer', () => {
    const result = compareRefinance(input({}, { rate: 8 }))!;
    expect(result.saving).toBeLessThan(0);
    expect(result.breakEven).toBeNull();
  });

  it('shows that a longer new loan can cost more in total despite a lower rate', () => {
    const result = compareRefinance(input({ rate: 6 }, { rate: 5.5 }, 240))!;
    expect(result.switch.firstPayment).toBeLessThan(result.keep.firstPayment);
    expect(result.saving).toBeLessThan(0);
  });

  it('follows a variable rate after the fixed period, and waits for complete offers', () => {
    const fixedThenHigher = compareRefinance(input({ rate: 5 }, { rate: 5, fixedMonths: 12, variableRate: 9 }))!;
    expect(fixedThenHigher.saving).toBeLessThan(0);
    expect(compareRefinance(input({}, { fixedMonths: 12, variableRate: null }))).toBeNull();
  });
});
