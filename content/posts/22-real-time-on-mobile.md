---
title: "Real-time on mobile: polling, long polling, Server-Sent Events or WebSockets?"
description: "Four ways to get live updates from a server, what each costs on a phone with a flaky network, and how to choose without over-engineering."
date: 2026-12-09
tags: [networking, mobile, backend, react-native]
---

# Real-time on mobile: polling, long polling, Server-Sent Events or WebSockets?

*Four ways to get live updates from a server, what each costs on a phone with a flaky network, and how to choose without over-engineering.*

---

Sooner or later every app needs something "live": a chat message, a delivery driver's position, a price that changes, an order status. The usual reflex is "add WebSockets". Sometimes that's right. Often a simpler option is cheaper to build, easier to debug, and kinder to the battery.

HTTP was designed for the **client to ask** and the **server to answer**. Every real-time technique is a different way to let the server speak first.

## 1. Polling: just ask again

The app asks every few seconds: "anything new?"

```ts
useEffect(() => {
  const id = setInterval(async () => {
    const res = await fetch(`${API}/orders/${orderId}`);
    setOrder(await res.json());
  }, 10_000);
  return () => clearInterval(id);
}, [orderId]);
```

**Good:** trivial to build, works through every proxy and firewall, and your server stays stateless. Caching headers (`ETag` → `304 Not Modified`) make "nothing changed" replies tiny.

**Bad:** updates arrive up to one interval late, and most requests return nothing. On mobile, each request can wake the radio, which then stays in a high-power state for a few seconds afterwards. Polling every 2 seconds is a battery drain.

**Use it when:** a delay of 10–60 seconds is fine. Think order status, dashboards, or a sync loop. A lot of "real-time" requirements turn out to be "within half a minute" requirements once you ask.

## 2. Long polling: ask, and the server waits

The app sends a request, and the server **holds it open** until there's news (or a timeout, say 30 seconds). As soon as a response arrives, the app immediately asks again.

```
App:    GET /events?after=1042  ───────────────────────┐
Server:                         (waits 12 s ... news!) └─▶ 200 [event 1043]
App:    GET /events?after=1043  ─── ...
```

**Good:** close to instant, and it's still plain HTTP. The `after` cursor means nothing is missed between requests.

**Bad:** each waiting client ties up a connection on your server, which matters if your backend uses a thread per request (classic PHP setups, for example). Some proxies cut idle requests early.

**Use it when:** you want near-instant updates but can't run a WebSocket server. It's still a solid fallback.

## 3. Server-Sent Events: one response that never ends

With **SSE**, the app makes one HTTP request and the server keeps the response open, writing events as text whenever it likes:

```
HTTP/1.1 200 OK
Content-Type: text/event-stream

id: 1043
event: price
data: {"item":"rice-50kg","priceKobo":7850000}

id: 1044
event: price
data: {"item":"garri-paint","priceKobo":250000}
```

The format is just lines of text. If the connection drops, the client reconnects and sends a `Last-Event-ID` header so the server can resume from where it left off.

**Good:** it's ordinary HTTP, so auth headers, proxies and HTTP/2 all just work. It's simple to produce from almost any backend, and resuming is built into the protocol. It's the same format many LLM APIs use to stream tokens.

**Bad:** it's **one-way**, server to client. The client still sends things with normal requests (which is usually fine). Browsers have `EventSource` built in, but React Native doesn't, so you need a small library or a streaming `fetch` reader.

**Use it when:** the server pushes and the client mostly listens. Think live prices, notifications in the app, progress updates, or AI responses.

## 4. WebSockets: a two-way pipe

A **WebSocket** starts as an HTTP request that asks to "upgrade". After that, the same TCP connection becomes a two-way channel where both sides send messages whenever they want, with very little overhead per message.

React Native includes `WebSocket` as a global:

```ts
const ws = new WebSocket(`wss://api.example.com/live?token=${token}`);
ws.onmessage = (e) => handle(JSON.parse(e.data));
ws.onclose = () => scheduleReconnect();
ws.send(JSON.stringify({ type: 'typing', chatId }));
```

**Good:** the lowest latency and overhead in both directions. It's the right tool for chat, multiplayer games, collaborative editing and live location.

**Bad:** it's **stateful**. Your servers must keep every connection open, load balancers need to support it, and scaling across several servers needs a pub/sub layer (Redis, for example) so a message reaches a user connected to a different server. There's no built-in resume, so **you** design the message ids and "what did I miss?" logic.

**Use it when:** both sides talk often and low latency matters.

## The part tutorials skip: phones aren't browsers

On a laptop, a connection can stay open all day. On a phone, it can't count on that:

- **Backgrounding kills it.** When your app goes to the background, iOS suspends it within seconds and Android restricts it. Your WebSocket or SSE stream will be closed. **You cannot keep a live connection in the background** for updates; that's what [push notifications](../how-push-notifications-reach-your-phone/) are for.
- **Networks change.** Moving from Wi-Fi to mobile data changes the phone's IP address, and the old TCP connection dies, sometimes without either side noticing for a while.
- **Mobile networks drop idle connections.** Carrier NAT routers forget idle connections, sometimes after just a few minutes. Send a small heartbeat (ping) every 20–30 seconds so you detect dead connections and keep the NAT entry alive.

So any real-time connection on mobile needs this:

```ts
let attempt = 0;
function scheduleReconnect() {
  const base = Math.min(30_000, 1000 * 2 ** attempt++);   // 1s, 2s, 4s ... capped at 30s
  const delay = base / 2 + Math.random() * (base / 2);     // jitter
  setTimeout(connect, delay);
}
// on successful open: attempt = 0, then ask "what did I miss since event N?"
```

- **Exponential backoff with jitter,** so when your server restarts, 10,000 phones don't all reconnect in the same second.
- **Reconnect when the app comes back to the foreground** (React Native's `AppState`) and when the network returns.
- **Catch up after reconnecting:** fetch anything missed since the last event id you saw. A live connection gives you speed; the catch-up query makes it correct.

That last point is the most important. **Treat the live channel as a fast hint and your normal API as the truth.** If a message arrives over the socket, great. If the socket was down, the catch-up fetch fills the gap.

## Choosing

| Need | Pick |
|---|---|
| Updates within ~30 s are fine | Polling (with ETags) |
| Server → client, near-instant | SSE |
| Near-instant, but no streaming support on the server | Long polling |
| Both directions, frequent, low latency | WebSockets |
| Reach the user when the app is closed | Push notifications |
| Offline-first app with sync | Your sync loop, plus push or a live channel as the "sync now" signal |

Managed services (Firebase, Supabase, Ably, Pusher and others) wrap these same techniques. They save you from running the infrastructure, but the mobile rules still apply: reconnect, catch up, and don't rely on background connections.

## The takeaway

Start with the simplest thing that meets the actual latency requirement. Polling is underrated, SSE covers most "server pushes updates" needs, and WebSockets earn their complexity when both sides talk constantly. Whatever you choose, on a phone the connection **will** drop, so design reconnection and catch-up from day one, and use push for everything that has to happen while the app is closed.
