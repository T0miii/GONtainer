<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{ paths: string[]; activePath: string }>()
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
        :tabindex="path === activePath ? 0 : -1" aria-controls="editor-panel"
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
.file-tab { flex: none; display: flex; align-items: stretch; padding-right: 3px; border-bottom: 3px solid transparent; color: #c6c3d1; }
.file-tab:hover { background: #383842; }
.file-tab.active { border-color: #b69be9; background: #22232b; color: white; }
.file-tab button { border: 0; background: transparent; color: inherit; cursor: pointer; }
.file-tab [role="tab"] { padding: 0 .35rem 0 .75rem; font: .85rem var(--mono); white-space: nowrap; }
.close-tab { display: grid; place-items: center; align-self: center; width: 24px; height: 24px; padding: 4px; border-radius: 4px; }
.close-tab:hover, .close-tab:focus-visible { background: #514d5c; color: white; }
.close-tab svg { width: 14px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
</style>
