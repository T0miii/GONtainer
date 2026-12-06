// Run after npm run build to exercise the actual browser worker with its bundled declarations.
import { strict as assert } from 'node:assert'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const assets = new URL('../dist/assets/', import.meta.url)
const bundle = readdirSync(assets).find(name => /^completions\.worker-.*\.js$/.test(name))
const code = readFileSync(new URL(bundle, assets), 'utf8')

function project(details = false) {
  let response
  const self = { postMessage: result => { response = result } }
  runInNewContext(code, { self, URL, console, performance, TextDecoder, TextEncoder, setTimeout, clearTimeout })
  return (path, marked, files = {}) => {
    const offset = marked.indexOf('¦')
    assert.ok(offset >= 0)
    self.onmessage({ data: { id: 1, path, offset, files: { ...files, [path]: marked.replace('¦', '') } } })
    return details ? response.items : Array.from(response.items, item => item.label)
  }
}

const parent = fragment => `<script setup>import InputCard from './Field.vue'</script>
<template><input-card ${fragment} /></template>`
const child = declarations => ({ '/src/Field.vue': `<script setup lang="ts">${declarations}</script>` })

test('custom props and events use the current component declarations before a build', () => {
  const complete = project()
  const file = child(`defineProps<{ placeholderText: string }>()
defineEmits<{ save: [value: string] }>()
defineModel<number>()`)
  assert.ok(complete('/src/App.vue', parent(':pla¦'), file).includes(':placeholder-text'))
  assert.ok(complete('/src/App.vue', parent('@sa¦'), file).includes('@save'))
  assert.ok(complete('/src/App.vue', parent('@up¦'), file).includes('@update:model-value'))
  const edited = child("defineEmits<{ (e: 'alert' | 'dismiss'): void }>()")
  const events = complete('/src/App.vue', parent('v-on:¦'), edited)
  assert.ok(events.includes('v-on:alert') && events.includes('v-on:dismiss'))
  assert.ok(!events.includes('v-on:save'))
})

test('a partially typed tag still resolves its import from a following script', () => {
  const complete = project()
  const source = `<template>
  <FieldCard :la¦
</template>
<script setup>import FieldCard from './Field.vue'</script>`
  assert.ok(complete('/src/App.vue', source, child("defineProps(['label'])")).includes(':label'))
})

test('Options API registration aliases and JavaScript declarations', () => {
  const complete = project()
  const source = `<script>import Field from './Field.vue'
export default { components: { MyField: Field } }</script>
<template><MyField @ch¦ /></template>`
  const files = { '/src/Field.vue': "<script>export default { props: ['displayName'], emits: { chosen: null } }</script>" }
  assert.ok(complete('/src/App.vue', source, files).includes('@chosen'))
  assert.ok(complete('/src/App.vue', source.replace('@ch', ':dis'), files).includes(':display-name'))
})

test('JavaScript and TypeScript complete members from other mounted files and Vue refs', () => {
  const complete = project()
  assert.ok(complete('/src/main.js', "import { user } from './user.js'\nuser.na¦", {
    '/src/user.js': "export const user = { name: 'Gon' }",
  }).includes('name'))
  assert.ok(complete('/src/App.vue', `<script setup lang="ts">
import { ref } from 'vue'
const count = ref(0)
count.va¦
</script>`).includes('value'))
})

test('accepting a Vue API supplies edits to add or extend the import in the script', () => {
  const complete = project(true)
  for (const [path, marked, name] of [
    ['/src/App.vue', '<template><p>ref example</p></template>\n<script setup lang="ts">\nconst count = ref¦(0)\n</script>', 'ref'],
    ['/src/App.vue', '<script setup>\nimport { computed } from "vue"\nconst count = re¦(0)\n</script>', 'ref'],
    ['/src/useCount.js', 'export const count = ref¦(0)', 'ref'],
    ['/src/useCount.ts', 'export const count = computed¦(() => 0)', 'computed'],
  ]) {
    const suggestions = complete(path, marked)
    const item = suggestions.find(i => i.label === name)
    assert.ok(item?.additionalEdits, 'missing Vue import in: ' + marked)
    if (marked.includes(name + '¦')) assert.equal(suggestions[0], item)
    let result = marked.replace('¦', '')
    const edits = [{ start: item.start, end: item.end, text: item.label }, ...item.additionalEdits]
    for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end)) {
      result = result.slice(0, edit.start) + edit.text + result.slice(edit.end)
    }
    assert.match(result, new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from ['"]vue['"]`))
    assert.equal(result.match(/from ['"]vue['"]/g).length, 1)
    assert.ok(result.includes('const count = ' + name + '('))
    if (path.endsWith('.vue')) assert.ok(result.indexOf('import {') > result.indexOf('<script setup'))
  }
})

test('in-scope and named import completions retain exact matches without adding another import', () => {
  const complete = project(true)
  for (const marked of [
    "import { ref } from 'vue'\nconst count = ref¦(0)",
    "import { ref¦ } from 'vue'",
    "const ref = (n: number) => n\nconst count = ref¦(0)",
  ]) {
    const matches = complete('/src/count.ts', marked).filter(item => item.label === 'ref')
    assert.equal(matches.length, 1)
    assert.equal(matches[0].additionalEdits, undefined)
  }
  assert.ok(!complete('/src/count.ts', 'const obj = { refresh: true }; obj.ref¦').some(item => item.additionalEdits))
})
