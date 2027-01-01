import { backstage } from "../../backstage";
import { earthBlocks, type EarthBlocks, ring, splitSteps, toothGeometry } from "./earth/earth-rock";
/** The picture of Earthsplitter: the lab's film r11 on the game's page. */
import { END } from "../../../content/data/earth-clock";
import { EARTH_SCALE } from "../../../content/data/earthsplitter";
import { EarthSword, earthMap } from "./earth/earth-sword";
import { filmLook } from "./film-look";

const earth = (map?: import("./earth/earth-cracks").Ground, shape?: import("three").BufferGeometry, blocks?: EarthBlocks) => filmLook({
  name: "earth-sword", light: "#ffb45a", scale: EARTH_SCALE, end: END, film: (parent, host, files, reduced) => new EarthSword(parent, host, files, reduced, map, shape, blocks) });

export const EARTH_LOOK = {
  ...earth(),
  async prepare() {
    await backstage.steps(splitSteps());
    const teeth = ring(5);
    const map = await backstage.steps(earthMap(teeth));
    const shape = await backstage.steps(toothGeometry(teeth));
    return earth(map, shape, await backstage.steps(earthBlocks())).make;
  },
};
