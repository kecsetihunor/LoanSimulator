import {
  ExtraPayment, LoanTerms, RepaymentEffect, RepaymentType, ScheduleRow,
  annualPercentageRate, annuityPayment, buildSchedule, compareRepayment, validateTerms
} from './loan-engine';

const sum = (rows: ScheduleRow[], pick: (row: ScheduleRow) => number) => rows.reduce((total, row) => total + pick(row), 0);
const types: RepaymentType[] = ['annuity', 'linear'];

const fixed = (amount: number, months: number, annualRate: number, insuranceRate: number | null = null): LoanTerms =>
  ({ amount, months, annualRate, insuranceRate });
const withVariable = (terms: LoanTerms, fixedMonths: number, annualRate: number): LoanTerms =>
  ({ ...terms, variable: { fixedMonths, annualRate } });

describe('loan engine', () => {
  describe('annuityPayment', () => {
    it('matches the standard annuity formula', () => {
      expect(annuityPayment(100000, 120, 6)).toBeCloseTo(1110.205, 3);
    });

    it('splits the amount evenly at 0% interest', () => {
      expect(annuityPayment(1200, 12, 0)).toBe(100);
    });

    it('rejects invalid parameters', () => {
      expect(() => annuityPayment(0, 12, 5)).toThrow('Invalid loan parameters');
      expect(() => annuityPayment(1000, 0, 5)).toThrow('Invalid loan parameters');
      expect(() => annuityPayment(1000, 12, -1)).toThrow('Invalid loan parameters');
    });
  });

  describe('validateTerms', () => {
    it('accepts a normal loan', () => {
      expect(validateTerms(withVariable(fixed(1000, 12, 5, 0.03), 6, 7))).toEqual([]);
    });

    it('names every invalid field', () => {
      expect(validateTerms({ amount: 0, months: 500, annualRate: -1, insuranceRate: -1, variable: { fixedMonths: 0, annualRate: -1 } }))
        .toEqual(['amount', 'months', 'annualRate', 'fixedMonths', 'variableRate', 'insuranceRate']);
      expect(validateTerms(fixed(1000, 12.5, 5))).toEqual(['months']);
    });

    it('makes buildSchedule throw', () => {
      expect(() => buildSchedule(fixed(0, 12, 5), 'annuity')).toThrow('Invalid loan parameters: amount');
    });
  });

  describe('every schedule', () => {
    for (const type of types) {
      for (const insurance of [null, 0.03]) {
        for (const variable of [false, true]) {
          const terms = variable ? withVariable(fixed(100000, 120, 6, insurance), 36, 8) : fixed(100000, 120, 6, insurance);

          it(`repays the loan with consistent rows (${type}, insurance ${insurance}, variable ${variable})`, () => {
            const { rows, totals } = buildSchedule(terms, type);

            expect(rows.length).toBe(120);
            expect(rows.map(r => r.month)).toEqual(Array.from({ length: 120 }, (_, i) => i + 1));
            expect(sum(rows, r => r.principal)).toBeCloseTo(100000, 6);
            expect(rows[119].remainingBalance).toBe(0);

            let balance = 100000;
            for (const row of rows) {
              expect(row.payment).toBeCloseTo(row.principal + row.interest + (row.insurance ?? 0), 8);
              expect(row.interest).toBeCloseTo(balance * row.annualRate / 1200, 8);
              if (insurance === null) {
                expect(row.insurance).toBeNull();
              } else {
                expect(row.insurance!).toBeCloseTo(balance * insurance / 100, 8);
              }
              balance -= row.principal;
              expect(row.remainingBalance).toBeCloseTo(Math.max(balance, 0), 6);
            }

            expect(totals.payments).toBeCloseTo(sum(rows, r => r.payment), 8);
            expect(totals.paid).toBeCloseTo(totals.payments, 8);
            expect(totals.extra).toBe(0);
          });
        }
      }
    }
  });

  it('leaves no balance behind, even for large amounts and high rates', () => {
    for (const months of [1, 12, 300, 480]) {
      for (const annualRate of [0.01, 5.5, 99]) {
        for (const type of types) {
          const { rows, totals } = buildSchedule(fixed(1e8, months, annualRate), type);
          expect(rows).toHaveLength(months);
          expect(rows.at(-1)!.remainingBalance).toBe(0);
          expect(totals.principal).toBeCloseTo(1e8, 4);
        }
      }
    }
  });

  describe('fixed rate', () => {
    it('keeps the annuity payment constant', () => {
      const { rows, totals } = buildSchedule(fixed(100000, 120, 6), 'annuity');

      rows.forEach(row => expect(row.payment).toBeCloseTo(1110.205, 3));
      expect(totals.payments).toBeCloseTo(133224.60, 2);
      expect(totals.interest).toBeCloseTo(33224.60, 2);
    });

    it('keeps the linear principal constant', () => {
      const { rows, totals } = buildSchedule(fixed(100000, 120, 6), 'linear');

      rows.forEach(row => expect(row.principal).toBeCloseTo(100000 / 120, 8));
      expect(totals.firstPayment).toBeCloseTo(1333.33, 2);
      expect(totals.lastPayment).toBeCloseTo(837.50, 2);
      expect(totals.highestPayment).toBeCloseTo(1333.33, 2);
      expect(totals.interest).toBeCloseTo(30250, 6);
    });

    // Insurance is a monthly percentage of the balance (not divided by 12).
    it('charges insurance monthly on the remaining balance', () => {
      const { rows, totals } = buildSchedule(fixed(1200, 12, 0, 1), 'linear');

      expect(rows[0].insurance).toBeCloseTo(12, 8);
      expect(rows[11].insurance).toBeCloseTo(1, 8);
      expect(totals.insurance).toBeCloseTo(78, 8);
    });
  });

  describe('fixed then variable rate', () => {
    it('switches the linear interest rate after the fixed months', () => {
      const { rows, totals } = buildSchedule(withVariable(fixed(1200, 12, 12), 6, 24), 'linear');

      expect(rows[5].interest).toBeCloseTo(7, 8);
      expect(rows[6].interest).toBeCloseTo(12, 8);
      expect(totals.interest).toBeCloseTo(57 + 42, 8);
    });

    it('recalculates the annuity payment on the balance left after the fixed months', () => {
      const fixedOnly = buildSchedule(fixed(100000, 120, 6), 'annuity').rows;
      const rows = buildSchedule(withVariable(fixed(100000, 120, 6), 36, 8), 'annuity').rows;
      const expected = annuityPayment(rows[35].remainingBalance, 84, 8);

      expect(rows.slice(0, 36)).toEqual(fixedOnly.slice(0, 36));
      rows.slice(36).forEach(row => expect(row.payment).toBeCloseTo(expected, 8));
    });

    it('equals the fixed schedule when the fixed months cover the whole period', () => {
      for (const type of types) {
        expect(buildSchedule(withVariable(fixed(5000, 24, 6, 0.02), 24, 9), type))
          .toEqual(buildSchedule(fixed(5000, 24, 6, 0.02), type));
      }
    });
  });

  describe('annual percentage rate', () => {
    it('equals the compounded nominal rate without insurance', () => {
      expect(buildSchedule(fixed(100000, 120, 6), 'annuity').totals.apr).toBeCloseTo(Math.pow(1.005, 12) - 1, 8);
      expect(buildSchedule(fixed(100000, 120, 6), 'linear').totals.apr).toBeCloseTo(Math.pow(1.005, 12) - 1, 8);
    });

    it('has no finite value when the fees take the whole loan', () => {
      const { rows } = buildSchedule(fixed(1000, 12, 5), 'annuity');
      expect(annualPercentageRate(1000, rows, 1000)).toBe(Infinity);
      expect(annualPercentageRate(1000, rows, 900)).toBeGreaterThan(10);
      expect(annualPercentageRate(1000, rows, 900)).toBeLessThan(Infinity);
    });

    it('is zero for a free loan and higher with insurance', () => {
      expect(buildSchedule(fixed(1200, 12, 0), 'annuity').totals.apr).toBeCloseTo(0, 8);
      expect(buildSchedule(fixed(100000, 120, 6, 0.03), 'annuity').totals.apr).toBeGreaterThan(0.0617 + 0.003);
    });
  });

  describe('early repayment', () => {
    // Results the previous app produced (one row corrected below) for 100,000 over 120 months, 6% fixed (36 months),
    // 8% variable, 0.03% insurance, 20,000 repaid before the first payment.
    const snapshot: [boolean, RepaymentType, RepaymentEffect, number, number, number, number, number, number, number][] = [
      // variable, type, effect, months, first payment, payments, interest, insurance, saved, base payments
      [false, 'annuity', 'period', 90, 1134.21, 100611.12, 19444.46, 1166.67, 14606.95, 135218.08],
      [false, 'annuity', 'payment', 120, 912.16, 108174.46, 26579.68, 1594.78, 7043.62, 135218.08],
      [false, 'linear', 'period', 96, 1257.33, 100564.00, 19400.00, 1164.00, 11501.00, 132065.00],
      [false, 'linear', 'payment', 120, 1090.67, 105652.00, 24200.00, 1452.00, 6413.00, 132065.00],
      // The previous app kept the original schedule's payment after the rate change (89 months, 18,536.65 saved);
      // a bank recalculates it on the real balance over the shortened term.
      [true, 'annuity', 'period', 90, 1134.21, 103311.17, 22134.65, 1176.52, 18169.99, 141481.15],
      [true, 'annuity', 'payment', 120, 912.16, 113184.92, 31572.58, 1612.34, 8296.23, 141481.15],
      [true, 'linear', 'period', 96, 1257.33, 103105.67, 21941.67, 1164.00, 13917.67, 137023.33],
      [true, 'linear', 'payment', 120, 1090.67, 109618.67, 28166.67, 1452.00, 7404.67, 137023.33],
    ];
    const loan = (variable: boolean) => variable ? withVariable(fixed(100000, 120, 6, 0.03), 36, 8) : fixed(100000, 120, 6, 0.03);

    for (const [variable, type, effect, months, first, payments, interest, insurance, saved, basePayments] of snapshot) {
      it(`keeps the previous results: variable ${variable}, ${type}, ${effect}`, () => {
        const result = compareRepayment(loan(variable), type, [{ afterMonth: 0, amount: 20000, effect }]);
        const { totals, rows } = result.after;

        expect(totals.months).toBe(months);
        expect(result.monthsSaved).toBe(120 - months);
        expect(totals.firstPayment).toBeCloseTo(first, 2);
        expect(result.paymentAfter).toBeCloseTo(first, 2);
        expect(totals.payments).toBeCloseTo(payments, 2);
        expect(totals.interest).toBeCloseTo(interest, 2);
        expect(totals.insurance).toBeCloseTo(insurance, 2);
        expect(result.saved).toBeCloseTo(saved, 2);
        expect(result.before.totals.payments).toBeCloseTo(basePayments, 2);
        expect(totals.extra).toBe(20000);
        expect(totals.principal).toBeCloseTo(80000, 6);
        expect(rows.at(-1)!.remainingBalance).toBe(0);
      });
    }

    // Easy to verify by hand: 1,200 over 12 months at 0%, repaying 300.
    for (const type of types) {
      it(`shortens a 0% ${type} loan from 12 to 9 months`, () => {
        const { after } = compareRepayment(fixed(1200, 12, 0), type, [{ afterMonth: 0, amount: 300, effect: 'period' }]);

        expect(after.totals.months).toBe(9);
        expect(after.totals.firstPayment).toBeCloseTo(100, 8);
      });

      it(`lowers the payment of a 0% ${type} loan from 100 to 75`, () => {
        const result = compareRepayment(fixed(1200, 12, 0), type, [{ afterMonth: 0, amount: 300, effect: 'payment' }]);

        expect(result.after.totals.months).toBe(12);
        expect(result.paymentBefore).toBeCloseTo(100, 8);
        expect(result.paymentAfter).toBeCloseTo(75, 8);
      });

      it(`repays during the loan: 0% ${type}, 300 after month 3`, () => {
        const period = compareRepayment(fixed(1200, 12, 0), type, [{ afterMonth: 3, amount: 300, effect: 'period' }]);
        expect(period.after.rows[2].extra).toBe(300);
        expect(period.after.rows[2].remainingBalance).toBeCloseTo(600, 8);
        expect(period.after.totals.months).toBe(9);

        const payment = compareRepayment(fixed(1200, 12, 0), type, [{ afterMonth: 3, amount: 300, effect: 'payment' }]);
        expect(payment.after.totals.months).toBe(12);
        expect(payment.paymentBefore).toBeCloseTo(100, 8);
        expect(payment.paymentAfter).toBeCloseTo(600 / 9, 8);
      });
    }

    it('combines several repayments', () => {
      const { after } = buildScheduleWith([
        { afterMonth: 2, amount: 200, effect: 'period' },
        { afterMonth: 5, amount: 100, effect: 'payment' }
      ]);

      expect(after.totals.extra).toBe(300);
      expect(after.totals.principal + after.totals.extra).toBeCloseTo(1200, 8);
      expect(after.rows.at(-1)!.remainingBalance).toBe(0);
    });

    it('saves interest when repaying later in a variable-rate loan', () => {
      const result = compareRepayment(withVariable(fixed(100000, 120, 6), 36, 8), 'annuity', [{ afterMonth: 36, amount: 20000, effect: 'payment' }]);

      expect(result.after.rows.slice(0, 35)).toEqual(result.before.rows.slice(0, 35));
      expect(result.saved).toBeGreaterThan(0);
      expect(result.paymentAfter).toBeLessThan(result.paymentBefore);
    });

    for (const type of types) {
      for (const effect of ['period', 'payment'] as RepaymentEffect[]) {
        it(`saves all interest and insurance when everything is repaid (${type}, ${effect})`, () => {
          for (const amount of [100000, 150000]) {
            const result = compareRepayment(fixed(100000, 120, 6, 0.03), type, [{ afterMonth: 0, amount, effect }]);

            expect(result.after.rows).toEqual([]);
            expect(result.after.totals.extra).toBe(100000);
            expect(result.saved).toBeCloseTo(result.before.totals.interest + result.before.totals.insurance, 6);
            expect(result.monthsSaved).toBe(120);
            expect(result.paymentAfter).toBe(0);
          }
        });
      }
    }

    it('spreads the balance over the shortened term when the rate changes after a period repayment', () => {
      const terms = withVariable(fixed(250000, 300, 5.5), 36, 8);
      const { after } = compareRepayment(terms, 'annuity', [{ afterMonth: 12, amount: 50000, effect: 'period' }]);
      const end = after.totals.months;
      // Same payment until the rate changes, then the bank's new payment for the balance and the months left.
      expect(after.rows[35].payment).toBeCloseTo(after.rows[0].payment, 8);
      expect(after.rows[36].payment).toBeCloseTo(annuityPayment(after.rows[35].remainingBalance, end - 36, 8), 8);
      expect(after.rows.slice(36, -1).every(r => Math.abs(r.payment - after.rows[36].payment) < 1e-6)).toBe(true);
      // Paying 1535.22 a month, 195,207.77 at 5.5% takes 192 more months: the loan ends after month 204.
      expect(end).toBe(204);
    });

    for (const type of types) {
      it(`repays everything after a period repayment in the last fixed month, when the new rate is higher (${type})`, () => {
        // At 8% the old payment would not even cover the interest; the term is counted at the rate it was made for.
        const terms = withVariable(fixed(250000, 300, 5.5), 36, 8);
        const { rows, totals } = buildSchedule(terms, type, [{ afterMonth: 36, amount: 10000, effect: 'period' }]);
        expect(totals.months).toBeGreaterThan(250);
        expect(totals.months).toBeLessThan(300);
        expect(rows.at(-1)!.remainingBalance).toBe(0);
        expect(totals.principal + totals.extra).toBeCloseTo(250000, 6);
      });
    }

    it('keeps the shortened end when a later repayment lowers the payment', () => {
      const terms = fixed(250000, 300, 5.5);
      const shorter = buildSchedule(terms, 'annuity', [{ afterMonth: 12, amount: 50000, effect: 'period' }]);
      const both = buildSchedule(terms, 'annuity', [
        { afterMonth: 12, amount: 50000, effect: 'period' },
        { afterMonth: 24, amount: 1000, effect: 'payment' }
      ]);
      expect(both.totals.months).toBe(shorter.totals.months);
      expect(both.rows[24].payment).toBeLessThan(shorter.rows[24].payment);
    });

    for (const type of types) {
      it(`ends with a short last payment when a period repayment leaves less than one month (${type})`, () => {
        const plain = buildSchedule(fixed(250000, 300, 5.5), type);
        const left = 100;
        const amount = plain.rows[11].remainingBalance - left;
        const { rows, totals } = buildSchedule(fixed(250000, 300, 5.5), type, [{ afterMonth: 12, amount, effect: 'period' }]);
        expect(totals.months).toBe(13);
        expect(rows[12].principal).toBeCloseTo(left, 8);
        expect(rows[12].payment).toBeCloseTo(left * (1 + 5.5 / 1200), 8);
        expect(totals.principal + totals.extra).toBeCloseTo(250000, 6);
      });
    }

    it('drops the months a decreasing-payment repayment covers in full and spreads the rest, like the bank', () => {
      // 12,000 over 12 months: 1,000 a month. 4,700 covers 4 months; the 7,300 left is spread over the 8 that remain.
      const { rows, totals } = buildSchedule(fixed(12000, 12, 5), 'linear', [{ afterMonth: 0, amount: 4700, effect: 'period' }]);
      expect(totals.months).toBe(8);
      rows.forEach(row => expect(row.principal).toBeCloseTo(912.5, 8));
      expect(totals.interest).toBeCloseTo(7300 * 5 / 1200 * 4.5, 8);
    });

    it('drops only whole months during the loan and spreads the rest over the months left', () => {
      // 120,000 over 60 months: 2,000 a month. After month 6, 108,000 is left over 54 months; 5,100 covers 2 of them,
      // so the 102,900 left is spread over 52 months.
      const { rows, totals } = buildSchedule(fixed(120000, 60, 5), 'linear', [{ afterMonth: 6, amount: 5100, effect: 'period' }]);
      expect(totals.months).toBe(58);
      expect(rows[5].principal).toBeCloseTo(2000, 8);
      expect(rows[6].principal).toBeCloseTo(102900 / 52, 8);
      expect(rows.at(-1)!.principal).toBeCloseTo(102900 / 52, 8);
    });

    it('ignores zero repayments', () => {
      const result = compareRepayment(fixed(1200, 12, 5), 'annuity', [{ afterMonth: 0, amount: 0, effect: 'period' }]);

      expect(result.after).toEqual(result.before);
      expect(result.saved).toBe(0);
    });
  });
});

function buildScheduleWith(extras: ExtraPayment[]) {
  return compareRepayment({ amount: 1200, months: 12, annualRate: 0 }, 'linear', extras);
}
