---
title: "What a large language model actually does, explained for app developers"
description: "Tokens, embeddings, attention and next-token prediction, without the hype, and what it means for the apps you build on top of them."
date: 2026-11-30
tags: [ai, llm, fundamentals]
---

# What a large language model actually does, explained for app developers

*Tokens, embeddings, attention and next-token prediction, without the hype, and what it means for the apps you build on top of them.*

---

Most developers now call an LLM from their code every week. Fewer could say what happens between sending the prompt and getting text back. You don't need the maths to use these models well, but you do need the right mental model. Without it you'll be surprised by hallucinations, token bills and "why did it ignore my instruction?" bugs.

## 1. Text becomes tokens

A model doesn't read letters or words. It reads **tokens**: chunks of text from a fixed vocabulary, usually tens of thousands to a couple of hundred thousand entries. Common words are one token; rare words are split into pieces.

```
"React Native"  →  ["React", " Native"]
"Ẹgbẹ́"          →  several tokens (rare characters get split up)
```

This explains several things you'll run into:

- **Pricing and limits are in tokens, not words.** In English a token is roughly ¾ of a word. Yoruba, Hausa or code with lots of symbols can cost noticeably more tokens for the same meaning.
- **Models are bad at counting letters.** "How many r's in strawberry?" is hard because the model never saw the individual letters.
- **The context window is a token budget.** Your system prompt, the chat history, any documents you paste and the reply all share it.

## 2. Tokens become vectors (embeddings)

Each token id is looked up in a big table and turned into a list of numbers: a vector with hundreds or thousands of dimensions. That's an **embedding**.

The useful property is that training arranges these vectors so related meanings end up near each other. "Lagos" sits closer to "Abuja" than to "banana". The same idea, applied to whole sentences, powers semantic search: embed your documents, embed the user's question, and find the nearest documents.

## 3. Attention: every token looks at every other token

The core of a **transformer** is a mechanism called **attention**. For each position in the text, the model computes how much every earlier token matters to it, then blends their information together.

In "The phone fell because **it** was slippery," attention is how the model connects "it" to "phone". This happens in many layers stacked on top of each other, each refining the representation. Early layers capture grammar-like patterns; later ones capture more abstract relationships.

Attention compares every token with every other one, so its cost grows roughly with the square of the input length. That's one reason long contexts are expensive and why providers charge for input tokens, not just output.

## 4. The output: a probability for every possible next token

After all the layers, the model produces one thing: **a probability for each token in its vocabulary to come next.**

```
"The capital of Nigeria is"  →  " Abuja" 0.94,  " Lagos" 0.04,  ...
```

The app (or the API) picks one token, appends it, and runs the whole thing again. A 500-token answer is 500 passes. That's why responses stream word by word, and why output tokens cost more than input tokens.

**Temperature** controls how that pick is made:

- **Low temperature (near 0):** almost always pick the most likely token. Good for extraction, classification and code.
- **Higher temperature:** sample more freely. Good for brainstorming, worse for facts.

## 5. Why it "hallucinates"

Nothing in step 4 checks whether a sentence is *true*. The model learned which continuations are *likely* given its training text. Most of the time likely and true line up. When the model doesn't know, the most likely continuation is often something that *sounds* right: a plausible function name, a citation with the right shape, a confident date.

Practical defences for app developers:

- **Give it the facts.** Put the relevant documents in the prompt (this is called *retrieval-augmented generation*, RAG) and ask it to answer only from them.
- **Ask for structured output** (JSON with a schema) and validate it in code like any other untrusted input.
- **Let it say "I don't know".** Explicitly allow that answer in your instructions.
- **Check what matters.** If the output becomes a database write, a payment or a medical message, a human or a rule should verify it.

## 6. Training, in one paragraph

A base model is trained on a huge amount of text to do exactly one task: predict the next token. Doing that well forces it to learn grammar, facts, reasoning patterns and code. Then it's fine-tuned on examples of helpful conversations and with human feedback, which turns a text predictor into an assistant that follows instructions. Nothing you send through the API changes the model's weights; "memory" in chat apps is just earlier text being included in the prompt again.

## 7. What this means when you build with it

| If you understand... | You'll... |
|---|---|
| Tokens | Estimate cost, keep prompts tight, trim chat history |
| Context window | Summarise or retrieve instead of pasting everything |
| Next-token prediction | Put instructions and examples where they shape the start of the answer |
| Probabilities | Use low temperature for deterministic tasks |
| No built-in truth check | Ground it with your data and validate its output |
| Stateless API | Store conversation state yourself, on your server |

And one security rule from my day job building mobile apps: **never call an LLM API with your secret key from the app itself.** Put a small backend in between that holds the key, checks the user and rate-limits them. An API key in an APK is a key anyone can extract.

## The takeaway

An LLM is a very good next-token predictor built on tokens, embeddings and attention. It's not a database and it's not a search engine. Treat its output like input from a clever but unverified user: useful, fast, and always worth checking where it matters.
