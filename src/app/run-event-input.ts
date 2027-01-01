import { ENCOUNTERS, EVENT_RULES, type EncounterId } from "../content/data/run-events";
import type { World } from "../content/types";
import { SIM, type KeyAction } from "../content/rules";
import type { RunEventNotice } from "../sim/run-events";
import { cardPrefix } from "./card-prefix";
import type { CommandSink } from "./contracts";
import { bindingsFor, primaryCode, type KeyPanel } from "./input-router";
import { keyCap } from "../ui/skin";

type Keymap = Readonly<Record<string, string>>;
interface Feedback { typed: string; wrong: string }

/** No keystrokes in the learning stream. Only completed choices enter the replay, like card picks. */
export function runEventInput(world: () => World | null, send: CommandSink, keymap: () => Keymap = () => ({}),
  feedbackKey?: (result: "more" | "done" | "wrong" | "back") => void) {
  const active = () => world()?.runEvents?.active;
  let previous: ReturnType<typeof active>;
  let owner: World["runEvents"];
  let buffer = "", wrong = "";
  // A queued Seal command may reach the sim after the next key.
  let submitted = 0;
  function choices(a: NonNullable<typeof previous>) {
    if (a.id === "merchant") return [...a.words, "pass"];
    const index = Math.max(a.progress, submitted);
    return a.words.slice(index, index + 1);
  }
  function feedback(): Feedback {
    return previous && previous === active() ? { typed: buffer, wrong } : { typed: "", wrong: "" };
  }
  // One grace window from the forced end, never renewed by a matched key.
  function suffix(letter: string | null): boolean {
    const w = world(), a = previous;
    if (!a || !w || w.runEvents !== owner || a.suffixFrom === undefined || !buffer) return false;
    const wpm = w.header.seats[0]!.profile.e;
    const elapsed = w.tick - a.suffixFrom;
    if (elapsed < 0 || elapsed * wpm > 1.5 * 12 * SIM.tickHz || wpm <= 0) {
      previous = undefined;
      return false;
    }
    if (!letter) return false;
    const next = buffer + letter.toLowerCase();
    const match = cardPrefix(next, choices(a));
    if (match !== "more") previous = undefined;
    buffer = next;
    return match !== "wrong";
  }
  let prompt: RunEventNotice | undefined;
  let refreshAt = 0;
  function route(action: KeyAction | null, letter: string | null): boolean {
    const a = active();
    if (!a) return false;
    if (previous !== a) {
      owner = world()?.runEvents;
      previous = a;
      buffer = wrong = "";
      submitted = 0;
    }
    const cmd = { type: "run-event", seat: 0, id: a.id } as const;
    const merchant = a.id === "merchant";
    if (!merchant && !a.accepted && action === "enter") {
      if (a.queued) return true;
      send({ ...cmd, choice: "accept" });
      return true;
    }
    const typing = merchant || (a.accepted && a.words.length > 0);
    if ((!a.accepted && action === "sell") || (typing && action === "escape")) {
      send({ ...cmd, choice: "pass" });
      return true;
    }
    if (!typing) return false;
    if (action === "backspace") {
      if (buffer) feedbackKey?.("back");
      buffer = buffer.slice(0, -1);
      wrong = "";
      refreshAt = 0;
      return true;
    }
    if (!letter) return false;
    const words = choices(a);
    if (!words.length) return false;
    const next = buffer + letter.toLowerCase();
    const result = cardPrefix(next, words);
    feedbackKey?.(result);
    wrong = result === "wrong" ? letter : "";
    refreshAt = 0;
    if (result === "more") buffer = next;
    if (result === "done") {
      buffer = "";
      if (a.id === "seal") submitted = Math.max(a.progress, submitted) + 1;
      send(merchant && next === "pass" ? { ...cmd, choice: "pass" } : { ...cmd, choice: "word", word: next });
    }
    return true;
  }
  // The sole §14.3 exception takes the cards channel, ahead of shop and review.
  const merchant: KeyPanel = {
    get isOpen() { return active()?.id === "merchant"; },
    handleLetter: letter => route(null, letter),
    handleAction: action => route(action, null),
  };
  return {
    merchant,
    feedback,
    text: (e: RunEventNotice) => runEventHint(e, keymap(), feedback()),
    // A normal HUD notice lasts 2.2 s. Refresh only the current prompt, including after pause.
    hint(e: RunEventNotice, now: number) {
      prompt = ownsKeys(e) ? e : undefined;
      refreshAt = now + 1500;
      return runEventHint(e, keymap(), feedback());
    },
    reminder(now: number) {
      if (!prompt || now < refreshAt) return;
      const a = active();
      if (!a || a.id !== prompt.id || a.until !== prompt.until || a.progress !== prompt.progress
        || a.accepted !== prompt.accepted || a.queued !== prompt.queued) {
        prompt = undefined;
        return;
      }
      refreshAt = now + 1500;
      return prompt;
    },
    combat(action: KeyAction | null, letter: string | null, repeat = false) {
      const a = active();
      if (!a) return !repeat && suffix(letter);
      if (merchant.isOpen) return false;
      // The router repeats Backspace. Keep it on this buffer until typing ends.
      if (repeat && action !== "backspace") return letter !== null && a.accepted && a.words.length > 0;
      return route(action, letter);
    },
  };
}

function ownsKeys(e: RunEventNotice): boolean {
  return e.status === "offer" || (e.words.length > 0 && (e.status === "start" || e.status === "progress"));
}

/** Minimal HUD hides info. Only use the visible channel when the event can claim keys. */
export function runEventHintKind(e: RunEventNotice, hud: "minimal" | "full"): "warn" | "info" {
  return hud === "minimal" && ownsKeys(e) ? "warn" : "info";
}

// ENCOUNTERS.line is replay data. Display the same rules in shorter sentences.
function eventLine(id: EncounterId): string {
  const { seconds, gold: reward } = ENCOUNTERS[id];
  const rules = EVENT_RULES;
  switch (id) {
    case "merchant": return `Pick a card. Type its name to buy it for ${rules.merchantCost} Gold.`;
    case "treasure": return `Type the word before the beast escapes. Earn ${reward} Gold.`;
    case "moon": return `Beasts move ${(rules.moonSpeedPm - 1000) / 10}% faster for ${seconds} s. Kills pay ${rules.moonBonusPm / 10}% more Gold.`;
    case "seal": return `Type 3 related words. Break the seal for ${reward} Gold.`;
    case "strays": return `Beat ${rules.targets.strays} marked beasts in ${seconds} s for ${reward} Gold.`;
    case "fog": return `Fog: ${rules.mistM} m for ${seconds} s. Kills pay ${rules.fogBonusPm / 10}% more Gold.`;
    case "spirit": return `Free the spirit. Beat its ${rules.targets.spirit} guards in ${seconds} s for ${reward} Gold.`;
    case "duel": return `Beat the marked champion in ${seconds} s for ${reward} Gold.`;
    case "rain": return `Gain ${rules.rainPm / 1000} energy per second for ${seconds} s.`;
    case "echo": return `Repeat your last word for ${reward} Gold.`;
  }
}

/** Plain notices for the existing host until the event presenter is built. */
export function runEventHint(e: RunEventNotice, keymap: Keymap = {}, feedback?: Feedback): string | undefined {
  if (ownsKeys(e) && (e.accepted || e.id === "merchant") && (feedback?.typed || feedback?.wrong)) {
    const words = e.id === "merchant" ? [...e.words, "pass"].join(" / ") : e.words.slice(e.progress).join(" · ");
    return words + " · Typed " + (feedback.typed || "…") + (feedback.wrong ? " · Wrong key " + feedback.wrong : "");
  }
  if (e.status === "offer") {
    if (e.id === "merchant") return eventLine(e.id) + " " + e.words.join(" / ") + " / pass";
    const bindings = bindingsFor(keymap);
    const label = (action: KeyAction) => keyCap(primaryCode(bindings, action));
    return eventLine(e.id) + " " + label("enter") + " to accept, " + label("sell") + " to skip.";
  }
  if (e.status === "start") return e.words.length ? e.words.join(" · ") : eventLine(e.id);
  if (e.status === "passed") return "Skipped.";
  if (e.status === "cancelled" || e.status === "expired") return "The challenge has ended.";
  if (e.queued && e.status === "progress") return "Waiting for the next pack.";
  if (e.status === "progress" && e.id === "seal") return e.words.slice(e.progress).join(" · ");
  if (e.status === "lost") return "Time is up.";
  if (e.status === "won") return e.bought ? "Card bought." : e.id === "rain" ? "+" + e.qiPm / 1000 + " energy" : "+" + e.gold + " Gold";
  return undefined;
}
