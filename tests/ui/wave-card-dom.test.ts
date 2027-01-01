import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createMatchRunner } from "../../src/app/match";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { createLocal } from "../../src/local/index";
import { createWaveCard, dropCentreSpots, MARK_TITLES, overflowChips, summarizeBoss, summarizeWave, waveCardSpots, waveFit } from "../../src/ui/wave-card";
import { screenZones } from "../../src/ui/screen-zones";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { matchRulesHash } from "../../src/content/match-rules";
import { FEEL } from "../../src/sim/feel";
import { scheduleWave } from "../../src/sim/waves";
import { testHeader } from "../local/fakes";
import { TestDocument, TestNode } from "./word-fx-dom";

class WaveDocument extends TestDocument {
  host = this.createElement("main");
  querySelectorAll() { return []; }
  override createElement(tag: string) {
    this.created++;
    return new WaveNode(this, tag);
  }
}
class WaveNode extends TestNode {
  override clientWidth = 220;
  get parentNode() { return this.parent; }
  private onClick?: (event: Pick<MouseEvent, "preventDefault" | "stopPropagation">) => void;
  addEventListener(type: string, fn: WaveNode["onClick"]) { if (type === "click") this.onClick = fn; }
  click() { this.onClick?.({ preventDefault() {}, stopPropagation() {} }); }
  override getBoundingClientRect() { return { left: 8, top: 200, width: 272, height: 240 }; }
}
const info = { local: createLocal(0, stage, 1000), now: 0, dt: 1 / 60, worldDt: 1 / 60, alpha: 0 } satisfies FrameInfo;
const has = (cls: string) => (n: TestNode) => n.classList.contains("ic-wave" + (cls ? "__" + cls : ""));
const find = (root: TestNode, cls: string) => root.find(has(cls))!;
function setup(over: Parameters<typeof testHeader>[0] = {}) {
  const doc = new WaveDocument();
  const header = testHeader(over);
  const world = createMatchRunner(header, stage).world;
  world.phase = "prep";
  const keys = {enter: "Digit9"};
  const enter = vi.fn(), camp = vi.fn();
  const presenter = createWaveCard(doc.host as unknown as HTMLElement, { keymap: () => keys, enter, camp });
  const frame = () => presenter.frame(world, info);
  return { doc, presenter, frame, enter, camp, card: find(doc.host, ""), keys, world };
}

function forceFold(doc: WaveDocument, card: TestNode, frame: () => void) {
  doc.documentElement.style.setProperty("--ic-text-scale", "1.5");
  Object.defineProperty(find(card, "gates"), "scrollWidth", {
    get: () => Number(card.style.getPropertyValue("--wave-cols")) * 70,
  });
  card.getBoundingClientRect = () => ({
    left: 8, top: 0, width: 304, height: card.find(has("more")) ? 300 : 800,
  });
  for (let i = 0; i < 10; i++) frame();
}

describe("Wave card", () => {
  const classic = { mode: "survival", arena: "open", seed: 213 } as const;

  it("shows the scheduled Classic souls wave and reuses it while the countdown runs", () => {
    const config = { ...classic, souls: 1, loadout: { ...testHeader().loadout, skills: DEFAULT_SKILLS } } as const;
    const { frame, world, card, presenter } = setup({ ...config, rulesHash: matchRulesHash(stage, { ...config, fourSkills: true }) });
    frame();
    expect(card.getAttribute("aria-label")).toBe("Wave 1 of 6. Beasts: 20");
    expect(card.find(has("gate-name"))).toBeUndefined();
    expect(card.all(has("foe")).map(f => f.getAttribute("aria-label"))).toEqual(["Stone swarm, 14", "Wind wolf, 6"]);
    const first = presenter.summary;
    world.tick += 60;
    frame();
    expect(presenter.summary).toBe(first);
    expect(world.spawn.pending).toHaveLength(0);
    scheduleWave(world, 1);
    expect(first?.beats).toEqual([...new Set(world.spawn.pending.map(e => e.group.atMs))].sort((a, b) => a - b));
  });

  it("keeps Classic reserves out of the gates, legend and folded names before the boss", () => {
    const { frame, card, world, doc } = setup(classic);
    world.phase = "break";
    world.waves.index = 5;
    frame();
    forceFold(doc, card, frame);
    expect(card.getAttribute("aria-label")).toBe("Wave 6 of 6. Beasts: 34");
    expect(card.all(has("gate-name")).map(g => g.children[1]!.textContent)).toEqual(["18", "15", "1"]);
    expect(find(card, "legend").children.map(n => n.textContent)).toEqual(["Flying", "General", "Elite"]);
    const more = find(card, "more");
    expect(more.getAttribute("aria-label")).toBe(more.title);
    expect(more.textContent).toBe("+2 more");
    expect(more.title).toBe("Rock ape × 1, Stone swarm × 14");
    world.phase = "lull";
    frame();
    expect(card.getAttribute("aria-label")).toBe("Boss wave: Xiangliu");
    expect(card.all(has("gate"))).toHaveLength(0);
  });

  it("refreshes Classic and custom plans when matches share the stage id and wave number", () => {
    const { presenter, frame, card } = setup();
    frame();
    expect(card.getAttribute("aria-label")).toBe("Wave 1 of 6. Beasts: 45");
    const header = testHeader(classic);
    const first = { ...stage.waves[0]!, id: "custom", gates: ["B"], groups: [
      { gate: "B", atMs: 500, species: "phong-lang", count: 23 },
    ] } as const;
    const custom = { ...stage, waves: [first, ...stage.waves.slice(1)] };
    for (const [plan, count] of [[custom, 23], [stage, 20]] as const) {
      const next = createMatchRunner(header, plan).world;
      next.phase = "prep";
      presenter.frame(next, info);
      expect(card.getAttribute("aria-label")).toBe("Wave 1 of 6. Beasts: " + count);
      expect(presenter.summary?.gates.map(g => g.gate)).toEqual(plan.waves[0]!.gates);
    }
  });

  it("gives the single gate three named portraits, no strip and a working button", () => {
    const { frame, card, enter, world } = setup();
    frame();
    expect(card.find(has("gate-name"))).toBeUndefined();
    expect(card.find(n => n.classList.contains("ic-strip"))).toBeUndefined();
    expect(card.all(has("name")).map(n => n.textContent)).toEqual(["Swarm", "Wolf", "Ape"]);
    expect(card.all(has("count")).map(n => n.textContent)).toEqual(["×28", "×14", "×3"]);
    const button = find(card, "enter") as WaveNode;
    expect(button.tag).toBe("button");
    expect(button.hidden).toBe(false);
    expect(button.children[0]!.textContent).toBe("Start now");
    button.click();
    expect(enter).toHaveBeenCalledOnce();
    world.phase = "break"; world.waves.index = 1; frame();
    expect(button.hidden).toBe(false);
    expect(button.children.map(child => child.textContent)).toEqual(["Start now", "9"]);
    button.click();
    world.phase = "lull"; frame();
    expect(button.hidden).toBe(true);
    expect(card.find(has("gate-name"))).toBeUndefined();
    button.click();
    expect(enter).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])("offers Continue and keeps the available camp choices (souls=%s)", souls => {
    const config = { mode: "survival", loadout: { ...testHeader().loadout, skills: DEFAULT_SKILLS },
      souls: souls ? 1 : undefined } as const;
    const { world, frame, card, enter, camp } = setup({ ...config, preset: "relax", feel: FEEL.camp,
      rulesHash: matchRulesHash(stage, { ...config, fourSkills: true }) });
    world.phase = "break"; world.waves.index = 1; world.phaseEndsAt = world.tick + 600;
    world.seats[0]!.chanNguyenPm = 95_000;
    frame();
    const button = find(card, "enter") as WaveNode;
    expect(button.hidden).toBe(false);
    expect(button.children[0]!.textContent).toBe("Continue");
    expect(find(card, "when").textContent).toBe("Auto-continue in 10 s");
    const choice = (kind: string) => card.find(n => n.classList.contains("ic-camp-" + kind)) as WaveNode;
    expect(choice("qi").hidden).toBe(souls);
    if (!souls) {
      expect(choice("qi").textContent).toBe("+5 Energy");
      choice("qi").click();
      expect(camp).toHaveBeenCalledWith("qi");
      world.seats[0]!.chanNguyenPm = 100_000; frame();
      expect(choice("qi").textContent).toBe("Energy full");
      choice("qi").click();
      expect(camp).toHaveBeenCalledOnce();
    }
    choice("gold").click();
    expect(camp).toHaveBeenCalledWith("gold");
    world.feel!.picked = 1; frame();
    expect(choice("gold")).toBeUndefined();
    button.click();
    expect(enter).toHaveBeenCalledOnce();
  });

  it("groups wave six by gate, with labelled marks, framed badges and a live key cap", () => {
    const { presenter, frame, card, keys } = setup();
    const six = summarizeWave(stage, 6)!;
    presenter.preview(six);
    frame();
    expect(card.dataset.themeArt).toBe("panel");
    expect(card.dataset.kind).toBe("wave");
    expect(find(card, "num").textContent).toBe("6");
    expect(card.getAttribute("aria-label")).toBe("Wave 6 of 6. Beasts: 107");
    expect(card.find(n => n.tag === "svg")).toBeUndefined();
    const gates = card.all(has("gate"));
    expect(gates).toHaveLength(six.gates.length);
    six.gates.forEach((gate, i) => {
      const node = gates[i]!;
      expect(find(node, "gate-name").children.map(n => n.textContent)).toEqual([gate.label, String(gate.count)]);
      const chips = node.all(has("foe"));
      expect(chips).toHaveLength(gate.foes.length);
      gate.foes.forEach((foe, j) => {
        const item = chips[j]!, image = item.find(n => n.tag === "img")!;
        expect(image.getAttribute("src")).toContain("/ui/ornaments/crest-" + foe.species + ".webp");
        expect(find(item, "frame").children[0]).toBe(image);
        expect(find(item, "name").textContent.length).toBeGreaterThan(0);
        expect(find(item, "count").textContent).toBe("×" + foe.count);
        expect(item.find(n => !!n.getAttribute("src")?.includes("mark-elite"))).toBeUndefined();
        expect(image.getAttribute("alt")).toBe("");
        expect(item.title).toBeFalsy();
        expect(item.getAttribute("aria-label")).toContain(foe.name);
        expect(has("elite")(item)).toBe(foe.elite);
        expect(has("leader")(item)).toBe(foe.species === "lang-dau-dan");
        if (foe.elite) expect(item.getAttribute("aria-label")).toContain("elite");
        expect(item.textContent).not.toContain("Elite");
      });
    });
    expect(find(card, "legend").children.map(n => n.textContent)).toEqual([...six.marks.map(m => MARK_TITLES[m]), "Elite"]);
    const key = card.find(n => n.tag === "kbd")!;
    expect(key.textContent).toBe("9");
    keys.enter = "Space"; frame();
    expect(key.textContent).toBe("Space");
  });

  it("distinguishes the pack leader and keeps the gait fallback and elite-only legend", () => {
    const { presenter, frame, card } = setup();
    const six = summarizeWave(stage, 6)!;
    presenter.preview(six);
    frame();
    const leader = card.all(has("foe")).find(n => n.find(i => !!i.getAttribute("src")?.includes("mark-crown")))!;
    expect(leader.find(i => !!i.getAttribute("src")?.includes("mark-crown"))!.getAttribute("width")).toBe("20");
    expect(leader.find(i => i.tag === "img")!.getAttribute("src")).toContain("crest-lang-dau-dan");
    const gate = six.gates[0]!, foe = gate.foes[0]!;
    presenter.preview({ ...six, marks: [], gates: [{ ...gate, foes: [
      { ...foe, species: "unknown" as typeof foe.species, marks: [], elite: true },
    ] }] });
    frame();
    expect(find(card, "frame").children[0]!.getAttribute("src")).toContain("gait-" + foe.gait);
    expect(find(card, "legend").textContent).toBe("Elite");
  });

  it("ships both portrait sizes for all five species", () => {
    for (const size of [64, 128]) for (const id of ["thach-thu", "phong-lang", "hoa-nha", "nham-vien", "thiet-giap-tru"]) {
      const file = readFileSync("public/assets/immortality-cultivation/ui/wave-card/" + size + "/species-" + id + ".webp");
      expect(file.toString("ascii", 8, 12)).toBe("WEBP");
      expect(file.length).toBeLessThanOrEqual(20000);
    }
  });

  it("pins the Boss footer through prep, reuses the summary and resumes normal phase selection", () => {
    const { presenter, doc, frame, card, world } = setup();
    const boss = summarizeBoss(stage)!;
    presenter.preview(boss, {when:"Boss in 12 s", enter:""});
    frame();
    expect(card.dataset.kind).toBe("boss");
    expect(find(card, "boss-name").textContent).toBe(boss.gates[0]!.foes[0]!.name);
    expect(card.find(n => n.getAttribute("src")?.endsWith("/128/mark-horn.webp") === true)).toBeUndefined();
    expect(find(card, "label").textContent).toBe("Boss wave");
    expect(card.find(n => n.className === "ic-strip")).toBeUndefined();
    const created = doc.created;
    for (let i = 0; i < 30; i++) frame();
    expect(presenter.summary).toBe(boss);
    expect(doc.created).toBe(created);
    expect(find(card, "foot").textContent).toBe("Boss in 12 s");
    presenter.preview(null); frame();
    const first = presenter.summary;
    expect(first?.n).toBe(1);
    frame(); expect(presenter.summary).toBe(first);
    world.phase = "lull"; frame();
    expect([card.hidden, card.dataset.kind]).toEqual([false, "boss"]);
    world.phase = "boss"; frame();
    expect(card.hidden).toBe(true);
  });

  it("keeps a row per gate, prioritises special foes, and discloses every omitted tally", () => {
    const six = summarizeWave(stage, 6)!;
    for (const gate of six.gates) {
      const fold = overflowChips(gate, 0, 3);
      expect(fold.visible.length + Number(fold.more > 0)).toBe(Math.min(gate.foes.length, 3));
      const hidden = gate.foes.filter(f => !fold.visible.includes(f));
      expect(fold.more).toBe(hidden.length);
      for (const f of hidden) expect(fold.title).toContain(f.name + " × " + f.count);
      if (hidden.some(f => f.elite || f.marks.length)) expect(fold.visible.every(f => f.elite || f.marks.length)).toBe(true);
      expect(overflowChips(gate, 3, 2).more).toBe(0);
    }
  });

  it.each([[1280,720,100],[1280,720,150],[1920,1080,100],[1920,1080,150]])("reserves the centre before the ceiling at %i × %i, %i%%", (w,h,text) => {
    const drawer = screenZones(w,h,text).find(z => z.id === "shop")!;
    const all = waveCardSpots(w,h-150,w*.22,h*.45,[{x:drawer.x,y:drawer.y,w:drawer.width,h:drawer.height}]);
    const left = all.filter(r => r.x === 8), right = all.filter(r => r.x > 8);
    expect(right.length).toBeGreaterThan(0);
    expect(dropCentreSpots(all,w,h)).toEqual(left);
    expect(dropCentreSpots(right,w,h)).toEqual(right);
    const ceiling = text > 100 ? 5 : 4;
    expect(waveFit(right,w,h,ceiling-1,text).increase).toBe(true);
    expect(waveFit(right,w,h,ceiling,text).increase).toBe(false);
    expect(waveFit(all,w,h,0,text).increase).toBe(false);
  });

  it("uses theme colours and only the five scaled type tokens", () => {
    const css = readFileSync("src/ui/styles/game-css.ts","utf8");
    const rules = [...css.matchAll(/^(?:\.ic-overlay )?\.ic-wave[^{]*\{([^}]+)\}/gm)];
    expect(css).toContain("background:var(--hud-ring)");
    expect(css).toContain("font-family:\"Lexend\"");
    expect(css).toContain("display var(--th-t-med) allow-discrete");
    expect(rules.length).toBeGreaterThan(10);
    for (const [,body] of rules) {
      expect(body).not.toMatch(/#[a-f0-9]|\brgba?\(|backdrop-filter:/i);
      for (const [,size] of body!.matchAll(/font-size:\s*([^;]+)/g))
        expect(size).toMatch(/^(?:max\(1[48]px,\s*)?calc\(var\(--th-fs-(?:display|title|section|body|caption)\)\s*\*\s*var\(--ic-text-scale,\s*1\)\)\)?$/);
    }
  });

  it("ships both sizes of all eight WebP badges", () => {
    let total = 0;
    for (const size of [64,128]) for (const name of ["gait-biped","gait-quadruped","gait-flyer","gait-swarm","mark-wing","mark-hammer","mark-crown","mark-horn"]) {
      const file = readFileSync("public/assets/immortality-cultivation/ui/wave-card/"+size+"/"+name+".webp");
      expect(file.toString("ascii",8,12)).toBe("WEBP");
      expect(file.readUInt32LE(4)+8).toBe(file.length);
      total += file.length;
    }
    expect(total).toBeLessThanOrEqual(300000);
  });
});

it("folds only at large text, with accessible disclosure, and resets on resize", () => {
  const { presenter, frame, card, doc } = setup();
  const six = summarizeWave(stage, 6)!;
  presenter.preview(six);
  forceFold(doc, card, frame);
  expect(card.dataset.compact).toBe("5");
  const more = find(card, "more");
  const folded = overflowChips(six.gates[0]!, 1, 3);
  expect(more.textContent).toBe("+" + folded.more + " more");
  expect(more.title).toBe(folded.title);
  expect(more.getAttribute("aria-label")).toBe(folded.title);
  doc.defaultView.innerHeight = 1080;
  doc.documentElement.style.setProperty("--ic-text-scale", "1");
  for (let i = 0; i < 14; i++) frame();
  expect(card.dataset.compact).toBe("0");
  expect(card.all(has("more"))).toHaveLength(0);
});
