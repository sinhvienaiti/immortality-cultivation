import {quad} from './dragon.js'
import {base,reflection,water} from './lotus-water.js'
import {princessStage,wind,point} from './princess.js'

// Two parallel loops in the horizontal pond plane. The extra radius keeps
// the fins apart through the bends. Only project after posing the spine.
const {sin,cos,hypot,PI}=Math
const depth=.49
function route(k){
  const radius=k?126:55, straight=161, half=straight+PI*radius, length=2*half
  const c=cos(.686),s=sin(.686)
  const spacing=(k?226:211)/16
  function at(d,out,j,offset){
    d=(d%length+length)%length
    const sign=d<half?1:-1
    if(sign<0)d-=half
    const angle=Math.max(0,(d-straight)/radius)
    const x=sign*(Math.min(d,straight)-straight/2+(radius+offset)*sin(angle))
    const y=-sign*(radius+offset)*cos(angle)
    out[j]=1695+c*x+s*y
    out[j+1]=972+depth*(c*y-s*x)
    out[j+2]=angle-.686+(sign>0?PI:0)
    out[j+3]=depth
  }
  return (t,spine=new Float32Array(68))=>{
    const d=length*t/(k?26:23)+150+14*sin(.73*t+2*k)+8*sin(1.35*t+k)
    for(let j=0;j<=16;j++){
      const u=j/16,phase=(k?3.62:3.98)*t+2*k+.42*sin(t)
      const wave=sin(phase-7.4*u-2*u*u)+.19*sin(1.52*phase-11*u)
      const sway=(k?10:7)*u*u*wave
      at(d-spacing*j,spine,4*j,sway)
    }
    return spine
  }
}
const routes=[route(0),route(1)]
const mesh=`#version 300 es
uniform vec4 spine[17],box;
uniform vec4 param;
uniform int kind,flip;
uniform float t,amount,flutter;
out vec2 v,world;
void main(){
 int n=gl_VertexID/6,i=gl_VertexID%6;
 int j=n%16+(i==1||i==2||i==4?1:0);
 v=vec2(float(j)/16.,float(n/16+(i==2||i==4||i==5?1:0))/10.);
 vec2 q=box.xy+v*box.zw;
 float phase=param.y;
 if(kind==1){
   float w=pow(max(0.,1.-v.y/.957),1.6);
   float edge=sin(12.*v.x+3.*t+phase);
   q+=vec2(param.x*w,amount*(1.3*edge+sin(1.7*t+phase)*8.*(v.x-.5))*w);
 }else if(kind==2){
   float w=clamp(.947-v.y+.28*max(0.,param.z-v.x),0.,1.);
   vec2 r=(v-vec2(param.z,.957))*box.zw;
   float a=param.w;
   q=box.xy+mat2(cos(a),sin(a),-sin(a),cos(a))*r;
   q+=w*vec2(param.x+amount*sin(2.2*t+phase+v.x*6.),amount*(2.2*sin(1.6*t+phase+v.x*5.)+.29*param.x));
 }else if(kind==3){
   vec4 h=spine[j];
   float side=v.y-param.z;
   float body=1.+.20*(1.-smoothstep(.21,.50,v.x))*(1.-smoothstep(.14,.40,abs(side)));
   float fin=smoothstep(.12,.38,abs(side))*smoothstep(.055,.116,v.x)*(1.-smoothstep(.17,.255,v.x));
   float fan=fin*(.19*param.w+.14*sign(side)*sin(5.64*t+phase));
   float tail=smoothstep(.5,.89,v.x)*(.06+.13*sin(3.7*t-8.*v.x+phase));
   float w=side*box.z*(body+fan+tail);
   vec2 axis=vec2(cos(h.z),sin(h.z));
   vec2 p=axis*(-8.*fan)+vec2(-axis.y,axis.x)*w;
   q=h.xy+p*vec2(1.,h.w);
   if(flip==2)q+=vec2(7.,12.);
 }else{
   vec2 r=(v-.5)*box.zw;
   float a=param.x;
   // Curl the petal, turn it in depth and foreshorten its leading edge.
   float yaw=.84*sin(phase*.83)*flutter,pitch=1.16*sin(phase)*flutter;
   float z=sin(v.x*3.14159)*.19*box.z;
   vec3 local=vec3(r.x*cos(yaw)+z*sin(yaw),r.y,z*cos(yaw)-r.x*sin(yaw));
   r=vec2(local.x,local.y*cos(pitch)-local.z*sin(pitch))*(112./(112.+local.z));
   q=box.xy+mat2(cos(a),sin(a),-sin(a),cos(a))*r;
 }
 if(flip==1){
   q.y=kind==1?box.y+box.w*.949+(.95-v.y)*box.w*.59:1005.-(q.y-250.)*.46;
   if(kind==2)q.x-=126.;
 }
 world=q;
 gl_Position=vec4(q/vec2(960.,-540.)+vec2(-1.,1.),0.,1.);
}`
const fragment=`#version 300 es
`+water+`
in vec2 v,world;
uniform vec4 tile,param;
uniform sampler2D garden;
uniform int kind,flip;
out vec4 color;
const vec2 atlas=vec2(2048.,1072.);
void main(){
 vec2 uv=v;
 // Average over the projected pixel so the fine scales and veil tips
 // stay together as the ribbons turn across the pixel grid.
 vec2 pixelX=dFdx(v)*.25, pixelY=dFdy(v)*.25;
 float clip=1.;
 if(flip>0||kind==3){
   clip=pool(world);
   if(clip<.01)discard;
   vec2 n=slope(world)*amount;
   uv+=n*(flip==1?vec2(.026,.083):vec2(.005,.028));
 }
 if(any(greaterThan(abs(uv-.5),vec2(.499))))discard;
 vec2 a=(tile.xy+tile.zw*uv)/atlas;
 vec4 c;
 if(kind==3&&flip==0){
   vec2 u=(pixelX+pixelY)*tile.zw/atlas, w=(pixelX-pixelY)*tile.zw/atlas;
   c=(texture(garden,a+u)+texture(garden,a-u)+texture(garden,a+w)+texture(garden,a-w))*.25;
 }else c=texture(garden,a);
 if(flip>0||kind==4){
   vec2 s=vec2(1./2048.,1./1072.)*(flip==2?14.:flip==1?6.:param.z);
   c=(c+texture(garden,a+s)+texture(garden,a-s)+texture(garden,a+vec2(s.x,-s.y))+texture(garden,a+vec2(-s.x,s.y)))*.2;
 }
 if(flip==2)c=vec4(.014,.034,.058,1.)*c.a*.42;
 else if(flip==1)c*=vec4(.68,.84,1.,1.)*(kind==2?.16:.34)*smoothstep(.0,.12,uv.y)*smoothstep(.0,.12,uv.x);
 else if(kind==3){
   float roll=.5+.5*sin(2.32*t+param.y+.64*sin(t));
   float spec=smoothstep(.48,.95,c.r)*smoothstep(.81,1.,sin(21.*uv.x-3.4*t))*roll;
   vec3 tint=param.y<1.?vec3(1.18,1.065,.86):vec3(1.17,1.01,.96);
   c.rgb=min(vec3(c.a),c.rgb*tint+vec3(.28,.23,.13)*spec);
   c*=.675+.105*roll+.12*param.x;
 }else if(kind==4)c*=param.w;
 else{
   c.rgb*=vec3(.83,.88,.94);
   float wet=smoothstep(.55,.95,c.b)*pow(max(0.,sin(67.*uv.x+28.*uv.y+2.3*t+param.y)),32.);
   c.rgb+=vec3(.24,.26,.28)*wet*amount;
   if(kind==1)c*=fall(.94,.982,uv.y);
 }
 color=c*clip;
}`

export async function lotus(gl,link,ui,signal){
  const path=ui+'lotus/',hero=await princessStage(gl,path)
  const scene=link(gl,quad,base),shine=link(gl,quad,reflection),leaf=link(gl,mesh,fragment)
  const target=gl.TEXTURE_2D, images=[]
  let bytes=hero.bytes+gl.drawingBufferWidth*gl.drawingBufferHeight*4
  function allocate(){
    const tex=gl.createTexture()
    gl.bindTexture(target,tex)
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    for(const e of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,e,gl.CLAMP_TO_EDGE)
    images.push(tex)
  }
  for(const name of ['pier.webp','banks.png','garden.png']){
    const r=await fetch(path+name)
    if(!r.ok)throw Error(name)
    const a=await createImageBitmap(await r.blob(),{premultiplyAlpha:name==='garden.png'?'premultiply':'none',colorSpaceConversion:'none'})
    allocate()
    gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,a)
    bytes+=a.width*a.height*4
    a.close()
  }
  const scale=gl.drawingBufferWidth/1920
  const w=Math.round(scale*1200),h=Math.round(scale*390)
  allocate()
  // The canvas is opaque. Copying RGB into an RGBA target fails on Metal.
  gl.texStorage2D(target,1,gl.RGB8,w,h)
  bytes+=w*h*4
  for(const pass of [scene,shine,leaf]){
    gl.useProgram(pass.program)
    ;['pier','banks','garden','mirror'].forEach((name,i)=>{if(pass[name])gl.uniform1i(pass[name],i)})
  }
  function bind(){
    gl.bindVertexArray(null)
    images.forEach((tex,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(target,tex)})
  }
  function sprite(kind,flip,tile,box,params){
    gl.uniform1i(leaf.kind,kind);gl.uniform1i(leaf.flip,flip)
    gl.uniform4fv(leaf.tile,tile);gl.uniform4fv(leaf.box,box);gl.uniform4fv(leaf.param,params)
    gl.drawArrays(gl.TRIANGLES,0,16*10*6)
  }
  const s=830/1202
  const rect=[(1240-686*s)/1920,(905-1337*s)/1080,1024*s/1920,1536*s/1080]
  const plants=[[1700,770,250],[1705,850,190],[1770,930,260],[1655,900,110],[1230,985,230]]
  const branches=[[1698,-4,560,325,.95,-.65],[1940,68,432,254,.949,-.49],[1896,399,330,277,.76,0]]
  const koi=routes.map(()=>new Float32Array(68)),surface=new Float32Array(68)
  let age=0,prev=0,lastJewel=-5,lastGap=Infinity,priorGap=Infinity,lastRise=-1
  function draw(time,reduced=false){
    const amount=reduced?.25:1
    age=time<prev?time*amount:age+(time-prev)*amount
    prev=time
    const t=age, gust=(x,lag)=>amount*(wind(t+(x-1410)*.0012-lag)-.34)
    const beat=t%47.8,cycle=beat<10?0:beat<26?1:2
    const since=beat-[3.15,19.3,34.6][cycle]
    routes[cycle%2](t-since,surface)
    if(since>=0&&since<.1&&lastRise!==cycle){lastRise=cycle;signal('fish',time)}
    function use(pass){
      gl.useProgram(pass.program)
      gl.uniform1f(pass.t,t);gl.uniform1f(pass.amount,amount)
      if(pass.rise)gl.uniform3f(pass.rise,surface[0],surface[1],since)
    }
    function flowers(flip){
      branches.forEach(([x,y,w,h,pivot,angle],i)=>{
        if(flip&&i!==2)return
        sprite(2,flip,[664*i,264,656,492],[x,y,w,h],[-11*gust(x,i*.16),i*1.84,pivot,angle])
      })
    }
    function petals(front){
      if(reduced)return
      for(let i=0;i<21;i++){
        const near=i>=19,far=i<6
        if(front!==(i>=14))continue
        const u=(i*.618034+t/(13.6+3.2*sin(i*7.2)))%1
        const z=Math.min(1,u/.83),phase=t*(1.18+.21*cos(i))+i*3.64
        const land=i%4===2?1000+34*sin(i):722+145*(.5+.5*cos(17*i))
        const x0=i%4===2?1700+89*sin(i*3):781+787*((i*.397)%1)
        const x=x0+241*(1-z)+39*sin(phase)*(1-z)-38*gust(x0,.25)*(1-z)+Math.max(0,u-.83)*(i%4===2?-187:0)
        const y=-42+z*(land+42)+14*sin(phase*1.4)*(1-z)
        const dim=near?39:far?15:24+6*sin(i)
        const fade=Math.min(1,(1-u)*12,Math.max(0,(hypot(x-1217,y-245)-78)/57))
        const spin=phase*.76,settle=Math.min(1,(1-z)*12)
        const squash=.35+.65*settle
        const j=(i*5)%12
        gl.uniform1f(leaf.flutter,settle)
        sprite(4,0,[j*92,980,84,84],[x,y,dim,dim*squash],[.18+settle*.88*sin(spin),phase,near?3:far?4:1,fade*(far?.55:near?.67:.93)])
      }
    }
    gl.disable(gl.BLEND);bind();use(scene)
    gl.uniform3f(scene.breeze,.036*gust(1765,.14)+amount*.007*sin(t*2.25),.035*gust(1370,.49),-10*gust(1700,.54)+amount*1.3*sin(t*2.3))
    gl.drawArrays(gl.TRIANGLES,0,3)
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    use(leaf);flowers(0);petals(false)
    const pose=hero.draw(time,{rect,reduced})
    // The hanging crystals are painted apart. Sound only the closest
    // approaches of the two strands to the right, with a long quiet interval.
    const gem=j=>{
      const [,,x,y]=hero.info.hang[j]
      return point(pose.m,20+j,x*1024,y*1536)
    }
    const [x1,y1]=gem(10),[x2,y2]=gem(11),gap=hypot(x2-x1,y2-y1)
    if(gap>lastGap&&lastGap<=priorGap&&lastGap<26.7&&time-lastJewel>4.7&&!reduced){
      lastJewel=time;signal('chime',time)
    }
    priorGap=lastGap;lastGap=gap
    bind()
    gl.copyTexSubImage2D(target,0,0,0,gl.drawingBufferWidth-w,Math.round(160*scale),w,h)
    function pond(glaze){
      use(shine);gl.uniform1i(shine.glaze,glaze)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(Math.floor(740*scale),0,Math.ceil(1180*scale),Math.ceil(316*scale))
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
      gl.drawArrays(gl.TRIANGLES,0,3)
      gl.disable(gl.SCISSOR_TEST)
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
      use(leaf)
    }
    pond(0)
    flowers(1)
    routes.forEach((fish,k)=>fish(t,koi[k]))
    for(const flip of [2,0])koi.forEach((fish,k)=>{
      gl.uniform4fv(leaf.spine,fish)
      const rise=cycle%2===k?Math.exp(-since*since*1.5):0
      const brake=.5-.25*(cos(.73*t+2*k)+cos(1.35*t+k))
      sprite(3,flip,[928*k,770,920,196],[0,0,(k?226:211)*400/1680,0],[rise,2*k,k?.501:.528,brake])
    })
    pond(1)
    for(const flip of [1,0])plants.forEach(([x,y,w],i)=>{
      const g=gust(x,.21+i*.116)
      sprite(1,flip,[i*392,0,384,256],[x,y,w,w*2/3],[-g*(i===3?9:17)+amount*2*sin(t*1.76+i),i*1.63,0,0])
    })
    petals(true)
    gl.disable(gl.BLEND)
  }
  return {draw,bytes}
}
