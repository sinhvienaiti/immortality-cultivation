import type { SoundCard } from "./catalog";
export const COMPONENT_ROOT = "/assets/immortality-cultivation/audio/sfx/components/";
export const IR_FILE = COMPONENT_ROOT + "ir/hall-a.wav";
const elements = ["", "water", "thunder", "wind", "ice", "dark", "light", "wood", "earth", "poison", "blood", "void", "star"];
const ids = new Set(elements.flatMap(el => ["cast", "impact-spirit", "world-close"].map(phase => phase + (el ? "-" + el : ""))));
for (const el of ["ice", "fire", "poison", "dark", "earth"]) for (const phase of ["release", "release-dash", "flyby", "impact-stone", "impact-flesh", "impact-spirit", "world-close"]) ids.add(`${phase}-${el}`);
ids.add("cast-fire"); ids.add("cast-ash");
/** Reusable recordings; fire and ash charges have four takes, other ingredients three. */
export const COMPONENT_SOUNDS: readonly SoundCard[] = [...ids].map(id => ({
  id: "component:" + id, purpose: "Recorded ingredient " + id,
  shape: { prepare: "recorded onset", attack: "material contact", body: "element texture", tail: "recorded decay" },
  size: "medium", lengthMs: 2000, bus: "self", priority: 4, milestone: "M0a", silent: false,
  files: (id === "cast-fire" || id === "cast-ash" ? ["01", "02", "03", "04"] : ["01", "02", "03"]).map(n => COMPONENT_ROOT + id + "/" + n + ".ogg"),
}));
export const componentCard = (id: string): SoundCard | undefined => COMPONENT_SOUNDS.find(c => c.id === id);
export const formationSoundElement = (element: string): string => element === "fire" ? "fire" : element === "metal" || element === "sword" ? "" : element;
export const componentId = (phase: string, element: string): string => "component:" + phase + (element ? "-" + element : "");
