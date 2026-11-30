---
title: "What actually happens when your mobile app calls an API"
description: "A mobile developer's tour of the network path: DNS, TCP, TLS, HTTP and the platform rules that block you, using one tap in a real app as the example."
date: 2026-11-27
tags: [networking, mobile, security]
---

# What actually happens when your mobile app calls an API

*A mobile developer's tour of the network path: DNS, TCP, TLS, HTTP and the platform rules that block you, using one tap in a real app as the example.*

---

You tap "Submit price" in an app. About 200 milliseconds later the screen updates. A lot happens in between, and most mobile developers only learn it when something breaks. Here's the whole path, using one request from my app HowMarket: `POST https://api.example.com/api/reports`.

## 1. The app asks the OS for permission to use the network

On Android, the app must declare `android.permission.INTERNET`. Debug builds of React Native and Flutter add it for you; **release builds may not**. That's the classic "works in debug, fails in release" bug. It's the first thing I check now.

On both platforms, the OS also decides whether **plain HTTP** is allowed. Since Android 9 and iOS 9, it isn't by default:
- **Android** reads a *network security config* (an XML file) that can allow cleartext for specific domains only.
- **iOS** reads *App Transport Security* (ATS) keys in `Info.plist`. `NSAllowsLocalNetworking` allows plain http to local addresses without opening it to the whole internet.

The lazy fix of setting `usesCleartextTraffic="true"` everywhere quietly lets any request go out unencrypted. Allow only the hosts you mean.

## 2. DNS: turning a name into an address

The phone doesn't know where `api.example.com` is. It asks a DNS resolver (usually your mobile carrier's, or your Wi-Fi router's) and gets back an IP address, usually cached for a few minutes (the TTL).

**What can go wrong:**
- **Slow DNS on a weak connection** adds hundreds of milliseconds before anything else starts.
- **A captive portal** (hotel or airport Wi-Fi) can answer with its own login page's address.
- **DNS isn't encrypted by default,** so anyone on the network path can see *which* domains your app talks to, even when the content is HTTPS. Android's Private DNS (DNS over TLS) fixes that if the user turns it on.

## 3. TCP: opening a connection

With an IP, the phone opens a TCP connection to port 443. This is the *three-way handshake*: SYN, SYN-ACK, ACK. It costs one full round trip, and on mobile data a round trip can be 50–300 ms.

This is why **connection reuse** matters. OkHttp (Android), URLSession (iOS) and React Native's `fetch` (which uses them) keep connections alive and reuse them. Ten requests over one connection pay the handshake once. HTTP/2 goes further and sends many requests over a single connection at the same time.

## 4. TLS: proving who's on the other end

Before any data moves, TLS does two jobs:

1. **Authentication.** The server sends a certificate chain. The phone checks it chains up to a certificate authority in its trust store, that it hasn't expired, and that the name matches `api.example.com`. This is what stops someone on public Wi-Fi from pretending to be your API.
2. **Encryption.** Both sides agree on session keys, so everything after this is unreadable on the wire.

TLS 1.3 needs one round trip, and resuming a recent session can need zero.

**Certificate pinning** goes one step further: the app only accepts *your* certificate or key, not any valid one. That defends against a compromised or user-installed CA. It also means a certificate rotation can break every installed copy of your app, so pin a backup key, and only pin if your threat model needs it. A banking app probably does; a price-checking app probably doesn't.

## 5. HTTP: the actual request

Now the app sends something like:

```http
POST /api/reports HTTP/2
Authorization: Bearer 12|k3j...
Content-Type: application/json
Accept: application/json

{"item_id":"rice-50kg","market_id":"bodija","price":82000}
```

Three security habits live here:

- **The token in the header is the user's identity.** On the phone, it belongs in the Keychain or Keystore (`expo-secure-store`, `flutter_secure_storage`), not in AsyncStorage or SharedPreferences, which are readable on a rooted device and included in backups.
- **`Accept: application/json` matters.** Without it, my Laravel API once answered an expired token with a redirect to a web login page that didn't exist, and the app got a 500 instead of a clean 401.
- **Never put secrets in the request URL.** URLs end up in server logs, proxies and crash reports.

## 6. The response, and the network's bad days

The server answers with a status code, and the app's job is to treat each one honestly:

| Status | What the app should do |
|---|---|
| 200/201 | Update the UI |
| 401 | Token expired or revoked: clear it and ask the user to sign in again |
| 409 | Conflict: someone else changed it; take the server's version |
| 422 | Show the validation message to the user |
| 429 | Rate limited: back off, don't retry in a loop |
| No response | Timeout or offline: keep the change locally and retry later |

That last row is the mobile reality. Always set a **timeout** (`fetch` has none by default; I use an AbortController with 15 seconds). Show cached data when offline, and never lose the user's input because a request failed.

## 7. Debugging the path

When something breaks, I walk the layers in order:

1. **Can the device reach the host at all?** On the Android emulator, `10.0.2.2` is your laptop and `127.0.0.1` is the emulator itself.
2. **Is cleartext blocked?** Check the network security config or ATS.
3. **Is the certificate valid?** `openssl s_client -connect host:443` shows the chain.
4. **What's actually being sent?** A proxy like mitmproxy or Charles, on a test device with its CA installed, shows every request. This is also a good way to check your own app isn't leaking anything.
5. **What did the server see?** Its logs.

Networking isn't magic, just layers. Once you can name the layer that failed, the fix is usually one line.
