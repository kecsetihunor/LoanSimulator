import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { CdkMenu, CdkMenuItem, CdkMenuItemRadio, CdkMenuTrigger } from '@angular/cdk/menu';
import { A11yModule } from '@angular/cdk/a11y';
import { filter, map } from 'rxjs';
import {
  LucideCheck, LucideChevronDown, LucideLandmark, LucideLanguages, LucideLock, LucideMenu, LucideMonitor, LucideMoon, LucideSun, LucideX
} from '@lucide/angular';
import { LanguageService } from '@core/settings/language.service';
import { ThemeMode, ThemeService } from '@core/settings/theme.service';
import { CurrencyService } from '@core/services/currency.service';

interface NavLink {
  path: string;
  label: string;
  /** Only for the owner: shown with a padlock. */
  locked?: boolean;
}

/** Sticky top bar: pages on the left, currency, language and theme on the right; a slide-in menu on phones. */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, CdkMenu, CdkMenuItem, CdkMenuItemRadio, CdkMenuTrigger, A11yModule,
    LucideCheck, LucideChevronDown, LucideLandmark, LucideLanguages, LucideLock, LucideMenu, LucideMonitor, LucideMoon, LucideSun, LucideX],
  host: { '(document:keydown.escape)': 'sheetOpen.set(false)' },
  template: `
    <header class="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div class="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <button type="button" class="btn btn-ghost btn-icon -ml-2 md:hidden" (click)="sheetOpen.set(true)"
                i18n-aria-label="@@header.openMenu" aria-label="Deschide meniul" [attr.aria-expanded]="sheetOpen()">
          <svg lucideMenu class="size-5"></svg>
        </button>

        <a routerLink="/" class="mr-4 flex items-center gap-2 font-semibold">
          <span class="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <svg lucideLandmark class="size-4"></svg>
          </span>
          <span i18n="@@app.name">Simulator credite</span>
        </a>

        <nav class="hidden items-center gap-1 md:flex" i18n-aria-label="@@header.nav" aria-label="Pagini">
          @for (link of links; track link.path) {
            <a [routerLink]="link.path" routerLinkActive="!text-foreground bg-accent" ariaCurrentWhenActive="page"
               class="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
              {{ link.label }}
              @if (link.locked) {
                <svg lucideLock class="ml-1 inline size-3.5 align-[-0.1em]" aria-hidden="true"></svg>
                <span class="sr-only" i18n="@@nav.private">(privat)</span>
              }
            </a>
          }
        </nav>

        <div class="ml-auto hidden items-center gap-1 md:flex">
          <button type="button" class="btn btn-ghost btn-sm" [cdkMenuTriggerFor]="currencyMenu"
                  i18n-aria-label="@@header.currency" aria-label="Monedă">
            <span class="num">{{ currency.selected().code }}</span>
            <svg lucideChevronDown class="text-muted-foreground"></svg>
          </button>
          <button type="button" class="btn btn-ghost btn-sm" [cdkMenuTriggerFor]="languageMenu"
                  i18n-aria-label="@@header.language" aria-label="Limbă">
            <svg lucideLanguages></svg>
            <span>{{ language.current.short }}</span>
            <svg lucideChevronDown class="text-muted-foreground"></svg>
          </button>
          <button type="button" class="btn btn-ghost btn-icon" [cdkMenuTriggerFor]="themeMenu"
                  i18n-aria-label="@@header.theme" aria-label="Temă">
            <svg lucideSun class="size-[1.15rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90"></svg>
            <svg lucideMoon class="absolute size-[1.15rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0"></svg>
          </button>
        </div>
      </div>
    </header>

    <ng-template #currencyMenu>
      <div cdkMenu class="menu mt-1">
        <p class="menu-label" i18n="@@header.currency">Monedă</p>
        @for (c of currency.all; track c.code) {
          <button cdkMenuItemRadio class="menu-item" [cdkMenuItemChecked]="c.code === currency.selected().code"
                  (cdkMenuItemTriggered)="currency.selected.set(c)">
            <span class="num w-9">{{ c.code }}</span>
            <span class="text-muted-foreground">{{ c.symbol }}</span>
            @if (c.code === currency.selected().code) { <svg lucideCheck class="ml-auto"></svg> }
          </button>
        }
      </div>
    </ng-template>

    <ng-template #languageMenu>
      <div cdkMenu class="menu mt-1">
        <p class="menu-label" i18n="@@header.language">Limbă</p>
        @for (l of language.all; track l.code) {
          <a cdkMenuItem class="menu-item" [href]="language.urlFor(l, url())" [attr.lang]="l.code" [attr.hreflang]="l.code">
            <span class="w-6 text-xs font-medium text-muted-foreground">{{ l.short }}</span>
            <span>{{ l.name }}</span>
            @if (l.code === language.current.code) { <svg lucideCheck class="ml-auto"></svg> }
          </a>
        }
      </div>
    </ng-template>

    <ng-template #themeMenu>
      <div cdkMenu class="menu mt-1">
        @for (t of themes; track t.mode) {
          <button cdkMenuItemRadio class="menu-item" [cdkMenuItemChecked]="t.mode === theme.mode()"
                  (cdkMenuItemTriggered)="theme.mode.set(t.mode)">
            @switch (t.mode) {
              @case ('light') { <svg lucideSun></svg> }
              @case ('dark') { <svg lucideMoon></svg> }
              @default { <svg lucideMonitor></svg> }
            }
            <span>{{ t.label }}</span>
            @if (t.mode === theme.mode()) { <svg lucideCheck class="ml-auto"></svg> }
          </button>
        }
      </div>
    </ng-template>

    @if (sheetOpen()) {
      <div class="fixed inset-0 z-50 md:hidden">
        <div class="absolute inset-0 bg-black/50" (click)="sheetOpen.set(false)" aria-hidden="true"></div>
        <aside class="absolute inset-y-0 left-0 flex w-[85%] max-w-xs flex-col gap-6 overflow-y-auto border-r bg-background p-6 shadow-lg"
               role="dialog" aria-modal="true" i18n-aria-label="@@header.menu" aria-label="Meniu"
               cdkTrapFocus [cdkTrapFocusAutoCapture]="true">
          <div class="flex items-center justify-between">
            <span class="font-semibold" i18n="@@app.name">Simulator credite</span>
            <button type="button" class="btn btn-ghost btn-icon -mr-2" (click)="sheetOpen.set(false)"
                    i18n-aria-label="@@header.closeMenu" aria-label="Închide meniul">
              <svg lucideX class="size-5"></svg>
            </button>
          </div>

          <nav class="grid gap-1" i18n-aria-label="@@header.nav" aria-label="Pagini">
            @for (link of links; track link.path) {
              <a [routerLink]="link.path" routerLinkActive="bg-accent text-foreground" ariaCurrentWhenActive="page"
                 class="rounded-md px-3 py-2.5 text-base font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
                {{ link.label }}
                @if (link.locked) {
                  <svg lucideLock class="ml-1 inline size-4 align-[-0.1em]" aria-hidden="true"></svg>
                  <span class="sr-only" i18n="@@nav.private">(privat)</span>
                }
              </a>
            }
          </nav>

          <div class="grid gap-2">
            <p class="text-xs font-medium text-muted-foreground" i18n="@@header.language">Limbă</p>
            <div class="grid grid-cols-2 gap-2">
              @for (l of language.all; track l.code) {
                <a class="btn" [class]="l.code === language.current.code ? 'btn-primary' : 'btn-outline'"
                   [href]="language.urlFor(l, url())" [attr.lang]="l.code" [attr.aria-current]="l.code === language.current.code || null">
                  {{ l.name }}
                </a>
              }
            </div>
          </div>

          <div class="grid gap-2">
            <p class="text-xs font-medium text-muted-foreground" i18n="@@header.currency">Monedă</p>
            <div class="grid grid-cols-4 gap-2">
              @for (c of currency.all; track c.code) {
                <button type="button" class="btn btn-sm px-0" [class]="c.code === currency.selected().code ? 'btn-primary' : 'btn-outline'"
                        [attr.aria-pressed]="c.code === currency.selected().code" (click)="currency.selected.set(c)">
                  {{ c.code }}
                </button>
              }
            </div>
          </div>

          <div class="grid gap-2">
            <p class="text-xs font-medium text-muted-foreground" i18n="@@header.theme">Temă</p>
            <div class="grid grid-cols-3 gap-2">
              @for (t of themes; track t.mode) {
                <button type="button" class="btn btn-sm px-0" [class]="t.mode === theme.mode() ? 'btn-primary' : 'btn-outline'"
                        [attr.aria-pressed]="t.mode === theme.mode()" (click)="theme.mode.set(t.mode)">
                  {{ t.label }}
                </button>
              }
            </div>
          </div>
        </aside>
      </div>
    }
  `
})
export class HeaderComponent {
  protected readonly language = inject(LanguageService);
  protected readonly theme = inject(ThemeService);
  protected readonly currency = inject(CurrencyService);
  private readonly router = inject(Router);

  protected readonly sheetOpen = signal(false);
  protected readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => {
        this.sheetOpen.set(false);
        return e.urlAfterRedirects;
      })),
    { initialValue: this.router.url });

  protected readonly links: NavLink[] = [
    { path: '/calculator', label: $localize`:@@nav.calculator:Calculator` },
    { path: '/repayment', label: $localize`:@@nav.repayment:Rambursare anticipată` },
    { path: '/offers', label: $localize`:@@nav.offers:Compară oferte` },
    { path: '/my-loan', label: $localize`:@@nav.myLoan:Creditul meu`, locked: true },
    { path: '/about', label: $localize`:@@nav.about:Despre` }
  ];

  protected readonly themes: { mode: ThemeMode; label: string }[] = [
    { mode: 'light', label: $localize`:@@theme.light:Luminoasă` },
    { mode: 'dark', label: $localize`:@@theme.dark:Întunecată` },
    { mode: 'system', label: $localize`:@@theme.system:Sistem` }
  ];
}
