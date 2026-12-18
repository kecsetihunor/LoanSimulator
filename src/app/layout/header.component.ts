import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { CdkMenu, CdkMenuTrigger } from '@angular/cdk/menu';
import { A11yModule } from '@angular/cdk/a11y';
import { filter, map } from 'rxjs';
import { LucideMenu, LucideMonitor, LucideMoon, LucideSettings2, LucideSun, LucideX } from '@lucide/angular';
import { LanguageService } from '@core/settings/language.service';
import { ThemeMode, ThemeService } from '@core/settings/theme.service';
import { CurrencyService } from '@core/services/currency.service';

interface NavLink {
  path: string;
  label: string;
}

/** Sticky top bar in the shared HunorLab pattern: the lockup and the pages on the left, one settings button on the right
 * that opens currency, language and theme; on phones the pages, the language and the theme are also in a slide-in menu. */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, CdkMenu, CdkMenuTrigger, A11yModule,
    LucideMenu, LucideMonitor, LucideMoon, LucideSettings2, LucideSun, LucideX],
  host: { '(document:keydown.escape)': 'sheetOpen.set(false)' },
  template: `
    <header class="sticky top-0 z-40 w-full border-b bg-background">
      <div class="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <button type="button" class="btn btn-ghost btn-icon -ml-2 lg:hidden" (click)="sheetOpen.set(true)"
                i18n-aria-label="@@header.openMenu" aria-label="Deschide meniul" [attr.aria-expanded]="sheetOpen()">
          <svg lucideMenu class="size-5"></svg>
        </button>

        <!-- The shared HunorLab lockup: the app icon, the wordmark, then the product name after a hairline. -->
        <a routerLink="/" class="mr-2 flex min-w-0 items-center gap-2.5 xl:mr-4">
          <svg class="size-7 shrink-0" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0E1116"/><g transform="translate(6.4 5.2) scale(0.8)" fill="none" stroke="#F2A541" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 58 V30 L9 17"/><path d="M15.5 23.5 V9"/><path d="M22 30 V14"/><path d="M42 58 V30 L55 17"/><path d="M48.5 23.5 V9"/><path d="M42 30 V14"/><path d="M22 45 H42"/></g></svg>
          <span class="hidden font-display text-[17px] leading-none font-bold tracking-tight sm:inline">Hunor<span class="font-medium text-brand-text">Lab</span></span>
          <span class="truncate text-[15px] leading-5 font-medium sm:border-l sm:pl-2.5" i18n="@@app.name">Calculator de credit</span>
        </a>

        <nav class="hidden self-stretch lg:flex" i18n-aria-label="@@header.nav" aria-label="Pagini">
          @for (link of links; track link.path) {
            <a [routerLink]="link.path" routerLinkActive="!text-foreground !border-b-primary" ariaCurrentWhenActive="page"
               class="flex items-center border-y-2 border-transparent px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground xl:px-3">
              {{ link.label }}
            </a>
          }
        </nav>

        <!-- Currency, language and theme live in one panel, the same one the finance dashboard's account menu shows. -->
        <button type="button" class="btn btn-outline ml-auto shrink-0 gap-2 px-2.5" [cdkMenuTriggerFor]="settingsMenu"
                i18n-aria-label="@@header.settings" aria-label="Setări">
          <svg lucideSettings2 class="text-muted-foreground"></svg>
          <span class="num">{{ currency.selected().code }}</span>
          <span class="text-muted-foreground">{{ language.current.short }}</span>
        </button>
      </div>
    </header>

    <ng-template #settingsMenu>
      <div cdkMenu class="menu mt-1 grid w-80 gap-3 p-3 text-sm">
        <div class="grid gap-1.5">
          <span id="s-cur" class="text-muted-foreground" i18n="@@header.currency">Monedă</span>
          <div class="segmented flex w-full p-0.5" role="group" aria-labelledby="s-cur">
            @for (c of currency.all; track c.code) {
              <button type="button" class="segmented-item num px-2 py-1" [attr.aria-pressed]="c.code === currency.selected().code"
                      [title]="c.symbol" (click)="currency.selected.set(c)">{{ c.code }}</button>
            }
          </div>
        </div>
        <div class="grid gap-1.5">
          <span id="s-lang" class="text-muted-foreground" i18n="@@header.language">Limbă</span>
          <div class="segmented flex w-full p-0.5" role="group" aria-labelledby="s-lang">
            @for (l of language.all; track l.code) {
              <a class="segmented-item px-2 py-1" [href]="language.urlFor(l, url())" [attr.lang]="l.code" [attr.hreflang]="l.code"
                 [attr.aria-current]="l.code === language.current.code || null">{{ l.name }}</a>
            }
          </div>
        </div>
        <div class="grid gap-1.5">
          <span id="s-theme" class="text-muted-foreground" i18n="@@header.theme">Temă</span>
          <div class="segmented flex w-full p-0.5" role="group" aria-labelledby="s-theme">
            @for (t of themes; track t.mode) {
              <button type="button" class="segmented-item px-2 py-1" [attr.aria-pressed]="t.mode === theme.mode()" (click)="theme.mode.set(t.mode)">
                @switch (t.mode) {
                  @case ('light') { <svg lucideSun></svg> }
                  @case ('dark') { <svg lucideMoon></svg> }
                  @default { <svg lucideMonitor></svg> }
                }
                <span>{{ t.label }}</span>
              </button>
            }
          </div>
        </div>
      </div>
    </ng-template>

    @if (sheetOpen()) {
      <div class="fixed inset-0 z-50 lg:hidden">
        <div class="absolute inset-0 bg-black/50" (click)="sheetOpen.set(false)" aria-hidden="true"></div>
        <aside class="absolute inset-y-0 left-0 flex w-[85%] max-w-xs flex-col gap-6 overflow-y-auto border-r bg-background p-6"
               role="dialog" aria-modal="true" i18n-aria-label="@@header.menu" aria-label="Meniu"
               cdkTrapFocus [cdkTrapFocusAutoCapture]="true">
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-2.5">
              <svg class="size-7 shrink-0" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0E1116"/><g transform="translate(6.4 5.2) scale(0.8)" fill="none" stroke="#F2A541" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 58 V30 L9 17"/><path d="M15.5 23.5 V9"/><path d="M22 30 V14"/><path d="M42 58 V30 L55 17"/><path d="M48.5 23.5 V9"/><path d="M42 30 V14"/><path d="M22 45 H42"/></g></svg>
              <span class="text-[15px] font-medium" i18n="@@app.name">Calculator de credit</span>
            </span>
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
              </a>
            }
          </nav>

          <div class="grid gap-2">
            <p class="text-xs font-medium text-muted-foreground" i18n="@@header.language">Limbă</p>
            <div class="segmented flex w-full" role="group">
              @for (l of language.all; track l.code) {
                <a class="segmented-item" [href]="language.urlFor(l, url())" [attr.lang]="l.code" [attr.aria-current]="l.code === language.current.code || null">{{ l.name }}</a>
              }
            </div>
          </div>

          <div class="grid gap-2">
            <p class="text-xs font-medium text-muted-foreground" i18n="@@header.theme">Temă</p>
            <div class="segmented flex w-full" role="group">
              @for (t of themes; track t.mode) {
                <button type="button" class="segmented-item" [attr.aria-pressed]="t.mode === theme.mode()" (click)="theme.mode.set(t.mode)">{{ t.label }}</button>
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
    { path: '/refinance', label: $localize`:@@nav.refinance:Refinanțare` },
    { path: '/about', label: $localize`:@@nav.about:Despre` }
  ];

  protected readonly themes: { mode: ThemeMode; label: string }[] = [
    { mode: 'light', label: $localize`:@@theme.light:Luminoasă` },
    { mode: 'dark', label: $localize`:@@theme.dark:Întunecată` },
    { mode: 'system', label: $localize`:@@theme.system:Sistem` }
  ];
}
