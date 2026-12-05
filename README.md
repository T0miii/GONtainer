<p align="center">
  <img src="./src/assets/gontainer.svg" width="80" height="80" alt="GONtainer’s black-haired box logo">
</p>

<h1 align="center">GONtainer</h1>

<p align="center">An embeddable Vue 3 and TypeScript playground that runs entirely in the browser.</p>

<p align="center">
  <a href="#open-the-full-editor-in-your-vue-app">Embed the editor</a> ·
  <a href="#configure-the-playground-layout">Workspace controls</a> ·
  <a href="#runtime-api">Use the SDK</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="https://www.npmjs.com/package/gontainer">npm</a>
</p>

![GONtainer showing App.vue beside its live text input. Entering “Gon” updates the character count to 3 / 32. The terminal and build log are visible below.](./docs/images/playground.jpg)

Give readers a working copy of the Vue example they’re reading. They can open `App.vue`, change a value, and click **Run** to see it in the preview. If an edit breaks the template, the build log points to the error and the last working preview stays on screen.

Each playground opens with its own in-memory project. The browser compiler follows the TypeScript entry in `index.html` and resolves imports from the project’s files. The same starter files also run with Vite outside the playground using `npm install` and `npm run dev`. Vite configuration applies when running that project with Vite.

## Install GONtainer in another app

Install the browser SDK and the prebuilt playground in your host app.

```sh
npm install gontainer
```

For local development, run `npm ci` and `npm pack` in the GONtainer checkout and install the generated `.tgz` by path in your host app.

### Open the full editor in your Vue app

From the root of your Vite app, copy the installed playground into its static assets. Repeat this step after upgrading GONtainer.

```sh
mkdir -p public/gontainer
cp -R node_modules/gontainer/dist/. public/gontainer/
```

Use this as the host’s `App.vue` to open the source editor, Run button, terminal, build log, and live preview together. The URL follows the host’s Vite base path, including when deployed in a subdirectory.

```vue
<script setup lang="ts">
const playgroundUrl = import.meta.env.BASE_URL + 'gontainer/index.html'
</script>

<template>
  <iframe class="playground" :src="playgroundUrl" title="GONtainer playground"></iframe>
</template>

<style>
body { margin: 0; }
.playground { display: block; width: 100%; height: 100dvh; border: 0; }
</style>
```

Run the host app with `npm run dev`. To supply your own editor and build controls, import the typed SDK from `gontainer`. Its `createPreviewFrame()` helper renders the compiled project output. See the [runtime API](#runtime-api) below.

## Run locally

Use Node.js 22.12 or newer and npm. From the repository root, install the locked dependencies and start Vite.

```sh
npm ci
npm run dev
```

Open the Local URL printed by Vite. After installation, `npm run dev` is the only startup command. To test the production bundle locally, run `npm run build` followed by `npm run preview`.

## Embed in another application

The [text input documentation demo](./docs/) shows a live Vue component and its highlighted source. Its **Playground** tab starts an independent GONtainer project with the same component in `/src/App.vue`. Switching back to **Code** keeps the editing session open. A new page load starts from the published example. Visit `/docs/` on the running demo or follow **Component docs** in the playground.

Run `npm run build` and serve the **entire** `dist/` directory as static files, for example at `/gontainer/` on your site's origin. The full editor, terminal, and preview can be embedded in any HTML page.

```html
<iframe src="/gontainer/" title="Vue playground"
        style="width: 100%; height: 800px; border: 0"></iframe>
```

For your own editor or UI, import the browser SDK from the same directory. Each call creates an independent filesystem and package store. Build again after changing a file. Replace the preview only after a successful build to preserve the running app on compilation errors.

```html
<div id="preview"></div>
<script type="module">
  import { createVueSandbox, createPreviewFrame } from '/gontainer/gontainer.js'

  const project = createVueSandbox()
  const result = project.run('build')
  if (result.ok) {
    document.querySelector('#preview').replaceChildren(createPreviewFrame(result.preview.srcdoc))
  } else {
    console.table(result.diagnostics)
  }
</script>
```

`createVueSandbox(files)` also accepts a custom path-to-source object. `createProject()` returns the default files, and `project.fs.listFiles()` lists the mounted paths. The preview helper creates an iframe with `sandbox="allow-scripts"`. Keep guest code in that iframe. Applications using CSP must allow the sandbox’s inline bootstrap, import map, and data modules in the preview context. The iframe limits origin privileges, while CPU and memory usage depend on the browser.

## Configure the playground layout

Use **Panels** to toggle the editor, preview, terminal, and build log independently. Hidden panels keep their state during the session. Drag the handle between the editor and preview to resize them, or focus it and use the arrow keys. On narrow screens the two panes stack and the handle moves vertically.

The file icon on the left opens or collapses the **Explorer**. Select a project file there to open it in a tab. Click the × beside its filename to close the tab, or press Delete with the tab focused. Closing the active tab selects a neighboring tab. You can close the last tab and still run the project. Reopen any file from the Explorer to resume editing with its changes intact. On narrow screens the explorer starts collapsed to leave room for code.

An embedding app can choose the initial layout in the iframe URL. For example, `/gontainer/index.html?panels=editor,preview&explorer=collapsed` opens only code and preview. Accepted panel names are `editor`, `preview`, `terminal`, and `log`. Omit `panels` to show all four. Readers can change these defaults using the panel controls.

## Create and use a component

1. In the left **Explorer**, click **＋** (New file), enter a name such as `CounterCard`, and click **Create**. With **Add to App.vue** checked, the editor imports the component, registers it when using the Options API, and adds `<CounterCard />` to the app template.
2. Edit the new file and click **Run**. Click a filename tab to switch between the component and `App.vue`. When the tabs exceed the editor width, scroll the tab strip or select the file in the **Explorer**. Edits stay in memory while the page is open.
3. To place the component yourself, uncheck **Add to App.vue** when creating it. In any parent component, use a default import such as `import CounterCard from './CounterCard.vue'`, and use its tag in the template. With a regular script, also register it with `components: { CounterCard }`. Child components can import other local components the same way.

The editor uses VS Code’s Dark+ syntax colors for Vue templates, embedded scripts and styles, and standalone TypeScript. To create a TypeScript module, enter a filename such as `utils.ts` in **New file**. Import its exports using an explicit path such as `import { message } from './utils.ts'`. The highlighting grammars are bundled locally.

## Use script setup

The starter `App.vue` and every new component use `<script setup lang="ts">`. Run transpiles TypeScript in the browser and skips project-wide type checking. Top-level bindings and imported components are available directly in the template.

```vue
<script setup lang="ts">
import { ref } from 'vue'

const count = ref<number>(0)
</script>

<template>
  <button @click="count++">Count is {{ count }}</button>
</template>
```

## Install a package in the playground

In the **Terminal** below the editor, enter `npm install dayjs` (or `npm i dayjs`). Wait for **Ready to import**, then use the package in any component. For example, paste this into a new component and click **Run**.

```vue
<template><p>{{ date }}</p></template>

<script>
import dayjs from 'dayjs'

export default {
  data() {
    return { date: dayjs('2026-03-08').format('MMMM D, YYYY') }
  },
}
</script>
```

A successful install records the resolved version in the project’s `package.json`. The installer fetches browser-ready modules and their statically discoverable JavaScript dependencies during installation. Package code runs inside the existing sandboxed preview. Subsequent builds reuse the modules in memory, including after disconnecting. Reloading the playground resets the project and its packages. Package conversion is provided by [jsDelivr’s ESM service](https://www.jsdelivr.com/?docs=esm).

Use `npm install name@version` to select a version, `npm ls` to list installed packages, and `build` or `npm run build` to update the preview. The terminal also supports `help`, `clear` and Up/Down command history. Import packages by their installed root name. Packages requiring native Node modules, install scripts, computed module paths or additional network assets are outside this browser runtime’s scope.

## Runtime choice

TypeScript keeps the in-memory file map, calls to Vue’s JavaScript compiler and construction of the iframe document in one browser toolchain. Rust compiled to WebAssembly could manage the file map, but invoking Vue and returning the preview would still cross a JavaScript bridge and a fresh checkout would need a Wasm build step. The main cost of this implementation is downloading the bundled compiler up front so every subsequent Run works offline.

## Runtime API

Import `boot` from `gontainer` in a browser app. Each call creates an independent filesystem. The synchronous `mount` replaces its contents, `readFile` reads a path or throws if it is missing, and `writeFile` creates or replaces a file. Each build reads the entry file and follows its static imports through the mounted filesystem. Await `container.install('dayjs')` to install a package before building, and call `container.listPackages()` for the installed versions.

```ts
import { boot, createProject } from 'gontainer'

const container = boot()
const path = '/src/App.vue'
container.mount(createProject())
const source = container.fs.readFile(path)
container.fs.writeFile(path, source.replace('Hello from the container', 'My component'))

const result = container.run('build')
if (result.ok) {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('sandbox', 'allow-scripts')
  iframe.srcdoc = result.preview.srcdoc
  document.body.append(iframe)
} else {
  console.table(result.diagnostics)
}
```

The supported component has an inline template, a JavaScript or TypeScript `<script setup>` or regular script with `export default`, and optional plain CSS. The preview document embeds the compiled template, component script, CSS and Vue runtime using data URLs. Component code executes inside the iframe, whose sandbox grants scripts an opaque origin. Build diagnostics include the filename and compiler message, plus a location when available. They cover compilation errors. Exceptions thrown after the component starts executing belong to the preview.

## Try the recovery flow

1. Click **Run**, then click the counter under “Hello from the container”.
2. Change the heading in the editor and click **Run**. The new preview starts with a fresh counter, and the host keeps its build history.
3. Increment the counter, delete the closing `</h1>` and run again. The log identifies the missing end tag in `/src/App.vue`. The previous heading and count stay visible.
4. Restore the tag and run again. The log records a successful build and the repaired component appears. To try the same sequence offline, stop the local server after loading the production page and keep the tab open.

## Publish to npm from GitHub

Releases are manual. The workflow publishes the version in `package.json` to the public npm registry with the `latest` tag.

1. Once `.github/workflows/publish.yml` is on `master`, sign in as a maintainer of `gontainer` and open the package’s **Settings → Trusted publishing** on npm. Select **GitHub Actions**, enter owner `T0miii`, repository `GONtainer`, and workflow filename `publish.yml`. Leave the environment name blank and enable **Allow npm publish**. The workflow authenticates with a short-lived GitHub OIDC token. [npm trusted publishing guide](https://docs.npmjs.com/trusted-publishers/)
2. Check that `package.json` and `package-lock.json` on `master` contain the intended, unpublished version. For subsequent releases, run `npm version patch --no-git-tag-version` (or use `minor` or `major`), then commit and push both files.
3. In the repository’s **Actions** tab, choose **Publish to npm → Run workflow**, select `master`, and click **Run workflow**. The job installs locked dependencies, builds the playground and SDK, and publishes the resulting archive.
4. After npm finishes processing, run `npm view gontainer@latest version` to verify the released version.
