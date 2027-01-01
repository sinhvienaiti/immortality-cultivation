import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { createShopView } from "../../src/ui/shop-view";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

function shop() {
  const doc: Document = new JSDOM().window.document;
  const media = doc.defaultView!.HTMLMediaElement.prototype;
  media.canPlayType = () => "probably";
  media.play = vi.fn(async () => {});
  media.pause = media.load = vi.fn();
  const noop = () => {};
  const view = createShopView(doc.body, doc.createElement("div"), {
    tab: noop, item: noop, row: noop, act: noop, close: noop,
  });
  const state: Parameters<typeof view.render>[0] = {
    souls: false, item: 0, held: -1, selected: -1, rows: [], wallet: 0, prices: [10, 11, 12],
    offers: [
      { id: "loi-phu-tru", rank: "Common" },
      { id: "loi-phu-tru", rank: "Rare" },
      { id: "kiem-thung", rank: "Epic" },
    ],
    map: {}, message: "", confirming: false, refused: false,
  };
  const video = () => doc.querySelector("video");
  return { doc, view, state, video };
}

it("uses the hovered or armed offer, preserves playback on redraw and leaves the grid still", () => {
  const { doc, view, state, video } = shop();
  view.render(state);
  const first = video()!;
  expect(first.src).toMatch(/loi-phu-tru-mem\.mp4$/);
  view.render({ ...state, wallet: 20 });
  expect(video()).toBe(first);
  doc.querySelector<HTMLElement>('[data-offer="1"]')!.dispatchEvent(new doc.defaultView!.Event("mouseenter"));
  expect(first.hasAttribute("src")).toBe(false);
  expect(video()!.src).toMatch(/loi-phu-tru-hiem\.mp4$/);
  view.render({ ...state, held: 2 });
  expect(video()!.src).toMatch(/kiem-thung-cuc\.mp4$/);
  expect(doc.querySelectorAll("video")).toHaveLength(1);
  expect(doc.querySelector(".ic-shop__goods video")).toBeNull();
  const last = video()!;
  view.reset();
  expect(last.hasAttribute("src")).toBe(false);
  expect(video()).toBeNull();
});

it("keeps the correct still on error, motion changes and stale play rejection", async () => {
  const { doc, view, state, video } = shop();
  const motion = doc.documentElement.dataset;
  motion.motion = "reduce";
  view.render(state);
  expect(video()).toBeNull();
  motion.motion = "full";
  await Promise.resolve();
  const first = video()!;
  first.dispatchEvent(new doc.defaultView!.Event("playing"));
  const still = doc.querySelector<HTMLImageElement>(".ic-shop__portrait")!;
  expect(still.hidden).toBe(true);
  first.dispatchEvent(new doc.defaultView!.Event("error"));
  expect(video()).toBeNull();
  expect(still.hidden).toBe(false);
  const media = doc.defaultView!.HTMLMediaElement.prototype;
  vi.mocked(media.play).mockRejectedValueOnce(new Error("blocked"));
  view.render({ ...state, item: 1 });
  view.render({ ...state, item: 2 });
  await Promise.resolve();
  expect(video()!.src).toMatch(/kiem-thung-cuc\.mp4$/);
  motion.motion = "reduce";
  await Promise.resolve();
  expect(video()).toBeNull();
  expect(still.hidden).toBe(false);
  expect(still.src).toMatch(/afterglow-blades-192.webp$/);
  view.dispose();
  motion.motion = "full";
  await Promise.resolve();
  expect(video()).toBeNull();
});

it("keeps Binding net lit without requesting a missing film on open and on return", () => {
  const { doc, view, state, video } = shop();
  const net: typeof state = { ...state, offers: [{ id:"phong-an-vong", rank:"Epic" }] };
  view.render(net);
  const still = doc.querySelector<HTMLImageElement>(".ic-shop__portrait")!;
  expect(still.src).toMatch(/binding-lattice-192.webp$/);
  expect(still.style.getPropertyValue("--relic-light")).toBeTruthy();
  expect(video()).toBeNull();
  view.render(state);
  const film = video()!;
  film.dispatchEvent(new doc.defaultView!.Event("playing"));
  view.render(net);
  expect(film.hasAttribute("src")).toBe(false);
  expect(video()).toBeNull();
  expect(still.hidden).toBe(false);
  expect(still.src).toMatch(/binding-lattice-192.webp$/);
  view.dispose();
});

it("replaces the last portrait when the next visit starts on Binding net", () => {
  const { doc, view, state, video } = shop();
  view.render(state);
  view.reset();
  view.render({ ...state, offers: [{ id:"phong-an-vong", rank:"Common" }] });
  const still = doc.querySelector<HTMLImageElement>(".ic-shop__portrait")!;
  expect(still.src).toMatch(/binding-lattice-192.webp$/);
  expect(still.hidden).toBe(false);
  expect(video()).toBeNull();
  view.dispose();
});

it("matches the printed rarity even when fixed stock has no ranked offers", () => {
  const { doc, view, state, video } = shop();
  const fixed = { ...state, offers: undefined, prices: [10, 11, 12, 13, 14, 15] };
  view.render(fixed);
  const tiles = doc.querySelectorAll<HTMLElement>("[data-offer]");
  expect(tiles).toHaveLength(6);
  for (const tile of tiles) {
    view.render({ ...fixed, item: Number(tile.dataset.offer) });
    const id = tile.dataset.item;
    if (id === "phong-an-vong") {
      expect(video()).toBeNull();
    } else {
      const suffix = tile.dataset.rank === "Rare" ? "hiem" : "mem";
      expect(video()!.src).toContain("/relics/" + id + "-" + suffix + ".mp4");
    }
  }
  view.dispose();
});

it.each(["fixed", "ranked"])("ignores late hover events after closing and reopening %s stock", stock => {
  const { doc, view, state, video } = shop();
  const s = stock === "fixed"
    ? { ...state, offers: undefined, prices: [10, 11, 12, 13, 14, 15] }
    : { ...state, item: 2 };
  view.render(s);
  const tile = doc.querySelector<HTMLElement>('[data-offer="1"]')!;
  const pointer = (type: string) => tile.dispatchEvent(new doc.defaultView!.Event(type));
  pointer("mouseenter");
  expect(video()!.src).toContain("loi-phu-tru-");
  view.reset();
  pointer("mouseleave");
  expect(doc.querySelectorAll("video")).toHaveLength(0);
  expect(doc.querySelector(".ic-shop__portrait")!.hasAttribute("src")).toBe(false);
  view.render({ ...state, item: 0, offers: [{ id: "phong-an-vong", rank: "Rare" }] });
  pointer("mouseenter");
  pointer("mouseleave");
  expect(doc.querySelectorAll("video")).toHaveLength(0);
  expect(doc.querySelector<HTMLImageElement>(".ic-shop__portrait")!.src).toMatch(/binding-lattice-192.webp$/);
  view.dispose();
});
