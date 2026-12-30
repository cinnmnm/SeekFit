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

/** Tells the app how many photos this account may keep. */
routerAdd('GET', '/api/seekfit/room', (e) => e.json(200, { limit: require(`${__hooks}/limit.js`).of(e.auth) }), $apis.requireAuth('users'));

/** Refuses photos above the limit. */
onRecordCreateRequest((e) => {
  const id = e.record.getString('owner');
  if (!e.hasSuperuserAuth() && e.auth && e.auth.id === id) {
    const { of, files } = require(`${__hooks}/limit.js`);
    if (e.app.countRecords('photos', $dbx.hashExp({ owner: id })) >= files(e.auth)) throw new BadRequestError(`The ${of(e.auth)} photos your account has room for are in use. For more room, contact Ania.`);
  }
  e.next();
}, 'photos');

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

/** "pocketbase limit someone@example.org 3000" gives an account another number of photos. Without a number it shows how full the account is. */
$app.rootCmd.addCommand(new Command({
  use: 'limit',
  short: 'Shows or changes how many photos an account may keep',
  run: (_, args) => {
    const { of, files } = require(`${__hooks}/limit.js`);
    const email = String(args[0] || '').trim().toLowerCase();
    const user = $app.findAllRecords('users').find((u) => u.email().toLowerCase() === email);
    if (!user) { console.log(email ? 'There is no account with this address.' : 'Give the e-mail address of the account.'); $os.exit(1); }
    if (args[1] !== undefined) {
      if (!/^[1-9][0-9]{0,5}$/.test(args[1])) { console.log('Give the number of photos, for example 3000.'); $os.exit(1); }
      user.set('photo_limit', Number(args[1]));
      $app.save(user);
    }
    console.log(`Room for ${of(user)} photos. With the hidden originals of cut-outs, ${$app.countRecords('photos', $dbx.hashExp({ owner: user.id }))} of at most ${files(user)} files are stored.`);
  },
}));

/** "pocketbase password someone@example.org" sets a new password. The seekfit command asks for it, so that it does not end up in the shell's history. */
$app.rootCmd.addCommand(new Command({
  use: 'password',
  short: 'Sets a new password for an account',
  run: (_, args) => {
    const users = $app.findAllRecords('users');
    const email = String(args[0] || '').trim().toLowerCase();
    const user = users.find((u) => u.email().toLowerCase() === email);
    if (!user) {
      console.log(email ? 'There is no account with this address.' : 'Give the e-mail address of the account.');
      console.log(users.length ? 'Accounts: ' + users.map((u) => u.email()).join(', ') : 'There are no accounts yet.');
      $os.exit(1);
    }
    const password = $os.getenv('SEEKFIT_PASSWORD');
    // Only looks whether the account exists.
    if (!password) return console.log('Account found.');
    if (password.length < 8) { console.log('The password needs at least 8 characters.'); $os.exit(1); }
    user.setPassword(password);
    $app.save(user);
    console.log('The new password is set. Phones that were signed in to this account have to sign in again.');
  },
}));
