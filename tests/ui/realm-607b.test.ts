import { THEMES } from "../../src/ui/theme/tokens";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildRealmAssets, createRealmOfInsight } from "../../src/ui/realm-of-insight";
import { createSkillCutin } from "../../src/ui/skill-cutin";
import { REALM_PAPER, REALM_INK, PAPER_METRIC_COLORS, REALM_BACKLASH_MS, REALM_FINISH_MS } from "../../src/ui/realm/layout";
import type { TrialKind } from "../../src/content/types";
import { TestDocument, TestNode } from "./word-fx-dom";

class RealmNode extends TestNode {
  querySelectorAll(selector: string): RealmNode[] {
    const m = selector.match(/^\[data-([a-z-]+)(?:="([^"]*)")?\]$/)!;
    const key = m[1]!.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    return this.all(n => n.dataset[key] !== undefined && (m[2] === undefined || n.dataset[key] === m[2])) as RealmNode[];
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
}
class RealmDoc extends TestDocument {
  readonly body = new RealmNode(this, "body");
  override createElement(tag: string) { return new RealmNode(this, tag); }
}
const assets = buildRealmAssets(JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/realm/manifest.json", "utf8")));
const style = (n: TestNode) => n.style as unknown as CSSStyleDeclaration;
function resolveVar(value: string): string {
  const key = /^var\((--th-[a-z-]+)\)$/.exec(value)?.[1];
  if (!key || !Object.hasOwn(THEMES.moonlight, key)) throw new Error("Unknown colour " + value);
  return THEMES.moonlight[key as keyof typeof THEMES.moonlight];
}
const luminance = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i]!, 0);
function contrast(a: string, b: string) {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (hi! + .05) / (lo! + .05);
}
function realm(kind: TrialKind) {
  const doc = new RealmDoc(), host = doc.createElement("div");
  doc.defaultView.innerWidth = 1920; doc.defaultView.innerHeight = 1080;
  let now = 0, reduced = false;
  const ui = createRealmOfInsight(host as unknown as HTMLElement, { assets, now: () => now, reduced: () => reduced, submit: () => true,
    sound: { playTrialKey() {}, playTrialError() {}, playTrialTick() {}, playScribeVoice() {} } });
  ui.open({ uid: 607, seat: 0, talisman: "cloudpiercer", quick: false, sheet: { kind, limitMs: 12000, expectedMs: 8000, allowedSlips: 2,
    items: [{ answer: "sky", prompt: kind === "mend" ? "A blue ____" : kind === "scripture" ? "sky" : "Restore the word: yks", ...(kind === "question" ? { choices: ["sky", "tree"] } : {}) }] } });
  return { ui, host, find: (role: string) => host.find(n => n.dataset.role === role)!, frame: (ms: number, reduce = false) => { now = ms; reduced = reduce; ui.frame(); } };
}

describe("607b: paper, jade cursor and grade finishes", () => {
  it("ships the corona with a PNG alpha channel", () => {
    const png = readFileSync("public/assets/immortality-cultivation/ui/realm/slot-corona.png");
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(png.toString("ascii", 12, 16)).toBe("IHDR");
    // PNG colour types 4 and 6 have an explicit alpha channel.
    expect([4, 6]).toContain(png[25]);
  });
  it("meets WCAG on the rounded means of the actual shipped paper pixels", () => {
    expect(REALM_PAPER).toEqual({ title: "#dead74", stats: "#f3d2ae" });
    expect(contrast(REALM_INK, REALM_PAPER.title)).toBeGreaterThanOrEqual(4.5);
    for (const ink of Object.values(PAPER_METRIC_COLORS)) {
      expect(contrast(ink, REALM_PAPER.stats)).toBeGreaterThanOrEqual(4.5);
      // Darkest actual stats-strip pixel; also protects the gradient, beyond its mean.
      expect(contrast(ink, "#efcaa2")).toBeGreaterThanOrEqual(4.5);
    }
  });
  it.each(["scripture", "mend", "question", "truth"] as const)("%s uses paper inks and puts the authored cursor under its next glyph", kind => {
    const r = realm(kind);
    expect(THEMES.moonlight["--th-realm-ink"]).toBe(REALM_INK);
    expect(style(r.find("skill-title")).color).toBe("var(--th-realm-ink)");
    expect(style(r.find("trial-title")).color).toBe("var(--th-realm-ink)");
    expect(style(r.find("stats")).color).toBe("var(--th-realm-ink)");
    for (const n of r.host.all(n => n.dataset.role === "metric-value" || n.dataset.role === "accuracy")) {
      expect(contrast(resolveVar(style(n).color), REALM_PAPER.stats)).toBeGreaterThanOrEqual(4.5);
    }
    for (const mark of r.host.all(n => n.dataset.role === "timer-mark")) expect(style(mark).color).toBe("var(--th-realm-ink)");
    for (const caret of r.host.all(n => n.dataset.role === "caret")) {
      expect(caret.getAttribute("src")).toContain("caret-jade.png");
      expect(caret.parent!.dataset.role).toBe("next-letter");
      expect(style(caret).width).toBe("100%"); expect(style(caret).left).toBe("0");
      expect(parseFloat(style(caret).height)).toBeGreaterThanOrEqual(10);
      expect(parseFloat(style(caret).minHeight)).toBeGreaterThanOrEqual(10);
      expect(parseFloat(style(caret).bottom)).toBeLessThan(0);
      expect(style(caret.parent!).position).toBe("relative");
    }
    expect(r.host.all(n => n.dataset.role === "caret").length).toBeGreaterThan(0);
    r.ui.handleLetter("s");
    expect(r.find("caret").parent!.dataset.role).toBe("next-letter");
    r.frame(300); expect(Number(style(r.find("caret")).opacity)).toBeCloseTo(1);
    r.frame(900); expect(Number(style(r.find("caret")).opacity)).toBeCloseTo(.8);
    r.frame(1500, true); expect(style(r.find("caret")).opacity).toBe("1");
    r.frame(2100, true); expect(style(r.find("caret")).opacity).toBe("1");
    r.ui.handleLetter("x"); expect(r.find("caret").parent!.dataset.role).toBe("next-letter");
  });
  it.each(["scripture", "mend", "question", "truth"] as const)("%s routes Adept and Novice to a finish", kind => {
    for (const grade of ["adept", "novice"] as const) {
      const r = realm(kind);
      r.ui.close({ type: "realm-close", tick: 0, uid: 607, ownerSeat: 0, grade, accBps: 10000, speedBps: 10000 });
      expect(r.find("cutin").dataset.presentation).toBe("finish");
      expect(r.host.find(n => n.dataset.role === "cutin-art")).toBeUndefined();
      expect(r.find("finish-label").textContent).toContain("Cloudpiercer");
      expect(r.find("finish-corona").getAttribute("src")).toContain("slot-corona.png");
      expect(Number(style(r.find("finish-corona")).opacity)).toBeLessThanOrEqual(.5);
      expect(style(r.find("grade-badge")).transform).toBe("scale(0.85)");
      r.frame(350); expect(style(r.find("grade-badge")).transform).toBe("scale(1)");
      r.frame(450, true); expect(style(r.find("grade-badge")).transform).toBe("none");
      r.frame(REALM_FINISH_MS - 1); expect(r.find("cutin").hidden).toBe(false);
      r.frame(REALM_FINISH_MS); expect(r.find("cutin").hidden).toBe(true);
    }
  });
  it.each([undefined, 17350, NaN, -1])("Backlash uses an edge asset and optional sealMs=%s without a centre shell", sealMs => {
    const doc = new RealmDoc(), host = doc.createElement("div"), ui = createSkillCutin(host as unknown as HTMLElement, { assets, reduced: () => true });
    ui.show({ talisman: "cloudpiercer", grade: "backlash", quick: false, sealMs }, 0);
    const rim = host.find(n => n.dataset.role === "backlash-rim")!;
    expect(style(rim).borderImageSource).toContain("backlash-rim.png");
    expect(style(rim).borderImageSlice).not.toContain("fill"); expect(style(rim).inset).toBe("0");
    expect(host.all(n => Object.values(n.style).some(v => typeof v === "string" && v.includes('realm/shell.png')))).toHaveLength(0);
    expect(host.find(n => n.dataset.role === "finish-label")!.textContent).toBe(`Backlash · sealed${sealMs === 17350 ? " · 18 s" : ""}`);
    expect(Number(style(rim).opacity)).toBe(.6); ui.frame(400); expect(Number(style(rim).opacity)).toBe(.3);
    ui.frame(REALM_BACKLASH_MS - 1); expect(ui.isOpen).toBe(true); ui.frame(REALM_BACKLASH_MS); expect(ui.isOpen).toBe(false);
  });
  it("forwards a caller-supplied seal duration through realm close", () => {
    const r = realm("truth");
    r.ui.close({ type: "realm-close", tick: 0, uid: 607, ownerSeat: 0, grade: "backlash", accBps: 0, speedBps: 0 }, 41000);
    expect(r.find("finish-label").textContent).toBe("Backlash · sealed · 41 s");
  });
});
