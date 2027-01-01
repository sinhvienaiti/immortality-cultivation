import {grooves} from './paths.js'
export const quad = `#version 300 es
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
const banks=header+`
uniform sampler2D tableMap,velocity;
#ifdef PORTRAIT_INK
uniform sampler2D ink;
#ifdef FOLDS
uniform sampler2D fabric;
#endif
#endif
uniform float clockS;
vec2 curl(vec2 q){return texture(tableMap,q).rg-.5;}
float bank(vec2 q,float s){
  // Theo cụm sương trong hệ tọa độ gió. Xoáy nhỏ đi cùng cụm.
  vec2 t=vec2(.0057,-.0031)*s;
  q+=.17*curl(q*.93+t);
  q+=.084*curl(q*1.82-.71*t+.321);
  q+=.034*curl(q*3.64+t*.86+.64);
  vec2 m=texture(tableMap,q).ba;
  float n=texture(tableMap,2.41*q-.25*t).b;
  float strand=1.-abs(2.*n-1.);
  return smoothstep(.46,.746,m.x*.72+m.y*.18+strand*.10+.12*(n-.5));
}
void main(){
  vec2 uv=p+.056*texture(velocity,p).xy*vec2(-.5625,-1.);
  vec3 x=uv.x-clockS/vec3(37.6,25.45,16.75);
  float a=bank(vec2(.434*x.x,.83*uv.y+.102)+vec2(.62,.3),clockS);
  float b=bank(vec2(.489*x.y,.944*uv.y+.21)+vec2(.14,.69),clockS*1.14);
  float c=bank(vec2(.387*x.z,.88*uv.y+.236)+vec2(.83,.25),clockS*1.29);
#ifdef PORTRAIT_INK
  // Weight the mist banks in their own low-resolution target.
  float ridge=texture(ink,p).a;
  float farFog=a*smoothstep(-.04,.25,p.y)*(1.-smoothstep(.57,.86,p.y))*(1.-.97*ridge);
  float midFog=b*smoothstep(.14,.36,p.y)*(1.-smoothstep(.79,1.01,p.y))*(1.-.51*ridge);
  float low=.63*c*smoothstep(.665,.80,p.y);
  float scatter=.59*farFog+.71*midFog-.21*farFog*midFog;
#ifdef FOLDS
  // The 64 x 36 fabric and its slope fit in the two unused mist channels.
  vec2 stepX=vec2(1./64.,0.);
  float z=texture(fabric,p).r;
  float slope=texture(fabric,p+stepX).r-texture(fabric,p-stepX).r;
  float hem=smoothstep(0.,.04,min(p.x,1.-p.x))*smoothstep(0.,.08,1.-p.y);
  color=vec4(scatter,low,z*hem,.041*slope+.015*z);
#else
  color=vec4(scatter,low,smoothstep(.19,.875,p.x),1.);
#endif
#else
  color=vec4(a,b,c,1.);
#endif
}`
export const dragon=header+`
uniform sampler2D baseMap,normalMap,depthMap,veil,engraving;
#if SCENE == 4
uniform sampler2D fabric;
#endif
uniform vec2 flow,origin;
uniform float edgeX;
float windowY(float y,float a,float b,float d){
  return smoothstep(a-d,a,y)*(1.-smoothstep(b,b+d,y));
}
float gold(vec2 px){
  vec2 t=(px-origin)/vec2(textureSize(engraving,0));
  if(flow.x<0.||flow.x>1.||min(t.x,t.y)<0.||max(t.x,t.y)>1.)return 0.;
  vec3 mark=texture(engraving,t).rgb;
  if(abs(mark.b*4.-flow.y-1.)>.3)return 0.;
  float behind=flow.x*1.32-mark.g;
  float core=1.-smoothstep(.04,.23,mark.r);
  float edge=1.-smoothstep(.0,.63,mark.r);
  return (.63*core+.24*edge)*smoothstep(-.018,0.,behind)*(1.-smoothstep(.0,.32,behind))
          +.71*edge*exp2(-3000.*behind*behind);
}
void main(){
  vec2 screen=vec2(p.x,1.-p.y),uv=screen;
#if SCENE == 4 && defined(BAKE_INK)
  float slope=0.,offset=0.;
#elif SCENE == 4 && defined(PORTRAIT_INK)
  vec4 folds=texture(veil,screen);
  uv-=vec2(.019,.006)*folds.b;
#elif SCENE == 4
  // Đọc độ võng tại từng điểm vải. Không nội suy qua mép tam giác lớn.
  vec2 stepX=vec2(1./64.,0.);
  float offset=texture(fabric,screen).r;
  float slope=texture(fabric,screen+stepX).r-texture(fabric,screen-stepX).r;
  float hem=smoothstep(0.,.04,min(screen.x,1.-screen.x))*smoothstep(0.,.08,1.-screen.y);
  uv-=vec2(.019,.006)*offset*hem;
#endif
#ifdef BAKE_INK
  uv=p;
#endif
  vec2 px=uv*vec2(1920,1080);
#ifdef PORTRAIT_INK
  mediump vec4 lit=texture(baseMap,uv);
#if SCENE == 4
  // Keep only the moving cloth terms in the live Settings pass.
  vec3 light=vec3(.57,.75,1.),haze=vec3(.52,.666,.84);
  vec3 stone=lit.rgb+light*folds.a;
  vec3 gleam=gold(px)*light*.58;
#else
  mediump vec3 stone=lit.rgb,haze=vec3(1.,.986,.924);
  vec3 gleam=gold(px)*vec3(.69,.535,.276);
#endif
#else
  vec3 raw=texture(baseMap,uv).rgb;
  vec3 packedN=texture(normalMap,uv).rgb;
  vec2 xy=(packedN.rg-128./255.)*2.;
  vec3 N=normalize(vec3(xy,sqrt(max(.025,1.-dot(xy,xy)))));
  vec3 L=normalize(vec3(-.79,.84,.47));
  float key=max(0.,dot(L,N));
  float grazing=key-L.z;
  float relief=smoothstep(.025,.23,length(xy));
  float z=texture(depthMap,uv).r;
  float detail=raw.g-textureLod(baseMap,uv,3.2).g;
#if SCENE == 1
  vec3 light=vec3(1.,.824,.61),haze=vec3(.76,.699,.613);
  float ridge=1.-smoothstep(.26,.87,z);
#elif SCENE == 2
  vec3 light=vec3(1.,.738,.56),haze=vec3(.79,.624,.55);
  float ridge=1.-smoothstep(.19,.58,z);
#elif SCENE == 3
  vec3 light=vec3(.87,1.,.80),haze=vec3(.55,.75,.70);
  float ridge=1.-smoothstep(.26,.91,z);
#elif SCENE == 4
  vec3 light=vec3(.57,.75,1.),haze=vec3(.52,.666,.84);
  float ridge=1.-smoothstep(.0,.65,z);
#elif SCENE == 5
  vec3 light=vec3(.94,.97,1.),haze=vec3(.99,.99,.96);
  float ridge=smoothstep(.12,.54,z);
#else
  vec3 light=vec3(1.,.96,.82),haze=vec3(1.,.986,.924);
  float ridge=1.-smoothstep(.23,.98,z);
#endif
#if SCENE <= 3
  vec3 stone=raw*vec3(1.01,1.03,1.10)+vec3(.027,.023,.021);
  stone*=.92+.11*packedN.b;
  stone+=light*(1.24*detail+.282*grazing+.044*relief*key);
  stone=max(vec3(.041,.033,.029),stone);
  vec3 gleam=gold(px)*vec3(1.,.731,.32);
#elif SCENE == 4
  // Ánh lạnh dọc thớ lụa, không bụi vàng.
  vec3 stone=raw+light*(.106*grazing+.23*detail+.041*slope+.015*offset);
  vec3 gleam=gold(px)*light*.58;
#else
  vec3 stone=raw*(.935+.06*packedN.b)+light*(.59*detail+.149*grazing);
  vec3 gleam=gold(px)*vec3(.69,.535,.276);
#endif
#endif
#ifdef BAKE_INK
  color=vec4(stone,ridge);
#elif defined(PORTRAIT_INK) && SCENE != 4
  mediump vec3 fog=texture(veil,screen).rgb;
  mediump vec3 air=mix(haze*vec3(.66,.69,.716),haze,fog.b);
  mediump vec3 c=mix(mix(stone,air,fog.r),air*1.07,fog.g);
  c+=.285*max(vec3(0.),vec3(.84,.809,.737)-c);
  color=vec4(c+gleam*(1.-.67*fog.r),1.);
#else
#ifdef PORTRAIT_INK
  vec2 fog=folds.rg;
  vec3 air=haze*(.72+.28*screen.x);
  float scatter=fog.x,lowFog=fog.y/.63;
#else
  vec3 mist=texture(veil,screen).rgb;
#if SCENE <= 4
  vec3 air=haze*(.72+.28*screen.x);
#else
  // Trên đá ngà và giấy, sương nhận sắc lạnh của bóng ở nửa trái.
  vec3 air=mix(haze*vec3(.66,.69,.716),haze,smoothstep(.19,.875,screen.x));
#endif
  float farFog=mist.r*windowY(screen.y,.25,.57,.29)*(1.-.97*ridge);
  float midFog=mist.g*windowY(screen.y,.36,.79,.22)*(1.-.51*ridge);
  float lowFog=mist.b*smoothstep(.665,.80,screen.y);
  float scatter=(.59*farFog+.71*midFog-.21*farFog*midFog);
#if SCENE == 2
  // Phần mõm sẫm màu nằm ngay sát vùng đọc.
  float muzzle=1.-smoothstep(.48,1.,length((px-vec2(1355.,536.))/vec2(253.,176.)));
  stone+=muzzle*(raw-.135)*.53;
  scatter*=1.-.72*muzzle;
#endif
#endif
  vec3 c=mix(stone,air,scatter);
  c=mix(c,air*1.07,.63*lowFog);
#if SCENE <= 4
  float open=smoothstep(edgeX-.17,edgeX+.265,screen.x);
  // Giữ chênh lệch sáng tối cục bộ của sương dưới chữ.
  vec3 quiet=vec3(.063,.054,.049)+.42*c+light*.041*windowY(screen.x,.49,.583,.22);
  vec3 scene=mix(quiet,c,open);
#if SCENE == 2 || SCENE == 3
  scene+=light*.026*windowY(screen.x,.535,.592,.167);
#endif
  float peak=max(scene.r,max(scene.g,scene.b));
  float rolloff=.224+.059*(1.-exp(-max(0.,peak-.224)/.059));
#if SCENE == 1
  float clear=smoothstep(.632,.799,screen.x);
#else
  float clear=smoothstep(.395,.805,screen.x);
#endif
  scene*=mix(min(1.,rolloff/max(peak,.001)),1.,clear);
#if SCENE != 4
  scene+=light*(.19*grazing+.64*detail)*relief*(1.-clear)*(1.-scatter);
#endif
#else
  vec3 scene=c;
#if SCENE == 6
  // Phần mực dày nhận ánh tán xạ từ giấy, giữ khoảng trời phía sau núi.
  scene+=.285*max(vec3(0.),vec3(.84,.809,.737)-c);
#endif
#endif
  color=vec4(scene+gleam*(1.-.67*scatter),1.);
#endif
}`

function spline(knots){
  const points=[]
  let distance=0
  for(let i=0;i<knots.length-1;i++){
    const a=knots[Math.max(0,i-1)],b=knots[i],c=knots[i+1],d=knots[Math.min(i+2,knots.length-1)]
    for(let step=0;step<96;step++){
      const u=step/96
      const [x,y]=b.map((v,j)=>v+.5*u*(c[j]-a[j]+u*(2*a[j]-5*v+4*c[j]-d[j]+u*(3*(v-c[j])+d[j]-a[j]))))
      const prev=points.at(-1)
      if(prev)distance+=Math.hypot(x-prev.x,y-prev.y)
      points.push({x,y,distance})
    }
  }
  for(const point of points)point.distance/=distance
  return points
}
// Chỉ cấp bộ nhớ cho hình chữ nhật bao trọn ba đường và viền mềm.
function grooveMap(id){
  const tracks=grooves[id].map(spline)
  const all=tracks.flat()
  const xs=all.map(pt=>pt.x),ys=all.map(pt=>pt.y)
  const left=Math.floor(Math.min(...xs))-9,top=Math.floor(Math.min(...ys))-9
  const w=Math.ceil(Math.max(...xs))-left+10,h=Math.ceil(Math.max(...ys))-top+10
  const origin=[(id===1?1200:1080)+left,80+top]
  const a=new Uint8Array(w*h*4).fill(255)
  for(const [index,path] of tracks.entries())for(const {x,y,distance} of path){
    for(let j=Math.floor(y)-7;j<=y+7;j++)for(let i=Math.floor(x)-7;i<=x+7;i++){
      const k=(w*(j-top)+i-left)*4,r=Math.round(40*Math.hypot(i+.5-x,j+.5-y))
      if(r<a[k]){a[k]=r;a[k+1]=Math.round(distance*255);a[k+2]=64*(index+1)}
    }
  }
  return {tracks,origin,w,h,a}
}

export function makeDragon(gl,link,pass,id,side=768,paper=false){
  const folds=paper && id===4
  const flags=folds?'#define FOLDS\n':''
  const bake=link(gl,quad,atlas),fog=link(gl,quad,paper?banks.replace("precision highp",flags+"#define PORTRAIT_INK\nprecision highp"):banks)
  const tex=gl.TEXTURE_2D
  function image(unit,w,h,repeat=false){
    gl.activeTexture(gl.TEXTURE0+unit)
    const t=gl.createTexture()
    gl.bindTexture(tex,t)
    gl.texStorage2D(tex,1,folds&&unit===6?gl.RGBA16F:gl.RGBA8,w,h)
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(tex,k,gl.LINEAR)
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(tex,k,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE)
    return t
  }
  function target(t){
    const fb=gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,t,0)
    return fb
  }
  // Reserve space for the portrait atlas on the three illustrated sheets.
  const first=target(image(5,side,side,true))
  gl.viewport(0,0,side,side)
  gl.useProgram(bake.program)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.deleteFramebuffer(first)
  gl.deleteProgram(bake.program)
  // The dark pause sheet uses only broad mist and the 64-column cloth.
  const compact=gl.drawingBufferWidth<1000
  const fw=compact?(folds?144:192):side===384?320:640,fh=fw*9/16
  const sheet=target(image(6,fw,fh))
  const {tracks,origin,w,h,a}=grooveMap(id)
  image(7,w,h)
  gl.texSubImage2D(tex,0,0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a)
  gl.useProgram(fog.program)
  gl.uniform1i(fog.tableMap,5)
  gl.uniform1i(fog.velocity,9)
  if(paper)gl.uniform1i(fog.ink,4)
  if(folds)gl.uniform1i(fog.fabric,14)
  gl.useProgram(pass.program)
  gl.uniform2fv(pass.origin,origin)
  gl.uniform1i(pass.veil,6)
  gl.uniform1i(pass.engraving,7)
  const sparks=new Float32Array(12*4)
  return {
    sheet,
    draw(t,air){
      gl.bindFramebuffer(gl.FRAMEBUFFER,sheet)
      gl.viewport(0,0,fw,fh)
      gl.useProgram(fog.program)
      gl.uniform1f(fog.clockS,t)
      gl.drawArrays(gl.TRIANGLES,0,3)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
      gl.useProgram(pass.program)
      const [phase,path,duration]=air.glint(t)
      gl.uniform2f(pass.flow,phase,path)
      gl.drawArrays(gl.TRIANGLES,0,3)
      if(id===4)return null
      sparks.fill(0)
      for(let j=0;j<12;j++){
        const pos=.106+.073*j+.012*Math.sin(17*j)
        const age=(phase-pos/1.32)*duration
        if(age<0||age>.72)continue
        const q=tracks[path].find(pt=>pt.distance>=pos)
        const k=j*4
        sparks[k]=((id===1?1200:1080)+q.x+age*(12+10*Math.sin(j*13)))/1920
        sparks[k+1]=(80+q.y+age*(16+7*Math.cos(j))+age*age*57)/1080
        sparks[k+2]=.62+.17*Math.cos(18*j)
        sparks[k+3]=1-age/.72
      }
      return sparks
    }
  }
}
