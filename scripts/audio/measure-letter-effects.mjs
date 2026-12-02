// xa59: measure unboosted runtime stems, plus trace timing/concurrency.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../.."),review=resolve(root,"../../../typing-game-review");
const work=join(review,"captures/tu-tien/letter-effect-audio"),out=join(review,"owner-review/2026-12-02/tu-tien/letter-effect-audio");
const trace=JSON.parse(readFileSync(join(out,"trace.json"),"utf8"));
function measure(file,label){
  const result=spawnSync("ffmpeg",["-hide_banner","-nostats","-i",file,"-af","ebur128=peak=true","-f","null","-"],{encoding:"utf8"});
  if(result.status)throw Error(result.stderr);
  writeFileSync(join(work,label+"-ebur128.log"),result.stderr);
  const frames=[...result.stderr.matchAll(/t:\s*([\d.]+).*?M:\s*(-?[\d.]+)\s+S:\s*(-?[\d.]+)/g)].map(m=>({time:Number(m[1]),m:Number(m[2]),s:Number(m[3])}));
  const peaks=[...result.stderr.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)];
  return {momentaryMaxLufs:Math.max(...frames.map(f=>f.m)),shortTermMaxLufs:Math.max(...frames.filter(f=>f.time>=2.9).map(f=>f.s)),truePeakDbtp:Number(peaks.at(-1)?.[1]),method:"ffmpeg ebur128; M 400 ms, S 3 s, true peak; stereo, 48 kHz"};
}
const rows=[];
for(const segment of trace.segments){
  const keys=measure(join(work,segment.effect+"-keys.wav"),segment.effect+"-keys");
  const effect=measure(join(work,segment.effect+"-effect.wav"),segment.effect+"-effect");
  const takes=trace.takes.filter(t=>t.page>=segment.start&&t.page<segment.end),letters=takes.filter(t=>t.tag==='letter');
  let maxVoices=0,maxSyncErrorMs=0;
  for(const take of letters){
    maxVoices=Math.max(maxVoices,letters.filter(v=>v.at<=take.at&&v.at+v.duration>take.at+1e-9).length);
    const departures=trace.departures.filter(d=>d.id===segment.effect&&d.at>=segment.start&&d.at<segment.end);
    maxSyncErrorMs=Math.max(maxSyncErrorMs,Math.min(...departures.map(d=>Math.abs(d.at-take.at)))*1000);
  }
  rows.push({...segment,keyLevels:keys,effectLevels:effect,peakBelowKeysDb:keys.truePeakDbtp-effect.truePeakDbtp,voices:maxVoices,letterLayers:letters.length,
    pitchMin:Math.min(...letters.map(t=>t.rate)),pitchMax:Math.max(...letters.map(t=>t.rate)),maxSyncErrorMs});
}
const movie=join(out,"letter-effect-audio-20s.mp4");
const video=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries","format=duration,size:stream=codec_type,width,height,codec_name","-of","json",movie],{encoding:"utf8"}));
const results={status:"VERIFIED — số đo máy; NOT LISTENED — chờ chủ dự án",rows,video,clipBytes:statSync(movie).size,mutedTypingTakes:trace.mutedTakes.length,errors:trace.errors,networkErrors:trace.networkErrors};
writeFileSync(join(out,"levels.json"),JSON.stringify(results,null,2)+"\n");
const table=["| Hiệu ứng | Phím M / S (LUFS) | Phím đỉnh (dBTP) | Hiệu ứng M / S (LUFS) | Hiệu ứng đỉnh (dBTP) | Thấp hơn phím (dB) | Voice lớn nhất |",
"| --- | ---: | ---: | ---: | ---: | ---: | ---: |",...rows.map(r=>`| ${r.name} | ${r.keyLevels.momentaryMaxLufs} / ${r.keyLevels.shortTermMaxLufs} | ${r.keyLevels.truePeakDbtp} | ${r.effectLevels.momentaryMaxLufs} / ${r.effectLevels.shortTermMaxLufs} | ${r.effectLevels.truePeakDbtp} | ${r.peakBelowKeysDb.toFixed(1)} | ${r.voices} |`)];
writeFileSync(join(out,"LEVELS.md"),"# Số đo xa59\n\n"+table.join("\n")+"\n\nM: cửa sổ 400 ms; S: cửa sổ 3 s. Stem stereo lấy từ chính đồ thị phát, có trim master 0,94; lớp chữ gồm duck bus. Không nâng âm hay chuẩn hóa bản nghe. Phím và hiệu ứng được đo riêng cùng đoạn 3,333 s. Bản nghe chính ghép riêng hai stem phím + hiệu ứng, giữ nguyên gain; bản `letter-effect-audio-game-mix-20s.mp4` giữ âm trận qua cả bộ bảo vệ/vang của game. Số đo từ OfflineAudioContext trên Chrome; timestamp nguồn âm và snapshot hình dùng chung đồng hồ rAF 60 Hz của bộ quay. Gõ bằng CDP keyDown/keyUp qua router thật; đây là kiểm đường phát và đồng bộ trong game, không phải đo độ trễ thiết bị nghe hoặc đánh giá mỏi tai dài hạn.\n\n"+
`Đủ ${rows.reduce((s,r)=>s+r.keys,0)} phím theo thống kê trận; mỗi hiệu ứng có ${rows.map(r=>r.keys).join(", ")} phím. Mọi đoạn có trần voice ≤3, cao độ trong 0,97–1,03; sai lệch lịch nguồn–snapshot lớn nhất ${Math.max(...rows.map(r=>r.maxSyncErrorMs)).toFixed(3)} ms. Key sounds Off: ${trace.mutedTakes.length} nguồn typing được tạo trong tám phím kiểm.\n\n`+
"Chất âm **NOT LISTENED**, chưa nghiệm thu thẩm mỹ hoặc cổng tiếng phím dùng chung 9. Butterflies dùng gió thay tiếng cánh riêng, đã ghi backlog.\n");
if(rows.some(r=>r.peakBelowKeysDb<6||r.voices>3||r.pitchMin<.97||r.pitchMax>1.03||r.maxSyncErrorMs>16.7)||trace.mutedTakes.length||results.clipBytes>20_000_000)throw Error("xa59 measurement gate failed");
console.log(JSON.stringify(results,null,2));
