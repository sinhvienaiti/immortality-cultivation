/** The picture of Tidebreaker: the lab's film r19 on the game's page. */
import { WATER_SCALE } from "../../../content/data/tidebreaker";
import { END } from "../../../content/data/water-clock";
import { filmLook } from "./film-look";
import { WaterSword } from "./water/water-sword";

export const WATER_LOOK = filmLook({ name: "water-sword", light: "#7fd8ee", scale: WATER_SCALE, end: END, film: (parent, host, _files, reduced) => new WaterSword(parent, host, reduced) });
