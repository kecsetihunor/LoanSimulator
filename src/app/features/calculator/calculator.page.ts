import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { LucideEqual, LucideFileDown, LucideFileSpreadsheet, LucideListOrdered, LucidePiggyBank, LucideTrendingDown } from '@lucide/angular';
import { RepaymentType, Schedule, buildSchedule } from '@core/loan/loan-engine';
import { LoanStore } from '@core/loan/loan-store';
import { CurrencyService } from '@core/services/currency.service';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { DownloadXlsxService } from '@core/services/download-xlsx.service';
import { DurationPipe, MoneyPipe, PercentPipe, formatPaymentMonth } from '@app/shared/format/format';
import { ScheduleTableComponent } from '@app/shared/ui/schedule-table.component';
import { SegmentedComponent, SegmentOption } from '@app/shared/ui/segmented.component';
import { LoanFormComponent } from './loan-form.component';
import { PageHeaderComponent } from '@app/shared/ui/page-header.component';
import { EmptyStateComponent } from '@app/shared/ui/empty-state.component';
import { CompareTableComponent } from '@app/shared/ui/compare-table.component';
import { ShareButtonComponent } from '@app/shared/ui/share-button.component';

/** Which schedule is shown: one payment type, or both side by side. */
type ScheduleView = RepaymentType | 'compare';

interface Option {
  type: RepaymentType;
  title: string;
  description: string;
  schedule: Schedule;
}

/** Monthly payment and total cost, with equal and decreasing payments side by side. */
@Component({
  selector: 'app-calculator-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideEqual, LucideListOrdered, LoanFormComponent, ScheduleTableComponent, SegmentedComponent, MoneyPipe, PercentPipe, DurationPipe,
    LucideFileDown, LucideFileSpreadsheet, LucidePiggyBank, LucideTrendingDown, PageHeaderComponent, EmptyStateComponent, CompareTableComponent, ShareButtonComponent],
  template: `
    <app-page-header
      i18n-title="@@calculator.title" title="Calculator de credit"
      i18n-description="@@calculator.description"
      description="Vezi rata lunară și costul total, cu rate egale sau descrescătoare, cu dobândă fixă sau variabilă.">
      <app-share-button />
    </app-page-header>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div class="lg:sticky lg:top-20">
        <app-loan-form />
      </div>

      <div class="grid min-w-0 grid-cols-1 gap-6">
        @if (options(); as options) {
          @if (difference() > 0.005) {
            <!-- The answer to "which one should I pick", so it comes first. -->
            <section class="card gap-0 border-success/40 bg-success/5" data-test="saving">
              <div class="card-content flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
                <div class="flex size-12 shrink-0 items-center justify-center rounded-full bg-success/15 text-success max-sm:hidden">
                  <svg lucidePiggyBank class="size-6"></svg>
                </div>
                <div class="grid gap-1">
                  <p class="text-sm text-muted-foreground" i18n="@@calculator.savingTitle">Cu rate descrescătoare plătești în total mai puțin cu</p>
                  <p class="figure text-success">{{ difference() | money: currency.selected() }}</p>
                </div>
                <div class="grid gap-1 border-t pt-4 sm:ml-auto sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                  <p class="text-sm text-muted-foreground" i18n="@@calculator.firstHigher">dar prima rată este mai mare cu</p>
                  <p class="figure-sm">{{ firstDifference() | money: currency.selected() }}</p>
                </div>
              </div>
            </section>
          }

          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            @for (option of options; track option.type) {
              <section class="card gap-4" [class.ring-2]="option.type === cheaper()" [class.ring-primary]="option.type === cheaper()">
                <div class="card-header">
                  <div class="flex items-center justify-between gap-2">
                    <h2 class="card-title">@if (option.type === 'annuity') { <svg lucideEqual></svg> } @else { <svg lucideTrendingDown></svg> }<span>{{ option.title }}</span></h2>
                    @if (option.type === cheaper()) {
                      <span class="badge badge-brand">
                        <svg lucideTrendingDown class="size-3"></svg>
                        <ng-container i18n="@@calculator.cheaper">Mai ieftin</ng-container>
                      </span>
                    }
                  </div>
                  <p class="card-description">{{ option.description }}</p>
                </div>
                <div class="card-content grid gap-4">
                  <div>
                    <p class="text-sm text-muted-foreground" i18n="@@calculator.firstPayment">Prima rată</p>
                    <p class="figure">{{ option.schedule.totals.firstPayment | money: currency.selected() }}</p>
                    @if (option.schedule.totals.lastPayment < option.schedule.totals.firstPayment - 0.005) {
                      <p class="hint" i18n="@@calculator.lastPayment">scade până la {{ option.schedule.totals.lastPayment | money: currency.selected() }}</p>
                    } @else if (option.schedule.totals.highestPayment > option.schedule.totals.firstPayment + 0.005) {
                      <p class="hint" i18n="@@calculator.highestPayment">urcă până la {{ option.schedule.totals.highestPayment | money: currency.selected() }}</p>
                    } @else {
                      <p class="hint" i18n="@@calculator.samePayment">aceeași în fiecare lună</p>
                    }
                  </div>
                  <dl class="grid gap-2 border-t pt-4 text-sm [&_dd]:num [&_dd]:text-right [&_dd]:whitespace-nowrap [&_div]:flex [&_div]:justify-between [&_div]:gap-4 [&_dt]:text-muted-foreground">
                    <div><dt i18n="@@summary.interest">Dobândă totală</dt><dd>{{ option.schedule.totals.interest | money: currency.selected() }}</dd></div>
                    @if (insurance()) {
                      <div><dt i18n="@@summary.insurance">Asigurare totală</dt><dd>{{ option.schedule.totals.insurance | money: currency.selected() }}</dd></div>
                    }
                    <div><dt i18n="@@summary.total">Total de plată</dt><dd class="font-medium text-foreground">{{ option.schedule.totals.paid | money: currency.selected() }}</dd></div>
                    <div>
                      <dt i18n="@@summary.apr" i18n-title="@@summary.aprHelp" title="Costul anual al dobânzii și asigurării, fără comisioanele băncii.">DAE estimată</dt>
                      <dd>{{ option.schedule.totals.apr | percent2 }}</dd>
                    </div>
                  </dl>
                </div>
              </section>
            }
          </div>

          <section class="card">
            <div class="card-header grid-cols-[1fr_auto] items-center gap-y-3">
              <div class="grid gap-1.5">
                <h2 class="card-title"><svg lucideListOrdered></svg><span i18n="@@calculator.scheduleTitle">Scadențar</span></h2>
                <p class="card-description">
                  {{ selected().schedule.totals.months | duration }} ·
                  <ng-container i18n="@@schedule.lastPayment">ultima rată în {{ lastPayment() }}</ng-container>
                </p>
              </div>
              @if (type() !== 'compare') {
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
              }
              <div class="col-span-2">
                <app-segmented [options]="scheduleOptions" [(value)]="type" i18n-label="@@calculator.scheduleType" label="Tip de rate" />
              </div>
            </div>
            <div class="card-content">
              @if (type() === 'compare') {
                <app-compare-table [annuity]="options[0].schedule.rows" [linear]="options[1].schedule.rows" [start]="start()" />
              } @else {
                <app-schedule-table [rows]="selected().schedule.rows" [start]="start()" />
              }
            </div>
          </section>
        } @else {
          <app-empty-state />
        }
      </div>
    </div>
  `
})
export class CalculatorPage {
  private readonly store = inject(LoanStore);
  private readonly pdf = inject(DownloadPdfService);
  private readonly xlsx = inject(DownloadXlsxService);
  protected readonly currency = inject(CurrencyService);

  private readonly locale = inject(LOCALE_ID);
  protected readonly type = signal<ScheduleView>('annuity');
  protected readonly start = computed(() => this.store.loan().startMonth);
  protected readonly lastPayment = computed(() => formatPaymentMonth(this.start(), this.selected().schedule.totals.months, this.locale, 'long'));
  protected readonly insurance = computed(() => this.store.terms()?.insuranceRate != null);

  protected readonly typeOptions: SegmentOption<RepaymentType>[] = [
    { value: 'annuity', label: $localize`:@@type.annuity:Rate egale` },
    { value: 'linear', label: $localize`:@@type.linear:Rate descrescătoare` }
  ];
  protected readonly scheduleOptions: SegmentOption<ScheduleView>[] = [
    { ...this.typeOptions[0], short: $localize`:@@compare.annuity:Egale` },
    { ...this.typeOptions[1], short: $localize`:@@compare.linear:Descrescătoare` },
    { value: 'compare', label: $localize`:@@calculator.compare:Comparație` }
  ];

  protected readonly options = computed<Option[] | null>(() => {
    const terms = this.store.terms();
    if (!terms) return null;
    return [
      {
        type: 'annuity', title: this.typeOptions[0].label, schedule: buildSchedule(terms, 'annuity'),
        description: terms.insuranceRate != null
          ? $localize`:@@type.annuityDescriptionInsurance:Principalul plus dobânda fac aceeași sumă în fiecare lună (cât timp dobânda nu se schimbă). Asigurarea scade în timp.`
          : $localize`:@@type.annuityDescription:Aceeași rată în fiecare lună (cât timp dobânda nu se schimbă).`
      },
      {
        type: 'linear', title: this.typeOptions[1].label, schedule: buildSchedule(terms, 'linear'),
        description: $localize`:@@type.linearDescription:Rambursezi la fel din principal în fiecare lună, deci rata scade în timp.`
      }
    ];
  });

  /** The schedule shown alone; in the comparison, equal payments (used only for the duration). */
  protected readonly selected = computed(() => this.options()!.find(o => o.type === this.type()) ?? this.options()![0]);

  protected readonly cheaper = computed<RepaymentType | null>(() => {
    const [annuity, linear] = this.options() ?? [];
    if (!annuity || this.difference() <= 0.005) return null;
    return annuity.schedule.totals.paid <= linear.schedule.totals.paid ? 'annuity' : 'linear';
  });

  protected readonly difference = computed(() => {
    const [annuity, linear] = this.options() ?? [];
    return annuity ? annuity.schedule.totals.paid - linear.schedule.totals.paid : 0;
  });

  /** How much higher the first decreasing payment is than the first equal one. */
  protected readonly firstDifference = computed(() => {
    const [annuity, linear] = this.options() ?? [];
    return annuity ? linear.schedule.totals.firstPayment - annuity.schedule.totals.firstPayment : 0;
  });

  protected downloadPdf(): void {
    this.pdf.download(this.exportRequest());
  }

  protected downloadXlsx(): void {
    this.xlsx.download(this.exportRequest());
  }

  private exportRequest() {
    const { type, schedule } = this.selected();
    return { terms: this.store.terms()!, type, schedule, start: this.start() };
  }
}
