# The glint of ice and the flash of thunder: our own needle burst and upright star (hoa-tia.webp), toned, with alpha. Row 0 ice, row 1 thunder; column 0 rays, 1 star, 2 flare lying down.
import numpy as np,sys
from PIL import Image
S='public/assets/immortality-cultivation/ui/souls/'; C=256
a=np.asarray(Image.open(S+'hoa-tia.webp').convert('RGB'),np.float32)[...,0]/255; h,w=a.shape; cells=[a[:,:w//2],a[:,w//2:]]
def fit(x): return np.asarray(Image.fromarray((x*255).astype(np.uint8)).resize((C,C),Image.LANCZOS),np.float32)/255
rays,star=fit(cells[0]),fit(cells[1]); yy,xx=np.mgrid[0:C,0:C]; X=(xx-C/2+.5)/(C/2); Y=(yy-C/2+.5)/(C/2); edge=np.clip((1-np.maximum(abs(X),abs(Y)))/.12,0,1)
flare=np.clip(np.rot90(star)*1.15,0,1)
out=Image.new('RGBA',(3*C,2*C))
for r,(mid,low) in enumerate([((190,236,255),(70,160,255)),((214,194,255),(110,60,255))]):
    for c,x in enumerate((rays,star,flare)):
        x=np.clip(x*1.25,0,1)*edge; k=x[...,None]; col=np.where(k<.45,np.array(low)+(np.array(mid)-np.array(low))*k/.45,np.array(mid)+(255-np.array(mid))*np.clip((k-.45)/.35,0,1))
        out.paste(Image.fromarray(np.dstack([col,x*255]).astype(np.uint8),'RGBA'),(c*C,r*C))
out.save(S+'he-loe.webp',quality=92,method=4); g=Image.new('RGB',out.size,(108,112,106)); g.paste(out,mask=out.split()[3]); g.save(sys.argv[1])
