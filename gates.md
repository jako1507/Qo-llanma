# Quality gates

Run every one, every time, in this order. A gate that fails is a real problem in the video: fix the cause, not the gate.

| # | command | pass means | if it fails |
|---|---|---|---|
| 1 | `npm run stills` | you opened every `stills/*.jpg` and each shot is right | fix `film.js` / `story.json`, run again |
| 2 | `npm run sheet` | you opened `out/sheet.jpg`; 12 frames read as one film | same |
| 3 | `npm run pencheck` | `PENCHECK PASS` | see below |
| 4 | `npm run bench` | you told the user the time estimate | - |
| 5 | `npm run preview` then `npm run check` | `ALL GATES PASS` | see the failing row |
| 6 | `npm run final` then `npm run check` | `ALL GATES PASS` on the 1080x1920 file | same |

Re-render single frames while fixing: `node render.mjs --stills=3.2,7.5 --s=0.5 --n=8` (times in seconds).
Render part of the film: `node render.mjs --video --quality=preview --from=4 --to=8 --out=out/part.mp4`.

## What to look for in the stills

- The named subject is in frame, sharp, and not cut off by the edge or hidden by something in front.
- Nothing floats, nothing sinks into a table, no body part passes through another.
- Hands: fingers wrapped on the object, thumb on the other side, wrist at a natural angle.
- Faces: eyes look at what the man is doing; mouth closed unless he eats or drinks.
- The backdrop is the blue gradient everywhere (a grey or black area means a model is far too big or the camera is inside it).
- The caption is fully inside the frame and does not sit on top of the subject.
- Station shots: the model fills about 60-90% of the width.

## pencheck (hands on objects)

For every `film.contact(...)` it samples the hand's skin points against the object's signed-distance function across
the whole film. Limits: no point deeper than 1.0 mm inside the object; while `hold` is true the nearest finger point is
within 4.0 mm of the surface. Output is in `out/pencheck.txt`.

- `hand goes INSIDE the object`: the hand moved after the grip was solved, or the object's SDF is not the shape you see.
  Solve the grip at the pose where it is used (pose the man first, then `gripRound`/`gripFlat`/`gripTool`), and move the
  hand with `carry(...)` + `hold.update()` so the object follows the wrist.
- `hand is NOT touching while it should hold`: `hold` covers a time when the hand has already let go. Narrow the range.
- No contacts registered: fine only if no hand touches anything.

## check (the rendered file)

| row | meaning |
|---|---|
| voice + timeline | `timeline.json` exists; otherwise the film ran on estimated timing with no sound: `npm run voice` |
| frame count | frames = film length x 30 (±1) |
| frame rate / shape | 30/1 and 9:16 |
| sound length | audio and picture end together |
| loudness / peak | -14 LUFS ±1, peak under -1 dBFS (voice.py normalises; if this fails, run `npm run voice` again) |
| no flash frames | no single frame much brighter or darker than both neighbours. Render that time as a still and look |
| no dead air | warning if the sound is silent for more than 1 s |
| shader / page errors | nothing in `out/render.log`. A shader error means a material is broken: read the first line |
| hand contact | pencheck passed |
| contact sheet | exists |

## Sound effects rule

Only on something the viewer can see happen at that moment: `clink` (object set down), `pour`, `crack`, `thud`, `tick`,
`chime`, `whoosh` (added automatically on whip and flip). Place with `"word": "pop"` (the spoken word) or `"at": 0..1`
(point inside the line). No decorative sounds, no background bed, no music unless the user asks and supplies it.
