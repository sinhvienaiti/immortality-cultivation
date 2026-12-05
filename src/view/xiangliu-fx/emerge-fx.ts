/**
 * Xiangliu emergence (owner 06/12/2026: "quái chui ra từ dưới lòng đất như tương liễu thì nên có chút hiệu ứng bụi kèm lôi sét
 * ẩn bên trong mới hợp chứ"). View only: every frame is a pure function of the rise clock, the sim never sees it.
 *
 * Five phases on the heads' rise clock (seconds from the first live pose, or from a burrow re-emergence):
 *   1. charge   0.00–0.80  ground rumble: the lava crack still spreads from the pit, electric scorch cracks flicker in it,
 *                          small dust puffs creep up at the rim, a low camera rumble.
 *   2. release  0.78–1.30  break-out: the earth burst (rock spikes and a glowing core), a rock-ring ground blast, a camera kick.
 *   3. travel   0.85–3.00  a thick churning dust column rises from the pit while a ground cloud rolls outward around it.
 *   4. impact   1.20–4.20  lightning HIDDEN inside the dust as the heads appear: bolts inside the column (veiled by the puffs
 *                          in front of them), the puffs near each flash lit from within, crawling arcs, and three short bolts
 *                          breaking out of the cloud's edge.
 *   5. aftermath 2.80–5.80 the dust thins, sinks and spreads; fading sparks and a few dying arcs at the rim.
 *
 * Components only (library art; code places, times, tints and animates them, nothing is drawn in code):
 *   earth/earth-big-burst (Firefly flipbook), cloud-puffs/cloud01 (Unity Labs CC0 flipbook), thunder/thunder-pillar (Firefly
 *   flipbook) — plus parts the boss already loads: earth/earth-ground-impact, thunder/thunder-scorch-crack-top,
 *   thunder/thunder-five-lingering-arcs-wg, cutin-mat/cutin-ember-drift, metal-ult/impact-crack-b (+ glow).
 * Colours: the dust is the pit's volcanic ash (warm grey-brown, lava-lit from below); the lightning keeps the pillar art's own
 * violet-white, the colour of the boss's shadow head (head-3), so it reads as lightning against the orange lava cracks.
 */
import * as THREE from "three";
import { emitViewSound } from "../../audio/skill-cues";

export type LoadTexture = (url: string) => Promise<THREE.Texture>;

/** Seconds of the whole emergence on the rise clock; after this every layer is hidden. */
export const EMERGE_END_S = 5.8;
/** Rise-clock marks of the five phases (s). */
export const EMERGE_PHASES = { charge: 0, release: .78, travel: .85, impact: 1.2, aftermath: 2.8 } as const;

interface Book { file: string; cols: number; rows: number; frames: number }
const BOOK = {
  burst: { file: "earth/earth-big-burst.atlas.png", cols: 8, rows: 4, frames: 32 },
  cloud: { file: "cloud-puffs/cloud01.png", cols: 8, rows: 8, frames: 64 },
  bolt: { file: "thunder/thunder-pillar.atlas.png", cols: 8, rows: 4, frames: 32 },
  zap: { file: "thunder/thunder-scorch-crack-top.atlas.png", cols: 8, rows: 4, frames: 31 },
  rocks: { file: "earth/earth-ground-impact.atlas.png", cols: 8, rows: 4, frames: 32 },
  arcs: { file: "thunder/thunder-five-lingering-arcs-wg.atlas.png", cols: 8, rows: 8, frames: 48 },
  motes: { file: "cutin-mat/cutin-ember-drift.atlas.png", cols: 8, rows: 8, frames: 48 },
  crack: { file: "metal-ult/impact-crack-b.png", cols: 1, rows: 1, frames: 1 },
  crackGlow: { file: "metal-ult/impact-crack-b-glow.png", cols: 1, rows: 1, frames: 1 },
} as const satisfies Record<string, Book>;
type BookId = keyof typeof BOOK;
/** Cell aspect (width / height) of the pillar (256 × 456) and of the wide arc / mote strips (512 × 288). */
const BOLT_ASPECT = 256 / 456, STRIP_ASPECT = 512 / 288;

const VERTEX = `varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/** Atlas cell with a cross-fade to the next frame. `keyed` turns a black-background clip into normal-blended art (alpha from
 * its brightness) so the burst's dark rocks stay dark instead of vanishing under additive blending; `core` lifts the
 * brightest pixels toward white (the bolt's hot core, the art's own shape). */
const FRAGMENT = `uniform sampler2D atlas; uniform vec2 grid; uniform float frames; uniform float frame; uniform float alpha;
  uniform vec3 tint; uniform float keyed; uniform float core; varying vec2 vUv;
  vec4 cell(float index) {
    vec2 c = vec2(mod(index, grid.x), grid.y - 1.0 - floor(index / grid.x));
    return texture2D(atlas, (c + mix(vec2(.004), vec2(.996), vUv)) / grid);
  }
  void main() {
    float f = clamp(frame, 0.0, frames - 1.0);
    vec4 ink = mix(cell(floor(f)), cell(min(floor(f) + 1.0, frames - 1.0)), fract(f));
    float edge = smoothstep(0.0, .07, min(min(vUv.x, vUv.y), min(1.0 - vUv.x, 1.0 - vUv.y)));
    float m = max(ink.r, max(ink.g, ink.b));
    float a = mix(ink.a, smoothstep(.035, .24, m), keyed);
    vec3 rgb = ink.rgb * tint + core * pow(m, 3.0);
    gl_FragColor = vec4(rgb, a * alpha * edge);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

type Blend = "normal" | "add" | "keyed";
type Card = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

export interface XiangliuEmergeFx {
  readonly group: THREE.Group;
  /** Camera shake (the boss's shake amplitude) the emergence wants this frame. */
  readonly shake: number;
  /** The strongest light the emergence wants this frame (fed to the boss's one shared point light). */
  readonly light: { pos: THREE.Vector3; colour: THREE.Color; intensity: number; distance: number };
  /**
   * Poses every layer for rise-clock `age` (s) around the pit `centre` (world, y ignored) of radius `radiusM`.
   * `seed` varies the layout per emergence; `soft` is reduced motion (half the particles, no shake).
   */
  update(age: number, centre: THREE.Vector3, radiusM: number, camera: THREE.Camera, seed: number, soft: boolean): void;
  hide(): void;
  textures(): Iterable<THREE.Texture>;
}

const smooth = (t: number): number => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const rnd = (i: number, s: number): number => { const v = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return v - Math.floor(v); };
/** A lightning flash: fast onset, two or three strobes, gone in `d` seconds. */
function strobe(age: number, t: number, d: number): number {
  const x = (age - t) / d;
  if (x < 0 || x > 1) return 0;
  return (1 - x) ** 1.4 * (x < .3 ? 1 : .5 + .5 * Math.cos((x - .3) * 26));
}

/** Flash schedule (rise clock): t, duration, strength, whether a bolt breaks out of the cloud. The first three crackle in
 * the cracks during the charge; the rest light the dust column from within while the heads come up through it. */
const FLASHES: readonly { t: number; d: number; k: number; out: boolean; ground: boolean }[] = [
  { t: .22, d: .07, k: .35, out: false, ground: true }, { t: .47, d: .06, k: .45, out: false, ground: true },
  { t: .66, d: .08, k: .6, out: false, ground: true },
  { t: 1.22, d: .16, k: 1, out: true, ground: false }, { t: 1.46, d: .09, k: .55, out: false, ground: false },
  { t: 1.72, d: .15, k: .95, out: false, ground: false }, { t: 1.98, d: .14, k: .9, out: true, ground: false },
  { t: 2.26, d: .09, k: .6, out: false, ground: false }, { t: 2.55, d: .14, k: .85, out: true, ground: false },
  { t: 2.92, d: .1, k: .55, out: false, ground: false }, { t: 3.4, d: .08, k: .4, out: false, ground: false },
  { t: 3.95, d: .07, k: .28, out: false, ground: false },
];

const N_COLUMN = 18, N_ROLL = 18, N_CREEP = 6, N_INNER = 3, N_OUT = 3, N_GLOW = 2, N_ARCS = 3, N_RIM_ARCS = 2, N_MOTES = 6;
/** Dust tints (linear multipliers on the grey Unity Labs puff): volcanic ash, the lava's under-glow, the flash's violet. */
const DUST = new THREE.Color(1.22, 1.02, .82), DUST_ROLL = new THREE.Color(1.3, 1.12, .9);
const LAVA_GLOW = new THREE.Color(.55, .2, .06), FLASH_LIT = new THREE.Color(1.05, .85, 1.5);
const BOLT_TINT = new THREE.Color(1.35, 1.12, 1.5), ARC_TINT = new THREE.Color(1.1, .9, 1.6);
/** A dust puff drawn additively in the flash colour: the cloud's own shape glowing from inside at each strike. */
const GLOW_TINT = new THREE.Color(.68, .5, 1.2);

export async function createXiangliuEmergeFx(base: string, load: LoadTexture): Promise<XiangliuEmergeFx> {
  const group = new THREE.Group();
  group.name = "xiangliu-emerge-fx";
  group.visible = false;
  const ids = Object.keys(BOOK) as BookId[];
  const maps = new Map<BookId, THREE.Texture>();
  await Promise.all(ids.map(async (id) => { maps.set(id, await load(base + BOOK[id].file)); }));
  const plane = new THREE.PlaneGeometry(1, 1);

  function card(id: BookId, blend: Blend, name: string, flat = false, order = 2): Card {
    const b = BOOK[id];
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: blend === "add" ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        atlas: { value: maps.get(id)! }, grid: { value: new THREE.Vector2(b.cols, b.rows) }, frames: { value: b.frames },
        frame: { value: 0 }, alpha: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) },
        keyed: { value: blend === "keyed" ? 1 : 0 }, core: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(plane, material);
    mesh.name = `emerge-${name}`;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    if (flat) mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  }
  const many = (n: number, make: (i: number) => Card): Card[] => Array.from({ length: n }, (_, i) => make(i));
  // Ground layers draw before the dust (renderOrder 1); the dust, bolts and burst sort by depth among themselves (2), so a
  // bolt placed inside the column is veiled by the puffs nearer the camera: the lightning stays hidden inside the cloud.
  const crack = card("crack", "normal", "crack", true, 1);
  const crackGlow = card("crackGlow", "add", "crack-glow", true, 1);
  const zap = card("zap", "add", "zap-crack", true, 1);
  const rocks = card("rocks", "add", "rock-ring", true, 1);
  const burst = card("burst", "keyed", "earth-burst");
  const column = many(N_COLUMN, (i) => card("cloud", "normal", `dust-column-${i}`));
  const roll = many(N_ROLL, (i) => card("cloud", "normal", `dust-roll-${i}`));
  const creep = many(N_CREEP, (i) => card("cloud", "normal", `dust-creep-${i}`));
  const inner = many(N_INNER, (i) => card("bolt", "add", `bolt-inside-${i}`));
  const out = many(N_OUT, (i) => card("bolt", "add", `bolt-out-${i}`));
  const glow = many(N_GLOW, (i) => card("cloud", "add", `dust-glow-${i}`));
  const arcs = many(N_ARCS, (i) => card("arcs", "add", `arcs-inside-${i}`));
  const rimArcs = many(N_RIM_ARCS, (i) => card("arcs", "add", `arcs-rim-${i}`));
  const motes = many(N_MOTES, (i) => card("motes", "add", `sparks-${i}`));
  for (const b of [...inner, ...out]) { b.material.uniforms.core!.value = .9; (b.material.uniforms.tint!.value as THREE.Color).copy(BOLT_TINT); }
  for (const a of [...arcs, ...rimArcs]) (a.material.uniforms.tint!.value as THREE.Color).copy(ARC_TINT);
  for (const m of motes) (m.material.uniforms.tint!.value as THREE.Color).setRGB(1.5, 1.15, 1.9);
  (crackGlow.material.uniforms.tint!.value as THREE.Color).setRGB(1.5, .62, .24);
  (zap.material.uniforms.tint!.value as THREE.Color).setRGB(1.15, .85, 1.25);
  (rocks.material.uniforms.tint!.value as THREE.Color).setRGB(1.25, .78, .48);

  const light = { pos: new THREE.Vector3(), colour: new THREE.Color(), intensity: 0, distance: 24 };
  const camQ = new THREE.Quaternion(), right = new THREE.Vector3(), up = new THREE.Vector3(), tmp = new THREE.Vector3();
  const flashPos = FLASHES.map(() => new THREE.Vector3());
  const flashNow = new Float32Array(FLASHES.length);
  let prevAge = -1e-6;
  const fx: XiangliuEmergeFx = {
    group, shake: 0, light,
    hide(): void { group.visible = false; light.intensity = 0; (fx as { shake: number }).shake = 0; },
    *textures() { yield* maps.values(); },
    update(age, centre, R, camera, seed, soft): void {
      cue(age);
      if (!(age >= 0 && age < EMERGE_END_S)) { fx.hide(); return; }
      group.visible = true;
      camera.getWorldQuaternion(camQ);
      right.set(1, 0, 0).applyQuaternion(camQ); up.set(0, 1, 0).applyQuaternion(camQ);
      const cx = centre.x, cz = centre.z, P = EMERGE_PHASES;
      let shake = 0;
      light.intensity = 0;
      const billboard = (m: Card, x: number, y: number, z: number, s: number, rot: number, aspect = 1): void => {
        m.position.set(x, y, z); m.quaternion.copy(camQ); m.rotateZ(rot); m.scale.set(s * aspect, s, 1);
      };
      const set = (m: Card, alpha: number, frame: number): void => {
        m.visible = alpha > .003; m.material.uniforms.alpha!.value = alpha; m.material.uniforms.frame!.value = frame;
      };
      const keep = (i: number, n: number): boolean => !soft || i < Math.ceil(n / 2);

      // Flash schedule and where each flash sits (inside the column: low and central for the charge's crack sparks).
      let strongest = -1, strongestK = 0;
      for (let i = 0; i < FLASHES.length; i++) {
        const f = FLASHES[i]!, a = rnd(i, seed) * Math.PI * 2, rr = R * (f.ground ? .55 : .1 + .32 * rnd(i + 40, seed));
        flashPos[i]!.set(cx + Math.cos(a) * rr, f.ground ? .3 : 2.4 + 3.6 * rnd(i + 80, seed), cz + Math.sin(a) * rr);
        const k = strobe(age, f.t, f.d) * f.k;
        flashNow[i] = k;
        if (k > strongestK) { strongestK = k; strongest = i; }
      }
      if (strongest >= 0) {
        light.pos.copy(flashPos[strongest]!); light.colour.setRGB(.85, .72, 1); light.intensity = 2.8 * strongestK; light.distance = 26;
        if (FLASHES[strongest]!.out) shake = Math.max(shake, .22 * strongestK);
      }

      // 1. Charge: the lava crack spreads out of the pit, electric scorch cracks crackle in it, a low rumble.
      const spread = 1 - (1 - smooth(age / .85)) ** 2;
      const crackFade = 1 - smooth((age - 4.4) / 1.4);
      crack.position.set(cx, .035, cz); crack.scale.setScalar(R * 3.3 * (.38 + .62 * spread));
      set(crack, .92 * smooth(age / .12) * crackFade, 0);
      const releaseAge = age - P.release;
      const glowPulse = age < P.release ? .45 + .25 * Math.sin(age * 11) : .9 * Math.max(0, 1 - releaseAge / 2.6);
      crackGlow.position.set(cx, .045, cz); crackGlow.scale.copy(crack.scale);
      set(crackGlow, glowPulse * smooth(age / .2) * crackFade, 0);
      let groundZap = 0;
      for (let i = 0; i < 3; i++) groundZap = Math.max(groundZap, flashNow[i]!);
      const zapLife = (age - .1) / 1.7;
      zap.position.set(cx, .055, cz); zap.scale.setScalar(R * 2.7); zap.rotation.z = seed * 1.7;
      set(zap, zapLife > 0 && zapLife < 1 ? (.18 + 1.1 * groundZap + .7 * Math.max(0, 1 - Math.abs(releaseAge) / .25)) * (1 - smooth((zapLife - .6) / .4)) : 0,
        Math.min(1, Math.max(0, zapLife)) * 30);
      if (age < P.release) shake = Math.max(shake, (.1 + .22 * smooth(age / P.release)) * (.65 + .35 * Math.sin(age * 23)));
      for (let i = 0; i < N_CREEP; i++) {
        const m = creep[i]!, t = age - (.05 + i * .1), a = i / N_CREEP * Math.PI * 2 + seed + .4;
        if (!keep(i, N_CREEP) || t < 0 || t > 1.5) { m.visible = false; continue; }
        const r = R * (.9 + .12 * rnd(i, seed)), s = 1.5 + 1.8 * t;
        billboard(m, cx + Math.cos(a) * r, .35 + s * .3 + t * .5, cz + Math.sin(a) * r, s, rnd(i + 9, seed) * 6 + t * .6);
        (m.material.uniforms.tint!.value as THREE.Color).copy(DUST).lerp(LAVA_GLOW, .25);
        set(m, .55 * smooth(t / .2) * (1 - smooth((t - .6) / .9)), 4 + rnd(i + 3, seed) * 20 + t * 9);
      }

      // 2. Release: the ground breaks, the earth burst erupts from the pit, a rock ring blasts outward, the camera kicks.
      if (releaseAge >= 0 && releaseAge < 1.4) {
        const s = R * 2.5, frame = 5 + releaseAge * 26;
        billboard(burst, cx, s * .26, cz, s, seed * .7);
        set(burst, smooth(releaseAge / .05) * (1 - smooth((frame - 17) / 9)), frame);
        const g = 1 - (1 - Math.min(1, releaseAge / .9)) ** 3;
        rocks.position.set(cx, .07, cz); rocks.scale.setScalar(R * (1.2 + 2.3 * g));
        set(rocks, .7 * (1 - smooth((releaseAge - .4) / .6)), Math.min(31, releaseAge / .95 * 31));
        if (releaseAge < .55) shake = Math.max(shake, .85 * (1 - releaseAge / .55) ** 2);
        if (releaseAge < .35 && 3 * (1 - releaseAge / .35) > light.intensity) {
          light.pos.set(cx, 1.5, cz); light.colour.setRGB(1, .55, .25); light.intensity = 3 * (1 - releaseAge / .35); light.distance = 22;
        }
      } else { burst.visible = false; rocks.visible = false; }

      // 3. Travel: the churning dust column rises from the pit (its puffs lit from within by the flashes).
      const settle = smooth((age - P.aftermath) / 2.5);
      const lit = (m: Card, base: THREE.Color, low: number): void => {
        const c = m.material.uniforms.tint!.value as THREE.Color;
        c.copy(base).lerp(LAVA_GLOW, .35 * low);
        let k = 0;
        for (let i = 3; i < FLASHES.length; i++) {
          if (flashNow[i]! <= 0) continue;
          k += flashNow[i]! / (1 + m.position.distanceToSquared(flashPos[i]!) / 36);
        }
        if (k > 0) c.r += FLASH_LIT.r * k * 2.4, c.g += FLASH_LIT.g * k * 2.4, c.b += FLASH_LIT.b * k * 2.4;
      };
      const thin = 1 - .7 * smooth((age - 2.4) / 1.2);
      for (let i = 0; i < N_COLUMN; i++) {
        const m = column[i]!, t = age - (P.travel - .03 + i * .05 + .04 * rnd(i, seed)), L = 3.6 + .8 * rnd(i + 1, seed);
        if (!keep(i, N_COLUMN) || t < 0 || t > L) { m.visible = false; continue; }
        const h = 2 + 6 * (i / (N_COLUMN - 1)) ** .8 * (.8 + .4 * rnd(i + 2, seed));
        const a = i * 2.39996 + seed + .25 * t, r = R * (.05 + .25 * rnd(i + 3, seed)) + R * .4 * (1 - Math.exp(-t * .8));
        const y = .6 + h * (1 - Math.exp(-t * 1.6)) - .7 * settle;
        const s = (4.6 + 3 * rnd(i + 4, seed)) * (.6 + .7 * (1 - Math.exp(-t * 1.2))) * (1 + .25 * settle);
        billboard(m, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, s, rnd(i + 5, seed) * 6.3 + (rnd(i + 6, seed) - .5) * 1.3 * t);
        lit(m, DUST, 1 - Math.min(1, y / 4));
        set(m, .86 * smooth(t / .18) * thin * (1 - smooth((t / L - .5) / .5)), rnd(i + 7, seed) * 24 + t * 8);
      }
      // ...while a ground cloud rolls outward around the pit (each puff turns the way it rolls).
      for (let i = 0; i < N_ROLL; i++) {
        const m = roll[i]!, t = age - (P.travel - .07 + .16 * rnd(i, seed)), L = 4.2 + rnd(i + 1, seed);
        if (!keep(i, N_ROLL) || t < 0 || t > L) { m.visible = false; continue; }
        // Two loose bands at random radii (no even ring of balls), still drifting slowly once the roll has spent itself.
        const a = i / N_ROLL * Math.PI * 2 + seed + .5 * (rnd(i + 2, seed) - .5);
        const r = R * .6 + R * (.55 + .7 * rnd(i + 6, seed)) * (1 - Math.exp(-t * 1.5)) + .3 * t;
        const s = (3.6 + 2.6 * rnd(i + 3, seed)) * (.75 + .6 * (1 - Math.exp(-t * 1.1)));
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        const side = Math.sign(tmp.set(Math.cos(a), 0, Math.sin(a)).dot(right)) || 1;
        billboard(m, x, .45 + s * .24 - .25 * settle, z, s, rnd(i + 4, seed) * 6.3 - side * 1.5 * (1 - Math.exp(-t * .9)));
        lit(m, DUST_ROLL, .5);
        set(m, .62 * smooth(t / .2) * (1 - smooth((t / L - .35) / .65)), rnd(i + 5, seed) * 24 + t * 7);
      }

      // 4. Impact: bolts inside the column, veiled by the dust in front; crawling arcs; three bolts break out of the edge.
      let innerSlot = 0, outSlot = 0;
      for (const m of inner) m.visible = false;
      for (const m of out) m.visible = false;
      for (const m of glow) m.visible = false;
      for (let i = 3; i < FLASHES.length; i++) {
        const k = flashNow[i]!;
        if (k <= 0) continue;
        const f = FLASHES[i]!, p = flashPos[i]!, x = (age - f.t) / f.d, frame = 8 + 14 * rnd(i, seed) + x * 4;
        if (innerSlot < N_INNER) {
          const m = inner[innerSlot++]!, H = 9 + 2.5 * rnd(i + 20, seed);
          // The bolt's ground fork sits at the pit floor; the column hides most of it.
          billboard(m, p.x, H * .5 - .5, p.z, H, (rnd(i + 21, seed) - .5) * .5, BOLT_ASPECT);
          set(m, Math.min(1, 1.05 * k), frame);
          if (innerSlot <= N_GLOW) {
            const gm = glow[innerSlot - 1]!;
            billboard(gm, p.x, p.y, p.z, 6 + 2 * rnd(i + 24, seed), rnd(i + 25, seed) * 6.3);
            (gm.material.uniforms.tint!.value as THREE.Color).copy(GLOW_TINT);
            set(gm, Math.min(1, .95 * k), 10 + rnd(i + 26, seed) * 30);
          }
        }
        if (f.out && outSlot < N_OUT) {
          const m = out[outSlot++]!, H = 9 + 2 * rnd(i + 22, seed), sideSign = outSlot % 2 === 0 ? -1 : 1;
          // Root inside the cloud, the branching tip breaking out sideways and up past the column's edge.
          const th = -sideSign * (.95 + .35 * rnd(i + 23, seed));
          const root = tmp.copy(p).addScaledVector(right, sideSign * R * .55);
          const tipX = -Math.sin(th), tipY = Math.cos(th);
          root.addScaledVector(right, tipX * H * .38).addScaledVector(up, tipY * H * .38);
          billboard(m, root.x, root.y, root.z, H, th, BOLT_ASPECT);
          set(m, Math.min(1, 1.8 * k), frame + 2);
        }
      }
      for (let i = 0; i < N_ARCS; i++) {
        const m = arcs[i]!, w = smooth((age - 1.1) / .25) * (1 - smooth((age - 3.1) / .6));
        if (!keep(i, N_ARCS) || w <= 0) { m.visible = false; continue; }
        const a = i * 2.1 + seed * 1.3 + age * .4, r = R * .3;
        billboard(m, cx + Math.cos(a) * r, 3 + 1.4 * i + .4 * Math.sin(age * 2 + i), cz + Math.sin(a) * r, 4, (i - 1) * .6, STRIP_ASPECT);
        const flick = Math.max(0, Math.sin(age * 31 + i * 2.3) * Math.sin(age * 17.3 + i));
        set(m, .5 * w * (.25 + flick + strongestK), (age * 24 + i * 16) % 47);
      }

      // 5. Aftermath: fading sparks drift up out of the settling dust, a few dying arcs flicker at the rim.
      for (let i = 0; i < N_MOTES; i++) {
        const m = motes[i]!, t = age - (2.4 + i * .22);
        if (!keep(i, N_MOTES) || t < 0 || t > 2.8) { m.visible = false; continue; }
        const a = i * 1.9 + seed, r = R * (.4 + .5 * rnd(i, seed));
        billboard(m, cx + Math.cos(a) * r, 1.2 + t * 1.3, cz + Math.sin(a) * r, 4.2 + 1.6 * rnd(i + 1, seed), Math.PI / 2 + .3 * (rnd(i + 2, seed) - .5), STRIP_ASPECT);
        set(m, .85 * smooth(t / .3) * (1 - smooth((t - 1.2) / 1.6)), (age * 18 + i * 9) % 47);
      }
      for (let i = 0; i < N_RIM_ARCS; i++) {
        const m = rimArcs[i]!, t = age - (2.9 + i * .35);
        if (!keep(i, N_RIM_ARCS) || t < 0 || t > 1.9) { m.visible = false; continue; }
        const a = seed * 2.3 + i * 2.6, r = R * .95;
        billboard(m, cx + Math.cos(a) * r, .7, cz + Math.sin(a) * r, 3, 0, STRIP_ASPECT);
        const flick = Math.max(0, Math.sin(age * 27 + i * 1.7));
        set(m, .45 * flick * (1 - t / 1.9), (age * 24 + i * 20) % 47);
      }

      (fx as { shake: number }).shake = soft ? 0 : shake;
    },
  };
  /** One-shot sounds on the continuous rise clock (never on a jump, e.g. the hidden warm-up pose). */
  function cue(age: number): void {
    if (age < prevAge) prevAge = Math.min(age, 0) - 1e-6;
    const from = prevAge;
    prevAge = age;
    if (age - from > .25) return;
    const crossed = (t: number): boolean => from < t && age >= t;
    if (crossed(0)) emitViewSound({ kind: "emerge", phase: "rumble", element: "earth" });
    if (crossed(EMERGE_PHASES.release)) emitViewSound({ kind: "emerge", phase: "burst", element: "earth" });
    for (const f of FLASHES) if (f.out && crossed(f.t)) emitViewSound({ kind: "emerge", phase: "thunder", element: "earth" });
  }
  return fx;
}
