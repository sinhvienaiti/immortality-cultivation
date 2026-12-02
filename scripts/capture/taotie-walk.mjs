/** xa51: real-clock in-game locomotion, authored contacts and planted-foot evidence. */
import { mkdir, writeFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createCapture, run, sleep, key } from './lib/capture-core.mjs';
const root = new URL('../..', import.meta.url).pathname;
const review = '/Volumes/SS990TPRO/htdocs/typing-game-review';
const out = join(review, 'owner-review/2026-12-02/tu-tien/taotie-walk');
const work = join(review, 'captures/tu-tien/taotie-walk');
const reduced = process.env.REDUCED === '1', tag = reduced ? 'reduced' : 'normal';
const exceptions = [], networkErrors = [];
const cap = createCapture({ root, reviewRoot: review, chrome: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, autoplay: true, exceptions, networkErrors });
const { evaluate, send } = cap;
const meter = `(() => {
  window.__walkAudio = [];
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(...args) {
    const result = connect.apply(this, args);
    if (args[0] instanceof AudioDestinationNode) { const d = this.context.createMediaStreamDestination(); connect.call(this, d); window.__walkAudio.push(d.stream); }
    return result;
  };
})()`;
try {
  await mkdir(out, { recursive: true }); await mkdir(work, { recursive: true });
  await writeFile(join(work, 'ABOUT.md'), 'purpose: Kiểm tra Walk Taotie, nhịp chân và nhật ký kiểm tra xa51.\nmade-by: Codex, 02/12/2026.\ndoc: docs/codex-queue/xa51-report.md\ndelete-when: Sau khi chủ dự án duyệt Walk.\n');
  await cap.start(); await send('Page.addScriptToEvaluateOnNewDocument', { source: meter });
  if (reduced) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.navigate', { url: 'http://127.0.0.1:3019/?mode=survival&arena=open&debug=1&q=high&seed=1&wpm=35&review=0&speech=0' });
  for (let i = 0; i < 180; i++) { if (await evaluate('window.__ic?.ready === true')) break; if (i === 179) throw Error('Preload timeout'); await sleep(500); }
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 960, y: 540, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 960, y: 540, button: 'left', clickCount: 1 }); await key(send, 'Enter');
  await cap.waitFor("window.__ic.state().phase === 'wave' && !window.__ic.state().paused", { timeoutMs: 20000 });
  await evaluate(`(async () => {
    const { BossAnimator } = await import('/src/view/boss-model.ts');
    const { subscribeViewSound } = await import('/src/audio/skill-cues.ts');
    window.__walkSamples = []; window.__walkMarkers = []; window.__walkSounds = []; window.__walkShakes = [];
    subscribeViewSound(cue => { if (cue.kind === 'footstep') window.__walkSounds.push({ at: performance.now(), ...cue }); });
    const update = BossAnimator.prototype.update;
    BossAnimator.prototype.update = function(dt) {
      update.call(this, dt);
      const root = this.model.parent;
      if (root?.name !== 'boss-taotie-approved-31-bones' || !dt) return;
      let scene = root; while (scene.parent) scene = scene.parent;
      if (!scene.userData.walkMeter) {
        scene.userData.walkMeter = true;
        const before = scene.onBeforeRender;
        scene.onBeforeRender = function(...args) { const camera = args[2], p = camera.position.clone(); before.apply(this, args); const delta = p.distanceTo(camera.position); if (delta > 0) window.__walkShakes.push({ at: performance.now(), delta }); };
      }
      root.updateMatrixWorld(true);
      const point = new this.model.position.constructor();
      const feet = {};
      for (const [event, bone] of [['foot_bl','foot_l'],['foot_fl','hand_l'],['foot_br','foot_r'],['foot_fr','hand_r']]) {
        this.model.getObjectByName(bone).getWorldPosition(point); feet[event] = point.toArray();
      }
      const w = window.__ic.world(), b = w.beasts.list.find(b => b.alive && b.species === 'taotie');
      window.__walkSamples.push({ at: performance.now(), tick: w.tick, dt, clip: this.clipName, time: this.clipTime, rate: this.current?.getEffectiveTimeScale(), root: root.position.toArray(), heading: root.rotation.y, sim: b ? [b.x/60000,b.z/60000] : null, feet });
    };
    const markers = BossAnimator.prototype.takeMarkers;
    BossAnimator.prototype.takeMarkers = function() { const es = markers.call(this); if (this.clipName === 'Walk') for (const event of es) window.__walkMarkers.push({ at: performance.now(), tick: window.__ic.world().tick, time: this.clipTime, event }); return es; };
  })()`);
  await evaluate("window.__ic.summonBoss(17, 'taotie')");
  await cap.waitFor("window.__ic.world().boss.phase === 1", { timeoutMs: 20000 });
  await evaluate(`(() => { const w = window.__ic.world(), l = window.__ic.local(), b = w.beasts.list.find(b => b.alive && b.species === 'taotie'); b.x = l.x; b.z = l.z - 17 * 60000; b.attackAt = w.tick + 10; })()`);
  await cap.waitFor('window.__ic.world().boss.strikes > 0', { timeoutMs: 20000 });
  await sleep(1200);
  // Preserve the opening attack, then leave a clear approach/stop interval for the camera.
  await evaluate(`(() => { const w = window.__ic.world(), l = window.__ic.local(); l.autoNext = 1000000; l.hp = l.hpMax = 10000; w.phase = 'boss'; w.phaseEndsAt = -1; w.waves.bossStarted = true;
    const b = w.beasts.list.find(b => b.alive && b.species === 'taotie');
    window.__walkHold = setInterval(() => { b.attackAt = w.tick + 100000; }, 10);
    for (const f of w.beasts.list) if (f.alive && !f.boss) { f.hardUntil = w.tick + 100000; f.attackAt = w.tick + 100000; }
  })()`);
  await evaluate(`(() => { const stream = document.querySelector('canvas').captureStream(30); for (const s of window.__walkAudio) for (const t of s.getAudioTracks()) stream.addTrack(t);
    const chunks = [], rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 4500000 });
    window.__walkRecord = { rec, chunks }; rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); }; rec.start(250);
  })()`);
  for (let i = 0; i < 18; i++) {
    await sleep(1000);
    if ([1, 4, 6, 8, 12, 16].includes(i)) await cap.shot(join(work, `${tag}-${i}.jpg`));
    if (i === 11) {
      // Real movement input makes the hero leave the hold band, then the boss follows again.
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' });
    }
    if (i === 13) await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' });
  }
  const payload = await evaluate(`new Promise(resolve => { const s = window.__walkRecord; s.rec.onstop = async () => { const b = new Uint8Array(await new Blob(s.chunks, { type:s.rec.mimeType }).arrayBuffer()); let text = ''; for (let i=0;i<b.length;i+=32768) text += String.fromCharCode(...b.subarray(i,i+32768)); resolve(btoa(text)); }; s.rec.stop(); })`);
  const webm = join(work, `${tag}.webm`); await writeFile(webm, Buffer.from(payload, 'base64'));
  await evaluate("clearInterval(window.__walkHold)");
  const evidence = await evaluate('({ samples: window.__walkSamples, markers: window.__walkMarkers, sounds: window.__walkSounds, shakes: window.__walkShakes, state: window.__ic.state() })');
  await writeFile(join(work, `${tag}.json`), JSON.stringify({ reduced, ...evidence, exceptions, networkErrors }, null, 2));
  const walks = evidence.samples.filter(s => s.clip === 'Walk');
  if (!walks.length || !evidence.markers.length || evidence.sounds.length < evidence.markers.length) throw Error('Missing walking/footstep evidence');
  for (const event of ['foot_bl', 'foot_fl', 'foot_br', 'foot_fr']) if (!evidence.markers.some(m => m.event === event)) throw Error('Missing contact ' + event);
  if (reduced && evidence.shakes.length) throw Error('Reduced motion camera moved');
  if (exceptions.length || networkErrors.length) throw Error('Browser/network errors: ' + JSON.stringify({ exceptions, networkErrors }));
  const video = join(out, reduced ? 'taotie-walk-reduced.mp4' : 'taotie-walk-ingame.mp4');
  await run('/opt/homebrew/bin/ffmpeg', ['-v','error','-y','-i',webm,'-c:v','libx264','-crf','25','-preset','medium','-threads','4','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart',video]);
  if ((await stat(video)).size > 20000000) throw Error('Video above 20 MB');
  await run('/opt/homebrew/bin/ffmpeg', ['-v','error','-y','-i',video,'-vf','fps=1,scale=480:-1,tile=6x4','-frames:v','1',join(out, `${tag}-contact.jpg`)]);
  await rm(webm);
  console.log(JSON.stringify({ video, bytes: (await stat(video)).size, samples: walks.length, markers: evidence.markers.length, sounds: evidence.sounds.length, exceptions, networkErrors }));
} catch (error) { await cap.shot(join(work, `${tag}-error.jpg`)).catch(() => {}); throw error; }
finally { const profile = cap.profile; try { await cap.cleanup(); } catch (error) { if (error.code !== 'ENOTEMPTY') throw error; await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 }); } }
