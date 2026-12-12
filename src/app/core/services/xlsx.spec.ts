import { XlsxWorkbook, ref, zip } from './xlsx';

/** Reads the entries of a zip written without compression. */
export function unzip(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const files = new Map<string, Uint8Array>();
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLength));
    files.set(name, bytes.subarray(at + 30 + nameLength, at + 30 + nameLength + size));
    at += 30 + nameLength + size;
  }
  return files;
}

export function xml(files: Map<string, Uint8Array>, name: string): Document {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(files.get(name)!), 'application/xml');
  expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
  return doc;
}

describe('xlsx writer', () => {
  it('names cells like Excel', () => {
    expect([ref(1, 1), ref(3, 26), ref(10, 27), ref(2, 52), ref(1, 703)]).toEqual(['A1', 'Z3', 'AA10', 'AZ2', 'AAA1']);
  });

  it('writes a zip whose entries can be read back, with a valid end record', () => {
    const bytes = zip([['a.txt', 'hello'], ['dir/b.bin', new Uint8Array([1, 2, 3])]]);
    const files = unzip(bytes);
    expect(new TextDecoder().decode(files.get('a.txt'))).toBe('hello');
    expect([...files.get('dir/b.bin')!]).toEqual([1, 2, 3]);
    const end = new DataView(bytes.buffer, bytes.length - 22);
    expect(end.getUint32(0, true)).toBe(0x06054b50);
    expect(end.getUint16(10, true)).toBe(2);
  });

  it('builds a workbook of well-formed parts with numbers, dates, text and styles', () => {
    const book = new XlsxWorkbook('Test');
    const sheet = book.addSheet('Plan <1>');
    sheet.set(1, 1, 'Ő & ș', { font: { bold: true }, fill: '#0E1116' });
    sheet.set(2, 1, 1234.5, { format: '#,##0.00 "lei"' });
    sheet.set(3, 1, new Date(2027, 0, 1), { format: 'mmm yyyy' });
    sheet.set(4, 1, [{ text: 'Hunor', font: { bold: true } }, { text: 'Lab', font: { color: '#F2A541' } }]);
    sheet.merge(1, 1, 1, 3);
    sheet.frozenRows = 1;
    sheet.filter = 'A1:C4';
    sheet.picture = { png: new Uint8Array([137, 80, 78, 71]), col: 2, row: 2, width: 10, height: 10 };
    const files = unzip(book.build());

    for (const name of files.keys()) if (name.endsWith('.xml') || name.endsWith('.rels')) xml(files, name);
    expect([...files.keys()]).toEqual(expect.arrayContaining([
      '[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml',
      'xl/drawings/drawing1.xml', 'xl/media/image1.png'
    ]));

    const sheetXml = new TextDecoder().decode(files.get('xl/worksheets/sheet1.xml'));
    expect(sheetXml).toContain('<t xml:space="preserve">Ő &amp; ș</t>');
    expect(sheetXml).toMatch(/<c r="A2" s="\d+"><v>1234.5<\/v><\/c>/);
    // 1 January 2027 is day 46388 in Excel.
    expect(sheetXml).toMatch(/<c r="A3" s="\d+"><v>46388<\/v><\/c>/);
    expect(sheetXml).toContain('<mergeCell ref="A1:C1"/>');
    expect(sheetXml).toContain('state="frozen"');
    expect(sheetXml).toContain('<rFont val="Calibri"/>');

    const styles = new TextDecoder().decode(files.get('xl/styles.xml'));
    expect(styles).toContain('formatCode="#,##0.00 &quot;lei&quot;"');
    expect(styles).toContain('rgb="FF0E1116"');
    const workbook = new TextDecoder().decode(files.get('xl/workbook.xml'));
    expect(workbook).toContain('name="Plan &lt;1&gt;"');
    expect(workbook).toContain(`'Plan &lt;1&gt;'!$A$1:$C$4`);
  });

  it('reuses a style that was asked for twice', () => {
    const book = new XlsxWorkbook();
    expect(book.style({ font: { bold: true } })).toBe(book.style({ font: { bold: true } }));
    expect(book.style({})).toBe(0);
  });
});
