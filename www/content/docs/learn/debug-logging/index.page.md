---
title: Debug Logging
description: Infinite Table logs what it does on named channels. Turn the output on in the console, listen to the messages in code, or create loggers for your own app with the debug function the package exports.
vue: true
angular: true
---

Infinite Table logs some of what it does: which data parameters changed, which CSS variables it read, and more. Nothing is printed until you ask for it, except the [development warnings](#the-development-warnings). The logging code is part of the production build, so you can turn the output on in any app that uses the grid, a deployed one included, straight from the browser console. You don't have to change the code of the app.

Every message is sent on a **channel**. A channel has a name made of parts joined with `:`, like `IT:CSSVariableWatch:TYPE=debug`. You choose what gets printed with a pattern that matches channel names.

## Turning the output on

In the browser console, set `localStorage.debug` to a pattern and reload the page. `IT:*` is everything Infinite Table logs:

```ts file="index.snippet.tsx" region="enable-local-storage"
```

A message is printed with `console.log`, after the name of its channel. Each channel gets its own color.

The setting stays in `localStorage`, so the output is still on after a reload and in the other tabs of the same site. To turn it off, remove the key:

```ts file="index.snippet.tsx" region="disable-local-storage"
```

<Note>

Reload the page after you change `localStorage.debug`. The tab that made the change doesn't pick it up right away. The other tabs of the site do.

</Note>

## The channels of Infinite Table

All the channels of Infinite Table start with `IT:`, so `IT:*` matches everything the grid logs.

These channels log in the published packages:

| Channel | Messages |
| --- | --- |
| `IT:DebugID=<debugId>:DataSource:dataParams:TYPE=debug` | which data parameters changed (sorting, grouping, filtering and so on) and made the data source process or load the data again |
| `IT:CSSVariableWatch:TYPE=debug` | the value of a CSS variable the grid depends on, such as the row height, when the grid reads it |
| `IT:DebugID=<debugId>:DevWarning:<code>` | the [development warnings](/docs/learn/development-warnings), like `LAYOUT001` for a grid with no height. In development builds only, and printed with `console.warn` whatever the pattern |

<FrameworkContent framework="react">

The React components also log which of their props changed:

| Channel | Messages |
| --- | --- |
| `IT:DataSource:rerender:TYPE=debug` | the props of `<DataSource />` that have new values |
| `IT:DebugID=<debugId>:InfiniteTable:rerender:TYPE=debug` | the props of `<InfiniteTable />` that have new values |

</FrameworkContent>

`<debugId>` is the value of the <PropLink name="debugId" /> prop of the grid. For a grid without one, that part of the name is `DebugID=undefined`. The first message of a data source can also have `DebugID=undefined`, because it is logged before the data source knows the `debugId` of its grid.

Channels that end in `TYPE=debug` print with `console.log`, the ones that end in `TYPE=error` print with `console.error`.

<Note>

Channel names are not part of the public API and can change between versions. `IT:*` is the pattern to rely on. To see the names your version uses, print everything with `IT:*`.

The channels of the development warnings are the exception: `IT:*:DevWarning:<code>` stays, so you can [mute a warning](#the-development-warnings).

</Note>

## Patterns

A pattern is a list of tokens separated by commas. Spaces around the tokens are ignored.

```ts file="index.snippet.tsx" region="patterns"
```

- A token without wildcards matches the channel with that exact name. `app` matches `app`, and doesn't match `app:orders`.
- `*` stands for one or more whole parts of the name. `app:*` matches every channel below `app`, like `app:orders` and `app:orders:save`, but not `app` itself. `*` alone matches every channel.
- `*` can be anywhere in a token, and more than once. `app:*:save` matches `app:orders:save` and `app:orders:items:save`, but not `app:save` or `app:orders:autosave`. `IT:*:dataParams:*` matches the channels of Infinite Table that have a `dataParams` part in the middle.
- `**` stands for zero or more whole parts. `app:**` matches `app` and every channel below it. `app:**:save` matches `app:save` as well as `app:orders:save`. Both wildcards can be used in the same token: `IT:**:dataParams:*`.
- A token that starts with `-` turns its channels off.

When more than one token matches a channel, **the most specific one decides**, whatever their order: a token without wildcards wins over one with `*` or `**`, and between two tokens with wildcards the one that names more parts wins. If two tokens are equally specific, the one with `-` wins.

| Pattern | `app` | `app:orders` | `app:orders:save` |
| --- | --- | --- | --- |
| `app` | on | off | off |
| `app:*` | off | on | on |
| `app:**` | on | on | on |
| `app:*:save` | off | off | on |
| `*, -app:orders` | on | off | on |
| `*, -app:*` | on | off | off |
| `-app:*, app:orders` | off | on | off |
| `*, -app:*, app:orders:*` | on | off | on |
| `*, -app:**` | off | off | off |
| `-app:**, app:orders:**` | off | on | on |

## Time between messages

Set `localStorage.diffdebug` to `'true'` to also print how much time passed since the previous message on the same channel. The time is printed on its own line before the message, like `[IT:CSSVariableWatch:TYPE=debug] +12ms:`.

```ts file="index.snippet.tsx" region="diff-local-storage"
```

## Turning the output on from code

The same settings are available in code, on the `debug` function the package exports. Use them when you can't get to the console, or when the output should be on from the first line of your app.

```ts file="index.snippet.tsx" region="enable-in-code"
```

`debug.enable` takes the same patterns as `localStorage.debug`, and is applied right away, without a reload.

<Note>

`debug.enable` wins over `localStorage`: once your code has set it, even to an empty string, `localStorage.debug` is no longer used. Set it back to `undefined` to use `localStorage.debug` again. Leave it out of the code you ship if you want to turn the output on from the console.

</Note>

`debug.diffenable` is the same setting as `localStorage.diffdebug`:

```ts file="index.snippet.tsx" region="diff"
```

To check a pattern, call `debug.isChannelEnabled` with a channel name and the pattern:

```ts file="index.snippet.tsx" region="is-channel-enabled"
```

## Listening to the messages

`debug` also lets your code receive the messages. `debug.onLogIntent(pattern, listener)` calls your listener for every message sent on a matching channel, **whether the message is printed or not**. Use it to send the messages of the grid to your own logging service, to show them in the page, or to assert on them in a test.

```ts file="index.snippet.tsx" region="on-log-intent"
```

The listener receives an object with:

- `channel` - the name of the channel the message was sent on
- `args` - the values that were logged, as they were passed to the logger
- `timestamp` - the time of the message, as returned by `Date.now()`
- `color` - the color the channel is printed with
- `preventDefault()` - keeps the message out of the console: see [Muting messages](#muting-messages)
- `defaultPrevented` - `true` once a listener has called `preventDefault()`

`onLogIntent` returns a function that removes the listener.

The pattern is a single token, with the same rules for `*` and `**` as above: `IT:*`, `app:orders` or `*`. Commas and `-` are not supported here. To listen to several patterns, call `onLogIntent` once for each.

<Note>

The listener is called synchronously, before the message is printed, from inside the code that logs. The grid can log while it renders, so don't update the state of your UI directly in the listener: collect the messages and update it later, as the example below does.

An error thrown by a listener doesn't reach the grid: it is reported with `console.error`, and the other listeners and the printing of the message go on.

</Note>

```tsx file="debug-logging-listener-example.demo.tsx" title="The messages of a grid, received by a listener"
```

The [DevTools extension](/docs/devtools) receives the messages in the same way, and lists the ones of each grid that has a <PropLink name="debugId" />, whether they are printed or not.

## Muting messages

A listener can keep a message out of the console with `preventDefault()`, also when its channel is turned on:

```ts file="index.snippet.tsx" region="prevent-default"
```

- All the listeners get the message, in the order they were added, also after one of them has called `preventDefault()`. A later listener can tell from `defaultPrevented`.
- `preventDefault()` can't be undone.
- The call to the logger returns `false` when a listener called `preventDefault()`, and `true` otherwise.

### The development warnings

In development builds, the grid warns about likely mistakes, like a grid with no height: see [Development Warnings](/docs/learn/development-warnings). The warnings are messages on the channels `IT:DebugID=<debugId>:DevWarning:<code>`, but unlike the other channels they are printed, with `console.warn`, whatever `localStorage.debug` and `debug.enable` say. A listener is the way to keep them out of the console:

```ts file="index.snippet.tsx" region="mute-dev-warnings"
```

`IT:*:DevWarning:LAYOUT001` mutes one of them. The listener gets the text of the warning in `args[0]`; the element of the grid or the rows that the console shows after it aren't passed to listeners. See [Muting the warnings](/docs/learn/development-warnings#muting-the-warnings-or-sending-them-elsewhere) for more examples.

## Your own loggers

The package exports `debug`, the function Infinite Table creates its own loggers with. You can use it for the messages of your app.

Call `debug` with a channel name to get a logger: a function you call like `console.log`. It returns `false` when a listener [muted the message](#muting-messages), and `true` otherwise. Calling `debug` again with the same name gives you the same logger. `logger.extend(name)` returns the logger of a channel below it.

```ts file="index.snippet.tsx" region="own-logger"
```

These print only when their channels are turned on, in the same way as the channels of the grid. Use `**` to turn on a channel together with the ones below it (`app:orders:*` doesn't include `app:orders` itself):

```ts file="index.snippet.tsx" region="enable-own-logger"
```

Don't start the names of your channels with `IT:`, so your patterns and the ones for the grid stay apart.

### Colored text

`logger.color(color, text)` gives a piece of the message its own color. It works for messages made only of text and numbers.

```ts file="index.snippet.tsx" region="logger-color"
```

### Is a logger turned on?

`logger.enabled` tells you if the messages of that logger are printed. You can also set it, to turn that one logger on or off whatever the pattern says. Set it to `undefined` to make the logger follow the pattern again.

```ts file="index.snippet.tsx" region="logger-enabled"
```

### Printing with another function

A logger prints with `console.log`. Set `logger.logFn` to print with something else, or `debug.logFn` to change it for the loggers you create afterwards. A logger made with `extend` starts with the function of its parent.

```ts file="index.snippet.tsx" region="log-fn"
```

The function is called with the arguments `console.log` would get: a format string with the name of the channel, the styles for it, and then the values of the message. So it should be a `console` method, or a function that passes its arguments to one. To get the channel and the plain values instead, [listen to the messages](#listening-to-the-messages).
