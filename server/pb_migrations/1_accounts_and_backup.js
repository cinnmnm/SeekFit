/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const settings = app.settings();
  settings.meta.appName = 'SeekFit';
  settings.rateLimits.enabled = true;
  settings.rateLimits.rules = [
    { label: '*:auth', maxRequests: 5, duration: 10 },
    { label: 'POST /api/seekfit/peek', maxRequests: 5, duration: 10 },
    { label: 'users:create', maxRequests: 5, duration: 60 },
    { label: '/api/', maxRequests: 300, duration: 10 },
  ];
  app.save(settings);

  // Anyone may ask for an account, but main.pb.js only allows it with an unused invitation code.
  const users = app.findCollectionByNameOrId('users');
  users.createRule = '';
  users.listRule = users.viewRule = users.updateRule = users.deleteRule = 'id = @request.auth.id';
  users.authToken.duration = 60 * 60 * 24 * 365;
  users.authAlert.enabled = false;
  users.oauth2.enabled = false;
  app.save(users);

  app.save(new Collection({
    type: 'base', name: 'invites',
    fields: [
      { name: 'code', type: 'text', required: true },
      { name: 'used', type: 'bool' },
      { name: 'created', type: 'autodate', onCreate: true },
    ],
    indexes: ['CREATE UNIQUE INDEX invite_code ON invites (code)'],
  }));

  const mine = 'owner = @request.auth.id';
  const owner = { name: 'owner', type: 'relation', required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true };
  const signedIn = '@request.auth.id != "" && ' + mine;

  app.save(new Collection({
    type: 'base', name: 'photos', listRule: mine, viewRule: mine, createRule: signedIn,
    fields: [
      owner,
      { name: 'key', type: 'text', required: true, max: 60 },
      { name: 'file', type: 'file', required: true, maxSelect: 1, maxSize: 15 * 1024 * 1024, protected: true, mimeTypes: ['image/webp', 'image/jpeg', 'image/png'] },
      { name: 'created', type: 'autodate', onCreate: true },
    ],
    indexes: ['CREATE UNIQUE INDEX photo_owner_key ON photos (owner, key)'],
  }));

  app.save(new Collection({
    type: 'base', name: 'backups', listRule: mine, viewRule: mine, createRule: signedIn,
    fields: [
      owner,
      { name: 'file', type: 'file', required: true, maxSelect: 1, maxSize: 20 * 1024 * 1024, protected: true },
      { name: 'clothes', type: 'number' },
      { name: 'outfits', type: 'number' },
      { name: 'created', type: 'autodate', onCreate: true },
    ],
    indexes: ['CREATE INDEX backup_owner_created ON backups (owner, created)'],
  }));
}, (app) => {
  for (const name of ['backups', 'photos', 'invites']) app.delete(app.findCollectionByNameOrId(name));
});
