// Camera move library. One narration line = one shot = one move from this table, aimed at a named subject.
// Every move is "from -> (mid) -> to" in three numbers: az (degrees round the subject, 0 = straight on, + = camera to the subject's left/our right),
// el (degrees above level) and fill (subject width / frame width: 0.5 = half the frame, 1.5 = macro, bigger than the frame).
// All shots are joined into ONE smooth path (monotone cubic: no overshoot, no cut, never still). Only "flip" starts a new path, hidden by a card flip.
// Override per line in story.json:  "cam": { "from": { "fill": 0.9 }, "to": { "az": 20 }, "travel": 0.4 }
export const MOVES = {
  macroPush: { from: { az: -10, el: 6, fill: 1.5 }, to: { az: -4, el: 9, fill: 1.8 } },                     // opening: start inside the detail, creep closer
  pullBack: { from: { az: -4, el: 8, fill: 1.5 }, to: { az: 10, el: 13, fill: 0.55 } },                      // from the detail out to the whole subject
  pushIn: { from: { az: -8, el: 11, fill: 0.5 }, to: { az: 0, el: 8, fill: 0.85 } },                         // travel to the subject and keep closing
  slowPush: { from: { az: 4, el: 9, fill: 0.62 }, to: { az: 0, el: 8, fill: 0.74 } },                        // a held shot that still breathes
  orbit: { from: { az: -32, el: 12, fill: 0.66 }, to: { az: 32, el: 12, fill: 0.7 }, steps: 5 },             // arc round the subject
  whip: { travel: 0.28, blur: 1.5, from: { az: 14, el: 10, fill: 0.7 }, to: { az: 6, el: 9, fill: 0.8 } },   // fast blurred swing to a new subject, then settle
  flip: { cut: true, from: { az: -6, el: 6, fill: 0.7 }, to: { az: 0, el: 7, fill: 0.82 } },                 // card flip to a subject somewhere else (a cross-section station)
  reveal: { from: { az: 0, el: 3, fill: 0.78 }, mid: { az: -10, el: 14, fill: 0.9 }, to: { az: -18, el: 24, fill: 0.98 } },   // cross-section reveal: level with the cut face, then crane up and round
  follow: { from: { az: 20, el: 10, fill: 0.6 }, to: { az: 8, el: 10, fill: 0.66 }, every: 0.3 },            // stays locked on a moving subject
  topDown: { from: { az: 0, el: 66, fill: 0.75 }, to: { az: 6, el: 74, fill: 0.9 } },                        // looking down on a table or an open body part
  lowAngle: { from: { az: -14, el: -8, fill: 0.6 }, to: { az: -6, el: -4, fill: 0.7 } },                     // from below, looking up
};
const TAN_H = Math.tan((42 / 2) * Math.PI / 180) * 9 / 16, TAN_V = Math.tan((42 / 2) * Math.PI / 180);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// eye and look-at for one framing of a subject { c, r, front }
export function frame(sub, f, subjectY = 0.44) {
  const az = f.az * Math.PI / 180, el = f.el * Math.PI / 180, fx = sub.front[0], fz = sub.front[2], fl = Math.hypot(fx, fz) || 1;
  const hx = (fx * Math.cos(az) + fz * Math.sin(az)) / fl, hz = (-fx * Math.sin(az) + fz * Math.cos(az)) / fl;
  const dir = [hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)], d = sub.r / (TAN_H * f.fill);
  const dot = dir[1], upv = [-dir[0] * dot, 1 - dir[1] * dot, -dir[2] * dot], ul = Math.hypot(...upv) || 1, off = (0.5 - subjectY) * 2 * d * TAN_V;
  const s = [0, 1, 2].map((i) => -upv[i] / ul * off);
  return [sub.c[0] + dir[0] * d + s[0], sub.c[1] + dir[1] * d + s[1], sub.c[2] + dir[2] * d + s[2], sub.c[0] + s[0], sub.c[1] + s[1], sub.c[2] + s[2]];
}

function pchip(ts, ys) {   // monotone cubic through (ts, ys): C1, no overshoot
  const n = ts.length, d = [], m = new Array(n); if (n === 1) return () => ys[0];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (ts[i + 1] - ts[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const w1 = 2 * (ts[i + 1] - ts[i]) + (ts[i] - ts[i - 1]), w2 = (ts[i + 1] - ts[i]) + 2 * (ts[i] - ts[i - 1]); m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); } }
  return (t) => { t = clamp(t, ts[0], ts[n - 1]); let i = 0; while (i < n - 2 && ts[i + 1] < t) i++; const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1]; };
}

// Build the whole camera from the shot list in story.json. subjAt(name, t) -> { c, r, front } (the film is posed at t first, so subjects can move).
export function buildCamera(T, subjAt, LOOK) {
  const shots = [];
  for (const L of T.lines) { const list = L.shots ?? [{ move: L.move ?? 'slowPush', on: L.on, cam: L.cam }];
    list.forEach((s, j) => { const sp = s.span ?? [j / list.length, (j + 1) / list.length]; if (!MOVES[s.move]) throw new Error(`story.json line ${L.i + 1}: unknown move "${s.move}". Use one of: ${Object.keys(MOVES).join(', ')}`);
      if (!s.on) throw new Error(`story.json line ${L.i + 1}: every shot needs "on": "<subject name>"`);
      shots.push({ move: s.move, on: s.on, cam: s.cam ?? {}, line: L.i, t0: lerp(L.t0, L.t1, sp[0]), t1: lerp(L.t0, L.t1, sp[1]) }); }); }
  const tracks = [], cuts = [], whips = []; let cur = null, prev = null;
  for (const s of shots) {
    const M = MOVES[s.move], o = s.cam, dur = s.t1 - s.t0, first = !cur, cut = M.cut && !first;
    if (first || cut) { cur = { t0: s.t0, keys: [] }; tracks.push(cur); if (cut) cuts.push(s.t0); }
    const travel = first || cut ? 0 : Math.min(o.travel ?? M.travel ?? (prev && prev.on === s.on ? 0.45 : 0.6), dur * 0.45);
    if (M.blur && travel > 0) whips.push([s.t0, s.t0 + travel, M.blur]);
    const from = { ...M.from, ...o.from }, to = { ...M.to, ...o.to }, mid = M.mid || o.mid ? { ...M.mid, ...o.mid } : null;
    const a = s.t0 + travel, n = M.every ? Math.max(3, Math.ceil((s.t1 - a) / M.every) + 1) : (o.steps ?? M.steps ?? 3);
    for (let i = 0; i < n; i++) { const u = i / (n - 1), t = lerp(a, s.t1, u), e = u * u * (3 - 2 * u) * 0.6 + u * 0.4;   // mostly eased, never fully still
      const f = mid ? (u < 0.5 ? mixF(from, mid, e * 2) : mixF(mid, to, e * 2 - 1)) : mixF(from, to, e);
      const key = [t, ...frame(subjAt(s.on, t), f, LOOK.subjectY)]; const last = cur.keys[cur.keys.length - 1]; if (last && key[0] - last[0] < 0.02) key[0] = last[0] + 0.02; cur.keys.push(key); }
    cur.t1 = s.t1; prev = s;
  }
  for (const tr of tracks) { const ts = tr.keys.map((k) => k[0]); tr.f = [1, 2, 3, 4, 5, 6].map((c) => pchip(ts, tr.keys.map((k) => k[c]))); }
  const trackOf = (t) => { let k = 0; while (k < tracks.length - 1 && t >= tracks[k + 1].t0) k++; return tracks[k]; };
  return { shots, tracks, cuts,
    trackAt: (t) => { const tr = trackOf(t), i = tracks.indexOf(tr); return [tr.t0, i < tracks.length - 1 ? tracks[i + 1].t0 : 1e9]; },
    flipAt: (t) => { for (const c of cuts) { if (t >= c - 0.16 && t < c) return (Math.PI / 2) * Math.pow(clamp((t - (c - 0.16)) / 0.16), 1.1); if (t >= c && t < c + 0.25) return -(Math.PI / 2) * Math.pow(1 - clamp((t - c) / 0.25), 2); } return 0; },
    blurAt: (t) => { for (const w of whips) if (t >= w[0] - 0.03 && t <= w[1] + 0.03) return w[2]; return 1; },
    eval: (t) => trackOf(t).f.map((f) => f(t)) };
}
const mixF = (a, b, k) => ({ az: lerp(a.az, b.az, k), el: lerp(a.el, b.el, k), fill: Math.exp(lerp(Math.log(a.fill), Math.log(b.fill), k)) });
export const evalCamera = (CAM, t) => CAM.eval(t);
