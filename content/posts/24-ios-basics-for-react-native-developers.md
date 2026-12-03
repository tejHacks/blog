---
title: "iOS basics for React Native developers: the sandbox, Info.plist, signing and the app lifecycle"
description: "The iOS concepts that keep surprising JavaScript developers, from usage descriptions and entitlements to provisioning profiles and why your app stops in the background."
date: 2026-12-11
tags: [ios, mobile, react-native, expo]
---

# iOS basics for React Native developers: the sandbox, Info.plist, signing and the app lifecycle

*The iOS concepts that keep surprising JavaScript developers, from usage descriptions and entitlements to provisioning profiles and why your app stops in the background.*

---

React Native lets you write one app for two platforms, but it doesn't make the platforms the same. Sooner or later iOS rejects a build, crashes on a permission prompt, or kills your background task, and the error message assumes you're an iOS developer.

This post covers the iOS concepts that matter most when you build with React Native and Expo. For each one: what it is, and where you configure it in an Expo project.

## The app sandbox

Every iOS app runs in its own **sandbox**: a private container of folders that only it can read and write.

- **Documents:** user data that should be backed up.
- **Library/Caches:** data you can recreate. iOS may delete it when storage is low.
- **tmp:** short-lived files.

Your app can't look into other apps' containers, and other apps can't look into yours. Sharing goes through system features: the share sheet, the photo picker, app groups (for your own apps and extensions), or the clipboard.

Two practical points:

- **The container path changes** between installs and updates. Never store absolute file paths; store paths relative to the directory (`expo-file-system` gives you the base directories).
- **Delete the app and the sandbox goes with it.** The exception is the **Keychain** (where `expo-secure-store` keeps secrets), which can survive a reinstall. Remember that if your app assumes "fresh install means no stored token".

## Bundle identifier

Every app has a unique **bundle identifier**, like `com.olateju.ruggedin`. It's the app's identity: it ties together signing, push notifications, App Store Connect and Keychain access. You set it once (`ios.bundleIdentifier` in your Expo config) and effectively never change it, because a new bundle id is a new app.

## Info.plist: the app's settings file

`Info.plist` is a property list (XML) that describes your app to iOS: its name, version, supported orientations, URL schemes, background modes, and more.

The entries that bite React Native developers most are **usage descriptions**. Before your app accesses the camera, location, photos, microphone, contacts and similar, iOS shows a prompt, and the text in that prompt comes from your Info.plist:

```json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "NSCameraUsageDescription": "Scan product barcodes at the till."
      }
    }
  }
}
```

If the key is missing, iOS **terminates the app** the moment it asks for that permission. App Review also rejects vague text like "Needs camera". Say specifically what the feature does for the user. Many Expo libraries add these keys through their config plugins, and let you customise the text there.

## Entitlements: special powers

Some capabilities need more than a plist entry. They need an **entitlement**: a signed declaration that your app is allowed to use a service. Examples: push notifications, iCloud, Sign in with Apple, associated domains (universal links), app groups, HealthKit.

Entitlements must match what's enabled for your bundle id in your Apple developer account, and they're part of the signature. In Expo you set them in `ios.entitlements`, or a library's config plugin adds them. EAS can sync the matching capabilities in your Apple account during the build.

## Signing: certificates and provisioning profiles

iOS only runs code that Apple's chain of trust allows. Three pieces fit together:

1. **A signing certificate** proves who you are, the developer or team. There are development certificates and distribution certificates.
2. **An App ID** is your bundle id plus its enabled capabilities.
3. **A provisioning profile** ties them together: *this certificate* may sign *this App ID*, with *these entitlements*, to run on *these devices* (for development and ad hoc builds) or to be distributed through the App Store.

When a build fails with a signing error, one of these doesn't match the others: the bundle id, the entitlements, the certificate, or (for ad hoc builds) a device that isn't registered.

The good news: **EAS Build manages all of this** for most apps. It creates and stores the certificates and profiles for you. It still helps to know what they are when something goes wrong. Compared with Android ([where you sign with your own key](../android-app-signing-explained/)), iOS signing is more complicated, but you can't lose an iOS key the way you can lose an Android keystore. Certificates can be revoked and recreated.

## The app lifecycle

An iOS app is always in one of these states:

| State | What it means |
|---|---|
| **Not running** | Not started, or terminated by the system. |
| **Active** | In the foreground and receiving events. |
| **Inactive** | Visible but not receiving events (a call is arriving, Control Center is open). Brief. |
| **Background** | Not visible, but still running code for a short time. |
| **Suspended** | In memory but **not running any code**. iOS can terminate it without warning to free memory. |

In React Native, `AppState` gives you `active`, `inactive` and `background`.

The key lesson: **after a few seconds in the background, your JavaScript stops.** Timers pause, `setInterval` doesn't fire, WebSockets close. iOS doesn't run apps in the background just because they'd like to. You get background time only for specific, declared purposes:

- **Background fetch / background tasks:** short runs that iOS schedules when **it** chooses, based on battery, network and how often the user opens your app. With Expo, that's `expo-background-task`. Don't expect exact timing.
- **Push notifications:** visible notifications always work. Silent ones can wake your app, but iOS throttles them.
- **Specific modes:** audio playback, location updates, VoIP, Bluetooth, each declared in `UIBackgroundModes` and checked by App Review.

So design for it: **save state when the app goes to the background**, and refresh it when it becomes active again.

## App Transport Security

By default, iOS blocks plain `http://` network requests. **App Transport Security** (ATS) requires HTTPS with modern TLS. That's why your app can fetch from `https://api.example.com` but fails on `http://192.168.1.5:8000` during development. The right fix is HTTPS everywhere. If you need an exception for local development, scope it to that domain in `NSAppTransportSecurity` rather than turning ATS off entirely.

## Versions and builds

iOS has two numbers:

- **`CFBundleShortVersionString`**: the version users see, like `1.4.0` (`version` in your Expo config).
- **`CFBundleVersion`**: the build number, which must **increase** for every upload to App Store Connect (`ios.buildNumber`, or let EAS auto-increment it).

Upload the same build number twice and App Store Connect rejects it.

## TestFlight and review

- **TestFlight** distributes builds to testers. Internal testers (your team) get builds as soon as processing finishes. External testers need a light beta review first.
- **App Review** checks every App Store release. Common rejections for React Native apps: missing or vague usage descriptions, a login wall without a demo account for the reviewer, and no account deletion option in apps that let users create accounts.
- **Over-the-air updates** (EAS Update) can change your JavaScript and assets without a review, but anything native (new libraries, plist changes, entitlements) needs a new build. Apple's rules also say OTA updates mustn't change the app's main purpose.

## The takeaway

iOS is strict in predictable ways. Each app lives in its own sandbox. Info.plist and entitlements declare what you're allowed to do, and signing proves it. The lifecycle stops your code soon after the user leaves. Learn these five ideas and most iOS errors in a React Native project stop being mysterious: they're usually a missing declaration, a signing mismatch, or code that expected to keep running in the background.
