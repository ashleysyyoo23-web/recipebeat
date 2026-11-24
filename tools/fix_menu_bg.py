#!/usr/bin/env python3
"""Removes the baked info card (+badge, shadow) from the menu background by rebuilding wall/counter/floor.
Input: tools/menu_bg_with_card.jpg  ->  assets/ui/menu_bg.jpg"""
import cv2, numpy as np, os
H = os.path.dirname(os.path.abspath(__file__))
im = cv2.imread(H + '/menu_bg_with_card.jpg'); h, w = im.shape[:2]
imf = im.astype(np.float32)
out = imf.copy()
ys, xs = np.mgrid[0:h, 0:w]
XL = 96

def put(y0, y1, x0, x1, src):
    out[y0:y1, x0:x1] = src

# ---- wall: stripes fan out from a vanishing point above the picture; follow the rays up to a clean row
VP = (1030.0, -5000.0); YS = 268
y0, y1, x0, x1 = 262, 475, 60, 950
yy, xx = ys[y0:y1, x0:x1].astype(np.float32), xs[y0:y1, x0:x1].astype(np.float32)
sx = VP[0] + (xx - VP[0]) * (YS - VP[1]) / (yy - VP[1])
# vertical shading of the wall: keep the row's own gradient by sampling a clean column on the far left
sy = np.full_like(sx, YS)
wall = cv2.remap(imf, sx, sy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
gain = np.median(imf[300, 340:930] / np.maximum(imf[YS, 340:930], 1), axis=0)   # row 268 sits in the shelf shadow
wall = np.clip(wall * gain, 0, 255)
put(y0, y1, x0, x1, wall)

# ---- counter top: flat wood, one colour per row taken from a clean stretch (also hides the baked shadow blob)
for y in range(466, 568):
    out[y, XL:1040] = imf[y, 1445:1545].mean(axis=0)
    out[y, 940:1040] = imf[y, 1445:1545].mean(axis=0)

# ---- drawers: period 200 anchored on the real drawer at x = 985
y0, y1, x0, x1 = 566, 704, 120, 890
sx = (985 + ((xs[y0:y1, x0:x1] - 985) % 200)).astype(np.float32); sy = ys[y0:y1, x0:x1].astype(np.float32)
put(y0, y1, x0, x1, cv2.remap(imf, sx, sy, cv2.INTER_LINEAR))

# ---- floor: extend the clean strip on the far left sideways, graded towards the clean floor on the right
y0, y1, x0, x1 = 702, 952, XL, 960
for y in range(y0, y1):
    L = imf[y, 60:90].mean(axis=0); R = imf[y, 975:1005].mean(axis=0)
    tex = imf[y, 60 + (np.arange(x0, x1) % 30)] - L
    t = ((np.arange(x0, x1) - x0) / (x1 - x0))[:, None]
    out[y, x0:x1] = L * (1 - t) + R * t + tex

# ---- blend the rebuilt block into the picture
m = np.zeros((h, w), np.float32); m[262:952, 74:945] = 1
m = cv2.GaussianBlur(m, (41, 41), 0)
m[262:470, 800:1040] = np.minimum(m[262:470, 800:1040], np.linspace(1, 0, 240)[None, :])   # wall: long fade into the untouched wall on the right
m = m[..., None]
res = np.clip(imf * (1 - m) + out * m, 0, 255).astype(np.uint8)
res[440:488, 0:90] = im[440:488, 0:90]; res[488:566, 0:130] = im[488:566, 0:130]; res[566:702, 0:120] = im[566:702, 0:120]   # keep the left cabinet and the cushion
cv2.imwrite(H + '/../assets/ui/menu_bg.jpg', res, [cv2.IMWRITE_JPEG_QUALITY, 93])
