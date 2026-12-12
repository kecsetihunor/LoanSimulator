import { Injectable, LOCALE_ID, inject } from '@angular/core';
import { CurrencyService } from './currency.service';
import { ReportCell, ReportSection, ScheduleRequest, cellText, scheduleReport } from './report';

export type PdfRequest = ScheduleRequest;
export type PdfSection = ReportSection;

/**
 * HunorLab colours (hunorlab-brand tokens). The page is the light theme, so it prints well; the band at the top is the
 * dark ground with the amber mark, as on the site.
 */
const C = {
  ground: '#F7F5F0',
  raised: '#EFEBE3',
  line: '#DDD8CE',
  ink: '#14181F',
  muted: '#5A6370',
  amber: '#F2A541',
  amberText: '#8A4B0F',
  amberSoft: '#F6D9A8',
  night: '#0E1116',
  nightInk: '#E9EDF2',
  nightMuted: '#9AA4B2'
};

/** The HunorLab mark: an H whose stems branch into antlers. */
const MARK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g transform="translate(0 -1.5)" fill="none" stroke="#F2A541" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 58 V30 L9 17"/><path d="M15.5 23.5 V9"/><path d="M22 30 V14"/><path d="M42 58 V30 L55 17"/><path d="M48.5 23.5 V9"/><path d="M42 30 V14"/><path d="M22 45 H42"/></g></svg>';

/** A value that is an amount or a rate (digits with an optional unit), set in the mono font. */
const AMOUNT = /^[-+]?[\d\s.,\u00a0\u202f]+\s?(%|lei|RON|Ft|€|EUR|\$|USD|£|GBP)?$/;

/** Height of the dark band at the top of every page, and the margins around the content. */
const BAND = 78;
const MARGINS = [40, BAND + 30, 40, 54];

/** The site's fonts, copied from node_modules to pdf-fonts/ at build time (see angular.json). */
const FONT_FILES = {
  Inter: { normal: 'Inter_400Regular.ttf', bold: 'Inter_600SemiBold.ttf' },
  Display: { normal: 'SpaceGrotesk_500Medium.ttf', bold: 'SpaceGrotesk_700Bold.ttf' },
  Mono: { normal: 'JetBrainsMono_400Regular.ttf', bold: 'JetBrainsMono_700Bold.ttf' }
};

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
  async downloadReport(name: string, title: string, sections: PdfSection[]): Promise<void> {
    const pdfMake = await (this.pdfMake ??= this.loadPdfMake());
    const date = new Date().toISOString().split('T')[0];
    await pdfMake.createPdf(this.reportDefinition(title, sections)).download(`${name}-${date}.pdf`);
  }

  reportDefinition(title: string, sections: PdfSection[]): any {
    const content: any[] = [];
    for (const section of sections) {
      content.push(this.heading(section.title, content.length > 0));
      if (section.text) content.push(section.highlight ? this.callout(section.text) : { text: section.text, color: C.muted, margin: [0, 0, 0, 6] });
      if (section.details) content.push(this.detailGrid(section.details));
      if (section.table) {
        const { headers, rows } = section.table;
        content.push(this.table(headers, rows.map(row => row.map((cell, i) => this.cell(cellText(cell), i === 0)))));
      }
    }
    return this.page(title, content);
  }

  /** The PDF content; separate from download() so it can be tested. */
  definition(request: PdfRequest): any {
    const report = scheduleReport(request, this.locale, this.currencies.selected().symbol);
    const { textColumns, extraColumn } = report;
    const cells = (row: ReportCell[]) => row.map((cell, i) => this.cell(cellText(cell), i < textColumns));
    const rows = report.rows.map(row => {
      const out = cells(row);
      // Early repayments stand out in the brand colour, as on the site.
      if (extraColumn >= 0 && cellText(row[extraColumn])) out[extraColumn] = { ...out[extraColumn], bold: true, color: C.amberText };
      return out;
    });
    const totals = cells(report.totals).map(cell => ({ ...cell, bold: true }));

    return this.page($localize`:@@calculator.scheduleTitle:Scadențar`, [
      { text: report.typeLabel, font: 'Display', bold: true, fontSize: 20, color: C.ink, margin: [0, 0, 0, 2] },
      { text: report.summary, color: C.muted, fontSize: 10, margin: [0, 0, 0, 14] },
      this.tiles(report.tiles),
      this.heading($localize`:@@pdf.title:Detalii credit`, true),
      this.detailGrid(report.details),
      this.heading($localize`:@@calculator.scheduleTitle:Scadențar`, true),
      this.table(report.headers, rows, totals, textColumns)
    ]);
  }

  /** The page frame shared by every PDF: dark band with the logo and title, amber stripe, footer with page numbers. */
  private page(title: string, content: any[]): any {
    const date = new Intl.DateTimeFormat(this.locale, { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date());
    const site = typeof location === 'undefined' ? '' : location.host;
    const appName = $localize`:@@app.name:Calculator de credit`;
    return {
      pageSize: 'A4',
      pageMargins: MARGINS,
      info: { title: `${title} · ${appName}`, author: 'HunorLab', creator: 'HunorLab' },
      background: (_page: number, size: { width: number; height: number }) => ({
        canvas: [
          { type: 'rect', x: 0, y: 0, w: size.width, h: BAND, color: C.night },
          { type: 'rect', x: 0, y: BAND, w: size.width, h: 3, color: C.amber },
          { type: 'line', x1: 40, y1: size.height - 40, x2: size.width - 40, y2: size.height - 40, lineWidth: 0.5, lineColor: C.line }
        ]
      }),
      header: () => ({
        margin: [40, 22, 40, 0],
        columns: [
          { svg: MARK, width: 34, height: 34 },
          {
            width: 'auto',
            margin: [8, 6, 0, 0],
            stack: [
              { text: [{ text: 'Hunor', bold: true, color: C.nightInk }, { text: 'Lab', color: C.amber }], font: 'Display', fontSize: 20, characterSpacing: -0.4 }
            ]
          },
          {
            width: '*',
            alignment: 'right',
            margin: [0, 4, 0, 0],
            stack: [
              { text: title, font: 'Display', bold: true, fontSize: 13, color: C.nightInk },
              { text: date, font: 'Mono', fontSize: 8, color: C.nightMuted, margin: [0, 3, 0, 0] }
            ]
          }
        ]
      }),
      footer: (current: number, count: number) => ({
        margin: [40, 22, 40, 0],
        fontSize: 7.5,
        color: C.muted,
        columns: [
          { text: [{ text: appName, bold: true, color: C.ink }, site ? ` · ${site}` : ''] },
          { text: `${current} / ${count}`, font: 'Mono', alignment: 'right', width: 'auto' }
        ]
      }),
      content,
      defaultStyle: { font: 'Inter', fontSize: 9, color: C.ink, lineHeight: 1.15 }
    };
  }

  /** Section title with a short amber bar before it. */
  private heading(text: string, spaced: boolean): any {
    return {
      margin: [0, spaced ? 20 : 0, 0, 8],
      columns: [
        { width: 3, canvas: [{ type: 'rect', x: 0, y: 1, w: 3, h: 12, r: 1.5, color: C.amber }] },
        { text, font: 'Display', bold: true, fontSize: 12.5, color: C.ink, margin: [7, 0, 0, 0] }
      ]
    };
  }

  /** The key figures as tiles; the first one is filled with the brand amber. */
  private tiles(items: [string, ReportCell][]): any {
    return {
      columns: items.map(([label, value], i) => ({
        table: {
          widths: ['*'],
          body: [[{
            stack: [
              { text: label, fontSize: 7.5, color: i === 0 ? C.ink : C.muted },
              { text: cellText(value), font: 'Mono', bold: true, fontSize: 11.5, noWrap: true, color: C.ink, margin: [0, 5, 0, 0] }
            ],
            fillColor: i === 0 ? C.amber : C.ground,
            margin: [9, 8, 9, 9]
          }]]
        },
        layout: {
          hLineWidth: () => (i === 0 ? 0 : 0.75), vLineWidth: () => (i === 0 ? 0 : 0.75),
          hLineColor: () => C.line, vLineColor: () => C.line,
          paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0
        }
      })),
      columnGap: 8
    };
  }

  /** Label/value pairs in two columns, with hairlines between the lines. */
  private detailGrid(details: [string, ReportCell][]): any {
    const half = Math.ceil(details.length / 2);
    const column = (pairs: [string, ReportCell][]) => ({
      table: {
        widths: ['*', 'auto'],
        // Amounts and rates in the mono font, as on the site; words stay in Inter.
        body: pairs.map(([label, value]) => [{ text: label, color: C.muted }, { text: cellText(value), alignment: 'right', ...(AMOUNT.test(cellText(value)) ? { font: 'Mono' } : { bold: true }) }])
      },
      layout: {
        hLineWidth: (i: number, node: any) => (i === 0 || i === node.table.body.length ? 0 : 0.5),
        vLineWidth: () => 0,
        hLineColor: () => C.line,
        paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 5, paddingBottom: () => 5
      }
    });
    const columns = details.length > 3 ? [column(details.slice(0, half)), column(details.slice(half))] : [column(details)];
    return { columns, columnGap: 28 };
  }

  /** The conclusion of a report: dark text on soft amber, with an amber bar on the left. */
  private callout(text: string): any {
    return {
      table: { widths: [3, '*'], body: [[{ text: '', fillColor: C.amber }, { text, fillColor: C.amberSoft, fontSize: 10, bold: true, margin: [10, 8, 10, 8] }]] },
      layout: 'noBorders',
      margin: [0, 0, 0, 10]
    };
  }

  /** A table cell: text on the left in Inter, amounts on the right in the mono font. */
  private cell(text: string, isText = false): any {
    return isText ? { text, alignment: 'left' } : { text, alignment: 'right', font: 'Mono' };
  }

  /** Dark header row repeated on every page, zebra rows, hairlines, and an optional amber totals row. */
  private table(headers: string[], rows: any[][], totals?: any[], textColumns = 1): any {
    const head = headers.map((text, i) => ({
      text, bold: true, fontSize: 7.5, color: C.nightInk, fillColor: C.night, alignment: i < textColumns ? 'left' : 'right'
    }));
    const body = [head, ...rows, ...(totals ? [totals.map(cell => ({ ...cell, fillColor: C.amberSoft }))] : [])];
    return {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: headers.map((_, i) => (i < textColumns ? 'auto' : '*')),
        body
      },
      layout: {
        fillColor: (row: number) => (row > 0 && row <= rows.length && row % 2 === 0 ? C.ground : null),
        hLineWidth: (i: number, node: any) => (i === 0 || i === 1 || i === node.table.body.length ? 0 : 0.5),
        // Hairline-wide vertical lines in each row's own fill, so the fills meet without seams.
        vLineWidth: () => 0.6,
        vLineColor: (_i: number, _node: any, row: number) =>
          row === 0 ? C.night : row > rows.length ? C.amberSoft : row % 2 === 0 ? C.ground : '#FFFFFF',
        hLineColor: () => C.line,
        paddingLeft: (i: number) => (i === 0 ? 8 : 6),
        paddingRight: (i: number, node: any) => (i === node.table.widths.length - 1 ? 8 : 6),
        paddingTop: () => 4.5,
        paddingBottom: () => 4.5
      },
      fontSize: 8
    };
  }

  /** pdfmake and the fonts are large, so they are only fetched when the first PDF is requested. */
  private async loadPdfMake(): Promise<any> {
    const lib: any = await import('pdfmake/build/pdfmake');
    const pdfMake = lib.default ?? lib;
    const base = typeof document === 'undefined' ? 'http://localhost/' : document.baseURI;
    const url = (file: string) => new URL(`pdf-fonts/${file}`, base).href;
    const fonts: Record<string, Record<string, string>> = {};
    for (const [family, files] of Object.entries(FONT_FILES)) {
      fonts[family] = { normal: url(files.normal), bold: url(files.bold), italics: url(files.normal), bolditalics: url(files.bold) };
    }
    pdfMake.setFonts(fonts);
    // Only the site's own font files may be fetched while the PDF is built.
    const origin = new URL(base).origin;
    pdfMake.setUrlAccessPolicy((resource: string) => new URL(resource).origin === origin);
    return pdfMake;
  }
}
