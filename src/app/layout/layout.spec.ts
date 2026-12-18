import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { CookieService } from '@core/services/cookie.service';
import { CurrencyService } from '@core/services/currency.service';
import { clearCookies } from '@app/testing/clear-cookies';
import { CookieConsentComponent } from './cookie-consent.component';
import { HeaderComponent } from './header.component';

@Component({ template: '' })
class Blank {}

describe('HeaderComponent', () => {
  async function setup(path = '/repayment') {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', component: Blank }])]
    });
    await TestBed.inject(Router).navigateByUrl(path);
    const fixture = TestBed.createComponent(HeaderComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const open = async () => {
      el.querySelector<HTMLButtonElement>('[aria-label="Deschide meniul"]')!.click();
      await fixture.whenStable();
    };
    return { fixture, el, open };
  }

  it('links to every page', async () => {
    const { el } = await setup();
    const nav = el.querySelector('nav')!;
    expect([...nav.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/calculator', '/repayment', '/offers', '/refinance', '/about']);
    expect(nav.querySelector('[aria-current="page"]')!.textContent!.trim()).toBe('Rambursare anticipată');
  });

  it('opens the mobile menu with language links to the same page', async () => {
    const { el, open } = await setup();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    await open();

    const dialog = el.querySelector('[role="dialog"]')!;
    const languages = [...dialog.querySelectorAll<HTMLAnchorElement>('a[lang]')];
    expect(languages.map(a => [a.textContent!.trim(), a.getAttribute('href')])).toEqual([
      ['Română', '/repayment'],
      ['Magyar', '/hu/repayment'],
      ['English', '/en/repayment']
    ]);
    expect(languages[0].getAttribute('aria-current')).toBe('true');
  });

  it('shows the currency on the settings button on phones too, not repeated in the mobile menu', async () => {
    const { el, open } = await setup();
    const trigger = el.querySelector<HTMLButtonElement>('header button[aria-label="Setări"]')!;
    expect(trigger.closest('.hidden')).toBeNull();
    expect(trigger.textContent).toContain(TestBed.inject(CurrencyService).selected().code);
    await open();
    const codes = [...el.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].map(b => b.textContent!.trim());
    expect(codes).not.toContain('EUR');
  });

  it('closes the mobile menu on Escape and after navigating', async () => {
    const { el, fixture, open } = await setup();
    await open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(el.querySelector('[role="dialog"]')).toBeNull();

    await open();
    await TestBed.inject(Router).navigateByUrl('/about');
    await fixture.whenStable();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('CookieConsentComponent', () => {
  beforeEach(() => {
    clearCookies();
    sessionStorage.clear();
  });
  afterEach(() => clearCookies());

  async function setup() {
    const fixture = TestBed.createComponent(CookieConsentComponent);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const button = (el: HTMLElement, text: string) =>
    [...el.querySelectorAll('button')].find(b => b.textContent!.trim() === text)!;

  it('saves consent when accepted', async () => {
    const { fixture, el } = await setup();
    button(el, 'Accept').click();
    await fixture.whenStable();
    expect(TestBed.inject(CookieService).hasConsent()).toBe(true);
    expect(el.querySelector('[role="region"]')).toBeNull();
  });

  it('hides for this visit without consent when dismissed', async () => {
    const { fixture, el } = await setup();
    button(el, 'Nu acum').click();
    await fixture.whenStable();
    expect(TestBed.inject(CookieService).hasConsent()).toBe(false);
    expect(el.querySelector('[role="region"]')).toBeNull();

    TestBed.resetTestingModule();
    expect((await setup()).el.querySelector('[role="region"]')).toBeNull();
  });

  it('is not shown once consent was given', async () => {
    TestBed.inject(CookieService).giveConsent();
    expect((await setup()).el.querySelector('[role="region"]')).toBeNull();
  });
});
