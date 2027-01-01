// Source: games/.wt-ic-lab-fw/src/lab/water-tide-field.ts sha256 bdbcd9a17f7d @24/12/2026
import { gameImages } from "../../game-assets";
import * as THREE from "three";
import { ease, fade, hash, TAU, type Tone } from "./light-skill-kit";
import { StarInst } from "./star-ult-cards";

// The water on the floor. In the charge it runs from the middle out to both edges and
// leaves wet stone; the two seas bring it back, and after the blow it turns as one
// whirlpool round the wall before it drains away in patches.
export class Undertow {
  private readonly pool;
  private readonly mist;
  private readonly ripples;
  private readonly u;
  private readonly p = new THREE.Vector3();
  constructor(parent: THREE.Group, T: Tone, private readonly camera: THREE.Camera, private readonly reduced: boolean) {
    this.mist = new StarInst(parent, "tide-spindrift", 120, "normal", [.43, .74, .83], 9);
    this.mist.mesh.material.forceSinglePass = true;
    this.ripples = new StarInst(parent, "tide-rain", 260, "add", [.42, .90, .96], 3);
    this.ripples.mesh.material.forceSinglePass = true;
    this.u = {
      grain: T.grain, time: T.time, vortex: { value: null as THREE.Texture | null }, ribbon: { value: null as THREE.Texture | null },
      span: { value: new THREE.Vector2(1, 1) }, dry: { value: 0 }, strength: { value: 0 }, turn: { value: 0 }, ebb: { value: 0 }, wall: { value: 0 }, pulse: { value: 0 }
    };
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 88, 88).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.u, transparent: true, depthWrite: false,
        vertexShader:/* glsl */`
        uniform float time,turn; uniform vec2 span; uniform sampler2D grain; varying vec2 v;
        void main(){
          v=position.xz;
          float n=texture2D(grain,v*.91+time*.19).r;
          float y=(.07+n*n*.28+turn*.14*(1.+sin(length(v)*32.-time*12.)))*(1.-smoothstep(.48,1.,length(v)));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(v.x*span.x,.025+y,v.y*span.y,1.);
        }`,
        fragmentShader:/* glsl */`
        uniform float time,strength,turn,ebb,pulse,dry,wall; uniform sampler2D grain,vortex,ribbon; varying vec2 v;
        vec3 sheet(sampler2D atlas,vec2 uv,float f){
          return texture2D(atlas,(vec2(mod(f,8.),7.-floor(f*.125))+clamp(uv,.008,.992))*.125).rgb;
        }
        vec3 clip(sampler2D atlas,vec2 uv,float f){
          return mix(sheet(atlas,uv,floor(f)),sheet(atlas,uv,mod(floor(f)+1.,48.)),fract(f));
        }
        void main(){
          float r=length(v), a=atan(v.y,v.x+.00001);
          if(r>1.)discard;
          vec3 q=texture2D(grain,v*1.25+.07*time).rgb-.5;
          float edge=1.-smoothstep(.70,.97,r+.26*q.r+.09*q.b+ebb*.43);
          float m=r+.06*q.r+.022*q.b;
          float theta=a+turn*(m*3.1-time*.62)+.06*q.b;
          vec2 d=vec2(cos(theta),sin(theta));
          vec3 n=texture2D(grain,d*m*1.3+q.rg*.05+vec2(0.,time*.13)).rgb;
          // Out to the sides while it draws back, round and outwards once it whirls.
          vec2 along=vec2(v.y*1.7+.09*n.r,abs(v.x)*1.5-time*.62), round=vec2(a*.95493+m*.9-time*.10*turn+.05*n.r,m*2.54-time*.42);
          vec3 b=mix(texture2D(grain,along).rgb,texture2D(grain,round).rgb,turn);
          float f=mod(time*24.,48.);
          vec3 ring=clip(vortex,.5+d*m*(.61+.16*n.r)+q.rb*.06,f);
          vec3 surf=clip(ribbon,turn<.5?vec2(fract(v.y*1.6+.1*q.r+step(0.,v.x)*.37),fract(abs(v.x)*1.7-time*.8+.1*n.r)):vec2(fract(a*.47746-.10*time),fract(m*1.93-time*.37+.08*n.r)),f);
          float caustic=smoothstep(.51,.83,n.g*.66+b.g*.56)*(.35+.8*b.b);
          float reflection=smoothstep(.48,.55,b.r)*(1.-smoothstep(.54,.64,b.r))*(.24+n.g);
          float wash=ring.g*turn+surf.g*mix(.34+.7*pulse,.30+.5*pulse,turn)*abs(turn*2.-1.)*smoothstep(.09,.39,mix(abs(v.x),m,turn));
          float life=1.-smoothstep(.02,.35,ebb*1.3-(n.r*.55+b.r*.45));
          float shore=mix(1.,smoothstep(dry-.10,dry+.13,abs(v.x)+.26*q.r+.12*(b.g-.5)),step(.01,dry));
          float line=dry>.01?smoothstep(0.,.35,shore)*(1.-smoothstep(.45,1.,shore)):0.;
          wash+=line*(.35+.9*b.b);
          vec3 col=vec3(.002,.024,.078)+vec3(.0,.17,.27)*(.8*n.r+.3*b.g)
            +vec3(.016,.60,.64)*caustic+vec3(.08,.42,.53)*reflection
            +vec3(.36,1.18,1.45)*wash;
          // Deep and dark round the foot of the wall while it stands, so the wall is the bright thing.
          col*=1.-wall*(.38+.40*(1.-smoothstep(.30,.72,m)));
          gl_FragColor=vec4(col,edge*life*shore*strength*(.55+.38*min(1.,caustic+wash+.42*turn)));
        }`}));
    this.pool.renderOrder = 2; this.pool.frustumCulled = false; parent.add(this.pool);
  }
  async load(base: string, upload: (t: THREE.Texture) => void) {
    const loader = gameImages;
    const get = async (path: string) => {
      const t = await loader.loadAsync(base + path);
      upload(t); return t;
    };
    const [v, r, m] = await Promise.all([get("water/water-vortex-loop.atlas.png"), get("water/water-ribbon-loop.atlas.png"), get("../tex/smoke_01.png")]);
    this.ripples.attach(v, { cols: 8, rows: 8, frames: 48, fps: 24 });
    this.u.vortex.value = v; this.u.ribbon.value = r; this.mist.attach(m, this.mist.meta);
  }
  /** f: ticks. `hit`: the tick of the blow, `end`: the last one. Two waves at `left` and `right`. */
  show(center: THREE.Vector3, left: THREE.Vector3, right: THREE.Vector3, f: number, fill: number, run: number, pulse: number, stir: number, stand: number, seed: number, hit: number, end: number) {
    const u = this.u, flood = ease((f - hit + 3) / 26), age = (f - hit) / 60, t = u.time.value;
    this.pool.position.copy(center);
    u.span.value.set(21 - 2.5 * flood, 12.5 + 4.6 * flood);
    u.strength.value = ease(f / 22) * (.62 + .22 * pulse + .16 * run) * fade(f, end - 140, 130) * (f < hit && fill === 0 ? 0 : 1);
    u.dry.value = f < hit ? .02 + (.60 * ease(f / 74) + .07 * pulse) * (1 - .97 * run) : 0;
    u.ebb.value = ease((f - end + 185) / 190); u.turn.value = flood; u.wall.value = stand; u.pulse.value = f < hit ? pulse : stir;
    const { mist, p } = this; mist.begin();
    // Spray hangs along both waves, is dragged behind them, then rolls out of the blow.
    if (f < hit + 14) for (let i = 0; i < 44; i++) {
      const side = i % 2 ? 1 : -1, at = side < 0 ? left : right, k = hash(seed + i), h = hash(i + 6);
      p.set(at.x + side * (.5 - 3.6 * h * (1 - run) + 4.2 * h * run), .3 + h * 3.6 * fill + .4 * Math.sin(t * 2 + i), at.z + (k - .5) * 17);
      mist.billboard(this.camera, p, 2.6 + 3.6 * hash(i + 1), (.20 + .12 * run) * fill * fade(f, hit - 4, 18), 0, i + t * .3);
    }
    if (age > 0) for (let i = 0; i < 76; i++) {
      const h = hash(i + seed), a = i * 2.4 + seed, late = i % 3 === 2, life = late ? 2.1 : 2.5;
      // Two thirds leave with the blow; the rest keeps steaming off the foot of the wall.
      const dt = late ? (age - .5 + life * h) % life : age - .22 * h, on = late ? ease((age - .5) / .6) * fade(f, end - 210, 90) : 1;
      if (dt <= 0 || dt > life || on <= 0) continue;
      const r = late ? 3 + 7 * hash(i + 13) + 1.6 * dt : 4.6 + (4 + 9 * hash(i + 13)) * (1 - Math.exp(-dt * 2.6)), turn = a + .35 * dt;
      p.set(center.x + r * Math.cos(turn), .5 + 1.9 * h + dt * (late ? 1.3 : .8), center.z + r * Math.sin(turn));
      mist.billboard(this.camera, p, 3 + h * 4.6 + dt * 1.3, (late ? .16 : .21) * on * ease(dt / .16) * fade(dt, .5, life - .5), 0, a + dt * .3);
    }
    mist.end();
    // The same falling drops as the spark pool: where one lands, a broken ring opens.
    this.ripples.begin();
    for (let j = Math.max(hit + 34, Math.floor(f) - 75); j < Math.min(f, end - 90); j++) {
      for (let i = 0; i < (this.reduced ? 6 : 12); i += 4) {
        const k = seed + j * 293 + i * 7, vy = 12 + hash(k + 1) * 6, y = 8 + 6 * hash(k + 3);
        const flight = (Math.sqrt(vy * vy + 26 * y) - vy) / 13;
        const age = (f - j) / 60 - flight;
        if (age <= 0 || age > .5) continue;
        const a = TAU * hash(k), r = 19 * Math.sqrt(hash(k + 2));
        if (r > 16) continue;
        const d = (1 - Math.exp(-.14 * flight)) / .14;
        p.set(center.x + r * Math.cos(a) + 1.8 * d, .08, center.z + r * Math.sin(a) - .5 * d);
        const width = (.21 + 2.3 * age) * (1 + .51 * hash(k + 6));
        this.ripples.ground(p, width, .52 * ease(age / .05) * fade(age, .07, .43) * fade(f, end - 110, 80), k % 48, a);
      }
    }
    this.ripples.end();
  }
}
