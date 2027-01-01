import { fibreVertex, blinkFunction } from "../portrait/motion";
import { skin } from "../portrait/body";
import { rows } from "./wind";
import { common } from "./flow";

export const plateVertex = common + `
uniform vec4 box;
${skin}
uniform sampler2D relief;
uniform int layer;
uniform vec4 crop, axis, bounds;
uniform vec2 tile;
uniform vec4 edges[${rows+1}], joints[${rows+1}];
out float weave;
out vec2 atlas;
out vec2 uv;
out vec2 world;
out float flame, defocus;
void main() {
  int cell = gl_VertexID/6, i = gl_VertexID%6;
  vec2 corner = vec2(i==1||i==3||i==4, i==2||i==4||i==5);
  ivec2 grid = layer==9 ? ivec2(8,${rows}) : layer==5 ? ivec2(80,160) : layer==2 || layer==3 ? ivec2(96,24) : ivec2(1);
  uv = (vec2(cell%grid.x,cell/grid.x)+corner)/vec2(grid);
  if(layer==5) uv=vec2(gl_VertexID%81,(gl_VertexID/81)%161)/vec2(80.,160.);
  weave=0.;
  atlas=uv;
  if(layer==5) atlas.y=(uv.y*1042.+(segment.w>0. ? 1046.+628.*(segment.w-1.) : 0.))/2926.;
  vec2 travel=vec2(0.);
  if (layer==9) {
    ${fibreVertex()}
    atlas=(tile+local-crop.xy)/768.;
    uv=local/vec2(470.,1042.);
  }
  // Extra sky and rushes outside the original frame use reflected edge texels.
  if (layer<=1) uv.x *= 1.038;
  if (layer==3) uv.x = uv.x*1.25-.04;
  vec2 p = box.xy+uv*box.zw;
  float depth = .62;
  defocus = 0.;
  flame = .88+.09*sin(t*7.31)+.062*sin(t*11.83)+.045*sin(t*3.16);
  if (layer<=1) {
    depth = layer==0 ? .12 : .21;
    defocus = focus*1.7;
  } else if (layer==2) {
    // The arch recedes continuously into the painting. Pin the ends at the
    // stairways and mask the near lamps and the entire wooden floor out.
    float arch = (1.-smoothstep(755.,924.,p.y))*(1.-smoothstep(135.,323.,abs(p.x-650.)));
    depth -= .21*arch;
    defocus = focus*arch*1.65;
    float pond = smoothstep(1006.,1046.,p.y)*smoothstep(193.,285.,abs(p.x-648.));
    float wind = breeze(p.x,.18);
    p += pond*vec2(7.*wind,5.*sin(t*2.12+p.x*.026)+2.5*wind);
  } else if (layer==3) {
    depth = 1.;
    float tip = 1.-uv.y;
    float wind = breeze(p.x,.31*tip);
    float bend = tip*(.48+.52*tip);
    p.x += (44.*wind+lag*4.)*bend;
    p.y += 5.2*wind*wind*bend;
    defocus = focus*2.3+abs(lag)*.65;
  } else if (layer==5 || layer==9) {
    vec2 rest=uv*vec2(470.,1042.);
    p+=deform(rest,travel,layer==9)*box.zw/vec2(470.,1042.);
    // Preserve the inspection parallax as a rigid camera offset per bone.
    int id=layer==9 ? mount : int(segment.x);
    p.x+=(.67-(id==4?.84:.67))*6.4*focus;
  }
  if (layer<4) p = (p-vec2(960,540))*1.022+vec2(960,540);
  world = p;
  gl_Position = project(p,depth);
}`;

export const plateFragment = common + `
uniform int layer;
uniform sampler2D relief;
uniform vec4 crop;
in float weave;
in vec2 atlas;
in vec2 uv;
in vec2 world;
in float flame, defocus;
out vec4 pixel;
vec4 softened(vec2 q, float radius) {
  if (radius<.05) return texture(art,q);
  vec2 d = vec2(radius)/vec2(textureSize(art,0));
  vec2 a = d*vec2(.9,.36), b = d*vec2(.36,-.9);
  return .28*texture(art,q)+.18*(texture(art,q-a)+texture(art,q+a)+texture(art,q-b)+texture(art,q+b));
}
// nc-e3, registered eye crops only. Two 72 x 24 exposures share a texture.
uniform sampler2D blink;
${blinkFunction}
vec3 eyelids(vec2 q, vec3 rgb) {
  vec2 v = q*vec2(470.,1042.)-vec2(218.,120.);
  if(v.y>13. && v.y<56. && v.x>4. && v.x<69.) {
    vec2 centre=v.x<36.?vec2(19.,14.):vec2(54.,14.);
    vec2 d=v-centre;
    vec2 local=vec2(d.x,d.y-d.x*(v.x<36.?.09:-.12))/vec2(11.,6.5);
    vec2 size=vec2(470.,2926.);
    rgb=smileLid(art,rgb,atlas*size,1./size,local,6.5);
    float lift=lipLift(v,vec4(28.,44.,45.,44.));
    if(lift>0.)rgb=texture(art,atlas+vec2(0.,lift/2926.)).rgb;
  }
  if (v.x<5. || v.x>67. || v.y<5. || v.y>22.) return rgb;
  vec2 delta=v-vec2(v.x<36.?19.:54.,13.7);
  rgb=catchlight(rgb,delta/vec2(11.,6.5));
  if(face.x<=0.) return rgb;
  vec2 eyeUV = v/vec2(72.,48.);
  vec3 closing = texture(blink,eyeUV).rgb;
  vec3 closed = texture(blink,eyeUV+vec2(0.,.5)).rgb;
  float mask = 1.-smoothstep(.68,1.,length(delta/vec2(13.6,8.1)));
  return exposeLid(rgb,closing,closed,mask);
}
void main() {
  vec2 q = uv;
  if (layer==9) {
    vec2 local=q*vec2(470.,1042.)-crop.xy;
    if (any(lessThan(local,vec2(0.))) || any(greaterThan(local,crop.zw))) discard;
  }
  if (layer==0 && world.y>574.) {
    float mask = smoothstep(574.,662.,world.y);
    float wave = sin(world.y*.32+t*2.34+world.x*.014)
      + .74*sin(world.y*.11-t*1.87+world.x*.033);
    float chop = sin(world.y*.84+wave*1.7+t*2.54);
    q += mask*vec2(.0059*wave+.003*chop,.0028*wave+.0011*chop);
  }
  vec4 c = layer==9 || layer==5 ? texture(art,atlas) : softened(q,defocus);
  float day = lightUp();
  if (layer==0) {
    c.rgb *= vec3(.95,1.05,1.09);
  } else if (layer==1) {
    c.rgb *= vec3(.98,.91,.77)*(1.-smoothstep(570.,579.,world.y));
  } else if (layer==2) {
    float amber = smoothstep(.09,.35,c.r-c.b);
    c.rgb *= mix(vec3(.73,.86,1.01),vec3(1.08,1.06,1.)*flame,amber);
    c.rgb += vec3(.19,.105,.042)*hit*smoothstep(740.,960.,world.y);
    day = mix(day,1.,amber);
  } else if (layer==6) {
    day = 1.;
    c = vec4(1.,.52,.11,c.a*(.15+.17*flame+.07*sin(5.3*t+world.x*.001)));
  } else if (layer==4) {
    c = vec4(.011,.018,.06,c.a*.49);
  } else if (layer==5 || layer==9) {
    vec4 data = texture(relief,q);
    vec2 n = data.rg*2.-1.;
    // Lighting expects straight colour. Unassociate only after bilinear filtering.
    if(c.a<.002) discard;
    c.rgb/=c.a;
    if (layer==5 && atlas.y<.35 && c.a>.999) c.rgb = eyelids(q,c.rgb);
    if (layer==9) c.rgb *= 1.+weave;
    float right = smoothstep(.12,.89,n.x-.24*n.y);
    float edge = 1.-smoothstep(.05,.82,data.a);
    float cool = right*(.056+.19*edge);
    float lamp = smoothstep(.32,.95,q.y)*(.54+.58*max(0.,-n.x+.38*n.y))
               *(.33+.71*flame+.22*hit)*(1.25-.57*q.x);
    c.rgb *= mix(vec3(.78,.88,1.09),vec3(.99,.99,1.02),smoothstep(.09,.81,c.g));
    c.rgb += (vec3(.35,.68,1.)*cool+vec3(.25,.12,.042)*lamp)*(1.-.69*c.rgb);
    // Roll off the lamp on pale silk without bleaching its embroidered edge.
    vec3 excess=max(c.rgb-.92,vec3(0.));
    c.rgb-=excess*excess/(.06+excess);
  } else if (layer==7 || layer==8) {
    // Project the boot silhouettes away from the left lamp and into the varnish.
    bool mirror = layer==7;
    // Inverse shear first, then select the correct contact plane per boot.
    float h = world.y-988.;
    float dx = mirror ? 0. : 2.72;
    bool second = q.x+h*dx/400. > .435;
    if (second) h += 12.;
    float down = mirror ? h : -h;
    q.x -= down*dx/400.;
    q.y = (second ? .969 : .983)-down*(mirror ? .00265 : .006);
    if (down < -2. || (q.x>.435)!=second || q.x<.15 || q.x>.76) discard;
    q.y*=1042./2926.;
    c = softened(q,1.9+down*.16);
    c.rgb/=max(.001,c.a);
    c.a *= smoothstep(-2.,1.,down)*(1.-smoothstep(0.,mirror ? 37. : 26.,down));
    if (mirror) c *= vec4(1.17,1.13,1.24,.54);
    else c = vec4(.008,.014,.043,c.a*.48);
  }
  float alpha = layer==1 || layer==6 ? 0. : c.a;
  pixel = vec4(c.rgb*c.a*(.18+.82*day)*(1.-leaving*.62),alpha);
}`;
