---
title: "Will quantum computers break encryption? Shor, Grover and the move to post-quantum crypto"
description: "What's actually at risk, what isn't, why 'harvest now, decrypt later' matters today, and what developers should do."
date: 2026-11-30
tags: [quantum, security, cryptography, networking]
---

# Will quantum computers break encryption? Shor, Grover and the move to post-quantum crypto

*What's actually at risk, what isn't, why "harvest now, decrypt later" matters today, and what developers should do.*

---

Every few months a headline says quantum computers will "break all encryption". The real picture is more specific, and more useful: **some** of the cryptography the internet depends on is vulnerable, **some** is fine, and the replacement is already rolling out, quite possibly in the browser you're reading this in.

## Two kinds of cryptography

To see what's at risk, separate the two families every HTTPS connection uses:

| | **Public-key (asymmetric)** | **Symmetric** |
|---|---|---|
| Examples | RSA, elliptic curves (ECDH, ECDSA, Ed25519) | AES, ChaCha20; hashes like SHA-256 |
| Used for | Agreeing on keys, digital signatures, certificates | Encrypting the actual data |
| Security rests on | Factoring or discrete logarithms being hard | Brute force being infeasible |

When your app opens a TLS connection, public-key crypto is used for the handshake: to prove the server's identity and agree on a shared secret. That secret then becomes an AES or ChaCha20 key that encrypts the data.

## Shor's algorithm: bad news for public-key crypto

In 1994, Peter Shor showed that a quantum computer could **factor large numbers and compute discrete logarithms efficiently**. RSA depends on factoring being hard, and elliptic-curve cryptography depends on discrete logarithms being hard. A large enough quantum computer running Shor's algorithm breaks both.

Shor's algorithm doesn't "try every factor at once". It turns factoring into finding the **period** of a repeating function, and uses the quantum Fourier transform to make the amplitudes of the right period interfere constructively. It's a beautiful example of interference doing the work.

**How large is "large enough"?** Breaking RSA-2048 needs thousands of *error-corrected logical* qubits, which means far more physical qubits. Estimates have dropped sharply over the years; a 2025 estimate by Craig Gidney put it at under a million noisy physical qubits running for about a week. Today's machines aren't close to that in scale and error rates. But the trend matters, because of the next point.

## "Harvest now, decrypt later"

An attacker doesn't need a quantum computer today to cause damage later. They can **record encrypted traffic now** and store it, then decrypt it when a capable machine exists.

If your data still needs to be secret in 10–15 years (health records, government communications, trade secrets, identity documents), it's arguably already exposed to this threat. That's why the migration started years before anyone can break RSA.

Signatures are different: a forged signature only matters at the moment someone verifies it. So **key exchange** is the urgent migration; certificates and signatures can follow a little later.

## Grover's algorithm: mild news for symmetric crypto

Grover's algorithm speeds up unstructured search: finding a key among N possibilities in about √N steps instead of N. For a symmetric key, that roughly **halves the security in bits**:

- AES-128 → about 64-bit security against a quantum attacker, in theory.
- AES-256 → about 128-bit security, which is still far out of reach.

In practice Grover's speed-up is much weaker than it sounds, because it can't be split efficiently across many machines and each step is slow on real hardware. But the standard advice is simple: **use 256-bit symmetric keys** where you can. AES-256 and SHA-256/SHA-384 are considered safe.

## The replacement: post-quantum cryptography

**Post-quantum cryptography (PQC)** means new public-key algorithms that run on normal computers but rest on maths problems with no known efficient quantum attack, mostly problems about **lattices** and **hash functions**.

In August 2024, after an eight-year public competition, NIST published the first standards:

| Standard | Algorithm | Replaces | Based on |
|---|---|---|---|
| **FIPS 203** | ML-KEM (from CRYSTALS-Kyber) | ECDH / RSA key exchange | Lattices |
| **FIPS 204** | ML-DSA (from CRYSTALS-Dilithium) | ECDSA / RSA signatures | Lattices |
| **FIPS 205** | SLH-DSA (from SPHINCS+) | Signatures (conservative backup) | Hash functions |

The trade-off is size. ML-KEM public keys and ciphertexts are around a kilobyte, compared with 32 bytes for X25519. That's fine for most connections but noticeable in constrained networks and some older middleboxes.

## It's already deployed: hybrid key exchange

Nobody wants to bet everything on brand-new maths, so the first deployments are **hybrid**: the TLS handshake does a classical X25519 exchange *and* an ML-KEM exchange, and combines both secrets. An attacker would need to break both.

This hybrid (`X25519MLKEM768`) is already enabled by default in current versions of Chrome, Firefox and Safari, and on large CDNs like Cloudflare. OpenSSH has also made a hybrid post-quantum key exchange its default. A large share of HTTPS traffic today is already protected against "harvest now, decrypt later", without most developers noticing.

You can check from a browser: in Chrome DevTools, the Security panel shows the key exchange used for a connection.

## What should an app developer do?

Most of the work happens in libraries, operating systems and CDNs. Your job is mostly to **not get in the way**:

1. **Keep TLS libraries, OS versions and runtimes current.** Post-quantum support arrives through updates: OpenSSL, BoringSSL, the platform networking stacks on iOS and Android.
2. **Don't hard-code cipher suites or key-exchange groups.** Pinning a specific list today blocks tomorrow's upgrade.
3. **Be careful with certificate pinning.** If you pin keys, have a plan for rotating them, including to new algorithm types eventually.
4. **Use AES-256 or ChaCha20 for data at rest,** and SHA-256 or stronger for hashing.
5. **Inventory where you use public-key crypto yourself:** JWT signing (RS256/ES256), webhook signatures, encrypted backups, custom protocols. That inventory is the start of "crypto agility": being able to swap algorithms without rewriting the system.
6. **Think about data lifetime.** If something you store or send must stay secret for 15+ years, prioritise post-quantum protection for it.

## The takeaway

Quantum computers threaten **public-key** cryptography (RSA and elliptic curves) through Shor's algorithm. They only dent **symmetric** cryptography, which 256-bit keys handle. The fix, post-quantum algorithms like ML-KEM, is standardised and already protecting much of the web through hybrid key exchange. The danger isn't a sudden "Q-day" so much as data recorded today. Keep your stack up to date and your crypto swappable.
