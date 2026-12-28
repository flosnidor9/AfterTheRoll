import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/lib/trpgUpload.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const post = { folderSlug: '2026/test', slug: 'test', htmlPath: 'test.html', encrypted: true };
const passwordKey = '2026/test/test';
const sourcePath = 'public/images/afterTheRoll/2026/test/test.html';
const content = '<html>보관할 원본 로그</html>';

async function fixture({ plaintext = false, legacy = false, conflict = false, syncFailure = false, denied = false } = {}) {
  const writes = [];
  const reads = [];
  const blobs = new Map();
  let savedArchive;
  const module = { exports: {} };
  const firebase = {
    isEncryptedPasswordArchive: (data) => !!data && ['salt', 'iv', 'ciphertext', 'authTag'].every((key) => typeof data[key] === 'string'),
    loadTrpgPasswordArchive: async () => { if (denied) throw new Error('관리자 접근 거부'); return null; },
    saveTrpgPasswordArchive: async (data) => { if (syncFailure) throw new Error('offline'); savedArchive = data; },
  };
  let archive;
  let log;
  vm.runInNewContext(compiled, {
    module, exports: module.exports, crypto: webcrypto, TextEncoder, TextDecoder,
    require: (name) => { assert.equal(name, '@/lib/data/firebaseTrpgPasswords'); return firebase; },
    fetch: async (url, options = {}) => {
      const method = options.method ?? 'GET';
      if (method === 'GET') {
        reads.push(url);
        if (url.endsWith('/git/ref/heads/main')) return Response.json({ object: { sha: 'snapshot' } });
        if (url.endsWith('/contents/passwords.enc.json?ref=snapshot')) return new Response(archive);
        if (decodeURIComponent(url).endsWith(`/contents/${sourcePath}?ref=snapshot`)) return new Response(log);
        if (url.endsWith('/git/commits/snapshot')) return Response.json({ tree: { sha: 'base-tree' } });
      } else {
        const body = JSON.parse(options.body);
        writes.push({ url, method, body });
        if (url.endsWith('/git/blobs')) { const sha = `blob-${blobs.size}`; blobs.set(sha, body.content); return Response.json({ sha }); }
        if (url.endsWith('/git/trees')) return Response.json({ sha: 'new-tree' });
        if (url.endsWith('/git/commits')) return Response.json({ sha: 'new-commit' });
        if (url.endsWith('/git/refs/heads/main')) return new Response(null, { status: conflict ? 422 : 200 });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    },
  });
  const api = module.exports;
  archive = await api.encryptTrpgLogContent(JSON.stringify({ [legacy ? 'test' : passwordKey]: 'old-password', 'other/log': 'unchanged' }), 'master-key');
  log = plaintext ? content : await api.encryptTrpgLogContent(content, 'old-password');
  return {
    api, writes, reads, blobs,
    get savedArchive() { return savedArchive; },
    change: (overrides = {}) => api.changeTrpgLogPassword('github-token', overrides.post ?? post,
      overrides.currentPassword ?? 'old-password', overrides.newPassword ?? 'new-password', overrides.confirm ?? 'new-password', overrides.masterKey ?? 'master-key'),
  };
}

for (const plaintext of [false, true]) {
  test(`password rotation preserves ${plaintext ? 'plaintext' : 'encrypted'} log and updates archive in one commit`, async () => {
    const f = await fixture({ plaintext });
    await f.change();
    const tree = f.writes.find((request) => request.url.endsWith('/git/trees')).body;
    assert.deepEqual(tree.tree.map((file) => file.path).sort(), [sourcePath, 'passwords.enc.json'].sort());
    const encrypted = JSON.parse(f.blobs.get(tree.tree.find((file) => file.path === sourcePath).sha));
    assert.equal(await f.api.decryptWithMasterKey(encrypted, 'new-password'), content);
    await assert.rejects(f.api.decryptWithMasterKey(encrypted, 'old-password'));
    const archive = JSON.parse(f.blobs.get(tree.tree.find((file) => file.path === 'passwords.enc.json').sha));
    assert.deepEqual(JSON.parse(await f.api.decryptWithMasterKey(archive, 'master-key')), { [passwordKey]: 'new-password', 'other/log': 'unchanged' });
    assert.deepEqual({ ...f.savedArchive }, archive);
    assert.deepEqual(f.writes.at(-1).body, { sha: 'new-commit', force: false });
    assert.equal(f.reads.some((url) => url.includes('incoming')), false);
  });
}

test('legacy slug password remains available to other logs', async () => {
  const f = await fixture({ legacy: true });
  await f.change();
  const passwords = JSON.parse(await f.api.decryptWithMasterKey(f.savedArchive, 'master-key'));
  assert.equal(passwords.test, 'old-password');
  assert.equal(passwords[passwordKey], 'new-password');
});

for (const [overrides, message] of [
  [{ currentPassword: 'wrong' }, '기존 비밀번호가 올바르지 않습니다.'],
  [{ masterKey: 'wrong' }, '마스터키가 올바르지 않습니다.'],
  [{ confirm: 'different' }, '새 비밀번호와 확인이 일치하지 않습니다.'],
  [{ newPassword: '   ', confirm: '   ' }, '모든 항목을 입력해 주세요.'],
  [{ newPassword: 'old-password', confirm: 'old-password' }, '기존 비밀번호와 다른 새 비밀번호를 입력해 주세요.'],
  [{ post: { ...post, encrypted: false } }, '비공개 로그만 비밀번호를 변경할 수 있습니다.'],
]) {
  test(`rejects invalid input before writes: ${message}`, async () => {
    const f = await fixture();
    await assert.rejects(f.change(overrides), { message });
    assert.equal(f.writes.length, 0);
    assert.equal(f.savedArchive, undefined);
  });
}

test('server permission denial prevents repository access', async () => {
  const f = await fixture({ denied: true });
  await assert.rejects(f.change(), /관리자 접근 거부/);
  assert.equal(f.reads.length, 0);
  assert.equal(f.writes.length, 0);
});

test('concurrent repository changes do not overwrite the head or sync the archive', async () => {
  const f = await fixture({ conflict: true });
  await assert.rejects(f.change(), /다른 변경과 충돌/);
  assert.equal(f.savedArchive, undefined);
  const commit = f.writes.find((request) => request.url.endsWith('/git/commits'));
  assert.deepEqual(commit.body.parents, ['snapshot']);
  assert.equal(f.writes.at(-1).body.force, false);
});

test('sync failure explains that the password change was already saved', async () => {
  const f = await fixture({ syncFailure: true });
  await assert.rejects(f.change(), /비밀번호 변경은 저장되었습니다.*보관함 동기화에 실패/);
  assert.equal(f.writes.at(-1).method, 'PATCH');
});
