import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { CookieService } from '@core/services/cookie.service';

const DISMISSED = 'cookie-consent-dismissed';

/** Asks once whether the loan details may be remembered in a cookie. */
@Component({
  selector: 'app-cookie-consent',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <div role="region" i18n-aria-label="@@cookies.label" aria-label="Cookie-uri"
           class="fixed inset-x-4 bottom-4 z-50 grid gap-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg sm:left-auto sm:max-w-sm">
        <p class="text-sm" i18n="@@cookies.text">Putem păstra datele creditului într-un cookie, ca să le regăsești la următoarea vizită. Nu folosim cookie-uri de urmărire.</p>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost btn-sm" (click)="dismiss()" i18n="@@cookies.later">Nu acum</button>
          <button type="button" class="btn btn-primary btn-sm" (click)="accept()" i18n="@@cookies.accept">Accept</button>
        </div>
      </div>
    }
  `
})
export class CookieConsentComponent {
  private readonly cookies = inject(CookieService);
  // Never part of the prerendered HTML: only the browser knows whether the visitor already answered.
  protected readonly visible = signal(
    isPlatformBrowser(inject(PLATFORM_ID)) && !this.cookies.hasConsent() && !this.dismissedThisSession()
  );

  protected accept(): void {
    this.cookies.giveConsent();
    this.visible.set(false);
  }

  protected dismiss(): void {
    try { sessionStorage.setItem(DISMISSED, 'true'); } catch { /* ignore */ }
    this.visible.set(false);
  }

  private dismissedThisSession(): boolean {
    try { return sessionStorage.getItem(DISMISSED) === 'true'; } catch { return false; }
  }
}
