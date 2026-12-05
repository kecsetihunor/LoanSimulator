import { Injectable, signal } from '@angular/core';
import { RepaymentType } from './loan-engine';
import { Offer } from './offers';

/** An offer as typed in; numbers are null while a field is empty. */
export interface OfferForm extends Omit<Offer, 'rate'> {
  id: number;
  name: string;
  rate: number | null;
  /** Fixed for a first period, variable after it; the two fields below count only when on. */
  variable: boolean;
}

export type OfferField = 'rate' | 'fixedMonths' | 'variableRate' | 'insuranceRate' | 'upfrontFee' | 'monthlyFee';

export const MAX_OFFERS = 4;
export const MIN_OFFERS = 2;

let nextId = 1;

/** Two example offers, so the page shows a comparison right away. */
export function exampleOffers(): OfferForm[] {
  return [
    { id: nextId++, name: '', rate: 5.4, variable: true, fixedMonths: 36, variableRate: 7.6, insuranceRate: 0.03, upfrontFee: 0, monthlyFee: 0 },
    { id: nextId++, name: '', rate: 6.4, variable: false, fixedMonths: null, variableRate: null, insuranceRate: null, upfrontFee: 500, monthlyFee: 15 }
  ];
}

/** The offers being compared; the loan amount and period come from LoanStore. Kept while the app is open. */
@Injectable({ providedIn: 'root' })
export class OfferStore {
  readonly offers = signal<OfferForm[]>(exampleOffers());
  readonly type = signal<RepaymentType>('annuity');

  update(id: number, changes: Partial<OfferForm>): void {
    this.offers.update(list => list.map(o => o.id === id ? { ...o, ...changes } : o));
  }

  add(): void {
    if (this.offers().length >= MAX_OFFERS) return;
    this.offers.update(list => [...list,
      { id: nextId++, name: '', rate: null, variable: false, fixedMonths: null, variableRate: null, insuranceRate: null, upfrontFee: null, monthlyFee: null }]);
  }

  remove(id: number): void {
    if (this.offers().length <= MIN_OFFERS) return;
    this.offers.update(list => list.filter(o => o.id !== id));
  }

  reset(): void {
    this.offers.set(exampleOffers());
    this.type.set('annuity');
  }
}

/** Fields that are filled in but out of range; the fixed period must end before the loan does. */
export function invalidOfferFields(offer: OfferForm, months: number | null): Set<OfferField> {
  const bad = new Set<OfferField>();
  const rate = offer.rate;
  if (rate !== null && !(rate >= 0 && rate <= 100)) bad.add('rate');
  if (offer.variable) {
    const f = offer.fixedMonths;
    if (f !== null && !(Number.isInteger(f) && f >= 1 && (months === null || f < months))) bad.add('fixedMonths');
    if (offer.variableRate !== null && !(offer.variableRate >= 0 && offer.variableRate <= 100)) bad.add('variableRate');
  }
  if (offer.insuranceRate !== null && !(offer.insuranceRate >= 0 && offer.insuranceRate <= 5)) bad.add('insuranceRate');
  if (offer.upfrontFee !== null && !(offer.upfrontFee >= 0)) bad.add('upfrontFee');
  if (offer.monthlyFee !== null && !(offer.monthlyFee >= 0)) bad.add('monthlyFee');
  return bad;
}
