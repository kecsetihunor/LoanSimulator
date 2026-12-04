import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { PaymentScheduleRow, PaymentType } from '@shared/models/loan.models';
import { RepaymentCalculatorComponent } from './repayment-calculator.component';

type Mode = 'simple' | 'advanced';
type Effect = 'period' | 'amount';

const principalSum = (rows: PaymentScheduleRow[]) => rows.reduce((total, row) => total + row.principal, 0);

describe('RepaymentCalculatorComponent', () => {
  let component: RepaymentCalculatorComponent;
  let fixture: ComponentFixture<RepaymentCalculatorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RepaymentCalculatorComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents();

    fixture = TestBed.createComponent(RepaymentCalculatorComponent);
    component = fixture.componentInstance;
  });

  function repay(mode: Mode, loanType: PaymentType, effect: Effect, extra: Partial<RepaymentCalculatorComponent> = {}, repayment = 20000) {
    Object.assign(component, {
      mode, loanType, repaymentEffect: effect,
      amount: 100000, totalPeriod: 120, fixedRate: 6, fixedMonths: 36, variableRate: 8, insuranceRate: 0.03,
      ...extra
    });
    component.onEarlyRepaymentAmountChange(repayment);
  }

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  // Snapshot of the results the app produces today for 100,000 over 120 months,
  // 6% fixed (36 months), 8% variable, 0.03% insurance, 20,000 repaid at the start.
  const snapshot: [
    Mode,
    PaymentType,
    Effect,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number
  ][] = [
    // mode, type, effect, months, first payment, total, interest, insurance, saved, base total, reduced months
    ['simple', 'annuity', 'period', 90, 1134.21, 100611.12, 19444.46, 1166.67, 14606.95, 135218.08, 30],
    ['simple', 'annuity', 'amount', 120, 912.16, 108174.46, 26579.68, 1594.78, 7043.62, 135218.08, 0],
    ['simple', 'linear', 'period', 96, 1257.33, 100564.00, 19400.00, 1164.00, 11501.00, 132065.00, 24],
    ['simple', 'linear', 'amount', 120, 1090.67, 105652.00, 24200.00, 1452.00, 6413.00, 132065.00, 0],
    ['advanced', 'annuity', 'period', 89, 1134.21, 102944.51, 21783.78, 1160.73, 18536.65, 141481.15, 31],
    ['advanced', 'annuity', 'amount', 120, 912.16, 113184.92, 31572.58, 1612.34, 8296.23, 141481.15, 0],
    ['advanced', 'linear', 'period', 96, 1257.33, 103105.67, 21941.67, 1164.00, 13917.67, 137023.33, 24],
    ['advanced', 'linear', 'amount', 120, 1090.67, 109618.67, 28166.67, 1452.00, 7404.67, 137023.33, 0],
  ];

  for (const [mode, type, effect, months, first, total, interest, insurance, saved, baseTotal, reduced] of snapshot) {
    it(`keeps today's results: ${mode}, ${type}, reduce ${effect}`, () => {
      repay(mode, type, effect);

      expect(component.baseSchedule.length).toBe(120);
      expect(component.newSchedule.length).toBe(months);
      expect(component.reducedMonths).toBe(reduced);
      expect(component.newFirstPayment).toBeCloseTo(first, 2);
      expect(component.newTotal).toBeCloseTo(total, 2);
      expect(component.newInterestTotal).toBeCloseTo(interest, 2);
      expect(component.newInsuranceTotal).toBeCloseTo(insurance, 2);
      expect(component.totalSaved).toBeCloseTo(saved, 2);
      expect(component.baseTotal).toBeCloseTo(baseTotal, 2);
      expect(component.newSchedule[months - 1].remainingBalance).toBeCloseTo(0, 6);
      expect(principalSum(component.newSchedule)).toBeCloseTo(80000, 6);
    });
  }

  // Easy to verify by hand: 1,200 over 12 months at 0%, repaying 300.
  for (const type of ['annuity', 'linear'] as PaymentType[]) {
    const loan = { amount: 1200, totalPeriod: 12, fixedRate: 0, insuranceRate: null };

    it(`shortens a 0% ${type} loan from 12 to 9 months`, () => {
      repay('simple', type, 'period', loan, 300);

      expect(component.newSchedule.length).toBe(9);
      expect(component.newFirstPayment).toBeCloseTo(100, 8);
      expect(principalSum(component.newSchedule)).toBeCloseTo(900, 6);
    });

    it(`lowers the payment of a 0% ${type} loan from 100 to 75`, () => {
      repay('simple', type, 'amount', loan, 300);

      expect(component.newSchedule.length).toBe(12);
      expect(component.newFirstPayment).toBeCloseTo(75, 8);
      expect(component.diffInstallment).toBeCloseTo(25, 8);
    });
  }

  it('shows only the original schedule without a repayment', () => {
    repay('simple', 'annuity', 'period', {}, 0);

    expect(component.baseSchedule.length).toBe(120);
    expect(component.newSchedule).toEqual([]);
    expect(component.totalSaved).toBe(0);
  });

  it('clears the schedules when the input becomes invalid', () => {
    repay('simple', 'annuity', 'period');
    component.onSimpleInputChanged({ amount: null, period: 120, rate: 6, insuranceRate: null });

    expect(component.baseSchedule).toEqual([]);
    expect(component.newSchedule).toEqual([]);
  });

  it('renders both schedules and both PDF buttons', () => {
    fixture.detectChanges();
    repay('simple', 'annuity', 'period');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('app-amortization-schedule').length).toBe(2);
    expect(element.querySelectorAll('app-payment-summary-cards').length).toBe(2);
  });

  it('passes the rate to the PDF, with variable details only in advanced mode', () => {
    const download = vi.spyOn(component.downloadPdfService, 'downloadPdf').mockResolvedValue();

    repay('simple', 'annuity', 'period');
    component.downloadOriginalSchedulePdf();
    expect(download).toHaveBeenCalledWith(expect.objectContaining({ fixedRate: 6, variableRate: null, fixedMonths: null }));

    repay('advanced', 'linear', 'period');
    component.downloadAfterRepaymentSchedulePdf();
    expect(download).toHaveBeenCalledWith(expect.objectContaining({
      schedule: component.newSchedule, scheduleType: 'linear', fixedRate: 6, variableRate: 8, fixedMonths: 36
    }));
  });

  describe('repaying the whole loan', () => {
    for (const mode of ['simple', 'advanced'] as Mode[]) {
      for (const type of ['annuity', 'linear'] as PaymentType[]) {
        for (const effect of ['period', 'amount'] as Effect[]) {
          it(`saves all interest and insurance: ${mode}, ${type}, reduce ${effect}`, () => {
            for (const repayment of [100000, 150000]) {
              repay(mode, type, effect, {}, repayment);

              expect(component.newSchedule).toEqual([]);
              expect(component.newTotal).toBe(0);
              expect(component.totalSaved).toBeCloseTo(component.baseInterestTotal + component.baseInsuranceTotal, 6);
              expect(component.totalSaved).toBeGreaterThan(0);
              expect(component.reducedMonths).toBe(120);
              expect(component.diffInstallment).toBeCloseTo(component.baseFirstPayment, 6);
            }
          });
        }
      }
    }

    it('shows the congratulations message and no new schedule', () => {
      fixture.detectChanges();
      repay('simple', 'annuity', 'amount', {}, 100000);
      fixture.detectChanges();

      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelector('.feature-card')).not.toBeNull();
      expect(element.querySelectorAll('app-amortization-schedule').length).toBe(1);
    });
  });
});
