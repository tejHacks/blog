---
title: "Sessions, tokens or JWTs? Choosing authentication for a mobile app"
description: "What each option really is, why JWTs aren't automatically the modern choice, and the setup I use for React Native apps."
date: 2026-11-30
tags: [security, mobile, backend, react-native]
---

# Sessions, tokens or JWTs? Choosing authentication for a mobile app

*What each option really is, why JWTs aren't automatically the modern choice, and the setup I use for React Native apps.*

---

After a user signs in, every later request has to prove "it's still me". There are three common ways to do it, and the internet argues about them constantly. Here's a practical comparison from someone who has built the backend *and* the app.

## Option 1: cookie sessions

The classic web approach. The server creates a session record, stores it (in memory, a file, Redis or a database), and sends the browser a cookie containing a random session id. The browser sends the cookie back automatically on every request.

**Good:** revoking is instant (delete the session record), and cookies can be `HttpOnly` so page JavaScript can't read them.

**For mobile:** awkward. Native apps don't have a browser's cookie jar by default, cookies bring CSRF concerns you don't otherwise have, and they assume the same domain. Fine for a web app, rarely the best fit for a native one.

## Option 2: opaque bearer tokens

At sign-in, the server generates a long random string, stores it (ideally a **hash** of it) in a database table linked to the user, and returns it. The app sends it on each request:

```http
Authorization: Bearer 12|k3jX9fQ...
```

The token means nothing by itself. It's "opaque". The server looks it up every time to find the user.

**Good:**
- **Instant revocation.** Delete the row and that device is signed out. "Sign out of all devices" is one query.
- **Nothing leaks from the token itself.** It contains no user data.
- **Simple.** No signing keys to rotate, no clock problems.

**Cost:** one database lookup per request. For most apps, that's nothing.

This is what Laravel Sanctum, Rails' `has_secure_token` and many others do. It's what my HowMarket and Ajo APIs use.

## Option 3: JWTs (JSON Web Tokens)

A JWT is a token that **carries its own data**, signed by the server:

```
eyJhbGciOiJIUzI1NiJ9 . eyJzdWIiOiI0MiIsImV4cCI6MTc5...} . 4Xb9...
      header                    payload (claims)              signature
```

The payload is just base64url-encoded JSON, **not encrypted**. Anyone can decode it; paste one into a decoder and read it. The signature only proves the server issued it and nobody changed it.

**Good:** any server with the verification key can check the token without a database lookup. That's useful when many separate services need to trust the same sign-in, or when an identity provider (Google, Auth0, Firebase, Supabase) issues tokens to your backend.

**The catch: you can't easily take one back.** A JWT is valid until it expires. If a user's phone is stolen, or you ban an account, the token still works until `exp`. The fixes are:

- **Short-lived access tokens** (5–15 minutes) plus a **refresh token** that *is* stored and revocable;
- or a denylist checked on every request, which brings back the database lookup you were trying to avoid.

Common JWT mistakes to avoid:
- Accepting `alg: none` or letting the token pick its own algorithm. Pin the algorithm on the server.
- Putting personal data in the payload. It's readable.
- Long expiry times "to keep users signed in". That's what refresh tokens are for.
- A weak HMAC secret, which can be brute-forced offline from any token.

## So which one?

| Situation | My pick |
|---|---|
| One backend, one or two apps | **Opaque tokens.** Simple and revocable. |
| Using Firebase/Supabase/Auth0 | **Their JWTs**, verified on your server, with their refresh flow. |
| Many microservices verifying the same user | **Short-lived JWTs + revocable refresh tokens.** |
| Web app on the same domain as the API | **Cookie sessions** are still great. |

"JWT" is not a synonym for "secure" or "modern". For most mobile apps with their own backend, an opaque token is the simpler and safer default.

## The mobile half: where the token lives

Whatever you choose, the phone stores a credential. That's where most mobile apps get it wrong.

- **Use the platform's secure storage.** iOS Keychain, Android Keystore. In Expo, `expo-secure-store`; in Flutter, `flutter_secure_storage`.
- **Not AsyncStorage / SharedPreferences.** Those are plain files, readable on rooted devices and included in device backups.
- **Choose the right accessibility.** I use `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: readable after the phone has been unlocked once since boot, and never copied to another device through a backup.
- **Handle 401 everywhere.** One central place in your API client should catch a 401, delete the stored token and send the user to sign-in.
- **Sign out on the server too.** Deleting the token from the phone isn't enough. Call a logout endpoint that revokes it.
- **Send it only over HTTPS.** A bearer token is exactly what the name says: whoever bears it is you.

```ts
// The whole pattern, trimmed down
const token = await SecureStore.getItemAsync('app.token');
const res = await fetch(`${API}/me`, {
  headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
});
if (res.status === 401) {
  await SecureStore.deleteItemAsync('app.token');
  router.replace('/login');
}
```

## The takeaway

Pick the simplest scheme that lets you **revoke access quickly**, keep the token in the phone's secure hardware-backed storage, and treat a 401 as a normal event your app handles gracefully. Revocation is the feature you won't think about until the day you desperately need it.
