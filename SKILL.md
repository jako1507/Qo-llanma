---
name: zack-d-films-style
description: 'Makes viral 9:16 3D explainer Shorts, Reels and TikToks in the style of Zack D. Films, inside Claude. Pitches 10 viral Zack D-style ideas ("How Stitches Work", "Could Ancient Armor Stop Bullets?"), writes a high-retention voiceover script, then turns the user''s ElevenLabs voiceover into a finished MP4 (blue backdrop, macro close-ups, one moving camera, realistic men and hands, body cutaways, word-by-word captions). Use when the user wants a Zack D style video, a 3D what-if Short, a 3D body explainer, or types /zack-d-films-style.'
---

# "Zack D Films" Style (3D explainer Shorts)

You build the whole video yourself: a three.js scene rendered frame by frame in a hidden Chrome, the user's own
voiceover, synced captions, and an MP4 at 1080x1920, 30 fps. The user never opens Blender or an editor.

It runs inside Claude wherever you have a shell: Claude's own workspace in the Claude app, or Claude Code on the user's
Mac or PC. Do not tell the user it needs another app.

The look is fixed and already in the kit. Your job: pitch ideas, write the script, take the voiceover, write
`story.json`, build `film.js` from bundled models, pass the gates, render. Do not restyle. Do not invent a different pipeline.

## The conversation (follow this order exactly)

### Turn 1 - two choice questions (ask nothing else, write nothing before them)

As soon as the skill starts (even if the user only says "start" or sends the skill), call **AskUserQuestion** with
these two questions together (both single choice). Do not write ideas or anything else before this call: text written
before a tool call may never reach the user.

1. Header `Start`, question "How do you want to start?", options exactly:
   - `Need ideas + script` - "I'll offer 10 original story ideas, then write the script for the one you pick."
   - `I have a script` - "I'll tighten it for timing and give recording tips so you can record the voiceover."
   - `Voiceover ready` - "Upload the audio (plus the script text if you have it) and I'll build the full video."
2. Header `Length`, question "How long should the short be?", options exactly:
   - `20-30 seconds (Recommended)` - "About 75-110 words of narration."
   - `45-60 seconds` - "About 170-220 words, more shots and a longer render."
   The form's own type-your-answer box is the "Something else" choice: if the user types a length, use it
   (about 3.7 words per second of narration).

If AskUserQuestion is not available, ask the same two questions as numbered choices in text and wait.

### Turn 2 - follow the answer

- **Need ideas + script**: right after the answers, with no other tool call after it, write the **10 ideas in full** as
  your reply (rules below), and end with "Which one do you want? Reply with its number." Never ask for a number
  without the 10 ideas written out in the same message. If you must call a tool after writing them, send the ideas
  with SendUserMessage instead so they are shown word for word.
- **I have a script**: ask them to paste it (skip if they already did). Tighten it to the chosen length with the same
  rules, keep their story and their best lines, and send it the same way as below.
- **Voiceover ready**: ask them to upload the audio file and paste the script text. Then go to "Build the video".

### The 10 ideas (Zack D Films style)

Short, curious, everyday-science titles exactly like Zack D Films: how something works, why something looks or
behaves strangely, how big or long something really is, could X survive or stop Y, what happens inside your body
when... The shape of the titles, for style only (never reuse these): "How Stitches Work", "How Splinters Get
Unstuck", "The Reason The McFlurry Spoon Looks Weird 😮", "How Long Are Your Blood Vessels? 🤔", "Could Ancient Armor
Stop Bullets? 🤔".

- Numbered 1-10, each a title of 2-8 words in Title Case, about half ending with one emoji (😮, 🤔, 😳, 😬 or 🤯),
  then one short line on the surprising answer the viewer waits for. Format: `**1. How Stitches Work**` then
  `The hook: …`
- Mix the patterns: "How X Works", "How X …", "Why X …", "The Reason X …", "What Happens When …", "How Long / Big /
  Many …?", "Could X …?". No more than three of one pattern.
- Built for the longest average view duration: an everyday thing everyone has seen or felt (body, food, injuries,
  objects, sleep, hygiene, "what would happen to you"), a hidden mechanism the viewer has never seen, and an answer
  that only lands at the end. Slightly gross or "ouch" topics (splinters, stitches, blisters, hiccups) work very well.
- Filmable with the kit: men, hands, everyday objects, body cutaways and cross-sections (references/models.md), plus
  simple shapes. Avoid ideas whose main subject is an animal, a crowd, a city or a vehicle.
- Original. Never reuse a real Zack D Films title or script.

### The voiceover script

Write it for the picked idea and the chosen length (count the words). Rules:

- **Line 1, the hook (first 2 seconds)**: drop straight into the moment, Zack D style: "This is what happens when…",
  "This is how…", "If you've ever…", "This man just…", or a short shocking fact. No greeting, no title, no "did you know".
- **Line 2**: the person and the problem ("This man has a deep cut, so the doctor…").
- **Middle**: show the hidden mechanism step by step, each sentence one new visible thing happening (inside the skin,
  the joint, the object). Keep an open loop running ("but here's the weird part", "and that's when…") at most twice.
  No filler, no lists, no explaining the obvious.
- **End**: the surprising answer or a dark-funny payoff in the last two lines, and a last line short enough to loop
  back into the first line on rewatch. No "subscribe", "follow" or "comment".
- One sentence = one shot: 5-14 words each, simple spoken words, numbers written as words, no symbols, no brackets,
  no stage directions.
- Original wording; facts must be correct, since these are real science and body topics.

Send it like this, so the user can copy it in one click:

1. One line: the idea's title, the word count and the expected length.
2. The script **alone** in a fenced code block (```` ```text ````), one sentence per line, nothing else inside the block.
3. ElevenLabs recording tips, short: a deep, calm male narrator voice; Stability about 40-50%, Similarity about 75%,
   Style 0-15%, Speed about 1.05-1.15 for the fast Zack D pace; generate the whole script in one take with the line
   breaks kept (they give the short pauses the video needs to cut on); respell any mispronounced word in the text;
   download as MP3.
4. End with: "When your voiceover is ready, upload it here (MP3, WAV or M4A) and I'll build the full video."

If they ask for changes, send the whole new script again in a code block.

### Build the video (after the voiceover is uploaded)

Say in one line what you are doing and roughly how long it will take, then do Steps A-E without further questions
unless something is genuinely missing. The script lines in `story.json` must be the exact words recorded. If the user
has no script text, ask them to paste it; if they cannot, try a local speech-to-text (for example `pip install
faster-whisper`) and show them the transcript to confirm.

### New character look for every video (right after the voiceover arrives)

The two bundled 3D men (A and B) are the only people the kit can animate, so every video uses one or both of them,
but each video gets **its own look**. Before building, pick a fresh one that fits the story and is different from the
plain defaults (A white shirt, B grey shirt):

- which man plays the lead (`'A'` lighter skin, `'B'` darker skin), and a second man only if the story needs one;
- a plain shirt colour (`shirt: '#b8322a'`) and a hair colour for the short crop (`hair: '#d8b46a'`), both set in
  `loadMan(film, 'A', { shirt, hair })` in `film.js`.

Tell the user the look in one line (for example "This video's character: Man A, red T-shirt, blond hair"), send the
first character still from `npm run stills` as soon as it exists, and carry on building. Change it only if they ask.
If the user uploads an image of a character, say plainly that the kit cannot turn a picture into a moving 3D man, and
match their image as closely as it can with the man, shirt colour and hair colour instead.

## Step A - Setup (first time in this place)

Needs: Node 20+, ffmpeg, Python 3.9+ and a Chrome.

**In Claude's own workspace (Linux, the Claude app):** these are usually already there. Check with
`which node ffmpeg python3 google-chrome chromium`. Make the project inside the working directory and skip the Chrome
download (it is blocked there and not needed):

```
mkdir -p films/<short-name> && cp -R <this skill folder>/kit/. films/<short-name>/ && cd films/<short-name>
PUPPETEER_SKIP_DOWNLOAD=1 npm install
```

Shell variables do not persist between commands, so start every render command with
`CHROME_PATH=$(which google-chrome || which chromium)`. Rendering there is software-only: use the `cloud` quality
(Step E) and measure with `npm run bench` first.

**In Claude Code on a Mac or PC:** install only what is missing (ask first):

| | Mac (Terminal) | Windows (PowerShell) |
|---|---|---|
| Node | `brew install node` | `winget install OpenJS.NodeJS.LTS` |
| ffmpeg | `brew install ffmpeg` | `winget install Gyan.FFmpeg` |
| Python | `brew install python` | `winget install Python.Python.3.12` |

```
mkdir -p ~/Videos/body-explainer/<short-name>            # Windows: mkdir $HOME\Videos\body-explainer\<short-name>
cp -R <this skill folder>/kit/. ~/Videos/body-explainer/<short-name>/     # Windows: Copy-Item -Recurse <skill>\kit\* <project>
cd ~/Videos/body-explainer/<short-name>
npm install          # three.js + puppeteer + the caption font
npm run setup        # render browser (about 170 MB, once), then checks everything
```

Never work inside the skill folder itself. Problems: references/setup.md.

## Step B - Put the voiceover in

1. Write `story.json` first (Step C): one line per script sentence, exact words.
2. Copy the upload into the project as `sound/voiceover.<ext>`, then cut it into one file per line:
   `npm run split -- sound/voiceover.mp3`. It prints where each line starts and ends. Check that longer lines got
   longer pieces; if it says there are too few pauses, merge short neighbouring lines in `story.json` and run it again.
3. `npm run voice` - uses `sound/own/`, measures each line, writes `timeline.json` (the clock for everything), captions
   (3 words at most) and `sound/mix.wav` at -14 LUFS. Tell the user the real length it prints.

## Step C - The words and the camera: `story.json`

One narration line = one camera move aimed at one named subject. Split the user's words into lines at natural sentence
breaks (do not change the words). For each line pick the subject the words are about and a move:

| move | use it when the line... |
|---|---|
| `macroPush` | opens the video: start inside a small detail and creep closer |
| `pullBack` | goes from a detail out to the whole person or thing |
| `pushIn` | arrives at a new subject and keeps closing in |
| `slowPush` | stays on the same subject (a held shot that still moves) |
| `orbit` | shows a shape from all sides |
| `whip` | jumps fast to something nearby (blurred swing, 0.28 s) |
| `flip` | goes somewhere else entirely, such as inside the body (card flip to a cross-section) |
| `reveal` | opens a cross-section: level with the cut face, then up and round |
| `follow` | tracks something that moves |
| `topDown` / `lowAngle` | looks down on a table or open body part / looks up |

Rules: the first line is a close shot. Use `flip` every time the film changes place (set to station, station to set,
station to another station) and `whip`/`pushIn`/`slowPush`/`orbit` between things in the same place. Apart from `flip`,
do not use the same move three lines running. One long line can hold two shots (`"shots": [...]`). Details, per-line overrides and two shots in one line: references/camera.md.

```json
{ "title": "…", "captions": true, "sfx": true,
  "lines": [ { "text": "exact words", "move": "macroPush", "on": "knuckle" },
             { "text": "exact words", "move": "flip", "on": "joint", "sfx": [{ "type": "crack", "word": "pop" }] } ] }
```

Sound effects only on things you can see happen (references/gates.md). No music by default.
If the user ever wants a free computer voice instead of their own, delete `sound/own/`, set `"voice"` (default
`en-US-AndrewNeural`) and run `npm run voice` (needs internet access to the voice service).

## Step D - The picture: `film.js`

Read `film.js` in the kit first: it is a complete worked example (a man drinks a glass of water, cutaway, cross-section)
and the shape to copy. Look at `references/models.jpg` to see every bundled model. Then rewrite `film.js`:

1. **Build** the set from bundled models only - references/models.md lists all of them with their controls:
   men A and B (sit, stand, walk, look, any hand pose), hands that grip (`gripRound`, `gripFlat`, `gripTool`, `carry`),
   table, chair, glass, mug, plate, bowl, soup, pot, spoon, and anatomy: skin block, joint with gas bubble, bone,
   cut bone, muscle, organ blob, vessel with flowing cells, stomach cutaway, tubes, arrows.
   Needed something else? Build it from simple three.js shapes with the kit's materials (`wet`, `matte`, `membrane`).
2. **Name the subjects** in `story.json`: `film.subject('joint', { c: [x, y, z], r: halfWidth })`.
3. **Write `film.act = (t) => { … }`**: pose everything for time `t`, timed off the narration with `film.line(i)`,
   `film.at(i, 0..1)`, `film.k(i, t, a, b)` and `film.word('pop')`. A pure function of `t`: no state, no `Math.random`.

Something visible must change during every line (a hand closes, a level drops, a bubble grows, cells flow, the man
looks or moves): a model that only sits there while the camera drifts reads as a dead shot. A film with no hand touching
anything simply registers no contacts, and pencheck says so.

Body-interior things live at stations far from the set: `film.station(0)`, `film.station(1)`... and are reached with `flip`.
When a hand touches or holds anything, solve the grip with the contact solver and register it with `film.contact(...)`
so the gate can measure it. Never hand-place fingers on an object.

Men only on screen (the two bundled men). Nothing copied from anyone's videos: no logos, watermarks or footage.
Do not change `engine.js`, `cam.js` or the LOOK values (backdrop, lights, lens, grade, captions). They are the style.
references/style.md lists them so you can answer questions and match extra props to the look.

## Step E - Gates, then render. Tell the user the time before every long render.

Run in this order. Do not skip one, and do not render the video before the stills are right.

1. `npm run stills` - one still per shot into `stills/` (replaces the folder; `node render.mjs --stills=3.2,7.5 --s=0.5 --n=8` adds single times). **Open and look at every image.** Check: subject in frame and
   sharp, nothing cut off, nothing floating or inside something else, hands look like hands, caption readable, blue backdrop.
   Fix and repeat until every still is right.
2. `npm run sheet` - `out/sheet.jpg`, 12 frames across the film. **Look at it.** It should read as one continuous film.
3. `npm run pencheck` - must print `PENCHECK PASS` (fingers touch, never inside the object, never floating off it).
4. `npm run bench` - times this film here and prints the estimates. **Tell the user the estimate, then render.**
5. Render:
   - **Claude's own workspace:** skip the preview and run `npm run cloud` (720x1280 render, 2 sub-frames, upscaled to
     1080x1920 into `out/final.mp4`; measured about 0.85 s per frame, so about 13 min for 30 s and 26 min for 60 s).
     Run it in the background with a long timeout and keep checking its output until it finishes: never end your
     reply while it runs, or it is stopped.
   - **Claude Code on a Mac or PC:** `npm run preview`, `npm run check`, show `out/preview.mp4` and ask for changes or a
     yes, then `npm run final` (say the estimate first).
6. `npm run check` - every gate must say PASS: frame count and length match the voice, 30 fps, 9:16, sound present,
   loudness -14 LUFS (±1), no flash frames, no shader errors, pencheck, sheet.
7. Deliver `out/final.mp4`: in Claude's workspace send the file to the user; in Claude Code give its path.
   Never post or upload it anywhere.

Measured times:

| | MacBook Air M4 (Claude Code) | Claude's own workspace |
|---|---|---|
| first setup | 3-6 min (downloads) | about 1 min |
| voice + stills + sheet + pencheck | about 2 min | about 2 min |
| 30 s video | preview 30-60 s, final 2.5-5 min | `cloud` about 13 min |

Two men on screen: about 1.5x. Always trust `npm run bench` over this table.

## When something is wrong

- A gate fails: read its line, fix the cause, run it again. references/gates.md explains each one.
- Black or white picture, a flash, a missing model, `npm` errors, voice errors: references/setup.md.
- The user wants a change after seeing the video: edit `story.json` (move, subject) or `film.js`; if the words change,
  they need a new voiceover (send the new script in a code block), then Step B again, stills for the changed shots,
  and render again.

## Files

- `kit/` - the film kit you copy: `engine.js` (look), `cam.js` (moves), `cast.js` (men, hands, grips), `props.js`,
  `anatomy.js`, `voice.py`, `tools/split_voice.py` (cuts one voiceover into lines), `render.mjs`, `check.mjs`,
  `film.js` + `story.json` (worked example), `examples/gallery.js`.
- `references/camera.md`, `models.md`, `style.md`, `gates.md`, `setup.md`, `models.jpg`.
- `CREDITS.md` (licences), `TESTS.md` (how this skill was tested), `INSTALL.txt`.
