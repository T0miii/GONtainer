<script setup lang="ts">
import EditorRail from './EditorRail.vue'
import { computed, nextTick, ref, useId, watch } from 'vue'
import type { VueSandbox } from './sandbox'
import FileExplorer from './FileExplorer.vue'
import FileSwitcher from './FileSwitcher.vue'
import GontainerEditor from './GontainerEditor.vue'

import GontainerToolbar from './GontainerToolbar.vue'
import GontainerPreview from './GontainerPreview.vue'
import GontainerTerminal from './GontainerTerminal.vue'
import GontainerBuildLog from './GontainerBuildLog.vue'
import GontainerProblems from './GontainerProblems.vue'
import GontainerShortcuts from './GontainerShortcuts.vue'
import PaneDivider from './PaneDivider.vue'
import { useGontainerBuild } from './useGontainerBuild'
import type { ToolbarAction, WorkspacePanel } from './workspaceOptions'
import { createSourceFile } from './sourceFile'
import type { BuildResult } from './sandbox'
import type { Problem } from './editor/completions'

import type { SnapshotHandlers } from './snapshot'

const props = withDefaults(defineProps<SnapshotHandlers & {
  sandbox: VueSandbox
  theme?: 'light' | 'dark' | 'system'
  initialOpenPaths?: string[]
  panels?: readonly WorkspacePanel[]
  toolbar?: boolean
  highlight?: boolean
  completions?: boolean
  initialEditorPercent?: number
  actions?: readonly ToolbarAction[]
  explorer?: boolean
  fileTabs?: boolean
  creatable?: boolean
  shortcuts?: boolean
}>(), { panels: () => ['editor'], toolbar: true, highlight: true, completions: true, initialEditorPercent: 50, explorer: true, fileTabs: true, creatable: true, shortcuts: true })
const emit = defineEmits<{ run: []; built: [result: BuildResult]; shared: [url: string]; error: [message: string]; change: [path: string, contents: string] }>()
const files = ref<string[]>([])
const tabs = ref<string[]>([])
const active = ref('')
const expanded = ref(props.explorer)
watch(() => props.explorer, value => { expanded.value = value })
const root = ref<HTMLElement>()
const id = useId()

const { preview, entries, run: build } = useGontainerBuild(() => props.sandbox)
const managedBuild = computed(() => props.panels.includes('preview') || props.panels.includes('log'))
const ratio = ref(Math.max(20, Math.min(80, props.initialEditorPercent)))
const issues = ref<Problem[]>([])
const editor = ref<InstanceType<typeof GontainerEditor>>()
const shortcutsDialog = ref<InstanceType<typeof GontainerShortcuts>>()
const newFile = ref<HTMLDialogElement>()
const filename = ref('')
const insert = ref(true)
const failure = ref('')
function run() {
  emit('run')
  if (managedBuild.value) emit('built', build())
}
function terminalBuild() {
  emit('run')
  emit('built', build())
  return entries.value[entries.value.length - 1].text
}
async function selectIssue(issue: Problem) {
  open(issue.path)
  await nextTick()
  editor.value?.selectRange(issue.start, issue.end)
}
async function create() {
  try {
    open(await createSourceFile(props.sandbox, filename.value, insert.value))
    newFile.value?.close()
  } catch (error) { failure.value = String(error) }
}
function beginCreate() {
  filename.value = failure.value = ''
  insert.value = true
  newFile.value?.showModal()
}
async function keydown(event: KeyboardEvent) {
  if (event.defaultPrevented || (event.target as Element)?.closest('dialog')) return
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); run() }
  if (active.value && props.panels.includes('editor') && event.shiftKey && event.altKey && event.code === 'KeyF') {
    event.preventDefault()
    try { await props.sandbox.format(active.value) } catch (cause) { emit('error', String(cause)) }
  }
}

function reset() {
  issues.value = []
  files.value = props.sandbox.fs.listFiles()
  const initial = props.initialOpenPaths ?? ['/src/App.vue']
  tabs.value = [...new Set(initial.filter(path => files.value.includes(path)))]
  if (!tabs.value.length && files.value.length) tabs.value.push(files.value[0])
  active.value = tabs.value[0] ?? ''
}
watch(() => props.sandbox, (sandbox, _, cleanup) => {
  reset()
  cleanup(sandbox.fs.onChange(path => {
    if (path === undefined) reset()
    else if (!files.value.includes(path)) files.value.push(path)
  }))
}, { immediate: true })

function open(path: string) {
  if (!files.value.includes(path)) return
  if (!tabs.value.includes(path)) tabs.value.push(path)
  active.value = path
}
defineExpose({ openFile: open, closeFile: close, run })
async function close(path: string) {
  const index = tabs.value.indexOf(path)
  if (index < 0) return
  tabs.value.splice(index, 1)
  if (active.value === path) active.value = tabs.value[index] ?? tabs.value[index - 1] ?? ''
  await nextTick()
  root.value?.querySelector<HTMLButtonElement>(active.value ? '[aria-selected="true"]' : 'button[aria-expanded]')?.focus()
}
</script>

<template>
  <div ref="root" class="gontainer-workspace" @keydown="keydown" :data-theme="theme">
    <GontainerShortcuts v-if="shortcuts" ref="shortcutsDialog" />
    <dialog v-if="creatable" ref="newFile" aria-label="New file">
      <form @submit.prevent="create">
        <label>File name <input v-model="filename" autofocus required placeholder="CounterCard.vue or utils.ts"></label>
        <label v-if="!/[.][jt]s$/.test(filename)"><input v-model="insert" type="checkbox"> Add to App.vue</label>
        <p v-if="failure" role="alert">{{ failure }}</p>
        <button type="submit">Create</button> <button type="button" @click="newFile?.close()">Cancel</button>
      </form>
    </dialog>
    <div v-if="panels.includes('editor') || panels.includes('preview')" class="work-row" :class="{ split: panels.includes('editor') && panels.includes('preview') }">
      <div class="source" :id="id + '-source'" v-if="panels.includes('editor')" :style="{flexGrow: ratio}">
        <EditorRail :expanded="expanded" :explorer-id="id + '-explorer'" :shortcuts="shortcuts"
          @toggle="expanded = !expanded" @shortcuts="shortcutsDialog?.open()" />
        <FileExplorer v-show="expanded" :id="id + '-explorer'" :paths="files" :active-path="active" :creatable="creatable" @open="open" @create="beginCreate" />
        <div class="column">
          <div class="bar">
            <FileSwitcher v-if="fileTabs" :paths="tabs" :active-path="active" :panel-id="id + '-panel'" @open="open" @close="close" />
            <GontainerToolbar v-if="toolbar" :sandbox="sandbox" :active-path="active" :actions="actions"
              :on-fork="onFork" :on-share="onShare"
              @run="run" @shared="url => emit('shared', url)" @error="message => emit('error', message)" />
          </div>
          <div :id="id + '-panel'" class="panel" role="tabpanel" :aria-label="active || 'Editor'">
            <GontainerEditor ref="editor" :highlight="highlight" :completions="completions" :problems="panels.includes('problems') ? issues.filter(i => i.path === active) : []" v-if="active" :sandbox="sandbox" :active-path="active" :theme="theme"
              @run="run" @change="(path, text) => emit('change', path, text)" />
            <p v-else>Open a file from the explorer.</p>
          </div>
        </div>
      </div>
      <PaneDivider v-if="panels.includes('editor') && panels.includes('preview')" v-model="ratio" :controls="id + '-source ' + id + '-preview'" />
      <div v-if="panels.includes('preview')" :id="id + '-preview'" class="preview" :style="{flexGrow: 100-ratio}"><GontainerPreview :preview="preview" /></div>
    </div>
    <GontainerToolbar v-if="toolbar && !panels.includes('editor')" :sandbox="sandbox" :active-path="active" :actions="actions"
          :on-fork="onFork" :on-share="onShare"
          @run="run" @shared="url => emit('shared', url)" @error="message => emit('error', message)" />
    <GontainerProblems v-if="panels.includes('problems')" :sandbox="sandbox" @validated="value => issues = value" @select="selectIssue" />
    <GontainerTerminal v-if="panels.includes('terminal')" :sandbox="sandbox" :build="terminalBuild" />
    <GontainerBuildLog v-if="panels.includes('log')" :entries="entries" />
  </div>
</template>

<style scoped>
.gontainer-workspace { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; border: 1px solid var(--gontainer-border, light-dark(#d5d4dd, #43444e)); color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); background: var(--gontainer-surface, light-dark(#fff, #202128)); }
.gontainer-workspace { color-scheme: light; border-radius: 10px; }
.gontainer-workspace[data-theme="dark"] { color-scheme: dark; }
@media (prefers-color-scheme: dark) {
  .gontainer-workspace:not([data-theme="light"]) { color-scheme: dark; }
}
.explorer { max-width: 36%; }
.column { container: editor-column / inline-size; }
.column, .panel { display: flex; flex-direction: column; flex: 1; min-height: 0; min-width: 0; }
.panel > .gontainer-editor { flex: 1; min-height: 0; }
.panel p { margin: auto; padding: 1rem; }
.bar { display: flex; align-items: stretch; min-height: 3rem; background: var(--gontainer-toolbar, light-dark(#f1f1f4, #292a32)); }
.work-row { display: flex; min-width: 0; }
.work-row { height: var(--gontainer-work-height, 24rem); }
.source,.preview { display: flex; min-width: 0; min-height: 0; flex-basis: 0; }
.preview { overflow: auto; }

@media (max-width:760px) {
  .work-row.split { flex-direction: column; height: var(--gontainer-work-height, 36rem); }

}
</style>
