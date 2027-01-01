import type { WordChain } from "../content/types";
import { DamageAtlas } from "../view/damage-atlas";
import { DamageRow } from "../view/damage-numbers";
import type { Overlay } from "../view/renderer";
import { ChainFeedback } from "./chain-feedback";
import { el, setClass, setShown } from "./skin";
import type { SoulOptions } from "./soul-bar";

/** Separate last overlay, independent of the player's damage number preference. */
export class ChainDigits implements Overlay {
  readonly current = new DamageRow();
  readonly old = new DamageRow();
  constructor(private readonly atlas: DamageAtlas) {}
  warm(gl: Parameters<Overlay["draw"]>[0]) { return this.atlas.warm(gl); }
  draw(gl: Parameters<Overlay["draw"]>[0], width: number, height: number) {
    this.atlas.draw(gl, width, height);
  }
  dispose() { this.atlas.dispose(); }

  sample(f: ChainFeedback, count: number, h: number) {
    const a = this.atlas, row = this.current, old = this.old;
    a.count = 0;
    if (!f.visible) return;
    const t = f.fall, pair = f.numbered && t < 1;
    const mix = pair ? Math.min(1, (1 - t) * 4) : 0;
    if (t < 1) {
      old.label(f.old, true);
      old.size = Math.min(pair ? .036 : .065, (pair ? .060 : .124) / old.units) * h;
      old.alpha = 1 - t * t;
      const split = .03 + .38 * t * t;
      for (let side = -1; side <= 1; side += 2) {
        old.x = f.x - (pair ? .037 * h : 0) + side * split * old.size * .32;
        old.y = f.y + (t * t * .026 + side * .009 * split) * h;
        old.turn = side * split * .6;
        a.small(old, side * .68);
      }
    }
    if (!f.numbered) return;
    row.gold = f.gold;
    row.label(count, true);
    row.x = f.x + mix * .038 * h;
    row.y = f.y;
    row.size = h * Math.min(.065 * f.scale - .029 * mix, (.134 - .074 * mix) / row.units);
    row.alpha = 1;
    a.small(row);
  }
}

export function createChainHud(field: HTMLElement, view: SoulOptions) {
  const doc = field.ownerDocument, f = new ChainFeedback(view.mixer);
  const digits = new ChainDigits(new DamageAtlas(view.quality === "low", view.gl));
  const remove = view.overlay?.(digits);
  const root = el(doc, "div", "soul-chain"), number = el(doc, "div", "chain-number");
  const caption = el(doc, "span", "chain-caption", "Chain");
  const meter = el(doc, "span", "chain-meter"), fill = el(doc, "i");
  const target = el(doc, "b", "chain-target"), next = doc.createTextNode("");
  const arrow = el(doc, "span", "chain-arrow", "→");
  meter.append(fill); target.append(next); number.append(caption, meter, target, arrow);
  const ring = el(doc, "span", "chain-ring"), shards = el(doc, "span", "chain-shards");
  shards.append(el(doc, "i"), el(doc, "i"));
  const steady = el(doc, "span", "chain-steady", "Steady"), saved = el(doc, "b", "chain-saved", "Saved");
  const rewards = el(doc, "div", "chain-rewards");
  function line(name: string, parent: HTMLElement) {
    const node = el(doc, "span", name), text = doc.createTextNode("");
    node.append(text); parent.append(node);
    return (value: string) => {
      if (text.data !== value) {
        text.data = value;
        setClass(node, "full", value === "Store full");
      }
      setShown(node, !!value);
    };
  }
  const bonus = line("chain-bonus", rewards), pace = line("chain-pace", rewards);
  root.append(number, ring, shards, steady, saved, rewards);
  const damage = line("chain-damage", root);
  root.hidden = true;
  field.append(root);
  let count = -1, goal = -1, filledUntil = -Infinity;
  return {
    feedback: f,
    frame(state: WordChain, time: number, w: number, h: number, live: boolean, wave: boolean, reduced: boolean) {
      const withheld = f.update(state, time, w, h, live, wave, reduced);
      digits.sample(f, state.count, h);
      setShown(root, f.visible);
      if (!f.visible) return withheld;
      setShown(number, f.numbered);
      setShown(arrow, f.fall < .8);
      setShown(steady, f.steady);
      setShown(saved, f.savedAt(time) < 900);
      setShown(ring, f.shield);
      setShown(shards, !reduced && f.savedAt(time) < 300);
      bonus(f.reward);
      pace(f.paceReward);
      damage(f.damage);
      if (count !== state.count || goal !== state.next) {
        // Complete the old stroke before revealing the next segment, including a golden overshoot.
        const crossed = !reduced && goal > 0 && state.next > goal;
        filledUntil = crossed ? time + 130 : -Infinity;
        count = state.count; goal = state.next;
        next.data = String(crossed ? state.held : goal);
        number.setAttribute("aria-label", "Chain " + count + ", next " + goal);
        setClass(fill, "restart", false);
        fill.style.setProperty("--amount", crossed ? "1" : String((count - state.held) / (goal - state.held)));
      } else if (filledUntil > -Infinity && (time >= filledUntil || reduced)) {
        filledUntil = -Infinity;
        next.data = String(goal);
        setClass(fill, "restart", true);
        fill.style.setProperty("--amount", String((count - state.held) / (goal - state.held)));
      }
      return withheld;
    },
    dispose() { remove?.(); digits.dispose(); root.remove(); },
  };
}
