# Changelog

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
