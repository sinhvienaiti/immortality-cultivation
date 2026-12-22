/** ?skin=rig (07/12): the Sketchfab "Chinese dragon" (MAXDESIGN-3D, CC-BY) flown by spline IK. Every spine bone sits on
 * the head's flown trail at (head distance − its bind distance from the snout) and faces the trail tangent, back up
 * (world Y, bank ≤ 25°), so the body follows the head like a swimming snake. Legs, fins and mane keep "Take 001". */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

const URL = "/art-src/lab/models/sketchfab-chinese-dragon/scene.gltf";
/** Tail tip → hip (tail chain, local +x points tailward), then hip → head (local +x points headward). */
const TAIL = Array.from({ length: 11 }, (_, i) => "drgon_0" + (216 - i));
const BODY = Array.from({ length: 23 }, (_, i) => "drgon_0" + (i + 3));
const SNOUT_U = 280; // model units from the head bone to the snout tip
/** Girth: skinned vertices pushed out along their normal (model units), as the model is slim at a 22 m body. */
const GIRTH = Number(new URLSearchParams(location.search).get("girth") ?? 1.5)
/** r2: cross-section ×THICK (bone local y,z) so the body reads chunky, head ×HEAD so horns and mane read at the play camera. */
const THICK = Number(new URLSearchParams(location.search).get("thick") ?? 1.15), HEAD = Number(new URLSearchParams(location.search).get("head") ?? 2.6);;
const MAX_BANK = 25 * Math.PI / 180;

export interface RigInput {
  visible: boolean; d: number; len: number; rev: number; exit: number; cut: number; tint: string;
  point: (x: number, out: THREE.Vector3) => THREE.Vector3; bank: (x: number) => number;
}
interface Bone { bone: THREE.Bone; dist: number; lf: THREE.Vector3; lu: THREE.Vector3 }
interface RigDragon { root: THREE.Group; bones: Bone[]; mixer: THREE.AnimationMixer; mat: THREE.ShaderMaterial }

const vert = /* glsl */`
  #include <common>
  #include <skinning_pars_vertex>
  attribute float aS; uniform float uGirth;
  varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vS;
  void main() {
    vUv = uv; vS = aS;
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    transformed += normalize(objectNormal) * uGirth * (1.0 - smoothstep(0.75, 1.0, aS));
    vec4 wp = modelMatrix * vec4(transformed, 1.0);
    vN = normalize(mat3(modelMatrix) * objectNormal); vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const frag = /* glsl */`
  uniform sampler2D uNormal; uniform sampler2D uEmis; uniform float uRev; uniform float uExit; uniform float uCut; uniform vec3 uTint; uniform float uTime; uniform float uEye;
  varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vS;
  void main() {
    vec3 n = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
    float scale = clamp(1.0 - n.z, 0.0, 1.0);               // scale edges from the model's normal map
    float detail = dot(texture2D(uEmis, vUv).rgb, vec3(0.333));
    float ndv = abs(dot(normalize(vN), normalize(vV)));
    float fres = pow(1.0 - ndv, 2.5);
    float head = 1.0 - smoothstep(0.1, 0.2, vS);
    vec3 ivory = vec3(1.0, 0.9, 0.66);
    float sc = smoothstep(0.04, 0.3, scale);                // scale edges glow gold, scale faces stay clear
    vec3 core = ivory * (0.08 + 0.12 * ndv) + vec3(1.0, 0.82, 0.45) * (sc * 0.95 + detail * 0.35);
    vec3 rimGold = vec3(1.0, 0.86, 0.5) * fres * 1.6;
    vec3 rimBlue = uTint * smoothstep(0.8, 0.97, 1.0 - ndv) * 0.8;
    float flow = 0.03 * sin(6.2831853 * (vS * 3.0 - uTime * 0.6));
    vec3 col = (core + rimGold + rimBlue) * (1.0 + flow);
    col = min(col, vec3(0.9)) * (1.0 - head) + col * head * 1.9;  // body ≤ 0.9, head HDR for bloom
    col = mix(col, vec3(1.6, 1.3, 0.8), uEye);
    float m = (1.0 - smoothstep(uRev - 0.06, uRev, vS)) * smoothstep(uCut, uCut + 0.04, vS) * (1.0 - uExit);
    float a = clamp((0.1 + 0.45 * sc + 0.6 * fres + 0.35 * head) * m, 0.0, 1.0);  // r2: clear gold, not milk
    gl_FragColor = vec4(col * a * 0.6, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class RigDragons {
  private list: RigDragon[] = [];
  private readonly q = new THREE.Quaternion(); private readonly m = new THREE.Matrix4(); private readonly ml = new THREE.Matrix4();
  private readonly inv = new THREE.Matrix4(); private readonly s = new THREE.Vector3();
  private readonly P = new THREE.Vector3(); private readonly A = new THREE.Vector3(); private readonly B = new THREE.Vector3();
  private readonly T = new THREE.Vector3(); private readonly U = new THREE.Vector3(); private readonly X = new THREE.Vector3();
  constructor(private readonly parent: THREE.Object3D) {}

  async load(count: number, bodyLen: number): Promise<void> {
    const g = await new GLTFLoader().loadAsync(URL);
    const tl = new THREE.TextureLoader(), base = "/art-src/lab/models/sketchfab-chinese-dragon/textures/";
    const nrm = tl.load(base + "MI_b09_00_drg_hair_normal.png"), emis = tl.load(base + "MI_b09_00_drg_hair_emissive.png");
    nrm.flipY = emis.flipY = false;
    for (let k = 0; k < count; k++) {
      const scene = cloneSkinned(g.scene) as THREE.Group, root = new THREE.Group(); root.add(scene); this.parent.add(root);
      root.updateMatrixWorld(true);
      const byName = (n: string): THREE.Bone => { const b = scene.getObjectByName(n); if (!b) throw new Error("bone " + n); return b as THREE.Bone; };
      const chain = [...TAIL, ...BODY].map(byName), pos = chain.map(b => b.getWorldPosition(new THREE.Vector3()));
      // Distances from the snout (head bone = SNOUT_U), in model units, walking head → tail.
      const du: number[] = new Array(chain.length); du[chain.length - 1] = SNOUT_U;
      for (let i = chain.length - 2; i >= 0; i--) du[i] = du[i + 1]! + pos[i]!.distanceTo(pos[i + 1]!);
      const total = du[0]!, f = bodyLen / total;
      root.scale.setScalar(f); root.updateMatrixWorld(true);
      const bones: Bone[] = chain.map((bone, i) => {
        const tailSide = i < TAIL.length;
        return { bone, dist: du[i]! * f, lf: new THREE.Vector3(tailSide ? -1 : 1, 0, 0), lu: new THREE.Vector3(0, 0, tailSide ? 1 : -1) };
      });
      // Body coordinate per vertex (0 snout → 1 tail) from the nearest bind spine bone.
      const mat = new THREE.ShaderMaterial({
        uniforms: { uNormal: { value: nrm }, uEmis: { value: emis }, uRev: { value: 0 }, uExit: { value: 0 }, uCut: { value: 0 }, uTint: { value: new THREE.Color("#7fd8ff") }, uTime: { value: 0 }, uEye: { value: 0 }, uGirth: { value: GIRTH } },
        vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.FrontSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      });
      scene.traverse(o => {
        const sm = o as THREE.SkinnedMesh; if (!sm.isSkinnedMesh) return;
        sm.frustumCulled = false;
        const geo = sm.geometry, p = geo.attributes.position!, aS = new Float32Array(p.count), v = new THREE.Vector3();
        sm.updateMatrixWorld(true);
        const toLocal = new THREE.Matrix4().copy(sm.matrixWorld).invert();
        const lp = pos.map(w => w.clone().multiplyScalar(f).applyMatrix4(toLocal)); // bind positions were taken at scale 1
        for (let j = 0; j < p.count; j++) {
          v.fromBufferAttribute(p, j); let best = 0, bd = Infinity;
          for (let i = 0; i < lp.length; i++) { const d = v.distanceToSquared(lp[i]!); if (d < bd) { bd = d; best = i; } }
          aS[j] = du[best]! / total;
        }
        // Snout vertices sit ahead of the head bone: pull them to 0.
        for (let j = 0; j < p.count; j++) if (aS[j]! <= SNOUT_U / total + 1e-4) aS[j] = 0.02;
        geo.setAttribute("aS", new THREE.BufferAttribute(aS, 1));
        const eye = ((sm.material as THREE.Material).name ?? "").includes("eye");
        const mm = mat.clone(); mm.uniforms = THREE.UniformsUtils.clone(mat.uniforms); mm.uniforms.uNormal!.value = nrm; mm.uniforms.uEmis!.value = emis;
        mm.uniforms.uEye!.value = eye ? 1 : 0; sm.material = mm; sm.renderOrder = 3;
      });
      const mixer = new THREE.AnimationMixer(scene), clip = g.animations[0];
      if (clip) {
        const skip = new Set([...TAIL, ...BODY]);
        // Keep only bones below the spine (legs, fins, mane, whiskers); drop the spine and everything above it.
        let n: THREE.Object3D | null = chain[TAIL.length]!.parent; while (n) { skip.add(n.name); n = n.parent; }
        const tracks = clip.tracks.filter(t => !skip.has(t.name.slice(0, t.name.lastIndexOf("."))));
        mixer.clipAction(new THREE.AnimationClip("legs", clip.duration, tracks), scene).play();
        mixer.setTime(k * 0.7);
      }
      root.visible = false;
      this.list.push({ root, bones, mixer, mat });
    }
  }

  update(i: number, inp: RigInput, dt: number, time: number): void {
    const r = this.list[i]; if (!r) return;
    r.root.visible = inp.visible; if (!inp.visible) return;
    r.mixer.update(dt);
    r.root.traverse(o => {
      const sm = o as THREE.SkinnedMesh; if (!sm.isSkinnedMesh) return;
      const u = (sm.material as THREE.ShaderMaterial).uniforms;
      u.uRev!.value = inp.rev; u.uExit!.value = inp.exit; u.uCut!.value = inp.cut; u.uTime!.value = time; (u.uTint!.value as THREE.Color).set(inp.tint);
    });
    const { P, A, B, T, U, X } = this;
    const f = r.root.scale.x;
    r.root.updateMatrixWorld(true);
    // Hip first (index TAIL.length), then head-ward, then tail-ward, so each parent is posed before its child.
    // r3: real flight in 3D: lifted off the ground (rises from the hero), a vertical and a sideways wave fixed on the
    // trail so every body bone passes through the crests as it swims; x<0 dives below ground behind the hero (no stretch).
    const H = 2.6, raw = inp.point, pt = (x: number, o: THREE.Vector3): THREE.Vector3 => {
      if (x < 0) { raw(0, o); raw(.3, this.T); const tx = this.T.x - o.x, tz = this.T.z - o.z, l = Math.hypot(tx, tz) || 1; o.x += tx / l * x; o.z += tz / l * x; o.y += x * 0.45; return o; }
      raw(x, o); raw(x + .3, this.T); const tx = this.T.x - o.x, tz = this.T.z - o.z, l = Math.hypot(tx, tz) || 1;
      const ramp = THREE.MathUtils.smoothstep(x, 0, 9), ph = x / 11.0 * 6.2831853 - time * 1.8;
      o.y += ramp * (H + 0.8 * Math.sin(ph)); const side = ramp * .9 * Math.sin(ph * .5 + 1.1);
      o.x += -tz / l * side; o.z += tx / l * side; return o;
    };
    inp = { ...inp, point: pt };
    const order = [...Array.from({ length: r.bones.length - TAIL.length }, (_, k) => TAIL.length + k), ...Array.from({ length: TAIL.length }, (_, k) => TAIL.length - 1 - k)];
    for (const idx of order) {
      const b = r.bones[idx]!, isHead = idx === r.bones.length - 1, x = inp.d - b.dist;
      inp.point(x, P); inp.point(x + .25, A); inp.point(x - .25, B); T.subVectors(A, B).normalize();
      U.set(0, 1, 0).addScaledVector(T, -T.y); if (U.lengthSq() < 1e-4) U.set(0, 0, 1); U.normalize();
      const bank = THREE.MathUtils.clamp(inp.bank(x), -MAX_BANK, MAX_BANK); U.applyAxisAngle(T, bank);
      X.crossVectors(T, U);
      // World basis (T, U, T×U) ← local basis (lf, lu, lf×lu)
      this.m.makeBasis(T, U, X);
      this.ml.makeBasis(b.lf, b.lu, this.s.crossVectors(b.lf, b.lu)); this.ml.invert();
      this.q.setFromRotationMatrix(this.m.multiply(this.ml));
      this.m.compose(P, this.q, isHead ? this.s.set(f * HEAD, f * HEAD, f * HEAD) : this.s.set(f, f * THICK, f * THICK));
      const par = b.bone.parent!; par.updateWorldMatrix(false, false);
      this.inv.copy(par.matrixWorld).invert();
      this.m.premultiply(this.inv).decompose(b.bone.position, b.bone.quaternion, b.bone.scale);
      b.bone.updateMatrixWorld(true);
    }
  }
}
