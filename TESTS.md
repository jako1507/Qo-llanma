# How this skill was tested (Dec 4 2026)

Method: a fresh agent (Claude Sonnet) was given only this folder's path, a new topic and a short plain narration, and
told to follow SKILL.md to a preview render without touching the skill. Its stills and contact sheet were then reviewed,
the skill was fixed, and a second fresh agent ran a different topic. Machine: MacBook Air M4, 16 GB, downloads cached.

## Test 1 - "what happens when you crack your knuckles" (5 lines, 21.2 s, 636 frames)

Result: preview rendered first try, `ALL GATES PASS` (loudness -14.5 LUFS, no flash frames, no shader errors).
Film: macro on the knuckle, flip to the joint model, gap opens, gas bubble forms and bursts with a crack on the word "pop".
Times: voice 10 s, stills 1.5 s, sheet 1.2 s, pencheck 1 s, preview 10 s.

Problems found and fixed:
- `npm run bench` over-estimated the preview 4x (said 40 s, took 10 s) -> estimate formula corrected.
- Re-rendering single stills wiped the stills folder -> explicit times now add files instead.
- Hand rotation was undocumented (hands came out as a "stop" gesture) -> rotation guide and simple-hand advice in models.md.
- Joint gap was hard to see -> gap range widened; framing advice added.
- A 5 s end shot with nothing changing -> "something visible must change in every line" added to SKILL.md.
- Not said that a film with no hand contact needs no `film.contact` -> added.

## Test 2 - "what happens in your arm when you lift a mug" (5 lines, 17.7 s, 530 frames)

Result: preview rendered, `ALL GATES PASS`; the man grips the mug with the contact solver, lifts and puts it down.
pencheck: mug deepest -0.72 mm, widest gap while holding 0.08 mm; table 0.59 mm.
Times: voice 10.5 s, stills 2 s, pencheck 4.6 s, bench said 15 s for the preview, real 16-18 s.

Problems found and fixed:
- First pencheck failed (fingers 1.9 mm inside the mug) until the agent raised the solver clearance -> default clearance
  raised (mug now passes at -0.44 mm with no option; the example glass at +1.3 mm), option documented.
- `carry` keeps the object on the wrist for the whole film, undocumented -> documented with the grasp recipe and cup tilt.
- The "same move three lines running" rule clashed with repeated flips -> rule rewritten.
- npm's puppeteer install-script warning looked like an error -> noted as harmless.

Still imperfect (honest notes):
- Station models an agent assembles itself (muscle onto bone, an elbow hinge) are simple; parts may not join neatly.
- Fingers are slightly fanned in extreme macro. One hand acting on the other hand has no ready recipe.
- First-setup time (3-6 min) is an estimate: both tests ran with npm and Chrome downloads already cached. Not tested on Windows.

## Example film in the kit - "what happens when you drink a glass of water" (16 s, 479 frames)

All gates pass. Preview 12 s. Final 1080x1920 70 s (0.15 s per frame with 3 parallel jobs).

## Inside Claude's own workspace (Dec 12 2026)

The example film was rendered in the Claude app's Linux workspace (2 cores, software graphics, the preinstalled
Chrome via `CHROME_PATH`, `PUPPETEER_SKIP_DOWNLOAD=1 npm install`). Stills were correct. `npm run bench` gave 1.6 s per
frame for preview and 15 s per frame for final quality, so the `cloud` quality was added: 720x1280 with 2 sub-frames
(about 0.85 s per frame), upscaled to 1080x1920 on join. `tools/split_voice.py` was tested on a test take with pauses
inside lines as well as between them, and cut at the right gaps.
