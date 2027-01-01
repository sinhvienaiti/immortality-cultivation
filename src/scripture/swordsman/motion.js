import { strings, finishers, legacy } from "./strings.js";

const strokes=[...new Set([...legacy,...Object.values(strings).flat()])];
export const attacks=[...new Set(strokes.map(s=>s.sheet))];
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const card=(name,beats)=>({name,beats,boost:beats.some(s=>s.kind==="wave" || s.sheet==="loc")});
const solo=s=>card(s.hit,[s]);

// Peeking (aim, wind-up, repaint) never spends a card or advances the RNG.
class Deck {
  constructor(atlas,seed) {
    this.seed=seed;
    const present=s=>atlas.moves.includes(s.sheet) &&
      [s.hit,...s.back,...(s.wind?[s.wind]:[])].every(id=>atlas.cells[id]);
    this.singles=strokes.filter(present).map(solo);
    this.combos=Object.entries(strings).filter(([,beats])=>beats.every(present)).map(([name,beats])=>card(name,beats));
    this.ends=finishers.filter(present).map(solo);
    this.recent=[];
    this.bag=this.shuffle(this.combos);
    this.endBag=this.shuffle(this.ends);
    this.loose=this.shuffle(this.singles);
  }

  shuffle(items) {
    const out=items.slice();
    for(let i=out.length-1;i>0;i--) {
      this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
      const j=Math.floor(this.seed/4294967296*(i+1));
      [out[i],out[j]]=[out[j],out[i]];
    }
    return out;
  }

  energy(flow) {
    const high=flow>=1.5;
    if(high===!!this.high) return;
    this.high=high;
    this.bag=this.bag.filter(c=>!c.extra);
    if(!this.bag.length) this.bag=this.shuffle(this.combos);
    if(high) this.bag=this.shuffle([...this.bag,...this.bonus()]);
  }

  bonus() {
    return this.high ? this.combos.filter(c=>c.boost).map(c=>({...c,extra:true})) : [];
  }

  pick(big,left) {
    const room=left>1 ? left-1 : Infinity;
    const recentAt=i=>i<6 ? this.recent.slice(i-6) : [];
    const fits=c=>c.beats[0].hit!==this.opening &&
      c.beats.every((s,i)=>i>=room || !recentAt(i).includes(s.hit));
    const bag=big ? this.endBag : this.bag;
    // A short word can interrupt a combo. Keep a legal seal in reserve.
    const leavesEnd=c=>big || room>6 || !this.endBag.length || this.endBag.some(end=>
      !recentAt(room).includes(end.name) && c.beats.every((s,i)=>i>=room || s.hit!==end.name));
    // A finisher between strings must not hide two identical openings.
    // Spend a repeated opening before the last different card in the bag.
    const openings=new Map();
    if(!big && bag.length>2) for(const {beats:[first]} of bag)
      openings.set(first.hit,(openings.get(first.hit) ?? 0)+1);
    const crowded=[...openings].find(([,count])=>count*2>bag.length)?.[0];
    const eligible=c=>(!crowded || c.beats[0].hit===crowded) &&
      (big || c.beats[0].hit!==this.lastStart) && fits(c) && leavesEnd(c);
    const selected=bag.find(c=>c.beats.length<=room && eligible(c)) ?? bag.find(eligible);
    if(selected) return selected;
    // All remaining cards cooling down: keep them in the bag. Bridge with
    // one available drawing. Sparse atlases may have fewer than seven hits.
    const free=this.loose.filter(fits);
    const spare=free.find(c=>!finishers.includes(c.beats[0]));
    if(big) {
      const end=free.find(c=>finishers.includes(c.beats[0]));
      if(end) return end;
    }
    return spare ?? free[0] ?? this.loose.find(c=>!this.recent.includes(c.name)) ??
      this.loose.reduce((a,b)=>this.recent.indexOf(a.name)<this.recent.indexOf(b.name) ? a : b);
  }

  spend(c,big) {
    this.opening=c.beats[0].hit;
    const bag=big ? this.endBag : this.bag;
    const i=bag.indexOf(c);
    if(i<0) {
      // A single bridge also unblocks the tail of a sparse bag.
      if(!big && bag.every(other=>other.beats[0].hit===this.lastStart)) this.lastStart=undefined;
      return;
    }
    if(!big) this.lastStart=this.opening;
    bag.splice(i,1);
    if(bag.length===0) {
      if(big) this.endBag=this.shuffle(this.ends);
      else this.bag=this.shuffle([...this.combos,...this.bonus()]);
    }
  }

  record(hit) {
    this.recent.push(hit);
    if(this.recent.length>6) this.recent.shift();
    const i=this.loose.findIndex(c=>c.name===hit);
    this.loose.push(...this.loose.splice(i,1));
  }
}

export class Motion {
  constructor(atlas,seed=1904) {
    this.atlas=atlas;
    this.reset(seed);
  }

  reset(seed) {
    this.deck=new Deck(this.atlas,seed);
    this.moves=attacks.filter(name=>this.deck.singles.some(c=>c.beats[0].sheet===name));
    if(!this.moves.length) throw Error("No complete attack");
    this.guard=this.moves.flatMap(sheet=>[1,6].map(i=>sheet+i))
      .find(id=>this.atlas.cells[id] && !this.atlas.cells[id].air) ?? this.deck.singles[0].name;
    this.age=this.clock=this.left=this.offset=0;
    this.gap=150;
    this.mode="rest";
    this.active=this.forced=this.previous=this.flight=undefined;
    this.selected="";
  }

  get combos() { return this.deck.combos.map(c=>c.name); }
  get next() { return this.plan(); }
  set next(sheet) { this.forced=this.deck.singles.find(c=>c.beats[0].sheet===sheet); }
  select(name) {
    this.selected=name;
    this.active=this.forced=undefined;
  }

  choice(big=this.left===1) {
    if(this.forced) return this.forced;
    if(!big && this.active) return this.active;
    const preview=this.deck.combos.find(c=>c.name===this.selected);
    return (!big && preview) || this.deck.pick(big,this.left);
  }

  peek(big=this.left===1) {
    const c=this.choice(big);
    return c.beats[c===this.active ? this.beat+1 : 0];
  }

  plan(big=this.left===1) { return this.peek(big).sheet; }

  key(big) {
    const before=this.pose();
    const elapsed=this.age;
    const c=this.choice(big);
    const beat=c===this.active ? this.beat+1 : 0;
    if(!beat) this.deck.spend(c,big);
    const stroke=c.beats[beat];
    this.deck.record(stroke.hit);
    this.start=stroke.wind ?? before;
    this.lead=stroke.wind ? null : this.transform(before);
    this.forced=undefined;
    this.stroke=stroke;
    this.move=stroke.sheet;
    this.combo=c.name;
    this.beat=beat;
    this.last=big || beat+1===c.beats.length || this.left===2;
    this.active=this.last ? undefined : c;
    this.begin(stroke,before,elapsed);
    this.left=Math.max(0,this.left-1);
  }

  predict(stroke) {
    // Aim must use the very same clock, pivot and root as the actual hit.
    const sample=Object.create(this);
    sample.stroke=stroke;
    sample.begin(stroke,this.pose(),this.age);
    return sample.transform(stroke.hit,sample.contact,true);
  }

  begin(stroke,before,elapsed) {
    this.gap=Math.min(300,Math.max(60,this.clock-(this.previous ?? (this.clock-230))));
    this.previous=this.clock;
    this.offset=this.position(stroke);
    this.age=0;
    this.mode="fight";
    this.contact=Math.min(12,this.gap*.18);
    this.follow=Math.max(35,this.gap*.43);
    this.recover=this.gap*.67;
    this.ready=this.gap*.86;

    // Continue the same parabola through the tucked and inverted drawings.
    // A pause carries the body through the rest of the arc to a grounded guard.
    const air=id=>this.atlas.cells[id].air;
    const first=air(stroke.hit), tail=air(stroke.back.at(-1));
    const remaining=this.flight && this.flight.end-elapsed;
    if(first && remaining>0 && air(before)) {
      // Keep height continuous even across a hit-stop or a late paint.
      this.flight={start:this.flight.start-elapsed,end:remaining};
    } else if(first || tail) {
      const start=first ? 0 : this.follow;
      const duration=tail ? Math.max(255,this.gap*2+45) : this.follow;
      this.flight={start,end:start+duration};
    } else this.flight=undefined;
  }

  position(stroke) {
    return Math.max(stroke.step,Math.max(0,this.offset*(1-ease((this.age-320)/350))-32));
  }

  miss() {
    this.mode="dizzy";
    this.active=this.flight=this.forced=undefined;
    this.offset=this.age=0;
  }

  step(ms,held=0) {
    this.clock+=ms;
    this.age+=ms-held;
    if(this.mode==="fight" && this.flight && this.age>=Math.max(this.gap+40,this.flight.end) &&
       this.atlas.cells[this.stroke.back.at(-1)].air) {
      this.mode="rest";
      this.active=undefined;
    }
    if(this.age>=5600) { this.mode="sit"; this.active=undefined; }
    else if(this.mode==="dizzy" && this.age>=710) this.mode="rest";
  }

  pose() {
    const t=this.age;
    if(this.mode==="fight") {
      const {hit,back}=this.stroke;
      if(t<this.follow) return hit;
      if(t<this.recover) return back[0];
      if(t>=this.ready) {
        const wind=this.peek().wind;
        if(wind && !this.atlas.cells[back.at(-1)].air) {
          if(!this.atlas.cells[wind].air || t<this.ready+190) return wind;
          return this.guard;
        }
      }
      return back.at(-1);
    }
    if(this.mode==="sit" && this.atlas.moves.includes("thien"))
      return "thien"+Math.min(4,1+Math.floor((t-5600)/125));
    if(this.mode==="dizzy" && t>=115 && this.atlas.moves.includes("choang"))
      return "choang"+Math.min(6,1+Math.floor((t-115)/96));
    return this.guard;
  }

  transform(id,time=this.age,impact=false,offset=this.offset) {
    const c=this.atlas.cells[id];
    const [px,py]=c.air ? c.hip : c.foot;
    let stretch=.006*Math.sin(this.clock*Math.PI/1450);
    let lean=.008*Math.sin(this.clock*Math.PI/1800);
    let x=-112+offset*(1-ease((time-320)/350)), y=0;
    if(impact || (this.mode==="fight" && time<this.ready+65)) {
      const hit=impact ? 1 : 1-ease((time-this.contact)/(this.recover-this.contact));
      const recoil=impact ? 0 : ease((time-this.follow)/(this.recover-this.follow))*
        (1-ease((time-this.recover)/(this.ready+65-this.recover)));
      const settle=impact ? 0 : ease((time-this.ready)/65);
      stretch=stretch*settle+.035*hit-.018*recoil;
      lean=lean*settle+.042*hit-.044*recoil;
    } else if(this.mode==="dizzy") {
      const d=Math.max(0,time-115);
      lean=-.065*Math.sin(d/45)*Math.exp(-d/250);
    }
    if(id==="thien4" || id==="thien5") {
      x=-71;
      stretch=-.013*(1-Math.cos((time-5975)*Math.PI/1450))/2;
      lean=0;
    }
    if(c.air) {
      const f=this.flight;
      const u=f ? clamp((time-f.start)/(f.end-f.start)) :
        this.mode==="fight" ? clamp((time-this.ready)/190) : 0;
      x+=62;
      // If a second aerial hit lands on the following drawing, ease the
      // remaining lift to zero before changing from hip to foot support.
      const landing=f && this.stroke && !this.atlas.cells[this.stroke.back.at(-1)].air && f.end>this.follow;
      const fall=landing ? ease((time-this.contact)/(this.follow-this.contact)) : 0;
      y=114+120*4*u*(1-u)*(1-fall);
    }
    const scale=.54*(c.scale ?? 1), sx=scale*(1+stretch), sy=scale*(1-stretch);
    return {id,point:([u,v])=>[x+(u-px)*sx+(py-v)*lean*scale,y+(py-v)*sy]};
  }
}
