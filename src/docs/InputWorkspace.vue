<script setup lang="ts">
import { computed } from 'vue'
import { GontainerWorkspace, GontainerPreview, useGontainerBuild } from '../editor'
import { createVueSandbox } from '../sandbox'
import { openDraft, publishFork } from '../forks'
import app from './InputExample.vue?raw'
import component from './TextInput.vue?raw'

const sandbox = createVueSandbox({ '/src/App.vue': app, '/src/TextInput.vue': component })
const { preview, entries, run } = useGontainerBuild(sandbox)
const latest = computed(() => entries.value.at(-1))
const standalone = new URL('../', document.baseURI).href
run()
</script>

<template>
  <div class="input-workspace">
    <GontainerWorkspace :sandbox="sandbox" theme="dark"
      :initial-open-paths="['/src/App.vue', '/src/TextInput.vue']"
      :on-fork="snapshot => openDraft(snapshot, standalone)"
      :on-share="snapshot => publishFork(snapshot, standalone)" @run="run" />
    <pre v-if="latest?.failed" role="alert">{{ latest.text }}</pre>
    <div class="input-preview"><GontainerPreview :preview="preview" /></div>
  </div>
</template>

<style scoped>
.input-workspace { display: grid; gap: 12px; padding: 12px; }
.input-preview { height: 13rem; overflow: hidden; border: 1px solid var(--line); border-radius: 10px; }
pre { white-space: pre-wrap; color: #ffb4a9; }
</style>
