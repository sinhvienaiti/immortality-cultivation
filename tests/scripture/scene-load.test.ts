import { afterEach, expect, it, vi } from "vitest";
import type { Swordsman } from "../../src/scripture/swordsman/index";
import { Companion } from "../../src/scripture/ui/companion";

let builds: string[];
let released: string[];
let pending: Map<string, () => void>;
let lost: boolean;
vi.mock("../../src/scripture/swordsman/stage.js", () => ({
  stage: () => ({ gl: { isContextLost: () => lost }, paint() {} }),
}));
vi.mock("../../src/scripture/swordsman/frames.js", () => ({
  Frames: class { attach() {} advance() {} reset() {} key() {} },
}));
vi.mock("../../src/scripture/swordsman/vfx/show.js", () => ({ Show: class {} }));
vi.mock("../../src/scripture/swordsman/world/scroll.js", () => ({
  Scroll: class {
    private readonly place: string;
    constructor(_gl: unknown, _images: unknown, layout: { scene: string }) {
      this.place = layout.scene;
      builds.push(this.place);
    }
    dispose() { released.push(this.place); }
  },
}));

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0));
async function setup() {
  const { swordsman } = await import("../../src/scripture/swordsman/index");
  builds = [];
  released = [];
  pending = new Map();
  lost = false;
  vi.stubGlobal("fetch", async (file: string) => {
    const pack = { images: { sheet0: file.split("/").at(-1) + ".png" }, layout: { cells: { tree: {} } } };
    return { ok: true, json: async () => file.endsWith("world.json") ? { world: pack, scenes: ["ghost", "palace"] } : pack };
  });
  vi.stubGlobal("Image", class {
    private url = "";
    set src(file: string) { this.url = new URL(file, "https://example.test/").href; }
    get src() { return this.url; }
    async decode() {
      if (this.src.endsWith("world.json.png")) pending.set(pending.has("strike") ? "ready" : "strike", () => {});
      if (this.src.endsWith("scene-ghost.json.png")) pending.set("ghost", () => {});
      if (this.src.endsWith("scene-palace.json.png")) await new Promise<void>(done => pending.set("palace", done));
    }
  });
  const canvas = { classList: { contains: () => true } } as unknown as HTMLCanvasElement;
  const actor = swordsman(canvas, {} as never, {} as never);
  actor.reset(1);
  actor.frame(0, false);
  return actor;
}
afterEach(() => { vi.unstubAllGlobals(); });

it("the first panorama comes even under a run, a second one does not", async () => {
  const actor = await setup();
  actor.key(false);
  await vi.waitFor(() => expect(builds).toEqual(["pine"]));
  actor.at!("ghost");
  await vi.waitFor(() => expect(pending.has("ghost")).toBe(true));
  await flush();
  expect(builds).toEqual(["pine"]);
});

it("a superseded ready scene cannot be built while the next one decodes", async () => {
  const actor = await setup();
  await vi.waitFor(() => expect(actor.scene).toBe(true));
  actor.key(false);
  actor.at!("ghost");
  await vi.waitFor(() => expect(pending.has("ghost")).toBe(true));
  await flush();
  actor.at!("palace");
  await vi.waitFor(() => expect(pending.has("palace")).toBe(true));
  actor.reset(2);
  expect(builds.includes("ghost")).toBe(false);
  pending.get("palace")!();
  await flush();
  expect(builds.at(-1)).toBe("palace");
  expect(released.length).toBe(builds.length - 1);
});

it("builds the next place while the results are read", async () => {
  const actor = await setup();
  await vi.waitFor(() => expect(actor.scene).toBe(true));
  actor.key(false);
  actor.unlock!();
  actor.at!("ghost");
  await vi.waitFor(() => expect(builds).toEqual(["pine", "ghost"]));
  expect(released).toEqual(["pine"]);
});

it("context loss prevents pending and cached scene construction", async () => {
  const actor = await setup();
  await vi.waitFor(() => expect(actor.scene).toBe(true));
  actor.at!("palace");
  await vi.waitFor(() => expect(pending.has("palace")).toBe(true));
  lost = true;
  pending.get("palace")!();
  await flush();
  actor.reset(2);
  expect(builds).toEqual(["pine"]);
});

it("resuming motion during the same run leaves ready scenery queued", async () => {
  const actor = await setup();
  await vi.waitFor(() => expect(actor.scene).toBe(true));
  actor.key(false);
  actor.at!("ghost");
  await vi.waitFor(() => expect(pending.has("ghost")).toBe(true));
  await flush();
  actor.reset(1, true);
  expect(builds).toEqual(["pine"]);
  actor.reset(2);
  expect(builds).toEqual(["pine", "ghost"]);
});

it("releases the context even when the actor arrives just after cancellation", async () => {
  let losses = 0;
  const gl = { getExtension: () => ({ loseContext: () => { losses++; } }) };
  const canvas = Object.assign(new EventTarget(), { setAttribute() {}, remove() {}, getContext: () => gl });
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: true }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { createElement: () => canvas }));
  const companion = new Companion({ dataset: {} } as HTMLElement, { append() {} } as unknown as HTMLElement, async () => ({} as Swordsman));
  companion.sync(true, false);
  companion.dispose();
  await flush();
  expect(losses).toBe(1);
});

function companionWith(actor: Swordsman) {
  const canvas = Object.assign(new EventTarget(), {
    setAttribute() {}, remove() {}, getContext: () => null, classList: { toggle() {} },
  });
  const doc = Object.assign(new EventTarget(), { hidden: false, createElement: () => canvas });
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: true }));
  vi.stubGlobal("document", doc);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  const app = { dataset: {}, prepend() {} } as unknown as HTMLElement;
  const companion = new Companion(app, { append() {} } as unknown as HTMLElement, async () => actor);
  return { companion, canvas, frames, doc };
}

it("does not requeue a frame if the context is lost while drawing", async () => {
  const actor = { energy() {}, word() {}, frame() { h.canvas.dispatchEvent(new Event("webglcontextlost")); } } as unknown as Swordsman;
  const h = companionWith(actor);
  h.companion.sync(true, false);
  await flush();
  const draw = h.frames.values().next().value!;
  h.frames.clear();
  draw(100);
  expect(h.frames.size).toBe(0);
  h.companion.dispose();
});

it("a late actor knows the first key was already pressed", async () => {
  let locked = false;
  const actor = { lock() { locked = true; }, energy() {}, word() {} } as unknown as Swordsman;
  const { companion, doc, frames } = companionWith(actor);
  companion.sync(true, false);
  companion.on({ type: "key", ok: true, word: 0, pos: 0 });
  await flush();
  expect(locked).toBe(true);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  expect(frames.size).toBe(0);
  companion.dispose();
});

it("cancels obsolete warmups and the last one on disposal", async () => {
  const { companion } = companionWith({} as Swordsman);
  const signals: AbortSignal[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    signals.push(init.signal!);
    await new Promise<void>(resolve => init.signal!.addEventListener("abort", () => resolve()));
    return { ok: false };
  });
  const first = companion.warm("ghost");
  const second = companion.warm("palace");
  expect(signals.map(s => s.aborted)).toEqual([true, false]);
  companion.dispose();
  expect(signals[1]!.aborted).toBe(true);
  await Promise.all([first, second]);
});
