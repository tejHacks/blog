---
title: "The JavaScript event loop: why setTimeout(fn, 0) isn't instant"
description: "The call stack, the task queue and the microtask queue, and how they explain promise ordering, frozen UIs and React Native jank."
date: 2026-11-30
tags: [javascript, fundamentals, react-native]
---

# The JavaScript event loop: why setTimeout(fn, 0) isn't instant

*The call stack, the task queue and the microtask queue, and how they explain promise ordering, frozen UIs and React Native jank.*

---

What does this print?

```js
console.log('1');
setTimeout(() => console.log('2'), 0);
Promise.resolve().then(() => console.log('3'));
console.log('4');
```

The answer is `1, 4, 3, 2`. If that surprises you, the event loop explains it, and the same idea explains why a heavy loop freezes your app.

## JavaScript runs one thing at a time

A JavaScript engine has **one call stack**. It runs one function at a time, to completion. There's no other thread jumping in halfway through your function. (Web Workers and React Native's worklets are separate runtimes with their own stacks; they don't share yours.)

So how does JavaScript handle timers, network requests and taps without blocking? It hands those jobs to the **host**, meaning the browser, Node.js or React Native, and asks to be called back later. The event loop is the system that decides *when* those callbacks run.

## The three pieces

1. **The call stack.** The code running right now.
2. **The task queue** (also called the macrotask queue). Callbacks from timers, I/O, UI events and messages.
3. **The microtask queue.** Promise callbacks (`.then`, `.catch`, `.finally`, and code after `await`) and `queueMicrotask`.

## The rule

The loop works like this:

```
repeat forever:
  1. run one task from the task queue (the first one is your script itself)
  2. then run ALL microtasks, including any new ones they add
  3. (browser) render if it's time
```

**Microtasks always drain completely before the next task starts.**

Now trace the example:

| Step | What runs | Output |
|---|---|---|
| Script (a task) | `log('1')` | 1 |
| | `setTimeout` hands a callback to the timer; it'll join the **task** queue | |
| | `.then` callback joins the **microtask** queue | |
| | `log('4')` | 4 |
| Script ends → drain microtasks | the promise callback | 3 |
| Next task | the timer callback | 2 |

`setTimeout(fn, 0)` means "run this in a *future task*, no sooner than 0 ms". It always waits for the current script and all its microtasks. Browsers also clamp nested timers to at least about 4 ms.

## `await` is a microtask in disguise

```js
async function load() {
  console.log('A');
  await null;
  console.log('B');      // runs as a microtask
}
load();
console.log('C');
// A, C, B
```

Everything before the first `await` runs synchronously. The rest is scheduled as a microtask once the awaited value settles.

## Why your UI freezes

Rendering, handling taps and running your callbacks all wait for the call stack to be empty. If one function takes 2 seconds, nothing else happens for 2 seconds:

```js
button.onclick = () => {
  for (let i = 0; i < 1e9; i++) {}   // blocks everything
};
```

At 60 frames per second you have about **16 ms per frame**. Any synchronous work longer than that drops frames.

The same applies to microtasks: a promise chain that keeps scheduling more microtasks can starve rendering, because microtasks drain *before* the next render.

## In React Native

React Native runs your JavaScript on its own JS thread, and the native UI on the main thread. With the New Architecture, they talk directly through JSI rather than a message bridge, but the JS thread still runs one thing at a time.

What that means in practice:

- **A slow `onPress` handler or a huge `JSON.parse` makes the app feel stuck,** because taps and state updates queue behind it.
- **Animations driven from JS stutter when the JS thread is busy.** That's why Reanimated runs animation logic on the UI thread, and why `useNativeDriver: true` exists in the Animated API.
- **Heavy work should be split or moved.** Process a large list in chunks, use `InteractionManager.runAfterInteractions` for non-urgent work after a navigation, or move CPU-heavy work into native code.

Splitting work into chunks is just using the task queue on purpose:

```js
function processInChunks(items, handle, size = 200) {
  let i = 0;
  function next() {
    const end = Math.min(i + size, items.length);
    for (; i < end; i++) handle(items[i]);
    if (i < items.length) setTimeout(next, 0);   // yield, let the UI breathe
  }
  next();
}
```

Each chunk is a separate task, so taps and frames get a turn in between.

## Node.js has the same idea, with extra phases

Node's loop has phases (timers, I/O callbacks, `setImmediate`, close callbacks) and two microtask-like queues: `process.nextTick` callbacks run first, then promise callbacks. The core rule still holds: one stack, and microtasks drain between tasks.

## Quick quiz

```js
setTimeout(() => console.log('timeout'), 0);
Promise.resolve()
  .then(() => console.log('p1'))
  .then(() => console.log('p2'));
queueMicrotask(() => console.log('micro'));
console.log('sync');
```

Answer: `sync, p1, micro, p2, timeout`. `p1` and `micro` were queued first; `p2` is queued only when `p1` finishes; the timeout waits for all of them.

## The takeaway

One stack, two queues. Synchronous code runs to completion, then every microtask, then the next task. Once you see code that way, promise ordering stops being trivia and frozen screens stop being mysteries.
