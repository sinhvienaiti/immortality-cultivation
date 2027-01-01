/**
 * The one writer of the world's light (skills3-ingame B7): the lamps and the
 * image-based light, the unlit field props, the sky and fog, the idle ward
 * under the hero, and the frame's grade (exposure and bloom). A skill asks for
 * levels under its own name and drops them when it ends; two skills at once
 * take the darkest level of each channel and the strongest grade, so neither
 * dims twice and the last one out gives the world its light back exactly.
 *
 * Levels are always multiplied from the value recorded when the channel left
 * rest, never from the last written one. Nothing here toggles `visible`: the
 * number of lights in the scene must not change in a fight (every lit material
 * would relink).
 */
import * as THREE from "three";
import { SWORD_LIGHT } from "./skills/sword-material";

export interface DimLevels {
  /** Hemisphere, key, rims and environment: 1 the day … 0 black. */
  readonly light: number;
  /** Unlit field props (open-ground.ts "open-scatter"). */
  readonly props?: number;
  /** Background and fog colour. */
  readonly sky?: number;
  /** 0 the game's grade … 1 the sword skills': exposure .72, bloom .45 at radius .12. */
  readonly grade?: number;
  /** The idle ward: its two lamps, the gold disc and the hero's presence array. */
  readonly ward?: number;
}

/** What the grade turns the frame into at 1. */
export const SKILL_GRADE = { exposure: .72, strength: .45, radius: .12 } as const;

/** The renderer's parts; test hosts have only some of them. */
export interface DimHost {
  readonly stage?: {
    readonly hemisphere?: THREE.Light; readonly keyLight?: THREE.Light; readonly rimLights?: readonly THREE.Light[];
    readonly bloom?: { strength: number; radius: number }; readonly renderer?: { toneMappingExposure?: number };
  };
  readonly scene?: { environmentIntensity?: number; background?: unknown; fog?: { color?: THREE.Color } | null };
  readonly layers?: { readonly ground?: THREE.Object3D; readonly actors?: THREE.Object3D };
}

const lerp = (a: number, b: number, k: number): number => k === 0 ? a : a + (b - a) * k;
const REST = { light: 1, props: 1, sky: 1, grade: 0, ward: 1 };

/** Colours multiplied from what they were when first seen dimmed. */
class Tinted {
  private readonly own = new Map<THREE.Color, THREE.Color>();
  apply(colour: THREE.Color, k: number): void {
    let own = this.own.get(colour);
    if (!own) this.own.set(colour, own = colour.clone());
    colour.copy(own).multiplyScalar(k);
  }
  restore(): void { for (const [colour, own] of this.own) colour.copy(own); this.own.clear(); }
}

/** Finds a named object once and keeps it while it hangs under the same root. */
class Named {
  private readonly found = new Map<string, THREE.Object3D>();
  get(root: THREE.Object3D | undefined, name: string): THREE.Object3D | undefined {
    const held = this.found.get(name);
    if (held) {
      let top: THREE.Object3D | null = held;
      while (top && top !== root) top = top.parent;
      if (top) return held;
      this.found.delete(name);
    }
    const now = root?.getObjectByName(name);
    if (now) this.found.set(name, now);
    return now;
  }
}

type Disc = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

export class SceneDim {
  private readonly asks = new Map<unknown, DimLevels>();
  private readonly now = { ...REST };
  private lights: { readonly light: THREE.Light; readonly base: number }[] | null = null;
  private environment = 0;
  private grade: { readonly exposure: number; readonly strength: number; readonly radius: number } | null = null;
  private readonly props = new Tinted();
  private readonly sky = new Tinted();
  private readonly wardColours = new Tinted();
  private readonly named = new Named();
  private disc: { readonly mesh: Disc; readonly opacity: number } | null = null;
  private paused = false;
  constructor(private readonly host: DimHost) {}

  /** A plate is shaded later by its own material. Don't bake in another cast's
   * darkness or lamps. Leave the requests live, even if the render fails. */
  withDaylight(draw: () => void, lamps: readonly THREE.Light[]): void {
    const powers = lamps.map(lamp => lamp.intensity);
    try {
      for (const lamp of lamps) lamp.intensity = 0;
      this.apply(true);
      draw();
    } finally {
      lamps.forEach((lamp, i) => { lamp.intensity = powers[i]!; });
      this.apply();
    }
  }

  /** The levels in force. */
  get levels(): Readonly<Required<DimLevels>> { return this.now; }

  /** `owner` wants the world this dark from now on; a new ask replaces its last one. */
  ask(owner: unknown, levels: DimLevels): void { this.asks.set(owner, levels); this.apply(); }
  drop(owner: unknown): void { if (this.asks.delete(owner)) this.apply(); }
  clear(): void { this.asks.clear(); this.paused = false; this.apply(); }

  /**
   * Once a drawn frame, after the stage and hero presenters: a sky, prop or
   * ward built while the world is dark is dimmed too, and the ward's uniforms,
   * which its presenter writes afresh every frame, are scaled.
   */
  frame(paused = false): void { this.paused = paused; this.apply(); this.presence(); }

  private apply(rest = this.paused): void {
    const { now } = this;
    Object.assign(now, REST);
    if (!rest) for (const ask of this.asks.values()) {
      now.light = Math.min(now.light, ask.light); now.props = Math.min(now.props, ask.props ?? 1); now.sky = Math.min(now.sky, ask.sky ?? 1);
      now.ward = Math.min(now.ward, ask.ward ?? 1); now.grade = Math.max(now.grade, Math.min(1, ask.grade ?? 0));
    }
    this.applyLight(now.light); this.applyProps(now.props); this.applySky(now.sky); this.applyGrade(now.grade); this.applyWard(now.ward);
  }
  private applyLight(k: number): void {
    const { stage, scene } = this.host;
    if (k === 1 && !this.lights) return;
    if (!this.lights) {
      this.lights = [stage?.hemisphere, stage?.keyLight, ...stage?.rimLights ?? []].flatMap(light => light ? [{ light, base: light.intensity }] : []);
      this.environment = scene?.environmentIntensity ?? 0;
    }
    for (const { light, base } of this.lights) light.intensity = base * k;
    if (scene?.environmentIntensity !== undefined) scene.environmentIntensity = this.environment * k;
    // The real skill swords keep the scene's normal light on the darkened field (sword-material.ts).
    SWORD_LIGHT.value = k === 1 ? 1 : 1 / Math.max(0.3, k);
    if (k === 1) this.lights = null;
  }
  private applyProps(k: number): void {
    if (k === 1) { this.props.restore(); return; }
    for (const child of this.named.get(this.host.layers?.ground, "open-scatter")?.children ?? []) {
      const material = (child as THREE.Mesh).material;
      for (const one of Array.isArray(material) ? material : [material]) if (one instanceof THREE.MeshBasicMaterial) this.props.apply(one.color, k);
    }
  }
  private applySky(k: number): void {
    if (k === 1) { this.sky.restore(); return; }
    const { scene } = this.host;
    for (const colour of [scene?.background, scene?.fog?.color]) if (colour instanceof THREE.Color) this.sky.apply(colour, k);
  }
  private applyGrade(k: number): void {
    const { bloom, renderer } = this.host.stage ?? {};
    if (k === 0 && !this.grade) return;
    this.grade ??= { exposure: renderer?.toneMappingExposure ?? 1, strength: bloom?.strength ?? 0, radius: bloom?.radius ?? 0 };
    if (renderer?.toneMappingExposure !== undefined) renderer.toneMappingExposure = lerp(this.grade.exposure, SKILL_GRADE.exposure, k);
    if (bloom) { bloom.strength = lerp(this.grade.strength, SKILL_GRADE.strength, k); bloom.radius = lerp(this.grade.radius, SKILL_GRADE.radius, k); }
    if (k === 0) this.grade = null;
  }

  // ── The idle ward ──
  /** The lamps' intensity is rewritten every frame by its presenter, so the level goes into their colour. */
  private applyWard(k: number): void {
    const ground = this.host.layers?.ground, rim = this.presenceKit();
    if (k === 1) { this.wardColours.restore(); this.wardDisc(1); return; }
    for (const name of ["open-ward-warm", "open-ward-teal"]) {
      const lamp = this.named.get(ground, name);
      if (lamp instanceof THREE.Light) this.wardColours.apply(lamp.color, k);
    }
    const lamp = this.named.get(rim, "presence-kit-rim");
    if (lamp instanceof THREE.Light) this.wardColours.apply(lamp.color, k);
    this.wardDisc(k);
  }
  private presenceKit(): THREE.Object3D | undefined { return this.named.get(this.named.get(this.host.layers?.actors, "player"), "fx-presence-kit"); }
  /** hero-formation-view.ts writes the same opacity after this: it reads `userData.ward` and multiplies by it. */
  private wardDisc(k: number): void {
    const found = this.named.get(this.host.layers?.ground, "open-formation-disc");
    if (this.disc && this.disc.mesh !== found) this.disc = null;
    if (k === 1) {
      if (this.disc) { this.disc.mesh.material.opacity = this.disc.opacity; delete this.disc.mesh.userData.ward; this.disc = null; }
      return;
    }
    if (!(found instanceof THREE.Mesh) || !(found.material instanceof THREE.MeshStandardMaterial)) return;
    this.disc ??= { mesh: found as Disc, opacity: found.material.opacity };
    this.disc.mesh.userData.ward = { opacity: this.disc.opacity, level: k };
    this.disc.mesh.material.opacity = this.disc.opacity * k;
  }
  private presence(): void {
    const k = this.now.ward;
    if (k === 1) return;
    this.presenceKit()?.traverse(o => {
      const m = (o as THREE.Mesh).material;
      if (m instanceof THREE.ShaderMaterial) for (const key of ["uAmt", "uFlare", "uAlpha"]) if (m.uniforms[key]) m.uniforms[key]!.value *= k;
    });
  }
  dispose(): void { this.clear(); }
}
