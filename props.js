// Props: textures and models, all built in code.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { hash, lerp, clamp } from './lib.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
export function add(geo, material, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
const rng = (seed) => { let i = seed * 1000; return () => hash(i++); };
function canvasTex(w, h, draw, repeat) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t;
}
// figured oak, computed per pixel: boards along x, growth rings with domain-warped (wavy) grain, cathedral arches, medullary ray flecks, pores, board-to-board colour shifts
export function woodTex(base, grain, seed, boards = 3) {
  const hs = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy); return (hs(xi, yi) * (1 - ux) + hs(xi + 1, yi) * ux) * (1 - uy) + (hs(xi, yi + 1) * (1 - ux) + hs(xi + 1, yi + 1) * ux) * uy; };
  const fbm = (x, y) => vn(x, y) * 0.55 + vn(x * 2.1 + 9, y * 2.1 + 3) * 0.3 + vn(x * 4.3 + 1, y * 4.3 + 7) * 0.15;
  const cb = new THREE.Color(base), cg2 = new THREE.Color(grain); const B0 = [cb.r, cb.g, cb.b].map((v) => Math.pow(v, 1 / 2.2) * 255), G0 = [cg2.r, cg2.g, cg2.b].map((v) => Math.pow(v, 1 / 2.2) * 255);
  return canvasTex(2048, 1024, (g, w, h) => {
    const im = g.createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) { const b = Math.min(boards - 1, Math.floor((y / h) * boards)), v = (y / h) * boards - b, tone = 0.9 + 0.2 * hs(b, 77), warm = 0.04 * (hs(b, 5) - 0.5), flat = hs(b, 31) > 0.35;
      for (let x = 0; x < w; x++) {
        const u = x / w, wx = fbm(u * 3.2 + b * 5.1, v * 1.4 + b) - 0.5, wy = fbm(u * 7 + 3 + b * 2.2, v * 3 + 8) - 0.5;
        // flat-sawn boards get cathedral arches (rings curve along the board), quarter-sawn boards get straight tight grain
        const cx = (u * (1.6 + hs(b, 9)) + hs(b, 13)) % 1 - 0.5, vv = v - 0.5 + wx * 0.22;
        const ring = flat ? Math.sqrt(cx * cx * 0.9 + vv * vv * 9) * 15 + wy * 1.3 : vv * 30 + wx * 5 + wy * 1.5;
        const fr = ring - Math.floor(ring), late = Math.pow(fr, 2.6) * (1 - clamp((fr - 0.9) / 0.1)) * 1.25 * (0.75 + 0.5 * vn(u * 40, ring));   // dark latewood line at the end of each ring
        const fibre = vn(u * 26 + b * 3, y * 0.4) * 0.6 + vn(u * 60, y * 0.9 + 5) * 0.4, pore = hs(Math.floor(x / 5), y) > 0.93 && fr < 0.35 ? 0.2 : 0;
        const ray = (!flat && vn(u * 55 + 2, y * 0.045 + b) > 0.74 && hs(Math.floor(x / 9), Math.floor(y / 2)) > 0.45) ? 0.03 : 0;   // pale ray flecks
        const kq = clamp(late * 0.62 + (fibre - 0.5) * 0.22 + pore, 0, 1), seam = boards > 1 && (v < 0.006 || v > 0.994) ? 0.75 : 1, o = (y * w + x) * 4, blotch = 0.94 + 0.12 * fbm(u * 2 + b, v * 2 + 4);
        for (let c = 0; c < 3; c++) d[o + c] = clamp(((B0[c] * (1 - kq) + G0[c] * kq) * tone * blotch + (c === 0 ? warm : c === 2 ? -warm : 0) * 255 + ray * 255) * seam, 0, 255);
        d[o + 3] = 255; } }
    g.putImageData(im, 0, 0);
  });
}
export const speckleTex = (base, seed, n = 900) => canvasTex(512, 512, (g, w, h) => {
  const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${90 + r() * 60},${80 + r() * 50},${70 + r() * 40},${0.15 + r() * 0.4})`; g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * 1.6, 0, 6.3); g.fill(); }
});
export const marbleTex = (seed) => canvasTex(512, 512, (g, w, h) => {
  const r = rng(seed); g.fillStyle = '#8a2330'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${225 + r() * 30},${150 + r() * 60},${160 + r() * 50},${0.04 + r() * 0.1})`; g.lineWidth = 2 + r() * 9; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (r() - 0.5) * 120; y += (r() - 0.5) * 120; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,20,35,${0.05 + r() * 0.1})`; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 40, 0, 6.3); g.fill(); }
});
export const blotchTex = () => { const t = canvasTex(256, 256, (g, w, h) => { const r = rng(11); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(${r() > 0.45 ? '55,25,8' : '255,225,160'},${0.08 + r() * 0.2})`; g.beginPath(); g.ellipse(r() * w, r() * h, 6 + r() * 26, 3 + r() * 10, r() * 3.1, 0, 6.3); g.fill(); } }, [14, 14]); return t; };
export const softDot = () => canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });

// ---------- table
export function makeTable(o) {
  const g = new THREE.Group(); const w = o.x1 - o.x0, d = o.z1 - o.z0, cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2, th = 0.04, top = 0.75;
  const mp = o.maps, tint = o.tint ?? 0xffffff;
  const topM = mp ? new THREE.MeshPhysicalMaterial({ color: tint, map: mp.col, normalMap: mp.nrm, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: mp.rgh, roughness: 1.0, clearcoat: 0.14, clearcoatRoughness: 0.3, envMapIntensity: 0.7 }) : std(0xffffff, 0.55, 0, { map: o.tex });
  const edge = (ru, rv, rot) => { if (!mp) return std(o.apron, 0.6); const c = mp.col.clone(); c.repeat.set(ru, rv); c.offset.set(0.13, 0.31); c.rotation = rot; c.needsUpdate = true; return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(tint).multiplyScalar(0.86), map: c, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.4 }); };
  const sideM = edge(1, 0.045, 0), endM = edge(0.045, 0.6, 0), legM = edge(0.5, 0.05, Math.PI / 2);
  const slab = add(new RoundedBoxGeometry(w, th, d, 4, o.round ?? 0.006), [endM, endM, topM, sideM, sideM, sideM], g, cx, top - th / 2, cz);
  const ins = 0.07, ah = 0.085, at = 0.022;
  if (o.plank) {   // thin plank on four slim legs with two short cleats under it, no apron
    for (const x of [o.x0 + ins, o.x1 - ins]) for (const z of [o.z0 + ins, o.z1 - ins]) add(new RoundedBoxGeometry(0.045, top - th, 0.045, 2, 0.005), legM, g, x, (top - th) / 2, z);
    for (const x of [o.x0 + 0.3, o.x1 - 0.3]) add(new THREE.BoxGeometry(0.05, 0.03, d - 0.2), sideM, g, x, top - th - 0.015, cz);
    return g;
  }
  add(new THREE.BoxGeometry(w - ins * 2, ah, at), sideM, g, cx, top - th - ah / 2, o.z0 + ins); add(new THREE.BoxGeometry(w - ins * 2, ah, at), sideM, g, cx, top - th - ah / 2, o.z1 - ins);
  add(new THREE.BoxGeometry(at, ah, d - ins * 2), sideM, g, o.x0 + ins, top - th - ah / 2, cz); add(new THREE.BoxGeometry(at, ah, d - ins * 2), sideM, g, o.x1 - ins, top - th - ah / 2, cz);
  for (const x of [o.x0 + ins, o.x1 - ins]) for (const z of [o.z0 + ins, o.z1 - ins]) add(new RoundedBoxGeometry(0.06, top - th, 0.06, 2, 0.006), sideM, g, x, (top - th) / 2, z);
  return g;
}
export function makeChair(color = 0x5b3a29) {
  const g = new THREE.Group(), m = std(color, 0.55);
  add(new RoundedBoxGeometry(0.42, 0.035, 0.42, 3, 0.012), m, g, 0, 0.445, 0);
  for (const x of [-0.18, 0.18]) { add(new THREE.CylinderGeometry(0.017, 0.014, 0.44, 12), m, g, x, 0.22, 0.18); add(new THREE.CylinderGeometry(0.017, 0.014, 0.98, 12), m, g, x, 0.49, -0.19); }
  add(new RoundedBoxGeometry(0.40, 0.11, 0.022, 3, 0.01), m, g, 0, 0.92, -0.19); add(new RoundedBoxGeometry(0.38, 0.04, 0.018, 3, 0.008), m, g, 0, 0.72, -0.19);
  return g;
}

// ---------- bowl
export const BOWL = { R: 0.082, H: 0.081 };
const bowlOuter = [[0, 0.007], [0.034, 0.007], [0.038, 0.0], [0.045, 0.0], [0.049, 0.008], [0.062, 0.022], [0.074, 0.042], [0.080, 0.062], [0.082, 0.078], [0.0805, 0.081], [0.078, 0.0795]];
const bowlInner = [[0.076, 0.062], [0.069, 0.04], [0.056, 0.023], [0.036, 0.013], [0, 0.011]];
// one smoothed profile shared by the mesh, the soup radius and the contact solid: foot kept sharp, wall and rim rounded
const BOWL_RAW = [...bowlOuter, ...bowlInner].map(([r, y]) => new THREE.Vector2(r, y));
const BOWL_OUT = [BOWL_RAW[0], BOWL_RAW[1], BOWL_RAW[2], BOWL_RAW[3], ...new THREE.SplineCurve(BOWL_RAW.slice(3, 11)).getPoints(40).slice(1)], BOWL_IN = new THREE.SplineCurve(BOWL_RAW.slice(10)).getPoints(36).slice(1);
const BOWL_PTS = [...BOWL_OUT, ...BOWL_IN];
export function innerR(y) {   // inner radius of the bowl at height y (for the soup disc)
  const p = BOWL_IN; for (let i = p.length - 1; i > 0; i--) if (y <= p[i - 1].y) return lerp(p[i].x, p[i - 1].x, clamp((y - p[i].y) / (p[i - 1].y - p[i].y)));
  return 0.078;
}
export function makeBowl(tex, phi = Math.PI * 2, phiStart = 0) {
  const pts = BOWL_PTS;
  const mat = tex && tex.col ? new THREE.MeshPhysicalMaterial({ color: 0xf6f1ea, roughness: 0.42, map: tex.col, normalMap: tex.nrm, normalScale: new THREE.Vector2(0.3, 0.3), side: THREE.DoubleSide, clearcoat: 0.55, clearcoatRoughness: 0.14, envMapIntensity: 0.75 })
    : new THREE.MeshPhysicalMaterial({ color: 0xf3efe8, roughness: 0.3, map: tex, side: THREE.DoubleSide, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  if (tex && tex.col) {   // speckles are mapped by position (three projections blended by the normal), so they stay round on the foot and the wall; soup tide marks inside the rim
    const U = { uStain: { value: 0 } }; mat.userData.U = U; mat.customProgramCacheKey = () => 'bowl'; mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp, vBn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBp = position; vBn = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vBp, vBn; uniform float uStain;
        float bh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bh(i), bh(i + vec2(1, 0)), f.x), mix(bh(i + vec2(0, 1)), bh(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `{ vec3 bw = pow(abs(normalize(vBn)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
          diffuseColor *= texture2D(map, vBp.zy * 13.0) * bw.x + texture2D(map, vBp.xz * 13.0) * bw.y + texture2D(map, vBp.xy * 13.0) * bw.z;
          float inner = step(dot(vBn.xz, vBp.xz), 0.0) * step(0.03, vBp.y), ang = atan(vBp.z, vBp.x), n1 = bn(vec2(ang * 5.0 + 3.0, 3.0)), n2 = bn(vec2(ang * 21.0, 9.0 + vBp.y * 300.0));
          float band = smoothstep(0.0575, 0.0615, vBp.y) * (1.0 - smoothstep(0.063 + 0.007 * n1, 0.066 + 0.010 * n1, vBp.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.60, 0.38), uStain * inner * band * (0.3 + 0.7 * n2)); }`); }; }
  const m = add(new THREE.LatheGeometry(pts, 96, phiStart, phi), mat, new THREE.Group());
  const g = m.parent; g.userData.shell = m; return g;
}
// soup: a dense polar grid. Heights (meniscus, slosh, dip rings, swell) are set per frame on the CPU; the fine ripple shading, the shallow-edge colour and the wet rim line are in the shader.
export function makeSoup(color, bitColors = [0xf4eee0, 0xe9865a, 0x6fa648, 0xf4eee0, 0xe9865a], o = {}) {
  const RINGS = 44, SEG = 120, pos = [], idx = [], rr = (k) => 1 - Math.pow(1 - k, 1.7);   // rings crowd toward the wall, where the meniscus is
  pos.push(0, 0, 0); for (let r = 1; r <= RINGS; r++) for (let s = 0; s < SEG; s++) { const a = (s / SEG) * Math.PI * 2, q = rr(r / RINGS); pos.push(Math.cos(a) * q, 0, Math.sin(a) * q); }
  for (let s = 0; s < SEG; s++) idx.push(0, 1 + ((s + 1) % SEG), 1 + s);
  for (let r = 1; r < RINGS; r++) for (let s = 0; s < SEG; s++) { const a = 1 + (r - 1) * SEG + s, b = 1 + (r - 1) * SEG + ((s + 1) % SEG), c = a + SEG, d = b + SEG; idx.push(a, b, c, b, d, c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); geo.setIndex(idx);
  const U = { uR: { value: 0.07 }, uT: { value: 0 }, uA: { value: 1 }, uEdge: { value: new THREE.Color(o.edge ?? 0xe6c690) }, uDeep: { value: o.deep ?? 0.0 } };
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: o.rough ?? 0.28, clearcoat: o.coat ?? 0.32, clearcoatRoughness: 0.14, ior: 1.34, envMapIntensity: o.env ?? 0.8, side: THREE.DoubleSide, emissive: new THREE.Color(color).multiplyScalar(0.06), transparent: !!o.opacity, opacity: o.opacity ?? 1 });
  mat.customProgramCacheKey = () => 'soup'; mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoup;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoup = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSoup; uniform float uR, uT, uA, uDeep; uniform vec3 uEdge;
      float sh1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh1(i), sh1(i + vec2(1, 0)), f.x), mix(sh1(i + vec2(0, 1)), sh1(i + vec2(1, 1)), f.x), f.y); }
      // small standing ripples: a few crossing wave trains, bunched into patches (heights in metres, p in metres)
      float rip(vec2 p) { float m = 0.3 + 0.7 * sn(p * 14.0 + vec2(uT * 0.11, -uT * 0.07)); vec2 w = p + 0.0028 * vec2(sn(p * 40.0 + uT * 0.3), sn(p * 40.0 + 7.0 - uT * 0.25));
        return m * (sin(dot(w, vec2(520.0, 200.0)) - uT * 6.0) + 0.85 * sin(dot(w, vec2(-240.0, 470.0)) + uT * 4.6) + 0.5 * sin(dot(w, vec2(640.0, -330.0)) - uT * 7.5) + 0.3 * sin(length(w) * 700.0 - uT * 7.0)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float q = length(vSoup.xz) / uR; float shallow = smoothstep(0.80, 0.995, q);            // thin soup at the wall lets the pale bowl show through
          diffuseColor.rgb = mix(diffuseColor.rgb, uEdge, shallow * 0.42);
          diffuseColor.rgb *= 1.0 - 0.30 * smoothstep(0.972, 0.998, q);                              // wet contact line under the meniscus
          diffuseColor.rgb *= mix(1.0, 0.90 + 0.20 * sn(vSoup.xz * 90.0 + uT * 0.05), 0.5);          // slow cloudy mottling of a blended soup
          diffuseColor.rgb *= 1.0 - uDeep * (1.0 - q * q) * 0.35; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 p = vSoup.xz; float e = 0.0006, k = 0.000085 * uA; float h0 = rip(p), hx = rip(p + vec2(e, 0.0)), hz = rip(p + vec2(0.0, e));
          float fade = 1.0 - smoothstep(0.86, 1.0, length(p) / uR); vec3 g = vec3(-(hx - h0), 0.0, -(hz - h0)) * (k / e) * fade;
          normal = normalize(normal + mat3(viewMatrix) * g * (gl_FrontFacing ? 1.0 : -1.0)); }`)
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\nclearcoatNormal = normalize(mix(clearcoatNormal, normal, 0.85));'); };
  const g = new THREE.Group(); const m = add(geo, mat, g); m.castShadow = false; m.frustumCulled = false;
  const bits = [], bm = bitColors.map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.1 })), NB = o.bits ?? 22;
  for (let i = 0; i < NB; i++) { const herb = bitColors[i % bitColors.length] === 0x6fa648, b = add(new THREE.SphereGeometry(1, 12, 8), bm[i % bm.length], g); b.castShadow = false;
    b.userData = { r: Math.sqrt(hash(i * 3.1 + 1)) * 0.86, a: hash(i * 7.7 + 2) * 6.28, s: (herb ? 0.0008 : 0.0011) + hash(i + 40) * (herb ? 0.0008 : 0.0013), fl: herb ? 0.22 : 0.5 + 0.2 * hash(i + 9), el: 1 + (herb ? 1.2 : 0.5) * hash(i + 60), sp: hash(i + 80) * 6.28 }; bits.push(b); }
  g.userData = { m, bits, base: Float32Array.from(pos), U, SEG, RINGS };
  setSoup(g, 0.058, 0.07, 0);   // a valid surface from the start (call setSoup or soupInBowl every frame to animate it)
  return g;
}
// events: [[time, x, z, strength], ...] spoon dips (bowl-local metres). swell: height of the up-welling over the inlet at the centre.
export function setSoup(soup, y, radius, t, amp = 0.0006, bitScale = 1, o = {}) {
  const { m, bits, base, U } = soup.userData; const p = m.geometry.attributes.position, nrm = m.geometry.attributes.normal, ev = o.events ?? [], swell = o.swell ?? 0, men = o.meniscus ?? 0.0011;
  soup.position.y = y; U.uR.value = radius; U.uT.value = t; U.uA.value = clamp(amp / 0.0009, 0.4, 3.2) * (o.rip ?? 1);
  // slosh: each dip rocks the whole surface a little (first mode of a round bowl, about 3 Hz), dying out in under a second
  let tx = 0, tz = 0; for (const e of ev) { const a = t - e[0]; if (a > 0 && a < 2.5) { const k = e[3] * 0.018 * Math.exp(-a * 2.6) * Math.sin(a * 19.0), l = Math.hypot(e[1], e[2]) || 1; tx += k * e[1] / l; tz += k * e[2] / l; } }
  const H = (x, z) => { const r = Math.hypot(x, z); let h = amp * (Math.sin(r * 300 - t * 9) * 0.5 + Math.sin(x * 190 + t * 5.3) * 0.45 + Math.sin(z * 240 - t * 4.1 + x * 90) * 0.45) * (1 - (r / radius) ** 2 * 0.9);
    h += tx * x + tz * z; h += swell * Math.exp(-r * r / 0.00045) * (1 + 0.25 * Math.sin(t * 11));
    for (const e of ev) { const a = t - e[0]; if (a > 0 && a < 1.6) { const d = Math.hypot(x - e[1], z - e[2]), front = a * 0.22; if (d < front + 0.006) h += e[3] * 0.0011 * Math.exp(-a * 2.4) * Math.sin((d - front) * 520) * Math.exp(-((d - front * 0.8) ** 2) / 0.0006) ; } }
    return h + men * Math.exp(-(radius - r) / 0.0024); };   // the meniscus climbs the wall
  const e = 0.0006;
  for (let i = 0; i < p.count; i++) { const x = base[i * 3] * radius, z = base[i * 3 + 2] * radius, h = H(x, z); p.setXYZ(i, x, h, z);
    const nx = -(H(x + e, z) - h) / e, nz = -(H(x, z + e) - h) / e, l = Math.hypot(nx, 1, nz); nrm.setXYZ(i, nx / l, 1 / l, nz / l); }
  p.needsUpdate = true; nrm.needsUpdate = true;
  for (const b of bits) { const u = b.userData, a = u.a + t * 0.22 + 0.05 * Math.sin(t * 1.3 + u.sp), x = Math.cos(a) * u.r * radius * 0.93, z = Math.sin(a) * u.r * radius * 0.93, s = u.s * bitScale; b.position.set(x, H(x, z) + s * u.fl * 0.2, z); b.scale.set(s * u.el, s * u.fl, s); b.rotation.y = u.sp + t * 0.1; }
}

// ---------- pot
export function makePot(tx = {}) {
  const g = new THREE.Group(), R = 0.13, Hh = 0.24;
  // brushed stainless: fine grooves run around the pot, so highlights stretch up and down it
  const mk = (rep) => { const o = {}; for (const k of ['rgh', 'nrm']) if (tx[k]) { o[k] = tx[k].clone(); o[k].wrapS = o[k].wrapT = THREE.RepeatWrapping; o[k].repeat.set(rep[0], rep[1]); o[k].needsUpdate = true; } return o; };
  const b = mk([3, 1.2]);
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xdfe1e3, metalness: 1, roughness: 1.0, roughnessMap: b.rgh, normalMap: b.nrm, normalScale: new THREE.Vector2(0.06, 0.06), anisotropy: 0.6, anisotropyRotation: Math.PI / 2, side: THREE.DoubleSide, envMapIntensity: 1.15 });
  if (!b.rgh) steel.roughness = 0.2; else steel.roughness = 1.35;
  // the key light's own highlight is held back so it reads as a streak, not a white flare; the studio reflections carry the shine
  steel.customProgramCacheKey = () => 'steel'; steel.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.3;'); };
  const polished = new THREE.MeshPhysicalMaterial({ color: 0xe6e8ea, metalness: 1, roughness: 0.08, envMapIntensity: 1.3 });
  const copper = new THREE.MeshPhysicalMaterial({ color: 0xd9743a, metalness: 1, roughness: 0.2, envMapIntensity: 1.25, clearcoat: 0.3, clearcoatRoughness: 0.1 });
  const prof = [[0, 0], [R - 0.012, 0], [R - 0.004, 0.0015], [R - 0.001, 0.005], [R, 0.011], [R, Hh - 0.006], [R + 0.0012, Hh - 0.002], [R + 0.0012, Hh], [R - 0.0035, Hh], [R - 0.0045, Hh - 0.004], [R - 0.0045, 0.012], [R - 0.012, 0.008], [0, 0.008]].map(([r, y]) => new THREE.Vector2(r, y));
  { const body = new THREE.LatheGeometry(prof, 128), bp = body.attributes.position, col = new Float32Array(bp.count * 3);   // the lower third mirrors the table: a warm tint that fades upward (an environment map cannot see the table right under the pot)
    for (let i = 0; i < bp.count; i++) { const y = bp.getY(i), outer = Math.hypot(bp.getX(i), bp.getZ(i)) > R - 0.002 ? 1 : 0, k = outer * (1 - clamp((y - 0.012) / 0.085)) ** 1.6 * 0.62; col.set([1 - k * 0.14, 1 - k * 0.36, 1 - k * 0.5], i * 3); }
    body.setAttribute('color', new THREE.BufferAttribute(col, 3)); steel.vertexColors = true; add(body, steel, g); }
  const rim = add(new THREE.TorusGeometry(R - 0.0008, 0.0034, 12, 128), polished, g, 0, Hh - 0.0005, 0); rim.rotation.x = Math.PI / 2;     // rolled rim
  const band = add(new THREE.CylinderGeometry(R + 0.0006, R + 0.0006, 0.012, 128, 1, true), polished, g, 0, 0.017, 0);                     // polished band over the clad base
  for (const sd of [-1, 1]) { const hg = new THREE.Group(); g.add(hg); hg.position.set(sd * R, Hh - 0.045, 0); hg.rotation.y = sd > 0 ? 0 : Math.PI;
    // riveted handle: a bent copper bar on two brackets
    const curve = new THREE.CatmullRomCurve3([V(0.002, 0, -0.045), V(0.03, 0.004, -0.047), V(0.046, 0.006, -0.03), V(0.048, 0.006, 0), V(0.046, 0.006, 0.03), V(0.03, 0.004, 0.047), V(0.002, 0, 0.045)], false, 'catmullrom', 0.5);
    add(new THREE.TubeGeometry(curve, 48, 0.0062, 14), copper, hg);
    for (const z of [-0.045, 0.045]) { const br = add(new RoundedBoxGeometry(0.006, 0.026, 0.022, 2, 0.002), polished, hg, 0.0015, 0, z); for (const yy of [-0.007, 0.007]) { const rv = add(new THREE.SphereGeometry(0.0028, 12, 8), polished, hg, 0.004, yy, z); rv.scale.x = 0.6; } }
  }
  const soup = makeSoup(0xa97a44, [0xf0a58e, 0xe58a4d, 0xf0a58e, 0xf7e7c8], { opacity: 0.9, edge: 0xc79a5e, deep: 1.0, bits: 14, rough: 0.14, coat: 0.6 }); g.add(soup); g.userData.soup = soup; g.userData.stir = (t) => setSoup(soup, 0.2, 0.1252, t * 0.6, 0.0011, 2.4, { meniscus: 0.0014, rip: 0.8 }); g.userData.stir(0);   // call pot.userData.stir(t) every frame for a live surface
  // things under the surface (seen dimly through the broth): give the pot depth
  const under = new THREE.MeshStandardMaterial({ color: 0xc98d55, roughness: 0.6 }); for (let i = 0; i < 16; i++) { const a = hash(i * 2.3) * 6.28, r = Math.sqrt(hash(i + 31)) * 0.1, c = add(new THREE.DodecahedronGeometry(0.008 + 0.008 * hash(i + 5), 0), under, g, Math.cos(a) * r, 0.2 - 0.008 - 0.02 * hash(i + 12), Math.sin(a) * r); c.rotation.set(i, i * 2, i * 3); c.scale.y = 0.6; c.castShadow = false; }
  const dark = add(new THREE.CircleGeometry(R - 0.006, 64), new THREE.MeshBasicMaterial({ color: 0x4a2f16 }), g, 0, 0.2 - 0.035, 0); dark.rotation.x = -Math.PI / 2; dark.castShadow = false;
  return g;
}
// ---------- signed-distance helpers for the hand contact solver and the penetration check (world point -> metres, negative = inside)
export function sdPoly(px, py, P) { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i, i++) { const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], wx = px - P[i][0], wy = py - P[i][1], k = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), bx = wx - ex * k, by = wy - ey * k; d = Math.min(d, bx * bx + by * by);
  const c1 = py >= P[i][1], c2 = py < P[j][1], c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * Math.sqrt(d); }
const BOWL_SOLID = (() => { let top = 0; BOWL_OUT.forEach((p, i) => { if (p.y > BOWL_OUT[top].y) top = i; }); const r = BOWL_OUT.slice(0, top + 1).map((p) => [p.x, p.y]); return [...r, ...r.slice(1).reverse().map(([x, y]) => [-x, y])]; })();   // outer profile mirrored about the axis; the cavity counts as solid
const _q = new THREE.Vector3();
export const bowlSDF = (bowl) => { bowl.updateWorldMatrix(true, false); const inv = bowl.matrixWorld.clone().invert(), sc = bowl.getWorldScale(new THREE.Vector3()).x; return (p) => { _q.copy(p).applyMatrix4(inv); return sdPoly(Math.hypot(_q.x, _q.z), _q.y, BOWL_SOLID) * sc; }; };
export const boxSDF = (x0, x1, y0, y1, z0, z1) => (p) => { const dx = Math.max(x0 - p.x, p.x - x1), dy = Math.max(y0 - p.y, p.y - y1), dz = Math.max(z0 - p.z, p.z - z1); return Math.min(Math.max(dx, dy, dz), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)); };
export const cylSDF = (cx, cz, r, y0, y1) => (p) => { const dr = Math.hypot(p.x - cx, p.z - cz) - r, dy = Math.max(y0 - p.y, p.y - y1); return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0)); };
export const capsuleSDF = (a, b, r) => { const ab = b.clone().sub(a), l2 = ab.lengthSq(); return (p) => { const k = clamp(_q.copy(p).sub(a).dot(ab) / l2); return _q.copy(a).addScaledVector(ab, k).distanceTo(p) - r; }; };
export const sdMin = (...f) => (p) => { let d = 1e9; for (const g of f) d = Math.min(d, g(p)); return d; };
// ---------- spoon: flat tapered handle along +x, bowl centred at x = 0.125 (hollow, with a little soup in it)
const SPOON = { h0: -0.035, h1: 0.103, hw: 0.0048, ht: 0.0012, bx: 0.125, br: [0.0235, 0.0068, 0.0165] };
export function makeSpoon() {
  const g = new THREE.Group(), steel = new THREE.MeshPhysicalMaterial({ color: 0xe9ecee, roughness: 0.09, metalness: 1.0, side: THREE.DoubleSide, envMapIntensity: 1.5 });
  const sh = new THREE.Shape(); const { h0, h1, hw } = SPOON; sh.moveTo(h0 + 0.005, -hw); sh.bezierCurveTo(h0 + 0.05, -hw * 0.9, h1 - 0.04, -hw * 0.55, h1, -hw * 0.5); sh.lineTo(h1 + 0.006, -hw * 0.8); sh.lineTo(h1 + 0.006, hw * 0.8); sh.lineTo(h1, hw * 0.5); sh.bezierCurveTo(h1 - 0.04, hw * 0.55, h0 + 0.05, hw * 0.9, h0 + 0.005, hw); sh.absarc(h0 + 0.005, 0, hw, Math.PI / 2, Math.PI * 1.5, false);
  const hgeo = new THREE.ExtrudeGeometry(sh, { depth: 0.0014, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0005, bevelSegments: 3, curveSegments: 16 }); hgeo.rotateX(Math.PI / 2); hgeo.translate(0, 0.0007, 0);
  { const p = hgeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = clamp((x - 0.06) / 0.05); p.setY(i, p.getY(i) + 0.0035 * k * k * (3 - 2 * k)); } hgeo.computeVertexNormals(); }   // the neck rises a little into the bowl's rim
  add(hgeo, steel, g);
  const [rx, ry, rz] = SPOON.br; const b = add(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), steel, g, SPOON.bx, 0.0045, 0); b.scale.set(rx, ry, rz);
  const rim = add(new THREE.TorusGeometry(1, 0.02, 8, 48), steel, g, SPOON.bx, 0.0045, 0); rim.rotation.x = Math.PI / 2; rim.scale.set(rx, rz, 0.012);
  const food = add(new THREE.CircleGeometry(1, 40), liquidMat(0xb98a55), g, SPOON.bx, 0.0034, 0); food.rotation.x = -Math.PI / 2; food.scale.set(rx * 0.93, rz * 0.93, 1); food.castShadow = false; g.userData.food = food;
  return g;
}
export const spoonSDF = (spoon) => { spoon.updateWorldMatrix(true, false); const inv = spoon.matrixWorld.clone().invert(); const { h0, h1, hw, ht, bx, br } = SPOON, cx = (h0 + h1) / 2, hx = (h1 - h0) / 2 + 0.004;
  return (p) => { _q.copy(p).applyMatrix4(inv); const dx = Math.abs(_q.x - cx) - hx, dy = Math.abs(_q.y - 0.001) - ht, dz = Math.abs(_q.z) - hw, box = Math.min(Math.max(dx, dy, dz), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
    const ex = (_q.x - bx) / br[0], ey = (_q.y - 0.0045) / br[1], ez = _q.z / br[2], el = (Math.hypot(ex, ey, ez) - 1) * br[1]; return Math.min(box, el); }; };
// glossy liquid for small bodies of soup (spoon, ladle)
export const liquidMat = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 });
export function makeDrill() {
  const g = new THREE.Group(), steel = new THREE.MeshPhysicalMaterial({ color: 0xdfe3e7, metalness: 1, roughness: 0.14, envMapIntensity: 1.4 });
  const geo = new THREE.CylinderGeometry(0.0062, 0.0062, 0.1, 40, 120); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), z = p.getZ(i), th = Math.atan2(z, x), r0 = Math.hypot(x, z); const tip = clamp((0.05 - y) / 0.006), k = (0.36 + 0.64 * Math.pow(Math.abs(Math.sin(th - y * 210)), 0.55)) * (y > 0.044 ? Math.max(0.04, tip) : 1); if (r0 > 1e-5) p.setXYZ(i, x * k, y, z * k); }
  geo.computeVertexNormals(); const bit = add(geo, steel, g, 0, -0.05, 0);   // tip at local origin, body toward -Y
  add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.05, 16), steel, g, 0, -0.125, 0);
  add(new THREE.CylinderGeometry(0.016, 0.012, 0.045, 20), std(0x2c4a52, 0.45, 0.3), g, 0, -0.17, 0); add(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 20), std(0x1f2f36, 0.5), g, 0, -0.29, 0);
  g.userData.bit = bit; return g;
}
// clear tubing: nearly invisible face-on, bright and solid at the grazing edges, like glass or PVC tube walls
export const clearMat = () => { const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, depthWrite: false });
  m.customProgramCacheKey = () => 'tube'; m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { float fr = clamp(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0); diffuseColor.a = mix(0.07, 0.72, pow(fr, 1.6)); diffuseColor.rgb = mix(vec3(0.93, 0.98, 1.0), vec3(1.0), fr); }`); }; return m; };
export function makeTube(points, r = 0.0046, material = clearMat()) { const c = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), false, 'centripetal'); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 140, r, 16), material); m.userData.curve = c; m.renderOrder = 5; return m; }
const copperMat = (tx = {}) => { const o = {}; for (const k of ['rgh', 'nrm']) if (tx[k]) { o[k] = tx[k].clone(); o[k].wrapS = o[k].wrapT = THREE.RepeatWrapping; o[k].repeat.set(2, 0.5); o[k].needsUpdate = true; }
  return new THREE.MeshPhysicalMaterial({ color: 0xd9824a, metalness: 1, roughness: o.rgh ? 1.15 : 0.3, roughnessMap: o.rgh, normalMap: o.nrm, normalScale: new THREE.Vector2(0.25, 0.25), envMapIntensity: 1.35 }); };
// machined copper coupling: a wide collar and a narrower sleeve with small chamfers, on a short nozzle. Along +Y, nozzle at -Y.
export function makeFitting(tx) {
  const g = new THREE.Group(), cu = copperMat(tx);
  const prof = [[0.0046, -0.012], [0.0046, -0.001], [0.0052, 0.0], [0.0090, 0.0], [0.0097, 0.0007], [0.0097, 0.0122], [0.0091, 0.0129], [0.0116, 0.0131], [0.0123, 0.0138], [0.0123, 0.0228], [0.0116, 0.0235], [0.0060, 0.0235], [0.0054, 0.0229], [0.0054, 0.001]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(prof, 56), cu, g);
  return g;
}
export function makeTee(tx) {
  const g = new THREE.Group(), cu = copperMat(tx);
  const bar = add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.075, 16), cu, g); bar.rotation.z = Math.PI / 2; add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.07, 16), cu, g, 0, -0.035, 0);
  return g;
}

// ---------- stomach cutaway (a flat diorama that sits on the shirt)
export function makeGut(marble) {
  const g = new THREE.Group();
  const arch = new THREE.Shape(); const aw = 0.125, ab = -0.135, at = 0.03;
  arch.moveTo(-aw, ab); arch.lineTo(aw, ab); arch.lineTo(aw, at); arch.absarc(0, at, aw, 0, Math.PI, false); arch.lineTo(-aw, ab);
  const back = add(new THREE.ShapeGeometry(arch, 40), new THREE.MeshPhysicalMaterial({ map: marble, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 }), g); back.castShadow = false;
  { const uv = back.geometry.attributes.uv, p = back.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 3 + 0.5, p.getY(i) * 3 + 0.5); marble.wrapS = marble.wrapT = THREE.RepeatWrapping; }
  const rimPts = arch.getPoints(60).map((p) => V(p.x, p.y, 0.004));
  const rim = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, true), 160, 0.007, 10, true), new THREE.MeshPhysicalMaterial({ color: 0x7a1f2b, roughness: 0.35, clearcoat: 0.6 }), g); rim.scale.z = 0.8;
  // stomach outline (J shape): oesophagus top-left, fundus top-right, pylorus bottom-left
  const st = new THREE.Shape();
  st.moveTo(-0.030, 0.105); st.lineTo(-0.018, 0.105);
  st.bezierCurveTo(-0.016, 0.075, -0.010, 0.062, 0.004, 0.058);
  st.bezierCurveTo(0.030, 0.072, 0.066, 0.052, 0.070, 0.010);
  st.bezierCurveTo(0.074, -0.040, 0.040, -0.078, -0.010, -0.082);
  st.bezierCurveTo(-0.045, -0.084, -0.072, -0.074, -0.086, -0.052);
  st.lineTo(-0.078, -0.034);
  st.bezierCurveTo(-0.060, -0.046, -0.040, -0.044, -0.026, -0.030);
  st.bezierCurveTo(-0.014, -0.014, -0.022, 0.030, -0.027, 0.060);
  st.lineTo(-0.030, 0.105);
  const wall = add(new THREE.ExtrudeGeometry(st, { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 5, curveSegments: 24 }), new THREE.MeshPhysicalMaterial({ color: 0xb8706c, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.15 }), g, 0, 0, 0.006);
  const inside = add(new THREE.ShapeGeometry(st, 24), std(0xc9807c, 0.5), g, 0, 0, 0.0325); inside.castShadow = false;
  const clip = new THREE.Plane(V(0, -1, 0), 0);
  const fillA = add(new THREE.ShapeGeometry(st, 24), new THREE.MeshStandardMaterial({ color: 0xb98a2c, roughness: 0.45, map: blotchTex(), clippingPlanes: [clip] }), g, 0, 0, 0.0335); fillA.castShadow = false;
  const fillB = add(new THREE.ShapeGeometry(st, 24), new THREE.MeshStandardMaterial({ color: 0xa8651f, roughness: 0.45, map: blotchTex(), clippingPlanes: [clip] }), g, 0.003, -0.006, 0.0345); fillB.scale.set(0.82, 0.86, 1); fillB.castShadow = false;
  // colon: bumpy beige arc under the stomach; small intestine: pink squiggle below
  const colonM = new THREE.MeshPhysicalMaterial({ color: 0xb3a28c, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25 }), siM = new THREE.MeshPhysicalMaterial({ color: 0xcc9ea2, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  for (let i = 0; i < 30; i++) { const k = i / 29, a = Math.PI * (1.02 + k * 0.96), x = Math.cos(a) * 0.098, y = -0.045 + Math.sin(a) * 0.062 * (1 + 0.15 * Math.sin(k * 9)); const s = add(new THREE.SphereGeometry(0.0155 + 0.003 * hash(i), 16, 12), colonM, g, x, y, 0.016); }
  for (const [yy, ph, zz] of [[-0.108, 0, 0.012], [-0.124, 1.7, 0.016]]) { const sq = []; for (let i = 0; i <= 60; i++) { const k = i / 60; sq.push(V(-0.082 + k * 0.164 + Math.sin(k * 38 + ph) * 0.011, yy + Math.sin(k * 30 + 1 + ph) * 0.0085, zz + Math.cos(k * 38 + ph) * 0.005)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sq), 260, 0.0098, 12), siM, g); }
  g.userData = { clip, fillA, fillB };
  return g;
}
// half bowl with solid soup, for the cross-section inside the thought bubble
export function makeCutBowl(tex, level, soupColor) {
  const g = makeBowl(tex, Math.PI, Math.PI / 2);   // the half toward -z stays (cut face looks at +z)
  const sm = std(soupColor, 0.3, 0, { side: THREE.DoubleSide, emissive: 0x000000 });
  const prof = [[0, 0.0112]]; for (let y = 0.0115; y <= level; y += 0.004) prof.push([innerR(y) - 0.0006, y]); prof.push([innerR(level) - 0.0006, level], [0, level]);
  add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40, Math.PI / 2, Math.PI), sm, g);
  const sh = new THREE.Shape(); sh.moveTo(-prof[prof.length - 2][0], level); for (let i = prof.length - 2; i >= 0; i--) sh.lineTo(-prof[i][0], prof[i][1]); for (let i = 1; i < prof.length - 1; i++) sh.lineTo(prof[i][0], prof[i][1]); sh.lineTo(-prof[prof.length - 2][0], level);
  add(new THREE.ShapeGeometry(sh), sm, g, 0, 0, 0.0002);
  // white cut face of the ceramic
  const wall = new THREE.Shape(); const o = bowlOuter.slice(1), inn = [[0.078, 0.0795], ...bowlInner];
  wall.moveTo(o[0][0], o[0][1]); for (const [r, y] of o) wall.lineTo(r, y); for (const [r, y] of inn) wall.lineTo(r, y); wall.lineTo(0, 0.007);
  for (const sx of [1, -1]) { const w = add(new THREE.ShapeGeometry(wall), std(0xfbf8f3, 0.5, 0, { side: THREE.DoubleSide }), g, 0, 0, 0.0003); w.scale.x = sx; }
  g.userData.soupMat = sm; return g;
}
export function makeLadle() {
  const g = new THREE.Group(), steel = new THREE.MeshPhysicalMaterial({ color: 0xe6e9ec, metalness: 1, roughness: 0.1, side: THREE.DoubleSide, envMapIntensity: 1.4 });
  const cup = add(new THREE.SphereGeometry(0.034, 24, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), steel, g);
  const h = add(new THREE.CylinderGeometry(0.003, 0.003, 0.2, 8), steel, g, 0.045, 0.09, 0); h.rotation.z = -0.35;
  const s = add(new THREE.CircleGeometry(0.032, 24), std(0xc2a04a, 0.25), g, 0, -0.004, 0); s.rotation.x = -Math.PI / 2; g.userData.soup = s;
  return g;
}

// ---------- more tableware (all upright along +y, base at y = 0)
// drinking glass with water. g.userData.setLevel(0..1) moves the water surface. Hold it with gripRound({ r: 0.034, h: 0.055 }).
export function makeGlass(o = {}) {
  const r = o.r ?? 0.034, h = o.h ?? 0.125, g = new THREE.Group(), wall = 0.0022;
  const prof = [[0, 0], [r * 0.9, 0], [r * 0.94, 0.003], [r, h], [r - wall, h], [r * 0.94 - wall, 0.012], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y));
  const shell = add(new THREE.LatheGeometry(prof, 64), clearMat(), g); shell.renderOrder = 6; shell.castShadow = false;
  const water = add(new THREE.CylinderGeometry(1, 1, 1, 48), new THREE.MeshPhysicalMaterial({ color: o.color ?? 0xbfe6f2, roughness: 0.05, transparent: true, opacity: o.opacity ?? 0.55, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, depthWrite: false }), g); water.renderOrder = 4; water.castShadow = false;
  g.userData = { r, h, water, setLevel(k) { const y = 0.013 + Math.max(0.001, clamp(k)) * (h - 0.03), rr = (r * 0.94 - wall) * 0.985; water.visible = k > 0.005; water.scale.set(rr, y - 0.013, rr); water.position.y = 0.013 + (y - 0.013) / 2; } }; g.userData.setLevel(o.level ?? 0.75);
  return g;
}
export function makeMug(o = {}) {
  const r = o.r ?? 0.041, h = o.h ?? 0.095, g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: o.color ?? 0xf3efe8, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
  add(new THREE.LatheGeometry([[0, 0], [r * 0.92, 0], [r, 0.006], [r, h], [r - 0.004, h], [r - 0.004, 0.008], [0, 0.008]].map(([x, y]) => new THREE.Vector2(x, y)), 64), m, g);
  const hd = add(new THREE.TorusGeometry(h * 0.3, 0.006, 12, 32, Math.PI), m, g, r - 0.002, h * 0.5, 0); hd.rotation.z = -Math.PI / 2;
  const drink = add(new THREE.CircleGeometry(r - 0.0045, 40), liquidMat(o.drink ?? 0x3a2416), g, 0, h * 0.82, 0); drink.rotation.x = -Math.PI / 2; drink.castShadow = false; g.userData = { r, h, drink };
  return g;
}
export function makePlate(o = {}) {
  const r = o.r ?? 0.12, g = new THREE.Group();
  add(new THREE.LatheGeometry([[0, 0], [r * 0.55, 0], [r * 0.62, 0.004], [r, 0.016], [r, 0.02], [r * 0.6, 0.008], [0, 0.006]].map(([x, y]) => new THREE.Vector2(x, y)), 72), new THREE.MeshPhysicalMaterial({ color: o.color ?? 0xf6f2ea, roughness: 0.28, clearcoat: 0.85, clearcoatRoughness: 0.1, side: THREE.DoubleSide }), g);
  g.userData = { r }; return g;
}
// signed distance of an upright round solid of radius r and height h that follows the object (use for glasses, mugs, bottles, jars)
export const roundSDF = (obj, r, h) => { obj.updateWorldMatrix(true, false); const inv = obj.matrixWorld.clone().invert(), q = new THREE.Vector3(); return (p) => { q.copy(p).applyMatrix4(inv); const dr = Math.hypot(q.x, q.z) - r, dy = Math.max(-q.y, q.y - h); return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0)); }; };
// soft dark patch under an object that stands on a surface (nothing may float)
export function contactShadow(parent, x, y, z, r) { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: softDot(), color: 0x2a1408, transparent: true, opacity: 0.42, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.0012, z); m.renderOrder = 2; parent.add(m); return m; }

// soup in the bundled bowl at a level 0 (empty) .. 1 (full): soupInBowl(soup, 0.8, t, { events: [[time, x, z, strength]] for spoon dips })
export const soupInBowl = (soup, level, t, o = {}) => { const y = lerp(0.0125, 0.06, clamp(level)); soup.visible = level > 0.03; setSoup(soup, y, innerR(y + 0.0011) - 0.0002, t, o.amp ?? 0.0008, 1, o); };
