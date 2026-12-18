"""Cut ONE voiceover file (for example an ElevenLabs export) into sound/own/line1.wav, line2.wav ...
one per line of story.json, so `npm run voice` uses the user's own recording.

  python3 tools/split_voice.py <voiceover.mp3|wav|m4a> [story.json]

How: ffmpeg finds every pause, then the N-1 pauses that best match where each line should end
(by word count) become the cut points. Prints each cut so you can check it against the script.
"""
import json, os, re, subprocess, sys

src = sys.argv[1] if len(sys.argv) > 1 else sys.exit(__doc__)
story = json.load(open(sys.argv[2] if len(sys.argv) > 2 else 'story.json', encoding='utf-8'))
lines = [L['text'].strip() for L in story['lines']]
n = len(lines)

def dur(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True).stdout
    return float(out.strip())

def pauses(path, noise='-35dB', d=0.12):
    err = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', f'silencedetect=noise={noise}:d={d}', '-f', 'null', '-'], capture_output=True, text=True).stderr
    st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', err)]
    en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', err)]
    return [(s, e) for s, e in zip(st, en)]

total = dur(src)
gaps = pauses(src)
for noise, d in (('-30dB', 0.08), ('-25dB', 0.06)):   # quiet room tone: loosen until there are enough pauses
    if len(gaps) >= n + 1: break
    gaps = pauses(src, noise, d)
inner = [(s, e) for s, e in gaps if s > 0.05 and e < total - 0.05]
if len(inner) < n - 1:
    sys.exit(f'found only {len(inner)} pauses for {n} lines. Ask the user for a take with a short pause between sentences, '
             f'or merge lines in story.json so there are at most {len(inner) + 1}.')

# where each line should end, by share of characters
w = [len(t) + 4 for t in lines]; acc = 0; targets = []
for x in w[:-1]: acc += x; targets.append(total * acc / sum(w))

# pick N-1 pauses in order, each closest to its target (longer pauses win ties); dynamic programming keeps them ordered
P = len(inner); INF = 1e18
cost = lambda k, j: abs((inner[j][0] + inner[j][1]) / 2 - targets[k]) - 0.5 * (inner[j][1] - inner[j][0])
best = [[INF] * P for _ in range(n - 1)]; back = [[-1] * P for _ in range(n - 1)]
for j in range(P): best[0][j] = cost(0, j)
for k in range(1, n - 1):
    run_min, arg = INF, -1
    for j in range(P):
        if j > 0 and best[k - 1][j - 1] < run_min: run_min, arg = best[k - 1][j - 1], j - 1
        if arg >= 0: best[k][j] = run_min + cost(k, j); back[k][j] = arg
j = min(range(P), key=lambda j: best[n - 2][j]) if n > 1 else -1
cuts = []
for k in range(n - 2, -1, -1): cuts.append(inner[j]); j = back[k][j]
cuts.reverse()

os.makedirs('sound/own', exist_ok=True)
for f in os.listdir('sound/own'): os.remove(os.path.join('sound/own', f))
edges = [0.0] + [(s + e) / 2 for s, e in cuts] + [total]
for i in range(n):
    a, b = edges[i], edges[i + 1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.3f}', '-to', f'{b:.3f}', '-i', src, '-ac', '1', '-ar', '48000', f'sound/own/line{i + 1}.wav'], check=True)
    print(f'  line {i + 1}: {a:6.2f} -> {b:6.2f} s  {lines[i][:60]}')
print(f'\nsplit {total:.2f} s of voice into {n} lines in sound/own/. Now run: npm run voice')
