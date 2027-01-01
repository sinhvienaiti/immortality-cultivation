import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/sim/skills", () => ({ resolveCast: vi.fn(() => true) }));
vi.mock("../../src/sim/chan-nguyen", () => ({ addChanNguyen: vi.fn() }));
vi.mock("../../src/sim/posture", () => ({ postureHit: vi.fn() }));

import type { World } from "../../src/content/types";
import { stepCasts } from "../../src/sim/cast";
import { resolveCast } from "../../src/sim/skills";
import { dealSeal, slotEntry, stepWords, typeKey } from "../../src/sim/words";
import type { FrameInfo } from "../../src/app/contracts";
import * as flights from "../../src/ui/word-flight";
import { TestDocument } from "./word-fx-dom";
import { createBanQuyet, banQuyetView, slotLabel, wordParts } from "../../src/ui/ban-quyet";
import { addBeast, key, makeWorld } from "../typing/world-fixture";

/** canon §6.1–6.3, §12.1, §12.3, D42: what the Bàn Quyết shows. */

beforeEach(() => {
  vi.mocked(resolveCast).mockReset().mockReturnValue(true);
});

function typeWord(world: World, text: string): void {
  for (const letter of text) {
    typeKey(world, key(world, letter));
    world.tick += 4;
    stepWords(world);
    stepCasts(world);
  }
}

describe("the Bàn Quyết view", () => {
  it("shows one meaning on the locked hinted skill, without revealing other words", () => {
    const { world } = makeWorld({ phase: "wave", preset: "relax" });
    stepWords(world);
    const entry = slotEntry(world, 0, 4)!;
    typeKey(world, key(world, entry.text[0]!));
    const gloss = () => ({ vi: "khu vườn", ipa: "" });
    const view = banQuyetView(world, 0, gloss);
    expect(view.slots[3]?.note).toBe("khu vườn");
    expect(view.slots.filter(cell => cell.note === "khu vườn")).toHaveLength(1);
    entry.hint = false;
    expect(banQuyetView(world, 0, gloss).slots[3]?.note).toBe("");
  });

  it("shows meaning immediately without changing the simulation when Learning is enabled", () => {
    const { world } = makeWorld({ phase: "wave" });
    stepWords(world);
    const entry = slotEntry(world, 0, 1)!;
    entry.hint = false;
    const before = JSON.stringify(world);
    expect(banQuyetView(world, 0, () => ({ vi: "nghĩa của từ", ipa: "" }), true).slots[0]?.note).toBe("nghĩa của từ");
    expect(JSON.stringify(world)).toBe(before);
    expect(banQuyetView(world, 0, () => ({ vi: "nghĩa của từ", ipa: "" }), false).slots[0]?.note).not.toBe("nghĩa của từ");
  });

  it("is dim with no live word outside the wave warning, waves and the boss phase", () => {
    const fx = makeWorld({ phase: "break", wave: 1 });
    stepWords(fx.world);
    const view = banQuyetView(fx.world, 0);
    expect(view.live).toBe(false);
    expect(view.slots.map((cell) => cell.state)).toEqual(["dim", "dim", "dim", "dim", "dim"]);
    expect(view.slots.every((cell) => cell.text === "")).toBe(true);
  });

  it("shows five slots with their skill names, ô 4's new word marked, ô 5 filling with Chân Nguyên", () => {
    const fx = makeWorld({ phase: "warning", wave: 0 });
    fx.world.seats[0]!.chanNguyenPm = 40_000;
    stepWords(fx.world);
    const view = banQuyetView(fx.world, 0);
    expect(view.live).toBe(true);
    expect(view.slots.map((cell) => cell.label)).toEqual(["Strike", "Pierce", "Ward", "Sword field", "Ultimate"]);
    expect(view.slots.slice(0, 4).every((cell) => cell.state === "ready" && cell.text.length >= 3)).toBe(true);
    expect(view.slots[3]!.fresh).toBe(true);
    expect(view.slots[4]).toMatchObject({ state: "cooldown", text: "", cool: 0.6, note: "Energy 40/100" });
    expect(view.chanNguyen).toBe(40);
    fx.world.seats[0]!.loadout = { guard: "dash", tamPhap: "kiem-tam" };
    expect(slotLabel(fx.world, 0, 3)).toBe("Dash");
  });

  it("follows typing, the held state, and the cooldown ring with the next word dim", () => {
    const fx = makeWorld({ phase: "wave", wave: 1 });
    stepWords(fx.world);
    const text = slotEntry(fx.world, 0, 2)!.text;
    typeKey(fx.world, key(fx.world, text[0]!));
    expect(banQuyetView(fx.world, 0).slots[1]).toMatchObject({ state: "typing", typed: 1, text });
    vi.mocked(resolveCast).mockReturnValue(false);
    typeWord(fx.world, text.slice(1));
    expect(banQuyetView(fx.world, 0).slots[1]).toMatchObject({ state: "held", text, note: "No target yet" });
    vi.mocked(resolveCast).mockReturnValue(true);
    fx.world.tick += 1;
    stepWords(fx.world);
    stepCasts(fx.world);
    const cooling = banQuyetView(fx.world, 0).slots[1]!;
    expect(cooling.state).toBe("cooldown");
    const learned = banQuyetView(fx.world, 0, () => ({ vi: "kiếm", ipa: "" }), true);
    expect(learned.slots[1]?.note).toMatch(/^Cooldown /);
    expect(cooling.preview).toBe(true);
    expect(cooling.text).not.toBe("");
    expect(cooling.cool).toBeCloseTo(1, 1);
  });

  it("adds an Ấn place while the seat has one, and đan phù cells with counts and the shared cooldown", () => {
    const fx = makeWorld({ phase: "wave", wave: 1 });
    stepWords(fx.world);
    dealSeal(fx.world, 0, addBeast(fx.world));
    (fx.world as unknown as { consumables: unknown }).consumables = {
      seats: [{ slots: [{ item: "hoi-xuan-dan", count: 2 }, { item: null, count: 0 }], cooldownUntil: fx.world.tick + 240 }],
    };
    const view = banQuyetView(fx.world, 0);
    expect(view.extras.map((cell) => [cell.key, cell.label])).toEqual([["seal-0", "Seal"]]);
    expect(view.extras[0]!.text.length).toBeGreaterThanOrEqual(3);
    expect(view.items.map((cell) => [cell.key, cell.label, cell.count, cell.empty])).toEqual([
      ["item-1", "Healing pill", 2, false],
      ["item-2", "", 0, true],
      ["item-3", "", 0, true],
    ]);
    expect(view.items[0]!.item).toBe("hoi-xuan-dan");
    expect(view.items[0]!.cool).toBeCloseTo(0.5, 5);
  });

  it("splits a word into typed letters, the initial prompt letter and the rest", () => {
    expect(wordParts("stone", 0)).toEqual({ done: "", first: "s", rest: "tone" });
    expect(wordParts("stone", 2)).toEqual({ done: "st", first: "", rest: "one" });
    expect(wordParts("", 0)).toEqual({ done: "", first: "", rest: "" });
  });
});

it("clips departing letters around the active gloss and releases the area when the hint clears", () => {
  const { world } = makeWorld({ phase: "wave", preset: "relax" });
  stepWords(world);
  const entry = slotEntry(world, 0, 4)!;
  const host = new TestDocument().createElement("main");
  const field = Object.freeze([{ x: 20, y: 40, w: 80, h: 50 }]);
  const create = vi.spyOn(flights, "createWordFlight");
  const bar = createBanQuyet(host as unknown as HTMLElement, 0, {
    gloss: () => ({ vi: "đêm, ban đêm", ipa: "" }), keepouts: () => field,
  });
  const paint = vi.spyOn(create.mock.results[0]!.value as ReturnType<typeof flights.createWordFlight>, "paint");
  create.mockRestore();
  const regions = (now: number) => {
    bar.frame(world, { now } as FrameInfo);
    return paint.mock.calls.at(-1)![2]!();
  };
  try {
    expect(regions(0)).toEqual(field);
    typeKey(world, key(world, entry.text[0]!));
    const note = host.find(n => n.dataset.wordKey === "slot-4")!.find(n => n.classList.contains("ic-bq__note"))!;
    note.getBoundingClientRect = () => ({ left: 1130, top: 930, width: 136, height: 32 });
    expect(regions(100)).toEqual([...field, { x: 1130, y: 930, w: 136, h: 32 }]);
    entry.hint = false;
    expect(regions(200)).toEqual(field);
  } finally {
    paint.mockRestore();
    bar.dispose();
  }
});

it("refreshes a prepared ultimate and all three item keycaps without a new cast", () => {
  const { world } = makeWorld({ phase: "wave" });
  stepWords(world);
  world.seats[0]!.chanNguyenPm = 100_000;
  stepWords(world);
  for (const char of slotEntry(world, 0, 5)!.text) typeKey(world, key(world, char));
  let map: Record<string, string> = {};
  const host = new TestDocument().createElement("main");
  const bar = createBanQuyet(host as unknown as HTMLElement, 0, { keymap: () => map });
  const check = (now: number, note: string, items: string[]) => {
    bar.frame(world, { now } as FrameInfo);
    const slot = host.find(n => n.dataset.wordKey === "slot-5")!;
    expect(slot.find(n => n.classList.contains("ic-bq__note"))!.textContent).toBe(note);
    expect(host.all(n => n.className === "ic-bq__key").map(n => n.textContent)).toEqual(items);
  };
  check(0, "Ultimate ready · Space", ["1", "2", "3"]);
  map = { ultimate: "Digit9", "item-1": "Digit4", "item-2": "Digit5", "item-3": "Digit6" };
  check(300, "Ultimate ready · 9", ["4", "5", "6"]);
  bar.dispose();
});

it.each(["full","reduce"])("shows a single independent ready corona in %s motion", motion=>{
  const doc=new TestDocument();
  doc.documentElement.dataset.motion=motion;
  const host=doc.createElement("main");
  const bar=createBanQuyet(host as unknown as HTMLElement,0);
  const animation={onfinish:()=>{}};
  const animate=vi.fn(()=>animation);
  const create=doc.createElement.bind(doc);
  doc.createElement=tag=>Object.assign(create(tag),{animate});
  const {world}=makeWorld({phase:"wave"});
  stepWords(world);
  const frame=(now:number,w=world)=>bar.frame(w,{now} as FrameInfo);
  frame(0);
  expect(animate).not.toHaveBeenCalled();
  const entry=slotEntry(world,0,1)!;
  entry.state="cooldown";entry.until=world.tick+30;frame(10);
  entry.state="ready";frame(510);frame(530);
  const pulse=host.find(n=>n.className==="ic-bq__ready")!;
  expect(pulse.parent!.dataset.slot).toBe("1");
  expect(pulse.parent!.find(n=>n.className==="ic-bq__ring")!.hidden).toBe(true);
  expect(animate).toHaveBeenCalledTimes(1);
  expect(animate).toHaveBeenCalledWith(expect.any(Array),{duration:motion==="reduce"?120:320});
  expect(JSON.stringify(animate.mock.calls).includes("scale")).toBe(motion==="full");
  animation.onfinish();
  expect(host.find(n=>n.className==="ic-bq__ready")).toBeUndefined();
  entry.state="cooldown";frame(2000);
  const other=makeWorld({phase:"wave"}).world;
  stepWords(other);frame(2200,other);
  expect(animate).toHaveBeenCalledTimes(1);
  bar.dispose();
});

it("keeps five skill captions and all three item keys in view with two Seals at 1040px", () => {
  const { world } = makeWorld({ phase: "wave" });
  stepWords(world);
  dealSeal(world, 0, addBeast(world));
  dealSeal(world, 0, addBeast(world));
  const doc = new TestDocument();
  doc.defaultView.innerWidth = 1040;
  doc.defaultView.innerHeight = 650;
  const host = doc.createElement("main");
  const bar = createBanQuyet(host as unknown as HTMLElement, 0);
  const root = host.find(node => node.classList.contains("ic-bq"))!;
  root.clientWidth = 1022;
  bar.frame(world, { now: 0 } as FrameInfo);
  // The two Seals now occupy a separate row above the five fixed tracks.
  expect(root.classList.contains("is-stacked")).toBe(true);
  for (const [row, count] of [["words", 5], ["extras", 2], ["items", 3]] as const) {
    expect(root.find(n => n.classList.contains("ic-bq__" + row))!.children).toHaveLength(count);
  }
  bar.dispose();
});
