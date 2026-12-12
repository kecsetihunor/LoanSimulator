import { Injectable, effect, inject, signal } from '@angular/core';
import { CookieService } from '@core/services/cookie.service';
import { RepaymentType } from './loan-engine';
import { Offer } from './offers';
import { RefinanceInput } from './refinance';

/** One side of the comparison as typed in; numbers are null while a field is empty. */
export interface RefinanceLoanForm {
  rate: number | null;
  variable: boolean;
  /** Current loan: months left at the fixed rate. New loan: the fixed period. */
  fixedMonths: number | null;
  variableRate: number | null;
  insuranceRate: number | null;
  monthlyFee: number | null;
}

export interface RefinanceForm {
  type: RepaymentType;
  balance: number | null;
  monthsLeft: number | null;
  current: RefinanceLoanForm & {
    /** Percent of the balance the current bank charges for closing the loan now. */
    earlyFee: number | null;
  };
  next: RefinanceLoanForm & {
    months: number | null;
    /** Granting or analysis fee of the new bank. */
    grantingFee: number | null;
    valuationFee: number | null;
    notaryFee: number | null;
    /** Anything else paid once to move: land registry, broker, mortgage registration. */
    otherFee: number | null;
  };
}

export type RefinanceField = 'balance' | 'monthsLeft' | `current.${keyof RefinanceForm['current']}` | `next.${keyof RefinanceForm['next']}`;

/** A made-up example, so the page shows a result right away. */
export function exampleRefinance(): RefinanceForm {
  return {
    type: 'annuity',
    balance: 200000,
    monthsLeft: 240,
    current: { rate: 7.5, variable: false, fixedMonths: null, variableRate: null, insuranceRate: 0.03, monthlyFee: 10, earlyFee: 0 },
    next: { rate: 5.9, variable: true, fixedMonths: 60, variableRate: 6.9, insuranceRate: 0.03, monthlyFee: 0, months: 240,
      grantingFee: 0, valuationFee: 600, notaryFee: 2500, otherFee: 400 }
  };
}

/** Fields that are filled in but wrong; empty fields are not reported. */
export function invalidRefinanceFields(form: RefinanceForm): Set<RefinanceField> {
  const bad = new Set<RefinanceField>();
  const months = (m: number | null) => m === null || (Number.isInteger(m) && m >= 1 && m <= 480);
  const percent = (v: number | null, max: number) => v === null || (v >= 0 && v <= max);
  const money = (v: number | null) => v === null || v >= 0;
  if (form.balance !== null && !(form.balance > 0)) bad.add('balance');
  if (!months(form.monthsLeft)) bad.add('monthsLeft');
  for (const side of ['current', 'next'] as const) {
    const loan = form[side];
    const period = side === 'current' ? form.monthsLeft : form.next.months;
    if (!percent(loan.rate, 100)) bad.add(`${side}.rate`);
    if (loan.variable) {
      const f = loan.fixedMonths;
      if (f !== null && !(Number.isInteger(f) && f >= 1 && (period === null || f < period))) bad.add(`${side}.fixedMonths`);
      if (!percent(loan.variableRate, 100)) bad.add(`${side}.variableRate`);
    }
    if (!percent(loan.insuranceRate, 5)) bad.add(`${side}.insuranceRate`);
    if (!money(loan.monthlyFee)) bad.add(`${side}.monthlyFee`);
  }
  if (!percent(form.current.earlyFee, 10)) bad.add('current.earlyFee');
  if (!months(form.next.months)) bad.add('next.months');
  for (const fee of ['grantingFee', 'valuationFee', 'notaryFee', 'otherFee'] as const) {
    if (!money(form.next[fee])) bad.add(`next.${fee}`);
  }
  return bad;
}

/** The engine's input, or null while something needed is empty or wrong. */
export function refinanceInput(form: RefinanceForm): RefinanceInput | null {
  if (invalidRefinanceFields(form).size || form.balance === null || form.monthsLeft === null || form.next.months === null) return null;
  const offer = (loan: RefinanceLoanForm, upfrontFee: number, earlyFee: number | null): Offer | null => {
    if (loan.rate === null || (loan.variable && (loan.fixedMonths === null || loan.variableRate === null))) return null;
    return {
      rate: loan.rate,
      fixedMonths: loan.variable ? loan.fixedMonths : null,
      variableRate: loan.variable ? loan.variableRate : null,
      insuranceRate: loan.insuranceRate,
      upfrontFee,
      monthlyFee: loan.monthlyFee,
      earlyFee
    };
  };
  const n = form.next;
  const current = offer(form.current, 0, form.current.earlyFee);
  const next = offer(n, (n.grantingFee ?? 0) + (n.valuationFee ?? 0) + (n.notaryFee ?? 0) + (n.otherFee ?? 0), null);
  if (!current || !next) return null;
  return { balance: form.balance, monthsLeft: form.monthsLeft, type: form.type, current, next, nextMonths: n.months! };
}

const STORAGE_KEY = 'loanRefinance';

/** The refinance comparison, kept while moving between pages and, after cookie consent, in this browser. */
@Injectable({ providedIn: 'root' })
export class RefinanceStore {
  private readonly cookies = inject(CookieService);
  readonly form = signal<RefinanceForm>(this.cookies.hasConsent() ? readSaved() ?? exampleRefinance() : exampleRefinance());

  constructor() {
    effect(() => {
      const data = { version: 1, ...this.form() };
      if (this.cookies.hasConsent()) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
      }
    });
  }

  update(changes: Partial<Pick<RefinanceForm, 'type' | 'balance' | 'monthsLeft'>>): void {
    this.form.update(f => ({ ...f, ...changes }));
  }

  updateCurrent(changes: Partial<RefinanceForm['current']>): void {
    this.form.update(f => ({ ...f, current: { ...f.current, ...changes } }));
  }

  updateNext(changes: Partial<RefinanceForm['next']>): void {
    this.form.update(f => ({ ...f, next: { ...f.next, ...changes } }));
  }

  reset(): void {
    this.form.set(exampleRefinance());
  }
}

function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readSaved(): RefinanceForm | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved?.version !== 1 || typeof saved.current !== 'object' || typeof saved.next !== 'object') return null;
    const base = exampleRefinance();
    const loan = <T extends object>(source: any, template: T): T =>
      Object.fromEntries(Object.entries(template).map(([key, value]) =>
        [key, typeof value === 'boolean' ? source?.[key] === true : number(source?.[key])])) as T;
    return {
      type: saved.type === 'linear' ? 'linear' : 'annuity',
      balance: number(saved.balance),
      monthsLeft: number(saved.monthsLeft),
      current: loan(saved.current, base.current),
      next: loan(saved.next, base.next)
    };
  } catch {
    return null;
  }
}
