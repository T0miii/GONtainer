import type { VueSandbox } from './sandbox.js'

export interface ProjectSnapshot {
  files: Record<string, string>
  packages: string[]
}

/** Vue listeners may handle the entire UI, or return a link for the built-in share dialog. */
export interface SnapshotHandlers {
  onFork?: (snapshot: ProjectSnapshot) => void | Promise<void>
  onShare?: (snapshot: ProjectSnapshot) => string | void | Promise<string | void>
}

export function snapshotProject(sandbox: VueSandbox): ProjectSnapshot {
  return {
    files: Object.fromEntries(sandbox.fs.listFiles().map(path => [path, sandbox.fs.readFile(path)])),
    packages: [...sandbox.listPackages()],
  }
}

export function parseSnapshot(value: unknown): ProjectSnapshot {
  if (!value || typeof value !== 'object' || !('files' in value) || !('packages' in value))
    throw new Error('Invalid project snapshot.')
  const { files, packages } = value
  if (!files || typeof files !== 'object' || Array.isArray(files) ||
      !Object.entries(files).every(([path, text]) => path.startsWith('/') && typeof text === 'string') ||
      !Array.isArray(packages) || !packages.every(spec => typeof spec === 'string'))
    throw new Error('Invalid project snapshot.')
  return { files: { ...files } as Record<string, string>, packages: [...packages] }
}
