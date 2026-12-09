---
title: Development Warnings
description: While you develop, Infinite Table warns in the console about mistakes that make the grid look broken - no CSS, no height, two rows with the same primary key. Which warnings there are, why they cost nothing in production, and how to mute them or send them elsewhere.
vue: true
angular: true
---

Some mistakes make the grid look broken without an error: the CSS file isn't loaded, the grid has no height, two rows have the same primary key. While you develop, Infinite Table checks for them and writes a warning to the console, with a code, what to do about it, and a link to the entry of the code:

```txt
[Infinite Table] LAYOUT001: the grid has no height: it is only 100px tall, and most of its rows don't fit.
Give it a height, for example: ...

More about it: https://infinite-table.com/docs/reference/error-codes#LAYOUT001
```

A warning is written once for each grid, data source or prop it is about, and at most five times for each code.

## The warnings

<FrameworkContent not="angular">

- [`CSS001`](/docs/reference/error-codes#CSS001): the CSS file of the grid isn't loaded. Without it the grid renders all its rows, which can block the page.
- [`LAYOUT001`](/docs/reference/error-codes#LAYOUT001): the grid has no height, so most of its rows don't fit.
- [`DS002`](/docs/reference/error-codes#DS002): two rows have the same primary key, or the rows have none.
- [`PROP001`](/docs/reference/error-codes#PROP001): a prop of `<DataSource />` is on `<InfiniteTable />`, or the other way around.

</FrameworkContent>

<FrameworkContent framework="angular">

- [`CSS001`](/docs/reference/error-codes#CSS001): the CSS file of the grid isn't loaded. Without it the grid renders all its rows, which can block the page.
- [`LAYOUT001`](/docs/reference/error-codes#LAYOUT001): the grid has no height, so most of its rows don't fit.
- [`DS002`](/docs/reference/error-codes#DS002): two rows have the same primary key, or the rows have none.

</FrameworkContent>

The [Error Codes](/docs/reference/error-codes) page explains each one, and how to fix it.

## In development only

<FrameworkContent not="angular">

The checks are in a separate development build of the package, so they don't make your production bundle larger. Vite, webpack, Next.js, Nuxt and the other bundlers that set the `development` condition load that build while you develop, with nothing to set up. In other setups:

- esbuild: build with `--conditions=development,module`.
- Jest: add `'development'` to [`customExportConditions`](https://jestjs.io/docs/configuration#testenvironmentoptions-object).
- no bundler: load `index.dev.mjs` instead of `index.mjs`.

Vitest loads the development build, so the warnings can show up in your tests too.

</FrameworkContent>

<FrameworkContent framework="angular">

Like Angular's own checks, they are removed from an optimized build.

</FrameworkContent>

## Muting the warnings, or sending them elsewhere

Each warning is also a message of the `debug` logger that the package exports, on the channel `IT:DebugID=<debugId>:DevWarning:<code>`, like the other channels of the grid (see [Debug Logging](/docs/learn/debug-logging)). `<debugId>` is the <PropLink name="debugId" /> of the grid, or `undefined` for a grid without one: `IT:DebugID=undefined:DevWarning:LAYOUT001`.

Unlike the other channels, the warnings are printed whatever `localStorage.debug` says. `debug.onLogIntent` adds a listener that gets every warning before it is printed. To keep one out of the console, call `preventDefault()` on it:

```ts file="index.snippet.tsx" region="mute-a-warning"
```

`IT:*:DevWarning:*` matches all the warnings, and `IT:DebugID=orders:DevWarning:*` the ones about the grid with the `debugId` `"orders"`.

The listener gets the message in `intent.args[0]`: the same text as the console, with the code and the link to its entry. The element of the grid, or the rows with the same key, which the console shows after the message, aren't passed to listeners.

To send the warnings to your own logger instead of the console:

```ts file="index.snippet.tsx" region="send-the-warnings-elsewhere"
```

`onLogIntent` returns a function that removes the listener. The listeners are called in the order they were added, and all of them get the warning, also after one has called `preventDefault()`: they can tell from `intent.defaultPrevented`.

In a test, collect the warnings and check that there are none:

```ts file="index.snippet.tsx" region="collect-the-warnings-in-a-test"
```

## In the DevTools

The [DevTools extension](/docs/devtools) gets the warnings too, also the ones you muted. For a grid with a <PropLink name="debugId" />, it shows the warnings about it in the Warnings section of the grid, and in its Logs.
