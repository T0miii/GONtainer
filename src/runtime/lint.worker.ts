import { File, OpenFile, WASI } from '@bjorn3/browser_wasi_shim'
import wasmUrl from '../assets/oxlint/oxlint.wasm?url'
import { parse } from 'vue/compiler-sfc'
import type { LintRequest, LintIssue, LintResult } from './lint'

let modulePromise: Promise<WebAssembly.Module> | undefined
const encoder = new TextEncoder()
const decoder = new TextDecoder()
const cache = new Map<string, { source: string; result: LintResult }>()

async function checkScript(path: string, source: string, fix: boolean, vue: boolean) {
  modulePromise ??= fetch(wasmUrl).then(async response => {
    if (!response.ok) throw new Error('Could not load the bundled Oxlint engine.')
    return WebAssembly.compile(await response.arrayBuffer())
  }).catch(error => { modulePromise = undefined; throw error })
  const output = new File([])
  const errors = new File([])
  const wasi = new WASI(['oxlint', path, fix ? 'fix' : 'check', vue ? 'vue' : 'module'], [],
    [new File(encoder.encode(source)), output, errors].map(file => new OpenFile(file)))
  const instance = await WebAssembly.instantiate(await modulePromise, { wasi_snapshot_preview1: wasi.wasiImport })
  const status = wasi.start(instance as Parameters<typeof wasi.start>[0])
  if (status !== 0) throw new Error(decoder.decode(errors.data) || 'Oxlint failed.')
  const result: { issues: LintIssue[]; text: string; invalid?: boolean } = JSON.parse(decoder.decode(output.data))
  if (fix && result.invalid) throw new Error('Correct the syntax error before formatting.')
  return result
}

async function checkFile(path: string, source: string, fix: boolean): Promise<LintResult> {
  const cached = cache.get(path)
  if (!fix && cached?.source === source) return cached.result
  let text = source
  const issues: LintIssue[] = []
  if (path.endsWith('.vue')) {
    const { descriptor, errors } = parse(source, { filename: path, sourceMap: false })
    if (fix && errors.length) throw errors[0]
    const blocks = [descriptor.scriptSetup, descriptor.script].filter(block => block !== null)
    for (const block of blocks.sort((a, b) => b.loc.start.offset - a.loc.start.offset)) {
      if (block.src || !['js', 'ts'].includes(block.lang || 'js')) continue
      const result = await checkScript(path + '.' + (block.lang || 'js'), block.content, fix, true)
      const base = block.loc.start.offset
      for (const issue of result.issues) issues.push({ ...issue, start: base + issue.start, end: base + issue.end })
      if (fix) text = text.slice(0, base) + result.text + text.slice(block.loc.end.offset)
    }
  } else {
    const result = await checkScript(path, source, fix, false)
    issues.push(...result.issues)
    text = result.text
  }
  const result = { path, text, issues }
  if (!fix) {
    if (cache.size >= 100) cache.delete(cache.keys().next().value!)
    cache.set(path, { source, result })
  }
  return result
}
self.onmessage = async ({ data }: MessageEvent<LintRequest>) => {
  const results: LintResult[] = []
  for (const [path, source] of Object.entries(data.files)) {
    try {
      results.push(await checkFile(path, source, data.fix))
    } catch (error) {
      self.postMessage({ id: data.id, error: path + ': ' + (error instanceof Error ? error.message : String(error)) })
      return
    }
  }
  self.postMessage({ id: data.id, results })
}
