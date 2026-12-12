import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LoanTerms, buildSchedule } from '@core/loan/loan-engine';
import { DownloadXlsxService } from './download-xlsx.service';
import { unzip, xml } from './xlsx.spec';

describe('DownloadXlsxService', () => {
  const terms: LoanTerms = { amount: 12000, months: 12, annualRate: 6, insuranceRate: 0.03 };

  function setup(): DownloadXlsxService {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'en-US' }] });
    return TestBed.inject(DownloadXlsxService);
  }

  /** Cell values of a sheet by reference, as written. */
  function cells(files: Map<string, Uint8Array>, sheet: number): Map<string, string> {
    const doc = xml(files, `xl/worksheets/sheet${sheet}.xml`);
    return new Map([...doc.getElementsByTagName('c')].map(c => [c.getAttribute('r')!, c.textContent ?? '']));
  }

  it('puts the summary on the first sheet and the schedule as real numbers on the second', () => {
    const schedule = buildSchedule(terms, 'annuity', [{ afterMonth: 3, amount: 1000, effect: 'period' }]);
    const files = unzip(setup().workbook({ terms, type: 'annuity', schedule, start: '2027-01' }).build());
    const workbook = new TextDecoder().decode(files.get('xl/workbook.xml'));
    expect(workbook).toContain('<sheet name="Rezumat"');
    expect(workbook).toContain('<sheet name="Scadențar"');

    const summary = cells(files, 1);
    expect(summary.get('B6')).toBe('Rate egale');
    // The first tile holds the first payment as a number.
    expect(Number(summary.get('B10'))).toBeCloseTo(schedule.totals.firstPayment, 2);

    const table = cells(files, 2);
    expect(['A1', 'B1', 'C1', 'G1', 'H1'].map(r => table.get(r))).toEqual(['Luna', 'Data', 'Rată (lei)', 'Rambursare (lei)', 'Sold rămas (lei)']);
    expect(table.get('A2')).toBe('1');
    expect(table.get('B2')).toBe('46388');
    expect(Number(table.get('C2'))).toBeCloseTo(schedule.rows[0].payment, 6);
    expect(table.get('G4')).toBe('1000');
    // Totals after the last month.
    const last = schedule.rows.length + 2;
    expect(table.get(`A${last}`)).toBe('Total');
    expect(Number(table.get(`D${last}`))).toBeCloseTo(schedule.totals.principal, 6);

    const sheet = new TextDecoder().decode(files.get('xl/worksheets/sheet2.xml'));
    expect(sheet).toContain(`<autoFilter ref="A1:H${last - 1}"/>`);
    expect(sheet).toContain('ySplit="1"');
  });

  it('lays out a report with the verdict and tables of numbers', () => {
    const files = unzip(setup().reportWorkbook('Offers', [
      { title: 'Loan', details: [['Amount', { text: '1,000.00 lei', value: 1000, format: 'money' }]] },
      { title: 'Result', text: 'A is cheapest', highlight: true },
      { title: 'Costs', table: { headers: ['', 'A', 'B'], rows: [['APR', { text: '6.17%', value: 0.0617, format: 'percent' }, '–']] } }
    ]).build());
    const values = [...cells(files, 1).values()];
    expect(values).toEqual(expect.arrayContaining(['Loan', 'Amount', '1000', 'A is cheapest', 'APR', '0.0617', '–']));
    const styles = new TextDecoder().decode(files.get('xl/styles.xml'));
    expect(styles).toContain('formatCode="0.00%"');
    expect(styles).toContain('formatCode="#,##0.00 &quot;lei&quot;"');
  });
});
