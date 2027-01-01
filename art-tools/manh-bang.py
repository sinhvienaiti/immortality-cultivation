# 24 different small shards, cut out of our own ice art (he-bang-cum, he-bang-gai): straight facets, a light edge on one side, clear inside.
import cv2,sys,numpy as np
from PIL import Image
S='public/assets/immortality-cultivation/ui/souls/'; C=96; K=4; rs=np.random.RandomState(31)
cum=np.asarray(Image.open(S+'he-bang-cum.webp').convert('RGBA'),np.float32); big=np.asarray(Image.open(S+'he-bang-gai.webp').convert('RGBA'),np.float32)
src=[cum[:,i*224:(i+1)*224] for i in range(4)]+[big[512:768,(i)*256:(i+1)*256] for i in (3,4)]
def ice():
    a=src[rs.randint(len(src))]; l=(a[...,:3].mean(2)*a[...,3]/255); s=rs.uniform(1.5,2.6); m=cv2.warpAffine(l,cv2.getRotationMatrix2D((112,130),rs.uniform(0,360),s),(C*K,C*K),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
    return np.clip(m/255,0,1)
out=np.zeros((C*3,C*8,4),np.uint8)
for n in range(24):
    kind=n%4; L=[.46,.44,.36,.40][kind]*C*K; W=L*[rs.uniform(.09,.15),rs.uniform(.20,.32),rs.uniform(.40,.60),rs.uniform(.14,.24)][kind]
    # Corners round an ellipse, unevenly: needles, blades, chips, splinters.
    m=[4,5,5,6][kind]; an=np.sort((np.arange(m)+rs.uniform(-.32,.32,m))/m*2*np.pi); r=rs.uniform(.72,1,m); p=np.stack([np.cos(an)*L*r,np.sin(an)*W*r],1)
    if kind in(0,3): p[np.argmax(p[:,0])]=[L,rs.uniform(-.2,.2)*W]; p[np.argmin(p[:,0])]=[-L*rs.uniform(.7,1),rs.uniform(-.5,.5)*W]
    c=C*K/2; q=(p+c).astype(np.int32); mask=np.zeros((C*K,C*K),np.float32); cv2.fillConvexPoly(mask,cv2.convexHull(q),1.,cv2.LINE_AA)
    t=ice(); t=(t-t.min())/(np.ptp(t)+1e-3); shade=np.zeros_like(mask); hub=(p.mean(0)+[rs.uniform(-.2,.2)*L,rs.uniform(-.25,.25)*W]+c); h=cv2.convexHull(q)[:,0]
    for i in range(len(h)):   # facets to one inner point, each its own light
        a,b=h[i],h[(i+1)%len(h)]; e=b-a; nrm=np.array([e[1],-e[0]])/(np.hypot(*e)+1e-3); v=.42+.5*max(-.6,float(nrm@np.array([-.55,-.83]))); cv2.fillPoly(shade,[np.array([a,b,hub],np.int32)],float(v+rs.uniform(-.07,.07)),cv2.LINE_AA)
    edge=np.zeros_like(mask); lit=np.zeros_like(mask); cv2.polylines(edge,[h.reshape(-1,1,2)],True,1.,4,cv2.LINE_AA)
    for i in range(len(h)):
        a,b=h[i],h[(i+1)%len(h)]; e=b-a; nrm=np.array([e[1],-e[0]])/(np.hypot(*e)+1e-3)
        cv2.line(lit,tuple(map(int,a)),tuple(map(int,b)),float(np.clip(.35-.75*nrm@np.array([.5,.8]),.12,1)),6,cv2.LINE_AA); cv2.line(lit,tuple(map(int,a)),tuple(map(int,hub)),.30,2,cv2.LINE_AA)
    v=np.clip(.22+.62*shade+.46*(t-.42)+.75*lit,0,1); al=np.clip(mask*(.12+.34*np.clip(shade-.45,0,1)*1.8+.20*t)+lit*.85*mask+edge*.35*mask,0,1)
    lo,mi,hi=np.array([58,128,214]),np.array([150,212,250]),np.array([250,254,255]); k=v[...,None]; col=np.where(k<.5,lo+(mi-lo)*k*2,mi+(hi-mi)*(k*2-1))
    halo=cv2.GaussianBlur(mask,(0,0),K*1.8)*.18*(1-mask); A=np.clip(al+halo,0,1); col=np.where(mask[...,None]>.02,col,np.array([120,200,255])); P_=np.dstack([col*A[...,None],A*255]); P_=cv2.resize(P_,(C,C),interpolation=cv2.INTER_AREA); a=P_[...,3:]/255; P_[...,:3]=np.where(a>.004,P_[...,:3]/np.maximum(a,.004),0)
    y,x=divmod(n,8); out[y*C:(y+1)*C,x*C:(x+1)*C]=np.clip(P_,0,255)
im=Image.fromarray(out); im.save(S+'he-bang-manh.webp',quality=92,method=4); g=Image.new('RGB',im.size,(108,112,106)); g.paste(im,mask=im.split()[3]); g.resize((C*16,C*6),Image.LANCZOS).save(sys.argv[1])
