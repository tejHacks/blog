---
title: "Nothing in your mobile app is secret: a React Native developer's guide to what ships"
description: "Environment variables, Hermes, \"obfuscation\" and where your API keys actually end up."
date: 2026-11-27
tags: [security, react-native, mobile]
---

# Nothing in your mobile app is secret: a React Native developer's guide to what ships

*Environment variables, Hermes, "obfuscation" and where your API keys actually end up.*

---

A question I see from React Native developers every week: *"Where do I put my API key so users can't see it?"*

The honest answer is **nowhere in the app**. Here's why, and what to do instead.

## `.env` doesn't hide anything

In Expo, variables prefixed `EXPO_PUBLIC_` are inlined into your JavaScript bundle at build time:

```ts
const url = process.env.EXPO_PUBLIC_API_URL; // becomes "https://api.myapp.com" in the bundle
```

The prefix name is the warning: it's **public**. `.env` keeps the value out of your **git repo**; it does not keep it out of your **app**. After the build, the string sits in `assets/index.android.bundle` inside the APK. The same goes for `react-native-config`, `app.config.js` `extra` fields, and Flutter's `--dart-define`.

## "But Hermes compiles it"

Hermes turns your JavaScript into bytecode, which is great for startup speed and does make the code hard to read. But string literals survive compilation intact. When I ran `strings` over my own apps' Hermes bundles, I could see:

- function names like `signInLive` and `setToken`;
- my storage key names;
- my API base URL.

Flutter is similar. Dart compiles to native ARM code, but `strings libapp.so` shows every literal. **Bytecode and native compilation hide your logic, not your strings.**

## What about obfuscation?

R8/ProGuard renames the Java/Kotlin layer, and you should turn it on, because it shrinks the app too. JavaScript obfuscators exist as well. But obfuscation only slows someone down. Anyone with a debugger, or Frida on a test phone, can hook your network calls and read the decrypted key the moment your app uses it. If the app can use a secret, a determined person can extract it.

## So what's safe to ship?

**Fine to ship (identifiers, not credentials):**
- Your API's base URL.
- Firebase config, including the `AIza…` key, **as long as your Firestore and Storage rules are locked down.**
- Supabase's **anon** key, **as long as row-level security is on for every table.**
- Public analytics or crash-reporting IDs.
- Maps keys **restricted** to your app's package and signing certificate.

In every case, the key just says *which* project; something on the server decides *what's allowed*. Restrict those keys anyway (by package name and SHA-1 on Android, bundle id on iOS) so nobody can bill their usage to you.

**Never ship:**
- Supabase `service_role` keys, Firebase Admin credentials, database passwords.
- Paid-API secret keys: OpenAI, Stripe secret keys, SMS gateways, payment provider secrets.
- Private signing keys, JWT signing secrets.
- Anything whose name contains "secret" or "admin" and isn't per-user.

## The pattern that works: a thin backend

If your app needs a paid API, put a small server in between:

```
App  ──(user's token)──►  Your API  ──(your secret key)──►  OpenAI / Paystack / SMS
```

- The app holds only a **per-user token**, issued at sign-in and stored in the Keychain/Keystore (`expo-secure-store`, `flutter_secure_storage`).
- The server holds the real key, checks who the user is, **rate-limits** them and enforces the rules.
- If a token leaks, you revoke one user's session, not your whole account.

That's how my own apps with backends work. HowMarket and Ajo use small Laravel APIs with Sanctum tokens, and a teardown of all 20 of my apps found no real secrets anywhere.

The backend can be tiny: a few endpoints on Laravel, Express or a serverless function. "I don't want to build a backend" is how API keys end up on GitHub and in leaked-key search engines.

## Also: rules belong on the server

The same logic applies to business rules. If your app checks "is this user premium?" or "max 20 posts a day" only on the phone, someone can patch the app or call your API directly with curl. **Enforce limits, permissions and ownership on the server;** the app's checks are just for a nice user experience.

## A 2-minute self-check

```bash
unzip -o your-app.apk -d unzipped
strings unzipped/assets/index.android.bundle | grep -iE "sk_|secret|service_role|private|password|AIza"
grep -o 'name="google_api_key">[^<]*' -r unzipped 2>/dev/null
```

If anything there would cost you money or data in a stranger's hands, move it behind your server today.

**The mindset:** your app is a public document that happens to run. Write it that way.
