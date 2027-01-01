# Packs our own fire (Firefly takes already in the library) into straight-alpha sheets for the letter strike.
import sys,glob,numpy as np
from PIL import Image
P='/private/tmp/claude-501/s/785063431597/scratchpad/'
F='public/assets/immortality-cultivation/fx/'
OUT='../.wt-ic-he-hoa/public/assets/immortality-cultivation/ui/souls/'
def key(im,lo=.04,gain=1.25):
    a=np.asarray(im.convert('RGBA'),np.float32)/255; c=a[...,:3]*a[...,3:]
    m=c.max(-1); al=np.clip((m-lo)/(1-lo)*gain,0,1); col=c/np.maximum(m,1e-3)[...,None]
    # keep the fire's own light and dark inside the body
    col*= (0.62+.38*np.clip(m*1.15,0,1))[...,None]
    return Image.fromarray((np.dstack([np.clip(col,0,1),al])*255+.5).astype(np.uint8),'RGBA')
def cells(path,cw,ch,cols,frames,crop,size):
    im=Image.open(path).convert('RGBA'); out=[]
    for f in frames:
        x=f%cols*cw; y=f//cols*ch; c=im.crop((x,y,x+cw,y+ch)); k=(cw-crop)//2
        out.append(key(c.crop((k,k,k+crop,k+crop)).resize((size,size),Image.LANCZOS)))
    return out
def sheet(fr,cols,name):
    w,h=fr[0].size; rows=-(-len(fr)//cols); s=Image.new('RGBA',(cols*w,rows*h))
    for i,f in enumerate(fr): s.paste(f,(i%cols*w,i//cols*h))
    s.save(OUT+name,quality=90,method=6); print(name,s.size,len(fr))
sheet(cells(F+'formation/fire/fire-ring-burst.atlas.png',320,320,8,range(2,32,2),312,208),5,'he-hoa-vong.webp')
sheet(cells(F+'forge/vfx/fire/fire-impact-v2.atlas.png',256,256,8,range(12,30),156,208),6,'he-hoa-no.webp')
fs=sorted(glob.glob(P+'row/*.png')); print(len(fs))
fr=[]
for f in fs[:36]:
    im=Image.open(f); w,h=im.size; fr.append(key(im.resize((448,round(448*h/w)),Image.LANCZOS),.06,1.3))
sheet(fr,4,'he-hoa-hang.webp')
