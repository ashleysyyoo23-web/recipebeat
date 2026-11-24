#!/usr/bin/env python3
"""Extends the clean kitchen plate (assets/ui/menu_bg.jpg) 1300 px to the left so the camera can follow the character all the way.
 wall: stripes follow the perspective fan (rays from the vanishing point) and repeat with the stripe period; counter: drawers / top tiled with the drawer period;
 floor: mirrored.  -> assets/ui/menu_plate.jpg (3300 x 1125; original sits at x = 1300)"""
import cv2, numpy as np, os
H = os.path.dirname(os.path.abspath(__file__))
src = cv2.imread(H + '/../assets/ui/menu_bg.jpg'); h, w = src.shape[:2]; im = src.astype(np.float32)
EXT = 1300; TW = w + EXT
out = np.zeros((h, TW, 3), np.float32); out[:, EXT:] = im
CW = EXT + 140                                                                 # new strip + the old left end (cushion) is rebuilt too
xe = np.arange(CW)[None, :].repeat(h, 0).astype(np.float32) - EXT              # original-space x (negative = new area)
ye = np.arange(h)[:, None].repeat(CW, 1).astype(np.float32)

# ---- floor (y >= 702): mirror the picture about its left edge
fl = cv2.flip(im[:, 1:EXT + 1], 1)                                            # columns -1..-EXT  <- +1..+EXT
out[702:, :EXT] = fl[702:]
# ---- counter top + drawers (471..702): tile with the drawer period (phase anchored at x = 788) ; cushion/first drawer edge replaced too
P = 197.0
sx = 788 + ((xe - 788) % P); sy = ye
tile = cv2.remap(im, sx.astype(np.float32), sy.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
out[566:702, :EXT] = tile[566:702, :EXT]
# counter top is flat wood: use row-wise smooth mirror instead of drawer tiling above y 566
topm = cv2.flip(im[:, 140:140 + CW], 1)
out[471:566, :CW] = topm[471:566]
# ---- wall (y < 471): rays from the vanishing point, stripe pattern repeated with its period at the source row
VP = (1030.0, -5000.0); YS = 300; PER = 173.2; X0 = 560
yy = ye[:471]; xx = xe[:471]; yy = yy.copy()
sxw = VP[0] + (xx - VP[0]) * (YS - VP[1]) / (yy - VP[1])
sxw = X0 + ((sxw - X0) % (PER * 6))                                           # inside the clean stretch of the source row
syw = np.full_like(sxw, YS)
wall = cv2.remap(im, sxw.astype(np.float32), syw.astype(np.float32), cv2.INTER_LINEAR)
gcol = slice(1606, 1626); base = im[YS, gcol].mean(axis=0)
for r in range(471):
    wall[r] *= im[r, gcol].mean(axis=0) / base
out[:471, :CW] = wall
# blend the seam
m = np.zeros((h, TW), np.float32); m[:, :EXT - 40] = 1; m[:, EXT - 40:EXT + 40] = np.linspace(1, 0, 80)[None, :]
m = m[..., None]
base_img = np.zeros_like(out); base_img[:, EXT:] = im; base_img[:, :EXT] = out[:, :EXT]
res = np.clip(out, 0, 255).astype(np.uint8)
cv2.imwrite(H + '/../assets/ui/menu_plate.jpg', res, [cv2.IMWRITE_JPEG_QUALITY, 94, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
print(res.shape)
