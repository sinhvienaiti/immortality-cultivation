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
 * brightest pixels toward white (the bolt's hot core, the art's own shape); `desat` greys the art before the tint (round 2: the
 * earth burst's orange core becomes earth and dust, so dust and lightning stay the accent). */
const FRAGMENT = `uniform sampler2D atlas; uniform vec2 grid; uniform float frames; uniform float frame; uniform float alpha;
  uniform vec3 tint; uniform float keyed; uniform float core; uniform float desat; varying vec2 vUv;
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
    vec3 src = mix(ink.rgb, vec3(dot(ink.rgb, vec3(.3, .59, .11))), desat);
    vec3 rgb = src * tint + core * pow(m, 3.0);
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

/** Flash schedule (rise clock): t, duration, strength, whether a bolt escapes the cloud to the ground. The first three
 * crackle in the cracks during the charge. Round 2 (blind judges: "the whole cloud washes lavender in step"): irregular,
 * denser, with double strikes, each lighting one spot of the dust from inside. */
const FLASHES: readonly { t: number; d: number; k: number; out: boolean; ground: boolean }[] = [
  { t: .22, d: .07, k: .35, out: false, ground: true }, { t: .47, d: .06, k: .45, out: false, ground: true },
  { t: .66, d: .08, k: .6, out: false, ground: true },
  { t: 1.08, d: .1, k: .7, out: false, ground: false }, { t: 1.24, d: .14, k: 1, out: true, ground: false },
  { t: 1.31, d: .08, k: .7, out: false, ground: false }, { t: 1.52, d: .09, k: .6, out: false, ground: false },
  { t: 1.66, d: .12, k: .9, out: false, ground: false }, { t: 1.74, d: .07, k: .6, out: false, ground: false },
  { t: 1.93, d: .13, k: 1, out: true, ground: false }, { t: 2.12, d: .08, k: .55, out: false, ground: false },
  { t: 2.27, d: .11, k: .85, out: false, ground: false }, { t: 2.34, d: .07, k: .6, out: false, ground: false },
  { t: 2.52, d: .13, k: .95, out: true, ground: false }, { t: 2.76, d: .09, k: .6, out: false, ground: false },
  { t: 2.98, d: .12, k: .8, out: true, ground: false }, { t: 3.05, d: .07, k: .5, out: false, ground: false },
  { t: 3.34, d: .09, k: .5, out: false, ground: false }, { t: 3.7, d: .08, k: .4, out: false, ground: false },
  { t: 4.05, d: .07, k: .28, out: false, ground: false },
];
const FIRST_SKY = 3;

const N_COLUMN = 18, N_ROLL = 18, N_CREEP = 6, N_BURST = 3, N_INNER = 2, N_OUT = 2, N_GLOW = 4, N_ZAP = 3, N_ARCS = 3,
  N_GLITTER = 3, N_RIM_ARCS = 2, N_MOTES = 9;
/** Dust tints (linear multipliers on the grey Unity Labs puff): ash dark at the foot, top-lit near the crown, the lava's
 * under-glow, and the flash's violet where a strike lights the dust from inside. */
const DUST_FOOT = new THREE.Color(.82, .68, .54), DUST_TOP = new THREE.Color(1.22, 1.04, .86), DUST_ROLL = new THREE.Color(1.25, 1.07, .86);
const LAVA_GLOW = new THREE.Color(.5, .18, .05), FLASH_LIT = new THREE.Color(1.05, .85, 1.55);
const BOLT_TINT = new THREE.Color(1.4, 1.15, 1.6), ARC_TINT = new THREE.Color(1.1, .9, 1.6);
/** A small dust puff drawn additively in the flash colour: one patch of the cloud glowing from inside, dark at its edge. */
const GLOW_TINT = new THREE.Color(.85, .62, 1.45);
/** The earth burst, greyed and tinted earth-brown: rock and dust, not a fire core. */
const EARTH_TINT = new THREE.Color(.44, .36, .28);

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
        keyed: { value: blend === "keyed" ? 1 : 0 }, core: { value: 0 }, desat: { value: 0 },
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
  const tintOf = (m: Card): THREE.Color => m.material.uniforms.tint!.value as THREE.Color;
  // Ground layers draw before the dust (renderOrder 1); the dust, bolts and burst sort by depth among themselves (2), so a
  // bolt placed inside the column is veiled by the puffs nearer the camera: the lightning stays hidden inside the cloud.
  const crack = card("crack", "normal", "crack", true, 1);
  const crackGlow = card("crackGlow", "add", "crack-glow", true, 1);
  const zap = card("zap", "add", "zap-crack", true, 1);
  const rocks = card("rocks", "add", "rock-ring", true, 1);
  const bursts = many(N_BURST, (i) => card("burst", "keyed", `earth-burst-${i}`));
  const column = many(N_COLUMN, (i) => card("cloud", "normal", `dust-column-${i}`));
  const roll = many(N_ROLL, (i) => card("cloud", "normal", `dust-roll-${i}`));
  const creep = many(N_CREEP, (i) => card("cloud", "normal", `dust-creep-${i}`));
  const inner = many(N_INNER, (i) => card("bolt", "add", `bolt-inside-${i}`));
  const out = many(N_OUT, (i) => card("bolt", "add", `bolt-out-${i}`));
  const glow = many(N_GLOW, (i) => card("cloud", "add", `dust-glow-${i}`));
  const zaps = many(N_ZAP, (i) => card("zap", "add", `zap-inside-${i}`));
  const arcs = many(N_ARCS, (i) => card("arcs", "add", `arcs-inside-${i}`));
  const glitter = many(N_GLITTER, (i) => card("motes", "add", `glitter-${i}`));
  const rimArcs = many(N_RIM_ARCS, (i) => card("arcs", "add", `arcs-rim-${i}`));
  const motes = many(N_MOTES, (i) => card("motes", "add", `sparks-${i}`));
  for (const b of [...inner, ...out]) { b.material.uniforms.core!.value = .9; tintOf(b).copy(BOLT_TINT); }
  for (const z of zaps) { z.material.uniforms.core!.value = .5; tintOf(z).setRGB(1.3, 1.05, 1.5); }
  for (const a of [...arcs, ...rimArcs]) tintOf(a).copy(ARC_TINT);
  for (const g of glow) tintOf(g).copy(GLOW_TINT);
  for (const m of motes) tintOf(m).setRGB(1.35, 1.1, 1.75);
  for (const m of glitter) { m.material.uniforms.desat!.value = 1; tintOf(m).setRGB(.75, .62, 1.2); }
  for (const b of bursts) { b.material.uniforms.desat!.value = .85; tintOf(b).copy(EARTH_TINT); }
  tintOf(crackGlow).setRGB(.9, .38, .14);
  tintOf(zap).setRGB(1.15, .85, 1.25);
  rocks.material.uniforms.desat!.value = .7; tintOf(rocks).setRGB(.85, .72, .6);

  const light = { pos: new THREE.Vector3(), colour: new THREE.Color(), intensity: 0, distance: 24 };
  const camQ = new THREE.Quaternion(), right = new THREE.Vector3(), up = new THREE.Vector3(), tmp = new THREE.Vector3(), colTmp = new THREE.Color();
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

      // Flash schedule; each sky flash sits at one spot inside the dust (low and on the crack ring for the charge's sparks).
      let strongest = -1, strongestK = 0;
      for (let i = 0; i < FLASHES.length; i++) {
        const f = FLASHES[i]!, a = rnd(i, seed) * Math.PI * 2, rr = R * (f.ground ? .55 : .15 + .55 * rnd(i + 40, seed));
        flashPos[i]!.set(cx + Math.cos(a) * rr, f.ground ? .3 : 1.6 + 4.2 * rnd(i + 80, seed), cz + Math.sin(a) * rr);
        const k = strobe(age, f.t, f.d) * f.k;
        flashNow[i] = k;
        if (k > strongestK) { strongestK = k; strongest = i; }
      }
      if (strongest >= FIRST_SKY) {
        // The strike lights the heads and the ground around it (the boss's one shared point light, raised above the spot).
        light.pos.copy(flashPos[strongest]!).setY(flashPos[strongest]!.y + 2.5); light.colour.setRGB(.8, .68, 1);
        light.intensity = 6 * strongestK; light.distance = 30;
        if (FLASHES[strongest]!.out) shake = Math.max(shake, .22 * strongestK);
      }

      // 1. Charge: a pale lava crack spreads out of the pit, electric scorch cracks crackle in it (the accent), a rumble.
      const spread = 1 - (1 - smooth(age / .85)) ** 2;
      const releaseAge = age - P.release;
      const crackFade = 1 - smooth((age - 4.4) / 1.4);
      crack.position.set(cx, .035, cz); crack.scale.setScalar(R * 3.3 * (.38 + .62 * spread));
      set(crack, .5 * smooth(age / .12) * crackFade, 0);
      const glowPulse = age < P.release ? .28 + .1 * Math.sin(age * 11) : .38 * Math.max(0, 1 - releaseAge / 1.2);
      crackGlow.position.set(cx, .045, cz); crackGlow.scale.copy(crack.scale);
      set(crackGlow, glowPulse * smooth(age / .2) * crackFade, 0);
      let groundZap = 0;
      for (let i = 0; i < FIRST_SKY; i++) groundZap = Math.max(groundZap, flashNow[i]!);
      const zapLife = (age - .1) / 1.7;
      zap.position.set(cx, .055, cz); zap.scale.setScalar(R * 2.7); zap.rotation.z = seed * 1.7;
      set(zap, zapLife > 0 && zapLife < 1 ? (.22 + 1.2 * groundZap + .7 * Math.max(0, 1 - Math.abs(releaseAge) / .25)) * (1 - smooth((zapLife - .6) / .4)) : 0,
        Math.min(1, Math.max(0, zapLife)) * 30);
      if (age < P.release) shake = Math.max(shake, (.1 + .22 * smooth(age / P.release)) * (.65 + .35 * Math.sin(age * 23)));
      for (let i = 0; i < N_CREEP; i++) {
        const m = creep[i]!, t = age - (.05 + i * .1), a = i / N_CREEP * Math.PI * 2 + seed + .4;
        if (!keep(i, N_CREEP) || t < 0 || t > 1.5) { m.visible = false; continue; }
        const r = R * (.9 + .12 * rnd(i, seed)), s = 1.8 + 2.2 * t;
        billboard(m, cx + Math.cos(a) * r, .35 + s * .3 + t * .7, cz + Math.sin(a) * r, s, rnd(i + 9, seed) * 6 + t * .6);
        tintOf(m).copy(DUST_FOOT).lerp(LAVA_GLOW, .2);
        set(m, .7 * smooth(t / .2) * (1 - smooth((t - .6) / .9)), 4 + rnd(i + 3, seed) * 20 + t * 9);
      }

      // 2. Release: the ground breaks open; earth bursts (greyed rock and dust, staggered, tall) erupt from the pit, a rock
      // ring blasts outward, a short dust-coloured light kick, the strongest camera shake.
      for (let i = 0; i < N_BURST; i++) {
        const m = bursts[i]!, ra = releaseAge - i * .08;
        if (ra < 0 || ra > 1.2) { m.visible = false; continue; }
        const s = R * (i === 0 ? 2.4 : 1.7), a = seed * 2 + i * 2.4, off = i === 0 ? 0 : R * .38, frame = 5 + ra * 27;
        billboard(m, cx + Math.cos(a) * off, s * .34 + ra * 1.2, cz + Math.sin(a) * off, s, seed * .7 + i * .9, .82);
        set(m, (i === 0 ? 1 : .85) * smooth(ra / .05) * (1 - smooth((frame - 18) / 10)), frame);
      }
      if (releaseAge >= 0 && releaseAge < 1.2) {
        const g = 1 - (1 - Math.min(1, releaseAge / .9)) ** 3;
        rocks.position.set(cx, .07, cz); rocks.scale.setScalar(R * (1.2 + 2.4 * g));
        set(rocks, .5 * (1 - smooth((releaseAge - .4) / .6)), Math.min(31, releaseAge / .95 * 31));
        if (releaseAge < .55) shake = Math.max(shake, .85 * (1 - releaseAge / .55) ** 2);
        if (releaseAge < .09 && 1.6 > light.intensity) { light.pos.set(cx, 2, cz); light.colour.setRGB(1, .82, .62); light.intensity = 1.6; light.distance = 22; }
      } else rocks.visible = false;

      // 3. Travel: a churning dust column climbs out of the pit (dark foot, top-lit crown) while a ground cloud rolls outward.
      const settle = smooth((age - P.aftermath) / 2.5);
      const lit = (m: Card, base: THREE.Color): void => {
        const c = tintOf(m);
        c.copy(base);
        let k = 0;
        for (let i = FIRST_SKY; i < FLASHES.length; i++) {
          if (flashNow[i]! <= 0) continue;
          k += flashNow[i]! / (1 + m.position.distanceToSquared(flashPos[i]!) / 5);
        }
        if (k > 0) c.r += FLASH_LIT.r * k * 3, c.g += FLASH_LIT.g * k * 3, c.b += FLASH_LIT.b * k * 3;
      };
      const thin = 1 - .7 * smooth((age - 2.5) / 1.2);
      for (let i = 0; i < N_COLUMN; i++) {
        const m = column[i]!, t = age - (P.release + .02 + i * .05 + .04 * rnd(i, seed)), L = 3.6 + .8 * rnd(i + 1, seed);
        if (!keep(i, N_COLUMN) || t < 0 || t > L) { m.visible = false; continue; }
        const h = 2.5 + 7.5 * (i / (N_COLUMN - 1)) ** .8 * (.8 + .4 * rnd(i + 2, seed));
        const a = i * 2.39996 + seed + .35 * t, r = R * (.05 + .2 * rnd(i + 3, seed)) + R * (.3 + .25 * settle) * (1 - Math.exp(-t * .8));
        const y = .6 + h * (1 - Math.exp(-t * 2.2)) - 1.2 * settle;
        const s = (4 + 3.4 * rnd(i + 4, seed)) * (.55 + .75 * (1 - Math.exp(-t * 1.3))) * (1 + .3 * settle);
        billboard(m, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, s, rnd(i + 5, seed) * 6.3 + (rnd(i + 6, seed) - .5) * 1.6 * t);
        lit(m, colTmp.copy(DUST_FOOT).lerp(DUST_TOP, Math.min(1, Math.max(0, (y - .8) / 6))).lerp(LAVA_GLOW, .3 * Math.max(0, 1 - y / 2.5)));
        set(m, .88 * smooth(t / .15) * thin * (1 - smooth((t / L - .5) / .5)), rnd(i + 7, seed) * 30 + t * 9);
      }
      for (let i = 0; i < N_ROLL; i++) {
        const m = roll[i]!, t = age - (P.travel - .07 + .16 * rnd(i, seed)), L = 4.2 + rnd(i + 1, seed);
        if (!keep(i, N_ROLL) || t < 0 || t > L) { m.visible = false; continue; }
        // Loose bands at random radii and sizes (no even ring of balls), spreading on as the dust settles.
        const a = i / N_ROLL * Math.PI * 2 + seed + .6 * (rnd(i + 2, seed) - .5);
        const r = R * .6 + R * (.5 + .8 * rnd(i + 6, seed)) * (1 - Math.exp(-t * 1.5)) + .45 * t + 1.2 * settle;
        const s = (3 + 4 * rnd(i + 3, seed)) * (.75 + .6 * (1 - Math.exp(-t * 1.1)));
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        const side = Math.sign(tmp.set(Math.cos(a), 0, Math.sin(a)).dot(right)) || 1;
        billboard(m, x, .45 + s * .22 - .25 * settle, z, s, rnd(i + 4, seed) * 6.3 - side * 1.7 * (1 - Math.exp(-t * .9)));
        lit(m, DUST_ROLL);
        set(m, .6 * smooth(t / .2) * (1 - smooth((t / L - .35) / .65)), rnd(i + 5, seed) * 34 + t * 8);
      }

      // 4. Impact: each strike lights one patch of the dust from inside (an additive puff, a branching discharge behind
      // the nearer puffs); a tall bolt flickers deep in the column; the strongest strikes escape short and thick from the
      // cloud's edge down to the ground; arcs crawl and violet glitter hangs in the dust.
      let innerSlot = 0, outSlot = 0, glowSlot = 0, zapSlot = 0;
      for (const m of [...inner, ...out, ...glow, ...zaps]) m.visible = false;
      for (let i = FIRST_SKY; i < FLASHES.length; i++) {
        const k = flashNow[i]!;
        if (k <= 0) continue;
        const f = FLASHES[i]!, p = flashPos[i]!, x = (age - f.t) / f.d, frame = 8 + 14 * rnd(i, seed) + x * 4;
        if (glowSlot < N_GLOW) {
          const m = glow[glowSlot++]!;
          billboard(m, p.x, p.y, p.z, 2.6 + 1.2 * rnd(i + 24, seed), rnd(i + 25, seed) * 6.3);
          set(m, Math.min(1, 1.1 * k), 10 + rnd(i + 26, seed) * 40);
        }
        if (zapSlot < N_ZAP) {
          const m = zaps[zapSlot++]!;
          billboard(m, p.x, p.y, p.z, 4.2 + 1.8 * rnd(i + 27, seed), rnd(i + 28, seed) * 6.3);
          set(m, Math.min(1, 1.1 * k), 6 + 14 * rnd(i + 29, seed) + x * 3);
        }
        if (k > .45 && innerSlot < N_INNER) {
          const m = inner[innerSlot++]!, H = 5.5 + 1.5 * rnd(i + 20, seed);
          billboard(m, p.x, Math.max(H * .5 - .3, p.y), p.z, H, (rnd(i + 21, seed) - .5) * .6, BOLT_ASPECT * 1.2);
          set(m, Math.min(1, .8 * k), frame);
        }
        if (f.out && outSlot < N_OUT) {
          // Root in the cloud's edge, the bolt runs down to the ground just outside it (its fork splashes on the stone).
          const m = out[outSlot++]!, H = 7 + 1.5 * rnd(i + 22, seed), a = rnd(i + 23, seed) * Math.PI * 2, rr = R * (1 + .25 * rnd(i + 30, seed));
          billboard(m, cx + Math.cos(a) * rr, H * .5 - .6, cz + Math.sin(a) * rr, H, (rnd(i + 31, seed) - .5) * .35, BOLT_ASPECT * 1.5);
          set(m, Math.min(1, 1.6 * k), frame + 2);
        }
      }
      for (let i = 0; i < N_ARCS; i++) {
        const m = arcs[i]!, w = smooth((age - 1.05) / .25) * (1 - smooth((age - 3.3) / .6));
        if (!keep(i, N_ARCS) || w <= 0) { m.visible = false; continue; }
        const a = i * 2.1 + seed * 1.3 + age * .4, r = R * .35;
        billboard(m, cx + Math.cos(a) * r, 2.4 + 1.4 * i + .4 * Math.sin(age * 2 + i), cz + Math.sin(a) * r, 3.4, (i - 1) * .6, STRIP_ASPECT);
        const flick = Math.max(0, Math.sin(age * 31 + i * 2.3) * Math.sin(age * 17.3 + i));
        set(m, .55 * w * (.2 + flick + strongestK), (age * 24 + i * 16) % 47);
      }
      for (let i = 0; i < N_GLITTER; i++) {
        const m = glitter[i]!, w = smooth((age - .95) / .3) * (1 - smooth((age - 3.6) / .8));
        if (!keep(i, N_GLITTER) || w <= 0) { m.visible = false; continue; }
        const a = i * 2.3 + seed + age * .3, r = R * (.25 + .2 * i);
        billboard(m, cx + Math.cos(a) * r, 1.8 + 1.6 * i + age * .4, cz + Math.sin(a) * r, 4.5, Math.PI / 2 + i * .7, STRIP_ASPECT);
        set(m, .55 * w * (.6 + .4 * Math.sin(age * 9 + i)), (age * 20 + i * 15) % 47);
      }

      // 5. Aftermath: the dust sinks and spreads; sparks drift up out of it and fade; a few dying arcs flicker at the rim.
      for (let i = 0; i < N_MOTES; i++) {
        const m = motes[i]!, t = age - (2.3 + i * .16);
        if (!keep(i, N_MOTES) || t < 0 || t > 2.6) { m.visible = false; continue; }
        const a = i * 1.9 + seed, r = R * (.3 + .7 * rnd(i, seed));
        billboard(m, cx + Math.cos(a) * r, 1 + t * 1.4, cz + Math.sin(a) * r, 4 + 1.8 * rnd(i + 1, seed), Math.PI / 2 + .3 * (rnd(i + 2, seed) - .5), STRIP_ASPECT);
        set(m, .9 * smooth(t / .3) * (1 - smooth((t - 1.1) / 1.5)), (age * 18 + i * 9) % 47);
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
