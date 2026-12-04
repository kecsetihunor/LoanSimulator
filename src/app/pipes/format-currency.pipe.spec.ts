import { TestBed } from '@angular/core/testing';
import { FormatCurrencyPipe } from './format-currency.pipe';
import { CurrencyService } from '@core/services/currency.service';

describe('FormatCurrencyPipe', () => {
  let currencyService: CurrencyService;
  let pipe: FormatCurrencyPipe;

  beforeEach(() => {
    currencyService = TestBed.inject(CurrencyService);
    pipe = new FormatCurrencyPipe('en-US', currencyService);
  });

  it('formats with two decimals and the selected currency symbol', () => {
    expect(pipe.transform(1234567.891)).toBe('1,234,567.89 RON');
    expect(pipe.transform(0)).toBe('0.00 RON');
  });

  it('follows a currency change', () => {
    currencyService.setSelectedCurrency(currencyService.getCurrencies()[1]);

    expect(pipe.transform(5)).toBe('5.00 €');
  });

  it('returns an empty string for missing values', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });
});
