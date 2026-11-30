import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { SimCommand, TalismanId, World } from "../../src/content/types";
import { dropTalisman, onTalismanWord, stepTalismans } from "../../src/sim/talismans";
import { createWorld } from "../../src/sim/world";
import { stepWords } from "../../src/sim/words";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

export const result = (uid: number, seat = 0, over: Partial<Extract<SimCommand, { type: "trial-result" }>> = {}): Extract<SimCommand, { type: "trial-result" }> => ({
  type: "trial-result", seat, uid, accBps: 9800, speedBps: 11500, questionErrors: 0, slips: 0, timedOut: false, quit: false, keysDigest: "00000000", ...over,
});
export function setup(seats = 1): World {
  const first = testHeader().seats[0]!;
  const header = testHeader({ mode: "survival", skillMode: "talisman", deck: coldDeck(), seats: Array.from({ length: seats }, (_, seat) => ({ ...first, seat, human: true })) });
  const w = createWorld(stage, header.seed, header); w.phase = "wave";
  w.heroes!.forEach(h => Object.assign(h, { x: 0, z: 0 })); stepWords(w);
  return w;
}
export function queue(w: World, id: TalismanId = "cloudpiercer", seat = 0): number {
  w.heroes!.forEach((h, i) => { h.x = i === seat ? 0 : 900000; h.z = 0; });
  dropTalisman(w, id, 0, 0, "elite"); const uid = w.talismans!.ground.at(-1)!.uid;
  stepTalismans(w); onTalismanWord(w, seat, uid); return uid;
}

