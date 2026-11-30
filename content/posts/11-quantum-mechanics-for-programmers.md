---
title: "Quantum mechanics for programmers: superposition, measurement and why a qubit isn't a fast bit"
description: "The handful of quantum ideas you need to understand quantum computing, explained with vectors and code instead of mysticism."
date: 2026-11-30
tags: [quantum, physics, computing]
---

# Quantum mechanics for programmers: superposition, measurement and why a qubit isn't a fast bit

*The handful of quantum ideas you need to understand quantum computing, explained with vectors and code instead of mysticism.*

---

Pop-science explanations say a qubit "is 0 and 1 at the same time" and a quantum computer "tries every answer at once". Both are misleading enough to cause confusion later. As programmers, we can do better: quantum mechanics, at the level quantum computing needs, is mostly **linear algebra with one strange rule**.

## A classical bit

A bit is 0 or 1. You can read it as often as you like, and reading doesn't change it. Its state is one of two values. Keep that in mind; every part of it changes.

## A qubit is a pair of amplitudes

A qubit's state is described by two numbers, called **amplitudes**, one for 0 and one for 1:

```
|ψ⟩ = α|0⟩ + β|1⟩
```

`|0⟩` and `|1⟩` are just notation (*ket* notation) for the two basis states. Think of it as a vector `[α, β]`.

Two things make amplitudes unlike probabilities:

1. **They can be negative** (and in general, complex numbers).
2. **What must add up to 1 is their squares:** `|α|² + |β|² = 1`.

A qubit in state `[1, 0]` is just 0. In `[0, 1]` it's just 1. In `[0.707, 0.707]` (that is, 1/√2 each) it's in an equal **superposition**.

## Measurement: the strange rule

You can't read α and β. When you measure a qubit, you get a plain classical bit:

- **0 with probability |α|²,**
- **1 with probability |β|²,**

and the qubit's state **becomes** the result. Measure `[0.707, 0.707]` and you get 0 or 1 with 50% chance each, and afterwards the qubit *is* that value. Measure again and you get the same answer.

This is the **Born rule**, and it's the closest thing to magic in the theory. It also explains why "it's 0 and 1 at the same time, so it computes both" is wrong: you only ever get **one** answer out, at random.

As code:

```python
import numpy as np

def measure(state):
    probs = np.abs(state) ** 2
    result = np.random.choice(len(state), p=probs)
    collapsed = np.zeros_like(state); collapsed[result] = 1
    return result, collapsed

plus = np.array([1, 1]) / np.sqrt(2)
print(measure(plus))   # (0, [1, 0]) or (1, [0, 1]), 50/50
```

## Gates are matrices

Operations on qubits (**gates**) are matrices that multiply the state vector. They must keep the squares summing to 1, which makes them *unitary* and therefore reversible.

The **Hadamard** gate creates and undoes equal superpositions:

```
H = 1/√2 · [[1,  1],
            [1, -1]]

H · [1, 0] = [0.707,  0.707]     (|0⟩ → equal superposition, "+")
H · [0, 1] = [0.707, -0.707]     (|1⟩ → equal superposition, "−")
```

Both outputs give 50/50 if you measure them. But they're **different states**: the sign differs. And signs matter, because of the next idea.

## Interference: where the power comes from

Apply H twice to |0⟩:

```
H · H · [1, 0]
= H · [0.707, 0.707]
= [ (0.707 + 0.707)/√2 , (0.707 − 0.707)/√2 ]
= [1, 0]
```

The amplitudes for 1 **cancelled**: a positive and a negative contribution added to zero. The amplitudes for 0 **reinforced**. That's **interference**, the same thing waves do in water or in noise-cancelling headphones.

Probabilities can't do this. Two 50% chances never cancel to 0%. Amplitudes can, because they have signs.

**This is the real idea behind quantum algorithms:** arrange the computation so that the amplitudes of wrong answers cancel out and the amplitudes of right answers reinforce, *before* you measure. Not "try everything at once", but "choreograph the interference so the right answer is likely when you look".

## Many qubits: the state grows exponentially

Two qubits have four basis states (00, 01, 10, 11), so the state is a vector of **4** amplitudes. Three qubits: 8. *n* qubits: **2ⁿ** amplitudes.

That's why classical computers struggle to simulate quantum systems. 50 qubits need about 10¹⁵ amplitudes, petabytes of memory. It's also why quantum computers are interesting: nature tracks all those amplitudes for free. But you still only get *n* classical bits out when you measure, so the art is in the interference, not in the size of the vector.

## Entanglement

Some multi-qubit states can't be split into "this qubit's state" and "that qubit's state". The famous one is the **Bell state**:

```
(|00⟩ + |11⟩) / √2
```

Measure either qubit: 50/50 for 0 or 1. But the two results **always agree**, even if the qubits are far apart. That's **entanglement**.

Two common misconceptions:

- **It doesn't let you send messages faster than light.** Each side alone sees random 0s and 1s. The correlation only shows up when you compare results, which needs a normal communication channel.
- **It isn't just "they were secretly decided in advance".** Experiments testing Bell's inequalities rule that explanation out; that work was recognised with the 2022 Nobel Prize in Physics.

## No-cloning: you can't copy a qubit

Quantum mechanics forbids making an independent copy of an unknown quantum state (the **no-cloning theorem**). For programmers, that kills a lot of habits: no `let backup = qubit`, no reading a value "just to log it" (measuring changes it), and no simple retries.

It's also a security feature: in **quantum key distribution**, an eavesdropper who intercepts and measures qubits inevitably disturbs them, which the two legitimate parties can detect.

## Decoherence: why this is hard to build

Any uncontrolled interaction with the environment (heat, vibration, stray fields) acts like a tiny measurement and destroys the delicate amplitudes. That's **decoherence**. Real qubits are kept near absolute zero or isolated in vacuum, and they still make errors. Quantum error correction combines many physical qubits into one reliable **logical qubit**, and doing that at scale is the main engineering challenge in the field right now.

## The takeaway

- A qubit is a vector of amplitudes, not a bit that's secretly both values.
- Measurement gives one random classical answer, with probability equal to the amplitude squared.
- Gates are reversible matrix operations.
- Amplitudes can cancel. Quantum algorithms work by making wrong answers cancel.
- Entanglement correlates results but can't send signals.

With those five ideas, you can read about quantum algorithms without getting lost, and spot the headlines that get it wrong.
