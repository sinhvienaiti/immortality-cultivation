// Vite dev page only. No storage, match, or mutation of the game's registry.
import { admitNewSkills, defaultLoadout, pickSkill } from "../app/skill-loadout";
import { skillById, visibleSkills } from "../content/data/skill-registry";
import type { SkillEntry, SkillId, World } from "../content/types";
import type { FrameInfo } from "../app/contracts";
import { applySkin } from "../ui/skin";
import { createSkillLoadout } from "../ui/skill-loadout";
import { skillElements, type ElementKey } from "../ui/skill-book";

const samples: [string, ElementKey, SkillId][] = [
  ["Ember Dragon", "fire", "ngu-kiem-giang"], ["Tide Dragon", "water", "frost-lance"],
  ["Thunder Dragon", "thunder", "nhat-tuyen-khai-son"], ["Stone Dragon", "earth", "hoi-kiem-ho-than"],
  ["Venom Dragon", "poison", "thien-ha-tinh-ha"], ["Golden Dragon", "sword", "van-kiem"],
  ["Sky Whale", "water", "thien-ha-tinh-ha"], ["Storm Sword", "thunder", "phi-kiem-tran"],
  ["Flame Sword", "fire", "ngu-kiem-giang"], ["River Sword", "water", "nhat-tuyen-xuyen-van"],
  ["Mountain Ward", "earth", "hoi-kiem-ho-than"], ["Venom Blade", "poison", "phi-kiem-tran"],
  ["Spirit Ward", "spirit", "hoi-kiem-ho-than"], ["Lunar Strike", "moon", "nguyet-nhan-lien-hoan"],
  ["Ash Barrage", "fire", "nguyet-nhan-man-nguyet"], ["Thunder Ward", "thunder", "hoi-kiem-ho-than"],
  ["Tidal Sword Rain", "water", "thien-ha-tinh-ha"],
];
const elements = { ...skillElements };
const registry: SkillEntry[] = [...visibleSkills(), ...samples.map(([name, element, base], i) => {
  const entry = skillById(base);
  const id = ("sample-" + i) as SkillId;
  elements[id] = element;
  const icon = i < 5 || i === 6 ? "xu28/" + name.toLowerCase().replace(" ", "-") + "-192.png" : entry.icon;
  return { ...entry, id, def: { ...entry.def, id, name }, icon, shortName: name, addedOn: "2026-12-24" };
})];
applySkin(document, 100);
const host = document.querySelector("main")!;
let save = admitNewSkills(defaultLoadout(), registry);
const picker = createSkillLoadout(host, {
  registry, elements, save: () => save,
  onPick(slot, id) { save = pickSkill(save, slot, id, registry); return true; },
});
picker.frame({ phase: "prep" } as World, {} as FrameInfo);
const trigger = host.querySelector("button")!;
trigger.style.cssText = "top:4px;left:50%";
trigger.click();
document.addEventListener("keydown", event => {
  if (!picker.isOpen) return;
  if (/^[a-z]$/i.test(event.key)) picker.handleLetter(event.key);
  else {
    const keys = { ArrowUp: "arrow-up", ArrowDown: "arrow-down", ArrowLeft: "arrow-left", ArrowRight: "arrow-right", Escape: "escape", Enter: "enter", Space: "ultimate" } as const;
    if (event.key === "Tab") {
      const buttons = [...host.querySelectorAll<HTMLButtonElement>(".ic-loadout button")].filter(b => b.getClientRects().length);
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    } else {
      const action = keys[event.code as keyof typeof keys];
      if (!action) return;
      picker.handleAction(action);
    }
  }
  event.preventDefault();
});
