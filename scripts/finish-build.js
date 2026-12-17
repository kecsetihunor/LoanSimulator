// Run after `ng build`: node scripts/finish-build.js
// 1. Each language keeps its app shell as index.html: Caddy serves it for "/", for the redirect addresses and as the
//    fallback, so those keep working in the browser as before. Prerendered pages live in <page>/index.html.
// 2. Writes robots.txt and sitemap.xml (with hreflang alternates) into the Romanian build, which is the site root.
const fs = require('fs');
const path = require('path');

const SITE = 'https://loan.hunorlab.com';
const LANGUAGES = [['ro', ''], ['hu', '/hu'], ['en', '/en']];
const browser = path.join(__dirname, '..', 'dist', 'frontend', 'browser');

const routesFile = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'app.routes.server.ts'), 'utf8');
const pages = JSON.parse(routesFile.match(/PRERENDERED_PAGES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));

for (const [code] of LANGUAGES) {
  const dir = path.join(browser, code);
  fs.copyFileSync(path.join(dir, 'index.csr.html'), path.join(dir, 'index.html'));
  for (const page of pages) {
    if (!fs.existsSync(path.join(dir, page, 'index.html'))) throw new Error(`missing prerendered page ${code}/${page}`);
  }
}

const url = (prefix, page) => `${SITE}${prefix}/${page}`;
const entries = pages.flatMap(page => LANGUAGES.map(([, prefix]) => [
  '  <url>',
  `    <loc>${url(prefix, page)}</loc>`,
  ...LANGUAGES.map(([code, p]) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${url(p, page)}"/>`),
  `    <xhtml:link rel="alternate" hreflang="x-default" href="${url('', page)}"/>`,
  '  </url>'
].join('\n')));

const root = path.join(browser, 'ro');
fs.writeFileSync(path.join(root, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
  entries.join('\n') + '\n</urlset>\n');
fs.writeFileSync(path.join(root, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`finish-build: ${pages.length} pages × ${LANGUAGES.length} languages, sitemap and robots.txt written`);
