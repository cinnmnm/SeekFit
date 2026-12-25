import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { statusLabel } from '../lib/catalog.ts';
import type { Clothing, Outfit } from '../lib/types.ts';
import { Cover, OUTFIT_RATIO, Photo, RATIO, Txt } from './kit.tsx';

/** The space between gallery tiles. */
export const GAP = 3;

export const ClothingTile = ({ item: c }: { item: Clothing }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={c.name || c.category} onPress={() => router.push(`/clothing/${c.id}`)}>
    <Photo id={c.photoId} style={S.tile} />
    {c.status !== 'available' && <View style={S.flag}><Txt size={11} w={600} color="#fff">{statusLabel(c.status)}</Txt></View>}
  </Pressable>
);

/** Uses the large photo, because the small one is too coarse for such a tall tile. */
export const OutfitTile = ({ item: o }: { item: Outfit }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={o.name || 'Outfit'} onPress={() => router.push(`/outfit/${o.id}`)}><Cover tall outfit={o} size="full" style={S.outfit} /></Pressable>
);

const S = StyleSheet.create({
  tile: { width: '100%', aspectRatio: RATIO },
  outfit: { width: '100%', aspectRatio: OUTFIT_RATIO },
  flag: { position: 'absolute', left: 6, bottom: 6, backgroundColor: '#172226d9', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1 },
});
