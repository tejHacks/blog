---
title: "TypeScript generics without the fear"
description: "From <T> to constraints, keyof and utility types, with examples from a real React Native API client."
date: 2026-11-30
tags: [typescript, fundamentals, react-native]
---

# TypeScript generics without the fear

*From `<T>` to constraints, `keyof` and utility types, with examples from a real React Native API client.*

---

Generics look intimidating because of the angle brackets. The idea underneath is simple: **a generic is a type parameter.** Just as a function takes values as parameters, a generic function takes *types* as parameters.

## The problem generics solve

```ts
function first(items: any[]): any {
  return items[0];
}

const n = first([1, 2, 3]);   // any. TypeScript has given up.
n.toUpperCase();              // no error at compile time, crash at runtime
```

`any` throws away the connection between input and output. A generic keeps it:

```ts
function first<T>(items: T[]): T | undefined {
  return items[0];
}

const n = first([1, 2, 3]);       // number | undefined
const s = first(['a', 'b']);      // string | undefined
```

`T` is a placeholder. TypeScript **infers** it from the argument, so you rarely write `first<number>(...)` yourself.

## A real use: a typed API client

In my apps, every request goes through one function. Generics let each call say what it returns:

```ts
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new ApiError(res.status);
  return res.json() as Promise<T>;
}

type Profile = { id: string; name: string; trust: number };

const me = await request<Profile>('/api/me');
me.trust.toFixed(2);   // fully typed
```

One honest warning: `as Promise<T>` is a promise *you* make to the compiler. The server could send something else. For data you don't control, validate at the boundary with a schema library like Zod and derive the type from the schema.

## Constraints: "T, but it must have…"

Sometimes you need to know something about `T`. Use `extends`:

```ts
function byId<T extends { id: string }>(items: T[], id: string): T | undefined {
  return items.find(item => item.id === id);
}

byId(babies, 'b1');      // fine: babies have an id
byId([1, 2, 3], 'x');    // error: number has no id
```

`extends` here means "must be assignable to", not class inheritance. Whatever `T` is, it at least has `id`, and the return type is still the full `T`, not just `{ id: string }`.

## keyof: types made from other types' keys

`keyof T` is the union of a type's property names:

```ts
type Settings = { theme: 'light' | 'dark'; haptics: boolean; area: string };
type SettingKey = keyof Settings;   // 'theme' | 'haptics' | 'area'
```

Combine it with generics to write a setter that can't get the key and value mixed up:

```ts
function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  // ...save it
}

setSetting('haptics', true);      // ok
setSetting('theme', 'blue');      // error: '"blue"' is not 'light' | 'dark'
setSetting('volume', 3);          // error: 'volume' isn't a setting
```

`Settings[K]` is an **indexed access type**: "the type of property K in Settings". This one pattern catches a whole category of bugs in storage, forms and settings screens.

## Generic types, not just functions

Types can take parameters too:

```ts
type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function parsePrice(input: string): Result<number> {
  const n = Number(input.replace(/[₦,\s]/g, ''));
  return Number.isFinite(n) && n > 0
    ? { ok: true, data: n }
    : { ok: false, error: 'Enter a price in naira' };
}

const r = parsePrice('₦82,000');
if (r.ok) r.data;   // number: TypeScript narrows on `ok`
else r.error;       // string
```

That's a **discriminated union** combined with a generic, and it's a great way to make errors part of the type instead of surprises.

## Utility types are just generics

The built-ins you already use are generic types:

| Utility | What it does | Example |
|---|---|---|
| `Partial<T>` | All properties optional | Update payloads: `Partial<Profile>` |
| `Pick<T, K>` | Keep some properties | `Pick<Profile, 'name' \| 'area'>` |
| `Omit<T, K>` | Drop some properties | `Omit<User, 'password'>` |
| `Record<K, V>` | Object with keys K and values V | `Record<Area, number>` |
| `ReturnType<F>` | What a function returns | `ReturnType<typeof useStore>` |
| `Awaited<T>` | Unwrap a promise | `Awaited<ReturnType<typeof api.me>>` |

`Pick` is a good one to read to see how they're built:

```ts
type MyPick<T, K extends keyof T> = { [P in K]: T[P] };
```

That's a **mapped type**: "for each key P in K, a property of type T[P]". Once that reads naturally, the rest of the utility types do too.

## Generic React components and hooks

```tsx
type ListProps<T> = {
  items: T[];
  render: (item: T) => React.ReactNode;
  keyOf: (item: T) => string;
};

function List<T>({ items, render, keyOf }: ListProps<T>) {
  return <FlatList data={items} keyExtractor={keyOf} renderItem={({ item }) => <>{render(item)}</>} />;
}

<List items={reports} keyOf={r => r.id} render={r => <Text>{r.price}</Text>} />
// r is inferred as Report everywhere
```

And a hook that remembers a typed value:

```ts
function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  // ...load and save with AsyncStorage
  return [value, setValue] as const;
}

const [area, setArea] = useStoredState<'Ibadan' | 'Lagos' | 'Abuja'>('area', 'Ibadan');
```

## When not to use generics

- **If `T` appears only once,** you probably don't need it. `function log<T>(x: T): void` is just `function log(x: unknown): void`.
- **If a union or overload is clearer,** use that.
- **If the type is getting unreadable,** name the pieces with type aliases.

## The takeaway

A generic is a type parameter: it connects what goes in to what comes out. Add `extends` when you need to know something about it, `keyof` and `T[K]` when you work with property names, and you've covered most of the generics you'll meet in real app code.
