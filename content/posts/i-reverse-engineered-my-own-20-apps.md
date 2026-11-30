---
title: "I reverse-engineered 20 of my own apps. Here's what an attacker would see."
description: "One evening, free tools and a script: what you can pull out of a published Android app, and what I'm fixing in mine."
date: 2026-11-27
tags: [security, mobile, reverse-engineering]
---

# I reverse-engineered 20 of my own apps. Here's what an attacker would see.

*One evening, free tools and a script: what you can pull out of a published Android app, and what I'm fixing in mine.*

---

I've published 20 Android apps as downloadable APKs: 15 in React Native/Expo and 5 in Flutter. Some are small games; a few handle sensitive things like menstrual cycles, a child's health and savings groups.

I'd always assumed the code inside an APK was "compiled, so safe enough". So I tested that assumption on myself: I decompiled every one of them, the way someone copying or attacking them would.

## The toolkit (all free, all on a Mac)

No Kali Linux required. Everything here runs on macOS through Homebrew:

- **jadx:** decompiles the Java/Kotlin code back to readable source.
- **apktool:** decodes the manifest and resources.
- **unzip:** an APK is just a zip. Your JS bundle, images and ML models sit in `assets/`.
- **hermes-dec:** disassembles React Native's Hermes bytecode.
- **strings:** the oldest trick there is, and still the most useful.

I wrapped them in one script that tears down an APK and writes a `FINDINGS.txt`. It covers:

- likely secrets (Google keys, private keys, JWTs, Stripe and AWS keys);
- URLs;
- permissions;
- exported components;
- network security settings.

Twenty apps took about 13 minutes.

## What I found

**The good news: no real secrets.** No private keys, no service-role tokens, no payment keys, in any of the 20. That isn't luck. Most of my apps are offline-first, and the two with backends use per-user tokens issued at sign-in, so there's nothing secret to ship.

**One Google API key, in Kairos.** Every Firebase app ships one; it's in `res/values/strings.xml` for anyone to read. That's by design: a Firebase key identifies your project, it doesn't authorise anything on its own. What protects your data is your **Firestore and Storage security rules**. Kairos only uses Crashlytics, so the risk is low, but I'm still restricting the key in Google Cloud to my package name and signing certificate. If your app uses Firestore with permissive rules, the key in your APK is all someone needs to read your database.

**The code is less readable than I feared, and more readable than you'd hope.**

- All 15 React Native apps ship **Hermes bytecode**, not plain JavaScript, so you can't just open the bundle and read it. But running `strings` still shows my function names (`signInLive`, `setToken`), storage keys and API addresses. Bytecode hides the logic, not the strings.
- The 5 Flutter apps compile Dart to native ARM code (`libapp.so`). They're even harder to read, but strings still show through.

**Rule of thumb:** anything you type in quotes in your app's code, someone can read.

**Permissions I never asked for.** The default Expo Android config, plus libraries like `expo-av`, added things to apps that don't need them:

- `SYSTEM_ALERT_WINDOW` ("draw over other apps") in 12 apps. Google Play asks you to justify this one.
- Storage read and write in apps that never touch files.
- `RECORD_AUDIO` in a puzzle game.

None of it was in my code. It all came in through dependencies. **Your manifest is the sum of your dependencies, not just your intentions.** The only way to know is to look at the built APK, not your `app.json`.

**Backups were on everywhere.** `allowBackup="true"` was set on every React Native app, which means the app's local storage goes into the user's Google backup. For a game, who cares. For **Periodica**, a period tracker, and **CribDoc**, which holds a child's health information, that's sensitive health data leaving the device without the user really choosing it. Those two get `allowBackup: false` first.

**Exported components were fine.** Each app exposes only its launcher screen plus standard library receivers. Other apps can't start my internal screens or services.

**Two published builds were out of date.** The downloadable Ajo APK predates its sync backend; it doesn't even request the `INTERNET` permission. And CribDoc ships a 36 MB ML runtime but no model file yet. A teardown is also a very honest release audit.

## What I'm changing

1. **No backups for health data:** `allowBackup: false` in Periodica and CribDoc.
2. **Block the junk permissions** with Expo's `android.blockedPermissions`, the same in every app.
3. **Restrict the Firebase key** to my package and SHA-1.
4. **Run the teardown before every release.** It takes under a minute per app.
5. **Keep anything that must stay secret on a server.** Treat everything inside the APK, including model weights, as public.

## Try it on your own app

```bash
brew install jadx apktool
unzip -o app.apk -d app_unzipped
strings app_unzipped/assets/index.android.bundle | grep -iE "key|secret|token|https://"
```

Five minutes, and you'll know more about your app than your `package.json` does.

*A note on ethics: do this to your own apps. If you look at someone else's for learning and find something real, tell them privately first and give them time to fix it. Reverse engineering to understand is fine. Publishing someone's keys is not.*
