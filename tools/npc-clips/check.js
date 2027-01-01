import {measureNpc} from "./measure.js"
import {applySkin} from '../../src/ui/skin'
import {bindPaperStage} from '../../src/ui/paper-stage'
import {createShopMode} from '../../src/ui/shop-mode'
import {createResults} from '../../src/ui/results'
import {makeWorld} from '../../tests/sim/combat-fixture'
const host=document.querySelector('#ic-overlay')
applySkin(document,150)
let clear=()=>{}
bindPaperStage(document,()=>{},()=>'low')
const route=()=>()=>{}
const wait=ms=>new Promise(ok=>setTimeout(ok,ms))
const $=s=>document.querySelector(s)
window.checkNpc=async function(page) {
  clear();clear=()=>{};host.replaceChildren();await wait(40)
  if(page==='shop'){
    const {world}=makeWorld({phase:'prep'})
    world.economy.wallets[0].linhSa=1200
    const shop=createShopMode(host,()=>{},0,{route})
    shop.frame(world,{});shop.open();shop.frame(world,{})
    clear=()=>shop.dispose()
  }else if(page==='defeat'){
    const {world}=makeWorld({phase:'defeat'})
    const ui=createResults(host,{onAgain:route,onMenu:route,onProgress:route})
    ui.show("defeat");ui.frame(world,{local:{hp:0,hpMax:600}})
    clear=()=>ui.dispose()
  }
  await document.fonts.ready
  for (let i=0;i<100 && !$('.pi-npc');i++) await wait(40)
  await wait(260)
  if ($('.pi-npc canvas')) throw Error('Low vẫn nạp phim')
  return measureNpc(page)
}
