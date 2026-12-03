---
title: "Android basics for React Native developers: activities, intents, the manifest and process death"
description: "The Android concepts behind the errors you'll meet in a React Native app: what MainActivity is, how permissions really work, what Gradle is doing, and why your app forgets things."
date: 2026-12-12
tags: [android, mobile, react-native, expo]
---

# Android basics for React Native developers: activities, intents, the manifest and process death

*The Android concepts behind the errors you'll meet in a React Native app: what MainActivity is, how permissions really work, what Gradle is doing, and why your app forgets things.*

---

Most React Native developers come from the web, and Android can feel like a black box that occasionally prints 400 lines of Gradle output at you. But a React Native app is a real Android app, and a few core Android ideas explain most of the surprises: why a permission silently fails, why a deep link opens the wrong screen, and why the app sometimes "forgets" what the user was doing.

This is the [iOS post](../ios-basics-for-react-native-developers/)'s Android companion.

## Activities: screens, as Android sees them

An **Activity** is one screen the system can show: a window with a lifecycle that Android controls. Native Android apps often have many activities.

A React Native app usually has **one**: `MainActivity`. Your whole React tree, with all its Expo Router screens, is drawn inside it. To Android, your app looks like a single screen with a lot going on.

The Activity lifecycle matters because Android can **destroy and recreate** it:

```
onCreate → onStart → onResume   (visible and interactive)
onPause  → onStop               (in the background)
onDestroy                       (gone)
```

Configuration changes, such as rotating the phone, changing the language, or resizing a window on a foldable, can recreate the Activity. React Native's template avoids a full reload for common changes (via `android:configChanges` in the manifest), which is why your app doesn't restart when you rotate it.

## Process death: the bug nobody tests

When the user leaves your app, Android keeps the process for a while. When memory runs low, which happens constantly on cheap phones, Android **kills the process**. When the user comes back via the recent apps screen, Android starts a **new process** and expects the app to restore where the user was.

For a React Native app, that means your JavaScript starts from the beginning. All in-memory state is gone: the half-filled form, the cart, the scroll position.

You can test this yourself:

1. Open your app and navigate deep into it.
2. Press Home.
3. Run `adb shell am kill com.example.app` (this only kills apps in the background).
4. Return to the app from the recent apps screen.

If something important was lost, **persist it**: save drafts and carts to storage as the user goes (SQLite, MMKV or AsyncStorage), not only when they press Save. For a shop's till, a held cart that dies with the process is lost money.

## Intents: messages between apps

An **Intent** is a message asking the system to do something: "open this URL", "share this text", "start this app's main screen".

- **Explicit intents** name a specific component ("start MainActivity").
- **Implicit intents** describe an action ("view this `https://` link", "send this image"), and the system finds apps that can handle it.

Apps declare which implicit intents they handle with **intent filters**. This is how deep links work: your app says "I handle `myapp://` links" or "I handle `https://example.com/orders/*`", and Android routes matching links to you.

In Expo, you configure the `scheme` (for `myapp://` links) and `android.intentFilters` (for https links) in your app config. For https links to open your app **directly**, without a "Open with…" chooser, you need **App Links**: `autoVerify` on the filter, plus an `assetlinks.json` file on your domain containing your signing certificate's SHA-256 fingerprint. If App Links "don't work", nine times out of ten it's the wrong fingerprint: the Play Store uses its own app signing key, not your upload key.

`Linking.openURL()` in React Native sends an implicit intent. That's how you open WhatsApp with a pre-filled message, the dialler or maps.

## The manifest: the app's declaration

`AndroidManifest.xml` tells Android what your app is and what it needs: its package name, activities, intent filters, permissions, services and more. When you build, Gradle **merges** the manifests of your app and every library into one.

You almost never edit it by hand in an Expo project. It's generated from your app config and config plugins. If you need to know what ended up in it, look at the merged manifest in the build output, or inspect the APK. (And as [I learned reverse-engineering my own apps](../i-reverse-engineered-my-own-20-apps/), anyone else can look at it too.)

## Permissions: declared and granted

Android permissions come in two main kinds:

- **Normal permissions** (internet, vibrate, network state) are granted automatically if they're declared in the manifest.
- **Dangerous (runtime) permissions** (camera, location, contacts, microphone, and notifications on Android 13+) need **both** a manifest declaration **and** a prompt at runtime that the user accepts.

The usual React Native bug: you request a permission at runtime, but it was never declared in the manifest, so Android denies it **immediately, without showing anything**. In Expo, list the permission in `android.permissions` or use the library's config plugin, then rebuild.

Also handle "denied" properly. If the user refuses twice, Android stops showing the prompt, and the only way forward is to send them to your app's settings page. Explain why you need the permission before asking, not after a refusal.

And check your declared permissions occasionally. Libraries add permissions you might not need, and the Play Store asks you to justify sensitive ones.

## Gradle: what all that output is

**Gradle** is Android's build system. When you build, it:

1. Resolves dependencies: Android libraries, plus the native code of every React Native module you installed.
2. Compiles Kotlin and Java, and C++ for modules that use it.
3. Merges manifests and resources.
4. Bundles your JavaScript (as Hermes bytecode in release builds).
5. Packages everything into an **APK** (installable directly) or an **AAB** (Android App Bundle, uploaded to Play, which creates optimised APKs for each device).
6. Signs it.

Key values from your Expo config end up here:

- **`android.package`**: the application id, like `com.olateju.ruggedin`. As with iOS's bundle id, it's the app's permanent identity on the Play Store.
- **`android.versionCode`**: an integer that must increase with every Play upload.
- **`minSdkVersion` / `targetSdkVersion`**: the oldest Android version you support, and the version whose behaviour rules you've opted into. Google Play requires new updates to target a recent Android version every year, which is one reason to keep your Expo SDK up to date.

When a Gradle build fails, scroll **up** to the first error. The last lines are usually just "build failed".

## Background work: Doze and WorkManager

Like iOS, Android limits background work to save battery, but in different ways:

- **Doze mode:** when the phone is idle and unplugged, Android batches background network access and alarms into occasional maintenance windows.
- **WorkManager** is the standard way to run deferrable background jobs, such as "sync every 15 minutes when there's a network". Android decides the exact time. `expo-background-task` uses WorkManager on Android.
- **Manufacturer battery savers** on some brands are much stricter than stock Android and may kill background work completely. Users on those phones may need to exempt your app in their settings.

Design for background work happening **eventually**, not on schedule.

## The back button

Android has a system **back** gesture or button, and users expect it to work everywhere. Expo Router and React Navigation handle it for navigation stacks. For modals, unsaved forms or custom flows, test what back does: it should never silently throw away someone's work.

## The takeaway

To Android, your React Native app is one Activity in a process the system can kill at any time. Intents and intent filters connect it to the rest of the phone, the manifest declares what it is and what it needs, permissions need declaring **and** granting, and Gradle turns it all into a signed package. Test process death, declare your permissions, verify your deep links, and Android stops being a black box.
