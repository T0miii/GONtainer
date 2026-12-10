<script setup lang="ts">
import type { BuildEntry } from './useGontainerBuild'
defineProps<{ entries: readonly BuildEntry[] }>()
</script>
<template><section aria-label="Build log"><strong>Build log</strong><div role="log">
  <p v-for="entry in entries" :key="entry.build"><time>{{ entry.time }}</time> {{ entry.failed ? 'ERROR' : 'BUILT' }} {{ entry.text }}</p>
</div></section></template>
<style scoped>
section { padding: .6rem; } [role=log] { max-height: 12rem; overflow: auto; } p { white-space: pre-wrap; overflow-wrap: anywhere; font-family: ui-monospace, monospace; }
</style>
