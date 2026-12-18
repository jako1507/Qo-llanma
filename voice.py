#!/usr/bin/env python3
"""Voice, word timings, captions, sound effects and the final mix for story.json. The voice sets the clock for the whole film.

  npm run voice        (runs this file with the project's own Python in .venv, where edge-tts is installed)

Needs: Python 3.9+, ffmpeg, and the free edge-tts package (npm run setup installs it). Internet is needed for the voice only.
Writes: sound/line1.mp3 ..., sound/voice.wav, sound/sfx.wav, sound/mix.wav (about -14 LUFS, peak under -1.5 dB) and timeline.json
(start/end of every line and every word, and the caption phrases). Run it again whenever the words in story.json change.

story.json:  "voice": an edge-tts voice name      "rate": "+0%" (speaking speed)      "gap": 0.18 (pause between lines, seconds)
             "sfx": true/false                    per line: "sfx": [{ "type": "clink", "at": 0.5 }]  or  { "type": "pour", "word": "water" }
             sound types: whoosh, clink, pour, chime, tick, thud, crack.   No music is added.
Own voice instead of edge-tts: put one recording per line in sound/own/line1.mp3, line2.mp3 ... (word timings are then spread evenly, so less exact).
"""
import asyncio, json, math, os, random, re, subprocess, sys, wave
from array import array

HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
SR = 48000; FPS = 30
story = json.load(open('story.json', encoding='utf-8'))
VOICE = story.get('voice', 'en-US-AndrewNeural'); RATE = story.get('rate', '+0%'); GAP = float(story.get('gap', 0.18))
os.makedirs('sound', exist_ok=True)

def die(msg):
    print('\nERROR: ' + msg + '\n'); sys.exit(1)

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0: die('command failed: ' + ' '.join(cmd[:4]) + ' ...\n' + r.stderr[-600:])
    return r

try: subprocess.run(['ffmpeg', '-version'], capture_output=True)
except FileNotFoundError: die('ffmpeg was not found. Mac: brew install ffmpeg   Windows: winget install Gyan.FFmpeg (then open a new terminal).')

norm = lambda s: re.sub(r"[^0-9a-z\u00c0-\uffff]", '', s.lower())

async def tts(text, path):
    import edge_tts
    try: com = edge_tts.Communicate(text, VOICE, rate=RATE, boundary='WordBoundary')
    except TypeError: com = edge_tts.Communicate(text, VOICE, rate=RATE)
    toks = []
    with open(path, 'wb') as f:
        async for ch in com.stream():
            if ch['type'] == 'audio': f.write(ch['data'])
            elif ch['type'] == 'WordBoundary': toks.append((ch['text'], ch['offset'] / 1e7, (ch['offset'] + ch['duration']) / 1e7))
    return toks

def read_wav(path):
    w = wave.open(path, 'rb'); a = array('h'); a.frombytes(w.readframes(w.getnframes())); w.close(); return a

def write_wav(path, a):
    w = wave.open(path, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(a.tobytes()); w.close()

def speech_bounds(a, thr=260):
    B = 480; n = len(a) // B; first = last = None
    for i in range(n):
        blk = a[i * B:(i + 1) * B]
        if max(max(blk), -min(blk)) > thr:
            if first is None: first = i
            last = i
    if first is None: return 0, len(a)
    return max(0, first * B - int(0.02 * SR)), min(len(a), (last + 1) * B + int(0.06 * SR))

def align(words, toks, d):
    """script words -> (start, end) from the TTS word boundaries; falls back to spreading by length"""
    out = []; k = 0; ok = bool(toks)
    for w in words:
        if not ok: break
        target = norm(w); acc = ''; s = e = None
        if not target: out.append(None); continue
        while k < len(toks) and len(acc) < len(target):
            acc += norm(toks[k][0]); s = toks[k][1] if s is None else s; e = toks[k][2]; k += 1
        if acc != target: ok = False; break
        out.append((s, e))
    if ok:
        for i, v in enumerate(out):   # words that are only punctuation take the time of their neighbour
            if v is None: out[i] = out[i - 1] if i else (0.0, 0.05)
        return out, True
    tot = sum(len(w) + 1 for w in words); t = 0.0; out = []
    for w in words: dt = d * (len(w) + 1) / tot; out.append((t, t + dt * 0.92)); t += dt
    return out, False

# ---------- 1. voice: one take per line
have_own = all(any(os.path.exists(f'sound/own/line{i + 1}.{e}') for e in ('mp3', 'wav', 'm4a')) for i in range(len(story['lines'])))
if not have_own:
    try: import edge_tts  # noqa
    except ImportError: die('the free voice package (edge-tts) is missing. Run:  npm run setup   and then:  npm run voice')
voice = array('h'); words_out = []; lines_out = []; t = 0.0; exact = True
for i, L in enumerate(story['lines']):
    text = L['text'].strip(); words = text.split(); mp3 = f'sound/line{i + 1}.mp3'; meta = f'sound/line{i + 1}.json'; wav = f'sound/line{i + 1}.wav'; toks = []
    if have_own:
        mp3 = next(f'sound/own/line{i + 1}.{e}' for e in ('mp3', 'wav', 'm4a') if os.path.exists(f'sound/own/line{i + 1}.{e}'))
    else:
        key = {'text': text, 'voice': VOICE, 'rate': RATE}
        cached = os.path.exists(mp3) and os.path.exists(meta) and json.load(open(meta, encoding='utf-8')).get('key') == key
        if cached: toks = json.load(open(meta, encoding='utf-8'))['toks']
        else:
            for attempt in range(3):
                try: toks = asyncio.run(tts(text, mp3)); break
                except Exception as ex:
                    if attempt == 2: die(f'edge-tts could not make the voice for line {i + 1}: {ex}\nCheck the internet connection and the voice name ("{VOICE}"). List voices with: edge-tts --list-voices')
            json.dump({'key': key, 'toks': toks}, open(meta, 'w', encoding='utf-8'))
    run(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-ar', str(SR), '-ac', '1', '-c:a', 'pcm_s16le', wav])
    a = read_wav(wav); i0, i1 = speech_bounds(a); piece = a[i0:i1]; lead = i0 / SR; d = len(piece) / SR
    f = int(0.008 * SR)
    for j in range(f): piece[j] = int(piece[j] * j / f); piece[-1 - j] = int(piece[-1 - j] * j / f)
    at = t; pad = int(round(at * SR)) - len(voice)
    if pad > 0: voice.extend([0] * pad)
    voice.extend(piece)
    al, ok = align(words, [(x, s - lead, e - lead) for x, s, e in toks], d); exact = exact and ok
    for w, (s, e) in zip(words, al): words_out.append([w, round(at + max(0, s), 3), round(at + min(d, max(e, s + 0.04)), 3), i])
    lines_out.append({'i': i, 't0': round(at, 3), 'speechEnd': round(at + d, 3)})
    print(f'  line {i + 1}: {at:6.2f} -> {at + d:6.2f} s  ({len(words)} words{"" if ok else ", word times estimated"})  {text[:60]}')
    t = at + d + GAP
total = math.ceil((lines_out[-1]['speechEnd'] + 0.5) * FPS) / FPS
for i, L in enumerate(lines_out): L['t1'] = lines_out[i + 1]['t0'] if i + 1 < len(lines_out) else round(total, 4)
N = int(round(total * SR)); voice.extend([0] * max(0, N - len(voice))); voice = voice[:N]; write_wav('sound/voice.wav', voice)

# ---------- 2. captions: short phrases (up to 3 words), each appears on its first spoken word
caps = []; cur = []
for k, w in enumerate(words_out):
    cur.append(w); nxt = words_out[k + 1] if k + 1 < len(words_out) else None
    if re.search(r'[,.!?;:]$', w[0]) or len(cur) == 3 or nxt is None or (len(cur) == 2 and len(' '.join(x[0] for x in cur)) > 13) or (nxt and nxt[1] - w[2] > 0.35):
        caps.append([re.sub(r'[,.;:]+$', '', ' '.join(x[0] for x in cur)), round(max(0, cur[0][1] - 0.03), 3), 0]); cur = []
for k, c in enumerate(caps): c[2] = caps[k + 1][1] if k + 1 < len(caps) else round(total + 1, 3)

# ---------- 3. sound effects, synthesised here (no downloads). Each one must sit on something you can see.
rnd = random.Random(7)
def band_noise(n, lo, hi):
    a1 = math.exp(-2 * math.pi * hi / SR); a2 = math.exp(-2 * math.pi * lo / SR); y1 = y2 = y3 = 0.0; out = [0.0] * n
    for i in range(n):
        x = rnd.gauss(0, 1); y1 = (1 - a1) * x + a1 * y1; y2 = (1 - a1) * y1 + a1 * y2; y3 = (1 - a2) * y2 + a2 * y3; out[i] = y2 - y3
    return out
def normed(x):
    m = max(1e-9, max(abs(v) for v in x)); return [v / m for v in x]
def whoosh(dur=0.7):
    n = int(dur * SR); x = band_noise(n, 500, 5000); return normed([x[i] * math.sin(math.pi * i / n) ** 2.2 for i in range(n)])
def clink(f0=3100):
    n = int(0.3 * SR); return normed([min(1, i / SR / 0.004) * sum(math.sin(2 * math.pi * f0 * r * i / SR) * math.exp(-i / SR * dk) for r, dk in ((1, 28), (2.31, 40), (3.6, 60))) for i in range(n)])
def pour(dur=1.0):
    n = int(dur * SR); x = band_noise(n, 700, 6000); return normed([x[i] * (0.6 + 0.4 * math.sin(2 * math.pi * (9 + 5 * math.sin(i / SR * 7)) * i / SR)) * math.sin(math.pi * i / n) ** 0.8 for i in range(n)])
def chime():
    n = int(1.1 * SR); return normed([min(1, i / SR / 0.03) * sum(math.sin(2 * math.pi * f * i / SR) * math.exp(-i / SR * 4.5) for f in (1318.5, 1976, 2637)) for i in range(n)])
def tick():
    n = int(0.06 * SR); x = band_noise(n, 1800, 7000); return normed([x[i] * math.exp(-i / SR * 90) for i in range(n)])
def thud():
    n = int(0.35 * SR); return normed([math.sin(2 * math.pi * (95 - 40 * i / n) * i / SR) * math.exp(-i / SR * 16) * min(1, i / SR / 0.006) for i in range(n)])
def crack():   # a dry joint or twig crack: two close clicks with a short woody body
    n = int(0.16 * SR); x = band_noise(n, 900, 5200); out = [0.0] * n
    for off, g in ((0, 1.0), (int(0.021 * SR), 0.7)):
        for i in range(n - off): out[i + off] += g * (x[i] * math.exp(-i / SR * 120) + 0.5 * math.sin(2 * math.pi * 420 * i / SR) * math.exp(-i / SR * 60))
    return normed(out)
SYN = {'whoosh': whoosh, 'clink': clink, 'pour': pour, 'chime': chime, 'tick': tick, 'thud': thud, 'crack': crack}
GAIN = {'whoosh': 0.10, 'clink': 0.04, 'pour': 0.045, 'chime': 0.05, 'tick': 0.05, 'thud': 0.10, 'crack': 0.09}
sfx = [0.0] * N; cues = []
def put(kind, at, gain=None, dur=None):
    if kind not in SYN: die(f'unknown sound "{kind}" in story.json. Use one of: {", ".join(SYN)}')
    sig = SYN[kind](dur) if dur and kind in ('whoosh', 'pour') else SYN[kind](); g = GAIN[kind] if gain is None else gain; s0 = max(0, int(at * SR))
    for i in range(min(len(sig), N - s0)): sfx[s0 + i] += sig[i] * g
    cues.append([kind, round(at, 2)])
def word_time(line_i, word):
    for w in words_out:
        if w[3] == line_i and norm(w[0]) == norm(word): return w[1]
    die(f'story.json line {line_i + 1}: sfx word "{word}" is not in that line')
if story.get('sfx', True):
    for i, L in enumerate(story['lines']):
        T = lines_out[i]; shots = L.get('shots') or [{'move': L.get('move'), 'span': [0, 1]}]
        for j, s in enumerate(shots):
            sp = s.get('span') or [j / len(shots), (j + 1) / len(shots)]; a = T['t0'] + (T['t1'] - T['t0']) * sp[0]
            if (i or j) and s.get('move') == 'whip': put('whoosh', a - 0.08, 0.11, 0.5)          # the camera swings
            if (i or j) and s.get('move') == 'flip': put('whoosh', a - 0.2, 0.09, 0.45)          # the card flips
        for c in L.get('sfx', []):
            at = word_time(i, c['word']) if 'word' in c else T['t0'] + (T['t1'] - T['t0']) * float(c.get('at', 0))
            put(c['type'], at, c.get('gain'), c.get('dur'))
sfx_a = array('h', [max(-32767, min(32767, int(v * 32767))) for v in sfx]); write_wav('sound/sfx.wav', sfx_a)
pre = array('h', [max(-32767, min(32767, voice[i] + sfx_a[i])) for i in range(N)]); write_wav('sound/premix.wav', pre)

# ---------- 4. loudness: two-pass EBU R128 to -14 LUFS, true peak under -1.5 dB
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', 'sound/premix.wav', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
m = json.loads(r[r.rindex('{'):r.rindex('}') + 1])
run(['ffmpeg', '-v', 'error', '-y', '-i', 'sound/premix.wav', '-af', f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true", '-ar', str(SR), '-ac', '1', 'sound/mix.wav'])
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', 'sound/mix.wav', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
lufs = re.findall(r'I:\s+(-?[\d.]+) LUFS', r)[-1]; peak = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r)[-1]

json.dump({'fps': FPS, 'total': round(total, 4), 'voice': 'own recording' if have_own else VOICE, 'exactWordTimes': exact, 'lufs': float(lufs), 'peak': float(peak),
           'lines': lines_out, 'words': words_out, 'captions': caps, 'sfx': cues}, open('timeline.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(f'\nvoice: {"own recordings" if have_own else VOICE}   film length: {total:.2f} s ({int(round(total * FPS))} frames)   {len(words_out)} words, {len(caps)} caption phrases, {len(cues)} sound effects')
print(f'loudness: {lufs} LUFS (target -14), peak {peak} dBFS   -> sound/mix.wav, timeline.json')
if not exact: print('note: word times were estimated for at least one line (numbers or symbols in the text). Write numbers as words for exact captions.')
