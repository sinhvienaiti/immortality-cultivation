import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { frameFor, placement, safe, tabs } from "../../src/ui/tab-frames";
import { createTabStage, type StageOptions } from "../../src/ui/tab-stage";
import { startStageLab } from "../../src/lab/tab-stage";
import { figureMotion } from "../../src/ui/tab-motion";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const cleanups: (() => void)[] = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  vi.unstubAllGlobals();
});
function setup() {
  const dom = new JSDOM("<body><main></main></body>", { url: "http://localhost/?stage=1" });
  const win: Window = dom.window;
  const host = win.document.querySelector("main")!;
  const frames = new Map<number, FrameRequestCallback>();
  let serial = 0, now = 0;
  win.requestAnimationFrame = cb => { frames.set(++serial, cb); return serial; };
  win.cancelAnimationFrame = id => { frames.delete(id); };
  function tick(count = 1) {
    for (let i = 0; i < count; i++) {
      now += 40;
      const callbacks = [...frames.values()];
      frames.clear();
      for (const cb of callbacks) cb(now);
    }
  }
  const decode = vi.fn(async () => {});
  dom.window.HTMLImageElement.prototype.decode = decode;
  const stage = createTabStage(host);
  cleanups.push(() => { stage.close(); win.close(); });
  return { stage, host, frames, tick, decode, win: dom.window };
}
const full = { quality: "high", reduced: false } as const;
const art = {
  still: "portrait.webp",
  layers: { front: "props.png", counter: "counter.png", body: "body.png", eyes: "eyes.png", held: "fan.png" },
};
function drivers() {
  const sky = {
    ready: Promise.resolve(), state: "live", draw: vi.fn(), hideActor: vi.fn(), target: vi.fn(), buy: vi.fn(), close: vi.fn(),
  };
  const relief = vi.fn(() => sky);
  const pose = {
    step: vi.fn(), select: vi.fn(), buy: vi.fn(), pose: new Float32Array(4), look: new Float32Array(4),
    hair: new Float32Array(416), silk: new Float32Array(144), spark: new Float32Array(4),
  };
  const actor = { rig: {}, seed: 319, air: { data: new Float32Array(256), update: vi.fn() }, apply: vi.fn(), close: vi.fn() };
  const load = vi.fn(async () => actor);
  const cast = figureMotion(() => pose, load);
  const options: StageOptions = { ...full, relief, portrait: { ...art, cast } };
  return { sky, relief, actor, pose, load, options };
}

it("keeps the lab behind the explicit development switch", () => {
  const entry = readFileSync("src/main.ts", "utf8");
  expect(entry).toMatch(/if \(import.meta.env.DEV && new URLSearchParams\(location.search\).get\("stage"\) === "1"\) \{\s+const .*?await import\("\.\/lab\/tab-stage"\)/);
});

it("reserves the left copy, tabs and keys in all twelve frames, including oversized plates", () => {
  expect(tabs).toHaveLength(12);
  for (const tab of tabs) {
    const f = frameFor(tab);
    expect(f.horizon).toBe(520);
    expect(f.turnLeftDeg).toBeGreaterThanOrEqual(20);
    expect(f.turnLeftDeg).toBeLessThanOrEqual(35);
    expect(f.layers).toEqual(expect.arrayContaining(["body", "eyes", "hair", "sleeves", "hands"]));
    expect(existsSync("public/assets/immortality-cultivation/ui/backdrops/nen-" + f.backdrop + "-1920.webp")).toBe(true);
    for (const source of [undefined, { width: 4000, height: 100, head: 30 }, { width: 200, height: 9000, head: 85 }]) {
      const rect = placement(f, source);
      expect(rect.x).toBeGreaterThanOrEqual(Math.max(safe.left, f.box.x));
      expect(rect.y).toBeGreaterThanOrEqual(Math.max(safe.top, f.box.y));
      expect(rect.x + rect.width).toBeLessThanOrEqual(Math.min(safe.right, f.box.x + f.box.width));
      expect(rect.y + rect.height).toBeLessThanOrEqual(Math.min(safe.bottom, f.box.y + f.box.height));
    }
  }
  expect(frameFor("shop").counterY).toBe(860);
  expect(placement(frameFor("character"), { width: 900, height: 1600, head: 180 }).height).toBe(800);
  expect(() => placement(frameFor("skills"), { width: 1, height: 1, head: NaN })).toThrow();
});

it("loads on open in paint order, clips the actor and routes one clock to xa317 and xa319", async () => {
  const { stage, host, frames, tick, decode } = setup();
  const { options, sky, relief, pose, actor } = drivers();
  expect(decode).not.toHaveBeenCalled();
  await stage.open("shop", options);
  const images = [...host.querySelectorAll("img")];
  expect(images.map(img => img.dataset.layer)).toEqual(["background", "body", "eyes", "held", "counter", "front"]);
  expect(host.querySelector<HTMLElement>("[data-actor]")!.style.overflow).toBe("hidden");
  expect(host.firstElementChild!.getAttribute("aria-hidden")).toBe("true");
  expect(relief).toHaveBeenCalledWith(expect.anything(), 1, expect.objectContaining({ manual: true }));
  expect(sky.hideActor).toHaveBeenCalledWith(true);
  expect(sky.draw).toHaveBeenCalledWith(0);
  tick(2);
  expect(pose.step).toHaveBeenLastCalledWith(.04, .04, actor.air, 0, 0, false);
  expect(sky.draw).toHaveBeenLastCalledWith(.04);
  expect(actor.apply).toHaveBeenCalledWith(pose);
  expect(actor.air.update).toHaveBeenLastCalledWith(.04, .04);
  host.firstElementChild!.getBoundingClientRect = () => ({ left: 20, top: 10, width: 960, height: 540 }) as DOMRect;
  host.getBoundingClientRect = () => ({ left: 370, top: 250, width: 20, height: 60 }) as DOMRect;
  stage.target(host);
  stage.buy("Legendary");
  expect(sky.target).toHaveBeenCalledWith(host);
  expect(sky.buy).toHaveBeenCalledTimes(1);
  expect(pose.select).toHaveBeenCalledWith(-.125, 0);
  expect(pose.buy).toHaveBeenCalledWith("Legendary", true);
  // A mesh writer can detach source plates after upload. They still belong to the stage.
  images.find(img => img.dataset.layer === "body")!.remove();
  stage.close();
  stage.close();
  expect(actor.close).toHaveBeenCalledTimes(1);
  expect(sky.close).toHaveBeenCalledTimes(1);
  expect(frames.size).toBe(0);
  expect(host.childElementCount).toBe(0);
  expect(images.every(img => !img.hasAttribute("src"))).toBe(true);
});

it.each([{ quality: "low" } as const, { reduced: true }])("uses only stills and stops the old clock for %o", async flags => {
  const { stage, host, frames } = setup();
  const { options, load, relief, actor } = drivers();
  await stage.open("shop", options);
  for (const tab of tabs) await stage.open(tab, { ...options, ...flags });
  expect(load).toHaveBeenCalledTimes(1);
  expect(relief).toHaveBeenCalledTimes(1);
  expect(actor.close).toHaveBeenCalledTimes(1);
  expect(frames.size).toBe(0);
  expect([...host.querySelectorAll("img")].map(img => img.dataset.layer)).toEqual(["background", "still"]);
});

it("keeps the previous scene through decode, dissolves, then releases it even on rapid swaps", async () => {
  const { stage, host, frames, tick, decode } = setup();
  const { options, sky, actor } = drivers();
  await stage.open("shop", options);
  let finish!: () => void;
  decode.mockImplementationOnce(() => new Promise<void>(r => { finish = r; }));
  const next = stage.open("skills", full);
  tick(4);
  expect(host.lastElementChild!.getAttribute("data-scene")).toBe("skills");
  expect(sky.close).not.toHaveBeenCalled();
  finish();
  await next;
  tick(5);
  expect(host.lastElementChild!.getAttribute("style")).toContain("opacity: 0.5");
  tick(5);
  expect(actor.close).toHaveBeenCalledTimes(1);
  expect(frames.size).toBe(0);
  for (const tab of tabs) {
    await stage.open(tab, options);
    expect(host.childElementCount).toBeLessThanOrEqual(2);
    expect(frames.size).toBe(1);
  }
  stage.close();
  expect(host.childElementCount).toBe(0);
  expect(frames.size).toBe(0);
  expect(sky.close).toHaveBeenCalledTimes(13);
  expect(actor.close).toHaveBeenCalledTimes(13);
});

it("never resurrects a late rig and drops partial loads after a decode error", async () => {
  const { stage, host, frames, decode } = setup();
  const { load, options, actor, sky } = drivers();
  let ready!: () => void, signalReady!: () => void;
  const started = new Promise<void>(r => { signalReady = r; });
  load.mockImplementationOnce(() => new Promise(resolve => {
    ready = () => resolve(actor);
    signalReady();
  }));
  const slow = stage.open("shop", options);
  await started;
  await stage.open("pause", full);
  expect(await slow).toBe(false);
  ready();
  await new Promise(resolve => setImmediate(resolve));
  expect(sky.close).toHaveBeenCalledTimes(1);
  expect(actor.close).toHaveBeenCalledTimes(1);
  decode.mockRejectedValueOnce(Error("bad image"));
  await expect(stage.open("words", options)).rejects.toThrow("bad image");
  expect(host.childElementCount).toBe(1);
  expect(host.firstElementChild!.getAttribute("data-scene")).toBe("pause");
  stage.close();
  expect(frames.size).toBe(0);
});

it("delivers the opening gaze after xa319 has advanced past zero", async () => {
  const { stage, host, tick } = setup();
  const { options, pose } = drivers();
  await stage.open("skills", options);
  host.firstElementChild!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1920, height: 1080 }) as DOMRect;
  host.getBoundingClientRect = () => ({ left: 720, top: 500, width: 240, height: 80 }) as DOMRect;
  stage.target(host);
  tick();
  expect(pose.select).not.toHaveBeenCalled();
  tick(4);
  expect(pose.select).toHaveBeenCalledTimes(1);
  expect(pose.select).toHaveBeenCalledWith(-.0625, 0);
});

it("disposes a pending relief before it can paint or start a rig", async () => {
  const { stage, host, frames } = setup();
  const { sky, relief, options, load } = drivers();
  let finish!: () => void;
  sky.ready = new Promise<void>(resolve => { finish = resolve; });
  const opening = stage.open("settings", options);
  await new Promise(resolve => setImmediate(resolve));
  expect(relief).toHaveBeenCalledTimes(1);
  stage.close();
  expect(await opening).toBe(false);
  finish();
  await new Promise(resolve => setImmediate(resolve));
  expect(sky.close).toHaveBeenCalledTimes(1);
  expect(sky.draw).not.toHaveBeenCalled();
  expect(load).not.toHaveBeenCalled();
  expect(frames.size).toBe(0);
  expect(host.childElementCount).toBe(0);
});

it("stops requesting frames when xa317 loses its context and only the still remains", async () => {
  const { stage, host, tick, frames } = setup();
  const { relief, sky } = drivers();
  await stage.open("pause", { ...full, relief });
  tick();
  const draws = sky.draw.mock.calls.length;
  sky.state = "context";
  tick(2);
  expect(sky.draw).toHaveBeenCalledTimes(draws);
  expect(frames.size).toBe(0);
  expect(host.querySelector('[data-layer="background"]')).toBeTruthy();
  stage.close();
  expect(sky.close).toHaveBeenCalledTimes(1);
});

it("mounts a self-contained rig inside the clipped plate without requiring a second body image", async () => {
  const { stage, host, tick, frames } = setup();
  const { actor, pose } = drivers();
  const cast = figureMotion(() => pose, async (_frame, plates, _signal, plate) => {
    expect(plates).toEqual({});
    expect(plate.parentElement?.dataset.actor).toBe(frameFor("shop").actor);
    expect(plate.style.overflow).toBe("hidden");
    plate.append(host.ownerDocument.createElement("canvas"));
    return actor;
  });
  await stage.open("shop", { ...full, portrait: { still: art.still, cast } });
  expect(host.querySelector("canvas")).toBeTruthy();
  expect(host.querySelectorAll("img")).toHaveLength(1);
  tick(2);
  await stage.open("pause", full);
  const count = actor.apply.mock.calls.length;
  tick(10);
  expect(actor.apply.mock.calls.length).toBeGreaterThan(count);
  expect(actor.close).toHaveBeenCalledTimes(1);
  expect(host.querySelector("canvas")).toBeNull();
  expect(frames.size).toBe(0);
});

it("opens every guide clear of the actual lab copy and releases files, listeners and frames", async () => {
  const { host, win, frames, tick } = setup();
  const media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  const revokeObjectURL = vi.fn();
  for (const key of ["window", "document", "location", "Option"]) vi.stubGlobal(key, win[key]);
  vi.stubGlobal("matchMedia", () => media);
  vi.stubGlobal("URL", { createObjectURL: () => "blob:sample", revokeObjectURL });
  const dispose = startStageLab(host, { quality: "high", motion: "system" });
  cleanups.push(dispose);
  const select = host.querySelector("select")!;
  const copy = host.querySelector("aside")!.style;
  const guide = host.querySelector<HTMLElement>(".guide")!;
  const output = host.querySelector("output")!;
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush();
  expect(select.options).toHaveLength(tabs.length);
  for (const tab of tabs) {
    select.value = tab;
    select.dispatchEvent(new win.Event("change"));
    await flush();
    tick(10);
    expect(output.textContent).toBe("Frame only");
    expect(host.querySelector("h1")!.textContent).toBe(frameFor(tab).label);
    const actor = host.querySelector<HTMLElement>("[data-actor]")!.style;
    for (const side of ["left", "top", "width", "height"] as const) {
      expect(guide.style[side]).toBe(actor[side]);
    }
    expect(parseFloat(copy.left) + parseFloat(copy.width)).toBeLessThan(parseFloat(actor.left));
    expect(parseFloat(copy.top)).toBeGreaterThanOrEqual(safe.top);
    expect(parseFloat(copy.top) + parseFloat(copy.height)).toBeLessThanOrEqual(safe.bottom);
    expect(guide.querySelector("b")!.hidden).toBe(tab !== "shop");
    expect(host.querySelectorAll("[data-scene]")).toHaveLength(1);
  }
  const file = host.querySelector<HTMLInputElement>("[type=file]")!;
  Object.defineProperty(file, "files", { value: [new win.File([], "sample.png")] });
  file.dispatchEvent(new win.Event("change"));
  await flush();
  expect(output.textContent).toBe("Preview");
  expect(frames.size).toBe(1);
  host.querySelector("button")!.click();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:sample");
  expect(frames.size).toBe(0);
  expect(host.querySelector("[data-scene]")).toBeNull();
  host.querySelector("button")!.click();
  await flush();
  expect(output.textContent).toBe("Frame only");
  dispose();
  expect(media.removeEventListener).toHaveBeenCalledWith("change", media.addEventListener.mock.calls[0]![1]);
  expect(host.childElementCount).toBe(0);
  expect(revokeObjectURL).toHaveBeenCalledTimes(1);
});
