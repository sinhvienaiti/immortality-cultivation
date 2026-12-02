import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { WordFxEvents } from "../../src/ui/word-fx-events";
import { consumeTalisman, grantTalisman } from "../../src/sim/talismans";
import { createWorld } from "../../src/sim/world";
import { stepWords, syncTalismanWords } from "../../src/sim/words";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

function setup() {
  const header = testHeader({ mode: "survival", skillMode: "talisman", deck: coldDeck(), newWordAllowance: 8 });
  const world = createWorld(THANH_THACH_AI, header.seed, header);
  world.phase = "wave";
  stepWords(world);
  const fx = new WordFxEvents(0);
  fx.read(world.events.drain(), world);
  const remember = () => fx.remember(world, banQuyetView(world, 0));
  remember();
  return { world, fx, remember };
}

// Assert retained lifecycle state, rather than total allocations or GC timing.
const generations = (fx: WordFxEvents): Map<string, number> => Reflect.get(fx, "generations");

describe("xa61 word identity retirement", () => {
  it("releases consumed pouch UIDs instead of retaining one map entry per pickup forever", () => {
    const { world, fx, remember } = setup();
    for (let n = 0; n < 300; n++) {
      world.tick += 120;
      stepWords(world);
      expect(grantTalisman(world, 0, "cloudpiercer")).toBe(true);
      const item = world.talismans!.pouch[0]![0]!;
      const signals = fx.read(world.events.drain(), world);
      expect(signals).toContainEqual({ key: "pouch-" + item.uid, kind: "assigned", generation: item.uid });
      remember();
      consumeTalisman(world, 0, item.uid);
      fx.read(world.events.drain(), world);
      remember();
      expect([...generations(fx).keys()].filter(key => key.startsWith("pouch-"))).toEqual([]);
    }
  });

  it("retires an unassigned dim pouch UID even when no word-released event is emitted", () => {
    const { world, fx, remember } = setup();
    expect(grantTalisman(world, 0, "cloudpiercer")).toBe(true);
    const item = world.talismans!.pouch[0]![0]!;
    world.talismans!.realmCooldownUntil = world.tick + 600;
    syncTalismanWords(world, 0);
    fx.read(world.events.drain(), world);
    remember();
    expect(generations(fx).get("pouch-" + item.uid)).toBe(item.uid);
    consumeTalisman(world, 0, item.uid);
    const events = world.events.drain();
    expect(events.some(event => event.type === "word-released")).toBe(false);
    fx.read(events, world);
    remember();
    expect(generations(fx).has("pouch-" + item.uid)).toBe(false);
  });

  it("keeps a live pouch generation and slot generations through another pouch retirement", () => {
    const { world, fx, remember } = setup();
    const slots = [...generations(fx)].filter(([key]) => key.startsWith("slot-"));
    for (let n = 0; n < 2; n++) expect(grantTalisman(world, 0, "cloudpiercer")).toBe(true);
    fx.read(world.events.drain(), world);
    remember();
    const [first, second] = world.talismans!.pouch[0]!;
    consumeTalisman(world, 0, first!.uid);
    fx.read(world.events.drain(), world);
    remember();
    expect(generations(fx).has("pouch-" + first!.uid)).toBe(false);
    expect(generations(fx).get("pouch-" + second!.uid)).toBe(second!.uid);
    expect([...generations(fx)].filter(([key]) => key.startsWith("slot-"))).toEqual(slots);
  });
});
