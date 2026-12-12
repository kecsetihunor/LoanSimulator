import { Injectable, LOCALE_ID, inject } from '@angular/core';
import { CurrencyService } from './currency.service';
import { ReportCell, ReportSection, ScheduleRequest, cellText, scheduleReport } from './report';
import { XlsxSheet, XlsxStyle, XlsxValue, XlsxWorkbook, ref } from './xlsx';

/** HunorLab colours, as in the PDFs. */
const C = {
  ground: '#F7F5F0',
  line: '#DDD8CE',
  ink: '#14181F',
  muted: '#5A6370',
  amber: '#F2A541',
  amberText: '#8A4B0F',
  amberSoft: '#F6D9A8',
  night: '#0E1116',
  nightInk: '#E9EDF2',
  nightMuted: '#9AA4B2',
  white: '#FFFFFF'
};

/**
 * Column grids. A narrow column A carries the amber bar of the headings. The schedule summary has its content in
 * B, D, F and H with narrow gaps between the tiles; a report has five even columns, a label and up to four offers.
 */
const TILES = { content: [2, 4, 6, 8], gaps: [3, 5, 7], last: 9, width: 26 };
const TABLE = { content: [2, 3, 4, 5, 6], gaps: [] as number[], last: 7, width: 22 };
type Grid = typeof TILES;
const CONTENT = TILES.content;

/** Builds and downloads the schedule (or another report) as an Excel workbook. */
@Injectable({ providedIn: 'root' })
export class DownloadXlsxService {
  private readonly currencies = inject(CurrencyService);
  private readonly locale = inject(LOCALE_ID);

  async download(request: ScheduleRequest): Promise<void> {
    const book = this.workbook(request, await this.logo());
    this.save(book.build(), `${request.type}-schedule-${today()}.xlsx`);
  }

  /** Downloads a report made of sections, such as the offer comparison. */
  async downloadReport(name: string, title: string, sections: ReportSection[]): Promise<void> {
    const book = this.reportWorkbook(title, sections, await this.logo());
    this.save(book.build(), `${name}-${today()}.xlsx`);
  }

  /** Two sheets: the summary in the HunorLab design, and the schedule as a plain table that other apps can read. */
  workbook(request: ScheduleRequest, logo?: Uint8Array): XlsxWorkbook {
    const symbol = this.currencies.selected().symbol;
    const report = scheduleReport(request, this.locale, symbol);
    const title = $localize`:@@calculator.scheduleTitle:Scadențar`;
    const book = new XlsxWorkbook(title);

    const summary = book.addSheet($localize`:@@xlsx.summarySheet:Rezumat`);
    let row = this.frame(summary, title, TILES, logo);
    summary.set(row, 2, report.typeLabel, { font: { bold: true, size: 18 } }).height(row, 26);
    summary.set(row + 1, 2, report.summary, { font: { color: C.muted } });
    row += 3;

    // The key figures as tiles; the first one in amber.
    report.tiles.forEach(([label, value], i) => {
      const fill = i === 0 ? C.amber : C.ground;
      summary.set(row, CONTENT[i], label, { fill, font: { size: 9, color: i === 0 ? C.ink : C.muted }, indent: 1, valign: 'bottom' });
      summary.set(row + 1, CONTENT[i], this.value(value), {
        fill, font: { bold: true, size: 14 }, indent: 1, valign: 'top', align: 'left', format: this.format(value, symbol)
      });
    });
    summary.height(row, 22).height(row + 1, 26);
    row += 3;

    row = this.heading(summary, row, $localize`:@@pdf.title:Detalii credit`);
    row = this.details(summary, row, report.details, symbol);
    row = this.heading(summary, row + 1, $localize`:@@calculator.scheduleTitle:Scadențar`);
    summary.set(row, 2, $localize`:@@xlsx.scheduleSheetNote:Scadențarul complet este pe foaia „${title}:SHEET:”.`, { font: { color: C.muted } });
    this.footer(summary, row + 2);

    // The schedule: header row frozen and filterable, real numbers and dates, totals at the end.
    const sheet = book.addSheet(title);
    const unit = ` (${symbol})`;
    const headers = report.headers.map((h, i) => (i < report.textColumns ? h : h + unit));
    headers.forEach((h, i) => {
      sheet.set(1, i + 1, h, { fill: C.night, font: { bold: true, color: C.nightInk }, align: i < report.textColumns ? 'left' : 'right', valign: 'center' });
      sheet.width(i + 1, i === 0 ? 8 : i < report.textColumns ? 12 : Math.max(14, h.length + 2));
    });
    sheet.height(1, 22);
    report.rows.forEach((cells, r) => {
      const fill = r % 2 === 1 ? C.ground : undefined;
      cells.forEach((cell, i) => {
        const extra = i === report.extraColumn && cellText(cell) !== '';
        sheet.set(r + 2, i + 1, this.value(cell), {
          fill, format: this.format(cell), align: i < report.textColumns ? 'left' : 'right',
          ...(extra ? { font: { bold: true, color: C.amberText } } : {})
        });
      });
    });
    const totalRow = report.rows.length + 2;
    report.totals.forEach((cell, i) => sheet.set(totalRow, i + 1, this.value(cell), {
      fill: C.amberSoft, font: { bold: true }, format: this.format(cell), align: i < report.textColumns ? 'left' : 'right'
    }));
    sheet.frozenRows = 1;
    sheet.filter = `A1:${ref(totalRow - 1, headers.length)}`;
    return book;
  }

  /** One sheet in the HunorLab design with the report's sections. */
  reportWorkbook(title: string, sections: ReportSection[], logo?: Uint8Array): XlsxWorkbook {
    const symbol = this.currencies.selected().symbol;
    const book = new XlsxWorkbook(title);
    const sheet = book.addSheet(title);
    let row = this.frame(sheet, title, TABLE, logo);
    for (const section of sections) {
      row = this.heading(sheet, row, section.title);
      if (section.text) {
        if (section.highlight) {
          sheet.set(row, 2, section.text, { fill: C.amberSoft, font: { bold: true }, wrap: true, valign: 'center', indent: 1 });
          sheet.fill(row, 3, row, TABLE.content.at(-1)!, { fill: C.amberSoft });
          sheet.set(row, 1, null, { fill: C.amber });
          sheet.merge(row, 2, row, TABLE.content.at(-1)!).height(row, 36);
        } else {
          sheet.set(row, 2, section.text, { font: { color: C.muted } });
        }
        row += 2;
      }
      if (section.details) row = this.details(sheet, row, section.details, symbol, true) + 1;
      if (section.table) {
        const { headers, rows } = section.table;
        // Labels in B, one column per offer after it.
        const col = (i: number) => TABLE.content[i] ?? TABLE.content.at(-1)! + i - TABLE.content.length + 1;
        headers.forEach((h, i) => sheet.set(row, col(i), h, { fill: C.night, font: { bold: true, color: C.nightInk }, align: i === 0 ? 'left' : 'right', valign: 'center' }));
        sheet.height(row, 20);
        rows.forEach((_, r) => sheet.height(row + 1 + r, 18));
        rows.forEach((cells, r) => cells.forEach((cell, i) => sheet.set(row + 1 + r, col(i), this.value(cell), {
          fill: r % 2 === 1 ? C.ground : undefined, format: this.format(cell, symbol), align: i === 0 ? 'left' : 'right'
        })));
        row += rows.length + 2;
      }
    }
    this.footer(sheet, row);
    return book;
  }

  /** Dark band with the logo, the title and the date, an amber stripe under it; returns the first free row. */
  private frame(sheet: XlsxSheet, title: string, grid: Grid, logo?: Uint8Array): number {
    sheet.width(1, 1.5);
    grid.content.forEach(c => sheet.width(c, grid.width));
    grid.gaps.forEach(c => sheet.width(c, 2));
    sheet.width(grid.last, 1.5);
    const band: XlsxStyle = { fill: C.night };
    sheet.fill(1, 1, 3, grid.last, band);
    const right = grid.content.at(-1)!;
    sheet.height(1, 10).height(2, 34).height(3, 14);
    if (logo) {
      // The horizontal HunorLab logo for dark backgrounds (1080 × 300).
      sheet.picture = { png: logo, col: 2, row: 2, width: 162, height: 45, dy: 1 };
    } else {
      const brand: XlsxValue = [
        { text: 'Hunor', font: { bold: true, size: 20, color: C.nightInk } },
        { text: 'Lab', font: { size: 20, color: C.amber } }
      ];
      sheet.set(2, 2, brand, { fill: C.night, valign: 'center' });
    }
    sheet.set(2, right, title, { fill: C.night, font: { bold: true, size: 13, color: C.nightInk }, align: 'right', valign: 'center' });
    const date = new Intl.DateTimeFormat(this.locale, { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date());
    sheet.set(3, right, date, { fill: C.night, font: { size: 9, color: C.nightMuted }, align: 'right', valign: 'top' });
    sheet.fill(4, 1, 4, grid.last, { fill: C.amber });
    sheet.height(4, 4);
    return 6;
  }

  /** Section title with an amber bar in column A; returns the next row. */
  private heading(sheet: XlsxSheet, row: number, text: string): number {
    sheet.set(row, 1, null, { fill: C.amber });
    sheet.set(row, 2, text, { font: { bold: true, size: 13 }, valign: 'center' });
    sheet.height(row, 20);
    return row + 2;
  }

  /** Label/value pairs, two per line (or one per line), with a hairline under each; returns the next row. */
  private details(sheet: XlsxSheet, row: number, details: [string, ReportCell][], symbol: string, single = false): number {
    const perLine = single || details.length <= 3 ? 1 : 2;
    const lines = Math.ceil(details.length / perLine);
    details.forEach(([label, value], i) => {
      const line = perLine === 1 ? i : i % lines;
      const side = perLine === 1 ? 0 : Math.floor(i / lines);
      const [labelCol, valueCol] = side === 0 ? [2, 4] : [6, 8];
      const border = { bottom: C.line };
      sheet.set(row + line, labelCol, label, { font: { color: C.muted }, border });
      sheet.set(row + line, labelCol + 1, null, { border });
      sheet.set(row + line, valueCol, this.value(value), {
        border, align: 'right', format: this.format(value, symbol), ...(typeof value === 'string' ? { font: { bold: true } } : {})
      });
      sheet.height(row + line, 20);
    });
    return row + lines + 1;
  }

  private footer(sheet: XlsxSheet, row: number): void {
    const site = typeof location === 'undefined' ? '' : ` · ${location.host}`;
    sheet.set(row, 2, `${$localize`:@@app.name:Calculator de credit`}${site}`, { font: { size: 9, color: C.muted } });
  }

  private value(cell: ReportCell): XlsxValue {
    return typeof cell === 'string' ? cell : cell.value;
  }

  /** Excel number format for a value: amounts with two decimals (and the currency when given), rates as percent. */
  private format(cell: ReportCell, symbol?: string): string | undefined {
    if (typeof cell === 'string') return undefined;
    switch (cell.format) {
      case 'money': return symbol ? `#,##0.00 "${symbol}"` : '#,##0.00';
      case 'percent': {
        // As many decimals as the rate has, at least two: 5.2% → 5.20%, 0.025% → 0.025%.
        const digits = Math.max(2, ((Math.round((cell.value as number) * 100 * 1e6) / 1e6).toString().split('.')[1] ?? '').length);
        return `0.${'0'.repeat(Math.min(digits, 4))}%`;
      }
      case 'month': return 'mmm yyyy';
      case 'number': return '0';
    }
  }

  /** The HunorLab logo for the band; without it the band shows the name as text. */
  private async logo(): Promise<Uint8Array | undefined> {
    try {
      const response = await fetch(new URL('hunorlab-logo-dark.png', document.baseURI));
      return response.ok ? new Uint8Array(await response.arrayBuffer()) : undefined;
    } catch {
      return undefined;
    }
  }

  private save(bytes: Uint8Array, name: string): void {
    const blob = new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function today(): string {
  return new Date().toISOString().split('T')[0];
}
