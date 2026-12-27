import { gameModels, gameImages } from "../../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/crescent-barrage-v7.ts sha256 7d5d832ca17e @23/12/2026 (approved film of 23/12, cv=x1; only paths and URL switches changed).
/** Nguyệt Nhận Liên Hoàn v7 · xa163. Trục cục bộ -Z là hướng phóng, gốc ở đỉnh lồi. */
import * as THREE from "three";
import type { CrescentV4Host } from "./host";
const SPRINT_TAKES: Record<string, unknown> = {};
import { StarInst } from "./star-ult-cards";

import { type MoonBlade, type MoonHost, MoonRise, QUIET, START, STEPS, WINDUP } from "./crescent-moon-rise";
const params = new URLSearchParams("crescent=v7&cv=x1");
const variant = params.get("cv") ?? (params.get("tailLab") === "1" ? "f2" : "w1");
const standing = variant === "m1";
const cutting = standing || variant === "l1" || variant === "l2";
const forced = params.get("roll");
const sequence = cutting && (forced === null || forced === "seq");
const rolled = sequence || (forced !== null && Number.isFinite(Number(forced)));
const rollMode = rolled ? params.get("rollMode") ?? (cutting ? "B" : "A") : null;
const upright = standing ? 90 : 65;
const cuts = [-40,40,upright,-40,40,40];
const refined = variant === "h2";
const jet = refined || variant === "h1";
const boosted = jet || variant === "g1" || variant === "g2";
const waking = variant === "j1" || variant === "j2";
// x1 (Claude, 23/12/2026): w1 with a real wind-up and release for strike 6. Lab only.
const rising = variant === "x1", LATE = rising ? .75 : 0;
const inhaling = variant === "w1" || rising;
const ablaze = inhaling || variant === "u1";
const sculpted = ablaze || variant === "t1";
const sweepFinish = sculpted || variant === "s1";
const blueFire = sweepFinish || variant === "r1";
const silverFinale = blueFire || variant === "q1";
const surging = silverFinale || variant === "p1" || variant === "p2";
const undertowDeep = surging || variant === "n2";
const horizontal = variant === "n1" || undertowDeep;
const painted = horizontal || cutting || variant === "k1" || variant === "k2";
const burning = painted || waking || variant === "i1" || variant === "i2";
const composite = burning || boosted || variant === "g0";
const stronger = variant === "g2";
// Đăng ký mẫu đã có trước khi lab nạp âm. Host tra theo id trong SPRINT_TAKES.
if (boosted && params.get("crescent") === "v7" && !SPRINT_TAKES["metal-glint"])
  Object.assign(SPRINT_TAKES, {
    "metal-glint": { file: "tt-sfx-metal-glint/take1.wav", gain: .65, onset: .048,
      fade: [.16, .12], options: { bus: "combat", group: "impact" } },
  });
const currents = variant === "f1" || variant === "f2";
const tailLab = currents && params.get("tailLab") === "1";
const legacy = variant === "c7";
const firstPass = variant === "d1";
const secondTail = variant === "e2";
const energized = !composite && !legacy && !firstPass && variant !== "d2";
const fan = [-8, 6, -4, 8, -6, 0];
const tau = Math.PI * 2;
const sat = (x: number) => Math.max(0, Math.min(1, x));
const out = (x: number) => 1 - (1 - sat(x)) ** 3;
const rnd = (i: number) => {
  const n = Math.sin(i * 45.217 + 3.87) * 13284.23;
  return n - Math.floor(n);
};
// Tích phân vận tốc 24 + 26(1-t/0,2)^3. Dư ảnh lấy cùng quỹ đạo tại thời điểm chính xác.
const travel = (s: number) => 24 * s + 1.3 * (1 - (1 - sat(s / 0.2)) ** 4);
const hitSpan = (s: number, last: boolean) =>
  (last ? 11 + 9 * out(travel(s) / 12.1) : 8 + 6 * out(travel(s) / 24)) * (0.5 + 0.5 * out(s / 0.075));
// Làm rộng riêng phần nhìn. Vùng va chạm c2 vẫn dùng hitSpan và sag gốc.
const span = (s: number, last: boolean) => (last ? 30 : 25) * (0.1 + 0.9 * out(travel(s) / 15));
// Nhát kết giữ trục -Z. Vận tốc đầu 64 m/s, về 36 m/s trong 0,24 s.
// Tới lúc tắt, cả hai sừng và ngọn lửa giữa đã qua mép xa của sân.
const finalRun = (s: number) => 36 * s + 1.68 * (1 - (1 - sat(s / .24)) ** 4);
const finalWindup = rising ? WINDUP : .5;
const sag = (x: number) => (0.368 * (1 - Math.sqrt(Math.max(0, 1 - 0.932 * x * x)))) / 0.739;
const vertex = `
varying vec2 v;
void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const noise = `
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
const bladeFrag =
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
  // Bụng ~1,25 m, lông dài 2–4 m. Nhiễu bị kéo ra sau và cuốn dọc hai sừng.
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
// Bốn dải có tiết diện riêng, hẹp ở hai đầu. Pha chung giữ khoảng hở lúc xoắn.
const weaveVert = `
varying vec2 v;
uniform float time,mode;
void main(){
  v=uv;
  float t=uv.y, env=max(0.,sin(t*3.14159));
  float a=(t-.5)*10.4+(time-3.)*4.8+mode*1.570796+.39+.18*sin(9.*t+mode-4.*time);
  float r=.101*pow(env,.83)*(.98+.08*sin(11.*t+time*3.));
  float w=(.033+.007*cos(a))*smoothstep(0.,.24,t)*(.68+.32*env);
  vec3 p=vec3(r*sin(a)+(uv.x-.5)*w,.008*env+.014*env*cos(a),t);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const weaveFrag =
  noise +
  `
void main(){
  vec2 p=vec2(v.x*3.+mode*13.,v.y*8.+time*(3.4+.51*mode));
  float f=flow(p), g=n(p*vec2(5.,1.4)+f*2.);
  float x=v.x-.5+.1*(f-.5);
  float lip=bell((abs(x)-.32)*21.);
  float a=(1.-smoothstep(.36,.47,abs(x)))*(.74+.23*g);
  vec3 c=mix(vec3(.17,.62,.89),vec3(.9),min(1.,lip+.44*f+.39*g));
  gl_FragColor=vec4(c,a*fade*(1.-smoothstep(.82,1.,v.y)));
}`;
// Tọa độ mét trong hệ lưỡi, điểm gốc là đỉnh lồi. Cắt cả phần đá ngoài sân.
const waterVert = `
varying vec2 v,world;
void main(){
  v=uv;
  vec4 p=modelMatrix*vec4(position,1.);
  world=p.xz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const waterFrag =
  noise +
  `
varying vec2 world;
uniform vec2 hero;
uniform float veinScale,edgeGain;
void main(){
  if(abs(world.x)>20.||world.y< -18.||world.y>8.)discard;
  float x=(v.x-.5)*1.5*amp, back=(1.-v.y)*hero.y;
  float u=min(1.,abs(x)/(.5*amp));
  float edge=.498*amp*(1.-sqrt(1.-.932*u*u));
  float along=hero.y-back;
  float side=abs(x-hero.x*clamp(1.-along/max(.01,hero.y-.368*amp),0.,1.));
  float radius=.65*amp*clamp(along/max(.01,hero.y-.368*amp),0.,1.);
  float mask=(1.-smoothstep(radius,radius+.075*amp,side))*smoothstep(0.,.28,back-edge)*smoothstep(0.,.65,along);
  if(mask<.002) discard;
  vec2 p=vec2((x-hero.x)*9./(6.+along),along*.32-time*2.);
  p+=vec2(n(p*.74+time*.36),n(p*.63-time*.47))*1.62;
  p+=.23*vec2(n(p*2.1),n(p*2.3+7.));
  float d=abs(sin(3.8*p.x+sin(p.y*3.))+cos(p.y*4.2+sin(p.x*2.))+.45*sin(dot(p,vec2(4.,3.))));
  float vein=.86*bell(d*veinScale)+.14*bell(d*.73);
  float strength=mix(.6,edgeGain,smoothstep(.18,1.,side/max(.01,radius)));
  gl_FragColor=vec4(vec3(.32,.95,1.)*strength,fade*mask*vein);
}`;

// Mười tám dải cong dùng chung một lượt vẽ, không quay cả cụm theo thời gian.
const surgeVert = `
varying vec2 v;
uniform float time;
void main(){
  v=uv;
  float i=float(gl_InstanceID), seed=fract(sin(i*37.3+1.)*438.1);
  float a=i*.349066+.17*seed, t=v.y;
  vec2 axis=vec2(cos(a),sin(a));
  float reach=1.-pow(1.-clamp(time/(.125+.08*seed),0.,1.),3.);
  float d=t*(8.+6.*seed)*reach;
  float curl=sin(t*6.+i+time*5.)+.35*sin(t*13.+i-time*8.);
  float w=(.45+sin(t*3.14))*(1.1+seed);
  vec2 pos=axis*d+vec2(-axis.y,axis.x)*(curl*d*.116+(v.x-.5)*w);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos.x,1.+sin(t*3.14)*(1.+seed*2.),pos.y,1.);
}`;
const surgeFrag =
  noise +
  `
void main(){
  vec2 p=vec2(v.x*4.,v.y*7.-time*12.);
  float f=flow(p), x=v.x-.5+(f-.5)*.52;
  float rip=n(p*vec2(5.,1.7)+f*3.);
  float a=(1.-smoothstep(.09,.33,abs(x)))*(.74+.25*rip)+.45*bell((abs(x)-.23)*29.);
  a*=smoothstep(.04,.2,v.y)*(1.-smoothstep(.65,1.,v.y+.23*(rip-.5)));
  gl_FragColor=vec4(mix(vec3(.06,.81,.9),vec3(.68,.9,.9),bell(x*9.)),a*fade);
}`;
const rayVert = `
varying vec2 v;
uniform float time;
void main(){
  v=uv;
  float i=float(gl_InstanceID), a=i*.628319+.1*sin(i*31.)+.18;
  vec2 axis=vec2(cos(a),sin(a));
  float reach=1.-pow(1.-clamp(time/.09,0.,1.),3.);
  vec2 p=axis*v.y*(9.+2.8*sin(23.*i))*reach+
    vec2(-axis.y,axis.x)*(v.x-.5)*(1.-v.y)*(.91+.26*cos(i*3.));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,1.,p.y,1.);
}`;
const rayFrag =
  noise +
  `
void main(){
  float a=(1.-smoothstep(.24,.5,abs(v.x-.5)))*(1.-smoothstep(.76,1.,v.y));
  gl_FragColor=vec4(vec3(.87,.9,.9),a*fade);
}`;
function surface(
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

function crescent(shell = false) {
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

const ease = (v: number) => sat(v) ** 2 * (3 - 2 * sat(v));
const fade = (t: number, start: number, duration: number) => 1 - ease((t - start) / duration);
const platinum = [0.9, 0.875, 0.81] as const;
// Chỉ dùng cho khói cú tổng. Lớp thấp xanh hơn phần khói bốc lên.
const iceDust = [0.56, 0.79, 0.9] as const,
  silverMist = [0.79, 0.89, 0.9] as const;
const models = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];
const banks = 42,
  pieces = banks + 102,
  gravity = 18;
const soil = [0.029, 0.027, 0.025] as const,
  ash = [0.105, 0.103, 0.1] as const;
class CleaveRocks {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly stones = Array.from({ length: pieces }, () => ({
    model: 0,
    delay: 0,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    spin: 0,
    yaw: 0,
    tilt: 0,
    size: new THREE.Vector3(),
    axis: new THREE.Vector3(),
    tint: new THREE.Color(),
    rest: 0,
  }));
  private readonly point = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  async prepare(parent: THREE.Group, base: string) {
    const loader = gameModels;
    const mineral = await gameImages.loadAsync(
      base + "../../../third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg",
    );
    mineral.wrapS = mineral.wrapT = THREE.RepeatWrapping;
    await Promise.all(
      models.map(async (name, i) => {
        const { scene } = await loader.loadAsync(base + name + ".glb");
        scene.updateMatrixWorld(true);
        const source = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<
          THREE.BufferGeometry,
          THREE.MeshStandardMaterial
        >;
        const geo = source.geometry,
          pos = geo.getAttribute("position");
        // The cliffs arrive quantized. Expand before baking their node transforms.
        if (pos.normalized) {
          const positions = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
          for (let j = 0; j < pos.count; j++) positions.setXYZ(j, pos.getX(j), pos.getY(j), pos.getZ(j));
          geo.setAttribute("position", positions);
        }
        geo.applyMatrix4(source.matrixWorld);
        geo.center();
        const extent = geo.boundingBox!.getSize(new THREE.Vector3());
        geo.scale(1 / extent.x, 1 / extent.y, 1 / extent.z);
        const material = source.material;
        material.roughness = 0.95;
        material.emissive.setRGB(0.022, 0.017, 0.014);
        material.onBeforeCompile = (shader) => {
          // The props have painted moss and broad highlights. Break them up
          // with Rock035 sampled in object space so grain follows the tumble.
          shader.uniforms.mineral = { value: mineral };
          shader.vertexShader =
            "varying vec3 rockP, rockN;\n" +
            shader.vertexShader.replace(
              "#include <begin_vertex>",
              `
          #include <begin_vertex>
          rockP = position * .74 + instanceColor;
          rockN = normal;
        `,
            );
          shader.fragmentShader =
            "uniform sampler2D mineral; varying vec3 rockP, rockN;\n" +
            shader.fragmentShader.replace(
              "#include <map_fragment>",
              `
            #include <map_fragment>
            vec3 weights = rockN * rockN;
            vec3 detail = vec3(texture2D(mineral, rockP.zy).g, texture2D(mineral, rockP.xz).g, texture2D(mineral, rockP.xy).g);
            float grain = dot(detail, weights) / max(.001, dot(weights,vec3(1.)));
            float baseTone = dot(diffuseColor.rgb, vec3(.3,.59,.11));
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(baseTone),.94) * clamp(grain * 6.2 - .09, .37, 1.52);
          `,
            );
        };
        const mesh = new THREE.InstancedMesh(geo, material, pieces / 3);
        mesh.name = "crescent-" + name;
        mesh.frustumCulled = false;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.setColorAt(0, this.color);
        mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0;
        parent.add(mesh);
        this.meshes[i] = mesh;
      }),
    );
  }

  debris(parent:THREE.Group){
    return this.meshes.map(source=>{
      const m=new THREE.InstancedMesh(source.geometry,source.material,standing?96:32);
      m.frustumCulled=false;
      m.count=0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0,this.color);
      parent.add(m);
      return m;
    });
  }
  clear() {
    for (const mesh of this.meshes) mesh.count = 0;
  }
  reset(from: THREE.Vector3, seed: number) {
    this.clear();
    for (let i = 0; i < pieces; i++) {
      const r = this.stones[i]!,
        h = seed * 101 + i * 19,
        side = i % 2 ? 1 : -1;
      const rim = i < banks,
        big = rim ? i % 5 === 1 : i % 11 === 0;
      const size = rim ? (big ? 1.38 : 0.73) + 0.48 * rnd(h) : big ? 0.68 + 0.48 * rnd(h) : 0.09 + 0.5 * rnd(h) ** 2;
      const a = i * 2.4 + 0.52 * rnd(h + 2);
      const d = rim ? 1 + 5.4 * rnd(h + 1) : 0.6 + 6.7 * rnd(h + 1);
      r.model = (i + Math.floor(seed)) % 3;
      r.x = from.x + d * Math.cos(a);
      r.z = from.z + d * Math.sin(a);
      r.delay = 0.021 * rnd(h + 3);
      r.yaw = (rnd(h + 4) - 0.5) * (rim ? 1.3 : tau);
      r.tilt = side * (0.31 + 0.63 * rnd(h + 5));
      r.size
        .set(0.74 + 0.54 * rnd(h + 6), (rim ? 0.39 : 0.58) + 0.43 * rnd(h + 7), 0.63 + 0.67 * rnd(h + 8))
        .multiplyScalar(undertowDeep && big ? size * (rim ? .73 : .84) : size);
      const warm = rnd(h + 9);
      r.tint.setRGB(0.98 + 0.1 * warm, 0.97 + 0.06 * warm, 1 - 0.04 * warm);

      r.tint.multiplyScalar(0.35 + 0.43 * rnd(h + 10));
      r.vy = 4.3 + 7.8 * rnd(h + 11);
      r.vx = Math.cos(a) * (2.2 + 4.9 * rnd(h + 12));
      r.vz = Math.sin(a) * (2.2 + 4.9 * rnd(h + 12));
      r.spin = 5 + 9 * rnd(h + 14);
      r.axis.set(r.vz, rnd(h + 15) - 0.5, -r.vx).normalize();
      r.rest = 0;
    }
  }

  update(t: number, cool: number, reduced: boolean, smoke: StarInst, camera: THREE.Camera) {
    for (const mesh of this.meshes) mesh.count = 0;
    const p = this.point,
      q = this.q,
      s = this.scale;
    for (let i = 0; i < pieces; i++) {
      const r = this.stones[i]!,
        age = t - r.delay;
      if (age <= 0 || (reduced && i >= banks && i % 5 >= 3)) continue;
      const mesh = this.meshes[r.model]!;
      s.copy(r.size);
      q.setFromAxisAngle(up, r.yaw);
      q.multiply(this.turn.setFromAxisAngle(this.point.set(1, 0, 0), (r.spin - 12) * 0.17));
      if (i < banks) {
        const lift = ease(age / 0.14),
          kick = 0.19 * Math.sin(Math.PI * lift);
        q.premultiply(this.turn.setFromAxisAngle(this.point.set(0, 0, 1), -r.tilt * lift));
        p.set(r.x + r.tilt * 0.19 * lift, s.y * (-1.12 + 1.17 * lift + kick), r.z);
      } else {
        // Closed-form flight, two inelastic rebounds and a friction-limited roll.
        let vy = r.vy,
          left = age,
          travel = 0,
          speed = 1,
          y = 0;
        for (let b = 0; b < 3; b++) {
          const duration = (2 * vy) / gravity,
            dt = Math.min(left, duration);
          travel += speed * dt;
          y = dt * (vy - 0.5 * gravity * dt);
          left -= dt;
          if (left <= 0) break;
          vy *= 0.32;
          speed *= 0.58;
        }
        const roll = sat(left / 0.46);
        travel += speed * 0.46 * roll * (1 - 0.5 * roll);
        q.premultiply(this.turn.setFromAxisAngle(r.axis, r.spin * travel));
        this.matrix.makeRotationFromQuaternion(q).scale(s);
        const e = this.matrix.elements;
        // Cache the exact support point for rest, so tilted chunks never hover.
        if (roll >= 1 && !r.rest) {
          const a = mesh.geometry.getAttribute("position");
          for (let j = 0; j < a.count; j++)
            r.rest = Math.max(r.rest, -e[1]! * a.getX(j) - e[5]! * a.getY(j) - e[9]! * a.getZ(j));
        }
        const height = r.rest || 0.42 * Math.hypot(e[1]!, e[5]!, e[9]!);
        const altitude = y + height - s.y * (1 - ease(age / 0.055));
        p.set(r.x + travel * r.vx, altitude, r.z + travel * r.vz);
        if (!silverFinale && s.x > 0.3 && y < 0.6) {
          smoke.ground(p.setY(0.035), s.x * 2.45, 0.74 * cool * fade(y, 0, 0.6), 0, r.yaw, soil);
          p.y = altitude;
        }
        const land = age - (2 * r.vy) / gravity;
        if (s.x > 0.34 && land > 0 && land < 0.52) {
          const opacity = silverFinale ? (reduced ? .15 : .25) : .42;
          smoke.billboard(camera, p, 1.2 + land * 2, opacity * ease(land / .05) * fade(land, .07, .45),
            0, 0, silverFinale ? iceDust : ash);
        }
      }
      // Phiến trồi lên chìm trước. Giữ đủ thời gian cho đá văng nảy và lăn.
      const sink = undertowDeep
        ? ease((age - (i < banks ? 1.24 : 1.86) - .73 * rnd(i + 32)) / .62)
        : 1 - cool;
      p.y -= sink * (s.y + s.x + s.z);
      this.matrix.compose(p, q, s);
      this.color.copy(r.tint).multiplyScalar(1 + 0.78 * fade(t, 0.08, 0.38));
      mesh.setColorAt(mesh.count, this.color);
      mesh.setMatrixAt(mesh.count++, this.matrix);
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}

// Một mesh cho cả hai sừng và dòng khí. Lấy lại quỹ đạo ở từng tuổi,
// không nối thẳng hai mẫu render khi khung chậm.
const windCount = 6,
  streamCount = composite || currents ? 4 : 8,
  segments = 24;
// Hai nửa cung dùng chung một mặt cong. Mỗi bên có tám dòng, UV dọc tăng về sừng.
const pressureVert = `
varying vec2 v;
uniform float amp,mode;
void main(){
  float x=(uv.x-.5)*1.8;
  float sag=.368*(1.-sqrt(1.-.932*x*x))/.739*amp;
  float depth=min(6.,.45*max(0.,mode-sag));
  v=vec2(x*amp*.5,uv.y*depth);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(v.x,.16,sag+v.y,1.);
}`;
const pressureFrag =
  noise +
  `
uniform sampler2D ink;
void main(){
  float r=abs(v.x), u=r/(amp*.45);
  float depth=min(6.,.45*max(0.,mode-.368*(1.-sqrt(1.-.932*.81*u*u))/.739*amp));
  float z=v.y;
  // Dòng hội tụ ở giữa, tách mũi khi ra xa. Tỉ lệ nhiễu 6:1 và 7:1.
${
  secondTail
    ? `  float spread=.82+.18*smoothstep(0.,.27,u);
  float q=(z-1.61-.44*sin(3.14*u)+.55*u*u)/spread;`
    : `  float spread=.48+.52*smoothstep(0.,.39,u);
  float q=(z-1.45-.52*sin(3.14*u)+.42*u)/spread;`
}
  vec2 p=vec2(r*.44+time*3.9,q*2.64+sign(v.x)*3.);
  float warp=n(p*.48)-.5;
  float a=n(p+vec2(warp,warp*(.68+u)));
  float b=n(vec2(r*.76+time*9.1,q*5.32+warp*2.3));
${secondTail ? `  float lane=(q+.12)/.59+warp*(1.35+u)+.69*(a-.5);` : `  float lane=(q+.74)/.56+warp*(.68+u)+.37*(a-.5);`}
  float id=floor(lane);
  float seed=hash(vec2(id,sign(v.x)));
  float x=fract(lane)-.5;
${
  secondTail
    ? `  float len=.84+.16*seed;
  float y=.49+.085*u;
  float body=texture2D(ink,vec2(.5+x*.18,y)).a;`
    : `  float len=.73+.27*seed;
  float y=.49+.19*u;
  float body=texture2D(ink,vec2(.5+x*.27,y)).a;`
}
  float rim=texture2D(ink,vec2(.5+(x+.21)*1.6,y)).a;
  float fine=texture2D(ink,vec2(.5+(x-.24+.15*u)*2.,y)).a;
  float cut=smoothstep(-.1,.5,lane)*(1.-smoothstep(7.3,8.,lane));
${
  secondTail
    ? `  cut*=1.-smoothstep(len-.1,len,u+.09*abs(x));
  cut*=smoothstep(.0,.25,r)*(1.-smoothstep(.86+.1*seed,1.,z/max(.01,depth)));`
    : `  cut*=1.-smoothstep(len-.18,len,u+.13*abs(x));
  cut*=smoothstep(.0,.42,r)*(1.-smoothstep(.81,1.,z/max(.01,depth)));`
}
  float silk=smoothstep(.25,.73,.65*a+.35*b);
${
  secondTail
    ? `  float strand=1.-smoothstep(.31,.49,abs(x+.055*(b-.5)));
  float band=(.21+.61*silk)*body+.75*rim+.36*fine;
  band*=mix(.15,1.62,smoothstep(1.3,3.45,z))*(.13+.87*strand);
`
    : `  float band=(.23+.67*silk)*body+.54*rim+.34*fine;
`
}
  vec3 c=mix(vec3(.82,.87,.9),vec3(.59,.81,.9),rim);
  float core=bell(r/(amp*.075))*bell((z-1.45)/.94);
${secondTail ? `  gl_FragColor=vec4(min(vec3(.9),c*band*cut*(1.-.13*z/6.)+vec3(.9,.89,.86)*core*.78),fade);` : `  gl_FragColor=vec4(min(vec3(.9),c*band*cut*(1.-.27*z/6.)+vec3(.9,.89,.86)*core),fade);`}
}`;

function pressure(parent: THREE.Group, ink: THREE.Texture) {
  const part = surface(new THREE.PlaneGeometry(1, 1, 128, 1), pressureFrag, 0, 1, 8, pressureVert);
  part.mesh.material.uniforms.ink = { value: ink };
  parent.add(part.mesh);
  return part;
}

// Tọa độ ngang tính từ lõi, chiều sâu tính từ mép cắt. Hai bờ cuộn
// vào tâm với pha khác nhau. Trộn theo đỉnh để không cháy các chỗ giao.
const curled = composite || variant === "f2";
const currentFrag = noise + `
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
    float arc=.54+.225*k-.21*bend+${curled ? ".105*sin(7.8*u+j+side)+.072*side" : ".065*sin(6.28*u+j+side)"};
    arc=mix(${curled ? ".66+.092*k+.19*side*sin(10.*u)" : ".69+.065*k"},arc,smoothstep(.02,.36,u));
    float delta=(h-arc)*depth+warp${curled ? "*.69+.16*(fb(vec2(p.x*1.8,z*5.+warp*3.))-.5)" : ""};
    float w=.68+.12*cos(j*4.+u*6.+side);
    float d=abs(delta)/w;
    float a=(1.-smoothstep(.18,1.05,d));
    float grain=texture2D(ink,vec2(.5+.29*delta,fract(.12*p.x+.2*j))).a;
    float ridge=1.-smoothstep(.12,.42,abs(eddy-.52+.19*delta));
    plume=max(plume,a);
    light=max(light,a*(.08+.65*eddy+.18*ridge+.15*grain));
  }
  float cut=smoothstep(.015,.24,h)*(1.-smoothstep(${curled ? ".82,1.03,h+.32" : ".83,1.,h+.26"}*warp))*
    (1.-smoothstep(.8,1.,u+.16*warp))*(1.-smoothstep(.96,1.,h));
  float core=bell(r/(amp*.075))*bell((z-.69*depth+.4*warp)/1.14);
${curled ? `  vec3 tint=mix(vec3(.055,.55,.92),vec3(.81,.94,1.),smoothstep(.30,.79,plume*eddy));
  gl_FragColor=vec4((tint*light*1.76+vec3(.92,.96,1.)*core*.78)*cut*fade,.81*cut*fade*max(plume,core));` : `  vec3 tint=mix(vec3(.07,.39,.72),vec3(.81,.94,1.),smoothstep(.24,.86,plume*eddy));
  gl_FragColor=vec4(tint*light*1.65+vec3(.94,.97,1.)*core*.86,cut*fade*max(smoothstep(.04,.62,plume),core));`}
}`;

function current(parent: THREE.Group, ink: THREE.Texture) {
  const part = surface(new THREE.PlaneGeometry(1, 1, 128, 1), currentFrag, 0, 1, 13, pressureVert);
  part.mesh.position.y = 0.08;
  const mat = part.mesh.material;
  // A4 vẫn ở sau mép. Để thân quái phía trước che được lớp khí.
  mat.depthTest = undertowDeep || rollMode === "B";
  mat.blending = curled ? THREE.CustomBlending : THREE.NormalBlending;
  if (curled) {
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  }
  part.mesh.material.uniforms.ink = { value: ink };
  parent.add(part.mesh);
  return part;
}

class Slipstream {
  readonly widths = Array.from({ length: windCount + streamCount + (jet ? 5 : boosted ? 3 : 0) }, (_, i) =>
    i >= windCount + streamCount ? jet ? (refined ? 6.9 : 5.8) + .5*rnd(i) : (stronger ? 3.8 : 3.1) + .55 * rnd(i) : i < windCount ? 0.36 + 0.14 * rnd(i) : 0.54 + 0.28 * rnd(i),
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
          ${firstPass ? "float y=.49+.46*u;" : "float y=.49+(wind?.43:.29)*u;"}
          float body=texture2D(ink,vec2(.5+(x-.5)*.32,y)).a;
          float edge=texture2D(ink,vec2(.5+(x-.46)*1.6,y)).a;
          float detail=texture2D(ink,vec2(.5+(x-.51-.15*u)*2.,y)).a;
          float tip=1.-smoothstep(.035,.28,u);
          vec3 base=wind?vec3(.9,.81,.68):vec3(${firstPass ? ".58,.81,.9" : ".77,.86,.9"});
          vec3 c=base*body*(wind?.32:.68)+vec3(.61,.68,.7)*detail*.34;
          c+=vec3(1.,.97,.92)*edge*edge*(wind?2.2:.58+tip*1.4);
          if(!wind)c=min(c,vec3(.7+tip*1.5));
          float split=smoothstep(${firstPass ? ".026,.095,abs(u-.36-.19" : ".038,.106,abs(u-.34-.14"}*fract(id*.618)-.06*drift));
          float mask=smoothstep(0.,.064,u)*(1.-smoothstep(${firstPass ? ".68,1.,u" : ".81,1.,u"}))*smoothstep(0.,.17,min(v.x,1.-v.x));
          ${
            energized && !currents
              ? `
          float breaks=abs(fract(u*(wind?1.45:2.55)+.12*drift+.16*fract(id*.41))-.67);
${
  secondTail
    ? `          split=smoothstep(.055,.17,breaks);
          c+=vec3(.87,.89,.9)*(body*.54+detail*.55+edge*.74);
          c=min(c,vec3(.9))*(wind?.78:mix(.25,1.,smoothstep(.19,.57,u)));`
    : `          split=smoothstep(.06,.14,breaks);
          c+=vec3(.87,.89,.9)*(body*.54+detail*.55+edge*.74);
          c=min(c,vec3(.9));`
}
          `
              : ""
          }
          ${jet ? `
          if(id>9.5){
            float tear=n(vec2(13.*u-time*5.,v.x*6.+id));
            float slit=abs(u-.27-.39*fract(id*.73)-.09*tear+.04*sin(time*10.+id));
            float a=smoothstep(.012,.068,slit)*smoothstep(.0,.045,u)
              *(1.-smoothstep(.55,1.,u+.09*(tear-.5)))*smoothstep(.0,.19,min(v.x,1.-v.x));
            vec3 jetColor=mix(vec3(.56,.71,.82),vec3(.86,.87,.82),edge)
              *(.38+.47*body+.15*tear)+vec3(.34,.39,.4)*detail+.31*edge*edge;
            gl_FragColor=vec4(jetColor,thrust*fade*gain*a*(.76+.22*tear)*(1.-.15*smoothstep(.2,.42,time)));return;
          }` : boosted ? `
          if(id>9.5){
            float gap=abs(fract(1.68*u+.14*drift+.11*(id-10.))-.72);
            float a=mask*smoothstep(.035,.125,gap)*thrust*fade*gain*(1.0+.65*(1.-smoothstep(.04,.23,time)));
            vec3 air=vec3(.69,.82,.9)*body*.81+vec3(.95,.94,.89)*(edge*edge*1.6+.46*detail);
            gl_FragColor=vec4(air,a*(.74+.26*drift));return;
          }` : ""}
          gl_FragColor=vec4(c,fade*gain*mask*(${firstPass ? "wind?split:.45+.55*drift" : "wind?split:split*(.58+.42*drift)"}));
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = jet ? 15 : 11;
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
        reach = Math.min((secondTail ? 0.45 : 0.39) * length, 6.8) * (0.78 + 0.22 * seed);
      const tail = (i - windCount - (composite || currents ? 1.5 : 3.5)) * 0.23;
      for (let j = 0; j <= segments; j++) {
        const u = j / segments;
        let x: number, z: number;
        if (jet && i >= windCount + streamCount) {
          const lane = i - windCount - streamCount;
          const f = (lane-2)*.408 + .038*(seed-.5);
          const width = w.widthAt(s), edge = width*sag(f);
          const rear = edge + Math.min(6,.45*Math.max(0,length-edge));
          const reach = Math.min(Math.max(0,length-rear),5.35+.61*seed+1.04*(1-ease(s/.2)));
          const speed = (d-at(s-.04))/.04;
          const past = Math.max(0,s-u*reach/speed);
          const lag = Math.min(reach,d-at(past));
          const pull = lag/Math.max(.01,length-rear);
          x = .5*f*(width*.72+w.widthAt(past)*.28)*(1-.63*pull)+w.hero.x*pull;
          z = rear+lag;
        } else if (boosted && i >= windCount + streamCount) {
          // Lấy mẫu nhát cũ tại từng điểm, kể cả lúc sừng đang mở.
          const k = i - windCount - streamCount;
          const speed = (d - at(Math.max(0, s - .04))) / Math.min(.04, s);
          const burst = Math.max(sat((speed - 24) / 26), 1 - ease((s - .08) / .16));
          const reachM = 3.6 + 3.9 * burst;
          const t = Math.max(0, s - u * reachM / Math.max(speed, 24));
          const width = w.widthAt(t);
          const lateral = (k === 2 ? .13 : k ? .84 : -.84) * (1 - .44*u);
          const lip = width * sag(lateral);
          x = width * .5 * lateral + (seed - .5) * u;
          z = d - at(t) + lip + Math.min(5.6, .41 * Math.max(0, length - d + at(t) - lip));
        } else if (wind) {
          const lag = (2.55 + 1.35 * seed) * u + 0.24 * seed;
          const t = Math.max(0, s - lag / Math.max(24, (d - at(Math.max(0, s - 0.03))) / 0.03));
          const width = w.widthAt(t);
          x = side * (width * 0.5 - 0.55 + 0.64 * lane + (0.62 + 0.42 * lane) * u);
          z = d - at(t) + width * sag(1);
        } else {
          z = 0.16 + u * reach;
          x = tail * (0.48 + reach * 0.88 * u) + (0.28 * seed - 0.14) * reach * u * (1 - u);
        }
        const half = this.widths[i]! * 0.5 * (jet && i>=windCount+streamCount ? Math.max(.12,1-.65*u*u)*Math.min(1,w.widthAt(s)/22) : 0.22 + 0.78 * Math.sin(Math.PI * u) ** 0.5);
        const y = jet && i>=windCount+streamCount ? -.16+.075*seed : wind ? 0.14 + 0.16 * lane : 0.32 + 0.22 * seed + 0.18 * u;
        this.pos.setXYZ(k++, x - half, y, z);
        this.pos.setXYZ(k++, x + half, y, z);
      }
    }
    this.pos.needsUpdate = true;
  }
}

// Dải đứng dùng đúng đường y=0 của crescent. Trục đứng tính bằng mét, độc lập độ mở.
function rimFire(atlas: THREE.Texture, star: THREE.Texture, parent: THREE.Group) {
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
  }`,variant==="i2"?1.32:1,1,13,`
    varying vec2 v;
    uniform float amp;
    void main(){
      float x=sin((uv.x*2.-1.)*1.307)/sin(1.307), h=uv.y*1.85;
      v=vec2(x,h);
      float z=.368*(1.-sqrt(1.-.932*x*x))/.739;
      vec3 p=vec3(.5*x*amp,h,z*amp+.085*h*h);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`);
  // Pool riêng. Mỗi chu kỳ thay điểm sinh, ô atlas chạy dọc chiều cao thẻ.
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

// Cùng mặt sau với currentFrag. Mỗi cột dừng trước mặt phẳng qua hero 1 m.
const wakeVert = `
varying vec2 v;
uniform float amp, mode, time;
void main(){
  float rush=1.+.3*(1.-smoothstep(.25,.39,time));
  float u=uv.x*2.-1., t=uv.y;
  float width=min(9.,amp*.26*rush);
  float x=u*mix(width,1.5,t)*.5;
  float f=2.*x/amp;
  float sag=.368*(1.-sqrt(1.-.932*f*f))/.739*amp;
  float start=sag+min(6.,.45*max(0.,mode-sag));
  float len=clamp(mode-start-1.,0.,9.);
  v=vec2(u,t*len);
  float y=.29-.24*u*u+.08*sin(4.*t+u*3.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,start+v.y,1.);
}`;
const wakeFrag = noise + `
void main(){
  float z=v.y, len=clamp(mode-min(6.,.45*mode)-1.,.01,9.);
  float t=z/len, u=v.x;
  float a=flow(vec2(9.*u,(z-8.*time)*.4));
  float b=flow(vec2(16.*u+3.,(z-14.*time)*.7));
  float warp=.26*(a-.5)+.13*(b-.5);
  float gain=0.;
  for(int i=0;i<5;i++){
    float k=float(i)-2.;
    float stop=.98-.063*abs(k)+.048*sin(3.8*k);
    float offset=u-.36*k+warp+.046*sin(6.*t+2.*k-time*4.);
    float tongue=1.-smoothstep(.045,.27+.12*(a-.5),abs(offset));
    gain=max(gain,tongue*(1.-smoothstep(stop-.37,stop,t)));
  }
  float root=smoothstep(0.,.78,z+.44*(a-.5)-.32*u*u);
  float rim=1.-smoothstep(.79,1.,abs(u)+max(0.,warp));
  float silk=smoothstep(.26,.74,.55*a+.45*b);
  float energy=(.24+.76*gain)*(.48+.52*silk);
  float rush=1.+.3*(1.-smoothstep(.25,.39,time));
  vec3 ice=mix(vec3(.5,.81,.99),vec3(.94,.97,1.),silk*gain);
  float power=${variant==="j2"?"1.45":"1.12"};
  gl_FragColor=vec4(min(vec3(.9),ice*energy*power*rush),fade*root*rim*(1.-smoothstep(.23,1.,t)));
}`;

// Biên sau A4 trong hệ của lưỡi. Chồng gốc vào vùng A4 đã bắt đầu tan.
// xa163n. Giữ tiết diện c7. Mép nóng cách mặt khuất một dải lam mỏng.
// Lớp này dùng màu nhân sẵn alpha để trừ bớt ánh sáng nền ở mặt vát.
const silverEdge = noise + `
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
  // Cú tổng ăn từ bụng ra hai sừng. mode chỉ chạy sau khung trúng cuối.
  float intact=1.-smoothstep(.06,.44,mode*1.5-u-.12*(grain-.5));
  float mask=taper*fade*intact;
  c=min(c,vec3(.9))+amp*vec3(.79,.97,1.)*edge*(.98+.05*sin(x*21.+time*48.));
  gl_FragColor=vec4(c*mask,mask*min(.92,.84*shade+.22*feather));
}`;

// Mỗi nhát mở một phía hoặc một nhóm trước. Các mốc chỉ điều khiển
// đuôi sau A4, tính bằng giây kể từ lúc rời tay. Trái/phải tính theo lưỡi.
//                  trễ    lệch bên   trễ ngoài   độ vươn
const surges = [
  [.040,  .028,  .080, 1.00], // ruột đẩy ra trước
  [.145, -.112,  .012,  .84], // từ phải sang trái
  [.177, -.023, -.158, 1.11], // hai vai bóc trước
  [.125,  .119,  .045,  .94], // quét từ trái
  [.058, -.035,  .222, 1.17], // luồng giữa dài, hai vai bung muộn
  [.030,  .010,  .018, 1.18], // tổng
] as const;

// Wide tongues below A4. The borrowed fire atlas supplies folds and breakup,
// never colour or geometry. Sample only inside the cell, including at the loop.
const flameWakeFrag = noise + `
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

const flameWakeVert = `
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
    // Lòng lửa mở cùng hai vai khi dây cung vượt cỡ nhát thường.
    width*=1.+.43*smoothstep(30.,41.6,amp);
    width*=(.66+.57*arch)*(1.-.73*u*u)*(1.+.11*sin(angle));
    float across=.5*amp*bend+open*(.10+.63*u)*smoothstep(.7,4.5,reach)*(.56+.39*key.y)*whip+x*width;
    float h=-.045+open*arch*(.14+.12*cos(angle+1.7*x)+.10*(1.-x*x));
    v=vec2(x,u);
    jet=vec2(16.*key.x,open*(.46+.35*core)*(middle?1.14:1.));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(side*across,h,start+u*reach,1.);
  }`;

function surgeLayer(geo: THREE.InstancedBufferGeometry, wind: boolean, index: number, order: number) {
  // Cùng trục với A4. Các cụm có bề rộng, gốc và độ trễ độc lập,
  // không dùng hai bản sao đối xứng. Một chương trình cho cả sáu nhát.
  const fire = blueFire && !wind;
  const layer = fire ? surface(geo, flameWakeFrag, 0, 1, order, flameWakeVert) : surface(geo, noise + `
    varying vec3 plume;
    uniform sampler2D ink;
    void main() {
      float x=v.x, u=v.y, seed=plume.x;
      float stage=u*3.9-time*(6.8+2.4*plume.z);
      float fold=flow(vec2(2.1*x+seed,stage));
      float body=flow(vec2(5.1*x+1.8*fold+seed,stage*1.22));
      float grain=n(vec2(15.*x+3.7*body+seed,stage*2.2));
      // Lát rộng giữ khối. Hai lát lệch chỉ bắt sáng ở nếp gấp.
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
      ${wind ? "a*=.70*smoothstep(.29,.63,body+.18*grain);" : ""}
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
      float root=${wind ? ".22+.106*floor(i*.5)" : ".068+.179*floor(i*.5)"}+.137*(key.x-.5);
      float lip=.368*(1.-sqrt(max(0.,1.-.932*root*root)))/.739*amp;
      float depth=min(6.,.45*max(0.,mode-lip));
      float start=lip+depth*(${wind ? ".235" : ".54"}+.21*key.y);
      float freeRun=max(0.,mode-start-1.45);
      float lag=max(.018,opening.x+opening.y*side+opening.z*root+.085*(key.z-.5));
      float sweep=smoothstep(lag,lag+.15+.11*key.x,time);
      float open=sweep*smoothstep(.1,3.1,freeRun);
      float reach=min(freeRun,opening.w*(${wind ? "4.5+4.4*key.y" : "7.8+5.8*key.y"}))*(.34+.66*sweep);
      float arch=sin(3.14159*u);
      float phase=key.z*6.283+time*(8.+4.*key.x)-6.*u;
      float roll=arch*((.38+.50*key.y)*sin(phase)+.28*sin(phase*1.71));
      float bend=${wind ? "root+(.12+.13*key.x)*u+.066*arch" :
        variant === "p2" ? "root*(1.-.78*u)+(.08+.14*key.z)*arch+.085*u*sin(5.6*u+key.x)" :
        "root*(1.-(.52+.28*key.z)*u)+(.03+.12*key.y)*arch"};
      float breadth=${wind ? ".62+.68*key.z" : variant === "p2" ? "2.35+1.70*key.x" : "1.98+1.48*key.x"};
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
  if (sweepFinish && index === 5) opening.w = 1.87;
  layer.mesh.material.uniforms.opening = { value: opening };
  layer.mesh.material.uniforms.stroke = { value: index };
  return layer;
}

// x bám mép sau A4. z luôn lùi, y nhấc phần giữa khỏi sàn. Hai đầu không đổi
// phía khi tốc độ thay đổi. Cùng một lưới cho hai bên, một lượt vẽ mỗi lớp.
function undertow(parent: THREE.Group, ink: THREE.Texture, index: number) {
  const deep = undertowDeep;
  const sheets = new THREE.PlaneGeometry(1,1,128,10);
  const paths = new THREE.PlaneGeometry(1,1,6,44);
  const make = (kind: "light"|"body"|"wind", order: number) => {
    const glow = kind === "light", wind = kind === "wind";
    const geo = glow ? sheets : new THREE.InstancedBufferGeometry();
    if (geo instanceof THREE.InstancedBufferGeometry) {
      geo.index = paths.index;
      geo.attributes = paths.attributes;
      geo.instanceCount = wind ? 14 : 10;
      if (surging) {
        const part = surgeLayer(geo, wind, index, order);
        part.mesh.material.uniforms.ink = { value: ink };
        parent.add(part.mesh);
        return part;
      }
    }
    const piece = surface(geo, noise + `
      varying float lane;
      uniform sampler2D ink;
      void main(){
        float u=v.y, x=v.x;
        float tick=time*(1.9+.37*fract(.713*lane));
        float a=flow(vec2(x*2.2+lane*6.,u*3.2-tick));
        float b=n(vec2(x*8.+a*2.+lane,u*7.-tick*2.1));
        float f=smoothstep(.0,.19,u)*(1.-smoothstep(.42,1.,u+.105*(b-.47)));
        ${glow ? `
        float light=(1.-smoothstep(.18,1.,abs(x)))*(.47+.53*a);
        gl_FragColor=vec4(.026,.41,.82,fade*.25*f*light);` : `
        float offset=x+.19*(a-.5)+.061*(b-.48);
        float line=.49+.34*u;
        float silk=texture2D(ink,vec2(.5+.23*offset,line)).a;
        float hem=texture2D(ink,vec2(.5+.83*(offset+.135*a-.05),line)).a;
        float gliss=texture2D(ink,vec2(.5+1.18*(offset-.16-.05*b),line)).a;
        float pulse=smoothstep(.26,.79,.93*a+.27*b);
        float fray=(1.-smoothstep(.24,.93,abs(x)))*smoothstep(.0,.09,u)*(1.-smoothstep(.71,1.,u));
        float split=1.-smoothstep(.51,.86,u+.27*(.55-a));
        float tip=bell((a+.2*b-.57)*7.);
        vec3 c=vec3(.025,.43,.87)*silk*(.17+.83*pulse)+vec3(.51,.86,.9)*hem*hem*(.27+.73*tip)
             +vec3(.17,.52,.78)*gliss*gliss*(.21+.79*b);
        float gain=${wind ? ".74" : deep ? ".93" : ".79"};
        gl_FragColor=vec4(min(c,vec3(.9)),gain*fade*fray*(.25+.75*split)*(.4+.6*f));`}
      }`, 0, 1, order, `
      varying vec2 v;
      varying float lane;
      uniform float time,amp,mode;
      float arc(float t){return .368*(1.-sqrt(max(0.,1.-.932*t*t)))/.739*amp;}
      void main(){
        float u=uv.y, crossAxis=2.*uv.x-1.;
        float i=${glow ? "0." : "float(gl_InstanceID)"};
        lane=i+${index}.0*11.;
        float side=mod(i,2.)*2.-1., j=floor(i*.5);
        float r=fract(lane*.618+.39);
        float phase=6.283*r+time*(8.+1.3*r)-5.*u;
        float z,x,h;
        ${glow ? `
        x=.46*amp*crossAxis;
        float lip=arc(crossAxis*.92);
        float depth=min(6.,.45*max(0.,mode-lip));
        z=lip+depth-2.6+u*(2.6+min(6.9,max(.0,mode-lip-depth-1.4)));
        h=.03+.28*sin(u*3.14159);` : `
        float root=${wind ? ".23+.112*j" : ".105+.177*j"}+.043*(r-.5);
        float lip=arc(root);
        float depth=min(6.,.45*max(0.,mode-lip));
        float begin=lip+depth*${wind ? ".30" : ".65"};
        float space=max(0.,mode-begin-1.28);
        float reach=min(space,${wind ? "5.2+2.7*r" : deep ? "8.8+3.6*r" : "6.5+2.8*r"});
        float scale=smoothstep(.15,3.8,space);
        float t=sin(3.14159*u);
        float wave=t*(.32+.28*r)*sin(phase);
        ${deep ? `wave+=t*${index % 2 ? "-1." : "1."}*side*(.44+.16*j)*sin(3.14*u+time*3.);` : ""}
        float curl=${wind ? "root+.21*u+.12*t" : deep ?
          "root*(1.-.79*u)+(.146+.065*root)*sin(5.95*u)*u+.11*t" :
          "root*(1.-.46*u)+.085*sin(6.*u)*t+.053*u"};
        float breadth=${wind ? ".32+.42*r" : "1.48+1.05*r"};
        float width=breadth*(.35+.78*t)*(1.-.84*u*u)*scale;
        x=side*(.5*amp*curl+wave+crossAxis*width);
        z=begin+u*reach;
        h=.08+scale*t*(.19+r*.68+.29*sin(phase+.65*crossAxis)+.21*crossAxis);
        `}
        v=vec2(crossAxis,u);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(x,h,z,1.);
      }`);
    piece.mesh.material.uniforms.ink={value:ink};
    parent.add(piece.mesh);
    return piece;
  };
  return {backdropGlow:make("light",9), backdropStrokes:make("body",11), backdropShear:make("wind",14)};
}

const fanVert = `
varying vec2 v;
uniform float amp,mode;
void main(){
  float f=(uv.x-.5)*1.99;
  float sag=.368*(1.-sqrt(1.-.932*f*f))/.739*amp;
  float start=sag+min(6.,.45*max(0.,mode-sag));
  v=vec2(f,uv.y*9.4-2.4);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(.5*f*amp,.24,start+v.y,1.);
}`;
const fanShader = noise + `
uniform sampler2D ink;
void main(){
  float x=v.x,z=v.y;
  float sag=.368*(1.-sqrt(1.-.932*x*x))/.739*amp;
  float gap=mode-sag-min(6.,.45*max(0.,mode-sag))-z;
  float rush=1.+.3*(1.-smoothstep(.25,.39,time));
  float t=max(z,0.)/7.;
  float a=flow(vec2(x*18.,z*.89-time*7.));
  float b=flow(vec2(x*43.+a,z*1.38-time*11.));
  float wave=sin(12.*time-1.55*z-5.*abs(x));
  float gate=fade*smoothstep(1.,2.,gap)*smoothstep(-2.35,-.24,z+.65*(a-.5))
    *(1.-smoothstep(.88,.995,abs(x)+.05*(b-.5)));
  // Các ngọn lông ngoài cuộn về tâm nhanh hơn phần bụng.
  float lane=7.*x*(1.+.34*t+.34*t*t)+7.+(.16*wave+.29*(a-.5)+.14*(b-.5))*(.36+t);
  float id=clamp(floor(lane),0.,13.);
  float len=3.+4.*hash(vec2(id,9.));
  float tip=1.-smoothstep(.29*len,len,z+.66*(b-.5));
  float u=(lane-id-.5)/(rush*(.71-.36*t));
  float grain=texture2D(ink,vec2(clamp(.5+.28*u,.01,.99),.14+.7*b)).a;
  float brush=1.-smoothstep(.03,1.,abs(u)+.14*(b-.5));
  float q=smoothstep(.18,.87,.57*a+.32*b+.2*grain);
  vec3 ice=mix(vec3(.50,.81,1.),vec3(.85,.96,1.),q*brush);
  `;
function fanLayers(parent: THREE.Group, ink: THREE.Texture) {
  const geometry=new THREE.PlaneGeometry(1,1,144,1);
  function layer(code:string, order:number){
    const part=surface(geometry,fanShader+code+"}",0,1,order,fanVert);
    part.mesh.material.uniforms.ink={value:ink};
    part.mesh.material.depthTest=rollMode === "B";
    parent.add(part.mesh);
    return part;
  }
  return {
    backdropGlow:layer(`
      float soft=(1.-smoothstep(.1,6.7,z))*(.6+.4*a);
      gl_FragColor=vec4(vec3(.51,.78,.9),.061*soft*gate*rush);`,10),
    backdropStrokes:layer(`
      float power=${variant==="k2"?".68":".53"};
      float pigment=(.105+.895*brush)*(.44+.56*q)*tip;
      gl_FragColor=vec4(min(vec3(.9),ice*power*rush*pigment),gate);`,14),
    backdropShear:layer(`
      float cell=abs(x)*amp*.5;
      float phase=fract(time*2.6+floor(cell/1.48)*.363+sign(x)*.23);
      float along=fract(cell/1.48);
      float cut=sin(along*3.14159)*sin(phase*3.14159);
      float across=(z+.74-3.6*phase-.54*along-.33*wave)/.46;
      float strand=texture2D(ink,vec2(.5+.28*across,.17+.63*along)).a;
      gl_FragColor=vec4(vec3(.74,.87,.9),gate*.38*cut*(.28+.72*strand)*(1.-smoothstep(.1,1.,abs(across))));`,15)
  };
}

// Mặt nạ trace_06 dựng dọc, mỗi đoạn đường dùng một lát.
const grooveFrag = `
  uniform sampler2D stone;
  uniform sampler2D uMap;
  varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
  void main(){
    ${variant==="l2"?`
    float v=mix(vTint.y,vTint.z,vUv.y);
    float grain=texture2D(stone,vec2(.45+.1*vUv.x,fract(v*.21))).r;
    float u=vUv.x-.5+.055*grain;
    vec4 texel=texture2D(uMap,vec2(.5+u*.181,.45+.1*fract(v*.31)));`:`
    vec4 texel=texture2D(uMap,vec2(.5+(vUv.x-.5)*.105,.45+.10*vUv.y));`}
    float edge=smoothstep(.03,.57,texel.a*texel.r);
    vec3 lip=mix(vec3(.15,.19,.24),vec3(.90,.88,.81),vTint.x);
    ${variant==="l2"?`
    float core=texture2D(uMap,vec2(.5+u*.64,.5)).a;
    lip=mix(lip,vec3(.18,.20,.24),core*(.82-.36*vTint.x));
    lip+=vec3(.12,.10,.065)*grain*vTint.x;`:""}
    gl_FragColor=vec4(lip,edge*vAlpha*(.42+.58*vTint.x));
  }`;

// Lưỡi đứng. u đi từ chân đến đỉnh, v đo từ cạnh cắt về phía đuôi.
// Hai đầu có độ lùi khác nhau để nhánh trên vẫn dài ở góc nhìn 55°.
const sole = .075, crown = 9.82, heel = 5.9;
const openCut = (s:number) => .28 + .72 * ease(s / .235);
const cutDepth = (s:number) => .29 + .71 * ease(s / .31);
const footY = (w:Wave,s:number) => sole + Math.max(0,w.hand.y-1.1) * fade(s,0,.085);

function standingEdge(p:THREE.Vector3,u:number,side:number,cross:boolean) {
  const arc=4*u*(1-u);
  const x=side ? side*((u-.5)*(cross?12.6:12.8) - arc*(cross?.36:1.32)) : -3.18*arc;
  return p.set(x,crown*u,heel*(1-u)**3+(cross?.53:.88)*u**4);
}

// Hai mặt gặp nhau ở cạnh sắc. Dòng khí tách ra phía sau sống lưỡi.
function uprightMesh(side:number,cross:boolean,wind:boolean) {
  const geo=new THREE.BufferGeometry(), xyz:number[]=[], uv:number[]=[], idx:number[]=[];
  const p=new THREE.Vector3(), sign=side||1;
  const strips=wind?13:2, n=112, m=wind?1:14;
  for(let j=0;j<strips;j++){
    const start=xyz.length/3, seed=rnd(13*j+71);
    for(let i=0;i<=n;i++){
      const f=i/n, u=wind && j>=3 ? .5+(j%2?1:-1)*(.47-.26*seed)*f + (1-f)*(.16-rnd(j+17)*.32) : f;
      standingEdge(p,u,side,cross);
      const arc=Math.pow(Math.max(0,4*u*(1-u)),.74), bulge=Math.sin(Math.PI*f);
      for(let k=0;k<=m;k++){
        const v=k/m;
        if(wind){
          // Nét trên sống và các dải gió bóc khỏi hai sừng, cùng một lượt vẽ.
          const peel=j<3 ? [-.34,.72,1.48][j]!*arc : (1-f)*(1.7+4.6*seed)+.35*arc;
          const curl=j<3 ? 0 : (rnd(j+41)-.5)*2.6*bulge*bulge + (j%2?1:-1)*1.35*bulge;
          const width=(v-.5)*(.34+.81*seed)*bulge;
          xyz.push(p.x+sign*((side?.30:.7)*peel+curl+width*(side?.32:1)),p.y,
            p.z+peel+width+.19*bulge*Math.sin(7*f+j));
          uv.push(f+j*2,v);
        }else{
          // Tiết diện vát nổi ở 1/4 bề dày, thu nhọn về hai sừng.
          const rib=(j?1:-1)*.42*Math.sin(Math.PI*Math.sqrt(v));
          const back=(cross?4.5:5.35)*v;
          xyz.push(p.x+sign*arc*((side?.83:3.25)*v+rib),p.y,
            p.z+arc*(back*(side?1:.38)-rib*.44));
          uv.push(u,v);
        }
        if(i && k){
          const b=start+i*(m+1)+k,a=b-m-1;
          idx.push(a-1,a,b,b,b-1,a-1);
        }
      }
    }
  }
  geo.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  return geo;
}

const uprightFrag=noise+`
void main(){
  float u=v.x,d=v.y, arc=4.*u*(1.-u);
  float life=smoothstep(0.,.045,arc)*fade;
  float center=1.-mode*.48*exp(-90.*(u-.5)*(u-.5));
  float phase=u*9.-time*2.8;
  float eddy=d+.045*sin(phase+4.*d)+.024*sin(19.*u+3.*time-5.*d);
  float streak=flow(vec2(u*6.-time*2.4,eddy*14.-time*2.1));
  float wash=flow(vec2(11.*u+time,eddy*4.-time*2.9));
  float veil=1.-smoothstep(.25,.95,d+.52*(.52-wash));
  if(amp<0.){
    gl_FragColor=vec4(.006,.047,.115,life*veil*.62*center);
    return;
  }
  float aa=max(.002,fwidth(d)*.58);
  float blade=1.-smoothstep(.018,.032+aa,d);
  float vein=bell((eddy-.19-.075*sin(phase))/.019)+.58*bell((eddy-.42-.09*cos(phase*1.7))/.012);
  float fibres=smoothstep(.54,.78,streak)*(.22+wash);
  vec3 color=vec3(3.7,4.1,4.5)*blade+vec3(.19,.72,1.16)*exp(-14.*d);
  color+=vec3(.012,.31,.78)*veil*(.23+.7*streak+.36*wash);
  color+=vec3(.26,.87,1.2)*(fibres*1.95+vein*.87)*veil;
  color+=vec3(.46,.91,1.3)*bell((d-.085)/(.007+aa))*(.28+wash);
  gl_FragColor=vec4(color,life*center*.72);
}`;
const splitWind=noise+`
void main(){
  float j=floor(v.x*.5), u=v.x-2.*j;
  float pulse=sin(3.14159*u);
  float t=time*(1.4+.08*j);
  float ink=flow(vec2(8.*u+t*2.,j*19.+v.y*.9));
  float stripe=(v.y-.5)+.13*sin(11.*u+t+j);
  float blade=bell(stripe/.076)+.21*bell(stripe/.32);
  float a=pulse*blade*smoothstep(.27,.63,ink)*fade;
  gl_FragColor=vec4(vec3(.42,.88,1.25),a*(j<3.?1.45:.72));
}`;

class StandingCut {
  readonly base:ReturnType<typeof surface>;
  readonly edge:ReturnType<typeof surface>;
  readonly wind:ReturnType<typeof surface>;
  readonly side:number;
  constructor(parent:THREE.Group,roll:number,readonly cross:boolean){
    this.side=Math.abs(Math.cos(roll))<.01?0:Math.sign(roll);
    const shape=uprightMesh(this.side,cross,false);
    this.base=surface(shape,uprightFrag,+cross,-1,9);
    this.base.mesh.material.blending=THREE.NormalBlending;
    this.edge=surface(shape,uprightFrag,+cross,1,12);
    this.wind=surface(uprightMesh(this.side,cross,true),splitWind,0,1,14);
    parent.add(this.wind.mesh);
  }
  show(w:Wave,b:Blade,s:number,gain:number) {
    const size=openCut(s);
    b.group.visible=gain>0;
    b.group.position.y=footY(w,s);
    b.group.scale.set(size,size,cutDepth(s));
    for(const part of [this.base,this.edge,this.wind]){
      part.uniforms.fade.value=gain;
      part.uniforms.time.value=s+w.index*.43;
    }
  }
}

// Vân đá và mép vỡ lấy từ ảnh nứt. Chiều dọc dùng mét thế giới qua từng đoạn.
const faultFrag=`
  uniform sampler2D stone;
  varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
  void main(){
    float along=mix(vTint.y,vTint.z,vUv.y), heat=vTint.x;
    vec2 uv=vec2(vUv.x,fract(along*.17));
    float crack=texture2D(stone,uv).r;
    float rock=texture2D(stone,vec2(.45+uv.x*.12,fract(.07*along))).r;
    float d=abs(uv.x-.5+.05*rock+.018*sin(5.6*along)+.012*cos(8.2*along));
    float lip=.13+.07*crack+.035*rock+.022*sin(3.8*along)*sin(8.2*along)+.012*cos(2.1*along);
    float edge=1.-smoothstep(lip,lip+.075+.16*crack,d);
    float light=exp(-34.*abs(d-lip))+.75*crack;
    vec3 c=mix(vec3(.011,.018,.032),vec3(.105,.124,.147),smoothstep(.06,.18,d));
    c+=vec3(.24,.29,.34)*light+heat*(vec3(.36,1.27,1.88)*light+vec3(.1,.43,.67)*exp(-18.*d));
    gl_FragColor=vec4(c,vAlpha*edge*(.75+.25*heat));
  }`;
class Blade {
  standing?:StandingCut;
  readonly group = new THREE.Group();
  readonly body:ReturnType<typeof surface>;
  readonly shell:ReturnType<typeof surface>;
  readonly echoes:ReturnType<typeof surface>[];
  constructor(readonly rollRad:number, shared?:Blade, cross=false) {
    if(standing){
      this.standing=new StandingCut(this.group,rollRad,cross);
      this.body=this.standing.edge;
      this.shell=this.standing.base;
      this.echoes=[];
      return;
    }
    this.body=surface(crescent(), horizontal ? silverEdge : bladeFrag, 0, 5, 12);
    if(horizontal){
      this.body.mesh.material.blending=THREE.NormalBlending;
      this.body.mesh.material.premultipliedAlpha=true;
    }
    this.shell=surface(crescent(true), bladeFrag, 1, .34, 10);
    this.echoes=this.strengths.map(a=>surface(this.body.mesh.geometry,bladeFrag,boosted?0:2,a,9));
    if(shared){
      this.body.mesh.geometry=shared.body.mesh.geometry;
      this.shell.mesh.geometry=shared.shell.mesh.geometry;
      this.echoes.forEach(e=>e.mesh.geometry=shared.body.mesh.geometry);
    }
  }
  get tilt(){return rollMode==="C" ? Math.PI/10 : this.rollRad;}
  fan?: ReturnType<typeof fanLayers>;
  wake = waking && !tailLab ? surface(new THREE.PlaneGeometry(1,1,48,28),wakeFrag,0,1,15,wakeVert) : null;
  fire?: ReturnType<typeof rimFire>;


  flow?: Slipstream;
  tail?: ReturnType<typeof pressure>;
  water = legacy ? surface(new THREE.PlaneGeometry(1, 1), waterFrag, 0, 1, 4, waterVert) : null;
  hero = new THREE.Vector2();
  strands = !legacy
    ? []
    : Array.from({ length: 4 }, (_, i) =>
        surface(new THREE.PlaneGeometry(1, 1, 8, 92), weaveFrag, i, 1, 11, weaveVert),
      );
  strengths = boosted ? [.35, .22, .12] : [.45, .25, .12, .065];

}
class Wave extends Blade {
  readonly twin?:Blade;
  readonly blades:Blade[];
  sounded=false;
  hit = new Set<number>();
  hand = new THREE.Vector3();
  tip = new THREE.Vector3();
  previous = new THREE.Vector3();
  lastAngle = NaN;
  distance = 0;
  readonly last: boolean;
  readonly giant: boolean;
  readonly end: number;
  // Dư ảnh, gió, gốc lửa, ánh sàn và va chạm đều lấy cùng dây cung ở tuổi t.
  widthAt(t: number) {
    if (!this.giant) return span(t, this.last);
    return 41.6 - (rising ? 41.6 - START : 35.8) * (1 - sat(finalRun(t) / 20)) ** 2;
  }
  readonly dx: number;
  readonly dz: number;
  readonly t0: number;
  readonly slot: string;
  constructor(
    readonly index: number,
    readonly angle: number,
  ) {
    super(THREE.MathUtils.degToRad(sequence ? cuts[index]! : Number(forced)),undefined,sequence && index===5);
    this.last = index === 5;
    this.giant = sweepFinish && this.last;
    this.end = this.giant ? 1.42 : this.last ? .45 : 1.19;
    if(sequence && this.last) this.twin=new Blade(-this.rollRad,this,true);
    this.blades=this.twin?[this,this.twin]:[this];
    this.dx = Math.sin(angle);
    this.dz = -Math.cos(angle);
    this.t0 = (index + 1) * 0.85 + (index === 5 ? LATE : 0);
    this.slot = index % 2 ? "k4" : "k1";
    if(this.twin){
      const b=this.twin;
      b.group.rotation.y=-angle;
      b.group.add(b.body.mesh,b.shell.mesh,...b.echoes.map(e=>e.mesh));
    }
    this.group.rotation.y = -angle;
    for (const part of [this.body, this.shell, ...this.strands, ...this.echoes]) this.group.add(part.mesh);
    if (this.wake) {
      this.wake.mesh.material.depthTest=false;
      this.group.add(this.wake.mesh);
    }
    if (!this.water) return;
    this.group.add(this.water.mesh);
    this.water.mesh.visible = false;
    this.water.mesh.material.uniforms.veinScale = { value: 1.75 };
    this.water.mesh.material.uniforms.edgeGain = { value: 0.35 };
    this.water.mesh.material.uniforms.hero = { value: this.hero };
    this.water.mesh.rotation.x = -Math.PI / 2;
  }
}

// t1 · Mỗi dải chảy từ sườn về tay. Trục u hướng ra ngoài nên pha vân
// tăng theo thời gian. Hai mép nâng khác cao độ, chừa khoảng trống trước thân.
function drawIn(ink: THREE.Texture) {
  const geo = new THREE.PlaneGeometry(1, 1, 72, 8);
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { ink: { value: ink }, power: { value: 0 }, gain: { value: 0 } },
    vertexShader: `
      varying vec2 v;
      varying float band;
      uniform float power;
      void main() {
        v=uv;
        float i=float(gl_InstanceID), side=mod(i,2.)*2.-1.;
        band=floor(i*.5);
        float u=v.x, width=1.-.23*band;
        float phase=i*2.37+power*5.+u*4.;
        float curl=(.48+.17*band)*sin(phase);
        float span=(3.9+6.7*power)*(.92+.11*cos(i*4.));
        float depth=(v.y-.5)*width*(1.2+2.4*power)*(.44+sin(u*3.14));
        float x=side*(.17+u*span);
        float y=.1+u*(.46+curl+.24*band)+depth*.28;
        float z=-.56+u*u*(2.8-.84*band)+u*(curl+band*.38)-depth;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,z,1.);
      }`,
    fragmentShader: noise + `
      uniform sampler2D ink;
      uniform float power,gain;
      varying float band;
      void main(){
        float u=v.x, a=u*5.+power*6.5+band*11.;
        float wave=flow(vec2(a,3.*v.y+band));
        float x=v.y-.5+.22*(wave-.5);
        float body=texture2D(ink,vec2(.5+.34*x,.25+.51*u)).a;
        float lip=texture2D(ink,vec2(.5+1.46*x,.39+.32*u)).a;
        float thread=texture2D(ink,vec2(.5+2.4*(x-.09*wave-.052),.52)).a;
        float pulse=smoothstep(.29,.78,wave+.27*sin(a*3.));
        float mask=smoothstep(0.,.072,u)*(1.-smoothstep(.42,1.,u+.21*(.5-wave)));
        mask*=1.-smoothstep(.33,.5,abs(v.y-.5));
        vec3 gas=vec3(.012,.32,.9)*body*(.19+.85*pulse);
        vec3 core=vec3(.39,.81,1.)*(lip*lip*(.25+2.15*pulse)+thread*pulse);
        gl_FragColor=vec4(gas+core,gain*mask/(1.+.7*band));
      }`,
  }), 8);
  mesh.material.forceSinglePass = true;
  mesh.renderOrder = 12;
  mesh.visible = mesh.frustumCulled = false;
  return mesh;
}

// w1 · Lửa lam xoáy từ xa dồn về tay. Thân chính là một phễu lửa liền khối, vành ngoài
// co lại khi nén. Các tia mảnh trượt vào tay trên cùng đường xoắn. Một thẻ làm lõi ở tay.
function vortexIn(ink: THREE.Texture) {
  const count = 22;
  const geo = new THREE.PlaneGeometry(1, 1, 72, 12);
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ink: { value: ink }, power: { value: 0 }, gain: { value: 0 }, lift: { value: 1 } },
    vertexShader: `
      uniform float power,lift;
      varying vec2 v;
      varying vec4 flux; // loại, độ đậm, mầm, độ gần tay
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
          c.xy+=(uv-.5)*size;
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
          // Vân gần như không đổi dọc đường xoắn, chảy vào tâm theo nhịp nén.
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
          // Lõi nén: vỏ lửa cuộn, lòng thoáng để còn thấy hero.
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

// Mỗi cung là một đoạn mép lưỡi đã đi qua, đóng đinh vào tọa độ sân.
// Tuổi lưỡi, hai đầu trên dây cung, bề rộng vân, độ đậm, thời gian nguội.
const imprints = [
  [.39, -.96, .94, 6.9, 1, 2.56],
  [.335, -.87, -.28, 2.4, .63, 1.62],
  [.43, .13, .85, 3.2, .7, 1.93],
  [.232, -.78, .06, 3.8, .61, 1.82],
  [.285, -.16, .54, 2.8, .38, 1.49],
  [.538, -.85, -.13, 4.3, .65, 2.13],
  [.5, .29, .93, 3.9, .46, 1.92],
] as const;

function sweepImprint(w: Wave, ink: THREE.Texture, split: THREE.Texture, fork: THREE.Texture) {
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

// u1 · Đất bén lửa lam thành từng cụm nhỏ sau khi mép lưỡi đi qua.
// Vân lấy từ clip lửa đất Dragonhold, chỉ dùng độ sáng. Màu theo lửa r1.
// Một lượt vẽ cho cả ba loại: 0 lưỡi lửa đứng, 1 dải cháy nằm dọc cung, 2 ánh hắt sàn.
function groundBlaze(w: Wave, atlas: THREE.Texture) {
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
    // Mỗi cụm có một thân lửa rộng, vài thân phụ thấp hơn gối lên nhau.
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
  // Phần lớn bám các vệt chém, cỡ và khoảng hở lệch nhau. Số còn lại rơi rải rác.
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
    varying vec4 burn; // độ cháy, loại, mầm, độ đậm
    float cellAt(vec2 p, float frame) {
      frame=mod(frame,32.);
      vec2 cell=vec2(mod(frame,8.),3.-floor(frame/8.));
      vec2 edge=smoothstep(vec2(0.),vec2(.03),min(p,1.-p));
      vec3 c=texture2D(atlas,(cell+clamp(p,.01,.99))/vec2(8.,4.)).rgb;
      return dot(c,vec3(.36,.52,.12))*edge.x*edge.y;
    }
    // Clip gốc cháy chéo. Xoay trục cháy về phương đứng, bỏ chân chẻ đôi.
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
        // Đỉnh ngọn là đường gấp khúc luôn đổi: nhiều lưỡi chung một gốc.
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
      // Ngọn lam sẫm, thân lam sáng, lõi sát đất trắng ngả lam như lưỡi.
      vec3 ice=mix(vec3(.003,.125,.46),vec3(.006,.50,.93),clamp(.22+.62*deep+.42*(grain-.5),0.,1.));
      ice=mix(ice,vec3(.34,.95,1.04),core*(.42+.58*grain));
      ice+=vec3(.52,.62,.60)*core*core*grain*grain;
      float gain=burn.w*fade;
      vec3 light=ice*body*(.70+.46*grain)+vec3(.003,.15,.35)*fringe*(1.-.5*body);
      gl_FragColor=vec4(light*gain,body*gain*(.50+.26*deep));
    }`, 0, 1, 10, `
    attribute vec4 at,shape,life;
    uniform float time,mode;
    varying vec2 v;
    varying vec4 burn;
    void main(){
      v=uv;
      float age=time-life.x, t=age/life.y, kind=shape.z;
      // Bùng nhanh quá cỡ một chút, giữ cháy, rồi thấp dần tới tắt.
      float rise=smoothstep(0.,.13,age);
      float live=age<0.||t>1.?0.:rise*(1.-smoothstep(.40,1.,t));
      float flare=1.+.42*exp(-pow((age-.14)/.12,2.));
      float beat=1.+mode*.10*sin(time*11.+shape.w*3.)+mode*.06*sin(time*19.+shape.w);
      burn=vec4(live,kind,shape.w,life.z);
      vec3 p=vec3(at.x,at.y,at.z);
      vec2 c=uv-.5;
      if(kind<.5){
        vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 lens=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        vec3 tall=normalize(mix(vec3(0.,1.,0.),lens,.42));
        float h=shape.y*(.34+.66*sqrt(live))*flare*beat;
        float bend=mode*.16*uv.y*uv.y*sin(time*5.3+shape.w*2.);
        p+=right*(c.x*life.w*shape.x*(.8+.2*live)+bend*shape.y)+tall*uv.y*h;
      } else {
        vec2 d=kind>1.5?vec2(c.x*shape.x,c.y*shape.y):vec2((uv.y-.5)*shape.x*life.w,c.x*shape.y);
        d*=.55+.45*rise;
        float co=cos(at.w), si=sin(at.w);
        p.x+=co*d.x+si*d.y; p.z+=-si*d.x+co*d.y;
      }
      if(live<=0.) p=vec3(0.,-50.,0.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`);
  const mat = part.mesh.material;
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  Object.assign(mat.uniforms, { atlas: { value: atlas } });
  part.mesh.visible = false;
  return { ...part, seats };
}

const tex = "../tex/",
  fs = "flying-sword-v3/",
  white = fs + "recolor/",
  rings = fs + "rings-v1/",
  cf = "metal/cut-flash/";
const art = {
  hand: tex + "light_01.png",
  star: tex + "star_05.png",
  dot: tex + "star_06.png",
  spark: tex + "spark_05.png",
  mist: tex + "smoke_04.png",
  dust: tex + "smoke_01.png",
  slash: tex + "slash_03.png",
  ash: tex + "scorch_02.png",
  pool: "frost-lance-demo2d/d2-ground-glow.png",
  g1: "metal/crescent-v6/v6-ground-g1.v1.png",
  spray: "metal/metal-cb-sparks.atlas.png",
  glitter: "metal/metal-sparkle.atlas.png",
  wind: "wind/wind-slash-arc.atlas.png",
  flash: cf + "cut-flash-lens-0.v1-alpha.png",
  lens: cf + "cut-flash-lens-1.v1-alpha.png",
  x0: cf + "cut-flash-x-0.v1-alpha.png",
  x1: cf + "cut-flash-x-1.v1-alpha.png",
  shard: cf + "cut-shards.v1-alpha.png",
  a: rings + "shockring-a.v1.png",
  b: rings + "shockring-b.v1.png",
  c: rings + "shockring-c.v1.png",
  d: rings + "shockring-d.v1.png",
  cloud: rings + "dustring-a.v1.png",
  shine: white + "glint-white.png",
  rays: white + "rays-white.png",
  branch: white + "crack-f.v1-white.png",
  halo: tex + "light_01.png",
  crack: white + "crack-a.v1-white.png",
  crackB: white + "crack-b.v1-white.png",
  crackE: white + "crack-e.v1-white.png",
  burst: white + "metal-big-burst-v2-white.atlas.png",
  plume: "metal-ult/explosion-01-nofire.atlas.png",
  smoke: "metal-ult/explosion-01-nofire.atlas.png",
  flare: "metal-ult/rays.png",
  scar: "metal-ult/impact-crack-b.png",
  core: "metal-components/core-burst.v1-try2.alpha.png",
};
type Part = keyof typeof art;
const grids: Partial<Record<Part, [number, number, number]>> = {
  spray: [8, 4, 24],
  glitter: [8, 8, 48],
  wind: [8, 8, 39],
  burst: [8, 4, 32],
  plume: [5, 5, 25],
  smoke: [5, 5, 25],
};
const blue = [0.15, 0.7, 0.9] as const,
  pearl = [0.78, 0.89, 0.9] as const,
  grey = [0.41, 0.49, 0.58] as const,
  dark = [0.018, 0.026, 0.044] as const;
const up = new THREE.Vector3(0, 1, 0),
  flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

function audit() {
  return {
    hits: 0,
    kills: 0,
    thrown: 0,
    finT: 0,
    slam: [] as { t: number; hitstopMs: number; px: number; seconds: number }[],
    blades: fan.map(() => ({ angleDeg: 0, maxTurnDeg: 0, hits: 0, samples: 0, cracks: 0 })),
  };
}
export class CrescentBarrageV7 {
  readonly look = {
    flow: firstPass ? 1 : 1.16,
    halo: firstPass ? 1 : 1.04,
    cloudScale: firstPass ? 1 : 0.72,
    cloudGain: firstPass ? 1 : 1.04,
    light: 0.78,
    mist: 0.94,
    spark: 1.08,
    water: 1,
    vein: 1.75,
    edge: 0.35,
    plume: 1,
    wake: 1,
    flare: 1.23,
  };
  active = false;
  ready = false;
  error = "";
  clock = 0;
  audit = audit();
  private groove = new THREE.Group();
  private chips:THREE.InstancedMesh[]=[];
  private chipMatrix=new THREE.Matrix4();
  private chipScale=new THREE.Vector3();
  private cutPools:Partial<Record<Part|"trace",StarInst>>={};
  private rocks = new CleaveRocks();
  private nextFlash = 0;
  private tick = -1;
  private readonly slots = new Float64Array(16);
  private readonly thrust = new THREE.Group();
  private readonly hitAura = new THREE.Group();
  private groundPools: Partial<Record<Part,StarInst>> = {};
  private extras = {} as Record<"fall"|"dustRing"|"cone"|"heel"|"speed"|"twinkle"|"slash"|"gust"|"ripple"|"chips"|"glint", StarInst>;
  private extra(key: keyof typeof this.extras, parent: THREE.Group, map: THREE.Texture, count: number) {
    const dust = key === "heel" || key === "dustRing";
    const pool = new StarInst(parent, "v7-"+key, count, dust ? "normal" : "add", pearl,
      dust ? 6 : jet ? 16 : key === "ripple" ? 5 : 14, .9);
    pool.attach(map, { cols:1, rows:1, frames:1, fps:0 });
    const mat = pool.mesh.material;
    mat.forceSinglePass = true;
    if (key === "slash" || key === "gust" || key === "cone" || key === "speed" || key === "chips") {
      // Trục +V đi tới mũi. Chỉ phần mũi của hạt vượt ngưỡng bloom.
      const particle = key === "speed" || key === "chips";
      if (key === "slash") mat.vertexShader = mat.vertexShader.replace("vec4(position, 1.0)",
        "vec4(position.x*(1.-.92*uv.y),position.yz,1.)");
      mat.fragmentShader = `
        uniform sampler2D uMap; varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
        void main(){
          float u=1.-vUv.y,x=vUv.x-.5,y=.49+.44*u;
          float body=texture2D(uMap,vec2(.5+.32*x,y)).a;
          float edge=texture2D(uMap,vec2(.5+1.6*x,y)).a;
          float vein=texture2D(uMap,vec2(.5+2.*(x-.15*u),y)).a;
          float head=1.-smoothstep(.04,.36,u);
          float mask=smoothstep(0.,.06,u)*(1.-smoothstep(.63,1.,u))*smoothstep(.0,.17,.5-abs(x));
          vec3 c=vTint*(body*.78+.24*vein)+vec3(.98,.99,1.)*edge*edge*(${particle ? ".1+3.8*head" : key==="slash" ? "4.2+head" : "2.45"});
          gl_FragColor=vec4(c,vAlpha*mask);
        }`;
    }
    if ((jet || sweepFinish) && key==="cone") {
      mat.uniforms.age={value:0};
      mat.fragmentShader = noise + `
        uniform sampler2D uMap; uniform float age;
        varying vec2 vUv; varying float vAlpha;
        void main(){
          float u=vUv.y, x=vUv.x-.5;
          float r=n(vec2(x*7.,u*9.-age*13.));
          x=(x+.09*(r-.5))/(1.-.76*u*u);
          float y=.49+.39*u;
          float body=texture2D(uMap,vec2(.5+.32*x,y)).a;
          float edge=texture2D(uMap,vec2(.5+1.6*x,y)).a;
          float detail=texture2D(uMap,vec2(.5+2.*(x-.15*u),y)).a;
          float a=(1.-smoothstep(.19,.49,abs(x)))*smoothstep(.0,.16,u)
            *(1.-smoothstep(.39,.91,u+.19*(r-.5)));
          vec3 c=mix(${sweepFinish ? "vec3(.13,.49,.89)" : "vec3(.81,.76,.67)"},vec3(.5,.72,.84),u)*(.77+.23*body);
          gl_FragColor=vec4(c+.37*edge*edge,vAlpha*a*(.42+.34*r+.24*detail));
        }`;
    }
    if(jet && key==="slash") mat.fragmentShader=mat.fragmentShader.replace("4.2+head","1.05+.6*head");
    if(jet && key==="ripple") mat.fragmentShader=`
      uniform sampler2D uMap; varying vec2 vUv; varying float vAlpha;
      void main(){
        vec4 light=texture2D(uMap,vUv);
        gl_FragColor=vec4(.41,.49,.54,vAlpha*light.a*(.67+.33*light.g));
      }`;
    this.extras[key] = pool;
    this.pools.push(pool);
  }
  // Chỉ dựng các mesh cũ khi mở đối chứng &cv=c7.
  private oldBurst = legacy ? this.makeC7Burst() : null;
  private makeC7Burst() {
    const surge = surface(new THREE.PlaneGeometry(1, 1, 6, 56), surgeFrag, 0, 1, 12, surgeVert);
    const ray = surface(new THREE.PlaneGeometry(), rayFrag, 0, 1, 14, rayVert);
    const rays = new THREE.InstancedMesh(ray.mesh.geometry, ray.mesh.material, 10);
    const jets = new THREE.InstancedMesh(surge.mesh.geometry, surge.mesh.material, 18);
    jets.frustumCulled = rays.frustumCulled = false;
    jets.renderOrder = 12;
    rays.renderOrder = 14;
    return { surge, ray, rays, jets };
  }
  group = new THREE.Group();
  private rise: MoonRise | null = null;
  private gather?: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private imprint?: ReturnType<typeof sweepImprint>;
  private blaze?: ReturnType<typeof groundBlaze>;
  private handSlash = rollMode === "C" ? surface(crescent(), bladeFrag, 0, 5, 12) : null;
  private waves = fan.map((a, i) => new Wave(i, (a * Math.PI) / 180));
  private cards = {} as Record<Part, StarInst>;
  private pools: StarInst[] = [];
  private origin = new THREE.Vector3();
  private center = new THREE.Vector3();
  private hand = new THREE.Vector3();
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private scratch = new Int32Array(1024);
  private impacts = Array.from({ length: 512 }, () => ({
    t: -10,
    giant: false,
    crack: 0,
    flash: -10,
    delay: 0,
    aura: false,
    x: 0,
    y: 0,
    z: 0,
    big: false,
    angle: 0,
    key: 0,
  }));
  private queued = false;
  private seed = 0;
  private flesh = -1;
  private finishDistance = 14;
  constructor(
    parent: THREE.Object3D,
    private host: CrescentV4Host,
    base: string,
    readonly reduced: boolean,
  ) {
    if (surging) {
      // Giữ nguyên sweep và lực. Thân lóe lam thép trong ba khung,
      // nhường trắng cho vết cắt. Các host cũ vẫn chỉ cần bốn đối số.
      const blow: (i: number, dx: number, dz: number, power: number, color?: number, seconds?: number) => boolean =
        host.blow.bind(host);
      this.host = { ...host, blow: (i, dx, dz, power) =>
        blow(i, dx, dz, power, 0x123655, reduced ? .034 : .05) };
    }
    if (this.oldBurst) this.group.add(this.oldBurst.jets, this.oldBurst.rays);
    parent.add(this.group);
    if (rising) this.rise = new MoonRise(this.group, host as unknown as MoonHost, reduced);
    this.group.name = "crescent-barrage-v7";
    this.group.visible = false;
    for (const w of this.waves) for(const b of w.blades) this.group.add(b.group);
    if(cutting){
      this.group.add(this.groove);
      this.groove.visible=params.get("groove")!=="0";
    }
    if (this.handSlash) {
      this.handSlash.mesh.scale.setScalar(6);
      this.handSlash.uniforms.fade.value = .6;
      this.group.add(this.handSlash.mesh);
    }
    const loader = gameImages;
    // Both loaders run concurrently. Share the rim texture once it is ready.
    const flameAtlas = { value: null as THREE.Texture | null };
    const assets = (Object.keys(art) as Part[]).filter((key) => legacy || key !== "g1");
    Promise.all([
      ...(burning && !standing ? [Promise.all([loader.loadAsync(base+"fire/dragonhold-flame-trail.atlas.png"),
        loader.loadAsync(base+art.star)]).then(([atlas,star])=>{
          flameAtlas.value=atlas;
          atlas.generateMipmaps=false;
          atlas.minFilter=THREE.LinearFilter;
          for(const w of this.waves) if(horizontal || !w.last || w.twin) for(const b of w.blades) b.fire=rimFire(atlas,star,b.group);
        })] : []),
      ...(legacy
        ? []
        : [
            sweepFinish ? undefined : this.rocks.prepare(this.group, base.replace(/vfx\/$/, "models/stress-props/")),
            loader.loadAsync(base + tex + "trace_06.png").then((map) => {
              if (sweepFinish) {
                // Không bật jet/boosted cho năm nhát r1. Dùng lại đúng các kho
                // cho luồng ở tay, vệt tốc độ và tia xuôi chiều sau va chạm.
                this.group.add(this.thrust, this.hitAura);
                this.extra("cone", this.thrust, map, 10);
                this.extra("speed", this.thrust, map, 48);
                this.extra("chips", this.hitAura, map, 1024);
              }
              if (boosted) {
                this.group.add(this.thrust, this.hitAura);
                this.extra("cone", this.thrust, map, jet ? 10 : 4);
                this.extra("speed", this.thrust, map, 240);
                this.extra("slash", this.hitAura, map, 16);
                this.extra("gust", this.hitAura, map, 32);
                this.extra("chips", this.hitAura, map, 512*(jet ? 20 : 16));
              }
              if(waking) {
                  this.extra("speed", this.group, map, 240);
                  this.extras.speed.mesh.renderOrder=16;
              }
              if(cutting){
                const strip=new StarInst(this.groove,"v7-cut-trace",640,"normal",pearl,5);
                strip.mesh.material.forceSinglePass=true;
                strip.mesh.material.fragmentShader=standing?faultFrag:grooveFrag;
                strip.attach(map,{cols:1,rows:1,frames:1,fps:0});
                this.pools.push(strip);
                this.cutPools.trace=strip;
              }
              for (const wave of this.waves) for(const w of wave.blades) {
                if(standing)continue;
                if(horizontal) {
                  w.fan=undertow(w.group,map,wave.index);
                  if (blueFire) w.fan.backdropStrokes.mesh.material.uniforms.atlas = flameAtlas;
                }
                else if(painted && (!wave.last || wave.twin) && !tailLab) w.fan=fanLayers(w.group,map);
                w.flow = new Slipstream(w.group, map);
                if (composite || currents) w.tail = current(w.group, map);
                else if (energized) w.tail = pressure(w.group, map);
              }
              host.upload?.(map);
            }),
          ]),
      ...assets.map(async (key) => {
        const fracture = !legacy && ["crack", "crackB", "crackE", "branch"].includes(key);
        const normal = fracture || ["plume", "dust", "smoke", "ash", "scar", "cloud"].includes(key);
        const pool = new StarInst(
          this.group,
          "v7-" + key,
          key === "spark" ? 2048 : 512,
          normal ? "normal" : "add",
          pearl,
          fracture ? 3 : normal ? 6 : key === "halo" || key === "g1" || key === "pool" ? 4 : 13,
          key === "core" ? 5 : 0.9,
        );
        this.cards[key] = pool;
        this.pools.push(pool);
        const mat = pool.mesh.material;
        mat.forceSinglePass = true;
        // Atlas khói giữ độ nổi trong vùng bạc. Vòng bụi RGB nền đen
        // cần lấy alpha từ chính vân ảnh để phần trống không phủ tối sân.
        const paint =
          silverFinale && key === "plume"
            ? `float l=max(c.r,max(c.g,c.b));
               c.a*=smoothstep(.002,.025,l);
               c.rgb=mix(vec3(.31,.51,.72),vec3(1.),smoothstep(.08,.72,sqrt(l)));`
          : silverFinale && key === "cloud"
            ? "float l=max(c.r,max(c.g,c.b)); c.a*=sqrt(l); c.rgb=vec3(.65+.35*l);"
          : key === "plume"
            ? "float l=max(c.r,max(c.g,c.b)); c.a*=smoothstep(.002,.025,l); c.rgb=vec3(min(.68,.038+1.25*sqrt(l)));"
            : key === "smoke"
              ? "float l=max(c.r,max(c.g,c.b)); c.a*=smoothstep(.0005,.014,l); c.rgb=vec3(.015+1.85*sqrt(l));"
              : key === "g1"
                ? "c.rgb=vec3(max(0.,c.b-c.r-.06)*2.4);"
                : "c.rgb=vec3(max(c.r,max(c.g,c.b)));";
        mat.fragmentShader = mat.fragmentShader.replace(
          "vec3 rgb =",
          paint +
            (key === "halo" && !firstPass ? " c.a=pow(max(0.,c.a),.58); c.rgb=sqrt(c.rgb); " : " ") +
            "vec3 rgb =",
        );
        if (surging && key === "ash") {
          // Tro nằm trên gờ sân, dưới lưới nứt. Chỉ đổi bán kính lộ,
          // để vân đá và các nhánh nứt đứng yên khi sóng đi qua.
          pool.mesh.renderOrder = 2;
          mat.fragmentShader = `
            uniform sampler2D uMap;
            varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
            void main(){
              vec2 p=vUv-.5;
              float grit=texture2D(uMap,.5+p*1.38).a;
              float chips=texture2D(uMap,.5+mat2(2.6,1.2,-1.2,2.6)*p).a;
              float falloff=length(p)+.06*(.5-grit);
              float face=1.-smoothstep(vTint.x-.11,vTint.x,falloff);
              vec3 stone=mix(vec3(.024,.029,.042),vec3(.135,.145,.155),.64*grit+.36*chips);
              gl_FragColor=vec4(stone,vAlpha*face*(.89+.11*grit));
            }`;
        }
        if (undertowDeep && key === "flash") {
          // Dùng chính alpha của chớp làm bóng lam sát đường cắt. Nét nóng
          // mỏng hơn bóng để vẫn đọc được trước nền bạch kim của A4.
          pool.mesh.renderOrder = 15;
          mat.blending = THREE.NormalBlending;
          mat.fragmentShader = `
            uniform sampler2D uMap;
            varying vec2 vUv; varying float vAlpha;
            void main(){
              vec2 p=vUv-.5;
              vec4 ink=texture2D(uMap,vUv);
              float base=texture2D(uMap,vec2(p.x,.52*p.y)+.5).a;
              float edge=texture2D(uMap,vec2(p.x,2.4*p.y)+.5).a;
              float hot=smoothstep(.12,.83,edge);
              vec3 c=vec3(.012,.06,.16)+ink.g*vec3(.06,.45,.72);
              c+=vec3(2.4,3.1,3.6)*hot;
              gl_FragColor=vec4(c,min(1.,vAlpha*max(.68*base,ink.a)));
            }`;
        }
        if (fracture) {
          // xm129 is painted light on black. Reveal its branches without scaling the
          // pavement, then let the hot seam cool into a bevel and a dark split.
          // iTint stores the reveal radius and heat.
          mat.fragmentShader = `
          uniform sampler2D uMap;
          varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
          void main() {
            float front = 1. - smoothstep(vTint.x, vTint.x + .09, distance(vUv, vec2(.5)));
            float line = texture2D(uMap, vUv).r;
            float lip = texture2D(uMap, vUv + vec2(.0026, -.0035)).r;
            float cut = smoothstep(.015, .29, line);
            float rim = smoothstep(.03, .33, lip) * (1. - cut);
            vec3 rgb = vec3(.012,.01,.008) + vec3(.36,.33,.29) * rim
              + vec3(.89,.86,.8) * smoothstep(.52, 1., line) * vTint.y;
            gl_FragColor = vec4(min(rgb, vec3(.9)), max(cut, rim) * vAlpha * front);
          }`;
        }
        const map = await loader.loadAsync(base + art[key]);
        map.colorSpace = THREE.SRGBColorSpace;
        if (sweepFinish) {
          if (key === "star") {
            this.extra("twinkle", this.thrust, map, 12);
            this.extra("fall", this.thrust, map, 24);
          }
          if (key === "dust") this.extra("heel", this.thrust, map, 5);
        }
        if (boosted) {
          if (jet && key==="cloud") this.extra("dustRing",this.thrust,map,1);
          if (jet && key==="star") this.extra("fall",this.thrust,map,24);
          if (key === "dust") this.extra("heel", this.thrust, map, 5);
          if (key === "pool") this.extra("ripple", this.hitAura, map, 16);
          if (key === "star") {
            this.extra("twinkle", this.thrust, map, 48);
            this.extra("glint", this.hitAura, map, 512);
          }
        }
        const [cols, rows, frames] = grids[key] ?? [1, 1, 1];
        if(painted && (fracture || key==="halo" || key==="dust" || key==="star")){
          const layer=new StarInst(this.group,"v7-k"+key,96,fracture?"normal":"add",pearl,
            fracture?3:key==="halo"?4:7);
          layer.mesh.material.forceSinglePass=true;
          layer.mesh.material.fragmentShader=fracture ? `
            uniform sampler2D uMap;
            varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
            void main(){
              float front=1.-smoothstep(vTint.x,vTint.x+.075,length(vUv-.5));
              // Vết của nhát sáu lộ theo +U từ tay ra xa, không mở theo bán kính.
              if (vTint.z > 0.) front=1.-smoothstep(vTint.x-.08,vTint.x,vUv.x);
              float seam=texture2D(uMap,vUv).r;
              float lip=texture2D(uMap,vUv+vec2(.004,-.005)).r;
              float rim=smoothstep(.025,.38,lip)*(1.-smoothstep(.25,.8,seam));
              float heat=vTint.y, ash=smoothstep(.34,.94,seam);
              float glow=max(heat*smoothstep(.045,.5,seam),rim*sqrt(heat));
              vec3 color=mix(vec3(.15,.19,.24),vec3(.85,.88,.9),glow);
              if (vTint.z > 0.) {
                float age=max(0.,vTint.x-vUv.x);
                float hot=1.-smoothstep(.28,3.25,age);
                vec3 ice=mix(vec3(.031,.105,.17),vec3(.47,.81,.9),hot*glow);
                float chisel=smoothstep(.025,.31,seam);
                float mask=front*smoothstep(.035,.13,vUv.x)*(1.-smoothstep(.82,.98,vUv.x));
                gl_FragColor=vec4(ice,vAlpha*mask*max(.79*chisel,.68*rim)*hot);
                return;
              }
              gl_FragColor=vec4(color,vAlpha*front*max(.32*ash,glow));
            }` : mat.fragmentShader;
          if(key==="halo") layer.mesh.material.fragmentShader=mat.fragmentShader.replace(".58); c.rgb=sqrt(c.rgb)",".31); c.rgb=pow(c.rgb,vec3(.28))");
          layer.attach(map,{cols,rows,frames,fps:0});
          this.pools.push(layer);
          this.groundPools[key]=layer;
          if(cutting && fracture) this.cutPool(key,map,layer.mesh.material.fragmentShader);
        }
        if(cutting && (key==="dust" || key==="star")) this.cutPool(key,map,mat.fragmentShader);
        pool.attach(map, { cols, rows, frames, fps: 0 });
        host.upload?.(map);
      }),
    ])
      .then(async () => {
        if (sculpted) {
          const ink = this.extras.speed.mesh.material.uniforms.uMap!.value;
          this.gather = inhaling ? vortexIn(ink) : drawIn(ink);
          this.imprint = sweepImprint(this.waves[5]!, ink,
            this.groundPools.crackB!.mesh.material.uniforms.uMap!.value,
            this.groundPools.branch!.mesh.material.uniforms.uMap!.value);
          this.thrust.add(this.gather);
          this.group.add(this.imprint.mesh);
          if (ablaze) {
            const fire = await loader.loadAsync(base + "fire/dragonhold-ground-fire.atlas.png");
            fire.generateMipmaps = false;
            fire.minFilter = THREE.LinearFilter;
            host.upload?.(fire);
            this.blaze = groundBlaze(this.waves[5]!, fire);
            this.group.add(this.blaze.mesh);
          }
        }
        if(cutting){
          this.chips=this.rocks.debris(this.groove);
          this.cutPools.trace!.mesh.material.uniforms.stone={value:this.cutPools.crack!.mesh.material.uniforms.uMap!.value};
          const w=this.waves[5]!;
          // Cùng chuyển động cục bộ, kể cả các dải gió động.
          if(w.twin && !standing) w.twin.group.children.forEach((obj,i)=>{
            const a=obj as THREE.Mesh, b=w.group.children[i] as THREE.Mesh;
            if(a.isMesh && b.isMesh) a.geometry=b.geometry;
          });
        }
        this.ready = true;
        if (this.queued) this.cast(this.seed);
      })
      .catch((e) => {
        this.error = String(e?.target?.src ?? e);
      });
  }
  clear() {
    this.active = this.group.visible = this.queued = false;
    if (!legacy && !sweepFinish && this.ready) this.rocks.clear();
    this.nextFlash = 0;
    this.tick = -1;
    this.slots.fill(0);
    if (this.oldBurst) this.oldBurst.rays.visible = this.oldBurst.jets.visible = false;
    this.clock = 0;
    for (const w of this.waves) for(const b of w.blades) b.group.visible = false;
    if (this.handSlash) this.handSlash.mesh.visible = false;
    if (this.gather) this.gather.visible = false;
    if (this.imprint) this.imprint.mesh.visible = false;
    if (this.blaze) this.blaze.mesh.visible = false;
    this.rise?.clear();
  }
  /** Lab only: x1 adds a screen pass and its own particles. */
  prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) { this.rise?.prewarm(renderer, scene, scratch); }
  private readonly lip = (age: number, f: number, at: THREE.Vector3) => at.set(f * .5 * this.waves[5]!.widthAt(age), 0, -.5 - finalRun(age) + this.waves[5]!.widthAt(age) * sag(f));
  cast(seed = 37) {
    if (tailLab) return;
    this.clear();
    this.seed = seed;
    if (!this.ready) {
      this.queued = true;
      return;
    }
    this.audit = audit();
    this.flesh = -1;
    this.host.caster(this.origin);
    for (const w of this.waves) {
      w.sounded=false;
      w.hit.clear();
      w.distance = 0;
      w.lastAngle = NaN;
    }
    for (const hit of this.impacts) hit.t = -10;
    this.active = this.group.visible = true;
    this.rise?.plan(this.origin, seed, this.lip);
    this.snd("ult-preverb-swell", this.origin, 0.45);
    this.snd("fs-hum", this.origin, 0.5, 1.15);
    this.update(0);
  }
  private snd(id: string, p: THREE.Vector3, gain: number, rate = 1) {
    this.host.sound?.(id, p, { gain, rate });
  }
  private slam(ms: number, px: number, seconds: number) {
    if (this.reduced) return;
    this.audit.slam.push({ t: this.clock, hitstopMs: ms, px, seconds });
    this.host.slam?.(ms, px, seconds);
  }
  private plane(
    key: Part,
    p: THREE.Vector3,
    width: number,
    height: number,
    alpha: number,
    angle: number,
    frame = 0,
    tint: readonly number[] = blue,
  ) {
    const pool = this.cards[key];
    this.q.setFromAxisAngle(up, angle).multiply(flat);
    pool.plane(p, this.q, width, alpha, frame, tint, (height * pool.aspect) / width);
  }
  private charge(t: number, finishing = false, live = 1) {
    const c = this.cards,
      p = this.p,
      h = this.hand;
    this.host.hand(h);
    const a = sat(t / 0.6) * live;
    if (finishing && sweepFinish) {
      // Hai bên thu ngược về chuôi, còn một khe sáng ngang ngay trước lúc bật.
      const u = sat(t / .85), strength = (this.reduced ? .48 : 1) * live;
      if (this.gather) {
        this.gather.visible = true;
        this.gather.position.copy(h);
        this.gather.material.uniforms.power!.value = u;
        this.gather.material.uniforms.gain!.value = strength*ease(u/.32)*(.5+.8*u*u);
        if (inhaling) {
          this.gather.material.uniforms.lift!.value = h.y;
          this.gather.material.uniforms.gain!.value = (this.reduced ? .6 : 1)*ease(u/.16)*(.68+.42*u)*live*(rising ? 1-.42*ease((u-.25)/.5) : 1);
          if (rising) this.gather.scale.setScalar(.35 + .65*live);
        }
      }
      for (let j = 0; j < (sculpted ? 42 : 28); j++) {
        const phase = sculpted ? (u*1.48+rnd(320+j))%1 : sat((u - rnd(320+j) * .42) / .58);
        const side = j % 2 ? 1 : -1, f = (1 - phase) ** 1.6;
        const d = sculpted ? .43 + f * (6+6*rnd(j+11)) : f * (4.4 + 5.2 * rnd(j+11));
        const alpha = Math.sin(Math.PI * phase) * strength * (sculpted ? ease(u/.34)*(.54+u) : 1);
        p.set(h.x + side * d, h.y + f * (rnd(j+33)*2-.8), h.z + f * (rnd(j)*4-2));
        if (sculpted) p.z -= .52;
        this.stroke(this.extras.speed, p, -side * Math.PI/2, .23 + .27*rnd(j), 1 + 2*f, .84*alpha, blue);
        c.star.billboard(this.host.camera, p, .64, .78*alpha, 0, j, pearl);
      }
      if (sculpted) this.plane("flash", p.set(h.x,h.y,h.z-.48),
        inhaling ? 11 - 6.5*ease(u) : 4 + 12*ease(u), inhaling ? .8 : 1.36,
        (inhaling ? .42 : .78)*strength*ease((u-.18)/.83), 0, 0, blue);
      else this.plane("flash", h, 3 + 10*ease(u), 1.2, strength*ease((u-.18)/.67), 0, 0, pearl);
      this.plane("halo", p.copy(this.origin).setY(.07), 11, 5, .61*strength*ease(u), 0);
    }
    const pulling = sculpted && finishing;
    if (pulling) h.z -= .5;
    c.hand.billboard(this.host.camera, h, 2, 0.8 * a, 0, 0, blue);
    c.star.billboard(this.host.camera, h, 1.6, 0.72 * a);
    c.pool.ground(p.copy(this.origin).setY(0.05), 3, 0.3 * a, 0, 0, blue);
    if (undertowDeep) {
      const power = live * (this.reduced ? .52 : 1) * (finishing ? (pulling ? .92 : sweepFinish ? 1.72 : 1.24) : 1);
      const pull = ease(t / .85);
      // Hai vòng khí thu lệch nhịp về tay. Nhát thứ sáu nén nhanh và rộng hơn.
      for (let j = 0; j < 2; j++) {
        const u = ease((t - j * .17) / (.85 - j * .17));
        const radius = (finishing ? 7.6 : 5.4) * (1 - u) + 1.4;
        const intensity = power * Math.sin(Math.PI * u);
        c.b.billboard(this.host.camera, h, radius, .39 * intensity, 0, j + u, blue);
        this.q.copy(this.host.camera.quaternion).multiply(
          this.spin.setFromAxisAngle(this.chipScale.set(0, 0, 1), (j ? -1 : 1) * (.52 - .38 * u)),
        );
        c.slash.plane(h, this.q, radius, .8 * intensity, 0, pearl, .42);
      }
      c.shine.billboard(this.host.camera, h, (finishing ? 4.1 : 3) * a, power * pull, 0, -.38 + pull * .58, pearl);
      this.host.light(h, 1.52 * power * pull);
    }
    for (let i = 0; i < 36; i++) {
      const s = sat((t - 0.24 * rnd(i + 6)) / 0.6),
        r = 3 * (1 - s),
        az = i * 2.4;
      p.set(h.x + r * Math.cos(az), h.y + r * rnd(i + 1), h.z + r * Math.sin(az));
      const size = undertowDeep ? .43 + .41 * rnd(i) : .28 + .14 * rnd(i);
      c.dot.billboard(this.host.camera, p, size, .6 * Math.sin(s * Math.PI) ** .45);
    }
  }
  private fire(w: Wave, x: number, z: number) {
    const h = this.host;
    h.release({ x, z }, w.slot);
    h.hand(w.hand);
    const pan = this.p.copy(this.origin);
    pan.x += w.dx * 9;
    if (w.giant) {
      if (rising) { this.snd("fs-whoosh-4", pan, .95, .62); this.snd("boss-phase-shockwave", pan, .6, .82); this.snd("ult-release-instant", pan, .6); }
      this.snd("fs-whoosh-2", pan, .91, .78);
      this.snd("fs-qislash-2", pan, .78, .87);
      this.snd("fs-launch", pan, .97, .84);
      this.slam(0, 14, .26);
      return;
    }
    this.snd("fs-whoosh-" + ((w.index % 4) + 1), pan, 0.55);
    this.snd("fs-qislash-" + ((w.index % 4) + 1), pan, 0.42);
    this.slam(0, w.last ? 12 : 2, w.last ? 0.24 : 0.1);
    if (!w.last) return;
    this.snd("fs-launch", pan, 0.8);
    // Chiếu trọng tâm đám đông lên trục cố định, không bẻ hướng để đuổi mục tiêu.
    const f = h.targets,
      cz = this.origin.z - 16;
    const n = f.inCapsule(x, cz, x, cz, 9, this.scratch);
    let d = 0,
      count = 0;
    for (let j = 0; j < n; j++) {
      const i = this.scratch[j]!;
      if (!f.alive(i)) continue;
      d += this.origin.z - f.z(i);
      count++;
    }
    this.finishDistance = THREE.MathUtils.clamp(count ? d / count : 15, 14, 18) + w.hand.z - this.origin.z - 0.5;
  }
  private exhaust(w: Wave,s:number) {
    const c=this.extras, p=this.p, fade=w.giant ? 1-ease((s-.064)/.24) : 1-ease((s-.23)/.25), q=out(s/.25);
    c.cone.mesh.material.uniforms.age!.value=s;
    for(const [i,offset] of [-.63,-.47,-.34,-.16,-.08,.055,.22,.32,.53,.61].entries()){
      const angle=w.angle+Math.PI+offset*(w.giant ? 1.55 : 1), len=(4+2*rnd(i+37))*(.75+.25*out(s/.08));
      const dx=Math.sin(angle),dz=-Math.cos(angle);
      p.set(this.origin.x+dx*len*.5,.34+.13*rnd(i),this.origin.z+dz*len*.5);
      this.stroke(c.cone,p,angle,1.08+.32*rnd(i+23),len,fade*(w.giant ? .24 : refined ? .46 : .54));
      if(i%2===0) c.heel.billboard(this.host.camera,p.set(this.origin.x+dx*q*2,.14,this.origin.z+dz*q*2),1.1+q,.38*q*fade,0,i+s,grey);
    }
    if (!w.giant) c.dustRing.ground(p.copy(this.origin).setY(.08),1+10*q,.5*fade,0,w.angle,grey);
    for(let i=0;i<24;i++){
      const b=w.angle+Math.PI+1.3*(rnd(i+53)-.5),d=(.65+3.5*rnd(i+21))*(.64+.46*q);
      p.set(this.origin.x+d*Math.sin(b),.12+(.38+.66*rnd(i))*(1-s/.48),this.origin.z-d*Math.cos(b));
      c.fall.billboard(this.host.camera,p,.23+.37*rnd(i+42),fade*(.6+.38*Math.sin(i+s*29)),0,i+s*3);
    }
  }
  private release(w: Wave, s: number) {
    const c = this.cards,
      h = w.hand,
      p = this.p,
      a = 1 - s / 0.26;
    if (s < 0.1) {
      const b = 1 - s / 0.1;
      c.star.billboard(this.host.camera, h, 1.35, 0.9 * b);
      if(cutting) for(const blade of w.blades)
        c.flash.billboard(this.host.camera,h,4.6,.9*b,0,blade.tilt);
      else if(horizontal) {
        this.q.setFromAxisAngle(up,-w.angle).multiply(flat);
        const pulse=this.reduced ? .6 : 1;
        c.flash.plane(h,this.q,w.giant ? 13+7*out(s/.1) : 3.3+2.4*out(s/.1),pulse*b,0,pearl,w.giant ? .21 : .62);
        c.shine.billboard(this.host.camera,h,2.2,pulse*b,0,-w.angle,pearl);
      }
      else c.flash.billboard(this.host.camera, h, 2.5, 0.9 * b, 0, -w.angle);
      this.plane("spray", p.set(h.x + w.dx, h.y, h.z + w.dz), 3.4, 1.3, 0.75 * b, Math.PI / 2 - w.angle, 3 + s * 180);
    }
    if (boosted) {
      const q = out(s/.25);
      if (!jet) for (let i=0; i<4; i++) {
        const angle=w.angle+Math.PI+(i-1.5)*.42, d=1.24+q*(.94+.25*rnd(i));
        p.set(this.origin.x+Math.sin(angle)*d,.38,this.origin.z-Math.cos(angle)*d);
        this.stroke(this.extras.cone,p,angle,1.12+.43*q,2.36+q,2.3*a**3,platinum);
        this.extras.heel.billboard(this.host.camera,p.setY(.16),.84+q, .54*a*q,0,i+s,grey);
      }
      c.b.ground(h, .5+10.9*q,.82*a,0,0,pearl);
    } else c.b.ground(h, 0.5 + 2.9 * out(1 - a), 0.82 * a, 0, 0, blue);
    c.pool.ground(p.copy(this.origin).setY(0.06), 3, 0.35 * a, 0, 0, blue);
  }
  private cutPool(key:Part,map:THREE.Texture,frag:string){
    const layer=new StarInst(this.groove,"v7-cut-"+key,128,key==="star"?"add":"normal",pearl,key==="star"?16:6);
    layer.mesh.material.forceSinglePass=true;
    layer.mesh.material.fragmentShader=frag;
    layer.attach(map,{cols:1,rows:1,frames:1,fps:0});
    this.cutPools[key]=layer;
    this.pools.push(layer);
  }
  private sweepLight(w:Wave,b:Blade,s:number,gain:number) {
    const cut=b.standing!;
    cut.show(w,b,s,gain);
    if(!gain)return;
    const p=this.p,cam=this.host.camera, size=openCut(s);
    for(let i=0;i<(this.reduced?26:68);i++){
      const key=i+83*w.index, u=rnd(key+31), age=(s*(1.6+rnd(key))+rnd(key+5))%1;
      standingEdge(p,u,cut.side,cut.cross);
      p.x+=(rnd(key+3)-.43)*age*3;
      p.z+=age*(1.2+5*rnd(key+7));
      p.multiply(b.group.scale).applyQuaternion(b.group.quaternion).add(b.group.position);
      const glint=i%9===0;
      this.cards[glint?"shine":"star"].billboard(cam,p,size*(glint?1.1:.18+.3*rnd(key+42)),
        gain*(glint?1.1:1.52)*Math.sin(age*Math.PI),0,u+age,pearl);
    }
    if(this.floorContact(w,b,s,p)){
      this.cards.halo.ground(p,4.2,gain*.82,0,0,blue);
      this.cards.shine.billboard(cam,p,4.3,gain*2.3,0,s*.8,pearl);
      this.cards.spray.billboard(cam,p,3.4,.91*gain,(s*76)%23,w.angle,pearl);
    }
  }

  private shatter(w:Wave,b:Blade,s:number,stop:number,seed:number) {
    const p=this.p, pool=this.cutPools, camera=this.host.camera;
    const count=w.last?24:52, end=w.end;
    for(let i=0;i<count;i++){
      const id=seed+37*i, birth=.13+(end-.13)*(i+rnd(id)*.72)/count;
      const age=s-birth;
      if(birth>stop || age>.99 || !this.floorContact(w,b,birth,p))continue;
      const side=i%2?1:-1;
      const bank=i%4===0, lift=3+5*rnd(id+12), t=Math.min(age,lift/12);
      const drift=side*(bank?.38+.31*rnd(id+8):t*(1.65+5*rnd(id+3)));
      p.x-=w.dz*drift; p.z+=w.dx*drift;
      if(!bank && age<.54 && i%2===Math.floor(i/2)%2)
        pool.dust!.billboard(camera,p,1.14+3*age,.29*fade(age,.12,.42),0,id+side*age,grey);
      const m=this.chips[i%3]!, size=(bank?.31+.44*rnd(id+5):.135+.32*rnd(id+4))*fade(age,.72,.27);
      p.y=bank?.06+.16*out(age/.09):.10+t*(lift-12*t);
      this.q.setFromAxisAngle(this.chipScale.set(1,side,2).normalize(),(bank?.46*out(age/.08):t*16)+id);
      m.setMatrixAt(m.count++,this.chipMatrix.compose(p,this.q,this.chipScale.set(size,size*.72,size*1.4)));
      m.instanceMatrix.needsUpdate=true;
    }
  }

  // Giao của mép ngoài với sàn trong hệ trục của nhát chém.
  private floorContact(w:Wave,b:Blade,t:number,p:THREE.Vector3){
    if(b.standing){
      if(t<.085)return false;
      const x=standingEdge(p,0,b.standing.side,b.standing.cross).x*openCut(t);
      const d=.5+this.distance(w,t)-heel*cutDepth(t);
      p.set(w.hand.x+w.dx*d-w.dz*x,sole,w.hand.z+w.dz*d+w.dx*x);
      return p.distanceToSquared(this.origin)>6.25;
    }
    const width=w.widthAt(t)+.86, sin=Math.sin(b.tilt);
    const rise=width*.5*Math.abs(sin), k=Math.min(1,9.69/rise);
    const size=width*(w.twin?Math.min(.9*k,4.95/rise):k);
    const height=w.twin?4.95:.31+(w.hand.y-.31)*(1-out(t/.13));
    const u=-2*height/(size*sin);
    if(Math.abs(u)>1.00001) return false;
    const x=size*.5*u*Math.cos(b.tilt), d=.5+this.distance(w,t)-size*sag(u);
    p.set(w.hand.x+w.dx*d-w.dz*x,.066,w.hand.z+w.dz*d+w.dx*x);
    return true;
  }
  private carve(w:Wave,b:Blade,s:number){
    const end=w.end, stop=Math.min(s,end), p=this.p, prev=this.back;
    const pool=this.cutPools, fadeOut=fade(this.clock,6.7,2.1);
    if(standing && (s>2.42 || (w.last && s>1.69)))return;
    const seed=97*w.index+(b===w?0:51);
    let valid=false;
    for(let i=0;i<=Math.ceil(stop*48);i++){
      const birth=Math.min(i/48,stop);
      if(!this.floorContact(w,b,birth,p)) continue;
      if(!w.sounded){
        this.snd("confirm-stone",p,.72,.96+.08*rnd(seed+1));
        w.sounded=true;
      }
      const age=s-birth, heat=standing?fade(age,.04,.33):variant==="l2"?fade(age,.5,.95):fade(age,.25,1.08);
      if((standing?i%6===1:variant==="l2"?i%10===4:i%13===6) && birth===i/48){
        const crack=[pool.crack,pool.branch,pool.crackB,pool.crackE][Math.floor(i/13)%4]!;
        crack.ground(p,standing?4.4+1.6*rnd(seed+i):2.5,standing?fade(age,.35,.79)*.82:fadeOut,0,seed+i,
          [.58*out(age/(standing?.09:.18)),heat,0]);
      }
      if(valid){
        const len=p.distanceTo(prev);
        this.q.setFromAxisAngle(up,Math.atan2(p.x-prev.x,p.z-prev.z)).multiply(flat);
        const width=standing?3.15:variant==="l2"?.78:.65;
        pool.trace!.plane(prev.lerp(p,.5),this.q,width,standing?fade(age,.59,.63)*ease((birth-.09)/.17):fadeOut,
          0,[heat,birth*24,(i-1)*.5],(len+.016)/width);
      }
      prev.copy(p);
      valid=true;
    }
    if(!valid || s>end+.85) return;
    if(standing)this.shatter(w,b,s,stop,seed);
    const count=standing?(w.last?64:144):variant==="l2"?60:52;
    for(let i=0;i<count;i++){
      const id=seed+17*i, birth=.065+(end-.065)*(i+rnd(id))/count;
      const age=s-birth;
      if(age<0 || age>.32 || !this.floorContact(w,b,birth,p)) continue;
      const spread=standing?15:variant==="l2"?13:7;
      const side=spread*(2*rnd(id+1)-1), speed=2+6*rnd(id+2), vy=2+5*rnd(id+3);
      const dir=prev.set(-w.dx*speed-w.dz*side,vy-13*age,-w.dz*speed+w.dx*side);
      p.addScaledVector(dir,age);
      if(p.y<0)continue;
      dir.y-=13*age;
      const cam=this.host.camera;
      const right=this.chipScale.setFromMatrixColumn(cam.matrixWorld,0).dot(dir);
      const top=this.chipScale.setFromMatrixColumn(cam.matrixWorld,1).dot(dir);
      this.q.copy(cam.quaternion).multiply(this.spin.setFromAxisAngle(this.chipScale.set(0,0,1),Math.atan2(top,right)));
      if(standing){
        const streak=(.55+.15*dir.length())*fade(age,.04,.34);
        pool.star!.plane(p,this.q,streak,5.2*fade(age,.065,.23),0,i%3?pearl:blue,.33/Math.max(.01,streak));
        continue;
      }
      const length=(variant==="l2"?1.42:.68)+.10*dir.length();
      pool.star!.plane(p,this.q,length,(variant==="l2"?5:2.8)*fade(age,.12,.2),0,i%2?pearl:platinum,(variant==="l2"?.62:.49)/length);
    }
    if(standing)return;
    for(let i=0;i<10;i++){
      const id=seed+i*23, birth=.08+(end-.08)*(i+.3)/10, age=s-birth;
      if(age<0 || age>.8 || !this.floorContact(w,b,birth,p)) continue;
      const side=(i%2?1:-1)*(1+3*rnd(id+1)), lift=3+4*rnd(id+3);
      if(i%2===0) pool.dust!.billboard(this.host.camera,p,1+age*3,.24*fade(age,.08,.5),0,id,grey);
      p.x+=age*(-w.dx*2-w.dz*side*(variant==="l2"?1.65:1));
      p.z+=age*(-w.dz*2+w.dx*side*(variant==="l2"?1.65:1));
      p.y+=age*(lift-10*age);
      if(p.y<0)continue;
      const m=this.chips[i%3]!, size=variant==="l2"?.25+.15*rnd(id+5):.15+.25*rnd(id+5);
      this.q.setFromAxisAngle(this.chipScale.set(1,side,2).normalize(),age*16+id);
      m.setMatrixAt(m.count++,this.chipMatrix.compose(p,this.q,this.chipScale.setScalar(size)));
      m.instanceMatrix.needsUpdate=true;
    }
  }
  private spin=new THREE.Quaternion();
  private distance(w: Wave, s: number) {
    if (w.giant) return finalRun(s);
    return travel(s) + (w.last ? (this.finishDistance - travel(0.45)) * sat(s / 0.45) ** 2 : 0);
  }
  private renderWave(w: Wave, s: number, blade:Blade=w) {
    const last = w.last,
      end = w.end,
      run = Math.min(end, s),
      d = this.distance(w, run);
    const width = w.widthAt(run),
      fade = w.giant ? ease((end - s) / .26) : sat((end - s) / (last ? 0.025 : 0.12));
    const newest = last || s < 0.85;
    const height = w.giant ? .16 : .31;
    const y = height + (w.hand.y - height) * (1 - out(s / .13));
    const tip = w.tip.set(w.hand.x + w.dx * (0.5 + d), y, w.hand.z + w.dz * (0.5 + d));
    blade.group.visible = s < end + 1.2;
    blade.group.position.copy(tip);
    if(blade.standing)this.sweepLight(w,blade,run,fade*(newest?1:.68));
    else this.legacyShape(w,blade,s,run,d,width,y,fade,newest,end);
    this.registerFlight(w,blade,s,run,d,width,end,newest);
  }
  private legacyShape(w:Wave,blade:Blade,s:number,run:number,d:number,width:number,y:number,fade:number,newest:boolean,end:number){
    const {tilt,rollRad}=blade, {tip,last}=w;
    // Chỉ đặt lại phần hiển thị. tip và width vẫn thuộc đường bay gốc.
    if (rolled) {
      const halfRise = (width + .86) * .5 * Math.abs(Math.sin(tilt));
      const cut = rollMode === "B";
      const k = rollMode === "C" || !halfRise ? 1 : Math.min(1, (cut ? 9.69 : 3) / halfRise);
      blade.group.rotation.z = tilt;
      blade.group.scale.setScalar(w.twin ? Math.min(.9*k,4.95/halfRise) : k);
      if(w.twin) blade.group.position.y=4.95;
      if (!cut) blade.group.position.y = y + Math.max(0, k * halfRise + .05 - y);
      if (this.handSlash && newest) {
        const mesh = this.handSlash.mesh;
        mesh.visible = s < end;
        mesh.position.copy(w.hand);
        mesh.rotation.set(0, -w.angle, rollRad);
      }
    }
    blade.shell.uniforms.amp.value = (horizontal ? .24 : .34) * this.look.light;
    blade.body.uniforms.amp.value = newest ? (w.giant ? 4.25 : last ? 6 : 5) : .5;
    if (undertowDeep && last && !w.giant) {
      // Giữ lại riêng cạnh cắt, neo ở điểm chạm cho đến khi hai sừng tan.
      blade.body.uniforms.mode.value = sat((s - end) / .19);
      blade.body.uniforms.amp.value *= 1 - .77 * ease((s - end + .025) / .09);
    }
    for (const part of [blade.body, blade.shell, ...blade.strands]) {
      const opacity = undertowDeep && last && !w.giant && part === blade.body
        ? ease((end + .19 - s) / .19) : fade;
      part.mesh.visible = opacity > 0;
      part.mesh.scale.setScalar(width + (part === blade.shell ? 0.86 : 0));
      if (part !== blade.shell && part !== blade.body) part.mesh.scale.z = d + 0.5;
      part.uniforms.time.value = this.clock;
      part.uniforms.fade.value = opacity * (newest || part === blade.body || part === blade.shell ? 1 : 0.08);
    }
    if (blade.fire) for(const part of [blade.fire.ribbon,blade.fire.cards]){
      part.mesh.visible=fade>0 && (last || this.clock<5.1);
      part.uniforms.amp.value=width;
      part.uniforms.time.value=this.clock;
      part.uniforms.fade.value=fade*ease(s/.09)*(newest?1:.32);
      if(horizontal) part.uniforms.fade.value*=this.reduced ? .21 : .39;
    }
    const rx = this.origin.x - tip.x,
      rz = this.origin.z - tip.z;
    const length = Math.max(0.01, -rx * w.dx - rz * w.dz);
    blade.hero.set(-rx * w.dz + rz * w.dx, length);
    if(blade.fan) for(const {mesh,uniforms} of Object.values(blade.fan)){
      const gain=horizontal
        ? ease((length-2)/4)*ease((end-s)/(w.giant ? .43 : last ? .085 : .32))*(this.reduced?.58:1)
        : ease((length-2)/4)*ease((end-s)/.3)*(last?1:ease((5.1-this.clock)/.15));
      mesh.visible=gain>0;
      uniforms.time.value=s;
      uniforms.mode.value=length;
      uniforms.amp.value=width;
      uniforms.fade.value=gain;
    }
    if (blade.wake) {
      const { mesh, uniforms } = blade.wake;
      const start = Math.min(6, .45 * length);
      const len = Math.min(9, Math.max(0, length - start - 1));
      const gain = this.clock < 5.1 ? ease((end-s)/.3)*ease(len/1.3) : 0;
      mesh.visible = gain > 0;
      mesh.position.y = .31-y;
      uniforms.amp.value = width;
      uniforms.mode.value = length;
      uniforms.time.value = s;
      uniforms.fade.value = gain;
      const base = Math.min(9,width*.26*(1+.3*ease((.39-s)/.14)));
      for(let i=0; i<64 && gain>0; i++){
        const k=i+89*w.index, u=(s*(1.65+.68*rnd(k))+rnd(k+18))%1;
        const x=(rnd(k+27)-.5)*.89*(base+(1.5-base)*u);
        const edge=width*sag(2*x/width);
        const back=edge+Math.min(6,.45*(length-edge));
        const trail=.6+.9*rnd(k+32);
        const reach=Math.min(9,length-back-1);
        if(reach<=trail) continue;
        const p=this.p.set(x,.31+.52*rnd(k+42)-y,back+.5*trail+u*(reach-trail))
          .applyQuaternion(blade.group.quaternion).add(tip);
        this.stroke(this.extras.speed,p,w.angle+Math.PI,.19+.16*rnd(k+4),trail,
          gain*.42*Math.sin(Math.PI*u)*(1-u));
      }
    }
    if (blade.water) {
      blade.water.mesh.position.set(0, 0.035 - y, length * 0.5);
      blade.water.mesh.scale.set(1.5 * width, length, 1);
      blade.water.mesh.material.uniforms.veinScale!.value = this.look.vein;
      blade.water.mesh.material.uniforms.edgeGain!.value = this.look.edge;
      blade.water.uniforms.amp.value = width;
      blade.water.uniforms.time.value = this.clock;
      blade.water.uniforms.fade.value = this.look.water * sat((end + 1.2 - s) / 1.2);
      blade.water.mesh.visible = blade.water.uniforms.fade.value > 0;
    } else {
      blade.flow!.update(w, run, d, length, fade * (newest ? 1 : 0.38), (age) => this.distance(w, age), this.look.flow);
      if (blade.tail) {
        const { mesh, uniforms } = blade.tail;
        const gain = newest ? fade * ease((length - 2) / 5) : 0;
        mesh.visible = gain > 0;
        uniforms.time.value = run;
        uniforms.amp.value = width;
        uniforms.mode.value = length;
        uniforms.fade.value = gain;
        if (gain > 0) this.tailGlints(w, s, width, length, gain, blade.group);
      }
      if (tailLab) return;
      const glow = sat((end + 0.32 - s) / 0.32);
      if(horizontal){
        this.floorSweep(w,s,end);
      } else if(painted && !last){
        const layers=this.groundPools, p=this.p;
        this.q.setFromAxisAngle(up,-w.angle).multiply(flat);
        p.copy(tip).addScaledVector(this.back.set(w.dx,0,w.dz),-2.25).setY(.07);
        const haloWidth = width*.93*(rollMode === "A" ? blade.group.scale.x : 1);
        layers.halo!.plane(p,this.q,haloWidth,.71*glow,0,[.84,.87,.9],7.5/haloWidth);
        // Giữ vệt tại điểm vừa quét qua rồi tan trong 0,64 s.
        for(let i=0;i<32;i++){
          const k=i+45*w.index, age=(s+.64*rnd(k))%.64, birth=s-age;
          if(birth<.08 || birth>end)continue;
          const u=age/.64, side=i%2?1:-1, f=side*(.13+.72*rnd(k+8));
          const chord=span(birth,false), lateral=f*chord*.5+side*.56*Math.sin(u*3);
          const along=.5+this.distance(w,birth)-chord*sag(f)-1+u*1.2;
          if(along<1)continue;
          p.set(w.hand.x+w.dx*along-w.dz*lateral,.084,w.hand.z+w.dz*along+w.dx*lateral);
          const light=Math.sin(Math.PI*u)*(1-u);
          if(i%3===0) layers.dust!.ground(p,1.4+1.8*u,.21*light,0,k+side*1.7*u,pearl);
          else layers.star!.billboard(this.host.camera,p.setY(.1+.35*(1-u)),.22+.46*rnd(k+3),.84*light,0,k+u*4,pearl);
        }
      } else if (glow > 0 && blade===w)
        this.plane(
          "halo",
          this.p
            .copy(tip)
            .addScaledVector(this.back.set(w.dx, 0, w.dz), -2.25)
            .setY(0.07),
          width * 0.55,
          5,
          0.85 * glow * this.look.halo,
          -w.angle,
          0,
          platinum,
        );
    }
    for (let i = 0; i < blade.echoes.length; i++) {
      const age = s - 0.045 * (i + 1),
        echo = blade.echoes[i]!;
      echo.mesh.visible = age >= 0 && s < end && (last || i < 3);
      if (!echo.mesh.visible) continue;
      echo.uniforms.amp.value = boosted ? 0 : blade.strengths[i]! * this.look.wake;
      echo.mesh.position.z = d - this.distance(w, age);
      echo.mesh.scale.setScalar(w.widthAt(age));
      echo.uniforms.fade.value = fade * (boosted ? blade.strengths[i]! : 1);
      echo.uniforms.time.value = this.clock - 0.045 * (i + 1);
    }
  }
  // Phản chiếu gần mép và dải hắt sau A4. Lấy mẫu vị trí cũ, tránh kéo
  // dấu trên sàn theo vật bay. Thuận chiều quét ở cả hai sừng.
  private floorSweep(w:Wave, s:number, end:number) {
    const p=this.p, halo=this.groundPools.halo!, star=this.groundPools.star!;
    const gain=this.reduced ? .52 : 1;
    for(let j=-4;j<=4;j++){
      const f=j*.204, side=Math.sign(f);
      const lag=.066+.081*(1-Math.abs(f));
      const at=Math.min(end,s-lag);
      if(at<=0) continue;
      const width=w.widthAt(at), along=.5+this.distance(w,at)-width*sag(f);
      const a=ease((along-1)/2.8)*gain*fade(s,end-.04,.32);
      if(a<=0) continue;
      const x=f*width*.5;
      p.set(w.hand.x+w.dx*along-w.dz*x,.065,w.hand.z+w.dz*along+w.dx*x);
      this.q.setFromAxisAngle(up,-w.angle-.86*f).multiply(flat);
      halo.plane(p,this.q,7.2,.33*a,0,pearl,.41);
      if(!side) continue;
      for(let h=0;h<4;h++){
        const seed=13*j+37*h+23*w.index;
        const age=(s+.51*rnd(seed))%.51, birth=s-age;
        if(birth<.08||birth>end) continue;
        const u=age/.51, chord=w.widthAt(birth);
        const z=.5+this.distance(w,birth)-chord*sag(f);
        if(z<2.1)continue;
        const flank=f*chord*.5+side*(out(u)*1.85+.62*rnd(seed+2));
        p.set(w.hand.x+w.dx*z-w.dz*flank,.081+u*(1-u)*rnd(seed+5),w.hand.z+w.dz*z+w.dx*flank);
        const light=Math.sin(Math.PI*u)*gain;
        if(h===0)this.groundPools.dust!.ground(p,1.2+2*u,.12*light,0,seed+u,grey);
        else star.billboard(this.host.camera,p,.28+.55*rnd(seed+4),.86*light,0,0,pearl);
      }
    }
  }
  private burnGround(w: Wave, s: number) {
    const layer=this.blaze!;
    layer.mesh.visible = s>.12 && s<3.4;
    if (!layer.mesh.visible) return;
    layer.mesh.position.set(w.hand.x,0,w.hand.z);
    layer.uniforms.time.value=s;
    layer.uniforms.fade.value=this.reduced ? .78 : 1;
    layer.uniforms.mode.value=this.reduced ? .25 : 1;
    // Tàn lam bốc khỏi từng cụm khi đang cháy.
    layer.seats.forEach((c,j)=>{
      for (let i=0; i<4; i++) {
        const k=2100+11*j+i, u=(s-c.age-.1-.95*rnd(k))/(.6+.6*rnd(k+3));
        if (u<=0 || u>=1) continue;
        this.p.set(w.hand.x+c.x+1.7*(rnd(k+5)-.5)+.5*Math.sin(u*5+k),.3+u*(1.4+2*rnd(k+7)),w.hand.z+c.z+.9*(rnd(k+6)-.5));
        this.cards.star.billboard(this.host.camera,this.p,.24+.34*rnd(k+9),
          (this.reduced ? .42 : .9)*c.power*Math.sin(Math.PI*u),0,k+u*3,blue);
      }
    });
  }
  private finishSweep(w: Wave, s: number) {
    if (this.blaze) this.burnGround(w, s);
    const layer=this.imprint!;
    layer.mesh.visible = s>.23 && s<3;
    if (!layer.mesh.visible) return;
    layer.mesh.position.set(w.hand.x,0,w.hand.z);
    layer.uniforms.time.value=s;
    layer.uniforms.fade.value=this.reduced ? .72 : 1;
    // Tách khỏi kho sao sát mép bay. Mỗi cung nhả vài hạt sau khi lưỡi qua.
    for (let j=0; j<imprints.length; j++) {
      const [at,left,right,,gain]=imprints[j]!;
      const width=w.widthAt(at);
      for (let i=0; i<9; i++) {
        const k=37*j+i;
        const u=(s-at-.08-.4*rnd(k))/(.69+1.05*rnd(k+21));
        if (u<=0 || u>=1) continue;
        const f=left+(right-left)*(.09+.82*rnd(k+4));
        this.p.set(w.hand.x+f*(.5*width+u),.14+u*(.37+1.2*rnd(k+8)),
          w.hand.z-.5-finalRun(at)+width*sag(f)-out(u)*.85);
        this.cards.star.billboard(this.host.camera,this.p,.38+.64*rnd(k+5),
          (this.reduced ? .48 : 1)*gain*Math.sin(Math.PI*u),0,k+u*3,pearl);
      }
    }
  }
  // Vệt đứng yên theo trục phóng. Dùng độ võng ở chính vị trí mỗi vệt
  // để hai bên lộ muộn hơn lòng cung. Giữ nguyên dấu ngắn tại từng quái.
  private scour(w: Wave, s: number) {
    const layers = this.groundPools, p = this.p;
    const width = w.widthAt(s);
    for (let j=0; j<11; j++) {
      const k=173+13*j, lane=j%2 ? -1 : 1;
      const x=lane*(1.57*j+.93*(rnd(k)-.5));
      if (2*Math.abs(x) >= width) continue;
      const reach=18 + 10*rnd(k+1);
      const near=2.55+3*rnd(k+2);
      const edge=finalRun(s) - width*sag(2*x/width);
      const length=Math.min(reach, edge-near);
      if (length<=0) continue;
      const age=(edge-near)/reach;
      const a=fade(s,.95+.18*rnd(k+4),2.13);
      const skew=x*.008 + .092*(rnd(k+3)-.5);
      this.q.setFromAxisAngle(up,Math.PI/2-w.angle-skew).multiply(flat);
      p.set(w.hand.x+x,.075,w.hand.z-near-reach*.5);
      this.seam[0]=age;
      this.seam[1]=1;
      this.seam[2]=1;
      const layer=j%3 ? layers.crackB! : layers.branch!;
      layer.plane(p,this.q,reach,a,0,this.seam,.106+.092*rnd(k+6));
      this.seam[2]=0;
      p.x-=(reach-length)*.5*Math.sin(skew);
      p.z+=(reach-length)*.5;
      layers.halo!.plane(p,this.q,length,.27*a*ease(length/6)*fade(s,.69,1.62),0,blue,.119);
      for (let i=0; i<7; i++) {
        const seed=k+i, d=near+(.06+.84*rnd(seed+8))*reach;
        const u=(edge-d)/36/(.77+.98*rnd(seed+6));
        if (u<0 || u>1) continue;
        p.set(w.hand.x+x+(d-near-reach*.5)*Math.sin(skew)+(rnd(seed+7)-.5)*1.1,
          .14+u*(.34+.73*rnd(seed+8)),w.hand.z-d-1.8*out(u));
        layers.star!.billboard(this.host.camera,p,.31+.54*rnd(seed+5),
          (this.reduced ? .42 : .83)*Math.sin(Math.PI*u),0,seed+u*4,pearl);
      }
    }
  }
  private registerFlight(w:Wave,blade:Blade,s:number,run:number,d:number,width:number,end:number,newest:boolean){
    const {tip,last}=w;
    const p = this.p;
    if (blade===w && s < end) {
      if (newest) this.host.light(p.copy(tip).setY(1.05), 2);
      const log = this.audit.blades[w.index]!;
      if (d > w.distance && w.distance > 0) {
        const a = (Math.atan2(tip.x - w.previous.x, w.previous.z - tip.z) * 180) / Math.PI;
        if (Number.isFinite(w.lastAngle)) log.maxTurnDeg = Math.max(log.maxTurnDeg, Math.abs(a - w.lastAngle));
        log.angleDeg = a;
        log.samples++;
        w.lastAngle = a;
      }
      w.previous.copy(tip);
      this.sweep(w, w.giant ? width : hitSpan(run, last), d - w.distance);
      w.distance = d;
    }
    if (w.giant || (boosted && this.clock < 5.55 && s < end + .45)) this.speedLines(w,s,end);
    if(!standing)this.wake(w, s, end, blade);
    if (legacy && d > 3 && s < end + 1) {
      const len = d - 2;
      p.set(tip.x - w.dx * len * 0.5, 0.06, tip.z - w.dz * len * 0.5);
      this.plane("g1", p, len, 2.2, 0.12 * sat(end + 1 - s), Math.PI / 2 - w.angle, 0, blue);
    }
  }
  // Hạt đã sinh ở toạ độ thế giới. Đưa về khung lưỡi ngang trước khi xoay.
  private rollParticle(w: Wave, p: THREE.Vector3, blade:Blade) {
    p.sub(w.tip).applyAxisAngle(up, w.angle);
    p.multiplyScalar(blade.group.scale.x).applyQuaternion(blade.group.quaternion).add(blade.group.position);
  }
  private wake(w: Wave, s: number, end: number, blade:Blade) {
    const c = this.cards,
      p = this.p,
      cam = this.host.camera,
      rate = w.giant ? 194 : w.last ? 140 : 116;
    if (!legacy)
      for (let j = 0; j < 44; j++) {
        const born = (end * (j + rnd(j + w.index))) / 44,
          age = s - born,
          life = 0.3 + 0.3 * rnd(j + 60);
        if (age < 0 || age > life) continue;
        const u = rnd(j + 211 * w.index) - 0.5,
          x = u * w.widthAt(born) * 0.75;
        const z = this.distance(w, born) - 0.58 - w.widthAt(born) * sag(u * 1.5);
        p.set(w.hand.x + w.dx * z - w.dz * x, 0.09 + 0.62 * (1 - age / life), w.hand.z + w.dz * z + w.dx * x);
        if (rolled) this.rollParticle(w, p, blade);
        c.star.billboard(cam, p, 0.35 + 0.54 * rnd(j + 10), 0.89 * Math.sin((Math.PI * age) / life), 0, j, platinum);
      }
    for (let i = Math.max(0, Math.floor((s - 0.65) * rate)); i <= Math.min(s, end) * rate; i++) {
      const born = i / rate,
        age = s - born,
        id = i + this.seed + w.index * 199,
        k = rnd(id);
      const width = w.widthAt(born),
        u = 2 * k - 1;
      const x = width * 0.5 * u,
        z = this.distance(w, born) + 0.5 - width * sag(u);
      const px = w.hand.x + w.dx * z - w.dz * x,
        pz = w.hand.z + w.dz * z + w.dx * x;
      if (age < 0.25) {
        const a = 1 - age * 4,
          len = 0.12 + (0.28 + 0.5 * rnd(id + 1)) * a;
        p.set(px + u * age * 4, 0.45 + age * rnd(id + 3) * 4, pz + age * 4);
        if (rolled) this.rollParticle(w, p, blade);
        this.plane("spark", p, len * 0.78, len, 0.7 * a, -w.angle + u * 0.72, 0, pearl);
        c.dot.billboard(cam, p, 0.36, 0.68 * a);
      }
      if (legacy && i % 5 === 0 && age < 0.42) {
        p.set(px, 0.28 + age, pz + age * 3.8);
        c.mist.billboard(cam, p, 0.7 + age * 2, 0.35 * (1 - age / 0.42), 0, k * tau + age, blue);
      }
      if (i % 6 === 0 && age < 0.28) {
        p.set(px, 0.54, pz);
        if (rolled) this.rollParticle(w, p, blade);
        c.glitter.billboard(cam, p, 1.6, 0.65, age * 165);
        c.shine.billboard(cam, p, this.look.spark * 1.25, 0.63 * Math.sin(age * 11), 0, k);
      }
      if (i % 14 === 0 && age < 0.65) {
        const side = i % 28 ? 1 : -1;
        p.set(w.hand.x + w.dx * z + side * (width * 0.52 + age), 0.19, w.hand.z + w.dz * z - age * 4);
        if (rolled) this.rollParticle(w, p, blade);
        this.plane(
          i % 42 ? "wind" : "slash",
          p,
          3 + 1.5 * k,
          1.45,
          0.48 * Math.sin(age * 4.82),
          Math.PI / 2 - w.angle,
          age * 58,
          legacy ? blue : platinum,
        );
      }
    }
  }

  private sweep(w: Wave, width: number, step: number) {
    const h = this.host,
      f = h.targets,
      tip = w.tip;
    const n = f.inCapsule(
      tip.x,
      tip.z,
      tip.x - w.dx * width * 0.4,
      tip.z - w.dz * width * 0.4,
      width * 0.5,
      this.scratch,
    );
    for (let j = 0; j < n; j++) {
      const i = this.scratch[j]!;
      if (w.hit.has(i) || !f.alive(i)) continue;
      const x = f.x(i),
        z = f.z(i),
        rx = x - tip.x,
        rz = z - tip.z;
      const u = (2 * (rz * w.dx - rx * w.dz)) / width;
      const delta = rx * w.dx + rz * w.dz + width * sag(u);
      if (Math.abs(u) > 1 || delta > 0.4 || delta < -step - 1) continue;
      const e = this.impacts[this.audit.hits % this.impacts.length]!;
      w.hit.add(i);
      const log = this.audit.blades[w.index]!;
      e.giant = w.giant;
      e.crack = 0;
      if (
        !legacy &&
        log.cracks < 4 &&
        !this.impacts.some((a) => a.crack && a.t >= w.t0 - 1e-6 && Math.hypot(a.x - x, a.z - z) < 3.4)
      )
        e.crack = ++log.cracks;
      e.x = x;
      e.y = f.midY(i);
      e.z = z;
      e.t = this.clock;
      // Chỉ xếp lịch cho chớp. Quái đông vượt hàng đợi vẫn nhận tia và lực ngay.
      e.flash = -10;
      if (this.nextFlash <= this.clock + 0.06) {
        e.flash = Math.max(this.clock, this.nextFlash);
        this.nextFlash = e.flash + 0.032 + 0.012 * rnd(i);
      }
      e.angle = w.angle;
      e.key = i + w.index * 89;
      if (boosted) {
        const slot = this.slots.findIndex(until => until <= e.t);
        e.aura = slot >= 0;
        if(jet)e.delay=.04+.03*((w.hit.size-1)%5)/4;
        if (slot >= 0) this.slots[slot] = e.t+.32;
        if (this.clock-this.tick >= .06) {
          this.snd("metal-glint", this.p.set(x,e.y,z), .24,.96+.08*rnd(e.key));
          this.tick=this.clock;
        }
      }
      e.big = w.hit.size === 1 || w.hit.size % 3 === 0;
      this.audit.blades[w.index]!.hits++;
      this.audit.hits++;
      if (w.giant) {
        // Host bỏ qua quái đã chết. Nhấc quái nhỏ, đẩy trượt quái nặng trước khi tính sát thương.
        h.knock(i, w.dx, w.dz, this.reduced ? .56 : 5.6 + 1.4*rnd(i));
        if (!this.reduced && !h.airY?.(i)) {
          h.launch?.(i, w.dx, w.dz);
          if (h.airY?.(i)) this.audit.thrown++;
        }
        if (h.blow(i, w.dx, w.dz, 1.2)) this.audit.kills++;
        if (w.hit.size === 1) this.slam(70, 12, .34);
      } else {
        if (h.blow(i, w.dx, w.dz, w.last ? 1 : 0.9)) this.audit.kills++;
        h.knock(i, w.dx, w.dz, 0.3 + 0.3 * rnd(i));
        if (!this.reduced && e.key % 3 && !h.airY?.(i)) h.launch?.(i, w.dx, w.dz);
        if (w.hit.size === 1) this.slam(50, 4, 0.14);
      }
      if (this.clock - this.flesh >= 0.04) {
        this.snd("fs-flesh-" + ((this.audit.hits % 4) + 1), this.p.set(x, 1, z), w.giant ? .46 : .35, w.giant ? .86 : 1);
        this.flesh = this.clock;
      }
    }
  }
  private tailGlints(w: Wave, s: number, width: number, length: number, gain: number, group:THREE.Group) {
    for (let i = 0; i < 36; i++) {
      const k = i + 43 * w.index;
      const u = (s - rnd(k) * 0.43) / (0.3 + 0.3 * rnd(k + 75));
      if (u <= 0 || u >= 1) continue;
      const x = (i % 2 ? 1 : -1) * (0.32 + 0.54 * rnd(k + 141)) * (1 - 0.81 * u);
      const z = width * sag(x);
      if (z >= length) continue;
      const depth = Math.min(6, 0.45 * (length - z));
      this.p.set(x * width * 0.5, 0.2 + 0.4 * u, z + depth * (0.22 + 0.74 * rnd(k + 86)));
      if (rolled) this.p.multiplyScalar(group.scale.x).applyQuaternion(group.quaternion).add(group.position);
      else this.p.applyQuaternion(w.group.quaternion).add(w.tip);
      this.cards.shine.billboard(
        this.host.camera,
        this.p,
        0.58 + 0.82 * rnd(k + 90),
        0.88 * gain * Math.sin(Math.PI * u),
        0,
        k + u,
      );
    }
  }

  private hitOpacity(p: THREE.Vector3) {
    if (standing)return .65;
    const final = this.waves[5]!;
    if ((!energized && !composite) || this.clock >= (sweepFinish ? final.t0 + final.end : 5.55)) return 1;
    const w = sweepFinish && this.clock >= final.t0 ? final : this.waves[Math.floor(this.clock / 0.85) - 1];
    if (!w) return 1;
    const x = p.x - w.tip.x,
      z = p.z - w.tip.z,
      width = w.body.mesh.scale.x;
    const side = (2 * (z * w.dx - x * w.dz)) / width;
    const back = -x * w.dx - z * w.dz,
      edge = width * sag(side);
    return Math.abs(side) <= 1 && back >= edge && back <= edge + 0.45 * (w.hero.y - edge) ? 0.4 : 1;
  }

  private stroke(pool:StarInst,p:THREE.Vector3,angle:number,width:number,length:number,a:number,tint:readonly number[]=pearl) {
    this.q.setFromAxisAngle(up,-angle).multiply(flat);
    pool.plane(p,this.q,width,a,0,tint,length*pool.aspect/width);
  }
  private speedLines(w:Wave,s:number,end:number) {
    if(jet || w.giant){
      if(s>=end)return;
      for(let i=0;i<44;i++){
        const k=i+101*w.index,life=.31+.16*rnd(k),u=(s/life+rnd(k+12))%1;
        const f=1.88*(rnd(k+32)-.5),width=w.widthAt(s),edge=width*sag(f);
        const gap=Math.max(0,w.hero.y-edge), back=edge+Math.min(6,.45*gap)+u*Math.min(6,.55*gap);
        const p=this.p.set(width*.5*f*(1-.24*u),.17+.46*rnd(k+6),back).applyQuaternion(w.group.quaternion).add(w.tip);
        const a=Math.sin(Math.PI*u)*(.9+.35*sat(1-s/.2))*sat((end-s)/.12)*(rising ? ease((s-.13)/.1) : 1); // màn nhòe lúc phóng sẽ kéo vệt thành ô vuông
        this.stroke(this.extras.speed,p,w.angle+Math.PI,.16+.16*rnd(k+9),.65+.8*rnd(k+13),a);
        if(i%5===0)this.extras.twinkle.billboard(this.host.camera,p,.65,a,0,k+s*6);
      }
      return;
    }
    for(let i=0;i<80;i++){
      const k=i+101*w.index, birth=(i/80)*Math.min(end,.82), t=s-birth, u=t/(.31+.17*rnd(k));
      if(u<0 || u>=1) continue;
      const width=w.widthAt(birth), f=(rnd(k+45)-.5)*1.88;
      const side=width*.5*f, d=.5+this.distance(w,birth)-width*sag(f)-t*(6+6*rnd(k+56));
      const p=this.p.set(w.hand.x+w.dx*d-w.dz*side,.46+rnd(k+32),w.hand.z+w.dz*d+w.dx*side);
      const a=(1-u)*(.85+.52*sat(1-s/.2));
      this.stroke(this.extras.speed,p,w.angle+Math.PI,.14+.15*rnd(k+9),.62+.87*rnd(k+13),a);
      if(i%6===0) this.extras.twinkle.billboard(this.host.camera,p,.54,a,0,k+t*6);
    }
  }
  private contact(e:(typeof this.impacts)[number],t:number) {
    if (e.giant) {
      // Tia kéo theo thân bị hất, nhường khoảng tối ngay trước mặt quái.
      const u = sat(t / .32);
      for (let j=0; j<(this.reduced ? 2 : 5); j++) {
        const k=e.key*5+j, a=e.angle+.92*(rnd(k)-.5);
        const d=.46+out(u)*(1.8+2.4*rnd(k+51));
        this.p.set(e.x+Math.sin(a)*d, e.y+.18+u*(1-u)*3*rnd(k+13), e.z-Math.cos(a)*d);
        this.stroke(this.extras.chips,this.p,a,.14+.14*rnd(k+12),1.5+.9*rnd(k+11),.71*Math.sin(u*Math.PI),pearl);
      }
      return;
    }
    if(jet && (t-=e.delay)<0)return;
    const {x,y,z,key,angle}=e, a=1-t/.32, p=this.p, c=this.extras;
    const side=rnd(key)>.5?1:-1;
    if(e.aura){
      const b=angle+side*(.37+.39*rnd(key+6)), d=.21+.68*out(t/.22);
      p.set(x+Math.sin(b)*d,y+.32,z-Math.cos(b)*d);
      this.stroke(c.slash,p,b,jet?.83:.56,jet?2.23:1.86,(jet?1.05:1.6)*sat(a*1.6),platinum);
      c.ripple.ground(p.set(x,.12,z),jet?3.88*out(t/.105):3.55*out(t/.18),jet?.89*a:.65*a,0,key,pearl);
      if(t<.2) for(const sign of [-1,1]){
        const r=.58+.21*rnd(key+sign), shift=t*9-.53;
        p.set(x+Math.cos(angle)*sign*r+Math.sin(angle)*shift,y*.78,z+Math.sin(angle)*sign*r-Math.cos(angle)*shift);
        this.stroke(c.gust,p,angle,jet?.54:.47,1.46,(jet?.61:.84)*(1-t/.2));
      }
    }
    for(let i=0;i<(jet?20:16);i++){
      const k=key*17+i,b=angle+(rnd(k)-.5)*3.48,d=(.24+out(t/.32)*1.56)*(.5+.5*rnd(k+8));
      p.set(x+Math.sin(b)*d,y+.18+t*2*rnd(k+3),z-Math.cos(b)*d);
      this.stroke(c.chips,p,b,(jet?.19:.13)+.1*rnd(k+9),.28+.57*rnd(k+14),jet?.86*a:a);
      if(i===2) c.glint.billboard(this.host.camera,p,.77,a,0,t*8);
    }
  }
  private hitFx() {
    const c = this.cards,
      p = this.p,
      cam = this.host.camera;
    for (const e of this.impacts) {
      const t = this.clock - e.t;
      if (t < 0 || t > 1.5) continue;
      if (t < .32 && (e.giant || (boosted && this.clock < 5.55))) this.contact(e,t);
      const { x, y, z, key, angle, big } = e;
      if(standing && t<.15){
        const wave=this.waves.find(w=>w.angle===angle);
        if(wave)for(const b of wave.blades){
          this.q.copy(cam.quaternion).multiply(this.spin.setFromAxisAngle(this.chipScale.set(0,0,1),b.tilt));
          c.flash.plane(p.set(x,y,z),this.q,2.6+1.7*out(t/.115),1.34*fade(t,.025,.125),0,pearl,.43);
        }
      }
      if (t < 0.35) {
        const age = this.clock - e.flash;
        const amber = horizontal ? pearl : [0.9, 0.41, 0.105] as const;
        p.set(x, y, z);
        const duration = undertowDeep ? .175 : .115;
        if (age >= 0 && age < duration) {
          const a = sat((duration - age) / (duration - .04)) * (e.giant ? .64 : 1);
          if(horizontal){
            const dir=-angle+.28*(rnd(key)-.5) + (undertowDeep ? (key % 2 ? .39 : -.39) : 0);
            this.q.copy(cam.quaternion).multiply(this.spin.setFromAxisAngle(this.chipScale.set(0,0,1),dir));
            const stretch = undertowDeep ? .68 + .43 * out(age / .085) : .84 + .24 * out(age / .07);
            c.flash.plane(p,this.q,(big?4.6:3.5)*stretch,a*(this.reduced?.68:1.24),0,pearl,undertowDeep ? .7 : .49);
          }
          const glint = undertowDeep ? (e.giant ? .36 : .64) * fade(age, .02, .073) : a;
          c[key % 2 ? "x0" : "x1"].billboard(cam, p, horizontal?2.24:1.6, 1.4 * glint, 0, -angle + 0.45 * (rnd(key) - 0.5));
          c.lens.billboard(cam, p, 1.5, glint, 0, angle, amber);
        }
        if (e.giant) p.addScaledVector(this.back.set(Math.sin(angle),0,-Math.cos(angle)),.6);
        this.plane("spray", p, 2.3, 1.8, (e.giant ? .49 : .76) * sat(1 - t / .3), Math.PI / 2 - angle, t * 78, amber);
        for (let i = 0; i < 16; i++) {
          const r = rnd(key * 17 + i),
            b = angle + (r - 0.5) * 2.25;
          // Lúc trúng, hạt văng từ vai trước. Tránh chồng 16 tia lên đầu quái nhỏ.
          const start = e.giant ? .54 + .39 * rnd(83+key+i) : 0;
          const d = start + (i < 4 ? 2.5 : 2 * rnd(key + i + 2)) * out(t / .35);
          p.set(x + Math.sin(b) * d, y + Math.sin(t * 9) * r, z - Math.cos(b) * d);
          if (i < 4) c.shard.billboard(cam, p, 0.5, 1 - t / 0.35, 0, r * tau + t * 6);
          if(horizontal && i<5 && (!this.reduced || i<3)){
            const size=.18+(.54+.62*r)*fade(t,0,.29);
            this.q.setFromAxisAngle(up,-b).multiply(flat);
            c.star.plane(p,this.q,.23,(e.giant ? .56 : .87)*fade(t,.044,.29),0,pearl,size/.23);
          }
          this.plane("spark", p, 0.34, 0.59, 0.7 * sat(1 - t / 0.27), -b, 0, amber);
        }
        c[big ? "a" : key % 2 ? "c" : "d"].ground(
          p.set(x, 0.09, z),
          (big ? 3.5 : 2.6) * out(t / 0.3),
          0.2 * sat(1 - t / 0.3),
          0,
          0,
          blue,
        );
      }
      if(painted && e.crack && (horizontal || e.t<5.1)){
        const layer=[this.groundPools.crack,this.groundPools.crackB,this.groundPools.crackE,this.groundPools.branch][e.crack-1]!;
        if(horizontal){
          this.q.setFromAxisAngle(up,-angle+.43*(rnd(key)-.5)).multiply(flat);
          this.seam[0]=.56*ease(t/.23);
          this.seam[1]=fade(t,.19,.88);
          layer.plane(p.set(x,.1,z),this.q,4.6+1.9*rnd(key),.81*fade(t,.69,.67),0,this.seam,.46);
          this.groundPools.halo!.plane(p,this.q,4.6,.43*fade(t,.15,.66),0,pearl,.34);
        } else layer.ground(p.set(x,.1,z),2.5+rnd(key),.95*fade(t,.87,.63),0,key,
          [.55*ease(t/.34),fade(t,.38,.92),0]);
      } else if (e.crack && t < 1.5)
        this.fracture(
          [c.crack, c.crackB, c.crackE, c.branch][e.crack - 1]!,
          p.set(x, 0.1, z),
          4.4 + 1.8 * rnd(key),
          key,
          t,
          0.95 * fade(t, 1, 0.5),
        );
      if (legacy && big && t < 0.8) {
        p.set(x, 0.075, z);
        c.scar.ground(p, 2.8, 0.48 * Math.sin((Math.PI * t) / 0.8), 0, key, dark);
        c[key % 2 ? "crackB" : "crackE"].ground(p, 2.8, 0.75 * sat(1 - t / 0.65), 0, key);
      }
      if (waking || painted) {
        if(t < .6 && rnd(key)<1/3){
          const a=ease(t/.07)*ease((.6-t)/.39), size=.8+.8*out(t/.46);
          p.set(x+.7*t*Math.sin(angle),.055,z-.7*t*Math.cos(angle));
          c.smoke.ground(p,size,.21*a*sat(this.look.mist)*this.hitOpacity(p),4+t*14,key,grey);
          c.dust.ground(p,size*.83,.09*a*this.hitOpacity(p),0,key-t,grey);
        }
      } else if (t < 1.2) {
        const a = sat(t / 0.074) * sat((1.2 - t) / 0.48),
          size = 2 + 3 * out(t / 0.34);
        p.set(x + (rnd(key) - 0.5) * t * 2, 0.5 + t, z + 0.84 + t);
        c.smoke.billboard(cam, p, size, 0.6 * a * this.look.mist * this.hitOpacity(p), 4 + t * 14, rnd(key) * 2, grey);
        if (big) {
          p.x += (rnd(key) - 0.5) * 5;
          p.y += 0.65;
          c.smoke.billboard(cam, p, size, 0.6 * a * this.hitOpacity(p), 6 + t * 12, key - t, grey);
        }
        c.dust.billboard(cam, p, size * 0.83, 0.18 * a * this.hitOpacity(p), 0, key - t, grey);
      }
      for (let i = 0; i < 3; i++) {
        const a = sat((t - 0.1 * i) / 1.3);
        p.set(x + Math.sin(key + i), 0.3 + a, z + 0.54 * Math.cos(key + i));
        if (legacy) c.mist.billboard(cam, p, 0.2 + a, 0.2 * Math.sin(Math.PI * a), 0, i, blue);
        if (i < 2) c.shine.billboard(cam, p, 1, 0.22 * sat(1 - a * 2.17));
      }
    }
  }
  private detonate() {
    const h = this.host,
      f = h.targets,
      o = this.center.copy(this.waves[5]!.tip);
    if (!legacy) this.rocks.reset(o, this.seed);
    this.audit.finT = this.clock;
    this.slam(135, 11, 0.35);
    this.snd("ult-climax-boom", o, 0.8);
    const n = f.inCapsule(o.x, o.z, o.x, o.z, 8.5, this.scratch);
    for (let j = 0; j < n; j++) {
      const i = this.scratch[j]!;
      if (!f.alive(i)) continue;
      const dx = f.x(i) - o.x,
        dz = f.z(i) - o.z,
        r = Math.hypot(dx, dz) || 1;
      h.knock(i, dx / r, dz / r, 6 + 3 * rnd(i));
      if (!this.reduced && !h.airY?.(i)) h.launch?.(i, dx / r, dz / r);
      this.audit.thrown++;
    }
  }
  private back = new THREE.Vector3();
  private seam: [number, number, number] = [0, 0, 0];
  private fracture(pool: StarInst, p: THREE.Vector3, size: number, angle: number, t: number, alpha: number) {
    this.seam[0] = 0.55 * ease(t / 0.34);
    this.seam[1] = 0.016 + 0.98 * fade(t, 0.24, 1.84);
    pool.ground(p, size, alpha, 0, angle, this.seam);
  }
  private finale(t: number) {
    if (legacy) return this.finaleC7(t);
    const c = this.cards,
      cam = this.host.camera,
      g = this.center,
      p = this.p;
    const gain = this.reduced ? 0.6 : 1,
      cool = fade(t, 2.43, 0.82);
    this.rocks.update(t, cool, this.reduced, c.dust, cam);
    if (t < 1.5) this.host.light(p.copy(g).setY(1.1), 6 * (1 - t / 1.5));
    if (t < 1.2) {
      const shockSize = (8.5 * 1536) / 471;
      const front = undertowDeep ? out(t / .145) : 1;
      // Giữ viền 8,5 m tại khung trúng. Sóng sáng từ lõi đuổi tới viền.
      c.a.ground(p.copy(g).setY(.075), shockSize, (.18 + .63 * front) * fade(t, .09, .53), 0, .32, pearl);
      if (front < 1)
        c.a.ground(p, shockSize * (.22 + .78 * front), .81 * gain * (1 - front), 0, .32, blue);
      c.core.billboard(
        cam,
        p.copy(g).setY(1.15),
        (this.reduced ? 7 : horizontal ? 10.5 : 9) + ease(t / 0.16) * 3,
        0.51 * gain * fade(t, 0.025, 0.135),
        0,
        0,
        horizontal ? [3.3, 3.8, 4.2] : [3.8, 3.74, 3.6],
      );
      if (t >= 2 / 60 - 1e-6) {
        c.cloud.ground(
          p.copy(g).setY(0.06),
          ((8.5 + 2 * ease(t / 0.8)) * 1536) / 364,
          0.43 * gain * ease((t - 0.033) / 0.07) * fade(t, 0.18, 0.88),
          0,
          0,
          silverFinale ? iceDust : platinum,
        );
        for (const a of [0.32, 1.39, 3.67, 5.1]) {
          c.rays.billboard(
            cam,
            p.set(g.x + 2 * Math.cos(a), 1.4 + 2 * Math.sin(a), g.z),
            7,
            0.58 * gain * fade(t, 0.09, 0.28),
            0,
            a - 0.78,
            platinum,
          );
        }
      }
      if (t > 0.08)
        c.a.ground(p.copy(g).setY(0.08), 6 + 29 * ease((t - 0.08) / 0.65), 0.52 * fade(t, 0.21, 0.54), 0, 0.53, pearl);
      for (let j = 0; j < (this.reduced ? 54 : 90); j++) {
        const h = rnd(j + 16),
          u = t / (0.52 + 0.56 * h);
        if (u >= 1) continue;
        const a = 0.43 + j * 2.4,
          r = (3 + rnd(j) * 8) * out(u);
        p.set(g.x + r * Math.cos(a), 0.25 + u * (1 - u) * (5 + 12 * h), g.z + r * Math.sin(a));
        c.dot.billboard(cam, p, 0.45 + 0.84 * h, fade(u, 0.36, 0.64), 0, 0, j % 3 ? platinum : pearl);
      }
    }
    // Neo mạng nứt vào tâm vụ nổ, kể cả khi không vẽ tro.
    p.copy(g);
    if (!silverFinale) {
      if (surging) {
        this.seam[0] = .47 * out(t / .34);
        c.ash.ground(p.setY(.19), 22.5, .99 * cool, 0, .12, this.seam);
      } else c.ash.ground(p.setY(0.05), 13, 0.88 * cool, 0, 0.12, dark);
    }
    if(horizontal) {
      // Các nhánh ở xa tâm nhận ánh sáng sau.
      const layers=this.groundPools;
      this.fracture(layers.crack!,p.setY(surging ? .20 : .12),19,.74,t,.93*cool);
      for(let j=0;j<8;j++){
        const a=j*2.4+.17, r=3.2+2.55*rnd(j+6), age=t-.024*r;
        if(age<0)continue;
        p.set(g.x+r*Math.cos(a),surging ? .205 : .14,g.z+r*Math.sin(a));
        const shard=j%3===0 ? layers.crackB! : j%3===1 ? layers.crackE! : layers.branch!;
        this.fracture(shard,p,7.5+3.3*rnd(j+2),Math.PI-a,age,.88*cool);
        layers.halo!.ground(p,4.6,.48*ease(age/.12)*fade(age,.15,.84)*gain,0,a,blue);
        c.shine.billboard(cam,p,.77,.68*ease(age/.1)*fade(age,.42,1.3),0,a,pearl);
      }
    } else {
    this.fracture(c.crack, p.setY(0.12), 20, 0.74, t, cool);
    for (let j = 0; j < 4; j++) {
      const a = j * 2.4 + 0.17,
        r = 3.5 + 2.4 * rnd(j + 6);
      p.set(g.x + r * Math.cos(a), 0.14, g.z + r * Math.sin(a));
      this.fracture(c.crack, p, 8.4 + rnd(j) * 2, a, t, 0.85 * cool);
      this.fracture(c.branch, p, r * 3.15, Math.PI - a - 0.19, t, cool);
    }
    }
    for (let j = 0; j < 7; j++) {
      const h = rnd(j + 4),
        u = sat((t - 0.064 * h) / (3.25 - 0.064 * h));
      if (!u) continue;
      const a = j * 2.4 + 0.34 + 0.34 * (rnd(j + 9) - 0.5);
      const r = (4.6 + 3.1 * h) * out(u * 9) + u * 1.4;
      const opacity = silverFinale ? .36 * gain : horizontal ? .46 * gain : .89;
      const decay = silverFinale ? fade(u, .26 + .1 * h, .57) : fade(u, .49, .51);
      for (let k = 0; k < 3; k++) {
        const d = r + 0.56 * (k - 1),
          size = 1.1 + (3.3 + 1.15 * rnd(j + 30) - 0.54 * k) * out(u * 12);
        p.set(g.x + d * Math.cos(a), 0.42 + u * (2 + 3 * h) + k * 0.48 + h * 0.71, g.z + d * Math.sin(a));
        c.plume.billboard(
          cam,
          p,
          size * this.look.cloudScale,
          opacity * this.look.cloudGain * ease(u * 16) * decay,
          3 + k + 19 * u,
          a + k * 2 + u * (j % 2 ? 1 : -1),
          silverFinale ? silverMist : horizontal ? grey : [0.58, 0.58, 0.57],
        );
      }
    }
  }

  private finaleC7(t: number) {
    const { jets, rays, ray, surge } = this.oldBurst!;
    const c = this.cards,
      p = this.p,
      cam = this.host.camera,
      { x, z } = this.center;
    rays.visible = t < 0.22;
    rays.position.copy(this.center);
    ray.uniforms.time.value = t;
    ray.uniforms.fade.value = sat((0.22 - t) / 0.09);
    jets.visible = t < 0.96;
    jets.position.copy(this.center);
    surge.uniforms.time.value = t;
    surge.uniforms.fade.value = sat(t / 0.055) * sat((0.96 - t) / 0.32);
    p.set(x, 1.1, z);
    if (t < 1.5) this.host.light(p, 6 * (1 - t / 1.5));
    if (t < 0.16) c.core.billboard(cam, p, 2, 3.1 * (1 - t / 0.16));
    if (t < 0.76) {
      const a = sat(1 - t / 0.76);
      c.a.ground(p.setY(0.12), 26 * out((t + 0.03) / 0.24), 0.58 * a, 0, 0, pearl);
      if (t > 0.033) c.cloud.ground(p, 20 * out((t - 0.033) / 0.5), 0.66 * a, 0, 0, grey);
    }
    c.ash.ground(p.set(x, 0.05, z), 11, 0.47 * sat(3.25 - t), 0, 0, dark);
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6;
      p.set(x + 3 * Math.cos(a), 0.07, z + 3 * Math.sin(a));
      c.scar.ground(p, 5, 0.7 * sat(3.25 - t), 0, a, dark);
      c.crack.ground(p, 5, 0.86 * sat(2 - t), 0, a);
    }
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4,
        r = rnd(i + 4),
        s = sat((t - 0.035 * r) / 2.6);
      const d = (3 + r * 8) * out(s * 18);
      p.set(x + d * Math.cos(a), 0.55 + 3 * s + r, z + d * Math.sin(a));
      if (i < 8 && s > 0 && s < 1) {
        const az = (i * tau) / 8 + 0.13 * r;
        const radius = (5.1 + 2.4 * r) * out(s * 9) + 1.6 * s;
        const opacity = 0.95 * this.look.mist * sat(s * 42) * sat((1 - s) * 1.85);
        for (let k = 0; k < 3; k++) {
          const size = 1.3 + (4.4 + 1.8 * rnd(i) - k * 0.79) * out(s * 12);
          const dist = radius + (k - 1) * 1.34;
          p.set(x + dist * Math.cos(az), 0.65 + s * 3 + k * 0.32, z + dist * Math.sin(az));
          c.plume.billboard(
            cam,
            p,
            size * this.look.plume,
            opacity,
            4 + k + 18 * s,
            a + k * 2 + s * (i % 2 ? 1 : -1),
            grey,
          );
        }
        p.set(x + d * Math.cos(a), 0.55 + 3 * s + r, z + d * Math.sin(a));
      }
      p.y += 0.8;
      c.star.billboard(cam, p, 1.2, 0.75 * sat(1 - t / 0.64));
      if (t < 0.95) c.spray.billboard(cam, p, 3.8, 0.73 * sat(1 - t / 0.95), 2 + t * 22, a, pearl);
      const k = (t + r) % 1;
      if (t < 1.5 || i % 4 === 0) c.glitter.billboard(cam, p, 3, 0.85 * sat((3.25 - t) * 2), 48 * k);
    }
  }
  // Phép đo chỉ đổi visibility trong một lần dựng lại cùng khung, không bước thời gian.
  measure(flags: Partial<Record<"groove"|"cutSparks"|"oldHalo"|"backdrop"|"backdropGlow"|"backdropStrokes"|"backdropShear"|"groundK"|"cracks"|"jetwake" | "hitSmoke" | "flame" | "flameCards" | "launch" | "thrust" | "hitAura" | "tail" | "flow" | "water" | "flash" | "smoke" | "blade" | "other", boolean>> = {}) {
    const { water = true, flash = true, smoke = true, blade = true, other = true } = flags;
    const saved = new Map<THREE.Object3D, boolean>();
    const hide = (m: THREE.Object3D) => {
      saved.set(m, m.visible);
      m.visible = false;
    };
    if(boosted && flags.launch===false){
      for(const part of [this.extras.cone,this.extras.heel,this.extras.dustRing,this.extras.fall])
        if(part)hide(part.mesh);
    }
    for(const [key,layer] of Object.entries(this.groundPools)){
      if(flags.groundK===false || (flags.cracks===false && (key.startsWith("crack") || key==="branch"))) hide(layer.mesh);
    }
    // other=false đã ẩn mọi thẻ ở dưới. Tránh lưu trạng thái của tro hai lần.
    if (surging && other && flags.groundK === false) hide(this.cards.ash.mesh);
    if (this.imprint && (flags.groundK===false || flags.cracks===false)) hide(this.imprint.mesh);
    if (this.blaze && flags.groundK===false) hide(this.blaze.mesh);
    if(flags.oldHalo===false)hide(this.cards.halo.mesh);
    if(!painted && flags.cracks===false) for(const key of ["crack","crackB","crackE","branch"] as const) hide(this.cards[key].mesh);
    if(flags.jetwake===false && waking) hide(this.extras.speed.mesh);
    if(flags.hitSmoke===false && other){
      hide(this.cards.smoke.mesh);
      hide(this.cards.dust.mesh);
    }
    if (flags.hitAura === false) hide(this.hitAura);
    if (flags.thrust === false) hide(this.thrust);
    const muted: THREE.IUniform[] = [];
    if(flags.groove===false) hide(this.groove);
    if(flags.cutSparks===false && this.cutPools.star) hide(this.cutPools.star.mesh);
    for (const wave of this.waves) for(const w of wave.blades) {
      if (boosted && flags.thrust === false && w.flow) {
        const gain = w.flow.mesh.material.uniforms.thrust!;
        gain.value=0;
        muted.push(gain);
      }
      if(w.fan) for(const key of Object.keys(w.fan) as (keyof typeof w.fan)[]){
        if(flags.backdrop===false || flags[key]===false)hide(w.fan[key].mesh);
      }
      if(w.wake && flags.jetwake===false) hide(w.wake.mesh);
      if(w.fire){
        if(flags.flame===false) hide(w.fire.ribbon.mesh);
        if(flags.flame===false || flags.flameCards===false) hide(w.fire.cards.mesh);
      }
      if (flags.tail === false && w.tail) hide(w.tail.mesh);
      if (flags.flow === false && w.flow) hide(w.flow.mesh);
      if (!water && w.water) hide(w.water.mesh);
      if(w.standing){
        if(flags.flow===false)hide(w.standing.wind.mesh);
      }
      if (!blade) for (const part of [w.body, w.shell]) hide(part.mesh);
      if (!blade || (boosted && flags.thrust === false)) for (const part of w.echoes) hide(part.mesh);
    }
    if (!other && this.oldBurst) {
      hide(this.oldBurst.jets);
      hide(this.oldBurst.rays);
    }
    for (const key of Object.keys(this.cards) as Part[]) {
      if (!(key === "plume" ? smoke : ["x0", "x1", "lens"].includes(key) ? flash : other)) hide(this.cards[key].mesh);
    }
    return () => {
      for (const gain of muted) gain.value=1;
      saved.forEach((visible, m) => {
        m.visible = visible;
      });
    };
  }

  // Đọc alpha của atlas đã trộn normal, trước bloom và chuyển màu màn hình.
  smokeAlpha() {
    const mesh = this.cards.plume.mesh;
    const old = mesh.onAfterRender;
    const result = { data: "" };
    mesh.onAfterRender = (renderer, _scene, camera) => {
      mesh.onAfterRender = old;
      const target = new THREE.WebGLRenderTarget(1920, 1080);
      const scene = new THREE.Scene();
      const copy = mesh.clone();
      scene.add(copy);
      const previous = renderer.getRenderTarget(),
        bg = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha(),
        auto = renderer.autoClear;
      const pixels = new Uint8Array(1920 * 1080 * 4);
      try {
        renderer.setRenderTarget(target);
        renderer.setClearColor(0, 0);
        renderer.autoClear = true;
        renderer.render(scene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, 1920, 1080, pixels);
      } finally {
        renderer.setRenderTarget(previous);
        renderer.setClearColor(bg, alpha);
        renderer.autoClear = auto;
        target.dispose();
        copy.dispose();
      }
      const rows = [];
      for (let y = 1079; y >= 0; y--) {
        const row = new Uint8Array(1920);
        for (let x = 0; x < 1920; x++) row[x] = pixels[(y * 1920 + x) * 4 + 3]!;
        rows.push(String.fromCharCode(...row));
      }
      result.data = btoa(rows.join(""));
    };
    return result;
  }

  // Chỉ thả thời gian vật liệu khi xem dải chuyển động, cố định tư thế và camera.
  labTime = 0;
  update(dt: number) {
    if (!this.active) return;
    const prev = this.clock,
      t = (this.clock += dt);
    if (t >= 8.8 + LATE) {
      this.clear();
      return;
    }
    const cross = (at: number) => prev + 1e-7 < at && t + 1e-7 >= at;
    for (const pool of this.pools) pool.begin();
    for(const m of this.chips) m.count=0;
    if (t < 0.85) this.charge(t);
    const age = t - this.waves[5]!.t0, fate = Math.abs(age) < 1e-6 ? 0 : age, risen = this.rise && fate >= -finalWindup && fate < 2.7;
    if (risen) this.rise!.begin(fate, t);
    for (const w of this.waves) {
      const s = t - w.t0;
      const x = this.origin.x + w.dx * 10,
        z = this.origin.z + w.dz * 10;
      if (s < -1e-7) {
        if (s >= -0.15) this.host.anticipate(out(1 + s / 0.15), x, z, w.slot);
        if (w.giant && cross(w.t0 - finalWindup)) {
          this.snd("fs-hum", this.origin, .72, .92);
          this.snd("ult-preverb-swell", this.origin, .63, rising ? .86 : 1.24);
          if (rising) this.snd("twin-fire-breath", this.origin, .7, .8);
        }
        // Mỗi nhịp lớn một tiếng lửa, cao dần.
        if (rising && w.giant) for (let i = 0; i < 3; i++)
          if (cross(w.t0 - WINDUP + STEPS[i]!)) this.snd("twin-fire-whoosh-a", this.origin, .42 + .12*i, .92 + .16*i);
        const windup = w.giant ? finalWindup : .36;
        if (rising && w.last && s >= -windup) {
          this.charge(.85 * sat((s + windup) / (windup - QUIET)), true, this.rise!.live(s));
          this.host.hand(w.hand);
          this.rise!.hold(w as unknown as MoonBlade, w.hand, s, sag, t);
        } else if (undertowDeep && w.last && s >= -windup) this.charge(.85 * (1 + s / windup), true);
        continue;
      }
      if (cross(w.t0)) this.fire(w, x, z);
      if ((w.giant || (jet && t < 5.55)) && s < .48) this.exhaust(w, Math.max(0,s));
      if (s < 0.26) this.release(w, Math.max(0, s));
      if (cross(w.t0 + .1)) this.snd("fs-flyby-" + ((w.index % 3) + 2), this.p.set(x, 1, z),
        w.giant ? .76 : .42, w.giant ? .81 : 1);
      if (w.giant && cross(w.t0 + .44)) this.snd("fs-flyby-2", w.tip, .48, .93);
      for(const b of w.blades){
        if (s < (w.giant ? w.end + 1.2 : 2.39)) this.renderWave(w, Math.max(0, s),b);
        if(cutting && rollMode==="B" && b.tilt && this.groove.visible) this.carve(w,b,Math.max(0,s));
      }
    }
    if (risen) this.rise!.finish(fate, this.waves[5]!.hand, this.lip);
    this.hitFx();
    const last = this.waves[5]!;
    if (rising && this.gather && fate >= 0) this.gather.visible = false;
    else if (this.gather && t >= last.t0-1e-7) {
      const age=Math.max(0,t-last.t0);
      this.gather.visible=age<.095;
      this.gather.material.uniforms.power!.value=1;
      this.gather.material.uniforms.gain!.value=(this.reduced ? .62 : inhaling ? .9 : 1.30)*fade(age,0,inhaling ? .07 : .095);
      this.gather.scale.x=inhaling ? 1-.55*out(age/.095) : 1-.64*ease(age/.095);
    } else if (this.gather && !rising) this.gather.scale.x=1;
    if (this.blaze) {
      // Đất bắt lửa theo lưỡi, rồi còn hơi lửa cháy nhỏ dần.
      if (cross(last.t0 + .3)) this.snd("twin-fire-whoosh-a", this.origin, .42, .86);
      if (cross(last.t0 + .52)) this.snd("twin-fire-breath", this.origin, .6, .82);
      if (cross(last.t0 + 1.35)) this.snd("twin-fire-breath", this.origin, .34, .7);
    }
    if (last.giant && t > last.t0) {
      if (this.imprint) this.finishSweep(last, t-last.t0);
      else this.scour(last, t-last.t0);
    }
    if (!sweepFinish) {
      if (cross(5.55)) this.detonate();
      if (this.audit.finT) this.finale(Math.max(0, t - 5.55));
    }
    if (cross(6.2 + LATE)) this.snd("twin-glint-shimmer", this.origin, 0.3);
    if (cross(6.7 + LATE)) this.snd("ult-close-tail", this.origin, 0.5);
    for (const pool of this.pools) pool.end();
  }
}
