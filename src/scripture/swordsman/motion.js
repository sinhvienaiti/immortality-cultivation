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

  choose(previous, wordEnd) {
    const others = this.moves.filter(name => name!==previous);
    let preferred = others.filter(name => name!=="ket");
    if (low.includes(previous) && preferred.includes("hat")) return "hat";
    // At a word boundary a fresh opening can also thrust, spin or jump.
    if (previous==="hat" && !wordEnd) {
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
    this.next = this.choose(name,big);
    this.left = Math.max(0,this.left-1);
    this.contact = name==="nhay" ? 26 : Math.min(16,this.gap*.24);
    this.follow = this.contact + this.gap*.43;
    // Give both drawings time to settle even after a fast burst. A new
    // key always interrupts these tails, so no catch-up queue is needed.
    this.recover = this.follow + Math.max(54,this.gap*.25);
    this.ready = this.recover + Math.max(68,this.gap*.32);
    this.bridge = this.ready + 58;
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
      // A low backswing ends over the rear foot. Use the extra drawing
      // when the next guard would flip the blade across the whole body.
      const next=this.plan();
      if (t<this.bridge) {
        if (this.move==="ket" && next==="chem-cheo") return "ket1";
        if (next===this.move || this.move==="ket" ||
            (next==="ket" && this.move!=="hat") ||
            (this.move==="thap" && next==="hat")) return next+1;
      }
      return next+2;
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
    let stretch=.006*Math.sin(this.clock*Math.PI/1450);
    let lean=.008*Math.sin(this.clock*Math.PI/1800), x=-112, y=0;
    if (impact) {
      stretch=.035;
      lean=.042;
    } else if (this.mode==="fight" && time<this.ready+65) {
      const launch=1-ease(time/this.contact);
      const hit=1-ease((time-this.contact)/(this.recover-this.contact));
      const recoil=ease((time-this.follow)/(this.recover-this.follow)) *
        (1-ease((time-this.recover)/(this.ready+65-this.recover)));
      const settle=ease((time-this.ready)/65);
      stretch=stretch*settle+.035*hit-.058*launch-.018*recoil;
      lean=lean*settle+.042*hit-.068*launch-.044*recoil;
    } else if (this.mode==="dizzy") {
      const d=Math.max(0,time-115);
      lean=-.065*Math.sin(d/45)*Math.exp(-d/250);
    }
    // The crossed feet meet under the hips rather than at the rear heel.
    // The seat breathes in one drawing: blending two shows a double hat.
    if (id==="thien4" || id==="thien5") {
      x=-71;
      stretch=-.013*(1-Math.cos((time-5975)*Math.PI/1450))/2;
      lean=0;
    }
    if (air) {
      const u=clamp(time/this.contact);
      x=-62+30*u;
      y=105+58*4*u*(1-u);
    }
    const sx=.54*(1+stretch), sy=.54*(1-stretch);
    return {id, point:([u,v])=>[x+(u-px)*sx+(py-v)*lean*.54,y+(py-v)*sy]};
  }
}
