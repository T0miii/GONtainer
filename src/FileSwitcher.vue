<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{ paths: string[]; activePath: string; panelId?: string }>()
const emit = defineEmits<{ open: [path: string]; close: [path: string] }>()
const tabs = ref<HTMLElement>()

watch(() => props.activePath, () => {
  const active = tabs.value?.querySelector<HTMLElement>('.file-tab.active')
  if (active && tabs.value) {
    const distance = active.offsetLeft - tabs.value.scrollLeft
    if (distance < 0) tabs.value.scrollLeft += distance
    else if (distance + active.offsetWidth > tabs.value.clientWidth) {
      tabs.value.scrollLeft += distance + active.offsetWidth - tabs.value.clientWidth
    }
  }
}, { flush: 'post' })

function navigate(event: KeyboardEvent) {
  const count = props.paths.length
  const index = props.paths.indexOf(props.activePath)
  let target: number
  switch (event.key) {
    case 'ArrowLeft': target = (index - 1 + count) % count; break
    case 'ArrowRight': target = (index + 1) % count; break
    case 'Home': target = 0; break
    case 'End': target = count - 1; break
    default: return
  }
  event.preventDefault()
  emit('open', props.paths[target])
  nextTick(() => tabs.value?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus())
}
</script>
<template>
  <div ref="tabs" role="tablist" aria-label="Open files" class="file-tabs">
    <div v-for="path in paths" :key="path" role="presentation" class="file-tab" :class="{ active: path === activePath }">
      <button role="tab" type="button" :title="path" :aria-selected="path === activePath"
        :tabindex="path === activePath ? 0 : -1" :aria-controls="path === activePath ? panelId : undefined"
        @click="emit('open', path)" @keydown="navigate" @keydown.delete.prevent="emit('close', path)">
        {{ path.slice(path.lastIndexOf('/') + 1) }}
      </button>
      <button type="button" class="close-tab" :title="'Close ' + path" :aria-label="'Close ' + path"
        :tabindex="path === activePath ? 0 : -1" @click="emit('close', path)">
        <svg aria-hidden="true" viewBox="0 0 16 16"><path d="m4 4 8 8m0-8-8 8"/></svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.file-tabs { flex: 1; min-width: 0; display: flex; align-self: stretch; position: relative; overflow-x: auto; scrollbar-width: thin; }
.file-tab { flex: none; display: flex; align-items: stretch; padding-right: 3px; border-bottom: 3px solid transparent; color: var(--gontainer-muted, light-dark(#605e68, #bdbbc8)); }
.file-tab:hover { background: var(--selected, color-mix(in srgb, var(--gontainer-accent, #926bd1) 18%, transparent)); }
.file-tab.active { border-color: var(--gontainer-accent, light-dark(#6540ae, #c8a9ff)); background: var(--gontainer-surface, light-dark(#fff, #202128)); color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); }
.file-tab button { border: 0; background: transparent; color: inherit; cursor: pointer; }
.file-tab [role="tab"] { padding: 0 .35rem 0 .75rem; font: .85rem var(--gontainer-font-mono, var(--mono, ui-monospace, monospace)); white-space: nowrap; }
.close-tab { display: grid; place-items: center; align-self: center; width: 24px; height: 24px; padding: 4px; border-radius: 4px; }
.close-tab:hover, .close-tab:focus-visible { background: var(--selected, color-mix(in srgb, var(--gontainer-accent, #926bd1) 18%, transparent)); color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); }
.close-tab svg { width: 14px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
</style>
