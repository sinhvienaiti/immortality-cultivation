import type { BeastId } from "../types";

// CHE_DO_CHU_SONG §4. Closed listening list, not a random sample of lookup.
// Omit ambiguous spellings (flower/flour, sea/see, night/knight, etc.).
export const ECHO_WORDS = [
  ["apple","quả táo"], ["mountain","núi"], ["forest","rừng"], ["yellow","màu vàng"],
  ["tiger","con hổ"], ["rabbit","con thỏ"], ["candle","nến"], ["garden","khu vườn"],
  ["window","cửa sổ"], ["pencil","bút chì"], ["basket","cái giỏ"], ["table","cái bàn"],
  ["pocket","túi áo"], ["button","cúc áo"], ["ocean","đại dương"], ["river","sông"],
  ["water","nước"], ["dragon","rồng"], ["silver","bạc"], ["summer","mùa hè"],
  ["winter","mùa đông"], ["autumn","mùa thu"], ["spring","mùa xuân"], ["cookie","bánh quy"],
  ["potato","khoai tây"], ["lemon","quả chanh vàng"], ["orange","quả cam"], ["tomato","cà chua"],
  ["pepper","hạt tiêu"], ["sunset","hoàng hôn"], ["rainbow","cầu vồng"], ["shadow","cái bóng"],
  ["mirror","gương"], ["castle","lâu đài"], ["bridge","cây cầu"], ["clock","đồng hồ treo tường"],
  ["music","âm nhạc"], ["silent","im lặng"], ["velvet","nhung"], ["cloud","đám mây"],
  ["thunder","sấm"], ["storm","cơn bão"], ["stone","đá"], ["bamboo","tre"],
  ["kitten","mèo con"], ["puppy","chó con"], ["spider","nhện"], ["turtle","rùa"],
  ["monkey","khỉ"], ["chicken","gà"], ["donkey","lừa"], ["zebra","ngựa vằn"],
  ["panda","gấu trúc"], ["helmet","mũ bảo hiểm"], ["hammer","búa"], ["shield","lá chắn"],
  ["arrow","mũi tên"], ["village","ngôi làng"], ["island","đảo"], ["picture","bức tranh"],
  ["bottle","chai"], ["banana","chuối"], ["blanket","chăn"], ["cotton","bông vải"],
  ["farmer","nông dân"], ["kitchen","nhà bếp"], ["pigeon","bồ câu"], ["ladder","thang"],
  ["guitar","đàn ghi ta"], ["piano","đàn dương cầm"], ["trumpet","kèn đồng"], ["planet","hành tinh"],
  ["rocket","tên lửa"], ["comet","sao chổi"], ["travel","du lịch"], ["magnet","nam châm"],
  ["paper","giấy"], ["school","trường học"], ["temple","đền"], ["carpet","thảm"],
  ["jacket","áo khoác"], ["feather","lông vũ"], ["camera","máy ảnh"], ["pumpkin","bí ngô"],
  ["anchor","mỏ neo"], ["lantern","đèn lồng"], ["signal","tín hiệu"], ["secret","bí mật"],
  ["market","chợ"], ["doctor","bác sĩ"], ["animal","động vật"], ["honey","mật ong"],
] as const;

export const ECHO = {
  words: ECHO_WORDS, size: 6, limit: 360 * 60,
  // Gloss collisions with another spelling in shared/vocabulary/levels,
  // including individual senses. Keep these in the spoken deck only.
  spokenOnly: ["mountain","forest","water","silver","summer","spring","cookie","potato","sunset","music",
    "silent","stone","kitten","puppy","turtle","donkey","island","picture","blanket","farmer","pigeon",
    "planet","rocket","travel","paper","school","temple","carpet","jacket","signal","secret","market","doctor","animal"],
  pace: {
    25: { slot: 315, warmup: -3, beat: 37, waves: 8, gate: 11, silentGate: 13 },
    35: { slot: 248, warmup: 16, beat: 27, waves: 10, gate: 13, silentGate: 16 },
    70: { slot: 180, warmup: 37, beat: 15, waves: 13, gate: 7, silentGate: 7 },
  },
  waves: [
    ["phong-lang", "hoa-nha", "nham-vien"],
    ["hoa-nha", "phong-lang", "thiet-giap-tru"],
    ["phong-lang", "nham-vien", "thiet-giap-tru"],
  ] as const satisfies readonly (readonly BeastId[])[],
  baseHp: 2, weightPerHp: 100, skill: "van-kiem",
} as const;
