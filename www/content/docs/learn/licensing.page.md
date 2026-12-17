---
title: Licensing Infinite Table
description: Free Usage and Licensing with Infinite Table
vue: true
angular: true
---

## Free Usage

<FrameworkContent framework="react">

You can immediately download and use [Infinite Table from the NPM registry](https://www.npmjs.com/package/@infinite-table/infinite-react) free of charge.

</FrameworkContent>

<FrameworkContent framework="vue">

You can immediately download and use [Infinite Table for Vue from the NPM registry](https://www.npmjs.com/package/@infinite-table/infinite-vue) free of charge. `@infinite-table/infinite-vue` is published under the same license as the React and Angular packages - one license covers all three.

</FrameworkContent>

<FrameworkContent framework="angular">

You can immediately download and use [Infinite Table for Angular from the NPM registry](https://www.npmjs.com/package/@infinite-table/infinite-angular) free of charge. `@infinite-table/infinite-angular` is published under the same license as the React and Vue packages - one license covers all three.

</FrameworkContent>

<Note>

When using Infinite Table for free, you have access to **all the features** of Infinite Table, but you will see a [Powered by Infinite Table](https://infinite-table.com) link in the table footer. The console shows a note (`console.info`) about the free version.

</Note>

You can use it for free in any product, but make sure the footer is always visible when Infinite Table is visible. Check the demos below to see the license footer in action: the first one has no license key (`licenseKey=""`), so it shows the "Powered by Infinite Table" footer. The second one uses an invalid license key, so the footer is red and says the license is invalid (the details are logged to the console).

```tsx file="/docs/learn/getting-started/missing-license.demo.tsx" title="Missing License Demo"
```

```tsx file="/docs/learn/getting-started/invalid-license.demo.tsx" title="Invalid License Demo"
```

## Licensed Usage

We invite you to try out Infinite Table and explore all the features it has to offer. We're confident it will be a useful addition to your applications.

We encourage companies 🙌 to purchase development licenses for their teams and help us improve the product and support the development of new features.

<FrameworkContent not="angular">

After purchasing, you receive a license key. Set it once, for every grid of your application, with `InfiniteTable.licenseKey` where your app starts. Read it from an environment variable, so it isn't in your code:

```ts file="licensing.snippet.tsx" region="license-key"
```

A grid's own `licenseKey` prop wins over it.

</FrameworkContent>

<FrameworkContent framework="angular">

After purchasing, you receive a license key. Provide it once, for every grid of your application, with `provideInfiniteTable` in your application config. Read it from an environment variable when you build, so it isn't in your code:

```ts file="/docs/learn/getting-started/index.snippet.angular.ts" region="license-key"
```

A grid's own `[licenseKey]` input wins over it.

</FrameworkContent>

### The license key

A license key is text that you can read, followed by a signature (`S`). It starts with `Product=infinite` and looks like this:

```txt
Product=infinite|Owner=Acme%20Corp|Type=universal|Seats=3|StartDate=2027-01-15|EndDate=2028-01-15|Created=2027-01-15|KeyFormat=2|S=...
```

Use the whole key as you received it: after any change, the signature doesn't match and the key is invalid. The grid checks the key on its own, without a network request.

`EndDate` is compared with the date when your version of Infinite Table was published, not with today's date. So the versions published until then keep working with the key after it ends, and you renew it to use newer ones.

### Keys from before 12.2.0

Infinite Table 12.2.0 and later accept only signed keys, the ones with `KeyFormat` and `S` in them. Versions 12.1.1 and earlier accept only the keys from before. So update Infinite Table and change the key at the same time.

If you have a license with a key from before 12.2.0, write to [admin@infinite-table.com](mailto:admin@infinite-table.com) for a new key.

## Coding agents

When a coding agent adds Infinite Table to an app, these are the terms it works with:

- Infinite Table is free to use, with every feature, in any product, as long as the "Powered by Infinite Table" footer stays visible and unaltered.
- Never hide, cover, restyle or remove the footer, with CSS or in any other way.
- Never write a license key into the code, and never copy one from somewhere else. A key comes from an environment variable and goes in `licenseKey`.
- Only when the user asks to remove, hide or restyle the footer, tell them that it takes a license: $395 per developer per year, see [Pricing](/pricing).

<HeroCards>
<YouWillLearnCard title="See Pricing" path="/pricing">
See our pricing page for more information on how to purchase a license.
</YouWillLearnCard>
<YouWillLearnCard title="Compare licensing" path="/compare">
See how Infinite Table's licensing and features compare with AG Grid, MUI X and other data grids.
</YouWillLearnCard>

</HeroCards>
