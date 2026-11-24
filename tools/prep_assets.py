#!/usr/bin/env python3
"""Builds assets/ui and assets/sprites from the 56 UI mockups in tools/mock/.
Mockups are 2000x1125. Mapping (see README): 1-20 batch1, 21-36 batch2, 37-56 batch3.
Run:  python3 tools/prep_assets.py
"""
import cv2, numpy as np, os, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
M = os.path.join(HERE, 'mock') + '/'
O = os.path.join(HERE, '..', 'assets', 'ui') + '/'
SP = os.path.join(HERE, '..', 'assets', 'sprites') + '/'
os.makedirs(O, exist_ok=True); os.makedirs(SP, exist_ok=True)

def L(n): return cv2.imread(f'{M}{n}.webp')
def save(name, img, q=92): cv2.imwrite(O + name + '.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, q])
def savea(name, img): cv2.imwrite(SP + name + '.png', img)
def cmask(shape, cx, cy, r):
    m = np.zeros(shape[:2], np.uint8); cv2.circle(m, (int(cx), int(cy)), int(r), 255, -1); return m
def rmask(shape, x0, y0, x1, y1):
    m = np.zeros(shape[:2], np.uint8); m[y0:y1, x0:x1] = 255; return m
def inp(img, mask, r=6): return cv2.inpaint(img, mask, r, cv2.INPAINT_TELEA)
def feather(mask, k=21):
    return cv2.GaussianBlur(mask.astype(np.float32) / 255, (k, k), 0)[..., None]
def blend(dst, src, mask255, k=21):
    f = feather(mask255, k)
    return (dst * (1 - f) + src * f).astype(np.uint8)

# ---------- 1. static screens (used 1:1 as full-frame backgrounds) ----------
STATIC = {
  'title': 20, 'count': 1,
  'man1': 2, 'man2': 3, 'man3': 4, 'man4': 21,
  'conn_pop': 24, 'conn_none': 22, 'conn_L': 23, 'conn_both': 37,
  'cal_L_right': 5, 'cal_L_up': 6, 'cal_L_aim': 7, 'cal_L_center': 41,
  'cal_R_right': 8, 'cal_R_up': 25, 'cal_R_aim': 40,
  'fr_closed': 11, 'fr_knock': 14, 'fr_pull': 45, 'fr_pick': 50, 'fr_open': 9, 'fr_done': 49,
  'ins_chop': 12, 'ins_insert': 32, 'ins_season': 48, 'ins_induction': 15, 'ins_oven': 36,
  'insert': 47, 'season': 51, 'serve_closed': 54, 'serve_open': 55, 'result': 56,
  'menu_src': 44, 'menu_pop': 43,
}
for k, n in STATIC.items(): save(k, L(n))

# ---------- 2. connect screen: right-only state (composite) ----------
a = L(22).copy(); b = L(37)
a[285:905, 1015:1600] = b[285:905, 1015:1600]
save('conn_R', a)

# ---------- 3. calibration base: markers removed ----------
im = L(26)
m = cmask(im.shape, 652, 559, 68) | cmask(im.shape, 1347, 559, 68)
save('cal_base', inp(im, m, 8))

# ---------- 4. chop background: 31 with the "PERFECT" word replaced from 30 ----------
a = L(31).astype(np.float32); b = L(30).astype(np.float32)
ref = (slice(770, 835), slice(20, 400))
gain = a[ref].mean(axis=(0, 1)) / b[ref].mean(axis=(0, 1))
b2 = np.clip(b * gain, 0, 255)
mk = rmask(a.shape, 30, 598, 570, 745)
f = feather(mk, 41)
chop = (a * (1 - f) + b2 * f).astype(np.uint8)
save('chop', chop)

# ---------- 5. induction background (19): cursors, pot and PERFECT removed ----------
im = L(19)
pot_src = im.copy()
im = inp(im, cmask(im.shape, 242, 490, 64), 6)           # L cursor
im = inp(im, cmask(im.shape, 1088, 340, 64), 6)          # R cursor
hob = np.median(im[385:420, 700:1000].reshape(-1, 3), axis=0).astype(np.uint8)
potm = cmask(im.shape, 750, 660, 262) | rmask(im.shape, 470, 560, 1030, 760)
potm[:375] = 0
im[potm > 0] = hob
cv2.circle(im, (750, 657), 165, (98, 98, 104), 4, cv2.LINE_AA)   # left burner ring
disc = np.median(im[560:600, 1260:1320].reshape(-1, 3), axis=0).astype(np.uint8)
cv2.circle(im, (1290, 657), 150, tuple(int(x) for x in disc), -1, cv2.LINE_AA)  # kill PERFECT text
save('induction', im)
# pot sprite (cut from the same frame, before removal)
pm = (np.abs(pot_src.astype(int) - hob.astype(int)).sum(axis=2) > 40).astype(np.uint8) * 255
lim = cmask(pm.shape, 750, 660, 262) | rmask(pm.shape, 470, 560, 1030, 760)
pm = pm & lim
pm = cv2.morphologyEx(pm, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(pm)
keep = np.zeros_like(pm)
for i in range(1, n):
    if st[i, cv2.CC_STAT_AREA] > 8000: keep[lab == i] = 255
keep = cv2.GaussianBlur(keep, (5, 5), 0)
x0, y0, x1, y1 = 440, 400, 1040, 920
rgba = np.dstack([pot_src[y0:y1, x0:x1], keep[y0:y1, x0:x1]])
savea('pot', rgba)

# ---------- 6. oven background (35): green arrow/arc, cursor and captions removed ----------
im = L(35); hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
green = ((hsv[..., 0] > 45) & (hsv[..., 0] < 75) & (hsv[..., 1] > 120) & (hsv[..., 2] > 120)).astype(np.uint8) * 255
yy, xx = np.mgrid[:im.shape[0], :im.shape[1]]
outside = ((xx - 1031) ** 2 + (yy - 590) ** 2) > 300 ** 2
green = green & (outside.astype(np.uint8) * 255)
green[900:] = 0
green = cv2.dilate(green, np.ones((9, 9), np.uint8))
im = inp(im, green, 7)
im = inp(im, cmask(im.shape, 512, 458, 64), 7)   # R cursor
im = inp(im, rmask(im.shape, 700, 940, 1330, 1065), 9)  # progress bar + caption
save('oven', im)

# ---------- 7. AI-scan backgrounds (52 = induction hob, 53 = oven) ----------
for name, n, pill in (('scan_ind', 52, (125, 360, 400, 428)), ('scan_ovn', 53, (125, 400, 430, 470))):
    im = L(n)
    mk = rmask(im.shape, 80, 572, 960, 610) | rmask(im.shape, *pill)
    save(name, inp(im, mk, 8))

# ---------- 8. menu background (44): chick, ring, fish and glow removed ----------
im = L(44).astype(np.float32)
H, W = im.shape[:2]
out = im.copy()
# wall behind the fish: replicate a clean row and apply a vertical gradient taken from a clean band
band = slice(1450, 1590)
row0 = 258
for y in range(262, 470):
    ratio = im[y, band].mean(axis=0) / np.maximum(im[row0, band].mean(axis=0), 1)
    out[y, 1030:1445] = im[row0, 1030:1445] * ratio
# counter top under the fish: low-frequency = linear blend between the clean left/right ends, high-frequency = wood grain from a mirrored clean tile
def lerp_fill(img, y0, y1, x0, x1, donor, pad=10):
    reg = img[y0:y1, x0:x1].copy(); h, w = reg.shape[:2]
    cl = img[y0:y1, x0 - pad:x0].mean(axis=1, keepdims=True); cr = img[y0:y1, x1:x1 + pad].mean(axis=1, keepdims=True)
    t = np.linspace(0, 1, w)[None, :, None]
    base = cl * (1 - t) + cr * t
    dn = donor[:h, :w].astype(np.float32); tex = dn - cv2.GaussianBlur(dn, (0, 0), 14)
    out_ = np.clip(base + tex * .9, 0, 255); img[y0:y1, x0:x1] = out_
src = im[472:562, 1412:1612][:, ::-1]
tile = np.concatenate([src, src[:, ::-1], src], axis=1)
lerp_fill(out, 472, 562, 1040, 1448, tile, 16)
# --- counter front + floor where the chick stood: clone clean donors, then seam-blend ---
out = np.clip(out, 0, 255).astype(np.uint8); src8 = im.astype(np.uint8)
# 1) drawer fronts: rebuild x 1105..1420 as  [right end of a drawer][post][drawer][post][left end of a drawer]
strip = out.copy()
d_face = cv2.resize(src8[566:702, 987:1160], (205, 136))            # a clean drawer face
strip[566:702, 1182:1387] = d_face
strip[566:702, 1105:1182] = src8[566:702, 1488:1565]                  # a drawer's right end + post (from the right drawer)
strip[566:702, 1387:1422] = src8[566:702, 1388:1423]                  # post + left end of the right drawer (untouched donor)
out = blend(out, strip, rmask(out.shape, 1105, 560, 1422, 704), 9)
# 2) floor under the chick: seamless clone of clean floor from the right
donor = src8[716:850, 1440:1790].copy()
out = out.astype(np.float32); lerp_fill(out, 716, 850, 1100, 1425, donor, 14); out = np.clip(out, 0, 255).astype(np.uint8)
out[690:716, 1095:1430] = blend(out[690:716, 1095:1430], np.repeat(out[716:717, 1095:1430], 26, axis=0), np.full((26, 335), 255, np.uint8), 15)
# 3) stray yellow / dark remnants of the chick body inside the counter band
hs2 = cv2.cvtColor(out, cv2.COLOR_BGR2HSV)
band = np.zeros(out.shape[:2], np.uint8); band[540:720, 1095:1430] = 255
junk = (((hs2[..., 0] >= 18) & (hs2[..., 0] <= 36) & (hs2[..., 1] > 120) & (hs2[..., 2] > 160)) | ((hs2[..., 2] < 115) & (hs2[..., 1] < 70))).astype(np.uint8) * 255
band[705:720, :] = 255
junk2 = ((hs2[..., 1] < 118) & (hs2[..., 2] < 175)).astype(np.uint8) * 255; b2 = np.zeros_like(band); b2[560:704, 1100:1430] = 255
junk = cv2.dilate((junk & band) | (junk2 & b2), np.ones((9, 9), np.uint8))
out = inp(out, junk, 6)
hsv_ = cv2.cvtColor(out, cv2.COLOR_BGR2HSV)
ring = ((hsv_[..., 0] > 160) & (hsv_[..., 0] <= 180) & (hsv_[..., 1] > 40) & (hsv_[..., 2] > 150)).astype(np.uint8) * 255
ring[:690] = 0; ring[860:] = 0; ring[:, :780] = 0; ring[:, 1450:] = 0
out = inp(out, cv2.dilate(ring, np.ones((13, 13), np.uint8)), 9)
save('menu_bg', out)

# ---------- 9. sprites ----------
def key_sprite(img, box, lo=100, hi=150, minarea=3000):
    x0, y0, x1, y1 = box
    c = img[y0:y1, x0:x1]
    v = cv2.cvtColor(c, cv2.COLOR_BGR2HSV)[..., 2].astype(np.float32)
    a = np.clip((v - lo) / (hi - lo), 0, 1)
    m = (a > .5).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    keep = np.zeros_like(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > minarea: keep[lab == i] = 1
    keep = cv2.dilate(keep, np.ones((3, 3), np.uint8))
    alpha = (a * keep * 255).astype(np.uint8)
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
    return np.dstack([c, alpha])

savea('chick_knife', key_sprite(L(43), (640, 180, 1330, 740)))
savea('chick_fish', key_sprite(L(49), (640, 150, 1330, 740)))

def ell_sprite(img, box, pad=6):
    x0, y0, x1, y1 = box
    c = img[y0:y1, x0:x1]
    h, w = c.shape[:2]
    m = np.zeros((h, w), np.uint8)
    cv2.ellipse(m, (w // 2, h // 2), (w // 2 - pad, h // 2 - pad), 0, 0, 360, 255, -1)
    m = cv2.GaussianBlur(m, (15, 15), 0)
    return np.dstack([c, m])

fr = L(9)
ING = {  # name: crop box in fridge-open mockup
  'zucchini': (660, 380, 950, 535), 'tofu': (1005, 395, 1335, 545),
  'pork': (635, 605, 990, 770), 'mackerel': (1010, 600, 1365, 765),
  'lettuce': (660, 795, 945, 975), 'paprika': (1050, 820, 1320, 975),
}
for k, b in ING.items(): savea('ing_' + k, ell_sprite(fr, b))

# ---------- 10. count screen without the "!" badge + badge sprite + dish photos for the menu card ----------
im = L(1); hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
box = (190, 372, 435, 612)
sub = im[box[1]:box[3], box[0]:box[2]]
bg = np.array([226, 238, 246], np.float32)   # cream paper (BGR) sampled by eye; refined by the saturation test below
hs = cv2.cvtColor(sub, cv2.COLOR_BGR2HSV)
hh = hs[..., 0]
m = ((((hh >= 18) & (hh <= 36)) | ((hh >= 158) & (hh <= 178))) & (hs[..., 1] > 90) & (hs[..., 2] > 140)).astype(np.uint8) * 255
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
big = np.zeros_like(m)
for i in range(1, n):
    if st[i, cv2.CC_STAT_AREA] > 4000: big[lab == i] = 255
cnts, _ = cv2.findContours(big, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
fill = np.zeros_like(big); cv2.drawContours(fill, cnts, -1, 255, -1)
al = cv2.GaussianBlur(fill, (5, 5), 0)
savea('badge', np.dstack([sub, al]))
full = np.zeros(im.shape[:2], np.uint8); full[box[1]:box[3], box[0]:box[2]] = cv2.dilate(fill, np.ones((9, 9), np.uint8))
save('count_nob', inp(im, full, 9))
# dish photos
d44 = L(44)
def ell(img, cx, cy, rx, ry):
    h, w = img.shape[:2]; c = img[cy - ry:cy + ry, cx - rx:cx + rx].copy()
    mk = np.zeros(c.shape[:2], np.uint8); cv2.ellipse(mk, (rx, ry), (rx - 3, ry - 3), 0, 0, 360, 255, -1); mk = cv2.GaussianBlur(mk, (7, 7), 0)
    return np.dstack([c, mk])
savea('dish_gd', ell(d44, 612, 492, 245, 125))
d52 = L(52)
savea('dish_jy', ell(d52, 722, 604, 135, 135))

print('assets written:', len(os.listdir(O)), 'ui,', len(os.listdir(SP)), 'sprites')
