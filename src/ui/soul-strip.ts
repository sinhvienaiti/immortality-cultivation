import { soulBindings, type SoulKey } from "../app/input-router";
import { SOULS, soulCost } from "../content/data/souls";
import { skillById, skillIn } from "../content/data/skill-registry";
import { CONSUMABLES, SIM } from "../content/rules";
import type { World } from "../content/types";
import { cooldownClip } from "./hud-wings";
import { keyCap, el } from "./skin";
import { itemIcon } from "./shop-view";
import { skillAuraStyle } from "./slot-aura";
import type { SoulEvents } from "./soul-events";

export const soulPrice = (balance: number, cost: number) => balance >= cost ? String(cost) : balance + "/" + cost;
export const soulCooldown = (readyAt: number, tick: number) => Math.min(1, Math.max(0, readyAt - tick) / SOULS.cooldownTicks);

export function createSoulStrip(host: HTMLElement, seat: number, testSkill?: "nhu-lai", chain=false) {
  const doc = host.ownerDocument;
  const root = el(doc, "div", "ic-bq soul-bar"), store = el(doc, "div", "soul-store");
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Skills, souls and items");
  const balance = el(doc,"strong"), count = doc.createTextNode("3"), row = el(doc,"div");
  balance.append(count);
  const beads = Array.from({length:SOULS.limit}, () => el(doc,"i"));
  row.append(...beads);
  store.append(balance, row);
  const slots = Array.from({length:7}, (_, i) => {
    const button = el(doc,"div", "soul-slot" + (i < 4 ? "" : " item"));
    if (i < 4) button.dataset.slot = String(i+2);
    const face = el(doc,"i"), cool = el(doc,"span"), cap = el(doc,"kbd"), price = el(doc,"b");
    const amount = doc.createTextNode(""), key=doc.createTextNode("");
    cap.append(key);
    face.append(cool); price.append(amount); button.append(face, cap, price);
    if (i === 4) {
      if (import.meta.env.DEV && testSkill) {
        const entry = skillById(testSkill), test = el(doc, "div", "soul-slot ready");
        const icon = el(doc, "i"), label = el(doc, "kbd");
        test.dataset.slot = "6";
        test.setAttribute("aria-label", entry.shortName);
        icon.style.backgroundImage = 'url("' + skillAuraStyle(entry).icon + '")';
        label.textContent = "Shift+6";
        test.append(icon, label);
        root.append(test);
      }
      root.append(store);
    }
    root.append(button);
    return { button, face, key, cool, amount, last:"-", sweep:-1 };
  });
  host.append(root);
  // Rewind one short pulse for successive contacts, never stack animations.
  const pulse = chain ? balance.animate?.([{scale:"1"},{scale:"1.16",offset:.23},{scale:"1"}],140) : undefined;
  pulse?.cancel();
  let keys: Readonly<Record<string,string>> | undefined, prev = -1, height = -1;
  function frame(world:World, map:Readonly<Record<string,string>>, total:number, events:SoulEvents, reduced:boolean, landed=false) {
    if (height !== doc.defaultView!.innerHeight) {
      height = doc.defaultView!.innerHeight;
      doc.documentElement.style.setProperty("--ic-quyet-top", height * .911 + "px");
    }
    if (map !== keys) {
      keys = map;
      const bindings = soulBindings(map);
      slots.forEach(({key}, i) => {
        const code = bindings[(i < 4 ? "soul-"+(i+1) : "soul-item-"+(i-3)) as SoulKey];
        key.data = keyCap(code);
        key.parentElement!.hidden = !key.data;
      });
    }
    if (total !== prev) {
      prev = total; count.data = String(total); balance.setAttribute("aria-label", total+" souls");
      beads.forEach((n,i) => n.classList.toggle("full", i < total));
    }
    if (pulse && landed && !reduced) { pulse.currentTime = 0; pulse.play(); }
    if (events.short && !reduced) balance.animate([{scale:"1"},{scale:"1.18"},{scale:"1"}],180);
    for (const slot of events.rejected) if (!reduced) slots[slot-2]?.face.animate([{translate:"0"},{translate:"-4px"},{translate:"4px"},{translate:"0"}],120);
    const cooldown = soulCooldown(world.souls![seat]!.readyAt,world.tick);
    const bag = world.consumables.seats[seat];
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]!;
      let sweep = cooldown, ready = false, label = "";
      if (i < 4) {
        const skill = skillIn(world.seats[seat]!.loadout, (i+2) as 2|3|4|5);
        const cost = soulCost(skill);
        if (s.last !== skill.id) {
          s.last = skill.id; s.face.style.backgroundImage = 'url("' + skillAuraStyle(skill).icon + '")';
          s.button.setAttribute("aria-label", skill.shortName);
        }
        if (skill.role === "guard") {
          const until = world.skills.seats[seat]!.cooldownUntil[i + 2]!;
          sweep = Math.max(sweep, Math.min(1, (until - world.tick) / SOULS.guardCooldownTicks));
        }
        ready = total >= cost; label = soulPrice(total,cost);
      } else {
        const entry = bag?.slots[i-4], item = entry?.item ?? "";
        if (s.last !== item) {
          s.last = item; s.face.style.backgroundImage = item ? 'url("' + itemIcon(item,64) + '")' : "none";
        }
        ready = !!entry?.count; label = ready ? String(entry!.count) : "";
        sweep = ready ? Math.max(0,(bag!.cooldownUntil-world.tick)*1000/SIM.tickHz/CONSUMABLES.cooldownMs) : 0;
      }
      if (s.amount.data !== label) { s.amount.data = label; s.button.classList.toggle("ready",ready); }
      if (s.sweep !== sweep) {
        s.sweep = sweep; s.cool.hidden = !sweep;
        if (sweep) s.cool.style.clipPath = cooldownClip(sweep);
      }
    }
  }
  return { root, frame, dispose() { pulse?.cancel(); root.remove(); } };
}
