import { RUNAWAY } from "../content/data/runaway";
import { U_PER_M } from "../sim/fixed";
import { anchor, type Runaway } from "../sim/living/runaway";
import { VIEW } from "../view/renderer";

export const LABEL = { ...RUNAWAY.label, font: 30 } as const;
type Box = { id: number; left: number; top: number };
type Layout = { tick: number; width: number; height: number; labels: readonly Box[] };
const radians = Math.PI / 180;
const sin = Math.sin(VIEW.tiltDeg * radians), cos = Math.cos(VIEW.tiltDeg * radians);
const focal = 0.5 / Math.tan(VIEW.fovDeg * radians / 2);

// Camera B looking north at the pass. World coordinates in metres, CSS pixels out.
export function projectRunner(x: number, z: number, width: number, height: number) {
  const offset = z - VIEW.lookZM;
  const scale = height * focal / (VIEW.distanceM - offset * cos);
  return { x: width / 2 + x * scale, y: height / 2 + offset * sin * scale };
}

export function runawayModel(s: Runaway, width: number, height: number, previous?: Layout) {
  // At 1080p an integer depth step can round up to five pixels. Smooth
  // only consecutive draws. Seek, resize and initial draw use the exact anchor.
  const prior = previous?.width === width && previous.height === height && previous.tick + 1 === s.tick
    ? previous.labels : undefined;
  const labels = s.runners.map(r => {
    // Keep subpixels until the final screen conversion.
    const point = anchor(r.lane,r.z,100);
    const old = prior?.find(b => b.id === r.id);
    const top = Math.round(point.y*height/72000-LABEL.height);
    return {id:r.id, left:Math.round(width/2+(point.x/100-640)*height/720-LABEL.width/2),
      top:old ? Math.min(old.top+4,top) : top};
  });
  const runners = s.runners.map(r => ({
    id:r.id, word:r.word, group:r.group, soul:r.soul, hidden:r.hidden,
    typed:s.lock === r.id ? s.typed.length : 0, x:r.x/U_PER_M, z:r.z/U_PER_M,
    urgent:r.due - s.tick <= Math.ceil(720 * (r.word.length + 1) / s.wpm),
    ticksLeft:r.due-s.tick, label:labels.find(b => b.id === r.id)!,
  }));
  return { tick:s.tick, width, height, labels, runners, group:s.streak ? s.group : null, streak:s.streak,
    gate:s.gate, ticksLeft:Math.max(0,RUNAWAY.duration-s.tick), events:s.events.slice() };
}
export type RunawayModel = ReturnType<typeof runawayModel>;
