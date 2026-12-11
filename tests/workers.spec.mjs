import { readFile } from 'node:fs/promises'
import { expect, test, vi } from 'vitest'

// Drive each worker's public message protocol while Vite loads its original sources.
async function worker(load) {
  const scope = { postMessage: vi.fn() }
  vi.stubGlobal('self', scope)
  await load()
  return async (request) => {
    await scope.onmessage({ data: { id: 42, ...request } })
    const reply = scope.postMessage.mock.lastCall[0]
    expect(reply.id).toBe(42)
    return reply
  }
}

test('language service completes live Vue, JS and TS files and validates template bindings', async () => {
  const request = await worker(() => import('../src/editor/completions.worker'))
  const path = '/src/App.vue'
  const child = '/src/FieldCard.vue'
  const files = {
    [child]: `<script setup lang="ts">defineProps<{displayName:string}>();defineEmits<{save:[id:number]}>();defineModel<number>()</script><template><input></template>`,
    '/src/util.ts': 'export const profile = { name: "Gon" }',
  }
  async function complete(marked, filename = path) {
    const source = marked.replace('|', '')
    const result = await request({
      path: filename,
      offset: marked.indexOf('|'),
      files: { ...files, [filename]: source },
    })
    return result.items
  }
  const header =
    '<script setup lang="ts">import FieldCard from "./FieldCard.vue";const profile={name:"Gon"}</script>'
  for (const [template, label] of [
    ['<Fie| />', 'FieldCard'],
    ['<field-card :dis| />', ':display-name'],
    ['<FieldCard @sa| />', '@save'],
    ['<FieldCard @update:mod| />', '@update:model-value'],
    ['<div>{{ profile.na| }}</div>', 'name'],
    ['<div :title="profile.na|" />', 'name'],
    ['<div cla| />', 'class'],
  ]) {
    expect((await complete(header + '<template>' + template + '</template>')).map((x) => x.label)).toContain(
      label,
    )
  }
  expect(
    (await complete('import {profile} from "./util.ts";profile.na|', '/src/test.js')).map((x) => x.label),
  ).toContain('name')
  expect((await complete('import x from "./Fi|"', '/src/test.ts')).map((x) => x.label)).toContain(
    './FieldCard.vue',
  )
  const auto = (await complete('<script setup lang="ts">\nconst n=ref|(0)\n</script>')).find(
    (x) => x.label === 'ref',
  )
  expect(auto.additionalEdits[0].text).toContain('import { ref }')
  expect(await complete('/* | */', '/styles.css')).toEqual([])
  const options =
    '<script>import Field from "./FieldCard.vue";export default { components:{ Alias:Field } }</script>'
  files[child] =
    '<script>export default {props:["title"],emits:{chosen:null}}</script><template><p/></template>'
  expect((await complete(options + '<template><Alias @ch| /></template>')).map((x) => x.label)).toContain(
    '@chosen',
  )
  files[path] = header + '<template>{{ missing }}</template>'
  files['/src/util.ts'] = 'export const n:number="wrong"'
  const invalid = await request({ validate: true, files, packages: ['dayjs'] })
  expect(invalid.problems.map((p) => p.path)).toEqual(expect.arrayContaining([path, '/src/util.ts']))
  files[path] = header + '<template>{{ profile.name }}</template>'
  files['/src/util.ts'] = 'export const n:number=1'
  expect((await request({ validate: true, files, packages: [] })).problems).toEqual([])
  files[path] = '<template><p></template>'
  expect((await request({ validate: true, files, packages: [] })).problems[0].message).toMatch(/end tag/)
}, 30_000)

test('Oxlint uses real WASM, caches unchanged files and preserves Vue diagnostic offsets', async () => {
  const binary = await readFile(new URL('../src/assets/oxlint/oxlint.wasm', import.meta.url))
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 404 }))
    .mockImplementation(async () => new Response(binary))
  vi.stubGlobal('fetch', fetch)
  const request = await worker(() => import('../src/runtime/lint.worker'))
  const files = {
    '/src/App.vue':
      '<script setup>import {ref as ref} from "vue"; debugger;</script><template><p/></template>',
    '/src/value.ts': 'debugger;',
  }
  expect((await request({ files, fix: false })).error).toMatch(/Oxlint engine/)
  const { results } = await request({ files, fix: false })
  expect(results[0].issues.some((i) => files[results[0].path].slice(i.start, i.end) === 'debugger;')).toBe(
    true,
  )
  expect((await request({ files, fix: false })).results).toEqual(results)
  expect((await request({ files, fix: true })).results[0].text).not.toContain('ref as ref')
  expect((await request({ files: { '/bad.vue': '<template><p></template>' }, fix: true })).error).toMatch(
    /end tag/,
  )
  expect(fetch).toHaveBeenCalledTimes(2)
})
