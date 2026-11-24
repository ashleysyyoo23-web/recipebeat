"""Rebuild the top-right area of chop.jpg (pot on the cooktop) that was smeared when the baked score card was erased."""
import numpy as np, cv2
pre=cv2.imread('tools/chop_pre_score.jpg'); H,W=pre.shape[:2]
f=pre.astype(np.float32); out=f.copy()
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
X0,X1=1500,2000
row=f[16:24,:,:].mean(axis=0)
def paste(mask,img):
    m=cv2.GaussianBlur(mask.astype(np.float32),(0,0),1.4)[...,None]
    return out*(1-m)+img*m
# wall: stripes straight down to the horizon (cooktop top at y=216 for x<1840, counter edge at y=238 further right)
wallimg=np.repeat(row[None],H,axis=0)
hor=np.where(xx<1840,216,238)
out=paste((xx>=X0)&(xx<X1)&(yy>=24)&(yy<hor),wallimg)
# cooktop glass / counter wood restored where the card and its shadow sat
glass=np.array([34,30,38],np.float32)
out=paste((xx>=X0)&(xx<1840)&(yy>=216)&(yy<262),np.broadcast_to(glass,(H,W,3)))
cnt=f[270:276,1880:1960].reshape(-1,3).mean(axis=0)               # counter wood just below the shadow
out=paste((xx>=1840)&(xx<X1)&(yy>=238)&(yy<272),np.broadcast_to(cnt,(H,W,3)))
# pot lid: half dome sitting on the rim, rim band, little ears
hi=np.array([86,104,238],np.float32); mid=np.array([40,52,185],np.float32); dk=np.array([20,26,110],np.float32)
cx,cy,ax,ay=1668,236,150,124
dome=(((xx-cx)/ax)**2+((yy-cy)/ay)**2<=1)&(yy<=236)
u=np.clip(((xx-(cx-ax*.9))**2+((yy-(cy-ay*.8))**2)*1.2)**.5/(ax*1.7),0,1)[...,None]
col=hi*(1-u)+mid*u*(1-.0)
col=col*(1-np.clip((yy-200)/60,0,1)[...,None]*.45)+dk*np.clip((yy-200)/60,0,1)[...,None]*.45
out=paste(dome,col)
ear=(((xx-1530)/22)**2+((yy-214)/20)**2<=1)|(((xx-1806)/22)**2+((yy-214)/20)**2<=1)
out=paste(ear,np.broadcast_to(mid,(H,W,3)))
rim=(xx>=1522)&(xx<1814)&(yy>=232)&(yy<252)
out=paste(rim,np.broadcast_to(np.array([24,30,120],np.float32),(H,W,3)))
# shadow below the card darkened the pot body / glass for y 252..268: lift it
sh=np.zeros((H,W),np.float32); sh[252:268,1528:1960]=1; sh=cv2.GaussianBlur(sh,(0,0),5)[...,None]
out=out*(1-sh)+np.clip(out*1.25,0,255)*sh
cv2.imwrite('assets/ui/chop.jpg',np.clip(out,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,95])
