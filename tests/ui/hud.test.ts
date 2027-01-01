import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { createLocal } from "../../src/local/index";
import { PLAYER } from "../../src/content/rules";
import type { BeastState, LocalState, SimEvent, World } from "../../src/content/types";
import { hudView, noticeFor, postureName, postureTarget, speciesName } from "../../src/ui/hud";
import { HEART_LOW_PCT } from "../../src/ui/styles/palette";

/** canon §6.6, §9.1 (D34): the HUD reads the world and the local layer, nothing else. */

const M = 60_000;

function beast(slot: number, over: Partial<BeastState>): BeastState {
  return {
    slot, serial: slot + 1, alive: true, freed: false, species: "phong-lang", tier: "small", elite: null, general: false, boss: false, x: 0, z: 0, posture: null,
    ...over,
  } as BeastState;
}

const posture = (value: number, max: number, brokenUntil = -1, immuneUntil = -1) => ({ value, max, brokenUntil, immuneUntil });

function hudWorld(beasts: BeastState[] = [], over: Record<string, unknown> = {}): World {
  return {
    stage: THANH_THACH_AI,
    tick: 600,
    phase: "wave",
    seats: [{ seat: 0, chanNguyenPm: 42_600, softTarget: null }],
    formation: { heart: 640, heartMax: 1000 },
    economy: { wallets: [{ linhSa: 1325, thuHach: 2 }] },
    beasts: { list: beasts },
    ...over,
  } as unknown as World;
}

function local(over: Partial<LocalState> = {}): LocalState {
  return Object.assign(createLocal(0, THANH_THACH_AI, 1000), over);
}

describe("HUD values (canon §6.6)", () => {
  it("reads Sinh lực, khiên and down from the local layer; Chân Nguyên, Trận Lực and Linh Sa from the world", () => {
    const view = hudView(hudWorld(), local({ hp: 420, shield: 120, tick: 600 }), 0);
    expect(view).toMatchObject({ hp: 420, hpMax: PLAYER.hp, shield: 120, down: false, downLeftS: 0, chanNguyen: 42, heart: 640, heartMax: 1000, heartLow: false, linhSa: 1325, posture: null });
    const down = hudView(hudWorld(), local({ hp: 0, down: true, downUntil: 600 + 3 * 60 + 10, tick: 600 }), 0);
    expect(down.down).toBe(true);
    expect(down.downLeftS).toBe(4);
  });

  it("turns Trận Lực urgent under 30 %", () => {
    const at = (heart: number) => hudView(hudWorld([], { formation: { heart, heartMax: 1000 } }), local(), 0).heartLow;
    expect(HEART_LOW_PCT).toBe(30);
    expect(at(300)).toBe(false);
    expect(at(299)).toBe(true);
  });

  it("shows the Thế bar of the Vương first, then the soft target, then the elite or general nearest the Trận Tâm", () => {
    const near = beast(0, { elite: "cuong", x: 6 * M, z: -6 * M, posture: posture(40, 40) });
    const far = beast(1, { general: true, species: "lang-dau-dan", tier: "general", x: 12 * M, z: -12 * M, posture: posture(60, 60) });
    const plain = beast(2, { x: 1 * M, z: 0 });
    const world = hudWorld([near, far, plain]);
    expect(postureTarget(world, 0)).toBe(near);
    world.seats[0]!.softTarget = { slot: 1, serial: 2 };
    expect(postureTarget(world, 0)).toBe(far);
    const boss = beast(3, { boss: true, species: "thiet-boi-lang-vuong", tier: "boss", x: -15 * M, z: -18 * M, posture: posture(100, 100) });
    world.beasts.list.push(boss);
    expect(postureTarget(world, 0)).toBe(boss);
    boss.alive = false;
    world.seats[0]!.softTarget = { slot: 2, serial: 3 };
    // A soft target without Thế does not take the bar.
    expect(postureTarget(world, 0)).toBe(near);
  });

  it("names the bar and marks phá thế and the 15 s immunity", () => {
    const elite = beast(0, { elite: "thiet-bi", species: "thiet-giap-tru", posture: posture(0, 40, 900, 1800) });
    expect(postureName(elite)).toBe("Armored boar · Ironhide");
    expect(speciesName("thiet-boi-lang-vuong")).toBe("Thiết Bối Lang Vương");
    const view = hudView(hudWorld([elite]), local(), 0);
    expect(view.posture).toMatchObject({ value: 0, max: 40, broken: true, immune: true, boss: false });
  });
});

describe("HUD notices", () => {
  const tick = 1;
  it("leaves wave numbering to the persistent chip, tells the boss, posture, nodes and the seat's own fall", () => {
    const events: SimEvent[] = [
      { tick, type: "wave-start", wave: 3, waves: 6, gates: ["A", "B", "sky"] },
      { tick, type: "phase", phase: "boss", wave: 6, endsAtTick: -1 },
      { tick, type: "posture", stage: "break", beast: { slot: 0, serial: 1 }, value: 0, max: 40 },
      { tick, type: "formation", what: "node-off", heart: 900, heartMax: 1000, node: "tam-nhan" },
      { tick, type: "formation", what: "linh-dich", heart: 950, heartMax: 1000, node: null },
      { tick, type: "pillar", stage: "crack", pillar: "west", rams: 2 },
      { tick, type: "player-down", seat: 0, x: 0, z: 0 },
    ];
    expect(events.map((event) => noticeFor(event, 0)?.text)).toEqual([
      undefined,
      "Boss arrived",
      "Posture broken! Damage ×1.5",
      "Type the Cleanse word",
      "Spirit surge: Core heals",
      "Pillar West cracked",
      "Back at the Core in 8 s",
    ]);
    expect(noticeFor({ tick, type: "player-down", seat: 1, x: 0, z: 0 }, 0)).toBeNull();
  });

  it("says a rejected shop or đan phù command softly, never a routine one", () => {
    expect(noticeFor({ tick, type: "rejected", command: "buy", reason: "money" }, 0)).toEqual({ text: "Not enough Gold", kind: "soft" });
    expect(noticeFor({ tick, type: "rejected", command: "consumable", reason: "cooldown" }, 0)?.text).toBe("Wait to use it");
    expect(noticeFor({ tick, type: "rejected", command: "place", reason: "who-knows" }, 0)?.text).toBe("Try again");
    expect(noticeFor({ tick, type: "rejected", command: "auto", reason: "range" }, 0)).toBeNull();
    expect(noticeFor({ tick, type: "rejected", command: "key", reason: "phase" }, 0)).toBeNull();
  });
});

import { createRequire } from "node:module";
import { createHud } from "../../src/ui/hud";
import { QUICK_SETTINGS_CSS } from "../../src/kit/ui/quick-settings/css";
import { applyTheme } from "../../src/ui/theme/tokens";
import { KITS, SKINS } from "../../src/ui/theme/kits";
import { textContrast } from "../../src/ui/hud-legibility";
import { createFeel, FEEL } from "../../src/sim/feel";
import { BATTLE_HUD_CSS } from "../../src/ui/styles/battle-hud";
import { IC_CSS } from "../../src/ui/styles/game-css";
import type { FrameInfo } from "../../src/app/contracts";

function battleDom() {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const dom = new JSDOM(`<!doctype html><body><main class="ic-overlay">
    <div class="kit-qs"><div class="kit-qs__bar"><button class="kit-qs__corner has-icon"></button></div></div>
    <button class="ic-shop-handle" data-tier="quiet"></button></main></body>`);
  const doc: Document = dom.window.document;
  const style = doc.createElement("style");
  // Use the real cascade through the status strip. Omit the unrelated nested camp rules in jsdom.
  style.textContent = QUICK_SETTINGS_CSS
    + IC_CSS.slice(IC_CSS.indexOf(".ic-panel {"), IC_CSS.indexOf(".ic-btn {"))
    + IC_CSS.slice(IC_CSS.indexOf(".ic-hud { position:"), IC_CSS.indexOf(".ic-notice.is-soft {"))
    + BATTLE_HUD_CSS.split(".ic-overlay .ic-wave {")[0];
  doc.head.append(style);
  applyTheme(doc);
  const node = (s: string) => doc.querySelector<HTMLElement>(s)!;
  const css = (s: string): CSSStyleDeclaration => dom.window.getComputedStyle(node(s));
  return { doc, node, css, close: () => dom.window.close() };
}

it("places three skill names on independent HUD lines with their visible slot numbers", () => {
  const { node, close } = battleDom();
  const hud = createHud(node(".ic-overlay"), 0);
  try {
    const skills = ["Full Moon Barrage", "Mirror Selves", "Thousand Tempest Palms"].map((name,i) => ({name, slot:4-i}));
    hud.notify("Skill announcements", "good", false, skills);
    const lines = [...node(".ic-notices").querySelectorAll(".ic-skill-news__line")];
    expect(lines.map(line => line.querySelector("strong")?.textContent)).toEqual(skills.map(s => s.name));
    expect(lines.map(line => line.querySelector("b")?.textContent)).toEqual(["Slot 4", "Slot 3", "Slot 2"]);
  } finally { hud.dispose(); close(); }
});

it("keeps the primary track, warning and Gold anchor while changing HUD layout live",()=>{
  const { node, css, close } = battleDom();
  let mode:"full"|"minimal"="full";
  const hud=createHud(node(".ic-overlay"),0,undefined,{hudMode:()=>mode});
  const world=hudWorld([beast(0,{boss:true,posture:posture(10,20)})],{waves:{index:1,total:6}});
  const frame=()=>hud.frame(world,{local:local(),now:100,dt:.016} as FrameInfo);
  try {
    frame();
    expect(css(".ic-hud__wave").minHeight).toBe("52px");
    expect(css(".ic-hud__heart .ic-bar").height).toBe("12px");
    expect(css(".ic-life .ic-bar").height).toBe("20px");
    expect(css(".ic-hud__row:not(.ic-life) .ic-bar").height).toBe("12px");
    expect(css(".ic-hud__posture .ic-bar").height).toBe("12px");
    const hidden=[".ic-hud__heart .ic-hud__num",".ic-hud__row .ic-hud__label",".ic-hud__row .ic-hud__num",".ic-hud__posture .ic-hud__label"];
    for(const s of hidden) expect(css(s).display).not.toBe("none");
    expect(node(".ic-hud__wave").hidden).toBe(false);
    mode="minimal"; frame();
    for(const s of hidden) expect(css(s).display).toBe("none");
    expect(css(".ic-hud__heart .ic-hud__label").display).not.toBe("none");
    expect(css(".ic-hud__money").visibility).toBe("hidden");
    expect(node(".ic-hud__wave").hidden).toBe(true);
    hud.notify("Danger","warn");
    for(const kind of ["good","soft","info"] as const) hud.notify("Ignored",kind);
    expect(node(".ic-notices").textContent).toBe("Danger");
    for(const phase of ["prep","break"] as const){
      world.phase=phase; frame();
      expect(css(".ic-hud__money").visibility).toBe("visible");
      expect(node(".ic-hud__wave").hidden).toBe(true);
    }
  } finally {hud.dispose();close();}
});

it("leaves the playfield visible through each status panel, Shop and the corner buttons", () => {
  const { doc, node, css, close } = battleDom();
  const hud = createHud(node(".ic-overlay"), 0);
  try {
    const card = doc.createElement("button");
    card.className = "ic-hud__card";
    node(".ic-hud__cards").append(card);
    for (const selector of [".ic-hud__card", ".ic-hud__left", ".ic-hud__self", ".ic-hud__heart", ".ic-hud__posture",
      ".ic-hud__wave", ".ic-hud__money", ".kit-qs__corner", ".ic-shop-handle", ".ic-life .ic-bar"]) {
      const style = css(selector);
      expect(style.backgroundColor, selector).toBe("rgba(0, 0, 0, 0)");
      expect(style.backgroundImage, selector).toBe("none");
      expect(style.boxShadow || "none", selector).toBe("none");
      expect(style.borderTopStyle || "none", selector).toBe("none");
      expect(style.getPropertyValue("backdrop-filter") || "none", selector).toBe("none");
    }
    expect(css(".kit-qs__corner").width).toBe("44px");
    expect(css(".kit-qs__corner").height).toBe("44px");
    expect(css(".ic-hud__card-detail").background).toContain("var(--surface)");
    expect(css(".ic-overlay").getPropertyValue("--ink")).not.toBe("var(--hud-ivory)");
    for (const id of SKINS) {
      applyTheme(doc, id);
      const token = (name: string) => doc.documentElement.style.getPropertyValue(name);
      // A kit without its own ring must still show all three item slots.
      if (KITS[id].details) {
        expect(token("--hud-ring")).toBe("var(--vong)");
        expect(token("--vong")).toContain("/" + id + "/vong.webp");
      } else {
        expect(token("--vong")).toBe("none");
        expect(token("--hud-ring")).toContain("/moonlight/vong.webp");
      }
      for (const role of ["ivory", "danger", "gold", "ready", "cooling", "jade"]) {
        expect(textContrast(token("--hud-" + role), token("--hud-outline")), id + " " + role).toBeGreaterThanOrEqual(7);
      }
      expect(textContrast(token("--th-keycap-ink"), token("--th-keycap-paper"))).toBeGreaterThanOrEqual(7);
    }
  } finally { hud.dispose(); close(); }
});

it.each(["heart", "survival"])("clips full-width brushes and aligns the low health tip in %s", mode => {
  const { doc, node, css, close } = battleDom();
  const hud = createHud(node(".ic-overlay"), 0);
  const world = hudWorld([beast(0, { boss: true, posture: posture(10, 20) })], {
    header: { mode }, waves: { index: 1, total: 6 }, feel: createFeel(FEEL.goal),
  });
  const info = { local: local({ hp: 200, hpMax: 1000, shield: 150 }), now: 100, dt: .1 } as FrameInfo;
  try {
    hud.frame(world, info);
    expect(node(".ic-wave-title").textContent).toBe("Wave 1 of 6");
    expect(node(".ic-wave-goal").textContent).toBe("Error-free words 0/4");
    expect(css(".ic-hud__wave").minHeight).toBe("72px");
    expect(node(".ic-wave-progress").children).toHaveLength(6);
    expect(node(".ic-hpfire.is-tip").style.getPropertyValue("--v")).toBe("0.200");
    expect(node(".ic-hpfire-wrap").classList.contains("is-burning")).toBe(true);
    const check = (selector: string, value: string, variable = "--v") => {
      const style = css(selector);
      expect(style.width).toBe("100%");
      expect(style.mask).toBe("var(--brush)");
      expect(doc.defaultView!.getComputedStyle(node(selector).parentElement!).getPropertyValue("--brush")).toContain("hud-brush.webp");
      expect(style.clipPath).toBe(`inset(0 calc(100% - var(${variable},0) * 100%) 0 0)`);
      expect(node(selector).style.getPropertyValue(variable)).toBe(value);
    };
    check(".ic-life .ic-bar__fill", "0.200");
    check(".ic-life .ic-bar__over", "0.150", "--s");
    check(".ic-hud__heart > .ic-bar .ic-bar__fill", "0.640");
    check(".ic-hud__self .ic-hud__row:not(.ic-life) .ic-bar__fill", "0.420");
    check(".ic-hud__posture .ic-bar__fill", "0.500");
    world.feel!.progress = 4;
    info.local.hp = 1000;
    info.local.shield = 0;
    hud.frame(world, { ...info, dt: 1 });
    expect(node(".ic-wave-goal").hidden).toBe(true);
    expect(node(".ic-hpfire-wrap").classList.contains("is-burning")).toBe(false);
    check(".ic-life .ic-bar__fill", "1.000");
    check(".ic-life .ic-bar__over", "0.000", "--s");
  } finally { hud.dispose(); close(); }
});
