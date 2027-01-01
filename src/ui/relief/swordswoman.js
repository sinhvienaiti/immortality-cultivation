// xa390 • Từ lưới, ổ khớp, bốn trọng số và bộ vẽ WebGL2 của xa384.
// Đơn vị khi giải khớp là điểm ảnh của bản B. Dữ liệu lưu ở thang 0–1.


const rad=Math.PI/180,{sin,cos,atan2}=Math
function ramp(a,b,x){
 const v=Math.max(0,Math.min(1,(x-a)/(b-a)))
 return v*v*(3-2*v)
}
const arc=(x,a,b,c,d)=>ramp(a,b,x)*ramp(d,c,x)
function phrase(t,spans,start=0){
 const period=spans.reduce((a,b)=>a+b,0)
 let x=((t-start)%period+period)%period,i=0
 while(i+1<spans.length&&x>=spans[i])x-=spans[i++]
 return {x,i,u:x/spans[i]}
}
const breaths=[4.82,5.27,4.24,4.91,5.38,4.56,5.2]
const moves=[3.82,3.39,4.07,3.61,3.24,4.12,3.63,3.18]
const tilt=[1.06,-.87,.98,-1.1,.83,-.94,1.02,-.82]
function balance(t){
 const {i,u}=phrase(t,moves)
 return tilt[i]+(tilt[(i+1)%8]-tilt[i])*ramp(.015,.96,u)
}
function breeze(t){
 const {i,u}=phrase(t,[5.05,3.82,6.23,4.09,5.49,4.68,6.16],.04)
 return [.89,.57,.98,.45,.84,.66,.92][i]*(.86*arc(u,0,.38,.42,.97)+.14*arc(u,.31,.52,.57,1))
    +.055*sin(2.43*t+.4*sin(1.56*t))
}
export function point(m,b,x,y)   {
 const j=b*6
 return [m[j]*x+m[j+2]*y+m[j+4],m[j+1]*x+m[j+3]*y+m[j+5]]
}

function windRig(info,m){
 const N=info.N,dt=1/120
 const rows=Object.entries(info.ribbons),pixels=new Float32Array(rows.length*(N+1)*4)
 const cycles=[4.72,5.31,6.4,4.15,5.87,4.95,6.1],strength=[1,.83,.97,.74,.95,.92,.81]
 const span=cycles.reduce((a,b)=>a+b)
 function wind(t){
  let x=((t+1.66)%span+span)%span,i=0
  while(i+1<cycles.length&&x>=cycles[i])x-=cycles[i++]
  const u=x/cycles[i]
  return strength[i]*(.835*arc(u,i===0||i===3?.158:.095,i===0||i===3?.258:.296,.352,.894)+.165*arc(u,.226,.493,.515,.73))
 }
 // Nhiễu liên tục theo thời gian, không có nhịp quạt lặp.
 const random=Float32Array.from({length:521},(_,i)=>Math.sin((i+8)*175.977)*47613.41%1)
 function noise(t){
  const a=Math.floor(t),k=(a%521+521)%521
  return random[k]+(random[(k+1)%521]-random[k])*ramp(0,1,t-a)
 }
 // Giữ wind riêng cho cảnh xa403. Chỉ luồng đi qua dùng chung giữa các chất liệu.
 const turn=2*Math.PI
 function passing(t){
  const {i,x}=phrase(t,[10.41,12.76,8.93,13.57,11.09,9.36],1.74)
  return [1,.84,.96,.78,.93,.81][i]*arc(x,0,.74,.82,2.59)
 }
 function locks(t,i,q){
  const u=t-.093*sin(i*.83)-.006*i
  const phase=turn*u/2.71+.36*sin(.79*u)+.14*noise(.63*u+107)
  const quiet=1-.965*arc(phrase(t,[14.13,12.37,16.66],5.03).x,0,.91,2.63,3.56)
  const crest=.407*sin(phase)+.078*sin(turn*u/2.19+.39*i)+.04*noise(1.31*u+21*i)
  const tip=q*q*(.085*sin(turn*u/(.744+.036*(i%6))+.87*i)+.045*noise(3*u+i*11))
  return .439+quiet*(crest+tip)-.21*(1-quiet)+.22*passing(t)
 }
 const lag=[.86,1.03,1.21,1.45,1.57],cycle=[5.83,6.04,6.17,6.31,5.74]
 function voile(t,i){
  const u=t-lag[i],phase=turn*u/cycle[i]-.29*i+.18*sin(.59*u+i)
  const quiet=1-.973*arc(phrase(t,[13.74,17.06,14.86],8.85).x,0,1.05,2.8,4.08)
  return .44+quiet*(.49*sin(phase)+.047*sin(turn*u/7.54+.9*i)+.039*noise(.68*u+319+i*14))+.206*passing(u)
 }
 function satin(t){
  const u=t-1.92
  return .855*sin(turn*u/9.47+.155*sin(.78*u))+.096*sin(turn*u/7.28)+.044*noise(.44*u+255)+.26*passing(u)
 }
 const chains=rows.map(([key,r],i)=>{
  const points=r.chain.map(([x,y])=>[1024*x,1536*y])
  const [x,y]=points[0]
  const fields=Array.from({length:N+1},(_,j)=>{
   const q=j/N,[px,py]=points[j]
   return {x:px,y:py,dx:px-points[Math.max(0,j-1)][0],dy:py-points[Math.max(0,j-1)][1],
    mass:1.14+.43*q,stiff:178-93*q,
    lag:q*(.36+.74*r.lag),theta:0,v:0,fold:0,z:0}
  })
  return {key,r,i,fields,x,y,xx:x,yy:y,ox:x,oy:y}
 })
 function step(t,init){
  for(const c of chains){
   const {r,i,fields,x,y}=c
   const [a,b]=point(m,r.parent,x,y)
   if(init){c.ox=c.xx=a;c.oy=c.yy=b}
   const ax=(a-2*c.xx+c.ox)/(dt*dt),ay=(b-2*c.yy+c.oy)/(dt*dt)
   c.ox=c.xx;c.oy=c.yy;c.xx=a;c.yy=b
   const wave=voile,idx=i
   for(let j=1;j<=N;j++){
    const p=fields[j],q=j/N,u=t-p.lag,g=wave(u,idx,q)
    const delay=.71
    const force=(.56+.9*q)*(g-.47)
    const curl=(wave(u-delay,idx,q)-g)*(q-.53)*1.64
    const inertia=(ax*p.dy-ay*p.dx)/Math.max(1,Math.hypot(p.dx,p.dy))
    const target=r.gain*(force+curl)+Math.tanh(inertia/85)*.006*q
    const k=p.stiff/p.mass,drag=1.95*Math.sqrt(k)
    const twist=wave(u+delay*.58,idx,q)-wave(u-delay*.53,idx,q)+.12*noise(1.23*u+(i+16)*1.81)
    if(init){p.theta=target;p.v=p.z=0;p.fold=twist}
    p.v+=dt*(k*(target-p.theta)-drag*p.v);p.theta+=dt*p.v
    p.z+=dt*(k*(twist-p.fold)-drag*p.z);p.fold+=dt*p.z
   }
  }
 }
 function output(alpha,dt2){
  let l=0
  for(const {fields,r,i,key,x,y} of chains){
   const [rx,ry]=point(m,r.parent,x,y)
   let a=rx,b=ry
   const rootAngle=atan2(m[r.parent*6+1],m[r.parent*6])
   for(let j=0;j<=N;j++){
    const p=fields[j],q=j/N
    const rot=p.theta+p.v*dt2+rootAngle*(1-q)**4
    // Độ phồng theo chiều sâu làm chiều dài chiếu thay đổi ít hơn 2,5%.
    const projection=1+.018*Math.tanh(2.6*p.fold)*q
    a+=(p.dx*cos(rot)-p.dy*sin(rot))*projection;b+=(p.dx*sin(rot)+p.dy*cos(rot))*projection
    const factor=[2.42,2.92,3,3.62,4.07][i]
    pixels[l++]=(a-p.x)*alpha*.76
    pixels[l++]=((b-p.y)*factor+(ry-y)*(1-factor)*(1-q))*alpha
    pixels[l++]=p.fold*alpha*q
    pixels[l++]=alpha*(p.theta/r.gain)*q
   }
  }
  return pixels
 }
 return {step,output,wind,noise,locks,satin,passing}
}

// xa414. Viền da trên ô dau, theo toạ độ bản B. Hai bên tai lệch
// độ cao, gồm cả phần bị tóc mai che và dái tai tại móc 20, 21.
const skin=[
 [724,121],[736,120],[751,128],[762,141],[769,156],
 [782,155],[785,158],[783,166],[775,182],[770,187],[765,187],
 [761,200],[752,211],[750,233],[700,233],[699,211],[692,199],
 [689,188],[683,188],[676,177],[671,166],[671,160],[684,158],
 [691,145],[703,131]
]
function hairFreedom(x,y){
 if(y<99||x<650||x>806)return 1
 let inside=false,dist2=20*20
 for(let i=0,j=skin.length-1;i<skin.length;j=i++){
  const [a,b]=skin[j],[u,v]=skin[i],dx=u-a,dy=v-b
  if((b>y)!==(v>y)&&x<a+(y-b)*dx/dy)inside=!inside
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
  dist2=Math.min(dist2,(x-a-t*dx)**2+(y-b-t*dy)**2)
 }
 // Chừa hơn một đường chéo ô lưới (3,38 px) để cả tam giác
 // chạm da đứng yên. Dải chuyển 16 px nằm ngoài đường viền.
 return inside?0:ramp(4,20,Math.sqrt(dist2))
}

// Biên độ theo nét thật, tính trước một lần cho mỗi đỉnh lưới.
// Tóc gáy và bốn sợi độc lập dùng chung bộ đệm với tóc mái.
function nearHair(info,v,cloth){
 const start=info.ranges.gay[0],end=info.ranges.kiem[0]
 const hair=new Float32Array(4*info.vertices),data=[]
 const bins=17,fields=new Float32Array(10*bins*3)
 const clamp=(x)=>Math.max(0,Math.min(1,x))
 for(const [key,[a,b]] of Object.entries(info.ranges)){
  if(a<start||a>=end||!['dau','bui'].includes(key))continue
  for(let k=a;k<b;k++){
   const x=v[k*16]*1024,y=v[k*16+1]*1536
   const side=Math.abs(x-728),rim=ramp(23,55,side),high=ramp(168,128,y)
   const free=Math.max(rim,high*ramp(5,42,side))
   const t=clamp((side*.7+.6*Math.max(0,y-104))/110)
   const i=x<728?3:9
   const weight=key==='dau'?hairFreedom(x,y):1
   const amp=weight*((.52+5.4*t)*free*ramp(53,114,y)*ramp(566,646,x)*ramp(246,207,y)
       +1.35*ramp(66,24,y)*ramp(6,46,side))
   const fine=false
   if(amp>0){
    const f=t*(bins-1),j=Math.min(bins-2,Math.floor(f))
    const [dx,dy]=[.92,.42]
    data.push(4*k,3*(i*bins+j),f-j,amp*dx,amp*dy,Math.min(1,amp/3)*(fine?.2:1))
   }
  }
 }
 const wisps=[0,1,2,3].map(i=>info.ranges['soi'+i])
 const roots=[666,666,673,673],lengths=[135,185,156,115]
 const freq=[2.18,1.74,2.42,1.97],amps=[12,14.5,12.8,11]
 const d=Float32Array.from(data)
 function update(t,alpha,m,silk){
  hair.fill(0,4*start,4*end)
  // Giữ nhịp gió xg298 cho búi và tóc mái.
  const lean=(u)=>{
   const {i,x}=phrase(u,[10.72,12.47,9.44,13.22,11.43,12.02],3.03)
   return balance(u)+3.42*Math.tanh((1.94*balance(u-.3)+(i%2===0?1:-1)*4.96*arc(x,.08,1.23,1.47,3.08)-.22*sin(1.34*u))/2.66)
  }
  const inertia=(lean(t)-lean(t-.21))*.093
  for(let i=3;i<=9;i+=6)for(let j=0,k=3*i*bins;j<bins;j++){
   const f=j/(bins-1),u=t-.024*(i*7%9)-f*(.19+.014*(i%6))
   const g=cloth.locks(u,i,f*.3),n=cloth.noise(u*(1.22+.073*(i%7))+i*4.72)
   const lift=g-cloth.locks(u-.24,i,f*.3)
   const force=.77-1.63*g-.19*lift+(i<15?.18:.32)*n+inertia
   fields[k++]=force*alpha
   fields[k++]=(force+.16*cloth.noise(1.9*u+i*7.2))*alpha
   fields[k++]=(.46*force+.38*lift+.21*n)*alpha
  }
  for(let j=0;j<d.length;j+=6){
   const o=d[j],k=d[j+1],f=d[j+2]
   hair[o]=d[j+3]*(fields[k]+f*(fields[k+3]-fields[k]))
   hair[o+1]=d[j+4]*(fields[k+1]+f*(fields[k+4]-fields[k+1]))
   hair[o+2]=d[j+5]*(fields[k+2]+f*(fields[k+5]-fields[k+2]))
   hair[o+3]=d[j+5]*alpha
  }
  // xa413. Trọng số lưới chuyển từ đầu sang vai. Phần nặng trễ dần
  // xuống hông, sóng nhỏ chỉ khuấy mép tự do và ngọn dưới voan.
  const [a,b]=info.ranges.gay
  for(let k=a;k<b;k++){
   const x=v[k*16]*1024,y=v[k*16+1]*1536
   const q=ramp(178,560,y),edge=ramp(33,128,Math.abs(x-719))
   const u=t-.006*(y-175),w=ramp(174,310,y)*alpha
   hair[k*4]=w*((2.7+1.8*q)*sin(1.29*u+.23*sin(.72*u))+
      edge*(.84+1.5*q)*sin(2.16*u+.022*x)+q*.64*sin(.073*x+2.72*u))
   hair[k*4+1]=w*edge*(.74+1.4*q)*sin(1.76*u-.034*x)
  }
  // Bốn gốc ghim dưới thái dương. Độ cong mở rồi khép
  // theo sóng chạy dọc từng sợi, sớm hơn chuyển động ngọn.
  for(let i=0;i<4;i++){
   const [first,last]=wisps[i]
   for(let k=first;k<last;k++){
    const x=v[k*16]*1024
    const q=Math.min(1,Math.max(0,(roots[i]-x)/lengths[i]))
    const u=t-q*(.92+.14*i),p=u*freq[i]+i*1.87+.39*sin(.81*u+i)
    const w=alpha*q*(.62+.38*q)
    const bow=4*q*(1-q)
    hair[4*k]=w*(2.35*cos(p-.35)+1.36*sin(2.14*p+.6*i))
    hair[4*k+1]=amps[i]*w*(.82*sin(p)+.18*sin(1.73*p+i))+
      alpha*bow*(3.8*sin(p+1.35)+1.4*sin(2.31*p-.6*q))
   }
  }
  return hair
 }
 return {update,bytes:hair.byteLength+d.byteLength+fields.byteLength,start,end}
}

export function actor(info,vertices){
 const m=new Float32Array(info.bones*6),p=info.anchors.map(([x,y])=>[x*1024,y*1536])
 function bone(b,[x,y],[u,v],angle){
  const c=cos(angle),s=sin(angle),j=6*b
  m[j]=c;m[j+1]=s;m[j+2]=-s;m[j+3]=c
  m[j+4]=u-x*c+y*s;m[j+5]=v-x*s-y*c
 }
 const angle=(b)=>atan2(m[6*b+1],m[6*b])
 function child(id,parent,a){
  bone(id,p[id],point(m,parent,...p[id]),a+angle(parent))
 }
 function body(t,reduced){
  const {u}=phrase(t,breaths,-.56)
  const air=arc(u,0,.4,.434,1),lean=balance(t),hip=-1.7*balance(t+.16)
  const turn=.81*balance(t-.23)+.10*sin(1.34*t)
  bone(0,p[0],p[0],0)
  bone(1,p[1],[752+hip,470],-.07*rad*lean)
  bone(3,p[3],[752+hip,470-2.3*air],.37*rad*lean)
  child(5,3,rad*turn-angle(3))
  const sword=.397*balance(t-.39)+.126*sin(1.41*t)
  bone(7,p[7],point(m,3,...p[7]),rad*sword)
  return {air,turn,sword}
 }
 const cloth=windRig(info,m),locks=nearHair(info,vertices,cloth)
 const swing=new Float64Array(19),speed=swing.slice(),last=swing.slice(),prior=swing.slice()
 const lights=new Float32Array(17),dt=1/120
 let frame=-Infinity,was=false
 function step(at,init){
  body(at,false);cloth.step(at,init)
  for(let j=0;j<6;j++){
   const [parent,length]=info.hang[j],id=20+j
   const pos=point(m,parent,...p[id])[0],len=length*1536
   if(init){last[j]=prior[j]=pos;swing[j]=speed[j]=0}
   const acceleration=(pos-2*last[j]+prior[j])/(dt*dt)
   prior[j]=last[j];last[j]=pos
   // Con lắc trong hệ quy chiếu gắn tại móc, góc dương sang trái.
   const gravity=5420/len,drag=j<15?2.06:2.7
   // Chỉ xung ngắn kích con lắc, phần còn lại theo gia tốc điểm treo.
   const wind=cloth.passing(at-1.38-.0018*len)*(j<4?236:j===4?82:155)
   speed[j]+=dt*((acceleration+wind)/len-gravity*sin(swing[j])-drag*speed[j])
   swing[j]+=dt*speed[j]
  }
 }
 function pose(t,reduce=false,rest=false){
  const reduced=false
  const target=Math.floor(t/dt)
  if(!reduced){
   if(was||target<frame||target-frame>120){
    frame=target-360;step(frame*dt,true)
   }
   while(frame<target)step(++frame*dt,false)
  }
  was=reduced
  const state=body(t,reduced)
  for(let j=0;j<6;j++){
   const [parent]=info.hang[j],id=20+j
   const theta=reduced?0:swing[j]+speed[j]*(t-frame*dt)
   bone(id,p[id],point(m,parent,...p[id]),angle(parent)+theta)
   if(j<17){
    const phase=sin(t*(1.36+.053*j)+j*2.41+theta*6)
    lights[j]=reduced?0:Math.pow(Math.max(0,phase),140)*Math.min(1,.18+Math.abs(speed[j])*8)
   }
  }
  const blink=reduced?0:arc(phrase(t,[10.54,12.25,8.86,13.12,9.32],4.19).x,0,.085,.117,.248)
  const alpha=rest?0:reduce?.25:1
  const silk=cloth.output(alpha,t-frame*dt)
  if(alpha<1){
   for(let i=0;i<m.length;i++){const v=i%6===0||i%6===3?1:0;m[i]=v+alpha*(m[i]-v)}
   for(let i=0;i<lights.length;i++)lights[i]*=alpha
  }
  const hair=locks.update(t,alpha,m,silk)
  return {wind:cloth.wind(t),satin:[cloth.satin(t),cloth.satin(t-.68),cloth.satin(t-1.46)],hair,...state,blink:blink*alpha,m,lights,silk,alpha}
 }
 return Object.assign(pose,{locks})
}
const vertex=(n)=>`#version 300 es
layout(location=4) in vec4 drift;
out vec2 glow;
layout(location=0) in vec4 rest;
layout(location=1) in vec4 ids;
layout(location=2) in vec4 weights;
layout(location=3) in vec4 track;
uniform highp sampler2D silk;
out vec3 sheen;
out vec2 threadUV;
uniform float amount;
uniform vec3 satin;
uniform mat3x2 bones[${n}];
uniform vec4 box;
uniform vec3 gems[17];
out vec2 uv;
out vec2 local;
flat out vec3 gem;
flat out int part;
vec4 alongStrip(int i,float f){
  int j=min(int(f),23);
  return mix(texelFetch(silk,ivec2(j,i),0),texelFetch(silk,ivec2(j+1,i),0),f-float(j));
}
void main(){
  mat3x2 m=bones[int(ids.x)]*weights.x+bones[int(ids.y)]*weights.y+
           bones[int(ids.z)]*weights.z+bones[int(ids.w)]*weights.w;
  local=rest.xy*vec2(1024.,1536.);
  vec2 q=m*vec3(local,1.);
  sheen=vec3(0.);
  threadUV=vec2(0.);
  if(track.x>0.){
    int i=int(track.x)-1;
    float f=24.*track.y;
    int j=min(int(f),23);
    vec4 d=mix(texelFetch(silk,ivec2(j,i),0),texelFetch(silk,ivec2(j+1,i),0),f-float(j));
    // Chia sẻ trường gió dọc mép gấp, hai phía nhìn cùng một dải vải.
    if(i>=1&&i<=3){
      float cut=local.y+.57*(local.x-374.);
      vec4 top=alongStrip(1,24.*clamp((605.-local.x)/548.,0.,1.));
      vec4 mid=alongStrip(2,24.*clamp((640.-local.x)/492.,0.,1.));
      vec4 low=alongStrip(3,24.*clamp((694.-local.x)/372.,0.,1.));
      d=mix(mix(top,mid,smoothstep(605.,772.,cut)),low,smoothstep(749.,927.,cut));
    }
    if(i>=1&&i<=3)d.y*=1.+.25*(1.-smoothstep(172.,398.,local.x))*smoothstep(502.,680.,local.y)*(1.-smoothstep(695.,773.,local.y));
    float side=track.z;
    if(i>=1&&i<=3)side=tanh((local.y+.55*local.x-924.)/174.);
    vec2 extra=vec2(0.);
    if(abs(side)>1.4){
      threadUV=vec2(sign(side),1.+amount);
      extra=vec2(4.,8.)*sin(17.*abs(side)+f*.285)*d.z;
    }else{
      float twist=d.z*side;
      extra=vec2(7.,12.)*twist;
      sheen=vec3(d.z,d.w,side)*track.w;
    }
    float influence=track.w;
    if(i>=1&&i<=3)influence=1.-smoothstep(525.,645.,local.x);
    q=mix(q,local+d.xy+extra,influence);
  }
  if(track.x==0. && ids.x!=7. && ids.x<20. && local.y>497.){
    float h=smoothstep(497.,1145.,local.y);
    float phase=clamp(.58*h+.00061*(local.x-430.),0.,1.);
    float v=mix(mix(satin.x,satin.y,phase),mix(satin.y,satin.z,phase),phase);
    float pleat=sin(.022*local.x-.008*local.y+v)*.13;
    q+=amount*h*vec2(20.*v,18.*(v+pleat*(satin.z-satin.x)));
    sheen=vec3(v*.33,0.,0.)*amount*h;
  }
  // Ô trống khi không phải sợi. Hai phía cổ dùng chung hệ số màu.
  if(track.x==0. && (ids.x==5. || ids.x==3. || ids.x==1.)){
    vec2 neck=abs(local-vec2(726.,232.));
    threadUV.x=(1.-smoothstep(30.,51.,neck.x))*(1.-smoothstep(24.,59.,neck.y));
  }
  q+=drift.xy;glow=drift.zw;
  gl_Position=vec4((box.xy+q*box.zw)*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  uv=rest.zw;
  part=int(ids.x);
  gem=part>=20&&part<37?gems[part-20]:vec3(0.);
}`
const frag=`#version 300 es
precision highp float;
in vec2 glow;
uniform sampler2D locks;
uniform sampler2D figures;
uniform sampler2D studio;
uniform int mode;
uniform float wire;
uniform float blink;
uniform vec2 pixel;
in vec2 uv;
in vec2 local;
flat in vec3 gem;
flat in int part;
in vec3 sheen;
in vec2 threadUV;
uniform vec3 strand[5];
out vec4 color;
void main(){
 if(mode==0){color=texture(studio,uv);return;}
 if(threadUV.y>=1.){
   float fade=sin(3.141593*uv.x)*(.235+.15*uv.y)*(threadUV.y-1.)*(1.-smoothstep(.0,.98,abs(threadUV.x)));
   color=vec4(strand[int(uv.y*5.+.1)],1.)*fade;return;
 }
 color=uv.x<0.?texture(locks,vec2(-uv.x,uv.y)):texture(figures,uv);
 float warm=smoothstep(790.,1070.,local.x);
 vec3 grade=mix(vec3(.91,.955,1.01),vec3(1.03,.963,.965),warm);
 if(part==5 || part==7)grade*=vec3(1.052,1.023,1.);
 color.rgb*=mix(grade,vec3(1.),threadUV.x);
 if(glow.y>0.){
   float band=cos(.163*local.y-.068*local.x+glow.x*2.9);
   color.rgb=min(vec3(color.a),color.rgb*(1.+.105*glow.x+.052*band*glow.y));
 }
 if(sheen.x!=0. || sheen.y!=0.){
   float crease=sin(.023*local.x+.034*local.y+2.4*sheen.y+sheen.z*2.);
   float shine=smoothstep(.48,.94,color.r)*smoothstep(.03,.63,sheen.x)*(.45+.55*smoothstep(.17,.95,crease));
   float tilt=clamp(1.+.12*sheen.x*(.65+crease)+.072*sheen.y*sheen.z+.12*shine,.85,1.2);
   color.rgb=min(vec3(color.a),color.rgb*tilt);
 }
 if(mode==2){color=vec4(.41,.93,1.,1.)*(wire*smoothstep(.18,.83,color.a));return;}
 if(part==5 && uv.x>=0. && blink>0.){
   vec2 p=local.x<727.?local-vec2(708.9,165.):local-vec2(746.,163.8);
   float x=p.x/10.4;
   float h=max(0.,1.-x*x);
   float y=p.y+(local.x<727.?-.073:.125)*p.x;
   float rise=-3.6*h,fall=3.55*h;
   if(abs(x)<1. && y>-10. && y<fall+2.){
     float line=mix(rise,fall-.55,blink);
     float offset=(line-rise)*smoothstep(-10.,line,y);
     float lid=1.-smoothstep(line+.05,line+1.25,y);
     vec4 skin=texture(figures,uv-vec2(0.,pixel.y*offset));
     color=mix(color,skin,lid*smoothstep(0.,.3,h));
   }
 }
 if(gem.z>0.){
   vec2 d=local-gem.xy;
   float hot=smoothstep(.28,.78,color.r);
   color.rgb=min(vec3(color.a),color.rgb*(1.+gem.z*hot*1.38*exp(-dot(d,d)/21.)));
 }
}`
// box tính theo hệ toạ độ khung vẽ 0–1. Dùng chung GL của cảnh khi ghép.
export async function swordswoman(gl,base){
 const get=async(name)=>{
  const r=await fetch(new URL(name,base))
  if(!r.ok)throw Error(name+' '+r.status)
  return r
 }
 const [info,raw,atlas,bitmap]=await Promise.all([
  get('luoi.json').then(r=>r.json()),
  get('luoi.bin').then(r=>r.arrayBuffer()),
  get('atlas.json').then(r=>r.json()),
  get('lop.png').then(r=>r.blob()).then(blob=>createImageBitmap(blob,{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'}))
 ])
 const size=info.vertices*64
 const pose=actor(info,new Float32Array(raw,0,size/4)),program=gl.createProgram()
 for(const [kind,src] of [[gl.VERTEX_SHADER,vertex(info.bones)],[gl.FRAGMENT_SHADER,frag]]){
  const sh=gl.createShader(kind)
  gl.shaderSource(sh,src);gl.compileShader(sh)
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
  gl.attachShader(program,sh);gl.deleteShader(sh)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 const loc=(name)=>gl.getUniformLocation(program,name)
 const vao=gl.createVertexArray(),vb=gl.createBuffer(),ib=gl.createBuffer()

 gl.bindVertexArray(vao)
 gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(raw,0,size),gl.STATIC_DRAW)
 for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,64,16*i)}
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint8Array(raw,size),gl.STATIC_DRAW)
 const hb=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,hb);gl.bufferData(gl.ARRAY_BUFFER,info.vertices*16,gl.DYNAMIC_DRAW)
 gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,4,gl.FLOAT,false,16,0)
 gl.bindVertexArray(null)
 const textures=[],texels=[]
 function texture(im){
  const tex=gl.createTexture()
  textures.push(tex);texels.push(im.width*im.height)
  gl.bindTexture(gl.TEXTURE_2D,tex)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im)
  im.close()
 }
 texture(bitmap); textures.push(textures[0],textures[0]);texels.push(0,0)
 const plate=atlas.layers.dau
 gl.useProgram(program);gl.uniform1i(loc('figures'),0);gl.uniform1i(loc('studio'),1);gl.uniform1i(loc('locks'),3)
 gl.uniform2f(loc('pixel'),plate[6]/plate[2]/atlas.a[1],plate[7]/plate[3]/atlas.a[0])
 const fabric=gl.createTexture(),rows=Object.keys(info.ribbons).length
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,fabric)
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,info.N+1,rows)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 gl.uniform1i(loc('silk'),2)
 gl.uniform3fv(loc('strand'),new Float32Array([0.5882, 0.4039, 0.3686, 0.5686, 0.4078, 0.3608, 0.4, 0.3098, 0.298, 0.3294, 0.251, 0.2353, 0.1608, 0.149, 0.1765]))
 const amount=loc('amount')
 const bones=loc('bones'),box=loc('box'),mode=loc('mode'),wire=loc('wire'),blink=loc('blink'),gems=loc('gems')
 const glints=new Float32Array(51)
 for(let i=0;i<6;i++){glints[3*i]=info.hang[i][2]*1024-1.6;glints[3*i+1]=info.hang[i][3]*1536-1}
 const bytes=raw.byteLength+pose.locks.bytes+info.vertices*16+texels[2]*4+4*(texels[0]+texels[1]+info.bones*6+51+rows*(info.N+1)*8+65536)
 function draw(t,{rect=[0,0,1,1],room=false,mesh=0,rest=false,reduced=false}={}){
  const state=pose(t,reduced,rest)
  gl.useProgram(program);gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,hb)
  const {start,end}=pose.locks
  gl.bufferSubData(gl.ARRAY_BUFFER,start*16,state.hair,start*4,(end-start)*4)
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,textures[2])
  for(let i=1;i>=0;i--){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i])}
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,fabric)
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,info.N+1,rows,gl.RGBA,gl.FLOAT,state.silk)
  gl.uniform1f(amount,state.alpha);gl.uniform3fv(loc("satin"),state.satin)
  gl.activeTexture(gl.TEXTURE0)
  gl.uniformMatrix3x2fv(bones,false,state.m)
  gl.uniform4f(box,rect[0],rect[1],rect[2]/1024,rect[3]/1536)
  gl.uniform1f(blink,state.blink)
  for(let i=0;i<17;i++)glints[3*i+2]=state.lights[i]
  gl.uniform3fv(gems,glints)
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE)
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  if(room){gl.uniform1i(mode,0);gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_INT,0)}
  gl.uniform1i(mode,1);gl.drawElements(gl.TRIANGLES,info.triangles*3,gl.UNSIGNED_INT,0)
  if(mesh>0){gl.uniform1i(mode,2);gl.uniform1f(wire,mesh);gl.drawElements(gl.LINES,info.triangles*3,gl.UNSIGNED_INT,0)}
  gl.bindVertexArray(null);gl.disable(gl.BLEND)
  return state
 }
 function dispose(){
  gl.deleteTexture(fabric);textures.forEach(tex=>gl.deleteTexture(tex));gl.deleteBuffer(hb);gl.deleteBuffer(vb);gl.deleteBuffer(ib)
  gl.deleteVertexArray(vao);gl.deleteProgram(program)
 }
 return {draw,dispose,bytes,texels,info}
}

export const wind=windRig({ribbons:{},N:24},new Float32Array()).wind
