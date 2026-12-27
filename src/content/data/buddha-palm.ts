// LUẬT TẠM, chờ thiết kế
import { TEMPEST_PALMS } from "./tempest-palms";

export const TOUCH = 364, END = 846; // r17, including the 120-tick rest and court repair
const palms = TEMPEST_PALMS.effect;
const sum = (field: "w100" | "capW100") => palms.strikes.reduce((n, strike) => n + strike[field], 0);

export const BUDDHA_PALM: typeof TEMPEST_PALMS = {
  ...TEMPEST_PALMS, id: "nhu-lai", name: "Buddha Palm",
  effect: {
    ...palms, minMm: 0, maxMm: 0, releaseTick: 22, endTick: END,
    strikes: [{ tick: TOUCH, acrossMm: 0, alongMm: 0, radiusMm: 26_000, great: true,
      w100: sum("w100"), capW100: sum("capW100"), pushMm: 0 }],
  },
};
