import { Injectable, signal } from '@angular/core';
import { MyLoanData, isMyLoanData } from './my-loan.model';

/** Where the web server serves the owner's data, behind single sign-on. */
export const MY_LOAN_URL = '/private/my-loan.json';
/** Opening this address goes through the sign-on and then back to the page (see the Caddy configuration). */
export const MY_LOAN_LOGIN = '/private/login';

export type MyLoanStatus = 'idle' | 'loading' | 'ready' | 'signed-out' | 'error';

/**
 * Loads the owner's loan history. Nobody else is meant to see the page: without a sign-on session the server answers
 * with a redirect to the login, which counts as "signed out" here.
 */
@Injectable({ providedIn: 'root' })
export class MyLoanService {
  readonly status = signal<MyLoanStatus>('idle');
  readonly data = signal<MyLoanData | null>(null);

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
    } catch {
      this.status.set('error');
    }
  }
}
