/** Prep-only slot 4 selection. The app sends the same replayable loadout command as other loadout choices. */
import type { CommandSink, Presenter } from "../app/contracts";
import { kiemSkill } from "../content/data/school-kiem";
import type { Slot4Choice, World } from "../content/types";
import { slotAuraStyle } from "./slot-aura";

export const SLOT4_CHOICES: readonly Slot4Choice[] = ["lac-kiem-tran", "nguyet-nhan-lien-hoan", "frost-lance"];

export function createSlot4Choice(host: HTMLElement, send: CommandSink, seat = 0): Presenter {
  const doc = host.ownerDocument;
  const panel = doc.createElement("fieldset");
  panel.className = "ic-panel ic-slot4-choice";
  // Keep the prep HUD/timer above and the shop drawer to the right unobstructed.
  panel.style.cssText = "position:absolute;left:16px;top:220px;z-index:50;box-sizing:border-box;max-width:calc(100% - clamp(260px, 21vw, 400px) - 40px);padding:10px;pointer-events:auto";
  const legend = doc.createElement("legend");
  legend.textContent = "Slot 4";
  panel.append(legend);
  let current: World | null = null;
  const buttons = SLOT4_CHOICES.map(choice => {
    const def = kiemSkill(4, "ward", choice);
    const button = doc.createElement("button");
    button.type = "button";
    button.style.cssText = "display:inline-flex;align-items:center;gap:8px;margin:4px;padding:8px;color:inherit;background:#172333;border:1px solid #859cba;border-radius:6px;font:inherit";
    const icon = doc.createElement("img");
    icon.src = slotAuraStyle(4, def.effect.kind).icon;
    icon.alt = "";
    icon.width = icon.height = 42;
    button.append(icon, doc.createTextNode(def.name + " · " + def.cooldownMs / 1000 + " s"));
    button.addEventListener("click", () => {
      if (current?.phase !== "prep") return;
      const loadout = current.seats[seat]?.loadout;
      if (loadout === undefined) return;
      send({ type: "loadout", seat, guard: loadout.guard, tamPhap: loadout.tamPhap, slot4: choice });
    });
    panel.append(button);
    return button;
  });
  host.append(panel);
  panel.hidden = true;
  return {
    onEvents() {},
    frame(world): void {
      current = world;
      panel.hidden = world.phase !== "prep";
      const choice = world.seats[seat]?.loadout.slot4 ?? "lac-kiem-tran";
      buttons.forEach((button, index) => {
        const chosen = SLOT4_CHOICES[index] === choice;
        button.setAttribute("aria-pressed", String(chosen));
        button.style.borderColor = chosen ? "#e6d5a1" : "#859cba";
      });
    },
    dispose(): void { current = null; panel.remove(); },
  };
}
