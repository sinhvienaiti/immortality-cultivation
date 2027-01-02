/** The quiet row over the line and the light behind the line: flow, ink, one goal. Listens to the run, computes nothing of its own. */
import { PAGES } from "../data/treasures";
import { CHASE, CHEST, FLEE, FLOW, GIFT, SURGE, TRAP } from "../rules";
import type { Engine, EngineEvent } from "../sim/engine";
import { flowTier, nextGoal, type Goal } from "../sim/reward";
import { wpmOf } from "../sim/score";
import type { Options } from "../store";
import { el, setText } from "./dom";
import { percentText, pointsText, speedText, unitName } from "./units";

const STREAKS = 5;
/** Reading speed for the vessel's size before the player has a usual one. */
const FIRST_WPM = 40;
/** A Zen page has no end to measure by. */
const ZEN_LETTERS = 300;
const FLASH_MS = 1500;
const count = (n: number, one: string, many: string) => n + " " + (n === 1 ? one : many);

export function goalText(goal: Goal): string {
  if (goal.kind === "page") return count(goal.left, "word", "words") + " to the " + PAGES[goal.page]!.name;
  if (goal.kind === "flow") return count(goal.left, "clean word", "clean words") + " to flow ×" + goal.x;
  return "Every Scripture Page is open";
}

export class Meter {
  private readonly left = el("strong", "sa-left");
  private readonly leftLabel = el("span", "sa-label");
  private readonly flowLabel = el("span", "sa-label", "flow");
  private readonly flow = el("strong");
  private readonly points = el("strong");
  private readonly pointsLabel = el("span", "sa-label");
  /** Points the road has just given. */
  private readonly gain = el("span", "sa-loss");
  private readonly scoreCell = el("div", "sa-cell sa-score", this.points, this.pointsLabel, this.gain);
  private best: number | null = null;
  private readonly ink = el("strong");
  private readonly inkBar = el("i");
  private readonly vessel = el("div", "sa-vessel", this.inkBar);
  /** What is left of the page, as a bar. */
  private readonly leftBar = el("i");
  private readonly leftRail = el("div", "sa-vessel sa-rail", this.leftBar);
  private readonly speed = el("strong");
  private readonly speedLabel = el("span", "sa-label");
  private readonly speedCell = el("div", "sa-cell sa-live", this.speed, this.speedLabel);
  private readonly accuracy = el("strong");
  private readonly accuracyCell = el("div", "sa-cell sa-live sa-live-accuracy", this.accuracy);
  private readonly wordSpeed = el("strong", "sa-word-speed");
  private readonly wordLabel = el("span", "sa-label");
  private readonly wordCell = el("div", "sa-cell sa-live sa-live-word", this.wordSpeed, this.wordLabel);
  /** Active time at each space, starting at the first key. */
  private readonly boundaries: number[] = [0];
  private flash = false;
  /** Half seconds of the run: the speed is written once in each. */
  private beat = -1;
  private readonly gourdLabel = el("span", "sa-label", "drink");
  private readonly gourd = el("div", "sa-cell sa-gourd", el("kbd", "", "Ctrl"), this.gourdLabel);
  /** The second a foe has just taken. */
  private readonly loss = el("span", "sa-loss", "−1s");
  private readonly gap = el("strong");
  private readonly gapLabel = el("span", "sa-label");
  private readonly road = el("i");
  /** Metres a trap or a foe has just cost. */
  private readonly slip = el("span", "sa-loss");
  private readonly chase = el("div", "sa-cell sa-chase", this.gap, this.gapLabel, this.slip, el("span", "sa-road", this.road));
  private readonly goal = el("p", "sa-goal");
  private readonly leftCell = el("div", "sa-cell", this.left, this.leftLabel, this.loss);
  private readonly flowCell = el("div", "sa-cell sa-flow", this.flow, this.flowLabel);
  private readonly inkCell = el("div", "sa-cell sa-ink", this.ink, el("span", "sa-label", "ink"));
  readonly root = el("header", "sa-hud",
    this.leftCell, this.scoreCell,
    this.speedCell, this.accuracyCell, this.wordCell,
    this.flowCell,
    this.inkCell,
    this.goal, this.gourd, this.chase, this.vessel, this.leftRail);
  readonly aura = el("div", "sa-aura", el("div", "sa-aura-flow"), el("div", "sa-aura-surge"));
  /** Over the page: the ink that runs from a word to the vessel. */
  readonly streaks = el("div", "sa-streaks", ...Array.from({ length: STREAKS }, () => el("i")));
  private next = 0;
  private full = 1;
  private start = 1;
  private engine!: Engine;
  private lifetime = 0;

  constructor(private readonly app: HTMLElement) {
    this.aura.setAttribute("aria-hidden", "true");
    this.streaks.setAttribute("aria-hidden", "true");
  }

  /** Which of the numbers are on the page. */
  live(shown: Pick<Options, "liveSpeed" | "liveAccuracy" | "wordSpeed" | "showLeft" | "leftStyle" | "showScore" | "showFlow" | "showInk" | "showGoal">): void {
    this.speedCell.hidden = !shown.liveSpeed;
    this.accuracyCell.hidden = !shown.liveAccuracy;
    this.wordCell.hidden = !shown.wordSpeed;
    this.flash = shown.leftStyle === "flash";
    this.leftCell.hidden = !shown.showLeft || shown.leftStyle === "bar";
    this.leftRail.hidden = !shown.showLeft || shown.leftStyle === "number" || this.flash;
    this.scoreCell.hidden = !shown.showScore;
    this.flowCell.hidden = !shown.showFlow;
    this.inkCell.hidden = this.vessel.hidden = !shown.showInk;
    this.goal.hidden = !shown.showGoal;
    setText(this.speedLabel, unitName().toLowerCase());
    setText(this.wordLabel, "last word · " + unitName().toLowerCase());
    this.beat = -1;
  }

  /** `best`: the score to beat on this page. */
  begin(engine: Engine, lifetime: number, best: number | null): void {
    this.engine = engine;
    this.best = best;
    this.boundaries.length = 1;
    this.beat = -1;
    const flee = engine.config.flee !== undefined;
    this.gourd.hidden = engine.config.chase !== true;
    this.chase.hidden = this.gourd.hidden && !flee;
    setText(this.gapLabel, flee ? "m ahead of the swordsman" : "m to the bandit");
    this.start = engine.gapM;
    this.lifetime = lifetime;
    const { config } = engine;
    const letters = config.mode === "zen" ? ZEN_LETTERS : config.mode === "time" ? ((config.usual ?? FIRST_WPM) * 5 * config.size) / 60 : config.words.reduce((sum, word) => sum + word.length + 1, 0);
    // A full vessel is about what the best chest asks for.
    this.full = letters * CHEST.ratio[CHEST.ratio.length - 1]!;
    this.paint();
  }

  /** The time is nearly up: the seconds left beat once in the colour of a warning. */
  warn(): void {
    const from = { color: "var(--wrong)", transform: "scale(1.35)" };
    this.left.animate([from, { ...from, offset: 0.5 }, {}], { duration: 900, easing: "ease-out" });
  }

  /** Every frame; each text is written only when it changes. */
  paint(): void {
    const { engine } = this;
    const time = engine.config.mode === "time";
    const zen = engine.config.mode === "zen";
    const { index, activeMs } = engine;
    const moved = index !== this.boundaries.length - 1;
    if (moved) {
      if (index < this.boundaries.length) this.boundaries.length = index + 1;
      else this.boundaries[index] = activeMs;
    }
    if (!this.wordCell.hidden && (moved || this.beat < 0)) {
      const word = engine.words[index - 1];
      const ms = index === 0 ? 0 : this.boundaries[index]! - this.boundaries[index - 1]!;
      this.wordCell.style.visibility = ms > 0 ? "" : "hidden";
      // Include the space that closed the word, as in the page speed.
      const chars = word === undefined ? 0 : word.typed.length + (index < engine.words.length ? 1 : 0);
      setText(this.wordSpeed, ms > 0 ? speedText(wpmOf(chars, ms)) : "");
    }
    const checkpoint = time ? Math.floor(activeMs / 15000) * 15000 : this.boundaries[index - index % 10]!;
    const last = time ? engine.leftMs <= 5000 : !zen && engine.wordsLeft <= 5;
    const visibility = !this.flash || last || (checkpoint > 0 && activeMs - checkpoint < FLASH_MS) ? "" : "hidden";
    if (this.leftCell.style.visibility !== visibility) this.leftCell.style.visibility = visibility;
    setText(this.leftLabel, time ? "seconds" : zen ? "words" : "words left");
    this.scale(this.leftBar, zen ? 0 : time ? Math.max(0, Math.min(1, engine.leftMs / (engine.config.size * 1000))) : engine.wordsLeft / Math.max(1, engine.words.length));
    setText(this.left, String(zen ? engine.index : time ? Math.ceil(engine.leftMs / 1000) : engine.wordsLeft));
    const tier = flowTier(engine.chain);
    const step = FLOW[tier]!;
    const surge = engine.surgeEnd !== null;
    setText(this.flowLabel, surge ? "flow · Surge ×" + SURGE.x : "flow");
    setText(this.flow, "×" + step.x.toFixed(1));
    setText(this.ink, String(engine.ink));
    const { score } = engine;
    const ahead = this.best !== null && score > this.best;
    setText(this.points, pointsText(score));
    setText(this.pointsLabel, this.best === null ? "points" : ahead ? "new best" : "/ " + pointsText(this.best) + " best");
    this.mark("record", ahead ? "on" : "off");
    const beat = Math.floor(engine.activeMs / 500);
    if (beat !== this.beat) {
      this.beat = beat;
      // The first second says nothing about speed yet.
      setText(this.speed, beat < 2 ? "–" : speedText(engine.wpm));
    }
    setText(this.accuracy, engine.started ? percentText(engine.accuracy) : "–");
    this.scale(this.inkBar, Math.min(1, engine.ink / this.full));
    setText(this.goal, goalText(nextGoal(this.lifetime + engine.correctWords * engine.config.repeat, engine.chain, engine.config.repeat, !zen)));
    this.mark("tier", String(tier));
    this.mark("surge", surge ? "on" : "off");
    const haste = engine.hasteEnd;
    setText(this.gourdLabel, haste === null ? "drink" : "swift " + Math.ceil((haste - engine.activeMs) / 1000) + "s");
    setText(this.gap, String(Math.round(engine.gapM)));
    // Full when they are side by side, empty at twice the start and beyond.
    const near = engine.config.flee === undefined ? CHASE.nearM : 0;
    this.scale(this.road, 1 - Math.min(1, Math.max(0, engine.gapM - near) / (2 * this.start - near)));
    this.mark("danger", engine.config.flee !== undefined && engine.started && engine.gapM < FLEE.dangerM ? "on" : "off");
    this.mark("gourd", haste !== null ? "drunk" : engine.charge >= 1 ? "full" : "off");
  }

  on(event: EngineEvent, at: { x: number; y: number } | null): void {
    if (event.type === "word" && event.ink > 0 && at !== null && !this.vessel.hidden) this.pour(at, event.golden);
    else if (event.type === "points") this.note(this.gain, this.points, "+" + event.points, true);
    else if (event.type === "foe" && event.phase === "bite") {
      if (this.engine.config.mode === "time") this.note(this.loss, this.left, "−1s");
      this.slipped(CHASE.biteM);
    } else if (event.type === "trap" && event.phase === "sprung") this.slipped(TRAP.backM);
    else if (event.type === "golden" && event.phase === "won") {
      if (event.gift === "slipper") this.note(this.slip, this.gap, "−" + GIFT.slipperM + "m", true);
      else if (event.gift === "peach" && this.engine.config.mode === "time") this.note(this.loss, this.left, "+" + GIFT.peachMs / 1000 + "s", true);
      else if (event.gift === "peach") this.note(this.slip, this.gap, "−" + GIFT.peachM + "m", true);
    }
    else if (event.type === "chain" && event.tier > event.from) this.aura.animate([{ transform: "scale(.94)", filter: "brightness(1.25)" }, { transform: "scale(1)", filter: "brightness(1)" }], { duration: 480, easing: "ease-out" });
  }

  private slipped(metres: number): void {
    this.note(this.slip, this.gap, "+" + metres + "m");
  }

  /** A gain or a loss beside its number. */
  private note(note: HTMLElement, number: HTMLElement, text: string, good = false): void {
    setText(note, text);
    note.classList.toggle("sa-gain", good);
    const color = good ? "var(--lucky)" : "var(--wrong)";
    for (const old of note.getAnimations()) old.cancel();
    note.animate([{ transform: "translateY(4px) scale(1.5)", opacity: 0 }, { transform: "none", opacity: 1, offset: 0.16 }, { opacity: 1, offset: 0.6 }, { transform: "translateY(-16px)", opacity: 0 }], { duration: 900, easing: "ease-out" });
    number.animate([{ color }, { color, offset: 0.5 }, {}], { duration: 700 });
  }

  private pour(from: { x: number; y: number }, golden: boolean): void {
    const streak = this.streaks.children[this.next] as HTMLElement;
    this.next = (this.next + 1) % STREAKS;
    const to = this.vessel.getBoundingClientRect();
    const x = to.left + to.width * Math.min(1, this.engine.ink / this.full);
    const y = to.top + to.height / 2;
    const turn = Math.atan2(y - from.y, x - from.x) + "rad";
    streak.className = golden ? "sa-gold" : "";
    for (const old of streak.getAnimations()) old.cancel();
    streak.animate([
      { transform: `translate(${from.x}px,${from.y}px) rotate(${turn}) scaleX(.3)`, opacity: 0 },
      { transform: `translate(${from.x + (x - from.x) * 0.35}px,${from.y + (y - from.y) * 0.35}px) rotate(${turn}) scaleX(1)`, opacity: 0.4, offset: 0.4 },
      { transform: `translate(${x}px,${y}px) rotate(${turn}) scaleX(.25)`, opacity: 0 },
    ], { duration: 460, easing: "ease-in" });
  }

  private scale(bar: HTMLElement, value: number): void {
    const text = "scaleX(" + value.toFixed(3) + ")";
    if (bar.style.transform !== text) bar.style.transform = text;
  }
  private mark(name: "tier" | "surge" | "gourd" | "danger" | "record", value: string): void {
    if (this.app.dataset[name] !== value) this.app.dataset[name] = value;
  }
}
