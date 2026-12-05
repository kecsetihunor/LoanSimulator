import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ExtraPayment, LoanTerms, buildSchedule } from '@core/loan/loan-engine';
import { BalanceChartComponent } from './balance-chart.component';

describe('BalanceChartComponent', () => {
  const terms: LoanTerms = { amount: 250000, months: 300, annualRate: 5.5 };

  async function setup(extras: ExtraPayment[]) {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'en-US' }] });
    const fixture = TestBed.createComponent(BalanceChartComponent);
    const before = buildSchedule(terms, 'annuity');
    const after = buildSchedule(terms, 'annuity', extras);
    fixture.componentRef.setInput('before', before);
    fixture.componentRef.setInput('after', after);
    await fixture.whenStable();
    return { el: fixture.nativeElement as HTMLElement, chart: fixture.componentInstance, before, after };
  }

  it('starts both lines at the loan amount and ends them at zero', async () => {
    const { chart, before, after } = await setup([{ afterMonth: 12, amount: 20000, effect: 'period' }]);
    for (const schedule of [before, after]) {
      const points = chart.points(schedule);
      expect(points[0]).toEqual([0, 250000]);
      expect(points.at(-1)![0]).toBe(schedule.rows.length);
      expect(points.at(-1)![1]).toBeCloseTo(0, 2);
    }
  });

  it('shows the repayment as a straight drop in its month', async () => {
    const { chart, after } = await setup([{ afterMonth: 12, amount: 20000, effect: 'period' }]);
    const month12 = chart.points(after).filter(([m]) => m === 12);
    expect(month12).toHaveLength(2);
    expect(month12[0][1] - month12[1][1]).toBeCloseTo(20000, 2);
  });

  it('drops at month 0 for a repayment before the first payment', async () => {
    const { chart, after } = await setup([{ afterMonth: 0, amount: 50000, effect: 'payment' }]);
    expect(chart.points(after).slice(0, 2)).toEqual([[0, 250000], [0, 200000]]);
  });

  it('labels the axes with the amount and whole years', async () => {
    const { el } = await setup([]);
    const labels = [...el.querySelectorAll('span.absolute')].map(s => s.textContent!.trim());
    expect(labels).toContain('250K');
    expect(labels).toContain('0');
    expect(labels.slice(-6)).toEqual(['0', '5', '10', '15', '20', '25']);
  });
});
