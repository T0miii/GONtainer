<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { entry } from './runtime'
import type { VueSandbox } from './sandbox'
import { openDraft, publishFork } from './forks'
import SourceEditor from './SourceEditor.vue'
import { useEditorTools, type Problem } from './editor/completions'
import FileSwitcher from './FileSwitcher.vue'
import FileExplorer from './FileExplorer.vue'
import PaneDivider from './PaneDivider.vue'
import Terminal from './Terminal.vue'
import { addToApp, newComponent } from './addComponent'

const props = defineProps<{ runtime: VueSandbox; inputExample: boolean; shared: boolean; notice: string }>()
const runtime = props.runtime
const shareDialog = ref<HTMLDialogElement>()
const shareInput = ref<HTMLInputElement>()
const shareLink = ref('')
const shareStatus = ref('')
const shareError = ref('')
const publishing = ref(false)
function snapshot() {
  shareError.value = ''
  const files = Object.fromEntries(runtime.fs.listFiles().map(path => [path, runtime.fs.readFile(path)]))
  return { files, packages: runtime.listPackages() }
}
function fork() {
  try {
    openDraft(snapshot())
  } catch (error) {
    shareError.value = String(error)
  }
}
async function share() {
  if (publishing.value) return
  publishing.value = true
  try {
    shareLink.value = await publishFork(snapshot())
    shareStatus.value = ''
    shareDialog.value?.showModal()
    shareInput.value?.select()
  } catch (error) {
    shareError.value = String(error)
  } finally {
    publishing.value = false
  }
}
async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareLink.value)
    shareStatus.value = 'Link copied.'
  } catch {
    shareInput.value?.focus()
    shareInput.value?.select()
    shareStatus.value = 'Copy the selected link using your keyboard.'
  }
}
const paths = ref(runtime.fs.listFiles())
const { complete, validate } = useEditorTools(() => Object.fromEntries(
  paths.value.filter(path => /\.(vue|[jt]s)$/.test(path)).map(path => [path, runtime.fs.readFile(path)]),
))
const openPaths = ref([entry])
const activePath = ref(entry)
const source = ref(runtime.fs.readFile(entry))
watch(source, value => runtime.fs.writeFile(activePath.value, value), { flush: 'sync' })
const creating = ref(false)
const nameInput = ref<HTMLInputElement>()
const componentName = ref('')
const insertInApp = ref(true)
const createError = ref('')

const panelNames = { editor: 'Editor', preview: 'Preview', terminal: 'Terminal', log: 'Build log' } as const
type Panel = keyof typeof panelNames
const allPanels = Object.keys(panelNames) as Panel[]
const options = new URLSearchParams(location.search)
const requested = options.get('panels')?.split(',').map(name => name.trim())
const selected = allPanels.filter(panel => requested?.includes(panel))
const visible = ref(new Set(selected.length || options.get('panels') === '' ? selected : allPanels))
const editorPercent = ref(50)
const explorerOpen = ref(options.has('explorer') ? options.get('explorer') !== 'collapsed' : window.innerWidth >= 1050)
const editorPane = ref<HTMLElement>()
function togglePanel(panel: Panel) {
  if (visible.value.has(panel)) visible.value.delete(panel)
  else visible.value.add(panel)
}
function closeNarrowExplorer() {
  const explorer = editorPane.value?.querySelector('#file-explorer')
  if (explorer && getComputedStyle(explorer).position === 'absolute') explorerOpen.value = false
}
function pickFromExplorer(path: string) {
  openFile(path)
  closeNarrowExplorer()
}
async function install(...specs: string[]) {
  const installed = await runtime.install(...specs)
  if (activePath.value === '/package.json') source.value = runtime.fs.readFile(activePath.value)
  validationRevision.value++
  return installed
}

const validationRevision = ref(0)
const problems = ref<Problem[]>([])
const checking = ref(true)
const validationFailure = ref('')
watch([source, paths, validationRevision, () => visible.value.has('editor')], (_, __, onCleanup) => {
  if (!visible.value.has('editor')) return
  checking.value = true
  validationFailure.value = ''
  let current = true
  const timer = setTimeout(async () => {
    const packages = runtime.listPackages().map(spec => spec.slice(0, spec.lastIndexOf('@')))
    const [types, lint] = await Promise.allSettled([validate(packages), runtime.lint()])
    if (!current) return
    const next = types.status === 'fulfilled' ? types.value : []
    if (lint.status === 'fulfilled') {
      next.push(...lint.value.issues.map(issue => ({ ...issue, origin: 'Oxlint ' + issue.code })))
    }
    problems.value = next.sort((a, b) => a.path.localeCompare(b.path) || a.start - b.start)
    validationFailure.value = [types, lint].flatMap(result => result.status === 'rejected' ? [String(result.reason)] : []).join(' · ')
    checking.value = false
  }, 350)
  onCleanup(() => { current = false; clearTimeout(timer) })
}, { immediate: true, deep: true })

function locationOf(path: string, offset: number) {
  const lines = runtime.fs.readFile(path).slice(0, offset).split('\n')
  return path + ':' + lines.length + ':' + (lines[lines.length - 1].length + 1)
}
async function goToProblem(problem: Problem) {
  openFile(problem.path)
  await nextTick()
  editor.value?.selectRange(problem.start, problem.end)
}
async function lintFiles(path?: string, fix = false): Promise<string> {
  const { changed, issues } = await runtime.lint(path, fix)
  if (changed.length) {
    if (changed.includes(activePath.value)) source.value = runtime.fs.readFile(activePath.value)
    validationRevision.value++
    return 'Fixed ' + changed.join(', ') + '\n' + await lintFiles(path)
  }
  return issues.map(i => locationOf(i.path, i.start) + '  ' + i.code + '  ' + i.message).join('\n') || 'No Oxlint warnings.'
}

const formatting = ref(false)
const formatStatus = ref('')
watch([activePath, source], () => { formatStatus.value = '' }, { flush: 'sync' })

async function formatFiles(path?: string) {
  if (formatting.value) throw new Error('Formatting is already in progress.')
  formatting.value = true
  try {
    const changed = await runtime.format(path)
    if (changed.includes(activePath.value)) source.value = runtime.fs.readFile(activePath.value)
    if (!changed.length) return 'Already formatted.'
    validationRevision.value++
    return 'Formatted ' + changed.join(', ')
  } finally {
    formatting.value = false
  }
}

async function formatActiveFile() {
  const path = activePath.value
  if (!path || formatting.value) return
  let message: string
  try {
    message = await formatFiles(path)
  } catch (error) {
    message = error instanceof Error ? error.message : String(error)
  }
  if (activePath.value === path) formatStatus.value = message
}

function openFile(path: string) {
  if (path === activePath.value) return
  if (!openPaths.value.includes(path)) openPaths.value.push(path)
  activePath.value = path
  source.value = runtime.fs.readFile(path)
}

function closeFile(path: string) {
  const index = openPaths.value.indexOf(path)
  if (index < 0) return
  openPaths.value.splice(index, 1)
  if (path === activePath.value) {
    const neighbor = openPaths.value[index] ?? openPaths.value[index - 1]
    if (neighbor) openFile(neighbor)
    else activePath.value = ''
  }
  nextTick(() => editorPane.value?.querySelector<HTMLButtonElement>(
    activePath.value ? '[role="tab"][aria-selected="true"]' : '.explorer-rail button',
  )?.focus({ preventScroll: true }))
}

function showCreate() {
  closeNarrowExplorer()
  componentName.value = createError.value = ''
  insertInApp.value = true
  creating.value = true
  nextTick(() => nameInput.value?.focus())
}

const isModule = computed(() => /\.[jt]s$/.test(componentName.value.trim()))

function createFile() {
  const name = componentName.value.trim().replace(/\.vue$/, '')
  const path = isModule.value ? `/src/${name}` : `/src/${name}.vue`
  const validName = isModule.value ? /^[A-Za-z][\w-]*\.[jt]s$/ : /^[A-Z][A-Za-z0-9]*$/
  if (!validName.test(name)) {
    createError.value = 'Use a Vue component name like CounterCard or a module filename like utils.js or utils.ts.'
    return
  }
  if (paths.value.includes(path)) {
    createError.value = `${path} already exists.`
    return
  }
  try {
    if (!isModule.value && insertInApp.value) {
      const updated = addToApp(runtime.fs.readFile(entry), name)
      runtime.fs.writeFile(entry, updated)
    }
  } catch (error) {
    createError.value = error instanceof Error ? error.message : String(error)
    return
  }
  const annotation = path.endsWith('.ts') ? ': string' : ''
  runtime.fs.writeFile(path, isModule.value ? `export const message${annotation} = 'Hello'\n` : newComponent(name))
  paths.value.push(path)
  openPaths.value.push(path)
  activePath.value = path
  source.value = runtime.fs.readFile(path)
  creating.value = false
  nextTick(() => editor.value?.focus())
}
const editor = ref<InstanceType<typeof SourceEditor>>()
const logPanel = ref<HTMLElement>()
const srcdoc = ref('')
const revision = ref(0)
const logs = ref<{ build: number; time: string; text: string; failed: boolean }[]>([])
let buildNumber = 0

function run() {
  const started = performance.now()
  const result = runtime.run('build')
  const build = ++buildNumber
  const time = new Date().toLocaleTimeString('en-GB')
  let text: string
  if (result.ok) {
    srcdoc.value = result.preview.srcdoc
    revision.value = build
    text = `Built /index.html in ${Math.round(performance.now() - started)} ms`
  } else {
    text = result.diagnostics.map(d => {
      const location = [d.filename, d.line, d.column].filter(part => part !== undefined).join(':')
      return `${location}  ${d.message}`
    }).join('\n')
  }
  logs.value.push({ build, time, text, failed: !result.ok })
  nextTick(() => logPanel.value?.scrollTo(0, logPanel.value.scrollHeight))
  return text
}

const shortcut = navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'
const shortcutDialog = ref<HTMLDialogElement>()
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
function handleShortcut(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    run()
  }
}

run()
</script>

<template>
  <div class="app" @keydown="handleShortcut">
    <dialog ref="shortcutDialog" class="shortcut-dialog" aria-labelledby="shortcuts-title" @keydown.stop>
      <header><h2 id="shortcuts-title">Keyboard shortcuts</h2><form method="dialog"><button autofocus>Close</button></form></header>
      <section v-for="[group, rows] in shortcuts" :key="group">
        <h3>{{ group }}</h3>
        <dl><div v-for="[keys, action] in rows" :key="keys"><dt>{{ action }}</dt><dd><kbd>{{ keys }}</kbd></dd></div></dl>
      </section>
    </dialog>
    <dialog ref="shareDialog" class="shortcut-dialog share-dialog" aria-labelledby="share-title" @keydown.stop>
      <header><h2 id="share-title">Share this example</h2><form method="dialog"><button autofocus>Close</button></form></header>
      <p>Anyone with this link can open and edit a copy of the current project files.</p>
      <input ref="shareInput" :value="shareLink" readonly aria-label="Project snapshot link" @focus="shareInput?.select()">
      <button type="button" @click="copyLink">Copy link</button>
      <span role="status">{{ shareStatus }}</span>
    </dialog>
    <header class="masthead">
      <div class="brand"><img class="brandmark" src="./assets/gontainer.svg" width="32" height="32" alt="">GONtainer</div>
      <span class="brand-divider"></span><span class="product">Playground</span>
      <a v-if="!inputExample" class="docs-link" href="./docs/">Component docs</a>
      <span class="ready"><i></i>Vue project ready</span>
    </header>

    <main class="workspace">
      <div class="intro">
        <div><h1>{{ shared ? 'Forked playground' : inputExample ? 'Text input playground' : 'Component playground' }}</h1><p>Edit your Vue project and run it in the browser.</p></div>
        <div class="project-actions">
          <button type="button" title="Open an editable copy in a new tab" @click="fork">Fork</button>
          <button type="button" :disabled="publishing" title="Save a snapshot and get a shareable link" @click="share">{{ publishing ? 'Sharing…' : 'Share' }}</button>
          <button class="run" @click="run"><span class="play" aria-hidden="true">▶</span>Run <kbd>{{ shortcut }} ↵</kbd></button>
        </div>
      </div>

      <p v-if="shareError || notice" role="alert">{{ shareError || notice }}</p>
      <div class="panel-choices" role="group" aria-label="Visible panels">
        <span>Panels</span>
        <button v-for="panel in allPanels" :key="panel" type="button" :aria-pressed="visible.has(panel)"
          @click="togglePanel(panel)">{{ panelNames[panel] }}</button>
      </div>
      <div v-if="!visible.size" class="empty-panes">Choose a panel above to show it.</div>
      <div class="panes" :style="{ '--editor-share': editorPercent, '--preview-share': 100 - editorPercent }">
        <div v-show="visible.has('editor') || visible.has('preview')" class="work-row"
          :class="{ split: visible.has('editor') && visible.has('preview') }">
          <section v-show="visible.has('editor')" id="source-pane" ref="editorPane" class="pane editor-pane"
            @keydown.alt.shift.f.prevent="formatActiveFile" aria-label="Source editor">
            <div class="explorer-rail">
              <button type="button" aria-label="File explorer" :title="explorerOpen ? 'Collapse explorer' : 'Expand explorer'"
                aria-controls="file-explorer" :aria-expanded="explorerOpen" @click="explorerOpen = !explorerOpen">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h7l4 4v11H8zM15 3v5h4M5 7H3v14h11v-1"/></svg>
              </button>
              <button type="button" class="shortcut-trigger" title="Keyboard shortcuts" aria-label="Keyboard shortcuts"
                aria-haspopup="dialog" @click="shortcutDialog?.showModal()">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M5 9h2m2 0h2m2 0h2m2 0h2M5 12h2m2 0h2m2 0h2m2 0h2M7 15h10"/></svg>
              </button>
            </div>
            <FileExplorer v-show="explorerOpen" :paths="paths" :active-path="activePath" @open="pickFromExplorer" @create="showCreate" />
            <div class="editor-column">
              <div v-if="openPaths.length" class="panel-head dark">
                <FileSwitcher :paths="openPaths" :active-path="activePath" @open="openFile" @close="closeFile" />
                <button class="format-file" type="button" title="Format active file (Shift+Alt+F)"
                  :disabled="formatting" @click="formatActiveFile">{{ formatting ? 'Formatting…' : 'Format' }}</button>
              </div>
              <form v-if="creating" class="create-file" @submit.prevent="createFile" @keydown.esc="creating = false">
                <label for="component-name">File name</label>
                <div class="name-row">
                  <input id="component-name" ref="nameInput" v-model="componentName" placeholder="CounterCard.vue or utils.ts" autocomplete="off" @input="createError = ''">
                  <button type="submit">Create</button>
                  <button type="button" @click="creating = false">Cancel</button>
                </div>
                <label v-if="!isModule"><input v-model="insertInApp" type="checkbox"> Add to App.vue</label>
                <p v-if="createError" role="alert">{{ createError }}</p>
              </form>
              <p v-if="formatStatus" class="format-status" role="status">{{ formatStatus }}</p>
              <SourceEditor v-if="activePath" :key="activePath" ref="editor" v-model="source" :path="activePath" :complete="complete" @run="run" :problems="checking ? [] : problems.filter(p => p.path === activePath)" />
              <p v-else class="empty-editor">Open a file from the Explorer to edit it.</p>
              <details class="problems" open>
                <summary>Problems <span role="status">{{ checking ? 'Checking…' : validationFailure ? 'Check incomplete' : problems.length }}</span></summary>
                <p v-if="validationFailure" role="alert">{{ validationFailure }}</p>
                <ul v-if="problems.length && !checking">
                  <li v-for="(problem, index) in problems" :key="index">
                    <button type="button" @click="goToProblem(problem)">
                      <strong>{{ locationOf(problem.path, problem.start) }}</strong> {{ problem.message }}
                      <small>{{ problem.origin }}</small>
                    </button>
                  </li>
                </ul>
              </details>
            </div>
          </section>
          <PaneDivider v-if="visible.has('editor') && visible.has('preview')" v-model="editorPercent" />
          <section v-show="visible.has('preview')" id="preview-pane" class="pane preview-pane" aria-labelledby="preview-title">
            <div class="panel-head">
              <h2 id="preview-title"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8m-4-3v3"/></svg>Preview</h2>
              <span v-if="revision" class="meta">Build {{ String(revision).padStart(3, '0') }}</span>
            </div>
            <iframe v-if="revision" :key="revision" :srcdoc="srcdoc" title="Component preview" sandbox="allow-scripts"></iframe>
          </section>
        </div>

        <div v-show="visible.has('terminal') || visible.has('log')" class="tools-row">
          <Terminal v-show="visible.has('terminal')" :install="install" :list-packages="runtime.listPackages" :build="run" :format="formatFiles" :lint="lintFiles" />
          <section v-show="visible.has('log')" class="console" aria-labelledby="log-title">
            <div class="panel-head">
              <h2 id="log-title"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 6 6 6-6 6m8 0h8"/></svg>Build log</h2>
              <span class="meta">{{ logs.length }} {{ logs.length === 1 ? 'entry' : 'entries' }}</span>
            </div>
            <div ref="logPanel" class="log-list" role="log" aria-live="polite">
              <div v-for="line in logs" :key="line.build" class="log-line" :class="{ failed: line.failed }">
                <time>{{ line.time }}</time><strong>{{ line.failed ? 'ERROR' : 'BUILT' }}</strong><span>{{ line.text }}</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  </div>
</template>
