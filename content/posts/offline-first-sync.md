---
title: "Offline-first sync for a savings app, and the bug that turned \"Ẹgbẹ́ Ọlá ₦\" into garbage"
description: "What I learned wiring a Flutter app to a Laravel API for people whose network drops in the middle of a request."
date: 2026-11-27
tags: [mobile, flutter, backend]
---

# Offline-first sync for a savings app, and the bug that turned "Ẹgbẹ́ Ọlá ₦" into garbage

*What I learned wiring a Flutter app to a Laravel API for people whose network drops in the middle of a request.*

---

Ajo (also called esusu) is a rotating savings group. Ten people each put in ₦10,000 a week, and each week one person collects the pot. Organisers usually track it in a notebook or a WhatsApp group. I built a Flutter app for it, and then a Laravel API so a group's records survive a lost phone.

The constraint that shaped everything: **the network is unreliable**. Mobile data drops, hotspots go quiet, and requests time out halfway through. An organiser marking contributions at a meeting can't wait for a spinner.

So the app is offline-first: every change saves on the phone immediately, and syncing happens whenever it can.

## The shape of the sync

```
tap "paid"  ──►  save locally  ──►  add group id to pending queue  ──►  try to push
                                                                      │
                          later / on reconnect / on "Sync now"  ◄─────┘
```

Three decisions made this simple:

**1. Client-generated ids.** Groups get their id on the phone, not from the database. A group created offline has the same id before and after sync, so nothing needs remapping. The API uses string primary keys and checks that the id belongs to the signed-in user (another user's id gets 404, not 403, so ids can't be probed).

**2. A persisted queue.** The app keeps `pendingPush` and `pendingDelete` sets in local storage. If the app is killed mid-sync, the queue is still there on next launch. Deletes go first, then a pull, then pushes.

**3. Last-write-wins on `updatedAt`.** Every change stamps the group with the time it was made. On push, the server compares:

```php
// GroupSync.php: keep the server copy if it's newer, and the controller returns it with a 409
if ($group && $group->client_updated_at && $group->client_updated_at->greaterThan($incomingAt)) {
    return [$group, false];
}
```

On a 409 the app takes the server's copy. When pulling, whichever side is newer wins. For a group run by one organiser, last-write-wins is honest and predictable. If two organisers edited the same group at once, you'd want per-field merging or CRDTs, but that's more complexity than this problem needs.

## Overlapping syncs

A subtle bug: tapping "Sync now" while an automatic sync was running returned the *old* run's result, which had started before the latest change. The fix is that a new request waits for the running sync to finish, then runs again:

```dart
Future<void> syncNow({bool pull = true}) async {
  while (_running != null) {
    await _running;          // wait for the sync already in flight
  }
  final run = _sync(pull);   // then run again, so this call includes every change so far
  _running = run;
  try {
    await run;
  } finally {
    _running = null;
  }
}
```

## The encoding bug

Testing with real names, a group called **"Ẹgbẹ́ Ọlá ₦"** came back from the server as **"áº¸gbáº¹Ì á»lÃ¡ â¦"**.

The server was fine; the database was fine. The problem was one missing word in a header. Laravel's JSON responses say `Content-Type: application/json` **with no charset**. Dart's `http` package, given no charset, decodes the body as **Latin-1**. Every multi-byte UTF-8 character (Yoruba tone marks, ₦, emoji) turned into two or three garbage characters.

The fix:

```dart
final body = jsonDecode(utf8.decode(res.bodyBytes)); // not res.body
```

JSON is defined as UTF-8 (RFC 8259), so decoding it as UTF-8 is always right. I added a test with that exact name, "Ẹgbẹ́ Ọlá ₦", so it can't come back. **If your users don't write in English, test with their names, not "Test Group 1".**

## Talking to a laptop from an emulator

During development the API ran on my Mac and the app ran in emulators, which confused me for longer than I'd like to admit:

- **iOS Simulator:** `127.0.0.1` is the Mac. Easy.
- **Android emulator:** `127.0.0.1` is *the emulator itself*. The Mac is `10.0.2.2`, a special alias the emulator's virtual router provides.

And release builds block plain `http://` by default on both platforms. Rather than switch cleartext on everywhere, I allowed it only for the local dev hosts: an Android network security config listing `10.0.2.2`, `localhost` and `127.0.0.1`, and iOS's `NSAllowsLocalNetworking`. Anything else must be HTTPS. The release build also needed `INTERNET` declared, which debug builds add for you, so it "worked in debug" and failed in release.

## Testing it properly

- **API:** 20 PHPUnit feature tests:
  - auth, including that guests get a JSON 401 and not a redirect to a login page that doesn't exist;
  - ownership;
  - last-write-wins and the 409;
  - validation of cycles and members.
- **App:** 27 tests using a mock HTTP client:
  - the pending queue;
  - conflict handling;
  - the UTF-8 decoding.
- **End to end:** an integration test on the iOS Simulator against the real local API.

## Takeaways

1. **Save locally first, sync second.** The user's tap should never wait on the network.
2. **Let the client create ids,** so offline objects keep their identity.
3. **Pick the simplest conflict rule that's honest for your users,** and return the winner on a conflict.
4. **Decode JSON as UTF-8 yourself.** Don't trust a missing charset.
5. **Release builds are a different network environment** from debug. Test them.

*Code: [ajo-app](https://github.com/tejHacks/ajo-app) · [ajo-api](https://github.com/tejHacks/ajo-api)*
