/**
 * Crescent Barrage w1: the shaders, meshes and motion curves of the owner-approved lab version (16/12/2026), unchanged.
 * Everything works in the cast's local frame: -Z is the cast direction, the origin is the hero's feet at the cast, one
 * unit is one metre at sizePm 1000. The root group above it carries place, heading and scale.
 * Source: games/.wt-ic-lab-all/src/lab/crescent-barrage-v7.ts, cv=w1 (adapted: variants and lab code removed, the
 * two camera-facing offsets scaled by the root, one program per layer instead of one per sweep).
 */
import * as THREE from "three";

/** Headings of the six sweeps (degrees), launch times (s): content/data/school-kiem.ts holds the same numbers for the sim. */
export const FAN_DEG = [-8, 6, -4, 8, -6, 0] as const;
export const LAUNCH_STEP_S = 0.85;

export const tau = Math.PI * 2;

export const sat = (x: number) => Math.max(0, Math.min(1, x));

export const out = (x: number) => 1 - (1 - sat(x)) ** 3;

export const rnd = (i: number) => {
  const n = Math.sin(i * 45.217 + 3.87) * 13284.23;
  return n - Math.floor(n);
};

// Integral of 24 + 26(1-t/0.2)^3 m/s. Echoes read the same path at their own age.
export const travel = (s: number) => 24 * s + 1.3 * (1 - (1 - sat(s / 0.2)) ** 4);

// Chord width of the five regular sweeps.
export const span = (s: number) => 25 * (0.1 + 0.9 * out(travel(s) / 15));

// The giant runs straight down -Z: 64 m/s at launch, 36 m/s after 0.24 s,
// so both horns and the middle flame have left the field by its end.
export const finalRun = (s: number) => 36 * s + 1.68 * (1 - (1 - sat(s / .24)) ** 4);

export const giantSpan = (s: number) => 41.6 - 35.8 * (1 - sat(finalRun(s) / 20)) ** 2;
/** Wind-up before the giant and before the other five (s). */
export const finalWindup = .5;

export const sag = (x: number) => (0.368 * (1 - Math.sqrt(Math.max(0, 1 - 0.932 * x * x)))) / 0.739;

export const vertex = `
varying vec2 v;
void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;

export const noise = `
varying vec2 v;
uniform float time,fade,mode,amp;
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float n(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float flow(vec2 p){return .56*n(p)+.29*n(p*2.13+7.)+.15*n(p*5.1);}
float bell(float a){return exp(-a*a);}
`;

export const bladeFrag =
  noise +
  `
void main(){
  float x=v.x*2.-1., u=abs(x), y=v.y;
  float px=abs(y)/max(fwidth(y),.0001);
  float tip=1.-smoothstep(.94,1.,u);
  float cut=1.-smoothstep(.85,1.88,px);
  float halo=exp(-px*.19);
  if(mode>1.5){
    gl_FragColor=vec4(vec3(.15,.73,.9),fade*amp*tip*(.74*cut+.26*halo)*(.55+.45*n(vec2(x*28.,time*5.))));return;
  }
  // A 1.25 m belly with 2-4 m of feathers; the noise is dragged back and curls along both horns.
  vec2 p=vec2(x*42.,y*2.6-time*4.);
  float curl=flow(vec2(x*9.-sign(x)*time*2.,y*2.-time*3.))-.5;
  p.x+=curl*3.+x*y*6.;
  float grit=flow(p), fibre=n(p*vec2(3.7,1.3)+grit*2.);
  float tail=grit*.73+fibre*.21+curl*.31;
  float reach=.6+tail*1.12;
  float feather=(1.-smoothstep(reach-.32,reach,y))*smoothstep(.04,.29,y);
  if(mode>.5){
    gl_FragColor=vec4(.018,.43,.9,amp*fade*tip*(bell(y*3.)+.62*feather));return;
  }
  float body=smoothstep(-.015,.025,y)*(1.-smoothstep(.25,.43+curl*.18,y));
  float seam=bell((y-.24-.10*curl)*42.);
  vec3 ice=mix(vec3(.12,.61,.9),vec3(.81,.89,.9),clamp(.8-2.*y+.48*grit,0.,1.));
  vec3 c=ice*body*(.73+.23*fibre)+vec3(.24,.41,.5)*seam;
  c+=vec3(.016,.54,.9)*feather*(.16+.69*tail+.22*fibre);
  c+=vec3(.07,.47,.84)*halo;
  c=min(c,vec3(.9))+cut*vec3(.84,.98,1.)*amp*(1.+.065*sin(130.*time+22.*x));
  gl_FragColor=vec4(c,fade*tip);
}`;

export type Surface = ReturnType<typeof surface>;
export function surface(
  geometry: THREE.BufferGeometry,
  fragmentShader: string,
  mode: number,
  amp: number,
  order: number,
  vertexShader = vertex,
) {
  const uniforms = { time: { value: 0 }, fade: { value: 1 }, mode: { value: mode }, amp: { value: amp } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

export function crescent(shell = false) {
  const geo = new THREE.PlaneGeometry(1, 1, 192, 36);
  const uv = geo.getAttribute("uv"),
    pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = Math.sin((uv.getX(i) * 2 - 1) * 1.307) / Math.sin(1.307);
    const y = uv.getY(i) * 1.85 - 0.27;
    const taper = Math.pow(Math.max(0, 1 - x * x), 0.73);
    const height = taper * Math.sin(Math.PI * sat(y)) * (shell ? 0.025 : 0.008);
    pos.setXYZ(i, x * 0.5, height, sag(x) + 0.16 * y * taper);
    uv.setXY(i, x * 0.5 + 0.5, y);
  }
  return geo;
}

export const ease = (v: number) => sat(v) ** 2 * (3 - 2 * sat(v));

export const fade = (t: number, start: number, duration: number) => 1 - ease((t - start) / duration);

export const platinum = [0.9, 0.875, 0.81] as const;

export const windCount = 6,
  streamCount = 4,
  segments = 24;

// Both halves of the chord share one curved sheet; UV runs out along each horn.
export const pressureVert = `
varying vec2 v;
uniform float amp,mode;
void main(){
  float x=(uv.x-.5)*1.8;
  float sag=.368*(1.-sqrt(1.-.932*x*x))/.739*amp;
  float depth=min(6.,.45*max(0.,mode-sag));
  v=vec2(x*amp*.5,uv.y*depth);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(v.x,.16,sag+v.y,1.);
}`;

export const currentFrag = noise + `
uniform sampler2D ink;
float fb(vec2 p){
  return .53*n(p)+.26*n(p*2.07+7.)+.13*n(p*4.21-5.)+.08*n(p*8.53);
}
void main(){
  float r=abs(v.x), u=r/(amp*.45), z=v.y;
  float sag=.368*(1.-sqrt(1.-.932*.81*u*u))/.739*amp;
  float depth=min(6.,.45*max(.01,mode-sag));
  float side=sign(v.x), h=z/depth;
  vec2 p=vec2(r+time*8.,z);
  float roll=fb(vec2(p.x*.54+side*3.,p.y*1.3-time));
  float eddy=fb(vec2((r+time*12.)*.93,z*2.8)+vec2(1.,3.)*roll);
  float warp=(roll-.5)*.85+(eddy-.5)*.55;
  float plume=0., light=0.;
  for(int i=0;i<4;i++){
    float j=float(i), k=j-1.5;
    float bend=tanh((u-.5+.036*k+.023*side)*10.);
    float arc=.54+.225*k-.21*bend+.105*sin(7.8*u+j+side)+.072*side;
    arc=mix(.66+.092*k+.19*side*sin(10.*u),arc,smoothstep(.02,.36,u));
    float delta=(h-arc)*depth+warp*.69+.16*(fb(vec2(p.x*1.8,z*5.+warp*3.))-.5);
    float w=.68+.12*cos(j*4.+u*6.+side);
    float d=abs(delta)/w;
    float a=(1.-smoothstep(.18,1.05,d));
    float grain=texture2D(ink,vec2(.5+.29*delta,fract(.12*p.x+.2*j))).a;
    float ridge=1.-smoothstep(.12,.42,abs(eddy-.52+.19*delta));
    plume=max(plume,a);
    light=max(light,a*(.08+.65*eddy+.18*ridge+.15*grain));
  }
  float cut=smoothstep(.015,.24,h)*(1.-smoothstep(.82,1.03,h+.32*warp))*
    (1.-smoothstep(.8,1.,u+.16*warp))*(1.-smoothstep(.96,1.,h));
  float core=bell(r/(amp*.075))*bell((z-.69*depth+.4*warp)/1.14);
  vec3 tint=mix(vec3(.055,.55,.92),vec3(.81,.94,1.),smoothstep(.30,.79,plume*eddy));
  gl_FragColor=vec4((tint*light*1.76+vec3(.92,.96,1.)*core*.78)*cut*fade,.81*cut*fade*max(plume,core));
}`;

export function current(parent: THREE.Group, ink: THREE.Texture) {
  const part = surface(new THREE.PlaneGeometry(1, 1, 128, 1), currentFrag, 0, 1, 13, pressureVert);
  part.mesh.position.y = 0.08;
  const mat = part.mesh.material;
  // This layer stays behind the edge, so foes in front still cover it.
  mat.depthTest = true;
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  part.mesh.material.uniforms.ink = { value: ink };
  parent.add(part.mesh);
  return part;
}

export class Slipstream {
  readonly widths = Array.from({ length: windCount + streamCount }, (_, i) =>
    i < windCount ? 0.36 + 0.14 * rnd(i) : 0.54 + 0.28 * rnd(i),
  );
  private readonly pos = new THREE.BufferAttribute(
    new Float32Array(this.widths.length * (segments + 1) * 6),
    3,
  ).setUsage(THREE.DynamicDrawUsage);
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(parent: THREE.Group, map: THREE.Texture) {
    const geo = new THREE.BufferGeometry(),
      ids: number[] = [],
      uv: number[] = [],
      seeds: number[] = [];
    for (let i = 0; i < this.widths.length; i++)
      for (let j = 0; j <= segments; j++) {
        const n = uv.length / 2;
        uv.push(0, j / segments, 1, j / segments);
        seeds.push(i, i);
        if (j) ids.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    geo.setIndex(ids);
    geo.setAttribute("position", this.pos);
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("lane", new THREE.Float32BufferAttribute(seeds, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      uniforms: { thrust: { value: 1 }, ink: { value: map }, time: { value: 0 }, fade: { value: 0 }, gain: { value: 1 } },
      vertexShader: `attribute float lane; varying float id; varying vec2 v;
        void main(){id=lane;v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        noise +
        `
        varying float id; uniform sampler2D ink; uniform float gain,thrust;
        void main(){
          bool wind=id<5.5;
          float u=v.y;
          float drift=n(vec2(4.*u+time*(2.1+fract(id*.36)),id*15.4));
          float x=v.x+.14*(drift-.5);
          float y=.49+(wind?.43:.29)*u;
          float body=texture2D(ink,vec2(.5+(x-.5)*.32,y)).a;
          float edge=texture2D(ink,vec2(.5+(x-.46)*1.6,y)).a;
          float detail=texture2D(ink,vec2(.5+(x-.51-.15*u)*2.,y)).a;
          float tip=1.-smoothstep(.035,.28,u);
          vec3 base=wind?vec3(.9,.81,.68):vec3(.77,.86,.9);
          vec3 c=base*body*(wind?.32:.68)+vec3(.61,.68,.7)*detail*.34;
          c+=vec3(1.,.97,.92)*edge*edge*(wind?2.2:.58+tip*1.4);
          if(!wind)c=min(c,vec3(.7+tip*1.5));
          float split=smoothstep(.038,.106,abs(u-.34-.14*fract(id*.618)-.06*drift));
          float mask=smoothstep(0.,.064,u)*(1.-smoothstep(.81,1.,u))*smoothstep(0.,.17,min(v.x,1.-v.x));

          gl_FragColor=vec4(c,fade*gain*mask*(wind?split:split*(.58+.42*drift)));
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = 11;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  update(w: Wave, s: number, d: number, length: number, alpha: number, at: (t: number) => number, gain: number) {
    this.mesh.visible = alpha > 0 && s > 0.045;
    if (!this.mesh.visible) return;
    const uniforms = this.mesh.material.uniforms;
    uniforms.time!.value = s;
    uniforms.fade!.value = alpha * ease((s - 0.045) / 0.11);
    uniforms.gain!.value = gain;
    let k = 0;
    for (let i = 0; i < this.widths.length; i++) {
      const wind = i < windCount,
        lane = i % 3,
        seed = rnd(i + 31 * w.index);
      const side = i < 3 ? -1 : 1,
        reach = Math.min(0.39 * length, 6.8) * (0.78 + 0.22 * seed);
      const tail = (i - windCount - 1.5) * 0.23;
      for (let j = 0; j <= segments; j++) {
        const u = j / segments;
        let x: number, z: number;
        if (wind) {
          const lag = (2.55 + 1.35 * seed) * u + 0.24 * seed;
          const t = Math.max(0, s - lag / Math.max(24, (d - at(Math.max(0, s - 0.03))) / 0.03));
          const width = w.widthAt(t);
          x = side * (width * 0.5 - 0.55 + 0.64 * lane + (0.62 + 0.42 * lane) * u);
          z = d - at(t) + width * sag(1);
        } else {
          z = 0.16 + u * reach;
          x = tail * (0.48 + reach * 0.88 * u) + (0.28 * seed - 0.14) * reach * u * (1 - u);
        }
        const half = this.widths[i]! * 0.5 * (0.22 + 0.78 * Math.sin(Math.PI * u) ** 0.5);
        const y = wind ? 0.14 + 0.16 * lane : 0.32 + 0.22 * seed + 0.18 * u;
        this.pos.setXYZ(k++, x - half, y, z);
        this.pos.setXYZ(k++, x + half, y, z);
      }
    }
    this.pos.needsUpdate = true;
  }
}

// A standing ribbon on the blade's own y = 0 curve; its height is in metres whatever the width.
export function rimFire(atlas: THREE.Texture, star: THREE.Texture, parent: THREE.Group) {
  const ribbon = surface(new THREE.PlaneGeometry(1,1,256,1), noise + `
  void main(){
    float h=v.y, x=v.x, u=abs(x);
    float k=time*2.65;
    vec2 p=vec2(x*34.-x*h*1.9,h*1.55-k);
    float warp=flow(p*.68+vec2(3.,-k*.21))-.5;
    p.x+=warp*(1.+2.6*h);
    float plume=flow(p+warp), grain=flow(p*vec2(2.9,1.4)+plume);
    float tongue=smoothstep(.28,.72,plume+.24*(grain-.5));
    float reach=(.55+1.05*tongue)*(1.-.24*u*u);
    float heat=1.-smoothstep(reach*.63,reach+.09,h);
    float vapour=bell((h-reach)*4.)*grain;
    float root=1.-smoothstep(.0,.21,h);
    vec3 ice=mix(vec3(.12,.61,.9),vec3(.81,.89,.9),.12+.41*grain);
    vec3 col=mix(vec3(.016,.54,.9),ice,clamp(.95-.45*h+.2*warp,0.,1.));
    col=mix(vec3(.07,.47,.84),col,heat);
    col+=root*vec3(.84,.98,1.)*.75;
    float opacity=(heat*(.52+.43*grain)+.19*vapour)*smoothstep(0.,.07,h);
    gl_FragColor=vec4(col,fade*(1.-smoothstep(.91,1.,u))*min(1.,opacity*mode));
  }`,1,1,13,`
    varying vec2 v;
    uniform float amp;
    void main(){
      float x=sin((uv.x*2.-1.)*1.307)/sin(1.307), h=uv.y*1.85;
      v=vec2(x,h);
      float z=.368*(1.-sqrt(1.-.932*x*x))/.739;
      vec3 p=vec3(.5*x*amp,h,z*amp+.085*h*h);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`);
  // Embers: each cycle picks a new root, and the atlas cell runs up the card.
  const geo=new THREE.InstancedBufferGeometry();
  const quad=new THREE.PlaneGeometry(1,1);
  geo.index=quad.index;
  geo.attributes=quad.attributes;
  geo.instanceCount=72;
  const cards=surface(geo, `
    varying vec2 v;
    varying float tile,gain;
    uniform sampler2D atlas,star;
    void main(){
      vec2 edge=smoothstep(vec2(0.),vec2(.16),min(v,1.-v));
      vec2 q=mix(vec2(1./1024.,1./256.),vec2(1023./1024.,255./256.),v.yx);
      vec2 cell=vec2(mod(tile,2.),7.-floor(tile/2.));
      vec3 c=tile<0.?texture2D(star,v).rgb:texture2D(atlas,(cell+q)/vec2(2.,8.)).rgb;
      float a=dot(c,vec3(.2126,.7152,.0722))*edge.x*edge.y;
      gl_FragColor=vec4(tile<0.?vec3(.81,.89,.9):vec3(.12,.61,.9),gain*a);
    }`,0,1,14,`
    varying vec2 v;
    varying float tile,gain;
    uniform float time,fade,amp;
    float rand(float f){return fract(sin(f*71.32)*1374.71);}
    void main(){
      float id=float(gl_InstanceID)+1.;
      bool spark=id>20.;
      float t=time/(.2+.2*rand(id))+rand(id+34.);
      float seed=id*31.+floor(t), age=fract(t);
      float x=rand(seed)*1.94-.97;
      float z=.368*(1.-sqrt(1.-.932*x*x))/.739;
      float size=spark?.1+.23*rand(seed+3.):.75+rand(seed+3.)*.84;
      float h=spark?.56+age*(.6+rand(seed+5.))+position.y*size:.1+uv.y*size;
      vec3 p=vec3(.5*x*amp+position.x*size*(spark?1.:.36)+x*h*.14,h,z*amp+.1*h);
      v=uv;
      tile=spark?-1.:floor(age*16.);
      gain=fade*sin(age*3.14159)*(spark?1.9:.68);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`);
  Object.assign(cards.mesh.material.uniforms,{atlas:{value:atlas},star:{value:star}});
  parent.add(ribbon.mesh,cards.mesh);
  return {ribbon,cards};
}

// The hot edge keeps a thin blue gap from its shaded face.
// Premultiplied colour, so the bevel can darken the ground behind it.
export const silverEdge = noise + `
void main(){
  float x=2.*v.x-1., u=abs(x), y=v.y;
  float px=y/max(.0001,fwidth(y));
  float edge=1.-smoothstep(.85,2.32,abs(px));
  float taper=1.-smoothstep(.945,1.,u);
  float shade=smoothstep(-2.,1.,px)*exp(-abs(px)*.033);
  vec2 st=vec2(14.*abs(x)+time*4.,5.*y-time*1.8);
  float curl=flow(st*.72+vec2(1.8*y,0.))-.5;
  float grain=flow(vec2(2.*st.x,st.y*.68)+2.4*curl);
  float fold=y+(.15*curl+.18*(grain-.5))*smoothstep(.0,.27,y);
  float bevel=bell((fold-.13)*14.);
  float ripple=bell((fold-.24+.048*sin(st.x))*38.);
  float reach=.84+.74*grain+.39*curl;
  float feather=smoothstep(.03,.26,y)*(1.-smoothstep(.4*reach,reach,y));
  float spray=n(vec2(112.*x+curl*4.,y*5.-time*7.));
  float vane=smoothstep(.28,.81,grain+.26*spray+.42*curl);
  vec3 c=vec3(.008,.066,.21)*shade+vec3(.024,.37,.79)*exp(-abs(px)*.22);
  c+=vec3(.025,.31,.49)*bevel*(.5+grain)+vec3(.32,.68,.82)*ripple*grain;
  c+=mix(vec3(.0,.09,.28),vec3(.02,.52,.9),vane)*feather*(.26+.59*spray);
  // The giant is eaten from the belly to the horns; mode only runs after its last hit.
  float intact=1.-smoothstep(.06,.44,mode*1.5-u-.12*(grain-.5));
  float mask=taper*fade*intact;
  c=min(c,vec3(.9))+amp*vec3(.79,.97,1.)*edge*(.98+.05*sin(x*21.+time*48.));
  gl_FragColor=vec4(c*mask,mask*min(.92,.84*shade+.22*feather));
}`;

// Each sweep opens one side or one group first. Seconds after launch, left and right seen from the blade.
//  delay   side lag  outer lag  reach
export const surges = [
  [.040,  .028,  .080, 1.00], // the core first
  [.145, -.112,  .012,  .84], // right to left
  [.177, -.023, -.158, 1.11], // both shoulders first
  [.125,  .119,  .045,  .94], // from the left
  [.058, -.035,  .222, 1.17], // long middle, late shoulders
  [.030,  .010,  .018, 1.18], // the giant
] as const;

// Wide tongues below A4. The borrowed fire atlas supplies folds and breakup,
// never colour or geometry. Sample only inside the cell, including at the loop.
export const flameWakeFrag = noise + `
  uniform sampler2D atlas;
  varying vec2 jet;
  float fireCell(vec2 uv, float frame) {
    vec2 cell=vec2(mod(frame,2.),7.-floor(mod(frame,16.)*.5));
    vec2 margin=vec2(1./1024.,1./256.);
    vec2 inset=clamp(uv,margin,1.-margin);
    vec2 edge=smoothstep(vec2(0.),vec2(.038,.085),min(uv,1.-uv));
    vec3 rgb=texture2D(atlas,(cell+inset)/vec2(2.,8.)).rgb;
    return dot(rgb,vec3(.2126,.7152,.0722))*edge.x*edge.y;
  }
  float fireAt(vec2 uv, float tick) {
    return mix(fireCell(uv,floor(tick)),fireCell(uv,floor(tick)+1.),fract(tick));
  }
  void main() {
    float x=v.x, u=v.y, seed=jet.x;
    float tick=12.*time+seed;
    // Advect a broad fold and smaller tears outwards. Stretch along the jet.
    float phase=2.95*u-time*5.6;
    float curl=flow(vec2(x*3.45+seed,phase))-.5;
    float tear=n(vec2(x*7.5+3.6*curl+seed,phase*2.1))-.5;
    float axis=x+(.31+.46*u)*curl+.15*tear;
    float k=.54+.33*u-.39*time+.035*curl+.09*(fract(seed)-.5);
    float stream=fireAt(vec2(k,.5+.36*axis),tick);
    float crossFire=fireAt(vec2(.5+.43*axis,.515-.32*u+.17*curl+.09*tear),tick+6.4);
    float tongue=fireAt(vec2(.52+.215*u-.35*time+.025*tear,.5+.44*axis+.22*curl),tick+3.7);
    float heat=.47*stream+.52*crossFire+.21*tongue;
    float side=abs(axis);
    float cut=smoothstep(0.,.115,u)*(1.-smoothstep(.74,1.,abs(x)))*(1.-smoothstep(.71,.97,u));
    float erosion=.97*u+.40*side+.11*tear;
    float fuel=.41+.40*heat+.22*stream-erosion;
    float shape=smoothstep(-.13,.075,fuel);
    float fringe=smoothstep(-.32,.02,fuel);
    float hot=smoothstep(.47,.94,heat+.18*curl+.11*tongue-.24*u);
    float fold=smoothstep(.22,.82,heat+.14*tear);
    vec3 ice=mix(vec3(.004,.099,.42),vec3(.005,.45,.90),fold);
    ice=mix(ice,vec3(.20,.87,.90),hot);
    float gain=fade*jet.y*cut;
    float body=gain*shape;
    float flare=smoothstep(.57,.88,tongue+.19*tear)*smoothstep(.2,.63,stream)*smoothstep(.15,.44,u);
    vec3 light=ice*body*(.71+.29*fold)+vec3(.005,.18,.32)*gain*fringe;
    light+=body*vec3(.23,.43,.57)*flare;
    gl_FragColor=vec4(light,body*(.85-.22*hot));
  }`;

export const flameWakeVert = `
  uniform float time,amp,mode,stroke;
  uniform vec4 opening;
  varying vec2 v;
  varying vec2 jet;
  void main() {
    float i=float(gl_InstanceID), x=uv.x*2.-1., u=uv.y;
    float side=mod(i,2.)*2.-1.;
    vec3 key=fract((i+17.*stroke+1.)*vec3(.61803,.42497,.75488)+vec3(.223,.91,.38));
    // Draw the shoulders first and the single central jet last.
    bool middle=i==10.;
    float root=middle?0.:.795-.162*floor(i*.5)+.085*(key.x-.5);
    float core=1.-smoothstep(0.,.825,root);
    float lip=.368*(1.-sqrt(1.-.932*root*root))/.739*amp;
    float depth=min(6.,.45*max(0.,mode-lip));
    float start=lip+depth*(.52+.19*key.y);
    float room=max(0.,mode-start-1.28);
    float lag=max(.018,opening.x+opening.y*side+opening.z*root+.085*(key.z-.5));
    lag=mix(lag,.022,.82*core);
    float sweep=smoothstep(lag,lag+.18,time);
    float open=sweep*smoothstep(.1,3.1,room);
    float span=mix(7.2,12.6,core)*(.79+.32*key.y)*(middle?1.46:1.);
    float reach=min(room,span*(.55+.45*opening.w))*(.34+.66*sweep)*(middle?1.:.63+.24*core+.13*key.z);
    float angle=6.283*key.z+time*(10.+3.*key.x)-7.6*u;
    float arch=sin(3.14159*u);
    float whip=sin(angle)+.34*sin(angle*1.76+key.x*5.);
    float bend=root*(1.-.036*reach*u+.059*arch);
    float width=(middle?4.95:2.70+core+.54*key.x)*open;
    // The fire opens with both shoulders once the chord passes a regular sweep's width.
    width*=1.+.43*smoothstep(30.,41.6,amp);
    width*=(.66+.57*arch)*(1.-.73*u*u)*(1.+.11*sin(angle));
    float across=.5*amp*bend+open*(.10+.63*u)*smoothstep(.7,4.5,reach)*(.56+.39*key.y)*whip+x*width;
    float h=-.045+open*arch*(.14+.12*cos(angle+1.7*x)+.10*(1.-x*x));
    v=vec2(x,u);
    jet=vec2(16.*key.x,open*(.46+.35*core)*(middle?1.14:1.));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(side*across,h,start+u*reach,1.);
  }`;

export function surgeLayer(geo: THREE.InstancedBufferGeometry, wind: boolean, index: number, order: number) {
  // On the blade's axis: each tongue has its own width, root and delay, never two mirrored copies.
  const fire = !wind;
  const layer = fire ? surface(geo, flameWakeFrag, 0, 1, order, flameWakeVert) : surface(geo, noise + `
    varying vec3 plume;
    uniform sampler2D ink;
    void main() {
      float x=v.x, u=v.y, seed=plume.x;
      float stage=u*3.9-time*(6.8+2.4*plume.z);
      float fold=flow(vec2(2.1*x+seed,stage));
      float body=flow(vec2(5.1*x+1.8*fold+seed,stage*1.22));
      float grain=n(vec2(15.*x+3.7*body+seed,stage*2.2));
      // One wide slice keeps the mass; two offset slices catch light in the folds only.
      float off=x+.49*(fold-.51)+.23*(body-.49);
      float along=.48+.29*u;
      float mass=texture2D(ink,vec2(.5+.118*off,along)).a;
      float rim=texture2D(ink,vec2(.5+.34*(off+.33*body-.34),along)).a;
      float fleck=texture2D(ink,vec2(.5+.56*(off-.23*grain+.39),along)).a;
      float brush=smoothstep(.19,.78,.63*body+.28*fold+.24*grain);
      float breakUp=.39*(fold-.5)+.25*(grain-.5)+.20*abs(off);
      float tail=1.-smoothstep(.34,.99,u+breakUp);
      float cut=smoothstep(.0,.14,u)*(1.-smoothstep(.48,1.,abs(x)));
      float crest=brush*brush*(rim+.59*fleck);
      vec3 c=mix(vec3(.015,.24,.52),vec3(.16,.62,.90),brush)*mass*(.38+.7*brush)
           +vec3(.66,.87,.90)*crest;
      float a=plume.y*fade*cut*tail*(1.-smoothstep(.88,1.,u));
      a*=.70*smoothstep(.29,.63,body+.18*grain);
      gl_FragColor=vec4(min(vec3(.9),c),a);
    }`, 0, 1, order, `
    uniform float time,amp,mode,stroke;
    uniform vec4 opening;
    varying vec2 v;
    varying vec3 plume;
    void main(){
      float i=float(gl_InstanceID);
      float side=mod(i,2.)*2.-1., u=uv.y, axis=uv.x*2.-1.;
      float k=i+17.*stroke;
      vec3 key=fract((k+1.)*vec3(.61803,.38197+.043,.75488)+vec3(.223,.91,.38));
      float root=.22+.106*floor(i*.5)+.137*(key.x-.5);
      float lip=.368*(1.-sqrt(max(0.,1.-.932*root*root)))/.739*amp;
      float depth=min(6.,.45*max(0.,mode-lip));
      float start=lip+depth*(.235+.21*key.y);
      float freeRun=max(0.,mode-start-1.45);
      float lag=max(.018,opening.x+opening.y*side+opening.z*root+.085*(key.z-.5));
      float sweep=smoothstep(lag,lag+.15+.11*key.x,time);
      float open=sweep*smoothstep(.1,3.1,freeRun);
      float reach=min(freeRun,opening.w*(4.5+4.4*key.y))*(.34+.66*sweep);
      float arch=sin(3.14159*u);
      float phase=key.z*6.283+time*(8.+4.*key.x)-6.*u;
      float roll=arch*((.38+.50*key.y)*sin(phase)+.28*sin(phase*1.71));
      float bend=root+(.12+.13*key.x)*u+.066*arch;
      float breadth=.62+.68*key.z;
      float width=breadth*open*(.52+.68*arch)*(1.-.67*u*u)*(.98+.16*sin(phase));
      float x=side*(.5*amp*bend+open*roll+axis*width);
      float h=.05+open*arch*(.43+.35*key.x+.40*sin(phase+axis)+.21*axis);
      float z=start+u*reach;
      v=vec2(axis,u);
      plume=vec3(k*4.72,open*(.59+.37*key.y),key.z);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(x,h,z,1.);
    }`);
  if (fire) {
    geo.instanceCount = 11;
    layer.mesh.material.blending = THREE.NormalBlending;
    layer.mesh.material.premultipliedAlpha = true;
  }
  const opening = new THREE.Vector4(...surges[index]!);
  if (index === 5) opening.w = 1.87;
  layer.mesh.material.uniforms.opening = { value: opening };
  layer.mesh.material.uniforms.stroke = { value: index };
  return layer;
}

// x follows the rear of the energy body, z always falls back, y lifts the middle off the floor.
export function undertow(parent: THREE.Group, ink: THREE.Texture, index: number) {
  const sheets = new THREE.PlaneGeometry(1,1,128,10);
  const paths = new THREE.PlaneGeometry(1,1,6,44);
  const jets = (wind: boolean, order: number) => {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = paths.index;
    geo.attributes = paths.attributes;
    geo.instanceCount = wind ? 14 : 10;
    const part = surgeLayer(geo, wind, index, order);
    part.mesh.material.uniforms.ink = { value: ink };
    parent.add(part.mesh);
    return part;
  };
  const glow = surface(sheets, noise + `
      varying float lane;
      uniform sampler2D ink;
      void main(){
        float u=v.y, x=v.x;
        float tick=time*(1.9+.37*fract(.713*lane));
        float a=flow(vec2(x*2.2+lane*6.,u*3.2-tick));
        float b=n(vec2(x*8.+a*2.+lane,u*7.-tick*2.1));
        float f=smoothstep(.0,.19,u)*(1.-smoothstep(.42,1.,u+.105*(b-.47)));
        float light=(1.-smoothstep(.18,1.,abs(x)))*(.47+.53*a);
        gl_FragColor=vec4(.026,.41,.82,fade*.25*f*light);
      }`, 0, 1, 9, `
      varying vec2 v;
      varying float lane;
      uniform float amp,mode,stroke;
      float arc(float t){return .368*(1.-sqrt(max(0.,1.-.932*t*t)))/.739*amp;}
      void main(){
        float u=uv.y, crossAxis=2.*uv.x-1.;
        lane=stroke*11.;
        float z,x,h;
        x=.46*amp*crossAxis;
        float lip=arc(crossAxis*.92);
        float depth=min(6.,.45*max(0.,mode-lip));
        z=lip+depth-2.6+u*(2.6+min(6.9,max(.0,mode-lip-depth-1.4)));
        h=.03+.28*sin(u*3.14159);
        v=vec2(crossAxis,u);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(x,h,z,1.);
      }`);
  glow.mesh.material.uniforms.ink = { value: ink };
  glow.mesh.material.uniforms.stroke = { value: index };
  parent.add(glow.mesh);
  return { backdropGlow: glow, backdropStrokes: jets(false, 11), backdropShear: jets(true, 14) };
}

/** Blade geometry shared by every sweep of both casts. */
export interface BladeShapes { readonly body: THREE.BufferGeometry; readonly shell: THREE.BufferGeometry }
export const bladeShapes = (): BladeShapes => ({ body: crescent(), shell: crescent(true) });

/** One sweep: its blade, the layers fused behind it, and where the sim launched it. */
export class Wave {
  readonly group = new THREE.Group();
  readonly body: Surface;
  readonly shell: Surface;
  readonly echoes: readonly Surface[];
  readonly strengths = [.45, .25, .12, .065] as const;
  readonly fan: ReturnType<typeof undertow>;
  readonly fire: ReturnType<typeof rimFire>;
  readonly flow: Slipstream;
  readonly tail: Surface;
  /** Set by crescent-launch; a sweep that never launches stays unlit. */
  launched = false;
  cancelled = false;
  hits = 0;
  cracks = 0;
  /** Launch point at hand height. */
  readonly hand = new THREE.Vector3();
  readonly tip = new THREE.Vector3();
  /** How far behind the blade its launch point lies (m). */
  behind = 0;
  readonly giant: boolean;
  /** Flight time (s). */
  readonly end: number;
  readonly angle: number;
  readonly dx: number;
  readonly dz: number;
  readonly t0: number;
  constructor(readonly index: number, shapes: BladeShapes, ink: THREE.Texture, star: THREE.Texture, flame: THREE.Texture) {
    this.giant = index === FAN_DEG.length - 1;
    this.end = this.giant ? 1.42 : 1.19;
    this.angle = FAN_DEG[index]! * Math.PI / 180;
    this.dx = Math.sin(this.angle);
    this.dz = -Math.cos(this.angle);
    this.t0 = (index + 1) * LAUNCH_STEP_S;
    this.body = surface(shapes.body, silverEdge, 0, 5, 12);
    this.body.mesh.material.blending = THREE.NormalBlending;
    this.body.mesh.material.premultipliedAlpha = true;
    this.shell = surface(shapes.shell, bladeFrag, 1, .34, 10);
    this.echoes = this.strengths.map(a => surface(shapes.body, bladeFrag, 2, a, 9));
    this.group.rotation.y = -this.angle;
    this.group.visible = false;
    for (const part of [this.body, this.shell, ...this.echoes]) this.group.add(part.mesh);
    this.fire = rimFire(flame, star, this.group);
    this.fan = undertow(this.group, ink, index);
    this.fan.backdropStrokes.mesh.material.uniforms.atlas = { value: flame };
    this.flow = new Slipstream(this.group, ink);
    this.tail = current(this.group, ink);
  }
  reset(): void {
    this.launched = this.cancelled = this.group.visible = false;
    this.hits = this.cracks = this.behind = 0;
  }
  /** Echoes, wind, fire roots, floor light and hits all read the same chord at age t. */
  widthAt(t: number): number { return this.giant ? giantSpan(t) : span(t); }
  distance(t: number): number { return this.giant ? finalRun(t) : travel(t); }
}

// Blue fire spirals in from afar to the hand: one solid funnel whose rim tightens, thin slivers sliding down the same
// spiral, and one card as the core at the hand.
export function vortexIn(ink: THREE.Texture) {
  const count = 22;
  const geo = new THREE.PlaneGeometry(1, 1, 72, 12);
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ink: { value: ink }, power: { value: 0 }, gain: { value: 0 }, lift: { value: 1 }, unit: { value: 1 } },
    vertexShader: `
      uniform float power,lift,unit;
      varying vec2 v;
      varying vec4 flux; // kind, strength, seed, nearness to the hand
      vec3 path(float r, float a0, float lane) {
        float a=a0-1.28*log(r+.55);
        float y=mix(.10*lane,.12-lift+.42*lane,smoothstep(.15,4.2,r));
        return vec3(cos(a)*r*1.18,y,sin(a)*r*.92);
      }
      void main() {
        v=uv;
        float i=float(gl_InstanceID);
        vec3 key=fract((i+1.)*vec3(.61803,.42497,.75488)+vec3(.223,.91,.38));
        if(i>${count - 2}.5){
          float a=uv.x*6.28318, r=.12+10.6*pow(uv.y,1.45);
          v=vec2(a,r);
          flux=vec4(2.,power,key.x,1.);
          float y=mix(-.12,.1-lift,smoothstep(.2,3.1,r))+.12*sin(a*3.+r*1.4-power*14.)*smoothstep(1.,3.,r)*(1.-smoothstep(5.,9.,r));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*r*1.18,max(y,.08-lift),sin(a)*r*.92,1.);
          return;
        }
        if(i>${count - 3}.5){
          float size=1.+2.3*power*power;
          flux=vec4(1.,power,key.x,1.);
          vec4 c=modelViewMatrix*vec4(0.,.25,-.62,1.);
          c.xy+=(uv-.5)*size*unit; // view space: the root scale does not reach it
          gl_Position=projectionMatrix*c;
          return;
        }
        float roll=fract(sin(i*12.9898+4.1)*43758.5453);
        float cycle=power*(1.35+.5*key.y)+roll;
        float phase=fract(cycle), reach=6.2+3.6*key.z;
        float head=reach*pow(1.-phase,1.55);
        float trail=.7+.85*head+1.1*power;
        float r=.16+head+v.x*trail;
        float a0=6.2832*(i*.381966+.07*key.y);
        vec3 at=path(r,a0,key.y), next=path(r+.06,a0,key.y);
        vec2 dir=normalize(next.xz-at.xz);
        float width=(.11+.055*r)*(.7+.7*key.z)*(.8+.5*power);
        float swell=sin(3.1416*min(1.,v.x*.92+.08));
        float side=(v.y-.5)*width*(.25+.95*swell);
        side+=.10*width*sin(v.x*9.+key.x*31.-phase*17.);
        at.xz+=vec2(-dir.y,dir.x)*side;
        at.y+=.26*side+.07*sin(v.x*7.+key.z*9.+phase*8.);
        float near=1.-smoothstep(.2,4.6,head);
        flux=vec4(0.,smoothstep(0.,.16,phase)*(1.-smoothstep(.93,1.,phase))*smoothstep(0.,.20,power-.22*key.y)*(1.-smoothstep(1.,3.4,head)*smoothstep(.38,.68,power))*.8,key.x*19.+phase*3.,near);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
      }`,
    fragmentShader: noise + `
      uniform sampler2D ink;
      uniform float power,gain;
      varying vec4 flux;
      void main(){
        float seed=flux.z;
        if(flux.x>1.5){
          float a=v.x, r=v.y, L=log(r+.55);
          float p=a+1.28*L, run=L*1.5+power*4.6;
          vec2 ring=vec2(cos(p),sin(p));
          // The grain barely changes along the spiral and runs inward with the squeeze.
          float broad=flow(ring*1.9+vec2(run*.55,-run*.4));
          float strand=flow(ring*5.2+vec2(run*.9,run*.7)+1.6*(broad-.5));
          float fine=flow(ring*13.+vec2(-run*1.5,run*1.9)+2.2*(strand-.5));
          float arm=.5+.5*cos(p*4.+5.5*(broad-.5));
          float rim=mix(10.2,4.3,smoothstep(.12,1.,power))*(.80+.42*broad);
          float reach=1.-smoothstep(.42,1.,(r+2.1*(strand-.5))/rim);
          float fuel=(.50*arm+.95*strand+.42*fine-.80)*reach+.16*reach*power;
          float eye=mix(.16,1.,smoothstep(.9,2.5,r));
          float body=smoothstep(.06,.36,fuel), fringe=smoothstep(-.10,.22,fuel)*reach;
          float deep=clamp(fuel*1.35+.30*(1.-r/rim),0.,1.);
          float hot=smoothstep(.40,.86,deep+.45*(fine-.5))*(.45+.55*power);
          vec3 ice=mix(vec3(.004,.125,.45),vec3(.006,.49,.92),deep);
          ice=mix(ice,vec3(.32,.93,1.02),hot*.85);
          ice+=vec3(.36,.46,.46)*hot*hot*smoothstep(.5,.9,fine);
          float g=gain*eye*smoothstep(0.,.30,power);
          gl_FragColor=vec4((ice*body*(.72+.5*fine)+vec3(.004,.13,.29)*fringe*.75)*g,body*g*.52);
          return;
        }
        if(flux.x>.5){
          // Core: a rolling shell of fire, open inside so the hero still shows.
          vec2 q=v*2.-1.;
          float r=length(q), a=atan(q.y,q.x);
          float spin=a+3.6*power+1.5*log(r+.2);
          float curl=flow(vec2(cos(spin),sin(spin))*1.9+r*2.5-power*5.+seed);
          float shell=exp(-pow((r-.50-.17*(curl-.5))/.17,2.))*smoothstep(.22,.72,curl+.24*power);
          float heart=exp(-r*r*26.)*(.25+.8*power);
          float ray=exp(-abs(q.y)*23.)*pow(max(0.,1.-abs(q.x)),2.6)*smoothstep(.45,1.,power);
          vec3 c=vec3(.006,.40,.80)*shell*.8+vec3(.20,.72,.86)*shell*shell*.6;
          c+=vec3(.42,.95,1.10)*heart+vec3(.36,.92,1.10)*ray*1.1;
          gl_FragColor=vec4(c*flux.y*gain*(1.-smoothstep(.82,1.,r)),0.);
          return;
        }
        float u=v.x, x=v.y-.5;
        float fold=flow(vec2(u*3.6+seed,x*2.4+seed*.7))-.5;
        float tear=flow(vec2(u*10.+seed*2.,x*6.5-seed))-.5;
        float y=x+.22*fold*(.35+u)+.08*tear;
        float strand=texture2D(ink,vec2(.5+.62*y,.30+.42*u)).a;
        float lip=texture2D(ink,vec2(.5+1.75*(y+.07),.36+.34*u)).a;
        float edge=1.-smoothstep(.24,.48,abs(y)+.10*u);
        float tail=smoothstep(0.,.05,u)*(1.-smoothstep(.36,1.,u+.5*tear-.2*fold));
        float fuel=edge*tail*(.62+.9*(fold+.5))-.30*u+.5*tear;
        float body=smoothstep(.10,.52,fuel)*(.45+.55*strand), fringe=smoothstep(-.06,.34,fuel)*tail*edge;
        float hot=smoothstep(.42,.92,lip*.62+fuel*.5+.20*flux.w)*(1.-.62*u);
        vec3 ice=mix(vec3(.004,.14,.46),vec3(.006,.50,.92),clamp(.25+fuel*.9+.35*flux.w,0.,1.));
        ice=mix(ice,vec3(.34,.94,1.04),hot*.86);
        ice+=vec3(.42,.52,.52)*hot*hot*flux.w;
        float g=gain*flux.y*(.62+.48*flux.w);
        gl_FragColor=vec4((ice*body*1.18+vec3(.004,.15,.33)*fringe*.8)*g,body*g*.38);
      }`,
  }), count);
  mesh.material.forceSinglePass = true;
  mesh.renderOrder = 12;
  mesh.visible = mesh.frustumCulled = false;
  return mesh;
}

// Each arc is a stretch of the giant's edge pinned to the field where it passed:
// blade age, both ends on the chord, width of the grain, strength, cooling time.
export const imprints = [
  [.39, -.96, .94, 6.9, 1, 2.56],
  [.335, -.87, -.28, 2.4, .63, 1.62],
  [.43, .13, .85, 3.2, .7, 1.93],
  [.232, -.78, .06, 3.8, .61, 1.82],
  [.285, -.16, .54, 2.8, .38, 1.49],
  [.538, -.85, -.13, 4.3, .65, 2.13],
  [.5, .29, .93, 3.9, .46, 1.92],
] as const;

export function sweepImprint(w: Wave, ink: THREE.Texture, split: THREE.Texture, fork: THREE.Texture) {
  const steps = 100;
  const geo = new THREE.BufferGeometry();
  const pos = [], uv = [], indices = [], stamp = [];
  for (const [j, [at, left, right, depth, strength, life]] of imprints.entries()) {
    const width = w.widthAt(at), reach = .5 + finalRun(at);
    for (let k=0; k<=steps; k++) {
      const u=k/steps, f=left+(right-left)*u;
      const d=reach-width*sag(f);
      const i=pos.length/3;
      for (const side of [0,1]) {
        pos.push(f*width*.5,.074,-d+(side-.5)*depth);
        uv.push(u,side);
        stamp.push(at,strength,life,j);
      }
      if (k<steps) indices.push(i,i+1,i+2,i+2,i+1,i+3);
    }
  }
  geo.setIndex(indices);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute("stamp", new THREE.Float32BufferAttribute(stamp,4));
  const part = surface(geo, noise + `
    uniform sampler2D ink,split,fork;
    varying vec4 mark;
    void main(){
      float age=time-mark.x, j=mark.w;
      if(age<0. || age>mark.z) discard;
      float u=v.x, x=v.y-.5;
      float grain=flow(vec2(15.*u+9.*j,4.*x));
      float wear=flow(vec2(u*49.+j,13.*x));
      float y=x+.13*(grain-.5)+.05*(wear-.5);
      float onset=smoothstep(0.,.09,age-.063*abs(u-.47)-.042*grain);
      float cool=smoothstep(.21,1.,age/mark.z);
      float live=(1.-cool*cool)*(1.-smoothstep(.53,1.1,cool+.59*(.53-grain)+.31*(.5-wear)));
      float taper=smoothstep(0.,.19,u)*(1.-smoothstep(.74,1.,u));
      float gap=smoothstep(.22,.64,grain+.26*wear);
      float mask=onset*taper*live*mix(j<.5?.48:.06,1.,gap)*(1.-smoothstep(.36,.5,abs(x)));
      float p=mix(u,1.-u,mod(j,2.));
      float b=texture2D(split,vec2(.14+.72*p,.5-y+.32*(p-.5))).r;
      float f=texture2D(fork,vec2(.19+.62*u,.5-x)).r;
      float crack=smoothstep(.006,.24,max(b,f*.92));
      float lip=texture2D(ink,vec2(.5+2.7*y,.44)).a;
      float bed=texture2D(ink,vec2(.5+.52*y,.5)).a;
      float edge=texture2D(ink,vec2(.5+1.3*(y-.068),.5)).a;
      float cut=lip*(.17+.83*smoothstep(.2,.72,grain+.25*wear));
      float glint=max(cut,crack)*(.69+.31*wear);
      vec3 cold=vec3(.016,.05,.088);
      vec3 hot=vec3(.016,.23,.49)*bed+vec3(.78,1.28,1.62)*glint;
      vec3 color=mix(cold,hot,(1.-cool)*(.57+.68*grain)*fade);
      float alpha=max(max(glint,.64*edge),bed*.34)*mask*mark.y;
      gl_FragColor=vec4(color,alpha);
    }`, 0, 1, 3, `
    varying vec2 v; varying vec4 mark; attribute vec4 stamp;
    void main(){
      v=uv; mark=stamp;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`);
  part.mesh.material.blending = THREE.NormalBlending;
  Object.assign(part.mesh.material.uniforms, { ink:{value:ink}, split:{value:split}, fork:{value:fork} });
  part.mesh.visible = false;
  return part;
}

// The ground catches blue fire in small clumps after the edge has passed. The grain is the Dragonhold ground-fire
// clip's brightness only; the colour matches the blade's fire. One draw holds all three kinds:
// 0 standing tongue, 1 strip lying along the arc, 2 glow on the floor.
export function groundBlaze(w: Wave, atlas: THREE.Texture) {
  const at: number[] = [], shape: number[] = [], life: number[] = [];
  const seats: { x: number; z: number; age: number; power: number }[] = [];
  const add = (age: number, f: number, power: number, seed: number) => {
    const width = w.widthAt(age), x = f * width * .5;
    const z = -(.5 + finalRun(age) - width * sag(f));
    if (seats.some(c => Math.hypot(c.x-x, c.z-z) < 1.75)) return;
    seats.push({ x, z, age, power });
    const slope = (sag(Math.min(.98,f+.02)) - sag(Math.max(-.98,f-.02))) / .02;
    const turn = -Math.atan(slope) + .34 * (rnd(seed)-.5);
    const burn = (1.5 + 1.35 * rnd(seed+1)) * (.72 + .28 * power);
    const length = (2.1 + 2.5 * rnd(seed+2)) * (.6 + .4 * power);
    const put = (kind: number, px: number, pz: number, a: number, b: number, lag: number, gain: number, k: number) => {
      at.push(px, kind === 2 ? .05 : .085, pz, turn);
      shape.push(a, b, kind, 31 * rnd(k));
      life.push(age + .035 + lag, burn * (.8 + .34 * rnd(k+3)), gain, rnd(k+5) < .5 ? -1 : 1);
    };
    put(2, x, z, length * 2.3, length * 1.6, 0, .85 * power, seed+9);
    put(1, x, z, length, .95 + .55 * rnd(seed+6), .02, power, seed+10);
    // Each clump: one broad flame, lower ones leaning over each other.
    const n = Math.max(1, Math.round(length / 1.35));
    for (let i=0; i<n; i++) {
      const u = n === 1 ? 0 : (i + .5 + .6 * (rnd(seed+i+20)-.5)) / n - .5;
      const main = i === Math.floor(n * rnd(seed+12));
      const dx = u * length * .8, off = .5 * (rnd(seed+i+30)-.5);
      const tall = (main ? 2.5 + 1.15 * rnd(seed+i+40) : 1.2 + 1.1 * rnd(seed+i+40)) * (.5 + .58 * power);
      const wide = tall * (main ? .95 : 1.2 + .35 * rnd(seed+i+50));
      put(0, x + Math.cos(turn)*dx + Math.sin(turn)*off, z - Math.sin(turn)*dx + Math.cos(turn)*off,
        wide, tall, .07 * i * rnd(seed+i), .8 + .2 * power, seed+i+60);
    }
  };
  // Most clumps hug the cuts at uneven sizes and gaps; the rest fall scattered.
  for (const [j,[age,left,right,,gain]] of imprints.entries()) {
    const span = (right-left) * w.widthAt(age) * .5, n = Math.max(2, Math.round(span / 3.5));
    for (let i=0; i<n; i++) {
      const seed = 400 + 71*j + 17*i;
      if (j && rnd(seed+7) < .2) continue;
      const f = left + (right-left) * (i + .5 + .72 * (rnd(seed)-.5)) / n;
      add(age + .012 * (rnd(seed+8)-.5), f, Math.min(1, .45 + .62 * gain * (.5 + .7 * rnd(seed+3))), seed);
    }
  }
  for (let i=0; i<26; i++)
    add(.10 + .50 * rnd(1500+i), 1.8 * (rnd(1540+i)-.5), .22 + .5 * rnd(1580+i) ** 2, 1600 + 19*i);

  const plane = new THREE.PlaneGeometry(1, 1, 5, 9), geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute("position", plane.getAttribute("position"));
  geo.setAttribute("uv", plane.getAttribute("uv"));
  geo.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  geo.setAttribute("shape", new THREE.InstancedBufferAttribute(new Float32Array(shape), 4));
  geo.setAttribute("life", new THREE.InstancedBufferAttribute(new Float32Array(life), 4));
  geo.instanceCount = at.length / 4;
  const part = surface(geo, noise + `
    uniform sampler2D atlas;
    varying vec4 burn; // burn, kind, seed, strength
    float cellAt(vec2 p, float frame) {
      frame=mod(frame,32.);
      vec2 cell=vec2(mod(frame,8.),3.-floor(frame/8.));
      vec2 edge=smoothstep(vec2(0.),vec2(.03),min(p,1.-p));
      vec3 c=texture2D(atlas,(cell+clamp(p,.01,.99))/vec2(8.,4.)).rgb;
      return dot(c,vec3(.36,.52,.12))*edge.x*edge.y;
    }
    // The source clip burns on a slant: turn its axis upright and drop the forked foot.
    float fireAt(vec2 q, float tick) {
      vec2 p=vec2(.80,.235)+vec2(-.755,.656)*q.y*.98+vec2(.656,.755)*(q.x-.5)*.62;
      return mix(cellAt(p,floor(tick)),cellAt(p,floor(tick)+1.),fract(tick));
    }
    void main(){
      float live=burn.x, kind=burn.y, seed=burn.z;
      if(live<=.001) discard;
      vec2 q=v;
      if(kind>1.5){
        float r=length(q*2.-1.);
        float flick=.80+.20*n(vec2(time*9.,seed));
        float g=max(0.,1.-r);
        gl_FragColor=vec4((vec3(.010,.24,.56)*pow(g,1.6)+vec3(.05,.30,.36)*pow(g,5.))*live*flick*burn.w*fade,0.);
        return;
      }
      float stand=kind<.5?1.:0., x=q.x-.5, y=q.y, rise=time*(1.6+stand);
      float curl=flow(vec2(x*3.1+seed,y*1.7-rise*1.25))-.5;
      float tear=flow(vec2(x*8.+seed*1.7,y*3.6-rise*2.7))-.5;
      float tick=time*23.+seed*5.;
      float fuel,deep,heat;
      if(stand>.5){
        // The crown is an ever-changing broken line: many tongues on one root.
        float xs=x+curl*(.05+.42*y)+.06*tear*y;
        float lick=n(vec2(xs*5.6+seed*3.,time*2.1+seed)), thin=n(vec2(xs*12.5+seed*5.,time*3.7));
        float top=(1.-smoothstep(.10,.48,abs(xs)))*(.20+.86*smoothstep(.22,.86,lick)+.26*(thin-.35));
        top=.90*(1.-exp(-1.35*top))/.80*(.30+.70*live);
        top=min(top,.88);
        heat=max(fireAt(vec2(.5+xs*.95,.10+.62*y),tick),.8*fireAt(vec2(.5-xs*.8,.16+.5*y),tick*.81+13.));
        deep=clamp((top-y)/max(top,.12),0.,1.);
        fuel=(top-y)*2.3+.62*(heat-.52)*smoothstep(.0,.35,y)+.42*tear*(.3+y)-.55*(1.-live)*smoothstep(0.,1.,.5+tear);
        fuel=fuel*smoothstep(0.,.07,y)-1.6*smoothstep(.84,.99,y);
      } else {
        float edge=1.-abs(x)*2.2-.5*pow(abs(y*2.-1.),3.);
        heat=fireAt(vec2(.5+x*.9+.15*curl,y),tick);
        deep=clamp(edge,0.,1.)*.8;
        fuel=(edge+.75*(heat-.6)+.7*tear)*smoothstep(0.,.2,y)*smoothstep(0.,.2,1.-y)-.9*(1.-live);
      }
      float body=smoothstep(.02,.34,fuel), fringe=smoothstep(-.16,.16,fuel);
      float grain=smoothstep(.36,.86,heat+.30*tear);
      float core=smoothstep(.34,.92,deep+.34*(heat-.55)+.30*tear)*smoothstep(.10,.62,live);
      // Deep blue tips, bright blue body, blue-white core near the ground like the blade.
      vec3 ice=mix(vec3(.003,.125,.46),vec3(.006,.50,.93),clamp(.22+.62*deep+.42*(grain-.5),0.,1.));
      ice=mix(ice,vec3(.34,.95,1.04),core*(.42+.58*grain));
      ice+=vec3(.52,.62,.60)*core*core*grain*grain;
      float gain=burn.w*fade;
      vec3 light=ice*body*(.70+.46*grain)+vec3(.003,.15,.35)*fringe*(1.-.5*body);
      gl_FragColor=vec4(light*gain,body*gain*(.50+.26*deep));
    }`, 0, 1, 10, `
    attribute vec4 at,shape,life;
    uniform float time,mode,unit;
    varying vec2 v;
    varying vec4 burn;
    void main(){
      v=uv;
      float age=time-life.x, t=age/life.y, kind=shape.z;
      // Flares a little too big, holds, then sinks until it goes out.
      float rise=smoothstep(0.,.13,age);
      float live=age<0.||t>1.?0.:rise*(1.-smoothstep(.40,1.,t));
      float flare=1.+.42*exp(-pow((age-.14)/.12,2.));
      float beat=1.+mode*.10*sin(time*11.+shape.w*3.)+mode*.06*sin(time*19.+shape.w);
      burn=vec4(live,kind,shape.w,life.z);
      vec3 p=vec3(at.x,at.y,at.z), lift=vec3(0.);
      vec2 c=uv-.5;
      if(kind<.5){
        vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 lens=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        vec3 tall=normalize(mix(vec3(0.,1.,0.),lens,.42));
        float h=shape.y*(.34+.66*sqrt(live))*flare*beat;
        float bend=mode*.16*uv.y*uv.y*sin(time*5.3+shape.w*2.);
        // World-space offsets, so a turned or scaled root keeps the flames upright and facing the camera.
        lift=(right*(c.x*life.w*shape.x*(.8+.2*live)+bend*shape.y)+tall*uv.y*h)*unit;
      } else {
        vec2 d=kind>1.5?vec2(c.x*shape.x,c.y*shape.y):vec2((uv.y-.5)*shape.x*life.w,c.x*shape.y);
        d*=.55+.45*rise;
        float co=cos(at.w), si=sin(at.w);
        p.x+=co*d.x+si*d.y; p.z+=-si*d.x+co*d.y;
      }
      if(live<=0.) p=vec3(0.,-50.,0.);
      gl_Position=projectionMatrix*viewMatrix*vec4((modelMatrix*vec4(p,1.)).xyz+lift,1.);
    }`);
  const mat = part.mesh.material;
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  Object.assign(mat.uniforms, { atlas: { value: atlas }, unit: { value: 1 } });
  part.mesh.visible = false;
  return { ...part, seats };
}
