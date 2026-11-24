"""Clean the top-right (score board) area of the gameplay backgrounds and of the instruction-card backgrounds."""
import numpy as np, cv2
def vfill(src,box):
    H,W=src.shape[:2]; x0,y0,x1,y1=box
    top=src[y0-8:y0-1,:,:].mean(axis=0); bot=src[y1+1:y1+8,:,:].mean(axis=0)
    top=cv2.GaussianBlur(top[None],(0,0),sigmaX=5)[0]; bot=cv2.GaussianBlur(bot[None],(0,0),sigmaX=5)[0]
    t=((np.arange(y0,y1)-y0)/(y1-y0))[:,None,None]; t=t*t*(3-2*t)
    band=top[None]*(1-t)+bot[None]*t
    out=src.copy(); m=np.zeros((H,W),np.float32); m[y0:y1,x0:x1]=1; m=cv2.GaussianBlur(m,(0,0),4)[...,None]
    full=src.copy(); full[y0:y1]=band
    return src*(1-m)+full*m
def smooth_fill(src,box,sig=40,pad=70):
    H,W=src.shape[:2]; x0,y0,x1,y1=box
    valid=np.zeros((H,W),np.float32); valid[max(0,y0-pad):y1+pad,max(0,x0-pad):min(W,x1+pad)]=1; valid[y0:y1,x0:x1]=0
    num=cv2.GaussianBlur(src*valid[...,None],(0,0),sig); den=cv2.GaussianBlur(valid,(0,0),sig)[...,None]
    fill=num/np.maximum(den,1e-4)
    m=np.zeros((H,W),np.float32); m[y0:y1,x0:x1]=1; m=cv2.GaussianBlur(m,(0,0),7)[...,None]
    return src*(1-m)+fill*m
# gameplay backgrounds: card (1558..1962, 38..232) + its shadow (offset down/left) removed by a smooth fill of the surrounding (already out-of-focus) scene
for n in ['insert','season']:
    src=cv2.imread(f'tools/{n}_pre_score.jpg').astype(np.float32)
    out=vfill(src,(1500,24,1990,285))
    cv2.imwrite(f'assets/ui/{n}.jpg',np.clip(out,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,95])
# instruction cards: take the top-right from the cleaned background, dimmed to match
for card,bg in [('ins_chop','chop'),('ins_insert','insert'),('ins_season','season')]:
    ins=cv2.imread(f'assets/ui/{card}.jpg').astype(np.float32); b=cv2.imread(f'assets/ui/{bg}.jpg').astype(np.float32)
    ref=(slice(40,230),slice(1000,1400)); A=b[ref].reshape(-1,3); B=ins[ref].reshape(-1,3)
    fit=[]
    for c in range(3):
        k,o=np.polyfit(A[:,c],B[:,c],1); fit.append((k,o))
    pred=np.stack([b[...,c]*fit[c][0]+fit[c][1] for c in range(3)],axis=-1)
    H,W=ins.shape[:2]; m=np.zeros((H,W),np.float32); m[0:234,1400:2000]=1; m[0:440,1712:2000]=1
    m=cv2.GaussianBlur(m,(0,0),6)[...,None]
    out=ins*(1-m)+pred*m
    cv2.imwrite(f'assets/ui/{card}.jpg',np.clip(out,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,95]); print(card,[ (round(float(k),2),round(float(o),1)) for k,o in fit])
