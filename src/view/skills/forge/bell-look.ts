import { veilWall } from "./bell/heaven-bell-veil";
import { bellPlates } from "./bell/heaven-bell-court";
import { backstage } from "../../backstage";
import { cut, type Wall } from "./bell/heaven-bell-shards";
import { SIZE } from "./bell/heaven-bell-clock";
import { Side } from "./bell/heaven-bell-forms-shape";
/** The picture of Heaven Bell, round 15: it is called, stands a minute, breaks at its end (content/data/bell-clock.ts). The lab's film r14 with the siege that tries it, on the game's page, started by the rules (skill-views.ts), at the size its law uses. */
import * as THREE from "three";
import { BURST, CALL, END_AT, filmOf } from "../../../content/data/bell-clock";
import { BELL_SCALE } from "../../../content/data/heaven-bell";
import { HeavenBell } from "./bell/heaven-bell";
import { BellSiege } from "./bell/heaven-bell-siege";
import { BellLessons } from "./bell/lessons/bell-lessons";
import { labHost } from "./lab/host";
import type { ForgeLook, ForgeModule, ForgePage } from "./view";

class Skill implements ForgeModule {
  readonly group = new THREE.Group(); clock = 0; private readonly bell: HeavenBell; private readonly siege: BellSiege; private readonly more: BellLessons; private set = false; private renderer: THREE.WebGLRenderer | null = null;
  constructor(parent: THREE.Object3D, page: ForgePage, files: string, reduced: boolean, wall?: Wall, slabs?: THREE.BufferGeometry, veil?: THREE.BufferGeometry) {
    this.group.name = "heaven-bell"; parent.add(this.group);
    this.more = new BellLessons(this.group, page, files, reduced); void this.more.loaded.then(() => { this.set = true; if (this.renderer) this.more.warm(this.renderer); });
    this.bell = new HeavenBell(this.group, { ...labHost(page), dim: (k: number) => page.dim(k * this.more.quiet), scale: BELL_SCALE }, files, reduced, wall, slabs, veil); this.siege = new BellSiege(this.group, this.bell);
  }
  get ready() { return this.bell.ready && this.set; } get error() { return this.bell.error; } get active() { return this.bell.active; }
  /** The rules shield him wherever he goes (sim/wards.ts bellGuards), so the bell goes with him until it bursts. */
  get carried() { return this.bell.active && this.bell.clock < BURST; }
  get apart() { return [this.bell.apart, this.siege.apart]; }
  prepareWater(renderer: THREE.WebGLRenderer) { this.bell.prepareWater(renderer); this.siege.prepareWater(renderer); this.renderer = renderer; this.more.warm(renderer); }
  /** Its armour gave way (rules: forge-siege): the film goes on from the first mark of the ending, `s` seconds before its minute. */
  skipped = 0;
  hurry(s: number) { this.skipped = this.bell.cut = s; }
  cast(seed?: number) { this.skipped = this.bell.cut = 0; this.clock = 0; this.bell.cast(seed); this.more.cast(seed ?? 1); }
  /** This clock is the rules'. The film waits at HOLD while the bell stands; it also stands still for three ticks at the heaviest blow and has caught up by CALL. */
  update(dt: number) {
    const was = this.clock, now = this.clock += dt, film = filmOf(now + this.skipped), step = film - filmOf(was + this.skipped);
    this.bell.update(this.bell.clock >= CALL ? film - this.bell.clock : step, Math.max(0, dt - step)); this.siege.update(); this.more.update(this.bell.clock, this.bell.age);
  }
  /** How worn it is (rules: sim/bell-wall.ts bellStrain): its cracks follow. */
  worn(strain: number) { this.bell.strain = strain; }
  blocked(x: number, z: number, heavy: boolean) { this.bell.worn(Math.atan2(z, x), heavy ? 3 : 1); this.bell.answer(Math.atan2(z, x), heavy ? 2.6 : 1.5, heavy); }
  clear() { this.skipped = this.bell.cut = 0; this.clock = 0; this.bell.clear(); this.siege.clear(); this.more.clear(); }
  dispose() { this.bell.dispose(); this.siege.dispose(); this.more.dispose(); }
}

/** Beside a self of the hero: there is one bell and one siege, the hero's own. The self's blows land by the rules; nothing more is drawn for them. */
class Unseen implements ForgeModule {
  readonly group = new THREE.Group(); readonly ready = true; readonly error = null; active = false; clock = 0;
  constructor(parent: THREE.Object3D) { this.group.name = "heaven-bell-self"; parent.add(this.group); }
  cast() { this.active = true; this.clock = 0; }
  update(dt: number) { this.clock += dt; if (this.clock >= END_AT) this.clear(); }
  clear() { this.active = false; this.clock = 0; }
}

export const BELL_LOOK: ForgeLook = {
  async prepare() {
    const side = new Side();
    const wall = await backstage.steps(cut(side, SIZE));
    const slabs = await backstage.steps(bellPlates());
    const veil = await backstage.steps(veilWall(side));
    return (parent, page, files, reduced) => new Skill(parent, page, files, reduced, wall, slabs, veil);
  },
  light: "#ffd27a", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: BELL_SCALE, follows: true, court: true,
  make: (parent, own, files, reduced) => own.echo ? new Unseen(parent) : new Skill(parent, own, files, reduced),
};
