// Turns dist-preview into something a restricted host can serve: node tools/preview.mjs
// Run after: PREVIEW=1 VITE_PACKED=1 npx vite build --outDir dist-preview
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
for (const f of walk('dist-preview/sound')) if (/\.pt(bank|pack)$/.test(f)) { writeFileSync(f + '.json', JSON.stringify({ data: readFileSync(f).toString('base64') })); rmSync(f); }
const about = 'A playable virtual trumpet for phones. Hold the phone like a horn: a lip bar to blow, three mother-of-pearl valves and a tuning slide. Includes lessons, a fingering chart, a backing band with piano, bass and drums in twenty styles, practice drills and a multitrack recorder. Black and gold interface, a music instrument app.';
const p = 'dist-preview/index.html'; writeFileSync(p, readFileSync(p, 'utf8').replace('</title>', `</title>\n    <meta name="claude:search" content="${about}">`));
