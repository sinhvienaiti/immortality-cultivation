// Mỗi hàng là một tờ tranh, từ trái sang phải rồi từ trên xuống.
// Tên đứng trước dấu /, nhóm dùng để chọn theo quãng đứng sau.
export const forestSheets = [
  ["manh-a/cay-1", "cedar1/cedar pine1/pine snag/dead lean/pine"],
  ["manh-a/cay-2", "twins/cedar hollow/cedar young/pine spiral/cedar"],
  ["manh-b/cay-3", "oak/oak birch/birch red/juniper fernTree/fern"],
  ["manh-b/cay-4", "willow/willow yew/yew struck/fir strangled/cedar"],
  ["manh-b/cay-5", "spruce/fir dwarf/cypress thorn/dead stump/dead", "sapling/dead pair/birch bent/pine burl/oak"],
  ["manh-a/tan-bui", "crown1 crown2 crown3 crown4 crown5", "frond/leaf fungi/log boulder/rock arch/root low/leaf dry/dead"],
  ["manh-b/bui-2", "shelf/log caps/log stack/rock point/rock", "ivy/rock reeds/leaf blades/leaf curls/leaf", "sticks/dead tangle/root fruit/leaf nettle/leaf"],
  ["manh-a/dat", "soil1", "soil2", "soil3"],
  ["manh-a/canh-rieng", "fallen shrine", "graves bridge"],
  ["manh-b/canh-rieng-2", "creek pool", "cave web"],
  ["manh-b/canh-rieng-3", "steps stones cart", "statue hollowStump post"],
]
export const stretches = [
  {cedar:2.4,pine:2,oak:1.4,log:2},
  {dead:3.2,birch:1.6,log:2},
  {root:4,cedar:1.8,willow:2},
  {pine:2.4,birch:2,leaf:2.5},
  {rock:4,cypress:1.5,fir:2}
]
export const forestLayers = [
  {cell:"sky", rate:0},
  {cell:"far", rate:.16},
  {cell:"trunks", rate:.28},
  {cell:"mist", rate:.45},
  {cell:"shrubs", rate:.75},
  {cell:"ground", rate:1},
  {cell:"foreground", rate:1.5, front:true},
  {cell:"horizon", rate:.05}
]
export const partsOf=(sheets,heights={})=>sheets.flatMap(([file,...rows])=>rows.flatMap((row,j)=>
  row.split(" ").map(token=>{
    const [id,species=id]=token.split("/")
    const group=/\/(cay|cao)-/.test(file)?"tree":file.endsWith("/dat")?"soil":
      file.includes("canh-rieng") || file.endsWith("/rieng")?"landmark":
      file.endsWith("/tan") || id.startsWith("crown")?"crown":"plant"
    const height=heights[id]??(group==="tree"?(file.endsWith("cay-5")?410:1080):group==="crown"?270:
      group==="landmark"?310:group==="soil"?172:122)
    return {id,species,group,height,file,row:j}
  })))
export const forestParts=partsOf(forestSheets)
// Gió chung cho cả rừng, khoảng −1 tới 1.3, từng cơn lùa từ phải sang trái.
export const wind=(ms,x)=>.45*Math.sin(ms*.0016+x*.0042)+.25*Math.sin(ms*.0037+x*.011+1.3)-
  .6*Math.max(0,Math.sin(ms*.00052+x*.0011))**3
