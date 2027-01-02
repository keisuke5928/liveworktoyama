#!/usr/bin/env node
// Automatic UI check of the built site (_site/). Run after `python3 build.py`:
//   node tools/ui_check.mjs
// Checks at phone width 375px (and 1280px; 320 and 360px for overflow): no horizontal scroll, tap targets >= 44px,
// header/footer links open, every internal link on the checked pages opens, dark mode text is readable.
// Exit code 1 when something fails, so the daily/weekly tasks do not publish a broken page.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '_site');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => {
  let p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0].split('#')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) {
    res.statusCode = 404;
    p = path.join(ROOT, '404.html');
  }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  if (/^\/(assets|img|static)\//.test(req.url)) res.setHeader('Cache-Control', 'max-age=600'); // the browser keeps CSS, fonts and pictures between pages
  res.end(fs.readFileSync(p));
}).listen(0);
const BASE = `http://localhost:${srv.address().port}`;

const SEARCH_QUERIES = JSON.parse(fs.readFileSync(new URL('./search_queries.json', import.meta.url)));
const LANGS = ['en', 'easy', 'ja', 'vi', 'id'];
const pick = (dir) => { try { const d = fs.readdirSync(path.join(ROOT, dir)).filter(x => fs.existsSync(path.join(ROOT, dir, x, 'index.html'))); return d.sort().reverse()[0]; } catch { return null; } };
const pages = [];
for (const l of LANGS) {
  pages.push(`/${l}/`, `/${l}/news/`, `/${l}/guides/`, `/${l}/jobs/`, `/${l}/jobs/search/`, `/${l}/search/`, `/${l}/students/`, `/${l}/employers/`);
  const n = pick(`${l}/news`); if (n) pages.push(`/${l}/news/${n}/`);
  for (const g of ['changing-jobs', 'driving-in-snow', 'help-in-your-language', 'tet-2027-in-toyama', 'passport-renewal-loss', 'heavy-snow-trains-buses-roads', 'pension-lump-sum', 'moving-out', 'nursery-and-school', 'pregnancy-and-birth', 'owning-a-car', 'my-number-card', 'bringing-family-to-japan', 'dentist-and-pharmacy', 'permanent-residence', 'sending-money-abroad']) pages.push(`/${l}/guides/${g}/`);
  pages.push(`/${l}/towns/toyama-city/`);
}
pages.push('/business/', '/about/', '/partners/', '/my/', '/yado-app/', '/business/column/',
  ...fs.readdirSync(path.join(ROOT, 'business/column')).filter(x => fs.existsSync(path.join(ROOT, 'business/column', x, 'index.html'))).sort().map(x => `/business/column/${x}/`));
for (const l of LANGS) {
  pages.push(`/${l}/perks/`, `/${l}/help/`, `/${l}/help/sick/`, `/${l}/take-home-pay/`, `/${l}/paid-leave/`);
}

const problems = [];
const seen = new Set();
const b = await chromium.launch();
const views = [[375, 'light'], [375, 'dark'], [1280, 'light']];
const queue = views.flatMap(([w, scheme]) => { const each = pages.map(u => ({ u, w, scheme })); const n = Math.ceil(each.length / 2); return [0, 1].map(i => each.slice(i * n, (i + 1) * n)); });
await Promise.all(queue.map(async (part) => { // six tabs side by side, one view each
  const { w, scheme } = part[0];
  const p = await b.newPage({ viewport: { width: w, height: 800 }, colorScheme: scheme });
  for (const { u } of part) {
    if (scheme === 'dark' && !u.endsWith('/') ) continue;
    const r = await p.goto(BASE + u);
    if (!r || r.status() !== 200) { problems.push(`${u}: HTTP ${r && r.status()}`); continue; }
    if (u.endsWith('/jobs/search/')) {
      await p.waitForFunction(() => {
        const status = document.getElementById('jcount').textContent;
        const loading = window.JOBSEARCH.L.jobs_loading;
        return (status && status !== loading) || !document.getElementById('jerror').hidden;
      }, undefined, { timeout: 10000 });
      if (await p.locator('#jerror').isVisible()) problems.push(`${u}: job listings failed to load`);
    } else if (u.endsWith('/search/')) {
      await p.locator('#content-search').waitFor({ timeout: 10000 });
    }
    const res = await p.evaluate((scheme) => {
      const out = { over: 0, footerOver: 0, small: [], links: [], contrast: [], fieldContrast: [] };
      const de = document.documentElement;
      out.over = de.scrollWidth - de.clientWidth;
      // tables: on a phone the last column must be on the screen, not hidden to the right
      out.tables = [...document.querySelectorAll('main table')].filter(t => t.offsetWidth && t.scrollWidth - t.parentElement.clientWidth > 8).map(t => t.textContent.trim().slice(0, 20));
      // amounts such as ¥10,000 must not be cut over two lines in a table
      out.split = [];
      document.querySelectorAll('main table td, main table th').forEach(c => {
        const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const m of n.data.matchAll(/[¥\u2212+]*\d[\d,.]*/g)) {
          const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
          if (new Set([...g.getClientRects()].map(q => Math.round(q.top))).size > 1) out.split.push(m[0]);
        }
      });
      const footerNav = document.querySelector('footer nav');
      if (footerNav) out.footerOver = footerNav.scrollWidth - footerNav.clientWidth;
      const sel = 'a.btn, button, .chip, header nav a, footer nav a, .hlangs a, .tel, input:not([type=checkbox]):not([type=radio]), select, textarea, summary, a.gtile, a.jmini, .chk';
      document.querySelectorAll(sel).forEach(el => {
        const rc = el.getBoundingClientRect();
        if (rc.width && rc.height < 44 && !el.closest('.crumbs')) out.small.push(`${el.tagName.toLowerCase()}.${el.className || ''} "${(el.textContent || '').trim().slice(0, 20)}" ${Math.round(rc.height)}px`);
      });
      document.querySelectorAll('a[href^="/"]').forEach(a => out.links.push(a.getAttribute('href')));
      // contrast of main text blocks
      const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g); if (!m) return null; const [r, g, b2] = m.slice(0, 3).map(v => { v = v / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
      const bgOf = (el) => { while (el) { const c = getComputedStyle(el).backgroundColor; if (c && !c.startsWith('rgba(0, 0, 0, 0)') && c !== 'transparent') return c; el = el.parentElement; } return getComputedStyle(document.body).backgroundColor; };
      const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const fields = '.hfind input, .hfind select, .sform input[type=search], .sform select, .contact-form input, .contact-form textarea';
      document.querySelectorAll(fields).forEach(el => {
        if (!el.getBoundingClientRect().width) return;
        const border = lum(getComputedStyle(el).borderTopColor);
        const surroundings = lum(bgOf(el.parentElement));
        if (border == null || surroundings == null) return;
        const cr = ratio(border, surroundings);
        if (cr < 3) out.fieldContrast.push(`${el.tagName.toLowerCase()} ${cr.toFixed(1)}:1`);
      });
      document.querySelectorAll('main p, main li, main h1, main h2, main h3, main a, header a').forEach(el => {
        if (!el.textContent.trim() || !el.getBoundingClientRect().width) return;
        const fg = lum(getComputedStyle(el).color), bg = lum(bgOf(el));
        if (fg == null || bg == null) return;
        const cr = ratio(fg, bg);
        if (cr < 4.5) out.contrast.push(`"${el.textContent.trim().slice(0, 24)}" ${cr.toFixed(1)}:1`);
      });
      return out;
    }, scheme);
    if (w < 400) res.tables.forEach(x => problems.push(`${u} (${w}px): table is wider than the screen "${x}"`));
    if (w < 400 && res.split.length) problems.push(`${u} (${w}px): amount cut over two lines in a table "${res.split[0]}" (${res.split.length})`);
    if (res.footerOver > 1) problems.push(`${u} (${w}px): footer links overflow`);
    if (res.over > 0) problems.push(`${u} (${w}px ${scheme}): horizontal scroll +${res.over}px`);
    [...new Set(res.small)].slice(0, 5).forEach(s => problems.push(`${u} (${w}px): small tap target ${s}`));
    [...new Set(res.contrast)].slice(0, 5).forEach(s => problems.push(`${u} (${scheme}): low contrast ${s}`));
    [...new Set(res.fieldContrast)].slice(0, 5).forEach(s => problems.push(`${u} (${scheme}): low field border contrast ${s}`));
    res.links.forEach(h => seen.add(h.split('#')[0]));
  }
  await p.close();
}));
// small phones: nothing wider than the screen, and button labels stay inside their button (long Vietnamese / easy Japanese words)
await Promise.all([320, 360].map(async (w) => {
  const p = await b.newPage({ viewport: { width: w, height: 700 } });
  for (const u of LANGS.flatMap(l => ['', 'jobs/', 'help/', 'help/work/', 'guides/', 'towns/toyama-city/', 'take-home-pay/'].map(x => `/${l}/${x}`)).concat('/my/', '/business/')) {
    await p.goto(BASE + u);
    const bad = await p.evaluate(() => {
      const out = [];
      const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      if (over > 0) out.push(`horizontal scroll +${over}px`);
      document.querySelectorAll('.btn, .chip').forEach(el => {
        const box = el.getBoundingClientRect();
        if (!box.width || !el.textContent.trim()) return;
        const range = document.createRange(); range.selectNodeContents(el);
        const parts = [...range.getClientRects()].filter(x => x.width > 1);
        const room = Math.min(...parts.map(x => Math.min(box.right - x.right, x.left - box.left)));
        if (room < 4) out.push(`label touches the edge "${el.textContent.trim().slice(0, 24)}" ${room.toFixed(0)}px`);
      });
      return out;
    });
    bad.slice(0, 5).forEach(x => problems.push(`${u} (${w}px): ${x}`));
  }
  await p.close();
}));
// every internal link found on the checked pages must open
for (const h of seen) {
  const f = path.join(ROOT, decodeURIComponent(h.split('?')[0]));
  const ok = fs.existsSync(f) && (fs.statSync(f).isFile() || fs.existsSync(path.join(f, 'index.html')));
  if (!ok) problems.push(`broken internal link: ${h}`);
}
const missingPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  for (const lang of LANGS) {
    const response = await missingPage.goto(BASE + `/${lang}/missing-guide-ui-check/`);
    const first = missingPage.locator('main [data-error-lang]').first();
    if (response.status() !== 404 || await first.getAttribute('data-error-lang') !== lang ||
        await first.locator(`a[href="/${lang}/"]`).count() !== 1) {
      problems.push(`404: show recovery links in ${lang} first and preserve the HTTP status`);
    }
    await first.locator(`a[href="/${lang}/search/"]`).click();
    if (new URL(missingPage.url()).pathname !== `/${lang}/search/`) {
      problems.push(`404: visitors must be able to open site search in ${lang}`);
    }
  }
} catch (error) {
  problems.push(`404 recovery: ${error.message}`);
} finally {
  await missingPage.close();
}
const recoveryPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  let requests = 0;
  const job = { id: 'sample', k: 'c', c: 'other', r: 'toyama', m: 'part_time',
    e: 'Example Company', t: { en: 'Sample job' }, u: 'https://example.com/jobs' };
  await recoveryPage.route('**/data/jobs.json*', route => {
    requests++;
    return requests === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: [job] });
  });
  await recoveryPage.goto(BASE + '/en/jobs/search/?kw=no-match');
  const fallback = recoveryPage.locator('#jerror');
  await fallback.waitFor();
  if (await fallback.locator('a[href="/en/jobs/"]').count() !== 1) {
    problems.push('job search: load failure must link to the listings page');
  }
  await recoveryPage.locator('#jretry').click();
  await recoveryPage.locator('#jclear').waitFor();
  if (await recoveryPage.locator('[name="kw"]').inputValue() !== 'no-match' || await fallback.isVisible()) {
    problems.push('job search: retry must retain conditions and hide the error');
  }
  await recoveryPage.locator('#jclear').click();
  const save = recoveryPage.locator('#jresults button.save');
  await save.waitFor();
  if (new URL(recoveryPage.url()).searchParams.has('kw') || await recoveryPage.locator('#jclear').isVisible()) {
    problems.push('job search: clearing conditions must restore results and update the URL');
  }
  await save.click();
  await recoveryPage.locator('[name="saved"]').check();
  await save.click();
  await recoveryPage.locator('#jclear').waitFor();
  if (await save.count() !== 0) problems.push('job search: unsaved listing remains in saved-only results');
} catch (error) {
  problems.push(`job search recovery: ${error.message}`);
} finally {
  await recoveryPage.close();
}

// Simulate stale search data, independently of build.py's URL validation.
const search = await b.newPage();
try {
  const source = 'https://example.com/jobs?type=part-time&area=toyama';
  const official = 'https://example.org/careers';
  const baseJob = { k: 'c', c: 'other', r: 'toyama', m: 'part_time', e: 'Example Company' };
  await search.route('**/data/jobs.json*', route => route.fulfill({ json: [
    { ...baseJob, id: 'source', t: { en: 'Source only' }, u: source, o: 'https:///example.org' },
    { ...baseJob, id: 'official', t: { en: 'Official only' }, u: 'ftp://example.com/jobs', o: official },
    { ...baseJob, id: 'neither', t: { en: 'No application links' }, u: '//example.com/jobs', o: 'https://example.org:99999' },
  ] }));
  await search.goto(BASE + '/en/jobs/search/');
  await search.locator('#jresults article').first().waitFor();
  const readLinks = () => search.locator('#jresults [data-apply]').evaluateAll(links =>
    links.map(a => [a.dataset.apply, a.getAttribute('href')]).sort((a, b) => a[0].localeCompare(b[0])));
  const expected = [['official', official], ['source', source]];
  if (JSON.stringify(await readLinks()) !== JSON.stringify(expected)) {
    problems.push('job search: invalid application URLs must be omitted and valid URLs preserved');
  }
  await search.goto(BASE + '/en/jobs/search/?official=1');
  await search.locator('#jresults article').first().waitFor();
  if (await search.locator('#jresults article').count() !== 1 ||
      JSON.stringify(await readLinks()) !== JSON.stringify([expected[0]])) {
    problems.push('job search: official filter must require a valid official URL');
  }
} catch (error) {
  problems.push(`job search URL check: ${error.message}`);
} finally {
  await search.close();
}
const qualificationPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  const job = { k: 'c', c: 'other', r: 'toyama_city', m: 'full_time', e: 'Example Company', u: 'https://example.com/jobs' };
  await qualificationPage.route('**/data/jobs.json*', route => route.fulfill({ json: [
    { ...job, id: 'unknown', t: { en: 'Unknown requirements' }, q: [] },
    { ...job, id: 'pc-only', t: { en: 'Computer skills listed' }, q: ['pc'] },
    { ...job, id: 'required', t: { en: 'Driver license listed' }, q: ['license_car'] },
    { ...job, id: 'driver-only', t: { en: 'No driver license' }, nd: true, q: ['care_worker'] },
    { ...job, id: 'neither-needed', t: { en: 'No qualification or license' }, nq: true },
  ] }));
  await qualificationPage.goto(BASE + '/en/jobs/search/');
  const results = qualificationPage.locator('#jresults article');
  await results.first().waitFor();
  const titles = () => results.locator('h3').allTextContents();
  const unknownLabel = await qualificationPage.evaluate(() => window.JOBSEARCH.L.job_qualifications_unknown);
  await results.filter({ hasText: 'Unknown requirements' }).locator('details.jdet summary').click();  // conditions fold under one tap since 2026-12-22
  if (!await results.filter({ hasText: 'Unknown requirements' }).getByText(unknownLabel, { exact: true }).isVisible()) {
    problems.push('job search: a legacy listing with no recorded qualifications must say they are unconfirmed');
  }
  const license = qualificationPage.locator('input[name="nolicense"]');
  const qualification = qualificationPage.locator('input[name="noqual"]');
  await license.check();
  if (JSON.stringify((await titles()).sort()) !== JSON.stringify(['No driver license', 'No qualification or license'])) {
    problems.push('job search: the license filter must only show verified listings');
  }
  await license.uncheck();
  await qualification.check();
  if (JSON.stringify(await titles()) !== JSON.stringify(['No qualification or license'])) {
    problems.push('job search: the qualification filter must exclude unknown and driver-only listings');
  }
} catch (error) {
  problems.push(`job qualification verification: ${error.message}`);
} finally {
  await qualificationPage.close();
}
const sortPage = await b.newPage();
try {
  const job = { c: 'other', r: 'toyama_city', m: 'full_time', e: 'Example Company', u: 'https://example.com/jobs' };
  await sortPage.route('**/data/jobs.json*', route => route.fulfill({ json: [
    { ...job, id: 'featured', k: 'c', t: { en: 'Featured' }, pub: '2026-11-22', p: { min: 200000, per: 'month' } },
    { ...job, id: 'newest', k: 'a', t: { en: 'Latest' }, pub: '2026-11-28', hol: 110 },
    { ...job, id: 'highest-pay', k: 'a', t: { en: 'Higher pay' }, p: { min: 3000000, per: 'year' }, hol: 100 },
    { ...job, id: 'most-days', k: 'a', t: { en: 'More days off' }, hol: 130 },
    { ...job, id: 'hourly-low', k: 'a', m: 'part_time', t: { en: 'Below threshold' }, p: { per: 'hour', min: 1150, max: 1800 } },
    { ...job, id: 'hourly-exact', k: 'a', m: 'part_time', t: { en: 'At threshold' }, p: { per: 'hour', min: 1200, max: 1700 } },
    { ...job, id: 'hourly-high', k: 'a', m: 'part_time', t: { en: 'Higher minimum' }, p: { per: 'hour', min: 1400, max: 1500 } },
    { ...job, id: 'hourly-max-only', k: 'a', m: 'part_time', t: { en: 'Maximum only' }, p: { per: 'hour', max: 2000 } },
    { ...job, id: 'daily', k: 'a', m: 'part_time', t: { en: 'Daily pay' }, p: { per: 'day', min: 8000 } },
    { ...job, id: 'monthly-low', k: 'a', t: { en: 'Monthly range below threshold' }, p: { per: 'month', min: 210000, max: 400000 } },
    { ...job, id: 'yearly-low', k: 'a', t: { en: 'Yearly range below threshold' }, p: { per: 'year', min: 2400000, max: 4800000 } },
    { ...job, id: 'monthly-exact', k: 'a', t: { en: 'Monthly at threshold' }, p: { per: 'month', min: 220000, max: 300000 } },
    { ...job, id: 'monthly-max-only', k: 'a', t: { en: 'Monthly maximum only' }, p: { per: 'month', max: 600000 } },
  ] }));
  await sortPage.goto(BASE + '/en/jobs/search/');
  const titles = sortPage.locator('#jresults article h3');
  await titles.first().waitFor();
  if (await titles.first().textContent() !== 'Featured') problems.push('job search: default sort must put featured jobs first');
  await sortPage.evaluate(() => {
    window.resultRefreshes = 0;
    new MutationObserver(records => {
      window.resultRefreshes += records.filter(record => record.removedNodes.length > 0).length;
    }).observe(document.getElementById('jresults'), { childList: true });
  });
  for (const [sort, title] of [['new', 'Latest'], ['pay', 'Higher pay'], ['hol', 'More days off']]) {
    const previousRefreshes = await sortPage.evaluate(() => window.resultRefreshes);
    await sortPage.locator('[name="sort"]').selectOption(sort);
    if (await titles.first().textContent() !== title) problems.push(`job search: ${sort} sort must compare all jobs`);
    if (await sortPage.evaluate(() => window.resultRefreshes) !== previousRefreshes + 1) {
      problems.push(`job search: changing sort to ${sort} must refresh results only once`);
    }
  }
  await sortPage.locator('#jobsearch [name="kw"]').fill('toyama　latest company');
  if (JSON.stringify(await titles.allTextContents()) !== JSON.stringify(['Latest'])) {
    problems.push('job search: separate keywords must match across listing fields');
  }
  await sortPage.goto(BASE + '/en/jobs/search/?emp=part_time&pay=hour-1200&sort=hourly');
  await titles.first().waitFor();
  const wageFilter = sortPage.locator('#jobsearch select[name="pay"]');
  if (await wageFilter.inputValue() !== 'hour-1200' ||
      JSON.stringify(await titles.allTextContents()) !== JSON.stringify(['Higher minimum', 'At threshold'])) {
    problems.push('job search: hourly filters and sorting must use the stated minimum and preserve employment filters');
  }
  await sortPage.reload();
  await titles.first().waitFor();
  if (new URL(sortPage.url()).searchParams.get('pay') !== 'hour-1200' ||
      await sortPage.locator('header .lang a[data-lang="vi"]').evaluate(link => new URL(link.href).searchParams.get('pay')) !== 'hour-1200') {
    problems.push('job search: the hourly threshold must survive reload and language switching');
  }
  await sortPage.goto(BASE + '/en/jobs/search/?pay=220000&sort=pay');
  await titles.first().waitFor();
  if (await wageFilter.inputValue() !== '220000' ||
      JSON.stringify(await titles.allTextContents()) !== JSON.stringify(['Higher pay', 'Monthly at threshold'])) {
    problems.push('job search: monthly threshold and sorting must use the minimum for monthly and yearly pay');
  }
} catch (error) {
  problems.push(`job search sort: ${error.message}`);
} finally {
  await sortPage.close();
}

const chipPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  const job = { k: 'a', c: 'other', r: 'toyama_city', m: 'full_time', e: 'Example Company', u: 'https://example.com/jobs' };
  await chipPage.route('**/data/jobs.json*', route => route.fulfill({ json: [
    { ...job, id: 'with-housing', t: 'Housing job', hs: 1 }, { ...job, id: 'no-housing', t: 'Other job' },
  ] }));
  await chipPage.goto(BASE + '/en/jobs/search/?housing=1&bonus=1');
  await chipPage.locator('#jactive .jx').first().waitFor();
  if (!await chipPage.locator('#jmoreopts').evaluate(d => d.open)) problems.push('job search: More conditions must open when one of its conditions is set');
  await chipPage.locator('#jactive .jx[data-k="bonus"]').click();
  await chipPage.locator('#jactive .jx[data-k="housing"]').click();
  await chipPage.waitForFunction(() => document.querySelectorAll('#jresults article').length === 2);
  if (new URL(chipPage.url()).search || !await chipPage.locator('#jactive').isHidden()) problems.push('job search: removing condition chips must clear the conditions');
} catch (error) {
  problems.push(`job search chips: ${error.message}`);
} finally {
  await chipPage.close();
}
const moreJobsPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  const jobs = Array.from({ length: 31 }, (_, i) => ({
    id: 'batch-' + i, k: 'c', c: 'other', r: 'toyama_city', m: 'part_time',
    e: 'Example Company', t: { en: 'Listing ' + (i + 1) }, u: 'https://example.com/jobs',
  }));
  await moreJobsPage.route('**/data/jobs.json*', route => route.fulfill({ json: jobs }));
  await moreJobsPage.goto(BASE + '/en/jobs/search/');
  const more = moreJobsPage.locator('#jmore');
  await more.waitFor();
  await more.focus();
  await moreJobsPage.keyboard.press('Enter');
  const headings = moreJobsPage.locator('#jresults article h3');
  if (await headings.count() !== 31 || await headings.last().textContent() !== 'Listing 31' ||
      !await headings.last().evaluate(heading => document.activeElement === heading) || await more.isVisible()) {
    problems.push('job search: loading the final batch must focus the first added result');
  }
} catch (error) {
  problems.push(`job search pagination: ${error.message}`);
} finally {
  await moreJobsPage.close();
}

for (const denyWrites of [false, true]) {
  const savedPage = await b.newPage({ viewport: { width: 375, height: 800 } });
  try {
    await savedPage.route('**/data/jobs.json*', route => route.fulfill({ json: [{
      id: 'saved-fixture', k: 'c', c: 'other', r: 'toyama_city', m: 'part_time',
      e: 'Test Company', t: { en: 'Saved fixture' }, u: 'https://example.com/jobs',
    }] }));
    await savedPage.addInitScript(deny => {
      const key = 'lwt-saved-jobs';
      if (!deny) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, '{}');
        return;
      }
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key) throw new DOMException('Storage denied', 'QuotaExceededError');
        return setItem.call(this, name, value);
      };
    }, denyWrites);
    await savedPage.goto(BASE + '/en/jobs/');
    await savedPage.locator('main a[href="/en/jobs/search/?saved=1"]').click();
    const savedOnly = savedPage.locator('#jobsearch [name="saved"]');
    const emptySaved = savedPage.locator('#jcount').getByText('You have no saved jobs.', { exact: false });
    await emptySaved.waitFor({ timeout: 5000 });
    if (!await savedOnly.isChecked()) problems.push('saved jobs: the link must open the saved-only view');
    await savedPage.locator('#jclear').click();
    const save = savedPage.locator('button.save');
    await save.click({ timeout: 5000 });
    await savedOnly.check();
    await save.waitFor({ timeout: 5000 });
    if (await save.getAttribute('aria-pressed') !== 'true' ||
        await save.textContent() !== (denyWrites ? '★ Saved on this page only' : '★ Saved')) {
      problems.push('saved jobs: saving must work with old data and indicate temporary saving when storage is blocked');
    }
    if (!denyWrites) {
      await savedPage.reload();
      if (await save.getAttribute('aria-pressed') !== 'true') {
        problems.push('saved jobs: saved listings must stay available after reload when storage is available');
      }
    }
    await save.click();
    if (await save.count() !== 0 || !await savedPage.locator('#jcount:focus').count()) {
      problems.push('saved jobs: unsaving in the saved-only view must remove the listing and focus the result count');
    }
  } catch (error) {
    problems.push(`saved jobs: ${error.message}`);
  } finally {
    await savedPage.close();
  }
}

const entryPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  const job = { k: 'c', c: 'other', r: 'toyama_city', m: 'part_time',
    e: 'Example Company', u: 'https://example.com/jobs' };
  await entryPage.route('**/data/jobs.json*', route => route.fulfill({ json: [
    { ...job, id: 'match', t: { en: 'Matching job' } },
    { ...job, id: 'other-city', r: 'takaoka', t: { en: 'Other city' } },
    { ...job, id: 'other-employment', m: 'full_time', t: { en: 'Other employment' } },
  ] }));
  await entryPage.goto(BASE + '/en/');
  const homeSearch = entryPage.locator('.hfind');
  const layout = await homeSearch.evaluate(form => {
    const rect = selector => form.querySelector(selector).getBoundingClientRect();
    // 2026-12-18 home redesign: the home form has keyword, job type and city (no employment type)
    const hero = document.querySelector('.hero3').getBoundingClientRect();
    return rect('[name="city"]').width > 0 && hero.bottom <= form.getBoundingClientRect().top &&
      Array.from(form.querySelectorAll('input, select')).every(field => field.labels.length === 1);
  });
  if (!layout) problems.push('homepage: the job search form must have labeled fields and come after the hero');
  await homeSearch.locator('[name="city"]').selectOption('toyama_city');
  await homeSearch.locator('[name="cat"]').selectOption('other');
  await homeSearch.locator('button[type="submit"]').click();
  const results = entryPage.locator('#jresults article h3');
  await results.first().waitFor();
  if (JSON.stringify((await results.allTextContents()).sort()) !== JSON.stringify(['Matching job', 'Other employment'])) {
    problems.push('job search: homepage must transfer both city and job type');
  }
  const resultHeading = entryPage.getByRole('heading', { level: 2, name: 'Search results' });
  if (!await resultHeading.isVisible() ||
      !await resultHeading.evaluate(heading => (heading.closest('.rhead') || heading).nextElementSibling?.id === 'jcount')) {
    problems.push('job search: a level-two heading must introduce the results before job titles');
  }
  // On a tall phone the results already start on the first screen, so the shortcut only shows on a short one
  await entryPage.setViewportSize({ width: 375, height: 520 });
  await entryPage.evaluate(() => window.scrollTo(0, 0));
  const jump = entryPage.locator('#jfloat');
  await jump.waitFor();
  await jump.focus();
  await entryPage.keyboard.press('Enter');
  const jumpSucceeded = await entryPage.locator('#jcount').evaluate(target => {
    const header = document.querySelector('header').getBoundingClientRect();
    const top = target.getBoundingClientRect().top;
    return document.activeElement === target && top >= header.bottom && top < innerHeight;
  });
  if (!jumpSucceeded) problems.push('job search: keyboard shortcut must focus results below the sticky header');
  await entryPage.goto(BASE + '/en/jobs/toyama-city/');
  await entryPage.locator('a[href="/en/jobs/search/?city=toyama_city"]').click();
  await results.first().waitFor();
  if (await entryPage.locator('#jobsearch [name="city"]').inputValue() !== 'toyama_city' ||
      JSON.stringify((await results.allTextContents()).sort()) !== JSON.stringify(['Matching job', 'Other employment'])) {
    problems.push('job search: area listings must transfer the city');
  }
} catch (error) {
  problems.push(`job search entry points: ${error.message}`);
} finally {
  await entryPage.close();
}
const contentSearch = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  const wages = { en: 'not getting paid', easy: 'きゅうりょうが もらえない', ja: '給料がもらえない',
    vi: 'chua duoc tra luong', id: 'gaji belum dibayar' };
  for (const lang of LANGS) {
    await contentSearch.goto(BASE + `/${lang}/`);
    await contentSearch.locator(`.home-actions a[href="/${lang}/search/"]`).click();
    const form = contentSearch.locator('#content-search');
    const input = form.locator('input[type="search"]');
    const firstExample = form.locator('button[data-search-example]').first();
    await firstExample.click();
    if (await input.inputValue() !== await firstExample.getAttribute('data-search-example') ||
        await contentSearch.locator('#content-results article:visible h2 a').first().getAttribute('href') !== `/${lang}/guides/help-in-your-language/`) {
      problems.push(`${lang}: tapping a search example should search for its phrase`);
    }
    await input.fill(wages[lang]);
    await input.press('Enter');
    const results = contentSearch.locator('#content-results article:visible');
    if (await results.first().locator('h2 a').getAttribute('href') !== `/${lang}/guides/help-in-your-language/` ||
        new URL(contentSearch.url()).search) {
      problems.push(`${lang}: content search must find wage help without putting the query in the URL`);
    }
    const types = form.locator('input[name="content-type"]');
    await types.filter({ visible: true }).first().press('ArrowDown');
    if (await results.count() === 0 ||
        await contentSearch.locator('#content-results article[data-content-type="news"]:visible').count()) {
      problems.push(`${lang}: guides filter must retain matching guides and hide news`);
    }
    await input.fill('');
    const guides = contentSearch.locator('#content-results article[data-content-type="guides"]');
    if (await results.count() !== await guides.count() ||
        !await form.locator('input[value="guides"]').isChecked()) {
      problems.push(`${lang}: clearing the search field must restore all guides and keep the selected type`);
    }
    await input.fill(wages[lang]);
    await input.press('Enter');
    await form.locator('input[value="news"]').check();
    if (await contentSearch.locator('#content-results article[data-content-type="guides"]:visible').count() ||
        await input.inputValue() !== wages[lang]) {
      problems.push(`${lang}: switching article type must retain the query and hide other types`);
    }
    await form.locator('button[type="reset"]').click();
    await contentSearch.locator('#content-results article[data-content-type="news"]:visible').first().waitFor();
    if (!await form.locator('input[value=""]').isChecked() || await input.inputValue() !== '') {
      problems.push(`${lang}: clearing search must reset the type and the query`);
    }
    const newsExample = form.locator('button[data-search-type="news"]');
    await form.locator('input[value="guides"]').check();
    await newsExample.click();
    const newsPhrase = await newsExample.getAttribute('data-search-example');
    const matchedAliases = await results.evaluateAll(cards => cards.map(card => card.dataset.aliases));
    if (!await form.locator('input[value="news"]').isChecked() ||
        await input.inputValue() !== newsPhrase || !matchedAliases.some(aliases => aliases.startsWith(newsPhrase))) {
      problems.push(`${lang}: the current news example must show the article from the guides filter`);
    }
    await firstExample.click();
    if (!await form.locator('input[value="guides"]').isChecked() ||
        !await results.locator(`a[href="/${lang}/guides/help-in-your-language/"]`).isVisible()) {
      problems.push(`${lang}: a guide example must show its guide from the news filter`);
    }
    await form.locator('button[type="reset"]').click();
    await contentSearch.locator('#content-results article[data-content-type="news"]:visible').first().waitFor();
    // What readers really type, as words or as a sentence, and the page that should come first (tools/search_queries.json).
    const wrong = await contentSearch.evaluate(([expected, prefix]) => {
      const f = document.getElementById('content-search'), i = f.querySelector('input[type=search]'), out = [];
      for (const [q, page] of Object.entries(expected)) {
        i.value = q;
        f.dispatchEvent(new Event('submit', { cancelable: true }));
        const first = document.querySelector('#content-results article:not([hidden]) h2 a');
        if (first?.getAttribute('href') !== prefix + page) out.push(`"${q}" gives ${first?.getAttribute('href') || 'nothing'}, not ${page}`);
      }
      return out;
    }, [SEARCH_QUERIES[lang], '/' + lang]);
    wrong.forEach((x) => problems.push(`${lang}: content search ${x}`));
    if (lang === 'ja' || lang === 'easy') {
      const queries = lang === 'ja' ? ['富山　転校'] : ['とやま がっこう', 'とやまにきたばかり'];
      const guide = results.locator(`a[href="/${lang}/guides/first-steps-in-toyama/"]`);
      for (const query of queries) {
        await input.fill(query);
        await input.press('Enter');
        if (!await guide.isVisible()) problems.push(`${lang}: newcomer guide must match ${query}`);
      }
    }
    if (lang === 'ja') {
      await input.fill('水道が凍った');
      await input.press('Enter');
      if (!(await results.first().locator('h2 a').getAttribute('href')).endsWith('/2026-11-29-toyama-frozen-water-pipes/') ||
          !await results.first().locator('time[datetime="2026-11-29"]').isVisible()) {
        problems.push('content search: frozen pipes query must find the news article');
      }
      await input.fill('query-with-no-matches-92658');
      await input.press('Enter');
      if (await results.count() || !await contentSearch.locator('#content-status').textContent() ||
          !await contentSearch.locator('main .btns a[href="/ja/guides/help-in-your-language/"]').isVisible()) {
        problems.push('content search: no results must show guidance and a route to help');
      }
      await form.locator('button[type="reset"]').click();
      await results.first().waitFor();
    }
    for (const section of ['guides', 'news']) {
      const searchPath = `/${lang}/search/?type=${section}`;
      await contentSearch.goto(BASE + `/${lang}/${section}/`);
      await contentSearch.locator(`main a[href="${searchPath}"]`).click();
      await form.waitFor();
      const scopedResults = contentSearch.locator(`#content-results article[data-content-type="${section}"]:visible`);
      const scopedChoice = form.locator(`input[value="${section}"]`);
      if (!await scopedChoice.isChecked() || !await scopedResults.count() ||
          await results.count() !== await scopedResults.count()) {
        problems.push(`${lang}: entering from ${section} must show only results of that type`);
      }
      await input.fill(wages[lang]);
      await input.press('Enter');
      if (new URL(contentSearch.url()).search !== `?type=${section}`) {
        problems.push(`${lang}: only the article type should remain in the search URL`);
      }
      const otherLang = LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length];
      const alternatePath = `/${otherLang}/search/?type=${section}`;
      const alternate = contentSearch.locator(`header .lang a[data-lang="${otherLang}"]`);
      if (await alternate.getAttribute('href') !== alternatePath) {
        problems.push(`${lang}: the language link must only carry the article type`);
      }
      await contentSearch.locator('header .lang summary').click();
      await Promise.all([
        contentSearch.waitForURL(url => url.pathname === `/${otherLang}/search/`),
        alternate.press('Enter'),
      ]);
      await form.waitFor();
      if (new URL(contentSearch.url()).pathname !== `/${otherLang}/search/` ||
          !await scopedChoice.isChecked() || await input.inputValue() !== '' ||
          !await scopedResults.count() || await results.count() !== await scopedResults.count()) {
        problems.push(`${lang}: switching language must keep ${section} without transferring the search phrase`);
      }
      await form.locator('button[type="reset"]').click();
      await contentSearch.waitForURL(url => !url.search);
      if (await contentSearch.locator(`header .lang a[data-lang="${lang}"]`).getAttribute('href') !== `/${lang}/search/`) {
        problems.push(`${lang}: clearing article type must also clear it from the language links`);
      }
      await contentSearch.reload();
      await form.waitFor();
      if (!await form.locator('input[value=""]').isChecked() ||
          await results.count() !== await contentSearch.locator('#content-results article').count()) {
        problems.push(`${lang}: clearing an index filter must restore all results after reloading`);
      }
    }
  }
} catch (error) {
  problems.push(`content search: ${error.message}`);
} finally {
  await contentSearch.close();
}

const newsPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  for (const lang of LANGS) {
    await newsPage.goto(BASE + `/${lang}/news/`);
    const filter = newsPage.locator('[data-news-filter]');
    const articles = newsPage.locator('[data-news-topic]');
    await filter.waitFor();
    const total = await articles.count();
    const topicButton = filter.locator('button[data-topic]:not([data-topic=""])').first();
    const topic = await topicButton.getAttribute('data-topic');
    await topicButton.focus();
    await newsPage.keyboard.press('Enter');
    const shown = await newsPage.locator('[data-news-topic]:visible').count();
    if (shown < 1 || shown >= total ||
        await newsPage.locator(`[data-news-topic="${topic}"]:visible`).count() !== shown ||
        new URL(newsPage.url()).searchParams.get('topic') !== topic ||
        await topicButton.getAttribute('aria-pressed') !== 'true') {
      problems.push(`${lang}: news topic must show only matching articles and set the URL`);
    }
    await newsPage.reload();
    if (await newsPage.locator('[data-news-topic]:visible').count() !== shown) {
      problems.push(`${lang}: news topic must survive a reload`);
    }
    const article = newsPage.locator('[data-news-topic]:visible h2 a').first();
    await article.click();
    const articleTopic = newsPage.locator(`.tag[href="/${lang}/news/?topic=${topic}"]`);
    await articleTopic.click();
    await filter.waitFor();
    if (await newsPage.locator('[data-news-topic]:visible').count() !== shown) {
      problems.push(`${lang}: article topic should return to the matching list`);
    }
    const otherLang = LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length];
    const alternate = newsPage.locator(`header .lang a[data-lang="${otherLang}"]`);
    await newsPage.locator('header .lang summary').click();
    await Promise.all([
      newsPage.waitForURL(url => url.pathname === `/${otherLang}/news/`),
      alternate.press('Enter'),
    ]);
    await filter.waitFor();
    if (new URL(newsPage.url()).pathname !== `/${otherLang}/news/` ||
        await topicButton.getAttribute('aria-pressed') !== 'true' ||
        await newsPage.locator('[data-news-topic]:visible').count() !== shown) {
      problems.push(`${lang}: switching news language must preserve the current topic`);
    }
    const returnLink = newsPage.locator(`header .lang a[data-lang="${lang}"]`);
    await filter.locator('button[data-topic=""]').click();
    if (await returnLink.getAttribute('href') !== `/${lang}/news/`) {
      problems.push(`${lang}: clearing the news topic must clear it from the language links`);
    }
    await newsPage.goBack();
    if (await returnLink.getAttribute('href') !== `/${lang}/news/?topic=${topic}`) {
      problems.push(`${lang}: back navigation must restore the news topic to language links`);
    }
  }
} catch (error) {
  problems.push(`news topic filter: ${error.message}`);
} finally {
  await newsPage.close();
}

const sharePage = await b.newPage();
try {
  const article = pages.find(url => /^\/en\/news\/[^/]+\/$/.test(url));
  await sharePage.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async value => {
        if (!window.allowCopy) throw new Error('Clipboard denied');
        window.copiedLink = value;
      } },
    });
  });
  await sharePage.goto(BASE + article);
  const copy = sharePage.locator('[data-copy]');
  const field = sharePage.locator('#article-url');
  const status = sharePage.locator('[data-copy-status]');
  const canonical = await sharePage.locator('link[rel="canonical"]').getAttribute('href');
  await sharePage.evaluate(() => { window.allowCopy = true; });
  await copy.click();
  await sharePage.waitForFunction(() => window.copiedLink);
  if (await sharePage.evaluate(() => window.copiedLink) !== canonical ||
      await status.textContent() !== 'Link copied' || await field.isVisible()) {
    problems.push('article sharing: copy must use the canonical URL and announce success');
  }
  await sharePage.evaluate(() => { window.allowCopy = false; });
  await copy.click();
  await field.waitFor();
  const selected = await field.evaluate(input => document.activeElement === input &&
    input.selectionStart === 0 && input.selectionEnd === input.value.length);
  if (!selected || await field.inputValue() !== canonical || !await status.textContent()) {
    problems.push('article sharing: clipboard failure must expose and select the article URL');
  }
} catch (error) {
  problems.push(`article sharing: ${error.message}`);
} finally {
  await sharePage.close();
}

const guideSharePage = await b.newPage();
try {
  await guideSharePage.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async value => {
        if (!window.allowCopy) throw new Error('Clipboard denied');
        window.copiedLink = value;
      } },
    });
  });
  await guideSharePage.goto(BASE + '/en/guides/permanent-residence/');
  const heading = await guideSharePage.locator('#h-share').textContent();
  const copy = guideSharePage.locator('[data-copy]');
  const field = guideSharePage.locator('#article-url');
  const status = guideSharePage.locator('[data-copy-status]');
  const canonical = await guideSharePage.locator('link[rel="canonical"]').getAttribute('href');
  if (heading !== 'Share this guide' ||
      !await guideSharePage.locator('a[data-cta="share_facebook"]').count() ||
      !await guideSharePage.locator('a[data-cta="share_line"]').count() ||
      !await guideSharePage.locator('[data-cta="share_copy"]').count() ||
      !await guideSharePage.locator('a[data-cta="guide_more"]').count() ||
      !await guideSharePage.locator('a[data-cta="guide_help"]').isVisible() ||
      !await guideSharePage.locator('a[data-cta="follow_facebook"]').count()) {
    problems.push('guide sharing: share, follow, more guides and help CTAs must be present');
  }
  await guideSharePage.evaluate(() => { window.allowCopy = true; });
  await copy.click();
  await guideSharePage.waitForFunction(() => window.copiedLink);
  if (await guideSharePage.evaluate(() => window.copiedLink) !== canonical ||
      await status.textContent() !== 'Link copied' || await field.isVisible()) {
    problems.push('guide sharing: copy must use the canonical URL and announce success');
  }
} catch (error) {
  problems.push(`guide sharing: ${error.message}`);
} finally {
  await guideSharePage.close();
}

const pageShareChecks = [
  ['/en/help/', 'Share this page'],
  ['/en/help/sick/', 'Share this page'],
  ['/en/perks/', 'Share this page'],
  ['/en/news/', 'Share this page'],
  ['/en/students/', 'Share this page'],
  ['/en/guides/', 'Share this page'],
  ['/en/jobs/', 'Share this page'],
  ['/ja/help/', 'このページをシェア'],
  ['/ja/students/', 'このページをシェア'],
  ['/ja/guides/', 'このページをシェア'],
  ['/about/', 'このページをシェア'],
  ['/partners/', 'このページをシェア'],
  ['/business/', 'このページを共有する'],
  ['/business/column/', 'このページを共有する'],
  ['/business/column/2026-12-22-residence-renewal-change-company-docs/', 'このページを共有する'],
];
for (const [url, headingWanted] of pageShareChecks) {
  const pageShare = await b.newPage();
  try {
    await pageShare.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async value => {
          if (!window.allowCopy) throw new Error('Clipboard denied');
          window.copiedLink = value;
        } },
      });
    });
    await pageShare.goto(BASE + url);
    const heading = await pageShare.locator('#h-share').textContent();
    const copy = pageShare.locator('[data-copy]');
    const field = pageShare.locator('#article-url');
    const status = pageShare.locator('[data-copy-status]');
    const canonical = await pageShare.locator('link[rel="canonical"]').getAttribute('href');
    if (heading !== headingWanted ||
        !await pageShare.locator('a[data-cta="share_facebook"]').count() ||
        !await pageShare.locator('a[data-cta="share_line"]').count() ||
        !await pageShare.locator('[data-cta="share_copy"]').count() ||
        !await pageShare.locator('[data-cta="share_native"]').count() ||
        !await pageShare.locator('a[data-cta="follow_facebook"]').count()) {
      problems.push(`${url}: share, copy, native share and follow CTAs must be present`);
    }
    await pageShare.evaluate(() => { window.allowCopy = true; });
    await copy.click();
    await pageShare.waitForFunction(() => window.copiedLink);
    if (await pageShare.evaluate(() => window.copiedLink) !== canonical ||
        await field.isVisible()) {
      problems.push(`${url}: copy must use the canonical URL`);
    }
    if (url.startsWith('/en/') && await status.textContent() !== 'Link copied') {
      problems.push(`${url}: copy must announce success`);
    }
  } catch (error) {
    problems.push(`${url} sharing: ${error.message}`);
  } finally {
    await pageShare.close();
  }
}

const partnersKitPage = await b.newPage();
try {
  await partnersKitPage.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async value => {
        if (!window.allowCopy) throw new Error('Clipboard denied');
        window.copiedKit = value;
      } },
    });
  });
  await partnersKitPage.goto(BASE + '/partners/');
  const copy = partnersKitPage.locator('button[data-kit-copy="kit-web"]');
  const field = partnersKitPage.locator('#kit-web');
  const status = partnersKitPage.locator('#kit-web').locator('xpath=ancestor::*[contains(@class,"kit-copy")]').locator('[data-kit-status]');
  if (await copy.isHidden() || await copy.getAttribute('data-cta') !== 'partners_copy_web') {
    problems.push('partners kit: the website blurb copy button must be visible and tagged for CTA measurement');
  }
  await partnersKitPage.evaluate(() => { window.allowCopy = true; window.gtag = (...args) => { window.kitEvent = args; }; });
  await copy.click();
  await partnersKitPage.waitForFunction(() => window.copiedKit);
  const copied = await partnersKitPage.evaluate(() => window.copiedKit);
  const event = await partnersKitPage.evaluate(() => window.kitEvent);
  if (!copied.includes('https://liveworktoyama.com/') || await status.textContent() !== 'コピーしました。') {
    problems.push('partners kit: copy must place the website blurb on the clipboard and announce success');
  }
  if (event?.[0] !== 'event' || event[1] !== 'cta_click' || event[2].cta !== 'partners_copy_web' ||
      Object.keys(event[2]).some(key => !['cta', 'transport_type'].includes(key))) {
    problems.push('partners kit: copy clicks must send only the existing non-PII cta_click payload');
  }
  await partnersKitPage.evaluate(() => { window.allowCopy = false; window.copiedKit = ''; });
  await copy.click();
  const selected = await field.evaluate(area => document.activeElement === area &&
    area.selectionStart === 0 && area.selectionEnd === area.value.length);
  if (!selected || !await status.textContent()) {
    problems.push('partners kit: clipboard failure must expose and select the blurb text');
  }
  const htmlCopy = partnersKitPage.locator('button[data-kit-copy="kit-html"]');
  await partnersKitPage.evaluate(() => { window.allowCopy = true; });
  await htmlCopy.click();
  await partnersKitPage.waitForFunction(() => window.copiedKit && window.copiedKit.includes('<a href="https://liveworktoyama.com/"'));
  if (!(await partnersKitPage.locator('#kit-html').inputValue()).includes('<a href="https://liveworktoyama.com/"')) {
    problems.push('partners kit: HTML link sample must be copyable as real markup');
  }
} catch (error) {
  problems.push(`partners kit: ${error.message}`);
} finally {
  await partnersKitPage.close();
}

for (const lang of ['vi', 'id', 'ja']) {
  const article = pages.find(url => /^\/en\/news\/[^/]+\/$/.test(url));
  const alternate = article.replace('/en/', `/${lang}/`);
  const reader = await b.newPage({ viewport: { width: 375, height: 800 }, locale: `${lang}-${{ vi: 'VN', id: 'ID', ja: 'JP' }[lang]}`,
    colorScheme: 'dark' });
  try {
    await reader.goto(BASE + article);
    const banner = reader.locator('[data-article-language]');
    const link = banner.locator('a:visible');
    const close = banner.getByRole('button');
    if (await link.count() !== 1 || await link.getAttribute('href') !== alternate ||
        await link.getAttribute('lang') !== lang || (await link.boundingBox()).height < 44 ||
        (await close.boundingBox()).height < 44) {
      problems.push(`article language: ${lang} must link to the corresponding translation with accessible touch targets`);
    }
    await link.evaluate(anchor => {
      anchor.addEventListener('click', event => event.preventDefault(), { once: true });
      window.gtag = (...args) => { window.languageEvent = args; };
    });
    await link.press('Enter');
    const event = await reader.evaluate(() => window.languageEvent);
    if (event?.[0] !== 'event' || event[1] !== 'cta_click' || event[2].cta !== `lang_suggest_${lang}`) {
      problems.push(`article language: ${lang} must use the existing CTA event`);
    }
    await close.press('Enter');
    await reader.locator('#article-title:focus').waitFor({ timeout: 5000 });
    await reader.reload();
    if (await banner.isVisible()) problems.push(`article language: persist dismissal for ${lang}`);
    await reader.goto(BASE + alternate);
    if (await banner.isVisible()) problems.push(`article language: skip the current language ${lang}`);
  } catch (error) {
    problems.push(`article language ${lang}: ${error.message}`);
  } finally {
    await reader.close();
  }
}

const contactPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  await contactPage.addInitScript(() => {
    HTMLAnchorElement.prototype.click = function () { window.contactDraft = this.href; };
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async () => { throw new Error('Clipboard unavailable'); },
    } });
  });
  await contactPage.goto(BASE + '/business/#contact-biz');
  const form = contactPage.locator('#contact-biz form');
  const openDraft = form.getByRole('button', { name: 'メールアプリで下書きを開く' });
  const select = form.getByLabel('お問い合わせの種類（必須）');
  const message = form.locator('#contact-message');
  const hiringCategory = '外国人材の採用・受け入れの相談';
  if (await select.inputValue() !== hiringCategory) {
    problems.push('contact form: hiring must be the default category when no query is given');
  }
  await openDraft.click();
  if (await form.evaluate(element => element.checkValidity()) ||
      await contactPage.evaluate(() => window.contactDraft)) {
    problems.push('contact form: a category and message must be required before opening an email draft');
  }
  const category = '掲載内容の修正・削除';
  const body = '内容を確認してください。\nhttps://example.com/?x=1&y=2#ref';
  await select.selectOption({ label: category });
  await form.getByLabel('企業・団体名（任意）').fill('テスト & Co.');
  await message.fill(body);
  await openDraft.click();
  const draft = new URL(await contactPage.evaluate(() => window.contactDraft));
  if (draft.protocol !== 'mailto:' || draft.pathname !== 'info@liveworktoyama.com' ||
      draft.searchParams.get('subject') !== '【Live & Work Toyama】' + category ||
      draft.searchParams.get('body') !== '企業・団体名：テスト & Co.\r\n\r\n' + body.replace('\n', '\r\n') ||
      new URL(contactPage.url()).search) {
    problems.push('contact form: email draft must encode the selected category and the original message');
  }
  if (!await form.locator('[role="status"]').textContent().then(text => text.includes('送信を押してください'))) {
    problems.push('contact form: opening a draft must tell the user to press send in the mail app');
  }
  await form.getByRole('button', { name: '件名と本文をコピー' }).click();
  const copy = form.getByLabel('コピー用の件名と本文');
  if (!await copy.isVisible() || !(await copy.inputValue()).endsWith(body) ||
      !await copy.evaluate(field => document.activeElement === field && field.selectionEnd === field.value.length)) {
    problems.push('contact form: users must be able to copy the draft manually when clipboard access fails');
  }
  const planField = form.getByLabel('相談したいプラン（任意）');
  const planLinks = [
    ['このプランについて相談する', 'trial'],
    ['お試しプランを相談する', 'trial'],
    ['採用スタートパックを相談する', 'starter'],
    ['留学生アルバイト採用プランを相談する', 'students'],
  ];
  for (const [name, plan] of planLinks) {
    await contactPage.getByRole('link', { name, exact: true }).press('Enter');
    if (await select.inputValue() !== hiringCategory || await planField.inputValue() !== plan ||
        !await planField.isVisible() || await message.inputValue() !== body) {
      problems.push(`contact form: ${name} must carry the plan and retain the existing draft text`);
    }
  }
  await openDraft.click();
  const planDraft = new URL(await contactPage.evaluate(() => window.contactDraft));
  const planLine = '相談したいプラン：留学生アルバイト採用プラン';
  if (planDraft.searchParams.get('subject') !== '【Live & Work Toyama】' + hiringCategory ||
      !planDraft.searchParams.get('body').includes(planLine + '\r\n\r\n')) {
    problems.push('contact form: the mail draft must carry the selected plan');
  }
  await form.getByRole('button', { name: '件名と本文をコピー' }).click();
  if (!(await copy.inputValue()).includes(planLine + '\n\n')) {
    problems.push('contact form: the webmail copy must carry the selected plan');
  }
  await contactPage.getByRole('button', { name: 'メールアドレスをコピー' }).click();
  if (!await contactPage.locator('[data-copy-email-status]').textContent().then(text => text.includes('コピー'))) {
    problems.push('contact form: users must be able to copy the email address when clipboard access fails');
  }
  await contactPage.goto(BASE + '/business/?contact=hiring&company=' + encodeURIComponent('テスト株式会社') + '#contact-biz');
  if (await select.inputValue() !== hiringCategory ||
      await form.getByLabel('企業・団体名（任意）').inputValue() !== 'テスト株式会社' ||
      !await planField.isVisible()) {
    problems.push('contact form: contact=hiring and company must preselect hiring and fill the company name');
  }
  await contactPage.goto(BASE + '/business/?contact=job#contact-biz');
  if (await select.inputValue() !== hiringCategory || !await planField.isVisible()) {
    problems.push('contact form: contact=job must preselect the hiring category for job-listing questions');
  }
  await message.fill(body);
  await planField.selectOption('');
  await openDraft.click();
  const optionalDraft = new URL(await contactPage.evaluate(() => window.contactDraft));
  if (optionalDraft.searchParams.get('body').includes('相談したいプラン：')) {
    problems.push('contact form: users must be able to remove the plan from a draft');
  }
  await planField.selectOption('trial');
  await select.selectOption({ label: category });
  await openDraft.click();
  const unrelatedDraft = new URL(await contactPage.evaluate(() => window.contactDraft));
  if (await planField.isVisible() || unrelatedDraft.searchParams.get('body').includes('相談したいプラン：')) {
    problems.push('contact form: unrelated inquiries must hide and omit the plan');
  }
  const entries = [
    ['/partners/', '学校・自治体との連携を相談する', '学校・自治体との連携の相談'],
    ['/about/', '掲載内容の修正・削除を依頼する', '掲載内容の修正・削除'],
    ['/about/', '意見・苦情を送る', 'サイトへのご意見・その他'],
    ['/business/', '広告・特典の掲載を相談する', '広告・特典の掲載の相談'],
    ['/ja/perks/', '広告・特典の掲載を相談する', '広告・特典の掲載の相談'],
  ];
  for (const [path, label, expected] of entries) {
    await contactPage.goto(BASE + path);
    await contactPage.getByRole('link', { name: label, exact: true }).click();
    await form.waitFor();
    if (new URL(contactPage.url()).hash !== '#contact-biz' ||
        await select.inputValue() !== expected || await planField.isVisible()) {
      problems.push(`contact form: ${label} must preselect its category`);
    }
    await select.selectOption({ label: hiringCategory });
    if (!await planField.isVisible()) problems.push('contact form: the preselected category must remain editable');
  }
} catch (error) {
  problems.push(`contact form: ${error.message}`);
} finally {
  await contactPage.close();
}

const employerCtaPage = await b.newPage({ viewport: { width: 375, height: 800 } });
try {
  const employerRoot = path.join(ROOT, 'ja', 'employers');
  const employerSlug = fs.readdirSync(employerRoot).find(name =>
    fs.existsSync(path.join(employerRoot, name, 'index.html')) &&
    fs.readFileSync(path.join(employerRoot, name, 'index.html'), 'utf8').includes('class="card bizcta"'));
  if (!employerSlug) {
    problems.push('employer CTA: no company page with the hiring contact box was found');
  } else {
    for (const lang of LANGS) {
      await employerCtaPage.goto(BASE + `/${lang}/employers/${employerSlug}/`);
      const box = employerCtaPage.locator('aside.bizcta');
      const primary = box.locator('a[data-cta="employer_biz"]');
      const mail = box.locator('a[data-cta="employer_mail"]');
      const href = await primary.getAttribute('href');
      const target = href ? new URL(href, BASE) : null;
      if (!await box.isVisible() || !target || target.pathname !== '/business/' ||
          target.searchParams.get('contact') !== 'hiring' || !target.searchParams.get('company') ||
          target.hash !== '#contact-biz' ||
          !(await mail.getAttribute('href') || '').startsWith('mailto:info@liveworktoyama.com')) {
        problems.push(`employer CTA ${lang}: company pages must lead to the business contact form, with email as a secondary link`);
      }
    }
    await employerCtaPage.goto(BASE + `/ja/employers/${employerSlug}/`);
    await employerCtaPage.locator('aside.bizcta a[data-cta="employer_biz"]').click();
    await employerCtaPage.locator('#contact-biz form').waitFor();
    const company = new URL(employerCtaPage.url()).searchParams.get('company');
    // the free check of a posting: from a job page to the form, with the company and the page filled in
    const jobRoot = path.join(ROOT, 'ja', 'jobs');
    const jobSlug = fs.readdirSync(jobRoot).find(name => fs.existsSync(path.join(jobRoot, name, 'index.html')) &&
      fs.readFileSync(path.join(jobRoot, name, 'index.html'), 'utf8').includes('data-cta="job_check"'));
    const formPage = await b.newPage({ viewport: { width: 375, height: 800 } });
    for (const [cta, type] of [['job_check', '求人票の無料チェック'], ['job_correction', '掲載内容の修正・削除']]) {
      await formPage.goto(BASE + `/ja/jobs/${jobSlug}/`);
      await formPage.locator(`a[data-cta="${cta}"]`).click();
      await formPage.locator('#contact-biz form').waitFor();
      if (await formPage.locator('[data-contact-type]').inputValue() !== type || !await formPage.locator('[data-contact-org]').inputValue() ||
          !(await formPage.locator('#contact-message').inputValue()).includes(`https://liveworktoyama.com/ja/jobs/${jobSlug}/`)) {
        problems.push(`job page ${cta}: the form must open with the category, the company and the page address`);
      }
    }
    await formPage.goto(BASE + '/business/?contact=check&page=' + encodeURIComponent('//example.com/ja/jobs/x/') + '#contact-biz');
    if (await formPage.locator('#contact-message').inputValue()) problems.push('contact form: only our own job and company pages may be filled in');
    await formPage.close();
    if (await employerCtaPage.locator('[data-contact-type]').inputValue() !== '外国人材の採用・受け入れの相談' ||
        await employerCtaPage.locator('[data-contact-org]').inputValue() !== company) {
      problems.push('employer CTA: the business form must keep the hiring category and the company name from the company page');
    }
  }
} catch (error) {
  problems.push(`employer CTA: ${error.message}`);
} finally {
  await employerCtaPage.close();
}

const keyboardPage = await b.newPage({ viewport: { width: 375, height: 800 }, javaScriptEnabled: false });
try {
  for (const url of ['/en/news/', '/en/guides/', '/en/jobs/', '/en/students/', '/business/', '/partners/', '/about/', '/my/', '/ja/perks/', '/en/perks/']) {
    await keyboardPage.goto(BASE + url);
    await keyboardPage.keyboard.press('Tab');
    await keyboardPage.keyboard.press('Enter');
    if (!await keyboardPage.locator('#main:focus').count()) problems.push(`${url}: skip link must focus main content`);
  }
  await keyboardPage.goto(BASE + '/missing-guide-ui-check/');
  for (const lang of LANGS) {
    const section = keyboardPage.locator(`main [data-error-lang="${lang}"]`);
    if (!await section.locator(`a[href="/${lang}/search/"]`).isVisible() ||
        !await section.locator(`a[href="/${lang}/"]`).isVisible()) {
      problems.push(`404: ${lang} recovery links must be available without JavaScript`);
    }
  }
  await keyboardPage.goto(BASE + '/business/');
  await keyboardPage.getByRole('link', { name: '求人ページの見本を見る' }).press('Enter');
  const preview = keyboardPage.locator('#trial-preview');
  if (new URL(keyboardPage.url()).hash !== '#trial-preview' ||
      !await keyboardPage.locator('#trial-preview:focus').count() ||
      !await preview.getByRole('heading', { name: 'やさしい日本語', exact: true }).isVisible() ||
      !await preview.locator('[lang="en"] dl').isVisible()) {
    problems.push('business page: the example must be reachable by keyboard and display both languages without JavaScript');
  }
  await preview.getByRole('link', { name: 'プランと料金を見る' }).press('Enter');
  const plans = keyboardPage.locator('#business-plans');
  const prices = plans.locator('.plan-price');
  if (new URL(keyboardPage.url()).hash !== '#business-plans' ||
      !await keyboardPage.locator('#business-plans:focus').count() ||
      await plans.getByRole('listitem').count() !== 9 ||
      await prices.count() !== 9 ||
      !await prices.evaluateAll(items => items.every(item => {
        const card = item.closest('.card');
        return item.getBoundingClientRect().height > 0 && card.scrollWidth <= card.clientWidth;
      }))) {
    problems.push('business page: all prices must fit their cards and be reachable from the sample without JavaScript');
  }
  await plans.getByRole('link', { name: 'プランについて相談する', exact: true }).press('Enter');
  if (new URL(keyboardPage.url()).hash !== '#contact-biz' ||
      !await keyboardPage.locator('#contact-biz:focus').count()) {
    problems.push('business page: the plans must lead directly to the contact section');
  }
  if (await keyboardPage.locator('[data-contact-form]').isVisible() ||
      !await keyboardPage.locator('#contact-biz a[href^="mailto:info@liveworktoyama.com"]').isVisible()) {
    problems.push('contact form: the email address must remain available without JavaScript');
  }
  if (!await keyboardPage.locator('#business-plans a[data-cta="biz_plans_cta"]').isVisible() ||
      !await keyboardPage.locator('#bizfloat').isVisible()) {
    problems.push('business page: the plans CTA and the mobile hearing button must remain available without JavaScript');
  }
  await keyboardPage.setViewportSize({ width: 1280, height: 800 });
  if (await keyboardPage.locator('#bizfloat').isVisible()) {
    problems.push('business page: the floating hearing button must stay hidden on a wide screen');
  }
  await keyboardPage.setViewportSize({ width: 375, height: 800 });
  await keyboardPage.goto(BASE + '/business/column/');
  if (!await keyboardPage.locator('#topic-hire').isVisible() ||
      !await keyboardPage.locator('#topic-pr').isVisible() ||
      await keyboardPage.locator('.col-topic-nav a.chip').count() !== 4 ||
      !await keyboardPage.locator('a[href="/business/column/2026-12-21-job-posting-for-foreign-workers/"]').first().isVisible() ||
      !await keyboardPage.locator('a[href="/business/column/2026-12-21-easy-japanese-safety-instructions/"]').first().isVisible() ||
      !await keyboardPage.locator('#topic-hire a[href="/business/column/2026-12-22-residence-renewal-change-company-docs/"]').isVisible() ||
      !await keyboardPage.locator('#topic-onboard a[href="/business/column/2026-12-22-company-housing-rental-management-toyama/"]').isVisible() ||
      !await keyboardPage.locator('#topic-retain a[href="/business/column/2026-12-22-foreign-staff-exit-checklist-toyama/"]').isVisible() ||
      !await keyboardPage.locator('#topic-retain a[href="/business/column/2026-12-22-year-end-tax-dependents-social-insurance-toyama/"]').isVisible() ||
      !await keyboardPage.locator('#topic-retain a[href="/business/column/2026-12-22-workers-comp-disaster-preparedness-toyama/"]').isVisible() ||
      !await keyboardPage.locator('#topic-pr a[href="/business/column/2026-12-22-multilingual-menu-pop-google-maps/"]').isVisible() ||
      !await keyboardPage.locator('#topic-pr a[href="/business/#ads-perks"]').isVisible() ||
      !await keyboardPage.locator('#topic-pr a[href="/ja/perks/"]').isVisible() ||
      !await keyboardPage.locator('#topic-pr a[href="/partners/"]').isVisible() ||
      !await keyboardPage.locator('#topic-pr a[href="/business/?contact=ads#contact-biz"]').isVisible()) {
    problems.push('business column index: topic groups, the new articles and the PR paths must be visible without JavaScript');
  }
  await keyboardPage.locator('.col-topic-nav a[href="#topic-retain"]').press('Enter');
  if (new URL(keyboardPage.url()).hash !== '#topic-retain' ||
      !await keyboardPage.locator('#topic-retain').isVisible()) {
    problems.push('business column index: topic chips must jump to the matching group');
  }
  await keyboardPage.goto(BASE + '/partners/');
  if (!await keyboardPage.locator('a[data-cta="partners_columns"]').isVisible() ||
      !await keyboardPage.locator('a[data-cta="partners_biz"]').isVisible()) {
    problems.push('partners page: column and business links must be visible without JavaScript');
  }
  await keyboardPage.goto(BASE + '/business/');
  if (!await keyboardPage.locator('#biz-columns').isVisible() ||
      !await keyboardPage.locator('#topic-hire a[href="/business/column/2026-12-21-job-posting-for-foreign-workers/"]').isVisible() ||
      !await keyboardPage.locator('#topic-hire a[href="/business/column/2026-12-22-residence-renewal-change-company-docs/"]').isVisible() ||
      !await keyboardPage.locator('#topic-onboard a[href="/business/column/2026-12-22-company-housing-rental-management-toyama/"]').isVisible() ||
      !await keyboardPage.locator('#topic-retain a[href="/business/column/2026-12-22-foreign-staff-exit-checklist-toyama/"]').isVisible() ||
      !await keyboardPage.locator('#topic-retain a[href="/business/column/2026-12-22-year-end-tax-dependents-social-insurance-toyama/"]').isVisible() ||
      !await keyboardPage.locator('#topic-retain a[href="/business/column/2026-12-22-workers-comp-disaster-preparedness-toyama/"]').isVisible() ||
      !await keyboardPage.locator('#topic-pr a[href="/business/column/2026-12-22-multilingual-menu-pop-google-maps/"]').isVisible() ||
      !await keyboardPage.locator('#topic-pr a[href="/business/#ads-perks"]').isVisible() ||
      !await keyboardPage.locator('a[data-cta="biz_columns_hearing"]').isVisible()) {
    problems.push('business page: grouped columns, the new articles, the PR paths and the hearing CTA must be visible without JavaScript');
  }
  await keyboardPage.goto(BASE + '/en/news/?topic=rules');
  if (await keyboardPage.locator('[data-news-filter]').isVisible() ||
      await keyboardPage.locator('[data-news-topic]:visible').count() !== await keyboardPage.locator('[data-news-topic]').count()) {
    problems.push('news index: all articles must remain available without JavaScript');
  }
  const newsDir = path.join(ROOT, '..', 'content', 'news');
  const newsMetadata = fs.readdirSync(newsDir, { withFileTypes: true }).filter(entry => entry.isDirectory())
    .map(({ name }) => ({ slug: name, ...JSON.parse(fs.readFileSync(path.join(newsDir, name, 'meta.json'), 'utf8')) }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug));
  for (const lang of LANGS) {
    for (const slug of ['bicycle-safety', 'help-in-your-language']) {
      await keyboardPage.goto(BASE + `/${lang}/guides/${slug}/`);
      const related = keyboardPage.locator('.guide-news');
      const expected = newsMetadata.filter(article => article.related?.includes(slug)).slice(0, 3)
        .map(article => [`/${lang}/news/${article.slug}/`, article.date]);
      const actual = await related.locator('li').evaluateAll(items => items.map(item => [
        item.querySelector('a').getAttribute('href'), item.querySelector('time').dateTime,
      ]));
      const accessibleLinks = await related.locator('a').evaluateAll(links => links.every(link =>
        link.textContent.trim() && link.getBoundingClientRect().height >= 44));
      if (JSON.stringify(actual) !== JSON.stringify(expected) || !accessibleLinks ||
          (await related.isVisible()) !== (expected.length > 0)) {
        problems.push(`${lang}/${slug}: show up to three dated, same-language related articles newest first without JavaScript`);
      }
    }
    const helpPath = `/${lang}/guides/help-in-your-language/`;
    await keyboardPage.goto(BASE + `/${lang}/`);
    if (!await keyboardPage.locator(`a[href="/${lang}/guides/first-steps-in-toyama/"]`).count()) {
      problems.push(`${lang}: the homepage must link to the newcomer guide`);
    }
    const help = keyboardPage.locator(`.hero3 a[href="/${lang}/help/"]`);
    const beforeSearch = await help.evaluate(link =>
      link.getBoundingClientRect().bottom < document.querySelector('.hfind').getBoundingClientRect().top);
    if (!beforeSearch) problems.push(`${lang}: the help button should appear before the job search form on mobile`);
    for (const cat of ['sick', 'accident', 'snow-disaster', 'work', 'housing', 'visa', 'money']) {
      if (!await keyboardPage.locator(`a.hcat[href="/${lang}/help/${cat}/"]`).count()) problems.push(`${lang}: home must link to help/${cat}`);
    }
    await keyboardPage.goto(BASE + `/${lang}/news/`);
    if (!await keyboardPage.locator(`footer a[href="${helpPath}"]`).isVisible()) {
      problems.push(`${lang}: news footer must link to help in the same language`);
    }
    await keyboardPage.goto(BASE + `/${lang}/guides/`);
    const topics = keyboardPage.locator('nav.guide-topics a');
    const links = await topics.evaluateAll(items => items.map(a => a.getAttribute('href')));
    const targets = await keyboardPage.locator('.guide-topic h2').evaluateAll(items => items.map(h => '#' + h.id));
    const expected = await keyboardPage.locator('script[type="application/ld+json"]').evaluateAll(items =>
      items.map(item => JSON.parse(item.textContent)).find(item => item['@type'] === 'CollectionPage')
        .hasPart.map(guide => new URL(guide.url).pathname).sort());
    const listed = await keyboardPage.locator('.guide-topic .glist a').evaluateAll(items =>
      items.map(a => new URL(a.href).pathname).sort());
    if (links.length < 2 || JSON.stringify(links) !== JSON.stringify(targets) ||
        JSON.stringify(listed) !== JSON.stringify(expected)) {
      problems.push(`${lang}: guide topics must link to each heading and list every guide once`);
    }
    try {
      await Promise.all([
        keyboardPage.waitForURL(url => url.hash === links.at(-1), { timeout: 5000 }),
        topics.last().press('Enter'),
      ]);
      await keyboardPage.locator('.guide-topic h2:focus').waitFor({ timeout: 5000 });
    } catch {
      problems.push(`${lang}: guide topic must focus its heading`);
    }
    await keyboardPage.goto(BASE + `/${lang}/guides/help-in-your-language/`);
    const wageNumber = { ja: '0120811610', easy: '0120811610', en: '0120531401', vi: '0120531406', id: '0120613803' }[lang];
    const routes = [['wages', wageNumber, '給料'], ['letter', '0764416330', '手紙']];
    for (const [kind, number, text] of routes) {
      const card = keyboardPage.locator(`#help-${kind}`);
      await card.locator('summary').press('Enter');
      const phrase = card.locator('.help-phrase[lang="ja"]');
      if (!await card.locator(`a[href="tel:${number}"]`).isVisible() ||
          !await phrase.isVisible() || !(await phrase.textContent()).includes(text) ||
          await card.locator('ul li').count() < 2) {
        problems.push(`${lang}: first steps must show a phone, preparation list and Japanese phrase for ${kind}`);
      }
    }
    const emergency = keyboardPage.locator('.help-first a[href^="#"]');
    const emergencyTarget = await emergency.getAttribute('href');
    if (!emergencyTarget.startsWith('#') || !await keyboardPage.locator(`h2${emergencyTarget}`).count()) {
      problems.push(`${lang}: emergency link must lead to the guide's emergency section`);
    }
    const medicalPath = `/${lang}/guides/sick-or-hurt/`;
    const medical = keyboardPage.locator(`.help-first a[href="${medicalPath}"]`);
    const [medicalPage] = await Promise.all([
      keyboardPage.waitForNavigation(),
      medical.press('Enter'),
    ]);
    if (medicalPage?.status() !== 200 || new URL(keyboardPage.url()).pathname !== medicalPath) {
      problems.push(`${lang}: the help guide must open the same-language medical guide without JavaScript`);
    }
    await keyboardPage.goto(BASE + `/${lang}/guides/changing-jobs/`);
    const contents = keyboardPage.locator('.guide-contents');
    if (!await contents.evaluate(d => d.open)) await contents.locator('summary').click();
    const contentsLinks = await contents.locator('li a').evaluateAll(items => items.map(a => a.getAttribute('href')));
    const headings = await keyboardPage.locator('.prose h2[id], #h-links').evaluateAll(items => items.map(h => '#' + h.id));
    if (JSON.stringify(contentsLinks) !== JSON.stringify(headings)) {
      problems.push(`${lang}: guide contents must link to each section in order`);
    }
    const target = contents.locator('a[href="#h-links"]');
    if (await target.count()) {
      try {
        await Promise.all([
          keyboardPage.waitForURL(url => url.hash === '#h-links', { timeout: 5000 }),
          target.press('Enter'),
        ]);
        await keyboardPage.locator('#h-links:focus').waitFor({ timeout: 5000 });
      } catch {
        problems.push(`${lang}: guide contents must focus the official links heading`);
      }
    }
  }
  await keyboardPage.goto(BASE + '/ja/');
  // 2026-12-18 home redesign: two big buttons (jobs, help) visible without scrolling; the town map comes after the jobs section
  const actions = keyboardPage.locator('.hero-btns a');
  if (await actions.count() !== 2 || !await actions.evaluateAll(links =>
    links.every(link => link.getBoundingClientRect().bottom <= window.innerHeight))) {
    problems.push('mobile homepage: the jobs and help buttons must be visible without scrolling');
  }
  const hierarchy = await actions.evaluateAll(([jobs, help]) =>
    getComputedStyle(jobs).backgroundColor !== getComputedStyle(help).backgroundColor &&
    document.querySelector('.hero-map').getBoundingClientRect().top >= document.querySelector('.hfind').getBoundingClientRect().bottom);
  if (!hierarchy) problems.push('mobile homepage: jobs and help buttons need distinct styles, and the map must come after the job search');
  if (!await keyboardPage.locator('a[data-cta="home_lang_vi"]').isVisible() ||
      await keyboardPage.locator('.now-guides a.chip').count() < 4) {
    problems.push('mobile homepage: first-visit language and now-guide links must be visible');
  }
  await Promise.all([
    keyboardPage.waitForURL(url => url.pathname === '/ja/help/', { timeout: 5000 }),
    actions.last().press('Enter'),
  ]);
  await keyboardPage.goto(BASE + '/ja/guides/');
  if (!await keyboardPage.locator('a[data-cta="guides_lang_vi"]').isVisible() ||
      await keyboardPage.locator('.now-guides a.chip').count() < 4) {
    problems.push('guides list: language and now-guide links must be visible');
  }
  await keyboardPage.goto(BASE + '/ja/');
  const menu = keyboardPage.locator('details.mobile-nav');
  await menu.locator('summary').press('Enter');
  if (!await menu.locator('a[href="/ja/students/"]').isVisible() ||
      !await menu.locator('a[href="/business/"]').isVisible() ||
      await keyboardPage.locator('header .desktop-nav').isVisible()) {
    problems.push('mobile header: the menu must show student and business links without JavaScript');
  }
  await keyboardPage.goto(BASE + '/my/');
  if (await keyboardPage.locator('#h-share').textContent() !== 'ဤစာမျက်နှာကို မျှဝေရန်' ||
      !await keyboardPage.locator('a[data-cta="share_facebook"]').count() ||
      !await keyboardPage.locator('a[data-cta="share_line"]').count() ||
      !await keyboardPage.locator('[data-cta="share_copy"]').count()) {
    problems.push('myanmar page: share, LINE and copy-link buttons must be present');
  }
  const burmeseHelp = keyboardPage.locator('footer a[href="#phone"]');
  await Promise.all([
    keyboardPage.waitForURL(url => url.hash === '#phone', { timeout: 5000 }),
    burmeseHelp.press('Enter'),
  ]);
  await keyboardPage.locator('#phone:focus').waitFor({ timeout: 5000 });
} finally {
  await keyboardPage.close();
}

const shortViewport = await b.newPage({ viewport: { width: 568, height: 250 }, javaScriptEnabled: false });
try {
  await shortViewport.goto(BASE + '/ja/');
  await shortViewport.locator('details.lang summary').press('Enter');
  const menu = shortViewport.locator('details.lang[open] ul');
  await menu.locator('li a').last().focus();
  const canReachLastLanguage = await menu.evaluate(element => {
    const menuBottom = element.getBoundingClientRect().bottom;
    const focusedBottom = document.activeElement.getBoundingClientRect().bottom;
    return menuBottom <= innerHeight && element.scrollTop > 0 && focusedBottom <= menuBottom;
  });
  if (!canReachLastLanguage) problems.push('language menu: the final language must be reachable in a short viewport');
} catch (error) {
  problems.push(`short language menu: ${error.message}`);
} finally {
  await shortViewport.close();
}

const languagePage = await b.newPage();
try {
  await languagePage.goto(BASE + '/en/jobs/search/?city=toyama_city&emp=part_time');
  await languagePage.locator('details.lang summary').click();
  await Promise.all([
    languagePage.waitForURL(url => url.pathname === '/ja/jobs/search/', { waitUntil: 'domcontentloaded' }),
    languagePage.locator('details.lang a[data-lang="ja"]').click(),
  ]);
  const jobForm = languagePage.locator('#jobsearch');
  if (await jobForm.locator('[name="city"]').inputValue() !== 'toyama_city' ||
      await jobForm.locator('[name="emp"]').inputValue() !== 'part_time') {
    problems.push('job search: switching languages must retain search conditions');
  }
  await jobForm.locator('[name="emp"]').selectOption('full_time');
  await languagePage.locator('details.lang summary').click();
  const next = new URL(await languagePage.locator('details.lang a[data-lang="en"]').getAttribute('href'));
  if (next.searchParams.get('emp') !== 'full_time') problems.push('job search: language links must track changed conditions');
} catch (error) {
  problems.push(`job search language switching: ${error.message}`);
} finally {
  await languagePage.close();
}
await b.close(); srv.close();
console.log(`UI check: ${pages.length} pages x 3 views, ${seen.size} internal links`);
if (problems.length) { console.log(`NG: ${problems.length} problems`); problems.slice(0, 80).forEach(x => console.log('  ' + x)); process.exit(1); }
console.log('OK');
