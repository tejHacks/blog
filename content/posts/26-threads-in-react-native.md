---
title: "Threads in React Native: the JS thread, the UI thread, and why your animation stutters"
description: "Which thread runs what, how the New Architecture changed it, and how worklets, native drivers and gesture handlers keep animations smooth when JavaScript is busy."
date: 2026-12-13
tags: [react-native, mobile, performance, javascript]
---

# Threads in React Native: the JS thread, the UI thread, and why your animation stutters

*Which thread runs what, how the New Architecture changed it, and how worklets, native drivers and gesture handlers keep animations smooth when JavaScript is busy.*

---

Here's a classic React Native bug. You press a button that loads and filters a big list. While it runs, the spinner freezes, the tab bar doesn't respond, and a swipe gesture does nothing until it finishes. The device has eight CPU cores, so why does one piece of work freeze everything?

Because almost all of your code runs on **one thread**, and so does a lot of things you'd expect to be independent. Once you know which thread does what, both this bug and its fixes make sense.

## A thread in one paragraph

A **thread** is a sequence of instructions the CPU runs in order. A process can have several threads running at the same time on different cores. But each thread does **one thing at a time**: if a thread is busy with a long task, everything else waiting on that thread waits too. (JavaScript adds the [event loop](../javascript-event-loop/) on top: one thread, a queue of tasks, each run to completion.)

## The two threads that matter

### The main thread (UI thread)

Every iOS and Android app has a **main thread**. It's the only thread allowed to touch native views. It handles touch events, runs native animations, and produces each frame for the screen. At 60 Hz it has about **16 ms** per frame, and at 120 Hz about 8 ms. If it misses that deadline, a frame is dropped and the user sees a stutter.

### The JavaScript thread

Your React components, state updates, `useEffect`s, data parsing, business logic and event handlers all run on **one JavaScript thread**, in the Hermes engine. It's separate from the main thread, which is good: a busy JS thread doesn't directly stop native scrolling.

But the JS thread is where **decisions** come from. If the user taps a button, the native side detects the touch on the main thread, but your `onPress` handler runs on the JS thread. If that thread is busy for 800 ms, the tap is handled 800 ms late.

There are also background threads, for example for image decoding and networking, but those two are the ones you'll reason about every day.

## What the New Architecture changed

In the old architecture, JS and native communicated over an asynchronous **bridge**: messages were serialised to JSON, batched and sent across. Everything was asynchronous, so JS could never read a layout value or call native code synchronously.

The [New Architecture](../react-native-new-architecture/) replaced the bridge with **JSI**, which lets JavaScript hold direct references to C++ objects and call them, including synchronously. Its renderer, **Fabric**, works in phases:

1. **Render:** React works out the new tree of components on the JS thread.
2. **Commit:** the new tree is laid out (by Yoga, the layout engine) and prepared. This can happen on a background thread.
3. **Mount:** the changes are applied to real native views, which has to happen on the **main thread**.

Fabric also supports React's concurrent features. A state update wrapped in `startTransition` can be interrupted by a more urgent one, so typing stays responsive while a slow list re-renders.

But one rule hasn't changed: **your JavaScript runs on one thread**, and a long synchronous task blocks every other piece of JavaScript.

## How to tell which thread is struggling

Open the dev menu and turn on the **Perf Monitor**, which shows two frame rates:

- **JS frame rate drops:** the JS thread is busy, from heavy renders, big computations, too many state updates, or large JSON parsing.
- **UI frame rate drops:** the main thread is struggling, from too many views, big images being decoded, expensive shadows, or layout of a deep tree.

Always check in a **release build**. Development mode adds a lot of extra JS work.

## Animations: keep them off the JS thread

This is where threads matter most. Suppose you animate a box by updating state on every frame:

```tsx
// ❌ Every frame: JS computes, React re-renders, Fabric commits, main thread mounts.
const [x, setX] = useState(0);
useEffect(() => {
  const id = requestAnimationFrame(function tick() { setX(v => v + 2); requestAnimationFrame(tick); });
  return () => cancelAnimationFrame(id);
}, []);
```

Every frame needs the JS thread. The moment it's busy with something else, the animation stutters.

The fix is to describe the animation **once** and let the **main thread** run it.

**Animated with the native driver:**

```tsx
Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }).start();
```

The animation is sent to native code once, and runs entirely on the main thread. It only works for some properties (transform and opacity), not for layout properties like width or height.

**Reanimated worklets:** Reanimated lets you write small JavaScript functions, marked as **worklets**, that run on the **UI thread** in a separate JavaScript runtime:

```tsx
const offset = useSharedValue(0);
const style = useAnimatedStyle(() => ({
  transform: [{ translateX: offset.value }],   // runs on the UI thread
}));

offset.value = withSpring(200);                 // starts on the UI thread
```

`useSharedValue` holds a value both threads can see. `useAnimatedStyle` is a worklet that recomputes the style on the UI thread every frame, without going through React at all. Your JS thread could be stuck parsing a huge response and this animation would still be smooth.

**Gesture Handler:** for gestures, `react-native-gesture-handler` recognises them natively, and, combined with Reanimated, can run gesture callbacks as worklets. A swipe-to-dismiss or a bottom sheet then tracks the finger on the UI thread, frame by frame, with no JS round trip.

The general rule: **anything that has to update every frame should run on the UI thread.** JavaScript decides *what* should happen; the UI thread does it.

## Freeing the JS thread

For work that blocks JS (not animations), the options are:

- **Do less.** Pre-compute, cache and paginate. Format data when it loads, not on every render. Most "the JS thread is blocked" problems are doing unnecessary work (see [making lists fast](../making-flatlist-fast/)).
- **Render less.** Memoise components, keep fast-changing state low in the tree, and let the React Compiler handle the routine memoisation.
- **Split up long tasks.** Process 10,000 rows in batches of 500, yielding between batches (`await new Promise(r => setTimeout(r, 0))`) so touches and renders can get in between.
- **Mark updates as non-urgent** with `startTransition` or `useDeferredValue`, so React can interrupt them.
- **Move heavy work to native.** Image processing, cryptography, compression, ML inference and database queries belong in native modules running on background threads. `expo-sqlite`'s async APIs, for example, do the actual database work off the JS thread.
- **Run JS on another thread.** Libraries exist that run worklet-style code on background threads. They're useful for genuinely heavy pure-JS work, but measure first: often the real fix is one of the points above.

## A mental model to keep

- **Main/UI thread:** draws frames and touches native views. Never make it wait for anything.
- **JS thread:** your app's brain. Keep each task short so it can react quickly.
- **Background threads:** heavy lifting. Native modules and libraries use them for you.

## The takeaway

React Native apps feel janky when one thread is asked to do two jobs at once. Your JavaScript runs on one thread, and anything that depends on it, including tap handling and JS-driven animations, waits when it's busy. Run per-frame work on the UI thread with the native driver, Reanimated worklets and Gesture Handler. Then keep the JS thread free: do less work, render less often, and move heavy work to native code.
