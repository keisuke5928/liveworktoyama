#!/usr/bin/env node
// Screenshots of the top page for reviewing design changes in a pull request (2026-12-20).
// Run after `python3 build.py`:  node tools/screenshot_home.mjs [out-dir]
// Saves phone (390px, 375px), desktop (1366px) and wide (1920px) shots of /ja/ and /en/, first screen and full page, light and dark.
// It checks nothing; ui_check.mjs does the checks. In CI the pictures are kept as a workflow artifact on pull requests.
// With --log, the first-screen shots are also printed to the log as base64 JPEG (for reviewers who cannot download artifacts).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '_site');
const args = process.argv.slice(2);
const LOG = args.includes('--log');
const OUT = path.resolve(args.find(a => !a.startsWith('--')) || '_shots');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  let p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0].split('#')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.statusCode = 404; p = path.join(ROOT, '404.html'); }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  res.end(fs.readFileSync(p));
}).listen(0);
const BASE = `http://localhost:${srv.address().port}`;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
for (const [name, width, height] of [['phone', 390, 844], ['phone-se', 375, 667], ['desktop', 1366, 860], ['wide', 1920, 1000]]) {
  for (const scheme of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: 1 });
    for (const lang of ['ja', 'en']) {
      if ((name === 'phone-se' || name === 'wide') && (lang === 'en' || scheme === 'dark')) continue;
      await p.goto(`${BASE}/${lang}/`, { waitUntil: 'networkidle' });
      await p.screenshot({ path: path.join(OUT, `${lang}-${name}-${scheme}.png`) });
      if (LOG) {
        const jpg = await p.screenshot({ type: 'jpeg', quality: 70 });
        console.log(`SHOT-BEGIN ${lang}-${name}-${scheme}.jpg`);
        for (const line of jpg.toString('base64').match(/.{1,4000}/g)) console.log(`SHOT ${line}`);
        console.log('SHOT-END');
      }
      if (scheme === 'light' && name !== 'phone-se') await p.screenshot({ path: path.join(OUT, `${lang}-${name}-${scheme}-full.png`), fullPage: true });
    }
    await p.close();
  }
}
await b.close();
srv.close();
console.log(`Saved screenshots to ${OUT}`);
