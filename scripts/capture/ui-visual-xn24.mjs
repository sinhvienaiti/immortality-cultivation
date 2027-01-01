import { lum, ratio, readFrame, contrastLine, hudBoxes, measureLayering } from "./lib/ui-measure.mjs";
import { spawnSync, spawn, execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { clockSource, closeProcess, createCapture, key, poll, sleep } from "./lib/capture-core.mjs";

// OUT=button-art-xn34b ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --buttons --after
// OUT=button-art-xn34b node scripts/capture/ui-visual-xn24.mjs --buttons --summarize --sheets
// node scripts/capture/ui-visual-xn24.mjs --buttons --summarize --sheets
// Sau khi build lại, nhập after để dùng tiếp cùng Chrome. Nhập quit để đóng.
const root = resolve(import.meta.dirname, "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
// OUT=ui-xu05 ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --pixel --before --hold
// --hold keeps Chrome open for before-2, after and quit. --compare is offline.
// OUT=shop-xu10b ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --before --hold
// In the same browser, after building: after, audit-xu09, audit-xu08, quit.
// OUT=shop-xu10b node scripts/capture/ui-visual-xn24.mjs --summarize --sheets
// OUT=results-xu11 ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --hold
// OUT=results-xu11 node scripts/capture/ui-visual-xn24.mjs --summarize
// OUT=ui-tokens-xu13 ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --before --hold
// OUT=wave-card-xu16 ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --before --hold
// OUT=results-wordbook-xu17 DEV_PORT=3029 ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --hold --perf
const xu17=process.env.OUT==="results-wordbook-xu17";
const bookAbout=`purpose: Đối chiếu màn Kết quả và Sổ Từ, kiểm chữ, sen và bàn phím.
made-by: Codex xu17
doc: docs/codex-queue/xu17-report.md
delete-when: Khi anh duyệt xong xu17.
`;
const xu16=process.env.OUT==="wave-card-xu16";
const xu13=process.env.OUT==="ui-tokens-xu13";
const xu11=process.env.OUT==="results-xu11";
const xu10b=process.env.OUT==="shop-xu10b";
const xu10=xu10b||process.env.OUT==="shop-xu10";
let auditOut=process.env.AUDIT_OUT;
const xu09 = process.env.OUT === "hud-xu09";
const pixel = xu17 || xu13 || xu11 || xu10 || xu09 || !!auditOut || process.argv.includes("--pixel");
const xu08 = pixel && process.env.OUT === "pause-settings-xu08";
const hierarchy = xu08 || pixel && process.env.OUT === "hierarchy-focus-xu07";
const xu07 = join(reviewRoot,"captures/tu-tien/hierarchy-focus-xu07");
const oldPanels = xu08 && JSON.parse(await readFile(join(xu07,"metrics.json"),"utf8")).panels;
const newScreens = {pause:"Quit to Home",knowhow:"Know-How",difficulty:"Difficulty",
  "settings-general":"Difficulty","settings-typing":"Word style","settings-typing-list":"Classic",
  "settings-display":"Quality","settings-audio":"Master","settings-controls":"Release ultimate","settings-accessibility":"Motion"};
let tabRun = hierarchy && !process.argv.includes("--preflight");
const tabOrder = {};
const revision = hierarchy || pixel && process.env.OUT === "ui-theme-xu06b";
const theme = revision || pixel && process.env.OUT === "ui-theme-xu06";
const rule = "Ngoài fade, tối thiểu 4,5:1 nếu thiếu mốc, nếu có mốc thì tối thiểu max(4,5, min(7, xu05)). Chỉ miễn phần hiện trọn trong dải mờ đang bật.";
const cuts=theme ? JSON.parse(await readFile(join(root,"src/ui/theme/slices.json"),"utf8")) : [];
const onlyTinh = process.argv.includes("--only=tinh");
const buttons = process.argv.includes("--buttons");
const baseline = join(reviewRoot,"captures/tu-tien/button-art-xn34");
const reference = hierarchy && JSON.parse(await readFile(join(baseline,"ui-check.json"),"utf8")).before.checks;
let out = join(reviewRoot, "captures/tu-tien", auditOut ?? process.env.OUT ?? (pixel ? "ui-xu05" : buttons ? "button-art-xn34" : onlyTinh ? "tinh-tu-overflow-xn24c" : "hud-notice-xn24b"));
const compare34 = buttons && out !== baseline;
const ticket = compare34 ? "xn34b" : "xn34";
const base = "http://127.0.0.1:3028/";
let phase = xu11 || auditOut || xu10 || theme || compare34 || process.argv.includes("--after") ? "after" : "before";
if (pixel && process.argv.includes("--before-2")) phase="before-2";
if(xu10b&&process.argv.includes("--before"))phase="before";
let file = join(out, "ui-check.json");
await mkdir(out, {recursive:true});
const about=`purpose: Đo chồng lấn, che chữ và bố cục Shop, kiểm toán HUD và Settings.
made-by: Codex xu10b
doc: docs/codex-queue/xu10b-report.md
delete-when: Sau khi duyệt xu10b.
`;
if(xu17) await writeFile(join(out,"ABOUT.md"),bookAbout);
else if(xu16) await writeFile(join(out,"ABOUT.md"),`purpose: Đối chiếu thẻ báo đợt, kiểm bố cục và huy hiệu xm92.
made-by: Codex xu16
doc: docs/codex-queue/xu16-report.md
delete-when: Khi anh duyệt xong thẻ báo đợt.
`);
else if(xu13) await writeFile(join(out,"ABOUT.md"),`purpose: Đối chiếu màu giao diện trước và sau xu13.
made-by: Codex xu13
doc: docs/codex-queue/xu13-report.md
delete-when: Sau khi chủ dự án duyệt xu13.
`);
else if(xu11) await writeFile(join(out,"ABOUT.md"),`purpose: Kiểm Kết quả, lịch hiện thẻ và bàn phím Slot 4.
made-by: Codex xu11
doc: docs/codex-queue/xu11-report.md
delete-when: Khi duyệt xong UI-11.
`);
else if(xu10b||auditOut)await writeFile(join(out,"ABOUT.md"),about);
else if(xu10) await writeFile(join(out,"ABOUT.md"),`purpose: Kiểm giao diện Shop, bố cục, tương phản, cuộn và Tab.
made-by: Codex xu10
doc: docs/codex-queue/xu10-report.md
delete-when: Sau khi chủ dự án duyệt UI-10.
`);
else if (xu09) await writeFile(join(out,"ABOUT.md"),`purpose: Đo HUD, ngăn kéo và thẻ kỹ năng trước và sau UI-09.
made-by: Codex xu09
doc: docs/codex-queue/xu09-report.md
delete-when: Khi chủ dự án duyệt xong HUD
`);
else if (xu08) await writeFile(join(out,"ABOUT.md"),`purpose: Kiểm bố cục, tương phản và bàn phím Pause và Settings UI-08.
made-by: Codex xu08
doc: docs/codex-queue/xu08-report.md
delete-when: Khi chủ dự án duyệt xong UI-08.
`);
else if (hierarchy) await writeFile(join(out,"ABOUT.md"),`purpose: Kiểm thứ bậc, chọn, tiêu điểm và thứ tự Tab của UI-07.
made-by: Codex xu07
doc: docs/codex-queue/xu07-report.md
delete-when: Sau khi chủ dự án và hai giám khảo đã duyệt.
`);
else if (theme) await writeFile(join(out,"ABOUT.md"),`purpose: So sánh 36 màn xu05 và UI-06, kiểm bộ chọn và thời gian áp theme.
made-by: Codex ${revision?"xu06b":"xu06"}
doc: docs/games/tu-tien/UI_UX_PLAN.md (UI-06)
delete-when: Khi chủ dự án duyệt xong UI-06.
`);
else if (pixel) await writeFile(join(out,"ABOUT.md"),`purpose: Kiểm tra 36 cặp ảnh giao diện trước và sau khi tách token, kèm lần chụp gốc thứ hai.
made-by: Codex xu05
doc: docs/codex-queue/xu05-report.md
delete-when: Claude kiểm xong thì dọn ảnh thô, giữ bảng ảnh và pixel-diff.json.
`);
else if (buttons) await writeFile(join(out,"ABOUT.md"),`purpose: So sánh nút A, tương phản, tiêu điểm và bố cục.
made-by: Codex ${ticket}
doc: docs/codex-queue/${ticket}-report.md
delete-when: Khi chủ dự án duyệt xong.
`);
else if (!onlyTinh) await writeFile(join(out,"ABOUT.md"),`purpose: Kiểm bố cục chín màn ở 720p và 1080p, chữ 100% và 150%.
made-by: Codex xn24b
doc: docs/codex-queue/xn24b-report.md
delete-when: Khi chủ dự án duyệt xong lô đêm.
`);
if(xu11 && process.argv.includes("--summarize")){await resultsSummary();process.exit(process.exitCode??0)}
if(xu10 && process.argv.includes("--summarize")){await shopSummary();process.exit(process.exitCode??0)}
if (xu09 && process.argv.includes("--summarize")) {
  await hudSummary();
  process.exit(0);
}
if (hierarchy && process.argv.includes("--summarize")) {
  if (xu08) await summarizeSettings(); else await summarizeHierarchy();
  process.exit(process.exitCode ?? 0);
}
if (buttons && process.argv.includes("--summarize")) {
  const data=JSON.parse(await readFile(file,"utf8"));
  if(compare34) await compareRows(data); else summarize(data);
  if(process.argv.includes("--sheets")) sheets(data);
  await writeFile(file,JSON.stringify(data,null,2)+"\n");
  process.exit(process.exitCode ?? 0);
}
const report = theme && onlyTinh ? JSON.parse(await readFile(file,"utf8")) : pixel ? {} : compare34 ? {before:JSON.parse(await readFile(join(baseline,"ui-check.json"),"utf8")).before} : phase === "after" ? JSON.parse(await readFile(file,"utf8")) : {};
if(xu10b&&!auditOut&&phase==="after"){
  try { report.before=JSON.parse(await readFile(file,"utf8")).before; }
  catch(error){ if(error.code!=="ENOENT")throw error; }
}
if(revision && !hierarchy) report.rule=rule;
const exceptions=[], networkErrors=[];
let run;
const configs=xu17||xu13 ? [1920,1280,1366].flatMap(width=>(width===1366?[100]:[100,150]).map(text=>({width,text}))) : [1280,1920].flatMap(width=>[100,150].map(text=>({width,text})));
if(xu17 && process.argv.includes("--summarize")){await bookSummary();process.exit(process.exitCode??0)}
const save = () => pixel && !theme && !xu10 && !xu09 && !xu11 && !auditOut ? undefined : writeFile(file,JSON.stringify(auditOut?{[phase]:run}:report,null,2)+"\n");
// Dùng lại nguyên hàm đo của xn12, tránh chạy phần khởi động Chrome của phiếu đó.
const source = await readFile(new URL("pause-fit.mjs",import.meta.url),"utf8");
const measure = source.match(/function measure\(selector\) \{[\s\S]*?\n\}/)[0];
const screens = xu08 ? Object.fromEntries(Object.keys(newScreens).map(name=>[name,["pause","knowhow"].includes(name)?".ic-menu":".kit-qs__dialog[data-panel=settings] .kit-qs__panel"])) : onlyTinh ? {tinh:"body"} : {
  pause:".ic-menu",difficulty:".ic-menu",keys:".ic-menu",shop:".ic-shopmode",
  settings:".kit-qs__dialog[data-panel=settings] .kit-qs__panel",hud:".ic-app",win:".ic-results",loss:".ic-results",tinh:"body"
};
if (theme && process.argv.includes("--recheck")) {
  const saved=JSON.parse(await readFile(file,"utf8"));
  for(const [id,m] of Object.entries(saved.after.checks)) {
    if(!m.ux) continue;
    const [screen,w]=id.split("-"),width=Number(w);
    const before=readFrame(join(out,"../ui-xu05/after",id+".png"),width);
    const after=readFrame(join(out,"after",id+".png"),width);
    m.ux.lines.forEach((line,i)=>{
      const box=m.boxes[i];
      Object.assign(line,measureLine(after,box,width));
      if(line.baselineBox) {
        // Old headings inherited the panel colour before the display rule.
        const oldInk=line.baselineInk ?? (box[5] ? (screen==="tinh" ? "rgb(236, 230, 214)" : "rgb(242, 235, 221)") : box[3]);
        line.baselineInk=oldInk;
        line.baseline=contrastLine(before,[box[0],line.baselineBox,box[2],oldInk,box[4],box[5],line.baselineOpacity??box[6]],width);
      }
    });
    scoreTheme(screen,m);
  }
  await writeFile(file,JSON.stringify(saved,null,2)+"\n");
  process.exit(Object.values(saved.after.checks).some(m=>m.status!=="PASS")?1:0);
}
if (pixel && process.argv.includes("--compare")) {
  await comparePixels();
  process.exit(process.exitCode ?? 0);
}
const temp = await mkdtemp(xu17 ? "/tmp/prof-xu17-" : xu13 ? "/tmp/prof-xu13-" : pixel ? "/tmp/prof-xu05-" : buttons ? "/tmp/prof-xn34-" : onlyTinh ? "/tmp/prof-xn24c-" : "/tmp/prof-xn24b-");
const downloads = join(temp,"downloads");
const capture = createCapture({
  root,reviewRoot,exceptions,networkErrors,
  chrome:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  launch(command,args,options) {
    return spawn(command,[...args,"--use-mock-keychain","--password-store=basic",
      "--disable-features=DialMediaRouteProvider","--mute-audio"],options);
  }
});
const {send,evaluate,shot,waitFor} = capture;
const press = k => key(send,k);
const wait = expression => waitFor(expression,{timeoutMs:18000,
  ...(pixel && !xu11 ? {maxFrames:240,advance:()=>evaluate("window.__captureClock?.step()")} : {})});
const click = selector => evaluate(`document.querySelector('${selector}').click()`);
function inspect(selector, details=false, detectFade=false) {
  const root = document.querySelector(selector);
  const boxes=[], overflow=[], outside=[], overlap=[], plain=[], clipped=[];
  const rect = r => [r.left,r.top,r.right,r.bottom].map(x=>+x.toFixed(2));
  const visible = e => e.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
    !e.closest("[hidden],.ic-results__accessible-title") && getComputedStyle(e).clipPath==="none";
  // Chỉ hàng hiện trong khung cuộn mới tham gia kiểm tra giao nhau.
  const rawOverflow=[], scrollCuts=[];
  const opacity = e => {
    let value = 1;
    for(let a=e;a;a=a.parentElement) value *= Number(getComputedStyle(a).opacity);
    return value;
  };
  for(const e of [root,...root.querySelectorAll("*")]) {
    if(!visible(e)) continue;
    const r=e.getBoundingClientRect(), name=e.className || e.tagName;
    if(e.clientWidth && e.scrollWidth>e.clientWidth) {
      rawOverflow.push([name,e.scrollWidth-e.clientWidth]);
      if(["hidden","clip","auto","scroll"].includes(getComputedStyle(e).overflowX))
        overflow.push([name,e.scrollWidth-e.clientWidth]);
    }
    let y0=r.top,y1=r.bottom;
    for(let a=e.parentElement;a && a!==document.body;a=a.parentElement) {
      if(["auto","scroll"].includes(getComputedStyle(a).overflowY)){
        const c=a.getBoundingClientRect();
        y0=Math.max(y0,c.top);y1=Math.min(y1,c.bottom);
      }
    }
    if(y1<=y0 || !r.width) continue;
    if(r.left<0 || y0<0 || y1>innerHeight || r.right>innerWidth) outside.push([name,rect(r)]);
    if(e.matches("button,.ic-btn,[role=button]") && !e.querySelector("img,svg") &&
      ![null,"::before","::after"].some(p=>getComputedStyle(e,p).backgroundImage.includes("url(")))
      plain.push(e.innerText || e.ariaLabel);
    for(const node of e.childNodes) {
      if(node.nodeType!==3 || !node.data.trim()) continue;
      const range=document.createRange(); range.selectNodeContents(node);
      for(const b of range.getClientRects()) {
        if(!b.width || !b.height) continue;
        let scrollTop=-Infinity,scrollBottom=Infinity;
        const bands=[];
        let left=0,top=0,right=innerWidth,bottom=innerHeight;
        for(let a=e;a && a!==document.body;a=a.parentElement) {
          const s=getComputedStyle(a), c=a.getBoundingClientRect();
          if(s.overflowX!=="visible"){left=Math.max(left,c.left);right=Math.min(right,c.right);}
          if(["auto","scroll"].includes(s.overflowY)){
            const start=c.top+(detectFade?parseFloat(s.borderTopWidth):0);
            const end=c.bottom-(detectFade?parseFloat(s.borderBottomWidth):0);
            scrollTop=Math.max(scrollTop,start);scrollBottom=Math.min(scrollBottom,end);
            if(detectFade && a.classList.contains("th-scroll") && s.maskImage!=="none"){
              if(a.classList.contains("is-scroll-top") && a.scrollTop>.5)
                bands.push([start,start+parseFloat(s.scrollPaddingTop)]);
              if(a.classList.contains("is-scroll-bottom") && a.scrollHeight-a.clientHeight-a.scrollTop>.5)
                bands.push([end-parseFloat(s.scrollPaddingBottom),end]);
            }
          }
          else if(s.overflowY!=="visible"){top=Math.max(top,c.top);bottom=Math.min(bottom,c.bottom);}
        }
        if(b.bottom<=scrollTop || b.top>=scrollBottom) continue;
        const fade=bands.some(([lo,hi])=>Math.max(b.top,scrollTop)>=lo && Math.min(b.bottom,scrollBottom)<=hi);
        if(!fade && (b.top<scrollTop || b.bottom>scrollBottom)) scrollCuts.push(node.data.trim());
        if(b.bottom<=top||b.top>=bottom||b.right<=left||b.left>=right) continue;
        const text=node.data.trim(), cut=Math.max(left-b.left,top-b.top,b.right-right,b.bottom-bottom);
        if(cut>0) clipped.push([text,+cut.toFixed(2)]);
        for(const [t,[x,y,X,Y]] of boxes) {
          const dx=Math.min(X,b.right)-Math.max(x,b.left),dy=Math.min(Y,b.bottom,scrollBottom)-Math.max(y,b.top,scrollTop);
          if(dx>0.5 && dy>0.5) overlap.push([t,text,+dx.toFixed(2),+dy.toFixed(2)]);
        }
        boxes.push([text,rect({left:b.left,right:b.right,top:Math.max(scrollTop,b.top),bottom:Math.min(scrollBottom,b.bottom)}),!!e.closest(".ic-book__vi,.vi"),
          ...(details ? [getComputedStyle(e).color,e.className,e.closest("h1,.ic-menu__title,.ic-results__title,.ic-shop__title")!==null,opacity(e),...(detectFade?[fade]:[])] : [])]);
      }
    }
  }
  const gaps=[...document.querySelectorAll(".ic-notice")].flatMap(n=>
    [...document.querySelectorAll(".kit-qs__bar button")].map(btn=>
      btn.getBoundingClientRect().left-n.getBoundingClientRect().right));
  const panel=document.querySelector(".kit-qs__dialog[data-panel=settings] .kit-qs__panel");
  const pr=panel?.getBoundingClientRect();
  return {rawOverflow,scrollCuts,gaps,noticeGap:gaps.length?Math.min(...gaps):null,
    panelAboveHud:pr?.height ? panel.contains(document.elementFromPoint(pr.left+pr.width/2,pr.bottom-24)):null,
    bounds:rect(root.getBoundingClientRect()),overflow,outside,overlap,clipped,plain,boxes,
    language:boxes.filter(([s,,gloss])=>!gloss && /[đĐ\p{M}]/u.test(s.normalize("NFD"))),
    numbers:boxes.filter(([s])=>/\d\s+%|\b\d{4,}\b|\d,\d{1,2}\b/.test(s))};
}
let config;
async function snap(name,prepare) {
  const {width,text}=config;
  const id=[name,width,text].join("-");
  try {
    await prepare?.();
    if (pixel) {
      // Let background art decode and resize observers settle before painting.
      await sleep(600);
      await evaluate("document.fonts.ready.then(()=>window.__captureClock.step())");
      // At 1080p / 150% the wave card repositions after the shop closes.
      // Let its 12-frame placement cycle finish before capturing Settings.
      if(name==="settings" && width===1920 && text===150) {
        await evaluate("for(let i=0;i<12;i++) window.__captureClock.step()");
      }
      await sleep(120);
      await evaluate("window.__captureClock.step()");
    }
    await sleep(300);
    await evaluate("document.fonts.ready.then(()=>true)");
    if(auditOut)return auditScreen(id,["pause","knowhow"].includes(name)?".ic-menu":".kit-qs__dialog[data-panel=settings]");
    const m=await evaluate(`(${inspect})('${screens[name]}',${theme},${revision})`);
    if(!xu08 && ["keys","pause","difficulty"].includes(name)) m.cursor=await evaluate(`(${measure})('.ic-menu__${name==="keys"?"keys":"list"}')`);
    m.scale=name==="tinh" ? await evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)/16") : await evaluate("Number(getComputedStyle(document.documentElement).getPropertyValue('--ic-text-scale'))");
    if(theme && name==="tinh" && !await evaluate("!!document.querySelector('.tt-main')")) throw Error("Meditation did not load");
    await shot(pixel || buttons ? join(out,phase,id+".png") : join(out,phase+"-"+id+".png"),{format:"png"});
    const required={pause:"Retreat",difficulty:"Difficulty",keys:"Reset to defaults",shop:"Sell",hud:"next break",
      settings:"Typing effects",win:"Gold left",loss:"Two defeats",tinh:"Meditation Hall"};
    if(xu08)Object.assign(required,newScreens);
    m.expected=m.boxes.some(([s])=>s.toLowerCase().includes(required[name].toLowerCase()));
    m.status = m.expected && !m.numbers.length && m.scale===text/100 &&
      !m.overflow.length && !m.overlap.length && !m.outside.length && !m.clipped.length && (!revision || !m.scrollCuts.length) &&
      (!["hud","loss"].includes(name) || (m.gaps.length>=2 && m.noticeGap>=8)) &&
      m.panelAboveHud!==false && (!m.cursor || (m.cursor.inside && m.cursor.panelFits && m.cursor.clipOverflowPx===0))
      ? "PASS" : "FAIL";
    if(pixel && !theme) m.status=m.expected && m.scale===text/100 ? "PASS" : "FAIL";
    if(hierarchy) await auditHierarchy(name,id,m);
    else if(theme) await auditTheme(name,id,m);
    if(buttons && name!=="hud") await audit(name,id,m);
    run.checks[id]=m;
    console.log(id,m.status,m.noticeGap,m.cursor?.clipOverflowPx,m.overflow.slice(0,2),m.overlap.slice(0,2),m.clipped.slice(0,2),m.outside.length);
  } catch(e) { fail(id,e); }
  await save();
}
function fail(id,e) {
  console.log(id,String(e));
  run.checks[id]={status:"FAIL",error:/timed? ?out/i.test(e)?"timeout":String(e)};
}
async function boot(motion="full") {
  if(xu11&&!capture.probeInstalled){
    // Observe before the kit or the app can stop propagation (F1/F2).
    await send("Page.addScriptToEvaluateOnNewDocument",{source:
      "window.addEventListener('keydown',e=>window.onResultKey?.(e),true)"});
    capture.probeInstalled=true;
  }
  // Freeze the canvas icon loops via the browser's native motion preference.
  if(pixel) await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:xu11&&motion==="full"?"no-preference":"reduce"}]});
  await send("Page.navigate",{url:base+"index.html?mode=heart&debug=1"+(pixel?"&seed=505":"")+(xu11?"&motion="+motion:"")});
  await wait("window.__ic?.state().paceCard || window.__ic?.ready");
  if(await evaluate("__ic.state().paceCard")) await press("Enter");
  await wait("__ic.ready && !document.querySelector('.ic-boot')");
  if(pixel) await sleep(800);
  await press("Shift");
  await wait("!__ic.state().paused");
}
async function finish(win) {
  // Chỉ tạo điều kiện ở bộ nhớ của trang. Chính game phát sự kiện và đếm chuỗi thua.
  await evaluate(`(()=>{
    const w=__ic.world();
    w.economy.wallets[0].linhSa=12345;
    if(${win}) {w.phase='boss'; w.waves.index=w.waves.total; w.waves.bossStarted=true;}
    else w.formation.heart=0;
  })()`);
  await wait("__ic.state().panel==='results'");
  await sleep(1600);
}
async function again() {
  await press("Enter");
  await wait("__ic.ready && !__ic.state().finished && !__ic.state().paused");
  if(pixel) await sleep(xu11?1400:800);
}
let vite,timer,dev13;
async function main() {
  await mkdir(downloads);
  vite=spawn("pnpm",["exec","vite","preview","--port","3028","--strictPort","--host","127.0.0.1"],
    {cwd:root,detached:true,stdio:["ignore","pipe","inherit"]});
  let msg="";
  vite.stdout.on("data",b=>msg+=b);
  await poll(()=>msg.includes("3028"),{label:"preview",timeoutMs:15000});
  process.env.TMPDIR=temp;
  await capture.start();
  if(xu17) {
    await send("Page.addScriptToEvaluateOnNewDocument",{source:`
      window.listen17={voices:0,spoken:[],clicks:[]};
      speechSynthesis.speak=u=>listen17.spoken.push(u.text);
      document.addEventListener("click",e=>{
        const b=e.target.closest(".ic-book__word");
        if(b)listen17.clicks.push([b.dataset.wordId,b.querySelector(".ic-book__en").textContent]);
      },true);
    `});
  } else if(pixel && !xu11) {
    await send("Network.setCacheDisabled",{cacheDisabled:true});
    await send("Page.addScriptToEvaluateOnNewDocument",{source:(theme ? "window.realFrame=requestAnimationFrame.bind(window);" : "")+clockSource+`
      let seed=505;
      Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      Date.now=()=>1797206400000+Math.floor(performance.now());
      document.addEventListener("DOMContentLoaded",()=>{
        const style=document.createElement("style");
        style.textContent="*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;caret-color:transparent!important}";
        document.head.append(style);
      });
    `});
  }
  await send("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:downloads},false);
}
async function check({width,text}) {
  if(pixel && process.env.PIXEL_CONFIG && process.env.PIXEL_CONFIG!==width+"-"+text) return;
  await send("Page.navigate",{url:"about:blank"});
  await send("Storage.clearDataForOrigin",{origin:base,storageTypes:"local_storage"});
  await send("Emulation.setDeviceMetricsOverride",{width,height:width*9/16,deviceScaleFactor:1,mobile:false});
  if (onlyTinh) {
    if(theme) await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    return snapTinh(text);
  }
  if(theme && !hierarchy && width===1920 && text===100) {
    try { await titlePicker(); } catch(e) { run.pickerError=String(e); console.log(run.pickerError); }
    await send("Page.navigate",{url:"about:blank"});
    await send("Storage.clearDataForOrigin",{origin:base,storageTypes:"local_storage"});
  }
  await boot();
  if(xu11)return captureResults(width,text);
  if(auditOut&&(xu08||auditOut.endsWith("xu08")))return settingsScreens(text);
  if (xu10 || xu09) return captureHud(width,text);
  if (xu08) return settingsScreens(text);
  await snap("pause",async()=>{
    await evaluate("__ic.action('escape')");
    await wait("__ic.state().menu");
    const labels=await evaluate("[...document.querySelectorAll('.ic-menu__list .ic-menu__item')].map(b=>b.firstElementChild.textContent)");
    const size=labels.indexOf("Text size");
    for(let i=0;i<size;i++) await press("ArrowDown");
    for(let i=0;i<3 && !(await evaluate("document.querySelector('.ic-menu__list .is-cursor').innerText.includes('"+text+"%')"));i++) await press("ArrowRight");
    for(let i=size;i<labels.length-1;i++) await press("ArrowDown");
  });
  await snap("difficulty",async()=>{for(let i=0;i<5;i++) await press("ArrowDown");});
  await snap("keys",async()=>{
    await evaluate("[...document.querySelectorAll('.ic-menu__list button')].find(b=>b.innerText.includes('Key bindings')).click()");
    await evaluate("[...document.querySelectorAll('.ic-menu__keys button')].find(b=>b.innerText.includes('Sell mechanism')).click()");
    await press("Digit9");
    await press("ArrowDown");
  });
  if(await evaluate("__ic.state().menu")) {
    await press("Escape");
    if(await evaluate("__ic.state().menu")) await press("Escape");
  }
  await snap("shop",async()=>{
    await evaluate("__ic.action('shop')");
    await wait("__ic.state().shop");
  });
  if(await evaluate("__ic.state().shop")) await evaluate("__ic.action('shop')");
  await snap("settings",async()=>{
    await click("button[data-panel=settings]");
    await wait("__ic.state().panel==='settings'");
  });
  if(theme && !hierarchy && width===1920 && text===100) await pickerShot("play");
  await evaluate("document.querySelector('.kit-qs__dialog[data-panel=settings] .kit-qs__close')?.click()");
  await snap("hud",async()=>{
    await wait("!__ic.state().paused");
    await evaluate("__ic.send({type:'continue'})");
    await wait("document.querySelector('.ic-notices').innerText.includes('next break')");
  });
  await snap("win",()=>finish(true));
  await snap("loss",async()=>{
    await again(); await finish(false); await again(); await finish(false);
    await wait("document.querySelector('.ic-results').innerText.toLowerCase().includes('two defeats')");
  });
  await snapTinh(text);
}
async function snapTinh(text) {
  await snap("tinh",async()=>{
    await send("Page.navigate",{url:base+"tinh-tu.html"});
    await wait("document.readyState==='complete' && document.body.innerText.length>10");
    // Tĩnh Tu dùng rem và cỡ gốc 16px riêng.
    await evaluate("document.documentElement.style.fontSize='"+text+"%';document.body.style.fontSize='1rem'");
    await sleep(800);
  });
}
async function batch(){
  if(pixel) await mkdir(join(out,phase),{recursive:true});
  if(buttons) {
    await mkdir(join(out,phase),{recursive:true});
    await send("DOM.enable");
    await send("CSS.enable");
    await send("Network.enable");
    await send("Network.setCacheDisabled",{cacheDisabled:true});
  }
  run=report[phase]={...(theme && onlyTinh ? report[phase] : {}),exceptions,networkErrors,
    checks:theme && onlyTinh ? report[phase].checks : {}};
  exceptions.length=networkErrors.length=0;
  for(config of configs) {
    try {
      try { await check(config); }
      catch(error){
        if(!xu10b||!String(error).includes("Timed out waiting"))throw error;
        console.log("Retry",config,String(error));
        await check(config);
      }
    }
    catch(e) {
      if(xu11 || xu10 || xu09){console.log(e.stack);run.checks[config.width+"-"+config.text]={status:"FAIL",error:String(e)};continue;}
      for(const name of Object.keys(screens)) {
        const id=[name,config.width,config.text].join("-");
        if(!run.checks[id]) fail(id,e);
      }
    }
    await save();
  }
  if(buttons) await writeFile(join(out,"tab-order.json"),JSON.stringify(Object.fromEntries(
    Object.entries(run.checks).filter(([,m])=>m.tabs).map(([id,m])=>[id,m.tabs])),null,2)+"\n");
  run.exceptions=[...exceptions];
  run.networkErrors=[...networkErrors];
  await save();
  // A held session can run both audits, rebuild, then repeat the Shop pass.
  if(xu10b && auditOut){
    auditOut=undefined;
    out=join(reviewRoot,"captures/tu-tien/shop-xu10b");
    file=join(out,"ui-check.json");
  }
}
try {
  await main();
  if (xu16 || xu17) {
    const {createInterface}=await import("node:readline");
    const input=createInterface({input:process.stdin});
    const commands=input[Symbol.asyncIterator]();
    let command=phase;
    console.log(capture.profile);
    try {
      while(command && command!=="quit"){
        exceptions.length=networkErrors.length=0;
        try {
          if(xu17) {
            await captureBook(command);
          } else {
            const {captureWaves}=await import("./lib/ui-measure.mjs?wave="+Date.now());
            await captureWaves({out,reviewRoot,base,command,send,shot,evaluate,wait,press,click,sleep,greenShare,exceptions,networkErrors});
          }
          console.log("Done",command,exceptions.length,networkErrors);
        } catch(e) {
          console.error(e,exceptions.slice(-1),networkErrors);
          if(!process.argv.includes("--hold"))throw e;
        }
        await send("Page.navigate",{url:"about:blank"});
        if(!process.argv.includes("--hold"))break;
        console.log(xu17?"before / after / movie / quit":"before / strip / feasibility / after / movie / quit");
        do { command=(await commands.next()).value?.trim(); } while(command==="");
      }
    } finally { input.close() }
    run={checks:{}};
  } else do {
    if(xu13)await tokenBatch();
    else await Promise.race([batch(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("timeout")),1180000);})]);
    clearTimeout(timer);
    if(pixel) {
      const failures=Object.keys(run.checks).filter(id=>run.checks[id].status!=="PASS");
      console.log(phase,{failures,exceptions:exceptions.length,networkErrors});
      if(!process.argv.includes("--hold")) break;
    } else if(!process.argv.includes("--compare")) break;
    console.log(xu10b ? "Nhập before, after, audit-xu09, audit-xu08 hoặc quit." : pixel ? "Nhập before, before-2, after hoặc quit." : "Nhập after để đo bản vừa build hoặc quit để kết thúc.");
    const input=await new Promise(resolve=>{
      timer=setTimeout(()=>resolve("quit"),xu13||xu09||xu10b?3600000:600000);
      process.stdin.resume();
      process.stdin.once("data",b=>resolve(String(b).trim()));
    });
    process.stdin.pause();
    clearTimeout(timer);
    if(xu10b&&["audit-xu08","audit-xu09"].includes(input)){
      auditOut=input;
      out=join(reviewRoot,"captures/tu-tien/shop-xu10b",input);
      file=join(out,"ui-check.json");
      await mkdir(out,{recursive:true});
      await writeFile(join(out,"ABOUT.md"),about);
      phase="after";
      continue;
    }
    if(input!=="after" && !(pixel && ["before","before-2"].includes(input))) break;
    if(hierarchy) tabRun=input==="after";
    phase=hierarchy?"after":input;
  } while(true);
  if(Object.values(run.checks).some(m=>m.status==="FAIL")) process.exitCode=1;
} catch(e) {
  if(run) {
    run.error=String(e);
    for(const {width,text} of configs) for(const name of Object.keys(screens)) {
      const id=[name,width,text].join("-");
      if(!run.checks[id]) fail(id,e);
    }
    await save();
  }
  throw e;
} finally {
  clearTimeout(timer);
  try {
    await capture.cleanup();
  } catch (error) {
    // Chrome can finish writing Default after close. Retry the owned profile
    // with its enclosing temp directory below, propagating any final failure.
    if ((!pixel && !xu16) || error.code!=="ENOTEMPTY" || !error.path?.startsWith(temp+"/")) throw error;
  } finally {
    await closeProcess(dev13,true);
    await closeProcess(vite,true);
    await rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200});
  }
}

// xn34. Sample the actual composite with only the text paint hidden.
function controls(name) {
  return ({
    win:".ic-results__foot button",loss:".ic-results__foot button",
    pause:".ic-menu__list .ic-menu__item",difficulty:".ic-menu__list .ic-menu__item",
    keys:".ic-menu__keys > .ic-menu__item",shop:".ic-shopmode :is(.ic-shop__item,.ic-shop__slot)",
    settings:".kit-qs__dialog[data-panel=settings] .kit-qs__btn:not(.kit-qs__switch)",
    tinh:".tt-home .tt-row"
  })[name];
}
function geometry(selector) {
  return [...document.querySelectorAll(selector)].map((e,i)=>{
    const r=e.getBoundingClientRect(), s=getComputedStyle(e), art=getComputedStyle(e,"::before");
    let top=0,bottom=innerHeight;
    for(let a=e.parentElement;a && a!==document.body;a=a.parentElement) if(/scroll|auto|hidden/.test(getComputedStyle(a).overflowY)){
      const b=a.getBoundingClientRect();top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);
    }
    const labels=[], walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const n=walker.currentNode;if(!n.data.trim())continue;
      const t=getComputedStyle(n.parentElement), range=document.createRange();range.selectNodeContents(n);
      for(const b of range.getClientRects()) labels.push({text:n.data,color:t.color,size:parseFloat(t.fontSize),
        weight:+t.fontWeight,gap:[b.left-r.left,r.right-b.right,b.top-r.top,r.bottom-b.bottom]});
    }
    const image=s.getPropertyValue("--btn-image");
    return {i,label:e.innerText,classes:e.className,tab:e.tabIndex,active:e===document.activeElement,
      outline:[s.outlineStyle,parseFloat(s.outlineWidth),parseFloat(s.outlineOffset)],
      image,slice:art.borderImageSlice,widths:art.borderImageWidth,box:[r.x,r.y,r.width,r.height],labels,
      visible:r.top>=top-.1 && r.bottom<=bottom+.1};
  });
}
async function pixels(){
  const {data}=await send("Page.captureScreenshot",{format:"png",optimizeForSpeed:true});
  const frame=join(out,phase,"xn34-sample.png");
  await writeFile(frame,Buffer.from(data,"base64"));
  const rgb=execFileSync(process.env.ART_MAGICK??"magick",["-limit","thread","1",frame,"-depth","8","rgb:-"],
    {maxBuffer:10000000,timeout:8000,killSignal:"SIGKILL"});
  await rm(frame);
  return (x,y)=>{const p=(y*config.width+x)*3;return [...rgb.subarray(p,p+3)]};
}
function median(a){return a.sort((a,b)=>a-b)[a.length>>1];}
function sample(b,pixel){
  const [x,y,w,h]=b.box, values=[];
  for(let j=Math.ceil(y+.38*h);j<y+.62*h;j++)
    for(let i=Math.ceil(x+.35*w);i<x+.65*w;i++) values.push(lum(pixel(i,j)));
  for(const label of b.labels){
    const [l,r,t,d]=label.gap, bg=[];
    for(let j=Math.ceil(y+t);j<y+h-d;j+=2)
      for(let i=Math.ceil(x+l);i<x+w-r;i+=2) bg.push(lum(pixel(i,j)));
    label.background=median(bg)??median([...values]);
    label.contrast=ratio(lum(label.color.match(/\d+/g).slice(0,3).map(Number)),label.background);
  }
  b.mean=values.reduce((a,v)=>a+v,0)/values.length;
  b.body=median(values);
  b.contrast=Math.min(...b.labels.map(l=>l.contrast));
}
async function audit(name,id,m){
  const selector=controls(name), query=JSON.stringify(selector);
  const read=()=>evaluate('('+geometry+')('+query+')');
  const rows=m.buttons=await read();
  m.initial=rows.map(({box,visible})=>({box,visible}));
  m.primary=await evaluate(`document.querySelector('${screens[name]}').querySelectorAll('.ic-btn--primary,.kit-qs__btn--primary').length`);
  const nodes=hierarchy ? null : await send("DOM.querySelectorAll",{nodeId:(await send("DOM.getDocument")).root.nodeId,selector});
  const force=(i,forcedPseudoClasses)=>send("CSS.forcePseudoState",{nodeId:nodes.nodeIds[i],forcedPseudoClasses});
  const scroll=i=>evaluate('document.querySelectorAll('+query+')['+i+'].scrollIntoView({block:"center",behavior:"instant"})');
  await evaluate(`(()=>{const s=document.createElement('style');s.id='xn34-hide';
    s.textContent=':is('+ ${query} +'), :is('+ ${query} +') * {-webkit-text-fill-color:transparent!important;text-shadow:none!important}';document.head.append(s)})()`);
  const pending=new Set(rows.map(b=>b.i));
  for(let n=0;pending.size && n<=rows.length;n++){
    if(n) await scroll([...pending][0]);
    const visible=(await read()).filter(b=>b.visible && pending.has(b.i));
    const px=await pixels();
    for(const b of visible){
      sample(b,px);Object.assign(rows[b.i],b);pending.delete(b.i);
    }
    if(n && !visible.length) break;
  }
  m.unmeasured=[...pending];
  if(!hierarchy && ["win","loss","settings","keys"].includes(name)){
    const indices=rows.filter(b=>name!=="keys"||b.i===rows.length-1).map(b=>b.i);
    for(const i of indices) await scroll(i);
    for(const state of ["hover","pressed","disabled"]){
      for(const i of indices) {
        if(state==="disabled") await evaluate('document.querySelectorAll('+query+')['+i+'].disabled=true');
        else await force(i,state==="pressed"?["hover","active"]:["hover"]);
      }
      await sleep(130);
      const px=await pixels();
      for(const b of await read()) if(indices.includes(b.i)){
        if(b.visible) sample(b,px);
        else {
          await scroll(b.i);
          Object.assign(b,(await read())[b.i]);
          if(b.visible) sample(b,await pixels());
        }
        rows[b.i][state]={image:b.image,contrast:b.contrast,mean:b.mean,box:b.box};
        await force(b.i,[]);
        if(state==="disabled") await evaluate('document.querySelectorAll('+query+')['+b.i+'].disabled=false');
      }
    }
  }
  await evaluate("document.getElementById('xn34-hide').remove()");
  if(hierarchy || phase==="before")return;
  if(name==="tinh"){
    m.arrows=[];
    for(let i=0;i<rows.length;i++){
      if(i)await press("ArrowDown");
      const list=await read(), index=list.findIndex(b=>b.classes.includes("is-selected"));
      if(index>=0)await scroll(index);
      const ok=index===i && list.every(b=>!b.image.includes("choice-A"));
      m.arrows.push({index,ok,images:list.map(b=>b.image)});
      await shot(join(out,phase,id+"-arrow-"+i+".png"),{format:"png"});
    }
  }
  if(!["win","loss","settings","pause"].includes(name))return;
  m.tabs=[];
  if(compare34 && name!=="settings"){
    const buttons=JSON.stringify(screens[name]+" button:enabled");
    const targets=`[...document.querySelectorAll(${buttons})].filter(e=>e.getClientRects().length)`;
    const count=await evaluate(targets+".length");
    for(let k=0;k<count;k++){
      for(const type of ["rawKeyDown","keyUp"]) await send("Input.dispatchKeyEvent",{type,key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
      const step=await evaluate(`(()=>{
        const all=${targets}, e=document.activeElement, s=getComputedStyle(e);
        return {index:all.indexOf(e),target:e.innerText,outline:[s.outlineStyle,parseFloat(s.outlineWidth),parseFloat(s.outlineOffset)],color:s.outlineColor,visible:e.matches(':focus-visible')};
      })()`);
      step.ok=step.index===k && step.visible && step.outline.join()==="solid,3,2" && step.color==="rgb(255, 219, 114)";
      m.tabs.push(step);
      await shot(join(out,phase,id+"-tab-"+k+".png"),{format:"png"});
    }
    return;
  }
  const seen=new Set();
  for(let k=0;k<24;k++){
    await send("Input.dispatchKeyEvent",{type:"rawKeyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
    await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
    const b=(await read()).find(b=>b.active);
    const target=await evaluate("document.activeElement.outerHTML.slice(0,130)");
    const identity=b ? "button-"+b.i : target;
    if(seen.has(identity))break;
    seen.add(identity);
    const step={target,index:b?.i};m.tabs.push(step);
    const path=join(out,phase,id+"-tab-"+k+".png");
    await shot(path,{format:"png"});
    if(!b)continue;
    step.outline=b.outline;
    const focus=await pixels();
    await evaluate('document.activeElement.style.setProperty("outline","none","important")');
    const plain=await pixels();
    await force(b.i,["hover"]);await sleep(120);
    const hover=await pixels();
    await force(b.i,[]);
    await evaluate('document.activeElement.style.removeProperty("outline")');
    const [x,y,w,h]=b.box.map(Math.round),diff=[],contrast=[],over=[];
    for(let i=x+4;i<x+w-4;i++) for(const [edge,d] of [[y,-1],[y+h-1,1]]) for(let t=3;t<=5;t++){
      const j=edge+t*d, f=focus(i,j);
      const delta=p=>Math.max(...f.map((v,k)=>Math.abs(v-p(i,j)[k])));
      diff.push(delta(plain));over.push(delta(hover));contrast.push(ratio(lum(f),lum(focus(i,edge+6*d))));
    }
    Object.assign(step,{delta:median(diff),hoverDelta:median(over),contrast:median(contrast)});
  }
}

// --buttons --summarize runs offline on the completed pair of captures.
function summarize(data) {
  const minima={}, totals={overlap:0,outside:0,clipped:0,overflow:0};
  const failures=[];
  for(const [id,m] of Object.entries(data.after.checks)){
    const old=data.before.checks[id], issues=[];
    const rows=(m.buttons??[]).filter(b=>b.image.includes("action-buttons-a"));
    for(const k of Object.keys(totals))totals[k]+=m[k]?.length??0;
    if(m.status!=="PASS") issues.push(m.error??"layout");
    if(m.unmeasured?.length)issues.push("unmeasured");
    if(rows.length!==(old.buttons?.length??0)-(id.startsWith("tinh-")?2:0))issues.push("missing art");
    if(m.arrows?.some(a=>!a.ok))issues.push("arrows");
    if(rows.filter(b=>b.image.includes("primary-A")).length>1)issues.push("primary count");
    const heights={};
    for(const b of rows) {
      const prev=old.buttons[b.i];
      const family=b.image.match(/(primary|secondary|choice)-A/)[1];
      const [top,left]=b.slice.split(" ").map(Number);
      const [h,w]=b.widths.split(" ").map(parseFloat);
      b.cornerRatioError=Math.abs(w*top/(h*left)-1);
      if(b.cornerRatioError>.02)issues.push("corners "+b.i);
      if(b.box[3]<32)issues.push("height "+b.i);
      if(heights[family] && Math.abs(heights[family]-b.box[3])>.1)issues.push("unequal heights "+b.i);
      heights[family]=b.box[3];
      // Horizontal cap ends after subtracting the transparent gutter.
      const gutter=family==="choice"?(id.startsWith("tinh")?27:16):0;
      // The central painted rims are at y=24 (choice), 49 (secondary)
      // and 50 (primary). Include the lesson's 2px transparent border.
      const rim=family==="choice" ? (id.startsWith("tinh")?3:24*h/top-(id.startsWith("shop")?3:2))
        :family==="primary"?50*h/top-6:h-5;
      b.minLabelGap=Math.min(...b.labels.flatMap(({gap:[l,r,t,d]})=>[l-w+gutter,r-w+gutter,t-rim,d-rim]));
      b.contrastDelta=+(b.contrast-prev.contrast).toFixed(3);
      if(family==="choice" && b.image.includes("-selected")!==/is-cursor|is-selected/.test(b.classes))
        issues.push("choice state "+b.i);
      if(b.minLabelGap<6)issues.push("gap "+b.i);
      if(b.labels.some(l=>prev.labels.some(p=>p.text===l.text && (l.size<p.size || l.weight<p.weight))))issues.push("font "+b.i);
      if(b.contrast<prev.contrast)issues.push("contrast "+b.i);
      if(family==="primary" && b.mean>prev.mean*1.15)issues.push("brightness "+b.i);
      if(b.hover && (b.hover.mean>b.mean*1.1||b.hover.box.slice(2).some((v,k)=>v!==b.box[k+2])))issues.push("hover "+b.i);
      for(const state of ["normal","selected","hover","pressed","disabled"]){
        const v=state==="selected"||state==="normal"?b:b[state];
        if(!v)continue;
        const actual=v.image.match(/-A-(\w+)\.webp/)?.[1];
        if(state!=="pressed" && actual!==state)continue;
        const key=family+"-"+state;
        minima[key]=Math.min(minima[key]??Infinity,v.contrast);
        if(state!=="disabled" && !(v.contrast>=Math.max(4.5,prev[state]?.contrast??0)))issues.push(key+" "+b.i);
      }
      if(m.tabs){
        const t=m.tabs.find(step=>step.index===b.i);
        if(!t)issues.push("Tab unreachable "+b.i);
        else if(t.outline[0]==="none"||t.outline[1]<2||t.outline[2]<2||t.delta<40||t.hoverDelta<40||t.contrast<3)
          issues.push("focus "+b.i);
      }
    }
    m.buttonIssues=issues;
    if(issues.length)failures.push({id,issues});
  }
  if(Object.keys(data.after.checks).length!==36)failures.push({issues:["incomplete"]});
  data.summary={totals,minima,failures,status:failures.length?"FAIL":"PASS"};
  console.log(data.summary);
}

function sheets(data) {
  const names=new Set(Object.keys(data.before.checks).map(id=>id.split("-")[0]));
  for(const name of names){
    const args=["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf",
      "-pointsize","21","-fill","#f2ebdd","-background","#11161d"];
    for(const width of [1280,1920]) for(const scale of [100,150]) for(const step of (compare34?["before","xn34","after"]:["before","after"])){
      const id=[name,width,scale].join("-");
      args.push("-label", [step==="before"?"Trước xn34":step==="xn34"?"xn34":ticket,name,width+"×"+width*9/16,scale+"%%"].join("   "),
        join(compare34 && step!=="after"?baseline:out,step==="xn34"?"after":step,id+".png"));
    }
    execFileSync(process.env.ART_MAGICK??"magick",[...args,"-tile",compare34?"3x4":"2x4","-geometry","1120x630+6+6",
      "-quality","93",join(out,"sheet-"+name+".jpg")],{timeout:60000});
  }
}

// xn34b: compare the initial panel, before scrolling to audit offscreen text.
function greenShare(pixel,bounds) {
  const [x,y,right,bottom]=bounds.map(Math.round);
  let count=0;
  for(let j=y;j<bottom;j++) for(let i=x;i<right;i++){
    const [r,g,b]=pixel(i,j);
    // In the interval 120..170, g=max, r=min and H=120+60*(b-r)/(g-r).
    if(g>2*r && b>=r && 6*(b-r)<=5*(g-r)) count++;
  }
  return count/((right-x)*(bottom-y));
}
function rowLight(pixel,m,index){
  const row=m.buttons[index], [x,y,w,h]=m.initial?.[index].box??row.box;
  const left=Math.round(x),top=Math.round(y),right=Math.round(x+w),bottom=Math.round(y+h);
  let edge=0,body=0,n=0,k=0;
  for(let j=top;j<bottom;j++) for(let i=left;i<right;i++){
    // Two inner pixels for the rim. Exclude the adjacent focus ring (5px),
    // rounded corners, nine-slice caps and text bounds from the body.
    if(Math.min(i-left,j-top,right-1-i,bottom-1-j)<2){
      edge+=lum(pixel(i,j));n++;
    } else if(Math.min(i-left,right-1-i)>=10 && Math.min(j-top,bottom-1-j)>=6 && !row.labels.some(({gap:[l,r,t,d]})=>i>=x+l-1 && i<x+w-r+1 && j>=y+t-1 && j<y+h-d+1)){
      body+=lum(pixel(i,j));k++;
    }
  }
  return {edge:edge/n,body:body/k};
}
async function compareRows(data){
  const previous=JSON.parse(await readFile(join(baseline,"ui-check.json"),"utf8")).after.checks;
  const failures=[], totals={overlap:0,outside:0,clipped:0,overflow:0};
  for(const [id,m] of Object.entries(data.after.checks)){
    const [screen,width]=id.split("-"), old=data.before.checks[id], issues=m.buttonIssues=[];
    for(const key in totals) totals[key]+=m[key]?.length??0;
    if(m.status!=="PASS")issues.push("layout");
    if(m.unmeasured?.length || m.buttons?.length!==old.buttons?.length)issues.push("missing rows");
    if(m.primary>1 || (screen==="pause" && m.primary))issues.push("primary");
    if(["pause","difficulty","keys"].includes(screen) && !m.buttons?.at(-1)?.image.includes("secondary-A"))issues.push("secondary");
    if(["win","loss"].includes(screen) && m.primary!==1)issues.push("Results primary");
    if(m.arrows?.some(a=>!a.ok))issues.push("arrows");
    if(["pause","win","loss"].includes(screen) && (!m.tabs?.length || m.tabs.some(t=>!t.ok)))issues.push("Tab");
    for(const b of m.buttons??[]){
      const prev=old.buttons[b.i];
      if(!prev){issues.push("unexpected row "+b.i);continue;}
      if(b.labels.some(l=>prev.labels.some(p=>p.text===l.text && l.size<p.size)))issues.push("font "+b.i);
      b.contrastDelta=+(b.contrast-prev.contrast).toFixed(3);
      if(!(b.contrast>=4.5 && b.contrastDelta>=0))issues.push("contrast "+b.i);
      if(b.box[3]<36)issues.push("height "+b.i);
      if(b.image.includes("choice-A"))issues.push("choice "+b.i);
    }
    m.selection=[];
    if(m.buttons?.some(b=>/is-cursor|is-selected/.test(b.classes))){
      const frame=(dir,phase)=>readFrame(join(dir,phase,id+".png"),+width);
      const now=frame(out,"after"), before=frame(baseline,"before");
      if(["pause","shop"].includes(screen)){
        m.green={before:greenShare(before,old.bounds),xn34:greenShare(frame(baseline,"after"),previous[id].bounds),xn34b:greenShare(now,m.bounds)};
        if(m.green.xn34b>.05)issues.push("green");
      }
      for(const b of m.buttons.filter(b=>/is-cursor|is-selected/.test(b.classes))){
        const i=b.i, j=i===m.buttons.length-1?i-1:i+1;
        const selected=rowLight(now,m,i), normal=rowLight(now,m,j);
        const delta=selected.edge-normal.edge, oldDelta=rowLight(before,old,i).edge-rowLight(before,old,j).edge;
        const bodyRatio=selected.body/normal.body;
        m.selection.push({i,j,selected,normal,bodyRatio,delta,oldDelta});
        console.log(id,i,...[bodyRatio,delta,oldDelta].map(v=>v.toFixed(4)));
        if(!(bodyRatio<=1.08))issues.push("body "+i);
        if(!(delta>=oldDelta))issues.push("edge "+i);
      }
    }
    if(issues.length)failures.push({id,issues});
  }
  if(Object.keys(data.after.checks).length!==36)failures.push({issues:["incomplete"]});
  data.summary={totals,failures,status:failures.length?"FAIL":"PASS"};
  console.log(JSON.stringify(data.summary));
  if(failures.length)process.exitCode=1;
}

// Đo toàn bộ ảnh PNG gốc. Chỉ thu nhỏ và tăng sáng ở bảng xem nhanh.
async function comparePixels() {
  const magick=process.env.ART_MAGICK ?? "/opt/homebrew/bin/magick";
  const rows=[], tiles=[];
  const baselineOnly=process.argv.includes("--baseline");
  const metric=(name,a,b)=>{
    const result=spawnSync(magick,["compare","-precision","14","-metric",name,a,b,"null:"],{encoding:"utf8"});
    const value=name==="AE" ? parseFloat(result.stderr) : Number(result.stderr.match(/\(([^)]+)\)/)?.[1]);
    if(![0,1].includes(result.status) || !Number.isFinite(value)) throw Error(result.stderr || String(result.error));
    return value;
  };
  // IM 7.1.2-34 reports normalized DSSIM even for -metric SSIM. Calibrate
  // with identical images so a distance is never mistaken for similarity.
  const reference=join(out,"before","pause-1280-100.png");
  const distance=metric("SSIM",reference,reference)===0;
  function compare(a,b) {
    const AE=metric("AE",a,b);
    const raw=AE===0 ? (distance ? 0 : 1) : metric("SSIM",a,b);
    const SSIM=distance ? 1-2*raw : raw;
    return {AE,SSIM,pass:AE===0 || SSIM>=.999};
  }
  const names=xu13?Object.keys(tokenScreens()):Object.keys(screens).sort();
  // Offline comparison may follow the capture, one completed configuration at a time.
  const follow=xu13 && !baselineOnly && process.argv.includes("--follow");
  const deadline=Date.now()+30*60*1000;
  for(const {width,text} of configs) for(const name of names) {
    const id=[name,width,text].join("-");
    if(follow && name===names[0]){
      while(true){
        try{
          const data=JSON.parse(await readFile(join(out,"after.json"),"utf8"));
          if(names.every(n=>data.checks[[n,width,text].join("-")]))break;
        }catch(e){if(e.code!=="ENOENT" && !(e instanceof SyntaxError))throw e}
        if(Date.now()>=deadline)throw Error("Incomplete configuration "+id);
        await sleep(3000);
      }
      console.log("Comparing",width,text);
    }
    const path=dir=>join(out,dir,id+".png");
    const a=path("before"), b=path("before-2"), c=path("after");
    for (const png of baselineOnly ? [a,b] : [a,b,c]) {
      const data = await readFile(png);
      if (data.readUInt32BE(16)!==width || data.readUInt32BE(20)!==Math.floor(width*9/16)) {
        throw Error("Unexpected dimensions: "+png);
      }
    }
    const noise=compare(a,b);
    const row={id,"before-vs-before-2":noise};
    if(!baselineOnly) {
      Object.assign(row,compare(a,c));
      tiles.push(execFileSync(magick,["(",a,"-set","label",id+"   before",")","(",c,"-set","label",id+"   after",")",
        "(",a,c,"-compose","difference","-composite","-evaluate","multiply","16","-set","label",id+"   diff x16",")",
        "-resize","480x270","miff:-"],{maxBuffer:8*1024*1024}));
    }
    rows.push(row);
    if(!noise.pass || row.pass===false) {console.error(row);process.exitCode=1;}
  }
  if(xu13){
    if(rows.length!==configs.length*names.length)throw Error("Incomplete xu13");
    await writeFile(join(out,baselineOnly?"baseline.json":"pixel-diff.json"),JSON.stringify(rows,null,2)+"\n");
    if(!baselineOnly){
      await compareTokenAudits(rows);
      const font="/System/Library/Fonts/Supplemental/Arial.ttf";
      for(const [i,{width,text}] of configs.entries()){
        execFileSync(magick,["montage","-font",font,"-pointsize","15","-fill","white","-background","#11161d","miff:-","-tile","3x"+names.length,
          "-geometry","+4+4","-quality","94",join(out,"sheet-"+width+"-"+text+".jpg")],{input:Buffer.concat(tiles.slice(i*names.length,(i+1)*names.length))});
      }
      const pairs=names.filter(n=>!Object.hasOwn(screens,n)).flatMap(name=>["before","after"].flatMap(dir=>[
        "(",join(out,dir,name+"-1920-100.png"),"-resize","960x540","-set","label",name+"    "+(dir==="before"?"Trước":"Sau"),")"]));
      execFileSync(magick,["montage","-font",font,"-pointsize","23","-fill","white","-background","#11161d",...pairs,
        "-tile","2x","-geometry","+6+6","-quality","95",join(out,"sheet-owner.jpg")]);
    }
    console.log(rows.length,process.exitCode?"FAIL":"PASS");
    return;
  }
  if(rows.length!==36) throw Error("Expected 36 pairs");
  if(!baselineOnly) {
    await writeFile(join(out,"pixel-diff.json"),JSON.stringify(rows,null,2)+"\n");
    execFileSync(magick,["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf",
      "-pointsize","15","-fill","white","-background","#11161d","miff:-","-tile","3x36",
      "-geometry","+4+4","-quality","94",join(out,"sheet-xu05.jpg")],{input:Buffer.concat(tiles)});
  }
  console.log(rows.length,process.exitCode?"FAIL":"PASS");
}

async function pickerShot(context) {
  const state=await evaluate(`(() => {
    const group=document.querySelector('.ic-themes');
    group.scrollIntoView({block:"center"});
    return {disabled:[...group.querySelectorAll("input")].map(e=>e.disabled),text:group.parentElement.innerText};
  })()`);
  run[context]=state;
  await sleep(400);
  await shot(join(out,"theme-"+context+".png"),{format:"png"});
}
async function titlePicker() {
  await send("Page.navigate",{url:base+"index.html?mode=heart&debug=1&seed=505"});
  await wait("window.__ic?.state().paceCard || window.__ic?.ready");
  await click("button[data-panel=settings]");
  await wait("!!document.querySelector('.ic-themes')");
  await pickerShot("title");
  if(run.title.disabled[0]) throw Error("title locked");
  await send("Network.setCacheDisabled",{cacheDisabled:false});
  run.themeMs=await evaluate(`(async()=>{
    const radio=document.querySelector(".ic-themes input");
    const once=()=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("theme timeout")),3000);
      const observer=new MutationObserver(()=>{
        observer.disconnect();
        realFrame(()=>{clearTimeout(timer);resolve(__wsRealNow()-start)});
      });
      observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
      const start=__wsRealNow();
      radio.click();
    });
    await once();
    return [await once(),await once(),await once()];
  })()`);
  await send("Page.reload");
  await wait("window.__ic && document.documentElement.dataset.theme");
  run.reload=await evaluate("document.documentElement.dataset.theme");
  await send("Network.setCacheDisabled",{cacheDisabled:true});
}

// Reconstruct the original line boxes only. Pixels always come from the saved xu05 frame.
function oldBoxes(inspect,selector) {
  const html=document.documentElement, kit=document.querySelector(".kit-qs");
  const scroll=[...document.querySelectorAll("*")].filter(e=>e.scrollTop).map(e=>[e,e.scrollTop]);
  const title=kit?.style.getPropertyValue("--kit-qs-title-font");
  const extras=[...document.querySelectorAll('[data-row="theme"], [data-row="display"]')];
  try {
    extras.forEach(e=>e.style.display="none");
    delete html.dataset.theme;
    kit?.style.removeProperty("--kit-qs-title-font");
    const list=document.querySelector(".ic-menu__list");
    if(list?.scrollTop) list.scrollTop=list.scrollHeight;
    return inspect(selector,true).boxes;
  } finally {
    extras.forEach(e=>e.style.removeProperty("display"));
    html.dataset.theme="lacquer";
    if(title) kit.style.setProperty("--kit-qs-title-font",title);
    for(const [e,y] of scroll) e.scrollTop=y;
  }
}

function themeBounds(selector) {
  const panel=document.querySelector(selector==="body"?".tt-main":selector);
  const rect=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
  const title=panel.querySelector(".ic-menu__title,.ic-results__title,.ic-shop__title,h1");
  return {panel:rect(panel),title:title?rect(title):null,
    scale:parseFloat(getComputedStyle(panel).getPropertyValue("--ui"))||1,
    primary:[...panel.querySelectorAll("[data-tier=primary]")].filter(b=>b.getClientRects().length).length};
}
function measureLine(frame,box,width) {
  if(revision && box[7]) return {method:"fade",ratio:null};
  let ratio=contrastLine(frame,box,width);
  if(!revision) return {ratio};
  if(ratio!==null) return {method:"css-ink/background-quartile",ratio};
  const [l,t,r,b]=box[1];
  ratio=contrastLine(frame,[box[0],[l-2,t-2,r+2,b+2],...box.slice(2)],width);
  return {method:ratio===null?"unmeasured":"css-ink/background-quartile+2px",ratio};
}
async function auditTheme(name,id,m) {
  const selector=screens[name], width=config.width;
  const geo=await evaluate(`(${themeBounds})('${selector}')`);
  const old=await evaluate(`(${oldBoxes})(${inspect},'${selector}')`);
  const before=readFrame(join(out,"../ui-xu05/after",id+".png"),width);
  const after=readFrame(join(out,phase,id+".png"),width);
  const [l,t,r,b]=geo.panel.map(Math.round);
  let saturated=0,total=0;
  for(let y=t;y<b;y++) for(let x=l;x<r;x++){
    const rgb=after(x,y),hi=Math.max(...rgb),lo=Math.min(...rgb),sum=hi+lo;
    if(sum>127.5 && (hi-lo)>.5*Math.min(sum,510-sum)) saturated++;
    total++;
  }
  const lines=m.boxes.map(box=>{
    const [text]=box;
    const match=old.findIndex(v=>v[0]===text && v[4]===box[4]);
    const prev=match<0?null:old.splice(match,1)[0];
    const baseline=prev?contrastLine(before,prev,config.width):null;
    return {text,...measureLine(after,box,width),baseline,baselineOpacity:prev?.[6],baselineInk:prev?.[3]??null,baselineBox:prev?.[1]??null};
  });
  m.ux={...geo,lines,saturation:saturated/total,layout:m.status};
  scoreTheme(name,m);
  console.log("UX",id,m.ux.issues,m.ux.minGap,m.ux.saturation.toFixed(3));
}

// Also used offline to recompute distances from the original fractional DOM rects.
function scoreTheme(name,m) {
  const geo=m.ux, [l,t,r,b]=geo.panel, u=geo.scale;
  const inset=(file,w,h)=>{
    const {slice,content}=cuts.find(v=>v.file===file+".png");
    return [w*u*Math.min(1,content[1]/slice[1]),h*u*Math.min(1,content[0]/slice[0])];
  };
  const [dx,dy]=inset("panel",9,7);
  const [px,py]=inset("plaque",24,name==="shop"?3:7);
  const gaps=[];
  geo.lines.forEach((line,i)=>{
    const [text,[x,y,X,Y],,,,heading]=m.boxes[i];
    // The Display section is new. There is no corresponding xu05 text.
    if(name==="settings" && ["Display","Theme","Lacquer & Gold","Default","Moon Silver","Ink Scroll","Coming soon","B","C","Change on the home screen"].includes(text)) { line.baseline=null; line.baselineBox=null; }
    line.gap=null;
    if(name==="hud"||name==="settings") return;
    // Header/footer are outside the Meditation panel.
    let gap=Y<=t?t-Y:y>=b?y-b:Math.min(x-l-dx,r-X-dx,y-t-dy,b-Y-dy);
    if(geo.title){
      const [a,c,A,C]=geo.title;
      if(heading) gap=Math.min(gap,x-a-px,A-X-px,y-c-py,C-Y-py-(name==="shop"?4:7)*u);
      else gap=Math.min(gap,Math.hypot(Math.max(0,a-X,x-A),Math.max(0,c-Y,y-C)));
    }
    line.gap=+gap.toFixed(2);
    gaps.push(line.gap);
  });
  geo.minGap=gaps.length?Math.min(...gaps):null;
  if(revision) {
    geo.fade=geo.lines.filter(v=>v.method==="fade").length;
    geo.unmeasured=geo.lines.filter(v=>v.method==="unmeasured").length;
    geo.issues=geo.lines.filter(v=>v.method!=="fade" && (v.ratio===null || v.ratio<Math.max(4.5,Math.min(7,v.baseline??4.5)))).length;
  } else geo.issues=geo.lines.filter(v=>v.ratio===null||v.ratio<4.5||v.ratio<v.baseline).length;
  m.status=geo.layout;
  if(geo.issues||geo.primary>1||geo.minGap!==null&&geo.minGap<6||name!=="hud"&&geo.saturation>.1) m.status="FAIL";
}

// OUT=hierarchy-focus-xu07 ... --pixel --after
async function auditHierarchy(name,id,m) {
  const {width,text}=config;
  const panel=name==="tinh"?".tt-main":screens[name];
  const geo=await evaluate(`(${themeBounds})('${panel}')`);
  const frame=readFrame(join(out,phase,id+".png"),width);
  const [x,y,r,b]=geo.panel.map(Math.round);
  let saturated=0;
  for(let j=y;j<b;j++) for(let i=x;i<r;i++){
    const rgb=frame(i,j),hi=Math.max(...rgb),lo=Math.min(...rgb),sum=hi+lo;
    if(sum>127.5 && (hi-lo)>.5*Math.min(sum,510-sum)) saturated++;
  }
  m.ux={...geo,selector:panel,layout:m.status,green:greenShare(frame,geo.panel),
    saturation:saturated/((r-x)*(b-y)),lines:m.boxes.map(box=>({text:box[0],...measureLine(frame,box,width)}))};
  if(name==="hud") return;
  if(xu08) return auditSettings(name,id,m,panel);
  const old=reference[id];
  await audit(name,id,m);
  m.primary=geo.primary;
  for (const row of m.buttons) row.baseline=old.buttons[row.i]?.contrast;
  const prev=readFrame(join(baseline,"before",id+".png"),width);
  m.ux.rims=[];
  for(const row of m.buttons.filter(v=>/is-cursor|is-selected/.test(v.classes))){
    const i=row.i,j=i===m.buttons.length-1?i-1:i+1;
    const focused=rowLight(frame,m,i),normal=rowLight(frame,m,j);
    m.ux.rims.push({i,j,focused,normal,delta:focused.edge-normal.edge,baseline:rowLight(prev,old,i).edge-rowLight(prev,old,j).edge});
  }
  console.log(id,"primary",m.primary,"contrast",m.buttons.filter(v=>!(v.contrast>=Math.max(4.5,v.baseline))).map(v=>v.i),"rim",m.ux.rims.map(v=>v.delta),"cuts",m.scrollCuts);
  if(!tabRun || !["1280-150","1920-100"].includes(width+"-"+text) || ["difficulty","keys"].includes(name))return;
  await captureTabs(name,id,panel);
  if(name==="shop"){
    await press("Tab");
    await evaluate("window.__captureClock.step()");
    await press("Enter");
    await evaluate("window.__captureClock.step()");
    await captureTabs("placement",id.replace("shop","placement"),panel);
  }
}

function tabState(selector){
  const panel=document.querySelector(selector);
  const all=[...panel.querySelectorAll("button:enabled,input:enabled,[role=button][tabindex]")].filter(el=>el.getClientRects().length);
  const active=document.activeElement,index=all.indexOf(active);
  if(index<0)return {index,total:all.length};
  const el=active.closest("label")?.querySelector(".kit-qs__chip")??active.closest(".ic-setting,.ic-themes label")??active;
  const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
  const [x,y,w,h]=rect(el);
  const css=getComputedStyle(el),art=getComputedStyle(el,"::after").borderImageSource;
  const scroll=el.closest(".ic-content");
  const bounds=scroll?.getBoundingClientRect();
  const padding=scroll?parseFloat(getComputedStyle(scroll).scrollPaddingTop):0;
  const clear=!scroll || (y>=bounds.top+(scroll.scrollTop>.5?padding:0) && y+h<=bounds.bottom-(scroll.scrollTop+scroll.clientHeight<scroll.scrollHeight-1?padding:0));
  const visible=clear && panel.contains(document.elementFromPoint(x+w/2,y+h/2)) && y>=0 && y+h<=innerHeight && x>=0 && x+w<=innerWidth;
  const path=[];
  for(let node=active;node!==panel;node=node.parentElement)
    path.unshift(node.tagName.toLowerCase()+":nth-child("+([...node.parentElement.children].indexOf(node)+1)+")");
  return {index,total:all.length,selector:selector+" > "+path.join(" > "),label:el.innerText||active.ariaLabel,
    box:[x,y,w,h],panel:rect(panel),art,shadow:css.boxShadow,outline:css.outlineStyle,target:!!active.dataset.target,
    ok:visible && art.includes("row-focus") && css.boxShadow!=="none"};
}
async function captureTabs(name,id,panel){
  const read=()=>evaluate(`(${tabState})('${panel}')`);
  const steps=tabOrder[id]=[];
  const first=await read();
  const tab=async()=>{
    await press("Tab");
    await evaluate("window.__captureClock.step()");
    await sleep(35);
    return read();
  };
  let state=first;
  for(let i=0;i<first.total && state.index!==first.total-1;i++) state=await tab();
  for(let i=0;i<first.total;i++){
    state=await tab();
    const [x,y,w,h]=state.box??[0,0,1,1];
    const left=Math.max(0,Math.floor(x)-16),top=Math.max(0,Math.floor(y)-14);
    const file="tab-"+id+"-"+String(i+1).padStart(3,"0")+".png";
    const snap=async(file,x,y,width,height)=>{
      const {data}=await send("Page.captureScreenshot",{format:"png",clip:{x,y,width,height,scale:1}});
      await writeFile(join(out,file),Buffer.from(data,"base64"));
    };
    if(state.box)await snap(file,left,top,Math.min(config.width-left,Math.ceil(x+w)-left+16),Math.min(config.width*9/16-top,Math.ceil(y+h)-top+14));
    if((name==="shop" && i===0)||(name==="placement" && state.target && !steps.some(s=>s.target))){
      await snap(id+"-1x.png",...state.panel.map(Math.round));
      state.rows=await evaluate(`(${geometry})('${controls("shop")}')`);
    }
    steps.push({...state,file,ok:state.ok && state.index===i});
  }
  console.log("Tab",id,steps.length,steps.filter(s=>!s.ok).length);
  await writeFile(join(out,"tab-order.json"),JSON.stringify(tabOrder,null,2));
}

// Offline: --pixel --summarize [--sheets]. Retain each original PNG and DOM rectangle.
async function summarizeHierarchy() {
  const {after} = JSON.parse(await readFile(file,"utf8"));
  const tabs = JSON.parse(await readFile(join(out,"tab-order.json"),"utf8"));
  const magick=process.env.ART_MAGICK??"magick";
  const summary={panels:{},tabs:{},placements:{},issues:[]};
  const check=(ok,id)=>{if(!ok)summary.issues.push(id)};
  check(Object.keys(after.checks).length===36,"screens");
  check(!after.exceptions.length && !after.networkErrors.length,"browser");
  for(const [id,m] of Object.entries(after.checks)){
    const name=id.split("-")[0];
    check(m.status==="PASS",id+" layout");
    if(!m.ux || name==="hud")continue;
    const {primary,green,saturation,rims,lines,selector}=m.ux;
    check(primary===(["keys","shop"].includes(name)?0:1),id+" tier");
    check(green<=.05 && saturation<=.1,id+" saturation");
    const ratios=m.buttons.map(row=>{
      // A CSS brightness filter is applied after compositing. Include it in the ink.
      const dim=name==="tinh" && row.i>0 && row.i<4;
      const value=dim?Math.min(...row.labels.map(l=>ratio(lum(l.color.match(/\d+/g).slice(0,3).map(c=>Math.round(.7*c))),l.background))):row.contrast;
      check(value>=Math.max(4.5,row.baseline) && row.box[3]>=36,id+" row "+row.i);
      return {label:row.label,value,before:row.baseline};
    });
    const visible=lines.filter(l=>l.method!=="fade");
    check(visible.every(l=>l.ratio>=4.5),id+" text");
    for(const r of rims){
      check(r.delta>=r.baseline,id+" focus");
      check(r.focused.body<=1.08*r.normal.body,id+" body");
    }
    // The chip text colour reported by CSS is the pre-filter ink. Measure the
    // actual backdrop and use the dimmest allowed ink for every choice label.
    const choices=[];
    if(name==="settings" || name==="pause"){
      const width=Number(id.split("-")[1]);
      const sample=readFrame(join(out,"after",id+".png"),width);
      m.boxes.forEach((box,i)=>{
        if(box[7] || !(box[4]==="kit-qs__chip" || name==="pause" && m.boxes[i-1]?.[4]==="ic-bq__letter" && !box[4]))return;
        const ink=box[3].match(/\d+/g).slice(0,3).map(c=>Math.round(.7*c));
        const adjusted=[...box];
        adjusted[3]="rgb("+ink.join(",")+")";
        const value=contrastLine(sample,adjusted,width);
        const [l,t,r,b]=box[1],bg=[];
        for(let y=Math.ceil(t);y<Math.floor(b);y++)for(let x=Math.ceil(l);x<Math.floor(r);x++) bg.push(lum(sample(x,y)));
        bg.sort((a,b)=>a-b);
        choices.push({label:box[0],value,background:bg[Math.floor(bg.length*.25)]});
        check(value>=4.5,id+" choice "+box[0]);
      });
    }
    const selected=choices.find(c=>c.label===(name==="settings"?"Classic":"Fly Up"));
    const adjacent=choices.find(c=>c.label===(name==="settings"?"Carved Jade":"Fade"));
    const selectedRatio=selected && adjacent ? selected.background/adjacent.background : null;
    if(selectedRatio!==null)check(selectedRatio<=1.08,id+" choice background");
    summary.panels[id]={selector,primary,green,saturation,rims,ratios,choices,selectedRatio,minimum:Math.min(...ratios.map(r=>r.value)),textMin:Math.min(...visible.map(l=>l.ratio))};
  }
  check(Object.keys(tabs).length===14,"Tab scenarios");
  for(const [id,steps] of Object.entries(tabs)){
    const checks=summary.tabs[id]=[];
    check(steps.length && steps.length===steps[0].total,id+" count");
    for(const step of steps){
      const [x,y,w,h]=step.box;
      const left=x-Math.floor(x)+16,top=y-Math.floor(y)+14;
      const path=join(out,step.file);
      const width=(await readFile(path)).readUInt32BE(16);
      const pixel=readFrame(path,width);
      // A bright continuous line near both long edges, independent of the label.
      const edge=[top,top+h-1].map(d=>{
        let count=0,n=0;
        for(let i=Math.round(left+5);i<left+w-5;i++){
          const j=Math.round(d);
          if(Math.max(...[-1,0,1].map(k=>lum(pixel(i,j+k))))>.32)count++;
          n++;
        }
        return count/n;
      });
      check(step.ok && Math.min(...edge)>.8,id+" "+step.file);
      checks.push({file:step.file,edge});
      if(step.target && step.rows){
        const [px,py,pw]=step.panel.map(Math.round);
        const frame=readFrame(join(out,id+"-1x.png"),pw);
        const local=(x,y)=>frame(x-px,y-py);
        const selected=rowLight(local,{buttons:step.rows},0),normal=rowLight(local,{buttons:step.rows},1);
        const body=selected.body/normal.body;
        const targets=steps.filter(s=>s.target);
        // Unlike pixels() here the crop includes ink, including the price strike.
        // Use the xu06b background quartile and cross-check against the text-free body.
        const dimmed=step.rows.slice(1,6).map(row=>{
          const [x,y,w,h]=row.box;
          const body=rowLight(local,{buttons:step.rows},row.i).body;
          return Math.min(...row.labels.map(label=>{
            const [l,r,t,b]=label.gap;
            const ink=label.color.match(/\d+/g).slice(0,3).map(c=>Math.round(.7*c));
            const box=[label.text,[x+l,y+t,x+w-r,y+h-b],false,"rgb("+ink.join(",")+")"];
            return Math.min(ratio(lum(ink),body),contrastLine(local,box,Number(id.split("-")[1])));
          }));
        });
        check(Math.min(...dimmed)>=4.5,id+" item contrast");
        summary.placements[id]={selected,normal,body,dimmed,targets:targets.map(s=>s.label)};
        check(body<=1.08 && targets.every(s=>s.outline==="dashed"),id+" placement");
      }
    }
  }
  await writeFile(join(out,"metrics.json"),JSON.stringify(summary,null,2)+"\n");
  console.log(summary.issues);
  if(summary.issues.length)process.exitCode=1;
  if(!process.argv.includes("--sheets"))return;
  function sheet(name,cells,tile,geometry) {
    const args=["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf","-pointsize","18","-background","black","-fill","white"];
    for(const [label,path] of cells)args.push("-label",label,path);
    execFileSync(magick,[...args,"-tile",tile,"-geometry",geometry,"-quality","94",join(out,"sheet-"+name+".jpg")]);
  }
  const groups=new Set(Object.keys(after.checks).map(id=>id.split("-")[0]));
  for(const name of groups){
    const cells=[];
    for(const w of [1280,1920]) for(const scale of [100,150]){
      const path=[name,w,scale].join("-")+".png";
      for(const [caption,dir] of [["Trước xn34",join(baseline,"before")],["xu06b",join(out,"../ui-theme-xu06b/after")],["xu07",join(out,"after")]])
        cells.push([caption+"   "+name+"   "+w+" × "+w*9/16+"   "+scale+"%%",join(dir,path)]);
    }
    sheet(name,cells,"3x4","1120x630+5+5");
  }
  for(const name of new Set(Object.keys(tabs).map(id=>id.split("-")[0]))){
    const cells=[];
    for(const size of ["1920-100","1280-150"]){
      const steps=tabs[name+"-"+size];
      for(const [i,step] of steps.entries())cells.push([size+"   ·   "+(i+1),join(out,step.file)]);
    }
    sheet("tab-"+name,cells,name==="tinh"?"2x":cells.length>30?"4x":"3x",name==="tinh"?"920x180>+6+7":"420x130>+6+7");
  }
}

// OUT=pause-settings-xu08 ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --pixel --hold
async function settingsScreens(scale) {
  if(scale===150) {
    await press("F1");
    await click("#ic-tab-accessibility");
    await click("[data-setting=textScale]");
    await click('[data-choice="150"]');
    await press("Escape");
    await wait("!__ic.state().paused");
  }
  await press("Escape");
  await wait("__ic.state().menu");
  await snap("pause");
  await click(".ic-menu__list button:nth-child(3)");
  await snap("knowhow");
  await press("Escape");
  await click(".ic-menu__list button:nth-child(2)");
  await wait("__ic.state().panel==='settings'");
  for (const name of ["general","typing","display","audio","controls","accessibility"]) {
    await click("#ic-tab-"+name);
    await snap("settings-"+name);
    if(name==="general") await snap("difficulty",()=>evaluate("document.querySelector('[data-setting=preset]').focus()"));
    if(name==="typing") {
      await snap("settings-typing-list",()=>click("[data-setting=wordStyle]"));
      await press("Escape");
    }
  }
}
function layoutSettings(selector) {
  const panel=document.querySelector(selector), content=panel.querySelector(".ic-content");
  const fields={panel,shell:panel.querySelector(".ic-settings"),rail:panel.querySelector(".ic-rail"),content,
    legend:panel.querySelector(".ic-legend"),pause:panel.querySelector(".ic-menu__list"),title:panel.querySelector("h2"),
    close:panel.querySelector(".kit-qs__close"),preview:panel.querySelector(".ic-preview")};
  const layout={};
  const initial=content?.scrollTop;
  for(const end of [false,true]){
    if(content) content.scrollTop=end?content.scrollHeight:0;
    for(const [name,node] of Object.entries(fields)){
      if(!node)continue;
      const {left,top,bottom,right}=node.getBoundingClientRect();
      layout[name]??={scroll:node.scrollHeight>node.clientHeight+1,height:node.clientHeight,full:node.scrollHeight};
      layout[name][end?"end":"start"]=left>=0 && top>=0 && right<=innerWidth && bottom<=innerHeight;
    }
  }
  if(content)content.scrollTop=initial;
  const labels=[...panel.querySelectorAll("button span,.ic-setting > span,.ic-setting strong,.ic-setting small,.ic-help span,.ic-themes span,.ic-legend")];
  const cuts=labels.filter(e=>{
    const range=document.createRange(); range.selectNodeContents(e);
    return e.scrollWidth>e.clientWidth+1 || (!e.matches(".ic-legend") && range.getClientRects().length>2);
  }).map(e=>e.textContent);
  return {layout,cuts,legends:panel.querySelectorAll(".ic-legend").length};
}
function previousName(name) {
  if(name==="knowhow" || name==="settings-controls")return "keys";
  return name.startsWith("settings")?"settings":name;
}
async function auditSettings(name,id,m,panel) {
  const size=config.width+"-"+config.text;
  Object.assign(m,await evaluate(`(${layoutSettings})('${panel}')`));
  const old=oldPanels[previousName(name)+"-"+size];
  m.baseline=old.textMin;
  m.minimum=Math.min(...m.ux.lines.filter(l=>l.method!=="fade").map(l=>l.ratio));
  if(m.legends!==1 || m.cuts.length || m.ux.primary!==(name==="knowhow"?0:1) ||
    Object.entries(m.layout).some(([key,v])=>!v.start || !v.end || (v.scroll && (key!=="content" || size==="1920-100"))) ||
    m.ux.green>.05 || m.ux.saturation>.1 || m.minimum<Math.max(4.5,m.baseline)-.0005) m.status="FAIL";
  console.log(id,"min",m.minimum,"old",m.baseline,"cuts",m.cuts,"scroll",Object.keys(m.layout).filter(k=>m.layout[k].scroll));
  if(!tabRun || !["1280-150","1920-100"].includes(size) || name==="difficulty")return;
  if(name==="knowhow"){
    await press("Tab");
    const stays=await evaluate("document.activeElement.matches('.ic-menu__title')");
    tabOrder[id]=[{index:-1,label:"Read only",ok:stays,file:"after/"+id+".png"}];
  }else await captureTabs(name,id,panel);
  if(tabOrder[id].some(step=>!step.ok))m.status="FAIL";
}
async function summarizeSettings() {
  const {after}=JSON.parse(await readFile(file,"utf8"));
  const tabs=JSON.parse(await readFile(join(out,"tab-order.json"),"utf8"));
  const panels={},issues=[];
  const old=JSON.parse(await readFile(join(xu07,"ui-check.json"),"utf8")).after.checks;
  for(const [id,m] of Object.entries(after.checks)){
    if(m.status!=="PASS")issues.push(id);
    if (!m.ux) continue;
    const name=id.replace(/-\d+-\d+$/,""), suffix=id.slice(name.length);
    const ref=previousName(name);
    const lines=m.ux.lines.map((line,i)=>{
      // The Settings heading was a navigation button in the old Difficulty screenshot.
      // Compare it to the kit heading. New labels use the old screen's text floor.
      const cls=m.boxes[i][4];
      const source=cls==="kit-qs__title" || line.text==="Close" ? "settings" : ref;
      const candidates=old[source+suffix].ux.lines.filter(l=>l.method!=="fade" && l.text===line.text);
      const baseline=candidates.length ? Math.min(...candidates.map(l=>l.ratio)) : oldPanels[source+suffix].textMin;
      if(line.method!=="fade" && !(line.ratio>=Math.max(4.5,baseline)-.0005))issues.push(id+" "+line.text);
      return {...line,source,baseline,box:m.boxes[i][1],className:cls};
    });
    panels[id]={...m.ux,lines,minimum:m.minimum,baseline:m.baseline,layout:m.layout,cuts:m.cuts,legends:m.legends};
  }
  if(Object.keys(panels).length!==40 || Object.keys(tabs).length!==18)issues.push("incomplete");
  if(after.exceptions.length || after.networkErrors.length)issues.push("browser");
  await writeFile(join(out,"metrics.json"),JSON.stringify({panels,issues},null,2));
  console.log(issues);
  if(issues.length)process.exitCode=1;
  if(!process.argv.includes("--sheets"))return;
  function sheet(name,cells,tile,geometry) {
    const args=["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf","-pointsize","18","-background","black","-fill","white"];
    for(const [label,path] of cells)args.push("-label",label,path);
    execFileSync("/opt/homebrew/bin/magick",[...args,"-tile",tile,"-geometry",geometry,"-quality","94",join(out,"sheet-"+name+".jpg")]);
  }
  for(const name of Object.keys(newScreens)){
    const cells=[];
    for(const w of [1280,1920]) for(const scale of [100,150]){
      const tail="-"+w+"-"+scale+".png";
      for(const [label,path] of [["xu07",join(xu07,"after",previousName(name)+tail)],["xu08",join(out,"after",name+tail)]])
        cells.push([label+"   "+name+"   "+w+" × "+w*9/16+"   "+scale+"%%",path]);
    }
    if(name==="settings-controls"){
      sheet("keys",cells,"2x4","1120x630+5+5");
      for(const cell of cells) if(cell[0].startsWith("xu07"))cell[1]=cell[1].replace("/keys-","/settings-");
    }
    sheet(name,cells,"2x4","1120x630+5+5");
    if(name==="difficulty")continue;
    const steps=[];
    for(const size of ["1920-100","1280-150"])
      for(const [i,step] of tabs[name+"-"+size].entries())steps.push([size+"   ·   "+(i+1),join(out,step.file)]);
    sheet("tab-"+name,steps,name==="knowhow"?"1x":steps.length>30?"4x":"3x",name==="knowhow"?"1120x630+5+5":"480x145>+6+7");
  }
}

async function hudSummary(){
  const data=JSON.parse(await readFile(file,"utf8"));
  const old=JSON.parse(await readFile(join(xu07,"ui-check.json"),"utf8")).after.checks;
  const metrics={};
  for(const [id,m] of Object.entries(data.after.checks)){
    if(!m.boxes)continue;
    const width=+id.split("-").at(-2),px=readFrame(join(out,"after",id+".png"),width);
    const base=old["hud-"+id.split("-").slice(-2).join("-")].ux.lines;
    const blocks={},ratios=[];
    for(const {group,id:cls,box} of m.boxes){
      const [x,y,r,b]=box.map(Math.round), stats=blocks[group]??={pixels:0,sat:0,jade:0};
      const area=(r-x)*(b-y);
      stats.pixels+=area;stats.jade+=greenShare(px,box)*area;
      for(let j=y;j<b;j++) for(let i=x;i<r;i++){
        const rgb=px(i,j),hi=Math.max(...rgb),lo=Math.min(...rgb),sum=hi+lo;
        if(sum>127.5 && hi-lo>.5*Math.min(sum,510-sum)) stats.sat++;
      }
      if(!/ic-hud__|ic-shop-handle|ic-change-skill/.test(cls))continue;
      for(const line of m.lines){
        const [label,[l,t,R,B]]=line;
        if(l<x-1||t<y-1||R>r+1||B>b+1)continue;
        const ratio=contrastLine(px,line,width);
        const prior=base.find(row=>row.text===label)?.ratio;
        ratios.push({label,selector:"."+cls.split(" ").at(-1),ratio,prior});
      }
    }
    for(const stats of Object.values(blocks)){
      stats.saturation=stats.sat/stats.pixels;stats.green=stats.jade/stats.pixels;
    }
    metrics[id]={blocks,ratios};
  }
  await writeFile(join(out,"metrics.json"),JSON.stringify(metrics,null,2));
  const failures=Object.entries(metrics).filter(([id,m])=>data.after.checks[id].status!=="PASS" ||
    m.ratios.some(r=>r.ratio<Math.max(4.5,r.prior??0)) ||
    Object.values(m.blocks).some(b=>b.saturation>.1||b.green>.05));
  if(failures.length||Object.keys(metrics).length<28) throw Error("HUD: "+failures.map(([id])=>id).join(", "));
  if(!process.argv.includes("--sheets"))return;
  const montage=(args,columns,dest,size="1120x630")=>execFileSync(process.env.ART_MAGICK??"magick",
    ["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf","-pointsize","20","-fill","#f2ebdd","-background","#11161d",...args,
      "-tile",columns+"x","-geometry",size+"+6+6","-quality","93",join(out,"sheet-"+dest+".jpg")]);
  for(const name of ["hud","shop","hud-combat","hud-combat-minimal","hud-drawer","slot4-card","shop-notice"]){
    const pair=["hud","shop","hud-combat","hud-combat-minimal"].includes(name),tiles=[],tabs=[];
    for(const width of [1280,1920])for(const scale of [100,150]){
      const id=[name,width,scale].join("-"),m=data.after.checks[id];
      const label=name+"   "+width+"×"+width*9/16+"   "+scale+"%%";
      if(pair) tiles.push("-label","Trước    "+label,name.startsWith("hud-combat")?
        join(out,"before",id.replace("-minimal","")+".png"):join(xu07,"after",id+".png"));
      const stats=m.count+" khối    "+m.overlaps.length+" giao    Energy–Gold "+m.gap.toFixed(1)+" px";
      tiles.push("-label","Sau    "+label+"    "+stats,join(out,"after",id+".png"));
      m.tabs?.forEach((tab,index)=>tabs.push("-label",width+"   "+scale+"%%    Tab "+(index+1)+"    "+tab.label.replaceAll("\n"," "),
        join(out,"after",id+"-tab-"+(index+1)+".png")));
    }
    montage(tiles,pair?2:1,name);
    if(tabs.length)montage(tabs,2,"tab-"+name,"832x468");
  }
}

// OUT=hud-xu09 ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-visual-xn24.mjs --pixel --before --hold
async function auditScreen(id, selector){
  const m=run.checks[id]=await evaluate(`(${measureLayering})('${selector}').result`);
  if(selector === ".ic-app"){
    const hud=await evaluate(`(${hudBoxes})('${id.split("-").slice(0,-2).join("-")}')`);
    Object.assign(m,{overlaps:hud.overlaps,boxes:hud.boxes,drawerGap:hud.drawerGap,extra:hud.extra});
    if(hud.overlaps.length||hud.drawerGap!==null&&hud.drawerGap<8)m.status="FAIL";
  }
  console.log(id,m.counts);
  if(m.status==="FAIL")await shot(join(out,phase,id+".png"),{format:"png"});
}
async function captureHud(width,text) {
  const frames=async n=>{for(let i=0;i<n;i+=10) await evaluate("for(let i=0;i<"+Math.min(n-i,10)+";i++) __captureClock.step()")};
  if(text===150){
    await press("F1"); await click("#ic-tab-accessibility"); await click("[data-setting=textScale]");
    await click('[data-choice="150"]'); await press("Escape"); await wait("!__ic.state().paused");
  }
  if(xu10&&!auditOut)return captureShop(width,text,frames);
  async function take(name){
    const id=[name,width,text].join("-");
    await sleep(300);
    if(auditOut)return auditScreen(id,".ic-app");
    await shot(join(out,phase,id+".png"),{format:"png"});
    if(phase==="before"){
      run.checks[id]={status:"PASS",state:await evaluate("__ic.state().phase")};
      return;
    }
    const m=run.checks[id]=await evaluate(`(${hudBoxes})('${name}')`);
    const audit=await evaluate(`(${inspect})('.ic-app',true,true)`);
    m.lines=audit.boxes;
    m.clipped=audit.clipped;
    m.scrollCuts=audit.scrollCuts;
    if(m.clipped.length||m.scrollCuts.length)m.status="FAIL";
    console.log(id,m.status,m.overlaps,m.center,m.cuts.slice(0,4),m.gap,m.ratio);
    if(phase==="after" && ["hud","slot4-card"].includes(name) && (width===1280?text===150:text===100)){
      m.tabs=[];
      for(let k=0;k<14;k++){
        await press("Tab"); await frames(1); await sleep(60);
        const a=await evaluate(`(()=>{const a=document.activeElement;return {label:a.ariaLabel||a.innerText?.slice(0,45),cls:a.className,focus:a.matches(':focus-visible,.is-focus'),box:a.getBoundingClientRect().toJSON()}})()`);
        if(!a.focus || !a.box.width) continue;
        if(m.tabs.some(b=>b.label===a.label)) break;
        m.tabs.push(a);
        await shot(join(out,phase,id+"-tab-"+m.tabs.length+".png"),{format:"png"});
      }
      await evaluate("document.activeElement.blur()");
    }
  }
  if(phase==="after"){
    await frames(18); await take("hud");
    await click(".ic-shop-handle"); await frames(16); await take("hud-drawer");
    await press("Backquote"); await frames(16); await take("shop");
    await evaluate("__ic.send({type:'continue'})"); await frames(4); await take("shop-notice");
    await press("Escape"); await frames(3);
    await click(".ic-change-skill"); await frames(16); await take("slot4-card");
    await press("Escape"); await frames(3);
  }
  await evaluate("__ic.send({type:'start'})");
  await frames(295);
  await wait("__ic.state().phase==='wave' && __ic.state().live>0");
  await frames(180);
  await take("hud-combat");
  if(phase==="after"){
    const pulse=await evaluate(`(()=>{
      document.documentElement.dataset.motion=${text===100?"'full'":"'reduce'"};
      const w=__ic.world(), entry=w.words.live[w.words.seats[0].slots[1]];
      entry.state='cooldown';entry.until=w.tick+100;
      __captureClock.step();
      const ring=document.querySelector('[data-slot="1"] .ic-bq__ring');
      const ringBox=ring.getBoundingClientRect().toJSON(),clip=getComputedStyle(ring.firstChild).clipPath;
      entry.state='ready';entry.until=w.tick;
      __captureClock.step();
      const el=document.querySelector('.ic-bq__ready');
      return {ringBox,clip,visible:el?.checkVisibility()&&!el.closest('[hidden]'),box:el?.getBoundingClientRect().toJSON(),duration:el?.getAnimations()[0]?.effect.getTiming().duration};
    })()`);
    await sleep(400);
    pulse.removed=await evaluate("!document.querySelector('.ic-bq__ready')");
    const full=run.checks["hud-combat-"+width+"-"+text];
    full.pulse=pulse;
    if(!auditOut&&(!pulse.visible||!pulse.box?.width||!pulse.box?.height||!pulse.removed||pulse.duration!==(text===100?320:120)))full.status="FAIL";
    await boot();
    await press("F1"); await click("#ic-tab-display"); await click("[data-setting=hud]");
    await click("[data-choice=minimal]"); await click("[data-setting=damageNumbers]");
    await wait("document.querySelector('[data-setting=damageNumbers]').getAttribute('aria-checked')==='false'");
    await press("Escape"); await wait("!__ic.state().paused");
    await evaluate("__ic.send({type:'start'})");
    await frames(295);
    await wait("__ic.state().phase==='wave' && __ic.state().live>0");
    await frames(180); await take("hud-combat-minimal");
  }
  if(!auditOut&&await evaluate("__ic.summonBoss()")){
    await frames(10); await take("hud-combat-boss");
  }
}

function measureShop(measureLayering, stress=false){
  const selector=".ic-shop:not([hidden])",panel=document.querySelector(selector);
  const {full,clip,lines:raw,result}=measureLayering(selector);
  const all=s=>[...panel.querySelectorAll(s)].filter(e=>getComputedStyle(e).visibility!=="hidden");
  const q=s=>all(s)[0],bounds=e=>e.getBoundingClientRect(),css=e=>getComputedStyle(e);
  const scroll=q(".ic-shop__scroll"),detail=q(".ic-shop__detail"),compact=panel.classList.contains("is-compact");
  const cuts=[],lines=[],strike=all(".ic-shop__price").some(e=>css(e).textDecorationLine.includes("line-through"));
  let longest=0;
  const counts=new Map();
  for(const {e,r,text,fade} of raw){
    if(fade)continue;
    counts.set(e,(counts.get(e)||0)+1);
    let opacity=1;
    for(let a=e;a&&a!==panel;a=a.parentElement)opacity*=+css(a).opacity;
    lines.push([text,[r.left,r.top,r.right,r.bottom],css(e).fontSize,css(e).color,e.matches(".is-poor .ic-shop__price")?".is-poor .ic-shop__price":"."+(e.className||e.parentElement.className||e.tagName),false,opacity]);
  }
  for(const [e,n] of counts){
    const name=e.matches(".ic-shop__name");
    if(name)longest=Math.max(longest,n);
    if(e.clientWidth&&e.scrollWidth>e.clientWidth||n>2&&!(stress&&name)&&e.matches(".ic-shop__name,.ic-shop__label,.ic-shop__price,.ic-shop__need"))cuts.push([e.innerText,n]);
  }
  const anchor=detail.previousElementSibling,extension=full(detail)&&(compact?full(anchor):detail.parentElement===panel&&css(detail).position!=="sticky");
  const height=scroll.clientHeight-parseFloat(css(scroll).paddingTop)-parseFloat(css(scroll).paddingBottom);
  const items=all("[data-item]"),row=Math.max(...items.map(e=>bounds(e).height)),gap=parseFloat(css(items[0].parentElement).rowGap);
  const legend=q(".ic-shop__legend"),legendRows=new Set(all(".ic-shop__legend span").map(e=>e.offsetTop)).size;
  const targets=all("[data-target]").length,groups=all("[data-empty-group]").length;
  const empty=all("[data-target],[data-empty-group]").filter(e=>clip(e,bounds(e))).length;
  const slotsFull=all("[data-row],[data-empty-group],[data-target]").filter(full).length;
  const section=full(q(".ic-shop__section")),goodsFull=items.filter(full).length;
  const edges=[".ic-shop__head",".ic-shop__tabs",".ic-shop__legend",".ic-shop__msg:not(:empty)",".is-cursor","[aria-pressed=true]",":focus"].flatMap(s=>all(s).map(full));
  const bottom=bounds(panel).bottom-parseFloat(css(panel).paddingBottom)-parseFloat(css(panel).borderBottomWidth)-bounds(legend).bottom;
  const placing=!targets||full(q("[data-item][aria-pressed=true]"))&&all("[data-target]").some(full);
  const slotScroll=q(".ic-shop__slots");
  const iv=compact&&slotScroll&&!slotsFull&&scroll.contains(detail)&&extension&&
    height<bounds(anchor).height+gap+bounds(detail).height+bounds(slotScroll.firstElementChild.firstElementChild).height;
  const expected=scroll.contains(detail)?Math.min(items.length,2):1;
  const iii=compact&&goodsFull<expected;
  const activeSlot = slotScroll?.querySelector(".is-cursor,:focus,[aria-pressed=true]");
  const scrollEdges=[scroll,slotScroll].filter(Boolean).map(box=>{
    const initial=box.scrollTop;
    const ok=[0,box.scrollHeight].every(top=>{
      box.scrollTop=top;
      return [q(".ic-shop__head"),q(".ic-shop__tabs"),legend].every(full)&&(compact||full(detail));
    });
    box.scrollTop=initial;
    return ok;
  });
  const reasons=[];
  if(!scrollEdges.every(Boolean)||activeSlot&&!full(activeSlot))reasons.push("scroll");
  if(compact&&scroll.contains(detail)&&!goodsFull)reasons.push("anchor");
  if(!section)reasons.push("Your slots");
  if(!slotsFull&&!iv)reasons.push("slot");
  if(!placing)reasons.push("placing");
  if(!compact&&height+1<2*row+gap)reasons.push("goods");
  if(!extension||!edges.every(Boolean)||Math.abs(bottom)>1)reasons.push("edges");
  const tabsOK = all('[role=tab]').length===3&&all('[role=tab][aria-selected=true]').length===1;
  const groupsOK=all("[data-empty-group]").every(e=>e.getAttribute("role")==="note"&&e.tabIndex<0);
  const pricesOK=all(".is-poor").every(e=>css(e.querySelector(".ic-shop__price")).opacity==="0.5"&&e.querySelector('img[src*="state-lock"]'));
  const hitSizeOK=all("button").every(e=>bounds(e).height>=44&&bounds(e).width>=44);
  return {...result,scrollEdges,tabsOK,groupsOK,pricesOK,hitSizeOK,reasons,section,slotsFull,goodsFull,iii,iv:!!iv,bottom,placing,lines,shopCuts:cuts,longest,strike,empty,targets,groups,compact,edges,extension,height,row,legendRows,
    focus:document.activeElement.outerHTML.slice(0,100),card:detail.innerText,cardHeight:detail.offsetHeight,anchorHeight:anchor?.offsetHeight,
    cardOverflow:detail.scrollHeight-detail.clientHeight,loaded:all("img").every(i=>i.naturalWidth>0)};
}
async function captureShop(width,text,frames) {
  const step=async()=>{await frames(6);await sleep(100)};
  const hit=async key=>{await press(key);await step()};
  const choose=async sel=>{await click(".ic-shop:not([hidden]) "+sel);await step()};
  const take=async name=>{
    const id=[name,width,text].join("-");
    await step();
    if(xu10b&&phase==="before"&&!["shop","shop-poor","shop-placing","shop-pills"].includes(name))return;
    const hud=await evaluate(`(${hudBoxes})('${name}')`);
    const m=run.checks[id]={...hud,...await evaluate(`(${measureShop})(${measureLayering})`)};
    if(hud.status!=="PASS" || !m.tabsOK||!m.groupsOK||!m.pricesOK||!m.hitSizeOK)m.status="FAIL";
    if(m.shopCuts.length||m.strike||m.groups>2||m.targets!==(name==="shop-placing"?2:0)||!m.edges.every(Boolean)||!m.extension||m.reasons.length||m.overlaps.length||m.cuts.length||m.legendRows>2||m.cardOverflow>1||!m.loaded)m.status="FAIL";
    await shot(join(out,phase,id+".png"),{format:"png"});
    console.log(id,m.status,m.compact,m.height,m.row,m.extension,m.cardHeight,m.legendRows,m.cuts,m.shopCuts,m.card.split("\n")[0]);
    if(phase==="before")return;
    if(xu10b||name==="shop"&&width===1280&&text===150){
      await evaluate(`document.querySelectorAll(".ic-shop:not([hidden]) .ic-shop__name").forEach(e=>{e.dataset.original=e.textContent;e.textContent+=e.textContent.length<=11?" Jade":e.textContent.length<=14?" Ember":" Spirit"})`);
      await sleep(70);
      m.stress=await evaluate(`(${measureShop})(${measureLayering},true)`);
      if(m.stress.cardOverflow>1||m.stress.shopCuts.length||m.stress.status==="FAIL"||m.stress.reasons.length)m.status="FAIL";
      await evaluate(`document.querySelectorAll(".ic-shop:not([hidden]) .ic-shop__name").forEach(e=>e.textContent=e.dataset.original)`);
    }
    if(["shop","shop-placing"].includes(name)&&(width===1280?text===150:text===100)){
      m.tabs=[];
      const count=await evaluate('document.querySelectorAll(".ic-shopmode button:enabled").length');
      for(let i=0;i<count;i++){
        await hit("Tab");
        const tab=await evaluate(`(()=>{const e=document.activeElement;return {label:e.ariaLabel||e.innerText,focus:e.matches(".is-focus,:focus-visible"),row:e.dataset.row,item:e.dataset.item}})()`);
        m.tabs.push(tab);
        if(!tab.focus)m.status="FAIL";
        await shot(join(out,phase,id+"-tab-"+(i+1)+".png"),{format:"png"});
      }
    }
  };
  await frames(18);
  await hit("Backquote");await take("shop");
  if(xu10b&&phase==="after"){
    const heights=[];
    for(let i=0;i<6;i++){
      heights.push(await evaluate(`(()=>{const p=document.querySelector(".ic-shopmode");return [p.querySelector(".ic-shop__detail").offsetHeight,p.classList.contains("is-compact"),p.querySelector(".ic-shop__detail .ic-shop__name").innerText,p.querySelector(":focus .ic-shop__need")?.innerText,p.querySelector(".ic-shop__detail .ic-shop__quote").innerText]})()`));
      await hit("ArrowRight");
    }
    const shop=run.checks["shop-"+width+"-"+text];
    shop.heights = heights;
    for(const missing of [50,100]){
      const need="Need "+missing+" more";
      if(!heights.some(h=>h[3]===need&&h[4]===need+" Gold"))shop.status="FAIL";
    }
    const normal=heights.filter(([,compact])=>!compact).map(([height])=>height);
    if(Math.max(...normal)-Math.min(...normal)>1||new Set(heights.map(h=>h[2])).size!==6)shop.status="FAIL";
  }
  await choose("[data-category=mechanisms]");
  await hit("ArrowRight");await take("shop-poor");
  await hit("ArrowLeft");await hit("Enter");await take("shop-placing");
  await choose("[data-target]");await choose("[data-category=pills]");
  await hit("ArrowDown");await take("shop-built");
  await hit("Minus");await hit("Minus");
  await choose("[data-category=pills]");await take("shop-pills");
  if(phase==="before")return;
  await hit("ArrowRight");await take("shop-talismans");
  await hit("Escape");await click(".ic-shop-handle");await take("drawer");
  await choose("[data-item=kiem-thung]");await choose("[data-target]");await choose("[data-row]");await take("drawer-built");
}

async function shopSummary(){
  const data=JSON.parse(await readFile(file,"utf8"));
  const {checks}=data.after;
  const prior=xu10b?JSON.parse(await readFile(join(out,"../shop-xu10/metrics.json"),"utf8")):
    JSON.parse(await readFile(join(xu07,"metrics.json"),"utf8")).panels;
  const metrics={};
  const panels=new Map();
  for(const [id,m] of Object.entries(checks)){
    const [w,t]=id.split("-").slice(-2),width=+w, name=id.slice(0,-(w.length+t.length+2));
    const path=join(out,"after",id+".png"),px=readFrame(path,width);
    const box=m.boxes.find(b=>b.group==="D").box;
    const [x,y,r,b]=box.map(Math.round);
    let saturated=0;
    for(let j=y;j<b;j++)for(let i=x;i<r;i++){
      const rgb=px(i,j),hi=Math.max(...rgb),lo=Math.min(...rgb),sum=hi+lo;
      if(sum>127.5&&hi-lo>.5*Math.min(sum,510-sum))saturated++;
    }
    const old=prior[xu10b?id:"shop-"+w+"-"+t].ratios;
    const ratios=m.lines.map(line=>{
      const [label,,,,raw]=line;
      const selector=raw===".KBD"?".ic-shop__legend kbd":raw===".ic-btn ic-shop__act"?".ic-shop__act":
        raw===".ic-shop__label"&&["Mechanisms","Pills","Talismans"].includes(label)?'[role="tab"] .ic-shop__label':
        raw===".ic-shop__label"&&label.startsWith("+")?"[data-empty-group] .ic-shop__label":raw;
      const value=contrastLine(px,line,width);
      const ref=xu10b?old.find(o=>o.label===label&&o.selector===selector):old.find(o=>o.label===label||selector===".ic-shop__name"&&o.label.startsWith(label)||
        selector===".ic-shop__price"&&o.label.match(/\d+$/)?.[0]===label||label.startsWith("Slot ")&&o.label.startsWith(label.split(" ·")[0]+" ·"));
      return {selector,label,value,prior:!xu10b&&selector.startsWith(".is-poor")?undefined:ref?.value};
    });
    const saturation=saturated/((r-x)*(b-y)),green=greenShare(px,box);
    metrics[id]={saturation,green,ratios};
    const poor=name==="shop-poor"&&(!ratios.some(r=>r.label==="Need 100 more")||!ratios.some(r=>r.label==="Need 100 more Gold"));
    if(m.status!=="PASS"||poor||xu10b&&ratios.some(r=>r.value<4.5&&r.prior-r.value>.5)||m.tabs?.some(t=>!t.focus)||saturation>.1||green>.05||ratios.some(r=>r.value<(r.selector.startsWith(".is-poor")?3:4.5))){
      console.log(id,saturation,green,ratios.filter(r=>r.value<4.5));
      process.exitCode=1;
    }
    if(!panels.has(name))panels.set(name,{tiles:[],tabs:[]});
    const {tiles,tabs}=panels.get(name);
    const label=w+" × "+width*9/16+"   "+t+"%%";
    if(xu10b){
      function tile(version,measurement,image){
        const {compact,counts,empty,strike}=measurement;
        const caption=version+"  "+label+"  "+(compact?"gọn":"thường")+"\n"+
          "Chồng "+counts.overlap+"   Phủ "+counts.covered+"   Cắt "+counts.cut+
          "   Trống "+empty+"   Gạch "+(strike?"có":"không");
        tiles.push("(","-label",caption,image,"-gravity","East","-crop",Math.round(width*.31)+"x"+width*9/16+"+0+0","+repage",")");
      }
      if(data.before?.checks[id])tile("xu10",data.before.checks[id],join(out,"../shop-xu10/after",id+".png"));
      tile("xu10b",m,path);
      continue;
    }
    if(name==="shop")tiles.push("-label","xu07   "+label,join(xu07,"after",id+".png"));
    if(["drawer","shop"].includes(name))tiles.push("-label","xu09   "+label,join(out,"../hud-xu09/after",id.replace("drawer","hud-drawer")+".png"));
    tiles.push("-label","xu10   "+label+"   "+m.empty+" ô trống   "+(m.cuts.length+m.shopCuts.length)+" chữ cắt   Gạch giá "+(m.strike?"có":"không"),path);
    m.tabs?.forEach((tab,i)=>tabs.push("-label",label+"   Tab "+(i+1)+"   "+tab.label.replaceAll("\n"," "),join(out,"after",id+"-tab-"+(i+1)+".png")));
  }
  await writeFile(join(out,"metrics.json"),JSON.stringify(metrics,null,2));
  if(Object.keys(metrics).length!==32)throw Error("Thiếu màn Shop");
  if(!process.argv.includes("--sheets"))return;
  const montage=(tiles,n,name)=>execFileSync(process.env.ART_MAGICK??"magick",
    ["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf","-pointsize","20","-fill","#f2ebdd","-background","#11161d",...tiles,
      "-tile",n+"x","-geometry","1120x630+6+6","-quality","93",join(out,"sheet-"+name+".jpg")]);
  for(const [name,{tiles,tabs}] of panels){
    if(xu10b){
      execFileSync(process.env.ART_MAGICK??"magick",["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf",
        "-pointsize","15","-fill","#f2ebdd","-background","#11161d",...tiles,"-gravity","Center","-tile",data.before?.checks[name+"-1280-100"]?"2x":"1x",
        "-geometry","398x720+6+6","-quality","94",join(out,"sheet-"+name+".jpg")]);
    }else montage(tiles,name==="shop"?3:name==="drawer"?2:1,name);
    if(tabs.length)montage(tabs,2,"tab-"+name);
  }
}

// Native document timeline throughout this pass. Observe before the game opens the panel.
function observeResults(win,probe){
  const root=document.querySelector(".ic-results");
  const w=__ic.world();
  w.economy.wallets[0].linhSa=12345;
  if(win){w.phase="boss";w.waves.index=w.waves.total;w.waves.bossStarted=true;}
  else w.formation.heart=0;
  window.trace11={frames:[]};
  return new Promise(resolve=>{
    const observer=new MutationObserver(()=>{
      if(!root.dataset.revealing)return;
      observer.disconnect();
      const start=+root.dataset.revealStart;
      const cards=[...root.querySelectorAll(".ic-results__line,.ic-results__book,.ic-results__hint")];
      const stamp=()=>performance.now()-start;
      const grade=root.querySelector(".ic-results__stars:not([hidden])")||root.querySelector("h2");
      const values=()=>[...root.querySelectorAll(".ic-results__line b")].map(b=>b.innerText);
      const focus=document.activeElement;
      window.since11=stamp;
      if(probe){
        trace11.offsets=cards.map(c=>c.getAnimations()[0]?.startTime-start);
        let prev=start;
        function read(time){
          trace11.frames.push({now:performance.now(),t:time-start,dt:time-prev,color:getComputedStyle(grade).color,
            opacity:cards.map(c=>+getComputedStyle(c).opacity)});
          prev=time;
          if(root.dataset.revealing)requestAnimationFrame(read);
          else trace11.end=time-start;
        }
        requestAnimationFrame(read);
      }
      window.onResultKey=e=>{
        window.onResultKey=null;
        const at=stamp(),during=!!root.dataset.revealing;
        requestAnimationFrame(()=>{
          trace11.key={at,during,frames:1,prevented:e.defaultPrevented,values:values(),focus:focus===document.activeElement,
            open:root.isConnected&&!root.hidden&&__ic.state().panel==="results",
            final:!root.dataset.revealing&&[root,...cards].every(c=>getComputedStyle(c).opacity==="1"),
            animations:root.getAnimations({subtree:true}).filter(a=>a.constructor===Animation).length};
        });
      };
      resolve(stamp());
    });
    observer.observe(root,{attributes:true,attributeFilter:["data-reveal-start"]});
  });
}
async function captureResults(width,text){
  const suffix="-"+width+"-"+text;
  const detailed=width===1280?text===150:text===100;
  const image=(name)=>shot(join(out,phase,name+".png"),{format:"png"});
  const checkMotion=async mode=>{
    const value=await evaluate("document.documentElement.dataset.motion");
    if(value!==mode)throw Error("Motion "+value+" expected "+mode);
    return value;
  };
  const motion=await checkMotion("full");
  if(text===150){
    await press("F1");await wait("document.querySelector('#ic-tab-accessibility')");
    await click("#ic-tab-accessibility");await click("[data-setting=textScale]");
    await click('[data-choice="150"]');await press("Escape");await wait("!__ic.state().paused");
  }
  const open=(win,probe=false)=>evaluate("("+observeResults+")("+win+","+probe+")",15000);
  const until=ms=>evaluate("new Promise(r=>setTimeout(()=>r(since11()),Math.max(0,"+ms+"-since11())))");
  const done=()=>wait("document.querySelector('.ic-results:not([hidden]):not([data-revealing])')");
  async function take(name){
    const id=name+suffix,slot=name==="slot4-card",selector=slot?".ic-slot4-choice":".ic-results";
    if(!slot)await done();
    await sleep(220);
    const m=run.checks[id]=await evaluate(`(()=>{
      const measure=${measureLayering},selector='${selector}',panel=document.querySelector(selector);
      const {full,result}=measure(selector), geo=(${themeBounds})(selector);
      const visible=[...panel.querySelectorAll("button,.ic-results__title,.ic-results__stars:not([hidden]),legend")].every(full);
      const lines=(${inspect})(selector,true,true).boxes;
      const scroll=panel.querySelector(".ic-results__body");
      const body=scroll&&[scroll.className,scroll.clientHeight,scroll.scrollHeight,scroll.getBoundingClientRect().toJSON(),getComputedStyle(scroll).paddingBottom];
      const scale=document.documentElement.style.getPropertyValue("--ic-text-scale");
      const hud=${slot}?(${hudBoxes})("slot4-card"):null;
      const trigger=${slot}?measure(".ic-change-skill").result:null;
      return {...result,...geo,selector,lines,body,visible,scale,hud,trigger,inside:full(panel),motion:document.documentElement.dataset.motion,
        values:[...panel.querySelectorAll(".ic-results__line b")].map(b=>b.innerText)};
    })()`);
    await image(id);
    if(!slot){
      m.buttons=await evaluate(`(${geometry})(".ic-results__foot button")`);
      await evaluate(`(()=>{const s=document.createElement("style");s.id="xu11hide";s.textContent=".ic-results__foot button{-webkit-text-fill-color:transparent!important;text-shadow:none!important}";document.head.append(s)})()`);
      const px=await pixels();
      for(const b of m.buttons)sample(b,px);
      await evaluate("document.getElementById('xu11hide').remove()");
    }
    if(!m.visible||!m.inside||m.primary!==Number(!slot)||m.hud?.status==="FAIL"||m.trigger?.status==="FAIL"||
       m.motion!==motion||Number(m.scale)*100!==text)m.status="FAIL";
    console.log(id,m.status,m.counts,m.visible,m.hud?.overlaps,m.scale);
    if(detailed&&["slot4-card","win","loss-lower"].includes(name)){
      m.tabs=[];
      if(slot)await evaluate("document.querySelector('.ic-change-skill').focus()");
      for(let i=0;i<(slot?4:m.buttons.length);i++){
        if(i)await press("Tab");
        await sleep(145);
        const tab=await evaluate(`(()=>{const a=document.activeElement;return {label:a.ariaLabel||a.innerText,focus:a.matches(":focus-visible,.is-focus")&&(${measureLayering})('${selector}').full(a)}})()`);
        m.tabs.push(tab);
        await image(id+"-tab-"+i);
      }
    }
    await save();
    return m;
  }
  await wait("document.querySelector('.ic-change-skill:not([hidden])')");
  await click(".ic-change-skill");await press("ArrowRight");
  await take("slot4-card");await press("Escape");
  await open(true,detailed);
  const times=[];
  if(detailed)for(const t of [50,300,450,700]){
    times.push(await until(t));await shot(join(out,phase,"timeline"+suffix+"-"+t+".jpg"),{quality:90});
  }
  await done();
  if(detailed){
    times.push(await evaluate("since11()"));await shot(join(out,phase,"timeline"+suffix+"-end.jpg"),{quality:90});
    const trace=await evaluate("trace11");
    trace.times=times;
    trace.first=trace.offsets.map((offset,i)=>{
      const {t,dt}=trace.frames.find(f=>f.opacity[i]>0)??{};
      const plan=400+80*i;
      return {plan,t,dt,offset,ok:offset===0&&t>=plan-1&&t-plan<=dt+1e-6};
    });
    (run.timeline??={})[suffix]=trace;
  }
  await take("win");
  for(const name of ["loss","loss-lower"]){
    await again();await open(false);await take(name);
  }
  await again();await press("Escape");await wait("__ic.state().menu");
  await evaluate(`(()=>{const b=[...document.querySelectorAll(".ic-menu__item")].find(b=>b.innerText.includes("Quit to Home"));b.click();b.click()})()`);
  await take("retreat");
  if(width!==1280||text!==100)return;
  const win=run.checks["win"+suffix];
  run.skipConfig={width,text};
  run.skip=[];
  for(const mode of ["full","reduce"]){
    if(mode==="reduce")await boot(mode);
    const reduced=mode==="reduce";
    for(const target of reduced?[40,90,200]:[150,600,2100]){
      const post=target>= (reduced?120:2000);
      for(const code of post?["Escape"]:["KeyA","Enter","Escape","Digit1","Space","Tab","F2"]){
        if(mode==="full"||target!==40||code!=="KeyA"){
          await click(".ic-results__foot button");
          await wait("__ic.ready && !__ic.state().finished && !__ic.state().paused");
        }
        // Let the new match finish loading and compiling before driving a short reveal.
        await sleep(1400);
        await checkMotion(mode);
        await open(true);
        await until(target);
        const key=({KeyA:"a",Digit1:"1",Space:" "})[code]??code;
        await send("Input.dispatchKeyEvent",{type:"keyDown",code,key});
        await send("Input.dispatchKeyEvent",{type:"keyUp",code,key});
        await wait("trace11.key");
        const result=await evaluate("trace11.key");
        if(post)await wait("__ic.state().paceCard || __ic.state().menu");
        const ok=post?!result.during:result.during&&result.prevented===(code!=="F2")&&result.focus&&result.open&&result.final&&
          !result.animations&&JSON.stringify(result.values)===JSON.stringify(win.values);
        run.skip.push({mode,target,code,post,ok,...result});
        console.log(mode,target,code,result.at.toFixed(1),ok);
        await save();
      }
    }
  }
}

// Recover the name box before the middle dot in the original single text node.
// The separator is the isolated short ink run between two spaces before the digits.
function slotBaseline(line,px,width){
  const [label,[l,t,r,b]]=line;
  let ink="";
  for(let x=Math.round(l);x<r;x++){
    let painted=false;
    for(let y=Math.round(t);y<b;y++)if(px(x,y)[0]>110)painted=true;
    ink+=painted?"#":" ";
  }
  const dot=[...ink.matchAll(/#{5,} {4,}#{1,4} {4,}(?=#)/g)].at(-1);
  if(!dot)throw Error("Missing separator: "+label);
  const box=[l,t,Math.round(l)+dot.index+dot[0].indexOf(" "),b];
  return {label:label.split(" · ")[0],box,color:line[3],value:contrastLine(px,[label,box,...line.slice(2)],width)};
}

async function resultsSummary(){
  const json=async path=>JSON.parse(await readFile(join(out,path),"utf8"));
  const old=await json("../hud-xu09/ui-check.json"),hud=await json("../hud-xu09/metrics.json");
  const ref=(await json("../hierarchy-focus-xu07/metrics.json")).panels;
  const {checks,timeline,skip,exceptions,networkErrors}=(await json("ui-check.json")).after;
  const panels={},baseline={},issues=[],sheets={},timelineCells=[];
  const add=(name,label,path)=> (sheets[name]??=[]).push(["-label",label,path]);
  function sheet(name,cells,n){
    execFileSync(process.env.ART_MAGICK??"magick",["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf","-pointsize","18","-background","black","-fill","white",...cells.flat(),"-tile",n+"x","-geometry","960x540+3+6","-quality","94",join(out,"sheet-"+name+".jpg")]);
  }
  for(const [id,m] of Object.entries(checks)){
    if(!m.lines){issues.push(id);continue;}
    const [w,t]=id.split("-").slice(-2),width=+w,suffix="-"+w+"-"+t,name=id.slice(0,-suffix.length);
    const slot=name==="slot4-card",prior=(name==="win"?"win":"loss")+suffix;
    const px=readFrame(join(out,"after",id+".png"),width);
    if(slot){
      const before=readFrame(join(out,"../hud-xu09/after",id+".png"),width);
      baseline[id]=old.after.checks[id].lines.filter(l=>/ · \d+ s$/.test(l[0])).map(l=>slotBaseline(l,before,width));
      if(baseline[id].length!==3)throw Error(id);
    }
    const lines=m.lines.filter(b=>!b[7]).map(b=>{
      const label=b[0],value=contrastLine(px,b,width);
      const before=baseline[id]?.find(r=>r.label===label)?.value;
      const selector=slot?(label==="Slot 4"?"legend":before?"strong":label.startsWith("Cooldown")?"small":"kbd"):
        b[4]? "."+b[4].split(" ")[0]:["Battle","Learning"].includes(label)?"h3":".ic-results__line";
      if(!(value>=Math.max(4.5,before??0)))issues.push([id,label,value,before]);
      return {selector,label,value,before};
    });
    const ratios=(m.buttons??[]).map(b=>{
      const before=ref[prior].ratios.find(v=>v.label===b.label.replace("Retry","Play again"))?.value;
      if(!(b.contrast>=before))issues.push([id,b.label,b.contrast,before]);
      return {label:b.label,value:b.contrast,before};
    });
    const [x,y,r,b]=m.panel.map(Math.round);
    let sat=0;
    for(let j=y;j<b;j++)for(let i=x;i<r;i++){
      const rgb=px(i,j),hi=Math.max(...rgb),lo=Math.min(...rgb),sum=hi+lo;
      if(sum>127.5 && hi-lo>.5*Math.min(sum,510-sum))sat++;
    }
    const green=greenShare(px,m.panel),saturation=sat/((r-x)*(b-y));
    const textMin=Math.min(...lines.map(l=>l.value)),before=slot?null:ref[prior].textMin;
    const priorGreen=slot?hud[id].blocks.D.green:null;
    const {selector,primary,counts,visible}=m;
    panels[id]={selector,primary,counts,visible,green,priorGreen,saturation,ratios,lines,textMin,before};
    if(m.status!=="PASS"||m.tabs?.some(v=>!v.focus)||green>.05||saturation>.1||(slot?green>=priorGreen:textMin<before))issues.push(id);
    const label=w+" × "+width*9/16+"   "+t+"%   ";
    const stats=label+"Chồng "+counts.overlap+"   Phủ "+counts.covered+"   Cắt "+counts.cut+"   Primary "+primary;
    if(slot||name==="win"||name==="loss-lower"){
      const prev=slot?"hud-xu09":"hierarchy-focus-xu07";
      add(name,(slot?"xu09":"xu07")+"   "+label+"Chồng / phủ / cắt chưa đo xu10b   Primary "+(slot?0:1),join(out,"..",prev,"after",(slot?id:prior)+".png"));
    }
    add(name,"xu11   "+stats,join(out,"after",id+".png"));
    m.tabs?.forEach((v,i)=>add("tab-"+name,stats+"   "+i+"   "+v.label,join(out,"after",id+"-tab-"+i+".png")));
    if(name==="win"&&timeline?.[suffix]){
      const tr=timeline[suffix];
      if(tr.first.length!==14||tr.first.some(f=>!f.ok)||tr.end>2000||tr.frames.some(f=>f.color!==tr.frames[0].color||f.t<400&&f.opacity.some(Boolean)))issues.push("timeline"+suffix);
      tr.times.forEach((time,i)=>timelineCells.push(["-label",stats+"   "+Math.round(time)+" ms",join(out,"after","timeline"+suffix+"-"+[50,300,450,700,"end"][i]+".jpg")]));
    }
  }
  if(Object.keys(panels).length!==20||Object.keys(timeline??{}).length!==2||skip?.length!==30||skip.some(k=>!k.ok)||exceptions.length||networkErrors.length)issues.push("coverage");
  await writeFile(join(out,"baseline-xu09-slot4.json"),JSON.stringify(baseline,null,2)+"\n");
  await writeFile(join(out,"metrics.json"),JSON.stringify({panels,issues},null,2)+"\n");
  console.log(issues);
  if(issues.length)process.exitCode=1;
  if(!process.argv.includes("--sheets"))return;
  for(const [name,cells] of Object.entries(sheets))sheet(name,cells,["loss","retreat"].includes(name)?1:2);
  sheet("timeline",[0,1,2,3,4].flatMap(i=>[timelineCells[i],timelineCells[i+5]]),2);
}

// xu13. Each screen uses the live presenter. Keep absent selectors in the
// evidence even when the current build uses a different control.
function tokenScreens() {
  const settings=".kit-qs__dialog[data-panel=settings] .kit-qs__panel";
  const book=[".ic-results",".ic-book",".ic-book__word",".ic-book__ipa"];
  const trial=["[data-role=realm]","[data-role=accuracy][data-tone]","[data-role=slips]"];
  const grade=["[data-role=cutin]","[data-role=grade-badge]"];
  return {
    pause:[".ic-menu"],difficulty:[settings,"[data-setting=preset]"],keys:[settings,"#ic-tab-controls"],
    settings:[settings,"#ic-tab-typing"],shop:[".ic-shopmode"],hud:[".ic-app",".ic-hud"],
    win:[".ic-results",".ic-book__empty"],loss:[".ic-results",".ic-book__empty"],tinh:[".tt-app",".tt-main"],
    "review-listen":[".ic-lpanel",".ic-lpanel__listen"],
    "review-wrong":[".ic-lpanel",".ic-lpanel__result.is-wrong",".ic-lpanel__answer .x"],
    "review-question":[".ic-lpanel",".ic-lpanel__choice",".ic-lpanel__key",".ic-lpanel__choice kbd",".ic-lpanel__keys kbd"],
    cards:[".ic-run-cards",".ic-run-cards__word",".ic-run-cards__gloss",".ic-run-cards__rarity",".ic-run-cards kbd"],
    "cards-error":[".ic-run-cards",".ic-run-cards__error"],
    "hud-hint":[".ic-app",".ic-still-mind-badge span",".ic-learn__badge",".ic-learn__speak"],
    ime:[".ic-ime"],
    "realm-trial-paper":trial,"realm-trial-question":[...trial,"[data-role=choice][data-selected=true]","[data-metric=correct][data-tone]"],
    "realm-cutin":[...grade,"[data-role=cutin-art]"],"realm-finish":[...grade,"[data-presentation=finish] [data-role=finish-label]"],
    "realm-backlash":[...grade,"[data-role=backlash-rim]"],
    "results-book-win":book,"results-book-loss":book
  };
}

function inspectTokens(layering,selectors) {
  const {clip,lines,result}=layering(selectors[0]);
  const probes=selectors.map(selector=>{
    const el=[...document.querySelectorAll(selector)].find(e=>{
      const r=e.getBoundingClientRect();
      return r.width && r.height && clip(e,r);
    });
    return {selector,visible:!!el,tone:el?.dataset.tone,colour:el&&getComputedStyle(el).color,text:el?.innerText?.slice(0,50)};
  });
  const ink=lines.map(({e,r,text})=>{
    let opacity=1;
    for(let a=e;a;a=a.parentElement)opacity*=Number(getComputedStyle(a).opacity);
    const selector=e.dataset.role?'[data-role='+e.dataset.role+']':e.classList.length?'.'+[...e.classList].join('.'):e.localName;
    return [text,[r.left,r.top,r.right,Math.min(innerHeight,r.bottom)],false,getComputedStyle(e).color,selector,false,opacity];
  });
  const scale=selectors[0]===".tt-app"?parseFloat(getComputedStyle(document.documentElement).fontSize)/16:
    Number(getComputedStyle(document.documentElement).getPropertyValue("--ic-text-scale"));
  return {probes,ink,scale,layering:result,theme:document.documentElement.dataset.theme};
}

async function captureTokens({width,text},group="all",movie) {
  const dev="http://127.0.0.1:3029/";
  const frames=async n=>{
    for(let i=0;i<n;i+=30)await evaluate("for(let i=0;i<"+Math.min(30,n-i)+";i++)__captureClock.step()");
  };
  const type=async (word,delay=3)=>{
    for(const k of word){await press(k);await frames(delay)}
  };
  const ready=async condition=>{
    for(let i=0;i<5;i++){
      try{return await wait(condition)}
      catch(e){if(i===4||!String(e).includes("Timed out"))throw e}
    }
  };
  async function open(mode="") {
    const origin=mode==="realm"?dev:base;
    await send("Page.navigate",{url:"about:blank"});
    await send("Storage.clearDataForOrigin",{origin,storageTypes:"local_storage"});
    await send("Emulation.setDeviceMetricsOverride",{width,height:Math.floor(width*9/16),deviceScaleFactor:1,mobile:false});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    const query=mode==="realm"?"?mode=survival&skills=talisman&debug=1&seed=505":
      mode==="cards"?"?mode=survival&arena=open&debug=1&seed=505":
      mode==="hint"?"?mode=survival&skills=talisman&debug=1&seed=505":"index.html?mode=heart&debug=1&seed=505";
    await send("Page.navigate",{url:origin+query});
    await ready("window.__ic?.state().paceCard || window.__ic?.ready");
    if(await evaluate("__ic.state().paceCard"))await press("Enter");
    await ready("__ic.ready && !document.querySelector('.ic-boot')");
    await sleep(750);
    await press("Shift");
    await wait("!__ic.state().paused");
    if(text===150){
      await press("F1");await click("#ic-tab-accessibility");await click("[data-setting=textScale]");
      await click('[data-choice="150"]');await press("Escape");await wait("!__ic.state().paused");
    }
    await frames(15);
  }
  const tables=tokenScreens();
  async function take(name) {
    const id=[name,width,text].join("-");
    const png=join(out,phase,id+".png");
    if(name==="pause"){
      await evaluate("Promise.all([...document.querySelectorAll('.ic-menu img')].map(i=>i.decode())).then(()=>true)");
      await sleep(800);
    }
    await sleep(175);
    await evaluate("document.fonts.ready.then(()=>true)");
    const audit=measureLayering.toString().replaceAll(".slice(0,3)","");
    const m=await evaluate("("+inspectTokens+")("+audit+","+JSON.stringify(tables[name])+")");
    await shot(png,{format:"png"});
    const px=readFrame(png,width);
    m.ratios=m.ink.map(line=>contrastLine(px,line,width));
    m.missing=m.probes.filter(p=>!p.visible).map(p=>p.selector);
    if(name==="realm-backlash" && m.probes[1].colour!=="rgb(223, 118, 100)")m.missing.push("Backlash colour");
    m.status=m.missing.length||m.scale*100!==text||!m.ink.length?"FAIL":"PASS";
    run.checks[id]=m;
    console.log(id,m.status,m.missing,m.scale,m.layering.counts);
    await writeFile(join(out,phase+".json"),JSON.stringify(run,null,2));
    const duration={"review-listen":1,"review-wrong":.6,"review-question":1.5,cards:2,"cards-error":1,
      "realm-trial-paper":1.5,"realm-cutin":1.2,"realm-trial-question":1.5,"realm-finish":1,"realm-backlash":1,
      "results-book-loss":2.5}[name];
    if(movie&&duration)await movie.clip(name,duration);
  }
  async function result(win,name){
    await finish(win);
    if(await evaluate("document.querySelector('.ic-results').dataset.revealing"))await press("Enter");
    await frames(4);
    await wait("!document.querySelector('.ic-results').dataset.revealing");
    if(name.startsWith("results-book")){
      for(let i=0;i<12&&!await evaluate("document.activeElement.matches('.ic-book__word')");i++)await press("Tab");
      await frames(3);
    }
    await take(name);
    if(name.startsWith("results-book")){
      for(let i=0;i<12&&await evaluate("!!document.activeElement.closest('.ic-book')");i++)await press("Tab");
    }
    await press("Enter");
    await wait("!__ic.state().finished && !__ic.state().paused");
    await sleep(450);
  }
  // Same wave-end fixture as xu18, with the deck, seen words and commands
  // supplied by play. checkWaves emits the actual break and deals its offer.
  async function waveEnd(){
    await evaluate("{const w=__ic.world();w.phase='wave';Object.assign(w.waves,{index:1,startedAt:w.tick-1,groupsTotal:0,groupsSpawned:0})}");
    await frames(60);
  }
  // Record the same keyboard path and frame steps as the baseline.
  const record=async(name,seconds,play)=>{
    if(!movie)return play();
    await Promise.all([movie.clip(name,seconds),play()]);
  };
  const wants=name=>group==="all"||group===name;
  if(wants("old")||group==="pause"){
    await open();
    await press("Escape");await wait("__ic.state().menu");await take("pause");await press("Escape");
    if(group==="pause")return;
    await press("F1");await wait("__ic.state().panel==='settings'");
    for(const [tab,name] of [["general","difficulty"],["controls","keys"],["typing","settings"]]){
      await click("#ic-tab-"+tab);await frames(4);await take(name);
    }
    await press("Escape");await wait("!__ic.state().paused");
    await evaluate("__ic.action('shop')");await wait("__ic.state().shop");await frames(15);await take("shop");
    await press("Escape");await wait("!__ic.state().paused");
    await evaluate("__ic.send({type:'continue'})");await frames(18);await take("hud");
    await result(true,"win");await result(false,"loss");
  }
  if(wants("old")||group==="tinh"){
    await send("Page.navigate",{url:base+"tinh-tu.html"});
    await wait("document.readyState==='complete' && document.querySelector('.tt-main')?.innerText.length>10");
    await evaluate("document.documentElement.style.fontSize='"+text+"%';document.body.style.fontSize='1rem'");
    await frames(5);
    // The reduced-motion fade overrides the generic capture stylesheet.
    // Decode the actual nine-slices and wait for the last finite animation.
    await evaluate(`(async()=>{
      const urls=new Set();
      for(const el of document.querySelectorAll(".tt-app *"))for(const pseudo of [null,"::before","::after"]){
        const cs=getComputedStyle(el,pseudo);
        for(const src of [cs.borderImageSource,cs.backgroundImage])if(src.startsWith('url("'))urls.add(src.slice(5,-2));
      }
      await Promise.all([...urls].map(url=>{const img=new Image();img.src=url;return img.decode()}));
      await Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished));
    })()`);
    await wait("getComputedStyle(document.querySelector('.tt-main')).opacity==='1'");
    await sleep(600);await take("tinh");
  }
  if(wants("review")){
    await open();await press("Enter");await frames(15);
    const words=await evaluate("__ic.world().words.live.filter(w=>w.state==='ready').sort((a,b)=>Number(b.group==='new')-Number(a.group==='new')).slice(0,3).map(w=>w.text)");
    for(const word of words)await type(word);
    await waveEnd();
    await wait("__ic.state().panel==='review'");
    const questions=await evaluate("__ic.review()");
    await take("review-listen");
    await record("review-typing",.55,()=>type("z".repeat(questions[0].text.length)));
    await take("review-wrong");
    await wait("document.querySelector('.ic-lpanel__step').innerText.includes('2 / 3')");
    await type(questions[1].text);
    await wait("document.querySelector('.ic-lpanel__choice')");
    await take("review-question");await press("Digit"+(questions[2].answer+1));
    await wait("document.querySelector('.ic-lpanel__result.is-right')");
    await press("Escape");await wait("__ic.state().panel!=='review'");
    await result(true,"results-book-win");
  }
  if(wants("cards")){
    await open("cards");await press("Enter");await frames(15);await waveEnd();
    await wait("!!__ic.world().cardOffer");await frames(48);
    await wait("document.querySelectorAll('.ic-run-cards__word').length===3 && [...document.querySelectorAll('.ic-run-cards__card')].every(e=>parseFloat(e.style.getPropertyValue('--turn'))===0)");
    await take("cards");await type("z",2);await take("cards-error");
    const first=await evaluate("__ic.world().cardOffer.words[0].text");
    await record("cards-typing",.7,()=>type(first));
    await wait("!__ic.world().cardOffer && document.querySelector('.ic-run-cards').hidden");
  }
  if(wants("hint")){
    await open("hint");await press("Enter");await frames(15);
    const word=await evaluate("__ic.world().words.live.find(w=>w.slot===1).text");
    await press(word[0]);await frames(265);await press(word[1]);await frames(88);
    await take("hud-hint");
    for(const type of ["keyDown","keyUp"])await send("Input.dispatchKeyEvent",{type,key:"á",code:"KeyA",windowsVirtualKeyCode:229});
    await take("ime");await click(".ic-ime");await wait("!__ic.state().imeBanner");
  }
  let inRealm=false;
  for(const [kind,tier,name] of [["scripture","heaven","cutin"],["question","mortal","finish"],["truth","mortal","backlash"]]){
    if(!wants(name)&&group!=="realm")continue;
    if(!inRealm)await open("realm");
    else{
      for(const k of ["Escape","ArrowUp","ArrowUp","Enter","Enter"])await press(k);
      await wait("__ic.state().phase==='prep' && !__ic.state().paused");
      await frames(15);
    }
    inRealm=true;
    await press("Enter");await frames(200);
    await wait("__ic.state().banQuyetLive && !__ic.state().paused");
    const trigger=await evaluate("__ic.realmDemo('"+kind+"','"+tier+"')");
    if(!trigger)throw Error("Missing "+kind+" trigger");
    await frames(30);await type(trigger,5);
    const sheet=await wait("__ic.trialState().open && document.querySelector('[data-role=realm]')?.hidden===false && __ic.trialState().sheet");
    if(sheet.kind!==kind)throw Error("Expected "+kind);
    if(name==="backlash"){
      for(let i=0;i<sheet.items.length&&await evaluate("__ic.trialState().open");i++){
        await type("zz");await press("Enter");await frames(2);
      }
    }else{
      const answers=kind==="scripture"?[sheet.items.map(q=>q.answer).join(" ")]:sheet.items.map(q=>q.answer);
      const target=kind==="scripture"?0:sheet.items.findIndex(q=>q.choices);
      if(target<0)throw Error("No choices "+JSON.stringify(sheet));
      const delay=2;
      if(kind==="question")await frames(Math.floor(sheet.expectedMs*1.18*.06));
      for(const [i,word] of answers.entries()){
        if(i===target){
          const count=kind==="scripture"?Math.floor(word.length/2):1;
          await type(word.slice(0,count),delay);
          await take(kind==="scripture"?"realm-trial-paper":"realm-trial-question");
          await record("realm-typing-"+kind,.85,()=>type(word.slice(count),delay));
        }else await type(word,delay);
      }
    }
    await wait("document.querySelector('[data-role=cutin]:not([hidden])')");
    await frames(12);await take("realm-"+name);
    await frames(100);await wait("document.querySelector('[data-role=cutin]').hidden");
  }
  if(wants("loss")){
    await open();await press("Enter");await frames(15);
    await type(await evaluate("__ic.world().words.live.find(w=>w.group==='new'&&w.state==='ready').text"));
    await result(false,"results-book-loss");
  }
}
 // End tokens

async function tokenBatch(){
  run=report[phase]={checks:{},exceptions,networkErrors};
  exceptions.length=networkErrors.length=0;
  await mkdir(join(out,phase),{recursive:true});
  dev13=spawn("pnpm",["exec","vite","--port","3029","--strictPort","--host","127.0.0.1"],
    {cwd:root,detached:true,stdio:["ignore","pipe","inherit"]});
  let msg="";
  dev13.stdout.on("data",b=>msg+=b);
  await poll(()=>msg.includes("3029"),{label:"Realm dev",timeoutMs:15000});
  await send("Network.setCacheDisabled",{cacheDisabled:false});
  try{
    for(const cfg of configs){
      const owner=join(reviewRoot,"owner-review/2026-12-22/tu-tien/ui-tokens-xu13");
      const film=phase==="after"&&cfg.width===1920&&cfg.text===100;
      let movie;
      if(film){
        await mkdir(owner,{recursive:true});
        const {recorder}=await import("./lib/ui-movie.mjs");
        movie=await recorder({send,out,reviewRoot,target:join(owner,"xu13.mp4")});
      }
      try{await captureTokens(cfg,"all",movie)}
      finally{await movie?.close()}
    }
  }finally{
    await send("Page.navigate",{url:"about:blank"});
    await closeProcess(dev13,true);
    await writeFile(join(out,phase+".json"),JSON.stringify(run,null,2));
  }
}

async function compareTokenAudits(rows) {
  const read=async dir=>JSON.parse(await readFile(join(out,dir+".json"),"utf8")).checks;
  const before=await read("before"),repeat=await read("before-2"),after=await read("after");
  const summary={before:{},after:{},missing:{},newIssues:[],contrastChanges:[],checks:{}};
  const describe=e=>Array.isArray(e)?e.map(describe).join(" ↔ "):e.selector+" "+e.text+(e.by?" ← "+e.by:"");
  const notes=["# Lỗi ngoài phạm vi · xu13","","Dùng nguyên phép đo xu10b. Các hộp trong suốt có ảnh viền hoặc mặt sau của thẻ vẫn có thể bị tính là lớp phủ. Tọa độ và từng dòng ở before.json, before-2.json, after.json."];
  for(const {id} of rows){
    const a=before[id],b=after[id];
    if(!a||!b||!repeat[id])throw Error("Missing audit "+id);
    const missing=[...new Set([...a.missing,...repeat[id].missing,...b.missing])];
    if(missing.length)summary.missing[id]=missing;
    if([a,b,repeat[id]].some(m=>m.status!=="PASS"))process.exitCode=1;
    const result=summary.checks[id]={};
    notes.push("","## "+id);
    for(const [phase,m] of [["before",a],["after",b]]){
      const counts=m.layering.counts;
      const minimum=Math.min(...m.ratios.filter(Number.isFinite));
      result[phase]={...counts,minimum};
      const totals=summary[phase];
      for(const [key,value] of Object.entries(counts))totals[key]=(totals[key]??0)+value;
      totals.minimum=Math.min(totals.minimum??Infinity,minimum);
    }
    for(const kind of ["overlap","covered","cut"]){
      const old=a.layering.examples[kind].map(describe);
      for(const label of new Set(old))notes.push("- "+({overlap:"Chồng",covered:"Phủ",cut:"Cắt"})[kind]+" · "+label.replaceAll("\n"," "));
      for(const entry of b.layering.examples[kind]){
        const label=describe(entry),index=old.indexOf(label);
        if(index<0)summary.newIssues.push({id,kind,entry});
        else old.splice(index,1);
      }
    }
    for(let i=0;i<Math.max(a.ink.length,b.ink.length);i++){
      const from=a.ratios[i],to=b.ratios[i],line=a.ink[i]??b.ink[i];
      if(from!=null&&from<4.5)notes.push("- Tương phản "+from+" → "+to+" · "+line[4]+" "+line[0].replaceAll("\n"," "));
      if(!a.ink[i]||!b.ink[i]||a.ink[i][0]!==b.ink[i][0]||a.ink[i][3]!==b.ink[i][3]||
        (from==null||to==null?from!==to:Math.abs(from-to)>.010000001))
        summary.contrastChanges.push({id,i,from,to,before:a.ink[i],after:b.ink[i]});
    }
  }
  if(summary.newIssues.length||summary.contrastChanges.length)process.exitCode=1;
  await writeFile(file,JSON.stringify(summary,null,2)+"\n");
  await writeFile(join(out,"issues.md"),notes.join("\n")+"\n");
}


// xu17 uses one browser across builds. Only due entries require the dev server.
async function captureBook(command){
  const [stage,only,screen]=command.split(" ");
  if(!["before","after","movie"].includes(stage))throw Error("Unknown stage "+stage);
  await send("Network.clearBrowserCache");
  await send("Network.setCacheDisabled",{cacheDisabled:false});
  const movie=stage==="movie",after=stage!=="before";
  const dir=join(out,after?"after":"before");
  await mkdir(dir,{recursive:true});
  const port=process.env.DEV_PORT??"3029",dev="http://127.0.0.1:"+port+"/";
  const wait=expression=>waitFor(expression,{timeoutMs:20000});
  const data=await readFile(file,"utf8").then(JSON.parse,e=>{if(e.code!=="ENOENT")throw e;return {}});
  if(!only) data[stage]={};
  const checks=data[stage]??={};
  const save=()=>writeFile(file,JSON.stringify(data,null,2)+"\n");
  async function open(origin,width,text) {
    await send("Page.navigate",{url:"about:blank"});
    await send("Storage.clearDataForOrigin",{origin,storageTypes:"local_storage"});
    await send("Emulation.setDeviceMetricsOverride",{width,height:Math.floor(width*9/16),deviceScaleFactor:1,mobile:false});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
    await send("Page.navigate",{url:origin+"index.html?mode=heart&debug=1&seed=505&motion=full"});
    await wait("window.__ic?.state().paceCard || window.__ic?.ready");
    if(await evaluate("__ic.state().paceCard"))await press("Enter");
    await wait("__ic.ready && !document.querySelector('.ic-boot')");
    await sleep(600);
    await press("Shift");await wait("!__ic.state().paused");
    if(text===150){
      await press("F1");await wait("document.querySelector('#ic-tab-accessibility')");
      await clickHere("#ic-tab-accessibility");await clickHere("[data-setting=textScale]");
      await clickHere('[data-choice="150"]');await press("Escape");await wait("!__ic.state().paused");
    }
    if(await evaluate("typeof __ic.resultsBookDemo==='function'")!==(origin===dev))throw Error("demo gate");
  }
  const clickHere=s=>evaluate("document.querySelector("+JSON.stringify(s)+").click()");
  async function typeBook(total,due){
    await press("Enter");
    await wait("__ic.state().banQuyetLive");
    // Keep the warning open while the real word picker refills spent slots.
    await evaluate("__ic.world().phaseEndsAt=__ic.world().tick+36000;__ic.setSpeed(5)");
    const typed=[],seen=new Set(),clean=new Set();
    for(let attempt=0;seen.size<total&&attempt<350;attempt++){
      const ready=await evaluate("__ic.world().words.live.filter(w=>w.state==='ready').map(({wordId,text,group})=>({wordId,text,group}))");
      ready.sort((a,b)=>Number(b.group==="new")-Number(a.group==="new")||Number(seen.has(a.wordId))-Number(seen.has(b.wordId)));
      const w=ready[0];
      if(!w){await sleep(100);continue}
      if(w.group==="known"&&clean.size<due)clean.add(w.wordId);
      const wrong=w.group==="known"&&!clean.has(w.wordId);
      const letters=[...w.text];
      if(wrong)letters.splice(letters.length-1,0,letters.at(-1)==="z"?"x":"z");
      const count=await evaluate("__ic.state().words");
      for(const c of letters){await press(c);await sleep(18)}
      await waitFor("__ic.state().words>"+count,{timeoutMs:2200}).catch(e=>{console.error(w,typed);throw e});
      seen.add(w.wordId);typed.push({...w,wrong});
    }
    await evaluate("__ic.setSpeed(1)");
    console.log(typed.map(w=>w.text+(w.wrong?"!":w.group==="new"?"+":"")).join(" "));
    if(seen.size<total||due&&!await evaluate("__ic.resultsBookDemo("+due+")"))throw Error("Insufficient typed words");
    return typed;
  }
  async function play(name,width,text,origin){
    console.log(stage,name,width,text);
    await open(origin,width,text);
    const long=name==="win-book-long",due=origin===dev?(long?6:3):0;
    const typed=name==="win-empty"||name==="win-2"?[]:await typeBook(long?19:due?10:5,due);
    // Decode existing art for the reveal, then wait for newly mounted rows too.
    const decodeArt=()=>evaluate(`(async()=>{
      const urls=new Set();
      for(const el of document.querySelectorAll(".ic-results,.ic-results *")){
        for(const pseudo of [null,"::before","::after"]){
          const style=getComputedStyle(el,pseudo);
          for(const v of [style.borderImageSource,style.backgroundImage])if(v.startsWith('url("'))urls.add(v.slice(5,-2));
        }
      }
      await Promise.all([...urls].map(url=>{const img=new Image();img.src=url;return img.decode()}));
      await Promise.all([...document.querySelectorAll(".ic-results img[src]")].map(img=>img.decode()));
      await document.fonts.ready;
    })()`);
    await decodeArt();
    if(name==="win-2")await evaluate("__ic.world().formation.heart=Math.floor(__ic.world().formation.heartMax*.6)");
    const probe=name==="win-book"&&width===1920&&text===100;
    await evaluate("("+observeResults+")("+(name!=="loss-book")+","+probe+")",15000);
    if(movie)return recordBook();
    await wait("document.querySelector('.ic-results:not([hidden]):not([data-revealing])')");
    await decodeArt();
    await sleep(230);
    // Resize a finished match so all widths show the same typed vocabulary.
    for(const w of only?[width]:text===100?[1366,1280,1920]:[1920,1280]){
      await send("Emulation.setDeviceMetricsOverride",{width:w,height:Math.floor(w*9/16),deviceScaleFactor:1,mobile:false});
      await sleep(250);
      await inspectWidth(w);
    }
    async function inspectWidth(width){
      const id=[name,width,text].join("-");
      const m=await take(id,width);
      Object.assign(m,{typed,due,origin});
      if(probe&&width===1920){
        const trace=m.timeline=await evaluate("trace11");
        trace.first=trace.offsets.map((offset,i)=>{
          const {t,dt}=trace.frames.find(f=>f.opacity[i]>0)??{},plan=400+80*i;
          return {plan,t,dt,offset,ok:offset===0&&t>=plan-1&&t-plan<=dt+1e-6};
        });
      }
      await save();
      if(due&&(m.groups.length!==3||m.words.length<(long?18:8)||!long&&m.words.length>12))throw Error("Book groups "+m.groups);
      if(after)await extras({name,width,text,id,m,long});
      await save();
    }
  }
  async function take(id,width){
    const m=checks[id]=await evaluate("("+bookGeometry+")("+measureLayering+","+themeBounds+")");
    const path=join(dir,id+".png");
    await shot(path,{format:"png"});
    const px=readFrame(path,width);
    m.green=greenShare(px,m.panel);
    const [x,y,r,b]=m.panel.map(Math.round);
    let sat=0;
    for(let j=y;j<b;j++)for(let i=x;i<r;i++){
      const rgb=px(i,j),hi=Math.max(...rgb),lo=Math.min(...rgb),sum=hi+lo;
      if(sum>127.5&&hi-lo>.5*Math.min(sum,510-sum))sat++;
    }
    m.saturation=sat/((r-x)*(b-y));
    const collect=lines=>lines.map(box=>({box,ratio:contrastLine(px,box,width)}));
    m.contrast=collect(m.lines);
    // Measure every line, including those initially below the fold. Use overlapping
    // viewports so a line at a masked edge is also read against its full backdrop.
    const [top,height,total]=m.scroll;
    if(!id.includes("-tab-")&&total>height){
      const scroll=async y=>{
        await evaluate("document.querySelector('.ic-results__body').scrollTop="+y);
        await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
      };
      m.pages=[];
      for(let y=0;y<total-height;){
        y=Math.min(y+Math.floor(height*.62),total-height);
        await scroll(y);
        const g=await evaluate("("+bookGeometry+")("+measureLayering+","+themeBounds+")");
        const {data}=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
        const rgb=execFileSync("magick",["png:-","-depth","8","rgb:-"],{input:Buffer.from(data,"base64"),maxBuffer:10000000});
        const sample=(x,y)=>{const i=3*(y*width+x);return [rgb[i],rgb[i+1],rgb[i+2]]};
        m.contrast.push(...g.lines.map(box=>({box,ratio:contrastLine(sample,box,width)})));
        m.pages.push({y,counts:g.counts,examples:g.examples});
      }
      await scroll(top);
    }
    m.min=Math.min(...m.contrast.map(l=>l.ratio));
    console.log(id,m.counts,m.groups,m.rank,m.focus,m.visible);
    return m;
  }
  const owner=join(reviewRoot,"owner-review/2026-12-22/tu-tien/results-wordbook-xu17");
  const tab=async()=>{
    await press("Tab");await sleep(160);
    await evaluate("Promise.allSettled(document.activeElement.getAnimations().map(a=>a.finished)).then(()=>true)");
  };
  async function firstWord(){
    for(let i=0;i<8;i++){
      await tab();
      if(await evaluate("document.activeElement.matches('.ic-book__word')"))return;
    }
    throw Error("No word focus");
  }
  async function extras({name,width,text,id,m,long}){
    const probe=width===1920&&text===100;
    if(name==="win-book"&&text===100&&[1920,1280].includes(width)){
      if(probe){
        const [l,t,r,b]=m.stars.map(Math.round);
        execFileSync("magick",[join(dir,id+".png"),"-crop",(r-l+48)+"x"+(b-t+48)+"+"+(l-24)+"+"+(t-24),"+repage",join(dir,"lotus-crop-1920-100.png")]);
      }
      // Replace only the final slot, preserving the layout of the other two.
      await evaluate(`(async()=>{
        const full=document.querySelector(".ic-results__stars img:last-child");
        const empty=new Image();empty.className=full.className;empty.src=full.src.replace("-full-","-empty-");
        await empty.decode();window.full17=full;full.replaceWith(empty);
      })()`);
      const path=join(dir,"empty-rim-"+width+".png");
      await shot(path,{format:"png"});
      const mask=await evaluate(`(()=>{
        const img=document.querySelector(".ic-results__stars img:last-child"),canvas=document.createElement("canvas");
        canvas.width=img.width;canvas.height=img.height;
        const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0,img.width,img.height);
        return [...ctx.getImageData(0,0,img.width,img.height).data.filter((_,i)=>i%4===3)];
      })()`);
      m.rim=lotusRim(readFrame(path,width),m.lotuses[2],mask);
      await evaluate("document.querySelector('.ic-results__stars img:last-child').replaceWith(full17)");
      console.log("rim",m.rim);
    }
    if(name==="win-2"){
      const px=readFrame(join(dir,id+".png"),width);
      m.light=m.lotuses.map(([l,t,r,b])=>{
        let sum=0,n=0;
        for(let y=Math.round(t);y<Math.round(b);y++)for(let x=Math.round(l);x<Math.round(r);x++){sum+=lum(px(x,y));n++}
        return sum/n;
      });
      m.lightRatio=m.light[2]*2/(m.light[0]+m.light[1]);
    }
    if(!(name==="win-book"&&(probe||width===1280&&text===150)||long&&width===1280&&text===150))return;
    await firstWord();
    m.tabs=[];
    for(let i=0;i<(long?m.words.length:3);i++){
      if(i)await tab();
      const f=await evaluate(`(()=>{
        const b=document.activeElement,body=document.querySelector(".ic-results__body");
        const r=b.getBoundingClientRect(),s=body.getBoundingClientRect();
        return {id:b.dataset.wordId,word:b.querySelector(".ic-book__en")?.textContent,
          rim:getComputedStyle(b,"::after").borderImageSource,scale:getComputedStyle(b).transform,
          full:(${measureLayering})(".ic-results").full(b),space:[r.left-s.left,s.right-r.right,r.top-s.top,s.bottom-r.bottom]};
      })()`);
      m.tabs.push(f);
      if(!long)await take(id+"-tab-"+(i+1),width);
      if(!long&&probe&&i===0){
        await evaluate("listen17.voices=speechSynthesis.getVoices().length;listen17.spoken=[];listen17.clicks=[]");
        await press("Enter");
        await waitFor("listen17.voices?listen17.spoken.length:listen17.clicks.length",{timeoutMs:3000});
        await sleep(200);
        m.heard=await evaluate("({...listen17,open:__ic.state().panel==='results'})");
        console.log("Enter",m.heard);
      }
    }
    if(!long&&probe){
      for(let i=0;i<m.words.length+5&&!await evaluate("document.activeElement.dataset.tier==='primary'");i++)await tab();
      if(!await evaluate("document.activeElement.dataset.tier==='primary'"))throw Error("primary");
      await press("Enter");await wait("!__ic.state().finished && __ic.state().panel!=='results'");
      m.restart=true;
    }
  }
  async function recordBook(){
    const {recorder}=await import("./lib/ui-movie.mjs");
    await mkdir(owner,{recursive:true});
    await writeFile(join(owner,"ABOUT.md"),bookAbout);
    const video=await recorder({send,reviewRoot,out,target:join(owner,"results-wordbook.mp4"),intro:false});
    try{
      await video.clip("Victory",2.6);
      await firstWord();
      for(let i=0;i<3;i++){
        if(i)await press("Tab");
        await video.clip("Word "+(i+1),1.65);
      }
    } finally {await video.close()}
  }
  let server;
  try {
    for(const origin of [dev,base]){
      const names=(origin===dev?["win-book","win-book-long"]:["loss-book","win-empty","win-2"])
        .filter(n=>movie?n==="win-book":!screen||n===screen);
      if(!names.length)continue;
      if(origin===dev){
        for(let minute=0;spawnSync("lsof",["-iTCP:"+port,"-sTCP:LISTEN"]).status===0;minute++){
          if(minute>=30)throw Error("Port busy "+port);
          await sleep(60000);
        }
        server=spawn("pnpm",["exec","vite","--port",port,"--strictPort","--host","127.0.0.1"],{cwd:root,detached:true,stdio:["ignore","pipe","inherit"]});
        let log="";server.stdout.on("data",b=>log+=b);
        await poll(()=>log.includes(port),{label:"dev",timeoutMs:15000});
      }
      for(const {width,text} of configs){
        if(!only&&width!==1920)continue;
        if((movie||only)&&(width+"-"+text)!==(movie?"1920-100":only))continue;
        for(const name of names)await play(name,width,text,origin);
      }
      await send("Page.navigate",{url:"about:blank"});
      if(server){await closeProcess(server,true);server=undefined}
    }
    data[stage+"Errors"]={exceptions,networkErrors};await save();
  } finally {await closeProcess(server,true)}
}

function bookGeometry(measure,bounds){
  const selector=".ic-results",root=document.querySelector(selector);
  const q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  const {full,lines,result}=measure(selector,",.ic-book__word,.ic-book__title,.ic-results__stars img,.ic-results__col h3");
  const body=q(".ic-results__body"),active=document.activeElement;
  const rect=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
  const text=lines.filter(l=>l.full).map(({text,e,r})=>{
    let opacity=1;
    for(let a=e;a;a=a.parentElement)opacity*=Number(getComputedStyle(a).opacity);
    return [text,[r.left,r.top,r.right,r.bottom],false,getComputedStyle(e).color,e.className,e.matches(".ic-results__title"),opacity];
  });
  return {...result,...bounds(selector),lines:text,groups:all(".ic-book__title").map(e=>e.textContent),
    wraps:all(".ic-book__en,.ic-book__vi").flatMap(e=>{
      const range=document.createRange();range.selectNodeContents(e);
      const n=[...range.getClientRects()].filter(r=>r.width>0).length;
      return n>(e.matches(".ic-book__en")?1:2)?[[e.textContent,n]]:[];
    }),
    words:all(".ic-book__en").map(e=>e.textContent),rank:q(".ic-results__stars").ariaLabel||q(".ic-results__stars").textContent,
    visible:full(root)&&all(".ic-results__title,.ic-results__stars:not([hidden]),.ic-results__foot button").every(full),
    focus:active.dataset.wordId||active.innerText,focusFull:full(active),body:rect(body),scroll:[body.scrollTop,body.clientHeight,body.scrollHeight],
    sizes:["title","en","ipa","vi","empty"].map(s=>q(".ic-book__"+s)&&parseFloat(getComputedStyle(q(".ic-book__"+s)).fontSize)),
    dividers:all("h3").map(e=>getComputedStyle(e,"::after").borderImageSource),
    plaques:all("*").filter(e=>getComputedStyle(e,"::before").borderImageSource.includes("plaque")).length,
    lotuses:all(".ic-results__stars img").map(rect),stars:rect(q(".ic-results__stars"))};
}

// Euclidean erosion (2 CSS px) and dilation (4 CSS px) at DPR 1.
function lotusRim(px,[left,top],mask){
  const size=Math.sqrt(mask.length),rim=[],background=[];
  const alpha=(x,y)=>x<0||y<0||x>=size||y>=size?0:mask[y*size+x]/255;
  for(let y=-4;y<size+4;y++)for(let x=-4;x<size+4;x++){
    const a=alpha(x,y),inside=a>.78;
    if(!inside&&a>0)continue;
    const r=inside?2:4;
    let edge=false;
    for(let j=-r;j<=r&&!edge;j++)for(let i=-r;i<=r;i++){
      if(i*i+j*j<=r*r&&(alpha(x+i,y+j)>.78)!==inside){edge=true;break}
    }
    if(edge)(inside?rim:background).push(lum(px(Math.round(left)+x,Math.round(top)+y)));
  }
  const percentile=(v,q)=>{
    v.sort((a,b)=>a-b);
    const k=(v.length-1)*q;
    return v[Math.floor(k)]+(k%1)*(v[Math.ceil(k)]-v[Math.floor(k)]);
  };
  const p90=percentile(rim,.9),median=percentile(background,.5);
  return {size,p90,mean:rim.reduce((a,b)=>a+b,0)/rim.length,median,ratio:ratio(p90,median),samples:[rim.length,background.length]};
}

async function bookSummary(){
  const d=JSON.parse(await readFile(file,"utf8"));
  const prior=JSON.parse(await readFile(join(out,"../results-xu11/metrics.json"),"utf8")).panels;
  const issues=[],panels={},owner=join(reviewRoot,"owner-review/2026-12-22/tu-tien/results-wordbook-xu17");
  const names=["win-book","win-book-long","loss-book","win-empty","win-2"];
  const require=(ok,label)=>{if(!ok)issues.push(label)};
  for(const stage of ["before","after"]){
    const errors=d[stage+"Errors"];
    require(errors&&!errors.exceptions.length&&!errors.networkErrors.length,stage+" console");
    const rows=panels[stage]={};
    for(const [id,m] of Object.entries(d[stage])){
      const tab=id.includes("-tab-");
      const r=rows[id]={counts:m.counts,contrast:m.min,saturation:m.saturation,green:m.green,sizes:m.sizes,
        scroll:m.scroll,groups:m.groups,visible:m.visible,wraps:m.wraps,lightRatio:m.lightRatio,rim:m.rim};
      if(stage==="before")continue;
      const check=(ok,what)=>require(ok,id+" "+what);
      check(![m,...m.pages??[]].some(p=>Object.values(p.counts).some(Boolean)),"layering");
      check(m.visible&&m.primary===1&&m.focusFull&&m.plaques===1&&m.dividers.length===2+m.groups.length&&m.dividers.every(u=>u.includes("divider")),"chrome");
      check(!m.wraps.length&&m.contrast.length&&m.contrast.every(l=>l.ratio>=(l.box[5]?3:4.5)),"text");
      check(m.green<=.05&&m.saturation<=.1,"colour");
      if(tab)continue;
      check(m.words.every(w=>m.contrast.some(l=>l.box[4]==="ic-book__en"&&l.box[0]===w)),"scroll coverage");
      check(m.lotuses.length===(id.startsWith("loss")?0:3),"rank");
      if(id.startsWith("win-2-"))check(m.lightRatio<=.65&&m.rank==="Victory rank 2 of 3","empty/full");
      if(m.tabs)check(m.tabs.every(f=>f.full&&f.rim.includes("row-focus")&&f.id&&Math.min(...f.space)>=6),"focus");
      const key=id.replace(/^(win|loss)-book-/,"$1-");
      if(prior[key]){
        const labels=prior[key].lines.filter(l=>["h3",".ic-results__line"].includes(l.selector));
        const current=m.contrast.filter(l=>!l.box[4]);
        r.xu11=labels.map(({label,value},i)=>{
          const match=current[i];
          return {label,now:match?.box[0],before:value,after:match?.ratio,delta:match?.ratio-value};
        });
        check(r.xu11.every(l=>l.delta>=-.3||l.after>=4.5),"xu11");
      }
    }
    for(const name of names)for(const {width,text} of configs)require(rows[[name,width,text].join("-")],stage+" missing "+name+" "+width+" "+text);
  }
  const a=d.after,main=a["win-book-1920-100"],small=a["win-book-1280-100"],large=a["win-book-1280-150"];
  const long=a["win-book-long-1280-150"];
  require(main.timeline.first.length===14&&main.timeline.first.every(f=>f.ok)&&main.timeline.end<=2000,"timeline");
  require(main.rim.ratio>=3&&small.rim.ratio>=3,"rim");
  require(small.sizes.slice(0,4).every((n,i)=>n>=14&&Math.abs(large.sizes[i]-1.5*n)<=.5),"scale");
  require(long.scroll[2]>long.scroll[1]&&long.tabs.length===long.words.length,"long scroll");
  require(main.heard.open&&main.restart&&main.heard.clicks.length===1&&main.heard.clicks[0][1]===main.words[0]&&
    (!main.heard.voices||main.heard.spoken.length===1&&main.heard.spoken[0]===main.words[0]),"keyboard");
  require(Object.keys(a).filter(k=>k.includes("-tab-")).length===6,"tab shots");
  await writeFile(join(out,"metrics.json"),JSON.stringify({panels,issues},null,2)+"\n");
  console.log("Issues",issues);
  if(issues.length)process.exitCode=1;
  if(!process.argv.includes("--sheets"))return;
  await mkdir(owner,{recursive:true});await writeFile(join(owner,"ABOUT.md"),bookAbout);
  function sheet(name,rows,target){
    const cells=[];
    for(const {width,text} of rows)for(const stage of ["before","after"]){
      const id=[name,width,text].join("-"),m=d[stage][id];
      const label=[stage==="before"?"Trước":"Sau",width+" × "+Math.floor(width*9/16),text+"%%",
        "Chồng / phủ / cắt   "+Object.values(m.counts).join(" / "),"Tương phản   "+m.min.toFixed(2)+":1"].join("     ");
      cells.push("-label",label,join(out,stage,id+".png"));
    }
    execFileSync("magick",["montage","-font","/System/Library/Fonts/Supplemental/Arial.ttf","-pointsize","20",
      "-background","black","-fill","white",...cells,"-tile","2x","-geometry","960x540+5+8","-quality","94",target]);
  }
  for(const name of names.slice(0,3))sheet(name,configs,join(out,"sheet-"+name+".jpg"));
  sheet(names[0],configs.filter(c=>c.width===1920&&c.text===100||c.width===1280&&c.text===150),join(owner,"board-before-after.jpg"));
}
