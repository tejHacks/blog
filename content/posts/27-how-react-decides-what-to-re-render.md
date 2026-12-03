---
title: "How React decides what to re-render: reconciliation, keys and component identity"
description: "What actually triggers a render, why a component's state sometimes resets for no visible reason, and the patterns that stop a React Native screen re-rendering on every keystroke."
date: 2026-12-14
tags: [react, react-native, javascript, fundamentals, performance]
---

# How React decides what to re-render: reconciliation, keys and component identity

*What actually triggers a render, why a component's state sometimes resets for no visible reason, and the patterns that stop a React Native screen re-rendering on every keystroke.*

---

Two React bugs confuse almost everyone at some point. First: "I typed one character and the whole screen re-rendered." Second, the opposite surprise: "my component's state reset to its initial value, even though I never reset it."

Both come from the same mechanism, **reconciliation**: how React compares what you returned last time with what you return now. Once you understand it, a lot of React's behaviour that seems random becomes predictable.

## Rendering is not drawing

First, the most important distinction:

- **Rendering** is React calling your component function to get a description of the UI (elements).
- **Committing** is React applying the **differences** to the real UI: native views in React Native, the DOM on the web.

A component can render a hundred times while nothing on screen changes. Renders cost JavaScript time, which matters on a busy [JS thread](../threads-in-react-native/), but they're not the same as redrawing the screen.

## What triggers a render

A component renders when:

1. **Its state changes** (`setState` with a new value).
2. **Its parent renders.** By default, when a component renders, **all of its children render too**, whether or not their props changed.
3. **A context it uses changes.**

Note what's missing: "its props changed". Props changing isn't a trigger in itself. Props only change because a parent rendered, and the parent rendering is what re-renders the child. `React.memo` adds the check "skip this render if the props are the same".

Rule 2 is the one that surprises people:

```tsx
function CheckoutScreen() {
  const [note, setNote] = useState('');
  return (
    <>
      <TextInput value={note} onChangeText={setNote} />
      <CartList />          {/* re-renders on every keystroke! */}
      <Totals />            {/* this too */}
    </>
  );
}
```

Each keystroke updates `note`, so `CheckoutScreen` renders, so `CartList` and `Totals` render, even though they don't use `note`.

## Reconciliation: comparing two trees

After rendering, React has a new element tree and compares it with the previous one. A complete comparison of two arbitrary trees would be very expensive, so React uses two simple rules instead:

**Rule 1: different type, different thing.** If the element at a position changes type (from `<View>` to `<ScrollView>`, or from `<LoginForm>` to `<SignupForm>`), React throws away the old subtree, **including all of its state**, and builds the new one from scratch.

**Rule 2: same type at the same position, same thing.** If the type is the same, React keeps the existing component instance and its state, and just updates its props.

For lists of children, position alone isn't enough, which is where **keys** come in.

## Component identity: why state "randomly" resets

Here's that second bug:

```tsx
function ProductScreen({ product }: { product: Product }) {
  // ❌ A new component *type* is created on every render
  function QuantityPicker() {
    const [qty, setQty] = useState(1);
    return <Stepper value={qty} onChange={setQty} />;
  }
  return <QuantityPicker />;
}
```

Every time `ProductScreen` renders, `function QuantityPicker` creates a **new function**, and to React that's a different component type. Rule 1 applies: the old one is destroyed and the new one starts with `qty = 1`. The user taps "+", something causes the parent to render, and the quantity jumps back to 1.

**Fix: never define components inside other components.** Move it to the top level of the module and pass what it needs as props.

The same rule shows up in other forms:

```tsx
{isEditing ? <Input placeholder="Name" /> : <Input placeholder="Search" />}
```

Same type, same position, so React treats these as **the same input** and keeps its state when `isEditing` changes. If you want them to be separate, give them different keys:

```tsx
{isEditing ? <Input key="name" placeholder="Name" /> : <Input key="search" placeholder="Search" />}
```

This also gives you a useful trick: **changing a key deliberately resets a component**:

```tsx
<CustomerForm key={customer.id} customer={customer} />
```

When you switch to a different customer, the form gets a fresh state. No `useEffect` to copy props into state is needed.

## Keys in lists

For lists, React matches old and new children by **key**:

```tsx
{lines.map(line => <CartLine key={line.productId} line={line} />)}
```

With stable ids, React knows that the item with key `p42` is the same item even if it moved, so its state moves with it, and only the actually new items are created.

With **index** keys:

```tsx
{lines.map((line, i) => <CartLine key={i} line={line} />)}   // ❌ if the list can change
```

Remove the first line, and every item shifts down one index. React thinks item 0 is still item 0 with new props, so local state (a focused quantity input, an expanded row, an animation) stays at the **position** and ends up on the wrong product. Use index keys only for lists that never reorder, insert or delete.

Keys must be unique among siblings and **stable between renders**. `key={Math.random()}` destroys and recreates every row on every render, which is about as slow as React can get.

## Stopping unnecessary renders

You can usually fix the keystroke problem without `memo` at all.

**1. Move state down.** If only the input needs `note`, put the state in a component that contains only the input:

```tsx
function NoteField() {
  const [note, setNote] = useState('');
  return <TextInput value={note} onChangeText={setNote} />;
}

function CheckoutScreen() {
  return (
    <>
      <NoteField />    {/* typing only re-renders this */}
      <CartList />
      <Totals />
    </>
  );
}
```

**2. Pass components as children.** A component that receives elements through `children` doesn't re-create them when its own state changes, because they were created by the parent:

```tsx
function Collapsible({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return <>{/* header that toggles open */}{open && children}</>;
}
// <Collapsible><CartList /></Collapsible>: toggling doesn't re-render CartList
```

**3. Split contexts.** A context value that changes often re-renders every consumer. Separate fast-changing values (the cart being edited) from slow ones (the logged-in user and the theme).

**4. Memoise where it's measured.** `React.memo` on expensive components, with `useMemo`/`useCallback` for the props you pass to them, so the props really are equal between renders. The **React Compiler** now does most of this automatically at build time. It's worth turning on, but it doesn't fix component identity bugs or bad keys; those are about **structure**, not memoisation.

## How to see it happen

- The **React DevTools Profiler** (available from React Native's dev tools) records which components rendered and **why**: "props changed", "hook changed", "parent rendered".
- Its "highlight updates when components render" option flashes components as they render, which makes unnecessary renders obvious.

## The takeaway

- Rendering means calling your function; committing means changing the UI.
- A component renders when its state changes, its parent renders, or its context changes.
- React keeps state when an element has the **same type at the same position** (or the same key), and throws it away otherwise.
- Don't define components inside components, use stable keys for lists, and change a key when you want a fresh start.
- Move state down and pass children before you reach for `memo`.

Most React performance work, and many of the strangest React bugs, come down to these few rules about identity.
