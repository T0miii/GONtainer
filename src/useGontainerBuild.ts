import { ref, shallowRef, watch, toValue, type MaybeRefOrGetter } from 'vue'
import type { BuildResult, VueSandbox } from './sandbox'

export interface BuildEntry { build: number; time: string; text: string; failed: boolean }

export function useGontainerBuild(sandbox: MaybeRefOrGetter<VueSandbox>) {
  const preview = shallowRef<{ srcdoc: string; revision: number }>()
  const entries = ref<BuildEntry[]>([])
  watch(() => toValue(sandbox), () => { preview.value = undefined; entries.value = [] }, { flush: 'sync' })
  function run(): BuildResult {
    const start = performance.now()
    const result = toValue(sandbox).run('build')
    const build = entries.value.length + 1
    if (result.ok) preview.value = { srcdoc: result.preview.srcdoc, revision: build }
    entries.value.push({ build, failed: !result.ok, time: new Date().toLocaleTimeString('en-GB'),
      text: result.ok ? `Built /index.html in ${Math.round(performance.now() - start)} ms` :
        result.diagnostics.map(d => [d.filename, d.line, d.column].filter(v => v !== undefined).join(':') + '  ' + d.message).join('\n') })
    return result
  }
  return { preview, entries, run }
}
