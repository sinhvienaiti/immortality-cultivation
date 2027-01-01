import type { LocalState, World } from "../content/types";
import type { PaceMeter } from "../app/typing-pace";
import { accuracyPercent } from "../kit/input/text";
import { wordDamage } from "../sim/combat";
import { el } from "./skin";

// Never run the full attribute breakdown in the render loop. These four scalars
// use the same sources as readAttributes. Project actors into four safe margins.
export function createPeek(host: HTMLElement) {
  const root = el(host.ownerDocument,"aside","ch-peek");
  root.hidden = true;
  const fields = ["Health","Word power","WPM","Accuracy"].map(label => {
    const row = el(host.ownerDocument,"span","",label);
    const amount = el(host.ownerDocument,"strong");
    row.append(amount);
    root.append(row);
    return amount;
  });
  host.append(root);
  const holdMs = 280;
  const origin = host.ownerDocument.defaultView?.performance.timeOrigin ?? Infinity;
  let down = -1, pending: KeyboardEvent | undefined, position = 0, refresh = 0;
  function cancel() {
    down = -1;
    pending = undefined;
    if (!root.hidden) root.hidden = true;
  }
  // Compare two event stamps or two receipt times, never one of each.
  function tapping(now: number, end?: number) {
    const start = pending?.timeStamp;
    if (start !== undefined && end !== undefined && start > 0 && end >= start && Number.isFinite(end)) {
      const relative = start <= down && end <= now;
      const epoch = start >= origin && start <= origin + down && end <= origin + now;
      if (relative || epoch) return end - start < holdMs;
    }
    return now - down < holdMs;
  }
  function release(now: number, event?: KeyboardEvent) {
    if (event?.type === "keydown" && !pending) return;
    const short = tapping(now, event?.timeStamp);
    const tap = short ? pending : undefined;
    // A second key settles the letter once. A real hold still owns the HUD until H-up.
    if (short || event?.type !== "keydown") cancel();
    else pending = undefined;
    return tap;
  }
  function write(index: number, value: string) {
    const node = fields[index]!;
    if (node.textContent !== value) node.textContent = value;
  }
  // The HUD is anchored at the side. A crowded screen hides the readout
  // until one of the margins clears, rather than hiding an enemy.
  function frame(now: number,w: World,l: LocalState,meter: PaceMeter,width: number,height: number,
    project: (slot: number, serial: number) => {x:number; y:number; visible:boolean} | null) {
    // A short keyup may already be queued behind this frame.
    if (down < 0 || now - down < holdMs) return;
    let safe = 15;
    for (const b of w.beasts.list) {
      if (!b.alive) continue;
      const p = project(b.slot,b.serial);
      if (!p?.visible) continue;
      const x = p.x/width, y = p.y/height;
      if (x > .26 && x < .74) continue;
      const side = x < .5 ? 0 : 2;
      if (y > .06 && y < .47) safe &= ~(1 << side);
      if (y > .51 && y < .93) safe &= ~(2 << side);
      if (!safe) break;
    }
    if (!safe) { if (!root.hidden) root.hidden = true; return; }
    if (!(safe & position)) {
      position = safe & -safe;
      root.dataset.position = String(position);
    }
    if (root.hidden || now >= refresh) {
      const stats = w.words.sessions[l.seat]!.stats;
      const misses = stats.errors + stats.strays;
      write(0,String(l.hp));
      write(1,String(wordDamage(w,l.seat,"good")));
      write(2,meter.wpm ? meter.wpm.toFixed(1) : "No data");
      write(3,stats.keys ? Math.round(accuracyPercent(stats.keys-misses,misses))+"%" : "No data");
      refresh = now + 100;
      if (root.hidden) root.hidden = false;
    }
  }
  return { root, frame, release, cancel, get held(){return down >= 0;},
    get pressedAt() {
      const stamp = pending?.timeStamp;
      // Commands and lastTyping use the page clock, independent of how tapping timed the pair.
      if (stamp === undefined || !Number.isFinite(stamp) || stamp <= 0) return down;
      if (stamp <= down) return stamp;
      const relative = stamp - origin;
      return relative >= 0 && relative <= down ? relative : down;
    },
    start(now: number, tap?: KeyboardEvent) { down = now; pending = tap; } };
}
