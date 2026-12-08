import { TestBed } from '@angular/core/testing';
import { CookieService } from '@core/services/cookie.service';
import { clearCookies } from '@app/testing/clear-cookies';
import { DEFAULT_LOAN, LoanStore, RepaymentForm, expandRepayment, invalidRepaymentFields, newRepayment } from './loan-store';

/** The repayment form without the generated ids, for comparing. */
const plain = (r: RepaymentForm) => ({ ...r, items: r.items.map(({ id, ...item }) => item) });
const DEFAULT_PLAIN = { type: 'annuity', effect: 'period', items: [{ amount: 20000, afterMonth: 12, every: 0, until: null }] };

describe('LoanStore', () => {
  beforeEach(() => clearCookies());
  afterEach(() => clearCookies());

  function create(): LoanStore {
    return TestBed.inject(LoanStore);
  }

  it('starts with the defaults and valid terms', () => {
    const store = create();
    expect(store.loan()).toEqual(DEFAULT_LOAN);
    expect(plain(store.repayment())).toEqual(DEFAULT_PLAIN);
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

    store.updateRepayment({ effect: 'payment' });
    store.updateItem(store.repayment().items[0].id, { afterMonth: 0 });
    expect(store.extraPayments()).toEqual([{ afterMonth: 0, amount: 20000, effect: 'payment' }]);
  });

  it('has no extra payment when the month is outside the loan or the amount is not positive', () => {
    const store = create();
    const id = store.repayment().items[0].id;
    store.updateItem(id, { afterMonth: 300 });
    expect(store.extraPayments()).toBeNull();
    store.updateItem(id, { afterMonth: 1.5 });
    expect(store.extraPayments()).toBeNull();
    store.updateItem(id, { afterMonth: 12, amount: 0 });
    expect(store.extraPayments()).toBeNull();
  });

  it('repeats a monthly or yearly repayment until its last month or the end of the loan', () => {
    const months = (item: Parameters<typeof expandRepayment>[0], loan = 300) => expandRepayment(item, loan, 'period').map(p => p.afterMonth);
    expect(months(newRepayment({ amount: 500, afterMonth: 3, every: 1, until: 6 }))).toEqual([3, 4, 5, 6]);
    expect(months(newRepayment({ amount: 500, afterMonth: 290, every: 1 }))).toHaveLength(10);
    // Every March of a loan whose first payment is in January: after months 3, 15, 27 ...
    expect(months(newRepayment({ amount: 10000, afterMonth: 3, every: 12 }), 40)).toEqual([3, 15, 27, 39]);
    expect(months(newRepayment({ amount: 10000, afterMonth: 3, every: 12, until: 20 }))).toEqual([3, 15]);
    // A last month before the first one is wrong, and nothing is repaid.
    expect(months(newRepayment({ amount: 500, afterMonth: 10, every: 1, until: 5 }))).toEqual([]);
  });

  it('repeats a repayment every few months, like every quarter', () => {
    const months = (item: Parameters<typeof expandRepayment>[0], loan = 300) => expandRepayment(item, loan, 'period').map(p => p.afterMonth);
    expect(months(newRepayment({ amount: 3000, afterMonth: 3, every: 3, custom: true, until: 15 }))).toEqual([3, 6, 9, 12, 15]);
    expect(months(newRepayment({ amount: 3000, afterMonth: 6, every: 6, custom: true }), 30)).toEqual([6, 12, 18, 24]);
    // The interval is still empty: nothing yet, and nothing reported as wrong.
    expect(months(newRepayment({ amount: 3000, afterMonth: 3, every: null, custom: true }))).toEqual([]);
    expect(invalidRepaymentFields(newRepayment({ every: null, custom: true }), 300).size).toBe(0);
    // A typed-in interval is a whole number of months, at least 1 and shorter than the loan.
    for (const every of [0, 2.5, 300]) {
      expect(invalidRepaymentFields(newRepayment({ every, custom: true }), 300).has('every')).toBe(true);
    }
  });

  it('adds every valid repayment and skips the incomplete ones', () => {
    const store = create();
    store.addItem();
    const [first, second] = store.repayment().items;
    expect(store.extraPayments()).toHaveLength(1);
    store.updateItem(second.id, { amount: 500, afterMonth: 1, every: 1, until: 12 });
    expect(store.extraPayments()!.map(p => p.afterMonth)).toEqual([12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    store.removeItem(first.id);
    expect(store.extraPayments()).toHaveLength(12);
    // The last repayment stays.
    store.removeItem(second.id);
    expect(store.repayment().items).toHaveLength(1);
  });

  it('round-trips the loan and the repayment through a shared link', () => {
    const store = TestBed.inject(LoanStore);
    store.update({ amount: 123456.78, months: 60, rate: 5.25, insurance: true, startMonth: '2025-03' });
    store.updateRepayment({ type: 'linear', effect: 'payment' });
    store.updateItem(store.repayment().items[0].id, { amount: 50000, afterMonth: 2 });
    store.addItem();
    store.updateItem(store.repayment().items[1].id, { amount: 500, afterMonth: 3, every: 1, until: 40 });
    const params = store.linkParams(true);
    expect(decodeURIComponent(params.toString())).toBe('a=123456.78&n=60&r=5.25&i=0.03&s=2025-03&t=d&x=50000~2~0~&x=500~3~1~40&e=r');

    store.reset();
    expect(store.applyLink(params)).toBe(true);
    expect(store.loan()).toEqual({ ...DEFAULT_LOAN, amount: 123456.78, months: 60, rate: 5.25, insurance: true, startMonth: '2025-03' });
    expect(plain(store.repayment())).toEqual({ type: 'linear', effect: 'payment', items: [
      { amount: 50000, afterMonth: 2, every: 0, until: null },
      { amount: 500, afterMonth: 3, every: 1, until: 40 }
    ] });
  });

  it('keeps an interval of a few months in a shared link', () => {
    const store = TestBed.inject(LoanStore);
    store.update({ amount: 100000, months: 120, rate: 6 });
    store.updateItem(store.repayment().items[0].id, { amount: 3000, afterMonth: 3, every: 3, custom: true });
    store.addItem();
    store.updateItem(store.repayment().items[1].id, { amount: 1000, afterMonth: 1, every: null, custom: true });
    const params = store.linkParams(true);
    expect(params.getAll('x')).toEqual(['3000~3~3~', '1000~1~~']);

    store.reset();
    store.applyLink(params);
    expect(plain(store.repayment()).items).toEqual([
      { amount: 3000, afterMonth: 3, every: 3, custom: true, until: null },
      { amount: 1000, afterMonth: 1, every: null, custom: true, until: null }
    ]);
  });

  it('still opens links made before several repayments existed', () => {
    const store = create();
    store.applyLink(new URLSearchParams('a=100000&n=120&r=6&t=e&x=15000&m=24&e=r'));
    expect(plain(store.repayment())).toEqual({ type: 'annuity', effect: 'payment', items: [{ amount: 15000, afterMonth: 24, every: 0, until: null }] });
  });

  it('leaves the repayment alone for a calculator link and ignores links without a loan', () => {
    const store = TestBed.inject(LoanStore);
    store.update({ variable: true, fixedMonths: 60, variableRate: 7 });
    const params = store.linkParams(false);
    expect(params.has('x')).toBe(false);
    store.reset();
    store.applyLink(params);
    expect(store.loan()).toMatchObject({ variable: true, fixedMonths: 60, variableRate: 7, insurance: false });
    expect(plain(store.repayment())).toEqual(DEFAULT_PLAIN);
    expect(store.applyLink(new URLSearchParams('utm_source=x'))).toBe(false);
    expect(store.applyLink(new URLSearchParams('a=1&n=2&r=3&s=nonsense'))).toBe(true);
    expect(store.loan().startMonth).toBe(DEFAULT_LOAN.startMonth);
  });

  it('resets both forms', () => {
    const store = create();
    store.update({ amount: 1, variable: true });
    store.updateItem(store.repayment().items[0].id, { amount: 5 });
    store.reset();
    expect(store.loan()).toEqual(DEFAULT_LOAN);
    expect(plain(store.repayment())).toEqual(DEFAULT_PLAIN);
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
