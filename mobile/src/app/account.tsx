import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useCloud } from '../data/cloud.tsx';
import { showError, useStore } from '../data/store.tsx';
import { LAST, OWNER, type BackupInfo, type Session } from '../lib/cloud.ts';
import { momentText } from '../lib/dates.ts';
import { Button, C, Chips, Field, Header, Icon, IconButton, Input, Txt, useBottomInset, type IconName } from '../ui/kit.tsx';

const Note = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <View style={{ flexDirection: 'row', gap: 12, backgroundColor: C.accentSoft, borderRadius: 14, padding: 14 }}><Icon name={icon} color={C.accent} /><Txt size={14} style={{ flex: 1 }}>{children}</Txt></View>
);
const Password = ({ label, value, onChange, fresh }: { label: string; value: string; onChange: (t: string) => void; fresh?: boolean }) => {
  const [shown, setShown] = useState(false);
  return (
    <Field label={label} hint={fresh ? 'at least 8 characters' : undefined}>
      <View style={{ justifyContent: 'center' }}>
        <Input accessibilityLabel={label} value={value} onChangeText={onChange} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} autoComplete={fresh ? 'new-password' : 'current-password'} maxLength={70} style={{ paddingRight: 52 }} />
        <View style={{ position: 'absolute', right: 4 }}><IconButton name={shown ? 'eye-off-outline' : 'eye-outline'} label={shown ? 'Hide the password' : 'Show the password'} onPress={() => setShown(!shown)} /></View>
      </View>
    </Field>
  );
};
/** Typed twice, because a typing error in a new password locks its owner out. */
const NewPassword = ({ label, value, onChange, again, onAgain }: { label: string; value: string; onChange: (t: string) => void; again: string; onAgain: (t: string) => void }) => (
  <>
    <Password label={label} value={value} onChange={onChange} fresh />
    <Password label="Repeat the password" value={again} onChange={onAgain} />
    {!!again && again !== value && <Txt size={14} color={C.danger} style={{ marginTop: -12 }}>The two passwords are not the same.</Txt>}
  </>
);

/** A question with buttons. Closing it counts as Cancel. */
const ask = (title: string, text: string, options: string[]) => new Promise<string | null>((done) => {
  Alert.alert(title, text, [{ text: 'Cancel', style: 'cancel', onPress: () => done(null) }, ...options.map((o) => ({ text: o, onPress: () => done(o) }))], { cancelable: true, onDismiss: () => done(null) });
});
const contents = (b: BackupInfo) => `${b.clothes} clothes and ${b.outfits} ${b.outfits === 1 ? 'outfit' : 'outfits'}`;

export default function Account() {
  const { session } = useCloud();
  const bottom = useBottomInset();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Account and backup" onBack={router.back} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: bottom + 40, gap: 22 }}>{session ? <SignedIn session={session} /> : <SignedOutForm />}</ScrollView>
    </KeyboardAvoidingView>
  );
}

function SignedOutForm() {
  const { cloud, start, ended } = useCloud();
  const { repo, clothes, outfits, settings, change, showToast } = useStore();
  const [tab, setTab] = useState('Sign in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const signingUp = tab === 'Create account';
  const ready = !!email.trim() && password.length >= (signingUp ? 8 : 1) && (!signingUp || (!!invite.trim() && again === password));
  const empty = !clothes.length && !outfits.length;

  const finish = (text: string) => { showToast({ text }); router.back(); };
  const signUp = async () => {
    if (settings[OWNER] && !empty && !(await ask('Use these clothes for the new account?', 'The clothes on this phone belong to another account. They would be copied to the new one.', ['Copy them']))) return;
    setBusy('Creating your account…');
    await start(await cloud.signUp(email, password, invite));
    finish('Account created. Your wardrobe is now being backed up.');
  };
  const signIn = async () => {
    setBusy('Checking…');
    const backup = await cloud.peek(email, password);
    const last = JSON.parse(settings[LAST] ?? 'null');
    const enter = async () => { setBusy('Signing in…'); return cloud.signIn(email, password); };
    const restore = async () => {
      const s = await enter();
      setBusy('Getting your backup…');
      const missing = await cloud.restore(s, repo, (done, all) => { if (all) setBusy(`Getting photo ${Math.min(done + 1, all)} of ${all}…`); });
      await start(s);
      finish(missing ? `Your wardrobe is back, but ${missing} ${missing === 1 ? 'photo was' : 'photos were'} never backed up.` : 'Your wardrobe is back.');
    };

    if (!backup) {
      if (settings[OWNER] && !empty && !(await ask('Use these clothes for this account?', 'The clothes on this phone may belong to another account. They would be copied to this one.', ['Copy them']))) return;
      await start(await enter());
      return finish('Signed in. Your wardrobe is now being backed up.');
    }
    // The last backup came from this phone, so what is here is the same or newer.
    if (!empty && last?.id === backup.id) { await start(await enter()); return finish('Signed in. Backup continues.'); }

    const when = momentText(backup.created);
    if (empty) {
      if (await ask('Get your wardrobe back?', `The last backup is from ${when}, with ${contents(backup)}. Anything added on another phone after that will not come along.\n\nYour other phone will be signed out.`, ['Continue'])) await restore();
      return;
    }
    const choice = await ask('Which wardrobe do you want to keep?', `Your backup from ${when} has ${contents(backup)}. This phone has ${contents({ id: '', created: '', clothes: clothes.length, outfits: outfits.length })}.\n\nThe other one will be replaced, and your other phone will be signed out.`, ['This phone', 'The backup']);
    if (choice === 'The backup') await restore();
    if (choice === 'This phone') { await start(await enter()); finish('Signed in. This phone\'s wardrobe is now being backed up.'); }
  };
  const submit = async () => {
    try { await (signingUp ? signUp() : signIn()); } catch (e) { showError(e); } finally { setBusy(null); void change(async () => {}); }
  };
  return (
    <>
      {ended && <Note icon="logout-variant">This phone was signed out, because your account was opened on another phone or its password was changed. Everything on this phone is still here, but it is no longer backed up.</Note>}
      <Txt color={C.soft}>With an account, your clothes, outfits, calendar and photos are backed up. SeekFit also works without one, but then everything is only on this phone.</Txt>
      <Chips single options={['Sign in', 'Create account']} value={[tab]} onChange={([v]) => v && setTab(v)} />
      <Note icon="cellphone-check">You can be signed in on one phone only. Signing in here signs you out on your other phone.</Note>
      <Field label="E-mail"><Input accessibilityLabel="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" /></Field>
      {signingUp ? <NewPassword label="Password" value={password} onChange={setPassword} again={again} onAgain={setAgain} /> : <Password label="Password" value={password} onChange={setPassword} />}
      {signingUp && <Field label="Invitation code"><Input accessibilityLabel="Invitation code" value={invite} onChangeText={setInvite} autoCapitalize="characters" autoCorrect={false} placeholder="ABCDE-FGHJK" /></Field>}
      <Button disabled={!ready || !!busy} label={busy ?? tab} onPress={submit} />
      <Txt size={13} color={C.soft}>{signingUp ? 'Nobody else sees your wardrobe in the app. The person who runs the backup server could technically open the stored data. ' : 'Forgot your password? Ask the person who runs the backup server to set a new one.'}</Txt>
    </>
  );
}

function SignedIn({ session }: { session: Session }) {
  const { cloud, status, lastBackup, backUpNow, signOut, start } = useCloud();
  const { change, showToast } = useStore();
  const [changing, setChanging] = useState(false);
  const [old, setOld] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work(); } catch (e) { showError(e); } setBusy(false); };
  const { icon, title, text } = backupText(status, lastBackup);
  return (
    <>
      <View style={{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}><Icon name={icon} size={30} color={C.accent} /><View style={{ flex: 1 }}><Txt w={600}>{title}</Txt><Txt size={13} color={C.soft}>{text}</Txt></View></View>
        <Button kind="plain" label="Back up now" disabled={status.kind === 'busy'} onPress={() => void backUpNow()} />
      </View>
      <Field label="Signed in as"><Txt>{session.email}</Txt></Field>
      <Txt size={14} color={C.soft}>You can be signed in on one phone only. To move to a new phone, wait until everything is backed up here, then sign in there.</Txt>
      {changing ? (
        <>
          <Password label="Current password" value={old} onChange={setOld} /><NewPassword label="New password" value={next} onChange={setNext} again={again} onAgain={setAgain} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button kind="plain" label="Cancel" onPress={() => setChanging(false)} />
            <Button style={{ flex: 1 }} label="Save password" disabled={busy || !old || next.length < 8 || next !== again} onPress={() => run(async () => { await start(await cloud.changePassword(session, old, next)); setChanging(false); setOld(''); setNext(''); setAgain(''); showToast({ text: 'Password changed' }); })} />
          </View>
        </>
      ) : <Button kind="plain" icon="lock-outline" label="Change password" onPress={() => setChanging(true)} />}
      <Button kind="plain" icon="logout-variant" label="Sign out" disabled={busy} onPress={() => run(async () => {
        if (await ask('Sign out?', 'Your wardrobe stays on this phone, but changes will no longer be backed up.', ['Sign out'])) await signOut();
      })} />
      <Button kind="danger" icon="account-remove-outline" label="Delete account" disabled={busy} onPress={() => run(async () => {
        if (!(await ask('Delete your account?', 'Your account and all its backups will be deleted from the server. This cannot be undone. Your wardrobe stays on this phone.', ['Delete account']))) return;
        await cloud.deleteAccount(session);
        await signOut();
        await change(async (r) => { await r.setSetting(OWNER, ''); await r.setSetting(LAST, 'null'); });
        showToast({ text: 'Account deleted' });
      })} />
    </>
  );
}

/** What to say about the backup, also used on the More tab. */
export function backupText(status: ReturnType<typeof useCloud>['status'], last: string | null): { icon: IconName; title: string; text: string } {
  if (status.kind === 'busy') return { icon: 'cloud-upload-outline', title: 'Backing up…', text: status.photosLeft ? `${status.photosLeft} ${status.photosLeft === 1 ? 'photo' : 'photos'} left` : 'Checking for changes' };
  if (status.kind === 'waiting') return { icon: 'cloud-alert-outline', title: 'Some changes are not backed up', text: `${status.reason} It will be tried again.` };
  return last ? { icon: 'cloud-check-outline', title: 'All backed up', text: `Last change saved ${momentText(last)}` } : { icon: 'cloud-outline', title: 'Backup starts soon', text: 'Nothing has been sent yet' };
}
