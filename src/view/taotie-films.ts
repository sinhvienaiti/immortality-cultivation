/**
 * Taotie's three attacks as the owner approved them on 23/12/2026 (skills/forge/taotie-*.ts), round the boss already on the field: his own
 * clips and sockets, world axes, the sim's clock. The sim's telegraphs start and time them (content/data/taotie.ts carries the films' beats);
 * who is hurt stays the sim's and local's business. Until the files are in, taotie-boss.ts draws its v9 effects as before.
 */
import * as THREE from "three";
import { TAOTIE } from "../content/data/taotie";
import type { Renderer3D } from "./renderer";
import { disposeTree } from "./dispose-tree";
import { backstage } from "./backstage";
import { unitCauldronSteps } from "./taotie-cauldron";
import { uploadAllBehind } from "./upload-behind";
import { warmSkillBehind } from "./prewarm";
import { freePass } from "./skills/forge/view";
import { stageOf } from "./skill-stage";
import { FORGE } from "./skills/forge/light-skill-kit";
import type { TaotieHost } from "./skills/forge/taotie-beam";
import { LENT, TaotieRig } from "./skills/forge/taotie-rig";

interface Film { readonly group: THREE.Group; readonly loaded: Promise<void>; ready: boolean; error: string | null; active: boolean; clock: number; cast(seed?: number): void; update(dt: number): void; clear(): void }
export interface TaotieFilms {
  readonly ready: Promise<void>;
  /** True: the film draws this attack, the caller draws nothing of its own. */
  start(def: string, x: number, z: number): boolean;
  /** Once a frame, the body posed; `age` seconds since the attack began. */
  frame(age: number): void;
  readonly active: boolean;
  /** Glow of the bronze the film asks for, 0 …. */
  readonly vein: number;
  clear(): void;
  dispose(): void;
}

export function createTaotieFilms(renderer: Renderer3D, body: THREE.Object3D, sockets: { mouth: THREE.Object3D; cauldron: THREE.Object3D }, bronze: THREE.Material, cauldron: THREE.BufferGeometry,
  options: { reduced: () => boolean; shake(px: number): void; cue(kind: "charge" | "launch" | "impact"): void }): TaotieFilms {
  const hero = new THREE.Vector3(), rig = TaotieRig.over(body, sockets, bronze, cauldron), textures = new Set<THREE.Texture>(), layer = new THREE.Group(), passes: Parameters<TaotieHost["mountPass"]>[0][] = [];
  layer.name = "taotie-films"; renderer.layers.fx.add(layer);
  const stage = () => stageOf.get(renderer);
  const host: TaotieHost = {
    camera: renderer.camera, caster: out => out.copy(hero), struck() {},
    dim: k => { if (k > .995) stage()?.dim.drop("taotie"); else stage()?.dim.ask("taotie", { light: k, props: k, sky: k, ward: k, grade: Math.min(1, (1 - k) * 2.2) }); },
    mountPass: pass => { passes.push(pass); stage()?.mount(pass); }, jolt: tier => { options.shake(tier === 2 ? 14 : tier === 1 ? 4 : 0); if (tier === 2) options.cue("impact"); },
    light: (at, gain) => renderer.stage.flash(at, "#ffb060", gain), upload: t => { textures.add(t); },
  };
  const films = new Map<string, Film>();
  let now: Film | null = null, disposed = false;
  /** Also after a load that a finished match overtook: what it made since then is freed too. */
  const free = (): void => {
    const compiled = renderer.stage.renderer?.properties;
    for (const pass of passes.splice(0)) { const s = stage(); if (s) s.unmount(pass); else pass.dispose(); freePass(pass, compiled); }
    disposeTree([layer], [], compiled); layer.clear();
    for (const t of textures) t.dispose(); textures.clear(); layer.removeFromParent();
  };
  const load = async (): Promise<void> => {
    const base = FORGE + "vfx/", [{ TaotieBeam }, { TaotieBells }, { TaotieMaw }] = await Promise.all([import("./skills/forge/taotie-beam"), import("./skills/forge/taotie-bells"), import("./skills/forge/taotie-maw")]);
    if (disposed) return;
    const unit = await backstage.steps(unitCauldronSteps(cauldron));
    if (disposed) { unit.dispose(); return; }
    rig.cauldron = () => unit;
    rig.read(); LENT.rig = rig;
    const made: [string, Film][] = [];
    try {
      for (const [def, Attack] of [[TAOTIE.cone, TaotieBeam], [TAOTIE.stomp, TaotieBells], [TAOTIE.pull, TaotieMaw]] as const) { await backstage.turn(); made.push([def, new Attack(layer, host, base, options.reduced())]); }
      await Promise.all(made.map(([, film]) => film.loaded));
    }
    finally { LENT.rig = null; }
    for (const [, film] of made) if (film.error) throw new Error(film.error);
    const gl = renderer.stage.renderer;
    if (gl && typeof gl.compileAsync === "function") {
      await uploadAllBehind(gl, textures);
      if (!disposed) await warmSkillBehind(renderer, layer, passes);
    }
    if (disposed) { free(); return; }
    for (const [def, film] of made) films.set(def, film);
  };
  const ready = load().catch(error => { console.warn("[taotie-films]", error); });
  const clear = (): void => { now?.clear(); now = null; stage()?.dim.drop("taotie"); };
  let serial = 0;
  return {
    ready,
    start(def, x, z) { const film = films.get(def); if (!film) return false; clear(); hero.set(x, 0, z); rig.read(); now = film; options.cue("charge"); film.cast(1 + serial++ % 40); return true; },
    frame(age) {
      if (!now) return;
      for (let left = Math.max(0, age - now.clock); now.active;) { const step = Math.min(left, 1 / 30); now.update(step); left -= step; if (left <= 1e-6) break; }
      if (!now.active) clear();
    },
    get active() { return now !== null; },
    get vein() { return now ? rig.vein.value : 0; },
    clear,
    dispose() {
      disposed = true; clear();
      free();
    },
  };
}
