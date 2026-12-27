import { CODE_BOSSES } from "../../src/content/boss-assets";
import { bossExit } from "./lifecycle/boss";
import { fixtures } from "./lifecycle/exit";

fixtures();
for (const id of CODE_BOSSES) bossExit(id);
