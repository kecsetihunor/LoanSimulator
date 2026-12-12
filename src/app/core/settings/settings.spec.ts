import { DOCUMENT, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LANGUAGES, LanguageService } from './language.service';
import { ThemeService } from './theme.service';

describe('LanguageService', () => {
  function create(locale: string): LanguageService {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: locale }] });
    return TestBed.inject(LanguageService);
  }

  it('knows the current language from the locale', () => {
    expect(create('ro').current.code).toBe('ro');
  });

  it('picks English for any English locale', () => {
    expect(create('en-US').current.code).toBe('en');
  });

  it('knows the Hungarian build', () => {
    expect(create('hu').current).toMatchObject({ code: 'hu', name: 'Magyar', prefix: '/hu' });
  });

  it('links to the same page in each build', () => {
    const service = create('ro');
    const [ro, hu, en] = LANGUAGES;
    expect(service.urlFor(en, '/repayment')).toBe('/en/repayment');
    expect(service.urlFor(hu, '/repayment')).toBe('/hu/repayment');
    expect(service.urlFor(ro, '/repayment')).toBe('/repayment');
    expect(service.urlFor(en, 'about')).toBe('/en/about');
  });
});

describe('ThemeService', () => {
  afterEach(() => {
    localStorage.removeItem('theme.v2');
    TestBed.inject(DOCUMENT).documentElement.classList.remove('dark');
  });

  it('is dark by default (HunorLab)', () => {
    expect(TestBed.inject(ThemeService).mode()).toBe('dark');
  });

  it('applies and remembers the chosen theme', () => {
    const theme = TestBed.inject(ThemeService);
    const root = TestBed.inject(DOCUMENT).documentElement;

    theme.mode.set('dark');
    TestBed.tick();
    expect(root.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme.v2')).toBe('dark');

    theme.mode.set('light');
    TestBed.tick();
    expect(root.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('theme.v2')).toBe('light');
  });

  it('restores the saved theme', () => {
    localStorage.setItem('theme.v2', 'light');
    expect(TestBed.inject(ThemeService).mode()).toBe('light');
  });

  it('ignores an unknown saved value', () => {
    localStorage.setItem('theme.v2', 'purple');
    expect(TestBed.inject(ThemeService).mode()).toBe('dark');
  });
});
