import {quad} from "./dragon.js"

import {rig} from "./lakeside-rig.js"

const scene = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 p;
out vec4 color;
uniform sampler2D lake,sau,truoc,seed;
uniform float t;
const vec2 size=vec2(1920.,1080.);
float fade(float a,float b,float x){return 1.-smoothstep(a,b,x);}
float spot(vec2 q,float x,float y,float w,float h){
  return fade(.46,1.,length((q-vec2(x,y))/vec2(w,h)));
}
// A breeze reaches the left bank first, then the flautist and the deer.
float breeze(float x,float lag){
  float a=t-.00178*x-lag;
  return .25+.42*sin(1.68*a+.57*sin(.48*a))+.23*sin(2.71*a+1.2)+.10*sin(3.6*a);
}
// A short push, a softer recoil, then still air. The wave crosses the
// painting in 0.6 s. Space the four crests 5.2, 6.1, 4.7 and 6 s apart.
float reeds(float x,float lag){
  float a=mod(t-1.6-.00031*x-lag,22.);
  a-=a<5.2 ? 0. : a<11.3 ? 5.2 : a<16. ? 11.3 : 16.;
  float push=smoothstep(0.,.86,a)*fade(1.09,2.28,a);
  float recoil=smoothstep(2.02,2.52,a)*fade(2.52,3.36,a);
  return push-.08*recoil;
}
vec3 water(vec2 q){
  float x=q.x,y=q.y;
  float depth=smoothstep(535.,915.,y);
  float a=.035*x+.009*y-1.68*t;
  float wave=.54*sin(.55*y+.82*sin(a)-1.27*t)+.31*sin(.84*y+.049*x-2.17*t)
              +.15*sin(1.36*y-.027*x+1.07*t);
  float reach=smoothstep(536.,552.,y)*(.44+1.34*depth);
  vec2 d=reach*vec2(.94*sin(.24*y+a),wave);
  // Ellipses recede into the original ripples beside the rock.
  vec2 shore=(q-vec2(756.,968.))*vec2(1.,5.9);
  float r=length(shore);
  float ring=sin(r*.206-2.28*t)*fade(45.,222.,r)*smoothstep(8.,36.,r);
  d.y+=1.19*ring;
  vec3 rgb=texture(lake,(q-d)/size).rgb;
  float gleam=spot(q,186.,728.,131.,238.)+spot(q,682.,570.,100.,57.);
  float gold=smoothstep(.06,.42,rgb.r-rgb.b);
  rgb+=vec3(1.,.82,.51)*(gleam*gold*wave*.21+.074*ring);
  return rgb;
}
void main(){
  vec2 q=vec2(p.x,1.-p.y)*size;
  float x=q.x,y=q.y;
  vec2 d=vec2(0.);
  float wind=(x<395. || x>1650. || y>743.) ? reeds(x,0.) : 0.;
  float left=fade(260.,394.,x)*smoothstep(685.,735.,y)*fade(735.,1078.,y);
  float top=smoothstep(1650.,1750.,x)*smoothstep(128.,205.,y)*fade(323.,380.,y+.41*(x-1810.));
  float right=smoothstep(1825.,1883.,x)*smoothstep(555.,607.,y);
  d+=vec2(8.,-1.8)*wind*(left+top+right*(fade(607.,767.,y)+smoothstep(772.,840.,y)*fade(854.,1070.,y)));
  if(y<318.){
    float sky=fade(178.,302.,y)*fade(1320.,1440.,x)*smoothstep(35.,113.,length(q-vec2(186.,281.)));
    d.x+=sky*smoothstep(20.,180.,x)*34.*sin(t*.043);
  }
  d*=smoothstep(vec2(0.),vec2(28.),min(q,size-q));
  vec3 rgb=texture(lake,(q-d)/size).rgb;
  if(y>535.&&x<1200.){
    float edge=mix(1191.,1122.,clamp((y-535.)/115.,0.,1.));
    edge=mix(edge,911.,clamp((y-650.)/124.,0.,1.));
    edge=mix(edge,854.,clamp((y-774.)/43.,0.,1.));
    edge=mix(edge,816.,clamp((y-817.)/61.,0.,1.));
    edge=mix(edge,728.,clamp((y-878.)/64.,0.,1.));
    float mask=fade(edge-25.,edge,x)*(1.-smoothstep(687.,738.,y)*fade(210.,367.,x));
    rgb=mix(rgb,water(q),mask);
  }
  if(x>716.&&x<1612.&&y>=744.){
    // The highest shoe begins below y=879. Lock both plates across both
    // ankles and soles, including the entire bilinear filter footprint.
    float guard=smoothstep(885.,963.,x)*fade(1340.,1422.,x);
    float bend=fade(832.,1064.,y)*mix(1.,fade(828.,874.,y),guard);
    vec2 uv=q-vec2(716.,744.);
    vec2 back=uv-vec2(6.,.92)*bend*wind;
    vec2 front=uv-vec2(11.,1.32)*bend*reeds(x,.17);
    vec4 b=texture(sau,back/vec2(896.,336.)),f=texture(truoc,front/vec2(896.,336.));
    rgb=b.rgb+rgb*(1.-b.a);
    rgb=f.rgb+rgb*(1.-f.a);
  }
  // The seed head is cropped from the rear reed layer.
  // No head can drift more than 24 + 20 px vertically. Only evaluate
  // the three trajectories in the scan lines they can actually touch.
  if(y>467. && y<805.) for(int i=0;i<3;i++){
    float n=float(i);
    if(abs(y-530.-n*106.)>63.)continue;
    float age=mod(t+n*6.7,23.+n*2.);
    float u=age*143.-48.+14.*sin(age*1.54+n);
    // Dissolve over the lake, before either face (including the seed radius).
    if(u>=1420.)continue;
    float v=530.+n*106.+24.*sin(1.21*age+n)-20.*breeze(u,.21);
    vec2 s=q-vec2(u,v);
    if(abs(s.x)<18.&&abs(s.y)<18.){
      float a=age*1.27+n;
      vec2 uv=mat2(cos(a),sin(a),-sin(a),cos(a))*s/vec2(18.+n*3.,13.+n*2.)+.5;
      if(all(lessThan(abs(uv-.5),vec2(.5)))){
        vec4 flake=texture(seed,uv)*smoothstep(0.,.24,uv.x)*smoothstep(0.,.18,1.-uv.y)*(.74*smoothstep(.25,1.,t)*fade(1250.,1420.,u));
        rgb=flake.rgb+rgb*(1.-flake.a);
      }
    }
  }
  color=vec4(rgb,1.);
}`

export async function lakeside(gl,link,ui){
  const pass=link(gl,quad,scene)
  const target=gl.TEXTURE_2D
  gl.useProgram(pass.program)
  await Promise.all(["lake","sau","truoc","seed","figures"].map(async(name,i)=>{
    const response=await fetch(ui+"lakeside/"+name+".png")
    if(!response.ok)throw Error(name)
    const bitmap=await createImageBitmap(await response.blob(),{premultiplyAlpha:"premultiply"})
    try {
      gl.activeTexture(gl.TEXTURE0+i)
      gl.bindTexture(target,gl.createTexture())
      gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
      for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,edge,gl.CLAMP_TO_EDGE)
      gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap)
      if(name!=="figures")gl.uniform1i(pass[name],i)
    } finally {bitmap.close()}
  }))
  const paint=rig(gl,link)
  return (t,music)=>{
    gl.useProgram(pass.program)
    gl.uniform1f(pass.t,t)
    gl.drawArrays(gl.TRIANGLES,0,3)
    paint(t,music)
  }
}
