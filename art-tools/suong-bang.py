# Cold breath for the ice strike: 12 pictures of our Firefly mist (art-src/vfx/frost-lance-ff/fl-mist.v1-try1.mp4), keyed by light, thinning into wisps.
import cv2,sys,numpy as np
A='../immortality-cultivation/art-src/vfx/frost-lance-ff/fl-mist.v1-try1.mp4'; W,H,N,C=256,144,12,4
v=cv2.VideoCapture(A); F=[]
while True:
    ok,f=v.read()
    if not ok: break
    F.append(f)
rs=np.random.RandomState(4); band=lambda nx,ny:cv2.resize(rs.rand(ny,nx).astype(np.float32),(960,540),interpolation=cv2.INTER_CUBIC)
noise=band(7,9)*.42+band(15,18)*.30+band(34,30)*.18+band(80,56)*.10   # long, drawn out sideways
my,mx=np.mgrid[0:540,0:960].astype(np.float32); noise=cv2.remap(noise,mx+(band(6,6)-.5)*170,my+(band(8,6)-.5)*110,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
noise=(noise-noise.min())/(noise.max()-noise.min()); xx=np.linspace(0,1,960)[None]; yy=np.linspace(0,1,540)[:,None]; edge=np.clip(np.minimum(xx,1-xx)/.13,0,1)*np.clip(np.minimum(yy,1-yy)/.1,0,1); edge=edge*edge*(3-2*edge)
out=np.zeros((H*(N//C),W*C,4),np.uint8)
for i in range(N):
    f=F[round(i*(len(F)-1)/(N-1))].astype(np.float32)/255; l=f.max(2); k=i/(N-1); a=np.clip((l-.03)*1.25,0,1)**1.25*edge*.86
    q=np.clip((noise-.10-(k**1.15)*.80+.24)/.58,0,1); a*=q*q*(3-2*q); tone=np.clip(l/.55,0,1)[...,None]
    c=np.array([255,206,150])*(1-tone)+np.array([255,252,246])*tone   # BGR: shadowed blue to white
    p=np.dstack([c*a[...,None],a*255]); p=cv2.resize(p,(W,H),interpolation=cv2.INTER_AREA); al=p[...,3:]/255; p[...,:3]=np.where(al>.002,p[...,:3]/np.maximum(al,.002),0)
    y,x=divmod(i,C); out[y*H:(y+1)*H,x*W:(x+1)*W]=np.clip(p,0,255)
from PIL import Image
Image.fromarray(cv2.cvtColor(out,cv2.COLOR_BGRA2RGBA)).save('public/assets/immortality-cultivation/ui/souls/he-bang-suong.webp',quality=88,method=4); g=Image.new('RGB',(W*C,H*(N//C)),(108,112,106)); q=Image.open('public/assets/immortality-cultivation/ui/souls/he-bang-suong.webp'); g.paste(q,mask=q.split()[3]); g.save(sys.argv[1])
