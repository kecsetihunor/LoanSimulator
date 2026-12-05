import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LoanStore } from '@core/loan/loan-store';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { clearCookies } from '@app/testing/clear-cookies';
import { AboutPage } from './about/about.page';
import { CalculatorPage } from './calculator/calculator.page';
import { RepaymentPage } from './repayment/repayment.page';

// Collapses ordinary whitespace only, so the non-breaking space in amounts stays.
const text = (el: Element) => el.textContent!.replace(/[ \t\r\n]+/g, ' ').trim();

async function render<T>(page: new (...args: any[]) => T) {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'ro' }, provideRouter([])] });
  const download = vi.spyOn(TestBed.inject(DownloadPdfService), 'download').mockResolvedValue();
  const fixture = TestBed.createComponent(page);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const store = TestBed.inject(LoanStore);
  const settle = () => fixture.whenStable();
  const button = (label: string) => [...el.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? text(b)) === label)!;
  return { fixture, el, store, settle, button, download };
}

describe('CalculatorPage', () => {
  beforeEach(() => clearCookies());

  it('compares equal and decreasing payments for the default loan', async () => {
    const { el } = await render(CalculatorPage);
    const cards = [...el.querySelectorAll('section.card')].slice(1, 3).map(text);

    expect(cards[0]).toContain('Rate egale');
    expect(cards[0]).toContain('1.535,22 lei');
    expect(cards[0]).toContain('aceeași în fiecare lună');
    expect(cards[1]).toContain('Rate descrescătoare');
    expect(cards[1]).toContain('1.979,17 lei');
    expect(cards[1]).toContain('Mai ieftin');
    expect(text(el)).toContain('mai puțin, dar prima rată este mai mare');
  });

  it('shows the schedule and switches it to decreasing payments', async () => {
    const { el, settle, button } = await render(CalculatorPage);
    const firstRow = () => text(el.querySelector('tbody tr')!);
    expect(firstRow()).toContain('1.535,22');

    button('Rate descrescătoare').click();
    await settle();
    expect(firstRow()).toContain('1.979,17');
  });

  it('compares both schedules in one table, without the PDF button', async () => {
    const { el, settle, button } = await render(CalculatorPage);
    button('Comparație').click();
    await settle();
    expect(el.querySelector('app-compare-table')).not.toBeNull();
    expect(el.querySelector('app-schedule-table')).toBeNull();
    expect(button('PDF')).toBeUndefined();
    expect(text(el.querySelector('app-compare-table tbody tr')!)).toContain('+443,95');
  });

  it('updates the results when the form changes', async () => {
    const { el, store, settle } = await render(CalculatorPage);
    store.update({ amount: 100000, months: 120, rate: 6 });
    await settle();
    expect(text(el)).toContain('1.110,21 lei');
  });

  it('shows the empty state while the loan is incomplete', async () => {
    const { el, store, settle } = await render(CalculatorPage);
    store.update({ rate: null });
    await settle();
    expect(text(el)).toContain('Completează detaliile creditului');
    expect(el.querySelector('table')).toBeNull();
  });

  it('downloads the selected schedule as PDF', async () => {
    const { button, download } = await render(CalculatorPage);
    button('PDF').click();
    expect(download).toHaveBeenCalledOnce();
    expect(download.mock.lastCall![0].type).toBe('annuity');
    expect(download.mock.lastCall![0].schedule.rows).toHaveLength(300);
  });
});

describe('RepaymentPage', () => {
  beforeEach(() => clearCookies());

  it('shows what an early repayment saves when the term is reduced', async () => {
    const { el } = await render(RepaymentPage);
    const page = text(el);
    expect(page).toContain('Economisești');
    expect(page).toContain('47.540,55 lei');
    expect(page).toContain('Termini cu 3 ani și 7 luni mai devreme');
    expect(page).toContain('21 de ani și 5 luni');
  });

  it('shows the lower payment when the payment is reduced', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.updateRepayment({ effect: 'payment' });
    await settle();
    expect(text(el)).toMatch(/Rata scade de la 1\.535,22 lei la 1\.4\d\d,\d\d lei/);
  });

  it('congratulates when the loan is paid off', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.updateRepayment({ amount: 300000, afterMonth: 0 });
    await settle();
    expect(text(el)).toContain('Creditul este achitat integral');
  });

  it('flags a month outside the loan', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.updateRepayment({ afterMonth: 400 });
    await settle();
    expect(text(el)).toContain('Alege o lună din perioada creditului.');
    expect(text(el)).toContain('Completează detaliile creditului');
  });

  it('switches the schedule between before and after', async () => {
    const { el, settle, button } = await render(RepaymentPage);
    const rows = () => el.querySelectorAll('app-schedule-table tbody tr').length;
    const showAll = () => [...el.querySelectorAll('app-schedule-table button')].find(b => text(b).startsWith('Arată toate'))!;
    expect(text(showAll())).toBe('Arată toate cele 257 rânduri');

    button('Fără rambursare').click();
    await settle();
    expect(text(showAll())).toBe('Arată toate cele 300 rânduri');
    (showAll() as HTMLButtonElement).click();
    await settle();
    expect(rows()).toBe(300);
  });

  it('puts the loan details before the repayment', async () => {
    const { el } = await render(RepaymentPage);
    const titles = [...el.querySelectorAll('.card-title')].map(text);
    expect(titles.indexOf('Detalii credit')).toBeLessThan(titles.indexOf('Rambursarea'));
  });

  it('compares the schedules without and with the repayment', async () => {
    const { el, settle, button } = await render(RepaymentPage);
    button('Comparație').click();
    await settle();
    expect(button('PDF')).toBeUndefined();
    const table = el.querySelector('app-compare-table')!;
    expect([...table.querySelectorAll('thead th')].map(text)).toContain('Rambursare');
    const note = text(table.querySelector('[data-test="break-even"]')!);
    expect(note).toContain('Rambursarea înseamnă o plată în plus acum');
    expect(note).toMatch(/la final economisești 47.540,55.lei/);
  });

  it('shows a repayment made before the first payment as month 0', async () => {
    const { el, store, settle, button } = await render(RepaymentPage);
    store.updateRepayment({ afterMonth: 0, amount: 10000 });
    button('Comparație').click();
    await settle();
    const first = [...el.querySelectorAll('app-compare-table tbody tr')][0].querySelectorAll('td');
    expect(text(first[0])).toBe('0');
    expect(text(first[3])).toBe('10.000,00');
    expect(text(first[4])).toBe('+10.000,00');
  });
});

describe('AboutPage', () => {
  it('explains how results are calculated', async () => {
    const { el } = await render(AboutPage);
    expect(text(el)).toContain('Cum calculăm');
  });
});
