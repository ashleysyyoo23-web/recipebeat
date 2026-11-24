#!/usr/bin/env python3
"""Clean serving-counter plate: removes the cloche, glove/arm, fish, steam and the baked ribbon-less effects from the two mockups
(tools/serve_open_orig.jpg / serve_closed_orig.jpg) -> assets/ui/serve_bg.jpg  (empty white plate on the counter)."""
import cv2, numpy as np, os
H = os.path.dirname(os.path.abspath(__file__))
op = cv2.imread(H + '/serve_open_orig.jpg'); cl = cv2.imread(H + '/serve_closed_orig.jpg'); h, w = op.shape[:2]
out = op.astype(np.float32); opf = op.astype(np.float32); clf = cl.astype(np.float32)

def poly(pts): m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [np.array(pts, np.int32)], 255); return m
def ell(cx, cy, a, b): m = np.zeros((h, w), np.uint8); cv2.ellipse(m, (cx, cy), (a, b), 0, 0, 360, 255, -1); return m

# --- what is in the way in the OPEN frame: lifted dome + hand + arm (+ steam, exclamation marks, sparkles)
m_open = (poly([(740, 420), (800, 300), (1000, 240), (1210, 150), (1500, 140), (1960, 0), (2000, 0), (2000, 400), (1600, 380), (1500, 600), (1470, 760), (1380, 770), (1100, 740), (760, 720)])
          | poly([(590, 480), (770, 480), (770, 700), (590, 700)]) | poly([(595, 720), (760, 720), (760, 850), (595, 850)])
          | poly([(1290, 735), (1480, 735), (1480, 870), (1290, 870)]) | poly([(770, 590), (1260, 590), (1260, 775), (770, 775)]))
# --- what is in the way in the CLOSED frame: ribbon, dome, plate, glove, exclamation marks, sparkles
occ_c = (poly([(50, 40), (1400, 20), (1400, 215), (50, 290)]) | ell(1000, 660, 440, 330) | poly([(560, 760), (1440, 760), (1440, 975), (560, 975)])
         | poly([(860, 880), (1400, 880), (1400, 1125), (860, 1125)]) | poly([(570, 390), (740, 390), (740, 620), (570, 620)]) | poly([(1270, 400), (1470, 400), (1470, 610), (1270, 610)])
         | poly([(730, 340), (840, 340), (840, 460), (730, 460)]) | poly([(1390, 700), (1520, 700), (1520, 830), (1390, 830)]))
# the open frame also has its own ribbon at the upper left: not touched here (the game draws its ribbon over it)
take_c = (m_open > 0) & (occ_c == 0)
out[take_c] = clf[take_c]
gap = (m_open > 0) & (occ_c > 0)

# --- gap: vertical wall stripes (copy rows from a clean row of the closed frame, with a per-row brightness gain), then counter/cabinet by horizontal blend
ys, xs = np.mgrid[0:h, 0:w]
wall = gap & (ys < 690)
cols = np.where(wall.any(axis=0))[0]
for x in cols:
    rows = np.where(wall[:, x])[0]
    out[rows, x] = clf[320, x]                       # stripes are vertical: the colour of a column is constant down the wall
low = gap & (ys >= 690)
low[775:] = False
for y in range(690, 775):
    r = np.where(low[y])[0]
    if r.size == 0: continue
    xl, xr = r.min() - 1, r.max() + 1
    L = out[y, max(0, xl - 8):xl].mean(axis=0); R = out[y, xr:xr + 8].mean(axis=0)
    t = ((np.arange(xl + 1, xr) - xl) / max(1, xr - xl))[:, None]
    out[y, xl + 1:xr] = L * (1 - t) + R * t

# --- small sparkles left over beside the plate: cabinet colour (row-wise) outside the plate
img0 = np.clip(out, 0, 255).astype(np.uint8)
outer = ell(1000, 911, 396, 138)
spk_mask = np.zeros((h, w), np.uint8)
for (x0, x1, y0, y1, refx) in ((585, 720, 772, 872, 566), (1285, 1490, 772, 872, 1508)):
    for y in range(y0, y1):
        xs_ = np.arange(x0, x1); sel = xs_[outer[y, x0:x1] == 0]
        if sel.size == 0: continue
        out[y, sel] = img0[y, refx:refx + 12].mean(axis=0); spk_mask[y, sel] = 255
# --- fish / lemon / rice / parsley on the plate: fill with plate white inside the plate, cabinet colour outside it
img = np.clip(out, 0, 255).astype(np.uint8)
inner = ell(1000, 909, 350, 121); inner[:770] = 0
parsley = poly([(1050, 752), (1340, 752), (1340, 845), (1050, 845)])
outside = (parsley > 0) & (outer == 0)
for y in range(750, 842):
    r = np.where(outside[y])[0]
    if r.size == 0: continue
    ref = img0[y, 1505:1520].mean(axis=0)
    img[y, r] = ref
for y in range(770, 1030):
    r = np.where(inner[y] > 0)[0]
    if r.size < 20: continue
    xl, xr = r.min(), r.max(); base = np.array([238, 240, 244], np.float32); shade = 1.0 - 0.06 * (y - 880) / 130.0
    img[y, xl:xr + 1] = np.clip(base * shade, 0, 255)
rimband = poly([(700, 770), (1340, 770), (1340, 815), (700, 815)]) & outer & (255 - inner)
rimband = rimband | (poly([(1180, 800), (1345, 800), (1345, 850), (1180, 850)]) & outer & (255 - inner))
img[rimband > 0] = np.array([232, 236, 240], np.uint8)     # back rim of the plate where the fish tail / parsley were
mask = cv2.dilate(inner | parsley | rimband, np.ones((9, 9), np.uint8))
img = cv2.GaussianBlur(img, (0, 0), .6)
# soften seams of the replaced areas
changed = (m_open > 0) | (mask > 0) | (spk_mask > 0)
mm = cv2.GaussianBlur(changed.astype(np.float32), (21, 21), 0)[..., None]
final = np.clip(op * (1 - mm) + img * mm, 0, 255).astype(np.uint8)
cv2.imwrite(H + '/../assets/ui/serve_bg.jpg', final, [cv2.IMWRITE_JPEG_QUALITY, 95, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
