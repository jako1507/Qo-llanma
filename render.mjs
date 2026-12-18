// Frame-exact renderer: headless Chrome draws film.js one frame at a time, ffmpeg encodes.
//   node render.mjs --stills=auto            one still per shot -> stills/ (replaces the folder)   --stills=1.5,4,7.2 adds t_<time>.jpg files for those seconds
//   node render.mjs --sheet=12               contact sheet of 12 evenly spaced frames -> out/sheet.jpg
//   node render.mjs --pencheck               hand contact / no-penetration gate -> out/pencheck.txt
//   node render.mjs --bench                  times a few frames and prints the render estimate for THIS film on THIS computer
//   node render.mjs --video --quality=preview|final [--jobs=3] [--out=out/x.mp4]     (adds sound/mix.wav when it exists)
// Cloud (Claude's own workspace): node render.mjs --video --quality=cloud --upscale --jobs=2 --out=out/final.mp4
// Options: --n=sub-frames  --s=scale (1 = 1080x1920)  --from=sec --to=sec
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const b = a.replace(/^--/, ''), i = b.indexOf('='); return i < 0 ? [b, true] : [b.slice(0, i), b.slice(i + 1)]; }));
const ROOT = path.dirname(fileURLToPath(import.meta.url)); process.chdir(ROOT);
const FPS = 30, QUAL = { preview: { s: 0.5, n: 4, crf: 20 }, final: { s: 1, n: 16, crf: 15 }, cloud: { s: 0.6667, n: 2, crf: 16 } };   // cloud: for Claude's own workspace (software graphics): 720x1280 render, upscaled to 1080x1920 on join
const Qy = QUAL[args.quality] ?? {}, S = +(args.s ?? Qy.s ?? 1), N = +(args.n ?? Qy.n ?? 8), CRF = +(args.crf ?? Qy.crf ?? 16);
fs.mkdirSync('out', { recursive: true });
const LOG = 'out/render.log', log = (...a) => { const s = a.join(' '); if (!args.worker) console.log(s); fs.appendFileSync(LOG, s + '\n'); };
const fail = (msg) => { console.error('\nERROR: ' + msg + '\n'); fs.appendFileSync(LOG, 'ERROR: ' + msg + '\n'); process.exit(1); };
if (!args.worker) fs.writeFileSync(LOG, `# ${new Date().toISOString()}  node render.mjs ${process.argv.slice(2).join(' ')}\n`);
const need = (cmd) => { try { return spawnSync(cmd, ['-version'], { stdio: 'ignore' }).status === 0; } catch { return false; } };

// ---------- video: split the frame range over parallel workers, join, add the sound
if (args.video && !args.worker) {
  if (!need('ffmpeg')) fail('ffmpeg was not found. Mac: brew install ffmpeg   Windows: winget install Gyan.FFmpeg (then open a new terminal).');
  const info = await withPage(0.25, async (page) => page.evaluate('window.filmInfo'));
  const f0 = Math.round(+(args.from ?? 0) * FPS), f1 = args.to ? Math.round(+args.to * FPS) : info.frames, total = f1 - f0;
  const jobs = Math.max(1, Math.min(+(args.jobs ?? (os.cpus().length >= 8 && os.totalmem() > 12e9 ? 3 : os.cpus().length >= 4 ? 2 : 1)), Math.ceil(total / 30)));
  const out = args.out || `out/${args.quality || 'video'}.mp4`, t0 = Date.now(); fs.mkdirSync('out/parts', { recursive: true });
  log(`video: ${total} frames (${(total / FPS).toFixed(2)} s) at ${Math.round(1080 * S)}x${Math.round(1920 * S)}, ${N} sub-frames, ${jobs} parallel job(s)${info.hasVoice ? '' : '  [no voice yet: timing is estimated, run "npm run voice" first for the real film]'}`);
  const parts = []; let bad = false;
  await Promise.all(Array.from({ length: jobs }, (_, j) => new Promise((res) => {
    const a = f0 + Math.round(total * j / jobs), b = f0 + Math.round(total * (j + 1) / jobs), pf = `out/parts/p${j}.mp4`; parts.push(pf);
    const ch = spawn(process.execPath, [fileURLToPath(import.meta.url), '--video', '--worker', `--f0=${a}`, `--f1=${b}`, `--s=${S}`, `--n=${N}`, `--crf=${CRF}`, `--out=${pf}`, `--tag=${j}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    ch.stdout.on('data', (d) => { const s = String(d).trim(); if (s && j === 0) process.stdout.write('  ' + s.split('\n').pop() + '\n'); }); ch.stderr.on('data', (d) => { fs.appendFileSync(LOG, String(d)); });
    ch.on('close', (c) => { if (c !== 0) bad = true; res(); });
  })));
  if (bad) fail('a render job failed. Read out/render.log (look for [pageerror] or shader lines).');
  fs.writeFileSync('out/parts/list.txt', parts.sort().map((p) => `file '${path.basename(p)}'`).join('\n'));
  const mix = fs.existsSync('sound/mix.wav') && !args.from && !args.to, dur = (total / FPS).toFixed(4);
  const ff = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', 'out/parts/list.txt', ...(mix ? ['-i', 'sound/mix.wav', '-map', '0:v', '-map', '1:a', '-af', 'apad', '-c:a', 'aac', '-b:a', '256k'] : []), ...(args.upscale ? ['-vf', 'scale=1080:1920:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy']), '-t', dur, '-movflags', '+faststart', out];
  if (spawnSync('ffmpeg', ff, { stdio: 'inherit' }).status !== 0) fail('ffmpeg could not join the parts.');
  const secs = (Date.now() - t0) / 1000; log(`video -> ${out}   ${total} frames in ${secs.toFixed(0)} s (${(secs / total).toFixed(2)} s per frame)${mix ? ', with sound' : ', NO SOUND (sound/mix.wav missing)'}`);
  fs.writeFileSync('out/last_render.json', JSON.stringify({ out, frames: total, seconds: +secs.toFixed(1), perFrame: +(secs / total).toFixed(3), s: S, n: N, jobs, sound: mix }));
  const bad2 = fs.readFileSync(LOG, 'utf8').split('\n').filter((l) => /\[pageerror\]|\[page\] error|shader|ERROR/i.test(l)); if (bad2.length) { console.log('\nrender.log has problems:\n' + bad2.slice(0, 8).join('\n')); process.exit(2); }
  process.exit(0);
}

// ---------- everything else runs in one page
async function withPage(scale, fn) {
  let puppeteer; try { puppeteer = (await import('puppeteer')).default; } catch { fail('puppeteer is not installed. Run: npm install'); }
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff' };
  const server = http.createServer((req, res) => { const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0])); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const gl = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
  let browser; try { browser = await puppeteer.launch({ headless: true, protocolTimeout: 1800000, executablePath: process.env.CHROME_PATH || undefined, args: ['--hide-scrollbars', '--force-color-profile=srgb', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--enable-unsafe-swiftshader', ...gl] }); }
  catch (e) { fail('Chrome for rendering could not start. Run: npx puppeteer browsers install chrome\n(or set CHROME_PATH to your installed Chrome)\n' + String(e.message).split('\n')[0]); }
  const page = await browser.newPage(); await page.setViewport({ width: Math.round(1080 * scale), height: Math.round(1920 * scale), deviceScaleFactor: 1 });
  page.on('console', (m) => { const t = m.text(); if (['error', 'warning', 'warn'].includes(m.type()) && !/GPU stall|404|Automatic fallback to software|GroupMarkerNotSet/.test(t)) fs.appendFileSync(LOG, `[page] ${m.type()} ${t.slice(0, 600)}\n`); });
  page.on('pageerror', (e) => fs.appendFileSync(LOG, `[pageerror] ${e.message}\n`));
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?render=1&s=${scale}${args.film ? '&film=' + encodeURIComponent(args.film) : ''}${args.story ? '&story=' + encodeURIComponent(args.story) : ''}`, { waitUntil: 'load' });
  try { await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 240000 }); } catch { fail('the film did not finish loading in 4 minutes. Read out/render.log.'); }
  const err = await page.evaluate('window.__error || ""'); if (err) fail('film.js stopped with an error:\n' + err);
  if (!args.worker && !withPage.said) { withPage.said = true; const gpu = await page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'), e = c && c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; }); log('GPU: ' + gpu + (/swiftshader|llvmpipe|software/i.test(gpu) ? '   <- software rendering: it works, but slowly' : '')); }
  try { return await fn(page); } finally { server.closeAllConnections?.(); server.close(); await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 8000))]); try { browser.process()?.kill('SIGKILL'); } catch {} }
}
const grab = async (page, t, n, type = 'image/png') => Buffer.from(await page.evaluate((tt, nn, ty) => { window.renderAt(tt, nn); return document.getElementById('stage').toDataURL(ty, 0.93).split(',')[1]; }, t, n, type), 'base64');

if (args.video && args.worker) {
  await withPage(S, async (page) => {
    const f0 = +args.f0, f1 = +args.f1, type = args.fmt === 'jpeg' || (S < 1 && args.fmt !== 'png') ? 'image/jpeg' : 'image/png';
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', type === 'image/png' ? 'png' : 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', String(CRF), '-pix_fmt', 'yuv420p', '-profile:v', 'high',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', args.out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = f0; i < f1; i++) { const buf = await grab(page, i / FPS, N, type); if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if ((i - f0) % 30 === 29) { const s = (Date.now() - t0) / 1000; console.log(`frame ${i + 1 - f0}/${f1 - f0}, about ${Math.ceil((f1 - i - 1) * s / (i + 1 - f0))} s left`); } }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  });
  process.exit(0);
}
if (args.stills) {
  await withPage(S, async (page) => {
    const info = await page.evaluate('window.filmInfo'), dir = args.out || 'stills'; if (args.stills === 'auto') fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const list = args.stills === 'auto' ? info.shots.map((s, i) => [i + 1, +(i === 0 ? s[2] + 0.1 : (s[2] + s[3]) / 2 + 0.2).toFixed(2), s[0] + '_' + s[1]]).concat([[info.shots.length + 1, +(info.total - 0.1).toFixed(2), 'end']]) : String(args.stills).split(',').map((s, i) => [i + 1, parseFloat(s), 't']);
    for (const [i, t, name] of list) { const f = `${dir}/${String(i).padStart(2, '0')}_${name}_${t.toFixed(2)}s.jpg`; fs.writeFileSync(f, await grab(page, t, N, 'image/jpeg')); log('still ' + f); }
    log(`stills -> ${dir}/ (${list.length} files). Open and LOOK at every one before going on.`);
  });
} else if (args.sheet) {
  const cnt = +args.sheet || 12;
  await withPage(0.25, async (page) => {
    const b64 = await page.evaluate((cnt, n) => { const cols = Math.min(6, cnt), rows = Math.ceil(cnt / cols), st = document.getElementById('stage'), w = st.width, h = st.height, c = Object.assign(document.createElement('canvas'), { width: cols * w, height: rows * h }), g = c.getContext('2d');
      for (let i = 0; i < cnt; i++) { const t = (i + 0.5) / cnt * window.total; window.renderAt(t, n); const x = (i % cols) * w, y = Math.floor(i / cols) * h; g.drawImage(st, x, y); g.fillStyle = '#000'; g.fillRect(x, y, 74, 26); g.fillStyle = '#ff0'; g.font = 'bold 20px Arial, sans-serif'; g.fillText(t.toFixed(1) + 's', x + 5, y + 20); }
      return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }, cnt, N);
    const f = args.out || 'out/sheet.jpg'; fs.writeFileSync(f, Buffer.from(b64, 'base64')); log(`contact sheet -> ${f} (${cnt} frames across the whole film). Open and LOOK at it.`);
  });
} else if (args.pencheck) {
  await withPage(0.25, async (page) => {
    const total = await page.evaluate('window.total'), all = {};
    for (let a = 0; a < total; a += 2) { const w = await page.evaluate((x, y) => window.penCheck(x, y), a, Math.min(total, a + 2));
      for (const k in w) { const o = all[k] ?? (all[k] = { worst: 1e9, at: 0, gap: -1e9, gapAt: 0, held: false }); if (w[k].worst < o.worst) { o.worst = w[k].worst; o.at = w[k].at; } if (w[k].held) { o.held = true; if (w[k].gap > o.gap) { o.gap = w[k].gap; o.gapAt = w[k].gapAt; } } } }
    const keys = Object.keys(all).sort(), lines = []; let ok = true;
    if (!keys.length) lines.push('No hand contacts are registered (film.contact). That is fine only if no hand touches anything in this film.');
    for (const k of keys) { const o = all[k], pen = o.worst < -1.0, flo = o.held && o.gap > 4.0; if (pen || flo) ok = false;
      lines.push(`${pen || flo ? 'FAIL' : 'ok  '}  ${k.padEnd(34)} deepest ${String(o.worst).padStart(7)} mm at ${o.at} s${o.held ? `   widest gap while holding ${o.gap} mm at ${o.gapAt} s` : ''}${pen ? '   <- hand goes INSIDE the object' : ''}${flo ? '   <- hand is NOT touching while it should hold' : ''}`); }
    lines.push(ok ? 'PENCHECK PASS (negative = inside the object; limit -1.0 mm; holding gap limit 4.0 mm)' : 'PENCHECK FAIL: fix the grip (solve it again at that pose, or move the wrist) and run this again.');
    fs.writeFileSync('out/pencheck.txt', lines.join('\n') + '\n'); log(lines.join('\n')); if (!ok) process.exitCode = 1;
  });
} else if (args.bench) {
  const res = {}; let info;
  for (const q of ['preview', 'final']) await withPage(QUAL[q].s, async (page) => { info = await page.evaluate('window.filmInfo'); const type = QUAL[q].s < 1 ? 'image/jpeg' : 'image/png', ts = [0.13, 0.31, 0.47, 0.62, 0.78, 0.93].map((k) => k * info.total); await grab(page, ts[0], QUAL[q].n, type);
    const t0 = Date.now(); for (const t of ts) await grab(page, t, QUAL[q].n, type); res[q] = (Date.now() - t0) / 1000 / ts.length; });
  const jobs = os.cpus().length >= 8 && os.totalmem() > 12e9 ? 3 : os.cpus().length >= 4 ? 2 : 1, eff = jobs === 1 ? 1 : jobs === 2 ? 1.7 : 2.2, est = (q) => Math.ceil((info.frames * res[q] / eff + (q === 'preview' ? 6 : 22)) / 5) * 5, mm = (s) => s < 90 ? `${s} s` : `${(s / 60).toFixed(1)} min`;
  fs.writeFileSync('out/bench.json', JSON.stringify({ frames: info.frames, seconds: info.total, perFrame: res, jobs, estimate: { preview: est('preview'), final: est('final') } }));
  log(`bench: this film is ${info.frames} frames (${info.total.toFixed(1)} s).`);
  log(`  preview (540x960, 4 sub-frames):   ${res.preview.toFixed(2)} s per frame  -> about ${mm(est('preview'))} with ${jobs} parallel job(s)`);
  log(`  final   (1080x1920, 16 sub-frames): ${res.final.toFixed(2)} s per frame  -> about ${mm(est('final'))} with ${jobs} parallel job(s)`);
  log('Tell the user these numbers before you start a preview or final render.');
} else if (!args.video) console.log('usage: node render.mjs --stills=auto | --sheet=12 | --pencheck | --bench | --video --quality=preview|final');
process.exit(process.exitCode ?? 0);
