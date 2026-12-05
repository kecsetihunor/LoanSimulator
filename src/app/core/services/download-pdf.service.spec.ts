import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LoanTerms, buildSchedule } from '@core/loan/loan-engine';
import { DownloadPdfService } from './download-pdf.service';

describe('DownloadPdfService.definition', () => {
  const terms: LoanTerms = { amount: 12000, months: 12, annualRate: 6 };

  function setup(): DownloadPdfService {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'en-US' }] });
    return TestBed.inject(DownloadPdfService);
  }

  const details = (doc: any): string[][] => doc.content[1].table.body.map(([label, value]: any) => [label.text, value]);
  const schedule = (doc: any): string[][] => doc.content[3].table.body.map((row: any[]) => row.map(cell => cell.text));

  it('lists the loan details and one row per month', () => {
    const doc = setup().definition({ terms, type: 'annuity', schedule: buildSchedule(terms, 'annuity') });

    expect(details(doc)).toEqual([
      ['Suma creditului', '12,000.00 lei'],
      // English plural rules with the Romanian source words, since tests run untranslated.
      ['Perioada', '12 de luni'],
      ['Dobândă', '6%'],
      ['Tip rate', 'Rate egale'],
      ['Dobândă totală', '393.57 lei'],
      ['Total de plată', '12,393.57 lei'],
      ['DAE estimată', '6.17%']
    ]);

    const rows = schedule(doc);
    expect(rows[0]).toEqual(['Luna', 'Rată', 'Principal', 'Dobândă', 'Sold rămas']);

    // Every header is aligned like the numbers below it.
    const alignments = doc.content[3].table.body.map((row: any[]) => row.map(cell => cell.alignment));
    expect(alignments[0]).toEqual(['left', 'right', 'right', 'right', 'right']);
    expect(alignments[0]).toEqual(alignments[1]);
    expect(doc.content[3].table.body[0].every((cell: any) => cell.bold)).toBe(true);
    expect(rows).toHaveLength(13);
    expect(rows[1]).toEqual(['1', '1,032.80', '972.80', '60.00', '11,027.20']);
    expect(rows[12][4]).toBe('0.00');
  });

  it('adds a date column when the first payment month is known', () => {
    const doc = setup().definition({ terms, type: 'annuity', schedule: buildSchedule(terms, 'annuity'), start: '2027-01' });
    const rows = schedule(doc);
    expect(rows[0]).toEqual(['Luna', 'Data', 'Rată', 'Principal', 'Dobândă', 'Sold rămas']);
    expect(rows[1].slice(0, 3)).toEqual(['1', 'Jan 2027', '1,032.80']);
    expect(doc.content[3].table.body[1].map((cell: any) => cell.alignment).slice(0, 3)).toEqual(['left', 'left', 'right']);
  });

  it('lays out a report with details, text and a table', () => {
    const doc = setup().reportDefinition([
      { title: 'Loan', details: [['Amount', '1 lei']], text: 'Cheapest: A' },
      { title: 'Costs', table: { headers: ['', 'A', 'B'], rows: [['3 years', '10', '20']] } }
    ]);
    expect(doc.content.map((c: any) => c.text ?? (c.table ? 'table' : '?'))).toEqual(['Loan', 'Cheapest: A', 'table', 'Costs', 'table']);
    const body = doc.content[4].table.body;
    expect(body[1].map((c: any) => [c.text, c.alignment])).toEqual([['3 years', 'left'], ['10', 'right'], ['20', 'right']]);
  });

  it('loads pdfmake with its fonts when the first PDF is requested', async () => {
    const pdfMake = await (setup() as any).loadPdfMake();
    expect(typeof pdfMake.createPdf).toBe('function');
  });

  it('shows the fixed and variable periods, insurance and extra payments', () => {
    const variable: LoanTerms = { ...terms, variable: { fixedMonths: 6, annualRate: 8 }, insuranceRate: 0.03 };
    const doc = setup().definition({
      terms: variable, type: 'linear',
      schedule: buildSchedule(variable, 'linear', [{ afterMonth: 3, amount: 1000, effect: 'period' }])
    });

    const labels = details(doc).map(([label]) => label);
    expect(labels).toContain('Dobândă fixă');
    expect(labels).toContain('Dobândă variabilă');
    expect(labels).toContain('Asigurare de viață (lunar)');
    expect(labels).toContain('Rambursare anticipată');
    expect(details(doc).find(([label]) => label === 'Tip rate')![1]).toBe('Rate descrescătoare');

    const rows = schedule(doc);
    expect(rows[0]).toEqual(['Luna', 'Rată', 'Principal', 'Dobândă', 'Asigurare', 'Rambursare', 'Sold rămas']);
    expect(rows[3][5]).toBe('1,000.00');
    expect(rows[1][5]).toBe('');
  });
});
