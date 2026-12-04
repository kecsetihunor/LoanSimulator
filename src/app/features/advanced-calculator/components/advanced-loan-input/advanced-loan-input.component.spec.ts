import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { AdvancedLoanInputComponent } from './advanced-loan-input.component';

describe('AdvancedLoanInputComponent', () => {
  let component: AdvancedLoanInputComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdvancedLoanInputComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents();

    const fixture = TestBed.createComponent(AdvancedLoanInputComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('limits the period to 480 months', () => {
    component.onTotalPeriodChange('600');

    expect(component.totalPeriod).toBe(480);
  });

  it('keeps the fixed months within the total period', () => {
    component.onTotalPeriodChange('120');
    component.onFixedMonthsChange('200');
    expect(component.fixedMonths).toBe(120);

    component.onTotalPeriodChange('24');
    expect(component.fixedMonths).toBe(24);
  });
});
