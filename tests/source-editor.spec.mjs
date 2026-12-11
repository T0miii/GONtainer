// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import { waitFor, fireEvent } from '@testing-library/dom'
import { reactive, nextTick } from 'vue'
import { click, render, key, input } from './dom.mjs'
import Editor from '../src/SourceEditor.vue'
import { completionEdit } from '../src/editor/completionEdit'
import { useEditorTools } from '../src/editor/completions'
import { lintFiles } from '../src/runtime/lint'

test('editor accepts suggestions with imports, syncs its caret, marks diagnostics and dismisses stale menus', async () => {
  const text = 'const count = re'
  const suggestions = ['ref', 'readonly'].map((label) => ({
    label,
    kind: 'function',
    start: 14,
    end: 16,
    additionalEdits: [{ start: 0, end: 0, text: 'import { ' + label + " } from 'vue'\n" }],
  }))
  const props = reactive({
    path: '/src/foo.ts',
    dark: true,
    problems: [{ start: 6, end: 11 }],
    modelValue: text,
    complete: vi.fn(async () => suggestions),
    'onUpdate:modelValue': (value) => {
      props.modelValue = value
    },
    onRun: vi.fn(),
  })
  const view = render(Editor, props)
  const field = view.getByRole('textbox')
  field.focus()
  field.setSelectionRange(text.length, text.length)
  await key(field, ' ', { code: 'Space', ctrlKey: true })
  await waitFor(() => expect(view.getAllByRole('option')).toHaveLength(2))
  await key(field, 'ArrowDown')
  await key(field, 'ArrowUp')
  fireEvent.scroll(field)
  await key(field, 'Tab')
  await waitFor(() => expect(field.value).toBe("import { ref } from 'vue'\nconst count = ref"))
  expect(field.selectionStart).toBe(field.value.length)
  await waitFor(() => expect(view.root.querySelector('.issue')).toBeTruthy())
  await key(field, 's', { ctrlKey: true })
  expect(props.onRun).toHaveBeenCalledOnce()
  await key(field, 's', { ctrlKey: true, repeat: true })
  expect(props.onRun).toHaveBeenCalledOnce()
  await input(field, text)
  await waitFor(() => expect(view.queryByRole('listbox')).toBeTruthy())
  await key(field, 'Escape')
  expect(view.queryByRole('listbox')).toBeNull()
  expect(completionEdit('abc', { label: 'x', start: 2, end: 6 })).toBeUndefined()
})

test('editor tools correlate concurrent requests and settle pending callers on worker failure', async () => {
  const messages = []
  const worker = { postMessage: (r) => messages.push(r), terminate: vi.fn() }
  let api
  render({
    setup() {
      api = useEditorTools(
        () => ({ '/x.ts': 'const x=1' }),
        async () => worker,
      )
      return () => null
    },
  })
  const complete = api.complete('/x.ts', 2),
    validate = api.validate(['demo'])
  await waitFor(() => expect(messages).toHaveLength(2))
  worker.onmessage({ data: { id: messages[1].id, problems: ['diagnostic'] } })
  worker.onmessage({ data: { id: messages[0].id, items: ['const'] } })
  expect(await complete).toEqual(['const'])
  expect(await validate).toEqual(['diagnostic'])
  const pending = api.validate([])
  await nextTick()
  worker.onerror()
  await expect(pending).rejects.toThrow('stopped')
})

test('lint client matches concurrent replies, surfaces errors and restarts a stopped worker', async () => {
  const workers = []
  class Worker {
    constructor() {
      workers.push(this)
    }
    requests = []
    postMessage(data) {
      this.requests.push(data)
    }
    terminate = vi.fn()
  }
  vi.stubGlobal('Worker', Worker)
  expect(await lintFiles({})).toEqual([])
  const a = lintFiles({ '/a.js': 'x' }),
    b = lintFiles({ '/b.js': 'y' }, true)
  const w = workers[0]
  w.onmessage({ data: { id: w.requests[1].id, error: 'invalid syntax' } })
  w.onmessage({ data: { id: w.requests[0].id, results: [] } })
  await expect(b).rejects.toThrow('invalid syntax')
  expect(await a).toEqual([])
  const failing = lintFiles({ '/b.js': 'z' })
  w.onerror({ message: 'unexpected exit' })
  await expect(failing).rejects.toThrow('unexpected exit')
  const retry = lintFiles({ '/b.js': 'ok' })
  workers[1].onmessage({ data: { id: workers[1].requests[0].id, results: [] } })
  expect(await retry).toEqual([])
})
