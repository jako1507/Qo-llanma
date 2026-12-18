// Quality gates for a rendered video. Run after every preview and final render:  node check.mjs [out/preview.mp4]
// Checks: frame count and duration against the timeline, picture size and frame rate, sound present, loudness near -14 LUFS, peak,
// no single-frame flash, no silent gap in the voice longer than 1 s, no shader/page errors in out/render.log, and the pencheck result.
import fs from 'node:fs'; import { spawnSync } from 'node:child_process';
const file = process.argv[2] || (fs.existsSync('out/final.mp4') && (!fs.existsSync('out/preview.mp4') || fs.statSync('out/final.mp4').mtimeMs > fs.statSync('out/preview.mp4').mtimeMs) ? 'out/final.mp4' : 'out/preview.mp4');
let bad = 0; const row = (ok, name, detail, warn) => { console.log(`${ok ? 'PASS' : warn ? 'WARN' : 'FAIL'}  ${name.padEnd(22)} ${detail}`); if (!ok && !warn) bad++; };
if (!fs.existsSync(file)) { console.log('FAIL  no video at ' + file + '. Render one first: npm run preview'); process.exit(1); }
const tl = fs.existsSync('timeline.json') ? JSON.parse(fs.readFileSync('timeline.json', 'utf8')) : null;
const pr = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_type,width,height,r_frame_rate,nb_read_frames,duration', '-of', 'json', file], { encoding: 'utf8' }).stdout || '{}');
const v = (pr.streams || []).find((s) => s.codec_type === 'video'), a = (pr.streams || []).find((s) => s.codec_type === 'audio');
console.log('checking ' + file);
row(!!tl, 'voice + timeline', tl ? `timeline.json: ${tl.total} s, voice ${tl.voice}` : 'timeline.json missing: run "npm run voice" (the film was rendered on estimated timing, without sound)');
if (v) {
  const frames = +v.nb_read_frames, want = tl ? Math.round(tl.total * 30) : frames;
  row(Math.abs(frames - want) <= 1, 'frame count', `${frames} frames, expected ${want} (${(frames / 30).toFixed(2)} s)`);
  row(v.r_frame_rate === '30/1', 'frame rate', v.r_frame_rate + ' (want 30/1)');
  row(v.width * 16 === v.height * 9, 'shape 9:16', `${v.width}x${v.height}${v.width < 1080 ? ' (preview size; the final is 1080x1920)' : ''}`);
  if (a) row(Math.abs(+a.duration - +v.duration) < 0.15, 'sound length', `audio ${(+a.duration).toFixed(2)} s, picture ${(+v.duration).toFixed(2)} s`);
  const ys = (spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-vf', 'scale=64:-1,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout.match(/YAVG=([\d.]+)/g) || []).map((x) => +x.slice(5));
  const fl = []; for (let i = 1; i < ys.length - 1; i++) if (Math.abs(ys[i - 1] - ys[i + 1]) < 8 && Math.abs(ys[i] - ys[i - 1]) > 30 && Math.abs(ys[i] - ys[i + 1]) > 30) fl.push(i);
  row(fl.length === 0, 'no flash frames', fl.length ? 'single-frame brightness jump at frame ' + fl.join(', ') + ' (look at it: node render.mjs --stills=' + fl.map((f) => (f / 30).toFixed(3)).join(',') + ')' : `brightness is steady over ${ys.length} frames`);
} else row(false, 'video stream', 'ffprobe found no picture in the file');
row(!!a, 'sound track', a ? 'present' : 'the video has no sound: run "npm run voice", then render again');
if (a) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, I = +(r.match(/I:\s+(-?[\d.]+) LUFS/g) || ['I: 0 LUFS']).pop().match(/-?[\d.]+/)[0], pk = +(r.match(/Peak:\s+(-?[\d.]+) dBFS/g) || ['Peak: 0 dBFS']).pop().match(/-?[\d.]+/)[0];
  row(Math.abs(I + 14) <= 1.0, 'loudness', `${I} LUFS (target -14, allowed -15 to -13)`); row(pk <= -0.9, 'peak', `${pk} dBFS (must stay under -1)`);
  const s = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-38dB:d=1.0', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, gaps = (s.match(/silence_start: [\d.]+/g) || []).map((x) => +x.split(' ')[1]).filter((t) => tl ? t < tl.total - 1.2 : true);
  row(gaps.length === 0, 'no dead air', gaps.length ? 'silence longer than 1 s starting at ' + gaps.map((t) => t.toFixed(1) + ' s').join(', ') : 'no silence longer than 1 s', true);
}
if (fs.existsSync('out/render.log')) { const L = fs.readFileSync('out/render.log', 'utf8').split('\n').filter((l) => /\[pageerror\]|\[page\] error|shader|WebGL: INVALID|ERROR/i.test(l)); row(L.length === 0, 'shader / page errors', L.length ? L.length + ' problem line(s) in out/render.log, first: ' + L[0].slice(0, 160) : 'none in out/render.log'); }
else row(false, 'shader / page errors', 'out/render.log missing', true);
if (fs.existsSync('out/pencheck.txt')) { const p = fs.readFileSync('out/pencheck.txt', 'utf8'); row(/PENCHECK PASS/.test(p), 'hand contact', /PENCHECK PASS/.test(p) ? 'pencheck passed' : 'pencheck failed: see out/pencheck.txt'); }
else row(false, 'hand contact', 'not run yet: npm run pencheck');
row(fs.existsSync('out/sheet.jpg'), 'contact sheet', fs.existsSync('out/sheet.jpg') ? 'out/sheet.jpg exists (you must have LOOKED at it)' : 'missing: npm run sheet');
console.log(bad ? `\n${bad} gate(s) FAILED. Fix them before you show or deliver the video.` : '\nALL GATES PASS');
process.exit(bad ? 1 : 0);
