// Anatomy: wet tissue materials and ready cross-section models (skin block, bone, joint, muscle, vessels, stomach cutaway, lumpy organ, arrows).
// Build them BIG (the defaults are about 0.3-0.6 m across) at a station far from the set: film.station(0). Lights follow the camera, so they look the same there.
// Colours are the measured tissue colours of the style: saturated, warm, glossy, never grey.
import * as THREE from 'three';
import { hash, clamp, lerp } from './lib.js';
import { add, makeGut, marbleTex } from './props.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const TISSUE = {
  skin: '#f79b8a', skinFurrow: '#ef6b36', epidermisTop: '#edb7b6', epidermisCell: '#bf574d', dermis: '#c03d3a', dermisDeep: '#8e2a26',
  fat: '#e26b2c', fatBack: '#cc4a18', muscle: '#a8342f', tendon: '#eadfce', bone: '#efe6d2', marrow: '#c9584a', cartilage: '#dfe9ee',
  capsule: '#e79a92', fluid: '#ecd98a', artery: '#b3202a', vein: '#3f4f96', vesselDark: '#46232a', nerve: '#f0d878', organ: '#b8706c', inflamed: '#d52a05', pus: '#f5e386',
};
// glossy wet tissue. roughness 0.32 + clearcoat: hard white glints on every fold, like the reference
export const wet = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.9, ...o });
export const matte = (color, o = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.6, ...o });
export const membrane = (color, opacity = 0.35) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), roughness: 0.15, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 });

// ---------- procedural relief: value noise -> tileable normal map. kind: 'folds' (wet ridges), 'pebble' (cells), 'fibre' (muscle strands), 'pores' (skin, bone)
const vn = (x, y, s, P) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), h = (a, b) => hash(((a % P) + P) % P * 57.3 + ((b % P) + P) % P * 131.7 + s * 17.1); return lerp(lerp(h(xi, yi), h(xi + 1, yi), ux), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), ux), uy); };
const cache = {};
export function reliefTex(kind = 'folds', strength = 2.4, repeat = [1, 1]) {
  const key = kind + strength; let base = cache[key];
  if (!base) { const S = 256, hgt = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i / S, v = j / S; let h = 0;
      if (kind === 'folds') { const w = vn(u * 4, v * 4, 3, 4) * 1.6; h = 1 - Math.abs(2 * vn(u * 6 + w, v * 6 + w, 1, 6) - 1); h = h * h + 0.3 * vn(u * 16, v * 16, 2, 16); }
      else if (kind === 'pebble') { let d = 9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const cx = Math.floor(u * 10) + a, cy = Math.floor(v * 10) + b, px = cx + 0.2 + 0.6 * hash((((cx % 10) + 10) % 10) * 7.1 + (((cy % 10) + 10) % 10) * 13.3), py = cy + 0.2 + 0.6 * hash((((cx % 10) + 10) % 10) * 3.7 + (((cy % 10) + 10) % 10) * 9.1 + 5); d = Math.min(d, Math.hypot(u * 10 - px, v * 10 - py)); } h = Math.cos(Math.min(1, d * 1.35) * Math.PI / 2); }
      else if (kind === 'fibre') { h = 0.5 + 0.5 * Math.sin((u * 26 + 0.9 * vn(u * 3, v * 2, 4, 2)) * Math.PI * 2) + 0.25 * vn(u * 40, v * 6, 5, 2); }
      else { h = 0.5 * vn(u * 40, v * 40, 6, 40) + 0.35 * vn(u * 16, v * 16, 7, 16); }
      hgt[j * S + i] = h; }
    const c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d'), d = g.createImageData(S, S), at = (i, j) => hgt[((j + S) % S) * S + ((i + S) % S)];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = (j * S + i) * 4, dx = (at(i + 1, j) - at(i - 1, j)) * strength, dy = (at(i, j + 1) - at(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1); d.data[k] = 255 * (0.5 - 0.5 * dx / l); d.data[k + 1] = 255 * (0.5 - 0.5 * dy / l); d.data[k + 2] = 255 * (0.5 + 0.5 / l); d.data[k + 3] = 255; }
    g.putImageData(d, 0, 0); base = cache[key] = new THREE.CanvasTexture(c); }
  const t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8; t.needsUpdate = true; return t;
}
const relief = (mat, kind, rep, k = 0.8, s) => { mat.normalMap = reliefTex(kind, s, rep); mat.normalScale = new THREE.Vector2(k, k); return mat; };
// lumpy closed surface: a sphere pushed in and out by smooth noise. Use for organs, lobes, blobs of fat, swellings.
export function lumpGeo(r = 1, lumps = 0.18, seed = 1, detail = 5, freq = 2.2) {
  const g = new THREE.SphereGeometry(r, 16 * detail, 12 * detail), p = g.attributes.position, n = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(p, i).normalize(); const k = 1 + lumps * (vn3(n.x * freq + seed, n.y * freq, n.z * freq) - 0.5) * 2 + lumps * 0.4 * (vn3(n.x * freq * 2.7, n.y * freq * 2.7 + seed, n.z * freq * 2.7) - 0.5); p.setXYZ(i, n.x * r * k, n.y * r * k, n.z * r * k); }
  g.computeVertexNormals(); return g;
}
const vn3 = (x, y, z) => { const zi = Math.floor(z), fz = z - zi, uz = fz * fz * (3 - 2 * fz); return lerp(vn(x + zi * 31.7, y + zi * 17.3, 1, 4096), vn(x + (zi + 1) * 31.7, y + (zi + 1) * 17.3, 1, 4096), uz); };
export const makeBlob = (o = {}) => { const g = new THREE.Group(), m = add(lumpGeo(o.r ?? 0.12, o.lumps ?? 0.18, o.seed ?? 1, 5, o.freq ?? 2.2), relief(wet(o.color ?? TISSUE.organ), o.relief ?? 'folds', [3, 3], 0.5), g); if (o.scale) m.scale.set(...o.scale); g.userData.mesh = m; return g; };

// ---------- skin block: epidermis, dermis and fat, cut face toward +z, with a front slab that slides down to reveal the cross-section.
//   const skin = makeSkinBlock(); skin.userData.setReveal(k)   k: 0 = closed skin, 1 = cut face fully open
//   skin.userData.top = y of the skin surface (local), .size = [w, h, d]. Things that go into the skin (splinter, needle, hair) are yours to add.
export function makeSkinBlock(o = {}) {
  const w = o.w ?? 0.6, h = o.h ?? 0.42, d = o.d ?? 0.3, g = new THREE.Group(), back = new THREE.Group(); g.add(back);
  const hE = h * 0.13, hD = h * 0.42, hF = h - hE - hD, yE = h - hE, yD = yE - hD;
  const skinTop = relief(wet(TISSUE.skin, { roughness: 0.42, clearcoat: 0.3 }), 'pebble', [w * 14, d * 14], 0.55, 3.5);
  const layer = (y0, hh, color, kind, rep, parent, z0, dz) => { const m = add(new THREE.BoxGeometry(w, hh, dz), [wet(color), wet(color), y0 + hh >= h - 1e-6 ? skinTop : wet(color), wet(color), relief(wet(color), kind, rep, 0.9), wet(color)], parent, 0, y0 + hh / 2, z0 + dz / 2); return m; };
  const build = (parent, z0, dz, face) => {
    layer(0, hF, TISSUE.fatBack, 'pebble', [w * 5, hF * 5], parent, z0, dz); layer(yD, hD, TISSUE.dermis, 'folds', [w * 3, hD * 3], parent, z0, dz); layer(yE, hE * 0.72, TISSUE.epidermisCell, 'pebble', [w * 16, hE * 12], parent, z0, dz); layer(yE + hE * 0.72, hE * 0.28, TISSUE.epidermisTop, 'pores', [4, 1], parent, z0, dz);
    if (!face) return; const zf = z0 + dz;
    // fat lobules pressed together, pillow cells in the epidermis, wandering vessels and pale fibres in the dermis
    const fat = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), wet(TISSUE.fat, { roughness: 0.25 }), 90), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let n = 0;
    for (let i = 0; i < 90; i++) { const r = hF * (0.1 + 0.13 * hash(i * 3.1)), x = (hash(i * 1.7 + 2) - 0.5) * (w - r * 2), y = r * 0.8 + hash(i * 2.3 + 5) * (hF - r * 1.8); m4.compose(V(x, y, zf - r * 0.35), q, V(r, r * (0.8 + 0.3 * hash(i)), r * 0.7)); fat.setMatrixAt(n++, m4); } fat.castShadow = false; parent.add(fat);
    const cells = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), wet(TISSUE.epidermisCell, { color: new THREE.Color('#d86256'), roughness: 0.22, clearcoat: 0.9 }), 120); n = 0;
    for (let i = 0; i < 120; i++) { const cw = w / 40, x = -w / 2 + cw * (0.6 + (i % 40)) + cw * 0.15 * (hash(i) - 0.5), row = Math.floor(i / 40), y = yE + hE * (0.1 + 0.21 * row) + cw * 0.1 * hash(i + 9); m4.compose(V(x, y, zf - cw * 0.25), q, V(cw * 0.56, hE * 0.13, cw * 0.5)); cells.setMatrixAt(n++, m4); } cells.castShadow = false; parent.add(cells);
    for (let k = 0; k < 5; k++) { const pts = []; let y = yD + hD * (0.15 + 0.7 * hash(k * 4.4)); for (let i = 0; i <= 14; i++) { const x = -w / 2 + w * i / 14; y = clamp(y + (hash(k * 9 + i) - 0.5) * hD * 0.22, yD + hD * 0.08, yD + hD * 0.92); pts.push(V(x, y, zf + 0.001)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, k < 2 ? h * 0.011 : h * 0.006, 8), k === 0 ? wet(TISSUE.artery) : k === 1 ? wet(TISSUE.vein) : wet('#f6e9e2', { roughness: 0.4 }), parent).castShadow = false; }
  };
  const zc = d * 0.12; build(back, -d / 2, d / 2 + zc, true);                    // the part behind the cut (cut face at z = zc)
  const slab = new THREE.Group(); g.add(slab); build(slab, zc, d / 2 - zc, false);   // the front slab that slides away
  g.userData = { top: h, size: [w, h, d], cutZ: zc, slab, back, setReveal(k) { slab.position.y = -clamp(k) * h * 1.08; slab.visible = k < 0.999; } };
  return g;
}
// a hair with its follicle bulb, standing on a skin block at local x, z (add to block.userData.back so it stays when the slab slides)
export function makeHair(len = 0.2, r = 0.004) { const g = new THREE.Group(); const pts = [0, 0.25, 0.5, 0.75, 1].map((k) => V(len * 0.25 * k * k, len * (k - 0.22), 0)); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 8), matte('#2a130d', { roughness: 0.45 }), g); const bulb = add(new THREE.SphereGeometry(r * 3.2, 16, 12), wet('#3a1a12'), g, 0, -len * 0.22, 0); bulb.scale.y = 1.5; return g; }

// ---------- bone. Long bone along +x, centred at the origin. cut: true shows the marrow (front half removed, cut face toward +z).
export function makeBone(o = {}) {
  const L = o.len ?? 0.5, r = o.r ?? 0.035, g = new THREE.Group(), boneM = relief(wet(o.color ?? TISSUE.bone, { roughness: 0.5, clearcoat: 0.25 }), 'pores', [6, 2], 0.35);
  const prof = []; for (let i = 0; i <= 40; i++) { const u = i / 40, x = u * L, e = Math.exp(-Math.pow(u / 0.13, 2)) + Math.exp(-Math.pow((1 - u) / 0.13, 2)), cap = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(u - 0.5) * 2 - 0.9) / 0.1, 2))); prof.push(new THREE.Vector2(Math.max(0.0005, r * (1 + (o.flare ?? 0.75) * e) * cap), x)); }
  const geo = new THREE.LatheGeometry(prof, 48, o.cut ? Math.PI / 2 : 0, o.cut ? Math.PI : Math.PI * 2); geo.rotateZ(-Math.PI / 2); geo.translate(-L / 2, 0, 0); const shell = add(geo, boneM, g); boneM.side = THREE.DoubleSide;
  if (o.cut) { const sh = new THREE.Shape(); sh.moveTo(prof[0].y - L / 2, -prof[0].x); for (const p of prof) sh.lineTo(p.y - L / 2, -p.x); for (let i = prof.length - 1; i >= 0; i--) sh.lineTo(prof[i].y - L / 2, prof[i].x);
    add(new THREE.ShapeGeometry(sh), relief(wet(TISSUE.bone, { roughness: 0.55, side: THREE.DoubleSide }), 'pores', [8, 3], 0.6), g, 0, 0, 0.0005);
    const mr = new THREE.Shape(); mr.absellipse(0, 0, L * 0.36, r * 0.55, 0, Math.PI * 2); add(new THREE.ShapeGeometry(mr, 40), relief(wet(TISSUE.marrow, { side: THREE.DoubleSide }), 'pebble', [10, 2], 0.8), g, 0, 0, 0.0012); }
  g.userData = { len: L, r, shell, endR: r * (1 + (o.flare ?? 0.75)) }; return g;
}
// ---------- synovial joint (knuckle, knee, elbow in simplified form), bones along x, seen from +z with the front of the capsule cut away.
//   const j = makeJoint(); j.userData.set({ gap: 0..1 (bones pulled apart), bend: radians, bubble: 0..1 (gas bubble size), burst: 0..1 (bubble collapses into small ones) })
export function makeJoint(o = {}) {
  const r = o.r ?? 0.09, L = o.len ?? 0.3, g = new THREE.Group(), boneM = relief(wet(TISSUE.bone, { roughness: 0.5, clearcoat: 0.25 }), 'pores', [5, 2], 0.35), cartM = wet(TISSUE.cartilage, { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
  const side = (sx) => { const s = new THREE.Group(), shaft = []; for (let i = 0; i <= 24; i++) { const u = i / 24; shaft.push(new THREE.Vector2(r * (0.5 + 0.5 * Math.exp(-Math.pow(u / 0.28, 2))), u * L)); }
    const geo = new THREE.LatheGeometry(shaft, 40); geo.rotateZ(sx > 0 ? -Math.PI / 2 : Math.PI / 2); add(geo, boneM, s, sx * r * 0.55, 0, 0);
    const head = add(new THREE.SphereGeometry(r, 40, 28), boneM, s, sx * r * 0.62, 0, 0); head.scale.set(0.8, 1.0, 1.0);
    const cart = add(new THREE.SphereGeometry(r * 1.03, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.42), cartM, s, sx * r * 0.62, 0, 0); cart.rotation.z = sx > 0 ? Math.PI / 2 : -Math.PI / 2; cart.scale.set(1.0, 0.82, 1.0); g.add(s); return s; };
  const A = side(-1), B = side(1);
  const capsule = add(new THREE.SphereGeometry(1, 48, 32, Math.PI, Math.PI), membrane(TISSUE.capsule, 0.5), g); capsule.castShadow = false;        // back half of the capsule (the front is cut away)
  const rim = add(new THREE.TorusGeometry(1, 0.035, 10, 64), wet(TISSUE.capsule, { roughness: 0.3 }), g); rim.castShadow = false;
  const fluid = add(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(TISSUE.fluid), roughness: 0.08, transparent: true, opacity: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, envMapIntensity: 1.5 }), g); fluid.castShadow = false; fluid.renderOrder = 3;
  const bubM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.55, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.6, depthWrite: false });
  const bubble = add(new THREE.SphereGeometry(1, 32, 24), bubM, g); bubble.castShadow = false; bubble.renderOrder = 5;
  const small = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), bubM, 26); small.castShadow = false; small.renderOrder = 5; small.frustumCulled = false; g.add(small);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const set = ({ gap = 0, bend = 0, bubble: bu = 0, burst = 0 } = {}) => {
    const sep = r * (0.16 + 0.75 * clamp(gap)); A.position.x = -sep; B.position.x = sep; B.rotation.z = -bend; B.position.y = -Math.sin(bend) * r * 0.5;
    const cw = r * 0.95 + sep * 0.9, ch = r * 1.32; capsule.scale.set(cw, ch, r * 1.3); rim.scale.set(cw, ch, r * 0.9); fluid.scale.set(Math.max(0.001, sep * 1.15), r * 1.02, r * 0.98);
    const br = r * 0.3 * clamp(bu) * (1 - clamp(burst)); bubble.visible = br > r * 0.004; bubble.scale.setScalar(Math.max(1e-5, br)); bubble.position.set(0, r * 0.12, r * 0.28);
    for (let i = 0; i < small.count; i++) { const a = hash(i * 3.3) * 6.283, rr = r * (0.1 + 0.55 * hash(i * 1.9 + 4)) * clamp(burst * 1.6), s = r * (0.02 + 0.035 * hash(i + 7)) * clamp(burst * 3) * (1 - clamp(burst * 1.15 - 0.15)); m4.compose(V(Math.cos(a) * rr * 0.35 * (sep / (r * 0.4)), r * 0.12 + Math.sin(a) * rr + burst * r * 0.25 * hash(i + 2), r * 0.3 + 0.2 * rr), q, V(1, 1, 1).multiplyScalar(Math.max(1e-6, s))); small.setMatrixAt(i, m4); } small.instanceMatrix.needsUpdate = true; small.visible = burst > 0.001;
  };
  set(); g.userData = { r, set, boneA: A, boneB: B, capsule, fluid, bubble }; return g;
}
// ---------- muscle belly along +x with pale tendon ends. g.userData.setFlex(k): 0 relaxed (long, thin) .. 1 contracted (short, thick)
export function makeMuscle(o = {}) {
  const L = o.len ?? 0.5, r = o.r ?? 0.06, g = new THREE.Group(), prof = [];
  for (let i = 0; i <= 40; i++) { const u = i / 40; prof.push(new THREE.Vector2(Math.max(0.004, r * Math.pow(Math.sin(Math.PI * clamp(u * 1.08 - 0.04)), 0.7)) + r * 0.08, u * L)); }
  const geo = new THREE.LatheGeometry(prof, 48); geo.rotateZ(-Math.PI / 2); geo.translate(-L / 2, 0, 0);
  const col = new Float32Array(geo.attributes.position.count * 3), a = new THREE.Color(o.color ?? TISSUE.muscle), b = new THREE.Color(TISSUE.tendon), c = new THREE.Color();
  for (let i = 0; i < geo.attributes.position.count; i++) { const u = Math.abs(geo.attributes.position.getX(i)) / (L / 2); c.copy(a).lerp(b, clamp((u - 0.74) / 0.16)); col.set([c.r, c.g, c.b], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const belly = add(geo, relief(wet('#ffffff', { vertexColors: true }), 'fibre', [1, 3], 0.9), g);
  g.userData = { len: L, r, belly, setFlex(k) { k = clamp(k); belly.scale.set(1 - 0.16 * k, 1 + 0.38 * k, 1 + 0.38 * k); } }; return g;
}
// tube through points [[x, y, z], ...]: artery, vein, nerve, duct, gut loop
export function makeVessel(points, r = 0.008, color = TISSUE.artery) { const c = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), false, 'centripetal'); const m = new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(24, points.length * 14), r, 12), wet(color)); m.castShadow = m.receiveShadow = true; m.userData.curve = c; return m; }
// small particles moving along a vessel's curve (blood cells, food, signals). setFlow(t) moves them; pure function of t.
export function makeFlow(vessel, o = {}) { const n = o.count ?? 14, im = new THREE.InstancedMesh(new THREE.SphereGeometry(o.r ?? 0.006, 12, 8), wet(o.color ?? '#e03a2c', { roughness: 0.25 }), n), m4 = new THREE.Matrix4(), p = V(0, 0, 0); im.frustumCulled = false; im.castShadow = false;
  im.userData.setFlow = (t, speed = 0.25, amount = 1) => { for (let i = 0; i < n; i++) { const u = ((i / n + t * speed) % 1 + 1) % 1; vessel.userData.curve.getPointAt(u, p); const s = (i / n < amount ? 1 : 1e-5) * Math.min(1, Math.min(u, 1 - u) * 12); m4.makeScale(s, s * 0.6, s).setPosition(p); im.setMatrixAt(i, m4); } im.instanceMatrix.needsUpdate = true; }; im.userData.setFlow(0); return im; }
// ---------- stomach cutaway that sits on a man's shirt: stomach, colon and small intestine in an arched window.
//   const st = makeStomachCutaway(); man.torso.add(st); st.position.set(0, 0.40, 0.182);  per frame: st.userData.setFill(k, t) and st.scale.setScalar(...)
export function makeStomachCutaway() { const g = makeGut(marbleTex(5)), tmp = V(0, 0, 0); g.userData.setFill = (k, t = 0) => { g.updateWorldMatrix(true, false); g.userData.clip.constant = g.localToWorld(tmp.set(0, lerp(-0.07, 0.11, clamp(k)) + 0.004 * Math.sin(t * 7), 0)).y; }; return g; }
// flat pointer arrow (white with a soft blue edge), pointing along +x, about `len` long. Face it to the camera with arrow.lookAt(film.camera.position) if needed.
export function makeArrow(len = 0.12, color = '#ffffff') {
  const s = new THREE.Shape(), k = len / 1.9; s.moveTo(-0.95 * k, 0.12 * k); s.lineTo(0.25 * k, 0.12 * k); s.lineTo(0.25 * k, 0.36 * k); s.lineTo(0.95 * k, 0); s.lineTo(0.25 * k, -0.36 * k); s.lineTo(0.25 * k, -0.12 * k); s.lineTo(-0.95 * k, -0.12 * k); s.closePath();
  const g = new THREE.Group(), halo = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0x5a78e0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, fog: false })); halo.scale.setScalar(1.16); halo.position.z = -0.0005; g.add(halo);
  g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: k * 0.05, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), side: THREE.DoubleSide, fog: false }))); return g;
}
