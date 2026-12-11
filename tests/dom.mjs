import { Blob } from 'node:buffer'
import { afterEach, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { fireEvent, within } from '@testing-library/dom'

const mounted = []
afterEach(() => {
  for (const app of mounted.splice(0)) app.unmount()
  document.body.replaceChildren()
})

globalThis.Blob = Blob
window.matchMedia = (query) => Object.assign(new EventTarget(), { media: query, matches: false })
HTMLElement.prototype.scrollTo = function () {}
HTMLElement.prototype.scrollIntoView = function () {}
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}
document.execCommand = () => false

export function render(component, props = {}) {
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp({ render: () => h(component, props) })
  app.mount(root)
  mounted.push(app)
  return { root, ...within(root) }
}
export async function click(element) {
  fireEvent.click(element)
  await nextTick()
}
export async function input(element, value) {
  fireEvent.input(element, { target: { value } })
  await nextTick()
}
export async function key(element, key, options = {}) {
  fireEvent.keyDown(element, { key, ...options })
  await nextTick()
}
export async function submit(form) {
  fireEvent.submit(form)
  await nextTick()
}
export function attachWorkers() {
  class WorkerDouble {
    postMessage(data) {
      const result = 'fix' in data ? { results: [] } : data.validate ? { problems: [] } : { items: [] }
      queueMicrotask(() => this.onmessage?.({ data: { id: data.id, ...result } }))
    }
    terminate() {}
  }
  vi.stubGlobal('Worker', WorkerDouble)
}
