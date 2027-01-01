import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Frames, type Blow } from "../../src/scripture/swordsman/frames.js";
import type { Atlas } from "../../src/scripture/swordsman/motion.js";
// @ts-ignore The standalone Node lab uses plain ES modules.
import { check } from "../../scripts/scripture/swordsman/check.mjs";

const art: Atlas = JSON.parse(readFileSync(new URL("../../public/assets/scripture/swordsman/frames.json", import.meta.url), "utf8"));

it("checks continuity, cadence, recovery and repeatability at four typing speeds and three frame steps", () => {
  expect(check()).toHaveLength(12);
});

function setup() {
  const actor = new Frames(art);
  const show = {
    aim: vi.fn(), strike: vi.fn<(blow: Blow) => void>(), step: vi.fn(), rest: vi.fn(),
    energy: vi.fn(), miss: vi.fn(), front: vi.fn(), back: vi.fn(), hold: 35,
  };
  actor.word(1);
  actor.energy(.4, 1.5);
  actor.attach(show);
  return { actor, show };
}

it("aims at the measured tip, including the exact contact sample and a moving guard", () => {
  const { actor, show } = setup();
  expect(show.energy).toHaveBeenCalledWith(.4, 1.5);
  actor.key(true);
  const blow = show.strike.mock.calls[0]![0];
  expect(show.aim).toHaveBeenNthCalledWith(1, blow.hit, true, 1);
  expect(blow.big).toBe(true);
  const { path, contact } = blow;
  expect(path[0]!.t).toBe(0);
  expect(path.find(p => p.t === contact)?.tip).toEqual(blow.hit);
  for (let i = 1; i < path.length; i++) {
    const dt = path[i]!.t - path[i-1]!.t;
    expect(dt).toBeGreaterThan(0);
    expect(dt).toBeLessThanOrEqual(4.001);
  }
  actor.advance(12);
  actor.advance(contact);
  const id = actor.m.pose();
  const { point } = actor.m.transform(id);
  expect(point(art.cells[id]!.tip)).toEqual(blow.hit);
  expect(point(art.cells[id]!.grip)).toEqual(path.find(p => p.t === contact)?.grip);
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
