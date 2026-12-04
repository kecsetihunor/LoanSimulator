import { Component, inject, ChangeDetectionStrategy } from '@angular/core';

import { CookieService } from '@core/services/cookie.service';

@Component({
  selector: 'app-cookie-consent',
  standalone: true,
  imports: [],
  templateUrl: './cookie-consent.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./cookie-consent.component.css']
})
export class CookieConsentComponent {
  private cookieService = inject(CookieService);
  private readonly sessionCookieName = 'cookie-consent-dismissed';
  showBanner = false;

  constructor() {
    this.showBanner = !this.cookieService.hasConsent();
  }

  acceptCookies(): void {
    this.cookieService.giveConsent();
    this.showBanner = false;
  }

  dismissForSession(): void {
    // Set a session cookie to hide the banner until the browser is closed
    sessionStorage.setItem(this.sessionCookieName, 'true');
    this.showBanner = false;
  }


}
