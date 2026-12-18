import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from '@app/layout/header.component';
import { CookieConsentComponent } from '@app/layout/cookie-consent.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HeaderComponent, CookieConsentComponent],
  template: `
    <div class="flex min-h-svh flex-col">
      <app-header />
      <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 md:py-10">
        <router-outlet />
      </main>
      <footer class="border-t">
        <!-- The shared HunorLab footer: the wordmark, links, then this site's own note. -->
        <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <a href="https://hunorlab.com" class="font-display font-bold text-foreground">Hunor<span class="font-medium text-brand-text">Lab</span></a>
          <a href="https://hunorlab.com" class="hover:text-foreground">hunorlab.com</a>
          <a href="https://github.com/kecsetihunor/LoanSimulator" class="hover:text-foreground" target="_blank" rel="noopener">GitHub</a>
          <p class="sm:ml-auto" i18n="@@footer.note">Rezultate orientative, calculate în browserul tău.</p>
        </div>
      </footer>
      <app-cookie-consent />
    </div>
  `
})
export class AppComponent {}
