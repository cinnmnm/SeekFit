/** How many photos an account may keep, unless "seekfit limit" gave it another number. */
const USUAL = 2000;
module.exports = { of: (user) => user.getInt('photo_limit') || USUAL, USUAL };
