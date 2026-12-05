import { createProject } from './project.js'
import { boot } from './runtime/index.js'

export { createProject, boot }
export type { BuildResult, Diagnostic } from './runtime/index.js'

export type VueSandbox = ReturnType<typeof boot>

/** Create a fresh Vue project, with a private filesystem and package store. */
export function createVueSandbox(files = createProject()): VueSandbox {
  const sandbox = boot()
  sandbox.mount(files)
  return sandbox
}

/** Render a successful build inside an opaque-origin preview. */
export function createPreviewFrame(srcdoc: string) {
  const frame = document.createElement('iframe')
  frame.title = 'Vue sandbox preview'
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.srcdoc = srcdoc
  return frame
}
