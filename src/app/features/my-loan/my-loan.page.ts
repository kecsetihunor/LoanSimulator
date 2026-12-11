import { ChangeDetectionStrategy, Component, InjectionToken, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  LucideBanknote, LucideCalendarCheck, LucideCalendarClock, LucideHandCoins, LucideLock, LucideLogIn, LucidePercent,
  LucidePiggyBank, LucideRefreshCw, LucideTriangleAlert, LucideWallet
} from '@lucide/angular';
import { PageHeaderComponent } from '@app/shared/ui/page-header.component';
import { LanguageService } from '@core/settings/language.service';
import { LoanStore, newRepayment } from '@core/loan/loan-store';
import { MY_LOAN_LOGIN, MyLoanService } from '@core/my-loan/my-loan.service';
import {
  MyLoanData, MyLoanEvent, MyLoanLoan, followSchedule, hasScheduledPayments, loanBalance, loanPrepayments, nextScheduled,
  summarize, yearlyTotals
} from '@core/my-loan/my-loan.model';
import { daysBetween, localToday } from '@core/my-loan/working-days';

/** Today's date, 'YYYY-MM-DD'; replaced in tests. */
export const MY_LOAN_TODAY = new InjectionToken<() => string>('my-loan today', { factory: () => () => localToday() });

/** SVG drawing area of the line charts; stretched to the box, lines keep their width. */
const W = 1000;
const H = 100;
const DAY = 86_400_000;

type Part = 'principal' | 'prepayment' | 'interest' | 'insurance';
const PARTS: Part[] = ['principal', 'prepayment', 'interest', 'insurance'];

interface Tick { at: number; label: string; minor?: boolean }

const time = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** 0 → 0, otherwise a round step (1, 2 or 5 × 10ⁿ) so that `max` fits in about `count` steps. */
function niceStep(max: number, count: number): number {
  if (max <= 0) return 1;
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 5, 10].find(s => s * power >= raw) ?? 10) * power;
}

/**
 * The owner's own loan, from the first mortgage to today: what was paid, how the balance fell and how the rate moved.
 * The data comes from the server only after single sign-on; without it the page offers the login and shows nothing else.
 */
@Component({
  selector: 'app-my-loan-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeaderComponent, LucideBanknote, LucideCalendarCheck, LucideCalendarClock, LucideHandCoins, LucideLock, LucideLogIn,
    LucidePercent, LucidePiggyBank, LucideRefreshCw, LucideTriangleAlert, LucideWallet
  ],
  styles: `
    :host {
      --loan-1: #257de0; --loan-2: #f47230; --loan-3: #00b894;
      /* The paid-back bar shares the open loan's green, so the page keeps one green. */
      --progress: var(--loan-3);
      --part-principal: #008a17; --part-prepayment: #6a4ce2; --part-interest: #ec4647; --part-insurance: #ee7fac;
    }
    :host-context(.dark) {
      --loan-1: #338ced; --loan-2: #e76624; --loan-3: #00a888;
      --part-principal: #0aac23; --part-prepayment: #9887ef; --part-interest: #eb6263; --part-insurance: #e24d8b;
    }
    .tile-value { font-size: 1.5rem; line-height: 2rem; font-weight: 600; letter-spacing: -0.01em; }
    .swatch { display: inline-block; width: 0.625rem; height: 0.625rem; border-radius: 2px; flex-shrink: 0; }
    .swatch-line { display: inline-block; width: 1.25rem; border-top-width: 2px; flex-shrink: 0; }
    .tip {
      position: absolute; z-index: 10; pointer-events: none; min-width: 11rem;
      border-radius: 0.5rem; border: 1px solid var(--color-border); background: var(--color-popover);
      color: var(--color-popover-foreground); padding: 0.5rem 0.75rem; font-size: 0.75rem; line-height: 1.25rem;
      box-shadow: 0 4px 12px rgb(0 0 0 / 0.12); white-space: nowrap;
    }
  `,
  template: `
    <app-page-header
      i18n-title="@@myLoan.title" title="Creditul meu"
      i18n-description="@@myLoan.description"
      description="Istoricul creditului meu ipotecar: cât am plătit, cum a scăzut soldul și cum s-a schimbat dobânda. Doar eu văd această pagină." />

    @switch (service.status()) {
      @case ('ready') {
        @if (view(); as v) {
          <!-- The next regular payment -->
          @if (next(); as n) {
            <section class="card mb-6 gap-4" aria-labelledby="next-title">
              <div class="card-header flex flex-row items-center gap-2 text-sm text-muted-foreground">
                <svg lucideCalendarClock class="size-4"></svg>
                <h2 id="next-title" class="font-normal" i18n="@@myLoan.nextTitle">Următoarea rată</h2>
              </div>
              <div class="card-content flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div class="space-y-1">
                  <p class="tile-value" i18n="@@myLoan.nextDebit">Banca o încasează {{ n.when // i18n(ph="WHEN") }}</p>
                  <p class="text-sm text-muted-foreground first-letter:uppercase">{{ n.weekday }}, {{ date(n.row.d) }}</p>
                </div>
                <dl class="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-sm md:text-right">
                  <dt class="text-muted-foreground">{{ partLabel.principal }}</dt><dd class="num text-right">{{ lei2(n.row.principal) }}</dd>
                  <dt class="text-muted-foreground">{{ partLabel.interest }}</dt><dd class="num text-right">{{ lei2(n.row.interest) }}</dd>
                  <dt class="text-muted-foreground">{{ partLabel.insurance }}</dt><dd class="num text-right">{{ lei2(n.row.insurance) }}</dd>
                  <dt class="font-medium" i18n="@@myLoan.total">Total</dt><dd class="num text-right font-medium">{{ lei2(n.total) }}</dd>
                </dl>
              </div>
              <div class="card-content flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <p class="text-xs text-muted-foreground" i18n="@@myLoan.simulateHint">Pornește de la soldul de azi, cu ratele rămase și dobânda din contract.</p>
                <button type="button" class="btn btn-outline" (click)="simulate()">
                  <svg lucidePiggyBank></svg><span i18n="@@myLoan.simulate">Simulează o rambursare anticipată</span>
                </button>
              </div>
            </section>
          }

          <!-- Headline figures -->
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="card gap-2">
              <div class="card-header flex flex-row items-center gap-2 text-sm text-muted-foreground">
                <svg lucideWallet class="size-4"></svg><span i18n="@@myLoan.paid">Plătit în total</span>
              </div>
              <div class="card-content">
                <p class="tile-value num">{{ lei(v.summary.paid) }}</p>
                <p class="text-xs text-muted-foreground" i18n="@@myLoan.paidHint">principal, dobândă și asigurare</p>
              </div>
            </div>
            <div class="card gap-2">
              <div class="card-header flex flex-row items-center gap-2 text-sm text-muted-foreground">
                <svg lucideHandCoins class="size-4"></svg><span i18n="@@myLoan.prepaid">Rambursat anticipat</span>
              </div>
              <div class="card-content">
                <p class="tile-value num">{{ lei(v.summary.prepayment) }}</p>
                <p class="text-xs text-muted-foreground" i18n="@@myLoan.prepaidHint">în {{ v.summary.prepayments // i18n(ph="COUNT") }} plăți</p>
              </div>
            </div>
            <div class="card gap-2">
              <div class="card-header flex flex-row items-center gap-2 text-sm text-muted-foreground">
                <svg lucidePercent class="size-4"></svg><span i18n="@@myLoan.interestInsurance">Dobândă și asigurare</span>
              </div>
              <div class="card-content">
                <p class="tile-value num">{{ lei(v.summary.interest + v.summary.insurance) }}</p>
                <p class="text-xs text-muted-foreground" i18n="@@myLoan.interestInsuranceHint">dobândă {{ lei(v.summary.interest) // i18n(ph="INTEREST") }}, asigurare {{ lei(v.summary.insurance) // i18n(ph="INSURANCE") }}</p>
              </div>
            </div>
            <div class="card gap-2">
              <div class="card-header flex flex-row items-center gap-2 text-sm text-muted-foreground">
                <svg lucideBanknote class="size-4"></svg><span i18n="@@myLoan.balance">Sold rămas</span>
              </div>
              <div class="card-content">
                <p class="tile-value num">{{ lei(v.summary.balance) }}</p>
                <p class="text-xs text-muted-foreground" i18n="@@myLoan.balanceHint">din {{ lei(v.summary.firstAmount) // i18n(ph="AMOUNT") }} împrumutați în {{ v.firstYear // i18n(ph="YEAR") }}</p>
              </div>
            </div>
          </div>

          <!-- How much of the first loan has been paid back -->
          @if (progress(); as pr) {
            <section class="card mt-6 gap-4" aria-labelledby="progress-title">
              <div class="card-header">
                <h2 id="progress-title" class="card-title" i18n="@@myLoan.progressTitle">Cât am rambursat</h2>
                <p class="card-description" i18n="@@myLoan.progressDescription">Din {{ lei(v.summary.firstAmount) // i18n(ph="AMOUNT") }} împrumutați în {{ v.firstYear // i18n(ph="YEAR") }}, prin rate, rambursări anticipate și refinanțări.</p>
              </div>
              <div class="card-content">
                <div class="relative pt-1 pb-8">
                  <div class="h-4 overflow-hidden rounded-[4px] bg-muted" role="progressbar" aria-valuemin="0" aria-valuemax="100"
                       [attr.aria-valuenow]="pr.round" [attr.aria-valuetext]="pr.label" [attr.aria-label]="progressAria">
                    <div class="h-full rounded-[4px] bg-[var(--progress)]" [style.width.%]="pr.share"></div>
                  </div>
                  <span class="absolute top-0 h-6 w-0.5 -translate-x-1/2 rounded-full bg-foreground" [style.left.%]="pr.share" aria-hidden="true"></span>
                  <span class="num absolute top-7 text-sm font-semibold" [style.left.%]="pr.share" [style.transform]="pr.labelShift"
                        aria-hidden="true">{{ pr.label }}</span>
                </div>
                <div class="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
                  <span class="flex items-center gap-2">
                    <span class="swatch bg-[var(--progress)]"></span>
                    <span class="text-muted-foreground" i18n="@@myLoan.progressPaid">Rambursat</span>
                    <span class="num font-medium">{{ lei(pr.paid) }}</span>
                  </span>
                  <span class="flex items-center gap-2">
                    <span class="swatch bg-muted ring-1 ring-border"></span>
                    <span class="text-muted-foreground" i18n="@@myLoan.progressLeft">Mai am de plătit</span>
                    <span class="num font-medium">{{ lei(pr.left) }}</span>
                  </span>
                </div>
              </div>
            </section>
          }

          <!-- The loans one after the other -->
          <h2 class="mt-10 mb-4 text-lg font-semibold" i18n="@@myLoan.loans">Creditele</h2>
          <div class="grid gap-4 md:grid-cols-3">
            @for (card of v.cards; track card.loan.id) {
              <div class="card gap-4" [style.border-top]="'3px solid var(--loan-' + card.loan.id + ')'">
                <div class="card-header">
                  <h3 class="card-title">{{ card.name }}</h3>
                  <p class="card-description">{{ card.period }}</p>
                </div>
                <dl class="card-content grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  <dt class="text-muted-foreground" i18n="@@myLoan.amount">Suma</dt>
                  <dd class="num text-right">{{ lei(card.loan.amount) }}</dd>
                  <dt class="text-muted-foreground" i18n="@@myLoan.rate">Dobândă</dt>
                  <dd class="text-right">
                    <span class="num">{{ card.rate }}</span>
                    <span class="text-muted-foreground"> · {{ card.loan.type === 'fixed' ? fixedLabel : variableLabel }}</span>
                  </dd>
                  <dt class="text-muted-foreground" i18n="@@myLoan.prepayments">Rambursări anticipate</dt>
                  <dd class="num text-right">{{ card.prepayments.count }} · {{ lei(card.prepayments.sum) }}</dd>
                  @if (card.loan.end) {
                    <dt class="text-muted-foreground" i18n="@@myLoan.closed">Închis</dt>
                    <dd class="text-right">{{ date(card.loan.end) }}</dd>
                  } @else {
                    <dt class="text-muted-foreground" i18n="@@myLoan.balance">Sold rămas</dt>
                    <dd class="num text-right font-medium">{{ lei(card.balance) }}</dd>
                  }
                </dl>
              </div>
            }
          </div>

          <!-- Balance over time -->
          <section class="card mt-10" aria-labelledby="balance-title">
            <div class="card-header">
              <h2 id="balance-title" class="card-title" i18n="@@myLoan.balanceTitle">Cum a scăzut soldul</h2>
              <p class="card-description" i18n="@@myLoan.balanceDescription">Fiecare treaptă este o rambursare anticipată. Linia punctată arată restul creditului doar cu ratele lunare.</p>
            </div>
            <div class="card-content">
              <div class="flex flex-wrap gap-x-5 gap-y-1 pb-4 text-sm">
                @for (loan of v.data.loans; track loan.id) {
                  <span class="flex items-center gap-2">
                    <span class="swatch-line" [style.border-color]="'var(--loan-' + loan.id + ')'"></span>{{ name(loan) }}
                  </span>
                }
                <span class="flex items-center gap-2">
                  <span class="swatch-line border-dashed border-muted-foreground"></span>
                  <ng-container i18n="@@myLoan.projection">Doar cu ratele lunare</ng-container>
                </span>
              </div>
              <div class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs text-muted-foreground">
                <div class="relative h-56 w-12 sm:h-72">
                  @for (tick of balanceTicks(); track tick.at) {
                    <span class="num absolute right-0 -translate-y-1/2 whitespace-nowrap" [style.top.%]="tick.at">{{ tick.label }}</span>
                  }
                </div>
                <div class="relative h-56 sm:h-72" (pointermove)="hover($event, 'balance')" (pointerleave)="hoverAt.set(null)">
                  <svg class="absolute inset-0 size-full overflow-visible" [attr.viewBox]="viewBox" preserveAspectRatio="none"
                       role="img" [attr.aria-label]="balanceLabel()">
                    @for (tick of balanceTicks(); track tick.at) {
                      <line x1="0" [attr.x2]="W" [attr.y1]="tick.at" [attr.y2]="tick.at" class="stroke-border" stroke-width="1" vector-effect="non-scaling-stroke" />
                    }
                    @if (goalX(); as gx) {
                      <line [attr.x1]="gx" [attr.x2]="gx" y1="0" [attr.y2]="H" class="stroke-muted-foreground" stroke-width="1"
                            stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
                    }
                    <polyline [attr.points]="projectionLine()" fill="none" class="stroke-muted-foreground" stroke-width="2"
                              stroke-dasharray="5 4" vector-effect="non-scaling-stroke" />
                    @for (line of balanceLines(); track line.id) {
                      <polyline [attr.points]="line.points" fill="none" [attr.stroke]="'var(--loan-' + line.id + ')'" stroke-width="2"
                                stroke-linejoin="round" vector-effect="non-scaling-stroke" />
                    }
                    @if (balanceTip(); as tip) {
                      <line [attr.x1]="tip.x" [attr.x2]="tip.x" y1="0" [attr.y2]="H" class="stroke-foreground/40" stroke-width="1" vector-effect="non-scaling-stroke" />
                    }
                  </svg>
                  @if (goalX(); as gx) {
                    <span class="absolute -top-5 -translate-x-1/2 whitespace-nowrap text-muted-foreground" [style.left.%]="gx / 10"
                          i18n="@@myLoan.goal">Țintă</span>
                  }
                  @for (dot of balanceTip()?.dots ?? []; track dot.id) {
                    <span class="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
                          [style.left.%]="dot.x / 10" [style.top.%]="dot.y" [style.background]="dot.color"></span>
                  }
                  @if (balanceTip(); as tip) {
                    <div class="tip top-2" [style.left]="tipLeft(tip.x)" [style.transform]="tipShift(tip.x)">
                      <p class="mb-1 font-medium">{{ date(tip.date) }}</p>
                      @for (row of tip.rows; track row.label) {
                        <p class="flex items-center gap-2">
                          <span class="swatch" [style.background]="row.color"></span>
                          <span class="text-muted-foreground">{{ row.label }}</span>
                          <span class="num ml-auto pl-3">{{ lei(row.value) }}</span>
                        </p>
                      }
                    </div>
                  }
                </div>
                <div></div>
                <div class="relative h-6">
                  @for (tick of yearTicks(); track tick.at) {
                    <span class="num absolute top-1.5 -translate-x-1/2" [class]="tick.minor ? 'hidden sm:inline' : ''"
                          [style.left.%]="tick.at / 10">{{ tick.label }}</span>
                  }
                </div>
              </div>
            </div>
          </section>

          <!-- Money paid each year -->
          <section class="card mt-6" aria-labelledby="years-title">
            <div class="card-header">
              <h2 id="years-title" class="card-title" i18n="@@myLoan.yearsTitle">Cât am plătit în fiecare an</h2>
              <p class="card-description" i18n="@@myLoan.yearsDescription">Refinanțarea nu apare: creditul nou a plătit creditul vechi.</p>
            </div>
            <div class="card-content">
              <div class="flex flex-wrap gap-x-5 gap-y-1 pb-4 text-sm">
                @for (part of parts; track part) {
                  <span class="flex items-center gap-2"><span class="swatch" [style.background]="'var(--part-' + part + ')'"></span>{{ partLabel[part] }}</span>
                }
              </div>
              <div class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs text-muted-foreground">
                <div class="relative h-56 w-12 sm:h-64">
                  @for (tick of yearAxis(); track tick.at) {
                    <span class="num absolute right-0 -translate-y-1/2 whitespace-nowrap" [style.top.%]="tick.at">{{ tick.label }}</span>
                  }
                </div>
                <div class="relative h-56 sm:h-64">
                  @for (tick of yearAxis(); track tick.at) {
                    <div class="absolute inset-x-0 border-t" [style.top.%]="tick.at"></div>
                  }
                  <div class="absolute inset-0 flex items-end gap-2 sm:gap-4">
                    @for (year of v.years; track year.year) {
                      <div class="relative flex h-full flex-1 flex-col justify-end outline-none"
                           tabindex="0" [attr.aria-label]="year.year + ': ' + lei(year.total)"
                           (pointerenter)="hoverYear.set(year.year)" (pointerleave)="hoverYear.set(null)"
                           (focus)="hoverYear.set(year.year)" (blur)="hoverYear.set(null)">
                        <div class="mx-auto flex w-full max-w-14 flex-col-reverse gap-[2px]" [style.height.%]="year.total / yearMax() * 100">
                          @for (part of parts; track part) {
                            @if (year[part] > 0) {
                              <div class="w-full last:rounded-t-[4px]"
                                   [style.flex-grow]="year[part]" [style.background]="'var(--part-' + part + ')'"
                                   [style.opacity]="hoverYear() && hoverYear() !== year.year ? 0.45 : 1"></div>
                            }
                          }
                        </div>
                        @if (hoverYear() === year.year) {
                          <div class="tip bottom-full mb-2" [style.left.%]="50" style="transform: translateX(-50%)">
                            <p class="mb-1 font-medium">{{ year.year }}</p>
                            @for (part of parts; track part) {
                              @if (year[part] > 0) {
                                <p class="flex items-center gap-2">
                                  <span class="swatch" [style.background]="'var(--part-' + part + ')'"></span>
                                  <span class="text-muted-foreground">{{ partLabel[part] }}</span>
                                  <span class="num ml-auto pl-3">{{ lei(year[part]) }}</span>
                                </p>
                              }
                            }
                            <p class="mt-1 flex border-t pt-1 font-medium">
                              <span i18n="@@myLoan.total">Total</span><span class="num ml-auto pl-3">{{ lei(year.total) }}</span>
                            </p>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
                <div></div>
                <div class="flex gap-2 pt-1.5 sm:gap-4">
                  @for (year of v.years; track year.year) {
                    <span class="num flex-1 text-center">{{ year.year }}</span>
                  }
                </div>
              </div>

              <div class="mt-6 overflow-x-auto">
                <table class="w-full text-sm">
                  <thead class="text-left text-muted-foreground">
                    <tr class="border-b">
                      <th class="py-2 pr-4 font-medium" i18n="@@myLoan.year">An</th>
                      @for (part of parts; track part) {
                        <th class="py-2 pl-4 text-right font-medium">{{ partLabel[part] }}</th>
                      }
                      <th class="py-2 pl-4 text-right font-medium" i18n="@@myLoan.total">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (year of v.years; track year.year) {
                      <tr class="border-b last:border-0">
                        <td class="num py-2 pr-4">{{ year.year }}</td>
                        @for (part of parts; track part) {
                          <td class="num py-2 pl-4 text-right">{{ lei(year[part]) }}</td>
                        }
                        <td class="num py-2 pl-4 text-right font-medium">{{ lei(year.total) }}</td>
                      </tr>
                    }
                  </tbody>
                  <tfoot>
                    <tr class="border-t font-medium">
                      <td class="py-2 pr-4" i18n="@@myLoan.total">Total</td>
                      <td class="num py-2 pl-4 text-right">{{ lei(v.summary.principal) }}</td>
                      <td class="num py-2 pl-4 text-right">{{ lei(v.summary.prepayment) }}</td>
                      <td class="num py-2 pl-4 text-right">{{ lei(v.summary.interest) }}</td>
                      <td class="num py-2 pl-4 text-right">{{ lei(v.summary.insurance) }}</td>
                      <td class="num py-2 pl-4 text-right">{{ lei(v.summary.paid) }}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </section>

          <!-- Interest rate over time -->
          <section class="card mt-6" aria-labelledby="rate-title">
            <div class="card-header">
              <h2 id="rate-title" class="card-title" i18n="@@myLoan.rateTitle">Dobânda anuală</h2>
              <p class="card-description" i18n="@@myLoan.rateDescription">Dobânda variabilă a urmat IRCC cu marjă fixă; partea punctată este o estimare după perioada fixă.</p>
            </div>
            <div class="card-content">
              <div class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs text-muted-foreground">
                <div class="relative h-40 w-12 sm:h-48">
                  @for (tick of rateTicks(); track tick.at) {
                    <span class="num absolute right-0 -translate-y-1/2 whitespace-nowrap" [style.top.%]="tick.at">{{ tick.label }}</span>
                  }
                </div>
                <div class="relative h-40 sm:h-48" (pointermove)="hover($event, 'rate')" (pointerleave)="hoverAt.set(null)">
                  <svg class="absolute inset-0 size-full overflow-visible" [attr.viewBox]="viewBox" preserveAspectRatio="none"
                       role="img" i18n-aria-label="@@myLoan.rateTitle" aria-label="Dobânda anuală">
                    @for (tick of rateTicks(); track tick.at) {
                      <line x1="0" [attr.x2]="W" [attr.y1]="tick.at" [attr.y2]="tick.at" class="stroke-border" stroke-width="1" vector-effect="non-scaling-stroke" />
                    }
                    @for (line of rateLines(); track line.key) {
                      <polyline [attr.points]="line.points" fill="none" [attr.stroke]="'var(--loan-' + line.id + ')'" stroke-width="2"
                                [attr.stroke-dasharray]="line.projected ? '5 4' : null" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
                    }
                    @if (rateTip(); as tip) {
                      <line [attr.x1]="tip.x" [attr.x2]="tip.x" y1="0" [attr.y2]="H" class="stroke-foreground/40" stroke-width="1" vector-effect="non-scaling-stroke" />
                    }
                  </svg>
                  @if (rateTip(); as tip) {
                    <div class="tip top-2" [style.left]="tipLeft(tip.x)" [style.transform]="tipShift(tip.x)">
                      <p class="mb-1 font-medium">{{ date(tip.date) }}</p>
                      @for (row of tip.rows; track row.label) {
                        <p class="flex items-center gap-2">
                          <span class="swatch" [style.background]="row.color"></span>
                          <span class="text-muted-foreground">{{ row.label }}</span>
                          <span class="num ml-auto pl-3">{{ row.value }}</span>
                        </p>
                      }
                    </div>
                  }
                </div>
                <div></div>
                <div class="relative h-6">
                  @for (tick of yearTicks(); track tick.at) {
                    <span class="num absolute top-1.5 -translate-x-1/2" [class]="tick.minor ? 'hidden sm:inline' : ''"
                          [style.left.%]="tick.at / 10">{{ tick.label }}</span>
                  }
                </div>
              </div>
            </div>
          </section>

          <p class="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <svg lucideCalendarCheck class="size-4"></svg>
            <span i18n="@@myLoan.asOf">Date până la {{ date(v.data.asOf) // i18n(ph="DATE") }}.</span>
          </p>
          @if (next()?.scheduled && service.data(); as booked) {
            <p class="mt-1 pl-6 text-xs text-muted-foreground" i18n="@@myLoan.scheduledNote">Ratele de după {{ date(booked.asOf) // i18n(ph="DATE") }} sunt luate din graficul de rambursare al băncii și considerate plătite la scadență.</p>
          }
        }
      }
      @case ('error') {
        <div class="card mx-auto max-w-md items-center gap-4 px-6 text-center">
          <svg lucideTriangleAlert class="size-8 text-amber-600 dark:text-amber-400"></svg>
          <p class="font-medium" i18n="@@myLoan.error">Datele nu au putut fi încărcate.</p>
          <button type="button" class="btn btn-outline" (click)="service.load()">
            <svg lucideRefreshCw></svg><span i18n="@@myLoan.retry">Încearcă din nou</span>
          </button>
        </div>
      }
      @case ('loading') {
        <p class="text-sm text-muted-foreground" role="status" i18n="@@myLoan.loading">Se încarcă…</p>
      }
      @default {
        <div class="card mx-auto max-w-md items-center gap-4 px-6 text-center">
          <svg lucideLock class="size-8 text-muted-foreground"></svg>
          <p class="font-medium" i18n="@@myLoan.signedOut">Pagina este privată.</p>
          <p class="text-sm text-muted-foreground" i18n="@@myLoan.signedOutHint">Conectează-te ca să vezi istoricul creditului.</p>
          <a class="btn btn-primary" [href]="loginUrl">
            <svg lucideLogIn></svg><span i18n="@@myLoan.login">Conectare</span>
          </a>
        </div>
      }
    }
  `
})
export class MyLoanPage {
  protected readonly service = inject(MyLoanService);
  private readonly locale = inject(LOCALE_ID);
  protected readonly loginUrl = MY_LOAN_LOGIN + inject(LanguageService).current.prefix;

  protected readonly W = W;
  protected readonly H = H;
  protected readonly viewBox = `0 0 ${W} ${H}`;
  protected readonly parts = PARTS;
  protected readonly partLabel: Record<Part, string> = {
    principal: $localize`:@@myLoan.principal:Rate (principal)`,
    prepayment: $localize`:@@myLoan.prepayment:Rambursare anticipată`,
    interest: $localize`:@@myLoan.interest:Dobândă`,
    insurance: $localize`:@@myLoan.insurance:Asigurare de viață`
  };
  protected readonly fixedLabel = $localize`:@@myLoan.fixed:fixă`;
  protected readonly variableLabel = $localize`:@@myLoan.variable:variabilă`;

  private readonly money = new Intl.NumberFormat(this.locale, { maximumFractionDigits: 0 });
  private readonly money2 = new Intl.NumberFormat(this.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  private readonly compact =new Intl.NumberFormat(this.locale, { notation: 'compact', maximumFractionDigits: 1 });
  private readonly share = new Intl.NumberFormat(this.locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  protected readonly progressAria = $localize`:@@myLoan.progressAria:Cât din credit am rambursat`;
  private readonly percent = new Intl.NumberFormat(this.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  private readonly dateFormat = new Intl.DateTimeFormat(this.locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  private readonly monthFormat = new Intl.DateTimeFormat(this.locale, { month: 'short', year: 'numeric', timeZone: 'UTC' });

  /** Pointer position over a line chart, as a share of its width. */
  protected readonly hoverAt = signal<{ chart: 'balance' | 'rate'; share: number } | null>(null);
  protected readonly hoverYear = signal<string | null>(null);

  /** Asks the server for the data on opening: it comes if the single sign-on session is alive, otherwise the sign-in card shows. */
  constructor() {
    if (this.service.status() !== 'ready') void this.service.load();
  }

  private readonly loanStore = inject(LoanStore);
  private readonly router = inject(Router);
  private readonly today = inject(MY_LOAN_TODAY)();
  private readonly weekday = new Intl.DateTimeFormat(this.locale, { weekday: 'long', timeZone: 'UTC' });

  /** The history as of today: the bank's schedule rows up to today count as paid. */
  protected readonly data = computed(() => {
    const data = this.service.data();
    return data ? followSchedule(data, this.today) : null;
  });

  /**
   * The next regular payment: the bank takes it from the account on the due date of its schedule, the 11th, or the
   * next working day when the 11th is a weekend or a public holiday.
   */
  protected readonly next = computed(() => {
    const data = this.data();
    const row = data && nextScheduled(data);
    if (!data || !row) return null;
    const days = daysBetween(this.today, row.d);
    return {
      row,
      days,
      when: days === 0 ? $localize`:@@myLoan.today:azi` : days === 1 ? $localize`:@@myLoan.tomorrow:mâine`
        : $localize`:@@myLoan.inDays:peste ${days}:DAYS: zile`,
      weekday: this.weekday.format(time(row.d)),
      total: row.principal + row.interest + row.insurance,
      scheduled: hasScheduledPayments(data)
    };
  });

  /**
   * Opens the repayment page with the loan as it stands today: the balance, the payments left, the fixed rate until
   * it ends and the expected variable rate after it, decreasing payments, and the insurance as a share of the balance.
   */
  protected simulate(): void {
    const data = this.data();
    const row = data && nextScheduled(data);
    if (!data?.schedule || !row) return;
    const loanId = data.schedule.loan;
    const balance = loanBalance(data, loanId);
    const rows = data.schedule.rows;
    const rates = data.rates.filter(r => r.loan === loanId);
    const current = rates.find(r => r.from <= row.d && row.d < r.to) ?? rates.at(-1);
    const later = rates.find(r => current && r.from >= current.to);
    const fixedMonths = later ? rows.filter(r => r.d < later.from).length : 0;
    this.loanStore.loan.set({
      amount: Math.round(balance * 100) / 100,
      months: rows.length,
      rate: current?.rate ?? 0,
      variable: !!later && fixedMonths > 0 && fixedMonths < rows.length,
      fixedMonths: fixedMonths || 1,
      variableRate: later?.rate ?? current?.rate ?? 0,
      insurance: row.insurance > 0,
      insuranceRate: Math.round(row.insurance / balance * 100 * 10000) / 10000,
      startMonth: row.d.slice(0, 7)
    });
    this.loanStore.repayment.set({ type: 'linear', effect: 'period', items: [newRepayment({ amount: 10000, afterMonth: 1 })] });
    void this.router.navigateByUrl('/repayment');
  }

  protected readonly view = computed(() => {
    const data = this.data();
    if (!data) return null;
    return {
      data,
      summary: summarize(data),
      years: yearlyTotals(data),
      firstYear: data.loans[0]?.start.slice(0, 4) ?? '',
      cards: data.loans.map(loan => ({
        loan,
        name: this.name(loan),
        period: `${this.monthFormat.format(time(loan.start))} – ${loan.end ? this.monthFormat.format(time(loan.end)) : $localize`:@@myLoan.now:prezent`}`,
        rate: this.rateRange(data, loan.id),
        prepayments: loanPrepayments(data, loan.id),
        balance: loanBalance(data, loan.id)
      }))
    };
  });

  /**
   * Share of the first loan paid back so far: the balance left against the amount first borrowed. Refinancing moved
   * the debt without paying it, so the first amount is the right base for the whole journey.
   */
  protected readonly progress = computed(() => {
    const s = this.view()?.summary;
    if (!s || !(s.firstAmount > 0)) return null;
    const left = Math.max(0, s.balance);
    const paid = Math.max(0, s.firstAmount - left);
    const share = Math.min(100, paid / s.firstAmount * 100);
    // The value sits under the marker, kept inside the bar near either end.
    const labelShift = share < 8 ? 'translateX(0)' : share > 92 ? 'translateX(-100%)' : 'translateX(-50%)';
    return { paid, left, share, round: Math.round(share), label: this.share.format(share / 100), labelShift };
  });

  /** Time span of the line charts: the first loan to the end of the projection or the goal, whichever is later. */
  private readonly span = computed(() => {
    const data = this.data();
    if (!data) return { from: 0, to: 1 };
    const ends = [data.asOf, data.goal, data.projection?.at(-1)?.d, ...data.rates.map(r => r.to)].filter((d): d is string => !!d);
    return { from: time(data.loans[0]?.start ?? data.asOf), to: Math.max(...ends.map(time)) };
  });

  private x(d: string | number): number {
    const { from, to } = this.span();
    const t = typeof d === 'number' ? d : time(d);
    return (t - from) / (to - from || 1) * W;
  }

  protected readonly yearTicks = computed<Tick[]>(() => {
    const { from, to } = this.span();
    const ticks: Tick[] = [];
    const first = new Date(from).getUTCFullYear() + 1;
    const last = new Date(to).getUTCFullYear();
    for (let year = first; year <= last; year++) {
      ticks.push({ at: this.x(Date.UTC(year, 0, 1)), label: String(year), minor: (year - first) % 2 === 1 });
    }
    return ticks;
  });

  protected readonly goalX = computed(() => {
    const goal = this.data()?.goal;
    return goal ? this.x(goal) : null;
  });

  // ---- Balance ----

  private readonly balanceMax = computed(() => {
    const data = this.data();
    const max = Math.max(0, ...(data?.loans.map(l => l.amount) ?? []));
    const step = niceStep(max, 5);
    return { top: Math.ceil(max / step) * step || 1, step };
  });

  private by(balance: number): number {
    return H - Math.max(0, balance) / this.balanceMax().top * H;
  }

  protected readonly balanceTicks = computed<Tick[]>(() => {
    const { top, step } = this.balanceMax();
    const ticks: Tick[] = [];
    for (let v = 0; v <= top + 0.5; v += step) ticks.push({ at: this.by(v), label: this.compact.format(v) });
    return ticks;
  });

  /** A step line per loan: flat between events, straight down at each one. */
  protected readonly balanceLines = computed(() => {
    const data = this.data();
    if (!data) return [];
    return data.loans.map(loan => {
      const points: string[] = [this.point(loan.start, loan.amount)];
      let bal = loan.amount;
      for (const e of data.events) {
        if (e.loan !== loan.id) continue;
        // Refinancing moves the debt to the next loan, so the line ends there instead of dropping to zero.
        if (e.kind === 'close') {
          points.push(this.point(e.d, bal));
          break;
        }
        points.push(this.point(e.d, bal), this.point(e.d, e.bal));
        bal = e.bal;
      }
      return { id: loan.id, points: points.join(' ') };
    });
  });

  protected readonly projectionLine = computed(() => {
    const data = this.data();
    const open = data?.loans.find(l => !l.end);
    if (!data || !open || !data.projection?.length) return '';
    let bal = loanBalance(data, open.id);
    const points = [this.point(data.asOf, bal)];
    for (const p of data.projection) {
      points.push(this.point(p.d, bal), this.point(p.d, p.bal));
      bal = p.bal;
    }
    return points.join(' ');
  });

  private point(d: string, balance: number): string {
    return `${this.x(d).toFixed(2)},${this.by(balance).toFixed(2)}`;
  }

  protected readonly balanceLabel = computed(() => {
    const s = this.view()?.summary;
    return s ? $localize`:@@myLoan.balanceAria:Soldul creditului din ${this.lei(s.firstAmount)}:AMOUNT: până la ${this.lei(s.balance)}:BALANCE:.` : '';
  });

  protected readonly balanceTip = computed(() => {
    const hover = this.hoverAt();
    const data = this.data();
    if (!hover || hover.chart !== 'balance' || !data) return null;
    const { from, to } = this.span();
    const d = iso(from + hover.share * (to - from));
    const rows: { label: string; value: number; color: string }[] = [];
    const dots: { id: number; x: number; y: number; color: string }[] = [];
    for (const loan of data.loans) {
      if (d < loan.start || (loan.end && d > loan.end)) continue;
      const last = lastBefore(data.events, loan.id, d);
      let value = last?.bal ?? loan.amount;
      let label = this.name(loan);
      if (!loan.end && d > data.asOf) {
        const p = data.projection?.filter(q => q.d <= d).at(-1);
        if (p) value = p.bal;
        label += ` (${$localize`:@@myLoan.estimate:estimat`})`;
      }
      const color = `var(--loan-${loan.id})`;
      rows.push({ label, value, color });
      dots.push({ id: loan.id, x: hover.share * W, y: this.by(value), color });
    }
    return rows.length ? { x: hover.share * W, date: d, rows, dots } : null;
  });

  // ---- Years ----

  protected readonly yearMax = computed(() => {
    const years = this.view()?.years ?? [];
    const max = Math.max(0, ...years.map(y => y.total));
    const step = niceStep(max, 4);
    return Math.ceil(max / step) * step || 1;
  });

  protected readonly yearAxis = computed<Tick[]>(() => {
    const top = this.yearMax();
    const step = niceStep(top, 4);
    const ticks: Tick[] = [];
    for (let v = 0; v <= top + 0.5; v += step) ticks.push({ at: 100 - v / top * 100, label: this.compact.format(v) });
    return ticks;
  });

  // ---- Rates ----

  private readonly rateTop = computed(() => {
    const max = Math.max(0, ...(this.data()?.rates.map(r => r.rate) ?? []));
    return Math.ceil(max / 2) * 2 || 2;
  });

  private ry(rate: number): number {
    return H - rate / this.rateTop() * H;
  }

  protected readonly rateTicks = computed<Tick[]>(() => {
    const top = this.rateTop();
    const ticks: Tick[] = [];
    for (let v = 0; v <= top; v += 2) ticks.push({ at: this.ry(v), label: `${v}%` });
    return ticks;
  });

  /** One line per loan, and a separate dashed one where the rate is only an estimate. */
  protected readonly rateLines = computed(() => {
    const data = this.data();
    if (!data) return [];
    const lines: { key: string; id: number; projected: boolean; points: string }[] = [];
    for (const loan of data.loans) {
      for (const projected of [false, true]) {
        const periods = data.rates.filter(r => r.loan === loan.id && !!r.projected === projected);
        if (!periods.length) continue;
        const points: string[] = [];
        if (projected) {
          const before = data.rates.filter(r => r.loan === loan.id && !r.projected).at(-1);
          if (before) points.push(`${this.x(before.to).toFixed(2)},${this.ry(before.rate).toFixed(2)}`);
        }
        for (const r of periods) {
          points.push(`${this.x(r.from).toFixed(2)},${this.ry(r.rate).toFixed(2)}`, `${this.x(r.to).toFixed(2)},${this.ry(r.rate).toFixed(2)}`);
        }
        lines.push({ key: `${loan.id}-${projected}`, id: loan.id, projected, points: points.join(' ') });
      }
    }
    return lines;
  });

  protected readonly rateTip = computed(() => {
    const hover = this.hoverAt();
    const data = this.data();
    if (!hover || hover.chart !== 'rate' || !data) return null;
    const { from, to } = this.span();
    const d = iso(from + hover.share * (to - from));
    const rows = data.rates
      .filter(r => r.from <= d && d < r.to)
      .map(r => {
        const loan = data.loans.find(l => l.id === r.loan);
        let value = `${this.percent.format(r.rate)}%`;
        if (r.index !== undefined && r.margin !== undefined) {
          value += ` (${this.percent.format(r.index)} + ${this.percent.format(r.margin)})`;
        }
        if (r.projected) value += ` · ${$localize`:@@myLoan.estimate:estimat`}`;
        return { label: loan ? this.name(loan) : '', value, color: `var(--loan-${r.loan})` };
      });
    return rows.length ? { x: hover.share * W, date: d, rows } : null;
  });

  // ---- Helpers ----

  protected hover(event: PointerEvent, chart: 'balance' | 'rate'): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / (box.width || 1)));
    this.hoverAt.set({ chart, share });
  }

  /** The tooltip sits to the right of the pointer, or to its left in the right half of the chart. */
  protected tipLeft(x: number): string {
    return `${x / 10}%`;
  }

  protected tipShift(x: number): string {
    return x > W / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)';
  }

  protected lei(value: number): string {
    return `${this.money.format(value)} lei`;
  }

  /** With bani, for a single payment. */
  protected lei2(value: number): string {
    return `${this.money2.format(value)} lei`;
  }

  protected date(d: string): string {
    return this.dateFormat.format(time(d));
  }

  protected name(loan: MyLoanLoan): string {
    return `${loan.bank} · ${loan.start.slice(0, 4)}`;
  }

  private rateRange(data: MyLoanData, loan: number): string {
    const rates = data.rates.filter(r => r.loan === loan && !r.projected).map(r => r.rate);
    if (!rates.length) return '–';
    const min = Math.min(...rates);
    const max = Math.max(...rates);
    return min === max ? `${this.percent.format(min)}%` : `${this.percent.format(min)}–${this.percent.format(max)}%`;
  }
}

/** The loan's last event on or before day `d`. */
function lastBefore(events: MyLoanEvent[], loan: number, d: string): MyLoanEvent | undefined {
  let found: MyLoanEvent | undefined;
  for (const e of events) {
    if (e.loan === loan && e.d <= d) found = e;
  }
  return found;
}

