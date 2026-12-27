import { PRIORITY_SLOTS, skillIn } from "../content/data/skill-registry";
import { SIM } from "../content/rules";
import type { GateId, Loadout, PointU, SimEvent } from "../content/types";
import { insideShape } from "../local/zones";

/** Read each settled tick, independent of render rate. Never feeds back into the sim or the save. */
export function passLesson(battle: number) {
  let count = 0, hints = 0, nextHint = 0;
  const warnings = new Set<number>();
  const sealed = new Set<number>();
  const gates = new Map<number, GateId>();
  const sides = new Set<GateId>();
  const pack = new Set<number>();
  const swept = new Set<number>();
  let escaped = -1, howl = -1, packHit = false;
  let sweep: string | undefined;
  const broken = new Map<number, number>();
  let sealHint = false;

  function observe(events: readonly SimEvent[], hero: PointU, kit: Loadout): string | undefined {
    let hint: string | undefined;
    if (!events.length) return;
    const suggest = (tick: number, text: string) => {
      if (!count && hints < 3 && tick >= nextHint && !hint) {
        hint = text;
        nextHint = tick + 8 * SIM.tickHz;
      }
    };
    const slot = (role: "guard" | "attack", index = 0) => {
      const slots = PRIORITY_SLOTS.filter(i => skillIn(kit, i).role === role);
      const n = slots[index] ?? slots[0];
      return n ? "slot " + n : role === "guard" ? "a guard skill" : "an attack skill";
    };

    for (const e of events) {
      // Keep the player's picks. They can still swap a missing role during prep.
      if (e.type === "phase" && e.phase === "prep" && battle <= 3) {
        const roles = PRIORITY_SLOTS.map(i => skillIn(kit, i).role);
        if (battle === 3 && !roles.includes("energy")) suggest(e.tick, "Equip an ultimate to practice the Space release.");
        else if (battle === 2 && roles.filter(r => r === "attack").length < 2) suggest(e.tick, "Try a second attack for the chase.");
        else if (battle === 1 && !roles.includes("attack")) suggest(e.tick, "Equip an attack to pair with slot 1.");
        else if (battle === 1 && !roles.includes("guard")) suggest(e.tick, "Try a guard skill against the wolves.");
      }
      if (e.type === "wave-start") {
        warnings.clear(); gates.clear(); sides.clear(); pack.clear(); sealed.clear();
        broken.clear();
        escaped = howl = -1;
        packHit = false;
        sweep = undefined;
        if (battle === 1) suggest(e.tick, "Type slot 1 then " + slot("attack") + " cleanly, or use " + slot("guard") + " for cover.");
        if (battle === 4) suggest(e.tick, "Hit foes from both gates this wave.");
      }
      if (battle === 1 && e.type === "path-pattern" && e.path === "sword" && e.state === "success") count++;

      if (e.type === "telegraph" && ((battle === 2 && e.def.startsWith("nham-vien-throw-")) ||
          (battle === 6 && e.def === "vuong-thiet-boi-xung"))) {
        const inside = insideShape(e, Math.round(hero.x / SIM.uPerMm), Math.round(hero.z / SIM.uPerMm));
        if (e.stage === "start" && inside) {
          warnings.add(e.id);
          suggest(e.tick, battle === 2 ? "Step out of the circle and sweep the line with " + slot("attack", 1) + "."
            : "Sidestep the charge, then clear the pack.");
        } else if (warnings.delete(e.id) && e.stage === "strike" && !inside) {
          escaped = e.tick;
        }
      }

      if (battle === 3) {
        if (e.type === "word-assigned" && e.kind === "seal" && !sealHint) {
          suggest(e.tick, "Type the seal and strike again to break the wolf’s guard.");
          if (hint) sealHint = true;
        }
        if (e.type === "death") broken.delete(e.beast.serial);
        if (e.type === "posture") {
          const id = e.beast.serial;
          if (e.stage === "change" && e.source === "seal" && e.value > 0) sealed.add(id);
          if (e.stage === "recover") { sealed.delete(id); broken.delete(id); }
          if (e.stage === "break" && sealed.delete(id) && e.source?.startsWith("slot")) {
            // Survival can shorten the normal six seconds to respect the control cap.
            broken.set(id, e.brokenUntil ?? e.tick + 6 * SIM.tickHz);
          }
        }
        if (e.type === "cast" && e.state === "resolved" && typeof e.slot === "number" &&
            skillIn(kit, e.slot).role === "energy" && [...broken.values()].some(end => e.tick < end)) {
          count++;
          broken.clear();
        }
        if (e.type === "word-assigned" && e.slot && skillIn(kit, e.slot).role === "energy") {
          suggest(e.tick, "Prepare slot " + e.slot + " and press Space when the wolf falls.");
        }
      }

      if (battle === 4) {
        if (e.type === "spawn") gates.set(e.beast.serial, e.gate);
        if (e.type === "hit" && e.bucket === "typed") {
          const gate = gates.get(e.beast.serial);
          if (gate && sides.size < 2) {
            sides.add(gate);
            if (sides.has("A") && sides.has("B")) count++;
          }
        }
      }
      if (battle === 5 && e.type === "telegraph" && e.def === "lang-dau-dan-howl") {
        if (e.stage === "start") {
          suggest(e.tick, "Save a wide attack for the wolves called by the howl.");
        } else if (e.stage === "strike") {
          // A cancelled call and survivors of an older call cannot satisfy this lesson.
          pack.clear();
          howl = e.tick;
          sweep = undefined;
        }
      }
      if (e.type === "spawn" && e.summoned && (battle === 5 || battle === 6)) pack.add(e.beast.serial);
      if (battle === 2 || battle === 5) {
        const cue = battle === 2 ? escaped : howl;
        if (cue >= 0 && e.tick > cue && e.tick <= cue + 12 * SIM.tickHz) {
          if (e.type === "cast" && e.state === "resolved" && typeof e.slot === "number" &&
              ["attack", "energy"].includes(skillIn(kit, e.slot).role)) {
            sweep = e.skill;
            swept.clear();
          }
          if (e.type === "hit" && e.bucket === "typed" && sweep && e.skill === sweep && (battle === 2 || pack.has(e.beast.serial))) {
            swept.add(e.beast.serial);
            if (swept.size >= 2) {
              count++;
              if (battle === 2) escaped = -1;
              else howl = -1;
              sweep = undefined;
            }
          }
        }
      }
      if (battle === 6 && escaped >= 0 && e.type === "hit" && e.bucket === "typed" && pack.has(e.beast.serial)) packHit = true;
      if (e.type === "death" && pack.delete(e.beast.serial) && battle === 6 && !pack.size && packHit) {
        count++;
        packHit = false;
      }
    }
    if (hint && !count) { hints++; return hint; }
  }
  return { observe, get count() { return count; }, get hints() { return hints; } };
}
