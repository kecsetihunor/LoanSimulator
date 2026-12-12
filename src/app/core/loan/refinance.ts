import { RepaymentType } from './loan-engine';
import { Offer, OfferResult, costUntil, evaluateOffer, offerTerms } from './offers';

/** The loan as it is today and the new bank's offer for the same balance. */
export interface RefinanceInput {
  /** Balance left on the current loan. */
  balance: number;
  /** Payments left on the current loan. */
  monthsLeft: number;
  type: RepaymentType;
  /**
   * The current loan from today: `fixedMonths` is what is left of its fixed period. `earlyFee` is the percent the
   * bank charges for closing it now; its upfront fee is long paid and does not count.
   */
  current: Offer;
  /** The new loan; its `upfrontFee` holds every cost of moving (granting, valuation, notary). */
  next: Offer;
  /** Period of the new loan; usually the months left. */
  nextMonths: number;
}

export interface RefinanceResult {
  keep: OfferResult;
  switch: OfferResult;
  /** What closing the current loan costs now. */
  exitFee: number;
  /** Exit fee plus the costs of the new loan. */
  oneOff: number;
  /** Interest, insurance and fees still to pay if the loan is kept. */
  keepCost: number;
  /** The same for the new loan, with the one-off costs. */
  switchCost: number;
  /** keepCost − switchCost: positive when moving saves money. */
  saving: number;
  /** First month from which moving has cost less so far; null when it never does. */
  breakEven: number | null;
}

/** Compares keeping the current loan with moving it to the new offer. Null while an offer is incomplete. */
export function compareRefinance(input: RefinanceInput): RefinanceResult | null {
  const { balance, monthsLeft, type, nextMonths } = input;
  const current: Offer = { ...input.current, upfrontFee: 0, earlyFee: 0 };
  const currentTerms = offerTerms(current, balance, monthsLeft);
  const nextTerms = offerTerms(input.next, balance, nextMonths);
  if (!currentTerms || !nextTerms) return null;

  const keep = evaluateOffer(currentTerms, type, current);
  const next: Offer = { ...input.next, earlyFee: 0 };
  const moved = evaluateOffer(nextTerms, type, next);
  const exitFee = balance * (input.current.earlyFee ?? 0) / 100;
  const keepCost = keep.interest + keep.insurance + keep.fees;
  const switchCost = moved.interest + moved.insurance + moved.fees + exitFee;

  let breakEven: number | null = null;
  const horizon = Math.max(monthsLeft, nextMonths);
  for (let month = 1; month <= horizon; month++) {
    if (costUntil(moved, next, month) + exitFee <= costUntil(keep, current, month) + 1e-6) {
      breakEven = month;
      break;
    }
  }

  return {
    keep,
    switch: moved,
    exitFee,
    oneOff: exitFee + (input.next.upfrontFee ?? 0),
    keepCost,
    switchCost,
    saving: keepCost - switchCost,
    breakEven
  };
}

/** Cost of each choice after `months` months (interest, insurance, fees and the one-off costs), for a table over time. */
export function refinanceCostAt(result: RefinanceResult, input: RefinanceInput, months: number): { keep: number; switch: number } {
  const current: Offer = { ...input.current, upfrontFee: 0, earlyFee: 0 };
  const next: Offer = { ...input.next, earlyFee: 0 };
  return {
    keep: costUntil(result.keep, current, months),
    switch: costUntil(result.switch, next, months) + result.exitFee
  };
}
