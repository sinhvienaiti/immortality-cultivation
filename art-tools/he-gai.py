# Ice and thunder in the same two inks and the same places as gai-lua.py: 8 spike sets, 3 rings, 6 fragments; bursts; ice clusters; arcs.
# Every shape comes from art already in the library (frost-lance ice, formation thunder, thunder-seal arcs); this only arranges and tones it.
import numpy as np, sys
from PIL import Image, ImageFilter
from scipy import ndimage as nd
A='public/assets/immortality-cultivation/'; S=A+'ui/souls/'; C=256; rng=np.random.default_rng(11)
def load(p): return np.asarray(Image.open(A+p).convert('RGBA'),np.float32)/255
def key(a,lo=.05,gain=1.35):
    c=a[...,:3]*a[...,3:]; m=c.max(-1); return m,np.clip((m-lo)/(1-lo)*gain,0,1)
def trim(a,al,pad=4):
    ys,xs=np.where(al>.12); y0,y1,x0,x1=max(0,ys.min()-pad),ys.max()+pad,max(0,xs.min()-pad),xs.max()+pad; return a[y0:y1,x0:x1],al[y0:y1,x0:x1]
def ramp(h,stops):
    x=[s[0] for s in stops]; return np.stack([np.interp(h,x,[s[1][i] for s in stops]) for i in range(3)],-1)/255
ICE=[(0,(14,52,120)),(.25,(38,120,214)),(.48,(110,196,250)),(.70,(196,238,255)),(.88,(246,254,255)),(1,(255,255,255))]
BOLT=[(0,(58,24,150)),(.25,(110,62,236)),(.45,(168,124,255)),(.66,(222,204,255)),(.84,(252,248,255)),(1,(255,255,255))]
def over(t,ta,b,ba):
    a=ta+ba*(1-ta); return (t*ta[...,None]+b*(ba*(1-ta))[...,None])/np.maximum(a,1e-4)[...,None],a
def inks(lum,al,el):
    st,halo,dk,rim=(ICE,(.36,.74,1.),(.020,.060,.150),(.46,.86,1.)) if el=='bang' else (BOLT,(.52,.32,1.),(.050,.020,.125),(.66,.44,1.))
    g=np.clip(nd.gaussian_filter(al,C*.010)*.7+nd.gaussian_filter(al,C*.034)*.9,0,1)*(1-al); one=np.ones((C,C,3))
    hot=over(ramp(lum,st),al,one*halo,g*.85); d=nd.distance_transform_edt(al>.5); e=(np.clip(1-d/(C*.013),0,1)*al)[...,None]
    if el=='bang':
        f_=np.clip((lum-nd.gaussian_filter(lum,C*.03))*2.6+.42,0,1)*(al>.02); st=[(0,(8,34,96)),(.35,(20,74,168)),(.62,(64,146,226)),(.85,(176,228,255)),(1,(240,252,255))]; e2=(np.clip(1-d/(C*.009),0,1))
        g_=np.clip(f_*.85+e2*.62,0,1); a_=al*np.clip(.20+.72*g_,0,1); dark=over(ramp(g_,st),a_,one*np.array((.10,.34,.80)),np.clip(nd.gaussian_filter(al,C*.016)*.9,0,1)*(1-al)*.45)
        hotl=np.clip((lum-nd.gaussian_filter(lum,C*.03))*1.9+.60+e2*.4,0,1); hot=over(ramp(hotl,[(0,(40,124,214)),(.3,(92,178,242)),(.55,(168,224,252)),(.78,(226,247,255)),(1,(255,255,255))]),al*np.clip(.24+.76*np.clip((hotl-.42)*1.7,0,1)+e2*.4,0,1),one*halo,g*.55)
        return [Image.fromarray((np.dstack([np.clip(c,0,1),np.clip(a,0,1)])*255+.5).astype(np.uint8),'RGBA') for c,a in (hot,dark)]
    body=np.array(dk)*(1+2.4*lum[...,None]) if el=='bang' else np.array(dk)*(1+.6*lum[...,None])
    dark=over(body*(1-e*.8)+np.array(rim)*e*.8,al,one*np.array(rim),np.clip(nd.gaussian_filter(al,C*.010)*.9,0,1)*(1-al)*.5)
    return [Image.fromarray((np.dstack([np.clip(c,0,1),np.clip(a,0,1)])*255+.5).astype(np.uint8),'RGBA') for c,a in (hot,dark)]
def place(L,M,lum,al,ang,length,width,root,cx=C/2,cy=C/2):
    # picture lies along +x, its root at the left; put root at the centre, tip outward
    h,w=al.shape; yy,xx=np.mgrid[0:C,0:C].astype(np.float32); X=xx-cx+.5; Y=yy-cy+.5; u=(X*np.cos(ang)+Y*np.sin(ang))/length+root; v=(-X*np.sin(ang)+Y*np.cos(ang))/width+.5
    a=nd.map_coordinates(al,[v*h,u*w],order=1,mode='constant'); l=nd.map_coordinates(lum,[v*h,u*w],order=1,mode='nearest'); k=a>=M*.98; L[:]=np.where(k,l,L*(1-a)+l*a); M[:]=np.maximum(M,a)
def along(p,rot,flip=False):
    a=load(p); m,al=key(a); im=Image.fromarray((np.dstack([m,m,m,al])*255).astype(np.uint8),'RGBA').rotate(rot,expand=True,resample=Image.BICUBIC); a=np.asarray(im,np.float32)/255; l,al=trim(a[...,0],a[...,3]); return (l[:,::-1],al[:,::-1]) if flip else (l,al)
I='fx/frost-lance/ice-ult/'; T='ui/thunder-seal/'
shards=[along(I+'shard-0.png',-83),along(I+'shard-1.png',-42),along(I+'shard-2.png',-40)]
def thick(x,r):
    l,al=x; yy,xx=np.mgrid[-r//2:r//2+1,-r//2:r//2+1]; fp=np.hypot(xx,yy)<=r/2; al=nd.grey_dilation(al,footprint=fp); l=np.maximum(nd.grey_dilation(l,footprint=fp)*.92,l); return l,np.clip(nd.gaussian_filter(al,r*.35)*1.5-.25,0,1)
arcs=[thick(along(T+f'arc-jade-{k}-alpha.png',0),6) for k in 'abcd']
def spikes(el,i):
    L=np.zeros((C,C)); M=np.zeros((C,C)); r=np.random.default_rng(40+i*7); n=5+i%3; base=r.random()*6.28; order=r.permutation(n)
    for j in range(n):
        ang=base+(j+r.uniform(-.28,.28))*6.283/n; big=order[j]<2; ln=C*(.49 if order[j]==0 else .43 if big else r.uniform(.22,.33))
        if el=='bang': s=shards[0 if not big else (1 if r.random()<.6 else 0)]; wd=ln*(.20 if big else .13); place(L,M,*s,ang,ln*1.12,wd,.10)
        else: s=arcs[int(r.integers(0,4))]; l,al=s; t=np.linspace(0,1,al.shape[1]); al=al*np.clip((1.06-t)*7,0,1); place(L,M,l,al,ang,ln*1.02,ln*(.52 if big else .40)*(1 if r.random()<.5 else -1),0.0)
    return L,M
def ring(el,i):
    if el=='bang':
        a=load('fx/frost-lance/ice/ice-ring-burst.atlas.png'); w=a.shape[1]//8; f=[9,13,16][i]; c=a[f//8*w:f//8*w+w,f%8*w:f%8*w+w]; m,al=key(c,.07,1.8); l,al=trim(m,al,0)
        l=np.asarray(Image.fromarray((l*255).astype(np.uint8)).resize((C,C),Image.LANCZOS),np.float32)/255; al=np.asarray(Image.fromarray((al*255).astype(np.uint8)).resize((C,C),Image.LANCZOS),np.float32)/255
        yy,xx=np.mgrid[0:C,0:C]; r=np.hypot(xx-C/2,yy-C/2)/C; al=al*np.clip((r-.385)/.02,0,1); return np.clip(l*1.25,0,1),al
    # The ring of current: our arcs bent round a circle, four to the turn, over one thick band that is never even.
    yy,xx=np.mgrid[0:C,0:C]; r=np.hypot(xx-C/2+.5,yy-C/2+.5)/C; th=(np.arctan2(yy-C/2+.5,xx-C/2+.5)/6.2832+1+i*.13)%1*4; q=th.astype(int)%4; L=np.zeros((C,C)); M=np.zeros((C,C))
    for k in range(4):
        l,al=arcs[(k+i)%4]; h,w=al.shape; u=.06+.88*(th%1); v=.5+(r-.405)/(.21 if (k+i)%2 else -.21); on=(q==k); a_=nd.map_coordinates(al,[v*h,u*w],order=1,mode='constant'); l_=nd.map_coordinates(l,[v*h,u*w],order=1,mode='nearest'); M=np.where(on,a_,M); L=np.where(on,l_,L)
    wob=.405+.010*np.sin(th*1.5708*5+i)+.007*np.sin(th*1.5708*11+2*i); band=np.exp(-((r-wob)/.021)**2); M=nd.gaussian_filter(M,.5); return np.clip(np.maximum(L*M,band*1.05),0,1),np.clip(np.maximum(M,band*1.3),0,1)
def bit(el,i):
    L=np.zeros((C,C)); M=np.zeros((C,C)); r=np.random.default_rng(90+i)
    if el=='bang': place(L,M,*shards[i%3],-.75,C*.92,C*(.30 if i%3==0 else .52),.5)
    else: l,al=arcs[i%4]; w=al.shape[1]; k=slice(int(w*.12*(i%3)),int(w*(.62+.12*(i%3)))); place(L,M,l[:,k],al[:,k],-.75,C*.9,C*.55*(1 if i%2 else -1),.5)
    return L,M
for el in (sys.argv[1:] or ('bang','loi')):
    s=Image.new('RGBA',(9*C,4*C)); q=[spikes(el,i) for i in range(8)]+[ring(el,i) for i in range(3)]+[bit(el,i) for i in range(6)]
    for i,(l,a) in enumerate(q):
        if el=='bang' and not 8<=i<=10: b_=nd.binary_fill_holes(nd.binary_closing(a>.35,iterations=2)); a=np.maximum(a,nd.gaussian_filter(b_.astype(float),.8))
        for k,im in enumerate(inks(np.clip(l,0,1),np.clip(a,0,1),el)): s.paste(im,(i%9*C,(i//9*2+k)*C))
    s.save(S+f'he-{el}-gai.webp',quality=92,method=4); b=Image.new('RGB',s.size,(112,118,113)); b.paste(s,mask=s.split()[3]); b.resize((1800,800)).save(f'/private/tmp/claude-501/s/785063431597/scratchpad/g-{el}.png')
    f,cw=(A+'fx/frost-lance/ice/ice-big-burst.atlas.png',320) if el=='bang' else (A+'fx/formation/thunder/thunder-ring-burst.atlas.png',320); im=Image.open(f).convert('RGBA'); cw=im.size[0]//8; s=Image.new('RGBA',(6*208,3*208))
    for i,n in enumerate(range(0,18) if el=='loi' else range(2,20)):
        c=im.crop((n%8*cw,n//8*cw,n%8*cw+cw,n//8*cw+cw)).resize((208,208),Image.LANCZOS); a=np.asarray(c,np.float32)/255; m,al=key(a,.05,1.7); yy,xx=np.mgrid[0:208,0:208]; r=np.hypot(xx-103.5,yy-103.5)/104; heart=np.exp(-(r/.30)**2) if el=='loi' else .42*np.exp(-(r/.20)**2)
        m=np.clip(m*1.15+heart*.9,0,1); al=np.clip(al+heart*.9,0,1); 
        if el=='bang': ed_=np.clip((m-nd.gaussian_filter(m,5))*3.2,0,1); al=al*np.clip(.16+.70*ed_+.45*heart,0,1)
        s.paste(Image.fromarray((np.dstack([ramp(m,ICE if el=='bang' else BOLT),al])*255+.5).astype(np.uint8),'RGBA'),(i%6*208,i//6*208))
    s.save(S+f'he-{el}-no.webp',quality=92,method=4)
if sys.argv[1:]: sys.exit()
# finish: ice clusters standing on the word; arcs that leap along it
s=Image.new('RGBA',(4*224,224))
for i in range(4): im=Image.open(A+I+f'cluster-{i}.png').convert('RGBA'); a=np.asarray(im,np.float32)/255; m,al=key(a,.04,1.6); m,al=trim(m,al,0); h,w=al.shape; k=224/max(h,w); im=Image.fromarray((np.dstack([ramp(np.clip(m*1.12,0,1),ICE),al])*255).astype(np.uint8),'RGBA').resize((round(w*k),round(h*k)),Image.LANCZOS); s.paste(im,(i*224+(224-im.size[0])//2,224-im.size[1]))
s.save(S+'he-bang-cum.webp',quality=92,method=4)
s=Image.new('RGBA',(4*384,160))
for i,(l,al) in enumerate(arcs):
    g=np.clip(nd.gaussian_filter(np.pad(al,12),7)*1.1,0,1); l=np.pad(l,12); al=np.pad(al,12); c,a=over(ramp(l,BOLT),al,np.ones((*al.shape,3))*np.array((.50,.30,1.)),g*(1-al)*.8); s.paste(Image.fromarray((np.dstack([c,a])*255).clip(0,255).astype(np.uint8),'RGBA').resize((384,160),Image.LANCZOS),(i*384,0))
s.save(S+'he-loi-cung.webp',quality=92,method=4); b=Image.new('RGB',(1800,1),0)
P='/private/tmp/claude-501/s/785063431597/scratchpad/'

# thunder: strokes from the sky (top fades into it) and creeping arcs, both in two inks
def two(l,al,w,h,fade=False):
    im=lambda q:np.asarray(Image.fromarray((np.clip(q,0,1)*255).astype(np.uint8)).resize((w,h),Image.LANCZOS),np.float32)/255
    l,al=im(l),im(al); g=np.clip(nd.gaussian_filter(al,3)*.8+nd.gaussian_filter(al,9)*1.0,0,1)*(1-al); one=np.ones((h,w,3)); out=[]
    top=np.clip(np.linspace(0,1,h)/.34,0,1)[:,None]**1.4 if fade else 1
    for k in (0,1):
        c,a=over(ramp(l,BOLT),al,one*np.array((.46,.26,1.)),g*.9) if k==0 else over(one*np.array((.045,.012,.115)),al,one*np.array((.56,.32,1.)),np.clip(nd.gaussian_filter(al,2.2),0,1)*(1-al)*.85)
        out.append(Image.fromarray((np.dstack([c,a*top])*255).clip(0,255).astype(np.uint8),'RGBA'))
    return out
K='../immortality-cultivation/art-src/lab/vfx/thunder-ult/bolt-kit-v2/'; s=Image.new('RGBA',(6*192,2*448))
for i,n in enumerate(('hero-b','fork-b','hero-c','bundle-b','hero-d','fork-a')):
    a=np.asarray(Image.open(K+f'bolt2-{n}.v1-thick.png').convert('RGB').resize((383,680),Image.LANCZOS),np.float32)/255; m=a.max(-1); al=np.clip((m-.42)*2.6,0,1); fp=np.hypot(*np.mgrid[-4:5,-4:5])<=3.6; al=nd.gaussian_filter(nd.grey_dilation(al,footprint=fp),.8); l=nd.grey_dilation(m,footprint=fp); ys,xs=np.where(al>.3); l,al=l[ys.min():ys.max(),:],al[ys.min():ys.max(),:]; x0=max(0,int(np.median(xs))-140); l,al=l[:,x0:x0+280],al[:,x0:x0+280]
    for k,im in enumerate(two(np.pad(l,((0,0),(8,8))),np.pad(al,((0,0),(8,8))),192,448,True)): s.paste(im,(i*192,k*448))
s.save(S+'he-loi-troi.webp',quality=92,method=4); s2=s
s=Image.new('RGBA',(4*320,2*144))
for i,(l,al) in enumerate(arcs):
    for k,im in enumerate(two(np.pad(l,10),np.pad(al,10),320,144)): s.paste(im,(i*320,k*144))
s.save(S+'he-loi-cung.webp',quality=92,method=4)
b=Image.new('RGB',(1280,896+288),(112,118,113)); b.paste(s2,(0,0),s2); b.paste(s,(0,896),s); b.save(P+'g-troi.png')
