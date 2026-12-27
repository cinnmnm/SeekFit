import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, scrollTo, useAnimatedScrollHandler, useAnimatedStyle, useFrameCallback, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { GAP } from './tiles.tsx';

/** The scrolling page title and the bar that stays below it. */
export const HEADER = 168;
export const BAR = 50;

/** The item being moved: its place, the place it would get, and which version of the list these belong to. from is -1 when nothing moves. */
type Move = { from: number; to: number; list: number };
const NONE: Move = { from: -1, to: -1, list: -1 };
const EDGE = 90;

function Cell({ index, list, move, columns, width, tall, children }: { index: number; list: number; move: SharedValue<Move>; columns: number; width: number; tall: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const { from, to, list: of } = move.value;
    // A new list already has the new order, so its tiles are in place without moving.
    if (from < 0 || of !== list) return { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }] };
    const slot = index === from ? index : index > from && index <= to ? index - 1 : index < from && index >= to ? index + 1 : index;
    return {
      opacity: index === from ? 0 : 1,
      transform: [
        { translateX: withTiming(((slot % columns) - (index % columns)) * width, { duration: 180 }) },
        { translateY: withTiming((Math.floor(slot / columns) - Math.floor(index / columns)) * tall, { duration: 180 }) },
      ],
    };
  });
  return <Animated.View style={[{ width, padding: GAP / 2 }, style]}>{children}</Animated.View>;
}

type Props<T> = {
  data: T[]; index: number; page: SharedValue<number>; header: SharedValue<number>; own: SharedValue<number>;
  listRef: any; columns: number; top: number; height: number; onSettle: (index: number) => void;
  render: (item: T) => ReactElement; empty: ReactElement;
  /** Width divided by height of a tile. */
  ratio: number;
  /** Puts the item where the other one is now. Resolves when the list has the new order, or when it could not be saved. */
  onMove: (id: string, target: string) => Promise<unknown>;
  /** Set while the list is sorted, when items cannot be moved. Called when someone tries. */
  onLocked: (() => void) | null;
};

/** A gallery whose items can be moved with a long hold. */
export function Gallery<T extends { id: string }>({ data, index, page, header, own, listRef, columns, top, height, onSettle, render, empty, ratio, onMove, onLocked }: Props<T>) {
  const { width: screen } = useWindowDimensions();
  const width = screen / columns;
  const tall = (width - GAP) / ratio + GAP;
  const start = top + HEADER + BAR;
  const count = data.length;
  const locked = !!onLocked;

  const [version, setVersion] = useState({ data, n: 0 });
  if (version.data !== data) setVersion({ data, n: version.n + 1 });
  const list = version.data === data ? version.n : version.n + 1;

  const move = useSharedValue<Move>(NONE);
  const [held, setHeld] = useState<T | null>(null);
  /** The held tile's corner on the screen, and where the finger holds it. */
  const left = useSharedValue(0), up = useSharedValue(0), grabX = useSharedValue(0), grabY = useSharedValue(0);
  const fingerX = useSharedValue(0), fingerY = useSharedValue(0), lift = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      own.value = e.contentOffset.y;
      if (Math.round(page.value) === index) header.value = Math.min(Math.max(e.contentOffset.y, 0), HEADER);
    },
    onEndDrag: () => { runOnJS(onSettle)(index); },
    onMomentumEnd: () => { runOnJS(onSettle)(index); },
  });

  const grab = (i: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setHeld(data[i] ?? null);
  };
  const refuse = () => onLocked?.();
  const finish = async (from: number, to: number) => {
    const item = data[from], target = data[to];
    if (from !== to && item && target) await onMove(item.id, target.id);
    move.value = NONE;
    setHeld(null);
    onSettle(index);
  };
  const saving = useRef(false);
  const drop = (from: number, to: number) => { saving.current = true; void finish(from, to).finally(() => { saving.current = false; }); };

  const place = () => {
    'worklet';
    left.value = fingerX.value - grabX.value;
    up.value = fingerY.value - grabY.value;
    const m = move.value;
    // The middle of the held tile decides, not the finger.
    const column = Math.min(Math.max(Math.floor((left.value + width / 2) / width), 0), columns - 1);
    const row = Math.max(Math.floor((up.value + tall / 2 + own.value - start) / tall), 0);
    const to = Math.min(row * columns + column, count - 1);
    if (to !== m.to) move.value = { ...m, to };
  };

  const scroller = useFrameCallback((frame) => {
    if (move.value.from < 0 || lift.value === 0) return;
    const high = top + BAR + HEADER - header.value + EDGE - fingerY.value;
    const low = fingerY.value - (height - EDGE);
    const push = high > 0 ? -Math.min(high / EDGE, 1) : low > 0 ? Math.min(low / EDGE, 1) : 0;
    if (!push) return;
    const end = Math.max(start + Math.ceil(count / columns) * tall + 96 - height, HEADER);
    const y = Math.min(Math.max(own.value + push * 0.9 * (frame.timeSincePreviousFrame ?? 16), 0), end);
    if (Math.abs(y - own.value) < 0.5) return;
    scrollTo(listRef, 0, y, false);
    own.value = y;
    place();
  }, false);
  const setScrolling = (on: boolean) => scroller.setActive(on);

  // If the list changes under the finger, for example at midnight, the places no longer mean the same.
  useEffect(() => {
    if (saving.current) return;
    scroller.setActive(false);
    move.value = NONE;
    setHeld(null);
  }, [list, columns, move, scroller]);

  const pan = Gesture.Pan().activateAfterLongPress(350).maxPointers(1)
    .onStart((e) => {
      if (move.value.from >= 0) return;
      const column = Math.floor(e.x / width);
      const row = Math.floor((e.y + own.value - start) / tall);
      const i = row * columns + column;
      if (row < 0 || column < 0 || column >= columns || i >= count) return;
      if (locked) { runOnJS(refuse)(); return; }
      fingerX.value = e.x;
      fingerY.value = e.y;
      grabX.value = e.x - column * width;
      grabY.value = e.y + own.value - start - row * tall;
      move.value = { from: i, to: i, list };
      lift.value = withTiming(1, { duration: 140 });
      place();
      runOnJS(grab)(i);
      runOnJS(setScrolling)(true);
    })
    .onUpdate((e) => {
      if (move.value.from < 0 || lift.value === 0) return;
      fingerX.value = e.x;
      fingerY.value = e.y;
      place();
    })
    .onFinalize((_, done) => {
      const { from, to: last } = move.value;
      if (from < 0 || lift.value === 0) return;
      const to = done ? last : from;
      if (to !== last) move.value = { ...move.value, to };
      runOnJS(setScrolling)(false);
      left.value = withTiming((to % columns) * width, { duration: 180 });
      up.value = withTiming(Math.floor(to / columns) * tall + start - own.value, { duration: 180 });
      lift.value = withTiming(0, { duration: 180 }, () => { runOnJS(drop)(from, to); });
    });

  const heldStyle = useAnimatedStyle(() => ({ transform: [{ translateX: left.value }, { translateY: up.value }, { scale: 1 + lift.value * 0.06 }] }));

  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <GestureDetector gesture={pan}>
        <Animated.FlatList
          ref={listRef} key={columns} data={data} numColumns={columns} keyExtractor={(x: T) => x.id} onScroll={onScroll} scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
          renderItem={({ item, index: i }: { item: T; index: number }) => <Cell index={i} list={list} move={move} columns={columns} width={width} tall={tall}>{render(item)}</Cell>}
          ListEmptyComponent={empty}
          contentContainerStyle={{ paddingTop: start, paddingBottom: 96, minHeight: height + HEADER }}
          initialNumToRender={15} windowSize={7}
        />
      </GestureDetector>
      {held && <Animated.View pointerEvents="none" style={[S.held, { width }, heldStyle]}>{render(held)}</Animated.View>}
    </View>
  );
}

const S = StyleSheet.create({ held: { position: 'absolute', left: 0, top: 0, padding: GAP / 2, elevation: 8 } });
