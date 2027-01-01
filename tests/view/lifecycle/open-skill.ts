import { vi } from "vitest";
import type { SkillId } from "../../../src/content/types";
import { SKILL_REGISTRY } from "../../../src/content/data/skill-registry";
import { SKILL_VIEWS } from "../../../src/view/skills/skill-views";
import { SwordFxBridge } from "../../../src/view/skills/sword-fx-bridge";
import { createSwords } from "../../../src/view/swords";
import type { Field } from "./exit";

// The player path enables the command component. Node normally omits it.
vi.mock("../../../src/view/skills/sword-components-flag", () => ({ SWORD_COMPONENTS: true }));

export const ids = SKILL_REGISTRY.map(s => s.id as SkillId);
export function openSkill(f: Field, id: SkillId) {
  const fx = SKILL_VIEWS[id].create(f.host);
  const bridge = id === "thien-ha-kiem-vu" ? new SwordFxBridge(f.renderer,
    { seat: 0, reduced: f.host.reduced, shake() {}, hitStop() {}, dim: f.stage.dim }) : null;
  const swords = bridge ? createSwords(f.renderer, 60) : null;
  const ready = Promise.all([fx.ready, bridge?.ready(), swords?.ready]);
  return { ready, fx, bridge, swords, close() { fx.dispose(); bridge?.dispose(); swords?.dispose(); } };
}
