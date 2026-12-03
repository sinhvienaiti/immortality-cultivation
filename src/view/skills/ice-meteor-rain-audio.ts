/** xa71, dev lab only: recorded ingredients, driven by the visible xa70 clock. */
import { ICE_METEOR } from "./ice-meteor-rain-fx";

const ROOT = "/assets/immortality-cultivation/audio/sfx/components/ice-meteor-rain/";
const IR = "/assets/immortality-cultivation/audio/sfx/components/ir/hall-a.wav";
export const ICE_AUDIO_LAYERS = {
  gather: { duration: 1.15, gain: 1, send: .22, offset: 0, cap: 1 },
  release: { duration: .32, gain: 1.1, send: .20, offset: 0, cap: 2 },
  releaseBody: { duration: .28, gain: .35, send: .20, offset: .003, cap: 2 },
  releaseLow: { duration: .22, gain: .60, send: 0, offset: .006, cap: 2 },
  travel: { duration: .78, gain: 1, send: .10, offset: .008, cap: 3 },
  head: { duration: .12, gain: 1, send: .12, offset: 0, cap: 6 },
  body: { duration: .48, gain: 1, send: .35, offset: .003, cap: 3 },
  low: { duration: .38, gain: 1, send: 0, offset: .006, cap: 2 },
  tail: { duration: 2.4, gain: 1, send: .12, offset: .055, cap: 2 },
  sweetener: { duration: 1.6, gain: .8, send: .14, offset: .010, cap: 3 },
} as const;
type Role = keyof typeof ICE_AUDIO_LAYERS;
// Reuse decoded Firefly ingredients; separate roles keep launch and contact voice limits independent.
const SOURCE: Partial<Record<Role, Role>> = { releaseBody: "body", releaseLow: "low" };
const urlFor = (role: Role, variant: number): string => ROOT + (SOURCE[role] ?? role) + "-" + variant + ".ogg";
export interface IceAudioTake {
  role: Role; url: string; at: number; rate: number; rateEnd: number; pan: number;
  gain: number; send: number; duration: number; cast: number; stopAt?: number;
}
interface Graph { input: GainNode; wet: GainNode; tail: GainNode; output: GainNode; nodes: AudioNode[] }

/** Identical live/offline graph: unity dry path, one shared room send, tail duck, safety ceiling. */
function graph(context: BaseAudioContext, ir: AudioBuffer): Graph {
  const input = context.createGain(), tail = context.createGain(), wet = context.createGain();
  const delay = context.createDelay(); delay.delayTime.value = .025;
  const hp = context.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 200; hp.Q.value = -3.0103;
  const verb = context.createConvolver(); verb.buffer = ir;
  const lp = context.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6500; lp.Q.value = -3.0103;
  const room = context.createGain(); room.gain.value = .45;
  const guard = context.createWaveShaper(), output = context.createGain();
  output.gain.value = .92;
  guard.curve = Float32Array.from({ length: 8193 }, (_, i) => {
    const x = i / 4096 - 1, a = Math.abs(x);
    return Math.sign(x) * (a <= .78 ? a : .78 + .10 * Math.tanh((a - .78) / .10));
  });
  guard.oversample = "4x";
  input.connect(guard); tail.connect(input);
  wet.connect(delay).connect(hp).connect(verb).connect(lp).connect(room).connect(tail);
  guard.connect(output).connect(context.destination);
  return { input, wet, tail, output, nodes: [input, tail, wet, delay, hp, verb, lp, room, guard, output] };
}
function start(context: BaseAudioContext, g: Graph, buffer: AudioBuffer, t: IceAudioTake, at: number): () => void {
  const s = context.createBufferSource(), gain = context.createGain(), pan = context.createStereoPanner(), send = context.createGain();
  const end = at + (t.stopAt === undefined ? t.duration : Math.max(0, t.stopAt - t.at));
  s.buffer = buffer; s.playbackRate.setValueAtTime(t.rate, at);
  s.playbackRate.linearRampToValueAtTime(t.rateEnd, at + t.duration);
  gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(t.gain, at + .004);
  gain.gain.setValueAtTime(t.gain, Math.max(at + .004, end - .025)); gain.gain.linearRampToValueAtTime(0, end);
  pan.pan.value = t.pan; send.gain.value = t.send;
  s.connect(gain).connect(pan).connect(t.role === "tail" || t.role === "sweetener" ? g.tail : g.input);
  pan.connect(send).connect(g.wet);
  s.start(at); s.stop(end);
  const cleanup = (): void => { s.disconnect(); gain.disconnect(); pan.disconnect(); send.disconnect(); };
  s.onended = cleanup;
  return () => { const now = context.currentTime; gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(0, now + .01); s.stop(now + .011); };
}
function duck(g: Graph, at: number): void {
  g.tail.gain.cancelScheduledValues(at); g.tail.gain.setValueAtTime(1, at);
  g.tail.gain.linearRampToValueAtTime(.6, at + .01);
  g.tail.gain.setValueAtTime(.6, at + .12); g.tail.gain.linearRampToValueAtTime(1, at + .30);
}

export class IceMeteorRainAudio {
  enabled = true;
  private context: AudioContext | null = null;
  private loading: Promise<void> | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly last = new Map<Role, number>();
  private readonly playing = new Map<IceAudioTake, () => void>();
  private readonly log: IceAudioTake[] = [];
  private readonly cuts = new Map<number, number>();
  private current: Graph | null = null;
  private clock = 0;
  private castId = 0;
  private recording = false;
  private previous = -1;
  private readonly launches = new Set<number>();
  private readonly hits = new Set<number>();
  private readonly aftermaths = new Set<number>();

  /** Must be called from a user gesture. Loading never delays or replays an old visual event. */
  async unlock(): Promise<void> {
    if (!this.context) this.context = new AudioContext({ sampleRate: 48000 });
    if (this.context.state === "suspended") await this.context.resume();
    await this.prepare();
  }
  prepare(): Promise<void> {
    if (this.loading) return this.loading;
    const context = new OfflineAudioContext(2, 1, 48000);
    this.loading ??= Promise.all([...new Set([IR, ...(Object.keys(ICE_AUDIO_LAYERS) as Role[]).flatMap(r => [1, 2, 3].map(n => urlFor(r, n)))])].map(async url => {
      const response = await fetch(url); if (!response.ok) throw new Error("Ice audio missing: " + url);
      this.buffers.set(url, await context.decodeAudioData(await response.arrayBuffer()));
    })).then(() => undefined);
    return this.loading;
  }
  record(): void { this.clear(); this.log.length = 0; this.cuts.clear(); this.clock = 0; this.recording = true; }
  advance(dt: number): void { this.clock += dt; }
  begin(): void {
    this.clear(); this.castId++; this.previous = 0; this.launches.clear(); this.hits.clear(); this.aftermaths.clear();
    const ir = this.buffers.get(IR);
    if (!this.recording && this.context && ir) this.current = graph(this.context, ir);
    if (!this.recording && this.context?.state === "suspended") {
      const id = this.castId;
      void this.context.resume().then(() => {
        if (this.castId === id && this.previous === 0) this.play("gather", 0, 1);
      }).catch(() => undefined);
    } else this.play("gather", 0, 1);
  }
  /** Crossings fire once, even when a frame spans several releases. */
  update(time: number): void {
    if (this.previous < 0 || time < 0) return;
    for (let i = 0; i < ICE_METEOR.count; i++) {
      const launch = ICE_METEOR.charge + i * ICE_METEOR.stagger;
      const pan = (i % 3 - 1) * .28;
      if (time >= launch && !this.launches.has(i)) {
        this.launches.add(i);
        for (const role of ["release", "releaseBody", "releaseLow"] as const) this.play(role, pan, i ? .8 : 1);
        this.play("travel", pan, i ? .82 : 1);
      }
      if (time >= launch + ICE_METEOR.flight + .55 && !this.aftermaths.has(i)) {
        this.aftermaths.add(i); this.play("sweetener", pan, i ? .65 : 1);
      }
    }
    this.previous = time;
  }
  /** Called by xa70's actual collision edge; never by victim count. */
  impact(index: number, x: number): void {
    if (this.previous < 0 || this.hits.has(index)) return;
    this.hits.add(index);
    if (this.current && this.context) duck(this.current, this.context.currentTime);
    for (const role of ["head", "body", "low", "tail"] as const) this.play(role, Math.max(-.6, Math.min(.6, x / 22)), index ? .82 : 1);
  }
  private play(role: Role, pan: number, strength: number): void {
    if (!this.enabled || (!this.recording && (!this.current || this.context?.state !== "running"))) return;
    const spec = ICE_AUDIO_LAYERS[role], choices = [1, 2, 3].filter(n => n !== this.last.get(role));
    const n = choices[Math.floor(Math.random() * choices.length)]!; this.last.set(role, n);
    const rate = .97 + Math.random() * .06;
    const t: IceAudioTake = { role, url: urlFor(role, n), at: this.clock + spec.offset,
      rate, rateEnd: role === "travel" ? rate * .90 : rate, pan, gain: spec.gain * strength,
      send: spec.send, duration: spec.duration / (role === "travel" ? rate * .95 : rate), cast: this.castId };
    const active = this.log.filter(p => p.cast === this.castId && (p.stopAt ?? p.at + p.duration) > t.at);
    const same = active.filter(p => p.role === role);
    const steal = same.length >= spec.cap ? same[0] : active.length >= 24 ? active.find(p => p.role === "tail" || p.role === "sweetener") ?? active[0] : undefined;
    if (steal) { steal.stopAt = t.at + .01; this.playing.get(steal)?.(); this.playing.delete(steal); }
    this.log.push(t);
    if (this.context && this.current) {
      const buffer = this.buffers.get(t.url);
      if (buffer) this.playing.set(t, start(this.context, this.current, buffer, t, this.context.currentTime + spec.offset));
      for (const p of this.playing.keys()) if (p.at + p.duration < this.clock) this.playing.delete(p);
    }
  }
  clear(): void {
    this.previous = -1; this.cuts.set(this.castId, this.clock);
    for (const stop of this.playing.values()) stop(); this.playing.clear();
    if (this.current && this.context) {
      const g = this.current, now = this.context.currentTime;
      g.output.gain.cancelScheduledValues(now); g.output.gain.setValueAtTime(g.output.gain.value, now);
      g.output.gain.linearRampToValueAtTime(0, now + .015);
      setTimeout(() => { for (const n of g.nodes) n.disconnect(); }, 30);
    }
    this.current = null;
  }
  state(): Record<string, unknown> { return { loaded: this.buffers.size, context: this.context?.state ?? "locked", recording: this.recording, takes: this.log.length, launches: this.launches.size, hits: this.hits.size, aftermaths: this.aftermaths.size }; }
  takes(): readonly IceAudioTake[] { return this.log; }
  /** Actual browser decoder, panner, envelopes and room graph; PCM for review, not a shipping asset. */
  async render(seconds: number, roles?: readonly Role[]): Promise<string> {
    const context = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000);
    const selected = this.log.filter(t => !roles || roles.includes(t.role));
    const decoded = new Map<string, AudioBuffer>();
    await Promise.all([...new Set([IR, ...selected.map(t => t.url)])].map(async url => {
      const r = await fetch(url); if (!r.ok) throw new Error("Ice audio missing: " + url);
      decoded.set(url, await context.decodeAudioData(await r.arrayBuffer()));
    }));
    for (const id of new Set(selected.map(t => t.cast))) {
      const g = graph(context, decoded.get(IR)!);
      const cut = this.cuts.get(id);
      if (cut !== undefined) { g.output.gain.setValueAtTime(.92, cut); g.output.gain.linearRampToValueAtTime(0, cut + .015); }
      for (const t of selected.filter(p => p.cast === id)) {
        if (t.role === "head") duck(g, t.at);
        start(context, g, decoded.get(t.url)!, t, t.at);
      }
    }
    const buffer = await context.startRendering(), length = buffer.length, bytes = new ArrayBuffer(44 + length * 4), view = new DataView(bytes);
    const text = (at: number, s: string): void => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
    text(0, "RIFF"); view.setUint32(4, 36 + length * 4, true); text(8, "WAVEfmt "); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, 48000, true); view.setUint32(28, 192000, true);
    view.setUint16(32, 4, true); view.setUint16(34, 16, true); text(36, "data"); view.setUint32(40, length * 4, true);
    for (let c = 0; c < 2; c++) { const pcm = buffer.getChannelData(c); for (let i = 0; i < length; i++) view.setInt16(44 + (i * 2 + c) * 2, Math.round(Math.max(-1, Math.min(1, pcm[i]!)) * 32767), true); }
    const data = new Uint8Array(bytes); let binary = "";
    for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192));
    return btoa(binary);
  }
  dispose(): void { this.clear(); void this.context?.close(); this.context = null; }
}
