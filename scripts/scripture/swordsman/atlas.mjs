import { readFileSync, writeFileSync } from "node:fs";
import { crc32, inflateSync, deflateSync } from "node:zlib";
import { pathToFileURL } from "node:url";

export const root = new URL("../../../tmp/shots/scripture/kiem-khach/", import.meta.url);
export const bones = { head:100, spine:120, thigh:74, shin:72, upper:74, fore:72, blade:170, hilt:45 };
const png = Buffer.from("89504e470d0a1a0a", "hex");
function chunk(type, bytes) {
  const data = Buffer.concat([Buffer.from(type), bytes]), out = Buffer.alloc(data.length + 8);
  out.writeUInt32BE(bytes.length); data.copy(out, 4); out.writeUInt32BE(crc32(data), data.length + 4);
  return out;
}
export function save(file, w, h, pixels) {
  const header = Buffer.alloc(13), stride = w * 4, rows = Buffer.alloc((stride + 1) * h);
  header.writeUInt32BE(w); header.writeUInt32BE(h, 4); header[8] = 8; header[9] = 6;
  for (let y = 0; y < h; y++) rows.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  writeFileSync(file, Buffer.concat([png, chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]));
}
export function read(file) {
  const b = readFileSync(file), w = b.readUInt32BE(16), h = b.readUInt32BE(20), n = b[25] === 2 ? 3 : 4;
  if (!b.subarray(0, 8).equals(png) || b[24] !== 8 || ![2,6].includes(b[25]) || b[28]) throw Error("Expected non-interlaced 8-bit RGB(A)");
  const blocks = [];
  for (let i = 8; i < b.length;) {
    const len = b.readUInt32BE(i);
    if (b.toString("ascii", i+4, i+8) === "IDAT") blocks.push(b.subarray(i+8, i+8+len));
    i += 12+len;
  }
  const raw = inflateSync(Buffer.concat(blocks)), pixels = Buffer.alloc(w*h*n);
  let j = 0, k = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[j++];
    for (let x = 0; x < w*n; x++, k++) {
      const a = x >= n ? pixels[k-n] : 0, u = pixels[k-w*n] || 0, c = x >= n ? pixels[k-w*n-n] || 0 : 0;
      const da = Math.abs(u-c), du = Math.abs(a-c), dc = Math.abs(a+u-2*c);
      const paeth = da <= du && da <= dc ? a : du <= dc ? u : c;
      pixels[k] = raw[j++] + (filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? u : filter === 3 ? (a+u)>>1 : paeth);
    }
  }
  return { w, h, n, pixels };
}

// Source pixels. The second sandal starts above the first hem.
const sheets = {
  dau: [
    ["face0",160,0,710,500,450,436], ["face1",830,0,1370,500,1125,440],
    ["face2",160,514,710,1014,455,956], ["face3",830,514,1370,1014,1130,956],
  ],
  than: [
    ["hat",15,290,722,644,374,517], ["body",723,290,1180,850,946,699,970,331],
    ["hair",1250,250,1460,526,1358,309], ["tie",1210,540,1340,900,1295,560],
    ["sash",1370,540,1500,900,1418,560],
  ],
  "tay-chan": [
    ["fist",355,10,1160,262,469,124,767,159,1074,127],
    ["palm",350,262,1175,523,469,372,745,408,1030,398],
    ["shin",350,504,1160,768,472,632,751,655,1020,678],
    ["leg",350,754,1160,1016,478,886,756,899,1020,925],
  ],
  "ao-kiem": [
    ["cape",10,160,535,960,337,235], ["seat",540,540,1134,940,834,591],
    ["sword",1175,44,1330,944,1233,716,1317,59,1267,919],
    ["case",1380,98,1508,930,1459,129,1451,917],
  ],
  "net-co": [
    ["ink",20,155,1516,292,42,220], ["fine",95,441,1450,499,109,470],
    ["paper",90,640,400,922,246,782], ["drops",570,660,889,895,720,778],
    ["dust",990,680,1430,896,1200,850],
  ],
};
function pack() {
  const tiles = [], cells = {};
  for (const [sheet, list] of Object.entries(sheets)) {
    const {w: width, h: height, pixels} = read(new URL("manh/"+sheet+".png", root));
    if (width !== 1536 || height !== 1024) throw Error(sheet);
    for (const [name,x,y,r,b,...pins] of list) {
      const w = Math.ceil((r-x)/2), h = Math.ceil((b-y)/2), joints = [];
      for (let i=0; i<pins.length; i+=2) joints.push([(pins[i]-x)/2,(pins[i+1]-y)/2]);
      const tile = Buffer.alloc(w*h*4);
      for (let v=0; v<h; v++) for (let u=0; u<w; u++) {
        let alpha = 0, grey = 0;
        for (let j=0; j<4; j++) {
          const px = x+2*u+(j%2), py = y+2*v+(j>>1);
          if (sheet === "tay-chan") {
            const edge = px < 900 ? 518 + (px-350)*0.045 : 505;
            const hem = px < 960 ? 770 : 751;
            if ((name === "palm" && py >= edge) || (name === "shin" && (py < edge || py >= hem)) || (name === "leg" && py < hem)) continue;
          }
          const k = (py*width+px)*3, red = pixels[k], green = pixels[k+1], blue = pixels[k+2];
          // Green minus red isolates background even in black ink.
          const a = Math.max(0, Math.min(1, (184-green+red)/178));
          alpha += a;
          grey += Math.min(255*a, Math.max(0, (2*red+blue-64*(1-a))/3));
        }
        const k = (v*w+u)*4;
        if (alpha > 0) tile.fill(Math.round(grey/alpha),k,k+3);
        tile[k+3] = Math.round(alpha*63.75);
      }
      tiles.push({name, w, h, joints, tile});
    }
  }
  const width = 2048, pixels = Buffer.alloc(width*2048*4);
  const pad=32;
  let x=pad,y=pad,row=0;
  for (const {name,w,h,joints,tile} of tiles.sort((a,b)=>b.h-a.h)) {
    if (x+w+pad>width) { x=pad; y+=row+2*pad; row=0; }
    for (let i=0;i<h;i++) pixels.set(tile.subarray(i*w*4,(i+1)*w*4),((y+i)*width+x)*4);
    cells[name]={x,y,w,h,joints}; x+=w+2*pad; row=Math.max(row,h);
  }
  const height = 2048;
  if(y+row+pad>height) throw Error('Atlas overflow');
  save(new URL("manh/atlas.png",root),width,height,pixels);
  writeFileSync(new URL("manh/atlas.json",root), JSON.stringify({width,height,bones,cells},null,2));
  console.log(width,height,Object.keys(cells).length);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) pack();
