import { Vector3, type Camera } from "three";
import type { SimEvent, World } from "../content/types";
import { filmAt } from "../sim/skill-films";
import { SOUL_HEIGHT, type SoulPose, type SoulProjection } from "./soul-layout";

/** Boss attack films continue past impact. Only the presenter reads this clock.
 * End times come from taotie-{maw,bells,beam} and Xiangliu's longest recovery. */
const bossFrames: Readonly<Record<string,number>> = {
  "taotie-van-phe": 300, "taotie-dong-dien-tran": 382, "taotie-phe-hon": 324,
};
export class FilmClock {
  private bossEnd = -1;
  private attack = -1;
  showing = false;

  read(events: readonly SimEvent[], world: World, seat: number) {
    for (const e of events) {
      if (e.type !== "telegraph") continue;
      if (e.stage === "cancel" && e.id === this.attack) this.bossEnd = -1;
      if (e.stage !== "start") continue;
      const duration = bossFrames[e.def];
      const xiangliu = e.def.startsWith("tuong-lieu-") ||
        (e.def === "vuong-goi-dan" && world.stage.boss === "tuong-lieu");
      if (!duration && !xiangliu) continue;
      this.attack = e.id;
      this.bossEnd = duration ? e.tick + duration : e.strikeTick + 61;
    }
    const t = world.tick - 1;
    this.showing = filmAt(world,seat,t) || (this.bossEnd >= 0 && t < this.bossEnd);
  }
}

// Two spare places let a hero in the strip occupy a whole column.
// Keep a cell for the lifetime of the word, including while its neighbours vanish.
const columns = [.155, .385, .615, .845];
const order = [1, 2, 5, 6, 0, 3, 4, 7];
export class SoulStrip {
  private used = 0;
  private skip = -1;
  private readonly clip = new Vector3();
  private readonly hero = new Vector3();
  private on = false;
  begin(show: boolean, camera: Camera, hero: { x: number; z: number }) {
    if (show && !this.on) {
      const pos = this.hero.set(hero.x, 1, hero.z).project(camera);
      const x = (pos.x + 1) / 2, y = (1 - pos.y) / 2;
      this.skip = y >= .50 && y <= .88 ? columns.findIndex(c => Math.abs(c - x) < .115) : -1;
    }
    this.on = show;
    this.used = 0;
  }

  reserve(p: SoulPose) {
    if (p.cell >= 0) this.used |= 1 << p.cell;
  }

  /** Keep the world anchor intact. Both renderers use this one reprojected centre. */
  place(p: SoulPose, c: SoulProjection, play: Camera, dt: number, reduced: boolean) {
    const fresh = !p.displayed;
    p.displayed = true;
    p.draw.copy(p.centre);
    c.project(p, p.centre.x, p.centre.y, p.centre.z);
    if (!this.on && p.cell < 0) return;
    if (p.cell < 0) {
      p.cell = order.find(n => n % 4 !== this.skip && !(this.used & (1 << n)))!;
      this.reserve(p);
    }
    const move = reduced || fresh ? 1 : dt / .25;
    p.slide = Math.min(1, Math.max(0, p.slide + (this.on ? move : -move)));
    if (!p.slide && !this.on) { p.cell = -1; return; }
    const u = p.slide * p.slide * (3 - 2 * p.slide);
    const x = columns[p.cell % 4]! * c.W, y = (p.cell < 4 ? .625 : .752) * c.H;
    const em = Math.min(c.max * c.scale, c.H * .043, c.W * .213 / p.emWidth);
    p.x += (x - p.x) * u;
    p.y += (y - p.y) * u;
    p.em += (em - p.em) * u;
    p.w = p.em * p.emWidth; p.h = p.em * SOUL_HEIGHT;
    const z = this.clip.copy(p.centre).project(play).z;
    p.draw.set(2 * p.x / c.W - 1, 1 - 2 * p.y / c.H, z).unproject(play);
    // New energy is born at the destination; skip only the flight from the body.
    if (fresh) p.elapsed = Math.max(p.elapsed, .36);
  }
}
