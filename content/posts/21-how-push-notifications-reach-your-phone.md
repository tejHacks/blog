---
title: "How a push notification actually reaches your phone: APNs, FCM and the one connection your OS keeps open"
description: "Device tokens, the push services in the middle, why your phone doesn't poll every app's server, and the mistakes that make notifications silently disappear."
date: 2026-12-08
tags: [networking, mobile, react-native, backend]
---

# How a push notification actually reaches your phone: APNs, FCM and the one connection your OS keeps open

*Device tokens, the push services in the middle, why your phone doesn't poll every app's server, and the mistakes that make notifications silently disappear.*

---

A customer pays, and a second later the shop manager's phone buzzes: "Payment made, needs approval". The manager's app wasn't open. The phone might have been asleep in a pocket. So how did your server reach it?

Your server didn't reach it at all, at least not directly. This post follows a notification from your backend to the lock screen, and explains why each step exists.

## The problem push solves

Your server can't just open a connection to a phone:

- Phones usually sit behind **NAT** on mobile networks and home routers, with no public address you can connect to (see [the networking post](../ip-addresses-subnets-and-ports/)).
- Their IP address changes whenever they move between Wi-Fi and mobile data.
- If every app kept its own connection open to its own server, the radio would never sleep and the battery would be gone by lunchtime.

So the operating system makes a deal: **it keeps one connection open**, to the platform's push service, and all apps share it. On iOS that service is **APNs** (Apple Push Notification service). On Android it's **FCM** (Firebase Cloud Messaging), with the connection held by Google Play services.

That single, long-lived, mostly idle connection is cheap. The phone sends a tiny keep-alive now and then, and the radio sleeps the rest of the time.

## The four parties

```
[Your server] ──HTTPS──▶ [APNs / FCM] ══persistent connection══▶ [Phone OS] ──▶ [Your app]
```

1. **Your app** asks the OS for a **device token** (on Android it's called a registration token).
2. **Your app** sends that token to **your server**, which stores it against the user.
3. When something happens, **your server** sends the message plus the token to **APNs or FCM** over HTTPS.
4. **The push service** delivers it down the phone's open connection, and **the OS** shows it or wakes your app.

The token is an address: it identifies **this app on this device** to the push service. It's not a secret in the way a password is, but don't log it or leak it carelessly either.

## Step by step

### 1. Permission and the token

On iOS, and on Android 13 and later, the user has to grant notification permission before notifications are shown. In an Expo app, `expo-notifications` handles both the permission prompt and getting a token. You can request either:

- the **native device token** (an APNs token on iOS, an FCM token on Android), if your server talks to Apple and Google directly, or
- an **Expo push token**, if you send through Expo's push service, which forwards to APNs and FCM for you.

Ask for permission when it makes sense ("Turn on alerts so you know when a payment needs approval"), not the moment the app first opens. On iOS, if the user says no, you can't show the system prompt again; they'd have to change it in Settings.

### 2. Storing tokens properly

Tokens **change**: after a reinstall, a restore to a new phone, or when the platform rotates them. Treat them as a list per user, not one field:

```
push_tokens(user_id, token, platform, updated_at)
```

Send the current token to your server on every app start and after login, and remove it on logout so the next person to use the phone doesn't get the previous user's alerts.

### 3. Sending

Your server authenticates to the push service:

- **APNs:** an HTTP/2 request, signed with a key from your Apple developer account.
- **FCM:** the HTTP v1 API, authenticated with a Google service-account credential.

The message has two parts you should keep distinct:

- **Notification content** (title and body): the OS shows it even if your app isn't running.
- **Data** (key–value pairs): handed to your app, for example `{ saleId: "RM-241127-7K3Q" }`, so that tapping the notification opens the right screen.

Payloads are small: about **4 KB** on both platforms. Send an id and let the app fetch the details, rather than sending the whole record.

### 4. Delivery

If the phone is online, delivery usually takes well under a second. If it's offline, the push service **holds** the message for a while and delivers it when the phone reconnects. Usually only the latest message per "collapse key" is kept, so a phone that was off for a day doesn't get 200 buzzes at once.

## Why notifications disappear

When push "doesn't work", the cause is almost always one of these:

**Push is best-effort.** Neither Apple nor Google guarantees delivery or timing. Never make push the **only** way important information reaches someone. In an app where money is involved, the authoritative state lives on your server and in the app's synced data. Push is just the doorbell.

**Battery optimisation.** Android's Doze mode and app standby buckets delay normal-priority messages when the phone is idle. High-priority messages get through, but Android may demote your app's priority if you mark everything high priority and the user never interacts with the notifications. Some Android manufacturers add their own aggressive battery killers on top, which can stop background apps completely.

**Silent pushes on iOS are throttled.** A "background" push that wakes your app without showing anything (`content-available`) is treated as a hint. iOS may delay or drop it based on battery, how often you send them, and whether the user force-quit your app.

**Dead tokens.** When the push service replies that a token is invalid (APNs returns `410 Unregistered`; FCM returns `UNREGISTERED`), delete it. If you keep sending to dead tokens you waste requests, and your logs fill with noise that hides real failures.

**Development vs production.** On iOS, development builds and App Store builds use different APNs environments. A token from one doesn't work in the other.

**Missing setup.** On Android with FCM, the app needs the Firebase config (`google-services.json`) built in. On iOS, the push notification entitlement is needed. In Expo apps both come from your app config, but they only take effect after a **new native build**: an over-the-air update can't add them.

## A design I trust

1. **The server is the source of truth.** The notification says "something changed". The app syncs to find out what.
2. **Keep a fallback.** When the app opens or syncs, it shows the same alerts (a badge, a "Pending approval" card), so a dropped push costs a delay, not missed money.
3. **Make tapping a notification idempotent.** It should navigate to the right screen without causing any change on its own. Approvals happen on that screen, with the current data.
4. **Clean up tokens** on logout and when the push service reports them invalid.
5. **Respect people's attention.** Notify about things that need action. If you spam, users will turn notifications off, and on iOS it's hard to win them back.

## The takeaway

Your server never talks to the phone. It talks to Apple or Google, who talk to the operating system over one connection the phone keeps open for every app. Tokens are per-device addresses that change over time, delivery is fast but not guaranteed, and the battery-saving rules decide when "now" actually happens. Design as if any push might be lost, and they become a pleasant extra rather than a single point of failure.
