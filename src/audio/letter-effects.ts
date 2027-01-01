import type { LetterEffectSetting } from "../app/storage";
import type { FlightEffect } from "../ui/letter-strike";
import type { SoundCard } from "./catalog";
import { componentCard } from "./skill-library";

interface LetterLayer {
  readonly component: string;
  readonly offset: number;
  readonly duration: number;
  readonly gainDb: number;
}

/** Small windows of existing recordings, never a new baked sound per letter. */
const FLIGHT_AUDIO = {
  "fly-up": [{ component: "flyby-ice", offset: .23, duration: .17, gainDb: -27 }],
  fade: [{ component: "world-close-light", offset: .04, duration: .14, gainDb: -25 }],
  "ember-burn": [{ component: "world-close-fire", offset: .18, duration: .19, gainDb: -27 }],
  "star-burst": [{ component: "world-close-star", offset: .015, duration: .19, gainDb: -25 }],
  butterflies: [
    { component: "world-close-light", offset: .08, duration: .14, gainDb: -25 },
  ],
  petals: [
    { component: "world-close-wind", offset: .06, duration: .18, gainDb: -26 },
    { component: "world-close-star", offset: .12, duration: .13, gainDb: -33 },
  ],
} satisfies Record<FlightEffect, readonly LetterLayer[]>;
/** The strikes that keep their letter borrow the nearest departure's layers. */
export const LETTER_AUDIO: Readonly<Record<LetterEffectSetting, readonly LetterLayer[]>> = { ...FLIGHT_AUDIO,
  "ink-strike": FLIGHT_AUDIO["star-burst"], "golden-strike": FLIGHT_AUDIO["star-burst"],
  "sword-flash": FLIGHT_AUDIO["fly-up"], "jade-ripple": FLIGHT_AUDIO.fade,
};

export const LETTER_SOUNDS: readonly SoundCard[] = Object.values<readonly LetterLayer[]>(FLIGHT_AUDIO).flatMap(layers => layers.map(layer => {
  const source = componentCard("component:" + layer.component)!;
  return { ...source, id: "letter:" + layer.component, purpose: "Letter departure " + layer.component,
    size: "tiny", bus: "typing", priority: 6, lengthMs: 240 };
}));
export const letterSoundCard = (id: string): SoundCard | undefined => LETTER_SOUNDS.find(card => card.id === id);
