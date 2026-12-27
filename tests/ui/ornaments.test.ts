import { existsSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { World } from "../../src/content/types";
import { createMenu } from "../../src/ui/menu";
import { attachOrnaments, ORNAMENTS, ornamentBox, ornamentFor, ornamentLean, ornamentScale, ornamentShift, type Edges, type OrnamentScreen } from "../../src/ui/ornaments";
import { ORNAMENT_CSS } from "../../src/ui/ornaments/css";
import { CRESTS } from "../../src/ui/ornaments/table";
import { createResults } from "../../src/ui/results";
import { createShopStrip } from "../../src/ui/shop-strip";
import { createReviewCard } from "../../src/ui/review-card";
import { createQuickSettings } from "../../src/app/quick";
import { createWaveCard, leadSpecies, summarizeBoss, summarizeWave } from "../../src/ui/wave-card";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const ART = new URL("../../public/assets/immortality-cultivation/ui/ornaments/", import.meta.url);
const SCREENS = Object.keys(ORNAMENTS) as OrnamentScreen[];
/** Each panel where the approved captures have it (1920 × 1080). */
const PANELS: Record<OrnamentScreen, Edges> = {
  results: { left: 505, top: 45, right: 1416, bottom: 857 },
  loss: { left: 505, top: 122, right: 1416, bottom: 781 },
  pause: { left: 636, top: 278, right: 1285, bottom: 803 },
  shop: { left: 1398, top: 71, right: 1912, bottom: 901 },
  boss: { left: 8, top: 508, right: 416, bottom: 904 },
  wave: { left: 8, top: 184, right: 464, bottom: 480 },
  settings: { left: 160, top: 32, right: 1760, bottom: 1051 },
  review: { left: 577, top: 199, right: 1343, bottom: 714 },
  hall: { left: 326, top: 259, right: 1380, bottom: 698 },
};
const SIDES = (screen: OrnamentScreen) => ORNAMENTS[screen].inside ? ["back", "inside", "front"] : ["back", "front"];
const specOf = (screen: OrnamentScreen) => ornamentFor(ORNAMENTS[screen], "nham-vien")!;
const layersOf = (screen: OrnamentScreen) => [...specOf(screen).back, ...specOf(screen).inside ?? [], ...specOf(screen).front];
const edges = (left: number, top: number, width: number, height: number): Edges => ({ left, top, right: left + width, bottom: top + height });

/** jsdom has no layout: rects come from this map, hosts fill the view. */
function page(width = 1920, height = 1080) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><main class="ic-overlay"></main></body></html>', { url: "http://localhost/", pretendToBeVisual: true });
  const win = dom.window, doc = win.document as Document;
  const rects = new Map<Element, Edges>();
  const view = { width, height };
  win.Element.prototype.getBoundingClientRect = function (this: Element) {
    const full = this.matches("main, .ic-menu-veil, .kit-qs__dialog"), e = rects.get(this) ?? { left: 0, top: 0, right: full ? view.width : 0, bottom: full ? view.height : 0 };
    return { ...e, x: e.left, y: e.top, width: e.right - e.left, height: e.bottom - e.top };
  };
  const decode = vi.fn(() => Promise.resolve());
  win.HTMLImageElement.prototype.decode = decode;
  const host = doc.querySelector("main") as HTMLElement;
  const boxes = () => [...doc.querySelectorAll<HTMLElement>(".ic-orn")];
  const settle = () => new Promise(done => setTimeout(done, 0));
  const panel = (screen: OrnamentScreen, at: Edges = PANELS[screen]) => {
    const node = doc.createElement("section");
    node.hidden = true;
    node.dataset.lead = "nham-vien";
    host.append(node);
    rects.set(node, at);
    if (screen === "hall") {
      node.innerHTML = '<section class="tt-home"><p class="tt-row"></p></section>';
      rects.set(node.querySelector(".tt-row")!, at);
      rects.set(node, edges(0, 48, view.width, 980));
    }
    return node;
  };
  return { dom, win, doc, host, rects, view, decode, boxes, settle, panel };
}

let p: ReturnType<typeof page>;
beforeEach(() => { p = page(); });
afterEach(() => { p.dom.window.close(); });

describe("panel ornaments", () => {
  it("names only files that exist, within the 2.5 MB budget", () => {
    const files = new Set(SCREENS.flatMap(screen => layersOf(screen).map(item => item.file).filter(Boolean)).concat(Object.values(CRESTS).map(crest => crest.file)));
    // Art is not in Git: a clean checkout has no folder to check.
    if (!existsSync(ART)) return;
    for (const file of files) expect(existsSync(new URL(file + ".webp", ART)), file).toBe(true);
    // Everything in the folder ships, so everything counts; a picture no screen names stays in art-src.
    const shipped = readdirSync(ART).filter(name => name.endsWith(".webp"));
    expect(shipped.filter(name => !files.has(name.slice(0, -5)))).toEqual([]);
    expect(shipped.reduce((sum, name) => sum + statSync(new URL(name, ART)).size, 0)).toBeLessThan(2_500_000);
  });

  it.each(SCREENS)("%s: loads and mounts on open, leaves nothing on close, and comes back", async (screen) => {
    const panel = p.panel(screen);
    attachOrnaments(screen, panel);
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
    expect(p.doc.querySelectorAll("img")).toHaveLength(0); // nothing is fetched before the first open
    expect(p.doc.getElementById("ic-ornaments-css")).toBeNull();

    for (let round = 0; round < 2; round += 1) {
      panel.hidden = false;
      await p.settle();
      expect(p.boxes().map(box => box.dataset.side)).toEqual(SIDES(screen));
      expect(p.host.querySelectorAll("[data-layer]")).toHaveLength(layersOf(screen).length);
      expect(panel.previousElementSibling).toBe(p.boxes()[0]);
      expect(panel.nextElementSibling).toBe(p.boxes().at(-1));
      expect(p.boxes().every(box => box.dataset.ready === "")).toBe(true);
      panel.hidden = true;
      await p.settle();
      expect(p.boxes()).toHaveLength(0);
      expect(p.doc.querySelectorAll("img")).toHaveLength(0);
    }
    expect(p.doc.querySelectorAll("#ic-ornaments-css")).toHaveLength(1);
  });

  it("shows the pictures only once they are decoded, and survives a missing file", async () => {
    let fail = (): void => {};
    p.decode.mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(new Error("404")); }));
    const panel = p.panel("pause");
    attachOrnaments("pause", panel);
    panel.hidden = false;
    await p.settle();
    expect(p.boxes()).toHaveLength(2);
    expect(p.boxes().some(box => "ready" in box.dataset)).toBe(false);
    fail();
    await p.settle();
    expect(p.boxes().every(box => "ready" in box.dataset)).toBe(true);
  });

  it("goes away with a panel that is removed while open", async () => {
    const panel = p.panel("results");
    attachOrnaments("results", panel);
    panel.hidden = false;
    await p.settle();
    panel.remove();
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
  });

  it.each(SCREENS)("%s: takes no focus, no pointer and no name", async (screen) => {
    const button = p.doc.createElement("button");
    p.host.append(button);
    const panel = p.panel(screen);
    attachOrnaments(screen, panel);
    button.focus();
    panel.hidden = false;
    await p.settle();
    expect(p.doc.activeElement).toBe(button);
    for (const box of p.boxes()) {
      expect(box.getAttribute("aria-hidden")).toBe("true");
      expect(box.textContent).toBe("");
      expect(box.querySelectorAll("button,a,input,[tabindex],[role],[title],[data-keepout]")).toHaveLength(0);
      expect([...box.querySelectorAll("img")].every(image => image.alt === "" && !image.draggable)).toBe(true);
      expect(p.win.getComputedStyle(box).pointerEvents).toBe("none");
      for (const node of box.children) expect(p.win.getComputedStyle(node).pointerEvents).toBe("none");
    }
  });

  it("moves with the panel and the view, and hides when the room runs out", async () => {
    const panel = p.panel("results");
    attachOrnaments("results", panel);
    panel.hidden = false;
    await p.settle();
    const figure = () => p.host.querySelector<HTMLElement>('[data-layer="cultivator"]');
    expect([figure()!.style.left, figure()!.style.top, figure()!.style.width]).toEqual(["1366px", "92px", "595px"]);
    // 1280 × 720: 0.57 of the size.
    Object.assign(p.view, { width: 1280, height: 720 });
    p.rects.set(panel, edges(270, 20, 740, 575));
    p.doc.documentElement.style.setProperty("--ic-text-scale", "1.5");
    await p.settle();
    expect(parseInt(figure()!.style.width)).toBe(338);
    p.rects.set(panel, edges(100, 20, 1080, 575));
    p.doc.documentElement.style.setProperty("--ic-text-scale", "1.25");
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
  });

  it("scales by the room beside the panel", () => {
    expect(ornamentScale(ORNAMENTS.results, 1920, 1080, PANELS.results)).toBe(1);
    expect(ornamentScale(ORNAMENTS.pause, 1280, 720, edges(360, 134, 560, 452))).toBeCloseTo(.667, 2);
    expect(ornamentScale(ORNAMENTS.pause, 1280, 720, edges(190, 60, 900, 600))).toBe(0); // Know-How page
    expect(ornamentScale(ORNAMENTS.shop, 1280, 720, edges(930, 66, 342, 511))).toBeCloseTo(.667, 2);
    expect(ornamentScale(ORNAMENTS.shop, 1000, 560, edges(760, 66, 232, 400))).toBe(0);
    expect(ornamentScale(ORNAMENTS.boss, 1920, 1080, PANELS.boss)).toBe(1);
    expect(ornamentScale(ORNAMENTS.shop, 1280, 720, edges(1003, 66, 269, 511))).toBeCloseTo(.667, 2); // the mouse drawer
    // On the right side of the field the wolf would stand on the enemy lanes.
    expect(ornamentScale(ORNAMENTS.boss, 1920, 1080, edges(1456, 508, 456, 396))).toBe(0);
  });

  it("never lies over another card or reaches the enemy lanes", () => {
    const beside = edges(934, 71, 456, 178);
    expect(ornamentScale(ORNAMENTS.shop, 1920, 1080, PANELS.shop, [beside])).toBe(0);
    expect(ornamentScale(ORNAMENTS.shop, 1920, 1080, PANELS.shop, [edges(8, 726, 456, 178)])).toBe(1);
    for (const at of [PANELS.boss, edges(8, 185, 456, 394)]) {
      const scale = ornamentScale(ORNAMENTS.boss, 1920, 1080, at);
      const wolf = ornamentBox(ORNAMENTS.boss.back.find(item => item.id === "wolf")!, scale, 1920, 1080, at);
      expect(scale).toBeGreaterThan(.8);
      expect(wolf.right).toBeLessThanOrEqual(1920 * .36 + 1);
    }
  });

  it("keeps every layer in front of a panel clear of its text column", () => {
    // The boss card's inner frame starts 25 px in, the shop's first row 71 px down.
    for (const [screen, inset] of [["results", 20], ["loss", 20], ["pause", 21], ["shop", 26], ["boss", 26]] as const) {
      for (const item of ORNAMENTS[screen].front) {
        if (item.id === "mane" || item.id === "frame-embers") continue; // the tufts reach 25 px, the masked glow 22 px
        const box = ornamentBox(item, 1, 1920, 1080, PANELS[screen]);
        if (screen === "shop" && box.top < PANELS.shop.top + 60) {
          // The crest and its light: over the empty corner, left of the title.
          expect(box.right, item.id).toBeLessThanOrEqual(PANELS.shop.left + 188);
          if (item.id === "mirror") expect(box.right).toBeLessThanOrEqual(PANELS.shop.left + 46);
        } else if (item.ax === "panel-left") expect(box.right, item.id).toBeLessThanOrEqual(PANELS[screen].left + inset);
        else expect(box.left, item.id).toBeGreaterThanOrEqual(PANELS[screen].right - inset);
      }
    }
  });

  it("keeps the figure whole where the room sets the size", () => {
    const narrow = edges(270, 20, 740, 555);
    const scale = ornamentScale(ORNAMENTS.results, 1280, 720, narrow);
    const lean = ornamentLean(ORNAMENTS.results, scale, 1280, 720, narrow);
    expect(lean).toBeLessThan(-30);
    const figure = ornamentBox(ORNAMENTS.results.back.find(item => item.id === "cultivator")!, scale, 1280, 720, { ...narrow, right: narrow.right + lean });
    expect(figure.right).toBeLessThanOrEqual(1281);
    expect(ornamentLean(ORNAMENTS.results, 1, 1920, 1080, PANELS.results)).toBe(0); // the approved picture stays
  });

  it("measures the panel at rest, not at the start of its opening animation", async () => {
    const panel = p.panel("pause", edges(640.9, 281.5, 638.2, 516.9));
    Object.defineProperties(panel, { offsetWidth: { value: 648 }, offsetHeight: { value: 525 } });
    attachOrnaments("pause", panel);
    panel.hidden = false;
    await p.settle();
    const shadow = () => p.host.querySelector<HTMLElement>(".ic-orn__shadow")!.style;
    expect(parseFloat(shadow().left)).toBeCloseTo(636, 0);
    expect(shadow().width).toBe("648px");
    // The animation's end brings the exact box, without a resize.
    p.rects.set(panel, edges(636, 277.6, 648.3, 524.8));
    panel.dispatchEvent(new p.win.Event("animationend"));
    expect([shadow().left, shadow().top]).toEqual(["636px", "277.6px"]);
  });

  it("waits for the mist strips too", async () => {
    const panel = p.panel("pause");
    attachOrnaments("pause", panel);
    panel.hidden = false;
    await p.settle();
    expect(p.decode).toHaveBeenCalledTimes(layersOf("pause").length);
  });

  it("Shop: the glass shows the chosen ware, and the notices make way", async () => {
    const panel = p.panel("shop");
    panel.innerHTML = '<div class="ic-shop__detail"><img class="ic-shop__portrait" src="/a.webp"></div>';
    attachOrnaments("shop", panel);
    panel.hidden = false;
    await p.settle();
    const ware = () => p.host.querySelector<HTMLImageElement>('[data-layer="ware"]')!;
    expect(ware().src).toBe("http://localhost/a.webp");
    panel.firstElementChild!.innerHTML = '<img class="ic-shop__portrait" src="/b.webp">';
    await p.settle();
    expect(ware().src).toBe("http://localhost/b.webp");
    const mirror = ornamentBox(ORNAMENTS.shop.front.find(item => item.id === "mirror")!, 1, 1920, 1080, PANELS.shop);
    const reach = parseFloat(p.host.style.getPropertyValue("--ic-orn-reach"));
    expect(PANELS.shop.left - reach).toBeLessThan(mirror.left + 24); // 24 px of the box is soft shadow
    panel.hidden = true;
    await p.settle();
    expect(p.host.style.getPropertyValue("--ic-orn-reach")).toBe("");
  });

  it("hides the right half of the scarf when a short panel would show the cut", async () => {
    const panel = p.panel("results");
    attachOrnaments("results", panel);
    panel.hidden = false;
    await p.settle();
    const hidden = () => [...p.host.querySelectorAll<HTMLElement>('[data-layer^="scarf"]')].map(node => node.hidden);
    expect(hidden()).toEqual([false, false]);
    p.rects.set(panel, edges(505, 200, 911, 490));
    p.doc.documentElement.style.setProperty("--ic-text-scale", "1.1");
    await p.settle();
    expect(hidden()).toEqual([true, false]);
  });

  it("stands still with reduced motion, and only moves on the compositor", async () => {
    const panel = p.panel("boss");
    attachOrnaments("boss", panel);
    panel.hidden = false;
    await p.settle();
    expect(p.boxes()[0]!.querySelectorAll("[data-move]").length).toBeGreaterThan(0);
    expect(ORNAMENT_CSS).toMatch(/html\[data-motion="reduce"\] \.ic-orn, html\[data-motion="reduce"\] \.ic-orn \* \{ animation:none !important; transition:none !important; \}/);
    const moved = new Set([...ORNAMENT_CSS.matchAll(/@keyframes[\s\S]*?\n(?=@|html)|@keyframes[^\n]*/g)].flatMap(([body]) => [...body.matchAll(/([a-z-]+):(?!root)/g)].map(m => m[1]!)).filter(name => !name.startsWith("--")));
    expect([...moved].filter(name => !["transform", "opacity", "rotate", "scale", "translate"].includes(name))).toEqual([]);
    // Written place: base opacity and base rotation do not depend on the animation.
    for (const node of p.host.querySelectorAll<HTMLElement>("[data-layer]")) expect(node.style.getPropertyValue("--o-op")).not.toBe("");
  });

  it("the eye moves with the wolf's head", async () => {
    const panel = p.panel("boss");
    attachOrnaments("boss", panel);
    panel.hidden = false;
    await p.settle();
    const eye = p.host.querySelector<HTMLElement>('[data-layer="eye"]')!;
    expect(eye.parentElement!.dataset.layer).toBe("wolf");
    expect([eye.style.left, eye.style.top]).toEqual(["265px", "92px"]);
  });
});

describe("panel ornaments, second batch", () => {
  it("wave crest: one head for each species, centred in the halo with the ring in sight", () => {
    const halo = ORNAMENTS.wave.back.find(item => item.id === "halo")!.box;
    const cx = halo[0] + halo[2] / 2, cy = halo[1] + halo[3] * .5097;
    for (const [id, crest] of Object.entries(CRESTS)) {
      const [x, y, w, h] = crest.solid[0]!;
      expect(Math.hypot(x + w / 2 - cx, y + h / 2 - cy), id).toBeLessThan(1);
      expect(w, id).toBeLessThan(halo[2] * .64); // narrower than the ring
      expect(y + h, id).toBeLessThan(60); // above the card's first divider
    }
    expect(ornamentFor(ORNAMENTS.wave, "taotie")).toBeNull();
    expect(ornamentFor(ORNAMENTS.boss)).not.toBeNull();
  });

  it("wave crest: smaller beside another panel, then gone", () => {
    const spec = ornamentFor(ORNAMENTS.wave, "thiet-giap-tru")!;
    expect(ornamentScale(spec, 1920, 1080, PANELS.wave, [edges(8, 65, 359, 57)])).toBe(1); // the vitals end left of it
    const card = edges(8, 184, 304, 200), vitals = edges(8, 64, 360, 56);
    const scale = ornamentScale(spec, 1280, 720, card, [vitals]);
    expect(scale).toBeGreaterThan(.5);
    expect(scale).toBeLessThan(.667);
    expect(card.top + spec.front[1]!.solid![0]![1] * scale).toBeGreaterThanOrEqual(vitals.bottom - 1);
    expect(ornamentScale(spec, 1280, 720, card, [edges(8, 64, 360, 100)])).toBe(0);
  });

  it("wave crest: follows the lead, and shows nothing for a beast without one", async () => {
    const panel = p.panel("wave");
    attachOrnaments("wave", panel);
    panel.hidden = false;
    await p.settle();
    const src = () => p.host.querySelector<HTMLImageElement>('[data-layer="crest"]')?.src;
    expect(src()).toMatch(/crest-nham-vien\.webp$/);
    panel.dataset.lead = "hoa-nha";
    await p.settle();
    expect(src()).toMatch(/crest-hoa-nha\.webp$/);
    expect(p.boxes()).toHaveLength(2);
    panel.dataset.lead = "taotie";
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
  });

  it("wave crest: the halo keeps off the vitals, and the last wave burns", async () => {
    const card = edges(8, 184, 456, 296), vitals = edges(8, 65, 359, 57), halo = ORNAMENTS.wave.back.find(item => item.id === "halo")!;
    const seen = ornamentBox(halo, 1, 1920, 1080, card), rays = (seen.right - seen.left) * .43; // the mask ends them there
    expect((seen.left + seen.right) / 2 - rays).toBeGreaterThan(vitals.right + 8);
    const panel = p.panel("wave"), shown = () => [...p.host.querySelectorAll<HTMLElement>('[data-layer^="last-"]')].map(node => !node.hidden);
    attachOrnaments("wave", panel);
    panel.hidden = false;
    await p.settle();
    expect(shown()).toEqual(Array(5).fill(false));
    panel.dataset.last = "";
    await p.settle();
    expect(shown()).toEqual(Array(5).fill(true));
    delete panel.dataset.last;
    await p.settle();
    expect(shown()).toEqual(Array(5).fill(false));
  });

  it("steps back to half strength while a mechanism waits for its slot", () => {
    expect(ORNAMENT_CSS).toMatch(/\[data-target\]\) \.ic-orn\[data-dims\]\[data-ready\] \{ opacity:\.5;/);
  });

  it("Settings: the relic keeps its size and passes behind the description, whatever its height", async () => {
    const panel = p.panel("settings");
    panel.innerHTML = '<aside class="ic-preview"></aside>';
    const preview = panel.firstElementChild!, relic = () => p.host.querySelector<HTMLElement>('[data-layer="armillary"]')!;
    p.rects.set(preview, edges(1331, 138, 370, 196));
    attachOrnaments("settings", panel);
    panel.hidden = false;
    await p.settle();
    const front = () => p.boxes().at(-1)!.style.clipPath, size = relic().style.width, first = relic();
    expect(front()).toContain("M1331 138V334H1701V138Z");
    p.rects.set(preview, edges(1331, 138, 370, 640));
    preview.append("a longer description");
    await p.settle();
    expect(relic()).toBe(first);
    expect(relic().style.width).toBe(size);
    expect(front()).toContain("M1331 138V778H1701V138Z");
  });

  it("Settings: the relic stays inside a narrow screen and off the text", () => {
    const spec = ORNAMENTS.settings;
    expect([ornamentScale(spec, 1920, 1080, PANELS.settings), ornamentShift(spec, 1, 1920, PANELS.settings)]).toEqual([1, 0]);
    const small = edges(25.6, 18, 1228.8, 684), scale = ornamentScale(spec, 1280, 720, small), shift = ornamentShift(spec, scale, 1280, small);
    expect(scale).toBeCloseTo(.519, 2);
    expect(shift).toBeLessThan(-40);
    const relic = ornamentBox(spec.front.find(item => item.id === "armillary")!, scale, 1280, 720, { ...small, right: small.right + shift });
    expect(relic.right).toBeLessThan(1250);
    // The rows and the key hints still win.
    const tall = edges(980, 100, 238, 390), fit = ornamentScale(spec, 1280, 720, small, [tall]);
    expect(fit).toBeLessThan(scale);
    expect(small.bottom - 500 * fit).toBeGreaterThanOrEqual(tall.bottom - 1);
    expect(ornamentScale(spec, 1280, 720, small, [edges(980, 100, 238, 560)])).toBe(0);
  });

  it("Review: the elder keeps off the answers and the wave card", () => {
    const answers = edges(613, 360, 694, 200), card = edges(8, 672, 456, 232);
    expect(ornamentScale(ORNAMENTS.review, 1920, 1080, PANELS.review, [answers, card])).toBe(1);
    expect(ornamentScale(ORNAMENTS.review, 1920, 1080, PANELS.review, [edges(1456, 300, 456, 400)])).toBe(0);
  });

  it.each([["the drawer first", true], ["the review first", false]])("Review: the elder leaves the open Shop drawer free, %s", async (_, drawerFirst) => {
    const drawer = p.doc.createElement("aside"), panel = p.panel("review");
    drawer.className = "ic-shop";
    drawer.hidden = !drawerFirst;
    p.rects.set(drawer, edges(1512, 71, 400, 830));
    p.host.append(drawer);
    attachOrnaments("review", panel);
    panel.hidden = false;
    await p.settle();
    expect(p.boxes()).toHaveLength(drawerFirst ? 0 : 2);
    drawer.hidden = false;
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
    drawer.hidden = true;
    await p.settle();
    expect(p.boxes()).toHaveLength(2);
  });

  it("Meditation Hall: ends the list where the elder begins, and leaves a list too narrow alone", async () => {
    const panel = p.panel("hall"), keep = () => p.host.style.getPropertyValue("--ic-orn-keep");
    attachOrnaments("hall", panel);
    panel.hidden = false;
    await p.settle();
    expect(keep()).toBe("540px");
    const elder = () => p.host.querySelector<HTMLElement>('[data-layer="elder"]')!;
    // The box in the panel starts at the panel's own corner: 1380 − 25, 1080 − 681 − 48.
    expect([elder().style.left, elder().style.top]).toEqual(["1355px", "351px"]);
    expect(1380 - 25 + 552.2 * .995).toBeLessThan(1911); // the whole sleeve inside the frame

    const kept = elder(), list = panel.querySelector(".tt-home")!;
    list.innerHTML = '<p class="tt-row"></p>'; // each key draws the list anew
    p.rects.set(list.firstElementChild!, PANELS.hall);
    await p.settle();
    expect(elder()).toBe(kept);

    p.doc.documentElement.style.fontSize = "38px";
    await p.settle();
    expect([p.boxes().length, keep()]).toEqual([0, ""]);
    p.doc.documentElement.style.fontSize = "";
    await p.settle();
    expect(p.boxes()).toHaveLength(3);
    panel.innerHTML = "<section>another screen</section>";
    await p.settle();
    expect([p.boxes().length, keep()]).toEqual([0, ""]);
  });
});

describe("the panels", () => {
  const info = { local: { hp: 0, hpMax: 600, x: 0, z: 0 } } as unknown as FrameInfo;
  const world = {
    stage, preset: "balanced", phase: "prep", tick: 30000, phaseEndsAt: 30600, formation: { heart: 712, heartMax: 1000 }, waves: { index: 0, endedThrough: 6 },
    economy: { wallets: [{ linhSa: 230, thuHach: 9 }] }, stats: { kills: 451, words: 128, grades: [20, 61, 18, 22, 7] },
  } as unknown as World;

  it("Results: one full painting per outcome without floating figures", async () => {
    const results = createResults(p.host, { reduced: () => true });
    p.rects.set(p.host.querySelector(".ic-results")!, PANELS.results);
    for (const [outcome, scene] of [["victory", "win"], ["defeat", "lose"], ["retreat", "pause"]] as const) {
      results.show(outcome);
      results.frame(world, info);
      await p.settle();
      expect(p.boxes(), outcome).toHaveLength(0);
      expect(p.host.querySelector('.ic-results[data-scene="' + scene + '"] > .ic-painting')).not.toBeNull();
      results.hide();
      await p.settle();
      expect(p.boxes()).toHaveLength(0);
    }
    results.show("victory");
    results.frame(world, info);
    await p.settle();
    results.dispose();
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
  });

  it("Pause: inside the veil, and the menu keeps its focus", async () => {
    const menu = createMenu(p.host, { now: () => 0 });
    p.rects.set(p.host.querySelector(".ic-menu")!, PANELS.pause);
    menu.open();
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
    expect(p.host.querySelector('.ic-menu-veil[data-scene="pause"] > .ic-painting')).not.toBeNull();
    expect(p.doc.activeElement?.textContent).toBe("Resume");
    menu.close();
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
  });

  it("Wave card: the Wolf King on the boss card, the leading beast on the others", async () => {
    const card = createWaveCard(p.host);
    p.rects.set(p.host.querySelector(".ic-wave")!, PANELS.boss);
    const seen = async (): Promise<string | undefined> => { await p.settle(); return p.host.querySelector<HTMLImageElement>('[data-layer="crest"]')?.src.replace(/.*crest-|\.webp/g, ""); };
    const crests = [];
    for (let n = 1; n <= 6; n += 1) { card.preview(summarizeWave(stage, n)); crests.push(await seen()); }
    expect(crests).toEqual(["nham-vien", "thiet-giap-tru", "thiet-giap-tru", "lang-dau-dan", "thiet-giap-tru", "lang-dau-dan"]);
    expect(p.host.querySelector<HTMLElement>(".ic-wave")!.dataset.last).toBe("");
    expect(crests).toEqual([1, 2, 3, 4, 5, 6].map(n => leadSpecies(summarizeWave(stage, n)!)));
    expect(p.boxes().map(box => box.dataset.screen)).toEqual(["wave", "wave"]);
    card.preview(summarizeBoss(stage));
    await p.settle();
    expect(p.host.querySelector<HTMLElement>(".ic-wave")!.dataset.last).toBeUndefined();
    expect(p.boxes().map(box => box.dataset.screen)).toEqual(["boss", "boss"]);
    card.preview(null);
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
  });

  it("Review card: the elder comes and goes with it, and the focus stays on the card", async () => {
    const review = createReviewCard(p.host, () => true, 0);
    p.rects.set(p.host.querySelector(".ic-lpanel")!, PANELS.review);
    review.open([{ kind: "meaning-pick", text: "thank", wordId: "t", ipa: "", vi: "", choices: ["a", "b", "c"], answer: 1 } as never]);
    await p.settle();
    expect(p.boxes().map(box => box.dataset.screen)).toEqual(["review", "review"]);
    expect(p.doc.activeElement).toBe(p.host.querySelector(".ic-lpanel"));
    review.close();
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
  });

  it("Settings: no independent figures behind the dialog", async () => {
    for (const [name, value] of Object.entries({ document: p.doc, window: p.win, CustomEvent: p.win.CustomEvent })) vi.stubGlobal(name, value); // a11y-dialog reads the globals
    const quick = createQuickSettings({ host: p.host, getValues: () => ({}), onChange: () => {}, context: "title" } as never);
    const panel = p.host.querySelector('[data-panel="settings"] .kit-qs__panel')!;
    p.rects.set(panel, PANELS.settings);
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
    quick.open("settings");
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
    expect(panel.closest(".kit-qs__dialog")?.getAttribute("aria-hidden")).not.toBe("true");
    quick.dismiss(false);
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
    quick.destroy();
    vi.unstubAllGlobals();
  });

  it("Wave card: in a real match the lull before the Boss shows it", async () => {
    const card = createWaveCard(p.host);
    p.rects.set(p.host.querySelector(".ic-wave")!, PANELS.boss);
    const lull = { ...world, phase: "lull", waves: { index: 6, total: 6 } } as unknown as World;
    card.frame(lull, info);
    await p.settle();
    expect(p.host.querySelector(".ic-wave")!.textContent).toContain("Boss in 10 s");
    expect(p.boxes()).toHaveLength(2);
    card.frame({ ...lull, phase: "boss" } as World, info);
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
  });

  it("Shop: the painted screen wears no old frame art", async () => {
    const strip = createShopStrip(p.host, { send: () => true } as never, 0);
    const root = p.host.querySelector<HTMLElement>('[data-ui="shop-strip"]')!;
    p.rects.set(root, PANELS.shop);
    root.hidden = false;
    await p.settle();
    expect(p.boxes()).toHaveLength(0);
    strip.dispose();
  });
});
