import type { CardLetters } from "./card-typing";
import { installStyle, node } from "./learning-frame";
import { createLetterStrikes, isStrike, strikeOwns } from "./letter-strike";
import { createLivingBar, lightCss, LIVING, LivingWord, poseCss, type LivingFrame } from "./living-text";
import { createWordFlight } from "./word-flight";
import { drawWordInk, loadWordFace, wordInkCache } from "./word-style";
import { createCasket } from "./review-casket/player";
import { REVIEW_CSS } from "./styles/review-css";

export const PANEL_CSS = REVIEW_CSS;
const UI = "/assets/immortality-cultivation/ui/";

/** The painted petal follows a quadratic arc and lands before the shortest answer hold. */
function gather(flock: HTMLElement, word: HTMLElement, target: HTMLElement) {
  if (!flock.animate) return;
  const start = word.getBoundingClientRect(), end = target.getBoundingClientRect();
  const origin = flock.getBoundingClientRect();
  const unit = start.height / 230;
  for (let i = 0; i < 16; i++) {
    const petal = node(flock.ownerDocument, "i", "ic-lpanel__mote");
    const size = (46 + i * 37 % 42) * Math.max(unit, .58);
    petal.style.width = size + "px";
    const x = start.left + start.width * ((i * .618) % 1);
    const y = start.top + start.height * (.35 + .45 * (i * .37 % 1));
    const cx = x + (end.left - x) * .42, cy = y - start.height * (.5 + i * .37 % .75);
    flock.append(petal);
    const frames = Array.from({ length: 13 }, (_, j) => {
      const t = j / 12, s = 1 - t;
      const px = s*s*x + 2*s*t*cx + t*t*end.left - origin.left - size/2;
      const py = s*s*y + 2*s*t*cy + t*t*end.top - origin.top - size/2;
      return { transform: `translate(${px}px,${py}px) rotate(${t*95}deg) scale(${1.16-.64*t})`, opacity: j === 0 || j === 12 ? 0 : 1 };
    });
    petal.animate(frames, { delay: i*10, duration: 420 + i*12, easing:"cubic-bezier(.3,.05,.5,1)", fill:"both" })
      .onfinish = () => petal.remove();
  }
}

export function panelBox(host: HTMLElement, label: string) {
  const doc = host.ownerDocument;
  installStyle(doc, "ic-panel-style", PANEL_CSS);
  const div = (name: string) => node(doc, "div", "ic-lpanel__" + name);
  const root = node(doc, "div", "ic-lpanel");
  root.hidden = true;
  root.tabIndex = -1;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", label);
  root.setAttribute("aria-describedby", "review-step review-title review-clue");
  const control = (name: string, tier: "primary" | "secondary") => {
    const button = node(doc, "button", "ic-lpanel__" + name);
    button.type = "button";
    button.dataset.tier = tier;
    return button;
  };
  // Keep layout and controls ready, but leave every image sourceless until a real question.
  const scene = div("scene"), art = div("art"), flock = div("flock");
  scene.setAttribute("aria-hidden", "true");
  flock.setAttribute("aria-hidden", "true");
  const chest = createCasket(scene);
  const cloud = node(doc, "img", "ic-lpanel__cloud"), crane = node(doc, "img", "ic-lpanel__crane");
  cloud.alt = crane.alt = "";
  function openArt(still: boolean) {
    chest.open(still);
    cloud.fetchPriority = crane.fetchPriority = "low";
    if (!cloud.src || (cloud.complete && !cloud.naturalWidth)) cloud.src = UI + "review/cloud-b.png";
    if (!crane.src || (crane.complete && !crane.naturalWidth)) crane.src = UI + "review/crane.png";
  }
  const stage = div("stage"), head = div("head"), clue = div("clue"), hint = div("hint");
  const box = {
    root, stage, chest, openArt, title: node(doc, "h2", "ic-lpanel__title"),
    step: div("step"), purse: div("purse"), word: div("word"), ipa: div("ipa"), mean: div("mean"),
    choices: div("choices"), answer: div("answer"), result: div("result"),
    listen: control("listen", "secondary"), submit: control("submit", "primary"), close: control("close", "secondary"),
    actions: div("actions"), keys: div("keys"),
    light(on: boolean | null, still: boolean) {
      root.classList.toggle("is-lit", on === true);
      chest.light(on === null ? 0 : on ? 1 : -.09);
      flock.replaceChildren();
      if (on && !still) gather(flock, box.word, chest.target);
    },
    balance(gold: number | undefined) {
      box.purse.hidden = gold === undefined;
      box.purse.textContent = gold === undefined ? "" : String(gold);
      box.purse.setAttribute("aria-label", (box.purse.textContent || "0") + " Gold");
    },
  };
  box.step.id = "review-step";
  box.title.id = "review-title";
  clue.id = "review-clue";
  clue.setAttribute("aria-live", "polite");
  clue.setAttribute("aria-atomic", "true");
  box.title.setAttribute("aria-live", "polite");
  box.mean.lang = "vi";
  box.result.setAttribute("role", "status");
  box.answer.setAttribute("role", "status");
  box.answer.setAttribute("aria-atomic", "true");
  head.append(box.step, box.title, box.purse);
  hint.append(box.mean, box.ipa);
  clue.append(box.word, hint);
  stage.append(head, clue, box.listen, box.answer, box.choices, box.result, box.actions);
  art.append(cloud, crane, stage);
  root.append(scene, div("mist"), art, flock);
  host.append(root);
  return box;
}

/** Only the slot count and visible text cross this boundary. Never measure unentered letters. */
export function reviewTyping(root: HTMLElement, box: HTMLElement, length: number, seat: number,
  read: () => Partial<CardLetters>, reduced: () => boolean, display = false) {
  const doc = box.ownerDocument;
  const board = createLetterStrikes(root, null);
  const effect = () => read().letterEffect ?? "fly-up";
  const style = () => read().highContrastWords ? "classic" : read().wordStyle ?? "classic";
  const tattoo = () => read().highContrastWords ? "none" : read().letterTattoo ?? "none";
  const strength = () => read().typingFx ?? "full";
  const flight = createWordFlight(root, strength, effect, style, undefined, tattoo);
  const bar = createLivingBar();
  const slots = Array.from({ length }, (_, i) => {
    const slot = node(doc, "span", "ic-bq__letter");
    slot.style.setProperty("--delay-r", 30 * i + "ms");
    return slot;
  });
  const petals = display ? [] : slots.map(() => node(doc, "i", "ic-lpanel__petal"));
  const glyphs = slots.map((slot, i) => {
    const glyph = doc.createTextNode("");
    slot.append(glyph);
    if (!display) slot.append(petals[i]!);
    return glyph;
  });
  const inks: HTMLCanvasElement[] = [];
  // The shared engine owns eight poses per word. Longer reviews use consecutive runs on one baseline.
  box.replaceChildren();
  const runs = Array.from({ length: Math.ceil(length / LIVING.letters) }, (_, k) => {
    const start = k * LIVING.letters;
    const element = length <= LIVING.letters ? box : node(doc, "span", "ic-lpanel__run");
    element.append(...slots.slice(start, start + LIVING.letters));
    if (element !== box) box.append(element);
    const live: LivingFrame = { kind:"still", effects:"full", reduced:false, key:"review", text:"", typed:-1, active:true, clock:0, now:0 };
    return { start, element, live, living:new LivingWord(k) };
  });
  if (!display) box.setAttribute("aria-label", "Your answer, " + length + " letters");
  let chosen = effect();
  if (!display) board.prepare(chosen);
  let serial = 0, drawn = 0, layout = "", paintedCount = 0, text = "";
  const face = { em:0, spacing:0, base:0, font:"", epoch:-1, review:true };
  const ctx = board.canvas.getContext("2d");
  const view = doc.defaultView!;

  function measure() {
    box.dataset.wordStyle = style();
    void loadWordFace(doc, style());
    if (!view) return;
    const css = view.getComputedStyle(box);
    const font = (em: number) => (css.fontWeight || "700") + " " + em + "px " + css.fontFamily;
    const unit = Math.min(view.innerHeight / 1080, view.innerWidth / 1920);
    const scale = parseFloat(doc.documentElement.style.getPropertyValue("--ic-text-scale")) || 1;
    if (ctx) ctx.font = font(100);
    let width = 0;
    for (let i = 0; i < length; i++) {
      const advance = i < text.length ? (ctx?.measureText(text[i]!).width ?? 60) / 100 + .068 : .66;
      slots[i]!.style.width = advance + "em";
      width += advance;
    }
    const em = unit * Math.min(242, 234 * scale, 832 / Math.max(width, length * .66));
    box.style.fontSize = em + "px";
    if (em !== face.em || face.font !== font(em) || face.epoch !== wordInkCache.epoch) paintedCount = 0;
    face.em = em;
    face.font = font(em);
    face.epoch = wordInkCache.epoch;
    if (ctx) ctx.font = face.font;
    const m = ctx?.measureText("x");
    face.base = m?.fontBoundingBoxAscent ? (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 : em * .36;
  }

  return {
    update(typed: string) {
      if (typed === text && face.em) return;
      const from = Math.min(text.length, typed.length);
      board.pool.cancel("review", 0, from);
      flight.cancel("review", 0, from);
      drawn = display ? typed.length : Math.min(from, drawn);
      paintedCount = Math.min(from, paintedCount);
      for (let i = from; i < Math.max(typed.length, text.length); i++) {
        const slot = slots[i]!;
        glyphs[i]!.textContent = slot.dataset.letter = typed[i] ?? "";
        inks[i]?.remove();
        slot.classList.toggle("has-word-ink", false);
        slot.style.visibility = "";
      }
      text = typed;
      if (display) box.setAttribute("aria-label", typed);
      else {
        for (let i = 0; i < petals.length; i++) {
          petals[i]!.hidden = i < typed.length;
          petals[i]!.classList.toggle("here", i === typed.length);
        }
        box.setAttribute("aria-label", "Your answer, " + (typed || "empty") + ", " + typed.length + " of " + length);
      }
      for (const run of runs) run.live.text = text.slice(run.start, run.start + LIVING.letters);
      measure();
    },
    frame(now: number) {
      const settings = read(), calm = reduced() || !!settings.highContrastWords, fx = strength();
      const key = [style(),tattoo(),wordInkCache.epoch,view.innerHeight,view.innerWidth,
        doc.documentElement.style.getPropertyValue("--ic-text-scale")].join("/");
      if (layout !== key) {
        layout = key;
        measure();
        paintedCount = 0;
      }
      for (; paintedCount < text.length; paintedCount++) {
        const i = paintedCount, slot = slots[i]!;
        const ink = inks[i] ??= node(doc, "canvas", "ic-word-ink");
        const painted = drawWordInk(ink, text[i]!, style(), face.em, "lit", tattoo(), i);
        slot.classList.toggle("has-word-ink", painted);
        if (painted && ink.parentNode !== slot) slot.append(ink);
        if (!painted) ink.remove();
      }
      if (!display && chosen !== effect()) board.prepare(chosen = effect());
      for (; drawn < text.length; drawn++) {
        bar.key = now;
        const slot = slots[drawn]!, ch = text[drawn]!;
        if (isStrike(chosen)) {
          const hit = board.pool.trigger("review", 0, drawn, ch, chosen, false, now, fx === "soft", calm || fx === "off");
          const r = slot.getBoundingClientRect();
          hit.x = r.left + r.width / 2; hit.y = r.top + r.height / 2;
          hit.em = face.em; hit.font = face.font; hit.base = face.base; hit.outline = face.em * .12;
        } else {
          flight.capture({seat, key:"review", generation:0, actionId:++serial, letterIndex:drawn, text:ch,
            complete:false, direction:"attack"}, box, [slot], now, calm);
        }
      }
      board.begin(now, fx, calm);
      for (const { start, element, live, living } of runs) {
        live.now = live.clock = now;
        live.kind = settings.livingText ?? "breath";
        live.typed = live.kind === "spirit" ? 0 : -1;
        live.active = live.kind !== "spirit" || live.text.length > 1;
        live.effects = fx;
        live.reduced = calm;
        living.sample(live, bar);
        living.paintInk(element, live, face);
        element.style.transform = poseCss(living.block) || "none";
        for (let i = 0; i < LIVING.letters && start + i < slots.length; i++) {
          const slot = slots[start+i]!, pose = living.letters[i]!;
          const hit = board.pool.at("review", 0, start+i);
          if (hit) hit.shown = true;
          slot.style.visibility = strikeOwns(hit) ? "hidden" : "visible";
          living.paintTransform(slot, i, poseCss(pose) || "none");
          slot.style.filter = lightCss(pose);
        }
      }
      board.paint(now);
      flight.paint(now, calm);
    },
    dispose() {
      board.dispose(); flight.dispose();
      box.replaceChildren();
      box.removeAttribute("aria-label");
      box.style.transform = "";
      box.classList.toggle("has-beat", false);
      box.classList.toggle("has-ember", false);
    },
  };
}
