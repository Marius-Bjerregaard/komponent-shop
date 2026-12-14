// Bygger den statiske GitHub Pages-udgave i dist/: public/ + api/*-filer lavet ud fra komponenter.json.
// Siden henter api/series, api/components osv. præcis som fra serveren, så index.html er uændret.
// Stopper med fejl, hvis komponenter.json ikke hænger sammen (bruges også som tjek på pull requests).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLibrary, shelvesFromFiles, datasheetsFor, normMap } from '../core.js';
import { readData, validate } from './data.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const db = readData();

const errors = validate(db);
if (errors.length) {
  console.error('komponenter.json har fejl:\n- ' + errors.join('\n- '));
  process.exit(1);
}

const reoler = path.join(root, 'public', 'reoler');
const lib = createLibrary({
  db,
  seed: { layoutVersion: db.layoutVersion }, // ingen migrering i den statiske udgave
  save: () => { throw new Error('Den statiske side kan ikke gemme'); },
  listShelves: () => (fs.existsSync(reoler) ? shelvesFromFiles(fs.readdirSync(reoler)) : []),
  datasheets: JSON.parse(fs.readFileSync(path.join(root, 'datablade.json'), 'utf8')),
});

fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), dist, { recursive: true, filter: f => !/\.DS_Store$|\.assetsignore$/.test(f) });
fs.mkdirSync(path.join(dist, 'api'));
const endpoints = { series: '/api/series', cabinets: '/api/cabinets', shelves: '/api/shelves', components: '/api/components' };
for (const [file, p] of Object.entries(endpoints)) {
  const out = await lib.handle({ method: 'GET', path: p, params: { limit: 1e9 }, authorized: false, readBody: async () => ({}) });
  fs.writeFileSync(path.join(dist, 'api', file), JSON.stringify(out.body));
}
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

// Filer til AI'er og scripts: hele listen i én fil, flad og selvforklarende.
const ds = normMap(JSON.parse(fs.readFileSync(path.join(root, 'datablade.json'), 'utf8')));
const seriesName = Object.fromEntries(db.series.map(s => [s.id, s.name]));
const cabById = Object.fromEntries(db.cabinets.map(k => [k.id, k]));
const flat = [...db.components].sort((a, b) => {
  const ka = cabById[a.cabinet], kb = cabById[b.cabinet];
  return (ka?.x ?? 1e9) - (kb?.x ?? 1e9) || (ka?.y ?? 0) - (kb?.y ?? 0) || a.row - b.row || a.col - b.col;
}).map(c => {
  const k = cabById[c.cabinet];
  return {
    part: c.part, series: seriesName[c.series] || c.series, function: c.function, description: c.description,
    cabinet: c.cabinet, cabinet_name: k?.name || '', row: c.row, drawer: c.col,
    location: k ? `${k.name}, række ${c.row}, skuffe ${c.col}` : 'Ikke placeret',
    notes: c.notes || '', datasheet: datasheetsFor(c, ds)[0]?.url || '',
  };
});
const updated = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(dist, 'komponenter.json'), JSON.stringify({ updated, count: flat.length, components: flat }, null, 1) + '\n');
const csvCell = v => /[",\n;]/.test(String(v ?? '')) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v ?? '');
const cols = Object.keys(flat[0]);
fs.writeFileSync(path.join(dist, 'komponenter.csv'), [cols.join(','), ...flat.map(c => cols.map(k => csvCell(c[k])).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(dist, 'llms.txt'), `# Komponent-bibliotek

> Alle elektronikkomponenter i reolerne på væggen (${flat.length} stk., opdateret ${updated}). Kun det, der faktisk ligger i en skuffe, er med.

Kilden er GitHub-repoet https://github.com/Marius-Bjerregaard/komponent-shop . Dataene ligger i én fil dér:
https://raw.githubusercontent.com/Marius-Bjerregaard/komponent-shop/main/komponenter.json

Hent hellere den eller filerne herunder end at læse websiden, som bygges med JavaScript.

## Data
- [GitHub-repoet](https://github.com/Marius-Bjerregaard/komponent-shop): data, kode og README
- [komponenter.json](komponenter.json): alle komponenter som JSON. Felter: part, series, function, description, cabinet, cabinet_name, row, drawer, location, notes, datasheet
- [komponenter.csv](komponenter.csv): samme data som CSV (komma-separeret, UTF-8)
- [api/cabinets](api/cabinets): reolerne (x = kolonne fra venstre, y = 0 øverst / 1 nederst, rows × cols skuffer)
- [api/series](api/series): serierne

## Placering
row er rækken fra toppen og drawer er skuffen fra venstre, begge 1-baserede.
`);
console.log(`dist/: ${db.components.length} komponenter, ${db.cabinets.length} reoler, ${db.series.length} serier`);
