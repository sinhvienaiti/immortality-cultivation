// From the game root: node tools/verify-large-glb.mjs PACKAGE_DIRECTORY
// Keep the expected heads independent of both the packer and the directory listing.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';

const root = 'assets/immortality-cultivation';
const sword = 'metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.';
const heads = [
  'beasts/kings/taotie-a.rig-ours.glb',
  'beasts/kings/taotie-a.rig-ours.uastc.glb',
  ...['fx/cloudpiercer-v3/lab/vfx', 'fx/sword-array-v3/vfx', 'fx/sword-guard-r16/vfx']
    .map(dir => dir + '/' + sword + 'v1.glb'),
  ...['lod1200', 'lod1200.uastc', 'v1', 'v1.uastc']
    .map(version => 'fx/sword/mass/lab/vfx/' + sword + version + '.glb'),
].map(path => root + '/' + path);

function read(path, size) {
  assert(realpathSync(path) === path, 'Unexpected link: ' + path);
  const stat = statSync(path);
  assert(stat.isFile() && (size === undefined || stat.size === size), 'Wrong file or size: ' + path);
  return readFileSync(path);
}

function parse(bytes, embedded) {
  const word = offset => bytes.readUInt32LE(offset);
  assert(word(0) === 0x46546c67 && word(4) === 2 && word(8) === bytes.length, 'Invalid GLB header');
  const end = 20 + word(12);
  assert(word(16) === 0x4e4f534a && end % 4 === 0 && end <= bytes.length, 'Invalid JSON chunk');
  const text = bytes.toString('utf8', 20, end);
  const json = JSON.parse(text);
  if (!embedded) {
    assert(end === bytes.length, 'Unexpected extra chunk');
    return { json, text };
  }
  const bin = bytes.subarray(end + 8);
  assert(word(end) === bin.length && word(end + 4) === 0x004e4942, 'Invalid original BIN');
  assert.deepEqual(json.buffers, [{ byteLength: bin.length }]);
  return { json, text, bin };
}

function verify(dir, head, parts) {
  const source = parse(read(resolve('public', head)), true);
  const { json, text } = parse(read(resolve(dir, head)), false);
  const { buffers, bufferViews, images } = json;

  // Compare consecutive ranges of the embedded BIN, including alignment bytes.
  // Require the canonical relative URI before opening anything from the header.
  let cursor = 0;
  const starts = buffers.map(({ byteLength, uri }, i) => {
    const start = cursor;
    cursor += byteLength;
    assert(Number.isSafeInteger(byteLength) && byteLength > 0 && cursor <= source.bin.length, 'Invalid buffer ' + i);
    const expected = source.bin.subarray(start, cursor);
    const hash = createHash('sha256').update(expected).digest('hex');
    const part = root + '/model-buffers/' + hash + '.bin';
    assert.deepEqual(buffers[i], { byteLength, uri: posix.relative(posix.dirname(head), part) }, 'Wrong URI or length: ' + part);
    const bytes = read(resolve(dir, dirname(head), uri), byteLength);
    assert(bytes.equals(expected), 'Wrong contents: ' + part);
    parts.add(part);
    return start;
  });
  assert(cursor === source.bin.length, 'Incomplete BIN');

  // Undo the relocation. The same bytes at a different offset do not suffice.
  assert(bufferViews.length === source.json.bufferViews.length, 'Wrong view count');
  for (const [i, view] of bufferViews.entries()) {
    const { buffer, byteOffset, byteLength } = view;
    assert(Number.isInteger(buffer) && buffers[buffer] && Number.isSafeInteger(byteOffset) &&
      byteOffset >= 0 && byteOffset + byteLength <= buffers[buffer].byteLength, 'Out of range: view ' + i);
    assert.deepEqual({ ...view, buffer: 0, byteOffset: starts[buffer] + byteOffset },
      source.json.bufferViews[i], 'Wrong view ' + i);
  }
  assert.deepEqual(images, source.json.images, 'Wrong image mapping');
  for (const { bufferView } of images) {
    const view = bufferViews[bufferView];
    // KTX2 may have more than three trailing bytes before the next view.
    const start = starts[view.buffer];
    const next = source.json.bufferViews.reduce((end, v) =>
      v.byteOffset > start ? Math.min(end, v.byteOffset) : end, source.bin.length);
    assert(view.byteOffset === 0 && start + buffers[view.buffer].byteLength === next,
      'Expected a separate image at view ' + bufferView);
  }

  // Only these two arrays may change. Preserve float spelling and check JSON padding too.
  let expected = source.text.trimEnd();
  for (const key of ['buffers', 'bufferViews']) {
    const field = '"' + key + '":';
    expected = expected.replace(field + JSON.stringify(source.json[key]), () => field + JSON.stringify(json[key]));
  }
  const padding = (4 - Buffer.byteLength(expected) % 4) % 4;
  assert(text === expected + ' '.repeat(padding), 'Unexpected GLB metadata or padding');
  return { views: bufferViews.length, images: images.length };
}

if (process.argv.length !== 3 || !process.argv[2]) {
  console.error('Usage: node tools/verify-large-glb.mjs PACKAGE_DIRECTORY');
  process.exitCode = 2;
} else {
  const parts = new Set(), errors = [];
  let views = 0, images = 0;
  for (const head of heads) {
    try {
      const counts = verify(process.argv[2], head, parts);
      views += counts.views;
      images += counts.images;
    } catch (error) {
      errors.push({ head, detail: error.message });
    }
  }
  console.log(JSON.stringify({ verified: heads.length - errors.length, bins: parts.size, views, images, errors }, null, 2));
  if (errors.length) process.exitCode = 1;
}
