import { BOSS_ASSETS, type BossModelId } from "../../src/content/boss-assets";
import { bossExit } from "./lifecycle/boss";
import { exits, fixtures } from "./lifecycle/exit";
import { openFilms } from "./lifecycle/films";

fixtures();
exits("Taotie films", f => {
  const films = openFilms(f);
  return { ready: films.ready, close() { f.stage.dispose(); films.close(); } };
});
for (const id of Object.keys(BOSS_ASSETS) as BossModelId[]) bossExit(id);
