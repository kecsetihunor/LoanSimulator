import { TestBed } from '@angular/core/testing';
import { CurrencyService } from './currency.service';

describe('CurrencyService', () => {
  let service: CurrencyService;

  beforeEach(() => {
    service = TestBed.inject(CurrencyService);
  });

  it('offers RON, EUR, GBP and USD, with RON selected', () => {
    expect(service.getCurrencies().map(c => c.code)).toEqual(['RON', 'EUR', 'GBP', 'USD']);
    expect(service.getSelectedCurrency().code).toBe('RON');
  });

  it('publishes the selected currency', () => {
    const seen: string[] = [];
    service.selectedCurrency$.subscribe(c => seen.push(c.code));

    service.setSelectedCurrency(service.getCurrencies()[1]);

    expect(seen).toEqual(['RON', 'EUR']);
  });
});
