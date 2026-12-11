<p align="center">
  <img src="./src/assets/gontainer.svg" width="80" height="80" alt="GONtainer’s black-haired box logo">
</p>

<h1 align="center">GONtainer</h1>

<p align="center">
  <a href="https://github.com/T0miii/GONtainer/actions/workflows/validation.yml"><img src="https://github.com/T0miii/GONtainer/actions/workflows/validation.yml/badge.svg?branch=master" alt="Validation status"></a>
  <a href="https://github.com/T0miii/GONtainer/actions/workflows/security.yml"><img src="https://github.com/T0miii/GONtainer/actions/workflows/security.yml/badge.svg?branch=master" alt="Security status"></a>
  <a href="https://sonarcloud.io/dashboard?id=T0miii_GONtainer"><img src="https://sonarcloud.io/api/project_badges/measure?project=T0miii_GONtainer&amp;metric=alert_status" alt="SonarQube quality gate"></a>
  <a href="https://sonarcloud.io/dashboard?id=T0miii_GONtainer"><img src="https://sonarcloud.io/api/project_badges/measure?project=T0miii_GONtainer&amp;metric=coverage" alt="SonarQube overall coverage"></a>
</p>

<p align="center">An embeddable Vue 3 and TypeScript playground that runs entirely in the browser.</p>

<p align="center">
  <a href="https://t0miii.github.io/GONtainer/">Live playground</a> ·
  <a href="https://t0miii.github.io/GONtainer/docs/">Component demo</a> ·
  <a href="#open-the-full-editor-in-your-vue-app">Embed the editor</a> ·
  <a href="#configure-the-playground-layout">Workspace controls</a> ·
  <a href="#runtime-api">Use the SDK</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="./CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/T0miii/GONtainer/releases">Releases</a> ·
  <a href="https://www.npmjs.com/package/gontainer">npm</a>
</p>

![Text input demo with the file explorer, App.vue and TextInput.vue tabs, Format, Fork, Share and Run actions, and the interactive preview below the editor.](./docs/images/playground.jpg)

Give readers a working copy of the Vue example they’re reading. They can open `App.vue`, change a value, and click **Run** to see it in the preview. If an edit breaks the template, the build log points to the error and the last working preview stays on screen.

Each playground opens with its own in-memory project. The browser compiler follows the TypeScript entry in `index.html` and resolves imports from the project’s files. The same starter files also run with Vite outside the playground using `npm install` and `npm run dev`. Vite configuration applies when running that project with Vite.

## Install GONtainer in another app

Install the browser SDK and the prebuilt playground in your host app.

```sh
npm install gontainer
```

For local development, run `npm ci` and `npm pack` in the GONtainer checkout and install the generated `.tgz` by path in your host app.

### Embed an editor with file navigation

Use `GontainerWorkspace` from `gontainer/editor` to get the playground's collapsible file explorer, closable tabs, and source editor together. Pass the sandbox that your page uses to build the preview. The workspace discovers mounted files, opens files from the sidebar, and keeps edits when tabs close. Run and Format appear beside the file tabs. Register fork and share handlers to add those actions. On narrow editor columns, Run stays visible and the other actions move into **More editor actions**. The default editor-only layout emits `run` for the host to build its preview.

```vue
<script setup lang="ts">
import { GontainerWorkspace } from 'gontainer/editor'
import 'gontainer/editor.css'
import type { VueSandbox } from 'gontainer'

defineProps<{ sandbox: VueSandbox }>()
const emit = defineEmits<{ run: [] }>()
</script>

<template>
  <GontainerWorkspace :sandbox="sandbox"
    :initial-open-paths="['/src/App.vue', '/src/TextInput.vue']"
    @run="emit('run')" />
</template>
```

Mount the component after the sandbox is ready. The first initial tab is active. The default opens `/src/App.vue` when available. `theme`, `change`, and `run` work as on the standalone editor below. Put the example's CSS in the mounted Vue component's plain `<style>` block so the build includes it in the isolated preview.

For a custom layout, import the same navigation components separately from `gontainer/editor`:

| Component | Props | Events |
| --- | --- | --- |
| `GontainerFileExplorer` | `paths` (project file paths), `activePath`, optional `creatable` to show the new-file button | `open(path)`, `create()` |
| `GontainerFileTabs` | `paths` (open tabs in order), `activePath`, optional `panelId` for the controlled editor panel | `open(path)`, `close(path)` |

### Configure the workspace and reuse its parts

For a self-contained example, select the panels you need. With a preview or build log enabled, the workspace builds the sandbox on Run and emits `built(result)`. The preview keeps the last successful build if compilation fails. With the default editor-only layout, connect `@run` to the host's existing build handler.

```vue
<GontainerWorkspace
  :sandbox="project"
  :panels="['editor', 'preview', 'problems', 'terminal', 'log']"
  :actions="['run', 'format', 'fork', 'share']"
  @fork="forkExample"
  @share="shareExample"
  theme="dark"
/>
```

| Workspace option | Behavior |
| --- | --- |
| `panels` | Select `editor`, `preview`, `terminal`, `log`, and `problems`. Defaults to `['editor']`. |
| `actions`, `toolbar` | Choose which actions appear, or hide the toolbar. Fork and Share appear when the host supplies their handlers. |
| `explorer`, `fileTabs`, `initialOpenPaths` | Start the explorer expanded or collapsed, show or hide tabs, and choose the initial files. The workspace ref exposes `openFile(path)`, `closeFile(path)`, and `run()`. |
| `creatable`, `shortcuts` | Show the new-file control and keyboard shortcut reference. Both default to true. |
| `highlight`, `completions` | Toggle syntax highlighting and completion suggestions independently. Both default to true. |
| `theme`, `initialEditorPercent` | Select light, dark or system colors, and set the initial split percentage (20–80, default 50). Set `--gontainer-work-height` for a custom row height. |
| `onFork`, `onShare` | Host callbacks receive a detached project snapshot. Listen to `shared(url)` or `error(message)` for feedback. |

### Host-managed forks and sharing

Both `GontainerWorkspace` and `GontainerToolbar` accept `@fork` and `@share` listeners (equivalently, `:on-fork` and `:on-share` callback props). Each click supplies a fresh `ProjectSnapshot` containing all mounted file contents and installed package versions. The host chooses how to persist it, who may access it, the identifier format, and the URL. Fork handles opening the copy. Share can return a URL for GONtainer's copy-link dialog, or return nothing and present its own UI. A rejected promise reports an action error.

For example, a Nuxt app can use its own server route for both actions:

```ts
import type { ProjectSnapshot } from 'gontainer/snapshot'

async function shareExample(snapshot: ProjectSnapshot) {
  const { id } = await $fetch<{ id: string }>('/api/forks', { method: 'POST', body: snapshot })
  return new URL('/forks/' + encodeURIComponent(id), location.origin).href
}
async function forkExample(snapshot: ProjectSnapshot) {
  await navigateTo(await shareExample(snapshot), { external: true })
}
```

Wire the callbacks to the same sandbox the reader is editing.

```vue
<GontainerWorkspace :sandbox="sandbox" @fork="forkExample" @share="shareExample" />
```

On the receiving page, fetch the saved data from your application and pass the restored sandbox into the workspace. Assign the new instance after restoration succeeds so a failed load preserves the user's current session.

```ts
const { restoreProject } = await import('gontainer')
const data = await $fetch('/api/forks/' + encodeURIComponent(id))
project.value = await restoreProject(data)
```

SQLite and PostgreSQL can store the same JSON payload. Database drivers, schema, credentials, limits and migrations belong in the host app. A server handler can import `parseSnapshot` from `gontainer/snapshot` to validate the payload without loading Vue or the compiler. To migrate an existing embedded workspace, replace `playground-url` and `snapshot-endpoint` with the two handlers above. The standalone demo still reads its existing fragment links.

Import the following independent exports from `gontainer/editor` and their styles from `gontainer/editor.css` to build your own layout:

| Export | Host integration |
| --- | --- |
| `GontainerToolbar` | Pass `sandbox`, `activePath`, and optionally `actions`, `onFork`, and `onShare`. Listen to `run` to build. |
| `useGontainerBuild(() => sandbox)` | Returns `run()`, reactive `preview` and `entries`. A failed run preserves the last working preview. |
| `GontainerPreview`, `GontainerBuildLog` | Bind `:preview` and `:entries` from the build composable. The preview uses an opaque-origin iframe. |
| `GontainerTerminal` | Pass `sandbox`. Supply `build: () => string` to connect its build command to your own preview and log. |
| `GontainerProblems` | Pass `sandbox` for live Vue, TypeScript, and Oxlint diagnostics. Listen to `validated(issues)` or `select(issue)` and pass active-file issues to the editor's `problems` prop. |
| `GontainerPaneDivider`, `GontainerShortcuts` | Bind the divider percentage with `v-model` between flex panes. Open the shortcut dialog through its ref's `open()` method. |
| `createSourceFile(sandbox, name, insertInApp?)` | Create a Vue component or JS/TS module and receive its path asynchronously. |
| `snapshotProject`, `parseSnapshot` | Capture or validate a snapshot. Use `restoreProject` from the browser SDK to restore files and installed packages. |

### Embed just the source editor in Vue or Nuxt

Use the named `GontainerEditor` export from `gontainer/editor` with Vue 3.5 or later. Import its scoped stylesheet once. Pass your existing sandbox and a mounted file path. The component reads the active file, writes edits directly to the sandbox, and uses the project's Vue, JavaScript and TypeScript files for completions. Your page owns the file picker, Run button and preview.

```vue
<script setup lang="ts">
import { GontainerEditor } from 'gontainer/editor'
import 'gontainer/editor.css'
import type { VueSandbox } from 'gontainer'

const props = defineProps<{ sandbox: VueSandbox; activePath: string }>()
const emit = defineEmits<{ preview: [html: string]; error: [message: string] }>()
function run() {
  const result = props.sandbox.run('build')
  if (result.ok) emit('preview', result.preview.srcdoc)
  else emit('error', result.diagnostics.map(d => d.message).join('\n'))
}
</script>

<template>
  <GontainerEditor :sandbox="sandbox" :active-path="activePath" @run="run" />
  <button @click="run">Run</button>
</template>
```

Mount the component once your browser sandbox is available. Render successful output in an iframe with `sandbox="allow-scripts"`. Ctrl+S or Cmd+S emits `run`. To observe edits, listen to `change(path, contents)`. Switching the path reloads that file, and external writes to the active file update the editor. Set `theme="light"` or `theme="dark"` to match the host; the default follows the system. The editor inherits the host's `--gontainer-*` colors. Set the component's height in your page CSS to fit its layout. Completions use a bundled worker and require `worker-src blob:` if the host sets a restrictive Content Security Policy.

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

The [text input documentation demo](https://t0miii.github.io/GONtainer/docs/) shows a live Vue component and its highlighted source. Its **Playground** tab starts an independent GONtainer project with `App.vue` importing the documented `TextInput.vue`. The page composes `GontainerWorkspace` and `GontainerPreview` to place the editable files above the live result. Switching back to **Code** keeps the editing session open. A new page load starts from the published example. Visit `/docs/` on the running demo or follow **Component docs** in the playground.

Run `npm run build` and serve the **entire** `dist/` directory as static files, for example at `/gontainer/` on your site's origin. The full editor, terminal, and preview can be embedded in any HTML page.

```html
<iframe src="/gontainer/" title="Vue playground"
        style="width: 100%; height: 800px; border: 0"></iframe>
```

Inside an iframe, the playground automatically hides its masthead and introduction. Use `?embed=true` to preview this layout in a standalone tab or `?embed=false` to show the full page in a frame. Run stays on the editor toolbar. Format, Fork, and Share move into **More editor actions** as the editor column narrows. Hiding the editor moves the actions to the panel controls.

### Match the host theme

Set `?theme=light`, `?theme=dark`, or `?theme=system` (default). The Theme selector updates the workspace and syntax highlighting in place. The example inside the preview controls its own styles.

For a same-origin embed, send a theme message on the iframe's load event and again whenever the host theme changes. Pass the resolved colors from the host element so scoped Nuxt UI variables work across the iframe boundary. This updates an open editing session without navigating the frame.

```ts
function syncTheme(frame: HTMLIFrameElement, mode: 'light' | 'dark') {
  const host = getComputedStyle(frame)
  frame.contentWindow?.postMessage({
    type: 'gontainer:theme',
    mode,
    colors: {
      accent: host.getPropertyValue('--ui-primary').trim(),
      background: host.getPropertyValue('--ui-bg').trim(),
      text: host.getPropertyValue('--ui-text').trim(),
    },
  }, location.origin)
}
```

Color keys map to CSS properties inside the playground, for example `accent` sets `--gontainer-accent`. Supported keys are `background`, `surface`, `editor`, `toolbar`, `text`, `muted`, `border`, `accent`, and `on-accent` (the Run button label). Send `null` for a color to restore its default.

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

The editor uses VS Code’s Dark+ syntax colors for Vue templates, embedded scripts and styles, and standalone JavaScript and TypeScript. To create a module, enter a filename such as `utils.js` or `utils.ts` in **New file**. Import its exports using an explicit path such as `import { message } from './utils.ts'`. The highlighting grammars are bundled locally.

### Format code

Click **Format** in the editor tab bar or press **Shift+Alt+F** to format the active file. In the playground terminal, run `oxfmt` for the whole project or `oxfmt src/App.vue` for one file. An embedded SDK client can call `await container.format(path)` and receives the paths that changed. Omit the path to format the project. A formatting error identifies the file and keeps the original sources intact.

Format first applies safe Oxlint fixes to scripts, such as simplifying `import { ref as ref }` to `import { ref }`. The playground then uses the Oxc formatter through `@wasm-fmt/oxc_fmt` for JavaScript, TypeScript, and Vue script blocks, and uses Prettier standalone for Vue markup, CSS, HTML, and JSON. Formatter assets load on first use from the playground's own build.

### Live validation and Oxlint

**Problems** updates as you type. Click a diagnostic to open its file and select the affected code. Vue Language Tools (Volar) and TypeScript check scripts, template expressions and bindings across mounted files, including props passed to child components. The Vue compiler reports malformed templates. Validation runs separately from the preview, so you can correct an error while the last build stays interactive.

The sandbox runs Oxlint 1.96.0 in a browser worker using a bundled, single-threaded WebAssembly build. Try `oxlint`, `oxlint src/App.vue`, or `oxlint --fix src/main.ts` in the playground terminal. The SDK equivalent is `await container.lint(path, fix)`. It returns changed paths and lint issues with UTF-16 offsets. The browser uses Oxlint’s default correctness rules for scripts and disables unused-variable checks in Vue script blocks because bindings can be read by the template. Third-party packages installed in the playground currently have untyped imports.

The prebuilt Oxlint module adds about 2.8 MB gzipped and ships with the playground. Only maintainers rebuilding it need Rust. Run `bash scripts/oxlint/build.sh` to regenerate the module from pinned upstream source.

### Editor IntelliSense

Type in a Vue, JavaScript, or TypeScript file to see completions at the caret, or press **Ctrl+Space** to request them. Use **↑/↓** to select, **Tab** or **Enter** to insert, and **Escape** to dismiss. You can also click a suggestion. Completions and live diagnostics share a browser worker with the bundled TypeScript language service.

In a script, type a Vue API such as `ref` or `computed` and choose **Auto-import · vue**. Accepting the suggestion inserts the symbol and adds it to a named import from `vue`.

Inside a parent template, type `:` on an imported child component to see its props, or `@` to see its events. For example, a child declaring `defineProps<{ displayName: string }>()` and `defineEmits<{ select: [id: number] }>()` offers `:display-name` and `@select`. Completions use current in-memory files and also recognize JavaScript runtime declarations, Options API registrations, and model update events. Installed third-party packages currently supply runtime modules only.

## Use script setup

The starter `App.vue` and every new component open with `<script setup lang="ts">`, followed by `<template>` and then `<style>`. Run transpiles TypeScript in the browser while Problems reports type errors independently. Top-level bindings and imported components are available directly in the template.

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
<script>
import dayjs from 'dayjs'

export default {
  data() {
    return { date: dayjs('2026-03-08').format('MMMM D, YYYY') }
  },
}
</script>

<template><p>{{ date }}</p></template>
```

A successful install records the resolved version in the project’s `package.json`. The installer fetches browser-ready modules and their statically discoverable JavaScript dependencies during installation. Package code runs inside the existing sandboxed preview. Subsequent builds reuse the modules in memory, including after disconnecting. Reloading the playground resets the project and its packages. Package conversion is provided by [jsDelivr’s ESM service](https://www.jsdelivr.com/?docs=esm).

Use `npm install name@version` to select a version, `npm ls` to list installed packages, and `build` or `npm run build` to update the preview. The terminal also supports `help`, `clear` and Up/Down command history. Import packages by their installed root name. Packages requiring native Node modules, install scripts, computed module paths or additional network assets are outside this browser runtime’s scope.

## Runtime choice

TypeScript keeps the in-memory file map, calls to Vue’s JavaScript compiler and construction of the iframe document in one browser toolchain. Rust powers the bundled WebAssembly linter and script formatter, where it lets the sandbox reuse Oxc’s own implementations. Shipping these engines and the Vue compiler increases the download size and keeps fresh checkouts runnable with Node and npm alone.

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

## Releases and registries

Install `gontainer` from npm with `npm install gontainer`. The same build is available to repository collaborators as `@t0miii/gontainer` on GitHub Packages. To use that registry, add `@t0miii:registry=https://npm.pkg.github.com` to your consuming project's `.npmrc`, authenticate with a GitHub token that has `read:packages`, then run `npm install @t0miii/gontainer`. Use the scoped name in imports and in the `node_modules` copy path above when installing from GitHub.

Each [GitHub Release](https://github.com/T0miii/GONtainer/releases) has a version tag, notes from the [changelog](./CHANGELOG.md), both installable archives, and `SHA256SUMS`. To check downloaded archives, place all three files in one directory and run `sha256sum --check SHA256SUMS`.

### Publish a version

1. For the first release, configure the npm package’s **Settings → Trusted publishing → GitHub Actions** with owner `T0miii`, repository `GONtainer` and workflow `publish.yml`. Leave the environment blank and enable **Allow npm publish**. GitHub Packages uses the workflow's repository token. [npm trusted publishing guide](https://docs.npmjs.com/trusted-publishers/)
2. Run `npm version patch --no-git-tag-version` (or use `minor` or `major`), add a `## x.y.z` entry to `CHANGELOG.md`, and push the manifest, lockfile, and changelog to `master`.
3. Open [Release GONtainer](https://github.com/T0miii/GONtainer/actions/workflows/publish.yml), choose **Run workflow** on `master`, and follow the npm and GitHub jobs. Both use archives from one build. The GitHub job creates the scoped package and tagged release independently of npm approval.
4. Check `npm view gontainer@latest version` and the repository’s **Releases** and **Packages** sections. If one destination failed, fix its configuration and choose **Re-run failed jobs** on the original run to reuse the same build. The publish steps check the checksum of any existing package version before accepting it as complete.

### Share a reproduction from the standalone playground

Open the playground in a documentation example and choose **Fork** to open an independent copy in a new tab. Edit its files, run the example, then choose **Share → Copy link** and paste the link into a ticket. Each link captures the current files and installed package versions. Later edits need a new link. Preview interactions restart when the link opens, so include the steps to reproduce the interaction in the ticket.

Fork keeps a private copy in the new tab. Share uploads an immutable snapshot (up to 512 KiB) and returns a short link such as `/#fork=2b60c985-be74-4cee-b3ff-141ded46de37`. Anyone with the link can read its files. Previous compressed links still open. Installed packages are fetched again when a recipient opens the link.

**Hosting short links.** The standalone demo’s Vite dev and preview servers include an example snapshot API and store snapshots in the ignored `.gontainer-snapshots/` directory. Links created on localhost work on the same machine. To share across devices, use a publicly reachable playground and snapshot service.

For GitHub Pages, run `npm run snapshots` from the demo repository on a Node host with persistent storage. Set `SNAPSHOT_DIR` to a persistent directory and `PLAYGROUND_ORIGIN` to the playground origin (for this repo, `https://t0miii.github.io`). The service listens on `127.0.0.1:8787` by default, configurable with `HOST` and `PORT`. Put it behind HTTPS with request rate limits and a storage quota. Set the GitHub Actions repository variable `VITE_SNAPSHOT_API` to its full endpoint, such as `https://snapshots.example.com/api/forks`, then rerun the Pages workflow. For same-origin hosting, proxy `/api/forks` and its subpaths to the service. Back up the snapshot directory to keep ticket links working.

## Repository checks

Validation type-checks and builds the library and runs the editor tests against the bundled workers. Security tests the standalone snapshot API and audits the lockfile, including development dependencies. High and critical npm advisories fail the check. Both workflows run on pull requests and pushes to master. The security workflow also runs weekly.

### SonarQube Cloud

GONtainer has a [public SonarQube Cloud project](https://sonarcloud.io/dashboard?id=T0miii_GONtainer) in organization `t0miii`. The dashboard tracks security vulnerabilities, hotspots for review, maintainability and coverage.

1. In SonarQube Cloud, connect the GitHub organization, grant the SonarQube Cloud GitHub App access to this repository, and select **Analyze new project** to import it if needed. Use the existing public project key `T0miii_GONtainer` and the free offering for public repositories. [Sonar plans](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans)
2. Choose GitHub Actions as the analysis method and turn off **Automatic Analysis** under **Administration → Analysis Method**. Create a token with **Execute Analysis** access for this project. Save it only as the GitHub Actions repository secret `SONAR_TOKEN` under **Settings → Secrets and variables → Actions**.
3. Keep the **Sonar way** profiles and quality gate, and confirm the project's new-code definition. After merging the workflow, run **SonarQube Analysis** on `master` to establish the baseline. Subsequent pushes and same-repository pull requests targeting `master` trigger scans. Fork and Dependabot pull requests skip the secret-bearing job. The GitHub App supplies PR decoration when available on the organization's plan.
4. Initially leave Sonar checks optional in the branch ruleset. Scan failures appear in Actions. To enforce the gate later, require the **SonarQube Cloud Quality Gate** check emitted by the GitHub App in the ruleset for `master`. Confirm the exact check name on an analyzed PR and account for fork PRs that skip analysis before requiring it.

Run `npm test` for the Vitest suite or `npm run test:coverage` for V8 coverage and the Sonar LCOV report (`coverage/lcov.info`). The coverage command enforces an 80% minimum for lines, branches, statements and functions. Tests exercise the Vue UI in jsdom, the compiler and editor workers, snapshot storage, and the bundled formatters. Validation also runs the existing regression tests against production-built workers. Sonar computes its overall percentage from covered lines and conditions across its analysis scope.

## License

GONtainer is distributed under the [MIT License](./LICENSE).
