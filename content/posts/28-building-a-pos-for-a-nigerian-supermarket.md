---
title: "Building a POS for a Nigerian supermarket: offline phones, shared stock and money that must never drift"
description: "How RuggedIn lets several cashier phones sell without internet and still agree on every naira: integer kobo, append-only records, an outbox, and a stock counter that can't count a sale twice."
date: 2026-12-15
tags: [mobile, react-native, expo, backend, offline-first]
---

# Building a POS for a Nigerian supermarket: offline phones, shared stock and money that must never drift

*How RuggedIn lets several cashier phones sell without internet and still agree on every naira: integer kobo, append-only records, an outbox, and a stock counter that can't count a sale twice.*

---

RuggedIn is the point-of-sale app I built for **RuggedMarket**, a supermarket in Nigeria. On paper it's simple: scan items, take payment, print a receipt. In practice the requirements are hard to meet together:

- **Several cashier phones** sell at the same time.
- **The internet comes and goes.** The app must work fully offline, for hours if necessary.
- **Money is involved,** so every phone must eventually agree on every naira: sales, debts, stock.
- **Real shop habits** have to fit: customers who buy on credit, transfers that need a manager to confirm the money arrived, and pure water sachets that regular customers prepay for or take before paying.

This post is about the decisions that made that work. None of them are clever on their own. Together they turn a hard distributed-systems problem into a few rules a small app can follow.

## Decision 1: money is an integer

The first bug in any money app is floating point:

```js
0.1 + 0.2   // 0.30000000000000004
```

Add up a day's sales in floats and the total drifts by fractions of a kobo, so the report and the till disagree. RuggedIn stores every amount as **integer kobo** (₦1 = 100 kobo):

```ts
/** Money is stored as integer kobo (₦1 = 100 kobo) so totals never drift. */
export type Kobo = number;

parseNaira('12,500.50');   // 1250050
formatNaira(1250050);      // "₦12,500.50"
```

Conversion to naira happens only at the edges: when parsing what a cashier typed, and when formatting for the screen or a receipt. Everything in between (cart totals, profit, debt) is integer arithmetic, which is exact.

## Decision 2: the phone's database is the app's database

The app never waits for the network. Every action writes to **SQLite on the phone** first (`expo-sqlite`), and the screen reads from SQLite. Selling, looking up a customer's debt, running today's report: all of it works the same with or without internet.

That makes the app feel instant, but it raises the real question: how do several phones with their own databases end up agreeing?

## Decision 3: never store a balance

This is the most important decision in the app.

The naive design stores numbers that change: `customer.debt = 4500`, `sale.status = 'PAID'`. Now imagine two cashiers, both offline. One records a ₦2,000 payment from Ada; the other sells Ada another ₦1,000 on credit. Each phone updates `debt` and uploads it later. Whichever phone syncs **last** wins, and the other change is silently lost. That's a real money bug, caused only by bad timing.

RuggedIn never stores a balance. It stores **records that are only ever added**: sales, payments, water transactions, collections. Every balance is **calculated** from them:

```ts
/** Sale status is never stored by hand: it is worked out from the sale and its payments,
 *  so every phone that has the same records shows the same status. */
export function deriveStatus(total: Kobo, voided: boolean, payments: PaymentLike[]): SaleStatus {
  if (voided) return 'VOID';
  const paid = approvedTotal(payments);
  if (paid >= total) return 'PAID';
  if (payments.some(p => p.status === 'PENDING')) return 'PENDING_APPROVAL';
  if (paid > 0) return 'PART_PAID';
  return 'UNPAID';
}
```

Two phones can't overwrite each other's records, because each record is new and has its own id. Once both phones have the same records, they calculate the same debt and the same status, whatever order the records arrived in. The same idea covers the water wallet (which can go **negative** when a regular customer takes sachets before paying) and the SDC water quota.

It also gives you an audit trail for free. A rejected transfer claim isn't deleted: the payment record keeps its status and the reason, and the sale goes back to unpaid. Every sale's full payment history is always there.

## Decision 4: ids that offline phones can't collide on

If phones create records offline, they can't ask a server for the next id. Database ids are random UUIDs. The human-readable sale number, which a cashier might read out at the counter, is a date plus a random suffix:

```
RM-241127-7K3Q
```

The suffix alphabet leaves out `0`, `O`, `1` and `I`, so it's easy to read aloud and type without mistakes.

## Decision 5: an outbox, written in the same transaction

How does a sale get from the phone to Firestore? Every write to SQLite also adds an entry to an **outbox** table, **in the same transaction**. Either the sale and its outbox entry are both saved, or neither is. There's no window where a sale exists but will never be uploaded.

The sync engine uploads the outbox **in order**, and then downloads changes from Firestore using a saved `updatedAt` cursor for each collection. It runs on reconnect, shortly after every write, every 30 seconds while the app is open, and about every 15 minutes in the background (`expo-background-task`, which uses Android's WorkManager).

Errors are split into two kinds:

- **Network trouble:** stop, keep the order, and try again next time.
- **Permanent refusals** (the server's security rules said no, or the data is invalid): mark that entry as dead so it can't block everything behind it, and show it in the header as "N not synced" so someone can see it and retry.

The header always shows the truth: *Synced*, *Syncing*, *Offline · N pending*, or *N not synced*. A cashier should never have to guess whether the shop's data is safe.

## Decision 6: the one shared counter

Stock is the exception to "never store a balance". It **is** a shared counter: every phone sells from the same shelf of Peak Milk. So stock changes are modelled as **stock moves** (a sale, a void, an adjustment, a water collection), each with its own id and a `delta`.

On upload, a Firestore transaction writes the move and increments the product, **only if that move isn't already there**:

```ts
await runTransaction(fs, async (tx) => {
  const moveRef = doc(fs, 'stock_moves', r.doc_id);
  if ((await tx.get(moveRef)).exists()) return;   // already applied before a lost acknowledgement
  tx.set(moveRef, { ...payload, updatedAt: serverTimestamp() });
  tx.set(doc(fs, 'products', payload.productId),
         { stock: increment(payload.delta), updatedAt: serverTimestamp() }, { merge: true });
});
```

That check matters on a bad network. The phone sends a sale, the server applies it, and the reply is lost on the way back. The phone retries. Without the check, the sale would reduce stock **twice**. With it, the retry finds the move already there and does nothing. The upload is **idempotent**: running it twice has the same effect as running it once.

On each phone, displayed stock is **the server's last known figure plus this phone's moves that haven't uploaded yet**. A cashier sees their own sales reduce stock immediately, and other phones' sales appear after the next sync.

## Decision 7: rules in two places

The app has three roles: the owner, managers and cashiers. A cashier can't adjust stock or approve their own transfer claim. These permissions are checked in the app (`src/domain/permissions.ts`) so the buttons simply aren't there, **and** in Firestore security rules, so a modified app or a direct API call can't get around them. As I wrote in [Nothing in your mobile app is secret](../nothing-in-your-app-is-secret/), the app is the convenience and the server is the enforcement.

The app's own checks matter offline, when the server can't say no. The rules make sure that whatever the phone uploads later still has to pass the server's checks.

## The honest limits

Offline-first doesn't make every conflict go away, and I'd rather list the limits than hide them:

- **Two offline phones can each give an SDC customer their full daily water quota.** Neither phone knows about the other until they sync. The reports show the overrun once both phones sync. For sachets of water, detecting it later is the right trade-off. For a bank transfer, it wouldn't be.
- **Stock can go briefly negative** when two phones sell the last item offline. It's corrected on sync, which is also what happens in a real shop with two tills.
- **Held carts stay on the phone that held them.** They're never synced, by design.
- **Push notifications are best-effort.** When a cashier marks "Payment made", a Cloud Function notifies managers, but the same alert also appears on the manager's phone after it syncs. A dropped notification costs a few minutes, never a missed payment.

## Small things that matter in a real shop

- **Dark mode and large touch targets,** because tills are used all day by busy hands.
- **Receipts on WhatsApp,** as text or as an image, because that's how customers actually keep them.
- **A customer must be selected before checkout,** so every credit sale belongs to a named person.
- **Phone-number login without SMS:** `0803 123 4567` maps to a private login address, so staff sign in with what they know and the shop doesn't pay for SMS.
- **CSV import with line-numbered errors,** so a manager can fix row 37 of the product list instead of guessing.
- **Local mode:** with no Firebase settings, the app runs on one phone with PIN sign-in, so the shop can start the same day and switch to cloud sync later.

## The takeaway

Most of RuggedIn's reliability comes from a few plain rules:

1. **Store money as integer kobo.**
2. **Write locally first, and queue the upload in the same transaction.**
3. **Don't store balances. Store records that are only added, and calculate the balance from them.**
4. **For the one counter you can't avoid, make every change a uniquely identified move, and apply it idempotently.**
5. **Enforce rules on the server, and be honest about the conflicts you've chosen to detect instead of prevent.**

None of this needs a special sync framework. It needs a clear decision about which data is a **fact** (a sale happened) and which is a **conclusion** (Ada owes ₦3,500). Sync the facts, calculate the conclusions, and the phones will agree.
