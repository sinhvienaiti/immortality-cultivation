# Tongues of our own burning row: soft sides, so that one stands behind one letter.
import glob,numpy as np,sys
sys.argv=['x']
from PIL import Image
P='/private/tmp/claude-501/s/785063431597/scratchpad/'
def key(a,lo=.06,gain=1.3):
    m=a.max(-1); al=np.clip((m-lo)/(1-lo)*gain,0,1); col=a/np.maximum(m,1e-3)[...,None]*(.62+.38*np.clip(m*1.15,0,1))[...,None]
    return np.dstack([np.clip(col,0,1),al])
W,H=112,176; fs=sorted(glob.glob(P+'row/*.png'))[:24]; s=Image.new('RGBA',(12*W,8*H)); x=(np.arange(W)+.5)/W*2-1; n=0
for v,c in enumerate((.18,.42,.66,.86)):
    for i,f in enumerate(fs):
        im=Image.open(f).convert('RGB').resize((448,252),Image.LANCZOS); a=np.asarray(im,np.float32)/255
        a=np.concatenate([a,a],1); x0=int(c*448)-W//2; q=key(a[252-H-4:252-4,x0:x0+W])
        y=1-(np.arange(H)+.5)/H   # 0 foot .. 1 top: the higher, the narrower
        wide=(.98-.38*y)[:,None]; win=np.clip((wide-abs(x)[None])/.42,0,1); win=win*win*(3-2*win); foot=np.clip((y-.05*np.sin(x*5+v*2+i*.5)-.03)/.24,0,1)[None].T if False else np.clip((y[:,None]-.07-.06*np.sin(x*6+v*2.1)[None])/.22,0,1)
        foot=foot*foot*(3-2*foot); q[...,3]*=win*foot; al=q[...,3]
        # what is thin is cooler: yellow over grey stone would turn green
        q[...,1]*=.52+.48*np.clip(al*1.25-.12,0,1); q[...,2]*=np.clip(al*1.3-.3,0,1); k=v*24+i
        s.paste(Image.fromarray((q*255+.5).astype(np.uint8),'RGBA'),(k%12*W,k//12*H))
s.save('public/assets/immortality-cultivation/ui/souls/he-hoa-luoi.webp',quality=90,method=4); print(s.size)
s2=Image.new('RGB',s.size,(107,113,108)); s2.paste(s,mask=s.split()[3]); s2.save(P+'luoi.jpg')
