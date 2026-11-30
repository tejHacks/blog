---
title: "Closures in JavaScript, and the stale-state bug they cause in React"
description: "What a closure really captures, why your interval keeps logging 0, and three clean ways to fix it."
date: 2026-11-30
tags: [javascript, react, react-native, fundamentals]
---

# Closures in JavaScript, and the stale-state bug they cause in React

*What a closure really captures, why your interval keeps logging 0, and three clean ways to fix it.*

---

Here's a React component with a bug you have probably written:

```jsx
function Timer() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setCount(count + 1);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return <Text>{count}</Text>;
}
```

It goes from 0 to 1, then stays at 1 forever. Nothing is "broken" in React. It's a closure doing exactly what closures do.

## What a closure is

A function in JavaScript remembers the variables that were in scope **where it was created**, not where it's called. That remembered environment is its closure.

```js
function makeCounter() {
  let n = 0;
  return () => ++n;
}

const next = makeCounter();
next(); // 1
next(); // 2
```

`makeCounter` has finished running, but the returned function still has access to `n`. Each call to `makeCounter` creates a fresh `n`, so two counters don't share state.

The key detail: **a closure captures a variable binding, and each scope creates its own bindings.**

## The classic loop example

```js
for (var i = 0; i < 3; i++) {
  setTimeout(() => console.log(i));
}
// 3, 3, 3

for (let i = 0; i < 3; i++) {
  setTimeout(() => console.log(i));
}
// 0, 1, 2
```

With `var` there's one `i` for the whole function, and by the time the timeouts run it's 3. With `let`, each loop iteration gets a *new* binding, so each callback closes over its own `i`.

## Back to React: every render is a new scope

This is the part that makes the bug click. A function component is called again on every render. Each call creates new local variables:

```
Render 1:  const count = 0;  ...effect callback created here
Render 2:  const count = 1;
Render 3:  const count = 1;
```

The effect above has `[]` as dependencies, so it runs **once**, after render 1. The interval callback was created in render 1 and closes over render 1's `count`, which is `0` forever. Every second it calls `setCount(0 + 1)`. The state becomes 1 and stays there.

The callback isn't reading "the state". It's reading the `count` variable from the render it was born in. This is a **stale closure**.

## Fix 1: the updater function (best here)

Don't read `count` from the closure at all. Ask React for the latest value:

```jsx
setCount(c => c + 1);
```

React passes the current state into your function. The closure no longer needs `count`, so it can't go stale. Use this whenever new state depends on old state.

## Fix 2: list the dependency

```jsx
useEffect(() => {
  const id = setInterval(() => setCount(count + 1), 1000);
  return () => clearInterval(id);
}, [count]);
```

Now the effect re-runs whenever `count` changes, creating a fresh callback with the fresh value, and the cleanup clears the old interval. It's correct, but it tears down and recreates the interval every tick. Fix 1 is cleaner. The ESLint rule `react-hooks/exhaustive-deps` would have warned you about the missing dependency, so keep it on.

## Fix 3: a ref for "latest value" reads

When a long-lived callback (a WebSocket handler, a native event listener, an interval) needs to *read* the latest props or state without being recreated, keep them in a ref:

```jsx
const latest = useRef(value);
useEffect(() => { latest.current = value; }, [value]);

useEffect(() => {
  const sub = socket.on('message', msg => {
    if (msg.room === latest.current.room) handle(msg);
  });
  return () => sub.off();
}, []);
```

A ref is one object that lives across renders, so `latest.current` is always up to date.

## Where else this bites in React Native

- **Event listeners** added once (`AppState`, `Keyboard`, `NetInfo`, `BackHandler`) that read state.
- **Callbacks passed to native modules** or third-party SDKs that hold on to the first function they were given.
- **Debounced search** created with `useCallback(debounce(...), [])`, which then searches using the first query value or the first filter.
- **Async functions** that `await` something and then use state that changed while they waited.

The question to ask is always the same: *which render created this function, and what values did it see?*

## Closures are also a feature

The same mechanism gives you private state without classes:

```js
function createApiClient(baseUrl) {
  let token = null;                 // private: not reachable from outside
  return {
    setToken: t => { token = t; },
    get: path => fetch(baseUrl + path, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  };
}
```

Nothing outside can read or overwrite `token` directly. Many modules, hooks and libraries are built on exactly this pattern.

## The takeaway

A closure remembers the variables from where the function was created. In React, every render creates new variables, so a function created in an old render sees old values. Use updater functions, honest dependency arrays, or a ref, and stale state stops being a mystery.
