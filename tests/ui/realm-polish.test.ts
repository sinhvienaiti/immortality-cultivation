import { THEMES } from "../../src/ui/theme/tokens";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { layoutRealm, layoutCutin, overlaps } from "../../src/ui/realm/layout";
import { CUTIN_BANDS, createSkillCutin } from "../../src/ui/skill-cutin";
import { buildRealmAssets, createRealmOfInsight } from "../../src/ui/realm-of-insight";
import { REALM_OVERLAY_CSS, REALM_Z, CUTIN_Z } from "../../src/ui/styles/realm-overlay-css";
import { TestDocument, TestNode } from "./word-fx-dom";

class OverlayNode extends TestNode {
  querySelectorAll(selector: string): OverlayNode[] {
    const m = selector.match(/^\[data-([a-z-]+)(?:="([^"]*)")?\]$/)!;
    const key = m[1]!.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    return this.all(n => n.dataset[key] !== undefined && (m[2] === undefined || n.dataset[key] === m[2])) as OverlayNode[];
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
}
class OverlayDoc extends TestDocument {
  readonly body = new OverlayNode(this, "body");
  override createElement(tag: string) { return new OverlayNode(this, tag); }
}
const assets = buildRealmAssets(JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/realm/manifest.json", "utf8")));
const style = (n: TestNode) => n.style as unknown as CSSStyleDeclaration;

describe("607: realm geometry and overlay lifecycle", () => {
  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440]]) {
    it.each(["scripture", "mend", "question", "truth"] as const)(`${w} × ${h}: %s keeps artwork regions and labels apart`, kind => {
      const l = layoutRealm(w!, h!, kind);
      expect(l.title.h / l.shell.h).toBeGreaterThanOrEqual(.12);
      expect(l.title.h / l.shell.h).toBeLessThanOrEqual(.16);
      expect(l.slices).toEqual({ left: 47, right: 47, top: 47, bottom: 47 });
      expect(overlaps(l.bubble, l.title)).toBe(false);
      expect(l.bubble.y + l.bubble.h).toBeLessThanOrEqual(l.shell.y + l.border);
      expect(overlaps(l.title, l.field)).toBe(false);
      expect(overlaps(l.field, l.strip)).toBe(false);
      for (let i = 0; i < 3; i++) {
        for (let j = i + 1; j < 3; j++) expect(overlaps(l.columns[i]!, l.columns[j]!)).toBe(false);
      }
      for (const mark of l.marks) {
        expect(overlaps(mark, l.timerNumber)).toBe(false);
        expect(mark.font).toBeGreaterThanOrEqual(14);
      }
    });
  }
  it("uses distinct typed and untyped spans with a jade caret below the next letter", () => {
    const doc = new OverlayDoc(), host = doc.createElement("div");
    const ui = createRealmOfInsight(host as unknown as HTMLElement, { assets, now: () => 400, reduced: () => true, submit: () => true,
      sound: { playTrialKey() {}, playTrialError() {}, playTrialTick() {}, playScribeVoice() {} } });
    ui.open({ uid: 607, seat: 0, talisman: "cloudpiercer", quick: false, sheet: { kind: "scripture", items: [{ prompt: "One clear sky.", answer: "One clear sky." }], limitMs: 12000, expectedMs: 8000, allowedSlips: 2 } });
    ui.handleLetter("O");
    const typed = host.find(n => n.dataset.role === "typed")!, untyped = host.find(n => n.dataset.role === "untyped")!;
    expect(typed.textContent).toBe("O"); expect(untyped.textContent).toContain("ne");
    expect(style(typed).color).not.toBe(style(untyped).color);
    expect(style(host.find(n => n.dataset.role === "caret")!).position).toBe("absolute");
    expect(style(host.find(n => n.dataset.role === "words-done")!).backgroundImage).toBeUndefined();
    expect(doc.body.dataset.realm).toBe("open");
    ui.close({ type: "realm-close", tick: 0, uid: 607, ownerSeat: 0, grade: "mastery", accBps: 10000, speedBps: 10000 });
    expect(doc.body.dataset.realm).toBe("cutin"); ui.reset(); expect(doc.body.dataset.realm).toBeUndefined();
  });
  it.each(Object.keys(CUTIN_BANDS) as (keyof typeof CUTIN_BANDS)[])("%s clips only its measured diagonal band", id => {
    const doc = new OverlayDoc(), host = doc.createElement("div");
    const ui = createSkillCutin(host as unknown as HTMLElement, { assets, reduced: () => true });
    ui.show({ talisman: id, quick: false, grade: "heaven-sent" }, 0); ui.frame(200);
    const art = host.find(n => n.dataset.role === "cutin-art")!;
    expect(style(art).clipPath).toContain("polygon(");
    const points = [...style(art).clipPath.matchAll(/([\d.]+)% ([\d.]+)%/g)].map(m => [Number(m[1]), Number(m[2])] as const);
    expect(points).toHaveLength(4);
    const inside = (x: number, y: number) => {
      let hit = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[i]!, b = points[j]!;
        if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
      }
      return hit;
    };
    for (const [x, y] of [[1, 1], [99, 1], [1, 99], [99, 99], [50, 5], [50, 95]]) expect(inside(x!, y!)).toBe(false);
    expect(inside(50, 50)).toBe(true);
    expect(CUTIN_BANDS[id][0][1]).toBeGreaterThan(0);
    expect(CUTIN_BANDS[id][2][1]).toBeLessThan(1080);
    expect(style(art).backgroundColor).toBeUndefined();
    const badge = host.find(n => n.dataset.role === "grade-badge")!;
    expect(style(badge).whiteSpace).toBe("nowrap");
    const l = layoutCutin(1920, 1080);
    expect(l.badge.x).toBeGreaterThan(960); expect(l.badge.y).toBeGreaterThan(540);
    expect(style(host.find(n => n.dataset.role === "cutin")!).backgroundColor).toBe("var(--th-cutin-veil-long)");
    expect(THEMES.moonlight["--th-cutin-veil-long"]).toBe("rgba(5, 19, 26, 0.6)");
    expect(CUTIN_Z).toBeGreaterThan(REALM_Z); expect(CUTIN_Z).toBeGreaterThan(30);
    ui.frame(5000); expect(doc.body.dataset.realm).toBeUndefined();
  });
  it("restores an open realm after a cut-in and clears it on disposal", () => {
    const doc = new OverlayDoc(), host = doc.createElement("div"); doc.body.dataset.realm = "open";
    const ui = createSkillCutin(host as unknown as HTMLElement, { assets, reduced: () => true, realmOpen: () => true });
    ui.show({ talisman: "cloudpiercer", quick: true, grade: "novice" }, 0); ui.frame(1100);
    expect(doc.body.dataset.realm).toBe("open"); ui.dispose(); expect(doc.body.dataset.realm).toBe("open");
  });
  it("hides both HUD containers during realm and cut-in without touching the world canvas", () => {
    expect(REALM_OVERLAY_CSS).toContain('body[data-realm="cutin"] .ic-hud');
    expect(REALM_OVERLAY_CSS).toContain('body[data-realm="open"] .ic-hud-wings');
    expect(REALM_OVERLAY_CSS).toContain("opacity: 0 !important");
    expect(REALM_OVERLAY_CSS).not.toContain("canvas");
  });
});
