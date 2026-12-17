import { Component, DOCUMENT, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SeoService } from './seo.service';

@Component({ template: '' })
class Blank {}

describe('SeoService', () => {
  async function visit(locale: string, url: string): Promise<Document> {
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: locale },
        provideRouter([
          { path: '', pathMatch: 'full', redirectTo: 'offers' },
          { path: 'offers', component: Blank, title: 'Offers page', data: { description: 'Compare offers.' } }
        ])
      ]
    });
    TestBed.inject(SeoService).start();
    await TestBed.inject(Router).navigateByUrl(url);
    return TestBed.inject(DOCUMENT);
  }

  afterEach(() => {
    TestBed.inject(DOCUMENT).head.querySelectorAll('link[rel="canonical"], link[rel="alternate"], meta[name="description"], meta[property^="og:"]')
      .forEach(element => element.remove());
  });

  it('writes the description and share preview of the route', async () => {
    const document = await visit('hu', '/offers');
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Compare offers.');
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe('Offers page');
    expect(document.querySelector('meta[property="og:locale"]')?.getAttribute('content')).toBe('hu_HU');
  });

  it('points the canonical address at this language, without the query', async () => {
    const document = await visit('hu', '/offers?amount=1&rate=2');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://loan.hunorlab.com/hu/offers');
  });

  it('lists every language once, Romanian as the default', async () => {
    const document = await visit('en', '/');
    const alternates = [...document.querySelectorAll('link[rel="alternate"]')].map(l => `${l.getAttribute('hreflang')} ${l.getAttribute('href')}`);
    expect(alternates).toEqual([
      'ro https://loan.hunorlab.com/offers',
      'hu https://loan.hunorlab.com/hu/offers',
      'en https://loan.hunorlab.com/en/offers',
      'x-default https://loan.hunorlab.com/offers'
    ]);
  });
});
