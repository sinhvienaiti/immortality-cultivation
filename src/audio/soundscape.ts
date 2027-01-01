import { lotusSound } from "./lotus";
import { retreatClocks } from "./retreat-clock";
import type { Phase } from "../content/types";
import { PARENT_ORIGIN, SHARED_MUSIC_MESSAGE } from "../kit/learning/contract";
import { ScreenAmbience, type AmbienceScreen } from "./screen-ambience";
import { busLevel, soundBytes, type SoundLevels } from "./hooks";

type Music = "mist" | "tide" | "king" | "mountains-and-rivers";
type Environment = "amb-pass-wind" | "amb-pass-birds" | "amb-formation-hum" | "water"
  | AmbienceScreen;
type Mix = readonly [Music, number, Environment, number];
const quiet = ["mist", -15, "amb-pass-wind", -15] as const;
const rest = ["mist", -16, "amb-pass-birds", -18] as const;
const wave = ["tide", -13, "amb-pass-wind", -14] as const;
const retreatMusic = "mountains-and-rivers";
export const SCENES = {
  home: quiet, prep: quiet, break: rest, lull: ["mist", -17, "amb-formation-hum", -13],
  warning: wave, wave, boss: ["king", -11, "amb-formation-hum", -12],
  victory: ["mist", -16, "victory", -10], defeat: ["mist", -22, "defeat", -10], retreat: [retreatMusic, 0, "retreat", 0],
  garden: rest, meditation: ["mist", -19, "water", -10],
  shop: ["mist", -18, "shop", -11], skills: ["mist", -18, "skills", -11],
  settings: ["mist", -16, "settings", -12], pause: ["mist", -21, "pause", -12],
  character: ["mist", -18, "character", -11], goals: ["mist", -18, "goals", -11],
  realm: ["mist", -18, "realm", -11],
} as const satisfies Record<Phase | AmbienceScreen, Mix> & Record<string, Mix>;
export type Moment = keyof typeof SCENES;
const linear = (db: number) => 10 ** (db / 20);

/** One pair of loops across title, matches and retries. The top sheet temporarily
 * takes precedence without losing the underlying phase. */
export class Soundscape {
  private readonly music: ScreenAmbience<Music>;
  private readonly ambience: ScreenAmbience<Environment>;
  private readonly life: AbortController;
  private ctx?: AudioContext;
  private base: Moment = "home";
  private sheet: AmbienceScreen | null = null;
  private readonly lotus: ReturnType<typeof lotusSound>;
  private pond = false;
  private portalMusic = false;

  constructor(win: Window, private levels: SoundLevels) {
    const Controller = win.document?.defaultView?.AbortController ?? AbortController;
    this.life = new Controller();
    const read = (file: string, signal: AbortSignal) => soundBytes(file, win, signal, "low");
    this.music = new ScreenAmbience(win, read, "music");
    this.ambience = new ScreenAmbience(win, read, "ambience");
    const clock = () => this.music.audibleStart(retreatMusic);
    retreatClocks.set(win, clock);
    this.life.signal.addEventListener("abort", () => {
      if (retreatClocks.get(win) === clock) retreatClocks.delete(win);
    });
    this.lotus = lotusSound(win, this.life.signal, on => { this.pond = on; this.sync(); });
    this.setLevels(levels);
    this.sync();
    const unlock = () => {
      try {
        if (!this.ctx) {
          const ctx = this.ctx = new AudioContext();
          // Unlock synchronously, but let the gesture select and paint its destination
          // before fetching loops. A Garden click must not start the home wind too.
          const attach = () => {
            if (this.life.signal.aborted) return;
            this.lotus.unlock(ctx);
            this.music.attach(ctx, () => ctx.destination);
            this.ambience.attach(ctx, () => ctx.destination);
          };
          if (win.requestAnimationFrame) win.requestAnimationFrame(() => {
            if (this.life.signal.aborted) return;
            if (win.requestIdleCallback) win.requestIdleCallback(attach, { timeout: 400 });
            else attach();
          });
          else attach();
        }
        if (this.ctx.state !== "running") void this.ctx.resume().catch(() => {});
      } catch { /* Retry on a later gesture if Web Audio is unavailable. */ }
    };
    const opts = { signal: this.life.signal };
    for (const event of ["keydown", "pointerdown", "click"]) win.addEventListener(event, unlock, { ...opts, capture: true });
    // Restoring the sources alone leaves both loops silent if the page's audio clock stopped.
    // Keep initial creation on a gesture. A later gesture can still retry a refused resume.
    const restore = () => {
      if (this.ctx && this.ctx.state !== "closed" && !win.document.hidden && win.document.hasFocus()) unlock();
    };
    win.addEventListener("focus", restore, opts);
    win.addEventListener("pageshow", restore, opts);
    win.document?.addEventListener("visibilitychange", restore, opts);
    win.addEventListener("pagehide", e => { if (!e.persisted) this.dispose(); }, opts);
    win.addEventListener("message", e => {
      if (win.parent === win || e.source !== win.parent || e.origin !== PARENT_ORIGIN ||
          e.data?.type !== SHARED_MUSIC_MESSAGE || typeof e.data.playing !== "boolean") return;
      this.portalMusic = e.data.playing;
      this.setLevels(this.levels);
    }, opts);
  }

  play(moment: Moment) {
    if (this.base === moment) return;
    this.base = moment;
    if (!this.sheet) this.sync();
  }
  overlay = (name: AmbienceScreen | null) => {
    this.sheet = name;
    this.sync();
  };
  private sync() {
    const scene = this.sheet ?? this.base;
    const [track, music, bed, effects] = SCENES[scene];
    this.music.screenAmbience(track, linear(music));
    this.ambience.screenAmbience(this.pond ? null : bed, linear(effects), scene === "home" || scene === "garden");
  }
  setLevels(levels: SoundLevels) {
    this.levels = levels;
    this.music.setVolume(this.portalMusic ? 0 : busLevel(levels, "music"), levels.voice / 100);
    this.lotus.volume(busLevel(levels, "ambience"));
    this.ambience.setVolume(busLevel(levels, "ambience"), levels.voice / 100);
  }
  dispose() {
    this.life.abort();
    this.music.dispose();
    this.ambience.dispose();
    void this.ctx?.close().catch(() => {});
    this.ctx = undefined;
  }
}
