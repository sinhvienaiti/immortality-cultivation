/** The picture of Earthsplitter: the lab's film r11 on the game's page. */
import { END } from "../../../content/data/earth-clock";
import { EARTH_SCALE } from "../../../content/data/earthsplitter";
import { EarthSword } from "./earth/earth-sword";
import { filmLook } from "./film-look";

export const EARTH_LOOK = filmLook({ name: "earth-sword", light: "#ffb45a", scale: EARTH_SCALE, end: END, film: (parent, host, files, reduced) => new EarthSword(parent, host, files, reduced) });
