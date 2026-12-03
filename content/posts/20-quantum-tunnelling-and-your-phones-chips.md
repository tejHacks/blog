---
title: "Quantum tunnelling, uncertainty and the physics hiding inside your phone's chips"
description: "Your phone is already a quantum device. How tunnelling stores your photos in flash memory, why it leaks power from tiny transistors, and why 'chips stop shrinking' is a physics problem."
date: 2026-12-07
tags: [quantum, physics, computing, hardware]
---

# Quantum tunnelling, uncertainty and the physics hiding inside your phone's chips

*Your phone is already a quantum device. How tunnelling stores your photos in flash memory, why it leaks power from tiny transistors, and why 'chips stop shrinking' is a physics problem.*

---

Quantum computing gets the headlines, but you don't need a fridge colder than space to use quantum mechanics. You're already relying on it right now: every photo in your gallery is held in place by a quantum effect, and the biggest problem in making chips smaller is another one. This post explains the two ideas behind both, **uncertainty** and **tunnelling**, with one formula and a few lines of Python.

## Particles that are also waves

Classical physics treats an electron like a tiny ball. It has a position and a speed, and if it hits a wall it bounces.

Quantum mechanics says an electron is described by a **wavefunction**: a spread-out wave whose squared size at each point gives the probability of finding the electron there. (That's the same "amplitude squared" rule from [the qubit post](../quantum-mechanics-for-programmers/), applied to position instead of 0 and 1.)

The electron doesn't have a hidden exact position that we just don't know. Before it's measured, the spread **is** the state.

## The uncertainty principle

Waves come with an unavoidable trade-off. A wave squeezed into a tiny region has to be built from many different wavelengths, and in quantum mechanics wavelength is momentum. So the more precisely a particle's position is pinned down, the more spread out its momentum must be, and the reverse:

```
Δx · Δp ≥ ħ / 2
```

Δx is the spread in position, Δp the spread in momentum, and ħ (h-bar, the reduced Planck constant) is about 1.05 × 10⁻³⁴ J·s.

Two points that are often misunderstood:

- **It isn't about clumsy measurement.** It's not that our instruments bump the electron. The wave simply can't be narrow in both position and momentum at once. It's a property of waves, like how a very short sound can't have a single clear pitch.
- **ħ is tiny,** so for a cricket ball the effect is far too small to notice. For an electron in a structure a few nanometres wide, it dominates.

## Tunnelling: walking through walls

Now put an electron in front of a **barrier**: a thin region where it would need more energy than it has to get through. Think of an insulating layer between two conductors.

Classically, the answer is simple: not enough energy, it bounces back. Every time.

Quantum mechanically, the wavefunction doesn't stop dead at the wall. Inside the barrier it **decays exponentially**, and if the barrier is thin enough, a small part of the wave is still non-zero on the other side. That means there's a real probability of finding the electron **beyond** the barrier, without ever having had the energy to go over it. That's **quantum tunnelling**.

A good rough estimate for the probability is:

```
T ≈ e^(−2κd),   where κ = √(2m(V − E)) / ħ
```

- *d* is the barrier's thickness.
- *V − E* is how much energy the electron is short of.
- *m* is the particle's mass.

The thickness *d* sits inside an exponential. That one fact explains everything below.

## Let's put numbers on it

An electron, a barrier it's 1 electronvolt short of climbing, and a few thicknesses:

```python
import math

hbar = 1.0546e-34      # J·s
m_e  = 9.109e-31       # electron mass, kg
eV   = 1.602e-19       # joules

kappa = math.sqrt(2 * m_e * 1 * eV) / hbar      # ≈ 5.1 per nanometre
for d_nm in [0.5, 1, 1.5, 2, 3, 5]:
    print(d_nm, f"{math.exp(-2 * kappa * d_nm * 1e-9):.1e}")
```

| Barrier thickness | Tunnelling probability |
|---|---|
| 0.5 nm | 6 × 10⁻³ |
| 1 nm | 4 × 10⁻⁵ |
| 2 nm | 1 × 10⁻⁹ |
| 3 nm | 4 × 10⁻¹⁴ |
| 5 nm | 6 × 10⁻²³ |

Going from 5 nm to 1 nm doesn't make tunnelling 5 times more likely. It makes it about **10¹⁸ times** more likely. At 5 nm a barrier is effectively a perfect wall. At 1 nm, with trillions of electrons hitting it every second, a steady current leaks through.

(This is a simplified model: real devices have barrier shapes, electric fields and an "effective mass" for electrons in a crystal. The exponential behaviour is the part that matters.)

## Where tunnelling helps you: flash memory

The storage in your phone is **NAND flash**. Each cell is a transistor with an extra layer that can trap electric charge, surrounded by thin insulating oxide. Trapped charge changes how the transistor switches on, and that's how the cell stores bits (several bits per cell in modern phones, by storing several distinct charge levels).

How do you get charge **into** a layer that's completely wrapped in insulator? You **tunnel** it in. A high voltage across the oxide makes the barrier effectively thinner (this is called Fowler–Nordheim tunnelling), electrons tunnel through, and they become trapped. Erasing pulls them back out the same way.

And once the voltage is gone, the barrier is thick enough at normal energies that the charge stays put for years without power. Every photo, chat history and app on your phone is held by an insulating wall that electrons can only cross when the voltage is high.

It also explains why flash **wears out**: each program and erase cycle forces electrons through the oxide and slowly damages it. That's why SSDs and phones spread writes across cells (*wear levelling*) and why the storage has a rated number of write cycles.

## Where tunnelling hurts you: leaking transistors

A transistor is a switch. A voltage on its **gate** controls whether current flows underneath, and a thin insulator stops current from flowing out of the gate itself.

For decades, chips got faster and more efficient mainly by **shrinking** transistors, and that insulator shrank with them. In the mid-2000s, the silicon dioxide gate insulator was only about 1.2 nm thick, a handful of atoms. Look at the table again: at that thickness, tunnelling isn't rare. Current started leaking straight through the "insulator", wasting power and heat even when the transistor was meant to be off.

The industry's fix was materials engineering. In 2007, Intel moved to **high-k dielectrics** (hafnium-based insulators): they control the transistor just as well while being physically **thicker**, and since thickness is in the exponent, a slightly thicker barrier cuts tunnelling leakage enormously. Since then, transistor shapes have also changed (FinFETs, then gate-all-around designs) so the gate wraps around the channel and controls it better.

Two related facts worth knowing:

- **"3 nm" chips don't have 3 nm transistors.** Process names stopped matching any physical size years ago. They're marketing labels for a generation.
- **Battery life is partly a quantum problem.** Leakage current flows whenever a chip is powered on, even when it's idle. A big part of mobile chip design is fighting it, by switching off whole blocks of the chip that aren't being used.

## Other places you'll meet tunnelling

- **Scanning tunnelling microscopes** measure the tunnelling current between a sharp tip and a surface. Because the current changes exponentially with distance, they can image individual atoms.
- **The Sun** fuses hydrogen partly because protons tunnel through the electric repulsion between them, which they wouldn't have enough energy to overcome classically.
- **Superconducting qubits**, used by several quantum computers, are built around Josephson junctions: thin barriers that pairs of electrons tunnel through.

## The takeaway

- A particle is described by a wave, and waves can't be sharp in both position and momentum: that's the uncertainty principle.
- A wave decays inside a barrier but doesn't vanish, so particles can tunnel through walls they couldn't climb over.
- Tunnelling probability falls **exponentially** with thickness, so a few atoms' difference changes "never" into "constantly".
- Flash memory uses tunnelling on purpose to store data. Shrinking transistors fight it as leakage.

So when someone asks when quantum mechanics will affect everyday technology, the honest answer is that it already does. It's in your pocket, keeping your photos where you left them.
