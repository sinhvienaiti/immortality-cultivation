import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("../../src/sim/skills", () => ({ resolveCast: vi.fn(() => true) }));
import { defaultValue, loadKey, migrate, saveKey, type SettingsV1 } from "../../src/app/storage";
import { createInputRouter } from "../../src/app/input-router";
import { MENU_ITEMS, MenuModel, type MenuSettings } from "../../src/ui/menu";
import { TypingFxSprites, TYPING_FX } from "../../src/ui/typing-fx-sprites";
import { WordFx } from "../../src/ui/word-fx";
import { IC_CSS } from "../../src/ui/styles/game-css";
import { WORD_FX_CSS } from "../../src/ui/styles/word-fx-css";
import { ACCESS } from "../../src/content/rules";
import type { FrameInfo } from "../../src/app/contracts";
import { createBanQuyet } from "../../src/ui/ban-quyet";
import { stepWords, slotEntry, typeKey } from "../../src/sim/words";
import { key, makeWorld } from "../typing/world-fixture";
import { TestDocument } from "./word-fx-dom";

describe("593 typing settings", () => {
  it("adds English menu choices and cycles Full / Soft / Off and Key sounds both ways", () => {
    let settings: MenuSettings = { ...defaultValue("settings") };
    const model = new MenuModel({ settings: () => settings, onSettings: patch => { settings = { ...settings, ...patch }; } });
    expect(MENU_ITEMS.find(item => item.id === "typingFx")?.label).toBe("Typing effects");
    expect(MENU_ITEMS.find(item => item.id === "keySounds")?.label).toBe("Key sounds");
    model.open(); model.cursor = MENU_ITEMS.findIndex(item => item.id === "typingFx");
    expect(model.valueOf("typingFx")).toBe("Full");
    model.handleAction("enter", 0); expect(settings.typingFx).toBe("soft");
    expect(model.valueOf("typingFx")).toBe("Soft");
    model.handleAction("arrow-right", 0); expect(settings.typingFx).toBe("off");
    model.handleAction("arrow-left", 0); expect(settings.typingFx).toBe("soft");
    model.handleAction("arrow-left", 0); expect(settings.typingFx).toBe("full");
    model.cursor = MENU_ITEMS.findIndex(item => item.id === "keySounds");
    model.handleAction("enter", 0); expect(settings.keySounds).toBe(false);
    expect(model.valueOf("keySounds")).toBe("Off");
    model.handleAction("arrow-left", 0); expect(settings.keySounds).toBe(true);
    expect(model.isOpen).toBe(true);
  });

  it("defaults old v1 saves without losing motion, scale, keymap or pacing, and rejects malformed new values", () => {
    const old = { v: 1, motion: "full", textScale: 150, keymap: { shop: "Backslash" }, pacing: false, quality: "high" };
    expect(migrate("settings", JSON.stringify(old))).toEqual({ ...defaultValue("settings"), ...old, typingFx: "full", wordStyle: "classic", letterEffect: "fly-up", letterTattoo: "none", keySounds: true });
    expect(migrate("settings", JSON.stringify({ ...old, typingFx: "invalid", keySounds: "false" }))).toEqual({ ...defaultValue("settings"), ...old, typingFx: "full", wordStyle: "classic", letterEffect: "fly-up", letterTattoo: "none", keySounds: true });
  });

  it.each(["full", "soft", "off"] as const)("saves and reloads %s and explicit false without losing old choices", typingFx => {
    const data = new Map<string, string>();
    const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); return true; } };
    const value: SettingsV1 = { ...defaultValue("settings"), typingFx, keySounds: false, motion: "reduce", textScale: 125 };
    expect(saveKey("settings", value, 0, store)).toBe(true);
    expect(loadKey("settings", store)).toEqual({ from: "key", value });
  });

  it("halves active halo/ray/echo capacity, halves the emitted rays over a cadence, and Off keeps only letter colour", () => {
    const full = new TypingFxSprites(), soft = new TypingFxSprites(), off = new TypingFxSprites();
    soft.setEffects("soft"); off.setEffects("off");
    let fullRays = 0, softRays = 0;
    for (const now of [0, 200, 400, 600]) {
      full.correct(0, now); soft.correct(0, now); off.correct(0, now);
      fullRays += full.rays.filter(ray => ray.at === now).length;
      softRays += soft.rays.filter(ray => ray.at === now).length;
    }
    expect(softRays * 2).toBe(fullRays);
    for (let i = 0; i < 8; i++) { full.correct(i, 700 + i * 10); soft.correct(i, 700 + i * 10); }
    expect(soft.halos.filter((_, i) => soft.halo(i, 795, false).opacity > 0)).toHaveLength(TYPING_FX.halos / 2);
    expect(soft.rays.filter((_, i) => soft.ray(i, 795, false).opacity > 0).length).toBeLessThanOrEqual(TYPING_FX.rays / 2);
    for (let i = 0; i < 8; i++) { full.wrong(0, "x", 800 + i); soft.wrong(0, "x", 800 + i); }
    expect(full.echoes.filter((_, i) => full.echo(i, 820, false).opacity > 0)).toHaveLength(TYPING_FX.echoes);
    expect(soft.echoes.filter((_, i) => soft.echo(i, 820, false).opacity > 0)).toHaveLength(TYPING_FX.echoes / 2);
    off.wrong(0, "x", 800); off.wrong(0, "y", 810);
    expect(off.halos.every((_, i) => off.halo(i, 820, false).opacity === 0)).toBe(true);
    expect(off.rays.every((_, i) => off.ray(i, 820, false).opacity === 0)).toBe(true);
    expect(off.echoes.every((_, i) => off.echo(i, 820, false).opacity === 0)).toBe(true);
    expect(off.error(820, false).opacity).toBe(0); expect(off.mark(820, false).opacity).toBe(0);
    const fx = new WordFx(); fx.setEffects("off"); fx.show("river", "1", 1, true, false, 0); fx.correct(1, 0); fx.wrong(0, 1, "x");
    expect(fx.letter(0, 28, false)).toEqual({ opacity: 1, transform: "scale(1)" });
    expect(fx.letterColor(0, 28)).not.toBe(fx.letterColor(2, 28));
    expect(fx.letterColor(1, 28)).not.toBe(fx.letterColor(2, 28));
  });

  it("drops letters, Backspace and commands in the real router while the menu is open and restores input after Esc", () => {
    const listeners = new Map<string, (event: unknown) => void>();
    const win = { performance: { now: () => 0 }, addEventListener: (name: string, listener: (event: unknown) => void) => listeners.set(name, listener), removeEventListener: vi.fn() };
    const model = new MenuModel();
    const panel = { get isOpen() { return model.isOpen; }, handleLetter: () => false, handleAction: (action: Parameters<MenuModel["handleAction"]>[0]) => model.handleAction(action, 0) };
    const command = vi.fn();
    const router = createInputRouter(win as unknown as Window, { command, local: vi.fn() }, { seat: 0, origin: () => ({ x: 0, z: 0 }), banQuyetLive: () => true, panel: () => panel });
    const key = (code: string, text: string) => listeners.get("keydown")!({ code, key: text, preventDefault() {}, timeStamp: 0 });
    model.open(); key("KeyR", "r"); key("Backspace", "Backspace"); key("Digit1", "1"); key("Space", " "); key("F1", "F1"); key("F2", "F2");
    expect(command).not.toHaveBeenCalled(); expect(model.isOpen).toBe(true);
    key("Escape", "Escape"); expect(model.isOpen).toBe(false);
    key("KeyR", "r"); expect(command).toHaveBeenCalledOnce();
    expect(command.mock.calls[0]![0]).toMatchObject({ type: "key", letter: 17 });
    router.dispose();
  });

  it("applies changes to the live presenter, removes idle layers in Off, and reuses its DOM across every choice", () => {
    const { world } = makeWorld({ phase: "wave", seed: 26 });
    const doc = new TestDocument(), host = doc.createElement("main");
    let mode: SettingsV1["typingFx"] = "full";
    const presenter = createBanQuyet(host as unknown as HTMLElement, 0, { typingFx: () => mode });
    const frame = (now: number) => { presenter.onEvents(world.events.drain(), world); presenter.frame(world, { now } as FrameInfo); };
    const active = (kind: string) => host.all(node => node.classList.contains("ic-typing-fx--" + kind) && Number(node.style.getPropertyValue("opacity")) > 0);
    const press = (now: number) => { const entry = slotEntry(world, 0, 1)!; typeKey(world, key(world, entry.text[entry.typed]!)); frame(now); frame(now + 28); };
    stepWords(world); frame(0); frame(300);
    const nodes = doc.created;
    press(400); expect(active("halo")).toHaveLength(1); expect(active("ray")).toHaveLength(2);
    press(450); expect(active("halo")).toHaveLength(2);
    mode = "soft"; frame(480); press(500);
    expect(active("halo")).toHaveLength(1); expect(active("ray").length).toBeLessThanOrEqual(2);
    mode = "off"; frame(540); frame(720);
    expect(active("halo")).toHaveLength(0); expect(active("ray")).toHaveLength(0);
    expect(host.all(node => node.classList.contains("ic-typing-idle") && ["cursor", "hint", "sweep"].some(kind => node.classList.contains("ic-typing-idle--" + kind)))
      .every(node => node.style.getPropertyValue("opacity") === "0")).toBe(true);
    const word = host.find(node => node.dataset.wordKey === "slot-1")!.find(node => node.classList.contains("ic-bq__word"))!;
    expect(word.children.every(node => node.style.getPropertyValue("transform") === "scale(1)")).toBe(true);
    expect(word.children[0]!.style.getPropertyValue("color")).toBe("#E3BC66");
    mode = "full"; frame(800); press(1000); expect(active("halo")).toHaveLength(1);
    expect(doc.created).toBe(nodes);
    presenter.dispose();
  });

  it("defines all seven colour tokens once, removes hardcoded typing hex and preserves font/size accessibility", () => {
    for (const token of ["paper-ivory", "gold-imperial", "gold-radiance", "jade-celadon", "cinnabar", "amber-hint", "lacquer"]) expect(IC_CSS).toContain(`--${token}:`);
    for (const file of ["src/ui/ban-quyet.ts", "src/ui/styles/word-fx-css.ts", "src/ui/word-flight.ts"]) expect(readFileSync(file, "utf8"), file).not.toMatch(/#[\da-fA-F]{3,8}\b/);
    const source = readFileSync("src/ui/ban-quyet.ts", "utf8");
    expect(source).toContain('"Be Vietnam Pro"');
    expect(WORD_FX_CSS).toContain("font-variant-ligatures: none");
    expect(WORD_FX_CSS).toContain('font-feature-settings: "liga" 0, "clig" 0');
    expect(source).toMatch(/Math\.max\(28,/);
    expect(source).toMatch(/\.ic-bq__note[^}]+font-size: max\(12px,/);
    expect(ACCESS.textScales).toEqual([100, 125, 150]);
  });
});
