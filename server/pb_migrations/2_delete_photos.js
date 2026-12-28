/// <reference path="../pb_data/types.d.ts" />
// The app removes the photos of deleted items.
migrate((app) => {
  const photos = app.findCollectionByNameOrId('photos');
  photos.deleteRule = 'owner = @request.auth.id';
  app.save(photos);
}, (app) => {
  const photos = app.findCollectionByNameOrId('photos');
  photos.deleteRule = null;
  app.save(photos);
});
