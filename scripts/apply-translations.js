// Writes translations from scripts/translations/<locale>.json into src/locale/messages.<locale>.xlf.
// In the JSON, placeholders are written as {NAME}; they are swapped for the source's <x id="NAME" .../> tags,
// and a translation that drops or invents a placeholder is an error.
// Usage: node scripts/apply-translations.js hu en
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let failed = false;

for (const locale of process.argv.slice(2)) {
  const xlfPath = path.join(root, 'src', 'locale', `messages.${locale}.xlf`);
  const translations = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'translations', `${locale}.json`), 'utf8'));
  let xlf = fs.readFileSync(xlfPath, 'utf8');
  let applied = 0;

  xlf = xlf.replace(/(<trans-unit id="([^"]+)"[^>]*>\s*<source>([\s\S]*?)<\/source>\s*)<target[^>]*>[\s\S]*?<\/target>/g,
    (unit, head, id, source) => {
      if (!(id in translations)) return unit;
      const tags = new Map([...source.matchAll(/<x id="([^"]+)"[^>]*\/>/g)].map(m => [m[1], m[0]]));
      const used = new Set();
      const target = escape(translations[id]).replace(/\{([A-Za-z0-9_]+)\}/g, (match, name) => {
        if (!tags.has(name)) {
          console.error(`${locale} ${id}: unknown placeholder ${match}`);
          failed = true;
          return match;
        }
        used.add(name);
        return tags.get(name);
      });
      for (const name of tags.keys()) {
        if (!used.has(name)) {
          console.error(`${locale} ${id}: missing placeholder {${name}}`);
          failed = true;
        }
      }
      applied++;
      return `${head}<target>${target}</target>`;
    });

  const untranslated = (xlf.match(/state="new"/g) ?? []).length;
  fs.writeFileSync(xlfPath, xlf);
  console.log(`${locale}: ${applied} applied, ${untranslated} still untranslated`);
  if (untranslated) failed = true;
}

process.exit(failed ? 1 : 0);
