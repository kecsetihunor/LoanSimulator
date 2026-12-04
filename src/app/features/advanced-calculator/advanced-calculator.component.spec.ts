import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { clearCookies } from '../../testing/clear-cookies';
import { AdvancedCalculatorComponent } from './advanced-calculator.component';

describe('AdvancedCalculatorComponent', () => {
  let component: AdvancedCalculatorComponent;
  let fixture: ComponentFixture<AdvancedCalculatorComponent>;
  const loan = { amount: 1200, totalPeriod: 12, fixedMonths: 6, fixedRate: 12, variableRate: 24, insuranceRate: null };

  beforeEach(async () => {
    clearCookies();
    await TestBed.configureTestingModule({
      imports: [AdvancedCalculatorComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents();

    fixture = TestBed.createComponent(AdvancedCalculatorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('calculates fixed + variable schedules', () => {
    component.onInputChanged(loan);

    expect(component.annuitySchedule.length).toBe(12);
    expect(component.linearInterestTotal).toBeCloseTo(99, 8);
    expect(component.linearTotal).toBeCloseTo(1299, 8);
  });

  it('shows nothing when the fixed months exceed the period', () => {
    component.onInputChanged({ ...loan, fixedMonths: 13 });

    expect(component.annuitySchedule).toEqual([]);
    expect(component.linearSchedule).toEqual([]);
  });

  it('passes all loan details to the PDF', () => {
    const pdf = TestBed.inject(DownloadPdfService);
    const download = vi.spyOn(pdf, 'downloadPdf').mockResolvedValue();
    component.onInputChanged(loan);

    component.downloadPdf(component.linearSchedule, 'linear');

    expect(download).toHaveBeenCalledWith(expect.objectContaining({ fixedRate: 12, variableRate: 24, fixedMonths: 6 }));
  });
});
