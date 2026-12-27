/** The hero's arm in the long casts (skills3-ingame P7): Sword Ward's three launches, Myriad Swords' first and great sword. View only. */
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { LocalState, SimEvent, World } from "../../src/content/types";
import { HeroA3Animator } from "../../src/view/anim/hero-a3-animator";
import { createPlayerView, type PlayerView } from "../../src/view/player-view";
import type { Renderer3D } from "../../src/view/renderer";

vi.mock("../../src/view/anim/hero-a3-animator", () => ({ HeroA3Animator: { load: vi.fn() } }));
const views: PlayerView[] = [];
beforeEach(() => { vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture()); });
afterEach(() => { views.splice(0).forEach(v => v.dispose()); vi.restoreAllMocks(); });

const SKILLS = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"];
const info: FrameInfo = { dt: 1 / 60, worldDt: 1 / 60, alpha: 1, now: 0, local: { x: 0, z: 0, facingX: 0, facingZ: -1000, down: false, shield: 0, moveTarget: null } as LocalState };
const aegis = (stage: string, k: number, toX = 0, toZ = -11, castId = 1, castTick = 0): SimEvent => ({ type: "skill-fx", tick: 0, seat: 0, skill: "hoi-kiem-ho-than", stage, x: 0, z: 0, toX, toZ, count: 1, aegis: { castId, castTick, k } }) as unknown as SimEvent;
const van = (stage: string, x: number, z: number): SimEvent => ({ type: "skill-fx", tick: 0, seat: 0, skill: "van-kiem", stage, x: 0, z: 0, count: 0, van: { stage, castId: 1, castTick: 0, x, z } }) as unknown as SimEvent;

/** Runs `until` ticks; returns [tick, move, x, z] of every release and the ticks of every wind-up. */
async function run(events: Readonly<Record<number, readonly SimEvent[]>>, until: number, typing: (tick: number) => boolean = () => false, down: (tick: number) => boolean = () => false) {
  const released: [number, string, number, number][] = [], raised: [number, number][] = [];
  let tick = 0;
  const root = new THREE.Group(), model = new THREE.Group();
  root.add(model);
  vi.mocked(HeroA3Animator.load).mockResolvedValueOnce({ root, model, floorY: 0, gaits: false, busy: false, move: "", yaw: 0, place() {}, follow() {}, face() {}, cancelCharge() {}, update() {}, dispose() {},
    charge(move: string, p: number) { if (move !== "k4") raised.push([tick, +p.toFixed(3)]); }, release(move: string, x: number, z: number) { released.push([tick, move, x, z]); } } as unknown as HeroA3Animator);
  const view = createPlayerView({ layers: { actors: new THREE.Group() } } as unknown as Renderer3D, { presence: false });
  views.push(view); await Promise.resolve(); await Promise.resolve();
  const word = { seat: 0, slot: 2, state: "typing", typed: 2, text: "sword", wordId: "w" };
  for (tick = 0; tick <= until; tick += 1) {
    const world = { tick, phase: "wave", seats: [{ loadout: { skills: SKILLS } }], beasts: { list: [] }, words: { seats: [{ locked: typing(tick) ? 0 : -1 }], live: [word] } } as unknown as World;
    view.onEvents(events[tick] ?? [], world);
    view.frame(world, { ...info, local: { ...info.local, down: down(tick) } });
  }
  return { released, raised };
}

it("swings once as each ward sword is loosed, three ticks early, towards where that sword aims", async () => {
  const { released, raised } = await run({ 0: [aegis("aegis-open", 0)], 162: [aegis("aegis-aim", 0, 3, -9)], 462: [aegis("aegis-aim", 1, -5, -8)] }, 900);
  expect(released).toEqual([[181, "guard", 3, -9], [481, "guard", -5, -8], [781, "guard", 0, -11]]);
  expect(raised[0]).toEqual([163, 0]); expect(raised.filter(([t]) => t < 181)).toHaveLength(18);
});

it("leaves the hands to the player's typing, and drops swords that were cancelled or a hero who fell", async () => {
  const typed = await run({ 0: [aegis("aegis-open", 0)] }, 900, tick => tick >= 400 && tick < 600);
  expect(typed.released.map(r => r[0])).toEqual([181, 781]);
  const cut = await run({ 0: [aegis("aegis-open", 0)], 300: [aegis("aegis-cancel", 1), aegis("aegis-open", 0, 0, -11, 2, 300)] }, 1200);
  expect(cut.released.map(r => r[0])).toEqual([181, 481, 781, 1081]);
  expect((await run({ 0: [aegis("aegis-open", 0)] }, 900, () => false, tick => tick >= 300 && tick < 320)).released.map(r => r[0])).toEqual([181]);
});

it("raises the arm while the array grows, lets go with the first sword, strikes with the great one", async () => {
  const { released, raised } = await run({ 0: [van("van-charge", 1000, 2000)], 251: [van("van-merge", 4000, -6000)] }, 480);
  expect(released).toEqual([[105, "k5", 1, -8], [305, "k5", 4, -6]]);
  expect(raised.filter(([t]) => t < 105).length).toBeGreaterThan(100); expect(raised.find(([t]) => t > 105)![0]).toBe(251);
  for (const [, p] of raised) { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
  const ended = await run({ 0: [van("van-charge", 0, 0)], 200: [{ ...van("van-end", 0, 0) }] }, 480);
  expect(ended.released.map(r => r[0])).toEqual([105]);
});
