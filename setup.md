# Setup and troubleshooting

## What gets installed

| thing | why | size |
|---|---|---|
| Node.js 20+ | runs the renderer | - |
| ffmpeg | encodes the video, measures loudness | - |
| Python 3.9+ | runs the voice script | - |
| `npm install` | three.js 0.185, puppeteer 25, the Fredoka caption font | about 60 MB |
| `npm run setup` | edge-tts in `.venv/` (project-local, nothing global) and Chrome for rendering | about 170 MB, cached for later projects |

Mac: `brew install node ffmpeg python`. Windows: `winget install OpenJS.NodeJS.LTS Gyan.FFmpeg Python.Python.3.12`
(one at a time if winget complains), then open a new terminal. Linux: `sudo apt install nodejs npm ffmpeg python3 python3-venv`.

`npm run doctor` checks everything again at any time and prints the fix for whatever is missing.

## Voices

Free voices come from edge-tts (needs internet while `npm run voice` runs). Set `"voice"` in story.json.
List them all: `.venv/bin/python -m edge_tts --list-voices` (Windows: `.venv\Scripts\python -m edge_tts --list-voices`).
Speed: `"rate": "+8%"` or `"-5%"`. Gap between lines: `"gap": 0.18` (seconds).

Own recording (the normal path, e.g. an ElevenLabs export): `npm run split -- sound/voiceover.mp3` cuts one file into
`sound/own/line1.wav`, `line2.wav`, ... at the pauses between sentences, then `npm run voice`. You can also save one file
per line there yourself (mp3, wav or m4a).
Word times are then spread across each line by word length, so captions are close but not exact.

Numbers and symbols: write them as words in the text ("ten percent") so every caption word gets an exact time.

## Problems

| symptom | cause and fix |
|---|---|
| `npm run setup` says MISSING | run the fix printed under that line, then `npm run setup` again |
| `externally-managed-environment` from pip | do not pip install by hand; `npm run setup` makes its own `.venv` |
| voice step fails with a network error | edge-tts needs internet; try again. Cached lines are not re-downloaded |
| `split` finds too few pauses | the take has no gaps between sentences: merge short lines in story.json, or ask for a take with the line breaks kept |
| Chrome will not start on Windows/Linux | set `CHROME_PATH` to an installed Chrome, or run `npx puppeteer browsers install chrome` |
| stills are black, or a model is black | a material produced an invalid number, usually a mesh with zero-length normals or a shader dividing by zero. Remove models one at a time to find it |
| one white or dark flash frame | same cause, at one moment. Render that time as a still, find the object, fix its material or keep it out of that frame |
| everything is grey fog | the model is further than 7.5 m from the camera, or `r` of the subject is far too big |
| `unknown move` / `every shot needs "on"` | story.json: use a move from references/camera.md and a subject you defined with `film.subject` |
| `timeline.json does not match story.json` | the lines changed: `npm run voice` again |
| render is very slow | close other apps; lower `--jobs` to 2 on 8 GB machines; previews at `--s=0.4`; fewer men on screen |
| a man's hand is twisted | the wrist target is out of reach or turned too far. Move the object closer to him (within about 0.45 m of the shoulder) or change the hand rotation `r` a little |

## Speed

`npm run bench` renders a few frames and prints seconds per frame at preview and final quality, plus the estimate for
the whole film. Say that estimate to the user before starting a preview or final render.
Preview = half size, 4 sub-frames. Final = full size, 16 sub-frames, about 5-7x slower per frame.
