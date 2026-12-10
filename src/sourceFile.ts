import type { VueSandbox } from './sandbox'

export async function createSourceFile(sandbox: VueSandbox, name: string, insertInApp = true) {
  const files = await import('./addComponent')
  return files.createSourceFile(sandbox, name, insertInApp)
}
