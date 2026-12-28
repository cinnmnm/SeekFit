/* Makes the permanent signing key, once. Usage: node scripts/new-signing-key.mjs [folder]. Needs Java's keytool. Never replaces a key. */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const folder = path.resolve(process.argv[2] ?? process.env.SEEKFIT_SIGNING ?? path.join(homedir(), 'SeekFit-signing'));
const key = path.join(folder, 'seekfit.jks'), properties = path.join(folder, 'signing.properties');
if (existsSync(key) || existsSync(properties)) { console.error(`There is already a key in ${folder}. Nothing was changed.`); process.exit(1); }

const password = randomBytes(24).toString('hex');
const keytool = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'keytool') : 'keytool';
mkdirSync(folder, { recursive: true });
execFileSync(keytool, ['-genkeypair', '-keystore', key, '-storetype', 'PKCS12', '-alias', 'seekfit', '-keyalg', 'RSA', '-keysize', '4096', '-validity', '36500', '-dname', 'CN=SeekFit', '-storepass:env', 'KEY_PASSWORD', '-keypass:env', 'KEY_PASSWORD'],
  { env: { ...process.env, KEY_PASSWORD: password }, stdio: 'inherit' });
writeFileSync(properties, `password=${password}\n`, { mode: 0o600 });
writeFileSync(path.join(folder, 'READ ME.txt'), 'This folder holds the key that signs SeekFit. Every update of the app needs it, and it cannot be made again.\nKeep a copy of the whole folder in a safe place, and do not share it.\n');
console.log(`The key is in ${folder}. Keep a copy of the whole folder somewhere safe.`);
