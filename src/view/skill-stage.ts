import { joinMatchResources, ownedElsewhere } from "./match-resources";
/**
 * What all skill views of a match share (skills3-ingame B7): the world's light
 * (scene-dim.ts), four lamps (skill-lamps.ts), the refraction pass
 * (skills/light-sword/refract.ts), one grain texture and one copy of each
 * texture file. fx.ts makes it with the match and frames it after the skills.
 */
import * as THREE from "three";
import type { Compiled } from "./dispose-tree";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { Renderer3D } from "./renderer";
import { SceneDim } from "./scene-dim";
import { SkillLamps } from "./skill-lamps";
import { createNoise, type SharedNoise } from "./skills/light-sword/noise";
import { RefractShare, type RefractHost } from "./skills/light-sword/refract";

export interface SharedTextures {
  /** The texture at `url`, loaded once; sRGB. Release each loan. The stage keeps the sampler until match exit. */
  acquire(url: string): Promise<THREE.Texture>;
  release(url: string): void;
  dispose(): void;
}

export function createSharedTextures(load: (url: string) => Promise<THREE.Texture> = url => new THREE.TextureLoader().loadAsync(url)): SharedTextures {
  interface Row { users: number; readonly ready: Promise<THREE.Texture> }
  const rows = new Map<string, Row>();
  const free = (row: Row): void => { void row.ready.then(texture => texture.dispose(), () => {}); };
  return {
    acquire(url) {
      let row = rows.get(url);
      if (!row) {
        row = { users: 0, ready: load(url).then(texture => { texture.colorSpace = THREE.SRGBColorSpace; return ownedElsewhere(texture); }) };
        const made = row;
        rows.set(url, made);
        // A failed file may be asked for again.
        made.ready.catch(() => { if (rows.get(url) === made) rows.delete(url); });
      }
      row.users++;
      return row.ready;
    },
    release(url) {
      const row = rows.get(url);
      // A loadout swap can request this card again before the match ends.
      if (row && row.users) row.users--;
    },
    dispose() { for (const row of rows.values()) free(row); rows.clear(); },
  };
}

export interface SkillStage {
  /** Retain stage-local geometry across loadout changes. */
  keepGeometry?(shape: THREE.BufferGeometry): void;
  readonly dim: SceneDim;
  readonly lamps: SkillLamps;
  readonly refract: RefractShare;
  readonly noise: SharedNoise;
  readonly textures: SharedTextures;
  /** A skill's own pass between the scene and the bloom (skills/forge); nothing happens on hosts without a post chain. */
  mount(pass: Pass): void;
  unmount(pass: Pass): void;
  /** A skill's own print over the finished picture, before the numbers; returns its removal. */
  overlay?(o: { draw(gl: THREE.WebGLRenderer): void }): () => void;
  /** The picture's quality, for parts that draw less on Low. */
  quality?(): string;
  /** The renderer's own record of each material, for dispose-tree.ts. */
  readonly compiled?: Compiled;
  /** Once a drawn frame, after every skill has drawn. */
  frame(paused?: boolean): void;
  dispose(): void;
}

/** The stage a renderer's match runs on, for views that fx.ts does not make (bosses). */
export const stageOf = new WeakMap<object, SkillStage>();

/** Tolerates hosts without a post chain, lights or scene (tests, Low). */
export function createSkillStage(renderer: Renderer3D): SkillStage {
  const stage = renderer.stage as Partial<Renderer3D["stage"]> | undefined, scene = renderer.scene as THREE.Scene | undefined;
  const dim = new SceneDim(renderer);
  const lamps = new SkillLamps(scene);
  const refract = new RefractShare({ composer: stage?.composer as RefractHost["composer"], bloom: stage?.bloom as Pass | undefined, scene, camera: renderer.camera, quality: () => renderer.quality });
  const noise = createNoise(), textures = createSharedTextures();
  const composer = stage?.composer as RefractHost["composer"], bloom = stage?.bloom as Pass | undefined, own = new Set<Pass>();
  // Low bypasses the composer. A pass that can read the canvas must run
  // before all screen overlays, including hit numbers.
  const direct = new Map<Pass, () => void>();
  const shapes = new Set<THREE.BufferGeometry>();
  const leave = joinMatchResources();
  let disposed = false;
  const made: SkillStage = {
    keepGeometry(shape) { shapes.add(ownedElsewhere(shape)); },
    dim, lamps, refract, noise, textures, quality: () => renderer.quality, compiled: (renderer.stage as Renderer3D["stage"] | undefined)?.renderer?.properties,
    overlay: o => renderer.addOverlay?.(o, true) ?? (() => {}),
    mount(pass) {
      own.add(pass);
      if ("drawDirect" in pass && typeof pass.drawDirect === "function") {
        const draw = pass.drawDirect.bind(pass);
        direct.set(pass, renderer.addOverlay({
          draw(gl) { if (pass.enabled && renderer.quality === "low") draw(gl); },
        }, true));
      }
      const at = bloom ? composer?.passes.indexOf(bloom) ?? -1 : -1; if (!composer?.insertPass || at < 0) return; composer.insertPass(pass, at);
    },
    unmount(pass) {
      if (!own.delete(pass)) return;
      direct.get(pass)?.(); direct.delete(pass);
      if (composer?.passes.includes(pass)) composer.removePass(pass);
      pass.dispose?.();
    },
    frame(paused = false) { dim.frame(paused); lamps.setPaused(paused); refract.frame(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const remove of direct.values()) remove(); direct.clear();
      for (const pass of own) made.unmount(pass);
      dim.dispose(); lamps.dispose(); refract.dispose(); noise.dispose(); textures.dispose();
      for (const shape of shapes) shape.dispose();
      shapes.clear();
      leave();
      if (stageOf.get(renderer) === made) stageOf.delete(renderer);
    },
  };
  stageOf.set(renderer, made);
  return made;
}
