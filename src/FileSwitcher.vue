<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'

const props = defineProps<{ paths: string[]; allPaths: string[]; activePath: string }>()
const emit = defineEmits<{ open: [path: string] }>()

const slot = ref<HTMLElement>()
const tabs = ref<HTMLElement>()
const menu = ref<HTMLSelectElement>()
const menuLabel = ref<HTMLElement>()
const compact = ref(false)
let observer: ResizeObserver | undefined

function activeTab() {
  return tabs.value?.querySelector<HTMLButtonElement>('[aria-selected="true"]')
}

function checkWidth() {
  if (!slot.value || !tabs.value || !menuLabel.value) return
  const needsMenu = tabs.value.offsetWidth + menuLabel.value.offsetWidth > slot.value.clientWidth
  if (needsMenu === compact.value) return
  const hadFocus = slot.value.contains(document.activeElement)
  compact.value = needsMenu
  if (hadFocus) nextTick(() => (needsMenu ? menu.value : activeTab())?.focus())
}

onMounted(() => {
  observer = new ResizeObserver(checkWidth)
  observer.observe(slot.value!)
  observer.observe(tabs.value!)
  checkWidth()
})
onUnmounted(() => observer?.disconnect())

function pickFile(event: Event) {
  const select = event.target as HTMLSelectElement
  emit('open', select.value)
  if (!compact.value) select.value = ''
}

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
  nextTick(() => activeTab()?.focus())
}
</script>

<template>
  <div ref="slot" class="file-switcher">
    <span ref="menuLabel" class="file-menu-width" aria-hidden="true"></span>
    <select ref="menu" :class="{ compact }" aria-label="Project files" :value="compact ? activePath : ''"
      @change="pickFile">
      <option disabled value="">Files</option>
      <option v-for="path in allPaths" :key="path" :value="path">{{ path }}</option>
    </select>
    <div ref="tabs" role="tablist" aria-label="Open files" class="file-tabs" :class="{ concealed: compact }" @keydown="navigate">
      <button v-for="path in paths" :key="path" role="tab" type="button" :title="path"
        :aria-selected="path === activePath" :tabindex="path === activePath ? 0 : -1"
        aria-controls="editor-panel" @click="emit('open', path)">
        {{ path.slice(path.lastIndexOf('/') + 1) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.file-switcher { flex: 1; min-width: 0; align-self: stretch; position: relative; display: flex; align-items: center; overflow: hidden; }
.file-menu-width, select { width: 4.3rem; flex: none; }
.file-menu-width { position: absolute; visibility: hidden; }
select.compact { width: auto; }
.file-tabs { display: flex; align-self: stretch; width: max-content; flex: none; gap: 2px; }
.file-tabs.concealed { position: absolute; visibility: hidden; }
.file-tabs button {
  padding: 0 .7rem; border: 0; border-bottom: 3px solid transparent;
  background: transparent; color: #c6c3d1; font: .85rem var(--mono); white-space: nowrap; cursor: pointer;
}
.file-tabs button:hover { background: #383842; }
.file-tabs button[aria-selected="true"] { border-color: #b69be9; background: #22232b; color: white; }
select { max-width: 100%; color-scheme: dark; font: .86rem var(--mono); color: #eeedf4; background: #2b2c36; }
</style>
