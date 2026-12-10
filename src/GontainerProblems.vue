<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useEditorTools, type Problem } from './editor/completions'
import type { VueSandbox } from './sandbox'
const props = defineProps<{ sandbox: VueSandbox }>()
const emit = defineEmits<{ select: [problem: Problem]; validated: [problems: Problem[]] }>()
const issues = ref<Problem[]>([])
const status = ref('')
const ready = ref(false)
onMounted(() => { ready.value = true })
const { validate } = useEditorTools(() => {
  const fs = props.sandbox.fs
  return Object.fromEntries(fs.listFiles().filter(path => /\.(vue|[jt]s)$/.test(path)).map(path => [path, fs.readFile(path)]))
}, async () => new (await import('./editor/completions.worker?worker&inline')).default())
watch([() => props.sandbox, ready], ([sandbox, mounted], _, cleanup) => {
  if (!mounted) return
  let revision = 0
  let timer: ReturnType<typeof setTimeout>
  function schedule() {
    const current = ++revision
    clearTimeout(timer)
    status.value = 'Checking…'
    timer = setTimeout(async () => {
      try {
        const [types, lint] = await Promise.all([validate(sandbox.listPackages().map(s => s.slice(0, s.lastIndexOf('@')))), sandbox.lint()])
        if (revision !== current) return
        issues.value = [...types, ...lint.issues.map(i => ({ ...i, origin: 'Oxlint ' + i.code }))]
        emit('validated', issues.value)
        status.value = String(issues.value.length)
      } catch (error) { if (revision === current) status.value = String(error) }
    }, 350)
  }
  schedule()
  const unsubscribe = sandbox.fs.onChange(schedule)
  cleanup(() => { revision++; clearTimeout(timer); unsubscribe() })
}, { immediate: true })
</script>
<template><details open><summary>Problems <span role="status">{{ status }}</span></summary>
  <button v-for="(issue,i) in issues" :key="i" type="button" @click="emit('select', issue)">{{ issue.path }} · {{ issue.message }}</button>
</details></template>
<style scoped>details { max-height: 10rem; overflow: auto; } summary, button { cursor: pointer; } button { display: block; text-align: left; }</style>
