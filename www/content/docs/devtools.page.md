---
title: Infinite Table DevTools
description: Guide on using the Chrome DevTools Extension for the Infinite Table React DataGrid
vue: true
angular: true
---

We're happy to announce that [Infinite Table DevTools extension](https://chromewebstore.google.com/detail/infinite-table-devtools-e/jpipjljbfffijmgiecljadbogfegejfa) is now live - [install it here!](https://chromewebstore.google.com/detail/infinite-table-devtools-e/jpipjljbfffijmgiecljadbogfegejfa)



To see the extension on a live demo, head to the [chrome webstore](https://chromewebstore.google.com/detail/infinite-table-devtools-e/jpipjljbfffijmgiecljadbogfegejfa) to download the extension.

Then visit [our live demo page](/demo) and open your browser devtools - you should see the "Infinite Table" devtool tab. Click it and enjoy interacting with the DataGrid!


<Note>

To see an Infinite Table instance in the devtools, specify the <PropLink name="debugId" /> prop.


```tsx file="devtools.snippet.tsx" region="debug-id"
```

</Note>

<FrameworkContent framework="react">

Infinite Table is the first DataGrid with a Chrome DevTools extension. Starting with version `7.0.0` of Infinite, you can specify the `debugId` property on the `<InfiniteTable />` instance and it will be picked up by the devtools.

</FrameworkContent>

<FrameworkContent framework="vue">

Infinite Table is the first DataGrid with a Chrome DevTools extension. Specify the `debugId` property on the `<InfiniteTable />` instance and it will be picked up by the devtools.

</FrameworkContent>

<FrameworkContent framework="angular">

Infinite Table is the first DataGrid with a Chrome DevTools extension. Specify the `debugId` input on the `<infinite-table>` instance and it will be picked up by the devtools.

</FrameworkContent>


```tsx file="devtools.snippet.tsx" region="debug-id-app"
```

<Note>

If you have multiple instances, each with a unique `debugId` property, they will all show up
</Note>

<img src="https://raw.githubusercontent.com/infinite-table/infinite-react/refs/heads/master/devtools/screenshots/main.jpg" alt="Infinite Table DevTools Extension" width="100%" style={{minWidth: "100%"}} />


The extension also shows what a grid logs, in its Logs, whether the output is turned on in the console or not, and the [development warnings](/docs/learn/development-warnings) about it, in its Warnings. To see what a grid logs in the browser console, see [Debug Logging](/docs/learn/debug-logging).
