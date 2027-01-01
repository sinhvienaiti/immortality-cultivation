# The approved strike's own shapes (gai spikes, vong rings, manh shards) in two materials of fire: white heat, and char with a burning edge.
import numpy as np
from PIL import Image
from scipy import ndimage as nd
S='public/assets/immortality-cultivation/ui/souls/'; C=256
row=np.asarray(Image.open('../immortality-cultivation/art-src/ui/word-material-v1/x.png').convert('L') if False else Image.new('L',(8,8)),np.float32)
rng=np.random.default_rng(7)
def fbm(n,seed):
    r=np.random.default_rng(seed); out=np.zeros((n,n))
    for o,a in ((4,.5),(9,.3),(20,.2)):
        g=r.random((o+3,o+3)); out+=a*nd.zoom(g,(n/(o+1)),order=3)[:n,:n]
    return np.clip(out,0,1)
STOPS=[(0,(150,22,4)),(.22,(226,52,8)),(.42,(255,122,20)),(.60,(255,190,58)),(.76,(255,234,150)),(.90,(255,252,236)),(1,(255,255,250))]
def ramp(h):
    x=[s[0] for s in STOPS]; return np.stack([np.interp(h,x,[s[1][i] for s in STOPS]) for i in range(3)],-1)/255
yy,xx=np.mgrid[0:C,0:C]; rad=np.hypot(xx-C/2+.5,yy-C/2+.5)/(C/2)
def over(top,ta,bot,ba):
    a=ta+ba*(1-ta); return (top*ta[...,None]+bot*(ba*(1-ta))[...,None])/np.maximum(a,1e-4)[...,None],a
def make(name,kind,seed):
    im=Image.open(S+name+'.webp').convert('RGBA'); m=np.asarray(im.split()[3].resize((C,C),Image.LANCZOS),np.float32)/255
    n1,n2=fbm(C,seed),fbm(C,seed+50)
    # flames tear the rim a little: it is fire, not paper
    m=nd.map_coordinates(m,[yy+(n1-.5)*9,xx+(n2-.5)*9],order=1,mode='constant'); m=np.clip(m*1.25-.08,0,1)
    d=nd.distance_transform_edt(m>.5); deep=np.clip(d/(C*.030),0,1)
    if kind=='gai': heat=1.08-.86*rad+.26*deep
    elif kind=='vong': heat=.44+.40*deep
    else: heat=.34+.46*deep
    heat=np.clip(heat+(n1-.5)*.34,0,1)
    g1=nd.gaussian_filter(m,C*.010); g2=nd.gaussian_filter(m,C*.034)
    halo=np.clip(g1*.75+g2*.95,0,1)*(1-m)
    hot,ha=over(ramp(heat),m,np.broadcast_to(np.array([1,.40,.05]),(C,C,3)),halo*.80)
    edge=np.clip(1-d/(C*.013),0,1)*m
    char=np.broadcast_to(np.array([.085,.022,.012]),(C,C,3))*(1-edge[...,None]*.85)+np.array([1,.44,.07])*edge[...,None]*.85*(.55+.45*n2[...,None])
    dark,da=over(char,m,np.broadcast_to(np.array([.95,.26,.03]),(C,C,3)),np.clip(g1*.9,0,1)*(1-m)*.55)
    return [Image.fromarray((np.dstack([np.clip(c,0,1),np.clip(a,0,1)])*255+.5).astype(np.uint8),'RGBA') for c,a in ((hot,ha),(dark,da))]
names=[('gai-%d'%i,'gai') for i in range(1,9)]+[('vong-%d'%i,'vong') for i in range(1,4)]+[('manh-%d'%i,'manh') for i in range(1,7)]
s=Image.new('RGBA',(9*C,4*C))
for i,(n,k) in enumerate(names):
    for ink,im in enumerate(make(n,k,i*3+1)): s.paste(im,(i%9*C,(i//9*2+ink)*C))
s.save(S+'he-hoa-gai.webp',quality=92,method=5); b=Image.new('RGB',s.size,(112,118,113)); b.paste(s,mask=s.split()[3]); b.resize((1800,800)).save('/private/tmp/claude-501/s/785063431597/scratchpad/gl.jpg')
