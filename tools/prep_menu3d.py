#!/usr/bin/env python3
"""Menu (3D kitchen) assets: HUD overlay from the white-background UI frame, food sprites from white-background photos.
tools/mock/65..68.webp -> assets/ui/menu_hud.png, assets/sprites/food_{dj,gd,jy}.png"""
import cv2, numpy as np, os
H = os.path.dirname(os.path.abspath(__file__)); M = H + '/mock/'; A = H + '/../assets/'

def flood_alpha(img, thr=236, y_stop=None):
    """alpha 0 for near-white pixels connected to the image border, soft edge, interior whites stay."""
    h, w = img.shape[:2]
    white = (img.min(axis=2) >= thr).astype(np.uint8)
    if y_stop: white[y_stop:] = 0
    n, lab = cv2.connectedComponents(white, connectivity=4)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border)).astype(np.uint8) * 255
    bg = cv2.GaussianBlur(bg, (5, 5), 0)
    return 255 - bg

# ---- foods (the photos already carry an alpha channel)
for n, name in ((66, 'dj'), (67, 'gd'), (68, 'jy')):
    im = cv2.imread(M + f'{n}.webp', cv2.IMREAD_UNCHANGED)
    ys, xs = np.where(im[..., 3] > 8); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    rgba = im[y0:y1 + 1, x0:x1 + 1].copy()
    rgba[..., :3] = np.where(rgba[..., 3:] > 0, rgba[..., :3], 255)
    s = 720 / rgba.shape[1]; rgba = cv2.resize(rgba, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    cv2.imwrite(A + f'sprites/food_{name}.png', rgba); print(name, rgba.shape)

# ---- HUD: banner + footer bar kept, everything else transparent (soft shadow becomes translucent black)
im = cv2.imread(M + '65.webp'); h, w = im.shape[:2]
f = im.astype(np.float32)
neutral = (f.max(axis=2) - f.min(axis=2) < 14) & (f.min(axis=2) > 90)
neutral[1008:] = False                                   # footer bar stays opaque
n, lab = cv2.connectedComponents(neutral.astype(np.uint8), connectivity=4)
border = set(np.unique(np.concatenate([lab[0], lab[:, 0], lab[:, -1]]))) - {0}
bg = np.isin(lab, list(border))
a = np.where(bg, (255 - f.min(axis=2)) / 255.0, 1.0).astype(np.float32)   # white -> 0, grey shadow -> translucent
a = np.clip(a * 1.0, 0, 1)
rgb = np.where(bg[..., None], 0.0, f)                    # shadow pixels become black with partial alpha
# footer: the grey bar was a translucent black rectangle (115 grey = black at 55% over the white mockup). Rebuild it as real translucency:
# bar pixels -> black @ 55 %; white text/icons stay opaque; anti-aliased edges are unmixed so no light halo remains.
rgba = np.dstack([rgb, a * 255]).astype(np.float32)
y0 = 1008; fr = f[y0:]; v = fr.mean(axis=2); neutral_f = (fr.max(axis=2) - fr.min(axis=2) < 14)
sel = neutral_f & (v >= 105)
t = np.clip((v - 115.0) / 140.0, 0, 1)                    # 0 = bar, 1 = white
al = t + (1 - t) * 0.55
col = np.where(al > 0, t * 255.0 / np.maximum(al, 1e-3), 0)
blk = rgba[y0:]
for ch in range(3): blk[..., ch] = np.where(sel, col, blk[..., ch])
blk[..., 3] = np.where(sel, al * 255.0, blk[..., 3])
rgba[y0:] = blk
out = np.clip(rgba, 0, 255).astype(np.uint8)
out[:400, :, 3] = 0                                        # the banner now comes from the hi-res assets/ui/menu_banner.png
cv2.imwrite(A + 'ui/menu_hud.png', out)
