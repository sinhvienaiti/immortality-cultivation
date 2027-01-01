import { gameModels, gameImages } from "../../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/sword-guard-v17-rocks.ts sha256 6c1c071e3fb1 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Thrown stones of the Sword Aegis blasts: copied from sword-guard-claude.ts r16 (kept unchanged) for v17. */
import * as THREE from "three";
import { StarInst } from "./star-ult-cards";

const TAU = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const fade = (v: number, t: number, d: number) => 1 - ease((v - t) / d);
const hash = (i: number) => { const n = Math.sin(i * 51.37 + 1.7) * 43758.5453; return n - Math.floor(n); };
const soil = [.02, .017, .014] as const, ash = [.13, .11, .095] as const;

// Real stones (cloudpiercer-v3.ts CleaveRocks): three sets thrown radially, one per blast.
const models = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];
const PER_SET = 46, GRAVITY = 18, AFLOAT = 16;
const UP = THREE.Object3D.DEFAULT_UP;
export class RadialRocks {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly stones = Array.from({ length: 3 * PER_SET }, () => ({
    model: 0, x: 0, z: 0, vx: 0, vz: 0, vy: 0, spin: 0, yaw: 0, delay: 0,
    size: new THREE.Vector3(), slab: false, axis: new THREE.Vector3(), tint: new THREE.Color(), rest: 0,
  }));
  readonly live = [false, false, false];
  private readonly point = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  async prepare(parent: THREE.Group, base: string, upload?: (t: THREE.Texture) => void) {
    const loader = gameModels;
    const mineral = await gameImages.loadAsync(base + "../../../third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg");
    mineral.wrapS = mineral.wrapT = THREE.RepeatWrapping;
    upload?.(mineral);
    await Promise.all(models.map(async (name, i) => {
      const { scene } = await loader.loadAsync(base + name + ".glb");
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
      const mesh = new THREE.InstancedMesh(geo, material, PER_SET + AFLOAT);
      mesh.name = "aegis17-" + name;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, this.color);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      parent.add(mesh);
      this.meshes[i] = mesh;
    }));
  }

  /** Horizontal travel per unit speed after two rebounds and the roll (same closed form as update). */
  private static reach(vy: number) {
    let travel = 0, speed = 1;
    for (let b = 0; b < 3; b++) { travel += speed * 2 * vy / GRAVITY; vy *= .32; speed *= .58; }
    return travel + speed * .46 * .5;
  }

  /** One set at g; stones heading toward the hero are slowed so they rest ≥ 2.5 m from it. */
  reset(set: number, g: THREE.Vector3, hero: THREE.Vector3, seed: number, amp: number, rubble: { minClearance: number }, bearing = 0, slabs = 0, wait = 0) {
    this.live[set] = true;
    for (let j = 0; j < PER_SET; j++) {
      const r = this.stones[set * PER_SET + j]!, h = seed * 101 + j * 19;
      const big = j % 11 === 0, size = big ? .5 + .34 * hash(h) : .15 + .38 * hash(h) ** 2;
      const slab = j < slabs, a = slab ? bearing + (j * .618 % 1 - .5) * 5.4 + .4 * hash(h + 1) : j * 2.4 + hash(h + 1) * .8, ahead = Math.cos(a - bearing);
      r.model = (j + set) % 3;
      r.slab = slab;
      r.x = g.x + Math.cos(a) * .5;
      r.z = g.z + Math.sin(a) * .5;
      r.delay = wait + .016 + hash(h + 3) * .05;
      r.yaw = hash(h + 4) * TAU;
      r.size.set(.74 + .54 * hash(h + 6), .58 + .43 * hash(h + 7), .63 + .67 * hash(h + 8)).multiplyScalar(size);
      // Plates of the floor itself: broad, thin, thrown high and turning.
      if (slab) r.size.set(1 + .9 * hash(h + 6), .17 + .1 * hash(h + 7), .75 + .7 * hash(h + 8)).multiplyScalar(.62 + .34 * amp);
      const warm = hash(h + 9);
      r.tint.setRGB(.98 + .1 * warm, .97 + .06 * warm, 1 - .04 * warm).multiplyScalar(slab ? .85 : .35 + .43 * hash(h + 10));
      r.vy = 4.3 + 7.8 * hash(h + 11);
      if (slab) r.vy = 8.6 + 5.4 * hash(h + 11) + 1.6 * amp;
      let speed = (2.4 + 5 * hash(h + 12)) * amp * (1 + (slab ? .4 : .75) * ahead) * (slab ? .66 : 1);
      const reach = RadialRocks.reach(r.vy), dx = Math.cos(a), dz = Math.sin(a);
      for (let n = 0; n < 12; n++) {
        const d = Math.hypot(r.x + dx * speed * reach - hero.x, r.z + dz * speed * reach - hero.z);
        if (d >= 2.5) { rubble.minClearance = Math.min(rubble.minClearance, d); break; }
        speed *= .8;
      }
      r.vx = dx * speed;
      r.vz = dz * speed;
      r.spin = 5 + 9 * hash(h + 14);
      r.axis.set(r.vz, hash(h + 15) - .5, -r.vx).normalize();
      r.rest = 0;
    }
  }

  // Stones the third charge lifts off the floor: they rise, turn slowly, then rush into the blade.
  private readonly hub = new THREE.Vector3();
  private readonly foot = new THREE.Vector3();
  private lift = 0;
  private pull = 0;
  private clock = 0;
  private seed = 0;
  gather(foot: THREE.Vector3, seed: number) { this.foot.copy(foot).setY(0); this.seed = seed; }
  hold(lift: number, pull: number, hub: THREE.Vector3, clock: number) { this.lift = lift; this.pull = pull; this.hub.copy(hub); this.clock = clock; }
  private float() {
    if (this.lift <= 0 || this.pull >= 1) return;
    for (let j = 0; j < AFLOAT; j++) {
      const h = this.seed * 71 + j * 23, h1 = hash(h), h2 = hash(h + 1), h3 = hash(h + 2), up = ease(this.lift * 1.5 - .5 * h1), a = j * 2.399 + .5 * this.lift, r = 1.1 + 2.9 * h2;
      const size = (.09 + .2 * h3 * h3) * (1 - .8 * this.pull) * ease(up * 5), mesh = this.meshes[j % 3]!, p = this.point;
      p.set(this.foot.x + Math.cos(a) * r, .05 + up * (.35 + 1.7 * h1) + .06 * Math.sin(this.clock * 3 + j), this.foot.z + Math.sin(a) * r * .8).lerp(this.hub, this.pull * this.pull);
      this.q.setFromAxisAngle(this.axis.set(h1 - .5, h2, h3 - .5).normalize(), this.clock * (.8 + 1.6 * h2) + j);
      this.matrix.compose(p, this.q, this.scale.set(size, size * (.7 + .4 * h1), size * (.8 + .5 * h2)));
      mesh.setColorAt(mesh.count, this.color.setRGB(.62, .58, .54));
      mesh.setMatrixAt(mesh.count++, this.matrix);
    }
  }
  private readonly axis = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();

  clear() { this.lift = this.pull = 0; this.live.fill(false); for (const mesh of this.meshes) mesh.count = 0; }

  update(ages: readonly number[], cools: readonly number[], reduced: boolean, smoke: StarInst, camera: THREE.Camera, /** How dark the floor is under a stone that lies: 1 as always; the space sword lets it go (lab r4). */ stain = 1) {
    for (const mesh of this.meshes) mesh.count = 0;
    const p = this.point, q = this.q;
    for (let s = 0; s < 3; s++) {
      if (!this.live[s]) continue;
      const cool = cools[s]!;
      for (let j = 0; j < PER_SET; j++) {
        const r = this.stones[s * PER_SET + j]!, age = ages[s]! - r.delay;
        if (age <= 0 || (reduced && j >= 24)) continue;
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
        if (stain > .01 && r.size.x > .3 && y < .6) {
          smoke.ground(p.setY(.035), r.size.x * 2.45, .74 * stain * cool * fade(y, 0, .6), 0, r.yaw, soil);
          p.y = altitude;
        }
        const land = age - 2 * r.vy / GRAVITY;
        if (r.size.x > .34 && land > 0 && land < .52) {
          smoke.billboard(camera, p, 1.2 + land * 2, .42 * ease(land / .05) * fade(land, .07, .45), 0, 0, ash);
        }
        p.y -= (1 - cool) * (r.size.y + r.size.x + r.size.z);
        this.matrix.compose(p, q, r.size);
        this.color.copy(r.tint).multiplyScalar(1 + .78 * fade(ages[s]!, .08, .38));
        // A plate comes out of the fire with its broken edges glowing, and goes dark on the way down.
        if (r.slab) { const hot = fade(age, .12, .75); this.color.r *= .95 + 3.4 * hot; this.color.g *= .85 + 1.5 * hot; this.color.b *= .75 + .2 * hot; }
        mesh.setColorAt(mesh.count, this.color);
        mesh.setMatrixAt(mesh.count++, this.matrix);
      }
    }
    this.float();
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}

