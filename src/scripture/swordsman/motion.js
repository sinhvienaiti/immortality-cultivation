// All times in ms. Only complete sheets enter the move graph.
const low = ["chem-cheo", "dam", "thap", "nhay"];
export const attacks = [...low, "hat", "xoay", "ket"];
const clamp = x => Math.max(0, Math.min(1,x));
const ease = x => clamp(x)**2 * (3-2*clamp(x));

export class Motion {
  constructor(atlas, seed=1904) {
    this.moves = attacks.filter(name => atlas.moves.includes(name));
    if (!this.moves.length) throw Error("No complete attack");
    this.atlas = atlas;
    this.seed = seed;
    this.next = this.moves[0];
    this.age = this.clock = 0;
    this.gap = 150;
    this.left = 0;
    this.mode = "rest";
  }

  choose(previous) {
    const others = this.moves.filter(name => name!==previous);
    let preferred = others.filter(name => name!=="ket");
    if (low.includes(previous) && preferred.includes("hat")) return "hat";
    if (previous==="hat") {
      const high = preferred.filter(name => name==="chem-cheo" || name==="thap");
      if (high.length) preferred = high;
    }
    if (!preferred.length) preferred = others;
    this.seed = (Math.imul(this.seed,1664525)+1013904223)>>>0;
    return preferred[Math.floor(this.seed/4294967296*preferred.length)] ?? previous;
  }

  plan(big=this.left===1) {
    return big && this.moves.includes("ket") && (this.move!=="ket" || this.moves.length===1)
      ? "ket" : this.next;
  }

  key(big) {
    const name = this.plan(big);
    this.gap = Math.min(300, Math.max(60, this.clock-(this.previous ?? (this.clock-230))));
    this.previous = this.clock;
    this.age = 0;
    this.mode = "fight";
    this.move = name;
    this.next = this.choose(name);
    this.left = Math.max(0,this.left-1);
    this.contact = Math.min(16,this.gap*.24);
    this.follow = this.contact + this.gap*.43;
    this.recover = this.follow + this.gap*.16;
    this.ready = this.recover + this.gap*.11;
    this.bridge = this.ready + (this.gap>=130 ? this.gap*.105 : 0);
  }

  miss() {
    this.mode = "dizzy";
    this.age = 0;
  }

  step(ms, held=0) {
    this.clock += ms;
    this.age += ms-held;
    if (this.age>=5600) this.mode = "sit";
    else if (this.mode==="dizzy" && this.age>=710) this.mode = "rest";
  }

  pose() {
    const t=this.age;
    if (this.mode==="fight") {
      if (t<this.contact) return this.move+(this.move==="nhay" && t>=this.contact*.48 ? 4 : 3);
      if (t<this.follow) return this.move+(this.move==="nhay" ? 5 : 4);
      if (t<this.recover) return this.move+(this.move==="nhay" ? 6 : 5);
      if (t<this.ready) return this.move+6;
      if (t<this.bridge && this.plan()===this.move) return this.plan()+1;
      return this.plan()+2;
    }
    if (this.mode==="sit" && this.atlas.moves.includes("thien"))
      return "thien"+Math.min(4,1+Math.floor((t-5600)/125));
    if (this.mode==="dizzy" && t>=115 && this.atlas.moves.includes("choang"))
      return "choang"+Math.min(6,1+Math.floor((t-115)/96));
    return this.moves[0]+1;
  }

  // Shear translates the shoulders along a curve without shifting the sole.
  transform(id, time=this.age, impact=false) {
    const c=this.atlas.cells[id];
    const air=c.air, [px,py]=air ? c.hip : c.foot;
    let lean=0, stretch=0, x=-112, y=0;
    if (impact) {
      stretch=.035;
      lean=.042;
    } else if (this.mode==="fight" && time<this.ready) {
      const launch=1-ease(time/this.contact);
      const hit=1-ease((time-this.contact)/(this.ready-this.contact));
      stretch=.035*hit-.058*launch;
      lean=.042*hit-.068*launch;
    } else if (this.mode==="dizzy") {
      const d=Math.max(0,time-115);
      lean=-.065*Math.sin(d/45)*Math.exp(-d/250);
    } else {
      stretch=.006*Math.sin(this.clock*Math.PI/1450);
      lean=.008*Math.sin(this.clock*Math.PI/1800);
    }
    if (air) {
      const u=clamp(time/this.contact);
      x=-62+30*u;
      y=80+74*4*u*(1-u);
    }
    const sx=.54*(1+stretch), sy=.54*(1-stretch);
    return {id, point:([u,v])=>[x+(u-px)*sx+(py-v)*lean*.54,y+(py-v)*sy]};
  }
}
