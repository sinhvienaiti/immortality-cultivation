export function measureNpc(page){
  const layer=document.querySelector('.pi-npc'), sheet=layer?.parentElement
  if (!layer || layer.hidden) throw Error('Thiếu nhân vật '+page)
  const a=layer.getBoundingClientRect(),hits=new Set()
  let gap=Infinity
  const check=(b,e)=>{
    if(b.width && b.height)gap=Math.min(gap,Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom))
    if(b.width>0&&b.height>0&&Math.min(a.right-b.left,b.right-a.left,a.bottom-b.top,b.bottom-a.top)>-23.9)hits.add(e.className||e.tagName)
  }
  for(const el of sheet.querySelectorAll('*')){
   if(el.closest('.pi-npc,.ic-painting,.pi-stage,.ic-shop__sr,[hidden]')||getComputedStyle(el).visibility==='hidden')continue
   if(el.matches('button,input,select,textarea,a,img,kbd,.ic-shop__detail,.ic-shop__carry,.pi-crest'))check(el.getBoundingClientRect(),el)
   for(const n of el.childNodes)if(n.nodeType===3&&n.textContent.trim()){
    const r=document.createRange();r.selectNodeContents(n);for(const b of r.getClientRects())check(b,el)
   }
  }
  if (!a.width || !a.height || hits.size) throw Error(page+' '+[...hits])
  return {page,id:layer.dataset.id,width:innerWidth,height:innerHeight,gap,rect:[a.left,a.top,a.width,a.height],overlap:hits.size}
}
