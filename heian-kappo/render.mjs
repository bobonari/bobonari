// usage:
//   node render.mjs stills 5 25 40 ...      -> preview/still_<t>.jpg
//   node render.mjs video <start> <end> <out.mp4> [fps]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = path.dirname(new URL(import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise(r => server.listen(0, r));
const port = server.address().port;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', m => { if (m.type() === 'error') console.error('PAGE:', m.text()); });
page.on('pageerror', e => console.error('PAGEERR:', e.message));
await page.goto(`http://localhost:${port}/index.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });

const [mode, ...args] = process.argv.slice(2);
if (mode === 'stills') {
  fs.mkdirSync(path.join(root, 'preview'), { recursive: true });
  for (const a of args) {
    const t = parseFloat(a);
    const t0 = Date.now();
    const url = await page.evaluate(t => window.frame(t, 0.88), t);
    fs.writeFileSync(path.join(root, 'preview', `still_${a}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    console.log('still', t, Date.now() - t0, 'ms');
  }
} else if (mode === 'video') {
  const [s, e, outFile, fpsArg] = args;
  const fps = parseInt(fpsArg || '30');
  const start = Math.round(parseFloat(s) * fps), end = Math.round(parseFloat(e) * fps);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let f = start; f < end; f++) {
    const url = await page.evaluate(t => window.frame(t, 0.93), f / fps);
    const buf = Buffer.from(url.split(',')[1], 'base64');
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((f - start) % 150 === 0) console.log(outFile, f, `${((Date.now() - t0) / (f - start + 1)).toFixed(0)}ms/frame`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
}
await browser.close();
server.close();
