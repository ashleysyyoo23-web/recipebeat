#!/usr/bin/env python3
"""Ranking screen assets: the user's art with every dynamic part (heads, names, dishes, grades, numbers) wiped out -> assets/ui/rk/*"""
import numpy as np, cv2, os
M = 'tools/mock_oven/rk_'; OUT = 'assets/ui/rk/'; os.makedirs(OUT, exist_ok=True)
rd = lambda n: cv2.imread(M + n + '.png', -1)
def stripe_fill(img, rect, ang=114., ok=None):
    x0, y0, x1, y1 = rect; m = np.zeros(img.shape[:2], bool); m[y0:y1, x0:x1] = True; ok = np.ones(img.shape[:2], bool) if ok is None else ok
    th = np.deg2rad(ang); d = np.array([np.cos(th), np.sin(th)]); out = img.copy(); ys, xs = np.where(m)
    done = np.zeros(len(ys), bool)
    for t in range(1, 700):
        for sgn in (1, -1):
            qx = np.rint(xs + sgn * d[0] * t).astype(int); qy = np.rint(ys + sgn * d[1] * t).astype(int)
            ok_ = (~done) & (qx >= 0) & (qx < img.shape[1]) & (qy >= 0) & (qy < img.shape[0])
            ok2 = ok_.copy(); ok2[ok_] = (~m[qy[ok_], qx[ok_]]) & ok[qy[ok_], qx[ok_]]
            out[ys[ok2], xs[ok2]] = img[qy[ok2], qx[ok2]]; done |= ok2
        if done.all(): break
    return out
# --- cards ---
c = rd('c1'); body = (c[..., 3] > 250) & (c[..., 1] > 190) & (c[..., 2] > 240); c[..., :3] = stripe_fill(c[..., :3], (425, 30, 1405, 428), ok=body); cv2.imwrite(OUT + 'c1.png', c)
for n, rect in [('c2', (395, 28, 1250, 385)), ('c3', (350, 28, 1105, 335)), ('c4', (335, 38, 972, 308))]:
    c = rd(n); x0, y0, x1, y1 = rect; c[y0:y1, x0:x1, :3] = (226, 244, 255); cv2.imwrite(OUT + n + '.png', c)    # BGR of the cream (255,244,226)
# --- chef score bar: digits out (flat cream) ---
ch = rd('chef'); ch[10:128, 500:1255, :3] = ch[100, 1245, :3]; ch[10:128, 500:1255, 3] = 255; cv2.imwrite(OUT + 'chef.png', ch)
# --- bonus bar: dish plate, score digits and chip text out ---
b = rd('bonus'); H, W = b.shape[:2]
yy, xx = np.mgrid[:H, :W]
disc = (xx - 215) ** 2 + (yy - 190) ** 2 < 100 ** 2; b[disc, :3] = (255, 255, 255)                                  # inside of the white dish circle
dm = np.zeros((H, W), np.uint8); dm[50:320, 395:1125] = 255
# orange rings pattern: fill digits region with the harmonic mean of the orange around (pattern is subtle, new digits cover most of it)
px_ = b[..., :3].reshape(-1, 3).astype(int); sel = (b[..., 3].reshape(-1) > 250) & (px_[:, 2] > 240) & (px_[:, 1] > 130) & (px_[:, 1] < 180) & (px_[:, 0] < 110); base = np.median(px_[sel], axis=0); b[dm > 0, :3] = base; b[dm > 0, 3] = 255
for r in range(0, 2):
    pass
for y in range(105, 275):                                                                             # chip text: copy the pill's clean column of every row
    b[y, 1320:1580, :3] = b[y, 1260, :3]
cv2.imwrite(OUT + 'bonus.png', b)
for n in ['win']: cv2.imwrite(OUT + n + '.png', rd(n))
cv2.imwrite(OUT + 'bg.jpg', cv2.imread(M + 'bg.png'), [cv2.IMWRITE_JPEG_QUALITY, 95])
print('ok')
