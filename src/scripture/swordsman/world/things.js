// Mỗi màn có người, vật cản và trò riêng của kẻ cướp. Số liệu ở đây, cách vẽ ở props.js, folk.js, chase.js.
const row=(id,n=6)=>Array.from({length:n},(_,i)=>id+(i+1)).join(" ")
const people3=(place,n,...ids)=>["canh/"+place+"/nguoi-"+n,...ids.map(id=>row(id))]
// Động tác của kẻ cướp và mảnh vỡ: màn nào cũng cần.
const sharedCast=[
  ["vat-c/cuop-nem","thiefHurl1 thiefHurl2 thiefHurl3","thiefHurl4 thiefHurl5 -"],
  ["vat-c/cuop-da","thiefKick1 thiefKick2 thiefKick3","thiefStamp1 thiefStamp2 -"],
  ["vat-c/manh-2","shard shard2 shard3 rind rind2 rind3","scrap scrap2 scrap3 straw straw2 straw3","paperBit paperBit2 paperBit3 plank plank2 plank3"]
]
const castSheets={
  city:[people3("city",1,"cook","fiddler","fanGirl"),people3("city",2,"parasolLady","porter","lanternKid"),
    people3("city",3,"watchman","teaMan","juggler"),people3("city",4,"candyMan","bunWoman","seer"),
    ["canh/city/can","melon steamer jug carp barrel","cart1 cart2 oranges orangesUp silkRoll","bench benchUp slab slabUp -"]],
  town:[people3("town",1,"smith","alchemist","sweeper"),people3("town",2,"elder","herbGirl","scholar"),
    people3("town",3,"swordGirl","pillSeller","mortarBoy"),
    ["canh/town/can","flySword talismanT pillJar crystalT cauldron","puppet1 puppet2 pills pillsUp scrollRoll","formation formationUp flag flagUp -"]],
  rice:[people3("rice",1,"winnower","thresher","grandpa"),people3("rice",2,"strawGirl","windBoy","hen"),
    people3("rice",3,"miller","wellMan","duckGirl"),
    ["canh/rice/can","pumpkin cabbage hayRoll basket radish","goose1 goose2 goose3 rake rakeUp","mud mudUp strawPit strawPitUp -"]],
  wisteria:[["canh/wisteria/can","flowerPot koi parasol flowerBall hive","crane1 crane2 crane3 vineRoot vineRootUp","basinW basinWUp petals petalsUp -"]],
  palace:[["canh/palace/can","tallVase redDrum goldBall mirror mask","lion1 lion2 lion3 carpet carpetUp","pearls pearlsUp goldTile goldTileUp -"]],
  ghost:[["canh/ghost/can","ghostLamp ghostBrolly burialJar cartWheel turnip","doll1 doll2 doll3 rootHand rootHandUp","bogG bogGUp rotPlank rotPlankUp -"]]
}
export const castOf=place=>[...sharedCast,...(castSheets[place]??[])]

// Vật đứng ven đường chém chơi được: bề ngang và chất liệu khi vỡ.
export const stuff={
  barrel:{w:128,m:"plank"},silkRoll:{w:126,m:"cloth"},radish:{w:118,m:"leafy"},hayRoll:{w:150,m:"straw"},
  melon:{w:104,m:"rind"},steamer:{w:112,m:"plank"},jug:{w:92,m:"shard"},
  pillJar:{w:88,m:"shard"},crystalT:{w:96,m:"crystal"},scrollRoll:{w:132,m:"paper"},
  pumpkin:{w:112,m:"rind"},cabbage:{w:104,m:"leafy"},basket:{w:120,m:"straw"},
  flowerPot:{w:86,m:"shard"},flowerBall:{w:88,m:"petal"},
  tallVase:{w:74,m:"shard"},mirror:{w:84,m:"shard"},
  burialJar:{w:96,m:"shard"},turnip:{w:88,m:"rind"}
}
// by: kẻ cướp làm gì để nó lao tới (hurl ném, kick đá, stamp giậm). Không thấy hắn thì nó tới từ mép phải.
// move: roll lăn, hop nảy, hover bay, go: các hình cử động. puff: thứ tung lên ở chỗ hắn đá.
const foeKits={
  pine:[
    {id:"crow",by:"kick",puff:"bush"},{id:"moth",by:"kick",puff:"fern"},{id:"bee",by:"kick",puff:"branch"},
    {id:"spirit",by:"stamp",puff:"spirit"},{id:"log",by:"kick",w:150,m:"spirit",move:"hop"}
  ],
  city:[
    {id:"melon",by:"hurl",w:112,m:"rind",move:"roll"},{id:"steamer",by:"hurl",w:118,m:"plank",move:"hop"},
    {id:"jug",by:"hurl",w:100,m:"shard",move:"hop"},{id:"carp",by:"hurl",w:132,m:"cloth",move:"flop"},
    {id:"barrel",by:"kick",w:150,m:"plank",move:"roll",puff:"plank"},
    {id:"cart",by:"kick",go:["cart1","cart2"],ms:120,up:[0,7],w:250,m:"plank",puff:"straw",big:true},
    {id:"silkRoll",by:"hurl",w:146,m:"cloth",move:"hop"}
  ],
  town:[
    {id:"flySword",by:"hurl",w:172,m:"shard",move:"hover"},{id:"talismanT",by:"hurl",w:116,m:"paper",move:"hover",flap:true},
    {id:"pillJar",by:"hurl",w:96,m:"shard",move:"hop"},{id:"crystalT",by:"kick",w:118,m:"crystal",move:"hop",puff:"crystal"},
    {id:"cauldron",by:"kick",w:142,m:"shard",move:"roll",puff:"shard"},
    {id:"puppet",by:"stamp",go:["puppet1","puppet2"],ms:210,up:[0,0],w:150,m:"plank",puff:"paper",big:true},
    {id:"scrollRoll",by:"kick",w:160,m:"paper",move:"hop",puff:"paper"}
  ],
  rice:[
    {id:"pumpkin",by:"hurl",w:118,m:"rind",move:"roll"},{id:"cabbage",by:"hurl",w:112,m:"leafy",move:"roll"},
    {id:"radish",by:"hurl",w:138,m:"leafy",move:"hop"},{id:"basket",by:"hurl",w:124,m:"straw",move:"hop"},
    {id:"hayRoll",by:"kick",w:176,m:"straw",move:"hop",puff:"straw",big:true},
    {id:"goose",by:"kick",go:["goose1","goose2","goose3","goose2"],ms:95,up:[0,6,20,8],w:168,m:"crow",puff:"straw"},
    {id:"crow",by:"kick",puff:"straw"}
  ],
  wisteria:[
    {id:"flowerPot",by:"hurl",w:92,m:"shard",move:"hop"},{id:"koi",by:"hurl",w:128,m:"petal",move:"flop"},
    {id:"parasol",by:"hurl",w:142,m:"paper",move:"roll"},{id:"flowerBall",by:"kick",w:110,m:"petal",move:"roll",puff:"petal"},
    {id:"hive",by:"kick",w:110,m:"straw",move:"hop",puff:"fern"},{id:"bee",by:"kick",puff:"petal"},
    {id:"crane",by:"stamp",go:["crane1","crane2","crane3","crane2"],ms:110,up:[0,10,34,14],w:190,m:"crow",puff:"petal",big:true},
    {id:"moth",by:"kick",puff:"petal"}
  ],
  palace:[
    {id:"tallVase",by:"hurl",w:82,m:"shard",move:"hop"},{id:"redDrum",by:"kick",w:146,m:"plank",move:"roll",puff:"plank"},
    {id:"goldBall",by:"kick",w:128,m:"crystal",move:"roll",puff:"crystal"},{id:"mirror",by:"hurl",w:104,m:"shard",move:"roll"},
    {id:"mask",by:"hurl",w:118,m:"plank",move:"hover"},
    {id:"lion",by:"stamp",go:["lion1","lion2","lion3"],ms:140,up:[16,46,4],w:196,m:"shard",puff:"shard",big:true}
  ],
  ghost:[
    {id:"ghostLamp",by:"stamp",w:104,m:"paper",move:"hover",puff:"paper"},{id:"ghostBrolly",by:"stamp",w:92,m:"paper",move:"jump",puff:"fern"},
    {id:"burialJar",by:"kick",w:104,m:"shard",move:"hop",puff:"shard"},{id:"cartWheel",by:"kick",w:150,m:"plank",move:"roll",puff:"plank"},
    {id:"turnip",by:"hurl",w:100,m:"rind",move:"roll"},{id:"doll",by:"stamp",go:["doll1","doll2","doll3"],ms:150,up:[14,60,0],w:150,m:"paper",puff:"paper"},
    {id:"crow",by:"kick",puff:"branch"},{id:"spirit",by:"stamp",puff:"spirit"}
  ]
}
export const foeKit=(place,cells)=>(foeKits[place]??foeKits.pine).filter(s=>s.go?s.go.every(id=>cells[id]):cells[s.id])

// Bẫy ở từ tím: phải nhảy qua. veil: bẫy giấu, chỉ lộ một tia sáng.
const trapKits={
  city:{seen:[{set:"oranges",sprung:"orangesUp",w:190,burst:["straw","plank"],by:"kick"},{set:"bench",sprung:"benchUp",w:190,burst:["plank"],by:"kick"}],
    veil:[{hidden:"slab",sprung:"slabUp",w:170,burst:["shard"]}]},
  town:{seen:[{set:"pills",sprung:"pillsUp",w:180,burst:["plank","mushroom"],by:"hurl"},{set:"formation",sprung:"formationUp",w:200,burst:["crystal","paper"],by:"stamp"}],
    veil:[{hidden:"flag",sprung:"flagUp",w:170,burst:["shard"]}]},
  rice:{seen:[{set:"rake",sprung:"rakeUp",w:180,burst:["plank"],by:"hurl",stand:true},{set:"mud",sprung:"mudUp",w:210,burst:["mud"],by:"stamp"}],
    veil:[{hidden:"strawPit",sprung:"strawPitUp",w:200,burst:["straw"]}]},
  wisteria:{seen:[{set:"vineRoot",sprung:"vineRootUp",w:200,burst:["petal","branch"],by:"stamp"},{set:"basinW",sprung:"basinWUp",w:180,burst:["petal","shard"],by:"kick"}],
    veil:[{hidden:"petals",sprung:"petalsUp",w:190,burst:["petal","plank"]}]},
  palace:{seen:[{set:"carpet",sprung:"carpetUp",w:210,burst:["cloth"],by:"kick"},{set:"pearls",sprung:"pearlsUp",w:180,burst:["crystal"],by:"hurl"}],
    veil:[{hidden:"goldTile",sprung:"goldTileUp",w:170,burst:["shard"]}]},
  ghost:{seen:[{set:"rootHand",sprung:"rootHandUp",w:170,burst:["spirit"],by:"stamp"},{set:"bogG",sprung:"bogGUp",w:200,burst:["mud"],by:"stamp"}],
    veil:[{hidden:"rotPlank",sprung:"rotPlankUp",w:190,burst:["plank"]}]}
}
export const trapKit=(place,hidden,cells)=>(trapKits[place]?.[hidden?"veil":"seen"]??[])
  .filter(s=>cells[hidden?s.hidden:s.set] && cells[s.sprung])

// Người hai bên đường. Bốn hình đầu là vòng việc, hình 5 giật mình, hình 6 cười và chỉ tay sang phải.
// v: người đi, tốc độ trên đường (âm là sang trái), step: quãng mỗi hình. keep: góc tranh hình 1 (bếp, đe, bàn) giữ lại khi hình 5–6 không vẽ nó.
const folkKits={
  city:{every:[330,760],who:[
    {id:"cook",ms:210,keep:[.5,.63,1,1]},{id:"fiddler",ms:230},{id:"fanGirl",ms:260},
    {id:"parasolLady",v:-78,step:17},{id:"porter",v:-100,step:19},{id:"lanternKid",v:-235,step:30,k:.68},
    {id:"watchman",ms:420,k:.66},{id:"teaMan",ms:380,keep:[.52,.58,1,1]},{id:"juggler",ms:220,k:.68},
    {id:"candyMan",ms:330,k:.66},{id:"bunWoman",ms:330},{id:"seer",ms:180}]},
  town:{every:[420,900],who:[
    {id:"smith",ms:190,keep:[.5,.66,1,1],k:.72},{id:"alchemist",ms:210,k:.78},{id:"sweeper",ms:300},
    {id:"elder",v:-66,step:15,k:.8},{id:"herbGirl",v:-92,step:18,k:.76},{id:"scholar",v:-74,step:16,k:.76},
    {id:"swordGirl",ms:300},{id:"pillSeller",ms:300,fright:6},{id:"mortarBoy",ms:230}]},
  rice:{every:[460,980],who:[
    {id:"winnower",ms:220},{id:"thresher",ms:230,k:.72},{id:"grandpa",ms:320},
    {id:"strawGirl",v:84,step:17},{id:"windBoy",v:225,step:29,k:.58},{id:"hen",ms:280,k:.4,scared:true},
    {id:"miller",ms:230},{id:"wellMan",ms:280},{id:"duckGirl",ms:300,k:.66}]}
}
export const peopled=place=>!!folkKits[place]
export const folkKit=(place,cells)=>{
  const kit=folkKits[place], who=kit?.who.filter(p=>cells[p.id+1] && cells[p.id+6])
  return who?.length>2?{every:kit.every,who}:undefined
}
