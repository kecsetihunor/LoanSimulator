import { RenderMode, ServerRoute } from '@angular/ssr';

/** The pages people land on are prerendered to static HTML at build time, so search engines read their content. */
export const PRERENDERED_PAGES = ['calculator', 'repayment', 'offers', 'refinance', 'about'];

export const serverRoutes: ServerRoute[] = [
  ...PRERENDERED_PAGES.map(path => ({ path, renderMode: RenderMode.Prerender as const })),
  // Redirects (also '/advanced', which switches the loan to variable rate) and unknown addresses stay in the browser.
  { path: '**', renderMode: RenderMode.Client }
];
