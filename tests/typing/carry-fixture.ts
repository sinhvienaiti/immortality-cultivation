import { createInputRouter, type RouterOptions } from "../../src/app/input-router";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { ReplayHeader, SimCommand, World } from "../../src/content/types";
import { applyCommand, createWorld } from "../../src/sim/world";
import { isBanQuyetLive, stepWords } from "../../src/sim/words";
import { testHeader } from "../sim/combat-fixture";

export function arena(seed = 7, e = 35, carry = true, overrides: Partial<ReplayHeader> = {}, seats = 1) {
  const base = testHeader({ seed, seats });
  const header: ReplayHeader = { ...base, seats: base.seats.map(s => ({ ...s, profile: { ...s.profile, e } })),
    ...(carry ? { carry: 1 } : {}), ...overrides };
  const w = createWorld(THANH_THACH_AI, seed, header);
  w.phase = "wave";
  w.waves.index = 1;
  stepWords(w);
  return w;
}

export function keyboard(w: World, options: Partial<RouterOptions> = {}, send = (c: SimCommand) => applyCommand(w, c), routerFactory = createInputRouter) {
  const listeners = new Map<string, (event: unknown) => void>();
  const target = {
    addEventListener(type: string, fn: (event: unknown) => void) { listeners.set(type, fn); },
    removeEventListener(type: string) { listeners.delete(type); },
  };
  const masks: number[] = [];
  const commands: SimCommand[] = [];
  let at = 0;
  const router = routerFactory(target as unknown as Window, {
    command(c) { commands.push(c); send(c); },
    local(c) { if (c.type === "arrows") masks.push(c.mask); },
  }, { seat: 0, origin: () => ({ x: 0, z: 0 }), now: () => at, locked: () => w.words.seats[0]!.locked >= 0,
    banQuyetLive: () => isBanQuyetLive(w, 0), ...options });
  const fire = (type: string, e: unknown = {}) => listeners.get(type)?.(e);
  function press(key: string, ms: number, extra: Partial<KeyboardEvent> = {}) {
    at = ms;
    fire("keydown", { key, code: /^[a-z]$/i.test(key) ? "Key" + key.toUpperCase() : key, timeStamp: at, preventDefault() {}, ...extra });
  }
  return { router, masks, commands, fire, press };
}
