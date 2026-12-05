import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Schedule } from '@core/loan/loan-engine';
import { CurrencyService } from '@core/services/currency.service';
import { MoneyPipe, NumPipe } from '../format/format';
import { SegmentedComponent, SegmentOption } from './segmented.component';

export interface CompareRow {
  /** Month (0 = before the first payment) or year. */
  label: number;
  /** Regular payments of the two schedules. */
  first: number;
  second: number;
  /** Early repayment in the second schedule. */
  extra: number;
  /** Second minus first, early repayments included: positive while the second schedule costs more. */
  difference: number;
  /** Running total of `difference` up to and including this row. */
  cumulative: number;
  /** Insurance included in each payment (0 without insurance). */
  firstInsurance: number;
  secondInsurance: number;
  firstBalance: number;
  secondBalance: number;
}

/** What is compared, which picks the explanations: equal vs decreasing payments, or without vs with an early repayment. */
export type CompareKind = 'type' | 'repayment';

type View = 'months' | 'years';

/** Two schedules in one table, row by row, so they can be compared without switching. */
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
        @if (kind() === 'type') {
          <ng-container i18n="@@compare.breakEven">Ratele descrescătoare sunt mai mari la început. Din luna {{ month }}, ai plătit în total mai puțin decât cu rate egale; la final economisești {{ saving() | money: currency.selected() }}.</ng-container>
        } @else {
          <ng-container i18n="@@compare.breakEvenRepayment">Rambursarea înseamnă o plată în plus acum. Din luna {{ month }}, ai plătit în total mai puțin decât fără ea; la final economisești {{ saving() | money: currency.selected() }}.</ng-container>
        }
      </p>
    }

    <div class="relative w-full overflow-x-auto rounded-md border">
      <table class="w-full text-sm">
        <thead class="bg-muted/60 [&_th]:h-10 [&_th]:px-3 [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-muted-foreground">
          <tr class="border-b">
            <th class="sticky left-0 bg-muted text-left" rowspan="2">{{ view() === 'months' ? monthLabel : yearLabel }}</th>
            <th class="text-center" colspan="2" i18n="@@schedule.payment">Rată</th>
            @if (hasExtra()) {
              <th class="text-right" rowspan="2" i18n="@@schedule.extra">Rambursare</th>
            }
            <th class="text-right" rowspan="2" i18n="@@compare.difference">Diferență</th>
            <th class="text-right" rowspan="2" [title]="cumulativeHelp()" i18n="@@compare.cumulative">Diferență cumulată</th>
            @if (hasInsurance()) {
              <th class="text-center" colspan="2" i18n="@@schedule.insurance">Asigurare</th>
            }
            <th class="text-center" colspan="2" i18n="@@schedule.balance">Sold rămas</th>
          </tr>
          <tr class="border-b">
            <th class="text-right">{{ firstLabel() }}</th>
            <th class="text-right">{{ secondLabel() }}</th>
            @if (hasInsurance()) {
              <th class="text-right">{{ firstLabel() }}</th>
              <th class="text-right">{{ secondLabel() }}</th>
            }
            <th class="text-right">{{ firstLabel() }}</th>
            <th class="text-right">{{ secondLabel() }}</th>
          </tr>
        </thead>
        <tbody class="[&_td]:px-3 [&_td]:py-2 [&_td]:whitespace-nowrap">
          @for (row of visible(); track row.label) {
            <tr class="border-b transition-colors last:border-0 hover:bg-muted/50">
              <td class="num sticky left-0 bg-card">{{ row.label }}</td>
              <td class="num text-right">{{ row.first | num }}</td>
              <td class="num text-right">{{ row.second | num }}</td>
              @if (hasExtra()) {
                <td class="num text-right">{{ row.extra > 0.005 ? (row.extra | num) : '' }}</td>
              }
              <td class="num text-right" [class]="tone(row.difference)">{{ signed(row.difference) }}</td>
              <td class="num text-right font-medium" [class]="tone(row.cumulative)">{{ signed(row.cumulative) }}</td>
              @if (hasInsurance()) {
                <td class="num text-right">{{ row.firstInsurance | num }}</td>
                <td class="num text-right">{{ row.secondInsurance | num }}</td>
              }
              <td class="num text-right text-muted-foreground">{{ row.firstBalance | num }}</td>
              <td class="num text-right text-muted-foreground">{{ row.secondBalance | num }}</td>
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

  readonly first = input.required<Schedule>();
  readonly second = input.required<Schedule>();
  /** Column labels of the two schedules, e.g. "Egale" and "Descrescătoare". */
  readonly firstLabel = input.required<string>();
  readonly secondLabel = input.required<string>();
  readonly kind = input<CompareKind>('type');

  protected readonly preview = 12;
  protected readonly hasInsurance = computed(() => [...this.first().rows, ...this.second().rows].some(r => r.insurance !== null));
  protected readonly hasExtra = computed(() => this.monthly().some(r => r.extra > 0.005));
  protected readonly cumulativeHelp = computed(() => this.kind() === 'type'
    ? $localize`:@@compare.cumulativeHelp:Cât ai plătit în plus (+) sau în minus (−) cu rate descrescătoare, de la început până la acest rând.`
    : $localize`:@@compare.cumulativeHelpRepayment:Cât ai plătit în plus (+) sau în minus (−) cu rambursarea, de la început până la acest rând.`);
  protected readonly view = signal<View>('months');
  protected readonly expanded = signal(false);
  protected readonly monthLabel = $localize`:@@schedule.month:Luna`;
  protected readonly yearLabel = $localize`:@@schedule.year:Anul`;
  protected readonly views: SegmentOption<View>[] = [
    { value: 'months', label: $localize`:@@schedule.byMonth:Lunar` },
    { value: 'years', label: $localize`:@@schedule.byYear:Anual` }
  ];

  /** One row per month, with the running difference; month 0 holds an early repayment made before the first payment. */
  readonly monthly = computed<CompareRow[]>(() => {
    const a = this.first().rows;
    const b = this.second().rows;
    const rows: CompareRow[] = [];
    // A repayment before the first payment is only in the totals, not in any row.
    const upfront = (s: Schedule) => s.totals.extra - s.rows.reduce((sum, r) => sum + r.extra, 0);
    const firstUpfront = upfront(this.first());
    const secondUpfront = upfront(this.second());
    let cumulative = 0;
    if (a.length && Math.abs(secondUpfront - firstUpfront) > 0.005) {
      const amount = a[0].remainingBalance + a[0].principal + a[0].extra + firstUpfront;
      cumulative = secondUpfront - firstUpfront;
      rows.push({
        label: 0, first: 0, second: 0, extra: secondUpfront, difference: cumulative, cumulative,
        firstInsurance: 0, secondInsurance: 0, firstBalance: amount - firstUpfront, secondBalance: amount - secondUpfront
      });
    }
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const first = a[i]?.payment ?? 0;
      const second = b[i]?.payment ?? 0;
      const extra = b[i]?.extra ?? 0;
      const difference = second + extra - first - (a[i]?.extra ?? 0);
      cumulative += difference;
      rows.push({
        label: i + 1, first, second, extra, difference, cumulative,
        firstInsurance: a[i]?.insurance ?? 0, secondInsurance: b[i]?.insurance ?? 0,
        firstBalance: a[i]?.remainingBalance ?? 0, secondBalance: b[i]?.remainingBalance ?? 0
      });
    }
    return rows;
  });

  protected readonly all = computed<CompareRow[]>(() => {
    const monthly = this.monthly();
    if (this.view() === 'months') return monthly;
    const years: CompareRow[] = [];
    for (const row of monthly) {
      const label = Math.max(1, Math.ceil(row.label / 12));
      const year = years.at(-1);
      if (year && year.label === label) {
        year.first += row.first;
        year.second += row.second;
        year.extra += row.extra;
        year.difference += row.difference;
        year.firstInsurance += row.firstInsurance;
        year.secondInsurance += row.secondInsurance;
        year.cumulative = row.cumulative;
        year.firstBalance = row.firstBalance;
        year.secondBalance = row.secondBalance;
      } else {
        years.push({ ...row, label });
      }
    }
    return years;
  });

  protected readonly visible = computed(() => this.expanded() ? this.all() : this.all().slice(0, this.preview));

  /** First month after which the second schedule has cost less in total, if it starts out costing more and ever does. */
  readonly breakEven = computed<number | null>(() => {
    const rows = this.monthly();
    const start = rows.find(r => Math.abs(r.difference) > 0.005);
    if (!start || start.difference < 0) return null;
    return rows.find(r => r.cumulative < -0.005)?.label ?? null;
  });

  protected readonly saving = computed(() => -(this.monthly().at(-1)?.cumulative ?? 0));

  /** "+12,34" / "−12,34" with a real minus sign; zero without a sign. */
  protected signed(value: number): string {
    if (Math.abs(value) < 0.005) return this.num.transform(0);
    return (value > 0 ? '+' : '−') + this.num.transform(Math.abs(value));
  }

  /** Amber while the second schedule costs more, green once it costs less. */
  protected tone(value: number): string {
    return value > 0.005 ? 'text-amber-600 dark:text-amber-400' : value < -0.005 ? 'text-success' : '';
  }
}
