import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { CookieService } from '@core/services/cookie.service';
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
  insuranceRate: 0.03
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
    return validateTerms(terms).length ? null : terms;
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
          insurance: saved.insurance === true, insuranceRate: num(saved.insuranceRate) ?? DEFAULT_LOAN.insuranceRate
        };
      }
      // Cookie written by the previous version of the app.
      return {
        amount: num(saved.amount), months: num(saved.period), rate: num(saved.rate),
        variable: num(saved.fixedPeriod) !== null && num(saved.variableRate) !== null,
        fixedMonths: num(saved.fixedPeriod) ?? DEFAULT_LOAN.fixedMonths,
        variableRate: num(saved.variableRate) ?? DEFAULT_LOAN.variableRate,
        insurance: num(saved.insuranceRate) !== null,
        insuranceRate: num(saved.insuranceRate) ?? DEFAULT_LOAN.insuranceRate
      };
    } catch {
      return { ...DEFAULT_LOAN };
    }
  }
}
