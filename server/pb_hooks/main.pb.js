/// <reference path="../pb_data/types.d.ts" />
// Every handler runs on its own and cannot see anything declared outside it.

/** New accounts need an unused invitation code. The code is only spent if the account is really created. */
onRecordCreateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next();
  const code = String(e.requestInfo().body['invite'] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const app = e.app;
  app.runInTransaction((tx) => {
    let invite;
    try { invite = tx.findFirstRecordByFilter('invites', 'code = {:code} && used = false', { code }); } catch (_) {
      throw new BadRequestError('This invitation code is not valid or has already been used.');
    }
    invite.set('used', true);
    tx.save(invite);
    e.app = tx;
    e.next();
  });
  e.app = app;
}, 'users');

/** One phone at a time: a correct password ends every earlier session. */
onRecordAuthWithPasswordRequest((e) => {
  if (e.record && e.record.validatePassword(e.password)) {
    e.record.refreshTokenKey();
    e.app.save(e.record);
  }
  e.next();
}, 'users');

/** Shows what is backed up before someone signs in, because signing in ends the session on the other phone. */
routerAdd('POST', '/api/seekfit/peek', (e) => {
  const body = e.requestInfo().body;
  let user = null;
  try { user = e.app.findAuthRecordByEmail('users', String(body['email'] || '')); } catch (_) { /* answered below */ }
  if (!user || !user.validatePassword(String(body['password'] || ''))) throw new BadRequestError('The e-mail address or password is not correct.');
  const last = e.app.findRecordsByFilter('backups', 'owner = {:id}', '-created,-@rowid', 1, 0, { id: user.id })[0];
  return e.json(200, { backup: last ? { id: last.id, created: last.getString('created'), clothes: last.getInt('clothes'), outfits: last.getInt('outfits') } : null });
});

/** Keeps the last 3 backups, and the last one of each of the 14 most recent days with a backup. */
onRecordAfterCreateSuccess((e) => {
  const all = e.app.findRecordsByFilter('backups', 'owner = {:id}', '-created,-@rowid', 500, 0, { id: e.record.getString('owner') });
  const days = [];
  all.forEach((b, i) => {
    const day = b.getString('created').slice(0, 10);
    const firstOfDay = !days.includes(day);
    if (firstOfDay) days.push(day);
    if (i >= 3 && !(firstOfDay && days.length <= 14)) e.app.delete(b);
  });
  e.next();
}, 'backups');

/** "pocketbase invite" prints a new invitation code. */
$app.rootCmd.addCommand(new Command({
  use: 'invite',
  short: 'Creates an invitation code for one new account',
  run: () => {
    const code = $security.randomStringWithAlphabet(10, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789');
    const r = new Record($app.findCollectionByNameOrId('invites'));
    r.set('code', code);
    $app.save(r);
    console.log(code.slice(0, 5) + '-' + code.slice(5));
  },
}));
