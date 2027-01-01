// Source: captures/tu-tien/kunpeng-water/r3-steady-src/kunpeng-deep.ts sha256 ff1adf830d2a @24/12/2026
/** What is under the water (owner, 23/12/2026): the real animals drawn once into a small picture, which the whirlpool and the flooded court bend and
 * sink into their own colour; and the court's own water: one thin unbroken film ("vẫn có 1 lớp nước nhẹ hiển thị ra"), with foam that drains in patches. */
import * as THREE from "three";
import { ease, fade, type Tone } from "./light-skill-kit";

type Map1 = { value: THREE.Texture | null };

/** The animals alone, seen by the play camera, in a small target. Used only while none of them flies in the open. */
export class Deep {
  readonly map: Map1;
  private readonly rt = new THREE.WebGLRenderTarget(960, 540, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false });
  private readonly old = new THREE.Color();
  constructor() { this.map = { value: this.rt.texture }; }
  dispose() { this.rt.dispose(); }
  draw(r: THREE.WebGLRenderer, school: THREE.Object3D, camera: THREE.Camera) {
    const target = r.getRenderTarget(), auto = r.autoClear, alpha = r.getClearAlpha(); r.getClearColor(this.old);
    r.setRenderTarget(this.rt); r.autoClear = true; r.setClearColor(0, 0);
    r.render(school as THREE.Scene, camera);
    r.setClearColor(this.old, alpha); r.autoClear = auto; r.setRenderTarget(target);
  }
}

/** The court's water. It runs out of the pool when they leap, carries the light and rings under the flight, whirls after the dive and lies still at the end. */
export class Shallows {
  readonly birds = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 0));
  private readonly u;
  private readonly mesh;
  constructor(parent: THREE.Object3D, T: Tone, vortex: Map1, ribbon: Map1, deep: Map1) {
    this.u = {
      grain: T.grain, time: T.time, vortex, ribbon, deep, birds: { value: this.birds }, halfSize: { value: new THREE.Vector2(20.5, 15.5) }, from: { value: new THREE.Vector2() }, blow: { value: new THREE.Vector2() },
      reach: { value: 0 }, film: { value: 0 }, foam: { value: 0 }, ebb: { value: 0 }, turn: { value: 0 }, fish: { value: 0 }, ring: { value: 0 }, push: { value: 0 }, mirror: { value: 0 }, rain: { value: 0 },
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 120, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        uniform float time,turn,ring,push; uniform vec2 halfSize,blow; uniform sampler2D grain; varying vec2 v,W; varying vec4 clip;
        void main(){
          v=position.xz; vec4 w=modelMatrix*vec4(v.x*halfSize.x,0.,v.y*halfSize.y,1.); W=w.xz;
          float n=texture2D(grain,W*.045+time*.05).r-.5, m=texture2D(grain,W*.11-time*.08).b-.5, r=length(W-blow);
          float y=.10+.16*n+.10*m+turn*.10*(1.+sin(r*1.5-time*7.+n*5.))+push*.55*exp(-pow((r-ring)/1.5,2.));
          w.y+=max(.03,y*(1.-smoothstep(.72,.98,max(abs(v.x),abs(v.y)))));
          gl_Position=clip=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: /* glsl */`
        uniform float time,reach,film,foam,ebb,turn,fish,ring,push,mirror,rain; uniform vec2 from,blow; uniform vec4 birds[3]; uniform sampler2D grain,vortex,ribbon,deep; varying vec2 v,W; varying vec4 clip;
        vec3 cell(sampler2D atlas,vec2 q,float f){ return texture2D(atlas,(vec2(mod(f,8.),7.-floor(f*.125))+clamp(q,.008,.992))*.125).rgb; }
        vec3 play(sampler2D atlas,vec2 q,float f){ return mix(cell(atlas,q,floor(f)),cell(atlas,q,mod(floor(f)+1.,48.)),fract(f)); }
        void main(){
          vec3 q=texture2D(grain,W*.060+.035*time).rgb-.5;
          vec4 e=vec4(v*v*v*v,0.,0.); float box=pow(e.x+e.y,.25), edge=1.-smoothstep(.80,.985,box+.20*q.r+.07*q.b);
          float d=distance(W,from), run=1.-smoothstep(-1.8,.3,d-reach+3.4*q.r+1.6*q.b);
          float alpha=edge*run*film; if(alpha<.006)discard;
          vec2 o=W-blow; float r=length(o), a=atan(o.y,o.x+1e-5), th=a+turn*(r*.085-time*.42); vec2 dir=vec2(cos(th),sin(th));
          vec2 flow=mix(W*.075+vec2(time*.03,-time*.02),dir*r*.075+q.rg*.03,turn);
          vec3 n=texture2D(grain,flow+q.rg*.05).rgb, b=texture2D(grain,flow*2.7+vec2(time*.05,time*.09)+q.br*.06).rgb;
          // Light nets on the floor under a hand of clear water, and hard broken glints on top.
          float net=smoothstep(.055,.0,abs(n.g*.6+b.g*.4-.5))*(.25+1.1*b.b), sheen=smoothstep(.54,.66,n.r*.55+b.r*.45), spark=smoothstep(.715,.78,b.r*.55+texture2D(grain,W*.38-time*.10).b*.45);
          vec3 col=vec3(.0,.012,.044)+vec3(.0,.060,.125)*n.r*n.r*1.6+vec3(.010,.30,.36)*net*.55+vec3(.02,.16,.22)*sheen*.5;
          float body=.56+.10*n.b;
          // Foam: it whirls round the blow, thins out and drains in patches. The film stays.
          float f=mod(time*24.,48.), m=min(1.4,r/17.); vec3 swirl=play(vortex,.5+dir*m*.56+q.rb*.05,f), strand=play(ribbon,vec2(fract(a*.4774648-.08*time),fract(r*.11-time*.30+.08*n.r)),f);
          float keep=1.-smoothstep(.02,.35,ebb*1.32-(n.r*.55+b.r*.45)), wash=(swirl.g*.95+strand.g*.40*smoothstep(1.5,5.,r))*foam*keep*turn;
          float line=smoothstep(-2.6,-.6,d-reach+3.4*q.r+1.6*q.b)*run*(1.-turn); wash+=line*(.30+.9*b.b)*smoothstep(.40,.62,n.b*.5+b.g*.5);
          float swell=push*exp(-pow((r-ring)/1.3,2.)); wash+=swell*smoothstep(.50,.66,n.r*.3+b.r*.7)*.45;
          // Under each animal: its light on the water, a dark heart, and rings that the drops and the beat of the wings leave.
          for(int i=0;i<3;i++){ vec4 k=birds[i]; if(k.w<.01)continue; float s=distance(W,k.xy)/k.z+.10*q.r, g=exp(-s*s*1.7)*k.w, wave=sin(s*13.-time*9.+4.*q.b); col*=1.-.45*exp(-s*s*5.)*k.w;
            col+=vec3(.02,.36,.72)*g*(.10+1.2*net+.35*sheen); col+=vec3(.20,.85,1.05)*smoothstep(.72,1.,wave)*g*smoothstep(.42,.60,n.b*.45+b.r*.55)*.75; body+=.22*g; }
          // Rain: a short broken ring where a drop lands.
          if(rain>.01)for(int i=0;i<2;i++){ vec2 g=W*(i==0?.62:.95)+float(i)*4.7, id=floor(g); float h=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453), clock=time*(1.1+.6*h)+h*9., k=fract(clock); vec2 at=fract(vec2(h*17.3,h*41.7)+floor(clock)*vec2(.37,.71))*.4+.3; float s=length(fract(g)-at);
            wash+=rain*(1.-k)*(1.-k)*smoothstep(.035,.0,abs(s-.30*k))*smoothstep(.40,.60,b.g)*step(h,.62)*.9; }
          if(fish>.004){
            vec2 uv=clip.xy/clip.w*.5+.5+vec2(.0,mirror)+(vec2(n.r,n.b)-.5)*(.010+.12*mirror)+vec2(.0032,.0024)*sin(vec2(W.y,W.x)*1.9+time*vec2(3.1,2.6)); vec4 s=texture2D(deep,uv), soft=.5*(texture2D(deep,uv+vec2(.003,.006))+texture2D(deep,uv-vec2(.004,.005)));
            col=mix(col,vec3(.0,.008,.040),min(1.,soft.a)*.80*fish); col+=min(vec3(2.),s.rgb*.92+soft.rgb*.25)*vec3(.62,.92,1.22)*fish*(.62+.40*sheen+.5*net); body+=.42*fish*min(1.,soft.a); wash*=1.-.55*fish*min(1.,soft.a);
          }
          col+=vec3(.36,1.12,1.34)*wash*(.55+.6*b.g)+vec3(.70,1.35,1.5)*spark*(.55+.5*turn);
          gl_FragColor=vec4(col,alpha*min(.94,body+.42*min(1.,wash)+.30*spark));
        }`,
    }));
    this.mesh.renderOrder = -10; this.mesh.frustumCulled = false; this.mesh.visible = false; parent.add(this.mesh);
  }
  hide() { this.mesh.visible = false; }
  /** `out`: seconds since the leap, `age`: since the great dive, `left`: until the end. */
  show(centre: THREE.Vector3, from: THREE.Vector3, blow: THREE.Vector3, out: number, age: number, left: number, stir: number, fish: number, mirror: number) {
    const u = this.u; this.mesh.visible = out > 0; if (out <= 0) return;
    this.mesh.position.set(centre.x, .02, centre.z);
    u.from.value.set(from.x, from.z); u.blow.value.set(blow.x, blow.z);
    u.reach.value = 5 + 36 * (1 - (1 - Math.min(1, out / 3.1)) ** 1.9);
    u.turn.value = ease((age - .02) / .5); u.film.value = ease(out / .25) * ease(left / 1.1) * (.74 + .26 * ease(age / .25));
    u.foam.value = (.22 * ease((age - .05) / .35) + .78 * ease((age - .7) / 1.1)) * (.66 + .45 * stir); u.ebb.value = ease((age - 4.0) / 2.8); u.fish.value = fish; u.mirror.value = mirror; u.rain.value = ease((age - .8) / .5) * ease((left - 1.2) / 1.2);
    u.ring.value = 2 + 15.5 * (1 - (1 - Math.min(1, Math.max(0, age) / 1.5)) ** 2); u.push.value = age > 0 ? fade(age, .75, .75) * ease(age / .05) : 0;
  }
}
