import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { LoanInputComponent } from './loan-input.component';

describe('LoanInputComponent', () => {
  let component: LoanInputComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoanInputComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents();

    const fixture = TestBed.createComponent(LoanInputComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('emits numbers, and null for empty fields', () => {
    const emitted = vi.fn().mockName('inputChanged');
    component.inputChanged.subscribe(emitted);

    component.onAmountChange('1500.5');
    expect(vi.mocked(emitted).mock.lastCall![0].amount).toBe(1500.5);

    component.onAmountChange('');
    expect(vi.mocked(emitted).mock.lastCall![0].amount).toBeNull();
  });

  it('limits the period to 480 months', () => {
    component.onPeriodChange('600');

    expect(component.period).toBe(480);
  });

  it('forgets the insurance rate when insurance is switched off', () => {
    component.onInsuranceChange('0.03');
    component.isInsuranceRateEnabled = false;

    component.onLifeInsuranceToggle();

    expect(component.insuranceRate).toBeNull();
  });
});
