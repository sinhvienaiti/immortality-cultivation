import { expect, it } from "vitest";
import type { SimCommand } from "../../src/content/types";
import { createLocal } from "../../src/local";
import { step } from "../../src/sim/world";
import { slotEntry } from "../../src/sim/words";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { createHud, noticeFor } from "../../src/ui/hud";
import { TestDocument, TestNode } from "../ui/word-fx-dom";
import { addBeast, at, makeWorld } from "./combat-fixture";

function replay(interval: number) {
  const { world, sink, of } = makeWorld({ seed: 1, preset: "relax" });
  const space = { type: "ultimate", seat: 0, origin: at(0, 0), aim: null } as const;
  const cell = () => banQuyetView(world, 0).slots[4]!;
  world.seats[0]!.chanNguyenPm = 100_000;
  step(world);
  const text = cell().text;
  expect(text.length).toBeGreaterThan(0);
  for (const char of text) {
    step(world, [{ ...space, type: "key", letter: char.charCodeAt(0) - 97, ms: world.tick * 17 }]);
  }
  const pending = world.casts.prepared[0];
  expect(pending).toBeTruthy();
  expect(world.beasts.live).toBe(0);

  const host = new TestNode(new TestDocument(), "main");
  const hud = createHud(host as unknown as HTMLElement, 0);
  const local = createLocal(0, world.stage, 1000);
  const frame = { local, dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now: 1000 };
  hud.frame(world, frame);
  let first: TestNode | undefined;
  for (let tick = 0; tick < 60; tick++) {
    const commands: SimCommand[] = tick % interval === 0 ? [space] : [];
    step(world, commands);
    const events = sink.lastTick();
    const rejected = events.filter(e => e.type === "rejected");
    expect(rejected).toHaveLength(commands.length);
    if (commands.length) {
      expect(rejected[0]).toMatchObject({ command: "ultimate", reason: "target" });
      expect(noticeFor(rejected[0]!, 0)?.text).toBe("No target");
    }
    hud.onEvents(events, world);
    hud.frame(world, { ...frame, now: frame.now + (tick + 1) * 1000 / 60 });
    const nodes = host.all(n => n.className.includes("ic-notice "));
    expect(nodes).toHaveLength(1);
    first ??= nodes[0];
    expect(nodes[0]).toBe(first);
    expect(first!.textContent).toBe("No target");
    expect(world.casts.prepared[0]).toBe(pending);
    expect(world.seats[0]!.chanNguyenPm).toBe(100_000);
    expect(slotEntry(world, 0, 5)?.kitSlot).toBe(-1);
    expect(cell()).toMatchObject({ state: "ultimate-ready", text });
  }
  hud.dispose();
  expect(of("rejected")).toHaveLength(60 / interval);
  addBeast(world, "phong-lang");
  step(world);
  expect(of("cast")).toHaveLength(0);
  step(world, [space]);
  expect(of("cast")).toMatchObject([{ slot: 5, state: "resolved", actionId: pending!.actionId }]);
  expect(of("word-complete")).toHaveLength(1);
  expect(world.casts.prepared[0]).toBeNull();
  expect(cell().state).toBe("cooldown");
  return sink.all;
}

it.each([12, 6, 1])("keeps one prepared word and one HUD notice with Space every %i ticks", interval => {
  expect(replay(interval)).toEqual(replay(interval));
});
