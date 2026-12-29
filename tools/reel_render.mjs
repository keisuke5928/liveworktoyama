// Joins the scenes of a reel: each scene has its own background picture (moving slowly, a different move each time)
// and a transparent text layer. Used by tools/make_reel.mjs (news) and tools/make_guide_reel.mjs (guides).
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { writeMusic } from './reel_music.mjs';

export const FPS = 30, XF = 0.5;
// slides: [{ bg, text, dur, video }]  bg and text are file paths; video (optional) is a clip used in place of bg.
// still: true keeps the picture centred (illustrated design). Returns the length in seconds.
export function renderSlides({ slides, tmp, mp4, seed, still = false }) {
  const n = slides.length, args = ['-y'];
  slides.forEach((s) => s.video ? args.push('-stream_loop', '-1', '-t', s.dur.toFixed(2), '-i', s.video) : args.push('-i', s.bg));
  slides.forEach((s) => args.push('-loop', '1', '-framerate', String(FPS), '-t', s.dur.toFixed(2), '-i', s.text));
  const total = slides.reduce((a, s) => a + s.dur, 0) - XF * (n - 1);
  const wav = path.join(tmp, 'music.wav');
  writeMusic(wav, total + 0.5, seed);  // silent reels are shown to fewer people
  args.push('-i', wav);
  let fc = '';
  slides.forEach((s, i) => {
    const d = Math.round(s.dur * FPS), cx = 'iw/2-(iw/zoom/2)', cy = 'ih/2-(ih/zoom/2)', k = `on/${d}`;
    // closer, to the right, farther, to the left
    const move = still ? [`1+0.10*${k}`, cx, cy] : [
      [`1+0.12*${k}`, cx, cy], ['1.12', `(iw-iw/zoom)*${k}`, cy], [`1.12-0.12*${k}`, cx, cy], ['1.12', `(iw-iw/zoom)*(1-${k})`, cy]][i % 4];
    fc += s.video
      ? `[${i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=${FPS},eq=brightness=-0.06,trim=duration=${s.dur.toFixed(2)},setpts=PTS-STARTPTS,format=yuv420p,setsar=1[bg${i}];`
      : `[${i}:v]scale=2160:3840:force_original_aspect_ratio=increase,crop=2160:3840,zoompan=z='${move[0]}':d=${d}:x='${move[1]}':y='${move[2]}':s=1080x1920:fps=${FPS},format=yuv420p,setsar=1[bg${i}];`;
    fc += i === 0  // the first frame (the thumbnail) already has the title
      ? `[${n}:v]format=rgba[tx0];[bg0][tx0]overlay=x=0:y=0:shortest=1,format=yuv420p[v0];`
      : `[${n + i}:v]format=rgba,fade=in:st=0.15:d=0.55:alpha=1[tx${i}];[bg${i}][tx${i}]overlay=x=0:y='if(lt(t,0.70),70*max(0,1-(t-0.15)/0.55),0)':shortest=1,format=yuv420p[v${i}];`;
  });
  let last = 'v0', t = slides[0].dur;
  for (let i = 1; i < n; i++) {
    fc += `[${last}][v${i}]xfade=transition=${i === n - 1 ? 'fade' : 'smoothleft'}:duration=${XF}:offset=${(t - XF).toFixed(2)}[x${i}];`;
    last = `x${i}`; t = t - XF + slides[i].dur;
  }
  args.push('-filter_complex', fc.replace(/;$/, ''), '-map', `[${last}]`, '-map', `${2 * n}:a`, '-t', total.toFixed(2), '-c:v', 'libx264', '-preset', 'slow', '-crf', '28',
    '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', mp4);
  execFileSync('ffmpeg', args, { stdio: 'ignore' });
  return total;
}
