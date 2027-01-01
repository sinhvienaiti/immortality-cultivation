import { panelBox } from "../../src/ui/review-panel";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { TestDocument, TestNode } from "./word-fx-dom";
import type { MatchWord } from "../../src/app/learning";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { THU_HACH } from "../../src/content/rules";
import type { Replay, World } from "../../src/content/types";
import { createResults, harvestView, starsFor, starText, tallySteps, wavesHeld } from "../../src/ui/results";

/** canon §4.1, §14.1, §17 (Codex §17.1): Thu Hoạch keeps learning and RPG lines apart. */

function endWorld(over: Record<string, unknown> = {}): World {
  return {
    stage: THANH_THACH_AI,
    preset: "balanced",
    phase: "wave",
    tick: 30_000,
    formation: { heart: 712, heartMax: 1000 },
    waves: { endedThrough: 6 },
    economy: { wallets: [{ linhSa: 230, thuHach: 9 }] },
    stats: { kills: 451, words: 128, grades: [20, 61, 18, 22, 7] },
    ...over,
  } as unknown as World;
}

const word = (wordId: string, over: Partial<MatchWord> = {}): MatchWord => ({ wordId, text: wordId, isNew: false, wasDue: false, wave: 1, count: 1, sloppy: false, hintUsed: false, errors: 0, ...over });

describe("Results", () => {
  it("gives stars by Trận Lực left: ≥ 70 % ★★★, ≥ 40 % ★★, else ★", () => {
    expect(starsFor(700, 1000)).toBe(3);
    expect(starsFor(699, 1000)).toBe(2);
    expect(starsFor(400, 1000)).toBe(2);
    expect(starsFor(399, 1000)).toBe(1);
    expect(starText(2)).toBe("★★☆");
  });

  it("puts the RPG results and the learning results on separate lines", () => {
    const view = harvestView(endWorld(), 0, "victory", 3, { words: [word("lantern", { isNew: true }), word("stone", { errors: 1 }), word("moon")], book: [] });
    expect(view.title).toContain("Pass defended");
    expect(view.stars).toBe(3);
    expect(view.rpg.map((line) => line.label)).toEqual(["Core remaining", "Waves won", "Beasts killed", "Beast Cores", "Gold left"]);
    expect(view.rpg.map((line) => line.value)).toEqual(["71%", "6 / 6", "451", "11", "230"]);
    expect(view.learning.map((line) => line.label)).toEqual(["Words typed", "Flash", "Perfect", "Good", "Fair", "Sloppy", "New words seen", "Mistyped words"]);
    expect(view.learning.map((line) => line.value)).toEqual(["128", "20", "61", "18", "22", "7", "1", "1"]);
    // No line is in both lists.
    const learning = new Set(view.learning.map((line) => line.label));
    expect(view.rpg.some((line) => learning.has(line.label))).toBe(false);
  });

  it.each([
    ["challenge", 4, 99, "5"],
    ["relax", 5, 0, "4"],
    ["balanced", 4, 250, "6"],
  ] as const)("applies %s rewards for %i cores and %i gold", (preset, thuHach, linhSa, value) => {
    const world = endWorld({ preset, phase: "victory", economy: { wallets: [{ thuHach, linhSa }] } });
    expect(harvestView(world, 0, "victory", 3, null).rpg[3]).toEqual({ key: "cores", label: "Beast Cores", value });
  });

  it("shows zero rewards without an economy", () => {
    const view = harvestView(endWorld({ economy: undefined }), 0, "victory", 3, null);
    expect(view.rpg.slice(3).map(line => line.value)).toEqual(["0", "0"]);
  });

  it("keeps half the Thú Hạch on a loss or a retreat, no stars; learning is never lost", () => {
    for (const outcome of ["defeat", "retreat"] as const) {
      const view = harvestView(endWorld({ formation: { heart: 0, heartMax: 1000 }, waves: { endedThrough: 3 } }), 0, outcome, 0, null);
      expect(view.stars).toBe(0);
      expect(harvestView(endWorld({ phase: "defeat" }), 0, outcome, 0, null).rpg[3]).toEqual(view.rpg[3]);
      expect(view.rpg[3]).toEqual({ key: "cores", label: "Beast Cores (" + THU_HACH.defeatKeepPct + "%)", value: "5" });
      expect(view.rpg[1]!.value).toBe("3 / 6");
      expect(view.learning[0]).toEqual({ label: "Words typed", value: "128" });
    }
    expect(wavesHeld(endWorld({ waves: { endedThrough: 0 } }))).toBe(0);
  });
});

/** Reuses the presenter DOM port, adding native-style event delivery for buttons. */
class ButtonNode extends TestNode {
  prepend(child: TestNode): void { this.insertBefore(child, this.children[0]!); }
  focused = false;
  focus(): void { this.focused = true; }
  animation?: { keys: Keyframe[]; options: KeyframeAnimationOptions; startTime: number; finish: () => void; cancel: () => void };
  animate(keys: Keyframe[], options: KeyframeAnimationOptions) {
    return this.animation = { keys, options, startTime: -1, finish: vi.fn(), cancel: vi.fn() };
  }
  download = "";
  href = "";
  onclick: ((event: Event) => void) | null = null;
  click(): void { this.onclick?.(new Event("click", { cancelable: true })); }
}
class ButtonDocument extends TestDocument {
  override createElement(tag: string): ButtonNode { return new ButtonNode(this, tag); }
}

function resultsFixture(options: Parameters<typeof createResults>[1] = {}) {
  const doc = new ButtonDocument();
  const host = doc.createElement("main");
  const onAgain = vi.fn(), onMenu = vi.fn();
  const results = createResults(host as unknown as HTMLElement, { onAgain, onMenu, ...options });
  results.show("defeat");
  results.frame(endWorld(), { local: { hp: 0, hpMax: 600 } } as FrameInfo);
  return { host, results, onAgain, onMenu };
}

describe("Save replay", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("downloads JSON by button and Digit1 and releases each URL", async () => {
    const replay = { header: { gameId: "immortality-cultivation", seed: 7, stageId: "pass" }, body: [], tail: [] } as unknown as Replay;
    const onSound = vi.fn();
    const { host, results } = resultsFixture({ replay: () => replay, onSound });
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValueOnce("blob:first").mockReturnValueOnce("blob:second");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(ButtonNode.prototype, "click");
    try {
      const button = host.find(node => node.tag === "button" && node.getAttribute("aria-label") === "1 · Save replay") as ButtonNode;
      button.click();
      expect(create).toHaveBeenCalledTimes(1);
      expect(results.handleAction("item-1")).toBe(true);
      const links = (click.mock.contexts as ButtonNode[]).filter(node => node.tag === "a");
      expect(links.map(link => link.href)).toEqual(["blob:first", "blob:second"]);
      expect(create).toHaveBeenCalledTimes(2);
      for (const [index, link] of links.entries()) {
        expect(link.download).toBe("immortality-cultivation-replay-7-pass.json");
        expect(link.parent).toBeNull();
        const blob = create.mock.calls[index]![0] as Blob;
        expect(blob.type).toBe("application/json");
        expect(await blob.text()).toBe(JSON.stringify(replay));
        expect(revoke).toHaveBeenNthCalledWith(index + 1, link.href);
      }
      expect(onSound.mock.calls).toEqual([["ui-confirm"], ["ui-confirm"]]);
    } finally { results.dispose(); }
  });

  it("stays silent and skips downloads when the replay is unavailable", () => {
    const onSound = vi.fn();
    const { results } = resultsFixture({ replay: () => null, onSound });
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:unused");
    const blob = vi.spyOn(globalThis, "Blob");
    try {
      results.handleAction("item-1");
      expect(blob).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
      expect(onSound).not.toHaveBeenCalled();
    } finally { results.dispose(); }
  });
});

it("routes Escape to Menu once and preserves Enter replay", () => {
  const { results, onAgain, onMenu } = resultsFixture();
  try {
    expect(results.isOpen).toBe(true);
    expect(results.handleAction("escape")).toBe(true);
    expect(onMenu).toHaveBeenCalledTimes(1);
    expect(onAgain).not.toHaveBeenCalled();
    expect(results.handleAction("enter")).toBe(true);
    expect(onAgain).toHaveBeenCalledTimes(1);
    expect(onMenu).toHaveBeenCalledTimes(1);
  } finally { results.dispose(); }
});

it("offers two English footer buttons with the same replay and Menu callbacks", () => {
  const { host, results, onAgain, onMenu } = resultsFixture();
  try {
    const buttons = host.find(node => node.className === "ic-results__foot")!.children as ButtonNode[];
    expect(buttons.map(button => [button.tag, button.getAttribute("aria-label")])).toEqual([
      ["button", "Enter · Play again"], ["button", "Esc · Menu"],
    ]);
    buttons[0]!.click();
    expect(onAgain).toHaveBeenCalledTimes(1);
    expect(onMenu).not.toHaveBeenCalled();
    buttons[1]!.click();
    expect(onMenu).toHaveBeenCalledTimes(1);
    expect(onAgain).toHaveBeenCalledTimes(1);
  } finally { results.dispose(); }
});

/** xa133: the two Results actions sound a catalog UI cue once, before the action. */
function soundFixture() {
  const doc = new ButtonDocument();
  const host = doc.createElement("main");
  const calls: string[] = [];
  const onAgain = vi.fn(() => { calls.push("again"); }), onMenu = vi.fn(() => { calls.push("menu"); });
  const onSound = vi.fn((id: string) => { calls.push(id); });
  const results = createResults(host as unknown as HTMLElement, { onAgain, onMenu, onSound });
  results.show("victory");
  results.frame(endWorld(), { local: { hp: 600, hpMax: 600 } } as FrameInfo);
  const buttons = host.find(node => node.className === "ic-results__foot")!.children as ButtonNode[];
  return { results, calls, onSound, onAgain, onMenu, buttons };
}

it("sounds ui-confirm once before Enter plays again, and ui-back once before Escape goes to Menu", () => {
  const { results, calls, onSound } = soundFixture();
  try {
    results.handleAction("enter");
    expect(calls).toEqual(["ui-confirm", "again"]);
    results.handleAction("escape");
    expect(calls).toEqual(["ui-confirm", "again", "ui-back", "menu"]);
    expect(onSound).toHaveBeenCalledTimes(2);
  } finally { results.dispose(); }
});

it("sounds the same cue once for a click on each footer button", () => {
  const { results, calls, onSound, buttons } = soundFixture();
  try {
    buttons[0]!.click();
    expect(calls).toEqual(["ui-confirm", "again"]);
    buttons[1]!.click();
    expect(calls).toEqual(["ui-confirm", "again", "ui-back", "menu"]);
    expect(onSound.mock.calls).toEqual([["ui-confirm"], ["ui-back"]]);
  } finally { results.dispose(); }
});

it("stays silent while closed and works without onSound", () => {
  const { results, onSound, onAgain } = soundFixture();
  try {
    results.hide();
    results.handleAction("enter");
    results.handleAction("escape");
    expect(onSound).not.toHaveBeenCalled();
    expect(onAgain).toHaveBeenCalledTimes(1);
  } finally { results.dispose(); }
  const { results: plain, onAgain: again, onMenu: menu } = resultsFixture();
  try {
    expect(() => { plain.handleAction("enter"); plain.handleAction("escape"); }).not.toThrow();
    expect(again).toHaveBeenCalledTimes(1);
    expect(menu).toHaveBeenCalledTimes(1);
  } finally { plain.dispose(); }
});

function artFixture(search: string, outcome: "victory" | "defeat" | "retreat") {
  const doc = new ButtonDocument();
  Object.assign(doc.defaultView, { location: { search } });
  const host = doc.createElement("main");
  const onAgain = vi.fn(), onMenu = vi.fn();
  const results = createResults(host as unknown as HTMLElement, { onAgain, onMenu });
  // Changing the URL after construction must not change the chosen presentation.
  Object.assign(doc.defaultView, { location: { search: "?resultsArt=0" } });
  results.show(outcome);
  results.frame(endWorld(), { local: { hp: 600, hpMax: 600 } } as FrameInfo);
  return { host, results, onAgain, onMenu };
}

it.each([1, 2, 3] as const)("renders %i full lotuses and clears them on defeat and retreat", stars => {
  const { host, results } = resultsFixture({ reduced: () => true });
  const rank = host.find(n => n.className === "ic-results__stars")!;
  try {
    for (const outcome of ["defeat", "retreat"] as const) {
      results.onEvents!([{ tick: 1, type: "victory", stars }], endWorld());
      results.frame(endWorld(), {} as FrameInfo);
      expect(rank.getAttribute("role")).toBe("img");
      expect(rank.getAttribute("aria-label")).toBe(`Stars: ${stars} of 3`);
      expect(rank.children).toHaveLength(3);
      rank.children.forEach((img, i) => {
        const path = "/scenes/lotus-" + (i < stars ? "full" : "empty");
        expect(img.tag).toBe("span");
        expect(img.dataset.earned).toBe(String(i < stars));
        expect(img.getAttribute("aria-hidden")).toBe("true");
        expect(img.style.getPropertyValue("--mark")).toContain(path + ".webp");
      });
      expect(host.textContent).not.toMatch(/[★☆]/);
      results.show(outcome);
      results.frame(endWorld(), {} as FrameInfo);
      expect(rank.hidden).toBe(true);
      expect(rank.children).toHaveLength(0);
      expect(host.textContent).not.toMatch(/[★☆]/);
    }
  } finally { results.dispose(); }
});

it.each(["", "?resultsArt=0"])("preserves the original DOM without the art flag (%s)", search => {
  const { host, results } = artFixture(search, "victory");
  try {
    expect(host.all(node => node.className === "ic-results__icon")).toHaveLength(2);
    expect(host.all(node => node.className === "ic-results__icon").map(icon => icon.style.getPropertyValue("--mark")))
      .toEqual([expect.stringContaining("/scenes/beast-core.webp"), expect.stringContaining("/scenes/spirit-sand.webp")]);
    expect(host.find(n => n.dataset.score === "true")?.textContent).toContain("Words typed");
    expect(host.find(node => node.classList.contains("ic-results--art"))).toBeUndefined();
    expect(host.find(node => node.tag === "h2")!.className).toBe("ic-results__title");
  } finally { results.dispose(); }
});

it.each(["victory", "defeat", "retreat"] as const)("wires gated %s artwork and retains an accessible title", outcome => {
  const { host, results, onAgain, onMenu } = artFixture("?debug=1&resultsArt=1", outcome);
  try {
    expect(host.find(node => node.classList.contains("ic-results--art"))).toBeDefined();
    expect(host.find(n => n.className === "ic-results__stars")!.children).toHaveLength(outcome === "victory" ? 3 : 0);
    const look = outcome === "victory" ? "victory" : "defeat";
    expect(host.find(node => node.className === "ic-results__background")!.getAttribute("src")).toContain(`results-bg.v1-${look}.webp`);
    const banner = host.find(node => node.className === "ic-results__banner")!;
    expect(banner.getAttribute("src")).toContain(`results-banner.v1-${look}.webp`);
    expect(banner.hidden).toBe(outcome === "retreat");
    const title = host.find(node => node.tag === "h2")!;
    expect(title.textContent).toBe(results.view!.title);
    expect(title.hidden).toBe(false);
    expect(title.classList.contains("ic-results__accessible-title")).toBe(outcome !== "retreat");
    const rows = host.all(node => node.classList.contains("ic-results__reward"));
    expect(rows).toHaveLength(2);
    expect(rows[1]!.find(node => node.textContent === "Gold left")).toBeDefined();
    for (const [index, name] of ["beast-core", "spirit-sand"].entries()) {
      expect(rows[index]!.find(node => node.className === "ic-results__reward-icon")!.getAttribute("src")).toContain(`results-icon.v1-${name}.webp`);
      expect(rows[index]!.find(node => node.className === "ic-results__reward-art")!.getAttribute("src")).toContain("results-reward-row.v1.webp");
    }
    results.handleAction("enter"); results.handleAction("escape");
    expect(onAgain).toHaveBeenCalledTimes(1); expect(onMenu).toHaveBeenCalledTimes(1);
  } finally { results.dispose(); }
});

/** xa134: Beasts killed, Beast Cores and Gold left count up over 900 ms with reward-tally-tick. */
describe("Results tally", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("steps rise to the final value within maxTicks", () => {
    expect(tallySteps(0, 300, 3)).toEqual([{ atMs: 300, shown: 0 }]);
    expect(tallySteps(1, 300, 3)).toEqual([{ atMs: 300, shown: 1 }]);
    for (const value of [7, 12_345]) {
      const steps = tallySteps(value, 300, 3);
      expect(steps.length).toBeLessThanOrEqual(3);
      expect(steps.at(-1)).toEqual({ atMs: 300, shown: value });
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i]!.atMs).toBeGreaterThan(steps[i - 1]!.atMs);
        expect(steps[i]!.shown).toBeGreaterThanOrEqual(steps[i - 1]!.shown);
      }
    }
  });

  function tallyFixture(outcome: "victory" | "defeat", reduced = false, withSound = true) {
    vi.useFakeTimers();
    const doc = new ButtonDocument();
    const host = doc.createElement("main");
    const ticks: number[] = [], onAgain = vi.fn();
    const onSound = vi.fn((id: string) => { if (id === "reward-tally-tick") ticks.push(Date.now()); });
    const results = createResults(host as unknown as HTMLElement, { onAgain, reduced: () => reduced, ...(withSound ? { onSound } : {}) });
    results.show(outcome);
    results.frame(endWorld({ stats: { kills: 37, words: 128, grades: [20, 61, 18, 22, 7] }, economy: { wallets: [{ linhSa: 0, thuHach: 120 }] } }), { local: { hp: 600, hpMax: 600 } } as FrameInfo);
    const values = () => host.all(node => node.classList.contains("ic-results__line")).slice(2, 5).map(row => row.children[1]!.textContent);
    return { results, ticks, onSound, onAgain, values };
  }

  it("counts the three rows up to their final strings in 900 ms, 1–9 ticks ≥ 90 ms apart, none for 0", () => {
    const { results, ticks, values } = tallyFixture("victory");
    const opened = Date.now();
    try {
      const final = results.view!.rpg.slice(2, 5).map(line => line.value);
      expect(values()).toEqual(["0", "0", "0"]);
      vi.advanceTimersByTime(560 + 450);
      expect(Number(values()[1])).toBeLessThan(120);
      vi.advanceTimersByTime(550);
      expect(values()).toEqual(final);
      expect(ticks.length).toBeGreaterThanOrEqual(1);
      expect(ticks.length).toBeLessThanOrEqual(9);
      expect(Math.min(...ticks.slice(1).map((t, i) => t - ticks[i]!))).toBeGreaterThanOrEqual(90);
      // Gold (0) adds no tick: kills and cores give 3 each.
      expect(ticks.filter(t => t - opened > 560 + 600)).toHaveLength(0);
      expect(ticks).toHaveLength(6);
    } finally { results.dispose(); }
  });

  it.each([["reduced motion", "victory", true], ["a loss", "defeat", false]] as const)("shows final numbers at once with no tick for %s", (_name, outcome, reduced) => {
    const { results, ticks, values } = tallyFixture(outcome, reduced);
    try {
      expect(values()).toEqual(results.view!.rpg.slice(2, 5).map(line => line.value));
      vi.advanceTimersByTime(2000);
      expect(ticks).toHaveLength(0);
    } finally { results.dispose(); }
  });

  it("Enter mid-count shows the final numbers first, then plays again; no tick after", () => {
    const { results, ticks, onAgain, values } = tallyFixture("victory");
    try {
      vi.advanceTimersByTime(710);
      const before = ticks.length;
      results.handleAction("enter");
      expect(values()).toEqual(results.view!.rpg.slice(2, 5).map(line => line.value));
      expect(onAgain).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(2000);
      expect(ticks).toHaveLength(before);
    } finally { results.dispose(); }
  });

  it("closing mid-count stops the ticks, and no onSound is fine", () => {
    const { results, ticks } = tallyFixture("victory");
    vi.advanceTimersByTime(710);
    const before = ticks.length;
    results.hide();
    vi.advanceTimersByTime(2000);
    expect(ticks).toHaveLength(before);
    results.dispose();
    const silent = tallyFixture("victory", false, false);
    expect(() => vi.advanceTimersByTime(2000)).not.toThrow();
    expect(silent.values()).toEqual(silent.results.view!.rpg.slice(2, 5).map(line => line.value));
    silent.results.dispose();
  });
});

it("reads the current play and save keys on each result, keeping Esc fixed", () => {
  let map: Record<string, string> = {};
  const { host, results } = resultsFixture({ keymap: () => map, replay: () => null });
  const labels = () => host.find(n => n.className === "ic-results__foot")!.children.map(n => n.getAttribute("aria-label"));
  expect(labels()).toEqual(["Enter · Play again", "Esc · Menu", "1 · Save replay"]);
  results.hide();
  map = { enter: "Slash", "item-1": "Digit4" };
  results.show("defeat");
  results.frame(endWorld(), { local: { hp: 0, hpMax: 600 } } as FrameInfo);
  expect(labels()).toEqual(["/ · Play again", "Esc · Menu", "4 · Save replay"]);
  results.dispose();
});

it("exposes results as a modal dialog without a virtual cursor", () => {
  const { host, results } = resultsFixture();
  const dialog = host.find(n => n.getAttribute("role") === "dialog")!;
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  expect(dialog.all(n => n.hasAttribute("aria-current"))).toHaveLength(0);
  results.dispose();
});

it("exposes the review panel as a modal dialog", () => {
  const host = new TestDocument().createElement("main");
  const { root } = panelBox(host as unknown as HTMLElement, "Review");
  expect(root.getAttribute("role")).toBe("dialog");
  expect(root.getAttribute("aria-modal")).toBe("true");
});

describe("Difficulty suggestion", () => {
  it.each([["relax", "Relax"], ["balanced", "Balanced"]] as const)("offers %s by button and Digit2", (preset, label) => {
    const onLower = vi.fn();
    const { host, results, onAgain } = resultsFixture({ suggestLower: () => preset, onLower });
    expect(host.textContent).toContain(`Lost twice? Try ${label} for an easier run.`);
    const button = host.find(node => node.tag === "button" && node.getAttribute("aria-label") === `2 · Try ${label}`) as ButtonNode;
    expect(onLower).not.toHaveBeenCalled();
    button.click();
    expect(results.handleAction("item-2")).toBe(true);
    expect(onLower.mock.calls).toEqual([[preset], [preset]]);
    expect(onAgain).not.toHaveBeenCalled();
    results.dispose();
  });

  it("removes the offer and shortcut without a suggestion or after victory or retreat", () => {
    const onLower = vi.fn();
    let eligible = true;
    const { host, results } = resultsFixture({ suggestLower: () => eligible ? "relax" : null, onLower, reduced: () => true });
    for (const outcome of ["defeat", "victory", "retreat"] as const) {
      eligible = outcome !== "defeat";
      results.show(outcome);
      results.frame(endWorld(), { local: { hp: 0, hpMax: 600 } } as FrameInfo);
      expect(host.textContent).not.toContain("Two defeats");
      expect(host.all(n => n.getAttribute("aria-label")?.startsWith("2 · Try") ?? false)).toHaveLength(0);
      results.handleAction("item-2");
      expect(onLower).not.toHaveBeenCalled();
    }
    results.dispose();
  });
});

import { interceptReveal } from "../../src/app/app";

describe("Results reveal", () => {
  afterEach(()=>vi.useRealTimers());
  it.each(["victory","defeat","lower","retreat"] as const)("focuses the only primary for %s", kind=>{
    const onSound=vi.fn();
    const {results,host,onAgain}=resultsFixture({onSound,suggestLower:()=>kind==="lower"?"relax":null});
    results.show(kind==="lower"?"defeat":kind);
    results.frame(endWorld(),{} as FrameInfo);
    const first=host.find(n=>n.className==="ic-results__foot")!.children[0] as ButtonNode;
    expect(host.all(n=>n.dataset.tier==="primary")).toEqual([first]);
    expect(first.focused).toBe(true);
    expect(first.textContent.endsWith(kind==="retreat"?"Retry":"Play again")).toBe(true);
    results.skipReveal(); results.handleAction("enter");
    expect(onAgain).toHaveBeenCalledTimes(1);
    expect(onSound.mock.calls).toEqual([["ui-confirm"]]);
    results.dispose();
  });
  it.each(["full","system","reduce"])("anchors each card, motion %s", mode=>{
    vi.useFakeTimers();
    const doc=new ButtonDocument(), host=doc.createElement("main");
    doc.systemReduced=mode==="system";
    doc.documentElement.dataset.motion=mode;
    let frame: FrameRequestCallback;
    Object.assign(doc.defaultView,{requestAnimationFrame:(fn:FrameRequestCallback)=>{frame=fn;return 1;},cancelAnimationFrame:vi.fn()});
    const ui=createResults(host as unknown as HTMLElement,{learning:()=>({words:[],book:[]})});
    ui.show("victory"); ui.frame(endWorld(),{} as FrameInfo);
    const root=host.children[0]!, t0=Number(root.dataset.revealStart);
    const nodes=host.all(n=>!!(n as ButtonNode).animation) as ButtonNode[];
    expect(nodes.length).toBe(mode==="full"?14:1);
    const stars=host.find(n=>n.className==="ic-results__stars")!;
    const advance=(time:number)=>{vi.advanceTimersByTime(time-(performance.now()-t0));frame!(t0+time);};
    for(const [i,n] of nodes.entries()){
      const a=n.animation!;
      expect(a.startTime).toBe(t0);
      expect(a.options.fill).toBe("backwards");
      if(mode==="full"){
        const delay=400+80*i;
        expect(a.options.delay).toBe(delay);
        expect(a.options.duration).toBe(90);
        advance(delay-1); expect(n.classList.contains("is-waiting")).toBe(true);
        advance(delay); expect(n.classList.contains("is-waiting")).toBe(false);
        expect(stars.style.getPropertyValue("color")).toBe("");
        expect(a.keys[0]!.translate).toBeTruthy();
      } else {
        expect(a.options).toMatchObject({delay:0,duration:120});
        expect(a.keys).toEqual([{opacity:0},{opacity:1}]);
      }
    }
    advance(mode==="full"?1529:119);expect(ui.revealing).toBe(true);
    advance(mode==="full"?1530:120);expect(ui.revealing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    ui.dispose();
  });
  it.each(["enter","escape","item-1","item-2",null] as const)("accepts %s immediately after retreat and defeat", action=>{
    const replay=vi.fn(()=>null),onLower=vi.fn();
    const {results,host,onAgain,onMenu}=resultsFixture({replay,onLower,suggestLower:()=>"relax"});
    expect(results.revealing).toBe(false);
    expect(host.all(n=>n.classList.contains("is-waiting"))).toHaveLength(0);
    // The lake fade is decorative. Shortcuts must reach the router.
    results.show("retreat");
    results.frame(endWorld(),{} as FrameInfo);
    for(const e of [{key:"Shift"},{key:"Control"},{key:"Alt"},{key:"Meta"},{key:"a",isComposing:true}]){
      expect(interceptReveal(results,e as KeyboardEvent,null,null)).toBe(false);
      expect(results.revealing).toBe(false);
    }
    expect(results.revealing && interceptReveal(results,{key:action??"F2"} as KeyboardEvent,action,null)).toBe(false);
    expect(results.revealing).toBe(false);
    expect(host.all(n=>n.classList.contains("is-waiting"))).toHaveLength(0);
    const effects={enter:onAgain,escape:onMenu,"item-1":replay,"item-2":onLower};
    for(const fn of Object.values(effects))expect(fn).not.toHaveBeenCalled();
    if (action) {
      expect(results.handleAction(action)).toBe(true);
      expect(effects[action]).toHaveBeenCalledTimes(action === "item-2" ? 0 : 1);
      effects[action].mockClear();
    }
    results.show("defeat");
    results.frame(endWorld(),{} as FrameInfo);
    if(action){ results.handleAction(action);expect(effects[action]).toHaveBeenCalledTimes(1); }
    results.dispose();
  });
});

it("finishes every pending card and tally on a mid-reveal click, with a single confirm",()=>{
  vi.useFakeTimers();
  const sound=vi.fn();
  const {results,host,onAgain}=resultsFixture({onSound:sound});
  try {
    results.show("victory");
    results.frame(endWorld(),{} as FrameInfo);
    vi.advanceTimersByTime(720);
    expect(results.revealing).toBe(true);
    const cards=host.all(n=>n.classList.contains("ic-results__line")) as ButtonNode[];
    expect(sound.mock.calls).toEqual([["reward-tally-tick"]]);
    (host.find(n=>n.dataset.tier==="primary") as ButtonNode).click();
    expect(results.revealing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(2000);
    for(const card of cards)expect(card.animation!.finish).toHaveBeenCalledTimes(1);
    expect(cards.slice(2,5).map(c=>c.children[1]!.textContent)).toEqual(results.view!.rpg.slice(2,5).map(l=>l.value));
    expect(sound.mock.calls).toEqual([["reward-tally-tick"],["ui-confirm"]]);
    expect(onAgain).toHaveBeenCalledTimes(1);
  } finally {results.dispose();vi.useRealTimers();}
});

it.each(["victory", "defeat"] as const)("cancels %s animations when hidden or disposed",outcome=>{
  const doc = new ButtonDocument(), host = doc.createElement("main");
  const results = createResults(host as unknown as HTMLElement);
  for(const action of ["hide","dispose"] as const){
    results.show(outcome);
    results.frame(endWorld(),{} as FrameInfo);
    const nodes=host.all(n=>!!(n as ButtonNode).animation) as ButtonNode[];
    results[action]();
    expect(results.revealing).toBe(false);
    expect(nodes.length).toBeGreaterThan(0);
    for(const n of nodes)expect(n.animation!.cancel).toHaveBeenCalledOnce();
  }
});

it.each(["victory", "defeat", "retreat"] as const)("shows Classic rewards and the longest chain in soul %s", outcome => {
  const doc = new ButtonDocument(), host = doc.createElement("main");
  const results = createResults(host as unknown as HTMLElement);
  const w = endWorld({ header: { mode: "survival", souls: 1 }, souls: [{ chain: { longest: 12 } }] });
  results.show(outcome);
  results.frame(w, { local: { hp: 600, hpMax: 600 } } as FrameInfo);
  expect(results.view?.stars).toBe(outcome === "victory" ? 3 : 0);
  expect(results.view?.rpg.map(row => row.label)).toEqual(["Health remaining", "Waves won", "Beasts killed", expect.stringContaining("Beast Cores"), "Gold left"]);
  expect(host.textContent).toContain("Beast Cores");
  expect(host.find(node => node.className === "ic-results__stars")!.children).toHaveLength(outcome === "victory" ? 3 : 0);
  expect(results.view?.longestChain).toBe(12);
  results.dispose();
});

it("hides remapped caps without disabling actions or changing the results button order", () => {
  const { host, results, onAgain } = resultsFixture({ keymap: () => ({ enter: "Slash" }), replay: () => null });
  try {
    const buttons = () => host.find(n => n.className === "ic-results__foot")!.children;
    expect(buttons()[0]!.children.map(n => [n.tag,n.textContent])).toEqual([["kbd","/"],["span","Play again"]]);
    host.ownerDocument.documentElement.dataset.keyHints = "off";
    for (const outcome of ["victory","defeat","retreat"] as const) {
      results.show(outcome);
      results.frame(endWorld(), {} as FrameInfo);
      expect(buttons().map(b => b.textContent)).toEqual([outcome === "retreat" ? "Retry" : "Play again", "Menu", "Save replay"]);
      expect(host.all(n => n.tag === "kbd")).toHaveLength(0);
      results.handleAction("enter");
    }
    expect(onAgain).toHaveBeenCalledTimes(3);
  } finally { results.dispose(); }
});
