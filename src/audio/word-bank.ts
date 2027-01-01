import recorded from "./pronunciation.json";
import type { AudioPlayback } from "./hooks";

export type Speed = 1 | 1.1 | 1.2;
type Take = { file: string; durationMs: number };
export type Catalogue = Record<string, Partial<Record<Speed, Take>>>;
const key = (text: string) => text.trim().toLowerCase();

/** The index holds only durations, [1×, 1.1×, 1.2×] in ms: a word's files follow from its spelling. */
export function catalogueOf(index: Readonly<Record<string, readonly number[]>>, root = "/assets/immortality-cultivation/audio/words/"): Catalogue {
  return Object.fromEntries(Object.entries(index).map(([word, [plain, brisk, quick]]) => {
    const name = root + word.replace(/[^a-z]/g, "-");
    return [word, { 1: { file: name + "-100.ogg", durationMs: plain! }, 1.1: { file: name + "-110.ogg", durationMs: brisk! },
      1.2: { file: name + "-120.ogg", durationMs: quick! } }];
  }));
}
export const catalogue = catalogueOf(recorded);

// One independent, bounded queue. Late combat words only fill the cache.
export class WordBank {
  private readonly ready = new Map<string, AudioBuffer>();
  private readonly queue = new Set<string>();
  private readonly loading = new Set<string>();
  private readonly listeners = new Map<string, Set<() => void>>();
  private preferred?: string;
  private pinned = new Set<string>();
  private bytes = 0;
  private closed = false;

  constructor(private readonly context: AudioContext, private readonly output: () => AudioNode,
    private readonly read: (file: string) => Promise<ArrayBuffer>,
    private readonly index: Catalogue = catalogue, private readonly budget = 40 * 1024 * 1024) {}

  private files(text: string, rate: Speed) {
    const entry = this.index[key(text)];
    if (!entry) return [];
    const takes = rate === 1 ? [entry[1]] : [entry[rate], entry[1]];
    return takes.flatMap(t => t && t.durationMs > 0 && /^\/(?![\/\\])/.test(t.file) ? [t.file] : []);
  }

  warm(words: readonly string[], rate: Speed, urgent = false) {
    if (this.closed) return;
    const files = words.flatMap(w => this.files(w, rate)).filter(f => !this.ready.has(f) && !this.loading.has(f));
    if (!files.length) return;
    if (urgent) {
      const rest = [...this.queue];
      this.queue.clear();
      for (const file of files) this.queue.add(file);
      for (const file of rest) this.queue.add(file);
    } else for (const file of files) this.queue.add(file);
    this.pump();
  }

  pin(words: readonly string[], rate: Speed) {
    this.pinned = new Set(words.flatMap(w => this.files(w, rate)));
    this.warm(words, rate, true);
  }

  /** Only an active review may wait for an already requested normal take. */
  onReviewLoad(text: string, done: () => void) {
    const [file] = this.files(text, 1);
    if (this.closed || !file || (!this.loading.has(file) && !this.queue.has(file))) return;
    const callbacks = this.listeners.get(file) ?? new Set<() => void>();
    callbacks.add(done);
    this.listeners.set(file, callbacks);
    return () => {
      callbacks.delete(done);
      if (!callbacks.size) this.listeners.delete(file);
    };
  }

  // Only the requested take may jump the queue. Leave the 1× backup in place.
  prefer(text: string | undefined, rate: Speed) {
    this.preferred = text ? this.files(text, rate)[0] : undefined;
  }

  private pump() {
    while (!this.closed && this.queue.size && this.loading.size < 4) {
      const file = this.preferred && this.queue.has(this.preferred)
        ? this.preferred : this.queue.values().next().value!;
      this.queue.delete(file);
      if (this.ready.has(file) || this.loading.has(file)) continue;
      this.loading.add(file);
      void this.read(file).then(bytes => this.context.decodeAudioData(bytes)).then(buffer => {
        if (this.closed) return;
        this.ready.set(file, buffer);
        this.bytes += buffer.length * buffer.numberOfChannels * 4;
        for (const [id, old] of this.ready) {
          if (this.bytes <= this.budget) break;
          if (this.pinned.has(id)) continue;
          this.ready.delete(id);
          this.bytes -= old.length * old.numberOfChannels * 4;
        }
      }).catch(() => { /* Fall back locally, never retry this utterance. */ }).finally(() => {
        this.loading.delete(file);
        const callbacks = this.listeners.get(file);
        this.listeners.delete(file);
        this.pump();
        callbacks?.forEach(done => done());
      });
    }
  }

  find(text: string, rate: Speed) {
    if (this.context.state !== "running") return;
    // While a new tier loads, keep an already decoded take. Replay prefers 1×.
    const files = this.files(text, rate);
    if (rate !== 1) files.push(...this.files(text, rate === 1.1 ? 1.2 : 1.1));
    for (const file of files) {
      const buffer = this.ready.get(file);
      if (buffer) {
        this.ready.delete(file);
        this.ready.set(file, buffer);
        return buffer;
      }
    }
  }

  play(buffer: AudioBuffer, after: number, done: () => void): AudioPlayback {
    const ctx = this.context, source = ctx.createBufferSource(), gain = ctx.createGain();
    const start = Math.max(ctx.currentTime, after);
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(this.output());
    let ended = false;
    source.onended = () => {
      ended = true;
      source.disconnect();
      gain.disconnect();
      done();
    };
    source.start(start);
    return Object.assign(() => { if (!ended) source.stop(); }, {
      fade: () => fadeVoice(ctx, source, gain, start),
      isActive: () => !ended && ctx.currentTime < start + buffer.duration,
    });
  }

  dispose() {
    this.closed = true;
    this.queue.clear();
    this.listeners.clear();
    this.pinned.clear();
    this.ready.clear();
  }
}

// The next file can be scheduled now. A machine voice must poll the same audio clock.
export function fadeVoice(ctx: AudioContext, source: AudioBufferSourceNode, node: GainNode, start: number) {
  const now = ctx.currentTime;
  if (start > now || ctx.state !== "running") {
    source.stop();
    node.disconnect();
    return;
  }
  const until = now + .012;
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(node.gain.value, now);
  node.gain.linearRampToValueAtTime(0, until);
  source.stop(until);
  return { until, remaining: () => until - ctx.currentTime, stop: () => source.stop() };
}
