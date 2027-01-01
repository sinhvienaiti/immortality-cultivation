import { afterEach, expect, it, vi } from "vitest";
import { PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from "three";
import type { SilentMixer } from "../../src/audio/hooks";
import type { SimEvent, SoulBubble } from "../../src/content/types";
import { WORD_CHAIN } from "../../src/content/data/souls";
import { createChain } from "../../src/sim/word-chain";
import { ChainFeedback, REWARD_SLOTS, fromScreen } from "../../src/ui/chain-feedback";
import { ChainDigits, createChainHud } from "../../src/ui/chain-hud";
import { SoulEvents } from "../../src/ui/soul-events";
import type { SoulOptions } from "../../src/ui/soul-bar";
import { SoulProjection, intersects, soulLayout, soulPose } from "../../src/ui/soul-layout";
import { DamageAtlas } from "../../src/view/damage-atlas";
import { FlameField6, rewardArrival } from "../../src/view/souls/hoa6-field";
import { TestDocument } from "./word-fx-dom";

const seat = 0, tick = 1;
const event = { seat, tick };
const mark = (at: number, gain: number, first = true): SimEvent => ({
  ...event, type:"chain-milestone", at, gain, first, units: gain,
  damagePm: WORD_CHAIN.milestones.find(m => m.at === at)?.damagePm ?? 120,
});
const rhythm = (gain: number): SimEvent => ({ ...event, type:"rhythm-reward", units:gain, gain });
const hero = { x:0, z:0 };
function lens(w = 1920, h = 1080) {
  const c = new PerspectiveCamera(28,w/h,1,400);
  c.position.set(0,35,31); c.lookAt(0,0,-7.5); c.updateMatrixWorld();
  return c;
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function setup() {
  const play = vi.fn<SilentMixer["play"]>(() => true);
  const f = new ChainFeedback({ play }), state = createChain(40), events = new SoulEvents(0);
  const frame = (t: number, reduced = false) => f.update(state,t,1920,1080,true,false,reduced);
  return { f, play, frame, state, events };
}

it("reads the local golden 9 → 12 once, preserves the overshoot and only shows the actual gain", () => {
  const { f, play, frame, state, events } = setup();
  events.read([{ ...mark(10,2), seat:1 } as SimEvent, { ...event,type:"chain-up",from:9,to:12 },mark(10,1)], f);
  Object.assign(state, { count:12, held:10, next:20 });
  expect(frame(0)).toBe(1);
  expect(f).toMatchObject({ reward:"+1 soul", damage:"+3% damage", numbered:true, gold:true });
  events.clear();
  frame(899); expect(f.gold).toBe(true);
  frame(900); expect(f.gold).toBe(false);
  frame(1199); expect(f.reward).toBe("+1 soul");
  frame(1200); expect(f).toMatchObject({ reward:"", damage:"" });
  expect(play).toHaveBeenCalledTimes(1);
  f.read(mark(75,5),1300);
  frame(1300); expect(f.damage).toBe("");
});

it("23 → 10 → 20 restores damage with a small beat, without paying, ringing or reporting a full store", () => {
  const { f, play, frame, state } = setup();
  f.read({ ...event,type:"chain-drop",from:23,to:10 },0);
  state.count = 10;
  frame(300); expect(f).toMatchObject({ old:23, fall:.5, numbered:true });
  frame(600); expect(f.fall).toBe(1);
  state.count = 20;
  f.read({ ...event,type:"chain-up",from:19,to:20 },700);
  f.read(mark(20,0,false),700);
  expect(frame(700)).toBe(0);
  expect(f).toMatchObject({ reward:"", damage:"+6% damage", gold:false });
  expect(f.scale).toBeGreaterThan(1.08);
  frame(830); expect(f.scale).toBeLessThan(1.01);
  expect(f.flights.every(b => !b.gain)).toBe(true);
  expect(play.mock.calls).toHaveLength(1);
  expect(play).toHaveBeenCalledWith("foe-elite-armor-break",expect.any(Number),expect.objectContaining({rate:.73}));
});

it("reports a full store independently for a first milestone and a rhythm window", () => {
  const { f, frame } = setup();
  f.read(mark(5,0),0);
  expect(frame(0)).toBe(0);
  expect(f).toMatchObject({ reward:"Store full", damage:"" });
  f.read(rhythm(0),500);
  expect(frame(1200)).toBe(0);
  expect(f).toMatchObject({ reward:"", paceReward:"Store full" });
  expect(f.flights.every(b => !b.gain)).toBe(true);
});

it("keeps Steady on reset, keeps a dim shield after rhythm-end, then shows Saved without touching the count", () => {
  const { f, state, frame, play } = setup();
  f.read({ ...event,type:"rhythm-start",ratioPm:998 },0);
  expect(f.steady).toBe(true);
  state.steady = true;
  f.read({ ...event,type:"chain-reset",from:8,to:0 },10);
  frame(110); expect(f.numbered).toBe(false); expect(f.old).toBe(8);
  frame(610); expect(f.hasLamp).toBe(true); expect(f.fall).toBe(1);
  f.read(rhythm(2),700);
  state.shield = true;
  expect(frame(700)).toBe(2);
  expect(f.paceReward).toBe("+2 souls");
  f.read({ ...event,type:"rhythm-end",ratioPm:440 },710);
  expect(f.steady).toBe(false);
  state.steady = false;
  frame(710); expect(f.hasLamp && f.shield).toBe(true);
  state.count = 2;
  f.read({ ...event,type:"chain-shield-used",count:2 },800);
  state.shield = false;
  frame(800); expect(f.savedAt(800)).toBe(0);
  expect(f.hasLamp).toBe(false); expect(state.count).toBe(2);
  expect(play).toHaveBeenCalledTimes(2);
});

it("has five ascending first-hit strengths and pitches, no normal-word sound, and still feedback in reduced motion", () => {
  const { f, frame, play } = setup();
  f.read({ ...event,type:"chain-up",from:4,to:5 },0);
  expect(play).not.toHaveBeenCalled();
  let strength = 0, rate = 0;
  for (const [i,m] of WORD_CHAIN.milestones.entries()) {
    f.read(mark(m.at,m.energy),i*1500); frame(i*1500);
    expect(f.scale).toBeGreaterThan(strength); strength = f.scale;
    const call = play.mock.calls[i]!;
    expect(call[0]).toBe("proc-chain");
    expect(call[2]!.rate).toBeGreaterThan(rate); rate = call[2]!.rate!;
  }
  expect(frame(6010,true)).toBe(0);
  expect(f).toMatchObject({ gold:true, scale:1, reward:"+5 souls" });
  f.read({ ...event,type:"chain-reset",from:50,to:0 },6050);
  frame(6050,true); expect(f.fall).toBe(1);
  expect(f.flights.every(b => !b.gain)).toBe(true);
});

it.each([[1366,768],[1920,1080],[2560,1080]])("reserves the hidden cluster through both reward rows and reprojects the origin at %ix%i", (w,h) => {
  const { f, state } = setup(), cam = lens(w,h), c = new SoulProjection().set(cam,w,h);
  f.update(state,0,w,h,true,false,false);
  expect(f.numbered).toBe(false);
  expect(f.bounds.y).toBeLessThan(.38*h);
  expect(f.bounds.y+f.bounds.h).toBeGreaterThan(.53*h);
  expect(f.bounds.w).toBeLessThan(.16*w);
  expect(f.y/h).toBeCloseTo(.431);
  const at = fromScreen(new Vector3(),cam,hero,f.x,f.y,w,h).project(cam);
  expect((at.x+1)*w/2).toBeCloseTo(f.x);
  expect((1-at.y)*h/2).toBeCloseTo(f.y);
  const b:SoulBubble = { word:0,id:1,text:"thunder",from:"ground",typed:0,born:0,until:540 };
  for (let seed = 1; seed <= 40; seed++) {
    const p = soulPose(); p.emWidth = 6.7;
    fromScreen(p.source,cam,hero,.13*w,(.37 + .004*seed)*h,w,h);
    for (const clock of [0,30,90,150]) {
      soulLayout(seed,clock,[b],[p],c,[f.bounds],null,1/60);
      expect(intersects(p.x,p.y,p.w/2,p.h/2,f.bounds)).toBe(false);
    }
  }
});

it.each([1,2,3,4,5])("flies exactly %i reward flames alongside a rhythm grant, releasing each unit only on contact", gain => {
  vi.spyOn(TextureLoader.prototype,"load").mockImplementation(() => new Texture());
  const { f, frame, state } = setup(), cam = lens();
  const field = new FlameField6(new Scene(),() => {},undefined,null,"high",REWARD_SLOTS);
  field.projection.set(cam,1920,1080); field.qi.face(cam);
  try {
    state.count = 50; state.shield = true;
    f.read(mark(50,gain),0); f.read(rhythm(2),0);
    const contacts = [525,570,...Array.from({length:gain},(_,i) => 680-45*(gain-1-i))];
    for (let t = 0; t <= 1320; t += 5) {
      const left = frame(t);
      field.begin(.005);
      f.paint(field,cam,hero,t,false);
      field.end();
      expect(left).toBe(contacts.filter(x => t < x).length);
      expect(f.landed).toBe(contacts.includes(t));
      if (t === 0) {
        expect(field["homes"][8]!.n).toBe(gain);
        expect(field["homes"][9]!.n).toBe(2);
        expect(rewardArrival(f.flights[0]!,gain-1)).toBe(680);
      }
      if (t === 200) expect(field["homes"][8]!.flames.filter(Boolean)).toHaveLength(gain);
    }
    expect(field["homes"][8]!.flames.some(Boolean)).toBe(false);
  } finally { field.dispose(); }
});

it("keeps the overlay on a film, hides for a wave or pause, reuses nodes and removes its own layer", async () => {
  vi.stubGlobal("Image",class { async decode() {} });
  const doc = new TestDocument(), field = doc.createElement("div"), remove = vi.fn();
  const dispose = vi.spyOn(DamageAtlas.prototype,"dispose");
  const overlay = vi.fn((_digits: ChainDigits) => remove);
  const hud = createChainHud(field as unknown as HTMLElement,{ overlay } as unknown as SoulOptions);
  await Promise.resolve();
  const before = doc.created;
  const node = (name: string) => field.find(n => n.className === name)!;
  const state = createChain(40);
  const frame = (t: number, live=true, wave=false, reduced=false) => hud.frame(state,t,1366,768,live,wave,reduced);
  field.className = "soul-field in-film";
  state.count = 2; state.steady = state.shield = true;
  frame(0);
  expect(node("chain-number").hidden).toBe(true);
  expect(node("chain-steady").hidden || node("chain-ring").hidden).toBe(false);
  state.shield = false;
  hud.feedback.read({ ...event,type:"chain-shield-used",count:2 },5);
  frame(5); expect(node("chain-shards").hidden || node("chain-saved").hidden).toBe(false);
  frame(10,true,false,true); expect(node("chain-shards").hidden).toBe(true);
  state.count = 3; frame(20);
  expect(node("chain-number").hidden).toBe(false);
  expect(node("chain-meter").children[0]!.style.getPropertyValue("--amount")).toBe("0.6");
  frame(30,true,true); expect(node("soul-chain").hidden).toBe(true);
  frame(40,false); expect(node("soul-chain").hidden).toBe(true);
  const digits = overlay.mock.calls[0]![0] as unknown as ChainDigits;
  frame(50); expect(node("soul-chain").hidden).toBe(false);
  expect(digits.current.size/768).toBeCloseTo(.065);
  Object.assign(state, {count:9,held:5,next:10});
  frame(60,true,false,true);
  Object.assign(state, {count:12,held:10,next:20});
  hud.feedback.read(mark(10,2),70); frame(70);
  const brush = node("chain-meter").children[0]!.style;
  expect(brush.getPropertyValue("--amount")).toBe("1");
  frame(200);
  expect(brush.getPropertyValue("--amount")).toBe("0.2");
  hud.feedback.read({ ...event,type:"chain-drop",from:23,to:10 },220);
  state.count=10; frame(420);
  expect(node("chain-arrow").hidden).toBe(false);
  expect(digits.old.alpha).toBeLessThan(1);
  expect(digits.old.x).toBeLessThan(digits.current.x);
  frame(1000); expect(node("chain-arrow").hidden).toBe(true);
  expect(doc.created).toBe(before);
  hud.dispose();
  expect(remove).toHaveBeenCalledOnce(); expect(dispose).toHaveBeenCalledOnce();
  expect(field.children).toHaveLength(0);
});
