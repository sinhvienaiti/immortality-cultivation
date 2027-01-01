import { gameModels, gameImages } from "../../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/sword-galaxy-v6.ts sha256 2430fc9b22ef @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** xa162g · Celestial Sword Rain, xm144b A1. Lab only. Key 6, play camera. */
import * as THREE from "three";
import type { LabHerd } from "./host";
import { RibbonPool } from "../fxkit";
import { buryBelowGround, type FlyingSwordV3Host } from "./host";
import type { FireflyTake, LabSound } from "./host";
import { FORGE } from "./light-skill-kit";
import { StarInst } from "./star-ult-cards";
import { STAR_LAST, StarFall, type StarHost } from "./star-fall";

type Host = Partial<Pick<StarHost, "dim" | "mountPass">> & Pick<FlyingSwordV3Host, "camera" | "targets" | "hand" | "caster" | "release" | "knock" | "light" | "upload" | "aim"> & {
  audio: Pick<LabSound, "registerTakes" | "playTake" | "preDuck">;
  ribbonTex: THREE.Texture;
  targets: Pick<LabHerd, "hit" | "dieOver"> & FlyingSwordV3Host["targets"];
  pose(progress: number, x: number, z: number): void;
  blow(i: number, dx: number, dz: number, power: number): void;
  launch(i: number, dx: number, dz: number): void;
  shake(px: number, seconds: number, stop?: number): void;
};

const vec = () => new THREE.Vector3();
const tau = Math.PI * 2;
const sat = (x: number) => Math.max(0, Math.min(1, x));
function smooth(x: number) { x = sat(x); return x * x * (3 - 2 * x); }
function rand(k: number) { const v = Math.sin(k * 127.1 + 37) * 43758.5453; return v - Math.floor(v); }
const white = [.82, .86, .9] as const, blue = [.32, .54, .9] as const;
const ivory = [.9, .79, .59] as const;
const silver = [4, 4, 3.9] as const;
const hot = [3.5, 3.7, 4] as const;
const shaftFoot = [.42, .58, .95] as const;
const outerPool = [.4, .56, 1] as const;
const innerPool = [.55, .7, 1] as const;
const frost = [.55, .76, .9] as const;
const recolor = "flying-sword-v3/recolor/", rings = "flying-sword-v3/rings-v1/";
const parts = {
  // r28: the painted galaxy is gone from the sky; this empty pool stays only for the review probe (never drawn).
  sky: ["../tex/star_05.png", 1, 4],
  sea: ["world/world-cloud-sea-loop.atlas.png", 10, 2],
  shafts: ["world/world-light-shafts-loop.atlas.png", 12, 10],
  bank: ["../tex/smoke_07.png", 120, 10],
  scorch: ["../tex/scorch_02.png", 100, 2],
  faultB: [recolor + "crack-b.v1-white.png", 100, 3],
  faultE: [recolor + "crack-e.v1-white.png", 100, 3],
  branch: [recolor + "crack-f.v1-white.png", 100, 3],
  debris: ["concept/sword-rain-v3/big/debris-alpha.png", 160, 12],
  star5: ["../tex/star_05.png", 100, 9],
  star6: ["../tex/star_06.png", 100, 9],
  sigil: ["sigils/sword/sword-core.v1-try2.png", 1, 3],
  beam: ["metal-components/sword-streak.v1-try2.png", 3, 7],
  core: ["metal-components/core-burst.v1-try2.alpha.png", 64, 8],
  spark: ["../tex/spark_01.png", 2200, 8],
  glint: [recolor + "glint-white.png", 720, 8],
  rays: [recolor + "rays-white.png", 4, 12],
  shock: [rings + "shockring-a.v1.png", 240, 6],
  dustRing: [rings + "dustring-a.v1.png", 100, 6],
  scar: [recolor + "crack-a.v1-white.png", 150, 3],
  // r25 (owner 14/12: "những vệt nứt đã được làm nhiều ở các chiêu khác"): the xa150 white-platinum crack glow,
  // additive over the thin dark contact split above, same four Codex shapes (xm129) and the xa150 grade.
  seamA: [recolor + "crack-a.v1-white.png", 150, 4],
  seamB: [recolor + "crack-b.v1-white.png", 100, 4],
  seamE: [recolor + "crack-e.v1-white.png", 100, 4],
  seamF: [recolor + "crack-f.v1-white.png", 100, 4],
  light: ["../tex/smoke_01.png", 600, 2],
  trace: ["../tex/trace_06.png", 320, 11],
  // r22: thick pale dust puffs (xa153b smoke_01 in normal blend, grey-white instead of its brown ink).
  smoke: ["../tex/smoke_01.png", 260, 11],
  // r23 force (xa153b recipe): contact flashes face the camera and draw over the dust; a soft screen veil.
  flash: ["metal-components/core-burst.v1-try2.alpha.png", 40, 13],
  veil: ["../tex/smoke_01.png", 4, 14],
} as const;
type Part = keyof typeof parts;

// Trim to the metal transient. The lab's impact group steals the oldest of six voices.
const take = (id: string, n: number, gain: number, onset: number, hold: number, fade: number): FireflyTake =>
  ({ file: "tt-sfx-" + id + "/take" + n + ".wav", gain, onset, fade: [onset + hold, fade] });
const hits = [take("metal-sword-hit", 1, .22, .038, .11, .12), take("metal-sword-hit", 2, .16, .12, .10, .11),
take("metal-sword-hit", 3, .32, .029, .14, .11)];
const charge = take("el-metal-charge", 3, .7, .14, .73, .28), vortex = take("metal-vortex-loop", 3, .07, 0, 3.8, .82);
const draw = take("metal-sword-draw", 1, .83, .14, .49, .37), fly = take("metal-sword-swing", 2, .18, .24, .27, .19);
const gather = take("metal-charge-long", 2, .31, 1.31, .59, .33), wave = take("metal-wave", 1, .25, 0, .74, .36);
const burst = take("metal-big-burst", 3, .61, .015, .86, .61), gong = take("ult-metal-geng", 3, .42, .28, .94, .65);
const chime = take("metal-glint", 1, .65, .048, .6, .33);

// xa153b: a moving front over fixed art. Only the lip retains a cold reflection.
const scarFrag = `
          uniform sampler2D uMap;
          varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
          void main() {
            float front = 1. - smoothstep(vTint.x, vTint.x + .09, distance(vUv, vec2(.5)));
            float line = texture2D(uMap, vUv).r;
            float lip = texture2D(uMap, vUv + vec2(.0026, -.0035)).r;
            // r25: only the core of the painted line splits dark (a thin contact shadow under the seam glow).
            float cut = smoothstep(.1, .42, line);
            float rim = .8 * smoothstep(.1, .45, lip) * (1. - cut);
            vec3 rgb = vec3(.03,.03,.035) + vec3(.36,.37,.39) * rim
              + vec3(.84,.87,.9) * smoothstep(.52, 1., line) * vTint.y;
            gl_FragColor = vec4(min(rgb, vec3(.9)), max(cut, rim) * vAlpha * front);
          }`;

// r25: xa150 crack grade (mix toward max(r,g) 0.88, tint 1/.97/.92, cap 0.8), revealed by the xa153b front.
// A blurred mip of the same art gives the soft glow around the seam. iTint: reveal radius, heat, taper radius.
// r26 (judge on r25): heat above 1 is white-hot with a bloom-capable core at the contact (cap 1.7, then 0.8 as it
// cools); the glow cools from white to pale blue; the arms taper to nothing before the card edge (vTint.z);
// the line threshold is low enough for minified small stars.
const seamFrag = `
          uniform sampler2D uMap;
          varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
          void main() {
            float r = distance(vUv, vec2(.5));
            float front = 1. - smoothstep(vTint.x, vTint.x + .09, r);
            float taper = 1. - smoothstep(vTint.z * .45, vTint.z, r);
            vec3 c = texture2D(uMap, vUv).rgb;
            float halo = max(texture2D(uMap, vUv, 3.).r, texture2D(uMap, vUv, 3.).g);
            float heat = vTint.y, hot = smoothstep(.9, 1.5, heat);
            vec3 tone = mix(vec3(.62, .78, 1.), vec3(1., .99, .96), smoothstep(.35, 1.1, heat));
            // A small star is minified ~12× on screen: its mip-averaged lines sit at 0.05–0.3, so the threshold is low
            // (r25's smoothstep(.3, 1.) erased them).
            vec3 line = tone * smoothstep(.04, .5, max(c.r, c.g));
            vec3 rgb = line * min(heat, 1.25) + tone * halo * (.45 + .5 * hot) * heat;
            rgb += vec3(1., .98, .95) * hot * 2.2 * exp(-r * r / .0035);
            rgb = min(rgb, vec3(mix(.8, 1.7, hot)));
            float a = vAlpha * front * taper;
            if (a < .003) discard;
            gl_FragColor = vec4(rgb, a);
          }`;

// Same three stress-prop meshes, constrained parabolas and rolling rest pose as xa158c.
const soil = [.024, .021, .018] as const;
// r23: pale white-blue dust on the rim, dark ink in the contact core (xa153b ink 0.07/0.063/0.05).
const dustTint = [1.22, 1.3, 1.5] as const, inkTint = [.11, .1, .1] as const, shadeRing = [.13, .135, .15] as const, flashTint = [.9, .9, .9] as const;
const fade = (t: number, start: number, duration: number) => 1 - smooth((t - start) / duration);
const models = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];
const COUNT = 90, GRAVITY = 18;
const UP = THREE.Object3D.DEFAULT_UP;
class RadialRocks {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private chips!: THREE.InstancedMesh;
  private readonly stones = Array.from({ length: COUNT }, () => ({
    model: 0, x: 0, z: 0, vx: 0, vz: 0, vy: 0, spin: 0, yaw: 0, delay: 0,
    size: new THREE.Vector3(), axis: new THREE.Vector3(), tint: new THREE.Color(), rest: 0,
  }));
  private readonly point = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  /** r28 row 9d: the rock shapes for the arena rim. */
  shapes() { return this.meshes.map(m => ({ geometry: m.geometry, material: m.material as THREE.Material })); }
  async prepare(parent: THREE.Group, base: string) {
    const loader = gameModels;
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
      // Taper the upper end of elongated cliff instances only.
      material.roughness = .95;
      material.emissive.setRGB(.022, .017, .014);
      // Keep the original GLB surface and desaturate the moss as it tumbles.
      material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
          if (length(instanceMatrix[1].xyz)>1.7)
            transformed.xz *= 1.-.98*pow(clamp(position.y+.5,0.,1.),1.45);`);
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
          #include <map_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),.89);
        `);
      };
      const mesh = new THREE.InstancedMesh(geo, material, COUNT / 3);
      mesh.name = "galaxy-" + name;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, this.color);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.visible = false;
      parent.add(mesh);
      this.meshes[i] = mesh;
    }));
    const rock = this.meshes[0]!;
    this.chips = new THREE.InstancedMesh(rock.geometry, rock.material, 141 * 4);
    this.chips.name = "galaxy-chips";
    this.chips.frustumCulled = false;
    this.chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chips.count = 0;
    parent.add(this.chips);
  }

  beginRain() { this.chips.count = 0; }
  endRain() {
    this.chips.visible = this.chips.count > 0;
    this.chips.instanceMatrix.needsUpdate = true;
  }

  fracture(b: Blade, age: number, cool: number, hero: THREE.Vector3, size: number) {
    if (cool <= 0 || !size) return;
    const count = 2 + b.tier;
    for (let j = 0; j < count; j++) {
      const seed = 215 + b.id * 37 + j * 7, a = b.phase + j * tau / count + .46 * rand(seed);
      let dx = Math.cos(a), dz = Math.sin(a);
      const x = b.land.x - hero.x, z = b.land.z - hero.z;
      if (x * x + z * z < 36 && dx * x + dz * z < 0) { dx = -dx; dz = -dz; }
      const v = .37 + .21 * rand(seed + 1), t = sat(age / v);
      const radius = .29 + (.56 + .77 * rand(seed + 2)) * t * (1.54 - .54 * t);
      const r = size * (.29 + .26 * rand(seed + 3)) * (b.tier === 2 ? 1.32 : 1);
      const height = .5 * GRAVITY * v * v * t * (1 - t);
      this.point.set(b.land.x + dx * radius, height + r * (.17 - (1 - cool)), b.land.z + dz * radius);
      this.q.setFromAxisAngle(b.side, a + t * (4 + 6 * rand(seed + 4)));
      this.matrix.makeRotationFromQuaternion(this.q).setPosition(this.point).scale(this.chunkSize.set(r, .74 * r, r * 1.14));
      this.chips.setMatrixAt(this.chips.count++, this.matrix);
    }
  }
  private readonly chunkSize = new THREE.Vector3();

  /** Horizontal travel per unit speed after two rebounds and the roll (same closed form as update). */
  private static reach(vy: number) {
    let travel = 0, speed = 1;
    for (let b = 0; b < 3; b++) { travel += speed * 2 * vy / GRAVITY; vy *= .32; speed *= .58; }
    return travel + speed * .46 * .5;
  }

  reset(g: THREE.Vector3, hero: THREE.Vector3, seed: number, rubble: { minClearance: number }) {
    for (let j = 0; j < COUNT; j++) {
      const r = this.stones[j]!, h = seed * 101 + j * 19;
      const big = j % 3 !== 0 && j < 42, size = big ? 1.03 + .53 * rand(h) : .31 + .62 * rand(h) ** 2;
      const a = big ? tau * (Math.floor(j * 2 / 3) + .5) / 28 : j * 2.4 + rand(h + 1) * .8;
      const start = big ? 2.84 + .21 * rand(h) : 1.25 + 3.35 * rand(h + 2);
      r.model = j % 3;
      r.x = g.x + Math.cos(a) * start;
      r.z = g.z + Math.sin(a) * start;
      r.delay = big ? 0 : .016 + (start - 1.25) * .033 + rand(h + 3) * .034;
      r.yaw = rand(h + 4) * tau;
      r.size.set(.74 + .54 * rand(h + 6), .58 + .43 * rand(h + 7), .63 + .67 * rand(h + 8)).multiplyScalar(size);
      if (big) {
        // r23: judges read the standing spikes as static; they are now shards flung outward.
        r.size.set(.3 + .34 * rand(h + 6), 1.8 + .9 * rand(h + 7), .3 + .36 * rand(h + 8));
        r.yaw = -a;
      }
      const warm = rand(h + 9);
      r.tint.setRGB(.98 + .1 * warm, .97 + .06 * warm, 1 - .04 * warm).multiplyScalar(.35 + .43 * rand(h + 10));
      r.vy = big ? 4.6 + 3.2 * rand(h + 11) : 3.1 + 4.15 * rand(h + 11);
      let speed = big ? 5.2 + 4.2 * rand(h + 12) : 4.7 + 4.4 * rand(h + 12);
      const reach = RadialRocks.reach(r.vy), dx = Math.cos(a), dz = Math.sin(a);
      // The closest point can be halfway along the path. Reserve the entire
      // bounding sphere through both rebounds and the final roll.
      const x = hero.x - r.x, z = hero.z - r.z, along = x * dx + z * dz;
      const radius = .5 * r.size.length();
      const gap = Math.max(0, Math.hypot(x, z) - 2.51 - radius);
      if (along > 0 && Math.abs(x * dz - z * dx) < 2.51 + radius) speed = Math.min(speed, gap / reach);
      const nearest = Math.max(0, Math.min(speed * reach, along));
      const distance = Math.hypot(x - dx * nearest, z - dz * nearest) - radius;
      rubble.minClearance = Math.min(rubble.minClearance, distance);
      r.vx = dx * speed;
      r.vz = dz * speed;
      r.spin = big ? 2.2 + 2.4 * rand(h + 14) : 5 + 9 * rand(h + 14);
      if (big) r.axis.set(dz, .3 * (rand(h + 15) - .5), -dx).normalize();
      else r.axis.set(r.vz, rand(h + 15) - .5, -r.vx).normalize();
      r.rest = 0;
    }
  }

  clear() { for (const mesh of this.meshes) { mesh.count = 0; mesh.visible = false; } }

  update(t: number, cool: number, reduced: boolean) {
    this.clear();
    if (cool <= 0) return; // The wave is fully below the floor.
    const p = this.point, q = this.q;
    for (let j = 0; j < COUNT; j++) {
      const r = this.stones[j]!, age = t - r.delay;
      if (age < 0 || (reduced && j >= 54)) continue;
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
      const roll = sat(left / .46);
      travel += speed * .46 * roll * (1 - .5 * roll);
      const shard = r.size.y > 1.7;
      q.premultiply(this.turn.setFromAxisAngle(r.axis, (shard ? .73 + .65 * Math.max(0, r.axis.x) : 0) + r.spin * travel));
      this.matrix.makeRotationFromQuaternion(q).scale(r.size);
      const e = this.matrix.elements;
      if (roll >= 1 && !r.rest) {
        const a = mesh.geometry.getAttribute("position");
        for (let k = 0; k < a.count; k++) r.rest = Math.max(r.rest, -e[1]! * a.getX(k) - e[5]! * a.getY(k) - e[9]! * a.getZ(k));
      }
      const height = r.rest || .42 * Math.hypot(e[1]!, e[5]!, e[9]!);
      const altitude = y + height - r.size.y * (shard ? .13 + .11 * fade(age, 0, .07) : 1 - smooth(age / .055));
      p.set(r.x + travel * r.vx, altitude, r.z + travel * r.vz);
      p.y -= (1 - cool) * (r.size.y + r.size.x + r.size.z);
      this.matrix.compose(p, q, r.size);
      this.color.copy(r.tint).multiplyScalar(1 + .78 * fade(t, .08, .38));
      mesh.setColorAt(mesh.count, this.color);
      mesh.setMatrixAt(mesh.count++, this.matrix);
    }

    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}

// The last slot is reserved for the heavy strikes.
const collection = ["platinum", "ember-vow", "swept-wing", "verdant-whisper", "violet-tempest", "willow-moon", "ring-needle", "royal"];
const xBlade = new Set(["holy", "blood", "thunder"]);
const slender = new Set(["willow-moon", "crescent-saw", "ring-needle", "twin-scissor", "lattice-spine", "royal", "overlord"]);

export async function swordBatch(parent: THREE.Group, base: string, name: string, big = false) {
  const path = "metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.";
  const original = name === "platinum";
  const url = original ? "/assets/immortality-cultivation/fx/sword/mass/lab/vfx/" + path + (big ? "v1" : "lod1200") + ".glb"
    : xBlade.has(name) || slender.has(name) ? FORGE + "swords/galaxy/" + name + ".glb"
    : FORGE + "swords/galaxy/" + name + ".glb";
  const loader = gameModels;
  let { scene } = await loader.loadAsync(url);
  for (let attempt = 0; attempt < 2; attempt++) {
    const src = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (src.material.map && src.material.normalMap && src.material.roughnessMap) break;
    src.geometry.dispose();
    src.material.dispose();
    scene = (await loader.loadAsync(url)).scene;
  }
  const src = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const geo = src.geometry.center(), m = src.material, n = big ? 4 : 80;
  if (!original && (!m.map || !m.normalMap || !m.roughnessMap)) throw Error("Incomplete textures: " + name);
  // Common local axis: tip -Y, broad face +X. The types-12 set points up.
  if (xBlade.has(name)) geo.rotateZ(Math.PI);
  if (!original && !slender.has(name)) geo.rotateY(Math.PI / 2);
  geo.computeBoundingBox();
  const unit = 1 / geo.boundingBox!.getSize(vec()).y;
  geo.scale(.85 * unit, unit, .98 * unit);
  const state = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("iSteel", state);
  m.emissive.setHex(0xe6f3ff);
  m.emissiveMap = m.map;
  m.color.setScalar(original ? .69 : .87);
  if (original) { m.metalness = .56; m.roughness = .32; }
  m.transparent = true;
  m.depthWrite = true;
  m.forceSinglePass = true;
  buryBelowGround(m);
  const clip = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    clip.call(m, shader, renderer);
    shader.vertexShader = "attribute vec4 iSteel; varying vec4 steel; varying float opacityK;\n" + shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nsteel=vec4(iSteel.xyz,position.y+.5);opacityK=iSteel.w;");
    shader.fragmentShader = "varying vec4 steel; varying float opacityK;\n" + shader.fragmentShader.replace("#include <map_fragment>",
      `if(steel.w>steel.x) discard;
       diffuseColor.a *= smoothstep(0.,.06,steel.x-steel.w);
       #include <map_fragment>
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),.4);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
       totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(dot(totalEmissiveRadiance,vec3(.2126,.7152,.0722))),.4)*steel.y;
       // Keep the pommel and guard in the original lacquer. Light the
       // bevels with the real mesh normals, including curved Willow Moon.
       float blade=1.-smoothstep(.56,.665,steel.w);
       float rim=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),1.6);
       vec3 argent=vec3(.76,.89,1.);
       totalEmissiveRadiance=mix(totalEmissiveRadiance,argent*dot(totalEmissiveRadiance,vec3(.21,.72,.07)),.74*blade);
       totalEmissiveRadiance += argent*steel.y*(.26*blade+rim*(.28+1.38*blade));
       totalEmissiveRadiance += vec3(.46,.74,1.) * steel.z * (1.-smoothstep(.0,.14,abs(steel.x-steel.w)));`)
      .replace("#include <opaque_fragment>", `
       float mist=smoothstep(2.,${big ? "19." : "13."},vBuryY);
       outgoingLight=mix(outgoingLight,vec3(.23,.48,.9),.35*mist);
       float edgeShade = smoothstep(.58,.91,rim);
       outgoingLight = mix(outgoingLight,vec3(.012,.022,.063),edgeShade*(.72+.24*mist));
       // Preserve brushed highlights and a silver floor on embedded steel.
       vec3 rested = vec3(.75,.88,1.) * (opacityK*.37 + .075*rim + .035*min(1.,outgoingLight.g));
       outgoingLight = mix(rested, outgoingLight, smoothstep(.51,1.,opacityK));
       diffuseColor.a *= (1.-.07*mist)*(.76+.24*opacityK);
       // r22 afterimage: a negative opacity draws a pale silver ghost of the blade.
       if(opacityK<0.){ outgoingLight=vec3(.74,.86,1.)*(.3+.85*rim+.25*blade); diffuseColor.a=-opacityK*(.45+.55*blade); }
       #include <opaque_fragment>`);
  };
  const mesh = new THREE.InstancedMesh(geo, m, n);
  mesh.name = big ? "galaxy-master" : "galaxy-" + name;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  mesh.count = 0;
  parent.add(mesh);
  return { mesh, state, name };
}

// Two populations in one draw. Stars orbit in a thick, tilted spiral, while
// younger motes slide out of the disc's plane, winding down the world Y axis.
function stardust(parent: THREE.Group, map: THREE.Texture) {
  const geo = new THREE.BufferGeometry(), n = 2600;
  const seeds = new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3);
  for (let i = 0; i < n; i++) seeds.setXYZ(i, rand(i * 3), rand(i * 3 + 1), rand(i * 3 + 2));
  geo.setAttribute("position", seeds);
  const uniforms = {
    ink: { value: map }, time: { value: 0 }, radius: { value: 0 }, tilt: { value: 0 },
    light: { value: 0 }, flow: { value: 0 }, height: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `uniform float time, radius, tilt, light, flow, height;
      varying float gain; varying vec3 vCol;
      void main(){
        float seed = float(gl_VertexID);
        float u = sqrt(position.x), j = position.y-.5;
        float r = (.06+.94*u)*radius;
        // r28 row 7: ω(r) × 1.6 of the galaxy's differential rotation (was 0.25 rad/s), arms as at 1.0 s.
        float a = mod(seed,3.)*2.0944 + 4.7*u + j*.68 + 1.6*.55*12./(r+12.)*(time-1.);
        // r24: a horizontal layer 30–40 m up (row 7), not a tilted disc standing in front of the camera.
        vec3 p = vec3(r*cos(a), (position.z-.5)*10.*(1.-.4*u), r*sin(a));
        gain = light * (.62+.38*sin(seed+time*5.));
        vCol = mix(mix(vec3(1.,.93,.78), vec3(.62,.70,1.), smoothstep(6.,12.,r)), vec3(.56,.52,.95), smoothstep(32.,48.,r))*.9;
        // r24: at most 10 % of the motes fall (seeds 2340+), the rest stay in the layer.
        if(seed>=2340.){
          float f=fract(position.x+time*(.37+.1*position.z));
          float v = time*1.9 - f*8.3 + mod(seed,2.)*3.14159 + j*.67;
          float w = (.41+position.z*.16)*radius*pow(1.-f,1.65)+.25;
          p=vec3(cos(v)*w,-f*height,sin(v)*w);
          gain *= 1.-smoothstep(.85,1.,f);
          gain *= flow * sin(f*3.14159);
        }
        vec4 eye = modelViewMatrix * vec4(p,1.);
        gl_PointSize = (4.+11.*position.z*position.z)*46./max(1.,-eye.z);
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `uniform sampler2D ink; varying float gain; varying vec3 vCol;
      void main(){
        vec4 s=texture2D(ink,gl_PointCoord);
        gl_FragColor=vec4(vCol,s.r*s.a*gain);
      }`,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 7;
  points.name = "galaxy-stars";
  parent.add(points);
  return { points, uniforms };
}

/** r24 (owner 14/12 on r23: "nhìn rất 2d … k cảm giác đang ở trên cao"): the galaxy is a horizontal ceiling
 * overhead. A polar grid (dense near the throat) bent into a shallow dome in the vertex shader. */
function discGeometry(rings = 56, segs = 160) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const r = (i / rings) ** 1.35;
    for (let j = 0; j <= segs; j++) { const a = j / segs * tau; pos.push(r * Math.cos(a), 0, r * Math.sin(a)); }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = i * (segs + 1) + j, b = a + segs + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}
/** r24 row 8: near-vertical shafts from the throat. Each shaft is two crossed cards turning about its own axis;
 * the atlas' fan (pivot top-left, rays toward the lower right) is remapped so the rays run down the card. */
function shaftCards(parent: THREE.Group, map: THREE.Texture, count: number) {
  const seg = 14, verts = count * 2 * (seg + 1) * 2;
  const pos = new Float32Array(verts * 3), uv = new Float32Array(verts * 2), seed = new Float32Array(verts);
  const idx: number[] = [];
  for (let c = 0; c < count * 2; c++) for (let i = 0; i <= seg; i++) for (let e = 0; e < 2; e++) {
    const v = (c * (seg + 1) + i) * 2 + e;
    uv[v * 2] = e ? 1 : -1; uv[v * 2 + 1] = i / seg; seed[v] = c >> 1;
    if (i < seg && e === 0) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  geo.setIndex(idx);
  const uniforms = { uMap: { value: map }, uTime: { value: 0 }, uAlpha: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSeed; varying vec2 vS; varying float vSeed; varying vec3 vW;
      void main(){ vS = uv; vSeed = aSeed; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uTime, uAlpha; varying vec2 vS; varying float vSeed; varying vec3 vW;
      vec3 cell(float f, vec2 px){
        vec2 q = clamp(px/vec2(512.,288.), vec2(.002), vec2(.998));
        float col = mod(f,8.), row = floor(f/8.);
        return texture2D(uMap, vec2((col+q.x)/8., 1.-(row+q.y)/8.)).rgb;
      }
      void main(){
        // Card (s across, v down) -> the fan in the cell: pivot (72,35) px, centre ray 34 deg, half fan 17 deg.
        float a = radians(34.+17.*vS.x), L = 30.+360.*vS.y;
        vec2 px = vec2(72.,35.) + L*vec2(cos(a), sin(a));
        float t = uTime*24. + vSeed*11., f = mod(floor(t),48.);
        vec3 c = mix(cell(f,px), cell(mod(f+1.,48.),px), fract(t));
        float edge = smoothstep(1.,.55,abs(vS.x))*smoothstep(0.,.05,vS.y)*(1.-smoothstep(.8,1.,vS.y));
        // r27: a card seen edge-on (the low look-up camera) collapsed to a hard bright line; fade it by facing.
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        float facing = smoothstep(.12, .45, abs(dot(n, normalize(cameraPosition - vW))));
        float a2 = uAlpha*mix(.5,.15,vS.y)*edge*facing;
        gl_FragColor = vec4(min(vec3(.9), c*vec3(.86,.9,1.)*2.4*a2), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.name = "galaxy-shafts-v";
  parent.add(mesh);
  return { mesh, uniforms, pos: geo.getAttribute("position") as THREE.BufferAttribute, seg };
}
/** r24 row 9a: a cloud sea below the summit, an inward ring at −2…−45 m, 230 m round C (atlas frames, mirrored tiles). */
function cloudBand(parent: THREE.Group, map: THREE.Texture) {
  // r26: raised (−26…+17 m) so its tops stand above the sea at the horizon as a low cloud silhouette.
  const segs = 180, geo = new THREE.CylinderGeometry(260, 260, 43, segs, 1, true);
  geo.translate(0, -4.5, 0);
  const uniforms = { uMap: { value: map }, uTime: { value: 0 }, uAlpha: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
    // r27 (judges on r26: "tiles with visible seams and a hard top edge"): four overlapping puff rows, two tile
    // counts, each pair offset half a tile with sin² windows (they sum to 1: no seam), a ragged noise top per puff.
    fragmentShader: `uniform sampler2D uMap; uniform float uTime, uAlpha; varying vec2 vUv;
      float h(float n){ return fract(sin(n*91.7+3.1)*43758.5453); }
      // Periodic value noise (period P cells) so the cylinder join has no step.
      float n1(float x, float P){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h(mod(i,P)), h(mod(i+1.,P)), f); }
      vec4 puff(float k, float off, float lift){
        float xx = vUv.x*k + off, id = floor(xx), u = fract(xx);
        float f = mod(floor(uTime*24.+id*7.+off*13.),48.), col = mod(f,8.), row = floor(f/8.);
        float y = clamp((vUv.y - lift)/.8, 0., 1.);
        vec2 q = vec2(.18+.64*u, mix(.72,.34,y));
        vec3 c = texture2D(uMap, vec2((col+q.x)/8., 1.-(row+q.y)/8.)).rgb;
        float win = sin(3.14159*u); win *= win;
        float top = .42 + .38*n1(xx*2. + off*5., 2.*k) + .12*n1(xx*7. + 3., 7.*k);
        float a = smoothstep(.03,.26,c.g)*win*(1.-smoothstep(top-.28, top, vUv.y));
        return vec4(c, a);
      }
      void main(){
        vec4 p0 = puff(11., 0., 0.), p1 = puff(11., .5, .04), p2 = puff(17., .23, .1), p3 = puff(17., .73, .07);
        float a = 1. - (1.-p0.a)*(1.-p1.a)*(1.-.8*p2.a)*(1.-.8*p3.a);
        vec3 c = (p0.rgb*p0.a + p1.rgb*p1.a + p2.rgb*p2.a + p3.rgb*p3.a)/max(1e-3, p0.a+p1.a+p2.a+p3.a);
        gl_FragColor = vec4(c*vec3(.82,.9,1.)*1.15+vec3(.02,.03,.06), uAlpha*a*smoothstep(0.,.12,vUv.y));
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -3;
  mesh.name = "galaxy-cloud-sea-low";
  parent.add(mesh);
  return { mesh, uniforms };
}

/** r26 row 9b (judges on r24: "a thin hard strip on a dark void", the arena "a small card in a dark void"):
 * a thick soft cloud sea round and below the arena, three stacked horizontal layers (0.4 / 1.9 / 3.4 m) of the
 * painted storm-cloud art (night-sky-storm try3, owner 19/11, mirrored tiles, two scales drifting apart), lit from above by the
 * vortex (uPool), fading to the horizon colour, the paved field left clear with a ragged 1.5→8 m blend. */
function cloudSea(parent: THREE.Group, map: THREE.Texture) {
  const layers: { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> }[] = [];
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.PlaneGeometry(1800, 1800, 96, 96);
    geo.rotateX(-Math.PI / 2);
    const uniforms = { uMap: { value: map }, uTime: { value: 0 }, uAlpha: { value: 0 }, uLayer: { value: i }, uPool: { value: 0 }, uDusk: { value: 1 },
      uC: { value: vec() } };
    const material = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, depthTest: true,
      // A dish: level with the arena to 55 m round the field, then falling away to −45 m (the summit above a sea).
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.);
        float d = length(max(abs(w.xz - vec2(0., -5.)) - vec2(20., 13.), 0.));
        w.y -= min(45., .00055*max(0., d - 55.)*max(0., d - 55.));
        vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uTime, uAlpha, uLayer, uPool, uDusk; uniform vec3 uC; varying vec3 vW;
        float luma(vec3 c){ return dot(c, vec3(.3,.5,.2)); }
        float h2(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 w = vW.xz;
          // Paved field (x ±20, z −18…8) stays clear.
          vec2 q = abs(w - vec2(0., -5.)) - vec2(20., 13.);
          // r27: the fog reaches ~7 m in over the far border, ~5 m over the sides, ~2.8 m over the near border (hero clear).
          q *= vec2(1.4, w.y > -5. ? 2.5 : 1.3);
          float sd = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
          // r27 perf: the lowest layer now lies over the paving; skip the clear middle before any fetch.
          // d1 <= 1 and d2 <= 1.2, so the edge argument gains at most 2.15.
          if (sd < max(-9., -9.15 + .8*uLayer)) discard;
          // r27 (judges on r26: "the cloud plane beside the arena tiles visibly"): a low-frequency domain warp, each
          // layer rotated and scaled differently, and a noise mask picking between two differently rotated samples.
          vec2 warp = vec2(vn(w/57. + 3.1*uLayer), vn(w/57. + 17.3 + 2.*uLayer)) - .5;
          vec2 ww = w + 38.*warp;
          float r1 = .6 + 1.1*uLayer, r2 = 2.2 + .7*uLayer;
          mat2 R1 = mat2(cos(r1), -sin(r1), sin(r1), cos(r1)), R2 = mat2(cos(r2), -sin(r2), sin(r2), cos(r2));
          vec2 a = R1*ww/(320.+90.*uLayer) + vec2(uTime*.004*(1.+uLayer), .37*uLayer);
          vec2 b = mat2(.8,-.6,.6,.8)*ww/(105.+30.*uLayer) + vec2(-uTime*.007, .71*uLayer);
          vec2 b2 = R2*ww/(143.+21.*uLayer) + vec2(uTime*.005, .19 + .53*uLayer);
          // The art is dark (sRGB 13–37): stretch its range to cloud density.
          float d1 = smoothstep(.004, .018, luma(texture2D(uMap, a).rgb));
          float mk = smoothstep(.3, .7, vn(w/130. + 7.7*uLayer));
          // Fetch only the sample(s) the mask needs (perf).
          float db = mk < .999 ? smoothstep(.004, .018, luma(texture2D(uMap, b).rgb)) : 0.;
          float dc = mk > .001 ? smoothstep(.004, .018, luma(texture2D(uMap, b2).rgb)) : 0.;
          float d2 = mix(db, dc, mk)*(1. + .4*warp.x);
          float dens = clamp(.62*d1 + .5*d2 - .12*uLayer, 0., 1.);
          // Lit cloud tops: deep blue in the folds, pale blue-white on the crests, brighter under the vortex.
          float pool = uPool*exp(-dot(w-uC.xz, w-uC.xz)/(95.*95.));
          vec3 col = mix(vec3(.02,.03,.075), vec3(.24,.31,.52), dens*dens*(3.-2.*dens)) * (1. + .2*uLayer) * uDusk;
          col += pool*dens*vec3(.32,.45,.85) + pool*.06*vec3(.3,.42,.8);
          // Far haze: blend to the horizon colour of the far dome.
          float hz = smoothstep(180., 620., distance(vW, cameraPosition));
          col = mix(col, vec3(.03,.045,.11), hz);
          // Paved field (x ±20, z −18…8) stays clear; the edge is ragged by the cloud density.
          // r27: the cloud creeps 3–4 m in over the paving border (soft fog falloff, no hard brick edge).
          float edge = smoothstep(-7. + .8*uLayer, -1.8 + 1.5*uLayer, sd + 2.*(d2 - .5) + 1.5*(d1 - .5));
          float body = uLayer < .5 ? .985 : (uLayer < 1.5 ? .8 : .62)*smoothstep(.15, .7, dens);
          gl_FragColor = vec4(col, uAlpha*edge*mix(body, max(body, .97), hz));
        }`,
    });
    const mesh = new THREE.Mesh(geo, material);
    // r27: the lowest layer sat under the paving (y 0.4) and the brick edge showed through the upper two.
    mesh.position.y = .9 + 1.4 * i;
    mesh.frustumCulled = false;
    mesh.renderOrder = -2 + .1 * i;
    mesh.name = "galaxy-cloud-sea-" + i;
    parent.add(mesh);
    layers.push({ mesh, uniforms });
  }
  return layers;
}

// ---------------------------------------------------------------------------------------------------------------
// r28 sky (component rows 5, 6, 7, 7a, 7b, 9d, 9e; owner 14/12: "việc dùng ảnh, firefly chỉ nên dùng làm những hiệu
// ứng nhỏ, chứ việc dùng làm hình chính nó k đẹp đâu"). The galaxy is real geometry: instanced star points on three
// heights with differential rotation in the vertex shader, fbm nebula shells masked by the same arm function, a
// shader core and throat, a gradient night dome with a far star field. No painted image is a main shape here.
// ---------------------------------------------------------------------------------------------------------------
/** Shared arm function: 3 logarithmic arms r = a·e^(bθ), pitch 16° (b = tan 16°), a = 3 m. */
const ARM = { a: 3, b: .287, arms: 3 };
const armGLSL = `
  float omegaR(float r){ return .55*12./(r+12.); }
  // Perpendicular distance (m) from the nearest arm centre line at polar (r, th); > 0 toward the core side.
  float armOffset(float r, float th){
    float k = 6.28318/${ARM.arms}.;
    float ph = th - log(max(r, 1.)/${ARM.a}.)/${ARM.b};
    float da = mod(ph + .5*k, k) - .5*k;
    return da*r*${ARM.b};
  }`;
const noiseGLSL = `
  float h2(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p, int o){ float s = 0., a = .5; for(int i = 0; i < 5; i++){ if(i >= o) break; s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }`;
function prng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type StarLayerSpec = { n: number; R: number; seed: number; size: number; bright: number; bulge: number; between: number; thick: [number, number]; scale?: number };
/** One star layer: (r, θ0, y offset) in `position`, (size m | 10 + u for flare stars, brightness, phase, period) in aStar. */
function starGeometry(o: StarLayerSpec) {
  const rnd = prng(o.seed), gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-7, rnd()))) * Math.cos(tau * rnd());
  const pos = new Float32Array(o.n * 3), star = new Float32Array(o.n * 4), scaleL = (o.scale ?? 28) * o.R / 110;
  const cut = 1 - Math.exp(-o.R / scaleL);
  for (let i = 0; i < o.n; i++) {
    const kind = rnd();
    let r: number, th: number, y: number;
    if (kind < o.bulge) {
      // Flattened spherical bulge, R 10 m, vertical σ 4 m.
      r = Math.min(10, Math.abs(gauss()) * 4.2); th = tau * rnd(); y = gauss() * 4 * (1 - r / 12);
    } else {
      r = -scaleL * Math.log(1 - rnd() * cut);
      r = Math.max(3, r);
      if (kind < o.bulge + o.between) th = tau * rnd();
      else {
        const arm = Math.floor(rnd() * ARM.arms);
        th = Math.log(r / ARM.a) / ARM.b + arm * tau / ARM.arms;
        // Lateral thickness σ 0.10–0.14·r (≥ 2 m) as a radial offset (≈ perpendicular for a 16° pitch).
        r = Math.max(2, r + gauss() * Math.max(2, (.1 + .04 * rnd()) * r));
      }
      const q = Math.min(1, r / o.R);
      y = gauss() * (o.thick[0] + (o.thick[1] - o.thick[0]) * q);
    }
    pos[i * 3] = r; pos[i * 3 + 1] = th; pos[i * 3 + 2] = y;
    const flare = rnd() < .03;
    // Brightness follows density: inner stars are many, so each is dimmer; outer arm stars stay readable.
    const dens = Math.exp(-r / scaleL);
    star[i * 4] = flare ? 10 + rnd() : o.size * (.12 + .38 * rnd() ** 2) * (1 + 1.1 * (1 - dens));
    star[i * 4 + 1] = o.bright * (.35 + .65 * rnd()) * (.4 + .75 * (1 - dens)) * (flare ? 1.2 : 1);
    star[i * 4 + 2] = rnd(); star[i * 4 + 3] = .6 + .8 * rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aStar", new THREE.BufferAttribute(star, 4));
  return geo;
}
function starLayer(parent: THREE.Group, o: StarLayerSpec, name: string, order: number) {
  const uniforms = {
    uTime: { value: 0 }, uH: { value: 55 }, uR: { value: o.R }, uSag: { value: 20 }, uLift: { value: 0 }, uSpin: { value: 1 },
    uGain: { value: 0 }, uOpen: { value: 1 }, uProj: { value: 800 }, uCoreDim: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aStar;
      uniform float uTime, uH, uR, uSag, uLift, uSpin, uGain, uOpen, uProj, uCoreDim;
      varying vec3 vCol; varying float vA, vFlare;
      ${armGLSL}
      void main(){
        float r0 = position.x, r = r0*uOpen;
        // Differential rotation (row 5): the arms are as built at 1.0 s (the hold), winding slowly either side.
        float ang = position.y + omegaR(r0)*uSpin*(uTime - 1.);
        float q = r0/uR;
        float y = uH - uSag*q*q + uLift*exp(-r0*r0/300.) + position.z;
        vec4 w = modelMatrix*vec4(r*cos(ang), y, r*sin(ang), 1.);
        vec4 eye = viewMatrix*w;
        float dist = max(1., -eye.z);
        vec3 c = mix(vec3(1.,.93,.78), vec3(.62,.70,1.), smoothstep(6., 12., r0));
        c = mix(c, vec3(.56,.52,.95), smoothstep(32., 48., r0));
        // Aerial perspective: far stars smaller, dimmer and bluer (110–260 m).
        float far = smoothstep(110., 260., length(w.xyz - cameraPosition));
        c = mix(c, vec3(.55,.62,1.)*dot(c, vec3(.34)), .6*far);
        vFlare = step(9.5, aStar.x);
        float px = vFlare > .5 ? mix(8., 14., aStar.x - 10.)*clamp(uProj/1100., .6, 1.) : aStar.x*uProj/dist;
        float a = aStar.y*(1. + .25*sin(6.28318*(uTime/aStar.w + aStar.z)))*uGain*(1. - .65*far);
        // The look-up must not burn the core white: the densest 12 m dims with the hold.
        a *= 1. - uCoreDim*.55*exp(-r0*r0/140.);
        if (px < 1.6) { a *= px/1.6; px = 1.6; }
        // Perf: a near star never grows past 9 px (fill rate in the look-up).
        if (vFlare < .5 && px > 9.) { a *= 1. + .02*(px - 9.); px = 9.; }
        vCol = c; vA = a;
        gl_PointSize = px;
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `varying vec3 vCol; varying float vA, vFlare;
      void main(){
        vec2 d = gl_PointCoord - .5; float r2 = dot(d, d);
        float a = exp(-r2*22.);
        if (vFlare > .5) {
          vec2 e = abs(d);
          a = exp(-r2*90.) + .55*(exp(-e.x*38.)*exp(-e.y*6.) + exp(-e.y*38.)*exp(-e.x*6.))*(1. - smoothstep(.25, .5, length(d)));
        }
        gl_FragColor = vec4(min(vec3(.9), vCol), clamp(vA*a, 0., 1.));
      }`,
  });
  const points = new THREE.Points(starGeometry(o), material);
  points.frustumCulled = false;
  points.renderOrder = order;
  points.name = name;
  parent.add(points);
  return { points, uniforms };
}
/** Row 7b (a): a horizontal nebula shell following the main dome; `dust` draws the dark lanes on the inner edge of each arm. */
function nebulaShell(parent: THREE.Group, kind: "glow" | "dust", order: number) {
  const uniforms = {
    uTime: { value: 0 }, uH: { value: 55 }, uR: { value: 150 }, uSag: { value: 20 }, uLift: { value: 0 }, uSpin: { value: 1 },
    uAlpha: { value: 0 }, uOpen: { value: 1 }, uSeed: { value: 0 }, uDim: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: kind === "dust" ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: `uniform float uH, uR, uSag, uLift, uOpen;
      varying vec2 vM; varying vec3 vW;
      void main(){
        float r = length(position.xz)*uR;
        vM = position.xz*uR;
        float y = uH - uSag*r*r/(110.*110.) + uLift*exp(-r*r/300.);
        vec4 w = modelMatrix*vec4(position.x*uR*uOpen, y, position.z*uR*uOpen, 1.);
        vW = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `uniform float uTime, uR, uSpin, uAlpha, uSeed, uDim; varying vec2 vM; varying vec3 vW;
      ${armGLSL}
      ${noiseGLSL}
      void main(){
        float r = length(vM);
        float edge = 1. - smoothstep(.4*uR, .8*uR, r);
        if (edge <= 0.) discard;
        float th = atan(vM.y, vM.x) - omegaR(r)*uSpin*(uTime - 1.);
        float off = armOffset(r, th), sig = .14*r + 2.5;
        ${kind === "dust" ? `float pre = exp(-pow(off - .75*sig, 2.)/(2.*pow(.32*sig, 2.)))*smoothstep(6., 16., r)*(1. - smoothstep(70., 105., r));`
          : `float pre = (.06*exp(-r/40.) + .94*exp(-off*off/(2.*sig*sig))*exp(-r/62.));`}
        // Perf: skip the noise where the mask is already empty.
        if (pre < .006) discard;
        // Domain-warped fbm in the co-rotating frame, so the gas turns with the stars.
        vec2 p = r*vec2(cos(th), sin(th))/17. + uSeed*7.3;
        vec2 wq = vec2(vn(p*.8 + vec2(1.7, 9.2)), vn(p*.8 + vec2(8.3, 2.8)));
        float n = fbm(p + 2.2*wq, 3);
        // Grazing view: fade the shell so its edge never shows as a sheet.
        vec3 nrm = normalize(cross(dFdx(vW), dFdy(vW)));
        float graze = smoothstep(.05, .35, abs(dot(nrm, normalize(cameraPosition - vW))));
        ${kind === "dust" ? `
        float lane = exp(-pow(off - .75*sig, 2.)/(2.*pow(.32*sig, 2.)));
        float a = lane*smoothstep(.3, .75, n)*smoothstep(6., 16., r)*(1. - smoothstep(70., 105., r));
        gl_FragColor = vec4(vec3(.025,.032,.06), min(.4, .55*a)*uAlpha*edge*graze);` : `
        float arm = exp(-off*off/(2.*sig*sig));
        float gas = (.06*exp(-r/40.) + .94*arm*exp(-r/62.))*(.25 + 1.2*n*n)*(.35 + .65*smoothstep(4., 14., r));
        vec3 c = mix(vec3(.62,.66,1.), vec3(.48,.42,.92), smoothstep(20., 70., r + 18.*(n - .5)));
        c = mix(c, vec3(.95,.9,.85), exp(-r*r/60.)*.6);
        float a = min(.3, gas*.65)*(1. - .5*uDim*exp(-r*r/200.));
        gl_FragColor = vec4(min(vec3(.9), c), a*uAlpha*edge*graze);`}
      }`,
  });
  const mesh = new THREE.Mesh(discGeometry(64, 180), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.name = "galaxy-nebula-" + kind + order;
  parent.add(mesh);
  return { mesh, uniforms };
}
/** Row 7a: a flattened glowing core (fresnel edge, fbm roll) and a geometric throat funnel with faint spiral streaks. */
function galaxyCore(parent: THREE.Group) {
  const uniforms = { uTime: { value: 0 }, uAlpha: { value: 0 }, uDim: { value: 0 } };
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN, vW, vL; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz;
      vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime, uAlpha, uDim; varying vec3 vN, vW, vL;
      ${noiseGLSL}
      void main(){
        float f = abs(dot(normalize(vN), normalize(cameraPosition - vW)));
        float a0 = .69*uTime; mat2 R = mat2(cos(a0), -sin(a0), sin(a0), cos(a0));
        float n = fbm(R*vL.xz*2.6 + 3., 4);
        float k = pow(f, 2.2)*(.55 + .7*n);
        vec3 c = mix(vec3(.62,.7,1.), vec3(1.,.93,.78), pow(f, 3.));
        gl_FragColor = vec4(min(vec3(.9), c), clamp(k*uAlpha*(1. - .55*uDim), 0., 1.));
      }`,
  }));
  core.scale.set(8, 2.8, 8);
  core.renderOrder = -3.9;
  core.frustumCulled = false;
  core.name = "galaxy-core";
  parent.add(core);
  // Throat: an annulus 6–40 m, 64 × 24, rising toward the core like r26's lifted throat.
  const segs = 64, rings = 24, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) {
    const r = 6 + 34 * (i / rings) ** 1.4, a = j / segs * tau;
    pos.push(r * Math.cos(a), 0, r * Math.sin(a));
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = i * (segs + 1) + j, b = a + segs + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const fu = { uTime: { value: 0 }, uAlpha: { value: 0 }, uH: { value: 55 }, uLift: { value: 12 } };
  const funnel = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: fu, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uH, uLift; varying vec2 vM; void main(){ vM = position.xz; float r = length(vM);
      vec4 w = modelMatrix*vec4(position.x, uH - 20.*r*r/12100. + uLift*exp(-r*r/300.), position.z, 1.);
      gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime, uAlpha; varying vec2 vM;
      ${armGLSL}
      void main(){
        float r = length(vM), th = atan(vM.y, vM.x) - omegaR(r)*1.4*(uTime - 1.);
        // 9 tight streaks spiralling in (pitch steeper than the arms), soft, ≤ 0.35.
        float s = .5 + .5*cos(9.*(th - log(r/3.)/.5));
        float a = pow(s, 3.)*smoothstep(6., 10., r)*(1. - smoothstep(22., 40., r));
        gl_FragColor = vec4(vec3(.66,.76,1.), min(.35, a*.4)*uAlpha);
      }`,
  }));
  funnel.renderOrder = -3.8;
  funnel.frustumCulled = false;
  funnel.name = "galaxy-throat";
  parent.add(funnel);
  return { core, uniforms, funnel, fu };
}
/** Row 7b (b): the night dome (shader gradient, no image) and its 10 000 far stars, almost still. */
function nightDome(parent: THREE.Group) {
  const uniforms = { uAlpha: { value: 0 }, uGlow: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(260, 64, 32, 0, tau, 0, Math.PI * .62), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.BackSide,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uAlpha, uGlow; varying vec3 vD;
      ${noiseGLSL}
      void main(){
        float h = clamp(vD.y, -.2, 1.);
        vec3 c = mix(vec3(.05,.062,.105), vec3(.006,.009,.026), smoothstep(-.02, .45, h));
        // Faint broad haze bands so no 64 px tile of sky is one flat colour (row 9e).
        c += vec3(.008,.01,.022)*(vn(vD.xz*9. + vD.y*4.) - .4);
        c += uGlow*vec3(.012,.018,.045)*smoothstep(.35, 1., h);
        gl_FragColor = vec4(c, uAlpha);
      }`,
  }));
  dome.renderOrder = -9;
  dome.frustumCulled = false;
  dome.name = "galaxy-night-dome";
  parent.add(dome);
  const rnd = prng(911), n = 10000, pos = new Float32Array(n * 3), star = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const az = tau * rnd(), el = Math.asin(.03 + .97 * rnd()), R = 240;
    pos[i * 3] = R * Math.cos(el) * Math.cos(az); pos[i * 3 + 1] = R * Math.sin(el); pos[i * 3 + 2] = R * Math.cos(el) * Math.sin(az);
    star[i * 2] = .6 + 1.6 * rnd() ** 3; star[i * 2 + 1] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aStar", new THREE.BufferAttribute(star, 2));
  const su = { uGain: { value: 0 }, uTime: { value: 0 } };
  const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: su, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 aStar; uniform float uGain, uTime; varying float vA;
      void main(){ vA = uGain*(.25 + .5*aStar.y)*(1. + .25*sin(uTime*(4. + 3.*aStar.y) + 40.*aStar.y));
        gl_PointSize = 1.4 + 1.6*aStar.x; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - .5;
      gl_FragColor = vec4(.78,.84,1., vA*exp(-dot(d,d)*18.)); }`,
  }));
  stars.renderOrder = -8.5;
  stars.frustumCulled = false;
  stars.name = "galaxy-far-stars";
  parent.add(stars);
  return { dome, uniforms, stars, su };
}
/** Row 9d: the paving border darkens and breaks by noise, rocks rise out of the cloud sea round it, 3D cloud puffs
 * (deformed icospheres, soft fresnel shader) sit along the border and between the rocks. World coordinates. */
const FIELD = { x0: -20, x1: 20, z0: -18, z1: 8 };
function perimeter(f: number): [number, number, number, number] {
  const w = FIELD.x1 - FIELD.x0, d = FIELD.z1 - FIELD.z0, per = 2 * (w + d), s = ((f % 1) + 1) % 1 * per;
  if (s < w) return [FIELD.x0 + s, FIELD.z0, 0, -1];
  if (s < w + d) return [FIELD.x1, FIELD.z0 + s - w, 1, 0];
  if (s < 2 * w + d) return [FIELD.x1 - (s - w - d), FIELD.z1, 0, 1];
  return [FIELD.x0, FIELD.z1 - (s - 2 * w - d), -1, 0];
}
function arenaRim(parent: THREE.Group, rocks: { geometry: THREE.BufferGeometry; material: THREE.Material }[]) {
  // (i) Border darkening: a frame strip −4 … +3 m round the paving edge, ragged by fbm.
  const plane = new THREE.PlaneGeometry(50, 36, 1, 1);
  plane.rotateX(-Math.PI / 2);
  const eu = { uAlpha: { value: 0 } };
  const edge = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    uniforms: eu, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uAlpha; varying vec3 vW;
      ${noiseGLSL}
      void main(){
        vec2 q = abs(vW.xz - vec2(0., -5.)) - vec2(20., 13.);
        float sd = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
        if (sd < -10.5) discard;
        float n = fbm(vW.xz*.32, 4), m = fbm(vW.xz*1.3 + 5., 2);
        float d = sd + 2.6*(n - .5) + .9*(m - .5);
        // The cloud fog already covers the outer 3–7 m; the paving darkens and breaks just inside where it thins.
        float a = smoothstep(-9.5, -4.5, d);
        // Near the hero side (z > 4) the darkening stays within 3.5 m of the edge.
        a *= vW.z > 4. ? smoothstep(-3.5, -1., d) : 1.;
        gl_FragColor = vec4(vec3(.018,.022,.04), .6*a*uAlpha);
      }`,
  }));
  edge.position.set(0, .04, -5);
  edge.renderOrder = -2.5;
  edge.frustumCulled = false;
  edge.name = "galaxy-rim-edge";
  parent.add(edge);
  // (ii) 24 rocks: corner clusters and two staggered rows, bases in the cloud sea.
  const rnd = prng(2828), meshes: THREE.InstancedMesh[] = [], rest: { m: number; i: number; mat: THREE.Matrix4 }[] = [];
  const per = rocks.map(r => { const m = new THREE.InstancedMesh(r.geometry, r.material, 12); m.count = 0; m.frustumCulled = false; m.name = "galaxy-rim-rock"; parent.add(m); meshes.push(m); return m; });
  const spots: number[] = [];
  for (const c of [0, .3077, .5, .8077]) for (let k = 0; k < 3; k++) spots.push(c + (rnd() - .5) * .035); // corners (w 40, d 26 → per 132)
  for (let k = 0; k < 12; k++) spots.push((k + .5 + (rnd() - .5) * .5) / 12);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), s = vec(), p = vec();
  spots.forEach((f, k) => {
    const [x, z, nx, nz] = perimeter(f);
    // Corner rocks sit diagonally out; others 1.5–5 m beyond the edge, two rows.
    const corner = k < 12, out = (corner ? 2 : 1.5) + (k % 2 ? 3 : 0) + 1.5 * rnd();
    let ox = nx, oz = nz;
    if (corner) { ox = Math.sign(x || 1); oz = z < -5 ? -1 : 1; }
    const hero = z > 6 && Math.abs(x) < 6; // keep the hero side clear
    if (hero) return;
    const W = 2.6 + 3 * rnd(), Hh = 3 + 4.5 * rnd();
    p.set(x + ox * out, 1.9 + (Hh - 3) * .25 + rnd() * .8, z + oz * out);
    e.set((rnd() - .5) * .35, tau * rnd(), (rnd() - .5) * .35);
    q.setFromEuler(e);
    s.set(W, Hh, W * (.7 + .5 * rnd()));
    const mi = k % per.length, m = per[mi]!;
    const mat = new THREE.Matrix4().compose(p, q, s);
    rest.push({ m: mi, i: m.count, mat });
    m.setMatrixAt(m.count++, mat);
  });
  // (iii) 50 cloud clumps × 4 deformed icospheres along the border and the rock gaps.
  const puffN = 200, pu = { uAlpha: { value: 0 }, uTime: { value: 0 }, uPool: { value: 0 }, uDusk: { value: 1 } };
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.ShaderMaterial({
    uniforms: pu, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime; varying vec3 vN, vW; varying float vH;
      ${noiseGLSL}
      void main(){
        vec4 c = instanceMatrix*vec4(0.,0.,0.,1.);
        vec3 p = position*(1. + .28*(vn(position.xz*2.1 + c.xz + uTime*.15) - .5) + .18*(vn(position.yx*3.7 + c.zx) - .5));
        vec4 w = modelMatrix*instanceMatrix*vec4(p, 1.);
        w.x += .5*sin(uTime*.35 + c.z*.3); w.z += .3*cos(uTime*.3 + c.x*.2);
        vW = w.xyz; vH = position.y;
        vN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*position);
        gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uAlpha, uPool, uDusk; varying vec3 vN, vW; varying float vH;
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float rim = pow(abs(dot(n, v)), 1.3);
        float lit = .5 + .5*n.y;
        vec3 c = mix(vec3(.05,.07,.14), vec3(.5,.58,.82), lit)*(1. + .55*uPool*lit)*uDusk;
        gl_FragColor = vec4(c, rim*.5*min(1., .25 + .75*uDusk)*uAlpha*smoothstep(-.9, -.2, vH));
      }`,
  }), puffN);
  puffs.renderOrder = -1.5;
  puffs.frustumCulled = false;
  puffs.name = "galaxy-rim-puffs";
  const puffRest: THREE.Matrix4[] = [];
  for (let c = 0; c < 50; c++) {
    const f = (c + rnd() * .7) / 50, [x, z, nx, nz] = perimeter(f), out = -1.2 + 4.5 * rnd();
    const hero = z > 6 && Math.abs(x) < 7;
    for (let k = 0; k < 4; k++) {
      const sz = (hero ? .6 : 1.1) + 1.3 * rnd();
      p.set(x + nx * (hero ? 2.5 + out : out) + (rnd() - .5) * 3.2, (hero ? 1.6 : 3.2) + 1.6 * rnd(), z + nz * (hero ? 2.5 + out : out) + (rnd() - .5) * 3.2);
      if (!nx && !nz) p.x += 1;
      q.setFromEuler(e.set(rnd() * 3, rnd() * 3, rnd() * 3));
      const mat = new THREE.Matrix4().compose(p, q, s.set(sz * (1.2 + .6 * rnd()), sz * (.6 + .3 * rnd()), sz * (1.1 + .5 * rnd())));
      puffRest.push(mat);
      puffs.setMatrixAt(c * 4 + k, mat);
    }
  }
  parent.add(puffs);
  return { edge, eu, meshes, rest, puffs, pu, puffRest };
}

const makeBlade = (id: number) => ({
  id, anchored: false, display: 0, model: 0, tier: 0, pause: 0, speed: 1, hang: 0, drift: 0, lift: 0, angle: 0, spinRate: 0, gate: vec(), big: false, near: false, birth: 0, contact: 0, melt: 0, length: 0, width: 0, depth: 0, phase: 0, gain: 0,
  start: vec(), land: vec(), up: vec(), tip: vec(), side: vec(), normal: vec(), q: new THREE.Quaternion(),
});
type Blade = ReturnType<typeof makeBlade>;
const spans = [
  [1, 2.2, 14, 30, 4], [2.2, 2.66, 12, 23, 30], [2.66, 3.27, 17, 30, 24],
  [3.27, 3.49, 3, 13, 13], [3.49, 3.9, 21, 26, 33],
] as const;
const MELT = .4;
const X = vec().set(1, 0, 0), Y = vec().set(0, 1, 0), Z = vec().set(0, 0, 1);
// r23: the great sword's tip appears at the top edge at 4.25 s, charges 0.12 s, plunges 0.43 s (u^2).
// gx6=star (Claude, 23/12/2026): the rain of r29b, then a great sword that gathers for 1.7 s and a galaxy unfolding from it.
const STAR = true;
const HIT = STAR ? 6.25 : 4.85, SUMMON = HIT - .6, END = STAR ? HIT + STAR_LAST : 8;
/** The sky and the fill light close on the old clock, stretched over the longer ending. */
const old = (t: number) => !STAR || t < 4.3 ? t : 4.3 + (t - 4.3) * 3.7 / (END - 4.3);
/** r23: rain contacts end 0.55 s before the great sword, so the screen is still before the big blow. */
const RAIN_END = 4.3;
/** r23: three pressure beats 67 ms apart before the great sword lands (xa153b's four stake beats). */
const BEATS = [HIT - .2, HIT - .133, HIT - .067];
const fieldX = 15.8, fieldZ = 11.6;

export class SwordGalaxyV6 {
  readonly group = new THREE.Group();
  readonly centre = vec();
  readonly sky = vec();
  readonly swords = Array.from({ length: 81 }, (_, i) => makeBlade(i));
  readonly tune = {
    tilt: 10, disc: 78, range: 12.12, sky: 1, body: 1.57, aspect: 0.405,
    width: 1.25, birth: 0.74, planted: 0.65,
    dying: 0.16, sparks: 1.68, fill: 0.49,
    final: 0.62, shock: 1.46, big: 0.204, after: 1.1,
    strike: 0.36, greatWidth: 1.09, rays: 0.056,
    glint: 0.88, flare: 3.21, kick: 1.23, ring: 0.52,
    birthSize: 1.68, stars: 1.16, funnel: 1.35, cloud: 1.05,
    layers: 0.065, height: 13.35, speed: 1.18, halo: 0.285,
    cut: .61, crack: .78, highScale: 0.44,
    spin: 0.62, skyZ: -22, skyGap: 1.23, chips: 0.75, shaft: 0.69, plunge: 1.16, gate: 0.84,
    wash: 0.58, greatLength: 11.4, repose: 0.62,
    gateY: 51, lateGlow: 0.24,
    linger: 0.075, focus: 4.95, fadeSteel: 0.15, guard: 0.5,
    // r24 overhead ceiling and the hold pose (component rows 1, 5–9a).
    ceilH: 55, ceilR: 110, holdPitch: 45, holdFov: 66, holdBack: 28, holdHigh: 6, spawnH: 52,
  };
  private rain!: Awaited<ReturnType<typeof swordBatch>>;
  private master!: Awaited<ReturnType<typeof swordBatch>>;
  private batches: Awaited<ReturnType<typeof swordBatch>>[] = [];
  private stars!: ReturnType<typeof stardust>;
  private star: StarFall | null = null;
  private readonly rocks = new RadialRocks();
  private readonly rubble = { minClearance: Infinity };
  private readonly links: { length: number; angle: number }[] = [];
  private readonly wind: RibbonPool;
  private readonly scale = vec();
  ready = false;
  error = "";
  active = false;
  clock = 0;
  total = 0;
  born = 0;
  planted = 0;
  strikes = 0;
  launched = 0;
  /** r21: every screen jolt and hit-stop this skill asks for, for the review probe. */
  readonly shakes: { t: number; at: number; id: number; tier: number; px: number; seconds: number; stop: number }[] = [];
  /** r22: the skill's own hit-stop. Real seconds still to hold, and the total held since the cast. */
  private stopLeft = 0;
  paused = 0;
  /** r23: the skill's clock no longer stops (xa153b: the world freezes, the effects keep growing). */
  private stop(ms: number) { void ms; }
  /** r23: camera kicks this skill owns (pitch/yaw jolts in screen px), started at skill time `t`. */
  private readonly kicks: { t: number; px: number; seconds: number; seed: number }[] = [];
  private kick(px: number, seconds: number, seed: number) {
    this.kicks.push({ t: this.clock, px: this.reduced ? px * .5 : px, seconds, seed });
  }
  private queued = false;
  private readonly cards = {} as Record<Part, StarInst>;
  private readonly pools: StarInst[] = [];

  private sky28!: { dome: ReturnType<typeof nightDome>; main: ReturnType<typeof starLayer>; near: ReturnType<typeof starLayer>;
    far: ReturnType<typeof starLayer>; neb: ReturnType<typeof nebulaShell>[]; core: ReturnType<typeof galaxyCore>; rim: ReturnType<typeof arenaRim> };
  private shafts!: ReturnType<typeof shaftCards>;
  private seaLow!: ReturnType<typeof cloudBand>;
  private sea: ReturnType<typeof cloudSea> = [];
  private shaftsOut!: ReturnType<typeof shaftCards>;
  private readonly ceilQ = new THREE.Quaternion().setFromAxisAngle(vec().set(1, 0, 0), Math.PI / 2);
  private fov0 = 0;
  private hemi?: THREE.HemisphereLight;
  private baseLight = 0;
  private readonly obstacles: { x: number; z: number; radius: number }[] = [];
  private readonly lastDamage: Float32Array;
  private readonly ids: Int32Array;
  private readonly hero = vec();
  private readonly hand = vec();
  private readonly p = vec();
  private readonly d = vec();
  private readonly temp = vec();
  private readonly mat = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly wobble = new THREE.Quaternion();
  private readonly skyQ = new THREE.Quaternion();
  private readonly vals = [0, 0, 0];

  constructor(parent: THREE.Object3D, private readonly h: Host, base: string, readonly reduced: boolean) {
    this.group.name = "galaxy-v6";
    this.group.visible = false;
    this.wind = new RibbonPool(this.swords.length * 2, 9, h.ribbonTex, 12);

    this.wind.mesh.name = "galaxy-wind";
    this.group.add(this.wind.mesh);
    this.lastDamage = new Float32Array(h.targets.size);
    this.ids = new Int32Array(h.targets.size);
    parent.add(this.group);
    if (STAR) this.star = new StarFall(parent, h as unknown as StarHost, reduced);
    h.audio.registerTakes([charge, vortex, draw, fly, gather, wave, burst, gong, chime, ...hits]);
    void Promise.all([this.load(base), this.star?.loaded]).then(() => {
      this.ready = true;
      if (this.queued) this.cast();
    }).catch(e => { this.error = String(e); console.error("[galaxy-v6]", e); });
  }

  private async load(base: string) {
    const loader = gameImages, maps = new Map<string, Promise<THREE.Texture>>();
    const texture = (path: string) => {
      if (!maps.has(path)) maps.set(path, loader.loadAsync(base + path).then(t => {
        t.colorSpace = THREE.SRGBColorSpace;
        if (path.includes("galaxy")) t.anisotropy = 8;
        this.h.upload?.(t);
        return t;
      }));
      return maps.get(path)!;
    };
    const models = Promise.all([Promise.all(collection.map(name => swordBatch(this.group, base, name))), swordBatch(this.group, base, "platinum", true),
    this.rocks.prepare(this.group, base + "../models/stress-props/")]);
    const layers = (Object.keys(parts) as Part[]).map(async key => {
      const [path, cap, order] = parts[key];
      const fracture = key === "scar" || key === "faultB" || key === "faultE" || key === "branch";
      const normal = fracture || key === "debris" || key === "scorch" || key === "bank" || key === "sea" || key === "dustRing" || key === "smoke";
      const pool = this.cards[key] = new StarInst(this.group, key, cap, normal ? "normal" : "add", white, order,
        key === "core" || key === "flash" || key === "spark" || key === "glint" ? 4 : .9);
      this.pools.push(pool);
      pool.mesh.name = "galaxy-" + key;
      const m = pool.mesh.material;
      m.forceSinglePass = true;
      const atlas = key === "sea" || key === "shafts";
      const meta = atlas ? await (await fetch(base + path.replace(".atlas.png", ".json"))).json() : pool.meta;
      pool.attach(await texture(path), key === "debris" ? { cols: 4, rows: 2, frames: 8, fps: 0 } : meta);
      if (atlas || key === "bank") {
        // Actual depth against the steel, then a feathered exclusion over the play lanes.
        m.vertexShader = "varying vec3 vWorld; varying vec2 vCell;\n" + m.vertexShader.replace("gl_Position =", `
          vWorld = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz;
          vCell = uv;
          gl_Position =`);
        m.fragmentShader = `varying vec3 vWorld; varying vec2 vCell;
          uniform sampler2D uMap; varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
          void main(){
            float edge=max(smoothstep(12.8,20.,abs(vWorld.x)),smoothstep(8.,18.,-vWorld.z));
            // These cards never write depth. The whole centre has zero opacity.
            if (edge == 0.) discard;
            vec4 tex=texture2D(uMap,vUv);
            vec2 taper=smoothstep(vec2(0.),vec2(.18),min(vCell,1.-vCell));
            float a=edge*taper.x*taper.y*vAlpha;
            ${key === "bank" ? "gl_FragColor=vec4(vTint*tex.rgb,a*tex.a);" :
              // The wide cloud card crosses the court well inside its UV border. Fade the last metre before depth clips it.
              key === "sea" ? "gl_FragColor=vec4(vTint*(.27+tex.rgb*.86),a*smoothstep(0., 1., vWorld.y)*smoothstep(.003,.24,tex.g));" :
              "gl_FragColor=vec4(min(vec3(.9),tex.rgb*vTint),a);"}
          }`;
      } else if (key === "trace") {
        // xa149h FIELD_WAKES. Local +Y runs back from the advancing fork.
        m.fragmentShader = `
          uniform sampler2D uMap;
          varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
          void main(){
            float u=vUv.y, v=.49+.46*u;
            float x=vUv.x+vTint.x*u;
            float edge=texture2D(uMap,vec2(.5+(x-.46)*1.6,v)).a;
            float body=texture2D(uMap,vec2(.5+(x-.5)*.32,v)).a;
            float accent=texture2D(uMap,vec2(.5+(x-.51-.15*u)*2.,v)).a;
            float light=.21*body+2.48*edge*edge+.54*accent;
            float fade=smoothstep(0.,.065,u)*(1.-smoothstep(0.,1.,u));
            gl_FragColor=vec4(vec3(.98,.99,1.)*light,vAlpha*fade*smoothstep(0.,.14,min(vUv.x,1.-vUv.x)));
          }`;
      } else if (key === "core" || key === "flash") {
        m.fragmentShader = m.fragmentShader.replace("c.rgb * vTint", "vec3(max(c.r,c.g)) * vTint");
      } else if (fracture) {
        m.fragmentShader = scarFrag;
      } else if (key.startsWith("seam")) {
        m.fragmentShader = seamFrag;
      } else if (key === "shock" || key === "dustRing") {
        m.fragmentShader = `
          uniform sampler2D uMap;
          varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
          void main(){
            float line = texture2D(uMap,vUv,-.55).r;
            ${key === "shock" ?
            "gl_FragColor = vec4(line*line*vTint,smoothstep(.24,.31,length(vUv-.5))*vAlpha);" :
            "gl_FragColor = vec4(vTint*(.68+.58*line),smoothstep(.004,.39,line)*vAlpha*(1.-smoothstep(.265,.30,length(vUv-.5))));"}
          }`;
      }
      else if (!normal) m.fragmentShader = m.fragmentShader.replace("c.rgb * vTint",
        "vec3(max(c.r,max(c.g,c.b))) * vTint");
    });
    const [steel, ink, storm] = await Promise.all([
      models, texture("../tex/spark_01.png"), texture("world/night-sky/night-sky-storm.v1-try3.png"), ...layers,
    ]);
    [this.batches, this.master] = steel;
    this.rain = this.batches[0]!;
    // The two platinum GLBs contain byte-identical colour, normal and ORM images.
    // GLTFLoader can resolve with a null map if one embedded image fails to decode.
    // Share one complete texture set and never expose untextured white steel.
    const a = this.rain.mesh.material, b = this.master.mesh.material;
    for (const key of ["map", "normalMap", "metalnessMap", "roughnessMap"] as const) {
      const shared = a[key] ?? b[key];
      if (!shared) throw new Error("Missing platinum " + key);
      if (b[key] && b[key] !== shared) b[key].dispose();
      a[key] = b[key] = shared;
    }
    a.emissiveMap = b.emissiveMap = a.map;
    this.batches.push(this.master);
    this.stars = stardust(this.group, ink);
    // r28: storm-cloud art stays for the cloud sea (row 9b). The sky's main shapes are geometry + shaders + star points.
    storm.wrapS = storm.wrapT = THREE.MirroredRepeatWrapping; storm.needsUpdate = true;
    const dome = nightDome(this.group);
    const main = starLayer(this.group, { n: 60000, R: 110, seed: 55, size: 1, bright: .9, bulge: .18, between: .15, thick: [2.5, .8], scale: 34 }, "galaxy-stars-55", -5);
    const near = starLayer(this.group, { n: 12000, R: 70, seed: 41, size: 1.4, bright: .8, bulge: .1, between: .15, thick: [1.6, .6] }, "galaxy-stars-41", -3);
    const far = starLayer(this.group, { n: 14000, R: 165, seed: 74, size: 1, bright: .6, bulge: .12, between: .2, thick: [3, 1.2] }, "galaxy-stars-74", -7);
    const neb = [nebulaShell(this.group, "glow", -6.5), nebulaShell(this.group, "glow", -5.5), nebulaShell(this.group, "dust", -4.6)];
    this.sky28 = { dome, main, near, far, neb, core: galaxyCore(this.group), rim: arenaRim(this.group, this.rocks.shapes()) };
    const shaftMap = this.cards.shafts.mesh.material.uniforms.uMap!.value as THREE.Texture;
    this.shafts = shaftCards(this.group, shaftMap, 4);
    this.shaftsOut = shaftCards(this.group, shaftMap, 5);
    this.seaLow = cloudBand(this.group, this.cards.sea.mesh.material.uniforms.uMap!.value as THREE.Texture);
    this.sea = cloudSea(this.group, storm);
  }

  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) { await this.star?.prewarm(renderer, scene, scratch); }

  clear() {
    this.star?.clear();
    if (this.hemi) this.hemi.intensity = this.baseLight;
    this.hemi = undefined;
    if (this.ready) this.rocks.clear();
    for (let i = 0; i < this.wind.capacity; i++) this.wind.kill(i);
    this.wind.mesh.visible = false;
    this.active = this.group.visible = this.queued = false;
    this.total = this.born = this.planted = this.strikes = this.launched = this.clock = 0;
    this.stopLeft = this.paused = 0;
    for (const pool of this.pools) { pool.begin(); pool.end(); pool.mesh.visible = false; }
  }

  cast() {
    this.clear();
    if (!this.ready) { this.queued = true; return; }
    this.lastDamage.fill(-1);
    this.shakes.length = 0;
    this.kicks.length = 0;
    this.h.caster(this.hero);
    const { centre: c, hero, ids } = this, field = this.h.targets;
    c.set(hero.x, 0, hero.z - this.tune.range);
    const n = field.inCircle(c.x, c.z, 9, ids);
    let x = 0;
    for (let i = 0; i < n; i++) x += field.x(ids[i]!);
    if (n) c.x += THREE.MathUtils.clamp(x / n - c.x, -1.2, 1.2);
    this.h.aim?.(c);
    this.sky.set(c.x, this.tune.ceilH, c.z);
    this.rubble.minClearance = Infinity;
    this.rocks.reset(this.p.copy(c).setZ(c.z + this.tune.focus), hero, 161, this.rubble);
    this.findCover();
    this.skyQ.setFromAxisAngle(X, -Math.PI / 2 + this.tune.tilt * Math.PI / 180);
    // Seeded exponential spacings, conditioned on each phase's exact count.
    // Invert the integrated linear rate, reserving enough 60 Hz slots at the end.
    const occupied = new Uint8Array(260);
    for (const [a, z, count, lo, hi] of spans) {
      const m = this.reduced ? Math.round(count * .6) : count;
      let sum = 0;
      const times = [];
      for (let i = 0; i < m; i++) {
        sum += .48 - .52 * Math.log(1 - rand(703 + this.total + i));
        times.push(sum);
      }
      let prev = 0;
      for (let i = 0; i < m; i++) {
        const u = (times[i]! - .5 * (times[i]! - prev)) / sum;
        prev = times[i]!;
        const f = lo === hi ? u : (Math.sqrt(lo * lo + (hi * hi - lo * lo) * u) - lo) / (hi - lo);
        const end = Math.round(z * 60);
        let frame = Math.min(end - Math.ceil((m - i) / 2), Math.floor(60 * (a + (z - a) * f)));
        if (!this.total) frame = 60;
        else frame = Math.max(frame, Math.round(this.swords[this.total - 1]!.birth * 60));
        while (occupied[frame]! >= 2) frame++;
        occupied[frame] = occupied[frame]! + 1;
        this.swords[this.total]!.birth = frame / 60;
        this.total++;
      }
    }
    // Assign paired slots first. Each pair takes one long and one short sword.
    // Shuffle the remaining tickets independently of the landing positions.
    const count = this.total, heavy = Math.round(count * .05), medium = Math.round(count * .25);
    const shuffle = (a: number[], seed: number) => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand(seed + i) * (i + 1));
        [a[i], a[j]] = [a[j]!, a[i]!];
      }
      return a;
    };
    const singles: number[] = [], longer: number[] = [];
    for (let i = 0; i < count; i++) {
      const b = this.swords[i]!;
      b.tier = 0;
      if (occupied[Math.round(b.birth * 60)] === 1) singles.push(i);
      else if (i && this.swords[i - 1]!.birth === b.birth) longer.push(i);
    }
    longer.push(...shuffle(singles, 1728).slice(0, medium + heavy - longer.length));
    for (const i of longer) this.swords[i]!.tier = 1;
    // Give each section of the storm a heavy strike, including the opener.
    for (let window = 0; window < heavy; window++) {
      const i = Math.floor((window + .22 + .42 * rand(941 + window)) * count / heavy);
      if (!this.swords[i]!.tier && occupied[Math.round(this.swords[i]!.birth * 60)] === 1) {
        const j = longer.findIndex(j => this.swords[j]!.tier === 1 && occupied[Math.round(this.swords[j]!.birth * 60)] === 1);
        if (j >= 0) {
          this.swords[longer[j]!]!.tier = 0;
          this.swords[i]!.tier = 2;
          longer[j] = i;
        }
      }
    }
    let remain = heavy - longer.filter(i => this.swords[i]!.tier === 2).length;
    for (const i of shuffle(longer, 834)) {
      if (!remain) break;
      if (this.swords[i]!.tier === 2) continue;
      if ((i > 0 && this.swords[i - 1]?.tier === 2) || (i + 1 < count && this.swords[i + 1]!.tier === 2)) continue;
      this.swords[i]!.tier = 2;
      remain--;
    }
    const royal = collection.length - 1;
    const quota = [Math.round(count * .3), ...Array(royal - 1).fill(0)];
    for (let i = 0; i < count - heavy - quota[0]!; i++) quota[1 + i % (royal - 1)]!++;
    let lastIndex = 0;
    for (let i = 0; i < count; i++) {
      const b = this.swords[i]!, prev = this.swords[i - 1]?.model, last = b.birth >= 3.49;
      if (b.tier === 2) b.model = royal;
      else {
        let best = -1;
        for (let m = 0; m < royal; m++) {
          if (!quota[m] || m === prev) continue;
          const score = quota[m]! * (.18 + rand(367 + i * 11 + m));
          if (score > best) { best = score; b.model = m; }
        }
        if (best < 0) b.model = prev === 0 ? 1 : 0;
        quota[b.model]!--;
      }
      this.plan(b, b.birth, last, last ? lastIndex++ : i, n, false);
    }
    // An incoming blade must have a free flight slot, even while off screen.
    // Land by the 14th subsequent birth, counting the master in the queue.
    const landings = new Uint8Array(Math.round(HIT * 60));
    const births = [...this.swords.slice(0, count).map(b => b.birth), SUMMON].sort((a, b) => a - b);
    for (let i = count - 1; i >= 0; i--) {
      const b = this.swords[i]!;
      let frame = Math.min(Math.round(b.contact * 60), Math.round((births[i + 14] ?? HIT) * 60), Math.round(RAIN_END * 60));
      while (landings[frame]! >= 2) frame--;
      landings[frame]!++;
      b.contact = frame / 60;
      // r22: keep the plunge short. Extra time before it becomes a slow drift out of the
      // vortex (early blades), then the hang; a late, squeezed blade gives up hang first.
      const avail = b.contact - b.birth - .05;
      let plunge = Math.min(b.speed, avail - b.hang);
      if (plunge < .14) { b.hang = Math.max(.03, avail - .14); plunge = Math.max(.06, avail - b.hang); }
      b.speed = plunge;
      b.pause = avail - plunge;
      b.drift = .22 * sat((b.pause - b.hang) / .6);
      // r24: blades born in the ceiling drift down their own line to the hang at the gate (row 7a).
      if (b.lift > 0) b.drift = b.lift;
      // r29b: a blade born at the gate now hangs off screen, so its hang becomes flight time: it is already
      // moving (same u^3.2 plunge, same contact) when it crosses the top edge.
      else {
        const run = Math.min(avail - .002, plunge + b.hang);
        b.hang = .001; b.speed = run; b.pause = avail - run; b.drift = 0;
      }
    }
    this.plan(this.swords[count]!, SUMMON, false, 0, n, true);
    this.swords[count]!.melt = 6.32;
    if (this.star) { const g = this.swords[count]!; this.star.plan(g.land, g.up, hero, 161); }
    // Only some strikes leave steel. The rest discharge on contact, keeping
    // the full rain cadence and the same pool, sparks and fracture schedule.
    const ordered = this.swords.slice(0, count).sort((a, b) => a.contact - b.contact);
    this.links.length = 0;
    // r25: the crack network links blows only near the great sword (xa153b: stakes within its 11 m quake).
    const giant = this.swords[count]!.land, near = (v: THREE.Vector3) => Math.hypot(v.x - giant.x, v.z - giant.z) <= 11;
    for (const b of ordered) {
      let length = Infinity, angle = 0;
      for (const prior of ordered) {
        if (prior.contact >= b.contact) break;
        if (!near(b.land) || !near(prior.land)) continue;
        const dx = prior.land.x - b.land.x, dz = prior.land.z - b.land.z;
        const distance = Math.hypot(dx, dz);
        if (distance < length && distance <= 5) { length = distance; angle = Math.atan2(-dz, dx) - .19; }
      }
      this.links[b.id] = { length: Number.isFinite(length) ? length : 0, angle };
    }
    const slots = new Float32Array(11);
    let next = 0;
    for (const b of ordered) {
      const slot = slots.findIndex(end => end <= b.contact);
      const clear = b.land.distanceTo(this.swords[count]!.land) >= 6.1 || b.contact + 1.2 + MELT <= 4.2;
      b.anchored = clear && b.contact >= next && slot >= 0;
      b.melt = b.contact;
      if (b.anchored) {
        b.melt += 1.2;
        slots[slot] = b.melt + MELT;
        next = b.contact + .13;
      }
    }
    this.total++;
    this.active = this.group.visible = true;
    this.h.audio.playTake(charge);
    this.update(0);
  }

  // Project the static scenery onto the floor once per cast. Prefer a
  // clear landing to one concealed by a crown or boulder from the play view.
  private findCover() {
    this.obstacles.length = 0;
    let scene: THREE.Object3D = this.group;
    while (scene.parent) scene = scene.parent;
    // The world's light is scene-dim.ts's in the game.
    const decor = scene.getObjectByName("stress-decor");
    if (!decor?.visible) return;
    const eye = this.h.camera.position;
    for (const mesh of decor.children) {
      if (!(mesh instanceof THREE.InstancedMesh) || !mesh.name.startsWith("stress-prop:")) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!;
      const size = box.getSize(this.temp);
      if (size.y < .7) continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, this.mat);
        this.mat.premultiply(mesh.matrixWorld);
        const p = box.getCenter(this.p).applyMatrix4(this.mat);
        p.lerp(eye, -p.y / Math.max(1, eye.y - p.y));
        if (Math.abs(p.x - this.centre.x) > fieldX + 3 || Math.abs(p.z - this.centre.z) > fieldZ + 3) continue;
        const radius = .38 + Math.max(size.x, size.z, size.y * .7) * .48 * this.mat.getMaxScaleOnAxis();
        this.obstacles.push({ x: p.x, z: p.z, radius });
      }
    }
  }

  private plan(b: Blade, birth: number, last: boolean, index: number, n: number, big: boolean) {
    const { centre: c, h, ids } = this, k = 101 * b.id + 41;
    b.birth = birth; b.big = big;
    b.phase = tau * rand(k + 1);
    const r = rand(k + 2);
    b.length = big ? this.tune.greatLength : b.tier === 2 ? 5.5 + r : b.tier === 1 ? 4 + .8 * r : 2.8 + .6 * r;
    b.width = big ? this.tune.greatWidth : (.9 + .2 * rand(k + 3)) * this.tune.width * (b.model === 0 ? .72 : 1);
    // r21 (owner 14/12 "thiếu lực"): the blade drives in 25–35 % of its length on contact.
    b.depth = big ? .89 : (.25 + .1 * rand(k + 4)) * b.length;
    b.gain = big ? 1 : .85 + .3 * rand(k + 5);
    // r22 force: a visible hang of 0.06–0.12 s at the gate, then a short hard plunge
    // (b.speed holds the plunge time, 0.32–0.42 s). b.pause is everything before the plunge.
    // r29b: the great sword's hang is off screen now, so it flies the whole 0.54 s from the gate.
    b.hang = big ? .001 : .06 + .06 * rand(k + 8);
    b.speed = big ? .35 : .32 + .1 * rand(k + 6);
    b.drift = 0;
    b.pause = b.hang;
    b.contact = big ? HIT : birth + b.hang + .05 + b.speed;
    // Let the first fourteen clear the rim in sequence before the dense rain.
    if (birth < 2.2) b.contact = Math.max(b.contact, 2.2 + b.id / 30);
    b.land.copy(c);
    if (big) b.land.z += this.tune.focus;
    b.near = false;
    // Best-candidate blue noise, with two out of five slots aimed at the herd.
    let best = -Infinity;
    for (let j = 0; !big && j < 96; j++) {
      const near = n > 0 && b.id % 5 < 2 && j < 26;
      let dx: number, dz: number;
      if (near) {
        const foe = ids[Math.floor(rand(k + j + 20) * n)]!;
        dx = h.targets.x(foe) - c.x + .46 * Math.sin(j);
        dz = h.targets.z(foe) - c.z + .46 * Math.cos(j);
      } else {
        const r = rand(k + j + 25), angle = tau * rand(k + j + 50);
        const radius = last ? .26 + .71 * Math.sqrt(r) : Math.sqrt(birth < 1.9 ? .28 + .72 * r : r);
        dx = Math.cos(angle) * radius * fieldX;
        dz = 2.25 + Math.sin(angle) * radius * fieldZ;
      }
      const r = Math.hypot(dx, dz);
      // Keep the back row on visible floor, below the projected vortex.
      if ((birth >= 2.85 && Math.hypot(dx, dz - this.tune.focus) < 6.1) || (Math.abs(dx) < 2.25 && dz < 5.7) ||
        dz < -2.35 || r < 2.65 || (dx / fieldX) ** 2 + (dz / fieldZ) ** 2 > 1 || (last && (r < 2.2 || r > 13.1 || Math.abs(dx) < 1.15 || ((index % 2 === 0) !== (dx < 0)))) ||
        Math.hypot(c.x + dx - this.hero.x, c.z + dz - this.hero.z) < 2.5) continue;
      // Leave the projected path of the central sword clear.
      const edge = Math.hypot(dx / fieldX, dz / fieldZ);
      let dist = Math.min(r, 5), spacing = 0;
      for (let m = 0; m < b.id; m++) {
        const prior = this.swords[m]!, q = prior.land;
        if (birth - prior.birth < .56) spacing += Math.max(0, 1 - Math.abs(c.x + dx - q.x) / 2.1);
        dist = Math.min(dist, Math.hypot(c.x + dx - q.x, c.z + dz - q.z));
      }
      let cover = 0;
      for (const o of this.obstacles) {
        const x = c.x + dx - o.x, z = c.z + dz - o.z;
        cover = Math.max(cover, 1 - (x * x + .75 * z * z) / (o.radius * o.radius));
      }
      const score = dist - 7 * cover - .94 * spacing + (near && dist > 1.05 ? 1.85 : 0)
        + (last ? -.12 : .48) * edge + (b.id < 5 ? dz * .20 : .21 * smooth((dz - 1) / 4));
      if (score > best) { best = score; b.land.set(c.x + dx, 0, c.z + dz); b.near = near; }
    }
    // Extend the flight line beyond the frustum to locate its visible source.
    const height = big ? 28 : 28 + rand(k + 9) * 12;
    // r21 (owner 14/12 "chiêu kiếm cuối lại lệch hướng"): the great sword leans with the rain's mean, same side.
    if (big) {
      let sum = 0, count = 0;
      for (let m = 0; m < b.id; m++) if (!this.swords[m]!.big) { sum += this.swords[m]!.angle; count++; }
      b.angle = count ? sum / count : -18;
    } else b.angle = -23 + 10 * rand(k + 10);
    const sibling = this.swords[b.id - 1];
    if (!big && sibling?.birth === b.birth && Math.abs(sibling.angle - b.angle) < 6)
      b.angle = b.angle > 0 ? b.angle - 12 : b.angle + 12;
    const ahead = big ? .17 + .115 * .5 : .17 + .115 * rand(k + 11);
    b.start.set(b.land.x - height * Math.tan(b.angle * Math.PI / 180), height, b.land.z - height * ahead);
    const eye = h.camera;
    // r22: the great sword's tip waits 230 px down, its body inside the vortex band, so the charge is seen.
    // r23: the great sword's tip waits at the top edge (18 px), so it falls about 520 px on screen.
    const y = 1 - (big ? 18 : this.tune.gateY + 58 * rand(k + 13)) / 540;

    // Start both the blade and its glint inside the projected vortex.
    const A = this.d.copy(b.start).applyMatrix4(eye.matrixWorldInverse);
    const B = this.temp.copy(b.land).applyMatrix4(eye.matrixWorldInverse);
    const line = (v: THREE.Vector3) => v.y * eye.projectionMatrix.elements[5]! + v.z * y;
    const breakAt = sat(line(A) / (line(A) - line(B)));
    b.gate.lerpVectors(b.start, b.land, breakAt);
    // r29b (owner 14/12: "kiếm xuất hiện từ trên cao ... ngoài tầm nhìn màn hình rơi xuống"): the gate moves out of the
    // play frame. Walk the flight line up from the landing to where it leaves the play camera's frustum, then one
    // displayed sword length (1.3 × length) plus the hang pull further, so the first visible frame is cut by the top edge.
    {
      const dir = this.temp.subVectors(b.start, b.land).normalize(), v = this.p;
      const inside = (s: number) => {
        v.copy(b.land).addScaledVector(dir, s).project(eye);
        return v.z < 1 && Math.abs(v.x) <= 1.02 && Math.abs(v.y) <= 1.02;
      };
      let exit = 0;
      for (let s = 0; s <= 160; s += .25) if (inside(s)) exit = s + .25;
      b.gate.copy(b.land).addScaledVector(dir, exit + 1.3 * b.length + .6);
    }
    // r24: early blades are born up in the overhead ceiling (50–55 m), on their own flight line so they keep
    // r23's lean, in the vortex arms round the throat; then drift down to the hang at the gate. Later ones
    // enter from the top edge as before.
    const throat = big ? 0 : 1 - smooth((birth - 1.48) / .6);
    b.lift = 0;
    if (throat > 0) {
      const H = this.tune.spawnH + 3 * (rand(k + 18) - .5);
      this.temp.subVectors(b.start, b.land).multiplyScalar(H / Math.max(1, b.start.y)).add(b.land);
      b.start.lerpVectors(b.gate, this.temp, throat);
      const all = b.start.distanceTo(b.land);
      b.lift = all > 1e-3 ? b.start.distanceTo(b.gate) / all : 0;
    } else b.start.copy(b.gate);
    // r21: no roll in flight; the blade axis stays on its velocity (a spinning blade read as weak).
    b.spinRate = 0;
    b.up.subVectors(b.start, b.land).normalize();
    b.side.crossVectors(b.up, this.d.subVectors(h.camera.position, b.land)).normalize();
    b.normal.crossVectors(b.side, b.up);
    b.q.setFromRotationMatrix(this.mat.makeBasis(b.side, b.up, b.normal))
      .multiply(this.spin.setFromAxisAngle(Y, Math.PI / 2 + (big ? .09 : (rand(k + 12) - .5) * 1.06)));
  }

  private events(prev: number, t: number) {
    const { h, centre: c, hand } = this;
    if (t < 1) h.pose(t, c.x, c.z);
    else if (t >= 1.32 && t < SUMMON) h.pose(.45 + .55 * smooth((t - 3.6) / (SUMMON - 3.6)), c.x, c.z);
    h.hand(hand);
    if (prev < .3 && t >= .3) h.audio.playTake(vortex, { ramp: .65, gainTo: 3.1 });
    if (prev < 1 && t >= 1) {
      h.release(c); h.shake(2, .1); h.light(hand, 3);
      h.audio.playTake(draw);
    }
    if (prev < 3.6 && t >= 3.6) h.audio.playTake(gather);
    if (prev < 3.85 && t >= 3.85) h.audio.playTake(wave);
    if (STAR) for (let j = 0; j < 3; j++) { const at = HIT - 1.88 + 1.53 * [.30, .58, .84][j]!; if (prev < at && t >= at) { h.audio.playTake(j < 2 ? gather : draw, { rate: .8 + .16 * j, gain: .8 + .2 * j }); this.kick(1.4 + .5 * j, .12, 900 + j); } }
    if (prev < SUMMON && t >= SUMMON) { h.release(c); h.audio.preDuck(.65, "ult"); }
    if (prev < 5.4 && t >= 5.4) h.audio.playTake(chime);
    // r23: a heavy whoosh as the great sword starts its plunge (xa153b: 0.43 s before the first beat),
    // then three stake beats 67 ms apart, each with a small kick.
    if (prev < HIT - .43 && t >= HIT - .43) {
      h.audio.playTake(fly, { rate: .62, gain: 2.6, send: .2 });
      h.audio.playTake(draw, { rate: .7, gain: .7 });
    }
    if (!STAR) for (let j = 0; j < BEATS.length; j++) if (prev < BEATS[j]! && t >= BEATS[j]!) {
      this.kick(1.4 + .2 * j, .1, 900 + j);
      h.audio.playTake(hits[(j + 2) % 3]!, { group: "impact", rate: .82 + .06 * j, gain: 1.5, pan: 0, send: .1 });
    }
    for (let i = 0; i < this.total; i++) {
      const b = this.swords[i]!;
      if (prev < b.birth && t >= b.birth) this.born++;
      if (i % 4 === 0 && !b.big && prev < b.birth + .25 && t >= b.birth + .25)
        h.audio.playTake(fly, { pan: b.land.x / 18, rate: .94 + .12 * rand(47 + i), gain: b.birth >= 3.49 ? .4 : 1 });
      if (prev < b.contact && t >= b.contact) this.hit(b);
    }
  }

  private hit(b: Blade) {
    const { h, ids, d } = this, { land: p, big, id } = b, f = h.targets;
    this.planted++;
    for (let j = 0; j < 2; j++) this.wind.kill(id * 2 + j);
    const n = f.inCircle(p.x, p.z, big ? 11 : 2, ids);
    for (let j = 0; j < n; j++) {
      const i = ids[j]!;
      d.set(f.x(i) - p.x, 0, f.z(i) - p.z).normalize();
      const tier = f.tier(i);
      // r22: small strikes shove foes within 2 m 1.6× harder than r21.
      const kicked = (big ? 2.05 : 1.6 * (this.tune.kick + .32 * rand(i + id))) * (tier >= 2 ? 2 : 1);
      // One damage pulse per overlapping shower. Still shove on every contact.
      const damage = big || b.contact - this.lastDamage[i]! >= .9;
      if (damage) this.lastDamage[i] = b.contact;
      // r23: the great blow tints foes dark ink (xa153b 0x363637) so they read against the pale dust.
      const killed = damage && f.hit(i, d.x, d.z, big ? 1 : .32, big ? 0x363637 : 0x414557, big ? .09 : .045);
      // Launch after damage so the herd's ground slide cannot override the flight.
      if (big && !this.reduced && tier < 2) { h.launch(i, d.x, d.z); this.launched++; }
      else h.knock(i, d.x, d.z, this.reduced ? .45 : kicked);
      if (killed) f.dieOver(i, big ? .74 + .18 * rand(i) : .34);
      if (!big) this.strikes++;
    }
    if (big) {
      // r23: host jolt + 110 ms world hit-stop; the skill's own camera kick carries the measured peak.
      this.bigFoes = n;
      h.shake(14, .46, 110);
      this.kick(17, .42, 77);
      this.shakes.push({ t: b.contact, at: this.clock + this.paused, id, tier: 3, px: 17, seconds: .42, stop: 110 });
      h.light(this.p.copy(p).setY(1.4), this.reduced ? 5 : 11);
      h.audio.playTake(burst, { group: "big", send: .24 });
      h.audio.playTake(gong, { group: "big", send: .32 });
    } else {
      // r21 tiers: 2.5–3.5 px, 4.5 px, 6 px + 35 ms hold. jolt() raises, never adds, so a shower stays under 8 px.
      // r22: the r21 amplitudes measured on screen at only 0.45–0.68 of the asked px; ask 1.7× so the
      // measured offset lands on the r21 values (3 / 4.5 / 6 px).
      // r23 (xa153b tiers): the skill's own kicks, measured on screen: about 1.5 / 3 / 6 px, so the
      // great sword's 17 px reads as a jump. Tier 2 also holds the world 35 ms.
      const px = b.tier === 2 ? 6 : b.tier === 1 ? 3 : 1.3 + .5 * rand(id + 415), seconds = b.tier === 2 ? .2 : b.tier === 1 ? .14 : .1;
      const stop = b.tier === 2 && !this.reduced ? 35 : 0;
      if (stop) h.shake(0, seconds, stop);
      // r23: the last rain strikes before the great sword kick softly, so the screen is still before it.
      this.kick(px * (b.contact > HIT - .66 ? .35 : 1), seconds, id);
      h.light(this.p.copy(p).setY(1), b.tier === 2 ? 5 : b.tier === 1 ? 2.5 : 1.2);
      this.shakes.push({ t: b.contact, at: this.clock + this.paused, id, tier: b.tier, px, seconds, stop });
      h.audio.playTake(hits[id % 3]!, { group: "impact", rate: .94 + .12 * rand(id + 108), gain: b.birth >= 3.49 ? .52 : 1, pan: p.x / 17, send: .06 });
    }
  }

  private readonly tiltCamera = false;
  /** r23: foes inside 11 m when the great sword landed (review probe). */
  bigFoes = 0;
  /** r23: the skill's own kicks as pitch/yaw jolts: full strength on the first frame, damped 14 Hz, (1-u)^2. */
  private shakeCamera(cam: THREE.Camera) {
    if (!this.active || !this.kicks.length) return;
    let pitch = 0, yaw = 0;
    const deg = (cam as THREE.PerspectiveCamera).fov / 1080;
    for (const k of this.kicks) {
      const age = this.clock - k.t;
      if (age < 0 || age >= k.seconds) continue;
      const env = (1 - age / k.seconds) ** 2, w = tau * age;
      // The first sample is a downward slam; later ones wander on two incommensurate rates.
      const y = Math.cos(w * 14 + .3 * rand(k.seed)), x = .62 * Math.sin(w * 11 + tau * rand(k.seed + 1));
      if (Math.abs(y * env * k.px) > Math.abs(pitch)) pitch = y * env * k.px;
      if (Math.abs(x * env * k.px) > Math.abs(yaw)) yaw = x * env * k.px;
    }
    if (pitch || yaw) {
      cam.rotateX(pitch * deg * Math.PI / 180);
      cam.rotateY(yaw * deg * Math.PI / 180);
    }
  }
  cameraLift(cam: THREE.Camera) {
    this.tilt(cam);
    this.shakeCamera(cam);
  }
  /** r24: weight of the low, looking-up hold. r27 (judges on r26: "a tilted poster wall"): a true look-up,
   * 100° of turn each way, so 0 → 1 over 0–0.95 s, held to 1.23 s, back by 2.18 s (first contact 2.2 s);
   * smoothstep peak 1.5 × 100° / 0.95 s ≈ 158°/s. */
  private liftU(t = this.clock) {
    if (!this.active || this.reduced || !this.tiltCamera || t >= 2.18) return 0;
    return smooth(t / .95) * fade(t, 1.23, .95);
  }
  /** r24 row 1: from the play pose, arc round C down to 10 m high and 62 m back, pitch up +18°, FOV → 52°.
   * Position (distance, elevation), orientation and FOV share one smoothstep, so the speed is 0 at both ends. */
  private tilt(cam: THREE.Camera) {
    const pc = cam as THREE.PerspectiveCamera, u = this.liftU(), k = this.tune;
    if (!u) {
      if (this.fov0) { pc.fov = this.fov0; pc.updateProjectionMatrix(); this.fov0 = 0; }
      return;
    }
    if (!this.fov0) this.fov0 = pc.fov;
    const c = this.centre, v = this.d.subVectors(cam.position, c);
    const d0 = Math.hypot(v.x, v.z), r0 = Math.hypot(d0, v.y), e0 = Math.atan2(v.y, d0), y0 = Math.atan2(v.x, v.z);
    const r1 = Math.hypot(k.holdBack, k.holdHigh), e1 = Math.atan2(k.holdHigh, k.holdBack);
    const r = r0 + (r1 - r0) * u, e = e0 + (e1 - e0) * u, yaw = y0 * (1 - u);
    cam.position.set(c.x + r * Math.cos(e) * Math.sin(yaw), r * Math.sin(e), c.z + r * Math.cos(e) * Math.cos(yaw));
    this.spin.setFromEuler(new THREE.Euler(k.holdPitch * Math.PI / 180, 0, 0, "YXZ"));
    cam.quaternion.slerp(this.spin, u);
    pc.fov = this.fov0 + (k.holdFov - this.fov0) * u;
    pc.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  private readonly coreTint = [0, 0, 1];
  private readonly traceTint = [0, 0, 0];
  private readonly skyTint = [0, 0, 0];
  private readonly rimTint = [0, 0, 0];
  private disc(t: number, gain: number) {
    const { cards: s, h, hand, p, sky, centre: c, q, skyQ, tune: k } = this, cam = h.camera;
    const rise = smooth((t - .14) / .57), pull = smooth((t - 3.6) / .7), shrink = smooth((t - 6.12) / 1.56);
    const scale = (.72 + .28 * rise) * (1 - .18 * shrink);
    const a = rise * (1 - shrink) * gain;
    const turn = .32 * t * k.speed;
    // r24: the overhead ceiling (rows 5, 6, 7a, 7b): horizontal discs above C, seen from below in the hold.
    // r26: the main dome sags 20 m to its rim, near arms at 36 m turn 3× faster, far arms at 74 m turn back,
    // a halo skirt runs the arms down to the horizon (parallax between the four heights in the camera move).
    const open = smooth((t - .3) / .7), view = this.liftU(t);
    const ceilA = open * (1 - shrink) * gain;
    // Vortex light reaching down: during the hold and 0.7 s after it.
    const beam = smooth((t - .45) / .45) * fade(t, 2.05, .8) * (1 - shrink) * gain;
    this.skyLayers(t, gain, view, shrink);
    // Light shafts (row 8): 4 near-vertical shafts from the throat, 6 m wide on top, 17 m at the ground.
    // r26: 5 more fan out from the throat lip to the cloud sea 40–64 m out, lighting the cloud tops (row 8b).
    for (let band = 0; band < 2; band++) {
      const outer = band === 1, sh = outer ? this.shaftsOut : this.shafts;
      const pos = sh.pos, n = sh.seg, count = outer ? 5 : 4;
      sh.mesh.visible = a > .002;
      sh.uniforms.uTime.value = t + (outer ? 7 : 0);
      // Outer shafts only while the camera is low; from the play camera they would cross the field.
      // r27: from below the inner shafts all converge on the core; thin them there so they do not burn it white.
      sh.uniforms.uAlpha.value = outer ? 1.05 * beam * smooth((view - .2) / .4) : a * .9 * (1 + .2 * beam) * (1 - .55 * view);
      if (outer) sh.mesh.visible &&= view > .2;
      let v = 0;
      for (let i = 0; i < count; i++) {
        const ang = outer ? 1.256 * i + .9 + .03 * t : 1.9 * i + .4 + .05 * t, rTop = outer ? 9 : 2.5;
        const top = this.temp.set(c.x + rTop * Math.cos(ang), k.ceilH + (outer ? 8 : 4), c.z + rTop * Math.sin(ang));
        // Inner foot 6–7 m out from C (≤ 8° off vertical); outer feet on the cloud tops (y 3.4 m).
        const out = outer ? 40 + 24 * rand(i + 71) : 6 + i % 2, footY = outer ? 3.4 : 0;
        const fx = c.x + out * Math.cos(ang), fz = c.z + (outer ? 0 : 2.25) + out * Math.sin(ang);
        if (outer) s.light.ground(p.set(fx, footY + .1, fz), 30, .5 * beam * smooth((view - .2) / .4), 0, ang + .1 * t, shaftFoot);
        for (let cross = 0; cross < 2; cross++) {
          const yaw = ang * .7 + .11 * t * (i % 2 ? 1 : -1) + cross * Math.PI / 2, ax = Math.cos(yaw), az = Math.sin(yaw);
          for (let j = 0; j <= n; j++) {
            const f = j / n, w = .5 * (outer ? 7 + 21 * f : 6 + 11 * f);
            const x = top.x + (fx - top.x) * f, y = top.y + (footY - top.y) * f, z = top.z + (fz - top.z) * f;
            pos.setXYZ(v++, x - ax * w, y, z - az * w);
            pos.setXYZ(v++, x + ax * w, y, z + az * w);
          }
        }
      }
      pos.needsUpdate = true;
    }
    // r26 (row 8c): a soft bluish pool on the arena while the vortex light comes down.
    s.light.ground(p.copy(c).setY(.16), 62, .34 * beam, 0, .1 * t, outerPool);
    s.light.ground(p.copy(c).setY(.17), 30, .22 * beam, 0, -.13 * t, innerPool);
    // Cloud horizon band (row 9a): only while the camera is low.
    this.seaLow.mesh.position.set(c.x, 0, c.z);
    this.seaLow.mesh.visible = view > .01;
    this.seaLow.uniforms.uTime.value = t;
    this.seaLow.uniforms.uAlpha.value = smooth((view - .05) / .45) * gain * .9;
    // r26 cloud sea (row 9b): round and below the arena for the whole skill, lit by the vortex.
    // gx6=star: the clouds go down with the court and catch the blow.
    const dusk = this.star ? this.star.dusk(this.clock - HIT) : 1, sky0 = this.skyTint;
    for (let i = 0; i < 3; i++) sky0[i] = frost[i]! * dusk;
    for (const L of this.sea) {
      const u = L.uniforms;
      L.mesh.visible = a > .002 || view > .01;
      u.uTime!.value = t; u.uAlpha!.value = Math.max(smooth((t - .02) / .45), view) * (1 - shrink) * gain;
      u.uPool!.value = .2 * a + .6 * beam; u.uDusk!.value = dusk; (u.uC!.value as THREE.Vector3).copy(c);
    }
    const rim = smooth((t - 4.52) / .33) * fade(t, 5.08, .84);
    const tint = rim > 0 && !STAR ? this.rimTint : sky0;
    if (tint !== sky0) {
      tint[0] = frost[0] + .41 * rim; tint[1] = frost[1] + .38 * rim; tint[2] = frost[2] + .31 * rim;
    }
    for (let i = 0; i < 9; i++) {
      const side = i < 3 || i === 7 ? -1 : 1, near = i > 6 ? 3 : i % 3;
      p.set(side * (19 + Math.sin(i + t * .7)), 2.6 + .5 * near, -15 + near * 7);
      if (i === 6) p.set(0, 2.25, -16.6);
      const f = (t * s.sea.meta.fps + 11 * i) % s.sea.meta.frames;
      s.sea.billboard(cam, p, i === 6 ? 63 : 23, (1 - smooth((view - .45) / .4)) * a * k.cloud * (i === 6 ? .87 - .42 * smooth((t-1.55)/.6) * fade(t,4.45,.39) : .77), f, 0, tint, side < 0);
      for (let j = 0; j < 6; j++) {
        const key = 37 * i + j, r = rand(key);
        this.temp.copy(p);
        this.temp.x += (r - .5) * (i === 6 ? 30 : 8);
        this.temp.y += 2 * rand(key + 7) - 1.4;
        this.temp.z += 3 * Math.cos(key + t * .55);
        s.bank.billboard(cam, this.temp, 5 + 4 * rand(key + 22), (1 - smooth((view - .45) / .4)) * a * (i === 6 ? .32 : .48) * k.cloud, 0, key + t * .13, sky0);
      }
    }
    // r28 row 9d: the r27 rim billboards are replaced by 3D cloud clumps, rocks and the ragged border (sky()).
    const { points, uniforms: u } = this.stars;
    // r24 row 7: the near star-dust layer 30–40 m up, 70 m round C, turning faster than the ceiling.
    points.position.set(c.x, 35, c.z);
    points.visible = a > .001;
    u.radius.value = 70 * scale;
    u.time.value = t;
    u.tilt.value = 0;
    u.light.value = a * k.stars * 1.4;
    u.flow.value = k.funnel * smooth((t - 1) / .7) * fade(t, 4.2, .7);
    u.height.value = 29;
    s.light.ground(p.copy(c).setY(.14), 42, k.wash * a, 0, -turn, frost);
    // 50 slow sparkles (0.6–1.2 s) in the star-dust layer, under the ceiling.
    for (let i = 0; i < 50; i++) {
      const r = (6 + 62 * Math.sqrt(rand(i + 15))) * scale, angle = i * 2.4 + .25 * t;
      p.set(c.x + Math.cos(angle) * r, 31 + 9 * rand(i), c.z + Math.sin(angle) * r);
      const period = .6 + .6 * rand(i + 3);
      s.glint.billboard(cam, p, (1.4 + 3 * rand(i)) * (.5 + .5 * view), a * Math.sin(Math.PI * ((t / period + rand(i + 9)) % 1)) ** 4);
    }
    // The throat (row 7a): a bright opening lifted 7 m at the core of the ceiling.
    this.temp.copy(sky).y += 14;
    // r27: in the look-up the throat is 50 m away and right in frame: smaller, dimmer halos and one small hot point.
    for (let i = 0; i < 3; i++)
      s.light.billboard(cam, this.temp, (14 + 7 * i + 4 * pull) * scale * (1 - .45 * view), .65 * k.halo * a * (1.3 - .35 * i) * (.25 + .2 * view), 0, i * 1.7 + t * .2, frost);
    s.glint.billboard(cam, this.temp, (9 + 3 * pull) * scale * (1 - .6 * view), a * .8 * (.3 + .35 * view));
    // Row 12: the ripple lies flat on the underside of the ceiling, 30 m out from the throat.
    if (t > 1 && t < 1.43) s.shock.plane(this.temp.copy(sky).setY(sky.y - .5), this.ceilQ, 60 * smooth((t - 1) / .43), .65 * (1 - smooth((t - 1) / .43)) * gain, 0, blue);
    if (t > 1.5) return;
    const charge = smooth(t / .35) * (1 - smooth((t - 1) / .47)) * gain;
    s.sigil.ground(p.copy(this.hero).setY(.14), 5, .25 * charge, 0, t * .8, blue);
    for (let i = 0; i < 24; i++) {
      const u = (t * 1.2 + i * .618) % 1;
      p.set(Math.cos(i + u * 3), u - .45, Math.sin(i + u * 3)).multiplyScalar(1.8 * (1 - u)).add(hand);
      s.spark.billboard(cam, p, .29, Math.sin(Math.PI * u) * charge);
    }
    const dir = this.d.subVectors(sky, hand), len = dir.length();
    dir.normalize();
    this.temp.crossVectors(dir, this.p.subVectors(cam.position, hand)).normalize();
    q.setFromRotationMatrix(this.mat.makeBasis(this.temp, dir, p.crossVectors(this.temp, dir)));
    // r27: the low look-up camera sees this column end-on as a hard thin line; it fades out with the hold.
    s.beam.plane(p.lerpVectors(hand, sky, .5), q, 2, .3 * rise * charge * (1 - this.liftU(t)), 0, blue, len * s.beam.aspect / 2);
    s.glint.billboard(cam, hand, 1.35, charge);
    if (t >= 1) {
      const u = sat((t - 1) / .15);
      s.core.billboard(cam, hand, 3, (1 - u) * gain, 0, 0, hot);
      s.glint.billboard(cam, p.lerpVectors(hand, sky, u), 2.5, Math.sin(u * Math.PI) * gain, 0, 0, hot);
    }
  }

  /** r28 sky (rows 5, 6, 7a, 7b, 9d, 9e): geometry and star points only. From frame 0 the dome, far stars and a 30 %
   * galaxy at 0.7 × radius are there (no dark void), reaching full by 1.0 s (ease-out). */
  private skyLayers(t: number, gain: number, view: number, shrink: number) {
    const S = this.sky28, c = this.centre, cam = this.h.camera as THREE.PerspectiveCamera;
    const e = 1 - (1 - sat(t)) ** 3, live = (1 - shrink) * gain;
    const intro = (.3 + .7 * e) * live, open = .7 + .3 * e;
    const proj = (globalThis.innerHeight || 1080) * (globalThis.devicePixelRatio || 1) / (2 * Math.tan(cam.fov * Math.PI / 360));
    S.dome.dome.position.set(c.x, 0, c.z); S.dome.stars.position.set(c.x, 0, c.z);
    S.dome.uniforms.uAlpha.value = live; S.dome.uniforms.uGlow.value = .3 + .7 * view;
    S.dome.su.uGain.value = (.4 + .6 * e) * live; S.dome.su.uTime.value = t;
    S.dome.dome.visible = S.dome.stars.visible = live > .002;
    const layer = (L: ReturnType<typeof starLayer>, H: number, sag: number, lift: number, spin: number, a: number) => {
      const u = L.uniforms;
      L.points.position.set(c.x, 0, c.z);
      u.uTime.value = t; u.uH.value = H; u.uSag.value = sag; u.uLift.value = lift; u.uSpin.value = spin;
      u.uOpen.value = open; u.uProj.value = proj; u.uGain.value = a; u.uCoreDim.value = view;
      L.points.visible = a > .002;
    };
    const k = this.tune;
    layer(S.main, k.ceilH, 20, 12, 1, intro);
    // The near layer (38–44 m) lies under the play camera (43.8 m): only while the camera is low.
    layer(S.near, 41, 3, 0, 1.35, intro * smooth((view - .25) / .45));
    layer(S.far, 74, 34, 0, .6, intro);
    const nebA = (.25 + .75 * e) * live;
    const shells: [number, number, number][] = [[63, 170, 1], [55, 150, 1], [51, 140, 1]];
    S.neb.forEach((L, i) => {
      const u = L.uniforms, [H, R] = shells[i]!;
      L.mesh.position.set(c.x, 0, c.z);
      u.uTime.value = t; u.uH.value = H; u.uR.value = R; u.uSag.value = 20; u.uLift.value = i === 1 ? 12 : 0;
      u.uOpen.value = open; u.uSeed.value = i; u.uAlpha.value = nebA; u.uDim.value = view;
      L.mesh.visible = nebA > .002;
    });
    const core = S.core;
    core.core.position.set(c.x, k.ceilH + 12, c.z);
    core.uniforms.uTime.value = t; core.uniforms.uAlpha.value = .7 * intro; core.uniforms.uDim.value = view;
    core.funnel.position.set(c.x, 0, c.z);
    core.fu.uTime.value = t; core.fu.uAlpha.value = intro; core.fu.uH.value = k.ceilH;
    core.core.visible = core.funnel.visible = intro > .002;
    // Rim (row 9d): rocks rise 6 m out of the cloud sea over 0–0.6 s and sink at the end; the border darkens.
    const R = S.rim, rise = smooth(t / .6) * (1 - smooth((t - 7.1) / .55)), drop = -6 * (1 - rise);
    for (const r of R.rest) {
      this.mat.copy(r.mat); this.mat.elements[13]! += drop;
      R.meshes[r.m]!.setMatrixAt(r.i, this.mat);
    }
    for (const m of R.meshes) { m.instanceMatrix.needsUpdate = true; m.visible = rise > .001; }
    R.eu.uAlpha.value = smooth(t / .45) * live;
    R.edge.visible = R.eu.uAlpha.value > .002;
    R.pu.uAlpha.value = smooth(t / .45) * live; R.pu.uTime.value = t; R.pu.uPool.value = .3 + .5 * view; R.pu.uDusk.value = this.star ? Math.max(.2, this.star.dusk(this.clock - HIT)) : 1;
    R.puffs.visible = R.pu.uAlpha.value > .002;
  }

  private blade(b: Blade, t: number, gain: number) {
    const { cards: s, h, p, tune: k, q } = this;
    const { start, tip, land, up, birth, contact, id, length, phase, big } = b;
    const age = t - birth, hit = t - contact, melt = sat((t - b.melt) / (big ? .6 : MELT));
    // Discharged blades still show their two-frame drive into the ground.
    if (big && STAR) return;
    if (age < 0 || melt >= 1 || (!big && !b.anchored && hit > .034)) return;
    const cam = h.camera, size = big ? 2.35 : .76 + .095 * length;
    const drawTime = big ? .055 : .05;
    // r22 force: (drift out of the vortex) → hang still at the gate, glint flaring, pulled back →
    // plunge u^3 (great sword u^3.2): contact speed = 3× (3.2×) the plunge mean, last 35 % in ≤ 4 frames.
    const plungeAt = b.pause + drawTime, flight = contact - birth - plungeAt, u = sat((age - plungeAt) / flight);
    // r23: the great sword accelerates steadily (u^2: contact speed 2x the mean, half the time covers 25 %).
    const hangAt = plungeAt - b.hang, D = b.drift, exp = big ? 2 : 3.2;
    const du = sat(age / Math.max(.001, hangAt)), uE = u ** exp;
    const progress = age < plungeAt ? D * (1 - (1 - du) ** 2) : D + (1 - D) * uE;
    const path = start.distanceTo(land);
    const speedMps = path * (age < plungeAt ? (age < hangAt ? 2 * D * (1 - du) / Math.max(.001, hangAt) : 0)
      : (1 - D) * exp * u ** (exp - 1) / flight);
    const hangU = smooth((age - hangAt) / Math.max(.01, b.hang));
    const pullM = big ? 0 : .3 + .2 * rand(id * 3 + 7);
    const pull = pullM * hangU * (1 - uE);
    const sink = 1 - (1 - sat(hit / .033)) ** 2;
    tip.lerpVectors(start, land, progress).addScaledVector(up, pull - b.depth * sink / up.y);
    const reveal = sat(age / .10), exposed = Math.min(reveal, 1 - melt);
    const flareAge = age - plungeAt + .02;
    const hold = plungeAt;
    // r29b: no spawn glint, gate ring or flare once the camera is back at play (only in the look-up, from the vortex).
    const spawnFx = this.liftU(t) >= .5;
    if (spawnFx && age < hold + .07) {
      // r22: the glint rides the tip and flares through the hang, then snaps off as the blade leaves.
      const charge = hangU;
      p.copy(tip).addScaledVector(this.d.subVectors(cam.position, tip).normalize(), 1.2);
      s.glint.billboard(cam, p, k.birthSize * (big ? 2.1 : 1) * (1 + .8 * charge),
        .51 * gain * smooth(age / .01) * (.75 + (big ? 1.5 : 1.1) * charge) * fade(age, hold, .05), 0, phase + 2 * charge, frost);
      if (big) s.core.billboard(cam, p, 4.2 * (.6 + .6 * charge), .62 * gain * charge * fade(age, hold, .07), 0, 0, hot);
    }
    // r22: the gate rings read as pale glass domes in the hang; keep them small and faint, none for the great sword.
    if (spawnFx && age < .125 && !big) s.shock.plane(b.start, b.lift > 0 ? this.ceilQ : this.skyQ, .6 + 1.6 * smooth(age / .125), gain * .22 * fade(age, 0, .125), 0, blue);
    if (spawnFx && flareAge >= 0 && flareAge < .26) {
      const start = this.temp.lerpVectors(b.start, land, D).addScaledVector(up, pullM), age = flareAge;
      const pulse = 1 - smooth(age / .095);
      p.copy(start).addScaledVector(this.d.subVectors(cam.position, start).normalize(), 2.4);
      s.glint.billboard(cam, p, k.birthSize * (big ? 2.1 : 1), pulse * gain * k.birth * k.gate, 0, phase, hot);
      if (!big) s.shock.plane(start, this.skyQ, (.6 + 1.7 * smooth(age / .2)) * size, (1 - smooth(age / .2)) * .25 * gain, 0, frost);
      for (let j = 0; j < 4; j++) {
        const f = age / .26, angle = phase + j * 2.4;
        p.copy(start).addScaledVector(b.side, Math.cos(angle) * f * 1.25).addScaledVector(b.normal, Math.sin(angle) * f);
        p.y -= f * f * 1.42;
        s.spark.billboard(cam, p, .53 * size, gain * Math.sin(Math.PI * f), 0, 0, j ? frost : hot);
      }
    }
    const stake = big ? .94 : k.planted * (.78 + .21 * Math.cos(phase + 3 * t));
    const still = smooth(hit / .085);
    const resting = big ? 1 : 1 - still * (1 - k.repose + k.fadeSteel * melt);
    const level = k.body * b.gain * (big ? k.big * (1 + 1.05 * fade(hit, .52, .67)) : 1 + .37 * (1 - still)) * (1 + (stake - 1) * smooth(hit / .34)
      + k.dying * Math.sin(Math.PI * melt)) * gain;
    // Scale by distance travelled from the visible source, independent of landing depth.
    const grow = smooth(progress * (big ? 1.08 : 1.36));
    // r22: small blades end 1.3× their base size; the great sword swells 12 % toward camera in its last frames.
    const display = b.display = big ? length * (k.highScale + (1 - k.highScale) * grow) * (1 + .12 * smooth((progress - .72) / .28))
      : length * (k.highScale + (1.3 - k.highScale) * grow) * (b.lift > 0 ? 1 + 2.2 * sat(1 - progress / b.lift) : 1);
    const batch = big ? this.master : this.batches[b.model]!, slot = batch.mesh.count++;
    p.copy(tip).addScaledVector(up, .5 * display);
    this.scale.set(display * b.width, display, display * b.width);
    q.copy(b.q).multiply(this.spin.setFromAxisAngle(Y, (u - 1) * b.spinRate * k.spin));
    // A small damped recoil about the ground entry once the blade is home (±2.5°, 0.15 s).
    const recoil = hit - .033;
    if (recoil > 0 && recoil < .15) {
      const swing = (big ? 1.5 : 2.5) * Math.PI / 180 * Math.sin(tau * recoil / .075) * (1 - recoil / .15) ** 2;
      this.wobble.setFromAxisAngle(b.normal, swing * (rand(id + 77) < .5 ? -1 : 1));
      p.sub(land).applyQuaternion(this.wobble).add(land);
      q.premultiply(this.wobble);
    }
    batch.mesh.setMatrixAt(slot, this.mat.compose(p, q, this.scale));
    batch.state.setXYZW(slot, 1.07 * exposed, level, exposed < 1 ? (big ? 1.5 : .44) * gain : 0, resting);
    // r22: a 2–3 frame afterimage only in the last fast part of the plunge (r23: the great sword too, 3 ghosts).
    if (hit < 0 && u > (big ? .45 : .62)) for (let g = 1; g <= (big ? 3 : 2); g++) {
      const ug = u - g / 60 / flight;
      if (ug <= 0 || batch.mesh.count >= batch.mesh.instanceMatrix.count) break;
      const e = ug ** exp;
      this.d.lerpVectors(start, land, D + (1 - D) * e).addScaledVector(up, pullM * (1 - e) + .5 * display);
      const ghost = batch.mesh.count++;
      batch.mesh.setMatrixAt(ghost, this.mat.compose(this.d, q, this.scale));
      batch.state.setXYZW(ghost, 1.07 * exposed, level, 0, -(g === 1 ? .34 : .17) * (big ? 1.4 : 1) * gain * smooth((u - (big ? .45 : .62)) / .14));
    }
    // r23: the great sword drags a long silver streak behind its hilt, its length set by speed (xa153b reads the
    // fall from a long streak; here about 0.16 s of travel, capped by the path flown).
    if (big && hit < 0 && u > 0) {
      const flown = path * (progress - D), len = Math.min(flown, speedMps * .16);
      if (len > .5) {
        q.setFromRotationMatrix(this.mat.makeBasis(b.side, up, b.normal));
        p.copy(tip).addScaledVector(up, display * .55 + len * .5);
        s.beam.plane(p, q, 2.6, .85 * gain * smooth(u / .25), 0, frost, len * s.beam.aspect / 2.6);
        p.copy(tip).addScaledVector(up, display * .4 + len * .35);
        s.beam.plane(p, q, 1.1, .9 * gain * smooth(u / .25), 0, hot, len * .7 * s.beam.aspect / 1.1);
      }
    }
    const visible = display * exposed, sheen = level * resting;
    q.setFromRotationMatrix(this.mat.makeBasis(b.side, up, b.normal));
    p.copy(tip).addScaledVector(up, visible * .79);
    const shiver = .5 + .5 * Math.cos(phase + t * 6.4);
    s.glint.billboard(cam, p, (big ? 2.3 : 1.33), sat(sheen) * exposed * k.guard * (.47 + .52 * shiver));
    // A travelling reflection catches a few hilts at a time after the wave.
    if (hit > .15 && !big) {
      const sweep = (.5 + .5 * Math.cos(phase + hit * 3.5)) ** 9;
      s.glint.billboard(cam, p, 1.64, gain * exposed * sweep * k.lateGlow * smooth((hit - .15) / .26), 0, 0, white);
    }
    if (hit < 0) {
      const glow = big ? smooth((hit + .4) / .4) : smooth((hit + .16) / .16);
      // Stagger the forks, with a shared leading point for each pair.
      const sa = exposed * gain * smooth(u / .16);
      if (sa > .05) for (let j = 0; j < 2; j++) {
        const sign = j ? -1 : 1, seed = rand(id * 13 + j);
        const lead = (1.03 - 1.21 * j + .38 * Math.sin(phase + t * 9)) * size;
        const gap = (.26 + .22 * seed + .073 * Math.cos(phase + t * 11)) * size;
        for (let fork = 0; fork < 2; fork++) {
          // r22: the silver cut is strictly proportional to the instantaneous speed (about 1.6 frames of travel).
          const span = (fork ? .36 : 1) * speedMps * .026 * (.9 + .25 * seed) * size;
          if (span < .08) continue;
          const width = (fork ? .86 : 1.16) * size;
          p.copy(tip).addScaledVector(up, span * .5 - lead).addScaledVector(b.side, sign * gap);
          this.traceTint[0] = sign * (fork ? .42 : -.43);
          s.trace.plane(p, q, width, sa * k.cut * (fork ? .94 : 1) * (j ? .58 : 1),
            0, this.traceTint, span / width);
        }
      }
      // r22: the pale compression dome is gone; the tip itself flares hotter into the ground.
      s.glint.billboard(cam, tip, (.84 + .5 * glow) * size, (big ? .12 + .3 * glow : .19 + .45 * glow) * exposed * gain, 0, 0, hot);
      if (sa > .05) for (let j = 0; j < 2; j++) {
        const r = id * 2 + j, h = rand(id * 5.3), th = t * (8 + 2 * h) + Math.PI * j + h * tau;
        const radius = .08 * (.85 + .3 * rand(r * 2.1));
        p.copy(tip).addScaledVector(up, visible).addScaledVector(b.side, radius * Math.cos(th))
          .addScaledVector(b.normal, radius * Math.sin(th));
        if (!this.wind.isOn(r)) {
          this.wind.start(r, p.x, p.y, p.z, .2 + .06 * rand(r), .46, .48, .5, .45, .25);
          this.wind.setRim(r, .56, .59, .62);
        }
        this.wind.push(r, p.x, p.y, p.z);
        this.wind.setAlpha(r, .12 * sa);
      }
      if (hit >= -.15) for (let j = 0; j < 7; j++) {
        const f = 1 + hit / .15, a = phase + 2.4 * j + f * 2, r = (1.12 - .94 * f) * size;
        p.copy(tip).addScaledVector(up, -(.18 + .48 * rand(j + id)) * (1 - f))
          .addScaledVector(b.side, r * Math.cos(a)).addScaledVector(b.normal, r * Math.sin(a));
        (j % 2 ? s.star5 : s.star6).billboard(cam, p, size * .53, Math.sin(Math.PI * f) * gain, 0, a, white);
      }
    }
    if (melt > 0) {
      const count = big ? 42 : 13;
      for (let j = 0; j < count; j++) {
        const offset = j / count;
        const f = sat((melt - offset * .66) * 3);
        p.copy(tip).addScaledVector(up, display * (1 - offset)).addScaledVector(b.side, size * .68 * f * Math.cos(phase + j));
        p.y += f * (.8 + rand(id + j));
        s.spark.billboard(cam, p, .52 * size, Math.sin(Math.PI * f) * gain * k.after, 0, 0, hot);
      }
    }
  }

  // xa153b: reveal the painted branches in place, then cool their rims.
  // r25: the xa150 white-platinum seam glows over the same reveal: white-hot on contact, settling to a soft glow.
  private fracture(pool: StarInst, origin: THREE.Vector3, size: number, angle: number, age: number, alpha: number,
    seam?: StarInst, light = 0, taper = .5) {
    this.vals[0] = .55 * smooth(age / .34);
    this.vals[1] = .016 + .98 * fade(age, .24, 1.84);
    this.vals[2] = 0;
    // r26: the dark split only under the hot seam, gone with it (no dark star smudges left behind).
    if (alpha > .003) pool.ground(this.p.copy(origin).setY(.19), size, alpha * fade(age, .25, .7), 0, angle, this.vals);
    if (!seam || light <= .003) return;
    // Heat: 1.6 white-hot on contact, 1.0 by 0.2 s, a pale-blue glow 0.4 by 1 s, then the caller fades it.
    this.vals[1] = .4 + 1.2 * fade(age, .06, .95);
    this.vals[2] = taper;
    seam.ground(this.p.copy(origin).setY(.2), size, light, 0, angle, this.vals);
  }

  private landing(b: Blade, age: number, gain: number) {
    const { cards: s, h, p, tune: k, q } = this;
    const { land, phase, id } = b;
    const scale = b.tier === 2 ? 1.58 : .84 + .095 * b.tier + .22 * rand(113 + 31 * id), a = gain * k.strike * (b.tier === 2 ? 1.35 : 1) * (b.birth >= 3.49 ? .78 : 1);
    const pulse = fade(age, 0, 4 / 60), cool = fade(b.contact + age, 5.35, 2.38) * gain;
    this.rocks.fracture(b, age, fade(age, .52, .29), this.hero, k.chips);
    s.scorch.ground(p.copy(land).setY(.04), 3.2 * scale, .28 * cool, 0, phase, soil);
    // r25 cracks (xa150 landings): one small white-platinum star, 1.15–1.9 m across (tier 2 up to 2.4 m), on its own
    // clock: reveal on contact, white-hot, cool to a soft glow, gone 2.6 s later. Card width = visible size / the
    // painted share of the card (a 0.74, b 0.71, e 0.50, measured on the xm129 files).
    const variant = rand(land.x * 1.7 + land.z * 2.9), link = this.links[id]!, life = fade(age, 1.3, 1.3) * gain;
    if (life > 0) {
      const dark = variant < .34 ? s.faultE : variant < .67 ? s.faultB : s.scar;
      const seam = variant < .34 ? s.seamE : variant < .67 ? s.seamB : s.seamA;
      const share = variant < .34 ? .5 : variant < .67 ? .71 : .74;
      const across = (1.15 + .75 * rand(id * 5.3 + 1)) * (b.tier === 2 ? 1.25 : 1) * (.82 + .18 * smooth(age / .18));
      this.fracture(dark, land, across / share, phase, age * 1.65, .35 * k.crack * life,
        seam, 1.35 * (.55 + .45 * smooth(age / .06)) * (1 - .35 * smooth((age - .25) / .8)) * life, .46);
      // r26 (judge: compact, no long scratches): the r25 F links between blows are gone.
      void link;
      // r26: a white-hot core glow at the contact (≤ the star's size), cooling to pale blue by 0.9 s.
      const coreHot = fade(age, .05, .5), coreCool = fade(age, .4, .8);
      if (coreCool > .003) {
        const tint = this.coreTint;
        tint[0] = .6 + .4 * coreHot; tint[1] = .72 + .28 * coreHot;
        s.light.ground(p.copy(land).setY(.21), across * (.28 + .12 * coreHot), (.45 + .55 * coreHot) * coreCool * life, 0, phase, tint);
      }
    }
    // r26: contact flare and lingering sparkles on the crack star (glint / star art, 0.2–1.1 s).
    if (age < 1.1) {
      const flare = fade(age, .02, .3);
      p.copy(land).setY(.4).addScaledVector(this.d.subVectors(h.camera.position, land).normalize(), 1.2);
      if (flare > .003) s.star6.billboard(h.camera, p, 3.2 * scale, .95 * gain * flare, 0, phase, hot);
      for (let j = 0; j < 4; j++) {
        const seed = 61 * id + 17 * j, r = .35 + .8 * rand(seed), ang = phase + j * 1.7;
        const tw = Math.sin(Math.PI * sat((age - .08 - .18 * rand(seed + 2)) / (.45 + .3 * rand(seed + 3)))) ** 2;
        if (tw <= .01) continue;
        p.set(land.x + r * Math.cos(ang), .3, land.z + r * Math.sin(ang));
        s.glint.billboard(h.camera, p, (.8 + .7 * rand(seed + 4)) * scale, .85 * gain * tw, 0, ang, j % 2 ? frost : hot);
      }
    }
    // r22 weight, all from the contact frame: thick pale dust puffs (xa153b smoke_01, grey-white).
    // r23: the dust rises from the second frame, so the contact flash reads first; a dark ink puff in the core,
    // pale white-blue puffs pushed to the rim.
    const rise = smooth((age - 2 / 60) / .12);
    if (age < 1.25 && rise > 0) for (let j = 0; j < 6; j++) {
      const h0 = rand(id * 7.1 + j * 3.3), angle = phase + j * 1.9 + .4 * h0, ink = j < 2;
      const d = this.awayFromHero(land, angle, (ink ? .2 + .5 * h0 : 1 + 1.5 * h0) * (.35 + .65 * smooth(age / .45)) * scale);
      p.set(land.x + d * Math.cos(angle), .3 + (ink ? .3 : .5 + 1.6 * h0) * smooth(age / .7) * scale, land.z + d * Math.sin(angle));
      s.smoke.billboard(h.camera, p, (ink ? 1.6 + .8 * h0 + smooth(age / .9) : 1.9 + 1.3 * h0 + 1.6 * smooth(age / .9)) * scale,
        gain * rise * (ink ? .8 : .7) * fade(age, .26, .7), 0, angle + age * .4, ink ? inkTint : dustTint);
    }
    if (age >= .6) return;
    // White ground flash disc, gone in 4 frames (≤ 0.9; only the core is hotter).
    s.light.ground(p.copy(land).setY(.07), 3.4 * scale, .9 * gain * fade(age, 0, 4 / 60), 0, phase, flashTint);
    // Rock debris burst (xa153b debris sheet), flung on the contact frame.
    for (let j = 0; j < 6 + id % 3; j++) {
      const h0 = rand(phase + j * 11), angle = phase + j * 2.4;
      const u = sat(age / (.36 + h0 * .22));
      const r = this.awayFromHero(land, angle, (.7 + 2.3 * h0) * scale) * u * (1.45 - .45 * u);
      const width = (.42 + .6 * h0) * scale;
      p.set(land.x + r * Math.cos(angle), .14 + u * (1-u) * (5 + 8*h0), land.z + r * Math.sin(angle));
      q.copy(h.camera.quaternion).multiply(this.spin.setFromAxisAngle(Z, angle + u * (3 + h0 * 5)));
      s.debris.plane(p, q, width, gain * fade(u, .72, .28), (id + j) % 8);
    }
    if (age > .49) return;
    p.copy(land).setY(.34);
    p.addScaledVector(this.d.subVectors(h.camera.position, p).normalize(), 2.3);
    // r23: a visible white contact flash on every strike, over the dust (xa153b beats: 4.5–6.5 m core, 2 frames hot).
    const hot2 = fade(age, 1.5 / 60, 3.5 / 60);
    s.flash.billboard(h.camera, p, (1.9 + .7 * smooth(age / .06)) * scale, (b.tier === 2 ? .95 : .75) * gain * hot2, 0, phase, hot);
    s.light.billboard(h.camera, p, 3.4 * scale, (b.tier === 2 ? .8 : .55) * gain * hot2, 0, phase, flashTint);
    s.glint.billboard(h.camera, p, k.flare * scale, k.glint * a * pulse, 0, phase, hot);
    for (let j = 0; j < 9 + id % 8; j++) {
      const seed = 179 * id + j * 13, angle = phase + j * 2.4;
      const u = age / (.26 + .23 * rand(seed));
      if (u >= 1) continue;
      const r = .44 + (1.58 + 1.16 * rand(seed + 1)) * (1 - (1 - u) ** 2);
      p.set(Math.cos(angle) * r, .18 + u * (1 - u) * (2 + 4 * rand(seed + 2)), Math.sin(angle) * r).add(land);
      q.copy(h.camera.quaternion).multiply(this.spin.setFromAxisAngle(Z, angle));
      s.spark.plane(p, q, .94 * scale, (1 - u * u) * a * k.sparks, 0, j % 4 ? frost : hot, .67);
      if (!(j % 5)) s.glint.billboard(h.camera, p, 1.64 * scale, (1 - u) * a * .95);
    }
  }

  /** r22: shorten a throw from `land` along `angle` so it stops 2.5 m short of the hero. */
  private awayFromHero(land: THREE.Vector3, angle: number, r: number) {
    const x = this.hero.x - land.x, z = this.hero.z - land.z, along = x * Math.cos(angle) + z * Math.sin(angle);
    if (along <= 0) return r;
    const side = Math.abs(x * Math.sin(angle) - z * Math.cos(angle));
    if (side >= 2.5) return r;
    return Math.max(0, Math.min(r, along - Math.sqrt(6.25 - side * side)));
  }

  private impact(b: Blade, t: number, gain: number) {
    const { cards: s, h, p, tune: k } = this;
    const { big, land, phase, id } = b, age = t - b.contact;
    if (age < 0) return;
    if (!big) return this.landing(b, age, gain);
    const cam = h.camera, a = gain * k.final;
    const cooling = 1 - smooth((age - 1.17) / (END - HIT - 1.18));
    // xa153b great network (28.5 m card ≈ 10.5 m radius): white-platinum seams over a thin dark split; cools from
    // 1.2 s and is gone 3.1 s after contact.
    // r26: limited to ~10 m radius with tapered ends (the 28.5 m card fades out from 4.8 m to 10.7 m), white-hot core.
    this.fracture(s.scar, land, 28.5, phase, age, .45 * cooling * gain, s.seamA, .85 * cooling * gain, .375);
    this.fracture(s.scar, land, 16, -phase, age, .4 * cooling * gain, s.seamA, .6 * cooling * gain, .45);
    this.rocks.update(age, 1 - smooth((age - .87) / .41), this.reduced);
    // r23 (xa153b recipe): the dust rises only from the second frame, so the flash reads first. Dark ink in the
    // contact core, pale white-blue dust rolling out on the rim, so white light sits next to dark.
    if (STAR) return;
    const rise = smooth((age - 2 / 60) / .15);
    if (age < 2.2 && rise > 0) {
      for (let j = 0; j < 12; j++) {
        const h0 = rand(j * 5.7 + 3), up = smooth(age / (.55 + .4 * h0));
        const angle = phase + j * 2.4, d = (.4 + 1.6 * h0) * (.5 + .5 * up);
        p.set(land.x + d * Math.cos(angle), .5 + (.6 + 2.6 * h0) * up, land.z + d * Math.sin(angle));
        s.smoke.billboard(cam, p, 3 + 2.2 * h0 + 2 * up, .85 * gain * rise * fade(age, .6, 1.5), 0, angle + age * .3, inkTint);
      }
      for (let j = 0; j < 16; j++) {
        const h0 = rand(j * 3.1 + 9), angle = phase + j * tau / 16 + .3 * h0;
        const r = this.awayFromHero(land, angle, (5 + 5.5 * h0) * (.45 + .55 * smooth(age / .6)));
        p.set(land.x + r * Math.cos(angle), .5 + .9 * h0 + .8 * smooth(age / .8), land.z + r * Math.sin(angle));
        s.smoke.billboard(cam, p, 3.6 + 2.4 * h0 + 1.6 * age, .78 * gain * rise * fade(age, .5, 1.6), 0, angle, dustTint);
      }
    }
    if (age < 1.3) for (let j = 0; j < 22; j++) {
      // Rubble ring: debris sheet flung outward on high arcs.
      const h0 = rand(j * 7.3 + 1), angle = phase + j * tau / 22 + .25 * h0;
      const u = sat(age / (.6 + .5 * h0)), r = this.awayFromHero(land, angle, 2 + 8 * h0) * (1 - (1 - u) ** 2);
      p.set(land.x + r * Math.cos(angle), .3 + u * (1 - u) * (6 + 12 * h0), land.z + r * Math.sin(angle));
      this.q.copy(cam.quaternion).multiply(this.spin.setFromAxisAngle(Z, angle + u * (4 + 6 * h0)));
      s.debris.plane(p, this.q, .7 + 1.1 * h0, gain * fade(u, .75, .25), j % 8);
    }
    if (age > 1.63) return;
    // Hot for 2–3 frames, half at 0.17 s, nearly gone by 0.3 s.
    const flash = age < 2.2 / 60 ? 1 : 1 - smooth((age - 2.2 / 60) / .15);
    p.copy(land).setY(.19);
    if (age < 1.02) {
      // Dark contact shadow under the white core.
      s.dustRing.ground(p, 6 + 12 * smooth(age / .4), .9 * gain * fade(age, .1, .7), 0, -phase, shadeRing);
      // r23: the 11 m shock ring is at full size on the contact frame (0.7), grows only 12 %; a second ring
      // grows from the inside (xa153b xm127 rings).
      const ring = 10.6 * (1 + .12 * smooth(age / .5)), inner = 1.8 + 8.9 * smooth((age - .05) / .6);
      s.shock.ground(p, ring * 1536 / 471, .66 * gain * fade(age, .09, .53), 0, phase, [1.1, 1.15, 1.22]);
      if (age > .05) s.shock.ground(p, inner * 1536 / 471, .55 * gain * fade(age, .2, .5), 0, -phase, [1.2, 1.3, 1.45]);
      s.dustRing.ground(p.copy(land).setY(.2), 10.8 * (1 + .18 * smooth(age / .6)) / .28, .32 * gain * rise * fade(age, .15, .6), 0, phase, [.9, .92, .96]);
    }
    // r23: the white core faces the camera, 9 → 12 m, HDR, drawn over the dust (order 13), with 4 rays of 10 m.
    p.copy(land).setY(1.1);
    p.addScaledVector(this.d.subVectors(cam.position, p).normalize(), 3);
    const grow = smooth(age / .12);
    s.flash.billboard(cam, p, 9 + 2.5 * grow, gain * (.9 * flash * flash + .12 * fade(age, .1, .3)), 0, phase, hot);
    s.flash.billboard(cam, p, 5, gain * flash * flash, 0, -phase, [5, 5, 5]);
    s.glint.billboard(cam, p, 6.5, 1.2 * a * flash, 0, phase, silver);
    if (age < .58) for (let j = 0; j < 4; j++) {
      this.q.copy(cam.quaternion).multiply(this.spin.setFromAxisAngle(Z, j * Math.PI / 4 + phase));
      s.rays.plane(p, this.q, 10 + j * .6, .72 * gain * fade(age, .13, .45), 0, white, .81);
    }
    // A soft screen-wide brightening for 2–3 frames (kept under 20 % of frame luma).
    const veil = age < 2.5 / 60 ? 1 : fade(age, 2.5 / 60, .16);
    if (veil > 0) {
      this.temp.subVectors(p, cam.position).normalize();
      s.veil.billboard(cam, this.temp.multiplyScalar(4).add(cam.position), 9, .1 * gain * veil, 0, phase, [1, 1, 1]);
    }
    s.spark.plane(p, cam.quaternion, 2.6, .36 * a * flash, 0, silver, .18);
    for (let j = 0; j < 90; j++) {
      const hash = 179 * id + j * 13, angle = phase + j * 2.4;
      const life = .43 + .53 * rand(hash);
      if (age >= life) continue;
      const u = age / life, start = 1.62 + 2.32 * rand(hash + 3);
      const radius = start + (11 - start) * (.31 + .69 * rand(hash + 1)) * (1 - (1 - u) ** 3);
      p.set(Math.cos(angle) * radius, .18 + age * (life - age) * 17, Math.sin(angle) * radius).add(land);
      s.spark.billboard(cam, p, .74 + .33 * rand(hash + 2), (1 - u * u) * a * k.sparks * .6, 0, 0, j % 3 ? hot : frost);
      if (j % 5 === 0) s.glint.billboard(cam, p, 1.78, (1 - u) * a * .84);
    }
  }

  /** r23: pressure beats before the great sword: a small flash and ring at the landing point. */
  private beats(t: number, gain: number) {
    const { cards: s, h, p } = this, big = this.swords[this.total - 1];
    if (!big?.big || STAR) return;
    for (let j = 0; j < BEATS.length; j++) {
      const age = t - BEATS[j]!;
      if (age < 0 || age > .3) continue;
      p.copy(big.land).setY(.2);
      // Small and short, so they lead up to the great flash instead of pre-empting it (xa153b beats: 80–130 px).
      s.shock.ground(p, (4.5 + 1.2 * j + 1.2 * smooth(age / .25)) * 1536 / 471, .22 * gain * fade(age, .03, .18), 0, j, [1.2, 1.25, 1.35]);
      p.setY(.6).addScaledVector(this.d.subVectors(h.camera.position, p).normalize(), 2);
      s.flash.billboard(h.camera, p, 2 + .4 * j, .4 * gain * fade(age, 1 / 60, .05), 0, j * 1.3, hot);
    }
    // Falling motes over the landing point while the great sword charges and falls.
    const span = t - SUMMON;
    if (span > 0 && span < .62) for (let j = 0; j < 14; j++) {
      const u = (span * 2.2 + j / 14) % 1, r = 1.2 + 2.6 * rand(j + 61), a = j * 2.4;
      p.set(big.land.x + r * Math.cos(a), 9 * (1 - u * u), big.land.z + r * Math.sin(a));
      s.spark.billboard(h.camera, p, .5, gain * Math.sin(Math.PI * u) * .8, 0, 0, j % 3 ? frost : hot);
    }
  }

  update(dt: number) {
    if (!this.active) return;
    // r22: during a hit-stop the skill's clock holds too (the herd holds through screen.hitStop).
    if (this.stopLeft > 0 && dt > 0) {
      const held = Math.min(this.stopLeft, dt);
      this.stopLeft -= held;
      this.paused += held;
      dt -= held;
    }
    const prev = this.clock, next = prev + dt, tick = Math.round(next * 60) / 60;
    const t = this.clock = Math.abs(next - tick) < 1e-8 ? tick : next;
    this.events(prev, t);
    if (this.hemi) this.hemi.intensity = this.baseLight + this.tune.fill * smooth((t - .3) / .74) * fade(old(t), 5.68, 1.25);
    if (this.hemi && this.star) this.hemi.intensity *= 1 - this.star.dark(t - HIT);
    if (t >= END) {
      this.star?.clear();
      this.hemi = undefined;
      this.active = this.group.visible = false;
      for (const pool of this.pools) { pool.begin(); pool.end(); pool.mesh.visible = false; }
      return;
    }
    const gain = this.reduced ? .62 : 1;
    for (const pool of this.pools) pool.begin();
    for (const batch of this.batches) batch.mesh.count = 0;
    this.rocks.beginRain();
    if (old(t) < 7.69) this.disc(old(t), gain);
    else this.stars.points.visible = false;
    for (let i = 0; i < this.total; i++) {
      const b = this.swords[i]!;
      this.blade(b, t, gain);
      this.impact(b, t, gain);
    }
    this.beats(t, gain);
    if (this.star) { const g = this.swords[this.total - 1]!; this.star.update(t - HIT, g.land, g.up); }
    this.rocks.endRain();
    this.wind.update(dt, this.h.camera);
    for (const batch of this.batches) {
      batch.mesh.visible = batch.mesh.count > 0;
      batch.state.needsUpdate = batch.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const pool of this.pools) { pool.end(); pool.mesh.visible = pool.count > 0; }
  }
}
