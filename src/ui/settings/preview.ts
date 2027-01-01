import { createWordFlight } from "../word-flight";
import { createWordPreview, installWordStyles, loadWordFace, wordInkCache } from "../word-style";
import { LETTER_EFFECT_MODULES } from "../word-fx-effect";
import { calmInk, createLetterStrikes, isStrike, strikeOwns, TYPED_INK, type LetterStrikes } from "../letter-strike";
import { createLivingBar, lightCss, LivingWord, poseCss, type LivingFrame } from "../living-text";
import { motionReduced } from "../skin";
import { WORD_ELEMENTS, type SettingsV1, type LetterEffectSetting } from "../../app/storage";

export const PREVIEW = { word: "spirit", size: 48, loopMs: 3000, waitMs: 1000, keyMs: 165 } as const;
/** Letters typed `ms` into one round: a wait to watch the living text, then about six keys a second. */
export const previewTyped = (ms: number): number => ms < PREVIEW.waitMs ? 0 : Math.min(PREVIEW.word.length, Math.floor((ms - PREVIEW.waitMs) / PREVIEW.keyMs) + 1);

function setStyle(node: HTMLElement, property: string, value: string): void {
  if (node.style.getPropertyValue(property) !== value) node.style.setProperty(property, value);
}

export function wordPreview(veil: HTMLElement, initial: SettingsV1, onLetterDeparture?: (effect: LetterEffectSetting) => void) {
  const doc = veil.ownerDocument;
  installWordStyles(doc);
  const now = () => performance.now();
  let current = initial, voiced = true;
  let previewEffect: LetterEffectSetting = "fly-up", previewId = 0, raf = 0;
  let strikes: LetterStrikes | undefined;
  let elementStage: HTMLElement | undefined;
  let soul: ReturnType<typeof import("../soul-strike").createStrikes> | undefined;
  const sound = (effect: LetterEffectSetting) => { if (voiced) onLetterDeparture?.(effect); };
  // Reward cards keep their one-shot sample at full strength; Settings follows every choice.
  let looping = false;
  const style = () => looping && current.highContrastWords ? "classic" : current.wordStyle;
  const tattoo = () => looping && current.highContrastWords ? "none" : current.letterTattoo;
  const previewFlight = createWordFlight(veil, () => looping ? current.typingFx : "full", () => previewEffect, style, sound, tattoo);
  const reduced = () => motionReduced(doc.documentElement);
  const stopPreview = (): void => {
    if (raf) doc.defaultView!.cancelAnimationFrame(raf);
    raf = 0;
    strikes?.dispose(); strikes = undefined;
    elementStage?.remove(); elementStage = undefined;
    soul?.dispose(); soul = undefined;
    previewFlight.cancel("preview",previewId,0); previewFlight.paint(now(),true);
  };
  const capture = (word: HTMLElement, letter: HTMLElement, i: number, text: string, at: number): void =>
    previewFlight.capture({key:"preview",seat:0,generation:previewId,actionId:i,letterIndex:i,text,complete:looping && i === PREVIEW.word.length - 1,direction:"attack"},word,[letter],at,reduced());

  /** One pass over "blade", for the reward cards. */
  const playOnce = (word: HTMLElement, retain: boolean): void => {
    if (isStrike(previewEffect)) return;
    const letters = [...word.children] as HTMLElement[], start = now(), length = LETTER_EFFECT_MODULES[previewEffect].duration;
    let typed = 0;
    const frame = (): void => {
      if (!word.isConnected) { stopPreview(); return; }
      const at = now();
      while (typed < letters.length && at - start >= typed * 110) {
        const i = typed++;
        capture(word, letters[i]!, i, "blade"[i]!, at);
        if (!retain) letters[i]!.style.visibility = "hidden";
      }
      previewFlight.paint(at,reduced());
      if (at - start < Math.max(1200, (letters.length - 1) * 110 + length + 80)) raf = doc.defaultView!.requestAnimationFrame(frame);
      else { letters.forEach(letter => {letter.style.visibility="visible";}); stopPreview(); }
    };
    raf = doc.defaultView!.requestAnimationFrame(frame);
  };

  /** "spirit" lives, is typed and comes back every three seconds, with the choices as the match would draw them. */
  const playLoop = (stage: HTMLElement, word: HTMLElement): void => {
    const letters = [...word.children] as HTMLElement[], text = PREVIEW.word, struck = isStrike(previewEffect) ? previewEffect : null;
    const board = createLetterStrikes(stage, word);
    strikes = board;
    board.prepare(previewEffect);
    const living = new LivingWord(), bar = createLivingBar(), start = now();
    const face = doc.defaultView!.getComputedStyle(word), em = parseFloat(face.fontSize) || PREVIEW.size, spacing = parseFloat(face.letterSpacing) || 0;
    const ink = { em, spacing, font: `${face.fontWeight} ${em}px ${face.fontFamily}`, base: em * .36, epoch: -1 };
    bar.start = start;
    const effects = current.typingFx;
    const live: LivingFrame = { kind: current.highContrastWords ? "still" : current.livingText, effects, reduced: false, key: "preview", text, typed: 0, active: true, clock: start, now: start };
    let typed = 0, round = 0;
    const frame = (): void => {
      if (!word.isConnected) { stopPreview(); return; }
      const at = now(), age = at - start, calm = reduced() || current.motion === "reduce";
      if (Math.floor(age / PREVIEW.loopMs) !== round) {
        round = Math.floor(age / PREVIEW.loopMs);
        voiced = false; // heard once, then the loop stays silent
        typed = 0; previewId += 1;
      }
      const calmStrike = calm || current.highContrastWords;
      board.begin(at, effects, calmStrike);
      const goal = previewTyped(age % PREVIEW.loopMs);
      while (typed < goal) {
        const i = typed++;
        bar.key = at;
        if (struck) {
          const hit = board.pool.trigger("preview", previewId, i, text[i]!, struck, i === text.length - 1, at, effects === "soft", calmStrike || effects === "off");
          const box = letters[i]!.getBoundingClientRect(), p = living.letters[i]!;
          hit.x = box.left + (box.width - spacing) / 2 - (p.x + living.block.x) * em; hit.y = box.top + box.height / 2 - (p.y + living.block.y) * em;
          hit.em = em; hit.font = `${face.fontWeight} ${em}px ${face.fontFamily}`; hit.base = em * .36; hit.outline = 4;
          const g = board.canvas.getContext("2d");
          if (g) { g.font = hit.font; const m = g.measureText("x"); if (m.fontBoundingBoxAscent) hit.base = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2; }
          if (effects !== "off") sound(struck);
        } else capture(word, letters[i]!, i, text[i]!, at);
      }
      live.reduced = calm; live.typed = typed; live.clock = live.now = at;
      living.sample(live, bar);
      if (ink.epoch !== wordInkCache.epoch) {
        ink.epoch = wordInkCache.epoch;
        const ctx = board.canvas.getContext("2d");
        if (ctx) {
          ctx.font = ink.font;
          const m = ctx.measureText("x");
          if (m.fontBoundingBoxAscent) ink.base = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
        }
      }
      living.paintInk(word, live, ink);
      setStyle(word, "transform", living.block.x === 0 && living.block.y === 0 ? "none" : `translate(${living.block.x}em, ${living.block.y}em)`);
      for (let i = 0; i < letters.length; i++) {
        const letter = letters[i]!;
        const done = i < typed, hit = done && struck ? board.pool.at("preview", previewId, i) : undefined;
        if (hit) hit.shown = true;
        const flying = done && !struck && previewFlight.ownsLetter("preview", previewId, i, at);
        setStyle(letter, "visibility", flying || strikeOwns(hit) ? "hidden" : "visible");
        setStyle(letter, "color", done ? hit?.calm && !current.highContrastWords ? calmInk(at - hit.start) : TYPED_INK : "");
        letter.classList.toggle("is-next", i === typed);
        letter.classList.toggle("is-done", done);
        living.paintTransform(letter, i, poseCss(living.letters[i]!) || "none");
        setStyle(letter, "filter", lightCss(living.letters[i]!));
      }
      previewFlight.protect("preview", previewId, text, typed, letters[typed]);
      const origin = stage.getBoundingClientRect();
      board.paint(at, origin.left, origin.top);
      // Flights use viewport coordinates, outside the stage's overflow clip.
      previewFlight.paint(at,calm, () => [{ x:0, y:0, w:doc.defaultView!.innerWidth, h:origin.top }]);
      raf = doc.defaultView!.requestAnimationFrame(frame);
    };
    raf = doc.defaultView!.requestAnimationFrame(frame);
  };

  // Keep combat art out of the initial menu bundle. A tab change may beat the import.
  async function showElement(card: HTMLElement, settings: SettingsV1) {
    stopPreview();
    const stage = elementStage = doc.createElement("div");
    stage.className = "ic-word-stage";
    stage.setAttribute("aria-hidden", "true");
    card.append(stage);
    let module: typeof import("../soul-strike");
    try {
      module = await import("../soul-strike");
    } catch (error) {
      // A late failure belongs only to the stage that requested the module.
      if (elementStage === stage) { stage.remove(); elementStage = undefined; }
      console.warn("Word element preview unavailable", error);
      return;
    }
    if (elementStage !== stage || !stage.isConnected) return;
    const { createStrikes, SOUL_FACE, face, flash } = module;
    void loadWordFace(doc, SOUL_FACE);
    const word = doc.createElement("span"), em = 38, text = PREVIEW.word;
    word.className = "ic-word-preview";
    word.style.font = face.weight + ' ' + em + 'px "' + face.family + '"';
    word.style.position = "relative";
    const letters = [...text].map(char => {
      const letter = doc.createElement("span");
      letter.className = "ic-bq__letter";
      letter.textContent = char;
      word.append(letter);
      return letter;
    });
    stage.append(word);
    const start = now();
    let typed = 0, round = -1, lastKey = -Infinity;
    function frame() {
      if (!stage.isConnected) { stopPreview(); return; }
      const at = now(), age = at - start, next = Math.floor(age / PREVIEW.loopMs);
      const calm = reduced() || settings.motion === "reduce" || settings.typingFx === "off";
      if (next !== round) {
        if (settings.wordElement === "random") { soul?.dispose(); soul = undefined; }
        round = next;
        typed = 0;
      }
      const element = settings.wordElement === "random" ? WORD_ELEMENTS[round % WORD_ELEMENTS.length]! : settings.wordElement;
      if (stage.dataset.element !== element) stage.dataset.element = element;
      if (calm) { soul?.dispose(); soul = undefined; }
      else soul ??= createStrikes(stage, element);
      const goal = previewTyped(age % PREVIEW.loopMs);
      while (typed < goal) {
        const i = typed++, last = typed === text.length;
        lastKey = at;
        if (!soul) continue;
        // Local CSS pixels keep the canvas aligned even inside a scaled settings sheet.
        const centre = word.offsetWidth / 2;
        const offset = (l: HTMLElement) => (l.offsetLeft + l.offsetWidth / 2 - centre) / em;
        const hit = soul.pool.trigger(round, i, text[i]!, offset(letters[i]!), null, last);
        hit.em = em;
        hit.x = word.offsetLeft + centre + hit.offset * em;
        hit.y = word.offsetTop + word.offsetHeight / 2;
        if (last) {
          hit.word = text;
          hit.wide = word.offsetWidth / em;
          letters.forEach((letter, j) => { hit.offsets[j] = offset(letter); });
        }
      }
      soul?.render(null, null, at, false, false);
      letters.forEach((letter, i) => {
        const hit = soul?.pool.at(round, i);
        const owned = !!soul && (typed === text.length || (hit && (hit.pose.scale !== 1 || hit.pose.flash > 0)));
        const lit = calm && i === typed - 1 && at - lastKey < 120;
        letter.classList.toggle("is-next", i === typed);
        letter.classList.toggle("is-done", i < typed);
        setStyle(letter, "visibility", owned ? "hidden" : "visible");
        setStyle(letter, "color", lit || (!calm && i < typed) ? flash[element] : "");
        setStyle(letter, "filter", lit ? "brightness(1.6)" : "");
      });
      raf = doc.defaultView!.requestAnimationFrame(frame);
    }
    raf = doc.defaultView!.requestAnimationFrame(frame);
  }

  return {
    showElement,
    show(card: HTMLElement, settings: SettingsV1, retain = false) {
      stopPreview();
      current = settings; looping = !retain; voiced = true;
      previewEffect = settings.letterEffect; previewId += 1;
      if (retain) {
        const word = createWordPreview(doc, current.wordStyle, current.letterTattoo);
        card.append(word);
        if (!reduced() && current.motion !== "reduce") playOnce(word, true);
        return;
      }
      const stage = doc.createElement("div");
      stage.className = "ic-word-stage";
      const word = createWordPreview(doc, style(), tattoo(), PREVIEW.word, PREVIEW.size);
      stage.append(word);
      card.append(stage);
      playLoop(stage, word);
    },
    stop: stopPreview,
    dispose() { stopPreview(); previewFlight.dispose(); },
  };
}
