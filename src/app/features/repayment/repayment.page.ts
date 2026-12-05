import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { LucideFileDown, LucidePiggyBank } from '@lucide/angular';
import { RepaymentEffect, RepaymentType, ScheduleRow, compareRepayment } from '@core/loan/loan-engine';
import { LoanStore } from '@core/loan/loan-store';
import { CurrencyService } from '@core/services/currency.service';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { DurationPipe, MoneyPipe, PercentPipe, formatPaymentMonth } from '@app/shared/format/format';
import { EmptyStateComponent } from '@app/shared/ui/empty-state.component';
import { NumberFieldComponent } from '@app/shared/ui/number-field.component';
import { PageHeaderComponent } from '@app/shared/ui/page-header.component';
import { BalanceChartComponent } from '@app/shared/ui/balance-chart.component';
import { ScheduleTableComponent } from '@app/shared/ui/schedule-table.component';
import { SegmentedComponent, SegmentOption } from '@app/shared/ui/segmented.component';
import { LoanFormComponent } from '../calculator/loan-form.component';
import { ShareButtonComponent } from '@app/shared/ui/share-button.component';

type Which = 'before' | 'after';

/** How much an early repayment saves, compared with keeping the original schedule. */
@Component({
  selector: 'app-repayment-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoanFormComponent, NumberFieldComponent, SegmentedComponent, ScheduleTableComponent, PageHeaderComponent,
    EmptyStateComponent, BalanceChartComponent, ShareButtonComponent, MoneyPipe, DurationPipe, PercentPipe, LucideFileDown, LucidePiggyBank],
  template: `
    <app-page-header
      i18n-title="@@repayment.title" title="Rambursare anticipată"
      i18n-description="@@repayment.description"
      description="Află cât economisești dacă plătești o parte din credit mai devreme și ce alegi: o perioadă mai scurtă sau o rată mai mică.">
      <app-share-button [withRepayment]="true" />
    </app-page-header>

    <!-- Order: the loan, then the repayment, then the result. Desktop: both forms on the left, the result on the right. -->
    <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      <app-loan-form class="lg:col-start-1 lg:row-start-1" />

        <section class="card lg:col-start-1 lg:row-start-2">
          <div class="card-header">
            <h2 class="card-title" i18n="@@repayment.formTitle">Rambursarea</h2>
            <p class="card-description">
              <ng-container i18n="@@repayment.formDescription">Suma pe care o plătești în plus și momentul plății.</ng-container>
              <span class="block"><span class="text-amber-600 dark:text-amber-400" aria-hidden="true">*</span> <ng-container i18n="@@offers.requiredLegend">câmp obligatoriu</ng-container></span>
            </p>
          </div>
          <div class="card-content grid gap-5">
            <div class="grid gap-2">
              <span class="label" i18n="@@repayment.type">Tipul ratelor</span>
              <app-segmented [options]="typeOptions" [value]="repayment().type" (valueChange)="store.updateRepayment({ type: $event })"
                             [stretch]="true" i18n-label="@@repayment.type" label="Tipul ratelor" />
            </div>
            <app-number-field
              i18n-label="@@repayment.amount" label="Suma rambursată"
              [value]="repayment().amount" (valueChange)="store.updateRepayment({ amount: $event })"
              [suffix]="currency.selected().symbol"
              [invalid]="repayment().amount !== null && repayment().amount! <= 0" [required]="true" [missing]="missingText"
              i18n-error="@@form.amountError" error="Introdu o sumă mai mare decât 0."
              placeholder="20000" />
            <app-number-field
              i18n-label="@@repayment.afterMonth" label="După luna"
              [value]="repayment().afterMonth" (valueChange)="store.updateRepayment({ afterMonth: $event })"
              [integer]="true"
              [invalid]="afterMonthInvalid()" [required]="true" [missing]="missingText"
              i18n-error="@@repayment.afterMonthError" error="Alege o lună din perioada creditului."
              [hint]="afterMonthHint()"
              placeholder="12" />
            <div class="grid gap-2">
              <span class="label" i18n="@@repayment.effect">Ce vrei să reduci</span>
              <app-segmented [options]="effectOptions" [value]="repayment().effect" (valueChange)="store.updateRepayment({ effect: $event })"
                             [stretch]="true" i18n-label="@@repayment.effect" label="Ce vrei să reduci" />
              <p class="hint">{{ repayment().effect === 'period' ? periodHint : paymentHint }}</p>
            </div>
          </div>
        </section>

      <div class="grid min-w-0 grid-cols-1 gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        @if (result(); as result) {
          <section class="card gap-4 border-success/40 bg-success/5">
            <div class="card-content flex flex-col gap-4 sm:flex-row sm:items-center">
              <div class="flex size-12 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                <svg lucidePiggyBank class="size-6"></svg>
              </div>
              <div class="grid gap-1">
                <p class="text-sm text-muted-foreground" i18n="@@repayment.saved">Economisești</p>
                <p class="num text-3xl font-semibold tracking-tight">{{ result.saved | money: currency.selected() }}</p>
                <p class="text-sm text-muted-foreground">
                  @if (result.after.totals.months === 0) {
                    <ng-container i18n="@@repayment.paidOff">Creditul este achitat integral. Felicitări!</ng-container>
                  } @else if (result.monthsSaved > 0 && !samePayment()) {
                    <!-- The rate changes right after the repayment, or the loan ends in the next month. -->
                    <ng-container i18n="@@repayment.shorterNewPayment">Termini cu {{ result.monthsSaved | duration }} mai devreme. Rata următoare: {{ result.paymentAfter | money: currency.selected() }} în loc de {{ result.paymentBefore | money: currency.selected() }}.</ng-container>
                  } @else if (result.monthsSaved > 0) {
                    <ng-container i18n="@@repayment.shorter">Termini cu {{ result.monthsSaved | duration }} mai devreme, cu aceeași rată.</ng-container>
                  } @else {
                    <ng-container i18n="@@repayment.lower">Rata scade de la {{ result.paymentBefore | money: currency.selected() }} la {{ result.paymentAfter | money: currency.selected() }}.</ng-container>
                  }
                </p>
              </div>
            </div>
          </section>

          <section class="card gap-4">
            <div class="card-header">
              <h2 class="card-title" i18n="@@repayment.compare">Înainte și după</h2>
            </div>
            <div class="card-content overflow-x-auto max-sm:px-4">
              <table class="w-full text-xs sm:text-sm">
                <thead>
                  <tr class="border-b text-muted-foreground [&_th]:h-10 [&_th]:px-2 [&_th]:font-medium">
                    <th class="text-left"></th>
                    <th class="text-right" i18n="@@repayment.before">Fără rambursare</th>
                    <th class="text-right" i18n="@@repayment.after">Cu rambursare</th>
                  </tr>
                </thead>
                <tbody class="[&_td]:px-2 [&_td]:py-2 [&_td:not(:first-child)]:whitespace-nowrap [&_tr]:border-b [&_tr:last-child]:border-0">
                  <tr>
                    <td class="text-muted-foreground" i18n="@@repayment.monthlyPayment">Rata lunară</td>
                    <td class="num text-right">{{ result.paymentBefore | money: currency.selected() }}</td>
                    <td class="num text-right font-medium">{{ result.paymentAfter | money: currency.selected() }}</td>
                  </tr>
                  <tr>
                    <td class="text-muted-foreground" i18n="@@repayment.duration">Durata</td>
                    <td class="text-right">{{ result.before.totals.months | duration }}</td>
                    <td class="text-right font-medium">{{ result.after.totals.months | duration }}</td>
                  </tr>
                  <tr>
                    <td class="text-muted-foreground" i18n="@@summary.interest">Dobândă totală</td>
                    <td class="num text-right">{{ result.before.totals.interest | money: currency.selected() }}</td>
                    <td class="num text-right font-medium">{{ result.after.totals.interest | money: currency.selected() }}</td>
                  </tr>
                  @if (insurance()) {
                    <tr>
                      <td class="text-muted-foreground" i18n="@@summary.insurance">Asigurare totală</td>
                      <td class="num text-right">{{ result.before.totals.insurance | money: currency.selected() }}</td>
                      <td class="num text-right font-medium">{{ result.after.totals.insurance | money: currency.selected() }}</td>
                    </tr>
                  }
                  <tr>
                    <td class="text-muted-foreground" i18n="@@repayment.totalPaid">Total plătit (cu rambursarea)</td>
                    <td class="num text-right">{{ result.before.totals.paid | money: currency.selected() }}</td>
                    <td class="num text-right font-medium">{{ result.after.totals.paid | money: currency.selected() }}</td>
                  </tr>
                  <tr>
                    <td class="text-muted-foreground" i18n="@@summary.apr">DAE estimată</td>
                    <td class="num text-right">{{ result.before.totals.apr | percent2 }}</td>
                    <td class="num text-right font-medium">{{ result.after.totals.apr | percent2 }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title" i18n="@@repayment.chartTitle">Cum scade datoria</h2>
              <p class="card-description" i18n="@@repayment.chartDescription">Cât mai datorezi, lună de lună, fără și cu rambursare.</p>
            </div>
            <div class="card-content">
              <app-balance-chart [before]="result.before" [after]="result.after" />
            </div>
          </section>

          @if (result.after.rows.length) {
            <section class="card">
              <div class="card-header grid-cols-[1fr_auto] items-center gap-y-3">
                <h2 class="card-title" i18n="@@calculator.scheduleTitle">Scadențar</h2>
                <button type="button" class="btn btn-outline btn-sm" (click)="downloadPdf()">
                  <svg lucideFileDown></svg>
                  <span>PDF</span>
                </button>
                <div class="col-span-2">
                  <app-segmented [options]="whichOptions" [(value)]="which" i18n-label="@@repayment.whichSchedule" label="Scadențar afișat" />
                </div>
              </div>
              <div class="card-content">
                <app-schedule-table [rows]="which() === 'after' ? result.after.rows : result.before.rows" [start]="store.loan().startMonth" />
              </div>
            </section>
          }
        } @else {
          <app-empty-state />
        }
      </div>

    </div>
  `
})
export class RepaymentPage {
  protected readonly missingText = $localize`:@@form.missing:Obligatoriu pentru calcul.`;
  protected readonly store = inject(LoanStore);
  protected readonly currency = inject(CurrencyService);
  private readonly pdf = inject(DownloadPdfService);
  private readonly locale = inject(LOCALE_ID);
  protected readonly repayment = this.store.repayment;
  protected readonly which = signal<Which>('after');

  protected readonly typeOptions: SegmentOption<RepaymentType>[] = [
    { value: 'annuity', label: $localize`:@@type.annuity:Rate egale` },
    { value: 'linear', label: $localize`:@@type.linear:Rate descrescătoare` }
  ];
  protected readonly effectOptions: SegmentOption<RepaymentEffect>[] = [
    { value: 'period', label: $localize`:@@effect.period:Perioada` },
    { value: 'payment', label: $localize`:@@effect.payment:Rata lunară` }
  ];
  protected readonly whichOptions: SegmentOption<Which>[] = [
    { value: 'after', label: $localize`:@@repayment.after:Cu rambursare` },
    { value: 'before', label: $localize`:@@repayment.before:Fără rambursare` }
  ];
  protected readonly periodHint = $localize`:@@effect.periodHint:Plătești aceeași rată și termini mai devreme. De obicei economisești mai mult.`;
  protected readonly paymentHint = $localize`:@@effect.paymentHint:Termini la aceeași dată, dar cu o rată lunară mai mică.`;

  protected readonly insurance = computed(() => this.store.terms()?.insuranceRate != null);

  /** The chosen month as a date once it is valid, otherwise how the number works. */
  protected readonly afterMonthHint = computed(() => {
    const month = this.repayment().afterMonth;
    const start = this.store.loan().startMonth;
    if (month === null || this.afterMonthInvalid()) {
      return $localize`:@@repayment.afterMonthHint:0 înseamnă înainte de prima rată; 12 înseamnă după un an.`;
    }
    const date = formatPaymentMonth(start, Math.max(month, 1), this.locale, 'long');
    return month === 0
      ? $localize`:@@repayment.beforeFirst:Înainte de prima rată (${date}:DATE:).`
      : $localize`:@@repayment.afterDate:După rata din ${date}:DATE:. 0 înseamnă înainte de prima rată.`;
  });

  protected readonly afterMonthInvalid = computed(() => {
    const month = this.repayment().afterMonth;
    const months = this.store.loan().months;
    return month !== null && !(Number.isInteger(month) && month >= 0 && (months === null || month < months));
  });

  protected readonly result = computed(() => {
    const terms = this.store.terms();
    const extras = this.store.extraPayments();
    return terms && extras ? compareRepayment(terms, this.repayment().type, extras) : null;
  });

  /** Whether the next payment's principal and interest stay the same (insurance falls with the balance anyway). */
  protected readonly samePayment = computed(() => {
    const result = this.result();
    const month = this.store.extraPayments()?.[0]?.afterMonth;
    if (!result || month === undefined) return true;
    const core = (rows: ScheduleRow[]) => rows[month] ? rows[month].principal + rows[month].interest : 0;
    return Math.abs(core(result.after.rows) - core(result.before.rows)) < 0.005;
  });

  protected downloadPdf(): void {
    const result = this.result()!;
    const which = this.which();
    this.pdf.download({
      terms: this.store.terms()!,
      type: this.repayment().type,
      schedule: which === 'after' ? result.after : result.before,
      start: this.store.loan().startMonth
    });
  }
}
