import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { clearCookies } from '../../testing/clear-cookies';
import { SimpleCalculatorComponent } from './simple-calculator.component';

describe('SimpleCalculatorComponent', () => {
  let component: SimpleCalculatorComponent;
  let fixture: ComponentFixture<SimpleCalculatorComponent>;
  const loan = { amount: 100000, period: 120, rate: 6, insuranceRate: null };

  beforeEach(async () => {
    clearCookies();
    await TestBed.configureTestingModule({
      imports: [SimpleCalculatorComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents();

    fixture = TestBed.createComponent(SimpleCalculatorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('calculates both schedules from the input', () => {
    component.onInputChanged(loan);

    expect(component.annuityPayment).toBeCloseTo(1110.21, 2);
    expect(component.annuityTotal).toBeCloseTo(133224.60, 2);
    expect(component.linearPayment).toBeCloseTo(1333.33, 2);
    expect(component.linearTotal).toBeCloseTo(130250, 2);
  });

  it('calculates only the chosen schedule type', () => {
    component.onInputChanged(loan);
    component.onScheduleModeChanged('linear');

    expect(component.annuitySchedule).toEqual([]);
    expect(component.linearSchedule.length).toBe(120);
  });

  it('clears the results when the input becomes invalid', () => {
    component.onInputChanged(loan);
    component.onInputChanged({ ...loan, amount: null });

    expect(component.annuitySchedule).toEqual([]);
    expect(component.linearTotal).toBeNull();
  });

  it('updates the page when the user types a loan', () => {
    component.onInputChanged(loan);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('app-amortization-schedule').length).toBe(2);
    expect(element.querySelectorAll('app-amortization-schedule tbody tr').length).toBe(24);
  });

  it('passes the loan details to the PDF', () => {
    const pdf = TestBed.inject(DownloadPdfService);
    const download = vi.spyOn(pdf, 'downloadPdf').mockResolvedValue();
    component.onInputChanged(loan);

    component.downloadPdf(component.annuitySchedule, 'annuity');

    expect(download).toHaveBeenCalledWith({
      schedule: component.annuitySchedule,
      scheduleType: 'annuity',
      amount: 100000,
      totalPeriod: 120,
      insuranceRate: null,
      fixedRate: 6
    });
  });
});
