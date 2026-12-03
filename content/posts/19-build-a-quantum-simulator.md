---
title: "Build a quantum computer simulator in 60 lines of Python, then run Grover's search on it"
description: "Qubits as arrays, gates as matrices, measurement as a weighted coin flip: write the whole thing yourself and watch interference find a needle in a haystack."
date: 2026-12-06
tags: [quantum, computing, python]
---

# Build a quantum computer simulator in 60 lines of Python, then run Grover's search on it

*Qubits as arrays, gates as matrices, measurement as a weighted coin flip: write the whole thing yourself and watch interference find a needle in a haystack.*

---

In an [earlier post](../quantum-mechanics-for-programmers/) I said quantum computing, at the level programmers need, is mostly linear algebra with one strange rule. The fastest way to believe that is to build it. In this post we'll write a small simulator with NumPy, make an entangled pair, and then run **Grover's algorithm**, which finds a marked item faster than any classical search could.

You only need Python and NumPy (`pip install numpy`).

## Step 1: the state is just an array

*n* qubits are described by **2ⁿ amplitudes**, one for every possible bit string. Three qubits means 8 amplitudes, for `000` through `111`. Every qubit starts at 0, so all the weight sits on `000`:

```python
import numpy as np

def zero_state(n):
    s = np.zeros(2 ** n)
    s[0] = 1          # 100% amplitude on |00...0⟩
    return s
```

That's the whole "quantum memory". It's also why simulating gets hard fast: 30 qubits need about a billion amplitudes, and 50 need petabytes.

## Step 2: gates are matrices

A one-qubit gate is a 2×2 matrix. Here are the two we need:

```python
H = np.array([[1, 1], [1, -1]]) / np.sqrt(2)   # Hadamard: makes superpositions
X = np.array([[0, 1], [1, 0]])                 # NOT: flips 0 and 1
I = np.eye(2)                                  # identity: do nothing
```

To apply a gate to **one** qubit inside a bigger system, we build a large matrix that applies the gate to the target qubit and the identity to every other one. The tool for gluing matrices together like that is the **Kronecker product** (`np.kron`):

```python
def apply(state, gate, target, n):
    full = np.array([[1.0]])
    for q in range(n):
        full = np.kron(full, gate if q == target else I)
    return full @ state

def apply_all(state, gate, n):
    for q in range(n):
        state = apply(state, gate, q, n)
    return state
```

(Real simulators avoid building the huge matrix, but this version is easy to read, and it works fine for up to about 12 qubits.)

## Step 3: measurement is a weighted coin flip

The Born rule: each outcome's probability is its amplitude **squared**. We can't see amplitudes on real hardware, only samples, so let's sample:

```python
def measure(state, shots=1000):
    probs = np.abs(state) ** 2
    n = int(np.log2(len(state)))
    outcomes = np.random.choice(len(state), size=shots, p=probs)
    counts = {}
    for o in outcomes:
        key = format(o, f'0{n}b')
        counts[key] = counts.get(key, 0) + 1
    return dict(sorted(counts.items(), key=lambda kv: -kv[1]))
```

Try it on three qubits with a Hadamard on each:

```python
s = apply_all(zero_state(3), H, 3)
print(np.round(s, 3))     # [0.354 0.354 0.354 0.354 0.354 0.354 0.354 0.354]
print(measure(s, 8000))   # each of the 8 outcomes ~1000 times
```

Every amplitude is 1/√8 ≈ 0.354, so each outcome has probability 0.354² = 1/8. This is a perfect 8-sided die, and it's the starting point of most quantum algorithms.

## Step 4: entanglement in six lines

The **CNOT** gate flips the target qubit only when the control qubit is 1. Rather than build its matrix, we can swap amplitudes directly:

```python
def cnot(state, control, target, n):
    new = state.copy()
    for i in range(len(state)):
        if (i >> (n - 1 - control)) & 1:          # control bit is 1
            new[i] = state[i ^ (1 << (n - 1 - target))]
    return new

s = apply(zero_state(2), H, 0, 2)
s = cnot(s, 0, 1, 2)
print(np.round(s, 3))     # [0.707 0.    0.    0.707]
print(measure(s))         # {'11': 506, '00': 494}
```

That's the **Bell state**. You get `00` or `11` at random, never `01` or `10`: the two qubits always agree. In our array this is unremarkable, because it's just two non-zero entries. In the physical world those two qubits can be metres apart and still agree, which is what makes entanglement strange.

## Step 5: Grover's search

Here's the problem. There are N possible inputs, and exactly one of them is "marked": a function returns true only for it. Classically, with no other structure to use, you check inputs one by one: on average N/2 checks. Grover's algorithm needs about **(π/4)·√N** steps. For a million items, that's about 785 steps instead of about 500,000.

It uses two operations, repeated:

**1. The oracle** flips the sign of the marked item's amplitude. The probabilities don't change at all, since squaring hides the sign. That alone is useless, but it sets up interference.

```python
def oracle(state, marked):
    state = state.copy()
    state[marked] *= -1
    return state
```

**2. Diffusion** ("inversion about the mean") reflects every amplitude around the average. The marked amplitude, now negative, is far below the mean, so it gets flung far above it. Everything else shrinks slightly.

```python
def diffusion(state):
    return 2 * state.mean() - state
```

On a real quantum computer both of these are built from gates like H, X and multi-controlled NOTs. In the simulator we can write their effect directly, since the result is identical.

Put it together:

```python
def grover(n, marked):
    state = apply_all(zero_state(n), H, n)               # uniform superposition
    steps = int(np.floor(np.pi / 4 * np.sqrt(2 ** n)))
    for _ in range(steps):
        state = diffusion(oracle(state, marked))
    return state, steps

state, steps = grover(3, marked=0b101)
print(steps, abs(state[0b101]) ** 2)   # 2  0.9453
print(measure(state))                  # {'101': 923, '001': 17, ...}
```

After just **2 steps** out of 8 items, measuring gives the marked item `101` about **94.5%** of the time. With 10 qubits (1,024 items), 25 steps give **99.95%**.

## The weird part: doing more makes it worse

Watch the probability of the marked item, step by step, for 3 qubits:

| Grover steps | P(marked) |
|---|---|
| 1 | 0.781 |
| 2 | **0.945** |
| 3 | 0.330 |
| 4 | 0.012 |
| 5 | 0.548 |

Go past the optimum and the amplitude rotates **away** from the answer. A classical search never gets worse by searching longer. This is the clearest sign that Grover isn't "trying every answer at once": it's rotating a vector, and you have to stop at the right angle.

It also shows the limits honestly:

- **The speed-up is quadratic, not exponential.** √N is great, but it's not magic. This is why Grover only halves the effective strength of symmetric keys like AES (see [my post on quantum and encryption](../will-quantum-computers-break-encryption/)).
- **Someone must build the oracle.** It has to evaluate your condition as a reversible quantum circuit, and that can cost more than the search saves.
- **You still get one sample.** 94.5% isn't 100%. In practice you check the answer classically and rerun if needed.

## Where to go from here

- Add the **phase** gates S, T and Z and check that `H Z H` equals `X`.
- Replace `apply`'s giant matrix with an in-place update so you can simulate 20+ qubits.
- Implement **Deutsch–Jozsa**, which decides whether a function is constant or balanced with a single query.
- When you're ready, move to a real toolkit like **Qiskit** or **Cirq**, which can run your circuits on real quantum hardware in the cloud.

## The takeaway

A quantum computer's state is an array of 2ⁿ amplitudes. Gates multiply it by matrices, and measurement samples from the squared values. Grover's algorithm is two reflections repeated about √N times, and it works because a sign flip, which you can't see in the probabilities, becomes a large difference once interference amplifies it. Writing those 60 lines yourself teaches more than any number of "it's 0 and 1 at the same time" explanations.
