import { ENCOUNTERS } from "../../src/content/data/run-events";
import { SIM } from "../../src/content/rules";
import { HumanTypist, botParams, type BotId, type KeyEvent } from "../../src/kit/balance/typist";
import { createRng } from "../../src/kit/platform/rng";
import type { SimCommand, World } from "../../src/content/types";

export type EventPolicy = "play" | "take" | "pass" | "first";

/** Use the card-hand timing model for optional typing. Keep combat RNG and mistakes independent. */
export function eventHand(bot: BotId, seed: number, policy: EventPolicy, wpm = botParams(bot).wpm) {
  const hand = new HumanTypist(botParams(bot, { wpm }), createRng(seed ^ 0x407afa).ai);
  let seen: World["runEvents"] = undefined;
  let next = -1, ready = 0, typed = "";
  let keys: { at: number; event: KeyEvent }[] = [];
  return (w: World, commands: SimCommand[]): boolean => {
    const state = w.runEvents, a = state?.active;
    if (!a || !state || a.queued) return false;
    if (seen !== state || next !== state.next) {
      seen = state;
      next = state.next;
      const words = ENCOUNTERS[a.id].line.match(/[a-z0-9%']+/gi)!.length;
      ready = w.tick + Math.max(SIM.tickHz, words * SIM.tickHz / 4);
      typed = "";
      keys = [];
    }
    const base = { type: "run-event", seat: 0, id: a.id } as const;
    const merchant = a.id === "merchant";
    if (!a.accepted) {
      if (w.tick < ready) return true;
      const skip = policy === "pass" || (policy === "first" && state.next === 2) || policy === "play" && (
        merchant ? w.economy.wallets[0]!.linhSa < 60 :
        a.id === "rain" ? w.seats[0]!.chanNguyenPm >= 85000 :
        a.id === "moon" ? w.beasts.live > 6 :
        a.words.length ? w.beasts.live > 5 : false);
      if (skip) { commands.push({ ...base, choice: "pass" }); return false; }
      if (!merchant) { commands.push({ ...base, choice: "accept" }); return a.words.length > 0; }
    }
    if (!a.words.length) return false;
    const word = merchant ? a.words.reduce((x, y) => x.length <= y.length ? x : y) : a.words[a.progress]!;
    if (!keys.length) {
      const plan = hand.word(word.slice(typed.length), { familiarity: "learning", live: a.words.length, minute: w.tick / 3600 });
      keys = plan.events.map(event => ({ at: w.tick + event.at, event }));
    }
    while (keys.length && keys[0]!.at <= w.tick) {
      const { event } = keys.shift()!;
      if (event.kind === "abandon") {
        commands.push({ ...base, choice: "pass" });
        return true;
      }
      if (event.kind === "key" && event.key === word[typed.length]) typed += event.key;
    }
    if (typed === word) {
      commands.push({ ...base, choice: "word", word });
      typed = "";
      keys = [];
    }
    return true;
  };
}
