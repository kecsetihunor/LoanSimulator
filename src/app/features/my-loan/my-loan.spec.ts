import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MyLoanData, isMyLoanData, summarize, yearlyTotals } from '@core/my-loan/my-loan.model';
import { MyLoanService } from '@core/my-loan/my-loan.service';
import { MyLoanPage } from './my-loan.page';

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

describe('MyLoanService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('treats a redirect to the login as signed out and remembers nothing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ type: 'opaqueredirect', status: 0, ok: false }));
    const service = TestBed.inject(MyLoanService);
    await service.load();
    expect(service.status()).toBe('signed-out');
    expect(localStorage.getItem('my-loan')).toBeNull();
  });

  it('loads the data and remembers this browser', async () => {
    const fetch = vi.fn().mockResolvedValue({ type: 'basic', status: 200, ok: true, json: () => Promise.resolve(DATA) });
    vi.stubGlobal('fetch', fetch);
    const service = TestBed.inject(MyLoanService);
    await service.load();
    expect(fetch).toHaveBeenCalledWith('/private/my-loan.json', expect.objectContaining({ redirect: 'manual', cache: 'no-store' }));
    expect(service.status()).toBe('ready');
    expect(service.data()).toEqual(DATA);
    expect(localStorage.getItem('my-loan')).toBe('1');
  });

  it('does not ask the server in a browser that never opened the page', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    TestBed.inject(MyLoanService).checkIfSeen();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('MyLoanPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function render(response: object) {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'ro' }, provideRouter([])] });
    const fixture = TestBed.createComponent(MyLoanPage);
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('offers the login when signed out, and nothing else', async () => {
    const el = await render({ type: 'opaqueredirect', status: 0, ok: false });
    expect(text(el)).toContain('Pagina este privată.');
    expect(el.querySelector('a.btn')!.getAttribute('href')).toBe('/private/login');
    expect(el.querySelector('svg[role="img"]')).toBeNull();
  });

  it('shows the totals, the loans and a row per year', async () => {
    const el = await render({ type: 'basic', status: 200, ok: true, json: () => Promise.resolve(DATA) });
    const page = text(el);
    expect(page).toContain('3.338 lei');
    expect(page).toContain('6.400 lei');
    expect(page).toContain('Bank A · 2023');
    expect(page).toContain('Bank B · 2023');
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
  });
});
