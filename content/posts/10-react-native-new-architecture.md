---
title: "React Native's New Architecture in plain words: JSI, Fabric and TurboModules"
description: "What the old bridge was, what replaced it, and what actually changes for you as an app developer."
date: 2026-11-30
tags: [react-native, mobile, expo]
---

# React Native's New Architecture in plain words: JSI, Fabric and TurboModules

*What the old bridge was, what replaced it, and what actually changes for you as an app developer.*

---

If you started React Native recently, you've been using the New Architecture without knowing it. It's been the default since React Native 0.76 and in Expo since SDK 52. But a lot of articles, Stack Overflow answers and library READMEs still talk about "the bridge". Here's what changed and why it matters.

## The old way: the bridge

A React Native app has two worlds:

- **JavaScript**, where your components and logic run;
- **Native**, where the real UI views (`UIView`, `android.view.View`) and platform APIs live.

In the old architecture they talked through **the bridge**: an asynchronous message queue. Every interaction was turned into JSON, sent across, and parsed on the other side.

```
JS:     "create a View with these styles"  →  serialize to JSON  →  queue
Native: ←  parse JSON  →  create the view  →  later, send events back as JSON
```

That design had three costs:

1. **Everything was asynchronous.** JS couldn't call native code and get an answer *right now*. Measuring a view's size before rendering, for example, needed a round trip.
2. **Serialization was overhead.** Large data (images, long lists, big objects) was copied and converted on every crossing.
3. **Native modules were all loaded at startup,** whether the app used them or not, which slowed launch.

## JSI: JavaScript holding native objects directly

The foundation of the New Architecture is the **JavaScript Interface (JSI)**: a C++ API that lets the JavaScript engine (Hermes) hold references to C++ objects and call their methods **directly**.

```
Old:  JS → JSON message → queue → native
New:  JS → C++ function call → native
```

No JSON, no queue, and calls can be **synchronous** when that makes sense. JSI is what makes libraries like Reanimated, react-native-mmkv and VisionCamera's frame processors fast: they talk to native code directly instead of messaging it.

## Fabric: the new renderer

**Fabric** is the rendering system rebuilt on JSI. The important changes:

- **The UI tree is built in C++**, shared by iOS and Android, so behaviour is more consistent between platforms.
- **Layout can be measured synchronously.** `useLayoutEffect` and `measure` work the way React developers expect, so tooltips and popovers can position themselves without a visible jump.
- **It supports concurrent React.** Transitions (`startTransition`), Suspense and automatic batching work as they do on the web. Urgent updates (typing) can interrupt less urgent ones (re-filtering a big list).

## TurboModules: native modules, loaded when needed

**TurboModules** are native modules built on JSI:

- **Lazy loading.** A module is initialized the first time JS uses it, not at app launch. Apps with many native dependencies start faster.
- **Direct calls,** synchronous or asynchronous as the module chooses.
- **Type safety across the boundary** through Codegen (below).

## Codegen: one typed spec for both sides

With the bridge, the JS side and native side of a module agreed by convention. A typo in a method name failed at runtime. Now you write a typed **spec** in TypeScript:

```ts
// NativeBattery.ts
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  getLevel(): number;                      // synchronous
  isCharging(): Promise<boolean>;          // asynchronous
}

export default TurboModuleRegistry.getEnforcing<Spec>('NativeBattery');
```

**Codegen** reads this spec at build time and generates the C++ (and Objective-C/Java) glue. If the native implementation doesn't match the spec, the build fails, not the user's app.

## Bridgeless mode

With all of this in place, the bridge isn't needed at all. **Bridgeless mode** is on by default in current versions, and the legacy architecture has been frozen: it gets no new features. For library authors, supporting the New Architecture is no longer optional.

## What actually changes for an app developer

Honestly, for day-to-day component code: **not much.** You still write function components and hooks. The difference shows up at the edges:

| You'll notice | Because of |
|---|---|
| Faster startup in apps with many native modules | TurboModules' lazy loading |
| Smoother gesture-driven animations | Reanimated/Gesture Handler using JSI |
| Layout measurements without a flicker | Fabric's synchronous layout |
| `startTransition` and Suspense working | Fabric + concurrent React |
| Some old libraries breaking | They depended on bridge-only APIs |

The last row is where you'll spend time. Before adding a dependency:

1. **Check React Native Directory** (reactnative.directory). It shows New Architecture support for each library.
2. **Prefer Expo modules** where one exists. The Expo Modules API supports the New Architecture out of the box.
3. **If an old library breaks,** check for a maintained fork, or whether the platform now offers it built in, before reaching for a workaround.

## The mental model

- **JSI** is the phone line: JavaScript can call native code directly.
- **Fabric** is the new UI builder that uses that line.
- **TurboModules** are native features that use that line, loaded on demand.
- **Codegen** keeps both ends of the line speaking the same typed language.
- **The bridge** is retired.

## The takeaway

The New Architecture replaced an asynchronous JSON message queue with direct, typed calls between JavaScript and native code. Your components look the same, but the app starts faster, animations and layout behave better, and modern React features finally work properly. When something breaks after an upgrade, the first question to ask is: does this library support the New Architecture?
