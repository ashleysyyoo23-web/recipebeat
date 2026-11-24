#!/usr/bin/env python3
"""Oven stage (v2) assets from the user's mock frames (tools/mock_oven/*.png) -> assets/ui/ov/*"""
import numpy as np, cv2, os
from scipy import sparse
from scipy.sparse.linalg import spsolve
M = 'tools/mock_oven/'; OUT = 'assets/ui/ov/'; os.makedirs(OUT, exist_ok=True)
HEADS = "/Users/horong/Library/CloudStorage/OneDrive-Personal/Desktop/main workspace/KMU 3학년 2학기/디엔프2/레시피비트/캐릭터 대가리만/"
HEADFILE = {'croc': 'image 8575.png', 'rabbit': 'image 8576.png', 'chick': 'image 8577.png', 'cat': 'image 8578.png', 'frog': 'image 8579.png'}
rd = lambda n: cv2.imread(M + n + '.png', -1)
# ---- character head stickers for the score board
os.makedirs('assets/ui/heads', exist_ok=True)
for cid, f in HEADFILE.items():
    h = cv2.imread(HEADS + f, -1); ys, xs = np.where(h[..., 3] > 20); h = h[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    s = 260 / max(h.shape[:2]); cv2.imwrite(f'assets/ui/heads/{cid}.png', cv2.resize(h, (int(h.shape[1] * s), int(h.shape[0] * s)), interpolation=cv2.INTER_AREA))

def vfill(img, x0, x1, y0, y1, ya, yb):
    """replace img[y0:y1, x0:x1] by a vertical interpolation between rows ya (above) and yb (below)"""
    out = img.copy().astype(np.float32); a = out[ya, x0:x1]; b = out[yb, x0:x1]
    t = ((np.arange(y0, y1) - ya) / float(yb - ya))[:, None, None]
    out[y0:y1, x0:x1] = a[None] * (1 - t) + b[None] * t; return out.astype(np.uint8)
def vprofile(img, x0, x1, y0, y1, ref, ya=22):
    """fill by repeating row ya of each column, scaled by the average vertical brightness profile of an untouched reference column range"""
    out = img.copy().astype(np.float32); r0, r1 = ref
    prof = (img[y0:y1, r0:r1].astype(np.float32).mean(1) / np.maximum(img[ya, r0:r1].astype(np.float32).mean(0), 1)[None, :].mean())  # (rows,3)
    prof = prof / np.maximum(img[ya, r0:r1].astype(np.float32).mean(0).mean(), 1) * img[ya, r0:r1].astype(np.float32).mean(0).mean()
    ratio = img[y0:y1, r0:r1].astype(np.float32).mean(1) / np.maximum(img[ya, r0:r1].astype(np.float32).mean(0), 1)
    out[y0:y1, x0:x1] = img[ya, x0:x1].astype(np.float32)[None] * ratio[:, None, :]
    return out.clip(0, 255).astype(np.uint8)
def harmonic(img, mask, coarse=4, jac=250):
    """fill mask (bool) with a smooth Laplace solution: spsolve on a coarse grid, upsampled, then Jacobi sweeps at full res"""
    ys, xs = np.where(mask); y0, y1, x0, x1 = ys.min() - 3, ys.max() + 4, xs.min() - 3, xs.max() + 4
    sub = img[y0:y1, x0:x1].astype(np.float32); m = mask[y0:y1, x0:x1]
    h, w = m.shape; hs, ws = h // coarse, w // coarse
    sm = cv2.resize(m.astype(np.uint8), (ws, hs), interpolation=cv2.INTER_NEAREST) > 0; si = cv2.resize(sub, (ws, hs), interpolation=cv2.INTER_AREA)
    idx = -np.ones(sm.shape, int); yy, xx = np.where(sm); idx[yy, xx] = np.arange(len(yy)); n = len(yy)
    A = sparse.lil_matrix((n, n)); B = np.zeros((n, 3), np.float32)
    for k, (y, x) in enumerate(zip(yy, xx)):
        nb = 0
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            Y, X = y + dy, x + dx
            if 0 <= Y < hs and 0 <= X < ws:
                nb += 1
                if sm[Y, X]: A[k, idx[Y, X]] = -1
                else: B[k] += si[Y, X]
        A[k, k] = nb
    A = A.tocsr(); sol = np.stack([spsolve(A, B[:, c]) for c in range(3)], 1)
    ci = si.copy(); ci[yy, xx] = sol; up = cv2.resize(ci, (w, h), interpolation=cv2.INTER_CUBIC)
    cur = np.where(m[..., None], up, sub)
    for _ in range(jac):
        p = np.pad(cur, ((1, 1), (1, 1), (0, 0)), mode='edge'); avg = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4
        cur = np.where(m[..., None], avg, sub)
    out = img.copy(); out[y0:y1, x0:x1] = cur.clip(0, 255).astype(np.uint8); return out
def save_jpg(n, im): cv2.imwrite(OUT + n + '.jpg', im[..., :3], [cv2.IMWRITE_JPEG_QUALITY, 92])

# ---- plates ----
intro = rd('m_intro')[..., :3]
intro = vfill(intro, 1495, 1740, 28, 176, 24, 176); intro = vfill(intro, 1740, 1965, 28, 174, 24, 174)
save_jpg('intro', intro)
how = vfill(rd('m_how')[..., :3], 1495, 1965, 28, 176, 22, 178); save_jpg('how', how)
d = rd('m_dial')[..., :3]
d = vprofile(d, 1495, 1965, 28, 178, (1190, 1480))              # score board
d = vprofile(d, 835, 1170, 28, 160, (1190, 1480))               # timer chip
mask = np.zeros(d.shape[:2], bool); yy, xx = np.mgrid[:1125, :2000]
mask |= (xx - 1000) ** 2 + (yy - 600) ** 2 <= 345 ** 2
mask[270:446, 506:766] = False                                  # keep the temperature display box
mask[780:912, 1268:1408] = True; mask[624:692, 1296:1504] = True    # R pointer, target tag
mask[330:404, 532:748] = True                                   # the temperature digits inside the display box (re-drawn live)
d = harmonic(d, mask)
save_jpg('dial', d)
print('plates ok')

# ---- result banners / stamps / cards: copy as is (cropped to their art) ----
def crop_save(n, out=None):
    im = rd(n); ys, xs = np.where(im[..., 3] > 8); c = im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; cv2.imwrite(OUT + (out or n) + '.png', c); return xs.min(), ys.min(), c.shape[1], c.shape[0]
for n in ['b_complete', 'b_over', 'b_time']: print(n, crop_save(n))
# stamps: remove the text (white / near-black pixels inside the inner disc) so numbers can be live
for n in ['s_perfect', 's_reset', 's_not']:
    im = rd(n).copy(); h, w = im.shape[:2]; yy, xx = np.mgrid[:h, :w]
    ys, xs = np.where(im[..., 3] > 250); cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    r = np.hypot(xx - cx, yy - cy); b, g, rr = im[..., 0].astype(int), im[..., 1].astype(int), im[..., 2].astype(int)
    white = (b > 225) & (g > 225) & (rr > 225); dark = (b < 50) & (g < 50) & (rr < 50)
    m = ((white | dark) & (r < 184) & (im[..., 3] > 250)); m = cv2.dilate(m.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=2) > 0
    m &= (r < 192)
    bgr = im[..., :3]; filled = cv2.inpaint(bgr, (m * 255).astype(np.uint8), 7, cv2.INPAINT_TELEA); im[..., :3] = filled
    cv2.imwrite(OUT + n + '.png', im); print(n, 'center', cx, cy)
cv2.imwrite(OUT + 'card_done.png', rd('card_done')); cv2.imwrite(OUT + 'card_analyze_raw.png', rd('card_analyze'))
# analysis card: blank the % digits and the bar fill (they are drawn live)
ca = rd('card_analyze').copy(); h, w = ca.shape[:2]
ca[495:650, 1200:1572, :3] = (255, 255, 255)
tr = np.zeros((h, w), np.uint8); cv2.rectangle(tr, (232 + 34, 710), (1550 - 34, 778), 255, -1); cv2.circle(tr, (232 + 34, 744), 34, 255, -1); cv2.circle(tr, (1550 - 34, 744), 34, 255, -1)
track = ca[745, 1500, :3].copy(); print('track color', track)
ca[tr > 0, :3] = track
cv2.imwrite(OUT + 'card_analyze.png', ca)

# ---- 137 plate: HUD, the old card and the rabbit removed ----
mc = rd('m_card')[..., :3]
mc = vfill(mc, 1495, 1965, 28, 176, 22, 178)
mc = vfill(mc, 1030, 1990, 222, 934, 216, 934) if False else mc
base = mc.copy(); top = base[216, 1030:1990].astype(np.float32)
base[222:934, 1030:1990] = top[None].astype(np.uint8)
rab = rd('m_card')[..., :3].astype(int); rb, rg, rr_ = rab[..., 0], rab[..., 1], rab[..., 2]
yy, xx = np.mgrid[:1125, :2000]; zone = (yy > 930) & (xx > 1620) & (xx < 1950)
zone = (yy > 934) & (xx > 1630) & (xx < 1960); pinkm = zone & ((rb > .62 * rr_) | (rg < .5 * rr_))
pinkm = cv2.dilate(pinkm.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=3) > 0
xl, xr = 1620, 1975
for y in range(934, 1125):
    cols = np.where(pinkm[y])[0]
    if len(cols) == 0: continue
    a = base[y, xl - 4:xl + 1].astype(np.float32).mean(0); b_ = base[y, xr:xr + 5].astype(np.float32).mean(0)
    for x in range(cols.min() - 2, cols.max() + 3):
        if 0 <= x < 2000 and (pinkm[y, x] or pinkm[y, max(0, x - 3):x + 4].any()):
            t = (x - xl) / float(xr - xl); base[y, x] = (a * (1 - t) + b_ * t).astype(np.uint8)
save_jpg('card_bg', base)
print('cards ok')

# ---- the oven title banner (yellow band + oven badge) cut out of the intro mock with a hull mask ----
mi = rd('m_intro')[..., :3].astype(int); R, G, B = mi[..., 2], mi[..., 1], mi[..., 0]
yellow = (R > 238) & (G > 208) & (B < 95); white = (R > 238) & (G > 238) & (B > 238); orange = (R > 240) & (G < 125) & (B < 75)
sub = np.zeros(yellow.shape, bool); sub[28:255, 0:975] = True
band = np.column_stack(np.where(yellow & sub & (np.arange(2000)[None, :] > 215)))[:, ::-1].astype(np.int32)
circ = np.column_stack(np.where((yellow | white | orange) & sub & (np.arange(2000)[None, :] < 232)))[:, ::-1].astype(np.int32)
mask = np.zeros((1125, 2000), np.uint8); cv2.fillConvexPoly(mask, cv2.convexHull(band), 255); cv2.fillConvexPoly(mask, cv2.convexHull(circ), 255)
txt = cv2.dilate((orange & sub).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=5); mask = np.maximum(mask, txt * 255)
mask = cv2.GaussianBlur(mask, (3, 3), 0)
ys, xs = np.where(mask > 8); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
bn = np.dstack([rd('m_intro')[y0:y1, x0:x1, :3], mask[y0:y1, x0:x1]]); cv2.imwrite(OUT + 'banner_oven.png', bn); print('banner', x0, y0, x1 - x0, y1 - y0)
