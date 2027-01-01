/** The top row and the light behind the line: flow, ink, one goal. Listens to the run, computes nothing of its own. */
import { PAGES } from "../data/treasures";
import { CHEST, FLOW, SURGE } from "../rules";
import type { Engine, EngineEvent } from "../sim/engine";
import { flowTier, nextGoal, type Goal } from "../sim/reward";
import { el, setText } from "./dom";

const STREAKS = 5;
/** Reading speed for the vessel's size before the player has a usual one. */
const FIRST_WPM = 40;
const count = (n: number, one: string, many: string) => n + " " + (n === 1 ? one : many);

export function goalText(goal: Goal): string {
  if (goal.kind === "page") return count(goal.left, "word", "words") + " to the " + PAGES[goal.page]!.name;
  if (goal.kind === "flow") return count(goal.left, "clean word", "clean words") + " to flow ×" + goal.x;
  return "Every Scripture Page is open";
}

export class Meter {
  private readonly left = el("strong", "sa-left");
  private readonly leftLabel = el("span", "sa-label");
  private readonly flowLabel = el("span", "sa-label", "Flow");
  private readonly flow = el("strong");
  private readonly flowBar = el("i");
  private readonly ink = el("strong");
  private readonly inkBar = el("i");
  private readonly vessel = el("div", "sa-vessel", this.inkBar);
  private readonly goal = el("p", "sa-goal");
  readonly root = el("header", "sa-hud",
    el("div", "sa-cell", this.leftLabel, this.left),
    el("div", "sa-cell sa-flow", this.flowLabel, this.flow, el("div", "sa-steps", this.flowBar)),
    el("div", "sa-cell sa-ink", el("span", "sa-label", "Ink"), this.ink, this.vessel),
    this.goal);
  readonly aura = el("div", "sa-aura", el("div", "sa-aura-flow"), el("div", "sa-aura-surge"));
  /** Over the page: the ink that runs from a word to the vessel. */
  readonly streaks = el("div", "sa-streaks", ...Array.from({ length: STREAKS }, () => el("i")));
  private next = 0;
  private full = 1;
  private engine!: Engine;
  private lifetime = 0;

  constructor(private readonly app: HTMLElement) {
    this.aura.setAttribute("aria-hidden", "true");
    this.streaks.setAttribute("aria-hidden", "true");
  }

  begin(engine: Engine, lifetime: number): void {
    this.engine = engine;
    this.lifetime = lifetime;
    const { config } = engine;
    const letters = config.mode === "time" ? ((config.usual ?? FIRST_WPM) * 5 * config.size) / 60 : config.words.reduce((sum, word) => sum + word.length + 1, 0);
    // A full vessel is about what the best chest asks for.
    this.full = letters * CHEST.ratio[CHEST.ratio.length - 1]!;
    this.paint();
  }

  /** Every frame; each text is written only when it changes. */
  paint(): void {
    const { engine } = this;
    const time = engine.config.mode === "time";
    setText(this.leftLabel, time ? "Seconds" : "Words left");
    setText(this.left, String(time ? Math.ceil(engine.leftMs / 1000) : engine.wordsLeft));
    const tier = flowTier(engine.chain);
    const step = FLOW[tier]!;
    const up = FLOW[tier + 1];
    const surge = engine.surgeEnd !== null;
    setText(this.flowLabel, surge ? "Flow · Surge ×" + SURGE.x : "Flow");
    setText(this.flow, "×" + step.x.toFixed(1));
    this.scale(this.flowBar, up === undefined ? 1 : (engine.chain - step.chain) / (up.chain - step.chain));
    setText(this.ink, String(engine.ink));
    this.scale(this.inkBar, Math.min(1, engine.ink / this.full));
    setText(this.goal, goalText(nextGoal(this.lifetime + engine.correctWords * engine.config.repeat, engine.chain, engine.config.repeat, true)));
    this.mark("tier", String(tier));
    this.mark("surge", surge ? "on" : "off");
  }

  on(event: EngineEvent, at: { x: number; y: number } | null): void {
    if (event.type === "word" && event.ink > 0 && at !== null) this.pour(at, event.golden);
    else if (event.type === "chain" && event.tier > event.from) this.aura.animate([{ transform: "scale(.94)", filter: "brightness(1.25)" }, { transform: "scale(1)", filter: "brightness(1)" }], { duration: 480, easing: "ease-out" });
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
      { transform: `translate(${from.x + (x - from.x) * 0.35}px,${from.y + (y - from.y) * 0.35}px) rotate(${turn}) scaleX(1)`, opacity: 0.8, offset: 0.4 },
      { transform: `translate(${x}px,${y}px) rotate(${turn}) scaleX(.25)`, opacity: 0 },
    ], { duration: 460, easing: "ease-in" });
  }

  private scale(bar: HTMLElement, value: number): void {
    const text = "scaleX(" + value.toFixed(3) + ")";
    if (bar.style.transform !== text) bar.style.transform = text;
  }
  private mark(name: "tier" | "surge", value: string): void {
    if (this.app.dataset[name] !== value) this.app.dataset[name] = value;
  }
}
