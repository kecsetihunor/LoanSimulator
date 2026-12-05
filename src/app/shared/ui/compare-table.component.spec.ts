import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LoanTerms, buildSchedule } from '@core/loan/loan-engine';
import { CompareTableComponent } from './compare-table.component';

const text = (el: Element) => el.textContent!.replace(/[ \t\r\n]+/g, ' ').trim();

describe('CompareTableComponent', () => {
  async function setup(terms: LoanTerms) {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'en-US' }] });
    const fixture = TestBed.createComponent(CompareTableComponent);
    const annuity = buildSchedule(terms, 'annuity');
    const linear = buildSchedule(terms, 'linear');
    fixture.componentRef.setInput('first', annuity);
    fixture.componentRef.setInput('second', linear);
    fixture.componentRef.setInput('firstLabel', 'Egale');
    fixture.componentRef.setInput('secondLabel', 'Descrescătoare');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    return { fixture, el, component: fixture.componentInstance, annuity, linear };
  }

  const terms: LoanTerms = { amount: 250000, months: 300, annualRate: 5.5 };

  it('shows both payments, their difference and the running difference per month', async () => {
    const { el } = await setup(terms);
    const firstRow = [...el.querySelectorAll('tbody tr')][0];
    const cells = [...firstRow.querySelectorAll('td')].map(text);
    expect(cells).toEqual(['1', '1,535.22', '1,979.17', '+443.95', '+443.95', '249,610.61', '249,166.67']);
    expect(firstRow.querySelectorAll('td')[3].className).toContain('text-amber');
  });

  it('ends with the total difference in paid amounts', async () => {
    const { component, annuity, linear } = await setup(terms);
    const last = component.monthly().at(-1)!;
    expect(last.cumulative).toBeCloseTo(linear.totals.paid - annuity.totals.paid, 2);
    expect(last.cumulative).toBeLessThan(0);
  });

  it('says from which month decreasing payments have cost less in total', async () => {
    const { el, component } = await setup(terms);
    const month = component.breakEven()!;
    const rows = component.monthly();
    expect(rows[month - 2].cumulative).toBeGreaterThan(0);
    expect(rows[month - 1].cumulative).toBeLessThan(0);
    expect(text(el.querySelector('[data-test="break-even"]')!)).toContain(`Din luna ${month},`);
    expect(text(el.querySelector('[data-test="break-even"]')!)).toContain('38,117.70');
  });

  it('sums the rows per year', async () => {
    const { el, fixture } = await setup(terms);
    const yearly = [...el.querySelectorAll('[role="radio"]')].find(b => text(b) === 'Anual') as HTMLButtonElement;
    yearly.click();
    await fixture.whenStable();
    const cells = [...el.querySelectorAll('tbody tr')][0].querySelectorAll('td');
    expect(text(cells[0])).toBe('1');
    expect(text(cells[1])).toBe('18,422.62');
    expect(text([...el.querySelectorAll('button')].find(b => text(b).startsWith('Arată toate'))!)).toBe('Arată toate cele 25 rânduri');
  });

  it('shows the insurance of both payment types when the loan has insurance', async () => {
    const { el, annuity, linear } = await setup({ ...terms, insuranceRate: 0.03 });
    const headers = [...el.querySelectorAll('thead th')].map(text);
    expect(headers).toContain('Asigurare');
    const cells = [...el.querySelectorAll('tbody tr')][0].querySelectorAll('td');
    expect(cells).toHaveLength(9);
    expect(text(cells[5])).toBe('75.00');
    expect(text(cells[6])).toBe('75.00');
    expect(annuity.rows[0].insurance).toBeCloseTo(75, 2);
    expect(linear.rows[1].insurance).toBeCloseTo(249166.67 * 0.0003, 2);
    expect(text(el.querySelector('.hint')!)).toContain('Ratele includ asigurarea');
  });

  it('leaves the insurance columns out without insurance', async () => {
    const { el } = await setup(terms);
    expect([...el.querySelectorAll('thead th')].map(text)).not.toContain('Asigurare');
    expect(text(el.querySelector('.hint')!)).not.toContain('asigurarea');
  });

  it('adds early repayments to the difference and to their own column', async () => {
    const { fixture, el, component } = await setup(terms);
    const extras = [{ afterMonth: 12, amount: 20000, effect: 'period' as const }];
    const before = buildSchedule(terms, 'annuity');
    const after = buildSchedule(terms, 'annuity', extras);
    fixture.componentRef.setInput('first', before);
    fixture.componentRef.setInput('second', after);
    fixture.componentRef.setInput('kind', 'repayment');
    await fixture.whenStable();
    expect([...el.querySelectorAll('thead th')].map(text)).toContain('Rambursare');
    const row = component.monthly()[11];
    expect(row.extra).toBe(20000);
    expect(row.difference).toBeCloseTo(20000, 2);
    expect(component.monthly().at(-1)!.cumulative).toBeCloseTo(after.totals.paid - before.totals.paid, 2);
    expect(text(el.querySelector('[data-test="break-even"]')!)).toContain('Rambursarea');
  });

  it('shows no break-even note when both payment types cost the same', async () => {
    const { el, component } = await setup({ amount: 1200, months: 12, annualRate: 0 });
    expect(component.breakEven()).toBeNull();
    expect(el.querySelector('[data-test="break-even"]')).toBeNull();
    expect(text(el.querySelectorAll('tbody tr')[0].querySelectorAll('td')[3])).toBe('0.00');
  });
});
