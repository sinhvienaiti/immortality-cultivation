import type { SettingsV1 } from "../app/storage";
import { createLetterStrikes, isStrike, strikeOwns } from "./letter-strike";
import { createLivingBar, inkRoom, lightCss, LivingWord, poseCss, type LivingFrame } from "./living-text";
import { refuse } from "./soul-motion";
import { createWordFlight } from "./word-flight";
import { drawWordInk, lightInkStyle, loadWordFace, wordInkCache } from "./word-style";

export type CardLetters = Pick<SettingsV1, "livingText" | "wordStyle" | "typingFx" | "letterEffect" | "letterTattoo" | "highContrastWords">;

/** One shared pair of effect layers for the current offer, including its two commands. */
export function cardTyping(root: HTMLElement, seat: number, read: () => Partial<CardLetters>) {
  const doc = root.ownerDocument;
  const bar = createLivingBar();
  const board = createLetterStrikes(root, null);
  const style = () => read().highContrastWords ? "classic" : read().wordStyle ?? "classic";
  const tattoo = () => read().highContrastWords ? "none" : read().letterTattoo ?? "none";
  const effect = () => read().letterEffect ?? "fly-up";
  const strength = () => read().typingFx ?? "full";
  const flight = createWordFlight(root, strength, effect, style, undefined, tattoo);
  const live: LivingFrame = { kind:"still", effects:"full", reduced:false, key:"", text:"", typed:0, active:true, clock:0, now:0 };
  const words: ReturnType<typeof makeWord>[] = [];
  let serial = 0, wrongAt = -Infinity;
  let lastEffect = effect();
  board.prepare(lastEffect);

  function makeWord(box: HTMLElement, text: string, index: number, command: boolean) {
    const key = "card-" + index, living = new LivingWord(index);
    const letters = Array.from(text, ch => {
      const node = doc.createElement("span");
      node.className = "ic-bq__letter";
      node.dataset.letter = node.textContent = ch;
      const ink = doc.createElement("canvas");
      ink.className = "ic-word-ink";
      ink.hidden = true;
      node.append(ink);
      return { node, ink };
    });
    box.replaceChildren(...letters.map(l => l.node));
    box.setAttribute("aria-label", text);
    const face = { em:0, spacing:0, base:0, font:"", epoch:-1 };
    let layout = "";
    function measure(layoutKey: string) {
      if (layout === layoutKey) return;
      layout = layoutKey;
      box.dataset.wordStyle = style();
      void loadWordFace(doc, style());
      const css = doc.defaultView!.getComputedStyle(box);
      const em = face.em = parseFloat(css.fontSize) || 24;
      face.spacing = parseFloat(css.letterSpacing) || 0;
      face.font = (css.fontWeight || "700") + " " + em + "px " + css.fontFamily;
      face.epoch = wordInkCache.epoch;
      const ctx = board.canvas.getContext("2d");
      if (ctx) ctx.font = face.font;
      const m = ctx?.measureText("x");
      face.base = m?.fontBoundingBoxAscent ? (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 : em * .36;
      const page = doc.documentElement;
      const outline = lightInkStyle(style()) && page.dataset.family === "light" ? page.style.getPropertyValue("--ink") : undefined;
      letters.forEach(({ ink }, i) => {
        living.room(i, inkRoom(ctx, face.font, em, face.spacing, text[i]!));
        ink.hidden = !drawWordInk(ink, text[i]!, style(), em, "dorm", tattoo(), i, outline);
      });
    }
    return { box, text, key, living, letters, measure, face, command };
  }

  function cancel(prefix: string) {
    wrongAt = -Infinity;
    for (const w of words) {
      const from = w.text.startsWith(prefix) ? prefix.length : 0;
      board.pool.cancel(w.key, 0, from);
      flight.cancel(w.key, 0, from);
    }
  }

  return {
    add(box: HTMLElement, text: string, command = false) { words.push(makeWord(box, text, words.length, command)); },
    cancel,
    wrong() { wrongAt = live.now; },
    // Capture before the command can remove the offer, including the last letter.
    hit(prefix: string, renew: boolean) {
      cancel(prefix);
      bar.key = live.now;
      const i = prefix.length - 1, chosen = effect();
      const calm = live.reduced || strength() === "off";
      for (const { text, box, key, letters, face, command } of words) {
        if (!text.startsWith(prefix) || (command && text === "renew" && !renew)) continue;
        const node = letters[i]!.node;
        const complete = prefix === text;
        if (isStrike(chosen)) {
          const hit = board.pool.trigger(key, 0, i, text[i]!, chosen, complete, live.now, strength() === "soft", calm);
          const rect = node.getBoundingClientRect();
          hit.x = rect.left + (rect.width - face.spacing) / 2;
          hit.y = rect.top + rect.height / 2;
          hit.em = face.em; hit.font = face.font; hit.base = face.base; hit.outline = face.em * .12;
        } else {
          flight.capture({ seat, key, generation:0, actionId:++serial, letterIndex:i, text:text[i]!, complete, direction:"attack" },
            box, [node], live.now, calm);
        }
      }
    },
    frame(now: number, prefix: string, reduced: boolean, renew: boolean, layout: string) {
      const settings = read();
      live.now = live.clock = now;
      live.effects = strength();
      live.reduced = reduced || !!settings.highContrastWords;
      live.kind = settings.livingText ?? "breath";
      if (lastEffect !== effect()) board.prepare(lastEffect = effect());
      board.begin(now, live.effects, live.reduced);
      const layoutKey = [layout, style(), tattoo(), wordInkCache.epoch, doc.documentElement.dataset.family, doc.documentElement.style.getPropertyValue("--ic-text-scale")].join("/");
      for (const w of words) {
        const { living, key, text, box, face, letters } = w;
        const match = text.startsWith(prefix) && (!w.command || text !== "renew" || renew);
        const typed = match ? prefix.length : 0;
        const error = !w.command && match && now - wrongAt < 120;
        w.measure(layoutKey);
        live.key = key; live.text = text; live.typed = typed; live.active = match;
        living.sample(live, bar);
        living.paintInk(box, live, face);
        box.style.transform = poseCss(living.block) || "none";
        for (let i = 0; i < letters.length; i++) {
          const { node, ink } = letters[i]!;
          const done = i < typed, next = match && i === typed;
          const hit = done ? board.pool.at(key, 0, i) : undefined;
          if (hit) hit.shown = true;
          node.classList.toggle("is-done", done);
          node.classList.toggle("is-next", next);
          node.classList.toggle("is-error", next && error);
          node.classList.toggle("has-word-ink", !ink.hidden && !done && !next);
          node.style.visibility = strikeOwns(hit) ? "hidden" : "visible";
          const pose = living.letters[i];
          const shake = next && error && !live.reduced && live.effects !== "off" ? refuse(now - wrongAt) : 0;
          living.paintTransform(node, i, shake ? "translateX(" + shake + "em)" : (pose && poseCss(pose)) || "none");
          node.style.filter = pose ? lightCss(pose) : "none";
        }
        flight.protect(key, 0, text, typed, letters[typed]?.node);
      }
      board.paint(now);
      flight.paint(now, live.reduced);
    },
    dispose() { board.dispose(); flight.dispose(); },
  };
}
