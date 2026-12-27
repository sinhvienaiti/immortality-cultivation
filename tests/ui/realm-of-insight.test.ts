import { THEMES } from "../../src/ui/theme/tokens";
import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { buildRealmAssets, createRealmOfInsight, metricTone, realmLayout, RULE_LINES } from "../../src/ui/realm-of-insight";
import { createSkillCutin, CUTIN_IMAGES } from "../../src/ui/skill-cutin";
import { GRADES, TALISMANS } from "../../src/content/data/talismans";
import type { TrialRecord } from "../../src/app/trial-learning";
import type { TrialSheet } from "../../src/app/trial-build";
import type { TrialKind, GradeId, TalismanId } from "../../src/content/types";
import { PAPER_METRIC_COLORS } from "../../src/ui/realm/layout";
import { TestDocument, TestNode } from "./word-fx-dom";

const manifest = JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/realm/manifest.json", "utf8"));
const assets = buildRealmAssets(manifest);
const sheet = (kind: TrialKind): TrialSheet => ({ kind, limitMs: 12000, expectedMs: 8000, allowedSlips: 2,
  items: kind === "scripture" ? [{ prompt: "One clear sky.", answer: "One clear sky." }]
    : [{ wordId: "sky", prompt: kind === "mend" ? "Complete the sentence: A blue ____ (s...)" : "Restore the word: yks", answer: "sky", hintVi: "bầu trời", ...(kind === "question" ? { choices: ["sky", "tree", "river", "gold"] } : {}) },
      { wordId: "sun", prompt: kind === "mend" ? "A warm ____ (s...)" : "Restore the word: uns", answer: "sun", hintVi: "mặt trời" }],
});
class RealmNode extends TestNode {
  querySelectorAll(selector: string): RealmNode[] {
    const match = selector.match(/^\[data-([a-z-]+)(?:="([^"]*)")?\]$/);
    if (!match) throw Error(`unsupported test selector ${selector}`);
    const key = match[1]!.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    return this.all(n => n.dataset[key] !== undefined && (match[2] === undefined || n.dataset[key] === match[2])) as RealmNode[];
  }
  querySelector(selector: string): RealmNode | null { return this.querySelectorAll(selector)[0] ?? null; }
}
class RealmDoc extends TestDocument {
  override createElement(tag: string) { return new RealmNode(this, tag); }
  constructor() { super(); this.defaultView.getComputedStyle = node => Object.assign({ fontFamily: "sans-serif" }, node.style); }
}
function setup(kind: TrialKind = "scripture", reduced = false, customSheet?: TrialSheet) {
  const doc = new RealmDoc(), host = doc.createElement("div");
  let now = 0;
  const submit = vi.fn<(record: TrialRecord) => boolean>(() => true), sound = { playTrialKey: vi.fn(), playTrialError: vi.fn(), playTrialTick: vi.fn(), playScribeVoice: vi.fn() };
  const ui = createRealmOfInsight(host as unknown as HTMLElement, { assets, now: () => now, reduced: () => reduced, submit, sound });
  ui.open({ seat: 0, uid: 4, sheet: customSheet ?? sheet(kind), talisman: "cloudpiercer", quick: false });
  const find = (role: string) => host.find(n => n.dataset.role === role)!;
  return { doc, host, ui, submit, sound, find, time: (ms: number) => { now = ms; ui.frame(); }, key: (key: string) => ui.handleKey({ key, repeat: false, altKey: false, isComposing: false } as KeyboardEvent) };
}

describe("Realm of Insight (596)", () => {
  it("reports the view session item index without changing its key record", () => {
    const { ui, key, submit } = setup("mend");
    expect(ui.typedIndex).toBe(0); key("s"); expect(ui.typedIndex).toBe(0);
    key("k"); key("y"); expect(ui.typedIndex).toBe(1);
    expect(ui.typedIndex).toBe(1); expect(submit).not.toHaveBeenCalled();
    ui.reset(); expect(ui.typedIndex).toBe(0);
  });
  it("publishes the canonical frame slices and all named components", () => {
    const published = JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/realm/manifest.json", "utf8"));
    expect(published.components.find((c: { name: string }) => c.name === "shell.png").nine_slice).toEqual(JSON.parse(readFileSync("art-src/ui/realm-components-v1/shell.slices.json", "utf8")));
    for (const component of manifest.components) expect(existsSync(`public${assets.url(component.name.replace(/\.png$/, ""))}`)).toBe(true);
    expect(assets.slices("shell")).toEqual(manifest.components.find((c: { name: string }) => c.name === "shell.png").nine_slice);
    expect(published.components.some((c: { name: string }) => c.name === "slot-corona.png")).toBe(true);
    expect(assets.url("slot-corona")).toContain("slot-corona.png");
    expect(() => assets.url("invented-component")).toThrow();
  });
  it.each(["scripture", "mend", "question", "truth"] as const)("renders %s content, one title and the proper rule", kind => {
    const { host, find, sound } = setup(kind);
    expect(find("content").dataset.kind).toBe(kind);
    expect(find("rule").textContent).toBe(RULE_LINES[kind]);
    expect(host.all(n => n.dataset.role === "skill-title")).toHaveLength(1);
    expect(host.textContent).not.toMatch(/debug|Escape|Backspace|Enter|Type the first|Restore the word|Complete the sentence/);
    expect(sound.playScribeVoice).toHaveBeenCalledOnce();
    expect(find("slips").children).toHaveLength(2);
    expect(find("slips").textContent).toBe("");
  });
  it.each([
    ["scripture", ["Accuracy", "Time", "Slips"]], ["mend", ["Time", "Blanks", "Accuracy", "Slips"]],
    ["question", ["Time", "Question", "Correct", "Slips"]], ["truth", ["Time", "Word", "Accuracy", "Slips"]],
  ] as const)("places %s metrics in the specified order", (kind, labels) => {
    const { host, doc } = setup(kind);
    expect(host.all(n => n.dataset.role === "metric-label").map(n => n.textContent)).toEqual(labels);
    const nums = host.all(n => n.dataset.role === "metric-value");
    for (const n of nums) {
      const style = doc.defaultView.getComputedStyle(n) as unknown as CSSStyleDeclaration;
      expect(parseFloat(style.fontSize)).toBeGreaterThanOrEqual(28);
      expect(style.fontWeight).toBe("700"); expect(style.lineHeight).toBe("1");
      expect(style.transition).toContain("200ms");
    }
    expect(host.all(n => n.dataset.role === "metric-baseline").every(n => (n.style as unknown as CSSStyleDeclaration).alignItems === "baseline")).toBe(true);
  });
  it.each([[1280, 720], [1920, 1080]])("fits %i × %i with text floors", (w, h) => {
    const layout = realmLayout(w, h);
    expect(layout.width / w).toBeCloseTo(.78);
    expect(layout.height).toBeLessThan(h);
    const { doc, ui, host } = setup(); doc.defaultView.innerWidth = w; doc.defaultView.innerHeight = h; ui.frame();
    for (const n of host.all(n => n.dataset.font !== undefined)) expect(parseFloat(n.style.fontSize)).toBeGreaterThanOrEqual(n.dataset.role === "meaning" ? 12 : n.dataset.role === "metric-label" ? 14 : n.dataset.role === "rule" ? 18 : 28);
    if (w === 1920) expect(host.find(n => n.dataset.hero === "true" && n.dataset.role === "metric-value")!.style.fontSize).toBe("64px");
  });
  it("uses jade beyond a target, amber within 10%, cinnabar on failure, gold at the higher grade", () => {
    expect(metricTone(94, 90, 98)).toBe("jade"); expect(metricTone(90, 90, 98)).toBe("ivory");
    expect(metricTone(85, 90, 98)).toBe("amber"); expect(metricTone(70, 90, 98)).toBe("cinnabar"); expect(metricTone(99, 90, 98)).toBe("gold");
    const { key, find, doc } = setup(); key("x");
    expect(find("accuracy").dataset.tone).toBe("cinnabar");
    expect((doc.defaultView.getComputedStyle(find("accuracy")) as unknown as CSSStyleDeclaration).color).toBe("var(--th-realm-paper-ink-cinnabar)");
    expect(THEMES.moonlight["--th-realm-paper-ink-cinnabar"]).toBe(PAPER_METRIC_COLORS.cinnabar);
  });
  it.each([[20, 20, "gold"], [19, 20, "jade"], [18, 20, "ivory"], [17, 20, "amber"], [10, 20, "cinnabar"]] as const)("computes DOM accuracy color for %i / %i correct keys", (right, total, tone) => {
    const s = setup("scripture", false, { ...sheet("scripture"), items: [{ prompt: "a".repeat(100), answer: "a".repeat(100) }] });
    for (const c of "a".repeat(right) + "x".repeat(total - right)) s.key(c);
    const n = s.find("accuracy");
    expect(n.dataset.tone).toBe(tone);
    expect((s.doc.defaultView.getComputedStyle(n) as unknown as CSSStyleDeclaration).color).toBe(`var(--th-realm-paper-ink-${tone})`);
    expect(THEMES.moonlight[`--th-realm-paper-ink-${tone}`]).toBe(PAPER_METRIC_COLORS[tone]);
  });
  it("retains typed Question sheets without fabricating choices", () => {
    const s = setup("question", false, { ...sheet("question"), items: [{ answer: "sky", prompt: "Type the English word.", hintVi: "bầu trời" }] });
    expect(s.host.all(n => n.dataset.role === "choice")).toHaveLength(0);
    expect(s.find("meaning").textContent).toBe("bầu trời");
    for (const c of "sky") s.key(c); expect(s.submit).toHaveBeenCalledOnce();
  });
  it("fades the realm without translation with reduced motion, and resets between matches", () => {
    const s = setup("truth", true); s.time(150);
    expect((s.find("shell").style as unknown as CSSStyleDeclaration).transform).toBe("none");
    expect(s.find("realm").dataset.motion).toBe("fade");
    s.ui.reset(); expect(s.ui.isOpen).toBe(false); expect(s.find("realm").hidden).toBe(true);
  });
  it("keeps quick and talisman metadata through realm-close, including mismatched close ids", () => {
    const s = setup(); s.ui.close({ type: "realm-close", tick: 1, uid: 999, grade: "mastery", ownerSeat: 0, accBps: 10000, speedBps: 10000 }); expect(s.ui.isOpen).toBe(true);
    s.ui.reset(); s.ui.open({ uid: 5, seat: 0, sheet: sheet("truth"), talisman: "cloudpiercer", quick: true });
    s.ui.close({ type: "realm-close", tick: 1, uid: 5, grade: "mastery", ownerSeat: 0, accBps: 10000, speedBps: 10000 });
    expect(s.ui.isOpen).toBe(false); expect(s.host.find(n => n.dataset.role === "cutin-art")).toBeUndefined(); expect(s.find("grade-badge").textContent).toBe("Mastery");
  });
  it("renders numbered Mend blanks and completed chips", () => {
    const { host, key } = setup("mend"); expect(host.all(n => n.dataset.role === "blank").map(n => n.dataset.index)).toEqual(["1", "2"]);
    for (const c of "sky") key(c);
    expect(host.find(n => n.dataset.role === "blank" && n.dataset.index === "1")!.dataset.filled).toBe("true");
  });
  it("shows 2×2 choices and highlights the chosen prefix, with a double-height timer and labelled marks", () => {
    const { host, find, key } = setup("question"); key("s");
    expect(host.all(n => n.dataset.role === "choice")).toHaveLength(4);
    expect(find("choices").style.gridTemplateColumns).toBe("1fr 1fr");
    expect(host.all(n => n.dataset.selected === "true")).toHaveLength(1);
    expect(find("timer-bar").dataset.heightMultiplier).toBe("2");
    expect(host.all(n => n.dataset.role === "timer-mark").map(n => n.textContent)).toEqual(["50%", "20%"]);
  });
  it("renders scrambled tiles, answer slots and the meaning", () => {
    const { host, find, key } = setup("truth"); expect(host.all(n => n.dataset.role === "letter").map(n => n.textContent).join("")).toBe("yks");
    key("s"); expect(host.all(n => n.dataset.role === "answer-slot")[0]!.textContent).toBe("s"); expect(find("meaning").textContent).toBe("bầu trời");
  });
  it.each(["scripture", "mend", "question", "truth"] as const)("submits %s keys once through the trial boundary", kind => {
    const { key, submit, ui } = setup(kind);
    const text = kind === "scripture" ? "One clear sky." : "skysun";
    for (const c of text) key(c);
    expect(submit).toHaveBeenCalledOnce();
    expect(submit.mock.calls[0]![0]).toMatchObject({ uid: 4, seat: 0, bot: false, sheet: sheet(kind) });
    expect(ui.isOpen).toBe(true); key("x"); expect(submit).toHaveBeenCalledOnce();
  });
  it("records errors, correction, quit and deadline using the same submit path; ticks once per second", () => {
    const s = setup("truth"); s.key("x"); s.key("Backspace"); s.time(1000); s.time(1100);
    expect(s.sound.playTrialError).toHaveBeenCalledOnce(); expect(s.sound.playTrialTick).toHaveBeenCalledOnce();
    s.key("Escape"); expect(s.submit.mock.calls[0]![0]).toMatchObject({ quit: true });
    const t = setup(); t.time(12000); expect(t.submit).toHaveBeenCalledOnce(); expect(t.submit.mock.calls[0]![0]).toMatchObject({ elapsedMs: 12000 });
  });
});

describe("skill cut-ins (596)", () => {
  it.each(Object.keys(CUTIN_IMAGES) as TalismanId[])("uses the approved %s image", talisman => {
    const doc = new RealmDoc(), host = doc.createElement("div");
    const ui = createSkillCutin(host as unknown as HTMLElement, { assets, reduced: () => false });
    ui.show({ talisman, quick: false, grade: "mastery" }, 0);
    expect(host.find(n => n.dataset.role === "cutin-art")!.getAttribute("src")).toContain(CUTIN_IMAGES[talisman]);
    expect(existsSync(`public/assets/immortality-cultivation/ui/cutins/${CUTIN_IMAGES[talisman]}`)).toBe(true);
  });
  it.each(["heaven-sent", "mastery"] as GradeId[])("honours %s duration", grade => {
    const doc = new RealmDoc(), host = doc.createElement("div"), ui = createSkillCutin(host as unknown as HTMLElement, { assets, reduced: () => false });
    ui.show({ talisman: "cloudpiercer", quick: false, grade }, 100);
    ui.frame(100 + GRADES[grade].cutInMs - 1); expect(ui.isOpen).toBe(true);
    ui.frame(100 + GRADES[grade].cutInMs); expect(ui.isOpen).toBe(false);
  });
  it.each([["cloudpiercer", false, "novice"], ["cloudpiercer", true, "mastery"], ["sword-ward", false, "adept"], ["radiant-step", true, "heaven-sent"]] as const)("shows only runtime grade for %s / %s / %s", (talisman, quick, grade) => {
    const doc = new RealmDoc(), host = doc.createElement("div"), ui = createSkillCutin(host as unknown as HTMLElement, { assets, reduced: () => true });
    ui.show({ talisman, quick, grade }, 0);
    expect(host.find(n => n.dataset.role === "cutin-art")).toBeUndefined(); expect(host.find(n => n.dataset.role === "grade-badge")!.textContent).toBe(GRADES[grade].name);
    expect(host.find(n => n.dataset.role === "finish-label")!.textContent).toBe(`${GRADES[grade].name} · ${TALISMANS[talisman].name}`);
    expect(host.find(n => n.dataset.role === "cutin")!.dataset.motion).toBe("fade");
  });
  it("uses an edge rim and sealed label for Backlash, without a shell or skill image", () => {
    const doc = new RealmDoc(), host = doc.createElement("div"), ui = createSkillCutin(host as unknown as HTMLElement, { assets, reduced: () => false });
    ui.show({ talisman: "cloudpiercer", quick: false, grade: "backlash" }, 0);
    expect(host.find(n => n.dataset.role === "finish-label")!.textContent).toBe("Backlash · sealed");
    expect(host.find(n => n.dataset.role === "backlash-rim")!.style).toHaveProperty("borderImageSlice", "30%");
    expect(host.find(n => n.dataset.role === "cutin-art")).toBeUndefined();
  });
});

// Ticket 611: key repeat belongs to deletion only.
it("611 repeats Backspace silently and restores live slips", () => {
  const s = setup("scripture");
  for (const c of "Oxx") s.key(c);
  expect(s.find("slips").getAttribute("aria-label")).toContain("Slips: 1 of 2");
  const errors = s.sound.playTrialError.mock.calls.length;
  s.ui.handleKey({key: "Backspace", repeat: true} as KeyboardEvent);
  s.ui.handleKey({key: "Backspace", repeat: true} as KeyboardEvent);
  expect(s.sound.playTrialError).toHaveBeenCalledTimes(errors);
  expect(s.find("slips").getAttribute("aria-label")).toContain("Slips: 0 of 2");
  expect(s.find("fixed").textContent).toBe("Fixed: 2");
  s.ui.handleKey({key: "x", repeat: true} as KeyboardEvent);
  expect(s.sound.playTrialError).toHaveBeenCalledTimes(errors);
});

it("611 leaves an incorrect last word editable until Enter", () => {
  const s=setup("scripture",false,{...sheet("scripture"),allowedSlips:0,items:[{prompt:"Copy",answer:"cat"}]});
  for(const c of "cax") s.key(c);
  expect(s.submit).not.toHaveBeenCalled();
  s.key("Backspace"); s.key("t");
  expect(s.submit).toHaveBeenCalledOnce();
});

it("611 applies the slip limit only after the active word is submitted", () => {
  const s=setup("scripture",false,{...sheet("scripture"),allowedSlips:0,items:[{prompt:"Copy",answer:"cat dog"}]});
  for(const c of "cxx") s.key(c);
  expect(s.submit).not.toHaveBeenCalled();
  s.key(" "); expect(s.submit).toHaveBeenCalledOnce();
});
