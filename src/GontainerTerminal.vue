<script setup lang="ts">
import Terminal from './Terminal.vue'
import type { VueSandbox } from './sandbox'
const props = defineProps<{ sandbox: VueSandbox; build?: () => string }>()
function build() {
  if (props.build) return props.build()
  const result = props.sandbox.run('build')
  return result.ok ? 'Built /index.html' : result.diagnostics.map(d => d.filename + '  ' + d.message).join('\n')
}
async function format(path?: string) {
  const changed = await props.sandbox.format(path)
  return changed.length ? 'Formatted ' + changed.join(', ') : 'Already formatted.'
}
async function lint(path?: string, fix = false) {
  const { issues, changed } = await props.sandbox.lint(path, fix)
  return [...changed.map(file => 'Fixed ' + file), ...issues.map(i => i.path + '  ' + i.code + '  ' + i.message)].join('\n') || 'No Oxlint warnings.'
}
</script>
<template><Terminal :install="sandbox.install" :list-packages="sandbox.listPackages" :build="build" :lint="lint" :format="format" /></template>
