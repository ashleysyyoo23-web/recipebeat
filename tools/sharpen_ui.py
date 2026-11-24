#!/usr/bin/env python3
"""Make the new UI assets (oven / induction / character select) equally crisp.
Originals are kept once in tools/ui_orig_v3/ and every run starts from them (idempotent).
 - sprites: pre-scaled (INTER_AREA, alpha-premultiplied) to the size they are shown at, then unsharp-masked
 - plates: unsharp-masked only"""
import cv2, numpy as np, os, shutil
BK = 'tools/ui_orig_v3/'
def src(p):
    b = BK + p
    if not os.path.exists(b): os.makedirs(os.path.dirname(b), exist_ok=True); shutil.copy2(p, b)
    return b
def usm(rgb, sigma, amt):
    f = rgb.astype(np.float32); bl = cv2.GaussianBlur(f, (0, 0), sigma); return np.clip(f + amt * (f - bl), 0, 255)
def sprite(p, width=None, sigma=.8, amt=.85):
    im = cv2.imread(src(p), -1)
    if im.shape[2] == 4:
        a = im[..., 3:4].astype(np.float32) / 255; rgb = im[..., :3].astype(np.float32) * a
        if width and width != im.shape[1]:
            h = int(round(im.shape[0] * width / im.shape[1])); rgb = cv2.resize(rgb, (width, h), interpolation=cv2.INTER_AREA); a = cv2.resize(a, (width, h), interpolation=cv2.INTER_AREA)[..., None]
        rgb = rgb / np.maximum(a, 1e-3); rgb = usm(rgb, sigma, amt); out = np.dstack([rgb, a[..., 0] * 255])
    else:
        out = usm(im if not width else cv2.resize(im, (width, int(round(im.shape[0] * width / im.shape[1]))), interpolation=cv2.INTER_AREA), sigma, amt)
    cv2.imwrite(p, np.clip(out, 0, 255).astype(np.uint8))
def plate(p, sigma=1.1, amt=.6):
    im = cv2.imread(src(p)); cv2.imwrite(p, usm(im, sigma, amt).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 96])
C = 'assets/ui/cs3/'; O = 'assets/ui/ov/'
for n in ['chick']: sprite(C + f'sel_{n}.png', 501)
for n in ['rabbit', 'cat', 'croc', 'frog']: sprite(C + f'sel_{n}.png', 482)
for n in ['chick', 'rabbit', 'cat', 'croc']: sprite(C + f'un_{n}.png', 432)
sprite(C + 'head.png'); sprite(C + 'footer.png'); sprite(C + 'name_band.png', 331); sprite(C + 'desc.png', 833)
for n, w in [('card_done_gd', 946), ('card_done_dj', 946), ('card_done_jy', 946), ('card_analyze_gd', 928), ('card_analyze_dj', 928), ('card_analyze_blank', 928), ('b_complete', 980), ('b_over', 815), ('b_time', 899), ('s_perfect', 296), ('s_reset', 296), ('s_not', 296), ('b_miss', 1020), ('banner_oven', 998), ('banner_ind', 998)]: sprite(O + n + '.png', w)
for n in ['chick', 'rabbit', 'cat', 'croc', 'frog']: sprite(f'assets/ui/heads/{n}.png')
for n in ['how', 'dial', 'card_bg', 'ind_how', 'ind_scan_bg']: plate(O + n + '.jpg')
plate('assets/ui/cs3_bg.jpg')
print('sharpened')
