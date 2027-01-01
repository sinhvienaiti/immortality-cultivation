import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { PerspectiveCamera, Scene } from "three";
import { optionsFromUrl } from "../../src/app/app";
import { createMatchRunner, rebuild } from "../../src/app/match";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { SOULS } from "../../src/content/data/souls";
import { IceStrike } from "../../src/ui/ice-strike";
import { Turns } from "../../src/ui/element-strike";
import { createStrikes, StrikePool } from "../../src/ui/soul-strike";
import { type Element, strikes, wordElement } from "../../src/view/souls/element";
import { SoulVessel } from "../../src/view/souls/vessel";
import { FIRE_FRAGMENT } from "../../src/view/souls/hoa-shader";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
afterEach(() => vi.restoreAllMocks());

it("chooses once per Classic match and remembers the element through JSON and replay", () => {
  const header = survivalHeader({ arena:"open", preset:"balanced", policy:"stand", bot:"standard", skills:DEFAULT_SKILLS, seed:1, souls:1 });
  let previous: Element = "jade";
  const seen = new Set<Element>();
  for (let i = 0; i < 200; i++) {
    const element = wordElement({ ...header, previous });
    expect(element).not.toBe(previous);
    if (element === "jade") throw Error("Classic requires an element");
    seen.add(element);
    previous = element;
  }
  expect(seen).toEqual(new Set(["fire", "ice", "thunder"]));
  const runner = createMatchRunner({ ...header, wordElement: "ice" });
  const replay = JSON.parse(JSON.stringify(runner.replay()));
  const again = rebuild(replay.header, replay.body, 0, false);
  expect(wordElement(again.header)).toBe("ice");
  expect(again.hashes()).toEqual(createMatchRunner(header).hashes());
});

it("each bag visits all four styles, does not repeat at a boundary and keeps live hits stable", () => {
  const turns = new Turns();
  let last = -1;
  for (let j = 0; j < 100; j++) {
    const seen = new Set<number>();
    for (let i = j * 4; i < j * 4 + 4; i++) {
      const draw = turns.of(i);
      expect(draw).not.toBe(last);
      if (i) expect(turns.of(i - 1)).toBe(last);
      seen.add(draw);
      last = draw;
    }
    expect(seen.size).toBe(4);
  }
});

function art() {
  const { window } = new JSDOM("<body></body>");
  const doc: Document = window.document;
  const loaded: HTMLImageElement[] = [];
  window.HTMLImageElement.prototype.decode = async function(this: HTMLImageElement) { loaded.push(this); };
  const draws: string[] = [];
  const context = new Proxy({
    drawImage(image: HTMLImageElement) { if (image.src) draws.push(image.src.split("/").pop()!); }, createRadialGradient: () => ({ addColorStop() {} }) },
    { get: (o,k) => Reflect.get(o,k) ?? (() => {}) });
  window.HTMLCanvasElement.prototype.getContext = () => context;
  return { doc, loaded, window, draws };
}

it.each(["heart", "twin-tide", "daily-trial", "king-hunt", "hidden-paths", "word-garden"])(
  "keeps %s out of elemental artwork even with the old trial query", async mode => {
    const options = optionsFromUrl("?mode=" + mode + "&he=hoa&kieu=2&ket=1", false);
    expect(options.souls).toBeUndefined();
    const element = wordElement({ mode: "survival", souls: options.souls, wordElement: "fire" });
    expect(element).toBe("jade");
    const { doc, loaded, window } = art();
    const strikes = createStrikes(doc.body, element);
    await strikes.ready;
    expect(loaded.some(image => image.src.includes("/he-"))).toBe(false);
    strikes.dispose();
    window.close();
  });

it.each([["fire","hoa",3],["ice","bang",6],["thunder","loi",6]] as const)(
  "decodes only %s and releases the canvas and sheets", async (element, prefix, count) => {
    const { doc, loaded, window } = art();
    const layer = createStrikes(doc.body, element);
    await layer.ready;
    expect(loaded).toHaveLength(count);
    expect(loaded.every(image => image.src.includes("/he-" + prefix + "-") || (element !== "fire" && image.src.endsWith("/he-loe.webp")))).toBe(true);
    expect(FIRE_FRAGMENT(element)).not.toBe(FIRE_FRAGMENT("jade"));
    layer.dispose();
    expect(loaded.every(image => image.getAttribute("src") === "")).toBe(true);
    expect(doc.querySelector("canvas")).toBeNull();
    window.close();
  });

it.each(["fire", "ice", "thunder"] as const)("reduced %s is only a 120 ms flash and a stationary, accurate vessel", element => {
  const pool = new StrikePool(strikes[element]);
  const h = pool.trigger(3, 0, "a", 0, null, true);
  pool.advance(10, true, false);
  expect(h.pose).toMatchObject({ scale:1, flash:1, spikes:0, ring:0, flip:0 });
  pool.advance(129, true, false);
  expect(h.pose.flash).toBeGreaterThan(0);
  pool.advance(130, true, false);
  expect(pool.at(3,0)).toBeUndefined();

  const scene = new Scene(), camera = new PerspectiveCamera(28,16/9,1,400);
  const vessel = new SoulVessel(scene, element);
  const u = vessel.meshes[0]!.material.uniforms;
  for (const count of [0, 3, 12, SOULS.limit, 2, 0]) {
    vessel.take(1);
    vessel.place(camera,1920,1080,1100,1050,240,count/SOULS.limit,.016,1,true);
    expect(u.level!.value).toBeCloseTo((count/SOULS.limit) ** .62);
    for (const key of ["time", "gulp", "flash", "slosh"]) expect(u[key]!.value).toBe(0);
    expect(u.frame!.value[2]).toBe(0);
  }
  vessel.dispose();
  expect(scene.children).toHaveLength(0);
});

it("rolls once per key, never twice in a row, by key seven, about one in four", () => {
  const { doc, window } = art();
  class Probe extends IceStrike { readonly roll = this.flashes; }
  const painter = new Probe(doc, doc.createElement("canvas").getContext("2d")!, String);
  const h = new StrikePool().hits[0]!;
  let seed = 1547;
  const rng = vi.spyOn(Math, "random").mockImplementation(() =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32));
  let count = 0, last = -1;
  for (let i = 0; i < 10000; i++) {
    h.id = Math.floor(i / 5); h.index = i % 5;
    const lit = painter.roll(h);
    if (lit) {
      if (last >= 0) expect(i - last).toBeGreaterThan(1);
      last = i; count++;
    }
    expect(i - last).toBeLessThan(7);
    expect(painter.roll(h)).toBe(lit);
  }
  expect(count).toBeGreaterThan(2200);
  expect(count).toBeLessThan(2800);
  rng.mockReturnValue(.99999);
  for (let i = 0; i < 7; i++) { h.id++; if (painter.roll(h)) break; }
  for (let i = 1; i <= 14; i++) {
    h.id++;
    expect(painter.roll(h)).toBe(i === 7 || i === 14);
  }
  painter.dispose(); window.close();
});

it.each(["ice", "thunder"] as const)("%s draws one crescent per bag of four keys or endings, never in reduced motion", async element => {
  const { doc, loaded, window, draws } = art();
  const layer = createStrikes(doc.body, element);
  await layer.ready;
  for (const image of loaded) Object.defineProperties(image, {
    complete: { value: true }, naturalWidth: { value: 768 },
  });
  const hoop = element === "ice" ? "he-bang-vong.webp" : "he-loi-vong.webp";
  let time = 0, id = 0;
  for (const last of [false, true]) {
    let crescents = 0;
    for (let j = 0; j < 4; j++) {
      draws.length = 0;
      layer.pool.triggerScreen(++id, 0, "a", 160, 120, 32, last);
      for (let f = 0; f < 60; f++) layer.render(null, null, time + f * 1000 / 60, false, false);
      if (draws.includes(hoop)) crescents++;
      time += 1000;
    }
    expect(crescents).toBe(1);
  }
  vi.spyOn(Math, "random").mockReturnValue(0);
  for (const reduced of [true, false]) {
    draws.length = 0;
    for (let i = 0; i < 4; i++) {
      layer.pool.triggerScreen(++id, 0, "b", 160, 120, 32);
      for (const ms of [0, 39, 65, 95, 181]) layer.render(null, null, time + ms, reduced, false);
      time += 1000;
    }
    expect(draws.includes("he-loe.webp")).toBe(!reduced);
    if (reduced) expect(draws).not.toContain(hoop);
  }
  layer.dispose(); window.close();
});

it("warms four scales, closes every scratch bitmap and skips cancelled loads", async () => {
  const { doc, loaded, window } = art();
  const close = vi.fn(), copy = vi.fn();
  class Surface {
    getContext() { return { drawImage: copy }; }
    transferToImageBitmap() { return { close }; }
  }
  vi.stubGlobal("OffscreenCanvas", Surface);
  try {
    const layer = createStrikes(doc.body, "thunder");
    await layer.ready;
    expect(copy).toHaveBeenCalledTimes(24);
    expect(loaded.every(image => image.getAttribute("src"))).toBe(true);
    layer.dispose();
    expect(loaded.every(image => image.getAttribute("src") === "")).toBe(true);
    expect(close).toHaveBeenCalledTimes(24);
    const cancelled = createStrikes(doc.body, "ice");
    cancelled.dispose();
    await cancelled.ready;
    expect(copy).toHaveBeenCalledTimes(24);
    expect(close).toHaveBeenCalledTimes(24);
  } finally {
    vi.unstubAllGlobals();
    window.close();
  }
});
