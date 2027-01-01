// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale4-shards.ts sha256 251e18c279db (26/12/2026, approved r6).
// r4 of Vạn Phong Vân: ink-shards.ts with `start0` (how far out, in radii, the flakes begin) and a free render order.
// const shards = new InkShards(parent, smokeVolume, new THREE.Color(0xa77aff))
// shards.enabled = true, shards.intensity = 1. Include shards.mesh in the scene warmup.
// shards.start(contactMetres, hitTick, radiusM) before flight. Ticks are 60 Hz.
// shards.update(tick, reduced, movingCentreMetres) each frame. Centre feeds the wake.
// shards.clear() on cancel. shards.dispose() on unload. The volume stays with its owner.
import * as THREE from "three";

// One closed, twisted spindle per instance. A crease on the lit side catches
// colour while the body remains dark even in front of additive fire.
function bodies() {
  const g = new THREE.InstancedBufferGeometry(), vertices: number[] = [], index: number[] = [];
  const sides = 7, steps = 14;
  for (let j = 0; j <= steps; j++) for (let k = 0; k < sides; k++) {
    const a = k * Math.PI * 2 / sides;
    vertices.push(j / steps, Math.cos(a), Math.sin(a));
    if (j) {
      const i = j * sides + k, n = j * sides + (k + 1) % sides;
      index.push(i - sides, n - sides, i, i, n - sides, n);
    }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3)); g.setIndex(index);
  let seed = 246;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const seeds: number[] = [];
  for (let i = 0; i < 120; i++) seeds.push((i * .381966 + rand() * .056) % 1, rand(), rand(), rand());
  g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  return g;
}
const vertexShader =/* glsl */ `
attribute vec4 aSeed;
uniform float age, radius, start0;
uniform vec3 origin, centre;
varying vec3 coord;
varying float side, alive;
void main(){
  float a=aSeed.x*6.283185, s=aSeed.y, b=aSeed.z, c=aSeed.w;
  float u=position.x, x=2.*u-1.;
  vec3 outDir=vec3(cos(a),0.,sin(a)), tangent=vec3(-outDir.z,0.,outDir.x);
  vec3 up=vec3(0.,1.,0.), p, axis;
  float len;
  if(age<0.){
    float f=fract(age*(.87+.41*c)+s);
    alive=smoothstep(0.,.16,f)*(1.-smoothstep(.61,1.,f))*smoothstep(-.54,-.27,age)*(1.-smoothstep(-.10,0.,age));
    vec3 back=normalize(centre-origin+up*.2);
    p=centre+radius*(outDir*(.94+.39*b)+back*(.08+1.8*f)+up*(c-.42));
    axis=normalize(back+outDir*.32+tangent*(b-.5));
    len=(.16+.36*b*b)*alive;
  } else {
    float t=age-.115*b*b;
    float k=clamp(t/(.55+.63*c),0.,1.);
    alive=smoothstep(-.02,.04,t)*(1.-smoothstep(.55,1.,k));
    float travel=1.-exp(-k*3.7);
    float lift=.16+(.74+3.3*s*s)*k*(1.-k)-.31*k*k;
    p=origin+radius*(outDir*(start0+(.94+1.46*b)*travel)+tangent*((c-.5)*.8*travel)+up*lift);
    axis=normalize(outDir+up*((.13+.97*s*s)*(1.-2.65*k))+tangent*(c-.5));
    len=(.15+.43*c*c)*(.45+.65*exp(-3.*k))*alive;
  }
  vec3 n=normalize(cross(axis,tangent)), m=cross(n,axis);
  float twist=(u-.5)*(1.6+2.*s)+s*6.+age*(1.+5.*b);
  vec3 wide=n*cos(twist)+m*sin(twist), thick=cross(axis,wide);
  float tip=pow(max(0.,1.-abs(x)),.78);
  float w=(.087+.103*s)*tip*(.84+.24*sin(u*18.+21.*c)+.13*sin(u*37.+a));
  vec3 bow=n*(.14+.25*b)*(1.-x*x)+m*(.12*sin(x*3.+a));
  p+=radius*len*(axis*x+bow+w*(wide*position.y+thick*position.z*.52));
  side=position.y;
  coord=vec3(u*.46+s,position.y*.18+c,position.z*.1+b);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const fragmentShader =/* glsl */ `
uniform highp sampler3D smoke;
uniform vec3 tint;
uniform float age,gain;
varying vec3 coord;
varying float side,alive;
void main(){
  vec3 q=coord+vec3(age*.46,0.,0.);
  vec4 a=texture(smoke,q), b=texture(smoke,q*vec3(2.8,1.35,1.)+.2*a.rgb);
  float fold=.55*a.r+.30*b.g+.15*a.g;
  float coverage=smoothstep(.16,.34,fold-.15*abs(side)-.32*(1.-alive));
  float rim=smoothstep(.48,.91,side+.44*(fold-.45));
  vec3 ink=vec3(.002,.0009,.006)+tint*(.017*fold+rim*(.34+.96*b.g));
  gl_FragColor=vec4(ink,gain*alive*coverage);
}`;

export class InkShards {
  enabled = false;
  intensity = 1;
  private hit = Infinity;
  private readonly u = {
    age: { value: 0 }, radius: { value: 1 }, start0: { value: .37 }, origin: { value: new THREE.Vector3() }, centre: { value: new THREE.Vector3() },
    gain: { value: 0 }, tint: { value: new THREE.Color() }, smoke: { value: null as THREE.Data3DTexture | null },
  };
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(parent: THREE.Object3D, volume: THREE.Data3DTexture, tint: THREE.Color, start0 = .37, order = 19) {
    this.u.start0.value = start0;
    this.u.smoke.value = volume;
    this.u.tint.value.copy(tint);
    this.mesh = new THREE.Mesh(bodies(), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, vertexShader, fragmentShader,
    }));
    this.mesh.visible = this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order; parent.add(this.mesh);
  }
  start(contact: THREE.Vector3, hitTick: number, radiusM: number) {
    this.hit = hitTick; this.u.origin.value.copy(contact); this.u.radius.value = radiusM;
  }
  update(tick: number, reduced = false, centre?: THREE.Vector3) {
    const age = (tick - this.hit) / 60;
    this.mesh.visible = this.enabled && this.intensity > 0 && age < 1.2 && (age >= 0 || (!!centre && age > -.54));
    if (!this.mesh.visible) return;
    this.mesh.geometry.instanceCount = age < 0 ? (reduced ? 18 : 36) : (reduced ? 72 : 120);
    this.u.centre.value.copy(centre ?? this.u.origin.value);
    this.u.gain.value = Math.min(1, this.intensity) * (reduced ? .68 : 1);
    this.u.age.value = age;
  }
  clear() { this.hit = Infinity; this.mesh.visible = false; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
