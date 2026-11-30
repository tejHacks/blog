---
title: "Designing a crowdsourced app that one liar can't break"
description: "How I built HowMarket so a single fake or mistyped price can't move what everyone sees, and why most of the security lives on the server, not in the app."
date: 2026-11-27
tags: [security, backend, mobile]
---

# Designing a crowdsourced app that one liar can't break

*How I built HowMarket so a single fake or mistyped price can't move what everyone sees, and why most of the security lives on the server, not in the app.*

---

Food prices in Nigerian markets move week to week. A 50kg bag of rice at Bodija isn't the same price as at Mile 12, and you usually find out at the stall. HowMarket is my answer: people report what they paid, and everyone sees today's price before leaving home.

The idea is simple. The hard part is trust. The moment anyone can post a number, someone will post a wrong one, by accident (an extra zero) or on purpose (a trader talking prices up). A crowdsourced app is only as good as its worst user.

So I treated it as a security problem first and a UI problem second.

## The threat model

Before writing code I listed who could break it and how:

| Who | What they do |
|---|---|
| A tired shopper | Types ₦820,000 instead of ₦82,000 |
| A spammer | Posts the same fake price 50 times |
| A coordinated group | Several accounts agree on a fake price |
| A modified app | Skips the app's checks and calls the API directly |

The last row changes everything. **Anything the app enforces, an attacker can skip.** An APK can be unpacked, the JavaScript read and the API called with curl. So every rule that matters has to be enforced by the server.

## Layer 1: no single report is "the price"

The published price comes from a consensus function, not the latest report. For each item in each market:

1. **Only recent reports count.** That means the last 14 days, and each report's weight halves every 3 days. Last month's price fades on its own.
2. **Outliers are dropped with a robust test.** I use the *median absolute deviation* (MAD), not the mean and standard deviation, because one huge typo inflates the standard deviation and hides itself. With MAD the typo stands out. On top of that, anything over 2× or under ½ the median is rejected outright.
3. **What's left is combined with a weighted median.** A weighted average would let one large value drag the result; a median doesn't care how extreme the outliers are.

```ts
const z = (0.6745 * Math.abs(r.price - m)) / mad;
if (z > 3.5 || r.price > m * 2 || r.price < m / 2) outliers.push(r);
```

In testing, three reporters said ₦81,000, ₦82,000 and ₦83,500 for rice, and a fourth typed ₦820,000. The app showed **₦82,000**, marked *Verified*, with a note that one report was ignored.

## Layer 2: weight people, not posts

A spammer posting 50 times shouldn't count as 50 people. So:

- **Confidence counts distinct reporters**, not reports. *Verified* needs at least 3 different people agreeing within 3 days with a tight spread. One account posting many times stays *Unconfirmed*.
- **Each reporter has a trust score** from 0.2 to 2. Reports close to the current consensus earn +0.05. Reports far off cost up to −0.15. Trust multiplies the weight of that person's future reports.
- **Neighbours vote.** Confirm 👍 adds weight to a report; a flag 🚩 removes weight.

Trust is scored *before* your own report counts. Otherwise you could post a wild price and get rewarded for agreeing with yourself.

## Layer 3: the server owns the rules

The first version used Supabase with row-level security. I moved it to my own Laravel API so I could see and test every rule myself. The phone is treated as untrusted; the server enforces:

- **At most 20 reports per person per rolling 24 hours.** The 21st gets HTTP 429.
- **Sane price bounds** (₦1 to ₦99,999,999), and the item and market must exist.
- **One vote per person per report,** backed by a database unique constraint, not just an `if` statement. A second vote gets 409.
- **No voting on your own report.** It gets 403.
- **Trust is only changed by the server.** The profile update endpoint accepts name and area, nothing else. Sending `"trust": 2` is silently ignored, and there's a test that proves it.
- **Rate limits:** 10 sign-in attempts per minute, 60 writes and 120 reads per minute.

The consensus code exists twice, in TypeScript in the app and in PHP on the server, and both have the same test cases. The app uses it for instant display; the server uses it for decisions that change someone's trust.

## Layer 4: privacy by default

Other reporters appear in the app as an anonymous id: the first 16 characters of an HMAC of their account id, keyed with a server secret. It's stable, so trust can be shown per reporter. It's not reversible, so nobody can enumerate users or link a price to an email address. There's a test asserting that a public snapshot never contains another user's email or database id.

On the phone, the sign-in token goes into the iOS Keychain or Android Keystore (via `expo-secure-store`), never into AsyncStorage, and it's excluded from device backups.

## What I'd still add

- **Coordinated fakes.** Three fresh accounts can still agree on a fake price. New accounts should start with lower weight, and accounts created close together should be clustered.
- **Location proof.** A light check that you're near the market when you report.
- **Price-tag photos** for disputed reports.

## The takeaway

Security in a community app isn't a login screen. It's a set of assumptions about how people will misuse it, each answered by a rule the server enforces and a test that proves it. Design the maths so one bad actor is just noise, and assume the client is already compromised.

*HowMarket is open source: [app](https://github.com/tejHacks/howmarket-mobile) · [API](https://github.com/tejHacks/howmarket-api)*
