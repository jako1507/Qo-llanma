// EXAMPLE FILM: "What happens when you drink a glass of water". Copy this file's shape for your own film.
// Three parts: 1) build the set and the cast, 2) name the subjects the camera can aim at, 3) film.act(t): pose everything for time t.
// The words, the camera move per line and the sounds live in story.json. The look lives in engine.js (do not restyle).
import { createFilm } from './engine.js';
import { clamp, lerp, seg, smooth, easeInOut, backOut } from './lib.js';
import { makeTable, makeChair, makeGlass, roundSDF, contactShadow } from './props.js';
import { loadMan, manPose, gripRound, gripFlat, carry, tableSolid, tablePlank, mouthPoint, headCentre, stateAt, weight, mix, HPn } from './cast.js';
import { makeStomachCutaway, makeVessel, makeFlow, membrane, TISSUE } from './anatomy.js';

const film = await createFilm(), { scene, THREE } = film;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- 1) set and cast (metres; the man sits at z = -0.66 and faces +z)
const TB = [-0.62, 0.62, -0.42, 0.42];                                   // table: x0, x1, z0, z1 (top is at y = 0.75)
scene.add(makeTable({ plank: true, x0: TB[0], x1: TB[1], z0: TB[2], z1: TB[3], maps: film.TEX.wood, tint: new THREE.Color(0.80, 0.762, 0.762), apron: 0x9c5936 }));
const chair = makeChair(); chair.position.set(0, 0, -0.72); scene.add(chair);
const GLASS = V(-0.17, 0.75, -0.2);                                       // where the glass stands
const glass = makeGlass(); glass.position.copy(GLASS); scene.add(glass); contactShadow(scene, GLASS.x, 0.75, GLASS.z, 0.05);
const man = await loadMan(film, 'A');
const stomach = makeStomachCutaway(); man.torso.add(stomach); stomach.position.set(0, 0.40, 0.182);

// cross-section station, far from the set: a loop of small intestine with a blood vessel running along it
const ST = film.station(0), gutG = new THREE.Group(); gutG.position.copy(ST); scene.add(gutG);
const loop = []; for (let i = 0; i <= 40; i++) { const k = i / 40; loop.push([-0.42 + 0.84 * k, 0.07 * Math.sin(k * 15), 0.05 * Math.cos(k * 15)]); }
const intestine = makeVessel(loop, 0.06, '#cc9ea2'); intestine.material = membrane('#d8a3a6', 0.45); gutG.add(intestine);   // see-through wall, so the drops inside show
const artery = makeVessel(loop.map(([x, y, z], i) => [x, -0.17 + 0.02 * Math.sin(i * 0.5), 0.02]), 0.03, TISSUE.artery); artery.material = membrane(TISSUE.artery, 0.5); gutG.add(artery);
const cells = makeFlow(artery, { count: 22, r: 0.012, color: '#8fd0ee' }); gutG.add(cells);       // the water, drawn as pale blue drops in the blood
const drops = makeFlow(intestine, { count: 10, r: 0.016, color: '#8fd0ee' }); gutG.add(drops);

// ---------- timing: everything hangs off the narration lines (0-based) so the picture follows the voice
const L = (i) => film.line(i), tLift = [film.at(1, 0.05), film.at(1, 0.4)], tSip = [film.at(1, 0.4), film.at(1, 0.72)], tDown = [film.at(1, 0.72), film.at(1, 0.95)];
const HAND_KEYS = [[0, 'table'], [tLift[0], 'table'], [tLift[1], 'mouth'], [tSip[1], 'mouth'], [tDown[1], 'table']];

// ---------- contact grips: solved once, at a reference pose (fingers close until the skin touches, never inside)
const table = tableSolid(...TB), body = (t) => ({ at: [0, -0.66], sit: 1, lean: 0.2, headPitch: 0.22, gaze: [0, 0.2] });
manPose(man, 0, body(0));
const leftFlat = gripFlat(man, 1, [0.2, -0.2], table);
const grip = gripRound(man, 0, { c: GLASS.toArray(), r: glass.userData.r, h: 0.055, sdf: roundSDF(glass, glass.userData.r, glass.userData.h), table });
const hold = carry(man, 0, glass, grip);
film.contact({ man, arm: 0, name: 'glass', sdf: () => roundSDF(glass, glass.userData.r, glass.userData.h), hold: [0, film.total] });
film.contact({ man, arm: 1, name: 'table', sdf: () => tablePlank(...TB), hold: [0, film.total] });
film.contact({ man, arm: 0, name: 'table', sdf: () => tablePlank(...TB) });

// ---------- 2) subjects: what the camera frames. c = centre, r = half the width to frame.
film.subject('glass', () => ({ c: glass.localToWorld(V(0, 0.07, 0)), r: 0.075 }));
film.subject('drinker', () => ({ c: headCentre(man).add(V(0, -0.16, 0)), r: 0.3 }));
film.subject('stomach', () => ({ c: stomach.localToWorld(V(0, -0.02, 0)), r: 0.2 }));
film.subject('gut', { c: [ST.x, ST.y, ST.z], r: 0.4 });
film.subject('vessel', { c: [ST.x, ST.y - 0.12, ST.z], r: 0.3 });

// ---------- 3) the film: pose everything for time t (pure function of t: no state, no Math.random)
film.act = (t) => {
  const st = stateAt(HAND_KEYS, t), up = weight(st, 'mouth'), sip = smooth(seg(t, tSip[0], tSip[1]));
  const P = body(t); P.lean = lerp(0.2, 0.08, up); P.headPitch = lerp(0.22, -0.12, up); P.mouth = 0.03 + 0.25 * up; P.gaze = [0, lerp(0.2, 0.05, up)];
  P.hands = (m) => {
    const tilt = [-0.55 * up, grip.r[1], grip.r[2]], mouth = mouthPoint(m).add(V(0, -0.012, 0.03));
    const atMouth = hold.pose(hold.wrist([0, glass.userData.h, -glass.userData.r * 0.8], mouth.toArray(), [-0.55, grip.r[1], grip.r[2]]), [-0.55, grip.r[1], grip.r[2]]);
    const right = mix(HPn(grip, 0), HPn(atMouth, 0), up); right.p[1] += 0.05 * 4 * up * (1 - up);                    // a small arc on the way up and down
    return [right, leftFlat];
  };
  manPose(man, t, P); hold.update();
  glass.userData.setLevel(lerp(0.75, 0.3, sip));
  // stomach cutaway pops in on line 3 and fills
  const k = seg(t, L(2).t0 + 0.25, L(2).t0 + 0.8); stomach.visible = k > 0 && t < L(3).t0 + 0.2;
  if (stomach.visible) { stomach.scale.setScalar(Math.max(0.001, backOut(k, 1.2)) * 1.15); stomach.userData.setFill(smooth(seg(t, L(2).t0 + 0.6, L(2).t1)), t); }
  // station: drops move along the intestine, then appear in the blood
  drops.userData.setFlow(t, 0.16); cells.userData.setFlow(t, 0.3, smooth(seg(t, film.at(3, 0.45), film.at(4, 0.3))));
};
export const ready = film.start();
