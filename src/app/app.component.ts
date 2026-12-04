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
        <div class="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:justify-between sm:px-6">
          <p i18n="@@footer.note">Rezultate orientative, calculate în browserul tău.</p>
          <p>© 2025 Hunor Kecseti · <a class="underline underline-offset-4 hover:text-foreground" href="https://github.com/kecsetihunor/LoanSimulator" target="_blank" rel="noopener">GitHub</a></p>
        </div>
      </footer>
      <app-cookie-consent />
    </div>
  `
})
export class AppComponent {}
