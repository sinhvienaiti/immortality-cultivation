import * as T from "three";
import { expect } from "vitest";
import { TAOTIE } from "../../../src/content/data/taotie";
import { createTaotieFilms } from "../../../src/view/taotie-films";
import type { Field } from "./exit";

export function openFilms(f: Field) {
  const body = new T.Group(), map = new T.Texture(), bronze = new T.MeshStandardMaterial({ map });
  const cauldron = new T.BoxGeometry();
  let freed = 0;
  map.addEventListener("dispose", () => freed++);
  const films = createTaotieFilms(f.renderer, body, { mouth: body, cauldron: body }, bronze, cauldron,
    { reduced: () => false, shake() {}, cue() {} });
  return {
    ready: films.ready,
    play() {
      for (const def of [TAOTIE.cone, TAOTIE.stomp, TAOTIE.pull]) {
        expect(films.start(def, 0, -8), def).toBe(true);
        films.frame(.2);
      }
    },
    close() {
      films.dispose();
      expect(freed, "borrowed bronze").toBe(0);
      map.dispose(); bronze.dispose(); cauldron.dispose();
    },
  };
}
