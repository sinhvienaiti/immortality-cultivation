/** Optional art. The page never waits for a download or a paint. */
import type { EngineEvent, EngineInput, WordState } from "../sim/engine";
import { fits } from "../sim/vietnamese";
import type { Swordsman } from "../swordsman/index";
import { el } from "./dom";

async function load(canvas: HTMLCanvasElement, signal: AbortSignal): Promise<Swordsman> {
  const base = import.meta.env.BASE_URL + "assets/scripture/swordsman/atlas.";
  const get = async (name: string) => {
    const response = await fetch(base + name, { signal });
    if (!response.ok) throw new Error("Missing swordsman atlas");
    return response;
  };
  const [{ swordsman }, atlas, blob] = await Promise.all([
    import("../swordsman/index"),
    get("json").then((r) => r.json()),
    get("png").then((r) => r.blob()),
  ]);
  signal.throwIfAborted();
  const picture = await createImageBitmap(blob, { premultiplyAlpha: "none" });
  try {
    signal.throwIfAborted();
    return swordsman(canvas, atlas, picture);
  } finally { picture.close(); }
}

export class Companion {
  private readonly tall = matchMedia("(min-height: 560px)");
  private readonly life = new AbortController();
  private session?: AbortController;
  private canvas?: HTMLCanvasElement;
  private actor?: Swordsman;
  private enabled = false;
  private paused = false;
  private failed = false;
  private frame = 0;
  private last?: number;
  private night?: boolean;
  private reduced = false;
  private readonly reached: number[] = [];
  private key?: Extract<EngineEvent, { type: "key" }>;
  private finished = false;

  constructor(private readonly app: HTMLElement, private readonly room: HTMLElement, private readonly factory = load) {
    const { signal } = this.life;
    document.addEventListener("visibilitychange", this.refresh, { signal });
    this.tall.addEventListener("change", this.refresh, { signal });
  }

  reset(): void {
    this.reached.length = 0;
    this.key = undefined;
    this.finished = false;
  }

  /** Keep only the last key of a rewrite, including across composition updates. */
  on(event: EngineEvent): void {
    if (event.type === "key") this.key = event;
    if (event.type === "word") this.finished = true;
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
      // Ignore corrections, including a retype after a refused key.
      if (pos < next) return;
      this.reached[key.word] = pos;
      if (input.k === "text") {
        // The last composition update may have removed a provisional error.
        ok = true;
        for (let i = next; i <= pos; i++) if (!fits(word.typed, word.target, i)) { ok = false; break; }
      }
    }
    if (!this.actor || this.reduced || this.paused || document.hidden) return;
    try {
      if (ok || blind) this.actor.key(ok && end);
      else this.actor.miss();
    } catch { this.fail(); }
  }

  sync(enabled: boolean, paused: boolean): void {
    this.enabled = enabled;
    this.paused = paused;
    if (!enabled) this.failed = false;
    this.refresh();
  }

  dispose(): void {
    this.life.abort();
    this.release();
    this.reset();
  }

  private readonly refresh = (): void => {
    if (this.life.signal.aborted || this.failed) return;
    if (!this.enabled || !this.tall.matches) return this.release();
    const reduced = this.app.dataset.motion === "reduce";
    if (this.reduced !== reduced) this.night = undefined;
    const changed = this.night !== (this.app.dataset.theme === "night");
    this.reduced = reduced;
    if (document.hidden || this.paused || reduced) this.stop();
    if (document.hidden) return;
    if (!this.session && !this.paused) {
      const session = this.session = new AbortController();
      const canvas = this.canvas = el("canvas", "sa-companion");
      canvas.width = 960;
      canvas.height = 680;
      canvas.hidden = true;
      canvas.setAttribute("aria-hidden", "true");
      canvas.addEventListener("webglcontextlost", this.fail, { signal: session.signal });
      this.room.append(canvas);
      void this.factory(canvas, session.signal).then((actor) => {
        if (session.signal.aborted) return;
        this.actor = actor;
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
      // The renderer measures the canvas. Reveal and paint in the same frame.
      if (this.canvas.hidden) this.canvas.hidden = false;
      if (this.reduced || this.paused) this.actor.still(this.night);
      else {
        this.actor.frame(this.last === undefined ? 0 : Math.min(100, now - this.last), this.night);
        this.last = now;
        this.frame = requestAnimationFrame(this.draw);
      }
    } catch { this.fail(); }
  };

  private stop(): void {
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
    if (this.actor && this.canvas) {
      const gl = this.canvas.getContext("webgl2") ?? this.canvas.getContext("webgl");
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    }
    this.canvas = undefined;
    this.actor = undefined;
    this.night = undefined;
  }
}
