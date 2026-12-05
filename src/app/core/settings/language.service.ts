import { Injectable, LOCALE_ID, inject } from '@angular/core';

export interface Language {
  code: 'ro' | 'hu' | 'en';
  /** Name in its own language, so people can always find theirs. */
  name: string;
  short: string;
  /** URL prefix of that build ('' for the default Romanian build). */
  prefix: string;
}

export const LANGUAGES: Language[] = [
  { code: 'ro', name: 'Română', short: 'RO', prefix: '' },
  { code: 'hu', name: 'Magyar', short: 'HU', prefix: '/hu' },
  { code: 'en', name: 'English', short: 'EN', prefix: '/en' }
];

/** Each language is a separate build, so switching language means loading another URL. */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  readonly current: Language = LANGUAGES.find(l => inject(LOCALE_ID).startsWith(l.code)) ?? LANGUAGES[0];
  readonly all = LANGUAGES;

  /** Address of the same page in another language. `routerUrl` is the in-app path, e.g. '/repayment'. */
  urlFor(language: Language, routerUrl: string): string {
    const path = routerUrl.startsWith('/') ? routerUrl : '/' + routerUrl;
    return language.prefix + path;
  }
}
