#!/usr/bin/env python3
"""v2 UI from the user's own finished art (tools/mock_oven/n_*.png) -> assets/ui/ov, assets/ui/cs3"""
import numpy as np, cv2, os, shutil
M = 'tools/mock_oven/'; OUT = 'assets/ui/ov/'; CS = 'assets/ui/cs3/'
rd = lambda n: cv2.imread(M + n + '.png', -1)
cp = lambda n, d: cv2.imwrite(d, rd(n))
# banners, Miss ribbon, blank stamps, selected + unselected tabs: used as delivered
cp('n_banner_oven', OUT + 'banner_oven.png'); cp('n_banner_ind', OUT + 'banner_ind.png'); cp('n_miss', OUT + 'b_miss.png')
cp('n_s_perfect', OUT + 's_perfect.png'); cp('n_s_reset', OUT + 's_reset.png'); cp('n_s_not', OUT + 's_not.png')
for c in ['chick', 'rabbit', 'cat', 'croc', 'frog']: cp('n_sel_' + c, CS + f'sel_{c}.png')
for c in ['rabbit', 'cat', 'croc']: cp('n_un_' + c, CS + f'un_{c}.png')
# finished "설정 완료" cards (text is part of the art)
cp('n_dn_gd', OUT + 'card_done_gd.png'); cp('n_dn_dj', OUT + 'card_done_dj.png'); cp('n_dn_jy', OUT + 'card_done_jy.png')
# analysis cards: percentage digits and bar fill are drawn live -> blank them
def an(name, src):
    ca = rd(src).copy(); h, w = ca.shape[:2]
    ca[495:650, 1200:1572, :3] = (255, 255, 255)
    tr = np.zeros((h, w), np.uint8); cv2.rectangle(tr, (266, 710), (1516, 778), 255, -1); cv2.circle(tr, (266, 744), 34, 255, -1); cv2.circle(tr, (1516, 744), 34, 255, -1)
    ca[tr > 0, :3] = ca[745, 1500, :3]; cv2.imwrite(OUT + name + '.png', ca); return ca
an('card_analyze_gd', 'n_an_gd'); an('card_analyze_dj', 'n_an_dj')
# a text-free analysis card for dishes without their own art (제육볶음): wipe title / ingredients / scan label / texture text
ca = rd('n_an_dj').copy()
ca[528:622, 222:745, :3] = (255, 255, 255); ca[818:895, 460:985, :3] = (255, 255, 255)
m = np.zeros(ca.shape[:2], np.uint8); m[185:392, 160:960] = 255; ca[..., :3] = cv2.inpaint(ca[..., :3], m, 8, cv2.INPAINT_TELEA)
ca[495:650, 1200:1572, :3] = (255, 255, 255); tr = np.zeros(ca.shape[:2], np.uint8); cv2.rectangle(tr, (266, 710), (1516, 778), 255, -1); cv2.circle(tr, (266, 744), 34, 255, -1); cv2.circle(tr, (1516, 744), 34, 255, -1); ca[tr > 0, :3] = ca[745, 1500, :3]
cv2.imwrite(OUT + 'card_analyze_blank.png', ca)
# oven HOW TO PLAY plate: the user's mock with the faint score board replaced by the clean dimmed render
how = rd('i_how2')[..., :3].astype(np.float32); a = how[22, 1495:1965]; b = how[178, 1495:1965]; t = ((np.arange(26, 176) - 22) / 156.)[:, None, None]; how[26:176, 1495:1965] = a[None] * (1 - t) + b[None] * t; how = how.astype(np.uint8)
cv2.imwrite(OUT + 'how.jpg', how, [cv2.IMWRITE_JPEG_QUALITY, 95])
print('ok')
