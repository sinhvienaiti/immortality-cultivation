// Production module hints stay in HTML. Fetch battle assets on the first combat launch.
const root = "/assets/immortality-cultivation/";
export const firstFrame = [
  "hero/hero.glb",
  "beasts/blight-wolf.glb", "audio/sfx/components/ir/hall-a.wav",
  "audio/sfx/keys/key-letter-1.ogg", "audio/sfx/keys/key-letter-2.ogg",
  "audio/sfx/keys/key-letter-3.ogg", "audio/sfx/keys/key-letter-4.ogg",
].map(path => root + path);

export const firstModules = ["main"];
export const firstImages = ["round-grey"].map(shape =>
  root + "ui/slots/slot-energy-v8medium-" + shape + ".atlas.png");

const requested = new WeakSet<Document>();
export function preloadBattle(doc: Document): void {
  if (requested.has(doc)) return;
  requested.add(doc);
  // Start the visible scene before the reverb and keyboard takes.
  const models = firstFrame.filter(url => url.endsWith(".glb"));
  const sounds = firstFrame.filter(url => !url.endsWith(".glb"));
  for (const href of [...models, ...firstImages, ...sounds]) {
    const link = doc.createElement("link");
    link.rel = "preload";
    link.as = "fetch";
    link.crossOrigin = "anonymous";
    link.fetchPriority = models.includes(href) ? "high" : firstImages.includes(href) ? "auto" : "low";
    link.href = href === root + "hero/hero.glb" && new URLSearchParams(doc.defaultView?.location.search).get("ktx2") !== "0"
      ? root + "hero/hero.uastc.glb" : href;
    doc.head.append(link);
  }
}
