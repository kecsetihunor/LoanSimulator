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

  /** Every table in the content, in order: tiles are skipped, as they sit in columns of one-cell tables. */
  const tables = (doc: any): any[] => doc.content.filter((node: any) => node.table);
  const grid = (doc: any): any => doc.content.find((node: any) => node.columns?.[0]?.table?.widths?.[1] === 'auto');
  const details = (doc: any): string[][] => grid(doc).columns
    .filter((column: any) => column.table)
    .flatMap((column: any) => column.table.body.map(([label, value]: any) => [label.text, value.text]));
  const scheduleTable = (doc: any): any => tables(doc).at(-1).table;
  const schedule = (doc: any): string[][] => scheduleTable(doc).body.map((row: any[]) => row.map(cell => cell.text));
  const tiles = (doc: any): string[][] => doc.content.find((node: any) => node.columns?.length === 4).columns
    .map((column: any) => column.table.body[0][0].stack.map((part: any) => part.text));

  it('lists the loan details and one row per month', () => {
    const doc = setup().definition({ terms, type: 'annuity', schedule: buildSchedule(terms, 'annuity') });

    expect(tiles(doc)).toEqual([
      ['Prima rată', '1,032.80 lei'],
      ['Dobândă totală', '393.57 lei'],
      ['Total de plată', '12,393.57 lei'],
      ['DAE estimată', '6.17%']
    ]);
    expect(details(doc)).toEqual([
      ['Suma creditului', '12,000.00 lei'],
      // English plural rules with the Romanian source words, since tests run untranslated.
      ['Perioada', '12 de luni'],
      ['Dobândă', '6%'],
      ['Tip rate', 'Rate egale']
    ]);

    const rows = schedule(doc);
    expect(rows[0]).toEqual(['Luna', 'Rată', 'Principal', 'Dobândă', 'Sold rămas']);

    // Every header is aligned like the numbers below it.
    const alignments = scheduleTable(doc).body.map((row: any[]) => row.map((cell: any) => cell.alignment));
    expect(alignments[0]).toEqual(['left', 'right', 'right', 'right', 'right']);
    expect(alignments[0]).toEqual(alignments[1]);
    expect(scheduleTable(doc).body[0].every((cell: any) => cell.bold)).toBe(true);
    expect(scheduleTable(doc).headerRows).toBe(1);
    // Header, 12 months and the totals row.
    expect(rows).toHaveLength(14);
    expect(rows[1]).toEqual(['1', '1,032.80', '972.80', '60.00', '11,027.20']);
    expect(rows[12][4]).toBe('0.00');
    expect(rows[13]).toEqual(['Total', '12,393.57', '12,000.00', '393.57', '']);
  });

  it('adds a date column when the first payment month is known', () => {
    const doc = setup().definition({ terms, type: 'annuity', schedule: buildSchedule(terms, 'annuity'), start: '2027-01' });
    const rows = schedule(doc);
    expect(rows[0]).toEqual(['Luna', 'Data', 'Rată', 'Principal', 'Dobândă', 'Sold rămas']);
    expect(rows[1].slice(0, 3)).toEqual(['1', 'Jan 2027', '1,032.80']);
    expect(scheduleTable(doc).body[1].map((cell: any) => cell.alignment).slice(0, 3)).toEqual(['left', 'left', 'right']);
  });

  it('lays out a report with details, text and a table', () => {
    const doc = setup().reportDefinition('Offers', [
      { title: 'Loan', details: [['Amount', '1 lei']], text: 'Cheapest: A', highlight: true },
      { title: 'Costs', text: 'Cost over time', table: { headers: ['', 'A', 'B'], rows: [['3 years', '10', '20']] } }
    ]);
    const kinds = doc.content.map((c: any) => c.columns ? c.columns[1]?.text || 'grid' : c.text ?? 'table');
    expect(kinds).toEqual(['Loan', 'table', 'grid', 'Costs', 'Cost over time', 'table']);
    // The highlighted text is the callout, the plain one a caption.
    expect(doc.content[1].table.body[0][1].text).toBe('Cheapest: A');
    const body = doc.content[5].table.body;
    expect(body[1].map((c: any) => [c.text, c.alignment])).toEqual([['3 years', 'left'], ['10', 'right'], ['20', 'right']]);
    expect(doc.info.title).toContain('Offers');
  });

  it('frames every page with the HunorLab band, logo and page numbers', () => {
    const doc = setup().reportDefinition('Offers', [{ title: 'Loan', text: 'x' }]);
    const header = doc.header();
    expect(header.columns[0].svg).toContain('#F2A541');
    expect(header.columns[1].stack[0].text.map((part: any) => part.text)).toEqual(['Hunor', 'Lab']);
    expect(header.columns[2].stack[0].text).toBe('Offers');
    expect(doc.footer(2, 3).columns[1].text).toBe('2 / 3');
    const band = doc.background(1, { width: 595, height: 842 }).canvas[0];
    expect([band.color, band.w]).toEqual(['#0E1116', 595]);
  });

  it('loads pdfmake with the site fonts when the first PDF is requested', async () => {
    const pdfMake = await (setup() as any).loadPdfMake();
    expect(typeof pdfMake.createPdf).toBe('function');
    expect(Object.keys(pdfMake.fonts)).toEqual(['Inter', 'Display', 'Mono']);
    expect(pdfMake.fonts.Mono.bold).toMatch(/\/pdf-fonts\/JetBrainsMono_700Bold\.ttf$/);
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
    // The early repayment stands out in the brand's text amber.
    expect(scheduleTable(doc).body[3][5].color).toBe('#8A4B0F');
    expect(rows.at(-1)![5]).toBe('1,000.00');
  });
});
