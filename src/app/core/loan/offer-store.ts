import { Injectable, effect, inject, signal } from '@angular/core';
import { CookieService } from '@core/services/cookie.service';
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

export type OfferField = 'rate' | 'fixedMonths' | 'variableRate' | 'insuranceRate' | 'upfrontFee' | 'monthlyFee' | 'earlyFee';

export const MAX_OFFERS = 4;
export const MIN_OFFERS = 2;

let nextId = 1;

/** Two example offers, so the page shows a comparison right away. */
export function exampleOffers(): OfferForm[] {
  return [
    { id: nextId++, name: '', rate: 5.4, variable: true, fixedMonths: 36, variableRate: 7.6, insuranceRate: 0.03, upfrontFee: 0, monthlyFee: 0, earlyFee: null },
    { id: nextId++, name: '', rate: 6.4, variable: false, fixedMonths: null, variableRate: null, insuranceRate: null, upfrontFee: 500, monthlyFee: 15, earlyFee: null }
  ];
}

const STORAGE_KEY = 'loanOffers';

/**
 * The offers being compared; the loan amount and period come from LoanStore.
 * Saved in this browser only after cookie consent, like the loan.
 */
@Injectable({ providedIn: 'root' })
export class OfferStore {
  private readonly cookies = inject(CookieService);
  readonly offers = signal<OfferForm[]>(exampleOffers());
  readonly type = signal<RepaymentType>('annuity');

  constructor() {
    const saved = this.cookies.hasConsent() ? readSaved() : null;
    if (saved) {
      this.offers.set(saved.offers);
      this.type.set(saved.type);
    }
    effect(() => {
      const data = { version: 1, type: this.type(), offers: this.offers().map(({ id, ...rest }) => rest) };
      if (this.cookies.hasConsent()) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
      }
    });
  }

  /** The offers as query parameters: `ot` for the payment type and one `o` per offer. */
  linkParams(): URLSearchParams {
    const params = new URLSearchParams();
    params.set('ot', this.type() === 'annuity' ? 'e' : 'd');
    const n = (v: number | null | undefined) => v === null || v === undefined ? '' : String(v);
    for (const o of this.offers()) {
      params.append('o', [n(o.rate), o.variable ? n(o.fixedMonths) : '', o.variable ? n(o.variableRate) : '',
        n(o.insuranceRate), n(o.upfrontFee), n(o.monthlyFee), n(o.earlyFee), o.name].join('~'));
    }
    return params;
  }

  /** Fills the offers from a shared link; returns whether it held any. */
  applyLink(params: URLSearchParams): boolean {
    const offers = params.getAll('o').slice(0, MAX_OFFERS).map(parseOffer);
    if (!offers.length) return false;
    while (offers.length < MIN_OFFERS) offers.push(emptyOffer());
    this.offers.set(offers);
    this.type.set(params.get('ot') === 'd' ? 'linear' : 'annuity');
    return true;
  }

  update(id: number, changes: Partial<OfferForm>): void {
    this.offers.update(list => list.map(o => o.id === id ? { ...o, ...changes } : o));
  }

  add(): void {
    if (this.offers().length >= MAX_OFFERS) return;
    this.offers.update(list => [...list, emptyOffer()]);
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
  if (offer.earlyFee != null && !(offer.earlyFee >= 0 && offer.earlyFee <= 10)) bad.add('earlyFee');
  return bad;
}

function emptyOffer(): OfferForm {
  return { id: nextId++, name: '', rate: null, variable: false, fixedMonths: null, variableRate: null,
    insuranceRate: null, upfrontFee: null, monthlyFee: null, earlyFee: null };
}

function number(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** "rate~fixed~variable~insurance~upfront~monthly~early~name"; the name comes last so it may contain "~". */
function parseOffer(text: string): OfferForm {
  const [rate, fixed, variable, insurance, upfront, monthly, early, ...name] = text.split('~');
  const fixedMonths = number(fixed);
  return { ...emptyOffer(), name: name.join('~').slice(0, 60), rate: number(rate), variable: fixedMonths !== null,
    fixedMonths, variableRate: number(variable), insuranceRate: number(insurance), upfrontFee: number(upfront),
    monthlyFee: number(monthly), earlyFee: number(early) };
}

function readSaved(): { type: RepaymentType; offers: OfferForm[] } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved?.version !== 1 || !Array.isArray(saved.offers)) return null;
    const offers: OfferForm[] = saved.offers.slice(0, MAX_OFFERS).map((o: any) => ({
      ...emptyOffer(), name: typeof o.name === 'string' ? o.name.slice(0, 60) : '', variable: o.variable === true,
      rate: number(o.rate), fixedMonths: number(o.fixedMonths), variableRate: number(o.variableRate),
      insuranceRate: number(o.insuranceRate), upfrontFee: number(o.upfrontFee), monthlyFee: number(o.monthlyFee), earlyFee: number(o.earlyFee)
    }));
    if (offers.length < MIN_OFFERS) return null;
    return { type: saved.type === 'linear' ? 'linear' : 'annuity', offers };
  } catch {
    return null;
  }
}
