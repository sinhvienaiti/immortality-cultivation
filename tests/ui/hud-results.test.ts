import "./card-manifest-fetch";
import { createRequire } from "node:module";
import { expect, it } from "vitest";
import { createMatchRunner } from "../../src/app/match";
import { BORROWED_V1, type ShortActivity } from "../../src/content/data/short-modes";
import { activityStage, THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { matchRulesHash } from "../../src/content/match-rules";
import type { ReplayHeader, SimEvent } from "../../src/content/types";
import { createHud } from "../../src/ui/hud";
import { progressPanels } from "../../src/ui/progress-panels";
import { createResults, type ResultsOptions } from "../../src/ui/results";
import { testHeader } from "../sim/combat-fixture";
import { coldDeck } from "../typing/world-fixture";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

function survival(activity?: ShortActivity): ReplayHeader {
  const stage = activity ? activityStage(activity) : THANH_THACH_AI;
  const header: ReplayHeader = {
    ...testHeader({ stage, mode: "survival", skills: BORROWED_V1 }),
    arena: "open", spawn: "front", iceRain: "lotus",
    ...(activity
      ? { activity, seed: activity.id === "daily-trial" ? activity.day : 7, deck: coldDeck(0), newWordAllowance: 0 }
      : { souls: 1 as const }),
  };
  return { ...header, rulesHash: matchRulesHash(stage, { ...header, fourSkills: true }) };
}

function screen(reduced = false) {
  const win: Window & typeof globalThis = new JSDOM("<main></main>", { url: "https://example.test/", pretendToBeVisual: true }).window;
  const doc = win.document;
  doc.documentElement.dataset.motion = reduced ? "reduce" : "full";
  const host = doc.querySelector("main")!;
  function mount(header = survival(), actions: ResultsOptions = {}) {
    const runner = createMatchRunner(header);
    const { local, world } = runner;
    world.phase = "wave";
    const hud = createHud(host, 0, undefined, { hudMode: () => "full", finished: () => runner.finished });
    const results = createResults(host, { reduced: () => reduced, ...actions });
    const edge = doc.body.querySelector<HTMLElement>(":scope > .ic-hpfire-vignette:last-child")!;
    let now = 0;
    // Match app.ts: drain once, then frame the HUD before Results, even after stop().
    function frame(dt = .016, events: SimEvent[] = runner.drain(), paused = false) {
      const info = { local, dt, paused, worldDt: paused || runner.finished ? 0 : dt, alpha: 0, now: now += dt * 1000 };
      for (const p of [hud, results]) p.onEvents(events, world);
      for (const p of [hud, results]) p.frame(world, info);
    }
    function off() {
      expect(edge.isConnected).toBe(true);
      expect(edge.className).toBe("ic-hpfire-vignette");
      expect(edge.style.getPropertyValue("--hpf")).toBe("0.00");
    }
    return { runner, world, local, edge, hud, results, frame, off, dispose() { hud.dispose(); results.dispose(); } };
  }
  return { win, doc, mount };
}

it.each([false, true])("stops the Classic vignette on the opening frame and through Goals and retry (reduced %s)", async reduced => {
  const { win, doc, mount } = screen(reduced);
  win.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  win.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const panels = progressPanels(doc);
  let opened: Promise<void> | undefined, next: ReturnType<typeof mount> | undefined;
  const m = mount(survival(), {
    onProgress(page) { opened = panels.show(page, doc.querySelector(".ic-results")!, () => {}); },
    onAgain() { m.dispose(); next = mount(); },
  });
  try {
    m.local.hp = m.local.hpMax / 4;
    m.frame();
    m.off();
    m.local.hp--;
    m.frame();
    expect(m.edge.classList.contains("is-burning")).toBe(true);
    expect(m.edge.classList.contains("is-critical")).toBe(false);
    m.local.hp = 1;
    m.frame(.1);
    expect(m.edge.classList.contains("is-critical")).toBe(true);
    expect(m.results.isOpen).toBe(false);
    m.local.hp = 0;
    m.runner.tick();
    m.frame(0);
    expect(m.results.view?.outcome).toBe("defeat");
    expect(m.results.isOpen).toBe(true);
    m.off();
    expect(doc.querySelector<HTMLElement>(".ic-results")?.dataset.stillLoss).toBe(String(reduced));
    for (let i = 0; i < 60; i++) {
      m.frame();
      m.off();
    }
    doc.querySelector<HTMLButtonElement>('.ic-progress-link[aria-keyshortcuts="G"]')!.click();
    await opened;
    expect(doc.querySelector("dialog")?.dataset.page).toBe("goals");
    m.frame();
    m.off();
    doc.activeElement!.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(doc.querySelector("dialog")).toBeNull();
    m.frame();
    expect(m.results.isOpen).toBe(true);
    m.off();
    m.results.handleAction("enter");
    expect(m.edge.isConnected).toBe(false);
    next!.frame();
    next!.off();
    next!.local.hp = 1;
    next!.frame();
    expect(next!.edge.classList.contains("is-critical")).toBe(true);
  } finally { panels.dispose(); (next ?? m).dispose(); win.close(); }
});

it("keeps a downed defender's warning live independently of a retreat and clears it on Core loss", () => {
  const { win, doc, mount } = screen();
  const a = mount(), b = mount(testHeader({ mode: "heart" }));
  try {
    a.local.hp = a.local.hpMax / 5;
    b.local.hp = 1;
    a.frame();
    a.frame(.016, [], true); // Pausing alone is not a retreat.
    expect(a.edge.classList.contains("is-burning")).toBe(true);
    expect(a.edge.classList.contains("is-critical")).toBe(false);
    b.frame();
    b.local.hp = 0;
    b.runner.tick();
    b.frame();
    expect(b.hud.view?.downLeftS).toBe(8);
    expect(b.results.isOpen).toBe(false);
    expect(b.runner.finished).toBe(false);
    a.runner.stop();
    a.results.show("retreat");
    a.frame(0);
    expect(a.results.view?.outcome).toBe("retreat");
    expect(a.world.phase).toBe("wave");
    a.off();
    a.frame();
    a.off();
    a.dispose();
    expect(doc.body.querySelectorAll(".ic-hpfire-vignette")).toHaveLength(1);
    expect(b.edge.isConnected && b.edge.classList.contains("is-critical")).toBe(true);
    b.world.tick = b.local.downUntil;
    b.runner.tick();
    b.frame(.6);
    expect(b.local.hp).toBe(b.local.hpMax);
    b.off();
    b.local.hp = 1;
    b.frame();
    expect(b.edge.classList.contains("is-critical")).toBe(true);
    b.world.formation.heart = 0;
    b.runner.tick();
    b.frame(0);
    expect(b.results.view?.outcome).toBe("defeat");
    b.off();
    b.frame();
    b.off();
    b.dispose();
    expect(doc.body.querySelector(".ic-hpfire-vignette")).toBeNull();
  } finally { win.close(); }
});

it("keeps the edge off when the Core falls at full health", () => {
  const { win, mount } = screen();
  const m = mount(testHeader({ mode: "heart" }));
  try {
    m.frame();
    m.off();
    m.world.formation.heart = 0;
    m.runner.tick();
    m.frame(0);
    expect(m.local.hp).toBe(m.local.hpMax);
    expect(m.results.view?.outcome).toBe("defeat");
    m.off();
    m.frame();
    m.off();
  } finally { m.dispose(); win.close(); }
});

it.each([
  undefined,
  { id: "daily-trial", v: 1, runId: "d", attempt: 1, day: 20261226, threshold: 80, practiceOnly: false },
  { id: "twin-tide", v: 1, runId: "t", attempt: 1 },
] as const)("clears low HP on victory, including a missed challenge (%j)", activity => {
  const { win, doc, mount } = screen();
  const m = mount(survival(activity));
  try {
    m.local.hp = 1;
    m.frame();
    expect(m.edge.classList.contains("is-critical")).toBe(true);
    m.world.waves.endedThrough = m.world.stage.waves.length;
    m.world.phase = "victory";
    m.frame(0, [{ type: "victory", tick: 1, stars: 1 }]);
    expect(doc.querySelector<HTMLElement>(".ic-results")?.dataset.scene).toBe(activity ? "lose" : "win");
    m.off();
    m.frame();
    m.off();
  } finally { m.dispose(); win.close(); }
});
