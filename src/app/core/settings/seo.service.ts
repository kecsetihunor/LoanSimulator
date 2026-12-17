import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { LANGUAGES, LanguageService } from './language.service';

export const SITE_URL = 'https://loan.hunorlab.com';

const OG_LOCALE: Record<string, string> = { ro: 'ro_RO', hu: 'hu_HU', en: 'en_US' };

/**
 * Keeps the page's description, canonical address, language alternates and share preview in step with the route.
 * Runs during prerendering too, so the static HTML that search engines read already carries them.
 * A route's text comes from its `title` and `data.description`.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);

  start(): void {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => this.apply(event.urlAfterRedirects));
  }

  private apply(url: string): void {
    const route = deepest(this.router.routerState.snapshot.root);
    const description: string | undefined = route.data['description'];
    const title = route.title ?? this.document.title;
    const path = url.split(/[?#]/)[0] || '/';
    const canonical = SITE_URL + this.language.urlFor(this.language.current, path);

    this.link('canonical', canonical);
    for (const language of LANGUAGES) {
      this.link('alternate', SITE_URL + this.language.urlFor(language, path), language.code);
    }
    this.link('alternate', SITE_URL + this.language.urlFor(LANGUAGES[0], path), 'x-default');

    if (description) {
      this.meta.updateTag({ name: 'description', content: description });
      this.meta.updateTag({ property: 'og:description', content: description });
    }
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:site_name', content: 'HunorLab' });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:url', content: canonical });
    this.meta.updateTag({ property: 'og:image', content: SITE_URL + '/icon-512.png' });
    this.meta.updateTag({ property: 'og:locale', content: OG_LOCALE[this.language.current.code] });
  }

  /** Adds or updates one <link> in the head; alternates are told apart by their hreflang. */
  private link(rel: string, href: string, hreflang?: string): void {
    const selector = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]`;
    let element = this.document.head.querySelector<HTMLLinkElement>(selector);
    if (!element) {
      element = this.document.createElement('link');
      element.setAttribute('rel', rel);
      if (hreflang) element.setAttribute('hreflang', hreflang);
      this.document.head.appendChild(element);
    }
    element.setAttribute('href', href);
  }
}

function deepest(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? deepest(route.firstChild) : route;
}
