import { TestBed } from '@angular/core/testing';
import { LoanCalculatorService } from '@core/services/loan-calculator.service';
import { AmortizationScheduleComponent } from './amortization-schedule.component';

describe('AmortizationScheduleComponent', () => {
  it('shows 12 months until expanded', () => {
    const fixture = TestBed.createComponent(AmortizationScheduleComponent);
    fixture.componentRef.setInput('schedule',
      TestBed.inject(LoanCalculatorService).generateAmortizationSchedule(1200, 24, 5, null));
    fixture.detectChanges();
    const rows = () => (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length;

    expect(rows()).toBe(12);

    fixture.componentInstance.toggleShowAll();
    fixture.detectChanges();
    expect(rows()).toBe(24);
  });
});
