import { Injectable, signal } from '@angular/core';

export interface Currency {
  code: string;
  symbol: string;
}

export const CURRENCIES: Currency[] = [
  { code: 'RON', symbol: 'lei' },
  { code: 'EUR', symbol: '€' },
  { code: 'HUF', symbol: 'Ft' },
  { code: 'USD', symbol: '$' },
  { code: 'GBP', symbol: '£' }
];

/** The currency only changes how amounts are labelled; nothing is converted. */
@Injectable({ providedIn: 'root' })
export class CurrencyService {
  readonly all = CURRENCIES;
  readonly selected = signal<Currency>(CURRENCIES[0]);
}
