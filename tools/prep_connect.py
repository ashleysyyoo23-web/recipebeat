#!/usr/bin/env python3
"""Joy-Con connect screen: clean plate (no cards) + card sprites cut to their on-screen size.
Inputs: tools/mock/95 (1P not connected) 96 (1P connected) 98 (2P not connected) 99 (2P connected) and the card PNGs in IMG_DIR.
Outputs: assets/ui/conn_plate.jpg, assets/ui/conn/*.png"""
import cv2, numpy as np, os, scipy.sparse as sp, scipy.sparse.linalg as spl
H = os.path.dirname(os.path.abspath(__file__)); R = H + '/..'; M = lambda n: cv2.imread(f'{H}/mock/{n}.webp')
IMG = '/private/tmp/claude-501/-Users-horong-RecipeBeat/1416f187-d102-4572-b1e5-15378ed4598b/images/'
os.makedirs(R + '/assets/ui/conn', exist_ok=True)
m95, m96, m98, m99 = M(95), M(96), M(98), M(99); h, w = m95.shape[:2]

# ---- card rects (x, y, w, h) measured by template matching
RECT = {'1p0': [(472, 281, 502, 658), (985, 281, 502, 658)], '1p1': [(467, 282, 512, 657), (980, 282, 512, 657)],
        '2p0': [(100, 355, 444, 582), (553, 355, 444, 582), (1030, 355, 444, 582), (1482, 355, 444, 582)],
        '2p1': [(97, 353, 451, 579), (549, 353, 451, 579), (1024, 353, 451, 579), (1475, 353, 451, 579)]}

# ---- plate: take every pixel that is not under a card in mock 95 or mock 98, fill the rest harmonically
def hole(rects, px=30, pt=46, pb=26):        # generous: the cards cast soft glows / shadows slightly outside their sprite box
    m = np.zeros((h, w), bool)
    for x, y, rw, rh in rects: m[max(0, y - pt):y + rh + pb, max(0, x - px):x + rw + px] = True
    return m
h95, h98 = hole(RECT['1p0'], 10, 22, 14), hole(RECT['2p0'])   # mock 95 is only ever used outside its (tight) hole, so its pad stays small (keeps the right music note intact)
plate = m95.astype(np.float32).copy(); use98 = h95 & ~h98; plate[use98] = m98[use98]
unk = h95 & h98
# solve Laplace(u)=0 on the unknown set at 1/4 resolution, then upsample and blend
def harmonic(img, unknown, f=4):
    sh, sw = h // f, w // f; um = cv2.resize(unknown.astype(np.uint8), (sw, sh), interpolation=cv2.INTER_NEAREST).astype(bool)
    um = cv2.dilate(um.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    small = cv2.resize(img, (sw, sh), interpolation=cv2.INTER_AREA); idx = -np.ones((sh, sw), int); ys, xs = np.where(um); idx[um] = np.arange(len(ys))
    n = len(ys); A = sp.lil_matrix((n, n)); b = np.zeros((n, 3))
    for k, (y, x) in enumerate(zip(ys, xs)):
        nb = [(y + dy, x + dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= y + dy < sh and 0 <= x + dx < sw]
        A[k, k] = len(nb)
        for yy, xx in nb:
            if um[yy, xx]: A[k, idx[yy, xx]] = -1
            else: b[k] += small[yy, xx]
    A = A.tocsr(); out = small.copy()
    for c in range(3): out[ys, xs, c] = spl.spsolve(A, b[:, c])
    return cv2.resize(out, (w, h), interpolation=cv2.INTER_CUBIC)
fill = harmonic(plate, unk)
plate[unk] = fill[unk]                       # never let the original card pixels bleed through the soft edge
f = cv2.GaussianBlur(unk.astype(np.float32), (15, 15), 0)[..., None]
plate = np.clip(plate * (1 - f) + fill * f, 0, 255)
# a little grain so the filled area does not look flat next to the rendered original
rng = np.random.default_rng(3); g = rng.normal(0, 1.4, (h, w, 1)).astype(np.float32); plate = np.clip(plate + g * f, 0, 255)
cv2.imwrite(R + '/assets/ui/conn_plate.jpg', plate.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
print('plate done')

# ---- card sprites at their exact on-screen size
SRC = {'L0': 101, 'R0': 102, 'L1': 103, 'R1': 104}
SC = {'1p0': .52, '1p1': .59, '2p0': .46, '2p1': .52}
def load(n): return cv2.imread(f'{IMG}{n}.png', cv2.IMREAD_UNCHANGED)
def scaled(key, mode): s_ = SC[mode + key[1]]; im = load(SRC[key]); return cv2.resize(im, None, fx=s_, fy=s_, interpolation=cv2.INTER_AREA)
for mode in ('1p', '2p'):
    for key in SRC:
        if key[1] == '0' or True:
            im = scaled(key, mode); cv2.imwrite(f'{R}/assets/ui/conn/{mode}_{key}.png', im)
# ---- P2 badge: only the glyph that differs ("1" -> "2") is replaced; everything else of the sprite stays untouched
def glyph_patch(key, ia, ib):
    xa, ya, rw, rh = RECT['2p0'][ia]; xb, yb, _, _ = RECT['2p0'][ib]
    A = m98[ya:ya + rh, xa:xa + rw].astype(int); B = m98[yb:yb + rh, xb:xb + rw].astype(int)
    d = (np.abs(A - B).sum(axis=2) > 160); box = np.zeros_like(d); box[:100, :170] = True; d &= box
    n, lab, st, _ = cv2.connectedComponentsWithStats(d.astype(np.uint8)); keep = np.zeros_like(d)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= 25: keep |= lab == i
    keep = cv2.dilate(keep.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=1).astype(bool)
    ys, xs = np.where(keep); print('glyph', key, xs.min(), ys.min(), xs.max(), ys.max(), int(keep.sum()))
    return keep, B
G = {'L': glyph_patch('L', 0, 2), 'R': glyph_patch('R', 1, 3)}
for key in ('L0', 'R0'):
    keep, B = G[key[0]]; base = scaled(key, '2p').copy(); use = keep & (base[..., 3] > 235); base[use, :3] = B[use]
    cv2.imwrite(f'{R}/assets/ui/conn/2p_{key}_p2.png', base)
def to_orange(bgr):
    hsv = cv2.cvtColor(bgr[..., :3], cv2.COLOR_BGR2HSV).astype(np.float32)
    hh = hsv[..., 0] * 2; pink = ((hh > 300) | (hh < 12)) & (hsv[..., 1] > 110) & (hsv[..., 2] > 120)
    hsv[..., 0][pink] = 5; o = bgr.copy(); o[..., :3] = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR); return o
for key in ('L1', 'R1'):
    keep, B = G[key[0]]; base = scaled(key, '2p').copy(); H1, W1 = base.shape[:2]
    k2 = cv2.resize(keep.astype(np.uint8), (W1, H1), interpolation=cv2.INTER_NEAREST).astype(bool)
    B2 = cv2.resize(B.astype(np.uint8), (W1, H1), interpolation=cv2.INTER_CUBIC)
    use = k2 & (base[..., 3] > 235); base[use, :3] = B2[use]
    cv2.imwrite(f'{R}/assets/ui/conn/2p_{key}_p2.png', to_orange(base))
print('sprites done')
