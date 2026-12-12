import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, input } from '@angular/core';
import { Schedule } from '@core/loan/loan-engine';

/** [month, remaining balance] */
type Point = [number, number];

/** SVG drawing area; stretched to the box, lines keep their width. */
const W = 1000;
const H = 100;

/** Remaining balance month by month, without and with an early repayment: the second line drops and reaches zero sooner. */
@Component({
  selector: 'app-balance-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap gap-x-5 gap-y-1 pb-4 text-sm">
      <span class="flex items-center gap-2">
        <span class="w-5 border-t-2 border-dashed border-muted-foreground"></span>
        <ng-container i18n="@@repayment.before">Fără rambursare</ng-container>
      </span>
      <span class="flex items-center gap-2">
        <span class="w-5 border-t-2 border-(--series-amber)"></span>
        <ng-container i18n="@@repayment.after">Cu rambursare</ng-container>
      </span>
    </div>

    <div class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs text-muted-foreground">
      <div class="relative h-48 w-12 sm:h-56">
        @for (tick of yTicks(); track tick.y) {
          <span class="num absolute right-0 -translate-y-1/2 whitespace-nowrap" [style.top.%]="tick.y">{{ tick.label }}</span>
        }
      </div>
      <svg class="h-48 w-full overflow-visible sm:h-56" [attr.viewBox]="viewBox" preserveAspectRatio="none"
           role="img" [attr.aria-label]="ariaLabel()">
        @for (tick of yTicks(); track tick.y) {
          <line x1="0" [attr.x2]="W" [attr.y1]="tick.y" [attr.y2]="tick.y" class="stroke-border" stroke-width="1" vector-effect="non-scaling-stroke" />
        }
        <polyline [attr.points]="beforeLine()" fill="none" class="stroke-muted-foreground" stroke-width="2" stroke-dasharray="6 4"
                  stroke-linejoin="round" vector-effect="non-scaling-stroke" />
        <polyline [attr.points]="afterLine()" fill="none" class="stroke-(--series-amber)" stroke-width="2.5"
                  stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      </svg>
      <div></div>
      <div class="relative h-6">
        @for (month of xTicks(); track month) {
          <span class="num absolute top-1.5 -translate-x-1/2" [style.left.%]="month / months() * 100">{{ month / 12 }}</span>
        }
      </div>
      <div></div>
      <div class="text-right" i18n="@@chart.years">ani</div>
    </div>
  `
})
export class BalanceChartComponent {
  private readonly compact = new Intl.NumberFormat(inject(LOCALE_ID), { notation: 'compact', maximumFractionDigits: 1 });
  protected readonly W = W;
  protected readonly viewBox = `0 0 ${W} ${H}`;

  readonly before = input.required<Schedule>();
  readonly after = input.required<Schedule>();

  /** The loan amount: the balance before anything is paid. */
  protected readonly amount = computed(() => {
    const { rows, totals } = this.before();
    const first = rows[0];
    return first ? first.remainingBalance + first.principal + first.extra + upfront(this.before()) : totals.principal;
  });
  protected readonly months = computed(() => Math.max(this.before().rows.length, this.after().rows.length, 1));

  /** Points of a schedule's balance; a repayment shows as a straight drop in its month. */
  points(schedule: Schedule): Point[] {
    const points: Point[] = [[0, this.amount()]];
    const atStart = upfront(schedule);
    if (atStart > 0.005) points.push([0, this.amount() - atStart]);
    for (const row of schedule.rows) {
      if (row.extra > 0.005) points.push([row.month, row.remainingBalance + row.extra]);
      points.push([row.month, row.remainingBalance]);
    }
    return points;
  }

  protected readonly beforeLine = computed(() => this.line(this.points(this.before())));
  protected readonly afterLine = computed(() => this.line(this.points(this.after())));

  protected readonly yTicks = computed(() => [1, 0.5, 0].map(share => ({
    y: H - share * H,
    label: this.compact.format(this.amount() * share)
  })));

  /** Whole years, at most six labels. */
  protected readonly xTicks = computed(() => {
    const months = this.months();
    const step = 12 * ([1, 2, 5, 10].find(s => months / 12 / s <= 5) ?? 10);
    const ticks: number[] = [];
    for (let m = 0; m <= months; m += step) ticks.push(m);
    return ticks;
  });

  protected readonly ariaLabel = computed(() =>
    $localize`:@@chart.balanceLabel:Soldul rămas: fără rambursare ${this.before().rows.length}:before: luni, cu rambursare ${this.after().rows.length}:after: luni.`);

  private line(points: Point[]): string {
    const x = (month: number) => (month / this.months() * W).toFixed(2);
    const y = (balance: number) => (H - Math.max(0, balance) / (this.amount() || 1) * H).toFixed(2);
    return points.map(([m, b]) => `${x(m)},${y(b)}`).join(' ');
  }
}

/** A repayment made before the first payment is only in the totals, not in any row. */
function upfront(schedule: Schedule): number {
  return schedule.totals.extra - schedule.rows.reduce((sum, r) => sum + r.extra, 0);
}
