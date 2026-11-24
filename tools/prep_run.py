"""Menu->fridge transition: turn the supplied run-cycle GIFs (dithered binary alpha, speckles) into clean animated webp sprites."""
import sys, os, numpy as np, cv2
from PIL import Image
SRC='/Users/horong/Library/CloudStorage/OneDrive-Personal/Desktop/main workspace/KMU 3학년 2학기/디엔프2/레시피비트/menu_transition_character/'
MAP={'chick':'_탭탭','rabbit':'_바운시','cat':'_그루비','croc':'_붐붐','frog':'_멜롬이'}
H_OUT=640
for cid,fn in MAP.items():
    im=Image.open(SRC+fn+'.gif'); frames=[]
    for i in range(0,112,2):
        im.seek(i); rgba=np.array(im.convert('RGBA')); a=(rgba[...,3]>0).astype(np.uint8)
        dens=cv2.boxFilter(a.astype(np.float32),-1,(15,15)); m=(dens>.72).astype(np.uint8)             # solid body (dither holes are sparse, the dithered ground shadow is not)
        m=cv2.morphologyEx(m,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
        nl,lab,st,_=cv2.connectedComponentsWithStats(m)
        m=np.isin(lab,[k for k in range(1,nl) if st[k,4]>6000]).astype(np.uint8)
        m=cv2.dilate(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))
        holes=((a==0)&(m>0)).astype(np.uint8)*255
        ys_,xs_=np.where(m>0); y0_,y1_,x0_,x1_=ys_.min(),ys_.max()+1,xs_.min(),xs_.max()+1
        rgb=np.ascontiguousarray(rgba[...,:3]).copy()
        sub=cv2.inpaint(rgb[y0_:y1_,x0_:x1_],holes[y0_:y1_,x0_:x1_],3,cv2.INPAINT_TELEA); rgb[y0_:y1_,x0_:x1_]=sub; rgba=np.dstack([rgb,rgba[...,3]])
        mm=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.8); alpha=np.clip((mm-.4)/.35,0,1)
        rgba=rgba.copy(); rgba[...,3]=(alpha*255).astype(np.uint8); frames.append(rgba)
    ys=[];xs=[]
    for f in frames:
        yy,xx=np.where(f[...,3]>20); ys+= [yy.min(),yy.max()]; xs+=[xx.min(),xx.max()]
    x0,x1,y0,y1=max(min(xs)-20,0),min(max(xs)+20,2565),max(min(ys)-10,0),min(max(ys)+10,1443)
    sc=H_OUT/(y1-y0); W_OUT=int((x1-x0)*sc)
    out=[Image.fromarray(f[y0:y1,x0:x1]).resize((W_OUT,H_OUT),Image.LANCZOS) for f in frames]
    p=f'assets/sprites/run/{cid}.webp'
    out[0].save(p,save_all=True,append_images=out[1:],duration=80,loop=0,quality=88,method=4)
    print(cid,(x0,x1,y0,y1),(W_OUT,H_OUT),len(out),os.path.getsize(p)//1024,'KB')
