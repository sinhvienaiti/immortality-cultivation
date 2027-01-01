/**
 * Crescent Barrage w1 in the game (owner 16/12/2026, "Đưa vào game"): five wide sweeps and a giant sixth, ported from
 * the approved lab version without redesign. Plan: docs/work/tasks/crescent-w1-ingame.md (parent repo).
 *
 * The sim owns every fact: when a sweep leaves and from where (crescent-launch), which foe it cut and when
 * (crescent-hit), which sweeps never fly (crescent-end, cancelled). This file only draws, on the sim's clock
 * (host.time), so a pause or a hit stop never parts the picture from the hits. Nothing here looks for foes.
 *
 * One root group per cast stands at the hero's feet, turned to the cast direction and scaled by sizePm; inside it the
 * lab's maths runs unchanged down its own -Z. Two casts may overlap (the long ground fire outlives a short cooldown);
 * a third takes over the oldest. Every seat shares the two.
 * Source: games/.wt-ic-lab-all/src/lab/crescent-barrage-v7.ts, cv=w1.
 */
import * as THREE from "three";
import type { BeastRef, SimEvent } from "../../content/types";
import { CardPool, CARD_FRAG, type CardAtlas, type Tint } from "./crescent-w1-cards";
import { bladeShapes, ease, fade, FAN_DEG, finalRun, finalWindup, groundBlaze, imprints, noise, out, platinum, rnd, sag, sat, sweepImprint,
  tau, vortexIn, Wave, type BladeShapes } from "./crescent-w1-parts";

type CrescentEvent = Extract<SimEvent, { type: "skill-fx" }>;

export const CRESCENT_W1_ROOT = "/assets/immortality-cultivation/fx/crescent-w1/";
/** The whole cast, seconds: six sweeps, then the giant's ground fire burns out. */
export const CRESCENT_W1_LIFE_S = 8.8;
export const CRESCENT_W1_CASTS = 2;
const TICKS = 60;
const REGULAR_WINDUP_S = .85;
/** The sim's launch comes within a tick of its time; a sweep this late was lost (a view attached mid-cast). */
const LOST_S = .25;

/** Runtime art, copied by scripts/copy-crescent-w1-assets.mjs. */
export const CRESCENT_W1_ART = {
  light: "light_01", star: "star_05", dot: "star_06", spark: "spark_05", dust: "smoke_01", slash: "slash_03", ink: "trace_06",
  pool: "d2-ground-glow", spray: "metal-cb-sparks.atlas", glitter: "metal-sparkle.atlas", wind: "wind-slash-arc.atlas",
  flash: "cut-flash-lens-0", lens: "cut-flash-lens-1", x0: "cut-flash-x-0", x1: "cut-flash-x-1", shard: "cut-shards",
  a: "shockring-a", b: "shockring-b", c: "shockring-c", d: "shockring-d", shine: "glint-white",
  crack: "crack-a-white", crackB: "crack-b-white", crackE: "crack-e-white", branch: "crack-f-white",
  smoke: "explosion-01-nofire.atlas", flame: "dragonhold-flame-trail.atlas", fire: "dragonhold-ground-fire.atlas",
} as const;
export type CrescentW1Art = keyof typeof CRESCENT_W1_ART;
/** Sampled as raw masks; everything else is sRGB art. */
const RAW: ReadonlySet<CrescentW1Art> = new Set<CrescentW1Art>(["ink", "flame", "fire"]);

const blue = [0.15, 0.7, 0.9] as const, pearl = [0.78, 0.89, 0.9] as const, grey = [0.41, 0.49, 0.58] as const;
const up = new THREE.Vector3(0, 1, 0), forward = new THREE.Vector3(0, 0, 1);
const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

export interface CrescentW1Host {
  readonly layer: THREE.Object3D;
  readonly camera: THREE.Camera;
  /** World seconds at this frame: (world.tick + alpha) / 60. */
  time: number;
  /** Where the seat's casting hand and feet are drawn now, world metres. */
  hand(seat: number, out: THREE.Vector3): void;
  feet(seat: number, out: THREE.Vector3): void;
  /** Body centre of a drawn foe; false once it is gone. */
  locate?(ref: BeastRef, out: THREE.Vector3): boolean;
  light(at: THREE.Vector3, gain: number): void;
  /** Hit stop (ms) and screen shake (px at 1080p), the lab's numbers. */
  slam(seat: number, ms: number, px: number): void;
  reduced(): boolean;
  /** Uploads the images and compiles `object`'s materials while the match prepares. */
  warm?(object: THREE.Object3D, textures: readonly THREE.Texture[]): Promise<void> | void;
}

// ---- Card looks (fragment shaders over the shared card, one program each) ----

const paint = (code: string): string => CARD_FRAG.replace("vec3 rgb =", code + " vec3 rgb =");
const WHITE = "c.rgb=vec3(max(c.r,max(c.g,c.b)));";
const PLAIN_FRAG = paint(WHITE);
const HALO_FRAG = paint(WHITE + " c.a=pow(max(0.,c.a),.58); c.rgb=sqrt(c.rgb);");
const FLOOR_HALO_FRAG = paint(WHITE + " c.a=pow(max(0.,c.a),.31); c.rgb=pow(c.rgb,vec3(.28));");
const SMOKE_FRAG = paint("float l=max(c.r,max(c.g,c.b)); c.a*=smoothstep(.0005,.014,l); c.rgb=vec3(.015+1.85*sqrt(l));");
// The cut flash: its own alpha makes a steel-blue shade hugging the cut, the hot line inside stays thinner than it.
const FLASH_FRAG = `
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
// Cracks are painted light on black: the reveal radius (tint.x) opens them in place, tint.y is the heat left.
const CRACK_FRAG = `
  uniform sampler2D uMap;
  varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
  void main(){
    float front=1.-smoothstep(vTint.x,vTint.x+.075,length(vUv-.5));
    float seam=texture2D(uMap,vUv).r;
    float lip=texture2D(uMap,vUv+vec2(.004,-.005)).r;
    float rim=smoothstep(.025,.38,lip)*(1.-smoothstep(.25,.8,seam));
    float heat=vTint.y, ash=smoothstep(.34,.94,seam);
    float glow=max(heat*smoothstep(.045,.5,seam),rim*sqrt(heat));
    vec3 color=mix(vec3(.15,.19,.24),vec3(.85,.88,.9),glow);
    gl_FragColor=vec4(color,vAlpha*front*max(.32*ash,glow));
  }`;
// Streaks: +V runs to the tip, and only the tip passes the bloom threshold.
const STREAK_FRAG = `
  uniform sampler2D uMap; varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
  void main(){
    float u=1.-vUv.y,x=vUv.x-.5,y=.49+.44*u;
    float body=texture2D(uMap,vec2(.5+.32*x,y)).a;
    float edge=texture2D(uMap,vec2(.5+1.6*x,y)).a;
    float vein=texture2D(uMap,vec2(.5+2.*(x-.15*u),y)).a;
    float head=1.-smoothstep(.04,.36,u);
    float mask=smoothstep(0.,.06,u)*(1.-smoothstep(.63,1.,u))*smoothstep(.0,.17,.5-abs(x));
    vec3 c=vTint*(body*.78+.24*vein)+vec3(.98,.99,1.)*edge*edge*(.1+3.8*head);
    gl_FragColor=vec4(c,vAlpha*mask);
  }`;
const CONE_FRAG = noise + `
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
    vec3 c=mix(vec3(.13,.49,.89),vec3(.5,.72,.84),u)*(.77+.23*body);
    gl_FragColor=vec4(c+.37*edge*edge,vAlpha*a*(.42+.34*r+.24*detail));
  }`;

interface CardSpec { readonly art: CrescentW1Art; readonly n: number; readonly order: number; readonly normal?: true; readonly atlas?: CardAtlas; readonly frag?: string }
const CARDS = {
  hand: { art: "light", n: 512, order: 13 }, star: { art: "star", n: 512, order: 13 }, dot: { art: "dot", n: 512, order: 13 },
  spark: { art: "spark", n: 2048, order: 13 }, dust: { art: "dust", n: 512, order: 6, normal: true }, slash: { art: "slash", n: 512, order: 13 },
  pool: { art: "pool", n: 512, order: 4 }, spray: { art: "spray", n: 512, order: 13, atlas: { cols: 8, rows: 4, frames: 24 } },
  glitter: { art: "glitter", n: 512, order: 13, atlas: { cols: 8, rows: 8, frames: 48 } }, wind: { art: "wind", n: 512, order: 13, atlas: { cols: 8, rows: 8, frames: 39 } },
  flash: { art: "flash", n: 512, order: 15, normal: true, frag: FLASH_FRAG }, lens: { art: "lens", n: 512, order: 13 },
  x0: { art: "x0", n: 512, order: 13 }, x1: { art: "x1", n: 512, order: 13 }, shard: { art: "shard", n: 512, order: 13 },
  a: { art: "a", n: 512, order: 13 }, b: { art: "b", n: 512, order: 13 }, c: { art: "c", n: 512, order: 13 }, d: { art: "d", n: 512, order: 13 },
  shine: { art: "shine", n: 512, order: 13 }, halo: { art: "light", n: 512, order: 4, frag: HALO_FRAG },
  smoke: { art: "smoke", n: 512, order: 6, normal: true, atlas: { cols: 5, rows: 5, frames: 25 }, frag: SMOKE_FRAG },
  floorHalo: { art: "light", n: 96, order: 4, frag: FLOOR_HALO_FRAG }, floorDust: { art: "dust", n: 96, order: 7 }, floorStar: { art: "star", n: 96, order: 7 },
  crack: { art: "crack", n: 96, order: 3, normal: true, frag: CRACK_FRAG }, crackB: { art: "crackB", n: 96, order: 3, normal: true, frag: CRACK_FRAG },
  crackE: { art: "crackE", n: 96, order: 3, normal: true, frag: CRACK_FRAG }, branch: { art: "branch", n: 96, order: 3, normal: true, frag: CRACK_FRAG },
  cone: { art: "ink", n: 10, order: 14, frag: CONE_FRAG }, speed: { art: "ink", n: 48, order: 14, frag: STREAK_FRAG }, chips: { art: "ink", n: 1024, order: 14, frag: STREAK_FRAG },
  twinkle: { art: "star", n: 12, order: 14, frag: CARD_FRAG }, fall: { art: "star", n: 24, order: 14, frag: CARD_FRAG }, heel: { art: "dust", n: 5, order: 6, normal: true, frag: CARD_FRAG },
} as const satisfies Record<string, CardSpec>;
type CardKey = keyof typeof CARDS;

/** Images and blade shapes both casts share. */
interface Kit { readonly maps: Record<CrescentW1Art, THREE.Texture>; readonly rimStar: THREE.Texture; readonly shapes: BladeShapes }

interface Impact { t: number; giant: boolean; crack: number; flash: number; x: number; y: number; z: number; big: boolean; angle: number; key: number }

/** One cast, start to the last ember. */
class CastView {
  readonly root = new THREE.Group();
  active = false;
  seat = -1;
  castId = -1;
  castTick = 0;
  private readonly waves: Wave[];
  private readonly cards: Record<CardKey, CardPool>;
  private readonly pools: CardPool[];
  private readonly gather: ReturnType<typeof vortexIn>;
  private readonly imprint: ReturnType<typeof sweepImprint>;
  private readonly blaze: ReturnType<typeof groundBlaze>;
  private readonly impacts: Impact[] = Array.from({ length: 512 }, () => ({ t: -10, giant: false, crack: 0, flash: -10, x: 0, y: 0, z: 0, big: false, angle: 0, key: 0 }));
  private hitCount = 0;
  private nextFlash = 0;
  private clock = 0;
  private scale = 1;
  private reduced = false;
  /** The hero's feet now, and the camera's turn, both in the cast's frame. */
  private readonly origin = new THREE.Vector3();
  private readonly view = new THREE.Quaternion();
  private readonly heading = new THREE.Quaternion();
  private readonly hand = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly world = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly seam: [number, number, number] = [0, 0, 0];

  constructor(private readonly host: CrescentW1Host, kit: Kit, index: number) {
    const { root } = this, { maps } = kit;
    root.name = `crescent-barrage-w1-${index}`; root.visible = false;
    host.layer.add(root);
    this.waves = FAN_DEG.map((_, i) => new Wave(i, kit.shapes, maps.ink, kit.rimStar, maps.flame));
    for (const w of this.waves) root.add(w.group);
    this.cards = Object.fromEntries((Object.entries(CARDS) as [CardKey, CardSpec][]).map(([key, spec]) =>
      [key, new CardPool(root, key, spec.n, spec.normal ? "normal" : "add", maps[spec.art], pearl, spec.order, spec.atlas, spec.frag ?? PLAIN_FRAG)])) as Record<CardKey, CardPool>;
    this.cards.cone.mesh.material.uniforms.age = { value: 0 };
    this.pools = Object.values(this.cards);
    const giant = this.waves[5]!;
    this.gather = vortexIn(maps.ink);
    this.imprint = sweepImprint(giant, maps.ink, maps.crackB, maps.branch);
    this.blaze = groundBlaze(giant, maps.fire);
    root.add(this.gather, this.imprint.mesh, this.blaze.mesh);
  }

  begin(e: CrescentEvent): void {
    this.clear();
    const c = e.crescent!, { root } = this;
    this.seat = e.seat; this.castId = c.castId; this.castTick = c.castTick;
    this.scale = Math.max(.05, c.sizePm / 1000);
    root.position.set(e.x, 0, e.z);
    root.rotation.set(0, Math.atan2(-c.dirX1e6, -c.dirZ1e6), 0);
    root.scale.setScalar(this.scale);
    root.updateMatrixWorld(true);
    // View-space and world-space offsets in two shaders do not pass through the root's scale.
    this.gather.material.uniforms.unit!.value = this.blaze.mesh.material.uniforms.unit!.value = this.scale;
    this.active = root.visible = true;
  }

  launch(e: CrescentEvent): void {
    const w = this.waves[e.crescent!.shot];
    if (!w || w.launched || w.cancelled) return;
    this.host.hand(this.seat, w.hand);
    w.hand.set(e.x, w.hand.y, e.z);
    this.root.worldToLocal(w.hand);
    w.launched = true;
    this.host.slam(this.seat, 0, w.giant ? 14 : 2);
  }

  /** The sim's word on who was cut; the foe's body only lends its drawn height. */
  hit(e: CrescentEvent): void {
    const c = e.crescent!, w = this.waves[c.shot];
    if (!w || !c.beast) return;
    const at = this.world.set(e.toX, .9, e.toZ);
    if (this.host.locate?.(c.beast, at)) at.set(e.toX, at.y, e.toZ);
    this.root.worldToLocal(at);
    const hit = this.impacts[this.hitCount++ % this.impacts.length]!, t = (e.tick - this.castTick) / TICKS;
    w.hits += 1;
    hit.crack = 0;
    if (w.cracks < 4 && !this.impacts.some(a => a.crack > 0 && a.t >= w.t0 - 1e-6 && Math.hypot(a.x - at.x, a.z - at.z) < 3.4)) hit.crack = ++w.cracks;
    hit.giant = w.giant; hit.t = t; hit.x = at.x; hit.y = at.y; hit.z = at.z;
    // Only the flash waits its turn; in a crowd, foes past the queue still take sparks at once.
    hit.flash = -10;
    if (this.nextFlash <= t + 0.06) {
      hit.flash = Math.max(t, this.nextFlash);
      this.nextFlash = hit.flash + 0.032 + 0.012 * rnd(c.beast.slot);
    }
    hit.angle = w.angle;
    hit.key = c.beast.slot + w.index * 89;
    hit.big = w.hits === 1 || w.hits % 3 === 0;
    if (w.hits === 1) this.host.slam(this.seat, w.giant ? 70 : 50, w.giant ? 12 : 4);
  }

  cancel(shot: number): void {
    const w = this.waves[shot];
    if (!w || w.launched) return;
    w.cancelled = true;
    if (w.giant) this.gather.visible = false;
  }

  clear(): void {
    this.active = this.root.visible = false;
    this.seat = this.castId = -1;
    this.clock = this.nextFlash = this.hitCount = 0;
    for (const w of this.waves) w.reset();
    for (const hit of this.impacts) { hit.t = -10; hit.crack = 0; }
    for (const pool of this.pools) pool.clear();
    this.gather.visible = this.imprint.mesh.visible = this.blaze.mesh.visible = false;
  }

  dispose(): void {
    this.clear();
    for (const pool of this.pools) pool.dispose();
    this.root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose();
    });
    this.gather.dispose();
    this.root.removeFromParent();
  }

  // ---- Frame ----

  update(): void {
    if (!this.active) return;
    const t = this.clock = this.host.time - this.castTick / TICKS;
    const last = this.waves[5]!;
    if (t >= CRESCENT_W1_LIFE_S || t < -1 || this.spent(t)) { this.clear(); return; }
    this.reduced = this.host.reduced();
    this.view.copy(this.heading.copy(this.root.quaternion).invert()).multiply(this.host.camera.quaternion);
    for (const pool of this.pools) pool.begin();
    if (!last.launched) { this.host.feet(this.seat, this.origin); this.origin.y = 0; this.root.worldToLocal(this.origin); }
    for (const w of this.waves) {
      if (w.cancelled) continue;
      const s = t - w.t0;
      if (!w.launched) {
        if (s > LOST_S) { this.cancel(w.index); continue; }
        // The hand gathers before the first sweep and, harder, before the giant.
        if (w.index === 0) this.charge(Math.min(REGULAR_WINDUP_S, Math.max(0, t)));
        else if (w.giant && s >= -finalWindup) this.charge(.85 * (1 + Math.min(0, s) / finalWindup), true);
        continue;
      }
      const age = Math.max(0, s);
      if (w.giant && s < .48) this.exhaust(w, age);
      if (s < 0.26) this.release(w, age);
      if (s < (w.giant ? w.end + 1.2 : 2.39)) this.renderWave(w, age);
      else w.group.visible = false;
    }
    this.hitFx();
    if (last.launched) {
      const age = Math.max(0, t - last.t0), { gather } = this;
      gather.visible = age < .095;
      gather.material.uniforms.power!.value = 1;
      gather.material.uniforms.gain!.value = (this.reduced ? .62 : .9) * fade(age, 0, .07);
      gather.scale.x = 1 - .55 * out(age / .095);
      this.finishSweep(last, age);
    } else this.gather.scale.x = 1;
    for (const pool of this.pools) pool.end();
  }

  /** Every remaining sweep was called off: done once the last one that flew has faded. */
  private spent(t: number): boolean {
    let end = 0;
    for (const w of this.waves) {
      if (w.launched) end = w.giant ? CRESCENT_W1_LIFE_S : w.t0 + w.end + 1.5;
      else if (!w.cancelled) return false;
    }
    return t > end;
  }

  private light(at: THREE.Vector3, gain: number): void {
    this.host.light(this.root.localToWorld(this.world.copy(at)), gain);
  }
  private plane(key: CardKey, p: THREE.Vector3, width: number, height: number, alpha: number, angle: number, frame = 0, tint: Tint = blue): void {
    const pool = this.cards[key];
    this.q.setFromAxisAngle(up, angle).multiply(flat);
    pool.plane(p, this.q, width, alpha, frame, tint, (height * pool.aspect) / width);
  }
  private stroke(pool: CardPool, p: THREE.Vector3, angle: number, width: number, length: number, a: number, tint: Tint = pearl): void {
    this.q.setFromAxisAngle(up, -angle).multiply(flat);
    pool.plane(p, this.q, width, a, 0, tint, length * pool.aspect / width);
  }

  // ---- Charge ----

  private charge(t: number, finishing = false): void {
    const c = this.cards, p = this.p, h = this.hand, view = this.view;
    this.host.hand(this.seat, h); this.root.worldToLocal(h);
    const a = sat(t / 0.6);
    if (finishing) {
      // Both sides pull back into the hilt, leaving one bright horizontal slit right before the strike.
      const u = sat(t / .85), strength = this.reduced ? .48 : 1, { gather } = this;
      gather.visible = true;
      gather.position.copy(h);
      gather.material.uniforms.power!.value = u;
      gather.material.uniforms.lift!.value = h.y;
      gather.material.uniforms.gain!.value = (this.reduced ? .6 : 1) * ease(u / .16) * (.68 + .42 * u);
      for (let j = 0; j < 42; j++) {
        const phase = (u * 1.48 + rnd(320 + j)) % 1;
        const side = j % 2 ? 1 : -1, f = (1 - phase) ** 1.6;
        const d = .43 + f * (6 + 6 * rnd(j + 11));
        const alpha = Math.sin(Math.PI * phase) * strength * (ease(u / .34) * (.54 + u));
        p.set(h.x + side * d, h.y + f * (rnd(j + 33) * 2 - .8), h.z + f * (rnd(j) * 4 - 2));
        p.z -= .52;
        this.stroke(c.speed, p, -side * Math.PI / 2, .23 + .27 * rnd(j), 1 + 2 * f, .84 * alpha, blue);
        c.star.billboard(view, p, .64, .78 * alpha, 0, j, pearl);
      }
      this.plane("flash", p.set(h.x, h.y, h.z - .48), 11 - 6.5 * ease(u), .8, .42 * strength * ease((u - .18) / .83), 0, 0, blue);
      this.plane("halo", p.copy(this.origin).setY(.07), 11, 5, .61 * strength * ease(u), 0);
      h.z -= .5;
    }
    c.hand.billboard(view, h, 2, 0.8 * a, 0, 0, blue);
    c.star.billboard(view, h, 1.6, 0.72 * a);
    c.pool.ground(p.copy(this.origin).setY(0.05), 3, 0.3 * a, 0, 0, blue);
    const power = (this.reduced ? .52 : 1) * (finishing ? .92 : 1);
    const pull = ease(t / .85);
    // Two rings of air close on the hand out of step; the sixth squeezes faster and wider.
    for (let j = 0; j < 2; j++) {
      const u = ease((t - j * .17) / (.85 - j * .17));
      const radius = (finishing ? 7.6 : 5.4) * (1 - u) + 1.4;
      const intensity = power * Math.sin(Math.PI * u);
      c.b.billboard(view, h, radius, .39 * intensity, 0, j + u, blue);
      this.q.copy(view).multiply(this.spin.setFromAxisAngle(forward, (j ? -1 : 1) * (.52 - .38 * u)));
      c.slash.plane(h, this.q, radius, .8 * intensity, 0, pearl, .42);
    }
    c.shine.billboard(view, h, (finishing ? 4.1 : 3) * a, power * pull, 0, -.38 + pull * .58, pearl);
    this.light(h, 1.52 * power * pull);
    for (let i = 0; i < 36; i++) {
      const s = sat((t - 0.24 * rnd(i + 6)) / 0.6), r = 3 * (1 - s), az = i * 2.4;
      p.set(h.x + r * Math.cos(az), h.y + r * rnd(i + 1), h.z + r * Math.sin(az));
      c.dot.billboard(view, p, .43 + .41 * rnd(i), .6 * Math.sin(s * Math.PI) ** .45);
    }
  }

  // ---- Release ----

  /** The giant's recoil: air and dust thrown back past the hero's heels. */
  private exhaust(w: Wave, s: number): void {
    const c = this.cards, p = this.p, at = w.hand, gain = 1 - ease((s - .064) / .24), q = out(s / .25);
    c.cone.mesh.material.uniforms.age!.value = s;
    for (const [i, offset] of [-.63, -.47, -.34, -.16, -.08, .055, .22, .32, .53, .61].entries()) {
      const angle = w.angle + Math.PI + offset * 1.55, len = (4 + 2 * rnd(i + 37)) * (.75 + .25 * out(s / .08));
      const dx = Math.sin(angle), dz = -Math.cos(angle);
      p.set(at.x + dx * len * .5, .34 + .13 * rnd(i), at.z + dz * len * .5);
      this.stroke(c.cone, p, angle, 1.08 + .32 * rnd(i + 23), len, gain * .24);
      if (i % 2 === 0) c.heel.billboard(this.view, p.set(at.x + dx * q * 2, .14, at.z + dz * q * 2), 1.1 + q, .38 * q * gain, 0, i + s, grey);
    }
    for (let i = 0; i < 24; i++) {
      const b = w.angle + Math.PI + 1.3 * (rnd(i + 53) - .5), d = (.65 + 3.5 * rnd(i + 21)) * (.64 + .46 * q);
      p.set(at.x + d * Math.sin(b), .12 + (.38 + .66 * rnd(i)) * (1 - s / .48), at.z - d * Math.cos(b));
      c.fall.billboard(this.view, p, .23 + .37 * rnd(i + 42), gain * (.6 + .38 * Math.sin(i + s * 29)), 0, i + s * 3);
    }
  }
  private release(w: Wave, s: number): void {
    const c = this.cards, h = w.hand, p = this.p, a = 1 - s / 0.26;
    if (s < 0.1) {
      const b = 1 - s / 0.1, pulse = this.reduced ? .6 : 1;
      c.star.billboard(this.view, h, 1.35, 0.9 * b);
      this.q.setFromAxisAngle(up, -w.angle).multiply(flat);
      c.flash.plane(h, this.q, w.giant ? 13 + 7 * out(s / .1) : 3.3 + 2.4 * out(s / .1), pulse * b, 0, pearl, w.giant ? .21 : .62);
      c.shine.billboard(this.view, h, 2.2, pulse * b, 0, -w.angle, pearl);
      this.plane("spray", p.set(h.x + w.dx, h.y, h.z + w.dz), 3.4, 1.3, 0.75 * b, Math.PI / 2 - w.angle, 3 + s * 180);
    }
    c.b.ground(h, 0.5 + 2.9 * out(1 - a), 0.82 * a, 0, 0, blue);
    c.pool.ground(p.set(h.x, .06, h.z), 3, 0.35 * a, 0, 0, blue);
  }

  // ---- Travel ----

  private renderWave(w: Wave, s: number): void {
    const { end, giant, tip } = w, run = Math.min(end, s), d = w.distance(run), width = w.widthAt(run);
    const gone = giant ? ease((end - s) / .26) : sat((end - s) / 0.12);
    const newest = giant || s < REGULAR_WINDUP_S;
    const height = giant ? .16 : .31, y = height + (w.hand.y - height) * (1 - out(s / .13));
    tip.set(w.hand.x + w.dx * (0.5 + d), y, w.hand.z + w.dz * (0.5 + d));
    w.group.visible = s < end + 1.2;
    w.group.position.copy(tip);
    const behind = w.behind = Math.max(.01, .5 + d), clock = this.clock;

    w.shell.uniforms.amp.value = .1872;
    w.body.uniforms.amp.value = newest ? (giant ? 4.25 : 5) : .5;
    for (const part of [w.body, w.shell]) {
      part.mesh.visible = gone > 0;
      part.mesh.scale.setScalar(width + (part === w.shell ? 0.86 : 0));
      part.uniforms.time.value = clock;
      part.uniforms.fade.value = gone;
    }
    for (const part of [w.fire.ribbon, w.fire.cards]) {
      part.mesh.visible = gone > 0 && (giant || clock < 5.1);
      part.uniforms.amp.value = width;
      part.uniforms.time.value = clock;
      part.uniforms.fade.value = gone * ease(s / .09) * (newest ? 1 : .32) * (this.reduced ? .21 : .39);
    }
    const jets = ease((behind - 2) / 4) * ease((end - s) / (giant ? .43 : .32)) * (this.reduced ? .58 : 1);
    for (const part of [w.fan.backdropGlow, w.fan.backdropStrokes, w.fan.backdropShear]) {
      part.mesh.visible = jets > 0;
      part.uniforms.time.value = s;
      part.uniforms.mode.value = behind;
      part.uniforms.amp.value = width;
      part.uniforms.fade.value = jets;
    }
    w.flow.update(w, run, d, behind, gone * (newest ? 1 : 0.38), age => w.distance(age), 1.16);
    const body = newest ? gone * ease((behind - 2) / 5) : 0;
    w.tail.mesh.visible = body > 0;
    w.tail.uniforms.time.value = run;
    w.tail.uniforms.amp.value = width;
    w.tail.uniforms.mode.value = behind;
    w.tail.uniforms.fade.value = body;
    if (body > 0) this.tailGlints(w, s, width, behind, body);
    this.floorSweep(w, s, end);
    for (const [i, echo] of w.echoes.entries()) {
      const age = s - 0.045 * (i + 1);
      echo.mesh.visible = age >= 0 && s < end && (giant || i < 3);
      if (!echo.mesh.visible) continue;
      echo.uniforms.amp.value = w.strengths[i]!;
      echo.mesh.position.z = d - w.distance(age);
      echo.mesh.scale.setScalar(w.widthAt(age));
      echo.uniforms.fade.value = gone;
      echo.uniforms.time.value = clock - 0.045 * (i + 1);
    }
    if (s < end && newest) this.light(this.p.copy(tip).setY(1.05), 2);
    if (giant) this.speedLines(w, s, end);
    this.shed(w, s, end);
  }
  /** Light on the floor near the edge and behind the energy body, left where the blade was (never dragged along). */
  private floorSweep(w: Wave, s: number, end: number): void {
    const p = this.p, c = this.cards, gain = this.reduced ? .52 : 1;
    for (let j = -4; j <= 4; j++) {
      const f = j * .204, side = Math.sign(f), at = Math.min(end, s - .066 - .081 * (1 - Math.abs(f)));
      if (at <= 0) continue;
      const width = w.widthAt(at), along = .5 + w.distance(at) - width * sag(f);
      const a = ease((along - 1) / 2.8) * gain * fade(s, end - .04, .32);
      if (a <= 0) continue;
      const x = f * width * .5;
      p.set(w.hand.x + w.dx * along - w.dz * x, .065, w.hand.z + w.dz * along + w.dx * x);
      this.q.setFromAxisAngle(up, -w.angle - .86 * f).multiply(flat);
      c.floorHalo.plane(p, this.q, 7.2, .33 * a, 0, pearl, .41);
      if (!side) continue;
      for (let h = 0; h < 4; h++) {
        const seed = 13 * j + 37 * h + 23 * w.index, age = (s + .51 * rnd(seed)) % .51, birth = s - age;
        if (birth < .08 || birth > end) continue;
        const u = age / .51, chord = w.widthAt(birth), z = .5 + w.distance(birth) - chord * sag(f);
        if (z < 2.1) continue;
        const flank = f * chord * .5 + side * (out(u) * 1.85 + .62 * rnd(seed + 2));
        p.set(w.hand.x + w.dx * z - w.dz * flank, .081 + u * (1 - u) * rnd(seed + 5), w.hand.z + w.dz * z + w.dx * flank);
        const light = Math.sin(Math.PI * u) * gain;
        if (h === 0) c.floorDust.ground(p, 1.2 + 2 * u, .12 * light, 0, seed + u, grey);
        else c.floorStar.billboard(this.view, p, .28 + .55 * rnd(seed + 4), .86 * light, 0, 0, pearl);
      }
    }
  }
  /** Sparks, glints and peeled wind left along the edge. */
  private shed(w: Wave, s: number, end: number): void {
    const c = this.cards, p = this.p, view = this.view, rate = w.giant ? 194 : 116;
    for (let j = 0; j < 44; j++) {
      const born = (end * (j + rnd(j + w.index))) / 44, age = s - born, life = 0.3 + 0.3 * rnd(j + 60);
      if (age < 0 || age > life) continue;
      const u = rnd(j + 211 * w.index) - 0.5, x = u * w.widthAt(born) * 0.75;
      const z = w.distance(born) - 0.58 - w.widthAt(born) * sag(u * 1.5);
      p.set(w.hand.x + w.dx * z - w.dz * x, 0.09 + 0.62 * (1 - age / life), w.hand.z + w.dz * z + w.dx * x);
      c.star.billboard(view, p, 0.35 + 0.54 * rnd(j + 10), 0.89 * Math.sin((Math.PI * age) / life), 0, j, platinum);
    }
    for (let i = Math.max(0, Math.floor((s - 0.65) * rate)); i <= Math.min(s, end) * rate; i++) {
      const born = i / rate, age = s - born, id = i + 37 + w.index * 199, k = rnd(id);
      const width = w.widthAt(born), u = 2 * k - 1, x = width * 0.5 * u, z = w.distance(born) + 0.5 - width * sag(u);
      const px = w.hand.x + w.dx * z - w.dz * x, pz = w.hand.z + w.dz * z + w.dx * x;
      if (age < 0.25) {
        const a = 1 - age * 4, len = 0.12 + (0.28 + 0.5 * rnd(id + 1)) * a;
        p.set(px + u * age * 4, 0.45 + age * rnd(id + 3) * 4, pz + age * 4);
        this.plane("spark", p, len * 0.78, len, 0.7 * a, -w.angle + u * 0.72, 0, pearl);
        c.dot.billboard(view, p, 0.36, 0.68 * a);
      }
      if (i % 6 === 0 && age < 0.28) {
        p.set(px, 0.54, pz);
        c.glitter.billboard(view, p, 1.6, 0.65, age * 165);
        c.shine.billboard(view, p, 1.35, 0.63 * Math.sin(age * 11), 0, k);
      }
      if (i % 14 === 0 && age < 0.65) {
        const side = i % 28 ? 1 : -1;
        p.set(w.hand.x + w.dx * z + side * (width * 0.52 + age), 0.19, w.hand.z + w.dz * z - age * 4);
        this.plane(i % 42 ? "wind" : "slash", p, 3 + 1.5 * k, 1.45, 0.48 * Math.sin(age * 4.82), Math.PI / 2 - w.angle, age * 58, platinum);
      }
    }
  }
  private tailGlints(w: Wave, s: number, width: number, length: number, gain: number): void {
    for (let i = 0; i < 36; i++) {
      const k = i + 43 * w.index, u = (s - rnd(k) * 0.43) / (0.3 + 0.3 * rnd(k + 75));
      if (u <= 0 || u >= 1) continue;
      const x = (i % 2 ? 1 : -1) * (0.32 + 0.54 * rnd(k + 141)) * (1 - 0.81 * u), z = width * sag(x);
      if (z >= length) continue;
      const depth = Math.min(6, 0.45 * (length - z));
      this.p.set(x * width * 0.5, 0.2 + 0.4 * u, z + depth * (0.22 + 0.74 * rnd(k + 86))).applyQuaternion(w.group.quaternion).add(w.tip);
      this.cards.shine.billboard(this.view, this.p, 0.58 + 0.82 * rnd(k + 90), 0.88 * gain * Math.sin(Math.PI * u), 0, k + u);
    }
  }
  private speedLines(w: Wave, s: number, end: number): void {
    if (s >= end) return;
    for (let i = 0; i < 44; i++) {
      const k = i + 101 * w.index, life = .31 + .16 * rnd(k), u = (s / life + rnd(k + 12)) % 1;
      const f = 1.88 * (rnd(k + 32) - .5), width = w.widthAt(s), edge = width * sag(f);
      const gap = Math.max(0, w.behind - edge), back = edge + Math.min(6, .45 * gap) + u * Math.min(6, .55 * gap);
      const p = this.p.set(width * .5 * f * (1 - .24 * u), .17 + .46 * rnd(k + 6), back).applyQuaternion(w.group.quaternion).add(w.tip);
      const a = Math.sin(Math.PI * u) * (.9 + .35 * sat(1 - s / .2)) * sat((end - s) / .12);
      this.stroke(this.cards.speed, p, w.angle + Math.PI, .16 + .16 * rnd(k + 9), .65 + .8 * rnd(k + 13), a);
      if (i % 5 === 0) this.cards.twinkle.billboard(this.view, p, .65, a, 0, k + s * 6);
    }
  }

  // ---- Aftermath ----

  /** The giant's cuts stay in the ground, shedding a few motes, and the ground catches blue fire. */
  private finishSweep(w: Wave, s: number): void {
    this.burnGround(w, s);
    const layer = this.imprint;
    layer.mesh.visible = s > .23 && s < 3;
    if (!layer.mesh.visible) return;
    layer.mesh.position.set(w.hand.x, 0, w.hand.z);
    layer.uniforms.time.value = s;
    layer.uniforms.fade.value = this.reduced ? .72 : 1;
    for (const [j, [at, left, right, , gain]] of imprints.entries()) {
      const width = w.widthAt(at);
      for (let i = 0; i < 9; i++) {
        const k = 37 * j + i, u = (s - at - .08 - .4 * rnd(k)) / (.69 + 1.05 * rnd(k + 21));
        if (u <= 0 || u >= 1) continue;
        const f = left + (right - left) * (.09 + .82 * rnd(k + 4));
        this.p.set(w.hand.x + f * (.5 * width + u), .14 + u * (.37 + 1.2 * rnd(k + 8)), w.hand.z - .5 - finalRun(at) + width * sag(f) - out(u) * .85);
        this.cards.star.billboard(this.view, this.p, .38 + .64 * rnd(k + 5), (this.reduced ? .48 : 1) * gain * Math.sin(Math.PI * u), 0, k + u * 3, pearl);
      }
    }
  }
  private burnGround(w: Wave, s: number): void {
    const layer = this.blaze;
    layer.mesh.visible = s > .12 && s < 3.4;
    if (!layer.mesh.visible) return;
    layer.mesh.position.set(w.hand.x, 0, w.hand.z);
    layer.uniforms.time.value = s;
    layer.uniforms.fade.value = this.reduced ? .78 : 1;
    layer.uniforms.mode.value = this.reduced ? .25 : 1;
    // Blue embers lift off each clump while it burns.
    for (const [j, c] of layer.seats.entries()) {
      for (let i = 0; i < 4; i++) {
        const k = 2100 + 11 * j + i, u = (s - c.age - .1 - .95 * rnd(k)) / (.6 + .6 * rnd(k + 3));
        if (u <= 0 || u >= 1) continue;
        this.p.set(w.hand.x + c.x + 1.7 * (rnd(k + 5) - .5) + .5 * Math.sin(u * 5 + k), .3 + u * (1.4 + 2 * rnd(k + 7)), w.hand.z + c.z + .9 * (rnd(k + 6) - .5));
        this.cards.star.billboard(this.view, this.p, .24 + .34 * rnd(k + 9), (this.reduced ? .42 : .9) * c.power * Math.sin(Math.PI * u), 0, k + u * 3, blue);
      }
    }
  }

  // ---- Impact ----

  /** Smoke steps back where the energy body of the sweep in flight passes over it. */
  private smokeShare(p: THREE.Vector3): number {
    const final = this.waves[5]!;
    if (this.clock >= final.t0 + final.end) return 1;
    const w = this.clock >= final.t0 ? final : this.waves[Math.floor(this.clock / 0.85) - 1];
    if (!w?.launched) return 1;
    const x = p.x - w.tip.x, z = p.z - w.tip.z, width = w.body.mesh.scale.x;
    const side = (2 * (z * w.dx - x * w.dz)) / width, back = -x * w.dx - z * w.dz, edge = width * sag(side);
    return Math.abs(side) <= 1 && back >= edge && back <= edge + 0.45 * (w.behind - edge) ? 0.4 : 1;
  }
  private hitFx(): void {
    const c = this.cards, p = this.p, view = this.view;
    for (const e of this.impacts) {
      const t = this.clock - e.t;
      if (t < 0 || t > 1.5) continue;
      const { x, y, z, key, angle, big } = e;
      if (t < .32 && e.giant) {
        // Streaks follow the thrown body, leaving a dark gap right in front of it.
        const u = sat(t / .32);
        for (let j = 0; j < (this.reduced ? 2 : 5); j++) {
          const k = key * 5 + j, a = angle + .92 * (rnd(k) - .5), d = .46 + out(u) * (1.8 + 2.4 * rnd(k + 51));
          p.set(x + Math.sin(a) * d, y + .18 + u * (1 - u) * 3 * rnd(k + 13), z - Math.cos(a) * d);
          this.stroke(c.chips, p, a, .14 + .14 * rnd(k + 12), 1.5 + .9 * rnd(k + 11), .71 * Math.sin(u * Math.PI), pearl);
        }
      }
      if (t < 0.35) {
        const age = this.clock - e.flash;
        p.set(x, y, z);
        if (age >= 0 && age < .175) {
          const a = sat((.175 - age) / .135) * (e.giant ? .64 : 1);
          this.q.copy(view).multiply(this.spin.setFromAxisAngle(forward, -angle + .28 * (rnd(key) - .5) + (key % 2 ? .39 : -.39)));
          const stretch = .68 + .43 * out(age / .085);
          c.flash.plane(p, this.q, (big ? 4.6 : 3.5) * stretch, a * (this.reduced ? .68 : 1.24), 0, pearl, .7);
          const glint = (e.giant ? .36 : .64) * fade(age, .02, .073);
          c[key % 2 ? "x0" : "x1"].billboard(view, p, 2.24, 1.4 * glint, 0, -angle + 0.45 * (rnd(key) - 0.5));
          c.lens.billboard(view, p, 1.5, glint, 0, angle, pearl);
        }
        if (e.giant) { p.x += .6 * Math.sin(angle); p.z -= .6 * Math.cos(angle); }
        this.plane("spray", p, 2.3, 1.8, (e.giant ? .49 : .76) * sat(1 - t / .3), Math.PI / 2 - angle, t * 78, pearl);
        for (let i = 0; i < 16; i++) {
          const r = rnd(key * 17 + i), b = angle + (r - 0.5) * 2.25;
          // Sparks leave from the far shoulder, so sixteen of them never pile up on a small foe's head.
          const start = e.giant ? .54 + .39 * rnd(83 + key + i) : 0;
          const d = start + (i < 4 ? 2.5 : 2 * rnd(key + i + 2)) * out(t / .35);
          p.set(x + Math.sin(b) * d, y + Math.sin(t * 9) * r, z - Math.cos(b) * d);
          if (i < 4) c.shard.billboard(view, p, 0.5, 1 - t / 0.35, 0, r * tau + t * 6);
          if (i < 5 && (!this.reduced || i < 3)) {
            const size = .18 + (.54 + .62 * r) * fade(t, 0, .29);
            this.q.setFromAxisAngle(up, -b).multiply(flat);
            c.star.plane(p, this.q, .23, (e.giant ? .56 : .87) * fade(t, .044, .29), 0, pearl, size / .23);
          }
          this.plane("spark", p, 0.34, 0.59, 0.7 * sat(1 - t / 0.27), -b, 0, pearl);
        }
        c[big ? "a" : key % 2 ? "c" : "d"].ground(p.set(x, 0.09, z), (big ? 3.5 : 2.6) * out(t / 0.3), 0.2 * sat(1 - t / 0.3), 0, 0, blue);
      }
      if (e.crack > 0) {
        const layer = [c.crack, c.crackB, c.crackE, c.branch][e.crack - 1]!;
        this.q.setFromAxisAngle(up, -angle + .43 * (rnd(key) - .5)).multiply(flat);
        this.seam[0] = .56 * ease(t / .23);
        this.seam[1] = fade(t, .19, .88);
        layer.plane(p.set(x, .1, z), this.q, 4.6 + 1.9 * rnd(key), .81 * fade(t, .69, .67), 0, this.seam, .46);
        c.floorHalo.plane(p, this.q, 4.6, .43 * fade(t, .15, .66), 0, pearl, .34);
      }
      if (t < .6 && rnd(key) < 1 / 3) {
        const a = ease(t / .07) * ease((.6 - t) / .39), size = .8 + .8 * out(t / .46);
        p.set(x + .7 * t * Math.sin(angle), .055, z - .7 * t * Math.cos(angle));
        const share = this.smokeShare(p);
        c.smoke.ground(p, size, .21 * a * .94 * share, 4 + t * 14, key, grey);
        c.dust.ground(p, size * .83, .09 * a * share, 0, key - t, grey);
      }
      for (let i = 0; i < 2; i++) {
        const a = sat((t - 0.1 * i) / 1.3);
        p.set(x + Math.sin(key + i), 0.3 + a, z + 0.54 * Math.cos(key + i));
        c.shine.billboard(view, p, 1, 0.22 * sat(1 - a * 2.17));
      }
    }
  }
}

/** Both casts, their shared images, and the events that drive them. */
export class CrescentBarrageW1 {
  readonly ready: Promise<void>;
  private casts: CastView[] = [];
  private kit: Kit | null = null;
  private disposed = false;

  constructor(private readonly host: CrescentW1Host, load: (url: string) => Promise<THREE.Texture> = url => new THREE.TextureLoader().loadAsync(url)) {
    const keys = Object.keys(CRESCENT_W1_ART) as CrescentW1Art[];
    this.ready = Promise.all(keys.map(async key => {
      const map = await load(CRESCENT_W1_ROOT + CRESCENT_W1_ART[key] + ".webp");
      if (RAW.has(key)) map.colorSpace = THREE.NoColorSpace; else map.colorSpace = THREE.SRGBColorSpace;
      // Cells of the fire atlases would bleed into each other in smaller mips.
      if (key === "flame" || key === "fire") { map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; }
      return [key, map] as const;
    })).then(async entries => {
      const maps = Object.fromEntries(entries) as Record<CrescentW1Art, THREE.Texture>;
      const rimStar = maps.star.clone(); rimStar.colorSpace = THREE.NoColorSpace; rimStar.needsUpdate = true;
      if (this.disposed) { for (const map of [...Object.values(maps), rimStar]) map.dispose(); return; }
      this.kit = { maps, rimStar, shapes: bladeShapes() };
      const casts = Array.from({ length: CRESCENT_W1_CASTS }, (_, i) => new CastView(host, this.kit!, i));
      for (const cast of casts) {
        if (this.disposed) break;
        await host.warm?.(cast.root, cast === casts[0] ? [...Object.values(maps), rimStar] : []);
      }
      if (!this.disposed) this.casts = casts; else for (const cast of casts) cast.dispose();
    });
  }
  /** Casts on screen now. */
  get live(): number { return this.casts.filter(c => c.active).length; }
  get capacity(): number { return this.casts.length; }

  onEvent(e: CrescentEvent): void {
    const meta = e.crescent;
    if (!meta) return;
    if (e.stage === "crescent-charge") { this.free().begin(e); return; }
    const cast = this.casts.find(c => c.active && c.castId === meta.castId);
    if (!cast) return;
    if (e.stage === "crescent-launch") cast.launch(e);
    else if (e.stage === "crescent-hit") cast.hit(e);
    else if (e.stage === "crescent-end" && meta.cancelled) cast.cancel(meta.shot);
  }
  private free(): CastView {
    return this.casts.find(c => !c.active) ?? this.casts.reduce((a, b) => b.castTick < a.castTick ? b : a);
  }
  update(): void { for (const cast of this.casts) cast.update(); }
  clear(): void { for (const cast of this.casts) cast.clear(); }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const cast of this.casts) cast.dispose();
    this.casts = [];
    if (this.kit) {
      for (const map of [...Object.values(this.kit.maps), this.kit.rimStar]) map.dispose();
      this.kit.shapes.body.dispose(); this.kit.shapes.shell.dispose();
      this.kit = null;
    }
  }
}
