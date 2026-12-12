import { LoanTerms, RepaymentType, Schedule } from '@core/loan/loan-engine';
import { formatMonths, formatPaymentMonth, paymentDate } from '@app/shared/format/format';

/** A schedule to export, as the calculator and the repayment page show it. */
export interface ScheduleRequest {
  terms: LoanTerms;
  type: RepaymentType;
  schedule: Schedule;
  /** Month of the first payment ("2027-01"), for a date column. */
  start?: string | null;
}

/**
 * A value in an export: plain text, or text with the number (or date) behind it, so the PDF can print the text and
 * the spreadsheet can keep a real number that people can calculate with.
 */
export type ReportCell = string | { text: string; value: number | Date; format: 'money' | 'percent' | 'month' | 'number' };

/**
 * A titled block of a report: label/value pairs, a line of text, or a table whose first column is text and the rest
 * numbers. `highlight` sets the text apart as the report's conclusion.
 */
export interface ReportSection {
  title: string;
  text?: string;
  highlight?: boolean;
  details?: [string, ReportCell][];
  table?: { headers: string[]; rows: ReportCell[][] };
}

export function cellText(cell: ReportCell): string {
  return typeof cell === 'string' ? cell : cell.text;
}

/** Everything a schedule export shows, worked out once for the PDF and the spreadsheet. */
export interface ScheduleReport {
  /** Repayment type, the headline of the export. */
  typeLabel: string;
  /** Amount and period in one line. */
  summary: string;
  tiles: [string, ReportCell][];
  details: [string, ReportCell][];
  headers: string[];
  /** Leading columns that are text (month, date); the rest are amounts. */
  textColumns: number;
  /** Column of the early repayments, which both exports highlight, or -1. */
  extraColumn: number;
  rows: ReportCell[][];
  totals: ReportCell[];
}

export function scheduleReport({ terms, type, schedule, start }: ScheduleRequest, locale: string, symbol: string): ScheduleReport {
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n = (value: number) => number.format(value);
  const amount = (value: number): ReportCell => ({ text: n(value), value, format: 'money' });
  const money = (value: number): ReportCell => ({ text: `${n(value)} ${symbol}`, value, format: 'money' });
  /** Rates are entered as percent (5.2); the spreadsheet stores the fraction (0.052) with a percent format. */
  const percent = (value: number): ReportCell => ({ text: `${value.toLocaleString(locale)}%`, value: value / 100, format: 'percent' });
  const months = (value: number) => formatMonths(value, locale);
  const hasInsurance = terms.insuranceRate != null;
  const hasExtra = schedule.rows.some(r => r.extra > 0) || schedule.totals.extra > 0;
  const typeLabel = type === 'annuity' ? $localize`:@@type.annuity:Rate egale` : $localize`:@@type.linear:Rate descrescătoare`;
  const t = schedule.totals;

  const tiles: [string, ReportCell][] = [
    [$localize`:@@calculator.firstPayment:Prima rată`, money(t.firstPayment)],
    [$localize`:@@summary.interest:Dobândă totală`, money(t.interest)],
    [$localize`:@@summary.total:Total de plată`, money(t.paid)],
    [$localize`:@@summary.apr:DAE estimată`, {
      text: `${(t.apr * 100).toLocaleString(locale, { maximumFractionDigits: 2 })}%`, value: Math.round(t.apr * 10000) / 10000, format: 'percent'
    }]
  ];

  const details: [string, ReportCell][] = [
    [$localize`:@@pdf.amount:Suma creditului`, money(terms.amount)],
    [$localize`:@@pdf.period:Perioada`, months(terms.months)]
  ];
  if (terms.variable && terms.variable.fixedMonths < terms.months) {
    details.push([$localize`:@@pdf.fixedRate:Dobândă fixă`, `${cellText(percent(terms.annualRate))} (${$localize`:@@pdf.firstMonths:primele ${months(terms.variable.fixedMonths)}:MONTHS:`})`]);
    details.push([$localize`:@@pdf.variableRate:Dobândă variabilă`, `${cellText(percent(terms.variable.annualRate))} (${$localize`:@@pdf.restMonths:restul de ${months(terms.months - terms.variable.fixedMonths)}:MONTHS:`})`]);
  } else {
    details.push([$localize`:@@pdf.rate:Dobândă`, percent(terms.annualRate)]);
  }
  if (hasInsurance) {
    details.push([$localize`:@@pdf.insurance:Asigurare de viață (lunar)`, percent(terms.insuranceRate!)]);
  }
  details.push([$localize`:@@pdf.type:Tip rate`, typeLabel]);
  if (hasExtra) {
    details.push([$localize`:@@pdf.extra:Rambursare anticipată`, money(t.extra)]);
  }

  const headers = [
    $localize`:@@schedule.month:Luna`,
    ...(start ? [$localize`:@@schedule.date:Data`] : []),
    $localize`:@@schedule.payment:Rată`, $localize`:@@schedule.principal:Principal`,
    $localize`:@@schedule.interest:Dobândă`,
    ...(hasInsurance ? [$localize`:@@schedule.insurance:Asigurare`] : []),
    ...(hasExtra ? [$localize`:@@schedule.extra:Rambursare`] : []),
    $localize`:@@schedule.balance:Sold rămas`
  ];
  const textColumns = start ? 2 : 1;
  const rows: ReportCell[][] = schedule.rows.map(row => [
    { text: String(row.month), value: row.month, format: 'number' },
    ...(start ? [{ text: formatPaymentMonth(start, row.month, locale), value: paymentDate(start, row.month), format: 'month' } as ReportCell] : []),
    amount(row.payment), amount(row.principal), amount(row.interest),
    ...(hasInsurance ? [amount(row.insurance ?? 0)] : []),
    ...(hasExtra ? [row.extra ? amount(row.extra) : ''] : []),
    amount(row.remainingBalance)
  ]);
  const totals: ReportCell[] = [
    $localize`:@@pdf.totalRow:Total`,
    ...(start ? [''] : []),
    amount(t.payments), amount(t.principal), amount(t.interest),
    ...(hasInsurance ? [amount(t.insurance)] : []),
    ...(hasExtra ? [amount(t.extra)] : []),
    ''
  ];

  return {
    typeLabel,
    summary: `${n(terms.amount)} ${symbol} · ${months(terms.months)}`,
    tiles,
    details,
    headers,
    textColumns,
    extraColumn: hasExtra ? headers.length - 2 : -1,
    rows,
    totals
  };
}
