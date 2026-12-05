import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DurationPipe, MoneyPipe, NumPipe, PercentPipe, formatDuration, formatLoanYear, formatMonths, formatPaymentMonth, formatYears, nextMonth, parseNumber } from './format';

describe('parseNumber', () => {
  it.each([
    ['5,5', 5.5],
    ['5.5', 5.5],
    ['250000', 250000],
    ['2.5', 2.5],
    ['1 250,5', 1250.5],
    ['1.250.000,50', 1250000.5],
    ['1,250,000.50', 1250000.5],
    ['0,03', 0.03],
    ['-2', -2],
    ['12.', 12]
  ])('reads %s as %s', (text, expected) => {
    expect(parseNumber(text)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '.', '-', '1a', '5%'])('returns null for %j', text => {
    expect(parseNumber(text)).toBeNull();
  });
});

describe('parseNumber with a locale', () => {
  it.each([
    ['250.000', 'ro', 250000],
    ['1.250.000', 'ro', 1250000],
    ['141.083,16', 'ro', 141083.16],
    ['5.5', 'ro', 5.5],
    ['0.035', 'ro', 0.035],
    ['5,500', 'ro', 5.5],
    ['250,000', 'en-US', 250000],
    ['5,5', 'en-US', 5.5],
    ['5.500', 'en-US', 5.5]
  ])('reads %s in %s as %s', (text, locale, expected) => {
    expect(parseNumber(text, locale)).toBe(expected);
  });
});

describe('payment dates', () => {
  it('counts from the first payment', () => {
    expect(formatPaymentMonth('2027-01', 1, 'ro')).toBe('ian. 2027');
    expect(formatPaymentMonth('2027-01', 12, 'ro', 'long')).toBe('decembrie 2027');
    expect(formatPaymentMonth('2026-11', 3, 'en-US')).toBe('Jan 2027');
  });

  it('names the calendar years of a loan year', () => {
    expect(formatLoanYear('2027-01', 1)).toBe('2027');
    expect(formatLoanYear('2026-07', 2)).toBe('2027–2028');
  });

  it('starts next month by default', () => {
    expect(nextMonth(new Date(2026, 11, 5))).toBe('2027-01');
    expect(nextMonth(new Date(2026, 4, 31))).toBe('2026-06');
  });
});

describe('durations in Romanian', () => {
  it('uses the right plural for months', () => {
    expect(formatMonths(1, 'ro')).toBe('1 lună');
    expect(formatMonths(3, 'ro')).toBe('3 luni');
    expect(formatMonths(20, 'ro')).toBe('20 de luni');
    expect(formatMonths(0, 'ro')).toBe('0 luni');
  });

  it('uses the right plural for years', () => {
    expect(formatYears(1, 'ro')).toBe('1 an');
    expect(formatYears(10, 'ro')).toBe('10 ani');
    expect(formatYears(25, 'ro')).toBe('25 de ani');
  });

  it('combines years and months', () => {
    expect(formatDuration(7, 'ro')).toBe('7 luni');
    expect(formatDuration(120, 'ro')).toBe('10 ani');
    expect(formatDuration(126, 'ro')).toBe('10 ani și 6 luni');
    expect(formatDuration(13, 'ro')).toBe('1 an și 1 lună');
  });
});

describe('pipes', () => {
  function pipe<T>(type: new () => T, locale: string): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: locale }] });
    return TestBed.runInInjectionContext(() => new type());
  }

  it('formats money in the page locale with a non-breaking space before the symbol', () => {
    expect(pipe(MoneyPipe, 'ro').transform(1234.5, { code: 'RON', symbol: 'lei' })).toBe('1.234,50 lei');
    expect(pipe(MoneyPipe, 'en-US').transform(1234.5, { code: 'EUR', symbol: '€' })).toBe('1,234.50 €');
  });

  it('shows a dash for missing numbers', () => {
    const money = pipe(MoneyPipe, 'ro');
    expect(money.transform(null, { code: 'RON', symbol: 'lei' })).toBe('–');
    expect(money.transform(Number.NaN, { code: 'RON', symbol: 'lei' })).toBe('–');
  });

  it('formats plain numbers and percentages', () => {
    expect(pipe(NumPipe, 'en-US').transform(1000)).toBe('1,000.00');
    expect(pipe(PercentPipe, 'en-US').transform(0.0645)).toBe('6.45%');
  });

  it('formats durations', () => {
    expect(pipe(DurationPipe, 'ro').transform(300)).toBe('25 de ani');
    expect(pipe(DurationPipe, 'ro').transform(null)).toBe('–');
  });
});
