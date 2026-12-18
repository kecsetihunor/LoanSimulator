import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, LOCALE_ID, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { LucideBuilding2, LucideCalculator, LucideChartLine, LucideChevronDown, LucideChevronUp, LucideFileDown, LucideFileSpreadsheet, LucideLandmark, LucidePlus, LucideRotateCcw, LucideTable, LucideTrendingDown, LucideX } from '@lucide/angular';
import { DownloadPdfService } from '@core/services/download-pdf.service';
import { DownloadXlsxService } from '@core/services/download-xlsx.service';
import { ReportCell, ReportSection } from '@core/services/report';
import { ShareButtonComponent } from '@app/shared/ui/share-button.component';
import { RepaymentType } from '@core/loan/loan-engine';
import { LoanStore } from '@core/loan/loan-store';
import { MAX_OFFERS, MIN_OFFERS, OfferField, OfferForm, OfferStore, invalidOfferFields } from '@core/loan/offer-store';
import { Offer, OfferResult, costUntil, evaluateOffer, offerTerms } from '@core/loan/offers';
import { CurrencyService } from '@core/services/currency.service';
import { DurationPipe, MoneyPipe, PercentPipe, formatDuration } from '@app/shared/format/format';
import { NumberFieldComponent } from '@app/shared/ui/number-field.component';
import { PageHeaderComponent } from '@app/shared/ui/page-header.component';
import { SegmentedComponent, SegmentOption } from '@app/shared/ui/segmented.component';
import { SwitchComponent } from '@app/shared/ui/switch.component';

interface Evaluated {
  form: OfferForm;
  name: string;
  /** null while the offer is incomplete or invalid. */
  result: OfferResult | null;
  offer: Offer | null;
}

interface Ready extends Evaluated {
  result: OfferResult;
  offer: Offer;
  /** Cost if the loan is kept for the chosen time. */
  cost: number;
}

interface DetailRow {
  label: string;
  values: number[];
  format: 'money' | 'percent';
  /** Index of the lowest value, when the values differ. */
  best: number | null;
}

/** Up to four bank offers for the same loan, compared by what they cost over the time the loan is kept. */
@Component({
  selector: 'app-offers-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideBuilding2, LucideLandmark, LucideTable, LucideChartLine, PageHeaderComponent, NumberFieldComponent, SegmentedComponent, SwitchComponent, ShareButtonComponent, MoneyPipe, PercentPipe, DurationPipe,
    LucidePlus, LucideX, LucideRotateCcw, LucideTrendingDown, LucideChevronDown, LucideChevronUp, LucideCalculator, LucideFileDown, LucideFileSpreadsheet],
  template: `
    <app-page-header
      i18n-title="@@offers.title" title="Compară oferte"
      i18n-description="@@offers.description"
      description="Pune ofertele băncilor una lângă alta și vezi care costă cel mai puțin, în funcție de cât timp păstrezi creditul.">
      <app-share-button [withOffers]="true" />
    </app-page-header>

    <div class="grid gap-6">
      <section class="card">
        <div class="card-header grid-cols-[1fr_auto] items-start">
          <div class="grid gap-1.5">
            <h2 class="card-title"><svg lucideLandmark></svg><span i18n="@@offers.loanTitle">Creditul</span></h2>
            <p class="card-description">
              <ng-container i18n="@@offers.loanDescription">La fel pentru toate ofertele, și aceleași valori ca în calculator.</ng-container>
              <span class="block"><span class="text-brand-text" aria-hidden="true">*</span> <ng-container i18n="@@offers.requiredLegend">câmp obligatoriu</ng-container></span>
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm -mt-1 text-muted-foreground" (click)="offers.reset()">
            <svg lucideRotateCcw></svg>
            <span i18n="@@form.reset">Resetează</span>
          </button>
        </div>
        <div class="card-content grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <app-number-field
            i18n-label="@@form.amount" label="Suma creditului"
            [required]="true" [missing]="missingText"
            [value]="loan().amount" (valueChange)="store.update({ amount: $event })"
            [suffix]="currency.selected().symbol" [invalid]="store.invalid().has('amount')"
            i18n-error="@@form.amountError" error="Introdu o sumă mai mare decât 0." />
          <app-number-field
            i18n-label="@@form.months" label="Perioada"
            [required]="true" [missing]="missingText"
            [value]="loan().months" (valueChange)="store.update({ months: $event })"
            i18n-suffix="@@form.monthsSuffix" suffix="luni" [integer]="true" [invalid]="store.invalid().has('months')"
            i18n-error="@@form.monthsError" error="Alege între 1 și 480 de luni (40 de ani)."
            [hint]="loan().months ? (loan().months | duration) : ''" />
          <div class="grid content-start gap-2 sm:col-span-2 lg:col-span-1">
            <span class="label" i18n="@@pdf.type">Tip rate</span>
            <app-segmented [options]="typeOptions" [value]="offers.type()" (valueChange)="offers.type.set($event)"
                           [stretch]="true" i18n-label="@@pdf.type" label="Tip rate" />
          </div>
        </div>
      </section>

      <div class="grid items-start gap-4" [class]="gridClass()">
        @for (item of evaluated(); track item.form.id; let i = $index) {
          <section class="card gap-4" [attr.data-test]="'offer-' + i">
            <div class="card-header grid-cols-[1fr_auto] items-center">
              <input class="input h-8 font-semibold" [value]="item.form.name" [placeholder]="defaultName(i)"
                     (input)="offers.update(item.form.id, { name: $any($event.target).value })"
                     i18n-aria-label="@@offers.name" aria-label="Numele ofertei" />
              <div class="flex">
              <button type="button" class="btn btn-ghost btn-icon size-8 text-muted-foreground" (click)="toggle(item.form.id)"
                      [attr.aria-expanded]="!isCollapsed(item.form.id)"
                      [attr.aria-label]="isCollapsed(item.form.id) ? expandLabel : collapseLabel">
                @if (isCollapsed(item.form.id)) { <svg lucideChevronDown class="size-4"></svg> } @else { <svg lucideChevronUp class="size-4"></svg> }
              </button>
              @if (canRemove()) {
                <button type="button" class="btn btn-ghost btn-icon size-8 text-muted-foreground" (click)="offers.remove(item.form.id)"
                        i18n-aria-label="@@offers.remove" aria-label="Șterge oferta">
                  <svg lucideX class="size-4"></svg>
                </button>
              }
              </div>
            </div>
            @if (isCollapsed(item.form.id)) {
              <p class="card-content text-sm text-muted-foreground" data-test="summary">{{ summary(item.form) }}</p>
            } @else {
            <div class="card-content grid gap-4">
              <app-number-field
                [label]="item.form.variable ? fixedRateLabel : rateLabel"
                [required]="true" [missing]="missingText"
                [value]="item.form.rate" (valueChange)="set(item.form, 'rate', $event)"
                suffix="%" [invalid]="invalid(item.form).has('rate')"
                i18n-error="@@form.rateError" error="Dobânda trebuie să fie între 0 și 100%." />
              <app-number-field
                i18n-label="@@form.insuranceRate" label="Asigurare lunară"
                [value]="item.form.insuranceRate" (valueChange)="set(item.form, 'insuranceRate', $event)"
                suffix="%" [invalid]="invalid(item.form).has('insuranceRate')"
                i18n-error="@@form.insuranceError" error="Introdu un procent între 0 și 5."
                i18n-hint="@@offers.insuranceHint" hint="Din soldul rămas. Gol dacă nu e cerută." />
              <app-number-field
                i18n-label="@@offers.upfrontFee" label="Comision de acordare"
                [value]="item.form.upfrontFee" (valueChange)="set(item.form, 'upfrontFee', $event)"
                [suffix]="currency.selected().symbol" [invalid]="invalid(item.form).has('upfrontFee')"
                i18n-error="@@offers.feeError" error="Introdu o sumă de cel puțin 0."
                i18n-hint="@@offers.upfrontFeeHint" hint="Plătit o dată: analiză, acordare, evaluare." />
              <app-number-field
                i18n-label="@@offers.monthlyFee" label="Comision lunar"
                [value]="item.form.monthlyFee" (valueChange)="set(item.form, 'monthlyFee', $event)"
                [suffix]="currency.selected().symbol" [invalid]="invalid(item.form).has('monthlyFee')"
                i18n-error="@@offers.feeError" error="Introdu o sumă de cel puțin 0."
                i18n-hint="@@offers.monthlyFeeHint" hint="Adăugat la fiecare rată: cont, administrare." />
              <app-number-field
                i18n-label="@@offers.earlyFee" label="Comision de rambursare anticipată"
                [value]="item.form.earlyFee ?? null" (valueChange)="set(item.form, 'earlyFee', $event)"
                suffix="%" [invalid]="invalid(item.form).has('earlyFee')"
                i18n-error="@@offers.earlyFeeError" error="Introdu un procent între 0 și 10."
                i18n-hint="@@offers.earlyFeeHint" hint="Dacă închizi creditul mai devreme: procent din soldul rămas." />
              <!-- Last, so the fields above line up across offers whether or not this is on. -->
              <div class="grid gap-4 rounded-lg border p-4">
                <app-switch
                  i18n-label="@@form.variable" label="Dobândă variabilă după o perioadă fixă"
                  [checked]="item.form.variable" (checkedChange)="setVariable(item.form, $event)" />
                @if (item.form.variable) {
                  <app-number-field
                    i18n-label="@@form.fixedMonths" label="Perioada cu dobândă fixă"
                    [required]="true" [missing]="missingText"
                    [value]="item.form.fixedMonths" (valueChange)="set(item.form, 'fixedMonths', $event)"
                    i18n-suffix="@@form.monthsSuffix" suffix="luni" [integer]="true" [invalid]="invalid(item.form).has('fixedMonths')"
                    i18n-error="@@offers.fixedMonthsShorter" error="Mai scurtă decât perioada creditului."
                    [hint]="item.form.fixedMonths ? (item.form.fixedMonths | duration) : ''" />
                  <app-number-field
                    i18n-label="@@form.variableRate" label="Dobânda variabilă"
                    [required]="true" [missing]="missingText"
                    [value]="item.form.variableRate" (valueChange)="set(item.form, 'variableRate', $event)"
                    suffix="%" [invalid]="invalid(item.form).has('variableRate')"
                    i18n-error="@@form.rateError" error="Dobânda trebuie să fie între 0 și 100%."
                    i18n-hint="@@offers.variableHint" hint="După perioada fixă; de obicei IRCC + marja băncii." />
                }
              </div>
            </div>
            }
          </section>
        }
      </div>

      @if (canAdd()) {
        <div class="flex justify-center">
          <button type="button" class="btn btn-outline" (click)="offers.add()">
            <svg lucidePlus></svg>
            <span i18n="@@offers.add">Adaugă o ofertă</span>
          </button>
        </div>
      }

      @if (excluded().length) {
        <ul class="grid gap-1 rounded-lg border border-primary/50 bg-brand-soft/30 px-4 py-3 text-sm" role="status" data-test="excluded">
          @for (item of excluded(); track item.id) {
            <li><ng-container i18n="@@offers.excluded"><strong>{{ item.name }}</strong> nu apare în comparație. De completat sau corectat: {{ item.fields }}.</ng-container></li>
          }
        </ul>
      }

      @if (ready().length >= 2) {
        <section #results class="grid scroll-mt-20 gap-4" data-test="results">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span class="text-sm text-muted-foreground" i18n="@@offers.horizonQuestion">Cât timp păstrezi creditul?</span>
              <app-segmented [options]="horizonOptions()" [value]="horizon()" (valueChange)="chosenHorizon.set($event)"
                             i18n-label="@@offers.horizonQuestion" label="Cât timp păstrezi creditul?" />
            </div>
          </div>

          @if (verdict(); as v) {
            <section class="card gap-0 border-success/40 bg-success/5" data-test="verdict">
              <div class="card-content grid gap-1">
                <p class="text-sm text-muted-foreground">
                  @if (horizon() === months()) {
                    <ng-container i18n="@@offers.cheapestWhole">Cea mai ieftină până la final: <strong class="text-foreground">{{ v.winner }}</strong>. Față de {{ v.second }} economisești</ng-container>
                  } @else {
                    <ng-container i18n="@@offers.cheapestFor">Cea mai ieftină dacă păstrezi creditul {{ horizonText() }}: <strong class="text-foreground">{{ v.winner }}</strong>. Față de {{ v.second }} economisești</ng-container>
                  }
                </p>
                <p class="figure text-success">{{ v.saving | money: currency.selected() }}</p>
              </div>
            </section>
          } @else {
            <p class="rounded-lg border bg-muted/50 px-4 py-3 text-sm" i18n="@@offers.same">Ofertele costă la fel pe această perioadă.</p>
          }

          <div class="grid gap-4" [class]="gridClass()">
            @for (item of ready(); track item.form.id) {
              <section class="card gap-4" [class.ring-2]="isWinner(item)" [class.ring-primary]="isWinner(item)">
                <div class="card-header">
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="card-title min-w-0"><svg lucideBuilding2></svg><span class="truncate">{{ item.name }}</span></h3>
                    @if (isWinner(item)) {
                      <span class="badge badge-brand">
                        <svg lucideTrendingDown class="size-3"></svg>
                        <ng-container i18n="@@calculator.cheaper">Mai ieftin</ng-container>
                      </span>
                    }
                  </div>
                  <p class="card-description">{{ describe(item) }}</p>
                </div>
                <div class="card-content grid gap-4">
                  <div>
                    <p class="text-sm text-muted-foreground" i18n="@@offers.cost">Cost (dobândă, asigurare, comisioane)</p>
                    <p class="figure-sm">{{ item.cost | money: currency.selected() }}</p>
                    @if (isWinner(item)) {
                      <p class="hint text-success" i18n="@@offers.lowest">cel mai mic</p>
                    } @else {
                      <p class="hint">+{{ item.cost - lowestCost() | money: currency.selected() }}</p>
                    }
                  </div>
                  <dl class="grid gap-2 border-t pt-4 text-sm [&_dd]:num [&_dd]:text-right [&_dd]:whitespace-nowrap [&_div]:flex [&_div]:justify-between [&_div]:gap-4 [&_dt]:text-muted-foreground">
                    <div><dt i18n="@@calculator.firstPayment">Prima rată</dt><dd>{{ item.result.firstPayment | money: currency.selected() }}</dd></div>
                    @if (item.result.paymentAfterFixed !== null) {
                      <div><dt i18n="@@offers.afterFixed">După perioada fixă</dt><dd>{{ item.result.paymentAfterFixed | money: currency.selected() }}</dd></div>
                    }
                    <div><dt i18n="@@summary.apr">DAE estimată</dt><dd>{{ item.result.apr | percent2 }}</dd></div>
                  </dl>
                  <button type="button" class="btn btn-outline btn-sm justify-self-start" (click)="openInCalculator(item)"
                          i18n-title="@@offers.openHint" title="Vezi scadențarul. Comisioanele nu apar în calculator.">
                    <svg lucideCalculator></svg>
                    <span i18n="@@offers.open">Deschide în calculator</span>
                  </button>
                </div>
              </section>
            }
          </div>
          <p class="hint" i18n="@@offers.costHint">Costul este ce plătești peste suma împrumutată până atunci: dobânda, asigurarea și comisioanele, plus comisionul de rambursare anticipată dacă închizi creditul înainte de final.</p>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title"><svg lucideTable></svg><span i18n="@@offers.detailsTitle">Detalii</span></h2>
              <p class="card-description" i18n="@@offers.detailsDescription">Pentru tot creditul. Cea mai bună valoare din fiecare rând e marcată cu verde.</p>
            </div>
            <div class="card-content overflow-x-auto max-sm:px-4">
              <table class="w-full text-xs sm:text-sm" data-test="details">
                <thead>
                  <tr class="border-b text-muted-foreground [&_th]:h-10 [&_th]:px-2 [&_th]:font-medium">
                    <th class="text-left"></th>
                    @for (item of ready(); track item.form.id) {
                      <th class="text-right">{{ item.name }}</th>
                    }
                  </tr>
                </thead>
                <tbody class="[&_td]:px-2 [&_td]:py-2 [&_td:not(:first-child)]:whitespace-nowrap [&_tr]:border-b [&_tr:last-child]:border-0">
                  @for (row of details(); track row.label) {
                    <tr>
                      <td class="text-muted-foreground">{{ row.label }}</td>
                      @for (value of row.values; track $index) {
                        <td class="num text-right" [class.text-success]="row.best === $index" [class.font-semibold]="row.best === $index">
                          {{ row.format === 'percent' ? (value | percent2) : (value | money: currency.selected()) }}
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
              <h2 class="card-title"><svg lucideChartLine></svg><span i18n="@@offers.chartTitle">Costul în timp</span></h2>
              <p class="card-description" i18n="@@offers.chartDescription">Cât te costă fiecare ofertă dacă păstrezi creditul atât timp.</p>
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
        </section>
      }

      <!-- On small screens the result is far below the offers: a shortcut while it is still below the screen. -->
      @if (verdict(); as v) {
        @if (resultsBelow()) {
          <div class="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t bg-background px-4 py-3 lg:hidden" data-test="shortcut">
            <p class="min-w-0 truncate text-sm">
              <ng-container i18n="@@offers.shortcut">Cea mai ieftină: <strong>{{ v.winner }}</strong></ng-container>
            </p>
            <button type="button" class="btn btn-primary btn-sm shrink-0" (click)="scrollToResults()" i18n="@@offers.seeResult">Vezi rezultatul</button>
          </div>
        }
      }

      @if (ready().length < 2) {
        <p class="rounded-lg border bg-muted/50 px-4 py-3 text-sm" data-test="incomplete" i18n="@@offers.incomplete">Completează creditul și cel puțin două oferte (dobânda e suficientă) ca să vezi comparația.</p>
      }
    </div>
  `
})
export class OffersPage {
  protected readonly store = inject(LoanStore);
  protected readonly offers = inject(OfferStore);
  protected readonly currency = inject(CurrencyService);
  private readonly locale = inject(LOCALE_ID);
  protected readonly loan = this.store.loan;

  protected readonly rateLabel = $localize`:@@form.rate:Dobânda`;
  protected readonly fixedRateLabel = $localize`:@@form.fixedRate:Dobânda fixă`;
  private readonly router = inject(Router);
  private readonly pdf = inject(DownloadPdfService);
  private readonly xlsx = inject(DownloadXlsxService);
  private readonly money = new MoneyPipe();
  private readonly percent = new PercentPipe();
  protected readonly expandLabel = $localize`:@@offers.expand:Arată câmpurile`;
  protected readonly collapseLabel = $localize`:@@offers.collapse:Ascunde câmpurile`;
  protected readonly collapsed = signal(new Set<number>());

  private readonly resultsRef = viewChild<ElementRef<HTMLElement>>('results');
  /** Whether the results exist and start below the visible part of the page. */
  protected readonly resultsBelow = signal(false);

  constructor() {
    let observer: IntersectionObserver | undefined;
    effect(() => {
      const el = this.resultsRef()?.nativeElement;
      observer?.disconnect();
      if (!el || typeof IntersectionObserver === 'undefined') { this.resultsBelow.set(false); return; }
      observer = new IntersectionObserver(([entry]) =>
        this.resultsBelow.set(!entry.isIntersecting && entry.boundingClientRect.top > 0));
      observer.observe(el);
    });
    inject(DestroyRef).onDestroy(() => observer?.disconnect());
  }

  protected isCollapsed(id: number): boolean {
    return this.collapsed().has(id);
  }

  protected toggle(id: number): void {
    const next = new Set(this.collapsed());
    if (!next.delete(id)) next.add(id);
    this.collapsed.set(next);
  }

  protected scrollToResults(): void {
    this.resultsRef()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** One line for a collapsed offer: "5,4% fixă 3 ani, apoi 7,6% · asigurare 0,03% · comisioane 500 lei + 15 lei/lună". */
  protected summary(form: OfferForm): string {
    const n = (v: number) => v.toLocaleString(this.locale);
    const symbol = this.currency.selected().symbol;
    const parts: string[] = [];
    if (form.rate !== null) {
      parts.push(form.variable && form.fixedMonths && form.variableRate !== null
        ? $localize`:@@offers.summaryVariable:${n(form.rate)}:RATE:% fixă ${formatDuration(form.fixedMonths, this.locale)}:FIXED:, apoi ${n(form.variableRate)}:VARIABLE:%`
        : `${n(form.rate)}%`);
    }
    if (form.insuranceRate) parts.push($localize`:@@offers.summaryInsurance:asigurare ${n(form.insuranceRate)}:RATE:%`);
    const upfront = form.upfrontFee ?? 0;
    const monthly = form.monthlyFee ?? 0;
    if (upfront || monthly) {
      parts.push($localize`:@@offers.summaryFees:comisioane ${n(upfront)}:UPFRONT: ${symbol}:SYMBOL: + ${n(monthly)}:MONTHLY: ${symbol}:SYMBOL:/lună`);
    }
    if (form.earlyFee) parts.push($localize`:@@offers.summaryEarly:rambursare anticipată ${n(form.earlyFee)}:RATE:%`);
    return parts.join(' · ') || $localize`:@@offers.summaryEmpty:Necompletată`;
  }

  /** Puts this offer's rates and insurance into the calculator (fees have no place there) and opens it. */
  protected openInCalculator(item: Ready): void {
    const f = item.form;
    const loan = this.store.loan();
    this.store.update({
      rate: f.rate,
      variable: f.variable,
      fixedMonths: f.variable ? f.fixedMonths : loan.fixedMonths,
      variableRate: f.variable ? f.variableRate : loan.variableRate,
      insurance: !!f.insuranceRate,
      insuranceRate: f.insuranceRate || loan.insuranceRate
    });
    this.router.navigateByUrl('/calculator');
  }

  protected downloadPdf(): void {
    this.pdf.downloadReport('offers', $localize`:@@offers.title:Compară oferte`, this.reportSections());
  }

  protected downloadXlsx(): void {
    this.xlsx.downloadReport('offers', $localize`:@@offers.title:Compară oferte`, this.reportSections());
  }

  /** The comparison for the PDF and the spreadsheet; amounts and rates carry their numbers for Excel. */
  private reportSections(): ReportSection[] {
    const items = this.ready();
    const symbol = this.currency.selected();
    const money = (v: number) => this.money.transform(v, symbol);
    const moneyCell = (v: number): ReportCell => ({ text: money(v), value: v, format: 'money' });
    const percentCell = (v: number): ReportCell => ({ text: this.percent.transform(v), value: v, format: 'percent' });
    const v = this.verdict();
    return [
      {
        title: $localize`:@@offers.loanTitle:Creditul`,
        details: [
          [$localize`:@@pdf.amount:Suma creditului`, moneyCell(this.loan().amount!)],
          [$localize`:@@pdf.period:Perioada`, formatDuration(this.months()!, this.locale)],
          [$localize`:@@pdf.type:Tip rate`, this.typeOptions.find(o => o.value === this.offers.type())!.label]
        ]
      },
      {
        title: $localize`:@@offers.resultTitle:Rezultat`,
        text: !v
          ? $localize`:@@offers.same:Ofertele costă la fel pe această perioadă.`
          : this.horizon() === this.months()
            ? $localize`:@@offers.pdfVerdictWhole:Cea mai ieftină până la final: ${v.winner}:WINNER:, cu ${money(v.saving)}:SAVING: mai puțin decât ${v.second}:SECOND:.`
            : $localize`:@@offers.pdfVerdictFor:Cea mai ieftină dacă păstrezi creditul ${this.horizonText()}:HORIZON:: ${v.winner}:WINNER:, cu ${money(v.saving)}:SAVING: mai puțin decât ${v.second}:SECOND:.`,
        highlight: true,
        details: items.map(i => [i.name, this.summary(i.form)] as [string, string])
      },
      {
        title: $localize`:@@offers.detailsTitle:Detalii`,
        table: {
          headers: ['', ...items.map(i => i.name)],
          rows: this.details().map(r => [r.label, ...r.values.map(x => r.format === 'percent' ? percentCell(x) : moneyCell(x))])
        }
      },
      {
        title: $localize`:@@offers.chartTitle:Costul în timp`,
        text: $localize`:@@offers.cost:Cost (dobândă, asigurare, comisioane)`,
        table: {
          headers: ['', ...items.map(i => i.name)],
          rows: this.chart().map(g => [g.label, ...g.bars.map(b => moneyCell(b.cost))])
        }
      }
    ];
  }

  protected readonly missingText = $localize`:@@offers.missing:Obligatoriu ca să apară în rezultat.`;
  protected readonly typeOptions: SegmentOption<RepaymentType>[] = [
    { value: 'annuity', label: $localize`:@@type.annuity:Rate egale` },
    { value: 'linear', label: $localize`:@@type.linear:Rate descrescătoare` }
  ];

  protected readonly months = computed(() => {
    const m = this.loan().months;
    return m !== null && !this.store.invalid().has('months') ? m : null;
  });

  protected readonly canAdd = computed(() => this.offers.offers().length < MAX_OFFERS);
  protected readonly canRemove = computed(() => this.offers.offers().length > MIN_OFFERS);
  /** Columns that fit the number of offers. */
  protected readonly gridClass = computed(() => {
    switch (this.offers.offers().length) {
      case 2: return 'sm:grid-cols-2';
      case 3: return 'md:grid-cols-3';
      default: return 'sm:grid-cols-2 xl:grid-cols-4';
    }
  });

  protected defaultName(index: number): string {
    return $localize`:@@offers.defaultName:Oferta ${index + 1}:NUMBER:`;
  }

  protected readonly evaluated = computed<Evaluated[]>(() => {
    const amount = this.loan().amount;
    const months = this.months();
    const loanOk = amount !== null && !this.store.invalid().has('amount') && months !== null;
    return this.offers.offers().map((form, i) => {
      const name = form.name.trim() || this.defaultName(i);
      if (!loanOk || form.rate === null || invalidOfferFields(form, months).size) return { form, name, result: null, offer: null };
      if (form.variable && form.fixedMonths === null) return { form, name, result: null, offer: null };
      const offer: Offer = { ...form, rate: form.rate, fixedMonths: form.variable ? form.fixedMonths : null };
      const terms = offerTerms(offer, amount!, months!);
      return { form, name, offer, result: terms ? evaluateOffer(terms, this.offers.type(), offer) : null };
    });
  });

  /** Offers left out of the results, with the fields that keep them out. Silent while the loan itself is incomplete. */
  protected readonly excluded = computed(() => {
    const months = this.months();
    if (months === null || this.loan().amount === null || this.store.invalid().has('amount')) return [];
    return this.evaluated().filter(e => !e.result).map(({ form, name }) => {
      const bad = invalidOfferFields(form, months);
      const empty: OfferField[] = [];
      if (form.rate === null) empty.push('rate');
      if (form.variable && form.fixedMonths === null) empty.push('fixedMonths');
      if (form.variable && form.variableRate === null) empty.push('variableRate');
      const labels: Record<OfferField, string> = {
        rate: form.variable ? this.fixedRateLabel : this.rateLabel,
        fixedMonths: $localize`:@@form.fixedMonths:Perioada cu dobândă fixă`,
        variableRate: $localize`:@@form.variableRate:Dobânda variabilă`,
        insuranceRate: $localize`:@@form.insuranceRate:Asigurare lunară`,
        upfrontFee: $localize`:@@offers.upfrontFee:Comision de acordare`,
        monthlyFee: $localize`:@@offers.monthlyFee:Comision lunar`,
        earlyFee: $localize`:@@offers.earlyFee:Comision de rambursare anticipată`
      };
      return { id: form.id, name, fields: [...new Set([...empty, ...bad])].map(f => labels[f]).join(', ') };
    }).filter(e => e.fields);
  });

  /** The time choices: whole years shorter than the loan, then the whole loan. */
  protected readonly horizons = computed(() => {
    const months = this.months();
    if (!months) return [];
    return [36, 60, 120].filter(h => h < months).concat(months);
  });

  protected readonly horizonOptions = computed<SegmentOption<number>[]>(() => this.horizons().map(h => ({
    value: h,
    label: h === this.months() ? $localize`:@@offers.wholeLoan:Tot creditul` : formatDuration(h, this.locale)
  })));

  protected readonly chosenHorizon = signal<number | null>(null);
  /** The chosen time, or the whole loan when the choice no longer exists. */
  protected readonly horizon = computed(() => {
    const chosen = this.chosenHorizon();
    return chosen !== null && this.horizons().includes(chosen) ? chosen : this.months() ?? 0;
  });
  protected readonly horizonText = computed(() => formatDuration(this.horizon(), this.locale));

  protected readonly ready = computed<Ready[]>(() => this.evaluated()
    .filter((e): e is Evaluated & { result: OfferResult; offer: Offer } => e.result !== null && e.offer !== null)
    .map(e => ({ ...e, cost: costUntil(e.result, e.offer, this.horizon()) })));

  protected readonly lowestCost = computed(() => Math.min(...this.ready().map(r => r.cost)));

  /** The cheapest offer and what it saves against the next one; null when they cost about the same. */
  protected readonly verdict = computed(() => {
    const ranked = [...this.ready()].sort((a, b) => a.cost - b.cost);
    if (ranked.length < 2 || ranked[1].cost - ranked[0].cost < 0.5) return null;
    return { winner: ranked[0].name, second: ranked[1].name, saving: ranked[1].cost - ranked[0].cost, id: ranked[0].form.id };
  });

  protected isWinner(item: Ready): boolean {
    return this.verdict()?.id === item.form.id;
  }

  protected describe(item: Ready): string {
    const fixed = item.offer.fixedMonths;
    const months = this.months()!;
    return fixed !== null && fixed < months
      ? $localize`:@@offers.fixedThenVariable:Fixă ${formatDuration(fixed, this.locale)}:FIXED:, apoi ${item.offer.variableRate!.toLocaleString(this.locale)}:RATE:%`
      : $localize`:@@offers.fixedWhole:Dobândă fixă pe tot creditul`;
  }

  protected readonly details = computed<DetailRow[]>(() => {
    const items = this.ready();
    const row = (label: string, values: number[], format: DetailRow['format'] = 'money'): DetailRow => {
      const min = Math.min(...values);
      const differ = Math.max(...values) - min > 0.005;
      return { label, values, format, best: differ ? values.indexOf(min) : null };
    };
    return [
      row($localize`:@@calculator.firstPayment:Prima rată`, items.map(i => i.result.firstPayment)),
      row($localize`:@@offers.afterFixed:După perioada fixă`, items.map(i => i.result.paymentAfterFixed ?? i.result.firstPayment)),
      row($localize`:@@summary.interest:Dobândă totală`, items.map(i => i.result.interest)),
      row($localize`:@@summary.insurance:Asigurare totală`, items.map(i => i.result.insurance)),
      row($localize`:@@offers.fees:Comisioane totale`, items.map(i => i.result.fees)),
      row($localize`:@@summary.total:Total de plată`, items.map(i => i.result.total)),
      row($localize`:@@summary.apr:DAE estimată`, items.map(i => i.result.apr), 'percent')
    ];
  });

  protected readonly chart = computed(() => {
    const items = this.ready();
    return this.horizonOptions().map(({ value: months, label }) => {
      const costs = items.map(i => costUntil(i.result, i.offer, months));
      const max = Math.max(...costs) || 1;
      const min = Math.min(...costs);
      const differ = max - min > 0.5;
      return {
        months, label,
        bars: items.map((i, k) => ({ name: i.name, cost: costs[k], share: costs[k] / max * 100, best: differ && costs[k] === min }))
      };
    });
  });

  /** Switching on starts with the usual three years fixed; typed values are kept when switching off and on. */
  protected setVariable(form: OfferForm, variable: boolean): void {
    this.offers.update(form.id, { variable, fixedMonths: form.fixedMonths ?? (variable ? 36 : null) });
  }

  protected invalid(form: OfferForm): Set<OfferField> {
    return invalidOfferFields(form, this.months());
  }

  protected set(form: OfferForm, field: OfferField, value: number | null): void {
    this.offers.update(form.id, { [field]: value });
  }
}
