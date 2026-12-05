import { Pipe, PipeTransform, LOCALE_ID, inject } from '@angular/core';
import { Currency } from '@core/services/currency.service';

/** "1.234,56 lei" in Romanian, "1,234.56 lei" in English. */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(value: number | null | undefined, currency: Currency, decimals = 2): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return '–';
    const number = value.toLocaleString(this.locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return `${number} ${currency.symbol}`;
  }
}

/** Plain number in the page's locale. */
@Pipe({ name: 'num' })
export class NumPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(value: number | null | undefined, decimals = 2): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return '–';
    return value.toLocaleString(this.locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }
}

/** 0.0645 → "6,45%". */
@Pipe({ name: 'percent2' })
export class PercentPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return '–';
    return value.toLocaleString(this.locale, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}

/** Number of months as words: "1 lună", "3 luni", "20 de luni" / "1 month", "20 months". */
export function formatMonths(months: number, locale: string): string {
  const rule = new Intl.PluralRules(locale).select(months);
  const unit = rule === 'one' ? $localize`:@@unit.month.one:lună`
    : rule === 'few' ? $localize`:@@unit.month.few:luni`
    : $localize`:@@unit.month.other:de luni`;
  return `${months} ${unit}`;
}

export function formatYears(years: number, locale: string): string {
  const rule = new Intl.PluralRules(locale).select(years);
  const unit = rule === 'one' ? $localize`:@@unit.year.one:an`
    : rule === 'few' ? $localize`:@@unit.year.few:ani`
    : $localize`:@@unit.year.other:de ani`;
  return `${years} ${unit}`;
}

/** 126 → "10 ani și 6 luni"; 120 → "10 ani"; 7 → "7 luni". */
export function formatDuration(months: number, locale: string): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (!years) return formatMonths(rest, locale);
  if (!rest) return formatYears(years, locale);
  const y = formatYears(years, locale);
  const m = formatMonths(rest, locale);
  return $localize`:@@unit.yearsAndMonths:${y}:YEARS: și ${m}:MONTHS:`;
}

@Pipe({ name: 'months' })
export class MonthsPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);
  transform(value: number | null | undefined): string {
    return value === null || value === undefined ? '–' : formatMonths(value, this.locale);
  }
}

@Pipe({ name: 'duration' })
export class DurationPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);
  transform(value: number | null | undefined): string {
    return value === null || value === undefined ? '–' : formatDuration(value, this.locale);
  }
}

/**
 * Reads "5,5", "5.5", "250 000" or "250.000,50" the way people type them.
 * With a locale, a lone group of its thousands separator ("250.000" in Romanian) means thousands.
 */
export function parseNumber(text: string, locale?: string): number | null {
  let s = text.replace(/[\s\u00a0']/g, '');
  if (!s) return null;
  if (locale) {
    const group = (1.5).toLocaleString(locale).includes(',') ? '\\.' : ',';
    if (new RegExp(`^-?[1-9]\\d{0,2}(${group}\\d{3})+$`).test(s)) s = s.replace(new RegExp(group, 'g'), '');
  }
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // Both present: the last one is the decimal separator.
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lastComma > -1) {
    s = s.replace(',', '.');
  } else if ((s.match(/\./g) ?? []).length > 1) {
    s = s.replace(/\./g, '');
  }
  if (!/^-?\d*\.?\d*$/.test(s) || s === '.' || s === '-') return null;
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

/** "2027-01" → the month of payment `month` (1 = the first payment), as a Date on its first day. */
export function paymentDate(start: string, month: number): Date {
  const [year, first] = start.split('-').map(Number);
  return new Date(year, first - 1 + month - 1, 1);
}

/** Payment `month` as "ian. 2027" / "Jan 2027". */
export function formatPaymentMonth(start: string, month: number, locale: string, style: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat(locale, { month: style, year: 'numeric' }).format(paymentDate(start, month));
}

/** Calendar year(s) of loan year `year`: "2027", or "2027–2028" when it spans two. */
export function formatLoanYear(start: string, year: number): string {
  const from = paymentDate(start, (year - 1) * 12 + 1).getFullYear();
  const to = paymentDate(start, year * 12).getFullYear();
  return from === to ? String(from) : `${from}–${to}`;
}

/** The month after `today`, as "2027-01". */
export function nextMonth(today = new Date()): string {
  const date = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export const START_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
