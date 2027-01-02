/** The words in the air: one small bubble by the swordsman, one by the two ahead. They follow the heads and never touch the text. */
import type { LINES, SCENES, Who } from "../data/talk";
import { Director, type Chatter, type Moment, type Road } from "../sim/talk";
import type { Heads } from "../swordsman/index";
import { el } from "./dom";

const EDGE = 14;
const GAP = 16;
/** From the middle of a head to the clear air behind it, on the road's scale. The bandit has her on his shoulder. */
const REACH = { hero: 84, thief: 170, lady: 108 } as const;
interface Bubble { readonly node: HTMLElement; readonly text: HTMLElement; who: Who; until: number; y: number; fresh: boolean; w: number; h: number; on: boolean; beside: boolean | null }

export class Talk {
  /** Made with the first lines: a page without a road never has one. */
  private root: HTMLElement | null = null;
  private bubbles: readonly Bubble[] = [];
  private director: Director | null = null;
  private now = 0;

  constructor(private readonly app: HTMLElement) {}

  private build(): void {
    const root = this.root = el("div", "sa-talk");
    root.setAttribute("aria-hidden", "true");
    const bubble = (who: Who): Bubble => {
      const text = el("span");
      const node = el("p", "sa-says", text);
      root.append(node);
      return { node, text, who, until: 0, y: 0, fresh: true, w: 0, h: 0, on: false, beside: null };
    };
    this.bubbles = [bubble("hero"), bubble("thief")];
  }

  ready(lines: typeof LINES, scenes: typeof SCENES): void {
    if (this.root === null) this.build();
    this.director ??= new Director(lines, scenes, (performance.now() * 1000) >>> 0);
  }

  remove(): void { this.root?.remove(); }

  /** Off: nobody talks. */
  set(chatter: "off" | Chatter): void {
    if (chatter === "off") this.hush();
    else if (this.director) this.director.chatter = chatter;
  }

  reset(): void { this.director?.reset(); this.now = 0; this.hush(); }

  tell(moment: Moment): void { this.director?.tell(moment, this.now); }

  hush(): void {
    for (const bubble of this.bubbles) { bubble.on = false; delete bubble.node.dataset.on; }
  }

  /** After each picture of the road. */
  frame(ms: number, scene: HTMLElement, heads: Heads | null, road: Omit<Road, "seen" | "running"> | null): void {
    if (this.director === null || this.root === null || heads === null) return this.hush();
    if (this.root.parentNode !== scene.parentNode) scene.after(this.root);
    this.now += ms;
    const said = road === null ? null : this.director.tick(this.now, { ...road, seen: heads.seen, running: heads.speed > 60 });
    if (said !== null) {
      if (said.cut) for (const bubble of this.bubbles) bubble.until = 0;
      this.say(said.who, said.text, this.now + said.ms);
    }
    const width = this.app.clientWidth;
    const floor = parseFloat(this.app.style.getPropertyValue("--fog")) || 0;
    for (const bubble of this.bubbles) {
      if (!bubble.on) continue;
      if (this.now >= bubble.until) { bubble.on = false; delete bubble.node.dataset.on; continue; }
      const [x, y] = heads[bubble.who];
      // The swordsman's stands back from the road ahead of him; the other two lean away from him.
      const lean = bubble.who === "hero" ? 0.74 : 0.34;
      // A low window has no room between the words and a head: then the line stands behind it. Settled once a line, in sight.
      const behind = x - bubble.w - REACH[bubble.who] * heads.scale;
      if (bubble.beside === null && x < width) bubble.beside = floor + 8 > y - bubble.h - 4 && behind > EDGE;
      const left = Math.min(width - bubble.w - EDGE, Math.max(EDGE, bubble.beside ? behind : x - bubble.w * lean));
      const goal = Math.max(floor + 8, bubble.beside ? y + 6 : y - bubble.h - GAP);
      // Heads bob at every step; the words do not.
      bubble.y = bubble.fresh ? goal : bubble.y + (goal - bubble.y) * (1 - Math.exp(-ms / 130));
      bubble.fresh = false;
      const out = x < EDGE ? -1 : bubble.beside || x > width - EDGE ? 1 : 0;
      bubble.node.dataset.out = out === 0 ? "" : out < 0 ? "left" : "right";
      bubble.node.style.transform = `translate3d(${left.toFixed(1)}px,${bubble.y.toFixed(1)}px,0)`;
      bubble.node.style.setProperty("--tail", Math.min(bubble.w - 20, Math.max(20, x - left)).toFixed(0) + "px");
    }
  }

  private say(who: Who, text: string, until: number): void {
    const bubble = this.bubbles[who === "hero" ? 0 : 1]!;
    bubble.who = who;
    bubble.until = until;
    bubble.beside = null;
    bubble.text.textContent = text;
    bubble.node.dataset.who = who;
    // Two balanced rows are narrower than the widest bubble: fit it to them.
    for (const old of bubble.text.getAnimations()) old.cancel();
    bubble.node.style.width = "";
    const range = document.createRange();
    range.selectNodeContents(bubble.text);
    const spare = bubble.text.getBoundingClientRect().width - range.getBoundingClientRect().width;
    const sides = parseFloat(getComputedStyle(bubble.text).paddingLeft) * 2;
    if (spare > sides + 2) bubble.node.style.width = Math.ceil(bubble.node.offsetWidth - spare + sides) + 1 + "px";
    bubble.w = bubble.node.offsetWidth;
    bubble.h = bubble.node.offsetHeight;
    bubble.fresh ||= !bubble.on;
    bubble.on = true;
    bubble.node.dataset.on = "on";
    bubble.text.animate([{ transform: "scale(.7) translateY(8px)" }, { transform: "scale(1.05)", offset: 0.6 }, { transform: "none" }], { duration: 230, easing: "ease-out" });
  }
}
