import { Sutra12wFilm } from "./buddha/sutra12w";
import type { ForgeLook } from "./view";

/** The hand and print share the lab's metres. The caster stands at local z=3. */
export const BUDDHA_LOOK: ForgeLook = {
  light: "#ffd27a", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], forward: 3, follows: true, marched: true,
  make: (parent, page) => new Sutra12wFilm(parent, page),
};
