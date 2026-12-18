import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject } from '@angular/core';
import { LucideRotateCcw, LucideSlidersHorizontal } from '@lucide/angular';
import { LoanField, LoanForm, LoanStore } from '@core/loan/loan-store';
import { CurrencyService } from '@core/services/currency.service';
import { DurationPipe, formatPaymentMonth } from '@app/shared/format/format';
import { NumberFieldComponent } from '@app/shared/ui/number-field.component';
import { SwitchComponent } from '@app/shared/ui/switch.component';

/** The loan details, shared by the calculator and the early repayment page. */
@Component({
  selector: 'app-loan-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideSlidersHorizontal, NumberFieldComponent, SwitchComponent, DurationPipe, LucideRotateCcw],
  template: `
    <section class="card">
      <div class="card-header grid-cols-[1fr_auto] items-start">
        <div class="grid gap-1.5">
          <h2 class="card-title"><svg lucideSlidersHorizontal></svg><span i18n="@@form.title">Detalii credit</span></h2>
          <p class="card-description">
            <ng-container i18n="@@form.description">Rezultatele se actualizează pe măsură ce scrii.</ng-container>
            <span class="block"><span class="text-brand-text" aria-hidden="true">*</span> <ng-container i18n="@@offers.requiredLegend">câmp obligatoriu</ng-container></span>
          </p>
        </div>
        <button type="button" class="btn btn-ghost btn-sm -mt-1 text-muted-foreground" (click)="store.reset()">
          <svg lucideRotateCcw></svg>
          <span i18n="@@form.reset">Resetează</span>
        </button>
      </div>

      <div class="card-content grid gap-5">
        <app-number-field
          i18n-label="@@form.amount" label="Suma creditului"
          [value]="loan().amount" (valueChange)="set('amount', $event)"
          [suffix]="currency.selected().symbol"
          [invalid]="invalid('amount')" [required]="true" [missing]="missingText"
          i18n-error="@@form.amountError" error="Introdu o sumă mai mare decât 0."
          [placeholder]="decimal(250000)" />

        <div class="grid gap-3">
          <app-number-field
            i18n-label="@@form.months" label="Perioada"
            [value]="loan().months" (valueChange)="set('months', $event)"
            i18n-suffix="@@form.monthsSuffix" suffix="luni"
            [integer]="true"
            [invalid]="invalid('months')" [required]="true" [missing]="missingText"
            i18n-error="@@form.monthsError" error="Alege între 1 și 480 de luni (40 de ani)."
            [hint]="loan().months ? (loan().months | duration) : ''"
            placeholder="300" />
          <input type="range" min="12" max="480" step="12"
                 i18n-aria-label="@@form.monthsSlider" aria-label="Perioada în luni"
                 [value]="loan().months ?? 12"
                 (input)="set('months', +$any($event.target).value)" />
        </div>

        <div class="grid gap-2">
          <span class="label" i18n="@@form.start">Prima rată</span>
          <div class="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
            <select class="input" i18n-aria-label="@@form.startMonth" aria-label="Luna primei rate"
                    [value]="startParts().month" (change)="setStart(+$any($event.target).value, startParts().year)">
              @for (name of monthNames; track $index) {
                <option [value]="$index + 1" [selected]="$index + 1 === startParts().month">{{ name }}</option>
              }
            </select>
            <select class="input num" i18n-aria-label="@@form.startYear" aria-label="Anul primei rate"
                    [value]="startParts().year" (change)="setStart(startParts().month, +$any($event.target).value)">
              @for (year of years(); track year) {
                <option [value]="year" [selected]="year === startParts().year">{{ year }}</option>
              }
            </select>
          </div>
          @if (lastPayment(); as last) {
            <p class="hint" i18n="@@form.lastPayment">Ultima rată: {{ last }}</p>
          }
        </div>

        <app-number-field
          [label]="loan().variable ? fixedRateLabel : rateLabel"
          [value]="loan().rate" (valueChange)="set('rate', $event)"
          suffix="%"
          [invalid]="invalid('rate')" [required]="true" [missing]="missingText"
          i18n-error="@@form.rateError" error="Dobânda trebuie să fie între 0 și 100%."
          i18n-hint="@@form.rateHint" hint="Dobânda anuală, de exemplu 5,5."
          [placeholder]="decimal(5.5)" />

        <div class="grid gap-4 rounded-lg border p-4">
          <app-switch
            i18n-label="@@form.variable" label="Dobândă variabilă după o perioadă fixă"
            i18n-description="@@form.variableDescription" description="Ca la majoritatea creditelor ipotecare: fixă la început, apoi IRCC + marjă."
            [checked]="loan().variable" (checkedChange)="store.update({ variable: $event })" />
          @if (loan().variable) {
            <!-- Side by side only while the form is full width; in the narrow desktop sidebar the labels would wrap unevenly. -->
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <app-number-field
                i18n-label="@@form.fixedMonths" label="Perioada cu dobândă fixă"
                [value]="loan().fixedMonths" (valueChange)="set('fixedMonths', $event)"
                i18n-suffix="@@form.monthsSuffix" suffix="luni"
                [integer]="true"
                [invalid]="invalid('fixedMonths')" [required]="true" [missing]="missingText"
                i18n-error="@@form.fixedMonthsError" error="Cel mult cât perioada creditului."
                [hint]="loan().fixedMonths ? (loan().fixedMonths | duration) : ''"
                placeholder="36" />
              <app-number-field
                i18n-label="@@form.variableRate" label="Dobânda variabilă"
                [value]="loan().variableRate" (valueChange)="set('variableRate', $event)"
                suffix="%"
                [invalid]="invalid('variableRate')" [required]="true" [missing]="missingText"
                i18n-error="@@form.rateError" error="Dobânda trebuie să fie între 0 și 100%."
                i18n-hint="@@form.variableRateHint" hint="Estimarea ta pentru restul perioadei."
                [placeholder]="decimal(6.5)" />
            </div>
          }
        </div>

        <div class="grid gap-4 rounded-lg border p-4">
          <app-switch
            i18n-label="@@form.insurance" label="Asigurare de viață"
            i18n-description="@@form.insuranceDescription" description="Procent lunar din soldul rămas, adăugat la rată."
            [checked]="loan().insurance" (checkedChange)="store.update({ insurance: $event })" />
          @if (loan().insurance) {
            <app-number-field
              i18n-label="@@form.insuranceRate" label="Asigurare lunară"
              [value]="loan().insuranceRate" (valueChange)="set('insuranceRate', $event)"
              suffix="%"
              [invalid]="invalid('insuranceRate')" [required]="true" [missing]="missingText"
              i18n-error="@@form.insuranceError" error="Introdu un procent între 0 și 5."
              i18n-hint="@@form.insuranceHint" hint="De exemplu 0,03 înseamnă 30 lei pe lună la un sold de 100.000 lei."
              [placeholder]="decimal(0.03)" />
          }
        </div>
      </div>
    </section>
  `
})
export class LoanFormComponent {
  protected readonly store = inject(LoanStore);
  protected readonly currency = inject(CurrencyService);
  protected readonly loan = this.store.loan;
  private readonly invalidFields = this.store.invalid;
  private readonly locale = inject(LOCALE_ID);

  /** Month names in the page's language, January first. */
  protected readonly monthNames = Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat(this.locale, { month: 'long' }).format(new Date(2000, i, 1)));

  protected readonly startParts = computed(() => {
    const [year, month] = this.loan().startMonth.split('-').map(Number);
    return { year, month };
  });

  /** Thirty years back (for loans already running) to five ahead. */
  protected readonly years = computed(() => {
    const now = new Date().getFullYear();
    const chosen = this.startParts().year;
    const from = Math.min(now - 30, chosen);
    const to = Math.max(now + 5, chosen);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });

  protected readonly lastPayment = computed(() => {
    const months = this.loan().months;
    return months && months > 0 && months <= 480 ? formatPaymentMonth(this.loan().startMonth, months, this.locale, 'long') : null;
  });

  protected setStart(month: number, year: number): void {
    this.store.update({ startMonth: `${year}-${String(month).padStart(2, '0')}` });
  }

  protected readonly missingText = $localize`:@@form.missing:Obligatoriu pentru calcul.`;
  protected readonly rateLabel = $localize`:@@form.rate:Dobânda`;
  protected readonly fixedRateLabel = $localize`:@@form.fixedRate:Dobânda fixă`;

  protected invalid(field: LoanField): boolean {
    return this.invalidFields().has(field);
  }

  /** Example value written the way people type it in this language: "5,5" or "5.5". */
  protected decimal(value: number): string {
    return value.toLocaleString(this.locale);
  }

  protected set(field: keyof LoanForm, value: number | null): void {
    this.store.update({ [field]: value });
  }
}
