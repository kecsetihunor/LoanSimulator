import type { Mock } from "vitest";
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import pdfMake from 'pdfmake/build/pdfmake';
import { SchedulePdfDetails } from '@shared/models/loan.models';
import { LoanCalculatorService } from './loan-calculator.service';
import { DownloadPdfService } from './download-pdf.service';

describe('DownloadPdfService', () => {
  let service: DownloadPdfService;
  let download: Mock;
  let createPdf: Mock;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'en-US' }] });
    service = TestBed.inject(DownloadPdfService);
    download = vi.fn().mockName('download');
    createPdf = vi.spyOn(pdfMake, 'createPdf').mockReturnValue({ download } as any);
  });

  async function build(insuranceRate: number | null, extra: Partial<SchedulePdfDetails> = {}) {
    await service.downloadPdf({
      schedule: TestBed.inject(LoanCalculatorService).generateAmortizationSchedule(1200, 12, 0, insuranceRate),
      scheduleType: 'annuity',
      amount: 1200,
      totalPeriod: 12,
      insuranceRate,
      fixedRate: 0,
      ...extra
    });
    return vi.mocked(createPdf).mock.lastCall![0];
  }

  const table = (doc: any) => doc.content.find((block: any) => block.table).table;
  const text = (doc: any) => JSON.stringify(doc.content);

  it('downloads a file named after the schedule type', async () => {
    await build(null);

    expect(download).toHaveBeenCalledWith(expect.stringMatching(/^annuity-schedule-\d{4}-\d{2}-\d{2}\.pdf$/));
  });

  it('has a header row and one row per month', async () => {
    const result = table(await build(null));

    expect(result.body.length).toBe(13);
    expect(result.body[0].length).toBe(5);
    expect(result.body[1]).toEqual(['1', '100.00', '100.00', '0.00', '1,100.00']);
    expect(result.widths.length).toBe(5);
  });

  it('adds the insurance column when insurance is used', async () => {
    const result = table(await build(1));

    expect(result.body[0].length).toBe(6);
    expect(result.body[1]).toEqual(['1', '112.00', '100.00', '0.00', '12.00', '1,100.00']);
    expect(result.widths.length).toBe(6);
  });

  it('renders a real PDF file, with and without insurance', async () => {
    for (const insuranceRate of [null, 1]) {
      const definition: any = await build(insuranceRate);
      createPdf.mockRestore();

      const bytes = await pdfMake.createPdf(definition).getBuffer();

      expect(String.fromCharCode(...bytes.subarray(0, 5))).toBe('%PDF-');
      createPdf = vi.spyOn(pdfMake, 'createPdf').mockReturnValue({ download } as any);
    }
  });

  it('shows a single rate for a fixed-rate loan', async () => {
    const content = text(await build(null, { fixedRate: 6 }));

    expect(content).toContain('6%');
    expect(content).not.toContain('primele');
  });

  it('shows both rates for a fixed + variable loan', async () => {
    const content = text(await build(null, { fixedRate: 6, variableRate: 8, fixedMonths: 3 }));

    expect(content).toContain('6% (primele 3 luni)');
    expect(content).toContain('8% (restul de 9 luni)');
  });
});
