/* The app's backup against the real server program. Needs POCKETBASE=path/to/pocketbase, and is skipped without it. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createRepo, type Db } from '../src/data/repo.ts';
import { createCloud, LIMIT, SignedOut, type Session } from '../src/lib/cloud.ts';

const pb = process.env.POCKETBASE;
const skip = !pb && 'POCKETBASE is not set';
const base = 'http://127.0.0.1:8098';
const root = path.join(import.meta.dirname, '../../server');
const data = mkdtempSync(path.join(tmpdir(), 'seekfit-backup-'));
const flags = [`--dir=${data}`, `--hooksDir=${path.join(root, 'pb_hooks')}`, `--migrationsDir=${path.join(root, 'pb_migrations')}`];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** A phone with its own database and photo files. */
const phone = async () => {
  const s = new DatabaseSync(':memory:');
  const db: Db = {
    execAsync: async (q) => { s.exec(q); }, runAsync: async (q, p) => s.prepare(q).run(...p), getAllAsync: async (q, p) => s.prepare(q).all(...p) as any,
    withTransactionAsync: async (w) => { s.exec('BEGIN'); try { await w(); s.exec('COMMIT'); } catch (e) { s.exec('ROLLBACK'); throw e; } },
  };
  const repo = createRepo(db, () => crypto.randomUUID());
  await repo.migrate();
  const photos = new Map<string, Uint8Array>();
  const cloud = createCloud(base, {
    has: (p) => photos.has(p), photoPart: (p) => new Blob([photos.get(p)! as BlobPart], { type: 'image/png' }), dataPart: (b) => new Blob([b as BlobPart]),
    save: async (url, p) => { const r = await fetch(url); assert.equal(r.status, 200); photos.set(p, new Uint8Array(await r.arrayBuffer())); },
  });
  const add = async (name: string, photo?: string) => {
    if (photo) { photos.set(photo, new Uint8Array(png)); await repo.addPhoto(photo, 1, 1); }
    return repo.saveClothing({ name, category: 'Tops', size: '', brand: '', price: null, purchaseDate: null, notes: '', status: 'available', photoId: photo ?? null, colors: ['Blue'], materials: [], care: [], tags: [] });
  };
  return { repo, photos, cloud, add };
};

let server: ReturnType<typeof spawn>;
let code = '';
before(async () => {
  if (!pb) return;
  execFileSync(pb, ['migrate', 'up', ...flags]);
  code = execFileSync(pb, ['invite', ...flags], { encoding: 'utf8' }).trim().split(/\s+/).pop()!;
  server = spawn(pb, ['serve', '--http=127.0.0.1:8098', ...flags], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) return; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('the server did not start');
});
after(async () => { server?.kill(); await new Promise((r) => setTimeout(r, 500)); rmSync(data, { recursive: true, force: true }); });

test('moving to a new phone brings everything along', { skip }, async () => {
  const old = await phone(), fresh = await phone();
  const email = 'ann@example.com', password = 'correct horse';
  await old.add('Shirt', 'ph1');
  const second = await old.add('Skirt', 'ph2');

  await assert.rejects(old.cloud.signUp(email, password, 'NOPE'), /invitation/);
  await assert.rejects(old.cloud.signUp('no address', password, code), /e-mail/);
  await assert.rejects(old.cloud.signUp(email, 'short', code), /8 characters/);
  const a: Session = await old.cloud.signUp(email, password, code);

  const left: number[] = [];
  const at = await old.cloud.backUp(a, old.repo, (n) => left.push(n));
  assert.deepEqual(left, [2, 1, 0]);
  assert.equal(await old.cloud.backUp(a, old.repo, (n) => left.push(n)), at, 'nothing new, so no new backup');
  assert.deepEqual(left, [2, 1, 0, 0]);
  await old.repo.deleteClothing(second);
  await old.add('Hat', 'ph3');
  await old.cloud.backUp(a, old.repo);
  const onServer = async () => ((await (await fetch(`${base}/api/collections/photos/records`, { headers: { Authorization: a.token } })).json()) as { items: { key: string }[] }).items.map((p) => p.key).sort();
  assert.deepEqual(await onServer(), ['ph1', 'ph3'], 'the photo of the deleted skirt is gone');
  await old.repo.restoreClothing(second);
  await old.cloud.backUp(a, old.repo);
  assert.deepEqual(await onServer(), ['ph1', 'ph2', 'ph3'], 'undo brings it back');
  await old.repo.deleteClothing(second);
  await old.cloud.backUp(a, old.repo);

  // Room for 1 photo is room for 3 files, and files that are no longer needed go before new ones come.
  execFileSync(pb!, ['limit', email, '1', ...flags]);
  const hat = (await old.repo.clothes()).find((c) => c.name === 'Hat')!;
  const wear = async (item: typeof hat, id: string, sourceId: string | null = null) => { old.photos.set(id, new Uint8Array(png)); await old.repo.addPhoto(id, 1, 1, { sourceId }); await old.repo.saveClothing({ ...item, photoId: id }, item.id); };
  await wear(hat, 'cut4', 'ph3');
  await old.cloud.backUp(a, old.repo);
  assert.deepEqual(await onServer(), ['cut4', 'ph1', 'ph3'], 'the original of a cut-out is kept');
  await wear(hat, 'ph4');
  await old.cloud.backUp(a, old.repo);
  assert.deepEqual(await onServer(), ['ph1', 'ph4'], 'a replaced photo and its original are gone');
  assert.equal(await old.repo.getSetting(LIMIT), '1');
  const extra = [await old.add('Fits', 'ph5'), await old.add('One too many', 'ph6')];
  await assert.rejects(old.cloud.backUp(a, old.repo), /contact Ania/);
  for (const id of extra) await old.repo.deleteClothing(id);
  execFileSync(pb!, ['limit', email, '2000', ...flags]);
  await old.cloud.backUp(a, old.repo);
  assert.deepEqual(await onServer(), ['ph1', 'ph4']);

  await assert.rejects(fresh.cloud.peek(email, 'wrong password'), /not correct/);
  const last = await fresh.cloud.peek(email, password);
  assert.equal(last!.clothes, 2);
  await old.cloud.backUp(a, old.repo); // looking does not end the old session

  const b = await fresh.cloud.signIn(email, password);
  await fresh.add('Unwanted');
  assert.equal(await fresh.cloud.restore(b, fresh.repo), 0);
  assert.deepEqual(await fresh.repo.clothes(), await old.repo.clothes());
  assert.deepEqual([...fresh.photos.keys()].sort(), ['ph1', 'ph4']);
  assert.deepEqual(Buffer.from(fresh.photos.get('ph1')!), png);

  await old.add('Too late');
  await assert.rejects(old.cloud.backUp(a, old.repo), SignedOut);
  assert.equal((await fresh.cloud.peek(email, password))!.id, last!.id);

  const c = await fresh.cloud.changePassword(b, password, 'another password');
  await assert.rejects(fresh.cloud.backUp(b, fresh.repo), SignedOut);
  await fresh.cloud.backUp(c, fresh.repo);
  await fresh.cloud.deleteAccount(c);
  await assert.rejects(fresh.cloud.backUp(c, fresh.repo), SignedOut);
});
