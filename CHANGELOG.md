# Changelog

## 0.5.0

- Embed a Vue workspace with file navigation and closable tabs, or compose your own layout from the editor, toolbar, preview, terminal, build log and other exports in `gontainer/editor`.
- Configure panels, toolbar actions and theme variables to fit your documentation. The embedded playground hides its page header and keeps Run within reach on narrow layouts.
- Handle Fork and Share in your app. Both callbacks receive the mounted files and installed package versions. Validate saved projects on the server with `gontainer/snapshot` and reopen them in the browser with `restoreProject()`.

Try the [live playground](https://t0miii.github.io/GONtainer/) or open the [text input documentation example](https://t0miii.github.io/GONtainer/docs/).

## 0.4.0

- Fork a documentation example into a separate tab and edit it independently. Share an immutable snapshot of its files and installed package versions with a short link for a ticket.
- Run the included snapshot service for a hosted playground, or try sharing locally with the dev or preview server. Existing compressed fork links still open.
- Press Ctrl+S or Cmd+S in the editor to run the project and refresh its preview. Open Keyboard shortcuts at the bottom of the editor for the full list.

## 0.3.0

- Get Vue, JavaScript and TypeScript completions as you type. Accept a Vue API such as `ref` to insert its import, or type `:` and `@` on a custom component to see its props and events.
- Find Vue template errors, TypeScript errors and Oxlint warnings before running a build. Select an entry in **Problems** to jump to the affected code, including prop bindings across component files.
- Use **Format** or **Shift+Alt+F** to apply safe Oxlint fixes and format the active file. Run `oxlint`, `oxlint --fix` or `oxfmt` in the playground terminal, or call `lint()` and `format()` through the browser SDK.
- Create and import local JavaScript modules alongside TypeScript files. The starter and new Vue components put `<script setup lang="ts">` first, followed by the template and styles.

## 0.2.1

- Ship the changelog with the SDK so installed packages include their release history.
- Distribute the same playground build on npm and GitHub Packages. Each tagged GitHub Release includes both archives and their SHA-256 checksums.

## 0.2.0

- Drag the divider to resize the source editor and preview. Focus it and use the arrow keys to resize with the keyboard, including when the panes stack on narrow screens.
- Show or hide the editor, preview, terminal, and build log independently. Set the initial layout of an embedded playground with the `panels` and `explorer` URL parameters.
- Open files from the collapsible Explorer on the left. Close a tab with × or Delete and reopen it later with your edits intact.
- Try these controls in the text input documentation demo, which opens an editable copy of the example.

## 0.1.0

- Embed a Vue playground or use the browser SDK to mount files in memory, compile Vue and TypeScript, and render the result in a sandboxed iframe.
- Edit multiple components with syntax highlighting, use `<script setup lang="ts">`, and install browser-compatible packages from the playground terminal.
- Inspect filename-specific build errors while the last successful preview stays interactive.
