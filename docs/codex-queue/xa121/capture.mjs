import { writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
const root='/Volumes/SS990TPRO/htdocs/typing-game';
const docs=root+'/games/immortality-cultivation/docs/codex-queue/xa121';
const out='/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-08/tu-tien/pause-art';
export default async function(page) {
  mkdirSync(out,{recursive:true});
  await page.send('Page.addScriptToEvaluateOnNewDocument',{source:'performance.setResourceTimingBufferSize(20000)'});
  const rows=[];
  for(const flag of [false,true]) {
    page.logs.length=0;page.exceptions.length=0;
    await page.goto('http://127.0.0.1:3018/?debug=1'+(flag?'&pauseArt=1':''),{settle:1500});
    const beforeOpen=await page.eval('performance.getEntriesByType("resource").filter(e=>e.name.includes("pause-panel")).length');
    await page.key('Enter');await page.sleep(700);await page.key('Escape');
    for(let i=0;i<100;i++){if(await page.eval('window.__ic?.ready'))break;await page.sleep(300);
      // Match the pointer left by the baseline pace-card click.
      await page.mouse(821, 197);}
    await page.eval('document.fonts.ready');
    for(const [width,height] of [[1280,720],[1920,1080]]) {
      await page.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await page.sleep(300);
      // Match the pointer left by the baseline pace-card click.
      await page.mouse(821, 197);
      const name=(flag?'art':'after')+'-'+width;
      if(flag) await page.shot(out+'/context-'+width+'.png');
      await page.eval('(()=>{let s=document.getElementById("xa121-isolation");if(!s){s=document.createElement("style");s.id="xa121-isolation";document.head.append(s)}s.textContent="body *{visibility:hidden!important}.ic-menu-veil,.ic-menu-veil *{visibility:visible!important}.ic-menu-veil{background:#080a0e!important}.ic-menu-veil *{animation:none!important;transition:none!important}"})()');
      await page.sleep(100);
      await page.shot(out+'/'+name+'.png');
      const data=await page.eval('(()=>{const v=document.querySelector(".ic-menu-veil"),p=v.querySelector(".ic-menu"),s=getComputedStyle(p),r=p.getBoundingClientRect();return {html:v.innerHTML,rootClass:v.className,rect:{x:r.x,y:r.y,width:r.width,height:r.height},border:parseFloat(s.borderTopWidth),slice:s.borderImageSlice,source:s.borderImageSource,resources:performance.getEntriesByType("resource").filter(e=>e.name.includes("pause-panel")).map(e=>({name:e.name,status:e.responseStatus})),notFound:performance.getEntriesByType("resource").filter(e=>e.responseStatus===404).map(e=>e.name)}})()');
      writeFileSync(docs+'/'+name+'.html',data.html);delete data.html;
      rows.push({flag,width,height,beforeOpen,...data,logs:[...page.logs],exceptions:[...page.exceptions]});
      if(!flag)copyFileSync(docs+'/before/'+width+'.png',out+'/before-'+width+'.png');
      await page.eval('document.getElementById("xa121-isolation")?.remove()');
    }
  }
  writeFileSync(out+'/browser.json',JSON.stringify(rows,null,2));
  return rows;
}
