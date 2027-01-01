import { gameModels } from "../../game-assets";
// Source: captures/tu-tien/sword-galaxy-v13/APPROVED-r1/src/sword-galaxy-v13.ts sha256 45b60602b55e @22/12/2026 (load(): same files, same cards; public paths).
/**
 * What Myriad Swords loads once and every cast shares: five sword models (whole
 * for the swords in flight, welded for the wheel), five cards, three stones and
 * their mineral. The layers themselves are light-sword/{kit,swarm,cards}.ts.
 */
import * as THREE from "three";
import type { SharedTextures } from "../../skill-stage";
import { mapTones, prepareBlade, type BladeGeometry } from "../light-sword/kit";
import { lighter } from "../light-sword/swarm";
import { loadStones, type Stones } from "./rocks";

const ROOT = "/assets/immortality-cultivation/fx/", CRACK = ROOT + "ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-", TEX = ROOT + "cloudpiercer-v3/lab/tex/";
export const VAN_SWORDS = ["c009", "c017", "c003", "c064", "c010"] as const;
/** The great sword's model. */
export const GIANT = VAN_SWORDS.indexOf("c010");
/** File, how many at once, draw order. */
export const CARDS = {
  fault: [CRACK + "a.v1-white.png", 30, 3],
  fault2: [CRACK + "e.v1-white.png", 30, 3],
  branch: [CRACK + "f.v1-white.png", 6, 3],
  scar: [TEX + "scorch_02.png", 40, 1],
  smoke: [TEX + "smoke_01.png", 420, 2],
} as const;
export type Card = keyof typeof CARDS;

export interface VanBlade extends BladeGeometry { readonly far: THREE.BufferGeometry; readonly map: THREE.Texture; readonly tones: readonly [number, number] }
export interface VanAssets {
  readonly blades: readonly VanBlade[];
  readonly cards: Readonly<Record<Card, THREE.Texture>>;
  readonly stones: Stones;
  /** Every texture, for the upload in prep. */
  readonly textures: readonly THREE.Texture[];
  dispose(): void;
}

async function loadBlade(loader: typeof gameModels, name: string): Promise<VanBlade> {
  const { scene } = await loader.loadAsync(ROOT + "van-kiem-v13/swords/" + name + ".glb");
  scene.updateMatrixWorld(true);
  const src = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const shape = prepareBlade(src), map = src.material.map!;
  if (shape.geometry !== src.geometry) src.geometry.dispose();
  for (const value of Object.values(src.material)) if (value instanceof THREE.Texture && value !== map) value.dispose();
  src.material.dispose();
  return { ...shape, far: lighter(shape.geometry, .0085), map, tones: mapTones(map) };
}

/** Rejects when a file is missing, with nothing left behind. */
export async function loadVanAssets(textures: SharedTextures): Promise<VanAssets> {
  const gltf = gameModels, names = Object.keys(CARDS) as Card[], undo: (() => void)[] = [];
  const keep = <T>(thing: T, free: (thing: T) => void): T => { undo.push(() => free(thing)); return thing; };
  const blades = VAN_SWORDS.map(async name => keep(await loadBlade(gltf, name), b => { b.geometry.dispose(); b.far.dispose(); b.map.dispose(); }));
  const cards = names.map(async name => { const url = CARDS[name][0], map = textures.acquire(url); keep(url, u => textures.release(u)); return [name, await map] as const; });
  const stones = loadStones(gltf, ROOT).then(made => keep(made, s => s.dispose()));
  const dispose = (): void => { for (const free of undo.splice(0)) free(); };
  // Everything settles first: a late file would otherwise arrive after the clean-up.
  const failed = (await Promise.allSettled([...blades, ...cards, stones])).find(r => r.status === "rejected");
  if (failed) { dispose(); throw failed.reason; }
  const swords = await Promise.all(blades), art = await Promise.all(cards), rock = await stones;
  return { blades: swords, cards: Object.fromEntries(art) as Record<Card, THREE.Texture>, stones: rock, textures: [...swords.map(b => b.map), ...art.map(c => c[1]), rock.mineral, ...rock.maps], dispose };
}
