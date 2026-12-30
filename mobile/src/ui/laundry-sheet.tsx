import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useStore } from '../data/store.tsx';
import type { Outfit } from '../lib/types.ts';
import { Button, C, Icon, Photo, Sheet, toggle, Txt } from './kit.tsx';

/** Lets the person choose which clothes of an outfit go to the laundry. Nothing is assumed to be dirty: only what is already there starts selected. */
export function LaundryButton({ outfit }: { outfit: Outfit }) {
  const { clothingById, change, showToast } = useStore();
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  // Borrowed or broken clothes keep their status.
  const clothes = outfit.clothingIds.map((id) => clothingById.get(id)).filter((c) => c?.status === 'available' || c?.status === 'wash').map((c) => c!);
  if (!clothes.length) return null;
  const now = clothes.filter((c) => c.status === 'wash').map((c) => c.id);
  const add = ids.filter((id) => !now.includes(id)), back = now.filter((id) => !ids.includes(id));
  const put = (dirty: string[], clean: string[]) => change(async (r) => { await r.setStatuses(dirty, 'wash'); await r.setStatuses(clean, 'available'); return true; });
  const save = async () => {
    setOpen(false);
    if ((add.length || back.length) && await put(add, back)) showToast({ text: 'Laundry updated', undo: () => void put(back, add) });
  };
  return (
    <>
      <Button kind="plain" icon="washing-machine" label={now.length ? `Mark for laundry (${now.length} there)` : 'Mark for laundry'} onPress={() => { setIds(now); setOpen(true); }} />
      <Sheet open={open} onClose={() => setOpen(false)} title="What goes in the laundry?" footer={<Button style={{ flex: 1 }} label={add.length || back.length ? 'Done' : 'Choose clothes'} disabled={!add.length && !back.length} onPress={save} />}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {clothes.map((c) => {
            const on = ids.includes(c.id);
            return (
              <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={c.name || c.category} onPress={() => setIds(toggle(ids, c.id))} style={{ width: 96, gap: 4 }}>
                <Photo id={c.photoId} style={{ width: 96, height: 128, borderRadius: 12, borderWidth: on ? 3 : 0, borderColor: C.accent }} />
                {on && <View style={{ position: 'absolute', right: 6, top: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="washing-machine" size={16} color="#fff" /></View>}
                <Txt size={13} numberOfLines={1}>{c.name || c.category}</Txt>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}
