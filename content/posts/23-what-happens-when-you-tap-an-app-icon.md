---
title: "What happens between tapping an app icon and seeing the first screen"
description: "Processes, Zygote, dyld, the JavaScript bundle and the first frame: a walk through app start-up on Android and iOS, and how to make a React Native app open faster."
date: 2026-12-10
tags: [mobile, performance, react-native, android, ios]
---

# What happens between tapping an app icon and seeing the first screen

*Processes, Zygote, dyld, the JavaScript bundle and the first frame: a walk through app start-up on Android and iOS, and how to make a React Native app open faster.*

---

You tap an icon and, about a second later, an app appears. In that second the operating system creates a process, loads your code into memory, sets up a runtime, and draws the first frame. For a React Native app, it also starts a JavaScript engine and runs your bundle.

Start-up time is the first thing users notice about your app, and on a low-end Android phone it's often the worst thing about it. You can only make it faster if you know what's happening, so let's walk through it.

## Cold, warm and hot starts

- **Cold start:** the app's process doesn't exist yet. Everything below happens. It's the slowest, and it's the one to measure.
- **Warm start:** the process may still exist, but the screen (Activity on Android) has to be recreated, or the process was killed and some state is restored.
- **Hot start:** the app was in the background and is simply brought to the front. It's nearly instant.

On cheap phones with little RAM, the OS kills background apps aggressively, so many "re-opens" are actually cold starts.

## Android: from tap to first frame

**1. The launcher asks the system.** Tapping the icon sends an *intent* to the system's ActivityManager: "start this app's launcher activity".

**2. Zygote forks a process.** Android doesn't start every app from scratch. A process called **Zygote** started at boot, loaded the Android runtime (ART) and the common framework classes, and then waits. To launch your app, the system **forks** Zygote: the new process starts as a copy that already has the runtime and framework in memory, and they're shared with every other app until someone writes to them. It's the biggest single speed-up in Android start-up.

**3. Your Application starts.** The process loads your app's code, creates your `Application` object and calls its `onCreate()`. Libraries that initialise here (analytics, crash reporting, push setup) run **before** any screen appears.

**4. The Activity is created.** The launcher Activity's `onCreate()` runs, inflates its views, lays them out, and the first frame is drawn. Until then, Android shows a **splash screen** based on your theme (Android 12+ has a standard splash screen API).

In a React Native app there's normally one Activity, `MainActivity`, and steps 3 and 4 are also where React Native itself gets set up.

## iOS: from tap to first frame

**1. The system creates the process** and maps your app's executable into memory.

**2. dyld links your code.** The **dynamic linker** (dyld) loads the system frameworks and any dynamic libraries your app includes, and fixes up the addresses between them. Many dynamic frameworks used to be a well-known cause of slow iOS launches; Apple has since made dyld much faster with caching, but it's still work done before your code runs.

**3. Static initialisers run.** Code that runs at load time, before `main`, such as Objective-C `+load` methods and C++ static constructors, runs here.

**4. `main` and the app delegate.** `UIApplicationMain` starts the run loop and calls your app delegate's `application(_:didFinishLaunchingWithOptions:)`. Then the scene is set up and the first screen is drawn. Meanwhile iOS shows your **launch screen**, a static layout that mimics your first screen.

## The React Native part: the hidden third stage

After the native app is up, a React Native app still has to:

1. **Start the JavaScript engine.** Usually Hermes.
2. **Load your bundle.** In release builds, Hermes runs **pre-compiled bytecode**. Instead of parsing and compiling megabytes of JavaScript on the phone, it can map the bytecode file into memory and start running it straight away. This is why Hermes made such a difference to start-up on Android.
3. **Run module-level code.** Every `import` executes that module's top-level code: creating stores, reading config, registering things. Big libraries imported at the top of your entry file all run before your first screen.
4. **Render the first screen.** React renders your root components, then the native views are created and laid out (Fabric in the [New Architecture](../react-native-new-architecture/)).
5. **Load data.** If the first screen needs data from disk or the network, it waits again.

Only then does the user see something real. The splash screen covers this whole gap.

## How to measure

- **Android:** `adb shell am start -W -n com.example.app/.MainActivity` prints the time to the first frame (`TotalTime`). Run it several times after force-stopping the app (`adb shell am force-stop com.example.app`). The Play Console's **Android vitals** report start-up times from real users.
- **iOS:** Xcode's Organizer shows launch times from real users, and Instruments has an App Launch template.
- **JavaScript:** log `performance.now()` at the top of your entry file and when the first real screen mounts, to see how much time your JS takes.

Measure on a **release build** on a **mid-range Android phone**. A development build loads JavaScript from Metro and isn't representative at all.

## Making a React Native app start faster

**Do less before the first screen.** This is the main rule, and everything else follows from it.

- **Defer what you can.** Analytics, remote config, non-critical SDKs, and "update in background" checks can start after the first screen is visible.
- **Import lazily.** A heavy library that's only used on one screen (charts, PDF, maps, ML) shouldn't load at start-up. Expo Router loads route modules lazily in production, and you can use a dynamic `import()` for heavy code inside a screen.
- **Avoid big synchronous work at module level:** parsing large JSON files, building indexes, or synchronous storage reads of large values.
- **Show cached data first.** For an offline-first app, the first screen reads from the local database (fast) and refreshes from the network afterwards. Never block the first screen on a network request.
- **Hide the splash screen deliberately.** With `expo-splash-screen`, call `preventAutoHideAsync()` early, then `hideAsync()` once the first screen has what it needs (fonts and session loaded). Hiding it too early shows a blank frame; hiding it too late wastes time.
- **Keep the bundle lean.** Unused dependencies and large inline assets (base64 images, big JSON) all cost load time. Check what's in your bundle occasionally with a bundle analyser.
- **Keep native start-up light.** Every native SDK that initialises in `Application.onCreate` or the app delegate adds time on both platforms.

## The takeaway

App start is a relay race: the OS creates the process (Zygote helps on Android, dyld on iOS), native code initialises, the JavaScript engine loads your bundle, and React renders the first screen. Measure a cold start in a release build on a modest phone, then make the race shorter: defer everything that isn't needed for the first screen, show local data first, and hide the splash screen only when there's something real to show.
