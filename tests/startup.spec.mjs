// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { waitFor } from '@testing-library/dom'
import { attachWorkers } from './dom.mjs'

// Capture Vue's app handle so each actual entry point can be unmounted cleanly.
const apps = []
vi.mock('vue', async (importOriginal) => {
  const vue = await importOriginal()
  return {
    ...vue,
    createApp(...args) {
      const app = vue.createApp(...args)
      apps.push(app)
      return app
    },
  }
})
afterEach(() => {
  for (const app of apps.splice(0)) if (app._container) app.unmount()
  history.replaceState(null, '', '/')
  sessionStorage.clear()
})
test.each([
  ['/?example=text-input', 'Text input playground'],
  ['/#draft', 'Forked playground'],
  ['/#fork=invalid', 'Component playground'],
])('bootstraps the requested project at %s', async (url, title) => {
  vi.resetModules()
  attachWorkers()
  history.replaceState(null, '', url)
  if (url.endsWith('#draft')) {
    sessionStorage.setItem(
      'gontainer-draft',
      JSON.stringify({
        files: {
          '/src/App.vue': '<script>export default {}</script><template><p>Saved</p></template>',
          '/package.json': '{}',
        },
        packages: ['demo@1.2.3'],
      }),
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('export default 1')),
    )
  }
  document.body.innerHTML = '<div id="app"></div>'
  await import('../src/main')
  await waitFor(() => expect(document.querySelector('h1')?.textContent).toBe(title))
  expect(document.querySelector('iframe').srcdoc).toContain('importmap')
  if (url.includes('invalid'))
    expect(document.querySelector('[role=alert]').textContent).toContain('original example')
})

test('only same-origin parent messages apply supported embedded theme settings', async () => {
  vi.resetModules()
  const parent = {}
  vi.stubGlobal('parent', parent)
  vi.stubGlobal('CSS', { supports: (_, value) => value === 'red' })
  const { mode } = await import('../src/playgroundTheme')
  const colors = { accent: 'red', text: 'invalid' }
  const message = { type: 'gontainer:theme', mode: 'dark', colors }
  // jsdom requires a Window as MessageEvent.source; the handler only needs identity.
  function dispatch(origin, data, source = parent) {
    const event = Object.assign(new Event('message'), { source, origin, data })
    window.dispatchEvent(event)
  }
  dispatch('https://elsewhere.test', message)
  expect(mode.value).toBe('system')
  dispatch(location.origin, message)
  expect(mode.value).toBe('dark')
  expect(document.documentElement.style.getPropertyValue('--gontainer-accent')).toBe('red')
  dispatch(location.origin, { ...message, mode: 'light', colors: { accent: null } })
  expect(mode.value).toBe('light')
  expect(document.documentElement.style.getPropertyValue('--gontainer-accent')).toBe('')
})
