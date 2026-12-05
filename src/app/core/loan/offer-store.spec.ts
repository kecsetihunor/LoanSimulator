import { TestBed } from '@angular/core/testing';
import { CookieService } from '@core/services/cookie.service';
import { clearCookies } from '@app/testing/clear-cookies';
import { OfferStore } from './offer-store';

describe('OfferStore', () => {
  beforeEach(() => {
    clearCookies();
    localStorage.clear();
  });

  it('round-trips the offers through a link, names with "~" included', () => {
    const store = TestBed.inject(OfferStore);
    store.update(store.offers()[1].id, { name: 'Banca ~ X', earlyFee: 1 });
    store.type.set('linear');
    const params = store.linkParams();

    const other = TestBed.runInInjectionContext(() => new OfferStore());
    expect(other.applyLink(params)).toBe(true);
    const strip = (list: ReturnType<typeof store.offers>) => list.map(({ id, ...rest }) => rest);
    expect(strip(other.offers())).toEqual(strip(store.offers()));
    expect(other.type()).toBe('linear');
  });

  it('fills a link with one offer up to two', () => {
    const store = TestBed.inject(OfferStore);
    expect(store.applyLink(new URLSearchParams('o=5~~~~~~~Solo'))).toBe(true);
    expect(store.offers()).toHaveLength(2);
    expect(store.offers()[0]).toMatchObject({ rate: 5, name: 'Solo', variable: false });
    expect(store.offers()[1].rate).toBeNull();
    expect(store.applyLink(new URLSearchParams('a=1'))).toBe(false);
  });

  it('keeps the offers in this browser only after consent', () => {
    const store = TestBed.inject(OfferStore);
    store.update(store.offers()[0].id, { name: 'Salvată' });
    TestBed.tick();
    expect(localStorage.getItem('loanOffers')).toBeNull();

    TestBed.inject(CookieService).giveConsent();
    store.update(store.offers()[0].id, { rate: 4.9 });
    TestBed.tick();
    TestBed.resetTestingModule();
    const restored = TestBed.inject(OfferStore);
    expect(restored.offers()[0]).toMatchObject({ name: 'Salvată', rate: 4.9 });
  });
});
