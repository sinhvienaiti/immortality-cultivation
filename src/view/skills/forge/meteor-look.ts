/** The picture of Meteor Fall: the lab's film r14 on the game's page, started by the rules (skill-views.ts), at the size its law uses. */
import { METEOR_SCALE } from "../../../content/data/meteor-fall";
import { labHost } from "./lab/host";
import { MeteorFall } from "./meteor/meteor-fall";
import type { ForgeLook } from "./view";

export const METEOR_LOOK: ForgeLook = {
  light: "#ff9a4a", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: METEOR_SCALE, court: true,
  make: (parent, own, files, reduced) => new MeteorFall(parent, { ...labHost(own), light: own.light, jolt: (px, seconds) => own.slam(0, px, seconds) }, files, reduced),
};
