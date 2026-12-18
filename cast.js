// Cast: the two bundled men, body poses, hand poses and the contact grips (fingers close until the skin touches, never inside).
// Coordinates: metres, y up, a man faces +z (toward the usual camera). Right arm = index 0, left arm = index 1.
// A hand pose is { p: [x, y, z] wrist position, r: [pitch, yaw, roll] (YXZ; [0,0,0] = palm down, fingers forward), curl: [index, middle, ring, little] 0..1, thumb: 0..1 }.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './lib.js';
import { loadHuman, poseHuman, solveGrip, handDepth, mix } from './human.js';
import { spoonSDF, sdMin, boxSDF, cylSDF } from './props.js';
export { poseHuman, solveGrip, handDepth, mix, track } from './human.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const HIP_SIT = 0.56, HIP_STAND = 0.927, TABLE_TOP = 0.75;

// ---------- the men. 'A': lighter skin, brown crop, white T-shirt. 'B': darker skin, black crop, grey T-shirt. Plain clothes, no logos.
export async function loadMan(film, kind = 'A', o = {}) {
  const base = kind === 'B'
    ? { file: './models/manB.glb', shirt: './models/suit_grey.png', buzz: 0x1c1512, skinTint: new THREE.Color(1.9, 1.62, 1.5), sss: 0x6a2a14, sssK: 0.3 }
    : { file: './models/manA.glb', shirt: './models/suit_white.png', shirtTint: new THREE.Color(0.86, 0.86, 0.885), sssK: 1.25, buzz: 0x3a281c };
  if (o.shirt) { base.shirt = './models/suit_white.png'; base.shirtTint = new THREE.Color(o.shirt); }   // any plain shirt colour, e.g. loadMan(film, 'A', { shirt: '#3d6f8e' })
  if (o.hair) base.buzz = new THREE.Color(o.hair).getHex();   // any hair colour for the short crop, e.g. { hair: '#c9a15a' }
  const Hm = await loadHuman(base.file, { ...base, name: o.name ?? 'man' + kind + film.people.length });
  Hm.seed = film.people.length * 0.37 + 0.2; film.scene.add(Hm.root); film.people.push(Hm); return Hm;
}

// ---------- hand poses
export const HAND = {
  open: { curl: [0.04, 0.04, 0.05, 0.06], thumb: 0.05, spread: 0.1 },
  relaxed: { curl: [0.2, 0.22, 0.25, 0.3], thumb: 0.2 },
  flat: { curl: [0.1, 0.08, 0.1, 0.14], thumb: 0.2 },
  fist: { curl: [0.72, 0.8, 0.86, 0.92], thumb: 0.7 },
  point: { curl: [0.02, 0.92, 0.95, 0.95], thumb: 0.75 },
  claw: { curl: [0.5, 0.55, 0.6, 0.65], thumb: 0.5 },
};
// normalise a hand pose to explicit joint angles, so solved grips and loose presets blend cleanly
export const HPn = (h, ai) => { const th = h.thumb ?? 0.3; return { p: h.p, r: h.r ?? [0, 0, 0], pole: h.pole ?? [ai === 0 ? -0.7 : 0.7, -0.6, -0.35], spread: h.spread ?? 0, fj: h.fj ?? (h.curl ?? [0.2, 0.2, 0.2, 0.2]).map((c) => [c * 1.25, c * 1.35, c * 0.9]), tj: h.tj ?? [0, 0, 0.35 * th, 0.5 * th, 0.7 * th] }; };
export const fingersOf = (g) => ({ fj: g.fj, tj: g.tj, spread: g.spread });
const eulerQ = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ'));
// wrist position that puts the hand-local point loc (e.g. palm centre [0, -0.022, 0.07]) on the world point pt
export const wristFor = (pt, r, loc) => pt.clone().sub(V(loc[0], loc[1], loc[2]).applyQuaternion(eulerQ(r))).toArray();
export const PALM = [0, -0.022, 0.07];

// keyed named states: keys = [[t, 'name'], ...] -> [fromName, toName, blend]; weight(st, 'name') = how much of that state is active
export const stateAt = (keys, t) => { if (t <= keys[0][0]) return [keys[0][1], keys[0][1], 0]; const n = keys.length; if (t >= keys[n - 1][0]) return [keys[n - 1][1], keys[n - 1][1], 0]; let i = 0; while (keys[i + 1][0] < t) i++; return [keys[i][1], keys[i + 1][1], smooth(clamp((t - keys[i][0]) / (keys[i + 1][0] - keys[i][0])))]; };
export const weight = (st, name) => (st[0] === name ? 1 - st[2] : 0) + (st[1] === name ? st[2] : 0);
// blend named hand poses along a state track: handAt(keys, { rest: {...}, lift: {...} }, t, armIndex)
export const handAt = (keys, poses, t, ai) => { const st = stateAt(keys, t); const out = mix(HPn(poses[st[0]], ai), HPn(poses[st[1]], ai), st[2]); if (st[0] !== st[1]) out.p[1] += (poses[st[0]].hop ?? poses[st[1]].hop ?? 0) * 4 * st[2] * (1 - st[2]); return out; };

// ---------- body pose. Call once per man inside film.act(t).
//   manPose(man, t, { at: [x, z], sit: 1, yaw: 0, lean: 0.1, headPitch: 0.1, headYaw: 0, gaze: [0, 0], mouth: 0, brow: 0, hands: (man) => [right, left] })
// sit: 1 = on a chair (hips 0.56 m), 0 = standing (hips 0.927 m). lean/headPitch: + = forward/down (radians). Without hands, they rest.
export function manPose(Hm, t, o = {}) {
  const sit = o.sit ?? 1, yaw = o.yaw ?? 0, at = o.at ?? [0, -0.66], y = o.y ?? lerp(HIP_STAND, HIP_SIT, sit);
  const blink = o.blink ?? clamp(Math.max(0.24, 1 - Math.abs(((t * 0.37 + Hm.seed) % 1) - 0.5) * 30));
  const P = { pos: [at[0], y, at[1]], sit, yaw, lean: o.lean ?? (sit ? 0.12 : 0.02), twist: o.twist ?? 0, walk: o.walk ?? null, headPitch: o.headPitch ?? 0.08, headYaw: o.headYaw ?? 0, gaze: o.gaze ?? [0, 0.05], brow: o.brow ?? 0, blink, mouth: o.mouth ?? 0.03 };
  const rest = (Hm) => restHands(Hm, P);
  P.hands = o.hands ? (Hm) => { const h = o.hands(Hm), r = rest(Hm); return [HPn(h[0] ?? r[0], 0), HPn(h[1] ?? r[1], 1)]; } : rest;
  Hm.lastP = P; poseHuman(Hm, P); return P;
}
// offset from the hips in the man's own directions (dx = to his left / our right when he faces us, dz = forward)
export const rel = (P, dx, dy, dz) => { const c = Math.cos(P.yaw ?? 0), s = Math.sin(P.yaw ?? 0); return [P.pos[0] + dx * c + dz * s, P.pos[1] + dy, P.pos[2] - dx * s + dz * c]; };
export function restHands(Hm, P) {
  const yw = P.yaw ?? 0;
  if ((P.sit ?? 1) > 0.5) return [HPn({ p: rel(P, -0.13, 0.085, 0.3), r: [0.12, yw + 0.12, 0.1], ...HAND.relaxed }, 0), HPn({ p: rel(P, 0.13, 0.085, 0.3), r: [0.12, yw - 0.12, -0.1], ...HAND.relaxed }, 1)];
  return [HPn({ p: rel(P, -0.25, -0.13, 0.03), r: [0.9, yw, -0.2], ...HAND.relaxed }, 0), HPn({ p: rel(P, 0.25, -0.13, 0.03), r: [0.9, yw, 0.2], ...HAND.relaxed }, 1)];
}
export const mouthPoint = (Hm) => Hm.head.localToWorld(V(0, 0.02, 0.1));
export const eyePoint = (Hm) => Hm.head.localToWorld(V(0, 0.098, 0.09));
export const headCentre = (Hm) => Hm.head.localToWorld(V(0, 0.09, 0.0));
export const chestPoint = (Hm) => Hm.torso.localToWorld(V(0, 0.36, 0.14));
export const bellyPoint = (Hm) => Hm.torso.localToWorld(V(0, 0.16, 0.15));
export const wristPoint = (Hm, ai) => Hm.bones['wrist.' + (ai ? 'L' : 'R')].getWorldPosition(V(0, 0, 0));
export const fingertip = (Hm, ai, finger = 2) => Hm.bones[`finger${finger}-3.${ai ? 'L' : 'R'}`].getWorldPosition(V(0, 0, 0));   // finger 1 = thumb ... 5 = little
export const knuckle = (Hm, ai, finger = 2) => Hm.bones[`finger${finger}-1.${ai ? 'L' : 'R'}`].getWorldPosition(V(0, 0, 0));
// walking: manPose(man, t, { sit: 0, at: [x, z], yaw, walk: walkCycle(distanceWalked) })
export const walkCycle = (dist, amp = 1) => [dist / 0.8 * Math.PI, amp];

// ---------- contact grips. Each returns a solved hand pose (wrist + every finger joint) to use in hands(); solve once after loading, at a reference pose.
function solveWith(Hm, ai, hz, sdf, opts) { const P = { ...Hm.lastP }, other = (typeof P.hands === 'function' ? P.hands(Hm) : P.hands)[1 - ai]; P.hands = () => (ai === 0 ? [hz, other] : [other, hz]); const g = solveGrip(Hm, P, ai, hz, sdf, opts); poseHuman(Hm, Hm.lastP); return g; }
// a deep slab under a table top, so the solver's way out is always up
export const tableSolid = (x0, x1, z0, z1, top = TABLE_TOP) => boxSDF(x0, x1, top - 0.45, top, z0, z1);
export const tablePlank = (x0, x1, z0, z1, top = TABLE_TOP) => boxSDF(x0, x1, top - 0.04, top, z0, z1);

// hand flat on a table at [x, z]
export function gripFlat(Hm, ai, xz, solid, o = {}) {
  const hz = HPn({ p: [xz[0], (o.top ?? TABLE_TOP) + 0.012, xz[1]], r: o.r ?? [0, ai ? 0.15 : -0.2, 0], ...HAND.open }, ai);
  return solveWith(Hm, ai, hz, solid, { relax: [[0.1, 0.12, 0.1], [0.1, 0.12, 0.1], [0.1, 0.12, 0.1], [0.12, 0.14, 0.1]], thumbOpp: false, thumbRelax: [0.0, 0.1, 0.1] });
}
// hand round an upright round object (glass, mug, bottle, jar, bowl): palm on the wall, fingers wrap, thumb closes.
//   obj = { c: [x, y, z] centre of the base, r: wall radius where it is held, h: grip height above the base, sdf, table?: sdf }
export function gripRound(Hm, ai, obj, o = {}) {
  const phi = o.phi ?? (ai ? -0.16 : Math.PI + 0.16), tw = o.tw ?? 0.2;   // phi = where on the wall the palm sits (radians round the object; PI = its -x side, 0 = its +x side)
  const yaw = ai ? -Math.atan2(Math.sin(phi), Math.cos(phi)) - tw : Math.atan2(Math.sin(phi), -Math.cos(phi)) + tw, r = [0, yaw, (ai ? -1 : 1) * (o.roll ?? 1.35)];
  const R = obj.r - 0.003, pt = V(obj.c[0] + R * Math.cos(phi), obj.c[1] + obj.h, obj.c[2] + R * Math.sin(phi));
  const hz = HPn({ p: wristFor(pt, r, o.loc ?? PALM), r, curl: HAND.open.curl, tj: o.tj0 ?? [0, 0.6, -0.2, 0, 0], spread: o.spread ?? -0.12 }, ai);
  const sdf = obj.table ? sdMin(obj.sdf, obj.table) : obj.sdf;
  return solveWith(Hm, ai, hz, sdf, { pad: 0.0024, settleMask: [1, 0, 1], oppMax: o.opp ?? 0.9, thumbOpp: o.opp !== false, tMax: o.tMax, thumbRelax: o.tRelax, ...o.solve });
}
// a closed fist round a handle (spoon, fork, toothbrush, pen, tube). The tool is parented to the hand; the fist is tried from tight to loose
// and the handle is moved through the hollow between fingers and palm until nothing touches it, then the thumb closes on top.
//   tool: a THREE object whose handle runs along its local +x; sdfOf(tool) -> signed-distance function in world space (default: the bundled spoon)
export function gripTool(Hm, ai, tool, sdfOf = spoonSDF, o = {}) {
  const A = Hm.arms[ai], IN = o.offset ?? [-0.005, -0.045, 0.085]; A.hand.userData.inner.add(tool); tool.position.set(...IN);
  const P0 = Hm.lastP, base = (typeof P0.hands === 'function' ? P0.hands(Hm) : P0.hands), at = o.at ?? base[ai].p;
  const sh = HPn({ p: at, r: o.r ?? [0, ai ? -0.1 : 0.1, ai ? 0.15 : -0.15], curl: [0, 0, 0, 0], tj: [0, 0.5, -0.3, 0, 0], spread: -0.12 }, ai);
  const P = { ...P0 }; P.hands = () => (ai === 0 ? [sh, base[1]] : [base[0], sh]);
  const grip = [].concat(A.fv[1], A.fv[2], A.fv[3], A.fv[4], A.palm); let best = null;
  for (const c of [[1.2, 1.42, 0.85], [1.1, 1.34, 0.8], [1.0, 1.26, 0.74], [0.92, 1.16, 0.68], [0.84, 1.06, 0.62]]) { sh.fj = [0, 1, 2, 3].map((f) => [c[0] + 0.04 * f, c[1] + 0.03 * f, c[2] + 0.02 * f]); poseHuman(Hm, P);
    for (let y = -0.044; y <= -0.02; y += 0.0015) for (let z = 0.068; z <= 0.102; z += 0.002) { tool.position.set(IN[0], y, z); tool.updateWorldMatrix(true, true); const d = handDepth(Hm, ai, sdfOf(tool), grip).d; if (d >= 0.0005 && d <= 0.006 && (!best || d > best.d)) best = { d, y, z, fj: sh.fj.map((a) => a.slice()) }; }
    if (best) break; }
  if (best) { sh.fj = best.fj; tool.position.set(IN[0], best.y, best.z); } else tool.position.set(...IN);
  for (const abd of [0.5, 0.7, 0.9, 1.1, 1.3]) { sh.tj = [0, abd, -0.35, 0, 0]; poseHuman(Hm, P); Hm.root.updateMatrixWorld(true); tool.updateWorldMatrix(true, true); if (handDepth(Hm, ai, sdfOf(tool), A.fv[0]).d >= 0.0006) break; }
  const g = solveGrip(Hm, P, ai, sh, sdfOf(tool), { settle: false, skipFingers: !!best, pad: 0.0005, relax: [[0.75, 0.85, 0.5], [0.8, 0.9, 0.55], [0.85, 1.0, 0.6], [0.95, 1.1, 0.65]], oppMax: 0.5, thumbRelax: [0.3, 0.4, 0.4] });
  poseHuman(Hm, P0); return g;
}

// Carry a gripped object: call right after gripRound() while the object still stands where it was solved.
//   const hold = carry(man, 0, glass, grip);  then per frame, after manPose():  hold.update()  (the object follows the wrist, so the contact stays exact)
//   hold.wrist(localPoint, worldTarget, r) -> wrist position that brings a point of the object (e.g. the rim) to a world target with hand rotation r
export function carry(Hm, ai, obj, grip) {
  const P = { ...Hm.lastP }, base = (typeof P.hands === 'function' ? P.hands(Hm) : P.hands); P.hands = () => (ai === 0 ? [grip, base[1]] : [base[0], grip]); poseHuman(Hm, P); Hm.root.updateMatrixWorld(true);
  const wb = Hm.bones['wrist.' + (ai ? 'L' : 'R')]; obj.updateWorldMatrix(true, false);
  const relM = wb.matrixWorld.clone().invert().multiply(obj.matrixWorld), home = obj.matrixWorld.clone(), W0 = wb.getWorldPosition(V(0, 0, 0)), K = eulerQ(grip.r).invert().multiply(wb.getWorldQuaternion(new THREE.Quaternion()));
  poseHuman(Hm, Hm.lastP); obj.matrixAutoUpdate = false;
  return {
    update() { wb.updateWorldMatrix(true, false); obj.matrix.copy(wb.matrixWorld).multiply(relM); if (obj.parent && obj.parent.type !== 'Scene') obj.matrix.premultiply(obj.parent.matrixWorld.clone().invert()); obj.matrixWorldNeedsUpdate = true; },
    home() { obj.matrix.copy(home); obj.matrixWorldNeedsUpdate = true; },
    wrist(local, target, r) { const v = V(...local).applyMatrix4(home).sub(W0).applyQuaternion(eulerQ(grip.r).multiply(K).invert()); const q = eulerQ(r).multiply(K); return V(...target).sub(v.applyQuaternion(q)).toArray(); },
    pose: (p, r) => ({ p, r, ...fingersOf(grip), pole: grip.pole }),
  };
}

// ---------- eating at a table (kitchenware set): left hand holds the spoon, right hand steadies the bowl.
// const eat = solveEater(man, bowlPos, bowl, spoon, tableSolidSdf);  then in hands():  eat.hands(stL, stR, t)  with states from stateAt()
//   left states: dip, lift, mouth, out, hover, rest, flat, chin.  right states: cup, off, up, flat.
export function solveEater(Hm, bp, bowl, spoon, table, bowlSdfOf) {
  const G = {}, log = {};
  const rh = gripFlat(Hm, 0, [bp.x - 0.27, bp.z], table), lh = gripFlat(Hm, 1, [bp.x + 0.185, bp.z - 0.03], table); G.flatR = rh; G.flatL = lh; log.flatR = rh.rep; log.flatL = lh.rep;
  G.cup = gripRound(Hm, 0, { c: [bp.x, bp.y, bp.z], r: 0.082, h: 0.035, sdf: bowlSdfOf(bowl), table }, { phi: 3.3, spread: -0.2, tj0: [-0.6, 0.8, -0.1, 0, 0], opp: false, tMax: [0.9, 1.2, 1.2], tRelax: [0.3, 0.5, 0.3], solve: { settleMask: [1, 0, 1] } }); log.cup = G.cup.rep;
  G.spoon = gripTool(Hm, 1, spoon, spoonSDF, { at: [bp.x + 0.15, bp.y + 0.22, bp.z + 0.04] }); log.spoon = G.spoon.rep;
  Hm.grip = G;
  const sp = fingersOf(G.spoon);
  return { log, G, hands(stL, stR, t) {
    const m = mouthPoint(Hm);
    const L = { dip: { p: [bp.x + 0.135 + 0.013 * Math.cos(t * 8.5), bp.y + 0.165, bp.z + 0.02 + 0.013 * Math.sin(t * 8.5)], r: [0, 0, 0.78], ...sp }, lift: { p: [bp.x + 0.15, bp.y + 0.22, bp.z + 0.04], r: [0, -0.1, 0.15], ...sp },
      mouth: { p: [m.x + 0.15, m.y + 0.012, m.z + 0.045], r: [0, -0.4, 0.0], ...sp }, out: { p: [bp.x + 0.2, bp.y + 0.21, bp.z + 0.07], r: [0, -0.1, 0.2], ...sp }, hover: { p: [bp.x + 0.2, 0.9, bp.z - 0.27], r: [0.15, -0.2, 0.4], ...sp },
      rest: { p: [bp.x + 0.2, 0.83, bp.z + 0.04], r: [0, -0.5, 0.25], ...sp }, flat: G.flatL, chin: { p: [m.x + 0.02, m.y - 0.2, m.z + 0.03], r: [-1.35, Math.PI, 0], ...HAND.point, pole: [0.5, -0.8, 0.2] } };
    const R = { cup: G.cup, off: { p: [bp.x - 0.25, bp.y + 0.10, bp.z - 0.08], r: [0, 0.45, 1.0], curl: [0.14, 0.16, 0.18, 0.2], thumb: 0.1, spread: 0.1 }, up: { p: [bp.x - 0.27, 0.9, bp.z - 0.28], r: [0.2, 0.3, 0.6], ...HAND.relaxed }, flat: G.flatR };
    const out = [mix(HPn(R[stR[0]], 0), HPn(R[stR[1]], 0), stR[2]), mix(HPn(L[stL[0]], 1), HPn(L[stL[1]], 1), stL[2])];
    if (stL[0] !== stL[1] && [stL[0], stL[1]].some((s) => s === 'rest' || s === 'flat')) out[1].p[1] += 0.03 * 4 * stL[2] * (1 - stL[2]);
    if (stR[0] !== stR[1] && (stR[0] === 'flat' || stR[1] === 'flat')) out[0].p[1] += 0.03 * 4 * stR[2] * (1 - stR[2]);
    return out; } };
}
// a simple solid for a hand, so the OTHER hand can be solved against it (fist in palm, finger pulled by the other hand): capsules along every finger bone and the palm
export function handSolid(Hm, ai) {
  const s = ai ? 'L' : 'R', B = Hm.bones, wp = (n) => B[n].getWorldPosition(V(0, 0, 0)), caps = [];
  const cap = (a, b, r) => caps.push([a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, r, 1 / Math.max(1e-9, a.distanceToSquared(b))]);
  for (let f = 1; f <= 5; f++) { const a = wp(`finger${f}-1.${s}`), b = wp(`finger${f}-2.${s}`), c = wp(`finger${f}-3.${s}`), tip = c.clone().add(c.clone().sub(b).normalize().multiplyScalar(f === 1 ? 0.026 : 0.02)); cap(a, b, 0.0095); cap(b, c, 0.0085); cap(c, tip, 0.0075); cap(wp('wrist.' + s), a, f === 1 ? 0.012 : 0.0125); }
  return (p) => { let d = 1e9; for (const c of caps) { const k = clamp(((p.x - c[0]) * c[3] + (p.y - c[1]) * c[4] + (p.z - c[2]) * c[5]) * c[7]); d = Math.min(d, Math.hypot(p.x - c[0] - c[3] * k, p.y - c[1] - c[4] * k, p.z - c[2] - c[5] * k) - c[6]); } return d; };
}
export { cylSDF, boxSDF, sdMin };
