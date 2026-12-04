<script setup lang="ts">
import { onMounted, ref } from 'vue'
import TextInput from './TextInput.vue'
import example from './TextInput.vue?raw'
import logo from '../assets/gontainer.svg'
import './docs.css'

const tabs = ['Code', 'Playground'] as const
type Tab = typeof tabs[number]
const active = ref<Tab>('Code')
const started = ref(false)
const markup = ref('')

// Highlight only the bundled, read-only example. User edits live inside the playground.
onMounted(async () => {
  const engine = await (await import('../highlight')).highlighter
  markup.value = engine.codeToHtml(example, { lang: 'vue', theme: 'dark-plus' })
})

function select(tab: Tab) {
  active.value = tab
  if (tab === 'Playground') started.value = true
}

function navigate(event: KeyboardEvent) {
  let tab: Tab
  if (event.key === 'Home') tab = 'Code'
  else if (event.key === 'End') tab = 'Playground'
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') tab = active.value === 'Code' ? 'Playground' : 'Code'
  else return
  event.preventDefault()
  select(tab)
  document.getElementById('tab-' + tab)?.focus()
}
</script>

<template>
  <header class="docs-header">
    <div class="topbar">
      <a class="wordmark" href="../"><img :src="logo" width="31" height="31" alt="">GONtainer</a>
      <span class="division">Docs</span>
      <a class="open-link" href="../">Standalone playground <span aria-hidden="true">↗</span></a>
    </div>
  </header>
  <div class="docs-layout">
    <nav class="library" aria-label="Component documentation">
      <p class="nav-title">Components</p>
      <span class="group-title">Form controls</span>
      <a class="current" href="#overview" aria-current="page"><span aria-hidden="true">T<span class="caret">|</span></span>Text input</a>
    </nav>
    <main>
      <div class="crumb">Components <span>/</span> Form controls</div>
      <h1 id="overview">Text input</h1>
      <p class="lede">A single-line text field with a label and a live character count.</p>
      <section id="example" aria-labelledby="example-heading">
        <h2 id="example-heading">Basic example</h2>
        <div class="example-card">
          <div class="demo-stage">
            <TextInput />
          </div>
          <div class="source-bar">
            <div class="view-tabs" role="tablist" aria-label="Example view" @keydown="navigate">
              <button v-for="tab in tabs" :id="'tab-' + tab" :key="tab" type="button" role="tab"
                :aria-selected="active === tab" :aria-controls="'panel-' + tab" :tabindex="active === tab ? 0 : -1"
                @click="select(tab)">
                <span aria-hidden="true">{{ tab === 'Code' ? '‹/›' : '▷' }}</span> {{ tab }}
              </button>
            </div>
            <span v-if="active === 'Code'" class="filename">App.vue</span>
          </div>
          <div v-show="active === 'Code'" id="panel-Code" role="tabpanel" aria-labelledby="tab-Code" tabindex="0" class="code-view">
            <div v-if="markup" v-html="markup"></div>
            <pre v-else><code>{{ example }}</code></pre>
          </div>
          <div v-show="active === 'Playground'" id="panel-Playground" role="tabpanel" aria-labelledby="tab-Playground">
            <iframe v-if="started" src="../?example=text-input" title="Text input playground"></iframe>
          </div>
        </div>
      </section>
      <section id="usage" aria-labelledby="usage-heading">
        <h2 id="usage-heading">Usage</h2>
        <p>Type a display name to update the count. The input binds to <code>name</code> with <code>v-model</code>. To try a different character limit, open the Playground tab, change <code>limit</code> in <code>App.vue</code>, and click <strong>Run</strong>.</p>
      </section>
    </main>
    <nav class="outline" aria-label="On this page">
      <p class="nav-title">On this page</p>
      <a href="#example">Basic example</a>
      <a href="#usage">Usage</a>
    </nav>
  </div>
</template>
