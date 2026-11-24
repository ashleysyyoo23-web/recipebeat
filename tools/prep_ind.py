#!/usr/bin/env python3
"""Induction stage (v2) assets from tools/mock_oven/i_*.png -> assets/ui/ov/ind_*"""
import numpy as np, cv2, os
M = 'tools/mock_oven/'; OUT = 'assets/ui/ov/'
rd = lambda n: cv2.imread(M + n + '.png', -1)
def save_jpg(n, im): cv2.imwrite(OUT + n + '.jpg', im[..., :3], [cv2.IMWRITE_JPEG_QUALITY, 92])
clean = rd('i_clean')[..., :3]
# intro plate: the mock with its score board replaced by the clean render underneath
intro = rd('i_intro')[..., :3].copy(); intro[26:180, 1495:1965] = clean[26:180, 1495:1965]; save_jpg('ind_intro', intro)
save_jpg('ind_play', clean)
# HOW TO PLAY: remove the faint score board (vertical interpolation)
how = rd('i_how')[..., :3].astype(np.float32); a = how[22, 1495:1965]; b = how[178, 1495:1965]
t = ((np.arange(28, 176) - 22) / 156.)[:, None, None]; how[28:176, 1495:1965] = a[None] * (1 - t) + b[None] * t; save_jpg('ind_how', how.astype(np.uint8))
# scan / done plate: the clean render zoomed 1.05x (x' = 1.05x - 64, y' = 1.05y + 9) with the surroundings defocused like in the mock
Mx = np.float32([[1.05, 0, -64], [0, 1.05, 9]]); z = cv2.warpAffine(clean, Mx, (2000, 1125), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
bl = cv2.GaussianBlur(z, (0, 0), 20); mask = np.zeros((1125, 2000), np.float32); cv2.rectangle(mask, (336, 116), (1634, 1082), 1, -1); mask = cv2.GaussianBlur(mask, (0, 0), 6)[..., None]
sc = (z * mask + bl * (1 - mask)); vg = np.ones((1125, 2000), np.float32); yy, xx = np.mgrid[:1125, :2000]; vg = 1 - .22 * (np.hypot((xx - 1000) / 1100., (yy - 560) / 700.) ** 2)
sc = (sc * vg[..., None]).clip(0, 255).astype(np.uint8); save_jpg('ind_scan_bg', sc)
# banner (yellow band + induction badge) cut from the intro mock. wall orange (B~0) is told apart from the text/ring orange (B>=24)
mi = rd('i_intro')[..., :3].astype(int); R, G, B = mi[..., 2], mi[..., 1], mi[..., 0]
yellow = (R > 238) & (G > 208) & (B < 95); white = (R > 238) & (G > 238) & (B > 238); tcol = (R > 215) & (G > 55) & (G < 112) & (B >= 24) & (B < 75)
sub = np.zeros(yellow.shape, bool); sub[28:255, 0:975] = True; X = np.arange(2000)[None, :]
band = np.column_stack(np.where(yellow & sub & (X > 215)))[:, ::-1].astype(np.int32); circ = np.column_stack(np.where((yellow | white | tcol) & sub & (X < 232)))[:, ::-1].astype(np.int32)
ypts = np.column_stack(np.where(yellow & sub & (X < 232)))[:, ::-1].astype(np.float32); (ccx, ccy), cr = cv2.minEnclosingCircle(ypts)
mask = np.zeros((1125, 2000), np.uint8); cv2.fillConvexPoly(mask, cv2.convexHull(band), 255); cv2.circle(mask, (int(ccx), int(ccy)), int(cr), 255, -1)
tx = (tcol | white) & sub & (X > 215); tx = cv2.morphologyEx(tx.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
core = cv2.dilate((tcol & sub & (X > 215)).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
nl_, lab_, st_, _ = cv2.connectedComponentsWithStats(core)
for i_ in range(1, nl_):
    if st_[i_, cv2.CC_STAT_AREA] < 300: core[lab_ == i_] = 0
halo = cv2.dilate(core, np.ones((3, 3), np.uint8), iterations=5)
mask = np.maximum(mask, (tx & halo) * 255); mask = np.maximum(mask, core * 255); mask = cv2.GaussianBlur(mask, (3, 3), 0)
ys, xs = np.where(mask > 8); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
cv2.imwrite(OUT + 'banner_ind.png', np.dstack([rd('i_intro')[y0:y1, x0:x1, :3], mask[y0:y1, x0:x1]])); print('banner_ind', x0, y0, x1 - x0, y1 - y0)
print('ok')
# ---- "Miss!" ribbon cut from the miss mock (purple + white pixels) ----
mm = rd('i_miss')[..., :3].astype(int); R, G, B = mm[..., 2], mm[..., 1], mm[..., 0]
sub = np.zeros(R.shape, bool); sub[380:730, 500:1480] = True
purple = (B > R + 18) & (B > G + 25) & (B > 140) & sub; white = (R > 235) & (G > 235) & (B > 235) & sub
pp = (purple | white).astype(np.uint8); pp = cv2.morphologyEx(pp, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)); pp = cv2.dilate(pp, np.ones((5, 5), np.uint8), iterations=1)
nl, lab, st, _ = cv2.connectedComponentsWithStats(pp); big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])); mk = (lab == big).astype(np.uint8) * 255
mk = cv2.GaussianBlur(cv2.morphologyEx(mk, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8)), (3, 3), 0)
ys, xs = np.where(mk > 8); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
cv2.imwrite(OUT + 'b_miss.png', np.dstack([rd('i_miss')[y0:y1, x0:x1, :3], mk[y0:y1, x0:x1]])); print('b_miss', x0, y0, x1 - x0, y1 - y0)

# ---- text-free card bases (from the oven cards) so every dish can have its own text ----
def blank(src, name, whites, creams, fills):
    im = (cv2.imread(OUT + 'card_analyze.png', -1) if src == 'card_analyze' else rd(src)).copy(); h, w = im.shape[:2]
    for (x0, y0, x1, y1) in whites: im[y0:y1, x0:x1, :3] = (255, 255, 255)
    mask = np.zeros((h, w), np.uint8)
    for (x0, y0, x1, y1) in creams: mask[y0:y1, x0:x1] = 255
    if mask.any(): im[..., :3] = cv2.inpaint(im[..., :3], mask, 8, cv2.INPAINT_TELEA)
    for (x0, y0, x1, y1, col) in fills: im[y0:y1, x0:x1, :3] = col
    cv2.imwrite(OUT + name + '.png', im)
pink_ribbon = rd('card_done')[1215, 1130, :3].tolist()
blank('card_done', 'card_done_blank', [(250, 608, 830, 785), (975, 612, 1370, 785)], [(185, 180, 770, 390), (195, 925, 720, 1005)], [(318, 1155, 1100, 1272, pink_ribbon)])
blank('card_analyze', 'card_analyze_blank', [(222, 528, 745, 622)], [(160, 185, 760, 392), (460, 818, 985, 895)], [])
print('cards blank ok', pink_ribbon)

# the "온도" pill label of the done card is replaced by a live "화력" label: wipe the white text out of that pill
dn = cv2.imread(OUT + 'card_done_blank.png', -1); sub = dn[505:600, 255:420, :3].astype(int)
wm = ((sub[..., 0] > 215) & (sub[..., 1] > 190) & (sub[..., 2] > 190)).astype(np.uint8)
# only the inside of the pill (pink body), not its white-ish rim: erode the pill body mask first
pill = ((sub[..., 2] > 200) & (sub[..., 1] < 120)).astype(np.uint8); pill = cv2.morphologyEx(pill, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8)); pill = cv2.erode(pill, np.ones((9, 9), np.uint8))
wm = cv2.dilate(wm & pill, np.ones((5, 5), np.uint8), iterations=2) & cv2.dilate(pill, np.ones((9, 9), np.uint8))
full = np.zeros(dn.shape[:2], np.uint8); full[505:600, 255:420] = wm * 255
dn[..., :3] = cv2.inpaint(dn[..., :3], full, 6, cv2.INPAINT_TELEA); cv2.imwrite(OUT + 'card_done_blank.png', dn); print('pill wiped')
