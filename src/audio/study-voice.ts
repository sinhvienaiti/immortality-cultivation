import type { SettingsV1 } from "../app/storage";
import { busLevel, soundBytes } from "./hooks";
import { catalogue, WordBank } from "./word-bank";
import { WordVoice } from "./word-voice";
import { WordEvents } from "./word-events";

// Garden and path recall run without a battle mixer. Load no combat assets.
export function studyVoice(doc: Document, settings: SettingsV1, enabled: boolean, wpm: number) {
  const abort = new AbortController();
  let context: AudioContext | undefined, bank: WordBank | undefined;
  const volume = () => doc.hidden ? 0 : busLevel(settings, "pronunciation");
  const voice = new WordVoice({ bank: () => bank, volume, enabled: () => enabled && settings.pronunciation });
  const words = new WordEvents(voice, 0, wpm, []);
  let deck: readonly string[] = [];
  const unlock = (event: Event) => {
    // The capture listener runs before Garden handles Escape and disposes the deck.
    if (settings.muted || (event.type === "keydown" && (event as KeyboardEvent).key === "Escape")) return;
    if (!context && Object.keys(catalogue).length && enabled && settings.pronunciation) {
      try {
        context = new AudioContext();
        const out = context.createGain();
        out.gain.value = volume();
        out.connect(context.destination);
        bank = new WordBank(context, () => out, file => soundBytes(file, undefined, abort.signal));
        words.prepare(deck);
      } catch { /* Local speech remains available. */ }
    }
    if (context?.state === "suspended") void context.resume().catch(() => {});
  };
  const pause = () => words.pause();
  const hide = () => { if (doc.hidden) pause(); };
  doc.defaultView?.addEventListener?.("pagehide", pause);
  doc.addEventListener?.("visibilitychange", hide);
  doc.addEventListener?.("keydown", unlock, true);
  doc.addEventListener?.("pointerdown", unlock, true);
  return {
    prepare(texts: readonly string[]) {
      deck = texts;
      words.prepare(texts);
    },
    pronounce: (text: string) => words.study(text),
    dispose() {
      doc.defaultView?.removeEventListener?.("pagehide", pause);
      doc.removeEventListener?.("visibilitychange", hide);
      doc.removeEventListener?.("keydown", unlock, true);
      doc.removeEventListener?.("pointerdown", unlock, true);
      voice.dispose();
      abort.abort();
      bank?.dispose();
      void context?.close().catch(() => {});
    },
  };
}
