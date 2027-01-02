import { strings, finishers, legacy, running, rebound } from "./strings.js";

import { pace, press, advancePace, gait, stepAt } from "./pace.js";

const strokes=[...new Set([...legacy,...Object.values(strings).flat()])];
export const attacks=[...new Set(strokes.map(s=>s.sheet))];
// On the run the body keeps to one line: only the legs work under it.
const runLine=-45;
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
    this.running=Object.entries(running).filter(([,beats])=>beats.every(present))
      .map(([name,beats])=>({...card(name,beats),right:name==="cca" || name==="ccc"}));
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
    if(i>=0) this.loose.push(...this.loose.splice(i,1));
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
    this.pace=pace();
    this.stride=0;
    this.plant=0;
    this.length=70;
    this.gait="idle";
    this.cards=this.slides=this.runs=0;
    this.right=this.supportRight=true;
    this.lastRunStride=-1;
    this.leaping=this.sliding=false;
    this.complete=new Set(this.atlas.moves.filter(name=>
      [1,2,3,4,5,6].every(i=>this.atlas.cells[name+i])));
    this.rebound=this.complete.has("bat") ? rebound :
      this.complete.has("nhay") ? legacy.find(s=>s.sheet==="nhay") : null;
    this.gap=150;
    this.mode="rest";
    this.active=this.forced=this.previous=this.struck=this.flight=undefined;
    this.selected="";
  }

  get combos() { return this.deck.combos.map(c=>c.name); }
  get next() { return this.plan(); }
  set next(sheet) { this.forced=this.deck.singles.find(c=>c.beats[0].sheet===sheet); }
  select(name) {
    this.selected=name;
    this.active=this.forced=undefined;
  }

  // Keep the original shuffled bags for ordinary and aerial strings.
  // A running card starts on the leg opposite the last planted leg.
  runCard() {
    const choices=this.deck.running.filter(c=>c.right===this.right);
    // While only one starting leg has arrived, an intervening aerial or
    // sliding string can supply the missing step. Never join like feet.
    if(!choices.length && !running[this.move]) choices.push(...this.deck.running);
    const fresh=c=>!c.beats.some(s=>this.deck.recent.includes(s.hit));
    if((this.runs>>1)&1) choices.reverse();
    const first=choices.find(fresh) ?? choices[0];
    if(!first) return;
    if(this.pace.target<=820) return first;
    const other=choices.find(c=>c!==first);
    // A single available sheet still shares one plant across two blows.
    if(!other) return {...first,double:true};
    return {...first, double:true, beats:first.beats.flatMap((s,i)=>[s,other.beats[i]])};
  }

  aerial(c) {
    return c.beats.some(s=>this.atlas.cells[s.hit].air || s.kind==="slam" || s.kind==="plunge");
  }

  choice(big=this.left===1) {
    if(this.pace.fallen && this.rebound) return solo(this.rebound);
    if(this.forced) return this.forced;
    if(!big && this.active && (this.active.right===undefined ||
        (this.pace.target>120 && !!this.active.double===(this.pace.target>820)))) return this.active;
    const preview=this.deck.combos.find(c=>c.name===this.selected);
    if(!big && preview) return preview;
    const normal=this.deck.pick(big,this.left);
    if(this.pace.target<=120 || !this.deck.running.length) return normal;
    const maySlide=3*(this.slides+1)<=this.cards+1;
    if(big) {
      if(this.aerial(normal) || maySlide) return normal;
      const eligible=c=>this.aerial(c) && !this.deck.recent.includes(c.name);
      return this.deck.endBag.find(eligible) ?? this.deck.ends.find(eligible) ?? normal;
    }
    if(!big && this.runs && this.cards%3===2 && (this.aerial(normal) || maySlide)) return normal;
    const run=this.runCard();
    // A short word can cut off both halves of a sprint. Fill the next
    // opening with an aerial string instead of replaying a recent drawing.
    const fits=c=>c.beats.every((s,i)=>i>=6 || (this.left>1 && i>=this.left-1) ||
      !this.deck.recent.slice(i-6).includes(s.hit));
    if(run && fits(run)) return run;
    const available=c=>this.aerial(c) && fits(c) && c.beats[0].hit!==this.deck.lastStart;
    return this.deck.bag.find(available) ?? this.deck.combos.find(available) ??
      this.deck.loose.find(available) ?? run ?? normal;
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
    const waking=this.pace.fallen && !!this.rebound;
    const moving=this.pace.target>120 && this.deck.running.length>0;
    if(!beat) {
      if(c.right!==undefined) {
        this.runs++;
        this.right=c.right;
      }
      else if(!waking) this.deck.spend(c,big);
      this.sliding=moving && !waking && c.right===undefined && !this.aerial(c);
      if(moving && !waking) this.cards++;
      if(this.sliding) this.slides++;
    }
    this.pace=press(this.pace);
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
    this.begin(stroke,before,elapsed,waking);
    if(c.right!==undefined) {
      if(!c.double || beat%2===0) this.touchdown(c.double);
      if(!c.double || beat%2===1 || this.last) this.right=!this.right;
    }
    this.left=Math.max(0,this.left-1);
  }

  predict(stroke) {
    // Aim must use the very same clock, pivot and root as the actual hit.
    const sample=Object.create(this);
    const card=this.choice();
    const waking=this.pace.fallen && stroke===this.rebound;
    if(card!==this.active) {
      sample.sliding=this.pace.target>120 && this.deck.running.length>0 && !waking &&
        card.right===undefined && !this.aerial(card);
    }
    sample.stroke=stroke;
    sample.begin(stroke,this.pose(),this.age,waking);
    if(running[stroke.sheet]) {
      sample.walk(this.pace.eta);
      sample.pace=press(sample.pace);
      if(!card.double || card!==this.active || this.beat%2===1) sample.touchdown(card.double);
    }
    return sample.transform(stroke.hit,sample.contact,true);
  }

  begin(stroke,before,elapsed,waking) {
    this.gap=Math.min(300,Math.max(60,this.clock-(this.struck ?? (this.clock-230))));
    this.previous=this.struck=this.clock;
    this.offset=this.position(stroke);
    this.age=0;
    this.mode="fight";
    this.leaping=waking;
    this.contact=Math.min(12,this.gap*.18);
    this.follow=Math.max(35,this.gap*.43);
    this.recover=this.gap*.67;
    this.ready=this.gap*.86;

    if(this.sliding) this.offset=55;
    if(this.leaping) {
      this.contact=110;
      this.follow=155;
      this.recover=210;
      this.ready=265;
      this.flight={start:30,end:this.follow};
      this.offset=0;
      return;
    }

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

  /** A right key with nothing in reach: keep running, let the last blow finish. */
  run() {
    this.pace=press(this.pace);
    this.previous=this.clock;
    this.left=Math.max(0,this.left-1);
    if(this.clock-(this.struck ?? -Infinity)>500) this.active=undefined;
    if(this.mode!=="fight") this.mode="rest";
  }

  miss() {
    const down=this.pace.fallen;
    this.pace=press(this.pace,false);
    if(down) return;
    this.mode="dizzy";
    this.leaping=this.sliding=false;
    this.active=this.flight=this.forced=undefined;
    this.offset=this.age=0;
  }

  // The contact drawings start a new stance. Pin it until the predicted
  // travel for one (or two) keys has passed. Late keys get free run frames
  // on the same supporting leg, then alternating legs as distance accrues.
  touchdown(double) {
    const p=this.pace;
    const newPlant=this.lastRunStride===this.stride || this.plant<p.distance-1e-6;
    if(newPlant) this.stride++;
    this.lastRunStride=this.stride;
    this.supportRight=this.right;
    this.plant=p.distance;
    this.gait=gait(p.target);
    const landing=advancePace(p,p.eta*(double ? 2 : 1));
    this.length=Math.max(55,Math.min(double ? 240 : 160,landing.distance-p.distance));
  }

  // Latch gait and step length only at touchdown. Resampling a frame never
  // changes the supporting foot. Long updates can span several touchdowns.
  walk(ms,freeze=0) {
    const start=this.pace;
    const p=this.pace=advancePace(start,ms);
    if(freeze) p.distance-=advancePace(start,freeze).distance-start.distance;
    const next=gait(p.target);
    if(this.gait==="idle" || p.distance>=this.plant+this.length) {
      do {
        if(this.gait!=="idle") {
          this.plant+=this.length;
          this.stride++;
          this.supportRight=!this.supportRight;
        }
        if(next!=="idle") {
          this.gait=next;
          this.length=stepAt(Math.max(p.speed,p.target*.6));
        }
      } while(this.gait!=="idle" && p.distance>=this.plant+this.length);
    }
    if(!p.speed && !p.target) {
      this.gait="idle";
      this.plant=p.distance;
    }
  }

  /** How far into the step he is. `swing`: the count of steps when something else than his keys moves him. */
  get phase() { return this.swing===undefined ? (this.pace.distance-this.plant)/this.length : this.swing%1; }

  walking() {
    const move=this.gait==="walk" && this.complete.has("di") ? "di" : "chay";
    if(this.gait==="idle" || !this.complete.has(move)) return;
    // Walking, one foot is always on the ground.
    const frames=this.gait==="walk" && move==="chay" ? 2 : 3;
    return move+(1+(this.supportRight ? 0 : 3)+Math.min(frames-1,Math.floor(this.phase*frames)));
  }

  step(ms,held=0,freeze=0) {
    this.clock+=ms;
    this.walk(ms,freeze);
    this.age+=this.leaping || this.pace.fallen ? ms : ms-held;
    if(this.leaping && this.age>=this.ready) {
      this.leaping=false;
      this.mode="rest";
      this.flight=undefined;
      this.right=false;
    }
    if(this.mode==="fight" && this.flight && this.age>=Math.max(this.gap+40,this.flight.end) &&
       this.atlas.cells[this.stroke.back.at(-1)].air) {
      this.mode="rest";
      this.active=undefined;
    }
    if(this.pace.fallen) return;
    const idle=this.clock-(this.previous ?? 0);
    if(idle>=5600) { this.age=idle; this.mode="sit"; this.active=undefined; }
    else if(this.mode==="fight" && idle>=2100 && !this.pace.speed && !this.selected) {
      this.mode="rest";
      this.active=undefined;
      this.offset=0;
    }
  }

  pose() {
    const t=this.age;
    if(this.mode==="dizzy") {
      if(this.complete.has("nga")) return "nga"+(t<75 ? 1 : t<210 ? 2 : t<360 ? 3 : 4);
      if(this.complete.has("choang")) return "choang"+Math.min(6,1+Math.floor(t/80));
      return this.guard;
    }
    if(this.leaping) {
      if(t<this.contact) return this.move+(t<30 ? 1 : t<65 ? 2 : this.move==="nhay" && t>=88 ? 4 : 3);
      if(t<this.follow) return this.stroke.hit;
      return t<this.recover ? this.stroke.back[0] : this.stroke.back.at(-1);
    }
    const walk=this.walking();
    if(walk && (this.mode==="rest" || (this.mode==="fight" && t>=Math.min(185,this.ready) &&
        (!this.flight || t>=this.flight.end)))) return walk;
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
    const walking=/^(di|chay)\d$/.test(id);
    const running=/^cc[a-d]\d$/.test(id);
    if(this.sliding && !walking && !c.air && this.mode==="fight") {
      x=-112+offset*ease(time/Math.max(1,this.ready));
    }
    if(this.mode==="dizzy") {
      x=-112+60*ease(time/420);
      if(id==="nga2") y=38*Math.sin(Math.PI*clamp((time-75)/135));
    }
    const scale=.54*(c.scale ?? 1)*(running ? .93 : 1);
    if(walking || running) x=runLine+(px-c.hip[0])*scale;
    if(walking) {
      // The hip rises and sinks a little, without a break from picture to
      // picture: a standing leg gives, a flying one leaves the ground.
      const hip=72+(this.gait==="walk" ? 1.5 : 3)*Math.cos(2*Math.PI*(this.phase-5/6));
      if(c.air) y=hip;
      else stretch=1-hip/((py-c.hip[1])*scale);
    } else if(c.air) {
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
    const sx=scale*(1+stretch), sy=scale*(1-stretch);
    return {id,point:([u,v])=>[x+(u-px)*sx+(py-v)*lean*scale,y+(py-v)*sy]};
  }
}
