/** Key sounds: the kit's recorded keyboard sets, played for the run's own events. Without the sets the page is silent. */
import { loadKeyboardCatalog, settleKeyboardChoice, timedBytes, timedJson, TypingSounds, typingFeelKeysBase, type KeyboardCatalog, type KeyboardSoundChoice } from "../../kit/feedback/typing-fx/audio";
import type { EngineEvent } from "../sim/engine";
import type { SLIPS } from "../store";

const OFF: KeyboardSoundChoice = { value: "off", label: "Off" };
const SILENT: KeyboardCatalog = { options: [OFF], state: "missing" };

export class KeySounds {
  private readonly sounds = new TypingSounds();
  private catalog = SILENT;
  private loading: AbortController | null = null;
  private loaded = "off";
  private wanted: string | null = null;
  /** Browsers allow sound only after a key or a click. */
  private awake = navigator.userActivation?.hasBeenActive ?? false;
  private gone = false;
  readonly ready: Promise<void>;

  constructor() {
    const base = typingFeelKeysBase(import.meta.env.VITE_TYPING_FEEL_ORIGIN as string | undefined);
    this.ready = base === null ? Promise.resolve() : loadKeyboardCatalog(base, { fallback: [], fetchJson: timedJson() }).then((catalog) => {
      if (this.gone) return;
      if (catalog.state !== "ready") return console.warn("scripture: no key sounds, the catalogue did not load.");
      this.catalog = catalog;
      this.use();
    });
  }

  get choices(): readonly KeyboardSoundChoice[] { return this.catalog.options; }
  /** What plays for the saved choice; the save itself is never changed for a set that is missing today. */
  chosen(saved: string | null): string { return settleKeyboardChoice(saved, this.catalog, OFF).id; }

  /** `preview`: let the player hear the set once it is loaded. */
  set(saved: string | null, volume: number, preview = false): void {
    this.wanted = saved;
    this.sounds.setVolume(volume / 100);
    this.use(preview);
  }

  /** The first key or click. */
  wake(): void {
    if (this.awake) return;
    this.awake = true;
    this.use();
  }

  private use(preview = false): void {
    if (!this.awake || this.gone) return;
    const id = this.chosen(this.wanted);
    if (id === this.loaded) { if (preview) this.sounds.play("word"); return; }
    this.loading?.abort();
    this.loaded = id;
    const choice = this.catalog.options.find((item) => item.value === id);
    if (choice?.manifest === undefined) { this.sounds.use("off"); return; }
    const { signal } = this.loading = new AbortController();
    void this.sounds.loadKeyboardManifest(choice.manifest, id, choice.label, timedJson(), timedBytes(), true, signal).then((load) => {
      if (signal.aborted || this.gone) return;
      if (load.keys === 0) { console.warn("scripture: key sounds " + id + " did not load."); this.loaded = "off"; }
      else if (preview) this.sounds.play("word");
    });
  }

  /** One key gives one sound: the word's when it ends a word, else the key's. `slip`: how a mistake sounds. */
  play(events: readonly EngineEvent[], slip: (typeof SLIPS)[number]): void {
    if (!this.awake || this.loaded === "off") return;
    this.sounds.resume();
    const plain = slip === "any";
    const word = events.find((event) => event.type === "word");
    if (word !== undefined && plain) return this.sounds.space();
    if (word !== undefined) return word.correct ? this.sounds.complete(word.clean, word.chain) : this.sounds.space();
    const key = events.find((event) => event.type === "key");
    if (key !== undefined) { if (key.ok || plain) this.sounds.key(key.pos); else if (slip === "soft") this.sounds.wrong(); }
  }

  /** The end is near: one full stroke of the space bar. */
  warn(): void { if (this.awake && this.loaded !== "off") this.sounds.complete(true, 1); }

  dispose(): void {
    this.gone = true;
    this.loading?.abort();
    this.sounds.dispose();
  }
}
