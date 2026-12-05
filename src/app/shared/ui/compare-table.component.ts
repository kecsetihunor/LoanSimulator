import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, input, signal } from '@angular/core';
import { ScheduleRow } from '@core/loan/loan-engine';
import { CurrencyService } from '@core/services/currency.service';
import { MoneyPipe, NumPipe, formatLoanYear, formatPaymentMonth } from '../format/format';
import { SegmentedComponent, SegmentOption } from './segmented.component';

export interface CompareRow {
  label: number;
  annuity: number;
  linear: number;
  /** Decreasing minus equal payment: positive while decreasing payments cost more. */
  difference: number;
  /** Running total of `difference` up to and including this row. */
  cumulative: number;
  /** Insurance included in each payment (0 without insurance). */
  annuityInsurance: number;
  linearInsurance: number;
  annuityBalance: number;
  linearBalance: number;
}

type View = 'months' | 'years';

/** Equal and decreasing payments in one table, row by row, so they can be compared without switching. */
@Component({
  selector: 'app-compare-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NumPipe, MoneyPipe, SegmentedComponent],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3 pb-3">
      <app-segmented [options]="views" [(value)]="view" i18n-label="@@schedule.viewLabel" label="Afișare scadențar" />
      <p class="hint">
        <ng-container i18n="@@schedule.currency">Sume în {{ currency.selected().code }}</ng-container>
        @if (hasInsurance()) {
          <span class="max-sm:block"><span class="max-sm:hidden"> · </span><ng-container i18n="@@schedule.includesInsurance">Ratele includ asigurarea</ng-container></span>
        }
      </p>
    </div>

    @if (breakEven(); as month) {
      <p class="mb-3 rounded-lg border bg-muted/50 px-3 py-2 text-sm" data-test="break-even">
        <ng-container i18n="@@compare.breakEven">Ratele descrescătoare sunt mai mari la început. Din luna {{ month }}, ai plătit în total mai puțin decât cu rate egale; la final economisești {{ saving() | money: currency.selected() }}.</ng-container>
      </p>
    }

    <!-- Expanded, the table scrolls in its own box so the header stays in view. -->
    <div class="relative w-full overflow-auto rounded-md border" [style.max-height]="expanded() ? '70vh' : null">
      <table class="w-full text-sm">
        <thead class="sticky top-0 z-20 bg-muted [&_th]:h-10 [&_th]:px-3 [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-muted-foreground">
          <tr class="border-b">
            <th class="sticky left-0 bg-muted text-left" rowspan="2">{{ view() === 'months' ? monthLabel : yearLabel }}</th>
            <th class="text-center" colspan="3" i18n="@@schedule.payment">Rată</th>
            <th class="text-right" rowspan="2" i18n="@@compare.cumulative" i18n-title="@@compare.cumulativeHelp"
                title="Cât ai plătit în plus (+) sau în minus (−) cu rate descrescătoare, de la început până la acest rând.">Diferență cumulată</th>
            @if (hasInsurance()) {
              <th class="text-center" colspan="2" i18n="@@schedule.insurance">Asigurare</th>
            }
            <th class="text-center" colspan="2" i18n="@@schedule.balance">Sold rămas</th>
          </tr>
          <tr class="border-b">
            <th class="text-right" i18n="@@compare.annuity">Egale</th>
            <th class="text-right" i18n="@@compare.linear">Descrescătoare</th>
            <th class="text-right" i18n="@@compare.difference">Diferență</th>
            @if (hasInsurance()) {
              <th class="text-right" i18n="@@compare.annuity">Egale</th>
              <th class="text-right" i18n="@@compare.linear">Descrescătoare</th>
            }
            <th class="text-right" i18n="@@compare.annuity">Egale</th>
            <th class="text-right" i18n="@@compare.linear">Descrescătoare</th>
          </tr>
        </thead>
        <tbody class="[&_td]:px-3 [&_td]:py-2 [&_td]:whitespace-nowrap">
          @for (row of visible(); track row.label) {
            <tr class="border-b transition-colors last:border-0 hover:bg-muted/50">
              <td class="num sticky left-0 z-10 bg-card">{{ row.label }}
                @if (start(); as start) {
                  <span class="ml-2 font-sans text-xs text-muted-foreground">{{ view() === 'months' ? month(start, row.label) : loanYear(start, row.label) }}</span>
                }
              </td>
              <td class="num text-right">{{ row.annuity | num }}</td>
              <td class="num text-right">{{ row.linear | num }}</td>
              <td class="num text-right" [class]="tone(row.difference)">{{ signed(row.difference) }}</td>
              <td class="num text-right font-medium" [class]="tone(row.cumulative)">{{ signed(row.cumulative) }}</td>
              @if (hasInsurance()) {
                <td class="num text-right">{{ row.annuityInsurance | num }}</td>
                <td class="num text-right">{{ row.linearInsurance | num }}</td>
              }
              <td class="num text-right text-muted-foreground">{{ row.annuityBalance | num }}</td>
              <td class="num text-right text-muted-foreground">{{ row.linearBalance | num }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (all().length > preview) {
      <div class="flex justify-center pt-3">
        <button type="button" class="btn btn-outline btn-sm" (click)="expanded.set(!expanded())">
          @if (expanded()) {
            <ng-container i18n="@@schedule.showLess">Arată mai puțin</ng-container>
          } @else {
            <ng-container i18n="@@schedule.showAll">Arată toate cele {{ all().length }} rânduri</ng-container>
          }
        </button>
      </div>
    }
  `
})
export class CompareTableComponent {
  protected readonly currency = inject(CurrencyService);
  private readonly num = new NumPipe();

  readonly annuity = input.required<ScheduleRow[]>();
  readonly linear = input.required<ScheduleRow[]>();

  /** Month of the first payment ("2027-01"), to show dates next to the numbers. */
  readonly start = input<string | null>(null);
  private readonly locale = inject(LOCALE_ID);

  protected month(start: string, month: number): string {
    return formatPaymentMonth(start, month, this.locale);
  }

  protected loanYear(start: string, year: number): string {
    return formatLoanYear(start, year);
  }

  protected readonly preview = 12;
  protected readonly hasInsurance = computed(() => [...this.annuity(), ...this.linear()].some(r => r.insurance !== null));
  protected readonly view = signal<View>('months');
  protected readonly expanded = signal(false);
  protected readonly monthLabel = $localize`:@@schedule.month:Luna`;
  protected readonly yearLabel = $localize`:@@schedule.year:Anul`;
  protected readonly views: SegmentOption<View>[] = [
    { value: 'months', label: $localize`:@@schedule.byMonth:Lunar` },
    { value: 'years', label: $localize`:@@schedule.byYear:Anual` }
  ];

  /** One row per month, with the running difference. */
  readonly monthly = computed<CompareRow[]>(() => {
    const a = this.annuity();
    const l = this.linear();
    const rows: CompareRow[] = [];
    let cumulative = 0;
    for (let i = 0; i < Math.max(a.length, l.length); i++) {
      const annuity = a[i]?.payment ?? 0;
      const linear = l[i]?.payment ?? 0;
      cumulative += linear - annuity;
      rows.push({
        label: i + 1, annuity, linear, difference: linear - annuity, cumulative,
        annuityInsurance: a[i]?.insurance ?? 0, linearInsurance: l[i]?.insurance ?? 0,
        annuityBalance: a[i]?.remainingBalance ?? 0, linearBalance: l[i]?.remainingBalance ?? 0
      });
    }
    return rows;
  });

  protected readonly all = computed<CompareRow[]>(() => {
    const monthly = this.monthly();
    if (this.view() === 'months') return monthly;
    const years: CompareRow[] = [];
    for (const row of monthly) {
      const label = Math.ceil(row.label / 12);
      const year = years.at(-1);
      if (year && year.label === label) {
        year.annuity += row.annuity;
        year.linear += row.linear;
        year.difference += row.difference;
        year.annuityInsurance += row.annuityInsurance;
        year.linearInsurance += row.linearInsurance;
        year.cumulative = row.cumulative;
        year.annuityBalance = row.annuityBalance;
        year.linearBalance = row.linearBalance;
      } else {
        years.push({ ...row, label });
      }
    }
    return years;
  });

  protected readonly visible = computed(() => this.expanded() ? this.all() : this.all().slice(0, this.preview));

  /** First month after which decreasing payments have cost less in total, if they ever do. */
  readonly breakEven = computed<number | null>(() => {
    const rows = this.monthly();
    if (!rows.length || rows[0].difference <= 0.005) return null;
    return rows.find(r => r.cumulative < -0.005)?.label ?? null;
  });

  protected readonly saving = computed(() => -(this.monthly().at(-1)?.cumulative ?? 0));

  /** "+12,34" / "−12,34" with a real minus sign; zero without a sign. */
  protected signed(value: number): string {
    if (Math.abs(value) < 0.005) return this.num.transform(0);
    return (value > 0 ? '+' : '−') + this.num.transform(Math.abs(value));
  }

  /** Amber while decreasing payments cost more, green once they cost less. */
  protected tone(value: number): string {
    return value > 0.005 ? 'text-amber-600 dark:text-amber-400' : value < -0.005 ? 'text-success' : '';
  }
}
