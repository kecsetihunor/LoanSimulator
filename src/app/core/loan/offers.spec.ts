import { buildSchedule } from './loan-engine';
import { Offer, costUntil, evaluateOffer, offerTerms } from './offers';

const plain: Offer = { rate: 6, fixedMonths: null, variableRate: null, insuranceRate: null, upfrontFee: null, monthlyFee: null };

describe('offers', () => {
  it('is the plain schedule when there are no fees', () => {
    const terms = offerTerms(plain, 100000, 120)!;
    const result = evaluateOffer(terms, 'annuity', plain);
    const schedule = buildSchedule(terms, 'annuity');
    expect(result.total).toBeCloseTo(schedule.totals.paid, 6);
    expect(result.apr).toBeCloseTo(schedule.totals.apr, 8);
    expect(result.paymentAfterFixed).toBeNull();
    expect(costUntil(result, plain, 120)).toBeCloseTo(schedule.totals.interest, 6);
  });

  it('adds the fees to the payments, the total, the cost and the APR', () => {
    const offer = { ...plain, upfrontFee: 1000, monthlyFee: 10 };
    const result = evaluateOffer(offerTerms(offer, 100000, 120)!, 'annuity', offer);
    const base = evaluateOffer(offerTerms(plain, 100000, 120)!, 'annuity', plain);
    expect(result.firstPayment).toBeCloseTo(base.firstPayment + 10, 6);
    expect(result.fees).toBe(1000 + 1200);
    expect(result.total).toBeCloseTo(base.total + 2200, 6);
    expect(costUntil(result, offer, 12) - costUntil(base, plain, 12)).toBeCloseTo(1000 + 120, 6);
    expect(result.apr).toBeGreaterThan(base.apr + 0.003);
  });

  it('charges the early repayment fee on the balance left, only before the end', () => {
    const offer = { ...plain, earlyFee: 1 };
    const result = evaluateOffer(offerTerms(offer, 100000, 120)!, 'annuity', offer);
    const balance = result.schedule.rows[35].remainingBalance;
    expect(costUntil(result, offer, 36) - costUntil(result, plain, 36)).toBeCloseTo(balance / 100, 6);
    expect(costUntil(result, offer, 120)).toBeCloseTo(costUntil(result, plain, 120), 6);
  });

  it('switches to the variable rate after the fixed period', () => {
    const offer = { ...plain, rate: 5, fixedMonths: 36, variableRate: 8 };
    const terms = offerTerms(offer, 100000, 120)!;
    expect(terms.variable).toEqual({ fixedMonths: 36, annualRate: 8 });
    const result = evaluateOffer(terms, 'annuity', offer);
    expect(result.paymentAfterFixed!).toBeGreaterThan(result.firstPayment);
  });

  it('treats a fixed period as long as the loan as fixed for the whole loan', () => {
    expect(offerTerms({ ...plain, fixedMonths: 120 }, 100000, 120)!.variable).toBeNull();
  });

  it('needs the variable rate when the fixed period is shorter than the loan', () => {
    expect(offerTerms({ ...plain, fixedMonths: 36 }, 100000, 120)).toBeNull();
  });
});
