import {forestSheets,forestParts,partsOf,stretches} from "./layers.js"

function sceneSheets(id,high,more,low,base,tops,first,last){
  const path="canh/"+id+"/"
  return [[path+"cao-1",high],[path+"cao-2",more],[path+"thap",low,base],
    [path+"tan",...tops.split(" ")],[path+"dat","soil1","soil2","soil3"],[path+"rieng",first,last]]
}
export const scenes=[
  {
    id:"pine",sheets:forestSheets,borrow:[],stretches,seam:["rock","root","log"],
    look:{clear:[.104,.158,.222],fog:[.074,.114,.165],glint:[.60,.77,.91],
      wash:[.63,.63,.63],calm:[.082,.112,.153],moon:1,mist:1,tint:1},
    weather:{flies:1,rain:1,fall:"leaf"}
  },{
    id:"wisteria",
    sheets:sceneSheets("wisteria","wist1/wisteria wist2/wisteria plum1/plum plum2/plum",
      "maple/maple willowP/willow pagoda/tower lampTree/wisteria",
      "peony/flower azalea/flower irisP/flower lotusP/flower lanternP/lamp",
      "rockery/rock bonsai/rock basin/rock bambooFence/root mossRock/log",
      "droop1 droop2 droop3 droop4","moonGate moonBridge","pavilion koiPond"),
    borrow:["birch","boulder","blades","curls","low","stones"],
    stretches:[{wisteria:3,flower:2},{plum:3,maple:2},{willow:2,tower:2,lamp:3}],
    seam:["rock","root","log"],
    look:{clear:[.184,.148,.306],fog:[.145,.112,.235],glint:[.99,.74,.89],
      wash:[.75,.62,.8],calm:[.122,.087,.185],moon:.92,mist:1.15,tint:1.05},
    weather:{flies:1,rain:.35,fall:"petal"}
  },{
    id:"palace",
    sheets:sceneSheets("palace","pillar1/pillar pillar2/pillar tower1/tower gateP/tower",
      "magnolia/tree goldPine/tree screenTall/silk bannerTall/silk",
      "vase/rich peonyPot/rich crane/rich censer/rich stoneLamp/lamp",
      "balustrade/rock lionStone/rock drum/rock coral/root chest/log",
      "eave1 eave2 silkTop lanternRow","throneHall dragonWall","lotusPond palanquin"),
    borrow:[],stretches:[{pillar:3,lamp:3},{tower:2,silk:2},{tree:3,rich:2}],
    seam:["rock","root","log"],
    look:{clear:[.08,.127,.24],fog:[.06,.092,.184],glint:[1,.78,.45],
      wash:[.78,.7,.58],calm:[.104,.126,.20],moon:.85,mist:.68,tint:1.08},
    weather:{flies:.44,rain:.18,fall:"ember"}
  },{
    id:"ghost",
    sheets:sceneSheets("ghost","hut1/house hut2/house deadWillow/dead hangTree/dead",
      "gateSpirit/gate watchTower/house bentPine/pine coffinTree/dead",
      "graveLean/grave talisman/grave urns/grave boneLamp/lamp reedsG/leaf",
      "wellG/rock cartG/rock fenceG/root stumpG/log mudRock/rock",
      "web1 cloth1 roots1 talismans1","shrineG wreckBoat","wellYard bridgeG"),
    borrow:["snag","struck","willow","dead","thorn","graves","pool","web"],
    stretches:[{dead:3,grave:3},{house:2,gate:3,lamp:2},{pine:2,willow:3}],
    seam:["rock","root","log"],
    look:{clear:[.081,.139,.147],fog:[.075,.124,.126],glint:[.59,.78,.73],
      wash:[.53,.67,.66],calm:[.067,.13,.135],moon:.55,mist:1.6,tint:.83},
    weather:{flies:.21,rain:1.22,fall:null}
  }
]
export function sceneOf(id){
  return scenes.find(s=>s.id===id)??scenes[0]
}
export function sceneParts(scene){
  if(scene.id==="pine") return forestParts
  // Tờ cây cũ gọi gốc khô là stump, loài dead.
  const borrowed=scene.borrow.map(id=>{
    const source=id==="dead"?"stump":id
    return {...forestParts.find(p=>p.id===source),id,source}
  })
  return partsOf(scene.sheets,scene.heights).concat(borrowed)
}
export function whiteContrast(rgb){
  const [r,g,b]=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  return 1.05/(.05+.2126*r+.7152*g+.0722*b)
}
