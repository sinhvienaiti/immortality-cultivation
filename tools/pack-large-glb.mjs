// Offline experiment. From the game root: node tools/pack-large-glb.mjs NEW_DIRECTORY
// Only these nine GLBs and their dependent buffers. No writes to public or dist.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

const root = 'assets/immortality-cultivation';
const blade = 'metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.';
const mass = 'fx/sword/mass/lab/vfx/' + blade;
const pair = stem => [stem + '.glb', stem + '.uastc.glb'];
const files = [
  ...pair('beasts/kings/taotie-a.rig-ours'),
  'fx/cloudpiercer-v3/lab/vfx/' + blade + 'v1.glb',
  ...pair(mass + 'lod1200'), ...pair(mass + 'v1'),
  'fx/sword-array-v3/vfx/' + blade + 'v1.glb',
  'fx/sword-guard-r16/vfx/' + blade + 'v1.glb',
];

const name = process.argv[2];
assert(process.argv.length === 3 && /^[a-zA-Z0-9_-]+$/.test(name), 'Expected a new directory name');
const out = resolve(name, root);
mkdirSync(name); // An existing file, directory or symlink is an error.
const written = new Set();
function emit(path, bytes) {
  assert(bytes.length > 0 && bytes.length <= 25 * 1024 * 1024, path);
  if (written.has(path)) return assert(readFileSync(path).equals(bytes), path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes, { flag: 'wx' });
  written.add(path);
}

for (const file of files) {
  const path = resolve('public', root, file);
  assert.equal(realpathSync(path), path);
  const glb = readFileSync(path);
  const header = Buffer.from(glb.subarray(0, 20));
  assert.equal(header.toString('ascii', 0, 4), 'glTF');
  assert.equal(header.readUInt32LE(4), 2);
  assert.equal(header.readUInt32LE(8), glb.length);
  assert.equal(header.readUInt32LE(16), 0x4e4f534a);
  const end = 20 + header.readUInt32LE(12);
  const original = glb.toString('utf8', 20, end).trimEnd();
  const json = JSON.parse(original);
  const fields = ['buffers', 'bufferViews'];
  const old = fields.map(key => JSON.stringify(json[key]));
  const bin = glb.subarray(end + 8);
  assert.equal(glb.readUInt32LE(end), bin.length);
  assert.equal(glb.readUInt32LE(end + 4), 0x004e4942);
  assert.deepEqual(json.buffers, [{ byteLength: bin.length }]);
  assert((json.extensionsUsed ?? []).every(key => key === 'KHR_texture_basisu'));

  // Preserve every byte, including alignment gaps. Never cut through a view.
  const images = new Set(json.images.map(image => image.bufferView));
  const views = json.bufferViews;
  const cuts = new Set([0, bin.length]);
  for (const index of images) {
    const view = views[index], start = view.byteOffset ?? 0;
    cuts.add(start);
    // Keep padding with its image, so no orphan buffer is left unread.
    const next = views.reduce((stop, v) => (v.byteOffset ?? 0) > start
      ? Math.min(stop, v.byteOffset) : stop, bin.length);
    cuts.add(next);
  }
  const bounds = [...cuts].sort((a, b) => a - b);
  const target = resolve(out, file);
  json.buffers = bounds.slice(1).map((stop, i) => {
    const start = bounds[i];
    assert(start % 4 === 0 && stop <= bin.length);
    const bytes = bin.subarray(start, stop);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const part = resolve(out, 'model-buffers', hash + '.bin');
    emit(part, bytes);
    return { byteLength: bytes.length, uri: relative(dirname(target), part).replaceAll('\\', '/') };
  });
  for (const view of views) {
    const at = view.byteOffset ?? 0;
    const index = bounds.findIndex(stop => stop > at) - 1;
    assert(view.buffer === 0 && index >= 0 && at + view.byteLength <= bounds[index + 1]);
    view.buffer = index;
    view.byteOffset = at - bounds[index];
  }

  // GLB 2.0 with just the JSON chunk. The boss worker may fetch this header twice.
  // Leave the exporter's original float spelling intact. Only accept these compact arrays.
  let source = original;
  for (const [i, key] of fields.entries()) {
    const prefix = '"' + key + '":';
    const chunks = source.split(prefix + old[i]);
    assert.equal(chunks.length, 2, key);
    source = chunks.join(prefix + JSON.stringify(json[key]));
  }
  assert.deepEqual(JSON.parse(source), json);
  const text = Buffer.from(source);
  const padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 0x20);
  text.copy(padded);
  header.writeUInt32LE(20 + padded.length, 8);
  header.writeUInt32LE(padded.length, 12);
  emit(target, Buffer.concat([header, padded]));
}
