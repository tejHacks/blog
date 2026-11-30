---
title: "Storing passwords the right way: hashing, salting, bcrypt and Argon2"
description: "Why encryption is the wrong tool, why SHA-256 is too fast, and what your backend should actually do with a password."
date: 2026-11-30
tags: [security, backend, fundamentals]
---

# Storing passwords the right way: hashing, salting, bcrypt and Argon2

*Why encryption is the wrong tool, why SHA-256 is too fast, and what your backend should actually do with a password.*

---

Every app with accounts makes one decision that matters more than almost any other: what to store when a user sets a password. Get it wrong and a single database leak exposes not just your users' accounts on your app, but every other site where they reused that password.

Assume your database **will** leak one day, through a backup, a SQL injection or a misconfigured server. The goal is that the leak is useless.

## Mistake 1: storing it as plain text

Obviously wrong, still common. Anyone with read access to the table, including your own staff and your logs, sees every password.

## Mistake 2: encrypting it

Encryption is *reversible* by design. If the app can decrypt the password, so can anyone who steals the key, and the key is usually on the same server as the database. You never need the original password back; you only need to check whether a new attempt matches. That's a job for a **hash**.

## Hashing: one-way on purpose

A hash function turns any input into a fixed-size output, and you can't run it backwards:

```
hash("marketday2026") → 5f1c9e...   (always the same output for the same input)
```

At sign-in, you hash what the user typed and compare it to the stored hash. You never store or see the password itself.

## Mistake 3: hashing without a salt

If two users both pick `password123`, plain hashing gives them identical hashes. Worse, attackers keep giant precomputed tables (*rainbow tables*) of hashes for common passwords. Look up the hash, get the password.

A **salt** is a random value generated per user and mixed in before hashing:

```
hash(salt_A + "password123") → 91ab...
hash(salt_B + "password123") → 3c7e...
```

The salt isn't secret; it's stored next to the hash. Its job is to make every hash unique, so precomputed tables are worthless and each password has to be attacked separately.

## Mistake 4: using a fast hash

SHA-256 is a great hash for checking files. It's a terrible hash for passwords, because it's **fast**. A modern GPU can compute billions of SHA-256 hashes per second. An 8-character password made of lowercase letters and digits has about 2.8 trillion possibilities, so a GPU can try them all in well under an hour.

Password hashing needs functions that are **deliberately slow and tunable**:

| Algorithm | Why it's used |
|---|---|
| **Argon2id** | Modern default. Uses lots of memory, which makes GPU and custom-hardware attacks expensive. Won the Password Hashing Competition. |
| **bcrypt** | Battle-tested since 1999. Has a cost factor; each +1 doubles the work. Only uses the first 72 bytes of input. |
| **scrypt** | Memory-hard like Argon2; fine if your platform has it. |
| **PBKDF2** | Use only where compliance requires it (FIPS), with a very high iteration count (OWASP suggests 600,000 for SHA-256). |

OWASP's current recommendation is Argon2id with at least 19 MiB of memory, 2 iterations and 1 degree of parallelism, or bcrypt with a cost of at least 10 if Argon2 isn't available. Tune it so one hash takes a few hundred milliseconds on your server. Users won't notice; an attacker trying billions of guesses will.

## What a stored hash looks like

Modern libraries pack everything into one string, so you don't manage salts yourself:

```
$2y$12$Q9v0J0r1G0r9jP0...  ← bcrypt
 │   │  └ salt + hash
 │   └ cost factor (2^12 rounds)
 └ algorithm id

$argon2id$v=19$m=65536,t=4,p=1$c29tZXNhbHQ$RdescudvJCsgt3ub+b+dWRWJTmaaJObG
```

Because the parameters are stored with the hash, you can raise the cost later. When a user signs in successfully, check whether their hash uses old parameters and re-hash with the new ones.

## In practice, it's one line

Every serious framework already does this. Don't write your own.

```php
// Laravel (bcrypt by default; Argon2id available in config/hashing.php)
$user->password = Hash::make($request->password);
Hash::check($request->password, $user->password); // true / false
```

```js
// Node.js
import argon2 from 'argon2';
const hash = await argon2.hash(password);          // argon2id by default
const ok = await argon2.verify(hash, attempt);
```

## The rest of the checklist

Hashing is the foundation, not the whole house:

- **Rate-limit sign-in.** My Laravel APIs allow 10 attempts per minute per client. A slow hash plus a rate limit makes online guessing hopeless.
- **Use a generic error.** "Email or password is incorrect", never "no account with that email", which tells attackers which emails exist.
- **Allow long passwords and paste.** Length beats complexity rules. Password managers need paste to work.
- **Check new passwords against breach lists** (the Have I Been Pwned range API lets you do it without sending the password).
- **Hash tokens too.** API tokens are passwords for machines. Laravel Sanctum stores only a SHA-256 hash of each token. A fast hash is fine there because tokens are long random strings, not guessable human choices.
- **Never log request bodies** on auth routes.
- **On mobile, store the session token, not the password**, and put it in the Keychain/Keystore (`expo-secure-store`, `flutter_secure_storage`).

## The takeaway

Hash, don't encrypt. Salt every hash. Use a slow, memory-hard algorithm (Argon2id or bcrypt) through your framework's built-in helper. Then your worst day, a leaked database, becomes an inconvenience instead of a catastrophe.
