// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import {
  createVueSandbox,
  createPreviewFrame,
  snapshotProject,
  restoreProject,
  parseSnapshot,
} from '../src/sandbox'
import { createSourceFile, addToApp } from '../src/addComponent'
import { lintFiles } from '../src/runtime/lint'

vi.mock('../src/runtime/lint', () => ({ lintFiles: vi.fn(async () => []) }))
const path = '/src/App.vue'
const simple = '<script>export default {}</script><template><main>Hello</main></template>'
const project = (source) => createVueSandbox({ [path]: source })

test('starter and generated components compile to isolated, local preview modules', () => {
  const box = createVueSandbox()
  const changed = vi.fn()
  const stop = box.fs.onChange(changed)
  createSourceFile(box, 'Greeting')
  createSourceFile(box, 'utils.js')
  createSourceFile(box, 'count.ts')
  expect(changed).toHaveBeenCalledWith('/src/Greeting.vue')
  expect(box.fs.readFile('/src/count.ts')).toContain(': string')
  const result = box.run('build')
  expect(result.ok).toBe(true)
  const frame = createPreviewFrame(result.preview.srcdoc)
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  const doc = new DOMParser().parseFromString(frame.srcdoc, 'text/html')
  const imports = JSON.parse(doc.querySelector('[type=importmap]').textContent).imports
  expect(imports['@project/%2Fsrc%2FGreeting.vue']).toMatch(/^data:/)
  expect(doc.querySelector('[http-equiv]').content).toContain("default-src 'none'")
  stop()
  changed.mockClear()
  box.mount({ [path]: simple })
  expect(changed).not.toHaveBeenCalled()
  expect(box.run('build').ok).toBe(true)
  expect(() => box.fs.readFile('/src/Greeting.vue')).toThrow('not found')
  expect(box.run('test').ok).toBe(false)
})

test.each([
  ['', 'template'],
  ['<template><p></template>', 'end tag'],
  [simple.replace('export default {}', 'const x=1'), 'export default'],
  [simple.replace('<script>', '<script lang="coffee">'), 'plain CSS'],
  [simple + '<style scoped>p{}</style>', 'plain CSS'],
  [simple.replace('export default', "import x from 'missing';export default"), 'Cannot resolve'],
  [simple.replace('export default', "import x from './Lost.vue';export default"), 'Lost.vue'],
  [simple.replace('export default', "export * from './x.js';export default"), 'Re-exports'],
  [simple.replace('Hello', '{{ a. }}'), 'expression'],
])('returns a filename and compiler diagnostic for invalid input %#', (source, message) => {
  const result = project(source).run('build')
  expect(result.ok).toBe(false)
  expect(result.diagnostics[0].filename).toBe(path)
  expect(result.diagnostics[0].message.toLowerCase()).toContain(message.toLowerCase())
})

test.each(['', '<script type="module" src="https://example.org/main.js"></script>'])(
  'rejects invalid HTML entry',
  (html) => {
    const result = createVueSandbox({ '/index.html': html }).run('build')
    expect(result.diagnostics[0].filename).toBe('/index.html')
  },
)

test('links nested modules and reports invalid component imports', () => {
  const box = createVueSandbox()
  box.fs.writeFile('/src/main.ts', "import './lib.js'")
  box.fs.writeFile('/src/lib.js', "import App from './App.vue'")
  expect(box.run('build').ok).toBe(true)
  box.fs.writeFile('/src/lib.js', "import { x } from './App.vue'")
  expect(box.run('build').diagnostics[0].message).toContain('default import')
})

test.each(['{}', '{ components: {} }', "{ 'components': { Other } }"])(
  'registers new files with Options API objects',
  (options) => {
    const box = project(simple.replace('{}', options))
    createSourceFile(box, 'Card.vue')
    expect(box.fs.readFile(path)).toContain('<Card />')
    expect(box.fs.readFile(path)).toMatch(/components['"]?:\s*\{\s*Card/)
    expect(() => createSourceFile(box, 'Card')).toThrow('already exists')
    expect(() => createSourceFile(box, 'bad/name')).toThrow('component name')
  },
)

test.each([
  'export default makeApp()',
  'export default {components:registry}',
  'export default {components:{Card}}',
  'const Card=1; export default {}',
])('rejects conflicting registrations without partial writes', (script) => {
  const source = simple.replace('export default {}', script)
  const box = project(source)
  expect(() => createSourceFile(box, 'Card')).toThrow()
  expect(box.fs.listFiles()).toEqual([path])
  expect(box.fs.readFile(path)).toBe(source)
  expect(createSourceFile(box, 'Card', false)).toBe('/src/Card.vue')
})

test('inserts a sibling for a self-closing template root', () => {
  expect(addToApp(simple.replace('<main>Hello</main>', '<input />'), 'Field')).toContain(
    '<input />\n  <Field />',
  )
  expect(() => addToApp('<template/>', 'Field')).toThrow('Fix App.vue')
})

test('restores a detached project and exact package manifest', async () => {
  const box = createVueSandbox()
  const fetch = vi.fn(
    async (url) =>
      new Response(
        url.endsWith('/+esm')
          ? "export {x} from './helper.js';import '/npm/vue@3.5.0/+esm';import 'vue'"
          : 'export const x=1',
        { headers: { 'x-jsd-version': '1.2.3' } },
      ),
  )
  vi.stubGlobal('fetch', fetch)
  expect(await box.install('sample', 'sample@1.2.3')).toEqual(['sample@1.2.3'])
  expect(fetch).toHaveBeenCalledTimes(2)
  await box.install('sample')
  expect(fetch).toHaveBeenCalledTimes(2)
  box.fs.writeFile(path, simple.replace('export default', "import {x} from 'sample';export default"))
  expect(box.run('build').ok).toBe(true)
  const snapshot = snapshotProject(box)
  snapshot.files['/package.json'] = '{"custom":true}'
  const restored = await restoreProject(snapshot)
  expect(restored.listPackages()).toEqual(['sample@1.2.3'])
  expect(restored.fs.readFile('/package.json')).toBe(snapshot.files['/package.json'])
  expect(box.fs.readFile('/package.json')).not.toBe(snapshot.files['/package.json'])
  for (const invalid of [
    null,
    {},
    { files: [], packages: [] },
    { files: { relative: 'bad' }, packages: [] },
    { files: {}, packages: [2] },
  ]) {
    expect(() => parseSnapshot(invalid)).toThrow('Invalid')
  }
})

test('failed installations preserve state and the queue recovers', async () => {
  const box = project(simple)
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response("import 'unbundled'"))
      .mockResolvedValueOnce(new Response("import 'https://other.invalid/lib.js'"))
      .mockResolvedValueOnce(new Response('import(variable)'))
      .mockResolvedValue(new Response('export default 1')),
  )
  for (const [spec, reason] of [
    ['vue', 'provided'],
    ['bad name', 'Invalid'],
    ['missing', 'HTTP 404'],
    ['bare', 'Unsupported'],
    ['external', 'Unsupported'],
    ['dynamic', 'computes'],
  ]) {
    await expect(box.install(spec)).rejects.toThrow(reason)
    expect(box.listPackages()).toEqual([])
  }
  expect(await box.install('ok')).toEqual(['ok@latest'])
})

test('lint fixes are atomic and formatting includes non-script project files', async () => {
  const box = project(simple)
  lintFiles.mockResolvedValueOnce([{ path, text: simple + '\n', issues: [{ code: 'sample' }] }])
  expect(await box.lint(path, true)).toEqual({ changed: [path], issues: [{ code: 'sample', path }] })
  expect(box.fs.readFile(path)).toBe(simple + '\n')
  await expect(box.lint('bad.txt')).rejects.toThrow('Unsupported')
  box.fs.writeFile('/data.json', '{"x":1}')
  expect(await box.format('/data.json')).toEqual(['/data.json'])
  expect(await box.format('/data.json')).toEqual([])
  lintFiles.mockImplementationOnce(async () => {
    box.fs.writeFile(path, 'changed')
    return []
  })
  await expect(box.lint(undefined, true)).rejects.toThrow('changed')
})
