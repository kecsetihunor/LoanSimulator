import { Component, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LoanStore } from '@core/loan/loan-store';
import { MyLoanData, followSchedule, isMyLoanData, nextScheduled, summarize, yearlyTotals } from '@core/my-loan/my-loan.model';
import { daysBetween, localToday, nextWorkingDay, orthodoxEaster } from '@core/my-loan/working-days';
import { MyLoanService } from '@core/my-loan/my-loan.service';
import { MY_LOAN_TODAY, MyLoanPage } from './my-loan.page';

/** Made-up history: a loan refinanced by a second one, which is still open. */
const DATA: MyLoanData = {
  version: 1,
  currency: 'RON',
  asOf: '2024-03-10',
  goal: '2025-12-10',
  loans: [
    { id: 1, bank: 'Bank A', type: 'variable', start: '2023-01-10', end: '2023-12-20', amount: 10000 },
    { id: 2, bank: 'Bank B', type: 'fixed', start: '2023-12-20', end: null, amount: 8500 }
  ],
  events: [
    { d: '2023-01-10', loan: 1, kind: 'draw', amount: 10000, bal: 10000 },
    { d: '2023-02-10', loan: 1, kind: 'payment', amount: 150, principal: 100, interest: 50, bal: 9900 },
    { d: '2023-06-15', loan: 1, kind: 'prepayment', amount: 1000, principal: 1000, bal: 8900 },
    { d: '2023-12-20', loan: 1, kind: 'close', amount: 8530, principal: 8500, interest: 30, bal: 0 },
    { d: '2023-12-20', loan: 2, kind: 'draw', amount: 8500, bal: 8500 },
    { d: '2024-01-10', loan: 2, kind: 'payment', amount: 140, principal: 100, interest: 40, bal: 8400 },
    { d: '2024-03-10', loan: 2, kind: 'prepayment', amount: 2000, principal: 2000, bal: 6400 }
  ],
  insurance: [{ d: '2023-02-10', loan: 1, amount: 10 }, { d: '2024-01-10', loan: 2, amount: 8 }],
  projection: [{ d: '2024-04-10', bal: 6300 }, { d: '2029-03-10', bal: 0 }],
  rates: [
    { loan: 1, from: '2023-01-10', to: '2023-12-20', rate: 6 },
    { loan: 2, from: '2023-12-20', to: '2025-12-20', rate: 5.5 },
    { loan: 2, from: '2025-12-20', to: '2029-03-10', rate: 7, margin: 2, index: 5, projected: true }
  ]
};

/** The same history with the bank's schedule for the open loan instead of a projection. */
const SCHEDULED: MyLoanData = {
  ...DATA,
  projection: undefined,
  schedule: {
    loan: 2,
    rows: [
      { d: '2024-04-11', principal: 100, interest: 30, insurance: 6, bal: 6300 },
      { d: '2024-05-13', principal: 100, interest: 29, insurance: 5.9, bal: 6200 },
      { d: '2024-06-11', principal: 100, interest: 28, insurance: 5.8, bal: 6100 }
    ]
  }
};

const text = (el: Element) => el.textContent!.replace(/[ \t\r\n]+/g, ' ').trim();

describe('my loan model', () => {
  it('sums each year without the principal moved by refinancing', () => {
    expect(yearlyTotals(DATA)).toEqual([
      { year: '2023', principal: 100, prepayment: 1000, interest: 80, insurance: 10, total: 1190 },
      { year: '2024', principal: 100, prepayment: 2000, interest: 40, insurance: 8, total: 2148 }
    ]);
  });

  it('gives the totals and the balance of the open loan', () => {
    expect(summarize(DATA)).toEqual({
      paid: 3338, principal: 200, prepayment: 3000, interest: 120, insurance: 18,
      prepayments: 2, balance: 6400, firstAmount: 10000, payoff: '2029-03-10'
    });
  });

  it('accepts only the expected file shape', () => {
    expect(isMyLoanData(DATA)).toBe(true);
    expect(isMyLoanData({ version: 2 })).toBe(false);
    expect(isMyLoanData('<html>login</html>')).toBe(false);
  });
});

describe('working days', () => {
  it('finds the Orthodox Easter', () => {
    expect(orthodoxEaster(2026)).toBe('2026-04-12');
    expect(orthodoxEaster(2027)).toBe('2027-05-02');
    expect(orthodoxEaster(2031)).toBe('2031-04-13');
  });

  it('moves a weekend or public holiday to the next working day, like the bank schedule', () => {
    expect(nextWorkingDay('2026-12-11')).toBe('2026-12-11');
    expect(nextWorkingDay('2026-10-11')).toBe('2026-10-12');
    expect(nextWorkingDay('2027-09-11')).toBe('2027-09-13');
    expect(nextWorkingDay('2028-03-11')).toBe('2028-03-13');
    expect(nextWorkingDay('2031-04-11')).toBe('2031-04-15');
    expect(nextWorkingDay('2026-04-10')).toBe('2026-04-14');
    expect(nextWorkingDay('2026-11-30')).toBe('2026-12-02');
  });

  it('counts days and reads the local date', () => {
    expect(daysBetween('2026-12-06', '2026-12-10')).toBe(4);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(localToday(new Date(2026, 11, 6, 23, 30))).toBe('2026-12-06');
  });
});

describe('following the bank schedule', () => {
  it('books the rows up to today as payments and keeps the rest as the projection', () => {
    const data = followSchedule(SCHEDULED, '2024-04-20');
    expect(data.asOf).toBe('2024-04-11');
    expect(data.events.at(-1)).toEqual({
      d: '2024-04-11', loan: 2, kind: 'payment', amount: 130, principal: 100, interest: 30, bal: 6300, scheduled: true
    });
    expect(data.insurance.at(-1)).toEqual({ d: '2024-04-11', loan: 2, amount: 6 });
    expect(data.projection).toEqual([{ d: '2024-05-13', bal: 6200 }, { d: '2024-06-11', bal: 6100 }]);
    expect(nextScheduled(data)?.d).toBe('2024-05-13');
    expect(summarize(data).balance).toBe(6300);
  });

  it('changes nothing before the first row is due', () => {
    const data = followSchedule(SCHEDULED, '2024-04-10');
    expect(data.events).toEqual(DATA.events);
    expect(nextScheduled(data)?.d).toBe('2024-04-11');
  });
});

describe('MyLoanService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('treats a redirect to the login as signed out', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ type: 'opaqueredirect', status: 0, ok: false }));
    const service = TestBed.inject(MyLoanService);
    await service.load();
    expect(service.status()).toBe('signed-out');
    expect(service.data()).toBeNull();
  });

  it('loads the data without letting the browser cache it', async () => {
    const fetch = vi.fn().mockResolvedValue({ type: 'basic', status: 200, ok: true, json: () => Promise.resolve(DATA) });
    vi.stubGlobal('fetch', fetch);
    const service = TestBed.inject(MyLoanService);
    await service.load();
    expect(fetch).toHaveBeenCalledWith('/private/my-loan.json', expect.objectContaining({ redirect: 'manual', cache: 'no-store' }));
    expect(service.status()).toBe('ready');
    expect(service.data()).toEqual(DATA);
  });

  it('shows an error for a file that is not the loan data', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ type: 'basic', status: 200, ok: true, json: () => Promise.resolve('<html>') }));
    const service = TestBed.inject(MyLoanService);
    await service.load();
    expect(service.status()).toBe('error');
  });
});

describe('MyLoanPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  @Component({ template: 'repayment' })
  class RepaymentStub {}

  async function render(url: string, response: object, today = '2024-04-20') {
    const fetch = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetch);
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: 'ro' },
        { provide: MY_LOAN_TODAY, useValue: () => today },
        provideRouter([{ path: 'my-loan', component: MyLoanPage }, { path: 'repayment', component: RepaymentStub }])
      ]
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await new Promise(resolve => setTimeout(resolve));
    harness.detectChanges();
    return { el: harness.routeNativeElement as HTMLElement, fetch };
  }

  it('offers the login when the server redirects to the sign-in, and shows nothing else', async () => {
    const { el } = await render('/my-loan', { type: 'opaqueredirect', status: 0, ok: false });
    expect(text(el)).toContain('Pagina este privată.');
    expect(el.querySelector('a.btn')!.getAttribute('href')).toBe('/private/login');
    expect(el.querySelector('svg[role="img"]')).toBeNull();
  });

  it('shows the totals, the loans and a row per year when the sign-on session is alive', async () => {
    const { el, fetch } = await render('/my-loan', { type: 'basic', status: 200, ok: true, json: () => Promise.resolve(DATA) });
    const page = text(el);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(page).toContain('3.338 lei');
    expect(page).toContain('6.400 lei');
    expect(page).toContain('Bank A · 2023');
    expect(page).toContain('Bank B · 2023');
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
    expect(page).not.toContain('Următoarea rată');
  });

  it('shows how much of the first loan has been paid back', async () => {
    const { el } = await render('/my-loan', { type: 'basic', status: 200, ok: true, json: () => Promise.resolve(DATA) });
    // 10,000 borrowed, 6,400 left: 3,600 paid back, 36%.
    const bar = el.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('36');
    expect(bar.getAttribute('aria-valuetext')!.replace(/\s/g, ' ')).toBe('36,0 %');
    const page = text(el);
    // The label and the amount are separate spans with a gap between them, not a space.
    expect(page).toContain('Rambursat3.600 lei');
    expect(page).toContain('Mai am de plătit6.400 lei');
  });

  const ok = (data: MyLoanData) => ({ type: 'basic', status: 200, ok: true, json: () => Promise.resolve(data) });

  it('counts down to the bank\'s due date, the 11th or the next working day', async () => {
    const { el } = await render('/my-loan', ok(SCHEDULED));
    const page = text(el);
    expect(page).toContain('Următoarea rată');
    expect(page).toContain('Banca o încasează peste 23 zile');
    expect(page).toContain('luni, 13 mai 2024');
    expect(page).toContain('134,90 lei');
    expect(page).toContain('Ratele de după 10 mar. 2024');
  });

  it('says today and tomorrow in words', async () => {
    expect(text((await render('/my-loan', ok(SCHEDULED), '2024-05-13')).el)).toContain('Banca o încasează azi');
    TestBed.resetTestingModule();
    expect(text((await render('/my-loan', ok(SCHEDULED), '2024-05-12')).el)).toContain('Banca o încasează mâine');
  });

  it('opens the repayment page with the loan as it stands today', async () => {
    const { el } = await render('/my-loan', ok(SCHEDULED));
    const button = [...el.querySelectorAll('button')].find(b => text(b).includes('Simulează'))!;
    button.click();
    await new Promise(resolve => setTimeout(resolve));
    const store = TestBed.inject(LoanStore);
    expect(store.loan()).toEqual({
      amount: 6300, months: 2, rate: 5.5, variable: false, fixedMonths: 2, variableRate: 7,
      insurance: true, insuranceRate: 0.0937, startMonth: '2024-05'
    });
    expect(store.repayment()).toEqual(expect.objectContaining({ type: 'linear', effect: 'period' }));
    expect(store.repayment().items[0]).toEqual(expect.objectContaining({ amount: 10000, afterMonth: 1 }));
    expect(TestBed.inject(Router).url).toBe('/repayment');
  });
});
