// MODEL GALLERY: every bundled model in one film, so you can see what exists before you build.
//   node render.mjs --film=examples/gallery.js --story=examples/gallery.json --sheet=12 --out=out/gallery.jpg
import { createFilm } from '../engine.js';
import { seg, smooth } from '../lib.js';
import { makeTable, makeChair, makeGlass, makeMug, makePlate, makeBowl, makeSoup, soupInBowl, makePot, makeSpoon, contactShadow } from '../props.js';
import { loadMan, manPose, headCentre } from '../cast.js';
import { makeSkinBlock, makeHair, makeJoint, makeBone, makeMuscle, makeBlob, makeVessel, makeFlow, makeArrow, TISSUE } from '../anatomy.js';

const film = await createFilm(), { scene, THREE } = film, V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (i, obj, dy = 0) => { const p = film.station(i); obj.position.set(p.x, p.y + dy, p.z); scene.add(obj); return p; };
const skin = makeSkinBlock(); const S0 = at(0, skin, -0.21); for (const x of [-0.18, 0.02, 0.2]) { const h = makeHair(); h.position.set(x, skin.userData.top, -0.05); skin.userData.back.add(h); }
const joint = makeJoint(); const S1 = at(1, joint);
const bone = makeBone(), cutBone = makeBone({ cut: true }); const S2 = at(2, bone, 0.1); at(2, cutBone, -0.1);
const muscle = makeMuscle(), muscle2 = makeMuscle(); const S3 = at(3, muscle, 0.1); at(3, muscle2, -0.12);
const blob = makeBlob({ r: 0.13 }); const S4 = at(4, blob, 0.12); const ves = makeVessel([[-0.3, -0.12, 0], [-0.1, -0.08, 0.03], [0.1, -0.14, 0], [0.3, -0.1, 0.02]], 0.02); at(4, ves); const flow = makeFlow(ves); ves.add(flow); const arrow = makeArrow(0.14); at(4, arrow, -0.26);
scene.add(makeTable({ plank: true, x0: -0.62, x1: 0.62, z0: -0.42, z1: 0.42, maps: film.TEX.wood, tint: new THREE.Color(0.80, 0.762, 0.762), apron: 0x9c5936 }));
const put = (o, x, z) => { o.position.set(x, 0.75, z); scene.add(o); contactShadow(scene, x, 0.75, z, 0.07); return o; };
put(makeGlass(), -0.45, 0.2); put(makeMug(), -0.28, 0.22); put(makePlate(), 0.0, 0.2); const bowl = put(makeBowl(film.TEX.glaze), 0.3, 0.18); const soup = makeSoup(0xa9742f); bowl.add(soup); const pot = put(makePot(film.TEX.steel), 0.3, -0.15); const sp = makeSpoon(); sp.position.set(0.0, 0.775, 0.2); scene.add(sp);
const chair = makeChair(); chair.position.set(-0.2, 0, -0.72); scene.add(chair);
const manA = await loadMan(film, 'A'), manB = await loadMan(film, 'B');
film.subject('skin', { c: [S0.x, S0.y, S0.z], r: 0.36 }); film.subject('joint', { c: [S1.x, S1.y, S1.z], r: 0.3 }); film.subject('bone', { c: [S2.x, S2.y, S2.z], r: 0.32 }); film.subject('muscle', { c: [S3.x, S3.y, S3.z], r: 0.32 });
film.subject('blob', { c: [S4.x, S4.y - 0.05, S4.z], r: 0.36 }); film.subject('table', { c: [0, 0.85, 0], r: 0.7 }); film.subject('manB', () => ({ c: headCentre(manB).add(V(0, -0.25, 0)), r: 0.45 }));
film.act = (t) => {
  skin.userData.setReveal(smooth(film.k(0, t, 0.5, 0.8)));
  joint.userData.set({ gap: smooth(film.k(1, t, 0.1, 0.5)), bubble: smooth(film.k(1, t, 0.3, 0.6)), burst: smooth(film.k(1, t, 0.75, 1)) });
  muscle2.userData.setFlex(1); flow.userData.setFlow(t);
  soupInBowl(soup, 0.9, t); pot.userData.stir(t);
  manPose(manA, t, { at: [-0.2, -0.66], sit: 1 }); manPose(manB, t, { at: [1.3, -0.3], sit: 0, yaw: -0.3 });
};
export const ready = film.start();
