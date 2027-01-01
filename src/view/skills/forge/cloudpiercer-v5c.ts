import { gameModels, gameImages } from "../../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/cloudpiercer-v5c.ts sha256 647dbd249a91 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** v5c (Claude, 23/12/2026) · K2, lab only: the blow runs down the line, parts the court like water and leaves a wide hot rift.
 * Built on xa196b. The guard is the pivot throughout. Reuses the r8
 * rock solver, painted bed and dust fronts, and v4's swept trace mesh. */
import * as THREE from "three";
import type { FlyingSwordV3Host } from "./host";
import { StarInst } from "./star-ult-cards";

import { RefractPass, Sparks, Streak } from "./light-sword-kit";
import { Flares } from "./sword-guard-v17-kit";
import { fade as wane, pickedSwords, retone, SwordCharge, tone } from "./light-skill-kit";
import { Geysers } from "./sword-array-v5-burst";
import { Furrows } from "./sword-command-v6";
import { bladeEchoes, cleaveBody, edgeFraction, fitSword, Pearl, wall } from "./cloudpiercer-v5b-kit";

type Host = FlyingSwordV3Host & {
  dim(k: number): void;
  mountPass(pass: RefractPass): void;
  rise(): void;
  rubble(): void;
};

const QUIET = 54 / 60, SWING = 63 / 60, SLAM = 72 / 60, LIGHT_END = 360 / 60;
/** The charge takes its own time; the old clock runs from the swing on. */
const GATHER = 1.95, LEAD = GATHER - SWING;
const END = 6.2, LENGTH = 14, WIDTH = 1.2;
const TAU = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const fade = (t: number, start: number, span: number) => 1 - ease((t - start) / span);
const hash = (i: number) => { const n = Math.sin(88.6 + i * 137.13) * 42753.14; return n - Math.floor(n); };

const pearl = [.83,.86,.9] as const, soil = [.025,.026,.032] as const, ash = [.14,.14,.16] as const;
const bank = [.59,.65,.73] as const, dustSoil = [.31,.34,.39] as const;
const silver = "flying-sword-v3/recolor/";
const parts = {
  split: [silver + "crack-b.v1-white.png", 54, 3],
  bed: ["../tex/scorch_02.png", 72, 1],
  glint: [silver + "glint-white.png", 32, 12],
  slash: ["metal-components/sword-streak.v1-try2.alpha.png", 20, 14],
  spark: ["../tex/star_06.png", 288, 13],
  smoke: ["../tex/smoke_01.png", 368, 4],
} as const;
type Part = keyof typeof parts;

const downstrokeProgress = (u: number) => u * u * (1.69 - .69 * u);
let grown = 1;
/** Guard to point. The guard stands ahead of the hero at the blow, so the point still lands at 14 m and the grip clears him. */
const BLADE = 9.0;
function pose(t: number, from: THREE.Vector3, base: THREE.Vector3, tip: THREE.Vector3, dir: THREE.Vector3) {
  const grow = t < SWING ? grown : 1, lift = ease(t / .88);
  const u = clamp((t - SWING) / (SLAM - SWING));
  const swing = downstrokeProgress(u);
  const pitch = (.53 + 1.01 * lift + .14 * ease((t - QUIET) / .15)) * (1 - swing) - .021 * swing;
  const cant = (.79 - .21 * lift) * fade(t, SWING + .025, .125);
  const length = (1.65 + (BLADE - 1.65) * grow) / Math.cos(.021);
  dir.set(-Math.sin(cant) * Math.sin(pitch), Math.cos(cant) * Math.sin(pitch), -Math.cos(pitch));
  base.copy(from); base.z -= 1.2 + (LENGTH - BLADE - 1.2) * swing;
  base.y = 1.1 * (1 - grow) + .49 + .52 * grow * (1 - swing) + .185 * length * dir.y;
  base.y += 1.16 * ease((t - QUIET) / .15) * (1 - swing);
  base.z += (.32 * lift + .42 * ease((t - QUIET) / .15)) * (1 - swing);
  tip.copy(base).addScaledVector(dir, length);
  return cant;
}

const strokes = 10, segments = 32;
class Shear {
  enabled = true;
  private readonly pos: THREE.BufferAttribute;
  private readonly alpha: THREE.BufferAttribute;
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(parent: THREE.Group, map: THREE.Texture) {
    const geo = new THREE.BufferGeometry(), index: number[] = [];
    const n = strokes * (segments + 1) * 2;
    const uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.alpha = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i += 2) {
      const j = (i / 2) % (segments + 1);
      uv.setXY(i, 0, j / segments);
      uv.setXY(i + 1, 1, j / segments);
      if (j) index.push(i - 2, i - 1, i, i, i - 1, i + 1);
    }
    geo.setAttribute("position", this.pos);
    geo.setAttribute("uv", uv);
    geo.setAttribute("opacity", this.alpha);
    geo.setIndex(index);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.AdditiveBlending, uniforms: { ink: { value: map } },
      vertexShader: `attribute float opacity; varying vec3 paint;
        void main() {
          paint = vec3(uv, opacity);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `uniform sampler2D ink; varying vec3 paint;
        void main() {
          float v = .48 + .46 * paint.y;
          float w = (paint.x - .5) / (.23 + .86 * sin(paint.y*3.14159));
          float body = texture2D(ink, vec2(.5 + w*.32, v)).a;
          float edge = texture2D(ink, vec2(.5 + w*1.62, v)).a;
          float split = texture2D(ink, vec2(.5 + (w-.24*paint.y)*2.1, v)).a;
          vec3 rgb = vec3(.84,.86,.89)*(.13*body + .65*split) + vec3(.8,.83,.9)*edge*edge;
          gl_FragColor = vec4(rgb, paint.z);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.name = "cloudpiercer-shear";
    this.mesh.renderOrder = 8;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  downstroke(from: THREE.Vector3, t: number, turn: number, gain: number) {
    this.mesh.visible = false;
    if (!this.enabled || t <= SLAM || t >= SLAM + .1) return;
    const u = (t - SLAM) * 10;
    let k = 0;
    // Only the torn wind survives the stop. Peel it away from the cut.
    for (let i = 0; i < strokes; i++) {
      const side = i % 2 ? -1 : 1, h = hash(turn + i);
      for (let j = 0; j <= segments; j++) {
        const v = j / segments, curl = v * (2.1 + 1.4 * h) + u;
        const a = gain * .74 * ease(u * 4) * fade(u, .25, .75) * Math.sin(Math.PI * v);
        for (let s = -1; s <= 1; s += 2) {
          const drift = (.6 + 3.4 * u + 1.9 * Math.sin(curl) + .75 * s * v);
          this.pos.setXYZ(k, from.x + side * drift, .6 + (1 - u) * (1.8 + Math.cos(curl)),
            from.z - 3 - 7.8 * h - 3.6 * v);
          this.alpha.setX(k++, a);
        }
      }
    }
    this.flush(k);
  }

  private flush(k: number) {
    this.mesh.visible = k > 0;
    this.mesh.geometry.setDrawRange(0, k / (2 * (segments + 1)) * segments * 6);
    this.pos.needsUpdate = this.alpha.needsUpdate = true;
  }
}

// xm129, black-backed painted masks. Offset sampling picks the illuminated
// lip of the split. Reveal in world metres, never stretch a growing decal.
function fractureMaterial(mat: THREE.ShaderMaterial, groove = false) {
  if (groove) mat.defines.CP_GROOVE = 1;
  mat.uniforms.casterX = { value: 0 };
  mat.uniforms.casterZ = { value: 0 };
  mat.vertexShader = "uniform float casterZ; varying vec2 floorXZ;\n" + mat.vertexShader.replace("gl_Position =",
    "floorXZ = (modelMatrix * instanceMatrix * vec4(position, 1.)).xz; gl_Position =");
  mat.fragmentShader = `
    uniform sampler2D uMap; uniform float casterZ, casterX;
    varying vec2 vUv; varying float vAlpha; varying vec3 vTint; varying vec2 floorXZ;
    void main() {
      vec2 lane = floorXZ - vec2(casterX, casterZ);
      float front = smoothstep(-.25, .74, floorXZ.y - vTint.x);
      // Keep broken side branches while the central lip rolls off near the caster.
      front *= smoothstep(2.5, 3.92, length(lane)) * smoothstep(-.72, 3.18, -lane.y);
      #ifdef CP_GROOVE
        // Rotate the long arm of the painted B crack onto the lane.
        vec2 uv = mat2(.436,-.900,.900,.436) * (vUv - .5) + .5;
        vec2 edge = vec2(.006, .13);
        float threshold = .38;
        vec3 bed = vec3(.035,.037,.043);
      #else
        vec2 uv = vUv;
        vec2 edge = vec2(.045, .46);
        float threshold = .60;
        vec3 bed = vec3(.06,.061,.07);
      #endif
      float line = texture2D(uMap, uv).r;
      float lip = texture2D(uMap, uv + vec2(.0035, -.004)).r;
      float cut = smoothstep(edge.x, edge.y, line);

      float rim = smoothstep(.05, .41, lip) * (1. - cut);
      float heat = smoothstep(threshold, .98, line) * vTint.y;
      // Cool from the outer branches inward. Only the painted lips catch light.
      float inner = 1. - smoothstep(.65, 3.45, abs(lane.x));
      front *= 1. - smoothstep(3.7, 5.8, abs(lane.x));
      float shine = 1.-smoothstep(.0, 1.25, abs(-lane.y - 14.*(1.-vTint.y)));
      vec3 rgb = bed + vec3(.38,.42,.49)*rim + vec3(1.38,2.33,3.35)*heat*inner;
      rgb += vec3(.78,.81,.86)*inner*(.63+shine)*rim*vTint.y;
      float growth = 1. - smoothstep(vTint.z, vTint.z + .08, distance(vUv, vec2(.5)));
      gl_FragColor = vec4(rgb, max(cut, rim) * vAlpha * front * growth);
    }`;
}

// One batch per stress prop. Local Y points up, unit bounds let us fit
// individual slabs to the banks regardless of the asset's original long axis.
const models = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];
const banks = 42, looseEnd = banks + 102, pieces = looseEnd + 180, gravity = 18;
const up = THREE.Object3D.DEFAULT_UP;
class CleaveRocks {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly age = { value: -1 };
  private readonly stones = Array.from({ length: pieces }, () => ({
    model: 0, delay: 0, x: 0, z: 0, vx: 0, vz: 0, vy: 0, spin: 0, yaw: 0, tilt: 0,
    size: new THREE.Vector3(), axis: new THREE.Vector3(), tint: new THREE.Color(), rest: 0,
  }));
  private readonly point = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  async prepare(parent: THREE.Group, base: string) {
    const loader = gameModels;
    const mineral = await gameImages.loadAsync(base + "../../../third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg");
    mineral.wrapS = mineral.wrapT = THREE.RepeatWrapping;
    await Promise.all(models.map(async (name, i) => {
      const { scene } = await loader.loadAsync(base + name + ".glb");
      scene.updateMatrixWorld(true);
      const source = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      const geo = source.geometry, pos = geo.getAttribute("position");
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
      material.roughness = .95;
      material.emissive.setRGB(.022, .017, .014);
      material.onBeforeCompile = shader => {
        // The props have painted moss and broad highlights. Break them up
        // with Rock035 sampled in object space so grain follows the tumble.
        shader.uniforms.mineral = { value: mineral };
        shader.vertexShader = "varying vec3 rockP, rockN;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
          #include <begin_vertex>
          rockP = position * .74;
          #ifdef USE_INSTANCING_COLOR
            rockP += instanceColor;
          #endif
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
        shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
          // The levitating chips retain v5 lighting. Once thrown, catch
          // cold sky on upward facets, leaving their undersides in shadow.
          float catchLight = smoothstep(.0,.94, dot(normal,vec3(-.4,.37,.78)));
          outgoingLight += vec3(.115,.143,.18) * catchLight * grain * 2.6 * step(.0,cpAge);
          #include <opaque_fragment>
        `);
        shader.uniforms.cpAge = this.age;
        shader.fragmentShader = "uniform float cpAge;\n" + shader.fragmentShader;
      };
      const mesh = new THREE.InstancedMesh(geo, material, pieces / 3);
      mesh.name = "cp-" + name;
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

  reset(from: THREE.Vector3, seed: number) {
    for (const mesh of this.meshes) mesh.count = 0;
    for (let i = 0; i < pieces; i++) {
      const r = this.stones[i]!, h = seed * 101 + i * 19, side = i % 2 ? 1 : -1;
      const rim = i < banks, big = rim ? i % 5 === 1 : i % 11 === 0;
      const size = rim ? (big ? 1.38 : .73) + .48 * hash(h)
        : big ? .68 + .48 * hash(h) : .09 + .5 * hash(h) ** 2;
      const foot = 3.1;
      const d = rim ? foot + .51 * Math.floor(i / 2) + .46 * hash(h + 1) : foot + (13.7 - foot) * hash(h + 1);
      r.model = (i + Math.floor(seed)) % 3;
      r.x = from.x + side * (rim ? .68 + hash(h + 2) * .52 + (big ? .43 : 0) : .52 + .28 * hash(h + 2));
      r.delay = (rim ? .016 : .033) + hash(h + 3) * .057 + Math.abs(d - 8) * .016;
      r.yaw = (hash(h + 4) - .5) * (rim ? 1.3 : TAU);
      r.tilt = side * (.31 + .63 * hash(h + 5));
      r.size.set(.74 + .54 * hash(h + 6), (rim ? .39 : .58) + .43 * hash(h + 7), .63 + .67 * hash(h + 8)).multiplyScalar(size);

      // Keep the 102 pieces that levitate during charge. Four staggered
      // terraces of tilted plates break through underneath the loose chips.
      if (i >= looseEnd) {
        const row = Math.floor((i - looseEnd) / 2) % 4;
        const along = (Math.floor((i - looseEnd) / 8) + hash(h + 3)) / 23;
        const breadth = .28 + .72 * Math.sin(Math.PI * along) ** .78;
        r.x = from.x + side * (1.42 + (row * 1.75 + hash(h + 2) * 1.58) * breadth);
        r.z = from.z - 3.1 - 11.4 * along - .91 * (hash(h + 1) - .5);
        r.size.set(1.23 + hash(h + 4), .32 + .58 * hash(h + 5), .91 + .84 * hash(h + 6))
          .multiplyScalar((.68 + .52 * hash(h + 7)) * breadth);
        r.delay = .025 + row * .054 + .066 * along + hash(h + 8) * .04;
      }
      const warm = hash(h + 9);
      // Bounding sphere of a unit box keeps even tilted slabs clear.
      r.z = Math.min(i >= looseEnd ? r.z : from.z - d, from.z - 2.5 - .5 * r.size.length());
      r.tint.setRGB(.87 + .27 * warm, .93 + .1 * warm, 1.04 - .15 * warm);
      r.tint.multiplyScalar(.35 + .43 * hash(h + 10));
      r.vy = 4.3 + 9.1 * hash(h + 11);
      r.vx = side * (2.2 + 5.8 * hash(h + 12));
      r.vz = Math.min(4 * (hash(h + 13) - .5), (d - 2.5 - .5 * r.size.length()) / 2);
      r.spin = 5 + 9 * hash(h + 14);
      r.axis.set(r.vz, hash(h + 15) - .5, -r.vx).normalize();
      r.rest = 0;
    }
  }

  update(t: number, cool: number, reduced: boolean, smoke: StarInst, camera: THREE.Camera) {
    for (const mesh of this.meshes) mesh.count = 0;
    this.age.value = t;
    const p = this.point, q = this.q, s = this.scale;
    for (let i = 0; i < pieces; i++) {
      const r = this.stones[i]!, age = t - r.delay;
      if (age <= 0) {
        // Only loose chips lift. The very same chips then take the impulse.
        if (i < banks || i >= looseEnd || i % 3 === 0 || reduced) continue;
        const lift = ease((t + .93) / .55) * fade(t, -.19, .19);
        if (lift <= 0) continue;
        p.set(r.x + r.vx * .24, lift * (.56 + .63 * Math.sin(i + t * 3) + r.size.y), r.z);
        q.setFromAxisAngle(r.axis, lift * r.spin * .2);
        s.copy(r.size).multiplyScalar(.63 * lift);
        const mesh = this.meshes[r.model]!;
        mesh.setColorAt(mesh.count, r.tint);
        mesh.setMatrixAt(mesh.count++, this.matrix.compose(p, q, s));
        continue;
      }
      if (reduced && i >= banks && i % 5 >= 3) continue;
      const mesh = this.meshes[r.model]!;
      s.copy(r.size);
      q.setFromAxisAngle(up, r.yaw);
      q.multiply(this.turn.setFromAxisAngle(this.point.set(1, 0, 0), (r.spin - 12) * .17));
      if (i < banks || i >= looseEnd) {
        const lift = ease(age / .125), kick = .41 * Math.sin(Math.PI * lift);
        q.premultiply(this.turn.setFromAxisAngle(this.point.set(0, 0, 1), -r.tilt * lift));
        p.set(r.x + r.tilt * .19 * lift, s.y * (-1.12 + 1.17 * lift + kick), r.z);
      } else {
        // Lifted chips swell as the larger buried boulders come free.
        if (i % 11 === 0) s.multiplyScalar(1 + .42 * ease(age / .12));
        // Closed-form flight, two inelastic rebounds and a friction-limited roll.
        let vy = r.vy, left = age, travel = 0, speed = 1, y = 0;
        for (let b = 0; b < 3; b++) {
          const duration = 2 * vy / gravity, dt = Math.min(left, duration);
          travel += speed * dt;
          y = dt * (vy - .5 * gravity * dt);
          left -= dt;
          if (left <= 0) break;
          vy *= .32;
          speed *= .58;
        }
        const roll = clamp(left / .46);
        travel += speed * .46 * roll * (1 - .5 * roll);
        q.premultiply(this.turn.setFromAxisAngle(r.axis, r.spin * travel));
        this.matrix.makeRotationFromQuaternion(q).scale(s);
        const e = this.matrix.elements;
        // Cache the exact support point for rest, so tilted chunks never hover.
        if (roll >= 1 && !r.rest) {
          const a = mesh.geometry.getAttribute("position");
          for (let j = 0; j < a.count; j++) r.rest = Math.max(r.rest, -e[1]! * a.getX(j) - e[5]! * a.getY(j) - e[9]! * a.getZ(j));
        }
        const height = r.rest || .42 * Math.hypot(e[1]!, e[5]!, e[9]!);
        const altitude = y + height - s.y * (1 - ease(age / .055));
        const growth = .5 * (s.length() - r.size.length());
        p.set(r.x + travel * r.vx, altitude, r.z + Math.min(travel, 2) * r.vz - growth);
        if (s.x > .3 && y < .6) {
          smoke.ground(p.setY(.035), s.x * 2.45, .74 * cool * fade(y, 0, .6), 0, r.yaw, soil);
          p.y = altitude;
        }
        const land = age - 2 * r.vy / gravity;
        if (s.x > .34 && land > 0 && land < .52) {
          smoke.billboard(camera, p, 1.2 + land * 2, .42 * ease(land / .05) * fade(land, .07, .45), 0, 0, ash);
        }
      }
      p.y -= (1 - cool) * (s.y + s.x + s.z);
      this.matrix.compose(p, q, s);
      this.color.copy(r.tint).multiplyScalar(1 + .78 * fade(t, .08, .38));
      mesh.setColorAt(mesh.count, this.color);
      mesh.setMatrixAt(mesh.count++, this.matrix);
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}

export class CloudpiercerV5c {
  readonly group = new THREE.Group();
  private readonly rocks = new CleaveRocks();
  private groove!: StarInst;
  private readonly cards = {} as Record<Part, StarInst>;
  private readonly pools: StarInst[] = [];
  private readonly from = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly pommel = new THREE.Vector3();
  private readonly spine = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private readonly end = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly rot = new THREE.Quaternion();
  private readonly roll = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3(0, 0, 1);
  private readonly seam = [0, 0, 0];
  private readonly hits = new Int32Array(128);
  private readonly seen = new Uint8Array(128);
  private readonly palette = new Pearl();
  private readonly look = tone([[.012, .015, .024], [.13, .17, .25], [.60, .74, .96], [1.6, 1.75, 1.95], [4.5, 4.6, 4.6]], [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [1, 1, 1], this.palette.grain as { value: THREE.Texture });
  private readonly spouts = new Geysers(this.group, this.palette.grain, this.palette.time);
  private readonly rift = new Furrows(this.group, this.palette.time, this.palette.grain, this.look.ramp, 1, 4.4);
  private readonly pass: RefractPass;
  private readonly body = cleaveBody(this.group);
  private readonly flares = new Flares(this.group);
  private readonly sparks = new Sparks(this.group);
  private readonly gathering: SwordCharge;
  private readonly motes = new Sparks(this.group);
  private edge = edgeFraction;
  private readonly sheath = new Streak(this.group, null, "sheath", 9);
  private echoes!: ReturnType<typeof bladeEchoes>;
  private readonly history = new THREE.Object3D();
  private readonly walls: ReturnType<typeof wall>[];
  private readonly face = new THREE.Vector3();
  private readonly wx = new THREE.Vector3();
  private readonly wy = new THREE.Vector3();
  private readonly trail = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private wind!: Shear;
  private sword!: ReturnType<typeof fitSword>;
  private queued: number | null = null;
  private serial = 0;
  private turn = 0;
  readonly loaded: Promise<void>;
  readonly audit = { contact: -1, duration: 0, hits: 0, reach: 0, edgeY: 0, edgeX: 0, prewarmed: false };
  ready = false;
  error: string | null = null;
  active = false;
  clock = 0;
  contacts = 0;

  constructor(parent: THREE.Object3D, private readonly host: Host, base: string, private readonly reduced: boolean) {
    this.group.name = "cloudpiercer-v5c";
    this.group.visible = false;
    parent.add(this.group);
    const pass = this.pass = new RefractPass(host.camera);
    pass.material.uniforms.uTint = { value: new THREE.Color(.94,.96,1) };
    pass.material.uniforms.uLemon = { value: 0 };
    // Keep the caster sharp while the rest of the frame streaks outward.
    pass.material.uniforms.uFoot = { value: new THREE.Vector2() };
    pass.material.fragmentShader = "uniform vec2 uFoot;\n" + pass.material.fragmentShader.replace(
      "(uAt - vUv) * uBlur", "(uAt - vUv) * uBlur * smoothstep(.043,.13,length((vUv-uFoot)*vec2(uAspect,1.)))");
    host.mountPass(pass);
    this.gathering = new SwordCharge(this.group, pass.scene, { ...this.look, time: this.palette.time }, host.camera, GATHER, .20);
    this.walls = [wall(this.group, pass.scene), wall(this.group, pass.scene)];
    host.upload?.(this.palette.grain.value);
    retone(this.look, this.spouts, []);
    const loader = gameImages;
    const textures = (Object.keys(parts) as Part[]).map(async key => {
      const [path, count, order] = parts[key];
      const crack = key === "split";
      const dark = crack || key === "bed" || key === "smoke";
      const pool = new StarInst(this.group, "cp-" + key, count, dark ? "normal" : "add",
        pearl, order, .9);
      this.cards[key] = pool;
      this.pools.push(pool);
      const mat = pool.mesh.material;
      mat.forceSinglePass = true;
      if (crack) fractureMaterial(mat);
      if (key === "slash") mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint", "vec3(max(c.r,c.g)) * vTint");
      if (key === "smoke") {
        // Retain the painted grey shading in the two rolling banks. The
        // contact shadows and the dark soil use the unlit texture.
        mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint",
          "mix(c.rgb, sqrt(c.rgb), smoothstep(.2,.49,vTint.r)) * vTint");
      }
      if (key === "bed") {
        mat.uniforms.casterZ = { value: 0 };
        mat.vertexShader = "varying float floorZ;\n" + mat.vertexShader.replace("gl_Position =",
          "floorZ = (modelMatrix * instanceMatrix * vec4(position,1.)).z; gl_Position =");
        mat.fragmentShader = "uniform float casterZ; varying float floorZ;\n" + mat.fragmentShader.replace("if (a <",
          "a *= smoothstep(2.5,3.18,casterZ - floorZ); if (a <");
      }
      const map = await loader.loadAsync(base + path);
      map.colorSpace = THREE.SRGBColorSpace;
      host.upload?.(map);
      if (key === "split") {
        // Reuse B in a different projection, keeping its meandering edges.
        const groove = this.groove = new StarInst(this.group, "cp-groove", 2, "normal", pearl, 3.5);
        groove.attach(map, pool.meta);
        this.pools.push(groove);
        const m = groove.mesh.material;
        m.forceSinglePass = true;
        fractureMaterial(m, true);
      }
      pool.attach(map, pool.meta);
    });
    // The owner's own sword (c003): star-blue core, broad carved guard, wrapped grip.
    const model = pickedSwords(["c003"], host.upload, true).then(({ swords }) => {
      this.sword = swords[0] as unknown as ReturnType<typeof fitSword>; this.edge = swords[0]!.userData.guard as number;
      this.echoes = bladeEchoes(this.sword, this.palette);
      this.group.add(this.sword, this.echoes);
    });
    const wind = loader.loadAsync(base + "../tex/trace_06.png").then(map => {
      map.anisotropy = 4;
      host.upload?.(map);
      this.wind = new Shear(this.group, map);
    });
    const rocks = this.rocks.prepare(this.group, base.replace(/vfx\/$/, "models/stress-props/"));
    this.loaded = Promise.all([...textures, model, wind, rocks]).then(() => {
      this.palette.bind(this.group);
      this.palette.bind(this.pass.scene);
      this.gathering.tint([[.010, .012, .035], [.085, .10, .36], [.36, .46, 1.25], [1.1, 1.3, 2.2], [3.6, 3.8, 4.4]].map(c => new THREE.Vector3(...c)));
      this.ready = true;
      if (this.queued !== null) this.cast(this.queued);
    }).catch(e => { this.error = String(e); console.error("[cp-v5c]", e); });
  }

  // Warm the real lit scene and target, without firing a hidden cast,
  // changing the herd or consuming an audio/random event.
  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) {
    await this.loaded;
    if (this.error) throw new Error(this.error);
    const target = renderer.getRenderTarget();
    const objects = [this.group, ...this.group.children, ...this.pass.scene.children];
    const saved = objects.map(child => ({ visible: child.visible, count: child instanceof THREE.InstancedMesh ? child.count : 0 }));
    try {
      for (const child of objects) {
        child.visible = true;
        if (child instanceof THREE.InstancedMesh) child.count = 1;
      }
      renderer.render(scene, this.host.camera);
      renderer.render(scene, this.host.camera);
      if (target) this.pass.render(renderer, scratch, target);
      this.audit.prewarmed = true;
    } finally {
      renderer.setRenderTarget(target);
      objects.forEach((child, i) => {
        child.visible = saved[i]!.visible;
        if (child instanceof THREE.InstancedMesh) child.count = saved[i]!.count;
      });
    }
  }

  setWind(on: boolean) { this.wind.enabled = on; }

  clear() {
    this.queued = null;
    this.active = this.group.visible = this.pass.enabled = false;
    this.host.dim(1);
    this.sparks.clear(); this.motes.clear(); this.spouts.clear(); this.rift.hide();
    this.clock = this.contacts = 0;
  }

  cast(seed = ++this.serial) {
    this.clear();
    if (!this.ready) { this.queued = seed; return; }
    this.host.caster(this.from);
    this.end.copy(this.from);
    this.end.z -= LENGTH;
    this.center.lerpVectors(this.from, this.end, .5);
    for (const pool of [this.cards.split, this.groove]) {
      pool.mesh.material.uniforms.casterZ!.value = this.from.z;
      pool.mesh.material.uniforms.casterX!.value = this.from.x;
    }
    this.cards.bed.mesh.material.uniforms.casterZ!.value = this.from.z;
    this.audit.duration = this.audit.hits = 0;
    this.audit.contact = -1;
    this.audit.reach = this.audit.edgeX = this.audit.edgeY = 0;
    this.seen.fill(0);
    this.turn = TAU * hash(seed);
    this.rocks.reset(this.from, this.turn);
    this.active = this.group.visible = true;
    this.gathering.plan(seed, 9);
    this.gathering.scatter(this.motes, this.tmp.copy(this.from).setZ(this.from.z - 1.5), 2.6, 10, seed, this.reduced ? 200 : 560, -LEAD);
    // One wall of light runs down the cut, then it parts: rows further out answer later and lower.
    this.spouts.clear();
    for (let row = 0; row < 4; row++) for (let side = -1; side <= 1; side += 2) for (let j = 0; j < (row ? 13 : 15); j++) {
      if (!row && side > 0) continue;
      const h = hash(seed + row * 31 + j * 7 + side), u = (j + .5 + .6 * (h - .5)) / (row ? 13 : 15), x = row ? side * (1.1 + 1.75 * row + .7 * (hash(j + row * 5) - .5)) * (.55 + .45 * Math.sin(Math.PI * u)) : .5 * (h - .5);
      this.spouts.add(this.from.x + x, this.from.z - 2.9 - 11.6 * u, SLAM + .02 + .24 * u + .085 * row, (row ? .50 : .62) + .16 * h, (row ? 11.5 - 2.5 * row : 7 + 10 * ease(u * 1.5)) * (.8 + .4 * h) * (u < .16 ? .6 : 1), (row ? 1.45 : 1.8) * (.8 + .5 * h), h * 9 + row, row ? 1.05 : 1);
    }
    this.host.rise();
    this.update(0);
  }

  private strike(reach: number) {
    const h = this.host, field = h.targets, ids = this.hits;
    const n = field.inCapsule(this.from.x, this.from.z, this.from.x, this.from.z - reach, WIDTH / 2, ids);
    // A slow frame can cross a whole pack. Herd order is by species, not depth.
    for (let j = 1; j < n; j++) {
      const id = ids[j]!;
      let k = j;
      while (k && field.z(ids[k - 1]!) < field.z(id)) { ids[k] = ids[k - 1]!; k--; }
      ids[k] = id;
    }
    for (let j = 0; j < n; j++) {
      const i = ids[j]!, z = field.z(i), dx = field.x(i) - this.from.x;
      if (this.seen[i] || z > this.from.z || z < this.end.z || z < this.from.z - reach) continue;
      this.seen[i] = 1;
      const power = Math.max(.4, 1 - .15 * this.contacts++);
      const side = Math.abs(dx) < .06 ? (i % 2 ? -1 : 1) : Math.sign(dx);
      const x = side * Math.sqrt(1 - .24 * .24);
      h.blow(i, x, -.24, power);
      h.knock(i, x, -.24, 4.8 + 3.1 * power);
    }
  }

  // Pressure only. No extra hits, damage, or change to the 1.2 m capsule.
  private recoil() {
    const field = this.host.targets;
    for (let i = 0; i < field.size; i++) {
      if (this.seen[i] || !field.alive(i)) continue;
      const x = field.x(i) - this.from.x, d = this.from.z - field.z(i);
      if (Math.abs(x) > 4.6 || d < 2.5 || d > LENGTH) continue;
      this.host.knock(i, Math.sign(x), -.12, 1.3 + 2.4 * fade(Math.abs(x), 1, 3.6));
    }
  }

  private trench(age: number, reach: number, gain: number) {
    const p = this.tmp, c = this.cards;
    const cool = fade(age, 3.66, END - SLAM - 3.66);
    this.seam[0] = this.from.z - reach - 1.2;
    for (let j = 0; j < 6; j++) {
      const d = 3.15 + 2.04 * j;
      const local = age - .006 * (d - 3);
      if (local < 0) continue;
      this.seam[2] = .6 * ease(local / .36);
      this.seam[1] = fade(local, 1.24, 2.89);
      p.set(this.from.x + (j % 2 ? -.87 : .9), .192, this.from.z - d);
      c.split.ground(p, 10.8 + 2 * hash(j), cool, 0, (j % 2 ? 1.67 : .79) + .18 * hash(j), this.seam);
    }
    for (let j = 0; j < 14; j++) {
      const d = 3.2 + j * .8;
      p.set(this.from.x + .32 * (hash(j) - .5), .19, this.from.z - d);
      c.bed.ground(p, 6.6 + 2 * hash(j * 11), cool * ease(age / .09), 0, j * 2.4, soil);
    }
    // Cluster short painted fissures beneath the plates instead of
    // scaling a single radial fault to cover the field.
    for (let j = 0; j < 42; ++j) {
      const side = j % 2 ? -1 : 1, h = hash(j + this.turn);
      const along = ((Math.floor(j / 2) % 7) + h) / 7;
      const d = 3.28 + along * 11.16;
      const taper = .26 + .74 * Math.sin(Math.PI * along) ** .68;
      const band = Math.floor(j / 14);
      const local = age - .034 - .006 * d - band * .066;
      if (local <= 0) continue;
      p.set(this.from.x + side * (1.4 + (1.9 * band + 1.58 * h) * taper), .193, this.from.z - d);
      this.seam[1] = .54 * fade(local, .29, 1.21);
      this.seam[2] = .44 * ease(local / .17);
      c.split.ground(p, (6.6 + 1.4 * h) * taper, cool, 0, j * 1.62, this.seam);
      c.bed.ground(p, (5.4 + 2.8 * h) * taper, .75 * cool * ease(local / .13), 0, j, soil);
    }
    this.rift.set(0, u => p.set(this.from.x + .55 * Math.sin(u * 7 + this.turn) * Math.sin(Math.PI * u), 0, this.from.z - 2.7 - 11.9 * u), clamp(age / .16), age + .15, age + .50, wane(age, 3.3, 1.5), this.turn);
    this.rocks.update(age, cool, this.reduced, c.smoke, this.host.camera);
    this.dustFront(age, gain);
    for (let i = 0; i < 26; i++) {
      const h = hash(i + this.turn), side = i % 2 ? 1 : -1;
      const u = clamp(age / (4.45 + .54 * h));
      p.set(this.from.x + side * (1.06 + 1.68 * u + .52 * h), .31 + h * (1 - u), this.from.z - 3.4 - 10 * hash(i + 19));
      this.rot.copy(this.host.camera.quaternion).multiply(this.roll.setFromAxisAngle(this.axis, i + side * u));
      c.smoke.plane(p, this.rot, 3.4 + 2 * u, .39 * gain * ease(u * 6) * fade(u, .46, .54), 0, bank);
    }
    if (this.clock - LEAD >= LIGHT_END) return;
    gain *= fade(this.clock - LEAD, 3.53, LIGHT_END - 3.53);
    for (let j = 0; j < 66; j++) {
      const d = 2.8 + hash(j + 91) * 11;
      if (j < 12) {
        const pulse = Math.max(0, Math.sin(age * 5.6 + j * 2.39));
        p.set(this.from.x + (j % 2 ? 1 : -1) * (.43 + hash(j)), .71, this.from.z - d);
        c.glint.billboard(this.host.camera, p, 1.32 + .73 * hash(j), gain * pulse ** 5 * fade(age, 1.7, 2.55));
      }
      const v = (age * .84 + j * .618) % 1, h = hash(j + this.turn);
      p.set(this.from.x + (j % 2 ? 1 : -1) * (.54 + 1.37 * h), .24 + v * (1.6 + 1.7 * h), this.from.z - d);
      c.spark.billboard(this.host.camera, p, .28 + .45 * h, gain * Math.sin(v * Math.PI) * fade(age, 3.4, 1.4));
    }
  }

  private dustFront(age: number, gain: number) {
    if (age > 2.48) return;
    const p = this.tmp, count = this.reduced ? 44 : 80;
    for (let i = 0; i < count; ++i) {
      const side = i % 2 ? -1 : 1, h = hash(this.turn + i);
      const along = (Math.floor(i / 4) + hash(i + 71)) / (count / 4);
      const crest = Math.sin(along * Math.PI), cluster = hash(Math.floor(i / 12) + side);
      const wave = i % 4 < 2;
      const u = clamp((age - (wave ? .025 : .117) - .042 * along - .057 * h) / (1.48 + .83 * h));
      if (!u || u >= 1) continue;
      const open = 1 - (1 - clamp(u * 2.36)) ** 3, roll = u * 5.7 + h;
      const drift = (wave ? 9.7 + 2.7 * cluster : 3.3 + 2.2 * h) * (.28 + .72 * crest) * open;
      p.set(this.from.x + side * (.82 + drift + .69 * Math.sin(roll)), .28 + (1.2 + 1.9 * h) * Math.sin(Math.PI * u),
        this.from.z - 2.45 - 11.9 * along + (1 - 2 * along) * open * 2.4 + .83 * Math.cos(roll));
      this.rot.copy(this.host.camera.quaternion).multiply(this.roll.setFromAxisAngle(this.axis, side * (h * TAU + u * 2.1)));
      const size = (4.1 + 3.3 * h + u * 2.4) * (.56 + .54 * crest);
      const alpha = (.41 + .46 * cluster) * gain * ease(u / .071) * fade(u, .29, .71) * ease(crest * 2.15);
      this.cards.smoke.plane(p, this.rot, size, alpha, 0, wave ? bank : dustSoil, .82 + .43 * h);
    }
  }

  private lamp(a: THREE.Vector3, b: THREE.Vector3, radius: number, power: number) {
    this.pass.lampA[0]!.set(a.x, a.y, a.z, radius);
    this.pass.lampB[0]!.set(b.x, b.y, b.z, power);
  }

  private orient(mesh: THREE.Object3D, t: number, hub: THREE.Vector3, tip: THREE.Vector3, spine: THREE.Vector3) {
    const cant = pose(t, this.from, hub, tip, spine);
    this.normal.set(Math.cos(cant), Math.sin(cant), 0);
    this.across.crossVectors(spine, this.normal);
    this.basis.makeBasis(this.normal, this.offset.copy(spine).negate(), this.across);
    const roll = (1.13 - .57 * ease((t - SWING) / .1)) * fade(t, SLAM - .05, .05);
    mesh.quaternion.setFromRotationMatrix(this.basis).multiply(this.roll.setFromAxisAngle(up, roll));
    this.across.set(0, 0, 1).applyQuaternion(mesh.quaternion);
    const length = hub.distanceTo(tip) / this.edge;
    mesh.position.copy(hub).addScaledVector(spine, length * (this.edge - .5));
    mesh.scale.setScalar(length);
    return length;
  }

  private historyAt(t: number, gain: number) {
    const echoes = this.echoes;
    echoes.visible = this.wind.enabled && t > SWING && t < SLAM + .1;
    if (!echoes.visible) return;
    const end = Math.min(t, SLAM);
    // Bound history by angular distance, even as the sword accelerates.
    pose(end, this.from, this.pommel, this.tip, this.spine);
    let lo = Math.max(SWING, end - .079), hi = end;
    for (let k = 0; k < 8; k++) {
      const mid = (lo + hi) * .5;
      pose(mid, this.from, this.last, this.trail, this.tangent);
      if (this.spine.dot(this.tangent) < .819152) lo = mid;
      else hi = mid;
    }
    for (let i = 0; i < echoes.count; i++) {
      const lag = (i + .5) / echoes.count;
      this.orient(this.history, end - (end - hi) * lag, this.last, this.trail, this.tangent);
      this.history.updateMatrix();
      echoes.setMatrixAt(i, this.history.matrix);
    }
    echoes.instanceMatrix.needsUpdate = true;
    echoes.material.uniforms.age!.value = clamp((t - SLAM) / .1);
    echoes.material.uniforms.fade!.value = gain * ease((t - SWING) / .065) * fade(t, SLAM, .085);
  }

  private blade(t: number, gain: number) {
    const mesh = this.sword, hub = this.pommel, age = t - SLAM;
    mesh.visible = age < 1.16;
    if (!mesh.visible) return;
    const length = this.orient(mesh, t, hub, this.tip, this.spine);
    mesh.renderOrder = t < SWING ? 10 : 21;
    const u = mesh.material.uniforms, s = ease((t - SWING) / .12);
    const feed = .28 * ease(t / .33) + .33 * ease((t - .29) / .29) + .39 * ease((t - .56) / .32);
    u.uFill!.value = feed;
    u.uBody!.value = length;
    u.uLen!.value = 1.25;
    u.uSeed!.value = this.turn;
    u.uWide!.value = 0;
    u.uVein!.value = 1.2 * feed;
    u.uGlow!.value = (.53 + .18 * feed) * (.76 + gain * .24) * fade(age, .24, .30);
    u.uMelt!.value = (.10 * feed + .55 * s) * fade(age, .06, .24);
    u.uHot!.value = .05 * feed + .15 * s;
    u.uGripCool!.value = ease((t - 1.102) / .098);
    u.uCool!.value = ease((age - .10) / .4);
    u.uErode!.value = ease((age - .16) / .50);
  }

  private charge(gain: number) {
    const c = this.clock, p = this.sword.position;
    this.gathering.drive(this.sword as never, { p, d: this.spine, length: this.sword.scale.y }, c, .50 * gain, this.flares,
      (_, a, b, w, k) => { this.pass.lampA[0]!.set(a.x, a.y, a.z, w); this.pass.lampB[0]!.set(b.x, b.y, b.z, k * .7); }, null, c, this.turn, this.reduced);
    this.sword.material.uniforms.uReal!.value = 1; this.sword.material.uniforms.uGlow!.value *= .86;
  }

  private swing(t: number, gain: number) {
    const age = t - SWING, hub = this.pommel, f = this.flares;
    const u = clamp(age / (SLAM - SWING)), flash = gain * fade(age, .018, .077);
    f.add(1, hub, 2.88, .89 * flash, 1, this.turn);
    f.add(2, hub, 16, 1.14 * flash, .018);
    f.add(3, hub, 5.24, .53 * flash, 1, this.turn);
    const p = this.tmp.lerpVectors(hub, this.tip, .86);
    this.sheath.set(p, this.last.lerpVectors(hub, this.tip, .17), 1.62, gain * (.24 + u * .35), .18, .22, this.turn);


    this.lamp(this.hand.copy(this.from).setY(.9), p.copy(this.end).lerp(this.from, 1 - u * u).setY(1.5), 1.65, 4.8 * gain);
  }

  private shed() {
    // The stroke lasts nine ticks. Schedule its shedding against the pose
    // curve once, so a slow frame never leaves gaps behind the blade.
    for (let i = 0; i < (this.reduced ? 28 : 72); i++) {
      const t = SWING + .15 * hash(i + 7), h = hash(i + this.turn);
      pose(t, this.from, this.last, this.trail, this.tangent);
      const p = this.tmp.lerpVectors(this.last, this.trail, .08 + .76 * h);
      this.sparks.emit(t, p.x, p.y, p.z, (hash(i + 4) - .5) * 5, -1 - 6 * h, -4 * h,
        .17 + .32 * h, .019 + .024 * h, 3, 12, .62, 1.4, .39);
    }
  }

  private shatter() {
    for (let i = 0; i < (this.reduced ? 280 : 760); i++) {
      const seed = this.turn * 31 + i, h = hash(seed), side = i % 2 ? 1 : -1;
      const d = 2.6 + 11.3 * hash(seed + 21), late = i % 4 === 1;
      const at = SLAM + (late ? .29 + .68 * h : .006 * (d - 2.6) + .068 * hash(seed + 7));
      // Fan out in two beats. A few longer jets carry the second impulse,
      // instead of saturating the whole blade immediately after the flash.
      const second = !late && i % 3 === 0;
      const speed = late ? 2 : second ? 23 + 18 * h : 10 + 22 * h;
      this.sparks.emit(at + (second ? .117 : 0), this.from.x + side * (.36 + hash(seed + 6) * 1.06), .43, this.from.z - d,
        side * speed * (.21 + hash(seed + 9)), 2 + (late ? 4 : 19) * hash(seed + 13), (hash(seed + 5) - .6) * 9,
        (late ? 1.03 : .42) + .91 * hash(seed + 2), .017 + .029 * hash(seed + 11), late ? 1.7 : 3.6,
        late ? 2.1 : 14, .62 + .32 * h, 1.2, late ? .16 : second ? .68 : .46);
    }
  }

  private impact(age: number, gain: number) {
    const p = this.tmp, f = this.flares;
    if (age < 1.72) {
      const erode = .16 * ease(age / .10) + .88 * ease((age - .09) / .26);
      const hot = fade(age, .016, .036);
      const a = this.offset.copy(this.from).setY(.65), b = this.trail.copy(this.end).setY(.6);
      a.z -= 2.94;
      const run = .06 + age * 6.5;
      this.body.u.uRun!.value = run;
      this.body.set(a, b, 1, 1.17 + .76 * fade(age, .105, .37),
        (.52 + .53 * hot) * gain, erode, ease(age / 1.64), .28 * hot);
      this.lamp(a, p.lerpVectors(a, b, clamp(run + .13)), 2.32,
        gain * (2.55 * fade(age, .022, .061) + .64 * fade(age, .25, 1.3)));
      p.lerpVectors(a, b, .54);
      const peak = gain * (age < 2/60 - 1e-6 ? 1 : .17 * fade(age, .033, .047));
      f.add(4, p, 8.16, 1.39 * peak, .33, Math.PI / 2);
      f.add(2, p, 19, .97 * peak, .016);
      // A single moving flash. Offset the rays across the axis so that
      // their flanks overlap but their hot centres never stack.
      p.lerpVectors(a, b, Math.min(.88, .16 + run));
      f.add(1, p, 2.85, .27 * gain * fade(age, .052, .066), 1, this.turn);
      f.add(3, p, 6.8, .47 * gain * fade(age, .082, .126), 1, this.turn);
      for (let i = 0; i < 5; i++) {
        const dt = age - .022 * i;
        if (dt < 0) continue;
        p.lerpVectors(a, b, .12 + .177 * i);
        p.x += (i % 2 ? 1 : -1) * (.68 + .7 * ease(dt / .27));
        f.add(0, p, 3.24, .24 * gain * fade(dt, .14, .51));
        f.add(3, p, 5.84, .34 * gain * fade(dt, .03, .27), 1, this.turn + i);
      }
    }
    // Overlapping brush strokes shear off the two lips of the moving core.
    for (let i = 0; i < 18 && age < .63; ++i) {
      const h = hash(i + this.turn), side = i % 2 ? -1 : 1;
      const u = (age - .013 * Math.floor(i / 2)) / (.28 + .16 * h);
      if (u <= 0 || u >= 1) continue;
      const spread = 1 - (1 - u) ** 3;
      const w = 1.73 + h * 1.84;
      p.set(this.from.x + side * (.68 + (1.25 + 3.23 * h) * spread),
        .55 + u * (1 - u) * 6.3, this.from.z - 3.95 - Math.floor(i / 2) - 1.86 * spread);
      this.rot.copy(this.host.camera.quaternion).multiply(this.roll.setFromAxisAngle(this.axis,
        -side * (.36 + .8 * hash(i + 18) + .26 * u)));
      this.cards.slash.plane(p, this.rot, w, gain * 1.27 * ease(u / .15) * fade(u, .18, .82),
        0, pearl, this.cards.slash.aspect * (4.8 + 5.3 * h) / w);
    }
    for (let i = 0; i < this.walls.length; i++) {
      const dust = i === 1, t = age - (dust ? .15 : 0), span = dust ? .61 : .51;
      if (t < 0 || t >= span) continue;
      const u = t / span, open = 1 - (1 - u) ** 3;
      const center = p.copy(this.center);
      center.z -= 1.39;
      this.walls[i]!.set(center, up, {
        r: .36 + (dust ? 9.5 : 8.77) * open, l: (dust ? 3.4 : 2.44) * (.46 + .54 * Math.sin(u * Math.PI)),
        bow: .69, tear: .30 + .72 * ease(u), gain: (dust ? 1.1 : .75) * gain * fade(u, .10, .6),
        heat: (dust ? .44 : .62) - .22 * u, shell: 2.65, wild: 2.13, freq: 2.55,
        bend: this.reduced ? 0 : (dust ? .023 : .014) * (1 - u), seed: this.turn + 2.17 * i,
      });
    }
  }

  update(dt: number) {
    if (!this.active) return;
    const before = this.clock, next = before + dt, tick = Math.round(next * 60) / 60;
    const now = this.clock = Math.abs(next - tick) < 1e-9 ? tick : next, warp = (c: number) => c < GATHER ? SWING * c / GATHER : c - LEAD, t = warp(now);
    const hush = this.gathering.hush; grown = Math.min(1.06, this.gathering.swell(now)); void hush;
    const prev = warp(before);
    this.audit.duration = Math.min(t, END);
    if (t >= END) { this.clear(); return; }
    const h = this.host, gain = this.reduced ? .6 : 1, age = t - SLAM;
    this.palette.time.value = now - LEAD;
    h.dim(1 - .68 * ease(now / 1.1) * fade(age, .7, 2.3));
    this.pass.enabled = age < 1.72;
    const post = this.pass.material.uniforms;
    this.pass.lampB[0]!.w = 0;
    post.uBlur!.value = 0;
    for (const pool of this.pools) pool.begin();
    this.flares.begin();
    this.body.hide();
    this.gathering.hide();
    this.sheath.hide();
    this.historyAt(t, gain);
    for (const wall of this.walls) wall.hide();
    this.blade(t, gain);
    this.wind.downstroke(this.from, t, this.turn, gain);
    if (t < SWING) h.anticipate(clamp(t / QUIET));
    if (prev < SWING && t >= SWING) {
      h.hand(this.hand);
      h.release(this.end);
      h.jolt(1);
      h.light(this.hand, 7 * gain);
      h.sound?.("fs-whoosh-2", this.hand, { rate: 1.12, gain: .81 });
      this.shed();
    }
    if (prev < 1.1 && t >= 1.1) h.sound?.("fs-flyby-3", this.hand, { rate: 1.24, gain: .53 });
    if (age < 0) {
      this.rocks.update(age, 1, this.reduced, this.cards.smoke, h.camera);
      if (t < SWING) this.charge(gain);
      else this.swing(t, gain);
    } else {
      const contact = prev < SLAM;
      if (contact) {
        this.strike(LENGTH);
        this.audit.contact = t;
        this.audit.hits = this.contacts;
        this.audit.reach = this.from.z - this.tip.z;
        this.audit.edgeY = this.across.y;
        this.audit.edgeX = this.across.x;
        this.shatter();
        h.rubble();
        h.jolt(2);
        h.light(this.tmp.copy(this.center).setY(1.35), 17 * gain);
        h.sound?.("fs-qislash-1", this.center, { rate: .96, gain: .88 });
        h.sound?.("fs-stake-1", this.center, { rate: .87 });
        h.sound?.("ult-climax-boom", this.center, { gain: .98 });
      }
      if (prev < SLAM + 9/60 && t >= SLAM + 9/60) {
        this.recoil();
        h.jolt(1);
        h.light(this.tmp.copy(this.center).setY(1.5), 7 * gain);
      }
      const elapsed = contact ? 0 : age;
      if (elapsed < .14 && !this.reduced) {
        const focus = this.tmp.copy(this.center).project(h.camera);
        post.uAt!.value.set(.5 + focus.x * .5, .5 + focus.y * .5);
        focus.copy(this.from).setY(1).project(h.camera);
        post.uFoot!.value.set(.5 + focus.x * .5, .5 + focus.y * .5);
        post.uBlur!.value = .147 * fade(elapsed, .018, .082);
      }
      this.trench(elapsed, LENGTH, gain);
      this.impact(elapsed, gain);
      if (prev < SLAM + .075 && age >= .075) h.sound?.("twin-sword-crack", this.center, { gain: .98, rate: .78 });
      if (prev < SLAM + .47 && age >= .47) h.sound?.("ult-close-tail", this.center, { gain: .68 });
    }
    this.motes.flush(); this.motes.mesh.visible = now < GATHER + .2;
    this.spouts.show(age >= 0 && age < 1.4, .72 * gain);
    this.sparks.flush();
    this.sparks.mesh.visible = t >= SWING && age < 2.96;
    this.flares.end();
    for (const pool of this.pools) { pool.end(); pool.mesh.visible = pool.count > 0; }
  }
}
