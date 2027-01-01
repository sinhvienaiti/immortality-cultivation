import type { SkinId } from "./kits";

export const sceneRoot = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/scenes/";
export function paintings(id: SkinId) {
  return (["pause", "win", "lose", "shop"] as const).map(scene =>
    [scene, sceneRoot + id + "/" + scene + ".webp"] as const);
}
