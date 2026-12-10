<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ paths: string[]; activePath: string; creatable?: boolean }>()
defineEmits<{ open: [path: string]; create: [] }>()

const folders = computed(() => {
  const groups = new Map<string, string[]>()
  for (const path of props.paths) {
    const folder = path.slice(1, path.lastIndexOf('/'))
    if (!groups.has(folder)) groups.set(folder, [])
    groups.get(folder)!.push(path)
  }
  return [...groups].sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b))
})
</script>
<template>
  <nav class="explorer" aria-label="File explorer">
    <header><strong>Explorer</strong><button v-if="creatable" type="button" aria-label="New file" title="New file" @click="$emit('create')">＋</button></header>
    <div v-for="[folder, files] in folders" :key="folder" class="group">
      <div v-if="folder" class="folder">{{ folder }}/</div>
      <button v-for="path in files" :key="path" type="button" :title="path" class="file"
        :class="{ nested: folder }" :aria-current="path === activePath ? 'true' : undefined"
        @click="$emit('open', path)">{{ path.slice(path.lastIndexOf('/') + 1) }}</button>
    </div>
  </nav>
</template>
<style scoped>
.explorer { flex: none; width: 154px; overflow: auto; background: var(--gontainer-surface, light-dark(#fff, #202128)); color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); border-right: 1px solid var(--gontainer-border, light-dark(#d5d4dd, #43444e)); }
header { height: 48px; display: flex; align-items: center; justify-content: space-between; padding: 0 8px 0 12px; }
strong, .folder { font-size: .79rem; }
button { border: 0; color: inherit; background: transparent; cursor: pointer; }
header button { font-size: 1.15rem; }
.folder { color: var(--gontainer-muted, light-dark(#605e68, #bdbbc8)); padding: .3rem .8rem; }
.group { padding-bottom: .45rem; }
.file { display: block; text-align: left; width: 100%; padding: 5px 10px; white-space: nowrap; font: .78rem var(--gontainer-font-mono, var(--mono, ui-monospace, monospace)); }
.nested { padding-left: 22px; }
button:hover { background: var(--selected, color-mix(in srgb, var(--gontainer-accent, #926bd1) 18%, transparent)); }
.file[aria-current] { background: var(--selected, color-mix(in srgb, var(--gontainer-accent, #926bd1) 18%, transparent)); color: var(--gontainer-accent, light-dark(#6540ae, #c8a9ff)); box-shadow: inset 2px 0 var(--gontainer-accent, light-dark(#6540ae, #c8a9ff)); }
</style>
