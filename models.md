# Bundled models and their controls

Picture of all of them: `references/models.jpg`. Render it yourself:
`node render.mjs --film=examples/gallery.js --story=examples/gallery.json --sheet=12 --out=out/gallery.jpg`

Units are metres. +y is up. A seated man at `at: [0, -0.66]` faces +z (towards the default camera side).
Everything is posed inside `film.act = (t) => { … }` as a pure function of `t`.

## The film object (`engine.js`)

```js
const film = await createFilm(), { scene, THREE } = film;
film.subject(name, { c: [x, y, z], r })        // or () => ({ c: Vector3 | [x,y,z], r }) for moving things
film.line(i)            // { t0, t1, text } of narration line i (0-based)
film.at(i, f)           // time at fraction f (0..1) inside line i
film.k(i, t, a, b)      // 0..1 progress of t between fractions a..b of line i (clamped) - the main animation driver
film.word('pop', nth)   // time the word is spoken
film.station(i)         // Vector3: empty space for cross-section models (40 m apart, lights follow the camera)
film.contact({ man, arm, name, sdf: () => sdf, hold: [t0, t1] })   // registers a hand-on-object contact for pencheck
film.total              // film length in seconds
film.TEX.wood / .steel / .glaze   // texture sets for makeTable / makePot / makeBowl
export const ready = film.start();   // always the last line of film.js
```
Easing helpers in `lib.js`: `clamp, lerp, seg(t, a, b), smooth, easeOut, easeInOut, backOut(k, overshoot), spring, hash`.
Typical line: `thing.scale.setScalar(backOut(film.k(2, t, 0.1, 0.4)))` (pops in during the first part of line 3).

## Men (`cast.js`)

```js
const man = await loadMan(film, 'A');                      // 'A' white shirt, 'B' a second, different man in a grey shirt
const man2 = await loadMan(film, 'B', { shirt: '#3d6f8e', hair: '#111111' }); // any plain shirt colour and hair colour
manPose(man, t, { at: [x, z], sit: 1, yaw: 0, lean: 0.12, twist: 0, headPitch: 0.08, headYaw: 0,
                  gaze: [0, 0.05], mouth: 0.03, brow: 0, walk: null, hands: (m) => [right, left] });
```
- `sit` 1 = on a chair (hips at 0.56 m), 0 = standing (hips at 0.927 m); values between blend (standing up).
- `yaw` turns him (radians). `lean`, `headPitch`: + = forward/down. `gaze` [x, y] eye direction. `mouth` 0..1 open. `brow` -1..1.
- `walk: walkCycle(distanceWalked)` drives the legs while you move `at`.
- Without `hands` they rest (on the lap seated, at the sides standing). Blinks are automatic.
- Useful points (world Vector3, valid after `manPose`): `mouthPoint, eyePoint, headCentre, chestPoint, bellyPoint,
  wristPoint(man, arm), fingertip(man, arm, finger), knuckle(man, arm, finger)`; arm 0 = his right, 1 = his left;
  finger 1 = thumb ... 5 = little. Use them for subjects: `film.subject('knuckle', () => ({ c: knuckle(man, 0, 2), r: 0.05 }))`.
- Attach things to the body: `man.torso.add(obj)` (chest/belly), `man.head.add(obj)`. Torso-local: +y up, +z out of the chest.

### Hand poses

A hand is `{ p: [x, y, z] wrist position (world), r: [pitch, yaw, roll], ...fingers }`. Fingers are either a preset
`...HAND.open | relaxed | flat | fist | point | claw`, or `curl: [index, middle, ring, little]` 0..1 + `thumb` 0..1 + `spread`.
`rel(P, dx, dy, dz)` gives a position relative to his hips in his own directions (dx + = his left, dz + = forward), where
`P` is what `manPose` returned on the previous call or a plain `{ pos: [x, hipY, z], yaw }`.

```js
const KEYS = [[0, 'rest'], [film.at(1, 0.2), 'rest'], [film.at(1, 0.6), 'up']];        // [time, state name]
const POSES = { rest: { p: [-0.15, 0.78, -0.25], r: [0, -0.2, 0], ...HAND.relaxed }, up: { p: [-0.1, 1.0, -0.2], r: [-0.6, 0, 0.3], ...HAND.fist } };
hands: (m) => [handAt(KEYS, POSES, t, 0), undefined]      // right hand animated, left rests
```
`handAt` blends between named states with ease; `stateAt` + `weight(st, 'up')` give you the same blend factor for other things.
Hand rotation `r = [pitch, yaw, roll]` in radians: `[0, 0, 0]` = palm down, fingers pointing forward (+z).
Pitch -1.2 = fingers pointing up (palm away from him); pitch +0.9 = hanging down. Roll ±1.35 = palm turned inwards (thumb up),
as when holding a glass (+ for the right hand, - for the left). Yaw turns the fingers left/right.
Keep free hands simple and readable: a fist that clenches (`HAND.relaxed` to `HAND.fist`), a point, an open palm.
One hand pressing or pulling the other needs the solver (`handSolid`); if that is not worth it, show the action with one
hand in macro and let the station model show what happens inside.
Free hands (not touching anything) can be posed like this. Hands that touch something use the solver below.

### Hands on objects (contact solver)

Pose the man first (`manPose(man, 0, …)`), put the object where it will be gripped, then solve once, outside `film.act`:

```js
const table = tableSolid(x0, x1, z0, z1);                          // SDF of the table (for the solver)
const flat  = gripFlat(man, 1, [x, z], table);                     // palm flat on the table
const grip  = gripRound(man, 0, { c: [x, 0.75, z], r: glass.userData.r, h: 0.055, sdf: roundSDF(glass, r, h), table });
const hold  = carry(man, 0, glass, grip);                          // the object now follows the wrist
const tool  = gripTool(man, 1, spoon);                             // fist round a handle (spoon, pen, brush); handle along local +x
```
The solver closes each finger joint until the skin touches the surface and stops; it returns a hand pose (use it in
`hands:`). In `film.act`, after `manPose`, call `hold.update()`. To move a held object, blend the wrist between the
solved pose and `hold.pose(hold.wrist(localPointOnObject, worldTarget, r), r)` - see `film.js` (glass to the mouth).
`carry` ties the object to that wrist for the whole film, so the hand must stay on it: show the grasp by closing the
fingers (`mix(HPn({ ...grip, ...HAND.open }, 0), HPn(grip, 0), k)`) rather than by moving the hand in from elsewhere. An object
the hand only reaches for later should not use `carry`. When lifting a cup keep it nearly upright: hand pitch about -0.25
(-0.55 only at the mouth, to drink). Bring the wrist back to the exact solved pose before the object "stands" on the table again.
If pencheck reports the fingers slightly inside a wide or odd-shaped object, give the solver more skin clearance in the
4th argument: `gripRound(man, 0, { c, r, h, sdf, table }, { solve: { pad: 0.0025 } })`.
Reach limit: keep grip points within about 0.45 m of the shoulder; the glass in the example stands 0.46 m in front of the hips.
Register each contact: `film.contact({ man, arm: 0, name: 'glass', sdf: () => roundSDF(glass, r, h), hold: [t0, t1] })`.
Hand against his own other hand: `handSolid(man, arm)` gives an SDF of a hand to grip or to check against.
Eating with spoon and bowl: `solveEater(man, bowlPos, bowl, spoon, table, bowlSDF)` (states dip, lift, mouth, rest…).

## Set and kitchenware (`props.js`)

| call | notes |
|---|---|
| `makeTable({ plank: true, x0, x1, z0, z1, maps: film.TEX.wood, tint, apron })` | top at y = 0.75 |
| `makeChair(color)` | place at z about -0.72 for a man at z = -0.66 |
| `makeGlass({ r, h, color, level })` | `userData.setLevel(0..1)`, `userData.r`, `userData.h` |
| `makeMug({ r, h, color, drink })`, `makePlate({ r, color })` | |
| `makeBowl(film.TEX.glaze)`, `makeSoup(color)` + `soupInBowl(soup, level, t)` | add the soup to the bowl |
| `makePot(film.TEX.steel)` | `userData.stir(t)` |
| `makeSpoon()`, `makeLadle()` | handle along +x |
| `makeTube(points, r)` | clear tube; `makeVessel` for coloured |
| `contactShadow(scene, x, y, z, r)` | soft dark dot under anything standing on a surface |
| SDFs for the solver | `roundSDF(obj, r, h)`, `boxSDF(x0,x1,y0,y1,z0,z1)`, `cylSDF(cx,cz,r,y0,y1)`, `capsuleSDF(a,b,r)`, `sdMin(...)`, `bowlSDF(bowl)`, `spoonSDF(spoon)` |

## Anatomy and cross-sections (`anatomy.js`)

Put these at a station: `const S = film.station(0); model.position.copy(S); scene.add(model);
film.subject('joint', { c: [S.x, S.y, S.z], r: 0.3 });`

| call | what it is | controls (`model.userData`) |
|---|---|---|
| `makeSkinBlock({ w, h, d })` | block of skin: surface, epidermis, dermis with vessels and nerves, fat | `setReveal(0..1)` lifts the front slab off to show the layers; `top` (y of the surface), `back` (group for hairs) |
| `makeHair(len)` | a hair to stand on the skin | - |
| `makeJoint({ r, len })` | two bone ends with cartilage in a clear capsule of fluid (knuckle, knee, any hinge). Frame it with subject `r` about 0.2: the shafts are meant to run out of frame | `set({ gap: 0..1 pulled apart, bend: radians, bubble: 0..1 gas bubble grows, burst: 0..1 it collapses })` |
| `makeBone({ len, r, cut: true })` | long bone; `cut` shows marrow | - |
| `makeMuscle({ len, r })` | fibre bundle with tendon ends | `setFlex(0..1)` |
| `makeBlob({ r, color, lumps, relief })` | generic organ / gland / tumour-like lump | - |
| `makeVessel(points, r, color)` | tube along points (artery, vein, nerve, gut) | set `.material = membrane(color, 0.45)` to see inside |
| `makeFlow(vessel, { count, r, color })` | cells or drops moving through a vessel | `setFlow(t, speed, amount 0..1)` |
| `makeStomachCutaway()` | stomach window on the belly: `man.torso.add(s); s.position.set(0, 0.40, 0.182)` | `setFill(0..1, t)` |
| `makeArrow(len, color)` | flat white pointer | - |

Materials: `wet(color)`, `matte(color)`, `membrane(color, opacity)`; surface detail `reliefTex('folds' | 'pebble' | 'fibre' | 'pores')`.
Colours: `TISSUE.skin, dermis, fat, muscle, bone, cartilage, organ, artery, vein, nerve`.

## Something that is not bundled

Build it from three.js primitives in `film.js` with the materials above: spheres, capsules, `LatheGeometry` for anything
round, `TubeGeometry` along a curve, `lumpGeo(r, lumps, seed)` for organic lumps. Keep it simple and clean; the lighting
and grade make simple shapes look finished. Give every mesh `castShadow = receiveShadow = true` (the `add(geo, mat, parent)`
helper in props.js does that). Never load models or images from the internet without asking the user.

## Showing the inside of the body

Three ways, all used in this style:
1. **Window on the body**: attach a cutaway to the torso (`makeStomachCutaway`) and pop it in with `backOut`.
2. **Station**: `flip` to a big clean model of the part at `film.station(i)`.
3. **Macro on the real body, then station**: `macroPush` on `knuckle(man, 0, 2)`, then `flip` to `makeJoint`.
