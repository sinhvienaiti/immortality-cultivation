// Shared by the production HTML transform and its completeness test.
const root = "/assets/immortality-cultivation/";
export const firstFrame = [
  "hero/hero.glb",
  "beasts/blight-wolf.glb", "audio/sfx/components/ir/hall-a.wav",
  "audio/sfx/keys/key-letter-1.ogg", "audio/sfx/keys/key-letter-2.ogg",
  "audio/sfx/keys/key-letter-3.ogg", "audio/sfx/keys/key-letter-4.ogg",
].map(path => root + path);

export const firstModules = ["main", "stage", "match-panels", "sword-fx-bridge", "hero-formation-view"];
export const firstImages = ["round-grey"].map(shape =>
  root + "ui/slots/slot-energy-v8medium-" + shape + ".atlas.png");
