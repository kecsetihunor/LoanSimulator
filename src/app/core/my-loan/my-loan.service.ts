import { Injectable, signal } from '@angular/core';
import { MyLoanData, isMyLoanData } from './my-loan.model';

/** Where the web server serves the owner's data, behind single sign-on. */
export const MY_LOAN_URL = '/private/my-loan.json';
/** Opening this address goes through the sign-on and then back to the page (see the Caddy configuration). */
export const MY_LOAN_LOGIN = '/private/login';
/** Set in this browser once the data has loaded, so the menu entry only checks for visitors who have signed in before. */
const SEEN_KEY = 'my-loan';

export type MyLoanStatus = 'idle' | 'loading' | 'ready' | 'signed-out' | 'error';

/**
 * Loads the owner's loan history. Nobody else is meant to see the page: without a sign-on session the server answers
 * with a redirect to the login, which counts as "signed out" here.
 */
@Injectable({ providedIn: 'root' })
export class MyLoanService {
  readonly status = signal<MyLoanStatus>('idle');
  readonly data = signal<MyLoanData | null>(null);

  /** On start: only browsers that have opened the page before ask the server, everyone else sees no trace of it. */
  checkIfSeen(): void {
    if (this.seen()) void this.load();
  }

  async load(): Promise<void> {
    if (this.status() === 'loading') return;
    this.status.set('loading');
    try {
      const response = await fetch(MY_LOAN_URL, { credentials: 'same-origin', redirect: 'manual', cache: 'no-store' });
      if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403) {
        this.status.set('signed-out');
        return;
      }
      const body: unknown = response.ok ? await response.json() : null;
      if (!isMyLoanData(body)) {
        this.status.set('error');
        return;
      }
      this.data.set(body);
      this.status.set('ready');
      this.remember(true);
    } catch {
      this.status.set('error');
    }
  }

  private seen(): boolean {
    try {
      return localStorage.getItem(SEEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  private remember(value: boolean): void {
    try {
      if (value) localStorage.setItem(SEEN_KEY, '1');
      else localStorage.removeItem(SEEN_KEY);
    } catch { /* storage can be blocked; the page still works when opened directly */ }
  }
}
