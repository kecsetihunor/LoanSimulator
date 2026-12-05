import { ApplicationConfig, inject, provideAppInitializer, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { LoanStore } from '@core/loan/loan-store';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    // A shared link carries the loan in its query; load it, then drop the query so later edits don't leave a stale address.
    provideAppInitializer(() => {
      if (inject(LoanStore).applyLink(new URLSearchParams(location.search))) {
        history.replaceState(history.state, '', location.pathname + location.hash);
      }
    }),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' }))
  ]
};
