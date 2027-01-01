# One slim brush crescent for ice and thunder, from our own ring strokes (vong-1..3): thinned, toned, a little light round it.
import numpy as np
from PIL import Image
from scipy import ndimage as nd
S='public/assets/immortality-cultivation/ui/souls/'; C=256
for el,(edge,glow) in {'bang':((150,214,255),(90,180,255)),'loi':((190,156,255),(120,72,255))}.items():
    s=Image.new('RGBA',(3*C,C))
    for i in range(3):
        a=np.asarray(Image.open(S+f'vong-{i+1}.webp').convert('RGBA').resize((C,C),Image.LANCZOS),np.float32)[...,3]/255
        yy,xx=np.mgrid[0:C,0:C]; ys,xs=np.where(a>.3); cy,cx=(ys.min()+ys.max())/2,(xs.min()+xs.max())/2; r=np.hypot(xx-cx,yy-cy); R=(xs.max()-xs.min())/2
        a=a*np.clip((r-R*.865)/(R*.03),0,1); core=nd.gaussian_filter(a,.6); g=np.clip(nd.gaussian_filter(a,4)*.7,0,1)*(1-core); A=np.clip(core+g*.6,0,1)
        k=np.clip(core*1.5-.35,0,1)[...,None]; col=(np.array(edge)*(1-k)+255*k)*core[...,None]+np.array(glow)*(g*.6)[...,None]; col=col/np.maximum(A,1e-3)[...,None]
        s.paste(Image.fromarray(np.dstack([np.clip(col,0,255),A*255]).astype(np.uint8),'RGBA'),(i*C,0))
    s.save(S+f'he-{el}-vong.webp',quality=92,method=4)
