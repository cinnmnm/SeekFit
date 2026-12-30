/// <reference path="../pb_data/types.d.ts" />
// Room for photos in one account. 0 means the usual limit in main.pb.js. Hidden, so that nobody can change their own.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users');
  users.fields.add(new NumberField({ name: 'photo_limit', hidden: true, onlyInt: true, min: 0 }));
  app.save(users);
}, (app) => {
  const users = app.findCollectionByNameOrId('users');
  users.fields.removeByName('photo_limit');
  app.save(users);
});
