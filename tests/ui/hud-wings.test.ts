import { describe, expect, it, vi } from "vitest";
import type { FrameInfo, Presenter } from "../../src/app/contracts";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { createWorld } from "../../src/sim/world";
import { consumeTalisman, dropTalisman, stepTalismans, unlockSlot, upgradeSlot } from "../../src/sim/talismans";
import { slotEntry, stepWords, typeKey } from "../../src/sim/words";
import { createBanQuyet } from "../../src/ui/ban-quyet";
import { hudWingsLayout } from "../../src/ui/screen-zones";
import { pouchView } from "../../src/ui/talisman-pouch";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";
import { TestDocument, type TestNode } from "./word-fx-dom";

const cls = (name: string) => (n: TestNode) => n.className.split(" ").includes(name);
function setup(mode: "talisman" | "slots" = "talisman", width = 1920, height = 1080) {
  const world = createWorld(THANH_THACH_AI, 604, testHeader({ seed: 604, mode: "survival", skillMode: mode, deck: coldDeck() }));
  world.phase = "wave";
  world.heroes!.forEach(h => { h.x = 0; h.z = 0; });
  stepWords(world);
  const doc = new TestDocument(); Object.assign(doc.defaultView, { innerWidth: width, innerHeight: height });
  const host = doc.createElement("main");
  const presenter = createBanQuyet(host as unknown as HTMLElement, 0);
  const frame = (now = 0) => { presenter.onEvents(world.events.drain(), world); presenter.frame(world, { now } as FrameInfo); };
  const cell = (slot: number) => host.find(n => n.dataset.wordKey === `slot-${slot}`)!;
  const pick = (id: Parameters<typeof dropTalisman>[1]) => { dropTalisman(world, id, 0, 0, "elite"); stepTalismans(world); stepWords(world); };
  return { world, doc, host, presenter, frame, cell, pick };
}

describe("604 frameless wings", () => {
  it.each([[1920, 1080], [1280, 720]])("anchors clear of hero and stays in the vertical band at %i × %i", (w, h) => {
    const layout = hudWingsLayout(w, h);
    expect(layout.slots).toHaveLength(4);
    for (const r of [...layout.slots, ...layout.pouch]) {
      expect(r.y).toBeGreaterThanOrEqual(68);
      expect(r.y + r.h).toBeLessThanOrEqual(h - 12);
      expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(w);
    }
    expect(layout.slots[0]!.font).toBeGreaterThanOrEqual(32);
    layout.slots.slice(1).forEach(r => {
      expect(r.font).toBeGreaterThanOrEqual(28);
      expect(Math.abs(r.x + r.w / 2 - w / 2)).toBeGreaterThanOrEqual(w === 1920 ? 300 : 200);
    });
    expect(layout.slots[0]!.y / h).toBeCloseTo(.67, 2);
    if (w === 1920) layout.slots.forEach(r => expect(r.y).toBeGreaterThan(600));
  });
  it("reads initial locked slots without needing an event, with no locked word", () => {
    const { world, frame, host, cell } = setup(); world.events.drain(); frame();
    expect(host.find(cls("ic-hud-wings"))).toBeDefined();
    expect(cell(3).dataset.unlocked).toBe("false");
    expect(cell(3).find(cls("ic-bq__word"))!.textContent).toBe("");
    expect(cell(3).style.getPropertyValue("--slot-opacity")).toBe("0.35");
    expect(cell(5).hidden).toBe(true);
    expect(cell(1).find(cls("ic-wing-icon"))!.getAttribute("src")).toContain("crystal/phi-kiem.webp");
  });
  it("uses authoritative grade history each frame and flashes only once for 300 ms", () => {
    const { world, frame, cell } = setup(); frame();
    unlockSlot(world, 0, 3); upgradeSlot(world, 0, 3, "mastery"); frame(20);
    expect(cell(3).dataset.unlocked).toBe("true"); expect(cell(3).dataset.flash).toBe("true");
    expect(cell(3).all(cls("ic-wing-grade")).filter(n => !n.hidden).map(n => n.dataset.grade)).toEqual(["mastery"]);
    frame(319); expect(cell(3).dataset.flash).toBe("true"); frame(320); expect(cell(3).dataset.flash).toBe("false");
    world.talismans!.slotState[0]![3]!.grades.push("adept"); world.talismans!.slotState[0]![3]!.level++;
    frame(350); expect(cell(3).all(cls("ic-wing-grade")).filter(n => !n.hidden)).toHaveLength(2);
    expect(cell(3).dataset.flash).toBe("false");
    world.talismans!.slotState[0]![3]!.grades.push("heaven-sent"); world.talismans!.slotState[0]![3]!.level++;
    frame(370);
    expect(cell(3).all(cls("ic-wing-grade")).map(n => n.getAttribute("src")?.split("/").at(-1))).toEqual(["grade-jade.png", "grade-blue.png", "grade-gold.png"]);
  });
  it("uses the same painted frame for cooling and ready slots and clips its cooldown layer", () => {
    const { world, frame, cell } = setup(); frame();
    const entry = slotEntry(world, 0, 2)!; entry.state = "cooldown"; entry.until = world.tick + 180; entry.kitSlot = -1;
    frame(30); const c = cell(2);
    expect(c.dataset.cooling).toBe("true");
    expect(c.find(cls("ic-wing-cooldown"))!.style.getPropertyValue("clip-path")).toContain("polygon(");
    expect(c.find(cls("ic-wing-edge"))!.getAttribute("src")).toBe(cell(1).find(cls("ic-wing-edge"))!.getAttribute("src"));
  });
  it("reuses existing typing feedback and allocates no nodes over 120 frames", () => {
    const { world, doc, host, frame, cell, pick } = setup(); pick("cloudpiercer"); frame(); frame(300);
    const created = doc.created, count = host.all(() => true).length;
    const e = slotEntry(world, 0, 1)!;
    typeKey(world, { type: "key", seat: 0, letter: e.text.charCodeAt(0) - 97, ms: 0, origin: { x: 0, z: 0 }, aim: null }); frame(320);
    expect(cell(1).find(cls("is-done"))).toBeDefined();
    for (let i = 1; i <= 120; i++) frame(320 + i * 16);
    expect(doc.created).toBe(created); expect(host.all(() => true).length).toBe(count);
  });
  it("retains pouch text while counts are unchanged and updates capacity and accessible item labels", () => {
    const { world, host, frame, pick } = setup(); frame();
    const count = host.find(cls("ic-pouch-count"))!, cells = host.all(cls("ic-pouch-cell"));
    const writes = vi.spyOn(count, "textContent", "set");
    const labels = cells.map(cell => vi.spyOn(cell, "setAttribute"));
    for (let i = 1; i <= 120; i++) frame(i * 16);
    expect(writes).not.toHaveBeenCalled();
    expect(labels.every(spy => spy.mock.calls.every(([name]) => name !== "aria-label"))).toBe(true);
    world.talismans!.pouchSize[0] = 4; frame(2000);
    expect(count.textContent).toBe("Talismans 0 / 4");
    expect(writes).toHaveBeenCalledTimes(1);
    pick("cloudpiercer"); frame(2100);
    expect(count.textContent).toBe("Talismans 1 / 4");
    expect(writes).toHaveBeenCalledTimes(2);
    expect(cells[0]!.getAttribute("aria-label")).toContain("type ");
    expect(cells[0]!.getAttribute("aria-label")).not.toBe("Empty talisman slot");
  });
  it("retains item label nodes while their cooldown changes", () => {
    const { world, host, frame } = setup("slots");
    Object.assign(world, { consumables: { seats: [{ slots: [{ item: "hoi-xuan-dan", count: 2 }], cooldownUntil: world.tick + 240 }] } });
    frame();
    const name = host.find(cls("ic-bq__items"))!.find(cls("ic-bq__name"))!;
    const children = [...name.children], created = name.ownerDocument.created;
    for (let i = 1; i <= 100; i++) { world.tick++; frame(i * 16); }
    expect(name.children).toEqual(children);
    expect(name.ownerDocument.created).toBe(created);
    expect(name.textContent).toContain("Healing pill");
    world.consumables!.seats[0]!.slots[0]!.item = null;
    world.consumables!.seats[0]!.slots[0]!.count = 0; frame(1700);
    expect(name.textContent).toContain("Empty");
    expect(name.children[0]).not.toBe(children[0]);
  });
  it("keeps the legacy mode DOM and its five cells intact", () => {
    const { host, frame, cell } = setup("slots"); frame();
    expect(host.find(cls("ic-hud-wings"))).toBeUndefined(); expect(host.find(cls("ic-talisman-pouch"))).toBeUndefined();
    expect(cell(5).hidden).toBe(false); expect(host.find(cls("ic-bq__items"))!.children).toHaveLength(3);
  });
  it("keeps pouch art and half the wisps at 0.6 speed while suppressing slot flashes", () => {
    const { doc, host, world, pick, frame, cell } = setup(); pick("swordfall-formation"); frame();
    doc.documentElement.dataset.motion = "reduce"; unlockSlot(world, 0, 3); frame(40);
    expect(cell(3).dataset.flash).toBe("false");
    expect(host.find(cls("ic-hud-wings"))!.dataset.reduced).toBe("true");
    const wisps = host.all(cls("ic-pouch-wisp")).filter(n => !n.hidden);
    expect(wisps).toHaveLength(1);
    expect(wisps[0]!.style.getPropertyValue("--wisp-alpha")).toBe("0.6");
  });
  it("removes all wings and pouch nodes on dispose", () => {
    const { host, frame, presenter } = setup(); frame(); (presenter as Presenter).dispose(); expect(host.children).toHaveLength(0);
  });
});

describe("604 tiered talisman pouch", () => {
  it.each([['cloudpiercer', 'mortal'], ['swordfall-formation', 'spirit'], ['celestial-sword-rain', 'heaven']] as const)("uses the chosen %s image and tier edge", (id, tier) => {
    const { world, pick, frame, host } = setup(); pick(id); frame();
    const item = pouchView(world, 0)[0]!; expect(item.tier).toBe(tier); expect(item.art).toContain(tier);
    expect(item.art).toContain("drop-" + tier + ".v1.hud");
    const node = host.find(n => n.dataset.pouchUid === String(item.uid))!;
    expect(node.dataset.tier).toBe(tier); expect(node.find(cls("ic-pouch-edge"))!.getAttribute("src")).toContain(`edge-${tier}`);
    expect(node.find(cls("ic-bq__word"))!.textContent).not.toBe("");
  });
  it("uses the correct team clock, sealed state and fourth capacity", () => {
    const { world, pick, frame, host } = setup(); pick("cloudpiercer"); pick("sword-ward");
    world.talismans!.realmCooldownUntil = 600; frame();
    expect(pouchView(world, 0).map(p => p.cooling)).toEqual([true, false]);
    const item = world.talismans!.pouch[0]![0]!; item.sealed = true; item.sealedUntil = 1800; frame(20);
    const node = host.find(n => n.dataset.pouchUid === String(item.uid))!; expect(node.dataset.sealed).toBe("true"); expect(node.find(cls("ic-pouch-seal"))!.hidden).toBe(false);
    expect(node.style.getPropertyValue("--pouch-opacity")).toBe("0.35");
    expect(host.all(cls("ic-pouch-cell")).filter(n => !n.hidden)).toHaveLength(3);
    world.talismans!.pouchSize[0] = 4; frame(30); expect(host.all(cls("ic-pouch-cell")).filter(n => !n.hidden)).toHaveLength(4);
  });
});

it("604 pouch shares correct-letter, wrong-letter and reduced-motion feedback", () => {
  const { world, pick, frame, host, doc } = setup(); pick("cloudpiercer"); frame(); frame(300);
  const item = world.talismans!.pouch[0]![0]!, entry = world.words.live[item.wordIndex]!;
  const send = (letter: string) => typeKey(world, { type: "key", seat: 0, letter: letter.charCodeAt(0) - 97, ms: 0, origin: { x: 0, z: 0 }, aim: null });
  send(entry.text[0]!); frame(320);
  const node = host.find(n => n.dataset.pouchUid === String(item.uid))!;
  expect(node.find(cls("is-done"))).toBeDefined();
  const wrong = entry.text[entry.typed] === "z" ? "x" : "z";
  send(wrong); frame(330); expect(node.style.getPropertyValue("--word-error")).toBe("1");
  doc.documentElement.dataset.motion = "reduce"; frame(350); frame(550);
  expect(node.find(cls("ic-bq__word"))!.children.every(n => n.style.getPropertyValue("transform") === "scale(1)")).toBe(true);
});

it("does not add a second ready animation to talisman wings",()=>{
  const {world,doc,host,frame}=setup();
  const animate=vi.fn(()=>({}));
  const create=doc.createElement.bind(doc);
  doc.createElement=tag=>Object.assign(create(tag),{animate});
  frame();
  const entry=slotEntry(world,0,2)!;
  entry.state="cooldown"; entry.until=world.tick+120; frame(10);
  entry.state="ready";frame(2100);
  expect(host.find(cls("ic-bq__ready"))).toBeUndefined();
  expect(animate).not.toHaveBeenCalled();
});

it("xg43 clears pickup state when a different talisman moves into the same cell", () => {
  const { world, pick, frame, host, presenter } = setup();
  pick("cloudpiercer");
  pick("sword-ward");
  frame();
  const [first, next] = pouchView(world, 0);
  const cell = host.find(n => n.dataset.pouchUid === String(first!.uid))!;
  cell.dataset.incoming = cell.dataset.arrival = "true";
  consumeTalisman(world, 0, first!.uid);
  frame(950);
  expect(cell.dataset.pouchUid).toBe(String(next!.uid));
  expect(cell.dataset.incoming).toBeUndefined();
  expect(cell.dataset.arrival).toBeUndefined();
  presenter.dispose();
});
