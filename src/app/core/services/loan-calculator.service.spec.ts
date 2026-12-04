import { TestBed } from '@angular/core/testing';
import { PaymentScheduleRow, PaymentType } from '@shared/models/loan.models';
import { LoanCalculatorService } from './loan-calculator.service';

const sum = (rows: PaymentScheduleRow[], key: 'payment' | 'principal' | 'interest' | 'insurance') =>
  rows.reduce((total, row) => total + (row[key] ?? 0), 0);

describe('LoanCalculatorService', () => {
  let service: LoanCalculatorService;

  beforeEach(() => {
    service = TestBed.inject(LoanCalculatorService);
  });

  describe('calculateMonthlyPaymentAnnuity', () => {
    it('matches the standard annuity formula', () => {
      expect(service.calculateMonthlyPaymentAnnuity(100000, 120, 6)).toBeCloseTo(1110.205, 3);
    });

    it('splits the amount evenly at 0% interest', () => {
      expect(service.calculateMonthlyPaymentAnnuity(1200, 12, 0)).toBe(100);
    });

    it('rejects invalid parameters', () => {
      expect(() => service.calculateMonthlyPaymentAnnuity(0, 12, 5)).toThrowError('Invalid loan parameters');
      expect(() => service.calculateMonthlyPaymentAnnuity(1000, 0, 5)).toThrowError('Invalid loan parameters');
      expect(() => service.calculateMonthlyPaymentAnnuity(1000, 12, -1)).toThrowError('Invalid loan parameters');
    });
  });

  describe('every schedule', () => {
    const types: PaymentType[] = ['annuity', 'linear'];

    for (const type of types) {
      for (const insurance of [null, 0.03]) {
        const label = `${type}, insurance ${insurance}`;

        it(`repays the whole loan with consistent rows (fixed rate, ${label})`, () => {
          expectConsistent(service.generateAmortizationSchedule(100000, 120, 6, insurance, type), 100000, 120, insurance);
        });

        it(`repays the whole loan with consistent rows (fixed + variable, ${label})`, () => {
          expectConsistent(
            service.generateVariableAmortizationSchedule(100000, 120, 6, 36, 8, insurance, type), 100000, 120, insurance);
        });
      }
    }

    function expectConsistent(rows: PaymentScheduleRow[], amount: number, months: number, insurance: number | null) {
      expect(rows.length).toBe(months);
      expect(rows.map(r => r.month)).toEqual(Array.from({ length: months }, (_, i) => i + 1));
      expect(sum(rows, 'principal')).toBeCloseTo(amount, 6);
      expect(rows[months - 1].remainingBalance).toBeCloseTo(0, 6);

      let balance = amount;
      for (const row of rows) {
        expect(row.payment).toBeCloseTo(row.principal + row.interest + (row.insurance ?? 0), 8);
        if (insurance === null) {
          expect(row.insurance).toBeNull();
        } else {
          expect(row.insurance!).toBeCloseTo(balance * insurance / 100, 8);
        }
        balance -= row.principal;
        expect(row.remainingBalance).toBeCloseTo(balance, 6);
      }
    }
  });

  describe('fixed rate', () => {
    it('keeps the annuity payment constant', () => {
      const rows = service.generateAmortizationSchedule(100000, 120, 6, null);

      rows.forEach(row => expect(row.payment).toBeCloseTo(1110.205, 3));
      expect(sum(rows, 'payment')).toBeCloseTo(133224.60, 2);
      expect(sum(rows, 'interest')).toBeCloseTo(33224.60, 2);
    });

    it('keeps the linear principal constant', () => {
      const rows = service.generateAmortizationSchedule(100000, 120, 6, null, 'linear');

      rows.forEach(row => expect(row.principal).toBeCloseTo(100000 / 120, 8));
      expect(rows[0].payment).toBeCloseTo(1333.33, 2);
      expect(sum(rows, 'interest')).toBeCloseTo(30250, 6);
    });

    // Insurance is a monthly percentage of the balance (not divided by 12).
    it('charges insurance monthly on the remaining balance', () => {
      const rows = service.generateAmortizationSchedule(1200, 12, 0, 1, 'linear');

      expect(rows[0].insurance).toBeCloseTo(12, 8);
      expect(rows[11].insurance).toBeCloseTo(1, 8);
      expect(sum(rows, 'insurance')).toBeCloseTo(78, 8);
    });
  });

  describe('fixed then variable rate', () => {
    it('switches the linear interest rate after the fixed months', () => {
      const rows = service.generateVariableLinearSchedule(1200, 12, 12, 6, 24, null);

      expect(rows[5].interest).toBeCloseTo(7, 8);
      expect(rows[6].interest).toBeCloseTo(12, 8);
      expect(sum(rows, 'interest')).toBeCloseTo(57 + 42, 8);
    });

    it('recalculates the annuity payment on the balance left after the fixed months', () => {
      const fixedOnly = service.generateAmortizationSchedule(100000, 120, 6, null);
      const rows = service.generateVariableAnnuitySchedule(100000, 120, 6, 36, 8, null);
      const expected = service.calculateMonthlyPaymentAnnuity(rows[35].remainingBalance, 84, 8);

      expect(rows.slice(0, 36)).toEqual(fixedOnly.slice(0, 36));
      rows.slice(36).forEach(row => expect(row.payment).toBeCloseTo(expected, 8));
    });

    it('equals the fixed schedule when the fixed months cover the whole period', () => {
      for (const type of ['annuity', 'linear'] as PaymentType[]) {
        expect(service.generateVariableAmortizationSchedule(5000, 24, 6, 24, 9, 0.02, type))
          .toEqual(service.generateAmortizationSchedule(5000, 24, 6, 0.02, type));
      }
    });
  });
});
