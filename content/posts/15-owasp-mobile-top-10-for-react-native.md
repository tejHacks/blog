---
title: "The OWASP Mobile Top 10, translated for React Native developers"
description: "Each of the ten most common mobile security risks, what it looks like in an Expo or React Native app, and the fix."
date: 2026-12-02
tags: [security, mobile, react-native]
---

# The OWASP Mobile Top 10, translated for React Native developers

*Each of the ten most common mobile security risks, what it looks like in an Expo or React Native app, and the fix.*

---

OWASP (the Open Worldwide Application Security Project) publishes a list of the ten biggest security risks in mobile apps. The current list, released in 2024, is written in general terms. Here's what each item looks like in the code React Native developers actually write, and how to fix it.

## M1: Improper credential usage

**What it looks like:** an API secret in `.env` with the `EXPO_PUBLIC_` prefix. A Firebase Admin key bundled "just for this one feature". A shared demo account's password hard-coded in a login screen.

**Fix:** the app holds only per-user credentials issued at sign-in. Anything that must stay secret lives on a server you control, which calls the third-party API for the app. Assume every string in your bundle is public; Hermes bytecode doesn't hide string literals.

## M2: Inadequate supply chain security

**What it looks like:** a 900-package `node_modules`, an abandoned library with native code, a `postinstall` script nobody read, or a dependency that quietly adds Android permissions.

**Fix:**
- Commit your lockfile and install with `npm ci` in CI.
- Run `npm audit` and keep Expo SDK and React Native versions current.
- Prefer well-maintained libraries (check React Native Directory).
- **Inspect the built app's manifest,** not just `app.json`. In my own apps, libraries added `SYSTEM_ALERT_WINDOW` and microphone access I never asked for. `android.blockedPermissions` removes them.

## M3: Insecure authentication and authorization

**What it looks like:** the app hides the "delete" button for non-admins, but the API endpoint doesn't check the role. Or a request like `GET /api/orders/123` returns any user's order if you change the number.

**Fix:** every rule is enforced **on the server**: who you are (authentication) *and* what you're allowed to touch (authorization, including ownership of the specific record). The app's checks only exist to make the interface nicer. Test them with curl, not with the app.

## M4: Insufficient input/output validation

**What it looks like:** trusting a deep link's parameters (`myapp://reset?token=...&email=...`), rendering server-provided HTML in a WebView, building SQL in a backend from app input, or passing user text to `eval`-like functions.

**Fix:**
- Validate input on the server with a schema (Laravel validation rules, Zod, Joi).
- Treat deep link parameters as untrusted input, and never perform an action from a link alone without confirmation.
- In WebViews, limit `originWhitelist`, avoid `injectedJavaScript` with user data, and keep `javaScriptEnabled` off when you don't need it.

## M5: Insecure communication

**What it looks like:** `usesCleartextTraffic="true"` to make a development server work, then shipping it. iOS `NSAllowsArbitraryLoads: true`. A "trust all certificates" networking hack copied from Stack Overflow.

**Fix:** HTTPS everywhere. If you need plain HTTP during development, allow it only for specific hosts: an Android network security config for `10.0.2.2` and `localhost`, and iOS `NSAllowsLocalNetworking`. Consider certificate pinning only if your threat model needs it, with a backup pin.

## M6: Inadequate privacy controls

**What it looks like:** collecting precise location when city-level would do. Logging emails and phone numbers to an analytics service. Health data included in device backups.

**Fix:** collect the minimum. Strip personal data from logs and crash reports. On Android, set `allowBackup: false` for apps holding sensitive data (I did this for my period tracker and child-health app). Show only anonymised identifiers for other users. Your Play Store data-safety form must match what the app really does.

## M7: Insufficient binary protections

**What it looks like:** an attacker unpacks your APK, reads your logic, removes a "premium" check, and redistributes it. Or uses Frida to hook your functions at runtime.

**Fix:** be realistic. You can't stop a determined reverse engineer. You *can*:
- enable R8/ProGuard for the native layer;
- ship Hermes bytecode rather than plain JS;
- make sure nothing valuable depends on the binary staying secret, so premium features and limits are checked by the server.
- Banking and payments apps may add root/jailbreak detection and Play Integrity / App Attest checks, enforced server-side.

## M8: Security misconfiguration

**What it looks like:** debug builds published by mistake, `android:debuggable`, exported activities that let other apps open internal screens, overly broad file-provider paths, a production API with debug error pages.

**Fix:**
- Review the final `AndroidManifest.xml` of the release build (`apktool d app.apk`).
- Check exported components and keep only the launcher exported.
- Make sure the release build is signed with the release key, not the debug key.
- Turn off debug mode and verbose errors on your backend.

## M9: Insecure data storage

**What it looks like:** an auth token in AsyncStorage. A cached copy of the user's ID card in the app's documents folder. Sensitive screens that show up in the app switcher preview.

**Fix:**
- Tokens and secrets go into `expo-secure-store` (Keychain/Keystore) with an accessibility level like `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`.
- Large sensitive data: encrypt it, with the key in secure storage.
- Delete temporary files when you're done.
- Clear data on sign-out, including caches and query clients.

## M10: Insufficient cryptography

**What it looks like:** "encrypting" with base64, rolling your own cipher, using `Math.random()` for tokens, MD5 for anything security-related, or a hard-coded encryption key.

**Fix:**
- Use platform or well-reviewed libraries: `expo-crypto` for random bytes and hashing, and the platform keystore for keys.
- AES-GCM or ChaCha20-Poly1305 for encryption.
- Never invent a scheme.
- On the server, passwords get Argon2id or bcrypt.

## A one-page checklist

Before each release:

1. `strings` the bundle: no secrets?
2. Read the release manifest: only needed permissions, `allowBackup` correct, only the launcher exported?
3. Cleartext traffic off, apart from deliberate development hosts?
4. Tokens in secure storage, cleared on sign-out and on 401?
5. Every API rule tested against the server directly, without the app?
6. Dependencies updated and audited?
7. Release build signed with the release key?

## The takeaway

Most of the Mobile Top 10 comes down to two principles: **the app is public, and the server is the authority.** Keep secrets and rules on the server, keep the user's data minimal and in secure storage, and check what you actually ship, not just what you meant to.
