/** Four-slot picker (skills3-ingame P6): presenter in a real DOM (jsdom), pure helpers, and the skill bar over `skillIn`. */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { admitNewSkills, defaultLoadout, pickSkill, skillSetOf, type LoadoutV1 } from "../../src/app/skill-loadout";
import { BASE_SKILLS, SKILL_REGISTRY, skillById, visibleSkills } from "../../src/content/data/skill-registry";
import { SURVIVAL } from "../../src/content/rules";
import type { PrioritySlot, SkillEntry, SkillId } from "../../src/content/types";
import { slotEntry } from "../../src/sim/words";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { noticeFor } from "../../src/ui/hud";
import { createSkillLoadout, NO_GUARD, PICKER_HINT, SHARED_ENERGY, newSkills, skillLine, pickerColumns, pickerGroups, pickerStep, pickerView } from "../../src/ui/skill-loadout";
import { skillAuraStyle, SlotAura } from "../../src/ui/slot-aura";
import { skillDescription, previewFilm, previewStill } from "../../src/ui/skill-book";
import { skillRange } from "../../src/ui/skill-range";
import { IC_CSS } from "../../src/ui/styles/game-css";
import { makeWorld } from "../sim/combat-fixture";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const open: { close(): void }[] = [];
beforeEach(() => { vi.stubGlobal("Image", class { src = ""; }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); open.splice(0).forEach((win) => win.close()); });

const four = (...ids: SkillId[]): LoadoutV1 => ids.reduce((save, id, index) => pickSkill(save, (index + 2) as PrioritySlot, id), defaultLoadout());

function fixture(start = defaultLoadout(), registry: readonly SkillEntry[] = SKILL_REGISTRY, accept = true) {
  const { window } = new JSDOM("<!doctype html><html><body><main></main></body></html>", { url: "http://localhost/" });
  open.push(window);
  window.HTMLCanvasElement.prototype.getContext = () => null;
  const host = window.document.querySelector("main") as HTMLElement;
  const { world } = makeWorld({ phase: "prep" });
  const log: string[] = [];
  let save = start;
  const ui = createSkillLoadout(host, {
    save: () => save, registry,
    onPick: (slot, id) => { log.push(slot + ":" + id); if (accept) save = pickSkill(save, slot, id, registry); return accept; },
    onOpen: () => log.push("open"), onClose: () => log.push("close"),
  });
  const frame = (): void => ui.frame(world, {} as FrameInfo);
  frame();
  const node = <T extends HTMLElement = HTMLElement>(selector: string): T => host.querySelector<T>(selector)!;
  const slot = (n: number): HTMLButtonElement => node('[data-pick-slot="' + n + '"]');
  const skill = (id: string): HTMLButtonElement => node('[data-pick-skill="' + id + '"]');
  return { window, host, world, ui, log, frame, node, slot, skill, trigger: node<HTMLButtonElement>(".ic-change-skill"), save: () => save };
}

describe("skill picker", () => {
  it("quotes soul prices and actual cooldowns without the shared energy warning", () => {
    const f = fixture();
    Object.assign(f.world, { souls: [] });
    f.frame();
    f.trigger.click();
    expect(f.slot(3).getAttribute("aria-label")).toContain("3 souls");
    for (const [id, price] of [["hoi-kiem-ho-than", 3], ["nhat-tuyen-xuyen-van", 6], ["frost-lance", 9], ["van-kiem", 18]] as const) {
      const button = f.skill(id);
      expect(button.getAttribute("aria-label")).toContain(price + " souls");
      button.dispatchEvent(new f.window.MouseEvent("mouseenter"));
      const details = f.node(".ic-loadout__details").textContent!;
      expect(details).toContain(price + " souls · 1.5 s shared cooldown");
      expect(details.includes("8 s guard cooldown")).toBe(id === "hoi-kiem-ho-than");
      expect(details).not.toMatch(/Uses full energy|No energy cost/);
    }
    const save = four("nguyet-nhan-lien-hoan", "thien-ha-kiem-vu", "frost-lance", "van-kiem");
    expect(pickerView(save, true, SKILL_REGISTRY, true).warnings).toEqual([NO_GUARD]);
    f.ui.dispose();
  });

  it("uses the four visible soul positions everywhere while swapping by the original slot ids", () => {
    const start = defaultLoadout();
    const save = { ...start, unviewed: start.slots.map(s => s.id).reverse() };
    expect(newSkills(save, false).map(s => s.slot)).toEqual([5,4,3]);
    expect(newSkills(save, true).map(s => s.slot)).toEqual([4,3,2]);
    const f = fixture();
    Object.assign(f.world, { souls: [] });
    f.frame();
    f.trigger.click();
    for (const [i, entry] of start.slots.entries()) {
      expect(f.slot(i+2).getAttribute("aria-label")).toContain("Slot " + (i+1));
      expect(f.slot(i+2).querySelector(".ic-loadout__no")!.textContent).toBe("Slot " + (i+1));
      expect(f.skill(entry.id).textContent).toContain("In slot " + (i+1));
    }
    f.slot(2).click();
    expect(f.node(".ic-loadout__hint").textContent).toContain("slot 1.");
    f.skill("van-kiem").click();
    expect(f.log).toContain("2:van-kiem");
    expect(f.node(".ic-loadout__hint").textContent).toBe("Swapped. Myriad Swords is in slot 1. Crescent Barrage is in slot 4.");
    f.ui.dispose();
  });
  it("shows the four slots with their skills and every other skill in the list, never Radiant Step", () => {
    const f = fixture();
    expect(f.ui.isOpen).toBe(false);
    expect(f.trigger.textContent).toContain("Change skill");
    expect(f.host.querySelectorAll(".ic-loadout__skill img[src], .ic-loadout__filter img[src]")).toHaveLength(0);
    f.trigger.click();
    expect(f.ui.isOpen).toBe(true);
    expect(f.trigger.getAttribute("aria-expanded")).toBe("true");
    expect(f.host.querySelector(".ic-change-skill img, .ic-loadout__filter img")).toBeNull();
    expect(f.node("[data-element=fire]").textContent).toBe("Fire");
    expect([...f.host.querySelectorAll(".ic-loadout__slot")].map((node) => [...node.querySelectorAll(".ic-loadout__no, strong, small")].map((part) => part.textContent))).toEqual([
      ["Slot 2", "Crescent Barrage", "Cooldown 11 s"], ["Slot 3", skillById("hoi-kiem-ho-than").def.name, "Cooldown 15 s"],
      ["Slot 4", "Frost Lance", "Cooldown 12 s"], ["Slot 5", "Myriad Swords", "Uses full energy"],
    ]);
    const listed = [...f.host.querySelectorAll<HTMLElement>(".ic-loadout__skill")];
    expect(listed.map((node) => node.dataset.pickSkill)).toEqual(pickerGroups().flatMap(group => group.entries.map(entry => entry.id)));
    expect(listed).toHaveLength(31);
    expect(f.skill("hoi-kiem-ho-than").textContent).toContain("In slot 3");
    expect(f.skill("lac-kiem-tran").querySelector(".ic-loadout__where")!.textContent).toBe("");
    expect(f.node(".ic-loadout__title").textContent).toBe("Skills");
    expect(f.node(".pi-fixed").textContent).toContain("Sword Command");
    expect(f.node(".ic-loadout__grid").getAttribute("aria-label")).toBe("All skills");
    expect(f.node(".ic-loadout__hint").textContent).toBe(PICKER_HINT);
    expect(f.node(".ic-loadout").textContent).not.toMatch(/[À-ỹ]/);
    for (const image of f.host.querySelectorAll("img")) expect(readFileSync(new URL("../../public" + image.getAttribute("src"), import.meta.url)).length).toBeGreaterThan(0);
    f.ui.dispose();
    expect(f.host.children).toHaveLength(0);
  });
  it("badges all six, puts only Ember in the energy slot and lets the player swap it", () => {
    const save = admitNewSkills({ ...defaultLoadout(), seen: SKILL_REGISTRY.filter(s => s.addedOn < "2026-12-24").map(s => s.id) }, SKILL_REGISTRY.filter(s => s.addedOn <= "2026-12-24"));
    const f = fixture(save);
    f.trigger.click();
    expect(f.slot(5).textContent).toContain("Ember Dragon");
    for (const id of ["hoa-long", "loi-long", "thuy-long", "doc-long", "tho-long", "phi-kinh"]) {
      expect(f.skill(id).querySelector<HTMLElement>(".ic-loadout__new")!.hidden).toBe(false);
      f.slot(5).click(); f.skill(id).click(); f.frame();
      expect(skillSetOf(f.save())[3]).toBe(id);
    }
    f.ui.dispose();
  });

  it("takes two slots one after the other without closing", () => {
    const f = fixture();
    f.trigger.click();
    f.slot(2).click(); f.skill("lac-kiem-tran").click();
    expect(f.node(".ic-loadout__hint").textContent).toBe("Swordfall Formation replaced Crescent Barrage in slot 2. Crescent Barrage stays in the list.");
    f.slot(5).click(); f.skill("thien-ha-kiem-vu").click(); f.frame();
    expect(f.log).toEqual(["open", "2:lac-kiem-tran", "5:thien-ha-kiem-vu"]);
    expect(skillSetOf(f.save())).toEqual(["lac-kiem-tran", "hoi-kiem-ho-than", "frost-lance", "thien-ha-kiem-vu"]);
    expect(f.ui.isOpen).toBe(true);
    expect(f.slot(2).querySelector("strong")!.textContent).toBe(skillById("lac-kiem-tran").def.name);
    expect(f.slot(5).querySelector("strong")!.textContent).toBe(skillById("thien-ha-kiem-vu").def.name);
    expect(f.skill("van-kiem").querySelector(".ic-loadout__where")!.textContent).toBe("");
  });

  it("changes places when the skill sits in another slot", () => {
    const f = fixture();
    f.trigger.click(); f.slot(2).click(); f.skill("van-kiem").click();
    expect(skillSetOf(f.save())).toEqual(["van-kiem", "hoi-kiem-ho-than", "frost-lance", "nguyet-nhan-lien-hoan"]);
    expect(f.skill("nguyet-nhan-lien-hoan").textContent).toContain("In slot 5");
    expect(f.node(".ic-loadout__hint").textContent).toBe("Swapped. Myriad Swords is in slot 2. Crescent Barrage is in slot 5.");
  });

  it("asks for a slot first, and a skill in use then points at its own", () => {
    const f = fixture();
    f.trigger.click(); f.skill("lac-kiem-tran").click();
    expect(f.log).toEqual(["open"]);
    expect(f.node(".ic-loadout__hint").classList.contains("is-asking")).toBe(true);
    f.skill("frost-lance").click();
    expect(f.slot(4).getAttribute("aria-pressed")).toBe("true");
    expect(f.log).toEqual(["open"]);
  });

  it("keeps the old choice on screen and says so when the sim refuses", () => {
    const f = fixture(defaultLoadout(), SKILL_REGISTRY, false);
    f.trigger.click(); f.slot(2).click(); f.skill("lac-kiem-tran").click();
    expect(f.slot(2).querySelector("strong")!.textContent).toBe("Crescent Barrage");
    expect(f.node(".ic-loadout__hint").textContent).toMatch(/did not change/);
  });

  it("works from the keyboard: arrows, Enter, Space, Esc", () => {
    const f = fixture();
    const active = (): HTMLElement => f.window.document.activeElement;
    f.trigger.focus(); f.trigger.click();
    expect(active()).toBe(f.slot(2));
    f.ui.handleAction("arrow-right");
    expect(active()).toBe(f.slot(3));
    f.ui.handleAction("enter");
    // The list next, on the first skill that sits in no slot.
    expect(active()).toBe(f.skill("ngu-kiem-giang"));
    f.ui.handleAction("arrow-right");
    expect(active()).toBe(f.skill("phi-kiem-tran"));
    f.ui.handleAction("ultimate");
    expect(f.log).toEqual(["open", "3:phi-kiem-tran"]);
    expect(active()).toBe(f.slot(3));
    for (const action of ["item-1", "item-2", "item-3", "shop", "backspace"] as const) expect(f.ui.handleAction(action)).toBe(true);
    expect(f.ui.isOpen).toBe(true);
    f.ui.handleAction("escape");
    expect(f.ui.isOpen).toBe(false);
    expect(active()).toBe(f.trigger);
    expect(f.log.at(-1)).toBe("close");
    expect(f.ui.handleAction("enter")).toBe(false);
    // Opened with the mouse, the button keeps no focus: the next Enter is the match's.
    f.trigger.dispatchEvent(new f.window.MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(f.ui.isOpen).toBe(true);
    f.ui.handleAction("escape");
    expect(active()).toBe(f.window.document.body);
  });

  it("leaves Enter to the match when a mouse closes a keyboard-opened picker", () => {
    const f = fixture();
    f.trigger.focus();
    f.trigger.click();
    f.node(".ic-loadout__done").dispatchEvent(new f.window.MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(f.ui.isOpen).toBe(false);
    expect(f.window.document.activeElement).toBe(f.window.document.body);
    expect(f.ui.handleAction("enter")).toBe(false);
  });

  it("closes on a click outside, on Done and when prep ends; picks nothing after prep", () => {
    const f = fixture();
    f.trigger.click(); f.window.document.body.click();
    expect(f.ui.isOpen).toBe(false);
    f.trigger.click(); f.node(".ic-loadout__done").click();
    expect(f.ui.isOpen).toBe(false);
    f.trigger.click(); f.slot(2).click();
    f.world.phase = "warning"; f.frame();
    expect(f.ui.isOpen).toBe(false);
    expect(f.trigger.hidden).toBe(true);
    f.skill("lac-kiem-tran").click();
    expect(f.log).toEqual(["open", "close", "open", "close", "open", "close"]);
  });

  it("warns about a missing guard and two energy skills", () => {
    const f = fixture(four("nguyet-nhan-lien-hoan", "thien-ha-kiem-vu", "frost-lance", "van-kiem"));
    f.trigger.click();
    expect(f.node(".ic-loadout__warning").textContent).toBe(NO_GUARD + " " + SHARED_ENERGY);
    f.slot(3).click(); f.skill("hoi-kiem-ho-than").click();
    expect(f.node(".ic-loadout__warning").textContent).toBe("");
  });

  it("shows a ninth skill that entered by itself as New, from one registry row", () => {
    const ninth = { ...skillById("frost-lance"), id: "skill-9" as SkillId, addedOn: "2027-01-05", def: { ...skillById("frost-lance").def, name: "Ninth Sky" } };
    const registry = [...SKILL_REGISTRY.filter((entry) => entry.addedOn <= "2026-12-22"), ninth];
    const save = admitNewSkills(defaultLoadout(), registry);
    expect(newSkills(save, false, registry).map(skillLine)).toEqual(["New skill: Ninth Sky, now in slot 2"]);
    const g = fixture(save, registry);
    expect(g.trigger.querySelector<HTMLElement>(".ic-loadout__new")!.hidden).toBe(false);
    g.trigger.click();
    expect(g.node(".ic-loadout__hint").textContent).toBe("New skill: Ninth Sky, now in slot 2. " + PICKER_HINT);
    expect(g.slot(2).querySelector<HTMLElement>(".ic-loadout__new")!.hidden).toBe(false);
    expect(g.slot(3).querySelector<HTMLElement>(".ic-loadout__new")!.hidden).toBe(true);
    // The skill it pushed out is still in the list and can go back.
    g.slot(2).click(); g.skill("nguyet-nhan-lien-hoan").click();
    expect(skillSetOf(g.save())[0]).toBe("nguyet-nhan-lien-hoan");
  });

  it("badges every new skill, even the two already displaced from the four slots", () => {
    const f = fixture(admitNewSkills(defaultLoadout()));
    f.trigger.click();
    expect(f.host.querySelectorAll(".ic-loadout__slot .ic-loadout__new:not([hidden])")).toHaveLength(3); // the last guard keeps its slot
    expect(f.host.querySelectorAll(".ic-loadout__skill .ic-loadout__new:not([hidden])")).toHaveLength(24);
    expect(f.skill("ngu-kiem-giang").dataset.slot).toBeUndefined();
  });

  it("cycles initials within the filter and previews the precise replacement or swap", () => {
    const f = fixture();
    const active = () => f.window.document.activeElement;
    const action = () => f.node(".ic-loadout__action").textContent;
    expect(f.ui.handleLetter("s")).toBe(false);
    f.trigger.click();
    expect(f.host.querySelector('[data-element="thunder"]') === null).toBe(false);
    f.slot(2).click();
    expect(action()).toBe("Replace Crescent Barrage in slot 2");
    f.ui.handleLetter("s");
    expect(active()).toBe(f.skill("phi-kiem-tran"));
    f.ui.handleLetter("S");
    expect(active()).toBe(f.skill("nhat-tuyen-khai-son"));
    const water = f.node<HTMLButtonElement>('[data-element="water"]');
    water.focus(); water.click();
    expect(f.node(".ic-loadout__total").textContent).toBe("4 skills");
    expect(f.skill("phi-kiem-tran").hidden).toBe(true);
    f.ui.handleAction("arrow-down");
    expect(active()).toBe(f.skill("frost-lance"));
    f.ui.handleLetter("m"); // no water skill begins with M: the focus stays
    expect(active()).toBe(f.skill("frost-lance"));
    expect(action()).toBe("Swap slot 4 with Crescent Barrage in slot 2");
    f.ui.handleAction("enter");
    expect(skillSetOf(f.save()).slice(0,3)).toEqual(["frost-lance","hoi-kiem-ho-than","nguyet-nhan-lien-hoan"]);
    f.ui.close(); f.trigger.click();
    expect(f.node(".ic-loadout__total").textContent).toBe("31 skills");
  });

  it("filters unviewed skills without changing the current four", () => {
    const f = fixture({ ...defaultLoadout(), unviewed: ["thien-thach", "kiem-khong"] });
    expect(f.trigger.querySelector<HTMLElement>(".ic-loadout__new")!.hidden).toBe(false);
    f.trigger.click();
    const recent = f.node<HTMLButtonElement>("[data-element=new]");
    recent.focus(); recent.click();
    expect(f.node(".ic-loadout__total").textContent).toBe("2 skills");
    f.ui.handleAction("arrow-down");
    expect(f.window.document.activeElement).toBe(f.skill("kiem-khong"));
    f.ui.handleLetter("m");
    expect(f.window.document.activeElement).toBe(f.skill("thien-thach"));
    expect(skillSetOf(f.save())).toEqual(skillSetOf(defaultLoadout()));
    f.ui.dispose();
  });

  it("plays only the selected clip, cancels transient visits and releases it on close", async () => {
    const f = fixture();
    const proto = f.window.HTMLMediaElement.prototype;
    const play = vi.spyOn(proto, "play").mockResolvedValue(undefined);
    const pause = vi.spyOn(proto, "pause").mockImplementation(() => {});
    const load = vi.spyOn(proto, "load").mockImplementation(() => {});
    const video = () => f.host.querySelector("video");
    vi.useFakeTimers();
    const settle = () => vi.advanceTimersByTimeAsync(140);
    f.trigger.click();
    f.skill("kiem-khong").focus();
    f.skill("thien-ha-kiem-vu").focus();
    await settle();
    expect(play).not.toHaveBeenCalled();
    expect(previewFilm("thien-ha-kiem-vu")).toBeUndefined();
    const filmed = visibleSkills().map(s => s.id).filter(id => id !== "thien-ha-kiem-vu" && id !== "hoa-tu-quyet");
    for (const id of filmed) {
      f.skill(id).focus();
      await settle();
      const v = video()!;
      expect(v.getAttribute("src")).toBe(previewFilm(id));
      const bytes = readFileSync(new URL("../../public" + previewFilm(id), import.meta.url)).length;
      expect(bytes).toBeGreaterThan(0);
      expect(bytes).toBeLessThan(id === "thien-thach" ? 404_000 : 400_000);
      expect(f.node(".ic-loadout__still").getAttribute("src")).toBe(previewStill(id));
      expect(f.node(".ic-loadout__still").hidden).toBe(false);
      expect(v.muted && v.loop && v.playsInline && v.hidden).toBe(true);
      v.dispatchEvent(new f.window.Event("playing"));
      expect(v.hidden).toBe(false);
    }
    f.ui.close();
    expect(pause).toHaveBeenCalledTimes(filmed.length);
    expect(load).toHaveBeenCalledTimes(filmed.length);
    expect(video()).toBeNull();
    f.window.document.documentElement.dataset.motion = "reduce";
    f.trigger.click(); f.skill("kiem-thuy").focus();
    await settle();
    expect(video()).toBeNull();
    expect(f.node(".ic-loadout__still").hidden).toBe(false);
    expect(play).toHaveBeenCalledTimes(filmed.length);
    f.ui.dispose();
  });

  it("uses distinct icons, approved stills and an icon fallback", () => {
    const f = fixture(admitNewSkills(defaultLoadout()));
    f.trigger.click();
    expect(new Set(visibleSkills().map(entry => entry.icon)).size).toBe(31);
    for (const entry of visibleSkills()) {
      f.skill(entry.id).focus();
      const still = f.node<HTMLImageElement>(".ic-loadout__still");
      const src = previewStill(entry.id);
      expect(still.hidden).toBe(!src);
      expect(f.node(".ic-loadout__details .ic-loadout__new").hidden).toBe(!f.save().unviewed.includes(entry.id));
      if (src) expect(readFileSync(new URL("../../public" + src, import.meta.url)).length).toBeGreaterThan(0);
      expect(f.node<HTMLImageElement>(".ic-loadout__summary img").src).toContain(entry.icon);
    }
  });

  it("lists twelve skills, all reachable by the arrows", () => {
    const registry = [...visibleSkills().slice(0, 7), ...["a", "b", "c", "d", "e"].map((name) => ({ ...skillById("frost-lance"), id: ("fake-" + name) as SkillId }))];
    const f = fixture(defaultLoadout(), registry);
    f.trigger.click();
    expect(f.host.querySelectorAll(".ic-loadout__skill")).toHaveLength(12);
    for (let i = 0; i < 20; i += 1) f.ui.handleAction("arrow-right");
    expect(f.window.document.activeElement).toBe(f.skill("thien-ha-kiem-vu"));
    f.slot(2).click(); f.skill("fake-e").click();
    expect(skillSetOf(f.save())[0]).toBe("fake-e");
    // The list scrolls inside a panel that never outgrows the screen.
    expect(IC_CSS).toMatch(/\.ic-loadout__grid \{[^}]*overflow:hidden auto/);
  });
});

describe("picker helpers", () => {
  it("uses the survival cooldown in survival", () => {
    const cost = (survival: boolean) => pickerView(defaultLoadout(), survival).slots[1]!.cost;
    expect(cost(false)).toBe("Cooldown 15 s");
    expect(cost(true)).toBe("Cooldown " + SURVIVAL.ward.cooldownMs / 1000 + " s");
  });

  it("groups the visible registry by role and traverses its exact display order", () => {
    const f = fixture();
    f.trigger.click();
    const groups = pickerGroups();
    expect(groups.map(g => [g.role, g.entries.length])).toEqual([["attack", 9], ["guard", 1], ["energy", 21]]);
    expect([...f.host.querySelectorAll(".ic-loadout__group h3")].map(h => h.textContent)).toEqual(["Attack", "Guard", "Energy"]);
    const order = ["attack", "guard", "energy"].flatMap(role => visibleSkills().filter(entry => entry.role === role).sort((a,b) => b.addedOn.localeCompare(a.addedOn)));
    f.ui.handleAction("arrow-down");
    for (const entry of order) {
      expect(f.window.document.activeElement).toBe(f.skill(entry.id));
      const details = f.node(".ic-loadout__details");
      expect(details.querySelector("h3")!.textContent).toBe(entry.def.name);
      expect(details.querySelector("p")!.textContent).toBe(skillDescription(entry));
      expect(details.textContent).toContain(skillRange(entry.def.effect, f.world));
      if (entry.role === "energy") expect(details.textContent).toContain("Uses full energy");
      f.ui.handleAction("arrow-right");
    }
    for (const entry of order.reverse()) {
      expect(f.window.document.activeElement).toBe(f.skill(entry.id));
      f.ui.handleAction("arrow-left");
    }
    f.skill("phan-than").dispatchEvent(new f.window.MouseEvent("mouseenter"));
    expect(f.node(".ic-loadout__details h3").textContent).toBe("Mirror Selves");
    expect(f.log).toEqual(["open"]);
  });

  it("steps over incomplete rows without crossing two group boundaries", () => {
    const counts = [9, 1, 3];
    expect(pickerColumns(1200, .8)).toBe(3);
    expect(pickerColumns(1200, .8, 1.5)).toBe(2);
    expect(pickerStep(-1, "arrow-down", counts, 3)).toBe(0);
    expect(pickerStep(0, "arrow-left", counts, 3)).toBe(0);
    expect(pickerStep(2, "arrow-down", counts, 3)).toBe(6);
    expect(pickerStep(6, "arrow-up", counts, 3)).toBe(2);
    expect(pickerStep(11, "arrow-down", counts, 2)).toBe(12);
    for (const cols of [1, 2, 3, 4]) {
      expect(pickerStep(12, "arrow-down", counts, cols)).toBe(13);
      expect(pickerStep(13, "arrow-down", counts, cols)).toBe(14);
      expect(pickerStep(14, "arrow-up", counts, cols)).toBe(13);
      expect(pickerStep(16, "arrow-down", counts, cols)).toBe(16);
      expect(pickerStep(16, "arrow-right", counts, cols)).toBe(16);
    }
    expect(pickerStep(16, "arrow-up", counts, 3)).toBe(13);
    expect(pickerStep(16, "arrow-up", counts, 2)).toBe(14);
  });

  it("reports the hit dimensions of every effect, including legacy and basic skills", () => {
    const ranges = Object.fromEntries([...BASE_SKILLS, ...SKILL_REGISTRY].map(entry => [entry.shortName, skillRange(entry.def.effect)]));
    expect(ranges).toMatchObject({
      "Flying Sword": "10 m range", "Sword Command": "20 m long, 2.5 m wide", "Radiant Step": "5 m dash",
      Cloudpiercer: "14 m long, 1.2 m wide", Swordfall: "9 m radius", "Celestial Sword Rain": "11 m radius",
      Crescents: "41.6 m wide sweep", "Sword Ward": "Around you", "Frost Lance": "16 m radius",
      "Myriad Swords": "11 m radius", Bladefall: "11 m radius", Skycleaver: "14.5 m long",
      "Mirror Selves": "Beside you · 50% damage each", "Buddha Palm": "26 m radius · Wave to 32 m",
    });
  });
});

describe("skill bar reads the skills, not the slot numbers", () => {
  it("shows the palm in a reassigned energy slot and in the skill book", () => {
    const { world } = makeWorld({ skills: ["nhu-lai", "hoi-kiem-ho-than", "frost-lance", "van-kiem"] });
    const cell = banQuyetView(world, 0).slots[1]!;
    expect(cell.label).toBe("Buddha Palm");
    expect(skillAuraStyle(cell.skill!).tier).toBe("legendary");
    expect(skillAuraStyle(cell.skill!).icon).toMatch(/crystal\/nhu-lai\.webp$/);
    expect(previewFilm("nhu-lai")).toMatch(/previews\/buddha-palm\.webm$/);
    expect(previewStill("nhu-lai")).toMatch(/stills\/buddha-palm\.webp$/);
  });

  it("names the four equipped skills and gives them their registry icon", () => {
    const { world } = makeWorld({ skills: ["thien-ha-kiem-vu", "nhat-tuyen-xuyen-van", "hoi-kiem-ho-than", "van-kiem"] });
    const cells = banQuyetView(world, 0).slots;
    expect(cells.map((cell) => cell.label)).toEqual(["Sword Command", "Celestial Sword Rain", "Cloudpiercer", "Sword Ward", "Myriad Swords"]);
    expect(cells.map((cell) => skillAuraStyle(cell.skill!).tier)).toEqual(["common", "legendary", "rare", "rare", "legendary"]);
    expect(cells.map((cell) => skillAuraStyle(cell.skill!).shape)).toEqual(["round", "square", "round", "round", "square"]);
    for (const entry of SKILL_REGISTRY) expect(skillAuraStyle(entry).icon.endsWith("/" + entry.icon)).toBe(true);
  });

  it("lights only the energy slot whose word was finished; the other says the bar is full", () => {
    const { world } = makeWorld({ skills: ["thien-ha-kiem-vu", "hoi-kiem-ho-than", "frost-lance", "van-kiem"] });
    world.words.awake[0] = true;
    world.seats[0]!.chanNguyenPm = 100_000;
    for (const slot of [2, 5] as const) { const entry = slotEntry(world, 0, slot)!; entry.state = "cooldown"; entry.until = -1; entry.next = -1; entry.kitSlot = -1; }
    expect(banQuyetView(world, 0).slots[1]!.note).toBe("Energy full");
    world.casts.prepared[0] = { slot: 2, wordId: "w" } as never;
    const cells = banQuyetView(world, 0).slots;
    expect(cells[1]!.state).toBe("ultimate-ready");
    expect(cells[1]!.note).toContain("Ultimate ready");
    expect(cells[4]!.state).not.toBe("ultimate-ready");
    expect(cells[4]!.note).toBe("Energy 100/100");
  });

  it("runs the Sword Ward ring over 8 s in survival, wherever it sits", () => {
    for (const mode of ["heart", "survival"] as const) {
      const { world } = makeWorld({ skills: ["hoi-kiem-ho-than", "nhat-tuyen-xuyen-van", "frost-lance", "van-kiem"], mode });
      const entry = slotEntry(world, 0, 2)!;
      const total = (mode === "survival" ? 8 : 15) * 60;
      entry.state = "cooldown"; entry.kitSlot = -1; entry.until = world.tick + total / 2;
      expect(banQuyetView(world, 0).slots[1]!.note).toBe(mode === "survival" ? "Cooldown 4 s" : "Cooldown 8 s");
      expect(banQuyetView(world, 0).slots[1]!.cool, mode).toBeCloseTo(0.5, 6);
    }
  });

  it("changes frame, tier and icon when another kind of skill takes the slot", () => {
    const { window } = new JSDOM("<body></body>");
    open.push(window);
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
    window.HTMLCanvasElement.prototype.getContext = () => ctx;
    const aura = new SlotAura(window.document);
    const canvas = aura.add(5, "van-kiem");
    expect(canvas.dataset).toMatchObject({ shape: "square", tier: "legendary" });
    aura.update(5, "frost-lance", false, false);
    expect(canvas.dataset).toMatchObject({ shape: "round", tier: "rare" });
    expect(canvas.dataset.icon).toContain(skillById("frost-lance").icon);
    aura.dispose();
  });

  it("explains the new refusals", () => {
    const text = (command: "loadout" | "ultimate", reason: string) => noticeFor({ type: "rejected", tick: 1, command, reason }, 0)?.text;
    expect(text("loadout", "skills")).toBe("Pick four different skills");
    expect(text("ultimate", "busy")).toBe("That skill is active");
  });
});
