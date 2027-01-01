import { exits, fixtures } from "./lifecycle/exit";
import { ids, openSkill } from "./lifecycle/open-skill";

fixtures();
for (const id of ids.slice(20, 24)) exits(id, f => {
  const view = openSkill(f, id);
  return { ready: view.ready, close() { view.close(); f.stage.dispose(); } };
});
