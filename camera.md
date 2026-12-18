# Camera

One narration line = one shot = one move aimed at one named subject. All shots are joined into ONE smooth path
(monotone cubic through the key framings: no overshoot, no hard cut, never completely still). Only `flip` starts a new
path, and the join is hidden by a card flip (0.16 s out, 0.25 s in). The lens never changes: 42 degrees vertical.

Each move is `from -> (mid) -> to`, three numbers per end:
- `az` degrees round the subject (0 = straight on; + = camera moves to our right)
- `el` degrees above level (negative = from below)
- `fill` subject width / frame width (0.5 = half the frame, 1.0 = edge to edge, 1.5+ = macro, inside the detail)

| move | from (az, el, fill) | to (az, el, fill) | notes |
|---|---|---|---|
| `macroPush` | -10, 6, 1.5 | -4, 9, 1.8 | opening shot, inside the detail |
| `pullBack` | -4, 8, 1.5 | 10, 13, 0.55 | detail to whole subject |
| `pushIn` | -8, 11, 0.5 | 0, 8, 0.85 | travel to subject, keep closing |
| `slowPush` | 4, 9, 0.62 | 0, 8, 0.74 | held shot that still breathes |
| `orbit` | -32, 12, 0.66 | 32, 12, 0.7 | 5 keys round the subject |
| `whip` | 14, 10, 0.7 | 6, 9, 0.8 | travel 0.28 s with 1.5x motion blur, then settles |
| `flip` | -6, 6, 0.7 | 0, 7, 0.82 | card flip; new camera path (for stations) |
| `reveal` | 0, 3, 0.78 | -18, 24, 0.98 | via mid (-10, 14, 0.9): level with a cut face, then up and round |
| `follow` | 20, 10, 0.6 | 8, 10, 0.66 | re-aims every 0.3 s at a moving subject |
| `topDown` | 0, 66, 0.75 | 6, 74, 0.9 | looking down |
| `lowAngle` | -14, -8, 0.6 | -6, -4, 0.7 | looking up |

Travel time between two subjects is 0.6 s (0.45 s if the subject stays the same), never more than 45% of the line.

## Picking a move for a line

- Line 1: `macroPush` on the smallest interesting detail (a knuckle, the rim of a glass, a hair).
- The words widen to the person or thing: `pullBack`.
- The words name a new thing in the same place: `whip` (fast) or `pushIn` (calm).
- The words go inside the body or to another place: `flip` to a station subject.
- The words stay on the same subject: `slowPush`, or `orbit` when the shape matters.
- A cut face opens: `reveal`. Something travels: `follow`.
- Do not use the same move three lines running. Do not `flip` twice in a row to the same station (use `slowPush`/`orbit`).

## Per-line changes (story.json)

```json
{ "text": "…", "move": "pushIn", "on": "hand", "cam": { "from": { "fill": 0.9 }, "to": { "az": 20, "fill": 1.3 }, "travel": 0.4 } }
```
Only the numbers you give are replaced. Two shots inside one long line:
```json
{ "text": "…", "shots": [ { "move": "slowPush", "on": "skin" }, { "move": "reveal", "on": "skin", "span": [0.5, 1] } ] }
```

## Subjects

`film.subject(name, { c: [x, y, z], r, front })` or a function of nothing/time that returns it (for moving things).
`c` = the point to look at, `r` = half the width you want framed at fill 1.0, `front` = which way the subject faces
(default `[0, 0, 1]`, towards +z; az 0 puts the camera on that side). The subject sits at 44% of the frame height, so
captions (78%) stay clear. If a still shows the subject too small or cut off, change `r` (smaller r = closer), not the lens.
