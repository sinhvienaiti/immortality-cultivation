import { disposePrivate, forMatch, ownedElsewhere } from "./match-resources";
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
  options: { signal?: AbortSignal; reduced: () => boolean; shake(px: number): void; cue(kind: "charge" | "launch" | "impact"): void }): TaotieFilms {
  const hero = new THREE.Vector3(), rig = TaotieRig.over(body, sockets, bronze, cauldron), textures = new Set<THREE.Texture>(), layer = new THREE.Group(), passes: Parameters<TaotieHost["mountPass"]>[0][] = [];
  const controller = new AbortController();
  const { signal } = controller;
  layer.name = "taotie-films";
  if (!options.signal?.aborted) renderer.layers.fx.add(layer);
  const stage = () => stageOf.get(renderer);
  const owner = options.signal?.aborted ? undefined : stage();
  const host: TaotieHost = {
    camera: renderer.camera, caster: out => out.copy(hero), struck() {},
    // One launch per throw or beam. Only the maw uses a whoosh as its release mark.
    sound(id) {
      if (now && (id === "fs-launch" || (id === "fs-whoosh-4" && now === films.get(TAOTIE.pull)))) options.cue("launch");
    },
    dim: k => { if (k > .995) owner?.dim.drop("taotie"); else owner?.dim.ask("taotie", { light: k, props: k, sky: k, ward: k, grade: Math.min(1, (1 - k) * 2.2) }); },
    mountPass: pass => { passes.push(pass); owner?.mount(pass); }, jolt: tier => { options.shake(tier === 2 ? 14 : tier === 1 ? 4 : 0); if (tier === 2) options.cue("impact"); },
    light: (at, gain) => renderer.stage.flash(at, "#ffb060", gain), upload: t => { if (disposed && !loading) disposePrivate(t); else textures.add(t); },
  };
  // The bells clone the bronze material, but its maps still belong to the
  // boss body (loadBossModel releases those after the films).
  for (const value of Object.values(bronze)) if (value instanceof THREE.Texture) ownedElsewhere(value);
  const films = new Map<string, Film>();
  let unit: THREE.BufferGeometry | undefined;
  let now: Film | null = null, disposed = false;
  /** Also after a load that a finished match overtook: what it made since then is freed too. */
  const free = (): void => {
    const compiled = renderer.stage.renderer?.properties;
    for (const pass of passes.splice(0)) freePass(pass, compiled);
    disposeTree([layer], [], compiled, textures); layer.clear();
    unit?.dispose();
    textures.clear(); layer.removeFromParent();
  };
  const load = async (): Promise<void> => {
    const base = FORGE + "vfx/", [{ TaotieBeam }, { TaotieBells }, { TaotieMaw }] = await Promise.all([import("./skills/forge/taotie-beam"), import("./skills/forge/taotie-bells"), import("./skills/forge/taotie-maw")]);
    if (disposed) return;
    // Own the copy even if the bells fail between acquiring it and
    // attaching their first mesh. All three bells borrow this one geometry.
    const pot = unit = ownedElsewhere(await backstage.steps(unitCauldronSteps(cauldron)));
    if (disposed) return;
    rig.cauldron = () => pot;
    // A warm kit reads NOISE.value directly instead of calling buildNoise.
    // Record that cache hit before the stage can leave ahead of actors.
    const { NOISE } = await import("./skills/forge/sword-guard-v17-kit");
    if (disposed) return;
    if (NOISE.value) forMatch(NOISE.value);
    rig.read();
    const made: [string, Film][] = [];
    for (const [def, Attack] of [[TAOTIE.cone, TaotieBeam], [TAOTIE.stomp, TaotieBells], [TAOTIE.pull, TaotieMaw]] as const) {
      await backstage.turn();
      if (owner && stage() !== owner) dispose();
      if (disposed) break;
      // TaotieRig.load reads the loan synchronously. Never lend across an await.
      LENT.rig = rig;
      try { made.push([def, new Attack(layer, host, base, options.reduced())]); }
      finally { LENT.rig = null; }
    }
    await Promise.all(made.map(([, film]) => film.loaded));
    if (disposed) return;
    for (const [, film] of made) if (film.error) throw new Error(film.error);
    const gl = renderer.stage.renderer;
    if (gl && typeof gl.compileAsync === "function") {
      await uploadAllBehind(gl, textures, backstage, signal);
      if (!disposed) await warmSkillBehind(renderer, layer, passes, signal);
    }
    if (disposed) return;
    for (const [def, film] of made) films.set(def, film);
  };
  let loading = true;
  const ready = load().catch(error => { dispose(); console.warn("[taotie-films]", error); })
    .finally(() => { loading = false; if (disposed) free(); });
  const clear = (): void => { now?.clear(); now = null; owner?.dim.drop("taotie"); };
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    options.signal?.removeEventListener("abort", dispose);
    controller.abort();
    clear();
    films.clear();
    layer.removeFromParent();
    // If FX left first, the stage already unmounted its passes.
    for (const pass of passes) {
      if (!owner) pass.dispose();
      else owner.unmount(pass);
    }
    if (!loading) free();
  }
  if (options.signal?.aborted) dispose();
  else options.signal?.addEventListener("abort", dispose, { once: true });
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
    dispose,
  };
}
