/** xa102: solo listening exports through the unchanged runtime graph (xa78 method). */
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createServer } from 'vite';
import { createCapture, run } from '../capture/lib/capture-core.mjs';

const root = resolve(import.meta.dirname, '../..');
const review = '/Volumes/SS990TPRO/htdocs/typing-game-review';
const out = join(review, 'owner-review/2026-12-07/tu-tien/listen-keys-cards-realm');
process.env.TMPDIR = '/tmp';
const hooksSource = await readFile(join(root, 'src/audio/hooks.ts'), 'utf8');
const cap = Number(hooksSource.match(/typing\.length >= (\d+)/)?.[1]);
if (!cap) throw Error('Cannot read typing voice ceiling from hooks');
const otherChrome = execFileSync('ps', ['-axo', 'command'], { encoding: 'utf8' }).split('\n')
  .filter(s => s.includes('Google Chrome') && s.includes('--headless') && !s.includes('--type='));
if (otherChrome.length) throw Error('Another headless Chrome job is running; retry when it finishes');
await mkdir(out, { recursive: true });
await writeFile(join(out, 'ABOUT.md'), 'purpose: Clip nghe duyệt âm phím, thẻ Wave và Ngộ Đạo Cảnh; giữ nguyên gain\nmade-by: Codex, làn A, xa102\ndoc: docs/codex-queue/xa102-report.md\ndelete-when: Chủ dự án nghe duyệt và không cần bản xuất nữa\nstatus: NOT LISTENED\n');
const errors = [], networkErrors = [];
const capture = createCapture({ root, reviewRoot: review,
  chrome: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', exceptions: errors, networkErrors,
  launch: (cmd, args, opts) => spawn(cmd, [...args, '--use-mock-keychain', '--password-store=basic', '--disable-features=DialMediaRouteProvider'], opts),
});
const ev = (code, timeout = 60000) => capture.evaluate(code, timeout);
let server;
const temp = join(out, '.xa102-work');

// Serialized into a blank Vite page. No game renderer or copied audio implementation.
async function renderGroup(group) {
  const { SOUNDS } = await import('/src/audio/catalog.ts');
  const { RecordedCardAudio, createSoundHooks } = await import('/src/audio/hooks.ts');
  const directory = group === 'keys' ? 'keys' : group === 'wave-cards' ? 'cards' : 'realm';
  const cards = SOUNDS.filter(c => c.files?.[0]?.includes('/sfx/' + directory + '/') &&
    (directory === 'keys' ? c.id.startsWith('key-') : directory === 'cards' ? /^(card-|proc-(burn|chain|shield|heal)$)/.test(c.id) : c.files[0].endsWith('/' + c.id + '-1.ogg')));
  const cues = cards.flatMap(card => (group === 'keys' ? card.files : card.files.slice(0, 1))
    .map((file, index) => ({ id: card.id, file, variant: index + 1, gain: card.gainDb ?? 0, bus: card.bus })));
  if (group === 'keys') {
    const word = cards.find(c => c.id === 'key-word');
    for (const [index, file] of (word.shortFiles ?? []).entries()) cues.push({ id: 'key-word', short: true, file, variant: index + 1, gain: word.gainDb, bus: word.bus });
  }
  let now = 0, targetFile, activeCard, randomCall = 0;
  const context = new OfflineAudioContext(2, 120 * 48000, 48000);
  Object.defineProperty(context, 'state', { get: () => 'running' });
  Object.defineProperty(context, 'currentTime', { get: () => now });
  context.resume = context.close = () => Promise.resolve();
  // Deferred offline rendering: keep scheduled nodes connected, stop at the virtual clock.
  for (const key of ['createGain', 'createWaveShaper', 'createDelay', 'createBiquadFilter', 'createConvolver', 'createBufferSource']) {
    const make = context[key].bind(context);
    context[key] = (...args) => {
      const node = make(...args); node.disconnect = () => {};
      if (key === 'createBufferSource') { const stop = node.stop.bind(node); node.stop = at => stop(at ?? now); }
      return node;
    };
  }
  const previous = new Map();
  const sink = new RecordedCardAudio(() => context, undefined, () => {
    if (randomCall++ !== 0 || !targetFile) return .5;
    const short = targetFile.includes('key-word-short');
    const poolId = activeCard.id + (short ? ':short' : '');
    const pool = short ? activeCard.shortFiles : activeCard.files;
    const candidates = pool.filter(f => f !== previous.get(poolId));
    const index = candidates.indexOf(targetFile);
    if (index < 0) throw Error('Requested variant is not selectable: ' + targetFile);
    previous.set(poolId, targetFile);
    return (index + .25) / candidates.length;
  });
  const takes = [];
  const original = sink.play.bind(sink);
  sink.play = (card, options) => {
    activeCard = card; randomCall = 0;
    sink.onTake = take => takes.push({ ...take, id: card.id });
    return original(card, options);
  };
  const hooks = createSoundHooks({ audio: sink });
  const world = { tick: 0, phase: 'wave', seats: [], words: { seats: [], live: [] } };
  const frame = () => hooks.frame(world, { now: now * 1000, dt: 0 });
  frame();
  const required = [...cues.map(c => c.file), ...SOUNDS.find(c => c.id === 'scribe-voice').files.slice(0, 1)];
  for (let attempt = 0; !required.every(f => sink.buffers.has(f)); attempt++) {
    if (attempt > 600) throw Error('Runtime preload timed out');
    await new Promise(r => setTimeout(r, 100));
  }
  now = .5;
  for (const cue of cues) {
    // Reset selection history between isolated examples, including the repeated scribe.
    sink.last.clear(); previous.clear();
    cue.at = now; targetFile = cue.file;
    const start = takes.length;
    if (cue.id === 'realm-open') {
      // Both actual hooks, including the runtime's +0.4 s scribe scheduling.
      const play = sink.play;
      sink.play = (card, options) => { targetFile = card.files[0]; return play(card, options); };
      hooks.onEvents([{ type: 'realm-open', tick: world.tick }], world); frame();
      sink.play = play;
    } else hooks.mixer.play(cue.id, now * 1000, { shortTail: !!cue.short });
    const emitted = takes.slice(start);
    if (!emitted.length || emitted[0].file !== cue.file) throw Error('Missing/wrong runtime cue ' + JSON.stringify(cue));
    cue.takes = emitted;
    cue.window = cue.id === 'realm-open' ? .8 : Math.max(.4, ...emitted.map(t => t.duration)) + .1;
    now += Math.ceil((Math.max(...emitted.map(t => t.at - cue.at + t.duration)) + .8) * 8) / 8;
    if (cue.id === 'realm-open') sink.setRealmOpen(false);
  }
  let stress;
  if (group === 'keys') {
    stress = { at: now, seconds: 10, inputs: 80, maxVoices: 0 };
    targetFile = undefined;
    for (let i = 0; i < 80; i++) {
      now = stress.at + i / 8; world.tick = Math.round(now * 60);
      const result = i % 11 === 3 ? 'wrong' : i % 8 === 0 ? 'lock' : i % 4 === 3 ? 'done' : 'advance';
      hooks.onEvents([result === 'done' ? { type: 'word-complete', tick: world.tick, seat: 0, word: i }
        : { type: 'word-progress', tick: world.tick, seat: 0, word: i, result }], world);
      frame();
      stress.maxVoices = Math.max(stress.maxVoices, hooks.mixer.voices.filter(v => v.card.bus === 'typing').length);
    }
    now = stress.at + 10;
  }
  const duration = now + 1;
  const buffer = await context.startRendering();
  const pcm = new Float32Array(Math.ceil(duration * 48000) * 2);
  for (let i = 0; i < pcm.length / 2; i++) { pcm[2 * i] = buffer.getChannelData(0)[i]; pcm[2 * i + 1] = buffer.getChannelData(1)[i]; }
  window.__pcm = new Uint8Array(pcm.buffer);
  hooks.dispose();
  return { group, cues, stress, takes, duration, bytes: __pcm.length };
}

function meter(wav, at, duration) {
  const args = ['-hide_banner', '-nostats', ...(at === undefined ? [] : ['-ss', String(at)]), '-i', wav,
    ...(duration === undefined ? [] : ['-t', String(duration)]), '-af', 'ebur128=peak=true', '-f', 'null', '-'];
  const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  return new Promise((done, reject) => {
    let log = ''; p.stderr.on('data', b => log += b); p.on('error', reject);
    p.on('exit', code => {
      if (code) return reject(Error(log));
      const m = [...log.matchAll(/\bM:\s*(-?[\d.]+)/g)].map(x => Number(x[1]));
      const summary = log.slice(log.lastIndexOf('Summary:'));
      done({ m: Math.max(...m), i: Number(summary.match(/I:\s*(-?[\d.]+)/)?.[1]), tp: Number(summary.match(/Peak:\s*(-?[\d.]+)/)?.[1]) });
    });
  });
}
try {
  await mkdir(temp, { recursive: true });
  server = await createServer({ root, server: { host: '127.0.0.1', port: 3042, strictPort: true },
    plugins: [{ name: 'xa102-blank', configureServer(s) { s.middlewares.use('/__xa102', (_req, res) => { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><title>xa102</title>'); }); } }] });
  await server.listen(); await capture.start();
  await capture.send('Page.navigate', { url: 'http://127.0.0.1:3042/__xa102' });
  await ev('document.readyState');
  const reports = [];
  let md = '# Mức nghe xa102 — 07/12/2026\n\nNOT LISTENED. PCM stereo 48 kHz từ RecordedCardAudio → bus → guard/ceiling runtime; mọi thanh mức mặc định 100%, không chuẩn hóa hoặc đổi gain. Biến thể solo chọn chính xác (xóa lịch sử chống lặp giữa các ví dụ), random cao độ = 0,5 (rate 1); offset realm theo runtime. WAV float giữ nguyên PCM; MP4 dùng ALAC 24-bit, không đổi mức âm.\n\nLUFS-M max: cửa sổ 400 ms, bước 100 ms theo ffmpeg ebur128 peak=true. Cue ngắn được đo cùng khoảng im sau nó; realm-open đo đúng 0,8 s, gồm scribe tại +0,4 s. Số đo cue lấy từ WAV đã qua đồ thị, không đo OGG trực tiếp. Khoảng nghỉ sau đuôi mỗi cue ≥0,8 s.\n\n';
  for (const group of ['keys', 'wave-cards', 'realm-ndc']) {
    const report = await ev(`(${renderGroup.toString()})(${JSON.stringify(group)})`);
    reports.push(report);
    const chunks = [];
    for (let n = 0; n < report.bytes; n += 384000) chunks.push(Buffer.from(await ev(`(()=>{const b=__pcm.subarray(${n},${n + 384000});let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);})()`), 'base64'));
    const raw = join(temp, group + '.f32'), wav = join(out, group + '.wav');
    await writeFile(raw, Buffer.concat(chunks));
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw, '-c:a', 'pcm_f32le', wav]);
    const labels = [{ at: 0, text: group + ' | NOT LISTENED' }];
    for (const cue of report.cues) {
      labels.push({ at: cue.at, text: `${cue.short ? 'key-word-short' : cue.id} | variant ${cue.variant} | ${cue.gain} dB | ${cue.bus}` });
      if (cue.id === 'realm-open') labels.push({ at: cue.at + .4, text: `realm-open + scribe-voice | variant 1 | ${cue.takes.map(t => (20 * Math.log10(t.gain)).toFixed(0)).join(' / ')} dB | ui` });
    }
    if (report.stress) for (const take of report.takes.filter(t => t.at >= report.stress.at)) labels.push({ at: take.at, text: `8 keys/s | ${take.id} | ${take.file.match(/-(\d)\.ogg$/)[1]} | ${(20 * Math.log10(take.gain)).toFixed(0)} dB` });
    const concat = [];
    for (const [index, label] of labels.entries()) {
      // Typography-only video slates; no image generation, art, or game/VFX capture.
      const jpeg = await ev(`(()=>{const c=document.createElement('canvas');c.width=1280;c.height=720;const x=c.getContext('2d');x.fillStyle='#11141b';x.fillRect(0,0,1280,720);x.fillStyle='#eee';x.font='26px Arial';x.textAlign='center';x.fillText(${JSON.stringify(group)},640,270);x.fillText(${JSON.stringify(label.text)},640,350);x.font='20px Arial';x.fillText('Runtime gain unchanged | NOT LISTENED',640,430);return c.toDataURL('image/jpeg',.9).split(',')[1];})()`);
      const file = join(temp, group + '-' + index + '.jpg'); await writeFile(file, Buffer.from(jpeg, 'base64'));
      concat.push(`file '${file}'\noption framerate 1000\nduration ${((labels[index + 1]?.at ?? report.duration) - label.at).toFixed(6)}`);
      if (index === labels.length - 1) concat.push(`file '${file}'\noption framerate 1000`);
    }
    const list = join(temp, group + '.concat'); await writeFile(list, concat.join('\n'));
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', wav, '-t', String(report.duration), '-c:v', 'libx264', '-preset', 'fast', '-crf', '22', '-pix_fmt', 'yuv420p', '-vf', 'fps=40', '-video_track_timescale', '1000', '-c:a', 'alac', '-movflags', '+faststart', '-threads', '4', join(out, group + '.mp4')]);
    const expected = group === 'keys' ? 20 : group === 'wave-cards' ? 10 : 18;
    md += `## ${group}\n\nCatalog: ${report.cues.length}/${expected} cue${report.cues.length === expected ? ', khớp phiếu' : '; lệch do tập id/biến thể hiện tại của catalog (xem cue-log.json)'}.\n\n| Id | Nhóm | Biến thể | Giây | Gain runtime dB | LUFS-M max | dBTP |\n|---|---|---:|---:|---:|---:|---:|\n`;
    for (const cue of report.cues) {
      const levels = await meter(wav, cue.at, cue.window); cue.levels = levels;
      md += `| ${cue.short ? 'key-word-short' : cue.id} | ${group} | ${cue.variant} | ${cue.at.toFixed(3)} | ${cue.gain}${cue.id === 'realm-open' ? ' / scribe ' + (20 * Math.log10(cue.takes[1].gain)).toFixed(0) : ''} | ${levels.m.toFixed(1)} | ${levels.tp.toFixed(1)} |\n`;
    }
    const full = await meter(wav); report.levels = full;
    md += `\nCả clip: **${full.i.toFixed(1)} LUFS-I; ${full.tp.toFixed(1)} dBTP**; dài ${report.duration.toFixed(3)} s.\n\n`;
    if (report.stress) md += `Đoạn gõ: ${report.stress.at.toFixed(3)}–${(report.stress.at + 10).toFixed(3)} s; 80 input, 8 phím/s qua onEvents/frame. Trần đọc từ hooks.ts: ${cap}; tối đa quan sát ${report.stress.maxVoices} voice. Với đuôi phím ngắn, nhịp này không chạm trần; không kéo dài âm hoặc thêm cue giả để ép đủ tám voice.\n\n`;
    console.log(group, report.cues.length, full);
  }
  if (errors.length || networkErrors.length) throw Error(JSON.stringify({ errors, networkErrors }));
  await writeFile(join(out, 'LEVELS.md'), md);
  await writeFile(join(out, 'cue-log.json'), JSON.stringify(reports, null, 2) + '\n');
} finally {
  await capture.cleanup(); await server?.close(); await rm(temp, { recursive: true, force: true });
}
