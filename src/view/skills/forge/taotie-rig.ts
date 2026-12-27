import { gameModels } from "../../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/taotie-rig.ts sha256 401826cb3be9 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** The approved Taotie rig for the lab's boss skills (Claude, 23/12/2026): one loader, its own clips, sockets, the heat in its painted bronze,
 * and the cauldron off its back cut out of the same mesh (the game's taotie-cauldron.ts does the same). Read from the game's folder, dev only. */
import * as THREE from "three";

const MODEL = "/assets/immortality-cultivation/beasts/kings/taotie-a.rig-ours.glb";
export const TALL = 11.5;
export type TaotieClip = "Attack_Beam" | "Attack_Lob" | "Attack_Pull" | "Attack_Stomp" | "Roar";
/** The boss the game already has on the field, lent to these modules: its own clips play under the game's animator, they read its sockets
 * and feed its veins. Set by view/taotie-films.ts while the modules are made. */
export const LENT: { rig: TaotieRig | null } = { rig: null };
export class TaotieRig {
  readonly root = new THREE.Group();
  readonly vein = { value: 0 };
  readonly mouth = new THREE.Vector3();
  readonly back = new THREE.Vector3();
  readonly along = new THREE.Vector3();
  private readonly mixer: THREE.AnimationMixer;
  private readonly idle: THREE.AnimationAction;
  private readonly act: THREE.AnimationAction;
  private readonly maw: THREE.Object3D | null;
  private readonly pot: THREE.Object3D | null;
  readonly bronze: THREE.MeshStandardMaterial;
  /** A rig over a boss that is somebody else's: `sockets` are read in world space, nothing is posed or placed. */
  static over(body: THREE.Object3D, sockets: { mouth: THREE.Object3D; cauldron: THREE.Object3D }, bronze: THREE.Material, cauldron: THREE.BufferGeometry): TaotieRig {
    const rig = Object.create(TaotieRig.prototype) as TaotieRig, own = rig as unknown as Record<string, unknown>, box = new THREE.Vector3();
    Object.assign(own, { root: new THREE.Group(), vein: { value: 0 }, mouth: new THREE.Vector3(), back: new THREE.Vector3(), along: new THREE.Vector3(0, 0, 1), bronze, aimed: new THREE.Vector3() });
    rig.read = () => { body.getWorldPosition(rig.root.position); rig.root.position.y = 0; rig.root.updateMatrixWorld(true); sockets.mouth.getWorldPosition(rig.mouth); sockets.cauldron.getWorldPosition(rig.back); };
    rig.stand = hero => { rig.read(); rig.along.set(hero.x - rig.root.position.x, 0, hero.z - rig.root.position.z); if (rig.along.lengthSq() < 1e-6) rig.along.set(0, 0, 1); rig.along.normalize(); };
    rig.play = () => {}; rig.update = () => {}; rig.rest = () => { rig.vein.value = 0; };
    rig.cauldron = () => { const g = cauldron.clone(); g.computeBoundingBox(); const b = g.boundingBox!, size = b.getSize(box), k = 1 / Math.max(size.x, size.z), mid = b.getCenter(new THREE.Vector3()); g.translate(-mid.x, -mid.y, -mid.z); g.scale(k, k, k); g.computeBoundingBox(); return g; };
    return rig;
  }
  private constructor(parent: THREE.Object3D, readonly scene: THREE.Group, clips: THREE.AnimationClip[], clip: TaotieClip, upload?: (t: THREE.Texture) => void) {
    this.root.add(scene); parent.add(this.root); this.root.name = "taotie-lab"; this.mixer = new THREE.AnimationMixer(scene);
    const find = (n: string) => { const c = clips.find(v => v.name === n); if (!c) throw Error("Taotie clip " + n); return c; };
    this.idle = this.mixer.clipAction(find("Idle")); this.act = this.mixer.clipAction(find(clip)).setLoop(THREE.LoopOnce, 1); this.act.clampWhenFinished = true; this.idle.play(); this.mixer.update(.01);
    scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(scene, true), k = TALL / (box.max.y - box.min.y); scene.scale.multiplyScalar(k); scene.position.y -= box.min.y * k;
    this.maw = scene.getObjectByName("FX_MOUTH") ?? null; this.pot = scene.getObjectByName("FX_CAULDRON") ?? null;
    const done = new Set<THREE.Material>(); let bronze: THREE.MeshStandardMaterial | null = null;
    scene.traverse(o => { if (!(o instanceof THREE.Mesh)) return; o.castShadow = true; o.frustumCulled = false; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (done.has(m)) continue; done.add(m); if (m instanceof THREE.MeshStandardMaterial) { bronze ??= m.clone(); for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) upload?.(t); } heat(m, this.vein); } });
    if (!bronze) throw Error("Taotie material"); this.bronze = bronze;
  }
  static async load(parent: THREE.Object3D, clip: TaotieClip, upload?: (t: THREE.Texture) => void) { if (LENT.rig) return LENT.rig; const { scene, animations } = await gameModels.loadAsync(MODEL); return new TaotieRig(parent, scene, animations, clip, upload); }
  stand(hero: THREE.Vector3, dx = -7.5, dz = -11.5) { this.root.position.set(hero.x + dx, 0, hero.z + dz); this.along.set(-dx, 0, -dz).normalize(); this.root.rotation.y = Math.atan2(-dx, -dz); this.read(); }
  read() { this.root.updateMatrixWorld(true); if (this.maw) this.maw.getWorldPosition(this.mouth); else this.mouth.copy(this.root.position).setY(TALL * .5); if (this.pot) this.pot.getWorldPosition(this.back); else this.back.copy(this.root.position).setY(TALL); }
  play(seconds: number) { this.act.reset().play(); this.idle.crossFadeTo(this.act, .18, false); this.act.timeScale = this.act.getClip().duration / seconds; }
  rest() { this.vein.value = 0; this.act.stop(); this.idle.reset().play(); }
  update(dt: number) { this.mixer.update(dt); }
  /** The cauldron alone: centred, one unit across its mouth, right way up. */
  cauldron() {
    let body: THREE.SkinnedMesh | null = null; this.scene.traverse(o => { if (o instanceof THREE.SkinnedMesh) body ??= o; }); if (!body) throw Error("Taotie body");
    const mesh = body as THREE.SkinnedMesh, src = mesh.geometry, joints = src.getAttribute("skinIndex"), weights = src.getAttribute("skinWeight"), index = src.index;
    const bones = new Set(mesh.skeleton.bones.flatMap((b, i) => b.name === "cauldron" || b.name === "ring" ? [i] : [])), on = new Uint8Array(joints.count);
    for (let v = 0; v < joints.count; v++) { let w = 0; for (let c = 0; c < 4; c++) if (bones.has(joints.getComponent(v, c))) w += weights.getComponent(v, c); on[v] = w >= .5 ? 1 : 0; }
    const keep: number[] = [], n = index?.count ?? joints.count; for (let t = 0; t < n; t += 3) { const a = index?.getX(t) ?? t, b = index?.getX(t + 1) ?? t + 1, c = index?.getX(t + 2) ?? t + 2; if (on[a] && on[b] && on[c]) keep.push(a, b, c); }
    if (!keep.length) throw Error("Taotie cauldron has no triangles of its own");
    const cut = src.clone(); cut.setIndex(keep); const g = cut.toNonIndexed(); cut.dispose(); g.deleteAttribute("skinIndex"); g.deleteAttribute("skinWeight");
    g.computeBoundingBox(); const box = g.boundingBox!, size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), k = 1 / Math.max(size.x, size.z); g.translate(-mid.x, -mid.y, -mid.z); g.scale(k, k, k); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
/** The bronze already painted on him glows from within, its engraving kept. */
export function heat(m: THREE.Material, vein: { value: number }) {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => { before(s, r); s.uniforms.uVein = vein; s.fragmentShader = "uniform float uVein;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
    float bronze = smoothstep(.05,.20,diffuseColor.r-max(diffuseColor.g*.96,diffuseColor.b*1.25))*smoothstep(.10,.42,diffuseColor.r), worn = dot(diffuseColor.rgb, vec3(.3,.6,.1));
    totalEmissiveRadiance += (vec3(1.0,.24,.03)*smoothstep(.16,.62,worn)*.55 + vec3(1.6,.7,.16)*pow(worn, 3.)*1.6)*bronze*uVein;`); };
  m.customProgramCacheKey = () => key() + "-taotie-heat"; m.needsUpdate = true;
}
