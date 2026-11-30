import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { SimCommand } from "../../src/content/types";
import { slotEntry } from "../../src/sim/words";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { createSlot4Choice } from "../../src/ui/slot4-choice";
import { slotAuraStyle } from "../../src/ui/slot-aura";
import { makeWorld } from "../sim/combat-fixture";
import { TestDocument, TestNode } from "./word-fx-dom";

class ButtonNode extends TestNode {
  private clickHandler: (() => void) | undefined;
  addEventListener(type: string, callback: () => void): void { if (type === "click") this.clickHandler = callback; }
  click(): void { this.clickHandler?.(); }
}
class ChoiceDocument extends TestDocument {
  override createElement(tag: string): TestNode { return new ButtonNode(this, tag); }
}

describe("prep slot 4 choice", () => {
  it("offers all three skills with real art and sends a loadout command only in prep", () => {
    const doc = new ChoiceDocument(); const host = doc.createElement("main");
    const sent: SimCommand[] = [];
    const ui = createSlot4Choice(host as unknown as HTMLElement, command => sent.push(command));
    const { world } = makeWorld({ phase: "prep" });
    const frame = {} as FrameInfo;
    ui.frame(world, frame);
    const buttons = host.all(node => node.tag === "button") as ButtonNode[];
    expect(buttons).toHaveLength(3);
    expect(buttons.map(b => b.textContent)).toEqual(["Swordfall Formation · 12 s", "Crescent Barrage · 11 s", "Frost Lance · 12 s"]);
    expect(buttons[0]!.getAttribute("aria-pressed")).toBe("true");
    buttons[1]!.click();
    expect(sent).toEqual([{ type: "loadout", seat: 0, guard: "ward", tamPhap: "kiem-tam", slot4: "nguyet-nhan-lien-hoan" }]);
    buttons[2]!.click();
    expect(sent[1]).toMatchObject({ type: "loadout", slot4: "frost-lance" });
    expect(world.seats[0]!.loadout.slot4).toBeUndefined();
    world.phase = "wave"; ui.frame(world, frame); buttons[0]!.click();
    expect(host.children[0]!.hidden).toBe(true);
    expect(sent).toHaveLength(2);
    ui.dispose(); expect(host.children).toHaveLength(0);
  });

  it("shows Frost Lance without changing the default Sword field label", () => {
    const { world } = makeWorld();
    expect(banQuyetView(world, 0).slots[3]!.label).toBe("Sword field");
    world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: "frost-lance" };
    expect(banQuyetView(world, 0).slots[3]).toMatchObject({ label: "Frost Lance", effect: "frost-lance" });
    expect(slotAuraStyle(4, "frost-lance").icon).toBe("/assets/immortality-cultivation/ui/slots/icons/jewel-crest-ult-ice-cold-silence.v1-try1.png");
  });

  it("shows the equipped Crescent name, 11-second cooldown and approved crescent icon", () => {
    const { world } = makeWorld();
    world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
    const entry = slotEntry(world, 0, 4)!;
    entry.state = "cooldown"; entry.until = 660; world.tick = 330;
    const cell = banQuyetView(world, 0).slots[3]!;
    expect(cell.cool).toBeCloseTo(0.5, 9);
    expect(cell).toMatchObject({ label: "Crescent Barrage", effect: "crescent-barrage" });
    expect(slotAuraStyle(4, "crescent-barrage").icon).toBe("/assets/immortality-cultivation/ui/slots/icons/jewel-crest-crescent-metal.v1-try2.png");
  });
});
