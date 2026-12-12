import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { LucideTarget } from '@lucide/angular';
import { LoanStore, newRepayment } from '@core/loan/loan-store';
import { solveTarget } from '@core/loan/target';
import { CurrencyService } from '@core/services/currency.service';
import { DurationPipe, MoneyPipe, formatPaymentMonth, paymentDate } from '@app/shared/format/format';
import { NumberFieldComponent } from '@app/shared/ui/number-field.component';
import { SegmentedComponent, SegmentOption } from '@app/shared/ui/segmented.component';

type Repeat = 'once' | 'monthly' | 'custom' | 'yearly';

/**
 * "I want to be done by …": works out the extra payment that repays the loan by a chosen month, and can put that
 * plan into the repayment form.
 */
@Component({
  selector: 'app-target-plan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NumberFieldComponent, SegmentedComponent, MoneyPipe, DurationPipe, LucideTarget],
  template: `
    <section class="card" data-test="target-plan">
      <div class="card-header">
        <h2 class="card-title flex items-center gap-2">
          <svg lucideTarget class="size-5 text-brand-text"></svg>
          <span i18n="@@target.title">Până când vrei să termini?</span>
        </h2>
        <p class="card-description" i18n="@@target.description">Alege luna în care vrei să achiți creditul și cât de des poți plăti în plus. Calculăm suma necesară, cu perioada redusă.</p>
      </div>
      @if (range(); as range) {
        <div class="card-content grid gap-5">
          <div class="grid gap-2">
            <span class="label" i18n="@@target.date">Vreau să termin în</span>
            <div class="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
              <select class="input" i18n-aria-label="@@target.month" aria-label="Luna țintă"
                      (change)="setTarget(+$any($event.target).value, targetParts().year)">
                @for (name of monthNames; track $index) {
                  <option [value]="$index + 1" [selected]="$index + 1 === targetParts().month">{{ name }}</option>
                }
              </select>
              <select class="input num" i18n-aria-label="@@target.year" aria-label="Anul țintă"
                      (change)="setTarget(targetParts().month, +$any($event.target).value)">
                @for (year of range.years; track year) {
                  <option [value]="year" [selected]="year === targetParts().year">{{ year }}</option>
                }
              </select>
            </div>
            <p class="hint" i18n="@@target.dateHint">Fără plăți în plus, creditul se termină în {{ range.end }}.</p>
          </div>
          <div class="grid gap-2">
            <span class="label" i18n="@@repayment.every">Cât de des</span>
            <app-segmented [options]="repeatOptions" [(value)]="repeat" [stretch]="true" i18n-label="@@repayment.every" label="Cât de des" />
          </div>
          @if (repeat() === 'custom') {
            <app-number-field
              i18n-label="@@repayment.interval" label="La câte luni"
              [value]="interval()" (valueChange)="interval.set($event)"
              [integer]="true" [suffix]="monthsSuffix"
              [invalid]="interval() !== null && !(interval()! >= 1)"
              i18n-error="@@repayment.intervalError" error="Un număr întreg de luni, mai mic decât durata creditului."
              i18n-hint="@@repayment.intervalHint" hint="De exemplu 3 = trimestrial, 6 = semestrial."
              placeholder="3" />
          }
          <app-number-field
            [label]="repeat() === 'once' ? afterMonthLabel : firstMonthLabel"
            [value]="afterMonth()" (valueChange)="afterMonth.set($event)"
            [integer]="true" [invalid]="afterMonthInvalid()"
            i18n-error="@@target.afterMonthError" error="O lună înainte de luna țintă."
            [hint]="afterMonthHint()" placeholder="1" />

          @switch (result()?.status) {
            @case ('ok') {
              @if (okResult(); as r) {
                <div class="grid gap-3 rounded-lg border border-primary/60 bg-brand-soft/30 p-4" role="status" data-test="target-result">
                  <p class="text-sm text-muted-foreground">{{ amountIntro() }}</p>
                  <p class="num text-3xl font-semibold tracking-tight">{{ r.amount | money: currency.selected() }}</p>
                  <p class="text-sm" i18n="@@target.summary">{{ r.count }} plăți, în total {{ r.total | money: currency.selected() }}. Termini în {{ endDate(r.comparison.after.totals.months) }}, cu {{ r.comparison.monthsSaved | duration }} mai devreme, și economisești {{ r.comparison.saved | money: currency.selected() }} la dobândă și asigurare.</p>
                  <button type="button" class="btn btn-primary btn-sm justify-self-start" (click)="apply()">
                    <span i18n="@@target.apply">Folosește acest plan</span>
                  </button>
                  @if (applied()) {
                    <p class="hint" i18n="@@target.applied">Planul este în formularul de rambursare; rezultatul de alături îl arată.</p>
                  }
                </div>
              }
            }
            @case ('not-needed') {
              <p class="rounded-lg border p-4 text-sm" role="status" i18n="@@target.notNeeded">Creditul se termină până atunci și fără plăți în plus.</p>
            }
            @case ('invalid') {
              <p class="rounded-lg border p-4 text-sm text-muted-foreground" role="status" i18n="@@target.invalid">Prima plată în plus trebuie să fie înainte de luna țintă.</p>
            }
          }
        </div>
      } @else {
        <p class="card-content text-sm text-muted-foreground" i18n="@@target.needLoan">Completează mai întâi datele creditului.</p>
      }
    </section>
  `
})
export class TargetPlanComponent {
  protected readonly store = inject(LoanStore);
  protected readonly currency = inject(CurrencyService);
  private readonly locale = inject(LOCALE_ID);

  /** Target as months from the first payment; null until picked, then the default is half the loan. */
  private readonly targetMonths = signal<number | null>(null);
  protected readonly repeat = signal<Repeat>('monthly');
  protected readonly interval = signal<number | null>(3);
  protected readonly afterMonth = signal<number | null>(1);
  protected readonly applied = signal(false);

  protected readonly repeatOptions: SegmentOption<Repeat>[] = [
    { value: 'once', label: $localize`:@@repayment.once:O dată` },
    { value: 'monthly', label: $localize`:@@repayment.monthly:Lunar` },
    { value: 'custom', label: $localize`:@@repayment.everyMonths:La X luni` },
    { value: 'yearly', label: $localize`:@@repayment.yearly:Anual` }
  ];
  protected readonly monthsSuffix = $localize`:@@repayment.monthsSuffix:luni`;
  protected readonly afterMonthLabel = $localize`:@@repayment.afterMonth:După luna`;
  protected readonly firstMonthLabel = $localize`:@@repayment.firstMonth:Prima dată după luna`;
  protected readonly monthNames = Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat(this.locale, { month: 'long' }).format(new Date(2000, i, 1)));

  /** The years a target can fall in, and the loan's own end as text. */
  protected readonly range = computed(() => {
    const terms = this.store.terms();
    if (!terms) return null;
    const start = this.start();
    const first = paymentDate(start, 1).getFullYear();
    const last = paymentDate(start, terms.months).getFullYear();
    return {
      months: terms.months,
      years: Array.from({ length: last - first + 1 }, (_, i) => first + i),
      end: formatPaymentMonth(start, terms.months, this.locale, 'long')
    };
  });

  private readonly start = computed(() => this.store.loan().startMonth);

  /** The chosen target, or by default the December nearest the middle of the loan. */
  protected readonly target = computed(() => {
    const months = this.range()?.months ?? 0;
    const picked = this.targetMonths();
    if (picked !== null) return Math.min(Math.max(picked, 1), months);
    const half = Math.max(1, Math.round(months / 2));
    const month = paymentDate(this.start(), half).getMonth() + 1;
    return Math.max(1, Math.min(months, half + (12 - month)));
  });

  protected readonly targetParts = computed(() => {
    const date = paymentDate(this.start(), this.target());
    return { month: date.getMonth() + 1, year: date.getFullYear() };
  });

  protected setTarget(month: number, year: number): void {
    const [startYear, startMonth] = this.start().split('-').map(Number);
    this.targetMonths.set((year - startYear) * 12 + (month - startMonth) + 1);
    this.applied.set(false);
  }

  private readonly every = computed(() => {
    switch (this.repeat()) {
      case 'once': return 0;
      case 'monthly': return 1;
      case 'yearly': return 12;
      case 'custom': return this.interval();
    }
  });

  protected readonly afterMonthInvalid = computed(() => {
    const after = this.afterMonth();
    return after !== null && !(Number.isInteger(after) && after >= 0 && after < this.target());
  });

  protected readonly afterMonthHint = computed(() => {
    const after = this.afterMonth();
    if (after === null || this.afterMonthInvalid()) return $localize`:@@repayment.afterMonthHint:0 înseamnă înainte de prima rată; 12 înseamnă după un an.`;
    const date = formatPaymentMonth(this.start(), Math.max(after, 1), this.locale, 'long');
    return after === 0 ? $localize`:@@repayment.beforeFirst:Înainte de prima rată (${date}:DATE:).` : $localize`:@@repayment.afterDateShort:După rata din ${date}:DATE:.`;
  });

  protected readonly result = computed(() => {
    const terms = this.store.terms();
    const every = this.every();
    const after = this.afterMonth();
    if (!terms || every === null || !(every >= 0) || after === null || (this.repeat() === 'custom' && !(every >= 1))) return null;
    return solveTarget(terms, this.store.repayment().type, { targetMonths: this.target(), afterMonth: after, every });
  });

  protected readonly okResult = computed(() => {
    const result = this.result();
    return result?.status === 'ok' ? result : null;
  });

  protected readonly amountIntro = computed(() => {
    switch (this.repeat()) {
      case 'once': return $localize`:@@target.introOnce:Plătește o singură dată`;
      case 'monthly': return $localize`:@@target.introMonthly:Plătește în plus în fiecare lună`;
      case 'yearly': return $localize`:@@target.introYearly:Plătește în plus în fiecare an`;
      case 'custom': return $localize`:@@target.introEvery:Plătește în plus la fiecare ${this.interval()}:MONTHS: luni`;
    }
  });

  protected endDate(months: number): string {
    return formatPaymentMonth(this.start(), Math.max(months, 1), this.locale, 'long');
  }

  /** Puts the plan into the repayment form: one repayment, shorter term. */
  protected apply(): void {
    const result = this.okResult();
    const every = this.every();
    if (!result || every === null) return;
    this.store.repayment.update(r => ({
      ...r,
      effect: 'period',
      items: [newRepayment({ amount: result.amount, afterMonth: this.afterMonth(), every, custom: this.repeat() === 'custom', until: null })]
    }));
    this.applied.set(true);
  }
}
