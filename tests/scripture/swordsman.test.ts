import { expect, it, vi } from "vitest";
import { Frames, type Blow } from "../../src/scripture/swordsman/frames.js";
import { strings, finishers, legacy } from "../../src/scripture/swordsman/strings.js";
import { Motion, type Atlas } from "../../src/scripture/swordsman/motion.js";
// @ts-ignore The standalone Node lab uses plain ES modules.
import { atlas, check, fixture, simulate } from "../../scripts/scripture/swordsman/check.mjs";

const art: Atlas = atlas ?? fixture();

it("checks continuity, cadence, recovery and repeatability at four typing speeds and three frame steps", () => {
  expect(check(fixture())).toHaveLength(12);
});

it.skipIf(!atlas)("validates the packed sheets and measured positions at all four speeds", () => {
  expect(check()).toHaveLength(12);
});

function setup(data: Atlas = art) {
  const actor = new Frames(data);
  const show = {
    aim: vi.fn(), strike: vi.fn<(blow: Blow) => void>(), step: vi.fn(), rest: vi.fn(),
    energy: vi.fn(), miss: vi.fn(), fall: vi.fn(), front: vi.fn(), back: vi.fn(), hold: 35,
  };
  actor.word(1);
  actor.energy(.4, 1.5);
  actor.attach(show);
  return { actor, show };
}

it("aims along the blade and keeps the measured tip and guard in the contact sample", () => {
  const { actor, show } = setup({ ...art, moves: ["ket"] });
  expect(show.energy).toHaveBeenCalledWith(.4, 1.5);
  actor.key(true);
  const blow = show.strike.mock.calls[0]![0];
  expect(show.aim).toHaveBeenNthCalledWith(1, blow.hit, true, 1, { kind: blow.kind, lane: blow.lane, eta: 230 });
  expect(blow.big).toBe(true);
  const { path, contact } = blow;
  expect(path[0]!.t).toBe(0);
  const sample = path.find(p => p.t === contact)!;
  expect(blow.hit).not.toEqual(sample.tip);
  for (let i = 1; i < path.length; i++) {
    const dt = path[i]!.t - path[i-1]!.t;
    expect(dt).toBeGreaterThan(0);
    expect(dt).toBeLessThanOrEqual(4.001);
  }
  actor.advance(12);
  actor.advance(contact);
  const id = actor.m.pose();
  const { point } = actor.m.transform(id);
  expect(point(art.cells[id]!.tip)).toEqual(sample.tip);
  expect(point(art.cells[id]!.grip)).toEqual(sample.grip);
  actor.advance(20);
  expect(actor.m.age).toBe(contact);
  actor.advance(20);
  expect(actor.m.age).toBe(contact + 5);
  expect(show.step).toHaveBeenLastCalledWith(5);
});

it("interrupts a hold on the next key, wakes immediately and can always paint a static guard", () => {
  const { actor, show } = setup();
  const still = actor.draw(false, true);
  actor.key(true);
  actor.advance(0);
  actor.advance(20);
  actor.key(false);
  actor.advance(16);
  actor.advance(16);
  expect(actor.m.age).toBe(16);
  actor.miss();
  expect(show.fall).toHaveBeenCalledOnce();
  expect(show.miss).toHaveBeenCalledTimes(art.moves.includes("nga") ? 0 : 1);
  actor.advance(5600);
  expect(actor.m.mode).toBe("dizzy");
  actor.key(false);
  expect(actor.m.pose()).toBe(actor.m.leaping ? actor.m.move+"1" : actor.m.stroke.hit);
  actor.advance(0);
  actor.advance(5600);
  expect(show.rest).toHaveBeenLastCalledWith(true);
  actor.key(false);
  expect(show.rest).toHaveBeenLastCalledWith(false);
  expect(actor.draw(false, true)).toEqual(still);
  show.step.mockImplementationOnce(() => { throw Error("missing optional picture"); });
  actor.advance(16);
  expect(actor.draw(true)[0]!.vertices.every(Number.isFinite)).toBe(true);
});

it("tracks the outer two thirds of each blade and leaves the sweep intact", () => {
  for (const { sheet: name } of legacy.filter(s => art.moves.includes(s.sheet))) {
    const { actor, show } = setup({ ...art, moves: [name] });
    actor.key(true);
    const blow = show.strike.mock.calls[0]![0];
    expect(show.aim).toHaveBeenNthCalledWith(1, blow.hit, true, 1, { kind: blow.kind, lane: blow.lane, eta: 230 });
    const { grip, tip } = blow.path.find(p => p.t === blow.contact)!;
    const f = (blow.hit[0] - grip[0]) / (tip[0] - grip[0]);
    expect(f).toBeGreaterThanOrEqual(1 / 3);
    expect(f).toBeLessThan(1);
    expect(blow.hit[1]).toBeCloseTo(grip[1] + f * (tip[1] - grip[1]));
    if (atlas) {
      expect(blow.hit[0]).toBeGreaterThan(35);
      expect(blow.hit[1]).toBeLessThan(235);
    }
  }
});

it("gives an isolated stroke both recovery poses and only one faint moving echo", () => {
  const data: Atlas = fixture(["chem-cheo","hat"]);
  data.cells["chem-cheo5"]!.grip[0] += 55;
  const actor = new Frames(data);
  actor.m.next = "chem-cheo";
  actor.key(false);
  actor.advance(0);
  actor.draw();
  actor.advance(actor.m.follow);
  const impact = actor.draw()[0]!.vertices;
  expect(impact).toHaveLength(72);
  expect(impact[4]).toBeLessThanOrEqual(.12);
  expect(actor.draw()[0]!.vertices).toHaveLength(36);
  expect(actor.m.pose()).toBe("chem-cheo5");
  actor.advance(actor.m.recover - actor.m.age);
  expect(actor.m.pose()).toBe("chem-cheo6");
  actor.advance(400);
  expect(actor.m.pose()).toBe("hat3");
});

it("plays every declared combo through the actual event interface", () => {
  expect(Object.keys(strings)).toHaveLength(22);
  expect(finishers).toHaveLength(6);
  for (const [name, beats] of Object.entries(strings)) {
    const { actor, show } = setup(fixture());
    actor.m.select(name);
    actor.word(0);
    for (const [beat, stroke] of beats.entries()) {
      actor.key(false);
      const blow = show.strike.mock.calls[beat]![0];
      expect(blow).toMatchObject({ beat, kind: stroke.kind, last: beat === beats.length - 1 });
      expect(actor.m.pose()).toBe(stroke.hit);
      expect(actor.m.contact).toBeLessThanOrEqual(16);
      if (stroke.kind === "wave") {
        const tip = blow.path.find(s => s.t === blow.release)!.tip;
        expect(blow.hit).toEqual([tip[0] + 185, tip[1]]);
        expect(blow.contact - blow.release).toBeCloseTo(185 * 220 / 420);
      }
      actor.advance(0);
      actor.advance(150);
      expect(actor.draw()[0]!.vertices.every(Number.isFinite)).toBe(true);
    }
  }
});

it("holds the next backswing, cancels on error and lands when typing stops", () => {
  const m = new Motion(fixture());
  m.select("lien");
  m.key(false);
  m.step(450);
  expect(m.pose()).toBe("lien2");
  m.miss();
  m.step(711);
  m.key(false);
  expect(m.beat).toBe(0);
  m.step(150);
  m.select("lon");
  m.key(false);
  m.step(150);
  const hip = () => m.transform(m.pose()).point(m.atlas.cells[m.pose()]!.hip)[1];
  const height = hip();
  m.key(false);
  expect(m.pose()).toBe("lon3");
  expect(hip()).toBeCloseTo(height);
  m.step(110);
  expect(hip()).toBeLessThan(height);
  m.step(450);
  expect(m.mode).toBe("rest");
  expect(m.atlas.cells[m.pose()]!.air).toBe(false);
});

it("steps forward once and retreats over later strokes", () => {
  const m = new Motion(fixture());
  m.select("Sliding draw");
  const offsets = Array.from({ length: 5 }, (_, i) => {
    m.key(i === 4);
    const x = m.transform(m.pose()).point(m.atlas.cells[m.pose()]!.foot)[0];
    m.step(150);
    return x + 112;
  });
  expect(offsets).toEqual([0, 90, 58, 26, 0]);
});

it("uses one bag per run and never repeats a contact in the previous six keys", () => {
  const data = fixture();
  const result = simulate(data);
  expect(result).toMatchObject({ keys: 5000, repeat: 0, openRepeat: 0, adjacent: 0, unique: 22, substitutes: 0 });
  expect(result.minGap).toBeGreaterThan(6);
  expect(result).toEqual(simulate(data));
  expect(result.blocks).not.toEqual(simulate(data, 19).blocks);
  expect(simulate(art).repeat).toBe(0);
});

it("drops combos when even a single referenced recovery is absent", () => {
  const data: Atlas = fixture();
  delete data.cells.lon4;
  const m = new Motion(data);
  expect(m.combos).not.toContain("lon");
  expect(m.combos).not.toContain("Falling star");
  expect(m.combos).toContain("lien");
});

it.each([1.49, 1.5])("spends every card once per bag at flow %s, including bonus cards", flow => {
  const actor = new Frames(fixture(), 31);
  actor.energy(0, flow);
  const expected = Object.entries(strings).flatMap(([name, beats]) => {
    const boosted = beats.some(s => s.kind === "wave" || s.sheet === "loc");
    return boosted && flow >= 1.5 ? [name, name] : [name];
  }).sort();
  const cards: string[] = [];
  for (let i = 0; i < 500 && cards.length < expected.length * 2; i++) {
    actor.key(false);
    if (actor.m.beat === 0 && strings[actor.m.combo]) cards.push(actor.m.combo);
    actor.advance(0);
    actor.advance(150);
  }
  expect(cards.slice(0, expected.length).sort()).toEqual(expected);
  expect(cards.slice(expected.length).sort()).toEqual(expected);
  expect(cards[expected.length - 1]).not.toBe(cards[expected.length]);
});

it("reserves a word seal, even when only a prefix fits", () => {
  const m = new Motion(fixture(), 7);
  const ends = [];
  for (let i = 0; i < 6; i++) {
    m.left = 3;
    m.key(false);
    expect(m.beat).toBe(0);
    m.step(150);
    m.key(false);
    expect(m.last).toBe(true);
    m.step(150);
    m.key(true);
    expect(m.beat).toBe(0);
    ends.push(m.stroke);
    m.step(150);
  }
  expect(new Set(ends)).toEqual(new Set(finishers));
});
