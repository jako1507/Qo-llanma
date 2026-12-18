# Plain shirts: paint out the MakeHuman logo print on the T-shirt texture, and make a grey variant for the second man.
import os
from PIL import Image, ImageFilter
src = os.path.expanduser("~/Library/Application Support/Blender/5.3/extensions/.user/user_default/mpfb/data/clothes/male_casualsuit06/male_casualsuit06_diffuse.png")
im = Image.open(src).convert("RGBA"); px = im.load(); W, H = im.size
for (x0, y0, x1, y1) in [(370, 215, 640, 355), (870, 225, 1310, 445), (1460, 290, 1570, 395)]:
    for y in range(y0, y1):
        l, r = px[x0 - 6, y], px[x1 + 6, y]
        for x in range(x0, x1):
            k = (x - x0) / (x1 - x0); a = px[x, y][3]; px[x, y] = tuple(int(l[c] * (1 - k) + r[c] * k) for c in range(3)) + (a,)
# remove the small credit text in the corner too
for y in range(int(H * 0.955), H):
    for x in range(int(W * 0.8), W): px[x, y] = px[int(W * 0.7), int(H * 0.5)]
im.save("models/suit_white.png")
g = im.copy(); gp = g.load()
for y in range(0, int(H * 0.43)):
    for x in range(W): r, gg, b, a = gp[x, y]; gp[x, y] = (int(r * 0.66), int(gg * 0.66), int(b * 0.67), a)
g.save("models/suit_grey.png")
im.resize((500, 500)).convert("RGB").save("/tmp/zs/zv2/suit_fixed.jpg")
