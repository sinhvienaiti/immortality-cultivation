import { expect, it, vi } from "vitest";
import { Frames, type Blow } from "../../src/scripture/swordsman/frames.js";
import type { Atlas } from "../../src/scripture/swordsman/motion.js";
// @ts-ignore The standalone Node lab uses plain ES modules.
import { atlas, check, fixture } from "../../scripts/scripture/swordsman/check.mjs";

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
    energy: vi.fn(), miss: vi.fn(), front: vi.fn(), back: vi.fn(), hold: 35,
  };
  actor.word(1);
  actor.energy(.4, 1.5);
  actor.attach(show);
  return { actor, show };
}

it("aims along the blade and keeps the measured tip and guard in the contact sample", () => {
  const { actor, show } = setup();
  expect(show.energy).toHaveBeenCalledWith(.4, 1.5);
  actor.key(true);
  const blow = show.strike.mock.calls[0]![0];
  expect(show.aim).toHaveBeenNthCalledWith(1, blow.hit, true, 1);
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
  expect(show.miss).toHaveBeenCalledOnce();
  actor.advance(5600);
  expect(show.rest).toHaveBeenLastCalledWith(true);
  actor.key(false);
  expect(show.rest).toHaveBeenLastCalledWith(false);
  expect(actor.m.pose()).toBe(actor.m.move + "3");
  expect(actor.draw(false, true)).toEqual(still);
  show.step.mockImplementationOnce(() => { throw Error("missing optional picture"); });
  actor.advance(16);
  expect(actor.draw(true)[0]!.vertices.every(Number.isFinite)).toBe(true);
});

it("tracks the outer two thirds of each blade and leaves the sweep intact", () => {
  for (const name of art.moves.filter(n => n !== "choang" && n !== "thien")) {
    const { actor, show } = setup({ ...art, moves: [name] });
    actor.key(true);
    const blow = show.strike.mock.calls[0]![0];
    expect(show.aim).toHaveBeenNthCalledWith(1, blow.hit, true, 1);
    const { grip, tip } = blow.path.find(p => p.t === blow.contact)!;
    const f = (blow.hit[0] - grip[0]) / (tip[0] - grip[0]);
    expect(f).toBeGreaterThanOrEqual(1 / 3);
    expect(f).toBeLessThan(1);
    expect(blow.hit[1]).toBeCloseTo(grip[1] + f * (tip[1] - grip[1]));
    if (atlas) {
      expect(blow.hit[0]).toBeGreaterThan(35);
      expect(blow.hit[1]).toBeLessThan(215);
    }
  }
});

it("gives an isolated stroke both recovery poses and only one faint moving echo", () => {
  const actor = new Frames(fixture(["chem-cheo","hat"]));
  actor.key(false);
  actor.advance(0);
  actor.draw();
  actor.advance(actor.m.contact);
  const impact = actor.draw()[0]!.vertices;
  expect(impact).toHaveLength(72);
  expect(impact[4]).toBeLessThanOrEqual(.12);
  expect(actor.draw()[0]!.vertices).toHaveLength(36);
  const counts = new Map<string, number>();
  for (let i = 0; i < 24; i++) {
    actor.advance(16);
    const id = actor.m.pose();
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  expect(counts.get("chem-cheo5")).toBeGreaterThanOrEqual(3);
  expect(counts.get("chem-cheo6")).toBeGreaterThanOrEqual(4);
  expect(actor.m.pose()).toBe("hat2");
});
