// xa407. Background RGB is data, including under transparent pixels.
import {swordswoman, wind, point} from './swordswoman.js'
const quad = `#version 300 es
out vec2 p;
void main(){
  p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`
const header=`#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 p;
out vec4 color;
`
// Tạo một bảng tra tuần hoàn duy nhất. RG là (∂ψ/∂y, −∂ψ/∂x),
// BA lưu hai dải tần số của mật độ. Nhiễu giá trị nối C² ở mép ô.
const atlas=header+`
float hash(ivec2 ij,int mask){
  uvec2 k=uvec2(ij&ivec2(mask));
  uint n=k.x*1597334677u+k.y*3812015801u;
  n=(n^(n>>16))*2246822519u;
  n=(n^(n>>13))*3266489917u;
  return float(n^(n>>16))/4294967296.;
}
vec3 noiseD(vec2 uv,int size){
  vec2 u=uv*float(size),f=fract(u);
  ivec2 i=ivec2(floor(u));
  vec2 w=f*f*f*(10.+f*(-15.+6.*f)),dw=30.*f*f*(1.-f)*(1.-f);
  float a=hash(i,size-1),b=hash(i+ivec2(1,0),size-1);
  float c=hash(i+ivec2(0,1),size-1),d=hash(i+1,size-1);
  return vec3(dw*vec2(mix(b-a,d-c,w.y),mix(c-a,d-b,w.x)),mix(mix(a,b,w.x),mix(c,d,w.x),w.y));
}
void main(){
  vec3 a=noiseD(p,8),b=noiseD(p+.317,16),c=noiseD(p+.673,32);
  vec2 g=a.xy+.47*b.xy+.22*c.xy;
  float fine=.48*noiseD(p+.155,64).z+.30*noiseD(p+.859,128).z+
             .16*noiseD(p+.533,256).z+.06*noiseD(p+.763,512).z;
  color=vec4(.5+.212*vec2(g.y,-g.x),.51*a.z+.30*b.z+.19*c.z,fine);
}`
function link(gl,vs,fs){
  const program=gl.createProgram()
  for(const [stage,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const shader=gl.createShader(stage)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  const uniforms={}
  for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
    const {name}=gl.getActiveUniform(program,i)
    uniforms[name.replace("[0]","")]=gl.getUniformLocation(program,name)
  }
  return {program,...uniforms}
}

const water = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform float t,amount;
uniform sampler2D pier,banks;
uniform vec3 rise;
const vec2 size=vec2(1920.,1080.);
float fall(float a,float b,float x){return 1.-smoothstep(a,b,x);}
float pool(vec2 p){return smoothstep(.42,.95,texture(banks,p/size).r);}
float bell(vec2 p,vec2 r){vec2 d=p/r;return exp(-dot(d,d));}
// Intersect a pair of short wave trains in perspective. Return the local slope.
vec2 slope(vec2 p){
 float d=p.y-800.,y=d/(1.+.0015*d),x=p.x;
 float a=.041*x+.385*y-1.92*t+.72*sin(.064*y+.017*x-t);
 float b=.072*x-.63*y-2.49*t+.65*sin(.031*x+.14*y+.71*t);
 float c=.126*x+1.11*y+3.04*t;
 return vec2(.54*cos(a)+.31*cos(b)+.15*cos(c),.55*sin(a)-.32*sin(b)+.13*sin(c));
}
float wake(vec2 v,float age){
 float r=length(v*vec2(1.,2.85));
 float pulse=r-age*41.;
 return cos(.47*pulse)*exp(-.005*pulse*pulse)*smoothstep(0.,.24,age)*fall(.44,1.92,age);
}
`
const base = `#version 300 es
`+water+`
in vec2 p;
out vec4 color;
uniform vec3 breeze;
uniform sampler2D clouds,disc;
uniform float skyTime,moon;
uniform vec3 drift;
// Trục x của bảng 3328 texel ứng với 4160 px màn hình. Chỉ x nối vòng.
// Hai trường gió trượt lệch nhau, xé mép mỏng và nâng hạ từng lớp.
vec3 wisps(vec2 q){
 vec2 uv=q/vec2(4160.,560.);
 vec4 a=texture(banks,q/vec2(837.,475.)+skyTime*vec2(.0091,.0043))-.5;
 vec4 b=texture(banks,q/vec2(497.,307.)+skyTime*vec2(.0317,-.0061))-.5;
 vec3 lift=vec3(10.*a.b+4.*b.b,17.*a.g+11.*b.b,16.*b.g-13.*a.b);
 vec3 bend=vec3(4.*a.r,7.*a.r+4.*b.b,8.*b.r-7.*a.b);
 vec3 u=uv.x+drift+bend/4160.;
 vec3 v=clamp(uv.y+lift/560.,.002,.998);
 vec3 w=vec3(texture(clouds,vec2(u.x,v.x)).r,
             texture(clouds,vec2(u.y,v.y)).g,
             texture(clouds,vec2(u.z,v.z)).b);
 vec3 gain=vec3(a.b+.25*b.g,.6*a.g+.84*b.b,b.b-.7*a.b);
 return max(vec3(0.),w*(.93+.53*gain)+min(gain*.12,vec3(0.)));
}
vec3 paint(vec2 q){return texture(pier,q/vec2(1920.,1280.)).rgb;}
vec2 sway(vec2 q,vec2 pin,vec2 range,float angle){
 vec2 d=q-pin;
 float w=fall(.68,1.,abs(d.x)/range.x)*smoothstep(0.,10.,d.y)*fall(.87,1.,d.y/range.y);
 return vec2(d.y,-d.x)*w*angle;
}
void main(){
 vec2 q=vec2(p.x,1.-p.y)*size;
 float x=q.x,y=q.y;

 vec2 offset=vec2(0.);
 // Chỉ các đèn treo và cành bên phải cần đọc lệch nền.
 if(x>1310. && y>415. && y<850.){
   offset+=sway(q,vec2(1720.,465.),vec2(33.,103.),breeze.x)+sway(q,vec2(1852.,419.),vec2(35.,96.),breeze.y);
   float sprig=bell(q-vec2(1660.,637.),vec2(96.,54.))*fall(1743.,1765.,x);
   offset+=vec2(1.6,2.9)*sprig*(sin(2.18*t+.022*x)+breeze.z);
 }
 vec4 src=texture(pier,(q+offset*amount)/vec2(1920.,1280.));
 vec3 c=src.rgb;
 float reflected=1.;
 if(y<560. && src.a>0.){
   vec3 w=wisps(q);
   vec2 d=q-vec2(1542.5,160.);
   float r2=dot(d,d);
   float halo=exp(-r2*.000015);
   float edge=exp(-r2*.000042);
   float light=0.;
   if(r2<14400.){
     vec4 m=texture(disc,d/240.+.5);
     light=m.a;
     c+=m.rgb;
   }
   // Bù ánh trời đã mất khi tách mây. Giữ độ sâu ở khoảng trời giữa chữ và tóc.
   float west=fall(478.,790.,x);
   float center=smoothstep(488.,726.,x)*fall(935.,1270.,x);
   float east=smoothstep(1640.,1780.,x);
   vec3 lift=mix(vec3(12.,14.6,19.),vec3(6.,7.,9.),smoothstep(104.,297.,y))*west;
   lift+=center*mix(vec3(-2.,-2.,-1.),vec3(11.,13.,16.),smoothstep(41.,272.,y));
   // Lấy lại biến thiên ánh lam của xa403 ở vùng cao, không đổi mật độ mây.
   if(x<790. && y<352.){
     float shade=texture(banks,q/vec2(1100.,422.)+vec2(.013,.004)*skyTime).b;
     float blue=smoothstep(.28,.77,shade)-.39;
     lift+=vec3(10.,13.,17.)*blue*west*fall(118.,352.,y);
   }
   lift+=east*vec3(7.,7.,6.);
   c+=lift*(src.a/255.);

   // Ngoài đĩa, quầng bắt sáng trên chính các dải mây của xa405.
   float body=dot(w,vec3(.052,.113,.077));
   float silver=dot(w,vec3(.071,.202,.153))*halo+.132*edge*w.z*(1.-w.z);
   float gain=1.-.08*west+.36*center-.48*east;
   float veil=.82*light+.18*fall(5650.,11100.,r2);
   vec3 rim=vec3(.84,1.,1.12)*gain*(body+silver);
   c+=src.a*rim*(1.-veil);

   // Trên đĩa, ánh xuyên mây nhuộm lam trắng. Viền mỏng sáng hơn lõi.
   // Chặn suy hao theo màu gốc ngay cả khi ba dải phủ lên nhau.
   if(veil>0.){
     float density=min(1.,dot(w,vec3(.48,1.12,1.36)));
     vec3 clear=c*(1.-.022*light);
     vec3 through=mix(clear,vec3(.645,.84,.986),.49*density);
     through+=vec3(.075,.085,.088)*density*(1.-density);
     c=mix(clear,max(through,clear*.90),veil);
   }
   // Độ phủ chung chỉ chi phối quầng và ánh phản, không làm tối đĩa lần hai.
   reflected=1.-src.a*(1.-halo*(1.-veil));
 }
 // Hai tầng sương không kéo theo sườn núi hay đèn.
 if(y>450. && y<772.){
   float valley=bell(q-vec2(685.,657.),vec2(532.,40.));
   float bridge=bell(q-vec2(1478.,518.),vec2(156.,44.));
   float low=bell(q-vec2(700.,742.),vec2(831.,31.));
   vec2 st=vec2(x/4160.,.39+(y-620.)/690.);
   float back=texture(clouds,vec2(st.x+skyTime*.00084,st.y)).g;
   float front=texture(clouds,vec2(st.x+.48-skyTime*.00149,.43+(y-707.)/595.)).b;
   float fog=(valley+bridge)*(.078*back+.024*front)+low*(.065*front+.021*back);
   c+=vec3(.71,.89,1.)*fog*amount*smoothstep(450.,485.,y)*smoothstep(.21,.43,c.g)*fall(.02,.13,c.r-c.b)*fall(754.,772.,y);
 }
 if(x>1385. && x<1508. && y>578. && y<733.){
   float falls=fall(14.,39.,abs(x-1456.+.24*(y-614.)))*smoothstep(578.,603.,y)*fall(687.,733.,y);
   vec4 m=vec4(0.,falls,0.,falls*.26);
   // Advect two samples down the painted falls. Blend while the other resets.
   float a=fract(t*.92+.103*sin(.122*x+.034*y));
   float b=fract(a+.5);
   vec2 track=vec2(-.25,1.);
   vec3 f=mix(paint(q-track*(a-.5)*53.),paint(q-track*(b-.5)*53.),abs(2.*a-1.));
   float foam=sin(.38*x+.11*y-t*6.)*sin(.095*x-.034*y+3.25*t);
   c=mix(c,f*(1.+.128*foam),m.g*amount*.84);
   float spray=sin(.052*x+.086*y+1.48*t+sin(.073*y+t))+.5*sin(.13*x+.19*y+.8*t);
   c+=vec3(.044,.055,.066)*m.a*(.45+.48*spray)*amount;
 }
 if(y>405. && y<770. && c.r-c.b>.11)c*=1.+amount*.03*smoothstep(.11,.37,c.r-c.b)*sin(2.21*t+x*.012+.74*sin(3.74*t));
 if(y>850. && x>300.){
   float wet=bell(q-vec2(1337.,979.),vec2(221.,128.))+bell(q-vec2(1692.,910.),vec2(50.,106.))+bell(q-vec2(833.,970.),vec2(51.,85.));
   vec2 d=slope(q)*amount*wet;
   c=mix(c,paint(q+2.25*d),.58);
   c+=vec3(.037,.035,.029)*d.y;
   c*=1.-.57*bell(q-vec2(1220.,999.),vec2(307.,19.))-.33*bell(q-vec2(1219.,997.),vec2(231.,7.));
 }
 // Giữ ánh đèn ấm, chỉ giảm ánh phản trên nền lạnh.
 c*=1.-reflected*(1.-moon)*smoothstep(.01,.19,c.b-c.r)*(.44+.56*smoothstep(455.,1390.,x));
 c*=1.-.041*fall(576.,871.,x)*smoothstep(374.,524.,y)*fall(735.,840.,y);
 c+=vec3(.089,.07,.057)*(1.-smoothstep(0.,1460.,x));
 c*=mix(vec3(1.),vec3(.87,.91,.963),smoothstep(520.,1690.,x));
 color=vec4(c,1.);
}`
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

void main(){
 vec2 a=(tile.xy+v*tile.zw)/256.;
 vec4 c=texture(garden,a);
 color=c*param.w;
}`
const ice=header+`
uniform sampler2D tableMap,iceMap,flakes;
uniform float t,amount,gust;
uniform vec4 rect;
uniform mat3x2 arm;
vec2 curl(vec2 u){return texture(tableMap,u).rg-.5;}
void main(){
 vec2 a=(vec2(p.x,1.-p.y)-rect.xy)/rect.zw-arm[2];
 vec2 q=vec2(dot(a,arm[0]),dot(a,arm[1]));
 vec2 d=q-vec2(568.359375,639.0625);
 vec2 axis=normalize(vec2(389.5,703.));
 float u=dot(d,axis),v=dot(d,vec2(axis.y,-axis.x));
 if(u< -110.||u>710.||v>136.||v< -352.)discard;
 float pulse=mod(t+4.9,5.82)-.36;
 float beam=exp(-pow(abs((u-pulse*481.)/69.),2.));
 float nearBlade=exp(-abs(v)*.046);
 float tip=length(q-vec2(872.65,1188.28));
 vec2 origin=vec2(300.,450.),span=vec2(656.25,750.);
 vec2 st=(q-origin)/span;
 float breath=.5+.5*sin(1.83*t);
 vec3 cold=texture(iceMap,st).rgb;
 float activeMist=smoothstep(6.,60.,-v)*smoothstep(-50.,62.,u);
 vec2 z=q*.0029+vec2(.099*t+.014*gust,.033*t);
 vec2 flow=curl(z)+.56*curl(z*2.21+.18*curl(z)+vec2(.033*t,.01*t));
 float n=texture(tableMap,z+.23*flow).b;
 vec2 bend=(flow*vec2(87.,51.)+vec2(23.*(n-.58)+14.*gust,10.*(n-.45)))*amount;
 vec3 torn=texture(iceMap,st+bend/span).rgb;
 cold=mix(cold,torn*(.64+1.24*n),activeMist);
 float edge=smoothstep(0.,.06,st.x)*(1.-smoothstep(.981,1.,st.y));
 float blade=smoothstep(24.,67.,u)*(1.-smoothstep(605.,639.,u));
 // Chỉ giảm phần hơi phía tà trái, ngoài lõi và trên gấu.
 float hem=985.-144.*smoothstep(810.,1030.,q.y)+70.*smoothstep(1070.,1140.,q.y);
 float skirt=smoothstep(22.,56.,-v)*smoothstep(688.,754.,q.y)
    *(1.-smoothstep(1105.,1162.,q.y))*smoothstep(hem-20.,hem+22.,q.x+.5*q.y);
 cold*=edge*(.81+amount*(.26*breath+.17*gust))*(1.-.4*skirt);
 cold+=vec3(.21,.69,1.)*blade*nearBlade*(.111+.082*breath+.46*beam)*amount;
 cold+=vec3(.19,.45,.72)*exp(-tip*.031)*(.48+.21*breath);
 vec2 frost=(q-vec2(872.65,1188.28))/vec2(155.,35.)+.5;
 cold+=texture(flakes,clamp(frost,0.,1.)).rgb*(.46+.32*sin(t*1.64))*smoothstep(.31,.59,n+.19*breath);
 color=vec4(cold,1.);
}`
const spriteV=`#version 300 es
out vec2 uv;
uniform vec4 box,rect;
uniform float angle;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 vec2 d=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*((uv-.5)*box.zw);
 vec2 pt=rect.xy+(box.xy+d)*rect.zw;
 gl_Position=vec4(pt*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`
const spriteF=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D pic;
uniform float fade;
out vec4 color;
void main(){
 if(any(greaterThan(uv,vec2(1.))))discard;
 color=texture(pic,uv)*fade;
}`
const refl=header+`
uniform sampler2D mirror;uniform vec2 extent;
uniform float t,amount;
void main(){
 vec2 q=vec2(p.x,1.-p.y)*vec2(1920.,1080.);
 float h=q.y-1001.;
 float x=(q.x-887.)/676.;
 if(h<0.||x<0.||x>1.)discard;
 vec2 v=vec2(x,h/88.)+amount*vec2(.006,.019)*sin(q.y*1.13+.038*q.x+1.23*t);
 vec3 c=texture(mirror,v*extent).rgb+texture(mirror,v*extent+vec2(.009,.026)).rgb+texture(mirror,v*extent-vec2(.009,.026)).rgb;
 color=vec4(c*vec3(.23,.26,.32),.26*(1.-smoothstep(0.,80.,h))*smoothstep(0.,.14,x)*(1.-smoothstep(.86,1.,x)));
}`
const {sin,cos,hypot}=Math
export async function moonCourt(gl,ui){
 const folder=ui+'moon-court/'
 const files=['nen.png','canh.png','bang.png','glint.png','sparkles.png','dust.png','may.png','trang.png']
 const decode=async name=>{
  const f=await fetch(folder+name)
  if(!f.ok)throw Error(name)
  const raw=name==='nen.png'||name==='may.png'||name==='trang.png'
  const im=await createImageBitmap(await f.blob(),{premultiplyAlpha:raw?'none':'premultiply',colorSpaceConversion:'none'})
  return [name,im]
 }
 const [hero,plates]=await Promise.all([swordswoman(gl,folder),Promise.all(files.map(decode))])
 const bitmaps=new Map(plates)
 const scene=link(gl,quad,base),leaf=link(gl,mesh,fragment),flow=link(gl,quad,atlas),cold=link(gl,quad,ice),star=link(gl,spriteV,spriteF),shine=link(gl,quad,refl)
 const target=gl.TEXTURE_2D,images=[]
 let bytes=hero.bytes
 function allocate(w,h,repeat=false){
  const tex=gl.createTexture()
  gl.bindTexture(target,tex)
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  for(const e of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,e,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE)
  gl.texStorage2D(target,1,gl.RGBA8,w,h)
  bytes+=4*w*h;images.push(tex);return tex
 }
 const tex=(i,unit=i)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,images[i])}
 const fill=(a)=>gl.texSubImage2D(target,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,a)
 for(const name of ['nen.png','noise','canh.png','bang.png','glint.png','sparkles.png','dust.png']){
  if(name==='noise'){allocate(512,512,true);continue}
  const a=bitmaps.get(name)
  allocate(a.width,a.height);fill(a);a.close()
 }
 const fb=gl.createFramebuffer()
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,target,images[1],0)
 gl.viewport(0,0,512,512);gl.useProgram(flow.program);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fb)
 gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
 // Keep texture units 8–10 for reflection, clouds and moon.
 images.push(null)
 allocate(1352,384)
 // Lấy độ phủ quanh trăng từ cùng ba kênh, một lần khi nạp.
 // Trung bình trên một vùng rộng để ánh phản không chớp theo chi tiết nhỏ.
 const profile=new Float32Array(416*3)
 for(const name of ['may.png','trang.png']){
  const a=bitmaps.get(name)
  const tile=name==='may.png'
  allocate(a.width,a.height,tile);fill(a)
  if(tile){
   const small=new OffscreenCanvas(416,56),ctx=small.getContext('2d')
   ctx.imageSmoothingQuality='high';ctx.drawImage(a,0,0,416,56)
   const data=ctx.getImageData(0,0,416,56).data
   for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){
    if(x*x+y*y>86)continue
    for(let i=0;i<416;i++)for(let j=0;j<3;j++)
     profile[i*3+j]+=data[4*((16+y)*416+(416+i+x)%416)+j]/(255*277)
   }
   small.width=small.height=1
  }
  a.close()
 }
 function coverage(shift,j){
  const p=(153.75+416*shift)%416,i=Math.floor(p)
  return profile[i*3+j]*(1-p+i)+profile[(i+1)%416*3+j]*(p-i)
 }
 for(const pass of [scene,leaf,cold,shine,star]){
  gl.useProgram(pass.program)
  for(const [name,i] of Object.entries({pier:0,banks:1,clouds:9,disc:10,garden:2,iceMap:3,flakes:6,tableMap:1,mirror:8,pic:4}))if(pass[name])gl.uniform1i(pass[name],i)
 }
 function sprite(kind,flip,tile,box,params){
   gl.uniform1i(leaf.kind,kind);gl.uniform1i(leaf.flip,flip)
   gl.uniform4fv(leaf.tile,tile);gl.uniform4fv(leaf.box,box);gl.uniform4fv(leaf.param,params)
   gl.drawArrays(gl.TRIANGLES,0,16*10*6)
 }
 function draw(time,reduced){
  // Hold the approved pose. A subpixel breath leaves the hem anchored.
  const t=reduced?0:time
  const breath=reduced?.55*(1-Math.cos(time*1.16)):0
  const amount=reduced?.25:1,scale=gl.drawingBufferWidth/1920
  const gust=(x,lag)=>amount*(wind(t+(x-1410)*.0012-lag)-.34)
  const r=[622/1920,(29-breath)/1080,.834/1920,.834/1080*(1+breath/972)]
  const rect=[r[0],r[1],1024*r[2],1536*r[3]]
  function use(pass){gl.useProgram(pass.program);if(pass.t)gl.uniform1f(pass.t,t);if(pass.amount)gl.uniform1f(pass.amount,amount)}
  function petals(front){
    if(reduced)return
    use(leaf);tex(2)
    gl.uniform1f(leaf.flutter,1)
    for(let i=0;i<15;i++){
      if(front!==(i>=10))continue
      const u=(i/15+t/14.65)%1,z=u,phase=t*(1.18+.21*cos(i))+i*3.64
      const x=1775+120*cos(i*1.73)-z*(752+230*sin(i*2.67))+29*sin(phase)-41*gust(1680,.25+z*.4)
      const y=45+894*z+33*sin(i*3.14+phase)
      const dim=i>=13?28:i<6?13:20+3*sin(i)
      const fade=Math.min(1,u*26,(1-u)*22,Math.max(0,(hypot(x-1231,y-157)-66)/47))
      sprite(4,0,[0,(i%4)*64,110,64],[x,y,dim,dim*.57],[.96*sin(phase*.76)+z*3,phase,0,fade*(front?.91:.72)])
    }
  }
  const skyTime=reduced?0:t
  const far=skyTime*4.1/4160%1,mid=skyTime*9.7/4160%1,near=skyTime*19.6/4160%1
  const moon=1-Math.min(.115,.077*coverage(far,0)+.157*coverage(mid,1)+.226*coverage(near,2))
  gl.bindVertexArray(null);gl.disable(gl.BLEND);tex(0);tex(1)
   tex(9);tex(10);use(scene)
   gl.uniform1f(scene.skyTime,skyTime);gl.uniform1f(scene.moon,moon)
   gl.uniform3f(scene.drift,far,mid,near)
   gl.uniform3f(scene.breeze,.022*gust(1765,.14)+amount*.003*sin(t*2.25),.023*gust(1370,.49),2*gust(1700,.54))
   gl.drawArrays(gl.TRIANGLES,0,3)
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  petals(false)
  const pose=hero.draw(t,{rect,reduced})
  gl.enable(gl.BLEND)
  {
   tex(8);gl.copyTexSubImage2D(target,0,0,0,Math.round(887*scale),Math.round(79*scale),Math.round(676*scale),Math.round(192*scale))
   use(shine);gl.uniform2f(gl.getUniformLocation(shine.program,'extent'),scale/2,scale/2)
   gl.enable(gl.SCISSOR_TEST);gl.scissor(Math.floor(887*scale),0,Math.ceil(676*scale),Math.ceil(80*scale))
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.SCISSOR_TEST)
  }
  tex(1);tex(3);tex(6)
  use(cold);gl.uniform4fv(cold.rect,r);gl.uniformMatrix3x2fv(cold.arm,false,pose.m.subarray(42,48));gl.uniform1f(cold.gust,pose.wind)
  gl.enable(gl.SCISSOR_TEST);gl.scissor(Math.max(0,Math.floor((r[0]+300*r[2])*gl.drawingBufferWidth)),0,Math.ceil(722*r[2]*gl.drawingBufferWidth),Math.ceil(.67*gl.drawingBufferHeight))
  gl.blendFunc(gl.ONE_MINUS_DST_COLOR,gl.ONE);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.SCISSOR_TEST)
  use(star);gl.uniform4fv(star.rect,r)
  function mark(pic,x,y,w,h,a,f){
    tex(pic,4);gl.uniform4f(star.box,x,y,w,h);gl.uniform1f(star.angle,a);gl.uniform1f(star.fade,f);gl.drawArrays(gl.TRIANGLES,0,3)
  }
  for(let i=0;i<58;i++){
    const u=(i*.618034+t/(1.91+.51*sin(i*7)))%1,f=sin(u*Math.PI),q=.09+.891*((i*.75488)%1)
    const [x,y]=point(pose.m,7,568.36+304.3*q,639.06+549.22*q)
    const w=i%12===0?23:7+5*cos(i*1.19)
    const a=t*.65+i*2.46,alpha=f*(.71+.29*sin(t*6+i))*amount
    const dx=x+9-amount*u*(56+82*wind(t-u*.47)+32*sin(i)),dy=y+amount*u*(-31+19*sin(a))
    mark(4,dx,dy,w*1.26,w*1.26,a,alpha)
    if(i%12===0){mark(4,dx,dy,w,w,a+1.047,alpha*.65);mark(4,dx,dy,w,w,a+2.094,alpha*.65)}
  }
  for(const [i,[x,y]] of [[529,564],[569,642],[705,883],[866,1176]].entries()){
    const [a,b]=point(pose.m,7,x,y),d=i<2?37:66
    mark(4,a,b,d,d,.28*t+i,.24+.77*amount*Math.max(0,sin(t*2.12+i*1.7))**8)
    if(i>1)mark(5,a-29,b-16,146,89,.28*sin(t+i),.42*amount)
  }
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  petals(true)
  gl.disable(gl.BLEND)
 }
 return {draw,bytes}
}
