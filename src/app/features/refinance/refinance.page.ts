import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject } from '@angular/core';
import { LucideArrowRightLeft, LucideFileDown, LucideFileSpreadsheet, LucideLandmark, LucideRotateCcw, LucideScale, LucideWallet } from '@lucide/angular';
import { RepaymentType } from '@core/loan/loan-engine';
import { compareRefinance, refinanceCostAt } from '@core/loan/refinance';
import { RefinanceField, RefinanceLoanForm, RefinanceStore, invalidRefinanceFields, refinanceInput } from '@core/loan/refinance-store';
import { CurrencyService } from '@core/services/currency.service';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { DownloadXlsxService } from '@core/services/download-xlsx.service';
import { ReportCell, ReportSection } from '@core/services/report';
import { DurationPipe, MoneyPipe, PercentPipe, formatDuration } from '@app/shared/format/format';
import { NumberFieldComponent } from '@app/shared/ui/number-field.component';
import { PageHeaderComponent } from '@app/shared/ui/page-header.component';
import { SegmentedComponent, SegmentOption } from '@app/shared/ui/segmented.component';
import { SwitchComponent } from '@app/shared/ui/switch.component';

type Side = 'current' | 'next';

interface CompareRow {
  label: string;
  keep: number | null;
  move: number | null;
  format: 'money' | 'percent' | 'months';
}

/** Keep the current loan or move it to another bank: what the move costs, when it pays back, and the total saving. */
@Component({
  selector: 'app-refinance-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideLandmark, LucideArrowRightLeft, LucideWallet, PageHeaderComponent, NumberFieldComponent, SegmentedComponent, SwitchComponent, MoneyPipe, PercentPipe, DurationPipe,
    LucideRotateCcw, LucideScale, LucideFileDown, LucideFileSpreadsheet],
  template: `
    <app-page-header
      i18n-title="@@refinance.title" title="Refinanțare"
      i18n-description="@@refinance.description"
      description="Compară ce mai ai de plătit la creditul actual cu oferta altei bănci, cu toate costurile mutării: comision de rambursare, evaluare, notar." />

    <div class="grid gap-6">
      <section class="card">
        <div class="card-header grid-cols-[1fr_auto] items-start">
          <div class="grid gap-1.5">
            <h2 class="card-title"><svg lucideWallet></svg><span i18n="@@refinance.balanceTitle">Ce mai ai de plătit</span></h2>
            <p class="card-description">
              <ng-container i18n="@@refinance.balanceDescription">Din ultimul extras sau din aplicația băncii: soldul rămas și câte rate mai sunt.</ng-container>
              <span class="block"><span class="text-brand-text" aria-hidden="true">*</span> <ng-container i18n="@@offers.requiredLegend">câmp obligatoriu</ng-container></span>
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm -mt-1 text-muted-foreground" (click)="store.reset()">
            <svg lucideRotateCcw></svg>
            <span i18n="@@form.reset">Resetează</span>
          </button>
        </div>
        <div class="card-content grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <app-number-field
            i18n-label="@@refinance.balance" label="Sold rămas"
            [required]="true" [missing]="missingText"
            [value]="form().balance" (valueChange)="store.update({ balance: $event })"
            [suffix]="currency.selected().symbol" [invalid]="invalid().has('balance')"
            i18n-error="@@form.amountError" error="Introdu o sumă mai mare decât 0." />
          <app-number-field
            i18n-label="@@refinance.monthsLeft" label="Rate rămase"
            [required]="true" [missing]="missingText"
            [value]="form().monthsLeft" (valueChange)="store.update({ monthsLeft: $event })"
            [suffix]="monthsSuffix" [integer]="true" [invalid]="invalid().has('monthsLeft')"
            i18n-error="@@form.monthsError" error="Alege între 1 și 480 de luni (40 de ani)."
            [hint]="form().monthsLeft ? (form().monthsLeft! | duration) : ''" />
          <div class="grid content-start gap-2 sm:col-span-2 lg:col-span-1">
            <span class="label" i18n="@@pdf.type">Tip rate</span>
            <app-segmented [options]="typeOptions" [value]="form().type" (valueChange)="store.update({ type: $event })"
                           [stretch]="true" i18n-label="@@pdf.type" label="Tip rate" />
          </div>
        </div>
      </section>

      <div class="grid items-start gap-4 md:grid-cols-2">
        @for (side of sides; track side) {
          <section class="card gap-4" [attr.data-test]="side">
            <div class="card-header">
              <h2 class="card-title">@if (side === 'current') { <svg lucideLandmark></svg> } @else { <svg lucideArrowRightLeft></svg> }<span>{{ side === 'current' ? currentTitle : nextTitle }}</span></h2>
              <p class="card-description">{{ side === 'current' ? currentDescription : nextDescription }}</p>
            </div>
            <div class="card-content grid gap-4">
              <app-number-field
                [label]="loanOf(side).variable ? (side === 'current' ? currentFixedRateLabel : fixedRateLabel) : rateLabel"
                [required]="true" [missing]="missingText"
                [value]="loanOf(side).rate" (valueChange)="set(side, { rate: $event })"
                suffix="%" [invalid]="invalid().has(side + '.rate')"
                i18n-error="@@form.rateError" error="Dobânda trebuie să fie între 0 și 100%." />
              @if (side === 'next') {
                <app-number-field
                  i18n-label="@@refinance.nextMonths" label="Perioada noului credit"
                  [required]="true" [missing]="missingText"
                  [value]="form().next.months" (valueChange)="store.updateNext({ months: $event })"
                  [suffix]="monthsSuffix" [integer]="true" [invalid]="invalid().has('next.months')"
                  i18n-error="@@form.monthsError" error="Alege între 1 și 480 de luni (40 de ani)."
                  [hint]="nextMonthsHint()" />
              }
              <app-number-field
                i18n-label="@@form.insuranceRate" label="Asigurare lunară"
                [value]="loanOf(side).insuranceRate" (valueChange)="set(side, { insuranceRate: $event })"
                suffix="%" [invalid]="invalid().has(side + '.insuranceRate')"
                i18n-error="@@form.insuranceError" error="Introdu un procent între 0 și 5."
                i18n-hint="@@offers.insuranceHint" hint="Din soldul rămas. Gol dacă nu e cerută." />
              <app-number-field
                i18n-label="@@offers.monthlyFee" label="Comision lunar"
                [value]="loanOf(side).monthlyFee" (valueChange)="set(side, { monthlyFee: $event })"
                [suffix]="currency.selected().symbol" [invalid]="invalid().has(side + '.monthlyFee')"
                i18n-error="@@offers.feeError" error="Introdu o sumă de cel puțin 0."
                i18n-hint="@@offers.monthlyFeeHint" hint="Adăugat la fiecare rată: cont, administrare." />
              @if (side === 'current') {
                <app-number-field
                  i18n-label="@@offers.earlyFee" label="Comision de rambursare anticipată"
                  [value]="form().current.earlyFee" (valueChange)="store.updateCurrent({ earlyFee: $event })"
                  suffix="%" [invalid]="invalid().has('current.earlyFee')"
                  i18n-error="@@offers.earlyFeeError" error="Introdu un procent între 0 și 10."
                  i18n-hint="@@refinance.earlyFeeHint" hint="Cât cere banca actuală pentru închiderea creditului, din sold. La dobândă variabilă de obicei 0." />
              } @else {
                <div class="grid gap-4 rounded-lg border p-4">
                  <p class="text-sm font-medium" i18n="@@refinance.moveCosts">Costurile mutării, plătite o dată</p>
                  <div class="grid gap-4 sm:grid-cols-2">
                    <app-number-field
                      i18n-label="@@refinance.grantingFee" label="Analiză și acordare"
                      [value]="form().next.grantingFee" (valueChange)="store.updateNext({ grantingFee: $event })"
                      [suffix]="currency.selected().symbol" [invalid]="invalid().has('next.grantingFee')"
                      i18n-error="@@offers.feeError" error="Introdu o sumă de cel puțin 0." />
                    <app-number-field
                      i18n-label="@@refinance.valuationFee" label="Evaluarea locuinței"
                      [value]="form().next.valuationFee" (valueChange)="store.updateNext({ valuationFee: $event })"
                      [suffix]="currency.selected().symbol" [invalid]="invalid().has('next.valuationFee')"
                      i18n-error="@@offers.feeError" error="Introdu o sumă de cel puțin 0." />
                    <app-number-field
                      i18n-label="@@refinance.notaryFee" label="Notar"
                      [value]="form().next.notaryFee" (valueChange)="store.updateNext({ notaryFee: $event })"
                      [suffix]="currency.selected().symbol" [invalid]="invalid().has('next.notaryFee')"
                      i18n-error="@@offers.feeError" error="Introdu o sumă de cel puțin 0." />
                    <app-number-field
                      i18n-label="@@refinance.otherFee" label="Altele"
                      [value]="form().next.otherFee" (valueChange)="store.updateNext({ otherFee: $event })"
                      [suffix]="currency.selected().symbol" [invalid]="invalid().has('next.otherFee')"
                      i18n-error="@@offers.feeError" error="Introdu o sumă de cel puțin 0."
                      i18n-hint="@@refinance.otherFeeHint" hint="Carte funciară, ipotecă, broker." />
                  </div>
                </div>
              }
              <div class="grid gap-4 rounded-lg border p-4">
                <app-switch
                  i18n-label="@@form.variable" label="Dobândă variabilă după o perioadă fixă"
                  [checked]="loanOf(side).variable" (checkedChange)="set(side, { variable: $event })" />
                @if (loanOf(side).variable) {
                  <app-number-field
                    [label]="side === 'current' ? fixedLeftLabel : fixedMonthsLabel"
                    [required]="true" [missing]="missingText"
                    [value]="loanOf(side).fixedMonths" (valueChange)="set(side, { fixedMonths: $event })"
                    [suffix]="monthsSuffix" [integer]="true" [invalid]="invalid().has(side + '.fixedMonths')"
                    i18n-error="@@offers.fixedMonthsShorter" error="Mai scurtă decât perioada creditului."
                    [hint]="loanOf(side).fixedMonths ? (loanOf(side).fixedMonths! | duration) : ''" />
                  <app-number-field
                    i18n-label="@@form.variableRate" label="Dobânda variabilă"
                    [required]="true" [missing]="missingText"
                    [value]="loanOf(side).variableRate" (valueChange)="set(side, { variableRate: $event })"
                    suffix="%" [invalid]="invalid().has(side + '.variableRate')"
                    i18n-error="@@form.rateError" error="Dobânda trebuie să fie între 0 și 100%."
                    i18n-hint="@@offers.variableHint" hint="După perioada fixă; de obicei IRCC + marja băncii." />
                }
              </div>
            </div>
          </section>
        }
      </div>

      @if (result(); as r) {
        <section class="grid gap-4" data-test="results">
          <div class="flex items-center gap-3">
            <h2 class="text-xl font-semibold tracking-tight" i18n="@@offers.resultTitle">Rezultat</h2>
            <button type="button" class="btn btn-outline btn-sm" (click)="downloadPdf()">
              <svg lucideFileDown></svg>
              <span>PDF</span>
            </button>
            <button type="button" class="btn btn-outline btn-sm" (click)="downloadXlsx()">
              <svg lucideFileSpreadsheet></svg>
              <span>Excel</span>
            </button>
          </div>

          <section class="card gap-0" data-test="verdict"
                   [class]="r.saving > 0.005 ? 'border-success/40 bg-success/5' : 'border-primary/50 bg-brand-soft/30'">
            <div class="card-content flex flex-col gap-4 sm:flex-row sm:items-center">
              <div class="flex size-12 shrink-0 items-center justify-center rounded-full"
                   [class]="r.saving > 0.005 ? 'bg-success/15 text-success' : 'bg-primary/20 text-brand-text'">
                <svg lucideScale class="size-6"></svg>
              </div>
              <div class="grid gap-1">
                @if (r.saving > 0.005) {
                  <p class="text-sm text-muted-foreground" i18n="@@refinance.worth">Merită să muți creditul. Economisești în total</p>
                  <p class="figure text-success">{{ r.saving | money: currency.selected() }}</p>
                  @if (r.breakEven !== null) {
                    <p class="text-sm text-muted-foreground" i18n="@@refinance.breakEven">Costurile mutării, {{ r.oneOff | money: currency.selected() }}, se recuperează după {{ r.breakEven | duration }}. Dacă vinzi sau închizi creditul mai devreme, pierzi.</p>
                  }
                } @else {
                  <p class="text-sm text-muted-foreground" i18n="@@refinance.notWorth">Nu merită să muți creditul. Te-ar costa în plus</p>
                  <p class="figure">{{ -r.saving | money: currency.selected() }}</p>
                  @if (r.breakEven !== null) {
                    <p class="text-sm text-muted-foreground" i18n="@@refinance.earlyOnly">Noul credit iese mai ieftin doar o vreme, din luna {{ r.breakEven }}; pe toată perioada costă mai mult.</p>
                  }
                }
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title"><svg lucideScale></svg><span i18n="@@refinance.compareTitle">Rămâi sau muți</span></h2>
              <p class="card-description" i18n="@@refinance.compareDescription">De azi până la ultima rată. Costul este tot ce plătești peste sold.</p>
            </div>
            <div class="card-content overflow-x-auto max-sm:px-4">
              <table class="w-full text-xs sm:text-sm" data-test="compare">
                <thead>
                  <tr class="border-b text-muted-foreground [&_th]:h-10 [&_th]:px-2 [&_th]:font-medium">
                    <th class="text-left"></th>
                    <th class="text-right">{{ keepLabel }}</th>
                    <th class="text-right">{{ moveLabel }}</th>
                  </tr>
                </thead>
                <tbody class="[&_td]:px-2 [&_td]:py-2 [&_td:not(:first-child)]:whitespace-nowrap [&_tr]:border-b [&_tr:last-child]:border-0">
                  @for (row of rows(); track row.label; let last = $last) {
                    <tr [class.font-semibold]="last">
                      <td [class.text-muted-foreground]="!last">{{ row.label }}</td>
                      @for (value of [row.keep, row.move]; track $index) {
                        <td class="num text-right">
                          @if (value === null) { – }
                          @else if (row.format === 'percent') { {{ value | percent2 }} }
                          @else if (row.format === 'months') { {{ value | duration }} }
                          @else { {{ value | money: currency.selected() }} }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title" i18n="@@offers.chartTitle">Costul în timp</h2>
              <p class="card-description" i18n="@@refinance.chartDescription">Cât ai plătit peste sold după atâta timp, cu costurile mutării incluse.</p>
            </div>
            <div class="card-content grid gap-5" data-test="chart">
              @for (group of chart(); track group.months) {
                <div class="grid gap-1.5">
                  <p class="text-sm font-medium">{{ group.label }}</p>
                  @for (bar of group.bars; track bar.name) {
                    <div class="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                      <span class="truncate text-muted-foreground">{{ bar.name }}</span>
                      <div class="h-3 rounded-full bg-muted">
                        <div class="h-3 rounded-full" [class]="bar.best ? 'bg-(--series-amber)' : 'bg-muted-foreground/40'" [style.width.%]="bar.share"></div>
                      </div>
                      <span class="num text-right" [class.text-success]="bar.best" [class.font-semibold]="bar.best">{{ bar.cost | money: currency.selected() }}</span>
                    </div>
                  }
                </div>
              }
            </div>
          </section>
          <p class="hint" i18n="@@refinance.note">Estimare: dobânda variabilă poate urca sau coborî, iar băncile pot cere și alte costuri. Cere oferta scrisă (FISE) și verifică DAE.</p>
        </section>
      } @else {
        <p class="rounded-lg border bg-muted/50 px-4 py-3 text-sm" role="status" data-test="incomplete" i18n="@@refinance.incomplete">Completează câmpurile obligatorii pentru comparație.</p>
      }
    </div>
  `
})
export class RefinancePage {
  protected readonly store = inject(RefinanceStore);
  protected readonly currency = inject(CurrencyService);
  private readonly pdf = inject(DownloadPdfService);
  private readonly xlsx = inject(DownloadXlsxService);
  private readonly locale = inject(LOCALE_ID);
  private readonly money = new MoneyPipe();
  private readonly percent = new PercentPipe();

  protected readonly form = this.store.form;
  protected readonly sides: Side[] = ['current', 'next'];
  protected readonly missingText = $localize`:@@form.missing:Obligatoriu pentru calcul.`;
  protected readonly monthsSuffix = $localize`:@@form.monthsSuffix:luni`;
  protected readonly currentTitle = $localize`:@@refinance.currentTitle:Creditul actual`;
  protected readonly nextTitle = $localize`:@@refinance.nextTitle:Oferta nouă`;
  protected readonly currentDescription = $localize`:@@refinance.currentDescription:Dobânda de acum și ce mai rămâne din perioada fixă.`;
  protected readonly nextDescription = $localize`:@@refinance.nextDescription:Pentru soldul rămas, de la noua bancă.`;
  protected readonly rateLabel = $localize`:@@form.rate:Dobânda`;
  protected readonly fixedRateLabel = $localize`:@@form.fixedRate:Dobânda fixă`;
  protected readonly currentFixedRateLabel = $localize`:@@refinance.currentFixedRate:Dobânda fixă de acum`;
  protected readonly fixedMonthsLabel = $localize`:@@form.fixedMonths:Perioada cu dobândă fixă`;
  protected readonly fixedLeftLabel = $localize`:@@refinance.fixedLeft:Luni rămase cu dobândă fixă`;
  protected readonly keepLabel = $localize`:@@refinance.keep:Rămân`;
  protected readonly moveLabel = $localize`:@@refinance.move:Mut creditul`;

  protected readonly typeOptions: SegmentOption<RepaymentType>[] = [
    { value: 'annuity', label: $localize`:@@type.annuity:Rate egale` },
    { value: 'linear', label: $localize`:@@type.linear:Rate descrescătoare` }
  ];

  protected readonly invalid = computed(() => invalidRefinanceFields(this.form()) as Set<string>);
  private readonly input = computed(() => refinanceInput(this.form()));
  protected readonly result = computed(() => {
    const input = this.input();
    return input ? compareRefinance(input) : null;
  });

  protected loanOf(side: Side): RefinanceLoanForm {
    return this.form()[side];
  }

  protected set(side: Side, changes: Partial<RefinanceLoanForm>): void {
    if (side === 'current') this.store.updateCurrent(changes); else this.store.updateNext(changes);
  }

  protected readonly nextMonthsHint = computed(() => {
    const { monthsLeft, next } = this.form();
    if (next.months === null) return '';
    const text = formatDuration(next.months, this.locale);
    return monthsLeft !== null && next.months > monthsLeft
      ? `${text}. ` + $localize`:@@refinance.longerHint:Mai lung decât acum: rata scade, dar plătești dobândă mai mult timp.`
      : text;
  });

  protected readonly rows = computed<CompareRow[]>(() => {
    const r = this.result();
    if (!r) return [];
    return [
      { label: $localize`:@@calculator.firstPayment:Prima rată`, keep: r.keep.firstPayment, move: r.switch.firstPayment, format: 'money' },
      { label: $localize`:@@offers.afterFixed:După perioada fixă`, keep: r.keep.paymentAfterFixed, move: r.switch.paymentAfterFixed, format: 'money' },
      { label: $localize`:@@repayment.duration:Durata`, keep: r.keep.schedule.totals.months, move: r.switch.schedule.totals.months, format: 'months' },
      { label: $localize`:@@refinance.oneOff:Costurile mutării`, keep: 0, move: r.oneOff, format: 'money' },
      { label: $localize`:@@summary.interest:Dobândă totală`, keep: r.keep.interest, move: r.switch.interest, format: 'money' },
      { label: $localize`:@@summary.insurance:Asigurare totală`, keep: r.keep.insurance, move: r.switch.insurance, format: 'money' },
      { label: $localize`:@@refinance.monthlyFees:Comisioane lunare`, keep: r.keep.fees, move: r.switch.fees - (this.input()!.next.upfrontFee ?? 0), format: 'money' },
      { label: $localize`:@@summary.apr:DAE estimată`, keep: r.keep.apr, move: r.switch.apr, format: 'percent' },
      { label: $localize`:@@refinance.totalCost:Cost total`, keep: r.keepCost, move: r.switchCost, format: 'money' }
    ];
  });

  /** Cost after 1, 3, 5 and 10 years and at the end, as long as the loan runs that long. */
  protected readonly chart = computed(() => {
    const r = this.result();
    const input = this.input();
    if (!r || !input) return [];
    const end = Math.max(input.monthsLeft, input.nextMonths);
    const points = [...new Set([12, 36, 60, 120].filter(m => m < end).concat(end))];
    return points.map(months => {
      const cost = refinanceCostAt(r, input, months);
      const max = Math.max(cost.keep, cost.switch) || 1;
      const best = Math.abs(cost.keep - cost.switch) < 0.005 ? null : cost.keep < cost.switch ? 'keep' : 'move';
      return {
        months,
        label: months === end ? $localize`:@@refinance.atEnd:Până la final` : formatDuration(months, this.locale),
        bars: [
          { name: this.keepLabel, cost: cost.keep, share: cost.keep / max * 100, best: best === 'keep' },
          { name: this.moveLabel, cost: cost.switch, share: cost.switch / max * 100, best: best === 'move' }
        ]
      };
    });
  });

  protected downloadPdf(): void {
    this.pdf.downloadReport('refinance', $localize`:@@refinance.title:Refinanțare`, this.reportSections());
  }

  protected downloadXlsx(): void {
    this.xlsx.downloadReport('refinance', $localize`:@@refinance.title:Refinanțare`, this.reportSections());
  }

  private reportSections(): ReportSection[] {
    const r = this.result()!;
    const input = this.input()!;
    const symbol = this.currency.selected();
    const moneyCell = (v: number): ReportCell => ({ text: this.money.transform(v, symbol), value: v, format: 'money' });
    const percentCell = (v: number): ReportCell => ({ text: this.percent.transform(v), value: v, format: 'percent' });
    const cell = (row: CompareRow, v: number | null): ReportCell => v === null ? '–'
      : row.format === 'percent' ? percentCell(v) : row.format === 'months' ? formatDuration(v, this.locale) : moneyCell(v);
    const verdict = r.saving > 0.005
      ? $localize`:@@refinance.worth:Merită să muți creditul. Economisești în total` + ` ${this.money.transform(r.saving, symbol)}.`
        + (r.breakEven !== null ? ' ' + $localize`:@@refinance.breakEvenShort:Costurile mutării se recuperează după ${formatDuration(r.breakEven, this.locale)}:DURATION:.` : '')
      : $localize`:@@refinance.notWorth:Nu merită să muți creditul. Te-ar costa în plus` + ` ${this.money.transform(-r.saving, symbol)}.`;
    return [
      {
        title: $localize`:@@refinance.balanceTitle:Ce mai ai de plătit`,
        details: [
          [$localize`:@@refinance.balance:Sold rămas`, moneyCell(input.balance)],
          [$localize`:@@refinance.monthsLeft:Rate rămase`, formatDuration(input.monthsLeft, this.locale)],
          [$localize`:@@pdf.type:Tip rate`, this.typeOptions.find(o => o.value === input.type)!.label]
        ]
      },
      { title: $localize`:@@offers.resultTitle:Rezultat`, text: verdict, highlight: true },
      {
        title: $localize`:@@refinance.compareTitle:Rămâi sau muți`,
        table: { headers: ['', this.keepLabel, this.moveLabel], rows: this.rows().map(row => [row.label, cell(row, row.keep), cell(row, row.move)]) }
      },
      {
        title: $localize`:@@offers.chartTitle:Costul în timp`,
        table: { headers: ['', this.keepLabel, this.moveLabel], rows: this.chart().map(g => [g.label, ...g.bars.map(b => moneyCell(b.cost))]) }
      }
    ];
  }
}
