// Make a vertical reel (1080x1920 MP4, about 15 s, with background music) that introduces a life guide.
// Every scene has its own background picture (owner 2026-12-29), made first with tools/fal_clip.py.
//   python3 tools/fal_clip.py content/reels/<slug>.json && node tools/make_guide_reel.mjs content/reels/<slug>.json
// The JSON gives: guide (slug), images (one prompt per scene: hook, each point, end), ai (true),
// hook (1-2 lines), hook_easy, points [{en, easy}] x3 (facts from the guide only), cta.
// Output (not committed): _reels/guide-<slug>.mp4 and _reels/guide-<slug>.txt (caption).
// When the JSON has "scenes" (dates, money, steps), the reel is motion graphics made by tools/motion_reel.mjs:
// no pictures, no cost.
// When it has "versus", two 3D characters compare prices (tools/versus_reel.mjs, no cost).
// When it has "race", three vehicles race on a moving road while their costs pile up (tools/race_reel.mjs, no cost).
// When it has "explain", our small worker and glowing drawings explain numbers on a dark stage (tools/explain_reel.mjs, no cost).
// When it has "map", a camera flies over the real terrain of Toyama (tools/map_reel.mjs, no cost). "id" = the file name, guide = where it leads.
// When it has "cities", the same pay loses tax, rent and other costs city by city (tools/cities_reel.mjs, no cost).
// Weekly news (owner 2026-12-29, every Sunday): content/reels/weekly/<YYYY-MM-DD>.json has "week", "open_photo" and 3 "items"
// [{news (article id), title, easy, en, photo, fx}]. Real photos of Toyama, no cost. Output: _reels/week-<date>.mp4 and .txt.
// The text says the pictures are AI-made on every card.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { renderSlides } from './reel_render.mjs';
import { renderMotion } from './motion_reel.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_reels');
const SITE = 'liveworktoyama.com';
const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (cfg.week) {
  const day = new Date(`${cfg.week}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  Object.assign(cfg, {
    guide: `week-${cfg.week}`, emoji: '📰', hook: ['This week: 3 news stories', 'for foreign residents in Toyama'], cta: 'Full stories in 5 languages',
    cta_lines: ['Full stories', 'in *5 languages*'], points: cfg.items,
    scenes: [{ type: 'photo', photo: cfg.open_photo, fx: cfg.open_fx, title: ['3 news stories', 'for *foreign*', '*residents*'], easy: `こんしゅうの ニュース 3つ（${day}）` },
      ...cfg.items.map((x, i) => ({ type: 'photo', num: String(i + 1), sec: 4.4, ...x }))],
  });
}
const slug = cfg.guide;
const id = cfg.week ? slug : `guide-${cfg.id || slug}`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const b64 = (f, t) => `data:${t};base64,${fs.readFileSync(f).toString('base64')}`;
const logoDark = b64(path.join(ROOT, 'static/img/brand/wordmark-dark.png'), 'image/png');
const title = (l) => {
  const f = path.join(ROOT, 'content/guides', slug, `${l}.md`);
  return fs.existsSync(f) ? (fs.readFileSync(f, 'utf8').match(/^title: (.*)$/m) || [])[1] : '';
};

const css = `
@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@800;900&family=Zen+Kaku+Gothic+New:wght@500;700;900&display=block');
*{box-sizing:border-box;margin:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:transparent}
body{font-family:Nunito,'Zen Kaku Gothic New',sans-serif;color:#fff}
.layer{position:absolute;inset:0;padding:110px 150px 430px 70px;display:flex;flex-direction:column}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,20,45,.55) 0%,rgba(0,20,45,0) 20%,rgba(0,20,45,0) 40%,rgba(0,20,45,.7) 100%)}
.prog{position:absolute;top:56px;left:80px;right:80px;display:flex;gap:10px}
.prog i{flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.35)}
.prog i.on{background:#fff}
.top{display:flex;justify-content:space-between;align-items:center;margin-top:24px;position:relative}
.top img{height:74px}
.tag{display:inline-block;background:#037a50;color:#fff;font-weight:900;font-size:36px;padding:10px 28px;border-radius:40px;letter-spacing:1px}
.fill{flex:1}
.panel{position:relative;background:rgba(0,22,50,.62);border-radius:36px;padding:44px 50px}
.num{display:inline-flex;align-items:center;justify-content:center;width:100px;height:100px;border-radius:50px;background:#037a50;font-size:60px;font-weight:900;margin-bottom:24px}
.pt{font-size:68px;line-height:1.18;font-weight:900}
.ez{font-family:'Zen Kaku Gothic New';font-weight:700;word-break:keep-all;overflow-wrap:anywhere;font-size:42px;line-height:1.5;color:#b9f0d6;margin-top:24px}
.bar{height:12px;width:200px;border-radius:6px;background:linear-gradient(90deg,#7cc4ef,#2dbe85);margin:34px 0 0}
.hook{position:relative;font-size:112px;line-height:1.0;font-weight:900;letter-spacing:-2px;text-shadow:0 6px 30px rgba(0,0,0,.6)}
.hook .b{display:block;color:#ffd84d}
.hk-ez{position:relative;word-break:keep-all;font-family:'Zen Kaku Gothic New';font-weight:900;font-size:56px;color:#b9f0d6;margin-top:34px;text-shadow:0 2px 16px rgba(0,0,0,.7)}
.follow{display:inline-block;background:#ffd84d;color:#00255f;border-radius:60px;padding:22px 44px;font-size:56px;font-weight:900;margin:10px 0 30px}
.url{font-size:64px;font-weight:900}
.ai{position:relative;font-size:26px;font-weight:800;color:rgba(255,255,255,.85);margin-top:18px;text-shadow:0 1px 8px rgba(0,0,0,.7)}
`;
const pts = cfg.points.slice(0, cfg.talk || cfg.explain ? 4 : 3);
const total = pts.length + 2;
const doc = (inner) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${inner}</body></html>`;
const prog = (n) => `<div class="prog">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
const ai = cfg.ai ? '<p class="ai">AI-generated images · AIで つくった しゃしん</p>' : '';
const layer = (n, body) => doc(`<div class="shade"></div><div class="layer">${prog(n)}<div class="top"><img src="${logoDark}"><span class="tag">GUIDE</span></div><div class="fill"></div>${body}${ai}<div class="fill" style="flex:.12"></div></div>`);
const ptSize = (t) => t.length > 110 ? 56 : 68;
const url = `${SITE}/en${cfg.link || `/guides/${slug}/`}`;
let totalDur;
const mp4 = path.join(OUT, `${id}.mp4`);
if (cfg.scenes || cfg.versus || cfg.race || cfg.map || cfg.talk || cfg.explain || cfg.places || cfg.rank || cfg.cities) {
  fs.mkdirSync(OUT, { recursive: true });
  totalDur = await renderMotion(cfg, mp4);
  if (process.env.REEL_CHECK_ONLY) { console.log(`text checked (${totalDur.toFixed(1)} s), no video made`); process.exit(0); }
} else {
const slides = [
  { txt: layer(1, `<div><p class="hook">${esc(cfg.hook[0])}${cfg.hook[1] ? `<span class="b">${esc(cfg.hook[1])}</span>` : ''}</p><p class="hk-ez">${esc(cfg.hook_easy || '')}</p></div>`), dur: 3.0 },
  ...pts.map((p, i) => ({ txt: layer(i + 2, `<div class="panel"><span class="num">${i + 1}</span><p class="pt" style="font-size:${ptSize(p.en)}px">${esc(p.en)}</p><div class="bar"></div><p class="ez">${esc(p.easy)}</p></div>`), dur: 3.3 })),
  { txt: layer(total, `<div class="panel"><span class="follow">Follow for Toyama tips</span><p class="pt" style="font-size:54px">${esc(cfg.cta || 'Full guide in 5 languages')}</p><div class="bar"></div><p class="url" style="margin-top:30px">${SITE}</p><p class="ez">ぜんぶの ガイドは プロフィールの リンクから</p></div>`), dur: 3.2 },
];

const pics = slides.map((_, i) => path.join(OUT, 'fal', `${slug}-${i + 1}.jpg`));
const missing = pics.filter((f) => !fs.existsSync(f));
if (missing.length) { console.error(`no picture for ${missing.length} scenes: run python3 tools/fal_clip.py ${process.argv[2]}`); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(OUT, 'tmp-'));
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
for (const [i, s] of slides.entries()) {
  await p.setContent(s.txt, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(tmp, `t${i}.png`), omitBackground: true });
}
await b.close();
totalDur = renderSlides({ slides: slides.map((s, i) => ({ bg: pics[i], text: path.join(tmp, `t${i}.png`), dur: s.dur })), tmp, mp4, seed: slug.length });
fs.rmSync(tmp, { recursive: true, force: true });
}

const link = `https://${url}`;
const caption = [
  `${cfg.emoji || '📘'} ${cfg.hook.join(' ')}`, title('en'), '',
  ...pts.map(x => `✅ ${x.en}`), '',
  `📘 Full guide (5 languages): link in bio / ${link}`,
  '🔖 Save this. 📤 Send it to a friend in Toyama.',
  '➕ Follow @liveworktoyama for tips on life and work in Toyama.', '',
  title('vi') ? `🇻🇳 ${title('vi')}` : '', title('id') ? `🇮🇩 ${title('id')}` : '', title('easy') ? `🇯🇵 ${title('easy')}` : '', '',
  cfg.ai ? '🎞️ The pictures are AI-generated (made with fal.ai). The tips come from our guide.' : '',
  cfg.map || cfg.places || cfg.rank || cfg.cities || cfg.talk || cfg.explain || cfg.race || cfg.versus?.shots.some((x) => x.voice) ? '🔊 The voices are AI-generated. AIの こえです。' : '',
  cfg.map || cfg.places || cfg.rank ? `🗺️ ${(cfg.map || cfg.places || cfg.rank).credit}` : '',
  cfg.versus?.credit || cfg.race?.credit || cfg.cities?.credit ? `📊 ${(cfg.versus || cfg.race || cfg.cities).credit}` : '',
  'Private information site, not a public office.', '',
  '#toyama #富山 #富山県 #toyamajapan #lifeinjapan #workinjapan #foreignersinjapan #nguoiviettainhat #orangindonesiadijepang #liveworktoyama',
].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
const photos = cfg.week ? JSON.parse(fs.readFileSync(path.join(ROOT, 'content/photos.json'), 'utf8')) : {};
const credit = [...new Set([cfg.open_photo, ...(cfg.items || []).map((x) => x.photo)])].map((k) => (photos.photos || photos)[k]).filter((p) => p && !p.own)
  .map((p) => `${p.author} (${p.license})`);
const weekly = cfg.week ? [
  cfg.hook.join(' '), `Week of ${cfg.week}`, '',
  ...cfg.items.flatMap((x, i) => [`${i + 1}. ${x.en}`, x.easy, `https://${SITE}/en/news/${x.news}/`, '']),
  '🌐 English, やさしいにほんご, 日本語, Tiếng Việt, Bahasa Indonesia: link in bio',
  '➕ Follow @liveworktoyama for news every Sunday.', '',
  '📷 The photos show places in Toyama, not the news itself.', credit.length ? `Photos: ${[...new Set(credit)].join(', ')}, via Wikimedia Commons, cropped` : '',
  'Private information site, not a public office.', '',
  '#toyama #富山 #富山県 #toyamajapan #lifeinjapan #workinjapan #foreignersinjapan #nguoiviettainhat #orangindonesiadijepang #liveworktoyama',
].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n') : '';
// "caption": {ig, fb} in the JSON = our own two texts (Instagram 2,200 letters, Facebook 1,024)
for (const [k, n] of [['ig', 2200], ['fb', 1024]]) if (cfg.caption && cfg.caption[k].length > n) { console.error(`caption.${k} is too long`); process.exit(1); }
fs.writeFileSync(path.join(OUT, `${id}.txt`), `${weekly || cfg.caption?.ig || caption}\n`);
if (cfg.caption) fs.writeFileSync(path.join(OUT, `${id}.fb.txt`), `${cfg.caption.fb}\n`);
console.log(`made _reels/${id}.mp4 (${totalDur.toFixed(1)} s, ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB) and _reels/${id}.txt`);
