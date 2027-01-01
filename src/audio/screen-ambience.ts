import { PRONUNCIATION_EVENT } from "../kit/speech/speech";

export type AmbienceScreen = "shop" | "skills" | "settings" | "pause" | "character" | "victory" | "defeat" | "retreat" | "goals" | "realm";

const ROOT = "/assets/immortality-cultivation/audio/";

type Voice = { started: number; name: string; trim: number; source: AudioBufferSourceNode; fade: GainNode };

/** One menu context, one decoded bed retained across focus changes. */
export class ScreenAmbience<Name extends string = AmbienceScreen> {
  private readonly lifetime: AbortController;
  private context?: AudioContext;
  private output?: () => AudioNode;
  private mix?: GainNode;
  private name: Name | null = null;
  private pending?: AbortController;
  private cached?: { name: Name; buffer: AudioBuffer };
  // Keep only compressed copies of the selected pair. Decoding detaches its input.
  private retain = false;
  private readonly retained = new Map<Name, { bytes: ArrayBuffer; decoding?: Promise<AudioBuffer> }>();
  private current?: Voice;
  private readonly fading = new Set<AudioBufferSourceNode>();
  private focused: boolean;
  private reading = false;
  private music = 100;

  private volume = 1;
  private voice = 1;
  private trim = 1;
  private readonly duration: number;

  constructor(private readonly win: Window, private readonly read: (file: string, signal: AbortSignal) => Promise<ArrayBuffer>,
    private readonly channel?: "music" | "ambience") {
    const Controller = win.document?.defaultView?.AbortController ?? AbortController;
    this.lifetime = new Controller();
    this.duration = channel === "music" ? 1.2 : .6;
    this.focused = win.document?.hasFocus?.() ?? true;
    const options = { signal: this.lifetime.signal };
    win.addEventListener("blur", () => { this.focused = false; this.sync(); }, options);
    win.addEventListener("focus", () => { this.focused = true; this.sync(); }, options);
    win.addEventListener("pagehide", () => { this.focused = false; this.sync(); }, options);
    win.addEventListener("online", () => this.sync(), options);
    const refresh = () => {
      this.focused = win.document.hasFocus();
      this.sync();
    };
    win.document?.addEventListener("visibilitychange", refresh, options);
    win.addEventListener("pageshow", refresh, options);
    win.addEventListener(PRONUNCIATION_EVENT, e => {
      this.reading = (e as CustomEvent<{ active: boolean }>).detail.active;
      this.balance();
    }, options);
  }

  attach(context: AudioContext, output: () => AudioNode) {
    this.context = context;
    this.output = output;
    this.sync();
  }

  audibleStart(name: Name): number | null {
    const ctx = this.context, voice = this.current;
    if (!ctx || ctx.state !== "running" || !this.level() || voice?.name !== name) return null;
    const stamp = ctx.getOutputTimestamp?.();
    const clock = this.win.performance;
    if (stamp?.performanceTime && stamp.contextTime !== undefined) {
      return clock.timeOrigin + stamp.performanceTime + (voice.started - stamp.contextTime) * 1000;
    }
    return clock.timeOrigin + clock.now() + (voice.started - ctx.currentTime + (ctx.outputLatency || 0)) * 1000;
  }

  setMusic(level: number) {
    if (level === this.music) return;
    this.music = level;
    this.balance();
  }

  setVolume(volume: number, voice: number) {
    this.volume = volume;
    this.voice = voice;
    this.balance();
  }

  // Reserve up to 6 dB for music. Zoey takes another 12 dB even during a crossfade.
  private level() {
    if (this.channel) return this.volume * (this.reading ? this.voice * 10 ** (-12 / 20) : 1);
    return 10 ** ((-13 - .06 * this.music - (this.reading ? 12 : 0)) / 20);
  }
  private balance() {
    if (!this.mix || !this.context) return;
    const gain = this.mix.gain, now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    if (!this.volume) gain.setValueAtTime(0, now);
    else gain.setTargetAtTime(this.level(), now, this.reading ? .004 : .09);
  }

  screenAmbience(name: Name | null, trim = 1, retain = false) {
    if (this.lifetime.signal.aborted) return;
    if (this.current?.name === name && this.current.trim !== trim) {
      this.ramp(this.current.fade.gain, trim);
      this.current.trim = trim;
    }
    this.trim = trim;
    this.retain = retain;
    if (!retain || !name) this.retained.clear();
    if (name !== this.name) {
      this.cancelLoad();
      // For a page channel, wait for the replacement before releasing the old loop.
      // A slow or failed replacement must never prolong the retreat track.
      if (!this.channel || !name || this.name === "mountains-and-rivers" || name === "mountains-and-rivers"
          || this.name === "retreat" || name === "retreat") {
        this.fadeOut();
        this.cached = undefined;
      } else if (this.current?.name === "defeat") {
        // Release the playing loop even if the next bed never loads. A pending
        // defeat request alone must not cut off an unrelated loop.
        this.fadeOut();
      }
      this.name = name;
      if (!name) this.cached = undefined;
    }
    this.sync();
  }

  private sync() {
    if (!this.focused || this.win.document?.hidden) {
      this.silence();
      return;
    }
    const ctx = this.context, name = this.name;
    if (!ctx || !name || this.pending || this.current?.name === name || ctx.state === "closed") return;
    if (this.cached?.name === name) return this.play(ctx, name, this.cached.buffer);
    const request = this.pending = new AbortController();
    void this.load(ctx, name, request);
  }

  private async load(ctx: AudioContext, name: Name, request: AbortController) {
    try {
      let entry = this.retained.get(name);
      if (!entry) {
        const file = name === "defeat" ? "reeds-defeat" : name;
        const bytes = await this.read(ROOT + (this.channel ?? "ambience") + "/" + file + ".ogg", request.signal);
        if (request.signal.aborted) return;
        entry = { bytes };
        if (this.retain) this.retained.set(name, entry);
      }
      // A switch cancels this listener, but a decoder already running cannot be aborted.
      // Only the latest listener may start a source when it finishes.
      let buffer: AudioBuffer;
      try {
        buffer = await (entry.decoding ??= ctx.decodeAudioData(this.retain ? entry.bytes.slice(0) : entry.bytes));
      } catch (error) {
        if (this.retained.get(name) === entry) this.retained.delete(name);
        throw error;
      } finally { entry.decoding = undefined; }
      if (request.signal.aborted || ctx.state === "closed") return;
      this.cached = { name, buffer };
      this.play(ctx, name, buffer);
    } catch { if (!request.signal.aborted) this.fadeOut(); }
    finally { if (this.pending === request) this.pending = undefined; }
  }

  private play(ctx: AudioContext, name: Name, buffer: AudioBuffer) {
    if (!this.mix) {
      this.mix = ctx.createGain();
      this.mix.gain.value = this.level();
      this.mix.connect(this.output!());
    }
    const source = ctx.createBufferSource(), fade = ctx.createGain(), now = ctx.currentTime;
    source.buffer = buffer;
    source.loop = true;
    source.connect(fade);
    fade.connect(this.mix);
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(this.trim, now + (name === "mountains-and-rivers" ? 1.5 : this.duration));
    source.onended = () => {
      source.disconnect();
      fade.disconnect();
      this.fading.delete(source);
      if (this.current?.source === source) this.current = undefined;
    };
    source.start(now);
    this.fadeOut();
    this.current = { started: now, name, trim: this.trim, source, fade };
  }

  private fadeOut() {
    if (!this.current) return;
    const { fade, source, name } = this.current;
    this.current = undefined;
    // Cap overlapping 27-second buffers during repeated Q/E presses.
    for (const older of this.fading) older.stop();
    this.fading.clear();
    this.fading.add(source);
    const seconds = name === "mountains-and-rivers" ? .6 : this.duration;
    this.ramp(fade.gain, 0, seconds);
    source.stop(this.context!.currentTime + seconds);
  }

  private ramp(gain: AudioParam, target: number, seconds = this.duration) {
    const now = this.context!.currentTime;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const value = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(value, now);
    }
    gain.linearRampToValueAtTime(target, now + seconds);
  }

  private cancelLoad() {
    this.pending?.abort();
    this.pending = undefined;
  }

  private silence() {
    this.cancelLoad();
    this.current?.source.stop();
    this.current = undefined;
    for (const source of this.fading) source.stop();
    this.fading.clear();
  }

  dispose() {
    this.lifetime.abort();
    this.silence();
    this.mix?.disconnect();
    this.cached = undefined;
    this.retained.clear();
    this.context = undefined;
    this.output = undefined;
  }
}
