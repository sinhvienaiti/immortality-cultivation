// A stroke owns its contact and recovery drawings. Only legacy sheets
// have a separate wind-up. The last recovery otherwise leads the next cut.
const highHits=new Set(["hat4","nhay5","lien1","thaptu5","khi3","khi5","lon1","lon3","loc5","cam2","cam5","vu5",
  "cca3","ccb5","ccc1","ccc3","ccd1","ccd3","bat4"]);
const lane=id=>highHits.has(id) ? "high" : "low";
const old = (sheet, kind="cut", hit=4) => ({
  sheet, lane:lane(sheet+hit), hit:sheet+hit, back:hit===5 ? [sheet+6] : [sheet+5,sheet+6],
  wind:sheet+3, kind, step:0,
});
const pair = (sheet, i, kind="cut", step=0) => ({
  sheet, lane:lane(sheet+i), hit:sheet+i, back:[sheet+(i+1)], kind, step,
});

const diagonal=old("chem-cheo"), lift=old("hat"), stab=old("dam","thrust");
const turn=old("xoay","ring"), low=old("thap"), jump=old("nhay","slam",5), end=old("ket");
const high=pair("lien",1,"thrust"), mid=pair("lien",3,"thrust"), down=pair("lien",5,"thrust");
const across=pair("thaptu",1), chop=pair("thaptu",3), rise=pair("thaptu",5);
const wave=pair("khi",1,"wave"), vertical=pair("khi",3,"wave"), crest=pair("khi",5,"wave");
const leap=pair("lon",1), flip=pair("lon",3,"ring"), slam=pair("lon",5,"slam");
const sweep=pair("loc",1,"ring"), reverse=pair("loc",3,"ring"), spin=pair("loc",5,"ring");
// This sheet raises the blade first: the chop is drawing 2, the stab is 4.
const dive=pair("cam",2), plant={...pair("cam",4,"plunge"),back:["cam4"]}, pull=pair("cam",5);
const draw=pair("rut",1), dash=pair("rut",3,"dash",90), twist=pair("rut",5);
const single=pair("vu",1), backhand=pair("vu",3), kick=pair("vu",5,"kick");

export const legacy = [diagonal,stab,low,jump,lift,turn,end];
export const strings = {
  lien:[high,mid,down],
  thaptu:[across,chop,rise],
  khi:[wave,vertical,crest],
  lon:[leap,flip,slam],
  loc:[sweep,reverse,spin],
  cam:[dive,plant,pull],
  rut:[draw,dash,twist],
  vu:[single,backhand,kick],
  "Rising turn":[diagonal,lift,turn],
  "Low spring":[low,lift,jump],
  "Turning thrust":[stab,mid,down,twist],
  "Cross wave":[across,chop,rise,vertical],
  "Sky wheel":[turn,sweep,spin],
  "Sliding draw":[draw,dash,low,lift],
  "Dancing turn":[single,backhand,diagonal,turn],
  "Piercing wave":[high,mid,down,wave],
  "Falling star":[lift,leap,flip,slam],
  "Low whirlwind":[low,sweep,kick,chop],
  "Wave dash":[wave,vertical,dash],
  "Sky spiral":[diagonal,backhand,stab,rise,spin],
  "Turning plunge":[dive,plant,pull,turn],
  "Reverse cross":[across,twist,backhand,chop],
};
export const finishers = [end,jump,slam,plant,crest,spin];
export const running = {
  cca:[pair("cca",1),pair("cca",3),pair("cca",5)],
  ccb:[pair("ccb",1,"thrust"),pair("ccb",3),pair("ccb",5)],
  ccc:[pair("ccc",1),pair("ccc",3,"slam"),pair("ccc",5)],
  ccd:[pair("ccd",1),pair("ccd",3),pair("ccd",5,"dash")],
};
export const rebound = { ...pair("bat",4,"slam"), back:["bat5","bat6"] };
export const airborne = ["chay3","chay6","ccc1","ccc2","ccc3","ccc5","bat2","bat3","bat4","nhay3","nhay4","lon1","lon2","lon3","lon4","loc4","loc5","cam1","cam2","cam3"];
