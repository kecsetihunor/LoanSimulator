import { Injectable } from '@angular/core';

/** Minimal cookie helper. Loan data is only stored after the visitor accepts cookies. */
@Injectable({ providedIn: 'root' })
export class CookieService {
  private readonly consentCookieName = 'user-consent';

  giveConsent(): void {
    this.setCookie(this.consentCookieName, 'true', 365);
  }

  hasConsent(): boolean {
    return this.getCookie(this.consentCookieName) === 'true';
  }

  getCookie(name: string): string | null {
    const prefix = name + '=';
    const match = document.cookie.split(';').map(c => c.trim()).find(c => c.startsWith(prefix));
    return match ? decodeURIComponent(match.substring(prefix.length)) : null;
  }

  setCookie(name: string, value: string, days: number): void {
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
  }
}
