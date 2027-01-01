// Source: games/.wt-ic-lab-fw/src/lab/water-tide-body.ts sha256 f7ad1c6005d1 @24/12/2026
import * as THREE from "three";
import { ease, fade, type Tone } from "./light-skill-kit";

const SHEETS = 22;
// A section through the breaker. The long back climbs from the beach, rolls over,
// doubles back beneath the lip and scoops out a hollow before meeting the floor.
const section = [
  [-7, 0], [-4, .09], [-2, .29], [-.9, .64], [-.15, .9], [.75, 1], [1.74, .98],
  [2.52, .89], [3.12, .65], [2.66, .73], [1.95, .78], [1.22, .68], [.91, .45],
  [1.25, .24], [2.35, .10], [4.8, 0]
] as const;
const profile = /* glsl */ `
uniform sampler2D grain;
uniform float time, span, height, roll, seed, surge;
varying vec3 P;
varying vec4 flow;
void breaker(float u, float s, float h, float depth){
  float x=u*span;
  float m=texture2D(grain,vec2(.073*x+seed,.22*s-time*.075)).r-.5;
  float n=texture2D(grain,vec2(.165*x+.23*s+seed,s*.41-time*.21)).r-.5;
  float b=texture2D(grain,vec2(x*.37+seed,s*.76-time*.26)).b-.5;
  float lip=smoothstep(.25,.52,s)*(1.-smoothstep(.545,.78,s));
  float crest=1.-smoothstep(.51,1.,abs(u+.08*sin(x)*h));
  float tip=smoothstep(.34,.54,s)*(1.-smoothstep(.54,.72,s));
  float curl=roll+.32*m+.16*sin(1.8*x+time*3.);
  float reach=(.23+.77*crest);
  float cut=(1.12*n+.46*b)*lip;
  float a=(1.-u*u)*.56+.42-.15*u+.18*sin(x*.94+time*1.8)+.44*m;
  float y=h*(a+.24*n+.07*b)-tip*(curl*.27+.35*n)+.18*cut;
  float d=depth*(.73+.34*curl)+tip*(1.7*curl+cut*2.)+.98*m+.46*n+.21*b;
  d=d*reach*surge+u*u*3.35+1.27*sin(u*3.9+time*.6)+.55*sin(x*1.34+time);
  P=vec3(x+(n+.45*m)*lip, max(0.,y)*height*reach+.034,-d);
  flow=vec4(u,s,lip,crest);
}`;
const vertex = profile + /* glsl */ `
void main(){
  breaker(position.x,uv.y,position.y,position.z);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
}`;
export const surface = /* glsl */ `
uniform mat4 modelMatrix; uniform sampler2D grain, sea;
uniform float time, seed, opacity, breakUp, energy;
varying vec3 P;
varying vec4 flow;
vec3 wave(vec2 q,float f){
  #ifdef REBOUND
    // Only the broken highlights on the inside of the burst, never its pointed outline.
    vec2 cell=vec2(mod(f,8.),3.-floor(f*.125));
    return texture2D(sea,(cell+.24+.52*q)/vec2(8.,4.)).bbb;
  #else
  return texture2D(sea,(vec2(mod(f,4.),7.-floor(f*.25))+clamp(q,.012,.988))/vec2(4.,8.)).rgb;
  #endif
}
void main(){
  float u=flow.x,s=flow.y,lip=flow.z;
  vec2 q=vec2(u*1.6+seed,s*1.4-time*.34);
  #ifdef REBOUND
    q*=vec2(.35,1.54); q.y-=time*.42;
    q.x+=flow.w+.072*sin(11.*s+flow.w);
  #endif
  vec3 w=texture2D(grain,q*.67+vec2(time*.04,0.)).rgb-.5;
  q+=w.rg*vec2(.081,.055);
  vec4 a=texture2D(grain,q*vec2(2.5,.78)), b=texture2D(grain,q*vec2(6.4,2.2)+vec2(.07*time,-time*.16));
  vec3 c=texture2D(grain,q*vec2(10.,6.)+a.rb*.044).rgb;
  float holes=.45*a.r+.32*b.b+.23*c.r;
  float foamFront=lip+.24*w.r+.24*(b.r-.5)+.15*(c.r-.5);
  float alpha=smoothstep(.0,.17,s+.08*(holes-.55))*smoothstep(0.,.26,P.y)*smoothstep(0.,.08,1.-abs(u))*opacity;
  alpha*=smoothstep(-.05,.09,holes+.14-.95*breakUp-.62*smoothstep(.82,1.15,foamFront));
  if(alpha<.018) discard;
  vec3 N=normalize(cross(dFdx(P),dFdy(P))+vec3(1e-6));
  N=normalize(N+vec3(a.r+b.r-1.,b.b-.5,a.b-.5)*.55+vec3(c.r-.5,c.b-.5,c.g-.5)*.19);
  vec3 V=normalize((cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)-P+vec3(.0001));
  float fres=pow(max(0.,1.-abs(dot(V,N))),3.);
  vec3 R=reflect(-V,N);
  float sky=smoothstep(.18,.25,R.y)*(.22+.78*smoothstep(.27,.95,R.y));
  float line=1.-smoothstep(.016,.075,abs(R.y-.36));
  float glint=pow(max(0.,dot(R,normalize(vec3(-.16,.78,-.60)*mat3(modelMatrix)))),48.);
  float shaft=smoothstep(.39,.84,.42*a.g+.4*b.g+.3*w.r+.27*a.r);
  float shallow=clamp(foamFront*.81+.29*w.r+.18*a.r+.10*b.b,0.,1.);
  vec3 col=mix(vec3(.001,.012,.048),vec3(.0,.105,.29),smoothstep(.14,.65,shallow+shaft*.21));
  col=mix(col,vec3(.01,.78,.74),smoothstep(.44,.96,shallow)*(.75+a.r*.25));
  col+=vec3(.016,.21,.23)*(sky*.65+shaft*.65+fres);
  col+=vec3(.46,.88,1.)*(glint*2.6+line*(.10+.75*a.r)*(.16+.84*b.g));
  float frame=5.+4.9*sin(time*1.9+seed);
  #ifdef REBOUND
    frame=15.+11.*sin(time*1.5+flow.w*3.);
  #endif
  vec2 st=vec2(fract(u*1.96+.6+.06*w.r),.55+(s-.47)*1.15+.06*w.r);
  vec3 froth=mix(wave(st,floor(frame)),wave(st,floor(frame)+1.),fract(frame));
  float wash=smoothstep(.65,.98,foamFront+.33*(holes-.45)+.25*froth.g);
  float white=smoothstep(.48,.79,holes*.7+.36*c.g+.43*froth.g);
  // Leave gaps in the foam and let moving glints cross the dark water.
  wash*=.38+.62*smoothstep(.31,.68,holes+.36*w.b);
  col+=vec3(.33,.85,.81)*smoothstep(.68,.81,a.g*.58+b.g*.28+c.r*.32)*(.35+1.9*line);
  col+=vec3(.0,.18,.05)*smoothstep(.40,.87,shallow);
  #ifdef REBOUND
    vec3 lace=texture2D(grain,vec2(u*1.48+flow.w,s*3.7-time*.89)).rgb;
    float tear=holes+.22*w.g+.42*(lace.b-.5)+.31*(c.g-.5);
    alpha*=smoothstep(-.06,.10,tear-.60*smoothstep(.28,.56,s));
    wash*=smoothstep(.24,.66,tear);
    col*=.68+.26*shaft;
  #endif
  #ifdef REBOUND
  col+=vec3(.045,.57,.66)*wash*(.24+b.r*.7)+vec3(1.,1.42,1.54)*(white*.86+froth.g*.39)*wash;
  #else
  // The lip is lace over dark water, not one bright band: streaks run down it and gaps stay open.
  float lace=smoothstep(.36,.66,.5*texture2D(grain,vec2(u*7.5+w.r*.3,s*1.7-time*.5)).g+.3*c.r+.2*b.b);
  col*=mix(1.,.30+.62*lace,lip);
  col+=vec3(.03,.40,.48)*wash*lace*(.16+b.r*.6)+vec3(.95,1.32,1.42)*(white*.80+froth.g*.42)*wash*lace*lace;
  #endif
  gl_FragColor=vec4(col*energy,alpha*(.85+.15*wash));
}`;

export class Breaker {
  private readonly u;
  private readonly body;
  private readonly warp;
  private readonly spray;
  constructor(parent: THREE.Group, refraction: THREE.Scene, T: Tone, count: number) {
    const shape = new THREE.CatmullRomCurve3(section.map(([x, y]) => new THREE.Vector3(0, y, x)), false, "catmullrom", .45);
    const g = new THREE.PlaneGeometry(2, 1, 224, 72);
    const p = g.getAttribute("position"), uv = g.getAttribute("uv");
    for (let i = 0; i < p.count; i++) {
      const v = shape.getPoint(uv.getY(i));
      p.setXYZ(i, p.getX(i), v.y, v.z);
    }
    const uniforms = this.u = { grain: T.grain, sea: { value: null as THREE.Texture | null }, time: { value: 0 }, seed: { value: 0 }, span: { value: 1 }, height: { value: 1 }, roll: { value: 0 }, surge: { value: 1 }, opacity: { value: 1 }, energy: { value: 1 }, breakUp: { value: 0 } };
    const opts = { uniforms, vertexShader: vertex, side: THREE.DoubleSide, forceSinglePass: true, transparent: true };
    this.body = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...opts, depthWrite: true, fragmentShader: surface }));
    this.body.renderOrder = 6;
    this.warp = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...opts, depthWrite: false, fragmentShader: `
      uniform sampler2D grain; uniform float time,opacity; varying vec4 flow;
      void main(){vec2 v=texture2D(grain,flow.xy*vec2(2.,1.)-vec2(0.,time*.35)).rb-.5;
        gl_FragColor=vec4(v*.026*opacity,0.,opacity*flow.w);}`}));
    // Spray starts on the moving lip. During the hold, both advection and
    // ballistic time stop. A separate draw keeps the arc clear of the back.
    const drops = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    drops.setAttribute("position", quad.getAttribute("position"));
    drops.index = quad.index; drops.instanceCount = count;
    this.spray = new THREE.Mesh(drops, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, vertexShader: profile +/* glsl */`
      varying vec2 q; varying vec4 tint;
      float hsh(float n){return fract(sin(n*41.53+2.1)*1637.49);}
      void main(){
        float i=float(gl_InstanceID), a=hsh(i), b=hsh(i+71.), c=hsh(i+83.);
        float age=fract(time*(1.35+c)+hsh(i+3.));
        breaker(a*1.94-.97,.468,.89,2.52);
        float v=age*(.6+.6*b), w=.26+.74*flow.w;
        vec3 vel=vec3((c-.5)*2.9,(1.+4.2*b)-11.*v,-1.-3.4*c)*w;
        P+=vec3(vel.x,vel.y+5.5*v,vel.z)*v;
        vec4 eye=modelViewMatrix*vec4(P,1.);
        vec2 dir=normalize((modelViewMatrix*vec4(vel,0.)).xy+vec2(.001));
        float size=.009+.056*b*b*b;
        eye.xy+=size*(dir*position.y*(1.1+length(vel)*.31)+vec2(dir.y,-dir.x)*position.x);
        q=position.xy; tint=vec4(mix(vec3(.13,1.1,1.25),vec3(1.65,2.1,2.3),c),sin(age*3.14159)*smoothstep(.04,.6,P.y)*w);
        gl_Position=projectionMatrix*eye;
      }`, fragmentShader:/* glsl */`
        uniform float opacity; varying vec4 tint; varying vec2 q;
        void main(){gl_FragColor=vec4(tint.rgb*(.65+.34*q.x),tint.a*opacity*(1.-smoothstep(.23,1.,dot(q,q))));}
      `}));
    this.spray.frustumCulled = false; this.spray.renderOrder = 10; parent.add(this.spray);
    this.body.frustumCulled = this.warp.frustumCulled = false;
    parent.add(this.body); refraction.add(this.warp);
  }
  set map(t: THREE.Texture) { this.u.sea.value = t }
  /** `at` is the foot of the back; the lip runs 3-4 m ahead of it along the local -z. */
  show(at: THREE.Vector3, angle: number, t: number, seed: number, span: number, height: number, roll: number, surge: number, opacity: number, breakUp: number, energy: number) {
    const u = this.u;
    u.time.value = t; u.seed.value = seed; u.span.value = span; u.height.value = height; u.roll.value = roll;
    u.surge.value = surge; u.opacity.value = opacity; u.breakUp.value = breakUp; u.energy.value = energy;
    this.put(this.body, at, angle); this.put(this.warp, at, angle); this.put(this.spray, at, angle);
  }
  hide() { this.body.visible = this.warp.visible = this.spray.visible = false; }
  private put(m: THREE.Mesh, at: THREE.Vector3, angle: number) {
    m.position.copy(at); m.rotation.y = angle; m.visible = this.u.opacity.value > .001;
  }
}

/** Seconds after the blow: the wall stands, fed from below, until HOLD; every sheet has fallen by HOLD + 1.5. */
export const HOLD = 3.7;
// Where the two seas meet the water has nowhere to go but up. Fluted sheets stand
// along the line of contact and lean out to both sides, the middle ones highest.
// They keep streaming upwards while they stand, then fold and fall one by one.
export class Plumes {
  private readonly u;
  private readonly mesh;
  private readonly spindrift;
  constructor(group: THREE.Group, T: Tone, reduced: boolean) {
    const source = new THREE.PlaneGeometry(2, 1, 54, 38);
    const g = new THREE.InstancedBufferGeometry();
    g.index = source.index; g.setAttribute("position", source.getAttribute("position")); g.setAttribute("uv", source.getAttribute("uv")); g.instanceCount = SHEETS;
    this.u = { grain: T.grain, sea: { value: null as THREE.Texture | null }, time: T.time, age: { value: 0 }, seed: { value: 0 }, opacity: { value: 1 }, breakUp: { value: 0 }, energy: { value: 1.06 } };
    const plume = /* glsl */`
        uniform sampler2D grain;
        uniform float seed, time, age;
        varying vec3 P;
        varying vec4 flow;
        float h(float i){return fract(sin(i*42.36+seed)*1984.57);}
        void plume(float i, float u, float s, float elapsed, float clock){
          float d=h(i), m=h(i+9.), k=h(i+4.), side=mod(i,2.)<.5?1.:-1.;
          float lane=(mod(i*7.,${SHEETS}.)+.5)/${SHEETS / 2}.-1., mid=i<8.?1.:0., open=1.-.45*lane*lane;
          float w=lane*.85+(k-.5)*1.25, a=side>0.?w:3.14159-w;
          a+=(.12+.30*k)*s*s*side;
          float t=max(0.,elapsed-(1.-mid)*(.03+.13*m)-.10*abs(lane));
          float rise=1.-pow(1.-min(1.,t*2.9),3.);
          float fall=smoothstep(0.,1.,(elapsed-${HOLD.toFixed(2)}-.55*m)/.95);
          // One tall leap at the blow, then a breathing height as new water comes up.
          float swell=1.+.24*exp(-pow((t-.42)/.26,2.))+.13*sin(elapsed*3.3+i*1.9)*smoothstep(.5,1.,t)-.05*min(t,4.);
          float n=texture2D(grain,vec2(.27*u+i*.42,s*.36-clock*.30)).r-.5;
          float b=texture2D(grain,vec2(u*.81+i,s*.64-clock*.62)).r-.5;
          float lip=smoothstep(.58,1.,s);
          float chop=texture2D(grain,vec2(u*1.36+i*.45,s*1.43-clock*.58)).b-.5;
          float r=.2+1.3*d*(1.-mid)+rise*mix(1.4+2.9*m,.4+1.0*m,mid)*(s*s+.38*lip)+1.36*n+.69*b+.75*u*u+lip*chop*1.9+fall*s*3.2;
          float width=(1.5+1.9*k)*(.72+s*.42)*(.5+.5*rise);
          float y=mix(5.0+3.4*k,8.4+2.9*k,mid)*open*rise*swell*(1.-fall)*
            (s-.20*lip*smoothstep(.3,1.1,t))*(.93+.59*n+.31*b-.32*u*u);
          y+=rise*(1.-fall)*lip*(1.05*sin(u*5.+i+clock*4.)+2.1*chop);
          y+=mix(1.3,2.6,mid)*open*rise*(1.-fall);   // they break out of the crest of the standing body
          vec2 p=vec2(0.,lane*7.+.7)+vec2(cos(a),sin(a))*r+vec2(-sin(a),cos(a))*width*u;
          P=vec3(p.x,y,p.y);
          flow=vec4(u,.06+s*.45,smoothstep(.47,1.,s)+.38*n+.40*b,i*.381);
        }`;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, defines: { REBOUND: 1 }, transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, fragmentShader: surface,
      vertexShader:plume + /* glsl */`
        void main(){
          plume(float(gl_InstanceID),position.x,uv.y,age,time);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
        }`}));
    // Sample the fluted lip at the time of detachment. Spray keeps its
    // velocity when the sheet folds back and falls out beneath it.
    const drops = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    drops.setAttribute("position", quad.getAttribute("position"));
    drops.index = quad.index; drops.instanceCount = reduced ? 950 : 3400;
    this.spindrift = new THREE.Mesh(drops, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: plume + /* glsl */`
        varying vec2 uvDrop;
        varying float light;
        void main(){
          float j=float(gl_InstanceID), i=mod(j,${SHEETS}.), k=h(j+33.), b=h(j+13.);
          // Every drop comes round again for as long as the wall stands.
          float turn=.66+.42*h(j+17.), off=.14+turn*h(j+51.), lap=floor((age-off)/turn), birth=off+lap*turn, dt=age-birth;
          k=fract(k+lap*.37); b=fract(b+lap*.61);
          if(dt<0. || birth>${(HOLD + .5).toFixed(2)}){gl_Position=vec4(2.,2.,2.,1.);return;}
          plume(i,k*1.96-.98,.83+.17*b,birth,time-dt);
          vec2 side=normalize(P.xz+vec2(.001));
          vec2 drift=side*(1.9+5.4*b)+vec2(side.y,-side.x)*(k-.5)*3.;
          vec3 velocity=vec3(drift.x,1.6+5.2*k,drift.y);
          P+=velocity*dt; P.y-=10.4*dt*dt; velocity.y-=20.8*dt;
          vec4 eye=modelViewMatrix*vec4(P,1.);
          vec2 dir=normalize((modelViewMatrix*vec4(velocity,0.)).xy+vec2(.001));
          eye.xy+=(dir*position.y*1.85+vec2(dir.y,-dir.x)*position.x)*(.014+.062*b*b*b);
          uvDrop=position.xy;
          light=smoothstep(.0,.055,dt)*(1.-smoothstep(.35*turn,turn,dt))*smoothstep(.02,.53,P.y);
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 uvDrop;
        varying float light;
        void main(){
          float a=1.-smoothstep(.2,1.,dot(uvDrop,uvDrop));
          gl_FragColor=vec4(vec3(.85,1.56,1.68)*(.8+.38*uvDrop.x),a*light);
        }`
    }));
    this.spindrift.renderOrder = 11; this.spindrift.frustumCulled = false; group.add(this.spindrift);
    this.mesh.renderOrder = 7; this.mesh.frustumCulled = false; group.add(this.mesh);
  }
  set map(t: THREE.Texture) { this.u.sea.value = t }
  show(at: THREE.Vector3, age: number, seed: number) {
    this.mesh.visible = age > 0 && age < HOLD + 1.55;
    this.mesh.position.copy(at);
    this.spindrift.visible = age > .14 && age < HOLD + 1.6;
    this.spindrift.position.copy(at);
    this.u.age.value = age; this.u.seed.value = seed * .15;
    this.u.breakUp.value = .10 * ease(age / 1.2) + .9 * ease((age - HOLD) / 1.45);
    this.u.opacity.value = ease(age / .06) * fade(age, HOLD + .7, .85);
    this.u.energy.value = 1.22 + .55 * fade(age, .05, .7) + .10 * Math.sin(age * 2.3);
  }
}
