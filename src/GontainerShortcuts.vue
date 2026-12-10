<script setup lang="ts">
import { ref } from 'vue'
const dialog = ref<HTMLDialogElement>()
defineExpose({ open: () => dialog.value?.showModal() })
const shortcut = typeof navigator !== 'undefined' && navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'

const shortcuts = [
  ['Code editor', [
    [shortcut + '+S', 'Run and update the preview'],
    ['Ctrl+Space', 'Show completions'],
    ['↑ / ↓', 'Select a suggestion'],
    ['Enter / Tab', 'Accept the selected suggestion'],
    ['Esc', 'Dismiss suggestions'],
    ['Shift+Alt+F', 'Format the active file'],
  ]],
  ['Playground', [[shortcut + '+Enter', 'Run the project'], ['Esc', 'Close this dialog']]],
  ['File tabs', [['← / →', 'Switch files'], ['Home / End', 'First or last file'], ['Delete / Backspace', 'Close the focused tab']]],
  ['New file', [['Enter', 'Create file'], ['Esc', 'Cancel']]],
  ['Pane divider', [['← / → or ↑ / ↓', 'Resize along the divider axis'], ['Home / End', 'Minimum or maximum editor size']]],
  ['Terminal', [['↑ / ↓', 'Browse command history'], ['Enter', 'Execute command']]],
] as const
</script>
<template>
    <dialog ref="dialog" class="gontainer-dialog" aria-label="Keyboard shortcuts" @keydown.stop>
      <header><h2>Keyboard shortcuts</h2><form method="dialog"><button autofocus>Close</button></form></header>
      <section v-for="[group, rows] in shortcuts" :key="group">
        <h3>{{ group }}</h3>
        <dl><div v-for="[keys, action] in rows" :key="keys"><dt>{{ action }}</dt><dd><kbd>{{ keys }}</kbd></dd></div></dl>
      </section>
    </dialog>
</template>
<style scoped src="./dialog.css"></style>
<style scoped>
header, dl div { display: flex; align-items: baseline; justify-content: space-between; gap: .75rem; }
h2 { margin: 0; font-size: 1.2rem; font-weight: 650; }
h3 { margin: 1rem 0 .25rem; font-size: .9rem; font-weight: 600; color: var(--gontainer-accent, light-dark(#6540ae, #c8a9ff)); }
dl, dd { margin: 0; }
dl div { padding: .2rem 0; font-size: .85rem; }
dd { text-align: end; }
kbd { font-family: var(--gontainer-font-mono, ui-monospace, monospace); }
</style>
