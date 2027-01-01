import { beforeEach, expect, it, vi } from "vitest";
vi.mock("../../src/sim/skills", () => ({ resolveCast: vi.fn(() => true) }));
vi.mock("../../src/sim/chan-nguyen", () => ({ addChanNguyen: vi.fn() }));
vi.mock("../../src/sim/posture", () => ({ postureHit: vi.fn() }));
import { existsSync } from "node:fs";
import { resolveCast } from "../../src/sim/skills";
import type { FrameInfo } from "../../src/app/contracts";
import { LETTER_EFFECTS, LEGACY_LIVING_TEXTS, LIVELY, LIVING_TEXTS, type LetterEffectSetting, type LivingTextSetting, type TypingFxSetting } from "../../src/app/storage";
import { LETTER_AUDIO } from "../../src/audio/letter-effects";
import { slotEntry, stepWords, typeBackspace, typeKey } from "../../src/sim/words";
import { createBanQuyet } from "../../src/ui/ban-quyet";
import { calmInk, isStrike, strike, STRIKE_LOOKS, StrikePool, strikePose, TYPED_INK } from "../../src/ui/letter-strike";
import { createLivingBar, LivingWord, type LivingFrame } from "../../src/ui/living-text";
import { FIXED_TOKENS } from "../../src/ui/theme/tokens";
import { IC_CSS } from "../../src/ui/styles/game-css";
import { WORD_STYLE_CSS } from "../../src/ui/word-style";
import { LETTER_EFFECT_NAMES } from "../../src/ui/word-fx-effect";
import { key, makeWorld } from "../typing/world-fixture";
import { TestDocument, type TestNode } from "./word-fx-dom";

const STRIKES = LETTER_EFFECTS.filter(isStrike), TICK = 1000 / 60;
beforeEach(() => vi.mocked(resolveCast).mockReset().mockReturnValue(true));
const hasClass = (name: string) => (node: TestNode) => node.classList.contains(name);

function setup(effect: LetterEffectSetting = "ink-strike") {
  const { world } = makeWorld({ phase: "wave" });
  const doc = new TestDocument(), host = doc.createElement("main");
  const drawn: string[] = [], flown: string[] = [], play = vi.fn();
  const context = (into: string[]) => new Proxy({ measureText: (t: string) => ({ width: t.length * 16, fontBoundingBoxAscent: 30, fontBoundingBoxDescent: 8 }), fillText: (t: string) => into.push(t) } as Record<string, unknown>,
    { get: (o, k: string) => o[k] ?? (() => {}), set: (o, k: string, v) => { o[k] = v; return true; } });
  const struck = context(drawn), flights = context(flown);
  const create = doc.createElement.bind(doc);
  doc.createElement = tag => { const node = create(tag); if (tag === "canvas") node.getContext = () => (node.className === "ic-letter-strike" ? struck : node.className === "ic-word-flight" ? flights : null) as null; return node; };
  const state = { effect, living: "still" as LivingTextSetting, fx: "full" as TypingFxSetting };
  const presenter = createBanQuyet(host as unknown as HTMLElement, 0, { letterEffect: () => state.effect, livingText: () => state.living, typingFx: () => state.fx, onLetterDeparture: play });
  const frame = (now: number, hp = 100) => { drawn.length = flown.length = 0; presenter.onEvents(world.events.drain(), world); presenter.frame(world, { now, local: { hp, hpMax: 100 } } as FrameInfo); };
  const word = () => host.find(n => n.dataset.wordKey === "slot-1")!.find(hasClass("ic-bq__word"))!;
  const seen = (i: number) => word().children[i]!.style.getPropertyValue("visibility");
  stepWords(world); frame(0); frame(300);
  const entry = () => slotEntry(world, 0, 1)!;
  const type = () => typeKey(world, key(world, entry().text[entry().typed]!));
  return { world, doc, host, state, frame, word, seen, entry, type, drawn, flown, play, presenter };
}

it("offers ten named effects, with painted art for every strike and borrowed sounds", () => {
  expect(Object.values(LETTER_EFFECT_NAMES)).toEqual(["Fly up", "Fade", "Ember burn", "Star burst", "Butterflies", "Petals", "Ink Strike", "Golden Strike", "Sword Flash", "Jade Ripple"]);
  for (const name of [...Array.from({ length: 8 }, (_, i) => "gai-" + (i + 1)), "vong-1", "vong-2", "vong-3", ...Array.from({ length: 6 }, (_, i) => "manh-" + (i + 1))])
    expect(existsSync("public/assets/immortality-cultivation/ui/souls/" + name + ".webp"), name).toBe(true);
  expect(LETTER_AUDIO["ink-strike"]).toBe(LETTER_AUDIO["star-burst"]); expect(LETTER_AUDIO["golden-strike"]).toBe(LETTER_AUDIO["star-burst"]);
  expect(LETTER_AUDIO["sword-flash"]).toBe(LETTER_AUDIO["fly-up"]); expect(LETTER_AUDIO["jade-ripple"]).toBe(LETTER_AUDIO.fade);
});

it("follows the measured twelve frames", () => {
  const p = strikePose(), at = (look: typeof STRIKES[number], f: number, soft = false) => ({ ...strike(look, f * TICK, 1, soft, p) });
  for (const look of ["ink-strike", "golden-strike"] as const) {
    expect(at(look, 0)).toMatchObject({ on: true, scale: 3, flip: 0, ring: 0 }); expect(at(look, 0).spikes).toBeGreaterThan(1.9);
    expect([1, 2, 3, 4, 5].map(f => at(look, f).flip)).toEqual([1, 0, 1, 0, 0]);
    expect(at(look, 3).scale).toBeCloseTo(1); expect(at(look, 6).scale).toBeCloseTo(1.12); expect(at(look, 9).scale).toBe(1);
    expect(at(look, 7).ring).toBeCloseTo(2); expect(at(look, 11).on).toBe(true); expect(at(look, 12).on).toBe(false);
  }
  expect(STRIKE_LOOKS["sword-flash"].spikes).toEqual([5, 7, 8]);
  expect(at("sword-flash", 4).ring).toBe(0); expect(at("sword-flash", 7).on).toBe(true); expect(at("sword-flash", 8).on).toBe(false);
  const jade = Array.from({ length: 13 }, (_, f) => at("jade-ripple", f));
  expect(Math.max(...jade.map(j => j.scale))).toBeCloseTo(1.35); expect(jade.every(j => j.spikes === 0 && j.flip === 0)).toBe(true);
  expect(jade.findIndex(j => j.ring2 > 0)).toBe(jade.findIndex(j => j.ring > 0) + 3);
  expect(jade[11]!.on).toBe(true); expect(jade[12]!.on).toBe(false);
  expect(at("ink-strike", 0, true).scale).toBe(2);
});

it.each(STRIKES)("%s strikes in place: the typed letter stays, in the typed colour, and never takes flight", effect => {
  const f = setup(effect);
  f.type(); f.frame(400);
  expect(f.drawn).toEqual([f.entry().text[0]]); expect(f.flown).toEqual([]);
  expect(f.seen(0)).toBe("hidden"); expect(f.seen(1)).toBe("visible");
  expect(f.play.mock.calls).toEqual([[effect]]);
  f.frame(400 + 13 * TICK);
  expect(f.drawn).toEqual([]);
  expect(f.seen(0)).toBe("visible");
  expect(f.word().children[0]!.style.getPropertyValue("color")).toBe(TYPED_INK);
  expect(f.word().children[0]!.style.getPropertyValue("transform")).toBe("scale(1)");
  expect(f.host.all(n => /ic-typing-fx--(halo|ray)/.test(n.className) && Number(n.style.getPropertyValue("opacity")) > 0)).toEqual([]);
});

it("lies directly before the bar in the page, so all letters cover it", () => {
  const f = setup(), at = f.host.children.findIndex(hasClass("ic-letter-strike"));
  expect(at).toBeGreaterThanOrEqual(0); expect(hasClass("ic-bq")(f.host.children[at + 1]!)).toBe(true);
});

it("drops a strike at once on Backspace and strikes again when the letter is retyped", () => {
  const f = setup();
  f.type(); f.frame(400); expect(f.drawn).toHaveLength(1);
  typeBackspace(f.world, 0); f.frame(400 + TICK);
  expect(f.drawn).toEqual([]); expect(f.seen(0)).toBe("visible");
  expect(f.word().children[0]!.style.getPropertyValue("color")).not.toBe(TYPED_INK);
  f.type(); f.frame(400 + 2 * TICK); expect(f.drawn).toHaveLength(1);
});

it("plays the last letter's twelve frames although the slot already shows its next word", () => {
  const f = setup(), text = f.entry().text;
  for (let i = 0; i < text.length; i++) { f.type(); if (i === text.length - 1) stepWords(f.world); f.frame(400 + i * 300); }
  const start = 400 + (text.length - 1) * 300;
  expect(f.word().textContent).not.toBe(text);
  expect(f.word().children.filter(n => !n.hidden).every(n => n.style.getPropertyValue("visibility") === "visible")).toBe(true);
  for (let k = 0; k < 12; k++) { if (k) f.frame(start + k * TICK + .01); expect(f.drawn, "frame " + k).toEqual([text.at(-1)]); }
  f.frame(start + 12 * TICK + .01); expect(f.drawn).toEqual([]);
});

it.each([["off", false], ["full", true]] as const)("keeps the letter with typing effects %s and reduced motion %s: only a 120 ms light", (fx, reduced) => {
  const f = setup("golden-strike"); f.state.fx = fx; f.doc.systemReduced = reduced; f.frame(350);
  f.type(); f.frame(400);
  expect(f.drawn).toEqual([]); expect(f.seen(0)).toBe("visible");
  expect(f.word().children[0]!.style.getPropertyValue("color")).toBe("#FFFFFF");
  f.frame(460); expect(f.word().children[0]!.style.getPropertyValue("color")).toBe(calmInk(60));
  f.frame(521); expect(f.word().children[0]!.style.getPropertyValue("color")).toBe(TYPED_INK);
  expect(f.word().children[0]!.style.getPropertyValue("transform")).toBe("scale(1)");
});

it("moves waiting letters in the bar by the chosen style and gives typed letters back their place", () => {
  const f = setup();
  for (const living of LEGACY_LIVING_TEXTS) {
    f.state.living = living;
    const seen = new Set<string>();
    for (let k = 0; k < 200; k++) { f.frame(1000 + LEGACY_LIVING_TEXTS.indexOf(living) * 4000 + k * TICK); seen.add(f.word().children[1]!.style.getPropertyValue("transform") + f.word().parent!.style.getPropertyValue("transform")); }
    if (living === "still") expect(seen).toEqual(new Set(["scale(1)none"])); else expect(seen.size, living).toBeGreaterThan(8);
  }
});

it.each(LIVELY)("%s leaves the lead to the HUD, the key to its selected effect and no ink in high contrast", living => {
  for (const effect of ["ink-strike", "fly-up"] as const) {
    const f = setup(effect), text = f.entry().text;
    const lead = f.word().children[0]!, colour = lead.style.getPropertyValue("color");
    f.state.living = living; f.frame(350);
    expect(f.word().textContent).toBe(text);
    expect(hasClass("is-lead")(lead)).toBe(true);
    expect(lead.style.getPropertyValue("color")).toBe(colour);
    expect(lead.style.getPropertyValue("transform")).toBe("scale(1)");
    const next = f.word().children[1]!;
    expect(next.all(hasClass("ic-lively-ink"))).toHaveLength(living === "cleave" ? 2 : 1);
    f.type(); f.frame(400);
    expect(f.play.mock.calls).toEqual([[effect]]);
    expect(f.word().textContent).toBe(text);
    expect(f.seen(1)).toBe("visible");
    expect(hasClass("is-next")(next)).toBe(true);
    expect(next.style.getPropertyValue("transform")).toBe("scale(1)");
    expect(next.style.getPropertyValue("transform-origin")).toBe("");
    expect(next.all(hasClass("ic-lively-ink"))).toHaveLength(0);
    f.doc.documentElement.dataset.wordContrast = "high";
    f.frame(450);
    expect(f.host.all(hasClass("ic-lively-ink"))).toHaveLength(0);
    // A flying letter has already left the bar. Its hidden placeholder can retain the strike bounce.
    expect(f.word().children.filter(g => g.style.getPropertyValue("visibility") === "visible")
      .every(g => g.style.getPropertyValue("transform") === "scale(1)")).toBe(true);
    f.presenter.dispose();
  }
});

it("creates no node, canvas or record at 15 keys a second, for any strike or living text", () => {
  const f = setup();
  f.frame(500);
  const pool = new StrikePool(), hits = [...pool.hits], word = new LivingWord(), letters = [...word.letters], bar = createLivingBar();
  const live: LivingFrame = { kind: "breath", effects: "full", reduced: false, key: "slot-1", text: "mountain", typed: 0, active: true, clock: 0, now: 0 };
  let now = 600, done = 0;
  for (const effect of STRIKES) for (const living of LIVING_TEXTS) {
    f.state.effect = effect; f.state.living = living; f.frame(now += TICK);
    const created = f.doc.created;
    for (let k = 0; k < 15; k++) {
      f.type(); if (f.entry().state !== "typing") { done++; stepWords(f.world); }
      for (let q = 0; q < 4; q++) f.frame(now += TICK);
      pool.trigger("slot-1", 1, k % 8, "a", effect, k % 8 === 7, now, false, false); pool.advance(now, false, false);
      live.kind = living; live.typed = k % 9; live.now = live.clock = now; word.sample(live, bar);
    }
    expect(f.doc.created, effect + " " + living).toBe(created);
  }
  expect(done).toBeGreaterThan(10);
  expect(pool.hits).toEqual(hits); pool.hits.forEach((h, i) => { expect(h).toBe(hits[i]); }); word.letters.forEach((p, i) => { expect(p).toBe(letters[i]); });
});

it("starts and settles strikes calmly in high contrast, keeping typed ink visible", () => {
  const f = setup();
  f.state.living = "ember";
  f.type(); f.frame(400);
  expect(f.drawn).toHaveLength(1);
  f.doc.documentElement.dataset.wordContrast = "high";
  f.frame(417);
  expect(f.drawn).toHaveLength(0);
  expect(f.seen(0)).toBe("visible");
  f.type(); f.frame(435);
  expect(f.drawn).toHaveLength(0);
  expect(f.seen(1)).toBe("visible");
  expect(f.word().classList.contains("has-ember")).toBe(false);
  expect(f.word().children[1]!.style.getPropertyValue("color")).toBe(calmInk(0));
  expect(FIXED_TOKENS["--hud-ready"]).toBe(TYPED_INK);
  expect(IC_CSS).toMatch(/\.keeps-letters \.is-done \{ color:var\(--hud-ready\) !important/);
});

it("uses local HUD health for guard skills and Heaven Bell only, strictly between 0 and 25%", () => {
  const f = setup();
  f.state.living = "wind";
  const seat = f.world.seats[0]!;
  Object.assign(seat.loadout, {skills:["nguyet-nhan-lien-hoan","hoi-kiem-ho-than","frost-lance","chuong-ho-the"]});
  seat.chanNguyenPm = 100000;
  stepWords(f.world);
  const beating = (slot: number) => !!f.host.find(n => n.dataset.wordKey === "slot-" + slot)?.find(hasClass("has-beat"));
  for (const [i, hp] of [25, 24, 1, 0, 50].entries()) {
    f.frame(500 + i * 20, hp);
    expect(beating(1)).toBe(false);
    expect(beating(3), "guard " + hp).toBe(hp > 0 && hp < 25);
    expect(beating(5), "bell " + hp).toBe(hp > 0 && hp < 25);
  }
  f.doc.documentElement.dataset.wordContrast = "high";
  f.frame(700, 10);
  expect(beating(3) || beating(5)).toBe(false);
});

it("shares a single Ember band across the word and pauses the beat rim between pulses", () => {
  const f = setup();
  f.state.living = "ember";
  f.frame(400);
  const prop = (name: string) => parseFloat(f.word().style.getPropertyValue(name));
  expect(f.word().classList.contains("has-ember")).toBe(true);
  expect(FIXED_TOKENS["--hud-ember"]).toBe("#FF852E");
  expect(WORD_STYLE_CSS).toContain(":not(.is-lead,.is-next,.is-error,.is-done)::after");
  expect(WORD_STYLE_CSS).toContain("background-clip:text");
  expect(WORD_STYLE_CSS).toContain(":not(.is-lead,.is-next,.is-error,.is-done)::before");
  expect(WORD_STYLE_CSS).toMatch(/\.has-beat [^{]+::before \{\s*z-index:-1/);
  expect(WORD_STYLE_CSS).toContain("var(--hud-ivory) 65%");
  const phase = prop("--ember-pos");
  for (let i = 1; i <= 96; ++i) f.frame(400 + i * TICK);
  expect(prop("--ember-pos")).toBeCloseTo(phase, 1);
  f.state.living = "heartbeat";
  let flashes = 0, lit = false;
  for (let i = 1; i <= 160; ++i) {
    f.frame(2000 + i * TICK);
    const on = prop("--beat-alpha") > 0;
    if (!lit && on) flashes++;
    lit = on;
    expect(prop("--beat-scale")).toBeLessThanOrEqual(1 + 1 / 3);
  }
  expect(flashes).toBeGreaterThanOrEqual(2);
  expect(flashes).toBeLessThanOrEqual(3);
  expect(f.word().classList.contains("has-ember")).toBe(false);
  expect(f.word().classList.contains("has-beat")).toBe(true);
});

it.each(["heartbeat", "ember"] as const)("skips unchanged %s ink writes on holds and pauses", kind => {
  const word = new LivingWord(), bar = createLivingBar();
  const f: LivingFrame = { kind, effects: "full", reduced: false, key: "slot-1", text: "water", typed: 0, active: true, clock: 0, now: 0 };
  const node = new TestDocument().createElement("span") as unknown as HTMLElement;
  const writes = vi.spyOn(node.style, "setProperty");
  let rest = 0;
  for (let k = 0; k < 100; k++) {
    f.clock = f.now = k * TICK;
    word.sample(f, bar);
    writes.mockClear();
    word.paintInk(node, f);
    if (!writes.mock.calls.length) rest++;
    writes.mockClear();
    word.paintInk(node, f);
    expect(writes).not.toHaveBeenCalled();
  }
  if (kind === "heartbeat") expect(rest).toBeGreaterThan(45);
});
