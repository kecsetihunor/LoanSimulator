import { TestBed } from '@angular/core/testing';
import { LoanData } from '@shared/models/loan.models';
import { clearCookies } from '../../testing/clear-cookies';
import { CookieService } from './cookie.service';
import { LoanDataService } from './loan-data.service';

describe('LoanDataService and CookieService', () => {
  beforeEach(clearCookies);
  afterEach(clearCookies);

  function current(service: LoanDataService): LoanData {
    let value!: LoanData;
    service.currentLoanData.subscribe(data => value = data).unsubscribe();
    return value;
  }

  it('remembers consent', () => {
    const cookies = TestBed.inject(CookieService);
    expect(cookies.hasConsent()).toBeFalse();

    cookies.giveConsent();

    expect(cookies.hasConsent()).toBeTrue();
  });

  it('merges partial updates', () => {
    const service = TestBed.inject(LoanDataService);

    service.updateLoanData({ amount: 1000 });
    service.updateLoanData({ period: 12 });

    expect(current(service)).toEqual(jasmine.objectContaining({ amount: 1000, period: 12, rate: null }));
  });

  it('does not save loan data without consent', () => {
    TestBed.inject(LoanDataService).updateLoanData({ amount: 1000 });

    expect(TestBed.inject(CookieService).getCookie('loanData')).toBeNull();
  });

  it('saves and restores loan data with consent', () => {
    TestBed.inject(CookieService).giveConsent();
    TestBed.inject(LoanDataService).updateLoanData({ amount: 1000, period: 12 });

    TestBed.resetTestingModule();

    expect(current(TestBed.inject(LoanDataService))).toEqual(jasmine.objectContaining({ amount: 1000, period: 12 }));
  });
});
