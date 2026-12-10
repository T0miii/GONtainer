<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, useId, watch } from 'vue'
import type { VueSandbox } from './sandbox'
import SourceEditor from './SourceEditor.vue'
import { useEditorTools, type Problem } from './editor/completions'

const props = withDefaults(defineProps<{ sandbox: VueSandbox; activePath: string; highlight?: boolean; completions?: boolean; problems?: Problem[]; theme?: 'light' | 'dark' | 'system' }>(), { highlight: true, completions: true })
const emit = defineEmits<{ run: []; change: [path: string, contents: string] }>()
const id = useId()
const editor = ref<InstanceType<typeof SourceEditor>>()
defineExpose({ selectRange: (start: number, end: number) => editor.value?.selectRange(start, end) })
const contents = ref<string>()
const session = ref(0)
watch([() => props.sandbox, () => props.activePath], ([sandbox, path], _, cleanup) => {
  function read() {
    contents.value = sandbox.fs.listFiles().includes(path) ? sandbox.fs.readFile(path) : undefined
  }
  session.value++
  read()
  cleanup(sandbox.fs.onChange(changed => { if (!changed || changed === path) read() }))
}, { immediate: true })
const { complete } = useEditorTools(() => {
  const fs = props.sandbox.fs
  return Object.fromEntries(fs.listFiles().filter(path => /\.(vue|[jt]s)$/.test(path)).map(path => [path, fs.readFile(path)]))
}, async () => {
  const { default: WorkerConstructor } = await import('./editor/completions.worker?worker&inline')
  return new WorkerConstructor()
})
function write(text: string) {
  props.sandbox.fs.writeFile(props.activePath, text)
  emit('change', props.activePath, text)
}
const systemDark = ref(false)
let media: MediaQueryList
function updateTheme() { systemDark.value = media.matches }
onMounted(() => {
  media = matchMedia('(prefers-color-scheme: dark)')
  updateTheme()
  media.addEventListener('change', updateTheme)
})
onBeforeUnmount(() => media?.removeEventListener('change', updateTheme))
const dark = computed(() => props.theme === 'dark' || (props.theme !== 'light' && systemDark.value))
</script>

<template>
  <div class="gontainer-editor" :style="{ colorScheme: dark ? 'dark' : 'light' }">
    <SourceEditor ref="editor" v-if="contents !== undefined" :key="session" :instance-id="id" :path="activePath"
      :model-value="contents" :highlight="highlight !== false" :complete="completions === false ? undefined : complete" :problems="problems ?? []" :dark="dark"
      @update:model-value="write" @run="emit('run')" />
    <p v-else role="status">File not found: {{ activePath }}</p>
  </div>
</template>

<style scoped>
.gontainer-editor { display: flex; flex-direction: column; min-width: 0; height: 20rem; }
</style>
