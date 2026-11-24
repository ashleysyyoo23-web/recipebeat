#!/usr/bin/env python3
"""Calibration ("조이콘 중심점 설정") screen assets.
- banner per character: banner 108 with the baked chick head removed (circle rebuilt, head silhouette inpainted) + the character's head sticker
- everything else is cut to its on-screen size (scale 0.52, positions measured on mocks 106/107)
Outputs: assets/ui/cal2/*.png, assets/ui/cal_plate.jpg"""
import cv2, numpy as np, os, glob
H = os.path.dirname(os.path.abspath(__file__)); R = H + '/..'
IMG = '/private/tmp/claude-501/-Users-horong-RecipeBeat/1416f187-d102-4572-b1e5-15378ed4598b/images/'
HEADS = "/Users/horong/Library/CloudStorage/OneDrive-Personal/Desktop/main workspace/KMU 3학년 2학기/디엔프2/레시피비트/캐릭터 대가리만/"
OUT = R + '/assets/ui/cal2/'; os.makedirs(OUT, exist_ok=True)
HEADFILE = {'croc': 'image 8575.png', 'rabbit': 'image 8576.png', 'chick': 'image 8577.png', 'cat': 'image 8578.png', 'frog': 'image 8579.png'}
SC = .52
rd = lambda n, f=-1: cv2.imread(IMG + n, f)

# ---------------- banner ----------------
ban = rd('108.png'); bh, bw = ban.shape[:2]
CX, CY, RO, RING = 204.0, 262.5, 166.0, 143.5
chick = cv2.imread(HEADS + HEADFILE['chick'], -1)
def place(head, ang, scale, center=None, canvas=(bh, bw), ref=None):
    """rotate by ang (cv2: +ccw) about the head's centre, scale, put on a canvas with the head-bbox centre at `center`"""
    h, w = head.shape[:2]; M = cv2.getRotationMatrix2D((w / 2, h / 2), ang, scale)
    a = cv2.warpAffine(head[..., 3], M, (w * 2, h * 2), flags=cv2.INTER_LINEAR)
    ys, xs = np.where(a > 8); bc = np.array([(xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2]); size = max(xs.max() - xs.min(), ys.max() - ys.min())
    return M, bc, size
# baked chick: rotated 18 deg, scale 1.06, its 320x320 canvas at (65,45)  (found by template matching)
M0c = cv2.getRotationMatrix2D((160, 160), 18, 1.0); Mc = 1.07 * M0c; Mc[:, 2] += (63, 43)      # rotate about the 320 canvas centre, THEN scale 1.07, canvas origin at (63,43)
S = cv2.warpAffine(chick[..., 3], Mc, (bw, bh), flags=cv2.INTER_LINEAR); ys, xs = np.where(S > 8)
chick_c = np.array([(xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2]); chick_size = max(xs.max() - xs.min(), ys.max() - ys.min())
S = cv2.dilate((S > 8).astype(np.uint8), np.ones((21, 21), np.uint8)).astype(bool)

yy, xx = np.mgrid[0:bh, 0:bw]; rr = np.hypot(xx - CX, yy - CY)
clean = ban.copy()
# 1) inside the circle: rebuild flat yellow + the white ring under the silhouette
YEL = np.array([21, 232, 253], np.float32)
inside = S & (rr < RO - 1)
ring = np.clip(1.15 - np.abs(rr - RING) / 3.2, 0, 1)[..., None]
col = YEL * (1 - ring) + 255 * ring
clean[inside, :3] = col[inside].astype(np.uint8); clean[inside, 3] = 255
# 2) outside the circle: nothing but the band (to the right) and the soft shadow may exist there, so the head's protrusion becomes transparent,
#    except where it overlaps the band -> inpaint that small part from the band / shadow around it
outside = S & (rr >= RO - 1)
band_zone = (xx > CX + 100) & (yy > 200) & (yy < 350)
clear = outside & ~band_zone
clean[clear] = 0
bm = (outside & band_zone).astype(np.uint8) * 255; bm = cv2.dilate(bm, np.ones((3, 3), np.uint8))
rgb = cv2.inpaint(np.ascontiguousarray(clean[..., :3]), bm, 6, cv2.INPAINT_TELEA)
al = cv2.inpaint(np.ascontiguousarray(clean[..., 3]), bm, 8, cv2.INPAINT_TELEA)
sel = bm > 0; clean[sel, :3] = rgb[sel]; clean[sel, 3] = al[sel]
# 3) crisp concave corner where the band leaves the circle: the band top edge measured on the untouched pixels (y 235 at x 392, falling 0.075 px per px like the bottom edge) runs straight on to the circle
for x in range(int(CX + RO * 0.55), 440):
    ytop = int(round(235 - 0.075 * (x - 392)))
    for y in range(100, ytop):
        if np.hypot(x - CX, y - CY) >= RO - 0.5: clean[y, x] = 0
cv2.imwrite('/tmp/banner_clean.png', clean)

def banner_for(cid):
    head = cv2.imread(HEADS + HEADFILE[cid], -1); h, w = head.shape[:2]
    # normalise: same rotation as the baked chick, scale so that the bbox's long side equals the chick's, same bbox centre
    M0, bc, size = place(head, 18, 1.0)
    s = chick_size / size; M = cv2.getRotationMatrix2D((w / 2, h / 2), 18, s)
    a = cv2.warpAffine(head[..., 3], M, (w * 2, h * 2)); ys, xs = np.where(a > 8); c0 = np.array([(xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2])
    M[:, 2] += chick_c - c0
    layer = cv2.warpAffine(head, M, (bw, bh), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0))
    la = layer[..., 3:].astype(np.float32) / 255; ba = clean[..., 3:].astype(np.float32) / 255
    oa = la + ba * (1 - la); oc = np.where(oa > 0, (layer[..., :3] * la + clean[..., :3] * ba * (1 - la)) / np.maximum(oa, 1e-6), 0)
    out = np.dstack([np.clip(oc, 0, 255), np.clip(oa * 255, 0, 255)]).astype(np.uint8)
    return cv2.resize(out, None, fx=SC, fy=SC, interpolation=cv2.INTER_AREA)
for cid in HEADFILE: cv2.imwrite(f'{OUT}banner_{cid}.png', banner_for(cid))
print('banners done', banner_for('chick').shape)

# ================= part 2: plate, sprites, hand illustrations =================
import scipy.sparse as sp, scipy.sparse.linalg as spl
from scipy import ndimage
m106 = cv2.imread(R + '/tools/mock/106.webp'); h, w = m106.shape[:2]
# banner silhouette (placed at x 63, y 61 on the 2000x1125 stage) = what must disappear from the plate
bchick = cv2.imread(OUT + 'banner_chick.png', -1); bh2, bw2 = bchick.shape[:2]
hole = np.zeros((h, w), bool); hole[61:61 + bh2, 63:63 + bw2] = bchick[..., 3] > 4
hole = cv2.dilate(hole.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
for x, y, rw, rh in ((159, 364, 479, 608), (1360, 364, 479, 608), (763, 398, 485, 487), (700, 520, 140, 200), (1150, 520, 160, 200), (80, 80, 270, 260)): hole[y:y + rh, x:x + rw] = True      # cards, target, the L / R markers, the baked head that sticks out of the banner circle
def harmonic(img, unknown, f=4):
    sh, sw = h // f, w // f; um = cv2.resize(unknown.astype(np.uint8), (sw, sh), interpolation=cv2.INTER_NEAREST).astype(bool)
    um = cv2.dilate(um.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    small = cv2.resize(img, (sw, sh), interpolation=cv2.INTER_AREA); idx = -np.ones((sh, sw), int); ys, xs = np.where(um); idx[um] = np.arange(len(ys))
    n = len(ys); A = sp.lil_matrix((n, n)); b = np.zeros((n, 3))
    for k, (y, x) in enumerate(zip(ys, xs)):
        nb = [(y + dy, x + dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= y + dy < sh and 0 <= x + dx < sw]
        A[k, k] = len(nb)
        for yy_, xx_ in nb:
            if um[yy_, xx_]: A[k, idx[yy_, xx_]] = -1
            else: b[k] += small[yy_, xx_]
    A = A.tocsr(); out = small.copy()
    for c in range(3): out[ys, xs, c] = spl.spsolve(A, b[:, c])
    return cv2.resize(out, (w, h), interpolation=cv2.INTER_CUBIC)
plate = m106.astype(np.float32); fill = harmonic(plate, hole); plate[hole] = fill[hole]
f = cv2.GaussianBlur(hole.astype(np.float32), (15, 15), 0)[..., None]; plate = np.clip(plate * (1 - f) + fill * f, 0, 255)
g = np.random.default_rng(5).normal(0, 1.3, (h, w, 1)).astype(np.float32); plate = np.clip(plate + g * f, 0, 255)
cv2.imwrite(R + '/assets/ui/cal_plate.jpg', plate.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])

# tabs (5th highlighted), target, "Complete!" ribbon at scale .52
sc = lambda im: cv2.resize(im, None, fx=SC, fy=SC, interpolation=cv2.INTER_AREA)
cv2.imwrite(OUT + 'tabs.png', sc(rd('109.png'))); cv2.imwrite(OUT + 'target.png', sc(rd('110.png')))
rib = rd('111.webp'); ys, xs = np.where(rib[..., 3] > 20); rib = rib[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; cv2.imwrite(OUT + 'complete.png', sc(rib))
# cards without the "연결됨" pill (the calibration mock shows the card only)
for key in ('L1', 'R1'):
    for suf in ('', '_p2'):
        t = cv2.imread(f'{R}/assets/ui/conn/2p_{key}{suf}.png', -1)[:505]; cv2.imwrite(f'{OUT}card_{key}{suf}.png', t)

# hand illustrations: cut out of the old instruction popups (white / black / saturated pixels of the big connected blobs)
for side in 'LR':
    for st in ('right', 'up', 'aim'):
        im = cv2.imread(f'{R}/tools/mock_cal/cal_{side}_{st}.jpg'); reg = im[330:960, 560:1460].copy()
        hsv = cv2.cvtColor(reg, cv2.COLOR_BGR2HSV); mn = reg.min(axis=2); mx_ = reg.max(axis=2)
        m = ((mn >= 243) | (mx_ <= 95) | ((hsv[..., 1] > 120) & (hsv[..., 2] > 90))).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); lab, n = ndimage.label(m); sizes = ndimage.sum(m, lab, range(1, n + 1)); keep = np.zeros_like(m)
        for i, szz in enumerate(sizes, 1):
            if szz > 3000: keep |= (lab == i).astype(np.uint8)
        keep = ndimage.binary_fill_holes(keep).astype(np.uint8); keep = cv2.erode(keep, np.ones((3, 3), np.uint8)); a = cv2.GaussianBlur(keep.astype(np.float32), (5, 5), 0)
        rgba = np.dstack([reg, (a * 255).astype(np.uint8)]); yy_, xx_ = np.where(a > .3); rgba = rgba[yy_.min():yy_.max() + 1, xx_.min():xx_.max() + 1]
        # drop the pink popup frame line that can survive at the bottom: rows where >85 % of the width is opaque and thin
        rows = (rgba[..., 3] > 60).sum(axis=1); bad = np.where(rows > 0.85 * rgba.shape[1])[0]
        if len(bad): rgba = rgba[:bad.min()]
        yy_, xx_ = np.where(rgba[..., 3] > 60); rgba = rgba[:, xx_.min():xx_.max() + 1]
        cv2.imwrite(f'{OUT}ill_{side}_{st}.png', rgba)
print('part 2 done')
