// Source: captures/tu-tien/kunpeng-water/r3-steady-src/kunpeng-tide.ts sha256 60afb49f6dbd @24/12/2026
/** The water of the Kunpeng (owner, 23/12/2026: "kết hợp thêm dạng nước đang có để thần thú nhìn đẹp hơn và sống động hơn"): a whirlpool with depth,
 * hollow crowns, a wave that rolls out all round and the streams that run off wings and tail. Same water as the two seas (water-tide-body.ts). */
import * as THREE from "three";
import { ease, fade, type Tone } from "./light-skill-kit";
import { surface } from "./water-tide-body";

type Map1 = { value: THREE.Texture | null };
const V3 = THREE.Vector3;

/** A bowl of turning water: the rim stands up, the inside is a real shaft (the eye is followed down into it), and the animals circle in it. */
export class Whirl {
  readonly u;
  readonly mesh;
  constructor(parent: THREE.Object3D, T: Tone, vortex: Map1, deep: Map1) {
    const g = new THREE.BufferGeometry(), A = 120, B = 40, v: number[] = [], index: number[] = [];
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) {
      v.push(a / A, b / B, 0);
      if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + A + 1, i + 1, i + 1, i + A + 1, i + A + 2); }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    this.u = { grain: T.grain, time: T.time, vortex, deep, radius: { value: 6 }, lift: { value: 0 }, gain: { value: 0 }, pulse: { value: 0 }, fish: { value: 0 }, turn: { value: 1 }, tear: { value: 0 }, over: { value: 1 }, born: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: /* glsl */`
        uniform sampler2D grain; uniform float time,radius,lift,pulse,turn,over; varying vec2 v; varying vec3 P; varying float rim; varying vec4 clip;
        void main(){
          float a=position.x*6.28318, r=position.y; vec2 d=vec2(cos(a),sin(a)); v=d*r;
          float th=a*turn+3.4*r-time*2.1; vec2 e=vec2(cos(th),sin(th));
          float n=texture2D(grain,e*.21+vec2(.3,time*.05)).r-.5, m=texture2D(grain,e*.55+vec2(r,time*.11)).b-.5;
          float at=.74+.10*n; rim=exp(-pow((r-at)/(r<at?.20:.12),2.));
          float y=lift*(rim*(1.+1.0*n+.6*m+.24*sin(3.*th)+.35*pulse)+.05*(1.-r))*(1.-smoothstep(.90,1.,r));
          P=vec3(d.x*r*radius,.03+max(0.,y),d.y*r*radius);
          vec4 eye=modelViewMatrix*vec4(P,1.); gl_Position=clip=projectionMatrix*eye;
          // What stands on the floor inside the shaft (a bush, a foe) is under water: the middle is drawn a few metres nearer.
          eye.z+=3.4*over*(1.-smoothstep(.50,.70,r)); vec4 near=projectionMatrix*eye; gl_Position.z=near.z/near.w*gl_Position.w;
        }`,
      fragmentShader: /* glsl */`
        uniform mat4 modelMatrix; uniform sampler2D grain,vortex,deep; uniform float time,gain,pulse,fish,turn,tear,radius,born; varying vec2 v; varying vec3 P; varying float rim; varying vec4 clip;
        vec3 cell(vec2 q,float f){ vec2 c=vec2(mod(f,8.),7.-floor(f*.125)); return texture2D(vortex,(c+clamp(q,.008,.992))*.125).rgb; }
        float shaft(vec2 p){ float k=clamp(1.-length(p)/.62,0.,1.); return 1.15*k*(1.35-.35*k); }
        void main(){
          vec3 V=normalize(cameraPosition-(modelMatrix*vec4(P,1.)).xyz);
          // Down the shaft along the line of sight, in ten steps.
          vec2 way=-V.xz/max(.25,V.y), p=v; float down=0.;
          for(int i=0;i<10;i++){ if(down>=shaft(p))break; down+=.105; p=v+way*down; }
          down=min(down,shaft(p)+.05);
          float r=length(p), a=atan(p.y,p.x+1e-5)*turn, spin=a+2.3*log(r+.10)-time*2.1-(time-born)*.30*down;
          vec3 q=texture2D(grain,p*.9+time*.05).rgb-.5;
          vec3 n1=texture2D(grain,vec2(spin*.47746+.10*q.r,r*1.05+time*.30)).rgb, n2=texture2D(grain,vec2(spin*1.11408+.12*q.b,r*2.7+time*.56)).rgb;
          float edge=1.-smoothstep(.80,.99,length(v)+.22*q.r+.16*(n1.b-.5)), holes=.6*n1.r+.4*n2.b;
          float alpha=edge*gain*smoothstep(-.05,.10,holes+.12-1.1*tear); if(alpha<.01)discard;
          vec3 N=normalize(cross(dFdy(P),dFdx(P))+vec3(1e-6)); if(N.y<0.)N=-N;
          vec2 out2=p/max(r,.03); float in_=smoothstep(.0,.25,down);
          N=normalize(mix(N,normalize(vec3(-out2.x,.62,-out2.y)),in_)+vec3(n1.r+n2.r-1.,0.,n1.b+n2.b-1.)*.85);
          vec3 R=reflect(-V,N); float lit=clamp(.5+.6*dot(N,normalize(vec3(-.45,.62,-.55))),0.,1.);
          float glint=pow(max(0.,dot(R,normalize(vec3(-.16,.78,-.60)))),46.), fres=pow(1.-max(0.,dot(N,V)),3.);
          // Few thick arms wind down into the dark; between them the water is nearly black.
          float arm=.5+.5*sin(spin*4.+2.6*(n1.g-.5)), arm2=.5+.5*sin(spin*7.+3.*(n2.g-.5)+1.7), band=smoothstep(.45,.95,arm*.62+arm2*.22+.30*n1.r);
          float dark=smoothstep(.02,.95,down);
          vec3 col=mix(vec3(.0,.050,.150),vec3(.0,.003,.014),dark)*(.35+1.1*lit);
          col+=vec3(.0,.24,.34)*band*(.25+.9*lit)*(1.-.80*dark)+vec3(.02,.20,.24)*fres*(1.-dark);
          col+=vec3(.01,.46,.48)*smoothstep(.45,.95,rim)*band*(.2+.7*n1.g);
          float f=mod(time*24.,48.), th=a-time*.8; vec2 d=vec2(cos(th),sin(th)*turn);
          vec3 foam=mix(cell(.5+d*r*.56,floor(f)),cell(.5+d*r*.56,mod(floor(f)+1.,48.)),fract(f));
          float torn=smoothstep(.50,.70,n2.g*.5+n2.r*.5+.12*pulse), crest=smoothstep(.62,1.,rim)*smoothstep(.46,.66,.5*n2.g+.5*n1.b);
          col+=vec3(.46,1.18,1.32)*(band*torn*(.75-.50*dark)*(.35+.65*foam.g)+crest*(.85+.8*pulse));
          col+=vec3(.70,1.35,1.55)*glint*2.4*(1.-.7*dark);
          if(fish>.004){
            vec2 uv=clip.xy/clip.w*.5+.5+(vec2(n1.r+n2.r,n1.b+n2.b)-1.)*.0045; vec4 s=texture2D(deep,uv), soft=.5*(texture2D(deep,uv+vec2(.003,.005))+texture2D(deep,uv-vec2(.003,.005)));
            float under=fish*(1.-.75*smoothstep(.60,.76,length(v)));
            col*=1.-.55*under*min(1.,soft.a); col+=min(vec3(2.),s.rgb*.92+soft.rgb*.22)*vec3(.62,.92,1.22)*under*(.72+.50*n2.g);
          }
          gl_FragColor=vec4(col,alpha*(.92+.08*rim));
        }`,
    }));
    this.mesh.renderOrder = -6; this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, radius: number, lift: number, gain: number, pulse: number, fish: number, turn: number, tear: number) {
    const u = this.u;
    this.mesh.visible = gain > .003; this.mesh.position.copy(at);
    u.radius.value = radius; u.lift.value = lift; u.gain.value = gain; u.pulse.value = pulse; u.fish.value = fish; u.turn.value = turn; u.tear.value = tear; u.over.value = tear > 0 ? 0 : 1;
  }
}

// The same water in standing sheets: the noise is as long as it is wide, so the lip tears into lace and drops, not into blades.
const sheetWater = surface.replace("q*=vec2(.35,1.54);", "q*=vec2(.50,2.9);").replace("vec2(u*1.48+flow.w,s*3.7-time*.89)", "vec2(u*1.15+flow.w,s*8.5-time*1.3)").replace(".42*(lace.b-.5)", ".80*(lace.b-.5)").replace("(white*.86+froth.g*.39)*wash;", "(white*.58+froth.g*.20)*wash;").replace("vec4(col*energy,", "vec4(col*energy*mix(.44,1.16,smoothstep(.10,.80,lip+.22*(shaft-.4))),");
/** A hollow crown: sheets in two rings, the inner one a tall tube, the outer one torn outwards. Fed for `hold` seconds, then it falls sheet by sheet. */
export class Crown {
  private readonly u;
  private readonly mesh;
  private readonly spray;
  constructor(parent: THREE.Object3D, T: Tone, sea: THREE.Texture, drops: number) {
    const N = 20, source = new THREE.PlaneGeometry(2, 1, 40, 34), g = new THREE.InstancedBufferGeometry();
    g.index = source.index; g.setAttribute("position", source.getAttribute("position")); g.setAttribute("uv", source.getAttribute("uv")); g.instanceCount = N;
    this.u = { grain: T.grain, sea: { value: sea }, time: T.time, age: { value: 0 }, seed: { value: 0 }, core: { value: 3 }, tall: { value: 8 }, hold: { value: 2 }, opacity: { value: 1 }, breakUp: { value: 0 }, energy: { value: 1.2 } };
    const plume = /* glsl */`
      uniform sampler2D grain; uniform float seed,time,age,core,tall,hold; varying vec3 P; varying vec4 flow;
      float h(float i){return fract(sin(i*42.36+seed)*1984.57);}
      void plume(float i,float u,float s,float elapsed,float clock){
        float d=h(i),m=h(i+9.),k=h(i+4.), inner=i<9.?1.:0.;
        float a=inner>.5?(i+.4*(d-.5))*.698132:(i-9.+.6*(d-.5))*.571199+.3;
        a+=.34*s*s+.10*sin(clock*1.7+i);
        float t=max(0.,elapsed-(1.-inner)*(.03+.12*m)), rise=1.-pow(1.-min(1.,t*3.1),3.), fall=smoothstep(0.,1.,(elapsed-hold-.45*m*min(1.,hold))/.85);
        float swell=1.+.30*exp(-pow((t-.36)/.24,2.))+.12*sin(elapsed*3.6+i*1.9)*smoothstep(.5,1.,t);
        float n=texture2D(grain,vec2(.27*u+i*.42,s*.36-clock*.34)).r-.5, b=texture2D(grain,vec2(u*.81+i,s*.64-clock*.66)).r-.5;
        float lip=smoothstep(.58,1.,s), chop=texture2D(grain,vec2(u*1.36+i*.45,s*1.43-clock*.6)).b-.5, w=core/3.;
        float r=core*mix(1.12+.25*d,.72+.16*d,inner)*(.55+.45*rise)+rise*w*mix(1.5+1.7*m,.25+.8*m,inner)*(s*s+.34*lip)+w*(1.0*n+.6*b+.5*u*u+lip*chop*1.7)+fall*s*1.5;
        float width=core*mix(.55+.35*k,.46+.16*k,inner)*(.8+s*.42);
        float y=tall*mix(.42+.30*k,.86+.24*k,inner)*rise*swell*(1.-fall)*(s-.20*lip*smoothstep(.3,1.1,t))*(.95+.5*n+.3*b-.28*u*u);
        y+=rise*(1.-fall)*lip*w*(.9*sin(u*5.+i+clock*4.)+2.*chop);
        vec2 p=vec2(cos(a),sin(a))*r+vec2(-sin(a),cos(a))*width*u;
        P=vec3(p.x,max(0.,y),p.y); flow=vec4(u,.06+s*.45,smoothstep(.60,1.10,s)+.38*n+.40*b,i*.381);
      }`;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, defines: { REBOUND: 1 }, transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, fragmentShader: sheetWater,
      vertexShader: plume + `void main(){plume(float(gl_InstanceID),position.x,uv.y,age,time);gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);}` }));
    const q = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    q.setAttribute("position", quad.getAttribute("position")); q.index = quad.index; q.instanceCount = drops;
    this.spray = new THREE.Mesh(q, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: plume + /* glsl */`
        varying vec2 uvDrop; varying float light;
        void main(){
          float j=float(gl_InstanceID),i=mod(j,${N}.),k=h(j+33.),b=h(j+13.), turn=.60+.42*h(j+17.),off=.12+turn*h(j+51.),lap=floor((age-off)/turn),birth=off+lap*turn,dt=age-birth;
          k=fract(k+lap*.37); b=fract(b+lap*.61);
          if(dt<0.||birth>hold+.45){gl_Position=vec4(2.,2.,2.,1.);return;}
          plume(i,k*1.96-.98,.80+.2*b,birth,time-dt); vec2 side=normalize(P.xz+vec2(.001));
          vec2 drift=side*(1.6+5.*b)*sqrt(core/3.)+vec2(side.y,-side.x)*(k-.5)*3.; vec3 vel=vec3(drift.x,1.6+5.2*k,drift.y);
          P+=vel*dt; P.y-=10.4*dt*dt; vel.y-=20.8*dt; vec4 eye=modelViewMatrix*vec4(P,1.); vec2 dir=normalize((modelViewMatrix*vec4(vel,0.)).xy+vec2(.001));
          eye.xy+=(dir*position.y*1.85+vec2(dir.y,-dir.x)*position.x)*(.011+.092*b*b*b*b); uvDrop=position.xy;
          light=smoothstep(.0,.055,dt)*(1.-smoothstep(.35*turn,turn,dt))*smoothstep(.02,.53,P.y); gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader: `varying vec2 uvDrop; varying float light; void main(){float a=1.-smoothstep(.2,1.,dot(uvDrop,uvDrop));gl_FragColor=vec4(vec3(.85,1.56,1.68)*(.8+.38*uvDrop.x),a*light);}` }));
    this.mesh.renderOrder = -2; this.spray.renderOrder = -1;
    this.mesh.frustumCulled = this.spray.frustumCulled = false; parent.add(this.mesh, this.spray);
  }
  show(at: THREE.Vector3, age: number, seed: number, core: number, tall: number, hold: number) {
    const u = this.u, on = age > 0 && age < hold + 1.4;
    this.mesh.visible = on; this.spray.visible = on && age > .12; if (!on) return;
    this.mesh.position.copy(at); this.spray.position.copy(at);
    u.age.value = age; u.seed.value = seed; u.core.value = core; u.tall.value = tall; u.hold.value = hold;
    u.breakUp.value = .10 * ease(age / .9) + .9 * ease((age - hold) / 1.25); u.opacity.value = ease(age / .05) * fade(age, hold + .55, .8);
    u.energy.value = 1.2 + .6 * fade(age, .04, .6) + .10 * Math.sin(age * 2.7);
  }
}

// The ring is seen from above and in front: dark in the face, foam on the lip, no band of jade.
const ringWater = surface.replace("*smoothstep(0.,.08,1.-abs(u))", "").replace("vec3(.01,.78,.74)", "vec3(.0,.27,.40)").replace("vec3(.0,.18,.05)", "vec3(.0,.05,.06)").replace("vec3(.33,.85,.81)*smoothstep", "vec3(.10,.34,.40)*smoothstep");
/** The breaker's own section, bent into a ring that rolls outwards. */
export class Roller {
  private readonly u;
  private readonly mesh;
  constructor(parent: THREE.Object3D, T: Tone, sea: THREE.Texture) {
    const section = [[-5, 0], [-3, .10], [-1.5, .33], [-.7, .64], [-.1, .9], [.6, 1], [1.2, .97], [1.6, .86], [1.85, .70], [1.86, .55], [1.76, .42], [1.70, .30], [1.78, .18], [2.2, .07], [3.2, 0]] as const;
    const curve = new THREE.CatmullRomCurve3(section.map(([x, y]) => new V3(0, y, x)), false, "catmullrom", .45), g = new THREE.PlaneGeometry(2, 1, 220, 44), p = g.getAttribute("position"), uv = g.getAttribute("uv"), q = new V3();
    for (let i = 0; i < p.count; i++) { curve.getPoint(uv.getY(i), q); p.setXYZ(i, p.getX(i), q.y, q.z); }
    this.u = { grain: T.grain, sea: { value: sea }, time: { value: 0 }, seed: { value: 0 }, radius: { value: 1 }, height: { value: 1 }, depth: { value: 1 }, opacity: { value: 1 }, energy: { value: 1 }, breakUp: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, fragmentShader: ringWater,
      vertexShader: /* glsl */`
        uniform sampler2D grain; uniform float time,seed,radius,height,depth; varying vec3 P; varying vec4 flow;
        void main(){
          float s=uv.y,a=position.x*3.14159; vec2 c=vec2(sin(a),cos(a));
          vec2 w=c*(1.5+radius); float m=texture2D(grain,w*.030+vec2(seed,.08*s-time*.075)).r-.5, n=texture2D(grain,w*.062+vec2(.16*s+seed,s*.30-time*.21)).r-.5, b=texture2D(grain,w*.125+vec2(seed,s*.55-time*.26)).b-.5;
          float lip=smoothstep(.25,.52,s)*(1.-smoothstep(.545,.78,s)), tip=smoothstep(.34,.54,s)*(1.-smoothstep(.54,.72,s));
          float cut=(1.12*n+.46*b)*lip, tall=max(.22,.74+.16*sin(a*3.+seed*5.)+.10*sin(a*5.-time*1.3)+1.9*m);
          float y=position.y*(tall+.24*n)-tip*(.12+.3*n)+.18*cut, d=position.z*(.8+.5*m)+tip*(.45+cut*2.0)+2.4*m+1.0*n+.5*sin(a*4.+seed*3.);
          float r=max(.05,radius+d*depth); P=vec3(c.x*r,max(0.,y)*height+.034,c.y*r); flow=vec4(abs(position.x)*(.8+.095*radius)+.25*m,s,lip*(.75+.9*n),1.);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
        }` }));
    this.mesh.renderOrder = -3; this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, t: number, seed: number, radius: number, height: number, depth: number, opacity: number, breakUp: number, energy: number) {
    const u = this.u; this.mesh.visible = opacity > .003; this.mesh.position.copy(at);
    u.time.value = t; u.seed.value = seed; u.radius.value = radius; u.height.value = height; u.depth.value = depth; u.opacity.value = opacity; u.breakUp.value = breakUp; u.energy.value = energy;
  }
}

/** Water running off a moving point: a dark body with a jade rim that tears into strings and drops. All strips in one draw, plus one in the bent-air scene. */
export class Streams {
  readonly mesh; readonly warp;
  private readonly pos; private readonly k;
  constructor(parent: THREE.Object3D, warpParent: THREE.Object3D, T: Tone, readonly strips: number, readonly steps: number) {
    const g = new THREE.BufferGeometry(), n = strips * steps * 2, index: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.k = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < strips; i++) for (let j = 1; j < steps; j++) { const v = (i * steps + j) * 2; index.push(v - 2, v - 1, v, v, v - 1, v + 1); }
    g.setAttribute("position", this.pos); g.setAttribute("aK", this.k); g.setIndex(index);
    const vertexShader = "attribute vec4 aK; varying vec4 vK; void main(){vK=aK;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", uniforms = { grain: T.grain, time: T.time };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fragmentShader: /* glsl */`
      uniform sampler2D grain; uniform float time; varying vec4 vK; // along, across, gain, seed
      void main(){
        float u=vK.x,v=vK.y+.55*(texture2D(grain,vec2(u*.9+vK.w,time*.25+vK.w)).r-.5)*u;
        vec3 a=texture2D(grain,vec2(u*1.5-time*.9+vK.w,v*.22+vK.w)).rgb, b=texture2D(grain,vec2(u*4.2-time*1.9+vK.w*3.,v*.55)).rgb, c=texture2D(grain,vec2(u*9.-time*2.6,v*1.3+vK.w)).rgb;
        float body=1.-v*v, holes=.46*a.r+.32*b.g+.22*c.b, keep=smoothstep(-.02,.09,holes+.30*body*(1.-u)-(.16+.66*u)); if(body<=0.)discard;
        float alpha=keep*smoothstep(0.,.35,body)*smoothstep(0.,.09,u)*(1.-smoothstep(.75,1.,u))*vK.z; if(alpha<.01)discard;
        float rim=smoothstep(.30,.72,abs(v))*(1.-smoothstep(.72,1.,abs(v)))*smoothstep(.36,.62,b.r*.6+c.g*.4)*1.5, tornEdge=1.-smoothstep(.0,.16,holes+.30*body*(1.-u)-(.16+.66*u)), net=smoothstep(.54,.70,.55*a.g+.45*b.b), glint=smoothstep(.72,.80,.5*b.r+.5*c.g);
        vec3 col=mix(vec3(.0,.020,.085),vec3(.0,.17,.36),a.g)+vec3(.02,.58,.62)*(rim*(.35+.7*b.g)+.6*net)+vec3(.55,1.25,1.42)*(tornEdge*.62+glint*1.7+rim*net*.8);
        gl_FragColor=vec4(col,alpha*(.62+.38*max(rim,net)));
      }` }));
    this.warp = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fragmentShader: /* glsl */`
      uniform sampler2D grain; uniform float time; varying vec4 vK;
      void main(){ vec2 w=texture2D(grain,vec2(vK.x*1.2-time*.8+vK.w,vK.y*.3)).rb-.5; float a=(1.-vK.y*vK.y)*smoothstep(0.,.1,vK.x)*(1.-vK.x)*min(1.,vK.z); gl_FragColor=vec4(w*.030*a,0.,a); }` }));
    this.mesh.frustumCulled = this.warp.frustumCulled = false; this.mesh.renderOrder = 5; parent.add(this.mesh); warpParent.add(this.warp);
  }
  /** Point j of strip i, with its half width as a vector. */
  put(i: number, j: number, x: number, y: number, z: number, wx: number, wy: number, gain: number, seed: number, wz = 0) {
    const v = (i * this.steps + j) * 2, u = j / (this.steps - 1);
    this.pos.setXYZ(v, x + wx, y + wy, z + wz); this.pos.setXYZ(v + 1, x - wx, y - wy, z - wz); this.k.setXYZW(v, u, 1, gain, seed); this.k.setXYZW(v + 1, u, -1, gain, seed);
  }
  show(on: boolean) { this.mesh.visible = this.warp.visible = on; if (on) this.pos.needsUpdate = this.k.needsUpdate = true; }
}
