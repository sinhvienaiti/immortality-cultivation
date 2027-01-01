import {LakeWind, piece, rows} from "../portrait/motion"
import {playerDraw} from "../portrait/player-draw"

// All positions are in the original 1920 × 1080 room. Only the moving
// right-hand area needs a swap chain at the physical display resolution.
const vertex=`#version 300 es
uniform vec4 box;
uniform float bank;
out vec2 p,uv,other;
uniform highp int layer;
uniform float flap;
// Three photographs, two articulated folds. Trace each sheet from its
// crease to its tip, interpolating in wing space to keep a single edge.
vec2 wing(vec2 a,vec2 b,vec2 tip,vec2 camber,float u,float v){
  return mix(mix(a,b,v),tip,u)+camber*(u-u*u)*4.;
}
vec2 middle(bool near,float u,float v){
  return near ? wing(vec2(109.,79.),vec2(131.,95.),vec2(34.,78.),vec2(0.,-5.),u,v)
              : wing(vec2(160.,72.),vec2(159.,90.),vec2(221.,75.),vec2(0.,-2.),u,v);
}
vec2 raised(bool near,float u,float v){
  return near ? wing(vec2(141.,90.),vec2(111.,104.),vec2(32.,20.),vec2(2.,-7.),u,v)
              : wing(vec2(132.,73.),vec2(144.,89.),vec2(193.,12.),vec2(0.,-4.),u,v);
}
vec2 lowered(bool near,float u,float v){
  return near ? wing(vec2(94.,67.),vec2(133.,76.),vec2(51.,130.),vec2(-7.,-14.),u,v)
              : wing(vec2(158.,69.),vec2(151.,88.),vec2(196.,117.),vec2(6.,-5.),u,v);
}

void main(){
  uv=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 d=(uv-.5)*box.zw;
  other=uv;
  if(layer==4){
    d=uv*vec2(256.,144.)-vec2(127.,92.);
  }else if(layer>4){
    float u=float(gl_VertexID>>1)/16., v=float(gl_VertexID&1);
    bool front=layer==6;
    uv=middle(front,u,v);
    other=flap<0.?raised(front,u,v):lowered(front,u,v);
    vec2 root=front?vec2(109.,79.):vec2(146.,71.);
    vec2 seam=front?vec2(132.,96.):vec2(158.,92.);
    vec2 tip=front?vec2(33.,78.):vec2(222.,75.);
    tip.y+=flap*(front?63.:57.);
    tip.x+=(front?19.:-24.)*flap*flap;
    float up=max(0.,-flap),down=max(0.,flap);
    root+=front?vec2(20.,-14.)*up:vec2(18.,-8.)*down;
    seam+=front?vec2(-24.,11.)*up:vec2(-13.,4.)*down;
    vec2 point=wing(root,seam,tip,vec2(-flap*5.,-5.-flap*3.),u,v);
    d=point-vec2(127.,92.);
  }
  if(layer>=4)d*=box.zw/vec2(256.,208.);
  float c=cos(bank),s=sin(bank);
  p=box.xy+mat2(c,s,-s,c)*d;
  gl_Position=vec4(((p-vec2(920.,20.))/vec2(906.,1040.)-.5)*vec2(2.,-2.),0.,1.);
}`
const fragment=`#version 300 es
precision highp float;
in vec2 p,uv,other;
uniform sampler2D room,paper,leaves;
uniform highp int layer;
uniform vec4 air;
uniform float flap;
out vec4 color;
vec4 original(vec2 q){return texture(room,(q-vec2(940.,20.))/vec2(576.,610.));}
void main(){
  if(layer==0){
    vec2 v=p-vec2(1254.,276.);
    float mask=1.-smoothstep(195.,226.,length(v));
    mask*=1.-smoothstep(440.,456.,p.y);
    float low=smoothstep(-96.,145.,v.y);
    float leaf=air.y*mix(.5,1.,smoothstep(37.,160.,abs(v.x)));
    vec2 shift=vec2(mix(leaf,air.z,low),.53*leaf*sign(v.x)*low);
    color=original(p-shift*mask);
  }else if(layer==1){
    vec2 q=uv+vec2(air.z*.016,air.y*.013);
    float shadow=(1.-texture(leaves,clamp(q,0.,1.)).r)*.25;
    vec2 a=smoothstep(vec2(0.),vec2(.22),min(uv,1.-uv));
    color=vec4(.12,.054,.012,1.)*shadow*a.x*a.y;
  }else if(layer==2){
    // Lift just the top sheet along its painted diagonal.
    float corner=smoothstep(1137.,1207.,p.x)*smoothstep(566.,592.,p.y);
    corner*=(1.-smoothstep(1213.,1228.,p.x))*(1.-smoothstep(596.,611.,p.y));
    float lift=corner*air.w;
    float edge=596.-.065*(p.x-1170.);
    vec2 src=p+vec2(.45,1.)*lift;
    float cover=1.-smoothstep(edge-1.,edge+1.,src.y);
    color=mix(original(p)*(1.-.16*corner*air.w/6.),original(src),cover);
    color.a=1.;
  }else if(layer==3){
    color=original(p);
    float grains=.5+.5*sin(p.y*2.48-air.x*32.);
    color.rgb*=.75+.38*grains;
  }else if(layer==4){
    color=texture(paper,vec2(uv.x,(3.+uv.y)*.25));
  }else{
    vec4 mid=texture(paper,(uv+vec2(0.,144.))/vec2(256.,576.));
    vec4 end=texture(paper,(other+vec2(0.,flap<0.?0.:288.))/vec2(256.,576.));
    color=mix(mid,end,smoothstep(.06,.94,abs(flap)));
  }
}`

// The returning crane turns edge-on twice, once in the shadow of the
// shelf, once above the open ledger. The scholar always draws over it.
const route=[
  [0,1010,540,138,0],[.65,1010,540,138,0],[1.65,1060,380,179,-.22],
  [2.65,1172,279,204,-.09],[3.64,1290,260,199,.09],[4.52,1430,187,168,-.19],
  [5.24,1553,154,149,.12],[6.16,1694,247,144,.18],[7,1736,403,127,0],
  [9.1,1736,403,127,0],[9.65,1750,334,141,-.12],[10.34,1664,222,152,.16],
  [11.41,1460,307,168,-.19],[12.34,1250,364,163,.12],[13.42,1081,427,157,-.13],
  [14.08,1010,540,138,0],[14.8,1010,540,138,0]
]
function ease(a,b,t){
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
export function flight(t,out){
  const age=t%14.8
  let k=0
  while(age>route[k+1][0])k++
  const a=route[k], b=route[k+1], prev=route[k-1]||a, next=route[k+2]||b
  const h=b[0]-a[0], u=(age-a[0])/h
  for(let j=1;j<=4;j++){
    const m=prev[j]===a[j]||a[j]===b[j]?0:h*(b[j]-prev[j])/(b[0]-prev[0])
    const n=next[j]===b[j]||a[j]===b[j]?0:h*(next[j]-a[j])/(next[0]-a[0])
    out[j-1]=a[j]+(b[j]-a[j])*u*u*(3-2*u)+u*(1-u)*((1-u)*m-u*n)
  }
  const reverse=ease(9.14,9.67,age)-ease(13.59,14.03,age)
  const lift=ease(.38,.97,age)-ease(6.65,7.25,age)+ease(8.95,9.3,age)-ease(13.91,14.41,age)
  const beat=Math.sin(age*9.1+.68*Math.sin(age*2.55))
  out[1]+=lift*4.7*beat
  out[4]=1-2*reverse
  out[5]=-.09*(1-lift)+lift*beat
}

export async function study(gl,link,ui){
  const offset=Math.random()*57,wind=new LakeWind()
  const pass=link(gl,vertex,fragment)
  const sky=piece("bamboo",[0,0,1,1],0,0,[10,0,10,191],6,.02,.20,1,.3)
  const sill=piece("branch",[0,0,1,1],0,0,[297,0,297,149],4,.11,.36,2,.3)
  for(const branch of [sky,sill])branch.bounds=[0,0,1,branch.spine[3]]
  const target=gl.TEXTURE_2D
  await Promise.all(["window","cranes","leaf"].map(async(name,i)=>{
    const response=await fetch(ui+"study/"+name+".webp")
    if(!response.ok)throw Error(name)
    const bitmap=await createImageBitmap(await response.blob(),{premultiplyAlpha:"premultiply"})
    try{
      gl.activeTexture(gl.TEXTURE1+i)
      gl.bindTexture(target,gl.createTexture())
      gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
      gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap)
    }finally{bitmap.close()}
  }))
  gl.useProgram(pass.program)
  gl.uniform1i(pass.room,1)
  gl.uniform1i(pass.paper,2)
  gl.uniform1i(pass.leaves,3)
  const actor=await playerDraw(gl,link,ui,"real-f7",wind,offset)
  const current=gl.getParameter(gl.CURRENT_PROGRAM)
  const bird=new Float32Array(6)
  function tile(layer,x,y,w,h,angle=0){
    gl.uniform1i(pass.layer,layer)
    gl.uniform4f(pass.box,x,y,w,h)
    gl.uniform1f(pass.bank,angle)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,layer>4?34:4)
  }
  return t=>{
    const clock=t*.84
    wind.advance(clock,offset)
    const top=wind.bend(sky,clock)[rows*4],low=wind.bend(sill,clock)[rows*4]
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(pass.program)
    gl.uniform4f(pass.air,t,top,low,Math.min(6,Math.max(0,low*1.8)))
    tile(0,1254,263,470,466)
    tile(1,1684,345,280,321)
    tile(2,1178,589,100,60)
    tile(3,1257,524,2,20)
    flight(t,bird)
    gl.uniform1f(pass.flap,bird[5])
    const width=bird[2]*bird[4],height=bird[2]*.8125
    tile(5,bird[0],bird[1],width,height,bird[3])
    tile(4,bird[0],bird[1],width,height,bird[3])
    tile(6,bird[0],bird[1],width,height,bird[3])
    gl.useProgram(current)
    actor(t)
  }
}
