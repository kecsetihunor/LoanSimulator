import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { LoanStore } from '@core/loan/loan-store';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { DownloadXlsxService } from '@core/services/download-xlsx.service';
import { clearCookies } from '@app/testing/clear-cookies';
import { AboutPage } from './about/about.page';
import { CalculatorPage } from './calculator/calculator.page';
import { RepaymentPage } from './repayment/repayment.page';
import { OffersPage } from './offers/offers.page';
import { OfferStore } from '@core/loan/offer-store';
import { RefinanceStore } from '@core/loan/refinance-store';
import { RefinancePage } from './refinance/refinance.page';

// Collapses ordinary whitespace only, so the non-breaking space in amounts stays.
const text = (el: Element) => el.textContent!.replace(/[ \t\r\n]+/g, ' ').trim();

async function render<T>(page: new (...args: any[]) => T) {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'ro' }, provideRouter([])] });
  const download = vi.spyOn(TestBed.inject(DownloadPdfService), 'download').mockResolvedValue();
  const excel = vi.spyOn(TestBed.inject(DownloadXlsxService), 'download').mockResolvedValue();
  const fixture = TestBed.createComponent(page);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const store = TestBed.inject(LoanStore);
  const settle = () => fixture.whenStable();
  const button = (label: string) => [...el.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? text(b)) === label)!;
  return { fixture, el, store, settle, button, download, excel };
}

describe('CalculatorPage', () => {
  beforeEach(() => clearCookies());

  it('compares equal and decreasing payments for the default loan', async () => {
    const { el } = await render(CalculatorPage);
    const cards = [...el.querySelectorAll('section.card:not([data-test])')].slice(1, 3).map(text);

    expect(cards[0]).toContain('Rate egale');
    expect(cards[0]).toContain('1.535,22 lei');
    expect(cards[0]).toContain('aceeași în fiecare lună');
    expect(cards[1]).toContain('Rate descrescătoare');
    expect(cards[1]).toContain('1.979,17 lei');
    expect(cards[1]).toContain('Mai ieftin');
    expect(text(el.querySelector('[data-test="saving"]')!)).toMatch(/plătești în total mai puțin cu ?38.117,70.lei/);
  });

  it('explains the equal payments with insurance and says how much higher the first decreasing one is', async () => {
    const { el, store, settle } = await render(CalculatorPage);
    expect(text(el.querySelector('[data-test="saving"]')!)).toMatch(/prima rată este mai mare cu ?443,95.lei/);
    store.update({ insurance: true, insuranceRate: 0.03 });
    await settle();
    expect(text(el)).toContain('Asigurarea scade în timp.');
    expect(text(el)).not.toContain('Aceeași rată în fiecare lună');
  });

  it('dates the schedule from the first payment month', async () => {
    const { el, store, settle } = await render(CalculatorPage);
    store.update({ startMonth: '2027-01' });
    await settle();
    expect(text(el.querySelector('app-schedule-table tbody tr')!)).toMatch(/^1 ian. 2027/);
    expect(text(el)).toContain('25 de ani · ultima rată în decembrie 2051');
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
    expect(button('Excel')).toBeUndefined();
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

  it('downloads the same schedule as an Excel file', async () => {
    const { button, download, excel } = await render(CalculatorPage);
    button('Excel').click();
    button('PDF').click();
    expect(excel).toHaveBeenCalledOnce();
    expect(excel.mock.lastCall![0]).toEqual(download.mock.lastCall![0]);
  });
});

describe('RepaymentPage', () => {
  beforeEach(() => clearCookies());

  it('downloads the schedule with the early repayment as an Excel file', async () => {
    const { button, excel } = await render(RepaymentPage);
    button('Excel').click();
    expect(excel).toHaveBeenCalledOnce();
    expect(excel.mock.lastCall![0].schedule.totals.extra).toBeGreaterThan(0);
  });

  it('shows what an early repayment saves when the term is reduced', async () => {
    const { el } = await render(RepaymentPage);
    const page = text(el);
    expect(page).toContain('Economisești');
    expect(page).toContain('47.540,55 lei');
    expect(page).toContain('Termini cu 3 ani și 7 luni mai devreme');
    expect(page).toContain('21 de ani și 5 luni');
  });

  it('names the new payment when the rate changes right after a shortening repayment', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.update({ variable: true, fixedMonths: 36, variableRate: 8 });
    store.updateItem(store.repayment().items[0].id, { afterMonth: 36, amount: 10000 });
    await settle();
    expect(text(el)).toMatch(/Termini cu 1 an și 8 luni mai devreme\. Rata următoare: 1\.867,82\slei în loc de 1\.892,88\slei\./);
    expect(text(el)).not.toContain('cu aceeași rată');
  });

  it('shows the lower payment when the payment is reduced', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.updateRepayment({ effect: 'payment' });
    await settle();
    expect(text(el)).toMatch(/Rata scade de la 1\.535,22 lei la 1\.4\d\d,\d\d lei/);
  });

  it('adds a monthly repayment to a one-off one', async () => {
    const { el, store, settle, button } = await render(RepaymentPage);
    button('Adaugă o rambursare').click();
    await settle();
    const second = () => el.querySelector('[data-test="repayment-1"]')!;
    (second().querySelectorAll('[role="radio"]')[1] as HTMLButtonElement).click();
    await settle();
    expect(text(second())).toContain('Suma în plus pe lună');
    expect(text(second())).toContain('Ultima dată după luna');
    store.updateItem(store.repayment().items[1].id, { amount: 500, afterMonth: 1 });
    await settle();
    // 20,000 once plus 500 every month: much shorter, and the total prepaid is in the table.
    expect(text(el)).toMatch(/Termini cu (\d+) (de )?ani/);
    expect(text(el.querySelector('[data-test="total-extra"]')!)).not.toMatch(/^20\.000,00/);
  });

  it('says the payment comes down step by step with several lower-payment repayments', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.updateRepayment({ effect: 'payment' });
    store.updateItem(store.repayment().items[0].id, { amount: 500, afterMonth: 1, every: 1 });
    await settle();
    expect(text(el)).toMatch(/Rata scade treptat: de la 1\.535,22\slei la [\d.,]+\slei la final\./);
  });

  it('congratulates when the loan is paid off', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.updateItem(store.repayment().items[0].id, { amount: 300000, afterMonth: 0 });
    await settle();
    expect(text(el)).toContain('Creditul este achitat integral');
  });

  it('flags a month outside the loan', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.updateItem(store.repayment().items[0].id, { afterMonth: 400 });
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

  it('names the month of the repayment', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.update({ startMonth: '2027-01' });
    await settle();
    expect(text(el)).toContain('După rata din decembrie 2027.');
    store.updateItem(store.repayment().items[0].id, { afterMonth: 0 });
    await settle();
    expect(text(el)).toContain('Înainte de prima rată (ianuarie 2027).');
  });

  it('puts the loan details before the repayment', async () => {
    const { el } = await render(RepaymentPage);
    const titles = [...el.querySelectorAll('.card-title')].map(text);
    expect(titles.indexOf('Detalii credit')).toBeLessThan(titles.indexOf('Rambursarea'));
  });

  it('draws the balance without and with the repayment', async () => {
    const { el, button } = await render(RepaymentPage);
    const lines = el.querySelectorAll('app-balance-chart polyline');
    expect(lines).toHaveLength(2);
    expect(el.querySelector('app-balance-chart svg')!.getAttribute('aria-label')).toBe('Soldul rămas: fără rambursare 300 luni, cu rambursare 257 luni.');
    expect(button('Comparație')).toBeUndefined();
  });
});

describe('Target date on the RepaymentPage', () => {
  beforeEach(() => clearCookies());

  const pick = (select: HTMLSelectElement, value: string) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };

  it('works out the monthly amount for a target and puts the plan into the repayment form', async () => {
    const { el, store, settle, button } = await render(RepaymentPage);
    store.update({ startMonth: '2027-01' });
    await settle();
    const card = el.querySelector('[data-test="target-plan"]')!;
    const [month, year] = [...card.querySelectorAll('select')];
    pick(month, '12');
    pick(year, '2036');
    await settle();
    const result = text(card.querySelector('[data-test="target-result"]')!);
    expect(result).toContain('Plătește în plus în fiecare lună');
    expect(result).toMatch(/Termini în (noiembrie|decembrie) 2036/);

    button('Folosește acest plan').click();
    await settle();
    const items = store.repayment().items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ afterMonth: 1, every: 1, until: null });
    expect(items[0].amount! % 1).toBe(0);
    expect(store.repayment().effect).toBe('period');
    // The result next to it now ends by the target: 120 payments from January 2027.
    expect(text(el)).toContain('Planul este în formularul de rambursare');
    expect(text(el)).toMatch(/Termini cu 15 ani( și \d+ (luni|lună))? mai devreme/);
  });

  it('says when the loan already ends by the target', async () => {
    const { el, store, settle } = await render(RepaymentPage);
    store.update({ startMonth: '2027-01', months: 24 });
    await settle();
    const [, year] = [...el.querySelectorAll<HTMLSelectElement>('[data-test="target-plan"] select')];
    pick(year, '2028');
    await settle();
    expect(text(el.querySelector('[data-test="target-plan"]')!)).toContain('Creditul se termină până atunci și fără plăți în plus.');
  });
});

describe('RefinancePage', () => {
  beforeEach(() => clearCookies());

  it('weighs the example move and says when its costs are earned back', async () => {
    const { el } = await render(RefinancePage);
    const verdict = text(el.querySelector('[data-test="verdict"]')!);
    expect(verdict).toContain('Merită să muți creditul.');
    expect(verdict).toMatch(/Costurile mutării, 3\.500,00.lei, se recuperează după 1 an și 1 lună\./);
    const rows = [...el.querySelectorAll('[data-test="compare"] tbody tr')].map(text);
    expect(rows[3]).toBe('Costurile mutării 0,00 lei 3.500,00 lei'.replace(/ lei/g, '\u00a0lei'));
    expect(el.querySelectorAll('[data-test="chart"] > div')).toHaveLength(5);
  });

  it('advises against a move to a dearer loan, and waits for missing fields', async () => {
    const { el, settle } = await render(RefinancePage);
    const store = TestBed.inject(RefinanceStore);
    store.updateNext({ rate: 9, variable: false });
    await settle();
    expect(text(el.querySelector('[data-test="verdict"]')!)).toContain('Nu merită să muți creditul.');
    store.update({ balance: null });
    await settle();
    expect(el.querySelector('[data-test="results"]')).toBeNull();
    expect(el.querySelector('[data-test="incomplete"]')).not.toBeNull();
  });

  it('flags a fixed period longer than the new loan', async () => {
    const { el, settle } = await render(RefinancePage);
    TestBed.inject(RefinanceStore).updateNext({ fixedMonths: 300 });
    await settle();
    expect(text(el.querySelector('[data-test="next"]')!)).toContain('Mai scurtă decât perioada creditului.');
  });

  it('downloads the comparison as PDF and Excel', async () => {
    const { button } = await render(RefinancePage);
    const report = vi.spyOn(TestBed.inject(DownloadPdfService), 'downloadReport').mockResolvedValue();
    const excel = vi.spyOn(TestBed.inject(DownloadXlsxService), 'downloadReport').mockResolvedValue();
    button('PDF').click();
    button('Excel').click();
    expect(excel.mock.lastCall).toEqual(report.mock.lastCall);
    const [name, title, sections] = report.mock.lastCall!;
    expect([name, title]).toEqual(['refinance', 'Refinanțare']);
    expect(sections.map(s => s.title)).toEqual(['Ce mai ai de plătit', 'Rezultat', 'Rămâi sau muți', 'Costul în timp']);
    expect(sections[1].text).toMatch(/^Merită să muți creditul\. Economisești în total .*\. Costurile mutării se recuperează după 1 an și 1 lună\.$/);
    expect(sections[2].table!.rows).toHaveLength(9);
  });
});

describe('OffersPage', () => {
  beforeEach(() => clearCookies());

  it('names the cheapest offer for the whole loan and what it saves', async () => {
    const { el } = await render(OffersPage);
    const verdict = text(el.querySelector('[data-test="verdict"]')!);
    expect(verdict).toContain('Cea mai ieftină până la final: Oferta 2. Față de Oferta 1 economisești');
    expect(el.querySelectorAll('[data-test="details"] tbody tr')).toHaveLength(7);
    expect([...el.querySelectorAll('[data-test="chart"] p.font-medium')].map(text)).toEqual(['3 ani', '5 ani', '10 ani', 'Tot creditul']);
  });

  it('can pick another offer when the loan is kept a shorter time', async () => {
    const { el, settle, button } = await render(OffersPage);
    button('3 ani').click();
    await settle();
    expect(text(el.querySelector('[data-test="verdict"]')!)).toContain('dacă păstrezi creditul 3 ani: Oferta 1.');
  });

  it('adds and removes offers between two and four', async () => {
    const { el, settle, button } = await render(OffersPage);
    const offers = TestBed.inject(OfferStore);
    button('Adaugă o ofertă').click();
    await settle();
    expect(el.querySelectorAll('[data-test^="offer-"]')).toHaveLength(3);
    // The new, empty offer is left out of the results until it has a rate.
    expect(text(el.querySelector('[data-test="details"] thead')!)).not.toContain('Oferta 3');
    offers.update(offers.offers()[2].id, { rate: 4, name: 'Banca X' });
    await settle();
    expect(text(el.querySelector('[data-test="verdict"]')!)).toContain('Banca X');
    button('Adaugă o ofertă').click();
    await settle();
    expect(button('Adaugă o ofertă')).toBeUndefined();
    for (let i = 0; i < 2; i++) {
      [...el.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Șterge oferta')!.click();
      await settle();
    }
    expect(el.querySelectorAll('[data-test^="offer-"]')).toHaveLength(2);
    expect([...el.querySelectorAll('button')].some(b => b.getAttribute('aria-label') === 'Șterge oferta')).toBe(false);
  });

  it('folds an offer into one line and back', async () => {
    const { el, settle, button } = await render(OffersPage);
    const first = () => el.querySelector('[data-test="offer-0"]')!;
    [...first().querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Ascunde câmpurile')!.click();
    await settle();
    expect(text(first().querySelector('[data-test="summary"]')!)).toBe('5,4% fixă 3 ani, apoi 7,6% · asigurare 0,03%');
    expect(first().querySelector('app-number-field')).toBeNull();
    button('Arată câmpurile').click();
    await settle();
    expect(first().querySelector('[data-test="summary"]')).toBeNull();
  });

  it('adds the early repayment fee to the cost when the loan is closed early', async () => {
    const { el, settle } = await render(OffersPage);
    const offers = TestBed.inject(OfferStore);
    const bars = () => [...el.querySelectorAll('[data-test="chart"] > div')].map(text);
    const before = bars();
    offers.update(offers.offers()[0].id, { earlyFee: 1 });
    await settle();
    expect(bars()[0]).not.toBe(before[0]);
    // Nothing is left to repay at the end, so the whole-loan cost stays.
    expect(bars().at(-1)).toBe(before.at(-1));
    offers.reset();
  });

  it('opens an offer in the calculator', async () => {
    const { store, button } = await render(OffersPage);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    button('Deschide în calculator').click();
    expect(store.loan()).toMatchObject({ rate: 5.4, variable: true, fixedMonths: 36, variableRate: 7.6, insurance: true, insuranceRate: 0.03 });
    expect(navigate).toHaveBeenCalledWith('/calculator');
    store.reset();
  });

  it('downloads the comparison as a PDF report', async () => {
    const { button } = await render(OffersPage);
    const report = vi.spyOn(TestBed.inject(DownloadPdfService), 'downloadReport').mockResolvedValue();
    const excel = vi.spyOn(TestBed.inject(DownloadXlsxService), 'downloadReport').mockResolvedValue();
    button('PDF').click();
    button('Excel').click();
    // The spreadsheet gets the same report, with the numbers behind the amounts.
    expect(excel.mock.lastCall).toEqual(report.mock.lastCall);
    const amount = report.mock.lastCall![2][0].details![0][1];
    expect(typeof amount === 'object' && amount.format).toBe('money');
    expect(report).toHaveBeenCalledOnce();
    const [name, title, sections] = report.mock.lastCall!;
    expect([name, title]).toEqual(['offers', 'Compară oferte']);
    expect(sections.map(s => s.title)).toEqual(['Creditul', 'Rezultat', 'Detalii', 'Costul în timp']);
    expect(sections[1].text).toMatch(/^Cea mai ieftină până la final: Oferta 2, cu .* mai puțin decât Oferta 1.$/);
    expect(sections[1].highlight).toBe(true);
    expect(sections[3].table!.rows).toHaveLength(4);
  });

  it('asks for the variable rate when the fixed period is shorter than the loan', async () => {
    const { el, settle } = await render(OffersPage);
    const offers = TestBed.inject(OfferStore);
    const second = () => el.querySelector('[data-test="offer-1"]')!;
    expect(text(second())).not.toContain('Perioada cu dobândă fixă');
    (second().querySelector('[role="switch"]') as HTMLButtonElement).click();
    await settle();
    expect(text(second())).toContain('Perioada cu dobândă fixă');
    expect(offers.offers()[1].fixedMonths).toBe(36);
    const excluded = () => el.querySelector('[data-test="excluded"]');
    expect(text(excluded()!)).toBe('Oferta 2 nu apare în comparație. De completat sau corectat: Dobânda variabilă.');
    expect(text(second())).toContain('Obligatoriu ca să apară în rezultat.');
    // Incomplete until the variable rate is typed.
    expect(el.querySelector('[data-test="incomplete"]')).not.toBeNull();
    offers.update(offers.offers()[1].id, { variableRate: 7 });
    await settle();
    expect(excluded()).toBeNull();
    expect(el.querySelector('[data-test="incomplete"]')).toBeNull();
    offers.update(offers.offers()[1].id, { fixedMonths: 400 });
    await settle();
    expect(text(second())).toContain('Mai scurtă decât perioada creditului.');
    offers.reset();
  });
});

describe('AboutPage', () => {
  it('explains how results are calculated', async () => {
    const { el } = await render(AboutPage);
    expect(text(el)).toContain('Cum calculăm');
  });
});

describe('ShareButton', () => {
  beforeEach(() => clearCookies());

  it('copies a link to the page with the loan in it', async () => {
    const { el, button, settle } = await render(CalculatorPage);
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    button('Copiază linkul').click();
    await settle();
    await new Promise(r => setTimeout(r));
    await settle();
    expect(write.mock.lastCall![0]).toMatch(/\?a=250000&n=300&r=5\.5&s=\d{4}-\d{2}$/);
    expect(text(el.querySelector('app-share-button')!)).toContain('Link copiat');
  });
});
