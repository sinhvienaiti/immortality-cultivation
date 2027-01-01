// Bind space is the painting, with +y down. A bone maps its rest pivot to
// a socket on its parent. No time integration, so resume and seek agree.
const rad=Math.PI/180, {sin,cos,hypot,atan2}=Math
function ramp(a,b,x){
  const v=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return v*v*(3-2*v)
}
const arc=(x,a,b,c,d)=>ramp(a,b,x)*ramp(d,c,x)
// Mountains and Rivers, in seconds from the first decoded sample.
// [inhale, rest, intensity, [change time, painted finger index][]].
// The file includes 2.864 s of air after the natural ending.
const phrases=[
  [7.62,15.98,0.63,[[8.37,2],[10.45,4],[13.92,1],[14.32,4],[14.62,6]]],
  [16.04,21.38,0.47,[[16.76,3],[18.65,5]]],
  [27.86,31.16,0.57,[[28.59,2],[28.8,6]]],
  [35.09,44.73,0.99,[[35.97,5],[36.4,2],[36.6,4],[37.21,0],[37.68,3],[38.09,5],[39.01,6],[39.41,4],[39.62,3],[39.81,4],[41.03,2],[41.34,1],[41.53,3],[41.98,5],[42.41,0],[42.8,2],[43.54,6],[43.84,4],[44.54,1]]],
  [44.73,51.51,0.76,[[45.0,4],[47.18,6],[47.61,3],[48.05,0],[48.53,4]]],
  [53.57,56.98,0.69,[[54.4,2],[54.9,5],[55.29,6],[55.99,3]]],
  [57.02,65.23,0.97,[[57.83,2],[58.33,4],[58.75,6],[59.46,3],[60.81,5],[61.31,3],[61.71,1],[62.15,4]]],
  [65.53,67.43,0.52,[[66.36,3],[66.75,4],[67.1,2]]],
  [67.45,73.03,0.96,[[68.06,3],[68.56,5],[69.0,6],[69.6,4],[71.11,0],[71.54,2],[71.98,5]]],
  [73.06,78.57,0.91,[[73.47,0],[74.99,3],[75.52,4],[75.88,6]]],
  [81.04,85.64,0.74,[[81.63,1],[82.28,3],[82.72,5],[83.99,2],[84.41,0],[84.83,2],[85.28,4]]],
  [85.65,93.36,0.9,[[86.12,2],[89.13,3],[89.56,5],[90.83,2],[91.26,0],[91.69,3],[92.09,5],[92.84,2]]],
  [94.07,97.55,0.59,[[94.76,3],[95.6,1],[95.99,4]]],
  [97.56,104.56,0.84,[[97.82,4],[98.16,6],[98.55,3],[98.95,5],[99.42,2],[100.13,0],[101.35,6],[101.93,4],[102.87,2],[103.29,5],[103.77,3],[104.15,1]]],
  [105.38,111.68,0.71,[[106.12,5],[106.94,3]]],
  [113.96,119.56,0.88,[[114.8,3],[115.23,6],[115.37,4],[117.19,2]]],
  [120.41,125.66,0.82,[[121.22,2],[121.68,5],[122.11,3],[122.47,1],[122.99,0],[123.43,2],[124.16,5],[125.32,1]]],
  [125.66,131.74,0.97,[[126.18,3],[126.79,6],[127.05,4],[127.27,2],[128.28,0],[128.52,2],[128.74,4],[128.96,5]]],
  [135.62,138.68,0.51,[[136.32,1],[136.73,3],[137.18,5],[137.56,6]]],
  [141.05,146.15,0.89,[[141.79,5],[142.19,6],[142.63,4],[143.51,3],[143.97,2],[144.41,1],[144.83,0]]],
  [147.22,153.49,0.91,[[147.99,6],[148.63,2],[149.16,4],[149.58,3],[149.95,1],[150.41,0],[150.8,2],[151.52,5],[152.38,1],[152.97,3]]],
  [153.51,160.97,1,[[154.23,1],[154.67,4],[155.01,2],[155.31,3],[155.97,5],[156.39,6],[157.29,4],[157.68,2],[158.1,4],[158.77,6],[159.39,3],[159.6,2],[159.82,4],[160.66,1]]],
  [160.98,166.55,0.94,[[161.13,5],[161.57,3],[164.56,1],[164.99,3],[165.71,6]]],
  [166.56,171.65,0.63,[[167.2,4],[168.91,2]]],
  [171.66,177.63,0.43,[[172.12,3]]]
]
function playing(time){
  const u=time===null?0:((time%182)+182)%182
  const line=phrases.find(([a,end])=>u>=a&&u<end)
  if(!line)return {air:0,lean:0,body:0,head:-.94,tail:0,u,keys:[]}
  const [a,end,strength,keys]=line
  const on=keys[0][0],duration=end-on
  const air=arc(u,a,on,on+.08,end-.08)*(.68+.32*strength)
  let swell=0
  for(let j=0;j<keys.length;j++){
    const start=keys[j][0],stop=keys[j+1]?.[0]??end
    if(stop-start>.72)swell=Math.max(swell,arc(u,start,start+.38,stop-.26,stop+.17))
  }
  const lean=strength*(.65+.35*swell)*
    arc(u,on-.1,on+Math.min(1.08,.36*duration),end-Math.min(1.15,.42*duration),end)
  const lift=arc(u,a,on+.12,end-Math.min(.96,.46*duration),end)
  return {air,lean,body:-1.52*lean,head:-.94+.94*lift+1.41*air+1.69*lean,
    tail:6*air-5*lean,u,keys,end}
}
const lip=[1505,340],hip=[1430,606],neck=[1537,380]
const arms=[[[1444,422],[1275,495],[1253,401]],[[1596,445],[1560,530],[1414,405]]]
const knuckles=[[1234,354],[1254,354],[1264,353],[1288,353],[1377,365],[1388,364],[1399,360]]
export const boneCount=33
export function point(m,b,x,y){
  const j=b*6
  return [m[j]*x+m[j+2]*y+m[j+4],m[j+1]*x+m[j+3]*y+m[j+5]]
}
function distance(a,b){return hypot(b[0]-a[0],b[1]-a[1])}
function direction(a,b){return atan2(b[1]-a[1],b[0]-a[0])}
export function pose(m,t,music=null){
  function bone(b,p,q,angle){
    const c=cos(angle),s=sin(angle),j=6*b
    m[j]=c;m[j+1]=s;m[j+2]=-s;m[j+3]=c
    m[j+4]=q[0]-p[0]*c+p[1]*s
    m[j+5]=q[1]-p[0]*s-p[1]*c
  }
  function child(id,parent,p,a){
    bone(id,p,point(m,parent,...p),a+atan2(m[6*parent+1],m[6*parent]))
  }
  const state=playing(music)
  const {air,body,head,tail,u,lean}=state
  const angle=rad*body,tilt=angle+rad*head
  bone(0,hip,hip,0)
  bone(1,hip,hip,angle)
  bone(2,hip,[hip[0]-1.6*air,hip[1]-4.9*air],angle)
  child(3,2,neck,.35*head*rad)
  child(4,3,neck,.65*head*rad)
  // Counter-rotate the far end as the player raises his chin.
  const compensation=Math.min(7.9,Math.max(-7.9,3.15*head+.28*tail))
  const flute=tilt-compensation/350
  bone(5,lip,point(m,4,...lip),flute)
  const lag=playing(music===null?null:music-.24)
  const breeze=sin(1.42*t+.48*sin(.74*t))
  child(6,5,[1160,363],.132*sin(1.42*(t-3)+.47*sin(.74*(t-3)))+.45*(lag.head-head)*rad)
  child(7,4,[1560,259],rad*(lag.head-head+1.8*breeze))
  child(8,4,[1558,222],rad*(lag.head-head+.72*sin(2.1*t)))
  child(9,4,[1490,266],rad*(lag.head-head+2.8*sin(1.62*t-.4)))
  // Two circles intersect at the elbow. Preserve both painted lengths
  // while the shoulder opens and the wrist travels with the instrument.
  for(let side=0;side<2;side++){
    const [s,e,w]=arms[side],id=10+4*side
    const root=point(m,2,...s),end=point(m,5,...w)
    root[0]+=(side?1:-1)*(1.35*air+(side?13.5:1.4)*lean)
    const a=distance(s,e),b=distance(w,e),d=distance(root,end)
    const heading=direction(root,end)-Math.acos(Math.min(1,Math.max(-1,(a*a+d*d-b*b)/(2*a*d))))
    const elbow=[root[0]+a*cos(heading),root[1]+a*sin(heading)]
    bone(id,s,root,heading-direction(s,e))
    bone(id+1,w,end,direction(end,elbow)-direction(w,e))
    bone(id+2,w,end,flute)
    child(id+3,id+1,w,rad*(1.48*sin(1.45*t-.9)+.62*(lag.head-head)))
  }
  for(let f=0;f<7;f++){
    let lift=0
    for(let j=0;j<state.keys.length;j++){
      const [start,key]=state.keys[j]
      if(key!==f)continue
      const stop=state.keys[j+1]?.[0]??state.end
      const release=j+1===state.keys.length?Math.min(.36,(stop-start)*.35):.076
      lift=Math.max(lift,5.85*arc(u,start-.044,start+.044,stop-release,stop))
    }
    const k=knuckles[f],target=point(m,5,...k)
    const bend=(f<4?-.009:.018)*lift
    target[0]+=sin(flute)*lift*.9
    target[1]-=cos(flute)*lift*(f<4?.89:.50)
    bone(18+f,k,target,flute+bend)
  }
  const response=playing(music===null?null:music-.4),cycle=t%30
  const look=arc(cycle,1.7,3.52,4.93,6.81),sniff=arc(cycle,20.3,23.32,24.12,26.94)
  const chest=.5-.5*cos(1.91*t+.28*sin(t))
  const base=[1751,676],nape=[1735,601]
  bone(25,base,[base[0]-1.35*chest,base[1]-2.36*chest],0)
  const follow=-3.73*response.lean+.53*response.air
  child(26,25,base,rad*(follow-3.95*look-4.72*sniff))
  child(27,26,nape,rad*(-4.8*look-11.65*sniff+.65*sniff*sin(6*t)))
  for(let side=0;side<2;side++){
    const v=cycle-12.21-side*.52
    const twitch=arc(v,-.23,0,.08,.47)-.2*arc(v,.41,.55,.57,.91)
    child(28+side,27,side?[1750,571]:[1752,557],
      rad*((side?-14:10)*twitch+(side?3:-2)*look+2*sniff))
  }
  child(30,1,[1410,505],-.012*air)
  child(31,25,base,.012*chest)
  child(32,2,neck,.008*air)
}

// Smooth only at the sockets. Points on the face, bore, palms and skull
// have unit weight. Compute the field once, never per fragment or frame.
function player(x,y,mix){
  mix(1,ramp(626,588,y))
  mix(30,ramp(575,535,y))
  mix(2,ramp(535,495,y))
  mix(32,ramp(485,452,y)*arc(x,1410,1442,1500,1531))
  mix(3,ramp(418,384,y))
  mix(4,ramp(398,361,y))
  mix(8,ramp(1562,1586,x)*ramp(251,231,y))
  mix(9,ramp(1494,1472,x)*arc(y,257,281,311,335))
  mix(7,ramp(1583,1619,x)*arc(y,269,307,420,459))
  for(let side=0;side<2;side++){
    const id=10+4*side
    const shoulder=side?ramp(1642,1607,x):1
    const zone=(side?ramp(1371,1411,x):ramp(1431,1391,x))*shoulder
    const seam=side?400+.56*(x-1420):398+.34*(x-1310)
    const cuff=side?arc(x,1378,1410,1442,1479):ramp(1252,1212,x)
    const edge=side?562+.16*(x-1460):534-.19*(x-1320)
    const limb=zone*ramp(edge+28,edge-12,y)*ramp(seam-19,seam+12,y)
    const forearm=side?ramp(1573,1534,x-.23*(y-530)):ramp(1295,1256,x+.45*(y-495))
    const hem=cuff*ramp(446,481,y)
    const w0=limb*(1-hem)*(1-forearm), w1=limb*(1-hem)*forearm, w2=limb*hem
    if(w0)mix(id,w0/(1-w1-w2))
    if(w1)mix(id+1,w1/(1-w2))
    mix(id+3,w2)
    const hand=side?ramp(1437,1405,x)*ramp(1330,1350,x):ramp(1305,1273,x)
    mix(id+1,hand*arc(y,393,419,462,492))
    mix(id+2,hand*ramp(423,393,y))
  }
  const line=356.4-.03*(x-1155)
  const pipe=arc(y,line-27,line-9,line+8,line+29)
  mix(5,Math.max(pipe,ramp(1469,1432,x)*ramp(398,373,y)))
  mix(6,ramp(1192,1172,x)*arc(y,363,382,430,462))
  mix(0,ramp(585,625,y))
}
function deer(x,y,mix){
  mix(31,ramp(730,695,y))
  mix(25,ramp(707,671,y))
  mix(26,ramp(691,652,y)*ramp(1664,1704,x))
  mix(27,ramp(624,585,y))
  mix(28,ramp(558,538,y)*ramp(1740,1750,x))
  mix(29,ramp(1750,1772,x)*ramp(591,568,y))
}
const vertex=`#version 300 es
layout(location=0) in vec4 rest;
layout(location=1) in vec4 ids;
layout(location=2) in vec4 weights;
uniform mat3x2 bones[${boneCount}];
out vec2 uv;
void main(){
  mat3x2 m=bones[int(ids.x)]*weights.x+bones[int(ids.y)]*weights.y+
           bones[int(ids.z)]*weights.z+bones[int(ids.w)]*weights.w;
  vec2 q=m*vec3(rest.xy,1.);
  gl_Position=vec4(q*vec2(1./960.,-1./540.)+vec2(-1.,1.),0.,1.);
  uv=rest.zw/vec2(640.,800.);
}`
const fragment=`#version 300 es
precision highp float;
uniform sampler2D figures;
in vec2 uv;
out vec4 color;
void main(){color=texture(figures,uv);}`

export function rig(gl,link){
  const data=[],indices=[],field=new Float64Array(boneCount)
  function mix(j,v){
    if(!v)return
    for(let k=0;k<field.length;k++)field[k]*=1-v
    field[j]+=v
  }
  function grid(x,y,w,h,u,v,step,bind){
    const start=data.length/12,stride=w/step+1
    for(let b=0;b<=h;b+=step)for(let a=0;a<=w;a+=step){
      field.fill(0);field[0]=1
      bind(x+a,y+b,mix)
      const ids=[0,0,0,0]
      const weights=[0,0,0,0]
      let total=0
      for(let k=0;k<field.length;k++)if(field[k]){
        const j=weights.indexOf(Math.min(...weights))
        if(field[k]>weights[j]){
          total+=field[k]-weights[j]
          ids[j]=k;weights[j]=field[k]
        }
      }
      const n=start+b/step*stride+a/step
      data.push(x+a,y+b,u+a,v+b,...ids,...weights.map(q=>q/total))
      if(a<w&&b<h)indices.push(n,n+1,n+stride,n+stride,n+1,n+stride+1)
    }
  }
  grid(1560,504,280,240,0,480,4,deer)
  grid(1072,184,640,472,0,0,4,player)
  // Extra UVs in the same hand mesh fold over the restored flute grain.
  for(const [left,x,u] of [[true,1224,300],[false,1340,404]]){
    grid(x,316,96,72,u,490,2,(a,b,blend)=>{
      blend(5,1)
      // Blend neighbouring finger rotations over a shared skin, anchoring
      // the palm and thumb. The bore underneath always stays rigid.
      const line=left?a:a-.44*(b-342)
      const tips=left?[1247,1268,1284,1300]:[1350,1363,1379]
      const free=left?ramp(1233,1246,line)*ramp(360,347,b):
        ramp(1406,1383,a)*ramp(369,348,b)*ramp(1401,1383,line)
      if(!free)return
      let j=0
      while(j+2<tips.length&&line>tips[j+1])j++
      const t=ramp(tips[j],tips[j+1],line)
      const first=left?18:22
      if(t<1)blend(first+j,free*(1-t)/(1-free*t))
      blend(first+j+1,free*t)
    })
  }
  const pass=link(gl,vertex,fragment),vao=gl.createVertexArray()
  gl.useProgram(pass.program)
  gl.uniform1i(pass.figures,4)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
  for(let i=0;i<3;i++){
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,4,gl.FLOAT,false,48,16*i)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  const count=indices.length,m=new Float32Array(6*boneCount)
  return (t,music)=>{
    pose(m,t,music)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(pass.program)
    gl.bindVertexArray(vao)
    gl.uniformMatrix3x2fv(pass.bones,false,m)
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0)
    gl.bindVertexArray(null)
    gl.disable(gl.BLEND)
  }
}
