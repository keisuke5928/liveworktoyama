#!/usr/bin/env node
// Make an Instagram Reel (1080x1920 MP4, about 14 s, with background music) and its caption from a news article.
//   node tools/make_reel.mjs                      # newest article
//   node tools/make_reel.mjs 2026-11-27-some-id   # a given article
//   node tools/make_reel.mjs 2026-11-27-some-id --lang vi   # Vietnamese version (vi or id); the default (no --lang) is unchanged
//   add --text-only to write the caption and print the slide text without making the video
// A --lang version shows the article's own Vietnamese or Indonesian text with the easy Japanese line under each point,
// and writes _reels/<id>-<lang>.mp4, .txt, -cover.jpg and -fb.jpg. Nothing posts these yet: posting is a separate decision.
// Output (not committed): _reels/<id>.mp4, _reels/<id>.txt (caption), _reels/<id>-cover.jpg (Instagram grid
// thumbnail, 1080x1920) and _reels/<id>-fb.jpg (Facebook photo post, 1080x1350). The first frame already shows the title.
//
// Design: when the article has a photo (content/photos.json), the photo fills the screen
// (the tall version from content/photos/tall/ when there is one) with a slow camera move,
// and the text slides in on a dark panel. Without a photo, the illustrated white design is used.
// Text comes only from the article, so facts stay the same as on the site.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeMusic } from './reel_music.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEWS = path.join(ROOT, 'content/news');
const OUT = path.join(ROOT, '_reels');
const argv = process.argv.slice(2);
const li = argv.indexOf('--lang');
const LANG = li >= 0 ? argv[li + 1] : '';
if (LANG && !['vi', 'id'].includes(LANG)) { console.error('--lang must be vi or id'); process.exit(1); }
const posArgs = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--lang');
const SUF = LANG ? `-${LANG}` : '';
const id = posArgs[0] || fs.readdirSync(NEWS).filter(d => fs.existsSync(path.join(NEWS, d, 'meta.json'))).sort().pop();
const dir = path.join(NEWS, id);
// Every post gets a photo no other article has used (2026-12-17 owner: the same photos kept coming back on SNS).
// fetch_photo.py auto picks a new free photo from Wikimedia Commons when the article has none of its own.
// If Wikimedia cannot be reached, the reel still gets made with the landscape pool below.
// --no-fetch skips this when re-rendering right after Wikimedia refused (429).
if (!argv.includes('--no-fetch')) try {
  execFileSync('python3', [path.join(ROOT, 'tools/fetch_photo.py'), 'auto', id], { stdio: 'inherit', timeout: 15 * 60 * 1000 });
} catch (e) {
  console.warn(`no new photo for ${id} (${e.message.split('\n')[0]}); using the landscape pool`);
}
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const b64 = (f, type) => `data:${type};base64,` + fs.readFileSync(f).toString('base64');

function readDoc(lang) {
  const f = path.join(dir, `${lang}.md`);
  if (!fs.existsSync(f)) return null;
  const raw = fs.readFileSync(f, 'utf8');
  const [head, rest] = raw.split(/\n---\n/);
  const fm = Object.fromEntries(head.split('\n').filter(l => l.includes(':')).map(l => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  const sec = {};
  for (const part of rest.split(/^\+\+\+ /m).slice(1)) { const nl = part.indexOf('\n'); sec[part.slice(0, nl).trim()] = part.slice(nl + 1).trim(); }
  const points = (sec.short || '').split('\n').map(l => l.replace(/^\d+\.\s*/, '').trim()).filter(Boolean);
  return { ...fm, points, meaning: sec.meaning || '' };
}
const en = readDoc('en'), easy = readDoc('easy'), vi = readDoc('vi'), idn = readDoc('id');
const L = LANG === 'vi' ? vi : LANG === 'id' ? idn : en;  // the language the slides are written in
if (!L) { console.error(`${id} has no ${LANG}.md`); process.exit(1); }
// Words on the slides and in the caption for each language. English stays exactly as before.
const T = {
  en: { tags: { outings: 'DAYS OUT', work: 'WORK', life: 'LIFE', rules: 'RULES' }, news: 'NEWS', first: /\bFirst:\s*(.+)$/, firstLabel: 'First: ',
        follow: 'Follow for Toyama tips', save: '🔖 Save this · 📤 Send it to a friend',
        note: 'Private information site. Not a public office. For visa questions, ask immigration or a gyoseishoshi.' },
  vi: { tags: { outings: 'ĐI CHƠI', work: 'VIỆC LÀM', life: 'ĐỜI SỐNG', rules: 'QUY ĐỊNH' }, news: 'TIN TỨC', first: /Việc làm trước:\s*(.+)$/, firstLabel: 'Việc làm trước: ',
        follow: 'Theo dõi để biết mẹo sống ở Toyama', save: '🔖 Lưu lại · 📤 Gửi cho bạn bè',
        note: 'Trang thông tin tư nhân, không phải cơ quan nhà nước. Hỏi về visa: hãy hỏi cục xuất nhập cảnh hoặc gyoseishoshi.',
        save2: '🔖 Lưu lại để xem sau. 📤 Gửi cho bạn bè ở Toyama.', follow2: '➕ Theo dõi @liveworktoyama để biết thông tin sống và làm việc ở Toyama.',
        guide: '📘 Hướng dẫn trên trang', full: 'Bài đầy đủ bằng 5 ngôn ngữ: link ở trang cá nhân',
        disclaimer: 'Trang thông tin tư nhân, không phải cơ quan nhà nước. Về visa của bạn, hãy hỏi cục xuất nhập cảnh hoặc gyoseishoshi.',
        tags2: '#toyama #富山 #nguoiviettainhat #nguoiviettaitoyama #cuocsongnhatban #thuctapsinhnhatban #kysunhatban #liveworktoyama' },
  id: { tags: { outings: 'JALAN-JALAN', work: 'KERJA', life: 'HIDUP', rules: 'ATURAN' }, news: 'BERITA', first: /Langkah pertama:\s*(.+)$/, firstLabel: 'Langkah pertama: ',
        follow: 'Ikuti untuk tips hidup di Toyama', save: '🔖 Simpan · 📤 Kirim ke teman',
        note: 'Situs informasi swasta, bukan kantor pemerintah. Soal visa, tanyakan ke imigrasi atau gyoseishoshi.',
        save2: '🔖 Simpan untuk nanti. 📤 Kirim ke teman di Toyama.', follow2: '➕ Ikuti @liveworktoyama untuk info hidup dan kerja di Toyama.',
        guide: '📘 Panduan di situs kami', full: 'Artikel lengkap dalam 5 bahasa: link di bio',
        disclaimer: 'Situs informasi swasta, bukan kantor pemerintah. Untuk visa Anda, tanyakan ke imigrasi atau gyoseishoshi.',
        tags2: '#toyama #富山 #orangindonesiadijepang #kerjadijepang #tinggaldijepang #magangjepang #tokuteiginou #liveworktoyama' },
}[LANG || 'en'];
const SITE = 'liveworktoyama.com';
const logo = b64(path.join(ROOT, 'static/img/brand/wordmark.png'), 'image/png');
const logoDark = b64(path.join(ROOT, 'static/img/brand/wordmark-dark.png'), 'image/png');
const photos = fs.existsSync(path.join(ROOT, 'content/photos.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'content/photos.json'), 'utf8')) : {};
// Articles without their own photo get a Toyama landscape that fits the scene, so no reel or cover is plain white
// (photo posts get far more views than the white design). The credit is shown as usual.
// Several photos per scene, picked by the article id, so the Instagram grid does not repeat one picture.
// Rotated by the article's place in the news list, so posts next to each other in the grid get different photos.
// Tateyama views come first: they get the most views on Instagram.
const SCENE_PHOTO = {
  snow: ['toyama-tram-snow', 'toyama-city-tateyama', 'kansui-park-tenmon-bridge-snow'],
  school: ['uozu-toyama-bay'],
  default: ['toyama-city-tateyama', 'kansui-park-tenmon-bridge-snow', 'uozu-toyama-bay', 'toyama-tram-snow'],
};
const pool = (SCENE_PHOTO[meta.scene] || SCENE_PHOTO.default).filter(k => photos[k] && fs.existsSync(path.join(ROOT, 'static', photos[k].src)));
const order = fs.readdirSync(NEWS).filter(d => fs.existsSync(path.join(NEWS, d, 'meta.json'))).sort().indexOf(id);
const fallback = pool.length ? pool[Math.max(order, 0) % pool.length] : null;
const ph = (meta.photo && photos[meta.photo]) || (fallback && photos[fallback]);
const photoFile = ph ? (ph.tall && fs.existsSync(path.join(ROOT, ph.tall)) ? path.join(ROOT, ph.tall) : path.join(ROOT, 'static', ph.src)) : null;
const photo = photoFile ? b64(photoFile, 'image/jpeg') : '';
const credit = ph ? `Photo: ${ph.author}${ph.license ? ' / ' + ph.license : ''}` : '';
const date = meta.date.replace(/^(\d+)-(\d+)-(\d+)$/, (_, y, m, d) => LANG ? `${+d}/${+m}/${y}` : `${+m}/${+d}/${y}`);
const tag = T.tags[meta.category] || T.news;
const pts = L.points.slice(0, 3);
const total = pts.length + 2;

const css = `
@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@800;900&family=Zen+Kaku+Gothic+New:wght@500;700;900&display=block');
*{box-sizing:border-box;margin:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:transparent}
body{font-family:Nunito,'Zen Kaku Gothic New',sans-serif;color:#0f2433}
.bg{position:absolute;inset:0;background:#fff}
.bg img.cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.bg .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,20,45,.55) 0%,rgba(0,20,45,0) 22%,rgba(0,20,45,0) 45%,rgba(0,20,45,.82) 100%)}
.bg .dim{position:absolute;inset:0;background:rgba(0,20,45,.35)}
.bg.navy{background:#00255f}
.bg.navy img.cover{filter:blur(28px) brightness(.5);transform:scale(1.15)}
.layer{position:absolute;inset:0;padding:110px 80px 120px;display:flex;flex-direction:column}
.layer.safe{padding:110px 150px 430px 70px}
.prog{position:absolute;top:56px;left:80px;right:80px;display:flex;gap:10px}
.prog i{flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.35)}
.prog i.on{background:#fff}
.light .prog i{background:#d6dee6}.light .prog i.on{background:#00255f}
.top{display:flex;justify-content:space-between;align-items:center;margin-top:24px}
.top img{height:74px}
.tag{display:inline-block;background:#037a50;color:#fff;font-weight:900;font-size:36px;padding:10px 28px;border-radius:40px;letter-spacing:1px}
.light .tag{background:#00255f}
.fill{flex:1}
.panel{background:rgba(0,22,50,.58);backdrop-filter:blur(6px);border-radius:36px;padding:44px 50px;color:#fff}
.light .panel{background:none;padding:0;color:#0f2433;backdrop-filter:none}
.date{font-size:36px;font-weight:800;color:#9fe3c4;margin-bottom:18px}
.light .date{color:#037a50}
h1{font-size:84px;line-height:1.08;font-weight:900;letter-spacing:-1px;text-shadow:0 2px 18px rgba(0,0,0,.25)}
.light h1{text-shadow:none;font-size:92px}
.light .pt{font-size:70px}
.ez{font-family:'Zen Kaku Gothic New';font-weight:700;font-size:42px;line-height:1.5;color:#b9f0d6;margin-top:24px}
.light .ez{color:#037a50}
.num{display:inline-flex;align-items:center;justify-content:center;width:100px;height:100px;border-radius:50px;background:#037a50;color:#fff;font-size:60px;font-weight:900;margin-bottom:24px}
.light .num{background:#00255f}
.pt{font-size:68px;line-height:1.18;font-weight:900}
.hook{font-size:132px;line-height:1.0;font-weight:900;color:#fff;letter-spacing:-2px;text-shadow:0 6px 30px rgba(0,0,0,.55)}
.hook .b{display:block;color:#ffd84d}
.hk-ez{font-family:'Zen Kaku Gothic New';font-weight:900;font-size:56px;color:#b9f0d6;margin-top:34px;text-shadow:0 2px 16px rgba(0,0,0,.6)}
.follow{display:inline-block;background:#ffd84d;color:#00255f;border-radius:60px;padding:22px 44px;font-size:56px;font-weight:900;margin:10px 0 30px}
.cr2{font-size:24px;font-weight:700;color:rgba(255,255,255,.8);margin-top:18px}
.bar{height:12px;width:200px;border-radius:6px;background:linear-gradient(90deg,#7cc4ef,#2dbe85);margin:34px 0 0}
.light .bar{background:linear-gradient(90deg,#00255f,#037a50)}
.foot{display:flex;justify-content:space-between;align-items:flex-end;font-size:32px;font-weight:800;color:rgba(255,255,255,.85);margin-top:40px}
.light .foot{color:#4a5f6d}
.credit{font-size:24px;font-weight:700;opacity:.8}
.langs{display:flex;flex-wrap:wrap;gap:18px;margin:36px 0}
.langs span{border:4px solid #fff;border-radius:50px;padding:14px 30px;font-size:42px;font-weight:800;color:#fff}
.url{font-size:80px;font-weight:900;color:#fff}
.note{font-family:'Zen Kaku Gothic New';font-size:32px;line-height:1.5;color:rgba(255,255,255,.85);font-weight:500;margin-top:30px}
.scene{position:absolute;left:0;right:0;bottom:0;height:520px;opacity:.95}
`;
const scene = `<svg class="scene" viewBox="0 0 1080 520" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e6f0f8"/></linearGradient></defs>
<rect width="1080" height="520" fill="url(#s)"/><path d="M0 330 L160 200 L260 260 L420 120 L560 240 L690 170 L840 260 L1080 180 L1080 520 L0 520Z" fill="#9fbfd6"/>
<path d="M380 160 L420 120 L462 166 L440 158 L420 172 L400 158Z M650 204 L690 170 L728 210 L708 202 L690 214 L672 202Z" fill="#fff"/>
<path d="M0 380 L260 330 L540 372 L800 320 L1080 360 L1080 520 L0 520Z" fill="#6f98b5"/><rect y="420" width="1080" height="100" fill="#00255f"/>
<path d="M0 470 C 200 430, 420 440, 600 462 S 900 480, 1080 440" stroke="#037a50" stroke-width="10" fill="none"/></svg>`;

const doc = (inner) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${inner}</body></html>`;
const light = !photo;
// backgrounds (moved by ffmpeg) and text layers (transparent, animated by ffmpeg)
const bgPhoto = (cls = '') => doc(`<div class="bg ${cls}"><img class="cover" src="${photo}"><div class="${cls ? '' : 'shade'}"></div></div>`);
const bgLight = doc(`<div class="bg">${scene}</div>`);
const bgCta = photo ? bgPhoto('navy') : doc('<div class="bg navy"></div>');
const prog = (n) => `<div class="prog">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
const head = (dark) => `<div class="top"><img src="${dark ? logoDark : logo}"><span class="tag">${tag}</span></div>`;
const foot = (n) => `<div class="foot"><span>${SITE}</span><span>${credit && n < total ? `<span class="credit">${esc(credit)}</span>` : `${n}/${total}`}</span></div>`;
const layer = (n, body, forceDark = false) => {
  const isLight = light && !forceDark;  // white design: text in the middle, above the illustrated mountains
  // Text sits in the upper-middle "safe zone": Instagram and Facebook cover the bottom and the right edge with buttons and the caption.
  const cr = credit && n < total ? `<p class="cr2">${esc(credit)}</p>` : '';
  return doc(`<div class="layer safe ${isLight ? 'light' : ''}">${prog(n)}${head(!isLight)}<div class="fill"></div>${body}${cr}<div class="fill" style="flex:.12"></div></div>`);
};
// Short card text: the action ("First: ...") of the who/first point, otherwise the first sentence; long text is cut at a word.
const shortPoint = (p) => {
  let s = p;
  const m = s.match(T.first);
  if (m) s = T.firstLabel + m[1];
  else s = s.split(/(?<=[.!?])\s+/)[0];
  return s;
};
const shortEz = (p) => {
  let s = p || '';
  const m = s.match(/まず[：:]\s*(.+)$/);
  if (m) s = 'まず：' + m[1];
  if (s.length > 60) s = s.slice(0, 58) + '…';
  return s;
};
// Never cut a fact short: long text gets a smaller font instead.
const ptSize = (t) => t.length > 170 ? 50 : t.length > 110 ? 58 : 68;
// Vietnamese and Indonesian titles are longer, so they get two more, smaller steps; English keeps 112/132.
const hookSize = (ls) => { const m = Math.max(...ls.map(l => l.length)); return LANG && m > 40 ? 84 : LANG && m > 30 ? 96 : m > 22 ? 112 : 132; };
// Vietnamese and Indonesian: the article's own title, split after its first "?" or ":" into two lines.
const splitTitle = (t) => { const m = t.match(/^(.+?[?:])\s+(.+)$/); return m ? [m[1].replace(/:$/, ''), m[2]] : [t]; };
const hookLines = LANG ? splitTitle(L.title) : (meta.og_title && meta.og_title.length ? meta.og_title : [en.title]);

const slides = [
  // 1. Hook: the headline in very large type, readable in the first second (it is also the first frame).
  { bg: light ? bgLight : bgPhoto(), txt: layer(1, `<div><p class="hook" style="font-size:${hookSize(hookLines)}px">${esc(hookLines[0])}${hookLines[1] ? `<span class="b">${esc(hookLines[1])}</span>` : ''}</p>${meta.og_sub ? `<p class="hk-ez">${esc(meta.og_sub)}</p>` : ''}</div>`), dur: 3.0, delay: 0 },
  ...pts.map((p, i) => ({ bg: light ? bgLight : bgPhoto(), txt: layer(i + 2, `<div class="panel"><span class="num">${i + 1}</span><p class="pt" style="font-size:${ptSize(shortPoint(p))}px">${esc(shortPoint(p))}</p><div class="bar"></div><p class="ez">${esc(shortEz(easy && easy.points[i]))}</p></div>`), dur: 3.4 })),
  { bg: bgCta, txt: layer(total, `<div><span class="follow">${esc(T.follow)}</span><p class="pt" style="color:#fff">${esc(T.save)}</p><div class="langs"><span>English</span><span>やさしいにほんご</span><span>日本語</span><span>Tiếng Việt</span><span>Bahasa Indonesia</span></div><p class="url">${SITE}</p><p class="ez">フォロー してね・プロフィールの リンクから よめます</p><p class="note">${esc(T.note)}</p></div>`, true), dur: 3.2 },
];


fs.mkdirSync(OUT, { recursive: true });
const url = `https://${SITE}/en/news/${meta.slug || id}/`;
const EMOJI = { outings: '🗻', work: '💼', life: '🏠', rules: '📌' }[meta.category] || '📰';
// 2026-12-19: name the related life guide so readers have a next step on the site.
const guideSlug = (meta.related || []).find(g => fs.existsSync(path.join(ROOT, 'content/guides', g, 'en.md')));
const guideTitle = guideSlug ? (fs.readFileSync(path.join(ROOT, 'content/guides', guideSlug, 'en.md'), 'utf8').match(/^title: (.*)$/m) || [])[1] : '';
const captionEn = () => [
  `${EMOJI} ${hookLines.join(' — ')}`,
  en.title !== hookLines.join(' ') ? en.title : '', '',
  ...en.points.slice(0, 3).map(x => `✅ ${x}`), '',
  '🔖 Save this for later. 📤 Send it to a friend in Toyama.',
  '➕ Follow @liveworktoyama for tips on life and work in Toyama.', '',
  guideTitle ? `📘 Guide on our site: ${guideTitle}` : '',
  vi ? `🇻🇳 ${vi.title}` : '', idn ? `🇮🇩 ${idn.title}` : '', easy ? `🇯🇵 ${easy.title}` : '', '',
  `Full article in 5 languages: link in bio / ${SITE}`,
  credit ? credit : '',
  'Private information site, not a public office. For your own visa, ask immigration or a gyoseishoshi.', '',
  '#toyama #富山 #富山県 #toyamajapan #lifeinjapan #workinjapan #foreignersinjapan #nguoiviettainhat #cuocsongnhatban #orangindonesiadijepang #kerjadijepang #liveworktoyama',
];
// Vietnamese / Indonesian caption: the same parts in that language, linking to that language's page.
const captionLang = () => {
  const gt = guideSlug && fs.existsSync(path.join(ROOT, 'content/guides', guideSlug, `${LANG}.md`))
    ? (fs.readFileSync(path.join(ROOT, 'content/guides', guideSlug, `${LANG}.md`), 'utf8').match(/^title: (.*)$/m) || [])[1] : '';
  return [
    `${EMOJI} ${L.title}`, '',
    ...L.points.slice(0, 3).map(x => `✅ ${x}`), '',
    easy ? `🇯🇵 ${easy.title}` : '', '',
    T.save2, T.follow2, '',
    gt ? `${T.guide}: ${gt}` : '',
    `${T.full} / https://${SITE}/${LANG}/news/${meta.slug || id}/`,
    credit ? credit : '',
    T.disclaimer, '',
    T.tags2,
  ];
};
const caption = (LANG ? captionLang() : captionEn()).filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
fs.writeFileSync(path.join(OUT, `${id}${SUF}.txt`), caption + '\n');

// --text-only: write the caption and print the slide text, without making the video (to check a language version first).
if (argv.includes('--text-only')) {
  console.log(['HOOK: ' + hookLines.join(' / '), ...pts.map((x, i) => `${i + 1}: ${shortPoint(x)} | ${shortEz(easy && easy.points[i])}`), 'CTA: ' + T.follow].join('\n'));
  console.log(`wrote _reels/${id}${SUF}.txt`);
  process.exit(0);
}
const tmp = fs.mkdtempSync(path.join(OUT, 'tmp-'));
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
const shot = async (html, file, transparent) => {
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: file, omitBackground: transparent });
};
for (const [i, s] of slides.entries()) {
  await shot(s.bg, path.join(tmp, `b${i}.png`), false);
  await shot(s.txt, path.join(tmp, `t${i}.png`), true);
}
// Covers: the Instagram grid thumbnail (1080x1920; the grid shows the middle 1080x1440) and a 4:5 image for Facebook.
const ogt = (LANG ? hookLines : (meta.og_title && meta.og_title.length ? meta.og_title : [en.title])).map(esc).join('<br>');
const coverCss = `
.cv{position:absolute;inset:0;overflow:hidden;background:#00255f;font-family:Nunito,'Zen Kaku Gothic New',sans-serif}
.cv img.ph{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cv .sh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,20,45,.15) 0%,rgba(0,20,45,.05) 30%,rgba(0,20,45,.55) 55%,rgba(0,20,45,.92) 100%)}
.cv .in{position:absolute;left:72px;right:72px;display:flex;flex-direction:column;gap:26px}
.cv .chip{align-self:flex-start;background:#037a50;color:#fff;font-weight:900;font-size:44px;padding:12px 34px;border-radius:50px;letter-spacing:1px}
.cv h1{color:#fff;font-weight:900;line-height:1.05;letter-spacing:-1px;text-shadow:0 4px 24px rgba(0,0,0,.45)}
.cv .ez{color:#b9f0d6;font-family:'Zen Kaku Gothic New';font-weight:900;line-height:1.35;text-shadow:0 2px 12px rgba(0,0,0,.5)}
.cv .brand{position:absolute;left:72px;right:72px;display:flex;justify-content:space-between;align-items:center;color:#fff;font-weight:800}
.cv .brand img{height:64px}
.cv .cr{position:absolute;right:24px;bottom:14px;color:rgba(255,255,255,.75);font-size:20px;font-weight:700}`;
const coverHtml = (h, fs1, fs2, bottom, brandTop) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}${coverCss}</style></head><body style="width:1080px;height:${h}px">
<div class="cv"><img class="ph" src="${photo}"><div class="sh"></div>
<div class="brand" style="top:${brandTop}px"><img src="${logoDark}"><span style="font-size:34px">${esc(date)}</span></div>
<div class="in" style="bottom:${bottom}px"><span class="chip">${tag}</span><h1 style="font-size:${fs1}px">${ogt}</h1>${meta.og_sub ? `<p class="ez" style="font-size:${fs2}px">${esc(meta.og_sub)}</p>` : ''}</div>
${credit ? `<div class="cr">${esc(credit)}</div>` : ''}</div></body></html>`;
const covers = [];
if (photo) {
  await p.setViewportSize({ width: 1080, height: 1920 });
  await p.setContent(coverHtml(1920, LANG ? 88 : 112, 52, 300, 300), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(OUT, `${id}${SUF}-cover.jpg`), type: 'jpeg', quality: 86 });
  await p.setViewportSize({ width: 1080, height: 1350 });
  await p.setContent(coverHtml(1350, LANG ? 76 : 96, 46, 90, 60), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(OUT, `${id}${SUF}-fb.jpg`), type: 'jpeg', quality: 86 });
  covers.push(`${id}${SUF}-cover.jpg`, `${id}${SUF}-fb.jpg`);
}
await b.close();

// Each slide: background with a slow zoom (photo slides drift sideways too), text fades and slides up.
const FPS = 30, XF = 0.5;
const args = ['-y'];
// Owner's video clips (meta.json "reel_videos", paths under content/videos/) move behind the text slides instead of the still photo.
const vids = (meta.reel_videos || []).map(v => path.join(ROOT, v)).filter(v => fs.existsSync(v));
const vidFor = (i) => (vids.length && i < slides.length - 1) ? vids[i % vids.length] : null;
slides.forEach((s, i) => vidFor(i)
  ? args.push('-stream_loop', '-1', '-t', s.dur.toFixed(2), '-i', vidFor(i))
  : args.push('-i', path.join(tmp, `b${i}.png`)));
slides.forEach((s, i) => args.push('-loop', '1', '-framerate', String(FPS), '-t', s.dur.toFixed(2), '-i', path.join(tmp, `t${i}.png`)));
const totalDur = slides.reduce((a, s) => a + s.dur, 0) - XF * (slides.length - 1);
// Background music (made in tools/reel_music.mjs). Silent reels are shown to fewer people.
const wav = path.join(tmp, 'music.wav');
writeMusic(wav, totalDur + 0.5, order);
args.push('-i', wav);
const n = slides.length;
let fc = '';
slides.forEach((s, i) => {
  const d = Math.round(s.dur * FPS);
  const drift = !light && i < n - 1 ? (i % 2 ? `(iw-iw/zoom)*(1-on/${d})` : `(iw-iw/zoom)*(on/${d})`) : `iw/2-(iw/zoom/2)`;
  if (vidFor(i)) {
    fc += `[${i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=${FPS},eq=brightness=-0.06,trim=duration=${s.dur.toFixed(2)},setpts=PTS-STARTPTS,format=yuv420p,setsar=1[bg${i}];`;
  } else {
    fc += `[${i}:v]scale=1296:2304,zoompan=z='1+0.10*on/${d}':d=${d}:x='${drift}':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=${FPS},format=yuv420p,setsar=1[bg${i}];`;
  }
  if (s.delay === 0) {  // shown at once, so the first frame (the thumbnail) already has the title
    fc += `[${n + i}:v]format=rgba[tx${i}];[bg${i}][tx${i}]overlay=x=0:y=0:shortest=1,format=yuv420p[v${i}];`;
    return;
  }
  fc += `[${n + i}:v]format=rgba,fade=in:st=${(s.delay || 0.15).toFixed(2)}:d=0.55:alpha=1[tx${i}];`;
  fc += `[bg${i}][tx${i}]overlay=x=0:y='if(lt(t,${((s.delay || 0.15) + 0.55).toFixed(2)}),70*max(0,1-(t-${(s.delay || 0.15).toFixed(2)})/0.55),0)':shortest=1,format=yuv420p[v${i}];`;
});
let last = 'v0', t = slides[0].dur;
for (let i = 1; i < n; i++) {
  fc += `[${last}][v${i}]xfade=transition=${i === n - 1 ? 'fade' : 'smoothleft'}:duration=${XF}:offset=${(t - XF).toFixed(2)}[x${i}];`;
  last = `x${i}`; t = t - XF + slides[i].dur;
}
fc = fc.replace(/;$/, '');
const mp4 = path.join(OUT, `${id}${SUF}.mp4`);
args.push('-filter_complex', fc, '-map', `[${last}]`, '-map', `${2 * n}:a`, '-shortest', '-c:v', 'libx264', '-preset', 'slow', '-crf', '30',
  '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', mp4);
execFileSync('ffmpeg', args, { stdio: 'ignore' });
fs.rmSync(tmp, { recursive: true, force: true });


const dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).toString().trim();
console.log(`made _reels/${id}${SUF}.mp4 (covers: ${covers.join(', ') || 'none'}) (${Number(dur).toFixed(1)} s, ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB) and _reels/${id}${SUF}.txt`);
