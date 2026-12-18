import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { LucideFileDown, LucideFileSpreadsheet, LucideListOrdered, LucidePiggyBank, LucidePlus, LucideScale, LucideTrendingDown, LucideX } from '@lucide/angular';
import { RepaymentEffect, RepaymentType, ScheduleRow, compareRepayment } from '@core/loan/loan-engine';
import { LoanStore, MAX_REPAYMENTS, RepaymentEvery, RepaymentField, RepaymentItem, invalidRepaymentFields } from '@core/loan/loan-store';
import { CurrencyService } from '@core/services/currency.service';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { DownloadXlsxService } from '@core/services/download-xlsx.service';
import { DurationPipe, MoneyPipe, PercentPipe, formatPaymentMonth } from '@app/shared/format/format';
import { EmptyStateComponent } from '@app/shared/ui/empty-state.component';
import { NumberFieldComponent } from '@app/shared/ui/number-field.component';
import { PageHeaderComponent } from '@app/shared/ui/page-header.component';
import { BalanceChartComponent } from '@app/shared/ui/balance-chart.component';
import { ScheduleTableComponent } from '@app/shared/ui/schedule-table.component';
import { SegmentedComponent, SegmentOption } from '@app/shared/ui/segmented.component';
import { LoanFormComponent } from '../calculator/loan-form.component';
import { ShareButtonComponent } from '@app/shared/ui/share-button.component';
import { TargetPlanComponent } from './target-plan.component';

type Which = 'before' | 'after';
/** How often a repayment repeats, as picked in the form; 'custom' shows a field for the number of months. */
type Repeat = 'once' | 'monthly' | 'custom' | 'yearly';

/** How much an early repayment saves, compared with keeping the original schedule. */
@Component({
  selector: 'app-repayment-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideScale, LucideTrendingDown, LucideListOrdered, LoanFormComponent, NumberFieldComponent, SegmentedComponent, ScheduleTableComponent, PageHeaderComponent,
    EmptyStateComponent, BalanceChartComponent, ShareButtonComponent, MoneyPipe, DurationPipe, PercentPipe, LucideFileDown, LucideFileSpreadsheet, LucidePiggyBank,
    LucidePlus, LucideX, TargetPlanComponent],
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

      <div class="grid gap-6 lg:col-start-1 lg:row-start-2">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title"><svg lucidePiggyBank></svg><span i18n="@@repayment.formTitle">Rambursarea</span></h2>
            <p class="card-description">
              <ng-container i18n="@@repayment.formDescriptionMany">Ce plătești în plus și când: o dată, lunar, la câteva luni sau anual. Poți adăuga mai multe rambursări.</ng-container>
              <span class="block"><span class="text-brand-text" aria-hidden="true">*</span> <ng-container i18n="@@offers.requiredLegend">câmp obligatoriu</ng-container></span>
            </p>
          </div>
          <div class="card-content grid gap-5">
            <div class="grid gap-2">
              <span class="label" i18n="@@repayment.type">Tipul ratelor</span>
              <app-segmented [options]="typeOptions" [value]="repayment().type" (valueChange)="store.updateRepayment({ type: $event })"
                             [stretch]="true" i18n-label="@@repayment.type" label="Tipul ratelor" />
            </div>
            @for (item of repayment().items; track item.id; let i = $index) {
              <div class="grid gap-4 rounded-lg border p-4" [attr.data-test]="'repayment-' + i">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm font-medium" i18n="@@repayment.itemTitle">Rambursarea {{ i + 1 }}</h3>
                  @if (repayment().items.length > 1) {
                    <button type="button" class="btn btn-ghost btn-icon size-8 text-muted-foreground" (click)="store.removeItem(item.id)"
                            i18n-aria-label="@@repayment.remove" aria-label="Șterge rambursarea">
                      <svg lucideX class="size-4"></svg>
                    </button>
                  }
                </div>
                <app-segmented [options]="repeatOptions" [value]="repeat(item)" (valueChange)="setRepeat(item, $event)"
                               [stretch]="true" i18n-label="@@repayment.every" label="Cât de des" />
                @if (item.custom) {
                  <app-number-field
                    i18n-label="@@repayment.interval" label="La câte luni"
                    [value]="item.every" (valueChange)="store.updateItem(item.id, { every: $event })"
                    [integer]="true" [suffix]="monthsSuffix"
                    [invalid]="invalid(item).has('every')" [required]="true" [missing]="missingText"
                    i18n-error="@@repayment.intervalError" error="Un număr întreg de luni, mai mic decât durata creditului."
                    i18n-hint="@@repayment.intervalHint" hint="De exemplu 3 = trimestrial, 6 = semestrial."
                    placeholder="3" />
                }
                <app-number-field
                  [label]="item.custom ? eachTimeAmountLabel : item.every === 1 ? monthlyAmountLabel : item.every === 12 ? yearlyAmountLabel : amountLabel"
                  [value]="item.amount" (valueChange)="store.updateItem(item.id, { amount: $event })"
                  [suffix]="currency.selected().symbol"
                  [invalid]="invalid(item).has('amount')" [required]="true" [missing]="missingText"
                  i18n-error="@@form.amountError" error="Introdu o sumă mai mare decât 0."
                  [placeholder]="item.every !== 0 ? '500' : '20000'" />
                <app-number-field
                  [label]="item.every !== 0 ? firstMonthLabel : afterMonthLabel"
                  [value]="item.afterMonth" (valueChange)="store.updateItem(item.id, { afterMonth: $event })"
                  [integer]="true"
                  [invalid]="invalid(item).has('afterMonth')" [required]="true" [missing]="missingText"
                  i18n-error="@@repayment.afterMonthError" error="Alege o lună din perioada creditului."
                  [hint]="monthHint(item.afterMonth, invalid(item).has('afterMonth'), true)"
                  placeholder="12" />
                @if (item.every !== 0) {
                  <app-number-field
                    i18n-label="@@repayment.until" label="Ultima dată după luna"
                    [value]="item.until" (valueChange)="store.updateItem(item.id, { until: $event })"
                    [integer]="true"
                    [invalid]="invalid(item).has('until')"
                    i18n-error="@@repayment.untilError" error="O lună din perioada creditului, cel puțin cât prima."
                    [hint]="item.until === null ? untilEmptyHint : monthHint(item.until, invalid(item).has('until'), false)"
                    i18n-placeholder="@@repayment.untilPlaceholder" placeholder="până la final" />
                }
              </div>
            }
            @if (repayment().items.length < maxRepayments) {
              <button type="button" class="btn btn-outline btn-sm justify-self-start" (click)="store.addItem()">
                <svg lucidePlus></svg>
                <span i18n="@@repayment.add">Adaugă o rambursare</span>
              </button>
            }
            <div class="grid gap-2">
              <span class="label" i18n="@@repayment.effect">Ce vrei să reduci</span>
              <app-segmented [options]="effectOptions" [value]="repayment().effect" (valueChange)="store.updateRepayment({ effect: $event })"
                             [stretch]="true" i18n-label="@@repayment.effect" label="Ce vrei să reduci" />
              <p class="hint">{{ repayment().effect === 'period' ? periodHint : paymentHint }}</p>
            </div>
          </div>
        </section>

        <app-target-plan />
      </div>

      <div class="grid min-w-0 grid-cols-1 gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        @if (result(); as result) {
          <section class="card gap-4 border-success/40 bg-success/5">
            <div class="card-content flex flex-col gap-4 sm:flex-row sm:items-center">
              <div class="flex size-12 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                <svg lucidePiggyBank class="size-6"></svg>
              </div>
              <div class="grid gap-1">
                <p class="text-sm text-muted-foreground" i18n="@@repayment.saved">Economisești</p>
                <p class="figure">{{ result.saved | money: currency.selected() }}</p>
                <p class="text-sm text-muted-foreground">
                  @if (result.after.totals.months === 0) {
                    <ng-container i18n="@@repayment.paidOff">Creditul este achitat integral. Felicitări!</ng-container>
                  } @else if (repayment().effect === 'payment' && several()) {
                    <!-- Every repayment lowers the payment again; the last ones can also clear the loan early. -->
                    <ng-container i18n="@@repayment.lowerGradually">Rata scade treptat: de la {{ result.paymentBefore | money: currency.selected() }} la {{ result.after.totals.lastPayment | money: currency.selected() }} la final.</ng-container>
                    @if (result.monthsSaved > 0) {
                      <ng-container i18n="@@repayment.alsoShorter">Creditul se termină cu {{ result.monthsSaved | duration }} mai devreme.</ng-container>
                    }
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
              <h2 class="card-title"><svg lucideScale></svg><span i18n="@@repayment.compare">Înainte și după</span></h2>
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
                    <td class="text-muted-foreground" i18n="@@repayment.totalExtra">Rambursat anticipat</td>
                    <td class="num text-right">{{ 0 | money: currency.selected() }}</td>
                    <td class="num text-right font-medium" data-test="total-extra">{{ result.after.totals.extra | money: currency.selected() }}</td>
                  </tr>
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
              <h2 class="card-title"><svg lucideTrendingDown></svg><span i18n="@@repayment.chartTitle">Cum scade datoria</span></h2>
              <p class="card-description" i18n="@@repayment.chartDescription">Cât mai datorezi, lună de lună, fără și cu rambursare.</p>
            </div>
            <div class="card-content">
              <app-balance-chart [before]="result.before" [after]="result.after" />
            </div>
          </section>

          @if (result.after.rows.length) {
            <section class="card">
              <div class="card-header grid-cols-[1fr_auto] items-center gap-y-3">
                <h2 class="card-title"><svg lucideListOrdered></svg><span i18n="@@calculator.scheduleTitle">Scadențar</span></h2>
                <div class="flex flex-wrap gap-2">
                  <button type="button" class="btn btn-outline btn-sm" (click)="downloadPdf()">
                    <svg lucideFileDown></svg>
                    <span>PDF</span>
                  </button>
                  <button type="button" class="btn btn-outline btn-sm" (click)="downloadXlsx()">
                    <svg lucideFileSpreadsheet></svg>
                    <span>Excel</span>
                  </button>
                </div>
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
  private readonly xlsx = inject(DownloadXlsxService);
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

  protected readonly maxRepayments = MAX_REPAYMENTS;
  protected readonly repeatOptions: SegmentOption<Repeat>[] = [
    { value: 'once', label: $localize`:@@repayment.once:O dată` },
    { value: 'monthly', label: $localize`:@@repayment.monthly:Lunar` },
    { value: 'custom', label: $localize`:@@repayment.everyMonths:La X luni` },
    { value: 'yearly', label: $localize`:@@repayment.yearly:Anual` }
  ];
  protected readonly monthsSuffix = $localize`:@@repayment.monthsSuffix:luni`;
  protected readonly eachTimeAmountLabel = $localize`:@@repayment.eachTimeAmount:Suma în plus de fiecare dată`;
  protected readonly amountLabel = $localize`:@@repayment.amount:Suma rambursată`;
  protected readonly monthlyAmountLabel = $localize`:@@repayment.monthlyAmount:Suma în plus pe lună`;
  protected readonly yearlyAmountLabel = $localize`:@@repayment.yearlyAmount:Suma în plus pe an`;
  protected readonly afterMonthLabel = $localize`:@@repayment.afterMonth:După luna`;
  protected readonly firstMonthLabel = $localize`:@@repayment.firstMonth:Prima dată după luna`;
  protected readonly untilEmptyHint = $localize`:@@repayment.untilHint:Gol înseamnă până la finalul creditului.`;

  protected invalid(item: RepaymentItem): Set<RepaymentField> {
    return invalidRepaymentFields(item, this.store.loan().months);
  }

  /** A month as the date of that payment once it is valid, otherwise how the number works. */
  protected monthHint(month: number | null, invalid: boolean, explain: boolean): string {
    if (month === null || invalid) {
      return $localize`:@@repayment.afterMonthHint:0 înseamnă înainte de prima rată; 12 înseamnă după un an.`;
    }
    const date = formatPaymentMonth(this.store.loan().startMonth, Math.max(month, 1), this.locale, 'long');
    if (month === 0) return $localize`:@@repayment.beforeFirst:Înainte de prima rată (${date}:DATE:).`;
    return explain
      ? $localize`:@@repayment.afterDate:După rata din ${date}:DATE:. 0 înseamnă înainte de prima rată.`
      : $localize`:@@repayment.afterDateShort:După rata din ${date}:DATE:.`;
  }

  protected repeat(item: RepaymentItem): Repeat {
    return item.custom ? 'custom' : item.every === 1 ? 'monthly' : item.every === 12 ? 'yearly' : 'once';
  }

  /** A one-off repayment has no last month; a typed-in interval starts at every 3 months. */
  protected setRepeat(item: RepaymentItem, repeat: Repeat): void {
    const every: RepaymentEvery = { once: 0, monthly: 1, yearly: 12, custom: item.custom ? item.every : 3 }[repeat];
    this.store.updateItem(item.id, { every, custom: repeat === 'custom', until: every !== 0 ? item.until : null });
  }

  /** More than one payment in total, so a lower payment comes down step by step. */
  protected readonly several = computed(() => (this.store.extraPayments()?.length ?? 0) > 1);

  protected readonly result = computed(() => {
    const terms = this.store.terms();
    const extras = this.store.extraPayments();
    return terms && extras ? compareRepayment(terms, this.repayment().type, extras) : null;
  });

  /** Whether the next payment's principal and interest stay the same (insurance falls with the balance anyway). */
  protected readonly samePayment = computed(() => {
    const result = this.result();
    const extras = this.store.extraPayments();
    if (!result || !extras) return true;
    const month = Math.min(...extras.map(e => e.afterMonth));
    const core = (rows: ScheduleRow[]) => rows[month] ? rows[month].principal + rows[month].interest : 0;
    return Math.abs(core(result.after.rows) - core(result.before.rows)) < 0.005;
  });

  protected downloadPdf(): void {
    this.pdf.download(this.exportRequest());
  }

  protected downloadXlsx(): void {
    this.xlsx.download(this.exportRequest());
  }

  private exportRequest() {
    const result = this.result()!;
    return {
      terms: this.store.terms()!,
      type: this.repayment().type,
      schedule: this.which() === 'after' ? result.after : result.before,
      start: this.store.loan().startMonth
    };
  }
}
