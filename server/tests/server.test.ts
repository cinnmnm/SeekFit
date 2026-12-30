/* Runs the real server on an empty database. Usage: POCKETBASE=path/to/pocketbase node --test server/tests/*.test.ts */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const root = path.join(import.meta.dirname, '..');
const data = mkdtempSync(path.join(tmpdir(), 'seekfit-server-'));
const flags = [`--dir=${data}`, `--hooksDir=${path.join(root, 'pb_hooks')}`, `--migrationsDir=${path.join(root, 'pb_migrations')}`];
const pb = process.env.POCKETBASE!;
const base = 'http://127.0.0.1:8099';
const cli = (...a: string[]) => execFileSync(pb, [...a, ...flags], { encoding: 'utf8' });
const invite = () => cli('invite').trim().split(/\s+/).pop()!;
const call = async (p: string, body?: unknown, token?: string) => {
  const form = body instanceof FormData;
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { ...(token && { Authorization: token }), ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) as any };
};
const signUp = (email: string, code: string) => call('/api/collections/users/records', { email, password: 'correct horse', passwordConfirm: 'correct horse', invite: code });
const signIn = (email: string, password = 'correct horse') => call('/api/collections/users/auth-with-password', { identity: email, password });
const upload = (table: string, token: string, owner: string, fields: Record<string, string>, type: string, content = 'x') => {
  const f = new FormData();
  f.set('owner', owner);
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  f.set('file', new Blob([content], { type }), 'file.bin');
  return call(`/api/collections/${table}/records`, f, token);
};
// The smallest valid PNG.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const photo = (token: string, owner: string, key: string) => {
  const f = new FormData();
  f.set('owner', owner); f.set('key', key); f.set('file', new Blob([png], { type: 'image/png' }), 'p.png');
  return call('/api/collections/photos/records', f, token);
};

const pause = () => new Promise((r) => setTimeout(r, 10_500));

let server: ReturnType<typeof spawn>;
const codes: string[] = [];
before(async () => {
  cli('migrate', 'up');
  codes.push(invite(), invite());
  server = spawn(pb, ['serve', '--http=127.0.0.1:8099', ...flags], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) return; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('the server did not start');
});
after(async () => { server.kill(); await new Promise((r) => setTimeout(r, 500)); rmSync(data, { recursive: true, force: true }); });

let ann: { token: string; id: string }, bob: { token: string; id: string };
test('an account needs an unused invitation code', async () => {
  assert.match(codes[0], /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.equal((await signUp('ann@example.com', 'WRONG-CODES')).status, 400);
  assert.equal((await call('/api/collections/users/records', { email: 'ann@example.com', password: 'short', passwordConfirm: 'short', invite: codes[0] })).status, 400);
  assert.equal((await signUp('ann@example.com', codes[0].toLowerCase())).status, 200, 'a failed attempt does not spend the code');
  const again = await signUp('eve@example.com', codes[0]);
  assert.equal(again.status, 400);
  assert.match(again.json.message, /invitation/);
  assert.equal((await signUp('bob@example.com', codes[1])).status, 200);
  assert.notEqual((await call('/api/collections/invites/records')).status, 200);
});
test('signing in again ends the earlier session, a wrong password does not', async () => {
  const first = await signIn('ann@example.com');
  assert.equal(first.status, 200);
  assert.equal((await signIn('ann@example.com', 'wrong password')).status, 400);
  assert.equal((await call('/api/seekfit/peek', { email: 'ann@example.com', password: 'correct horse' })).json.backup, null);
  assert.equal((await call('/api/collections/users/auth-refresh', {}, first.json.token)).status, 200);
  const second = await signIn('ann@example.com');
  assert.equal((await call('/api/collections/users/auth-refresh', {}, first.json.token)).status, 401);
  ann = { token: second.json.token, id: second.json.record.id };
  const b = await signIn('bob@example.com');
  bob = { token: b.json.token, id: b.json.record.id };
});
test('nobody sees or writes another person\'s data', async () => {
  assert.equal((await photo(ann.token, ann.id, 'p1')).status, 200);
  assert.equal((await photo(ann.token, ann.id, 'p1')).status, 400, 'the same photo twice');
  assert.equal((await photo(bob.token, bob.id, 'p1')).status, 200, 'the same key for someone else');
  assert.equal((await photo(bob.token, ann.id, 'p2')).status, 400);
  const made = await upload('backups', ann.token, ann.id, { clothes: '2', outfits: '1' }, 'application/gzip');
  assert.equal(made.status, 200);
  assert.equal((await call('/api/collections/backups/records', undefined, bob.token)).json.totalItems, 0);
  assert.equal((await call('/api/collections/photos/records', undefined, bob.token)).json.totalItems, 1);
  assert.equal((await call('/api/collections/photos/records')).json.totalItems, 0);
  const file = `/api/files/backups/${made.json.id}/${made.json.file}`;
  assert.notEqual((await fetch(base + file)).status, 200);
  const key = (t: string) => call('/api/files/token', {}, t).then((r) => r.json.token);
  assert.notEqual((await fetch(`${base}${file}?token=${await key(bob.token)}`)).status, 200);
  assert.equal(await (await fetch(`${base}${file}?token=${await key(ann.token)}`)).text(), 'x');
});
test('a phone can remove its own photos, and nobody else\'s', async () => {
  const mine = (await photo(ann.token, ann.id, 'gone')).json.id;
  const remove = (token?: string) => fetch(`${base}/api/collections/photos/records/${mine}`, { method: 'DELETE', headers: token ? { Authorization: token } : {} }).then((r) => r.status);
  assert.deepEqual([await remove(), await remove(bob.token), await remove(ann.token)], [404, 404, 204]);
});
test('an account holds a limited number of photos', async () => {
  const limit = (...a: string[]) => { try { return cli('limit', ...a).trim(); } catch (e) { return `failed: ${(e as { stdout: string }).stdout}`; } };
  const room = async (t?: string) => { const r = await call('/api/seekfit/room', undefined, t); return r.status === 200 ? r.json.limit : r.status; };
  assert.deepEqual([await room(), await room(ann.token)], [401, 2000]);
  assert.match(limit('ann@example.com'), /Room for 2000 photos.* 1 of at most 6000 files/);
  assert.match(limit('nobody@example.com', '5'), /^failed: .*no account/);
  assert.match(limit('ann@example.com', 'many'), /^failed/);
  assert.match(limit('ann@example.com', '1'), /Room for 1 photos.* 1 of at most 3 files/);
  assert.equal(await room(ann.token), 1);
  await fetch(`${base}/api/collections/users/records/${ann.id}`, { method: 'PATCH', headers: { Authorization: ann.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ photo_limit: 9000 }) });
  assert.equal(await room(ann.token), 1, 'nobody can change their own limit');
  const second = await photo(ann.token, ann.id, 'fits');
  assert.equal(second.status, 200);
  assert.equal((await photo(ann.token, ann.id, 'original')).status, 200, 'a photo can have two hidden versions');
  const refused = await photo(ann.token, ann.id, 'too many');
  assert.equal(refused.status, 400);
  assert.match(refused.json.message, /The 1 photos .* contact Ania/);
  assert.equal((await photo(bob.token, bob.id, 'other account')).status, 200);
  for (const [who, id] of [[ann, second.json.id]] as const) assert.equal((await fetch(`${base}/api/collections/photos/records/${id}`, { method: 'DELETE', headers: { Authorization: who.token } })).status, 204);
  assert.equal((await photo(ann.token, ann.id, 'fits again')).status, 200);
  limit('ann@example.com', '2000');
});
test('old backups are cleared, the newest stay', async () => {
  let last = '';
  for (let i = 0; i < 6; i++) last = (await upload('backups', ann.token, ann.id, { clothes: String(i), outfits: '0' }, 'application/gzip')).json.id;
  const list = (await call('/api/collections/backups/records?sort=-created', undefined, ann.token)).json;
  assert.equal(list.totalItems, 3);
  const peek = (await call('/api/seekfit/peek', { email: 'ann@example.com', password: 'correct horse' })).json.backup;
  assert.equal(peek.id, last);
  assert.equal(peek.clothes, 5);
});
test('the server owner can set a new password', async () => {
  const set = (email: string, password?: string) => {
    try { return execFileSync(pb, ['password', email, ...flags], { encoding: 'utf8', env: { ...process.env, SEEKFIT_PASSWORD: password ?? '' } }); } catch (e) { return `failed: ${(e as { stdout: string }).stdout}`; }
  };
  await pause(); // the limit on sign-ins
  const before = await signIn('bob@example.com');
  assert.match(set('nobody@example.com', 'a new password'), /^failed: .*There is no account[^]*bob@example\.com/);
  assert.match(set('bob@example.com'), /Account found/);
  assert.match(set('bob@example.com', 'short'), /^failed: .*8 characters/);
  assert.equal((await signIn('bob@example.com')).status, 200, 'nothing changed so far');
  assert.match(set(' Bob@example.com', 'a new password'), /is set/);
  const now = await signIn('bob@example.com', 'a new password');
  assert.equal(now.status, 200);
  assert.equal((await signIn('bob@example.com')).status, 400);
  assert.equal((await call('/api/collections/users/auth-refresh', {}, before.json.token)).status, 401);
  bob = { token: now.json.token, id: now.json.record.id };
  await pause();
});
test('deleting an account deletes everything in it', async () => {
  const r = await fetch(`${base}/api/collections/users/records/${ann.id}`, { method: 'DELETE', headers: { Authorization: ann.token } });
  assert.equal(r.status, 204);
  assert.equal((await signIn('ann@example.com')).status, 400);
  assert.equal((await call('/api/collections/photos/records', undefined, bob.token)).json.totalItems, 2);
});
