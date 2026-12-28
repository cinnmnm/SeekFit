/** How many photos an account may keep, unless "seekfit limit" gave it another number. */
const USUAL = 2000;
/** A photo can have two hidden earlier versions: with its background, and without colour changes. The app counts photos, the server can only count files. */
const VERSIONS = 3;
const of = (user) => user.getInt('photo_limit') || USUAL;
module.exports = { of, files: (user) => of(user) * VERSIONS };
