/** Optional art. The page never waits for a download or a paint. */
import { FLOW, GOURD } from "../rules";
import { flowTier } from "../sim/reward";
import type { Engine, EngineEvent, EngineInput, WordState } from "../sim/engine";
import { fits } from "../sim/vietnamese";
import type { Atlas, Foe, Heads, Present, Snare, Swordsman } from "../swordsman/index";
import { sceneFile } from "../swordsman/places";
import { el } from "./dom";
import { Talk } from "./talk";
import type { Options } from "../store";
import type { Moment } from "../sim/talk";

async function load(canvas: HTMLCanvasElement, signal: AbortSignal): Promise<Swordsman> {
  const base = import.meta.env.BASE_URL + "assets/scripture/swordsman/";
  const get = async (name: string) => {
    const response = await fetch(base + name, { signal });
    if (!response.ok) throw new Error("Missing swordsman atlas");
    return response;
  };
  const [{ swordsman }, atlas] = await Promise.all([
    import("../swordsman/index"),
    get("frames.json").then((r): Promise<Atlas> => r.json()),
  ]);
  const pictures: ImageBitmap[] = [];
  try {
    for (const { file } of atlas.pages) {
      const blob = await (await get(file)).blob();
      pictures.push(await createImageBitmap(blob, { premultiplyAlpha: "none" }));
      signal.throwIfAborted();
    }
    return swordsman(canvas, atlas, pictures);
  } finally { for (const picture of pictures) picture.close(); }
}

const FINALE_MS = 3_600;

function releaseActor(actor: Swordsman, canvas: HTMLCanvasElement): void {
  try { actor.dispose?.(); } finally {
    const gl = canvas.getContext("webgl") ?? canvas.getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

export class Companion {
  private readonly tall = matchMedia("(min-height: 560px)");
  private readonly life = new AbortController();
  private session?: AbortController;
  private canvas?: HTMLCanvasElement;
  private actor?: Swordsman;
  private enabled = false;
  private small = false;
  private panorama = false;
  private paused = false;
  private failed = false;
  private frame = 0;
  private last?: number;
  private night?: boolean;
  private reduced = false;
  private readonly reached: number[] = [];
  private key?: Extract<EngineEvent, { type: "key" }>;
  private finished = false;
  private fallen = false;
  private seed?: number;
  private remaining = 0;
  private refreshWord = false;
  private fill = 0;
  private flow = 1;
  private chase = false;
  private foe: Foe | null = null;
  private trap: Snare | null = null;
  private gift: Present | null = null;
  private metres = 0;
  private hunter?: number;
  private hasted = false;
  private place = "pine";
  private warming?: AbortController;
  private readonly talk: Talk;
  private chatter: Options["talk"] = "off";
  /** A coloured word is under the caret or next. */
  private busy = false;
  /** The end of the chase is playing: until when. */
  private ending = false;
  private tossed = false;
  private writing = false;
  private between = false;

  /** Where the next page runs. The road changes before a page's first key, never under a run. */
  at(place: string): void {
    this.place = place;
    if (this.actor) try { this.actor.at?.(place); } catch { this.fail(); }
  }

  /** Brings a place's pictures into the browser's cache while the results are read. */
  async warm(place: string): Promise<void> {
    this.warming?.abort();
    // A retained actor already loads its next place through at().
    if (this.failed || this.life.signal.aborted || this.actor) return;
    const { signal } = this.warming = new AbortController();
    const base = import.meta.env.BASE_URL + "assets/scripture/swordsman/";
    try {
      const response = await fetch(base + sceneFile(place) + ".json", { signal });
      if (!response.ok) return;
      const map = await response.json();
      for (const file of Object.values<string>((map.world ?? map).images ?? {})) await (await fetch(base + file, { signal })).blob();
    } catch { /* The page loads them itself. */ }
  }

  /** Read after commit so the strike still sees the previous aim. */
  progress(engine: Readonly<Engine>): void {
    const { index, words, config, activeMs, chain } = engine;
    const current = words[index];
    const separator = index < words.length - 1 ? 1 : 0;
    const left = !current || config.mode === "zen" ? 0
      : Math.max(1, current.target.length - current.typed.length + separator);
    const fraction = current ? Math.min(1, current.typed.length / (current.target.length + separator || 1)) : 0;
    const fill = config.mode === "time" ? Math.min(1, activeMs / (config.size * 1000))
      : config.mode === "zen" ? 0 : Math.min(1, (index + fraction) / words.length);
    // In the chase the gourd fills with right keys and runs dry in steps while it works.
    const gourd = !config.chase ? fill : engine.hasteEnd === null ? engine.charge
      : Math.ceil(20 * (engine.hasteEnd - activeMs) / GOURD.lengthMs) / 20;
    const flow = FLOW[flowTier(chain)]!.x;
    const newRun = this.seed !== config.seed;
    this.seed = config.seed;
    const changed = newRun || left !== this.remaining || this.refreshWord;
    this.refreshWord = false;
    const energy = newRun || gourd !== this.fill || flow !== this.flow;
    this.remaining = left;
    this.fill = gourd;
    this.foe = this.trap = this.gift = null;
    /** Keys from the caret to the start of a word. */
    const until = (word: number) => {
      let keys = index < word ? left : 0;
      for (let i = index + 1; i < word; i++) keys += words[i]!.target.length + 1;
      return keys;
    };
    if (config.chase && engine.foe) {
      const { id, word, roll } = engine.foe;
      this.foe = { id, roll, left: until(word) };
    }
    const next = config.chase ? engine.traps.reduce<Engine["traps"][number] | null>((a, b) => (a && a.word < b.word ? a : b), null) : null;
    if (next) {
      const size = words[next.word]!.target.length + (next.word < words.length - 1 ? 1 : 0);
      this.trap = { id: next.id, roll: next.roll, hidden: next.hidden, size, keys: next.word <= index ? left : until(next.word) + size };
    }
    if (engine.golden !== null && engine.gift !== null) {
      const size = words[engine.golden]!.target.length + (engine.golden < words.length - 1 ? 1 : 0);
      this.gift = { id: engine.golden, kind: engine.gift, size, keys: engine.golden <= index ? left : until(engine.golden) + size };
    }
    const word = current ? current.target.length + separator : 0;
    this.busy = [this.foe?.left, this.trap?.hidden ? undefined : this.trap && this.trap.keys - this.trap.size, this.gift && this.gift.keys - this.gift.size].some((keys) => typeof keys === "number" && keys <= Math.min(left, word));
    this.metres = engine.gapM;
    this.hunter = config.flee;
    this.chase = config.chase === true || config.flee !== undefined;
    this.flow = flow;
    if (!this.actor || this.reduced) return;
    try {
      if (newRun) this.actor.reset(config.seed);
      this.actor.chase?.(this.chase, this.foe, this.trap, this.metres, this.hunter, this.gift);
      if (energy) this.actor.energy(gourd, flow);
      if (changed) this.actor.word(left);
    } catch { this.fail(); }
  }

  constructor(private readonly app: HTMLElement, private readonly room: HTMLElement, private readonly factory = load) {
    this.talk = new Talk(app);
    const { signal } = this.life;
    document.addEventListener("visibilitychange", this.refresh, { signal });
    this.tall.addEventListener("change", this.refresh, { signal });
  }

  reset(): void {
    this.writing = false;
    this.fallen = false;
    this.seed = undefined;
    this.reached.length = 0;
    this.key = undefined;
    this.finished = false;
    this.hasted = false;
    this.ending = false;
    this.talk.reset();
  }

  /** How much the three of them say to each other. */
  says(chatter: Options["talk"]): void {
    if (this.chatter === chatter) return;
    this.chatter = chatter;
    this.talk.set(chatter);
    if (chatter !== "off") this.voices();
  }

  private voices(): void {
    if (this.chatter === "off" || !this.actor) return;
    const { chatter } = this;
    void import("../data/talk").then(({ LINES, SCENES }) => { this.talk.ready(LINES, SCENES); this.talk.set(chatter); }, () => { /* They run in silence. */ });
  }

  private tell(moment: Moment): void { if (this.chase && this.chatter !== "off") this.talk.tell(moment); }

  /** Will the road be seen moving on a page that starts now? */
  lively(enabled: boolean): boolean {
    return enabled && !this.failed && this.tall.matches && this.app.dataset.motion !== "reduce";
  }

  /** Plays the end of the chase; how long it takes, 0 when nobody can see it. */
  finale(won: boolean): number {
    if (!this.actor?.finale || !this.actor.scene || this.small || this.reduced || this.paused || document.hidden) return 0;
    try { this.actor.finale(won); } catch { this.fail(); return 0; }
    this.ending = true;
    this.talk.reset();
    this.tell(won ? "won" : "caught");
    return FINALE_MS;
  }

  /** Keep only the last key of a rewrite, including across composition updates. */
  on(event: EngineEvent): void {
    if (event.type === "key") {
      this.key = event;
      if (!this.writing) {
        this.writing = true;
        try { this.actor?.lock?.(); } catch { this.fail(); }
      }
    }
    if (event.type === "word") this.finished = true;
    if (event.type !== "foe" && event.type !== "drink" && event.type !== "trap" && event.type !== "golden") return;
    if (event.type === "drink") this.hasted = event.phase === "start";
    if (!this.actor || this.reduced || this.paused) return;
    try {
      if (event.type === "drink") this.actor.haste?.(this.hasted);
      else if (event.phase === "shown") { if (event.type === "trap" && !event.hidden) this.tell("drop"); return; }
      else if (event.type === "golden") { if (event.gift !== null) this.actor.gift?.(event.phase === "won"); }
      else if (event.type === "trap") this.actor.trap?.(event.phase, event.hidden);
      else this.actor.foe?.(event.phase);
      if (event.type === "drink") { if (this.hasted) this.tell("drink"); }
      else if (event.type === "golden") { if (event.gift !== null) this.tell(event.phase === "lost" ? "missed" : event.gift === "slipper" && this.hunter === undefined ? "slap" : "gift"); }
      else if (event.type === "trap") this.tell(event.phase === "sprung" ? "trapped" : "jumped");
      else this.tell(event.phase === "bite" ? "hurt" : "slain");
    } catch { this.fail(); }
  }

  commit(input: EngineInput, words: readonly WordState[], blind: boolean, composing = false): void {
    if (composing || input.k === "tick") return;
    const key = this.key;
    const end = this.finished;
    this.key = undefined;
    this.finished = false;
    if (!key || (input.k !== "char" && input.k !== "text")) return;
    let ok = key.ok;
    if (input.k === "text" || input.c !== " ") {
      const next = (this.reached[key.word] ?? -1) + 1;
      const word = words[key.word]!;
      const pos = input.k === "text" ? word.typed.length - 1 : key.pos;
      // A refused letter can only be corrected at the very same position.
      if (pos < next && (!this.fallen || pos < 0)) return;
      this.reached[key.word] = Math.max(next - 1, pos);
      if (input.k === "text") {
        // The last composition update may have removed a provisional error.
        ok = true;
        for (let i = Math.min(next, pos); i <= pos; i++) if (!fits(word.typed, word.target, i)) { ok = false; break; }
      }
    }
    if (!this.actor || this.reduced || this.paused || document.hidden) return;
    try {
      if (this.actor.advance && this.last !== undefined && input.t > this.last) {
        this.actor.advance(input.t - this.last);
        this.last = input.t;
      }
      const fell = this.fallen;
      this.fallen = !(ok || blind);
      if (!this.fallen) {
        this.actor.key(ok && end);
        this.refreshWord = true;
        if (fell && this.hunter === undefined) this.tell("rise");
      } else {
        this.actor.miss();
        if (!fell) this.tell(this.hunter === undefined ? "fall" : "trip");
      }
    } catch { this.fail(); }
  }

  sync(enabled: boolean | "small" | "off", paused: boolean, between = false): void {
    this.between = between;
    this.small = enabled === "small";
    this.enabled = !!enabled && enabled !== "off";
    this.paused = paused;
    if (!this.enabled) this.failed = false;
    this.refresh();
  }

  dispose(): void {
    this.life.abort();
    this.warming?.abort();
    this.release();
    this.reset();
  }

  private updateActor(actor: Swordsman): void {
    actor.at?.(this.place);
    if (this.seed !== undefined) {
      if (this.writing) actor.reset(this.seed, true);
      else actor.reset(this.seed);
    }
    if (this.writing) actor.lock?.();
    actor.chase?.(this.chase, this.foe, this.trap, this.metres, this.hunter, this.gift);
    actor.haste?.(this.hasted);
    actor.energy(this.fill, this.flow);
    actor.word(this.remaining);
  }

  private readonly refresh = (): void => {
    if (this.life.signal.aborted || this.failed) return;
    // Keep pending scenery for the next reset, out of the results and off the frame loop.
    if (this.between && this.session && this.tall.matches) {
      this.stop();
      if (this.canvas && this.panorama) {
        this.canvas.classList.toggle("sa-panorama", false);
        this.room.append(this.canvas);
        this.panorama = false;
      }
      this.night = undefined;
      try { this.actor?.unlock?.(); } catch { this.fail(); }
      return;
    }
    if (!this.enabled || !this.tall.matches) return this.release();
    const reduced = this.app.dataset.motion === "reduce";
    if (this.reduced !== reduced) {
      this.night = undefined;
      if (!reduced && this.actor) {
        try { this.updateActor(this.actor); } catch { return this.fail(); }
      }
    }
    const changed = this.night !== (this.app.dataset.theme === "night");
    this.reduced = reduced;
    if (document.hidden || this.paused || reduced) this.stop();
    if (document.hidden) return;
    if (!this.session && !this.paused) {
      const session = this.session = new AbortController();
      const canvas = this.canvas = el("canvas", "sa-companion");
      canvas.width = 1600;
      canvas.height = 680;
      canvas.hidden = true;
      canvas.setAttribute("aria-hidden", "true");
      canvas.addEventListener("webglcontextlost", this.fail, { signal: session.signal });
      this.room.append(canvas);
      void this.factory(canvas, session.signal).then((actor) => {
        if (session.signal.aborted) return releaseActor(actor, canvas);
        this.actor = actor;
        this.voices();
        if (!this.reduced) this.updateActor(actor);
        this.refresh();
      }).catch(() => { if (!session.signal.aborted) this.fail(); });
    }
    if (this.actor && !this.frame && (changed || (!reduced && !this.paused))) this.frame = requestAnimationFrame(this.draw);
  };

  private readonly draw = (now: number): void => {
    this.frame = 0;
    if (!this.actor || !this.canvas || document.hidden) return;
    this.night = this.app.dataset.theme === "night";
    try {
      const panorama = !!this.actor.scene && !this.small;
      if (this.panorama !== panorama) {
        this.panorama = panorama;
        this.canvas.classList.toggle("sa-panorama", panorama);
        if (panorama) this.app.prepend(this.canvas);
        else this.room.append(this.canvas);
      }
      // The renderer measures the canvas. Reveal and paint in the same frame.
      if (this.canvas.hidden) this.canvas.hidden = false;
      // The forest is always a night scene, whatever the page theme is.
      const night = panorama || this.night;
      if (this.reduced || this.paused) this.actor.still(night);
      else {
        const ms = this.last === undefined ? 0 : Math.max(0, now - this.last);
        this.actor.frame(ms, night);
        if (this.actor?.heads) this.speak(ms, this.actor.heads());
        if (!this.actor || this.between || this.paused || this.reduced || document.hidden) return;
        this.last = Math.max(now, this.last ?? now);
        this.frame = requestAnimationFrame(this.draw);
      }
    } catch { this.fail(); }
  };

  private speak(ms: number, heads: Heads | null): void {
    const { tossing = false } = heads ?? {};
    if (tossing && !this.tossed) this.tell("toss");
    this.tossed = tossing;
    const talking = this.chase && this.chatter !== "off" && (this.writing || this.ending);
    this.talk.frame(ms, this.canvas!, talking ? heads : null, { metres: this.metres, flee: this.hunter !== undefined, busy: this.busy });
  }

  private stop(): void {
    this.talk.hush();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.last = undefined;
  }

  private readonly fail = (): void => {
    this.failed = true;
    this.release();
  };

  private release(): void {
    this.stop();
    this.session?.abort();
    this.session = undefined;
    this.canvas?.remove();
    this.talk.remove();
    if (this.actor && this.canvas) releaseActor(this.actor, this.canvas);
    this.panorama = false;
    this.canvas = undefined;
    this.actor = undefined;
    this.night = undefined;
  }
}
