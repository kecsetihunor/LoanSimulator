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

export interface RepaymentForm {
  type: RepaymentType;
  amount: number | null;
  /** 0 = before the first payment. */
  afterMonth: number | null;
  effect: RepaymentEffect;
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

export const DEFAULT_REPAYMENT: RepaymentForm = {
  type: 'annuity',
  amount: 20000,
  afterMonth: 12,
  effect: 'period'
};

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
  readonly repayment = signal<RepaymentForm>({ ...DEFAULT_REPAYMENT });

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

  readonly extraPayments = computed<ExtraPayment[] | null>(() => {
    const r = this.repayment();
    const months = this.loan().months ?? 0;
    if (r.amount === null || !(r.amount > 0) || r.afterMonth === null) return null;
    if (!Number.isInteger(r.afterMonth) || r.afterMonth < 0 || r.afterMonth >= months) return null;
    return [{ afterMonth: r.afterMonth, amount: r.amount, effect: r.effect }];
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

  updateRepayment(changes: Partial<RepaymentForm>): void {
    this.repayment.update(current => ({ ...current, ...changes }));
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
      set('x', r.amount);
      set('m', r.afterMonth);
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
      this.repayment.set({
        type: params.get('t') === 'd' ? 'linear' : 'annuity',
        amount: num('x'),
        afterMonth: num('m') ?? DEFAULT_REPAYMENT.afterMonth,
        effect: params.get('e') === 'r' ? 'payment' : 'period'
      });
    }
    return true;
  }

  reset(): void {
    this.loan.set({ ...DEFAULT_LOAN });
    this.repayment.set({ ...DEFAULT_REPAYMENT });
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
