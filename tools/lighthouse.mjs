// Lighthouse (mobile) for the main page types, from the local build. Run `python3 build.py` first.
//   node tools/lighthouse.mjs [path ...]
// Two pages at a time would disturb the speed numbers, so pages run one by one (about 15 s each).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SITE = path.join(ROOT, '_site');
const pages = process.argv.slice(2).length ? process.argv.slice(2) : ['/en/', '/vi/guides/pay-slip/', '/en/jobs/', '/en/take-home-pay/'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let f = path.normalize(path.join(SITE, decodeURIComponent(q.url.split('?')[0])));
  if (!f.startsWith(SITE)) { r.writeHead(403).end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404).end(); return; }
  const ext = path.extname(f), h = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'max-age=600' };
  let b = fs.readFileSync(f);
  if (/html|css|js|json|svg/.test(ext)) { b = zlib.gzipSync(b); h['content-encoding'] = 'gzip'; }  // GitHub Pages sends gzip
  r.writeHead(200, h).end(b);
}).listen(0);
const port = srv.address().port, out = path.join(ROOT, '_shots');
fs.mkdirSync(out, { recursive: true });
for (const p of pages) {
  const file = path.join(out, `lh${p.replace(/\W+/g, '-')}.json`);
  await new Promise((ok, no) => execFile('npx', ['--yes', 'lighthouse@13.0.1', `http://localhost:${port}${p}`, '--quiet', '--output=json', `--output-path=${file}`, '--no-enable-error-reporting', '--blocked-url-patterns=*googletagmanager*', '--chrome-flags=--headless --no-sandbox'],
    { env: { ...process.env, CHROME_PATH: '/opt/pw-browsers/chromium' } }, (e) => (e && !fs.existsSync(file) ? no(e) : ok())));
  const d = JSON.parse(fs.readFileSync(file)), c = d.categories;
  console.log(`${p}  ${Object.values(c).map((x) => `${x.title} ${Math.round(x.score * 100)}`).join(' / ')}  ${['largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift'].map((k) => d.audits[k].displayValue).join(' / ')}`);
  for (const x of Object.values(c)) for (const a of x.auditRefs) { const u = d.audits[a.id]; if (u.score !== null && u.score < 0.9 && a.weight >= 0 && !/manual|informative|notApplicable/.test(u.scoreDisplayMode)) console.log(`   ${u.id}: ${u.title} ${u.displayValue || ''}`); }
}
srv.close();
