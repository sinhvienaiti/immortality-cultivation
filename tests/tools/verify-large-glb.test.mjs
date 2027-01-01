// Run from the game root with the nine original GLBs: node --test tests/tools/verify-large-glb.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { globSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { after, before, test } from 'node:test';

const dir = 'glb-test-' + randomUUID();
const owners = new Map();
let created = false;
let heads, bins;
before(() => {
  // The packer refuses existing paths. Never mutate a caller-supplied directory.
  execFileSync(process.execPath, ['tools/pack-large-glb.mjs', dir]);
  created = true;
  heads = globSync('**/*.glb', { cwd: dir }).sort();
  bins = globSync('**/*.bin', { cwd: dir }).sort();
  assert.equal(heads.length, 9);
  assert.equal(bins.length, 19);
  for (const head of heads) {
    const { buffers } = JSON.parse(readFileSync(join(dir, head)).subarray(20));
    for (const { uri } of buffers) {
      const path = posix.join(posix.dirname(head), uri);
      assert.ok(bins.includes(path));
      if (!owners.has(path)) owners.set(path, []);
      owners.get(path).push(head);
    }
  }
  assert.equal(owners.size, bins.length);
});
after(() => { if (created) rmSync(dir, { recursive: true }); });

function check(affected = []) {
  const run = spawnSync(process.execPath, ['tools/verify-large-glb.mjs', dir], { encoding: 'utf8' });
  assert.equal(run.status, affected.length ? 1 : 0, run.stderr + run.stdout);
  const { verified, bins, views, images, errors } = JSON.parse(run.stdout);
  assert.equal(verified, heads.length - affected.length);
  if (!affected.length) assert.deepEqual([bins, views, images], [19, 901, 27]);
  assert.deepEqual(errors.map(e => e.head).sort(), [...affected].sort());
  return errors;
}

test('complete package including shared images', () => {
  check();
  assert.equal([...owners.values()].filter(list => list.length === 2).length, 3);
  assert.equal([...owners.values()].filter(list => list.length === 4).length, 1);
  assert.equal([...owners.values()].filter(list => list.length === 5).length, 3);
});

for (const mode of ['missing', 'truncated', 'one-byte']) {
  test(mode, async t => {
    for (const file of [...heads, ...bins]) {
      const affected = owners.get(file) ?? [file];
      await t.test(file + ' -> ' + affected.map(head => heads.indexOf(head) + 1).join(','), () => {
        const path = join(dir, file);
        const bytes = readFileSync(path);
        renameSync(path, path + '.saved');
        try {
          if (mode === 'truncated') writeFileSync(path, bytes.subarray(0, -1));
          if (mode === 'one-byte') {
            // Keep JSON parseable by changing one key character.
            const i = file.endsWith('.glb') ? bytes.indexOf('"asset"') + 1 : bytes.length >> 1;
            assert.ok(i > 0);
            bytes[i] ^= 1;
            writeFileSync(path, bytes);
          }
          for (const { detail } of check(affected)) {
            if (owners.has(file)) assert.ok(detail.includes(posix.basename(file)), detail);
          }
        } finally { renameSync(path + '.saved', path); }
      });
    }
  });
}

test('two broken shared images report the union of dependent heads', () => {
  const files = [2, 5].map(n => bins.find(file => owners.get(file).length === n));
  const paths = files.map(file => join(dir, file));
  for (const path of paths) renameSync(path, path + '.saved');
  try { check([...new Set(files.flatMap(file => owners.get(file)))]); }
  finally { for (const path of paths) renameSync(path + '.saved', path); }
});

test('reject a symlink even when its target contains the original bytes', () => {
  const file = bins.find(file => owners.get(file).length === 2);
  const path = join(dir, file);
  renameSync(path, path + '.saved');
  try {
    symlinkSync(resolve(path + '.saved'), path);
    check(owners.get(file));
  } finally {
    unlinkSync(path);
    renameSync(path + '.saved', path);
  }
});

const edits = {
  'encoded URI': j => { j.buffers[1].uri = j.buffers[1].uri.replace('../', '%2e%2e/'); },
  'escaping URI': j => { j.buffers[1].uri = '../'.repeat(16) + 'outside.bin'; },
  'remote URI': j => { j.buffers[1].uri = 'https://invalid.example/a.bin'; },
  'wrong local URI': j => { j.buffers[1].uri = j.buffers[2].uri; },
  'declared size': j => { j.buffers[1].byteLength--; },
  'view offset': j => { j.bufferViews[0].byteOffset++; },
  'image buffer': j => { j.bufferViews[j.images[0].bufferView].buffer = 2; },
  'image length': j => { j.bufferViews[j.images[0].bufferView].byteLength--; },
  'image URI': j => { j.images[0].uri = 'alt.png'; },
  'image index': j => { j.images[0].bufferView = j.images[1].bufferView; },
};
for (const [name, edit] of Object.entries(edits)) {
  test(name, () => {
    const head = heads.find(file => file.includes('cloudpiercer'));
    const path = join(dir, head);
    const original = readFileSync(path);
    const json = JSON.parse(original.subarray(20));
    const text = Buffer.from(JSON.stringify(json));
    assert.ok(original.subarray(20, 20 + text.length).equals(text));
    edit(json);
    const data = Buffer.from(JSON.stringify(json));
    const changed = Buffer.alloc(20 + Math.ceil(data.length / 4) * 4, 32);
    original.copy(changed, 0, 0, 20);
    changed.writeUInt32LE(changed.length, 8);
    changed.writeUInt32LE(changed.length - 20, 12);
    data.copy(changed, 20);
    try {
      writeFileSync(path, changed);
      check([head]);
    } finally { writeFileSync(path, original); }
  });
}

test('restored package', () => { check(); });
