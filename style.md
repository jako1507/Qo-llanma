# The locked look

These values are in `kit/engine.js` (`LOOK`) and `kit/cam.js`. They were measured from finished builds in this style.
Do not change them per video; they are what makes every video look like the same series.

| | value |
|---|---|
| Frame | 1080 x 1920, 30 fps, H.264, yuv420p |
| Lens | 42 degrees vertical field of view, subject centred at 44% of frame height |
| Backdrop | screen-space radial gradient: centre `#98bfd0`, edge `#58abc5` (no floor line, no horizon) |
| Fog | `#6db3ca`, from 2.2 m to 7.5 m |
| Hemisphere light | sky `#f4fbff`, ground `#9a8478`, intensity 0.8 |
| Key light | warm `#ffe8d0`, intensity 2.0, direction (-0.9, 2.3, 1.5), soft shadows (jittered) |
| Sky fill | `#dff2ff`, intensity 0.85 |
| Reflections | studio + set captured once, intensity 0.6 |
| Motion blur | shutter 0.5 of a frame (180 degrees), sub-frame accumulation; whip moves 1.5x |
| Depth of field | focus on the subject; aperture 0.0042 at macro, falling to 0.0005 on wide shots |
| Sub-frames | 4 per frame in preview, 16 in final (blur, focus, soft shadows and anti-aliasing all come from these) |
| Bloom | strength 0.1, radius 0.5, threshold 0.92 |
| Grade | soft highlight shoulder from 0.72, saturation 1.08, grain 0.012 |
| Vignette | edge brightness 0.93 |
| Captions | Fredoka 600, 70 px, white, dark outline `rgba(38,36,36,.95)` 7 px, centred at 78% of the height, max 3 words, lower-case as spoken, word-synced |
| Transitions | continuous camera; card flip to a station; whip with blur. No fades, no hard cuts |
| Sound | voice only + optional effects on visible events; -14 LUFS, true peak under -1.5 dB; no music |

## Matching your own props to the look

- Surfaces are clean and slightly glossy: use `wet(color)` for anything organic, `matte(color)` for dry things,
  `membrane(color, opacity)` for see-through walls, `std(color, roughness, metalness)` from props.js for objects.
- Colours: saturated but soft. Tissue colours are in `TISSUE` (anatomy.js): skin, dermis, fat, muscle, bone, cartilage,
  organ, artery, vein, nerve. Reuse them so every video reads the same.
- Scale is real: metres. A glass is 12.5 cm tall, a table top is at 0.75 m. Station models are drawn about 0.4-0.8 m wide.
- No text or labels in the 3D scene (captions carry the words). Arrows (`makeArrow`) are fine.
- Give anything with `transparent: true` or emissive materials `userData.noEnv = true` if it glows, so it is not baked
  into the reflections.
