import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import sharp from 'sharp';
import { migrateCharacterThumbnails } from '../scripts/migrate-character-thumbnails.mjs';
import * as cropUtils from '../src/lib/portraitCrop.ts';
import { preparePortraitCategories } from '../src/lib/characterPortraits.ts';

test('migration crops existing and legacy expressions, preserves originals and is repeatable', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'character-thumbnails-'));
  try {
    const imageRoot = path.join(root, 'images/characters/test');
    await fs.mkdir(imageRoot, { recursive: true });
    const input = await sharp({ create: { width: 400, height: 200, channels: 4, background: '#aa5555' } }).composite([
      { input: await sharp({ create: { width: 200, height: 200, channels: 4, background: '#5555aa' } }).png().toBuffer(), left: 0, top: 0 },
    ]).png().toBuffer();
    await fs.writeFile(path.join(imageRoot, 'original.png'), input);
    const src = '/AfterTheRoll/images/characters/test/original.png';
    const indexPath = path.join(root, 'characters.json');
    const character = { id: 'test', portrait: { original: src, cropped: '/crop.webp', crop: { x: 1, y: 0, zoom: 1 } } };
    await fs.writeFile(indexPath, JSON.stringify({ characters: [character, { ...character, id: 'legacy' }] }));
    const result = await migrateCharacterThumbnails(indexPath, root);
    assert.equal(result.generated, 2);
    const migrated = JSON.parse(await fs.readFile(indexPath, 'utf8'));
    for (const item of migrated.characters) {
      const expression = item.portraitCategories[0].expressions[0];
      assert.equal(expression.src, src);
      const thumbnail = path.join(root, expression.thumbnail.slice(1));
      const thumbnailData = await fs.readFile(thumbnail);
      const info = await sharp(thumbnailData).metadata();
      assert.equal(info.width, 256);
      assert.equal(info.height, 256);
      assert.equal(info.format, 'webp');
      const { data } = await sharp(thumbnailData).raw().toBuffer({ resolveWithObject: true });
      assert.ok(data[0] > data[2], 'the right-hand square is red, preserving the saved crop anchor');
    }
    assert.deepEqual(await fs.readFile(path.join(imageRoot, 'original.png')), input);
    const snapshot = await fs.readFile(indexPath, 'utf8');
    assert.equal((await migrateCharacterThumbnails(indexPath, root)).generated, 0);
    assert.equal(await fs.readFile(indexPath, 'utf8'), snapshot);
    migrated.characters[0].portraitCategories[0].expressions[0].src = '/images/characters/test/missing.png';
    delete migrated.characters[0].portraitCategories[0].expressions[0].thumbnail;
    await fs.writeFile(indexPath, JSON.stringify(migrated));
    const beforeFailure = await fs.readFile(indexPath, 'utf8');
    await assert.rejects(migrateCharacterThumbnails(indexPath, root), /ENOENT/);
    assert.equal(await fs.readFile(indexPath, 'utf8'), beforeFailure, 'failed migrations do not publish a partial index');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('upload thumbnails use local files, preserve unchanged thumbnails, and regenerate after crop changes', async () => {
  const draws = [];
  const requests = [];
  let revoked = 0;
  const testModule = { exports: {} };
  const source = await fs.readFile(new URL('../src/lib/portraitThumbnails.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(code, {
    module: testModule, exports: testModule.exports, File, crypto,
    URL: { createObjectURL: () => 'blob:local', revokeObjectURL: () => revoked++ },
    window: { Image: class { naturalWidth = 800; naturalHeight = 1200; set src(value) { this.onload(); } } },
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: (...args) => draws.push(args.slice(1)) }), toBlob: (callback) => callback(new Blob(['thumbnail'], { type: 'image/webp' })) }) },
    fetch: async (url) => { requests.push(url); return { ok: true, blob: async () => new Blob(['original']) }; },
    require: () => cropUtils,
  });
  const file = new File(['portrait'], 'smile.png');
  const drafts = [{ id: 'default', name: '기본', expressions: [
    { id: 'neutral', name: '기본', src: '/original.png', thumbnail: '/existing.webp' },
    { id: 'smile', name: '웃음', src: '', file },
  ] }];
  const crop = { x: 0, y: -1, zoom: 2 };
  const prepared = preparePortraitCategories('test', drafts);
  const result = await testModule.exports.preparePortraitThumbnails('test', prepared, drafts, crop);
  assert.equal(result.categories[0].expressions[0].thumbnail, '/existing.webp');
  assert.equal(result.assets.length, 2, 'new original and generated thumbnail are both uploaded');
  assert.ok(result.categories[0].expressions[1].thumbnail.endsWith('.webp'));
  assert.deepEqual(requests, [], 'local files do not require network requests');
  assert.deepEqual(draws[0], [200, 0, 400, 400, 0, 0, 256, 256]);
  assert.equal(revoked, 1);
  const changed = await testModule.exports.preparePortraitThumbnails('test', prepared, drafts, crop, { regenerate: true });
  assert.notEqual(changed.categories[0].expressions[0].thumbnail, '/existing.webp');
  assert.deepEqual(requests, ['/original.png']);
  assert.equal(revoked, 3);
  assert.equal(prepared.categories[0].expressions[0].thumbnail, '/existing.webp', 'saved data is not mutated');
});
