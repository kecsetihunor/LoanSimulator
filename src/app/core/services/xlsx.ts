/**
 * A small writer for .xlsx workbooks: cells with numbers, text, dates and rich text, styles, merged cells, column
 * widths, a frozen header, an auto filter and one picture per sheet. Enough for the exports, with no dependency.
 */

export interface XlsxFont { bold?: boolean; size?: number; color?: string; name?: string }
export interface XlsxStyle {
  font?: XlsxFont;
  /** Solid background, "#RRGGBB". */
  fill?: string;
  /** Hairline under the cell, or a thin frame around it. */
  border?: { bottom?: string; box?: string };
  /** Excel number format, such as '#,##0.00 "lei"'. */
  format?: string;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'center' | 'bottom';
  wrap?: boolean;
  indent?: number;
}
export type XlsxRun = { text: string; font?: XlsxFont };
export type XlsxValue = string | number | Date | XlsxRun[] | null;

interface Cell { value: XlsxValue; style: number }

export class XlsxSheet {
  readonly cells = new Map<number, Map<number, Cell>>();
  readonly merges: string[] = [];
  readonly widths = new Map<number, number>();
  readonly heights = new Map<number, number>();
  frozenRows = 0;
  filter?: string;
  picture?: { png: Uint8Array; col: number; row: number; width: number; height: number; dx?: number; dy?: number };

  constructor(readonly name: string, private readonly book: XlsxWorkbook) {}

  /** Sets a cell; rows and columns count from 1. */
  set(row: number, col: number, value: XlsxValue, style: XlsxStyle = {}): this {
    if (!this.cells.has(row)) this.cells.set(row, new Map());
    this.cells.get(row)!.set(col, { value, style: this.book.style(style) });
    return this;
  }

  /** Styles a block of cells (keeping their values), e.g. to fill a band. */
  fill(fromRow: number, fromCol: number, toRow: number, toCol: number, style: XlsxStyle): this {
    for (let r = fromRow; r <= toRow; r++) {
      for (let c = fromCol; c <= toCol; c++) this.set(r, c, this.cells.get(r)?.get(c)?.value ?? null, style);
    }
    return this;
  }

  merge(fromRow: number, fromCol: number, toRow: number, toCol: number): this {
    this.merges.push(`${ref(fromRow, fromCol)}:${ref(toRow, toCol)}`);
    return this;
  }

  width(col: number, chars: number): this { this.widths.set(col, chars); return this; }
  height(row: number, points: number): this { this.heights.set(row, points); return this; }

  xml(drawing: boolean): string {
    const rows = [...this.cells.keys(), ...this.heights.keys()].filter((r, i, all) => all.indexOf(r) === i).sort((a, b) => a - b);
    const lastRow = Math.max(1, ...rows);
    const lastCol = Math.max(1, ...[...this.cells.values()].flatMap(r => [...r.keys()]));
    const sheetData = rows.map(r => {
      const cells = [...(this.cells.get(r) ?? new Map<number, Cell>()).entries()].sort(([a], [b]) => a - b);
      const height = this.heights.get(r);
      return `<row r="${r}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.map(([c, cell]) => cellXml(r, c, cell)).join('')}</row>`;
    }).join('');
    const cols = [...this.widths.entries()].sort(([a], [b]) => a - b)
      .map(([c, w]) => `<col min="${c}" max="${c}" width="${w}" customWidth="1"/>`).join('');
    const pane = this.frozenRows
      ? `<pane ySplit="${this.frozenRows}" topLeftCell="${ref(this.frozenRows + 1, 1)}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>`
      : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
      + `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${ref(lastRow, lastCol)}"/>`
      + `<sheetViews><sheetView workbookViewId="0" showGridLines="0">${pane}</sheetView></sheetViews>`
      + `<sheetFormatPr defaultRowHeight="15"/>`
      + (cols ? `<cols>${cols}</cols>` : '')
      + `<sheetData>${sheetData}</sheetData>`
      + (this.filter ? `<autoFilter ref="${this.filter}"/>` : '')
      + (this.merges.length ? `<mergeCells count="${this.merges.length}">${this.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
      + `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>`
      + `<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>`
      + (drawing ? '<drawing r:id="rId1"/>' : '')
      + `</worksheet>`;
  }
}

export class XlsxWorkbook {
  readonly sheets: XlsxSheet[] = [];
  private readonly fonts = ['<font><sz val="11"/><color rgb="FF14181F"/><name val="Calibri"/><family val="2"/></font>'];
  private readonly fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  private readonly borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  private readonly formats: string[] = [];
  private readonly xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  private readonly styleIds = new Map<string, number>([['{}', 0]]);

  constructor(private readonly title = '') {}

  addSheet(name: string): XlsxSheet {
    const sheet = new XlsxSheet(name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), this);
    this.sheets.push(sheet);
    return sheet;
  }

  /** The index of a cell format, added once per distinct style. */
  style(style: XlsxStyle): number {
    const key = JSON.stringify(style);
    const known = this.styleIds.get(key);
    if (known !== undefined) return known;
    const fontId = style.font ? index(this.fonts, fontXml(style.font)) : 0;
    const fillId = style.fill ? index(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(style.fill)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const borderId = style.border ? index(this.borders, borderXml(style.border)) : 0;
    const numFmtId = style.format ? 164 + index(this.formats, style.format) : 0;
    const align = style.align || style.valign || style.wrap || style.indent
      ? `<alignment${style.align ? ` horizontal="${style.align}"` : ''}${style.valign ? ` vertical="${style.valign}"` : ''}${style.wrap ? ' wrapText="1"' : ''}${style.indent ? ` indent="${style.indent}"` : ''}/>`
      : '';
    const xf = `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"`
      + `${numFmtId ? ' applyNumberFormat="1"' : ''}${fontId ? ' applyFont="1"' : ''}${fillId ? ' applyFill="1"' : ''}`
      + `${borderId ? ' applyBorder="1"' : ''}${align ? ` applyAlignment="1">${align}</xf>` : '/>'}`;
    const id = this.xfs.push(xf) - 1;
    this.styleIds.set(key, id);
    return id;
  }

  /** The workbook as the bytes of an .xlsx file. */
  build(): Uint8Array {
    const files: [string, string | Uint8Array][] = [];
    const overrides: string[] = [];
    const sheetEntries: string[] = [];
    const sheetRels: string[] = [];
    this.sheets.forEach((sheet, i) => {
      const n = i + 1;
      files.push([`xl/worksheets/sheet${n}.xml`, sheet.xml(!!sheet.picture)]);
      overrides.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
      sheetEntries.push(`<sheet name="${esc(sheet.name)}" sheetId="${n}" r:id="rId${n}"/>`);
      sheetRels.push(`<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`);
      if (sheet.picture) {
        const p = sheet.picture;
        const emu = (px: number) => Math.round(px * 9525);
        files.push([`xl/media/image${n}.png`, p.png]);
        files.push([`xl/worksheets/_rels/sheet${n}.xml.rels`, rels(`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${n}.xml"/>`)]);
        files.push([`xl/drawings/_rels/drawing${n}.xml.rels`, rels(`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${n}.png"/>`)]);
        files.push([`xl/drawings/drawing${n}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
          + `<xdr:oneCellAnchor><xdr:from><xdr:col>${p.col - 1}</xdr:col><xdr:colOff>${emu(p.dx ?? 0)}</xdr:colOff><xdr:row>${p.row - 1}</xdr:row><xdr:rowOff>${emu(p.dy ?? 0)}</xdr:rowOff></xdr:from>`
          + `<xdr:ext cx="${emu(p.width)}" cy="${emu(p.height)}"/>`
          + `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>`
          + `<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>`
          + `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(p.width)}" cy="${emu(p.height)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>`
          + `<xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`]);
        overrides.push(`<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
      }
    });
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + (this.formats.length ? `<numFmts count="${this.formats.length}">${this.formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>` : '')
      + `<fonts count="${this.fonts.length}">${this.fonts.join('')}</fonts>`
      + `<fills count="${this.fills.length}">${this.fills.join('')}</fills>`
      + `<borders count="${this.borders.length}">${this.borders.join('')}</borders>`
      + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
      + `<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs>`
      + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    files.unshift(
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
        + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
        + `<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>`
        + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
        + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
        + `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>`
        + overrides.join('') + `</Types>`],
      ['_rels/.rels', rels(
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`
        + `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`)],
      ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`
        + `<dc:title>${esc(this.title)}</dc:title><dc:creator>HunorLab</dc:creator>`
        + `<dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
        + `<bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheetEntries.join('')}</sheets>`
        + (this.sheets.some(s => s.filter) ? `<definedNames>${this.sheets.map((s, i) => s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(s.name.replace(/'/g, "''"))}'!${absolute(s.filter)}</definedName>` : '').join('')}</definedNames>` : '')
        + `</workbook>`],
      ['xl/_rels/workbook.xml.rels', rels(sheetRels.join('')
        + `<Relationship Id="rId${this.sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`)],
      ['xl/styles.xml', styles]
    );
    return zip(files);
  }
}

/** "B3" for row 3, column 2. */
export function ref(row: number, col: number): string {
  let name = '';
  for (let c = col; c > 0; c = Math.floor((c - 1) / 26)) name = String.fromCharCode(65 + ((c - 1) % 26)) + name;
  return `${name}${row}`;
}

function absolute(range: string): string {
  return range.split(':').map(r => r.replace(/^([A-Z]+)(\d+)$/, '$$$1$$$2')).join(':');
}

function cellXml(row: number, col: number, { value, style }: Cell): string {
  const r = ref(row, col);
  const s = style ? ` s="${style}"` : '';
  if (value === null || value === '') return `<c r="${r}"${s}/>`;
  if (typeof value === 'number') return Number.isFinite(value) ? `<c r="${r}"${s}><v>${value}</v></c>` : `<c r="${r}"${s}/>`;
  if (value instanceof Date) return `<c r="${r}"${s}><v>${serial(value)}</v></c>`;
  const runs = typeof value === 'string'
    ? `<t xml:space="preserve">${esc(value)}</t>`
    : value.map(run => `<r>${run.font ? `<rPr>${runFontXml(run.font)}</rPr>` : ''}<t xml:space="preserve">${esc(run.text)}</t></r>`).join('');
  return `<c r="${r}"${s} t="inlineStr"><is>${runs}</is></c>`;
}

/** Days since 1899-12-30, Excel's date number, for a local calendar date. */
function serial(date: Date): number {
  return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(1899, 11, 30)) / 86400000);
}

function fontXml(font: XlsxFont): string {
  return `<font>${font.bold ? '<b/>' : ''}<sz val="${font.size ?? 11}"/><color rgb="${argb(font.color ?? '#14181F')}"/><name val="${esc(font.name ?? 'Calibri')}"/><family val="2"/></font>`;
}

/** Font of a rich text run: as a cell font, but the face is rFont. */
function runFontXml(font: XlsxFont): string {
  return `${font.bold ? '<b/>' : ''}<sz val="${font.size ?? 11}"/><color rgb="${argb(font.color ?? '#14181F')}"/><rFont val="${esc(font.name ?? 'Calibri')}"/><family val="2"/>`;
}

function borderXml({ bottom, box }: { bottom?: string; box?: string }): string {
  const side = (name: string, color?: string) => color ? `<${name} style="thin"><color rgb="${argb(color)}"/></${name}>` : `<${name}/>`;
  return `<border>${side('left', box)}${side('right', box)}${side('top', box)}${side('bottom', bottom ?? box)}<diagonal/></border>`;
}

function argb(hex: string): string {
  return `FF${hex.replace('#', '').toUpperCase()}`;
}

function index(list: string[], item: string): number {
  const found = list.indexOf(item);
  return found >= 0 ? found : list.push(item) - 1;
}

function rels(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`;
}

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    // Characters XML 1.0 does not allow.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A zip archive of the files, stored without compression (the files are small). */
export function zip(files: [string, string | Uint8Array][]): Uint8Array {
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  // 1980-01-01, the earliest zip date; the date does not matter to Excel.
  const time = 0, date = (0 << 9) | (1 << 5) | 1;
  for (const [name, content] of files) {
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    const path = encoder.encode(name);
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true);
    head.setUint16(8, 0, true); head.setUint16(10, time, true); head.setUint16(12, date, true);
    head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
    head.setUint16(26, path.length, true); head.setUint16(28, 0, true);
    local.push(new Uint8Array(head.buffer), path, data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true); entry.setUint16(6, 20, true); entry.setUint16(8, 0x0800, true);
    entry.setUint16(10, 0, true); entry.setUint16(12, time, true); entry.setUint16(14, date, true);
    entry.setUint32(16, crc, true); entry.setUint32(20, data.length, true); entry.setUint32(24, data.length, true);
    entry.setUint16(28, path.length, true); entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), path);
    offset += 30 + path.length + data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  const parts = [...local, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}
