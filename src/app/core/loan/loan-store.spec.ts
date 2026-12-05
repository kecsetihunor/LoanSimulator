import { TestBed } from '@angular/core/testing';
import { CookieService } from '@core/services/cookie.service';
import { clearCookies } from '@app/testing/clear-cookies';
import { DEFAULT_LOAN, DEFAULT_REPAYMENT, LoanStore } from './loan-store';

describe('LoanStore', () => {
  beforeEach(() => clearCookies());
  afterEach(() => clearCookies());

  function create(): LoanStore {
    return TestBed.inject(LoanStore);
  }

  it('starts with the defaults and valid terms', () => {
    const store = create();
    expect(store.loan()).toEqual(DEFAULT_LOAN);
    expect(store.repayment()).toEqual(DEFAULT_REPAYMENT);
    expect(store.terms()).toEqual({ amount: 250000, months: 300, annualRate: 5.5, variable: null, insuranceRate: null });
  });

  it('adds the variable rate and insurance only when switched on', () => {
    const store = create();
    store.update({ variable: true, insurance: true });
    expect(store.terms()).toEqual({
      amount: 250000, months: 300, annualRate: 5.5,
      variable: { fixedMonths: 36, annualRate: 6.5 }, insuranceRate: 0.03
    });
  });

  it('has no terms while a field is empty, without marking it invalid', () => {
    const store = create();
    store.update({ amount: null });
    expect(store.terms()).toBeNull();
    expect(store.invalid().size).toBe(0);

    store.update({ amount: 1000, variable: true, variableRate: null });
    expect(store.terms()).toBeNull();
  });

  it('marks out-of-range fields', () => {
    const store = create();
    store.update({ amount: -1, months: 481, rate: 101 });
    expect([...store.invalid()].sort()).toEqual(['amount', 'months', 'rate']);
    expect(store.terms()).toBeNull();

    store.update({ amount: 1000, months: 12.5, rate: 5 });
    expect([...store.invalid()]).toEqual(['months']);

    store.update({ months: 24, variable: true, fixedMonths: 30, insurance: true, insuranceRate: 6 });
    expect([...store.invalid()].sort()).toEqual(['fixedMonths', 'insuranceRate']);
  });

  it('has no terms while a field is marked out of range', () => {
    const store = create();
    for (const change of [{ rate: 150 }, { insurance: true, insuranceRate: 8 }, { variable: true, variableRate: 120 }]) {
      store.reset();
      store.update(change);
      expect(store.invalid().size).toBe(1);
      expect(store.terms()).toBeNull();
    }
  });

  it('ignores fields of switched-off options when validating', () => {
    const store = create();
    store.update({ variable: false, fixedMonths: -5, insurance: false, insuranceRate: 99 });
    expect(store.invalid().size).toBe(0);
    expect(store.terms()).not.toBeNull();
  });

  it('turns the repayment form into an extra payment', () => {
    const store = create();
    expect(store.extraPayments()).toEqual([{ afterMonth: 12, amount: 20000, effect: 'period' }]);

    store.updateRepayment({ effect: 'payment', afterMonth: 0 });
    expect(store.extraPayments()).toEqual([{ afterMonth: 0, amount: 20000, effect: 'payment' }]);
  });

  it('has no extra payment when the month is outside the loan or the amount is not positive', () => {
    const store = create();
    store.updateRepayment({ afterMonth: 300 });
    expect(store.extraPayments()).toBeNull();
    store.updateRepayment({ afterMonth: 1.5 });
    expect(store.extraPayments()).toBeNull();
    store.updateRepayment({ afterMonth: 12, amount: 0 });
    expect(store.extraPayments()).toBeNull();
  });

  it('round-trips the loan and the repayment through a shared link', () => {
    const store = TestBed.inject(LoanStore);
    store.update({ amount: 141083.16, months: 68, rate: 4.64, insurance: true, startMonth: '2026-03' });
    store.updateRepayment({ type: 'linear', amount: 50000, afterMonth: 2, effect: 'payment' });
    const params = store.linkParams(true);
    expect(params.toString()).toBe('a=141083.16&n=68&r=4.64&i=0.03&s=2026-03&t=d&x=50000&m=2&e=r');

    store.reset();
    expect(store.applyLink(params)).toBe(true);
    expect(store.loan()).toEqual({ ...DEFAULT_LOAN, amount: 141083.16, months: 68, rate: 4.64, insurance: true, startMonth: '2026-03' });
    expect(store.repayment()).toEqual({ type: 'linear', amount: 50000, afterMonth: 2, effect: 'payment' });
  });

  it('leaves the repayment alone for a calculator link and ignores links without a loan', () => {
    const store = TestBed.inject(LoanStore);
    store.update({ variable: true, fixedMonths: 60, variableRate: 7 });
    const params = store.linkParams(false);
    expect(params.has('x')).toBe(false);
    store.reset();
    store.applyLink(params);
    expect(store.loan()).toMatchObject({ variable: true, fixedMonths: 60, variableRate: 7, insurance: false });
    expect(store.repayment()).toEqual(DEFAULT_REPAYMENT);
    expect(store.applyLink(new URLSearchParams('utm_source=x'))).toBe(false);
    expect(store.applyLink(new URLSearchParams('a=1&n=2&r=3&s=nonsense'))).toBe(true);
    expect(store.loan().startMonth).toBe(DEFAULT_LOAN.startMonth);
  });

  it('resets both forms', () => {
    const store = create();
    store.update({ amount: 1, variable: true });
    store.updateRepayment({ amount: 5 });
    store.reset();
    expect(store.loan()).toEqual(DEFAULT_LOAN);
    expect(store.repayment()).toEqual(DEFAULT_REPAYMENT);
  });

  describe('cookie', () => {
    it('does not save anything without consent', () => {
      const store = create();
      store.update({ amount: 1000 });
      TestBed.tick();
      expect(TestBed.inject(CookieService).getCookie('loanData')).toBeNull();
    });

    it('saves and restores the loan after consent', () => {
      const cookies = TestBed.inject(CookieService);
      cookies.giveConsent();
      const store = create();
      store.update({ amount: 123456, insurance: true });
      TestBed.tick();

      const saved = JSON.parse(cookies.getCookie('loanData')!);
      expect(saved).toEqual({ version: 2, ...DEFAULT_LOAN, amount: 123456, insurance: true });

      TestBed.resetTestingModule();
      expect(create().loan()).toEqual({ ...DEFAULT_LOAN, amount: 123456, insurance: true });
    });

    it('reads the cookie written by the previous version of the app', () => {
      const cookies = TestBed.inject(CookieService);
      cookies.giveConsent();
      cookies.setCookie('loanData', JSON.stringify({ amount: 50000, period: 60, rate: 7, fixedPeriod: 12, variableRate: 8, insuranceRate: 0.05 }), 1);
      expect(create().loan()).toEqual({
        amount: 50000, months: 60, rate: 7, variable: true, fixedMonths: 12, variableRate: 8, insurance: true, insuranceRate: 0.05,
        startMonth: DEFAULT_LOAN.startMonth
      });
    });

    it('falls back to the defaults when the cookie is broken', () => {
      const cookies = TestBed.inject(CookieService);
      cookies.giveConsent();
      cookies.setCookie('loanData', '{not json', 1);
      expect(create().loan()).toEqual(DEFAULT_LOAN);
    });
  });
});
