---
title: "Making long lists fast in React Native: FlatList, FlashList and the render budget"
description: "Why lists stutter, the handful of props and patterns that fix most of it, and how to measure instead of guess."
date: 2026-12-04
tags: [react-native, mobile, performance]
---

# Making long lists fast in React Native: FlatList, FlashList and the render budget

*Why lists stutter, the handful of props and patterns that fix most of it, and how to measure instead of guess.*

---

Almost every app is a list: transactions, prices, messages, products. And the first performance complaint about almost every React Native app is the same: "scrolling feels janky" or "blank areas appear when I scroll fast". The good news is that the fixes are well known. Here they are, in the order I reach for them.

## Why lists are hard

At 60 frames per second you have about **16 ms** per frame; on 120 Hz screens, about 8 ms. Scrolling a list means creating, laying out and drawing rows fast enough to keep up with the user's finger.

`FlatList` is a **virtualized** list: it only renders rows near the visible area, and unmounts rows far away. That saves memory, but means rows are constantly being created as you scroll. If a row is expensive to render, the list falls behind and you see blank space or dropped frames.

So list performance is mostly about one question: **how much work does it take to render one row, and how often do we do it?**

## Measure first

Don't optimise blind:

- **Build in release mode.** Development builds are much slower, so they mislead you. Test with a release build on a mid-range Android phone, not your newest iPhone.
- **Turn on the performance monitor** (dev menu → Perf Monitor) to see JS and UI frame rates while scrolling.
- **Use the React DevTools profiler** to see which components re-render and why.

If the **JS** frame rate drops, your row rendering or state updates are too slow. If the **UI** frame rate drops, the native side is struggling: usually large images, shadows or heavy layout.

## Fix 1: make rows cheap and stable

The single biggest win is avoiding work you don't need.

```tsx
const Row = React.memo(function Row({ item, onPress }: RowProps) {
  return (
    <Pressable onPress={() => onPress(item.id)} style={styles.row}>
      <Text style={styles.title}>{item.name}</Text>
      <Text style={styles.price}>{formatNaira(item.price)}</Text>
    </Pressable>
  );
});

export function PriceList({ items }: { items: Item[] }) {
  const onPress = useCallback((id: string) => router.push(`/item/${id}`), []);
  const renderItem = useCallback(
    ({ item }: { item: Item }) => <Row item={item} onPress={onPress} />,
    [onPress],
  );
  return <FlatList data={items} renderItem={renderItem} keyExtractor={item => item.id} />;
}
```

What matters here:

- **`React.memo` on the row,** so rows whose props didn't change skip re-rendering.
- **Stable callbacks** (`useCallback`) and **stable styles** (`StyleSheet.create`, not inline objects), so `memo` actually works. A new function or object every render defeats it.
- **A real `keyExtractor`** with a stable id, never the array index if the list can change order.
- **No heavy work inside the row:** format dates and numbers once when data loads, not on every render.
- **Keep rows simple:** fewer nested views, no unnecessary shadows. (If you use the React Compiler, much of the memoisation happens automatically, but the "don't do heavy work per row" rule still applies.)

## Fix 2: tell the list the row height

If every row is the same height, say so. The list can then skip measuring and jump instantly to any position:

```tsx
const ROW_HEIGHT = 72;

<FlatList
  data={items}
  renderItem={renderItem}
  getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
/>
```

This also makes `scrollToIndex` reliable.

## Fix 3: tune the window

FlatList has a few props that trade memory and start-up time for smoothness:

| Prop | What it controls | Starting point |
|---|---|---|
| `initialNumToRender` | Rows rendered on first paint | Enough to fill one screen (e.g. 10) |
| `windowSize` | How many screens' worth of rows stay mounted (default 21) | Lower (5–11) to save memory, higher for fast scrolling |
| `maxToRenderPerBatch` | Rows rendered per batch while scrolling | 10 is a fine default |
| `removeClippedSubviews` | Detaches offscreen native views | Often helps on Android for big lists; test it, it can cause glitches |

Change one at a time and measure. Defaults are reasonable; these are for specific problems.

## Fix 4: images are usually the real culprit

Large images decoded on the fly are the most common cause of UI-thread jank.

- **Request thumbnails at the size you display,** not the full-resolution photo.
- **Use `expo-image`** (or another caching image library): disk and memory caching, smooth placeholders, and better decoding.
- **Set explicit width and height** so layout doesn't jump when the image loads.

## Fix 5: consider FlashList

**FlashList** (from Shopify) has nearly the same API as FlatList, but instead of creating new row components as you scroll, it **recycles** existing ones: a row that scrolls off the top is reused for the row coming in at the bottom, with new props.

```tsx
import { FlashList } from '@shopify/flash-list';

<FlashList data={items} renderItem={renderItem} keyExtractor={item => item.id} />
```

Recycling makes rows much cheaper, which helps a lot on low-end Android devices. Two things to know:

- Because components are reused, **local state inside a row** (`useState`) can carry over to a different item. Keep per-item state in your data or keyed by item id.
- Different row layouts (headers vs items) should use `getItemType` so recycling only swaps between similar rows.

Check the version you install for its exact props, since the API has changed between major versions.

## Fix 6: don't re-render the whole list

A common hidden problem: the list's parent re-renders on every keystroke of a search box, or every tick of a timer, and passes a new `data` array each time.

- **Memoise derived data:** `const visible = useMemo(() => filter(items, query), [items, query])`.
- **Debounce search input** so filtering doesn't run on every character.
- **Keep fast-changing state** (a countdown, an animation value) out of the list's parent component.
- For heavy filtering, `useDeferredValue` (supported with the New Architecture) lets typing stay responsive while the list catches up.

## Fix 7: paginate, don't load everything

A list of 10,000 items is still 10,000 objects in memory and one huge JSON parse. Load pages from the server with `onEndReached`, and show a footer spinner:

```tsx
<FlatList
  data={items}
  renderItem={renderItem}
  onEndReached={loadMore}
  onEndReachedThreshold={0.5}
  ListFooterComponent={loading ? <ActivityIndicator /> : null}
/>
```

Guard `loadMore` against firing twice for the same page; `onEndReached` can trigger more than once.

## A checklist

1. Test in a **release build** on a **mid-range Android** device.
2. Row is `memo`ised, with stable callbacks, styles and keys.
3. No formatting or heavy computation inside the row.
4. `getItemLayout` if rows have a fixed height.
5. Images sized correctly and cached.
6. Parent doesn't re-render the list on unrelated state changes.
7. Paginated data for long lists.
8. Still slow? Try FlashList.

## The takeaway

Smooth lists come from cheap rows and fewer renders. Make each row light and stable, give the list the information it needs (keys, heights), keep images small, and measure in a release build. Most jank disappears before you need anything clever.
