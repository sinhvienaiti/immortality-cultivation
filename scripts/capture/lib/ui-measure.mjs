// Shared xu07 contrast and xu09/xu10b geometry checks.
// The DOM functions are self-contained and sent to the page via CDP.
import { execFileSync } from "node:child_process";

export function lum(rgb){return rgb.reduce((v,c,i)=>{
  const f=c/255;return v+[.2126,.7152,.0722][i]*(f<=.04045?f/12.92:((f+.055)/1.055)**2.4);
},0);}

export function ratio(a,b){return +((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(3);}

export function readFrame(path,width) {
  const rgb=execFileSync(process.env.ART_MAGICK??"magick",[path,"-depth","8","rgb:-"],{maxBuffer:10000000});
  return (x,y)=>{const p=3*(width*y+x);return [rgb[p],rgb[p+1],rgb[p+2]];};
}

export function contrastLine(px,box,width,stats) {
  const [, [l,t,r,b],,color]=box;
  const channels=color.match(/[\d.]+/g).map(Number);
  const ink=channels.slice(0,3).map(c=>(color.startsWith("color(srgb ") ? c*255 : c)*(stats?.brightness??1));
  const alpha=(channels[3]??1)*(box[6]??1);
  const values=[],edge=[];
  for(let y=Math.max(0,Math.ceil(t));y<Math.min(width*9/16,Math.floor(b));y++)
    for(let x=Math.max(0,Math.ceil(l));x<Math.min(width,Math.floor(r));x++){
      const rgb=px(x,y);
      const L=lum(rgb);
      values.push({rgb,L});
      if(stats&&(x===Math.ceil(l)||x===Math.floor(r)-1||y===Math.ceil(t)||y===Math.floor(b)-1))edge.push(L);
    }
  if(!values.length) return null;
  // Estimate the backdrop from the quartile away from glyph ink.
  values.sort((a,b)=>a.L-b.L);
  const lightInk=lum(ink)>values[values.length>>1].L;
  // The NEW badge is dark ink on jade. Reverse the tail for dark ink.
  if(stats){
    // A single bold glyph can fill more than half its Range. Use its inner
    // perimeter for the background median and retain the whole-box estimate.
    const inkTail=values[Math.floor((lightInk ? .99 : .01)*values.length)].L;
    stats.p99Box=ratio(inkTail,values[values.length>>1].L);
    edge.sort((a,b)=>a-b);
    stats.p99Median=ratio(inkTail,edge[edge.length>>1]);
  }
  const bg=values[Math.floor((lightInk ? .25 : .75)*values.length)];
  return ratio(lum(ink.map((c,i)=>c*alpha+bg.rgb[i]*(1-alpha))),bg.L);
}

export function hudBoxes(name){
  const groups={A:".ic-hud__heart,.ic-hud__self,.ic-hud__posture,.ic-hud__money,.ic-hud__wave,.ic-notice,.ic-hud__cards,.ic-hud__card-detail,.kit-qs__corner,.ic-shop-handle",
    B:'[data-ui="wave-card"]',C:".ic-bq,.ic-change-skill",D:".ic-shop,.ic-slot4-choice"};
  const boxes=[],overlaps=[],cuts=[],center=[],inkOverflow=[];
  const visible=e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!e.closest("[hidden]");
  const rect=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
  const hit=([l,t,r,b],[x,y,X,Y])=>l<X&&x<r&&t<Y&&y<b;
  const combat=name.startsWith("hud-combat");
  let shopLines=0;
  for(const [group,selector] of Object.entries(groups)) for(const el of document.querySelectorAll(selector)){
    if(!visible(el))continue;
    const box=rect(el),id=el.className;
    if(combat&&hit(box,[innerWidth/4,innerHeight/4,innerWidth*.75,innerHeight*.75])) center.push(id);
    for(const prev of boxes) if((prev.group!==group||group==="A")&&hit(box,prev.box)) overlaps.push([id,prev.id]);
    boxes.push({group,id,box});
    for(const e of [el,...el.querySelectorAll("*")]){
      if(!visible(e))continue;
      for(const n of e.childNodes) if(n.nodeType===3&&n.data.trim()){
        const r=document.createRange();r.selectNodeContents(n);
        const lines=[...r.getClientRects()].filter(b=>b.width&&b.height).length;
        if(!lines)continue;
        if(e.closest(".ic-shop__item,.ic-shop__slot")) shopLines=Math.max(shopLines,lines);
        const excess=e.clientWidth&&e.scrollWidth>e.clientWidth||e.clientHeight&&e.scrollHeight>e.clientHeight;
        if(excess && e.closest(".ic-bq") && getComputedStyle(e).overflowY==="visible" && e.scrollWidth<=e.clientWidth){
          inkOverflow.push([e.className,n.data,e.scrollHeight-e.clientHeight]);
          continue;
        }
        if(excess||lines>2&&e.closest(".ic-hud,.ic-shop-handle,.ic-slot4-choice,.ic-change-skill"))cuts.push([e.className,n.data,lines,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]);
      }
    }
  }
  const energy=rect(document.querySelectorAll(".ic-hud__row")[1]);
  const gold=rect(document.querySelector(".ic-hud__money"));
  const gap=Math.hypot(Math.max(0,gold[0]-energy[2]),Math.max(0,energy[1]-gold[3]));
  const height=s=>document.querySelector(s).getBoundingClientRect().height;
  const ratio=height(".ic-hud__heart .ic-bar")/height(".ic-hud__self .ic-bar");
  const count=new Set(boxes.map(b=>b.group)).size;
  const notice=document.querySelector(".ic-notice")?.textContent;
  const extra=[];
  const assigned=Object.values(groups).join(",");
  for(const e of document.querySelectorAll("#ic-overlay .ic-panel,#ic-overlay [role=dialog],#ic-quyet .ic-panel")){
    if(!visible(e)||e.closest(assigned)||!e.getBoundingClientRect().width) continue;
    extra.push(e.className);
    if(combat&&hit(rect(e),[innerWidth/4,innerHeight/4,innerWidth*.75,innerHeight*.75]))center.push(e.className);
  }
  const slot=rect(document.querySelector('.ic-bq [data-slot="4"]'));
  const trigger=rect(document.querySelector(".ic-change-skill"));
  const bandTop=rect(document.querySelector(".ic-bq"))[1],ui=parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ui"));
  const panel=document.querySelector(".ic-slot4-choice:not([hidden])"),drawer=document.querySelector(".ic-shop:not([hidden])");
  const drawerGap=drawer?bandTop-rect(drawer)[3]:null;
  const cardGap=panel?trigger[1]-rect(panel)[3]:null;
  const buttonGap=combat?null:bandTop-trigger[3];
  const goldCount=[...document.querySelectorAll(".ic-hud__money,.ic-shop__money")].filter(visible).length;
  const badAnchor=drawer&&drawerGap<8||panel&&cardGap<8*ui||!combat&&
    (buttonGap<2*ui||buttonGap>8*ui||trigger[0]<slot[0]||trigger[2]>slot[2]||Math.abs(trigger[0]+trigger[2]-slot[0]-slot[2])>1);
  const status=badAnchor||extra.length||goldCount!==(name==="hud-combat-minimal"?0:1)||overlaps.length||center.length||cuts.length||gap<16||ratio<1.5||count!==(combat?2:name==="hud"?3:4)||name==="shop-notice"&&!notice?"FAIL":"PASS";
  return {status,boxes,overlaps,count,center,gap,ratio,cuts,inkOverflow,shopLines,notice,extra,slot,drawerGap,cardGap,buttonGap,goldCount};
}

export function measureLayering(selector,extraBlocks=""){
  const root=document.querySelector(selector);
  const rows="[data-item],[data-row],[data-target],[data-empty-group],.ic-setting,[data-choice],.ic-menu__item,.ic-hud__row,.ic-wave__foe,.tt-kq li.is-done,.tt-words li,.tt-end__body :is(h2,p)";
  const blocks=rows+",.ic-results__title,.ic-results__stars,.ic-results__line,.ic-results__foot,.ic-results__hint,.ic-results__book,.slot4-card,.ic-slot4-choice kbd,.ic-slot4-choice strong,.ic-slot4-choice small,.ic-slot4-choice legend,button,a[href],input,select,[role=tab],[role=note],.ic-shop__detail,.ic-shop__section,.ic-shop__legend,.ic-shop__msg,.ic-shop__tabs,.ic-shop__head,.ic-shop__title,.ic-menu__title,.ic-menu__hint,.ic-legend,.ic-preview,.ic-rail,.kit-qs__title,.ic-hud__heart,.ic-hud__self,.ic-hud__posture,.ic-hud__money,.ic-hud__wave,.ic-notice,.ic-hud__cards,.ic-hud__card-detail,.kit-qs__corner,[data-ui=wave-card],.ic-bq,.ic-slot4-choice,.ic-shop";
  const active=".is-cursor,:focus,[aria-pressed=true],[aria-current=true],.is-focus";
  const css=e=>getComputedStyle(e), rect=e=>e.getBoundingClientRect();
  function opacity(e){
    let value=1;
    for(;e;e=e.parentElement)value*=Number(css(e).opacity);
    return value;
  }
  const shown=e=>e.getClientRects().length&&css(e).visibility!=="hidden"&&opacity(e)>.05;
  const coords=r=>[r.left,r.top,r.right,r.bottom].map(v=>+v.toFixed(2));
  const label=e=>e.id?"#"+e.id:e.classList.length?"."+[...e.classList].join("."):e.localName;
  function clip(e,r){
    const visible={left:Math.max(0,r.left),top:Math.max(0,r.top),right:Math.min(innerWidth,r.right),bottom:Math.min(innerHeight,r.bottom)};
    const clear={...visible},row=e.closest(rows);
    let exempt=!!row&&!row.matches(active)&&!row.querySelector(active)&&!e.closest(".ic-shop__detail,.ic-shop__legend,.ic-legend,[role=tab],.ic-shop__msg,.ic-shop__section,.ic-shop__head");
    const outside=(a,b)=>a>b+1;
    if(outside(0,r.top)||outside(r.bottom,innerHeight))exempt=false;
    for(let a=e.parentElement;a;a=a.parentElement){
      // Body overflow propagates to the viewport when html has visible overflow.
      if(a===document.body&&css(document.documentElement).overflow==="visible")continue;
      const s=css(a);
      if(s.overflow==="visible")continue;
      const b=rect(a),l=b.left+a.clientLeft,t=b.top+a.clientTop,h=t+a.clientHeight;
      if(s.overflowX!=="visible"){
        visible.left=clear.left=Math.max(visible.left,l);
        visible.right=clear.right=Math.min(visible.right,l+a.clientWidth);
      }
      if(s.overflowY==="visible")continue;
      const fade=parseFloat(s.scrollPaddingTop)||parseFloat(s.paddingTop)||0;
      const top=a.classList.contains("is-scroll-top"),bottom=a.classList.contains("is-scroll-bottom");
      visible.top=Math.max(visible.top,t);visible.bottom=Math.min(visible.bottom,h);
      clear.top=Math.max(clear.top,t+(top?fade:0));clear.bottom=Math.min(clear.bottom,h-(bottom?fade:0));
      if(outside(t,r.top)&&!top||outside(r.bottom,h)&&!bottom)exempt=false;
    }
    if(!shown(e)||visible.right<=visible.left||visible.bottom<=visible.top)return null;
    const horizontal=outside(clear.left,r.left)||outside(r.right,clear.right);
    const full=!horizontal&&!outside(clear.top,r.top)&&!outside(r.bottom,clear.bottom);
    return {visible,full,fade:!full&&!horizontal&&exempt};
  }
  const full=e=>!!e&&!!clip(e,rect(e))?.full;
  const boxes=[],lines=[],overlap=[],covered=[],cut=[],own=new Set(),overflow=new Set();
  const info=({e,r,text})=>({selector:label(e),text:text||e.innerText?.slice(0,90),box:coords(r)});
  for(const e of root.querySelectorAll(blocks+extraBlocks)){
    const r=rect(e),c=clip(e,r);
    if(c)boxes.push({e,r,...c});
  }
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let n;n=walker.nextNode();){
    const e=n.parentElement,text=n.data.trim();
    if(!text||!shown(e))continue;
    const range=document.createRange();range.selectNodeContents(n);
    for(const r of range.getClientRects()){
      if(!r.width)continue;
      const c=clip(e,r);
      if(!c)continue;
      own.add(e);
      const line={e,r,text,...c};
      boxes.push(line);lines.push(line);
      const s=css(e);
      if(s.overflow!=="visible"&&!/auto|scroll/.test(s.overflowY)&&e.scrollHeight-e.clientHeight>1)overflow.add(e);
      if(!c.full&&!c.fade||overflow.has(e))cut.push(info(line));
    }
  }
  for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1)){
    const x=a.visible,y=b.visible;
    if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>.5&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>.5&&
      !a.e.contains(b.e)&&!b.e.contains(a.e))overlap.push([info(a),info(b)]);
  }
  const decoration=new Set([...document.querySelectorAll("*")].filter(e=>e.matches(".ic-motes")||
    css(e).pointerEvents==="none"&&e.closest('[aria-hidden=true]')));
  function painted(e){
    if(e.matches("canvas")||decoration.has(e)||!shown(e))return false;
    const s=css(e),alpha=s.backgroundColor.match(/(?:,|\/)\s*([.\d]+)\)$/);
    return (!s.backgroundColor.startsWith("rgba")&&!s.backgroundColor.includes("/")||Number(alpha?.[1])>.05)||
      s.backgroundImage!=="none"||s.borderImageSource!=="none"||e.matches("img,video,svg")||own.has(e)||
      [...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()&&(()=>{const range=document.createRange();range.selectNodeContents(n);return [...range.getClientRects()].some(r=>clip(e,r))})());
  }
  const style=document.createElement("style");
  style.textContent="*{pointer-events:auto!important}";
  document.head.append(style);
  try{
    for(const line of lines){
      const {e,r,visible:v}=line,dx=Math.min(2,r.width/2),dy=Math.min(2,r.height/2);
      for(const [x,y] of [[r.left+r.width/2,r.top+r.height/2],[r.left+dx,r.top+dy],[r.right-dx,r.top+dy],[r.left+dx,r.bottom-dy],[r.right-dx,r.bottom-dy]]){
        if(x<v.left||x>=v.right||y<v.top||y>=v.bottom)continue;
        const front=document.elementsFromPoint(x,y).find(a=>(a===e||!a.contains(e))&&painted(a));
        if(front&&!e.contains(front)){
          covered.push({...info(line),row:e.closest(rows)?.innerText,by:label(front.closest('.ic-shop__detail')??front),front:label(front),point:[x,y]});break;
        }
      }
    }
  }finally{style.remove()}
  const counts={overlap:overlap.length,covered:covered.length,cut:cut.length};
  return {full,clip,lines,result:{counts,examples:{overlap:overlap.slice(0,3),covered:covered.slice(0,3),cut:cut.slice(0,3)},status:Object.values(counts).some(Boolean)?"FAIL":"PASS"}};
}

// xu16. Run in the built page, keeping the original HUD and layering rules.
function waveGeometry(layering,hudBoxes){
  const root=document.querySelector('[data-ui="wave-card"]'),q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  const rect=e=>e.getBoundingClientRect(), box=e=>{const r=rect(e);return [r.left,r.top,r.right,r.bottom]};
  const {result,lines}=layering('[data-ui="wave-card"]',",.ic-wave__title,.ic-wave__gate-name,.ic-wave__more,.ic-wave__legend,.ic-wave__legend>*,.ic-strip,.ic-wave__pace,.ic-wave__foot,kbd");
  const hud=hudBoxes("hud"),card=rect(root),band=rect(document.querySelector(".ic-bq")).top;
  const available=band-rect(document.querySelector(".ic-hud__self")).bottom-16;
  const center=Math.max(0,Math.min(card.right,innerWidth*.75)-Math.max(card.left,innerWidth*.25))*
    Math.max(0,Math.min(card.bottom,innerHeight*.75)-Math.max(card.top,innerHeight*.25));
  const cols=q(".ic-wave__chips")?getComputedStyle(q(".ic-wave__chips")).gridTemplateColumns.split(" ").length:0;
  const folded=all(".ic-wave__gate").map(g=>g.querySelector(".ic-wave__more")?.textContent??"");
  const spread=a=>a.length?Math.max(...a)-Math.min(...a):0;
  const alignment={left:0,right:0,vertical:0};
  for(let i=0;i<cols;i++){
    const column=all(".ic-wave__foe").filter(e=>[...e.parentElement.children].indexOf(e)%cols===i);
    const count=e=>rect(e.querySelector(".ic-wave__count")),mid=r=>(r.top+r.bottom)/2;
    alignment.left=Math.max(alignment.left,spread(column.map(e=>rect(e).left)));
    alignment.right=Math.max(alignment.right,spread(column.map(e=>count(e).right)));
    for(const e of column)alignment.vertical=Math.max(alignment.vertical,Math.abs(mid(count(e))-mid(rect(e.querySelector("img")))));
  }
  const frames=all(".ic-wave__frame").map(e=>{
    const f=rect(e),r=rect(e.querySelector("img"));
    return {size:r.width,clearance:Math.min(r.left-f.left,r.top-f.top,f.bottom-r.bottom,f.right-r.right)-parseFloat(getComputedStyle(e).borderImageWidth)};
  });
  const ink=lines.map(({e,r,text})=>{
    const s=getComputedStyle(e);
    return [text,[r.left,r.top,r.right,r.bottom],parseFloat(s.fontSize),s.color,e.className||e.tagName];
  });
  const borderGap=(e,r)=>{
    const b=rect(e),[y,x=y]=getComputedStyle(e).borderImageWidth.split(" ").map(parseFloat);
    return Math.min(r.left-b.left-x,b.right-r.right-x,r.top-b.top-y,b.bottom-r.bottom-y);
  };
  const gap=Math.min(...lines.flatMap(({e,r})=>[borderGap(root,r),...(e.closest(".ic-wave__title")?[borderGap(q(".ic-wave__title"),r)]:[])]));
  const height=s=>lines.find(l=>l.e.matches(s))?.r.height;
  const sizeRatio=height(".ic-wave__num")/height(".ic-wave__gate-name");
  const ui=parseFloat(getComputedStyle(root).getPropertyValue("--ui"));
  const subframes=all(".ic-wave__boss,.ic-wave__title,.ic-wave__divider").map(box);
  const images=all("img").map(box);
  const inner=[card.left+9*ui,card.top+7*ui,card.right-9*ui,card.bottom-7*ui];
  return {box:box(root),inner,subframes,images,ink,available,center,bandGap:band-card.bottom,alignment,frames,gap,sizeRatio,
    minFont:Math.min(...ink.map(l=>l[2])),ui,cols,folded,kind:root.dataset.kind,compact:+root.dataset.compact,names:root.dataset.names,
    clear:+root.dataset.clear,valid:+root.dataset.valid,w:card.width,h:card.height,layering:result,boxes:hud.boxes,
    overlaps:hud.overlaps.filter(p=>p.includes(root.className)),focusable:[root,...all("*")].filter(e=>e.tabIndex>=0).length,
    key:q("kbd")?.textContent??q(".ic-key-hint")?.textContent,svg:all("svg").length,strip:q(".ic-strip")?box(q(".ic-strip")):null,
    scale:parseFloat(getComputedStyle(root).getPropertyValue("--ic-text-scale"))*100,phase:__ic.state().phase};
}

function wavePixels(m,px,width,greenShare){
  const [x,y,r,b]=m.box.map(Math.round),area=(r-x)*(b-y);
  const art=[...m.subframes,...m.images,...m.ink.map(l=>l[1])];
  let sat=0,empty=0,inside=0,satOutside=0;
  const contains=([l,t,r,b],i,j)=>i>=l&&i<r&&j>=t&&j<b;
  for(let j=y;j<b;j++)for(let i=x;i<r;i++){
    const rgb=px(i,j),hi=Math.max(...rgb),lo=Math.min(...rgb),sum=hi+lo;
    if(sum>127.5&&hi-lo>.5*Math.min(sum,510-sum)){
      sat++;if(!m.images.some(a=>contains(a,i,j)))satOutside++;
    }
    if(m.kind==="boss"&&contains(m.inner,i,j)){inside++;if(!art.some(a=>contains(a,i,j)))empty++}
  }
  const ratios=m.ink.map(l=>{const stats={};return {label:l[0],value:contrastLine(px,l,width,stats),...stats}});
  return {ratios,minimum:Math.min(...ratios.map(r=>r.value)),saturated_ratio:sat/area,satOutside:satOutside/area,
    green:greenShare(px,m.box),empty:inside?empty/inside:null};
}

export async function captureWaves(ctx){
  const {out,base,send,shot,evaluate,wait,press,click,sleep,greenShare,exceptions,networkErrors}=ctx;
  const {join}=await import("node:path"),{mkdir,writeFile,readFile}=await import("node:fs/promises");
  const load=async name=>JSON.parse(await readFile(join(out,name+".json"),"utf8"));
  const save=(name,value)=>writeFile(join(out,name+".json"),JSON.stringify(value,null,2)+"\n");
  const [command,w,t]=ctx.command.split("-");
  const after=command==="after",feasible=command==="feasibility";
  const report=after||w?await load("ui-check"):{},metrics=after||w?await load("metrics"):{};
  if(after&&Object.values(await load("feasibility")).filter(m=>m.valid>0&&m.compact<=(m.scale>100?5:4)).length!==35)throw Error("Feasibility gate");
  const baseline=await load("../hud-xu09/metrics");
  const checks=w?report[command].checks:{},values=w?metrics[command]:{};
  if(after||command==="before")await mkdir(join(out,command),{recursive:true});
  const settle=async()=>{
    await evaluate(`(async()=>{
      await document.fonts.ready;
      const card=document.querySelector(".ic-wave");
      let level=card.dataset.compact,stable=0;
      for(let i=0;i<180;i++){
        await new Promise(requestAnimationFrame);
        stable=level===card.dataset.compact?stable+1:0;
        level=card.dataset.compact;
        if(stable>=30)break;
      }
      if(stable<30||card.hidden)throw Error("unstable card");
      await Promise.all([...card.querySelectorAll("img")].map(i=>i.decode()));
      return true;
    })()`);
  };
  const open=async(width,text,remap=false)=>{
    await send("Page.navigate",{url:"about:blank"});
    await send("Storage.clearDataForOrigin",{origin:base,storageTypes:"local_storage"});
    await send("Emulation.setDeviceMetricsOverride",{width,height:Math.floor(width*9/16),deviceScaleFactor:1,mobile:false});
    const settings={v:1,textScale:text,keymap:remap?{enter:"Digit9"}:{}};
    const {identifier}=await send("Page.addScriptToEvaluateOnNewDocument",{source:
      'localStorage.setItem("immortality-cultivation.settings",JSON.stringify('+JSON.stringify(settings)+'))'});
    try{
      await send("Page.navigate",{url:base+"index.html?mode=heart&debug=1&seed=505"});
      await wait("window.__ic?.state().paceCard || window.__ic?.ready");
      if(await evaluate("__ic.state().paceCard"))await press("Enter");
      for(let i=0;i<3;i++){
        try{await wait("__ic.ready && !document.querySelector('.ic-boot')");break}
        catch(error){if(i===2)throw error}
      }
      await press("Shift");await wait("!__ic.state().paused && document.querySelector('.ic-wave:not([hidden])')");
    }finally{await send("Page.removeScriptToEvaluateOnNewDocument",{identifier})}
  };
  const demo=async n=>{if(!await evaluate("__ic.waveCardDemo("+JSON.stringify(n)+")"))throw Error("Preview "+n)};
  const tabs=async()=>{
    const order=[];
    await evaluate(`window.waveTabTrace=[];document.addEventListener("focusin",e=>{
      window.waveTabTrace.push(e.target.ariaLabel||e.target.innerText?.slice(0,45));
    })`);
    for(let i=0;i<14;i++){
      await press("Tab");
      await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
      await sleep(100);
      const label=await evaluate(`(()=>{const e=document.activeElement;return e.matches(":focus-visible,.is-focus")&&e.getBoundingClientRect().width?(e.ariaLabel||e.innerText?.slice(0,45)):null})()`);
      if(!label)continue;
      if(order.includes(label))break;
      order.push(label);
    }
    await evaluate("document.activeElement.blur()");
    return order;
  };
  if(command==="movie"||command==="strip"||command==="badges")return waveExtras(ctx,open,settle,demo);
  if(!["feasibility","before","after"].includes(command))throw Error(command);
  for(const [width,text] of [[1920,100],[1920,150],[1366,100],[1280,100],[1280,150]]){
    if(w&&(width!==+w||text!==+t))continue;
    await open(width,text);
    const take=async name=>{
      await settle();
      const id=["wave",name,width,text].join("-"),path=join(out,command,id+".png");
      const m=checks[id]=await evaluate(`(${waveGeometry})(${measureLayering},${hudBoxes})`);
      if(await evaluate("__ic.state().paused||!!document.querySelector('.ic-menu-veil:not([hidden])')")||m.phase!=="prep"||m.scale!==text)throw Error(JSON.stringify([id,m.phase,m.scale]));
      if(feasible){
        if(!m.valid)await shot(join(out,"failed-"+id+".png"),{format:"png"});
        console.log(id,m.h,m.available,m.compact,m.cols,m.clear,m.folded,m.gap,m.layering.counts);
        return;
      }
      await shot(path,{format:"png"});
      const v=values[id]=wavePixels(m,readFrame(path,width),width,greenShare);
      if(name==="prep"||name==="remap"){
        m.tabs=await tabs();
        m.trace=await evaluate("window.waveTabTrace");
        if(after)m.sameTabs=JSON.stringify(m.tabs)===JSON.stringify(report.before.checks[id].tabs);
        if(after)m.hintsOff=await evaluate(`(()=>{const e=document.documentElement,old=e.dataset.keyHints;e.dataset.keyHints="off";
          const hidden=!document.querySelector(".ic-wave kbd").getClientRects().length;
          if(old==null)delete e.dataset.keyHints;else e.dataset.keyHints=old;return hidden})()`);
        if(name==="remap"){
          await press("Digit9");await sleep(200);
          m.started=await evaluate("__ic.state().phase");
        }
      }
      v.greenXu09=baseline["hud-"+width+"-"+text]?.blocks.B.green??null;
      v.minP99=Math.min(...v.ratios.map(r=>r.p99Median));
      if(after){
        const tests={
          position:m.valid>0&&m.clear>0&&!m.center&&!m.overlaps.length&&m.bandGap>=8,
          text:m.minFont>=14&&m.gap>=12&&v.minimum>=4.5&&v.minP99>=4.5,
          layers:m.layering.status==="PASS"&&!m.svg,
          grid:m.alignment.left<=1&&m.alignment.right<=1&&m.alignment.vertical<=2,
          ratio:m.kind==="boss"?v.empty<=.30:m.sizeRatio>=2,
          density:m.compact<=(text>100?5:4)&&m.w<=380*m.ui+.02,
          art:m.frames.every(f=>f.clearance>=1&&f.size>=24*m.ui-.02)&&v.satOutside<=.1,
          keyboard:!m.focusable&&(!m.tabs||m.sameTabs&&m.hintsOff)&&(name!=="remap"||m.key==="9"&&m.started!=="prep"),
        };
        m.failures=Object.keys(tests).filter(k=>!tests[k]);
        m.status=m.failures.length?"FAIL":"PASS";
      }
      console.log(id,m.layering.counts,m.bandGap,m.compact,v.minimum,m.key,m.started,m.tabs,m.failures);
    };
    if(feasible){
      for(const n of [1,2,3,4,5,6,"boss"]){await demo(n);await take(n)}
      continue;
    }
    await take("prep");await demo(6);await take(6);await demo("boss");await take("boss");
    await demo(null);await press("Backquote");await take("shop");await press("Escape");await settle();
    await click(".ic-shop-handle");await take("drawer");await click(".ic-shop-handle");await settle();
    await click(".ic-change-skill");await take("slot4");
    await open(width,text,true);await take("remap");
    report[command]={checks,exceptions,networkErrors};metrics[command]=values;
    await save("ui-check",report);await save("metrics",metrics);
  }
  if(feasible){
    await save("feasibility",checks);
    if(Object.values(checks).some(m=>!m.valid))throw Error("Không vừa");
  }
}

// One art-only strip trial on the built card. Keep this separate from production CSS.
async function waveExtras(ctx,open,settle,demo){
  const {command,send,evaluate,press,shot,out,reviewRoot}=ctx;
  const {join}=await import("node:path");
  if(command==="movie"){
    await open(1920,100);await settle();
    const {recorder}=await import("./ui-movie.mjs");
    const movie=await recorder({out,send,reviewRoot,target:join(out,"wave-card-xu16.mp4")});
    try{
      await movie.clip("Chuẩn bị",3);
      await press("Backquote");await settle();await movie.clip("Shop",2);
      await press("Escape");await settle();await movie.clip("Đóng Shop",1.5);
      await demo(6);await settle();await movie.clip("Đợt 6",3);
      await demo("boss");await settle();await movie.clip("Boss",3);
    }finally{await movie.close()}
    return;
  }
  const trials={};
  for(const width of [1920,1280]){
    await open(width,100);await demo(6);await settle();
    if(command==="badges"){
      const clip=await evaluate(`(async()=>{
        const row=document.createElement("div");
        row.style.cssText="display:flex;align-items:center;gap:8px;position:fixed;top:10px;left:10px;z-index:999;background:var(--th-bg-panel-solid);padding:5px";
        const frame=document.querySelector(".ic-wave__frame");
        for(const id of ["gait-biped","gait-quadruped","gait-flyer","gait-swarm","mark-wing","mark-hammer","mark-crown","mark-horn"]){
          const item=frame.cloneNode(true),img=item.querySelector("img");
          item.style.borderImage="var(--th-icon-frame-img) var(--th-icon-frame-slice) / 5px";
          item.style.padding="7px";
          img.removeAttribute("srcset");img.src=frame.querySelector("img").src.replace(/[^/]+.webp$/,id+".webp");
          img.style.width=img.style.height="calc("+(id.startsWith("mark")?20:32)+"px * var(--ui))";
          row.append(item);
        }
        document.body.append(row);
        await Promise.all([...row.querySelectorAll("img")].map(i=>i.decode()));
        const {x,y,width,height}=row.getBoundingClientRect();return {x,y,width,height,scale:1};
      })()`);
      await shot(join(out,"badges-"+width+".png"),{format:"png",clip});
      continue;
    }
    await evaluate(`(async()=>{
      const strip=document.querySelector(".ic-strip"),style=document.createElement("style");
      style.textContent=".ic-strip{height:calc(16px * var(--ui));background:none;border-radius:0;overflow:visible;border-image:var(--th-row-img) var(--th-row-slice) fill / 4px 8px}.ic-strip__peak{background:none;border-image:var(--th-row-selected-img) var(--th-row-selected-slice) fill / 4px 8px}.ic-strip__beat{background:var(--th-mark-selected-img) center/contain no-repeat;width:calc(8px * var(--ui));height:calc(8px * var(--ui));margin:0;top:50%;transform:translate(-50%,-50%);border-radius:0}";
      document.head.append(style);
      const row=document.createElement("div");row.style.cssText="display:grid;align-items:center;grid-template-columns:auto 1fr;gap:10px;font-size:max(14px,var(--th-fs-caption))";
      strip.before(row);row.append("Pace",strip);
      strip.role="img";strip.ariaLabel="Wave pace: "+strip.querySelectorAll(".ic-strip__peak").length+" peaks, "+strip.querySelectorAll(".ic-strip__beat").length+" groups";
      return true;
    })()`);
    await settle();
    const data=await evaluate(`(()=>{
      const box=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
      const track=document.querySelector(".ic-strip");
      return {row:box(track.parentElement),track:box(track),peaks:[...track.querySelectorAll(".ic-strip__peak")].map(box),beats:[...track.querySelectorAll(".ic-strip__beat")].map(box)};
    })()`);
    const [x,y,r,b]=data.row.map(Math.round),w=r-x+12;
    const file=join(out,"trial-strip-"+width+".png");
    await shot(file,{format:"png",clip:{x:x-6,y:y-3,width:w,height:b-y+6,scale:1}});
    const px=readFrame(file,w),groups=[[],[]];
    const [l,t,right,bottom]=data.track;
    for(let i=Math.ceil(l);i<right;i++)for(let j=Math.ceil(t);j<bottom;j++){
      if(data.beats.some(([a,,b])=>a<=i&&i<b))continue;
      groups[+data.peaks.some(([a,,b])=>a<=i&&i<b)].push(lum(px(i-x+6,j-y+3)));
    }
    const medians=groups.map(a=>a.sort((a,b)=>a-b)[a.length>>1]);
    data.contrast=ratio(...medians);
    data.overlap=Math.max(0,...data.beats.slice(1).map(([a,,b],i)=>(data.beats[i][2]-a)/(b-a)));
    console.log(width,data.contrast,data.overlap);trials[width]=data;
  }
  if(command==="strip")await (await import("node:fs/promises")).writeFile(join(out,"trial-strip.json"),JSON.stringify(trials,null,2));
}
