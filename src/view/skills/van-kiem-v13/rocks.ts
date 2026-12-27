import { gameImages } from "../../game-assets";
// Source: captures/tu-tien/sword-galaxy-v13/APPROVED-r1/src/sword-galaxy-v13-rocks.ts sha256 27a416ee2aa6 @22/12/2026 (motion, sizes, shader unchanged; the stones are loaded once and shared, the game's cards draw the dust).
/** Thrown stones: one small set per sword and one large set for the last blow. */
import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { LightCards } from "../light-sword/cards";

const TAU = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const fade = (v: number, t: number, d: number) => 1 - ease((v - t) / d);
const hash = (i: number) => { const n = Math.sin(i * 51.37 + 1.7) * 43758.5453; return n - Math.floor(n); };
const soil = [.02, .017, .014] as const, ash = [.13, .11, .095] as const;

// Real stones (cloudpiercer-v3.ts CleaveRocks): three sets thrown radially, one per blast.
const models = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];
const SMALL = 7, LARGE = 48, GRAVITY = 18;
const UP = THREE.Object3D.DEFAULT_UP;
/** Loaded once for every cast: three shapes at unit size with their material. */
export interface Stones { readonly parts: readonly { readonly name: string; readonly geometry: THREE.BufferGeometry; readonly material: THREE.Material }[]; readonly mineral: THREE.Texture; readonly maps: readonly THREE.Texture[]; dispose(): void }

export async function loadStones(loader: Pick<GLTFLoader, "loadAsync">, root: string): Promise<Stones> {
  const mineral = await gameImages.loadAsync(root + "cloudpiercer-v3/third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg");
  mineral.wrapS = mineral.wrapT = THREE.RepeatWrapping;
  const loads = await Promise.allSettled(models.map(async name => {
    const { scene } = await loader.loadAsync(root + "cloudpiercer-v3/lab/models/stress-props/" + name + ".glb");
    scene.updateMatrixWorld(true);
    const source = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const geo = source.geometry, pos = geo.getAttribute("position");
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
    material.roughness = .95;
    material.emissive.setRGB(.022, .017, .014);
    material.onBeforeCompile = shader => {
      shader.uniforms.mineral = { value: mineral };
      shader.vertexShader = "varying vec3 rockP, rockN;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        rockP = position * .74 + instanceColor;
        rockN = normal;
      `);
      shader.fragmentShader = "uniform sampler2D mineral; varying vec3 rockP, rockN;\n" +
        shader.fragmentShader.replace("#include <map_fragment>", `
          #include <map_fragment>
          vec3 weights = rockN * rockN;
          vec3 detail = vec3(texture2D(mineral, rockP.zy).g, texture2D(mineral, rockP.xz).g, texture2D(mineral, rockP.xy).g);
          float grain = dot(detail, weights) / max(.001, dot(weights,vec3(1.)));
          float baseTone = dot(diffuseColor.rgb, vec3(.3,.59,.11));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(baseTone),.94) * clamp(grain * 6.2 - .09, .37, 1.52);
        `);
    };
    return { name, geometry: geo, material };
  }));
  const parts = loads.flatMap(r => r.status === "fulfilled" ? [r.value] : []);
  const maps = parts.flatMap(({ material }) => Object.values(material).filter((v): v is THREE.Texture => v instanceof THREE.Texture));
  const dispose = (): void => { mineral.dispose(); for (const { geometry, material } of parts) { geometry.dispose(); material.dispose(); } for (const map of maps) map.dispose(); };
  const failed = loads.find(r => r.status === "rejected");
  if (failed) { dispose(); throw failed.reason; }
  return { parts, mineral, maps, dispose };
}

export class GalaxyRocks {
  /** Sets 0…sets−1 are small; set `sets` is the last blow's. */
  constructor(private readonly sets: number, parent: THREE.Object3D, stones: Stones) {
    this.total = sets * SMALL + LARGE;
    this.stones = Array.from({ length: this.total }, () => ({
      model: 0, x: 0, z: 0, vx: 0, vz: 0, vy: 0, spin: 0, yaw: 0, delay: 0,
      size: new THREE.Vector3(), axis: new THREE.Vector3(), tint: new THREE.Color(), rest: 0,
    }));
    this.live = Array.from({ length: sets + 1 }, () => false);
    this.meshes = stones.parts.map(({ name, geometry, material }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.ceil(this.total / 3) + sets + 1);
      mesh.name = "galaxy13-" + name;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color());
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      parent.add(mesh);
      return mesh;
    });
  }
  private readonly total: number;
  private readonly meshes: THREE.InstancedMesh[];
  private readonly stones: { model: number; x: number; z: number; vx: number; vz: number; vy: number; spin: number; yaw: number; delay: number; size: THREE.Vector3; axis: THREE.Vector3; tint: THREE.Color; rest: number }[];
  readonly live: boolean[];
  private readonly point = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  /** Horizontal travel per unit speed after two rebounds and the roll (same closed form as update). */
  private static reach(vy: number) {
    let travel = 0, speed = 1;
    for (let b = 0; b < 3; b++) { travel += speed * 2 * vy / GRAVITY; vy *= .32; speed *= .58; }
    return travel + speed * .46 * .5;
  }

  /** One set at g; stones heading toward the hero are slowed so they rest ≥ 2.5 m from it. */
  reset(set: number, g: THREE.Vector3, hero: THREE.Vector3, seed: number, amp: number, bearing = 0) {
    this.live[set] = true;
    const small = set < this.sets, n = small ? SMALL : LARGE;
    for (let j = 0; j < n; j++) {
      const r = this.stones[set * SMALL + j]!, h = seed * 101 + j * 19;
      const big = small ? j === 0 : j % 7 === 0, size = small ? big ? .42 + .2 * hash(h) : .14 + .24 * hash(h) : big ? .62 + .5 * hash(h) : .17 + .42 * hash(h) ** 2;
      // A stab throws its stones on along the flight; the last blow all round.
      const a = small ? bearing + (hash(h + 1) - .5) * 2.7 : j * 2.4 + hash(h + 1) * .8;
      r.model = (j + set) % 3;
      r.x = g.x + Math.cos(a) * .5;
      r.z = g.z + Math.sin(a) * .5;
      r.delay = .016 + hash(h + 3) * .05;
      r.yaw = hash(h + 4) * TAU;
      r.size.set(.74 + .54 * hash(h + 6), .58 + .43 * hash(h + 7), .63 + .67 * hash(h + 8)).multiplyScalar(size);
      const warm = hash(h + 9);
      r.tint.setRGB(.98 + .1 * warm, .97 + .06 * warm, 1 - .04 * warm).multiplyScalar(.35 + .43 * hash(h + 10));
      r.vy = 4.3 + 7.8 * hash(h + 11);
      let speed = (2.4 + 5 * hash(h + 12)) * amp;
      const reach = GalaxyRocks.reach(r.vy), dx = Math.cos(a), dz = Math.sin(a);
      for (let k = 0; k < 12; k++) {
        const d = Math.hypot(r.x + dx * speed * reach - hero.x, r.z + dz * speed * reach - hero.z);
        if (d >= 2.5) break;
        speed *= .8;
      }
      r.vx = dx * speed;
      r.vz = dz * speed;
      r.spin = 5 + 9 * hash(h + 14);
      r.axis.set(r.vz, hash(h + 15) - .5, -r.vx).normalize();
      r.rest = 0;
    }
  }

  clear() { this.live.fill(false); for (const mesh of this.meshes) mesh.count = 0; }
  /** The shapes and materials belong to the loaded stones. */
  dispose() { for (const mesh of this.meshes) { mesh.removeFromParent(); mesh.dispose(); } }

  update(ages: readonly number[], cools: readonly number[], reduced: boolean, smoke: LightCards, camera: THREE.Camera) {
    for (const mesh of this.meshes) mesh.count = 0;
    const p = this.point, q = this.q;
    for (let s = 0; s <= this.sets; s++) {
      if (!this.live[s] || cools[s]! <= 0) continue;
      const cool = cools[s]!;
      for (let j = 0, n = s < this.sets ? SMALL : LARGE; j < n; j++) {
        const r = this.stones[s * SMALL + j]!, age = ages[s]! - r.delay;
        if (age <= 0 || (reduced && j % 2 === 1)) continue;
        const mesh = this.meshes[r.model]!;
        q.setFromAxisAngle(UP, r.yaw);
        let vy = r.vy, left = age, travel = 0, speed = 1, y = 0;
        for (let b = 0; b < 3; b++) {
          const duration = 2 * vy / GRAVITY, dt = Math.min(left, duration);
          travel += speed * dt;
          y = dt * (vy - .5 * GRAVITY * dt);
          left -= dt;
          if (left <= 0) break;
          vy *= .32;
          speed *= .58;
        }
        const roll = clamp(left / .46);
        travel += speed * .46 * roll * (1 - .5 * roll);
        q.premultiply(this.turn.setFromAxisAngle(r.axis, r.spin * travel));
        this.matrix.makeRotationFromQuaternion(q).scale(r.size);
        const e = this.matrix.elements;
        if (roll >= 1 && !r.rest) {
          const a = mesh.geometry.getAttribute("position");
          for (let k = 0; k < a.count; k++) r.rest = Math.max(r.rest, -e[1]! * a.getX(k) - e[5]! * a.getY(k) - e[9]! * a.getZ(k));
        }
        const height = r.rest || .42 * Math.hypot(e[1]!, e[5]!, e[9]!);
        const altitude = y + height - r.size.y * (1 - ease(age / .055));
        p.set(r.x + travel * r.vx, altitude, r.z + travel * r.vz);
        if (r.size.x > .3 && y < .6) {
          smoke.ground(p.setY(.035), r.size.x * 2.45, .74 * cool * fade(y, 0, .6), 0, r.yaw, soil);
          p.y = altitude;
        }
        const land = age - 2 * r.vy / GRAVITY;
        if (r.size.x > .34 && land > 0 && land < .52) {
          smoke.billboard(camera, p, 1.2 + land * 2, .42 * ease(land / .05) * fade(land, .07, .45), 0, 0, ash);
        }
        p.y -= (1 - cool) * (r.size.y + r.size.x + r.size.z);
        this.matrix.compose(p, q, r.size);
        this.color.copy(r.tint).multiplyScalar(1 + .78 * fade(ages[s]!, .08, .38));
        mesh.setColorAt(mesh.count, this.color);
        mesh.setMatrixAt(mesh.count++, this.matrix);
      }
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}

