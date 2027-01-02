/** What the mode hands to the game (CHE_DO_GO_THUONG.md section 6). It never touches the game's save. */
export type ScriptureMode = "time" | "words" | "passage" | "custom" | "zen" | "review";

export interface ScriptureResult {
  readonly v: 1;
  /** Unique per run: the host uses it to never pay twice. */
  readonly id: string;
  /** Wall clock, ms. */
  readonly endedAt: number;
  readonly mode: ScriptureMode;
  /** Seconds (time) or words. */
  readonly size: number;
  readonly textId: string | null;
  readonly wpm: number;
  readonly raw: number;
  readonly accuracy: number;
  readonly consistency: number;
  readonly words: number;
  readonly cleanWords: number;
  readonly bestChain: number;
  /** After the accuracy settlement. */
  readonly ink: number;
  /** Points of the page, the same measure for every player. */
  readonly score: number;
  readonly chest: 0 | 1 | 2 | 3 | 4;
  readonly missed: readonly string[];
}

export interface ScriptureHost {
  onResult(result: ScriptureResult): void;
  openSettings(): void;
  exit(): void;
}


export { mountScripture } from "./ui/page";
