import { ApplicationConfig, inject, provideAppInitializer, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { LoanStore } from '@core/loan/loan-store';
import { OfferStore } from '@core/loan/offer-store';
import { SeoService } from '@core/settings/seo.service';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    // A shared link carries the loan in its query; load it, then drop the query so later edits don't leave a stale address.
    provideAppInitializer(() => {
      if (typeof location === 'undefined') return; // prerendering at build time
      const params = new URLSearchParams(location.search);
      const loan = inject(LoanStore).applyLink(params);
      const offers = inject(OfferStore).applyLink(params);
      if (loan || offers) {
        history.replaceState(history.state, '', location.pathname + location.hash);
      }
    }),
    provideAppInitializer(() => inject(SeoService).start()),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' }))
  ]
};
