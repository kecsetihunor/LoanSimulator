import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, input, signal } from '@angular/core';
import { ScheduleRow } from '@core/loan/loan-engine';
import { CurrencyService } from '@core/services/currency.service';
import { NumPipe, formatLoanYear, formatPaymentMonth } from '../format/format';
import { SegmentedComponent, SegmentOption } from './segmented.component';

interface TableRow {
  label: number;
  payment: number;
  principal: number;
  interest: number;
  insurance: number;
  extra: number;
  remainingBalance: number;
  rateChange: boolean;
}

type View = 'months' | 'years';

/** Amortization schedule, by month or summed per year, first rows only until expanded. */
@Component({
  selector: 'app-schedule-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NumPipe, SegmentedComponent],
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

    <!-- Expanded, the table scrolls in its own box so the header stays in view. -->
    <div class="relative w-full overflow-auto rounded-md border" [style.max-height]="expanded() ? '70vh' : null">
      <table class="w-full caption-bottom text-sm">
        <thead class="sticky top-0 z-10 bg-muted [&_th]:h-10 [&_th]:px-3 [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-muted-foreground">
          <tr class="border-b">
            <th class="text-left">{{ view() === 'months' ? monthLabel : yearLabel }}</th>
            <th class="text-right" i18n="@@schedule.payment">Rată</th>
            <th class="text-right" i18n="@@schedule.principal">Principal</th>
            <th class="text-right" i18n="@@schedule.interest">Dobândă</th>
            @if (hasInsurance()) {
              <th class="text-right" i18n="@@schedule.insurance">Asigurare</th>
            }
            @if (hasExtra()) {
              <th class="text-right" i18n="@@schedule.extra">Rambursare</th>
            }
            <th class="text-right" i18n="@@schedule.balance">Sold rămas</th>
          </tr>
        </thead>
        <tbody class="[&_td]:px-3 [&_td]:py-2 [&_td]:whitespace-nowrap">
          @for (row of visible(); track row.label) {
            <tr class="border-b transition-colors last:border-0 hover:bg-muted/50" [class]="row.extra > 0 ? 'bg-muted/40' : ''">
              <td class="num">
                {{ row.label }}
                @if (start(); as start) {
                  <span class="ml-2 font-sans text-xs text-muted-foreground">{{ view() === 'months' ? month(start, row.label) : loanYear(start, row.label) }}</span>
                }
                @if (row.rateChange) {
                  <span class="badge ml-1 font-sans" i18n="@@schedule.newRate">rată nouă</span>
                }
              </td>
              <td class="num text-right font-medium">{{ row.payment | num }}</td>
              <td class="num text-right">{{ row.principal | num }}</td>
              <td class="num text-right">{{ row.interest | num }}</td>
              @if (hasInsurance()) {
                <td class="num text-right">{{ row.insurance | num }}</td>
              }
              @if (hasExtra()) {
                <td class="num text-right">{{ row.extra ? (row.extra | num) : '' }}</td>
              }
              <td class="num text-right text-muted-foreground">{{ row.remainingBalance | num }}</td>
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
export class ScheduleTableComponent {
  protected readonly currency = inject(CurrencyService);
  readonly rows = input.required<ScheduleRow[]>();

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
  protected readonly view = signal<View>('months');
  protected readonly expanded = signal(false);
  protected readonly monthLabel = $localize`:@@schedule.month:Luna`;
  protected readonly yearLabel = $localize`:@@schedule.year:Anul`;
  protected readonly views: SegmentOption<View>[] = [
    { value: 'months', label: $localize`:@@schedule.byMonth:Lunar` },
    { value: 'years', label: $localize`:@@schedule.byYear:Anual` }
  ];

  protected readonly hasInsurance = computed(() => this.rows().some(r => r.insurance !== null));
  protected readonly hasExtra = computed(() => this.rows().some(r => r.extra > 0));

  protected readonly all = computed<TableRow[]>(() => {
    const rows = this.rows();
    const monthly = rows.map((r, i) => ({
      label: r.month,
      payment: r.payment,
      principal: r.principal,
      interest: r.interest,
      insurance: r.insurance ?? 0,
      extra: r.extra,
      remainingBalance: r.remainingBalance,
      rateChange: i > 0 && r.annualRate !== rows[i - 1].annualRate
    }));
    if (this.view() === 'months') return monthly;

    const years: TableRow[] = [];
    for (const row of monthly) {
      const label = Math.ceil(row.label / 12);
      const year = years.at(-1);
      if (year && year.label === label) {
        year.payment += row.payment;
        year.principal += row.principal;
        year.interest += row.interest;
        year.insurance += row.insurance;
        year.extra += row.extra;
        year.remainingBalance = row.remainingBalance;
        year.rateChange ||= row.rateChange;
      } else {
        years.push({ ...row, label });
      }
    }
    return years;
  });

  protected readonly visible = computed(() => this.expanded() ? this.all() : this.all().slice(0, this.preview));
}
