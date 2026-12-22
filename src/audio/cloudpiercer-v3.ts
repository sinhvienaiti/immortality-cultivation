// xa166 · r8 cleave only. Reuse the same recorded takes, offsets and fades as the existing banks.
import { crescentSoundId, type CrescentCue } from "./crescent-w1";

const array = (name: string) => "sword-array-v3:" + name;
const mark = (at: number, id: string, gain: number, send: number, rate = 1, major = false) =>
  ({ at, id, gainDb: 20 * Math.log10(gain), send, rate, major });
export const CLEAVE_CUES = [
  mark(0, array("ult-preverb-swell"), .78, .3),
  mark(.22 * 60, array("fs-hum"), .48, .2),
  mark(60, array("fs-whoosh-2"), 1, .25, .89),
  mark(72, crescentSoundId("qislash-1"), .87, .2, .86),
  mark(72, array("fs-stake-1"), 1, .3, .9),
  mark(72, array("ult-climax-boom"), 1.1, .3, 1, true),
  mark(72, array("boss-phase-shockwave"), .72, .1),
  mark(102, array("ult-close-tail"), .83, .3),
] as const;

export class CleaveCues {
  private casts: { tick: number; next: number }[] = [];
  open(tick: number) { this.casts.push({ tick, next: 0 }); }
  advance(tick: number): CrescentCue[] {
    const due: CrescentCue[] = [];
    for (const cast of this.casts) {
      while (cast.next < CLEAVE_CUES.length && tick - cast.tick >= CLEAVE_CUES[cast.next]!.at)
        due.push(CLEAVE_CUES[cast.next++]!);
    }
    this.casts = this.casts.filter(c => c.next < CLEAVE_CUES.length && tick >= c.tick);
    return due;
  }
  clear() { this.casts.length = 0; }
}
