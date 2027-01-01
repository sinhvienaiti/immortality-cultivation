// xm254: anchors in pixels of tab-*.png, origin (572,0). Skin the silhouette
// locally. Keep the foreground furniture, fingertips and pelvis pinned.
import {animate} from './song.js'
const profiles={
  shop:{eyes:[910,345,8,-.34,946,326,12,-.41],bones:`
    float head=1.-smoothstep(374.,456.,y);
    d.y-=pose.x*(2.7*head+4.8*zone(892.,499.,133.,143.));
    d.x+=pose.x*1.7*zone(886.,508.,121.,152.);
    // Fan opens around the grip, the tassel catches up afterwards.
    d+=hinge(vec2(950.,494.),.043*sin(t*1.74)+.016*wind)*zone(922.,433.,108.,59.);
    d.x+=pose.y*26.*zone(944.,633.,24.,83.);
    d.x+=wind*8.*zone(1058.,344.,24.,51.);
    d+=lock.xy*.34*zone(860.,373.,34.,86.);
    d+=lock.zw*.14*zone(948.,245.,83.,43.);
    float hem=zone(681.,631.,89.,122.)+.72*zone(1057.,615.,88.,112.);
    d+=vec2(16.,-6.)*fold.x*hem+vec2(-11.,4.)*fold.y*zone(785.,688.,88.,73.);
    d*=1.-smoothstep(680.,738.,y);
  `},
  goals:{eyes:[754,354,7,-.42,792,339,10,-.37],bones:`
    float head=zone(809.,344.,97.,99.);
    d.y-=pose.x*(3.3*head+4.9*zone(811.,522.,131.,145.));
    d.x+=pose.x*2.7*zone(819.,534.,144.,148.);
    // The hawk turns its head and folds its wing. The talons stay put.
    d+=hinge(vec2(928.,426.),1.8*pose.w+flick*.55)*zone(884.,393.,62.,51.);
    d.y+=zone(989.,465.,61.,82.)*(3.2*pose.z+5.*fold.z);
    d+=lock.xy*.27*zone(724.,361.,38.,71.);
    d+=lock.zw*.14*zone(888.,309.,40.,47.);
    d.x+=11.*fold.x*zone(890.,619.,101.,88.);
    d.y+=9.*fold.y*zone(535.,612.,89.,76.);
    d.x+=15.*fold.w*zone(899.,882.,110.,54.);
    d.x+=pose.y*23.*zone(699.,635.,22.,61.);
  `},
  settings:{eyes:[695,456,10,-.01,747,446,13,-.2],bones:`
    d.y-=pose.x*(3.5*zone(751.,401.,159.,158.)+4.9*zone(825.,565.,142.,102.));
    // Wooden head has a rigid pivot above the shoulder.
    d+=hinge(vec2(944.,392.),2.7*pose.w+.78*flick)*zone(912.,355.,58.,63.);
    d+=hinge(vec2(959.,391.),.046*sin(t*2.1)+.24*flick)*zone(1004.,412.,57.,47.);
    d+=lock.xy*.36*zone(641.,419.,42.,57.);
    d+=lock.zw*.25*zone(741.,268.,125.,55.);
    d.x+=14.*fold.x*zone(418.,612.,60.,82.);
    d.x+=15.*fold.y*zone(1011.,661.,71.,113.);
    d*=1.-smoothstep(747.,811.,y);
  `},
}
const vertex=body=>`#version 300 es
uniform vec4 pose,lock,fold;
uniform vec2 fit;
uniform float wind,t,flick;
uniform vec4 box;
out vec2 v;
out float key;
float zone(float x,float y,float w,float h){
  return 1.-smoothstep(.22,1.,length((v-vec2(x,y))/vec2(w,h)));
}
vec2 hinge(vec2 pivot,float angle){
  vec2 a=v-pivot;
  return mat2(cos(angle)-1.,sin(angle),-sin(angle),cos(angle)-1.)*a;
}
void main(){
  int cell=gl_VertexID/6;
  int corner=int[6](0,1,2,2,1,3)[gl_VertexID%6];
  vec2 pos=vec2(cell%160+(corner&1),cell/160+(corner>>1))/160.;
  v=mix(vec2(box.x,0.),vec2(1100.,941.),pos);
  float x=v.x,y=v.y;
  vec2 d=vec2(0.);
  ${body}
  key=1.+.012*pose.x+.0025*d.y;
  vec2 screen=box.zw+(v+d-vec2(1100.,0.))*box.y;
  screen=vec2(1920.,1080.)+(screen-vec2(1920.,1080.))*fit;
  gl_Position=vec4(screen/vec2(960.,-540.)+vec2(-1.,1.),0.,1.);
}`
const fragment=`#version 300 es
precision highp float;
uniform sampler2D ink;
uniform vec4 box,eyes[2],look,spark;
in vec2 v;
in float key;
out vec4 color;
vec4 sampleInk(vec2 p){
  return texture(ink,(p-vec2(box.x,0.))/vec2(1100.-box.x,941.));
}
void main(){
  vec4 c=sampleInk(v);
  for(int i=0;i<2;i++){
    vec4 e=eyes[i];
    vec2 q=v-e.xy;
    q.y-=q.x*e.w;
    float edge=length(q/vec2(e.z,5.2));
    if(edge<1.22){
      float w=1.-smoothstep(.53,1.22,edge);
      vec2 pupil=q-vec2(look.x*.54,look.y*.5);
      vec4 open=sampleInk(v-w*look.xy*vec2(.54,.5));
      // Follow the painted upper lash down. Use the skin just below the lid.
      float seam=q.y-1.6+1.5*pow(abs(q.x)/e.z,2.);
      float lash=1.-smoothstep(.18,1.4,abs(seam));
      vec4 lid=mix(sampleInk(v+vec2(0.,6.-q.y)),sampleInk(v-vec2(0.,q.y+3.)),lash);
      c=mix(c,mix(open,lid,look.z),w);
      c.rgb+=vec3(1.,.89,.62)*spark.x*(1.-look.z)*exp(-.17*dot(pupil,pupil));
    }
  }
  c.rgb*=key*vec3(.99,.974,.965);
  color=c;
}`
export async function castPortrait(gl,link,actor,ui,air,mouse){
  const {name,offset,scale,right,top}=actor
  const {eyes,bones}=profiles[name]
  const url=ui+'cast/'+name+'.webp'
  const res=await fetch(url)
  if(!res.ok)throw Error(url)
  const bitmap=await createImageBitmap(await res.blob(),{premultiplyAlpha:'none'})
  const pass=link(gl,vertex(bones),fragment)
  const tex=gl.TEXTURE_2D
  gl.activeTexture(gl.TEXTURE4)
  gl.bindTexture(tex,gl.createTexture())
  gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(tex,k,gl.CLAMP_TO_EDGE)
  gl.texImage2D(tex,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap)
  bitmap.close()
  gl.useProgram(pass.program)
  gl.uniform1i(pass.ink,4)
  gl.uniform4f(pass.box,offset,scale,right,top)
  gl.uniform4fv(pass.eyes,eyes)
  const pose=animate(null,crypto.getRandomValues(new Uint32Array(1))[0])
  return {
    resize(aspect){
      gl.useProgram(pass.program)
      gl.uniform2f(pass.fit,Math.min(1,16/(9*aspect)),Math.min(1,aspect*9/16))
    },
    select(x,y){ pose.select(.5-x,y-.5) },
    draw(t,dt){
      pose.step(t,dt,air,.5-mouse[0],mouse[1]-.5)
      const {hair,silk}=pose
      gl.useProgram(pass.program)
      gl.uniform4fv(pass.pose,pose.pose)
      gl.uniform4fv(pass.look,pose.look)
      gl.uniform4fv(pass.spark,pose.spark)
      gl.uniform1f(pass.wind,pose.spark[2])
      gl.uniform1f(pass.flick,pose.deer[0]-pose.deer[1])
      gl.uniform1f(pass.t,t)
      gl.uniform4f(pass.lock,hair[100],hair[101],hair[256],hair[257])
      gl.uniform4f(pass.fold,silk[44],silk[41],silk[34],silk[47])
      gl.enable(gl.BLEND)
      gl.drawArrays(gl.TRIANGLES,0,160*160*6)
      gl.disable(gl.BLEND)
    }
  }
}
