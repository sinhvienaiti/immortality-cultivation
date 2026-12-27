import type { FrameInfo } from "../../../app/contracts";
import { END } from "../../../content/data/blood-moon-clock";
import { BLOOD_MOON_SCALE } from "../../../content/data/blood-moon";
import type { ForgeFx, World } from "../../../content/types";
import type { SkillViewHost } from "../skill-views";
import { filmLook } from "./film-look";
import { BloodMoon4 } from "./moon/blood-moon4";
import { MoonPins } from "./moon/pins";
import { EchoedView } from "./view";

/** Keep the film's pin reader local to this player and match. */
export class MoonView extends EchoedView {
  constructor(host: SkillViewHost, private readonly pins = new MoonPins()) {
    super(host, "tram-huyet-nguyet", filmLook({
      name: "blood-moon4", light: "#ff2a1c", scale: BLOOD_MOON_SCALE, end: END,
      film: (parent, page, _files, reduced) => new BloodMoon4(parent, page, pins, reduced),
    }));
  }
  override onEvent(event: { readonly forge?: ForgeFx; readonly seat: number }, world: World) {
    const fx = event.forge;
    if (fx?.stage === "forge-cast" && fx.echo === undefined) {
      this.pins.castId = fx.castId;
      this.pins.world = world;
    }
    super.onEvent(event, world);
  }
  override frame(world: World, info: FrameInfo) {
    this.pins.world = world;
    super.frame(world, info);
  }
}
