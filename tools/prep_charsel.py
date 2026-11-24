#!/usr/bin/env python3
"""Character-select (v3) assets from the user's mockup pieces -> assets/ui/cs3/*.png
 sel_<id>.png  selected tab (user art; grey interior of 4 of them recoloured to the chick's light-blue gradient)
 un_<id>.png   unselected tab (3 from user art, chick + frog composed from the croc tab + head sticker + text cut from the selected tabs)
 head banner / footer cut from the mock (alpha recovered against the clean bg), name band (text removed), desc box (text inpainted)."""
import numpy as np, cv2, os
from scipy import ndimage as ndi
D = 'tools/mock_cs3/'; OUT = 'assets/ui/cs3/'; os.makedirs(OUT, exist_ok=True)
HEADS = "/Users/horong/Library/CloudStorage/OneDrive-Personal/Desktop/main workspace/KMU 3학년 2학기/디엔프2/레시피비트/캐릭터 대가리만/"
HEADFILE = {'croc': 'image 8575.png', 'rabbit': 'image 8576.png', 'chick': 'image 8577.png', 'cat': 'image 8578.png', 'frog': 'image 8579.png'}
rd = lambda n: cv2.imread(D + n + '.png', -1)          # BGRA
def save(n, im): cv2.imwrite(OUT + n + '.png', im)

# ---------- 1. selected tabs: recolour the flat grey interior ----------
TOP, BOT = np.array([254, 232, 206], np.float32), np.array([245, 222, 194], np.float32)   # BGR light-blue gradient (top -> bottom), sampled from the chick tab
def recolor(im):
    b, g, r, a = [im[..., i].astype(np.int32) for i in range(4)]
    neutral = (abs(r - g) <= 2) & (abs(g - b) <= 2) & (a > 250)
    inter = neutral & (abs(r - 172) <= 3)
    big = ndi.binary_opening(inter, iterations=2)                              # the big connected interior only
    lab, n = ndi.label(big); sizes = ndi.sum(big, lab, range(1, n + 1)); inter = np.isin(lab, [1 + i for i, z in enumerate(sizes) if z > 1500])
    reg = ndi.binary_dilation(inter, iterations=3) & neutral
    ys, xs = np.where(inter); y0, y1 = ys.min(), ys.max()
    t = ((np.arange(im.shape[0]) - y0) / max(1, y1 - y0)).clip(0, 1)[:, None, None]
    target = TOP * (1 - t) + BOT * t; target = np.broadcast_to(target, (im.shape[0], im.shape[1], 3))
    out = im.copy().astype(np.float32); gray = r.astype(np.float32)
    f_w = ((gray - 172) / 83).clip(0, 1)[..., None]                             # mix interior <-> white outline
    f_k = ((172 - gray) / 64).clip(0, 1)[..., None]; dark = np.array([116, 113, 108], np.float32)
    new = np.where((gray >= 172)[..., None], target * (1 - f_w) + 255 * f_w, target * (1 - f_k) + dark * f_k)
    m = (reg | inter)[..., None]
    out[..., :3] = np.where(m, new, out[..., :3]); return out.clip(0, 255).astype(np.uint8)
save('sel_chick', rd('sel_chick'))
for c in ['rabbit', 'cat', 'croc', 'frog']: save('sel_' + c, recolor(rd('sel_' + c)))

# ---------- 1b. the selected tab's name in the character's colour ----------
NAME_COL = {'chick': (0, 138, 232), 'rabbit': (143, 64, 232), 'cat': (216, 90, 143), 'croc': (216, 127, 31), 'frog': (0, 165, 124)}   # BGR
def tint_name(cid):
    im = cv2.imread(OUT + 'sel_' + cid + '.png', -1); b, g, r, a = [im[..., i].astype(np.int32) for i in range(4)]
    neutral = (abs(r - g) <= 8) & (abs(g - b) <= 10) & (a > 250); core = neutral & (r < 150); core[:, :262] = False; core[:, 700:] = False
    core = cv2.morphologyEx(core.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    reg = cv2.dilate(core.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=3) > 0
    t = ((255 - r) / 145.).clip(0, 1)[..., None]; col = np.array(NAME_COL[cid], np.float32)
    new = col * t + 255 * (1 - t); m = (reg & neutral)[..., None]
    out = im.copy(); out[..., :3] = np.where(m, new, im[..., :3]).clip(0, 255).astype(np.uint8); cv2.imwrite(OUT + 'sel_' + cid + '.png', out)
for c in NAME_COL: tint_name(c)

# ---------- 2. unselected tabs ----------
for c in ['rabbit', 'cat', 'croc']: save('un_' + c, rd('un_' + c))
CX, CY, CR = 138, 103, 100                                                     # white disc of the unselected tab
def head_sticker(cid, size):
    h = cv2.imread(HEADS + HEADFILE[cid], -1); ys, xs = np.where(h[..., 3] > 20); h = h[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    s = size / max(h.shape[:2]); return cv2.resize(h, (max(1, int(h.shape[1] * s)), max(1, int(h.shape[0] * s))), interpolation=cv2.INTER_AREA)
def over(dst, src, x, y):
    h, w = src.shape[:2]; x0, y0 = max(0, x), max(0, y); x1, y1 = min(dst.shape[1], x + w), min(dst.shape[0], y + h)
    s = src[y0 - y:y1 - y, x0 - x:x1 - x].astype(np.float32); a = s[..., 3:4] / 255
    d = dst[y0:y1, x0:x1].astype(np.float32); da = d[..., 3:4] / 255
    oa = a + da * (1 - a); oc = (s[..., :3] * a + d[..., :3] * da * (1 - a)) / np.maximum(oa, 1e-4)
    dst[y0:y1, x0:x1] = np.concatenate([oc, oa * 255], -1).clip(0, 255).astype(np.uint8)
def text_layer(sel, box, bgR, textBGR, outline):                               # cut a label out of a selected tab as RGBA
    x0, y0, x1, y1 = box; p = sel[y0:y1, x0:x1].astype(np.float32); R = p[..., 2]
    yy = (np.arange(y0, y1) - 38) / 135.; bgR = (206 - 12 * yy.clip(0, 1))[:, None]       # interior gradient of the selected tab (R channel)
    if outline:
        dark = R < bgR - 25; a_o = ((R - bgR) / (255 - bgR)).clip(0, 1); a_o = ((a_o - .2) / .8).clip(0, 1)
        out = np.zeros(p.shape[:2] + (4,), np.float32); out[..., :3] = 255; out[..., 3] = a_o * 255
        out[dark] = np.concatenate([p[dark][:, :3], np.full((dark.sum(), 1), 255, np.float32)], 1)
    else:
        a = ((bgR - R) / (bgR - textBGR[2])).clip(0, 1); a = ((a - .3) / .7).clip(0, 1)
        out = np.zeros(p.shape[:2] + (4,), np.float32); out[..., :3] = textBGR; out[..., 3] = a * 255
    return out.astype(np.uint8)
def trim(t):
    ys, xs = np.where(t[..., 3] > 20); return t[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

from scipy import sparse
from scipy.sparse.linalg import spsolve
def harmonic(img, mask):                                                      # fill mask pixels of an RGB(A) image with the Laplace solution of its surroundings
    out = img.astype(np.float32).copy(); idx = -np.ones(mask.shape, int); ys, xs = np.where(mask); idx[ys, xs] = np.arange(len(ys)); n = len(ys)
    A = sparse.lil_matrix((n, n)); B = np.zeros((n, img.shape[2]), np.float32)
    for k, (y, x) in enumerate(zip(ys, xs)):
        nb = 0
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < mask.shape[0] and 0 <= xx < mask.shape[1]:
                nb += 1
                if mask[yy, xx]: A[k, idx[yy, xx]] = -1
                else: B[k] += img[yy, xx]
        A[k, k] = nb
    A = A.tocsr()
    for c in range(img.shape[2]): out[ys, xs, c] = spsolve(A, B[:, c])
    return out
def box_mask(shape, boxes):
    m = np.zeros(shape[:2], bool)
    for x0, y0, x1, y1 in boxes: m[y0:y1, x0:x1] = True
    return m
def make_unselected(cid, selname, name_box, kind_box, name_bg, kind_bg, head_size=158, head_dy=2):
    base = rd('un_croc').copy()
    disc = (np.mgrid[:base.shape[0], :base.shape[1]][1] - CX) ** 2 + (np.mgrid[:base.shape[0], :base.shape[1]][0] - CY) ** 2 <= CR ** 2
    base[disc] = (255, 255, 255, 255)
    clr = box_mask(base.shape, [(258, 62, 410, 158), (604, 92, 712, 156)])
    filled = harmonic(base[..., :3], clr); base[..., :3] = np.where(clr[..., None], filled, base[..., :3]).clip(0, 255).astype(np.uint8)
    sel = cv2.imread(OUT + selname + '.png', -1)
    nm = trim(text_layer(sel, name_box, name_bg, None, True)); kd = trim(text_layer(sel, kind_box, kind_bg, (143, 148, 154), False))
    over(base, nm, 276 - 6, 111 - nm.shape[0] // 2); over(base, kd, 696 - kd.shape[1], 124 - kd.shape[0] // 2)
    hd = head_sticker(cid, head_size); over(base, hd, CX - hd.shape[1] // 2, CY - hd.shape[0] // 2 + head_dy)
    return base
SELORIG = {'chick': 'sel_chick', 'frog': 'sel_frog'}
save('un_chick', make_unselected('chick', 'sel_chick', (312, 78, 478, 180), (676, 106, 818, 168), 206, 206))
save('un_frog', make_unselected('frog', 'sel_frog', (356, 66, 560, 160), (664, 96, 800, 156), 172, 172))

# ---------- 3. header banner + footer cut from the mock (alpha recovered against the clean background) ----------
mock = cv2.imread(D + 'mock.png', -1)[..., :3].astype(np.float32); bgim = cv2.imread(D + 'bg.png', -1)[..., :3].astype(np.float32)
cv2.imwrite(OUT + 'bg.jpg', cv2.imread(D + 'bg.png'), [cv2.IMWRITE_JPEG_QUALITY, 92])
def cut(x0, y0, x1, y1, name):
    m, b = mock[y0:y1, x0:x1], bgim[y0:y1, x0:x1]; diff = np.abs(m - b).max(2)
    ratio = (m.mean(2) + 1) / (b.mean(2) + 1); neutral = (np.abs(m / (b + 1) - ratio[..., None]).max(2) < .08) & (ratio < .995)       # soft dark shadow = neutral darkening
    a = np.clip((diff - 10) / 30, 0, 1); rgb = m.copy()
    sh = neutral & (diff > 4) & (a < 1)                                       # shadow: black with alpha = 1 - ratio
    a = np.where(sh, np.clip(1 - ratio, 0, .8), a); rgb = np.where(sh[..., None], 0, rgb)
    out = np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8); cv2.imwrite(OUT + name + '.png', out); return out
hd = cut(0, 0, 540, 140, 'head'); mm = np.abs(mock[:140, :540] - bgim[:140, :540]).max(2) > 40
mm[100:] &= False
hull = cv2.convexHull(np.column_stack(np.where(mm)[::-1]).astype(np.int32)); poly = np.zeros(mm.shape, np.uint8); cv2.fillConvexPoly(poly, hull, 255)
hd[..., :3] = np.where((poly > 0)[..., None], mock[:140, :540], hd[..., :3]).astype(np.uint8); hd[..., 3] = np.where(poly > 0, 255, hd[..., 3]); cv2.imwrite(OUT + 'head.png', hd)
cut(0, 1000, 2000, 1125, 'footer')

# ---------- 4. name band (chick name text removed) and the empty description box ----------
nm = rd('name_chick'); h, w = nm.shape[:2]
yel = (nm[..., 2] > 235) & (nm[..., 1] > 215) & (nm[..., 0] < 90) & (nm[..., 3] > 250)
hull = cv2.convexHull(np.column_stack(np.where(yel)[::-1]).astype(np.int32)); band = np.zeros((h, w), np.uint8); cv2.fillConvexPoly(band, hull, 255)
yc = np.median(nm[yel][:, :3], axis=0).astype(np.uint8)
txt = (nm[..., 3] > 20) & ~yel & (band == 0)
out = nm.copy(); band_b = band > 0
repl = band_b & ~yel                                                         # text pixels inside the band -> flat yellow
out[repl] = (*yc, 255)
# keep the dark drop shadow of the band: pixels that are dark & neutral
sh = (nm[..., 3] > 20) & (nm[..., :3].max(2) < 140) & (np.abs(nm[..., 0].astype(int) - nm[..., 2]) < 25)
out[~band_b] = (0, 0, 0, 0); out[sh] = nm[sh]
cv2.imwrite(OUT + 'name_band.png', out)
ds = rd('desc'); rgb = ds[..., :3]; g = rgb.mean(2)
mask = (ds[..., 3] > 250) & (g < 150); mask[:, :230] = False; mask[:, 1470:] = False; mask[:200] = False; mask[480:] = False; mask = ndi.binary_dilation(mask, iterations=5).astype(np.uint8)
inp = cv2.inpaint(rgb, mask * 255, 6, cv2.INPAINT_TELEA); ds2 = ds.copy(); ds2[..., :3] = inp; cv2.imwrite(OUT + 'desc.png', ds2)
print('done')
