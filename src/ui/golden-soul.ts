import type { GoldenBubble, SimEvent, World } from "../content/types";
import { SAVE } from "../content/rules";
import { gameStorage } from "../app/storage";
import { maskedGolden, visibleGolden } from "../sim/golden";
import { el } from "./skin";
import { SOUL_ART } from "./styles/souls";
import { breath, letterRole, refuse } from "./soul-motion";
import { face, type StrikePool } from "./soul-strike";
import { wordInkCache } from "./word-style";

// xm225 hon-vang.json, in source pixels. The tail is outside the body.
const skins = {
  6: { w:1560, h:247, ax:702, ay:123.5, body:1386 },
  9: { w:1800, h:194, ax:814.5, ay:97.5, body:1611 },
};
export function goldenLayout(W:number,H:number,scale:number,advance:number,hudRight=0) {
  const target = 34*H/1080*scale;
  // On short screens the posture row can reach the left shoulder of the art.
  const limit = Math.min(.46*W,.82*H,Math.max(1,(W/2-hudRight-4)/.51));
  const desired = target*advance/.72;
  const width6 = Math.min(limit,Math.max(desired,6*target/.55));
  const aspect = width6/6 <= .092*H ? 6 : 9;
  const w = Math.min(limit,Math.max(desired,aspect*target/.55)), h=w/aspect;
  const em = Math.min(target,w*.72/advance,h*.55);
  const cx=W*.5, cy=H*.19, skin=skins[aspect], k=w/skin.body;
  return { aspect, w,h,cx,cy,em, left:cx-advance*em/2,
    art:{ x:cx-skin.ax*k,y:cy-skin.ay*k,w:skin.w*k,h:skin.h*k } };
}

type Snapshot = Pick<GoldenBubble,"id"|"text"|"hidden"|"typed">;
type End = Extract<SimEvent,{type:"golden-done"|"golden-gone"}>;
const guideKey = SAVE.prefix+"golden-guide";
// -1 is the free slot in StrikePool.
const strikeId = (id:number) => -1-id;

export function createGoldenSoul(field:HTMLElement,guide:HTMLElement,seat:number,pool:StrikePool) {
  const doc=field.ownerDocument;
  const root=el(doc,"div","golden-soul"), art=el(doc,"img","golden-art");
  const line=el(doc,"span","soul-type golden-line"), timer=el(doc,"div","golden-time");
  const result=el(doc,"div","golden-result"), tip=el(doc,"div","golden-guide");
  const measure=el(doc,"canvas").getContext("2d")!;
  const motion=breath(0,0,0);
  let taught=!!gameStorage.readJson(guideKey);
  tip.hidden=root.hidden=result.hidden=true;
  guide.prepend(tip);
  art.alt=""; timer.setAttribute("aria-hidden","true");
  timer.append(el(doc,"div"));
  line.style.fontFamily=result.style.fontFamily='"'+face.family+'",serif';
  root.append(art,timer,line); field.append(root,result);

  let snap:Snapshot|null=null, end:End|null=null;
  let endedAt=-1, shake=-Infinity, wrong=false;
  let layout:ReturnType<typeof goldenLayout>|undefined;
  let metrics="", dirty=true;
  let posture:HTMLElement|null=null;
  const pending:number[]=[];
  const cells:{node:HTMLElement; hidden:boolean; width:number; x:number}[]=[];

  function clear() {
    if (snap) pool.cancel(strikeId(snap.id),0);
    snap=end=null; pending.length=cells.length=0;
    endedAt=-1; wrong=false; shake=-Infinity; layout=undefined;
    root.hidden=result.hidden=true;
    line.replaceChildren(); result.textContent="";
  }
  function open(g:Snapshot) {
    clear();
    snap={id:g.id,text:g.text,hidden:[...g.hidden],typed:g.typed};
    let word=0;
    for(const ch of g.text) {
      const node=el(doc,"span");
      const hidden=g.hidden.includes(word) && /[a-z]/i.test(ch);
      cells.push({node,hidden,width:0,x:0}); line.append(node);
      if(ch===" ") word++;
    }
  }
  function dismiss() {
    if(taught) return;
    taught=true; gameStorage.writeJson(guideKey,true);
  }
  function read(events:readonly SimEvent[]) {
    for(const e of events) {
      if(e.type==="phase" && (e.phase==="break" || e.phase==="lull") && end) clear();
      if(!("seat" in e) || e.seat!==seat) continue;
      if(e.type==="golden-open") { open({...e,typed:0}); continue; }
      if(!snap || end || !("id" in e) || e.id!==snap.id) continue;
      if(e.type==="golden-progress") {
        if(e.result==="right") {
          wrong=false; shake=-Infinity;
          dismiss();
          // The cursor may have skipped a space and/or automatic punctuation.
          for(let i=snap.typed;i<e.typed;i++) if(/[a-z]/i.test(snap.text[i]!)) pending.push(i);
        } else if(e.result==="back") {
          pool.cancel(strikeId(snap.id),e.typed);
          while(pending.length && pending[pending.length-1]!>=e.typed) pending.pop();
          wrong=false; shake=-Infinity;
        } else wrong=true;
        snap.typed=e.typed; dirty=true;
      } else if(e.type==="golden-gone" || e.type==="golden-done") {
        end=e; dirty=true;
      }
    }
  }
  function fit(g:Snapshot,W:number,H:number,scale:number) {
    measure.font=face.weight+' 100px "'+face.family+'"';
    let advance=0;
    for(let i=0;i<cells.length;i++) {
      const cell=cells[i]!;
      cell.width=measure.measureText(g.text[i]!).width/100;
      // Reserve both possibilities without putting a hidden advance on its DOM node.
      const masked=cell.hidden && i>0 && g.text[i-1]!==" ";
      advance+=masked?Math.max(.55,cell.width):cell.width;
    }
    const hud=posture?.hidden ? undefined : posture?.getBoundingClientRect();
    const box=goldenLayout(W,H,scale,advance,hud && hud.bottom>.14*H ? hud.right : 0);
    const {art:a,em,cx,cy,left,w,h}=box;
    art.src=SOUL_ART+"hon-vang-"+box.aspect+".webp";
    Object.assign(art.style,{left:a.x+"px",top:a.y+"px",width:a.w+"px",height:a.h+"px"});
    Object.assign(line.style,{left:left+"px",top:cy+"px",fontSize:em+"px"});
    const thickness=h*.12;
    Object.assign(timer.style,{left:(cx-.36*w)+"px",top:(cy+.30*h)+"px",width:w*.72+"px",height:thickness+"px"});
    Object.assign((timer.firstChild as HTMLElement).style,{width:thickness+"px",height:w*.72+"px"});
    Object.assign(result.style,{left:cx+"px",top:(cy+.037*H)+"px"});
    dirty=true;
    return box;
  }
  function update(g:Snapshot,active:GoldenBubble|null,box:ReturnType<typeof goldenLayout>) {
    const shown=end?g.text:maskedGolden(active!);
    const typed=end?shown.length:g.typed;
    let x=box.left;
    for(let i=0;i<cells.length;i++) {
      const cell=cells[i]!, ch=shown[i]!, width=ch==="·"?.55:cell.width;
      const hint=cell.hidden && i>=typed && i>0 && shown[i-1]!==" " && ch!=="·";
      cell.node.textContent=ch;
      cell.node.style.width=width+"em";
      cell.node.className="ic-bq__letter "+(end?.type==="golden-gone"?"":letterRole(i,typed))
        +(cell.hidden?" gap":"")+(hint?" hinted":"");
      cell.x=x+width*box.em/2; x+=width*box.em;
    }
    dirty=false;
  }
  function frame(world:World,live:boolean,time:number,scale:number,reduced:boolean,off:boolean,calm:number) {
    const active=visibleGolden(world,seat);
    if(end && (world.phase==="break" || world.phase==="lull")) clear();
    const teaching=live && !!active && !taught && !active.typed;
    if(tip.hidden===teaching) {
      tip.hidden=!teaching;
      tip.textContent=teaching?"Type the whole sentence, fill the gap":"";
    }
    if(!live || (!active && !end)) {
      if(!root.hidden) root.hidden=true;
      if(!result.hidden) result.hidden=true;
      return false;
    }
    if(active && active.id!==snap?.id) open(active);
    if(!snap) return false;
    if(active && snap.typed!==active.typed) { snap.typed=active.typed; dirty=true; }
    if(snap.typed) dismiss();
    if(end && endedAt<0) endedAt=time;
    const age=time-endedAt, done=end?.type==="golden-done";
    if(end && age>=(done?1200:1000)) { clear(); return false; }
    const {innerWidth:W,innerHeight:H}=doc.defaultView!;
    if(!layout) posture=doc.querySelector(".ic-hud__posture");
    const key=W+":"+H+":"+scale+":"+wordInkCache.epoch+":"+posture?.hidden;
    if(!layout || metrics!==key) { layout=fit(snap,W,H,scale); metrics=key; }
    if(dirty) update(snap,active,layout);
    const {em,cy}=layout;
    const id=strikeId(snap.id);
    if(!off) for(const i of pending) {
      pool.triggerScreen(id,i,snap.text[i]!,cells[i]!.x,cy,em,done && i===pending[pending.length-1]);
    }
    pending.length=0;
    if(wrong) { shake=time; wrong=false; }
    root.hidden=done && age>=800;
    const remaining=(done?800:1000)-age;
    root.style.opacity=end?String((done?1:.55)*Math.max(0,Math.min(1,remaining/120))):"";
    root.classList.toggle("solved",done);
    root.classList.toggle("expired",end?.type==="golden-gone");
    result.hidden=!done;
    if(end?.type==="golden-done") {
      if(!age) result.textContent=end.tier+(end.gain?" +"+end.gain:"");
      result.style.opacity=String(Math.min(1,(1200-age)/160));
    }
    timer.hidden=!!end;
    if(active) {
      const clock=world.souls![seat]!.clock;
      const fraction=active.until<0?1:Math.max(0,Math.min(1,(active.until-clock)/active.total));
      const low=fraction<.25;
      timer.classList.toggle("low",low);
      timer.style.clipPath="inset(0 "+(100*(1-fraction))+"% 0 0)";
      timer.style.opacity=low&&!reduced?String(.8+.2*Math.cos(clock*Math.PI/30)):"1";
    }
    line.style.transform="translate("+refuse(time-shake)*calm+"em,-50%)";
    for(let i=0;i<cells.length;i++) {
      const node=cells[i]!.node;
      node.classList.toggle("is-error",!end && i===snap.typed && time-shake<120);
      if(calm) breath(time,i,snap.id,i===snap.typed,calm,motion);
      node.style.transform=calm?"translateY("+motion.y.toFixed(4)+"em) rotate("+motion.rot.toFixed(2)+"deg)":"none";
    }
    return !!active?.typed;
  }
  function paint(reduced:boolean) {
    if(root.hidden || !snap) return;
    for(let i=0;i<cells.length;i++) {
      const node=cells[i]!.node, hit=pool.at(strikeId(snap.id),i);
      const striking=!!hit && (hit.pose.scale!==1 || hit.pose.flash>0);
      node.style.opacity=striking&&!reduced?"0":"";
      node.style.color=striking&&reduced?"var(--s-flash,#fff)":"";
    }
  }
  return {read,frame,paint,tip, get bounds() { return root.hidden ? undefined : layout?.art; }};
}
