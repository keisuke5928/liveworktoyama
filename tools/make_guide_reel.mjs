// Make a vertical reel (1080x1920 MP4, about 15 s, with background music) that introduces a life guide,
// using a background video clip (for example one made with fal.ai) and text cards on top.
//   node tools/make_guide_reel.mjs content/reels/<slug>.json
// The JSON gives: guide (slug), video (path to the clip), ai (true when the clip is AI-made),
// hook (1-2 lines), hook_easy, points [{en, easy}] x3 (facts from the guide only), cta.
// Output (not committed): _reels/guide-<slug>.mp4 and _reels/guide-<slug>.txt (caption).
// When the JSON has "scenes" (dates, money, steps), the reel is motion graphics made by tools/motion_reel.mjs:
// no fal.ai clip, no cost, no AI footage.
// The text says "AI-generated video" on every card when ai is true.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { writeMusic } from './reel_music.mjs';
import { renderMotion } from './motion_reel.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_reels');
const SITE = 'liveworktoyama.com';
const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const slug = cfg.guide;
const id = `guide-${slug}`;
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
const pts = cfg.points.slice(0, 3);
const total = pts.length + 2;
const doc = (inner) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${inner}</body></html>`;
const prog = (n) => `<div class="prog">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
const ai = cfg.ai ? '<p class="ai">AI-generated video · AIで つくった えいぞう</p>' : '';
const layer = (n, body) => doc(`<div class="shade"></div><div class="layer">${prog(n)}<div class="top"><img src="${logoDark}"><span class="tag">GUIDE</span></div><div class="fill"></div>${body}${ai}<div class="fill" style="flex:.12"></div></div>`);
const ptSize = (t) => t.length > 110 ? 56 : 68;
const url = `${SITE}/en${cfg.link || `/guides/${slug}/`}`;
let totalDur;
const mp4 = path.join(OUT, `${id}.mp4`);
if (cfg.scenes) {
  fs.mkdirSync(OUT, { recursive: true });
  totalDur = await renderMotion(cfg, mp4);
} else {
const slides = [
  { txt: layer(1, `<div><p class="hook">${esc(cfg.hook[0])}${cfg.hook[1] ? `<span class="b">${esc(cfg.hook[1])}</span>` : ''}</p><p class="hk-ez">${esc(cfg.hook_easy || '')}</p></div>`), dur: 3.0 },
  ...pts.map((p, i) => ({ txt: layer(i + 2, `<div class="panel"><span class="num">${i + 1}</span><p class="pt" style="font-size:${ptSize(p.en)}px">${esc(p.en)}</p><div class="bar"></div><p class="ez">${esc(p.easy)}</p></div>`), dur: 3.3 })),
  { txt: layer(total, `<div class="panel"><span class="follow">Follow for Toyama tips</span><p class="pt" style="font-size:54px">${esc(cfg.cta || 'Full guide in 5 languages')}</p><div class="bar"></div><p class="url" style="margin-top:30px">${SITE}</p><p class="ez">ぜんぶの ガイドは プロフィールの リンクから</p></div>`), dur: 3.2 },
];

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

// Background: the clip fills the whole reel. It is slowed a little and played again from the start at a
// slide change (where the text changes too), so the jump is not noticed.
const FPS = 30, XF = 0.4;
totalDur = slides.reduce((a, s) => a + s.dur, 0) - XF * (slides.length - 1);
const clip = path.resolve(ROOT, cfg.video);
const clipDur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', clip]).toString());
const cut = slides[0].dur + slides[1].dur + slides[2].dur - 2 * XF;  // second pass starts at slide 4
const slow1 = Math.max(1, cut / clipDur);
const rest = totalDur - cut + 0.2;
const slow2 = Math.max(1, rest / clipDur);
const wav = path.join(tmp, 'music.wav');
writeMusic(wav, totalDur + 0.5, slug.length);
const args = ['-y', '-i', clip, '-i', clip];
slides.forEach((s) => args.push('-loop', '1', '-framerate', String(FPS), '-t', s.dur.toFixed(2), '-i', path.join(tmp, `t${slides.indexOf(s)}.png`)));
args.push('-i', wav);
const fit = 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1';
let fc = `[0:v]${fit},setpts=${slow1.toFixed(3)}*PTS,fps=${FPS},trim=0:${cut.toFixed(2)},setpts=PTS-STARTPTS[a];`
  + `[1:v]${fit},setpts=${slow2.toFixed(3)}*PTS,fps=${FPS},trim=0:${rest.toFixed(2)},setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1[bg];`;
// text cards: each fades in and out, joined with short crossfades
let t = 0, last = '';
slides.forEach((s, i) => {
  fc += `[${i + 2}:v]format=rgba,fade=t=in:st=0:d=0.35:alpha=1,fade=t=out:st=${(s.dur - 0.35).toFixed(2)}:d=0.35:alpha=1,setpts=PTS-STARTPTS+${t.toFixed(2)}/TB[t${i}];`;
  t += s.dur - XF;
});
last = 'bg';
slides.forEach((s, i) => { fc += `[${last}][t${i}]overlay=0:0:eof_action=pass[o${i}];`; last = `o${i}`; });
fc = fc.replace(/;$/, '');
args.push('-filter_complex', fc, '-map', `[${last}]`, '-map', `${slides.length + 2}:a`, '-t', totalDur.toFixed(2),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', mp4);
execFileSync('ffmpeg', args, { stdio: 'ignore' });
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
  cfg.ai ? '🎞️ The video is AI-generated (made with fal.ai). The tips come from our guide.' : '',
  'Private information site, not a public office.', '',
  '#toyama #富山 #富山県 #toyamajapan #lifeinjapan #workinjapan #foreignersinjapan #nguoiviettainhat #orangindonesiadijepang #liveworktoyama',
].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
fs.writeFileSync(path.join(OUT, `${id}.txt`), caption + '\n');
console.log(`made _reels/${id}.mp4 (${totalDur.toFixed(1)} s, ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB) and _reels/${id}.txt`);
