import { LoanTerms, RepaymentType, Schedule, annualPercentageRate, buildSchedule } from './loan-engine';

/** One bank's offer for the same loan amount and period. */
export interface Offer {
  /** Annual rate in percent for the fixed period (or the whole loan). */
  rate: number;
  /** Months at `rate`; null or at least the loan period means fixed for the whole loan. */
  fixedMonths: number | null;
  /** Annual rate after the fixed period. */
  variableRate: number | null;
  /** Monthly insurance as a percent of the remaining balance. */
  insuranceRate: number | null;
  /** One-off fee when the loan is granted (analysis, granting). */
  upfrontFee: number | null;
  /** Fee added to every payment (account, administration). */
  monthlyFee: number | null;
  /** Fee for closing the loan early, as a percent of the balance repaid. */
  earlyFee?: number | null;
}

export interface OfferResult {
  schedule: Schedule;
  /** First payment, monthly fee included. */
  firstPayment: number;
  /** Payment right after the fixed period, monthly fee included; null when the rate never changes. */
  paymentAfterFixed: number | null;
  interest: number;
  insurance: number;
  /** Upfront fee plus all monthly fees. */
  fees: number;
  /** Everything paid: principal, interest, insurance and fees. */
  total: number;
  /** Annual percentage rate with the fees, like the one banks must quote. */
  apr: number;
}

/** The engine's terms for an offer, or null while it is incomplete. */
export function offerTerms(offer: Offer, amount: number, months: number): LoanTerms | null {
  const fixed = offer.fixedMonths !== null && offer.fixedMonths < months ? offer.fixedMonths : null;
  if (fixed !== null && offer.variableRate === null) return null;
  return {
    amount,
    months,
    annualRate: offer.rate,
    variable: fixed !== null ? { fixedMonths: fixed, annualRate: offer.variableRate! } : null,
    insuranceRate: offer.insuranceRate || null
  };
}

export function evaluateOffer(terms: LoanTerms, type: RepaymentType, offer: Offer): OfferResult {
  const schedule = buildSchedule(terms, type);
  const monthlyFee = offer.monthlyFee ?? 0;
  const upfrontFee = offer.upfrontFee ?? 0;
  const rows = schedule.rows;
  const fixed = terms.variable?.fixedMonths;
  const fees = upfrontFee + monthlyFee * rows.length;
  return {
    schedule,
    firstPayment: rows[0].payment + monthlyFee,
    paymentAfterFixed: fixed !== undefined && rows[fixed] ? rows[fixed].payment + monthlyFee : null,
    interest: schedule.totals.interest,
    insurance: schedule.totals.insurance,
    fees,
    total: schedule.totals.paid + fees,
    // The upfront fee lowers what is really received; the monthly fee raises every payment.
    apr: annualPercentageRate(terms.amount, rows.map(r => ({ ...r, payment: r.payment + monthlyFee })), upfrontFee)
  };
}

/**
 * What the loan costs if it is kept `months` months, then repaid or refinanced: interest, insurance and fees so far,
 * plus the early repayment fee on the balance left when that is before the end.
 */
export function costUntil(result: OfferResult, offer: Offer, months: number): number {
  const monthlyFee = offer.monthlyFee ?? 0;
  const rows = result.schedule.rows;
  const kept = rows.filter(r => r.month <= months)
    .reduce((sum, r) => sum + r.interest + (r.insurance ?? 0) + monthlyFee, offer.upfrontFee ?? 0);
  const left = months < rows.length ? rows[months - 1]?.remainingBalance ?? 0 : 0;
  return kept + left * (offer.earlyFee ?? 0) / 100;
}
