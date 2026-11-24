#!/usr/bin/env python3
"""Clean kitchen plate from the reference render tools/mock/71.webp: removes the baked props (pan, bowl, fish + glow rays, chick + shadow, pink rings)
so that dishes, character and rings can be placed as real 3D objects on top.  -> assets/ui/menu_bg.jpg"""
import cv2, numpy as np, os
H = os.path.dirname(os.path.abspath(__file__))
src = cv2.imread(H + '/mock/71.webp'); h, w = src.shape[:2]
im = src.astype(np.float32); out = im.copy()
ys, xs = np.mgrid[0:h, 0:w]

def row_interp(y0, y1, xl, xr, ext=6):
    """horizontal linear interpolation between the clean pixels left and right of the hole, per row"""
    for y in range(y0, y1):
        L = im[y, xl - ext:xl].mean(axis=0); R = im[y, xr:xr + ext].mean(axis=0)
        t = ((np.arange(xl, xr) - xl) / max(1, xr - xl))[:, None]
        out[y, xl:xr] = L * (1 - t) + R * t

# 1) pink rings on the floor: fill each ring zone row by row from the clean floor on both sides
ring = np.zeros((h, w), np.uint8)
for (xl, xr) in ((190, 486), (655, 945)):
    row_interp(698, 852, xl, xr); ring[698:852, xl:xr] = 255
im = out.copy()

# 2) chick + its shadow on the floor (rows 702..835): fill between the clean floor on both sides
row_interp(698, 856, 1084, 1716)
# 3) drawers behind the chick: period-197 drawers anchored on the clean drawer at x=788
sx = (788 + ((xs[556:708, 1096:1404] - 788) % 197)).astype(np.float32); sy = ys[556:708, 1096:1404].astype(np.float32)
out[556:708, 1096:1404] = cv2.remap(im, sx, sy, cv2.INTER_LINEAR)
# 4) counter top + front edge without pan / bowl / fish ring
for (xl, xr) in ((268, 545), (722, 995), (1030, 1458)):
    row_interp(471, 568, xl, xr)
# 5) wall behind bowl / fish glow: follow the stripes from a clean row, with the row's vertical shading
VP = (1030.0, -5000.0)
gain_cols = slice(1465, 1600)
for (x0, x1, y0, y1, YS) in ((722, 900, 405, 472, 392), (1020, 1460, 250, 472, 232), (268, 545, 440, 472, 430)):
    yy, xx = ys[y0:y1, x0:x1].astype(np.float32), xs[y0:y1, x0:x1].astype(np.float32)
    sxx = VP[0] + (xx - VP[0]) * (YS - VP[1]) / (yy - VP[1]); syy = np.full_like(sxx, YS)
    wall = cv2.remap(im, sxx, syy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    base = im[YS, gain_cols].mean(axis=0)
    for r in range(y0, y1):
        g = im[r, gain_cols].mean(axis=0) / base; wall[r - y0] *= g
    out[y0:y1, x0:x1] = wall
res = np.clip(out, 0, 255).astype(np.uint8)
# soften the seams of the rebuilt patches
mask = np.zeros((h, w), np.float32)
for (x0, x1, y0, y1) in ((1084, 1716, 698, 856), (1096, 1404, 556, 708), (268, 545, 468, 568), (722, 995, 468, 568), (1030, 1458, 468, 568), (722, 900, 405, 470), (1020, 1460, 250, 470), (268, 545, 440, 470), (190, 486, 698, 852), (655, 945, 698, 852)):
    mask[y0 + 3:y1 + 1, x0 + 3:x1 - 3] = 1
mask = np.maximum(mask, (ring > 0).astype(np.float32))
mask = cv2.GaussianBlur(mask, (15, 15), 0)[..., None]
final = np.clip(src * (1 - mask) + res * mask, 0, 255).astype(np.uint8)
cv2.imwrite(H + '/../assets/ui/menu_bg.jpg', final, [cv2.IMWRITE_JPEG_QUALITY, 96, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
