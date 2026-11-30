---
title: "How a computer actually runs your code: from source file to transistors"
description: "Compilers, interpreters, JITs, machine code, the CPU's fetch–decode–execute loop and the memory hierarchy, in one walk-through."
date: 2026-11-30
tags: [computing, fundamentals, performance]
---

# How a computer actually runs your code: from source file to transistors

*Compilers, interpreters, JITs, machine code, the CPU's fetch–decode–execute loop and the memory hierarchy, in one walk-through.*

---

You write `const total = price * quantity;` and press run. Somewhere, electricity moves through billions of transistors and a number appears. Most developers never look at the layers in between. You don't need to work in them, but knowing they exist explains a lot: why some code is fast, why "compiled" apps can still be reverse-engineered, and why your phone gets hot.

## Layer 1: source code is just text

Your `.ts`, `.dart` or `.swift` file is text. The CPU can't run text. Something must turn it into the only language a processor understands: **machine code**, a sequence of numbered instructions like "load this value", "multiply these two registers", "jump if zero".

There are three broad ways to get there.

## Layer 2: compile, interpret, or both

**Ahead-of-time (AOT) compilation.** A compiler translates the whole program into machine code before it runs. C, C++, Rust, Go and Swift work this way, and so does Flutter in release mode (Dart is compiled to native ARM code in `libapp.so`).

- Fast startup and predictable speed.
- The output is specific to one CPU architecture (arm64, x86-64).

**Interpretation.** An interpreter reads the program and performs each operation itself, step by step. Simple and portable, but slower, because there's work between you and the CPU on every operation.

**Bytecode + virtual machine.** A middle path: compile to a compact, portable **bytecode**, then run that on a virtual machine. Java and Kotlin compile to JVM bytecode (then Android converts it to DEX). Python compiles to `.pyc` bytecode. **Hermes**, React Native's engine, compiles your JavaScript to Hermes bytecode *at build time*, which is why RN apps start faster than when they parsed raw JS on the phone.

**Just-in-time (JIT) compilation.** Engines like V8 (Chrome, Node.js) start by interpreting, watch which functions run often ("hot" code), and compile those to optimised machine code while the program runs. If an assumption breaks (a function that always got numbers suddenly gets a string), the engine throws away the optimised code and falls back: a **deoptimisation**. That's one reason consistent types make JavaScript faster.

Android's ART runtime mixes all three: it interprets, JIT-compiles hot code, and compiles frequently used code ahead of time in the background using profiles.

## Layer 3: machine code and the instruction set

Every CPU family has an **instruction set architecture (ISA)**: its vocabulary of instructions. Phones and Apple Silicon Macs use **ARM64**; most PCs and servers use **x86-64**. That's why you build separate binaries (`arm64-v8a`, `x86_64`) and why an iOS Simulator build and an iPhone build differ.

Our multiplication might become something like this ARM64 assembly:

```asm
ldr  x0, [x29, #16]   ; load price from memory into register x0
ldr  x1, [x29, #24]   ; load quantity into x1
mul  x2, x0, x1       ; x2 = x0 * x1
str  x2, [x29, #32]   ; store the result to memory
```

Assembly is just a readable spelling of machine code: each line maps to one 32-bit instruction number in ARM64.

## Layer 4: the CPU's loop

A CPU core repeats one cycle, billions of times a second:

1. **Fetch** the next instruction from memory (the *program counter* holds its address).
2. **Decode** it: which operation, which registers.
3. **Execute** it in the right unit: arithmetic, memory access, a branch.
4. **Write back** the result and move the program counter on.

Modern cores cheat heavily to go faster:

- **Pipelining:** while one instruction executes, the next is being decoded and the one after is being fetched, like an assembly line.
- **Superscalar, out-of-order execution:** several instructions run at once, in whatever order their inputs become ready.
- **Branch prediction:** at an `if`, the CPU *guesses* which way it'll go and starts running that path. A correct guess is free; a wrong one throws away the work. (Those speculative tricks are also what the Spectre and Meltdown security flaws exploited.)
- **Multiple cores:** separate CPUs on one chip. Phones mix fast "performance" cores with efficient ones and move work between them.

## Layer 5: memory is the real bottleneck

A CPU can do arithmetic far faster than it can fetch data from RAM. So memory is arranged as a hierarchy, each level bigger and slower:

| Level | Typical size | Rough access time |
|---|---|---|
| Registers | A few hundred bytes | Instant (within a cycle) |
| L1 cache | Tens of KB per core | ~1 ns |
| L2 cache | ~1 MB or more | ~3–5 ns |
| L3 / system cache | Several MB | ~10–20 ns |
| RAM | Gigabytes | ~50–100 ns |
| SSD / flash storage | Hundreds of GB | ~50–100 µs |
| Network request | — | ~10–300 ms |

To feel those gaps, scale them up: if an L1 cache hit took **1 second**, a RAM access would take about a **minute and a half**, reading from flash would take about **a day**, and a network request on mobile data could take **years**.

That's why:

- **Arrays are fast and linked lists are slow** for scanning: arrays sit next to each other in memory, so one cache fetch brings in the next items too.
- **Avoiding a network call beats every micro-optimisation.** Caching an API response saves millions of times more than tuning a loop.
- **Offline-first apps feel instant:** reading local storage is orders of magnitude faster than any round trip.

## Layer 6: transistors and logic

At the bottom, a CPU is built from **transistors** acting as electrically controlled switches. Combine a few into **logic gates** (AND, OR, NOT). Combine gates into **adders** and **multiplexers**. Combine those into an **arithmetic logic unit**, registers and control circuits. A modern phone chip has tens of billions of transistors.

The **clock** is a signal ticking billions of times per second (3 GHz = 3 billion ticks per second). Every tick moves data a step through the circuits. Every switch costs a tiny amount of energy, which becomes heat. Do more work, flip more transistors, make more heat. That's why a phone throttles under heavy load, and why efficient code literally saves battery.

## Where the OS fits

Between your program and the hardware sits the **operating system**. It:

- gives each app its own **virtual memory**, so apps can't read each other's data;
- **schedules** threads onto cores, switching between them many times a second;
- controls hardware access through **system calls** (open a file, send a packet), checking permissions first. That's what your Android permissions are enforced against.

## Why this matters for an app developer

- **"Compiled" doesn't mean "secret".** Machine code and bytecode can be disassembled; strings survive intact. That's why secrets belong on servers.
- **Consistent types and simple data layouts make JIT and caches happy.**
- **The network is the slowest thing in your stack.** Design around it.
- **Heavy work on the UI thread blocks the loop** that keeps your app responsive.

## The takeaway

Your code is translated (compiled, interpreted or JIT-compiled) into machine code for a specific instruction set. The CPU fetches, decodes and executes it in a heavily optimised loop, starved mostly by memory, all built from switches flipping billions of times a second. Every layer is understandable, and knowing they exist makes you a sharper engineer at the layer you work in.
