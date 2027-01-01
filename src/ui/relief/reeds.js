import {quad} from "./dragon.js"

// Travel time to the lantern. Alternating 10.4 and 12.6 second squalls,
// with a slower return than the leading edge of each gust.
function pulse(t, width) {
  const d = (t + 34.5) % 23 - 11.5
  return Math.exp(-d*d/(width*width))
}
function squall(t, width) {
  return pulse(t-10.4,width) + pulse(t-23,width)
}
function ease(x) {
  const u = Math.min(1,Math.max(0,x))
  return u*u*(3-2*u)
}
function flutter(t) {
  // 0.85–1, slope bounded by 0.276 per second between gusts.
  return .925 + .045*Math.sin(3.3*t) + .018*Math.sin(5.7*t+.4) + .012*Math.sin(2.1*t)
}
function light(t) {
  if(t<2) {
    const rise = Math.min(1,Math.max(0,(t-1.1)/.24))
    return .28 + rise*(2-rise)*(Math.min(1,flutter(t) + .14*pulse(t-1.36,.24))-.28)
  }
  // Start 600 ms before each squall. One envelope for lamp, grass and blade.
  const cycle = (t+.6)%23
  const age = cycle>=10.4 ? cycle-10.4 : cycle
  // Hold the entry sample so a rising flicker cannot delay the dip.
  if(age<.45) return .28 + (flutter(t-age)-.28)*ease(1-age/.45)
  if(age<.8) return .28
  if(age<1.3) return .28 + .78*ease((age-.8)/.5)
  const normal = flutter(t)
  return normal + (1.06-normal)*ease((1.9-age)/.6)
}

// Positive angles lean downwind. Reach the crest 280 ms after the gust,
// then ring down into the ordinary 1.6–2.9 degree swing.
function pendulum(t) {
  const phase=(t+23+1.2-.28)%23
  const age=(phase>=10.4?phase-10.4:phase)-1.2
  const normal=(2.25+.65*Math.sin(1.71*t))*Math.sin(2.72*t-.4)
  const decay=Math.max(0,age)
  const weight=age<0 ? ease(1+age/1.2) :
    Math.exp(-1.05*decay*decay/(decay+.35))*ease((6-age)/2)
  return (normal*(1-weight)+5*weight*Math.cos(2.72*decay))*Math.PI/180
}

const fragment = `#version 300 es
precision highp float;
in vec2 p;
out vec4 color;
uniform sampler2D field,dim,motion;
uniform float t,flame,swing,fringe;
const vec2 size=vec2(1920.,1080.);
float fall(float a,float b,float x){return 1.-smoothstep(a,b,x);}
float zone(vec2 d,vec2 r){return fall(.55,1.,length(d/r));}
float squall(float a){
  float u=mod(a,23.);
  return fall(0.,1.65,min(abs(u-10.4),min(u,23.-u)));
}
// A strip of actual cloud detail from the upper sky. Mirror at both ends.
float clouds(float x,float y){
  float s=abs(fract((x-t*14.)/968.)*2.-1.);
  return texture(field,vec2(750.+s*484.,clamp(y,4.,195.))/size).g;
}
vec3 fire(vec2 d,float scale,float wind,inout vec2 shift){
  d/=scale;
  float smoke=zone(d-vec2(22.,-46.),vec2(48.,62.))*smoothstep(10.,44.,-d.y);
  shift+=smoke*vec2(9.*wind+3.*sin(.082*d.y+1.9*t),-3.*sin(2.1*t+.04*d.x))*scale;
  float heat=zone(d,vec2(22.,19.))*(.56+.29*sin(t*9.+scale*85.)+.15*sin(13.1*t+scale));
  return vec3(.28,.127,.047)*heat;
}
void main(){
  vec2 uv=vec2(p.x,1.-p.y),q=uv*size;
  float x=q.x,y=q.y;
  vec3 m=texture(motion,uv).rgb;
  float depth=smoothstep(415.,788.,y);
  float clock=t-(x-1357.)*.00265;
  float gust=squall(clock+.16);
  float wave=clock+.0019*y+.13*sin(.029*y+.008*x);
  float wind=.18+.43*sin(2.26*wave)+.21*sin(4.8*wave+.018*x)+.18*sin(1.32*wave+.08*y);
  float distant=.64*sin(1.38*wave)+.32*sin(2.3*wave+.017*y);
  wind=mix(mix(distant,wind,smoothstep(430.,672.,y)),1.,gust);
  float lean=6.85*m.r*mix(.6,1.,depth)*wind;
  vec2 shift=vec2(lean,.19*lean);
  vec3 firelight=vec3(0.);
  if(y<460.){
    firelight=fire(q-vec2(598.,284.),1.,wind,shift)
             +fire(q-vec2(951.,360.),.72,wind,shift)
             +fire(q-vec2(1212.,409.),.54,wind,shift);
  }
  if(m.b>.001){
    // Only cloth remains in the blue channel.
    if(x>1500. && y>460.){
      // Preserve the feathered lower edges of the two distant flags.
      shift+=m.b*fringe*vec2(y-558.,1357.-x)/70.;
    } else {
      float phase=clock-.28*m.b;
      float flutter=sin(5.6*phase+y*.048-x*.034)+.34*sin(8.1*phase+.053*x);
      float lift=flutter*(.46+.26*gust)+wind;
      if(y<460.)shift+=m.b*vec2(2.3*wind,-4.6*lift);
      else if(x<800.)shift+=m.b*vec2(2.6*lift,-2.1*wind);
      else shift+=m.b*vec2(3.2*wind,-4.4*lift);
    }
  }
  // Out-of-focus reeds share a longer, delayed swing. Ease the travel
  // to zero inside the image so the clamp never draws an extended edge.
  float near=zone(q-vec2(219.,-74.),vec2(560.,273.))*fall(370.,415.,x)*fall(120.,160.,y)
            +zone(q-vec2(1930.,1054.),vec2(347.,394.))*smoothstep(1640.,1745.,x);
  float late=clock-.58;
  shift+=near*vec2(23.,9.)*(.63*sin(1.45*late)+.37*sin(2.37*late)+.79*squall(late));
  shift*=smoothstep(vec2(0.),vec2(86.),min(q,size-q));
  vec2 at=q-shift;
  vec3 rgb=texture(field,at/size).rgb;
  float moon=clouds(1446.,92.);
  rgb*=1.+clamp((moon-.24)*.54,-.043,.036)*(.3+.7*depth);
  if(y<255.){
    // The moon stays fixed behind a separate moving layer.
    float veil=(clouds(x,y)-.255)*m.g*fall(150.,245.,y)*smoothstep(600.,950.,x);
    rgb+=veil*(.52-1.78*smoothstep(.44,.72,rgb.g));
  } else if(y>365. && y<535.) {
    float fog=zone(q-vec2(1220.,468.),vec2(944.,67.));
    rgb+=vec3(.19,.23,.29)*fog*(clouds(x*.67,(y-361.)*1.12)-.067);
  }
  if(x>910. && x<1710. && y>434. && y<930.){
    vec2 local=(at-vec2(910.,434.))/vec2(800.,496.);
    vec3 unlit=texture(dim,local).rgb;
    // Swing the illumination across the surface, never the dirt or steel.
    float pool=zone(q-vec2(1335.,796.),vec2(332.,135.));
    float bounce=pool*swing*clamp((x-1357.)*.000105,-.021,.021);
    float border=smoothstep(0.,.075,min(min(local.x,local.y),min(1.-local.x,1.-local.y)));
    rgb=mix(rgb,unlit+(rgb-unlit)*flame*(1.+bounce),border);
  }
  float reveal=.5+.38*smoothstep(200.,987.,y);
  float visible=smoothstep(reveal,reveal+.39,t);
  // Static subpixel dither during the reveal only. No shimmer at rest.
  float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  color=vec4((rgb+firelight)*visible+grain*(3./255.)*(1.-visible),1.);
  if(t<1.5 && near>0.){
    // The plumes are baked into field. Key their highlights and withhold
    // only the unrevealed fraction, leaving the sky and ground on time.
    vec3 tips=rgb*near*.44*smoothstep(.14,.46,rgb.g);
    float nearAlpha=visible*smoothstep(.9,1.5,t);
    color.rgb-=tips*(visible-nearAlpha);
  }
}`

// One rotated quad. Coordinates in the 4x cutout are expressed here
// in scene pixels, including the transparent margin around the knot.
const lampVertex = `#version 300 es
uniform float angle;
out vec2 local;
out float y;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  local=vec2(46.6,102.)+(corner-.5)*230.;
  float c=cos(angle),s=sin(angle);
  vec2 q=vec2(1358.6,536.)+mat2(c,-s,s,c)*(local-vec2(46.6,24.));
  y=q.y;
  gl_Position=vec4(q.x/960.-1.,1.-y/540.,0.,1.);
}`
const lampFragment = `#version 300 es
precision highp float;
in vec2 local;
in float y;
out vec4 color;
uniform sampler2D lit,unlit;
uniform float t,flame,lag;
void main(){
  // Inverse rotation at the lower knot only. The body stays rigid.
  vec2 knot=vec2(45.,161.);
  float a=lag*smoothstep(157.,164.,local.y);
  float c=cos(a),s=sin(a);
  vec2 uv=(knot+mat2(c,s,-s,c)*(local-knot))/vec2(100.,190.);
  vec4 lamp=mix(texture(unlit,uv),texture(lit,uv),flame);
  vec2 d=(local-vec2(46.6,102.))/115.;
  float r2=dot(d,d);
  float glow=.30*min(1.,flame)*exp(-7.*r2)*(1.-smoothstep(.65,1.,r2));
  float reveal=.5+.38*smoothstep(200.,987.,y);
  float visible=smoothstep(reveal,reveal+.39,t);
  // Premultiplied over (background + glow), in one blend.
  vec3 halo=glow*vec3(255.,176.,102.)/255.;
  color=vec4((lamp.rgb+halo*(1.-lamp.a))*visible,lamp.a);
}`

const flightVertex = `#version 300 es
out vec2 uv;
uniform vec4 box;
uniform float turn;
void main(){
  uv=vec2(gl_VertexID&1,gl_VertexID>>1);
  float c=cos(turn),s=sin(turn);
  vec2 q=box.xy+mat2(c,s,-s,c)*((uv-.5)*box.zw);
  gl_Position=vec4(q.x/960.-1.,1.-q.y/540.,0.,1.);
}`
const flightFragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D flight;
uniform float flap,alpha,cell;
void main(){
  vec2 xy;
  if(cell<2.){
    float span=abs(uv.x-.5)*2.;
    xy=vec2((uv.x-.5)*38.+20.+40.*cell,12.+(uv.y-.5)*32.-flap*span*10.);
    if(xy.y<1.||xy.y>22.)discard;
  }else xy=vec2(uv.x*52.,24.+uv.y*56.);
  color=texture(flight,xy/vec2(128.,80.))*alpha;
}`

const flock=[[1533,250,9],[1560,245,17],[1586,239,11],[1600,232,15],[1626,235,12],
  [1646,210,25],[1672,222,16],[1705,215,13],[1741,196,29]]

export async function reeds(gl,link,ui) {
  const scene=link(gl,quad,fragment)
  const sprites=link(gl,flightVertex,flightFragment)
  const lamp=link(gl,lampVertex,lampFragment)
  const target=gl.TEXTURE_2D
  const textures={field:scene,dim:scene,motion:scene,flight:sprites,lit:lamp,unlit:lamp}
  await Promise.all(Object.entries(textures).map(async([name,pass],i)=>{
    const response=await fetch(ui+"reeds/"+name+".webp")
    if(!response.ok)throw Error(name)
    const bitmap=await createImageBitmap(await response.blob(),{premultiplyAlpha:"premultiply"})
    try {
      gl.activeTexture(gl.TEXTURE0+i)
      gl.bindTexture(target,gl.createTexture())
      gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,pass===lamp?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR)
      for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,edge,gl.CLAMP_TO_EDGE)
      gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap)
      if(pass===lamp)gl.generateMipmap(target)
      gl.useProgram(pass.program)
      gl.uniform1i(pass[name],i)
    } finally {bitmap.close()}
  }))
  function tile(x,y,w,h,turn,cell,alpha,flap=0){
    gl.uniform4f(sprites.box,x,y,w,h)
    gl.uniform1f(sprites.turn,turn)
    gl.uniform1f(sprites.cell,cell)
    gl.uniform1f(sprites.alpha,alpha)
    gl.uniform1f(sprites.flap,flap)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
  }
  return t=>{
    const angle=pendulum(t),flame=light(t)
    gl.useProgram(scene.program)
    gl.uniform1f(scene.t,t)
    gl.uniform1f(scene.flame,flame)
    gl.uniform1f(scene.fringe,3.6*Math.sin(2.72*t-.4)+1.6*Math.sin(1.71*t)+5*squall(t-.28,.84))
    gl.uniform1f(scene.swing,90*Math.sin(angle))
    gl.drawArrays(gl.TRIANGLES,0,3)
    if(t<.5)return
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(lamp.program)
    gl.uniform1f(lamp.t,t)
    gl.uniform1f(lamp.flame,flame)
    gl.uniform1f(lamp.angle,angle)
    gl.uniform1f(lamp.lag,pendulum(t-.2)-angle)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    if(t<.9){
      gl.disable(gl.BLEND)
      return
    }
    gl.useProgram(sprites.program)
    const age=(t+19)%39
    if(age<29){
      const fade=Math.min(1,(t-.9)*3,age*.4)
      for(let i=0;i<flock.length;i++){
        const [x,y,w]=flock[i], clock=t+i*3.1
        const flap=.8*Math.sin((10+i*.43)*clock)*(.54+.46*Math.sin(clock*1.74))
        tile(x+(age-19)*49,y+(19-age)*3.6+4*Math.sin(clock),w*1.26,w, -.11,i%2,fade,flap)
      }
    }
    for(let i=0;i<5;i++){
      const cycle=15.2+i*1.51, a=(t+i*4.35)%cycle
      const track=a*188-60, wind=squall(t-(track-1357)*.00265,.98)
      const x=track+28*Math.sin(.93*a+i)+wind*32
      const y=413+i*66+27*Math.sin(a*1.4+i)-22*wind
      if(x<1970)tile(x,y,14+3*i,11+i*3,Math.sin(t*2+i)*.65,2,.57*Math.min(1,t-.9))
    }
    gl.disable(gl.BLEND)
  }
}
