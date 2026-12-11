// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import { fireEvent, waitFor } from '@testing-library/dom'
import { nextTick } from 'vue'
import { render, click, input, key, submit, attachWorkers } from './dom.mjs'
import { GontainerWorkspace, GontainerToolbar, GontainerTerminal } from '../src/editor'
import { createVueSandbox } from '../src/sandbox'
import App from '../src/App.vue'
import Docs from '../src/docs/InputDocs.vue'
const appPath = '/src/App.vue'
const basic = '<script setup>const n=1</script><template><p>{{n}}</p></template>'
const sandbox = () => createVueSandbox({ [appPath]: basic, '/src/msg.js': 'export const msg="Hi"' })

test('workspace switches, closes and creates files, builds and preserves the last good preview', async () => {
  const box = sandbox()
  const fork = vi.fn(),
    share = vi.fn(() => '/example/123')
  const view = render(GontainerWorkspace, {
    sandbox: box,
    panels: ['editor', 'preview', 'log', 'terminal'],
    theme: 'dark',
    initialOpenPaths: [appPath, '/src/msg.js'],
    highlight: false,
    completions: false,
    onFork: fork,
    onShare: share,
  })
  const button = (name) => view.getAllByRole('button', { name, exact: true })[0]
  const tab = (name) => view.getByRole('tab', { name })
  await click(tab('msg.js'))
  await input(view.getByRole('textbox', { name: '/src/msg.js' }), 'export const msg=2')
  await key(tab('msg.js'), 'Home')
  expect(tab('App.vue').getAttribute('aria-selected')).toBe('true')
  await key(tab('App.vue'), 'ArrowRight')
  await key(tab('msg.js'), 'Delete')
  await click(button('msg.js'))
  expect(view.root.querySelector('textarea').value).toContain('msg=2')
  await click(button('New file'))
  const filename = view.getByLabelText('File name')
  await input(filename, 'bad name')
  await submit(filename.form)
  await waitFor(() => expect(view.getByRole('alert').textContent).toContain('component name'))
  await input(filename, 'NewCard')
  await submit(filename.form)
  await waitFor(() => expect(tab('NewCard.vue').getAttribute('aria-selected')).toBe('true'))
  await key(view.root.querySelector('textarea'), 's', { ctrlKey: true })
  const frame = view.root.querySelector('iframe')
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.srcdoc).toContain('NewCard')
  await input(view.root.querySelector('textarea'), '<template><p></template>')
  await click(button('Run'))
  expect(view.root.querySelector('iframe')).toBe(frame)
  expect(view.root.textContent).toContain('end tag')
  await click(button('Fork'))
  expect(fork.mock.calls[0][0].files['/src/NewCard.vue']).toContain('<template><p>')
  await click(button('Share'))
  await waitFor(() => expect(view.getByLabelText('Project snapshot link').value).toContain('/example/123'))
  await click(button('Keyboard shortcuts'))
  expect(view.getByRole('dialog', { name: 'Keyboard shortcuts' }).open).toBe(true)
  await click(button('Collapse file explorer'))
  expect(button('Expand file explorer').getAttribute('aria-expanded')).toBe('false')
  const divider = view.getByRole('separator')
  for (const [k, val] of [
    ['Home', '20'],
    ['ArrowRight', '25'],
    ['End', '80'],
    ['ArrowLeft', '75'],
  ]) {
    await key(divider, k)
    expect(divider.getAttribute('aria-valuenow')).toBe(val)
  }
  box.mount({ [appPath]: basic })
  await nextTick()
  expect(view.getAllByRole('tab')).toHaveLength(1)
})

test('terminal runs commands against the sandbox, reports failures and recalls history', async () => {
  attachWorkers()
  const box = sandbox()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('export default 1', { headers: { 'x-jsd-version': '1.0.0' } })),
  )
  const view = render(GontainerTerminal, { sandbox: box })
  const field = view.getByRole('textbox', { name: 'Terminal command' })
  const log = view.getByRole('log')
  for (const [cmd, result] of [
    ['npm ls', 'No packages'],
    ['npm i', 'Usage: npm install'],
    ['npm install demo', 'demo@1.0.0'],
    ['npm list', 'demo@1.0.0'],
    ['oxlint --fix ./src/msg.js', 'No Oxlint warnings'],
    ['oxlint --bad', 'Usage: oxlint'],
    ['oxfmt --bad', 'Usage: oxfmt'],
    ['build', 'Built /index.html'],
    ['help', 'Install a browser'],
    ['unknown', 'Unknown'],
  ]) {
    await input(field, cmd)
    await submit(field.form)
    await waitFor(() =>
      expect(log.lastElementChild.textContent.toLowerCase()).toContain(result.toLowerCase()),
    )
  }
  await input(field, 'draft')
  await key(field, 'ArrowUp')
  expect(field.value).toBe('unknown')
  await key(field, 'ArrowDown')
  expect(field.value).toBe('draft')
  await input(field, 'clear')
  await submit(field.form)
  expect(log.textContent).toContain('project initialized')
})

test('standalone app edits files, recovers from build errors, shares and toggles panels', async () => {
  attachWorkers()
  const box = sandbox()
  const view = render(App, { runtime: box, notice: '', shared: false, inputExample: false })
  const button = (name) => view.getAllByRole('button', { name, exact: true })[0]
  const editor = () => view.root.querySelector('textarea')
  expect(view.root.querySelector('iframe').srcdoc).toContain('importmap')
  if (view.queryByRole('button', { name: 'Expand file explorer' }))
    await click(button('Expand file explorer'))
  await click(button('New file'))
  const filename = view.getByLabelText('File name')
  await input(filename, 'Invalid Name')
  await submit(filename.form)
  await waitFor(() => expect(view.getByRole('alert').textContent).toContain('component name'))
  await input(filename, 'Card')
  await submit(filename.form)
  expect(editor().getAttribute('aria-label')).toBe('/src/Card.vue')
  await click(button('Close /src/Card.vue'))
  await click(button('Card.vue'))
  await input(editor(), '<template><p></template>')
  await key(editor(), 'Enter', { ctrlKey: true })
  expect(view.root.querySelector('.log-line:last-child').textContent).toContain('end tag')
  await input(editor(), basic)
  await key(editor(), 's', { metaKey: true })
  expect(view.root.querySelector('.log-line:last-child').textContent).toContain('BUILT')
  await click(button('Format'))
  await waitFor(() => expect(view.root.querySelector('.format-status')?.textContent).toBeTruthy())
  const id = '309bce20-83c4-420f-9f35-9b59062c06c4'
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ id })),
  )
  await click(button('Share'))
  await waitFor(() => expect(view.getByLabelText('Project snapshot link').value).toContain(id))
  await click(button('Copy link'))
  expect(view.root.textContent).toContain('selected link')
  vi.spyOn(window, 'open').mockReturnValue(null)
  await click(button('Fork'))
  expect(view.getByRole('alert').textContent).toContain('pop-ups')
  for (const name of ['Editor', 'Preview', 'Terminal', 'Build log']) await click(button(name))
  expect(view.root.textContent).toContain('Choose a panel')
  await click(button('Editor'))
  await click(button('Keyboard shortcuts'))
  expect(view.getByRole('dialog', { name: 'Keyboard shortcuts' }).open).toBe(true)
})

test('documentation opens a fresh modular workspace and retains edits across view tabs', async () => {
  const view = render(Docs)
  const live = view.getByLabelText('Display name')
  await input(live, 'Gon')
  expect(view.root.querySelector('output').textContent).toContain('3 / 32')
  const code = view.getByRole('tab', { name: /Code/ })
  await key(code, 'End')
  await waitFor(() => expect(view.root.querySelector('iframe')?.srcdoc).toContain('TextInput'))
  await click(view.getByRole('tab', { name: 'TextInput.vue' }))
  const editor = view.root.querySelector('textarea')
  await input(editor, editor.value.replace('limit = 32', 'limit = 40'))
  await click(view.getByRole('button', { name: 'Run' }))
  expect(decodeURIComponent(view.root.querySelector('iframe').srcdoc)).toContain('limit = 40')
  await key(view.getByRole('tab', { name: /Playground/ }), 'Home')
  await key(code, 'ArrowRight')
  expect(editor.value).toContain('limit = 40')
})

test('toolbar handles host errors, formatting, sharing and copying a URL', async () => {
  const box = sandbox()
  const format = vi
    .spyOn(box, 'format')
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error('format failed'))
  const fork = vi.fn().mockRejectedValue(new Error('fork failed'))
  const share = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce('')
    .mockResolvedValueOnce('/ticket')
  const error = vi.fn()
  const view = render(GontainerToolbar, {
    sandbox: box,
    activePath: appPath,
    onFork: fork,
    onShare: share,
    onError: error,
  })
  const button = (name) => view.getAllByRole('button', { name })[0]
  await click(button('Format'))
  expect(format).toHaveBeenCalledWith(appPath)
  await click(button('Format'))
  await waitFor(() => expect(error).toHaveBeenCalledWith('format failed'))
  await click(button('Fork'))
  await waitFor(() => expect(error).toHaveBeenCalledWith('fork failed'))
  await click(button('Share'))
  await click(button('Share'))
  await waitFor(() => expect(error).toHaveBeenCalledWith('The share handler returned an empty link.'))
  await click(button('Share'))
  await waitFor(() =>
    expect(view.getByLabelText('Project snapshot link').value).toBe(location.origin + '/ticket'),
  )
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  await click(button('Copy link'))
  await waitFor(() => expect(view.root.textContent).toContain('Link copied'))
  await click(button('Copy link'))
  await waitFor(() => expect(view.root.textContent).toContain('selected link'))
  Reflect.deleteProperty(navigator, 'clipboard')
  const menu = view.root.querySelector('details')
  menu.open = true
  await key(menu, 'Escape')
  expect(menu.open).toBe(false)
  menu.open = true
  fireEvent.pointerDown(document.body)
  expect(menu.open).toBe(false)
})

test('workspace reports validation issues, selects their source, and rebuilds from its terminal', async () => {
  attachWorkers()
  const box = sandbox()
  const lint = vi
    .spyOn(box, 'lint')
    .mockResolvedValue({
      changed: [],
      issues: [{ path: '/src/msg.js', start: 0, end: 6, code: 'example', message: 'Review this export' }],
    })
  const format = vi.spyOn(box, 'format').mockResolvedValue(['/src/msg.js'])
  const view = render(GontainerWorkspace, {
    sandbox: box,
    highlight: false,
    completions: false,
    panels: ['editor', 'problems', 'terminal', 'preview'],
    initialOpenPaths: ['/missing.ts'],
  })
  // Inline worker constructors in this environment do not implement object URLs.
  const workerURL = URL.createObjectURL
  if (!workerURL) URL.createObjectURL = () => 'blob:test-worker'
  try {
    await click(await view.findByRole('button', { name: /Review this export/ }))
    const editor = view.root.querySelector('textarea')
    expect(editor.getAttribute('aria-label')).toBe('/src/msg.js')
    expect(editor.selectionEnd).toBe(6)
    await key(editor, 'F', { code: 'KeyF', shiftKey: true, altKey: true })
    expect(format).toHaveBeenCalledWith('/src/msg.js')
    const field = view.getByRole('textbox', { name: 'Terminal command' })
    for (const [cmd, msg] of [
      ['build', 'Built /index.html'],
      ['oxfmt src/msg.js', 'Formatted /src/msg.js'],
      ['oxlint', 'Review this export'],
    ]) {
      await input(field, cmd)
      await submit(field.form)
      await waitFor(() => expect(view.getByRole('log').lastElementChild.textContent).toContain(msg))
    }
    lint.mockRejectedValue(new Error('worker offline'))
    box.fs.writeFile('/src/msg.js', 'export const msg=2')
    await waitFor(() => expect(view.root.textContent).toContain('worker offline'))
  } finally {
    URL.createObjectURL = workerURL
  }
})
