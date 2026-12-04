<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { entry } from './runtime'
import { createVueSandbox } from './sandbox'
import SourceEditor from './SourceEditor.vue'
import FileSwitcher from './FileSwitcher.vue'
import Terminal from './Terminal.vue'
import { addToApp, newComponent } from './addComponent'

const props = defineProps<{ files: Record<string, string>; inputExample: boolean }>()
const runtime = createVueSandbox(props.files)
const paths = ref(runtime.fs.listFiles())
const openPaths = ref([entry])
const activePath = ref(entry)
const source = ref(runtime.fs.readFile(entry))
watch(source, value => runtime.fs.writeFile(activePath.value, value), { flush: 'sync' })
const creating = ref(false)
const nameInput = ref<HTMLInputElement>()
const componentName = ref('')
const insertInApp = ref(true)
const createError = ref('')

async function install(...specs: string[]) {
  const installed = await runtime.install(...specs)
  if (activePath.value === '/package.json') source.value = runtime.fs.readFile(activePath.value)
  return installed
}

function openFile(path: string) {
  if (path === activePath.value) return
  if (!openPaths.value.includes(path)) openPaths.value.push(path)
  activePath.value = path
  source.value = runtime.fs.readFile(path)
}

function showCreate() {
  componentName.value = createError.value = ''
  insertInApp.value = true
  creating.value = true
  nextTick(() => nameInput.value?.focus())
}

const isModule = computed(() => componentName.value.trim().endsWith('.ts'))

function createFile() {
  const name = componentName.value.trim().replace(/\.vue$/, '')
  const path = isModule.value ? `/src/${name}` : `/src/${name}.vue`
  const validName = isModule.value ? /^[A-Za-z][\w-]*\.ts$/ : /^[A-Z][A-Za-z0-9]*$/
  if (!validName.test(name)) {
    createError.value = 'Use a Vue component name like CounterCard or a TypeScript filename like utils.ts.'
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
  runtime.fs.writeFile(path, isModule.value ? "export const message: string = 'Hello'\n" : newComponent(name))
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
    <header class="masthead">
      <div class="brand"><img class="brandmark" src="./assets/gontainer.svg" width="32" height="32" alt="">GONtainer</div>
      <span class="brand-divider"></span><span class="product">Playground</span>
      <a v-if="!inputExample" class="docs-link" href="./docs/">Component docs</a>
      <span class="ready"><i></i>Vue project ready</span>
    </header>

    <main class="workspace">
      <div class="intro">
        <div><h1>{{ inputExample ? 'Text input playground' : 'Component playground' }}</h1><p>Edit your Vue project and run it in the browser.</p></div>
        <button class="run" @click="run"><span class="play" aria-hidden="true">▶</span>Run <kbd>{{ shortcut }} ↵</kbd></button>
      </div>

      <div class="panes">
        <section class="pane editor-pane" aria-label="Source editor">
          <div class="panel-head dark">
            <FileSwitcher :paths="openPaths" :all-paths="paths" :active-path="activePath" @open="openFile" />
            <button type="button" class="new-file" :aria-expanded="creating" @click="creating ? creating = false : showCreate()">+ New file</button>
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
          <SourceEditor :key="activePath" ref="editor" v-model="source" :path="activePath" />
        </section>

        <Terminal :install="install" :list-packages="runtime.listPackages" :build="run" />

        <section class="pane preview-pane" aria-labelledby="preview-title">
          <div class="panel-head">
            <h2 id="preview-title"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8m-4-3v3"/></svg>Preview</h2>
            <span v-if="revision" class="meta">Build {{ String(revision).padStart(3, '0') }}</span>
          </div>
          <iframe v-if="revision" :key="revision" :srcdoc="srcdoc" title="Component preview" sandbox="allow-scripts"></iframe>
        </section>

        <section class="console" aria-labelledby="log-title">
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
    </main>
  </div>
</template>
