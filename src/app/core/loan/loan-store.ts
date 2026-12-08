import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { CookieService } from '@core/services/cookie.service';
import { START_MONTH, nextMonth } from '@app/shared/format/format';
import { ExtraPayment, LoanTerms, RepaymentEffect, RepaymentType, validateTerms } from './loan-engine';

/** What the visitor typed. Numbers are null while a field is empty or unreadable. */
export interface LoanForm {
  amount: number | null;
  months: number | null;
  rate: number | null;
  variable: boolean;
  fixedMonths: number | null;
  variableRate: number | null;
  insurance: boolean;
  insuranceRate: number | null;
  /** Month of the first payment, "2027-01"; only used to show dates. */
  startMonth: string;
}

/**
 * How often a repayment is made, in months: 0 = once, 1 = every month, 12 = every year, or any other number of
 * months (3 = every quarter). null while a typed-in interval is still empty.
 */
export type RepaymentEvery = number | null;

/** One repayment as typed in; a recurring one repeats from `afterMonth` until `until` (or the end of the loan). */
export interface RepaymentItem {
  id: number;
  amount: number | null;
  /** 0 = before the first payment. */
  afterMonth: number | null;
  every: RepaymentEvery;
  /** The interval is typed in ("every 3 months") rather than picked as monthly or yearly. */
  custom?: boolean;
  /** Last month of a recurring repayment; null = until the loan ends. */
  until: number | null;
}

export interface RepaymentForm {
  type: RepaymentType;
  effect: RepaymentEffect;
  items: RepaymentItem[];
}

export type RepaymentField = 'amount' | 'afterMonth' | 'every' | 'until';

export const MAX_REPAYMENTS = 10;

let nextRepaymentId = 1;

export function newRepayment(changes: Partial<Omit<RepaymentItem, 'id'>> = {}): RepaymentItem {
  return { id: nextRepaymentId++, amount: null, afterMonth: null, every: 0, until: null, ...changes };
}

/** Fields that are filled in but wrong; empty fields are not reported. */
export function invalidRepaymentFields(item: RepaymentItem, months: number | null): Set<RepaymentField> {
  const bad = new Set<RepaymentField>();
  const inLoan = (m: number) => Number.isInteger(m) && m >= 0 && (months === null || m < months);
  if (item.amount !== null && !(item.amount > 0)) bad.add('amount');
  if (item.afterMonth !== null && !inLoan(item.afterMonth)) bad.add('afterMonth');
  // A typed-in interval is a whole number of months shorter than the loan.
  if (item.custom && item.every !== null && !(Number.isInteger(item.every) && item.every >= 1 && (months === null || item.every < months))) {
    bad.add('every');
  }
  if (item.every !== 0 && item.until !== null && !(inLoan(item.until) && (item.afterMonth === null || item.until >= item.afterMonth))) {
    bad.add('until');
  }
  return bad;
}

/** The engine's payments for one repayment, or an empty list while it is incomplete or wrong. */
export function expandRepayment(item: RepaymentItem, months: number, effect: RepaymentEffect): ExtraPayment[] {
  if (item.amount === null || item.afterMonth === null || item.every === null || invalidRepaymentFields(item, months).size) return [];
  const last = item.every ? item.until ?? months - 1 : item.afterMonth;
  const step = item.every || 1;
  const payments: ExtraPayment[] = [];
  for (let month = item.afterMonth; month <= last; month += step) {
    payments.push({ afterMonth: month, amount: item.amount, effect });
  }
  return payments;
}

export const DEFAULT_LOAN: LoanForm = {
  amount: 250000,
  months: 300,
  rate: 5.5,
  variable: false,
  fixedMonths: 36,
  variableRate: 6.5,
  insurance: false,
  insuranceRate: 0.03,
  startMonth: nextMonth()
};

export function defaultRepayment(): RepaymentForm {
  return { type: 'annuity', effect: 'period', items: [newRepayment({ amount: 20000, afterMonth: 12 })] };
}

export type LoanField = 'amount' | 'months' | 'rate' | 'fixedMonths' | 'variableRate' | 'insuranceRate';

const COOKIE = 'loanData';

/**
 * The loan the visitor is working on, shared by every page so values carry over.
 * Saved in a cookie only after cookie consent.
 */
@Injectable({ providedIn: 'root' })
export class LoanStore {
  private readonly cookies = inject(CookieService);

  readonly loan = signal<LoanForm>(this.restore());
  readonly repayment = signal<RepaymentForm>(defaultRepayment());

  /** Terms for the engine, or null while something is missing or invalid. */
  readonly terms = computed<LoanTerms | null>(() => {
    const f = this.loan();
    if (f.amount === null || f.months === null || f.rate === null) return null;
    const terms: LoanTerms = {
      amount: f.amount,
      months: f.months,
      annualRate: f.rate,
      variable: f.variable && f.fixedMonths !== null && f.variableRate !== null
        ? { fixedMonths: f.fixedMonths, annualRate: f.variableRate }
        : null,
      insuranceRate: f.insurance ? f.insuranceRate : null
    };
    if (f.variable && !terms.variable) return null;
    if (f.insurance && terms.insuranceRate === null) return null;
    // A field shown as wrong (a rate over 100%, say) must not still feed the results.
    return this.invalid().size || validateTerms(terms).length ? null : terms;
  });

  /** Fields that are filled in but out of range (empty fields are not reported). */
  readonly invalid = computed<Set<LoanField>>(() => {
    const f = this.loan();
    const bad = new Set<LoanField>();
    if (f.amount !== null && !(f.amount > 0)) bad.add('amount');
    if (f.months !== null && !(Number.isInteger(f.months) && f.months >= 1 && f.months <= 480)) bad.add('months');
    if (f.rate !== null && !(f.rate >= 0 && f.rate <= 100)) bad.add('rate');
    if (f.variable && f.fixedMonths !== null &&
        !(Number.isInteger(f.fixedMonths) && f.fixedMonths >= 1 && (f.months === null || f.fixedMonths <= f.months))) bad.add('fixedMonths');
    if (f.variable && f.variableRate !== null && !(f.variableRate >= 0 && f.variableRate <= 100)) bad.add('variableRate');
    if (f.insurance && f.insuranceRate !== null && !(f.insuranceRate >= 0 && f.insuranceRate <= 5)) bad.add('insuranceRate');
    return bad;
  });

  /** Every repayment that is complete and valid, as the engine's payments; null when there is none. */
  readonly extraPayments = computed<ExtraPayment[] | null>(() => {
    const r = this.repayment();
    const months = this.loan().months;
    if (!months) return null;
    const payments = r.items.flatMap(item => expandRepayment(item, months, r.effect));
    return payments.length ? payments : null;
  });

  constructor() {
    effect(() => {
      const loan = this.loan();
      if (this.cookies.hasConsent()) {
        this.cookies.setCookie(COOKIE, JSON.stringify({ version: 2, ...loan }), 30);
      }
    });
  }

  update(changes: Partial<LoanForm>): void {
    this.loan.update(current => ({ ...current, ...changes }));
  }

  updateRepayment(changes: Partial<Pick<RepaymentForm, 'type' | 'effect'>>): void {
    this.repayment.update(current => ({ ...current, ...changes }));
  }

  updateItem(id: number, changes: Partial<Omit<RepaymentItem, 'id'>>): void {
    this.repayment.update(r => ({ ...r, items: r.items.map(item => item.id === id ? { ...item, ...changes } : item) }));
  }

  addItem(): void {
    this.repayment.update(r => r.items.length >= MAX_REPAYMENTS ? r : { ...r, items: [...r.items, newRepayment()] });
  }

  removeItem(id: number): void {
    this.repayment.update(r => r.items.length <= 1 ? r : { ...r, items: r.items.filter(item => item.id !== id) });
  }

  /** The loan (and, for the repayment page, the repayment) as query parameters for a shareable link. */
  linkParams(withRepayment: boolean): URLSearchParams {
    const f = this.loan();
    const params = new URLSearchParams();
    const set = (key: string, value: number | string | null) => { if (value !== null) params.set(key, String(value)); };
    set('a', f.amount);
    set('n', f.months);
    set('r', f.rate);
    if (f.variable) { set('f', f.fixedMonths); set('v', f.variableRate); }
    if (f.insurance) set('i', f.insuranceRate);
    set('s', f.startMonth);
    if (withRepayment) {
      const r = this.repayment();
      params.set('t', r.type === 'annuity' ? 'e' : 'd');
      // One "x" per repayment: amount~afterMonth~every~until, empty where not filled in.
      const n = (v: number | null) => v === null ? '' : String(v);
      for (const item of r.items) {
        params.append('x', [n(item.amount), n(item.afterMonth), n(item.every), item.every !== 0 ? n(item.until) : ''].join('~'));
      }
      params.set('e', r.effect === 'period' ? 'p' : 'r');
    }
    return params;
  }

  /** Fills the forms from a shared link; returns whether it held a loan. */
  applyLink(params: URLSearchParams): boolean {
    const num = (key: string) => {
      const value = params.get(key);
      return value !== null && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
    };
    if (num('a') === null || num('n') === null || num('r') === null) return false;
    this.loan.set({
      amount: num('a'), months: num('n'), rate: num('r'),
      variable: num('f') !== null && num('v') !== null,
      fixedMonths: num('f') ?? DEFAULT_LOAN.fixedMonths, variableRate: num('v') ?? DEFAULT_LOAN.variableRate,
      insurance: num('i') !== null, insuranceRate: num('i') ?? DEFAULT_LOAN.insuranceRate,
      startMonth: month(params.get('s'))
    });
    if (params.has('x')) {
      const items = params.getAll('x').slice(0, MAX_REPAYMENTS).map(text => {
        const parts = text.split('~');
        const [amount, afterMonth, every, until] = parts.map(part => part.trim() === '' ? null : Number(part));
        const value = (v: number | null | undefined) => v !== null && v !== undefined && Number.isFinite(v) ? v : null;
        const custom = (every === null && parts.length > 2) || (Number.isInteger(every) && every! > 1 && every !== 12);
        return newRepayment({
          ...(custom ? { custom } : {}),
          amount: value(amount),
          // Links made before several repayments existed carry the month in "m".
          afterMonth: text.includes('~') ? value(afterMonth) : num('m') ?? 12,
          // Any whole number of months repeats; an empty interval is a typed-in one not filled in yet.
          every: every === null && parts.length > 2 ? null : Number.isInteger(every) && every! > 0 ? every! : 0,
          until: value(until)
        });
      });
      this.repayment.set({
        type: params.get('t') === 'd' ? 'linear' : 'annuity',
        effect: params.get('e') === 'r' ? 'payment' : 'period',
        items
      });
    }
    return true;
  }

  reset(): void {
    this.loan.set({ ...DEFAULT_LOAN });
    this.repayment.set(defaultRepayment());
  }

  private restore(): LoanForm {
    if (!this.cookies.hasConsent()) return { ...DEFAULT_LOAN };
    try {
      const saved = JSON.parse(this.cookies.getCookie(COOKIE) ?? 'null');
      if (!saved || typeof saved !== 'object') return { ...DEFAULT_LOAN };
      const num = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
      if (saved.version === 2) {
        return {
          amount: num(saved.amount), months: num(saved.months), rate: num(saved.rate),
          variable: saved.variable === true, fixedMonths: num(saved.fixedMonths) ?? DEFAULT_LOAN.fixedMonths,
          variableRate: num(saved.variableRate) ?? DEFAULT_LOAN.variableRate,
          insurance: saved.insurance === true, insuranceRate: num(saved.insuranceRate) ?? DEFAULT_LOAN.insuranceRate,
          startMonth: month(saved.startMonth)
        };
      }
      // Cookie written by the previous version of the app.
      return {
        amount: num(saved.amount), months: num(saved.period), rate: num(saved.rate),
        variable: num(saved.fixedPeriod) !== null && num(saved.variableRate) !== null,
        fixedMonths: num(saved.fixedPeriod) ?? DEFAULT_LOAN.fixedMonths,
        variableRate: num(saved.variableRate) ?? DEFAULT_LOAN.variableRate,
        insurance: num(saved.insuranceRate) !== null,
        insuranceRate: num(saved.insuranceRate) ?? DEFAULT_LOAN.insuranceRate,
        startMonth: DEFAULT_LOAN.startMonth
      };
    } catch {
      return { ...DEFAULT_LOAN };
    }
  }
}

function month(value: unknown): string {
  return typeof value === 'string' && START_MONTH.test(value) ? value : DEFAULT_LOAN.startMonth;
}
