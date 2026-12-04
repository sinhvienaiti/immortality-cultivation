import { expect, it, vi } from "vitest";
import { createRunCards } from "../../src/ui/run-cards";
import type { FrameInfo } from "../../src/app/contracts";
import { makeWorld } from "../sim/combat-fixture";
import { TestDocument, TestNode } from "./word-fx-dom";

it.each(["defeat", "victory"] as const)("releases card input and hides a stale offer after %s", phase => {
  const { world } = makeWorld();
  world.phase = "break";
  world.cardOffer = { seat: 0, pick: 1, renewsThisBreak: 0,
    ids: ["jade-dew", "piercing-thread", "iron-skin"],
    words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }] };
  const doc = new TestDocument(), host = new TestNode(doc, "main"), send = vi.fn();
  const panel = createRunCards(host as unknown as HTMLElement, send, { seat: 0, world: () => world, gloss: () => null });
  try {
    expect(panel.isOpen).toBe(true);
    world.phase = phase;
    expect(panel.isOpen).toBe(false);
    panel.frame(world, { alpha: 0 } as FrameInfo);
    expect(host.find(node => node.className === "ic-run-cards")!.hidden).toBe(true);
    for (const letter of "river") panel.handleLetter(letter);
    expect(send).not.toHaveBeenCalled();
  } finally { panel.dispose(); }
});
