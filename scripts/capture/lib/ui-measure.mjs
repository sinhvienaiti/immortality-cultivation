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

export function measureLayering(selector){
  const root=document.querySelector(selector);
  const rows="[data-item],[data-row],[data-target],[data-empty-group],.ic-setting,[data-choice],.ic-menu__item,.ic-hud__row,.ic-wave__foe";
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
  for(const e of root.querySelectorAll(blocks)){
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
