import { Injectable, LOCALE_ID, inject } from '@angular/core';
import { LoanTerms, RepaymentType, Schedule } from '@core/loan/loan-engine';
import { formatMonths, formatPaymentMonth } from '@app/shared/format/format';
import { CurrencyService } from './currency.service';

export interface PdfRequest {
  terms: LoanTerms;
  type: RepaymentType;
  schedule: Schedule;
  /** Month of the first payment ("2027-01"), for a date column. */
  start?: string | null;
}

/** A titled block of a report: label/value pairs, a line of text, or a table whose first column is text and the rest numbers. */
export interface PdfSection {
  title: string;
  text?: string;
  details?: [string, string][];
  table?: { headers: string[]; rows: string[][] };
}

/** Builds and downloads the schedule (or another report) as a PDF. */
@Injectable({ providedIn: 'root' })
export class DownloadPdfService {
  private readonly currencies = inject(CurrencyService);
  private readonly locale = inject(LOCALE_ID);
  private pdfMake?: Promise<any>;

  async download(request: PdfRequest): Promise<void> {
    const pdfMake = await (this.pdfMake ??= this.loadPdfMake());
    const date = new Date().toISOString().split('T')[0];
    await pdfMake.createPdf(this.definition(request)).download(`${request.type}-schedule-${date}.pdf`);
  }

  /** Downloads a report made of sections, such as the offer comparison. */
  async downloadReport(name: string, sections: PdfSection[]): Promise<void> {
    const pdfMake = await (this.pdfMake ??= this.loadPdfMake());
    const date = new Date().toISOString().split('T')[0];
    await pdfMake.createPdf(this.reportDefinition(sections)).download(`${name}-${date}.pdf`);
  }

  reportDefinition(sections: PdfSection[]): any {
    const content: any[] = [];
    for (const section of sections) {
      content.push({ text: section.title, style: 'heading', margin: [0, content.length ? 16 : 0, 0, 8] });
      if (section.text) content.push({ text: section.text, margin: [0, 0, 0, 4] });
      if (section.details) {
        content.push({
          table: { widths: ['40%', '60%'], body: section.details.map(([label, value]) => [{ text: label, color: '#737373' }, value]) },
          layout: 'noBorders'
        });
      }
      if (section.table) {
        const { headers, rows } = section.table;
        content.push({
          table: {
            headerRows: 1,
            widths: headers.map((_, i) => i === 0 ? 'auto' : '*'),
            body: [headers, ...rows].map((row, r) =>
              row.map((text, i) => ({ text, bold: r === 0, alignment: i === 0 ? 'left' : 'right' })))
          },
          layout: { fillColor: (row: number) => row === 0 ? '#f5f5f5' : null, hLineColor: () => '#e5e5e5', vLineWidth: () => 0 }
        });
      }
    }
    return {
      pageMargins: [40, 40, 40, 40],
      content,
      defaultStyle: { font: 'Roboto', fontSize: 9, color: '#171717' },
      styles: { heading: { fontSize: 14, bold: true } }
    };
  }

  /** The PDF content; separate from download() so it can be tested. */
  definition({ terms, type, schedule, start }: PdfRequest): any {
    const symbol = this.currencies.selected().symbol;
    const number = new Intl.NumberFormat(this.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const n = (value: number) => number.format(value);
    const money = (value: number) => `${n(value)} ${symbol}`;
    const percent = (value: number) => `${value.toLocaleString(this.locale)}%`;
    const months = (value: number) => formatMonths(value, this.locale);
    const hasInsurance = terms.insuranceRate != null;
    const hasExtra = schedule.rows.some(r => r.extra > 0) || schedule.totals.extra > 0;

    const details: [string, string][] = [
      [$localize`:@@pdf.amount:Suma creditului`, money(terms.amount)],
      [$localize`:@@pdf.period:Perioada`, months(terms.months)]
    ];
    if (terms.variable && terms.variable.fixedMonths < terms.months) {
      details.push([$localize`:@@pdf.fixedRate:Dobândă fixă`, `${percent(terms.annualRate)} (${$localize`:@@pdf.firstMonths:primele ${months(terms.variable.fixedMonths)}:MONTHS:`})`]);
      details.push([$localize`:@@pdf.variableRate:Dobândă variabilă`, `${percent(terms.variable.annualRate)} (${$localize`:@@pdf.restMonths:restul de ${months(terms.months - terms.variable.fixedMonths)}:MONTHS:`})`]);
    } else {
      details.push([$localize`:@@pdf.rate:Dobândă`, percent(terms.annualRate)]);
    }
    if (hasInsurance) {
      details.push([$localize`:@@pdf.insurance:Asigurare de viață (lunar)`, percent(terms.insuranceRate!)]);
    }
    details.push([$localize`:@@pdf.type:Tip rate`, type === 'annuity' ? $localize`:@@type.annuity:Rate egale` : $localize`:@@type.linear:Rate descrescătoare`]);
    if (hasExtra) {
      details.push([$localize`:@@pdf.extra:Rambursare anticipată`, money(schedule.totals.extra)]);
    }
    details.push(
      [$localize`:@@summary.interest:Dobândă totală`, money(schedule.totals.interest)],
      [$localize`:@@summary.total:Total de plată`, money(schedule.totals.paid)],
      [$localize`:@@summary.apr:DAE estimată`, `${(schedule.totals.apr * 100).toLocaleString(this.locale, { maximumFractionDigits: 2 })}%`]
    );

    const headers = [
      $localize`:@@schedule.month:Luna`,
      ...(start ? [$localize`:@@schedule.date:Data`] : []),
      $localize`:@@schedule.payment:Rată`, $localize`:@@schedule.principal:Principal`,
      $localize`:@@schedule.interest:Dobândă`,
      ...(hasInsurance ? [$localize`:@@schedule.insurance:Asigurare`] : []),
      ...(hasExtra ? [$localize`:@@schedule.extra:Rambursare`] : []),
      $localize`:@@schedule.balance:Sold rămas`
    ];
    /** Month, and the date when known, are text on the left; the rest are amounts. */
    const textColumns = start ? 2 : 1;
    const body = schedule.rows.map(row => [
      String(row.month),
      ...(start ? [formatPaymentMonth(start, row.month, this.locale)] : []),
      n(row.payment), n(row.principal), n(row.interest),
      ...(hasInsurance ? [n(row.insurance ?? 0)] : []),
      ...(hasExtra ? [row.extra ? n(row.extra) : ''] : []),
      n(row.remainingBalance)
    ]);

    return {
      pageMargins: [40, 40, 40, 40],
      content: [
        { text: $localize`:@@pdf.title:Detalii credit`, style: 'heading', margin: [0, 0, 0, 10] },
        {
          table: { widths: ['40%', '60%'], body: details.map(([label, value]) => [{ text: label, color: '#737373' }, value]) },
          layout: 'noBorders',
          margin: [0, 0, 0, 20]
        },
        { text: $localize`:@@calculator.scheduleTitle:Scadențar`, style: 'heading', margin: [0, 0, 0, 10] },
        {
          table: {
            headerRows: 1,
            widths: headers.map((_, i) => i < textColumns ? 'auto' : '*'),
            // Headers use the same alignment as their values, so each title sits above its numbers.
            body: [headers, ...body].map((row, r) =>
              row.map((text, i) => ({ text, bold: r === 0, alignment: i < textColumns ? 'left' : 'right' })))
          },
          layout: {
            fillColor: (row: number) => row === 0 ? '#f5f5f5' : null,
            hLineColor: () => '#e5e5e5',
            vLineWidth: () => 0
          }
        }
      ],
      defaultStyle: { font: 'Roboto', fontSize: 9, color: '#171717' },
      styles: { heading: { fontSize: 14, bold: true } }
    };
  }

  /** pdfmake and its fonts are large, so they are only fetched when the first PDF is requested. */
  private async loadPdfMake(): Promise<any> {
    const [lib, fonts]: any[] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]);
    const pdfMake = lib.default ?? lib;
    pdfMake.addVirtualFileSystem(fonts.default ?? fonts);
    return pdfMake;
  }
}
