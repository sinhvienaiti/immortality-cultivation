/**
 * In-game v2 (05/12, owner-approved keyframes): the Metal sword skills' ground layer from approved art only.
 * - the sword formation (sword-core / sword-blades / sword-arcs try2 sigils, VFX_LIBRARY), counter-rotating, script not plain rings;
 * - one thick shockring (metal-components/shockring.v1-try1-round) projected flat, ~8.6 m across on the opening blow;
 * - the radial crack (metal-ult/impact-crack-b) left where the blow landed.
 * Platinum-white and champagne-gold only; halos ≤ 0.9 a channel. View only: callers pass sim positions and times.
 */
import * as THREE from "three";

const FORMATION = "/assets/immortality-cultivation/fx/formation/sigils/sword/";
const SWORD = "/assets/immortality-cultivation/fx/sword/";
const CHAMPAGNE = new THREE.Color(0.86, 0.68, 0.38);
const PLATINUM = new THREE.Color(0.82, 0.8, 0.74);

type GMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
/** Luminance of the approved art × the tint (the sigil sheets are painted ice-blue; v2 wears them in gold and platinum). */
function groundMaterial(map: THREE.Texture, colour: THREE.Color, gain: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, tint: { value: colour.clone() }, opacity: { value: 0 }, gain: { value: gain }, cap: { value: 99 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform float opacity; uniform float gain; uniform float cap; varying vec2 vUv;
      void main(){ vec4 t = texture2D(map, vUv); float l = dot(t.rgb, vec3(0.3, 0.5, 0.2)) * t.a;
        vec3 c = tint * l + vec3(1.0, 0.95, 0.85) * smoothstep(0.55, 1.0, l) * 0.6;
        gl_FragColor = vec4(min(c * opacity * gain, vec3(cap)), 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
}
interface Stamp { mesh: GMesh; age: number; life: number; r0: number; r1: number; peak: number; spin: number; }
interface Formation { core: GMesh; blades: GMesh; arcs: GMesh; used: boolean; key: number; level: number; flare: number; }

export class SwordGroundArt {
  readonly group = new THREE.Group();
  private readonly plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly textures: THREE.Texture[] = [];
  private readonly rings: Stamp[] = [];
  private readonly cracks: Stamp[] = [];
  private readonly formations: Formation[] = [];
  private time = 0;
  readonly ready: Promise<unknown>;

  constructor(slots = 2) {
    this.group.name = "sword-ground-art";
    const pending: Promise<unknown>[] = [];
    const loader = new THREE.TextureLoader();
    const load = (url: string) => {
      let done!: (v?: unknown) => void; pending.push(new Promise(r => { done = r; }));
      const t = loader.load(url, done, undefined, done); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      this.textures.push(t); return t;
    };
    const core = load(FORMATION + "sword-core.v1-try2.png"), blades = load(FORMATION + "sword-blades.v1-try2.png"), arcs = load(FORMATION + "sword-arcs.v1-try2.png");
    const ring = load(SWORD + "impact/shockring-round.png"), crack = load(SWORD + "impact/metal-crack-radial.png");
    const mat = (map: THREE.Texture, colour: THREE.Color, order: number) => {
      const m = new THREE.Mesh(this.plane, groundMaterial(map, colour, order === 3 ? 3.2 : 1.6));
      m.visible = false; m.renderOrder = 40 + order; m.frustumCulled = false; // above the king's floor decal
      this.group.add(m); return m;
    };
    for (let i = 0; i < slots; i++) {
      // Owner 05/12 (r10): the formation is a floor decal the foes stand on. Depth-tested (boss, foes, hero and swords
      // occlude it), no depth write, pulled onto the ground by polygon offset, each channel capped at 0.9 so bloom
      // cannot spread it over the actors.
      const f = { core: mat(core, CHAMPAGNE, 3), blades: mat(blades, PLATINUM, 3), arcs: mat(arcs, CHAMPAGNE, 3), used: false, key: -1, level: 0, flare: 0 };
      for (const m of [f.core, f.blades, f.arcs]) {
        m.material.depthTest = true; m.material.polygonOffset = true; m.material.polygonOffsetFactor = -1; m.material.polygonOffsetUnits = -4;
        m.material.uniforms.cap!.value = 0.9; m.renderOrder = 2; // with the other ground marks, before the transparent VFX
      }
      this.formations.push(f);
    }
    for (let i = 0; i < 4; i++) this.rings.push({ mesh: mat(ring, PLATINUM, 4), age: 1, life: 0, r0: 0, r1: 0, peak: 0, spin: 0 });
    for (let i = 0; i < 3; i++) this.cracks.push({ mesh: mat(crack, CHAMPAGNE, 2), age: 1, life: 0, r0: 0, r1: 0, peak: 0, spin: 0 });
    this.ready = Promise.all(pending);
  }

  /** A formation under a live zone this frame. `age` s since it opened, `hold` 0..1 its closing fade. */
  formation(key: number, x: number, z: number, radius: number, age: number, hold: number, pulse = 0): void {
    let f = this.formations.find(o => o.key === key) ?? this.formations.find(o => !o.used && o.level < 0.01) ?? this.formations[0]!;
    if (f.key !== key) { f.key = key; f.flare = 1; }
    f.used = true;
    const open = Math.min(1, Math.max(0, age / 0.35)), grow = 1 - (1 - open) ** 3;
    f.level = grow * hold;
    const r = radius * (0.85 + 0.15 * grow);
    // Arcs reach ~1.5 r (a 3 m zone draws ~9 m across); the core stays inside the damage circle.
    const place = (m: GMesh, size: number, rot: number, alpha: number, y: number) => {
      m.visible = alpha > 0.003; m.position.set(x, y, z); m.scale.setScalar(size); m.rotation.y = rot; m.material.uniforms.opacity!.value = alpha;
    };
    const flare = f.flare;
    // `pulse` (0–1): the three script layers breathe out of phase (Swordfall components), so the field never reads static.
    const breathe = (k: number, ph: number) => 1 - pulse + pulse * (0.55 + 0.45 * Math.sin(this.time * k + ph));
    place(f.arcs, r * 3.4, this.time * 0.12, f.level * (0.85 + 0.4 * flare) * breathe(2.1, 0), 0.03);
    place(f.blades, r * 2.4, -this.time * 0.22, f.level * (0.6 + 0.4 * flare) * breathe(2.7, 2.1), 0.035);
    place(f.core, r * 1.35, this.time * 0.35, f.level * (0.55 + 0.35 * flare) * breathe(3.3, 4.2), 0.04);
  }

  /** Re-light the formation on a sim beat (small; the opening ring is the accent). */
  beat(key: number): void { const f = this.formations.find(o => o.key === key); if (f) f.flare = Math.max(f.flare, 0.45); }

  /** One thick ground shock ring growing to `radius` m. */
  ring(x: number, z: number, radius: number, peak = 0.9, life = 0.5): void {
    const s = this.rings.reduce((a, b) => (b.age / Math.max(b.life, 1e-3) > a.age / Math.max(a.life, 1e-3) ? b : a));
    s.age = 0; s.life = life; s.r0 = radius * 0.18; s.r1 = radius; s.peak = peak; s.spin = (x * 7 + z * 3) % 6.28;
    s.mesh.position.set(x, 0.05, z);
  }

  crack(x: number, z: number, radius: number, peak = 0.55, life = 2.4): void {
    const s = this.cracks.reduce((a, b) => (b.age / Math.max(b.life, 1e-3) > a.age / Math.max(a.life, 1e-3) ? b : a));
    s.age = 0; s.life = life; s.r0 = radius * 0.7; s.r1 = radius; s.peak = peak; s.spin = (x * 5 + z * 11) % 6.28;
    s.mesh.position.set(x, 0.025, z);
  }

  /** Call once after the frame's formation() calls. */
  update(dt: number): void {
    this.time += dt;
    for (const f of this.formations) {
      f.flare = Math.max(0, f.flare - dt * 1.6);
      if (!f.used) { f.level = 0; f.key = -1; f.core.visible = f.blades.visible = f.arcs.visible = false; }
      f.used = false;
    }
    for (const s of this.rings) {
      s.age += dt; const u = s.age / Math.max(s.life, 1e-3);
      if (u >= 1) { s.mesh.visible = false; continue; }
      const e = 1 - (1 - u) ** 3;
      s.mesh.visible = true; s.mesh.scale.setScalar(2 * (s.r0 + (s.r1 - s.r0) * e)); s.mesh.rotation.y = s.spin;
      s.mesh.material.uniforms.opacity!.value = s.peak * Math.min(1, u / 0.06) * (1 - u) ** 1.5;
    }
    for (const s of this.cracks) {
      s.age += dt; const u = s.age / Math.max(s.life, 1e-3);
      if (u >= 1) { s.mesh.visible = false; continue; }
      s.mesh.visible = true; s.mesh.scale.setScalar(2 * (s.r0 + (s.r1 - s.r0) * Math.min(1, u / 0.08))); s.mesh.rotation.y = s.spin;
      s.mesh.material.uniforms.opacity!.value = s.peak * Math.min(1, u / 0.04) * (1 - Math.max(0, (u - 0.45) / 0.55)) * (0.55 + 0.45 * Math.exp(-s.age * 3));
    }
  }

  reset(): void {
    for (const s of [...this.rings, ...this.cracks]) { s.age = s.life = 1; s.mesh.visible = false; }
    for (const f of this.formations) { f.used = false; f.level = 0; f.key = -1; f.core.visible = f.blades.visible = f.arcs.visible = false; }
  }

  dispose(): void {
    this.group.removeFromParent(); this.plane.dispose();
    for (const t of this.textures) t.dispose();
    this.group.traverse(o => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); });
  }
}
