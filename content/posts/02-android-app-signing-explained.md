---
title: "Android app signing explained: keystores, upload keys and the file you must never lose"
description: "Why your app has a signature, what Play App Signing changed, and how one lost file can stop every user from getting your update."
date: 2026-11-30
tags: [mobile, android, security, react-native]
---

# Android app signing explained: keystores, upload keys and the file you must never lose

*Why your app has a signature, what Play App Signing changed, and how one lost file can stop every user from getting your update.*

---

The first time I rebuilt one of my apps on a new machine and tried to install it over the old version, Android refused:

```
INSTALL_FAILED_UPDATE_INCOMPATIBLE: signatures do not match
```

Same code, same package name, but a different key, so Android treated it as a different app. That error taught me more about app signing than any tutorial. Here's what's going on.

## What a signature is for

Every APK and AAB is signed with a private key. Android uses the signature for two things:

1. **Integrity.** If anyone changes a single byte of the app after signing, the signature no longer matches and Android won't install it.
2. **Identity over time.** An update is only accepted if it's signed by the **same key** as the installed app. That's what stops someone from publishing a fake "update" to your banking app.

The signature doesn't prove *who you are* the way a website's certificate does. Android app certificates are usually self-signed. It proves *continuity*: this update came from whoever made the original.

## The keystore

The private key lives in a **keystore** file (`.jks` or `.keystore`), protected by a password, with the key stored under an **alias** that has its own password.

```bash
keytool -genkeypair -v -storetype PKCS12 \
  -keystore my-upload-key.keystore -alias my-key-alias \
  -keyalg RSA -keysize 2048 -validity 10000
```

You can inspect any signed APK, including other people's, to see which certificate signed it:

```bash
apksigner verify --print-certs app-release.apk
# Signer #1 certificate SHA-256 digest: 9a:3f:...
```

That SHA-256 (and the older SHA-1) fingerprint is what you paste into Firebase, Google Sign-In and Maps key restrictions.

## Debug key vs release key

- **Debug builds** are signed automatically with `~/.android/debug.keystore`, which every machine generates for itself. That's why a debug build from your laptop can't update a debug build from your colleague's laptop.
- **Release builds** must be signed with *your* key. In React Native that's configured in `android/app/build.gradle` under `signingConfigs`; with Expo's EAS Build, EAS can generate and store it for you.

Note that a bare React Native template signs release builds with the debug key until you change it. Shipping that is a common mistake.

## Play App Signing: two keys instead of one

Before 2017-ish, losing your keystore meant you could never update your app again. You'd publish a new app under a new package name and lose every review and install.

**Play App Signing** split the job into two keys:

| Key | Who holds it | What it does |
|---|---|---|
| **App signing key** | Google | Signs the APKs that users actually download |
| **Upload key** | You | Signs the AAB you upload, proving it came from you |

When you upload an AAB, Google checks your upload key, then re-signs the generated APKs with the app signing key. If you lose your **upload key**, you can ask Google to register a new one through Play Console support. If you lose a key that signs a **sideloaded APK** (like ones on GitHub Releases), there's no help desk: existing users can't update and must uninstall first.

New apps on Google Play are required to publish as AABs, so Play App Signing is effectively the default now.

## The rules I follow now

1. **The keystore never goes in git.** Add `*.keystore` and `*.jks` to `.gitignore`. A keystore plus its password in a public repo lets anyone sign "updates" to your sideloaded app.
2. **Back it up in two places**, outside the project folder: an encrypted drive and a password manager's file attachments both work. I keep mine in a separate `keys/` folder that no repo can see.
3. **Passwords go in `~/.gradle/gradle.properties` or environment variables**, not in `build.gradle`.
4. **Write down the alias.** You will forget it.
5. **Record the fingerprints** (SHA-1 and SHA-256) next to the backup. Every Google service you add later asks for them.
6. **Know which key signed each published build.** If your GitHub APK came from EAS and your Play build from a local keystore, they are different apps as far as a phone is concerned.

## A quick check before every release

```bash
# Which key signed this build?
apksigner verify --print-certs app-release.apk | grep SHA-256

# Is it the debug key by mistake?
keytool -list -v -keystore ~/.android/debug.keystore \
  -storepass android -alias androiddebugkey | grep SHA256
```

If the two fingerprints match, stop: you're about to ship a debug-signed release.

## The takeaway

Your signing key is your app's identity. Code can be rewritten, and screenshots can be retaken, but a lost key on a sideloaded app can't be recovered. Treat the keystore like the deed to a house: one copy in use, two copies somewhere safe, none in git.
