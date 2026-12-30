const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Signs release builds with the permanent key, which is kept outside the repository.
 * SEEKFIT_SIGNING names its folder (default: SeekFit-signing in the home folder), made by scripts/new-signing-key.mjs.
 * Without that folder a build gets the public debug key, and cannot update an app that has the permanent one.
 */
const LOAD = `
def seekfitSigning = new File(System.getenv('SEEKFIT_SIGNING') ?: "\${System.getProperty('user.home')}/SeekFit-signing")
def seekfitKey = new Properties()
if (new File(seekfitSigning, 'signing.properties').exists()) new File(seekfitSigning, 'signing.properties').withInputStream { seekfitKey.load(it) }
else logger.warn("SeekFit: no signing key in \${seekfitSigning}, so release builds get the debug key.")

android {`;

const replace = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`with-signing: expected exactly one "${from}" in app/build.gradle`);
  return text.replace(from, () => to);
};

module.exports = (config) => withAppBuildGradle(config, (c) => {
  let g = c.modResults.contents.replace(/\r\n/g, '\n');
  if (g.includes('seekfitSigning')) return c;
  g = replace(g, '\nandroid {', LOAD);
  g = replace(g, '    signingConfigs {\n', `    signingConfigs {
        if (!seekfitKey.isEmpty()) permanent {
            storeFile new File(seekfitSigning, 'seekfit.jks')
            storePassword seekfitKey['password']
            keyAlias 'seekfit'
            keyPassword seekfitKey['password']
        }
`);
  const at = g.indexOf('        release {');
  if (at < 0) throw new Error('with-signing: no release build type in app/build.gradle');
  g = g.slice(0, at) + replace(g.slice(at), 'signingConfig signingConfigs.debug', 'signingConfig seekfitKey.isEmpty() ? signingConfigs.debug : signingConfigs.permanent');
  c.modResults.contents = g;
  return c;
});
