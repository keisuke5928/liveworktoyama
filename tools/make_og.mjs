// Per-language share images (OGP, 1200x630 JPEG) with the page title, for the home page, the help pages and the
// life guides (2026-12-18 owner brief). build.py uses /img/og/<lang>/<key>.jpg when the file exists.
//
//   node tools/make_og.mjs           # only images that do not exist yet
//   node tools/make_og.mjs --force   # remake all (after a title changes)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const UI = JSON.parse(read('content/ui.json'));
const SITE = JSON.parse(read('content/site.json'));
const HELP = JSON.parse(read('content/help/topics.json')).topics;
const LANGS = SITE.langs;
const pick = (o, l) => o[l] || o.en || o.ja;
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'static/img/brand/wordmark.png')).toString('base64');

const ICON = {
  health: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  car: '<path d="M5 16V11l2-5h10l2 5v5M5 16h14M5 16v3h3v-3M16 16v3h3v-3M4 11h16"/>',
  snow: '<path d="M12 2v20M4 7l16 10M20 7L4 17M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"/>',
  work: '<path d="M3 8h18v12H3zM8 8V5h8v3M3 13h18"/>',
  home: '<path d="M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-6h4v6"/>',
  card: '<path d="M3 5h18v14H3z"/><circle cx="8.5" cy="11" r="2"/><path d="M14 10h4M14 13h4"/>',
  yen: '<path d="M6 3l6 8 6-8M12 11v10M7 13h10M7 17h10"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 17.5v.5"/>',
  book: '<path d="M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-7a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h7z"/>',
};

function guideTitle(slug, lang) {
  const f = path.join(ROOT, 'content/guides', slug, `${lang}.md`);
  if (!fs.existsSync(f)) return null;
  const m = fs.readFileSync(f, 'utf8').match(/^title:\s*(.+)$/m);
  return m ? m[1].trim() : null;
}

const jobs = [];
for (const lang of LANGS) {
  const L = UI[lang];
  jobs.push({ lang, key: 'home', label: 'Live & Work Toyama', title: L.home_h1, icon: 'alert' });
  jobs.push({ lang, key: 'help', label: L.nav_help, title: L.help_h1, icon: 'alert' });
  jobs.push({ lang, key: 'jobs', label: L.nav_jobs, title: L.jobs_h1, sub: L.jobs_desc, icon: 'work' });
  jobs.push({ lang, key: 'perks', label: L.nav_perks, title: L.perks_h1, sub: L.perks_desc, icon: 'yen' });
  { const x = JSON.parse(read('content/paycalc.json')).text[lang]; jobs.push({ lang, key: 'take-home-pay', label: x.crumb, title: x.h1, sub: x.lead, icon: 'yen' }); }
  { const x = JSON.parse(read('content/paidleave.json')).text[lang]; jobs.push({ lang, key: 'paid-leave', label: x.crumb, title: x.h1, sub: x.lead, icon: 'work' }); }
  jobs.push({ lang, key: 'students', label: L.nav_students, title: L.students_h1, sub: L.students_desc, icon: 'book' });
  jobs.push({ lang, key: 'guides', label: L.nav_guides, title: L.guides_h1, sub: L.guides_lead, icon: 'book' });
  jobs.push({ lang, key: 'news', label: L.nav_news, title: L.news_h1, sub: L.news_lead, icon: 'book' });
  for (const h of HELP) jobs.push({ lang, key: 'help-' + h.slug, label: L.nav_help, title: pick(h.title, lang), sub: pick(h.seo_title, lang), icon: h.icon });
  for (const slug of fs.readdirSync(path.join(ROOT, 'content/guides'))) {
    const title = guideTitle(slug, lang);
    if (title) jobs.push({ lang, key: 'guide-' + slug, label: L.nav_guides, title, icon: 'book' });
  }
}

function jaDoc(file) {
  const text = fs.readFileSync(file, 'utf8');
  const title = (text.match(/^title:\s*(.+)$/m) || [])[1];
  return title ? title.trim() : null;
}

jobs.push({ lang: 'ja', key: 'partners', label: '学校・自治体のみなさまへ', title: '紹介・リンク設置キット', sub: 'ポスター、連絡先カード、紹介文を無料で使えます', icon: 'book' });
jobs.push({ lang: 'ja', key: 'about', label: 'About / 掲載方針', title: '運営者情報と求人掲載方針', sub: '職業紹介や応募の取り次ぎはしません', icon: 'book' });
jobs.push({ lang: 'ja', key: 'business', label: '企業のみなさまへ', title: '富山の外国人採用支援', sub: '多言語の求人・SNS広告・面接通訳', icon: 'work', photo: 'static/img/ai/biz-hero-1280.jpg' });
jobs.push({ lang: 'ja', key: 'poster', label: '掲示用ポスター', title: '外国人の方向け A4ポスター', sub: '寮・休憩室・窓口に貼れます', icon: 'book' });
jobs.push({ lang: 'ja', key: 'yado-app', label: '宿のはじめて帳', title: '外国人スタッフ向けアプリ', sub: '開発中。試験導入する宿を募集しています', icon: 'home' });
jobs.push({ lang: 'ja', key: 'column', label: '企業向けコラム', title: '富山の外国人採用', sub: '届出、在留カード、受け入れ準備、定着フォロー', icon: 'work' });
const colDir = path.join(ROOT, 'content/business-column');
if (fs.existsSync(colDir)) {
  for (const name of fs.readdirSync(colDir).filter((n) => n.endsWith('.html'))) {
    const title = jaDoc(path.join(colDir, name));
    if (title) jobs.push({ lang: 'ja', key: 'column-' + name.replace(/\.html$/, ''), label: '企業向けコラム', title, icon: 'work' });
  }
}
jobs.push({ lang: 'my', key: 'home', label: 'မြန်မာ', title: 'တိုယာမတွင် နေထိုင်၊ အလုပ်လုပ်သူများအတွက် အရေးကြီးအချက်များ', sub: 'အရေးပေါ် 119/110၊ တိုင်ပင်ဖုန်း၊ အလုပ်ပြောင်း၊ ဆောင်းရာသီ', icon: 'alert' });

const htmlLang = (lang) => (UI[lang] && UI[lang].html_lang) || (lang === 'my' ? 'my' : 'ja');
const heading = (j) => {
  if (String(j.key).startsWith('column-') && j.title.length > 22) {
    const m = j.title.match(/^(.{8,28}[？?：:])(.+)$/);
    if (m) {
      const rest = m[2].trim();
      const htmlRest = rest.includes('（')
        ? rest.split('（').map((part, i) => (i ? '（' : '') + esc(part)).join('<br>')
        : esc(rest);
      return `${esc(m[1])}<br>${htmlRest}`;
    }
  }
  return esc(j.title);
};
const html = (j) => `<!doctype html><html lang="${htmlLang(j.lang)}"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@500;700;900&family=Noto+Sans:wght@500;700;900&family=Noto+Sans+Myanmar:wght@500;700;900&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;font-family:${j.lang === 'vi' ? "'Noto Sans'," : j.lang === 'my' ? "'Noto Sans Myanmar'," : ''}'Zen Kaku Gothic New',sans-serif;background:#00255f;color:#fff;position:relative;overflow:hidden}
.band{position:absolute;left:0;top:0;bottom:0;width:22px;background:#e07a2e}
.wrap{position:absolute;inset:56px 70px 150px 86px;display:flex;flex-direction:column;justify-content:center;gap:22px}
.label{display:inline-flex;align-items:center;gap:14px;font-size:30px;font-weight:700;color:#ffc999}
.label svg{width:46px;height:46px}
h1{font-size:${String(j.key).startsWith('column') ? (j.title.length > 36 ? 38 : j.title.length > 28 ? 42 : 56) : (j.title.length > 34 ? 54 : j.title.length > 20 ? 66 : 80)}px;line-height:1.22;font-weight:900;letter-spacing:.01em}
.sub{font-size:28px;line-height:1.4;color:#cfe0f2;font-weight:500}
.foot{position:absolute;left:86px;right:70px;bottom:44px;height:86px;display:flex;align-items:center;justify-content:space-between;background:#fff;border-radius:18px;padding:0 28px}
.foot img{height:54px}.foot span{color:#00255f;font-weight:700;font-size:26px}
.photo{position:absolute;inset:0 0 0 38%;background-size:cover;background-position:55% 40%}
.photo::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#00255f 0%,rgb(0 37 95 / .72) 35%,rgb(0 37 95 / .2) 100%)}
.ai{position:absolute;right:18px;top:14px;font-size:17px;color:#fff;text-shadow:0 1px 4px #000}
</style></head><body>${j.photo ? `<div class="photo" style="background-image:url(data:image/jpeg;base64,${fs.readFileSync(path.join(ROOT, j.photo)).toString('base64')})"></div><span class="ai">イメージ（AIで作成）</span>` : ''}<div class="band"></div><div class="wrap">
<div class="label"><svg viewBox="0 0 24 24" fill="none" stroke="#ffc999" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[j.icon] || ''}</svg>${esc(j.label)}</div>
<h1>${heading(j)}</h1>${j.sub && j.sub !== j.title ? `<p class="sub">${esc(j.sub)}</p>` : ''}</div>
<div class="foot"><img src="${logo}" alt=""><span>liveworktoyama.com</span></div></body></html>`;

const todo = jobs.filter((j) => FORCE || !fs.existsSync(path.join(ROOT, 'static/img/og', j.lang, j.key + '.jpg')));
if (!todo.length) { console.log('OG images: nothing to do'); process.exit(0); }
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const j of todo) {
  await page.setContent(html(j), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(ROOT, 'static/img/og', j.lang, j.key + '.jpg');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await page.screenshot({ path: out, type: 'jpeg', quality: 80 });
}
await browser.close();
console.log(`OG images: made ${todo.length}`);
