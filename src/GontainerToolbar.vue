<script setup lang="ts">
import { computed, ref } from 'vue'
import EditorActions from './EditorActions.vue'
import { snapshotProject, type SnapshotHandlers } from './snapshot'
import type { VueSandbox } from './sandbox'
import type { ToolbarAction } from './workspaceOptions'

const props = defineProps<SnapshotHandlers & {
  sandbox: VueSandbox
  activePath?: string
  actions?: readonly ToolbarAction[]
}>()
const emit = defineEmits<{ run: []; shared: [url: string]; error: [message: string] }>()
const available = computed(() => (props.actions ?? ['format', 'fork', 'share', 'run']).filter(action =>
  (action !== 'fork' || props.onFork) && (action !== 'share' || props.onShare)))
const forking = ref(false)
const publishing = ref(false)
const formatting = ref(false)
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const link = ref('')
const error = ref('')
const status = ref('')

function report(cause: unknown) {
  error.value = cause instanceof Error ? cause.message : String(cause)
  emit('error', error.value)
  if (!dialog.value?.open) dialog.value?.showModal()
}
async function fork() {
  if (forking.value || !props.onFork) return
  forking.value = true
  try { await props.onFork(snapshotProject(props.sandbox)) }
  catch (cause) { report(cause) }
  finally { forking.value = false }
}
async function share() {
  if (publishing.value || !props.onShare) return
  publishing.value = true
  try {
    const url = await props.onShare(snapshotProject(props.sandbox))
    if (url === undefined) return
    if (!url) throw new Error('The share handler returned an empty link.')
    link.value = new URL(url, location.href).href
    error.value = status.value = ''
    dialog.value?.showModal()
    input.value?.select()
    emit('shared', link.value)
  } catch (cause) { report(cause) }
  finally { publishing.value = false }
}
async function copy() {
  try { await navigator.clipboard.writeText(link.value); status.value = 'Link copied.' }
  catch { input.value?.select(); status.value = 'Copy the selected link using your keyboard.' }
}
async function format() {
  if (!props.activePath || formatting.value) return
  formatting.value = true
  try { await props.sandbox.format(props.activePath) }
  catch (cause) { report(cause) }
  finally { formatting.value = false }
}
</script>
<template>
  <EditorActions :actions="available" :forking="forking" :can-format="!!activePath" :formatting="formatting" :publishing="publishing"
    @run="emit('run')" @fork="fork" @share="share" @format="format" />
  <dialog class="gontainer-dialog" ref="dialog" :aria-label="error ? 'Project action failed' : 'Share this example'" @keydown.stop>
    <header>
      <h2>{{ error ? 'Project action failed' : 'Share this example' }}</h2>
      <form method="dialog"><button>Close</button></form>
    </header>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-else>
      <p>Anyone with this link can open a copy of the current project.</p>
      <input ref="input" :value="link" readonly aria-label="Project snapshot link" @focus="input?.select()">
      <button type="button" @click="copy">Copy link</button> <span role="status">{{ status }}</span>
    </template>
  </dialog>
</template>
<style scoped src="./dialog.css"></style>
<style scoped>
header { display: flex; align-items: baseline; justify-content: space-between; gap: .75rem; }
h2 { margin: 0; font-size: 1.2rem; font-weight: 650; }
p { margin: .8rem 0; }
input {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin-bottom: .75rem;
  padding: .5rem;
  font: .85rem/1.5 var(--gontainer-font-mono, ui-monospace, monospace);
  border: 1px solid var(--gontainer-border, light-dark(#d5d4dd, #43444e));
  border-radius: 4px;
  color: inherit;
  background: var(--gontainer-editor, light-dark(#fff, #16191e));
}
</style>
