import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': p.endsWith('.html') ? 'text/html' : p.endsWith('.css') ? 'text/css' : p.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream' }); r.end(d); }); });
await new Promise(r => srv.listen(0, r));
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1344, height: 768 } });
await pg.goto(`http://localhost:${srv.address().port}/overlay/overlay.html`); await pg.evaluate(() => window.ready);
const items = JSON.parse(fs.readFileSync(path.join(root, 'overlay/items.json')));
const all = items.map(i => i.text || '').join('') + items.map(i => (i.speaker||'')+(i.l1||'')+(i.l2||'')+(i.top1||'')+(i.top2||'')+(i.main||'')+(i.sub||'')).join('');
await pg.evaluate(async (t) => { await document.fonts.load(`900 40px "Noto Serif JP"`, t); await document.fonts.load(`700 40px "Noto Serif JP"`, t); }, all);
for (const it of items) { await pg.evaluate(o => window.draw(o), it); await (await pg.$('#c')).screenshot({ path: path.join(root, 'overlay', it.name + '.png'), omitBackground: true }); }
await b.close(); srv.close(); console.log('ok', items.length);
