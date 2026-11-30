---
title: "Running machine learning on the phone: on-device inference for mobile developers"
description: "Why you'd run a model on the device, how ONNX Runtime and TensorFlow Lite fit in, what quantization does, and the honesty rules I follow for health apps."
date: 2026-12-05
tags: [ai, mobile, react-native, security]
---

# Running machine learning on the phone: on-device inference for mobile developers

*Why you'd run a model on the device, how ONNX Runtime and TensorFlow Lite fit in, what quantization does, and the honesty rules I follow for health apps.*

---

When people think "AI in an app", they think of calling an API. But for many features, the model can run **on the phone itself**. I'm building CribDoc, an app that screens newborns' eye photos for signs of jaundice, and running the model on the device was a deliberate choice. Here's what I learned about how on-device inference works and when it's the right call.

## Why run a model on the device?

| On-device | In the cloud |
|---|---|
| Works **offline**: clinics and rural areas | Needs a connection |
| **Private**: the photo never leaves the phone | Data is sent to a server |
| **No per-request cost** | You pay per call |
| Fast for small models: no network round trip | Network latency on every call |
| Limited by the phone's memory, battery and chip | Can run huge models |
| Model can be extracted from the app | Model stays on your server |

For a health app used by community health workers, often with weak or no internet, and handling a baby's photos, on-device wins on three of the things that matter most: offline, privacy and cost.

For a chatbot that needs a very large language model, the cloud wins. Many real apps mix both: a small on-device model for instant or private work, and a server for the heavy cases.

## The pipeline: train big, ship small

Models are usually trained in Python with PyTorch or TensorFlow, then **converted** to a format a mobile runtime can execute:

```
PyTorch / TensorFlow model
        │  export
        ▼
  ONNX  or  TFLite (LiteRT)  file
        │  optimize: quantize, prune
        ▼
  bundled in the app (or downloaded once)
        │
        ▼
  mobile runtime runs it on CPU / GPU / NPU
```

The main runtimes:

- **ONNX Runtime Mobile:** runs `.onnx` models exported from most frameworks. It has a React Native package (`onnxruntime-react-native`), which is what CribDoc uses.
- **TensorFlow Lite**, now called **LiteRT:** Google's runtime, with a long track record on Android.
- **Core ML:** Apple's format, fastest on iPhones because it uses the Neural Engine directly.
- **Platform models:** ML Kit, Apple's Vision framework and the on-device AI features in recent OS versions handle common tasks (text recognition, barcodes, face detection) with no model of your own.

Note that these runtimes need native code, so they **don't work in Expo Go**. You need a development build. In CribDoc, I detect that and show a clear "this build can't run screening" message instead of crashing.

## Quantization: making models fit

A trained model stores millions of **weights**, usually as 32-bit floating-point numbers. **Quantization** stores them in fewer bits, typically 8-bit integers:

- **About 4× smaller** files (32 bits → 8 bits per weight).
- **Faster,** because phone chips process 8-bit integer maths efficiently, and less data moves through memory.
- **Slightly less accurate,** usually a small drop, sometimes a large one for sensitive models.

That last point is the catch. **Always re-evaluate a model after quantizing it,** on the same test set, before shipping. For a health screening model, a small accuracy drop can mean real missed cases.

Other size tricks: choosing a mobile-friendly architecture from the start (MobileNet, EfficientNet-Lite), pruning unimportant weights, and distillation (training a small model to imitate a large one).

## Preprocessing must match exactly

The most common on-device bug isn't the model, it's the input. A model expects images in a precise format: a specific size, channel order (RGB vs BGR), value range (0–1 or −1 to 1), and normalisation. If the app prepares images even slightly differently from training, the model gives confidently wrong answers and nothing crashes.

My rules:

- **Write the input contract down** in a model card file next to the model: input shape, normalisation, output meaning, version.
- **Implement preprocessing in one place** in the app and **unit-test it** against values produced by the Python training code.
- **Resize with letterboxing** (padding) if the model was trained that way, rather than stretching.

## Performance on real phones

- **Load the model once** and reuse the session; creating it is the slow part.
- **Run inference off the UI thread.** Native runtimes do this, but keep your JS-side preprocessing light, or move it to native code.
- **Use hardware acceleration** where it's available (NNAPI or GPU delegates on Android, Core ML on iOS), and measure, because it's not always faster for small models.
- **Watch app size.** The ONNX runtime alone added about 36 MB to my APK. Consider downloading the model on first use instead of bundling it, or using App Bundles so each device only downloads what it needs.

## Security: the model is public

Anything in an APK can be extracted, and that includes your model file. If someone decompiles the app, they get your weights.

- **Don't put anything secret in the model.** If the model itself is your business, a server API protects it better.
- **Don't trust results the client reports** if they matter on a server (for example, a "verified" flag). The client could be modified.
- **Training data can leak** through models in some cases. Never train on data you couldn't justify being exposed, especially health data.

## Honesty rules for health and safety features

This is the part I feel strongest about. In CribDoc, the app **never shows a made-up or placeholder result**. If the model isn't present, isn't calibrated, or can't run on the device, the app says so clearly and explains what to do instead, like seeing a health worker.

For any model that influences a health or safety decision:

- **Say what it is:** a screening aid, not a diagnosis.
- **Show uncertainty,** and have a clear "unsure, get it checked" outcome.
- **Calibrate the decision threshold on real validation data** and document it.
- **Fail closed:** if anything is missing, show no result, not a guess.
- **Get clinical review** before real-world use.

## The takeaway

On-device ML gives you offline, private and free inference, at the cost of model size and some accuracy. Convert and quantize carefully, match preprocessing exactly, re-test after every change, treat the model file as public, and be honest in the interface about what the model can and can't do.
